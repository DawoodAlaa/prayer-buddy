/** Local demo backend: everything in localStorage, with a sample partner ("محمد"). */
import { dateKey, addDays } from '../util.js';
import { FARD_KEYS, today } from '../prayers.js';

const KEY = 'pb_demo';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };
const save = s => localStorage.setItem(KEY, JSON.stringify(s));
const uid = () => Math.random().toString(36).slice(2, 10);

const code = () => {
  const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ', D = '23456789';
  const p = s => s[Math.floor(Math.random() * s.length)];
  return p(L) + p(L) + p(D) + '-' + p(D) + p(D) + p(D);
};

// Deterministic pseudo-random so the sample partner looks the same on every load.
const rnd = seed => { const x = Math.sin(seed) * 10000; return x - Math.floor(x); };

function samplePartnerLogs(partnerId) {
  const out = [];
  const now = new Date();
  const { passed } = today(now);
  for (let i = 0; i < 35; i++) {
    const d = addDays(now, -i), dk = dateKey(d);
    const seed = +dk.replace(/-/g, '');
    for (const [j, k] of [...FARD_KEYS, 'duha', 's_fajr'].entries()) {
      if (i === 0 && !passed[k]) continue;             // nothing in the future
      if (rnd(seed + j * 7) < (j < 5 ? 0.82 : 0.35)) out.push(`${partnerId}|${dk}|${k}`);
    }
  }
  // Leave today's dhuhr open so the reminder bell has something to do.
  return out.filter(x => !x.endsWith(`${dateKey(now)}|dhuhr`));
}

function samplePartnerDhikr(pid) {
  const out = [];
  for (let i = 0; i < 35; i++) {
    const dk = dateKey(addDays(new Date(), -i)), seed = +dk.replace(/-/g, '');
    ['morning', 'evening', 'crowns', 'wird'].forEach((k, j) => {
      if (i === 0 && j !== 0 && j !== 3) return;
      if (rnd(seed + 31 * (j + 1)) < [0.7, 0.55, 0.4, 0.6][j]) out.push(`${pid}|${dk}|${k}`);
    });
  }
  return out;
}
function samplePartnerWird() {
  const m = new Map();
  for (let i = 0; i < 35; i++) {
    const dk = dateKey(addDays(new Date(), -i)), r = rnd(+dk.replace(/-/g, '') + 99);
    if (r < 0.65) m.set(dk, 2 + Math.floor(r * 12));
  }
  return m;
}
function samplePartnerSadaqa() {
  const sat = addDays(new Date(), -((new Date().getDay() + 1) % 7));
  return [dateKey(sat), dateKey(addDays(sat, -7)), dateKey(addDays(sat, -21)), dateKey(addDays(new Date(), -2))];
}

const samplePartnerHabits = pid => [
  { id: 'ph1', user_id: pid, name: 'السجاير', started_at: addDays(new Date(), -23).toISOString(), best_days: 23, shared: true },
];

let state;

export async function init(store) {
  state = load();
  if (!state) state = { me: { id: 'me', name: '', pair_code: code(), gender: 'm', share_period: true }, partner: { id: 'partner', name: 'محمد', gender: 'm' }, logs: [], rule: store.rule };
  state.habits ??= []; state.periods ??= []; state.sadaqat ??= []; state.sadaqaLogs ??= [];
  state.dhikr ??= []; state.wird ??= { goal_pages: 5, page: 1, khatmat: 0 }; state.wirdLogs ??= {};
  state.me.gender ??= 'm'; state.me.share_period ??= true; state.me.share_sadaqa ??= false;
  save(state);

  store.me = state.me;
  store.partner = state.partner;
  store.rule = { ...store.rule, ...state.rule };
  store.partnerRule = { adhkar: true };
  store.logs = new Set([...state.logs, ...(state.partner ? samplePartnerLogs(state.partner.id) : [])]);
  store.habits = [...state.habits, ...(state.partner ? samplePartnerHabits(state.partner.id) : [])];
  store.periods = [...state.periods];
  store.sadaqat = [...state.sadaqat];
  store.sadaqaLogs = new Set(state.sadaqaLogs);
  store.dhikrLogs = new Set([...state.dhikr, ...(state.partner ? samplePartnerDhikr(state.partner.id) : [])]);
  store.partnerWird = state.partner ? samplePartnerWird() : new Map();
  store.partnerSadaqa = state.partner ? samplePartnerSadaqa() : null;
  store.wird = { ...state.wird };
  store.wirdLogs = new Map(Object.entries(state.wirdLogs));
}

