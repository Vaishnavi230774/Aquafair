window.AquaPages = window.AquaPages || {};

AquaPages.alerts = {
  async render() {
    const el = document.getElementById('page-content');
    el.innerHTML = `
      <div class="filter-row">
        <select id="a-status-filter">
          <option value="open">Open</option>
          <option value="acknowledged">Acknowledged</option>
          <option value="resolved">Resolved</option>
          <option value="">All</option>
        </select>
        <select id="a-type-filter">
          <option value="">All types</option>
          <option value="quality">Quality</option>
          <option value="leak">Leak</option>
          <option value="usage">Usage</option>
          <option value="distribution">Distribution</option>
        </select>
      </div>
      <div class="card"><div id="a-table"></div></div>
    `;
    await this.load();
    document.getElementById('a-status-filter').addEventListener('change', () => this.load());
    document.getElementById('a-type-filter').addEventListener('change', () => this.load());

    document.getElementById('a-table').addEventListener('click', async (e) => {
      const ack = e.target.closest('[data-ack]');
      const res = e.target.closest('[data-resolve]');
      if (ack) {
        await AquaAPI.patch(`/alerts/${ack.dataset.ack}`, { status: 'acknowledged' });
        this.load();
      } else if (res) {
        await AquaAPI.patch(`/alerts/${res.dataset.resolve}`, { status: 'resolved' });
        this.load();
      }
    });
  },

  async load() {
    const status = document.getElementById('a-status-filter').value;
    const type = document.getElementById('a-type-filter').value;
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    if (type) params.set('type', type);
    const alerts = await AquaAPI.get(`/alerts?${params.toString()}`);
    this.renderTable(alerts);
  },

  renderTable(alerts) {
    const container = document.getElementById('a-table');
    if (alerts.length === 0) {
      container.innerHTML = `<div class="empty-state">No alerts match this filter.</div>`;
      return;
    }
    container.innerHTML = `
      <table>
        <thead><tr><th>Type</th><th>Severity</th><th class="text">Message</th><th>Status</th><th>When</th><th></th></tr></thead>
        <tbody>
          ${alerts
            .map(
              (a) => `<tr>
                <td class="text">${escapeHtml(a.type)}</td>
                <td>${badge(a.severity, a.severity)}</td>
                <td class="text">${escapeHtml(a.message)}</td>
                <td>${badge(a.status, a.status)}</td>
                <td>${fmtDate(a.created_at)}</td>
                <td>
                  ${a.status !== 'acknowledged' && a.status !== 'resolved' ? `<button class="btn-sm" data-ack="${a.id}">Acknowledge</button>` : ''}
                  ${a.status !== 'resolved' ? `<button class="btn-sm" data-resolve="${a.id}">Resolve</button>` : ''}
                </td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>`;
  },
};
