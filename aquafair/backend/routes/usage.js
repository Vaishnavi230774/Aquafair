const express = require('express');
const db = require('../db');
const { requireAuth, requireSensorKey } = require('../middleware/auth');
const { evaluateUsageForZoneToday } = require('../lib/detection');

const router = express.Router();

router.get('/', requireAuth, (req, res) => {
  const { zone_id, from, to, limit } = req.query;
  let sql = 'SELECT * FROM water_usage WHERE 1=1';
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
  params.push(Number(limit) || 200);
  res.json(db.prepare(sql).all(...params));
});

router.get('/summary', requireAuth, (req, res) => {
  const zones = db.prepare('SELECT * FROM zones').all();
  const summary = zones.map((z) => {
    const today = db
      .prepare(
        `SELECT COALESCE(SUM(liters),0) as total FROM water_usage
         WHERE zone_id = ? AND date(recorded_at) = date('now')`
      )
      .get(z.id).total;
    return {
      zone_id: z.id,
      zone_name: z.name,
      used_today: Math.round(today),
      allocated_per_day: z.allocated_liters_per_day,
      pct_of_allocation: z.allocated_liters_per_day
        ? Math.round((today / z.allocated_liters_per_day) * 100)
        : null,
    };
  });
  res.json(summary);
});

// Manual/meter entry by an authenticated operator
router.post('/', requireAuth, (req, res) => {
  const { zone_id, liters } = req.body;
  if (!zone_id || liters == null) return res.status(400).json({ error: 'zone_id and liters are required' });
  const info = db.prepare('INSERT INTO water_usage (zone_id, liters) VALUES (?, ?)').run(zone_id, liters);
  const alert = evaluateUsageForZoneToday(zone_id);
  res.status(201).json({
    record: db.prepare('SELECT * FROM water_usage WHERE id = ?').get(info.lastInsertRowid),
    alert,
  });
});

// Ingestion endpoint for real water meters (flow sensors reporting cumulative usage)
router.post('/ingest', requireSensorKey(db), (req, res) => {
  const sensor = req.sensor;
  const { liters } = req.body;
  if (liters == null) return res.status(400).json({ error: 'liters is required' });
  const info = db
    .prepare('INSERT INTO water_usage (zone_id, liters) VALUES (?, ?)')
    .run(sensor.zone_id, liters);
  db.prepare('UPDATE sensors SET last_seen_at = datetime(\'now\') WHERE id = ?').run(sensor.id);
  const alert = evaluateUsageForZoneToday(sensor.zone_id);
  res.status(201).json({
    record: db.prepare('SELECT * FROM water_usage WHERE id = ?').get(info.lastInsertRowid),
    alert,
  });
});

module.exports = router;
