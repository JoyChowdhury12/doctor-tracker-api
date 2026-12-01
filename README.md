# Doctor Tracker API

REST API for **Doctor Tracker**, an admin portal for managing doctors and their patients. Built with **Node.js, Express 5, MongoDB (Mongoose) and TypeScript**.

| | |
|---|---|
| **Live API** | https://doctor-tracker-api-01su.onrender.com (health check: [`/api/health`](https://doctor-tracker-api-01su.onrender.com/api/health)) |
| **Live app** | https://doctor-tracker-web-sable.vercel.app |
| **Frontend repo** | https://github.com/JoyChowdhury12/doctor-tracker-web |
| **Demo login** | `admin@doctortracker.com` / `Admin@12345` |

> The API runs on Render's free tier, which sleeps after 15 minutes without traffic. The first request after a pause can take 30–60 seconds while it wakes. The frontend's login page pings the API as soon as it opens, so it's usually awake before you finish signing in.

---

## Description

Doctor Tracker gives a clinic's admin staff one secure place to keep doctor records, manage each doctor's patient list, and see what's happening: how many patients are admitted, in what condition, under which doctors and specializations, and how that changes over time. This repository is the backend. It handles authentication, validated CRUD for doctors and patients, fast search, filtering and pagination backed by MongoDB indexes, and the aggregation queries that power the dashboard.

## Features

