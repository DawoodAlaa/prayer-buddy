/**
 * Data layer. Two backends behind one interface:
 *  - Supabase (Auth + Postgres + Realtime + Edge Functions) when VITE_SUPABASE_URL is set.
 *  - Local demo (localStorage + a sample partner) otherwise, so the UI runs with zero setup.
 */
import { dateKey, addDays } from './util.js';
import { FARD_KEYS } from './prayers.js';

const SB_URL = import.meta.env.VITE_SUPABASE_URL;
const SB_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY;

const listeners = new Set();
const emit = () => listeners.forEach(fn => fn());
const DAY = 86400e3;

/** Period key for a recurring sadaqa: the day, the week's Saturday, or the 1st of the month. */
export function sadaqaPeriod(freq, d = new Date()) {
  if (freq === 'weekly') return dateKey(addDays(d, -((d.getDay() + 1) % 7)));
  if (freq === 'monthly') return dateKey(new Date(d.getFullYear(), d.getMonth(), 1));
  return dateKey(d);
}
const prevPeriodDate = (freq, d) =>
  freq === 'weekly' ? addDays(d, -7) : freq === 'monthly' ? new Date(d.getFullYear(), d.getMonth() - 1, 1) : addDays(d, -1);

// Each sunnah follows the fard it belongs to (for partial excused days).
const PRAYER_OF = { s_fajr: 'fajr', duha: 'dhuhr', s_dhuhr: 'dhuhr', s_maghrib: 'maghrib', s_isha: 'isha', witr: 'isha' };

export const MILESTONES = [1, 3, 7, 14, 30, 60, 90, 180, 365, 730, 1000];

export const store = {
  mode: SB_URL && SB_KEY ? 'supabase' : 'demo',
  me: null,            // { id, name, pair_code, gender: 'm'|'f', share_period }
  partner: null,       // { id, name, gender } | null
  rule: { prayer_key: 'asr', method: 0, motivate: true, adhkar: false }, // how I remind my partner
  partnerRule: null,   // how my partner reminds me (for the adhkar switch)
  logs: new Set(),     // `${userId}|${date}|${key}`
  habits: [],          // { id, user_id, name, started_at (ISO), best_days, shared }
  periods: [],         // { id, user_id, start_date, end_date|null }
  sadaqat: [],         // { id, title, amount|null, frequency: daily|weekly|monthly, remind }
  sadaqaLogs: new Set(), // `${sadaqaId}|${periodDate}`
  dhikrLogs: new Set(),  // `${userId}|${date}|${kind}`  kind: morning|evening|crowns|wird
  wird: { goal_pages: 5, page: 1, khatmat: 0 },
  wirdLogs: new Map(),   // date -> pages I read that day
  partnerWird: new Map(),   // date -> pages my partner read
  partnerSadaqa: null,      // period dates my partner gave sadaqa (only if they share the count), else null
  ready: false,

  onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  get female() { return this.me?.gender === 'f'; },
  get partnerFemale() { return this.partner?.gender === 'f'; },

  isDone(userId, date, key) { return !!userId && this.logs.has(`${userId}|${date}|${key}`); },
  countFard(userId, date) { return FARD_KEYS.filter(k => this.isDone(userId, date, k)).length; },

  /** The period covering `date`, if any. */
  periodOn(userId, date) {
    return (userId && this.periods.find(p => p.user_id === userId && p.start_date <= date && (!p.end_date || p.end_date >= date))) || null;
  },
  /**
   * Excused for one prayer (key) — or, without key, for the whole day.
   * Start/end days can be partial: start_from = first excused prayer that day, end_after = last excused one.
   */
  isExcused(userId, date, key) {
    const p = this.periodOn(userId, date);
    if (!p) return false;
    if (!key) return FARD_KEYS.every(k => this.isExcused(userId, date, k));
    const i = FARD_KEYS.indexOf(PRAYER_OF[key] || key);
    if (date === p.start_date && p.start_from && i < FARD_KEYS.indexOf(p.start_from)) return false;
    if (date === p.end_date && p.end_after && i > FARD_KEYS.indexOf(p.end_after)) return false;
    return true;
  },
  /** Fard prayers that count that day (not excused). */
  requiredFard(userId, date) { return FARD_KEYS.filter(k => !this.isExcused(userId, date, k)); },
  activePeriod(userId) { return this.periods.find(p => p.user_id === userId && !p.end_date) || null; },

  /** Consecutive complete days; excused prayers don't count, fully excused days don't break the chain. */
  streak(userId) {
    const complete = dk => { const r = this.requiredFard(userId, dk); return r.length > 0 && r.every(k => this.isDone(userId, dk, k)); };
    let d = new Date(), n = 0, guard = 0;
    if (!complete(dateKey(d))) d = addDays(d, -1);
    while (guard++ < 500) {
      const dk = dateKey(d);
      if (!this.requiredFard(userId, dk).length) { d = addDays(d, -1); continue; }
      if (!complete(dk)) break;
      n++; d = addDays(d, -1);
    }
    return n;
  },

  habitDays(h, now = Date.now()) { return Math.max(0, Math.floor((now - Date.parse(h.started_at)) / DAY)); },
  myHabits() { return this.habits.filter(h => h.user_id === this.me.id); },
  partnerHabits() { return this.partner ? this.habits.filter(h => h.user_id === this.partner.id && h.shared) : []; },

  sadaqaDone(s, d = new Date()) { return this.sadaqaLogs.has(`${s.id}|${sadaqaPeriod(s.frequency, d)}`); },
  sadaqaStreak(s) {
    let d = new Date(), n = 0;
    if (!this.sadaqaDone(s, d)) d = prevPeriodDate(s.frequency, d);
    while (this.sadaqaDone(s, d) && n < 1000) { n++; d = prevPeriodDate(s.frequency, d); }
    return n;
  },
  dhikrDone(userId, date, kind) { return !!userId && this.dhikrLogs.has(`${userId}|${date}|${kind}`); },
  wirdToday(date) { return this.wirdLogs.get(date) || 0; },
  wirdStreak() {
    let d = new Date(), n = 0;
    if (this.wirdToday(dateKey(d)) < this.wird.goal_pages) d = addDays(d, -1);
    while (this.wirdToday(dateKey(d)) >= this.wird.goal_pages && n < 2000) { n++; d = addDays(d, -1); }
    return n;
  },
  sadaqaTotal(s) { return [...this.sadaqaLogs].filter(x => x.startsWith(s.id + '|')).length; },
};

