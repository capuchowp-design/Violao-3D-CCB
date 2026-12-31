/* Violão 3D CCB — service worker. Ao publicar uma versão nova, mude CACHE_NAME. */
const CACHE_NAME = 'violao-3d-ccb-v1.0.3';
const CORE = ['./', './index.html', './style.css', './manifest.json', './privacidade.html',
  './hinos/index.json', './js/xml.js', './js/mxl.js', './js/harmony.js', './js/guitar.js',
  './js/fingering.js', './js/arrange.js', './js/synth.js', './js/render.js', './js/fretboard.js',
  './js/guitar3d.js', './js/player.js', './js/pro.js', './js/pdf.js', './js/app.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/favicon.png', './icons/apple-touch-icon.png'];
// amostras reais de violão (nylon e aço): notas MIDI 38–79, como no Soprano e Acordes
for (const ins of ['nylon', 'steel']) for (let m = 38; m <= 79; m++) CORE.push('./sounds/' + ins + '/' + m + '.mp3');
self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE_NAME).then(c => c.addAll(CORE)).catch(() => {}).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE_NAME).map(x => caches.delete(x))))
    .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  // cache-first com atualização em segundo plano (stale-while-revalidate)
  e.respondWith(caches.open(CACHE_NAME).then(cache => cache.match(e.request).then(hit => {
    const atualizar = fetch(e.request).then(res => {
      if (res.ok) cache.put(e.request, res.clone());
      return res;
    }).catch(() => hit || cache.match('./index.html'));
    if (hit) { e.waitUntil(atualizar.catch(() => {})); return hit; }
    return atualizar;
  })));
});
