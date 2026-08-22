const express = require('express');
const crypto = require('crypto');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', requireAuth, (req, res) => {
  res.json(db.prepare('SELECT * FROM zones ORDER BY name').all());
});

router.post('/', requireAuth, requireRole('admin'), (req, res) => {
  const { name, type, location, max_normal_flow_lpm, allocated_liters_per_day } = req.body;
  if (!name || !type) return res.status(400).json({ error: 'name and type are required' });
  const info = db
    .prepare(
      `INSERT INTO zones (name, type, location, max_normal_flow_lpm, allocated_liters_per_day)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(name, type, location || null, max_normal_flow_lpm || 20, allocated_liters_per_day || 500);
  res.status(201).json(db.prepare('SELECT * FROM zones WHERE id = ?').get(info.lastInsertRowid));
});

router.patch('/:id', requireAuth, requireRole('admin'), (req, res) => {
  const zone = db.prepare('SELECT * FROM zones WHERE id = ?').get(req.params.id);
  if (!zone) return res.status(404).json({ error: 'Zone not found' });
  const fields = ['name', 'type', 'location', 'max_normal_flow_lpm', 'allocated_liters_per_day'];
  const updates = fields.filter((f) => req.body[f] !== undefined);
  if (updates.length === 0) return res.json(zone);
  const setClause = updates.map((f) => `${f} = ?`).join(', ');
  const values = updates.map((f) => req.body[f]);
  db.prepare(`UPDATE zones SET ${setClause} WHERE id = ?`).run(...values, req.params.id);
  res.json(db.prepare('SELECT * FROM zones WHERE id = ?').get(req.params.id));
});

// --- Sensors ---
router.get('/:id/sensors', requireAuth, (req, res) => {
  res.json(db.prepare('SELECT * FROM sensors WHERE zone_id = ?').all(req.params.id));
});

router.post('/:id/sensors', requireAuth, requireRole('admin', 'operator'), (req, res) => {
  const { type, label } = req.body;
  if (!type || !label) return res.status(400).json({ error: 'type and label are required' });
  const apiKey = crypto.randomBytes(16).toString('hex');
  const info = db
    .prepare('INSERT INTO sensors (zone_id, type, label, api_key) VALUES (?, ?, ?, ?)')
    .run(req.params.id, type, label, apiKey);
  res.status(201).json(db.prepare('SELECT * FROM sensors WHERE id = ?').get(info.lastInsertRowid));
});

module.exports = router;
