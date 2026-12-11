-- Partial first/last day of a period (picked from the calendar by long-pressing the start/end day).
alter table public.periods
  add column start_from text check (start_from in ('fajr','dhuhr','asr','maghrib','isha')),  -- first excused prayer on start_date (null = whole day)
  add column end_after  text check (end_after  in ('fajr','dhuhr','asr','maghrib','isha'));  -- last excused prayer on end_date (null = whole day)

-- Per-prayer excuse check. Without a key: the whole day is excused.
create or replace function public.is_excused(uid uuid, d date, k text default null) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  p periods;
  ord constant text[] := array['fajr','dhuhr','asr','maghrib','isha'];
  i int;
begin
  select * into p from periods where user_id = uid and start_date <= d and (end_date is null or end_date >= d) limit 1;
  if not found then return false; end if;
  if k is null then
    return not ((d = p.start_date and p.start_from is not null and p.start_from <> 'fajr')
             or (d = p.end_date and p.end_after is not null and p.end_after <> 'isha'));
  end if;
  k := case k when 's_fajr' then 'fajr' when 'duha' then 'dhuhr' when 's_dhuhr' then 'dhuhr'
              when 's_maghrib' then 'maghrib' when 's_isha' then 'isha' when 'witr' then 'isha' else k end;
  i := array_position(ord, k);
  if d = p.start_date and p.start_from is not null and i < array_position(ord, p.start_from) then return false; end if;
  if d = p.end_date and p.end_after is not null and i > array_position(ord, p.end_after) then return false; end if;
  return true;
end $$;
drop function if exists public.is_excused(uuid, date);
