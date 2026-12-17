/* رفيق الصلاة — service worker: offline shell + Web Push with actions. */
const CACHE = 'pb-20261217233549';   // stamped at build time
const BASE = new URL(self.registration.scope).pathname;   // '/' or '/prayer-buddy/'
const SHELL = [BASE, BASE + 'manifest.webmanifest', BASE + 'icons/icon-192.png', BASE + 'icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Never cache API traffic.
  if (url.origin !== location.origin && !url.host.includes('fonts.g')) return;
  if (req.mode === 'navigate') {
    // Network first for pages (SPA: every route serves index.html).
    e.respondWith(fetch(req).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(BASE, c)); return r; })
      .catch(() => caches.match(BASE)));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
    if (r.ok && (url.pathname.startsWith(BASE + 'assets/') || url.pathname.startsWith(BASE + 'icons/') || url.host.includes('fonts.g'))) {
      const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c));
    }
    return r;
  })));
});

/*
 * Payload (from the Edge Function):
 * { title, body, data: { token, prayer_key, date, action_url } }
 */
self.addEventListener('push', e => {
  let p = {};
  try { p = e.data.json(); } catch { p = { title: 'رفيق الصلاة', body: e.data?.text() || '' }; }
  const d = p.data || {};
  if (d.adhan) {
    e.waitUntil(self.registration.showNotification(p.title, {
      body: p.body || '', dir: 'rtl', lang: 'ar', icon: BASE + 'icons/icon-192.png', badge: BASE + 'icons/badge-96.png',
      tag: `adhan-${d.adhan}`, renotify: true, silent: d.sound === false,
      vibrate: [200, 100, 200], data: d,
      actions: [{ action: 'done', title: 'صليت' }],
    }));
    return;
  }
  const actions = d.prayer_key ? [
    { action: 'done', title: 'صليت' },
    { action: 'snooze', title: 'فكّرني بعد ١٠ دقايق' },
  ] : [];
  e.waitUntil(self.registration.showNotification(p.title || 'رفيق الصلاة', {
    body: p.body || '', dir: 'rtl', lang: 'ar',
    icon: BASE + 'icons/icon-192.png', badge: BASE + 'icons/badge-96.png',
    tag: d.prayer_key ? `remind-${d.prayer_key}` : undefined, renotify: true,
    data: d, actions,
  }));
});

self.addEventListener('notificationclick', e => {
  const n = e.notification, d = n.data || {};
  n.close();
  e.waitUntil((async () => {
    // "صليت" opens the app: marking a prayer needs the oath typed by hand there.
    if (e.action === 'snooze' && d.token && d.action_url) {
      try {
        const r = await fetch(d.action_url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: d.token, action: e.action }) });
        if (r.ok) return;
      } catch { /* offline → fall through to opening the app */ }
    }
    if (e.action === 'snooze') return;
    const key = d.prayer_key || d.adhan;
    const url = e.action === 'done' && key ? `${BASE}?mark=${key}&date=${d.date || ''}`
      : d.adhan ? `${BASE}?adhan=${d.adhan}` : BASE;
    const wins = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (wins[0]) { await wins[0].focus(); return wins[0].navigate(url); }
    return clients.openWindow(url);
  })());
});
