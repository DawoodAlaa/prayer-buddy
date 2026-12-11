// POST { prayer_key } — the signed-in user reminds their partner right now.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { admin, sendReminder, localDate, NAMES, json, cors } from '../_shared/push.ts';

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const auth = req.headers.get('Authorization') ?? '';
  const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
  });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return json({ error: 'unauthorized' }, 401);

  const { prayer_key } = await req.json().catch(() => ({}));
  if (!NAMES[prayer_key]) return json({ error: 'bad_prayer' }, 400);

  const sb = admin();
  const { data: partnerId } = await sb.rpc('partner_of', { uid: user.id });
  if (!partnerId) return json({ error: 'no_partner' }, 400);

  // Light rate limit: one manual reminder per prayer per minute.
  const { count } = await sb.from('reminders').select('id', { count: 'exact', head: true })
    .eq('from_user', user.id).eq('prayer_key', prayer_key).eq('kind', 'manual')
    .gte('created_at', new Date(Date.now() - 60_000).toISOString());
  if ((count ?? 0) > 0) return json({ ok: true, throttled: true });

  const [{ data: me }, { data: partner }] = await Promise.all([
    sb.from('profiles').select('id, name').eq('id', user.id).single(),
    sb.from('profiles').select('tz').eq('id', partnerId).single(),
  ]);
  const date = localDate(new Date(), partner?.tz ?? 'Africa/Cairo');
  // Excused (period) → no prayer reminders.
  const { data: excused } = await sb.rpc('is_excused', { uid: partnerId, d: date, k: prayer_key });
  if (excused) return json({ ok: true, excused: true });
  const sent = await sendReminder(sb, { from: me, to: partnerId, prayer_key, date, method: 0 });
  return json({ ok: true, sent });
});
