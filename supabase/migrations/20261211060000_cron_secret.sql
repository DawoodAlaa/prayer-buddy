-- The per-minute timer authenticates to `dispatch` with its own secret (vault: cron_secret),
-- independent of the project's API key format.
select cron.unschedule('prayer-buddy-dispatch');
select cron.schedule('prayer-buddy-dispatch', '* * * * *', $$
  select net.http_post(
    url     := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/dispatch',
    headers := jsonb_build_object('Content-Type', 'application/json',
               'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body    := '{}'::jsonb
  );
$$);
