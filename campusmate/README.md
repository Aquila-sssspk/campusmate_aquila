# KBU Connect

**One place for university announcements, a personalised feed and reliable deadline reminders.**

Built for the KBU Hackathon (11 December 2026) on top of the team's CampusMate codebase
(Django REST API + React/Vite).

> **Prototype notice.** KBU Connect is a hackathon prototype. It is not an official
> Kasem Bundit University service and is not endorsed by the university. All faculties,
> departments, offices, people and announcements in the seed data are **sample / demo
> content**. Faculty and department names are prefixed with "Sample".

---

## What works

| Area | Status |
|---|---|
| Roles: Student, Staff, Admin; JWT auth (djangorestframework-simplejwt) | ✅ |
| Microsoft-verified signup creates **student accounts** | ✅ |
| Server-side permissions: staff manage **their own** posts, admins manage all | ✅ |
| Student profile: faculty, department, year, followed categories, email reminder toggle | ✅ |
| Feed: "For you" (audience-matched, followed categories first) and "All announcements" (eligibility shown) | ✅ |
| Search (title + description), category filter, loading / empty / error states | ✅ |
| "Closing soon", "Registration closed", "Cancelled" states | ✅ |
| Detail page with event date, location, deadline, validated action link, Save & remind me | ✅ |
| Saved list: upcoming deadlines first, closed/cancelled kept with labels, remove | ✅ |
| In-app notifications: on first publish (matching students), on date/deadline/location change and cancellation (savers) | ✅ |
| 24-hour deadline email reminder: durable jobs, idempotent worker, reschedule/cancel rules | ✅ |
| Email: SMTP adapter + **local dev outbox** (not delivered) when SMTP is not configured | ✅ |
| Staff dashboard: Draft / Published / Archived / Cancelled, create, edit, preview, publish, archive, cancel (with confirmation) | ✅ |
| Delete announcements (owner/admin, with confirmation) | ✅ |
| Poster image per announcement (JPG/PNG/WebP/GIF, ≤ 2 MB, stored in the database) | ✅ |
| Custom in-app registration form per announcement (presets: name, student ID, phone, major, year + custom fields), profile pre-fill, edit/withdraw, staff response table and CSV download | ✅ |
| Metrics per post: unique student views, current saves, link clicks (labelled as clicks, not registrations) | ✅ |
| Responsive UI with phone bottom navigation, visible focus, skip link, semantic forms | ✅ |

## Project structure

```
campusmate/
├── backend/                     Django 5 + DRF
│   ├── apps/accounts/           User (email login, role, student profile), auth endpoints, seed_demo command
│   ├── apps/announcements/      Announcement, saves, views, clicks
│   │   ├── rules.py             pure rules: audience matching, registration state, URL validation
│   │   └── services.py          publish / update / archive / cancel / save (permission checks live here)
│   ├── apps/notifications/      Notification, ReminderJob, EmailOutbox
│   │   ├── reminders.py         scheduling + idempotent processing
│   │   ├── email.py             SMTP adapter / dev outbox
│   │   └── management/commands/process_reminders.py   the reminder worker
│   ├── apps/inquiries/          CampusMate inquiries API (kept, but no longer shown in the UI)
│   └── apps/core/catalog.py     categories + SAMPLE faculties/departments
└── frontend/                    React 18 + Vite
    └── src/pages/{auth,student,staff,shared}
```

## Setup (local, no paid services)

Requirements: Python 3.11+, Node.js 18+. SQLite is used by default; MySQL still works
(set `DB_ENGINE=mysql` and the `DB_*` variables).

### 1. Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                 # Windows: copy .env.example .env

