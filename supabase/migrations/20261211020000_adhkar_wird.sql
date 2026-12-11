-- Adhkar completion (morning / evening / the seven crowns / today's wird) and the Quran wird.

create table public.dhikr_logs (
  user_id uuid not null references public.profiles on delete cascade,
  date    date not null,
  kind    text not null check (kind in ('morning','evening','crowns','wird')),
  done_at timestamptz not null default now(),
  primary key (user_id, date, kind)
);
alter table public.dhikr_logs replica identity full;
alter table public.dhikr_logs enable row level security;
create policy "dhikr: me or partner" on public.dhikr_logs for select
  using (user_id = auth.uid() or user_id = public.partner_of(auth.uid()));
create policy "dhikr: insert me" on public.dhikr_logs for insert with check (user_id = auth.uid());
create policy "dhikr: update me" on public.dhikr_logs for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "dhikr: delete me" on public.dhikr_logs for delete using (user_id = auth.uid());

create table public.wird (
  user_id    uuid primary key references public.profiles on delete cascade,
  goal_pages int not null default 5 check (goal_pages between 1 and 604),
  page       int not null default 1 check (page between 1 and 604),   -- bookmark (Madani mushaf)
  khatmat    int not null default 0 check (khatmat >= 0),
  updated_at timestamptz not null default now()
);
create table public.wird_logs (
  user_id uuid not null references public.profiles on delete cascade,
  date    date not null,
  pages   int not null check (pages >= 0),
  primary key (user_id, date)
);
alter table public.wird enable row level security;
alter table public.wird_logs enable row level security;
create policy "wird: mine" on public.wird for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "wird_logs: mine" on public.wird_logs for all using (user_id = auth.uid()) with check (user_id = auth.uid());

alter publication supabase_realtime add table public.dhikr_logs;
