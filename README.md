# MANNA Management Software

**Subtitle:** Gold Processing & Record Management System  
**Company:** MANNA

MANA is a full-stack digital Excel-style gold processing record management system built with **React + TypeScript + Tailwind CSS**, **Python FastAPI**, **SQLAlchemy 2.0**, and **PostgreSQL**.

## Core Modules

1. **Dashboard** — Live metrics from PostgreSQL: Today's turnover, This week's turnover, This month's turnover, Total bills, Recent gold entries, and quick navigation.
2. **Gold Entry** — Excel-style manual data-entry spreadsheet (`Serial Number`, `Bill Number`, `Name`, `Entry Date`, `Entry Time`, `Gold Weight In (grams)`, `Wastage (grams)`, `Gold Weight Out (grams)`, `Amount (₹)`) with:
   - Strictly manual inputs (no automatic calculations on weights, wastage, or amounts)
   - Debounced auto-save with clear `Saved` / `Saving...` / `Queued` status
   - Duplicate bill number prevention
   - Persistent `localStorage` offline queue and automatic recovery when server connection returns
   - Search by Bill Number and Name, and filter by Entry Date
3. **Turnover** — Daily, Weekly, Monthly, and Custom Date Range financial reports calculated directly from saved `Amount (₹)` values in History, with weekly/monthly comparisons, date-wise summary, individual transactions, and Excel/PDF exports.
4. **History** — Permanent archive of saved records with search, exact date & range filters, sorting (`entry_date`, `bill_number`, `amount`), record detail/edit modal, confirmation-protected deletion, full audit log (`CREATE` / `UPDATE` / `DELETE`), and Excel/PDF exports.
5. **Settings** — Password management, company branding, admin employee account management, and downloadable JSON/Excel database backups.

## Architecture & Files

- `docker-compose.yml` — PostgreSQL 16 service
- `backend/` — FastAPI + SQLAlchemy 2.0 backend
  - `migrations/001_initial_schema.sql` — PostgreSQL DDL with `NUMERIC(14,3)` / `NUMERIC(14,2)`, `DATE`, `TIME`, `TIMESTAMPTZ`, `JSONB`, indexes, and partial unique index on active `bill_number`
  - `app/models/models.py` — SQLAlchemy ORM models (`User`, `GoldEntry`, `AuditLog`, `AppSetting`, `BackupRecord`)
  - `app/services/` — Transactional Gold Entry CRUD, Turnover aggregation, OpenPyXL Excel & ReportLab PDF exports, Backup generation
  - `tests/test_api.py` — Automated API integration tests
- `frontend/` — React + TypeScript + Tailwind CSS Vite app

## Setup & Running Locally

### 1. Start PostgreSQL

```bash
docker compose up -d
```

### 2. Configure & Run Backend

```bash
cd backend
cp .env.example .env
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

On first startup, MANA initializes the database tables and creates the initial admin account from `.env` (`INITIAL_ADMIN_USERNAME` / `INITIAL_ADMIN_PASSWORD`, defaulting to `admin` / `Manna@2026`). Change this password immediately under **Settings**.

### 3. Configure & Run Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

## Running Tests & Production Build

```bash
# Backend API tests
cd backend
python -m pytest -v tests/test_api.py

# Frontend TypeScript check & production build
cd frontend
npm run build
```

## Deploying from Git (Docker / Render)

- **Docker (Unified Frontend + Backend on port `8000`):**
  ```bash
  docker build -t manna-app .
  docker run -p 8000:8000 -e DATABASE_URL=postgresql+psycopg://user:pass@host:5432/db -e SECRET_KEY=your-secret manna-app
  ```
- **Render Blueprint:** Connect this repository on Render; [render.yaml](render.yaml) provisions the PostgreSQL database (`manna-db`) and unified web service (`manna-app`) automatically.


