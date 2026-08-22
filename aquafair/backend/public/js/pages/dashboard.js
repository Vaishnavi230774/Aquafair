window.AquaPages = window.AquaPages || {};

AquaPages.dashboard = {
  async render() {
    const el = document.getElementById('page-content');
    try {
      const s = await AquaAPI.get('/dashboard/summary');

      const leakTone = s.activeLeaks > 0 ? 'bad' : 'good';
      const alertTone = s.criticalAlerts > 0 ? 'bad' : s.openAlerts > 0 ? 'warn' : 'good';
      const fairnessTone = s.fairnessScore >= 80 ? 'good' : s.fairnessScore >= 60 ? 'warn' : 'bad';

      el.innerHTML = `
        <div class="grid grid-4">
          ${statCard('Zones monitored', s.zoneCount, 'across the network')}
          ${statCard('Water used today', `${s.totalUsageToday.toLocaleString()} L`, 'all zones combined')}
          ${statCard('Active leaks', s.activeLeaks, s.activeLeaks ? 'needs attention' : 'none detected', leakTone)}
          ${statCard('Open alerts', s.openAlerts, `${s.criticalAlerts} critical`, alertTone)}
        </div>

        <div class="grid grid-2" style="margin-top:18px; align-items:start;">
          <div class="card">
            <h3>Distribution fairness</h3>
            <p class="sub">How evenly water is shared versus each zone's fair allocation</p>
            <div class="fairness-wrap">
              ${fairnessRing(s.fairnessScore)}
              <div>
                <div class="stat-value ${fairnessTone}" style="font-size:22px;">${s.fairnessScore >= 80 ? 'Fair' : s.fairnessScore >= 60 ? 'Uneven' : 'Unfair'}</div>
                <div class="stat-meta">100 = every zone within its allocation today</div>
              </div>
            </div>
          </div>

          <div class="card">
            <h3>Recent alerts</h3>
            <p class="sub">Latest events across all modules</p>
            ${this.alertsTable(s.recentAlerts)}
          </div>
        </div>

        <h2 class="section-title">Latest water quality by zone</h2>
        <div class="card">
          ${this.qualityTable(s.latestQualityByZone)}
        </div>
      `;
    } catch (err) {
      el.innerHTML = `<div class="empty-state">Couldn't load dashboard: ${escapeHtml(err.message)}</div>`;
    }
  },

  alertsTable(alerts) {
    if (!alerts || alerts.length === 0) return `<div class="empty-state">No alerts yet — all clear.</div>`;
    return `
      <table>
        <thead><tr><th>Type</th><th>Severity</th><th class="text">Message</th><th>When</th></tr></thead>
        <tbody>
          ${alerts
            .map(
              (a) => `
            <tr>
              <td class="text">${escapeHtml(a.type)}</td>
              <td>${badge(a.severity, a.severity)}</td>
              <td class="text">${escapeHtml(a.message)}</td>
              <td>${fmtDate(a.created_at)}</td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>`;
  },

  qualityTable(rows) {
    if (!rows || rows.length === 0) return `<div class="empty-state">No zones yet.</div>`;
    return `
      <table>
        <thead><tr><th class="text">Zone</th><th>pH</th><th>Turbidity (NTU)</th><th>Temp (°C)</th><th>TDS (ppm)</th><th>Last reading</th></tr></thead>
        <tbody>
          ${rows
            .map((r) => {
              const q = r.latest;
              return `<tr>
                <td class="text">${escapeHtml(r.zone_name)}</td>
                <td>${q ? num(q.ph, 2) : '—'}</td>
                <td>${q ? num(q.turbidity_ntu, 1) : '—'}</td>
                <td>${q ? num(q.temperature_c, 1) : '—'}</td>
                <td>${q ? num(q.tds_ppm, 0) : '—'}</td>
                <td>${q ? fmtDate(q.recorded_at) : 'No data yet'}</td>
              </tr>`;
            })
            .join('')}
        </tbody>
      </table>`;
  },
};
