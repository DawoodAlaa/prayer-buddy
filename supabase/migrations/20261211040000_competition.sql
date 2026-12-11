-- Competition: the partner can see my wird page counts, and (only if I allow) how many times I gave sadaqa.
alter table public.profiles add column share_sadaqa boolean not null default false;

create policy "wird_logs: partner reads" on public.wird_logs for select
  using (user_id = public.partner_of(auth.uid()));

-- Partner's sadaqa as dates only (no titles, no amounts). One row (null, false) when they keep it private.
create or replace function public.partner_sadaqa(since date)
returns table (period date, shared boolean)
language plpgsql stable security definer set search_path = public as $$
declare pid uuid := partner_of(auth.uid());
begin
  if pid is null then return; end if;
  if not (select share_sadaqa from profiles where id = pid) then
    return query select null::date, false; return;
  end if;
  return query select l.period, true from sadaqa_logs l where l.user_id = pid and l.period >= since;
end $$;
grant execute on function public.partner_sadaqa(date) to authenticated;
