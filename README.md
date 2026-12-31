# FuelFlux QR Based Loyalty & Rewards

A Standalone QR-based fuel Loyalty & Rewards module for FuelFlux — scan a station QR, earn points on every fill-up (₹10 = 1 point), and redeem a single-use ₹150 voucher at 150 points.
A vehicle owner fills the fuel, scans the station QR code after a fuel fill-up, submits their details and fill-up amount, earns reward points proportional to the fill-up amount, and redeems a single-use ₹150 voucher at 150 points.

**Live demo**: http://65.1.249.98

**API docs (Swagger)**: http://65.1.249.98/docs

**Repository**: https://github.com/anushkakashyap31/FuelFlux-QR-Based-Loyalty-Rewards

## Features

1. Station-specific QR codes that pre-fill the station reference
2. Points, progress and history shown after each fill-up
3. Vehicle numbers normalised (mp 09-ab 1234 → MP09AB1234)
4. Idempotent submissions, so a retry does not credit points twice
5. Single-use voucher codes, with surplus points carried over
6. Transaction ledger and masked address in public responses

## How it works

1. Station displays a QR code for its station ID.
2. Customer scans it and a mobile-friendly form opens with the station
   reference pre-filled.
3. Customer enters name, vehicle number, vehicle status, address and
   fill-up amount.
4. Points are credited: 1 point per ₹10 (configurable).
5. At 150 points the customer can redeem a ₹150 voucher.
6. The voucher is single-use; extra points roll over to the next reward.

**Default reward rules** (all configurable via environment variables):

| Rule | Default | Meaning |
| --- | --- | --- |
| Earn rate | `0.1` points per ₹1 | 1 point per ₹10 spent, `points = floor(amount × rate)` |
| Threshold | `150` points | Points required to unlock a reward |
| Reward value | `₹150` | Single-use discount / free fill-up voucher |

---

## Tech stack

- Backend: Python, FastAPI, Pydantic, SQLAlchemy, Alembic
- Frontend: React, Vite, Tailwind CSS
- Database: PostgreSQL in production, SQLite for local development
- DevOps: Docker, Docker Compose, GitHub Actions, Nginx, AWS EC2

## Architecture

```mermaid
flowchart LR
    subgraph Customer["Customer (mobile browser)"]
        QR["Station QR code"] --> Form["React scan form<br/>/scan?station=FF-STN-001"]
        Form --> Progress["Points progress /<br/>history / redeem"]
    end
    subgraph Station["Station operator"]
        Admin["Station view<br/>summary + voucher consume"]
    end
    subgraph Service["Loyalty module (this repo)"]
        API["FastAPI<br/>routes → services → models"]
        DB[("PostgreSQL<br/>(SQLite locally)")]
        API --- DB
    end
    Form -- "POST /api/v1/rewards/scan<br/>(Idempotency-Key)" --> API
    Progress -- "GET /rewards/{vehicle}<br/>POST /rewards/redeem" --> API
    Admin -- "GET /stations/{id}/summary<br/>POST /vouchers/{code}/consume" --> API
    API -. "future integration" .-> FuelFlux["FuelFlux platform<br/>driver app · station portal · CRM"]
```

Backend separation of concerns:

- `backend/app/routes.py` — HTTP layer: request/response, status codes
- `backend/app/services.py` — business logic: point calculation, eligibility,
  idempotency, redemption, voucher lifecycle
- `backend/app/models.py` — SQLAlchemy persistence models
- `backend/app/schemas.py` — Pydantic request/response validation
- `backend/app/config.py` — environment-driven settings (reward rules)
- `backend/app/errors.py` — consistent error envelope
  `{"error": {"code", "message", "details?"}}`
- `backend/app/seed.py` — idempotent demo data

In production the FastAPI app also serves the built React frontend (SPA
fallback for `/scan`, `/lookup`, …), so the whole product is **one container**
plus PostgreSQL — simple to deploy on a single EC2 instance and easy for
FuelFlux to host behind their existing gateway later.

## How to Run locally 

1. Clone the Repository:

```bash
git clone https://github.com/anushkakashyap31/FuelFlux-QR-Based-Loyalty-Rewards
cd FuelFlux-QR-Based-Loyalty-Rewards
```

# Without Docker 

2. Run Backend:
```bash
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m app.seed
uvicorn app.main:app --reload --port 8000
```

