-- عاداتي: quit-habit counters, period (excused days) tracking, recurring sadaqa.

alter table public.profiles
  add column gender text check (gender in ('m','f')),
  add column share_period boolean not null default true;

-- my_partner now also returns gender (wording on the partner's side).
drop function if exists public.my_partner();
create function public.my_partner()
returns table (id uuid, name text, gender text)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.gender from profiles p where p.id = partner_of(auth.uid())
$$;
grant execute on function public.my_partner() to authenticated;

-- ---------- quit-habit counters ----------
create table public.habits (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles on delete cascade,
  name       text not null check (char_length(name) between 1 and 40),
  started_at timestamptz not null default now(),   -- reset on relapse
  best_days  int not null default 0,
  shared     boolean not null default true,         -- partner can see it
  created_at timestamptz not null default now()
);
create index habits_user on public.habits(user_id);
alter table public.habits enable row level security;
create policy "habits: mine" on public.habits for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "habits: partner's shared" on public.habits for select
  using (shared and user_id = public.partner_of(auth.uid()));

-- ---------- period / excused days ----------
create table public.periods (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles on delete cascade,
  start_date date not null,
  end_date   date,
  created_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);
create index periods_user on public.periods(user_id, start_date);
create unique index periods_one_open on public.periods(user_id) where end_date is null;
alter table public.periods enable row level security;
create policy "periods: mine" on public.periods for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
-- The partner only learns "excused today" (dates, nothing else) and only if she allowed it.
create policy "periods: partner if shared" on public.periods for select
  using (user_id = public.partner_of(auth.uid())
         and exists (select 1 from public.profiles p where p.id = periods.user_id and p.share_period));

create or replace function public.is_excused(uid uuid, d date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from periods where user_id = uid and start_date <= d and (end_date is null or end_date >= d))
$$;

-- ---------- recurring sadaqa (private) ----------
create table public.sadaqat (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles on delete cascade,
  title      text not null check (char_length(title) between 1 and 40),
  amount     numeric check (amount is null or amount >= 0),
  frequency  text not null check (frequency in ('daily','weekly','monthly')),
  remind     boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.sadaqa_logs (
  sadaqa_id uuid not null references public.sadaqat on delete cascade,
  user_id   uuid not null references public.profiles on delete cascade,
  period    date not null,   -- the day / the week's Saturday / the 1st of the month
  done_at   timestamptz not null default now(),
  primary key (sadaqa_id, period)
);
alter table public.sadaqat enable row level security;
alter table public.sadaqa_logs enable row level security;
create policy "sadaqat: mine" on public.sadaqat for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "sadaqa_logs: mine" on public.sadaqa_logs for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.sadaqat s where s.id = sadaqa_id and s.user_id = auth.uid()));

-- ---------- Realtime ----------
alter publication supabase_realtime add table public.habits;
alter publication supabase_realtime add table public.periods;