- **Authentication.** JWT in an `httpOnly` cookie, bcrypt password hashing (cost 12), and login rate limiting (10 attempts per 15 minutes). The same error message is returned for a wrong email or a wrong password, so attackers can't discover which accounts exist. Every data route is protected.
- **Doctors.** Create, read, update and delete. Search, filter by specialization, hospital and join date, sort, and paginate. Each row includes its patient count. Doctor detail includes a breakdown of their patients by condition.
- **A doctor's patients.** Nested REST routes to list, add and remove patients under a specific doctor.
- **Patients.** Create, read, update and delete. Search by name, diagnosis, phone or email. Filter by condition, gender, blood group, doctor, age range and admission date. Sort and paginate.
- **Dashboard analytics.** Totals with period-over-period change, an admissions timeline (by day, week or month, computed in the viewer's timezone), patients per doctor, specialization, condition, age group and gender breakdowns, and the most recent admissions.
- **Validation and errors.** Every input is validated with Zod. Errors come back in one consistent JSON shape with field-level details.
- **Security headers and hygiene.** Helmet, a CORS allow-list, a JSON body size limit, gzip compression, and graceful shutdown.
- **Tests.** 12 integration tests (Vitest + Supertest) run against a real MongoDB.

## Tech stack

| Concern | Choice |
|---|---|
| Runtime / framework | Node.js 22, Express 5 (async errors propagate natively) |
| Language | TypeScript (strict) |
| Database | MongoDB Atlas + Mongoose 9 |
| Validation | Zod 4 (env, body, query and params) |
| Auth | jsonwebtoken (HS256), bcryptjs, cookie-parser, express-rate-limit |
| Testing | Vitest, Supertest |
| Hosting | Render (free web service) + MongoDB Atlas (free M0) |

---

## Setup guide

**Prerequisites:** Node.js 20 or newer, and a MongoDB database (local `mongod` or a free Atlas cluster).

```bash
# 1. Clone and install
git clone https://github.com/JoyChowdhury12/doctor-tracker-api.git
cd doctor-tracker-api
npm install

# 2. Configure environment
cp .env.example .env
#    then edit .env:
#    - MONGODB_URI  → your local or Atlas connection string
#    - JWT_SECRET   → a random string (32+ chars). Generate one with:
#      node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 3. Seed demo data (36 doctors, 1,500 patients over ~14 months, plus the admin user)
npm run seed

# 4. Start the dev server (auto-reloads)
npm run dev          # → http://localhost:5000/api/health
```

Then run the [frontend](https://github.com/JoyChowdhury12/doctor-tracker-web) with `API_URL=http://localhost:5000` and the **same** `JWT_SECRET`.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start with hot reload (tsx) |
| `npm run build` / `npm start` | Compile to `dist/` and run the compiled server |
| `npm run seed` | Wipe doctors and patients, recreate demo data and the admin user |
| `npm test` | Integration tests (uses a separate `doctor-tracker-test` database) |
| `npm run explain` | Print MongoDB `explain()` stats for the main list queries |
| `npm run typecheck` | TypeScript check without emitting |

### Environment variables

See [`.env.example`](.env.example). On boot, the server validates them with Zod and exits with a clear message if any are missing or invalid.

| Variable | Purpose |
|---|---|
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | Signs session tokens. Must match the frontend's `JWT_SECRET` |
| `JWT_EXPIRES_IN` | Session length (default `7d`) |
| `CLIENT_ORIGIN` | Comma-separated allowed origins for CORS |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME` | Admin account created automatically on first boot |
| `AUTO_SEED` | `true` fills an **empty** database with demo data on boot (used on Render, which has no shell on the free plan) |

---

## System architecture

```mermaid
flowchart LR
    subgraph Browser
      UI[Next.js app<br/>React + TanStack Query]
    end
    subgraph Vercel
      P[Next.js proxy.ts<br/>verifies JWT cookie<br/>before rendering pages]
      RW[Rewrite<br/>/api/* → API]
    end
    subgraph Render
      MW[Express middleware<br/>helmet · cors · rate limit · requireAuth]
      V[Zod validation]
      S[Services<br/>doctors · patients · dashboard]
      C[(In-memory TTL cache<br/>dashboard, 60 s)]
    end
    DB[(MongoDB Atlas<br/>indexed collections)]

    UI -- page navigation --> P
    UI -- fetch /api/... same-origin, cookie --> RW --> MW --> V --> S
    S <--> C
    S <--> DB
```

**How a request flows.** The browser only ever talks to the frontend's own domain. Calls to `/api/*` are rewritten by Next.js to this API, so the auth cookie is first-party. The API's `requireAuth` middleware verifies the JWT on every protected request. Zod parses and coerces the body, query and params into `req.valid`. A service function builds an index-friendly MongoDB query, runs the page query and the count in parallel, and returns `{ success, data, meta }`. Any thrown error, whether a Zod error, a Mongoose validation or cast error, a duplicate key, or an `ApiError`, is turned into the same JSON error shape by one central error handler.

### Folder structure

```
src/
├── app.ts                 # Express app: middleware, routes, error handling
├── server.ts              # Boot: connect DB → ensure admin/seed → listen; graceful shutdown
├── config/                # env (Zod-validated), db connection
├── middleware/            # auth (JWT), validate (Zod), error handler
├── models/                # Mongoose schemas + indexes (User, Doctor, Patient)
├── modules/
│   ├── auth/              # login, logout, me
│   ├── doctors/           # routes · schema (Zod) · service
│   ├── patients/          # routes · schema (Zod) · service
│   └── dashboard/         # analytics aggregations
├── seed/                  # demo-data generator, bootstrap, CLI seed
└── utils/                 # ApiError, pagination, search tokens, TTL cache
tests/                     # Vitest + Supertest integration tests
scripts/explain-queries.ts # Prints index usage for the main queries
```

### API reference

All responses look like `{ "success": true, "data": ..., "meta"?: {...} }` or `{ "success": false, "error": { "code", "message", "details"? } }`.

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/auth/login` | `{ email, password }` → sets the `dt_token` cookie (and returns the token for API clients) |
| `POST` | `/api/auth/logout` | Clears the cookie |
| `GET` | `/api/auth/me` | Current user |
| `GET` | `/api/doctors` | List. Query: `page, limit, search, sort, specialization (csv), hospital, from, to` |
| `POST` | `/api/doctors` | Create `{ name, specialization, hospital, phone, email }` |
| `GET` | `/api/doctors/:id` | Detail + `patientCount` + `conditionBreakdown` |
| `PATCH` | `/api/doctors/:id` | Partial update |
| `DELETE` | `/api/doctors/:id` | Delete (cascades to that doctor's patients) |
| `GET` | `/api/doctors/options?search=` | Lightweight list for pickers (id, name, specialization) |
| `GET` | `/api/doctors/facets` | Distinct hospitals and specializations for filter dropdowns |
| `GET` | `/api/doctors/:id/patients` | That doctor's patients (same filters as `/api/patients`) |
| `POST` | `/api/doctors/:id/patients` | Add a patient under this doctor |
| `DELETE` | `/api/doctors/:id/patients/:patientId` | Remove a patient from this doctor's list |
| `GET` | `/api/patients` | List. Query: `page, limit, search, sort, condition (csv), gender (csv), bloodGroup, doctor, ageMin, ageMax, from, to` |
| `POST` | `/api/patients` | Create (with `doctor` id) |
| `GET` / `PATCH` / `DELETE` | `/api/patients/:id` | Read / update / delete |
| `GET` | `/api/dashboard?range=7d\|30d\|90d\|12m&tz=Asia/Dhaka` | All dashboard analytics in one response |
| `GET` | `/api/health` | Liveness + DB status (public) |

`sort` accepts `newest` (default), `oldest`, `name_asc` and `name_desc`. `limit` is capped at 100.

---

## Technical decisions

### 1. Search with a tokenised, indexed field instead of `$regex` or `$text`

**The problem.** The obvious way to search is `{ name: { $regex: term, $options: 'i' } }`. An unanchored, case-insensitive regex can't use an index efficiently, so MongoDB scans every document on every keystroke, and the cost grows linearly with the collection. MongoDB's `$text` index is indexed, but it matches **whole words only**: typing "rah" would not find "Rahman", which feels broken in a search-as-you-type box. Atlas Search would solve both, but it adds infrastructure and doesn't run on a local `mongod`.

**What I did.** Every doctor and patient stores a hidden `searchTokens: string[]` (`select: false`, stripped from JSON) with a **multikey index**. The tokens are built in a `pre('save')` hook from the searchable fields: lowercased, accent-folded words of the name, hospital, specialization and diagnosis; the full email address and its local-part words; and the phone digits, both with and without Bangladesh's `880` country code. A search becomes an **anchored** prefix match on each word:

```js
// "rahim square" →
{ searchTokens: { $all: [/^rahim/, /^square/] } }
```

An anchored, case-sensitive regex on lowercase data gives MongoDB tight index bounds (`["rahim", "rahin")`), so the search walks only the matching index keys. Multi-word queries match across fields: "rahim square" finds Dr. Rahim at Square Hospital, and "01711" finds a patient whose number is stored as `+8801711…`. User input is regex-escaped, and the query is capped at 5 words. Updates go through `doc.save()` rather than `findOneAndUpdate`, so the tokens can never go stale.

**Trade-offs.** It costs a little storage and write work per document, and it matches word *prefixes*, not arbitrary substrings ("ahman" won't find "Rahman"). For a records search box that's the behaviour people expect anyway. If true fuzzy search were ever needed, Atlas Search is the next step, and the service layer wouldn't need to change shape.

### 2. Compound indexes shaped as Equality → Sort, plus "group first, join later" aggregations

**List queries.** Every list endpoint filters, sorts and paginates. I designed one compound index per real access pattern, following MongoDB's ESR rule (Equality, then Sort, then Range), and always ended the sort with `_id` so pagination stays stable when dates tie:

| Query | Index |
|---|---|
| Patients, newest first (+ date range) | `{ admittedAt: -1, _id: -1 }` |
| Patients filtered by condition | `{ condition: 1, admittedAt: -1, _id: -1 }` |
| A doctor's patients / patient counts | `{ doctor: 1, admittedAt: -1, _id: -1 }` |
| Doctors by specialization or hospital | `{ specialization: 1, createdAt: -1, _id: -1 }`, `{ hospital: 1, … }` |
| Search | `{ searchTokens: 1 }` (multikey) |

My first version of the condition index didn't include `_id`. `explain()` showed MongoDB reading 53 index keys and doing an in-memory sort to return 10 rows. Adding `_id` to the index fixed it. This is the current output of `npm run explain` on the seeded data:

```
patients default page          admittedAt_-1__id_-1               | returned 10, keysExamined 10, docsExamined 10
patients condition+date        condition_1_admittedAt_-1__id_-1   | returned 10, keysExamined 10, docsExamined 10
patients by doctor             doctor_1_admittedAt_-1__id_-1      | returned 10, keysExamined 10, docsExamined 10
doctors by specialization      specialization_1_createdAt_-1__id_-1 | returned 4, keysExamined 4, docsExamined 4
doctors search "square card"   searchTokens_1                     | returned 1, keysExamined 5, docsExamined 4
```

Each page reads exactly as many index entries as it returns, with no collection scans and no in-memory sorts. Each page query and its `countDocuments` run in parallel with `Promise.all`, and lists use `.lean()` to skip Mongoose document hydration.

**Patient counts on the doctor list.** I chose not to store a denormalised `patientCount` on each doctor, because it can drift out of sync whenever a write fails partway. Instead, after fetching a page of 10 doctors, one `$group` over `{ doctor: { $in: pageIds } }` counts their patients using the `doctor` index. The cost is bounded by the page size, not the collection size, and the number is always correct.

**Dashboard.** The analytics are about 14 small queries run in **parallel**, not one big `$facet`. Sub-pipelines inside `$facet` can't use indexes, but separate pipelines each start with an indexed `$match` or `countDocuments`. Totals use `estimatedDocumentCount()`, which reads collection metadata in O(1). "Patients per doctor" uses `$group` first and **then** `$lookup`, so the join runs once per doctor rather than once per patient, and the per-specialization rollup is derived from those same rows in Node with no extra query. Time buckets are computed with `$dateTrunc` / `$dateToString` in the viewer's timezone, and empty days are filled with zeros on the server so the chart has no gaps. The result is cached in memory for 60 seconds, and any write through the API clears the cache.

**Trade-off.** Each extra index slows writes slightly and uses RAM. That's the right balance for a read-heavy admin tool, and every index listed above backs a query the UI actually makes.

### Other decisions worth noting

- **JWT in an `httpOnly` cookie, not `localStorage`.** Page JavaScript (including injected scripts) can't read it, so an XSS bug can't steal the session. `SameSite=Lax` is enough because the frontend proxies `/api` through its own domain. A `Bearer` header is also accepted for Postman and other API clients.
- **Zod everywhere.** One library validates the environment at boot and every request's body, query and params. Express 5 makes `req.query` read-only, so parsed values are placed on `req.valid`.
- **Cascade on doctor delete.** Deleting a doctor deletes their patients. The UI tells the user how many patients will go before they confirm.

---

## Visual evidence

Screenshots of the frontend that uses this API are in the [frontend README](https://github.com/JoyChowdhury12/doctor-tracker-web#visual-evidence).

![Dashboard](docs/screenshots/dashboard-desktop.png)
![Mobile views](docs/screenshots/mobile.png)

## Testing

```bash
npm test
```

The suite covers search-token building, auth (blocked routes, generic login error, httpOnly cookie), validation, duplicate email → 409, nested patient creation, search, filters and pagination, token rebuild on update, dashboard shape, and removal and deletion.