let impl;

export async function initStore() {
  impl = store.mode === 'supabase' ? await import('./backend/supabase.js') : await import('./backend/demo.js');
  await impl.init(store, emit);
  store.ready = true;
  emit();
}

const call = (name, ...a) => impl[name](store, emit, ...a);
export const setProfile = p => call('setProfile', p);
export const toggle = (key, date = dateKey()) => call('toggle', key, date);
export const loadRange = (from, to) => call('loadRange', from, to);
export const linkPartner = code => call('linkPartner', code);
export const remindNow = prayerKey => impl.remindNow(store, prayerKey);
export const saveRule = rule => call('saveRule', rule);
export const subscribeRelease = cb => impl?.subscribeRelease?.(cb);

export const addHabit = h => call('addHabit', h);
export const relapseHabit = id => call('relapseHabit', id);
export const deleteHabit = id => call('deleteHabit', id);

export const startPeriod = (date = dateKey()) => call('startPeriod', date);
export const endPeriod = (date = dateKey()) => call('endPeriod', date);
/** Create or edit a period from the calendar: { id?, start_date, end_date|null, start_from|null, end_after|null } */
export function savePeriod(p) {
  const mine = store.periods.filter(x => x.user_id === store.me.id && x.id !== p.id);
  const end = p.end_date || '9999-12-31';
  if (mine.some(x => x.start_date <= end && (x.end_date || '9999-12-31') >= p.start_date)) return Promise.resolve({ ok: false, error: 'الفترة دي متداخلة مع فترة تانية' });
  if (!p.end_date && mine.some(x => x.start_date > p.start_date)) return Promise.resolve({ ok: false, error: 'اختاري يوم النهاية' });
  return call('savePeriod', p);
}
export const deletePeriod = id => call('deletePeriod', id);

