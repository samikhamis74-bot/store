// sw.js - (1) إشعارات الجهاز  (2) تشغيل البرنامج من غير نت
const CACHE = 'store-shell-v2';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('store-shell-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())
));

// نفس الصفحة: الأول من النت (دايمًا آخر نسخة)، ولو مفيش نت أو بطيء جدًا بنفتح آخر نسخة محفوظة
// مكتبات Firebase والخطوط: من الكاش أولًا (ثابتة بالإصدار)
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  const lib = url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/');
  const font = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!(same || lib || font)) return;

  if (lib || font) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res && (res.ok || res.type === 'opaque')) { const c = res.clone(); caches.open(CACHE).then(ch => ch.put(req, c)); }
      return res;
    })));
    return;
  }

  const net = fetch(req.url, { cache: 'no-cache' }).then(res => {
    if (res && res.ok) { const c = res.clone(); caches.open(CACHE).then(ch => ch.put(req, c)); }
    return res.redirected ? new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers }) : res;
  });
  const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000));
  e.respondWith(
    Promise.race([net, timeout]).catch(() =>
      caches.match(req, { ignoreSearch: true }).then(hit =>
        hit || (req.mode === 'navigate' ? caches.match('camera.html') : undefined) || Response.error()))
  );
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || self.registration.scope;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) { if ('focus' in c) return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
