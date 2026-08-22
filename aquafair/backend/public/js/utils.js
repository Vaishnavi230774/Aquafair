function badge(text, cls) {
  return `<span class="badge ${cls}">${text}</span>`;
}

function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z');
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function num(v, digits = 1) {
  if (v == null || Number.isNaN(v)) return '—';
  return Number(v).toFixed(digits);
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}

function statCard(label, value, meta, tone) {
  return `
    <div class="card stat-card">
      <div class="stat-label">${label}</div>
      <div class="stat-value ${tone || ''}">${value}</div>
      <div class="stat-meta">${meta || ''}</div>
    </div>`;
}

function fairnessRing(score) {
  const r = 40, c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, score));
  const offset = c - (pct / 100) * c;
  return `
    <div class="fairness-ring">
      <svg width="96" height="96" viewBox="0 0 96 96">
        <circle class="ring-bg" cx="48" cy="48" r="${r}" stroke-width="9" fill="none"/>
        <circle class="ring-fg" cx="48" cy="48" r="${r}" stroke-width="9" fill="none"
          stroke-dasharray="${c}" stroke-dashoffset="${offset}"/>
      </svg>
      <div class="ring-value">${pct}</div>
    </div>`;
}
