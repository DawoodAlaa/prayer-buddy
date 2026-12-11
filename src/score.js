/**
 * Weekly competition points (me vs partner). Excused prayers count as done, so nobody loses points for an excuse.
 * Only habits both sides can see (shared) count, and sadaqa only if its owner chose to share the count.
 */
import { dateKey, addDays } from './util.js';
import { FARD_KEYS, today } from './prayers.js';
import { store } from './store.js';

export const POINTS = { fard: 10, sunnah: 3, dhikr: 5, page: 2, sadaqa: 10, cleanDay: 2 };
const SUNAN_KEYS = ['s_fajr', 'duha', 's_dhuhr', 's_maghrib', 's_isha', 'witr'];
const DHIKR = ['morning', 'evening', 'crowns'];

/** Saturday-based week containing `d` (offset in weeks: 0 = this week, -1 = last week…). */
export function weekOf(offset = 0, now = new Date()) {
  const start = addDays(now, -((now.getDay() + 1) % 7) + offset * 7);
  start.setHours(12, 0, 0, 0);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function score(userId, days, { now = new Date() } = {}) {
  const isMe = userId === store.me.id;
  const keys = days.map(dateKey).filter(dk => dk <= dateKey(now));
  const { at } = today(now);
  const r = { fard: 0, fardMax: 0, sunnah: 0, dhikr: 0, pages: 0, sadaqa: null, clean: 0, habits: [] };
  if (!userId) return { ...r, total: 0 };

  for (const dk of keys) {
    for (const k of FARD_KEYS) {
      if (dk === dateKey(now) && at[k] > now) continue;            // not due yet
      r.fardMax++;
      if (store.isDone(userId, dk, k) || store.isExcused(userId, dk, k)) r.fard++;
    }
    r.sunnah += SUNAN_KEYS.filter(k => store.isDone(userId, dk, k)).length;
    r.dhikr += DHIKR.filter(k => store.dhikrDone(userId, dk, k)).length;
    r.pages += (isMe ? store.wirdLogs : store.partnerWird).get(dk) || 0;
  }

  // sadaqa: logs whose period falls inside this week (weekly/daily) or month-start inside it
  const first = keys[0], last = keys[keys.length - 1];
  if (isMe) {
    if (store.me.share_sadaqa) r.sadaqa = [...store.sadaqaLogs].filter(x => { const p = x.split('|')[1]; return p >= first && p <= last; }).length;
  } else if (store.partnerSadaqa) {
    r.sadaqa = store.partnerSadaqa.filter(p => p >= first && p <= last).length;
  }

  // clean days inside the week, per shared habit
  const habits = store.habits.filter(h => h.user_id === userId && h.shared);
  const wStart = Date.parse(first + 'T00:00'), wEnd = Math.min(Date.parse(last + 'T23:59'), now.getTime());
  for (const h of habits) {
    const from = Math.max(Date.parse(h.started_at), wStart);
    const d = Math.max(0, Math.floor((wEnd - from) / 86400e3));
    r.clean += d;
    r.habits.push({ name: h.name, days: store.habitDays(h), week: d });
  }

  r.total = r.fard * POINTS.fard + r.sunnah * POINTS.sunnah + r.dhikr * POINTS.dhikr
    + r.pages * POINTS.page + (r.sadaqa || 0) * POINTS.sadaqa + r.clean * POINTS.cleanDay;
  return r;
}

/** Who won each of the last n finished weeks: [{ me, him }] */
export function history(n = 4) {
  const p = store.partner?.id;
  return Array.from({ length: n }, (_, i) => {
    const days = weekOf(-(i + 1));
    const end = new Date(days[6]); end.setHours(23, 59);
    return { me: score(store.me.id, days, { now: end }).total, him: score(p, days, { now: end }).total };
  });
}
