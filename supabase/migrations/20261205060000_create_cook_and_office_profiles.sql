begin;

create table public.cook_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) <= 100 and display_name ~ '[^[:space:]]'),
  contact_phone text not null check (contact_phone ~ '^[+0-9 ().-]{7,32}$' and length(regexp_replace(contact_phone, '[^0-9]', '', 'g')) >= 7),
  service_area text not null check (char_length(service_area) <= 120 and service_area ~ '[^[:space:]]'),
  whatsapp_number text check (whatsapp_number ~ '^[+0-9 ().-]{7,32}$' and length(regexp_replace(whatsapp_number, '[^0-9]', '', 'g')) >= 7),
  dishes text check (char_length(dishes) <= 500),
  portions_1200 integer check (portions_1200 >= 0),
  portions_1230 integer check (portions_1230 >= 0),
  portions_1300 integer check (portions_1300 >= 0)
);

create table public.office_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  organization_name text not null check (char_length(organization_name) <= 120 and organization_name ~ '[^[:space:]]'),
  contact_name text not null check (char_length(contact_name) <= 100 and contact_name ~ '[^[:space:]]'),
  work_email text not null check (char_length(work_email) <= 254 and work_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  service_area text not null check (char_length(service_area) <= 120 and service_area ~ '[^[:space:]]'),
  contact_phone text check (contact_phone ~ '^[+0-9 ().-]{7,32}$' and length(regexp_replace(contact_phone, '[^0-9]', '', 'g')) >= 7),
  usual_headcount integer check (usual_headcount > 0),
  delivery_notes text check (char_length(delivery_notes) <= 500)
);

alter table public.cook_profiles enable row level security;
alter table public.office_profiles enable row level security;

revoke all on public.cook_profiles, public.office_profiles from public, anon, authenticated;
grant select, insert, update on public.cook_profiles, public.office_profiles to authenticated;

create policy "Read own cook profile" on public.cook_profiles for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Insert own cook profile" on public.cook_profiles for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Update own cook profile" on public.cook_profiles for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Read own office profile" on public.office_profiles for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Insert own office profile" on public.office_profiles for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Update own office profile" on public.office_profiles for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

commit;
