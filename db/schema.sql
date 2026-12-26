-- ============================================================================
-- Copra (CocoShell Pro) - Phase 1, 2 & 3 Database Schema & Row Level Security
-- ============================================================================
-- Execute this script in the Supabase SQL Editor.
--
-- Security model:
--   * anon       : No direct access to application tables. Can only call narrow
--                  SECURITY DEFINER RPCs for signup availability and username
--                  login lookup.
--   * pending    : New signups default to status = 'pending' and role = NULL.
--                  Pending (and rejected) users can only read their own profile
--                  to render an approval-waiting gate.
--   * father     : Approved executive read-only access (Dashboard + Incoming
--                  Lots only; read-only profiles/lots; blocked from settings).
--   * worker     : Approved worker access (Odaiyal page only; no prices/rates/P&L).
--   * staff      : Approved staff access (Dashboard, Incoming Lots, Odaiyal, User Settings).
--   * management : Approved operations management access (Dashboard, Incoming
--                  Lots, Management Settings, User Settings).
--   * admin      : Full administrator access (all sections, user approvals,
--                  role assignments, and system-wide Admin Settings).
-- ============================================================================

-- 1. Profiles table linked 1:1 to auth.users
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text,
  email text not null,
  full_name text,
  role text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- Idempotent column addition when upgrading from Phase 1
alter table public.profiles
  add column if not exists username text;

comment on table public.profiles is
  'User profiles linked to auth.users with unique username, admin-gated approval, and role assignment.';

-- Idempotent role constraint supporting admin, father, management, staff, and worker
do $$
declare
  c_name text;
begin
  for c_name in
    select conname
    from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%role%'
  loop
    execute format('alter table public.profiles drop constraint if exists %I', c_name);
  end loop;

  alter table public.profiles
    add constraint profiles_role_chk
    check (role is null or role in ('admin', 'father', 'management', 'staff', 'worker'));
end $$;

-- Idempotent format constraint for username (3-32 chars: a-z, 0-9, _, ., -)
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_username_format_chk'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_username_format_chk
      check (username is null or username ~ '^[a-z0-9_.-]{3,32}$');
  end if;
end $$;

create index if not exists profiles_status_idx on public.profiles (status);
create index if not exists profiles_role_idx on public.profiles (role);
create unique index if not exists profiles_username_lower_uidx
  on public.profiles (lower(username))
  where username is not null;
create unique index if not exists profiles_email_lower_uidx
  on public.profiles (lower(email));

-- 2. Shared updated_at trigger function
create or replace function public.set_profiles_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row
  execute function public.set_profiles_updated_at();

-- 3. New-user signup trigger
-- Always forces status = 'pending' and role = NULL regardless of any metadata
-- supplied by the client during signup.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_username text;
  normalized_email text;
begin
  normalized_username := nullif(lower(trim(coalesce(new.raw_user_meta_data ->> 'username', ''))), '');
  normalized_email := lower(trim(coalesce(new.email, '')));

  insert into public.profiles (id, username, email, full_name, role, status)
  values (
    new.id,
    normalized_username,
    normalized_email,
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), ''),
    null,
    'pending'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- 4. Security-definer helpers for RLS (avoids recursive policy lookups)
create or replace function public.current_user_is_approved()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and status = 'approved'
      and role is not null
  );
$$;

create or replace function public.current_user_has_role(target_role text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and status = 'approved'
      and role = target_role
  );
$$;

revoke all on function public.current_user_is_approved() from public, anon;
grant execute on function public.current_user_is_approved() to authenticated;

revoke all on function public.current_user_has_role(text) from public, anon;
grant execute on function public.current_user_has_role(text) to authenticated;

-- 5. Narrow Phase 2 auth RPCs (preserve strict anon denial on public.profiles)
create or replace function public.check_signup_availability(
  p_username text,
  p_email text
)
returns table (
  username_available boolean,
  email_available boolean
)
language sql
stable
security definer
set search_path = public, auth
as $$
  select
    not exists (
      select 1
      from public.profiles p
      where p.username is not null
        and lower(p.username) = lower(trim(coalesce(p_username, '')))
    ) as username_available,
    not exists (
      select 1
      from public.profiles p
      where lower(p.email) = lower(trim(coalesce(p_email, '')))
    )
    and not exists (
      select 1
      from auth.users u
      where lower(coalesce(u.email, '')) = lower(trim(coalesce(p_email, '')))
    ) as email_available;
$$;

