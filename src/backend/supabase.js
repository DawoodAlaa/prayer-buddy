/** Supabase backend: anonymous auth, Postgres tables, Realtime for the partner's marks. */
import { createClient } from '@supabase/supabase-js';
import { dateKey, addDays } from '../util.js';
import { getLocation } from '../prayers.js';

const sb = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
});
let channel;

const logId = r => `${r.user_id}|${r.date}|${r.key}`;

export async function init(store, emit) {
  // Arrived from "افتح في Chrome" (WhatsApp's browser → Chrome): continue as the same account.
  const params = new URLSearchParams(location.search);
  const transfer = params.get('transfer');
  if (transfer) {
    params.delete('transfer');
    history.replaceState(null, '', location.pathname + (params.toString() ? `?${params}` : ''));
    await sb.auth.refreshSession({ refresh_token: transfer }).catch(() => {});
  }
  let { data: { session } } = await sb.auth.getSession();
  if (!session) {
    const { data, error } = await sb.auth.signInAnonymously();
    if (error) throw error;
    session = data.session;
  }
  const uid = session.user.id;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const { lat, lng } = getLocation();

  // ensure_profile creates the row (with a fresh pair code) on first run and keeps location/tz fresh.
  const { data: me, error } = await sb.rpc('ensure_profile', { p_lat: lat, p_lng: lng, p_tz: tz });
  if (error) throw error;
  store.me = { id: uid, name: me.name || '', pair_code: me.pair_code, gender: me.gender || 'm', share_period: me.share_period ?? true, share_sadaqa: !!me.share_sadaqa };

  await loadPartner(store);
  const from = dateKey(addDays(new Date(), -35));
  await loadRange(store, emit, from, dateKey());
  await loadExtras(store);
  subscribe(store, emit);
}

async function loadPartner(store) {
  const { data } = await sb.rpc('my_partner');
  const p = Array.isArray(data) ? data[0] : data;
  store.partner = p && p.id ? { id: p.id, name: p.name, gender: p.gender || 'm' } : null;

  const { data: rule } = await sb.from('reminder_rules').select('*').eq('from_user', store.me.id).maybeSingle();
  if (rule) store.rule = { prayer_key: rule.prayer_key, method: rule.method, motivate: rule.motivate, adhkar: rule.adhkar };
  store.partnerRule = null;
  if (store.partner) {
    const { data: pr } = await sb.from('reminder_rules').select('adhkar').eq('from_user', store.partner.id).maybeSingle();
    store.partnerRule = pr;
  }
}

function subscribe(store, emit) {
  channel?.unsubscribe();
  channel = sb.channel('logs')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'prayer_logs' }, ({ eventType, new: n, old: o }) => {
      if (eventType === 'DELETE') {
        // DELETE payloads only carry the primary key columns (replica identity full is set in SQL).
        if (o?.user_id) store.logs.delete(logId(o));
      } else store.logs.add(logId(n));
      emit();
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'pairs' }, async () => {
      await loadPartner(store);
      await loadRange(store, emit, dateKey(addDays(new Date(), -35)), dateKey());
      await loadExtras(store); emit();
    })
    // Partner's counters and period status change rarely: just reload them.
    .on('postgres_changes', { event: '*', schema: 'public', table: 'habits' }, async () => { await loadExtras(store); emit(); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'periods' }, async () => { await loadExtras(store); emit(); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'dhikr_logs' }, ({ eventType, new: n, old: o }) => {
      const r = eventType === 'DELETE' ? o : n;
      if (!r?.user_id) return;
      const k = `${r.user_id}|${r.date}|${r.kind}`;
      eventType === 'DELETE' ? store.dhikrLogs.delete(k) : store.dhikrLogs.add(k);
      emit();
    })
    .subscribe();
}

export async function setProfile(store, emit, p) {
  const { error } = await sb.from('profiles').update(p).eq('id', store.me.id);
  if (error) throw error;
  Object.assign(store.me, p); emit();
  return { ok: true };
}

