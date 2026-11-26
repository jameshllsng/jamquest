-- JamQuest initial schema.
--
-- Access model:
--   * Panel users (Supabase Auth, role "authenticated") edit only the
--     distributions they are members of.
--   * Quiz apps (role "anon") never read tables directly. They call
--     get_published_questions() with the distribution's access code and
--     receive only the latest published release.
--   * Access codes are stored as bcrypt hashes in a table no API role can read.

create extension if not exists pgcrypto with schema extensions;

-- Helpers that must bypass RLS live in a schema the Data API does not expose.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.distributions (
  id text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  name text not null check (length(trim(name)) > 0),
  created_at timestamptz not null default now()
);

create table public.distribution_members (
  distribution_id text not null references public.distributions on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null default 'editor' check (role in ('owner', 'editor')),
  created_at timestamptz not null default now(),
  primary key (distribution_id, user_id)
);

create index distribution_members_user_id_idx on public.distribution_members (user_id);

-- Bcrypt hash of each distribution's access code. No policies and no grants:
-- only the security definer functions below can touch it.
create table private.distribution_access (
  distribution_id text primary key references public.distributions on delete cascade,
  code_hash text not null,
  updated_at timestamptz not null default now()
);

revoke all on private.distribution_access from public, anon, authenticated;

-- Working copy of the questions, edited by the panel.
create table public.questions (
  distribution_id text not null references public.distributions on delete cascade,
  id text not null check (length(trim(id)) > 0),
  category text not null check (length(trim(category)) > 0),
  question text not null check (length(trim(question)) > 0),
  answer text not null check (length(trim(answer)) > 0),
  difficulty text not null check (difficulty in ('Fácil', 'Média', 'Difícil')),
  active boolean not null default true,
  position integer not null default 0,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references auth.users on delete set null,
  primary key (distribution_id, id)
);

-- Immutable snapshots that the quiz apps download.
-- content follows the QuestionFile format of @jamquest/core.
create table public.question_releases (
  id bigint generated always as identity primary key,
  distribution_id text not null references public.distributions on delete cascade,
  version integer not null check (version > 0),
  content jsonb not null,
  hash text not null,
  published_at timestamptz not null default now(),
  published_by uuid default auth.uid() references auth.users on delete set null,
  unique (distribution_id, version)
);

create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;

create trigger questions_touch_updated_at
  before update on public.questions
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Membership helpers (security definer so policies do not recurse)
-- ---------------------------------------------------------------------------

create or replace function private.is_member(p_distribution text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.distribution_members m
    where m.distribution_id = p_distribution
      and m.user_id = (select auth.uid())
  );
$$;

create or replace function private.is_owner(p_distribution text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.distribution_members m
    where m.distribution_id = p_distribution
      and m.user_id = (select auth.uid())
      and m.role = 'owner'
  );
$$;

revoke all on function private.is_member(text) from public;
revoke all on function private.is_owner(text) from public;
grant execute on function private.is_member(text) to authenticated;
grant execute on function private.is_owner(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.distributions enable row level security;
alter table public.distribution_members enable row level security;
alter table public.questions enable row level security;
alter table public.question_releases enable row level security;
alter table private.distribution_access enable row level security;

create policy "members read their distributions"
  on public.distributions for select to authenticated
  using (private.is_member(id));

create policy "users read their own memberships"
  on public.distribution_members for select to authenticated
  using (user_id = (select auth.uid()));

create policy "members read questions"
  on public.questions for select to authenticated
  using (private.is_member(distribution_id));

create policy "members add questions"
  on public.questions for insert to authenticated
  with check (private.is_member(distribution_id));

create policy "members edit questions"
  on public.questions for update to authenticated
  using (private.is_member(distribution_id))
  with check (private.is_member(distribution_id));

create policy "members delete questions"
  on public.questions for delete to authenticated
  using (private.is_member(distribution_id));

create policy "members read releases"
  on public.question_releases for select to authenticated
  using (private.is_member(distribution_id));

create policy "members publish releases"
  on public.question_releases for insert to authenticated
  with check (private.is_member(distribution_id));

-- Auto-grant is off in this project, so grant explicitly. anon gets nothing.
grant select on public.distributions to authenticated;
grant select on public.distribution_members to authenticated;
grant select, insert, update, delete on public.questions to authenticated;
grant select, insert on public.question_releases to authenticated;

-- ---------------------------------------------------------------------------
-- API functions
-- ---------------------------------------------------------------------------

-- Called by the quiz app. Returns the latest release, or fails with the same
-- error for an unknown distribution and a wrong code.
create or replace function public.get_published_questions(
  p_distribution text,
  p_access_code text
)
returns table (version integer, hash text, content jsonb, published_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from private.distribution_access a
    where a.distribution_id = p_distribution
      and a.code_hash = extensions.crypt(coalesce(p_access_code, ''), a.code_hash)
  ) then
    raise exception 'invalid distribution or access code'
      using errcode = '28000';
  end if;

  return query
    select r.version, r.hash, r.content, r.published_at
    from public.question_releases r
    where r.distribution_id = p_distribution
    order by r.version desc
    limit 1;
end;
$$;

-- Called by the panel. Only owners can change the access code.
create or replace function public.set_access_code(
  p_distribution text,
  p_access_code text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_owner(p_distribution) then
    raise exception 'only owners can change the access code'
      using errcode = '42501';
  end if;

  if length(coalesce(p_access_code, '')) < 12 then
    raise exception 'the access code must have at least 12 characters'
      using errcode = '22023';
  end if;

  insert into private.distribution_access (distribution_id, code_hash)
  values (p_distribution, extensions.crypt(p_access_code, extensions.gen_salt('bf')))
  on conflict (distribution_id) do update
    set code_hash = excluded.code_hash, updated_at = now();
end;
$$;

revoke all on function public.get_published_questions(text, text) from public;
revoke all on function public.set_access_code(text, text) from public;
grant execute on function public.get_published_questions(text, text) to anon, authenticated;
grant execute on function public.set_access_code(text, text) to authenticated;
