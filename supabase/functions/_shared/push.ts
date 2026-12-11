// Shared helpers for the Edge Functions: service client, Web Push, prayer names, messages.
import { createClient, SupabaseClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

export const admin = (): SupabaseClient =>
  createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

webpush.setVapidDetails(
  Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@example.com',
  Deno.env.get('VAPID_PUBLIC_KEY')!,
  Deno.env.get('VAPID_PRIVATE_KEY')!,
);

export const NAMES: Record<string, string> = {
  fajr: 'الفجر', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء',
  s_fajr: 'سنة الفجر', duha: 'الضحى', s_dhuhr: 'سنة الظهر', s_maghrib: 'سنة المغرب', s_isha: 'سنة العشاء', witr: 'الوتر',
};

const MESSAGES = [
  'قوم صلّي وادعيلي معاك',
  'الصلاة نور، متفوّتهاش',
  'خمس دقايق مع ربنا تريّح قلبك',
  'يلا قبل ما الوقت يعدّي',
  'أرحنا بها يا بلال',
];
export const MOTIVATION = [
  'إن الصلاة كانت على المؤمنين كتابًا موقوتًا',
  'كل صلاة في وقتها خطوة لقدّام، كمّل',
  'صاحبك مستنيك تكمّلوا اليوم سوا',
  'النهارده يوم جديد، خليه كامل',
];
export const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];
export const randomMessage = () => pick(MESSAGES);

/** Local YYYY-MM-DD in a given IANA zone. */
export const localDate = (d: Date, tz: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

export const ACTION_URL = () => `${Deno.env.get('SUPABASE_URL')}/functions/v1/notification-action`;

/** Send to every device of `userId`; drops subscriptions the push service says are gone. */
export const lastResults: { host: string; status: number | string; body?: string }[] = [];

export async function pushTo(sb: SupabaseClient, userId: string, payload: unknown) {
  const { data: subs } = await sb.from('push_subscriptions').select('id, subscription').eq('user_id', userId);
  let sent = 0;
  lastResults.length = 0;
  for (const s of subs ?? []) {
    const sub = typeof s.subscription === 'string' ? JSON.parse(s.subscription) : s.subscription;
    const host = new URL(sub.endpoint).host;
    try {
      const r = await webpush.sendNotification(sub, JSON.stringify(payload), { TTL: 3600, urgency: 'high' });
      lastResults.push({ host, status: r.statusCode });
      sent++;
    } catch (e) {
      const err = e as { statusCode?: number; body?: string; message?: string };
      lastResults.push({ host, status: err.statusCode ?? 'error', body: (err.body || err.message || '').slice(0, 300) });
      if (err.statusCode === 404 || err.statusCode === 410) await sb.from('push_subscriptions').delete().eq('id', s.id);
      console.error('push failed', host, err.statusCode, err.body || err.message);
    }
  }
  return sent;
}

/** Record a reminder and push it. Title: "داود بيفكّرك بصلاة العصر". */
export async function sendReminder(sb: SupabaseClient, opts: {
  from: { id: string; name: string } | null; to: string; prayer_key: string; date: string; method?: number; kind?: string; body?: string;
}) {
  const { data: r, error } = await sb.from('reminders').insert({
    from_user: opts.from?.id ?? null, to_user: opts.to, prayer_key: opts.prayer_key, date: opts.date,
    method: opts.method ?? 0, kind: opts.kind ?? 'manual',
  }).select('token').single();
  if (error) throw error;
  const who = opts.from?.name || 'صاحبك';
  const prayer = NAMES[opts.prayer_key] ?? '';
  const title = prayer.startsWith('سنة') || prayer === 'الضحى' || prayer === 'الوتر'
    ? `${who} بيفكّرك بـ${prayer}` : `${who} بيفكّرك بصلاة ${prayer}`;
  return pushTo(sb, opts.to, {
    title, body: opts.body ?? randomMessage(),
    data: { token: r.token, prayer_key: opts.prayer_key, date: opts.date, action_url: ACTION_URL() },
  });
}

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
