const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/summary', requireAuth, (req, res) => {
  const zones = db.prepare('SELECT * FROM zones').all();

  const latestQualityByZone = zones.map((z) => {
    const latest = db
      .prepare(
        `SELECT * FROM water_quality_readings WHERE zone_id = ? ORDER BY recorded_at DESC LIMIT 1`
      )
      .get(z.id);
    return { zone_id: z.id, zone_name: z.name, latest };
  });

  const usageToday = db
    .prepare(
      `SELECT zone_id, COALESCE(SUM(liters),0) as total FROM water_usage
       WHERE date(recorded_at) = date('now') GROUP BY zone_id`
    )
    .all();
  const totalUsageToday = usageToday.reduce((sum, r) => sum + r.total, 0);

  const activeLeaks = db.prepare(`SELECT COUNT(*) as n FROM leaks WHERE status = 'active'`).get().n;
  const openAlerts = db.prepare(`SELECT COUNT(*) as n FROM alerts WHERE status = 'open'`).get().n;
  const criticalAlerts = db
    .prepare(`SELECT COUNT(*) as n FROM alerts WHERE status = 'open' AND severity = 'critical'`)
    .get().n;

  // Fairness score: 100 minus average absolute % deviation from allocation, floored at 0
  let fairnessScore = 100;
  if (zones.length > 0) {
    const deviations = zones.map((z) => {
      const used = usageToday.find((u) => u.zone_id === z.id)?.total || 0;
      if (!z.allocated_liters_per_day) return 0;
      return Math.min(1, Math.abs(used - z.allocated_liters_per_day) / z.allocated_liters_per_day);
    });
    const avgDeviation = deviations.reduce((a, b) => a + b, 0) / deviations.length;
    fairnessScore = Math.round(100 - avgDeviation * 100);
  }

  const recentAlerts = db
    .prepare(`SELECT * FROM alerts ORDER BY created_at DESC LIMIT 5`)
    .all();

  res.json({
    zoneCount: zones.length,
    latestQualityByZone,
    totalUsageToday: Math.round(totalUsageToday),
    activeLeaks,
    openAlerts,
    criticalAlerts,
    fairnessScore,
    recentAlerts,
  });
});

module.exports = router;






