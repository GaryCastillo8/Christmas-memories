-- ============================================================================
-- FIRE SPACE — CHRISTMAS MEMORIES
-- Supabase schema, security rules and server-side functions
-- ----------------------------------------------------------------------------
-- How to use:
--   1. Create a Supabase project.
--   2. Open the SQL Editor.
--   3. Paste and run this whole file.
--   4. Edit and run 02_bootstrap_owner.sql to create the owner account.
--
-- Security model:
--   * The browser holds only the public anon key.
--   * Every table has RLS enabled and no policies for anon/authenticated.
--   * All reads and writes go through SECURITY DEFINER functions that validate
--     a personal session token and, where needed, an admin/owner role.
--   * Access codes are stored as bcrypt hashes (never plain text).
--   * Session tokens are 256-bit random values stored as SHA-256 hashes.
-- ============================================================================

create extension if not exists pgcrypto with schema extensions;
create extension if not exists unaccent with schema extensions;

-- ----------------------------------------------------------------------------
-- Tables
-- ----------------------------------------------------------------------------

create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(btrim(full_name)) between 1 and 120),
  username text,
  photo_url text,
  moment text,
  description text,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists members_username_lower_idx
  on public.members (lower(username))
  where username is not null and btrim(username) <> '';

create index if not exists members_active_name_idx
  on public.members (active, full_name);

create table if not exists public.access_codes (
  member_id uuid primary key references public.members(id) on delete cascade,
  code_hash text not null,
  lookup_hash text not null unique,
  code_hint text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  rotated_at timestamptz,
  last_used_at timestamptz
);

create table if not exists public.member_sessions (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  user_agent text
);

create index if not exists member_sessions_member_idx
  on public.member_sessions (member_id);

create index if not exists member_sessions_expiry_idx
  on public.member_sessions (expires_at);