/** Habits + periods (mine and what my partner shares — RLS decides) and my sadaqat. */
async function loadExtras(store) {
  const since = dateKey(addDays(new Date(), -400));
  const pid = store.partner?.id;
  const [h, p, s, l, dl, w, wl, pw, ps] = await Promise.all([
    sb.from('habits').select('*').order('created_at'),
    sb.from('periods').select('id,user_id,start_date,end_date,start_from,end_after').gte('start_date', since).order('start_date'),
    sb.from('sadaqat').select('*').eq('user_id', store.me.id).order('created_at'),
    sb.from('sadaqa_logs').select('sadaqa_id,period').eq('user_id', store.me.id).gte('period', since),
    sb.from('dhikr_logs').select('user_id,date,kind').gte('date', dateKey(addDays(new Date(), -60))),
    sb.from('wird').select('goal_pages,page,khatmat').eq('user_id', store.me.id).maybeSingle(),
    sb.from('wird_logs').select('date,pages').eq('user_id', store.me.id).gte('date', since),
    pid ? sb.from('wird_logs').select('date,pages').eq('user_id', pid).gte('date', since) : { data: [] },
    pid ? sb.rpc('partner_sadaqa', { since }) : { data: null },
  ]);
  store.habits = h.data || [];
  store.periods = p.data || [];
  store.sadaqat = s.data || [];
  store.sadaqaLogs = new Set((l.data || []).map(r => `${r.sadaqa_id}|${r.period}`));
  store.dhikrLogs = new Set((dl.data || []).map(r => `${r.user_id}|${r.date}|${r.kind}`));
  if (w.data) store.wird = w.data;
  store.wirdLogs = new Map((wl.data || []).map(r => [r.date, r.pages]));
  store.partnerWird = new Map((pw.data || []).map(r => [r.date, r.pages]));
  // null when the partner keeps their sadaqa private
  store.partnerSadaqa = Array.isArray(ps.data) && ps.data.length && ps.data[0].shared === false ? null : (ps.data || []).filter(r => r.period).map(r => r.period);
}

const ok = (error, emit) => { emit(); if (error) throw error; return { ok: true }; };

export async function addHabit(store, emit, { name, daysAgo = 0, shared = true }) {
  const started_at = new Date(Date.now() - daysAgo * 86400e3).toISOString();
  const { data, error } = await sb.from('habits').insert({ user_id: store.me.id, name, started_at, best_days: daysAgo, shared }).select().single();
  if (data) store.habits.push(data);
  return ok(error, emit);
}
export async function relapseHabit(store, emit, id) {
  const h = store.habits.find(x => x.id === id);
  h.best_days = Math.max(h.best_days || 0, store.habitDays(h));
  h.started_at = new Date().toISOString();
  const { error } = await sb.from('habits').update({ best_days: h.best_days, started_at: h.started_at }).eq('id', id);
  return ok(error, emit);
}
export async function deleteHabit(store, emit, id) {
  store.habits = store.habits.filter(h => h.id !== id);
  const { error } = await sb.from('habits').delete().eq('id', id);
  return ok(error, emit);
}

export async function startPeriod(store, emit, date) {
  if (store.activePeriod(store.me.id)) return { ok: true };
  const { data, error } = await sb.from('periods').insert({ user_id: store.me.id, start_date: date }).select('id,user_id,start_date,end_date,start_from,end_after').single();
  if (data) store.periods.push(data);
  return ok(error, emit);
}
export async function endPeriod(store, emit, date) {
  const p = store.activePeriod(store.me.id);
  if (!p) return { ok: true };
  p.end_date = date < p.start_date ? p.start_date : date;
  const { error } = await sb.from('periods').update({ end_date: p.end_date }).eq('id', p.id);
  return ok(error, emit);
}

export async function addSadaqa(store, emit, s) {
  const { data, error } = await sb.from('sadaqat').insert({ user_id: store.me.id, ...s }).select().single();
  if (data) store.sadaqat.push(data);
  return ok(error, emit);
}
export async function toggleSadaqa(store, emit, id, period) {
  const k = `${id}|${period}`;
  const on = !store.sadaqaLogs.has(k);
  on ? store.sadaqaLogs.add(k) : store.sadaqaLogs.delete(k);
  emit();
  const { error } = on
    ? await sb.from('sadaqa_logs').upsert({ sadaqa_id: id, period, user_id: store.me.id })
    : await sb.from('sadaqa_logs').delete().match({ sadaqa_id: id, period });
  if (error) { on ? store.sadaqaLogs.delete(k) : store.sadaqaLogs.add(k); emit(); throw error; }
  return on;
}
export async function deleteSadaqa(store, emit, id) {
  store.sadaqat = store.sadaqat.filter(s => s.id !== id);
  const { error } = await sb.from('sadaqat').delete().eq('id', id);
  return ok(error, emit);
}

export async function toggle(store, emit, key, date) {
  const id = `${store.me.id}|${date}|${key}`;
  const done = !store.logs.has(id);
  done ? store.logs.add(id) : store.logs.delete(id);  // optimistic
  emit();
  const q = done
    ? sb.from('prayer_logs').upsert({ user_id: store.me.id, date, key })
    : sb.from('prayer_logs').delete().match({ user_id: store.me.id, date, key });
  const { error } = await q;
  if (error) { done ? store.logs.delete(id) : store.logs.add(id); emit(); throw error; }
  return done;
}

export async function loadRange(store, emit, from, to) {
  const ids = [store.me.id, store.partner?.id].filter(Boolean);
  const { data, error } = await sb.from('prayer_logs').select('user_id,date,key').in('user_id', ids).gte('date', from).lte('date', to);
  if (error) throw error;
  for (const r of data) store.logs.add(logId(r));
  emit();
}

