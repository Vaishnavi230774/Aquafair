const AquaAPI = (() => {
  function token() {
    return localStorage.getItem('aquafair_token');
  }

  async function request(path, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    const t = token();
    if (t) headers['Authorization'] = `Bearer ${t}`;

    const res = await fetch(`/api${path}`, { ...options, headers });
    if (res.status === 401) {
      localStorage.removeItem('aquafair_token');
      localStorage.removeItem('aquafair_user');
      window.location.reload();
      throw new Error('Session expired');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  return {
    get: (path) => request(path),
    post: (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) }),
    patch: (path, body) => request(path, { method: 'PATCH', body: JSON.stringify(body) }),
    setToken: (t) => localStorage.setItem('aquafair_token', t),
    setUser: (u) => localStorage.setItem('aquafair_user', JSON.stringify(u)),
    getUser: () => JSON.parse(localStorage.getItem('aquafair_user') || 'null'),
    isAuthed: () => !!token(),
    logout: () => {
      localStorage.removeItem('aquafair_token');
      localStorage.removeItem('aquafair_user');
    },
  };
})();
