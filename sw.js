/* 크로노스 서비스 워커 — 홈 화면 앱(PWA) 설치 조건 충족 + 가벼운 오프라인 대응
   · 문서(index.html)는 절대 캐시하지 않습니다(2026-12-10 사용자 지시).
     - 저장도, 꺼내 쓰지도 않음 → PC·휴대폰 모두 서버의 최신 화면 한 번만 뜹니다.
     - "옛날 화면이 먼저 떴다가 바뀌는" 현상을 원천 차단합니다.
     - 문서 요청은 fetch(req, { cache: 'no-store' })로 항상 서버 최신본을 받습니다.
     - 완전히 오프라인일 때만 간단한 안내 화면을 보여 줍니다(옛 화면은 절대 보여 주지 않음).
   · 정적 자원(kronos.css · 앱 스크립트 · 아이콘)만 캐시합니다. 버전 주소(?v=…)라 내용이 바뀌면
     주소가 바뀌므로 재방문부터는 캐시에서 즉시 뜹니다.
   · 2026-12-08: index.html 을 1.8MB → 236KB 로 줄이고 앱 스크립트(kronos-app.js)·스타일(kronos.css)을
     버전 주소(?v=20261208)로 분리했습니다.
   · 2026-12-08: 첫 방문 때 서비스워커가 큰 이미지(히어로 사진 1MB · 산타 1MB · 스코어카드 0.5MB 등)를
     한꺼번에 내려받아 첫 화면 로딩과 대역폭을 나눠 쓰던 문제를 고쳐, 미리 받는 목록을
     앱 설치에 꼭 필요한 작은 파일만 남겼습니다. 나머지는 실제로 볼 때 캐시에 담깁니다.
   · 2026-12-10: 문서 캐시 완전 제거 — CACHE 를 kronos-shell-v45 로 올리고, 활성화할 때
     남아 있는 모든 크로노스 캐시의 문서(index.html · /) 항목까지 지웁니다. */
const CACHE = 'kronos-shell-v45';
const PRECACHE = [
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

/* 완전 오프라인일 때만 보이는 안내 화면 — 옛 화면 대신 이것만 보여 줍니다. */
const OFFLINE_HTML = '<!doctype html><html lang="ko"><head><meta charset="utf-8" />'
  + '<meta name="viewport" content="width=device-width, initial-scale=1" />'
  + '<title>KRONOS | 연결 확인</title>'
  + '<style>'
  + 'html,body{margin:0;height:100%}'
  + 'body{display:flex;align-items:center;justify-content:center;background:#0D1B2A;color:#F3DFB4;'
  + 'font-family:"Pretendard Variable",Pretendard,"Malgun Gothic","Apple SD Gothic Neo",system-ui,sans-serif;text-align:center;padding:24px}'
  + 'b{display:block;font-size:20px;letter-spacing:.02em;margin-bottom:10px}'
  + 'p{margin:0 0 22px;font-size:14.5px;line-height:1.7;color:#CBD6E4}'
  + 'a{display:inline-block;padding:12px 26px;border-radius:999px;border:1px solid rgba(212,175,55,.6);'
  + 'background:rgba(200,174,125,.16);color:#F3DFB4;text-decoration:none;font-size:14px;font-weight:700}'
  + '</style></head><body><div>'
  + '<b>인터넷 연결을 확인해 주세요</b>'
  + '<p>지금은 서버에 연결할 수 없습니다.<br />연결이 되면 새로 고침해 주세요.</p>'
  + '<a href="/">새로 고침</a>'
  + '</div></body></html>';

function offlinePage() {
  return new Response(OFFLINE_HTML, {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(PRECACHE).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

/* 활성화 — 구버전 캐시(kronos-shell-*)를 모두 지우고, 어느 캐시에 남아 있든
   문서(index.html · /) 항목은 전부 삭제합니다. */
function purgeDocumentEntries() {
  return caches.keys()
    .then((keys) => Promise.all(keys.map((name) => {
      if (name !== CACHE && name.indexOf('kronos-shell') !== 0) return null;
      return caches.open(name).then((c) => c.keys().then((reqs) => Promise.all(reqs.map((req) => {
        let u;
        try { u = new URL(req.url); } catch (err) { return null; }
        if (u.origin !== location.origin) return null;
        const isDocEntry = req.mode === 'navigate'
          || u.pathname === '/'
          || u.pathname === '/index.html'
          || /\/index\.html$/.test(u.pathname);
        return isDocEntry ? c.delete(req) : null;
      })))).catch(() => null);
    })));
}

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(purgeDocumentEntries)
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  const isDoc = req.mode === 'navigate'
    || (req.headers.get('accept') || '').includes('text/html')
    || url.pathname === '/'
    || url.pathname === '/index.html';

  /* 문서 — 캐시 저장·조회 없이 오직 서버 최신본. 실패(오프라인)하면 안내 화면만. */
  if (isDoc) {
    e.respondWith(
      fetch(req, { cache: 'no-store' }).catch(() => offlinePage())
    );
    return;
  }

  // 앱 스크립트 · 스타일(버전 주소라 내용이 바뀌면 새 주소가 됩니다) — 캐시 우선
  const isAppAsset = url.pathname === '/kronos.css' || url.pathname.startsWith('/assets/js/');

  // 그 외 정적 자원: 캐시 우선 + 뒤에서 갱신 (문서는 위에서 이미 걸러졌습니다)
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
