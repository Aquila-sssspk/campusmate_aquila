# KBU Connect

**One place for university announcements, a personalised feed and reliable deadline reminders.**

Built for the KBU Hackathon (11 December 2026) on top of the team's CampusMate codebase
(Django REST API + React/Vite).

> **Prototype notice.** KBU Connect is a hackathon prototype. It is not an official
> Kasem Bundit University service and is not endorsed by the university. All faculties,
> departments, offices, people and announcements in the seed data are **sample / demo
> content**. Faculty and department names are prefixed with "Sample".

## Judging criteria map (KBU Hackathon 2026 rubric)

**Live demo:** https://kbu-connect.vercel.app (use the **Quick demo login** buttons).

| Rubric area | What we show | Where in the app |
|---|---|---|
| **Idea: problem alignment** | Announcements are scattered across LINE groups, Facebook pages and posters; students miss deadlines. KBU Connect puts them in one feed and reminds students before registration closes. | Feed, Saved, reminders |
| **Idea: originality** | Audience targeting (faculty / department / year), relevance levels (Urgent → Optional), in-app registration forms with seat limits, a LINE-group QR shown only after registering, private notices to one student, and an FAQ assistant, all in one tool instead of a generic notice board. | Staff editor, detail page, Private notices tab, FAQ |
| **Idea: value for users** | *Student:* sees only what applies to them, ranked by urgency, never misses a deadline. *Office staff:* one place to publish, collect registrations (CSV export) and see views, saves and clicks. *Admin:* moderates reported posts. | Feed "For you", Dashboard, Responses, Moderation |
| **Implementation: core task** | Staff publishes → the right students see it → the student registers or saves → reminder. | Demo script below |
| **Implementation: completeness** | One end-to-end path on live data; simulated parts are listed below. | |
| **Implementation: technical** | Django REST API + React (Vite) on Vercel, PostgreSQL on Supabase. Permissions are checked on the server, not just hidden in the UI. Reminders are durable jobs with idempotent claims. 79 automated tests run on SQLite and Postgres. | `backend/apps/*`, `tests.py` |
| **Implementation: reliability** | Clear empty, loading and error states; validation messages on every form; the limitations are listed below rather than hidden. | |
| **UX/UI: user flow** | Role-based home pages, bottom tab bar on phones, the primary action (Register / Save) is the most prominent button. | |
| **UX/UI: hierarchy and consistency** | Warm & Modern design system: one palette, DM Sans, one icon set (Lucide), and shared button, card and badge styles. | `styles/warm.css` |
| **UX/UI: accessibility** | Visible keyboard focus, skip link, labelled inputs, AA-contrast text (charcoal on orange buttons), 44 px touch targets, responsive from 360 px to desktop. | |

### 3-minute demo script

1. **Login page.** Tap **International Office** (staff).
2. **Create announcement:** title, description, relevance **Important**, audience *Selected students* → Sample Faculty of IT, Year 2; turn on the registration form with a seat limit of 30; optionally add a poster and a LINE QR for after registration. **Publish.**
3. **Private notice:** **Private notices** → student ID `DEMO-6501` → "Please upload a passport copy" → Send.
4. Log out, tap **Student**. "For you" shows the new post near the top with its relevance badge. Open it → fill in the form → **Register**; the LINE QR appears. **Save** it for a reminder.
5. Feed → **Private notices** tab (count badge) → open the notice → **Mark as done**.
6. **FAQ assistant:** ask "I lost my student card".
7. Log out, tap **International Office** → Dashboard shows views, saves and registrations → **Responses** → **Export CSV**.
8. *(Optional)* As Student, **Report** a post; as **Admin**, open **Moderation** → Remove with a reason → the post disappears for students and the author is notified.

### Simulated or not production-ready (disclosed)

- **Email reminders:** reminder jobs are scheduled and processed (daily Vercel cron in the free tier, or the worker locally). Unless SMTP variables are set, emails are **logged to a database outbox, not delivered**.
- **All data is sample data:** faculties, departments, offices ("International Office" and "International Department" are demo accounts), people and announcements. Not official KBU information.
- **Quick demo login** buttons exist only for judging and must be removed before real use.
- **FAQ assistant** is keyword matching, not an AI model.
- No KBU single sign-on; accounts are email/password.

---

## What works

| Area | Status |
|---|---|
| Roles: Student, Staff, Admin; JWT auth (djangorestframework-simplejwt) | ✅ |
| Public sign-up creates **students only** (any `role` sent is ignored) | ✅ |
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
| Optional seat limit (enforced on the server with a row lock; "N of M seats left" / "Full") | ✅ |
| After-registration info shown only to registered students: message, link (e.g. LINE group) and image (e.g. LINE QR) | ✅ |
| Relevance level per post: Urgent, Important, Necessary (default), Optional (FYI); badges and "For you" ordering | ✅ |
| Private notices: staff find one student by exact student ID and send a personal notice (optional due date, "action required"); the student gets a notification, sees it under **Private notices** and can mark it done; staff see Read / Done status | ✅ |
| FAQ assistant: everyone can ask a question in their own words; keyword matching (no AI service) ranks answers; staff add/edit their own entries, admins all; sample entries are marked demo | ✅ |
| Students report a post; admin **Moderation** page to remove (with reason, author notified), restore or dismiss reports | ✅ |
| "Archive from feeds on" date in the editor: after it, the post leaves student feeds and staff see it marked Expired. (Pin to top: API and 📌 badge only.) | ✅ |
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

