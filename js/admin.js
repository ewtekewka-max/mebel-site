// ============================================================
//  АДМИНКА — товары, фотографии, категории
// ============================================================
(function () {
  const D = window.ALIANS;
  const STYLES = D.STYLES, MATERIALS = D.MATERIALS;

  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const slugify = s => (s || '').toLowerCase()
    .replace(/[а-яё]/g, ch => ({ 'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'e','ж':'zh','з':'z','и':'i','й':'y','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f','х':'h','ц':'c','ч':'ch','ш':'sh','щ':'sch','ъ':'','ы':'y','ь':'','э':'e','ю':'yu','я':'ya' }[ch] || ''))
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

  let toastTimer;
  function toast(msg, isErr) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.toggle('is-err', !!isErr);
    t.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('is-on'), 3200);
  }

  // ---------- состояние ----------
  let cats = [], prods = [], projects = [];
  let editing = null;          // запись товара или null
  let photos = [];             // { id?, url, storage_path?, file?, pending? }
  let removed = [];            // удалённые фото { id, storage_path }

  // ============================================================
  //  Вход
  // ============================================================
  function showApp() {
    $('loginView').hidden = true;
    $('loginView').style.display = 'none';
    $('appView').classList.remove('hidden');
    $('userMail').textContent = API.email();
    load();
  }

  function showLogin() {
    $('loginView').hidden = false;
    $('loginView').style.display = '';
    $('appView').classList.add('hidden');
  }


  function loginError(err) {
    const m = (err.code || '') + ' ' + (err.message || '');
    if (/invalid_credentials|Invalid login credentials/i.test(m))
      return 'Неверная почта или пароль. Аккаунт создаётся в Supabase → Authentication → Users → Add user.';
    if (/email_not_confirmed|Email not confirmed/i.test(m))
      return 'Почта не подтверждена. В Supabase откройте пользователя и подтвердите его, либо создайте заново с галочкой Auto Confirm User.';
    if (/user_not_found|User not found/i.test(m))
      return 'Такого пользователя в базе нет. Создайте его в Supabase → Authentication → Users.';
    if (/rate|too many/i.test(m))
      return 'Слишком много попыток. Подождите минуту и попробуйте снова.';
    if (err.status === 400) return 'Сервер не принял данные входа: ' + (err.message || 'HTTP 400');
    return err.message || 'Не удалось войти';
  }

  $('loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = $('loginBtn');
    $('loginMsg').textContent = '';
    btn.disabled = true;
    btn.textContent = 'Входим…';
    try {
      await API.signIn($('email').value.trim(), $('password').value);
      showApp();
    } catch (err) {
      $('loginMsg').textContent = loginError(err);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Войти';
    }
  });

  $('logoutBtn').onclick = async () => {
    await API.signOut();
    showLogin();
  };

  // ---------- показать / скрыть пароль ----------
  (function passwordEye() {
    const eye = $('pwEye');
    const input = $('password');
    if (!eye || !input) return;

    // страховка: поле почты всегда остаётся почтой
    const mail = $('email');
    if (mail && mail.type !== 'email') mail.type = 'email';

    eye.addEventListener('click', () => {
      const show = input.type === 'password';

      input.type = show ? 'text' : 'password';
      eye.classList.toggle('is-on', show);
      eye.title = show ? 'Скрыть пароль' : 'Показать пароль';
      eye.setAttribute('aria-label', eye.title);

      input.focus();
    });
  })();

  if (API.isLogged()) showApp(); else showLogin();

  // ============================================================
  //  Загрузка данных
  // ============================================================
  async function load() {
    try {
      cats = await API.select('categories', 'select=id,slug,title,note,image_url,sort_order&order=sort_order.asc');
      prods = await API.select('products', 'select=*,product_images(id,url,storage_path,sort_order)&order=sort_order.asc,created_at.asc');

      try {
        projects = await API.select('projects', 'select=*&order=sort_order.asc,created_at.desc');
      } catch (e) {
        projects = [];
        console.warn('таблица projects недоступна:', e.message);
      }
    } catch (err) {
      if (err.status === 401) {
        await API.signOut();
        showLogin();
        $('loginMsg').textContent = 'Сессия истекла. Войдите снова.';
        return;
      }
      toast('Не удалось загрузить данные: ' + err.message, true);
      return;
    }
    renderFilters();
    renderStats();
    renderList();
    renderCats();
    renderProjects();

    if (!cats.length) {
      toast('Категорий нет — создайте первую во вкладке «Категории»', true);
    }
  }

  function renderFilters() {
    $('filterCat').innerHTML = '<option value="">Все категории</option>' +
      cats.map(c => `<option value="${c.slug}">${esc(c.title)}</option>`).join('');
  }

  function renderStats() {
    const active = prods.filter(p => p.is_active !== false).length;
    const noImg = prods.filter(p => !(p.product_images || []).length).length;
    $('stats').innerHTML = `
      <div>Товаров<b>${prods.length}</b></div>
      <div>Опубликовано<b>${active}</b></div>
      <div>Категорий<b>${cats.length}</b></div>
      <div>Без фото<b>${noImg}</b></div>`;
  }

  const catById = id => cats.find(c => c.id === id) || {};

  // ============================================================
  //  Список товаров
  // ============================================================
  function renderList() {
    const q = $('search').value.trim().toLowerCase();
    const fc = $('filterCat').value;
    const fa = $('filterActive').value;

    let list = prods.filter(p => {
      if (q && !(p.title || '').toLowerCase().includes(q)) return false;
      if (fc && catById(p.category_id).slug !== fc) return false;
      if (fa === '1' && p.is_active === false) return false;
      if (fa === '0' && p.is_active !== false) return false;
      return true;
    });

    if (!list.length) {
      $('list').innerHTML = '<div class="adm-empty">Пока нет товаров. Нажмите «Добавить товар» или заполните каталог демо-данными.</div>';
      return;
    }

    $('list').innerHTML = list.map(p => {
      const imgs = (p.product_images || []).slice().sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
      const img = imgs[0]?.url || 'img/placeholder.jpg';
      const cat = catById(p.category_id);
      return `
      <div class="adm-row">
        <img class="adm-row__img" src="${esc(img)}" alt="" onerror="this.src='img/placeholder.jpg'">
        <div>
          <div class="adm-row__title">${esc(p.title)}
            ${p.tag === 'new' ? '<span class="adm-pill adm-pill--new">Новинка</span>' : ''}
            ${p.tag === 'hit' ? '<span class="adm-pill adm-pill--hit">Хит</span>' : ''}
          </div>
          <div class="adm-row__sub">${esc(p.specs || p.material || '')} ${imgs.length ? '· ' + imgs.length + ' фото' : '· нет фото'}</div>
        </div>
        <div class="adm-row__cat">${esc(cat.title || '—')}</div>
        <div class="adm-row__price">${p.price ? Number(p.price).toLocaleString('ru-RU') + ' сом' : 'по запросу'}</div>
        <div><span class="adm-pill ${p.is_active === false ? '' : 'adm-pill--on'}">${p.is_active === false ? 'скрыт' : 'на сайте'}</span></div>
        <div class="adm-row__acts">
          <button class="adm-mini" data-edit="${p.id}">Изменить</button>
          <button class="adm-mini" data-toggle="${p.id}">${p.is_active === false ? 'Показать' : 'Скрыть'}</button>
          <button class="adm-mini adm-mini--danger" data-del="${p.id}">Удалить</button>
        </div>
      </div>`;
    }).join('');
  }

  $('search').oninput = renderList;
  $('filterCat').onchange = renderList;
  $('filterActive').onchange = renderList;

  $('list').addEventListener('click', async e => {
    const edit = e.target.closest('[data-edit]');
    const toggle = e.target.closest('[data-toggle]');
    const del = e.target.closest('[data-del]');

    if (edit) {
      openEditor(prods.find(p => String(p.id) === edit.dataset.edit));
    }

    if (toggle) {
      const p = prods.find(x => String(x.id) === toggle.dataset.toggle);
      try {
        await API.update('products', 'id=eq.' + p.id, { is_active: p.is_active === false });
        await load();
        toast('Статус изменён');
      } catch (err) { toast(err.message, true); }
    }

    if (del) {
      const p = prods.find(x => String(x.id) === del.dataset.del);
      if (!confirm(`Удалить «${p.title}» вместе с фотографиями?`)) return;
      try {
        for (const im of p.product_images || []) {
          await API.removeFile(im.storage_path);
        }
        await API.remove('product_images', 'product_id=eq.' + p.id);
        await API.remove('products', 'id=eq.' + p.id);
        await load();
        toast('Товар удалён');
      } catch (err) { toast(err.message, true); }
    }
  });

  // ============================================================
  //  Редактор товара
  // ============================================================
  const drawer = $('drawer');

  function openEditor(p) {
    if (!cats.length) {
      toast('Сначала создайте категорию — вкладка «Категории»', true);
      return;
    }
    editing = p || null;
    photos = [];
    removed = [];

    $('drawerTitle').textContent = p ? 'Редактирование' : 'Новый товар';
    $('pId').value = p?.id || '';
    $('pTitle').value = p?.title || '';
    $('pPrice').value = p?.price ?? '';
    $('pSpecs').value = p?.specs || '';
    $('pDims').value = p?.dimensions || '';
    $('pDesc').value = p?.description || '';
    $('pTag').value = p?.tag || '';
    $('pActive').checked = p ? p.is_active !== false : true;

    $('pCat').innerHTML = cats.map(c =>
      `<option value="${c.id}" ${p && p.category_id === c.id ? 'selected' : ''}>${esc(c.title)}</option>`).join('');
    $('pStyle').innerHTML = STYLES.map(s =>
      `<option value="${s.slug}" ${p && p.style === s.slug ? 'selected' : ''}>${esc(s.title)}</option>`).join('');

    const chosen = (p?.material || '').split(',').map(s => s.trim()).filter(Boolean);
    $('pMats').innerHTML = MATERIALS.map(m => `
      <label class="adm-chip ${chosen.includes(m.slug) ? 'is-on' : ''}">
        <input type="checkbox" value="${m.slug}" ${chosen.includes(m.slug) ? 'checked' : ''}>
        ${esc(m.title)}
      </label>`).join('');
    $('pMats').querySelectorAll('.adm-chip').forEach(chip => {
      const box = chip.querySelector('input');
      chip.addEventListener('click', ev => {
        if (ev.target !== box) { box.checked = !box.checked; }
        chip.classList.toggle('is-on', box.checked);
        ev.preventDefault();
      });
    });

    const imgs = (p?.product_images || []).slice().sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
    photos = imgs.map(i => ({ id: i.id, url: i.url, storage_path: i.storage_path }));
    renderPhotos();

    $('formMsg').textContent = '';
    $('photoMsg').textContent = '';
    drawer.classList.add('is-open');
  }

  function closeEditor() {
    drawer.classList.remove('is-open');
    editing = null;
  }

  $('addBtn').onclick = () => openEditor(null);
  $('drawerClose').onclick = closeEditor;
  $('cancelBtn').onclick = closeEditor;
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeEditor(); });

  function renderPhotos() {
    $('pPhotos').innerHTML = photos.map((ph, i) => `
      <div class="adm-photo ${ph.pending ? 'adm-photo--pending' : ''}">
        <img src="${ph.pending ? URL.createObjectURL(ph.file) : esc(ph.url)}" alt="">
        ${i === 0 && !ph.pending ? '<span class="adm-photo__main">главное</span>' : ''}
        <button type="button" class="adm-photo__del" data-delphoto="${i}" aria-label="Удалить">×</button>
      </div>`).join('');
  }

  $('pPhotos').addEventListener('click', e => {
    const b = e.target.closest('[data-delphoto]');
    if (!b) return;
    const i = +b.dataset.delphoto;
    const [ph] = photos.splice(i, 1);
    if (ph && ph.id) removed.push({ id: ph.id, storage_path: ph.storage_path });
    renderPhotos();
  });

  // ---------- выбор файлов ----------
  function addFiles(files) {
    const list = Array.from(files).filter(f => f.type.startsWith('image/'));
    if (!list.length) return;
    list.forEach(f => photos.push({ file: f, pending: true }));
    renderPhotos();
    $('photoMsg').textContent = `Добавлено фото: ${list.length}. Нажмите «Сохранить», чтобы загрузить.`;
  }

  $('fileInput').addEventListener('change', e => { addFiles(e.target.files); e.target.value = ''; });

  const drop = $('drop');
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('is-over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('is-over'); }));
  drop.addEventListener('drop', e => addFiles(e.dataTransfer.files));

  // ---------- сохранение ----------
  $('productForm').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = $('saveBtn');
    const msg = $('formMsg');
    msg.textContent = '';
    btn.disabled = true;
    btn.textContent = 'Сохраняем…';

    const material = Array.from($('pMats').querySelectorAll('input:checked')).map(i => i.value).join(',');
    const title = $('pTitle').value.trim();

    const payload = {
      title,
      slug: editing?.slug || slugify(title) || 'item-' + Date.now(),
      category_id: $('pCat').value || null,
      style: $('pStyle').value || null,
      tag: $('pTag').value || null,
      price: $('pPrice').value ? Number($('pPrice').value) : null,
      material: material || null,
      specs: $('pSpecs').value.trim() || null,
      dimensions: $('pDims').value.trim() || null,
      description: $('pDesc').value.trim() || null,
      is_active: $('pActive').checked,
    };

    try {
      let id = editing?.id;

      if (id) {
        await API.update('products', 'id=eq.' + id, payload);
      } else {
        payload.sort_order = (prods.reduce((m, p) => Math.max(m, p.sort_order || 0), 0) || 0) + 1;
        const [row] = await API.insert('products', [payload]);
        id = row.id;
      }

      // удалённые фото
      for (const r of removed) {
        await API.remove('product_images', 'id=eq.' + r.id);
        await API.removeFile(r.storage_path);
      }
      removed = [];

      // новые фото
      const pending = photos.filter(p => p.file);
      let n = 0;
      for (const ph of pending) {
        msg.textContent = `Загружаем фото ${++n} из ${pending.length}…`;
        const up = await API.upload(ph.file);
        const order = photos.indexOf(ph);
        await API.insert('product_images', [{
          product_id: id, url: up.url, storage_path: up.path,
          alt: title, sort_order: order,
        }]);
      }

      // порядок существующих
      const fresh = await API.select('product_images', 'select=id,url,sort_order&product_id=eq.' + id);
      for (const row of fresh) {
        const idx = photos.findIndex(p => p.url === row.url);
        if (idx >= 0 && row.sort_order !== idx) {
          await API.update('product_images', 'id=eq.' + row.id, { sort_order: idx });
        }
      }

      await load();
      closeEditor();
      toast(editing ? 'Изменения сохранены' : 'Товар добавлен');
    } catch (err) {
      msg.textContent = err.message;
      if (/column|does not exist/i.test(err.message)) {
        msg.textContent = 'В базе не хватает полей. Выполните SQL из файла supabase.sql в Supabase → SQL Editor.';
      }
    } finally {
      btn.disabled = false;
      btn.textContent = 'Сохранить';
    }
  });

  // ============================================================
  //  Категории
  // ============================================================
  function renderCats() {
    if (!cats.length) {
      $('catList').innerHTML = '<div class="adm-empty">Категорий нет. Добавьте первую.</div>';
      return;
    }
    const counts = {};
    prods.forEach(p => counts[p.category_id] = (counts[p.category_id] || 0) + 1);

    $('catList').innerHTML = cats.map(c => `
      <div class="adm-row" style="grid-template-columns:64px 1fr 120px 120px 150px">
        <img class="adm-row__img" src="${esc(c.image_url || 'img/placeholder.jpg')}" alt="" onerror="this.src='img/placeholder.jpg'">
        <div>
          <div class="adm-row__title">${esc(c.title)}</div>
          <div class="adm-row__sub">/${esc(c.slug)} · ${esc(c.note || 'без описания')}</div>
        </div>
        <div class="adm-row__cat">${counts[c.id] || 0} товаров</div>
        <div></div>
        <div class="adm-row__acts">
          <button class="adm-mini" data-catphoto="${c.id}">Фото</button>
          <button class="adm-mini adm-mini--danger" data-catdel="${c.id}">Удалить</button>
        </div>
      </div>`).join('');
  }

  $('addCatBtn').onclick = async () => {
    const title = $('cTitle').value.trim();
    let slug = $('cSlug').value.trim() || slugify(title);
    if (!title) return toast('Введите название категории', true);
    if (!slug) return toast('Не удалось собрать slug — впишите латиницей', true);

    try {
      const max = cats.reduce((m, c) => Math.max(m, c.sort_order || 0), 0);
      await API.insert('categories', [{
        title, slug, note: $('cNote').value.trim() || null, sort_order: max + 1,
      }]);
      $('cTitle').value = $('cSlug').value = $('cNote').value = '';
      await load();
      toast('Категория добавлена');
    } catch (err) {
      toast(/duplicate/i.test(err.message) ? 'Такой slug уже есть' : err.message, true);
    }
  };

  let catPhotoTarget = null;
  const catFile = document.createElement('input');
  catFile.type = 'file';
  catFile.accept = 'image/*';
  catFile.style.display = 'none';
  document.body.appendChild(catFile);

  $('catList').addEventListener('click', async e => {
    const ph = e.target.closest('[data-catphoto]');
    const del = e.target.closest('[data-catdel]');

    if (ph) {
      catPhotoTarget = ph.dataset.catphoto;
      catFile.click();
    }

    if (del) {
      const c = cats.find(x => x.id === del.dataset.catdel);
      const used = prods.filter(p => p.category_id === c.id).length;
      if (used) return toast(`В категории ${used} товаров — сначала перенесите их`, true);
      if (!confirm(`Удалить категорию «${c.title}»?`)) return;
      try {
        await API.remove('categories', 'id=eq.' + c.id);
        await load();
        toast('Категория удалена');
      } catch (err) { toast(err.message, true); }
    }
  });

  catFile.addEventListener('change', async () => {
    const f = catFile.files[0];
    catFile.value = '';
    if (!f || !catPhotoTarget) return;
    try {
      toast('Загружаем фото…');
      const up = await API.upload(f);
      await API.update('categories', 'id=eq.' + catPhotoTarget, { image_url: up.url });
      await load();
      toast('Обложка категории обновлена');
    } catch (err) { toast(err.message, true); }
  });

  // ============================================================
  //  Вкладки
  // ============================================================
  $('tabs').addEventListener('click', e => {
    const b = e.target.closest('button[data-tab]');
    if (!b) return;
    $('tabs').querySelectorAll('button').forEach(x => x.classList.toggle('is-active', x === b));
    ['products', 'categories', 'projects'].forEach(tab => {
      const sec = $('tab' + tab.charAt(0).toUpperCase() + tab.slice(1));
      if (sec) sec.classList.toggle('hidden', b.dataset.tab !== tab);
    });
  });


  // ============================================================
  //  «Наши работы»
  // ============================================================
  let pjEditing = null;   // запись из базы или null
  let pjFileNew = null;   // выбранный файл
  let pjRemoveOld = false;

  function renderProjects() {
    const q = ($('pjSearch')?.value || '').trim().toLowerCase();
    const list = projects.filter(p => !q || (p.title || '').toLowerCase().includes(q));

    if (!list.length) {
      $('pjList').innerHTML = '<div class="adm-empty">Работ пока нет. Нажмите «Добавить работу» — загрузите фото с объекта и подпись.</div>';
      return;
    }

    $('pjList').innerHTML = list.map(p => `
      <div class="adm-row">
        <img class="adm-row__img" src="${esc(p.image_url || 'img/placeholder.jpg')}" alt="" onerror="this.src='img/placeholder.jpg'">
        <div>
          <div class="adm-row__title">${esc(p.title)}</div>
          <div class="adm-row__sub">${esc(p.description || 'без описания')}</div>
        </div>
        <div class="adm-row__cat">${esc(p.category || '—')}</div>
        <div class="adm-row__price">${p.created_at ? new Date(p.created_at).toLocaleDateString('ru-RU') : ''}</div>
        <div><span class="adm-pill ${p.is_active === false ? '' : 'adm-pill--on'}">${p.is_active === false ? 'скрыта' : 'на сайте'}</span></div>
        <div class="adm-row__acts">
          <button class="adm-mini" data-pjedit="${p.id}">Изменить</button>
          <button class="adm-mini" data-pjtoggle="${p.id}">${p.is_active === false ? 'Показать' : 'Скрыть'}</button>
          <button class="adm-mini adm-mini--danger" data-pjdel="${p.id}">Удалить</button>
        </div>
      </div>`).join('');
  }

  if ($('pjSearch')) $('pjSearch').oninput = renderProjects;

  function openProject(p) {
    pjEditing = p || null;
    pjFileNew = null;
    pjRemoveOld = false;

    $('pjDrawerTitle').textContent = p ? 'Редактирование работы' : 'Новая работа';
    $('pjId').value = p?.id || '';
    $('pjTitle').value = p?.title || '';
    $('pjCat').value = p?.category || '';
    $('pjDesc').value = p?.description || '';
    $('pjActive').checked = p ? p.is_active !== false : true;
    $('pjFormMsg').textContent = '';
    $('pjMsg').textContent = '';
    renderPjPhoto();
    $('pjDrawer').classList.add('is-open');
  }

  function renderPjPhoto() {
    const wrap = $('pjPhoto');
    if (pjFileNew) {
      wrap.innerHTML = `<div class="adm-photo"><img src="${URL.createObjectURL(pjFileNew)}" alt="">
        <button type="button" class="adm-photo__del" id="pjClear">×</button></div>`;
      $('pjClear').onclick = () => { pjFileNew = null; renderPjPhoto(); };
    } else if (pjEditing?.image_url && !pjRemoveOld) {
      wrap.innerHTML = `<div class="adm-photo"><img src="${esc(pjEditing.image_url)}" alt="">
        <span class="adm-photo__main">на сайте</span>
        <button type="button" class="adm-photo__del" id="pjClear">×</button></div>`;
      $('pjClear').onclick = () => { pjRemoveOld = true; renderPjPhoto(); };
    } else {
      wrap.innerHTML = '<div class="adm-row__sub" style="padding:6px 0">Фото пока не выбрано</div>';
    }
  }

  $('addProjectBtn').onclick = () => openProject(null);
  $('pjDrawerClose').onclick = () => $('pjDrawer').classList.remove('is-open');
  $('pjCancel').onclick = () => $('pjDrawer').classList.remove('is-open');
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') $('pjDrawer').classList.remove('is-open');
  });

  $('pjFile').addEventListener('change', e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f || !f.type.startsWith('image/')) return;
    pjFileNew = f;
    renderPjPhoto();
  });

  const pjDrop = $('pjDrop');
  ['dragenter', 'dragover'].forEach(ev => pjDrop.addEventListener(ev, e => { e.preventDefault(); pjDrop.classList.add('is-over'); }));
  ['dragleave', 'drop'].forEach(ev => pjDrop.addEventListener(ev, e => { e.preventDefault(); pjDrop.classList.remove('is-over'); }));
  pjDrop.addEventListener('drop', e => {
    const f = e.dataTransfer.files[0];
    if (f && f.type.startsWith('image/')) { pjFileNew = f; renderPjPhoto(); }
  });

  $('projectForm').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = $('pjSave');
    const msg = $('pjFormMsg');
    msg.textContent = '';
    btn.disabled = true;
    btn.textContent = 'Сохраняем…';

    try {
      const payload = {
        title: $('pjTitle').value.trim(),
        category: $('pjCat').value.trim() || null,
        description: $('pjDesc').value.trim() || null,
        is_active: $('pjActive').checked,
      };

      let id = pjEditing?.id;
      let oldPath = pjEditing?.storage_path || null;

      if (id) {
        await API.update('projects', 'id=eq.' + id, payload);
      } else {
        payload.sort_order = projects.reduce((m, p) => Math.max(m, p.sort_order || 0), 0) + 1;
        const [row] = await API.insert('projects', [payload]);
        id = row.id;
      }

      if (pjFileNew) {
        msg.textContent = 'Загружаем фото…';
        const up = await API.upload(pjFileNew);
        await API.update('projects', 'id=eq.' + id, { image_url: up.url, storage_path: up.path });
        if (oldPath) await API.removeFile(oldPath);
      } else if (pjRemoveOld && id) {
        await API.update('projects', 'id=eq.' + id, { image_url: null, storage_path: null });
        if (oldPath) await API.removeFile(oldPath);
      }

      await load();
      $('pjDrawer').classList.remove('is-open');
      toast(pjEditing ? 'Работа обновлена' : 'Работа добавлена');
    } catch (err) {
      msg.textContent = /relation|does not exist|schema cache/i.test(err.message)
        ? 'Таблица projects не создана. Выполните supabase-projects.sql в Supabase → SQL Editor.'
        : err.message;
    } finally {
      btn.disabled = false;
      btn.textContent = 'Сохранить';
    }
  });

  $('pjList').addEventListener('click', async e => {
    const ed = e.target.closest('[data-pjedit]');
    const tg = e.target.closest('[data-pjtoggle]');
    const dl = e.target.closest('[data-pjdel]');

    if (ed) openProject(projects.find(p => String(p.id) === ed.dataset.pjedit));

    if (tg) {
      const p = projects.find(x => String(x.id) === tg.dataset.pjtoggle);
      try {
        await API.update('projects', 'id=eq.' + p.id, { is_active: p.is_active === false });
        await load();
        toast('Статус изменён');
      } catch (err) { toast(err.message, true); }
    }

    if (dl) {
      const p = projects.find(x => String(x.id) === dl.dataset.pjdel);
      if (!confirm(`Удалить работу «${p.title}»?`)) return;
      try {
        await API.removeFile(p.storage_path);
        await API.remove('projects', 'id=eq.' + p.id);
        await load();
        toast('Работа удалена');
      } catch (err) { toast(err.message, true); }
    }
  });

  // ============================================================
  //  Заполнение демо-каталогом
  // ============================================================
  $('seedBtn').onclick = async () => {
    if (prods.length && !confirm('В каталоге уже есть товары. Обновить демонстрационные и добавить недостающие?')) return;

    const btn = $('seedBtn');
    btn.disabled = true;
    btn.textContent = 'Заполняем…';

    try {
      /* ---- 1. категории ---- */
      // все категории, которые встречаются в демо-каталоге, включая «Гардеробные»
      const needed = new Map();
      D.CATS.forEach(c => needed.set(c.slug, c.title));
      needed.set('garderobnye', 'Гардеробные');

      let order = 0;
      for (const [slug, title] of needed) {
        order++;
        const exist = cats.find(x => x.slug === slug);
        try {
          if (exist) {
            await API.update('categories', 'id=eq.' + exist.id, { title, sort_order: order });
          } else {
            await API.insert('categories', [{ slug, title, sort_order: order }]);
          }
        } catch (e) { /* категория уже есть — идём дальше */ }
      }

      cats = await API.select('categories', 'select=id,slug,title,note,image_url,sort_order&order=sort_order.asc');

      /* ---- 2. товары ---- */
      let added = 0, updated = 0, failed = 0;
      let ord = 0;

      for (const m of D.MODELS) {
        ord++;
        const cat = cats.find(c => c.slug === m.cat);
        const slug = 'demo-' + m.id;

        const payload = {
          title: m.name,
          slug,
          category_id: cat?.id || null,
          style: m.style || null,
          tag: m.tag || null,
          price: m.price ?? null,
          material: (m.mat || []).join(',') || null,
          specs: m.specs || null,
          dimensions: m.dims || null,
          description: m.desc || null,
          is_active: true,
          sort_order: ord,
        };

        try {
          const exist = prods.find(p => p.slug === slug);

          if (exist) {
            // уже есть — обновляем поля, товар не дублируется
            await API.update('products', 'id=eq.' + exist.id, payload);
            updated++;

            if (m.img && !(exist.product_images || []).length) {
              await API.insert('product_images', [{
                product_id: exist.id, url: m.img, alt: m.name, sort_order: 0,
              }]);
            }
          } else {
            const [row] = await API.insert('products', [payload]);
            added++;
            if (m.img) {
              await API.insert('product_images', [{
                product_id: row.id, url: m.img, alt: m.name, sort_order: 0,
              }]);
            }
          }
        } catch (e) {
          failed++;
          console.warn('демо-товар', m.name, e.message);
        }
      }

      await load();
      toast(`Готово: добавлено ${added}, обновлено ${updated}${failed ? ', ошибок ' + failed : ''}`);
    } catch (err) {
      toast(err.message, true);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Заполнить демо-каталогом';
    }
  };
})();