python manage.py migrate             # create the database
python manage.py seed_demo --reset   # demo users + announcements (dates relative to now)
python manage.py runserver           # http://127.0.0.1:8000/api/
```

> **Coming from the old CampusMate schema?** The initial migrations were rebuilt for KBU
> Connect. Delete `backend/db.sqlite3` (or drop the MySQL database) and run `migrate` again.

### 2. Frontend

```bash
cd frontend
npm install
npm run dev                          # http://localhost:5173 (proxies /api to Django)
```

### 3. Reminder worker

```bash
cd backend
python manage.py process_reminders             # process due reminders once
python manage.py process_reminders --loop 60   # keep running locally, every 60 s
```

For a live demo without waiting a day, you can process reminders **as if** it were a
later time (demo/testing only):

```bash
python manage.py process_reminders --simulate-now "2026-12-13T12:30+07:00"
```

**Production scheduling.** Run `python manage.py process_reminders` every 1–5 minutes
from a scheduler (cron, systemd timer, Kubernetes CronJob, or a managed scheduler), e.g.:

```cron
*/5 * * * * cd /srv/kbu-connect/backend && .venv/bin/python manage.py process_reminders >> /var/log/kbu-reminders.log 2>&1
```

Running it more often, twice, or concurrently is safe: each job is claimed with a
conditional `UPDATE` (only one worker wins), each sent email has a one-to-one link to its
job, and a job already sent for a given deadline is never sent again.

## Deploy a test instance (Vercel + Supabase)

One Vercel project serves both parts using [Vercel Services](https://vercel.com/docs/services)
(beta): the React app (`frontend/`) at `/` and the Django API (`backend/`) at `/api`, `/admin`
and `/static`. Supabase provides Postgres. Config: `vercel.json`, `backend/pyproject.toml`.

1. **Supabase:** create a project (region: Southeast Asia / Singapore). Open **Connect** and copy
   the **Transaction pooler** connection string (port 6543). Replace `[YOUR-PASSWORD]` with the
   database password.
2. **Vercel:** *Add New → Project → Import* this GitHub repository (the Vercel GitHub app needs
   access to the organization). Set **Root Directory** to `campusmate`. Before deploying, add
   these **Environment Variables**:

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | the Supabase transaction pooler string from step 1 |
   | `DJANGO_SECRET_KEY` | a long random string |
   | `CRON_SECRET` | another long random string (protects `/api/cron/reminders/`) |

3. Deploy. The backend build runs migrations against Supabase. Demo seed accounts are only for isolated demo databases.
4. Check: `https://<your-app>.vercel.app/api/health/` should return `{"status": "ok"}`, then
   sign in at `https://<your-app>.vercel.app/`.

Notes:
- `crons` in `vercel.json` calls the reminder worker daily at 08:00 Bangkok time (Hobby plans
  allow daily crons only). On Pro you can change the schedule to e.g. `*/5 * * * *`.
- Without `SMTP_*` variables, reminders go to the dev outbox page and are **not delivered**.
- The database settings disable persistent connections, server-side cursors and prepared
  statements, as required by Supabase's transaction pooler. The test suite passes against
  PostgreSQL 16 locally; the Vercel deployment itself has not been verified from this repo.

## Microsoft student signup

Use a single-tenant Microsoft Entra **Web** app for KBU. Register the redirect URI
`<FRONTEND_URL>/api/auth/microsoft/callback/`. The React app and Django API must share
an origin (the Vite proxy provides this locally). Configure the tenant ID, client ID,
and client secret using the `MICROSOFT_*` settings in `.env.example`. Keep the secret on the backend.

- Assign the `KBU.Student` Entra app role to approved students or the university-managed
  student group. For a small approved roster, set `MICROSOFT_STUDENT_OBJECT_IDS` to comma-separated
  Entra object IDs.
- Set `MICROSOFT_STUDENT_EMAIL_DOMAINS` to the exact student email domains. Set
  `MICROSOFT_TRUSTED_EMAIL_CLAIM` only if KBU IT confirms that claim reliably supplies the
  official address. Otherwise, configure SMTP so students can prove mailbox ownership
  with a link opened in the same browser as signup.
