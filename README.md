# ReconFlow — B2B Sales Reconciliation & Automated Audit Platform (MERN)

A full-stack **MERN** (MongoDB, Express.js, React.js, Node.js) web application that automates B2B marketplace sales reconciliation (Moglix / Amazon workflows): filtering delivered orders, calculating **COD vs E-Payment** platform fee deductions & 18% GST, performing **3-way PO / GRN / Invoice matching**, checking payout thresholds, generating AI/fallback executive summaries, and storing complete audit histories in **MongoDB**.

---

## 1. Problem & Solution

**Practical Problem:** B2B vendors selling through platforms like Moglix or Amazon download raw monthly sales reports containing delivered, refunded, and non-delivered orders. Manually separating COD vs E-Payment orders, deducting referral/closing/shipping/gateway fees + 18% GST, matching PO/GRN/Invoice quantities & prices, and enforcing payout thresholds is slow and error-prone.

**ReconFlow Solution:** A browser-based, production-hardened MERN dashboard that turns a multi-step spreadsheet audit into a one-click workflow with persistent MongoDB storage, exception flagging, Accounts Manager sign-off, exports, and health monitoring.

---

## 2. Core Features & Functionality

- **One-Click Benchmark Demo:** Runs the built-in 7-order Moglix dataset (`PO-9001`–`PO-9007`) covering clean matches, partial delivery, overbilling, price mismatch, missing GRN, refunded exclusion, and low-value threshold checks.
- **CSV / JSON File Upload:** Drag-and-drop report upload (up to 2 MB / 1,000 rows) with downloadable sample CSV template (`sample_sales_report.csv`).
- **Manual Order Entry Form:** Add orders directly in the browser to test custom edge cases (COD vs E-Payment, partial GRN, missing GRN, price mismatch).
- **Exact Fee Deduction Engine:**
  - Keeps `DELIVERED` orders only; discards `REFUNDED`, `NON_DELIVERED`, `CANCELLED`, `IN_TRANSIT`.
  - Referral fee: `10%` of gross invoice value
  - Closing fee: `₹20.00` flat
  - Shipping & logistics: `₹65.00` (COD) / `₹45.00` (E-Payment)
  - Gateway / COD handling fee: `1.5%` (COD) / `2.0%` (E-Payment)
  - GST on platform fees: `18%`
  - Net Vendor Payable = `max(0, gross - totalDeductions)`
- **3-Way Audit Checks:** Flags `MISSING_PO`, `MISSING_GRN`, `PRICE_MISMATCH`, `PARTIAL_DELIVERY`, `OVERBILLING`, `LINE_ARITHMETIC_ERROR`, and `HEADER_TOTAL_MISMATCH` within configurable tolerance (default `₹0.01`).
- **Payout Threshold Policy:** Configurable minimum payout threshold (default `₹1,000.00`). Status becomes `MATCHED`, `REQUIRES_REVIEW`, or `HELD_BELOW_THRESHOLD`.
- **Full CRUD History & Sign-Off:** Paginated, searchable, filterable MongoDB archive; update `reviewState` (`OPEN`, `APPROVED`, `ON_HOLD`, `RESOLVED`) & notes; delete runs.
- **Executive Summaries & Exports:** Optional **Groq AI** briefing (`llama-3.1-8b-instant`) with automatic deterministic fallback; download **CSV**, **HTML**, or **TXT** reports; optional SMTP email delivery.
- **System & Resilience Monitor (`/system`):** Live `/api/health` telemetry displaying DB status, uptime, memory, pool size, security controls, and recent audit logs.

---

## 3. Technologies Used

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, Vite 6, Tailwind CSS 3, Recharts, Lucide Icons |
| **Backend** | Node.js (>=18, ESM), Express 4, Zod validation, Multer, csv-parse |
| **Database** | MongoDB (Atlas or local), Mongoose 8 (connection pooling + compound indexes + TTL audit logs) |
| **Security & Reliability** | Helmet, CORS allowlist, express-rate-limit, compression, custom NoSQL sanitizer, HTML/CSV escaping, graceful shutdown |
| **Optional Integrations** | Groq SDK (`llama-3.1-8b-instant`), Nodemailer (SMTP) |
| **Testing** | Built-in `node:test` + `node:assert/strict` |
| **Deployment** | Render (`render.yaml`), Vercel (`client/vercel.json`), Docker (`docker-compose.yml`) |

