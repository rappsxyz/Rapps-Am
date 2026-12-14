# Rapps AM — Manga Edition

Manga-inspired web dashboard for AM Multi Service. Built as a static frontend with Supabase Auth, Postgres and Realtime.

## Stack
- HTML, CSS, vanilla JavaScript modules
- Supabase JS v2.120.0 (pinned CDN import)
- Supabase Auth + Postgres + Realtime
- GitHub repository: https://github.com/rappsxyz/Rapps-Am

## Supabase project
- Project ref: `qmmvbxwdsueenxmbjndk`
- Region: `ap-southeast-1` (Singapore)
- Public project URL and publishable key are in `config.js`.
- The publishable key is intended for browser use. Never add a Supabase secret/service_role key to frontend files or Git.

## Run locally
Serve this folder from a local web server (ES modules do not work reliably from file://). For example:
```bash
npx serve .
```
Open the local URL shown by the server.

## Current features
- Sign up and sign in with Supabase Auth
- Profile, membership, and quota display
- Notification inbox
- Service job history
- AM Server 1–3 status display
- Realtime refresh for server status, notifications, and jobs
- Responsive manga-inspired layout

## Database
Migrations create:
- `profiles`
- `notifications`
- `service_jobs`
- `server_status`

RLS is enabled on all four tables. Users can read only their own profile, notifications and job history. Browser users can only update profile display fields and notification read timestamps. Plan, quota, Telegram linkage, jobs and server status must be changed by trusted server-side code.

Realtime publication is enabled for notifications, service jobs and server status.

## Integration status
The website UI and database foundation are in place. The actual AM generation endpoint and Telegram bot event bridge are **not connected yet**. The generator is intentionally disabled until the existing bot's API contract is reviewed. Do not send user requests to an unverified endpoint.

Next integration steps:
1. Connect the current AM bot to Supabase using a server-side secret key stored only in Pterodactyl environment/config secrets.
2. Map existing Telegram users to web profiles (verified Telegram account linking).
3. Make bot and web usage call the same atomic quota-check function.
4. Have the bot write server status, jobs and notifications to Supabase.
5. Add an authenticated server-side AM gateway that calls the existing AM API and records results.

## Security notes
- Never commit service_role/secret keys, Telegram bot tokens, or AM API credentials.
- Keep authorization decisions out of user-editable Auth metadata.
- Do not grant browser users permission to modify plan, quota, server status or job records.
- Review RLS and Supabase security advisors before production use.
