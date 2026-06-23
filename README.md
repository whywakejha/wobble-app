# Wobble 🌟

A private, single-user journaling and habit-tracking Progressive Web App (PWA). Built to make daily reflection effortless and rewarding — with a warm, wibbly wobbly companion that grows with your consistency.

## Features

- **Daily Check-in** — Log your mood, three gratitudes, and optional thoughts in under 60 seconds
- **Flexible Habit Tracker** — Daily, specific-day-of-week, and one-off habits with complete/skip actions
- **Wobble Avatar** — A cheerful, animated companion that responds to your check-ins (never guilt, never shame)
- **Insights & Patterns** — Mood trends, habit completion rates, and weekly recaps
- **Offline-first** — Check in even without internet; syncs when you reconnect
- **Gentle Reminders** — Web push notifications + email fallback (optional, configurable)
- **Data Export & Delete** — Full ownership of your data

## Tech Stack

- **Frontend:** React 18 + TypeScript + Vite + Tailwind CSS + Recharts
- **Backend:** Supabase (Postgres, Auth, Edge Functions)
- **PWA:** Service Worker + Web App Manifest + Offline IndexedDB (Dexie.js)
- **Push:** Web Push API (VAPID) + Email fallback

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Environment variables

Create a `.env` file in the project root:

```
VITE_SUPABASE_URL=https://yulaaoirlvygapsauqdi.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inl1bGFhb2lybHZ5Z2Fwc2F1cWRpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODIwNDI4NzYsImV4cCI6MjA5NzYxODg3Nn0.OS7mstNqvSyMZVKGMrggH3e8KKoIGDUfv_Tmh3LKN9U
```

> **Note:** For Web Push notifications, you also need `VITE_VAPID_PUBLIC_KEY`. Generate VAPID keys with `npx web-push generate-vapid-keys` and store the private key in a Supabase Edge Function secret.

### 3. Supabase Setup

The database schema is already applied via migration. The Supabase project is `wobble-journal` (ref: `yulaaoirlvygapsauqdi`).

To enable passwordless email login, configure **Auth → Email** in your Supabase dashboard:
- Enable "Confirm email" or use Magic Link
- Set the site URL to your deployed domain (e.g., `https://wobble-app.vercel.app`)

### 4. Run locally

```bash
npm run dev
```

### 5. Build for production

```bash
npm run build
```

The `dist/` folder contains the static PWA ready for deployment.

## Deploying

### Static hosting (Vercel/Netlify/Firebase)

1. Build the app: `npm run build`
2. Deploy the `dist/` folder
3. Set the site URL in Supabase Auth settings

### Supabase Edge Functions (for push notifications)

Create a `send-push` Edge Function for scheduled reminders:

```bash
supabase functions new send-push
```

See `supabase/functions/` for the function template (to be deployed separately).

## PWA Installation

### iOS (iPhone/iPad)
1. Open the app in Safari
2. Tap the **Share** button
3. Tap **Add to Home Screen**
4. Launch from the home screen icon for full PWA experience + push notifications

### Android
1. Open the app in Chrome
2. Tap the menu → **Add to Home Screen**

### Desktop
Chrome/Edge will show an install prompt automatically.

## Project Structure

```
wobble-app/
├── public/              # PWA assets (icons, manifest, service worker)
├── src/
│   ├── components/      # Reusable components (Avatar, Layout, CheckInProgress)
│   ├── hooks/           # Custom hooks (Auth, AppData, PWA, Push)
│   ├── lib/             # Supabase client, Dexie DB, types
│   ├── pages/           # Route pages (Home, CheckIn, Habits, Insights, Settings, Login)
│   ├── types/           # TypeScript type definitions
│   └── utils/           # Helper functions (date, habit scheduling, streaks)
└── supabase/
    └── migrations/      # Database schema migrations
```

## Design Principles

This app follows **Self-Determination Theory** (autonomy, competence, relatedness) and explicitly avoids guilt-based mechanics:

- The avatar **never** depicts sadness, sickness, or decay
- Missing days **never** cause regression or streak shaming
- Reminders are **neutral** and ritual-framed
- The **payoff** is self-insight, not gamification points

## License

Personal use. Built with care for your daily reflection practice.
