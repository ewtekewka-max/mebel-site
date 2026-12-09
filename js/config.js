// ============================================================
//  ЕДИНСТВЕННОЕ МЕСТО, ГДЕ МЕНЯЮТСЯ КОНТАКТЫ И КЛЮЧИ
//  Когда покупатель даст свой номер — правишь только здесь.
// ============================================================

export const CONTACTS = {
  phone:        '+996700828000',                                   // для tel: и WhatsApp
  phoneDisplay: '+996 700 828 000',                                // как показывать на сайте
  whatsapp:     '996700828000',                                    // без плюса, для wa.me
  address:      'Бишкек, ул. Чокона Валиханова, 2ст8, 2 этаж, 206 бутик',
  hours:        'Пн–Сб, 09:00–19:00',
  instagram:    '',                                                // пусто = иконка не выводится
  mapQuery:     'Бишкек, улица Чокона Валиханова 2ст8',            // для ссылки на карту
};

// ---------- КЛЮЧИ SUPABASE ----------
// Взять в Supabase → Project Settings → API
// anon key публичный, это нормально — доступ ограничен политиками RLS
export const SUPABASE_URL      = 'https://cgrjsjpttpnaoscuthet.supabase.co/rest/v1/';
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNncmpzanB0dHBuYW9zY3V0aGV0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY4MzcxMjcsImV4cCI6MjExMjQxMzEyN30.4FpMp6mtClhv9sZ7TcGQI5sdQhDXcyoTzB7WyH6LfMk';

export const CURRENCY = 'сом';

// ---------- ССЫЛКИ ----------
export const waLink = (text = '') =>
  `https://wa.me/${CONTACTS.whatsapp}${text ? '?text=' + encodeURIComponent(text) : ''}`;

export const mapLink = () =>
  'https://2gis.kg/search/' + encodeURIComponent(CONTACTS.mapQuery);

// ---------- ПОДСТАНОВКА КОНТАКТОВ В РАЗМЕТКУ ----------
// <span data-c="phoneDisplay"></span>   → текст
// <a data-tel>                          → tel:+996...
// <a data-wa="Текст сообщения">         → ссылка на WhatsApp
export function applyContacts() {
  document.querySelectorAll('[data-c]').forEach(el => {
    const v = CONTACTS[el.dataset.c];
    if (v != null && v !== '') el.textContent = v;
  });
  document.querySelectorAll('a[data-tel]').forEach(a => {
    a.href = 'tel:' + CONTACTS.phone;
  });
  document.querySelectorAll('a[data-wa]').forEach(a => {
    a.href = waLink(a.dataset.wa || '');
    a.target = '_blank';
    a.rel = 'noopener';
  });
  document.querySelectorAll('a[data-map]').forEach(a => {
    a.href = mapLink();
    a.target = '_blank';
    a.rel = 'noopener';
  });
}

// ---------- ФОРМАТ ЦЕНЫ ----------
export const fmtPrice = p =>
  p == null || p === ''
    ? 'Цена по запросу'
    : new Intl.NumberFormat('ru-RU').format(Number(p)) + ' ' + CURRENCY;

// ---------- ПРОВЕРКА, ЧТО КЛЮЧИ ЗАПОЛНЕНЫ ----------
export const configured = () => !SUPABASE_URL.includes('ВАШ');
