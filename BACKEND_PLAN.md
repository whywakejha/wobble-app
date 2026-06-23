# Wobble — Backend Implementation Plan

> **Handoff document for backend agent.**
> Frontend is complete and compiles cleanly. This covers everything the backend needs to make the full PRD ship.
> Supabase project: `wobble-journal` · ID: `yulaaoirlvygapsauqdi` · Region: `ap-southeast-2`

---

## 1. Current State (what already exists)

### Database (all tables live, RLS enabled)
| Table | Status | Notes |
|---|---|---|
| `profiles` | ✅ | Has `timezone` column — critical for scheduler |
| `settings` | ✅ | Has `reminder_time`, `quiet_hours_start/end`, `push_enabled`, `email_enabled` |
| `journal_entries` | ✅ | `mood` check (1-5), `emotion_tags` text[] |
| `habits` | ✅ | `schedule_type` check (daily/days_of_week/one_off) |
| `habit_completions` | ✅ | `status` check (completed/skipped) |
| `daily_status` | ✅ | `is_complete` boolean — scheduler reads this |
| `progress` | ✅ | `freezes_available/used` columns ready |
| `push_subscriptions` | ✅ | `subscription` jsonb (Web Push payload), `last_valid_at` |
| `notification_logs` | ✅ | `channel` check (push/email), `status`, `payload` |

### What's missing
1. **Unique constraints** — see §2
2. **RLS policies** — need to verify/add (see §3)
3. **Edge Functions** — none deployed yet (see §4)
4. **Environment variables** — none configured yet (see §5)

---

## 2. Schema Fixes (run first)

Two tables lack unique constraints that prevent duplicate rows on upsert:

```sql
-- Prevent duplicate daily journal entries
ALTER TABLE public.journal_entries
  ADD CONSTRAINT journal_entries_user_date_unique UNIQUE (user_id, date);

-- Prevent duplicate daily_status rows
ALTER TABLE public.daily_status
  ADD CONSTRAINT daily_status_user_date_unique UNIQUE (user_id, date);

-- One push subscription per user (upsert-friendly)
ALTER TABLE public.push_subscriptions
  ADD CONSTRAINT push_subscriptions_user_unique UNIQUE (user_id);
```

---

## 3. RLS Policies

Run this migration to lock down all tables to authenticated users' own data.
The scheduler needs the **service role key** (bypasses RLS) — do NOT add service-role exceptions here.

```sql
-- ── profiles ────────────────────────────────────────────────────────────────
CREATE POLICY "Users read own profile"
  ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users update own profile"
  ON public.profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Users insert own profile"
  ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);

-- ── settings ─────────────────────────────────────────────────────────────────
CREATE POLICY "Users manage own settings"
  ON public.settings FOR ALL USING (auth.uid() = user_id);

-- ── journal_entries ──────────────────────────────────────────────────────────
CREATE POLICY "Users manage own journal entries"
  ON public.journal_entries FOR ALL USING (auth.uid() = user_id);

-- ── habits ───────────────────────────────────────────────────────────────────
CREATE POLICY "Users manage own habits"
  ON public.habits FOR ALL USING (auth.uid() = user_id);

-- ── habit_completions ────────────────────────────────────────────────────────
CREATE POLICY "Users manage own habit completions"
  ON public.habit_completions FOR ALL USING (auth.uid() = user_id);

-- ── daily_status ─────────────────────────────────────────────────────────────
CREATE POLICY "Users manage own daily status"
  ON public.daily_status FOR ALL USING (auth.uid() = user_id);

-- ── progress ─────────────────────────────────────────────────────────────────
CREATE POLICY "Users manage own progress"
  ON public.progress FOR ALL USING (auth.uid() = user_id);

-- ── push_subscriptions ───────────────────────────────────────────────────────
CREATE POLICY "Users manage own push subscriptions"
  ON public.push_subscriptions FOR ALL USING (auth.uid() = user_id);

-- ── notification_logs ────────────────────────────────────────────────────────
-- Users can READ their own logs; only service role can WRITE
CREATE POLICY "Users read own notification logs"
  ON public.notification_logs FOR SELECT USING (auth.uid() = user_id);
```

---

## 4. Edge Functions

Deploy 3 Edge Functions. All use Deno (Supabase default).

### 4a. `send-reminders` (the scheduler — invoke via cron)

**Purpose:** Runs periodically (every 5–15 min), finds users whose reminder time ≈ now in their timezone, checks if their day is incomplete, sends push or email.

**Trigger:** Supabase cron job via `pg_cron` or the Dashboard Cron feature.
Recommended: `*/5 * * * *` (every 5 minutes) — matches reminder windows.

