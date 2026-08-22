const PAGE_TITLES = {
  dashboard: 'Dashboard',
  quality: 'Water Quality',
  usage: 'Water Usage',
  leaks: 'Leak Detection',
  alerts: 'Alerts',
  distribution: 'Distribution',
  analytics: 'Analytics',
};

const PAGE_RENDERERS = {
  dashboard: () => AquaPages.dashboard.render(),
  quality: () => AquaPages.quality.render(),
  usage: () => AquaPages.usage.render(),
  leaks: () => AquaPages.leaks.render(),
  alerts: () => AquaPages.alerts.render(),
  distribution: () => AquaPages.distribution.render(),
  analytics: () => AquaPages.analytics.render(),
};

let currentPage = 'dashboard';
let pollTimer = null;

function showApp() {
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('app').classList.remove('hidden');
  const user = AquaAPI.getUser();
  document.getElementById('user-name').textContent = user?.name || 'User';
  document.getElementById('user-role').textContent = user?.role || '—';
  navigateTo('dashboard');
  startPolling();
}

function showAuth() {
  document.getElementById('auth-screen').classList.remove('hidden');
  document.getElementById('app').classList.add('hidden');
  if (pollTimer) clearInterval(pollTimer);
}

function navigateTo(page) {
  currentPage = page;
  document.querySelectorAll('.nav-item').forEach((el) => {
    el.classList.toggle('active', el.dataset.page === page);
  });
  document.getElementById('page-title').textContent = PAGE_TITLES[page];
  PAGE_RENDERERS[page]();
}

function startPolling() {
  if (pollTimer) clearInterval(pollTimer);
  // Light auto-refresh so the "Live" indicator means something without a full websocket layer
  pollTimer = setInterval(() => {
    if (PAGE_RENDERERS[currentPage]) PAGE_RENDERERS[currentPage]();
  }, 15000);
}

function setAuthError(msg) {
  const el = document.getElementById('auth-error');
  if (!msg) {
    el.classList.add('hidden');
    el.textContent = '';
  } else {
    el.textContent = msg;
    el.classList.remove('hidden');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  // Auth tab switching
  document.querySelectorAll('.auth-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.auth-tab').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById('login-form').classList.toggle('hidden', tab.dataset.tab !== 'login');
      document.getElementById('register-form').classList.toggle('hidden', tab.dataset.tab !== 'register');
      setAuthError(null);
    });
  });

  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    setAuthError(null);
    try {
      const email = document.getElementById('login-email').value;
      const password = document.getElementById('login-password').value;
      const data = await AquaAPI.post('/auth/login', { email, password });
      AquaAPI.setToken(data.token);
      AquaAPI.setUser(data.user);
      showApp();
    } catch (err) {
      setAuthError(err.message);
    }
  });

  document.getElementById('register-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    setAuthError(null);
    try {
      const name = document.getElementById('reg-name').value;
      const email = document.getElementById('reg-email').value;
      const password = document.getElementById('reg-password').value;
      const data = await AquaAPI.post('/auth/register', { name, email, password });
      AquaAPI.setToken(data.token);
      AquaAPI.setUser(data.user);
      showApp();
    } catch (err) {
      setAuthError(err.message);
    }
  });

  document.getElementById('nav').addEventListener('click', (e) => {
    const btn = e.target.closest('.nav-item');
    if (btn) navigateTo(btn.dataset.page);
  });

  document.getElementById('logout-btn').addEventListener('click', () => {
    AquaAPI.logout();
    showAuth();
  });

  if (AquaAPI.isAuthed() && AquaAPI.getUser()) {
    showApp();
  } else {
    showAuth();
  }
});
