window.AquaPages = window.AquaPages || {};

AquaPages.quality = {
  chart: null,

  async render() {
    const el = document.getElementById('page-content');
    try {
      const [zones, latest] = await Promise.all([AquaAPI.get('/zones'), AquaAPI.get('/quality/latest')]);

      el.innerHTML = `
        <div class="filter-row">
          <select id="q-zone-filter">
            <option value="">All zones</option>
            ${zones.map((z) => `<option value="${z.id}">${escapeHtml(z.name)}</option>`).join('')}
          </select>
        </div>

        <div class="grid grid-2">
          <div class="card">
            <h3>Current readings by zone</h3>
            <p class="sub">Safe ranges: pH 6.5–8.5 · Turbidity ≤ 5 NTU · TDS ≤ 500 ppm</p>
            <div id="q-latest-table"></div>
          </div>
          <div class="card">
            <h3>pH trend (last 30 days)</h3>
            <p class="sub">Daily average across selected zone(s)</p>
            <canvas id="q-chart" height="180"></canvas>
          </div>
        </div>

        <h2 class="section-title">Recent readings log</h2>
        <div class="card"><div id="q-log-table"></div></div>
      `;

      this.renderLatest(latest);
      this.loadChartAndLog();

      document.getElementById('q-zone-filter').addEventListener('change', () => this.loadChartAndLog());
    } catch (err) {
      el.innerHTML = `<div class="empty-state">Couldn't load water quality data: ${escapeHtml(err.message)}</div>`;
    }
  },

  renderLatest(latest) {
    const container = document.getElementById('q-latest-table');
    if (!latest || latest.length === 0) {
      container.innerHTML = `<div class="empty-state">No zones configured yet.</div>`;
      return;
    }
    container.innerHTML = `
      <table>
        <thead><tr><th class="text">Zone</th><th>pH</th><th>Turbidity</th><th>TDS</th><th>Status</th></tr></thead>
        <tbody>
          ${latest
            .map(({ zone, reading }) => {
              const status = this.statusFor(reading);
              return `<tr>
                <td class="text">${escapeHtml(zone.name)}</td>
                <td>${reading ? num(reading.ph, 2) : '—'}</td>
                <td>${reading ? num(reading.turbidity_ntu, 1) : '—'}</td>
                <td>${reading ? num(reading.tds_ppm, 0) : '—'}</td>
                <td>${badge(status.label, status.cls)}</td>
              </tr>`;
            })
            .join('')}
        </tbody>
      </table>`;
  },

  statusFor(reading) {
    if (!reading) return { label: 'No data', cls: 'info' };
    const phBad = reading.ph != null && (reading.ph < 6.5 || reading.ph > 8.5);
    const turbBad = reading.turbidity_ntu != null && reading.turbidity_ntu > 5;
    if (phBad || turbBad) return { label: 'Needs attention', cls: 'critical' };
    return { label: 'Safe', cls: 'resolved' };
  },

  async loadChartAndLog() {
    const zoneId = document.getElementById('q-zone-filter').value;
    const [trend, log] = await Promise.all([
      AquaAPI.get(`/analytics/trends?metric=ph&bucket=daily&days=30${zoneId ? `&zone_id=${zoneId}` : ''}`),
      AquaAPI.get(`/quality?limit=50${zoneId ? `&zone_id=${zoneId}` : ''}`),
    ]);

    const ctx = document.getElementById('q-chart');
    if (this.chart) this.chart.destroy();
    this.chart = new Chart(ctx, {
      type: 'line',
      data: {
        labels: trend.map((t) => t.period),
        datasets: [
          {
            label: 'Avg pH',
            data: trend.map((t) => t.value),
            borderColor: '#1B98A6',
            backgroundColor: 'rgba(27,152,166,0.12)',
            fill: true,
            tension: 0.3,
            pointRadius: 2,
          },
        ],
      },
      options: {
        plugins: { legend: { display: false } },
        scales: { y: { suggestedMin: 5.5, suggestedMax: 9 } },
      },
    });

    document.getElementById('q-log-table').innerHTML =
      log.length === 0
        ? `<div class="empty-state">No readings logged yet. Run the simulator or connect a sensor.</div>`
        : `<table>
            <thead><tr><th>When</th><th>pH</th><th>Turbidity</th><th>Temp</th><th>TDS</th></tr></thead>
            <tbody>
              ${log
                .map(
                  (r) => `<tr>
                    <td>${fmtDate(r.recorded_at)}</td>
                    <td>${num(r.ph, 2)}</td>
                    <td>${num(r.turbidity_ntu, 1)}</td>
                    <td>${num(r.temperature_c, 1)}</td>
                    <td>${num(r.tds_ppm, 0)}</td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>`;
  },
};
