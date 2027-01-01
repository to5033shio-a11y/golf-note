// オフラインでも開けるように、アプリ本体をキャッシュする
const CACHE = 'golfnote-v26';
const LIB = 'golfnote-lib-1';      // スイング解析・切り出しの部品（大きいので、アプリを更新しても残す）
const isLib = u => (u.host === 'unpkg.com' && (u.pathname.startsWith('/@mediapipe/') || u.pathname.startsWith('/mediabunny@'))) || (u.host === 'storage.googleapis.com' && u.pathname.startsWith('/mediapipe-models/'));
const ASSETS = ['./', './index.html', './manifest.webmanifest', './courses.json', './icon.svg', './icon-180.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== LIB).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  // 自分のファイルと地図ライブラリ（unpkg）だけキャッシュする。地図の写真は容量が大きいのでキャッシュしない
  const u = new URL(e.request.url);
  if (e.request.method === 'GET' && isLib(u)){
    e.respondWith(caches.open(LIB).then(async c => (await c.match(e.request)) || fetch(e.request).then(res => { if (res.ok) c.put(e.request, res.clone()); return res; })));
    return;
  }
  if (e.request.method !== 'GET' || (u.origin !== location.origin && u.host !== 'unpkg.com')) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const cached = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(res => { if (res.ok) c.put(e.request, res.clone()); return res; });
    if (e.request.mode === 'navigate'){
      // ページ本体：電波があれば最新版。3秒待っても来なければ（圏外など）保存してある版を出す
      const timeout = new Promise(r => setTimeout(() => r(null), 3000));
      const res = await Promise.race([net.catch(() => null), timeout]);
      return res || cached || (await c.match('./index.html')) || net;
    }
    // 画像など：保存してある版をすぐ返し、裏で更新
    net.catch(() => {});
    return cached || net;
  }));
});
