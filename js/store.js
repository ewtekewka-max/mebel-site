// ============================================================
//  STORE — единый источник данных для сайта
//  Сначала пробует Supabase, при ошибке показывает демо-каталог.
// ============================================================
(function () {
  const demo = window.ALIANS || { CATS: [], MODELS: [], STYLES: [], MATERIALS: [], PRICES: [] };
  const PLACEHOLDER = 'img/placeholder.jpg';

  const demoCat = slug => demo.CATS.find(c => c.slug === slug) || {};

  function mapCategory(c) {
    const d = demoCat(c.slug);
    return {
      slug: c.slug,
      title: c.title,
      img: c.image_url || d.img || PLACEHOLDER,
      note: c.note || d.note || '',
    };
  }

  function mapModel(p, cats) {
    const cat = cats.find(c => c.id === p.category_id) || {};
    const images = (p.product_images || [])
      .slice()
      .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
    const material = (p.material || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);

    return {
      id: p.id,
      name: p.title,
      cat: cat.slug || '',
      style: p.style || '',
      mat: material,
      price: Number(p.price || 0),
      tag: p.tag || null,
      specs: p.specs || [p.material, p.dimensions].filter(Boolean).join(' · '),
      dims: p.dimensions || '',
      desc: p.description || '',
      img: images[0]?.url || PLACEHOLDER,
      photos: images.map(i => i.url),
      slug: p.slug || '',
    };
  }

  const STORE = {
    cats: demo.CATS,
    models: demo.MODELS,
    styles: demo.STYLES,
    materials: demo.MATERIALS,
    prices: demo.PRICES,
    source: 'demo',
    dbEmpty: false,

    async refresh() {
      if (!window.API) return false;
      try {
        const cs = await API.select(
          'categories',
          'select=id,slug,title,image_url,note&order=sort_order.asc'
        );
        const ps = await API.select(
          'products',
          'select=*,product_images(url,sort_order)&is_active=not.eq.false&order=sort_order.asc'
        );

        if (!cs || !cs.length) return false;

        this.cats = cs.map(mapCategory);

        if (ps && ps.length) {
          this.models = ps.map(p => mapModel(p, cs));
          this.dbEmpty = false;
        } else {
          // база есть, но товаров в ней пока нет — показываем демо-модели с пометкой
          this.models = demo.MODELS;
          this.dbEmpty = true;
        }

        this.source = 'db';
        return true;
      } catch (e) {
        console.warn('[store] база недоступна, показываю демо-каталог:', e.message);
        return false;
      }
    },

    catTitle(slug) {
      return this.cats.find(c => c.slug === slug)?.title || '';
    },

    styleTitle(slug) {
      return this.styles.find(s => s.slug === slug)?.title || '';
    },

    mapModel,
    mapCategory,
    PLACEHOLDER,
  };

  window.STORE = STORE;
})();