- Students choose a KBU Connect password and enter their profile during signup. Future
  sign-ins use the local email and password. Django account deactivation is required to
  cut off local access when KBU deprovisions an account.
- Existing accounts are not linked by email. Resolve collisions administratively.
  On an existing deployment, remove or disable seeded accounts before giving real
  students access. The build does not seed demo users automatically.

## Demo accounts

| Role | Email | Password | Notes |
|---|---|---|---|
| Student | `student@kbuconnect.test` | `Student@1234` | Sample Faculty of IT, Software Dev., Year 2; follows Trips, Clubs |
| Student | `student2@kbuconnect.test` | `Student@1234` | Sample Faculty of Business, Marketing, Year 1 |
| Staff | `staff@kbuconnect.test` | `Staff@1234` | Sample Student Affairs Office |
| Staff | `staff2@kbuconnect.test` | `Staff@1234` | Sample Academic Office |
| Admin | `admin@kbuconnect.test` | `Admin@1234` | Manages all announcements; also a Django superuser (`/admin/`) |

Staff and admin accounts can only be created by an admin (Django admin or `createsuperuser`).

## Email configuration

| Variable | Meaning |
|---|---|
| `SMTP_HOST` | Empty → **local dev outbox**: emails are saved in the database and shown at **Email outbox (dev)** in the app. They are **not delivered**. Set it to send through a real SMTP server. |
| `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_USE_TLS` | SMTP connection settings |
| `EMAIL_FROM` | Sender address |
| `FRONTEND_URL` | Base URL used for links inside emails |

The SMTP path uses Django's standard SMTP backend but has **not** been tested against a
real mail server in this prototype. Every email (SMTP or not) is also recorded in the
outbox table with its transport.

## Tests, lint and build

```bash
# backend
cd backend
python manage.py test apps
pip install -r requirements-dev.txt && ruff check .

# frontend
cd frontend
npm run lint
npm run build
```

Focused tests cover: role and ownership enforcement (API level), public sign-up role
restriction, audience matching (OR within a field, AND across fields, empty = no
restriction), draft/archived/scheduled visibility, registration deadline boundaries
(exactly 24 h, exactly at the deadline), URL validation, publish-notification idempotency,
and reminder scheduling, rescheduling, cancellation (unsave, cancel, reminders off,
deadline moved into the last 24 h) and duplicate prevention.

## Demo walkthrough (about 3 minutes)

1. **Staff publishes a targeted trip.** Sign in as `staff@kbuconnect.test`. Click
   **Create announcement**. Title "Ayutthaya heritage study trip", category **Trips**,
   audience **Selected students → Sample Faculty of Information Technology + Year 2**.
   Set the event date 5 days ahead and the registration deadline 3 days ahead (the form
   says these are **Bangkok time**), a location, button label "Register" and a link.
   Click **Save & preview** to show the draft preview, go back and **Publish**.
2. **Student finds and saves it.** In another browser/incognito window sign in as
   `student@kbuconnect.test`. The bell shows a new notification and the trip is at the top
   of **For you** (Trips is a followed category). Open it and tap **Save & remind me**: the
   toast shows when the reminder is scheduled. (Optional: sign in as `student2` to show the
   trip is not in their "For you" but is visible under "All announcements" as not targeted.)
3. **Reminder appears in the local email outbox.** Run the worker as if it were ~24 hours
   before the deadline:
   `python manage.py process_reminders --simulate-now "<deadline minus 23h59m, with +07:00>"`.
   Run it again to show `sent=0` (no duplicates). As the student, open **Email outbox (dev)**:
   the reminder is there, clearly marked **Not delivered (dev outbox)**.
4. **Staff changes the location.** As staff, **Edit** the trip, change the location and
   **Save changes**. The banner explains no new "new announcement" notification is sent.
   The dashboard shows unique views, saves and link clicks.
5. **Student receives an update.** As the student, open **Notifications**: "Updated: … The
   location changed." links back to the announcement with the new location.

