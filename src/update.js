import { url } from './base.js';
/**
 * Instant updates. Every build has a version (__APP_VERSION__). When a new one is deployed:
 *  1. the deploy script broadcasts it on the Supabase Realtime channel "app-updates" → every open app hears it at once;
 *  2. as a fallback, the app checks /version.json when it comes back to the foreground and every few minutes.
 * Then the service worker is refreshed and the page reloads — right away if the user is idle,
 * otherwise after a small "تحديث جديد" banner (so we never kill an oath being typed or an open sheet).
 */
import { icon } from './util.js';

export const VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';
let pending = null, bannerEl = null;

const busy = () =>
  !!document.querySelector('.sheet.open, .prayer-alert.open') ||
  ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName);

async function apply() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    await reg?.update();
  } catch { /* offline: the reload below still fetches the new page */ }
  location.reload();
}

function showBanner() {
  if (bannerEl) return;
  bannerEl = document.createElement('div');
  bannerEl.className = 'update-banner';
  bannerEl.innerHTML = `${icon('i-refresh', 18)}<span>في تحديث جديد للتطبيق</span><button data-apply>حدّث</button>`;
  bannerEl.querySelector('[data-apply]').onclick = apply;
  document.body.appendChild(bannerEl);
  requestAnimationFrame(() => bannerEl.classList.add('open'));
}

export function newVersion(v) {
  if (!v || v === VERSION || import.meta.env.DEV) return;
  pending = v;
  if (!busy()) { apply(); return; }
  showBanner();
  // apply as soon as the user is done (sheet closed / field left) or leaves the app
  const t0 = Date.now();
  const wait = setInterval(() => {
    const typing = ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName);
    if (!busy() || (Date.now() - t0 > 90e3 && !typing)) { clearInterval(wait); apply(); }
  }, 1500);
}

async function checkFile() {
  try {
    const r = await fetch(`${url('version.json')}?t=${Date.now()}`, { cache: 'no-store' });
    if (r.ok && (r.headers.get('content-type') || '').includes('json')) newVersion((await r.json()).version);
  } catch { /* offline */ }
}

export function startUpdates(subscribeRelease) {
  subscribeRelease?.(v => newVersion(v));                 // instant, via Supabase Realtime
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && pending) apply();               // leaving the app → good moment to update
    else if (!document.hidden) checkFile();
  });
  setInterval(checkFile, 5 * 60e3);
  checkFile();
}
