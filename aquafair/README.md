# AquaFair

Real-time water quality monitoring, usage tracking, leak detection, alerting and fair-distribution
system, built as a full-stack app: a Node.js/Express API backed by SQLite, and a lightweight
web dashboard. It's designed so real sensors/meters can push data straight into the API.

## Modules

| Module | Where it lives |
|---|---|
| Dashboard | `GET /api/dashboard/summary` + Dashboard tab |
| Water Quality | `routes/quality.js` + Water Quality tab |
| Water Usage | `routes/usage.js` + Water Usage tab |
| Leak Detection | `routes/leaks.js` + `lib/detection.js` + Leak Detection tab |
| Alerts | `routes/alerts.js` + Alerts tab |
| Distribution | `routes/distribution.js` + Distribution tab |
| Analytics | `routes/analytics.js` + Analytics tab |
| Database | SQLite, schema in `backend/schema.sql` |

## 1. Install

```bash
cd backend
npm install
cp .env.example .env
```

Open `.env` and set a real `JWT_SECRET` (any long random string).

## 2. Seed demo data

Creates an admin login, three example zones (a mix of household and community), and
one quality + one flow sensor per zone (each with its own API key for real-device ingestion).

```bash
npm run seed
```

This prints the sensor API keys — copy them somewhere if you plan to wire up real hardware.

## 3. Run the server

```bash
npm start
```

Visit **http://localhost:4000**. Sign in with:

- Email: `admin@aquafair.local`
- Password: `admin123`

(or use "Create account" to make a resident/operator login — the seed script's admin
account is the only one with permission to edit zones and distribution allocations).

## 4. (Optional) Generate live demo data

In a second terminal, run the simulator to feed realistic — and occasionally anomalous —
sensor readings into the same API real hardware would use. This is what makes alerts,
leaks and analytics charts populate for a demo:

```bash
npm run simulate
```

Stop it any time with Ctrl+C; it's just calling the public API repeatedly.

## Connecting real sensors

Each sensor row in the `sensors` table has its own `api_key`. Real hardware authenticates
with an `X-API-Key` header — no user login needed:

```bash
# Water quality sensor (pH / turbidity / temperature / TDS probe)
curl -X POST http://localhost:4000/api/quality \
  -H "Content-Type: application/json" \
  -H "X-API-Key: <sensor api key>" \
  -d '{"ph": 7.1, "turbidity_ntu": 1.2, "temperature_c": 21.4, "tds_ppm": 180}'

# Flow meter (used for leak detection)
curl -X POST http://localhost:4000/api/leaks/ingest-flow \
  -H "Content-Type: application/json" \
  -H "X-API-Key: <sensor api key>" \
  -d '{"flow_rate_lpm": 6.4}'

# Water meter (cumulative usage, used for usage tracking / distribution fairness)
curl -X POST http://localhost:4000/api/usage/ingest \
  -H "Content-Type: application/json" \
  -H "X-API-Key: <sensor api key>" \
  -d '{"liters": 12.5}'
```

Register additional sensors for a zone via `POST /api/zones/:id/sensors` (admin/operator only) —
the response includes the new sensor's `api_key`.

## How detection works

- **Water quality alerts** fire automatically whenever a quality reading is posted and falls
  outside safe ranges (pH 6.5–8.5, turbidity ≤ 5 NTU, TDS ≤ 500 ppm) — see `lib/detection.js`.
- **Leak detection** flags a zone when flow stays above its configured `max_normal_flow_lpm`
  for 3 consecutive readings from the same sensor, to avoid false positives from a single spike.
- **Usage alerts** fire once per zone per day if usage exceeds 120% of that zone's fair
  daily allocation.
- **Distribution fairness score** (shown on the Dashboard) is `100 − average % deviation`
  between each zone's actual usage and its allocation, across all zones.

All thresholds live in `zones` (`max_normal_flow_lpm`, `allocated_liters_per_day`) or
`lib/detection.js` (`QUALITY_LIMITS`) — adjust them for your deployment.

## Moving beyond SQLite

The app uses SQLite (`better-sqlite3`) so it runs with zero external setup. For a larger
deployment, swap `backend/db.js` for a Postgres client (e.g. `pg`) and update the SQL in
`routes/*.js` — the schema in `schema.sql` maps over almost 1:1 (SQLite's `datetime('now')`
becomes Postgres's `now()`, `AUTOINCREMENT` becomes `SERIAL`/`IDENTITY`, etc).

## Project structure

```
backend/
  server.js          Express app entry point
  db.js               SQLite connection + schema bootstrap
  schema.sql          Database schema
  seed.js             Demo data seeding script
  simulator.js        Sends realistic simulated sensor traffic to the live API
  lib/detection.js    Quality / leak / usage alert logic
  middleware/auth.js  JWT auth (users) + API-key auth (sensors)
  routes/             One file per module (auth, zones, dashboard, quality, usage,
                       leaks, alerts, distribution, analytics)
  public/             Frontend (vanilla JS + Chart.js, no build step)
    index.html
    css/styles.css
    js/api.js, app.js, utils.js, pages/*.js
```