3. Deploy. The backend build runs `migrate` and `seed_demo` against Supabase (idempotent; it
   never resets data), so the demo accounts above work on the deployed site.
4. Check: `https://<your-app>.vercel.app/api/health/` should return `{"status": "ok"}`, then
   sign in at `https://<your-app>.vercel.app/`.

Notes:
- `crons` in `vercel.json` calls the reminder worker daily at 08:00 Bangkok time (Hobby plans
  allow daily crons only). On Pro you can change the schedule to e.g. `*/5 * * * *`.
- Without `SMTP_*` variables, reminders are stored in the dev outbox table (Django admin) and are **not delivered**.
- The database settings disable persistent connections, server-side cursors and prepared
  statements, as required by Supabase's transaction pooler. The test suite passes against
  PostgreSQL 16 locally; the Vercel deployment itself has not been verified from this repo.

## Demo accounts

The login page has **Quick demo login** buttons for Student, Staff, Admin, International Office
and International Department. They only fill in these sample credentials; the server checks
the password and role as usual. Remove them before any real use.

| Role | Email | Password | Notes |
|---|---|---|---|
| Student | `student@kbuconnect.test` | `Student@1234` | Sample Faculty of IT, Software Dev., Year 2; follows Trips, Clubs |
| Student | `student2@kbuconnect.test` | `Student@1234` | Sample Faculty of Business, Marketing, Year 1 |
| Staff | `staff@kbuconnect.test` | `Staff@1234` | Sample Student Affairs Office |
| Staff | `staff2@kbuconnect.test` | `Staff@1234` | Sample Academic Office |
| Staff | `intl.office@kbuconnect.test` | `Staff@1234` | Demo account publishing as "International Office" |
| Staff | `intl.dept@kbuconnect.test` | `Staff@1234` | Demo account publishing as "International Department" |
| Admin | `admin@kbuconnect.test` | `Admin@1234` | Manages all announcements; also a Django superuser (`/admin/`) |

Staff and admin accounts can only be created by an admin (Django admin or `createsuperuser`).

## Email configuration

| Variable | Meaning |
|---|---|
| `SMTP_HOST` | Empty → **local dev outbox**: emails are saved in the database (Django admin → Email outboxs, or `GET /api/outbox/` as an admin). They are **not delivered**. Set it to send through a real SMTP server. |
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
python manage.py test apps                    # 58 tests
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
   Run it again to show `sent=0` (no duplicates). Open Django admin (`/admin/`, admin account) →
   **Email outboxs**: the reminder is there with transport `dev-outbox` (not delivered).
   The in-app outbox page was removed at the team's request.
4. **Staff changes the location.** As staff, **Edit** the trip, change the location and
   **Save changes**. The banner explains no new "new announcement" notification is sent.
   The dashboard shows unique views, saves and link clicks.
5. **Student receives an update.** As the student, open **Notifications**: "Updated: … The
   location changed." links back to the announcement with the new location.

Also worth showing: the seeded "Merit scholarship" (Closing soon, saved without a reminder
because it was saved inside the last 24 h), "Inter-faculty futsal" (Registration closed,
Register disabled), and "Weekend volunteering trip" (Cancelled).

Extra: as staff open **Private notices**, look up `DEMO-6501`, send a notice; as the student
open the notification, then **Mark as done**; staff now see "Done". Try **FAQ assistant** with
"I lost my student card".

## API overview

All endpoints except login/register/refresh/meta need `Authorization: Bearer <access>`.

| Method | Endpoint | Who | Notes |
|---|---|---|---|
| POST | `/api/auth/login/`, `/api/auth/refresh/`, `/api/auth/logout/` | All | JWT |
| POST | `/api/auth/register/` | Public | Always creates a student |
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
| GET | `/api/outbox/` | Admin | Email log (not shown in the UI) |
| GET | `/api/students/lookup/?student_id=` | Staff / Admin | Exact match only, no browsing of students |
| GET/POST/DELETE | `/api/notices/`, POST `/api/notices/{id}/read\|complete/` | Student (own) / Staff (sent) / Admin | Private notices |
| GET/POST/PATCH/DELETE | `/api/faqs/?q=` | Read: signed in; write: Staff (own) / Admin | FAQ search |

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
- Deployed as a test instance (Vercel + Supabase free tiers); no production hardening review beyond the existing CampusMate checklist.
- Vercel free-tier cron runs once a day, so on the live demo a reminder can be up to a day late; the local worker runs every minute.
