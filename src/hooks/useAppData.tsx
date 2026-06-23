import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import { db, processSyncQueue, syncTable, queueSync } from '../lib/db';
import type { Profile, Settings, Progress, DailyStatus } from '../types';
import { useAuth } from './useAuth';
import { getHabitsForDate } from '../utils';

interface AppDataContextType {
  profile: Profile | null;
  settings: Settings | null;
  progress: Progress | null;
  todayStatus: DailyStatus | null;
  loading: boolean;
  refresh: () => Promise<void>;
  getJournalEntry: (date: string) => Promise<import('../types').JournalEntry | null>;
  getHabits: () => Promise<import('../types').Habit[]>;
  getHabitCompletions: (date: string) => Promise<import('../types').HabitCompletion[]>;
  saveJournalEntry: (entry: Partial<import('../types').JournalEntry> & { date: string }) => Promise<void>;
  saveHabitCompletion: (completion: Omit<import('../types').HabitCompletion, 'id' | 'actioned_at'>) => Promise<void>;
  createHabit: (habit: Omit<import('../types').Habit, 'id' | 'created_at' | 'user_id'>) => Promise<import('../types').Habit | null>;
  updateHabit: (id: string, updates: Partial<import('../types').Habit>) => Promise<void>;
  deleteHabit: (id: string) => Promise<void>;
  updateSettings: (updates: Partial<Settings>) => Promise<void>;
}

const AppDataContext = createContext<AppDataContextType | null>(null);

// ── Helpers ─────────────────────────────────────────────────────────────────