export async function linkPartner(store, emit, code) {
  const { data, error } = await sb.rpc('link_partner', { p_code: code.trim().toUpperCase() });
  if (error) {
    const msg = {
      not_found: 'مفيش حساب بالكود ده', self: 'ده الكود بتاعك',
      already_paired: 'واحد منكم مربوط بصاحب تاني',
    }[error.message] || 'حصلت مشكلة، جرّب تاني';
    return { ok: false, error: msg };
  }
  await loadPartner(store);
  await loadRange(store, emit, dateKey(addDays(new Date(), -35)), dateKey());
  return { ok: true, name: data?.name };
}

export async function remindNow(store, prayerKey) {
  const { data, error } = await sb.functions.invoke('send-reminder', { body: { prayer_key: prayerKey } });
  return error ? { ok: false, error } : { ok: true, sent: data?.sent ?? null, excused: !!data?.excused, throttled: !!data?.throttled };
}

/** A link that opens this same account in another browser on this phone (used once, then the token rotates). */
export async function transferLink() {
  const { data: { session } } = await sb.auth.getSession();
  const u = new URL(location.href);
  u.search = ''; u.hash = '';
  if (session?.refresh_token) u.searchParams.set('transfer', session.refresh_token);
  return u.toString();
}

export async function reportDevice(store, device) {
  await sb.from('profiles').update({ device }).eq('id', store.me.id);
}

export async function partnerHasPush() {
  const { data } = await sb.rpc('partner_has_push');
  return data ?? null;
}

export async function saveRule(store, emit, rule) {
  store.rule = { ...store.rule, ...rule };
  const { error } = await sb.from('reminder_rules').upsert({ from_user: store.me.id, ...store.rule, updated_at: new Date().toISOString() });
  emit();
  return error ? { ok: false, error } : { ok: true };
}

export async function savePushSubscription(store, sub) {
  // one RPC so a device that switched accounts moves to the new one (RLS would block a plain upsert)
  const { error } = await sb.rpc('save_push_subscription', { p_endpoint: sub.endpoint, p_sub: sub });
  if (error) throw error;
}

/* adhkar + wird */
export async function markDhikr(store, emit, kind, date, on) {
  const k = `${store.me.id}|${date}|${kind}`;
  on ? store.dhikrLogs.add(k) : store.dhikrLogs.delete(k);
  const { error } = on
    ? await sb.from('dhikr_logs').upsert({ user_id: store.me.id, date, kind })
    : await sb.from('dhikr_logs').delete().match({ user_id: store.me.id, date, kind });
  return ok(error, emit);
}
export async function setWird(store, emit, w) {
  store.wird = { ...store.wird, ...w };
  const { error } = await sb.from('wird').upsert({ user_id: store.me.id, ...store.wird });
  return ok(error, emit);
}
export async function logWird(store, emit, date, pages, wird) {
  store.wirdLogs.set(date, pages);
  store.wird = { ...store.wird, ...wird };
  const [a, b] = await Promise.all([
    sb.from('wird_logs').upsert({ user_id: store.me.id, date, pages }),
    sb.from('wird').upsert({ user_id: store.me.id, ...store.wird }),
  ]);
  return ok(a.error || b.error, emit);
}

export async function savePeriod(store, emit, p) {
  const row = { start_date: p.start_date, end_date: p.end_date || null, start_from: p.start_from || null, end_after: p.end_after || null };
  const q = p.id
    ? sb.from('periods').update(row).eq('id', p.id).select('id,user_id,start_date,end_date,start_from,end_after').single()
    : sb.from('periods').insert({ ...row, user_id: store.me.id }).select('id,user_id,start_date,end_date,start_from,end_after').single();
  const { data, error } = await q;
  if (data) store.periods = [...store.periods.filter(x => x.id !== data.id), data];
  return ok(error, emit);
}
export async function deletePeriod(store, emit, id) {
  store.periods = store.periods.filter(p => p.id !== id);
  const { error } = await sb.from('periods').delete().eq('id', id);
  return ok(error, emit);
}

/** New app versions announced by the deploy script (Realtime broadcast, public channel). */
export function subscribeRelease(cb) {
  sb.channel('app-updates').on('broadcast', { event: 'release' }, ({ payload }) => cb(payload?.version)).subscribe();
}

export async function updateSadaqa(store, emit, id, patch) {
  store.sadaqat = store.sadaqat.map(s => (s.id === id ? { ...s, ...patch } : s));
  const { error } = await sb.from('sadaqat').update(patch).eq('id', id);
  return ok(error, emit);
}
export async function updateHabit(store, emit, id, patch) {
  store.habits = store.habits.map(h => (h.id === id ? { ...h, ...patch } : h));
  const { error } = await sb.from('habits').update(patch).eq('id', id);
  return ok(error, emit);
}
