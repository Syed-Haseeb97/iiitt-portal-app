# IIIT Tiruchirappalli — Student Portal Mobile App

Full-stack mobile application (Vite + React + TypeScript + Capacitor Android + Vercel Serverless API + Neon Postgres) for IIIT Tiruchirappalli students, Class Representatives (CRs), Lecturers, and Administrators.

## Architecture & Stack

- **Mobile & Web UI**: Vite + React 19 + Tailwind CSS v4 (Editorial Precision Light Mode) wrapped in **Capacitor** (`in.ac.iiitt.portal`) for Android APK & installable PWA.
- **Database**: **Neon Serverless Postgres** (`db/schema.sql`, auto-migrated and seeded on first request via `api/_lib/db.ts`).
- **Authentication**: Passwordless `@iiitt.ac.in` 6-digit Email OTP via **Resend** + HMAC-SHA256 JWT sessions (`jose`).
- **Phone Notifications**:
  - **Instant alerts**: Published CR/Lecturer/Admin notices trigger immediate Firebase Cloud Messaging (FCM HTTP v1) push notifications + in-app/Capacitor local alerts.
  - **24-hour prior reminders**: Notices with an optional `eventAt` date/time automatically schedule device-level Capacitor `LocalNotifications` AND trigger server-side FCM pushes via `/api/cron/notifications` (Vercel Cron + 15-minute GitHub Actions schedule).
- **Private Discord Telemetry**: `api/_lib/discord.ts` sends real-time embeds to `DISCORD_WEBHOOK_URL` on logins/new registrations (with Total Members, DAU, and 15m Active counts), CR notice uploads, roll-call submissions, attendance corrections, and a daily summary digest.

## Local Development

```bash
npm install
npm run typecheck
npm run build
```

For full-stack local testing with Vercel serverless functions:

```bash
npx vercel dev
```

## Android Mobile Build (Capacitor)

1. Set `VITE_API_BASE_URL=https://your-deployment.vercel.app` in `.env.local` before building the native bundle.
2. (Optional, for background FCM push when closed) Place your Firebase `google-services.json` inside `android/app/` and set `FIREBASE_SERVICE_ACCOUNT_JSON` in Vercel environment variables.
3. Build and sync to Android:

```bash
npm run cap:sync
npm run cap:android
```

## Environment Variables (`.env.example`)

- `DATABASE_URL` — Neon Postgres connection string (provisioned by Omni)
- `RESEND_API_KEY` — Resend API key for institutional OTP emails (provisioned by Omni)
- `JWT_SECRET` — Secret key for signing 30-day session tokens
- `CRON_SECRET` — Bearer secret protecting `/api/cron/notifications`
- `DISCORD_WEBHOOK_URL` — Private Discord webhook URL for user login, DAU, and activity telemetry
- `FIREBASE_SERVICE_ACCOUNT_JSON` — Optional Firebase service account JSON for FCM HTTP v1 remote push
- `VITE_API_BASE_URL` — Deployed Vercel API base URL for native Android APK builds
