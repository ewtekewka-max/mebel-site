// ============================================================
//  ГЛАВНАЯ — рендер из STORE (Supabase или демо-каталог)
// ============================================================
(function () {
  const D = window.ALIANS;
  const S = window.STORE;
  const { CONTACTS, waLink, mapLink, fmt, PROJECTS, STATS, PROCESS } = D;

  /* ---------- контакты ---------- */
  document.querySelectorAll('[data-c]').forEach(el => el.textContent = CONTACTS[el.dataset.c] ?? '');
  document.querySelectorAll('[data-tel]').forEach(a => a.href = 'tel:' + CONTACTS.phone);
  document.querySelectorAll('[data-mail]').forEach(a => a.href = 'mailto:' + CONTACTS.email);
  document.querySelectorAll('[data-wa]').forEach(a => { a.href = waLink(a.dataset.wa || ''); a.target = '_blank'; a.rel = 'noopener'; });
  document.querySelectorAll('[data-map]').forEach(a => { a.href = mapLink(); a.target = '_blank'; a.rel = 'noopener'; });
  document.querySelectorAll('[data-founded]').forEach(el => el.textContent = CONTACTS.founded);
  document.getElementById('year').textContent = new Date().getFullYear();

  /* ---------- шапка / меню ---------- */
  const header = document.getElementById('header');
  addEventListener('scroll', () => header.classList.toggle('is-scrolled', scrollY > 12), { passive: true });

  const mnav = document.getElementById('mnav');
  document.getElementById('burger').onclick = () => { mnav.classList.add('is-open'); document.body.style.overflow = 'hidden'; };
  document.getElementById('mnavClose').onclick = () => { mnav.classList.remove('is-open'); document.body.style.overflow = ''; };
  mnav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
    mnav.classList.remove('is-open'); document.body.style.overflow = '';
  }));

  /* ---------- цифры ---------- */
  document.getElementById('counters').innerHTML = STATS.map(s => `
    <div class="counter">
      <b data-count="${s.value}" data-suffix="${s.suffix}">0</b>
      <span>${s.label}</span>
    </div>`).join('') + `
    <div class="counter counter--year"><b>${CONTACTS.founded}</b><span>год основания мастерской</span></div>`;

  const counters = document.getElementById('counters');
  const nums = counters.querySelectorAll('[data-count]');
  let counted = false;
  function runCount() {
    if (counted) return;
    counted = true;
    nums.forEach(el => {
      const target = +el.dataset.count, suf = el.dataset.suffix || '';
      const t0 = performance.now(), dur = 1400;
      (function tick(t) {
        const p = Math.min(1, (t - t0) / dur);
        el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3))) + suf;
        if (p < 1) requestAnimationFrame(tick);
      })(t0);
    });
  }
  new IntersectionObserver((e, o) => {
    if (e[0].isIntersecting) { runCount(); o.disconnect(); }
  }, { threshold: .35 }).observe(counters);

  /* ---------- коллекции ---------- */
  function renderCols() {
    document.getElementById('collections__grid').innerHTML = S.cats.map((c, i) => `
      <a class="col" href="catalog.html?cat=${encodeURIComponent(c.slug)}">
        <img src="${c.img}" alt="${c.title}" loading="lazy" onerror="this.src='${S.PLACEHOLDER}'">
        <div class="col__body">
          <div class="col__n">${String(i + 1).padStart(2, '0')} · коллекция</div>
          <h3>${c.title}</h3>
          <p>${c.note || ''}</p>
        </div>
      </a>`).join('');
  }

  /* ---------- избранные модели ---------- */
  const tabsEl = document.getElementById('tabs');
  const featEl = document.getElementById('featured');
  let currentTab = 'all';

  function renderTabs() {
    // показываем вкладки лишь для категорий, где есть хотя бы один товар
    const withItems = S.cats.filter(c => S.models.some(m => m.cat === c.slug));
    const slugs = ['all', ...withItems.map(c => c.slug)];
    tabsEl.innerHTML = slugs.map(slug => `
      <button class="tab ${slug === currentTab ? 'is-active' : ''}" data-slug="${slug}">
        ${slug === 'all' ? 'Все' : S.catTitle(slug)}
      </button>`).join('');
  }

  const card = m => `
    <article class="model" data-id="${m.id}">
      <div class="model__pic">
        ${m.tag === 'new' ? '<span class="model__tag model__tag--new">Новинка</span>'
          : m.tag === 'hit' ? '<span class="model__tag">Хит</span>' : ''}
        <img src="${m.img}" alt="${m.name}" loading="lazy" onerror="this.src='${S.PLACEHOLDER}'">
        <div class="model__hover">
          <a href="catalog.html?id=${m.id}">Подробнее</a>
          <a data-wa="Здравствуйте! Интересует ${m.name}">В шоурум</a>
        </div>
      </div>
      <div class="model__cat">${S.catTitle(m.cat)}</div>
      <h3 class="model__title">${m.name}</h3>
      <div class="model__specs">${m.specs || ''}</div>
      <div class="model__price"><span>Цена</span><b>${m.price ? 'от ' + fmt(m.price) : 'по запросу'}</b></div>
    </article>`;

  function renderFeatured(slug) {
    const list = (slug === 'all' ? S.models : S.models.filter(m => m.cat === slug)).slice(0, 6);
    featEl.innerHTML = list.length
      ? list.map(card).join('')
      : '<div class="cat-empty" style="grid-column:1/-1"><b>Пока пусто</b><p>Добавьте товары в админке — они появятся здесь автоматически.</p></div>';
    featEl.querySelectorAll('[data-wa]').forEach(a => { a.href = waLink(a.dataset.wa); a.target = '_blank'; a.rel = 'noopener'; });
  }

  tabsEl.addEventListener('click', e => {
    const b = e.target.closest('.tab');
    if (!b) return;
    currentTab = b.dataset.slug;
    tabsEl.querySelectorAll('.tab').forEach(t => t.classList.toggle('is-active', t === b));
    renderFeatured(currentTab);
  });

  featEl.innerHTML = '<div class="cat-empty" style="grid-column:1/-1"><b>Загружаем каталог…</b></div>';

  /* ---------- проекты, процесс ---------- */
  function renderProjects() {
    const list = S.projects || [];
    const grid = document.getElementById('projects__grid');

    if (!list.length) {
      grid.innerHTML = '<div class="cat-empty" style="grid-column:1/-1"><b>Фотографии скоро появятся</b><p>Мы снимаем каждый объект после монтажа.</p></div>';
      return;
    }

    grid.innerHTML = list.map(p => `
      <a class="proj" href="${p.img}" target="_blank" rel="noopener">
        <img src="${p.img}" alt="${p.title}" loading="lazy" onerror="this.src='${S.PLACEHOLDER}'">
        <div class="proj__cap">
          <span>${p.caption || 'Наши работы'}</span>
          <b>${p.title}</b>
        </div>
      </a>`).join('');
  }

  renderProjects();

  document.getElementById('steps').innerHTML = PROCESS.map(s => `
    <div class="step">
      <div class="step__n">${s.n}</div>
      <h3>${s.title}</h3>
      <p>${s.text}</p>
    </div>`).join('');

  /* ---------- подтягиваем базу ---------- */
  S.refresh().then(() => {
    currentTab = 'all';
    renderCols();
    renderTabs();
    renderFeatured(currentTab);
    renderProjects();
  });

  /* ---------- форма ---------- */
  const form = document.getElementById('leadForm');
  form.addEventListener('submit', e => {
    e.preventDefault();
    const f = form.elements;
    const name  = (f['name']  ? f['name'].value  : '').trim();
    const phone = (f['phone'] ? f['phone'].value : '').trim();
    const topic = f['topic'] ? f['topic'].value : '';
    const text = `Заявка с сайта\nИмя: ${name}\nТелефон: ${phone}\nИнтересует: ${topic}`;
    document.getElementById('formOk').classList.add('is-on');
    window.open(waLink(text), '_blank');
    form.reset();
  });

  /* ---------- появление блоков ---------- */
  const io = new IntersectionObserver((es) => {
    es.forEach(en => { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } });
  }, { threshold: .12 });
  document.querySelectorAll('.reveal').forEach(el => io.observe(el));
})();