---

## 4. Application Architecture & 5 Production Pillars

```mermaid
flowchart LR
  User["Browser (React + Vite)"] -->|"HTTPS REST /api"| API["Express API (Rate Limit, Helmet, CORS, Zod)"]
  API --> Engine["Reconciliation Engine (Filter, Fees, 3-Way Audit)"]
  API --> Groq["Groq AI Service (w/ Fallback)"]
  API --> Export["Safe Export / Optional SMTP"]
  API --> DB["MongoDB (Mongoose Pool: 5–50)"]
  DB --> Runs["ReconciliationRun Collection"]
  DB --> Logs["AuditLog Collection (90d TTL)"]
```

| Pillar | How ReconFlow Solves It |
|---|---|
| **1. How does each feature work?** | Modular `routes → validators → controllers → services → models` pipeline. Visually documented in the **System & Resilience** tab. |
| **2. Where is the data stored?** | **MongoDB** with 2 strict-schema collections: `ReconciliationRun` (runs, KPIs, outputs, discrepancies, review notes) and `AuditLog` (activity trail with 90-day auto-expiry TTL index). |
| **3. 1,000 users at once?** | Stateless REST API (horizontally scalable), Mongoose pooling (`maxPoolSize: 50`), compound indexes, `.lean()` projections, gzip `compression`, pagination (max 50/page), rate limiting, and `Idempotency-Key` deduplication. |
| **4. Security holes?** | Helmet headers, strict CORS allowlist, recursive `$`/`.` NoSQL key sanitizer, Zod validation on every write, memory-only 2 MB upload limit (`.csv`/`.json` only, max 1,000 rows), XSS HTML escaping, CSV formula injection protection, env-only secrets, hidden prod stack traces. |
| **5. Server crash → recovery?** | Graceful `SIGTERM`/`SIGINT` shutdown (10s guard), `uncaughtException`/`unhandledRejection` handlers, exponential-backoff MongoDB auto-reconnect, `/api/health` readiness endpoint (`200 ok` / `503 degraded`), React `ErrorBoundary`, Groq/SMTP fallbacks, and Docker/Render auto-restart policies. |

---

## 5. Folder Structure

```text
b2b-reconciliation-mern/
├── server/
│   ├── src/
│   │   ├── config/        # env.js, db.js (reconnect + pool)
│   │   ├── models/        # ReconciliationRun.js, AuditLog.js
│   │   ├── services/      # reconciliationEngine, sampleData, groq, export, email
│   │   ├── middleware/    # security, rateLimiter, upload, errorHandler
│   │   ├── validators/    # Zod request schemas
│   │   ├── controllers/   # health & reconciliation controllers
│   │   ├── routes/        # Express routers
│   │   ├── app.js         # Express app assembly
│   │   └── server.js      # HTTP server + graceful shutdown
│   ├── tests/             # Unit & security tests (node:test)
│   ├── Dockerfile
│   ├── .env.example
│   └── package.json
├── client/
│   ├── public/            # sample_sales_report.csv
│   ├── src/
│   │   ├── components/    # ErrorBoundary, Sidebar, KpiCard, StatusBadge, Toast
│   │   ├── pages/         # Dashboard, NewRun, History, RunDetail, System
│   │   ├── services/      # api.js (timeout-safe fetch wrapper)
│   │   ├── utils/         # format.js
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── vercel.json
│   ├── .env.example
│   └── package.json
├── docker-compose.yml
├── render.yaml
├── .gitignore
├── package.json
└── README.md
```

---

## 6. Setup & Installation (Beginner Step-by-Step)

### Step A — Prerequisites
Install these two free tools if you don't have them yet:
1. **Node.js LTS (v20 or v22):** https://nodejs.org/
2. **Git:** https://git-scm.com/downloads

Verify in a terminal:
```bash
node -v
npm -v
git --version
```

