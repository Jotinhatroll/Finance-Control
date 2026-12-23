-- Executar uma vez no SQL Editor de um projeto Supabase novo.
-- Um documento transacional por usuário, sem acesso anônimo.
begin;
create table if not exists public.finance_workspaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 0 check (revision >= 0),
  data jsonb not null check (
    jsonb_typeof(data) = 'object' and data->>'schema' = '1'
    and octet_length(data::text) <= 10000000
  ),
  updated_at timestamptz not null default now()
);
alter table public.finance_workspaces enable row level security;
alter table public.finance_workspaces force row level security;
revoke all on public.finance_workspaces from anon, authenticated;
grant select,insert,update,delete on public.finance_workspaces to authenticated;
drop policy if exists "own workspace select" on public.finance_workspaces;
create policy "own workspace select" on public.finance_workspaces for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "own workspace insert" on public.finance_workspaces;
create policy "own workspace insert" on public.finance_workspaces for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "own workspace update" on public.finance_workspaces;
create policy "own workspace update" on public.finance_workspaces for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "own workspace delete" on public.finance_workspaces;
create policy "own workspace delete" on public.finance_workspaces for delete to authenticated using ((select auth.uid()) = user_id);
commit;
