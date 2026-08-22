const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// metric = usage | ph | turbidity_ntu | tds_ppm
// bucket = daily | monthly
router.get('/trends', requireAuth, (req, res) => {
  const { metric = 'usage', bucket = 'daily', zone_id, days = 30 } = req.query;
  const dateFmt = bucket === 'monthly' ? '%Y-%m' : '%Y-%m-%d';

  let sql, params;
  if (metric === 'usage') {
    sql = `SELECT strftime('${dateFmt}', recorded_at) as period, SUM(liters) as value
           FROM water_usage WHERE recorded_at >= datetime('now', ?)`;
    params = [`-${Number(days)} days`];
    if (zone_id) {
      sql += ' AND zone_id = ?';
      params.push(zone_id);
    }
  } else {
    const col = ['ph', 'turbidity_ntu', 'tds_ppm', 'temperature_c'].includes(metric)
      ? metric
      : 'ph';
    sql = `SELECT strftime('${dateFmt}', recorded_at) as period, AVG(${col}) as value
           FROM water_quality_readings WHERE recorded_at >= datetime('now', ?)`;
    params = [`-${Number(days)} days`];
    if (zone_id) {
      sql += ' AND zone_id = ?';
      params.push(zone_id);
    }
  }
  sql += ' GROUP BY period ORDER BY period ASC';
  res.json(db.prepare(sql).all(...params));
});

router.get('/alerts-breakdown', requireAuth, (req, res) => {
  const byType = db
    .prepare(`SELECT type, COUNT(*) as n FROM alerts GROUP BY type`)
    .all();
  const bySeverity = db
    .prepare(`SELECT severity, COUNT(*) as n FROM alerts GROUP BY severity`)
    .all();
  res.json({ byType, bySeverity });
});

module.exports = router;
