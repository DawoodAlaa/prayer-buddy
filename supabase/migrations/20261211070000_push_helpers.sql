-- Save this device's push subscription for the signed-in user (moves it if the device belonged to another account).
create or replace function public.save_push_subscription(p_endpoint text, p_sub jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  insert into push_subscriptions(user_id, endpoint, subscription)
  values (auth.uid(), p_endpoint, p_sub)
  on conflict (endpoint) do update set user_id = excluded.user_id, subscription = excluded.subscription, created_at = now();
end $$;
grant execute on function public.save_push_subscription(text, jsonb) to authenticated;

-- Whether my partner can receive notifications (no details about their devices).
create or replace function public.partner_has_push()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from push_subscriptions where user_id = partner_of(auth.uid()))
$$;
grant execute on function public.partner_has_push() to authenticated;