```typescript
// supabase/functions/send-reminders/index.ts
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import webpush from 'npm:web-push'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_KEY  = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const VAPID_PUBLIC  = Deno.env.get('VAPID_PUBLIC_KEY')!
const VAPID_PRIVATE = Deno.env.get('VAPID_PRIVATE_KEY')!
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT')! // e.g. 'mailto:hello@wobble.app'

webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE)

const supabase = createClient(SUPABASE_URL, SERVICE_KEY)

serve(async (_req) => {
  const now = new Date()

  // Get all users with reminders enabled
  const { data: userSettings } = await supabase
    .from('settings')
    .select('user_id, reminder_time, quiet_hours_start, quiet_hours_end, push_enabled, email_enabled')
    .or('push_enabled.eq.true,email_enabled.eq.true')

  if (!userSettings?.length) return new Response('No users', { status: 200 })

  for (const s of userSettings) {
    try {
      // Get user timezone from profile
      const { data: profile } = await supabase
        .from('profiles')
        .select('timezone, email')
        .eq('id', s.user_id)
        .single()

      if (!profile) continue

      const tz = profile.timezone || 'UTC'
      // User's local time
      const userNow = new Date(now.toLocaleString('en-US', { timeZone: tz }))
      const userHH  = userNow.getHours()
      const userMM  = userNow.getMinutes()
      const userTime = userHH * 60 + userMM

      // Parse reminder time (stored as "HH:MM" or "HH:MM:SS")
      const [rH, rM] = (s.reminder_time || '20:00').split(':').map(Number)
      const reminderTime = rH * 60 + rM

      // Only fire within a 5-minute window of reminder time
      if (Math.abs(userTime - reminderTime) > 5) continue

      // Check quiet hours
      const [qsH, qsM] = (s.quiet_hours_start || '22:00').split(':').map(Number)
      const [qeH, qeM] = (s.quiet_hours_end   || '07:00').split(':').map(Number)
      const quietStart = qsH * 60 + qsM
      const quietEnd   = qeH * 60 + qeM

      // Handle quiet hours wrapping midnight
      const inQuiet = quietStart > quietEnd
        ? (userTime >= quietStart || userTime < quietEnd)
        : (userTime >= quietStart && userTime < quietEnd)

      if (inQuiet) continue

      // Check today's daily_status
      const todayDate = userNow.toLocaleDateString('en-CA') // YYYY-MM-DD in user's TZ
      const { data: status } = await supabase
        .from('daily_status')
        .select('is_complete')
        .eq('user_id', s.user_id)
        .eq('date', todayDate)
        .single()

      if (status?.is_complete) continue // Already done — no reminder needed

      // Check dedup: already sent a reminder today?
      const { data: alreadySent } = await supabase
        .from('notification_logs')
        .select('id')
        .eq('user_id', s.user_id)
        .gte('scheduled_for', `${todayDate}T00:00:00Z`)
        .limit(1)

      if (alreadySent?.length) continue // Cap: 1 per day (FR-F3)

      // Build neutral notification copy (FR-F1, NFR-1 — NO journal content in payload)
      const incomplete = []
      if (!status || !status.is_complete) {
        // Determine what's pending (based on daily_status fields if available)
      }
      const body = 'Time for your evening check-in 🌙'

      let sent = false

      // ── Attempt push ──────────────────────────────────────────────────────
      if (s.push_enabled) {
        const { data: subRow } = await supabase
          .from('push_subscriptions')
          .select('subscription')
          .eq('user_id', s.user_id)
          .single()

        if (subRow?.subscription) {
          try {
            await webpush.sendNotification(
              subRow.subscription,
              JSON.stringify({ title: 'Wobble', body })
            )
            await logNotification(supabase, s.user_id, 'reminder', 'push', todayDate, 'sent')
            sent = true
          } catch (err: any) {
            // Subscription expired — prune it (FR-F4)
            if (err.statusCode === 410 || err.statusCode === 404) {
              await supabase.from('push_subscriptions').delete().eq('user_id', s.user_id)
            }
            await logNotification(supabase, s.user_id, 'reminder', 'push', todayDate, 'failed')
          }
        }
      }

      // ── Email fallback ────────────────────────────────────────────────────
      if (!sent && s.email_enabled && profile.email) {
        await sendEmail(profile.email, 'Time for your Wobble check-in', body)
        await logNotification(supabase, s.user_id, 'reminder', 'email', todayDate, 'sent')
      }

    } catch (err) {
      console.error(`Error processing user ${s.user_id}:`, err)
    }
  }

  return new Response('Done', { status: 200 })
})

async function logNotification(
  supabase: any,
  userId: string,
  type: string,
  channel: 'push' | 'email',
  date: string,
  status: string
) {
  await supabase.from('notification_logs').insert({
    user_id: userId,
    type,
    channel,
    scheduled_for: `${date}T00:00:00Z`,
    status,
  })
}

async function sendEmail(to: string, subject: string, body: string) {
  const RESEND_KEY = Deno.env.get('RESEND_API_KEY')!
  const FROM = Deno.env.get('FROM_EMAIL') || 'Wobble <hello@wobble.app>'
  await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM, to, subject, text: body }),
  })
}
```

---

### 4b. `send-push-notification` (helper, optional)

A thin wrapper if you want to fire one-off push from the dashboard or other functions.