export const addSadaqa = s => call('addSadaqa', s);
export const toggleSadaqa = id => {
  const s = store.sadaqat.find(x => x.id === id);
  return call('toggleSadaqa', id, sadaqaPeriod(s.frequency));
};
export const deleteSadaqa = id => call('deleteSadaqa', id);
export const updateSadaqa = (id, patch) => call('updateSadaqa', id, patch);
/** patch: { name, shared, daysAgo } — daysAgo moves the start so the counter shows that many days */
export const updateHabit = (id, { daysAgo, ...patch }) => {
  const h = store.habits.find(x => x.id === id);
  if (daysAgo != null) {
    patch.started_at = new Date(Date.now() - daysAgo * 86400e3).toISOString();
    patch.best_days = Math.max(h?.best_days || 0, daysAgo);
  }
  return call('updateHabit', id, patch);
};

export const markDhikr = (kind, on = true, date = dateKey()) =>
  store.dhikrDone(store.me.id, date, kind) === on ? Promise.resolve() : call('markDhikr', kind, date, on);
export const setWird = w => call('setWird', w);
/** Log pages read today (negative to undo). Moves the bookmark, counts khatmas, marks the day's wird. */
export async function addWirdPages(n, date = dateKey()) {
  const today = Math.max(0, store.wirdToday(date) + n);
  const delta = today - store.wirdToday(date);
  if (!delta) return { khatma: false };
  let { page, khatmat } = store.wird, khatma = false;
  page += delta;
  if (page > 604) { page -= 604; khatmat++; khatma = true; }
  if (page < 1) { page += 604; khatmat = Math.max(0, khatmat - 1); }
  await call('logWird', date, today, { page, khatmat });
  await markDhikr('wird', today >= store.wird.goal_pages, date);
  return { khatma };
}

export const inAppBrowser = () => /FBAN|FBAV|Instagram|WhatsApp|Telegram|Line\/|Snapchat|TikTok|MicroMessenger|; wv\)/i.test(navigator.userAgent);

/** Where this device stands with notifications. */
export function pushStatus() {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (inAppBrowser()) return 'in-app';                    // WhatsApp/Facebook/… browser: no push at all
  if (ios && !standalone) return 'ios-install';            // iPhone: only works from the Home Screen app
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) return 'unsupported';
  return Notification.permission;                          // 'granted' | 'denied' | 'default'
}

/** Subscribe this device and save it on the server (re-subscribes if the server key changed). */
async function subscribeDevice() {
  if (!VAPID || store.mode !== 'supabase') return true;
  const reg = await navigator.serviceWorker.ready;
  const key = b64ToU8(VAPID);
  let sub = await reg.pushManager.getSubscription();
  const same = sub?.options?.applicationServerKey && new Uint8Array(sub.options.applicationServerKey).every((b, i) => b === key[i]);
  if (sub && !same) { await sub.unsubscribe().catch(() => {}); sub = null; }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await impl.savePushSubscription?.(store, sub.toJSON());
  return true;
}

/** Ask for permission (must run from a tap) and register this device for Web Push. */
export async function enablePush() {
  const st = pushStatus();
  if (st === 'ios-install' || st === 'unsupported') return { ok: false, reason: st };
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return { ok: false, reason: 'denied' };
  try { await subscribeDevice(); refreshPush(); return { ok: true }; }
  catch (e) { console.error(e); refreshPush(); return { ok: false, reason: 'error' }; }
}

/** On every start: if notifications are already allowed, make sure the server has this device's current subscription. */
export async function refreshPush() {
  let subscribed = false, error = null;
  if (pushStatus() === 'granted') {
    try { subscribed = await subscribeDevice(); } catch (e) { error = String(e?.message || e).slice(0, 160); console.error('push refresh', e); }
  }
  // tell the server how this device looks (version, browser, notification state) — for troubleshooting
  impl?.reportDevice?.(store, {
    v: typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev',
    ua: navigator.userAgent.slice(0, 200),
    standalone: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
    push: pushStatus(), subscribed, error, at: new Date().toISOString(),
  });
}

/** Link that opens this account in another browser (WhatsApp → Chrome). */
export const transferLink = () => impl?.transferLink?.() ?? Promise.resolve(location.href);

/** Does my partner have notifications on any device? (null = unknown) */
export const partnerHasPush = () => impl?.partnerHasPush?.(store) ?? Promise.resolve(null);

function b64ToU8(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
