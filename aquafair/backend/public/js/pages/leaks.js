window.AquaPages = window.AquaPages || {};

AquaPages.leaks = {
  async render() {
    const el = document.getElementById('page-content');
    try {
      const [active, resolved] = await Promise.all([
        AquaAPI.get('/leaks?status=active'),
        AquaAPI.get('/leaks?status=resolved'),
      ]);

      el.innerHTML = `
        <div class="grid grid-3">
          ${statCard('Active leaks', active.length, active.length ? 'Investigate now' : 'None detected', active.length ? 'bad' : 'good')}
          ${statCard('Resolved (all time)', resolved.length, 'Fixed leaks on record')}
          ${statCard('Detection method', 'Sustained flow', 'Flow > zone threshold for 3+ readings')}
        </div>

        <h2 class="section-title">Active leaks</h2>
        <div class="card"><div id="leaks-active-table"></div></div>

        <h2 class="section-title">Resolved leaks</h2>
        <div class="card"><div id="leaks-resolved-table"></div></div>
      `;

      this.renderTable('leaks-active-table', active, true);
      this.renderTable('leaks-resolved-table', resolved, false);

      document.getElementById('leaks-active-table').addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-resolve]');
        if (!btn) return;
        await AquaAPI.patch(`/leaks/${btn.dataset.resolve}`, { status: 'resolved' });
        this.render();
      });
    } catch (err) {
      el.innerHTML = `<div class="empty-state">Couldn't load leak data: ${escapeHtml(err.message)}</div>`;
    }
  },

  renderTable(containerId, rows, showAction) {
    const container = document.getElementById(containerId);
    if (!rows || rows.length === 0) {
      container.innerHTML = `<div class="empty-state">${showAction ? 'No active leaks — network looks healthy.' : 'No resolved leaks yet.'}</div>`;
      return;
    }
    container.innerHTML = `
      <table>
        <thead><tr><th class="text">Zone</th><th>Severity</th><th>Flow</th><th>Expected max</th><th>Detected</th>${showAction ? '<th></th>' : '<th>Resolved</th>'}</tr></thead>
        <tbody>
          ${rows
            .map(
              (l) => `<tr>
                <td class="text">${escapeHtml(l.zone_name)}</td>
                <td>${badge(l.severity, l.severity === 'severe' ? 'critical' : l.severity === 'moderate' ? 'warning' : 'info')}</td>
                <td>${num(l.flow_rate_lpm, 1)} L/min</td>
                <td>${num(l.expected_flow_lpm, 1)} L/min</td>
                <td>${fmtDate(l.detected_at)}</td>
                ${showAction ? `<td><button class="btn-sm" data-resolve="${l.id}">Mark resolved</button></td>` : `<td>${fmtDate(l.resolved_at)}</td>`}
              </tr>`
            )
            .join('')}
        </tbody>
      </table>`;
  },
};
