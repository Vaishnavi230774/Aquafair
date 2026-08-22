const db = require('../db');

// Safe drinking-water thresholds (WHO-style general guidance, adjustable per deployment)
const QUALITY_LIMITS = {
  ph: { min: 6.5, max: 8.5 },
  turbidity_ntu: { max: 5 },
  tds_ppm: { max: 500 },
  temperature_c: { max: 35 },
};

function createAlert({ type, severity, zone_id, message }) {
  const stmt = db.prepare(
    `INSERT INTO alerts (type, severity, zone_id, message) VALUES (?, ?, ?, ?)`
  );
  const info = stmt.run(type, severity, zone_id, message);
  return db.prepare('SELECT * FROM alerts WHERE id = ?').get(info.lastInsertRowid);
}

// Returns array of newly created alerts (may be empty)
function evaluateQualityReading(reading) {
  const alerts = [];
  const { ph, turbidity_ntu, tds_ppm, temperature_c, zone_id } = reading;

  if (ph != null && (ph < QUALITY_LIMITS.ph.min || ph > QUALITY_LIMITS.ph.max)) {
    alerts.push(
      createAlert({
        type: 'quality',
        severity: 'critical',
        zone_id,
        message: `pH out of safe range: ${ph.toFixed(2)} (safe range ${QUALITY_LIMITS.ph.min}-${QUALITY_LIMITS.ph.max})`,
      })
    );
  }
  if (turbidity_ntu != null && turbidity_ntu > QUALITY_LIMITS.turbidity_ntu.max) {
    alerts.push(
      createAlert({
        type: 'quality',
        severity: turbidity_ntu > 10 ? 'critical' : 'warning',
        zone_id,
        message: `High turbidity: ${turbidity_ntu.toFixed(1)} NTU (limit ${QUALITY_LIMITS.turbidity_ntu.max} NTU)`,
      })
    );
  }
  if (tds_ppm != null && tds_ppm > QUALITY_LIMITS.tds_ppm.max) {
    alerts.push(
      createAlert({
        type: 'quality',
        severity: 'warning',
        zone_id,
        message: `Elevated total dissolved solids: ${tds_ppm.toFixed(0)} ppm (limit ${QUALITY_LIMITS.tds_ppm.max} ppm)`,
      })
    );
  }
  if (temperature_c != null && temperature_c > QUALITY_LIMITS.temperature_c.max) {
    alerts.push(
      createAlert({
        type: 'quality',
        severity: 'info',
        zone_id,
        message: `Water temperature elevated: ${temperature_c.toFixed(1)}°C`,
      })
    );
  }
  return alerts;
}

// Simple threshold + sustained-flow leak detection.
// A leak is flagged when flow exceeds the zone's configured max normal flow
// for at least MIN_CONSECUTIVE readings in a row (avoids false positives from a single spike).
const MIN_CONSECUTIVE = 3;

function evaluateFlowReading({ zone_id, sensor_id, flow_rate_lpm }) {
  const zone = db.prepare('SELECT * FROM zones WHERE id = ?').get(zone_id);
  if (!zone) return { leak: null, alert: null };

  const threshold = zone.max_normal_flow_lpm;
  if (flow_rate_lpm <= threshold) return { leak: null, alert: null };

  // Check the last N readings for this sensor to confirm sustained excess flow
  const recent = db
    .prepare(
      `SELECT flow_rate_lpm FROM flow_readings
       WHERE sensor_id = ? ORDER BY id DESC LIMIT ?`
    )
    .all(sensor_id, MIN_CONSECUTIVE - 1);

  const sustained =
    recent.length >= MIN_CONSECUTIVE - 1 && recent.every((r) => r.flow_rate_lpm > threshold);

  if (!sustained) return { leak: null, alert: null };

  // Avoid duplicate active leaks for the same zone
  const existing = db
    .prepare(`SELECT * FROM leaks WHERE zone_id = ? AND status = 'active'`)
    .get(zone_id);
  if (existing) return { leak: existing, alert: null };

  const overBy = flow_rate_lpm / threshold;
  const severity = overBy > 2 ? 'severe' : overBy > 1.5 ? 'moderate' : 'minor';

  const leakInfo = db
    .prepare(
      `INSERT INTO leaks (zone_id, sensor_id, flow_rate_lpm, expected_flow_lpm, severity)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(zone_id, sensor_id, flow_rate_lpm, threshold, severity);
  const leak = db.prepare('SELECT * FROM leaks WHERE id = ?').get(leakInfo.lastInsertRowid);

  const alert = createAlert({
    type: 'leak',
    severity: severity === 'severe' ? 'critical' : severity === 'moderate' ? 'warning' : 'info',
    zone_id,
    message: `Possible leak detected in ${zone.name}: flow ${flow_rate_lpm.toFixed(
      1
    )} L/min vs expected max ${threshold} L/min`,
  });

  return { leak, alert };
}

// Compares today's usage against the zone's fair allocation
function evaluateUsageForZoneToday(zone_id) {
  const zone = db.prepare('SELECT * FROM zones WHERE id = ?').get(zone_id);
  if (!zone) return null;

  const row = db
    .prepare(
      `SELECT COALESCE(SUM(liters), 0) as total FROM water_usage
       WHERE zone_id = ? AND date(recorded_at) = date('now')`
    )
    .get(zone_id);

  const total = row.total;
  if (total > zone.allocated_liters_per_day * 1.2) {
    // avoid alert spam: only one open "usage" alert per zone per day
    const already = db
      .prepare(
        `SELECT * FROM alerts WHERE type = 'usage' AND zone_id = ? AND status = 'open'
         AND date(created_at) = date('now')`
      )
      .get(zone_id);
    if (!already) {
      return createAlert({
        type: 'usage',
        severity: total > zone.allocated_liters_per_day * 1.5 ? 'critical' : 'warning',
        zone_id,
        message: `Excessive usage in ${zone.name}: ${total.toFixed(
          0
        )} L today vs ${zone.allocated_liters_per_day} L fair allocation`,
      });
    }
  }
  return null;
}

module.exports = {
  QUALITY_LIMITS,
  createAlert,
  evaluateQualityReading,
  evaluateFlowReading,
  evaluateUsageForZoneToday,
};
