// Service Worker: App-Shell + alle JSON-Pakete precachen, cache-first.
// Version kommt aus config.js über ?v= beim Registrieren.
const V = new URL(self.location.href).searchParams.get('v') || '0';
const CACHE = 'es-' + V;
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'config.js', 'css/app.css',
  'js/app.js', 'js/ui.js', 'js/db.js', 'js/es.js', 'js/srs.js', 'js/plan.js', 'js/content.js', 'js/tts.js', 'js/speech.js', 'js/lesson.js', 'js/verbs.js', 'js/course.js',
  'js/views/home.js', 'js/views/review.js', 'js/views/vocab.js', 'js/views/stats.js', 'js/views/settings.js', 'js/views/verbs.js', 'js/views/grammar.js', 'js/views/dialog.js', 'js/views/shadow.js', 'js/views/drill.js', 'js/views/minpairs.js', 'js/views/diktat.js', 'js/views/help.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png',
  'data/index.json',
];
const OPTIONAL = ['data/minpairs.json', 'audio/index.json'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // cache:'reload' umgeht den HTTP-Cache, damit nach einem Versionssprung nichts Altes landet.
    const fresh = (u) => new Request(u, { cache: 'reload' });
    await c.addAll(SHELL.map(fresh));
    const files = [...OPTIONAL];
    try {
      const idx = await (await fetch('data/index.json', { cache: 'no-cache' })).json();
      for (const p of idx.p || []) files.push('data/' + p.f);
    } catch {}
    await Promise.allSettled(files.map((f) => c.add(fresh(f))));
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('es-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
});

// config.js trägt die Version → immer zuerst frisch vom Netz (max. 3 s), sonst aus dem Cache.
async function networkFirst(r) {
  try {
    const res = await Promise.race([
      fetch(r, { cache: 'no-store' }),
      new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 3000)),
    ]);
    if (res.ok) return res;
  } catch {}
  return (await caches.match(r, { ignoreSearch: true })) || Response.error();
}

self.addEventListener('fetch', (e) => {
  const r = e.request;
  const url = new URL(r.url);
  if (r.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/config.js')) { e.respondWith(networkFirst(r)); return; }
  // Kurs-Aufnahmen speichert die App selbst in IndexedDB (tts.js) → hier nicht doppelt cachen.
  if (url.pathname.endsWith('.mp3')) return;
  e.respondWith((async () => {
    const hit = await caches.match(r);
    if (hit) return hit;
    try {
      const res = await fetch(r);
      if (res.ok) (await caches.open(CACHE)).put(r, res.clone());
      return res;
    } catch {
      if (r.mode === 'navigate') return (await caches.match('index.html')) || Response.error();
      return Response.error();
    }
  })());
});
