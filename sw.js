// 오프라인용 저장. 화면을 고치면 자동으로 새것을 받으므로 APP은 파일 목록이 바뀔 때만,
// b/나 o/의 건물 자료를 새로 만들면 DATA의 숫자를 올린다.
const APP = 'app-1', DATA = 'data-1';
const SHELL = ['./', 'manifest.webmanifest', 'icons/icon-192.png', 'vendor/leaflet.js', 'vendor/leaflet.css'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(k => Promise.all(k.filter(n => n !== APP && n !== DATA).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});

const put = (name, key, res) => caches.open(name).then(c => c.put(key, res)).catch(() => {});   // 저장 공간이 없어도 화면은 뜨게

// 새것을 먼저 받고, 4초 안에 안 오거나 끊겨 있으면 저장해 둔 것을 쓴다
async function fresh(e, key) {
  const net = fetch(e.request.mode === 'navigate' ? new Request(e.request.url, { cache: 'no-cache' }) : e.request).then(r => { if (r.ok) e.waitUntil(put(APP, key, r.clone())); return r; });
  net.catch(() => {});
  const old = await caches.match(key);
  if (!old) return net;
  return Promise.race([net.catch(() => old), new Promise(r => setTimeout(r, 4000, old))]);
}
// 잘 바뀌지 않는 자료는 저장해 둔 것을 먼저 쓴다
async function saved(e, name) {
  const old = await caches.match(e.request);
  if (old) return old;
  const r = await fetch(e.request);
  if (r.ok || r.type === 'opaque') e.waitUntil(put(name, e.request, r.clone()));
  return r;
}

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url), home = new URL('./', self.location);
  if (e.request.mode === 'navigate') { if (u.pathname === home.pathname || u.pathname === home.pathname + 'index.html') e.respondWith(fresh(e, './')); return; }
  if (u.origin === home.origin) {
    if (/\/[bo]\//.test(u.pathname)) e.respondWith(saved(e, DATA));
    else if (u.pathname.startsWith(home.pathname)) e.respondWith(fresh(e, e.request));
    return;
  }
  if (u.host === 's3.amazonaws.com') e.respondWith(saved(e, DATA));          // 지형
  else if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.host)) e.respondWith(saved(e, APP));
  // OpenStreetMap 지도 그림과 검색은 저장하지 않는다
});
