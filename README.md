# 2027 Life Command Centre

Private, invite-only personal operating system for 2027. FOCUS. BUILD. CONSOLIDATE. GROW.

- **App:** Next.js 15 (App Router) PWA, Tailwind CSS v4, installable on Android/Windows/Mac.
- **Backend:** Supabase (Auth, Postgres with row-level security, Storage). Project ref `irkkigkccgtqcrjvzklx` (eu-west-2).
- **Hosting:** Netlify (`netlify.toml`).

## Security model
- No public registration: a database trigger rejects any sign-up whose email has not been invited (`public.invitations`).
- Every row has an `owner_id`; RLS allows the owner, and future delegated users only for modules granted in `module_permissions`.
- The Family module can never be delegated (constraint + policy). Rows marked `is_private` are owner-only.
- Manual goal progress changes require an explanation and are written to an append-only log.
- Historical August 2026 finance figures live in `fin_reference_figures` and are never used as balances.

## First run
1. Add the owner invitation (run once in the Supabase SQL editor):
   `insert into public.invitations(email, role) values ('<owner email>', 'owner');`
2. Open the app, choose "I have an invitation", and create a strong password. The 2027 goals, milestones, businesses, categories, habits and review schedules are seeded automatically.
3. In Supabase → Authentication → Sign In / Providers, turn off "Allow new users to sign up" after the owner account exists, and set the minimum password length to 12.

## Develop
```
cp .env.example .env.local
npm install
npm run dev
```
Migrations are in `supabase/migrations` (already applied to the project).