create or replace function public.resolve_login_email(p_identifier text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select p.email
  from public.profiles p
  where lower(p.username) = lower(trim(coalesce(p_identifier, '')))
     or lower(p.email) = lower(trim(coalesce(p_identifier, '')))
  limit 1;
$$;

revoke all on function public.check_signup_availability(text, text) from public;
grant execute on function public.check_signup_availability(text, text) to anon, authenticated;

revoke all on function public.resolve_login_email(text) from public;
grant execute on function public.resolve_login_email(text) to anon, authenticated;

-- Allows an approved admin to mark an approved user's auth.users email as confirmed
-- so admin-approved accounts can sign in immediately even when email confirmation is on.
create or replace function public.admin_confirm_user_email(p_target_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not public.current_user_has_role('admin') then
    raise exception 'Unauthorized: only approved admins can confirm user emails.';
  end if;

  update auth.users
  set email_confirmed_at = coalesce(email_confirmed_at, timezone('utc', now()))
  where id = p_target_user_id
    and email_confirmed_at is null;

  return found;
end;
$$;

revoke all on function public.admin_confirm_user_email(uuid) from public, anon;
grant execute on function public.admin_confirm_user_email(uuid) to authenticated;

-- Backfill email confirmation for users already marked approved in public.profiles
update auth.users u
set email_confirmed_at = coalesce(u.email_confirmed_at, timezone('utc', now()))
from public.profiles p
where p.id = u.id
  and p.status = 'approved'
  and u.email_confirmed_at is null;

-- 6. Defense-in-depth trigger preventing non-admins from altering privileged columns
create or replace function public.protect_profile_privilege_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.current_user_has_role('admin') then
    if new.id is distinct from old.id
       or new.username is distinct from old.username
       or new.email is distinct from old.email
       or new.role is distinct from old.role
       or new.status is distinct from old.status then
      raise exception 'Only approved admins may modify id, username, email, role, or status.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_profiles_protect_privileges on public.profiles;
create trigger trg_profiles_protect_privileges
  before update on public.profiles
  for each row
  execute function public.protect_profile_privilege_columns();

-- 7. Profiles grants & RLS
alter table public.profiles enable row level security;

revoke all on table public.profiles from public, anon, authenticated;
grant select, update on table public.profiles to authenticated;
grant all on table public.profiles to service_role;

drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_select_father_readonly" on public.profiles;
drop policy if exists "profiles_select_admin" on public.profiles;
drop policy if exists "profiles_update_own_approved_staff" on public.profiles;
drop policy if exists "profiles_update_own_approved_non_father" on public.profiles;
drop policy if exists "profiles_update_admin" on public.profiles;

-- Pending, rejected, staff, and management users can read their own profile
create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

-- Father role: approved executive read-only visibility across all profiles
create policy "profiles_select_father_readonly"
  on public.profiles
  for select
  to authenticated
  using ((select public.current_user_has_role('father')));

-- Admin role: approved admin visibility across all profiles
create policy "profiles_select_admin"
  on public.profiles
  for select
  to authenticated
  using ((select public.current_user_has_role('admin')));

-- Approved management and staff can update only their own non-privileged fields
create policy "profiles_update_own_approved_non_father"
  on public.profiles
  for update
  to authenticated
  using (
    (select auth.uid()) = id
    and status = 'approved'
    and role in ('management', 'staff')
  )
  with check (
    (select auth.uid()) = id
    and status = 'approved'
    and role in ('management', 'staff')
  );

-- Only approved admins can approve/reject users and assign roles
create policy "profiles_update_admin"
  on public.profiles
  for update
  to authenticated
  using ((select public.current_user_has_role('admin')))
  with check ((select public.current_user_has_role('admin')));

-- ============================================================================
-- 8. Phase 3 Settings & Operational Tables
-- ============================================================================

-- 8a. System-wide Admin Settings (admin only)
create table if not exists public.admin_settings (
  id smallint primary key default 1 check (id = 1),
  default_labor_rate numeric(12,2) not null default 0 check (default_labor_rate >= 0),
  default_transport_rate numeric(12,2) not null default 0 check (default_transport_rate >= 0),
  default_copra_rate numeric(12,2) not null default 0 check (default_copra_rate >= 0),
  default_shell_rate numeric(12,2) not null default 0 check (default_shell_rate >= 0),
  vettal_rate_per_1000 numeric(12,2) not null default 1.00 check (vettal_rate_per_1000 >= 0),
  uri_aal_rate_per_1000 numeric(12,2) not null default 1.02 check (uri_aal_rate_per_1000 >= 0),
  driver_fee numeric(12,2) not null default 200 check (driver_fee >= 0),
  eathu_kooli_rate_per_1000 numeric(12,2) not null default 0.27 check (eathu_kooli_rate_per_1000 >= 0),
  odai_aal_rate_per_1000 numeric(12,2) not null default 0.40 check (odai_aal_rate_per_1000 >= 0),
  default_husk_rate numeric(12,2) not null default 0 check (default_husk_rate >= 0),
  default_ice_cream_shell_price numeric(12,2) not null default 8.00 check (default_ice_cream_shell_price >= 0),
  default_reference_copra_rate numeric(12,2) not null default 144.00 check (default_reference_copra_rate >= 0),
  default_settlement_copra_rate numeric(12,2) not null default 140.00 check (default_settlement_copra_rate >= 0),
  branch_name text not null default 'Main Yard',
  require_dual_approval boolean not null default false,
  allow_manual_rate_override boolean not null default true,
  system_notes text,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.admin_settings
  add column if not exists vettal_rate_per_1000 numeric(12,2) not null default 1.00,
  add column if not exists uri_aal_rate_per_1000 numeric(12,2) not null default 1.02,
  add column if not exists driver_fee numeric(12,2) not null default 200,
  add column if not exists eathu_kooli_rate_per_1000 numeric(12,2) not null default 0.27,
  add column if not exists odai_aal_rate_per_1000 numeric(12,2) not null default 0.40,
  add column if not exists default_husk_rate numeric(12,2) not null default 0,
  add column if not exists default_ice_cream_shell_price numeric(12,2) not null default 8.00,
  add column if not exists default_reference_copra_rate numeric(12,2) not null default 144.00,
  add column if not exists default_settlement_copra_rate numeric(12,2) not null default 140.00;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'admin_settings_vettal_nonneg_chk' and conrelid = 'public.admin_settings'::regclass) then
    alter table public.admin_settings add constraint admin_settings_vettal_nonneg_chk check (vettal_rate_per_1000 >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'admin_settings_uri_aal_nonneg_chk' and conrelid = 'public.admin_settings'::regclass) then
    alter table public.admin_settings add constraint admin_settings_uri_aal_nonneg_chk check (uri_aal_rate_per_1000 >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'admin_settings_driver_fee_nonneg_chk' and conrelid = 'public.admin_settings'::regclass) then
    alter table public.admin_settings add constraint admin_settings_driver_fee_nonneg_chk check (driver_fee >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'admin_settings_eathu_kooli_nonneg_chk' and conrelid = 'public.admin_settings'::regclass) then
    alter table public.admin_settings add constraint admin_settings_eathu_kooli_nonneg_chk check (eathu_kooli_rate_per_1000 >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'admin_settings_odai_aal_nonneg_chk' and conrelid = 'public.admin_settings'::regclass) then
    alter table public.admin_settings add constraint admin_settings_odai_aal_nonneg_chk check (odai_aal_rate_per_1000 >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'admin_settings_husk_rate_nonneg_chk' and conrelid = 'public.admin_settings'::regclass) then
    alter table public.admin_settings add constraint admin_settings_husk_rate_nonneg_chk check (default_husk_rate >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'admin_settings_ic_shell_price_nonneg_chk' and conrelid = 'public.admin_settings'::regclass) then
    alter table public.admin_settings add constraint admin_settings_ic_shell_price_nonneg_chk check (default_ice_cream_shell_price >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'admin_settings_ref_copra_rate_nonneg_chk' and conrelid = 'public.admin_settings'::regclass) then
    alter table public.admin_settings add constraint admin_settings_ref_copra_rate_nonneg_chk check (default_reference_copra_rate >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'admin_settings_settle_copra_rate_nonneg_chk' and conrelid = 'public.admin_settings'::regclass) then
    alter table public.admin_settings add constraint admin_settings_settle_copra_rate_nonneg_chk check (default_settlement_copra_rate >= 0);
  end if;
end $$;

insert into public.admin_settings (id)
values (1)
on conflict (id) do nothing;

drop trigger if exists trg_admin_settings_updated_at on public.admin_settings;
create trigger trg_admin_settings_updated_at
  before update on public.admin_settings
  for each row
  execute function public.set_profiles_updated_at();

alter table public.admin_settings enable row level security;
revoke all on table public.admin_settings from public, anon, authenticated;
grant select, insert, update on table public.admin_settings to authenticated;
grant all on table public.admin_settings to service_role;

drop policy if exists "admin_settings_select_admin" on public.admin_settings;
drop policy if exists "admin_settings_insert_admin" on public.admin_settings;
drop policy if exists "admin_settings_update_admin" on public.admin_settings;

create policy "admin_settings_select_admin"
  on public.admin_settings
  for select
  to authenticated
  using ((select public.current_user_has_role('admin')));

create policy "admin_settings_insert_admin"
  on public.admin_settings
  for insert
  to authenticated
  with check ((select public.current_user_has_role('admin')));

create policy "admin_settings_update_admin"
  on public.admin_settings
  for update
  to authenticated
  using ((select public.current_user_has_role('admin')))
  with check ((select public.current_user_has_role('admin')));

-- 8b. Management Settings (admin & management only)
create table if not exists public.management_settings (
  id smallint primary key default 1 check (id = 1),
  lot_prefix text not null default 'LOT',
  auto_batch_numbering boolean not null default true,
  default_drying_hours integer not null default 48 check (default_drying_hours >= 0),
  require_moisture_check boolean not null default true,
  voice_entry_enabled boolean not null default false,
  high_contrast_mode boolean not null default false,
  large_touch_targets boolean not null default true,
  ice_cream_cutting_rate numeric(12,2) not null default 1.05 check (ice_cream_cutting_rate >= 0),
  processing_rules text,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.management_settings
  add column if not exists ice_cream_cutting_rate numeric(12,2) not null default 1.05;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'management_settings_ic_cutting_rate_nonneg_chk'
      and conrelid = 'public.management_settings'::regclass
  ) then
    alter table public.management_settings
      add constraint management_settings_ic_cutting_rate_nonneg_chk
      check (ice_cream_cutting_rate >= 0);
  end if;
end $$;

insert into public.management_settings (id)
values (1)
on conflict (id) do nothing;

drop trigger if exists trg_management_settings_updated_at on public.management_settings;
create trigger trg_management_settings_updated_at
  before update on public.management_settings
  for each row
  execute function public.set_profiles_updated_at();

alter table public.management_settings enable row level security;
revoke all on table public.management_settings from public, anon, authenticated;
grant select, insert, update on table public.management_settings to authenticated;
grant all on table public.management_settings to service_role;

drop policy if exists "management_settings_select_mgmt_admin" on public.management_settings;
drop policy if exists "management_settings_insert_mgmt_admin" on public.management_settings;
drop policy if exists "management_settings_update_mgmt_admin" on public.management_settings;

create policy "management_settings_select_mgmt_admin"
  on public.management_settings
  for select
  to authenticated
  using (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
  );

create policy "management_settings_insert_mgmt_admin"
  on public.management_settings
  for insert
  to authenticated
  with check (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
  );

create policy "management_settings_update_mgmt_admin"
  on public.management_settings
  for update
  to authenticated
  using (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
  )
  with check (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
  );

-- 8c. User Settings (own row for approved users)
create table if not exists public.user_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  preferred_language text not null default 'en' check (preferred_language in ('en', 'ta')),
  auto_lock_minutes integer not null default 15 check (auto_lock_minutes between 1 and 240),
  wipe_keys_on_idle boolean not null default true,
  compact_density boolean not null default false,
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_user_settings_updated_at on public.user_settings;
create trigger trg_user_settings_updated_at
  before update on public.user_settings
  for each row
  execute function public.set_profiles_updated_at();

alter table public.user_settings enable row level security;
revoke all on table public.user_settings from public, anon, authenticated;
grant select, insert, update on table public.user_settings to authenticated;
grant all on table public.user_settings to service_role;

drop policy if exists "user_settings_select_own" on public.user_settings;
drop policy if exists "user_settings_insert_own" on public.user_settings;
drop policy if exists "user_settings_update_own" on public.user_settings;

create policy "user_settings_select_own"
  on public.user_settings
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    and (select public.current_user_is_approved())
  );

create policy "user_settings_insert_own"
  on public.user_settings
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (select public.current_user_is_approved())
  );

