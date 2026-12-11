import { url } from './base.js';
/**
 * Prayer-time alert: a regular but distinctive notification.
 *  - App open & visible → a banner slides down from the top with a short bell.
 *  - App open but in the background → a system notification (if allowed).
 *  - App closed → the server sends a push (see the `dispatch` Edge Function).
 * Settings: which prayers, and whether the alert makes a sound.
 */
import { icon, esc, fmtTime, dateKey, sheet, toast } from './util.js';
import { FARD, today, NAMES } from './prayers.js';
import { store, setProfile } from './store.js';
import { playPrayerAlert } from './sound.js';

const KEY = 'pb_adhan';
const DEFAULT = { on: { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true }, sound: true };

export function adhanSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    return s ? { on: { ...DEFAULT.on, ...s.on }, sound: s.sound ?? (s.mode !== 'silent') } : DEFAULT;
  } catch { return DEFAULT; }
}
function saveSettings(s) {
  localStorage.setItem(KEY, JSON.stringify(s));
  setProfile({ adhan: s }).catch(() => {});   // the server needs it for the push when the app is closed
}

const lineFor = k => (k === 'fajr' ? 'الصلاة خير من النوم' : 'الله أكبر، حيّ على الصلاة');

/* ---------------- in-app banner ---------------- */
let banner = null, hideTimer = null;

export function showPrayerAlert(key, { test = false } = {}) {
  if (!test) localStorage.setItem(firedKey(dateKey(), key), '1');   // don't fire again from the watcher
  const s = adhanSettings(), name = NAMES[key], { at } = today();

  // In the background: a normal system notification instead of the banner.
  if (document.hidden && !test && 'Notification' in window && Notification.permission === 'granted') {
    navigator.serviceWorker?.getRegistration().then(reg => {
      const opts = { body: lineFor(key), dir: 'rtl', lang: 'ar', icon: url('icons/icon-192.png'), tag: `adhan-${key}`, silent: !s.sound, data: { adhan: key, date: dateKey() } };
      reg ? reg.showNotification(`حان الآن وقت صلاة ${name}`, opts) : new Notification(`حان الآن وقت صلاة ${name}`, opts);
    });
    return;
  }

  closePrayerAlert(true);
  banner = document.createElement('div');
  banner.className = 'prayer-alert';
  banner.setAttribute('role', 'alert');
  banner.innerHTML = `
    <span class="pa-icon">${icon('i-bell', 24)}</span>
    <div class="pa-text">
      <span class="pa-title">حان الآن وقت صلاة ${esc(name)}</span>
      <span class="pa-sub">${lineFor(key)} · ${fmtTime(at[key])}</span>
    </div>
    <button class="pa-btn" data-pray>${test ? 'تمام' : 'صليت'}</button>
    <button class="pa-x" data-x aria-label="إغلاق">${icon('i-x', 16)}</button>`;
  document.body.appendChild(banner);
  requestAnimationFrame(() => requestAnimationFrame(() => banner?.classList.add('open')));
  navigator.vibrate?.([200, 100, 200]);
  if (s.sound) playPrayerAlert();

  // swipe up to dismiss
  let y0 = null;
  banner.addEventListener('pointerdown', e => { y0 = e.clientY; });
  banner.addEventListener('pointerup', e => { if (y0 !== null && y0 - e.clientY > 30) closePrayerAlert(); y0 = null; });
  banner.addEventListener('click', e => {
    if (e.target.closest('[data-x]')) return closePrayerAlert();
    if (e.target.closest('[data-pray]')) {
      closePrayerAlert();
      if (!test) document.dispatchEvent(new CustomEvent('pb:mark', { detail: { key } }));   // oath, then mark
    }
  });
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => closePrayerAlert(), 60e3);
}

export function closePrayerAlert(now = false) {
  clearTimeout(hideTimer);
  if (!banner) return;
  const b = banner; banner = null;
  if (now) { b.remove(); return; }
  b.classList.remove('open');
  setTimeout(() => b.remove(), 450);
}

/* ---------------- watcher: fires when a prayer time comes in ---------------- */
const firedKey = (dk, k) => `pb_adhan_fired_${dk}_${k}`;

export function startAdhanWatcher() {
  Object.keys(localStorage).filter(k => k.startsWith('pb_adhan_fired_') && !k.includes(dateKey())).forEach(k => localStorage.removeItem(k));
  const check = () => {
    const s = adhanSettings(), now = new Date(), dk = dateKey(now), { at } = today(now);
    for (const [k] of FARD) {
      const t = at[k];
      if (!s.on[k] || now < t || now - t > 3 * 60e3) continue;            // only within 3 minutes of the time
      if (localStorage.getItem(firedKey(dk, k))) continue;
      if (store.me && store.isExcused(store.me.id, dk, k)) continue;      // nothing on excused prayers
      showPrayerAlert(k);
    }
  };
  check();
  setInterval(check, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
}

/* ---------------- settings sheet ---------------- */
export function openAdhanSettings() {
  const s = structuredClone(adhanSettings());
  sheet(`<div data-adhan-set style="display:flex;flex-direction:column;gap:14px">
    <h2 style="margin:0;font-size:20px;font-weight:800;display:flex;align-items:center;gap:8px">${icon('i-bell', 22, 'var(--primary)')}تنبيه دخول الوقت</h2>
    <span style="font-size:13px" class="muted">أول ما وقت الصلاة يدخل يوصلك تنبيه، ولو التطبيق مقفول هيوصلك إشعار.</span>
    <div class="card" style="padding:2px 0">${FARD.map(([k, n], i) => `
      <div style="display:flex;align-items:center;gap:12px;padding:10px 14px;${i ? 'border-top:1px solid #EDF1EF' : ''}">
        <span style="flex:1;font-size:16px;font-weight:700">${n}</span>
        <span class="muted" style="font-size:13px">${fmtTime(today().at[k])}</span>
        <button class="switch" role="switch" data-p="${k}" aria-checked="${!!s.on[k]}" aria-label="تنبيه ${n}"><span></span></button>
      </div>`).join('')}</div>
    <div class="card" style="display:flex;align-items:center;gap:12px;padding:12px 14px">
      <div style="flex:1;display:flex;flex-direction:column"><span style="font-size:15px;font-weight:700">صوت التنبيه</span><span style="font-size:12px" class="muted">جرس قصير مميز</span></div>
      <button class="switch" role="switch" data-sound aria-checked="${s.sound}" aria-label="صوت التنبيه"><span></span></button>
    </div>
    <div style="display:flex;gap:8px">
      <button class="btn green" data-save style="flex:1">احفظ</button>
      <button class="btn ghost" data-test style="flex:1">${icon('i-bell', 18)}جرّب</button>
    </div></div>`, (el, close) => {
    el.addEventListener('click', e => {
      const p = e.target.closest('[data-p]');
      if (p) { s.on[p.dataset.p] = !s.on[p.dataset.p]; p.setAttribute('aria-checked', s.on[p.dataset.p]); return; }
      const so = e.target.closest('[data-sound]');
      if (so) { s.sound = !s.sound; so.setAttribute('aria-checked', s.sound); if (s.sound) playPrayerAlert(); return; }
      if (e.target.closest('[data-test]')) { localStorage.setItem(KEY, JSON.stringify(s)); close(); setTimeout(() => showPrayerAlert(today().next.key, { test: true }), 350); return; }
      if (e.target.closest('[data-save]')) { saveSettings(s); close(); toast('اتحفظ'); }
    });
  });
}