### Step B — Create a Free Cloud MongoDB Database (MongoDB Atlas)
1. Go to https://www.mongodb.com/atlas and create a free account.
2. Create a **Free (M0)** cluster.
3. Under **Database Access**, create a database user (save the username & password).
4. Under **Network Access**, add `0.0.0.0/0` (allows connections from your PC and Render).
5. Click **Connect → Drivers** and copy your connection string (`mongodb+srv://...`).

### Step C — Configure Environment Variables
```bash
# In server/
cp server/.env.example server/.env
```
Open `server/.env` and paste your `MONGODB_URI`:
```env
MONGODB_URI=mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/reconflow?retryWrites=true&w=majority
CLIENT_ORIGIN=http://localhost:5173
```
*(Optional: add `GROQ_API_KEY` for live AI summaries, or `SMTP_USER` / `SMTP_PASS` for Gmail App Password email delivery.)*

### Step D — Install Dependencies & Run Locally
```bash
# Install backend and frontend packages
npm run install:all

# Terminal 1 — Start backend API (http://localhost:5000)
npm run dev:server

# Terminal 2 — Start React frontend (http://localhost:5173)
npm run dev:client
```
Open **http://localhost:5173** in your browser and click **Run Benchmark Demo**!

---

## 7. Run Automated Tests

```bash
npm test
```
Tests verify:
- Exact COD & E-Payment fee + 18% GST math
- Full 7-order Moglix benchmark parity (`Gross ₹27,350`, `Deductions ₹4,310.84`, `Net ₹23,039.16`)
- `MATCHED`, `REQUIRES_REVIEW`, and `HELD_BELOW_THRESHOLD` status rules
- XSS HTML escaping and CSV formula injection protection

---

## 8. Deploy to the Web (Free, Direct Browser Access)

### 1. Push to a Public GitHub Repository
```bash
git init
git add .
git commit -m "Initial commit: ReconFlow MERN B2B Reconciliation App"
git branch -M main
git remote add origin https://github.com/<your-username>/reconflow-b2b-reconciliation.git
git push -u origin main
```

### 2. Deploy Backend on Render (https://render.com)
1. Click **New → Blueprint** (or **Web Service**) and connect your GitHub repo.
2. Render auto-detects `render.yaml` (`rootDir: server`, `healthCheckPath: /api/health`).
3. Set env vars:
   - `MONGODB_URI` = your Atlas connection string
   - `CLIENT_ORIGIN` = your Vercel URL (e.g. `https://reconflow.vercel.app`)
   - *(Optional)* `GROQ_API_KEY`, `SMTP_USER`, `SMTP_PASS`
4. Copy your deployed backend URL (e.g. `https://reconflow-api.onrender.com`).

### 3. Deploy Frontend on Vercel (https://vercel.com)
1. Click **Add New → Project** and import the same GitHub repo.
2. Set **Root Directory** to `client`.
3. Add Environment Variable:
   - `VITE_API_URL` = `https://reconflow-api.onrender.com/api`
4. Click **Deploy** — you now have a live HTTPS link usable in any browser!

### 4. Alternative: Run Everything via Docker Compose
```bash
docker compose up --build
```

---

## 9. API Endpoints Reference

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | Health & readiness probe (DB state, uptime, memory) |
| `GET` | `/api/reconciliations/stats/dashboard` | Aggregated KPIs, status counts & recent runs |
| `GET` | `/api/reconciliations/runs` | Paginated, filtered list of runs |
| `GET` | `/api/reconciliations/runs/:id` | Full detail for one reconciliation run |
| `POST` | `/api/reconciliations/runs/demo` | Run built-in 7-order Moglix benchmark |
| `POST` | `/api/reconciliations/runs/manual` | Run reconciliation from manual order JSON |
| `POST` | `/api/reconciliations/runs/upload` | Upload `.csv` / `.json` report & reconcile |
| `PATCH` | `/api/reconciliations/runs/:id` | Update `runName`, `reviewState`, or `reviewNotes` |
| `DELETE` | `/api/reconciliations/runs/:id` | Delete a reconciliation run |
| `GET` | `/api/reconciliations/runs/:id/export?format=csv\|html\|txt` | Download hardened report export |
| `POST` | `/api/reconciliations/runs/:id/email` | Email report via configured SMTP |
| `GET` | `/api/reconciliations/audit-logs` | Recent append-only audit trail events |

