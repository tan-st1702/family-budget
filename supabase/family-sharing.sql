-- «Тандем»: семейный доступ к общему бюджету.
-- Выполните этот скрипт один раз в Supabase → SQL Editor → New query → Run.
-- Скрипт переносит существующий бюджет (если он уже сохранён) в семью владельца
-- и добавляет возможность приглашать других участников по коду.

begin;

-- 1. Семьи и участники
create table if not exists public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Моя семья',
  invite_code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.family_members (
  family_id uuid not null references public.families(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  created_at timestamptz not null default now(),
  primary key (family_id, user_id)
);

create unique index if not exists family_members_user_id_key
  on public.family_members(user_id);

-- 2. Привязываем существующий бюджет к семье владельца
alter table public.budgets
  add column if not exists family_id uuid references public.families(id) on delete cascade;

do $$
declare
  b record;
  f_id uuid;
begin
  for b in select * from public.budgets where family_id is null loop
    insert into public.families (name, owner_id)
    values ('Моя семья', b.user_id)
    returning id into f_id;

    insert into public.family_members (family_id, user_id, role)
    values (f_id, b.user_id, 'owner')
    on conflict do nothing;

    update public.budgets set family_id = f_id where user_id = b.user_id;
  end loop;
end $$;

-- 3. Убираем старую привязку бюджета к одному пользователю
drop policy if exists "budgets_select_own" on public.budgets;
drop policy if exists "budgets_insert_own" on public.budgets;
drop policy if exists "budgets_update_own" on public.budgets;
drop policy if exists "budgets_delete_own" on public.budgets;

delete from public.budgets where family_id is null;

do $$
declare
  pk_name text;
begin
  select conname into pk_name
  from pg_constraint
  where conrelid = 'public.budgets'::regclass and contype = 'p';
  if pk_name is not null then
    execute format('alter table public.budgets drop constraint %I', pk_name);
  end if;
end $$;

alter table public.budgets drop column if exists user_id;
alter table public.budgets alter column family_id set not null;

create unique index if not exists budgets_family_id_key
  on public.budgets(family_id);

-- 4. Проверка членства в семье (используется в RLS-политиках)
create or replace function public.is_family_member(p_family_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1 from public.family_members
    where family_id = p_family_id and user_id = auth.uid()
  );
$$;

revoke all on function public.is_family_member(uuid) from public;
grant execute on function public.is_family_member(uuid) to authenticated;

-- 5. RLS для семей, участников и бюджета
alter table public.families enable row level security;
alter table public.family_members enable row level security;
alter table public.budgets enable row level security;

drop policy if exists "families_select_members" on public.families;
create policy "families_select_members" on public.families
  for select to authenticated
  using (public.is_family_member(id));

drop policy if exists "families_update_owner" on public.families;
create policy "families_update_owner" on public.families
  for update to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "families_delete_owner" on public.families;
create policy "families_delete_owner" on public.families
  for delete to authenticated
  using (owner_id = auth.uid());

drop policy if exists "family_members_select" on public.family_members;
create policy "family_members_select" on public.family_members
  for select to authenticated
  using (public.is_family_member(family_id));

drop policy if exists "budgets_select_family" on public.budgets;
create policy "budgets_select_family" on public.budgets
  for select to authenticated
  using (public.is_family_member(family_id));

drop policy if exists "budgets_insert_family" on public.budgets;
create policy "budgets_insert_family" on public.budgets
  for insert to authenticated
  with check (public.is_family_member(family_id));

drop policy if exists "budgets_update_family" on public.budgets;
create policy "budgets_update_family" on public.budgets
  for update to authenticated
  using (public.is_family_member(family_id))
  with check (public.is_family_member(family_id));

drop policy if exists "budgets_delete_family" on public.budgets;
create policy "budgets_delete_family" on public.budgets
  for delete to authenticated
  using (public.is_family_member(family_id));

grant usage on schema public to authenticated;
grant select, update, delete on public.families to authenticated;
grant select on public.family_members to authenticated;
grant select, insert, update, delete on public.budgets to authenticated;
revoke all on public.families, public.family_members, public.budgets from anon;

-- 6. Получить (или создать личную) семью текущего пользователя
create or replace function public.family_state()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  uid uuid := auth.uid();
  fam public.families%rowtype;
  mem jsonb;
begin
  if uid is null then
    raise exception 'Требуется вход в аккаунт';
  end if;

  select f.* into fam
  from public.families f
  join public.family_members fm on fm.family_id = f.id
  where fm.user_id = uid
  limit 1;

  if fam.id is null then
    insert into public.families (name, owner_id)
    values ('Моя семья', uid)
    returning * into fam;

    insert into public.family_members (family_id, user_id, role)
    values (fam.id, uid, 'owner');
  end if;

  select jsonb_agg(
    jsonb_build_object(
      'user_id', fm.user_id,
      'email', coalesce(u.email, ''),
      'role', fm.role
    )
    order by (fm.role = 'owner') desc, fm.created_at
  )
  into mem
  from public.family_members fm
  left join auth.users u on u.id = fm.user_id
  where fm.family_id = fam.id;

  return jsonb_build_object(
    'id', fam.id,
    'name', fam.name,
    'invite_code', fam.invite_code,
    'owner_id', fam.owner_id,
    'members', coalesce(mem, '[]'::jsonb)
  );
end;
$$;

revoke all on function public.family_state() from public;
grant execute on function public.family_state() to authenticated;

-- 7. Присоединиться к семье по коду приглашения
create or replace function public.join_family_by_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  uid uuid := auth.uid();
  cleaned text := upper(regexp_replace(coalesce(p_code, ''), '[[:space:]]+', '', 'g'));
  target public.families%rowtype;
  current_family public.families%rowtype;
  member_count int;
begin
  if uid is null then
    raise exception 'Требуется вход в аккаунт';
  end if;

  if cleaned = '' then
    raise exception 'Введите код приглашения';
  end if;

  select * into target
  from public.families
  where invite_code = cleaned
  limit 1;

  if target.id is null then
    raise exception 'Код приглашения не найден';
  end if;

  if exists (
    select 1 from public.family_members
    where family_id = target.id and user_id = uid
  ) then
    return jsonb_build_object('family_id', target.id, 'status', 'already_member');
  end if;

  select f.* into current_family
  from public.families f
  join public.family_members fm on fm.family_id = f.id
  where fm.user_id = uid
  limit 1;

  if current_family.id is not null then
    select count(*) into member_count
    from public.family_members
    where family_id = current_family.id;

    if member_count > 1 then
      raise exception 'Вы уже состоите в семье с другими участниками. Сначала выйдите из неё.';
    end if;

    -- Личная семья без других участников: заменяем её общей семьёй.
    delete from public.families where id = current_family.id;
  end if;

  insert into public.family_members (family_id, user_id, role)
  values (target.id, uid, 'member');

  return jsonb_build_object('family_id', target.id, 'status', 'joined');
end;
$$;

revoke all on function public.join_family_by_code(text) from public;
grant execute on function public.join_family_by_code(text) to authenticated;

commit;
