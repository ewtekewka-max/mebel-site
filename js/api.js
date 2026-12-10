// ============================================================
//  API — тонкий клиент Supabase (REST + Storage + Auth)
//  Без внешних библиотек: работает и на сайте, и в админке.
// ============================================================
(function () {
  const URL = 'https://cgrjsjpttpnaoscuthet.supabase.co';
  const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNncmpzanB0dHBuYW9zY3V0aGV0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY4MzcxMjcsImV4cCI6MjExMjQxMzEyN30.4FpMp6mtClhv9sZ7TcGQI5sdQhDXcyoTzB7WyH6LfMk';
  const BUCKET = 'photos';
  const LS = 'alians_admin_session';

  const session = () => {
    try { return JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { return null; }
  };
  const saveSession = s => s
    ? localStorage.setItem(LS, JSON.stringify(s))
    : localStorage.removeItem(LS);

  const token = () => session()?.access_token || KEY;

  const hdr = (json) => {
    const h = { apikey: KEY, Authorization: 'Bearer ' + token() };
    if (json) h['Content-Type'] = 'application/json';
    return h;
  };

  async function parse(r) {
    let d = null;
    try { d = await r.json(); } catch (e) { /* пустой ответ */ }
    if (!r.ok) {
      const msg = d?.message || d?.error_description || d?.error || ('HTTP ' + r.status);
      throw new Error(msg);
    }
    return d;
  }

  const API = {
    URL, KEY, BUCKET,

    session,
    isLogged: () => !!session()?.access_token,
    email: () => session()?.user?.email || '',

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
        await fetch(URL + '/auth/v1/logout', { method: 'POST', headers: hdr() });
      } catch (e) { /* не критично */ }
      saveSession(null);
    },

    // ---------- таблицы ----------
    async select(table, query = '') {
      return parse(await fetch(`${URL}/rest/v1/${table}?${query}`, { headers: hdr() }));
    },

    async insert(table, rows, opts = '') {
      return parse(await fetch(`${URL}/rest/v1/${table}${opts}`, {
        method: 'POST',
        headers: { ...hdr(true), Prefer: 'return=representation' + (opts ? ',resolution=merge-duplicates' : '') },
        body: JSON.stringify(rows),
      }));
    },

    async update(table, query, patch) {
      return parse(await fetch(`${URL}/rest/v1/${table}?${query}`, {
        method: 'PATCH',
        headers: { ...hdr(true), Prefer: 'return=representation' },
        body: JSON.stringify(patch),
      }));
    },

    async remove(table, query) {
      return parse(await fetch(`${URL}/rest/v1/${table}?${query}`, {
        method: 'DELETE',
        headers: { ...hdr(true), Prefer: 'return=minimal' },
      }));
    },

    // ---------- файлы ----------
    async upload(file) {
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
      const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const r = await fetch(`${URL}/storage/v1/object/${BUCKET}/${path}`, {
        method: 'POST',
        headers: {
          apikey: KEY,
          Authorization: 'Bearer ' + token(),
          'Content-Type': file.type || 'image/jpeg',
          'x-upsert': 'true',
          'cache-control': '3600',
        },
        body: file,
      });
      await parse(r);
      return { path, url: `${URL}/storage/v1/object/public/${BUCKET}/${path}` };
    },

    async uploadMany(files, onProgress) {
      const out = [];
      let i = 0;
      for (const f of files) {
        out.push(await this.upload(f));
        i++;
        if (onProgress) onProgress(i, files.length);
      }
      return out;
    },

    async removeFile(path) {
      if (!path || /^img\//.test(path)) return; // локальные картинки не трогаем
      try {
        await fetch(`${URL}/storage/v1/object/${BUCKET}/${path}`, { method: 'DELETE', headers: hdr() });
      } catch (e) { /* уже нет файла — не страшно */ }
    },

    publicUrl(path) { return `${URL}/storage/v1/object/public/${BUCKET}/${path}`; },
  };

  window.API = API;
})();
