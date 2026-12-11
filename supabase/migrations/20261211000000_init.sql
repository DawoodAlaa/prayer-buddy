-- رفيق الصلاة — schema, RLS, RPCs, realtime and the reminder scheduler.

-- ---------- helpers ----------
create or replace function public.gen_pair_code() returns text
language plpgsql as $$
declare
  l text := 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  d text := '23456789';
  c text;
begin
  loop
    c := substr(l, 1 + floor(random()*24)::int, 1) || substr(l, 1 + floor(random()*24)::int, 1)
      || substr(d, 1 + floor(random()*8)::int, 1) || '-'
      || substr(d, 1 + floor(random()*8)::int, 1) || substr(d, 1 + floor(random()*8)::int, 1)
      || substr(d, 1 + floor(random()*8)::int, 1);
    exit when not exists (select 1 from public.profiles where pair_code = c);
  end loop;
  return c;
end $$;

-- ---------- tables ----------
create table public.profiles (
  id         uuid primary key references auth.users on delete cascade,
  name       text not null default '' check (char_length(name) <= 24),
  pair_code  text not null unique,
  lat        double precision,
  lng        double precision,
  tz         text not null default 'Africa/Cairo',
  created_at timestamptz not null default now()
);

create table public.pairs (
  user_a     uuid not null references public.profiles on delete cascade,
  user_b     uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a <> user_b)
);
create unique index pairs_a on public.pairs(user_a);
create unique index pairs_b on public.pairs(user_b);

create table public.prayer_logs (
  user_id uuid not null references public.profiles on delete cascade,
  date    date not null,
  key     text not null check (key in ('fajr','dhuhr','asr','maghrib','isha','s_fajr','duha','s_dhuhr','s_maghrib','s_isha','witr')),
  done_at timestamptz not null default now(),
  primary key (user_id, date, key)
);
alter table public.prayer_logs replica identity full;   -- so Realtime DELETE events carry user_id/date/key

-- How I remind my partner (one row per user).
create table public.reminder_rules (
  from_user  uuid primary key references public.profiles on delete cascade,
  prayer_key text not null default 'all' check (prayer_key in ('all','fajr','dhuhr','asr','maghrib','isha')),
  method     smallint not null default 0 check (method between 0 and 3),
  -- 0 now (one-off, nothing scheduled) · 1 ten minutes before · 2 at adhan · 3 repeat until marked
  motivate   boolean not null default true,
  adhkar     boolean not null default false,
  updated_at timestamptz not null default now()
);

-- Every reminder that was sent. token = capability for the notification's action buttons.
create table public.reminders (
  id         bigint generated always as identity primary key,
  from_user  uuid references public.profiles on delete cascade,
  to_user    uuid not null references public.profiles on delete cascade,
  prayer_key text,
  date       date,
  method     smallint not null default 0,
  kind       text not null default 'manual',  -- manual | rule | motivate | snooze
  token      uuid not null default gen_random_uuid() unique,
  created_at timestamptz not null default now()
);
create index reminders_dedupe on public.reminders(to_user, kind, prayer_key, date);

-- Pushes to send later (snooze "فكّرني بعد ١٠ دقايق").
create table public.scheduled_pushes (
  id         bigint generated always as identity primary key,
  to_user    uuid not null references public.profiles on delete cascade,
  from_user  uuid references public.profiles on delete cascade,
  prayer_key text,
  date       date,
  send_at    timestamptz not null,
  sent_at    timestamptz
);
create index scheduled_pushes_due on public.scheduled_pushes(send_at) where sent_at is null;

create table public.push_subscriptions (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references public.profiles on delete cascade,
  endpoint     text not null unique,
  subscription jsonb not null,
  created_at   timestamptz not null default now()
);

