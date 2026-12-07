/* 크로노스 서비스 워커 — 홈 화면 앱(PWA) 설치 조건 충족 + 가벼운 오프라인 대응
   · 문서(index.html)는 항상 네트워크 우선: 새 배포가 바로 반영됩니다.
   · 이미지·아이콘은 캐시 우선: 두 번째부터 빠르게 뜹니다. */
const CACHE = 'kronos-shell-v35';
const PRECACHE = [
  '/',
  '/index.html',
  '/manifest.json',
  '/assets/img/icon-192.png',
  '/assets/img/icon-512.png',
  '/assets/img/apple-touch-icon.png',
  '/assets/img/og_kronos.png',
  '/assets/img/wm_santa_v2.png',
  '/assets/img/hero_field_mobile.jpg?v=20261205b',
  '/assets/img/hero_field_pc.jpg?v=20261205b',
  '/assets/img/club_scorecard_preview.png?v=20261202',
  '/assets/img/hof_banner_field.jpg',
  '/assets/img/hof_trophy.png',
  '/assets/brand/emblem_wingedk.png',
  '/assets/brand/emblem_bronze.png'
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
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  const isDoc = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');

  if (isDoc) {
    // 네트워크 우선, 실패하면 캐시된 문서
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('/index.html')))
    );
    return;
  }

  // 그 외 정적 자원: 캐시 우선 + 뒤에서 갱신
  e.respondWith(
    caches.match(req).then((hit) => {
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
