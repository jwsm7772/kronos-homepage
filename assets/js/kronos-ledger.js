/* ============================================================================
   수입·지출 웹 장부 — 관리자 2차 비밀번호 잠금 (KPPGF / KRONOS 공통 모듈)
   · 이 파일 하나가 두 사이트에 같은 코드로 들어갑니다(위 SITE CONFIG 만 다름).
   · DB: supabase/add_accounting_ledger_20261210.sql 의 accounting_* RPC 만 사용합니다.
   · 화면: 관리자 툴바 [📒 수입·지출 장부] → 2차 비밀번호 → 장부 화면
   · 폰트: Pretendard 고딕 계열만 (index.html 의 --sans 를 그대로 물려받습니다)
   ============================================================================ */
(function () {
  'use strict';
  if (window.__ledgerLoaded) return;
  window.__ledgerLoaded = true;

  /* ===== SITE CONFIG START ===== */
  var CFG = {
    site: 'kronos',
    siteLabel: '크로노스',
    brand: 'KRONOS',
    bookName: '크로노스 수입·지출 장부',
    filePrefix: 'KRONOS',
    sqlPath: 'documents/kronos-homepage/supabase/add_accounting_ledger_20261210.sql',
    storageKey: 'kronos_ledger_token_v1',
    db: function () { return (window.KronosDB && window.KronosDB.config) || null; },
    adminSecret: function () { return (window.KronosDB && window.KronosDB.adminSecret) ? window.KronosDB.adminSecret() : ''; },
    isAdmin: function () { return !!(window.KronosDB && window.KronosDB.isAdmin && window.KronosDB.isAdmin()); },
    /* 1차 관리자 로그인/로그아웃 알림(장부 2차 잠금을 다시 걸 때 씁니다) */
    adminEvent: 'kronos:admin',
    /* 2026-12-10 보안 패치 — 1차 관리자가 '대표자 마스터'로 로그인한 상태인지 */
    isAdminMaster: function () {
      var db = window.KronosDB;
      return !!(db && db.isAdmin && db.isAdmin() && db.isMaster && db.isMaster());
    },
    /* 개인사업자 세무 기준 — 매출 / 매입 / 경비 */
    categories: {
      income: [
        { name: '매출', items: ['용품판매', '대회대행', '기타 매출'] }
      ],
      expense: [
        { name: '매입', items: ['용품사입', '제작비'] },
        { name: '경비', items: ['택배·배송비', '식대', '접대비', '구독/서버', '출장/교통', '소모품', '인건비', '기타 경비'] }
      ]
    },
    spenders: ['이승민 대표', '크로노스 공용'],
    methods: ['사업용 체크카드', '법인카드', '계좌이체', '현금', '개인 사비'],
    defaultMethod: '사업용 체크카드',
    exportTitle: '크로노스(KRONOS) 수입·지출 장부'
  };
  /* ===== SITE CONFIG END ===== */

  var ROLES = [
    { key: 'master', label: '대표자 마스터', desc: '전체 열람·입력·수정·삭제·이력·2차 비번 설정' },
    { key: 'secretary', label: '사무국장', desc: '열람·입력·수정 (삭제·이력 불가)' },
    { key: 'treasurer', label: '총무', desc: '열람·입력·수정 (삭제·이력 불가)' },
    { key: 'viewer', label: '열람전용', desc: '보기만 (엑셀·다운로드 불가)' }
  ];
  var ROLE_LABEL = { master: '대표자 마스터', secretary: '사무국장', treasurer: '총무', viewer: '열람전용' };
  var CAN_WRITE = { master: true, secretary: true, treasurer: true, viewer: false };
  var canDelete = function (r) { return r === 'master'; };

  /* 2026-12-10 보안 패치 ------------------------------------------------
     장부 2차 비밀번호의 '최초 설정·변경'은 1차 관리자가 대표자(마스터)이고,
     장부 2차 잠금도 마스터일 때만 됩니다. 사무국장·직원(staff) 1차 로그인으로는
     설정 화면 자체를 열지 않고 안내만 보여 줍니다(DB RPC 도 같은 규칙으로 막습니다). */
  var SETUP_DENIED = '아직 대표자(마스터)가 장부 2차 비밀번호를 설정하지 않았습니다. 대표자 마스터로 로그인한 뒤 2차 비밀번호를 먼저 설정해 주세요.';
  function adminMasterNow() {
    try { return !!(CFG.isAdminMaster && CFG.isAdminMaster()); } catch (e) { return false; }
  }
  function canManagePw() { return adminMasterNow() && S.role === 'master'; }
  function canDeleteNow() { return canDelete(S.role) && adminMasterNow(); }

  /* 2026-12-10 — 엑셀·영수증 ZIP·영수증 사진 내려받기는 대표자·사무국장·총무만.
     열람전용(viewer)은 화면에서 보기만 합니다(버튼 숨김 + 함수 차단). */
  function canDownload() { return !!CAN_WRITE[S.role]; }

  /* 2026-12-10 — 장부 전용 열람 주소(?ledger=1)
     회장님·감사님께 장부만 보여 드리는 주소입니다. 1차 관리자 로그인 없이
     장부 2차 비밀번호만으로 들어오고, 이 주소에서는 2차 비밀번호 설정 화면을 열지 않습니다. */
  var STANDALONE = false;
  function queryWantsLedger() {
    try { return /(?:^|[?&])ledger(?:=1)?(?:&|$)/.test(location.search || ''); } catch (e) { return false; }
  }
  function standaloneLink() {
    var base = location.origin + location.pathname.replace(/index\.html$/, '');
    return base + '?ledger=1';
  }

  var S = {
    built: false,
    token: '',
    role: '',
    adminMaster: false,
    configured: false,
    needsSetup: false,
    entries: [],
    spenders: [],
    years: [],
    filter: { year: '', month: '', spender: '', tx: '' },
    tab: 'list',
    loaded: false,
    busy: false,
    editing: null,
    pendingReceipt: null,   /* { data, name } — 압축된 사진 */
    receiptTarget: ''
  };

  /* ---------------- 작은 도구들 ---------------- */
  function q(sel, root) { return (root || document).querySelector(sel); }
  function qa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function won(n) {
    var v = Number(n || 0);
    if (!isFinite(v)) v = 0;
    return v.toLocaleString('ko-KR') + '원';
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function nowLabel(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' +
           pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function safeName(v) {
    return String(v || '').replace(/[\\/:*?"<>|\r\n\t]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40) || '영수증';
  }

  /* ---------------- 토스트 ---------------- */
  function toast(msg, sub) {
    var host = q('#lgdToast');
    if (!host) { try { alert(msg + (sub ? '\n' + sub : '')); } catch (e) {} return; }
    host.innerHTML = '<b>' + esc(msg) + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '');
    host.classList.add('on');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { host.classList.remove('on'); }, 3600);
  }

  /* ---------------- DB (PostgREST RPC) ---------------- */
  function rpc(name, args, timeout) {
    var c = CFG.db();
    if (!c || !c.url || !c.key) {
      return Promise.resolve({ ok: false, status: 0, offline: true, data: null });
    }
    var base = String(c.url).replace(/\/+$/, '');
    var ctrl = null, timer = null, init = {
      method: 'POST',
      cache: 'no-store',
      headers: { apikey: c.key, Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(args || {})
    };
    if (typeof window.AbortController !== 'undefined') {
      ctrl = new window.AbortController();
      init.signal = ctrl.signal;
    }
    var run = fetch(base + '/rest/v1/rpc/' + name, init).then(function (res) {
      return res.text().then(function (txt) {
        var data = null;
        try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = txt; }
        return { ok: res.ok, status: res.status, data: data };
      });
    }).catch(function (err) {
      return { ok: false, status: 0, offline: true, error: String((err && err.message) || err) };
    });
    var guard = new Promise(function (resolve) {
      timer = setTimeout(function () {
        try { if (ctrl) ctrl.abort(); } catch (e) {}
        resolve({ ok: false, status: 0, offline: true, error: 'timeout' });
      }, timeout || 15000);
    });
    return Promise.race([run, guard]).then(function (r) {
      clearTimeout(timer);
      return r;
    });
  }
  /* RPC 응답 → { ok, data } · 함수 미설치(404)와 잠금 만료를 구분합니다 */
  function call(name, args, timeout) {
    return rpc(name, args, timeout).then(function (r) {
      var d = r.data || {};
      /* 함수가 돌려준 jsonb({ok:...})가 곧 답입니다 — 본문 안의 401/403/409/423 도 그대로 전달합니다. */
      if (d && typeof d === 'object' && typeof d.ok === 'boolean') return d;
      if (r.status === 404 || r.status === 400) {
        /* PGRST202 = 함수 없음. 400 은 인자 오류일 수 있으므로 본문을 함께 봅니다. */
        var raw = JSON.stringify(d || {});
        if (r.status === 404 || /PGRST202|does not exist|schema cache/i.test(raw)) {
          return { ok: false, error: 'NOT_INSTALLED', status: r.status };
        }
        return { ok: false, error: 'BAD_REQUEST', status: r.status, message: raw.slice(0, 200) };
      }
      if (r.status === 0 || r.offline) return { ok: false, error: 'OFFLINE' };
      return { ok: false, error: 'SERVER', status: r.status };
    });
  }
  function errText(r) {
    if (!r) return '알 수 없는 문제가 생겼습니다.';
    if (r.error === 'OFFLINE') return '지금은 서버에 연결할 수 없습니다 — 인터넷 연결을 확인해 주세요.';
    if (r.error === 'NOT_INSTALLED') return '장부 DB가 아직 설치되지 않았습니다 — Supabase SQL Editor에서 ' + CFG.sqlPath + ' 를 실행해 주세요.';
    if (r.error === 'TOKEN') return '장부 잠금이 풀렸습니다 — 2차 비밀번호를 다시 입력해 주세요.';
    if (r.error === 'FORBIDDEN') return r.message || '이 작업은 마스터만 할 수 있습니다.';
    if (r.error === 'LOCKED') return r.message || '2차 비밀번호를 여러 번 틀렸습니다 — 잠시 뒤 다시 시도해 주세요.';
    return r.message || '저장하지 못했습니다 — 잠시 후 다시 시도해 주세요.';
  }

  /* ---------------- 토큰 보관 ----------------
     2026-12-10 보안 패치
       · 장부 2차 세션을 sessionStorage 에만 둡니다 — 브라우저·탭을 닫으면 자동으로 잠깁니다.
       · 발급 당시의 1차 관리자 역할('master'|'staff'|'')을 함께 적어 두고,
         1차 로그인이 바뀌거나 비면(로그아웃) 곧바로 폐기합니다. */
  function adminRoleNow() {
    try {
      if (!CFG.isAdmin || !CFG.isAdmin()) return '';
      return (CFG.isAdminMaster && CFG.isAdminMaster()) ? 'master' : 'staff';
    } catch (e) { return ''; }
  }
  /* 예전 브라우저에 남은 14일짜리 토큰은 지웁니다(한 번만). */
  function dropLegacyToken() {
    try { localStorage.removeItem(CFG.storageKey); } catch (e) {}
  }
  function tokenGet() {
    try {
      var raw = sessionStorage.getItem(CFG.storageKey);
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (!o || !o.token) return null;
      if (o.exp && new Date(o.exp).getTime() < Date.now()) return null;
      return o;
    } catch (e) { return null; }
  }
  function tokenSet(token, role, exp) {
    try {
      sessionStorage.setItem(CFG.storageKey, JSON.stringify({
        token: token, role: role, exp: exp || '', adm: adminRoleNow()
      }));
    } catch (e) {}
  }
  function tokenClear() {
    try { sessionStorage.removeItem(CFG.storageKey); } catch (e) {}
    S.token = ''; S.role = ''; S.loaded = false;
  }
  /* 1차 로그인이 바뀌면(마스터→직원 · 로그아웃) 장부 2차 잠금을 즉시 다시 겁니다. */
  function onAdminSessionChanged() {
    var saved = tokenGet();
    if (!saved || !saved.token) return;
    if ((saved.adm || '') === adminRoleNow()) return;
    tokenClear();
    if (S.built && q('#lgdRoot') && q('#lgdRoot').classList.contains('on')) {
      renderLock('관리자 로그인이 바뀌어 장부 2차 잠금을 다시 겁니다 — 2차 비밀번호를 입력해 주세요', 'info');
    }
  }

  /* ---------------- 화면 뼈대 ---------------- */
  function build() {
    if (S.built) return;
    var root = document.createElement('div');
    root.id = 'lgdRoot';
    root.className = 'lgd';
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML =
      '<div class="lgd__scrim" data-lgd-close="1"></div>' +
      '<div class="lgd__sheet" role="dialog" aria-modal="true" aria-labelledby="lgdTitle">' +
        '<div class="lgd__hd">' +
          '<div class="lgd__ttl"><b id="lgdTitle">📒 ' + esc(CFG.bookName) + '</b>' +
            '<span class="lgd__sub">' + esc(CFG.brand) + ' ADMIN · 2차 비밀번호 잠금</span></div>' +
          '<span class="lgd__role" id="lgdRoleBadge" hidden></span>' +
          '<button type="button" class="lgd__lockNow" id="lgdLockNow" data-act="lockNow" hidden title="지금 바로 장부 2차 세션을 잠급니다">🔒 장부 잠금</button>' +
          '<button type="button" class="lgd__x" id="lgdClose" aria-label="장부 닫기">✕</button>' +
        '</div>' +
        '<div class="lgd__body" id="lgdBody"></div>' +
      '</div>' +

      /* 입력·수정 폼 */
      '<div class="lgd__panelWrap" id="lgdFormPanel" aria-hidden="true">' +
        '<div class="lgd__panelScrim" data-lgd-form-close="1"></div>' +
        '<div class="lgd__panel lgd__panel--form" role="dialog" aria-modal="true" aria-labelledby="lgdFormTitle">' +
          '<div class="lgd__panelHd"><b id="lgdFormTitle">새 내역 입력</b>' +
            '<button type="button" class="lgd__x" id="lgdFormClose" aria-label="닫기">✕</button></div>' +
          '<div class="lgd__panelBd" id="lgdFormBody"></div>' +
        '</div>' +
      '</div>' +

      /* 영수증 확대 */
      '<div class="lgd__panelWrap" id="lgdReceiptPanel" aria-hidden="true">' +
        '<div class="lgd__panelScrim" data-lgd-receipt-close="1"></div>' +
        '<div class="lgd__panel lgd__panel--receipt" role="dialog" aria-modal="true" aria-labelledby="lgdReceiptTitle">' +
          '<div class="lgd__panelHd"><b id="lgdReceiptTitle">영수증</b>' +
            '<button type="button" class="lgd__x" id="lgdReceiptClose" aria-label="닫기">✕</button></div>' +
          '<div class="lgd__panelBd" id="lgdReceiptBody"></div>' +
        '</div>' +
      '</div>' +

      /* 변경 이력 */
      '<div class="lgd__panelWrap" id="lgdHistPanel" aria-hidden="true">' +
        '<div class="lgd__panelScrim" data-lgd-hist-close="1"></div>' +
        '<div class="lgd__panel lgd__panel--hist" role="dialog" aria-modal="true" aria-labelledby="lgdHistTitle">' +
          '<div class="lgd__panelHd"><b id="lgdHistTitle">🕘 변경 이력</b>' +
            '<button type="button" class="lgd__x" id="lgdHistClose" aria-label="닫기">✕</button></div>' +
          '<div class="lgd__panelBd" id="lgdHistBody"></div>' +
        '</div>' +
      '</div>';

    if (!document.getElementById('lgdLockNowCss')) {
      var lockCss = document.createElement('style');
      lockCss.id = 'lgdLockNowCss';
      lockCss.textContent =
        '.lgd__lockNow{margin-left:auto;flex:none;display:inline-flex;align-items:center;gap:5px;padding:8px 12px;border-radius:999px;' +
        'border:1px solid rgba(255,255,255,.3);background:rgba(255,255,255,.1);color:#fff;font-size:12px;font-weight:800;' +
        'cursor:pointer;font-family:inherit;white-space:nowrap}' +
        '.lgd__lockNow:hover{background:rgba(255,255,255,.22)}' +
        '.lgd__lockNow[hidden]{display:none}';
      document.head.appendChild(lockCss);
    }
    document.body.appendChild(root);
    var th = document.createElement('div');
    th.id = 'lgdToast';
    th.className = 'lgd__toast';
    th.setAttribute('role', 'status');
    th.setAttribute('aria-live', 'polite');
    document.body.appendChild(th);
    S.built = true;

    root.addEventListener('click', function (e) {
      var t = e.target;
      if (t.closest('[data-lgd-close]')) { closeLedger(); return; }
      if (t.closest('[data-lgd-form-close]')) { closePanel('lgdFormPanel'); return; }
      if (t.closest('[data-lgd-receipt-close]')) { closePanel('lgdReceiptPanel'); return; }
      if (t.closest('[data-lgd-hist-close]')) { closePanel('lgdHistPanel'); return; }
      var act = t.closest('[data-act]');
      if (act) { onAct(act.getAttribute('data-act'), act); }
    });
    q('#lgdClose', root).addEventListener('click', closeLedger);
    q('#lgdFormClose', root).addEventListener('click', function () { closePanel('lgdFormPanel'); });
    q('#lgdReceiptClose', root).addEventListener('click', function () { closePanel('lgdReceiptPanel'); });
    q('#lgdHistClose', root).addEventListener('click', function () { closePanel('lgdHistPanel'); });

    /* 뒤로 가기 — 사이트 공통 스택(__pickleBack)에 이겨 둡니다 */
    if (window.__pickleBack && window.__pickleBack.register) {
      window.__pickleBack.register(function () {
        if (q('#lgdReceiptPanel') && q('#lgdReceiptPanel').classList.contains('on')) { closePanel('lgdReceiptPanel'); return true; }
        if (q('#lgdHistPanel') && q('#lgdHistPanel').classList.contains('on')) { closePanel('lgdHistPanel'); return true; }
        if (q('#lgdFormPanel') && q('#lgdFormPanel').classList.contains('on')) { closePanel('lgdFormPanel'); return true; }
        if (q('#lgdRoot') && q('#lgdRoot').classList.contains('on')) { closeLedger(true); return true; }
        return false;
      });
    }
    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape') return;
      var order = ['lgdReceiptPanel', 'lgdHistPanel', 'lgdFormPanel'];
      for (var i = 0; i < order.length; i++) {
        var p = q('#' + order[i]);
        if (p && p.classList.contains('on')) { closePanel(order[i]); return; }
      }
    });
  }

  function openPanel(id) {
    var p = q('#' + id);
    if (!p) return;
    p.classList.add('on');
    p.setAttribute('aria-hidden', 'false');
    document.body.classList.add('lgd-lock');
    /* 뒤로 가기 기록은 사이트 공통 스택(#lgdRoot·#lgdFormPanel …)이 자동으로 쌓습니다 */
  }
  function closePanel(id) {
    var p = q('#' + id);
    if (!p || !p.classList.contains('on')) return;
    p.classList.remove('on');
    p.setAttribute('aria-hidden', 'true');
    if (!q('#lgdRoot').classList.contains('on')) document.body.classList.remove('lgd-lock');
  }

  function openLedger() {
    build();
    if (!STANDALONE && (!CFG.isAdmin() || !CFG.adminSecret())) {
      toast('관리자 로그인 후 열 수 있습니다', '관리자 모드로 들어온 뒤 📒 수입·지출 장부를 눌러 주세요');
      return;
    }
    var root = q('#lgdRoot');
    root.classList.add('on');
    root.setAttribute('aria-hidden', 'false');
    document.body.classList.add('lgd-lock');
    /* 뒤로 가기 기록은 사이트 공통 스택(#lgdRoot)이 자동으로 쌓습니다 */

    S.adminMaster = adminMasterNow();
    var saved = tokenGet();
    /* 1차 관리자 역할이 바뀌었거나(마스터→직원) 로그아웃됐으면 2차 잠금을 다시 겁니다. */
    if (saved && saved.token && (saved.adm || '') !== adminRoleNow()) {
      tokenClear();
      renderLock('관리자 로그인이 바뀌어 장부 2차 잠금을 다시 겁니다 — 2차 비밀번호를 입력해 주세요', 'info');
      return;
    }
    /* 공용 기기 보호 — 대표자(마스터) 1차 로그인이 아닌데 브라우저에 남아 있던
       마스터 장부 잠금(14일 토큰)은 버리고 2차 비밀번호를 다시 받습니다. */
    if (saved && saved.token && saved.role === 'master' && !S.adminMaster) {
      tokenClear();
      renderLock('마스터 장부 잠금은 대표자(마스터) 로그인 상태에서만 이어집니다 — 사무국장·총무·열람전용 2차 비밀번호를 입력해 주세요', 'info');
      return;
    }
    if (saved && saved.token) {
      S.token = saved.token;
      S.role = saved.role || '';
      renderMain(true);   /* 토큰으로 바로 시도 */
    } else {
      renderLock();
    }
  }
  function closeLedger(silent) {
    var root = q('#lgdRoot');
    if (!root) return;
    /* 열람 전용 주소(?ledger=1)에서는 화면을 닫아 빈 화면이 되지 않게 그대로 둡니다. */
    if (STANDALONE) return;
    ['lgdFormPanel', 'lgdReceiptPanel', 'lgdHistPanel'].forEach(function (id) {
      var p = q('#' + id);
      if (p) { p.classList.remove('on'); p.setAttribute('aria-hidden', 'true'); }
    });
    root.classList.remove('on');
    root.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('lgd-lock');
  }

  /* ---------------- 1) 잠금 화면 (2차 비밀번호) ---------------- */
  function renderLock(msg, kind) {
    var body = q('#lgdBody');
    q('#lgdRoleBadge').hidden = true;
    var lockBtn = q('#lgdLockNow');
    if (lockBtn) lockBtn.hidden = true;   /* 잠금 화면에서는 [🔒 장부 잠금] 숨김 */
    body.innerHTML =
      '<div class="lgd__lock">' +
        '<div class="lgd__lockCard">' +
          '<div class="lgd__lockIco" aria-hidden="true">🔒</div>' +
          '<h3>2차 비밀번호를 입력하세요</h3>' +
          '<p class="lgd__hint">' + (STANDALONE
            ? '받은 장부 2차 비밀번호를 넣어 주세요. 역할(대표자 마스터·사무국장·총무·열람전용)마다 비밀번호가 다릅니다.'
            : '이 장부는 관리자 로그인과 <b>따로</b> 한 번 더 잠깁니다. 대표자 마스터·사무국장·총무·열람전용 중 받은 비밀번호를 넣어 주세요.') + '</p>' +
          '<form id="lgdLockForm" novalidate>' +
            '<input id="lgdLockPw" type="password" autocomplete="current-password" placeholder="장부 2차 비밀번호" aria-label="장부 2차 비밀번호" />' +
            '<p class="lgd__err" id="lgdLockErr"></p>' +
            '<button type="submit" class="lgd__ok" id="lgdLockOk">장부 열기</button>' +
          '</form>' +
          '<p class="lgd__foot">5회 연속 틀리면 15분 동안 잠깁니다. ' + (STANDALONE
            ? '비밀번호가 기억나지 않으면 대표자(마스터)에게 새로 정해 달라고 하세요.'
            : '비밀번호를 잊었거나 새로 정하려면 <b>대표자(마스터)만</b> [🔐 2차 비번 설정]에서 할 수 있습니다.') + '</p>' +
        '</div>' +
      '</div>';
    var err = q('#lgdLockErr');
    if (msg) { err.textContent = msg; err.classList.add('on'); err.classList.toggle('is-bad', kind !== 'info'); }
    var form = q('#lgdLockForm');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      doLogin();
    });
    setTimeout(function () { var i = q('#lgdLockPw'); if (i) i.focus(); }, 180);
  }

  function doLogin() {
    var pw = (q('#lgdLockPw') || {}).value || '';
    var err = q('#lgdLockErr'), btn = q('#lgdLockOk');
    if (!pw) { showErr(err, '비밀번호를 입력해 주세요'); return; }
    if (btn) { btn.disabled = true; btn.textContent = '확인 중…'; }
    call('accounting_login', { p_site: CFG.site, p_password: pw, p_admin_token: CFG.adminSecret() }).then(function (r) {
      if (btn) { btn.disabled = false; btn.textContent = '장부 열기'; }
      if (!r.ok) {
        if (r.error === 'NOT_INSTALLED') { fatalInstall(); return; }
        if (r.error === 'NOT_CONFIGURED') { tokenClear(); renderSetupBlocked(); return; }
        /* 예전 DB(패치 전)는 미설정 상태를 401 DENIED 로 돌려줍니다 — 같은 안내로 받습니다. */
        if (r.error === 'DENIED' && String(r.message || '').indexOf('아직 2차 비밀번호가') >= 0) {
          tokenClear(); renderSetupBlocked(); return;
        }
        showErr(err, errText(r));
        return;
      }
      S.token = r.token || '';
      S.role = r.role || '';
      S.configured = r.configured !== false;
      S.needsSetup = !!r.needs_setup;
      tokenSet(S.token, S.role, r.expires_at);
      var pwEl = q('#lgdLockPw'); if (pwEl) pwEl.value = '';
      if (S.needsSetup) {
        /* 미설정 상태 — 1차 관리자가 대표자(마스터)일 때만 설정 폼을 엽니다. */
        if (!adminMasterNow()) { tokenClear(); renderSetupBlocked(); return; }
        renderSetup(true);
        return;
      }
      renderMain();
    });
  }
  function showErr(el, msg) {
    if (!el) { toast('확인해 주세요', msg); return; }
    el.textContent = msg;
    el.classList.add('on');
  }

  function fatalInstall() {
    q('#lgdBody').innerHTML =
      '<div class="lgd__lock"><div class="lgd__lockCard">' +
        '<div class="lgd__lockIco" aria-hidden="true">🧩</div>' +
        '<h3>장부 DB가 아직 설치되지 않았습니다</h3>' +
        '<p class="lgd__hint">Supabase 대시보드 → SQL Editor 에서 아래 파일을 한 번 실행하면 바로 쓸 수 있습니다. 화면은 설치 전에도 안전하게 안내만 합니다.</p>' +
        '<code class="lgd__code">' + esc(CFG.sqlPath) + '</code>' +
        '<p class="lgd__foot">설치 후에도 이 안내가 보이면 새로고침(Ctrl+Shift+R)해 주세요.</p>' +
        '<button type="button" class="lgd__ok" data-act="reload">새로고침</button>' +
      '</div></div>';
  }

  /* ---------------- 2) 첫 설정 / 2차 비번 설정 ---------------- */
  function renderSetup(first) {
    /* 1차 관리자가 대표자(마스터)가 아니면 설정 폼은 어떤 경우에도 열지 않습니다. */
    if (!adminMasterNow()) { renderSetupBlocked(); return; }
    var body = q('#lgdBody');
    q('#lgdRoleBadge').hidden = true;
    var rows = ROLES.map(function (r) {
      return '<div class="lgd__pwRow" data-role="' + r.key + '">' +
        '<div class="lgd__pwInfo"><b>' + esc(r.label) + '</b><span>' + esc(r.desc) + '</span></div>' +
        '<div class="lgd__pwSet">' +
          '<input type="password" autocomplete="new-password" data-pw="' + r.key + '" placeholder="8자 이상 새 비밀번호" aria-label="' + esc(r.label) + ' 새 비밀번호" />' +
          '<button type="button" class="lgd__mini" data-act="setpw" data-role="' + r.key + '">저장</button>' +
        '</div>' +
      '</div>';
    }).join('');
    body.innerHTML =
      '<div class="lgd__setup">' +
        '<div class="lgd__setupHd">' +
          '<h3>' + (first ? '🔐 장부 2차 비밀번호를 처음 정합니다' : '🔐 장부 2차 비밀번호 설정') + '</h3>' +
          '<p>역할마다 다른 비밀번호를 정해 주세요. <b>대표자 마스터</b>는 반드시 먼저 정해야 합니다. ' +
          '비밀번호는 bcrypt 해시로만 저장되고 화면·코드 어디에도 남지 않습니다.</p>' +
        '</div>' +
        '<div class="lgd__pwList">' + rows + '</div>' +
        '<p class="lgd__err" id="lgdSetErr"></p>' +
        (first
          ? '<div class="lgd__setupBtns"><button type="button" class="lgd__ok" data-act="afterSetup">장부 열기</button></div>'
          : '<div class="lgd__setupBtns"><button type="button" class="lgd__ghost" data-act="backMain">장부로 돌아가기</button></div>') +
        '<p class="lgd__foot">사무국장·총무·열람전용 비밀번호는 나중에 정해도 됩니다. 같은 값을 두 역할에 쓸 수 없습니다.</p>' +
      '</div>';
    if (!first) { /* 설정 화면에서도 현재 역할 배지를 보여 줍니다 */ }
    badge();
  }

  /* 설정 폼 대신 보여 주는 안내 — 사무국장·직원(staff) 1차 로그인일 때 */
  function renderSetupBlocked() {
    var body = q('#lgdBody');
    if (!body) return;
    q('#lgdRoleBadge').hidden = true;
    body.innerHTML =
      '<div class="lgd__lock"><div class="lgd__lockCard">' +
        '<div class="lgd__lockIco" aria-hidden="true">🔐</div>' +
        '<h3>2차 비밀번호 설정·변경은 대표자(마스터)만</h3>' +
        '<p class="lgd__hint">' + esc(SETUP_DENIED) + '</p>' +
        (STANDALONE
          ? '<p class="lgd__hint">이 주소는 <b>장부 열람 전용</b>입니다. 2차 비밀번호 설정·변경은 대표자 마스터가 사이트 관리자 화면의 📒 수입·지출 장부에서 합니다.</p>'
          : '<p class="lgd__hint">지금 1차 관리자는 <b>사무국장·직원(staff)</b> 권한입니다. 장부는 받은 2차 비밀번호로 열 수 있지만, 2차 비밀번호를 새로 정하거나 바꾸는 일은 대표자 마스터만 할 수 있습니다.</p>') +
        '<div class="lgd__setupBtns"><button type="button" class="lgd__ghost" data-act="backLock">2차 비밀번호 입력으로 돌아가기</button></div>' +
      '</div></div>';
  }

  /* [🔒 장부 잠금] — 원할 때 바로 2차 잠금을 겁니다. */
  function lockNow() {
    tokenClear();
    closePanel('lgdFormPanel');
    renderLock('장부를 잠갔습니다 — 2차 비밀번호를 다시 입력해 주세요', 'info');
    toast('장부를 잠갔습니다', '다시 열려면 장부 2차 비밀번호를 입력해 주세요');
  }

  /* 장부 열람 전용 주소 복사 — 회장님·감사님께 그대로 보내면 장부만 열립니다. */
  function copyLedgerLink() {
    var url = standaloneLink();
    var done = function () {
      toast('열람 전용 링크를 복사했습니다', url + ' — 회장님·감사님께 보내면 장부만 열립니다(2차 비밀번호 필요)');
    };
    var fallback = function () {
      try {
        var ta = document.createElement('textarea');
        ta.value = url;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-1000px';
        document.body.appendChild(ta);
        ta.select();
        var okCopy = document.execCommand('copy');
        document.body.removeChild(ta);
        if (okCopy) { done(); return; }
      } catch (e) {}
      toast('주소를 복사하지 못했습니다', url);
    };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done).catch(fallback);
        return;
      }
    } catch (e) {}
    fallback();
  }

  function setPassword(roleKey) {
    if (!canManagePw()) {
      renderSetupBlocked();
      return;
    }
    var input = q('[data-pw="' + roleKey + '"]');
    var err = q('#lgdSetErr');
    var pw = input ? input.value : '';
    if (pw.length < 8) { showErr(err, '2차 비밀번호는 8자 이상으로 정해 주세요'); return; }
    var btn = q('[data-act="setpw"][data-role="' + roleKey + '"]');
    if (btn) { btn.disabled = true; btn.textContent = '저장 중…'; }
    call('accounting_set_passwords', {
      p_site: CFG.site, p_ledger_token: S.token, p_role_target: roleKey, p_new_password: pw,
      p_admin_token: CFG.adminSecret()   /* 2026-12-10 — DB 가 1차 관리자 마스터 여부를 다시 확인합니다 */
    }).then(function (r) {
      if (btn) { btn.disabled = false; btn.textContent = '저장'; }
      if (!r.ok) {
        if (r.error === 'NOT_INSTALLED') {
          showErr(err, 'DB 패치가 필요합니다 — Supabase SQL Editor에서 supabase/patch_accounting_master_only_20261210.sql 을 한 번 실행해 주세요.');
          return;
        }
        showErr(err, errText(r));
        return;
      }
      if (input) input.value = '';
      toast(r.message || '저장했습니다', ROLE_LABEL[roleKey] + ' 비밀번호를 정했습니다');
      if (err) { err.textContent = ''; err.classList.remove('on'); }
      var row = q('.lgd__pwRow[data-role="' + roleKey + '"]');
      if (row) row.classList.add('is-done');
    });
  }

  /* ---------------- 3) 장부 본 화면 ---------------- */
  function syncLockBtn() {
    var b = q('#lgdLockNow');
    if (b) b.hidden = !S.token;
  }

  function badge() {
    syncLockBtn();
    var b = q('#lgdRoleBadge');
    if (!b) return;
    if (!S.role) { b.hidden = true; return; }
    b.hidden = false;
    b.className = 'lgd__role lgd__role--' + S.role;
    b.textContent = (S.role === 'master' ? '👑 ' : S.role === 'viewer' ? '👁 ' : '🧾 ') + (ROLE_LABEL[S.role] || S.role);
  }

  function renderMain(resuming) {
    var body = q('#lgdBody');
    q('#lgdRoleBadge').hidden = false;
    body.innerHTML =
      '<div class="lgd__sum" id="lgdSum"></div>' +
      '<div class="lgd__bar" id="lgdBar"></div>' +
      '<div class="lgd__acts" id="lgdActs"></div>' +
      '<div class="lgd__note" id="lgdNote"></div>' +
      '<div class="lgd__wrap" id="lgdWrap"><div class="lgd__empty">불러오는 중…</div></div>';
    badge();
    renderBar();
    renderActs();
    loadEntries(resuming);
  }

  function renderBar() {
    var bar = q('#lgdBar');
    if (!bar) return;
    var years = S.years.slice();
    var cur = new Date().getFullYear();
    if (years.indexOf(cur) < 0) years.unshift(cur);
    years.sort(function (a, b) { return b - a; });
    var yearOpts = '<option value="">전체 기간</option>' + years.map(function (y) {
      return '<option value="' + y + '"' + (String(S.filter.year) === String(y) ? ' selected' : '') + '>' + y + '년</option>';
    }).join('');
    var monthOpts = '<option value="">전체 월</option>';
    for (var m = 1; m <= 12; m++) {
      monthOpts += '<option value="' + m + '"' + (String(S.filter.month) === String(m) ? ' selected' : '') + '>' + m + '월</option>';
    }
    var sp = CFG.spenders.concat(S.spenders || []).filter(function (v, i, a) { return v && a.indexOf(v) === i; });
    var spOpts = '<option value="">지출자 전체</option>' + sp.map(function (v) {
      return '<option value="' + esc(v) + '"' + (S.filter.spender === v ? ' selected' : '') + '>' + esc(v) + '</option>';
    }).join('');
    bar.innerHTML =
      '<label class="lgd__sel"><span>연도</span><select id="lgdYear" aria-label="연도 선택">' + yearOpts + '</select></label>' +
      '<label class="lgd__sel"><span>월</span><select id="lgdMonth" aria-label="월 선택"' + (S.filter.year ? '' : ' disabled') + '>' + monthOpts + '</select></label>' +
      '<label class="lgd__sel"><span>지출자</span><select id="lgdSpender" aria-label="지출자 선택">' + spOpts + '</select></label>' +
      '<label class="lgd__sel"><span>구분</span><select id="lgdTx" aria-label="수입 지출 구분">' +
        '<option value="">전체</option>' +
        '<option value="income"' + (S.filter.tx === 'income' ? ' selected' : '') + '>수입</option>' +
        '<option value="expense"' + (S.filter.tx === 'expense' ? ' selected' : '') + '>지출</option>' +
      '</select></label>' +
      '<div class="lgd__tabs" role="tablist" aria-label="요약 단위">' +
        ['list:목록', 'daily:일별', 'monthly:월별', 'yearly:연별'].map(function (t) {
          var k = t.split(':')[0], n = t.split(':')[1];
          return '<button type="button" role="tab" class="' + (S.tab === k ? 'on' : '') + '" data-act="tab" data-tab="' + k + '" aria-selected="' + (S.tab === k) + '">' + n + '</button>';
        }).join('') +
      '</div>';

    q('#lgdYear').addEventListener('change', function () {
      S.filter.year = this.value;
      if (!this.value) S.filter.month = '';
      renderBar();
      loadEntries();
    });
    q('#lgdMonth').addEventListener('change', function () { S.filter.month = this.value; loadEntries(); });
    q('#lgdSpender').addEventListener('change', function () { S.filter.spender = this.value; loadEntries(); });
    q('#lgdTx').addEventListener('change', function () { S.filter.tx = this.value; loadEntries(); });
  }

  function renderActs() {
    var acts = q('#lgdActs');
    if (!acts) return;
    var canWrite = CAN_WRITE[S.role];
    acts.innerHTML =
      (canWrite ? '<button type="button" class="lgd__act lgd__act--primary" data-act="newEntry">➕ 새 내역 입력</button>' : '') +
      (canDownload() ? '<button type="button" class="lgd__act" data-act="excel">📊 엑셀(.xlsx) 내려받기</button>' : '') +
      (canDownload() ? '<button type="button" class="lgd__act" data-act="zip">🗂️ 영수증 일괄(ZIP)</button>' : '') +
      (canManagePw() ? '<button type="button" class="lgd__act" data-act="history">🕘 변경 이력</button>' : '') +
      (canManagePw() ? '<button type="button" class="lgd__act" data-act="setup">🔐 2차 비번 설정</button>' : '') +
      (canManagePw() && !STANDALONE
        ? '<button type="button" class="lgd__act lgd__act--ghost" data-act="copyLink" title="회장님·감사님께 보낼 장부 열람 전용 주소를 복사합니다">🔗 열람 전용 링크</button>' : '') +
      '<button type="button" class="lgd__act lgd__act--ghost" data-act="logout">나가기</button>';
  }

  function loadEntries(resuming) {
    if (!S.token) { renderLock(); return; }
    S.busy = true;
    var args = { p_site: CFG.site, p_ledger_token: S.token };
    if (S.filter.year) args.p_year = Number(S.filter.year);
    if (S.filter.year && S.filter.month) args.p_month = Number(S.filter.month);
    if (S.filter.spender) args.p_spender = S.filter.spender;
    if (S.filter.tx) args.p_tx_type = S.filter.tx;

    call('accounting_list', args, 20000).then(function (r) {
      S.busy = false;
      if (!r.ok) {
        if (r.error === 'NOT_INSTALLED') { fatalInstall(); return; }
        if (r.error === 'TOKEN') {
          tokenClear();
          renderLock('장부 잠금이 풀렸습니다 — 2차 비밀번호를 다시 입력해 주세요', 'info');
          return;
        }
        if (resuming) {
          tokenClear();
          renderLock('', 'info');
          return;
        }
        q('#lgdWrap').innerHTML = '<div class="lgd__empty lgd__empty--bad">' + esc(errText(r)) + '</div>';
        return;
      }
      S.role = r.role || S.role;
      S.entries = Array.isArray(r.entries) ? r.entries : [];
      S.spenders = Array.isArray(r.spenders) ? r.spenders : [];
      S.years = Array.isArray(r.years) ? r.years : [];
      S.loaded = true;
      badge();
      renderActs();
      var key = JSON.stringify([S.years, S.spenders]);
      if (resuming || key !== S.barKey) { S.barKey = key; renderBar(); }
      renderSummary();
      renderList();
    });
  }

  function liveEntries() { return S.entries.filter(function (e) { return !e.is_draft; }); }

  function renderSummary() {
    var host = q('#lgdSum');
    if (!host) return;
    var inc = 0, exp = 0, drafts = 0;
    S.entries.forEach(function (e) {
      if (e.is_draft) { drafts++; return; }
      if (e.tx_type === 'income') inc += Number(e.amount || 0);
      else exp += Number(e.amount || 0);
    });
    var bal = inc - exp;
    host.innerHTML =
      '<div class="lgd__card"><span>총 수입</span><b class="is-in">' + won(inc) + '</b></div>' +
      '<div class="lgd__card"><span>총 지출</span><b class="is-out">' + won(exp) + '</b></div>' +
      '<div class="lgd__card lgd__card--bal"><span>잔액 (수입 − 지출)</span><b class="' + (bal < 0 ? 'is-out' : 'is-in') + '">' + won(bal) + '</b></div>' +
      '<div class="lgd__card lgd__card--meta"><span>건수</span><b>' + S.entries.length + '건' +
        (drafts ? ' <em class="lgd__draftTag">임시 ' + drafts + '</em>' : '') + '</b></div>';

    var note = q('#lgdNote');
    if (note) {
      var label = S.filter.year
        ? (S.filter.year + '년' + (S.filter.month ? ' ' + S.filter.month + '월' : ''))
        : '전체 기간';
      note.innerHTML = '<span>📅 ' + esc(label) + '</span>' +
        (drafts ? '<span class="lgd__noteDraft">📷 임시저장 ' + drafts + '건은 합계에서 0원으로 뺐습니다 — 금액을 채우면 정식 반영됩니다.</span>' : '') +
        (S.role === 'master' && !adminMasterNow() ? '<span>🔒 대표자(마스터) 1차 로그인이 아니라 2차 비번 설정·변경·삭제가 잠겨 있습니다.</span>' : '');
    }
  }

  function renderList() {
    var host = q('#lgdWrap');
    if (!host) return;
    if (!S.entries.length) {
      host.innerHTML = '<div class="lgd__empty">' +
        (S.tab === 'list' ? '이 기간에 기록된 내역이 없습니다.' + (CAN_WRITE[S.role] ? '<br><span>[➕ 새 내역 입력]으로 첫 줄을 적어 보세요.</span>' : '')
                          : '이 기간에 집계할 내역이 없습니다.') + '</div>';
      return;
    }
    if (S.tab === 'list') host.innerHTML = listHtml();
    else host.innerHTML = groupHtml(S.tab);
  }

  function listHtml() {
    var rows = S.entries.map(function (e) {
      var inc = e.tx_type === 'income';
      return '<tr data-id="' + esc(e.id) + '" class="' + (e.is_draft ? 'is-draft' : '') + '">' +
        '<td data-l="날짜">' + esc(e.entry_date) + '</td>' +
        '<td data-l="구분"><span class="lgd__pill ' + (inc ? 'lgd__pill--in' : 'lgd__pill--out') + '">' + (inc ? '수입' : '지출') + '</span>' +
          (e.is_draft ? ' <span class="lgd__draftTag">임시</span>' : '') + '</td>' +
        '<td data-l="대분류">' + esc(e.category || '-') + (e.sub_item ? '<em class="lgd__sub2">' + esc(e.sub_item) + '</em>' : '') + '</td>' +
        '<td data-l="적요" class="lgd__desc">' + esc(e.description || '-') + '</td>' +
        '<td data-l="지출자">' + esc(e.spender_name || '-') + '</td>' +
        '<td data-l="금액" class="lgd__amt ' + (inc ? 'is-in' : 'is-out') + '">' + (e.is_draft ? '<em>0원</em>' : won(e.amount)) + '</td>' +
        '<td data-l="영수증">' + (e.has_receipt
            ? '<button type="button" class="lgd__mini" data-act="receipt" data-id="' + esc(e.id) + '">🖼 보기</button>'
            : '<span class="lgd__none">—</span>') + '</td>' +
        '<td data-l="입력자">' + esc(e.created_by_name || '-') + '</td>' +
        '<td data-l="관리" class="lgd__rowActs">' +
          (CAN_WRITE[S.role] ? '<button type="button" class="lgd__mini" data-act="edit" data-id="' + esc(e.id) + '">수정</button>' : '') +
          (canDeleteNow() ? '<button type="button" class="lgd__mini lgd__mini--del" data-act="del" data-id="' + esc(e.id) + '">삭제</button>' : '') +
        '</td>' +
      '</tr>';
    }).join('');
    return '<table class="lgd__table"><thead><tr>' +
      '<th>날짜</th><th>구분</th><th>대분류</th><th>적요</th><th>지출자</th><th>금액</th><th>영수증</th><th>입력자</th><th>관리</th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table>';
  }

  function groupHtml(kind) {
    var map = {}, order = [];
    S.entries.forEach(function (e) {
      if (e.is_draft) return;
      var key = kind === 'daily' ? e.entry_date
              : kind === 'monthly' ? String(e.entry_date).slice(0, 7)
              : String(e.entry_date).slice(0, 4);
      if (!map[key]) { map[key] = { inc: 0, out: 0, n: 0 }; order.push(key); }
      map[key].n++;
      if (e.tx_type === 'income') map[key].inc += Number(e.amount || 0);
      else map[key].out += Number(e.amount || 0);
    });
    order.sort(function (a, b) { return a < b ? 1 : -1; });
    var acc = 0;
    var rows = order.map(function (k) {
      var m = map[k], d = m.inc - m.out;
      acc += d;
      return '<tr><td data-l="기간"><b>' + esc(k) + '</b></td><td data-l="건수">' + m.n + '건</td>' +
        '<td data-l="수입" class="lgd__amt is-in">' + won(m.inc) + '</td>' +
        '<td data-l="지출" class="lgd__amt is-out">' + won(m.out) + '</td>' +
        '<td data-l="차액" class="lgd__amt ' + (d < 0 ? 'is-out' : '') + '">' + won(d) + '</td>' +
        '<td data-l="누적" class="lgd__amt">' + won(acc) + '</td></tr>';
    }).join('');
    var title = kind === 'daily' ? '일별 정산' : kind === 'monthly' ? '월별 정산' : '연별 정산';
    return '<div class="lgd__groupHd">' + title + ' <span>· 임시저장은 0원으로 빼고 집계했습니다</span></div>' +
      '<table class="lgd__table lgd__table--sum"><thead><tr>' +
      '<th>' + (kind === 'daily' ? '날짜' : kind === 'monthly' ? '월' : '연도') + '</th><th>건수</th><th>수입</th><th>지출</th><th>차액</th><th>누적</th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table>';
  }

  /* ---------------- 4) 입력·수정 폼 ---------------- */
  function openForm(id) {
    if (!CAN_WRITE[S.role]) { toast('입력 권한이 없습니다', '열람전용 비밀번호로 들어오셨습니다'); return; }
    var e = null;
    if (id) {
      for (var i = 0; i < S.entries.length; i++) if (S.entries[i].id === id) { e = S.entries[i]; break; }
      if (!e) return;
    }
    S.editing = e;
    S.pendingReceipt = null;
    var isEdit = !!e;
    var tx = (e && e.tx_type) || 'expense';
    var title = q('#lgdFormTitle');
    if (title) title.textContent = isEdit ? '내역 수정' : '새 내역 입력';

    var body = q('#lgdFormBody');
    body.innerHTML =
      '<form id="lgdForm" novalidate>' +
        '<div class="lgd__row2">' +
          '<label class="lgd__f"><span>거래 일자</span><input type="date" id="lgdDate" value="' + esc((e && e.entry_date) || today()) + '" required /></label>' +
          '<label class="lgd__f"><span>구분</span><select id="lgdType">' +
            '<option value="expense"' + (tx === 'expense' ? ' selected' : '') + '>지출</option>' +
            '<option value="income"' + (tx === 'income' ? ' selected' : '') + '>수입</option>' +
          '</select></label>' +
        '</div>' +
        '<div class="lgd__row2">' +
          '<label class="lgd__f"><span>대분류</span><select id="lgdCat"></select></label>' +
          '<label class="lgd__f"><span>세부항목</span><select id="lgdSub"></select></label>' +
        '</div>' +
        '<label class="lgd__f"><span>적요</span><input type="text" id="lgdDesc" maxlength="200" placeholder="예: 대회 시상금·트로피 (1회차)" value="' + esc((e && e.description) || '') + '" /></label>' +
        '<div class="lgd__row2">' +
          '<label class="lgd__f"><span>금액 (원)</span><input type="text" id="lgdAmount" inputmode="numeric" placeholder="예: 35000" value="' + esc(e && !e.is_draft && e.amount ? String(e.amount) : '') + '" /></label>' +
          '<label class="lgd__f"><span>결제수단</span><select id="lgdMethod">' +
            CFG.methods.map(function (m) {
              return '<option value="' + esc(m) + '"' + ((e && e.payment_method === m) || (!e && m === CFG.defaultMethod) ? ' selected' : '') + '>' + esc(m) + '</option>';
            }).join('') + '</select></label>' +
        '</div>' +
        '<label class="lgd__f"><span>지출자 (사용자)</span>' +
          '<input type="text" id="lgdSpenderName" list="lgdSpenderList" maxlength="40" placeholder="예: ' + esc(CFG.spenders[0] || '') + ' / ' + esc(CFG.spenders[CFG.spenders.length - 1] || '') + '" value="' + esc((e && e.spender_name) || '') + '" />' +
          '<datalist id="lgdSpenderList">' +
            CFG.spenders.concat(S.spenders || []).filter(function (v, i, a) { return v && a.indexOf(v) === i; })
              .map(function (v) { return '<option value="' + esc(v) + '"></option>'; }).join('') +
          '</datalist>' +
        '</label>' +
        '<div class="lgd__f lgd__f--rc">' +
          '<span>영수증 사진 <em id="lgdRcState">' + (e && e.has_receipt ? '첨부됨 — 다시 올리면 바뀝니다' : '선택') + '</em></span>' +
          '<div class="lgd__rcBtns">' +
            '<label class="lgd__rcBtn">📷 사진 촬영<input type="file" accept="image/*" capture="environment" id="lgdRcCam" hidden /></label>' +
            '<label class="lgd__rcBtn">🖼 파일 선택<input type="file" accept="image/*" id="lgdRcFile" hidden /></label>' +
            (e && e.has_receipt ? '<button type="button" class="lgd__mini lgd__mini--del" data-act="rmReceipt">사진 빼기</button>' : '') +
          '</div>' +
          '<div class="lgd__rcPrev" id="lgdRcPrev"></div>' +
          '<p class="lgd__foot">사진은 1200px·JPEG 로 자동 줄여 저장합니다(약 100~180KB).</p>' +
        '</div>' +
        (isEdit ? '<label class="lgd__f"><span>수정 사유 <em>이력에 남습니다</em></span><input type="text" id="lgdReason" maxlength="200" placeholder="예: 금액 오기 수정 / 사진만 먼저 올린 건 금액 채우기" /></label>' : '') +
        '<p class="lgd__err" id="lgdFormErr"></p>' +
        '<div class="lgd__formBtns">' +
          '<button type="button" class="lgd__ghost" data-act="formCancel">취소</button>' +
          '<button type="button" class="lgd__ghost lgd__ghost--draft" data-act="saveDraft" title="영수증 사진만 먼저 저장하고 금액·적요는 나중에 채웁니다">📷 사진만 먼저 임시저장</button>' +
          '<button type="button" class="lgd__ok" data-act="save">저장</button>' +
        '</div>' +
      '</form>';

    /* 대분류·세부항목 채우기 */
    function fillCats(sel) {
      var groups = CFG.categories[sel] || [];
      var catSel = q('#lgdCat'), subSel = q('#lgdSub');
      var wantCat = e && e.category ? e.category : '';
      catSel.innerHTML = groups.map(function (g) {
        return '<option value="' + esc(g.name) + '"' + (wantCat === g.name ? ' selected' : '') + '>' + esc(g.name) + '</option>';
      }).join('');
      fillSubs();
    }
    function fillSubs() {
      var type = q('#lgdType').value;
      var groups = CFG.categories[type] || [];
      var cat = q('#lgdCat').value;
      var g = null;
      for (var i = 0; i < groups.length; i++) if (groups[i].name === cat) { g = groups[i]; break; }
      var wantSub = e && e.sub_item ? e.sub_item : '';
      q('#lgdSub').innerHTML = '<option value="">(선택)</option>' + ((g ? g.items : []).map(function (it) {
        return '<option value="' + esc(it) + '"' + (wantSub === it ? ' selected' : '') + '>' + esc(it) + '</option>';
      }).join('')) + (wantSub && (!g || g.items.indexOf(wantSub) < 0) ? '<option value="' + esc(wantSub) + '" selected>' + esc(wantSub) + ' (기존)</option>' : '');
    }
    fillCats(tx);
    q('#lgdType').addEventListener('change', function () { e = null; fillCats(this.value); });
    q('#lgdCat').addEventListener('change', fillSubs);
    q('#lgdAmount').addEventListener('input', function () {
      var v = String(this.value || '').replace(/[^\d]/g, '');
      this.value = v ? Number(v).toLocaleString('ko-KR') : '';
    });
    q('#lgdRcCam').addEventListener('change', function () { pickFile(this); });
    q('#lgdRcFile').addEventListener('change', function () { pickFile(this); });

    openPanel('lgdFormPanel');
    setTimeout(function () { var d = q('#lgdDesc'); if (d) d.focus(); }, 200);
  }

  function pickFile(input) {
    var f = input.files && input.files[0];
    if (!f) return;
    var st = q('#lgdRcState');
    if (st) st.textContent = '줄이는 중…';
    compress(f).then(function (out) {
      S.pendingReceipt = out;
      if (st) st.textContent = '새 사진 첨부됨 · ' + Math.round(out.data.length / 1024) + 'KB';
      var prev = q('#lgdRcPrev');
      if (prev) prev.innerHTML = '<img src="' + out.data + '" alt="영수증 미리보기" />';
      input.value = '';
    }).catch(function () {
      if (st) st.textContent = '사진을 읽지 못했습니다';
      toast('사진을 읽지 못했습니다', '다른 사진으로 다시 시도해 주세요');
    });
  }

  /* 1200px 이하 · JPEG 0.72 로 줄입니다(용량이 크면 더 줄임) */
  function compress(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('read')); };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error('image')); };
        img.onload = function () {
          var MAX = 1200;
          var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          var scale = Math.min(1, MAX / Math.max(w, h));
          w = Math.max(1, Math.round(w * scale));
          h = Math.max(1, Math.round(h * scale));
          var cv = document.createElement('canvas');
          cv.width = w; cv.height = h;
          var ctx = cv.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          var data = cv.toDataURL('image/jpeg', 0.72);
          var q2 = 0.62;
          while (data.length > 560000 && q2 > 0.3) {
            data = cv.toDataURL('image/jpeg', q2);
            q2 -= 0.1;
          }
          resolve({ data: data, w: w, h: h });
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }

  function saveForm(asDraft) {
    var err = q('#lgdFormErr');
    var date = (q('#lgdDate') || {}).value || '';
    var type = (q('#lgdType') || {}).value || 'expense';
    var cat = (q('#lgdCat') || {}).value || '';
    var sub = (q('#lgdSub') || {}).value || '';
    var desc = (q('#lgdDesc') || {}).value || '';
    var amtRaw = (q('#lgdAmount') || {}).value || '';
    var amt = Number(String(amtRaw).replace(/[^\d]/g, '')) || 0;
    var method = (q('#lgdMethod') || {}).value || '';
    var spender = (q('#lgdSpenderName') || {}).value || '';
    var reason = (q('#lgdReason') || {}).value || '';
    var e = S.editing;

    if (!date) { showErr(err, '거래 일자를 골라 주세요'); return; }
    if (!asDraft && amt <= 0) { showErr(err, '금액을 적어 주세요 — 사진만 먼저 올리려면 [📷 사진만 먼저 임시저장]을 눌러 주세요'); return; }
    if (!asDraft && !cat) { showErr(err, '대분류를 골라 주세요'); return; }
    if (asDraft && !S.pendingReceipt && !(e && e.has_receipt) && amt <= 0) {
      showErr(err, '사진을 먼저 올리거나 금액을 적어 주세요');
      return;
    }
    if (e && !reason.trim()) {
      /* 수정 사유는 서버가 '사유 미기재'로 남기므로 막지 않습니다 */
    }

    var receiptName = '';
    if (S.pendingReceipt) {
      receiptName = safeName([
        String(date).replace(/-/g, ''),
        cat || '영수증',
        amt > 0 ? amt + '원' : '임시',
        spender || ROLE_LABEL[S.role]
      ].join('_')) + '.jpg';
    }

    var payload = {
      p_site: CFG.site,
      p_ledger_token: S.token,
      p_id: e ? e.id : null,
      p_entry_date: date,
      p_tx_type: type,
      p_category: cat,
      p_sub_item: sub,
      p_description: desc,
      p_amount: asDraft && !amt ? 0 : amt,
      p_payment_method: method,
      p_spender: spender,
      p_reason: reason,
      p_receipt_data: S.pendingReceipt ? S.pendingReceipt.data : null,
      p_receipt_filename: S.pendingReceipt ? receiptName : null,
      p_remove_receipt: false,
      p_actor_name: null,
      p_is_draft: !!asDraft
    };
    var btn = q('[data-act="' + (asDraft ? 'saveDraft' : 'save') + '"]');
    if (btn) { btn.disabled = true; btn.textContent = asDraft ? '저장 중…' : '저장 중…'; }
    call('accounting_upsert', payload, 30000).then(function (r) {
      if (btn) { btn.disabled = false; btn.textContent = asDraft ? '📷 사진만 먼저 임시저장' : '저장'; }
      if (!r.ok) {
        if (r.error === 'TOKEN') { tokenClear(); closePanel('lgdFormPanel'); renderLock('장부 잠금이 풀렸습니다 — 다시 입력해 주세요', 'info'); return; }
        showErr(err, errText(r));
        return;
      }
      closePanel('lgdFormPanel');
      toast(asDraft ? '사진만 먼저 임시저장했습니다' : (e ? '수정했습니다' : '장부에 저장했습니다'),
            asDraft ? '나중에 [수정]으로 금액·적요를 채워 주세요' : (S.filter.spender && spender !== S.filter.spender ? '' : ''));
      S.pendingReceipt = null;
      S.editing = null;
      loadEntries();
    });
  }

  /* ---------------- 5) 영수증 보기 ---------------- */
  function openReceipt(id) {
    var body = q('#lgdReceiptBody');
    body.innerHTML = '<div class="lgd__empty">영수증을 불러오는 중…</div>';
    openPanel('lgdReceiptPanel');
    call('accounting_receipt', { p_site: CFG.site, p_ledger_token: S.token, p_id: id }, 25000).then(function (r) {
      if (!r.ok || !r.data) {
        body.innerHTML = '<div class="lgd__empty lgd__empty--bad">' + esc(errText(r)) + '</div>';
        return;
      }
      var name = r.filename || '영수증.jpg';
      body.innerHTML =
        '<div class="lgd__rcView"><img src="' + r.data + '" alt="영수증 사진" /></div>' +
        '<div class="lgd__rcFoot"><span>' + esc(name) + '</span>' +
          (canDownload()
            ? '<a class="lgd__mini" download="' + esc(name) + '" href="' + r.data + '">내려받기</a>'
            : '<span class="lgd__mini" aria-disabled="true" title="열람전용은 화면에서 보기만 할 수 있습니다">보기 전용</span>') +
        '</div>';
    });
  }

  /* ---------------- 6) 삭제 (마스터) ---------------- */
  function deleteEntry(id) {
    var reason = window.prompt('삭제 사유를 적어 주세요 — 이력에 남습니다.\n예: 중복 입력 / 금액 착오로 다시 입력');
    if (reason === null) return;
    if (!String(reason).trim()) { toast('삭제하지 않았습니다', '사유를 적어야 삭제됩니다'); return; }
    call('accounting_delete', { p_site: CFG.site, p_ledger_token: S.token, p_id: id, p_reason: reason }).then(function (r) {
      if (!r.ok) { toast('삭제하지 못했습니다', errText(r)); return; }
      toast('삭제했습니다', '원본과 이력은 그대로 남습니다');
      loadEntries();
    });
  }

  /* ---------------- 7) 변경 이력 (마스터) ---------------- */
  var FIELD_LABEL = {
    entry_date: '날짜', tx_type: '구분', category: '대분류', sub_item: '세부항목',
    description: '적요', amount: '금액', payment_method: '결제수단', spender_name: '지출자',
    receipt_filename: '영수증', has_receipt: '영수증', is_deleted: '삭제'
  };
  function fmtVal(k, v) {
    if (v == null || v === '') return '—';
    if (k === 'amount') return won(v);
    if (k === 'tx_type') return v === 'income' ? '수입' : '지출';
    if (k === 'has_receipt') return v ? '있음' : '없음';
    if (k === 'is_deleted') return v ? '삭제됨' : '정상';
    return String(v);
  }
  function openHistory() {
    var body = q('#lgdHistBody');
    body.innerHTML = '<div class="lgd__empty">이력을 불러오는 중…</div>';
    openPanel('lgdHistPanel');
    call('accounting_audit_list', { p_site: CFG.site, p_ledger_token: S.token, p_limit: 200 }).then(function (r) {
      if (!r.ok) { body.innerHTML = '<div class="lgd__empty lgd__empty--bad">' + esc(errText(r)) + '</div>'; return; }
      var logs = Array.isArray(r.logs) ? r.logs : [];
      if (!logs.length) { body.innerHTML = '<div class="lgd__empty">아직 이력이 없습니다.</div>'; return; }
      body.innerHTML = '<div class="lgd__timeline">' + logs.map(function (l) {
        var act = l.action === 'INSERT' ? '입력' : l.action === 'DELETE' ? '삭제' : '수정';
        var cls = l.action === 'INSERT' ? 'in' : l.action === 'DELETE' ? 'del' : 'up';
        var b = l.before_data || {}, a = l.after_data || {};
        var keys = [];
        ['entry_date', 'tx_type', 'category', 'sub_item', 'description', 'amount', 'payment_method', 'spender_name', 'receipt_filename', 'is_deleted'].forEach(function (k) {
          var bv = b[k], av = a[k];
          if (JSON.stringify(bv) !== JSON.stringify(av)) keys.push(k);
        });
        var diff = keys.map(function (k) {
          return '<div class="lgd__diff"><span>' + (FIELD_LABEL[k] || k) + '</span>' +
            '<em class="lgd__diffOld">' + esc(fmtVal(k, b[k])) + '</em> → ' +
            '<b>' + esc(fmtVal(k, a[k])) + '</b></div>';
        }).join('');
        return '<div class="lgd__tl ' + cls + '">' +
          '<div class="lgd__tlHd"><span class="lgd__tlAct">' + act + '</span>' +
            '<b>' + esc(l.actor_name || ROLE_LABEL[l.actor_role] || '—') + '</b>' +
            '<time>' + esc(nowLabel(l.created_at)) + '</time></div>' +
          (l.reason ? '<p class="lgd__tlReason">사유 · ' + esc(l.reason) + '</p>' : '') +
          (diff || '<p class="lgd__tlReason">변경된 항목이 없습니다.</p>') +
        '</div>';
      }).join('') + '</div>';
    });
  }

  /* ---------------- 8) 엑셀 / ZIP ---------------- */
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('script ' + src)); };
      document.head.appendChild(s);
    });
  }
  function ensureXlsxLib() {
    if (window.XLSX) return Promise.resolve();
    return loadScript('https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js');
  }
  function ensureZipLib() {
    if (window.JSZip) return Promise.resolve();
    return loadScript('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');
  }
  function saveBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 1500);
  }
  function periodLabel() {
    return S.filter.year ? (S.filter.year + '년' + (S.filter.month ? ' ' + S.filter.month + '월' : ' 전체')) : '전체 기간';
  }
  function fileStamp() {
    return S.filter.year ? (S.filter.year + (S.filter.month ? '-' + pad2(Number(S.filter.month)) : '')) : '전체';
  }

  function downloadExcel() {
    if (!canDownload()) {
      toast('엑셀 내려받기는 대표자·사무국장·총무만 됩니다', '열람전용은 화면에서 보기만 할 수 있습니다');
      return;
    }
    if (!S.entries.length) { toast('내려받을 내역이 없습니다', '기간을 바꿔 보세요'); return; }
    toast('엑셀 파일을 만드는 중입니다', '잠시만 기다려 주세요');
    ensureXlsxLib().then(function () {
      var rows = S.entries.slice().sort(function (a, b) {
        return String(a.entry_date) < String(b.entry_date) ? -1 : String(a.entry_date) > String(b.entry_date) ? 1 : 0;
      });
      var acc = 0;
      var detail = rows.map(function (e, i) {
        var inc = e.tx_type === 'income';
        if (!e.is_draft) acc += (inc ? 1 : -1) * Number(e.amount || 0);
        var d = String(e.entry_date || '');
        return {
          '순번': i + 1,
          '거래일자': d,
          '연도': d.slice(0, 4),
          '월': d.slice(5, 7),
          '일': d.slice(8, 10),
          '수지구분': inc ? '수입' : '지출',
          '대분류': e.category || '',
          '세부항목': e.sub_item || '',
          '적요': e.description || '',
          '거래처/지출자': e.spender_name || '',
          '결제수단': e.payment_method || '',
          '합계금액': e.is_draft ? 0 : Number(e.amount || 0),
          '수입금액': inc && !e.is_draft ? Number(e.amount || 0) : 0,
          '지출금액': !inc && !e.is_draft ? Number(e.amount || 0) : 0,
          '누적잔액': acc,
          '영수증 파일명': e.receipt_filename || (e.has_receipt ? '(영수증 있음)' : ''),
          '임시저장': e.is_draft ? '임시' : '',
          '입력자': e.created_by_name || '',
          '입력일시': nowLabel(e.created_at)
        };
      });

      var inc = 0, out = 0, drafts = 0;
      var byCat = {}, bySp = {}, byMonth = {};
      rows.forEach(function (e) {
        if (e.is_draft) { drafts++; return; }
        var amt = Number(e.amount || 0);
        if (e.tx_type === 'income') inc += amt; else out += amt;
        var ck = (e.tx_type === 'income' ? '수입 · ' : '지출 · ') + (e.category || '-');
        byCat[ck] = byCat[ck] || { inc: 0, out: 0, n: 0 };
        if (e.tx_type === 'income') byCat[ck].inc += amt; else byCat[ck].out += amt;
        byCat[ck].n++;
        var sk = e.spender_name || '(미지정)';
        bySp[sk] = bySp[sk] || { inc: 0, out: 0, n: 0 };
        if (e.tx_type === 'income') bySp[sk].inc += amt; else bySp[sk].out += amt;
        bySp[sk].n++;
        var mk = String(e.entry_date).slice(0, 7);
        byMonth[mk] = byMonth[mk] || { inc: 0, out: 0 };
        if (e.tx_type === 'income') byMonth[mk].inc += amt; else byMonth[mk].out += amt;
      });

      var summary = [
        [CFG.exportTitle],
        ['기간', periodLabel()],
        ['만든 시각', nowLabel(new Date().toISOString())],
        [],
        ['총 수입', inc],
        ['총 지출', out],
        ['잔액 (수입 − 지출)', inc - out],
        ['건수', rows.length - drafts],
        ['임시저장(0원 처리)', drafts],
        [],
        ['■ 대분류별 집계'],
        ['대분류', '건수', '수입', '지출', '차액']
      ];
      Object.keys(byCat).sort().forEach(function (k) {
        summary.push([k, byCat[k].n, byCat[k].inc, byCat[k].out, byCat[k].inc - byCat[k].out]);
      });
      summary.push([], ['■ 지출자별 집계'], ['지출자', '건수', '수입', '지출', '차액']);
      Object.keys(bySp).sort().forEach(function (k) {
        summary.push([k, bySp[k].n, bySp[k].inc, bySp[k].out, bySp[k].inc - bySp[k].out]);
      });
      summary.push([], ['■ 월별 집계'], ['월', '수입', '지출', '차액']);
      Object.keys(byMonth).sort().forEach(function (k) {
        summary.push([k, byMonth[k].inc, byMonth[k].out, byMonth[k].inc - byMonth[k].out]);
      });

      var wb = XLSX.utils.book_new();
      var ws1 = XLSX.utils.aoa_to_sheet(summary);
      ws1['!cols'] = [{ wch: 30 }, { wch: 10 }, { wch: 16 }, { wch: 16 }, { wch: 16 }];
      XLSX.utils.book_append_sheet(wb, ws1, '요약');
      var ws2 = XLSX.utils.json_to_sheet(detail);
      ws2['!cols'] = [
        { wch: 6 }, { wch: 12 }, { wch: 7 }, { wch: 5 }, { wch: 5 }, { wch: 8 }, { wch: 22 }, { wch: 16 },
        { wch: 34 }, { wch: 16 }, { wch: 12 }, { wch: 13 }, { wch: 13 }, { wch: 13 }, { wch: 14 }, { wch: 26 },
        { wch: 8 }, { wch: 14 }, { wch: 17 }
      ];
      XLSX.utils.book_append_sheet(wb, ws2, '수입·지출 상세');
      var outName = CFG.filePrefix + '_수입지출장부_' + fileStamp() + '.xlsx';
      XLSX.writeFile(wb, outName, { compression: true });
      toast('엑셀 파일을 내려받았습니다', outName);
    }).catch(function () {
      toast('엑셀 기능을 불러오지 못했습니다', '인터넷 연결을 확인한 뒤 다시 시도해 주세요');
    });
  }

  function downloadZip() {
    if (!canDownload()) {
      toast('영수증 ZIP 내려받기는 대표자·사무국장·총무만 됩니다', '열람전용은 화면에서 보기만 할 수 있습니다');
      return;
    }
    var list = S.entries.filter(function (e) { return e.has_receipt; });
    if (!list.length) { toast('영수증이 있는 내역이 없습니다', '이 기간에 영수증이 첨부된 건이 없습니다'); return; }
    toast('영수증 ' + list.length + '장을 모으는 중입니다', '잠시만 기다려 주세요');
    ensureZipLib().then(function () {
      var zip = new JSZip();
      var used = {};
      var index = [['날짜', '구분', '대분류', '세부항목', '적요', '지출자', '금액(원)', '결제수단', '영수증 파일', '입력자']];
      var i = 0;
      function next() {
        if (i >= list.length) return finish();
        var e = list[i++];
        call('accounting_receipt', { p_site: CFG.site, p_ledger_token: S.token, p_id: e.id }, 25000).then(function (r) {
          if (r.ok && r.data) {
            var b64 = String(r.data).indexOf(',') > -1 ? String(r.data).split(',')[1] : String(r.data);
            var base = (String(e.entry_date).replace(/-/g, '')) + '_' + safeName(e.category || '영수증') + '_' +
                       (e.is_draft ? '임시' : (Number(e.amount || 0) + '원')) + '_' + safeName(e.spender_name || '공용');
            var name = base + '.jpg', n = 2;
            while (used[name]) { name = base + '(' + n + ').jpg'; n++; }
            used[name] = 1; used.count = (used.count || 0) + 1;
            zip.file(name, b64, { base64: true });
            index.push([e.entry_date, e.tx_type === 'income' ? '수입' : '지출', e.category || '', e.sub_item || '',
                        e.description || '', e.spender_name || '', e.is_draft ? 0 : Number(e.amount || 0),
                        e.payment_method || '', name, e.created_by_name || '']);
          }
          next();
        });
      }
      function finish() {
        zip.file('목록.csv', '\ufeff' + index.map(function (r) {
          return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(',');
        }).join('\r\n'));
        return zip.generateAsync({ type: 'blob', compression: 'STORE' }).then(function (blob) {
          var outName = CFG.filePrefix + '_영수증_' + fileStamp() + '.zip';
          saveBlob(blob, outName);
          toast('영수증 ZIP을 내려받았습니다', outName + ' · ' + (used.count || 0) + '장');
        });
      }
      next();
    }).catch(function () {
      toast('ZIP 기능을 불러오지 못했습니다', '인터넷 연결을 확인한 뒤 다시 시도해 주세요');
    });
  }

  /* ---------------- 이벤트 라우터 ---------------- */
  function onAct(act, el) {
    if (act === 'tab') {
      S.tab = el.getAttribute('data-tab') || 'list';
      qa('#lgdBar .lgd__tabs button').forEach(function (b) {
        var on = b.getAttribute('data-tab') === S.tab;
        b.classList.toggle('on', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      renderList();
      return;
    }
    if (act === 'newEntry') { S.editing = null; openForm(null); return; }
    if (act === 'edit') { openForm(el.getAttribute('data-id')); return; }
    if (act === 'del') { deleteEntry(el.getAttribute('data-id')); return; }
    if (act === 'receipt') { openReceipt(el.getAttribute('data-id')); return; }
    if (act === 'history') { openHistory(); return; }
    if (act === 'setup') {
      if (!adminMasterNow()) { renderSetupBlocked(); return; }
      renderSetup(false);
      return;
    }
    if (act === 'backLock') { renderLock(); return; }
    if (act === 'copyLink') { copyLedgerLink(); return; }
    if (act === 'lockNow') { lockNow(); return; }
    if (act === 'backMain') { renderMain(); return; }
    if (act === 'afterSetup') {
      /* 설정 직후 — 마스터 토큰으로 바로 장부를 엽니다 */
      S.needsSetup = false;
      S.configured = true;
      S.role = 'master';
      renderMain();
      return;
    }
    if (act === 'setpw') { setPassword(el.getAttribute('data-role')); return; }
    if (act === 'setRc') { if (el) el.value = ''; return; }
    if (act === 'formCancel') { closePanel('lgdFormPanel'); return; }
    if (act === 'save') { saveForm(false); return; }
    if (act === 'saveDraft') { saveForm(true); return; }
    if (act === 'rmReceipt') {
      /* 사진만 빼기 — 저장할 때 p_remove_receipt 로 보냅니다 */
      S.pendingReceipt = null;
      var e = S.editing;
      if (e) {
        call('accounting_upsert', {
          p_site: CFG.site, p_ledger_token: S.token, p_id: e.id,
          p_entry_date: e.entry_date, p_tx_type: e.tx_type, p_category: e.category,
          p_sub_item: e.sub_item, p_description: e.description,
          p_amount: e.amount, p_payment_method: e.payment_method, p_spender: e.spender_name,
          p_reason: '영수증 사진 삭제', p_remove_receipt: true, p_is_draft: !!e.is_draft
        }).then(function (r) {
          if (!r.ok) { toast('사진을 빼지 못했습니다', errText(r)); return; }
          toast('영수증 사진을 뺐습니다', '이력에 남습니다');
          closePanel('lgdFormPanel');
          loadEntries();
        });
      }
      return;
    }
    if (act === 'excel') { downloadExcel(); return; }
    if (act === 'zip') { downloadZip(); return; }
    if (act === 'logout') {
      tokenClear();
      if (STANDALONE) {
        renderLock('장부에서 나왔습니다 — 다시 열려면 2차 비밀번호를 입력해 주세요', 'info');
        return;
      }
      closeLedger();
      toast('장부에서 나왔습니다', '다음에 다시 2차 비밀번호를 입력해 주세요');
      return;
    }
    if (act === 'reload') { location.reload(); return; }
  }

  /* ---------------- 공개 ---------------- */
  window.KronosLedger = window.KronosLedger || {};
  window.KronosLedger = {
    open: openLedger,
    close: closeLedger,
    config: CFG,
    state: function () { return { role: S.role, token: !!S.token, loaded: S.loaded, entries: S.entries.length }; }
  };
  if (CFG.site === 'kppgf') window.KppgfLedger = window.KronosLedger;

  /* 관리자 툴바 버튼 연결 — index.html 의 #admLedger */
  function wire() {
    var btn = document.getElementById('admLedger');
    if (btn && !btn.__lgdWired) {
      btn.__lgdWired = true;
      btn.addEventListener('click', function (e) { e.preventDefault(); openLedger(); });
    }
    if (queryWantsLedger() && !document.documentElement.classList.contains('lgd-standalone')) {
      startStandalone();
    }
  }

  /* ---------------- 장부 전용 열람 주소 (?ledger=1) ----------------
     · 홈페이지 본문·관리자 툴바를 모두 숨기고 장부 화면만 띄웁니다(noindex, nofollow).
     · 1차 관리자 로그인 없이 장부 2차 비밀번호로 바로 들어옵니다.
     · 이 주소에서는 어떤 경우에도 2차 비밀번호 '설정' 화면을 열지 않습니다(미설정이면 안내만). */
  function standaloneCss() {
    return [
      'html.lgd-standalone,html.lgd-standalone body{background:#07131F;margin:0}',
      'html.lgd-standalone body > *:not(#lgdRoot):not(#lgdToast):not(script):not(style){display:none !important}',
      'html.lgd-standalone .lgd__scrim{display:none !important}',
      'html.lgd-standalone #lgdClose{display:none !important}',
      'html.lgd-standalone .lgd__sheet{box-shadow:0 30px 70px -40px rgba(0,0,0,.7)}'
    ].join('\n');
  }
  function startStandalone() {
    STANDALONE = true;
    document.documentElement.classList.add('lgd-standalone');
    if (!document.getElementById('lgdStandaloneCss')) {
      var st = document.createElement('style');
      st.id = 'lgdStandaloneCss';
      st.textContent = standaloneCss();
      document.head.appendChild(st);
    }
    var meta = document.querySelector('meta[name="robots"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'robots');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', 'noindex, nofollow');
    try { document.title = CFG.brand + ' 수입·지출 장부 (열람 전용)'; } catch (e) {}
    var tries = 0;
    (function go() {
      if (CFG.db() || ++tries > 20) { openLedger(); return; }
      setTimeout(go, 150);
    })();
  }
  dropLegacyToken();
  try { document.addEventListener(CFG.adminEvent, onAdminSessionChanged); } catch (e) {}
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
  setTimeout(wire, 1200);
})();