3. Run Frontend (in a second terminal):
```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. API docs: http://localhost:8000/docs

# With Docker
```bash
cp .env.example .env
docker compose up --build
```

Open http://localhost:8000 (API docs at /docs). Migrations and seed data run on startup.

## How to Run tests
```bash
cd backend
pip install -r requirements-dev.txt
python -m pytest -q
```

## Guided demo 

Seed data includes three stations and a demo vehicle that is **one fill-up
away from a reward**:

| Station ID | Station | City |
| --- | --- | --- |
| `FF-STN-001` | FuelFlux Partner Station – Vijay Nagar | Indore |
| `FF-STN-002` | FuelFlux Partner Station – SG Highway | Ahmedabad |
| `FF-STN-003` | FuelFlux Partner Station – Hinjewadi | Pune |

Demo vehicles: `MP09AB1234` (Aarav Sharma, Active, **120 points** from
₹500 + ₹700 fill-ups) and `MP09CD5678` (Suspended, for eligibility errors).

1. Open the home page, pick **FF-STN-001**, and scan/open the QR code — the
   form opens at `/scan?station=FF-STN-001` with the station locked in.
2. Submit a fill-up for the demo vehicle: name `Aarav Sharma`, vehicle
   `MP09AB1234`, status `Active`, any address, amount **`300`**.
   ₹300 × 0.1 = **30 points** → balance **150/150**, reward unlocked.
3. On the success screen (or **My Rewards** lookup for `MP09AB1234`), click
   **Redeem ₹150 reward**. You get a single-use voucher like `FF-2AZG-CL5U`
   and the balance drops by exactly 150 (excess points would roll over).
4. Go to the **Station** view, paste the voucher code, and consume it.
   Consume it a second time — the API rejects it with `409
   VOUCHER_ALREADY_CONSUMED`.
5. Try the edge cases: amount `-100` (`422`), vehicle `MP09CD5678` with
   status `Suspended` (`403`), station `FF-STN-999` (`404`), and re-submitting
   step 2 with the same `Idempotency-Key` in Postman/cURL (no double credit).

## Configuration

All configuration is via environment variables (see `.env.example`):

| Variable | Default | Purpose |
| --- | --- | --- |
| `REWARD_EARN_RATE_PER_INR` | `0.1` | Points earned per ₹1 (`floor(amount × rate)`) |
| `REWARD_THRESHOLD_POINTS` | `150` | Points required to unlock a reward |
| `REWARD_DISCOUNT_VALUE_INR` | `150` | Voucher value in INR |
| `DATABASE_URL` | `sqlite:///./fuelflux.db` | SQLAlchemy URL; production: `postgresql+psycopg://user:pass@host:5432/db` |
| `PUBLIC_BASE_URL` | `http://localhost:8000` | Base URL encoded into QR codes (set to the EC2/domain URL in production) |
| `CORS_ORIGINS` | `http://localhost:5173` | Comma-separated allowed frontend origins |
| `SEED_ON_STARTUP` | `false` (`true` in Docker) | Seed demo stations/vehicles on boot (idempotent) |
| `APP_ENV` | `development` | Environment label |
| `FRONTEND_DIST_DIR` | auto-detected | Path to built frontend served by FastAPI |
| `POSTGRES_DB/USER/PASSWORD` | see `.env.example` | Docker Compose PostgreSQL credentials — **change the password in production** |
| `VITE_API_BASE_URL` (frontend) | empty = same origin | API base when frontend is hosted separately |

## Database schema

```text
stations                vehicles                     fill_up_transactions
--------                --------                     --------------------
id (PK, FF-STN-001)     id (PK)                      id (PK)
name                    vehicle_number (UNIQUE,      transaction_ref (UNIQUE)
city                      normalized)                vehicle_id (FK)
address                 customer_name                station_id (FK)
is_active               vehicle_status (enum)        fill_up_amount NUMERIC(10,2)
created_at              address                      points_earned
                        points_balance               balance_after
                        created_at / updated_at      idempotency_key (UNIQUE, null)
                                                     created_at

redemptions                           idempotency_records
-----------                           -------------------
id (PK)                               id (PK)
voucher_code (UNIQUE, FF-XXXX-XXXX)   key (UNIQUE)
vehicle_id (FK)                       endpoint
station_id (FK, nullable)             request_hash
points_deducted                       response_json
discount_value_inr NUMERIC(10,2)      status_code
status (ISSUED/CONSUMED/EXPIRED)      created_at
created_at / consumed_at
```

