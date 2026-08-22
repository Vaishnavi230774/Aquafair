// Seeds the database with a demo admin user, a few zones and sensors.
// Run with: npm run seed
require('dotenv').config();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('./db');

function upsertZone(name, type, location, maxFlow, allocation) {
  const existing = db.prepare('SELECT * FROM zones WHERE name = ?').get(name);
  if (existing) return existing;
  const info = db
    .prepare(
      `INSERT INTO zones (name, type, location, max_normal_flow_lpm, allocated_liters_per_day)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(name, type, location, maxFlow, allocation);
  return db.prepare('SELECT * FROM zones WHERE id = ?').get(info.lastInsertRowid);
}

function upsertSensor(zoneId, type, label) {
  const existing = db.prepare('SELECT * FROM sensors WHERE zone_id = ? AND label = ?').get(zoneId, label);
  if (existing) return existing;
  const apiKey = crypto.randomBytes(16).toString('hex');
  const info = db
    .prepare('INSERT INTO sensors (zone_id, type, label, api_key) VALUES (?, ?, ?, ?)')
    .run(zoneId, type, label, apiKey);
  return db.prepare('SELECT * FROM sensors WHERE id = ?').get(info.lastInsertRowid);
}

// Admin user
const adminEmail = 'admin@aquafair.local';
const existingAdmin = db.prepare('SELECT id FROM users WHERE email = ?').get(adminEmail);
if (!existingAdmin) {
  const password_hash = bcrypt.hashSync('admin123', 10);
  db.prepare(
    `INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin')`
  ).run('AquaFair Admin', adminEmail, password_hash);
  console.log(`Created admin user: ${adminEmail} / admin123`);
} else {
  console.log('Admin user already exists, skipping.');
}

const zoneA = upsertZone('Riverside Community', 'community', 'North Ward', 25, 4000);
const zoneB = upsertZone('Hillview Household Cluster', 'household', 'East Ward', 15, 800);
const zoneC = upsertZone('Market District', 'community', 'Central Ward', 30, 5000);

const sensors = [
  upsertSensor(zoneA.id, 'quality', 'Riverside Quality Sensor 1'),
  upsertSensor(zoneA.id, 'flow', 'Riverside Flow Meter 1'),
  upsertSensor(zoneB.id, 'quality', 'Hillview Quality Sensor 1'),
  upsertSensor(zoneB.id, 'flow', 'Hillview Flow Meter 1'),
  upsertSensor(zoneC.id, 'quality', 'Market Quality Sensor 1'),
  upsertSensor(zoneC.id, 'flow', 'Market Flow Meter 1'),
];

console.log('\nZones:');
console.table([zoneA, zoneB, zoneC].map((z) => ({ id: z.id, name: z.name, type: z.type })));

console.log('\nSensors (save these API keys - needed for real sensor ingestion, also used by simulator.js):');
console.table(sensors.map((s) => ({ id: s.id, zone_id: s.zone_id, type: s.type, label: s.label, api_key: s.api_key })));

console.log('\nSeed complete.');
