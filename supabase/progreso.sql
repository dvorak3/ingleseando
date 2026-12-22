create table if not exists public.progreso (
  user_id uuid primary key references auth.users(id) on delete cascade,
  datos jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.progreso enable row level security;
revoke all on table public.progreso from anon, authenticated;
grant select, insert, update on table public.progreso to authenticated;

drop policy if exists "Leer progreso propio" on public.progreso;
create policy "Leer progreso propio"
  on public.progreso for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Crear progreso propio" on public.progreso;
create policy "Crear progreso propio"
  on public.progreso for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Actualizar progreso propio" on public.progreso;
create policy "Actualizar progreso propio"
  on public.progreso for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
