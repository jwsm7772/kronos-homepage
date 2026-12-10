/* 크로노스 서비스 워커 — 홈 화면 앱(PWA) 설치 조건 충족 + 가벼운 오프라인 대응
   · 문서(index.html)는 네트워크 우선이되, 1.2초 안에 응답이 없으면 저장된 화면을 먼저 보여 주고
     뒤에서 새 화면으로 갱신합니다(느린 회선에서 흰 화면·대기 없음).
   · 2026-12-08: index.html 을 1.8MB → 236KB 로 줄이고 앱 스크립트(kronos-app.js)·스타일(kronos.css)을
     버전 주소(?v=20261208)로 분리했습니다. 두 파일은 캐시 우선이라 재방문부터는 즉시 뜹니다.
   · 2026-12-08: 첫 방문 때 서비스워커가 큰 이미지(히어로 사진 1MB · 산타 1MB · 스코어카드 0.5MB 등)를
     한꺼번에 내려받아 첫 화면 로딩과 대역폭을 나눠 쓰던 문제를 고쳐, 미리 받는 목록을
     앱 설치에 꼭 필요한 작은 파일만 남겼습니다. 나머지는 실제로 볼 때 캐시에 담깁니다. */
const CACHE = 'kronos-shell-v44';
const DOC_KEY = '/index.html';
const PRECACHE = [
  '/',
  '/kronos.css?v=20261210b',
  '/assets/js/kronos-ledger.js?v=20261210e',
  '/assets/js/kronos-staff.js?v=20261210c',
  '/assets/js/qrcode-generator.js?v=20261210',
  '/manifest.json',
  '/assets/img/favicon-32.png',
  '/assets/img/icon-192.png',
  '/assets/img/icon-512.png',
  '/assets/img/apple-touch-icon.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(PRECACHE).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* 문서: 1.2초 안에 네트워크가 오면 새 화면, 늦으면 저장된 화면을 먼저 보여 주고 뒤에서 갱신 */
function timedDocument(req) {
  const cached = caches.open(CACHE)
    .then((c) => c.match(DOC_KEY).then((hit) => hit || c.match('/')))
    .catch(() => null);

  // GitHub Pages 가 문서에 max-age=600 을 주기 때문에, 그냥 fetch 하면 새 배포가 최대 10분 늦게 보입니다.
  // cache:'no-cache' 로 항상 서버에 확인(ETag)해 새 화면을 바로 받습니다.
  const network = fetch(req, { cache: 'no-cache' }).then((res) => {
    if (res && res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(DOC_KEY, copy)).catch(() => {});
    }
    return res;
  });

  return new Promise((resolve) => {
    let done = false;
    const settle = (res) => {
      if (done || !res) return;
      done = true;
      resolve(res);
    };
    const timer = setTimeout(() => { cached.then(settle); }, 1200);
    network
      .then((res) => { clearTimeout(timer); settle(res); })
      .catch(() => {
        clearTimeout(timer);
        cached.then((hit) => { settle(hit); if (!hit) settle(caches.match('/')); });
      });
  });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  const isDoc = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');

  if (isDoc) {
    e.respondWith(timedDocument(req));
    return;
  }

  // 앱 스크립트 · 스타일(버전 주소라 내용이 바뀌면 새 주소가 됩니다) — 캐시 우선
  const isAppAsset = url.pathname === '/kronos.css' || url.pathname.startsWith('/assets/js/');

  // 그 외 정적 자원: 캐시 우선 + 뒤에서 갱신
  e.respondWith(
    caches.match(req).then((hit) => {
      if (hit && isAppAsset) return hit;
      const net = fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => hit);
      return hit || net;
    })
  );
});