Design notes: money is `Decimal`/`Numeric(10,2)` end to end (serialized as
JSON numbers); every fill-up writes an audit-ledger row with `balance_after`;
redemption deducts points and issues the voucher in one transaction; voucher
codes are generated with `secrets` from an unambiguous alphabet.

## API reference

Base URL: `http://localhost:8000` locally. Interactive docs at `/docs`, 
Postman collection: `docs/FuelFlux QR Loyalty & Rewards API.postman_collection.json`.

All errors use one envelope:
`{"error": {"code": "VEHICLE_NOT_FOUND", "message": "...", "details": {...}}}`

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/v1/rewards/scan` | Submit QR scan + fill-up; credits points |
| `GET` | `/api/v1/rewards/{vehicleNumber}` | Balance, progress, fill-up + redemption history |
| `POST` | `/api/v1/rewards/redeem` | Deduct threshold points, issue ₹150 voucher |
| `GET` | `/api/v1/rewards/qr/{stationId}` | QR payload: form URL + PNG data URI (`?format=png` for raw PNG) |
| `GET` | `/api/v1/rewards/vouchers/{code}` | Verify voucher status (extension) |
| `POST` | `/api/v1/rewards/vouchers/{code}/consume` | Consume voucher at station, single-use (extension) |
| `GET` | `/api/v1/stations` | List stations (extension) |
| `GET` | `/api/v1/stations/{stationId}/summary` | Station stats + recent transactions (extension) |
| `GET` | `/health`, `/api/v1/health` | Health check |

Status codes: `200` success · `403` ineligible vehicle status
(`VEHICLE_INELIGIBLE`) · `404` unknown station/vehicle/voucher · `409`
insufficient points, idempotency-key conflict, voucher already consumed ·
`422` validation errors.

## CI/CD with GitHub Actions

- `.github/workflows/ci.yml` runs on every push/PR to `main`: backend pytest,
  frontend `npm ci` + build, and a full Docker image build — so Docker is
  validated in the cloud, never required on a developer laptop.
- `.github/workflows/deploy-ec2.yml` is a **manual-only**
  (`workflow_dispatch`) deployment: it SSHes into EC2 using repository secrets
  (`EC2_HOST`, `EC2_USER`, `EC2_SSH_KEY`), pulls the latest code, rebuilds the
  Compose stack, and health-checks the app. No secrets are stored in the repo.

## Deployment

The app is deployed on AWS EC2 with Docker Compose (app + PostgreSQL)
behind Nginx. GitHub Actions runs backend tests, frontend build and a
Docker image build on every push.

Live: http://65.1.249.98

## Integrating into FuelFlux

This module is deliberately decoupled so FuelFlux can adopt it in stages:

1. **Standalone first**: deploy as-is; stations print the QR codes
   (`GET /api/v1/rewards/qr/{stationId}?format=png`), drivers use the mobile
   web form — no app install, no new hardware, consistent with FuelFlux's
   "no special hardware required" station pitch.
2. **Station portal hooks**: `GET /api/v1/stations/{id}/summary` feeds points
   issued/redeemed and recent transactions into the station dashboard;
   voucher consume gives operators a verification step at the pump.
3. **Driver app / account linking**: map `vehicle_number` to the FuelFlux user
   account, surface balance/progress in the app, and let slot-booking or
   payment confirmation create fill-up transactions server-to-server instead
   of manual amount entry.
4. **CRM & promotions**: the transaction ledger supports segmentation
   (frequent vs. lapsed vehicles), targeted offers, and retention analytics —
   the same language as FuelFlux's existing CRM & Loyalty offering.
5. **Production hardening before real money**: add authentication/OTP for
   vehicle lookup (vehicle number alone is an identifier, not a secret),
   signed station QR payloads, rate limiting, amount verification against
   POS/payment records, voucher expiry policy, and managed PostgreSQL
   (RDS) with backups.

Configuration is environment-driven and the API is versioned (`/api/v1`), so
reward economics can change per campaign or station group without code
changes, and future contract changes can ship as `/api/v2`.

## Assumptions and current limitations
1. The customer enters the fill-up amount; it is not yet verified against pump records.
2. A vehicle number is the only identity, so anyone who knows it can view history or redeem.
3. Voucher consumption and station statistics have no staff authentication.
4. The demo runs over HTTP, so please use sample data only.