function persist(store) {
  const mine = store.me.id;
  Object.assign(state, {
    me: store.me, partner: store.partner, rule: store.rule,
    logs: [...store.logs].filter(x => x.startsWith(mine + '|')),
    habits: store.habits.filter(h => h.user_id === mine),
    periods: store.periods.filter(p => p.user_id === mine),
    sadaqat: store.sadaqat, sadaqaLogs: [...store.sadaqaLogs],
    dhikr: [...store.dhikrLogs].filter(x => x.startsWith(mine + '|')),
    wird: store.wird, wirdLogs: Object.fromEntries(store.wirdLogs),
  });
  save(state);
}
const done = (store, emit, v = { ok: true }) => { persist(store); emit(); return v; };

export async function setProfile(store, emit, p) { Object.assign(store.me, p); return done(store, emit); }

export async function toggle(store, emit, key, date) {
  const id = `${store.me.id}|${date}|${key}`;
  const on = !store.logs.has(id);
  on ? store.logs.add(id) : store.logs.delete(id);
  done(store, emit);
  return on;
}

export async function loadRange() {}

export async function linkPartner(store, emit, raw) {
  const c = raw.trim().toUpperCase();
  if (!/^[A-Z0-9]{3}-?[0-9]{3}$/.test(c)) return { ok: false, error: 'الكود مش صحيح' };
  if (c.replace('-', '') === store.me.pair_code.replace('-', '')) return { ok: false, error: 'ده الكود بتاعك' };
  store.partner = { id: 'partner', name: 'محمد', gender: 'm' };
  return done(store, emit, { ok: true, name: store.partner.name });
}

export async function remindNow() { return { ok: true }; }

export async function saveRule(store, emit, rule) { store.rule = { ...store.rule, ...rule }; return done(store, emit); }

/* habits */
export async function addHabit(store, emit, { name, daysAgo = 0, shared = true }) {
  const started = new Date(Date.now() - daysAgo * 86400e3).toISOString();
  store.habits.push({ id: uid(), user_id: store.me.id, name, started_at: started, best_days: daysAgo, shared });
  return done(store, emit);
}
export async function relapseHabit(store, emit, id) {
  const h = store.habits.find(x => x.id === id);
  h.best_days = Math.max(h.best_days || 0, store.habitDays(h));
  h.started_at = new Date().toISOString();
  return done(store, emit);
}
export async function deleteHabit(store, emit, id) { store.habits = store.habits.filter(h => h.id !== id); return done(store, emit); }

/* periods */
export async function startPeriod(store, emit, date) {
  if (store.activePeriod(store.me.id)) return { ok: true };
  store.periods.push({ id: uid(), user_id: store.me.id, start_date: date, end_date: null });
  return done(store, emit);
}
export async function endPeriod(store, emit, date) {
  const p = store.activePeriod(store.me.id);
  if (p) p.end_date = date < p.start_date ? p.start_date : date;
  return done(store, emit);
}

/* sadaqa */
export async function addSadaqa(store, emit, s) { store.sadaqat.push({ id: uid(), ...s }); return done(store, emit); }
export async function toggleSadaqa(store, emit, id, period) {
  const k = `${id}|${period}`;
  const on = !store.sadaqaLogs.has(k);
  on ? store.sadaqaLogs.add(k) : store.sadaqaLogs.delete(k);
  done(store, emit);
  return on;
}
export async function deleteSadaqa(store, emit, id) {
  store.sadaqat = store.sadaqat.filter(s => s.id !== id);
  store.sadaqaLogs = new Set([...store.sadaqaLogs].filter(k => !k.startsWith(id + '|')));
  return done(store, emit);
}

/* adhkar + wird */
export async function markDhikr(store, emit, kind, date, on) {
  const k = `${store.me.id}|${date}|${kind}`;
  on ? store.dhikrLogs.add(k) : store.dhikrLogs.delete(k);
  return done(store, emit);
}
export async function setWird(store, emit, w) { store.wird = { ...store.wird, ...w }; return done(store, emit); }
export async function logWird(store, emit, date, pages, wird) {
  store.wirdLogs.set(date, pages);
  store.wird = { ...store.wird, ...wird };
  return done(store, emit);
}

export async function savePeriod(store, emit, p) {
  const row = { start_from: null, end_after: null, ...p, user_id: store.me.id };
  if (row.id) store.periods = store.periods.map(x => (x.id === row.id ? { ...x, ...row } : x));
  else store.periods.push({ ...row, id: uid() });
  return done(store, emit);
}
export async function deletePeriod(store, emit, id) { store.periods = store.periods.filter(p => p.id !== id); return done(store, emit); }

export async function updateSadaqa(store, emit, id, patch) {
  store.sadaqat = store.sadaqat.map(s => (s.id === id ? { ...s, ...patch } : s));
  return done(store, emit);
}
export async function updateHabit(store, emit, id, patch) {
  store.habits = store.habits.map(h => (h.id === id ? { ...h, ...patch } : h));
  return done(store, emit);
}
