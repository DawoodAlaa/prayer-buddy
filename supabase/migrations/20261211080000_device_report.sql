-- What each user's device reports on start (app version, browser, notification state) — for troubleshooting delivery.
alter table public.profiles add column device jsonb;
