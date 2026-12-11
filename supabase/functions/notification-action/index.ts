// POST { token, action: 'done' | 'snooze' } — called by the service worker from the notification buttons.
// Deployed with --no-verify-jwt: the reminder's random token is the capability.
import { admin, json, cors } from '../_shared/push.ts';

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const { token, action } = await req.json().catch(() => ({}));
  if (typeof token !== 'string' || !['done', 'snooze'].includes(action)) return json({ error: 'bad_request' }, 400);

  const sb = admin();
  const { data: r } = await sb.from('reminders').select('from_user, to_user, prayer_key, date, created_at')
    .eq('token', token).maybeSingle();
  if (!r || !r.prayer_key || Date.now() - Date.parse(r.created_at) > 24 * 3600e3) return json({ error: 'expired' }, 410);

  if (action === 'done') {
    await sb.from('prayer_logs').upsert({ user_id: r.to_user, date: r.date, key: r.prayer_key });
  } else {
    await sb.from('scheduled_pushes').insert({
      to_user: r.to_user, from_user: r.from_user, prayer_key: r.prayer_key, date: r.date,
      send_at: new Date(Date.now() + 10 * 60_000).toISOString(),
    });
  }
  return json({ ok: true });
});
