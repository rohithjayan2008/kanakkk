-- Run this entire file in Supabase SQL Editor.
create extension if not exists pgcrypto;
create table if not exists public.profiles(id uuid primary key references auth.users(id) on delete cascade,full_name text not null,username text not null unique check(username=lower(username)),email text not null unique);
create table if not exists public.connections(id uuid primary key default gen_random_uuid(),requester uuid not null references public.profiles(id) on delete cascade,recipient uuid not null references public.profiles(id) on delete cascade,status text not null default 'pending' check(status in('pending','accepted','declined')),created_at timestamptz default now(),unique(requester,recipient),check(requester<>recipient));
create table if not exists public.homes(id uuid primary key default gen_random_uuid(),name text not null,admin_id uuid not null references public.profiles(id),created_at timestamptz default now());
create table if not exists public.home_members(home_id uuid references public.homes(id) on delete cascade,user_id uuid references public.profiles(id) on delete cascade,status text not null default 'pending' check(status in('pending','accepted')),role text not null default 'member' check(role in('admin','member')),primary key(home_id,user_id));
create table if not exists public.home_transactions(id uuid primary key default gen_random_uuid(),home_id uuid references public.homes(id) on delete cascade,created_by uuid references public.profiles(id),kind text not null check(kind in('income','expense')),amount numeric(12,2) not null check(amount>0),reason text not null,created_at timestamptz default now());
create table if not exists public.person_transactions(id uuid primary key default gen_random_uuid(),connection_id uuid references public.connections(id) on delete cascade,created_by uuid references public.profiles(id),direction text not null check(direction in('they_owe_me','i_owe_them')),amount numeric(12,2) not null check(amount>0),reason text not null,created_at timestamptz default now());
create table if not exists public.groups(id uuid primary key default gen_random_uuid(),name text not null,admin_id uuid not null references public.profiles(id),created_at timestamptz default now());
create table if not exists public.group_members(group_id uuid references public.groups(id) on delete cascade,user_id uuid references public.profiles(id) on delete cascade,status text not null default 'pending' check(status in('pending','accepted')),role text not null default 'member',primary key(group_id,user_id));
create table if not exists public.group_bills(id uuid primary key default gen_random_uuid(),group_id uuid references public.groups(id) on delete cascade,created_by uuid references public.profiles(id),title text not null,total numeric(12,2) not null check(total>0),paid_by uuid references public.profiles(id),split_type text not null check(split_type in('equal','separate')),created_at timestamptz default now());
create table if not exists public.bill_shares(bill_id uuid references public.group_bills(id) on delete cascade,user_id uuid references public.profiles(id),amount numeric(12,2) not null check(amount>=0),primary key(bill_id,user_id));
-- Helper functions keep access checks inside Postgres.
create or replace function public.is_home_member(h uuid) returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from home_members where home_id=h and user_id=auth.uid() and status='accepted') $$;
create or replace function public.is_group_member(g uuid) returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from group_members where group_id=g and user_id=auth.uid() and status='accepted') $$;
create or replace function public.is_connection_member(c uuid) returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from connections where id=c and (requester=auth.uid() or recipient=auth.uid()) and status='accepted') $$;
grant execute on function public.is_home_member(uuid),public.is_group_member(uuid),public.is_connection_member(uuid) to authenticated;
-- Enable row level security.
do $$ declare t text; begin foreach t in array array['profiles','connections','homes','home_members','home_transactions','person_transactions','groups','group_members','group_bills','bill_shares'] loop execute format('alter table public.%I enable row level security',t); end loop; end $$;
-- Profiles: authenticated users can look up usernames; only owner can edit their own profile.
create policy "profiles lookup" on public.profiles for select to authenticated using (true);
create policy "profile insert self" on public.profiles for insert to authenticated with check(id=auth.uid());
create policy "profile update self" on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
-- Connection requests and accepted connection records.
create policy "connections visible to participants" on public.connections for select to authenticated using(requester=auth.uid() or recipient=auth.uid());
create policy "send connection request" on public.connections for insert to authenticated with check(requester=auth.uid());
create policy "recipient responds to request" on public.connections for update to authenticated using(recipient=auth.uid()) with check(recipient=auth.uid());
-- Homes and members.
create policy "homes visible to accepted members" on public.homes for select to authenticated using(public.is_home_member(id) or admin_id=auth.uid());
create policy "create own home" on public.homes for insert to authenticated with check(admin_id=auth.uid());
create policy "home admin updates" on public.homes for update to authenticated using(admin_id=auth.uid()) with check(admin_id=auth.uid());
create policy "members visible to household" on public.home_members for select to authenticated using(public.is_home_member(home_id) or user_id=auth.uid());
create policy "home admin invites" on public.home_members for insert to authenticated with check(exists(select 1 from homes where id=home_id and admin_id=auth.uid()));
create policy "member accepts or admin manages" on public.home_members for update to authenticated using(user_id=auth.uid() or exists(select 1 from homes where id=home_id and admin_id=auth.uid())) with check(user_id=auth.uid() or exists(select 1 from homes where id=home_id and admin_id=auth.uid()));
create policy "admin removes household member" on public.home_members for delete to authenticated using(exists(select 1 from homes where id=home_id and admin_id=auth.uid()));
create policy "house transactions members read" on public.home_transactions for select to authenticated using(public.is_home_member(home_id));
create policy "house members add transactions" on public.home_transactions for insert to authenticated with check(public.is_home_member(home_id) and created_by=auth.uid());
-- Personal debt entries are visible only to the two connected people.
create policy "connection participants read transactions" on public.person_transactions for select to authenticated using(public.is_connection_member(connection_id));
create policy "connection participants add transactions" on public.person_transactions for insert to authenticated with check(public.is_connection_member(connection_id) and created_by=auth.uid());
-- Groups.
create policy "groups visible to members" on public.groups for select to authenticated using(public.is_group_member(id) or admin_id=auth.uid());
create policy "create own group" on public.groups for insert to authenticated with check(admin_id=auth.uid());
create policy "group admin updates" on public.groups for update to authenticated using(admin_id=auth.uid()) with check(admin_id=auth.uid());
create policy "group members read" on public.group_members for select to authenticated using(public.is_group_member(group_id) or user_id=auth.uid());
create policy "group admin invites" on public.group_members for insert to authenticated with check(exists(select 1 from groups where id=group_id and admin_id=auth.uid()));
create policy "group accept or admin update" on public.group_members for update to authenticated using(user_id=auth.uid() or exists(select 1 from groups where id=group_id and admin_id=auth.uid())) with check(user_id=auth.uid() or exists(select 1 from groups where id=group_id and admin_id=auth.uid()));
create policy "group admin removes member" on public.group_members for delete to authenticated using(exists(select 1 from groups where id=group_id and admin_id=auth.uid()));
create policy "group bills read" on public.group_bills for select to authenticated using(public.is_group_member(group_id));
create policy "group members add bills" on public.group_bills for insert to authenticated with check(public.is_group_member(group_id) and created_by=auth.uid());
create policy "shares read by group members" on public.bill_shares for select to authenticated using(exists(select 1 from group_bills b where b.id=bill_id and public.is_group_member(b.group_id)));
create policy "group members add shares" on public.bill_shares for insert to authenticated with check(exists(select 1 from group_bills b where b.id=bill_id and public.is_group_member(b.group_id)));