function localDateString(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Avatar stage: evolves every 5 cumulative check-ins, max stage 10 */
function computeAvatarStage(cumulative: number): number {
  return Math.min(10, Math.floor(cumulative / 5) + 1);
}

// ── Provider ─────────────────────────────────────────────────────────────────

export function AppDataProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [todayStatus, setTodayStatus] = useState<DailyStatus | null>(null);
  const [loading, setLoading] = useState(true);

  // ── Ensure new-user rows exist ──────────────────────────────────────────

  const initializeUser = async (userId: string, userEmail?: string | null) => {
    const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;

    // Profile — the handle_new_user DB trigger already created this row for any real
    // auth user (timezone defaulted to 'UTC'). Fetch it so local/server IDs stay aligned,
    // and correct the timezone to the browser's so the reminder scheduler is accurate.
    const existingProfile = await db.table('profiles').get(userId) as Profile & { synced: boolean } | undefined;
    if (!existingProfile) {
      let serverProfile: any = null;
      if (navigator.onLine) {
        const { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
        serverProfile = data;
      }
      if (serverProfile) {
        if (serverProfile.timezone !== browserTz) {
          await (supabase as any).from('profiles').update({ timezone: browserTz }).eq('id', userId);
          serverProfile.timezone = browserTz;
        }
        await db.profiles.put({ ...serverProfile, synced: true } as any);
      } else {
        const newProfile: Profile = {
          id: userId,
          display_name: null,
          email: userEmail ?? null,
          timezone: browserTz,
          created_at: new Date().toISOString(),
        };
        await db.profiles.put({ ...newProfile, synced: false });
        if (navigator.onLine) {
          await (supabase as any).from('profiles').upsert(newProfile);
          await db.profiles.update(userId, { synced: true } as any);
        }
      }
    }

    // Settings — also created by the trigger; fetch the server row instead of creating
    // a new-id row that would fail the settings_user_id_key unique constraint on sync.
    const existingSettings = await db.settings.where('user_id').equals(userId).first();
    if (!existingSettings) {
      let serverSettings: any = null;
      if (navigator.onLine) {
        const { data } = await supabase.from('settings').select('*').eq('user_id', userId).maybeSingle();
        serverSettings = data;
      }
      if (serverSettings) {
        await db.settings.put({ ...serverSettings, synced: true } as any);
      } else {
        const newSettings: Settings = {
          id: crypto.randomUUID(),
          user_id: userId,
          reminder_time: '20:00',
          quiet_hours_start: '22:00',
          quiet_hours_end: '07:00',
          push_enabled: false,
          email_enabled: false,
          avatar_name: 'Wobble',
          gratitude_threshold: 3,
          reduced_motion_override: false,
        };
        await db.settings.put({ ...newSettings, synced: false });
        if (navigator.onLine) {
          await (supabase as any).from('settings').upsert(newSettings, { onConflict: 'user_id' });
          await db.settings.update(newSettings.id, { synced: true } as any);
        }
      }
    }

    // Progress — also created by the trigger; fetch the server row for the same reason.
    const existingProgress = await db.progress.where('user_id').equals(userId).first();
    if (!existingProgress) {
      let serverProgress: any = null;
      if (navigator.onLine) {
        const { data } = await supabase.from('progress').select('*').eq('user_id', userId).maybeSingle();
        serverProgress = data;
      }
      if (serverProgress) {
        await db.progress.put({ ...serverProgress, synced: true } as any);
      } else {
        const newProgress: Progress = {
          id: crypto.randomUUID(),
          user_id: userId,
          cumulative_checkins: 0,
          avatar_stage: 1,
          xp: 0,
          current_streak: 0,
          longest_streak: 0,
          last_complete_date: null,
          freezes_available: 3,
          freezes_used: 0,
        };
        await db.progress.put({ ...newProgress, synced: false });
        if (navigator.onLine) {
          await (supabase as any).from('progress').upsert(newProgress, { onConflict: 'user_id' });
          await db.progress.update(newProgress.id, { synced: true } as any);
        }
      }
    }
  };

  // ── Compute and persist daily_status ────────────────────────────────────

  const computeDailyStatus = async (dateStr: string): Promise<DailyStatus | null> => {
    if (!user) return null;

    const entry = await db.journalEntries.where({ user_id: user.id, date: dateStr }).first();
    const allHabits = await db.habits.where({ user_id: user.id }).and(h => !h.archived_at).toArray();

    // Use noon to avoid DST edge cases
    const dateObj = new Date(`${dateStr}T12:00:00`);
    const todayHabits = getHabitsForDate(allHabits as any, dateObj);
    const completions = await db.habitCompletions.where({ user_id: user.id, date: dateStr }).toArray();

    // Gratitude threshold from settings (default 3)
    const settingsRow = await db.settings.where('user_id').equals(user.id).first();
    const threshold = settingsRow?.gratitude_threshold ?? 3;

    const emotionDone = entry != null && entry.mood != null;
    const filledGratitudes = [entry?.gratitude_1, entry?.gratitude_2, entry?.gratitude_3]
      .filter(Boolean).length;
    const gratitudeDone = filledGratitudes >= threshold;
    const habitsTotal = todayHabits.length;
    const habitsDone = todayHabits.filter(h => completions.some(c => c.habit_id === h.id)).length;
    const isComplete = emotionDone && gratitudeDone && (habitsTotal === 0 || habitsDone >= habitsTotal);

    const existing = await db.dailyStatus.where({ user_id: user.id, date: dateStr }).first();
    const wasComplete = existing?.is_complete ?? false;
    const statusId = existing?.id || crypto.randomUUID();

    const status: DailyStatus = {
      id: statusId,
      user_id: user.id,
      date: dateStr,
      emotion_done: emotionDone,
      gratitude_done: gratitudeDone,
      habits_done: habitsDone,
      habits_total: habitsTotal,
      is_complete: isComplete,
      completed_at: isComplete
        ? (existing?.completed_at || new Date().toISOString())
        : null,
    };

    await db.dailyStatus.put({ ...status, synced: false });
    if (navigator.onLine) {
      await (supabase as any).from('daily_status').upsert(status);
    }

    // If this day just flipped to complete, update progress
    if (isComplete && !wasComplete) {
      await updateProgressOnCompletion(dateStr);
    }

    return status;
  };

  // ── Update progress when a day completes ────────────────────────────────

  const updateProgressOnCompletion = async (dateStr: string) => {
    if (!user) return;

    const current = await db.progress.where('user_id').equals(user.id).first();
    if (!current) return;

    const yesterday = localDateString(new Date(Date.now() - 86_400_000));
    const today = localDateString();

    const prev = current.last_complete_date;
    let newStreak: number;

    if (prev === yesterday || prev === today) {
      // Continuing streak
      newStreak = prev === today ? current.current_streak : current.current_streak + 1;
    } else {
      // Gap: reset streak (gentle — no punishment framing)
      newStreak = 1;
    }

    const newCumulative = current.cumulative_checkins + 1;
    const newLongest = Math.max(current.longest_streak, newStreak);
    const newStage = computeAvatarStage(newCumulative);

    const updated: Progress = {
      ...current,
      cumulative_checkins: newCumulative,
      current_streak: newStreak,
      longest_streak: newLongest,
      last_complete_date: dateStr,
      avatar_stage: newStage,
    };

    await db.progress.put({ ...updated, synced: false });
    if (navigator.onLine) {
      await (supabase as any).from('progress').upsert(updated);
    }
  };

  // ── Main refresh ─────────────────────────────────────────────────────────

  const refresh = async () => {
    if (!user) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const today = localDateString();

    if (navigator.onLine) {
      await processSyncQueue();
      await syncTable('profiles', 'profiles', user.id);
      await syncTable('journalEntries', 'journal_entries', user.id);
      await syncTable('habits', 'habits', user.id);
      await syncTable('habitCompletions', 'habit_completions', user.id);
      await syncTable('dailyStatus', 'daily_status', user.id);
      await syncTable('progress', 'progress', user.id);
      await syncTable('settings', 'settings', user.id);
    }

    const [profileData, settingsData, progressData] = await Promise.all([
      db.table('profiles').get(user.id) as Promise<Profile | undefined>,
      db.table('settings').where('user_id').equals(user.id).first() as Promise<Settings | undefined>,
      db.table('progress').where('user_id').equals(user.id).first() as Promise<Progress | undefined>,
    ]);

    setProfile(profileData || null);
    // Supabase returns time columns as "HH:MM:SS" — strip seconds so <input type="time"> works
    if (settingsData) {
      const trimTime = (t: string | null | undefined) =>
        t ? t.slice(0, 5) : t;
      settingsData.reminder_time = trimTime(settingsData.reminder_time as any) as any;
      settingsData.quiet_hours_start = trimTime(settingsData.quiet_hours_start as any) as any;
      settingsData.quiet_hours_end = trimTime(settingsData.quiet_hours_end as any) as any;
    }
    setSettings(settingsData || null);
    setProgress(progressData || null);

    // Recompute today's status so avatar / completion state is always fresh
    const freshStatus = await computeDailyStatus(today);
    setTodayStatus(freshStatus);

    setLoading(false);
  };

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    // Initialize user rows then refresh
    initializeUser(user.id, user.email).then(() => refresh());
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // ── Data accessors ───────────────────────────────────────────────────────

  const getJournalEntry = async (date: string) => {
    if (!user) return null;
    const local = await db.journalEntries.where({ user_id: user.id, date }).first();
    if (local) return local as unknown as import('../types').JournalEntry;

    if (navigator.onLine) {
      const { data } = await supabase
        .from('journal_entries')
        .select('*')
        .eq('user_id', user.id)
        .eq('date', date)
        .single();
      if (data) {
        await db.journalEntries.put({ ...(data as Record<string, unknown>), synced: true, pending: false } as any);
        return data as unknown as import('../types').JournalEntry;
      }
    }
    return null;
  };

  const getHabits = async () => {
    if (!user) return [];
    const local = await db.habits.where({ user_id: user.id }).and(h => !h.archived_at).toArray();
    if (local.length > 0) {
      return local.map(h => {
        const { synced, ...rest } = h as unknown as Record<string, unknown>;
        return rest as unknown as import('../types').Habit;
      });
    }

    if (navigator.onLine) {
      const { data } = await supabase
        .from('habits')
        .select('*')
        .eq('user_id', user.id)
        .is('archived_at', null);
      if (data) {
        for (const h of data) await db.habits.put({ ...(h as Record<string, unknown>), synced: true } as any);
        return data as unknown as import('../types').Habit[];
      }
    }
    return [];
  };

  const getHabitCompletions = async (date: string) => {
    if (!user) return [];
    const local = await db.habitCompletions.where({ user_id: user.id, date }).toArray();
    if (local.length > 0) {
      return local.map(c => {
        const { synced, ...rest } = c as unknown as Record<string, unknown>;
        return rest as unknown as import('../types').HabitCompletion;
      });
    }

    if (navigator.onLine) {
      const { data } = await supabase
        .from('habit_completions')
        .select('*')
        .eq('user_id', user.id)
        .eq('date', date);
      if (data) {
        for (const c of data) await db.habitCompletions.put({ ...(c as Record<string, unknown>), synced: true } as any);
        return data as unknown as import('../types').HabitCompletion[];
      }
    }
    return [];
  };

  // ── Data mutators ────────────────────────────────────────────────────────

  const saveJournalEntry = async (entry: Partial<import('../types').JournalEntry> & { date: string }) => {
    if (!user) return;
    const existing = await db.journalEntries.where({ user_id: user.id, date: entry.date }).first();
    const id = existing?.id || crypto.randomUUID();

    const data = {
      id,
      user_id: user.id,
      ...entry,
      updated_at: new Date().toISOString(),
      created_at: existing?.created_at || new Date().toISOString(),
    };

    await db.journalEntries.put({ ...data, synced: false, pending: false } as any);
    await queueSync('journal_entries', existing ? 'update' : 'insert', data);

    if (navigator.onLine) {
      await (supabase as any).from('journal_entries').upsert(data);
      await db.journalEntries.update(id, { synced: true } as any);
    }

    // Recompute daily_status (which also updates progress if newly complete)
    const freshStatus = await computeDailyStatus(entry.date);
    setTodayStatus(freshStatus);

    // Refresh progress in state
    const updatedProgress = await db.progress.where('user_id').equals(user.id).first();
    if (updatedProgress) setProgress(updatedProgress as unknown as Progress);
  };

  const saveHabitCompletion = async (completion: Omit<import('../types').HabitCompletion, 'id' | 'actioned_at'>) => {
    if (!user) return;
    const id = crypto.randomUUID();
    const data = { ...completion, id, actioned_at: new Date().toISOString() };

    await db.habitCompletions.put({ ...data, synced: false } as any);
    await queueSync('habit_completions', 'insert', data);

    if (navigator.onLine) {
      await (supabase as any).from('habit_completions').upsert(data);
      await db.habitCompletions.update(id, { synced: true } as any);
    }

    // Recompute daily_status
    const freshStatus = await computeDailyStatus(completion.date);
    setTodayStatus(freshStatus);

    const updatedProgress = await db.progress.where('user_id').equals(user.id).first();
    if (updatedProgress) setProgress(updatedProgress as unknown as Progress);
  };

  const createHabit = async (habit: Omit<import('../types').Habit, 'id' | 'created_at' | 'user_id'>) => {
    if (!user) return null;
    const id = crypto.randomUUID();
    const data = { ...habit, id, user_id: user.id, created_at: new Date().toISOString() };

    await db.habits.put({ ...data, synced: false } as any);
    await queueSync('habits', 'insert', data);

    if (navigator.onLine) {
      await (supabase as any).from('habits').insert(data);
      await db.habits.update(id, { synced: true } as any);
    }

    // Recompute today status — habit list changed
    const today = localDateString();
    const freshStatus = await computeDailyStatus(today);
    setTodayStatus(freshStatus);

    return data as unknown as import('../types').Habit;
  };

  const updateHabit = async (id: string, updates: Partial<import('../types').Habit>) => {
    if (!user) return;
    await db.habits.update(id, { ...updates, synced: false } as any);
    await queueSync('habits', 'update', { id, ...updates });

    if (navigator.onLine) {
      await (supabase as any).from('habits').update(updates).eq('id', id);
      await db.habits.update(id, { synced: true } as any);
    }

    const today = localDateString();
    const freshStatus = await computeDailyStatus(today);
    setTodayStatus(freshStatus);
  };

  const deleteHabit = async (id: string) => {
    if (!user) return;
    await updateHabit(id, { archived_at: new Date().toISOString() } as Partial<import('../types').Habit>);
  };

  const updateSettings = async (updates: Partial<Settings>) => {
    if (!user) return;

    // If settings don't exist yet, create defaults first
    let current = settings;
    if (!current) {
      const fromDb = await db.settings.where('user_id').equals(user.id).first();
      if (fromDb) {
        current = fromDb as unknown as Settings;
      } else {
        // Still nothing — create fresh
        const newSettings: Settings = {
          id: crypto.randomUUID(),
          user_id: user.id,
          reminder_time: '20:00',
          quiet_hours_start: '22:00',
          quiet_hours_end: '07:00',
          push_enabled: false,
          email_enabled: false,
          avatar_name: 'Wobble',
          gratitude_threshold: 3,
          reduced_motion_override: false,
        };
        await db.settings.put({ ...newSettings, synced: false } as any);
        current = newSettings;
      }
    }

    const data = { ...current, ...updates };
    await db.settings.put({ ...data, synced: false } as any);
    await queueSync('settings', 'update', data);

    if (navigator.onLine) {
      await (supabase as any).from('settings').upsert(data);
      await db.settings.update(data.id, { synced: true } as any);
    }

    setSettings(data);
  };

  return (
    <AppDataContext.Provider value={{
      profile, settings, progress, todayStatus, loading,
      refresh, getJournalEntry, getHabits, getHabitCompletions,
      saveJournalEntry, saveHabitCompletion, createHabit, updateHabit, deleteHabit, updateSettings
    }}>
      {children}
    </AppDataContext.Provider>
  );
}

export function useAppData() {
  const context = useContext(AppDataContext);
  if (!context) throw new Error('useAppData must be used within AppDataProvider');
  return context;
}
