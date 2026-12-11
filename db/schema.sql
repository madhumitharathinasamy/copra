-- ============================================================================
-- Copra (CocoShell Pro) - Phase 1 Database Schema & Row Level Security
-- ============================================================================
-- Execute this script in the Supabase SQL Editor.
--
-- Security model:
--   * anon    : No access to public.profiles (revoked + no RLS policies).
--   * pending : New signups default to status = 'pending' and role = NULL.
--               Pending (and rejected) users can only read their own profile
--               to render an approval-waiting gate; they cannot mutate data
--               or view other users.
--   * staff   : Approved staff can read their own profile and update only
--               non-privileged fields (e.g. full_name).
--   * father  : Approved executive read-only access (can view all profiles
--               and approved operational data; cannot approve users or mutate
--               roles/statuses).
--   * admin   : Approved administrator access (can view all profiles and
--               approve/reject users or assign roles).
-- ============================================================================

-- 1. Profiles table linked 1:1 to auth.users
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  role text check (role is null or role in ('admin', 'father', 'staff')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

comment on table public.profiles is
  'User profiles linked to auth.users with admin-gated approval and role assignment.';

create index if not exists profiles_status_idx on public.profiles (status);
create index if not exists profiles_role_idx on public.profiles (role);

-- 2. Keep updated_at current automatically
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
begin
  insert into public.profiles (id, email, full_name, role, status)
  values (
    new.id,
    coalesce(new.email, ''),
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
    where id = auth.uid()
      and status = 'approved'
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
    where id = auth.uid()
      and status = 'approved'
      and role = target_role
  );
$$;

revoke all on function public.current_user_is_approved() from public, anon;
grant execute on function public.current_user_is_approved() to authenticated;

revoke all on function public.current_user_has_role(text) from public, anon;
grant execute on function public.current_user_has_role(text) to authenticated;

-- 5. Defense-in-depth trigger preventing non-admins from altering privileged columns
-- Direct SQL Editor / service_role calls have auth.uid() IS NULL and remain allowed
-- so the first admin can be bootstrapped safely.
create or replace function public.protect_profile_privilege_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.current_user_has_role('admin') then
    if new.id is distinct from old.id
       or new.email is distinct from old.email
       or new.role is distinct from old.role
       or new.status is distinct from old.status then
      raise exception 'Only approved admins may modify id, email, role, or status.';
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

-- 6. Table grants & Row Level Security
alter table public.profiles enable row level security;

-- Deny all direct privileges for public/anon; allow only SELECT/UPDATE for authenticated
revoke all on table public.profiles from public, anon, authenticated;
grant select, update on table public.profiles to authenticated;
grant all on table public.profiles to service_role;

-- Drop existing policies so the schema script can be re-run cleanly
drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_select_father_readonly" on public.profiles;
drop policy if exists "profiles_select_admin" on public.profiles;
drop policy if exists "profiles_update_own_approved_staff" on public.profiles;
drop policy if exists "profiles_update_admin" on public.profiles;

-- Pending, rejected, and staff users can read only their own profile row
create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

-- Father role: approved executive read-only visibility across all profiles
create policy "profiles_select_father_readonly"
  on public.profiles
  for select
  to authenticated
  using (public.current_user_has_role('father'));

-- Admin role: approved admin visibility across all profiles
create policy "profiles_select_admin"
  on public.profiles
  for select
  to authenticated
  using (public.current_user_has_role('admin'));

-- Approved staff can update only their own non-privileged profile fields
-- (pending, rejected, and father remain strictly read-only here)
create policy "profiles_update_own_approved_staff"
  on public.profiles
  for update
  to authenticated
  using (
    auth.uid() = id
    and status = 'approved'
    and role = 'staff'
  )
  with check (
    auth.uid() = id
    and status = 'approved'
    and role = 'staff'
  );

-- Only approved admins can approve/reject users and assign roles
create policy "profiles_update_admin"
  on public.profiles
  for update
  to authenticated
  using (public.current_user_has_role('admin'))
  with check (public.current_user_has_role('admin'));

-- Note:
--   * No INSERT policies exist for anon or authenticated: rows are created solely
--     by the on_auth_user_created trigger on auth.users.
--   * No DELETE policies exist for anon or authenticated: users are soft-rejected
--     via status = 'rejected' or removed via auth.users cascade.
