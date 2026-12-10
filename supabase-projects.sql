-- ============================================================
--  АЛЬЯНС МЕБЕЛЬ — раздел «Наши работы»
--  Выполнить один раз: Supabase → SQL Editor → New query → Run
--  Скрипт безопасен для повторного запуска.
-- ============================================================

create table if not exists public.projects (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  category     text,
  description  text,
  image_url    text,
  storage_path text,
  sort_order   int default 0,
  is_active    boolean default true,
  created_at   timestamptz default now()
);

alter table public.projects enable row level security;

-- чтение для всех (витрина сайта)
drop policy if exists "public read projects" on public.projects;
create policy "public read projects"
  on public.projects for select using (true);

-- запись только для вошедшего админа
drop policy if exists "auth write projects" on public.projects;
create policy "auth write projects"
  on public.projects for all to authenticated using (true) with check (true);

-- проверка
select count(*) as работ_в_базе from public.projects;
