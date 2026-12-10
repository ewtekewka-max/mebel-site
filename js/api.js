// ============================================================
//  API — клиент Supabase (REST + Storage + Auth)
//  С автообновлением токена: сессия живёт, пока открыта админка.
// ============================================================
(function () {
  const URL = 'https://cgrjsjpttpnaoscuthet.supabase.co';
  const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNncmpzanB0dHBuYW9zY3V0aGV0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY4MzcxMjcsImV4cCI6MjExMjQxMzEyN30.4FpMp6mtClhv9sZ7TcGQI5sdQhDXcyoTzB7WyH6LfMk';
  const BUCKET = 'photos';
  const LS = 'alians_admin_session';

  // ---------- сессия ----------
  function session() {
    try { return JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { return null; }
  }
  function saveSession(s) {
    if (s) localStorage.setItem(LS, JSON.stringify(s));
    else localStorage.removeItem(LS);
  }
  const token = () => session()?.access_token || KEY;
  const isExpired = () => {
    const s = session();
    if (!s) return true;
    const exp = Number(s.expires_at || 0);           // epoch, секунды
    if (!exp) return false;
    return Date.now() / 1000 > exp - 60;             // минута запаса
  };

  // ---------- обновление токена ----------
  let refreshing = null;

  function refreshSession() {
    const s = session();
    if (!s?.refresh_token) return Promise.reject(new Error('Нет refresh_token'));

    if (!refreshing) {
      refreshing = fetch(URL + '/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        headers: { apikey: KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: s.refresh_token }),
      })
        .then(async r => {
          if (!r.ok) throw new Error('Сессия истекла');
          const d = await r.json();
          saveSession(d);
          return d;
        })
        .finally(() => { refreshing = null; });
    }
    return refreshing;
  }

  // ---------- единая точка запросов ----------
  async function req(path, opts = {}, retry = true) {
    if (session() && isExpired()) {
      try { await refreshSession(); } catch (e) { saveSession(null); }
    }

    const headers = {
      ...(opts.headers || {}),
      apikey: KEY,
      Authorization: 'Bearer ' + token(),
    };

    const res = await fetch(URL + path, { ...opts, headers });

    // токен мог умереть раньше времени — обновляем и повторяем один раз
    if (res.status === 401 && retry && session()?.refresh_token) {
      try {
        await refreshSession();
        return req(path, opts, false);
      } catch (e) {
        saveSession(null);
      }
    }
    return res;
  }

  async function parse(r) {
    let d = null;
    try { d = await r.json(); } catch (e) { /* пустой ответ */ }

    if (!r.ok) {
      // Supabase кладёт текст в разные поля: msg, message, error_description, error
      let raw = d?.msg || d?.message || d?.error_description || d?.error || '';
      if (raw && typeof raw === 'object') raw = raw.message || JSON.stringify(raw);

      const err = new Error(raw || ('HTTP ' + r.status));
      err.status = r.status;
      err.code = d?.error_code || d?.code || '';
      throw err;
    }
    return d;
  }

  const hdr = (json) => {
    const h = {};
    if (json) h['Content-Type'] = 'application/json';
    return h;
  };

  const API = {
    URL, KEY, BUCKET,

    session,
    isLogged: () => !!session()?.access_token,
    email: () => session()?.user?.email || '',
    isExpired,

    async signIn(email, password) {
      const r = await fetch(URL + '/auth/v1/token?grant_type=password', {
        method: 'POST',
        headers: { apikey: KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const d = await parse(r);
      saveSession(d);
      return d;
    },

    async signOut() {
      try {
        await req('/auth/v1/logout', { method: 'POST' });
      } catch (e) { /* не критично */ }
      saveSession(null);
    },

    // ---------- таблицы ----------
    async select(table, query = '') {
      return parse(await req(`/rest/v1/${table}?${query}`));
    },

    async insert(table, rows) {
      return parse(await req(`/rest/v1/${table}`, {
        method: 'POST',
        headers: { ...hdr(true), Prefer: 'return=representation' },
        body: JSON.stringify(rows),
      }));
    },

    async update(table, query, patch) {
      return parse(await req(`/rest/v1/${table}?${query}`, {
        method: 'PATCH',
        headers: { ...hdr(true), Prefer: 'return=representation' },
        body: JSON.stringify(patch),
      }));
    },

    async remove(table, query) {
      return parse(await req(`/rest/v1/${table}?${query}`, {
        method: 'DELETE',
        headers: { ...hdr(true), Prefer: 'return=minimal' },
      }));
    },

    // ---------- файлы ----------
    async upload(file) {
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
      const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

      const r = await req(`/storage/v1/object/${BUCKET}/${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': file.type || 'image/jpeg',
          'x-upsert': 'true',
          'cache-control': '3600',
        },
        body: file,
      });
      await parse(r);
      return { path, url: `${URL}/storage/v1/object/public/${BUCKET}/${path}` };
    },

    async removeFile(path) {
      if (!path || /^img\//.test(path)) return; // локальные картинки не трогаем
      try {
        await req(`/storage/v1/object/${BUCKET}/${path}`, { method: 'DELETE' });
      } catch (e) { /* файла уже нет — не страшно */ }
    },

    publicUrl(path) { return `${URL}/storage/v1/object/public/${BUCKET}/${path}`; },
  };

  window.API = API;
})();