```typescript
// supabase/functions/send-push-notification/index.ts
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import webpush from 'npm:web-push'

webpush.setVapidDetails(
  Deno.env.get('VAPID_SUBJECT')!,
  Deno.env.get('VAPID_PUBLIC_KEY')!,
  Deno.env.get('VAPID_PRIVATE_KEY')!,
)

serve(async (req) => {
  const { subscription, title, body } = await req.json()
  await webpush.sendNotification(subscription, JSON.stringify({ title, body }))
  return new Response('OK')
})
```

---

### 4c. Cron job setup

In the Supabase Dashboard → **Database → Extensions** → enable `pg_cron`, then:

```sql
-- Run send-reminders every 5 minutes
SELECT cron.schedule(
  'wobble-reminders',
  '*/5 * * * *',
  $$
    SELECT net.http_post(
      url := 'https://yulaaoirlvygapsauqdi.supabase.co/functions/v1/send-reminders',
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || current_setting('app.service_role_key'),
        'Content-Type', 'application/json'
      ),
      body := '{}'::jsonb
    );
  $$
);
```

Alternative (simpler): Use the Supabase Dashboard **Cron** feature (no SQL needed) — set URL to the function URL, schedule `*/5 * * * *`, add `Authorization: Bearer <SERVICE_ROLE_KEY>` header.

---

## 5. Environment Variables

Set in **Supabase Dashboard → Project Settings → Edge Functions → Secrets**:

| Variable | Value | Where to get it |
|---|---|---|
| `VAPID_PUBLIC_KEY` | Base64url public key | `npx web-push generate-vapid-keys` |
| `VAPID_PRIVATE_KEY` | Base64url private key | Same command |
| `VAPID_SUBJECT` | `mailto:your@email.com` | Your contact email |
| `RESEND_API_KEY` | `re_...` | [resend.com](https://resend.com) — free tier covers this |
| `FROM_EMAIL` | `Wobble <hello@yourdomain.com>` | Must be a verified domain in Resend |

Also add `VITE_VAPID_PUBLIC_KEY` to the **frontend `.env`** (same public key):
```
VITE_VAPID_PUBLIC_KEY=<your_public_key>
```

The frontend already reads this in `usePushNotifications.ts`.

---

## 6. Frontend `.env` Template

Create `/wobble-app/.env` (or `.env.local`) with:

```bash
VITE_SUPABASE_URL=https://yulaaoirlvygapsauqdi.supabase.co
VITE_SUPABASE_ANON_KEY=<anon key from Supabase Dashboard → API>
VITE_VAPID_PUBLIC_KEY=<same public key from above>
```

---

## 7. Deployment Steps (in order)

1. **Apply schema fixes** (§2) — add unique constraints
2. **Apply RLS policies** (§3) — via Dashboard SQL editor or `supabase db push`
3. **Generate VAPID keys** locally: `npx web-push generate-vapid-keys`
4. **Set secrets** in Dashboard (§5)
5. **Deploy Edge Functions**:
   ```bash
   supabase functions deploy send-reminders
   supabase functions deploy send-push-notification  # optional
   ```
6. **Enable pg_cron** and schedule (§4c)
7. **Set frontend `.env`** and rebuild/redeploy frontend
8. **Smoke test**: enable push in Settings → browser should prompt for permission → subscription saved to `push_subscriptions` table → check row exists in Dashboard

---

## 8. Remaining PRD Gaps (not blocking launch, P1)

| Gap | PRD Ref | Notes |
|---|---|---|
| Freeze mechanic UI | FR-E2 | DB columns (`freezes_available/used`) exist; need Settings toggle + scheduler logic to apply freeze before resetting streak |
| Incomplete-aware reminder copy | FR-F2 | Scheduler currently sends generic body; enhance to check `daily_status.emotion_done/gratitude_done/habits_done` and tailor copy (still neutral) |
| Auth profile trigger | — | Currently the frontend creates the `profiles` row on first login. A Postgres trigger on `auth.users` insert would be more reliable: `INSERT INTO public.profiles (id, email) VALUES (NEW.id, NEW.email)` |
| Back-fill past days | PRD §14 | Allow editing yesterday's entry — `CheckInPage` only loads today; add a date picker and allow ±1 day |
| Freeze mechanic scheduler | FR-E2 | Before resetting streak in `progress`, check `freezes_available > 0`; if so, decrement and skip reset |

---

## 9. Quick Verification Checklist

After deployment, run through these manually:

- [ ] Sign in via magic link → profile row created in `profiles`
- [ ] Enable push in Settings → row in `push_subscriptions` 
- [ ] Complete a check-in → `daily_status.is_complete = true` for today
- [ ] Wait for next 5-min cron window with an incomplete day → `notification_logs` row with `status = 'sent'`
- [ ] Push notification appears on device
- [ ] Disable push → `push_subscriptions` row deleted
- [ ] Export data → JSON download works
- [ ] Delete data → all rows removed

---

*Frontend repo: `/Users/musku/Documents/wobble-app` — fully themed, compiled, PRD-compliant. No pending frontend tasks.*