Also worth showing: the seeded "Merit scholarship" (Closing soon, saved without a reminder
because it was saved inside the last 24 h), "Inter-faculty futsal" (Registration closed,
Register disabled), and "Weekend volunteering trip" (Cancelled).

## API overview

All endpoints except login/refresh/Microsoft signup/meta need `Authorization: Bearer <access>`.

| Method | Endpoint | Who | Notes |
|---|---|---|---|
| POST | `/api/auth/login/`, `/api/auth/refresh/`, `/api/auth/logout/` | All | JWT |
| GET/POST | `/api/auth/microsoft/setup/` | Student signup | Reads verified setup state or completes registration |
| GET/PATCH | `/api/auth/me/` | Signed in | Profile; `role` is read-only |
| GET | `/api/meta/` | Public | Categories, sample faculties/departments |
| GET | `/api/announcements/?tab=for_you\|all&search=&category=` | Signed in | Student feed |
| GET | `/api/announcements/{id}/` | Signed in | Records a unique view for students |
| POST/PATCH/DELETE | `/api/announcements/…` | Staff (own) / Admin | DELETE only for drafts |
| POST | `/api/announcements/{id}/publish\|archive\|cancel/` | Staff (own) / Admin | |
| POST/DELETE | `/api/announcements/{id}/save/` | Student | Save / unsave |
| POST | `/api/announcements/{id}/click/` | Signed in | Records a click, returns the validated URL |
| GET | `/api/announcements/manage/?status=` | Staff / Admin | Dashboard list with metrics |
| GET | `/api/saved/` | Student | Saved list |
| GET | `/api/notifications/`, POST `/api/notifications/{id}/read/`, `/read-all/` | Signed in | Own inbox only |
| GET | `/api/outbox/` | Signed in | Own emails (admins: all) |

## Assumptions and design decisions

- **Stack:** extends the existing Django/DRF + React/Vite code rather than starting a new
  Next.js app, as the team chose. SQLite is the default for local development.
- **Times:** stored in UTC (Django `USE_TZ=True`), displayed in Asia/Bangkok. The staff
  editor interprets entered dates as Bangkok time (UTC+7, no daylight saving).
- **Cancelled posts stay visible** in the feed with a Cancelled label so students who saw
  them are not confused; drafts and archived posts are never shown to students.
- **Publish notifications are sent once per post**, guarded by `publish_notified_at`; editing,
  archiving and re-publishing never re-notify.
- **Change notifications** go to students who saved the post, for changes to the event date,
  registration deadline or location of a published post, and on cancellation.
- **Reminders:** one per (student, post). If a deadline is moved after a reminder was sent,
  a new reminder is scheduled for the new deadline (if it is still more than 24 h away).
- **Audience targeting is relevance, not access control.** Every student can browse all
  published posts; "All announcements" shows whether each one targets them.
- A student with an incomplete profile only matches "All students" posts and fields their
  profile leaves empty are treated as not matching a restricted field.
- **In-app registration** was added at the team's request (originally out of scope). Registering also
  saves the post, so the student gets change notifications and the deadline reminder.
- The CampusMate **inquiries** API is kept but its screens were removed from the UI because
  chat/comment-like features are out of scope for KBU Connect.

## Known limitations

- SMTP delivery is implemented but untested with a real server; the default is the dev outbox.
- A worker that crashes after the SMTP server accepted a message but before marking the job
  sent can, after the 15-minute stale-lock recovery, send that one reminder again.
- The "For you" feed is computed in Python per request: fine for a demo, would need
  database-side filtering at scale.
- No password reset, email verification or rate limiting beyond DRF throttles.
- Posters are stored in Postgres (fine for a demo; use object storage such as Supabase Storage at scale).
  Only images are accepted; documents are linked, not uploaded.
- Not deployed; no production hardening review beyond the existing CampusMate checklist.
