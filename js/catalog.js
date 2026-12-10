// ============================================================
//  КАТАЛОГ — фильтры, сортировка, карточки, окно модели
//  Данные берутся из STORE (Supabase, с откатом на демо-каталог).
// ============================================================
(function () {
  const D = window.ALIANS;
  const S = window.STORE;
  const { CONTACTS, waLink, mapLink, fmt, STYLES, MATERIALS, PRICES } = D;

  document.querySelectorAll('[data-c]').forEach(el => el.textContent = CONTACTS[el.dataset.c] ?? '');
  document.querySelectorAll('[data-tel]').forEach(a => a.href = 'tel:' + CONTACTS.phone);
  document.querySelectorAll('[data-mail]').forEach(a => a.href = 'mailto:' + CONTACTS.email);
  document.querySelectorAll('[data-wa]').forEach(a => { a.href = waLink(a.dataset.wa || ''); a.target = '_blank'; a.rel = 'noopener'; });
  document.querySelectorAll('[data-map]').forEach(a => { a.href = mapLink(); a.target = '_blank'; a.rel = 'noopener'; });
  document.getElementById('year').textContent = new Date().getFullYear();

  const header = document.getElementById('header');
  addEventListener('scroll', () => header.classList.toggle('is-scrolled', scrollY > 12), { passive: true });
  const mnav = document.getElementById('mnav');
  document.getElementById('burger').onclick = () => { mnav.classList.add('is-open'); document.body.style.overflow = 'hidden'; };
  document.getElementById('mnavClose').onclick = () => { mnav.classList.remove('is-open'); document.body.style.overflow = ''; };

  /* ---------- состояние ---------- */
  const params = new URLSearchParams(location.search);
  const state = {
    cats:   new Set(params.get('cat') ? [params.get('cat')] : []),
    styles: new Set(),
    mats:   new Set(),
    prices: new Set(),
    sort:   'pop',
    shown:  9,
  };

  const grid = document.getElementById('grid');
  const shownEl = document.getElementById('shown');
  const totalEl = document.getElementById('total');
  const moreWrap = document.getElementById('moreWrap');

  const optRow = (kind, slug, title, count) => `
    <label class="fopt">
      <input type="checkbox" data-kind="${kind}" data-slug="${slug}" ${state[kind].has(slug) ? 'checked' : ''}>
      <span>${title}</span><small>${count}</small>
    </label>`;

  function renderFilters() {
    const M = S.models;
    document.getElementById('fCat').innerHTML = S.cats.map(c =>
      optRow('cats', c.slug, c.title, M.filter(m => m.cat === c.slug).length)).join('');

    document.getElementById('fStyle').innerHTML = STYLES.map(s =>
      optRow('styles', s.slug, s.title, M.filter(m => m.style === s.slug).length)).join('');

    document.getElementById('fMat').innerHTML = MATERIALS.map(s =>
      optRow('mats', s.slug, s.title, M.filter(m => m.mat.includes(s.slug)).length)).join('');

    document.getElementById('fPrice').innerHTML = PRICES.map(p =>
      optRow('prices', p.slug, p.title + ' сом',
        M.filter(m => m.price >= p.min && m.price < p.max).length)).join('');

    document.getElementById('footCats').innerHTML =
      S.cats.map(c => `<li><a href="?cat=${encodeURIComponent(c.slug)}">${c.title}</a></li>`).join('');
  }

  /* ---------- фильтрация ---------- */
  function filtered() {
    let list = S.models.filter(m => {
      if (state.cats.size   && !state.cats.has(m.cat)) return false;
      if (state.styles.size && !state.styles.has(m.style)) return false;
      if (state.mats.size   && !m.mat.some(x => state.mats.has(x))) return false;
      if (state.prices.size && !Array.from(state.prices).some(slug => {
        const p = PRICES.find(x => x.slug === slug);
        return m.price >= p.min && m.price < p.max;
      })) return false;
      return true;
    });

    const rank = m => (m.tag === 'hit' ? 0 : m.tag === 'new' ? 1 : 2);
    if (state.sort === 'pop')  list.sort((a, b) => rank(a) - rank(b));
    if (state.sort === 'new')  list.sort((a, b) => (b.tag === 'new') - (a.tag === 'new'));
    if (state.sort === 'asc')  list.sort((a, b) => a.price - b.price);
    if (state.sort === 'desc') list.sort((a, b) => b.price - a.price);
    if (state.sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    return list;
  }

  const cardHTML = m => `
    <article class="model" data-id="${m.id}">
      <div class="model__pic">
        ${m.tag === 'new' ? '<span class="model__tag model__tag--new">Новинка</span>'
          : m.tag === 'hit' ? '<span class="model__tag">Хит продаж</span>' : ''}
        <img src="${m.img}" alt="${m.name}" loading="lazy" onerror="this.src='${S.PLACEHOLDER}'">
        <div class="model__hover">
          <a href="#" data-open="${m.id}">Подробнее</a>
          <a data-wa="Здравствуйте! Интересует ${m.name}">В шоурум</a>
        </div>
      </div>
      <div class="model__cat">${S.catTitle(m.cat)}${m.style ? ' · ' + S.styleTitle(m.style) : ''}</div>
      <h3 class="model__title">${m.name}</h3>
      <div class="model__specs">${m.specs || ''}</div>
      <div class="model__price"><span>Цена</span><b>${m.price ? 'от ' + fmt(m.price) : 'по запросу'}</b></div>
    </article>`;

  function syncHead() {
    const only = state.cats.size === 1 ? Array.from(state.cats)[0] : null;
    const cat = only ? S.cats.find(c => c.slug === only) : null;
    document.getElementById('catTitle').innerHTML = cat ? cat.title : 'Каталог<br>коллекций';
    document.getElementById('catDesc').textContent = cat
      ? `${cat.note ? cat.note + ' ' : ''}Каждая модель может быть изменена под ваш интерьер: размеры, материал, оттенок и фурнитура.`
      : 'Модели, каждая из которых может быть изменена под ваш интерьер: размеры, материал, оттенок и фурнитура.';
    document.getElementById('statTotal').textContent = S.models.length;
  }

  function render() {
    const list = filtered();
    const visible = list.slice(0, state.shown);

    totalEl.textContent = list.length;
    shownEl.textContent = visible.length;

    grid.innerHTML = list.length
      ? visible.map(cardHTML).join('')
      : `<div class="cat-empty">
           <b>Ничего не нашлось</b>
           <p>Снимите часть фильтров — или напишите нам, подберём модель под ваш запрос.</p>
           <button class="btn btn--outline btn--sm" id="resetEmpty">Сбросить фильтры</button>
         </div>`;

    grid.querySelectorAll('[data-wa]').forEach(a => { a.href = waLink(a.dataset.wa); a.target = '_blank'; a.rel = 'noopener'; });
    moreWrap.style.display = visible.length < list.length ? 'flex' : 'none';

    const re = document.getElementById('resetEmpty');
    if (re) re.onclick = resetAll;
  }

/* ---------- фон первого блока каталога ---------- */
  const DEFAULT_HERO = 'img/gostinye-2.jpg';

  function heroBg() {
    const el = document.getElementById('catHeroBg');
    if (!el) return;
    const only = state.cats.size === 1 ? Array.from(state.cats)[0] : null;
    const cat = only ? S.cats.find(c => c.slug === only) : null;
    const img = cat && cat.img && !/placeholder/.test(cat.img) ? cat.img : DEFAULT_HERO;
    el.style.backgroundImage = `url('${img}')`;
  }

  function redraw() { syncHead(); renderFilters(); render(); }


  function notice() {
    const old = document.getElementById('dbNotice');
    if (old) old.remove();
    if (!S.dbEmpty) return;
    const d = document.createElement('div');
    d.id = 'dbNotice';
    d.className = 'db-notice';
    d.innerHTML = 'Показаны демонстрационные модели — в базе пока нет товаров. ' +
      '<a href="admin.html">Добавить свои в админке →</a>';
    grid.parentNode.insertBefore(d, grid);
  }

  function resetAll() {
    state.cats.clear(); state.styles.clear(); state.mats.clear(); state.prices.clear();
    state.shown = 9;
    document.querySelectorAll('#filters input[type=checkbox]').forEach(i => i.checked = false);
    history.replaceState(null, '', location.pathname);
    redraw();
    heroBg();
  }

  document.getElementById('reset').onclick = resetAll;
  document.getElementById('more').onclick = () => { state.shown += 9; render(); };
  document.getElementById('sort').onchange = e => { state.sort = e.target.value; state.shown = 9; render(); };

  document.getElementById('filters').addEventListener('change', e => {
    const i = e.target.closest('input[type=checkbox]');
    if (!i) return;
    const set = state[i.dataset.kind];
    i.checked ? set.add(i.dataset.slug) : set.delete(i.dataset.slug);
    state.shown = 9;
    redraw();
    heroBg();
  });

  // Каталог рисуем только после ответа базы: иначе демо-фото
  // появляются на мгновение и исчезают.
  grid.innerHTML = '<div class="cat-empty"><b>Загружаем каталог…</b></div>';

  /* ---------- модальное окно ---------- */
  const modal = document.getElementById('modal');

  function open(id) {
    const m = S.models.find(x => String(x.id) === String(id));
    if (!m) return;

    document.getElementById('mImg').src = m.img;
    document.getElementById('mImg').alt = m.name;
    document.getElementById('mCat').textContent =
      `${S.catTitle(m.cat)}${m.style ? ' · ' + S.styleTitle(m.style) : ''}`;
    document.getElementById('mTitle').textContent = m.name;
    document.getElementById('mPrice').textContent = m.price ? 'от ' + fmt(m.price) : 'Цена по запросу';
    document.getElementById('mDesc').textContent = m.desc || '';

    const mats = m.mat.map(s => MATERIALS.find(x => x.slug === s)?.title || s).join(', ');
    document.getElementById('mSpecs').innerHTML = `
      ${m.dims ? `<div><dt>Размеры</dt><dd>${m.dims}</dd></div>` : ''}
      ${mats ? `<div><dt>Материалы</dt><dd>${mats}</dd></div>` : ''}
      ${m.style ? `<div><dt>Стиль</dt><dd>${S.styleTitle(m.style)}</dd></div>` : ''}
      <div><dt>Изготовление</dt><dd>14–25 дней</dd></div>
      <div><dt>Гарантия</dt><dd>5 лет</dd></div>`;

    document.getElementById('mWa').href =
      waLink(`Здравствуйте! Интересует ${m.name}${m.price ? ' (от ' + fmt(m.price) + ')' : ''}. Пришлите условия.`);

    modal.classList.add('is-open');
    document.body.style.overflow = 'hidden';
  }

  function close() {
    modal.classList.remove('is-open');
    document.body.style.overflow = '';
  }

  grid.addEventListener('click', e => {
    const openBtn = e.target.closest('[data-open]');
    if (openBtn) { e.preventDefault(); open(openBtn.dataset.open); return; }
    if (e.target.closest('[data-wa]')) return;
    const c = e.target.closest('.model');
    if (c) open(c.dataset.id);
  });

  document.getElementById('modalClose').onclick = close;
  modal.addEventListener('click', e => { if (e.target === modal) close(); });
  addEventListener('keydown', e => { if (e.key === 'Escape') close(); });

  /* ---------- база ---------- */
  S.refresh().then(() => {
    redraw();
    heroBg();
    notice();
    if (params.get('id')) open(params.get('id'));
  });
})();
