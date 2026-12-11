// Runs every minute from pg_cron (see the migration). Sends:
//  1. snoozed reminders that are due,
//  2. rule-based reminders (method 1: 10 min before · 2: at adhan · 3: every 20 min until marked),
//  3. the daily motivational message,
//  4. recurring-sadaqa nudges,
//  5. the adhan push at each prayer time (per the user's adhan settings).
//  (4 runs after 5 in code) (once a day, near the end of the period, if not done yet).
// Prayer reminders are skipped on excused (period) days.
// Prayer times are computed per recipient from their saved location with adhan (Egyptian General Authority of Survey).
import { Coordinates, CalculationMethod, PrayerTimes, Madhab } from 'npm:adhan@4';
import { admin, pushTo, sendReminder, localDate, pick, MOTIVATION, json, lastResults } from '../_shared/push.ts';

const FARD = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
const MIN = 60_000;

function timesFor(lat: number, lng: number, ymd: string) {
  const [y, m, d] = ymd.split('-').map(Number);
  const p = CalculationMethod.Egyptian(); p.madhab = Madhab.Shafi;
  // The Edge runtime is UTC, so this Date's y/m/d components are exactly the recipient's local date.
  const t = new PrayerTimes(new Coordinates(lat, lng), new Date(y, m - 1, d), p);
  const next = new PrayerTimes(new Coordinates(lat, lng), new Date(y, m - 1, d + 1), p);
  return {
    at: { fajr: t.fajr, dhuhr: t.dhuhr, asr: t.asr, maghrib: t.maghrib, isha: t.isha },
    end: { fajr: t.sunrise, dhuhr: t.asr, asr: t.maghrib, maghrib: t.isha, isha: next.fajr },
  };
}

const localHour = (d: Date, tz: string) => +new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(d);

