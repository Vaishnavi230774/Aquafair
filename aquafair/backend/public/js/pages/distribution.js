window.AquaPages = window.AquaPages || {};

AquaPages.distribution = {
  async render() {
    const el = document.getElementById('page-content');
    try {
      const rows = await AquaAPI.get('/distribution');
      const user = AquaAPI.getUser();
      const isAdmin = user?.role === 'admin';

      el.innerHTML = `
        <div class="card">
          <h3>Fair-share distribution by zone</h3>
          <p class="sub">Comparing each zone's daily allocation against actual usage today</p>
          <table>
            <thead>
              <tr><th class="text">Zone</th><th class="text">Type</th><th>Allocated / day</th><th>Used today</th><th>% of allocation</th><th>Status</th>${isAdmin ? '<th></th>' : ''}</tr>
            </thead>
            <tbody>
              ${rows
                .map(
                  (r) => `<tr data-zone="${r.zone_id}">
                    <td class="text">${escapeHtml(r.zone_name)}</td>
                    <td class="text">${escapeHtml(r.type)}</td>
                    <td class="alloc-cell">${num(r.allocated_liters_per_day, 0)} L</td>
                    <td>${num(r.used_today, 0)} L</td>
                    <td>${r.pct_of_allocation ?? '—'}%</td>
                    <td>${badge(r.status, r.status)}</td>
                    ${isAdmin ? `<td><button class="btn-sm" data-edit="${r.zone_id}">Edit</button></td>` : ''}
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>

        <p class="sub" style="margin-top:14px;">
          <strong>fair</strong> = within 60–120% of allocation · <strong>over-supplied</strong> &gt; 120% ·
          <strong>under-supplied</strong> &lt; 60%
        </p>
      `;

      if (isAdmin) {
        document.querySelector('.card table').addEventListener('click', async (e) => {
          const btn = e.target.closest('[data-edit]');
          if (!btn) return;
          const zoneId = btn.dataset.edit;
          const current = rows.find((r) => r.zone_id == zoneId).allocated_liters_per_day;
          const next = prompt('New daily allocation (liters):', current);
          if (next == null || next === '') return;
          await AquaAPI.patch(`/distribution/allocations/${zoneId}`, { allocated_liters_per_day: Number(next) });
          this.render();
        });
      }
    } catch (err) {
      el.innerHTML = `<div class="empty-state">Couldn't load distribution data: ${escapeHtml(err.message)}</div>`;
    }
  },
};