-- ---------- partner helper ----------
create or replace function public.partner_of(uid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select case when user_a = uid then user_b else user_a end
  from pairs where user_a = uid or user_b = uid limit 1
$$;

-- ---------- RLS ----------
alter table public.profiles           enable row level security;
alter table public.pairs              enable row level security;
alter table public.prayer_logs        enable row level security;
alter table public.reminder_rules     enable row level security;
alter table public.reminders          enable row level security;
alter table public.scheduled_pushes   enable row level security;
alter table public.push_subscriptions enable row level security;

create policy "profiles: me or partner" on public.profiles for select
  using (id = auth.uid() or id = public.partner_of(auth.uid()));
create policy "profiles: update me" on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

create policy "pairs: mine" on public.pairs for select
  using (auth.uid() in (user_a, user_b));

create policy "logs: me or partner" on public.prayer_logs for select
  using (user_id = auth.uid() or user_id = public.partner_of(auth.uid()));
create policy "logs: insert me" on public.prayer_logs for insert with check (user_id = auth.uid());
create policy "logs: update me" on public.prayer_logs for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "logs: delete me" on public.prayer_logs for delete using (user_id = auth.uid());

create policy "rules: read mine or partner's" on public.reminder_rules for select
  using (from_user = auth.uid() or from_user = public.partner_of(auth.uid()));
create policy "rules: write mine" on public.reminder_rules for insert with check (from_user = auth.uid());
create policy "rules: update mine" on public.reminder_rules for update using (from_user = auth.uid()) with check (from_user = auth.uid());

create policy "reminders: involved" on public.reminders for select
  using (auth.uid() in (from_user, to_user));

create policy "push: mine" on public.push_subscriptions for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
-- scheduled_pushes: service role only (no policies).

-- ---------- RPCs ----------
create or replace function public.ensure_profile(p_lat double precision, p_lng double precision, p_tz text)
returns public.profiles
language plpgsql security definer set search_path = public as $$
declare r profiles;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  insert into profiles(id, pair_code, lat, lng, tz)
  values (auth.uid(), gen_pair_code(), p_lat, p_lng, coalesce(p_tz, 'Africa/Cairo'))
  on conflict (id) do update set lat = excluded.lat, lng = excluded.lng, tz = excluded.tz
  returning * into r;
  return r;
end $$;

create or replace function public.my_partner()
returns table (id uuid, name text)
language sql stable security definer set search_path = public as $$
  select p.id, p.name from profiles p where p.id = partner_of(auth.uid())
$$;

create or replace function public.link_partner(p_code text)
returns table (id uuid, name text)
language plpgsql security definer set search_path = public as $$
declare other profiles;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into other from profiles
   where replace(pair_code, '-', '') = replace(upper(trim(p_code)), '-', '');
  if not found then raise exception 'not_found'; end if;
  if other.id = auth.uid() then raise exception 'self'; end if;
  if partner_of(other.id) = auth.uid() then return query select other.id, other.name; return; end if;
  if partner_of(auth.uid()) is not null or partner_of(other.id) is not null then raise exception 'already_paired'; end if;
  insert into pairs(user_a, user_b) values (auth.uid(), other.id);
  return query select other.id, other.name;
end $$;

grant execute on function public.ensure_profile(double precision, double precision, text) to authenticated;
grant execute on function public.my_partner() to authenticated;
grant execute on function public.link_partner(text) to authenticated;

-- ---------- Realtime ----------
alter publication supabase_realtime add table public.prayer_logs;
alter publication supabase_realtime add table public.pairs;

-- ---------- Scheduler ----------
-- Every minute, call the `dispatch` Edge Function (rule-based reminders, snoozes, daily message).
-- Requires the pg_cron + pg_net extensions and two Vault secrets: project_url and service_role_key
-- (see README). Run this block after `supabase secrets` / Vault are set.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('prayer-buddy-dispatch', '* * * * *', $$
  select net.http_post(
    url     := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/dispatch',
    headers := jsonb_build_object('Content-Type', 'application/json',
               'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')),
    body    := '{}'::jsonb
  );
$$);
