// Gym Rat · guarda la app para que abra sin conexión. Los datos siempre van a Supabase.
const V = 'gymrat-v1';
const SHELL = ['./', 'index.html', 'gym-db.js', 'config.js', 'manifest.webmanifest', 'icono-192.png', 'icono-512.png', 'icono-180.png', 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.hostname.endsWith('supabase.co')) return;
  const own = u.origin === location.origin;
  if (own && (e.request.mode === 'navigate' || /\.(js|webmanifest)$/.test(u.pathname))) {
    // red primero (para recibir cambios), caché si no hay conexión
    e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request.mode === 'navigate' ? './' : e.request, c)); return r; }).catch(() => caches.match(e.request.mode === 'navigate' ? './' : e.request)));
  } else if (own || u.hostname === 'cdn.jsdelivr.net' || u.hostname.endsWith('googleapis.com') || u.hostname.endsWith('gstatic.com')) {
    e.respondWith(caches.match(e.request).then(m => m || fetch(e.request).then(r => { if (r.ok || r.type === 'opaque') { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); } return r; })));
  }
});