-- Signup trigger and API grants for fresh installs
-- KANAKKK existing-project migration. Run ONCE in Supabase SQL Editor.
-- Keeps RLS enabled. Back up your database before applying.

grant usage on schema public to authenticated;
grant select, insert, update, delete on table
  public.profiles, public.connections, public.homes, public.home_members,
  public.home_transactions, public.person_transactions, public.groups,
  public.group_members, public.group_bills, public.bill_shares
to authenticated;

create or replace function public.kanakkk_handle_new_auth_user()
returns trigger language plpgsql security definer
set search_path = public, pg_temp
as $$
declare v_name text; v_username text;
begin
  v_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name','')), '');
  v_username := lower(trim(coalesce(new.raw_user_meta_data ->> 'username','')));
  if v_name is null then v_name := coalesce(nullif(new.email,''),'KANAKKK user'); end if;
  if v_username = '' then
    v_username := 'user_' || substr(replace(new.id::text,'-',''),1,12);
  end if;
  insert into public.profiles(id,full_name,username,email)
  values(new.id,v_name,v_username,coalesce(new.email,''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists kanakkk_auth_user_profile on auth.users;
create trigger kanakkk_auth_user_profile
after insert on auth.users
for each row execute function public.kanakkk_handle_new_auth_user();

insert into public.profiles(id,full_name,username,email)
select u.id,
       coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'),''),nullif(u.email,''),'KANAKKK user'),
       coalesce(nullif(lower(trim(u.raw_user_meta_data ->> 'username')),''),
                'user_' || substr(replace(u.id::text,'-',''),1,12)),
       coalesce(u.email,'')
from auth.users u
where not exists(select 1 from public.profiles p where p.id=u.id)
on conflict(id) do nothing;

create or replace function public.kanakkk_find_profile_by_username(p_username text)
returns table(id uuid, full_name text, username text)
language sql stable security definer
set search_path = public, pg_temp
as $$
  select p.id,p.full_name,p.username
  from public.profiles p
  where lower(p.username)=lower(trim(p_username))
  limit 1;
$$;
revoke all on function public.kanakkk_find_profile_by_username(text) from public;
grant execute on function public.kanakkk_find_profile_by_username(text) to authenticated;

grant select, insert, update on public.profiles to authenticated;

drop policy if exists "profile insert self" on public.profiles;
create policy "profile insert self" on public.profiles
for insert to authenticated with check(id=auth.uid());

drop policy if exists "profile update self" on public.profiles;
create policy "profile update self" on public.profiles
for update to authenticated using(id=auth.uid()) with check(id=auth.uid());

-- Retains your existing "profiles lookup" SELECT policy and all other RLS policies.