---

## 10. Known Limitations

- **Single-tenant (no login/JWT yet):** Designed for direct demo/portfolio review; adding user accounts/JWT RBAC is the natural next step for multi-vendor SaaS production.
- **CSV Upload Size:** Intentionally capped at `2 MB` / `1,000 rows` per request to keep memory usage predictable on free-tier hosting.
- **Free-Tier Cold Start:** On Render free tier, the backend may sleep after inactivity; the frontend uses a 25-second timeout with a clear retry message.
- **Email & AI Optional:** Live email sending requires SMTP App Password credentials, and live Groq narratives require `GROQ_API_KEY`; deterministic fallbacks keep core reconciliation 100% functional without them.

---

## 11. Screenshots / Demonstration

> **Action before submission:** Add 2–3 screenshots of your running app here (Dashboard, New Reconciliation Upload, Run Detail Fee Breakdown, and System & Resilience tab) and link your live Vercel demo URL.
>
> - **Live Demo URL:** `<paste your Vercel URL here>`
> - **Backend Health URL:** `<paste your Render URL/api/health here>`

---

## 12. AI Development Experience (Code0 VS Code Extension)

> **Instructions for your honest submission:** Install **Code0** (`frigga.code0`) in VS Code from the [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=frigga.code0) (already listed in `.vscode/extensions.json`), run through these 5 real review/enhancement tasks with Code0 on this repo, and replace the bracketed placeholders below with what you actually observed and verified.

### Task 1 — Codebase Architecture & Data Flow Understanding
- **What I asked Code0:** Trace the end-to-end flow of `POST /api/reconciliations/runs/upload` from `server/src/routes/reconciliationRoutes.js` to MongoDB persistence in `ReconciliationRun.js`.
- **How Code0 helped:** _[Fill in after running in VS Code]_
- **What I independently verified:** _[Fill in after testing an upload of `client/public/sample_sales_report.csv`]_
- **Final outcome:** _[Fill in]_

### Task 2 — Backend API & Validation Review
- **What I asked Code0:** Review `server/src/validators/reconciliationValidator.js` and `server/src/middleware/security.js` for edge cases (negative amounts, invalid ObjectIds, NoSQL injection keys).
- **How Code0 helped:** _[Fill in after running in VS Code]_
- **What I independently verified:** _[Fill in after testing invalid payloads with curl/Postman]_
- **Final outcome:** _[Fill in]_

### Task 3 — Reconciliation Math & Unit Test Verification
- **What I asked Code0:** Audit `calculateFeeDeductions` in `server/src/services/reconciliationEngine.js` and add a new edge-case test in `server/tests/reconciliationEngine.test.js` (e.g., `LINE_ARITHMETIC_ERROR` or `MISSING_PO`).
- **How Code0 helped:** _[Fill in after running in VS Code]_
- **What I independently verified:** _[Fill in after running `npm test` and checking the passing assertions]_
- **Final outcome:** _[Fill in]_

### Task 4 — React Frontend Component Enhancement
- **What I asked Code0:** Add or refine a UI improvement in `client/src/pages/RunDetailPage.jsx` or `DashboardPage.jsx` (e.g., fee breakdown summary row or CSV export filter).
- **How Code0 helped:** _[Fill in after running in VS Code]_
- **What I independently verified:** _[Fill in after checking the updated UI in the browser]_
- **Final outcome:** _[Fill in]_

### Task 5 — Debugging & Crash Recovery Check
- **What I asked Code0:** Explain how `server/src/config/db.js` and `server/src/server.js` behave when MongoDB disconnects mid-run and how `/api/health` signals degradation.
- **How Code0 helped:** _[Fill in after running in VS Code]_
- **What I independently verified:** _[Fill in after checking `/api/health` status output]_
- **Final outcome:** _[Fill in]_