create policy "user_settings_update_own"
  on public.user_settings
  for update
  to authenticated
  using (
    (select auth.uid()) = user_id
    and (select public.current_user_is_approved())
  )
  with check (
    (select auth.uid()) = user_id
    and (select public.current_user_is_approved())
  );

-- 8d. Incoming Lots (read for all approved roles incl. father; write for admin/management/staff)
create table if not exists public.incoming_lots (
  id bigint generated always as identity primary key,
  delivery_date date not null default current_date,
  supplier_name text not null,
  supplier_name_ta text,
  coconut_count integer not null default 0 check (coconut_count >= 0),
  coconut_weight_kg numeric(12,2) check (coconut_weight_kg is null or coconut_weight_kg >= 0),
  coconut_market_price numeric(12,2) check (coconut_market_price is null or coconut_market_price >= 0),
  lot_status text not null default 'received' check (lot_status in ('received', 'drying', 'processed')),
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now())
);

-- Idempotent migration when upgrading incoming_lots from earlier schema
alter table public.incoming_lots
  add column if not exists delivery_date date not null default current_date,
  add column if not exists supplier_name_ta text,
  add column if not exists coconut_weight_kg numeric(12,2),
  add column if not exists coconut_market_price numeric(12,2),
  drop column if exists moisture_pct,
  drop column if exists lot_code;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'incoming_lots_weight_nonneg_chk'
      and conrelid = 'public.incoming_lots'::regclass
  ) then
    alter table public.incoming_lots
      add constraint incoming_lots_weight_nonneg_chk
      check (coconut_weight_kg is null or coconut_weight_kg >= 0);
  end if;
  if not exists (
    select 1
    from pg_constraint
    where conname = 'incoming_lots_market_price_nonneg_chk'
      and conrelid = 'public.incoming_lots'::regclass
  ) then
    alter table public.incoming_lots
      add constraint incoming_lots_market_price_nonneg_chk
      check (coconut_market_price is null or coconut_market_price >= 0);
  end if;