create table if not exists public.admin_roles (
  member_id uuid primary key references public.members(id) on delete cascade,
  role text not null check (role in ('owner', 'admin')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.ornaments (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null unique references public.members(id) on delete cascade,
  ornament_type text not null check (ornament_type in ('bauble','star','bell','snowflake','bow','candy','gift','heart','poinsettia','moon')),
  color text not null check (color in ('ruby','cherry','gold','sand','ivory','forest')),
  message text not null default '' check (char_length(message) <= 280),
  x numeric(5,2) not null check (x between 0 and 100),
  y numeric(5,2) not null check (y between 0 and 100),
  rotation numeric(5,2) not null default 0,
  scale numeric(4,3) not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ornaments_created_idx
  on public.ornaments (created_at desc);

create table if not exists public.letters (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null unique references public.members(id) on delete cascade,
  message text not null check (char_length(message) between 1 and 2000),
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists letters_published_idx
  on public.letters (published, updated_at desc);

create table if not exists public.site_content (
  key text primary key,
  value jsonb not null,
  updated_by uuid references public.members(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.upload_tickets (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists upload_tickets_expiry_idx
  on public.upload_tickets (expires_at);

create table if not exists public.login_attempts (
  id bigserial primary key,
  ip_hash text not null,
  success boolean not null default false,
  attempted_at timestamptz not null default now()
);

create index if not exists login_attempts_ip_idx
  on public.login_attempts (ip_hash, attempted_at desc);

-- ----------------------------------------------------------------------------
-- Lock the tables. The API never reads them directly.
-- ----------------------------------------------------------------------------

alter table public.members enable row level security;
alter table public.access_codes enable row level security;
alter table public.member_sessions enable row level security;
alter table public.admin_roles enable row level security;
alter table public.ornaments enable row level security;
alter table public.letters enable row level security;
alter table public.site_content enable row level security;
alter table public.upload_tickets enable row level security;
alter table public.login_attempts enable row level security;

revoke all on table public.members from anon, authenticated;
revoke all on table public.access_codes from anon, authenticated;
revoke all on table public.member_sessions from anon, authenticated;
revoke all on table public.admin_roles from anon, authenticated;
revoke all on table public.ornaments from anon, authenticated;
revoke all on table public.letters from anon, authenticated;
revoke all on table public.site_content from anon, authenticated;
revoke all on table public.upload_tickets from anon, authenticated;
revoke all on table public.login_attempts from anon, authenticated;
revoke all on sequence public.login_attempts_id_seq from anon, authenticated;

-- ----------------------------------------------------------------------------
-- Internal helpers (not callable from the API)
-- ----------------------------------------------------------------------------

create or replace function public._sha256(p_text text)
returns text
language sql
immutable
set search_path = extensions, public
as $$
  select encode(digest(coalesce(p_text, ''), 'sha256'), 'hex');
$$;

create or replace function public._norm_code(p_code text)
returns text
language sql
immutable
as $$
  select upper(regexp_replace(coalesce(p_code, ''), '[^a-zA-Z0-9]', '', 'g'));
$$;

create or replace function public._token_hash(p_token text)
returns text
language sql
immutable
set search_path = extensions, public
as $$
  select public._sha256(coalesce(p_token, ''));
$$;

create or replace function public._client_ip()
returns text
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_headers text;
begin
  v_headers := nullif(current_setting('request.headers', true), '');
  if v_headers is null then
    return 'unknown';
  end if;
  return coalesce(
    nullif(split_part(coalesce((v_headers::json ->> 'x-forwarded-for'), ''), ',', 1), ''),
    'unknown'
  );
exception when others then
  return 'unknown';
end;
$$;

create or replace function public._header(p_name text)
returns text
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_headers text;
begin
  v_headers := nullif(current_setting('request.headers', true), '');
  if v_headers is null then
    return '';
  end if;
  return coalesce(v_headers::json ->> lower(p_name), '');
exception when others then
  return '';
end;
$$;

create or replace function public._member_json(p_m public.members)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'id', p_m.id,
    'full_name', p_m.full_name,
    'username', p_m.username,
    'photo_url', p_m.photo_url,
    'moment', p_m.moment,
    'description', p_m.description,
    'active', p_m.active,
    'created_at', p_m.created_at,
    'sort_order', p_m.sort_order
  );
$$;

create or replace function public._ornament_json(p_o public.ornaments, p_m public.members)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'id', p_o.id,
    'member_id', p_o.member_id,
    'ornament_type', p_o.ornament_type,
    'color', p_o.color,
    'message', p_o.message,
    'x', p_o.x,
    'y', p_o.y,
    'rotation', p_o.rotation,
    'scale', p_o.scale,
    'created_at', p_o.created_at,
    'updated_at', p_o.updated_at,
    'member_name', p_m.full_name,
    'member_username', p_m.username,
    'member_photo', p_m.photo_url
  );
$$;

create or replace function public._letter_json(p_l public.letters, p_m public.members)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'id', p_l.id,
    'member_id', p_l.member_id,
    'message', p_l.message,
    'published', p_l.published,
    'created_at', p_l.created_at,
    'updated_at', p_l.updated_at,
    'member_name', p_m.full_name,
    'member_username', p_m.username,
    'member_photo', p_m.photo_url
  );
$$;

create or replace function public._session(p_token text)
returns table (member_id uuid, admin_role text, member jsonb)
language sql
stable
security definer
set search_path = public, extensions
as $$
  select
    m.id as member_id,
    case when ar.active then ar.role else null end as admin_role,
    public._member_json(m) as member
  from public.member_sessions s
  join public.members m on m.id = s.member_id
  left join public.admin_roles ar on ar.member_id = m.id
  where s.token_hash = public._token_hash(p_token)
    and s.expires_at > now()
    and m.active = true
  limit 1;
$$;

create or replace function public._admin(p_token text, p_owner_only boolean default false)
returns table (member_id uuid, admin_role text)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_member_id uuid;
  v_role text;
begin
  select s.member_id, s.admin_role
    into v_member_id, v_role
  from public._session(p_token) s;

  if v_member_id is null then
    raise exception 'session_expired';
  end if;
  if v_role is null then
    raise exception 'forbidden';
  end if;
  if p_owner_only and v_role <> 'owner' then
    raise exception 'owner_only';
  end if;

  return query select v_member_id, v_role;
end;
$$;

-- Issues a new 10-character personal code (format FIRE-XXXXX-XXXXX).
create or replace function public._issue_code(p_member_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_chars text := '';
  v_normalized text;
  v_code_hash text;
  v_i integer;
begin
  for v_i in 1..10 loop
    v_chars := v_chars || substr(v_alphabet, (floor(random() * length(v_alphabet))::int + 1), 1);
  end loop;
  v_normalized := 'FIRE' || v_chars;
  v_code_hash := crypt(v_normalized, gen_salt('bf', 8));

  delete from public.access_codes where member_id = p_member_id;
  delete from public.member_sessions where member_id = p_member_id;

  insert into public.access_codes (member_id, code_hash, lookup_hash, code_hint, active, rotated_at)
  values (
    p_member_id,
    v_code_hash,
    public._sha256(v_normalized),
    'FIRE-•••••-' || right(v_chars, 4),
    true,
    now()
  );

  return jsonb_build_object(
    'member_id', p_member_id,
    'code', 'FIRE-' || substr(v_chars, 1, 5) || '-' || substr(v_chars, 6, 5)
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- Authentication
-- ----------------------------------------------------------------------------

create or replace function public.login_with_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_normalized text;
  v_lookup text;
  v_code public.access_codes%rowtype;
  v_member public.members%rowtype;
  v_role text;
  v_token text;
  v_ip_hash text;
  v_failures integer;
begin
  v_normalized := public._norm_code(p_code);
  if char_length(v_normalized) < 8 then
    raise exception 'invalid_code';
  end if;
  if char_length(v_normalized) > 72 then
    raise exception 'invalid_code';
  end if;

  v_ip_hash := public._sha256(public._client_ip());

  select count(*) into v_failures
  from public.login_attempts
  where ip_hash = v_ip_hash
    and success = false
    and attempted_at > now() - interval '15 minutes';

  if v_failures >= 12 then
    raise exception 'too_many_attempts';
  end if;

  v_lookup := public._sha256(v_normalized);

  select * into v_code
  from public.access_codes
  where lookup_hash = v_lookup
    and active = true
  limit 1;

  if v_code.member_id is null
     or crypt(v_normalized, v_code.code_hash) <> v_code.code_hash then
    insert into public.login_attempts (ip_hash, success) values (v_ip_hash, false);
    raise exception 'invalid_code';
  end if;

  select * into v_member
  from public.members
  where id = v_code.member_id;

  if v_member.id is null or not v_member.active then
    insert into public.login_attempts (ip_hash, success) values (v_ip_hash, false);
    raise exception 'account_disabled';
  end if;

  insert into public.login_attempts (ip_hash, success) values (v_ip_hash, true);
  delete from public.login_attempts where attempted_at < now() - interval '2 days';
  delete from public.member_sessions where expires_at < now();

  v_token := encode(gen_random_bytes(32), 'hex');

  insert into public.member_sessions (member_id, token_hash, expires_at, user_agent)
  values (
    v_member.id,
    public._token_hash(v_token),
    now() + interval '30 days',
    left(public._header('user-agent'), 300)
  );

  update public.access_codes
  set last_used_at = now()
  where member_id = v_member.id;

  select ar.role into v_role
  from public.admin_roles ar
  where ar.member_id = v_member.id and ar.active = true;

  return jsonb_build_object(
    'token', v_token,
    'member', public._member_json(v_member),
    'admin_role', v_role
  );
end;
$$;

create or replace function public.get_session(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_session record;
begin
  select * into v_session from public._session(p_token);
  if v_session.member_id is null then
    return null;
  end if;

  update public.member_sessions
  set last_seen_at = now()
  where token_hash = public._token_hash(p_token);

  return jsonb_build_object(
    'member', v_session.member,
    'admin_role', v_session.admin_role
  );
end;
$$;

create or replace function public.logout(p_token text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  delete from public.member_sessions
  where token_hash = public._token_hash(p_token);
  return true;
end;
$$;

-- ----------------------------------------------------------------------------
-- Public content
-- ----------------------------------------------------------------------------

create or replace function public.get_site_content()
returns jsonb
language sql
stable
security definer
set search_path = public, extensions
as $$
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
  from public.site_content;
$$;

create or replace function public.list_members(
  p_search text default '',
  p_limit integer default 16,
  p_offset integer default 0
)
returns jsonb
language sql
stable
security definer
set search_path = public, extensions
as $$
  with base as (
    select
      m.id,
      m.full_name,
      m.username,
      m.photo_url,
      m.moment,
      m.description,
      m.created_at,
      m.sort_order,
      exists (select 1 from public.ornaments o where o.member_id = m.id) as on_tree,
      (select o.ornament_type from public.ornaments o where o.member_id = m.id) as ornament_type,
      exists (
        select 1 from public.letters l
        where l.member_id = m.id and l.published = true
      ) as has_letter,
      count(*) over() as total
    from public.members m
    where m.active = true
      and (
        btrim(coalesce(p_search, '')) = ''
        or unaccent(m.full_name) ilike '%' || unaccent(btrim(p_search)) || '%'
        or unaccent(coalesce(m.username, '')) ilike '%' || unaccent(btrim(p_search)) || '%'
        or unaccent(coalesce(m.moment, '')) ilike '%' || unaccent(btrim(p_search)) || '%'
      )
    order by m.full_name asc
    limit greatest(1, least(coalesce(p_limit, 16), 48))
    offset greatest(0, coalesce(p_offset, 0))
  )
  select jsonb_build_object(
    'items', coalesce(jsonb_agg(to_jsonb(base) - 'total' order by base.full_name), '[]'::jsonb),
    'total', coalesce(max(base.total), 0)
  )
  from base;
$$;

create or replace function public.get_member(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, extensions
as $$
  select jsonb_build_object(
    'id', m.id,
    'full_name', m.full_name,
    'username', m.username,
    'photo_url', m.photo_url,
    'moment', m.moment,
    'description', m.description,
    'active', m.active,
    'created_at', m.created_at,
    'on_tree', exists (select 1 from public.ornaments o where o.member_id = m.id),
    'ornament_type', (select o.ornament_type from public.ornaments o where o.member_id = m.id),
    'letter_id', (
      select l.id from public.letters l
      where l.member_id = m.id and l.published = true
    )
  )
  from public.members m
  where m.id = p_id and m.active = true;
$$;

create or replace function public.list_letters(
  p_search text default '',
  p_limit integer default 12,
  p_offset integer default 0
)
returns jsonb
language sql
stable
security definer
set search_path = public, extensions
as $$
  with base as (
    select
      l.id,
      l.member_id,
      l.message,
      l.published,
      l.created_at,
      l.updated_at,
      m.full_name as member_name,
      m.username as member_username,
      m.photo_url as member_photo,
      count(*) over() as total
    from public.letters l
    join public.members m on m.id = l.member_id
    where l.published = true
      and m.active = true
      and (
        btrim(coalesce(p_search, '')) = ''
        or unaccent(coalesce(m.full_name, '')) ilike '%' || unaccent(btrim(p_search)) || '%'
        or unaccent(coalesce(m.username, '')) ilike '%' || unaccent(btrim(p_search)) || '%'
        or unaccent(l.message) ilike '%' || unaccent(btrim(p_search)) || '%'
      )
    order by l.updated_at desc
    limit greatest(1, least(coalesce(p_limit, 12), 48))
    offset greatest(0, coalesce(p_offset, 0))
  )
  select jsonb_build_object(
    'items', coalesce(jsonb_agg(to_jsonb(base) - 'total' order by base.updated_at desc), '[]'::jsonb),
    'total', coalesce(max(base.total), 0)
  )
  from base;
$$;

create or replace function public.get_tree()
returns jsonb
language sql
stable
security definer
set search_path = public, extensions
as $$
  with visible as (
    select
      o.id,
      o.member_id,
      o.ornament_type,
      o.color,
      o.message,
      o.x,
      o.y,
      o.rotation,
      o.scale,
      o.created_at,
      m.full_name as member_name,
      m.username as member_username,
      m.photo_url as member_photo
    from public.ornaments o
    join public.members m on m.id = o.member_id
    where m.active = true
    order by o.y asc, o.created_at asc
  )
  select jsonb_build_object(
    'ornaments', coalesce(
      (select jsonb_agg(to_jsonb(visible)) from visible),
      '[]'::jsonb
    ),
    'count', (select count(*) from visible),
    'capacity', 168,
    'star', coalesce(
      (select value from public.site_content where key = 'star'),
      '{}'::jsonb
    )
  );
$$;

-- ----------------------------------------------------------------------------
-- Member actions
-- ----------------------------------------------------------------------------

create or replace function public.get_my_workspace(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_session record;
  v_member public.members%rowtype;
  v_ornament public.ornaments%rowtype;
  v_letter public.letters%rowtype;
begin
  select * into v_session from public._session(p_token);
  if v_session.member_id is null then
    raise exception 'session_expired';
  end if;

  select * into v_member from public.members where id = v_session.member_id;
  select * into v_ornament from public.ornaments where member_id = v_session.member_id;
  select * into v_letter from public.letters where member_id = v_session.member_id;

  return jsonb_build_object(
    'member', public._member_json(v_member),
    'admin_role', v_session.admin_role,
    'ornament', case when v_ornament.id is null then null else public._ornament_json(v_ornament, v_member) end,
    'letter', case when v_letter.id is null then null else public._letter_json(v_letter, v_member) end
  );
end;
$$;

create or replace function public.place_ornament(
  p_token text,
  p_type text,
  p_color text,
  p_message text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_session record;
  v_member public.members%rowtype;
  v_count integer;
  v_remaining integer;
  v_row integer := 1;
  v_capacity integer;
  v_slot integer;
  v_y numeric;
  v_half numeric;
  v_cell numeric;
  v_hash integer;
  v_x numeric;
  v_rotation numeric;
  v_scale numeric;
  v_message text;
  v_id uuid;
  v_ornament public.ornaments%rowtype;
begin
  select * into v_session from public._session(p_token);
  if v_session.member_id is null then
    raise exception 'session_expired';
  end if;

  if p_type not in ('bauble','star','bell','snowflake','bow','candy','gift','heart','poinsettia','moon') then
    raise exception 'invalid_type';
  end if;
  if p_color not in ('ruby','cherry','gold','sand','ivory','forest') then
    raise exception 'invalid_color';
  end if;

  v_message := btrim(coalesce(p_message, ''));
  if char_length(v_message) > 280 then
    raise exception 'message_too_long';
  end if;

  if exists (select 1 from public.ornaments where member_id = v_session.member_id) then
    raise exception 'already_participating';
  end if;

  select count(*) into v_count from public.ornaments;
  if v_count >= 168 then
    raise exception 'tree_full';
  end if;

  v_remaining := v_count;
  loop
    v_capacity := v_row + 2;
    exit when v_remaining < v_capacity;
    v_remaining := v_remaining - v_capacity;
    v_row := v_row + 1;
    if v_row > 16 then
      raise exception 'tree_full';
    end if;
  end loop;

  v_slot := v_remaining;
  v_capacity := v_row + 2;
  v_y := 24 + (v_row - 1) * (62.0 / 15.0);
  v_half := 44 * ((v_y - 8) / 80);
  v_cell := (2 * v_half) / v_capacity;

  v_hash := abs(hashtext(v_session.member_id::text || ':' || v_count::text));
  v_x := 50 - v_half + (v_slot + 0.5) * v_cell + (((v_hash % 1000)::numeric / 1000.0) - 0.5) * v_cell * 0.32;

  v_hash := abs(hashtext(v_session.member_id::text || ':' || v_count::text || ':y'));
  v_y := v_y + (((v_hash % 1000)::numeric / 1000.0) - 0.5) * 1.1;

  v_hash := abs(hashtext(v_session.member_id::text || ':' || v_count::text || ':r'));
  v_rotation := (((v_hash % 2000)::numeric / 1000.0) - 1.0) * 9;

  v_hash := abs(hashtext(v_session.member_id::text || ':' || v_count::text || ':s'));
  v_scale := 0.9 + (((v_hash % 1000)::numeric / 1000.0) * 0.22);

  v_x := greatest(3, least(97, round(v_x, 2)));
  v_y := greatest(10, least(92, round(v_y, 2)));

  begin
    insert into public.ornaments (member_id, ornament_type, color, message, x, y, rotation, scale)
    values (v_session.member_id, p_type, p_color, v_message, v_x, v_y, round(v_rotation, 2), round(v_scale, 3))
    returning id into v_id;
  exception when unique_violation then
    raise exception 'already_participating';
  end;

  select * into v_ornament from public.ornaments where id = v_id;
  select * into v_member from public.members where id = v_session.member_id;
  return public._ornament_json(v_ornament, v_member);
end;
$$;

create or replace function public.update_my_ornament(
  p_token text,
  p_type text,
  p_color text,
  p_message text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_session record;
  v_member public.members%rowtype;
  v_ornament public.ornaments%rowtype;
  v_message text;
begin
  select * into v_session from public._session(p_token);
  if v_session.member_id is null then
    raise exception 'session_expired';
  end if;

  if p_type not in ('bauble','star','bell','snowflake','bow','candy','gift','heart','poinsettia','moon') then
    raise exception 'invalid_type';
  end if;
  if p_color not in ('ruby','cherry','gold','sand','ivory','forest') then
    raise exception 'invalid_color';
  end if;

  v_message := btrim(coalesce(p_message, ''));
  if char_length(v_message) > 280 then
    raise exception 'message_too_long';
  end if;

  update public.ornaments
  set ornament_type = p_type,
      color = p_color,
      message = v_message,
      updated_at = now()
  where member_id = v_session.member_id
  returning * into v_ornament;

  if v_ornament.id is null then
    raise exception 'not_found';
  end if;

  select * into v_member from public.members where id = v_session.member_id;
  return public._ornament_json(v_ornament, v_member);
end;
$$;

create or replace function public.delete_my_ornament(p_token text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_session record;
begin
  select * into v_session from public._session(p_token);
  if v_session.member_id is null then
    raise exception 'session_expired';
  end if;
  delete from public.ornaments where member_id = v_session.member_id;
  return true;
end;
$$;

create or replace function public.save_my_letter(p_token text, p_message text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_session record;
  v_member public.members%rowtype;
  v_letter public.letters%rowtype;
  v_message text;
begin
  select * into v_session from public._session(p_token);
  if v_session.member_id is null then
    raise exception 'session_expired';
  end if;

  v_message := btrim(coalesce(p_message, ''));
  if char_length(v_message) < 20 then
    raise exception 'letter_too_short';
  end if;
  if char_length(v_message) > 2000 then
    raise exception 'letter_too_long';
  end if;

  insert into public.letters (member_id, message, published)
  values (v_session.member_id, v_message, false)
  on conflict (member_id) do update
    set message = excluded.message,
        updated_at = now()
  returning * into v_letter;

  select * into v_member from public.members where id = v_session.member_id;
  return public._letter_json(v_letter, v_member);
end;
$$;

create or replace function public.delete_my_letter(p_token text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_session record;
begin
  select * into v_session from public._session(p_token);
  if v_session.member_id is null then
    raise exception 'session_expired';
  end if;
  delete from public.letters where member_id = v_session.member_id;
  return true;
end;
$$;

-- ----------------------------------------------------------------------------
-- Photo upload tickets + storage policy helper
-- ----------------------------------------------------------------------------

create or replace function public.create_upload_ticket(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_admin record;
  v_ticket text;
  v_expires timestamptz;
begin
  select * into v_admin from public._admin(p_token, false);

  delete from public.upload_tickets where expires_at < now();

  v_ticket := encode(gen_random_bytes(24), 'hex');
  v_expires := now() + interval '30 minutes';

  insert into public.upload_tickets (member_id, token_hash, expires_at)
  values (v_admin.member_id, public._sha256(v_ticket), v_expires);

  return jsonb_build_object(
    'ticket', v_ticket,
    'prefix', 'members/' || v_ticket || '/',
    'expires_at', v_expires
  );
end;
$$;

-- Used by the storage RLS policy. The bucket itself restricts file type and size.
create or replace function public.can_upload_object(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_ticket text;
begin
  if split_part(p_name, '/', 1) <> 'members' then
    return false;
  end if;
  v_ticket := split_part(p_name, '/', 2);
  if v_ticket = '' then
    return false;
  end if;

  return exists (
    select 1
    from public.upload_tickets t
    join public.admin_roles ar on ar.member_id = t.member_id and ar.active = true
    where t.token_hash = public._sha256(v_ticket)
      and t.expires_at > now()
  );
exception when others then
  return false;
end;
$$;

-- ----------------------------------------------------------------------------
-- Administration
-- ----------------------------------------------------------------------------

create or replace function public.admin_dashboard(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_admin record;
  v_total_members integer;
  v_active_members integer;
  v_active_codes integer;
  v_codes_total integer;
  v_profiles integer;
  v_ornaments integer;
  v_participants integer;
  v_letters_total integer;
  v_letters_published integer;
begin
  select * into v_admin from public._admin(p_token, false);

  select count(*) into v_total_members from public.members;
  select count(*) into v_active_members from public.members where active = true;
  select count(*) into v_profiles from public.members where photo_url is not null and btrim(photo_url) <> '';
  select count(*) into v_ornaments from public.ornaments;
  select count(distinct member_id) into v_participants from public.ornaments;
  select count(*) into v_letters_total from public.letters;
  select count(*) into v_letters_published from public.letters where published = true;
  select count(*) into v_codes_total from public.access_codes;
  select count(*) into v_active_codes
  from public.access_codes ac
  join public.members m on m.id = ac.member_id
  where ac.active = true and m.active = true;

  return jsonb_build_object(
    'total_members', v_total_members,
    'active_members', v_active_members,
    'active_codes', v_active_codes,
    'codes_total', v_codes_total,
    'profiles', v_profiles,
    'ornaments', v_ornaments,
    'participants', v_participants,
    'letters_total', v_letters_total,
    'letters_published', v_letters_published,
    'letters_pending', v_letters_total - v_letters_published,
    'tree_capacity', 168,
    'recent_ornaments', coalesce((
      select jsonb_agg(to_jsonb(x))
      from (
        select
          o.id, o.member_id, o.ornament_type, o.color, o.message, o.created_at,
          m.full_name as member_name, m.username as member_username, m.photo_url as member_photo
        from public.ornaments o
        join public.members m on m.id = o.member_id
        order by o.created_at desc
        limit 5
      ) x
    ), '[]'::jsonb),
    'recent_letters', coalesce((
      select jsonb_agg(to_jsonb(x))
      from (
        select
          l.id, l.member_id, l.message, l.published, l.updated_at,
          m.full_name as member_name, m.username as member_username, m.photo_url as member_photo
        from public.letters l
        join public.members m on m.id = l.member_id
        order by l.updated_at desc
        limit 5
      ) x
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.admin_list_members(
  p_token text,
  p_search text default '',
  p_limit integer default 20,
  p_offset integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_admin record;
  v_result jsonb;
begin
  select * into v_admin from public._admin(p_token, false);

  with base as (
    select
      m.id,
      m.full_name,
      m.username,
      m.photo_url,
      m.moment,
      m.description,
      m.active,
      m.created_at,
      m.sort_order,
      (o.member_id is not null) as on_tree,
      o.ornament_type,
      (l.member_id is not null) as has_letter,
      coalesce(l.published, false) as letter_published,
      (ac.member_id is not null) as has_code,
      coalesce(ac.active, false) as code_active,
      ac.code_hint,
      ac.last_used_at as code_last_used_at,
      case when ar.active then ar.role else null end as admin_role,
      count(*) over() as total
    from public.members m
    left join public.ornaments o on o.member_id = m.id
    left join public.letters l on l.member_id = m.id
    left join public.access_codes ac on ac.member_id = m.id
    left join public.admin_roles ar on ar.member_id = m.id
    where (
      btrim(coalesce(p_search, '')) = ''
      or unaccent(m.full_name) ilike '%' || unaccent(btrim(p_search)) || '%'
      or unaccent(coalesce(m.username, '')) ilike '%' || unaccent(btrim(p_search)) || '%'
    )
    order by m.full_name asc
    limit greatest(1, least(coalesce(p_limit, 20), 200))
    offset greatest(0, coalesce(p_offset, 0))
  )
  select jsonb_build_object(
    'items', coalesce(jsonb_agg(to_jsonb(base) - 'total' order by base.full_name), '[]'::jsonb),
    'total', coalesce(max(base.total), 0)
  ) into v_result
  from base;

  return v_result;
end;
$$;

create or replace function public.admin_get_member(p_token text, p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_admin record;
  v_result jsonb;
begin
  select * into v_admin from public._admin(p_token, false);

  select jsonb_build_object(
    'id', m.id,
    'full_name', m.full_name,
    'username', m.username,
    'photo_url', m.photo_url,
    'moment', m.moment,
    'description', m.description,
    'active', m.active,
    'created_at', m.created_at,
    'sort_order', m.sort_order,
    'on_tree', (o.member_id is not null),
    'ornament_type', o.ornament_type,
    'has_letter', (l.member_id is not null),
    'letter_published', coalesce(l.published, false),
    'has_code', (ac.member_id is not null),
    'code_active', coalesce(ac.active, false),
    'code_hint', ac.code_hint,
    'code_last_used_at', ac.last_used_at,
    'admin_role', case when ar.active then ar.role else null end,
    'ornament', case when o.id is null then null else public._ornament_json(o, m) end,
    'letter', case when l.id is null then null else public._letter_json(l, m) end
  ) into v_result
  from public.members m
  left join public.ornaments o on o.member_id = m.id
  left join public.letters l on l.member_id = m.id
  left join public.access_codes ac on ac.member_id = m.id
  left join public.admin_roles ar on ar.member_id = m.id
  where m.id = p_id;

  return v_result;
end;
$$;

create or replace function public.admin_save_member(
  p_token text,
  p_id uuid,
  p_data jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_admin record;
  v_member public.members%rowtype;
  v_target_role text;
  v_name text;
  v_username text;
  v_photo text;
  v_moment text;
  v_description text;
  v_active boolean;
begin
  select * into v_admin from public._admin(p_token, false);

  if p_data is null or jsonb_typeof(p_data) <> 'object' then
    raise exception 'invalid_data';
  end if;

  v_name := btrim(coalesce(p_data ->> 'full_name', ''));
  v_username := nullif(lower(btrim(coalesce(p_data ->> 'username', ''))), '');
  v_photo := nullif(btrim(coalesce(p_data ->> 'photo_url', '')), '');
  v_moment := nullif(btrim(coalesce(p_data ->> 'moment', '')), '');
  v_description := nullif(btrim(coalesce(p_data ->> 'description', '')), '');
  v_active := coalesce((p_data ->> 'active')::boolean, true);

  if char_length(v_name) < 1 or char_length(v_name) > 120 then
    raise exception 'name_required';
  end if;
  if v_username is not null and char_length(v_username) > 40 then
    raise exception 'username_too_long';
  end if;
  if v_photo is not null and char_length(v_photo) > 1200 then
    raise exception 'photo_url_too_long';
  end if;
  if v_moment is not null and char_length(v_moment) > 160 then
    raise exception 'moment_too_long';
  end if;
  if v_description is not null and char_length(v_description) > 600 then
    raise exception 'description_too_long';
  end if;

  if p_id is not null then
    select * into v_member from public.members where id = p_id;
    if v_member.id is null then
      raise exception 'not_found';
    end if;

    select ar.role into v_target_role
    from public.admin_roles ar
    where ar.member_id = p_id and ar.active = true;

    if v_target_role is not null and v_admin.admin_role <> 'owner' then
      raise exception 'forbidden';
    end if;

    begin
      update public.members
      set full_name = v_name,
          username = v_username,
          photo_url = v_photo,
          moment = v_moment,
          description = v_description,
          active = v_active,
          updated_at = now()
      where id = p_id
      returning * into v_member;
    exception when unique_violation then
      raise exception 'username_taken';
    end;

    if not v_active then
      delete from public.member_sessions where member_id = p_id;
    end if;

    return public._member_json(v_member);
  end if;

  begin
    insert into public.members (full_name, username, photo_url, moment, description, active)
    values (v_name, v_username, v_photo, v_moment, v_description, v_active)
    returning * into v_member;
  exception when unique_violation then
    raise exception 'username_taken';
  end;

  return public._member_json(v_member);
end;
$$;

create or replace function public.admin_delete_member(p_token text, p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_admin record;
  v_target public.members%rowtype;
  v_target_role text;
begin
  select * into v_admin from public._admin(p_token, false);

  if p_id = v_admin.member_id then
    raise exception 'cannot_delete_self';
  end if;

  select * into v_target from public.members where id = p_id;
  if v_target.id is null then
    raise exception 'not_found';
  end if;

  select ar.role into v_target_role
  from public.admin_roles ar
  where ar.member_id = p_id and ar.active = true;

  if v_target_role = 'owner' then
    raise exception 'owner_protected';
  end if;
  if v_target_role is not null and v_admin.admin_role <> 'owner' then
    raise exception 'forbidden';
  end if;

  delete from public.members where id = p_id;
  return true;
end;
$$;

create or replace function public.admin_generate_code(p_token text, p_member_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_admin record;
  v_target_role text;
  v_member public.members%rowtype;
begin
  select * into v_admin from public._admin(p_token, false);

  select * into v_member from public.members where id = p_member_id;
  if v_member.id is null then
    raise exception 'not_found';
  end if;

  select ar.role into v_target_role
  from public.admin_roles ar
  where ar.member_id = p_member_id and ar.active = true;

  if v_target_role is not null and v_admin.admin_role <> 'owner' then
    raise exception 'forbidden';
  end if;

  return public._issue_code(p_member_id);
end;
$$;

create or replace function public.admin_set_code_active(
  p_token text,
  p_member_id uuid,
  p_active boolean
)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_admin record;
  v_target_role text;
  v_exists boolean;
begin
  select * into v_admin from public._admin(p_token, false);

  select exists(select 1 from public.access_codes where member_id = p_member_id) into v_exists;
  if not v_exists then
    raise exception 'not_found';
  end if;

  select ar.role into v_target_role
  from public.admin_roles ar
  where ar.member_id = p_member_id and ar.active = true;

  if v_target_role is not null and v_admin.admin_role <> 'owner' then
    raise exception 'forbidden';
  end if;

  update public.access_codes
  set active = p_active
  where member_id = p_member_id;

  if not p_active then
    delete from public.member_sessions where member_id = p_member_id;
  end if;

  return true;
end;
$$;

create or replace function public.admin_generate_missing_codes(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_admin record;
  v_row record;
  v_issued jsonb;
  v_codes jsonb := '[]'::jsonb;
begin
  select * into v_admin from public._admin(p_token, false);

  for v_row in
    select m.id, m.full_name, m.username
    from public.members m
    left join public.access_codes ac on ac.member_id = m.id and ac.active = true
    where ac.member_id is null
    order by m.full_name asc
    limit 500
  loop
    if v_admin.admin_role <> 'owner'
       and exists (select 1 from public.admin_roles ar where ar.member_id = v_row.id and ar.active = true) then
      continue;
    end if;

    v_issued := public._issue_code(v_row.id);
    v_codes := v_codes || jsonb_build_array(jsonb_build_object(
      'member_id', v_row.id,
      'name', v_row.full_name,
      'username', v_row.username,
      'code', v_issued ->> 'code'
    ));
  end loop;

  return jsonb_build_object('codes', v_codes);
end;
$$;

create or replace function public.admin_list_ornaments(
  p_token text,
  p_search text default '',
  p_limit integer default 24,
  p_offset integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_admin record;
  v_result jsonb;
begin
  select * into v_admin from public._admin(p_token, false);

  with base as (
    select
      o.id,
      o.member_id,
      o.ornament_type,
      o.color,
      o.message,
      o.x,
      o.y,
      o.rotation,
      o.scale,
      o.created_at,
      o.updated_at,
      m.full_name as member_name,
      m.username as member_username,
      m.photo_url as member_photo,
      count(*) over() as total
    from public.ornaments o
    join public.members m on m.id = o.member_id
    where (
      btrim(coalesce(p_search, '')) = ''
      or unaccent(m.full_name) ilike '%' || unaccent(btrim(p_search)) || '%'
      or unaccent(coalesce(m.username, '')) ilike '%' || unaccent(btrim(p_search)) || '%'
      or unaccent(o.message) ilike '%' || unaccent(btrim(p_search)) || '%'
      or unaccent(o.ornament_type) ilike '%' || unaccent(btrim(p_search)) || '%'
    )
    order by o.created_at desc
    limit greatest(1, least(coalesce(p_limit, 24), 100))
    offset greatest(0, coalesce(p_offset, 0))
  )
  select jsonb_build_object(
    'items', coalesce(jsonb_agg(to_jsonb(base) - 'total' order by base.created_at desc), '[]'::jsonb),
    'total', coalesce(max(base.total), 0)
  ) into v_result
  from base;

  return v_result;
end;
$$;

create or replace function public.admin_delete_ornament(p_token text, p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_admin record;
begin
  select * into v_admin from public._admin(p_token, false);
  delete from public.ornaments where id = p_id;
  return true;
end;
$$;

create or replace function public.admin_update_star(p_token text, p_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_admin record;
  v_title text;
  v_message text;
  v_value jsonb;
begin
  select * into v_admin from public._admin(p_token, true);

  v_title := btrim(coalesce(p_data ->> 'title', ''));
  v_message := btrim(coalesce(p_data ->> 'message', ''));

  if char_length(v_title) < 1 or char_length(v_title) > 120 then
    raise exception 'invalid_star';
  end if;
  if char_length(v_message) < 1 or char_length(v_message) > 800 then
    raise exception 'invalid_star';
  end if;

  v_value := jsonb_build_object('title', v_title, 'message', v_message);

  insert into public.site_content (key, value, updated_by, updated_at)
  values ('star', v_value, v_admin.member_id, now())
  on conflict (key) do update
    set value = excluded.value,
        updated_by = excluded.updated_by,
        updated_at = now();

  return v_value;
end;
$$;

create or replace function public.admin_list_letters(
  p_token text,
  p_search text default '',
  p_status text default 'all',
  p_limit integer default 20,
  p_offset integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_admin record;
  v_result jsonb;
begin
  select * into v_admin from public._admin(p_token, false);

  if p_status not in ('all', 'published', 'pending') then
    p_status := 'all';
  end if;

  with base as (
    select
      l.id,
      l.member_id,
      l.message,
      l.published,
      l.created_at,
      l.updated_at,
      m.full_name as member_name,
      m.username as member_username,
      m.photo_url as member_photo,
      count(*) over() as total
    from public.letters l
    join public.members m on m.id = l.member_id
    where (
        btrim(coalesce(p_search, '')) = ''
        or unaccent(m.full_name) ilike '%' || unaccent(btrim(p_search)) || '%'
        or unaccent(coalesce(m.username, '')) ilike '%' || unaccent(btrim(p_search)) || '%'
        or unaccent(l.message) ilike '%' || unaccent(btrim(p_search)) || '%'
      )
      and (
        p_status = 'all'
        or (p_status = 'published' and l.published = true)
        or (p_status = 'pending' and l.published = false)
      )
    order by l.updated_at desc
    limit greatest(1, least(coalesce(p_limit, 20), 100))
    offset greatest(0, coalesce(p_offset, 0))
  )
  select jsonb_build_object(
    'items', coalesce(jsonb_agg(to_jsonb(base) - 'total' order by base.updated_at desc), '[]'::jsonb),
    'total', coalesce(max(base.total), 0)
  ) into v_result
  from base;

  return v_result;
end;
$$;

create or replace function public.admin_save_letter(p_token text, p_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_admin record;
  v_id uuid;
  v_member_id uuid;
  v_member public.members%rowtype;
  v_letter public.letters%rowtype;
  v_message text;
  v_published boolean;
begin
  select * into v_admin from public._admin(p_token, false);

  if p_data is null or jsonb_typeof(p_data) <> 'object' then
    raise exception 'invalid_data';
  end if;

  begin
    v_id := nullif(p_data ->> 'id', '')::uuid;
  exception when others then
    v_id := null;
  end;

  begin
    v_member_id := nullif(p_data ->> 'member_id', '')::uuid;
  exception when others then
    v_member_id := null;
  end;

  v_message := btrim(coalesce(p_data ->> 'message', ''));
  v_published := coalesce((p_data ->> 'published')::boolean, false);

  if v_member_id is null then
    raise exception 'member_required';
  end if;
  if char_length(v_message) < 20 then
    raise exception 'letter_too_short';
  end if;
  if char_length(v_message) > 2000 then
    raise exception 'letter_too_long';
  end if;

  select * into v_member from public.members where id = v_member_id;
  if v_member.id is null then
    raise exception 'not_found';
  end if;

  begin
    if v_id is not null then
      update public.letters
      set member_id = v_member_id,
          message = v_message,
          published = v_published,
          updated_at = now()
      where id = v_id
      returning * into v_letter;
      if v_letter.id is null then
        raise exception 'not_found';
      end if;
    else
      insert into public.letters (member_id, message, published)
      values (v_member_id, v_message, v_published)
      on conflict (member_id) do update
        set message = excluded.message,
            published = excluded.published,
            updated_at = now()
      returning * into v_letter;
    end if;
  exception when unique_violation then
    raise exception 'member_has_letter';
  end;

  return public._letter_json(v_letter, v_member);
end;
$$;

create or replace function public.admin_delete_letter(p_token text, p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_admin record;
begin
  select * into v_admin from public._admin(p_token, false);
  delete from public.letters where id = p_id;
  return true;
end;
$$;

create or replace function public.admin_publish_all_letters(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_admin record;
  v_count integer;
begin
  select * into v_admin from public._admin(p_token, false);

  update public.letters
  set published = true,
      updated_at = now()
  where published = false;

  get diagnostics v_count = row_count;
  return jsonb_build_object('published', v_count);
end;
$$;

create or replace function public.admin_save_content(p_token text, p_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_admin record;
  v_key text;
  v_value jsonb;
  v_allowed constant text[] := array['hero', 'sections', 'notice', 'star', 'closing'];
begin
  select * into v_admin from public._admin(p_token, false);

  if p_data is null or jsonb_typeof(p_data) <> 'object' then
    raise exception 'invalid_data';
  end if;

  for v_key in select jsonb_object_keys(p_data) loop
    if not (v_key = any(v_allowed)) then
      raise exception 'invalid_content_key';
    end if;

    v_value := p_data -> v_key;
    if jsonb_typeof(v_value) <> 'object' then
      raise exception 'invalid_content_value';
    end if;
    if char_length(v_value::text) > 60000 then
      raise exception 'content_too_large';
    end if;

    if v_key = 'star' and v_admin.admin_role <> 'owner' then
      raise exception 'owner_only';
    end if;

    insert into public.site_content (key, value, updated_by, updated_at)
    values (v_key, v_value, v_admin.member_id, now())
    on conflict (key) do update
      set value = excluded.value,
          updated_by = excluded.updated_by,
          updated_at = now();
  end loop;

  return (
    select coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
    from public.site_content
  );
end;
$$;

create or replace function public.admin_list_admins(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_admin record;
  v_result jsonb;
begin
  select * into v_admin from public._admin(p_token, false);

  select coalesce(jsonb_agg(to_jsonb(x) order by x.role asc, x.full_name asc), '[]'::jsonb)
  into v_result
  from (
    select
      ar.member_id,
      ar.role,
      ar.created_at as joined_at,
      m.full_name,
      m.username,
      m.photo_url
    from public.admin_roles ar
    join public.members m on m.id = ar.member_id
    where ar.active = true
  ) x;

  return v_result;
end;
$$;

create or replace function public.admin_set_role(
  p_token text,
  p_member_id uuid,
  p_role text
)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_admin record;
  v_member public.members%rowtype;
  v_current_role text;
  v_owner_count integer;
begin
  select * into v_admin from public._admin(p_token, true);

  if p_role not in ('admin', 'owner', 'none') then
    raise exception 'invalid_role';
  end if;

  select * into v_member from public.members where id = p_member_id;
  if v_member.id is null then
    raise exception 'not_found';
  end if;

  select ar.role into v_current_role
  from public.admin_roles ar
  where ar.member_id = p_member_id and ar.active = true;

  select count(*) into v_owner_count
  from public.admin_roles ar
  where ar.role = 'owner' and ar.active = true;

  if v_current_role = 'owner' and p_role <> 'owner' and v_owner_count <= 1 then
    raise exception 'last_owner';
  end if;

  if p_role = 'none' then
    delete from public.admin_roles where member_id = p_member_id;
  else
    insert into public.admin_roles (member_id, role, active)
    values (p_member_id, p_role, true)
    on conflict (member_id) do update
      set role = excluded.role,
          active = true;
  end if;

  return true;
end;
$$;

create or replace function public.admin_import_members(p_token text, p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_admin record;
  v_i integer;
  v_row jsonb;
  v_member public.members%rowtype;
  v_full_name text;
  v_username text;
  v_moment text;
  v_description text;
  v_photo text;
  v_active boolean;
  v_generate boolean;
  v_issued jsonb;
  v_results jsonb := '[]'::jsonb;
begin
  select * into v_admin from public._admin(p_token, false);

  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'invalid_rows';
  end if;
  if jsonb_array_length(p_rows) > 200 then
    raise exception 'too_many_rows';
  end if;

  for v_i in 0..(jsonb_array_length(p_rows) - 1) loop
    v_row := p_rows -> v_i;
    begin
      v_full_name := btrim(coalesce(v_row ->> 'full_name', ''));
      v_username := nullif(lower(btrim(coalesce(v_row ->> 'username', ''))), '');
      v_moment := nullif(btrim(coalesce(v_row ->> 'moment', '')), '');
      v_description := nullif(btrim(coalesce(v_row ->> 'description', '')), '');
      v_photo := nullif(btrim(coalesce(v_row ->> 'photo_url', '')), '');
      v_active := coalesce((v_row ->> 'active')::boolean, true);
      v_generate := coalesce((v_row ->> 'generate_code')::boolean, false);

      if char_length(v_full_name) < 1 then
        raise exception 'name_required';
      end if;
      if v_username is not null and char_length(v_username) > 40 then
        raise exception 'username_too_long';
      end if;

      insert into public.members (full_name, username, moment, description, photo_url, active)
      values (
        left(v_full_name, 120),
        left(v_username, 40),
        left(v_moment, 160),
        left(v_description, 600),
        left(v_photo, 1200),
        v_active
      )
      returning * into v_member;

      v_issued := null;
      if v_generate then
        begin
          v_issued := public._issue_code(v_member.id);
        exception when others then
          v_issued := null;
        end;
      end if;

      v_results := v_results || jsonb_build_array(jsonb_build_object(
        'ok', true,
        'row', v_i + 1,
        'member_id', v_member.id,
        'name', v_member.full_name,
        'username', v_member.username,
        'code', case when v_issued is null then null else v_issued ->> 'code' end
      ));
    exception when unique_violation then
      v_results := v_results || jsonb_build_array(jsonb_build_object(
        'ok', false,
        'row', v_i + 1,
        'error', 'Username already exists'
      ));
    when others then
      v_results := v_results || jsonb_build_array(jsonb_build_object(
        'ok', false,
        'row', v_i + 1,
        'error', sqlerrm
      ));
    end;
  end loop;

  return jsonb_build_object('results', v_results);
end;
$$;

-- ----------------------------------------------------------------------------
-- First owner bootstrap (run through 02_bootstrap_owner.sql)
-- ----------------------------------------------------------------------------

create or replace function public.create_owner(
  p_name text,
  p_username text,
  p_code text
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_username text := nullif(lower(btrim(coalesce(p_username, ''))), '');
  v_normalized text := public._norm_code(p_code);
  v_member public.members%rowtype;
begin
  if char_length(v_name) < 1 then
    raise exception 'El nombre es obligatorio.';
  end if;
  if lower(v_name) in ('your name', 'tu nombre') then
    raise exception 'Reemplaza el nombre de ejemplo en 02_bootstrap_owner.sql.';
  end if;
  if v_username in ('your_username', 'tu_usuario') then
    raise exception 'Reemplaza el nombre de usuario de ejemplo en 02_bootstrap_owner.sql.';
  end if;
  if char_length(v_normalized) < 10 then
    raise exception 'Elige un código de acceso con al menos 10 letras o números.';
  end if;
  if char_length(v_normalized) > 40 then
    raise exception 'Elige un código de acceso con un máximo de 40 letras o números.';
  end if;
  if v_normalized like '%XXXXX%' then
    raise exception 'Reemplaza el código de acceso de ejemplo antes de ejecutar este archivo.';
  end if;
  if exists (select 1 from public.members where lower(username) = v_username) then
    raise exception 'Ese nombre de usuario ya está en uso.';
  end if;

  insert into public.members (full_name, username, active)
  values (v_name, v_username, true)
  returning * into v_member;

  insert into public.access_codes (member_id, code_hash, lookup_hash, code_hint, active)
  values (
    v_member.id,
    crypt(v_normalized, gen_salt('bf', 8)),
    public._sha256(v_normalized),
    'FIRE-•••••-' || right(v_normalized, 4),
    true
  );

  insert into public.admin_roles (member_id, role, active)
  values (v_member.id, 'owner', true)
  on conflict (member_id) do update set role = 'owner', active = true;

  return v_member.id;
end;
$$;

-- ----------------------------------------------------------------------------
-- Storage bucket
-- ----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'fire-space-media',
  'fire-space-media',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = true,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "Fire Space public media read" on storage.objects;
create policy "Fire Space public media read"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'fire-space-media');

drop policy if exists "Fire Space admin media upload" on storage.objects;
create policy "Fire Space admin media upload"
  on storage.objects
  for insert
  to anon, authenticated
  with check (
    bucket_id = 'fire-space-media'
    and public.can_upload_object(name)
  );

-- ----------------------------------------------------------------------------
-- Function permissions
-- ----------------------------------------------------------------------------

revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function public.login_with_code(text) to anon, authenticated;
grant execute on function public.get_session(text) to anon, authenticated;
grant execute on function public.logout(text) to anon, authenticated;
grant execute on function public.get_site_content() to anon, authenticated;
grant execute on function public.list_members(text, integer, integer) to anon, authenticated;
grant execute on function public.get_member(uuid) to anon, authenticated;
grant execute on function public.list_letters(text, integer, integer) to anon, authenticated;
grant execute on function public.get_tree() to anon, authenticated;
grant execute on function public.get_my_workspace(text) to anon, authenticated;
grant execute on function public.place_ornament(text, text, text, text) to anon, authenticated;
grant execute on function public.update_my_ornament(text, text, text, text) to anon, authenticated;
grant execute on function public.delete_my_ornament(text) to anon, authenticated;
grant execute on function public.save_my_letter(text, text) to anon, authenticated;
grant execute on function public.delete_my_letter(text) to anon, authenticated;
grant execute on function public.create_upload_ticket(text) to anon, authenticated;
grant execute on function public.can_upload_object(text) to anon, authenticated;

grant execute on function public.admin_dashboard(text) to anon, authenticated;
grant execute on function public.admin_list_members(text, text, integer, integer) to anon, authenticated;
grant execute on function public.admin_get_member(text, uuid) to anon, authenticated;
grant execute on function public.admin_save_member(text, uuid, jsonb) to anon, authenticated;
grant execute on function public.admin_delete_member(text, uuid) to anon, authenticated;
grant execute on function public.admin_generate_code(text, uuid) to anon, authenticated;
grant execute on function public.admin_set_code_active(text, uuid, boolean) to anon, authenticated;
grant execute on function public.admin_generate_missing_codes(text) to anon, authenticated;
grant execute on function public.admin_list_ornaments(text, text, integer, integer) to anon, authenticated;
grant execute on function public.admin_delete_ornament(text, uuid) to anon, authenticated;
grant execute on function public.admin_update_star(text, jsonb) to anon, authenticated;
grant execute on function public.admin_list_letters(text, text, text, integer, integer) to anon, authenticated;
grant execute on function public.admin_save_letter(text, jsonb) to anon, authenticated;
grant execute on function public.admin_delete_letter(text, uuid) to anon, authenticated;
grant execute on function public.admin_publish_all_letters(text) to anon, authenticated;
grant execute on function public.admin_save_content(text, jsonb) to anon, authenticated;
grant execute on function public.admin_list_admins(text) to anon, authenticated;
grant execute on function public.admin_set_role(text, uuid, text) to anon, authenticated;
grant execute on function public.admin_import_members(text, jsonb) to anon, authenticated;

-- The owner bootstrap is intentionally NOT exposed through the API.
-- Run 02_bootstrap_owner.sql from the SQL editor as the project owner.
grant execute on function public.create_owner(text, text, text) to service_role;

comment on table public.members is 'Fire Space members. Public reads happen through list_members/get_member only.';
comment on table public.access_codes is 'Bcrypt-hashed personal access codes. Never exposed through the API.';
comment on table public.member_sessions is 'Opaque session tokens stored as SHA-256 hashes.';
comment on table public.ornaments is 'One shared ornament per member, with a server-computed tree position.';
comment on table public.letters is 'One special letter per member. Published letters appear on the public wall.';
comment on table public.site_content is 'Editable page copy. The star key is owner-only.';
