-- ============================================================
--  АЛЬЯНС МЕБЕЛЬ — подготовка базы для нового сайта
--  Выполнить один раз: Supabase → SQL Editor → New query → Run
--  Скрипт безопасен для повторного запуска.
-- ============================================================

-- ---------- 1. Поля нового дизайна ----------
alter table public.products
  add column if not exists style      text,
  add column if not exists tag        text,
  add column if not exists specs      text,
  add column if not exists updated_at timestamptz default now();

alter table public.categories
  add column if not exists image_url text,
  add column if not exists note      text;

-- ---------- 2. Чтение для всех (витрина сайта) ----------
alter table public.categories      enable row level security;
alter table public.products        enable row level security;
alter table public.product_images  enable row level security;

drop policy if exists "public read categories"     on public.categories;
drop policy if exists "public read products"       on public.products;
drop policy if exists "public read product_images" on public.product_images;

create policy "public read categories"
  on public.categories for select using (true);

create policy "public read products"
  on public.products for select using (true);

create policy "public read product_images"
  on public.product_images for select using (true);

-- ---------- 3. Полный доступ для админа ----------
drop policy if exists "auth write categories"     on public.categories;
drop policy if exists "auth write products"       on public.products;
drop policy if exists "auth write product_images" on public.product_images;

create policy "auth write categories"
  on public.categories for all to authenticated using (true) with check (true);

create policy "auth write products"
  on public.products for all to authenticated using (true) with check (true);

create policy "auth write product_images"
  on public.product_images for all to authenticated using (true) with check (true);

-- ---------- 4. Хранилище фотографий ----------
-- бакет должен называться photos и быть публичным на чтение
insert into storage.buckets (id, name, public)
values ('photos', 'photos', true)
on conflict (id) do update set public = true;

drop policy if exists "photos public read"  on storage.objects;
drop policy if exists "photos auth insert"  on storage.objects;
drop policy if exists "photos auth update"  on storage.objects;
drop policy if exists "photos auth delete"  on storage.objects;

create policy "photos public read"
  on storage.objects for select using (bucket_id = 'photos');

create policy "photos auth insert"
  on storage.objects for insert to authenticated with check (bucket_id = 'photos');

create policy "photos auth update"
  on storage.objects for update to authenticated using (bucket_id = 'photos');

create policy "photos auth delete"
  on storage.objects for delete to authenticated using (bucket_id = 'photos');

-- ---------- 5. Проверка ----------
select
  (select count(*) from public.categories) as категорий,
  (select count(*) from public.products)   as товаров;
