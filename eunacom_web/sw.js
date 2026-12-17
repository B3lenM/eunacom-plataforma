// sw.js · Service Worker de la PWA (shell + caché de lo ya descargado)
//  · estáticos (js/css/img): cache-first con revalidación en segundo plano
//  · datos (assets/data/… o /.netlify/functions/content): network-first, respaldo en caché (offline)
//  · navegación: red primero; sin red → index.html cacheado (la app abre con lo descargado)
const V = 'eunacom-pwa-v1';
const SHELL = ['./index.html', './assets/css/app.css', './assets/css/auth.css', './assets/img/logo-mark.svg', './assets/img/pwa-192.png', './manifest.webmanifest'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(V).then(function (c) {
    return Promise.all(SHELL.map(function (u) { return c.add(u).catch(function () { }); }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== V; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;                       // CDNs fuera del SW
  const esDato = url.pathname.indexOf('/assets/data/') >= 0 || url.pathname.indexOf('/.netlify/functions/content') >= 0;
  if (esDato) {
    event.respondWith(fetch(req).then(function (res) {
      if (res && res.ok) { const cl = res.clone(); caches.open(V).then(function (c) { c.put(req, cl); }); }
      return res;
    }).catch(function () { return caches.match(req); }));
    return;
  }
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(function () { return caches.match('./index.html'); }));
    return;
  }
  event.respondWith(caches.match(req).then(function (hit) {
    const red = fetch(req).then(function (res) { if (res && res.ok) caches.open(V).then(function (c) { c.put(req, res.clone()); }); return res; }).catch(function () { return hit; });
    return hit || red;
  }));
});
