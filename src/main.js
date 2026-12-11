import { url, appPath } from './base.js';
import { play } from './sound.js';
import { startAdhanWatcher, showPrayerAlert } from './adhan.js';
import { startAskPrayed } from './views/askPrayed.js';
import { startUpdates } from './update.js';
import './styles.css';
import { store, initStore, toggle, subscribeRelease, refreshPush } from './store.js';
import { askNotifications } from './views/notifyPrompt.js';
import { refreshLocation, NAMES } from './prayers.js';
import { askOath } from './views/oath.js';
import { toast, dateKey } from './util.js';
import { home } from './views/home.js';
import { remind } from './views/remind.js';
import { stats } from './views/stats.js';
import { pair } from './views/pair.js';
import { welcome } from './views/welcome.js';
import { habits } from './views/habits.js';
import { adhkar } from './views/adhkar.js';

const ROUTES = { '/': home, '/remind': remind, '/habits': habits, '/adhkar': adhkar, '/stats': stats, '/pair': pair };
const app = document.getElementById('app');
let cleanup, seq = 0;

function go(path, replace = false) {
  if (path === appPath() + location.search) return;
  history[replace ? 'replaceState' : 'pushState'](null, '', url(path));
  if (!replace) play('tap');
  route(true);
}

/** Swap screens: the old one fades out quickly, the new one rises in (CSS .enter/.rise). */
async function route(animate = false) {
  const my = ++seq;
  const old = app.querySelector('.screen');
  cleanup?.(); cleanup = null;   // stop the old view re-rendering while it fades out
  if (animate && old && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    old.classList.add('leave');
    await new Promise(r => setTimeout(r, 130));
    if (my !== seq) return;
  }
  app.innerHTML = '';
  if (!store.me.name) { cleanup = welcome(app, () => { route(true); setTimeout(() => askNotifications(), 700); }); return; }
  const view = ROUTES[appPath()] || home;
  const c = view(app, go);
  if (my === seq) cleanup = c || null; else c?.();   // the view redirected elsewhere
}

// In-app navigation: any [data-go] element.
document.addEventListener('click', e => {
  const a = e.target.closest('[data-go]');
  if (!a || e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  go(a.dataset.go);
});
addEventListener('popstate', () => route(true));
// "صليت" from the adhan screen → oath → mark
document.addEventListener('pb:mark', e => markDone(e.detail.key).then(ok => ok && toast('اتعلّمت إنك صلّيت، تقبّل الله')));

async function markDone(key, date = dateKey()) {
  if (!store.ready || store.isDone(store.me.id, date, key) || !NAMES[key]) return false;
  if (!(await askOath(NAMES[key]))) return false;   // the oath is required here too
  await toggle(key, date).catch(() => {});
  return true;
}

async function start() {
  try {
    await initStore();
  } catch (err) {
    console.error(err);
    app.innerHTML = `<div style="margin:auto;padding:24px;text-align:center;font-weight:700">ماقدرناش نوصل للسيرفر. اتأكد من النت وجرّب تاني.</div>`;
    return;
  }
  startUpdates(subscribeRelease);   // new versions arrive instantly

  // Opened from the notification's "صليت" action → mark that prayer.
  const params = new URLSearchParams(location.search);
  const mark = params.get('mark');
  const adhanKey = params.get('adhan');
  if (adhanKey && NAMES[adhanKey]) { history.replaceState(null, '', url('/')); route(); showPrayerAlert(adhanKey); startAdhanWatcher(); return; }
  if (mark) {
    history.replaceState(null, '', url('/'));
    route();
    if (await markDone(mark, params.get('date') || undefined)) toast('اتعلّمت إنك صلّيت، تقبّل الله');
    startAdhanWatcher();
    return refreshLocation().then(changed => changed && route());
  }

  route();
  startAdhanWatcher();
  refreshPush();                                   // keep this device's subscription current on the server
  (store.me.name ? askNotifications() : Promise.resolve()).finally(() => startAskPrayed());   // notifications first, then "صليت؟"

  // Prayer times follow the user's location; refresh once and re-render if it moved.
  refreshLocation().then(changed => changed && route());
}

if ('serviceWorker' in navigator && import.meta.env.DEV) {
  // No offline cache while developing: it would serve stale modules.
  navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister()));
}
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register(url('sw.js'), { scope: url('/') }).catch(() => {});
  navigator.serviceWorker.addEventListener('message', e => {
    if (e.data?.type === 'mark' && e.data.key) markDone(e.data.key, e.data.date);
  });
}

start();
