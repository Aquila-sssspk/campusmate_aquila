# CampusMate — Your Campus. One Place.

University announcements and student inquiry portal.

- **Backend:** Django 5 + Django REST Framework + MySQL, JWT authentication
- **Frontend:** React 18 + Vite + React Router, using the original Navy & Cream design system

---

## Project structure

```
campusmate/
├── docker-compose.yml          # MySQL + API + React in one command (optional)
├── backend/
│   ├── manage.py
│   ├── requirements.txt
│   ├── .env.example            # copy to .env
│   ├── Dockerfile
│   ├── config/                 # Django project: settings, urls, wsgi/asgi
│   ├── scripts/
│   │   ├── create_database.sql # creates the MySQL database + user
│   │   └── entrypoint.sh       # Docker startup (wait for DB, migrate, seed)
│   └── apps/
│       ├── core/               # shared permissions, pagination, base model
│       ├── accounts/           # custom User (email login, student/staff role), JWT auth
│       │   └── management/commands/seed_demo.py
│       ├── announcements/      # announcements CRUD, visibility rules, stats
│       └── inquiries/          # student questions, staff responses, stats
└── frontend/
    ├── package.json
    ├── vite.config.js          # proxies /api -> Django in development
    ├── index.html
    └── src/
        ├── main.jsx / App.jsx  # providers + routes
        ├── api/                # axios client (JWT + auto refresh) and endpoint modules
        ├── context/            # AuthContext, ToastContext
        ├── hooks/              # useAsync, useDebounce
        ├── components/
        │   ├── layout/         # AppLayout, Sidebar, Topbar, MobileHeader, Footer
        │   ├── routing/        # ProtectedRoute, RoleRoute
        │   └── ui/             # StatusBadge, StatCard, Pagination, Spinner, ...
        ├── pages/
        │   ├── auth/           # LoginPage
        │   ├── student/        # Dashboard, Announcements, Inquiries, Help
        │   ├── staff/          # Staff dashboard, manage announcements/inquiries
        │   └── shared/         # Profile, 404
        ├── constants/ utils/
        └── styles/             # style.css (original) + additions.css
```

---

## Option A — Run locally (recommended for development)

### 1. Requirements
- Python 3.11+
- Node.js 18+
- MySQL 8

### 2. Create the MySQL database

```bash
cd backend
mysql -u root -p < scripts/create_database.sql
```

This creates database `campusmate` and user `campusmate` / `campusmate_password`.
Change the password in the script **and** in `.env` for anything beyond local use.

### 3. Backend

```bash
cd backend
python -m venv venv
# Windows:  venv\Scripts\activate
# macOS/Linux:
source venv/bin/activate

pip install -r requirements.txt
cp .env .env          # Windows: copy .env .env

python manage.py migrate
python manage.py seed_demo    # demo users, announcements, inquiries
python manage.py runserver
```

API: http://127.0.0.1:8000/api/  ·  Django admin: http://127.0.0.1:8000/admin/

> No MySQL yet? Set `DB_ENGINE=sqlite` in `.env` to try the app with SQLite.

### 4. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173

### Demo accounts

| Role    | Email                      | Password       |
|---------|----------------------------|----------------|
| Student | student@university.ac.th   | Student@1234   |
| Staff   | admin@university.ac.th     | Admin@1234     |

The staff account is also a Django superuser, so it can sign in to `/admin/`.

---

## Option B — Docker

```bash
docker compose up --build
```

Starts MySQL, runs migrations, seeds demo data, and serves the API on :8000 and React on :5173.

---

## Run the tests

```bash
cd backend
python manage.py test apps          # uses MySQL (needs test_campusmate privileges)
DB_ENGINE=sqlite python manage.py test apps   # or run against SQLite
```

---

## API reference

All endpoints except login/register/refresh need `Authorization: Bearer <access token>`.
List endpoints are paginated: `?page=2&page_size=20` → `{count, next, previous, results}`.

### Auth
| Method | Endpoint              | Description                                  |
|--------|-----------------------|----------------------------------------------|
| POST   | `/api/auth/login/`    | `{email, password}` → `{access, refresh, user}` |
| POST   | `/api/auth/refresh/`  | `{refresh}` → new `{access, refresh}`        |
| POST   | `/api/auth/logout/`   | `{refresh}` — blacklists the refresh token   |
| POST   | `/api/auth/register/` | Student self-registration                    |
| GET/PATCH | `/api/auth/me/`    | Current user profile                         |

### Announcements
| Method | Endpoint                         | Who      | Notes |
|--------|----------------------------------|----------|-------|
| GET    | `/api/announcements/`            | All      | `?search=`, `?category=`, `?status=`, `?audience=`, `?ordering=-publish_date` |
| GET    | `/api/announcements/{id}/`       | All      | |
| POST   | `/api/announcements/`            | Staff    | |
| PUT/PATCH | `/api/announcements/{id}/`    | Staff    | |
| DELETE | `/api/announcements/{id}/`       | Staff    | |
| GET    | `/api/announcements/stats/`      | Staff    | `{total, published, draft}` |

Students only see announcements that are **published**, whose **publish date has arrived**, and that are **not "Staff Only"**.

### Inquiries
| Method | Endpoint                         | Who      | Notes |
|--------|----------------------------------|----------|-------|
| GET    | `/api/inquiries/`                | All      | Students: own only. Staff: all. `?status=`, `?search=` |
| GET    | `/api/inquiries/{id}/`           | All      | Students: own only |
| POST   | `/api/inquiries/`                | Student  | `{subject, message, announcement?}` |
| POST   | `/api/inquiries/{id}/respond/`   | Staff    | `{response, status}` |
| GET    | `/api/inquiries/stats/`          | All      | `{total, open, pending, resolved}` scoped to caller |

---

## Design notes

- **Roles** are stored on the user (`student` / `staff`) and enforced on the server with DRF
  permission classes — the React route guards are only for user experience.
- **Choice values** (e.g. `published`, `open`) are stable lowercase keys; the API also returns
  `*_display` labels for the UI.
- **JWT:** short-lived access tokens with rotating refresh tokens and blacklisting on logout.
  The React client refreshes expired tokens automatically and shares one refresh request.
  "Remember me" stores tokens in `localStorage`; otherwise `sessionStorage`.
- **MySQL driver:** PyMySQL (pure Python), so `pip install` works on Windows without build tools.

## Production checklist

- Set `DJANGO_DEBUG=False`, a strong `DJANGO_SECRET_KEY`, and real `DJANGO_ALLOWED_HOSTS`.
- Set `CORS_ALLOWED_ORIGINS` to your frontend domain and `VITE_API_URL` to the API URL.
- `npm run build` and serve `frontend/dist/` from a web server/CDN (route all paths to `index.html`).
- Run Django with Gunicorn behind Nginx (the Dockerfile already uses Gunicorn).
- Use a dedicated MySQL user with a strong password and regular backups.
