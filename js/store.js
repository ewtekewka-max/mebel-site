// ============================================================
//  STORE — единый источник данных для сайта
//  Сначала пробует Supabase, при ошибке показывает демо-каталог.
// ============================================================
(function () {
  const demo = window.ALIANS || { CATS: [], MODELS: [], STYLES: [], MATERIALS: [], PRICES: [] };
  const PLACEHOLDER = 'img/placeholder.jpg';

  const demoCat = slug => demo.CATS.find(c => c.slug === slug) || {};

  function mapCategory(c, productImg) {
    const d = demoCat(c.slug);
    return {
      slug: c.slug,
      title: c.title,
      img: c.image_url || productImg || d.img || PLACEHOLDER,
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
    projects: (demo.PROJECTS || []).map(p => ({ title: p.name, caption: p.cap, desc: '', img: p.img })),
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

        if (ps && ps.length) {
          this.models = ps.map(p => mapModel(p, cs));
          this.dbEmpty = false;
        } else {
          // база есть, но товаров в ней пока нет — показываем демо-модели с пометкой
          this.models = demo.MODELS;
          this.dbEmpty = true;
        }

        // обложка категории: если своя не задана, берём фото первого товара
        const firstImg = {};
        this.models.forEach(m => {
          if (m.cat && !firstImg[m.cat] && m.img && m.img !== PLACEHOLDER) firstImg[m.cat] = m.img;
        });
        this.cats = cs.map(c => mapCategory(c, firstImg[c.slug]));

        // работы с объектов — отдельная таблица, может отсутствовать
        try {
          const pj = await API.select('projects', 'select=*&order=sort_order.asc,created_at.desc');
          const live = (pj || []).filter(p => p.is_active !== false && p.image_url);
          if (live.length) {
            this.projects = live.map(p => ({
              title: p.title,
              caption: p.category || 'Наши работы',
              desc: p.description || '',
              img: p.image_url,
            }));
          }
        } catch (e) {
          console.warn('[store] таблица projects недоступна, показываю демо-работы');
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