Deno.serve(async req => {
  const secret = Deno.env.get('CRON_SECRET');
  if (!secret || req.headers.get('x-cron-secret') !== secret) return json({ error: 'forbidden' }, 403);
  const sb = admin();
  const now = new Date();

  // Diagnostics: { "test_user": "<uuid prefix>" } → send a test push and return what the push services answered.
  const body = await req.json().catch(() => ({}));
  if (body?.test_user) {
    const { data: all } = await sb.from('profiles').select('id');
    const u = (all ?? []).find(p => p.id.startsWith(body.test_user));
    if (!u) return json({ error: 'no_user' }, 404);
    const n = await pushTo(sb, u.id, { title: 'تجربة من السيرفر', body: 'لو وصلك ده يبقى الإشعارات شغالة', data: {} });
    return json({ sent: n, results: lastResults });
  }
  let sent = 0;

  // 1. Snoozes
  const { data: due } = await sb.from('scheduled_pushes').select('*').is('sent_at', null).lte('send_at', now.toISOString()).limit(200);
  for (const s of due ?? []) {
    await sb.from('scheduled_pushes').update({ sent_at: now.toISOString() }).eq('id', s.id);
    const { data: done } = await sb.from('prayer_logs').select('key').eq('user_id', s.to_user).eq('date', s.date).eq('key', s.prayer_key).maybeSingle();
    if (done) continue;
    const { data: exc } = await sb.rpc('is_excused', { uid: s.to_user, d: s.date, k: s.prayer_key });
    if (exc) continue;
    const { data: from } = s.from_user ? await sb.from('profiles').select('id, name').eq('id', s.from_user).single() : { data: null };
    sent += await sendReminder(sb, { from, to: s.to_user, prayer_key: s.prayer_key, date: s.date, kind: 'snooze' });
  }

  // 2 + 3. Rules
  const { data: rules } = await sb.from('reminder_rules').select('*');
  for (const rule of rules ?? []) {
    const { data: toId } = await sb.rpc('partner_of', { uid: rule.from_user });
    if (!toId) continue;
    const [{ data: from }, { data: to }] = await Promise.all([
      sb.from('profiles').select('id, name').eq('id', rule.from_user).single(),
      sb.from('profiles').select('id, lat, lng, tz').eq('id', toId).single(),
    ]);
    if (!to || to.lat == null) continue;
    const tz = to.tz || 'Africa/Cairo';
    const date = localDate(now, tz);

    const { data: logs } = await sb.from('prayer_logs').select('key').eq('user_id', to.id).eq('date', date);
    const doneSet = new Set((logs ?? []).map(l => l.key));
    const { data: prev } = await sb.from('reminders').select('prayer_key, kind, created_at')
      .eq('to_user', to.id).eq('date', date).in('kind', ['rule', 'motivate']);

    if (rule.method > 0) {
      const { at, end } = timesFor(to.lat, to.lng, date);
      const keys = rule.prayer_key === 'all' ? FARD : [rule.prayer_key as typeof FARD[number]];
      for (const k of keys) {
        if (doneSet.has(k)) continue;
        const { data: excused } = await sb.rpc('is_excused', { uid: to.id, d: date, k });
        if (excused) continue;
        const t = at[k].getTime(), n = now.getTime();
        const mine = (prev ?? []).filter(p => p.kind === 'rule' && p.prayer_key === k);
        const last = mine.length ? Math.max(...mine.map(p => Date.parse(p.created_at))) : 0;
        const fire =
          rule.method === 1 ? n >= t - 10 * MIN && n < t && !last :
          rule.method === 2 ? n >= t && n < t + 15 * MIN && !last :
          /* 3 */             n >= t && n < end[k].getTime() && n - last >= 20 * MIN;
        if (fire) sent += await sendReminder(sb, { from, to: to.id, prayer_key: k, date, method: rule.method, kind: 'rule' });
      }
    }

    if (rule.motivate && localHour(now, tz) >= 9 && localHour(now, tz) < 21 && !(prev ?? []).some(p => p.kind === 'motivate')) {
      await sb.from('reminders').insert({ from_user: rule.from_user, to_user: to.id, date, kind: 'motivate' });
      sent += await pushTo(sb, to.id, { title: `رسالة من ${from?.name || 'صاحبك'}`, body: pick(MOTIVATION), data: {} });
    }
  }

  // 5. Prayer-time alert: a regular push in the first 2 minutes of each prayer time.
  const { data: people } = await sb.from('profiles').select('id, lat, lng, tz, adhan').not('lat', 'is', null);
  const NAME: Record<string, string> = { fajr: 'الفجر', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };
  for (const u of people ?? []) {
    const on = u.adhan?.on ?? {};
    const tz = u.tz || 'Africa/Cairo';
    const date = localDate(now, tz);
    const { at } = timesFor(u.lat, u.lng, date);
    for (const k of FARD) {
      if (!on[k]) continue;
      const t = at[k].getTime();
      if (now.getTime() < t || now.getTime() - t > 2 * MIN) continue;
      const { count } = await sb.from('reminders').select('id', { count: 'exact', head: true })
        .eq('to_user', u.id).eq('kind', 'adhan').eq('prayer_key', k).eq('date', date);
      if (count) continue;
      const { data: exc } = await sb.rpc('is_excused', { uid: u.id, d: date, k });
      if (exc) continue;
      await sb.from('reminders').insert({ to_user: u.id, prayer_key: k, date, kind: 'adhan' });
      sent += await pushTo(sb, u.id, {
        title: `حان الآن وقت صلاة ${NAME[k]}`,
        body: k === 'fajr' ? 'الصلاة خير من النوم' : 'الله أكبر، حيّ على الصلاة',
        data: { adhan: k, date, sound: u.adhan?.sound ?? u.adhan?.mode !== 'silent' },
      });
    }
  }

  // 4. Sadaqa nudges
  const { data: sads } = await sb.from('sadaqat').select('id, user_id, title, frequency').eq('remind', true);
  const byUser = new Map<string, typeof sads>();
  for (const s of sads ?? []) byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s]);
  for (const [userId, list] of byUser) {
    const { data: prof } = await sb.from('profiles').select('tz').eq('id', userId).single();
    const tz = prof?.tz || 'Africa/Cairo';
    const h = localHour(now, tz);
    if (h < 10 || h >= 21) continue;
    const date = localDate(now, tz);
    const { count } = await sb.from('reminders').select('id', { count: 'exact', head: true })
      .eq('to_user', userId).eq('kind', 'sadaqa').eq('date', date);
    if (count) continue;
    const [y, m, d] = date.split('-').map(Number);
    const local = new Date(Date.UTC(y, m - 1, d));
    const dow = local.getUTCDay();                       // 5 = Friday = last day of a Sat–Fri week
    const lastOfMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const periodOf = (f: string) => f === 'daily' ? date
      : f === 'weekly' ? new Date(local.getTime() - ((dow + 1) % 7) * 86400e3).toISOString().slice(0, 10)
      : `${date.slice(0, 7)}-01`;
    const dueToday = (f: string) => f === 'daily' || (f === 'weekly' && dow >= 4) || (f === 'monthly' && d >= lastOfMonth - 3);
    const pending: string[] = [];
    for (const s of list ?? []) {
      if (!dueToday(s.frequency)) continue;
      const { data: done } = await sb.from('sadaqa_logs').select('period').eq('sadaqa_id', s.id).eq('period', periodOf(s.frequency)).maybeSingle();
      if (!done) pending.push(s.title);
    }
    if (!pending.length) continue;
    await sb.from('reminders').insert({ to_user: userId, date, kind: 'sadaqa' });
    sent += await pushTo(sb, userId, { title: 'متنساش صدقتك', body: pending.join(' · '), data: {} });
  }

  return json({ ok: true, sent });
});
