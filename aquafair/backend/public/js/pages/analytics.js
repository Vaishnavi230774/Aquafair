window.AquaPages = window.AquaPages || {};

AquaPages.analytics = {
  usageChart: null,
  qualityChart: null,
  breakdownChart: null,

  async render() {
    const el = document.getElementById('page-content');
    el.innerHTML = `
      <div class="filter-row">
        <select id="an-bucket">
          <option value="daily">Daily</option>
          <option value="monthly">Monthly</option>
        </select>
      </div>
      <div class="grid grid-2">
        <div class="card">
          <h3>Water usage trend</h3>
          <p class="sub">Total liters consumed, all zones</p>
          <canvas id="an-usage-chart" height="200"></canvas>
        </div>
        <div class="card">
          <h3>Water quality trend</h3>
          <p class="sub">Average turbidity (NTU)</p>
          <canvas id="an-quality-chart" height="200"></canvas>
        </div>
      </div>
      <h2 class="section-title">Alerts breakdown</h2>
      <div class="grid grid-2">
        <div class="card">
          <h3>By type</h3>
          <canvas id="an-breakdown-chart" height="200"></canvas>
        </div>
        <div class="card">
          <h3>By severity</h3>
          <div id="an-severity-table"></div>
        </div>
      </div>
    `;
    await this.load();
    document.getElementById('an-bucket').addEventListener('change', () => this.load());
  },

  async load() {
    const bucket = document.getElementById('an-bucket').value;
    const days = bucket === 'monthly' ? 365 : 30;
    const [usage, quality, breakdown] = await Promise.all([
      AquaAPI.get(`/analytics/trends?metric=usage&bucket=${bucket}&days=${days}`),
      AquaAPI.get(`/analytics/trends?metric=turbidity_ntu&bucket=${bucket}&days=${days}`),
      AquaAPI.get('/analytics/alerts-breakdown'),
    ]);

    const usageCtx = document.getElementById('an-usage-chart');
    if (this.usageChart) this.usageChart.destroy();
    this.usageChart = new Chart(usageCtx, {
      type: 'bar',
      data: {
        labels: usage.map((u) => u.period),
        datasets: [{ label: 'Liters', data: usage.map((u) => u.value), backgroundColor: '#1B98A6' }],
      },
      options: { plugins: { legend: { display: false } } },
    });

    const qualityCtx = document.getElementById('an-quality-chart');
    if (this.qualityChart) this.qualityChart.destroy();
    this.qualityChart = new Chart(qualityCtx, {
      type: 'line',
      data: {
        labels: quality.map((q) => q.period),
        datasets: [
          {
            label: 'Turbidity (NTU)',
            data: quality.map((q) => q.value),
            borderColor: '#E4572E',
            backgroundColor: 'rgba(228,87,46,0.12)',
            fill: true,
            tension: 0.3,
            pointRadius: 2,
          },
        ],
      },
      options: { plugins: { legend: { display: false } } },
    });

    const breakdownCtx = document.getElementById('an-breakdown-chart');
    if (this.breakdownChart) this.breakdownChart.destroy();
    this.breakdownChart = new Chart(breakdownCtx, {
      type: 'doughnut',
      data: {
        labels: breakdown.byType.map((b) => b.type),
        datasets: [
          {
            data: breakdown.byType.map((b) => b.n),
            backgroundColor: ['#1B98A6', '#E8A33D', '#E4572E', '#3FA57E'],
          },
        ],
      },
    });

    document.getElementById('an-severity-table').innerHTML =
      breakdown.bySeverity.length === 0
        ? `<div class="empty-state">No alerts yet.</div>`
        : `<table>
            <thead><tr><th>Severity</th><th>Count</th></tr></thead>
            <tbody>
              ${breakdown.bySeverity
                .map((s) => `<tr><td>${badge(s.severity, s.severity)}</td><td>${s.n}</td></tr>`)
                .join('')}
            </tbody>
          </table>`;
  },
};