end $$;

create index if not exists incoming_lots_created_at_idx on public.incoming_lots (created_at desc);
create index if not exists incoming_lots_delivery_date_idx on public.incoming_lots (delivery_date desc, created_at desc);

alter table public.incoming_lots enable row level security;
revoke all on table public.incoming_lots from public, anon, authenticated;
grant select, insert, update, delete on table public.incoming_lots to authenticated;
grant all on table public.incoming_lots to service_role;

drop policy if exists "incoming_lots_select_approved" on public.incoming_lots;
drop policy if exists "incoming_lots_insert_ops" on public.incoming_lots;
drop policy if exists "incoming_lots_update_ops" on public.incoming_lots;
drop policy if exists "incoming_lots_delete_ops" on public.incoming_lots;

create policy "incoming_lots_select_approved"
  on public.incoming_lots
  for select
  to authenticated
  using ((select public.current_user_is_approved()));

create policy "incoming_lots_insert_ops"
  on public.incoming_lots
  for insert
  to authenticated
  with check (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
    or (select public.current_user_has_role('staff'))
  );

create policy "incoming_lots_update_ops"
  on public.incoming_lots
  for update
  to authenticated
  using (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
    or (select public.current_user_has_role('staff'))
  )
  with check (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
    or (select public.current_user_has_role('staff'))
  );

create policy "incoming_lots_delete_ops"
  on public.incoming_lots
  for delete
  to authenticated
  using (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
    or (select public.current_user_has_role('staff'))
  );

-- ============================================================================
-- 9. Phase 5 Client-Side Encryption Keyring & Encrypted Records Vault
-- ============================================================================

