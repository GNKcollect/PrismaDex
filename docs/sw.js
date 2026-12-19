/* Service worker de PrismaDex : fonctionnement hors ligne.
   Réseau : toujours « no-cache » (le navigateur revérifie auprès du serveur) pour ne jamais figer une ancienne version dans le cache.
   Pour forcer une mise à jour chez tout le monde, change VERSION à CHAQUE publication : APPV d'index.html + « -n » (compteur caché, ex. 1.1.0-2). APPV (numéro visible) ne change que pour une vraie nouveauté (voir NEWS). */
const VERSION = '1.10.0-14'; // = APPV d'index.html (+ « -n » pour les petites retouches, invisible)
const CACHE = 'shinydex-' + VERSION;
// Sprites, sons, polices, cartouches : presque jamais modifiés, gardés d'une version à l'autre (sinon tout était retéléchargé à chaque publication).
// Si on change un fichier de ces dossiers SANS changer son nom, monter ce numéro.
const ASSETS = 'shinydex-assets-1';
const isA = u => /^\/(p|k|s|c|t|d|son|fonts)\//.test(new URL(u, location.href).pathname);
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png?v=2', 'icon-512.png?v=2', 'icon-maskable-512.png?v=2', 'apple-touch-icon.png?v=2', 'favicon.png?v=2', 'favicon.svg?v=2', 'p/u.png', 'fonts/fonts.css', 'fonts/bricolage-latin.woff2', 'fonts/bricolage-latin-ext.woff2', 'fonts/upheavtt.ttf', 'det-tick.js', 'etoiles.js', 'lieux.json', 'en-data.js', 'en.js'];

self.addEventListener('install', e => {
  const get = u => new Request(u, { cache: 'reload' });
  e.waitUntil(Promise.all([
    caches.open(CACHE).then(c => c.addAll(SHELL.filter(u => !isA(u)).map(get))),
    caches.open(ASSETS).then(c => Promise.all(SHELL.filter(isA).map(u => c.match(u).then(h => h || c.add(get(u))))))
  ]).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('shinydex-') && k !== CACHE && k !== ASSETS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === location.origin;
  // Page : réseau d'abord (pour recevoir les mises à jour), cache si hors ligne
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(r => {
      // seulement la page de l'appli (pas confidentialite.html : sinon, hors ligne, l'appli s'ouvrait sur cette page)
      if (r.ok && /^\/(index\.html|u\/.*|obs\/.*)?$/.test(url.pathname)) { const cp = r.clone(); caches.open(CACHE).then(c => c.put('index.html', cp)); }
      // erreur du serveur (5xx) : on montre la dernière version gardée plutôt qu'une page d'erreur
      if (r.status >= 500 && /^\/(index\.html|u\/.*|obs\/.*)?$/.test(url.pathname)) return caches.match('index.html').then(h => h || r);
      return r; })
      .catch(() => caches.match('index.html')));
    return;
  }
  // Morceau d'un lot de sprites (requête « Range ») : chaque sprite est gardé à part dans le cache
  const range = req.headers.get('range');
  if (same && range) { e.respondWith(partial(req, url, range)); return; }
  // Sprites et fichiers du site : cache d'abord, puis réseau (et mise en cache au passage)
  if (same) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(new Request(req, { cache: 'no-cache' })).then(r => {
      if (r.ok) { const cp = r.clone(); caches.open(isA(req.url) ? ASSETS : CACHE).then(c => c.put(req, cp)); }
      return r;
    })));
    return;
  }
});

// Renvoie un morceau de fichier (réponse 206). Ordre : morceau déjà en cache, fichier entier
// déjà en cache (ancienne version), puis réseau. Le morceau est rangé sous une adresse à part
// (…?part=début-fin) car le cache ne sait pas stocker les réponses partielles.
async function partial(req, url, range) {
  const m = /^bytes=(\d+)-(\d+)$/.exec(range);
  if (!m) return fetch(req);
  const a = +m[1], b = +m[2], key = url.origin + url.pathname + '?part=' + a + '-' + b;
  const c = await caches.open(ASSETS);
  const send = (buf, total) => new Response(buf, { status: 206, headers: {
    'Content-Type': 'application/octet-stream', 'Content-Length': String(buf.byteLength),
    'Content-Range': 'bytes ' + a + '-' + b + '/' + (total || '*') } });
  const hit = await caches.match(key);
  if (hit) return send(await hit.arrayBuffer());
  const whole = await caches.match(url.origin + url.pathname);
  if (whole) { const all = await whole.arrayBuffer(); return send(all.slice(a, b + 1), all.byteLength); }
  const r = await fetch(new Request(req, { cache: 'no-cache' }));
  if (r.status === 206) {
    const buf = await r.clone().arrayBuffer();
    if (buf.byteLength === b - a + 1) c.put(key, new Response(buf)).catch(() => {});
  }
  // Serveur qui ne sait pas découper : il a renvoyé le fichier entier, on le garde tel quel
  else if (r.status === 200) c.put(url.origin + url.pathname, r.clone()).catch(() => {});
  return r;
}
