const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/', requireAuth, (req, res) => {
  const { status, type, severity, zone_id } = req.query;
  let sql = 'SELECT * FROM alerts WHERE 1=1';
  const params = [];
  if (status) {
    sql += ' AND status = ?';
    params.push(status);
  }
  if (type) {
    sql += ' AND type = ?';
    params.push(type);
  }
  if (severity) {
    sql += ' AND severity = ?';
    params.push(severity);
  }
  if (zone_id) {
    sql += ' AND zone_id = ?';
    params.push(zone_id);
  }
  sql += ' ORDER BY created_at DESC LIMIT 200';
  res.json(db.prepare(sql).all(...params));
});

router.patch('/:id', requireAuth, (req, res) => {
  const alert = db.prepare('SELECT * FROM alerts WHERE id = ?').get(req.params.id);
  if (!alert) return res.status(404).json({ error: 'Alert not found' });
  const { status } = req.body;
  if (!['open', 'acknowledged', 'resolved'].includes(status)) {
    return res.status(400).json({ error: 'status must be open, acknowledged or resolved' });
  }
  if (status === 'resolved') {
    db.prepare(`UPDATE alerts SET status = ?, resolved_at = datetime('now') WHERE id = ?`).run(
      status,
      req.params.id
    );
  } else {
    db.prepare('UPDATE alerts SET status = ? WHERE id = ?').run(status, req.params.id);
  }
  res.json(db.prepare('SELECT * FROM alerts WHERE id = ?').get(req.params.id));
});

module.exports = router;
