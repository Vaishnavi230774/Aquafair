const express = require('express');
const db = require('../db');
const { requireAuth, requireSensorKey } = require('../middleware/auth');
const { evaluateQualityReading } = require('../lib/detection');

const router = express.Router();

router.get('/', requireAuth, (req, res) => {
  const { zone_id, from, to, limit } = req.query;
  let sql = 'SELECT * FROM water_quality_readings WHERE 1=1';
  const params = [];
  if (zone_id) {
    sql += ' AND zone_id = ?';
    params.push(zone_id);
  }
  if (from) {
    sql += ' AND recorded_at >= ?';
    params.push(from);
  }
  if (to) {
    sql += ' AND recorded_at <= ?';
    params.push(to);
  }
  sql += ' ORDER BY recorded_at DESC LIMIT ?';
  params.push(Number(limit) || 100);
  res.json(db.prepare(sql).all(...params));
});

router.get('/latest', requireAuth, (req, res) => {
  const zones = db.prepare('SELECT id, name FROM zones').all();
  const results = zones.map((z) => ({
    zone: z,
    reading: db
      .prepare('SELECT * FROM water_quality_readings WHERE zone_id = ? ORDER BY recorded_at DESC LIMIT 1')
      .get(z.id),
  }));
  res.json(results);
});

// Ingestion endpoint for real sensors (authenticated via X-API-Key, no user login required)
router.post('/', requireSensorKey(db), (req, res) => {
  const sensor = req.sensor;
  if (sensor.type !== 'quality') {
    return res.status(400).json({ error: 'This sensor is not registered as a quality sensor' });
  }
  const { ph, turbidity_ntu, temperature_c, tds_ppm } = req.body;
  const info = db
    .prepare(
      `INSERT INTO water_quality_readings (sensor_id, zone_id, ph, turbidity_ntu, temperature_c, tds_ppm)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(sensor.id, sensor.zone_id, ph ?? null, turbidity_ntu ?? null, temperature_c ?? null, tds_ppm ?? null);

  db.prepare('UPDATE sensors SET last_seen_at = datetime(\'now\') WHERE id = ?').run(sensor.id);

  const reading = db.prepare('SELECT * FROM water_quality_readings WHERE id = ?').get(info.lastInsertRowid);
  const alerts = evaluateQualityReading(reading);

  res.status(201).json({ reading, alerts });
});

module.exports = router;
