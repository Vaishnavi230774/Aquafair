const express = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

// Shows each zone's allocation vs actual usage today, and a fairness rating
router.get('/', requireAuth, (req, res) => {
  const zones = db.prepare('SELECT * FROM zones').all();
  const rows = zones.map((z) => {
    const used = db
      .prepare(
        `SELECT COALESCE(SUM(liters),0) as total FROM water_usage
         WHERE zone_id = ? AND date(recorded_at) = date('now')`
      )
      .get(z.id).total;
    const pct = z.allocated_liters_per_day ? used / z.allocated_liters_per_day : null;
    let status = 'fair';
    if (pct != null) {
      if (pct > 1.2) status = 'over-supplied';
      else if (pct < 0.6) status = 'under-supplied';
    }
    return {
      zone_id: z.id,
      zone_name: z.name,
      type: z.type,
      allocated_liters_per_day: z.allocated_liters_per_day,
      used_today: Math.round(used),
      pct_of_allocation: pct != null ? Math.round(pct * 100) : null,
      status,
    };
  });
  res.json(rows);
});

router.patch('/allocations/:zoneId', requireAuth, requireRole('admin'), (req, res) => {
  const { allocated_liters_per_day } = req.body;
  if (allocated_liters_per_day == null) {
    return res.status(400).json({ error: 'allocated_liters_per_day is required' });
  }
  db.prepare('UPDATE zones SET allocated_liters_per_day = ? WHERE id = ?').run(
    allocated_liters_per_day,
    req.params.zoneId
  );
  res.json(db.prepare('SELECT * FROM zones WHERE id = ?').get(req.params.zoneId));
});

module.exports = router;
