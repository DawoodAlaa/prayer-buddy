import { Coordinates, CalculationMethod, PrayerTimes, Madhab } from 'adhan';
import { addDays } from './util.js';

export const FARD = [
  ['fajr', 'الفجر'], ['dhuhr', 'الظهر'], ['asr', 'العصر'], ['maghrib', 'المغرب'], ['isha', 'العشاء'],
];
export const SUNAN = [
  ['s_fajr', 'سنة الفجر', 'ركعتين قبل الفجر'],
  ['duha', 'الضحى', 'ركعتين أو أكتر'],
  ['s_dhuhr', 'سنة الظهر', '٤ قبل و٢ بعد'],
  ['s_maghrib', 'سنة المغرب', 'ركعتين بعد'],
  ['s_isha', 'سنة العشاء', 'ركعتين بعد'],
  ['witr', 'الوتر', 'ركعة أو أكتر'],
];
export const FARD_KEYS = FARD.map(([k]) => k);
export const NAMES = Object.fromEntries([...FARD, ...SUNAN].map(([k, n]) => [k, n]));

// Each sunnah is "over" when the window of the fard it belongs to is over.
const SUNNAH_WINDOW = { s_fajr: 'fajr', duha: 'sunrise', s_dhuhr: 'dhuhr', s_maghrib: 'maghrib', s_isha: 'isha', witr: 'isha' };

const LOC_KEY = 'pb_loc';
const CAIRO = { lat: 30.0444, lng: 31.2357 };

export function getLocation() {
  try { return JSON.parse(localStorage.getItem(LOC_KEY)) || CAIRO; } catch { return CAIRO; }
}

/** Ask the browser for the position once; resolves true if it changed. */
export function refreshLocation() {
  return new Promise(resolve => {
    if (!navigator.geolocation) return resolve(false);
    navigator.geolocation.getCurrentPosition(p => {
      const old = getLocation();
      const loc = { lat: +p.coords.latitude.toFixed(4), lng: +p.coords.longitude.toFixed(4) };
      localStorage.setItem(LOC_KEY, JSON.stringify(loc));
      resolve(Math.abs(old.lat - loc.lat) > 0.01 || Math.abs(old.lng - loc.lng) > 0.01);
    }, () => resolve(false), { maximumAge: 6 * 3600e3, timeout: 15000 });
  });
}

const params = () => { const p = CalculationMethod.Egyptian(); p.madhab = Madhab.Shafi; return p; };

export function timesFor(date = new Date()) {
  const { lat, lng } = getLocation();
  return new PrayerTimes(new Coordinates(lat, lng), date, params());
}

/**
 * Today's schedule.
 * passed[k] — the prayer's time is over (the next prayer has come in).
 */
export function today(now = new Date()) {
  const t = timesFor(now);
  const tomorrow = timesFor(addDays(now, 1));
  const at = { fajr: t.fajr, sunrise: t.sunrise, dhuhr: t.dhuhr, asr: t.asr, maghrib: t.maghrib, isha: t.isha };
  const end = { fajr: t.sunrise, sunrise: t.dhuhr, dhuhr: t.asr, asr: t.maghrib, maghrib: t.isha, isha: tomorrow.fajr };
  const passed = {};
  for (const k of FARD_KEYS) passed[k] = now >= end[k];
  for (const [k, w] of Object.entries(SUNNAH_WINDOW)) passed[k] = now >= end[w];
  passed.duha = now >= t.dhuhr;

  let next = FARD.find(([k]) => at[k] > now);
  const nextAt = next ? at[next[0]] : tomorrow.fajr;
  if (!next) next = FARD[0];
  return { at, passed, next: { key: next[0], name: next[1], at: nextAt } };
}
