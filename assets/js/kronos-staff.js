/* ============================================================================
   👷 스태프·노무 — 전자근로계약 · QR 출퇴근 · 관리자 보정 · 정산 엑셀 · 급여명세서 문자 · 증빙 보관함
   (KPPGF / KRONOS 공통 모듈 · 아래 SITE CONFIG 만 사이트별로 다릅니다)

   · 화면: 관리자 툴바 [👷 스태프·노무] → 행사·QR / 출퇴근·명단 / 정산·급여 / 증빙 보관함
   · 숨은 QR 주소
       ?staff_contract=<event_id>  → 1일 일용직 전자근로계약서 작성·손가락 서명 (일반 홈페이지 감춤)
       ?staff_checkin=<event_id>   → 출근 / 퇴근 체크 (일반 홈페이지 감춤)
   · DB: supabase/add_staff_labor_20261210.sql 의 staff_* RPC 만 사용합니다.
   · 폰트: Pretendard 고딕 계열만 (사이트 --sans 를 그대로 물려받습니다)
   ============================================================================ */
(function () {
  'use strict';
  if (window.__staffLaborLoaded) return;
  window.__staffLaborLoaded = true;

  /* ===== SITE CONFIG START ===== */
  var CFG = {
    site: 'kronos',
    siteLabel: '크로노스',
    brand: 'KRONOS',
    alias: 'KronosStaff',
    accent: '#1B3A63',
    accentDeep: '#13294B',
    filePrefix: 'KRONOS',
    adminPhone: '010-3803-1110',
    sqlPath: 'documents/kronos-homepage/supabase/add_staff_labor_20261210.sql',
    sqlFile: 'add_staff_labor_20261210.sql',
    sqlEditor: 'https://supabase.com/dashboard/project/pcfthkmrmffhkmfoebep/sql/new',
    db: function () { return (window.KronosDB && window.KronosDB.config) || null; },
    adminSecret: function () { return (window.KronosDB && window.KronosDB.adminSecret) ? window.KronosDB.adminSecret() : ''; },
    isAdmin: function () { return !!(window.KronosDB && window.KronosDB.isAdmin && window.KronosDB.isAdmin()); }
  };
  /* ===== SITE CONFIG END ===== */

  /* 사업주/지급처(갑) — 계약서·정산·문자에 그대로 찍힙니다 */
  var HOSTS = [
    { name: '사단법인 대한프로파크골프연맹', rep: '이동운' },
    { name: '크로노스', rep: '이승민' },
    { name: '피닉스', rep: '' }
  ];

  /* 직군·근무시간 프리셋 — 2027년 최저시급 10,700원 기준으로 최저임금 이상 */
  var PRESETS = [
    { key: 'recorder', label: '홀 기록요원', hours: '07:30~16:30 (점심 1시간 제외, 실근무 8시간)', wage: 100000, note: '8시간 · 시급 환산 12,500원' },
    { key: 'operator', label: '운영·진행요원', hours: '07:00~18:00 (점심 1시간 제외, 실근무 10시간)', wage: 150000, note: '10시간 · 시급 환산 15,000원' },
    { key: 'referee', label: '심판·감독', hours: '07:00~18:00 (점심 1시간 제외, 실근무 10시간)', wage: 200000, note: '10시간 · 자격·경력 반영' },
    { key: 'custom', label: '직접 입력', hours: '', wage: 0, note: '근무시간·일당을 직접 적습니다' }
  ];

  /* 직군별 전용 계약 QR — ?staff_contract=<id>&role=scorer|staff|referee 로 들어오면
     그 직군·근무시간·일당이 화면에서 고정되어 스태프가 바꿀 수 없습니다. */
  var QR_ROLES = {
    scorer:  { key: 'recorder', label: '홀 기록요원',   hours: PRESETS[0].hours, wage: 100000, title: '홀 기록요원 전자근로계약서',   sub: '07:30~16:30 · 일당 100,000원 고정' },
    staff:   { key: 'operator', label: '운영·진행요원', hours: PRESETS[1].hours, wage: 150000, title: '운영·진행요원 전자근로계약서', sub: '07:00~18:00 · 일당 150,000원 고정' },
    referee: { key: 'referee',  label: '심판·감독',     hours: PRESETS[2].hours, wage: 200000, title: '심판·감독 전자근로계약서',     sub: '07:00~18:00 · 일당 200,000원 고정' }
  };
  /* QR 카드 목록 — 관리자 화면·PNG·인쇄물이 같은 이름을 씁니다.
     ⚠ card(관리자 화면)에만 일당을 적고, title·cond·hint(출력물)에는 일당을 넣지 않습니다.
     현장에 붙는 인쇄물·단톡 이미지를 다른 사람이 봐도 금액이 드러나지 않게 하기 위함입니다. */
  var QR_ITEMS = [
    {
      key: 'scorer', host: 'stfQrScorer', no: '①', kind: 'contract', role: 'scorer', name: '홀 기록요원 계약',
      card: '07:30~16:30 · 일당 100,000원 고정',
      title: '홀 기록요원 · 전자근로계약서',
      hint: '휴대폰 카메라로 찍어 서명해 주세요.'
    },
    {
      key: 'staff', host: 'stfQrStaff', no: '②', kind: 'contract', role: 'staff', name: '운영·진행요원 계약',
      card: '07:00~18:00 · 일당 150,000원 고정',
      title: '운영·진행요원 · 전자근로계약서',
      hint: '휴대폰 카메라로 찍어 서명해 주세요.'
    },
    {
      key: 'referee', host: 'stfQrReferee', no: '③', kind: 'contract', role: 'referee', name: '심판·감독 계약',
      card: '07:00~18:00 · 일당 200,000원 고정',
      title: '심판·감독 · 전자근로계약서',
      hint: '휴대폰 카메라로 찍어 서명해 주세요.'
    },
    {
      key: 'open', host: 'stfQrOpen', no: '④', kind: 'contract', role: '', name: '공용(직접 선택) 계약',
      card: '심판·기타 직군 선택용 — 직군·일당을 직접 고름',
      title: '공용 계약서 · 직군 직접 선택',
      hint: 'QR을 찍은 뒤 직군을 직접 고르세요.'
    },
    {
      key: 'checkin', host: 'stfQrCheckin', no: '⑤', kind: 'checkin', role: null, name: '본부석 출퇴근',
      card: '대회 당일 본부석에 1장만 부착 · 전 직군 공용',
      title: '본부석 출근 · 퇴근 체크',
      hint: '휴대폰 카메라로 찍어 출근·퇴근을 눌러 주세요.'
    }
  ];
  /* 출력물(인쇄·PNG) 부제 — 대회명 + 안내 문구만. 일당·근무시간은 넣지 않습니다. */
  function qrItemCond(it, ev) {
    var t = (ev && ev.title) ? String(ev.title) : '';
    return (t ? t + ' · ' : '') + (it.hint || '');
  }
  function qrItemUrl(it, id) {
    return it.kind === 'checkin' ? qrUrl('checkin', id) : qrContractUrl(id, it.role);
  }
  function qrItemByKey(key) {
    var out = null;
    QR_ITEMS.forEach(function (x) { if (x.key === key) out = x; });
    return out;
  }

  var INS_RATE = 0.009;             /* 고용보험 근로자 부담 0.9% */
  var PAY_DEADLINE = '근무 종료 후 7일 이내';

  var S = {
    built: false, tab: 'events', role: '', installed: true,
    events: [], evId: '', contracts: [], att: [], logs: [], proof: null,
    loading: false, qrMode: '', qrEventId: '', qrEvent: null, sig: null,
    qrLock: null, qrAdminId: '', cq: null
  };

  /* ---------------- 작은 도구 ---------------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function digits(v) { return String(v == null ? '' : v).replace(/\D/g, ''); }
  function phoneText(v) {
    var d = digits(v).slice(0, 11);
    if (d.length < 4) return d;
    if (d.length < 8) return d.slice(0, 3) + '-' + d.slice(3);
    return d.slice(0, 3) + '-' + d.slice(3, d.length - 4) + '-' + d.slice(-4);
  }
  function validPhone(v) { return /^01[016789][0-9]{7,8}$/.test(digits(v)); }
  function won(n) {
    var v = Math.round(Number(n) || 0);
    return v.toLocaleString('ko-KR');
  }
  function wonW(n) { return won(n) + '원'; }
  function kstNow() {
    var d = new Date();
    return new Date(d.getTime() + (d.getTimezoneOffset() * 60000) + (9 * 3600000));
  }
  function isoToKstDate(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso).slice(0, 10);
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  }
  function isoToKstTime(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    return new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
  }
  function isoToKstDT(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    return isoToKstDate(iso) + ' ' + isoToKstTime(iso);
  }
  function todayKst() { return isoToKstDate(new Date().toISOString()); }
  function dtLocalValue(iso, fallbackDate, hhmm) {
    if (iso) {
      var d = new Date(iso);
      if (!isNaN(d.getTime())) {
        return isoToKstDate(iso) + 'T' + String(new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false
        }).format(d));
      }
    }
    if (fallbackDate && hhmm) return fallbackDate + 'T' + hhmm;
    return '';
  }
  function addDays(iso, n) {
    var d = new Date(iso + 'T00:00:00+09:00');
    d.setDate(d.getDate() + n);
    return isoToKstDate(d.toISOString());
  }
  function dateRange(a, b, max) {
    var out = [], s = a, guard = 0;
    if (!a || !b) return out;
    while (s <= b && guard < (max || 40)) { out.push(s); s = addDays(s, 1); guard++; }
    return out;
  }
  function bytes(t) {
    var n = 0, s = String(t || '');
    for (var i = 0; i < s.length; i++) n += s.charCodeAt(i) < 128 ? 1 : 2;
    return n;
  }
  function fileStamp() {
    var d = kstNow();
    return '' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate());
  }
  function safeName(v) {
    return String(v || '').replace(/[\\/:*?"<>|\r\n\t]/g, '').replace(/\s+/g, ' ').trim().slice(0, 36) || '행사';
  }
  function roleKo(r) {
    if (r === 'master') return '마스터';
    if (r === 'staff') return '사무국장';
    return r || '';
  }
  function maskId(v) {
    var s = String(v || '').trim();
    if (!s) return '—';
    if (s.length <= 6) return s;
    return s.slice(0, 6) + '-*******';
  }
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('load fail')); };
      document.head.appendChild(s);
    });
  }
  function toast(msg, sub) {
    var host = $('#stfToast');
    if (!host) { try { alert(msg + (sub ? '\n' + sub : '')); } catch (e) {} return; }
    host.innerHTML = '<b>' + esc(msg) + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '');
    host.classList.add('on');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { host.classList.remove('on'); }, 3600);
  }

  /* ---------------- DB (PostgREST RPC) ---------------- */
  function rpc(name, args, timeout) {
    var c = CFG.db();
    if (!c || !c.url || !c.key) return Promise.resolve({ ok: false, status: 0, offline: true, data: null });
    var base = String(c.url).replace(/\/+$/, '');
    var ctrl = null, timer = null;
    var init = {
      method: 'POST', cache: 'no-store',
      headers: { apikey: c.key, Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(args || {})
    };
    if (typeof window.AbortController !== 'undefined') { ctrl = new window.AbortController(); init.signal = ctrl.signal; }
    var run = fetch(base + '/rest/v1/rpc/' + name, init).then(function (res) {
      return res.text().then(function (txt) {
        var data = null;
        try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = txt; }
        return { ok: res.ok, status: res.status, data: data };
      });
    }).catch(function (err) { return { ok: false, status: 0, offline: true, error: String((err && err.message) || err) }; });
    var guard = new Promise(function (resolve) {
      timer = setTimeout(function () {
        try { if (ctrl) ctrl.abort(); } catch (e) {}
        resolve({ ok: false, status: 0, offline: true, error: 'timeout' });
      }, timeout || 15000);
    });
    return Promise.race([run, guard]).then(function (r) { clearTimeout(timer); return r; });
  }
  function call(name, args, timeout) {
    return rpc(name, args, timeout).then(function (r) {
      var d = r.data || {};
      if (r.ok && d && typeof d === 'object' && typeof d.ok === 'boolean') return d;
      if (r.status === 404 || r.status === 400) {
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
  /* 관리자 RPC — 현재 관리자 세션 해시를 p_admin_token 으로 넣습니다 */
  function api(name, args, timeout) {
    var p = {}, k;
    for (k in (args || {})) if (Object.prototype.hasOwnProperty.call(args, k)) p[k] = args[k];
    p.p_admin_token = CFG.adminSecret();
    return call(name, p, timeout);
  }
  function errText(r) {
    if (!r) return '알 수 없는 문제가 생겼습니다.';
    if (r.error === 'OFFLINE') return '지금은 서버에 연결할 수 없습니다 — 인터넷 연결을 확인해 주세요.';
    if (r.error === 'NOT_INSTALLED') return '스태프·노무 DB가 아직 설치되지 않았습니다 — Supabase SQL Editor에서 ' + CFG.sqlPath + ' 를 실행해 주세요.';
    if (r.error === 'DENIED') return '관리자 로그인이 풀렸습니다 — 관리자 모드를 다시 연 뒤 열어 주세요.';
    if (r.error === 'FORBIDDEN') return r.message || '이 작업은 대표자 마스터만 할 수 있습니다.';
    if (r.error === 'NO_SMS_LOG') return r.message || '문자 이력 표가 없습니다 — supabase/add_admin_sms_logs.sql 을 먼저 실행해 주세요.';
    return r.message || '처리하지 못했습니다 — 잠시 후 다시 시도해 주세요.';
  }

  /* ---------------- 관리자 화면 뼈대 ---------------- */
  function build() {
    if (S.built) return;
    var root = document.createElement('div');
    root.id = 'stfRoot';
    root.className = 'stf';
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML =
      '<div class="stf__scrim" data-stf-close="1"></div>' +
      '<div class="stf__sheet" role="dialog" aria-modal="true" aria-labelledby="stfTitle">' +
        '<div class="stf__hd">' +
          '<div class="stf__ttl"><b id="stfTitle">👷 스태프·노무</b>' +
            '<span>' + esc(CFG.brand) + ' ADMIN · STAFF &amp; LABOR</span></div>' +
          '<span class="stf__role" id="stfRoleBadge" hidden></span>' +
          '<button type="button" class="stf__x" id="stfClose" aria-label="닫기">✕</button>' +
        '</div>' +
        '<div class="stf__tabs" role="tablist" aria-label="스태프·노무 메뉴">' +
          '<button type="button" class="stf__tab on" data-stf-tab="events" role="tab" aria-selected="true">📋 행사·QR</button>' +
          '<button type="button" class="stf__tab" data-stf-tab="attend" role="tab" aria-selected="false">🕒 출퇴근·명단</button>' +
          '<button type="button" class="stf__tab" data-stf-tab="pay" role="tab" aria-selected="false">💰 정산·급여</button>' +
          '<button type="button" class="stf__tab" data-stf-tab="proof" role="tab" aria-selected="false">🔍 증빙 보관함</button>' +
        '</div>' +
        '<div class="stf__body" id="stfBody"></div>' +
      '</div>' +
      '<div class="stf__panelWrap" id="stfPanel" aria-hidden="true">' +
        '<div class="stf__panelScrim" data-stf-panel-close="1"></div>' +
        '<div class="stf__panel" role="dialog" aria-modal="true" aria-labelledby="stfPanelTitle">' +
          '<div class="stf__panelHd"><b id="stfPanelTitle">스태프·노무</b>' +
            '<button type="button" class="stf__x" id="stfPanelClose" aria-label="닫기">✕</button></div>' +
          '<div class="stf__panelBd" id="stfPanelBody"></div>' +
          '<div class="stf__panelFt" id="stfPanelFt" hidden></div>' +
        '</div>' +
      '</div>';
    root.style.setProperty('--stf-accent', CFG.accent);
    root.style.setProperty('--stf-accent-d', CFG.accentDeep);
    root.style.setProperty('--stf-accent-soft', CFG.accent === '#1B3A63' ? '#E9EFF7' : '#E7F4EE');
    root.style.setProperty('--stf-accent-line', CFG.accent === '#1B3A63' ? '#C8D6E8' : '#C9E5D8');
    document.body.appendChild(root);

    var th = document.createElement('div');
    th.id = 'stfToast'; th.className = 'stf__toast';
    th.setAttribute('role', 'status'); th.setAttribute('aria-live', 'polite');
    document.body.appendChild(th);
    S.built = true;

    root.addEventListener('click', function (e) {
      var t = e.target;
      if (t.closest('[data-stf-close]')) { closeAdmin(); return; }
      if (t.closest('[data-stf-panel-close]')) { closePanel(); return; }
      var tab = t.closest('[data-stf-tab]');
      if (tab) { setTab(tab.getAttribute('data-stf-tab')); return; }
      var act = t.closest('[data-stf-act]');
      if (act) { onAct(act.getAttribute('data-stf-act'), act); }
    });
    $('#stfClose', root).addEventListener('click', closeAdmin);
    $('#stfPanelClose', root).addEventListener('click', closePanel);

    if (window.__pickleBack && window.__pickleBack.register) {
      window.__pickleBack.register(function () {
        var p = $('#stfPanel');
        if (p && p.classList.contains('on')) { closePanel(); return true; }
        var r = $('#stfRoot');
        if (r && r.classList.contains('on')) { closeAdmin(); return true; }
        return false;
      });
    }
    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape') return;
      var p = $('#stfPanel');
      if (p && p.classList.contains('on')) { closePanel(); return; }
      var r = $('#stfRoot');
      if (r && r.classList.contains('on')) closeAdmin();
    });
  }

  function openAdmin() {
    build();
    if (!CFG.isAdmin() || !CFG.adminSecret()) {
      toast('관리자 로그인 후 열 수 있습니다', '관리자 모드로 들어온 뒤 👷 스태프·노무를 눌러 주세요');
      return;
    }
    S.role = '';
    var root = $('#stfRoot');
    root.classList.add('on');
    root.setAttribute('aria-hidden', 'false');
    document.documentElement.classList.add('stf-lock');
    setTab(S.tab || 'events');
    loadEvents();
  }
  function closeAdmin() {
    var root = $('#stfRoot');
    if (!root) return;
    root.classList.remove('on');
    root.setAttribute('aria-hidden', 'true');
    if (!$('#stfPanel').classList.contains('on')) document.documentElement.classList.remove('stf-lock');
  }
  function openPanel(title, html, wide) {
    var p = $('#stfPanel');
    $('#stfPanelTitle').textContent = title;
    $('#stfPanelBody').innerHTML = html;
    $('#stfPanelFt').hidden = true;
    $('#stfPanelFt').innerHTML = '';
    p.querySelector('.stf__panel').classList.toggle('stf__panel--wide', !!wide);
    p.classList.add('on');
    p.setAttribute('aria-hidden', 'false');
    document.documentElement.classList.add('stf-lock');
    $('#stfPanelBody').scrollTop = 0;
  }
  function closePanel() {
    var p = $('#stfPanel');
    if (!p) return;
    p.classList.remove('on');
    p.setAttribute('aria-hidden', 'true');
    if (!$('#stfRoot').classList.contains('on')) document.documentElement.classList.remove('stf-lock');
  }
  function setTab(tab) {
    S.tab = ['events', 'attend', 'pay', 'proof'].indexOf(tab) >= 0 ? tab : 'events';
    $$('#stfRoot .stf__tab').forEach(function (b) {
      var on = b.getAttribute('data-stf-tab') === S.tab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    if (S.tab === 'events') renderEvents();
    else if (S.tab === 'attend') renderAttend();
    else if (S.tab === 'pay') renderPay();
    else renderProof();
  }

  /* ---------------- 행사 목록 ---------------- */
  function loadEvents() {
    var body = $('#stfBody');
    if (!body) return;
    body.innerHTML = '<div class="stf-empty">행사 목록을 불러오는 중…</div>';
    api('staff_event_list', { p_site: CFG.site, p_include_closed: true }).then(function (r) {
      if (!r.ok) {
        if (r.error === 'NOT_INSTALLED') { S.installed = false; renderInstall(); return; }
        body.innerHTML = '<div class="stf-empty">' + esc(errText(r)) + '</div>';
        return;
      }
      S.installed = true;
      S.role = r.role || '';
      S.events = r.events || [];
      if (S.events.length && !S.evId) S.evId = S.events[0].id;
      renderEvents();
    });
  }
  function renderInstall() {
    var body = $('#stfBody');
    body.innerHTML =
      '<div class="stf-card stf-install">' +
        '<div class="stf-install__ico">🧩</div>' +
        '<h3>스태프·노무 DB가 아직 설치되지 않았습니다</h3>' +
        '<p>Supabase <b>SQL Editor</b>에서 아래 파일을 한 번 실행하면 바로 쓸 수 있습니다(여러 번 실행해도 안전). ' +
        '설치 전에도 화면과 QR 주소는 열리지만 저장은 되지 않습니다.</p>' +
        '<code id="stfSqlPath">' + esc(CFG.sqlFile || CFG.sqlPath) + '</code>' +
        '<p class="stf-muted" style="margin-top:-6px">저장 위치 ' + esc(CFG.sqlPath) + '</p>' +
        '<div class="stf-row" style="justify-content:center">' +
          '<a class="stf-btn stf-btn--main" href="' + esc(CFG.sqlEditor) + '" target="_blank" rel="noopener">Supabase SQL Editor 열기</a>' +
          '<button type="button" class="stf-btn" data-stf-act="installRetry">설치했으면 새로고침</button>' +
          '<button type="button" class="stf-btn" data-stf-act="copySqlPath">경로 복사</button>' +
        '</div>' +
      '</div>';
  }
  function renderEvents() {
    if (!S.installed) { renderInstall(); return; }
    var body = $('#stfBody');
    var roleBadge = $('#stfRoleBadge');
    if (roleBadge && S.role) {
      roleBadge.hidden = false;
      roleBadge.textContent = S.role === 'master' ? '👑 대표자 마스터' : '🧑‍💼 직원용 실무';
    }
    var list = S.events || [];
    body.innerHTML =
      '<div class="stf-row stf-row--between" style="margin-bottom:12px">' +
        '<div class="stf-grow">' +
          '<h2 class="stf-h2">대회·행사 스태프</h2>' +
          '<p class="stf-muted" style="margin:4px 0 0">행사를 등록하면 <b>계약서 QR</b>과 <b>출퇴근 QR</b>이 만들어집니다. ' +
          '일반 방문객 화면에는 이 메뉴가 보이지 않습니다.</p>' +
        '</div>' +
        '<button type="button" class="stf-btn stf-btn--main" data-stf-act="newEvent">＋ 새 대회·행사 등록</button>' +
      '</div>' +
      (list.length ? list.map(eventCard).join('') :
        '<div class="stf-card stf-empty">아직 등록한 행사가 없습니다.<br>' +
        '<b>＋ 새 대회·행사 등록</b>을 눌러 사업주(갑)와 근무기간을 정해 주세요.</div>');
  }
  function eventCard(ev) {
    var d1 = ev.work_start_date || '—', d2 = ev.work_end_date || ev.work_start_date || '';
    var when = d1 + (d2 && d2 !== d1 ? ' ~ ' + d2 : '');
    var status = ev.status === 'closed'
      ? '<span class="stf-chip stf-chip--mute">마감</span>'
      : '<span class="stf-chip stf-chip--ok">진행</span>';
    return '<article class="stf-card stf-ev" data-stf-ev="' + esc(ev.id) + '">' +
      '<div class="stf-ev__main">' +
        '<h3 class="stf-ev__title">' + esc(ev.title || '(이름 없음)') + ' ' + status + '</h3>' +
        '<div class="stf-ev__meta">' +
          '<b>' + esc(ev.host_name || '지급처 미정') + '</b>' + (ev.host_rep ? ' · 대표 ' + esc(ev.host_rep) : '') + '<br>' +
          '📅 ' + esc(when) + (ev.default_role ? ' · ' + esc(ev.default_role) : '') +
          (ev.default_wage ? ' · 일당 ' + wonW(ev.default_wage) : '') +
        '</div>' +
        '<div class="stf-ev__stats">' +
          '<div class="stf-ev__stat">계약 <b>' + (ev.contract_count || 0) + '명</b></div>' +
          '<div class="stf-ev__stat">출근 기록 <b>' + (ev.present_count || 0) + '건</b></div>' +
          '<div class="stf-ev__stat">계약 일당 합계 <b>' + won(ev.pay_total) + '원</b></div>' +
        '</div>' +
      '</div>' +
      '<div class="stf-ev__acts">' +
        '<button type="button" class="stf-btn stf-btn--soft stf-btn--sm" data-stf-act="qr" data-id="' + esc(ev.id) + '">📱 QR 만들기</button>' +
        '<button type="button" class="stf-btn stf-btn--sm" data-stf-act="attend" data-id="' + esc(ev.id) + '">🕒 출퇴근</button>' +
        '<button type="button" class="stf-btn stf-btn--sm" data-stf-act="pay" data-id="' + esc(ev.id) + '">💰 정산</button>' +
        '<button type="button" class="stf-btn stf-btn--sm" data-stf-act="editEvent" data-id="' + esc(ev.id) + '">✏️ 수정</button>' +
        (S.role === 'master' ? '<button type="button" class="stf-btn stf-btn--sm stf-btn--danger" data-stf-act="delEvent" data-id="' + esc(ev.id) + '">삭제</button>' : '') +
      '</div>' +
    '</article>';
  }
  function findEvent(id) {
    var out = null;
    (S.events || []).forEach(function (e) { if (String(e.id) === String(id)) out = e; });
    return out;
  }

  /* ---------------- 행사 등록·수정 ---------------- */
  function openEventForm(ev) {
    ev = ev || {};
    var hostOpts = HOSTS.map(function (h) {
      return '<option value="' + esc(h.name) + '" data-rep="' + esc(h.rep) + '"' +
        (ev.host_name === h.name ? ' selected' : '') + '>' + esc(h.name) + '</option>';
    }).join('') + '<option value="__custom"' + (ev.host_name && !HOSTS.some(function (h) { return h.name === ev.host_name; }) ? ' selected' : '') + '>직접 입력</option>';

    var presetOpts = PRESETS.map(function (p) {
      return '<option value="' + p.key + '">' + esc(p.label) + (p.wage ? ' · ' + won(p.wage) + '원' : '') + '</option>';
    }).join('');

    openPanel(ev.id ? '✏️ 행사 수정' : '＋ 새 대회·행사 등록',
      '<div class="stf-grid">' +
        '<div class="stf-field stf-field--full"><label for="stfEvTitle">대회·행사 이름 <em>*</em></label>' +
          '<input type="text" id="stfEvTitle" maxlength="120" placeholder="예: 2026 KPPGF 전국 파크골프 대회" value="' + esc(ev.title || '') + '" /></div>' +
        '<div class="stf-field"><label for="stfEvHost">사업주·지급처(갑) <em>*</em></label>' +
          '<select id="stfEvHost">' + hostOpts + '</select></div>' +
        '<div class="stf-field"><label for="stfEvHostRep">사업주 대표자</label>' +
          '<input type="text" id="stfEvHostRep" maxlength="40" placeholder="예: 이동운" value="' + esc(ev.host_rep || '') + '" /></div>' +
        '<div class="stf-field stf-field--full" id="stfEvHostCustomWrap"' + (ev.host_name && !HOSTS.some(function (h) { return h.name === ev.host_name; }) ? '' : ' hidden') + '>' +
          '<label for="stfEvHostCustom">사업주 이름 직접 입력 <em>*</em></label>' +
          '<input type="text" id="stfEvHostCustom" maxlength="80" placeholder="예: 피닉스" value="' +
            esc(ev.host_name && !HOSTS.some(function (h) { return h.name === ev.host_name; }) ? ev.host_name : '') + '" /></div>' +
        '<div class="stf-field"><label for="stfEvStart">근무 시작일 <em>*</em></label>' +
          '<input type="date" id="stfEvStart" value="' + esc(ev.work_start_date || todayKst()) + '" /></div>' +
        '<div class="stf-field"><label for="stfEvEnd">근무 종료일</label>' +
          '<input type="date" id="stfEvEnd" value="' + esc(ev.work_end_date || ev.work_start_date || todayKst()) + '" /></div>' +
        '<div class="stf-field"><label for="stfEvPreset">직군 프리셋</label>' +
          '<select id="stfEvPreset">' + presetOpts + '</select></div>' +
        '<div class="stf-field"><label for="stfEvStatus">상태</label>' +
          '<select id="stfEvStatus">' +
            '<option value="open"' + (ev.status !== 'closed' ? ' selected' : '') + '>진행(계약서 QR 열림)</option>' +
            '<option value="closed"' + (ev.status === 'closed' ? ' selected' : '') + '>마감(새 계약서 받지 않음)</option>' +
          '</select></div>' +
        '<div class="stf-field stf-field--full"><label for="stfEvRole">직군 <em>*</em></label>' +
          '<input type="text" id="stfEvRole" maxlength="60" placeholder="예: 홀 기록요원" value="' + esc(ev.default_role || '') + '" /></div>' +
        '<div class="stf-field stf-field--full"><label for="stfEvHours">근무시간</label>' +
          '<input type="text" id="stfEvHours" maxlength="120" placeholder="예: 07:30~16:30 (점심 1시간 제외, 실근무 8시간)" value="' + esc(ev.default_hours || '') + '" /></div>' +
        '<div class="stf-field stf-field--full"><label for="stfEvWage">일당(원) <em>*</em></label>' +
          '<input type="number" id="stfEvWage" min="0" max="5000000" step="1000" value="' + (ev.default_wage || 0) + '" /></div>' +
      '</div>' +
      '<p class="stf-note" style="margin-top:12px">2027년 최저시급 <b>10,700원</b> 기준 — 8시간 85,600원 / 10시간 107,000원 이상이어야 합니다. ' +
      '일당에는 점심 1시간을 뺀 <b>실근무</b> 시간을 적어 주세요.</p>',
      false);

    var hostSel = $('#stfEvHost'), rep = $('#stfEvHostRep');
    function toggleCustom() {
      var wrap = $('#stfEvHostCustomWrap');
      if (wrap) wrap.hidden = hostSel.value !== '__custom';
    }
    hostSel.addEventListener('change', function () {
      var o = hostSel.options[hostSel.selectedIndex];
      toggleCustom();
      if (hostSel.value === '__custom') { try { $('#stfEvHostCustom').focus(); } catch (e) {} return; }
      rep.value = o.getAttribute('data-rep') || '';
    });
    toggleCustom();
    if (!ev.id && !ev.host_name && hostSel.options.length) rep.value = hostSel.options[0].getAttribute('data-rep') || '';

    var preset = $('#stfEvPreset');
    function applyPreset() {
      var p = null;
      PRESETS.forEach(function (x) { if (x.key === preset.value) p = x; });
      if (!p || p.key === 'custom') return;
      $('#stfEvRole').value = p.label;
      $('#stfEvHours').value = p.hours;
      $('#stfEvWage').value = p.wage;
    }
    if (!ev.id) { preset.value = 'recorder'; applyPreset(); }
    preset.addEventListener('change', applyPreset);

    var ft = $('#stfPanelFt');
    ft.hidden = false;
    ft.innerHTML = '<button type="button" class="stf-btn" data-stf-act="closePanel">취소</button>' +
      '<button type="button" class="stf-btn stf-btn--main" data-stf-act="saveEvent" data-id="' + esc(ev.id || '') + '">저장</button>';
  }

  function saveEvent(id) {
    var title = ($('#stfEvTitle') || {}).value || '';
    var host = ($('#stfEvHost') || {}).value || '';
    if (host === '__custom') {
      host = (($('#stfEvHostCustom') || {}).value || '').trim();
      if (!host) { toast('사업주 이름을 직접 입력해 주세요'); try { $('#stfEvHostCustom').focus(); } catch (e) {} return; }
    }
    var body = {
      p_site: CFG.site,
      p_id: id || null,
      p_title: title.trim(),
      p_host_name: host.trim(),
      p_host_rep: (($('#stfEvHostRep') || {}).value || '').trim(),
      p_start: ($('#stfEvStart') || {}).value || null,
      p_end: ($('#stfEvEnd') || {}).value || null,
      p_role: (($('#stfEvRole') || {}).value || '').trim(),
      p_hours: (($('#stfEvHours') || {}).value || '').trim(),
      p_wage: Number((($('#stfEvWage') || {}).value || 0)) || 0,
      p_status: ($('#stfEvStatus') || {}).value || 'open'
    };
    if (!body.p_title) { toast('대회·행사 이름을 입력해 주세요'); try { $('#stfEvTitle').focus(); } catch (e) {} return; }
    if (!body.p_start) { toast('근무 시작일을 골라 주세요'); return; }
    if (body.p_wage < 0) { toast('일당을 확인해 주세요'); return; }
    api('staff_event_upsert', body).then(function (r) {
      if (!r.ok) { toast('저장하지 못했습니다', errText(r)); return; }
      toast('저장했습니다', r.action === 'INSERT' ? '이제 QR을 만들어 스태프에게 보낼 수 있습니다.' : '수정 내용을 반영했습니다.');
      S.evId = r.id;
      closePanel();
      loadEvents();
    });
  }

  function confirmDelete(id) {
    var ev = findEvent(id);
    if (!ev) return;
    var reason = window.prompt('행사를 목록에서 감춥니다.\n계약서·출퇴근·급여명세서 발송 기록은 증빙으로 그대로 남습니다.\n\n삭제 사유를 적어 주세요:', '운영 종료');
    if (reason == null) return;
    api('staff_event_delete', { p_site: CFG.site, p_id: id, p_reason: reason }).then(function (r) {
      if (!r.ok) { toast('삭제하지 못했습니다', errText(r)); return; }
      toast('목록에서 감췄습니다', '증빙 기록은 그대로 남아 있습니다.');
      if (S.evId === id) S.evId = '';
      loadEvents();
    });
  }

  /* ---------------- QR 만들기 ---------------- */
  function qrUrl(kind, id) {
    var base = location.origin + location.pathname;
    return base + '?staff_' + kind + '=' + encodeURIComponent(id);
  }
  /* 계약서 QR — role 을 붙이면 그 직군·근무시간·일당이 계약서 화면에서 고정됩니다 */
  function qrContractUrl(id, roleKey) {
    var u = qrUrl('contract', id);
    return roleKey ? u + '&role=' + encodeURIComponent(roleKey) : u;
  }
  /* 직접 만든 직군 QR — QR 이 길어지지 않게 짧은 파라미터(rn·wh·wg)만 씁니다 */
  function qrCustomUrl(id, roleName, hours, wage) {
    var u = qrUrl('contract', id) + '&rn=' + encodeURIComponent(roleName);
    if (hours) u += '&wh=' + encodeURIComponent(hours);
    if (wage) u += '&wg=' + encodeURIComponent(wage);
    return u + '&lock=1';
  }
  /* QR 주소의 직군 고정 파라미터 해석 — role=scorer|staff|referee 또는 rn·wh·wg·lock=1 */
  function decodeParam(v) {
    var s = String(v == null ? '' : v);
    try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch (e) { return s; }
  }
  function readLockParams(q) {
    var roleKey = String(q.get('role') || '').toLowerCase();
    if (QR_ROLES[roleKey]) {
      var p = QR_ROLES[roleKey];
      return { locked: true, role: p.label, hours: p.hours, wage: p.wage, preset: p.key, source: 'role' };
    }
    var rn = decodeParam(q.get('rn') || q.get('role_name') || '').trim();
    var wh = decodeParam(q.get('wh') || q.get('hours') || '').trim();
    var wg = Number(String(q.get('wg') || q.get('wage') || '').replace(/[^0-9]/g, '')) || 0;
    if (!rn && !wh && !wg) return null;
    var lock = String(q.get('lock') || '').toLowerCase();
    var wantLock = lock === '1' || lock === 'true' || lock === 'yes';
    return {
      /* 직군명과 일당이 둘 다 있어야 잠급니다 — 0원·빈 직군으로 잠기지 않게 */
      locked: wantLock && !!rn && wg > 0,
      role: rn, hours: wh, wage: wg, preset: '', source: 'custom'
    };
  }
  function openQr(id) {
    var ev = findEvent(id);
    if (!ev) return;
    if (!window.qrcode) {
      openPanel('📱 QR', '<div class="stf-empty">QR 생성기를 불러오는 중…</div>');
      loadScript('assets/js/qrcode-generator.js').then(function () { openQr(id); })
        .catch(function () { $('#stfPanelBody').innerHTML = '<div class="stf-empty">QR 생성기를 불러오지 못했습니다 — 새로고침 후 다시 시도해 주세요.</div>'; });
      return;
    }
    S.qrAdminId = id;
    S.cq = null;
    var urlOf = {};
    QR_ITEMS.forEach(function (it) { urlOf[it.key] = qrItemUrl(it, id); });

    function qrCard(it) {
      var url = urlOf[it.key];
      return '<div class="stf-qrbox__one" data-qrkey="' + it.key + '">' +
        '<b>' + it.no + ' ' + esc(it.name) + ' QR</b><small>' + esc(it.card) + '</small>' +
        '<div id="' + it.host + '"></div>' +
        '<div class="stf-qrbox__url">' + esc(url) + '</div>' +
        '<div class="stf-row" style="justify-content:center;margin-top:10px;flex-wrap:wrap">' +
          '<button type="button" class="stf-btn stf-btn--sm" data-stf-act="qrCopy" data-url="' + esc(url) + '">링크 복사</button>' +
          '<button type="button" class="stf-btn stf-btn--sm" data-stf-act="qrOpen" data-url="' + esc(url) + '">화면 열어 보기</button>' +
          '<button type="button" class="stf-btn stf-btn--sm" data-stf-act="qrPngOne" data-key="' + it.key + '">🖼 PNG</button>' +
          '<button type="button" class="stf-btn stf-btn--sm" data-stf-act="qrPrintOne" data-key="' + it.key + '">🖨 이 QR만 인쇄</button>' +
        '</div>' +
      '</div>';
    }
    var cards = QR_ITEMS.map(qrCard).join('');

    openPanel('📱 QR 만들기 — ' + (ev.title || ''),
      '<p class="stf-note">스태프 휴대폰으로 이 QR을 찍으면 <b>홈페이지 전체 대신 전용 화면</b>이 열립니다. ' +
      '직군 전용 QR은 <b>직군·근무시간·일당이 고정</b>되어, 스태프가 다른 직군의 일당으로 바꿔 서명할 수 없습니다. ' +
      '출퇴근 QR은 대회 당일 <b>본부석에 1장만</b> 붙여 주세요(전 직군 공용).</p>' +
      '<p class="stf-note" style="margin-top:8px">인쇄물·PNG에는 <b>일당과 근무시간을 넣지 않습니다</b> — 현장에서 다른 사람이 볼 수 있기 때문입니다. 금액·근무시간은 이 관리자 화면과 스태프 본인 계약서 화면에만 나옵니다.</p>' +
      '<div class="stf-qrbox stf-qrbox--multi" style="margin-top:14px">' + cards + '</div>' +
      '<div class="stf-cq">' +
        '<h3>＋ 다른 직군·일당 전용 QR 직접 만들기</h3>' +
        '<p class="stf-note">위 3종에 없는 직군(예: 주차안내, 총괄스텝)은 직군명·근무시간·일당을 적어 전용 QR을 만드세요. ' +
        '만든 QR로는 그 직군·시간·일당이 <b>고정</b>된 계약서가 열립니다.</p>' +
        '<div class="stf-grid">' +
          '<div class="stf-field"><label for="stfCqRole">직군명 <em>*</em></label>' +
            '<input type="text" id="stfCqRole" maxlength="30" placeholder="예: 주차안내" /></div>' +
          '<div class="stf-field"><label for="stfCqWage">일당(원) <em>*</em></label>' +
            '<input type="number" id="stfCqWage" min="0" max="2000000" step="1000" placeholder="예: 120000" /></div>' +
          '<div class="stf-field stf-field--full"><label for="stfCqHours">근무시간 <em>*</em></label>' +
            '<input type="text" id="stfCqHours" maxlength="60" placeholder="예: 07:00~18:00 (점심 1시간 제외, 실근무 10시간)" /></div>' +
        '</div>' +
        '<div class="stf-row" style="margin-top:10px">' +
          '<button type="button" class="stf-btn stf-btn--main stf-btn--sm" data-stf-act="qrCustom">전용 QR 만들기</button>' +
        '</div>' +
        '<div id="stfCqResult"></div>' +
      '</div>' +
      '<p class="stf-note" style="margin-top:14px">QR 속 주소는 그 행사 전용입니다. 다른 행사를 만들면 새 QR이 생기고, ' +
      '행사를 삭제하면 그 QR은 안내 문구만 보입니다.</p>',
      true);
    QR_ITEMS.forEach(function (it) { drawQr('#' + it.host, urlOf[it.key]); });
    var ft = $('#stfPanelFt');
    ft.hidden = false;
    ft.innerHTML = '<button type="button" class="stf-btn" data-stf-act="qrPng" data-id="' + esc(id) + '">🖼 전체 PNG 저장</button>' +
      '<button type="button" class="stf-btn stf-btn--main" data-stf-act="qrPrint" data-id="' + esc(id) + '">🖨 전체 QR 인쇄</button>';
  }

  /* ---------------- 다른 직군·일당 전용 QR 직접 만들기 ---------------- */
  function makeCustomQr() {
    var role = (($('#stfCqRole') || {}).value || '').trim();
    var hours = (($('#stfCqHours') || {}).value || '').trim();
    var wage = Number((($('#stfCqWage') || {}).value || 0)) || 0;
    if (!role) { toast('직군명을 입력해 주세요', '예: 주차안내 · 총괄스텝'); try { $('#stfCqRole').focus(); } catch (e) {} return; }
    if (!hours) { toast('근무시간을 적어 주세요', '예: 07:00~18:00 (점심 1시간 제외, 실근무 10시간)'); try { $('#stfCqHours').focus(); } catch (e) {} return; }
    if (!wage) { toast('일당을 입력해 주세요', '예: 120000 · 200000'); try { $('#stfCqWage').focus(); } catch (e) {} return; }
    if (wage > 2000000) { toast('일당이 너무 큽니다', '200만 원 이하로 적어 주세요.'); return; }
    if (!S.qrAdminId) return;
    var url = qrCustomUrl(S.qrAdminId, role, hours, wage);
    S.cq = { url: url, role: role, hours: hours, wage: wage };
    var box = $('#stfCqResult');
    if (!box) return;
    box.innerHTML = '<div class="stf-qrbox__one" style="margin-top:14px">' +
        '<b>＋ ' + esc(role) + ' 전용 계약 QR</b>' +
        '<small>' + esc(hours || '근무시간 미지정') + ' · 일당 ' + won(wage) + '원 고정</small>' +
        '<div id="stfCqCanvas"></div>' +
        '<div class="stf-qrbox__url">' + esc(url) + '</div>' +
        '<div class="stf-row" style="justify-content:center;margin-top:10px;flex-wrap:wrap">' +
          '<button type="button" class="stf-btn stf-btn--sm" data-stf-act="qrCopy" data-url="' + esc(url) + '">링크 복사</button>' +
          '<button type="button" class="stf-btn stf-btn--sm" data-stf-act="qrOpen" data-url="' + esc(url) + '">화면 열어 보기</button>' +
          '<button type="button" class="stf-btn stf-btn--sm" data-stf-act="cqPng">🖼 PNG</button>' +
          '<button type="button" class="stf-btn stf-btn--sm" data-stf-act="cqPrint">🖨 이 QR만 인쇄</button>' +
        '</div>' +
        '<p class="stf-note" style="margin-top:6px">이 QR로 서명하면 직군·근무시간·일당이 고정되어 스태프가 바꿀 수 없습니다. ' +
        '인쇄물·PNG에는 일당 금액이 나오지 않습니다.</p>' +
      '</div>';
    drawQr('#stfCqCanvas', url);
    toast('전용 QR을 만들었습니다', role + ' · 일당 ' + won(wage) + '원 고정');
    try { box.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
  }
  /* 맞춤 QR — 출력물(인쇄·PNG)에는 일당·근무시간을 빼고 직군명·용도만 적습니다 */
  function customQrItem(ev) {
    if (!S.cq) return null;
    var it = {
      key: 'custom', host: 'stfCqCanvas', kind: 'contract',
      title: S.cq.role + ' · 전자근로계약서',
      hint: '휴대폰 카메라로 찍어 서명해 주세요.',
      url: S.cq.url
    };
    it.cond = qrItemCond(it, ev || findEvent(S.qrAdminId) || {});
    return it;
  }
  function saveCustomQrPng() {
    if (!S.cq) { toast('먼저 전용 QR을 만들어 주세요', '직군명·일당을 적고 [전용 QR 만들기]를 눌러 주세요.'); return; }
    var it = customQrItem();
    qrCanvasPng('#stfCqCanvas', CFG.filePrefix + '_QR_' + safeName(S.cq.role) + '_' + fileStamp() + '.png',
      it.title, it.cond, it.url)
      .then(function () { toast('QR PNG를 저장했습니다', S.cq.role + ' 전용 · 제목이 함께 들어갔습니다.'); })
      .catch(function () { toast('QR 저장에 문제가 있었습니다', '인쇄로도 만들 수 있습니다.'); });
  }
  function printCustomQr() {
    if (!S.cq) { toast('먼저 전용 QR을 만들어 주세요', '직군명·일당을 적고 [전용 QR 만들기]를 눌러 주세요.'); return; }
    var ev = findEvent(S.qrAdminId) || {};
    printHtml(qrPrintPage(customQrItem(ev), ev));
  }
  function drawQr(sel, url) {
    var host = $(sel);
    if (!host) return;
    try {
      var qr = window.qrcode(0, 'M');
      qr.addData(url);
      qr.make();
      var cell = 8, margin = 4;
      var n = qr.getModuleCount();
      var size = (n + margin * 2) * cell;
      var cv = document.createElement('canvas');
      cv.width = size; cv.height = size;
      var ctx = cv.getContext('2d');
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#000000';
      for (var r = 0; r < n; r++) {
        for (var c = 0; c < n; c++) {
          if (qr.isDark(r, c)) ctx.fillRect((c + margin) * cell, (r + margin) * cell, cell, cell);
        }
      }
      host.innerHTML = '';
      cv.style.width = '100%';
      cv.style.height = 'auto';
      cv.style.imageRendering = 'pixelated';
      host.appendChild(cv);
    } catch (e) {
      host.innerHTML = '<div class="stf-muted">QR을 만들지 못했습니다 — 링크를 복사해 보내 주세요.</div>';
    }
  }
  /* 화면 QR을 720px PNG로 저장 */
  /* 캔버스 글자 줄바꿈 */
  function wrapText(ctx, text, maxWidth) {
    var words = String(text || '').split(' ').filter(function (w) { return w !== ''; });
    var out = [], cur = '';
    for (var i = 0; i < words.length; i++) {
      var t = cur ? cur + ' ' + words[i] : words[i];
      if (cur && ctx.measureText(t).width > maxWidth) { out.push(cur); cur = words[i]; }
      else cur = t;
    }
    if (cur) out.push(cur);
    return out.length ? out : [''];
  }

  /* 화면 QR → 저장용 PNG. 제목·부제를 QR 위아래에 크게 넣은 흰 바탕 안내 이미지로 만듭니다.
     (QR 본체는 정수 배율로 그려 모듈이 깨지지 않게 하고, 주위에 흰 여백을 넉넉히 둡니다) */
  function qrCanvasPng(hostSel, name, title, cond, url) {
    var host = $(hostSel);
    var src = host ? host.querySelector('canvas') : null;
    /* QR을 URL로 다시 그립니다 — 긴 주소(맞춤 직군)에서도 모듈이 1px로 깨지지 않게 */
    var mod = null;
    if (url && window.qrcode) {
      try { mod = window.qrcode(0, 'M'); mod.addData(url); mod.make(); } catch (e) { mod = null; }
    }
    if (!src && !mod) return Promise.reject(new Error('no qr'));
    var W = 1080, padX = 80, qrBox = W - padX * 2;
    var cv = document.createElement('canvas');
    var ctx = cv.getContext('2d');
    function font(px, weight) {
      return (weight || 700) + ' ' + px + 'px Pretendard, "Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
    }
    var T = String(title || '').trim();
    var C = String(cond || '').trim();
    ctx.font = font(58);
    var tLines = T ? wrapText(ctx, T, qrBox) : [];
    ctx.font = font(38, 600);
    var cLines = C ? wrapText(ctx, C, qrBox) : [];

    var headTop = 52, kickH = 46;
    var topH = headTop + kickH + tLines.length * 70 + cLines.length * 52 + 36;
    var botTop = 34;
    var botH = botTop + tLines.length * 68 + cLines.length * 50 + 70;
    cv.width = W;
    cv.height = Math.round(topH + qrBox + botH);

    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    var y = headTop;
    ctx.fillStyle = '#5A6B63'; ctx.font = font(28, 600);
    ctx.fillText(CFG.siteLabel + ' ' + CFG.brand + ' · 스태프 QR', W / 2, y);
    y += kickH;
    ctx.fillStyle = '#11201A'; ctx.font = font(58);
    for (var i = 0; i < tLines.length; i++) { ctx.fillText(tLines[i], W / 2, y); y += 70; }
    ctx.fillStyle = '#2A3C33'; ctx.font = font(38, 600);
    for (var j = 0; j < cLines.length; j++) { ctx.fillText(cLines[j], W / 2, y); y += 52; }
    y += 36;

    /* QR — 모듈 배율을 정수로만 잡아 흐려지지 않게, 주위에 흰 여백(quiet zone)을 넉넉히 */
    var drawW, dx, dy;
    ctx.imageSmoothingEnabled = false;
    if (mod) {
      var n = mod.getModuleCount(), quiet = 4;
      var cell = Math.max(2, Math.floor(qrBox / (n + quiet * 2)));
      drawW = cell * (n + quiet * 2);
      dx = Math.round((W - drawW) / 2);
      dy = Math.round(y + (qrBox - drawW) / 2);
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(dx, dy, drawW, drawW);
      ctx.fillStyle = '#000000';
      var ox = dx + quiet * cell, oy = dy + quiet * cell;
      for (var r = 0; r < n; r++) {
        for (var c = 0; c < n; c++) {
          if (mod.isDark(r, c)) ctx.fillRect(ox + c * cell, oy + r * cell, cell, cell);
        }
      }
    } else {
      var scale = Math.max(1, Math.floor(qrBox / src.width));
      drawW = src.width * scale;
      dx = Math.round((W - drawW) / 2);
      dy = Math.round(y + (qrBox - drawW) / 2);
      ctx.drawImage(src, dx, dy, drawW, drawW);
    }

    var y2 = Math.round(y + qrBox + botTop);
    ctx.fillStyle = '#11201A'; ctx.font = font(56);
    for (var k = 0; k < tLines.length; k++) { ctx.fillText(tLines[k], W / 2, y2); y2 += 68; }
    ctx.fillStyle = '#2A3C33'; ctx.font = font(36, 600);
    for (var m = 0; m < cLines.length; m++) { ctx.fillText(cLines[m], W / 2, y2); y2 += 50; }

    return new Promise(function (resolve, reject) {
      cv.toBlob(function (b) {
        if (!b) { reject(new Error('blob')); return; }
        var a = document.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
        resolve(true);
      }, 'image/png');
    });
  }

  /* ---- 인쇄 (A4 세로 · QR 한 장당 한 페이지) ---- */
  function qrPrintPage(it, ev) {
    ev = ev || {};
    var head = [CFG.siteLabel + ' ' + CFG.brand, ev.title || '', ev.host_name ? '사업주(갑) ' + ev.host_name + (ev.host_rep ? ' 대표 ' + ev.host_rep : '') : '',
      ev.work_start_date || ''].filter(function (x) { return !!x; }).join(' · ');
    var cond = qrItemCond(it, ev);
    return '<div class="qrpage">' +
      '<div class="hd">' + esc(head) + '</div>' +
      '<div class="body">' +
        '<h2>' + esc(it.title) + '</h2>' +
        '<div class="qrimg">' + qrSvg(it.url) + '</div>' +
        '<div class="cap">' + esc(it.title) + '</div>' +
        '<p class="cond2">' + esc(cond) + '</p>' +
      '</div>' +
    '</div>';
  }
  function printQrAll(id) {
    var ev = findEvent(id) || {};
    var pages = QR_ITEMS.map(function (it) { return qrPrintPage({ key: it.key, title: it.title, hint: it.hint, url: qrItemUrl(it, id) }, ev); }).join('');
    printHtml(pages);
  }
  function printQrOne(id, key) {
    var it = qrItemByKey(key);
    if (!it) return;
    printHtml(qrPrintPage({ key: it.key, title: it.title, hint: it.hint, url: qrItemUrl(it, id) }, findEvent(id) || {}));
  }
  function printQr(id) { printQrAll(id); }
  function qrSvg(url) {
    try {
      var qr = window.qrcode(0, 'M');
      qr.addData(url); qr.make();
      return qr.createSvgTag({ cellSize: 8, margin: 4 });
    } catch (e) { return '<p>' + esc(url) + '</p>'; }
  }

  /* ---------------- 출퇴근·명단 ---------------- */
  function ensureEventData(evId, cb) {
    if (!evId) { cb(); return; }
    if (S.evId === evId && (S.contracts.length || S.att.length)) { cb(); return; }
    S.evId = evId;
    S.loading = true;
    Promise.all([
      api('staff_contract_list', { p_site: CFG.site, p_event_id: evId }),
      api('staff_attendance_list', { p_site: CFG.site, p_event_id: evId })
    ]).then(function (res) {
      S.loading = false;
      if (!res[0].ok) { if (res[0].error === 'NOT_INSTALLED') { S.installed = false; renderInstall(); return; } }
      S.contracts = res[0].ok ? (res[0].contracts || []) : [];
      S.att = res[1].ok ? (res[1].attendance || []) : [];
      cb();
    });
  }
  function jumpToEvent(id, tab) {
    S.evId = id;
    S.contracts = []; S.att = [];
    setTab(tab);
  }

  function renderAttend() {
    if (!S.installed) { renderInstall(); return; }
    var body = $('#stfBody');
    if (!S.events.length) {
      body.innerHTML = '<div class="stf-card stf-empty">먼저 <b>행사·QR</b> 탭에서 대회·행사를 등록해 주세요.</div>';
      return;
    }
    var opts = S.events.map(function (e) {
      return '<option value="' + esc(e.id) + '"' + (String(e.id) === String(S.evId) ? ' selected' : '') + '>' +
        esc(e.title || '(이름 없음)') + ' · ' + esc(e.work_start_date || '') + '</option>';
    }).join('');
    body.innerHTML =
      '<div class="stf-row stf-row--between" style="margin-bottom:12px">' +
        '<div class="stf-field stf-grow" style="max-width:460px"><label for="stfEvSel">대회·행사</label>' +
          '<select id="stfEvSel">' + opts + '</select></div>' +
        '<button type="button" class="stf-btn stf-btn--sm" data-stf-act="reloadAtt">⟳ 새로고침</button>' +
      '</div>' +
      '<div id="stfAttBody"><div class="stf-empty">불러오는 중…</div></div>';
    var sel = $('#stfEvSel');
    sel.addEventListener('change', function () { jumpToEvent(sel.value, 'attend'); });
    ensureEventData(S.evId, renderAttBody);
  }

  function renderAttBody() {
    var host = $('#stfAttBody');
    if (!host) return;
    var ev = findEvent(S.evId) || {};
    var dates = dateRange(ev.work_start_date, ev.work_end_date || ev.work_start_date, 31);
    if (!dates.length) {
      var seen = {};
      (S.att || []).forEach(function (a) { seen[a.work_date] = 1; });
      dates = Object.keys(seen).sort();
    }
    if (!dates.length) dates = [todayKst()];

    if (!S.contracts.length) {
      host.innerHTML = '<div class="stf-card stf-empty">아직 서명한 스태프가 없습니다.<br>' +
        '<b>📱 QR 만들기</b>에서 계약서 QR을 스태프에게 보내 주세요.</div>';
      return;
    }

    var byKey = {};
    (S.att || []).forEach(function (a) { byKey[a.contract_id + '|' + a.work_date] = a; });

    var html = '<div class="stf-note" style="margin-bottom:10px">' +
      '출퇴근 QR 스캔이 안 된 사람은 <b>[정상 퇴근 인정]</b>으로 바로잡고, 시각이 틀렸으면 <b>[출퇴근 수정]</b>을 누르세요. ' +
      '보정 사유와 보정한 사람(역할)이 자동으로 기록되어 정산·증빙에 그대로 남습니다.</div>' +
      '<div class="stf-tblWrap"><table class="stf-tbl"><thead><tr>' +
      '<th>성명</th><th>직군</th><th>근무일</th><th>출근</th><th>퇴근</th><th>상태</th><th>보정 기록</th><th></th>' +
      '</tr></thead><tbody>';

    S.contracts.forEach(function (c) {
      dates.forEach(function (d) {
        var a = byKey[c.id + '|' + d] || null;
        var off = ev.status === 'closed';
        var st = !a ? '<span class="stf-chip stf-chip--warn">미스캔</span>'
          : (a.status === 'absent' ? '<span class="stf-chip stf-chip--mute">결근</span>'
            : (a.status === 'adjusted' ? '<span class="stf-chip stf-chip--warn">보정</span>'
              : '<span class="stf-chip stf-chip--ok">정상</span>'));
        html += '<tr class="' + (!a ? 'is-warn' : '') + '">' +
          '<td class="stf-tdName">' + esc(c.worker_name) + '<br><small class="stf-muted">' + esc(phoneText(c.worker_phone)) + '</small></td>' +
          '<td>' + esc(c.role_type || '—') + '</td>' +
          '<td>' + esc(d) + '</td>' +
          '<td>' + (a && a.check_in_at ? esc(isoToKstTime(a.check_in_at)) : '—') + '</td>' +
          '<td>' + (a && a.check_out_at ? esc(isoToKstTime(a.check_out_at)) : '—') + '</td>' +
          '<td>' + st + '</td>' +
          '<td><small class="stf-muted">' + (a && (a.adjust_reason || a.adjusted_by)
              ? esc((a.adjusted_by === 'master' ? '마스터' : a.adjusted_by === 'staff' ? '사무국장' : a.adjusted_by || '') + (a.adjust_reason ? ' · ' + a.adjust_reason : ''))
              : '—') + '</small></td>' +
          '<td class="stf-tdActs">' +
            '<button type="button" class="stf-btn stf-btn--sm" data-stf-act="adjust" data-cid="' + esc(c.id) + '" data-date="' + esc(d) + '">출퇴근 수정</button> ' +
            (!a || (!a.check_in_at && !a.check_out_at)
              ? '<button type="button" class="stf-btn stf-btn--sm stf-btn--soft" data-stf-act="recognize" data-cid="' + esc(c.id) + '" data-date="' + esc(d) + '">정상 퇴근 인정</button>'
              : '') +
          '</td>' +
        '</tr>';
      });
    });
    html += '</tbody></table></div>';
    host.innerHTML = html;
  }

  function findContract(id) {
    var out = null;
    (S.contracts || []).forEach(function (c) { if (String(c.id) === String(id)) out = c; });
    return out;
  }
  function stdTimes(ev) {
    var m = String((ev && ev.default_hours) || '').match(/(\d{1,2}:\d{2})\s*[~\-–]\s*(\d{1,2}:\d{2})/);
    return { start: m ? m[1] : '07:30', end: m ? m[2] : '16:30' };
  }
  function openAdjust(cid, date, preset) {
    var c = findContract(cid);
    if (!c) return;
    var ev = findEvent(S.evId) || {};
    var a = null;
    (S.att || []).forEach(function (x) { if (String(x.contract_id) === String(cid) && x.work_date === date) a = x; });
    var t = stdTimes(ev);
    var inVal = a && a.check_in_at ? dtLocalValue(a.check_in_at) : (preset === 'recognize' ? date + 'T' + t.start : '');
    var outVal = a && a.check_out_at ? dtLocalValue(a.check_out_at) : (preset === 'recognize' ? date + 'T' + t.end : '');
    var reason = (a && a.adjust_reason) || (preset === 'recognize' ? '사유 확인 후 정상 퇴근 처리' : '');

    openPanel((preset === 'recognize' ? '✅ 정상 퇴근 인정 — ' : '🕒 출퇴근 수정 — ') + c.worker_name,
      '<p class="stf-note">' + esc(c.worker_name) + ' · ' + esc(phoneText(c.worker_phone)) + ' · ' + esc(date) + '</p>' +
      '<div class="stf-grid" style="margin-top:12px">' +
        '<div class="stf-field"><label for="stfAdjIn">출근 시각</label>' +
          '<input type="datetime-local" id="stfAdjIn" value="' + esc(inVal) + '" /></div>' +
        '<div class="stf-field"><label for="stfAdjOut">퇴근 시각</label>' +
          '<input type="datetime-local" id="stfAdjOut" value="' + esc(outVal) + '" /></div>' +
        '<div class="stf-field"><label for="stfAdjStatus">상태</label>' +
          '<select id="stfAdjStatus">' +
            '<option value="present"' + (!a || a.status === 'present' ? ' selected' : '') + '>정상 근무</option>' +
            '<option value="adjusted"' + (a && a.status === 'adjusted' ? ' selected' : '') + '>보정 완료</option>' +
            '<option value="absent"' + (a && a.status === 'absent' ? ' selected' : '') + '>결근(정산 제외)</option>' +
          '</select></div>' +
        '<div class="stf-field"><label>보정한 사람</label><input type="text" value="' +
          esc(S.role === 'master' ? '대표자 마스터' : '사무국장(직원)') + '" readonly /></div>' +
        '<div class="stf-field stf-field--full"><label for="stfAdjReason">보정 사유 <em>*</em></label>' +
          '<input type="text" id="stfAdjReason" maxlength="300" placeholder="예: 사유 확인 후 정상 퇴근 처리" value="' + esc(reason) + '" /></div>' +
      '</div>' +
      '<p class="stf-note" style="margin-top:12px">여기서 고친 시각은 <b>한국시간(Asia/Seoul)</b> 기준으로 저장됩니다. ' +
      '정산 엑셀의 근무일수·지급액에 바로 반영됩니다.</p>', false);

    var ft = $('#stfPanelFt');
    ft.hidden = false;
    ft.innerHTML = '<button type="button" class="stf-btn" data-stf-act="closePanel">취소</button>' +
      '<button type="button" class="stf-btn stf-btn--main" data-stf-act="saveAdjust" data-cid="' + esc(cid) + '" data-date="' + esc(date) + '">저장</button>';
  }
  function saveAdjust(cid, date) {
    var body = {
      p_site: CFG.site,
      p_event_id: S.evId,
      p_contract_id: cid,
      p_work_date: date,
      p_check_in: ($('#stfAdjIn') || {}).value || '',
      p_check_out: ($('#stfAdjOut') || {}).value || '',
      p_status: ($('#stfAdjStatus') || {}).value || 'adjusted',
      p_reason: (($('#stfAdjReason') || {}).value || '').trim()
    };
    if (body.p_reason.length < 2) { toast('보정 사유를 적어 주세요'); try { $('#stfAdjReason').focus(); } catch (e) {} return; }
    if (body.p_check_in) body.p_check_in = body.p_check_in.replace('T', ' ');
    if (body.p_check_out) body.p_check_out = body.p_check_out.replace('T', ' ');
    api('staff_attendance_adjust', body).then(function (r) {
      if (!r.ok) { toast('저장하지 못했습니다', errText(r)); return; }
      toast('출퇴근을 보정했습니다', '사유와 보정자가 함께 기록되었습니다.');
      closePanel();
      S.att = [];
      reloadAtt();
    });
  }
  function reloadAtt() {
    if (!S.evId) return;
    Promise.all([
      api('staff_contract_list', { p_site: CFG.site, p_event_id: S.evId }),
      api('staff_attendance_list', { p_site: CFG.site, p_event_id: S.evId })
    ]).then(function (res) {
      if (res[0].ok) S.contracts = res[0].contracts || [];
      if (res[1].ok) S.att = res[1].attendance || [];
      if (S.tab === 'attend') renderAttBody();
      else if (S.tab === 'pay') renderPayBody();
    });
  }
  function recognize(cid, date) { openAdjust(cid, date, 'recognize'); }

  /* ---------------- 정산·급여 ---------------- */
  function payrollRows() {
    var days = {};
    (S.att || []).forEach(function (a) {
      if (!a.contract_id || a.status === 'absent') return;
      if (!a.check_in_at && !a.check_out_at) return;
      days[a.contract_id] = days[a.contract_id] || {};
      days[a.contract_id][a.work_date] = 1;
    });
    return (S.contracts || []).map(function (c) {
      var d = Object.keys(days[c.id] || {}).length;
      var wage = Number(c.agreed_wage) || 0;
      var gross = wage * d;
      var ins = Math.floor(gross * 9 / 1000);   /* 0.9% — 정수 연산으로 원 단위 절사(부동소수 오차 방지) */
      return { c: c, days: d, wage: wage, gross: gross, ins: ins, net: gross - ins };
    });
  }

  function renderPay() {
    if (!S.installed) { renderInstall(); return; }
    var body = $('#stfBody');
    if (!S.events.length) {
      body.innerHTML = '<div class="stf-card stf-empty">먼저 <b>행사·QR</b> 탭에서 대회·행사를 등록해 주세요.</div>';
      return;
    }
    var opts = S.events.map(function (e) {
      return '<option value="' + esc(e.id) + '"' + (String(e.id) === String(S.evId) ? ' selected' : '') + '>' +
        esc(e.title || '(이름 없음)') + ' · ' + esc(e.work_start_date || '') + '</option>';
    }).join('');
    body.innerHTML =
      '<div class="stf-row stf-row--between" style="margin-bottom:12px">' +
        '<div class="stf-field stf-grow" style="max-width:460px"><label for="stfPayEvSel">대회·행사</label>' +
          '<select id="stfPayEvSel">' + opts + '</select></div>' +
        '<button type="button" class="stf-btn stf-btn--sm" data-stf-act="reloadPay">⟳ 새로고침</button>' +
      '</div>' +
      '<div id="stfPayBody"><div class="stf-empty">불러오는 중…</div></div>';
    var sel = $('#stfPayEvSel');
    sel.addEventListener('change', function () { jumpToEvent(sel.value, 'pay'); });
    ensureEventData(S.evId, renderPayBody);
  }

  function renderPayBody() {
    var host = $('#stfPayBody');
    if (!host) return;
    var ev = findEvent(S.evId) || {};
    var rows = payrollRows();
    if (!rows.length) {
      host.innerHTML = '<div class="stf-card stf-empty">아직 서명한 스태프가 없습니다.<br>계약서 QR로 스태프를 먼저 받아 주세요.</div>';
      return;
    }
    var totalDays = 0, totalGross = 0, totalIns = 0, totalNet = 0;
    rows.forEach(function (r) { totalDays += r.days; totalGross += r.gross; totalIns += r.ins; totalNet += r.net; });

    var html =
      '<div class="stf-sum" style="margin-bottom:12px">' +
        '<div class="stf-sum__item"><span>인원</span><b>' + rows.length + '명</b></div>' +
        '<div class="stf-sum__item"><span>근무일 합계</span><b>' + totalDays + '일</b></div>' +
        '<div class="stf-sum__item"><span>지급 총액</span><b>' + won(totalGross) + '원</b></div>' +
        '<div class="stf-sum__item stf-sum__item--main"><span>실지급 총액</span><b>' + won(totalNet) + '원</b></div>' +
      '</div>' +
      '<div class="stf-row stf-row--between" style="margin-bottom:10px">' +
        '<p class="stf-muted stf-grow" style="margin:0">일당 × 근무일수, 고용보험 <b>0.9%</b> 공제 후 실지급액입니다. ' +
          '지급은 ' + PAY_DEADLINE + ' · 지급처 <b>' + esc(ev.host_name || '—') + '</b></p>' +
        '<button type="button" class="stf-btn stf-btn--soft" data-stf-act="excel">📊 정산 엑셀(.xlsx)</button>' +
        '<button type="button" class="stf-btn stf-btn--main" data-stf-act="sms">💬 급여명세서 문자</button>' +
        '<button type="button" class="stf-btn" data-stf-act="payLogs">🗂 발송 이력</button>' +
      '</div>' +
      '<div class="stf-tblWrap"><table class="stf-tbl"><thead><tr>' +
        '<th>성명</th><th>직군</th><th class="num">근무일</th><th class="num">일당</th><th class="num">지급액</th>' +
        '<th class="num">고용보험(0.9%)</th><th class="num">실지급액</th><th>계좌</th><th></th>' +
      '</tr></thead><tbody>';
    rows.forEach(function (r) {
      var c = r.c;
      html += '<tr>' +
        '<td class="stf-tdName">' + esc(c.worker_name) + '<br><small class="stf-muted">' + esc(phoneText(c.worker_phone)) + '</small></td>' +
        '<td>' + esc(c.role_type || '—') + '</td>' +
        '<td class="num">' + r.days + '</td>' +
        '<td class="num">' + won(r.wage) + '</td>' +
        '<td class="num">' + won(r.gross) + '</td>' +
        '<td class="num">' + won(r.ins) + '</td>' +
        '<td class="num"><b>' + won(r.net) + '</b></td>' +
        '<td><small>' + esc(c.bank_name || '—') + '<br>' + esc(c.account_number || '—') + '</small></td>' +
        '<td class="stf-tdActs"><button type="button" class="stf-btn stf-btn--sm" data-stf-act="onePay" data-cid="' + esc(c.id) + '">문자</button></td>' +
      '</tr>';
    });
    html += '</tbody><tfoot><tr><td colspan="2">합계</td><td class="num">' + totalDays + '</td><td class="num">—</td>' +
      '<td class="num">' + won(totalGross) + '</td><td class="num">' + won(totalIns) + '</td>' +
      '<td class="num">' + won(totalNet) + '</td><td colspan="2"></td></tr></tfoot></table></div>';
    host.innerHTML = html;
  }

  /* ---------------- 엑셀 ---------------- */
  function ensureXlsx() {
    if (window.XLSX) return Promise.resolve();
    return loadScript('https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js');
  }
  function downloadExcel() {
    var ev = findEvent(S.evId) || {};
    var rows = payrollRows();
    if (!rows.length) { toast('내려받을 정산 내역이 없습니다'); return; }
    ensureXlsx().then(function () {
      var host = ev.host_name || '';
      var period = (ev.work_start_date || '') + (ev.work_end_date && ev.work_end_date !== ev.work_start_date ? ' ~ ' + ev.work_end_date : '');
      var wb = XLSX.utils.book_new();

      /* ① 정산 요약(은행 이체용) */
      var a1 = [
        ['스태프 정산 요약 (은행 이체용)'],
        ['대회·행사', ev.title || ''],
        ['지급처(사업주·갑)', host + (ev.host_rep ? ' (대표 ' + ev.host_rep + ')' : '')],
        ['근무기간', period],
        ['작성일', todayKst()],
        [],
        ['연번', '성명', '휴대폰', '은행', '계좌번호', '직군', '근무일수', '일당(원)', '지급액(원)', '고용보험 0.9%(원)', '실지급액(원)', '지급처', '비고']
      ];
      var tG = 0, tI = 0, tN = 0;
      rows.forEach(function (r, i) {
        tG += r.gross; tI += r.ins; tN += r.net;
        a1.push([i + 1, r.c.worker_name, phoneText(r.c.worker_phone), r.c.bank_name || '', r.c.account_number || '',
          r.c.role_type || '', r.days, r.wage, r.gross, r.ins, r.net, host, '']);
      });
      a1.push(['', '합계', '', '', '', '', rows.reduce(function (s, r) { return s + r.days; }, 0), '',
        tG, tI, tN, '', '']);
      var ws1 = XLSX.utils.aoa_to_sheet(a1);
      ws1['!cols'] = [{ wch: 5 }, { wch: 10 }, { wch: 14 }, { wch: 10 }, { wch: 18 }, { wch: 14 },
        { wch: 8 }, { wch: 11 }, { wch: 12 }, { wch: 14 }, { wch: 13 }, { wch: 18 }, { wch: 12 }];
      XLSX.utils.book_append_sheet(wb, ws1, '정산 요약(은행 이체용)');

      /* ② 고용보험 신고용(근로내용확인신고 기초) */
      var a2 = [
        ['근로내용확인신고 기초 자료'],
        ['사업장명(지급처)', host],
        ['사업주 대표자', ev.host_rep || ''],
        ['대회·행사', ev.title || ''],
        ['근무기간', period],
        [],
        ['성명', '주민등록번호', '연락처', '근로시작일', '근로종료일', '근무일수', '일당(원)', '총지급액(원)', '직종', '고용보험(0.9%)', '비고']
      ];
      rows.forEach(function (r) {
        a2.push([r.c.worker_name, r.c.worker_id_no || '', phoneText(r.c.worker_phone),
          ev.work_start_date || '', ev.work_end_date || ev.work_start_date || '',
          r.days, r.wage, r.gross, r.c.role_type || '', r.ins, '']);
      });
      var ws2 = XLSX.utils.aoa_to_sheet(a2);
      ws2['!cols'] = [{ wch: 10 }, { wch: 16 }, { wch: 14 }, { wch: 12 }, { wch: 12 }, { wch: 8 },
        { wch: 11 }, { wch: 12 }, { wch: 14 }, { wch: 13 }, { wch: 12 }];
      XLSX.utils.book_append_sheet(wb, ws2, '고용보험 신고용');

      /* ③ 출퇴근 기록(증빙) */
      var a3 = [['출퇴근 기록'], ['대회·행사', ev.title || ''], ['지급처', host], [],
        ['성명', '휴대폰', '근무일', '출근', '퇴근', '상태', '보정자', '보정 사유']];
      var statusKo = { present: '정상', adjusted: '보정', absent: '결근' };
      (S.att || []).slice().sort(function (a, b) { return (a.work_date + a.worker_name) < (b.work_date + b.worker_name) ? -1 : 1; })
        .forEach(function (a) {
          a3.push([a.worker_name, phoneText(a.worker_phone), a.work_date,
            a.check_in_at ? isoToKstDT(a.check_in_at) : '', a.check_out_at ? isoToKstDT(a.check_out_at) : '',
            statusKo[a.status] || a.status, roleKo(a.adjusted_by), a.adjust_reason || '']);
        });
      var ws3 = XLSX.utils.aoa_to_sheet(a3);
      ws3['!cols'] = [{ wch: 10 }, { wch: 14 }, { wch: 12 }, { wch: 17 }, { wch: 17 }, { wch: 7 }, { wch: 9 }, { wch: 40 }];
      XLSX.utils.book_append_sheet(wb, ws3, '출퇴근 기록');

      var name = CFG.filePrefix + '_스태프정산_' + fileStamp() + '_' + safeName(ev.title) + '.xlsx';
      XLSX.writeFile(wb, name, { compression: true });
      toast('정산 엑셀을 내려받았습니다', name);
    }).catch(function () {
      toast('엑셀 라이브러리를 불러오지 못했습니다', '인터넷 연결을 확인한 뒤 다시 시도해 주세요.');
    });
  }

  /* ---------------- 급여명세서 문자 ---------------- */
  function payVars(r, ev) {
    var days = r.days;
    var range = ev.work_start_date
      ? (ev.work_end_date && ev.work_end_date !== ev.work_start_date ? ev.work_start_date + '~' + ev.work_end_date : ev.work_start_date)
      : todayKst();
    return {
      '성명': r.c.worker_name,
      '대회명': ev.title || '',
      '지급처': ev.host_name || '',
      '근무일수': String(days),
      '근무기간': range,
      '근무일': range,
      '일당': won(r.wage),
      '지급액': won(r.gross),
      '고용보험': won(r.ins),
      '실지급액': won(r.net),
      '계좌': (r.c.bank_name || '') + ' ' + (r.c.account_number || ''),
      '연락처': CFG.adminPhone
    };
  }
  var SMS_TPL = '[급여명세서] {지급처}\n' +
    '{성명} 님, {대회명} 근무 수고하셨습니다.\n' +
    '· 근무: {근무기간} ({근무일수}일)\n' +
    '· 일당: {일당}원\n' +
    '· 지급액: {지급액}원\n' +
    '· 고용보험(0.9%): {고용보험}원 공제\n' +
    '· 실지급액: {실지급액}원\n' +
    '지급: 근무 종료 후 7일 이내 / 지급처 {지급처}\n' +
    '문의 {연락처}';
  function fillTpl(tpl, vars) {
    var s = String(tpl || '');
    Object.keys(vars).forEach(function (k) {
      s = s.split('{' + k + '}').join(vars[k]);
    });
    return s;
  }
  function openSms() {
    var ev = findEvent(S.evId) || {};
    var rows = payrollRows();
    if (!rows.length) { toast('보낼 스태프가 없습니다'); return; }
    S._smsTpl = S._smsTpl || SMS_TPL;

    openPanel('💬 급여명세서 문자 — ' + (ev.title || ''),
      '<p class="stf-note">한 명씩 <b>휴대폰 문자앱</b>으로 보내면 그 사람의 <b>발송 일시·번호·전문</b>이 자동으로 증빙에 남습니다. ' +
      '사업자등록 후 유료 API(알리고/솔라피)를 연결하면 <b>[일괄 발송 준비]</b>에 쌓인 개인별 문구를 그대로 순차 발송합니다.</p>' +
      '<div class="stf-field" style="margin-top:12px"><label for="stfSmsTpl">문구 템플릿 (개인별 자동 치환)</label>' +
        '<textarea id="stfSmsTpl" style="min-height:150px">' + esc(S._smsTpl) + '</textarea></div>' +
      '<div class="stf-row" style="margin-top:8px">' +
        '<span class="stf-chip" id="stfSmsBytes">—</span>' +
        '<span class="stf-muted">치환: {성명} {대회명} {지급처} {근무기간} {근무일수} {일당} {지급액} {고용보험} {실지급액} {연락처}</span>' +
      '</div>' +
      '<h3 class="stf-h3" style="margin:16px 0 8px">받는 사람 ' + rows.length + '명</h3>' +
      '<div class="stf-smslist" id="stfSmsList">' + rows.map(function (r, i) {
        var v = payVars(r, ev);
        return '<div class="stf-smsone" data-i="' + i + '">' +
          '<div class="stf-smsone__who"><b>' + esc(r.c.worker_name) + '</b>' +
            '<span>' + esc(phoneText(r.c.worker_phone)) + ' · ' + r.days + '일 · 실지급 ' + won(r.net) + '원</span></div>' +
          '<button type="button" class="stf-btn stf-btn--sm" data-stf-act="smsPrev" data-cid="' + esc(r.c.id) + '">문구 보기</button>' +
          '<button type="button" class="stf-btn stf-btn--sm stf-btn--soft" data-stf-act="smsCopyOne" data-cid="' + esc(r.c.id) + '">문구 복사</button>' +
          '<button type="button" class="stf-btn stf-btn--sm stf-btn--main" data-stf-act="smsSendOne" data-cid="' + esc(r.c.id) + '">문자앱</button>' +
        '</div>';
      }).join('') + '</div>' +
      '<div class="stf-field" style="margin-top:14px"><label>미리보기</label>' +
        '<div class="stf-prev" id="stfSmsPrev">문구 보기를 누르면 여기에 그 사람의 실제 문자가 보입니다.</div></div>',
      true);

    var ta = $('#stfSmsTpl');
    var bytesEl = $('#stfSmsBytes');
    function refreshBytes() {
      var first = rows[0];
      var txt = fillTpl(ta.value, payVars(first, ev));
      var b = bytes(txt);
      bytesEl.textContent = b + '바이트 · ' + (b > 90 ? 'LMS(장문)' : 'SMS(단문)') + ' · 1번 ' + first.c.worker_name + ' 기준';
      S._smsTpl = ta.value;
    }
    ta.addEventListener('input', refreshBytes);
    refreshBytes();

    var ft = $('#stfPanelFt');
    ft.hidden = false;
    ft.innerHTML =
      '<button type="button" class="stf-btn" data-stf-act="smsCopyAll">📋 전체 번호 복사</button>' +
      '<button type="button" class="stf-btn" data-stf-act="smsPrepare">🗂 일괄 발송 준비(API 대기)</button>';
  }
  function smsPreview(cid) {
    var ev = findEvent(S.evId) || {};
    var rows = payrollRows();
    var r = null;
    rows.forEach(function (x) { if (String(x.c.id) === String(cid)) r = x; });
    if (!r) return;
    var msg = fillTpl(($('#stfSmsTpl') || {}).value || SMS_TPL, payVars(r, ev));
    var prev = $('#stfSmsPrev');
    if (prev) prev.textContent = msg;
    return msg;
  }
  function smsCopyOne(cid) {
    var msg = smsPreview(cid);
    if (!msg) return;
    copyText(msg, function (ok) {
      toast(ok ? '문구를 복사했습니다' : '복사가 막혔습니다', ok ? '문자앱에 붙여넣어 보내 주세요.' : '미리보기 문구를 길게 눌러 직접 복사해 주세요.');
    });
  }
  function smsSendOne(cid) {
    var ev = findEvent(S.evId) || {};
    var rows = payrollRows();
    var r = null;
    rows.forEach(function (x) { if (String(x.c.id) === String(cid)) r = x; });
    if (!r) return;
    var msg = fillTpl(($('#stfSmsTpl') || {}).value || SMS_TPL, payVars(r, ev));
    smsPreview(cid);
    var phone = digits(r.c.worker_phone);
    var url = 'sms:' + phone + '?body=' + encodeURIComponent(msg);
    /* 증빙 — 실제로 문자앱을 연 시점과 전문을 그대로 남깁니다 */
    api('staff_log_pay_sms', {
      p_site: CFG.site, p_event_id: S.evId, p_send_method: 'device_sms',
      p_entries: [{ contract_id: r.c.id, name: r.c.worker_name, phone: phone, message: msg }]
    }).then(function (res) {
      if (!res.ok) toast('발송 이력을 남기지 못했습니다', errText(res));
      else toast('문자앱을 엽니다 — 이력 저장 완료', r.c.worker_name + ' · ' + phoneText(phone));
      try { window.location.href = url; } catch (e) {}
    });
  }
  function smsCopyAll() {
    var ev = findEvent(S.evId) || {};
    var rows = payrollRows();
    var nums = rows.map(function (r) { return digits(r.c.worker_phone); }).join(', ');
    copyText(nums, function (ok) {
      toast(ok ? '번호 ' + rows.length + '명을 복사했습니다' : '복사가 막혔습니다', ok ? '대량문자 사이트의 받는 사람 칸에 붙여넣으세요.' : '목록의 번호를 직접 복사해 주세요.');
    });
  }
  function smsPrepare() {
    var ev = findEvent(S.evId) || {};
    var rows = payrollRows();
    var tpl = ($('#stfSmsTpl') || {}).value || SMS_TPL;
    var payload = rows.map(function (r) {
      var v = payVars(r, ev);
      return {
        contract_id: r.c.id, name: r.c.worker_name, phone: digits(r.c.worker_phone),
        message: fillTpl(tpl, v), days: r.days, wage: r.wage, gross: r.gross, ins: r.ins, net: r.net,
        event_id: S.evId, site: CFG.site
      };
    });
    api('staff_payroll_sms_log', {
      p_site: CFG.site, p_event_id: S.evId,
      p_template_key: 'staff_payroll', p_message: tpl, p_payload: payload,
      p_mode: 'api_pending', p_status: 'pending_key'
    }).then(function (r) {
      if (!r.ok) { toast('일괄 발송 준비를 저장하지 못했습니다', errText(r)); return; }
      toast('일괄 발송 준비 완료 (#' + r.id + ')', rows.length + '명 · 사업자등록 후 API 키를 연결하면 그대로 발송됩니다.');
    });
  }
  function openPayLogs() {
    var ev = findEvent(S.evId) || {};
    openPanel('🗂 급여명세서 발송 이력 — ' + (ev.title || ''), '<div class="stf-empty">불러오는 중…</div>', true);
    api('staff_payroll_sms_list', { p_site: CFG.site, p_event_id: S.evId, p_limit: 20 }).then(function (r) {
      var host = $('#stfPanelBody');
      if (!r.ok) { host.innerHTML = '<div class="stf-empty">' + esc(errText(r)) + '</div>'; return; }
      var logs = r.logs || [];
      if (!logs.length) { host.innerHTML = '<div class="stf-empty">아직 이 행사의 급여명세서 문자 이력이 없습니다.</div>'; return; }
      var modeKo = { manual_copy: '번호 복사', device_sms: '문자앱', api_pending: 'API 대기', api_sent: 'API 발송' };
      host.innerHTML = logs.map(function (l) {
        return '<article class="stf-log">' +
          '<div class="stf-log__hd"><b>' + esc(l.group_label || '급여명세서') + '</b>' +
            '<span class="stf-chip">' + esc(modeKo[l.mode] || l.mode) + '</span>' +
            '<span class="stf-chip">' + (l.recipient_count || 0) + '명</span>' +
            '<time>' + esc(isoToKstDT(l.created_at)) + '</time></div>' +
          '<div class="stf-prev">' + esc(l.message || '') + '</div>' +
          '<details style="margin-top:8px"><summary class="stf-muted" style="cursor:pointer">수신자별 문구 보기 (' + (l.sms_payload || []).length + '명)</summary>' +
            ((l.sms_payload || []).map(function (p) {
              return '<div class="stf-prev" style="margin-top:6px"><b>' + esc(p.name || '') + '</b> ' + esc(phoneText(p.phone)) + '\n' + esc(p.message || '') + '</div>';
            }).join('') || '<p class="stf-muted">개인별 문구가 저장되지 않은 이력입니다.</p>') +
          '</details>' +
        '</article>';
      }).join('');
    });
  }

  /* ---------------- 증빙 보관함 ---------------- */
  function renderProof() {
    if (!S.installed) { renderInstall(); return; }
    var body = $('#stfBody');
    var evOpts = '<option value="">전체 대회</option>' + (S.events || []).map(function (e) {
      return '<option value="' + esc(e.title) + '">' + esc(e.title) + '</option>';
    }).join('');
    body.innerHTML =
      '<div class="stf-card">' +
        '<div class="stf-row stf-row--between" style="margin-bottom:10px">' +
          '<div><h2 class="stf-h2">🔍 증빙 보관함</h2>' +
          '<p class="stf-muted" style="margin:4px 0 0">노동청·감사 대비 — 한 사람의 <b>근로계약서(서명 시각)</b> · <b>일별 출퇴근</b> · <b>급여명세서 발송 이력</b>을 한 화면에 모아 인쇄합니다.</p></div>' +
        '</div>' +
        '<div class="stf-grid stf-grid--3">' +
          '<div class="stf-field"><label for="stfPfName">성명</label><input type="search" id="stfPfName" placeholder="예: 김성수" /></div>' +
          '<div class="stf-field"><label for="stfPfPhone">휴대폰 번호</label><input type="tel" id="stfPfPhone" placeholder="010-1234" /></div>' +
          '<div class="stf-field"><label for="stfPfEvent">대회명</label><select id="stfPfEvent">' + evOpts + '</select></div>' +
          '<div class="stf-field"><label for="stfPfFrom">시작일</label><input type="date" id="stfPfFrom" /></div>' +
          '<div class="stf-field"><label for="stfPfTo">종료일</label><input type="date" id="stfPfTo" /></div>' +
          '<div class="stf-field" style="justify-content:flex-end"><button type="button" class="stf-btn stf-btn--main" data-stf-act="proofSearch">검색</button></div>' +
        '</div>' +
      '</div>' +
      '<div id="stfProofRes" style="margin-top:12px"></div>';
    searchProof();
  }
  function searchProof(silent) {
    var host = $('#stfProofRes');
    if (!host) return;
    if (!silent) host.innerHTML = '<div class="stf-empty">증빙을 불러오는 중…</div>';
    api('staff_evidence_search', {
      p_site: CFG.site,
      p_name: (($('#stfPfName') || {}).value || '').trim(),
      p_phone: (($('#stfPfPhone') || {}).value || '').trim(),
      p_event: (($('#stfPfEvent') || {}).value || '').trim(),
      p_from: (($('#stfPfFrom') || {}).value || null),
      p_to: (($('#stfPfTo') || {}).value || null),
      p_limit: 40
    }).then(function (r) {
      if (!r.ok) { host.innerHTML = '<div class="stf-card stf-empty">' + esc(errText(r)) + '</div>'; return; }
      S.proof = r.workers || [];
      if (!S.proof.length) {
        host.innerHTML = '<div class="stf-card stf-empty">조건에 맞는 증빙이 없습니다.<br>성명·휴대폰·대회명을 비우면 최근 30일 기록을 보여 줍니다.</div>';
        return;
      }
      host.innerHTML = '<div class="stf-row stf-row--between" style="margin-bottom:10px">' +
        '<span class="stf-muted">' + S.proof.length + '명 · 계약서·출퇴근·문자 발송 이력</span>' +
        '<button type="button" class="stf-btn stf-btn--sm" data-stf-act="proofPrintAll">🖨 전체 인쇄</button>' +
      '</div>' + S.proof.map(proofCard).join('');
    });
  }
  function proofCard(w, i) {
    var c = w.contract || {}, ev = w.event || {};
    var att = w.attendance || [], sms = w.pay_sms || [];
    var statusKo = { present: '정상', adjusted: '보정', absent: '결근' };
    var days = att.filter(function (a) { return a.status !== 'absent' && (a.check_in_at || a.check_out_at); }).length;
    return '<article class="stf-proofCard" data-proof="' + i + '">' +
      '<div class="stf-proofCard__hd">' +
        '<div class="stf-grow"><b>' + esc(c.worker_name || '(이름 없음)') + '</b> ' +
          '<span>' + esc(phoneText(c.worker_phone)) + ' · ' + esc(c.role_type || '직군 미기재') + '</span>' +
          '<div class="stf-muted">' + esc(ev.title || '') + ' · 지급처 ' + esc(ev.host_name || '—') + ' · 근무 ' + days + '일' +
            (ev.status === 'deleted' ? ' <span class="stf-chip stf-chip--mute">보관(행사 삭제)</span>' : '') + '</div></div>' +
        '<button type="button" class="stf-btn stf-btn--sm" data-stf-act="proofPrint" data-i="' + i + '">🖨 인쇄</button>' +
      '</div>' +
      '<div class="stf-proofSec"><h4>① 서명된 근로계약서</h4>' +
        '<div class="stf-muted">계약번호 <b>' + esc(c.contract_no || '—') + '</b> · 서명 <b>' + esc(isoToKstDT(c.signed_at)) + '</b> · ' +
        '일당 ' + wonW(c.agreed_wage) + ' · ' + esc(c.work_hours || '') + '</div>' +
        '<div class="stf-row" style="margin-top:6px"><button type="button" class="stf-btn stf-btn--sm" data-stf-act="viewContract" data-cid="' + esc(c.id) + '">서명 보기</button>' +
        '<span class="stf-chip ' + (c.has_signature ? 'stf-chip--ok' : 'stf-chip--warn') + '">' + (c.has_signature ? '서명 있음' : '서명 없음') + '</span></div>' +
      '</div>' +
      '<div class="stf-proofSec"><h4>② 일별 출퇴근 (' + att.length + '건)</h4>' +
        (att.length ? '<div class="stf-tblWrap"><table class="stf-tbl"><thead><tr><th>근무일</th><th>출근</th><th>퇴근</th><th>상태</th><th>보정 사유</th></tr></thead><tbody>' +
          att.map(function (a) {
            return '<tr><td>' + esc(a.work_date) + '</td><td>' + (a.check_in_at ? esc(isoToKstTime(a.check_in_at)) : '—') +
              '</td><td>' + (a.check_out_at ? esc(isoToKstTime(a.check_out_at)) : '—') + '</td>' +
              '<td>' + esc(statusKo[a.status] || a.status) + '</td>' +
              '<td><small>' + esc((a.adjusted_by ? (a.adjusted_by === 'master' ? '마스터 · ' : a.adjusted_by === 'staff' ? '사무국장 · ' : a.adjusted_by + ' · ') : '') + (a.adjust_reason || '')) + '</small></td></tr>';
          }).join('') + '</tbody></table></div>' : '<div class="stf-proofEmpty">출퇴근 기록이 없습니다.</div>') +
      '</div>' +
      '<div class="stf-proofSec"><h4>③ 급여명세서 문자 발송 이력 (' + sms.length + '건)</h4>' +
        (sms.length ? sms.map(function (l) {
          var mKo = { device_sms: '문자앱', manual_copy: '번호 복사', api_sent: 'API 발송', api_pending: 'API 대기' };
          return '<div class="stf-log"><div class="stf-log__hd"><b>' + esc(isoToKstDT(l.sent_at)) + '</b>' +
            '<span class="stf-chip">' + esc(mKo[l.send_method] || l.send_method) + '</span>' +
            '<span class="stf-chip">' + esc(phoneText(l.worker_phone)) + '</span>' +
            '<span class="stf-chip">' + esc(roleKo(l.actor_role)) + '</span></div>' +
            '<div class="stf-prev">' + esc(l.message_body || '') + '</div></div>';
        }).join('') : '<div class="stf-proofEmpty">발송 이력이 없습니다.</div>') +
      '</div>' +
    '</article>';
  }
  function openContractView(cid) {
    openPanel('🖋 근로계약서 — 서명 확인', '<div class="stf-empty">불러오는 중…</div>', true);
    api('staff_contract_get', { p_site: CFG.site, p_contract_id: cid }).then(function (r) {
      var host = $('#stfPanelBody');
      if (!r.ok) { host.innerHTML = '<div class="stf-empty">' + esc(errText(r)) + '</div>'; return; }
      var c = r.contract || {}, ev = r.event || {};
      host.innerHTML = contractCopyHtml(c, ev, true);
      var ft = $('#stfPanelFt');
      ft.hidden = false;
      ft.innerHTML = '<button type="button" class="stf-btn" data-stf-act="closePanel">닫기</button>' +
        '<button type="button" class="stf-btn stf-btn--main" data-stf-act="printContract" data-cid="' + esc(cid) + '">🖨 인쇄</button>';
    });
  }
  function contractCopyHtml(c, ev, withSig) {
    var wage = Number(c.agreed_wage) || 0;
    return '<div class="stf-copy">' +
      '<div class="stf-copy__hd"><h2>1일 일용근로자 표준 근로계약서</h2>' +
        '<p>' + esc(ev.host_name || '') + (ev.host_rep ? ' (대표 ' + ev.host_rep + ')' : '') + ' · 계약번호 ' + esc(c.contract_no || '—') + '</p></div>' +
      '<table>' +
        '<tr><th>근로자</th><td>' + esc(c.worker_name || '') + ' (' + esc(phoneText(c.worker_phone)) + ')</td>' +
          '<th>주민등록번호</th><td>' + esc(maskId(c.worker_id_no)) + '</td></tr>' +
        '<tr><th>사업주(갑)</th><td colspan="3">' + esc(ev.host_name || '') + (ev.host_rep ? ' · 대표자 ' + esc(ev.host_rep) : '') + '</td></tr>' +
        '<tr><th>근로계약기간</th><td>' + esc(ev.work_start_date || '') + (ev.work_end_date && ev.work_end_date !== ev.work_start_date ? ' ~ ' + esc(ev.work_end_date) : ' (1일)') + '</td>' +
          '<th>직군</th><td>' + esc(c.role_type || '') + '</td></tr>' +
        '<tr><th>근로시간</th><td colspan="3">' + esc(c.work_hours || '') + '</td></tr>' +
        '<tr><th>임금</th><td colspan="3">일당 <b>' + wonW(wage) + '</b> · 퇴직(근무 종료) 후 7일 이내 계좌이체</td></tr>' +
        '<tr><th>계좌</th><td colspan="3">' + esc(c.bank_name || '—') + ' ' + esc(c.account_number || '—') + '</td></tr>' +
        (withSig ? '<tr><th>서명</th><td colspan="3">' + (c.signature_data ? '<span class="stf-sigPrev"><img src="' + esc(c.signature_data) + '" alt="손가락 서명" /></span>' : '서명 없음') +
          '<div class="stf-muted" style="margin-top:6px">서명 시각 ' + esc(isoToKstDT(c.signed_at)) + ' · 급여명세서 문자 교부 ' + (c.agree_payroll_sms ? '동의' : '미동의') + '</div></td></tr>' : '') +
      '</table></div>';
  }

  /* ---------------- 인쇄 ---------------- */
  function printHtml(bodyHtml) {
    var css = 'html,body{background:#fff;color:#111;}body{font-family:Pretendard,"Malgun Gothic",sans-serif;padding:6mm;max-width:176mm;margin:0 auto;}' +
      'h1{font-size:20px;margin:0 0 4px;}h2{font-size:16px;margin:0 0 6px;} .sub{margin:0 0 18px;color:#555;font-size:12px;}' +
      '.qr2{display:flex;gap:26px;justify-content:center;} .qr1{text-align:center;} .qr1 svg{width:250px;height:250px;}' +
      /* QR 한 장당 한 페이지 — 현장에 바로 세워 둘 수 있는 큰 인쇄물 */
      '.qrpage{page-break-after:always;break-after:page;page-break-inside:avoid;display:flex;flex-direction:column;min-height:247mm;text-align:center;}' +
      '.qrpage:last-child{page-break-after:auto;break-after:auto;}' +
      '.qrpage .hd{font-size:12.5px;color:#555;border-bottom:1.5px solid #333;padding-bottom:5px;text-align:left;}' +
      '.qrpage .body{margin:auto 0;}' +
      '.qrpage h2{font-size:32px;font-weight:800;line-height:1.25;margin:0 0 4mm;letter-spacing:-0.02em;color:#111;}' +
      '.qrpage .qrimg{display:flex;justify-content:center;margin:4mm 0;}' +
      '.qrpage .qrimg svg{width:150mm;height:150mm;}' +
      '.qrpage .cap{font-size:28px;font-weight:800;line-height:1.25;margin-top:5mm;color:#111;letter-spacing:-0.02em;}' +
      '.qrpage .cond2{font-size:15px;font-weight:700;color:#222;margin:2mm 0 0;}' +
      '.qr1 p{font-size:12px;color:#444;line-height:1.6;margin:8px 0 0;} .foot{margin-top:22px;text-align:center;font-size:11px;color:#777;}' +
      'table{width:100%;border-collapse:collapse;font-size:12.5px;margin:6px 0 12px;}th,td{border:1px solid #999;padding:6px 7px;text-align:left;vertical-align:top;}' +
      'th{background:#f3f3f3;width:96px;font-weight:700;} h3{font-size:14px;margin:18px 0 6px;border-bottom:2px solid #333;padding-bottom:4px;}' +
      '.doc{margin-top:26px;page-break-inside:avoid;} .sig img{max-width:200px;} .muted{color:#666;font-size:11.5px;} .sms{border:1px solid #ccc;border-radius:6px;padding:8px;white-space:pre-wrap;font-size:11.5px;margin:6px 0;}' +
      '@page{margin:14mm;}';
    var font = '<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin /><link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" />';
    var doc = '<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>스태프 증빙 인쇄</title>' + font +
      '<style>' + css + '</style></head><body>' + bodyHtml + '</body></html>';
    var fr = document.createElement('iframe');
    fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0';
    document.body.appendChild(fr);
    fr.srcdoc = doc;
    fr.onload = function () {
      setTimeout(function () {
        try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) {}
        setTimeout(function () { try { fr.remove(); } catch (e) {} }, 60000);
      }, 400);
    };
  }
  function proofBody(w) {
    var c = w.contract || {}, ev = w.event || {};
    var att = w.attendance || [], sms = w.pay_sms || [];
    var statusKo = { present: '정상', adjusted: '보정', absent: '결근' };
    var wage = Number(c.agreed_wage) || 0;
    var days = att.filter(function (a) { return a.status !== 'absent' && (a.check_in_at || a.check_out_at); }).length;
    var gross = wage * days, ins = Math.floor(gross * 9 / 1000), net = gross - ins;
    return '<div class="doc">' +
      '<h1>스태프 근로 증빙 — ' + esc(c.worker_name || '') + '</h1>' +
      '<p class="sub">' + esc(ev.title || '') + ' · 지급처 ' + esc(ev.host_name || '') + ' · 출력일 ' + todayKst() + '</p>' +
      '<h3>① 1일 일용근로자 표준 근로계약서</h3>' +
      '<table>' +
        '<tr><th>성명</th><td>' + esc(c.worker_name || '') + '</td><th>휴대폰</th><td>' + esc(phoneText(c.worker_phone)) + '</td></tr>' +
        '<tr><th>주민등록번호</th><td>' + esc(maskId(c.worker_id_no)) + '</td><th>계약번호</th><td>' + esc(c.contract_no || '') + '</td></tr>' +
        '<tr><th>사업주(갑)</th><td colspan="3">' + esc(ev.host_name || '') + (ev.host_rep ? ' · 대표자 ' + ev.host_rep : '') + '</td></tr>' +
        '<tr><th>근로기간</th><td>' + esc(ev.work_start_date || '') + (ev.work_end_date && ev.work_end_date !== ev.work_start_date ? ' ~ ' + esc(ev.work_end_date) : ' (1일)') + '</td>' +
          '<th>직군</th><td>' + esc(c.role_type || '') + '</td></tr>' +
        '<tr><th>근로시간</th><td colspan="3">' + esc(c.work_hours || '') + '</td></tr>' +
        '<tr><th>임금</th><td colspan="3">일당 ' + wonW(wage) + ' · 근무 종료 후 7일 이내 계좌이체 · 고용보험 0.9% 공제</td></tr>' +
        '<tr><th>계좌</th><td colspan="3">' + esc(c.bank_name || '') + ' ' + esc(c.account_number || '') + '</td></tr>' +
        '<tr><th>급여명세서</th><td colspan="3">문자 교부 ' + (c.agree_payroll_sms ? '동의' : '미동의') + ' · 서명 시각 ' + esc(isoToKstDT(c.signed_at)) + '</td></tr>' +
      '</table>' +
      '<p class="muted">근로자 서명(전자) — 손가락 서명 원본은 관리자 화면 [서명 보기]에서 확인할 수 있습니다.</p>' +
      '<h3>② 일별 출퇴근 및 정산</h3>' +
      '<table><thead><tr><th>근무일</th><th>출근</th><th>퇴근</th><th>상태</th><th>보정 사유</th></tr></thead><tbody>' +
        (att.length ? att.map(function (a) {
          return '<tr><td>' + esc(a.work_date) + '</td><td>' + (a.check_in_at ? esc(isoToKstTime(a.check_in_at)) : '—') +
            '</td><td>' + (a.check_out_at ? esc(isoToKstTime(a.check_out_at)) : '—') + '</td><td>' + esc(statusKo[a.status] || a.status) +
            '</td><td>' + esc((a.adjusted_by ? (a.adjusted_by === 'master' ? '마스터 · ' : a.adjusted_by === 'staff' ? '사무국장 · ' : a.adjusted_by + ' · ') : '') + (a.adjust_reason || '')) + '</td></tr>';
        }).join('') : '<tr><td colspan="5">기록 없음</td></tr>') +
      '</tbody></table>' +
      '<p class="muted">근무 ' + days + '일 × 일당 ' + wonW(wage) + ' = 지급액 ' + wonW(gross) + ' · 고용보험(0.9%) ' + wonW(ins) + ' · <b>실지급액 ' + wonW(net) + '</b></p>' +
      '<h3>③ 급여명세서 문자 발송 이력</h3>' +
      (sms.length ? sms.map(function (l) {
        var mKo = { device_sms: '문자앱', manual_copy: '번호 복사', api_sent: 'API 발송', api_pending: 'API 대기' };
        return '<p class="muted">' + esc(isoToKstDT(l.sent_at)) + ' · ' + esc(mKo[l.send_method] || l.send_method) + ' · ' + esc(phoneText(l.worker_phone)) + ' · ' + esc(roleKo(l.actor_role)) + '</p>' +
          '<div class="sms">' + esc(l.message_body || '') + '</div>';
      }).join('') : '<p class="muted">발송 이력 없음</p>') +
    '</div>';
  }
  function printProof(i) {
    var w = (S.proof || [])[i];
    if (!w) return;
    printHtml(proofBody(w));
  }
  function printProofAll() {
    if (!(S.proof || []).length) return;
    printHtml((S.proof || []).map(proofBody).join(''));
  }
  function printContract(cid) {
    api('staff_contract_get', { p_site: CFG.site, p_contract_id: cid }).then(function (r) {
      if (!r.ok) { toast('계약서를 불러오지 못했습니다', errText(r)); return; }
      var c = r.contract || {}, ev = r.event || {};
      printHtml('<div class="doc"><h1>1일 일용근로자 표준 근로계약서</h1>' +
        '<p class="sub">' + esc(ev.host_name || '') + (ev.host_rep ? ' (대표 ' + ev.host_rep + ')' : '') + ' · 계약번호 ' + esc(c.contract_no || '') + '</p>' +
        '<table>' +
          '<tr><th>근로자</th><td>' + esc(c.worker_name) + '</td><th>휴대폰</th><td>' + esc(phoneText(c.worker_phone)) + '</td></tr>' +
          '<tr><th>주민등록번호</th><td>' + esc(maskId(c.worker_id_no)) + '</td><th>직군</th><td>' + esc(c.role_type || '') + '</td></tr>' +
          '<tr><th>근로기간</th><td colspan="3">' + esc(ev.work_start_date || '') + (ev.work_end_date && ev.work_end_date !== ev.work_start_date ? ' ~ ' + esc(ev.work_end_date) : ' (1일)') + '</td></tr>' +
          '<tr><th>근로시간</th><td colspan="3">' + esc(c.work_hours || '') + '</td></tr>' +
          '<tr><th>임금</th><td colspan="3">일당 ' + wonW(c.agreed_wage) + ' · 근무 종료 후 7일 이내 계좌이체</td></tr>' +
          '<tr><th>계좌</th><td colspan="3">' + esc(c.bank_name || '') + ' ' + esc(c.account_number || '') + '</td></tr>' +
        '</table>' +
        '<p class="sig"><b>근로자 서명</b><br>' + (c.signature_data ? '<img src="' + esc(c.signature_data) + '" alt="서명" />' : '서명 없음') +
        '<br><span class="muted">서명 시각 ' + esc(isoToKstDT(c.signed_at)) + '</span></p></div>');
    });
  }

  /* ---------------- 클립보드 ---------------- */
  function copyText(text, done) {
    var finish = function (ok) { if (done) done(!!ok); };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { finish(true); }).catch(function () { fallback(); });
        return;
      }
    } catch (e) {}
    fallback();
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.left = '-9999px';
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        finish(ok);
      } catch (e) { finish(false); }
    }
  }

  /* ---------------- 이벤트 위임 ---------------- */
  function onAct(act, el) {
    var id = el.getAttribute('data-id') || '';
    var cid = el.getAttribute('data-cid') || '';
    var i = Number(el.getAttribute('data-i'));
    if (act === 'installRetry') { loadEvents(); return; }
    if (act === 'copySqlPath') { copyText(CFG.sqlPath, function (ok) { toast(ok ? '경로를 복사했습니다' : '복사 실패', CFG.sqlPath); }); return; }
    if (act === 'newEvent') { openEventForm(null); return; }
    if (act === 'editEvent') { openEventForm(findEvent(id)); return; }
    if (act === 'saveEvent') { saveEvent(id || null); return; }
    if (act === 'closePanel') { closePanel(); return; }
    if (act === 'delEvent') { confirmDelete(id); return; }
    if (act === 'qr') { openQr(id); return; }
    if (act === 'qrCopy') { copyText(el.getAttribute('data-url') || '', function (ok) { toast(ok ? '링크를 복사했습니다' : '복사가 막혔습니다', '문자·단톡에 붙여넣어 보내 주세요.'); }); return; }
    if (act === 'qrOpen') { try { window.open(el.getAttribute('data-url'), '_blank', 'noopener'); } catch (e) {} return; }
    if (act === 'qrPng') {
      var evp = findEvent(S.qrAdminId) || {};
      var ok = 0, k = 0;
      (function next() {
        if (k >= QR_ITEMS.length) {
          toast(ok + '장의 QR 이미지를 저장했습니다', ok === QR_ITEMS.length ? '제목이 함께 들어간 안내 이미지입니다.' : '일부 저장에 문제가 있었습니다.');
          return;
        }
        var it = QR_ITEMS[k++];
        qrCanvasPng('#' + it.host, CFG.filePrefix + '_QR_' + safeName(it.title) + '_' + fileStamp() + '.png',
          it.title, qrItemCond(it, evp), qrItemUrl(it, S.qrAdminId))
          .then(function () { ok++; })
          .catch(function () {})
          .then(function () { setTimeout(next, 320); });
      })();
      return;
    }
    if (act === 'qrPngOne') {
      var it1 = qrItemByKey(el.getAttribute('data-key') || '');
      if (!it1) return;
      var ev1 = findEvent(S.qrAdminId) || {};
      qrCanvasPng('#' + it1.host, CFG.filePrefix + '_QR_' + safeName(it1.title) + '_' + fileStamp() + '.png',
        it1.title, qrItemCond(it1, ev1), qrItemUrl(it1, S.qrAdminId))
        .then(function () { toast('QR 이미지를 저장했습니다', it1.title + ' · 제목 포함'); })
        .catch(function () { toast('QR 저장에 문제가 있었습니다', '인쇄로도 만들 수 있습니다.'); });
      return;
    }
    if (act === 'qrPrintOne') { printQrOne(S.qrAdminId, el.getAttribute('data-key') || ''); return; }
    if (act === 'qrCustom') { makeCustomQr(); return; }
    if (act === 'cqPng') { saveCustomQrPng(); return; }
    if (act === 'cqPrint') { printCustomQr(); return; }
    if (act === 'qrPrint') { printQr(id); return; }
    if (act === 'attend') { jumpToEvent(id, 'attend'); return; }
    if (act === 'pay') { jumpToEvent(id, 'pay'); return; }
    if (act === 'reloadAtt') { reloadAtt(); return; }
    if (act === 'reloadPay') { reloadAtt(); return; }
    if (act === 'adjust') { openAdjust(cid, el.getAttribute('data-date')); return; }
    if (act === 'recognize') { recognize(cid, el.getAttribute('data-date')); return; }
    if (act === 'saveAdjust') { saveAdjust(cid, el.getAttribute('data-date')); return; }
    if (act === 'excel') { downloadExcel(); return; }
    if (act === 'sms') { openSms(); return; }
    if (act === 'payLogs') { openPayLogs(); return; }
    if (act === 'smsPrev') { smsPreview(cid); return; }
    if (act === 'smsCopyOne') { smsCopyOne(cid); return; }
    if (act === 'smsSendOne') { smsSendOne(cid); return; }
    if (act === 'smsCopyAll') { smsCopyAll(); return; }
    if (act === 'smsPrepare') { smsPrepare(); return; }
    if (act === 'onePay') { openSms(); setTimeout(function () { smsPreview(cid); }, 50); return; }
    if (act === 'proofSearch') { searchProof(); return; }
    if (act === 'proofPrint') { printProof(i); return; }
    if (act === 'proofPrintAll') { printProofAll(); return; }
    if (act === 'viewContract') { openContractView(cid); return; }
    if (act === 'printContract') { printContract(cid); return; }
  }

  /* ======================================================================
     QR 전용 화면 (?staff_contract=<id> / ?staff_checkin=<id>)
     ====================================================================== */
  function qrInit() {
    var q = new URLSearchParams(location.search);
    var cid = q.get('staff_contract');
    var kid = q.get('staff_checkin');
    if (!cid && !kid) return false;
    S.qrMode = cid ? 'contract' : 'checkin';
    S.qrEventId = cid || kid;
    S.qrLock = cid ? readLockParams(q) : null;
    document.documentElement.classList.add('stf-qr-mode');
    /* 스태프 개인정보가 있는 화면 — 검색엔진에 남지 않게 합니다 */
    try {
      var meta = document.createElement('meta');
      meta.name = 'robots'; meta.content = 'noindex,nofollow';
      document.head.appendChild(meta);
      document.title = (S.qrMode === 'contract' ? '1일 전자근로계약서' : '출근·퇴근 체크') + ' · ' + CFG.brand;
    } catch (e) {}

    var root = document.createElement('div');
    root.id = 'stfQr';
    root.className = 'stf-qr';
    root.style.setProperty('--stf-accent', CFG.accent);
    root.style.setProperty('--stf-accent-d', CFG.accentDeep);
    root.style.setProperty('--stf-accent-soft', CFG.accent === '#1B3A63' ? '#E9EFF7' : '#E7F4EE');
    root.style.setProperty('--stf-accent-line', CFG.accent === '#1B3A63' ? '#C8D6E8' : '#C9E5D8');
    root.innerHTML = '<div class="stf-qr__top"><b>' + esc(CFG.brand) + ' · STAFF</b>' +
      '<h1>' + (S.qrMode === 'contract' ? '전자근로계약서' : '출근 · 퇴근 체크') + '</h1>' +
      '<p>불러오는 중…</p></div><div class="stf-qr__wrap" id="stfQrWrap"></div>' +
      '<p class="stf-qr__foot">' + esc(CFG.siteLabel) + ' ' + esc(CFG.brand) + ' · 스태프 운영본부</p>';
    document.body.appendChild(root);

    call('staff_event_public', { p_site: CFG.site, p_event_id: S.qrEventId }).then(function (r) {
      if (!r.ok) {
        var t0 = root.querySelector('.stf-qr__top p');
        if (t0) t0.textContent = '대회·행사 정보를 찾을 수 없습니다';
        $('#stfQrWrap').innerHTML = '<div class="stf-qr__card"><h2>안내</h2>' +
          '<p class="stf-qr__lead">' + esc(r.message || '이 QR 은 만료되었거나 주소가 잘못되었습니다. 본부석에 알려 주세요.') + '</p></div>';
        return;
      }
      S.qrEvent = r.event || {};
      var top = root.querySelector('.stf-qr__top');
      top.innerHTML = '<b>' + esc(CFG.brand) + ' · STAFF</b>' +
        '<h1>' + (S.qrMode === 'contract' ? '1일 전자근로계약서' : '출근 · 퇴근 체크') + '</h1>' +
        '<p>' + esc(S.qrEvent.title || '') + ' · ' + esc(S.qrEvent.host_name || '') +
        (S.qrEvent.work_start_date ? ' · ' + esc(S.qrEvent.work_start_date) : '') + '</p>';
      if (S.qrMode === 'contract') renderContractForm();
      else renderCheckin();
    });
    return true;
  }

  /* ---- 계약서 화면 ---- */
  function presetOptions(sel) {
    return PRESETS.map(function (p) {
      return '<option value="' + p.key + '"' + (p.key === sel ? ' selected' : '') + '>' + esc(p.label) + (p.wage ? ' (' + won(p.wage) + '원)' : '') + '</option>';
    }).join('');
  }
  function renderContractForm() {
    var ev = S.qrEvent || {};
    var lock = S.qrLock || null;
    var locked = !!(lock && lock.locked);
    var preset = PRESETS[0];
    var preRole = (lock && lock.role) || ev.default_role || preset.label;
    var preHours = locked ? (lock.hours || '') : ((lock && lock.hours) || ev.default_hours || preset.hours);
    var preWage = locked ? (Number(lock.wage) || 0) : ((lock && lock.wage) || ev.default_wage || preset.wage);
    var lockBadge = !locked ? '' :
      '<p class="stf-qr__msg is-info" id="qcLockNote">🔒 <b>직군 및 일당 고정됨</b> — 이 QR은 <b>' + esc(preRole) + '</b> 전용입니다. ' +
      '근무시간·일당(' + esc(wonW(preWage)) + ')은 본부석이 정한 값이라 바꿀 수 없습니다. 다른 직군은 본부석에서 받은 QR로 서명해 주세요.</p>';
    var lockCls = locked ? ' stf-field--locked' : '';
    var dis = locked ? ' disabled' : '';
    var saved = {};
    try { saved = JSON.parse(localStorage.getItem('stf_worker_' + CFG.site + '_' + S.qrEventId) || '{}') || {}; } catch (e) { saved = {}; }
    S.sigData = '';

    $('#stfQrWrap').innerHTML =
      '<div class="stf-qr__card">' +
        '<h2>' + esc(ev.title || '대회·행사') + '</h2>' +
        '<p class="stf-qr__lead">근무 전에 아래 계약 내용을 확인하고 <b>손가락으로 서명</b>해 주세요. ' +
        '서명하면 본인 사본을 인쇄·PDF로 저장할 수 있습니다.</p>' +
        lockBadge +
        '<div class="stf-grid">' +
          '<div class="stf-field"><label for="qcName">성명 <em>*</em></label><input type="text" id="qcName" maxlength="20" placeholder="예: 홍길동" value="' + esc(saved.name || '') + '" /></div>' +
          '<div class="stf-field"><label for="qcPhone">휴대폰 번호 <em>*</em></label><input type="tel" id="qcPhone" maxlength="13" inputmode="numeric" placeholder="010-1234-5678" value="' + esc(saved.phone || '') + '" /></div>' +
          '<div class="stf-field"><label for="qcIdNo">주민등록번호 (선택)</label><input type="text" id="qcIdNo" maxlength="14" inputmode="numeric" placeholder="고용보험 신고용" /></div>' +
          '<div class="stf-field"><label for="qcBank">은행</label><input type="text" id="qcBank" maxlength="20" placeholder="예: 국민은행" value="' + esc(saved.bank || '') + '" /></div>' +
          '<div class="stf-field stf-field--full"><label for="qcAcct">계좌번호</label><input type="tel" id="qcAcct" maxlength="20" inputmode="numeric" placeholder="숫자만 적어도 됩니다" value="' + esc(saved.acct || '') + '" /></div>' +
          '<div class="stf-field stf-field--full' + lockCls + '"><label for="qcRoleSel">직군</label>' +
            (locked
              ? '<select id="qcRoleSel"' + dis + '><option selected>' + esc(preRole) + (preWage ? ' · 일당 ' + esc(won(preWage)) + '원' : '') + '</option></select>'
              : '<select id="qcRoleSel">' + presetOptions('') + '</select>') +
          '</div>' +
          '<div class="stf-field stf-field--full' + lockCls + '"><label for="qcRole">직군 이름</label><input type="text" id="qcRole" maxlength="60" value="' + esc(preRole) + '"' + dis + ' /></div>' +
          '<div class="stf-field stf-field--full' + lockCls + '"><label for="qcHours">근무시간</label><input type="text" id="qcHours" maxlength="120" value="' + esc(preHours) + '"' + dis + ' /></div>' +
          '<div class="stf-field stf-field--full' + lockCls + '"><label for="qcWage">일당(원)</label><input type="number" id="qcWage" min="0" step="1000" value="' + esc(preWage) + '"' + dis + ' /></div>' +
        '</div>' +

        '<div class="stf-qr__terms">' +
          '<b>1일 일용근로자 표준 근로계약서</b>' +
          '<table>' +
            '<tr><th>사업주(갑)</th><td>' + esc(ev.host_name || '') + (ev.host_rep ? ' · 대표자 ' + esc(ev.host_rep) : '') + '</td></tr>' +
            '<tr><th>근로기간</th><td>' + esc(ev.work_start_date || '') + (ev.work_end_date && ev.work_end_date !== ev.work_start_date ? ' ~ ' + esc(ev.work_end_date) : ' (1일)') + '</td></tr>' +
            '<tr><th>근로시간</th><td id="qcHoursView">' + esc(preHours) + '</td></tr>' +
            '<tr><th>임금</th><td><b id="qcWageView">' + wonW(preWage) + '</b> · 근무 종료 후 7일 이내 계좌이체</td></tr>' +
          '</table>' +
          '<ol>' +
            '<li>근로자는 위 사업주와 1일 일용근로계약을 체결하고, 정해진 근무시간·업무를 성실히 수행합니다.</li>' +
            '<li>임금은 근무 종료 후 <b>7일 이내</b> 근로자 명의 계좌로 지급하며, 급여명세서는 <b>문자(휴대폰)</b>로 교부합니다.</li>' +
            '<li>고용보험 근로자 부담분 <b>0.9%</b>는 임금에서 공제합니다.</li>' +
            '<li>근로자는 「개인정보 보호법」에 따라 계약 이행·급여 지급·고용보험 신고 목적의 개인정보 수집·이용에 동의합니다. 보유기간은 근로계약 종료 후 3년입니다.</li>' +
            '<li>이 계약서는 전자서명으로 작성되며, 서명 시각과 함께 보관되어 근로 증빙으로 사용됩니다.</li>' +
          '</ol>' +
        '</div>' +

        '<h3>손가락 서명 <em style="color:#B4471F;font-style:normal">*</em></h3>' +
        '<div class="stf-sig" id="qcSigBox"><canvas id="qcSig"></canvas><div class="stf-sig__hint">여기에 손가락으로 서명해 주세요</div></div>' +
        '<div class="stf-sig__tools">' +
          '<button type="button" class="stf-btn stf-btn--sm" id="qcSigClear">지우기</button>' +
        '</div>' +
        '<label class="stf-qr__agree"><input type="checkbox" id="qcAgree" checked />' +
          '<span>위 근로조건과 고용보험 0.9% 공제, 급여명세서 문자 교부에 동의합니다.</span></label>' +
        '<button type="button" class="stf-btn stf-btn--main stf-btn--big" id="qcSubmit" style="width:100%">서명하고 계약서 제출</button>' +
        '<p class="stf-qr__msg is-info" id="qcMsg" hidden></p>' +
      '</div>' +
      '<div class="stf-qr__card" id="qcCheckinCard" hidden>' +
        '<h2>출근 · 퇴근 체크</h2>' +
        '<p class="stf-qr__lead">계약서 작성을 마쳤습니다. 대회 당일 본부석의 <b>출퇴근 QR</b>에서 출근·퇴근을 찍어 주세요.</p>' +
      '</div>';

    /* 직군 프리셋 → 이름·시간·일당 자동 (QR로 직군이 고정된 경우에는 잠금) */
    var sel = $('#qcRoleSel'), role = $('#qcRole'), hours = $('#qcHours'), wage = $('#qcWage');
    if (sel) sel.addEventListener('change', function () {
      var p = null;
      PRESETS.forEach(function (x) { if (x.key === sel.value) p = x; });
      if (!p || p.key === 'custom') return;
      role.value = p.label; hours.value = p.hours; wage.value = p.wage;
      syncView();
    });
    function syncView() {
      var hv = $('#qcHoursView'), wv = $('#qcWageView');
      if (hv) hv.textContent = hours.value || '—';
      if (wv) wv.textContent = wonW(wage.value);
    }
    syncView();
    hours.addEventListener('input', syncView);
    wage.addEventListener('input', syncView);
    $('#qcPhone').addEventListener('input', function () {
      var v = this.value;
      if (digits(v).length > 0) this.value = phoneText(v);
    });
    $('#qcIdNo').addEventListener('input', function () {
      var d = digits(this.value).slice(0, 13);
      this.value = d.length > 6 ? d.slice(0, 6) + '-' + d.slice(6) : d;
    });

    initSignature($('#qcSig'), $('#qcSigBox'), $('#qcSigClear'));

    $('#qcSubmit').addEventListener('click', function () { submitContract(this); });
  }

  function initSignature(cv, box, clearBtn) {
    if (!cv) return;
    var ctx = cv.getContext('2d');
    var dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    var drawing = false, dirty = false;

    function size() {
      var w = cv.clientWidth || cv.parentNode.clientWidth || 320;
      var h = 190;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#16211C';
      if (dirty) { /* 크기 변경 시 기존 획은 사라집니다 */ dirty = false; box.classList.remove('has-ink'); }
    }
    size();
    window.addEventListener('resize', function () { var old = S.sigData; size(); if (old) { restore(old); } });

    function pos(ev) {
      var r = cv.getBoundingClientRect();
      var x = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left;
      var y = (ev.touches ? ev.touches[0].clientY : ev.clientY) - r.top;
      return { x: x, y: y };
    }
    function down(ev) {
      ev.preventDefault();
      drawing = true; dirty = true; box.classList.add('has-ink');
      var p = pos(ev);
      ctx.beginPath(); ctx.moveTo(p.x, p.y);
    }
    function move(ev) {
      if (!drawing) return;
      ev.preventDefault();
      var p = pos(ev);
      ctx.lineTo(p.x, p.y); ctx.stroke();
    }
    function up(ev) {
      if (!drawing) return;
      drawing = false;
      try { S.sigData = cv.toDataURL('image/png'); } catch (e) {}
    }
    function restore(data) {
      var img = new Image();
      img.onload = function () {
        ctx.clearRect(0, 0, cv.clientWidth, 190);
        ctx.drawImage(img, 0, 0, cv.clientWidth, 190);
        box.classList.add('has-ink');
      };
      img.src = data;
    }
    cv.addEventListener('mousedown', down);
    cv.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
    cv.addEventListener('touchstart', down, { passive: false });
    cv.addEventListener('touchmove', move, { passive: false });
    cv.addEventListener('touchend', up);
    if (clearBtn) clearBtn.addEventListener('click', function () {
      ctx.clearRect(0, 0, cv.clientWidth, 190);
      dirty = false; S.sigData = '';
      box.classList.remove('has-ink');
    });
    S.sigClear = function () { ctx.clearRect(0, 0, cv.clientWidth, 190); dirty = false; S.sigData = ''; box.classList.remove('has-ink'); };
  }

  function submitContract(btn) {
    var ev = S.qrEvent || {};
    var name = (($('#qcName') || {}).value || '').trim();
    var phone = (($('#qcPhone') || {}).value || '').trim();
    var msg = $('#qcMsg');
    function bad(t) {
      msg.hidden = false; msg.className = 'stf-qr__msg is-bad'; msg.textContent = t;
      msg.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    if (!name) { bad('성명을 입력해 주세요.'); try { $('#qcName').focus(); } catch (e) {} return; }
    if (!validPhone(phone)) { bad('휴대폰 번호를 정확히 입력해 주세요 (예: 010-1234-5678).'); try { $('#qcPhone').focus(); } catch (e) {} return; }
    if (!$('#qcAgree').checked) { bad('근로조건·고용보험·급여명세서 문자 교부 동의에 체크해 주세요.'); return; }
    var sig = '';
    try { sig = $('#qcSig').toDataURL('image/png'); } catch (e) { sig = ''; }
    if (!S.sigData || sig.length < 200) { bad('아래 서명 칸에 손가락으로 서명해 주세요.'); return; }

    /* QR로 직군이 고정된 경우: 화면 입력란(disabled)이 아니라 QR이 정한 값을 그대로 보냅니다 */
    var lock = S.qrLock || null;
    var locked = !!(lock && lock.locked);
    var roleVal = locked ? lock.role : (($('#qcRole') || {}).value || '').trim();
    var hoursVal = locked ? (lock.hours || '') : (($('#qcHours') || {}).value || '').trim();
    var wageVal = locked ? (Number(lock.wage) || 0) : (Number((($('#qcWage') || {}).value || 0)) || 0);

    btn.disabled = true;
    btn.textContent = '제출하는 중…';
    call('staff_contract_submit', {
      p_site: CFG.site, p_event_id: S.qrEventId,
      p_name: name, p_phone: phone,
      p_id_no: (($('#qcIdNo') || {}).value || '').trim(),
      p_bank: (($('#qcBank') || {}).value || '').trim(),
      p_account: (($('#qcAcct') || {}).value || '').trim(),
      p_role: roleVal,
      p_wage: wageVal,
      p_hours: hoursVal,
      p_signature: sig,
      p_agree: true
    }).then(function (r) {
      btn.disabled = false;
      btn.textContent = '서명하고 계약서 제출';
    if (!r.ok) {
      bad(r.error === 'NOT_INSTALLED'
        ? '아직 계약서 저장 준비(DB)가 되지 않았습니다 — 본부석에 알려 주세요.'
        : (r.message || '계약서를 저장하지 못했습니다 — 본부석에 알려 주세요.'));
      return;
    }
      try { localStorage.setItem('stf_worker_' + CFG.site + '_' + S.qrEventId, JSON.stringify({ name: name, phone: phone, bank: (($('#qcBank') || {}).value || ''), acct: (($('#qcAcct') || {}).value || '') })); } catch (e) {}
      var c = {
        worker_name: name, worker_phone: digits(phone),
        contract_no: r.contract_no, role_type: r.role_type || roleVal,
        agreed_wage: r.agreed_wage, work_hours: r.work_hours || hoursVal,
        signed_at: r.signed_at, bank_name: (($('#qcBank') || {}).value || ''),
        account_number: (($('#qcAcct') || {}).value || ''),
        worker_id_no: (($('#qcIdNo') || {}).value || ''),
        signature_data: sig, agree_payroll_sms: true
      };
      renderContractDone(c, ev, r.action === 'UPDATE');
    });
  }

  function renderContractDone(c, ev, again) {
    var wrap = $('#stfQrWrap');
    wrap.innerHTML =
      '<div class="stf-qr__card">' +
        '<div class="stf-copy__hd"><h2>근로계약서 사본</h2>' +
          '<p>계약번호 ' + esc(c.contract_no || '—') + ' · 서명 시각 ' + esc(isoToKstDT(c.signed_at)) + '</p></div>' +
        (again ? '<p class="stf-qr__msg is-info">이미 작성한 계약서가 있어 <b>새 내용으로 갱신</b>했습니다.</p>' : '') +
        '<p class="stf-qr__msg is-ok">✅ <b>' + esc(c.worker_name) + '</b> 님, 전자서명이 완료되었습니다. 아래 사본을 저장해 두세요.</p>' +
        contractCopyHtml(c, ev, true) +
        '<div class="stf-row" style="margin-top:14px">' +
          '<button type="button" class="stf-btn stf-btn--main" id="qcPrint" style="flex:1;justify-content:center">🖨 사본 인쇄 · PDF 저장</button>' +
        '</div>' +
        '<p class="stf-note" style="margin-top:12px">대회 당일에는 본부석의 <b>출퇴근 QR</b>을 찍어 출근·퇴근을 기록해 주세요. ' +
        '급여명세서는 근무 종료 후 7일 이내에 문자로 받습니다.</p>' +
      '</div>';
    var btn = $('#qcPrint');
    if (btn) btn.addEventListener('click', function () {
      printHtml('<h1>1일 일용근로자 표준 근로계약서 (근로자 사본)</h1>' +
        '<p class="sub">' + esc(ev.host_name || '') + ' · 계약번호 ' + esc(c.contract_no || '') + '</p>' +
        '<table>' +
          '<tr><th>근로자</th><td>' + esc(c.worker_name) + '</td><th>휴대폰</th><td>' + esc(phoneText(c.worker_phone)) + '</td></tr>' +
          '<tr><th>근로기간</th><td>' + esc(ev.work_start_date || '') + (ev.work_end_date && ev.work_end_date !== ev.work_start_date ? ' ~ ' + esc(ev.work_end_date) : ' (1일)') + '</td><th>직군</th><td>' + esc(c.role_type || '') + '</td></tr>' +
          '<tr><th>근로시간</th><td colspan="3">' + esc(c.work_hours || '') + '</td></tr>' +
          '<tr><th>임금</th><td colspan="3">일당 ' + wonW(c.agreed_wage) + ' · 근무 종료 후 7일 이내 계좌이체 · 고용보험 0.9% 공제</td></tr>' +
          '<tr><th>계좌</th><td colspan="3">' + esc(c.bank_name || '') + ' ' + esc(c.account_number || '') + '</td></tr>' +
        '</table>' +
        '<p class="sig"><b>근로자 서명</b><br>' + (c.signature_data ? '<img src="' + esc(c.signature_data) + '" alt="서명" />' : '') +
        '<br><span class="muted">서명 시각 ' + esc(isoToKstDT(c.signed_at)) + ' · 사업주 ' + esc(ev.host_name || '') + '</span></p>');
    });
  }

  /* ---- 출퇴근 화면 ---- */
  function renderCheckin() {
    var ev = S.qrEvent || {};
    var saved = {};
    try { saved = JSON.parse(localStorage.getItem('stf_worker_' + CFG.site + '_' + S.qrEventId) || '{}') || {}; } catch (e) { saved = {}; }
    $('#stfQrWrap').innerHTML =
      '<div class="stf-qr__card">' +
        '<h2>출근 · 퇴근 체크</h2>' +
        '<p class="stf-qr__lead">휴대폰 번호와 이름을 확인한 뒤 <b>출근</b> 또는 <b>퇴근</b>을 눌러 주세요. ' +
        '출근·퇴근은 한 번씩만 기록됩니다.</p>' +
        '<div class="stf-grid">' +
          '<div class="stf-field stf-field--full"><label for="qkPhone">휴대폰 번호 <em>*</em></label>' +
            '<input type="tel" id="qkPhone" maxlength="13" inputmode="numeric" placeholder="010-1234-5678" value="' + esc(saved.phone || '') + '" /></div>' +
          '<div class="stf-field stf-field--full"><label for="qkName">이름 <em>*</em></label>' +
            '<input type="text" id="qkName" maxlength="20" placeholder="계약서와 똑같이" value="' + esc(saved.name || '') + '" /></div>' +
        '</div>' +
        '<div class="stf-check" style="margin-top:14px">' +
          '<button type="button" class="stf-check__btn stf-check__btn--in" id="qkIn"><b>출근</b><span>아침에 한 번</span></button>' +
          '<button type="button" class="stf-check__btn stf-check__btn--out" id="qkOut"><b>퇴근</b><span>일과를 마치고</span></button>' +
        '</div>' +
        '<div id="qkStatus" style="margin-top:12px"></div>' +
        '<p class="stf-qr__msg is-info" id="qkMsg" hidden></p>' +
        '<p class="stf-note" style="margin-top:12px">계약서를 아직 쓰지 않았다면 <a href="?staff_contract=' + encodeURIComponent(S.qrEventId) + '" style="color:inherit"><b>전자근로계약서 작성</b></a>을 먼저 해 주세요.</p>' +
      '</div>';

    $('#qkPhone').addEventListener('input', function () {
      if (digits(this.value).length) this.value = phoneText(this.value);
    });
    $('#qkIn').addEventListener('click', function () { doCheck('in', this); });
    $('#qkOut').addEventListener('click', function () { doCheck('out', this); });

    /* 오늘 내 기록이 있으면 먼저 보여 줍니다 */
    var phone = digits(saved.phone || '');
    if (validPhone(phone)) {
      call('staff_checkin_status', { p_site: CFG.site, p_event_id: S.qrEventId, p_phone: phone }).then(function (r) {
        if (r.ok && r.record) renderCheckStatus(r.record);
      });
    }
  }
  function renderCheckStatus(rec) {
    var host = $('#qkStatus');
    if (!host) return;
    host.innerHTML = '<div class="stf-check__res">' +
      '<div><span>출근</span><b>' + (rec.check_in_at ? esc(isoToKstTime(rec.check_in_at)) : '—') + '</b></div>' +
      '<div><span>퇴근</span><b>' + (rec.check_out_at ? esc(isoToKstTime(rec.check_out_at)) : '—') + '</b></div>' +
      '</div>' +
      '<p class="stf-muted" style="text-align:center;margin:8px 0 0">' + esc(rec.worker_name || '') + ' · ' + esc(rec.work_date || '') +
      (rec.status === 'adjusted' ? ' · 관리자 보정' : '') + '</p>';
  }
  function doCheck(mode, btn) {
    var phone = (($('#qkPhone') || {}).value || '').trim();
    var name = (($('#qkName') || {}).value || '').trim();
    var msg = $('#qkMsg');
    function bad(t) { msg.hidden = false; msg.className = 'stf-qr__msg is-bad'; msg.textContent = t; }
    if (!validPhone(phone)) { bad('휴대폰 번호를 정확히 입력해 주세요.'); try { $('#qkPhone').focus(); } catch (e) {} return; }
    if (!name) { bad('이름을 입력해 주세요.'); try { $('#qkName').focus(); } catch (e) {} return; }
    var html = btn.innerHTML;
    btn.disabled = true;
    try { localStorage.setItem('stf_worker_' + CFG.site + '_' + S.qrEventId, JSON.stringify({ name: name, phone: digits(phone) })); } catch (e) {}
    call('staff_checkin_scan', { p_site: CFG.site, p_event_id: S.qrEventId, p_phone: phone, p_name: name, p_mode: mode }).then(function (r) {
      btn.disabled = false;
      btn.innerHTML = html;
      if (!r.ok) { bad(r.message || '기록하지 못했습니다 — 본부석에 알려 주세요.'); return; }
      msg.hidden = false; msg.className = 'stf-qr__msg is-ok';
      msg.textContent = (r.already ? '이미 기록되어 있습니다. ' : '') + (r.message || '기록했습니다.');
      renderCheckStatus(r);
      toast(r.mode === 'in' ? '출근 기록 완료' : '퇴근 기록 완료', isoToKstTime(r.mode === 'in' ? r.check_in_at : r.check_out_at));
    });
  }

  /* ---------------- 시작 ---------------- */
  function init() {
    if (qrInit()) return;   /* ?staff_contract= / ?staff_checkin= 이면 전용 화면만 */
    var btn = document.getElementById('admStaff');
    if (btn) btn.addEventListener('click', function (e) { e.preventDefault(); openAdmin(); });
    window.StaffLabor = { open: openAdmin, tab: setTab, refresh: loadEvents };
    if (CFG.alias) window[CFG.alias] = window.StaffLabor;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
