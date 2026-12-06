/* 위두 메이커스 — 앱 설치·오프라인용 서비스 워커
   - 화면(index.html): 인터넷이 되면 항상 새 버전, 끊기면 저장해 둔 것
   - AI 라이브러리·모델(vendor/, models/): 처음 쓸 때 받아 두고 다음부터는 PC에 저장된 것 사용
   - 글꼴(Google Fonts): 저장해 두고 뒤에서 새로 고침 */
const VERSION = '__SW_VERSION__';
const BIG_VERSION = '__BIG_VERSION__'; // vendor/·models/ 파일이 바뀌면 바뀜
const CORE = 'wm-core-' + VERSION, BIG = 'wm-big-' + BIG_VERSION, FONT = 'wm-font-v1';
const CORE_FILES = ['./', './index.html', './manifest.webmanifest', './wedo2.py',
  './assets/icon-192.png', './assets/icon-512.png', './assets/icon-maskable-512.png', './assets/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CORE).then((c) => c.addAll(CORE_FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => (k.startsWith('wm-core-') && k !== CORE) || (k.startsWith('wm-big-') && k !== BIG)).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function networkFirst(req) {
  const c = await caches.open(CORE);
  try {
    const r = await fetch(req);
    if (r && r.ok) c.put(req, r.clone());
    return r;
  } catch (e) {
    return (await c.match(req, { ignoreSearch: true })) || (await c.match('./index.html')) || Response.error();
  }
}
async function cacheFirst(req, name) {
  const c = await caches.open(name);
  const hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone());
  return r;
}
async function staleWhileRevalidate(req, name) {
  const c = await caches.open(name);
  const hit = await c.match(req);
  const net = fetch(req).then((r) => { if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()); return r; }).catch(() => hit);
  return hit || net;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    const p = url.pathname;
    if (req.mode === 'navigate' || p.endsWith('/') || p.endsWith('/index.html') || p.endsWith('/wedo2.py') || p.endsWith('.webmanifest')) {
      e.respondWith(networkFirst(req)); return;
    }
    if (p.includes('/vendor/') || p.includes('/models/') || p.includes('/assets/')) { e.respondWith(cacheFirst(req, BIG)); return; }
    return;
  }
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(staleWhileRevalidate(req, FONT));
  }
  // 그 밖의 외부 주소(AI 튜터 모델 등)는 손대지 않는다 — 각 라이브러리가 스스로 저장
});
