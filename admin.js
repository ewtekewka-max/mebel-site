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
  let cats = [], prods = [];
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

  if (API.isLogged()) showApp(); else showLogin();

  // ============================================================
  //  Загрузка данных
  // ============================================================
  async function load() {
    try {
      cats = await API.select('categories', 'select=id,slug,title,note,image_url,sort_order&order=sort_order.asc');
      prods = await API.select('products', 'select=*,product_images(id,url,storage_path,sort_order)&order=sort_order.asc,created_at.asc');
    } catch (err) {
      toast('Не удалось загрузить данные: ' + err.message, true);
      return;
    }
    renderFilters();
    renderStats();
    renderList();
    renderCats();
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
    $('tabProducts').classList.toggle('hidden', b.dataset.tab !== 'products');
    $('tabCategories').classList.toggle('hidden', b.dataset.tab !== 'categories');
  });

  // ============================================================
  //  Заполнение демо-каталогом
  // ============================================================
  $('seedBtn').onclick = async () => {
    if (prods.length && !confirm('В каталоге уже есть товары. Добавить демонстрационные сверх них?')) return;

    $('seedBtn').disabled = true;
    $('seedBtn').textContent = 'Заполняем…';

    try {
      // 1. категории
      let i = 0;
      for (const c of D.CATS) {
        i++;
        const exist = cats.find(x => x.slug === c.slug);
        if (exist) {
          await API.update('categories', 'id=eq.' + exist.id, { note: c.note, sort_order: i });
        } else {
          await API.insert('categories', [{
            slug: c.slug, title: c.title, note: c.note, sort_order: i,
          }]);
        }
      }

      cats = await API.select('categories', 'select=id,slug,title,note,image_url,sort_order&order=sort_order.asc');

      // 2. товары
      let order = prods.reduce((m, p) => Math.max(m, p.sort_order || 0), 0);
      for (const m of D.MODELS) {
        const cat = cats.find(c => c.slug === m.cat);
        order++;
        const [row] = await API.insert('products', [{
          title: m.name,
          slug: 'demo-' + m.id,
          category_id: cat?.id || null,
          style: m.style,
          tag: m.tag || null,
          price: m.price,
          material: (m.mat || []).join(','),
          specs: m.specs,
          dimensions: m.dims,
          description: m.desc,
          is_active: true,
          sort_order: order,
        }]);
        if (m.img) {
          await API.insert('product_images', [{
            product_id: row.id, url: m.img, alt: m.name, sort_order: 0,
          }]);
        }
      }

      await load();
      toast('Демо-каталог загружен');
    } catch (err) {
      toast(err.message, true);
    } finally {
      $('seedBtn').disabled = false;
      $('seedBtn').textContent = 'Заполнить демо-каталогом';
    }
  };
})();