-- 9a. Workspace Vault Keyring (stores PBKDF2-wrapped DEK ciphertext only; never plaintext keys)
create table if not exists public.vault_keyrings (
  id smallint primary key default 1 check (id = 1),
  key_version integer not null default 1 check (key_version >= 1),
  kdf_algorithm text not null default 'PBKDF2-SHA256',
  kdf_iterations integer not null default 310000 check (kdf_iterations >= 100000),
  wrapped_dek_passphrase text not null,
  passphrase_iv text not null,
  passphrase_salt text not null,
  wrapped_dek_recovery text not null,
  recovery_iv text not null,
  recovery_salt text not null,
  recovery_key_hint text,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_vault_keyrings_updated_at on public.vault_keyrings;
create trigger trg_vault_keyrings_updated_at
  before update on public.vault_keyrings
  for each row
  execute function public.set_profiles_updated_at();

alter table public.vault_keyrings enable row level security;
revoke all on table public.vault_keyrings from public, anon, authenticated;
grant select, insert, update on table public.vault_keyrings to authenticated;
grant all on table public.vault_keyrings to service_role;

drop policy if exists "vault_keyrings_select_ops" on public.vault_keyrings;
drop policy if exists "vault_keyrings_insert_mgmt_admin" on public.vault_keyrings;
drop policy if exists "vault_keyrings_update_mgmt_admin" on public.vault_keyrings;

create policy "vault_keyrings_select_ops"
  on public.vault_keyrings
  for select
  to authenticated
  using (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
    or (select public.current_user_has_role('staff'))
  );

create policy "vault_keyrings_insert_mgmt_admin"
  on public.vault_keyrings
  for insert
  to authenticated
  with check (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
  );

create policy "vault_keyrings_update_mgmt_admin"
  on public.vault_keyrings
  for update
  to authenticated
  using (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
  )
  with check (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
  );

-- 9b. Encrypted Records (stores ONLY ciphertext, random IV, and encryption metadata)
create table if not exists public.secure_records (
  id bigint generated always as identity primary key,
  lot_id bigint references public.incoming_lots (id) on delete set null,
  ciphertext text not null,
  iv text not null,
  alg text not null default 'AES-GCM-256' check (alg = 'AES-GCM-256'),
  key_version integer not null default 1 check (key_version >= 1),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists secure_records_created_at_idx on public.secure_records (created_at desc);
create index if not exists secure_records_lot_id_idx on public.secure_records (lot_id);

drop trigger if exists trg_secure_records_updated_at on public.secure_records;
create trigger trg_secure_records_updated_at
  before update on public.secure_records
  for each row
  execute function public.set_profiles_updated_at();

alter table public.secure_records enable row level security;
revoke all on table public.secure_records from public, anon, authenticated;
grant select, insert, update, delete on table public.secure_records to authenticated;
grant all on table public.secure_records to service_role;

drop policy if exists "secure_records_select_ops" on public.secure_records;
drop policy if exists "secure_records_insert_ops" on public.secure_records;
drop policy if exists "secure_records_update_ops" on public.secure_records;
drop policy if exists "secure_records_delete_ops" on public.secure_records;

create policy "secure_records_select_ops"
  on public.secure_records
  for select
  to authenticated
  using (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
    or (select public.current_user_has_role('staff'))
  );

create policy "secure_records_insert_ops"
  on public.secure_records
  for insert
  to authenticated
  with check (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
    or (select public.current_user_has_role('staff'))
  );

create policy "secure_records_update_ops"
  on public.secure_records
  for update
  to authenticated
  using (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
    or (select public.current_user_has_role('staff'))
  )
  with check (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
    or (select public.current_user_has_role('staff'))
  );

create policy "secure_records_delete_ops"
  on public.secure_records
  for delete
  to authenticated
  using (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
  );

-- ============================================================================
-- 10. Copra Making Calculator (admin & management only)
-- ============================================================================

-- Narrow RPC allowing admin and management to read Copra Making rate defaults
-- without relaxing admin-only RLS on public.admin_settings.
drop function if exists public.get_copra_making_default_rates();
create or replace function public.get_copra_making_default_rates()
returns table (
  vettal_rate_per_1000 numeric(12,2),
  uri_aal_rate_per_1000 numeric(12,2),
  driver_fee numeric(12,2),
  eathu_kooli_rate_per_1000 numeric(12,2),
  odai_aal_rate_per_1000 numeric(12,2),
  default_copra_rate numeric(12,2),
  default_husk_rate numeric(12,2),
  default_shell_rate numeric(12,2),
  default_ice_cream_shell_price numeric(12,2),
  default_reference_copra_rate numeric(12,2),
  default_settlement_copra_rate numeric(12,2),
  ice_cream_cutting_rate numeric(12,2),
  allow_manual_rate_override boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not (
    public.current_user_has_role('admin')
    or public.current_user_has_role('management')
  ) then
    raise exception 'Unauthorized: Copra Making rates are restricted to admin and management roles.';
  end if;

  return query
  select
    s.vettal_rate_per_1000,
    s.uri_aal_rate_per_1000,
    s.driver_fee,
    s.eathu_kooli_rate_per_1000,
    s.odai_aal_rate_per_1000,
    s.default_copra_rate,
    s.default_husk_rate,
    s.default_shell_rate,
    s.default_ice_cream_shell_price,
    s.default_reference_copra_rate,
    s.default_settlement_copra_rate,
    coalesce(m.ice_cream_cutting_rate, 1.05)::numeric(12,2),
    s.allow_manual_rate_override
  from public.admin_settings s
  left join public.management_settings m on m.id = 1
  where s.id = 1;
end;
$$;

revoke all on function public.get_copra_making_default_rates() from public, anon;
grant execute on function public.get_copra_making_default_rates() to authenticated;

create table if not exists public.copra_making_batches (
  id bigint generated always as identity primary key,
  lot_id bigint not null unique references public.incoming_lots (id) on delete cascade,
  coconut_weight_kg numeric(12,2) not null default 0 check (coconut_weight_kg >= 0),
  coconut_market_price numeric(12,2) not null default 0 check (coconut_market_price >= 0),
  vettal_rate_per_1000 numeric(12,2) not null default 1.00 check (vettal_rate_per_1000 >= 0),
  uri_aal_rate_per_1000 numeric(12,2) not null default 1.02 check (uri_aal_rate_per_1000 >= 0),
  driver_fee numeric(12,2) not null default 200 check (driver_fee >= 0),
  eathu_kooli_rate_per_1000 numeric(12,2) not null default 0.27 check (eathu_kooli_rate_per_1000 >= 0),
  odai_aal_rate_per_1000 numeric(12,2) not null default 0.40 check (odai_aal_rate_per_1000 >= 0),
  other_expenses numeric(14,2) not null default 0 check (other_expenses >= 0),
  husk_count integer not null default 0 check (husk_count >= 0),
  husk_market_price numeric(12,2) not null default 0 check (husk_market_price >= 0),
  shell_weight_kg numeric(12,2) not null default 0 check (shell_weight_kg >= 0),
  shell_market_price numeric(12,2) not null default 0 check (shell_market_price >= 0),
  normal_shell_count integer check (normal_shell_count is null or normal_shell_count >= 0),
  copra_weight_kg numeric(12,2) not null default 0 check (copra_weight_kg >= 0),
  copra_market_price numeric(12,2) not null default 0 check (copra_market_price >= 0),
  total_spend numeric(14,2) not null default 0,
  total_return numeric(14,2) not null default 0,
  copra_percentage numeric(7,2) not null default 0,
  net_profit_loss numeric(14,2) not null default 0,
  is_completed boolean not null default false,
  completed_at timestamptz,
  ice_cream_shell_enabled boolean not null default false,
  ice_cream_coconut_count integer not null default 0 check (ice_cream_coconut_count >= 0),
  remaining_copra_coconuts integer not null default 0 check (remaining_copra_coconuts >= 0),
  selected_shell_count integer not null default 0 check (selected_shell_count >= 0),
  shell_price_per_shell numeric(12,2) not null default 8.00 check (shell_price_per_shell >= 0),
  ice_cream_shell_value numeric(14,2) not null default 0,
  father_copra_weight_kg numeric(12,2) not null default 0 check (father_copra_weight_kg >= 0),
  reference_copra_rate numeric(12,2) not null default 144.00 check (reference_copra_rate >= 0),
  settlement_copra_rate numeric(12,2) not null default 140.00 check (settlement_copra_rate >= 0),
  copra_difference_value numeric(14,2) not null default 0,
  father_normal_shell_weight_kg numeric(12,2) not null default 0 check (father_normal_shell_weight_kg >= 0),
  father_normal_shell_rate numeric(12,2) not null default 0 check (father_normal_shell_rate >= 0),
  father_normal_shell_value numeric(14,2) not null default 0 check (father_normal_shell_value >= 0),
  father_deductions numeric(14,2) not null default 0,
  amount_to_return_to_father numeric(14,2) not null default 0,
  father_profit_loss numeric(14,2) not null default 0,
  ice_cream_extra_expense numeric(14,2) not null default 0 check (ice_cream_extra_expense >= 0),
  ice_cream_cutting_rate numeric(12,2) not null default 1.05 check (ice_cream_cutting_rate >= 0),
  ice_cream_cutting_cost numeric(14,2) not null default 0 check (ice_cream_cutting_cost >= 0),
  ice_cream_copra_return numeric(14,2) not null default 0,
  your_spend numeric(14,2) not null default 0,
  your_return numeric(14,2) not null default 0,
  your_profit_loss numeric(14,2) not null default 0,
  ice_cream_completed boolean not null default false,
  ice_cream_completed_at timestamptz,
  notes text,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.copra_making_batches
  add column if not exists other_expenses numeric(14,2) not null default 0,
  add column if not exists shell_weight_kg numeric(12,2) not null default 0,
  add column if not exists shell_market_price numeric(12,2) not null default 0,
  add column if not exists normal_shell_count integer,
  add column if not exists is_completed boolean not null default false,
  add column if not exists completed_at timestamptz,
  add column if not exists ice_cream_shell_enabled boolean not null default false,
  add column if not exists ice_cream_coconut_count integer not null default 0,
  add column if not exists remaining_copra_coconuts integer not null default 0,
  add column if not exists selected_shell_count integer not null default 0,
  add column if not exists shell_price_per_shell numeric(12,2) not null default 8.00,
  add column if not exists ice_cream_shell_value numeric(14,2) not null default 0,
  add column if not exists father_copra_weight_kg numeric(12,2) not null default 0,
  add column if not exists reference_copra_rate numeric(12,2) not null default 144.00,
  add column if not exists settlement_copra_rate numeric(12,2) not null default 140.00,
  add column if not exists copra_difference_value numeric(14,2) not null default 0,
  add column if not exists father_normal_shell_weight_kg numeric(12,2) not null default 0,
  add column if not exists father_normal_shell_rate numeric(12,2) not null default 0,
  add column if not exists father_normal_shell_value numeric(14,2) not null default 0,
  add column if not exists father_deductions numeric(14,2) not null default 0,
  add column if not exists amount_to_return_to_father numeric(14,2) not null default 0,
  add column if not exists father_profit_loss numeric(14,2) not null default 0,
  add column if not exists ice_cream_extra_expense numeric(14,2) not null default 0,
  add column if not exists ice_cream_cutting_rate numeric(12,2) not null default 1.05,
  add column if not exists ice_cream_cutting_cost numeric(14,2) not null default 0,
  add column if not exists ice_cream_copra_return numeric(14,2) not null default 0,
  add column if not exists your_spend numeric(14,2) not null default 0,
  add column if not exists your_return numeric(14,2) not null default 0,
  add column if not exists your_profit_loss numeric(14,2) not null default 0,
  add column if not exists ice_cream_completed boolean not null default false,
  add column if not exists ice_cream_completed_at timestamptz;

create index if not exists copra_making_batches_completed_idx
  on public.copra_making_batches (is_completed, completed_at desc, updated_at desc);

create index if not exists copra_making_batches_ice_cream_idx
  on public.copra_making_batches (ice_cream_shell_enabled, ice_cream_completed, ice_cream_completed_at desc);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'copra_batches_shell_weight_nonneg_chk'
      and conrelid = 'public.copra_making_batches'::regclass
  ) then
    alter table public.copra_making_batches
      add constraint copra_batches_shell_weight_nonneg_chk
      check (shell_weight_kg >= 0);
  end if;
  if not exists (
    select 1
    from pg_constraint
    where conname = 'copra_batches_shell_price_nonneg_chk'
      and conrelid = 'public.copra_making_batches'::regclass
  ) then
    alter table public.copra_making_batches
      add constraint copra_batches_shell_price_nonneg_chk
      check (shell_market_price >= 0);
  end if;
  if not exists (
    select 1
    from pg_constraint
    where conname = 'copra_batches_father_normal_shell_weight_chk'
      and conrelid = 'public.copra_making_batches'::regclass
  ) then
    alter table public.copra_making_batches
      add constraint copra_batches_father_normal_shell_weight_chk
      check (father_normal_shell_weight_kg >= 0);
  end if;
  if not exists (
    select 1
    from pg_constraint
    where conname = 'copra_batches_father_normal_shell_rate_chk'
      and conrelid = 'public.copra_making_batches'::regclass
  ) then
    alter table public.copra_making_batches
      add constraint copra_batches_father_normal_shell_rate_chk
      check (father_normal_shell_rate >= 0);
  end if;
  if not exists (
    select 1
    from pg_constraint
    where conname = 'copra_batches_normal_shell_count_chk'
      and conrelid = 'public.copra_making_batches'::regclass
  ) then
    alter table public.copra_making_batches
      add constraint copra_batches_normal_shell_count_chk
      check (normal_shell_count is null or normal_shell_count >= 0);
  end if;
  if not exists (
    select 1
    from pg_constraint
    where conname = 'copra_batches_other_expenses_nonneg_chk'
      and conrelid = 'public.copra_making_batches'::regclass
  ) then
    alter table public.copra_making_batches
      add constraint copra_batches_other_expenses_nonneg_chk
      check (other_expenses >= 0);
  end if;
  if not exists (
    select 1
    from pg_constraint
    where conname = 'copra_batches_ic_cutting_rate_nonneg_chk'
      and conrelid = 'public.copra_making_batches'::regclass
  ) then
    alter table public.copra_making_batches
      add constraint copra_batches_ic_cutting_rate_nonneg_chk
      check (ice_cream_cutting_rate >= 0);
  end if;
  if not exists (
    select 1
    from pg_constraint
    where conname = 'copra_batches_ic_cutting_cost_nonneg_chk'
      and conrelid = 'public.copra_making_batches'::regclass
  ) then
    alter table public.copra_making_batches
      add constraint copra_batches_ic_cutting_cost_nonneg_chk
      check (ice_cream_cutting_cost >= 0);
  end if;
end $$;

create index if not exists copra_making_batches_lot_id_idx on public.copra_making_batches (lot_id);

drop trigger if exists trg_copra_making_batches_updated_at on public.copra_making_batches;
create trigger trg_copra_making_batches_updated_at
  before update on public.copra_making_batches
  for each row
  execute function public.set_profiles_updated_at();

alter table public.copra_making_batches enable row level security;
revoke all on table public.copra_making_batches from public, anon, authenticated;
grant select, insert, update, delete on table public.copra_making_batches to authenticated;
grant all on table public.copra_making_batches to service_role;

drop policy if exists "copra_making_select_mgmt_admin" on public.copra_making_batches;
drop policy if exists "copra_making_insert_mgmt_admin" on public.copra_making_batches;
drop policy if exists "copra_making_update_mgmt_admin" on public.copra_making_batches;
drop policy if exists "copra_making_delete_mgmt_admin" on public.copra_making_batches;

create policy "copra_making_select_mgmt_admin"
  on public.copra_making_batches
  for select
  to authenticated
  using (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
  );

create policy "copra_making_insert_mgmt_admin"
  on public.copra_making_batches
  for insert
  to authenticated
  with check (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
  );

create policy "copra_making_update_mgmt_admin"
  on public.copra_making_batches
  for update
  to authenticated
  using (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
  )
  with check (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
  );

create policy "copra_making_delete_mgmt_admin"
  on public.copra_making_batches
  for delete
  to authenticated
  using (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
  );

-- Individual Copra Output Batches per Incoming Lot (1 or many rounds with distinct dates & market prices)
create table if not exists public.copra_output_batches (
  id bigint generated always as identity primary key,
  lot_id bigint not null references public.incoming_lots (id) on delete cascade,
  batch_date date not null default current_date,
  copra_weight_kg numeric(12,2) not null default 0 check (copra_weight_kg >= 0),
  copra_market_price numeric(12,2) not null default 0 check (copra_market_price >= 0),
  is_done boolean not null default false,
  completed_at timestamptz,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now())
);

alter table public.copra_output_batches
  add column if not exists is_done boolean not null default false,
  add column if not exists completed_at timestamptz;

create index if not exists copra_output_batches_lot_id_idx
  on public.copra_output_batches (lot_id, batch_date asc, id asc);
create index if not exists copra_output_batches_done_idx
  on public.copra_output_batches (is_done, completed_at desc, created_at desc);

alter table public.copra_output_batches enable row level security;
revoke all on table public.copra_output_batches from public, anon, authenticated;
grant select, insert, update, delete on table public.copra_output_batches to authenticated;
grant all on table public.copra_output_batches to service_role;

drop policy if exists "copra_output_batches_select_mgmt_admin" on public.copra_output_batches;
drop policy if exists "copra_output_batches_insert_mgmt_admin" on public.copra_output_batches;
drop policy if exists "copra_output_batches_update_mgmt_admin" on public.copra_output_batches;
drop policy if exists "copra_output_batches_delete_mgmt_admin" on public.copra_output_batches;

create policy "copra_output_batches_select_mgmt_admin"
  on public.copra_output_batches
  for select
  to authenticated
  using (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
  );

create policy "copra_output_batches_insert_mgmt_admin"
  on public.copra_output_batches
  for insert
  to authenticated
  with check (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
  );

create policy "copra_output_batches_update_mgmt_admin"
  on public.copra_output_batches
  for update
  to authenticated
  using (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
  )
  with check (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
  );

create policy "copra_output_batches_delete_mgmt_admin"
  on public.copra_output_batches
  for delete
  to authenticated
  using (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
  );

-- Optional cleanup for existing deployments that previously enabled fingerprint lock:
-- drop table if exists public.biometric_challenges;
-- drop table if exists public.user_biometrics;

-- ============================================================================
-- 11. Vettal Workers & Daily Vettal / Odaiyaal Logs (admin, management, staff)
-- ============================================================================

create table if not exists public.vettal_workers (
  id bigint generated always as identity primary key,
  name_en text not null,
  name_ta text,
  is_active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists vettal_workers_name_en_lower_uidx
  on public.vettal_workers (lower(name_en));

drop trigger if exists trg_vettal_workers_updated_at on public.vettal_workers;
create trigger trg_vettal_workers_updated_at
  before update on public.vettal_workers
  for each row
  execute function public.set_profiles_updated_at();

alter table public.vettal_workers enable row level security;
revoke all on table public.vettal_workers from public, anon, authenticated;
grant select, insert, update, delete on table public.vettal_workers to authenticated;
grant all on table public.vettal_workers to service_role;

drop policy if exists "vettal_workers_select_ops" on public.vettal_workers;
drop policy if exists "vettal_workers_insert_ops" on public.vettal_workers;
drop policy if exists "vettal_workers_update_ops" on public.vettal_workers;
drop policy if exists "vettal_workers_delete_ops" on public.vettal_workers;

create policy "vettal_workers_select_ops"
  on public.vettal_workers
  for select
  to authenticated
  using (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
    or (select public.current_user_has_role('staff'))
    or (select public.current_user_has_role('worker'))
  );

create policy "vettal_workers_insert_ops"
  on public.vettal_workers
  for insert
  to authenticated
  with check (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
    or (select public.current_user_has_role('staff'))
  );

create policy "vettal_workers_update_ops"
  on public.vettal_workers
  for update
  to authenticated
  using (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
    or (select public.current_user_has_role('staff'))
  )
  with check (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
    or (select public.current_user_has_role('staff'))
  );

create policy "vettal_workers_delete_ops"
  on public.vettal_workers
  for delete
  to authenticated
  using (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
    or (select public.current_user_has_role('staff'))
  );

create table if not exists public.vettal_entries (
  id bigint generated always as identity primary key,
  lot_id bigint not null references public.incoming_lots (id) on delete cascade,
  work_date date not null default current_date,
  worker_id bigint references public.vettal_workers (id) on delete set null,
  worker_name_en text not null,
  worker_name_ta text,
  work_type text not null check (work_type in ('coconut_cutting', 'coconut_odaiyaal')),
  coconuts_taken integer not null default 0 check (coconuts_taken >= 0),
  count_adjustment integer not null default 0,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists vettal_entries_lot_date_idx
  on public.vettal_entries (lot_id, work_date desc, id desc);

alter table public.vettal_entries enable row level security;
revoke all on table public.vettal_entries from public, anon, authenticated;
grant select, insert, update, delete on table public.vettal_entries to authenticated;
grant all on table public.vettal_entries to service_role;

drop policy if exists "vettal_entries_select_ops" on public.vettal_entries;
drop policy if exists "vettal_entries_insert_ops" on public.vettal_entries;
drop policy if exists "vettal_entries_update_ops" on public.vettal_entries;
drop policy if exists "vettal_entries_delete_ops" on public.vettal_entries;

create policy "vettal_entries_select_ops"
  on public.vettal_entries
  for select
  to authenticated
  using (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
    or (select public.current_user_has_role('staff'))
    or (select public.current_user_has_role('worker'))
  );

create policy "vettal_entries_insert_ops"
  on public.vettal_entries
  for insert
  to authenticated
  with check (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
    or (select public.current_user_has_role('staff'))
    or (select public.current_user_has_role('worker'))
  );

create policy "vettal_entries_update_ops"
  on public.vettal_entries
  for update
  to authenticated
  using (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
    or (select public.current_user_has_role('staff'))
  )
  with check (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
    or (select public.current_user_has_role('staff'))
  );

create policy "vettal_entries_delete_ops"
  on public.vettal_entries
  for delete
  to authenticated
  using (
    (select public.current_user_has_role('admin'))
    or (select public.current_user_has_role('management'))
    or (select public.current_user_has_role('staff'))
  );
