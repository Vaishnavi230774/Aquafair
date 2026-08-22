const express = require('express');
const db = require('../db');
const { requireAuth, requireSensorKey } = require('../middleware/auth');
const { evaluateFlowReading } = require('../lib/detection');

const router = express.Router();

router.get('/', requireAuth, (req, res) => {
  const { status, zone_id } = req.query;
  let sql = `SELECT leaks.*, zones.name as zone_name FROM leaks
             JOIN zones ON zones.id = leaks.zone_id WHERE 1=1`;
  const params = [];
  if (status) {
    sql += ' AND leaks.status = ?';
    params.push(status);
  }
  if (zone_id) {
    sql += ' AND leaks.zone_id = ?';
    params.push(zone_id);
  }
  sql += ' ORDER BY leaks.detected_at DESC';
  res.json(db.prepare(sql).all(...params));
});

router.patch('/:id', requireAuth, (req, res) => {
  const leak = db.prepare('SELECT * FROM leaks WHERE id = ?').get(req.params.id);
  if (!leak) return res.status(404).json({ error: 'Leak not found' });
  if (req.body.status === 'resolved') {
    db.prepare(`UPDATE leaks SET status = 'resolved', resolved_at = datetime('now') WHERE id = ?`).run(
      req.params.id
    );
  }
  res.json(db.prepare('SELECT * FROM leaks WHERE id = ?').get(req.params.id));
});

// Real flow-sensor ingestion — this is what actually triggers leak detection
router.post('/ingest-flow', requireSensorKey(db), (req, res) => {
  const sensor = req.sensor;
  if (sensor.type !== 'flow') {
    return res.status(400).json({ error: 'This sensor is not registered as a flow sensor' });
  }
  const { flow_rate_lpm } = req.body;
  if (flow_rate_lpm == null) return res.status(400).json({ error: 'flow_rate_lpm is required' });

  const info = db
    .prepare('INSERT INTO flow_readings (sensor_id, zone_id, flow_rate_lpm) VALUES (?, ?, ?)')
    .run(sensor.id, sensor.zone_id, flow_rate_lpm);
  db.prepare('UPDATE sensors SET last_seen_at = datetime(\'now\') WHERE id = ?').run(sensor.id);

  const reading = db.prepare('SELECT * FROM flow_readings WHERE id = ?').get(info.lastInsertRowid);
  const result = evaluateFlowReading(reading);

  res.status(201).json({ reading, ...result });
});

module.exports = router;
