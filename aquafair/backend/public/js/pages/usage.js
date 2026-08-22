window.AquaPages = window.AquaPages || {};

AquaPages.usage = {
  async render() {
    const el = document.getElementById('page-content');
    try {
      const [summary, log, zones] = await Promise.all([
        AquaAPI.get('/usage/summary'),
        AquaAPI.get('/usage?limit=50'),
        AquaAPI.get('/zones'),
      ]);

      el.innerHTML = `
        <div class="grid grid-2">
          <div class="card">
            <h3>Today's usage vs fair allocation</h3>
            <p class="sub">Percent of each zone's daily allocation used so far</p>
            <div class="zone-flow-list">
              ${summary
                .map((z) => {
                  const pct = z.pct_of_allocation ?? 0;
                  const color = pct > 120 ? '#E4572E' : pct > 90 ? '#E8A33D' : '#1B98A6';
                  return `
                  <div class="zone-flow-row">
                    <span class="name">${escapeHtml(z.zone_name)}</span>
                    <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, pct)}%; background:${color}"></div></div>
                    <span class="pct">${pct}%</span>
                  </div>`;
                })
                .join('')}
            </div>
          </div>

          <div class="card">
            <h3>Log a manual reading</h3>
            <p class="sub">For meters without direct API access</p>
            <form id="usage-form" style="display:flex; flex-direction:column; gap:10px;">
              <select id="usage-zone" required>
                <option value="">Select zone</option>
                ${zones.map((z) => `<option value="${z.id}">${escapeHtml(z.name)}</option>`).join('')}
              </select>
              <input id="usage-liters" type="number" min="0" step="0.1" placeholder="Liters" required />
              <button type="submit" class="btn-primary">Add reading</button>
              <p id="usage-msg" class="auth-hint"></p>
            </form>
          </div>
        </div>

        <h2 class="section-title">Recent usage log</h2>
        <div class="card"><div id="usage-log-table"></div></div>
      `;

      this.renderLog(log, zones);

      document.getElementById('usage-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const zone_id = document.getElementById('usage-zone').value;
        const liters = Number(document.getElementById('usage-liters').value);
        const msg = document.getElementById('usage-msg');
        try {
          await AquaAPI.post('/usage', { zone_id, liters });
          msg.textContent = 'Reading added.';
          document.getElementById('usage-liters').value = '';
          this.render();
        } catch (err) {
          msg.textContent = err.message;
        }
      });
    } catch (err) {
      el.innerHTML = `<div class="empty-state">Couldn't load usage data: ${escapeHtml(err.message)}</div>`;
    }
  },

  renderLog(log, zones) {
    const zoneName = (id) => zones.find((z) => z.id === id)?.name || `Zone ${id}`;
    const container = document.getElementById('usage-log-table');
    container.innerHTML =
      log.length === 0
        ? `<div class="empty-state">No usage recorded yet. Run the simulator, log a reading, or connect a meter.</div>`
        : `<table>
            <thead><tr><th class="text">Zone</th><th>Liters</th><th>When</th></tr></thead>
            <tbody>
              ${log
                .map(
                  (r) => `<tr>
                    <td class="text">${escapeHtml(zoneName(r.zone_id))}</td>
                    <td>${num(r.liters, 1)}</td>
                    <td>${fmtDate(r.recorded_at)}</td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>`;
  },
};
