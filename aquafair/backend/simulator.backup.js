// Simulates real sensors sending readings, using the same public HTTP API
// that real hardware would use. Handy for demos; safe to stop any time.
// Run with: npm run simulate  (after `npm run seed` and with the server already running)
require('dotenv').config();
const db = require('./db');

const BASE_URL = process.env.SIM_BASE_URL || `http://localhost:${process.env.PORT || 4000}`;
const INTERVAL_MS = Number(process.env.SIM_INTERVAL_MS || 5000);

const sensors = db.prepare('SELECT * FROM sensors').all();
if (sensors.length === 0) {
  console.error('No sensors found. Run `npm run seed` first.');
  process.exit(1);
}

function rand(min, max) {
  return Math.random() * (max - min) + min;
}

async function postReading(sensor) {
  const isQuality = sensor.type === 'quality';
  // Occasionally simulate an anomaly so alerts/leaks have something to catch
  const anomaly = Math.random() < 0.08;

  if (isQuality) {
    const body = anomaly
      ? {
          ph: rand(4.5, 5.5),
          turbidity_ntu: rand(8, 15),
          temperature_c: rand(20, 25),
          tds_ppm: rand(300, 400),
        }
      : {
          ph: rand(6.8, 7.8),
          turbidity_ntu: rand(0.5, 3),
          temperature_c: rand(18, 24),
          tds_ppm: rand(100, 300),
        };
    const res = await fetch(`${BASE_URL}/api/quality`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': sensor.api_key },
      body: JSON.stringify(body),
    });
    return { sensor: sensor.label, status: res.status };
  } else {
    const zone = db.prepare('SELECT * FROM zones WHERE id = ?').get(sensor.zone_id);
    const normalFlow = rand(2, zone.max_normal_flow_lpm * 0.8);
    const flow_rate_lpm = anomaly ? rand(zone.max_normal_flow_lpm * 1.5, zone.max_normal_flow_lpm * 3) : normalFlow;

    const res = await fetch(`${BASE_URL}/api/leaks/ingest-flow`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': sensor.api_key },
      body: JSON.stringify({ flow_rate_lpm }),
    });

    // Also log it as usage so Water Usage / Distribution / Analytics have data
    const litersThisTick = flow_rate_lpm * (INTERVAL_MS / 60000);
    await fetch(`${BASE_URL}/api/usage/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': sensor.api_key },
      body: JSON.stringify({ liters: litersThisTick }),
    });

    return { sensor: sensor.label, status: res.status, flow_rate_lpm: flow_rate_lpm.toFixed(1) };
  }
}

console.log(`Starting AquaFair simulator against ${BASE_URL} (every ${INTERVAL_MS}ms)`);
setInterval(() => {
  sensors.forEach((sensor) => {
    postReading(sensor)
      .then((r) => console.log(new Date().toISOString(), r))
      .catch((err) => console.error('Simulator error:', err.message));
  });
}, INTERVAL_MS);
