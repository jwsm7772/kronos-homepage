/* ============================================================
   KRONOS — 앱 스크립트 (2026-12-08 index.html 에서 분리)
   기존 인라인 <script> 블록을 실행 순서 그대로 이어 붙였습니다.
   불러오기: <script defer src="assets/js/kronos-app.js?v=20261208"></script>
   ============================================================ */

/* ---------- block 1 (원본 index.html 9556행) ---------- */
/* ============================ KRONOS × SUPABASE ============================
   프로젝트: https://pcfthkmrmffhkmfoebep.supabase.co (Publishable Key)
   - CDN 의존 없이 fetch 로 PostgREST(/rest/v1)를 직접 호출합니다. file:// 에서도 동작.
   - 신형 sb_publishable_… 키는 JWT 가 아니므로 Authorization 헤더 없이 apikey 헤더만 보냅니다.
   - DB 연결 실패 시 localStorage 폴백으로 부드럽게 동작하고, 연결되면 DB가 Source of Truth.
   - 회원/관리자 쓰기는 SECURITY DEFINER RPC(kronos_*)를 우선 사용해 개인정보·문구를
     anon 키로 직접 읽고 쓰지 못하게 합니다. (SQL: documents/kronos-homepage/supabase/setup.sql)
   ========================================================================== */
(function(){
/* ---------------- 인쇄 문서 공통 폰트 (Pretendard) ----------------
   스코어카드·순위표·조편성표는 iframe(srcdoc)의 별도 문서라 부모 CSS를 물려받지 않습니다.
   같은 Pretendard로 인쇄되도록 생성 문서 <head>에 폰트 링크를 함께 넣습니다. */
var FONT_LINK = '<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin />' +
  '<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" />';
  'use strict';

  var CFG = window.KRONOS_SUPABASE || {
    url: 'https://pcfthkmrmffhkmfoebep.supabase.co',
    key: 'sb_publishable_az1xgCI-LbLDN8reWv7DZw_L_8NPQ3-'
  };
  var BASE = String(CFG.url || '').replace(/\/+$/, '');
  var KEY = String(CFG.key || '');
  var CONTENT_LS = 'kronos_site_content_v1';
  /* 관리자 비밀번호 해시 상수는 소스에서 완전히 제거했습니다(2026-12-02 보안 패치).
     관리자 판정은 DB(kronos_admin_check)에서만 하며, 오프라인 폴백은 없습니다. */
  var TIMEOUT = 9000;

  var state = { online: null, contentSource: 'default', lastError: '' };
  var contentMap = {};
  var contentLoaded = false;
  var contentHandler = null;
  var contentHandlers = [];

  var $ = function(s, c){ return (c || document).querySelector(s); };
  var $$ = function(s, c){ return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var norm = function(v){ return String(v == null ? '' : v).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim(); };
  var digits = function(v){ return String(v == null ? '' : v).replace(/\D/g, ''); };

  /* ---------------- SHA-256 (WebCrypto 우선 · 순수 JS 폴백) ---------------- */
  var K256 = [
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
  ];
  function utf8Bytes(str){
    var s = String(str), out = [], i, c, c2, cp;
    for (i = 0; i < s.length; i++){
      c = s.charCodeAt(i);
      if (c < 0x80){ out.push(c); }
      else if (c < 0x800){ out.push(0xc0 | (c >> 6), 0x80 | (c & 63)); }
      else if (c < 0xd800 || c >= 0xe000){ out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63)); }
      else {
        i++;
        c2 = s.charCodeAt(i) || 0;
        cp = 0x10000 + ((c & 0x3ff) << 10) + (c2 & 0x3ff);
        out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
      }
    }
    return out;
  }
  function sha256Fallback(str){
    var bytes = utf8Bytes(str), bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    var hi = Math.floor(bitLen / 0x100000000), lo = bitLen % 0x100000000;
    bytes.push((hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255,
               (lo >>> 24) & 255, (lo >>> 16) & 255, (lo >>> 8) & 255, lo & 255);
    var H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    var W = new Array(64), i, j, a, b, c, d, e, f, g, h, t1, t2, s0, s1, ch, maj, sum0, sum1;
    for (i = 0; i < bytes.length; i += 64){
      for (j = 0; j < 16; j++){
        W[j] = (bytes[i + j * 4] << 24) | (bytes[i + j * 4 + 1] << 16) | (bytes[i + j * 4 + 2] << 8) | bytes[i + j * 4 + 3];
      }
      for (j = 16; j < 64; j++){
        s0 = ((W[j - 15] >>> 7) | (W[j - 15] << 25)) ^ ((W[j - 15] >>> 18) | (W[j - 15] << 14)) ^ (W[j - 15] >>> 3);
        s1 = ((W[j - 2] >>> 17) | (W[j - 2] << 15)) ^ ((W[j - 2] >>> 19) | (W[j - 2] << 13)) ^ (W[j - 2] >>> 10);
        W[j] = (W[j - 16] + s0 + W[j - 7] + s1) | 0;
      }
      a = H[0]; b = H[1]; c = H[2]; d = H[3]; e = H[4]; f = H[5]; g = H[6]; h = H[7];
      for (j = 0; j < 64; j++){
        sum1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        ch = (e & f) ^ (~e & g);
        t1 = (h + sum1 + ch + K256[j] + W[j]) | 0;
        sum0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        maj = (a & b) ^ (a & c) ^ (b & c);
        t2 = (sum0 + maj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    var hex = '';
    for (i = 0; i < 8; i++) hex += ('00000000' + (H[i] >>> 0).toString(16)).slice(-8);
    return hex;
  }
  function toHex(arr){
    var s = '';
    for (var i = 0; i < arr.length; i++) s += ('0' + arr[i].toString(16)).slice(-2);
    return s;
  }
  function hashPassword(pw){
    pw = String(pw == null ? '' : pw);
    try {
      if (window.crypto && window.crypto.subtle && window.crypto.subtle.digest && window.TextEncoder){
        return window.crypto.subtle.digest('SHA-256', new window.TextEncoder().encode(pw))
          .then(function(buf){ return toHex(new Uint8Array(buf)); })
          .catch(function(){ return sha256Fallback(pw); });
      }
    } catch (e){}
    return Promise.resolve(sha256Fallback(pw));
  }

  /* ---------------- PostgREST 요청 ---------------- */
  function request(path, opt){
    opt = opt || {};
    var headers = { apikey: KEY, Accept: 'application/json' };
    var init = { method: opt.method || 'GET', headers: headers, cache: 'no-store' };
    if (opt.body !== undefined){
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(opt.body);
    }
    if (opt.prefer) headers.Prefer = opt.prefer;

    var ctrl = null, timer = null;
    if (typeof window.AbortController !== 'undefined'){
      ctrl = new window.AbortController();
      init.signal = ctrl.signal;
    }
    var run = fetch(BASE + path, init).then(function(res){
      return res.text().then(function(txt){
        var data = null;
        try { data = txt ? JSON.parse(txt) : null; } catch (e){ data = txt; }
        return { ok: res.ok, status: res.status, data: data };
      });
    }).catch(function(err){
      return { ok: false, status: 0, offline: true, error: String((err && err.message) || err) };
    });
    var guard = new Promise(function(resolve){
      timer = setTimeout(function(){
        try { if (ctrl) ctrl.abort(); } catch (e){}
        resolve({ ok: false, status: 0, offline: true, error: 'timeout' });
      }, TIMEOUT);
    });
    return Promise.race([run, guard]).then(function(r){
      clearTimeout(timer);
      if (r.status === 0){ state.online = false; state.lastError = r.error || 'network'; }
      else { state.online = true; }
      return r;
    });
  }
  function rpc(name, body){ return request('/rest/v1/rpc/' + name, { method: 'POST', body: body || {} }); }

  /* ---------------- 사이트 문구 (kronos_site_content) ---------------- */
  function localContent(){
    try {
      var v = JSON.parse(localStorage.getItem(CONTENT_LS) || '{}');
      return (v && typeof v === 'object') ? v : {};
    } catch (e){ return {}; }
  }
  function saveLocalContent(map){
    try { localStorage.setItem(CONTENT_LS, JSON.stringify(map)); } catch (e){}
  }
  function applyMap(map){
    if (!map) return 0;
    var n = 0;
    $$('[data-edit-key]').forEach(function(el){
      var k = el.getAttribute('data-edit-key');
      if (!Object.prototype.hasOwnProperty.call(map, k)) return;
      var v = map[k];
      if (v == null) return;
      v = String(v);
      if (el.textContent !== v){ el.textContent = v; n++; }
    });
    return n;
  }
  function signalContent(){
    if (typeof contentHandler === 'function'){
      try { contentHandler(contentMap, state.contentSource); } catch (e){}
    }
    contentHandlers.forEach(function(fn){
      try { fn(contentMap, state.contentSource); } catch (e){}
    });
  }
  function loadContent(){
    return request('/rest/v1/kronos_site_content?select=key,value').then(function(r){
      if (r.ok && Array.isArray(r.data)){
        var map = {};
        r.data.forEach(function(row){
          if (row && row.key != null) map[row.key] = row.value == null ? '' : String(row.value);
        });
        contentMap = map;
        state.contentSource = 'db';
      } else {
        contentMap = localContent();
        state.contentSource = 'local';
      }
      contentLoaded = true;
      applyMap(contentMap);
      signalContent();
      return { ok: state.contentSource === 'db', source: state.contentSource, map: contentMap, status: r.status, offline: !!r.offline };
    });
  }

  /* ---------------- 회원 (kronos_members) ---------------- */
  function mapMember(row){
    if (!row) return null;
    return {
      phone: row.phone || '',
      name: row.name || '',
      address: row.address || '',
      addressDetail: row.address_detail || '',
      gender: row.gender || '',
      birth: row.birth || '',
      email: row.email || '',
      club: row.club || '',
      region: row.region || '',
      level: row.tier || '',
      marketing: !!row.agree_marketing,
      avatar: row.avatar_url || '',
      joined: row.created_at ? String(row.created_at).slice(0, 10) : '',
      updated: row.updated_at || ''
    };
  }
  function signup(payload){
    return rpc('kronos_member_signup', { p: payload }).then(function(r){
      if (r.ok && r.data && r.data.ok) return { ok: true, member: mapMember(r.data.member), source: 'db' };
      if (r.ok && r.data && r.data.ok === false) return { ok: false, error: r.data.error || 'UNKNOWN', reason: r.data.reason || '' };
      if (r.status === 404 || r.status === 400){
        return request('/rest/v1/kronos_members', { method: 'POST', body: payload, prefer: 'return=representation' }).then(function(r2){
          if (r2.ok){
            var row = Array.isArray(r2.data) ? r2.data[0] : r2.data;
            return { ok: true, member: mapMember(row), source: 'db' };
          }
          if (r2.status === 409 || (r2.data && r2.data.code === '23505')){
            var raw = JSON.stringify(r2.data || {});
            return { ok: false, error: /email/i.test(raw) ? 'DUPLICATE_EMAIL' : 'DUPLICATE_PHONE' };
          }
          if (r2.status === 0) return { ok: false, offline: true, error: 'OFFLINE' };
          return { ok: false, error: 'SERVER', status: r2.status };
        });
      }
      if (r.offline) return { ok: false, offline: true, error: 'OFFLINE' };
      return { ok: false, error: 'SERVER', status: r.status };
    });
  }
  function login(id, secret){
    /* secret = 평문 비밀번호 (HTTPS). 해시는 서버(DB, bcrypt)에서만 만듭니다.
       성공하면 서버 세션 토큰(kms_…)을 함께 받습니다 — 이 토큰만 브라우저에 둡니다. */
    return rpc('kronos_member_login', { p_id: String(id || ''), p_hash: String(secret || '') }).then(function(r){
      var d = r.data || {};
      if (r.ok && d.ok) return { ok: true, member: mapMember(d.member), token: String(d.token || ''), expiresAt: d.expires_at || '', source: 'db' };
      if (r.ok && d.ok === false) return { ok: false, error: d.error || 'NOT_FOUND', retryAfter: d.retry_after || 0, remaining: d.remaining };
      if (r.offline) return { ok: false, offline: true, error: 'OFFLINE' };
      return { ok: false, error: 'SERVER', status: r.status };
    });
  }
  function updateAddress(phone, hash, addr, detail){
    return rpc('kronos_member_update_address', { p_phone: digits(phone), p_hash: hash, p_address: addr, p_detail: detail }).then(function(r){
      if (r.ok && r.data && r.data.ok) return { ok: true, source: 'db' };
      if (r.ok && r.data && r.data.ok === false) return { ok: false, error: r.data.error || 'NOT_FOUND' };
      if (r.status === 404 || r.status === 400){
        return request('/rest/v1/kronos_members?phone=eq.' + encodeURIComponent(digits(phone)), {
          method: 'PATCH',
          body: { address: addr, address_detail: detail, updated_at: new Date().toISOString() },
          prefer: 'return=minimal'
        }).then(function(r2){
          if (r2.ok) return { ok: true, source: 'db' };
          if (r2.status === 0) return { ok: false, offline: true };
          return { ok: false, error: 'SERVER', status: r2.status };
        });
      }
      if (r.offline) return { ok: false, offline: true };
      return { ok: false, error: 'SERVER', status: r.status };
    });
  }

  function updateProfile(oldPhone, hash, data){
    data = data || {};
    var p = {
      p_old_phone: digits(oldPhone),
      p_password_hash: String(hash || ''),
      p_new_phone: digits(data.phone || oldPhone),
      p_name: String(data.name || ''),
      p_address: String(data.address || ''),
      p_address_detail: String(data.addressDetail || ''),
      p_gender: String(data.gender || ''),
      p_birth: String(data.birth || ''),
      p_email: String(data.email || ''),
      p_club: String(data.club || ''),
      p_region: String(data.region || ''),
      p_tier: String(data.tier || '')
    };
    return rpc('kronos_member_update_profile', p).then(function(r){
      if (r.ok && r.data && r.data.ok) return { ok: true, member: mapMember(r.data.member), source: 'db' };
      if (r.ok && r.data && r.data.ok === false) return { ok: false, error: r.data.error || 'UNKNOWN' };
      if (r.status === 404 || r.status === 400){
        /* 함수 미설치 시: 테이블 직접 갱신 (RLS로 막혀 있으면 아래에서 권한 오류로 돌아옴) */
        var body = {
          phone: p.p_new_phone, name: p.p_name,
          address: p.p_address, address_detail: p.p_address_detail,
          gender: p.p_gender, birth: p.p_birth, email: p.p_email,
          club: p.p_club, region: p.p_region, tier: p.p_tier,
          updated_at: new Date().toISOString()
        };
        return request('/rest/v1/kronos_members?phone=eq.' + encodeURIComponent(p.p_old_phone), {
          method: 'PATCH', body: body, prefer: 'return=representation'
        }).then(function(r2){
          if (r2.ok){
            var row = Array.isArray(r2.data) ? r2.data[0] : r2.data;
            return { ok: true, member: mapMember(row || body), source: 'db' };
          }
          if (r2.status === 409 || (r2.data && r2.data.code === '23505')){
            var raw = JSON.stringify(r2.data || {});
            return { ok: false, error: /email/i.test(raw) ? 'DUPLICATE_EMAIL' : 'DUPLICATE_PHONE' };
          }
          if (r2.status === 0) return { ok: false, offline: true };
          /* 함수가 아직 없어 RLS 에 막힌 경우 — 화면에서 설치할 SQL 을 안내한다 */
          return { ok: false, error: 'SERVER', status: r2.status, fnMissing: r.status === 404 };
        });
      }
      if (r.offline) return { ok: false, offline: true };
      return { ok: false, error: 'SERVER', status: r.status };
    });
  }

  /* 회원 프로필 사진 저장/삭제 — add_member_avatar.sql 의 RPC. 미설치면 테이블 직접 갱신 시도. */
  function setAvatar(phone, hash, avatarUrl, clear){
    var ph = digits(phone);
    var url = (avatarUrl == null || clear) ? '' : String(avatarUrl);
    return rpc('kronos_member_avatar_set', {
      p_phone: ph, p_hash: String(hash || ''), p_avatar_url: url, p_clear: !!clear
    }).then(function(r){
      if (r.ok && r.data && r.data.ok) return { ok: true, avatar: r.data.avatar_url || '', source: 'db' };
      if (r.ok && r.data && r.data.ok === false) return { ok: false, error: r.data.error || 'UNKNOWN' };
      if (r.status === 404 || r.status === 400){
        return request('/rest/v1/kronos_members?phone=eq.' + encodeURIComponent(ph) + '&password_hash=eq.' + encodeURIComponent(String(hash || '')), {
          method: 'PATCH',
          body: { avatar_url: url || null, updated_at: new Date().toISOString() },
          prefer: 'return=representation'
        }).then(function(r2){
          if (r2.ok){
            var row = Array.isArray(r2.data) ? r2.data[0] : r2.data;
            return { ok: true, avatar: (row && row.avatar_url) || '', source: 'db' };
          }
          if (r2.status === 0) return { ok: false, offline: true };
          return { ok: false, error: 'SERVER', status: r2.status };
        });
      }
      if (r.offline) return { ok: false, offline: true };
      return { ok: false, error: 'SERVER', status: r.status };
    });
  }

  /* ---------------- 관리자 ---------------- */
  /* 관리자 확인 — DB 가 역할(add_admin_roles.sql)을 돌려주면 그대로 쓰고,
     아직 설치 전이거나 오프라인이면 기본 해시와 대조해 역할을 정합니다. */
  function adminCheck(secret){
    var h = String(secret || '');
    return rpc('kronos_admin_check', { p_hash: h }).then(function(r){
      var d = r.data || {};
      if (r.ok && typeof d.ok === 'boolean') {
        var role = (d.role === 'staff' || d.role === 'master') ? d.role
                 : (d.ok ? 'master' : '');
        return { ok: !!d.ok, role: d.ok ? role : '', source: 'db',
                 error: d.error || '', retryAfter: d.retry_after || 0, remaining: d.remaining };
      }
      /* 서버 판정만 사용합니다 — 오프라인 폴백(기본 해시 대조)은 제거했습니다. */
      return { ok: false, role: '', source: 'db', offline: !!r.offline, error: r.offline ? 'OFFLINE' : 'SERVER' };
    });
  }
  function saveContent(hash, items){
    return rpc('kronos_site_content_save', { p_password: String(hash || ''), p_items: items }).then(function(r){
      if (r.ok && r.data && r.data.ok) return { ok: true, saved: r.data.saved || items.length, source: 'db' };
      if (r.ok && r.data && r.data.ok === false) return { ok: false, error: r.data.error || 'DENIED', status: r.data.status };
      if (r.status === 404){
        return request('/rest/v1/kronos_site_content', {
          method: 'POST', body: items, prefer: 'resolution=merge-duplicates,return=minimal'
        }).then(function(r2){
          if (r2.ok) return { ok: true, saved: items.length, source: 'db' };
          if (r2.status === 0) return { ok: false, offline: true };
          return { ok: false, error: 'DENIED', status: r2.status };
        });
      }
      if (r.offline) return { ok: false, offline: true };
      return { ok: false, error: 'SERVER', status: r.status };
    });
  }

  /* ---------------- 운영 공용 설정 저장 (마스터 + 직원) ----------------
     구장별 PAR·클럽 대행 상담 전화번호처럼 현장 운영에 필요한 설정은
     직원도 바꿀 수 있어야 합니다. 홈페이지 문구(kronos_site_content_save)는
     그대로 마스터 전용이고, 이 함수는 아래 두 키만 허용합니다. */
  var SITE_SETTING_KEYS = ['kronos.tournament.course_pars', 'kronos.club.agency_phone'];
  function storeSettingLocal(key, value){
    var v = String(value == null ? '' : value);
    try {
      var ls = JSON.parse(localStorage.getItem(CONTENT_LS) || '{}');
      if (!ls || typeof ls !== 'object') ls = {};
      ls[key] = v;
      localStorage.setItem(CONTENT_LS, JSON.stringify(ls));
    } catch (e){}
    if (contentMap && typeof contentMap === 'object') contentMap[key] = v;
  }
  function saveSiteSetting(items){
    items = (Array.isArray(items) ? items : []).filter(function(it){
      return it && SITE_SETTING_KEYS.indexOf(String(it.key)) > -1;
    });
    if (!items.length) return Promise.resolve({ ok: false, error: 'NO_ITEM' });
    return rpc('kronos_site_setting_save', { p_password: String(adminHash || ''), p_items: items }).then(function(r){
      var d = r.data || {};
      if (r.ok && d.ok) return { ok: true, saved: d.saved || items.length, role: d.role || adminRole, source: 'db' };
      if (r.ok && d.ok === false) return { ok: false, error: d.error || 'DENIED', status: d.status };
      if (r.status === 404) return { ok: false, error: 'FN_MISSING', missing: true };
      if (r.offline) return { ok: false, offline: true };
      return { ok: false, error: 'SERVER', status: r.status };
    }).catch(function(){ return { ok: false, offline: true }; });
  }

  /* ---------------- 토스트 (메인 스크립트와 같은 DOM 사용) ---------------- */
  var toastT = null;
  function toast(msg, sub){
    var box = $('#toast'), main = $('#toastMsg'), s = $('#toastSub');
    if (!box || !main) return;
    main.childNodes[0].nodeValue = msg;
    if (s) s.textContent = sub || '';
    box.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(function(){ box.classList.remove('on'); }, 3600);
  }

  /* ---------------- 관리자 편집 모드 ---------------- */
  var adminOn = false, editOn = false, adminHash = '', adminRole = '', adminSource = 'local', baseline = {};
  function editNorm(v){
    return String(v == null ? '' : v)
      .replace(/\r\n?/g, '\n')
      .replace(/\u00a0/g, ' ')
      .split('\n').map(function(line){ return line.replace(/[ \t]+/g, ' ').trim(); }).join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }
  function readEditEl(el){
    return editNorm(typeof el.innerText === 'string' ? el.innerText : el.textContent);
  }
  function collectAll(){
    var m = {};
    $$('[data-edit-key]').forEach(function(el){ m[el.getAttribute('data-edit-key')] = readEditEl(el); });
    return m;
  }
  function edits(){
    var out = [];
    $$('[data-edit-key]').forEach(function(el){
      var k = el.getAttribute('data-edit-key');
      var v = readEditEl(el);
      if (Object.prototype.hasOwnProperty.call(baseline, k) && v !== baseline[k]) out.push({ key: k, value: v });
    });
    return out;
  }
  function markDirty(el){
    var k = el.getAttribute('data-edit-key');
    var dirty = Object.prototype.hasOwnProperty.call(baseline, k) && readEditEl(el) !== baseline[k];
    el.classList.toggle('adm-dirty', !!dirty);
  }
  function isMasterRole(){ return adminRole === 'master'; }
  /* 관리자 메뉴 상태 표시 — 👑 대표자 마스터 / 🧑‍💼 직원용 실무 배지 + 편집 잠김(OFF) / 편집 중(ON) */
  function applyAdminChrome(){
    var bar = $('#admBar'), tg = $('#admEditToggle'), sw = tg ? tg.querySelector('.adm-switch') : null;
    var lock = $('#admBarLock'), undo = $('#admUndo'), save = $('#admSave');
    var badge = $('#admRoleBadge'), pwBtn = $('#admPwChange');
    var master = adminOn && isMasterRole();
    document.body.classList.toggle('adm-on', adminOn);
    document.body.classList.toggle('adm-mode', master && editOn);
    document.body.classList.toggle('adm-staff', adminOn && !master);
    if (bar){
      bar.classList.toggle('on', adminOn);
      bar.classList.toggle('is-editing', master && editOn);
      bar.setAttribute('aria-hidden', adminOn ? 'false' : 'true');
    }
    if (badge){
      badge.hidden = !adminOn;
      badge.textContent = adminOn ? (master ? '👑 대표자 마스터' : '🧑‍💼 직원용 실무') : '';
      badge.classList.toggle('is-staff', adminOn && !master);
    }
    if (tg){
      tg.hidden = !master; /* 직원에게는 편집 메뉴를 보여 주지도 않습니다 */
      tg.setAttribute('aria-pressed', editOn ? 'true' : 'false');
      tg.setAttribute('title', editOn
        ? '문구 편집 모드 ON — 다시 누르면 편집을 끄고 홈페이지를 잠급니다'
        : '문구 편집 모드 OFF — 켜야만 홈페이지 문구가 수정됩니다');
    }
    if (sw) sw.textContent = editOn ? 'ON' : 'OFF';
    if (pwBtn) pwBtn.hidden = !master; /* 비밀번호 변경은 대표자 마스터 전용 */
    if (lock) lock.innerHTML = !adminOn
      ? '<b>편집 잠김</b> · 홈페이지 내용은 안전합니다'
      : (!master
        ? '<b>직원 권한</b> · 홈페이지 편집·비밀번호 변경은 대표자만'
        : (editOn ? '<b>편집 중</b> · 점선 문구를 클릭해 수정'
                  : '<b>편집 잠김</b> · 홈페이지 내용은 안전합니다'));
    if (undo) undo.hidden = !(master && editOn);
    if (save){ save.hidden = !(master && editOn); save.disabled = !(master && editOn); }
    var seasonBtn = $('#admSeason');
    if (seasonBtn){
      seasonBtn.hidden = !master; /* 시즌 테마는 대표자 마스터 전용 */
      seasonBtn.setAttribute('aria-pressed', seasonOn ? 'true' : 'false');
      var ssw = seasonBtn.querySelector('.adm-switch');
      if (ssw) ssw.textContent = seasonOn ? 'ON' : 'OFF';
    }
  }

  /* ---------------- 🎄 시즌 스페셜 테마 (관리자 ON/OFF) ----------------
     값은 kronos_site_content 의 'kronos.season.theme' — 'xmas'(기본·시험 운영) / 'normal'.
     html.xmas 를 떼면 원래 딥네이비·골드 화면으로 100% 돌아갑니다. */
  var THEME_KEY = 'kronos.season.theme';
  var seasonOn = true;
  function themeIsXmas(v){ return String(v == null ? '' : v).toLowerCase() !== 'normal'; }
  function paintSnow(){
    var box = $('#xmasSnow');
    if (!box || box.childNodes.length) return;
    /* 눈송이 — 지난 버전(2.6~6.8px·최대 불투명도 .62)보다 확실히 크고 밝게.
       가까운 눈(9px↑)은 또렷하게, 먼 눈은 살짝 부드럽게 해서 깊이를 줍니다. */
    var mobile = window.innerWidth < 760;
    var n = mobile ? 22 : 34;
    for (var i = 0; i < n; i++){
      var f = document.createElement('i');
      var r = Math.random();
      var size = mobile ? (4.4 + r * 6.4) : (4.8 + r * 8.6);
      f.style.left = (Math.random() * 98).toFixed(2) + '%';
      f.style.width = f.style.height = size.toFixed(1) + 'px';
      if (size < 6.4) f.style.filter = 'blur(.3px)';
      else if (size >= 10) f.style.zIndex = '2';
      f.style.animationDuration = (11 + Math.random() * 11).toFixed(1) + 's,'
                               + (4.5 + Math.random() * 3.5).toFixed(1) + 's';
      f.style.animationDelay = '-' + (Math.random() * 22).toFixed(1) + 's,-'
                             + (Math.random() * 6).toFixed(1) + 's';
      box.appendChild(f);
    }
  }
  function seasonApply(on){
    seasonOn = !!on;
    document.documentElement.classList.toggle('xmas', seasonOn);
    if (seasonOn) paintSnow();
    var btn = $('#admSeason'), sw = btn ? btn.querySelector('.adm-switch') : null;
    if (btn){
      btn.setAttribute('aria-pressed', seasonOn ? 'true' : 'false');
      btn.setAttribute('title', seasonOn
        ? '크리스마스 테마 ON — 누르면 일반 테마로 돌아갑니다 (모든 방문자에게 적용)'
        : '일반 테마 — 누르면 크리스마스 테마를 켭니다 (모든 방문자에게 적용)');
    }
    if (sw) sw.textContent = seasonOn ? 'ON' : 'OFF';
  }
  function seasonFromMap(map){
    if (!map || map[THEME_KEY] == null || map[THEME_KEY] === '') return; /* 값이 없으면 기본 ON 유지 */
    seasonApply(themeIsXmas(map[THEME_KEY]));
  }
  function seasonToggle(){
    if (!adminOn || !isMasterRole()){
      toast('시즌 테마는 대표자 마스터만 바꿀 수 있습니다', '대표자 마스터로 로그인해 주세요');
      return;
    }
    var next = !seasonOn, value = next ? 'xmas' : 'normal';
    seasonApply(next);
    storeSettingLocal(THEME_KEY, value);  /* 이 브라우저에도 남겨 새로고침 깜박임 방지 */
    applyAdminChrome();
    var btn = $('#admSeason');
    if (!window.KronosDB || !adminHash){
      toast(next ? '크리스마스 테마를 켰습니다' : '일반 테마로 되돌렸습니다', '이 브라우저에만 적용됩니다');
      return;
    }
    if (btn) btn.disabled = true;
    window.KronosDB.saveContent(adminHash, [{ key: THEME_KEY, value: value }]).then(function(r){
      if (btn) btn.disabled = false;
      if (r && r.ok){
        toast(next ? '크리스마스 테마를 켰습니다' : '일반 테마로 되돌렸습니다', '모든 방문자 화면에 바로 적용됩니다');
      } else {
        toast(next ? '이 브라우저에만 켰습니다' : '이 브라우저에만 껐습니다', 'DB 저장에 실패했습니다 — 잠시 후 다시 눌러 주세요');
      }
    }).catch(function(){
      if (btn) btn.disabled = false;
      toast(next ? '이 브라우저에만 켰습니다' : '이 브라우저에만 껐습니다', '연결이 끊겨 DB에 저장하지 못했습니다');
    });
  }
  /* 저장하지 않은 변경을 기준값(baseline)으로 되돌립니다. 되돌린 개수를 돌려줍니다. */
  function revertAllEdits(){
    var pending = edits().length;
    $$('[data-edit-key]').forEach(function(el){
      el.classList.remove('adm-dirty');
      var k = el.getAttribute('data-edit-key');
      if (Object.prototype.hasOwnProperty.call(baseline, k)) el.textContent = baseline[k];
    });
    return pending;
  }
  /* 관리자 로그인 직후 — 편집은 OFF(잠금) 상태로 관리자 메뉴만 엽니다. */
  function enterAdmin(){
    adminOn = true;
    editOn = false;
    adminRole = isMasterRole() ? 'master' : 'staff'; /* 모르는 값이면 가장 좁은 권한으로 */
    $$('[data-edit-key]').forEach(function(el){
      el.removeAttribute('contenteditable');
      el.removeAttribute('spellcheck');
      el.classList.remove('adm-dirty');
    });
    baseline = collectAll();
    applyAdminChrome();
    closeAdminModal();
    if (isMasterRole()){
      toast('대표자 마스터로 들어왔습니다', '문구 편집은 [✏️ 문구 편집]을 눌러야 켜집니다 — 지금은 잠깁니다');
    } else {
      toast('직원용 실무 권한으로 들어왔습니다', '회원 명단 · 대회 접수 명단 · 🎲 조편성 관리 · 문의 관리만 쓸 수 있습니다');
    }
    /* 2026-12-10 — 장부(수입·지출) 2차 잠금이 1차 로그인과 어긋나면 스스로 잠깁니다. */
    try { document.dispatchEvent(new CustomEvent('kronos:admin', { detail: { role: adminRole, on: true } })); } catch (e) {}
  }
  /* 문구 편집 모드 ON/OFF — 켤 때만 contentEditable이 붙습니다. (대표자 마스터 전용) */
  function setEditMode(on){
    if (!adminOn) return;
    if (!isMasterRole()){
      toast('직원 권한으로는 홈페이지를 편집할 수 없습니다', '대표자 마스터로 로그인해 주세요');
      return;
    }
    on = !!on;
    if (on === editOn){ applyAdminChrome(); return; }
    if (on){
      editOn = true;
      $$('[data-edit-key]').forEach(function(el){
        el.setAttribute('contenteditable', 'true');
        el.setAttribute('spellcheck', 'false');
        el.classList.remove('adm-dirty');
      });
      baseline = collectAll();
      applyAdminChrome();
      toast('문구 편집 모드를 켰습니다', '점선 문구를 클릭해 고친 뒤 [모두 저장]을 눌러 주세요');
      try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) {}
      return;
    }
    editOn = false;
    var pending = revertAllEdits();
    $$('[data-edit-key]').forEach(function(el){
      el.removeAttribute('contenteditable');
      el.removeAttribute('spellcheck');
    });
    applyAdminChrome();
    toast('문구 편집 모드를 껐습니다 — 홈페이지가 잠겼습니다',
      pending ? '저장하지 않은 변경 ' + pending + '개는 원래대로 돌렸습니다' : '');
  }
  /* 관리자 모드 완전 종료(로그아웃) — 편집 중이던 내용은 되돌립니다. */
  function exitAdmin(){
    if (!adminOn) return;
    var pending = editOn ? revertAllEdits() : 0;
    editOn = false;
    $$('[data-edit-key]').forEach(function(el){
      el.removeAttribute('contenteditable');
      el.removeAttribute('spellcheck');
      el.classList.remove('adm-dirty');
    });
    adminOn = false;
    adminHash = '';
    adminRole = '';
    applyAdminChrome();
    closeAdmData();
    closePwModal();
    toast('관리자 모드에서 나왔습니다',
      pending ? '저장하지 않은 변경 ' + pending + '개는 되돌렸습니다' : '홈페이지는 잠긴 상태입니다');
    try { document.dispatchEvent(new CustomEvent('kronos:admin', { detail: { role: '', on: false } })); } catch (e) {}
  }
  function adminErrorMessage(r){
    if (r.error === 'FORBIDDEN') return '직원용 비밀번호로는 홈페이지 문구를 저장할 수 없습니다 — 대표자 마스터로 로그인해 주세요';
    if (r.status === 401 || r.status === 403 || r.error === 'DENIED') return 'DB 저장 권한이 없습니다 — Supabase SQL 설치(supabase/setup.sql)를 확인해 주세요';
    if (r.status === 404) return 'DB 테이블이 없습니다 — Supabase SQL 설치 후 다시 시도해 주세요';
    return '잠시 후 다시 시도해 주세요';
  }
  function doSave(){
    if (!editOn || !isMasterRole()) return;
    var items = edits();
    if (!items.length){ toast('변경된 문구가 없습니다', '문구를 클릭해 수정한 뒤 저장해 주세요'); return; }
    var btn = $('#admSave');
    if (btn){ btn.disabled = true; btn.textContent = '저장 중…'; }
    saveContent(adminHash, items).then(function(r){
      if (btn){ btn.disabled = false; btn.textContent = '모두 저장'; }
      if (r.ok){
        items.forEach(function(it){ contentMap[it.key] = it.value; });
        baseline = collectAll();
        $$('[data-edit-key]').forEach(function(el){ el.classList.remove('adm-dirty'); });
        signalContent();
        toast('홈페이지 문구 ' + items.length + '개를 저장했습니다', '이제 모든 방문자에게 똑같이 보입니다');
        return;
      }
      if (r.offline){
        var local = localContent();
        items.forEach(function(it){ local[it.key] = it.value; contentMap[it.key] = it.value; });
        saveLocalContent(local);
        baseline = collectAll();
        $$('[data-edit-key]').forEach(function(el){ el.classList.remove('adm-dirty'); });
        signalContent();
        toast('DB에 연결할 수 없어 이 브라우저에만 저장했습니다', 'Supabase SQL 설치 후 [모두 저장]을 다시 눌러 주세요');
        return;
      }
      if (r.error === 'BAD_PASSWORD'){
        toast('관리자 비밀번호가 올바르지 않습니다', '다시 로그인해 주세요');
        exitAdmin();
        return;
      }
      toast('문구를 저장하지 못했습니다', adminErrorMessage(r));
    });
  }
  function openAdminModal(){
    var m = $('#admModal'), sc = $('#admScrim'), err = $('#admErr'), pw = $('#admPw');
    if (!m) return;
    if (err){ err.classList.remove('on'); err.textContent = ''; }
    if (pw) pw.value = '';
    m.classList.add('on');
    m.setAttribute('aria-hidden', 'false');
    if (sc) sc.classList.add('on');
    setTimeout(function(){ if (pw) pw.focus(); }, 140);
  }
  function closeAdminModal(){
    var m = $('#admModal'), sc = $('#admScrim');
    if (m){ m.classList.remove('on'); m.setAttribute('aria-hidden', 'true'); }
    if (sc) sc.classList.remove('on');
  }
  function adminErr(msg){
    var err = $('#admErr');
    if (!err) return;
    err.textContent = msg;
    err.classList.add('on');
  }
  function submitAdminPw(){
    var pwEl = $('#admPw'), btn = $('#admPwOk');
    var pw = pwEl ? pwEl.value : '';
    if (!pw){ adminErr('대표자 마스터 또는 직원용 비밀번호를 입력해 주세요'); return; }
    if (btn){ btn.disabled = true; btn.textContent = '확인 중…'; }
    /* 비밀번호는 브라우저에서 해시하지 않고 HTTPS 로 그대로 보냅니다.
       해시는 서버(DB, bcrypt)에서만 만들어 저장합니다. */
    adminCheck(pw).then(function(r){
      if (btn){ btn.disabled = false; btn.textContent = '관리자 모드 시작'; }
      if (!r.ok){
        if (r.error === 'LOCKED'){
          adminErr('로그인 시도가 여러 번 실패해 잠겼습니다 — ' + Math.ceil((r.retryAfter || 900) / 60) + '분 뒤 다시 시도해 주세요');
        } else if (r.offline){
          adminErr('지금은 서버에 연결할 수 없습니다 — 관리자 모드는 서버 확인이 필요합니다');
        } else if (typeof r.remaining === 'number' && r.remaining <= 3){
          adminErr('비밀번호가 올바르지 않습니다 — ' + r.remaining + '회 더 틀리면 15분 동안 잠깁니다');
        } else {
          adminErr('비밀번호가 올바르지 않습니다 — 대표자 마스터 또는 직원용 비밀번호를 입력해 주세요');
        }
        return;
      }
      adminHash = pw;
      adminSource = r.source;
      adminRole = r.role === 'staff' ? 'staff' : 'master';
      if (pwEl) pwEl.value = '';
      enterAdmin();
    }).catch(function(){
      if (btn){ btn.disabled = false; btn.textContent = '관리자 모드 시작'; }
      adminErr('관리자 모드를 열지 못했습니다 — 잠시 후 다시 시도해 주세요');
    });
  }

  function wireAdmin(){
    var open = $('#adminOpen');
    if (open) open.addEventListener('click', function(e){ e.preventDefault(); openAdminModal(); });
    var close = $('#admClose'), cancel = $('#admPwCancel'), sc = $('#admScrim');
    if (close) close.addEventListener('click', closeAdminModal);
    if (cancel) cancel.addEventListener('click', closeAdminModal);
    if (sc) sc.addEventListener('click', closeAdminModal);
    var form = $('#admPwForm');
    if (form) form.addEventListener('submit', function(e){ e.preventDefault(); submitAdminPw(); });
    var save = $('#admSave');
    if (save) save.addEventListener('click', doSave);
    var editToggle = $('#admEditToggle');
    if (editToggle) editToggle.addEventListener('click', function(){ setEditMode(!editOn); });
    var season = $('#admSeason');
    if (season) season.addEventListener('click', seasonToggle);
    var undo = $('#admUndo');
    if (undo) undo.addEventListener('click', function(){
      if (!editOn) return;
      var n = revertAllEdits();
      toast(n ? '변경 ' + n + '개를 원래대로 돌렸습니다' : '되돌릴 변경이 없습니다');
    });
    var exit = $('#admExit');
    if (exit) exit.addEventListener('click', exitAdmin);
    wireAdminData();

    document.addEventListener('input', function(e){
      var el = e.target && e.target.closest ? e.target.closest('[data-edit-key]') : null;
      if (el && editOn) markDirty(el);
    });
    document.addEventListener('keydown', function(e){
      if (!editOn) return;
      var el = e.target && e.target.closest ? e.target.closest('[data-edit-key]') : null;
      if (!el) return;
      if (e.key === 'Enter'){
        e.preventDefault();
        try { document.execCommand('insertText', false, '\n'); }
        catch (err){ el.textContent = el.textContent + '\n'; }
        markDirty(el);
      }
      if (e.key === 'Escape'){ e.preventDefault(); el.blur(); }
    });
    document.addEventListener('paste', function(e){
      if (!editOn) return;
      var el = e.target && e.target.closest ? e.target.closest('[data-edit-key]') : null;
      if (!el) return;
      e.preventDefault();
      var txt = (e.clipboardData || window.clipboardData) ? (e.clipboardData || window.clipboardData).getData('text/plain') : '';
      txt = norm(txt);
      try { document.execCommand('insertText', false, txt); }
      catch (err){ el.textContent = norm(el.textContent + ' ' + txt); }
      markDirty(el);
    });
  }

  /* ---------------- 관리자 운영 도구 · 회원 명단 / 대회 접수 명단 ---------------- */
  function aesc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
    });
  }
  function ymdNow(){
    var d = new Date(), p = function(n){ return (n < 10 ? '0' : '') + n; };
    return '' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate());
  }
  function admDate(v, withTime){
    if (!v) return '—';
    var d = new Date(v);
    if (isNaN(d.getTime())) return String(v).slice(0, 10) || '—';
    var p = function(n){ return (n < 10 ? '0' : '') + n; };
    var s = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    if (withTime) s += ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    return s;
  }
  function fmtTel(v){
    var d = digits(v);
    if (d.length === 11) return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
    if (d.length === 10) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
    return d || '—';
  }
  function csvCell(v){
    var s = String(v == null ? '' : v);
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function downloadCSV(filename, header, rows){
    var lines = [header.map(csvCell).join(',')];
    rows.forEach(function(r){ lines.push(r.map(csvCell).join(',')); });
    var blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function(){ if (a.parentNode) a.parentNode.removeChild(a); try { URL.revokeObjectURL(url); } catch (e) {} }, 1500);
  }

  var adminData = { tab: 'members', members: [], entries: [], inquiries: [], query: '', tour: '', inq: '', inqPending: 0, inqAnswered: 0, note: '', region: '' };

  function localMemberRows(){
    var m = null;
    try { m = JSON.parse(localStorage.getItem('kronos_member_v1') || 'null'); } catch (e) { m = null; }
    if (!m || !m.name) return [];
    return [{
      phone: digits(m.phone),
      name: m.name || '',
      gender: m.gender || '',
      birth: m.birth || '',
      address: m.address || '',
      address_detail: m.addressDetail || '',
      email: m.email || '',
      club: m.club || '',
      region: m.region || '',
      tier: m.level || '',
      agree_marketing: !!m.marketing,
      created_at: m.joined ? m.joined + 'T00:00:00' : ''
    }];
  }

  function admNote(html){
    adminData.note = html || '';
  }

  function openAdmData(tab){
    if (!adminOn) return;
    adminData.tab = (tab === 'entries' || tab === 'inquiries' || tab === 'grouping' || tab === 'club') ? tab : 'members';
    adminData.query = '';
    adminData.tour = '';
    adminData.inq = '';
    var se = $('#admDataSearch'); if (se) se.value = '';
    var tf = $('#admTourFilter'); if (tf) tf.value = '';
    var inf = $('#admInqFilter'); if (inf) inf.value = '';
    var m = $('#admData'), sc = $('#admDataScrim');
    if (!m) return;
    m.classList.add('on');
    m.setAttribute('aria-hidden', 'false');
    if (sc) sc.classList.add('on');
    paintAdmChrome();
    loadAdmData(adminData.tab);
  }
  function closeAdmData(){
    var m = $('#admData'), sc = $('#admDataScrim');
    if (m){ m.classList.remove('on'); m.setAttribute('aria-hidden', 'true'); }
    if (sc) sc.classList.remove('on');
    closeBankPanel();
  }
  function paintAdmChrome(){
    var tab = adminData.tab;
    var isM = tab === 'members', isI = tab === 'inquiries', isG = tab === 'grouping', isE = tab === 'entries';
    var isC = tab === 'club';
    var title = $('#admDataTitle'), sub = $('#admDataSub'), tf = $('#admTourFilter'), se = $('#admDataSearch');
    var inf = $('#admInqFilter');
    if (title) title.textContent = isM ? '회원 명단' : (isI ? '문의 관리' : (isG ? '🎲 조편성 관리' : (isC ? '⛳ 클럽 월례회 이용기록' : '대회 접수 명단')));
    if (sub) sub.textContent = isM ? 'KRONOS ADMIN · MEMBERS' : (isI ? 'KRONOS ADMIN · CUSTOMER INQUIRIES' : (isG ? 'KRONOS ADMIN · GROUPING & NOTICE' : (isC ? 'KRONOS ADMIN · CLUB MONTHLY' : 'KRONOS ADMIN · CHAMPIONSHIP ENTRIES')));
    $$('[data-adm-tab]').forEach(function(t){
      t.setAttribute('aria-selected', t.getAttribute('data-adm-tab') === adminData.tab ? 'true' : 'false');
    });
    if (tf) tf.hidden = !isE;
    if (inf) inf.hidden = !isI;
    if (se){
      se.hidden = isG;
      se.style.display = isG ? 'none' : '';
      se.placeholder = isM ? '이름 · 연락처 · 소속 검색'
        : (isI ? '이름 · 연락처 · 제목 · 문의 내용 검색'
        : (isC ? '회원명 · 연락처 · 모임명 · 모임코드 검색' : '이름 · 연락처 · 대회명 · 메모 검색'));
    }
    var bankBtn = $('#admBankMatch');
    if (bankBtn) bankBtn.hidden = !isE;
    var modal = $('#admData');
    if (modal){
      modal.classList.toggle('is-entries', isE);
      modal.classList.toggle('is-grouping', isG);
      modal.classList.toggle('is-club', isC);
    }
    var expBtn = $('#admExpire'), expHint = $('#admExpireHint');
    if (expBtn) expBtn.hidden = !isE;
    if (expHint) expHint.hidden = !isE;
    var capPanel = $('#admCapPanel');
    if (capPanel) capPanel.hidden = !isE;
    if (!isE) closeBankPanel();
    var notify = $('#admNotify');
    if (notify) notify.classList.toggle('on', isE);
    if (isE) paintNotifyPhone();
    var dl = $('#admDataDownload');
    if (dl) dl.textContent = isG ? '조편성표 엑셀(CSV)' : (isC ? '이용기록 엑셀(CSV)' : '엑셀 파일 다운로드');
    var isM = adminData.tab === 'members';
    ['#admSmsAll2', '#admSmsSel', '#admRegionFilter'].forEach(function(q){ var el = $(q); if (el) el.hidden = !isM; });
    ['#admSmsEntries', '#admSmsEntrySel'].forEach(function(q){ var el = $(q); if (el) el.hidden = !isE; });
    if (isM) smsFillRegionFilter();
    smsSyncMemberSel();
    smsSyncEntrySel();
    var noteEl = $('#admDataNote');
    if (noteEl){
      noteEl.innerHTML = adminData.note || '';
      noteEl.classList.toggle('on', !!adminData.note);
    }
  }
  function showAdmLoading(){
    var body = $('#admDataBody');
    if (body) body.innerHTML = '<div class="adm-empty">명단을 불러오는 중…</div>';
    var cnt = $('#admDataCount'); if (cnt) cnt.textContent = '—';
  }
  function loadAdmData(tab){
    showAdmLoading();
    admNote('');
    paintAdmChrome();
    if (tab === 'entries') return loadAdmEntries();
    if (tab === 'inquiries') return loadAdmInquiries();
    if (tab === 'grouping') return loadGroupingData();
    if (tab === 'club') return loadAdmClub();
    return loadAdmMembers();
  }
  function loadAdmMembers(){
    if (!adminHash) return Promise.resolve();
    return rpc('kronos_admin_list_members', { p_password: adminHash }).then(function(r){
      var d = r.data || {};
      if (r.ok && d.ok){
        adminData.members = Array.isArray(d.members) ? d.members : [];
        admNote('');
        paintAdmChrome();
        renderAdmData();
        return;
      }
      adminData.members = localMemberRows();
      if (d.error === 'DENIED'){
        admNote('<b>DB가 관리자 비밀번호를 거부했습니다.</b> 관리자 모드를 다시 열어 비밀번호를 확인해 주세요. 지금은 이 브라우저에 저장된 회원만 보입니다.');
      } else if (r.status === 404 || r.status === 400){
        admNote('<b>DB에 회원 명단 함수가 아직 없습니다.</b> Supabase SQL Editor에서 <code>supabase/add_admin_and_tournament.sql</code>을 한 번 실행하면 가입한 회원 전체가 여기에 표시됩니다. 지금은 이 브라우저에 저장된 회원만 보입니다.');
      } else if (r.offline){
        admNote('<b>회원 서버에 연결할 수 없습니다.</b> 네트워크를 확인한 뒤 다시 열어 주세요. 지금은 이 브라우저에 저장된 회원만 보입니다.');
      } else {
        admNote('<b>회원 명단을 불러오지 못했습니다.</b> 잠시 후 다시 시도해 주세요. 지금은 이 브라우저에 저장된 회원만 보입니다.');
      }
      paintAdmChrome();
      renderAdmData();
    });
  }
  function localEntries(){
    try {
      var raw = JSON.parse(localStorage.getItem('kronos_entries_v1') || 'null');
      var items = raw && Array.isArray(raw.items) ? raw.items : (Array.isArray(raw) ? raw : []);
      return items.filter(function(x){ return x && x.tournament_name; });
    } catch (e) { return []; }
  }
  function loadAdmEntries(){
    if (!adminHash) return Promise.resolve();
    return rpc('kronos_admin_list_entries', { p_password: adminHash }).then(function(r){
      var d = r.data || {};
      if (r.ok && d.ok){
        adminData.entries = (Array.isArray(d.entries) ? d.entries : []).map(normPayRow)
          .concat(localEntries().map(normPayRow));
        var refunds = Number(d.refund_pending_count || 0);
        admNote(refunds > 0
          ? '<b>환불대기 ' + refunds + '건</b> — 취소된 입금완료 접수입니다. 아래 명단에서 <b>[환불완료]</b>를 누르면 정리됩니다.'
          : '');
        paintAdmChrome();
        fillTourFilter();
        renderAdmData();
        loadAdmCap(admCap.tour || adminData.tour || '');
        return;
      }
      adminData.entries = localEntries().map(normPayRow);
      if (d.error === 'DENIED'){
        admNote('<b>DB가 관리자 비밀번호를 거부했습니다.</b> 관리자 모드를 다시 열어 비밀번호를 확인해 주세요.');
      } else if (r.status === 404 || r.status === 400){
        admNote('<b>DB에 대회 접수 명단 함수가 아직 없습니다.</b> Supabase SQL Editor에서 <code>supabase/add_admin_and_tournament.sql</code>을 한 번 실행해 주세요. 지금은 이 브라우저에 저장된 접수 내역만 보입니다.');
      } else if (r.offline){
        admNote('<b>회원 서버에 연결할 수 없습니다.</b> 네트워크를 확인한 뒤 다시 열어 주세요.');
      } else {
        admNote('<b>대회 접수 명단을 불러오지 못했습니다.</b> 잠시 후 다시 시도해 주세요.');
      }
      paintAdmChrome();
      fillTourFilter();
      renderAdmData();
      loadAdmCap(admCap.tour || adminData.tour || '');
    });
  }
  /* DB·로컬 접수 행의 입금 필드 기본값 정리 */
  function normPayRow(e){
    if (!e || typeof e !== 'object') return e;
    if (!e.payment_status) e.payment_status = 'pending';
    if (e.depositor_name == null || e.depositor_name === ''){
      var nm = String(e.member_name || ''), ph = digits(e.member_phone || '');
      e.depositor_name = nm ? (nm + (ph ? ph.slice(-4) : '')) : '';
    }
    if (e.refund_agreed == null) e.refund_agreed = false;
    return e;
  }

  /* ---------------- 문의 관리 (고객 문의 ↔ 관리자 답변) ---------------- */
  function inqNote(){
    var pend = (adminData.inquiries || []).filter(function(x){ return x.status !== 'answered'; }).length;
    adminData.inqPending = pend;
    admNote(pend > 0
      ? '<b>답변 대기 ' + pend + '건</b> — 답변을 입력하고 <b>[답변 저장]</b>을 누르면 접수자의 마이페이지 · 내 문의 내역에 바로 표시됩니다.'
      : ((adminData.inquiries || []).length ? '모든 문의에 답변을 마쳤습니다 — 접수자에게 바로 표시됩니다.' : ''));
    paintAdmChrome();
  }
  function loadAdmInquiries(){
    if (!adminHash) return Promise.resolve();
    var body = $('#admDataBody');
    if (body) body.innerHTML = '<div class="adm-empty">문의를 불러오는 중…</div>';
    return rpc('kronos_admin_list_inquiries', { p_password: adminHash }).then(function(r){
      var d = r.data || {};
      if (r.ok && d.ok){
        adminData.inquiries = Array.isArray(d.inquiries) ? d.inquiries : [];
        adminData.inqAnswered = Number(d.answered_count || 0);
        inqNote();
        renderAdmData();
        return;
      }
      adminData.inquiries = [];
      if (d.error === 'DENIED'){
        admNote('<b>DB가 관리자 비밀번호를 거부했습니다.</b> 관리자 모드를 다시 열어 비밀번호를 확인해 주세요.');
      } else if (r.status === 404 || r.status === 400){
        admNote('<b>DB에 문의 함수가 아직 없습니다.</b> Supabase SQL Editor에서 <code>supabase/add_inquiries.sql</code>을 한 번 실행해 주세요. 실행하면 홈페이지 문의 폼과 이 화면이 바로 연결됩니다.');
      } else if (r.offline){
        admNote('<b>회원 서버에 연결할 수 없습니다.</b> 네트워크를 확인한 뒤 다시 열어 주세요.');
      } else {
        admNote('<b>문의 목록을 불러오지 못했습니다.</b> 잠시 후 다시 시도해 주세요.');
      }
      paintAdmChrome();
      renderAdmData();
    });
  }
  function inqBadge(status){
    return status === 'answered'
      ? '<span class="adm-inq__st adm-inq__st--done">답변 완료</span>'
      : '<span class="adm-inq__st adm-inq__st--wait">답변 대기</span>';
  }
  function renderAdmInquiries(){
    var body = $('#admDataBody');
    if (!body) return;
    var q = norm(adminData.query).toLowerCase();
    var flt = adminData.inq || '';
    var all = adminData.inquiries || [];
    var list = all.filter(function(x){
      if (flt === 'pending' && x.status === 'answered') return false;
      if (flt === 'answered' && x.status !== 'answered') return false;
      return matchQuery(x, ['author_name', 'author_phone', 'author_email', 'title', 'content', 'category'], q);
    });
    var cnt = $('#admDataCount');
    if (cnt) cnt.textContent = list.length + '건' + (list.length !== all.length ? ' / 전체 ' + all.length + '건' : '');
    if (!list.length){
      body.innerHTML = '<div class="adm-empty"><b>' + (all.length ? '조건에 맞는 문의가 없습니다' : '아직 접수된 문의가 없습니다') + '</b>' +
        (all.length ? '상태 필터를 [전체 문의]로 바꾸거나 검색어를 지워 보세요.'
                    : '홈페이지 [고객지원 · 문의]의 문의하기 폼으로 접수된 내용이 여기에 표시됩니다.') + '</div>';
      return;
    }
    body.innerHTML = '<div class="adm-inq">' + list.map(function(x){
      var answered = x.status === 'answered';
      return '<article class="adm-inq__item' + (answered ? '' : ' is-pending') + '" data-inq-id="' + aesc(x.id) + '">' +
        '<div class="adm-inq__hd">' +
          '<span class="adm-inq__no">#' + aesc(x.id) + '</span>' +
          '<span class="adm-inq__cat">' + aesc(x.category || '기타') + '</span>' +
          (x.is_member ? '<span class="adm-inq__mem">회원</span>' : '<span class="adm-inq__guest">비회원</span>') +
          inqBadge(x.status) +
          '<span class="adm-inq__date">' + aesc(admDate(x.created_at, true)) + '</span>' +
        '</div>' +
        '<p class="adm-inq__ttl">' + aesc(x.title || '(제목 없음)') + '</p>' +
        '<div class="adm-inq__meta">' + aesc(x.author_name || '—') + ' · ' + aesc(fmtTel(x.author_phone)) +
          (x.author_email ? ' · ' + aesc(x.author_email) : '') + '</div>' +
        '<div class="adm-inq__body">' + aesc(x.content || '') + '</div>' +
        (answered && x.answer
          ? '<div class="adm-inq__ans"><b>보낸 답변' + (x.answered_at ? ' · ' + aesc(admDate(x.answered_at, true)) : '') + '</b>' + aesc(x.answer) + '</div>'
          : '') +
        '<div class="adm-inq__form">' +
          '<textarea rows="3" maxlength="4000" data-inq-answer placeholder="답변을 입력해 주세요 — 저장하면 접수자의 마이페이지 · 내 문의 내역에 바로 표시됩니다">' + aesc(x.answer || '') + '</textarea>' +
          '<div class="adm-inq__acts">' +
            '<button type="button" class="adm-inq__save" data-inq-save="' + aesc(x.id) + '">' + (answered ? '답변 수정 저장' : '답변 저장') + '</button>' +
            (answered ? '<button type="button" class="adm-inq__clear" data-inq-clear="' + aesc(x.id) + '">답변 삭제</button>' : '') +
            '<span class="adm-inq__msg" hidden></span>' +
          '</div>' +
        '</div>' +
      '</article>';
    }).join('') + '</div>';
  }
  function saveInqReply(id, answer, btn, clear){
    var card = btn && btn.closest ? btn.closest('.adm-inq__item') : null;
    var msg = card ? card.querySelector('.adm-inq__msg') : null;
    var done = function(){ if (btn) btn.disabled = false; };
    var fail = function(text){
      done();
      if (msg){ msg.hidden = false; msg.textContent = text; }
    };
    if (!adminHash){ return; }
    if (btn) btn.disabled = true;
    rpc('kronos_admin_reply_inquiry', { p_password: adminHash, p_id: Number(id), p_answer: clear ? '' : answer }).then(function(r){
      var d = r.data || {};
      if (r.ok && d.ok && d.inquiry){
        (adminData.inquiries || []).forEach(function(x){
          if (String(x.id) !== String(id)) return;
          x.status = d.inquiry.status;
          x.answer = d.inquiry.answer || '';
          x.answered_at = d.inquiry.answered_at || null;
        });
        inqNote();
        renderAdmData();
        toast(clear ? '답변을 삭제했습니다' : '답변을 저장했습니다',
          clear ? '이 문의는 다시 답변 대기로 바뀌었습니다'
                : '접수자의 마이페이지 · 내 문의 내역에 바로 표시됩니다');
        return;
      }
      if (d.error === 'DENIED'){
        fail('관리자 비밀번호가 거부되었습니다 — 다시 로그인해 주세요');
        toast('답변을 저장하지 못했습니다', 'DB가 관리자 비밀번호를 거부했습니다');
        return;
      }
      if (d.error === 'NOT_FOUND'){ fail('문의를 찾을 수 없습니다'); toast('문의를 찾을 수 없습니다', '목록을 새로 불러온 뒤 다시 시도해 주세요'); return; }
      if (r.offline || r.status === 404 || r.status === 400 || r.status === 0){
        fail('지금은 저장할 수 없습니다 (연결·SQL 설치 확인)');
        toast('답변을 저장하지 못했습니다', 'supabase/add_inquiries.sql 설치와 네트워크를 확인해 주세요');
        return;
      }
      fail('저장하지 못했습니다');
      toast('답변을 저장하지 못했습니다', '잠시 후 다시 시도해 주세요');
    }).catch(function(){ fail('저장하지 못했습니다'); toast('답변을 저장하지 못했습니다', '잠시 후 다시 시도해 주세요'); });
  }

  function payBadgeOf(status){
    var map = {
      pending:        ['pay-badge--pending',  '입금대기'],
      paid:           ['pay-badge--paid',     '입금완료'],
      refund_pending: ['pay-badge--refund',   '환불대기'],
      refunded:       ['pay-badge--refunded', '환불완료'],
      auto_cancelled: ['pay-badge--auto',     '미입금 자동취소']
    };
    var m = map[status] || map.pending;
    return '<span class="pay-badge ' + m[0] + '">' + m[1] + '</span>';
  }
  function wonKrw(n){
    if (n === null || n === undefined || n === '' || isNaN(Number(n))) return '—';
    var s = String(Math.round(Number(n))), out = '';
    for (var i = 0; i < s.length; i++){
      if (i && (s.length - i) % 3 === 0) out += ',';
      out += s[i];
    }
    return out + '원';
  }

  /* ---------------- 취소·환불 알림 받을 연락처 (kronos_site_content · admin.notify_phone) ---------------- */
  var NOTIFY_KEY = 'admin.notify_phone', NOTIFY_DEFAULT = '010-3803-1110';
  function prettyTel(v){
    var d = digits(v);
    if (d.length === 11) return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
    if (d.length === 10) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
    return String(v || '').trim();
  }
  function contentMapRef(){
    try { return (window.KronosDB && window.KronosDB.getContent) ? window.KronosDB.getContent() : null; } catch (e) { return null; }
  }
  function notifyPhoneNow(){
    var map = contentMapRef(), v = map ? map[NOTIFY_KEY] : '';
    if (v == null || String(v).trim() === ''){
      try {
        var ls = JSON.parse(localStorage.getItem('kronos_site_content_v1') || '{}');
        if (ls && ls[NOTIFY_KEY]) v = ls[NOTIFY_KEY];
      } catch (e) {}
    }
    return prettyTel(v || NOTIFY_DEFAULT);
  }
  function paintNotifyPhone(){
    var el = $('#admNotifyPhone');
    if (el) el.value = notifyPhoneNow();
  }
  function storeNotifyLocal(pretty){
    var map = contentMapRef();
    if (map) map[NOTIFY_KEY] = pretty;
    try {
      var ls = JSON.parse(localStorage.getItem('kronos_site_content_v1') || '{}');
      if (!ls || typeof ls !== 'object') ls = {};
      ls[NOTIFY_KEY] = pretty;
      localStorage.setItem('kronos_site_content_v1', JSON.stringify(ls));
    } catch (e) {}
  }
  function saveNotifyPhone(){
    var el = $('#admNotifyPhone'), btn = $('#admNotifySave');
    var d = digits(el ? el.value : '');
    if (d.length < 9 || d.length > 11){
      toast('연락처를 확인해 주세요', '예: 010-3803-1110');
      if (el) el.focus();
      return;
    }
    var pretty = prettyTel(d);
    if (el) el.value = pretty;
    if (btn){ btn.disabled = true; btn.textContent = '저장 중…'; }
    var done = function(){ if (btn){ btn.disabled = false; btn.textContent = '저장'; } };

    if (!window.KronosDB || !window.KronosDB.saveContent || !adminHash){
      storeNotifyLocal(pretty);
      done();
      toast('연락처를 이 브라우저에 저장했습니다', pretty + ' · 관리자 로그인 후 다시 저장해 주세요');
      return;
    }
    window.KronosDB.saveContent(adminHash, [{ key: NOTIFY_KEY, value: pretty }]).then(function(res){
      done();
      storeNotifyLocal(pretty);
      if (res && res.ok){
        toast('취소·환불 알림 연락처를 저장했습니다', pretty + ' · 모든 방문자에게 공유되는 설정(kronos_site_content)');
        return;
      }
      if (res && res.error === 'BAD_PASSWORD'){
        admNote('<b>DB가 관리자 비밀번호를 거부했습니다.</b> 관리자 모드를 다시 열어 연락처를 저장해 주세요.');
        paintAdmChrome();
        return;
      }
      if (res && res.offline){
        toast('지금은 서버에 저장하지 못했습니다', pretty + ' · 이 브라우저에만 저장했습니다');
        return;
      }
      toast('연락처를 서버에 저장하지 못했습니다', pretty + ' · 이 브라우저에만 저장했습니다');
    }).catch(function(){
      done();
      storeNotifyLocal(pretty);
      toast('연락처를 서버에 저장하지 못했습니다', pretty + ' · 이 브라우저에만 저장했습니다');
    });
  }
  function fillTourFilter(){
    var tf = $('#admTourFilter');
    if (!tf) return;
    var names = [], seen = {};
    adminData.entries.forEach(function(e){
      var n = String(e.tournament_name || '').trim();
      if (n && !seen[n]){ seen[n] = 1; names.push(n); }
    });
    tf.innerHTML = '<option value="">전체 대회 (' + adminData.entries.length + '건)</option>' + names.map(function(n){
      return '<option value="' + aesc(n) + '">' + aesc(n) + '</option>';
    }).join('');
    tf.value = adminData.tour || '';
  }

  /* ---------------- 📅 일차별 정원 현황 · 설정 -------------
     대회 접수 명단 탭 위쪽 패널에서 일차 수(7일·10일 등)·날짜명·정원을 직접 고칩니다.
     · 서버(kronos_entry_day_counts)에 등록된 일차가 있으면 현재/정원을 그대로 보여 주고,
     · 아직 없으면 7일 기본 틀(각 750명)을 보여 주어 바로 저장할 수 있게 합니다. */
  var admCap = { tour: '', days: [], source: 'default', loaded: false };
  var CAP_DEFAULT_COUNT = 7, CAP_DEFAULT_CAP = 750;
  function capDefaultDays(){
    var out = [], i;
    for (i = 1; i <= CAP_DEFAULT_COUNT; i++){
      out.push({ day_label: i + '일차', play_date: i + '일차', capacity: CAP_DEFAULT_CAP,
                 is_open: true, sort_order: i, current_count: 0, remaining: CAP_DEFAULT_CAP });
    }
    return out;
  }
  function capTourNames(){
    var names = [], seen = {};
    var push = function(n){
      n = norm(n);
      if (!n || seen[n]) return;
      seen[n] = 1; names.push(n);
    };
    (adminData.entries || []).forEach(function(e){ push(e.tournament_name); });
    $$('[data-tour-card] h3').forEach(function(h){ push(h.textContent); });
    if (!names.length && admCap.tour) push(admCap.tour);
    return names;
  }
  function capNum(v){
    var only = String(v == null ? '' : v).replace(/[^0-9]/g, '');
    if (!only) return CAP_DEFAULT_CAP;
    var n = Number(only);
    if (!isFinite(n) || n <= 0) return 1;
    return Math.max(1, Math.min(100000, Math.floor(n)));
  }
  function capSumText(){
    var list = $('#admCapList'), sum = $('#admCapSum');
    if (!list || !sum) return;
    var rows = list.querySelectorAll('[data-cap-row]');
    if (!rows.length){ sum.textContent = '등록된 일차가 없습니다'; return; }
    var capTotal = 0;
    Array.prototype.forEach.call(rows, function(row){
      var el = row.querySelector('[data-cap="capacity"]');
      capTotal += capNum(el ? el.value : '');
    });
    var usedTotal = 0;
    Array.prototype.forEach.call(rows, function(row){
      var el = row.querySelector('.adm-cap__now');
      var m = el ? /^(\d+)/.exec(norm(el.textContent)) : null;
      if (m) usedTotal += Number(m[1]);
    });
    sum.textContent = rows.length + '개 일차 · 정원 ' + capTotal.toLocaleString('ko-KR') + '명 · 접수 ' + usedTotal.toLocaleString('ko-KR') + '명' +
      (admCap.source === 'default' ? ' · 기본 7일 틀(저장 전)' : '');
  }
  function renderAdmCap(){
    var list = $('#admCapList');
    if (!list) return;
    var days = admCap.days || [];
    list.innerHTML = days.map(function(d, i){
      var cap = Number(d.capacity) || CAP_DEFAULT_CAP;
      var now = Number(d.current_count) || 0;
      var full = !d.is_open || now >= cap;
      return '<div class="adm-cap__row" data-cap-row="' + i + '">' +
        '<span class="adm-cap__no">' + (i + 1) + '</span>' +
        '<input type="text" class="adm-cap__label" data-cap="day_label" maxlength="40" value="' + aesc(d.day_label || '') + '" aria-label="' + (i + 1) + '번째 일차 이름" placeholder="1일차" />' +
        '<input type="text" class="adm-cap__date" data-cap="play_date" maxlength="80" value="' + aesc(d.play_date || '') + '" aria-label="' + (i + 1) + '번째 일차 날짜" placeholder="예: 1일차 (일정 추후 공지) 또는 2027-04-17" />' +
        '<input type="number" class="adm-cap__cap" data-cap="capacity" min="1" max="100000" step="10" value="' + cap + '" aria-label="' + (i + 1) + '번째 일차 정원" />' +
        '<label class="adm-cap__open"><input type="checkbox" data-cap="is_open"' + (d.is_open ? ' checked' : '') + ' /> 접수중</label>' +
        '<span class="adm-cap__now' + (full ? ' is-full' : '') + '">' + now + ' / ' + cap + '명</span>' +
        '<button type="button" class="adm-cap__del" data-cap-del="' + i + '" aria-label="' + (i + 1) + '번째 일차 지우기">✕</button>' +
      '</div>';
    }).join('');
    if (!days.length){
      list.innerHTML = '<p class="adm-cap__msg">등록된 일차가 없습니다. [＋ 일차 추가]로 1일차부터 만들어 주세요.</p>';
    }
    try { list.scrollTop = 0; } catch (e) {}
    capSumText();
  }
  function loadAdmCap(tour){
    var sel = $('#admCapTour');
    var names = capTourNames();
    if (sel){
      sel.innerHTML = names.map(function(n){ return '<option value="' + aesc(n) + '">' + aesc(n) + '</option>'; }).join('');
      if (!tour) tour = (adminData.tour && names.indexOf(adminData.tour) > -1) ? adminData.tour : (admCap.tour || names[0] || '');
      if (tour && names.indexOf(tour) < 0){ sel.innerHTML += '<option value="' + aesc(tour) + '">' + aesc(tour) + '</option>'; }
      sel.value = tour || '';
    }
    admCap.tour = tour || '';
    var msg = $('#admCapMsg'); if (msg) msg.textContent = '';
    if (!adminHash || !admCap.tour){
      admCap.days = capDefaultDays();
      admCap.source = 'default';
      renderAdmCap();
      return Promise.resolve();
    }
    var reqTour = admCap.tour;
    return rpc('kronos_entry_day_counts', { p_tournament_name: reqTour }).then(function(r){
      if (reqTour !== admCap.tour) return;
      var list = (r && r.ok && Array.isArray(r.data)) ? r.data : [];
      if (list.length){
        admCap.days = list.map(function(d, i){
          var cap = Number(d.capacity) || CAP_DEFAULT_CAP;
          return {
            day_label: String(d.day_label || ((i + 1) + '일차')),
            play_date: String(d.play_date || d.day_label || ''),
            capacity: cap,
            is_open: d.is_open !== false,
            sort_order: Number(d.sort_order) || (i + 1),
            current_count: Number(d.current_count) || 0,
            remaining: (d.remaining == null ? Math.max(0, cap - (Number(d.current_count) || 0)) : Number(d.remaining))
          };
        });
        admCap.days.sort(function(a, b){ return (a.sort_order - b.sort_order); });
        admCap.source = 'server';
      } else {
        admCap.days = capDefaultDays();
        admCap.source = 'default';
      }
      renderAdmCap();
    }).catch(function(){
      admCap.days = capDefaultDays();
      admCap.source = 'default';
      renderAdmCap();
    });
  }
  function readAdmCap(){
    var rows = $$('#admCapList [data-cap-row]');
    var out = [];
    rows.forEach(function(row, i){
      var val = function(k){
        var el = row.querySelector('[data-cap="' + k + '"]');
        return el ? el.value : '';
      };
      var label = norm(val('day_label'));
      if (!label) return;
      var pdate = norm(val('play_date')) || label;
      var openEl = row.querySelector('[data-cap="is_open"]');
      out.push({
        day_label: label,
        play_date: pdate,
        capacity: capNum(val('capacity')),
        is_open: !openEl || openEl.checked,
        sort_order: i + 1
      });
    });
    return out;
  }
  function addAdmCapRow(){
    var days = readAdmCap();
    var n = days.length + 1;
    days.push({ day_label: n + '일차', play_date: n + '일차', capacity: CAP_DEFAULT_CAP,
                is_open: true, sort_order: n, current_count: 0 });
    admCap.days = days;
    renderAdmCap();
    var list = $('#admCapList');
    var rows = list ? list.querySelectorAll('[data-cap-row]') : [];
    if (rows.length){
      try { rows[rows.length - 1].scrollIntoView({ block: 'nearest' }); } catch (e) {}
      var input = rows[rows.length - 1].querySelector('[data-cap="day_label"]');
      if (input){ try { input.focus(); } catch (e) {} }
    }
  }
  function saveAdmCap(){
    if (!adminHash) return;
    var tour = admCap.tour;
    if (!tour){ toast('대회를 먼저 골라 주세요', '대회 접수 명단에 대회가 있어야 일차를 저장할 수 있습니다'); return; }
    var days = readAdmCap();
    if (!days.length){ toast('일차를 한 개 이상 만들어 주세요', '예: 1일차 · 정원 750명'); return; }
    var btn = $('#admCapSave'), msg = $('#admCapMsg');
    if (btn){ btn.disabled = true; btn.textContent = '저장 중…'; }
    var done = function(){ if (btn){ btn.disabled = false; btn.textContent = '일차 · 정원 저장'; } };
    rpc('kronos_admin_save_tournament_days', { p_password: adminHash, p_tournament_name: tour, p_days: days }).then(function(r){
      done();
      var d = r.data || {};
      if (r.ok && d.ok){
        var saved = Array.isArray(d.days) ? d.days.length : days.length;
        toast('일차별 정원을 저장했습니다', saved + '개 일차 · ' + tour);
        admCap.source = 'server';
        loadAdmCap(tour).then(function(){
          var m2 = $('#admCapMsg');
          if (m2) m2.textContent = '저장 완료 · ' + saved + '개 일차';
        });
        if (typeof fillTourFilter === 'function') fillTourFilter();
        return;
      }
      if (d.error === 'DENIED'){
        if (msg) msg.textContent = '관리자 비밀번호가 거부되었습니다';
        admNote('<b>DB가 관리자 비밀번호를 거부했습니다.</b> 관리자 모드를 다시 열어 확인해 주세요.');
        paintAdmChrome();
        return;
      }
      if (r.status === 404 || r.status === 400){
        if (msg) msg.textContent = 'DB에 일차·정원 함수가 없습니다';
        admNote('<b>DB에 일차별 정원 함수가 아직 없습니다.</b> Supabase SQL Editor에서 <code>supabase/add_tournament_capacity.sql</code>을 실행해 주세요.');
        paintAdmChrome();
        toast('일차·정원을 저장하지 못했습니다', 'add_tournament_capacity.sql 설치가 필요합니다');
        return;
      }
      if (msg) msg.textContent = r.offline ? '서버에 연결할 수 없습니다' : '저장하지 못했습니다';
      toast('일차·정원을 저장하지 못했습니다', r.offline ? '네트워크 연결을 확인해 주세요' : '잠시 후 다시 시도해 주세요');
    }).catch(function(){
      done();
      if (msg) msg.textContent = '저장하지 못했습니다';
      toast('일차·정원을 저장하지 못했습니다', '잠시 후 다시 시도해 주세요');
    });
  }
  function wireAdmCap(){
    var toggle = $('#admCapToggle'), body = $('#admCapBody');
    if (toggle && body) toggle.addEventListener('click', function(){
      var open = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', open ? 'false' : 'true');
      body.hidden = open;
      if (!open && !admCap.tour) loadAdmCap('');
    });
    var sel = $('#admCapTour');
    if (sel) sel.addEventListener('change', function(){ loadAdmCap(sel.value); });
    var addBtn = $('#admCapAdd');
    if (addBtn) addBtn.addEventListener('click', addAdmCapRow);
    var saveBtn = $('#admCapSave');
    if (saveBtn) saveBtn.addEventListener('click', saveAdmCap);
    var list = $('#admCapList');
    if (list){
      list.addEventListener('click', function(e){
        var b = e.target.closest ? e.target.closest('[data-cap-del]') : null;
        if (!b) return;
        var row = b.closest ? b.closest('[data-cap-row]') : null;
        if (row && row.parentNode) row.parentNode.removeChild(row);
        Array.prototype.forEach.call(list.querySelectorAll('[data-cap-row]'), function(r2, i){
          var no = r2.querySelector('.adm-cap__no');
          if (no) no.textContent = String(i + 1);
        });
        capSumText();
      });
      list.addEventListener('input', function(e){
        var t = e.target;
        if (!t || t.getAttribute('data-cap') !== 'capacity') return;
        var row = t.closest ? t.closest('[data-cap-row]') : null;
        var nowEl = row ? row.querySelector('.adm-cap__now') : null;
        if (!nowEl) return;
        var m = /^(\d+)/.exec(norm(nowEl.textContent));
        var now = m ? Number(m[1]) : 0;
        var cap = capNum(t.value);
        var openEl = row.querySelector('[data-cap="is_open"]');
        nowEl.textContent = now + ' / ' + cap + '명';
        nowEl.classList.toggle('is-full', (!openEl || openEl.checked) ? (now >= cap) : true);
        capSumText();
      });
      list.addEventListener('change', function(e){
        var t = e.target;
        if (t && t.getAttribute('data-cap') === 'is_open') capSumText();
      });
    }
  }
  function matchQuery(row, keys, q){
    if (!q) return true;
    return keys.some(function(k){ return String(row[k] == null ? '' : row[k]).toLowerCase().indexOf(q) > -1; });
  }
  function renderAdmData(){
    var body = $('#admDataBody');
    if (!body) return;
    var q = norm(adminData.query).toLowerCase();
    var cnt = $('#admDataCount');
    if (adminData.tab === 'grouping'){ renderGrouping(); return; }
    if (adminData.tab === 'club'){ renderAdmClub(); return; }
    if (adminData.tab === 'inquiries'){ renderAdmInquiries(); return; }
    if (adminData.tab === 'members'){
      var all = adminData.members || [];
      var regionF = norm(adminData.region || '');
      var rows = all.filter(function(m){
        if (regionF && norm(m.region || '') !== regionF) return false;
        return matchQuery(m, ['name','phone','club','region','email'], q);
      });
      if (cnt) cnt.textContent = rows.length + '명' + (rows.length !== all.length ? ' / 전체 ' + all.length + '명' : '');
      if (!rows.length){
        body.innerHTML = '<div class="adm-empty"><b>표시할 회원이 없습니다</b>' +
          (all.length ? '검색어를 지우거나 다른 이름으로 찾아 보세요.' : '아직 가입한 회원이 없습니다. (또는 회원 명단 함수 SQL을 아직 설치하지 않았습니다)') +
          '</div>';
        return;
      }
      body.innerHTML = '<table class="adm-table adm-table--members"><colgroup>' +
        [34,38,60,96,34,78,165,95,145,90,52,82,44,78].map(function(w){ return '<col style="width:' + w + 'px" />'; }).join('') +
        '</colgroup><thead><tr>' +
        '<th><input type="checkbox" id="admCkAll" aria-label="이 목록 전체 선택" title="이 목록 전체 선택"></th>' +
        ['번호','이름','연락처','성별','생년월일','기본주소','상세주소','이메일','소속클럽','거주지역','등급','마케팅','가입일'].map(function(h){ return '<th>' + h + '</th>'; }).join('') +
        '</tr></thead><tbody>' + rows.map(function(m, i){
          var ph = smsDigits(m.phone);
          var onM = !!smsMemberSel[ph];
          return '<tr' + (onM ? ' class="is-sel"' : '') + '>' +
            '<td class="adm-ck-td"><input type="checkbox" class="adm-ck" data-phone="' + aesc(ph) + '"' + (onM ? ' checked' : '') + (smsValidPhone(ph) ? '' : ' disabled title="휴대폰 번호가 없습니다"') + ' aria-label="' + aesc(m.name || '') + ' 선택"></td>' +
            '<td class="num">' + (i + 1) + '</td>' +
            '<td><b>' + aesc(m.name) + '</b></td>' +
            '<td>' + aesc(fmtTel(m.phone)) + '</td>' +
            '<td>' + aesc(m.gender || '—') + '</td>' +
            '<td>' + aesc(m.birth || '—') + '</td>' +
            '<td class="wrap">' + aesc(m.address || '—') + '</td>' +
            '<td class="wrap">' + aesc(m.address_detail || '—') + '</td>' +
            '<td class="mail">' + aesc(m.email || '—') + '</td>' +
            '<td>' + aesc(m.club || '—') + '</td>' +
            '<td>' + aesc(m.region || '—') + '</td>' +
            '<td>' + aesc(m.tier || '—') + '</td>' +
            '<td>' + (m.agree_marketing ? '동의' : '미동의') + '</td>' +
            '<td>' + aesc(admDate(m.created_at)) + '</td>' +
          '</tr>';
        }).join('') + '</tbody></table>';
      var allCk = $('#admCkAll');
      if (allCk){
        allCk.checked = rows.length > 0 && rows.every(function(m){ return smsMemberSel[smsDigits(m.phone)]; });
        allCk.addEventListener('change', function(){
          $$('#admDataBody .adm-ck').forEach(function(ck){
            if (ck.disabled) return;
            ck.checked = allCk.checked;
            var tr = ck.closest ? ck.closest('tr') : null;
            if (tr) tr.classList.toggle('is-sel', allCk.checked);
            var ph = ck.getAttribute('data-phone');
            if (allCk.checked) smsMemberSel[ph] = true; else delete smsMemberSel[ph];
          });
          smsSyncMemberSel();
        });
      }
      $$('#admDataBody .adm-ck').forEach(function(ck){
        ck.addEventListener('change', function(){
          var ph = ck.getAttribute('data-phone');
          if (ck.checked) smsMemberSel[ph] = true; else delete smsMemberSel[ph];
          var tr = ck.closest ? ck.closest('tr') : null;
          if (tr) tr.classList.toggle('is-sel', ck.checked);
          smsSyncMemberSel();
        });
      });
      smsSyncMemberSel();
      return;
    }

    var ea = adminData.entries || [];
    var er = ea.filter(function(e){
      if (adminData.tour && String(e.tournament_name || '') !== adminData.tour) return false;
      return matchQuery(e, ['member_name','member_phone','member_club','tournament_name','division','category','play_date','depositor_name','memo'], q);
    });
    if (cnt) cnt.textContent = er.length + '건' + (er.length !== ea.length ? ' / 전체 ' + ea.length + '건' : '');
    if (!er.length){
      body.innerHTML = '<div class="adm-empty"><b>표시할 접수 내역이 없습니다</b>' +
        (ea.length ? '대회 필터나 검색어를 바꿔 보세요.' : '아직 접수한 회원이 없습니다. (또는 접수 명단 함수 SQL을 아직 설치하지 않았습니다)') +
        '</div>';
      return;
    }
    body.innerHTML = '<table class="adm-table adm-table--entries"><thead><tr>' +
      '<th><input type="checkbox" id="admEntryCkAll" aria-label="이 목록 전체 선택" title="이 목록 전체 선택"></th>' +
      ['접수번호','대회명','부문','종목','참가 일차','이름','연락처','소속클럽','메모','입금자명','참가비','입금·환불','처리','입금확인','접수상태','접수일'].map(function(h){ return '<th>' + h + '</th>'; }).join('') +
      '</tr></thead><tbody>' + er.map(function(e){
        var off = String(e.id).indexOf('local-') === 0;
        var pay = e.payment_status || 'pending';
        var canceled = e.status === '취소';
        var memo = String(e.memo == null ? '' : e.memo).replace(/\r\n?/g, '\n').trim();
        var memoLong = memo.length > 60 || memo.indexOf('\n') > -1;
        var act;
        if (canceled && pay === 'refund_pending'){
          act = '<button type="button" class="adm-pay__btn adm-pay__btn--back" data-pay-toggle="' + aesc(e.id) + '" data-pay-next="refunded">환불완료</button>';
        } else if (canceled){
          act = '<span style="color:#5F6B7C">—</span>';
        } else if (pay === 'pending'){
          act = '<button type="button" class="adm-pay__btn" data-pay-toggle="' + aesc(e.id) + '" data-pay-next="paid">입금확인</button>';
        } else if (pay === 'paid'){
          act = '<button type="button" class="adm-pay__btn adm-pay__btn--back" data-pay-toggle="' + aesc(e.id) + '" data-pay-next="pending">대기전환</button>';
        } else {
          act = '<span style="color:#5F6B7C">—</span>';
        }
        var paidAt = pay === 'refunded' ? (e.refunded_at || e.paid_at) : e.paid_at;
        var ekey = String(e.id);
        var onE = !!smsEntrySel[ekey];
        return '<tr' + (onE ? ' class="is-sel"' : '') + '>' +
          '<td class="adm-ck-td"><input type="checkbox" class="adm-ck adm-ck--entry" data-entry="' + aesc(ekey) + '"' + (onE ? ' checked' : '') + ' aria-label="' + aesc(e.member_name || '') + ' 선택"></td>' +
          '<td class="num">' + (off ? '—' : aesc(e.id)) + '</td>' +
          '<td class="tour"><b>' + aesc(e.tournament_name || '—') + '</b></td>' +
          '<td>' + aesc(e.division || '—') + '</td>' +
          '<td>' + aesc(e.category || '—') + '</td>' +
          '<td class="adm-day">' + aesc(e.play_date || '—') + '</td>' +
          '<td>' + aesc(e.member_name || '—') + '</td>' +
          '<td>' + aesc(fmtTel(e.member_phone)) + '</td>' +
          '<td>' + aesc(e.member_club || '—') + '</td>' +
          '<td class="adm-memo">' + (memo
            ? '<div class="adm-memo__txt" title="' + aesc(memo) + '">' + aesc(memo) + '</div>' +
              (memoLong ? '<button type="button" class="adm-memo__more" data-memo-toggle aria-expanded="false">더보기</button>' : '')
            : '<span class="adm-memo__none">—</span>') + '</td>' +
          '<td class="adm-dep">' + aesc(e.depositor_name || '—') + '</td>' +
          '<td class="adm-fee">' + (e.entry_fee == null ? '—' : aesc(wonKrw(e.entry_fee))) + '</td>' +
          '<td>' + payBadgeOf(pay) + '</td>' +
          '<td>' + act + '</td>' +
          '<td>' + aesc(paidAt ? admDate(paidAt, true) : '—') + '</td>' +
          '<td><span class="st' + (canceled ? ' st--cancel' : '') + '">' + aesc(e.status || '접수완료') + '</span>' + (off ? ' <small style="color:#5F6B7C">(이 브라우저)</small>' : '') + '</td>' +
          '<td>' + aesc(admDate(e.created_at, true)) + '</td>' +
        '</tr>';
      }).join('') + '</tbody></table>';
    var eCkAll = $('#admEntryCkAll');
    if (eCkAll){
      eCkAll.checked = er.length > 0 && er.every(function(e){ return smsEntrySel[String(e.id)]; });
      eCkAll.addEventListener('change', function(){
        $$('#admDataBody .adm-ck--entry').forEach(function(ck){
          ck.checked = eCkAll.checked;
          var tr = ck.closest ? ck.closest('tr') : null;
          if (tr) tr.classList.toggle('is-sel', eCkAll.checked);
          var id = ck.getAttribute('data-entry');
          if (eCkAll.checked) smsEntrySel[id] = true; else delete smsEntrySel[id];
        });
        smsSyncEntrySel();
      });
    }
    $$('#admDataBody .adm-ck--entry').forEach(function(ck){
      ck.addEventListener('change', function(){
        var id = ck.getAttribute('data-entry');
        if (ck.checked) smsEntrySel[id] = true; else delete smsEntrySel[id];
        var tr = ck.closest ? ck.closest('tr') : null;
        if (tr) tr.classList.toggle('is-sel', ck.checked);
        smsSyncEntrySel();
      });
    });
    smsSyncEntrySel();
  }
  function admDownload(){
    if (adminData.tab === 'grouping'){ grpDownloadCsv(); return; }
    if (adminData.tab === 'club'){ clubAdmCsv(); return; }
    if (adminData.tab === 'inquiries'){
      var iq = adminData.inquiries || [];
      if (!iq.length){ toast('내려받을 문의가 없습니다', '문의 목록을 불러온 뒤 다시 시도해 주세요'); return; }
      var irows = iq.map(function(x){
        return [x.id, admDate(x.created_at, true), x.author_name || '', fmtTel(x.author_phone),
                x.author_email || '', x.category || '', x.title || '', x.content || '',
                x.status === 'answered' ? '답변완료' : '답변대기', x.answer || '',
                x.answered_at ? admDate(x.answered_at, true) : ''];
      });
      downloadCSV('크로노스_문의_' + ymdNow() + '.csv',
        ['번호','접수일시','이름','연락처','이메일','유형','제목','문의내용','상태','답변','답변일시'], irows);
      toast('문의 ' + irows.length + '건을 엑셀(CSV)로 내려받았습니다', 'UTF-8 BOM 포함 — 엑셀에서 한글이 깨지지 않습니다');
      return;
    }
    if (adminData.tab === 'members'){
      var ms = adminData.members || [];
      if (!ms.length){ toast('내려받을 회원이 없습니다', '명단을 불러온 뒤 다시 시도해 주세요'); return; }
      var rows = ms.map(function(m, i){
        return [i + 1, m.name || '', fmtTel(m.phone), m.gender || '', m.birth || '',
                m.address || '', m.address_detail || '', m.email || '', m.club || '',
                m.region || '', m.tier || '', m.agree_marketing ? '동의' : '미동의', admDate(m.created_at)];
      });
      downloadCSV('크로노스_회원명단_' + ymdNow() + '.csv',
        ['번호','이름','연락처','성별','생년월일','기본주소','상세주소','이메일','소속클럽','거주지역','등급','마케팅동의','가입일'], rows);
      toast('회원 명단 ' + rows.length + '명을 엑셀(CSV)로 내려받았습니다', 'UTF-8 BOM 포함 — 엑셀에서 한글이 깨지지 않습니다');
      return;
    }
    var es = adminData.entries || [];
    if (!es.length){ toast('내려받을 접수 내역이 없습니다', '접수 명단을 불러온 뒤 다시 시도해 주세요'); return; }
    var payLabel = { pending: '입금대기', paid: '입금완료', refund_pending: '환불대기', refunded: '환불완료', auto_cancelled: '미입금 자동취소' };
    var erows = es.map(function(e){
      var pay = e.payment_status || 'pending';
      var stamp = pay === 'refunded' ? (e.refunded_at || e.paid_at) : e.paid_at;
      return [String(e.id).indexOf('local-') === 0 ? '' : e.id, e.tournament_name || '',
              e.tournament_date || '', e.division || '', e.category || '',
              e.play_date || '',
              e.member_name || '', fmtTel(e.member_phone), e.member_club || '',
              String(e.memo || '').replace(/\r\n?/g, '\n').trim(),
              e.depositor_name || '', e.entry_fee == null ? '' : e.entry_fee,
              payLabel[pay] || pay, stamp ? admDate(stamp, true) : '',
              e.refund_agreed ? '동의' : '미동의',
              e.status || '접수완료', admDate(e.created_at, true),
              e.cancelled_at ? admDate(e.cancelled_at, true) : ''];
    });
    downloadCSV('크로노스_대회접수명단_' + ymdNow() + '.csv',
      ['접수번호','대회명','대회일','부문','종목','참가 일차','이름','연락처','소속클럽','메모','입금자명','참가비','입금·환불상태','입금확인일시','환불규정동의','접수상태','접수일','취소일'], erows);
    toast('대회 접수 명단 ' + erows.length + '건을 엑셀(CSV)로 내려받았습니다', 'UTF-8 BOM 포함 — 엑셀에서 한글이 깨지지 않습니다');
  }

  /* ---------------- 입금확인 · 대기전환 · 환불완료 ---------------- */
  function findAdmEntry(id){
    var found = null;
    (adminData.entries || []).forEach(function(e){ if (!found && String(e.id) === String(id)) found = e; });
    return found;
  }
  function markLocalEntry(id, status){
    try {
      var raw = JSON.parse(localStorage.getItem('kronos_entries_v1') || 'null');
      var items = raw && Array.isArray(raw.items) ? raw.items : (Array.isArray(raw) ? raw : []);
      var hit = null;
      items.forEach(function(x){
        if (String(x.id) !== String(id)) return;
        x.payment_status = status;
        if (status === 'paid') x.paid_at = new Date().toISOString();
        if (status === 'pending') x.paid_at = null;
        if (status === 'refunded') x.refunded_at = new Date().toISOString();
        hit = x;
      });
      if (hit) localStorage.setItem('kronos_entries_v1', JSON.stringify({ v: 1, items: items }));
      return hit;
    } catch (e) { return null; }
  }
  function setEntryPayment(id, status, btn){
    var payLabel = { pending: '입금대기', paid: '입금완료', refund_pending: '환불대기', refunded: '환불완료' };
    var entry = findAdmEntry(id);
    if (btn){ btn.disabled = true; btn.textContent = '처리 중…'; }
    var restore = function(){ if (btn){ btn.disabled = false; btn.textContent = (entry && entry.status === '취소') ? '환불완료' : (status === 'paid' ? '입금확인' : '대기전환'); } };

    if (String(id).indexOf('local-') === 0){
      var hit = markLocalEntry(id, status);
      if (hit){
        if (entry){ entry.payment_status = status; }
        renderAdmData();
        toast('이 브라우저 접수 건을 ' + (payLabel[status] || status) + '(으)로 바꿨습니다', 'DB에 저장된 접수는 아닙니다');
      }
      return;
    }
    if (!adminHash){ restore(); return; }

    rpc('kronos_admin_set_entry_payment', { p_password: adminHash, p_entry_id: Number(id), p_status: status }).then(function(r){
      var d = r.data || {};
      if (r.ok && d.ok){
        if (entry){
          entry.payment_status = status;
          if (d.entry){
            entry.paid_at = d.entry.paid_at;
            entry.refunded_at = d.entry.refunded_at;
          } else if (status === 'paid'){
            entry.paid_at = new Date().toISOString();
          }
        }
        renderAdmData();
        toast((entry ? entry.member_name + ' 님' : '접수') + ' — ' + (payLabel[status] || status), status === 'refunded' ? '환불 처리 완료로 기록했습니다' : '');
        return;
      }
      restore();
      if (d.error === 'DENIED'){
        admNote('<b>DB가 관리자 비밀번호를 거부했습니다.</b> 관리자 모드를 다시 열어 확인해 주세요.');
        paintAdmChrome();
        return;
      }
      if (d.error === 'CANCELED'){ toast('취소된 접수는 입금 처리할 수 없습니다', '환불완료로 정리해 주세요'); return; }
      if (d.error === 'NOT_FOUND'){ toast('찾을 수 없는 접수입니다', '명단을 다시 불러온 뒤 시도해 주세요'); return; }
      if (r.status === 404 || r.status === 400){
        admNote('<b>DB에 입금·환불 처리 함수가 아직 없습니다.</b> Supabase SQL Editor에서 <code>supabase/add_tournament_payment.sql</code>을 실행해 주세요.');
        paintAdmChrome();
        return;
      }
      toast('상태를 바꾸지 못했습니다', r.offline ? '네트워크 연결을 확인해 주세요' : '잠시 후 다시 시도해 주세요');
    }).catch(function(){ restore(); toast('상태를 바꾸지 못했습니다', '잠시 후 다시 시도해 주세요'); });
  }

  /* ---------------- 48시간 미입금 자동취소 ---------------- */
  function expireLocalUnpaid(hours){
    try {
      var raw = JSON.parse(localStorage.getItem('kronos_entries_v1') || 'null');
      var items = raw && Array.isArray(raw.items) ? raw.items : (Array.isArray(raw) ? raw : []);
      var cut = Date.now() - hours * 3600 * 1000, n = 0;
      items.forEach(function(x){
        if (!x || x.status === '취소') return;
        if ((x.payment_status || 'pending') !== 'pending') return;
        if (new Date(x.created_at || 0).getTime() > cut) return;
        x.status = '취소';
        x.payment_status = 'auto_cancelled';
        x.cancelled_at = new Date().toISOString();
        n++;
      });
      if (n) localStorage.setItem('kronos_entries_v1', JSON.stringify({ v: 1, items: items }));
      return n;
    } catch (e) { return 0; }
  }
  function runExpireUnpaid(){
    var btn = $('#admExpire');
    if (btn){ btn.disabled = true; btn.textContent = '점검 중…'; }
    var done = function(){ if (btn){ btn.disabled = false; btn.textContent = '48시간 미입금 자동취소 실행'; } };
    if (!adminHash){ done(); return; }
    var localN = expireLocalUnpaid(48);

    rpc('kronos_admin_expire_unpaid_entries', { p_password: adminHash, p_hours: 48 }).then(function(r){
      var d = r.data || {};
      done();
      if (r.ok && d.ok){
        var n = Number(d.count || 0);
        var names = (d.entries || []).map(function(x){ return (x.member_name || '') + '(' + (x.depositor_name || '-') + ')'; });
        var total = n + localN;
        var msg = total
          ? '<b>미입금 48시간 초과 ' + total + '건을 자동취소했습니다.</b> ' +
            (names.slice(0, 6).join(', ') || '') + (names.length > 6 ? ' 외 ' + (names.length - 6) + '명' : '') +
            ' — 취소·환불 알림 연락처로 안내해 주세요.'
          : '미입금 48시간 초과 접수가 없습니다. (지금은 정리할 접수가 없습니다)';
        admNote(msg);
        paintAdmChrome();
        loadAdmEntries().then(function(){ admNote(msg); paintAdmChrome(); });
        toast(total ? total + '건을 미입금 자동취소했습니다' : '자동취소할 접수가 없습니다',
          total ? '48시간 동안 입금이 확인되지 않은 접수입니다 · 회원은 다시 신청할 수 있습니다'
                : '입금대기 건이 아직 48시간을 넘지 않았습니다');
        return;
      }
      if (d.error === 'DENIED'){
        admNote('<b>DB가 관리자 비밀번호를 거부했습니다.</b> 관리자 모드를 다시 열어 확인해 주세요.');
        paintAdmChrome();
        return;
      }
      if (r.status === 404 || r.status === 400){
        admNote('<b>DB에 자동취소 함수가 아직 없습니다.</b> Supabase SQL Editor에서 <code>supabase/add_tournament_payment.sql</code>을 실행해 주세요.');
        paintAdmChrome();
        if (localN){ renderAdmData(); toast(localN + '건을 이 브라우저에서 자동취소했습니다', 'DB 접수 건은 SQL 설치 후 정리됩니다'); }
        return;
      }
      if (localN){ renderAdmData(); toast(localN + '건을 이 브라우저에서 자동취소했습니다', r.offline ? '서버에 연결할 수 없습니다' : ''); }
      else toast('자동취소 점검을 하지 못했습니다', r.offline ? '네트워크 연결을 확인해 주세요' : '잠시 후 다시 시도해 주세요');
    }).catch(function(){
      done();
      if (localN){ renderAdmData(); }
      toast('자동취소 점검을 하지 못했습니다', '잠시 후 다시 시도해 주세요');
    });
  }

  /* ---------------- 은행 입출금 내역 자동 매칭 (CSV/TSV/TXT 자체 파싱) ----------------
     외부 라이브러리 없이 동작합니다. EUC-KR(은행 기본)·UTF-8 인코딩을 자동 감지하고
     입금자명·회원이름이 포함된 입금대기 건을 찾아 미리보기 → 일괄 입금완료로 이어집니다. */
  var bank = { rows: [], matches: [], fileName: '', encoding: '', scanned: 0, unmatched: 0, skippedOut: 0, alreadyPaid: 0, pendingTotal: 0 };

  function bankDecode(buf){
    try { return { text: new window.TextDecoder('utf-8', { fatal: true }).decode(buf), enc: 'UTF-8' }; } catch (e) {}
    try { return { text: new window.TextDecoder('euc-kr').decode(buf), enc: 'EUC-KR' }; } catch (e) {}
    try { return { text: new window.TextDecoder('utf-8').decode(buf), enc: 'UTF-8' }; } catch (e) {}
    return { text: '', enc: '알 수 없음' };
  }
  function bankTrim(s){ return String(s == null ? '' : s).replace(/\u00a0/g, ' ').trim(); }
  function bankCells(line, delim){
    if (delim === '\t') return line.split('\t').map(bankTrim);
    var out = [], cur = '', q = false;
    for (var i = 0; i < line.length; i++){
      var ch = line.charAt(i);
      if (q){
        if (ch === '"'){ if (line.charAt(i + 1) === '"'){ cur += '"'; i++; } else q = false; }
        else cur += ch;
      } else if (ch === '"'){ q = true; }
      else if (ch === delim){ out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur);
    return out.map(bankTrim);
  }
  function bankSplit(text){
    var raw = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    var lines = raw.split('\n').filter(function(l){ return String(l).trim() !== ''; });
    if (!lines.length) return [];
    var probe = lines.slice(0, 12).join('\n');
    var cands = [['\t', (probe.match(/\t/g) || []).length], [',', (probe.match(/,/g) || []).length], [';', (probe.match(/;/g) || []).length]];
    cands.sort(function(a, b){ return b[1] - a[1]; });
    var delim = cands[0][1] > 0 ? cands[0][0] : ',';
    return lines.map(function(line){ return bankCells(line, delim); });
  }
  function bankHeaderIndex(rows){
    for (var i = 0; i < Math.min(rows.length, 12); i++){
      if (/(입금|출금|거래|적요|금액|잔액|의뢰|기재내용|날짜|일시)/.test(rows[i].join(' '))) return i;
    }
    return -1;
  }
  function bankCols(header){
    var cols = { amount: -1, out: -1, memo: -1, date: -1 };
    header.forEach(function(c, i){
      var h = String(c).replace(/\s+/g, '');
      if (cols.out < 0 && /출금/.test(h) && /금액|출금액/.test(h)){ cols.out = i; return; }
      if (cols.amount < 0 && /(입금금액|입금액|맡기신금액|거래금액|받은금액|보낸금액|거래액|입금|금액)/.test(h) && !/출금|잔액/.test(h)) cols.amount = i;
      if (cols.memo < 0 && /(적요|입금자|보낸분|의뢰인|거래내용|기재내용|내용|메모|비고|송금인|성명)/.test(h)) cols.memo = i;
      if (cols.date < 0 && /(거래일|거래일시|처리일|날짜|일시)/.test(h)) cols.date = i;
    });
    return cols;
  }
  function bankAmt(v){
    var s = String(v == null ? '' : v).replace(/[^0-9.\-]/g, '');
    if (!s || s === '-' || s === '.') return null;
    var n = Number(s);
    return isFinite(n) ? Math.round(n) : null;
  }
  function bankKey(s){ return String(s == null ? '' : s).replace(/[^0-9A-Za-z가-힣]/g, '').toLowerCase(); }

  function bankRead(text){
    var rows = bankSplit(text);
    var hi = bankHeaderIndex(rows);
    var cols = hi >= 0 ? bankCols(rows[hi]) : { amount: -1, out: -1, memo: -1, date: -1 };
    var data = rows.slice(hi >= 0 ? hi + 1 : 0);
    var out = [];
    data.forEach(function(cells){
      var joined = cells.join(' ');
      if (!joined.trim()) return;
      if (/^(합계|총계|소계|잔액|이체한도|조회)/.test(bankTrim(cells[0]))) return;
      var amt = cols.amount >= 0 ? bankAmt(cells[cols.amount]) : null;
      /* 입금액·출금액이 나뉜 은행 양식: 출금액만 있으면 출금 거래로 보고 건너뜁니다. */
      if (amt === null && cols.out >= 0){
        var o = bankAmt(cells[cols.out]);
        if (o !== null && o !== 0) amt = -Math.abs(o);
      }
      if (amt === null){
        for (var i = 0; i < cells.length; i++){
          var a = bankAmt(cells[i]);
          if (a !== null && Math.abs(a) >= 1000){ amt = a; break; }
        }
      }
      out.push({
        date: cols.date >= 0 ? bankTrim(cells[cols.date]) : '',
        memo: cols.memo >= 0 ? bankTrim(cells[cols.memo]) : '',
        amount: amt,
        text: joined,
        key: bankKey(joined)
      });
    });
    return { rows: out, cols: cols, header: hi };
  }

  function bankMatch(){
    var all = adminData.entries || [];
    var pool = all.filter(function(e){ return e.status !== '취소' && (e.payment_status || 'pending') === 'pending'; });
    var paid = all.filter(function(e){ return e.payment_status === 'paid'; });
    var matches = [], scanned = 0, unmatched = 0, skippedOut = 0, alreadyPaid = 0;
    var hit = function(e, key){
      var dk = bankKey(e.depositor_name), mk = bankKey(e.member_name);
      return { dep: dk.length >= 2 && key.indexOf(dk) > -1, name: mk.length >= 2 && key.indexOf(mk) > -1 };
    };
    bank.rows.forEach(function(r){
      if (r.amount !== null && r.amount <= 0){ skippedOut++; return; }
      scanned++;
      if (!r.key){ unmatched++; return; }
      var cands = [];
      pool.forEach(function(e){
        var h = hit(e, r.key);
        if (h.dep || h.name) cands.push({ e: e, dep: h.dep });
      });
      if (!cands.length){
        var dupPaid = paid.some(function(e){ var h = hit(e, r.key); return h.dep || h.name; });
        if (dupPaid) alreadyPaid++; else unmatched++;
        return;
      }
      var typed = cands.filter(function(c){ return c.dep; });
      var base = typed.length ? typed : cands;
      var pick = null;
      if (r.amount !== null){
        var same = base.filter(function(c){ return Number(c.e.entry_fee) === r.amount; });
        if (same.length) pick = same[0];
      }
      if (!pick) pick = base[0];
      var fee = pick.e.entry_fee == null ? null : Number(pick.e.entry_fee);
      matches.push({
        row: r,
        entry: pick.e,
        mismatch: (fee !== null && r.amount !== null && fee !== r.amount),
        dup: base.length > 1
      });
      pool = pool.filter(function(x){ return x !== pick.e; });
    });
    bank.matches = matches;
    bank.scanned = scanned;
    bank.unmatched = unmatched;
    bank.skippedOut = skippedOut;
    bank.alreadyPaid = alreadyPaid;
    bank.pendingTotal = all.filter(function(e){ return e.status !== '취소' && (e.payment_status || 'pending') === 'pending'; }).length;
  }

  function renderBankPreview(){
    var stat = $('#admBankStat'), list = $('#admBankList'), apply = $('#admBankApply');
    var ms = bank.matches || [];
    var mismatch = ms.filter(function(m){ return m.mismatch; }).length;
    if (stat){
      stat.innerHTML = '<b>' + aesc(bank.fileName || '파일') + '</b> (' + aesc(bank.encoding) + ') · ' +
        '입금 거래 ' + bank.scanned + '행 확인 · ' +
        '<b>입금대기 ' + bank.pendingTotal + '건 중 ' + ms.length + '건 일치</b>' +
        (mismatch ? ' · <span class="warn">금액 불일치 ' + mismatch + '건</span>' : '') +
        (bank.alreadyPaid ? ' · 이미 입금완료 ' + bank.alreadyPaid + '행' : '') +
        (bank.unmatched ? ' · 미매칭 ' + bank.unmatched + '행' : '') +
        (bank.skippedOut ? ' · 출금 ' + bank.skippedOut + '행 제외' : '');
    }
    if (apply){
      apply.disabled = !ms.length;
      apply.textContent = ms.length ? '일괄 입금완료 처리 (' + ms.length + '건)' : '일괄 입금완료 처리';
    }
    if (!list) return;
    if (!ms.length){ list.innerHTML = ''; list.classList.remove('on'); return; }
    list.classList.add('on');
    list.innerHTML = '<table><thead><tr>' +
      ['거래일시','적요·입금자명','금액','→ 이름 (입금자명)','대회','비고'].map(function(h){ return '<th>' + h + '</th>'; }).join('') +
      '</tr></thead><tbody>' + ms.map(function(m){
        var e = m.entry;
        var note = m.mismatch ? '<span class="warn">금액 확인</span>' : '<span class="ok">일치</span>';
        if (m.dup) note += ' <span class="warn">· 동명이인 의심</span>';
        return '<tr>' +
          '<td>' + aesc(m.row.date || '—') + '</td>' +
          '<td>' + aesc(m.row.memo || m.row.text.slice(0, 40)) + '</td>' +
          '<td>' + aesc(wonKrw(m.row.amount)) + '</td>' +
          '<td><b>' + aesc(e.member_name || '—') + '</b> (' + aesc(e.depositor_name || '—') + ')</td>' +
          '<td>' + aesc(e.tournament_name || '—') + '</td>' +
          '<td>' + note + '</td>' +
        '</tr>';
      }).join('') + '</tbody></table>';
  }

  function resetBank(){
    bank.rows = []; bank.matches = []; bank.scanned = 0; bank.unmatched = 0;
    bank.skippedOut = 0; bank.alreadyPaid = 0; bank.pendingTotal = 0;
    bank.fileName = ''; bank.encoding = '';
    var list = $('#admBankList');
    if (list){ list.innerHTML = ''; list.classList.remove('on'); }
    var stat = $('#admBankStat');
    if (stat) stat.textContent = '파일을 올리면 입금대기 건과 자동으로 맞혀 미리보기를 보여 드립니다. 확인 후 한 번에 입금완료 처리하세요.';
    var apply = $('#admBankApply');
    if (apply){ apply.disabled = true; apply.textContent = '일괄 입금완료 처리'; }
    var f = $('#admBankFile'); if (f) f.value = '';
  }
  function openBankPanel(){ var p = $('#admBankPanel'); if (p) p.classList.add('on'); }
  function closeBankPanel(){
    var p = $('#admBankPanel'); if (p) p.classList.remove('on');
    resetBank();
  }
  function readBankFile(file){
    if (!file) return;
    var name = String(file.name || '파일');
    var stat = $('#admBankStat');
    if (/\.(xlsx|xls)$/i.test(name)){
      if (stat) stat.innerHTML = '<b>' + aesc(name) + '</b> — 엑셀 파일은 브라우저에서 바로 읽지 않습니다. 엑셀에서 <b>[파일 → 다른 이름으로 저장 → CSV(쉼표로 분리)]</b>로 저장한 뒤 그 CSV 파일을 올려 주세요. (한글 · 금액 그대로 넘어갑니다)';
      return;
    }
    var fr = new window.FileReader();
    fr.onload = function(){
      var dec = bankDecode(fr.result);
      var parsed = bankRead(dec.text);
      bank.fileName = name;
      bank.encoding = dec.enc;
      bank.rows = parsed.rows;
      if (!parsed.rows.length){
        if (stat) stat.innerHTML = '<b>' + aesc(name) + '</b> — 파일에서 거래 내역을 찾지 못했습니다. 은행에서 내려받은 CSV/텍스트 파일인지 확인해 주세요.';
        return;
      }
      bankMatch();
      renderBankPreview();
    };
    fr.onerror = function(){ toast('파일을 읽지 못했습니다', '다른 파일로 다시 시도해 주세요'); };
    fr.readAsArrayBuffer(file);
  }

  function applyBankMatches(){
    var ms = bank.matches || [];
    if (!ms.length) return;
    var btn = $('#admBankApply');
    if (btn){ btn.disabled = true; btn.textContent = '처리 중…'; }
    var localIds = [], dbIds = [];
    ms.forEach(function(m){
      var id = String(m.entry.id);
      if (id.indexOf('local-') === 0) localIds.push(id); else dbIds.push(Number(m.entry.id));
    });
    localIds.forEach(function(id){ markLocalEntry(id, 'paid'); });
    var finish = function(){
      if (btn) btn.disabled = false;
      closeBankPanel();
      loadAdmEntries();
    };
    if (!dbIds.length){
      toast(localIds.length + '건을 입금완료로 처리했습니다', '이 브라우저에 저장된 접수 건입니다');
      finish();
      return;
    }
    if (!adminHash){ if (btn) btn.disabled = false; return; }
    rpc('kronos_admin_batch_mark_paid', { p_password: adminHash, p_entry_ids: dbIds }).then(function(r){
      var d = r.data || {};
      if (r.ok && d.ok){
        toast(Number(d.count || 0) + '건을 입금완료로 처리했습니다',
          (localIds.length ? '이 브라우저 ' + localIds.length + '건 포함 · ' : '') + '대회 접수 명단에 바로 반영됩니다');
        finish();
        return;
      }
      if (btn){ btn.disabled = false; btn.textContent = '일괄 입금완료 처리 (' + ms.length + '건)'; }
      if (d.error === 'DENIED'){
        admNote('<b>DB가 관리자 비밀번호를 거부했습니다.</b> 관리자 모드를 다시 열어 확인해 주세요.');
        paintAdmChrome();
        return;
      }
      if (r.status === 404 || r.status === 400){
        admNote('<b>DB에 일괄 입금확인 함수가 아직 없습니다.</b> Supabase SQL Editor에서 <code>supabase/add_tournament_payment.sql</code>을 실행해 주세요.');
        paintAdmChrome();
        return;
      }
      toast('일괄 처리하지 못했습니다', r.offline ? '네트워크 연결을 확인해 주세요' : '잠시 후 다시 시도해 주세요');
    }).catch(function(){
      if (btn){ btn.disabled = false; btn.textContent = '일괄 입금완료 처리 (' + ms.length + '건)'; }
      toast('일괄 처리하지 못했습니다', '잠시 후 다시 시도해 주세요');
    });
  }

  /* ---------------- 관리자 비밀번호 변경 (대표자 마스터 전용) ----------------
     · ① 대표자 마스터 — 지금 쓰는 마스터 비밀번호를 확인한 뒤 변경
     · ② 직원용 실무   — 마스터 권한으로 현재 직원 비밀번호 없이 바로 재설정(퇴사 차단) */
  var pwTarget = 'master';
  function admPwErr(msg){
    var e = $('#admPwErr');
    if (!e) return;
    if (!msg){ e.textContent = ''; e.classList.remove('on'); return; }
    e.textContent = msg;
    e.classList.add('on');
  }
  function setPwTarget(target){
    pwTarget = (target === 'staff') ? 'staff' : 'master';
    $$('[data-pw-target]').forEach(function(b){
      b.setAttribute('aria-selected', b.getAttribute('data-pw-target') === pwTarget ? 'true' : 'false');
    });
    var row = $('#admPwCurRow'), note = $('#admPwNote'), cur = $('#admPwCur'), ok = $('#admPwChangeOk');
    if (row) row.hidden = pwTarget !== 'master';
    if (cur) cur.value = '';
    if (note){
      note.innerHTML = pwTarget === 'master'
        ? '대표자 마스터 비밀번호입니다. 지금 쓰는 마스터 비밀번호를 확인한 뒤 새 비밀번호로 바뀝니다.'
        : '<b>직원용 실무 비밀번호</b>를 새로 정합니다. 마스터 권한으로 바로 바뀌므로 현재 직원 비밀번호는 필요 없습니다 — 퇴사한 직원도 이걸로 즉시 차단됩니다.';
    }
    if (ok) ok.textContent = pwTarget === 'master' ? '마스터 비밀번호 변경' : '직원 비밀번호 변경';
    admPwErr('');
  }
  function openPwModal(){
    if (!adminOn) return;
    if (!isMasterRole()){
      toast('비밀번호 변경은 대표자 마스터만 할 수 있습니다', '직원용 실무 권한으로는 열리지 않습니다');
      return;
    }
    ['#admPwCur', '#admPwNew', '#admPwNew2'].forEach(function(s){ var el = $(s); if (el) el.value = ''; });
    setPwTarget('master');
    admPwErr('');
    var m = $('#admPwModal'), sc = $('#admPwScrim');
    if (!m) return;
    m.classList.add('on');
    m.setAttribute('aria-hidden', 'false');
    if (sc) sc.classList.add('on');
    setTimeout(function(){ var el = $('#admPwCur'); if (el) el.focus(); }, 150);
  }
  function closePwModal(){
    var m = $('#admPwModal'), sc = $('#admPwScrim');
    if (m){ m.classList.remove('on'); m.setAttribute('aria-hidden', 'true'); }
    if (sc) sc.classList.remove('on');
  }
  function submitPwChange(){
    if (!isMasterRole()){
      closePwModal();
      toast('비밀번호 변경은 대표자 마스터만 할 수 있습니다');
      return;
    }
    var target = pwTarget;
    var curEl = $('#admPwCur'), n1El = $('#admPwNew'), n2El = $('#admPwNew2');
    var cur = curEl ? curEl.value : '';
    var n1 = n1El ? n1El.value : '';
    var n2 = n2El ? n2El.value : '';
    admPwErr('');
    if (target === 'master' && !cur){ admPwErr('현재 마스터 비밀번호를 입력해 주세요'); if (curEl) curEl.focus(); return; }
    if (n1.length < 8){ admPwErr('새 비밀번호를 8자 이상으로 입력해 주세요'); if (n1El) n1El.focus(); return; }
    if (n1 !== n2){ admPwErr('새 비밀번호가 일치하지 않습니다'); if (n2El) n2El.focus(); return; }
    if (target === 'master' && n1 === cur){ admPwErr('지금 쓰는 비밀번호와 다른 비밀번호를 입력해 주세요'); if (n1El) n1El.focus(); return; }

    var btn = $('#admPwChangeOk');
    var btnText = target === 'master' ? '마스터 비밀번호 변경' : '직원 비밀번호 변경';
    if (btn){ btn.disabled = true; btn.textContent = '변경 중…'; }
    var done = function(){ if (btn){ btn.disabled = false; btn.textContent = btnText; } };

    /* 비밀번호는 해시하지 않고 그대로 보냅니다(서버 bcrypt). */
    rpc('kronos_admin_change_password', {
      p_actor_hash: adminHash,
      p_target: target,
      p_old_hash: target === 'master' ? cur : '',
      p_new_hash: n1
    }).then(function(r){
      done();
      var d = r.data || {};
      if (r.ok && d.ok){
        if (target === 'master'){ adminHash = n1; }
        closePwModal();
        toast(target === 'master' ? '대표자 마스터 비밀번호를 변경했습니다' : '직원용 실무 비밀번호를 바꿨습니다',
              target === 'master' ? '다음부터 새 비밀번호로 관리자 모드에 들어오세요'
                                  : '이전 직원 비밀번호는 바로 쓸 수 없습니다');
        return;
      }
      if (d.error === 'FORBIDDEN'){ admPwErr('대표자 마스터만 비밀번호를 바꿀 수 있습니다'); return; }
      if (d.error === 'BAD_PASSWORD'){ admPwErr('현재 마스터 비밀번호가 올바르지 않습니다'); return; }
      if (d.error === 'TOO_SHORT'){ admPwErr('새 비밀번호를 8자 이상으로 입력해 주세요'); return; }
      if (d.error === 'TOO_LONG'){ admPwErr('새 비밀번호는 72자 이하로 입력해 주세요'); return; }
      if (d.error === 'PHONE'){ admPwErr('휴대폰 번호만으로 된 비밀번호는 쓸 수 없습니다'); return; }
      if (d.error === 'RESERVED'){ admPwErr('사용할 수 없는 비밀번호 형식입니다'); return; }
      if (d.error === 'INVALID_HASH'){ admPwErr('새 비밀번호 형식이 올바르지 않습니다'); return; }
      if (d.error === 'SAME_AS_MASTER'){ admPwErr('대표자 마스터 비밀번호와 같은 값은 쓸 수 없습니다'); return; }
      if (d.error === 'SAME_AS_STAFF'){ admPwErr('직원용 비밀번호와 같은 값은 쓸 수 없습니다'); return; }
      if (d.error === 'UNCHANGED'){ admPwErr('지금 쓰는 비밀번호와 다른 비밀번호를 입력해 주세요'); return; }
      if (r.status === 404 || r.status === 400){
        admPwErr('DB에 권한 분리 함수가 아직 없습니다 — Supabase에서 supabase/add_admin_roles.sql을 실행해 주세요');
        return;
      }
      if (r.offline){ admPwErr('지금은 회원 서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요'); return; }
      admPwErr('비밀번호를 변경하지 못했습니다. 잠시 후 다시 시도해 주세요');
    }).catch(function(){ done(); admPwErr('비밀번호를 변경하지 못했습니다. 잠시 후 다시 시도해 주세요'); });
  }
  function wireAdminData(){
    smsWireMembers();
    var mb = $('#admMembers'); if (mb) mb.addEventListener('click', function(){ openAdmData('members'); });
    var eb = $('#admEntries'); if (eb) eb.addEventListener('click', function(){ openAdmData('entries'); });
    var ib = $('#admInquiries'); if (ib) ib.addEventListener('click', function(){ openAdmData('inquiries'); });
    var gb = $('#admGrouping'); if (gb) gb.addEventListener('click', function(){ openAdmData('grouping'); });
    var pb = $('#admPwChange'); if (pb) pb.addEventListener('click', openPwModal);
    var dc = $('#admDataClose'); if (dc) dc.addEventListener('click', closeAdmData);
    var ds = $('#admDataScrim'); if (ds) ds.addEventListener('click', closeAdmData);
    $$('[data-adm-tab]').forEach(function(t){
      t.addEventListener('click', function(){
        var k = t.getAttribute('data-adm-tab');
        adminData.tab = (k === 'entries' || k === 'inquiries' || k === 'grouping' || k === 'club') ? k : 'members';
        adminData.query = '';
        adminData.tour = '';
        adminData.inq = '';
        adminData.region = '';
        var se = $('#admDataSearch'); if (se) se.value = '';
        var tf = $('#admTourFilter'); if (tf) tf.value = '';
        var inf = $('#admInqFilter'); if (inf) inf.value = '';
        paintAdmChrome();
        loadAdmData(adminData.tab);
      });
    });
    var se = $('#admDataSearch');
    if (se) se.addEventListener('input', function(){ adminData.query = se.value; renderAdmData(); });
    var tf = $('#admTourFilter');
    if (tf) tf.addEventListener('change', function(){ adminData.tour = tf.value; renderAdmData(); if (tf.value) loadAdmCap(tf.value); });
    var inf = $('#admInqFilter');
    if (inf) inf.addEventListener('change', function(){ adminData.inq = inf.value; renderAdmData(); });
    var dl = $('#admDataDownload'); if (dl) dl.addEventListener('click', admDownload);

    /* 대회 접수 명단 — 입금확인/대기전환/환불완료 버튼 */
    var body = $('#admDataBody');
    if (body) body.addEventListener('click', function(e){
      var sv = e.target.closest ? e.target.closest('[data-inq-save]') : null;
      if (sv){
        var card = sv.closest('.adm-inq__item');
        var ta = card ? card.querySelector('[data-inq-answer]') : null;
        var txt = ta ? ta.value.trim() : '';
        if (!txt){
          var m = card ? card.querySelector('.adm-inq__msg') : null;
          if (m){ m.hidden = false; m.textContent = '답변 내용을 입력해 주세요'; }
          if (ta) ta.focus();
          return;
        }
        saveInqReply(sv.getAttribute('data-inq-save'), txt, sv, false);
        return;
      }
      var cl = e.target.closest ? e.target.closest('[data-inq-clear]') : null;
      if (cl){
        if (cl.getAttribute('data-confirm') !== '1'){
          cl.setAttribute('data-confirm', '1');
          cl.textContent = '한 번 더 누르면 답변 삭제';
          setTimeout(function(){
            if (!cl.parentNode) return;
            cl.setAttribute('data-confirm', '0');
            cl.textContent = '답변 삭제';
          }, 5000);
          return;
        }
        saveInqReply(cl.getAttribute('data-inq-clear'), '', cl, true);
        return;
      }
      var m = e.target.closest ? e.target.closest('[data-memo-toggle]') : null;
      if (m){
        var cell = m.closest('.adm-memo'), txt = cell ? cell.querySelector('.adm-memo__txt') : null;
        if (txt){
          var open = txt.classList.toggle('is-open');
          m.textContent = open ? '접기' : '더보기';
          m.setAttribute('aria-expanded', open ? 'true' : 'false');
        }
        return;
      }
      var b = e.target.closest ? e.target.closest('[data-pay-toggle]') : null;
      if (!b) return;
      setEntryPayment(b.getAttribute('data-pay-toggle'), b.getAttribute('data-pay-next'), b);
    });

    /* 은행 입출금 내역 자동 매칭 */
    var bankBtn = $('#admBankMatch');
    if (bankBtn) bankBtn.addEventListener('click', function(){
      var p = $('#admBankPanel');
      if (p && p.classList.contains('on')) closeBankPanel(); else openBankPanel();
    });
    var bankPick = $('#admBankPick'), bankFile = $('#admBankFile');
    if (bankPick && bankFile) bankPick.addEventListener('click', function(){ bankFile.click(); });
    if (bankFile) bankFile.addEventListener('change', function(){
      var f = bankFile.files && bankFile.files[0];
      if (f) readBankFile(f);
    });
    var drop = $('#admBankDrop');
    if (drop){
      ['dragenter', 'dragover'].forEach(function(ev){
        drop.addEventListener(ev, function(e){ e.preventDefault(); e.stopPropagation(); drop.classList.add('is-over'); });
      });
      ['dragleave', 'dragend'].forEach(function(ev){
        drop.addEventListener(ev, function(){ drop.classList.remove('is-over'); });
      });
      drop.addEventListener('drop', function(e){
        e.preventDefault(); e.stopPropagation();
        drop.classList.remove('is-over');
        var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) readBankFile(f);
      });
    }
    var bankApply = $('#admBankApply'); if (bankApply) bankApply.addEventListener('click', applyBankMatches);
    var bankClose = $('#admBankClose'); if (bankClose) bankClose.addEventListener('click', closeBankPanel);
    var expireBtn = $('#admExpire'); if (expireBtn) expireBtn.addEventListener('click', runExpireUnpaid);
    wireAdmCap();
    wireGrouping();
    var notifySave = $('#admNotifySave'); if (notifySave) notifySave.addEventListener('click', saveNotifyPhone);    var notifyPhone = $('#admNotifyPhone');
    if (notifyPhone) notifyPhone.addEventListener('keydown', function(e){ if (e.key === 'Enter'){ e.preventDefault(); saveNotifyPhone(); } });
    var pc = $('#admPwClose'); if (pc) pc.addEventListener('click', closePwModal);
    var pcan = $('#admPwChangeCancel'); if (pcan) pcan.addEventListener('click', closePwModal);
    var psc = $('#admPwScrim'); if (psc) psc.addEventListener('click', closePwModal);
    var pf = $('#admPwChangeForm');
    if (pf) pf.addEventListener('submit', function(e){ e.preventDefault(); submitPwChange(); });
    $$('[data-pw-target]').forEach(function(b){
      b.addEventListener('click', function(){ setPwTarget(b.getAttribute('data-pw-target')); });
    });
    document.addEventListener('keydown', function(e){
      if (e.key !== 'Escape') return;
      if (smsIsOpen()) return;   /* 문자 발송 창이 열려 있으면 이 창은 닫지 않습니다 */
      var pm = $('#admPwModal'), dm = $('#admData');
      if (pm && pm.classList.contains('on')){ closePwModal(); return; }
      if (dm && dm.classList.contains('on')) closeAdmData();
    });
  }

  /* ======================================================================
     🎲 대회 조편성 — 예선 무작위 · 시간 고정(Pin) · 상위 50% 선발
          · 결선 3일 교차 편성 · 수동 이동/교체 · 크로노스+연맹 동시 공지
     ====================================================================== */
  var GRP_ROWS_LS = 'kronos_grouping_rows_v1';
  var GRP_SET_LS  = 'kronos_grouping_settings_v1';
  var GRP_DIVS = ['남자부', '여자부', '혼성부'];
  var GRP_LINK = 'https://kronosparkgolf.com/#grouping';
  var GRP_DEFAULT_SET = { am1: '08:00', am2: '10:00', pm1: '13:00', pm2: '15:00', final_fee: 50000, account: '' };
  var grp = {
    tour: '', stage: 'prelim', day: '', round: 1, division: 'all', target: 'paid',
    settings: null, pins: [], rows: [], days: [], loaded: false, source: '', busy: false,
    msg: '', tone: '', pick: -1, ratio: 0.5, sms: '', mode: 'random',
    waitHole: '',            /* 결선 대기조를 배정할 홀 — 예: 'D-3' → 초과 조는 'D-3-1' */
    finalDays: 0,            /* 결선 일차 수 — 0 = 자동(용량 기준), 1·2·3 = 관리자 지정 */
    man: { div: '', time: '', course: 'AB', group: '' },
    sendOpen: false        /* 예선 통과 안내 발송 확인 패널 */
  };
  var grpBusy = false;

  function grpSetNow(){
    return {
      am1: String(grp.settings && grp.settings.am1 || GRP_DEFAULT_SET.am1),
      am2: String(grp.settings && grp.settings.am2 || GRP_DEFAULT_SET.am2),
      pm1: String(grp.settings && grp.settings.pm1 || GRP_DEFAULT_SET.pm1),
      pm2: String(grp.settings && grp.settings.pm2 || GRP_DEFAULT_SET.pm2),
      final_fee: Number(grp.settings && grp.settings.final_fee) || GRP_DEFAULT_SET.final_fee,
      account: String(grp.settings && grp.settings.account || '')
    };
  }
  function grpTimes(){
    var s = grpSetNow();
    return [{ tee: 'am', start: s.am1 }, { tee: 'am', start: s.am2 }, { tee: 'pm', start: s.pm1 }, { tee: 'pm', start: s.pm2 }];
  }
  function grpTimeIndex(t){
    var list = grpTimes();
    var key = String(t || '').trim();
    for (var i = 0; i < list.length; i++) if (list[i].start === key) return i;
    return -1;
  }
  function grpTeeOf(t){ var i = grpTimeIndex(t); return i < 0 ? '' : (i < 2 ? 'am' : 'pm'); }

  /* ---------------- 🔢 그룹 번호 — 예선 1~48 · 결선 1~24 ----------------
     그룹 = (일차-1)*8 + 타임*2 + (C·D ? 2 : 1)
     → A·B 는 언제나 앞 번호, C·D 는 뒤 번호 (남자부·여자부·혼성부 순서와 무관)
     예) 1일차 08:00 A·B=1그룹 · C·D=2그룹 / 2일차 08:00 A·B=9그룹 / 6일차 15:00 C·D=48그룹 */
  var GRP_TIME_FALLBACK = ['08:00', '10:00', '13:00', '15:00'];
  function grpDayIdx(stage, dayLabel, roundNo){
    var d = 0;
    if (stage === 'final') d = Number(roundNo) || 0;
    if (!d){
      var m = /(\d+)/.exec(String(dayLabel || ''));
      d = m ? Number(m[1]) : 0;
    }
    return d;
  }
  function grpTimeIdx(startTime){
    var key = String(startTime || '').trim().slice(0, 5);
    var i = grpTimeIndex(key);
    if (i >= 0) return i;
    i = GRP_TIME_FALLBACK.indexOf(key);
    if (i >= 0) return i;
    var n = Number(key.replace(/[^0-9]/g, ''));
    if (isFinite(n) && n > 0) return n < 1200 ? 0 : 2;
    return 0;
  }
  /* ---------------- 📅 9일 대회 일정 — 부문별 ----------------
     예선 6일: 1일차 남자 · 2일차 여자 · 3일차 혼성 · 4일차 남자 · 5일차 여자 · 6일차 혼성
     결선 3일: 7일차(결선 1일) 남자 종일 · 8일차(결선 2일) 여자 종일 · 9일차(결선 3일) 혼성 + 시상식 */
  var GRP_PRELIM_PLAN = { '1일차': '남자부', '2일차': '여자부', '3일차': '혼성부',
                          '4일차': '남자부', '5일차': '여자부', '6일차': '혼성부' };
  var GRP_FINAL_PLAN = { 1: '남자부', 2: '여자부', 3: '혼성부' };
  var GRP_FINAL_EVENT_DAY = { 1: '7일차', 2: '8일차', 3: '9일차' };
  var GRP_FINAL_NOTES = { 1: '남자부 종일', 2: '여자부 종일', 3: '혼성부 결선 + 시상식' };
  function grpDivShort(div){
    var d = String(div || '');
    return d === '남자부' ? '남자' : (d === '여자부' ? '여자' : (d === '혼성부' ? '혼성' : ''));
  }
  function grpDivOfDay(day){ return GRP_PRELIM_PLAN[String(day || '').trim()] || ''; }
  function grpRoundOfDiv(div){
    for (var k in GRP_FINAL_PLAN) if (GRP_FINAL_PLAN[k] === String(div || '')) return Number(k);
    return 0;
  }
  function grpPreDayOfDiv(div){
    var out = [];
    Object.keys(GRP_PRELIM_PLAN).forEach(function(d){ if (GRP_PRELIM_PLAN[d] === String(div || '')) out.push(d); });
    return out;
  }
  /* 🔢 그룹 번호 — 부문별 1~16그룹 (예선) · 부문별 1~8그룹 (결선)
        예선: 1·2·3일차 = 1~8그룹 / 4·5·6일차 = 9~16그룹  → 그룹 = (일차가 4일차 이상 ? 8 : 0) + 타임×2 + (C·D?2:1)
        결선: 부문마다 자기 일차만 쓰므로 결선 1~8그룹          → 그룹 = 타임×2 + (C·D?2:1) */
  function grpGroupNo(stage, dayLabel, roundNo, startTime, course, division){
    var t = grpTimeIdx(startTime);
    var c = (String(course || '').toUpperCase() === 'CD' ? 2 : 1);
    if (String(stage) === 'final') return t * 2 + c;
    var d = grpDayIdx('prelim', dayLabel, 0);
    if (!d || d < 1) return 0;
    return (d >= 4 ? 8 : 0) + t * 2 + c;
  }
  function grpGroupLabel(stage, dayLabel, roundNo, startTime, course, division){
    var n = grpGroupNo(stage, dayLabel, roundNo, startTime, course, division);
    if (!n) return '';
    var pre = grpDivShort(division);
    return (pre ? pre + ' ' : '') + (String(stage) === 'final' ? '결선 ' : '') + n + '그룹';
  }
  function grpGroupLabelOfRow(r){
    if (!r) return '';
    if (r.group_label_no) return grpGroupLabel(r.stage === 'final' ? 'final' : 'prelim',
      r.day_label, r.round_no, r.start_time, r.course, r.division);
    return grpGroupLabel(r.stage === 'final' ? 'final' : 'prelim', r.day_label, r.round_no, r.start_time, r.course, r.division);
  }
  function grpGroupChip(stage, dayLabel, roundNo, startTime, course, division){
    var n = grpGroupNo(stage, dayLabel, roundNo, startTime, course, division);
    if (!n) return '';
    return '<b class="grp-no">' + aesc(grpGroupLabel(stage, dayLabel, roundNo, startTime, course, division)) + '</b> · ' + grpCourseLabel(course) + ' 구장';
  }  function grpFlipTee(t){ return t === 'am' ? 'pm' : 'am'; }
  function grpFlipCourse(c){ return c === 'AB' ? 'CD' : 'AB'; }
  function grpCourseLabel(c){ return c === 'CD' ? 'C·D' : 'A·B'; }
  function grpTeeLabel(t){ return t === 'pm' ? '오후' : '오전'; }
  function grpDivOf(e){
    if (!e) return '';
    if (String(e.category || '').indexOf('혼성') > -1) return '혼성부';
    var g = String(e.member_gender || '').trim();
    if (/^남/.test(g) || /^m/i.test(g)) return '남자부';
    if (/^여/.test(g) || /^f/i.test(g)) return '여자부';
    return '';
  }
  /* ================= 같은 지역 회피 조편성 =================
     · 참가자의 거주 지역(시·도)을 기준으로, 같은 지역 선수가 한 조(4명)에 겹치지 않게 순서를 섞습니다.
     · 지역 인원이 조 수보다 많아 수학적으로 겹칠 수밖에 없으면 겹치는 인원을 최소화합니다.
     · 거주 지역이 없는 옛 접수 건은 제약 없이 무작위로 섞입니다. */
  function grpRegionKey(p){
    var raw = p && (p.member_region || p.region || '');
    if (window.KXRegion) return KXRegion.province(raw) || '';
    return String(raw || '').split(' ')[0];
  }
  /* 4명 한 조씩 끊어 담을 때 같은 지역이 겹치지 않도록 순서를 만듭니다.
     · 조를 채울 때마다 '남은 인원 비율'만큼 지역별 목표 인원을 계산해, 목표에 못 미친 지역부터 넣습니다.
       (예: 240명 중 대구 120명 → 조마다 대구 목표 2명, 나머지는 다른 지역으로 채움)
     · 지역 인원이 조 수보다 많아 겹칠 수밖에 없으면 그 목표만큼만 겹치게 하고, 그 이상은 겹치지 않습니다. */
  function grpSpreadByRegion(list){
    var buckets = {}, loose = [];
    (list || []).forEach(function(e){
      var k = grpRegionKey(e);
      if (!k){ loose.push(e); return; }
      (buckets[k] = buckets[k] || []).push(e);
    });
    var keys = Object.keys(buckets);
    keys.forEach(function(k){ grpFisher(buckets[k]); });
    var total = (list || []).length;
    var left = total - loose.length;
    var out = [];
    while (out.length < left){
      var slots = Math.min(4, left - out.length);
      var have = {};
      var base = left - out.length;
      for (var slot = 0; slot < slots; slot++){
        var best = null, bestScore = -1e9;
        keys.forEach(function(k){
          if (!buckets[k].length) return;
          var target = buckets[k].length * slots / base;      /* 이 조에서 이 지역이 차지할 목표 */
          var score = target - (have[k] || 0);
          if (score > bestScore){ bestScore = score; best = k; }
        });
        if (!best) break;
        have[best] = (have[best] || 0) + 1;
        out.push(buckets[best].shift());
      }
    }
    grpFisher(loose);
    loose.forEach(function(e){ out.splice(Math.floor(Math.random() * (out.length + 1)), 0, e); });
    return out;
  }
  /* 조별 같은 지역 중복 점검 (화면 안내·검증용) */
  function grpRegionStats(rows){
    var g = {};
    (rows || []).forEach(function(r){
      var key = [r.division, r.tee, r.start_time, r.course, r.group_no].join('|');
      var k = grpRegionKey(r);
      g[key] = g[key] || {};
      g[key][k || ''] = (g[key][k || ''] || 0) + 1;
    });
    var groups = 0, dupGroups = 0, extra = 0;
    Object.keys(g).forEach(function(key){
      var names = Object.keys(g[key]).filter(Boolean);
      if (!names.length) return;
      groups++;
      var over = 0;
      names.forEach(function(n){ if (g[key][n] > 1) over += g[key][n] - 1; });
      if (over){ dupGroups++; extra += over; }
    });
    return { groups: groups, dupGroups: dupGroups, extra: extra };
  }
  function grpRegionNote(rows){
    var st = grpRegionStats(rows);
    if (!st.groups) return '';
    if (!st.extra) return ' · 같은 지역 한 조 겹침 0건';
    return ' · 같은 지역 겹침 ' + st.dupGroups + '조(최소화 · 지역 인원이 조 수보다 많음)';
  }
  function grpFisher(a){
    for (var i = a.length - 1; i > 0; i--){
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* ---------------- 🅿 대기조(지정 홀 `-1`) · 3~4인 균등 분할 ----------------
     · 결선 한 타임·코스는 18홀 × 4명 = 72명(1~18조)이 정원입니다.
     · 커트라인 동타자로 73명 이상이 되면 1~18조는 그대로 두고, 초과한 조를
       관리자가 지정한 홀에 `D-3-1`(지정 홀 D-3의 1번 대기조)로 배정합니다.
       한 홀에 2개까지(`D-3-1`·`D-3-2`), 그보다 많으면 다음 타임으로 넘깁니다.
     · 조는 최대 4명·최소 3명 — 2명·1명짜리 조가 생기지 않게 균등 분할합니다.
       (예: 74명 → 4명×17조 + 3명×2조 = 19조, 마지막 18조와 대기조가 3명·3명) */
  var GRP_FINAL_HOLES = 18;      /* 18홀 = 18조 정원 (72명) */
  var GRP_WAIT_MAX = 2;          /* 한 지정 홀에 -1, -2 까지 */
  /* 코스 글자 — A·C 는 전반 1~9홀, B·D 는 후반 10~18홀 (스코어카드 표기와 같습니다) */
  var GRP_HOLE_LETTERS = ['A', 'B', 'C', 'D'];
  function grpCourseLetters(course){ return String(course || '').toUpperCase() === 'CD' ? ['C', 'D'] : ['A', 'B']; }
  function grpWaitHoleDefault(course){ return (String(course || '').toUpperCase() === 'CD' ? 'C-1' : 'A-1'); }
  function grpWaitHole(){
    var w = String(grp.waitHole || '').trim().toUpperCase();
    return /^[A-D]-[1-9]$/.test(w) ? w : '';
  }
  /* 지정 홀은 그 구장(코스) 안의 홀이어야 합니다 — A·B 구장은 A-n·B-n, C·D 구장은 C-n·D-n */
  function grpWaitHoleFor(course){
    var w = grpWaitHole();
    var letters = grpCourseLetters(course);
    if (w && letters.indexOf(w.charAt(0)) > -1) return w;
    return grpWaitHoleDefault(course);
  }
  function grpWaitHoleSave(v){
    grp.waitHole = String(v || '').trim().toUpperCase();
    try { localStorage.setItem('kronos_grouping_wait_hole', grp.waitHole); } catch (e){}
  }
  function grpWaitHoleLoad(){
    try { grp.waitHole = String(localStorage.getItem('kronos_grouping_wait_hole') || '').toUpperCase(); } catch (e){ grp.waitHole = ''; }
    var d = 0;
    try { d = Number(localStorage.getItem('kronos_grouping_final_days') || 0) || 0; } catch (e){ d = 0; }
    grp.finalDays = (d >= 1 && d <= 3) ? d : 0;
  }
  function grpFinalDaysSave(v){
    var n = Number(v) || 0;
    grp.finalDays = (n >= 1 && n <= 3) ? n : 0;
    try { localStorage.setItem('kronos_grouping_final_days', String(grp.finalDays)); } catch (e){}
  }
  /* 'D-3-1' · 'D-3' → 출발 홀 12 (D코스 3번 = 후반 12번 홀). A·C 는 1~9, B·D 는 10~18 */
  function grpHoleNoOfLabel(label){
    var m = /^([A-D])-(\d{1,2})(?:-\d+)?$/.exec(String(label || '').trim().toUpperCase());
    if (!m) return 0;
    var n = Number(m[2]);
    if (!(n >= 1 && n <= 9)) return 0;
    return (m[1] === 'A' || m[1] === 'C') ? n : n + 9;
  }
  /* 조의 출발 홀 — 대기조(D-3-1)는 지정 홀, 일반 조는 조 번호 */
  function grpStartHoleOfRow(r){
    var h = grpHoleNoOfLabel(r && r.hole_label);
    if (h) return h;
    return ((Math.max(1, Number(r && r.group_no) || 1) - 1) % 18) + 1;
  }
  function grpIsWaitRow(r){ return !!String((r && r.hole_label) || '').trim(); }
  function grpGroupTitleOf(g){
    if (!g) return '—';
    if (g.hole_label) return '<span class="grp-wait">대기조</span> ' + aesc(g.hole_label);
    return (Number(g.group_no) || 1) + '조';
  }
  /* 총 인원 N → 조 크기 배열 (최대 4명·최소 3명, 4명 조를 앞에 3명 조를 뒤에)
     예) 74 → [4,4,…,4,3,3] (17×4 + 2×3 = 19조) / 12 → [4,4,4] / 5 → [3,2] (불가피) */
  function grpSplitSizes(n){
    n = Math.max(0, Math.floor(Number(n) || 0));
    if (!n) return [];
    var g = Math.ceil(n / 4);
    var base = Math.floor(n / g), rem = n % g;
    var out = [];
    for (var i = 0; i < g; i++) out.push(base + (i < rem ? 1 : 0));
    out.sort(function(a, b){ return b - a; });
    return out;
  }
  /* 조 목록에서 1~2명짜리 조를 없앱니다 — 4명 조에서 한 명씩 옮겨 3명으로 맞춤.
     고정(Pin)된 선수는 옮기지 않습니다. */
  function grpFixSmallGroups(groups){
    var passes = 0;
    var movable = function(g){ return g.players.filter(function(p){ return !p.__pin; }); };
    while (passes++ < 6){
      var changed = false;
      groups.forEach(function(small){
        if (small.players.length >= 3) return;
        while (small.players.length < 3){
          var donor = null;
          groups.forEach(function(g){
            if (donor || g === small) return;
            if (g.players.length <= 3) return;
            if (!movable(g).length) return;
            if (!donor || g.players.length > donor.players.length) donor = g;
          });
          if (!donor) break;
          var pick = movable(donor)[0];
          donor.players.splice(donor.players.indexOf(pick), 1);
          small.players.push(pick);
          changed = true;
        }
      });
      if (!changed) break;
    }
    return groups;
  }
  function grpRowOut(r){
    return {
      stage: r.stage === 'final' ? 'final' : 'prelim',
      round_no: Number(r.round_no) || 0,
      day_label: String(r.day_label || ''),
      division: String(r.division || '남자부'),
      tee: r.tee === 'pm' ? 'pm' : 'am',
      start_time: String(r.start_time || ''),
      course: r.course === 'CD' ? 'CD' : 'AB',
      group_no: Number(r.group_no) || 1,
      hole_label: String(r.hole_label || ''),
      slot: Math.max(1, Math.min(4, Number(r.slot) || 1)),
      member_name: String(r.member_name || ''),
      member_phone: digits(r.member_phone || ''),
      member_club: String(r.member_club || ''),
      member_region: String(r.member_region || ''),
      member_gender: String(r.member_gender || ''),
      category: String(r.category || ''),
      src_tee: r.src_tee ? String(r.src_tee) : '',
      src_course: r.src_course ? String(r.src_course) : '',
      score: (r.score === null || r.score === undefined || r.score === '') ? null : Number(r.score),
      qualified: !!r.qualified,
      entry_id: r.entry_id === null || r.entry_id === undefined ? '' : String(r.entry_id),
      hole_scores: (r.hole_scores && typeof r.hole_scores === 'object') ? r.hole_scores : null,
      bc: Array.isArray(r.bc) && r.bc.length ? r.bc.map(function(v){ return Number(v) || 0; }) : null,
      score_src: r.score_src ? String(r.score_src) : ''
    };
  }
  function grpRowIn(x){
    var o = grpRowOut(x || {});
    if (!o.start_time) o.start_time = grpTimes()[0].start;
    return o;
  }

  /* ---------------- 로컬 보관(DB 미설치·오프라인 대비) ---------------- */
  function grpLocalRows(){
    try { var v = JSON.parse(localStorage.getItem(GRP_ROWS_LS) || '{}'); return (v && typeof v === 'object') ? v : {}; } catch (e){ return {}; }
  }
  function grpLocalSettings(){
    try { var v = JSON.parse(localStorage.getItem(GRP_SET_LS) || '{}'); return (v && typeof v === 'object') ? v : {}; } catch (e){ return {}; }
  }
  function grpLocalPutRows(tour, rows){
    if (!tour) return;
    try {
      var all = grpLocalRows();
      all[tour] = rows.map(grpRowOut);
      localStorage.setItem(GRP_ROWS_LS, JSON.stringify(all));
    } catch (e){}
  }
  function grpLocalPutSettings(tour, set){
    if (!tour) return;
    try {
      var all = grpLocalSettings();
      all[tour] = set;
      localStorage.setItem(GRP_SET_LS, JSON.stringify(all));
    } catch (e){}
  }

  /* ---------------- 대회 · 일차 · 신청자 ---------------- */
  function grpTourNames(){
    var names = [], seen = {};
    var push = function(n){
      n = norm(n);
      if (!n || seen[n]) return;
      seen[n] = 1; names.push(n);
    };
    (adminData.entries || []).forEach(function(e){ push(e.tournament_name); });
    $$('[data-tour-card] h3').forEach(function(h){ push(h.textContent); });
    if (grp.tour) push(grp.tour);
    return names;
  }
  function grpEntriesOfTour(){
    var t = norm(grp.tour);
    return (adminData.entries || []).filter(function(e){ return norm(e.tournament_name) === t; });
  }
  function grpDayOptions(){
    var seen = {}, out = [];
    /* 관리자가 [일차별 정원]에서 미리 잡아 둔 일차도 함께 보여 줍니다(접수 전 준비용). */
    (grp.days || []).forEach(function(d){
      var v = String(d.play_date || d.label || '').trim();
      if (v === '' || seen[v]) return;
      seen[v] = 1; out.push(v);
    });
    grpEntriesOfTour().forEach(function(e){
      var v = String(e.play_date || '').trim();
      if (seen[v]) return;
      seen[v] = 1; out.push(v);
    });
    var num = function(s){ var m = /^(\d+)/.exec(s); return m ? Number(m[1]) : 999; };
    out.sort(function(a, b){
      if (a === '') return 1;
      if (b === '') return -1;
      var na = num(a), nb = num(b);
      if (na !== nb) return na - nb;
      return a < b ? -1 : (a > b ? 1 : 0);
    });
    return out;
  }
  function grpCandidates(){
    var out = [], seen = {};
    grpEntriesOfTour().forEach(function(e){
      if (String(e.status || '') === '취소') return;
      if (grp.day !== '' && norm(e.play_date) !== norm(grp.day)) return;
      if (grp.target === 'paid' && String(e.payment_status || 'pending') !== 'paid') return;
      var key = digits(e.member_phone) + '|' + norm(e.category);
      if (seen[key]) return;
      seen[key] = 1;
      out.push(e);
    });
    return out;
  }
  function grpQualifiedRows(){
    return (grp.rows || []).filter(function(r){ return r.stage === 'prelim' && r.qualified; });
  }

  /* ---------------- 시간 고정(Pin) ---------------- */
  function grpPinList(){
    var stage = grp.stage;
    var day = stage === 'final' ? '' : String(grp.day || '');
    return (grp.pins || []).filter(function(p){
      return p.stage === stage && norm(p.day_label) === norm(day);
    });
  }
  function grpPinOf(phone){
    var ph = digits(phone || '');
    if (!ph) return '';
    var list = grpPinList();
    for (var i = 0; i < list.length; i++){
      if (digits(list[i].member_phone) === ph) return String(list[i].start_time || '');
    }
    return '';
  }
  /* 시간 + (결선) 출발 홀까지 — 원하는 시간·홀에 먼저 고정할 때 */
  function grpPinObj(phone){
    var ph = digits(phone || '');
    if (!ph) return null;
    var list = grpPinList();
    for (var i = 0; i < list.length; i++){
      if (digits(list[i].member_phone) === ph){
        var st = String(list[i].start_time || '');
        if (!st) return null;
        return { start_time: st, hole_no: Number(list[i].hole_no) || 0 };
      }
    }
    return null;
  }
  /* 고정된 출발 홀만 읽기 (시간이 비어 있어도) */
  function grpPinHoleOf(phone){
    var ph = digits(phone || '');
    if (!ph) return 0;
    var list = grpPinList();
    for (var i = 0; i < list.length; i++){
      if (digits(list[i].member_phone) === ph) return Number(list[i].hole_no) || 0;
    }
    return 0;
  }
  function grpPinSet(phone, name, start, hole){
    var ph = digits(phone || '');
    if (!ph) return;
    var stage = grp.stage;
    var day = stage === 'final' ? '' : String(grp.day || '');
    grp.pins = (grp.pins || []).filter(function(p){
      return !(p.stage === stage && norm(p.day_label) === norm(day) && digits(p.member_phone) === ph);
    });
    var h = Math.max(0, Math.min(18, Number(hole) || 0));
    if (start) grp.pins.push({ stage: stage, day_label: day, member_phone: ph, member_name: String(name || ''), start_time: start, hole_no: h });
    else if (h) grp.pins.push({ stage: stage, day_label: day, member_phone: ph, member_name: String(name || ''), start_time: '', hole_no: h });
  }
  function grpPinCandidates(){
    var out = [], seen = {};
    if (grp.stage === 'final'){
      grpQualifiedRows().forEach(function(r){
        var ph = digits(r.member_phone);
        if (!ph || seen[ph]) return;
        seen[ph] = 1;
        out.push({ name: r.member_name, phone: ph, club: r.member_club, division: r.division });
      });
    } else {
      grpCandidates().forEach(function(e){
        var ph = digits(e.member_phone);
        if (!ph || seen[ph]) return;
        seen[ph] = 1;
        out.push({ name: e.member_name, phone: ph, club: e.member_club, division: grpDivOf(e) || '미구분' });
      });
    }
    out.sort(function(a, b){
      var da = GRP_DIVS.indexOf(a.division), db = GRP_DIVS.indexOf(b.division);
      if (da !== db) return (da < 0 ? 9 : da) - (db < 0 ? 9 : db);
      return String(a.name).localeCompare(String(b.name));
    });
    return out;
  }

  /* ---------------- 불러오기 · 저장 ---------------- */
  function grpEnsureDays(){
    if (!grp.tour) { grp.days = []; return Promise.resolve([]); }
    return rpc('kronos_entry_day_counts', { p_tournament_name: grp.tour }).then(function(r){
      grp.days = (r && r.ok && Array.isArray(r.data))
        ? r.data.map(function(d){ return { label: String(d.day_label || ''), play_date: String(d.play_date || '') }; })
        : [];
      return grp.days;
    }).catch(function(){ grp.days = []; return []; });
  }
  function grpEnsureEntries(){
    if (!adminHash) return Promise.resolve(adminData.entries || []);
    return rpc('kronos_admin_list_entries', { p_password: adminHash }).then(function(r){
      var d = r.data || {};
      if (r.ok && d.ok){
        adminData.entries = (Array.isArray(d.entries) ? d.entries : []).map(normPayRow)
          .concat(localEntries().map(normPayRow));
      } else if (!(adminData.entries || []).length){
        adminData.entries = localEntries().map(normPayRow);
      }
      return adminData.entries;
    }).catch(function(){
      if (!(adminData.entries || []).length) adminData.entries = localEntries().map(normPayRow);
      return adminData.entries;
    });
  }
  function grpLoad(){
    var tour = grp.tour;
    if (!tour){ grp.rows = []; grp.pins = []; grp.settings = grpSetNow(); grp.loaded = true; return Promise.resolve(); }
    return rpc('kronos_grouping_load', { p_password: adminHash, p_tournament_name: tour }).then(function(r){
      var d = r.data || {};
      if (r.ok && d.ok && Array.isArray(d.rows)){
        grp.rows = d.rows.map(grpRowIn);
        grp.settings = Object.assign({}, GRP_DEFAULT_SET, d.settings || {});
        grp.pins = Array.isArray(d.pins) ? d.pins.map(function(p){
          return { stage: p.stage === 'final' ? 'final' : 'prelim', day_label: String(p.day_label || ''),
                   member_phone: digits(p.member_phone), member_name: String(p.member_name || ''),
                   start_time: String(p.start_time || ''), hole_no: Number(p.hole_no) || 0 };
        }) : [];
        grp.source = 'db';
        grp.loaded = true;
        if (!grp.msg) grp.msg = '';
        scPinsSync();
        return;
      }
      grp.rows = (grpLocalRows()[tour] || []).map(grpRowIn);
      grp.settings = Object.assign({}, GRP_DEFAULT_SET, grpLocalSettings()[tour] || {});
      grp.pins = [];
      grp.source = 'local';
      grp.loaded = true;
      if (d.error === 'DENIED'){
        grp.tone = 'bad';
        grp.msg = 'DB가 관리자 비밀번호를 거부했습니다. 관리자 모드를 다시 열어 확인해 주세요.';
      } else if (r.status === 404 || r.status === 400){
        grp.tone = 'warn';
        grp.msg = 'DB에 조편성 함수가 아직 없습니다 — Supabase SQL Editor에서 supabase/add_tournament_grouping.sql 을 실행해 주세요. 지금은 이 브라우저에만 저장됩니다.';
      } else if (r.offline){
        grp.tone = 'warn';
        grp.msg = '서버에 연결할 수 없어 이 브라우저에 저장된 조편성만 보입니다.';
      } else {
        grp.tone = 'warn';
        grp.msg = '조편성을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';
      }
    }).catch(function(){
      grp.rows = []; grp.pins = []; grp.settings = grpSetNow(); grp.source = 'local'; grp.loaded = true;
      grp.tone = 'bad';
      grp.msg = '조편성을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';
    });
  }
  function grpScopeRows(stage, round, day){
    return (grp.rows || []).filter(function(r){
      if (stage === 'final') return r.stage === 'final' && Number(r.round_no) === Number(round);
      return r.stage === 'prelim' && norm(r.day_label) === norm(day);
    });
  }
  function grpSaveScope(stage, round, day, okMsg){
    var rows = grpScopeRows(stage, round, day);
    var payload = rows.map(grpRowOut);
    if (!adminHash || !grp.tour) return Promise.resolve({ ok: false });
    return rpc('kronos_grouping_save', {
      p_password: adminHash, p_tournament_name: grp.tour, p_stage: stage,
      p_round_no: Number(round) || 0, p_day_label: String(day || ''), p_rows: payload
    }).then(function(r){
      var d = r.data || {};
      if (r.ok && d.ok){
        grp.source = 'db';
        grpLocalPutRows(grp.tour, grp.rows);
        scPinsSync();
        if (okMsg) { grp.tone = 'ok'; grp.msg = okMsg + ' · DB 저장 완료'; }
        return { ok: true, saved: d.saved };
      }
      grpLocalPutRows(grp.tour, grp.rows);
      grp.source = 'local';
      grp.tone = 'warn';
      grp.msg = (r.status === 404 || r.status === 400)
        ? 'DB에 조편성 함수가 아직 없습니다 — supabase/add_tournament_grouping.sql 을 실행해 주세요. 지금은 이 브라우저에만 저장했습니다.'
        : (d.error === 'DENIED' ? 'DB가 관리자 비밀번호를 거부했습니다 — 다시 로그인해 주세요.'
                                : '서버에 저장하지 못해 이 브라우저에만 저장했습니다.');
      return { ok: false };
    }).catch(function(){
      grpLocalPutRows(grp.tour, grp.rows);
      grp.source = 'local';
      grp.tone = 'warn';
      grp.msg = '서버에 저장하지 못해 이 브라우저에만 저장했습니다.';
      return { ok: false };
    });
  }
  function grpSavePins(){
    var stage = grp.stage;
    var day = stage === 'final' ? '' : String(grp.day || '');
    var list = grpPinList().map(function(p){
      return { member_phone: p.member_phone, member_name: p.member_name, start_time: p.start_time, hole_no: Number(p.hole_no) || 0 };
    });
    if (!adminHash || !grp.tour) return Promise.resolve({ ok: false });
    return rpc('kronos_grouping_pins_save', {
      p_password: adminHash, p_tournament_name: grp.tour, p_stage: stage,
      p_day_label: day, p_pins: list
    }).then(function(r){
      var d = r.data || {};
      if (r.ok && d.ok){
        grp.tone = 'ok';
        grp.msg = '시간 고정 ' + list.length + '명을 저장했습니다 · [📌 지정 + 랜덤 실행]부터 적용됩니다.';
        return { ok: true, saved: d.saved };
      }
      grp.tone = 'warn';
      grp.msg = '시간 고정을 서버에 저장하지 못했습니다 — 이 화면의 설정으로는 적용됩니다.';
      return { ok: false };
    }).catch(function(){ return { ok: false }; });
  }
  /* ---------------- 조편성 방식 3가지 ---------------- */
  function grpModeSet(mode){
    grp.mode = (mode === 'pin' || mode === 'manual') ? mode : 'random';
    grp.pick = -1;
    grp.tone = '';
    grp.msg = grp.mode === 'manual'
      ? '수동(수기) 조편성 — 미배정 명단에서 선수를 눌러 타임·코스·조에 직접 배정하세요.'
      : (grp.mode === 'pin'
        ? '지정 + 랜덤 — 특정 선수의 시간을 먼저 고정한 뒤 [📌 지정 + 랜덤 실행]을 누르세요.'
        : '전체 랜덤 — 대상자 전체를 시간 고정 없이 무작위로 섞습니다.');
    renderGrouping();
    if (grp.mode === 'pin'){
      var d = document.querySelector('.adm-grp__pins');
      if (d) d.open = true;
    }
  }
  function grpRunDraw(usePins){
    if (grp.stage === 'final'){ grpDrawFinal(usePins); return; }
    grpDrawPrelim(usePins);
  }

  /* ---------------- 무작위 조편성 (예선) ----------------
     usePins = true  → [📌 지정 + 랜덤] : 시간 고정 선수를 먼저 그 타임에 배치
     usePins = false → [🎲 전체 랜덤]   : 고정을 무시하고 전원을 다시 섞음 */
  function grpDrawPrelim(usePins){
    var withPins = usePins !== false;
    if (!grp.tour){ grp.tone = 'bad'; grp.msg = '먼저 대회를 골라 주세요.'; return; }
    var cands = grpCandidates();
    if (!cands.length){
      grp.tone = 'bad';
      grp.msg = '조편성할 신청자가 없습니다 — 일차와 대상(입금완료/전체)을 확인해 주세요.';
      return;
    }
    var times = grpTimes();
    var byDiv = {}, skipped = [], mismatch = [], seen = {};
    var wantDiv = grpDivOfDay(grp.day);   /* 9일 일정 — 일차마다 부문이 정해져 있습니다 */
    cands.forEach(function(e){
      var d = grpDivOf(e);
      if (!d){ if (skipped.indexOf(String(e.member_name || '')) < 0) skipped.push(String(e.member_name || '')); return; }
      if (wantDiv && d !== wantDiv){ if (mismatch.indexOf(String(e.member_name || '')) < 0) mismatch.push(String(e.member_name || '')); return; }
      var key = d + '|' + digits(e.member_phone);
      if (seen[key]) return;
      seen[key] = 1;
      (byDiv[d] = byDiv[d] || []).push(e);
    });
    var rows = [];
    GRP_DIVS.forEach(function(div){
      var list = byDiv[div] || [];
      if (!list.length) return;
      var pinnedByStart = {}, free = [];
      list.forEach(function(e){
        var pin = withPins ? grpPinOf(e.member_phone) : '';
        if (pin && grpTimeIndex(pin) > -1) (pinnedByStart[pin] = pinnedByStart[pin] || []).push(e);
        else free.push(e);
      });
      free = grpSpreadByRegion(free);
      var tGroups = {};
      times.forEach(function(t){
        var ps = grpFisher((pinnedByStart[t.start] || []).slice());
        var gs = [], i;
        for (i = 0; i < ps.length; i += 4) gs.push(ps.slice(i, i + 4));
        tGroups[t.start] = gs;
      });
      var lap = 0;
      free.forEach(function(e){
        var placed = false, k, g;
        for (k = 0; k < times.length && !placed; k++){
          var gs = tGroups[times[k].start] || [];
          for (g = 0; g < gs.length; g++){
            if (gs[g].length < 4){ gs[g].push(e); placed = true; break; }
          }
        }
        if (placed) return;
        var start = times[lap % times.length].start;
        lap++;
        (tGroups[start] = tGroups[start] || []).push([e]);
      });
      times.forEach(function(t){
        /* 1) 타임 안에서 코스별로 묶고  2) 4명·3명으로 균등 재분할 — 2명·1명짜리 조를 없앱니다. */
        var byCourse = { AB: [], CD: [] }, cno = {};
        (tGroups[t.start] || []).forEach(function(chunk){
          var course = div === '남자부' ? 'AB' : (div === '여자부' ? 'CD' : (((byCourse.AB.length <= byCourse.CD.length) ? 'AB' : 'CD')));
          byCourse[course].push(chunk);
        });
        Object.keys(byCourse).forEach(function(course){
          var chunks = byCourse[course];
          if (!chunks.length) return;
          var flat = [];
          chunks.forEach(function(c){ c.forEach(function(e){ flat.push(e); }); });
          if (flat.length >= 7){
            var sizes = grpSplitSizes(flat.length), k = 0;
            chunks = sizes.map(function(sz){ var c = flat.slice(k, k + sz); k += sz; return c; });
          }
          var ck = t.start + '|' + course;
          chunks.forEach(function(chunk){
            cno[ck] = (cno[ck] || 0) + 1;
            chunk.forEach(function(e, si){
              rows.push(grpRowOut({
                stage: 'prelim', round_no: 0, day_label: grp.day, division: div,
                tee: t.tee, start_time: t.start, course: course, group_no: cno[ck], slot: si + 1,
                member_name: e.member_name, member_phone: e.member_phone, member_club: e.member_club,
                member_region: e.member_region, member_gender: e.member_gender, category: e.category,
                score: null, qualified: false, entry_id: e.id
              }));
            });
          });
        });
      });
    });
    if (!rows.length){
      grp.tone = 'bad';
      grp.msg = '조편성할 신청자가 없습니다 — 성별 또는 종목(혼성전)을 확인해 주세요.' + (skipped.length ? ' 성별 미확인 ' + skipped.length + '명: ' + skipped.join(', ') : '');
      return;
    }
    // 같은 범위의 기존 조편성을 새 결과로 교체 (예선 일차 기준)
    var keep = (grp.rows || []).filter(function(r){ return !(r.stage === 'prelim' && norm(r.day_label) === norm(grp.day)); });
    grp.rows = keep.concat(rows);
    var pinnedCount = withPins ? grpPinList().length : 0;
    grp.pick = -1;
    grp.tone = 'ok';
    grp.msg = '전체 랜덤 조편성 완료 — ' + rows.length + '명 · ' + grpGroupCount(rows) + '조' + grpRegionNote(rows) +
      (pinnedCount ? ' · 시간 고정 ' + pinnedCount + '명 우선 배치' : ' · 시간 고정 없이 전원 무작위') +
      (wantDiv ? ' · ' + grp.day + ' 부문 ' + wantDiv : '') +
      (mismatch.length ? ' · 다른 부문 ' + mismatch.length + '명 제외(' + mismatch.join(', ') + ')' : '') +
      (skipped.length ? ' · 성별 미확인 ' + skipped.length + '명 제외(' + skipped.join(', ') + ')' : '');
    grpSaveScope('prelim', 0, grp.day).then(function(){ renderGrouping(); });
  }
  function grpGroupCount(rows){
    var set = {};
    rows.forEach(function(r){ set[r.division + '|' + r.tee + '|' + r.start_time + '|' + r.course + '|' + r.group_no] = 1; });
    return Object.keys(set).length;
  }

  /* ---------------- 상위 50% 자동 선발 (커트라인 동타자 전원 진출) ----------------
     · 예선 한 그룹(부문) 상위 50%(올림)를 결선 진출로 뽑되,
       커트라인(예: 36번째) 선수의 **총타수와 같은 동타자는 백카운트 순위와 무관하게 전원** 진출합니다.
     · 최종 순위표의 등수·시상(백카운트)은 기존 공식 규칙 그대로입니다. */
  function grpQualify(){
    var stage = 'prelim';
    var list = grpScopeRows(stage, 0, grp.day);
    if (!list.length){ grp.tone = 'bad'; grp.msg = '먼저 그 일차의 무작위 조편성을 실행해 주세요.'; return; }
    var byDiv = {}, scored = 0, dnf = 0;
    list.forEach(function(r){
      (byDiv[r.division] = byDiv[r.division] || []).push(r);
      if (scState(r) === 2) scored++;
      else dnf++;
    });
    var picked = 0, total = 0, parts = [], tieNote = [];
    Object.keys(byDiv).forEach(function(div){
      var arr = byDiv[div];
      arr.sort(scCompare);   /* 총타 → 후반 9홀 합산 → 18→1홀 역순 (제20조 백카운트) */
      var finishers = arr.filter(function(r){ return scState(r) === 2; });
      var n = Math.max(1, Math.ceil(arr.length * (grp.ratio || 0.5)));
      n = Math.min(n, finishers.length);
      var cut = n > 0 ? scTotalOf(finishers[n - 1]) : null;
      arr.forEach(function(r){ r.qualified = false; });
      var cnt = 0;
      finishers.forEach(function(r){
        var t = scTotalOf(r);
        /* 커트라인 총타와 같으면(동타) 백카운트 순위와 상관없이 전원 진출 */
        var ok = (cut === null) || (t !== null && Number(t) <= Number(cut));
        r.qualified = ok;
        if (ok) cnt++;
      });
      if (cnt > n) tieNote.push(div + ' 커트라인 ' + cut + '타 동타 ' + (cnt - n) + '명 추가 진출');
      picked += cnt; total += arr.length;
      parts.push(div + ' ' + cnt + '/' + arr.length + '명' + (cnt > n ? ' (동타 +' + (cnt - n) + ')' : ''));
    });
    grp.tone = 'ok';
    grp.msg = '상위 50% 자동 선발 — ' + picked + '명 / 전체 ' + total + '명 (' + parts.join(' · ') + ')' +
      (tieNote.length ? ' · 동타자 전원 진출: ' + tieNote.join(' · ') : '') +
      (scored ? ' · 순위는 총타 → 후반 9홀 합산 → 18→1홀 역순(백카운트) 기준입니다.' : ' · 타수가 입력된 선수가 없어 입력 순서로 선발했습니다(타수를 입력하고 다시 실행하면 정확해집니다).') +
      (dnf ? ' · 불참·기권·미완주 ' + dnf + '명은 순위·선발에서 제외했습니다.' : '');
    grpSaveScope(stage, 0, grp.day).then(function(){ renderGrouping(); });
  }

  /* ---------------- 결선 교차 조편성 (랜덤 · 3~4인 · 지정 홀 대기조) ----------------
     · 결선 진출자(커트라인 동타자 포함)를 예선 순위와 무관하게 무작위(Fisher-Yates)로 섞습니다.
     · 교차 배정: 예선 오전 → 결선 오후 / 예선 오후 → 결선 오전, A·B → C·D / C·D → A·B
     · 시간 고정(Pin): 지정한 선수는 그 타임(원하면 그 출발 홀)에 먼저 배치하고, 나머지만 무작위로 채웁니다.
     · 한 타임·코스 18조(72명)를 넘으면 관리자가 지정한 홀에 'D-3-1'(지정 홀 D-3의 1번 대기조)로 배정합니다.
     · 조는 4명·3명만 — 2명·1명짜리 조가 생기지 않게 균등 분할합니다. */
  /* ---------------- 📩 예선 통과 안내 발송 ----------------
     진출자 확정(상위 50% + 커트라인 동타 전원) 후 **관리자가 명단을 최종 확인하고
     [확인했습니다 · 발송 준비 완료]를 눌러야** 발송 단계로 넘어갑니다.
     사업자(문자 API) 연동 전에는 이 화면에서 미리보기·일괄 복사만 하고,
     연동 후에는 같은 화면의 [발송] 이 실제 문자 API 로 나가도록 연결합니다. */
  var GRP_SEND_LS = 'kronos_grouping_sms_ready_v1';
  function grpSendKey(){ return String(grp.tour || '') + '|' + String(grp.day || ''); }
  function grpSendLog(){
    try { var v = JSON.parse(localStorage.getItem(GRP_SEND_LS) || '{}'); return (v && typeof v === 'object') ? v : {}; } catch (e){ return {}; }
  }
  function grpSendDone(){ return grpSendLog()[grpSendKey()] || null; }
  function grpSendMark(count){
    var log = grpSendLog();
    var d = new Date();
    var at = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2) +
             ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
    log[grpSendKey()] = { at: at, count: count };
    try { localStorage.setItem(GRP_SEND_LS, JSON.stringify(log)); } catch (e){}
    return log[grpSendKey()];
  }
  function grpSendCandidates(){
    return grpScopeRows('prelim', 0, grp.day).filter(function(r){ return r.qualified; });
  }
  function grpSendPanelHTML(){
    var rows = grpSendCandidates();
    var set = grpSetNow();
    var done = grpSendDone();
    var byDiv = {};
    rows.forEach(function(r){ (byDiv[r.division] = byDiv[r.division] || []).push(r); });
    var html = '<div class="adm-send" id="grpSendPanel">';
    html += '<div class="adm-send__hd"><b>📩 예선 통과 안내 발송</b>' +
      '<span>진출자 명단을 <b>최종 확인</b>한 뒤 [확인했습니다 · 발송 준비 완료]를 누르면 발송 단계로 넘어갑니다. 자동 발송은 되지 않습니다.</span>' +
      '<button type="button" class="adm-send__x" id="grpSendClose" aria-label="닫기">✕</button></div>';
    html += '<div class="adm-send__chips">' +
      '<span class="adm-send__chip"><b>' + rows.length + '</b>명 진출</span>' +
      '<span class="adm-send__chip">결선 회비 <b>' + (Number(set.final_fee) || 50000).toLocaleString('ko-KR') + '원</b></span>' +
      '<span class="adm-send__chip">' + (set.account ? aesc(set.account) : '입금 계좌 미입력') + '</span>' +
      '<span class="adm-send__chip">대상 일차 <b>' + aesc(grp.day || '—') + '</b> · ' + aesc(grpDivOfDay(grp.day) || '부문 자동') + '</span>' +
      (done ? '<span class="adm-send__chip is-done">✅ 발송 준비 완료 ' + aesc(done.at) + ' · ' + done.count + '명</span>' : '<span class="adm-send__chip is-warn">아직 발송 준비 전</span>') +
      '</div>';
    if (!rows.length){
      html += '<p class="adm-send__empty">결선 진출자가 없습니다 — 먼저 [✅ 상위 50% 자동 선발]을 실행해 주세요.</p></div>';
      return html;
    }
    html += '<div class="adm-send__tbl"><table><thead><tr><th>번호</th><th>부문</th><th>이름</th><th>연락처</th><th>예선 타수</th><th>결선 조</th></tr></thead><tbody>';
    var n = 0;
    ['남자부', '여자부', '혼성부'].forEach(function(div){
      (byDiv[div] || []).forEach(function(r){
        n++;
        html += '<tr><td class="no">' + n + '</td><td>' + aesc(div) + '</td><td class="nm">' + aesc(r.member_name || '') + '</td>' +
          '<td>' + aesc(fmtTel(r.member_phone) || '—') + '</td>' +
          '<td>' + (r.score === null || r.score === undefined ? '—' : r.score) + '</td>' +
          '<td>' + aesc(grpGroupLabelOfRow(r) || '—') + '</td></tr>';
      });
    });
    html += '</tbody></table></div>';
    html += '<div class="adm-send__acts">' +
      '<button type="button" class="adm-grp__btn" id="grpSendCopy">📋 안내 문구 복사</button>' +
      '<button type="button" class="adm-grp__btn" id="grpSendCsv">📇 명단 CSV</button>' +
      '<button type="button" class="adm-grp__btn adm-grp__btn--gold" id="grpSendOk">✅ 확인했습니다 · 발송 준비 완료</button>' +
      '<span class="adm-send__note">문자 API(사업자) 연동 전에는 <b>미리보기 · 일괄 복사</b>만 됩니다. 연동 후 이 버튼이 <b>실제 발송</b>으로 연결됩니다.</span>' +
      '</div>';
    html += '</div>';
    return html;
  }
  /* 예선 조 편성에서 한 팀(2인 1팀)을 가리키는 키 — 같은 조 1·2번 / 3·4번이 한 팀입니다. */
  function grpTeamKeyOf(p){
    if (!p) return '';
    var team = (Number(p.slot) || 1) <= 2 ? 1 : 2;
    return [p.day_label, p.start_time, p.course, p.group_no, team].join('|');
  }
  function grpFinalDayCount(quals){
    var chosen = Number(grp.finalDays) || 0;
    if (chosen >= 1 && chosen <= 3) return chosen;
    var per = {};
    quals.forEach(function(p){
      var k = p.division + '|' + grpFlipTee(p.tee) + '|' + grpFlipCourse(p.course);
      per[k] = (per[k] || 0) + 1;
    });
    var maxGroups = 1;
    Object.keys(per).forEach(function(k){ maxGroups = Math.max(maxGroups, Math.ceil(per[k] / 4)); });
    var perDay = 2 * (GRP_FINAL_HOLES + GRP_WAIT_MAX);   /* 한 일차 = 2타임 × (18조 + 대기조 2조) = 40조 */
    return Math.max(1, Math.min(3, Math.ceil(maxGroups / perDay)));
  }
  /* 결선 한 일차·한 타임·코스의 조 만들기 — 고정 선수를 먼저, 나머지는 무작위 순서로 */
  function grpBuildFinalGroups(players, times, course, cap, withPins, onPin){
    var glist = [];
    var pinned = [], free = [];
    players.forEach(function(p){
      var pin = withPins ? grpPinObj(p.member_phone) : null;
      if (pin && grpTimeIndex(pin.start_time) > -1){ p.__pin = pin; pinned.push(p); if (onPin) onPin(); }
      else { if (p.__pin) delete p.__pin; free.push(p); }
    });
    /* 시간 고정이 다른 타임을 가리키면 그 타임도 이 일차의 타임으로 함께 씁니다.
       (고정한 타임을 먼저 채워 그 조가 3~4명이 되게 합니다) */
    var extra = [];
    pinned.forEach(function(p){
      var st = p.__pin.start_time;
      if (times.indexOf(st) < 0 && extra.indexOf(st) < 0) extra.push(st);
    });
    var slots = extra.concat(times);
    var timeOf = function(start){ return grpTimeIndex(start) >= 0 ? start : times[0]; };
    var countAt = function(start){ return glist.filter(function(g){ return g.start === start; }).length; };
    var ensure = function(start, hole){
      for (var i = 0; i < glist.length; i++){
        if (glist[i].start === start && (!hole || glist[i].hole === Number(hole))) return glist[i];
      }
      var g = { start: start, hole: Number(hole) || 0, players: [] };
      glist.push(g);
      return g;
    };

    if (!pinned.length){
      /* 고정이 없으면 조 크기를 먼저 정해 4명·3명으로 균등 분할 — 2명·1명 조가 생기지 않습니다. */
      var sizes = grpSplitSizes(free.length);
      var perSlot = times.map(function(){ return []; });
      var sIdx = 0;
      sizes.forEach(function(){
        while (sIdx < times.length - 1 && perSlot[sIdx].length >= cap) sIdx++;
        var g = { start: times[sIdx], hole: 0, players: [] };
        perSlot[sIdx].push(g);
        glist.push(g);
      });
      var pool = grpSpreadByRegion(free);
      glist.forEach(function(g, i){
        var sz = sizes[i] || 0;
        g.players = pool.slice(0, sz);
        pool = pool.slice(sz);
      });
      return glist;
    }

    /* 1) 고정 선수 먼저 — 지정한 시간(·출발 홀)에 배치 */
    pinned.forEach(function(p){
      var pin = p.__pin;
      var start = pin.start_time;
      var g = null, i;
      if (pin.hole_no){
        g = ensure(start, pin.hole_no);
        if (g.players.length >= 4) g = null;
      }
      if (!g){
        for (i = 0; i < glist.length; i++){
          if (glist[i].start === start && glist[i].players.length < 4){ g = glist[i]; break; }
        }
      }
      if (!g) g = ensure(start, 0);
      g.players.push(p);
    });
    /* 2) 고정 조의 빈 자리를 먼저 채우고, 남은 선수는 이 일차의 타임 순서대로 새 조를 만듭니다. */
    var queue = grpSpreadByRegion(free);
    glist.forEach(function(g){
      while (g.players.length < 4 && queue.length) g.players.push(queue.shift());
    });
    var t2 = 0;
    while (queue.length){
      var arr2 = glist.filter(function(g){ return g.start === times[t2]; });
      if (arr2.length >= cap && t2 < times.length - 1){ t2++; continue; }
      glist.push({ start: times[t2], hole: 0, players: queue.splice(0, 4) });
    }
    /* 3) 1~2명짜리 조가 남으면 4명 조에서 옮겨 3명으로 맞춥니다(고정 선수는 그대로). */
    slots.forEach(function(t){
      grpFixSmallGroups(glist.filter(function(g){ return g.start === t; }));
    });
    return glist;
  }
  /* 조 번호 · 대기조 라벨 정리 — 1~18조는 출발 홀 번호가 곧 조 번호,
     18조를 넘는 조는 관리자 지정 홀의 'D-3-1'(1번 대기조)·'D-3-2' 가 됩니다. */
  function grpNumberFinalGroups(glist, times, course){
    var waitHole = grpWaitHoleFor(course);
    var starts = times.slice();
    glist.forEach(function(g){ if (starts.indexOf(g.start) < 0) starts.push(g.start); });
    var out = [];
    starts.forEach(function(start){
      var arr = glist.filter(function(g){ return g.start === start; });
      if (!arr.length) return;
      var used = {}, regular = 0;
      arr.forEach(function(g){
        if (g.hole >= 1 && g.hole <= GRP_FINAL_HOLES){ used[g.hole] = 1; regular++; }
      });
      var next = 1;
      arr.forEach(function(g){
        if (g.hole >= 1 && g.hole <= GRP_FINAL_HOLES) return;
        if (regular >= GRP_FINAL_HOLES){ g.hole = 0; return; }
        while (used[next]) next++;
        g.hole = next; used[next] = 1; regular++;
      });
      arr.sort(function(a, b){ return (a.hole || 99) - (b.hole || 99); });
      var waitK = 0;
      arr.forEach(function(g){
        if (g.hole >= 1 && g.hole <= GRP_FINAL_HOLES){
          g.group_no = g.hole; g.wait = false; g.hole_label = '';
        } else {
          waitK++;
          g.group_no = GRP_FINAL_HOLES + waitK;
          g.wait = true;
          g.hole_label = waitHole + '-' + waitK;
          var hn = grpHoleNoOfLabel(g.hole_label);
          if (hn) g.hole = hn;
        }
      });
      out = out.concat(arr);
    });
    return out;
  }
  function grpDrawFinal(usePins){
    var withPins = usePins !== false;
    var quals = grpQualifiedRows();
    if (!quals.length){
      grp.tone = 'bad';
      grp.msg = '먼저 예선 [상위 50% 자동 선발]을 실행해 주세요. (결선 진출자가 없습니다)';
      return;
    }
    var set = grpSetNow();
    var cap = GRP_FINAL_HOLES + GRP_WAIT_MAX;
    var byDiv = {};
    quals.forEach(function(r){ (byDiv[r.division] = byDiv[r.division] || []).push(r); });
    var rows = [], pinnedUsed = 0, waitCount = 0, waitLabels = [], dayParts = [], over = 0;
    GRP_DIVS.forEach(function(div){
      var list = (byDiv[div] || []).slice();
      if (!list.length) return;
      /* 9일 일정 — 부문이 곧 결선 일차입니다 (남자=결선 1일차·7일차 / 여자=2일차·8일차 / 혼성=3일차·9일차) */
      var round = grpRoundOfDiv(div) || 1;
      var dayLabel = '결선 ' + round + '일차';
      var buckets = {};
      list.forEach(function(p){
        var key = grpFlipTee(p.tee) + '|' + grpFlipCourse(p.course);
        (buckets[key] = buckets[key] || []).push(p);
      });
      var divGroups = 0;
      Object.keys(buckets).sort().forEach(function(key){
        var tee = key.split('|')[0], course = key.split('|')[1];
        var ps = buckets[key].slice();
        if (grpIsBestBall(div)){
          /* 혼성부(베스트볼 2인 1팀) — 팀 단위로 섞어 팀원이 같은 조에 이어지게 합니다.
             (예선 같은 조 1·2번 = 한 팀, 3·4번 = 다른 팀) */
          var tmap = {}, tkeys = [];
          ps.forEach(function(p){
            var tk = grpTeamKeyOf(p);
            if (!tmap[tk]){ tmap[tk] = []; tkeys.push(tk); }
            tmap[tk].push(p);
          });
          grpFisher(tkeys);
          ps = [];
          tkeys.forEach(function(tk){ tmap[tk].forEach(function(p){ ps.push(p); }); });
        } else {
          ps = grpSpreadByRegion(ps);   /* 순위와 무관한 무작위 + 같은 지역 분산 */
        }
        var times = tee === 'am' ? [set.am1, set.am2] : [set.pm1, set.pm2];
        var glist = grpBuildFinalGroups(ps, times, course, cap, withPins, function(){ pinnedUsed++; });
        glist = grpNumberFinalGroups(glist, times, course);
        glist.forEach(function(g){
          divGroups++;
          if (g.wait){ waitCount++; if (waitLabels.indexOf(g.hole_label) < 0) waitLabels.push(g.hole_label); }
          if (g.players.length > 4 || g.players.length < 3) over++;
          g.players.forEach(function(p, si){
            rows.push(grpRowOut({
              stage: 'final', round_no: round, day_label: dayLabel, division: div,
              tee: grpTeeOf(g.start) || tee, start_time: g.start, course: course,
              group_no: g.group_no, hole_label: g.hole_label || '', slot: si + 1,
              member_name: p.member_name, member_phone: p.member_phone, member_club: p.member_club,
              member_region: p.member_region, member_gender: p.member_gender, category: p.category,
              src_tee: p.tee, src_course: p.course, score: null, qualified: false, entry_id: p.entry_id
            }));
          });
        });
      });
      dayParts.push(grpDivShort(div) + ' 결선 ' + round + '일차(' + (GRP_FINAL_EVENT_DAY[round] || '') + ') ' + list.length + '명 · ' + divGroups + '조');
    });
    if (!rows.length){
      grp.tone = 'bad';
      grp.msg = '결선 조편성을 만들지 못했습니다 — 결선 진출자와 부문을 확인해 주세요.';
      return;
    }
    var keep = (grp.rows || []).filter(function(r){ return r.stage !== 'final'; });
    grp.rows = keep.concat(rows);
    var issues = grpCrossIssues(rows);
    grp.pick = -1;
    grp.tone = issues.length || over ? 'warn' : 'ok';
    grp.msg = '결선 교차 조편성 완료 — ' + rows.length + '명 · ' + grpGroupCount(rows) + '조 · ' + dayParts.join(' / ') +
      (waitCount ? ' · 대기조 ' + waitCount + '조(' + waitLabels.join(', ') + ')' : ' · 대기조 없음(72명 이내)') +
      (pinnedUsed ? ' · 시간 고정 ' + pinnedUsed + '명 우선 배치' : (withPins ? '' : ' · 시간 고정 없이 전원 무작위')) +
      ' · 진출자는 순위와 무관하게 무작위 배정' + grpRegionNote(rows) +
      (over ? ' · 3명 미만 조 ' + over + '개(부문 인원 부족 — 예선 진출자를 확인)' : '') +
      (issues.length ? ' · 교차 규칙 예외 ' + issues.length + '건(수동 고정/이동분 — 공지 전 확인)' : ' · 교차 규칙 위반 0건');
    var firstRound = grpRoundOfDiv(GRP_DIVS.filter(function(d){ return (byDiv[d] || []).length; })[0]) || 1;
    grp.stage = 'final';
    grp.round = firstRound;
    Promise.all([1, 2, 3].map(function(rd){ return grpSaveScope('final', rd, '결선 ' + rd + '일차'); })).then(function(){ renderGrouping(); });
  }

  /* ---------------- 교차 규칙 점검 ---------------- */
  function grpCrossIssues(rows){
    var bad = [];
    (rows || []).forEach(function(r){
      if (r.stage !== 'final') return;
      if (!r.src_tee && !r.src_course) return;
      if (r.src_tee && r.src_tee === r.tee) bad.push({ name: r.member_name, kind: '시간', from: r.src_tee, to: r.tee });
      else if (r.src_course && r.src_course === r.course) bad.push({ name: r.member_name, kind: '코스', from: r.src_course, to: r.course });
    });
    return bad;
  }

  /* ---------------- 조편성 화면 ---------------- */
  function loadGroupingData(){
    if (!adminOn) return Promise.resolve();
    var body = $('#admDataBody');
    if (body) body.innerHTML = '<div class="adm-empty">조편성 정보를 불러오는 중…</div>';
    grp.msg = ''; grp.tone = ''; grp.pick = -1;
    return grpEnsureEntries().then(function(){
      return grpEnsureDays();
    }).then(function(){
      var names = grpTourNames();
      if (!grp.tour || names.indexOf(grp.tour) < 0) grp.tour = names[0] || '';
      var days = grpDayOptions();
      if (grp.stage !== 'final' && days.indexOf(grp.day) < 0) grp.day = days[0] || '';
      return grpLoad();
    }).then(function(){
      renderGrouping();
    });
  }
  function grpScopedRows(){
    var list = grp.stage === 'final' ? grpScopeRows('final', grp.round, '') : grpScopeRows('prelim', 0, grp.day);
    if (grp.division === 'all') return list;
    return list.filter(function(r){ return r.division === grp.division; });
  }
  function grpGroupsOf(rows){
    var map = {}, out = [];
    rows.forEach(function(r){
      var k = [r.division, r.tee, r.start_time, r.course, r.group_no].join('|');
      if (!map[k]){
        map[k] = { division: r.division, tee: r.tee, start_time: r.start_time, course: r.course, group_no: r.group_no,
                   hole_label: '',
                   group_label: grpGroupLabel(r.stage === 'final' ? 'final' : 'prelim', r.day_label, r.round_no, r.start_time, r.course, r.division),
                   slots: [null, null, null, null] };
        out.push(map[k]);
      }
      if (r.hole_label) map[k].hole_label = r.hole_label;
      map[k].slots[Math.max(0, Math.min(3, r.slot - 1))] = r;
    });
    out.sort(function(a, b){
      var da = GRP_DIVS.indexOf(a.division), db = GRP_DIVS.indexOf(b.division);
      if (da !== db) return (da < 0 ? 9 : da) - (db < 0 ? 9 : db);
      if (a.tee !== b.tee) return a.tee === 'am' ? -1 : 1;
      if (a.start_time !== b.start_time) return a.start_time < b.start_time ? -1 : 1;
      if (a.course !== b.course) return a.course === 'AB' ? -1 : 1;
      return a.group_no - b.group_no;
    });
    return out;
  }
  function grpRenderPins(){
    var cands = grpPinCandidates();
    var times = grpTimes();
    var isFinal = grp.stage === 'final';
    var rows = cands.map(function(c){
      var pin = grpPinOf(c.phone);
      var obj = grpPinObj(c.phone);
      var hole = obj ? Number(obj.hole_no) || 0 : 0;
      return '<div class="adm-grp__pin">' +
        '<span class="adm-grp__pinname"><b>' + aesc(c.name || '—') + '</b><small>' + aesc(c.division || '') + (c.club ? ' · ' + aesc(c.club) : '') + '</small></span>' +
        '<select data-grp-pin="' + aesc(c.phone) + '" data-grp-pin-name="' + aesc(c.name || '') + '" aria-label="' + aesc(c.name || '') + ' 시간 고정">' +
          '<option value="">자동(무작위)</option>' +
          times.map(function(t){ return '<option value="' + aesc(t.start) + '"' + (pin === t.start ? ' selected' : '') + '>' + aesc(t.start) + ' · ' + grpTeeLabel(t.tee) + '</option>'; }).join('') +
        '</select>' +
        (isFinal
          ? '<select class="adm-grp__pinhole" data-grp-pinhole="' + aesc(c.phone) + '" data-grp-pin-name="' + aesc(c.name || '') + '" aria-label="' + aesc(c.name || '') + ' 출발 홀 고정">' +
              '<option value="0">홀 자동</option>' +
              (function(){ var o = ''; for (var h = 1; h <= 18; h++) o += '<option value="' + h + '"' + (hole === h ? ' selected' : '') + '>' + h + '번 홀</option>'; return o; })() +
            '</select>'
          : '') +
        '</div>';
    }).join('');
    var pinned = grpPinList().length;
    return '<details class="adm-grp__pins' + (grp.mode === 'pin' ? ' is-focus' : '') + '" open ' + (cands.length ? '' : 'hidden') + '>' +
      '<summary>⏱️ 특정 선수 시간' + (isFinal ? '·홀' : '') + ' 고정 <span id="grpPinCount">' + pinned + '명 고정</span><em>고정한 선수는 그 시간대(결선은 홀까지)에 먼저 배치되고, 나머지만 무작위로 채워집니다 ([📌 지정 + 랜덤 실행])</em></summary>' +
      '<div class="adm-grp__pinlist">' + rows + '</div></details>';
  }

  /* ---------------- ✍️ 수동(수기) 조편성 ---------------- */
  function grpManualScope(){
    var stage = grp.stage === 'final' ? 'final' : 'prelim';
    return {
      stage: stage,
      round: stage === 'final' ? (Number(grp.round) || 1) : 0,
      day: stage === 'final' ? ('결선 ' + (Number(grp.round) || 1) + '일차') : String(grp.day || '')
    };
  }
  function grpManualPool(){
    var sc = grpManualScope();
    var placed = {};
    grpScopeRows(sc.stage, sc.round, sc.day).forEach(function(r){ placed[digits(r.member_phone)] = 1; });
    var out = [];
    if (sc.stage === 'prelim'){
      grpCandidates().forEach(function(e){
        var ph = digits(e.member_phone);
        if (placed[ph]) return;
        var d = grpDivOf(e);
        if (!d) return;
        out.push({ name: String(e.member_name || ''), phone: ph, div: d, club: String(e.member_club || ''), src: null });
      });
    } else {
      grpQualifiedRows().forEach(function(r){
        var ph = digits(r.member_phone);
        if (placed[ph]) return;
        out.push({ name: r.member_name, phone: ph, div: r.division, club: r.member_club || '', src: r });
      });
    }
    var want = grp.man.div || (grp.division === 'all' ? '' : grp.division);
    if (want) out = out.filter(function(p){ return p.div === want; });
    out.sort(function(a, b){
      var da = GRP_DIVS.indexOf(a.div), db = GRP_DIVS.indexOf(b.div);
      if (da !== db) return da - db;
      return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0);
    });
    return out;
  }
  function grpManualTargets(){
    var sc = grpManualScope();
    var div = grp.man.div || (grp.division === 'all' ? '남자부' : grp.division);
    var time = grp.man.time || grpTimes()[0].start;
    var course = grp.man.course === 'CD' ? 'CD' : 'AB';
    var rows = grpScopeRows(sc.stage, sc.round, sc.day).filter(function(r){
      return r.division === div && r.course === course && String(r.start_time) === String(time);
    });
    var map = {};
    rows.forEach(function(r){
      var k = Number(r.group_no) || 1;
      map[k] = (map[k] || 0) + 1;
    });
    var out = [];
    var labels = {};
    rows.forEach(function(r){ if (r.hole_label) labels[Number(r.group_no)] = r.hole_label; });
    Object.keys(map).map(Number).sort(function(a, b){ return a - b; }).forEach(function(k){
      out.push({ no: k, used: map[k], hole_label: labels[k] || '' });
    });
    return { div: div, time: time, course: course, groups: out };
  }
  function grpRenderManual(){
    var sc = grpManualScope();
    var pool = grpManualPool();
    var tg = grpManualTargets();
    var times = grpTimes();
    var gno = Number(grp.man.group) || 0;
    var autoNo = 0;
    tg.groups.forEach(function(g){ if (g.used < 4 && !autoNo) autoNo = g.no; });
    var nextNo = tg.groups.length ? Math.max.apply(null, tg.groups.map(function(g){ return g.no; })) + 1 : 1;
    var target = gno || autoNo || nextNo;
    var html = '<div class="adm-grp__man" id="grpMan">';
    html += '<div class="adm-grp__manhd"><b>✍️ 수동(수기) 조편성</b><span>' +
      '아래 <b>미배정 명단</b>에서 선수를 누르면 오른쪽에서 고른 <b>타임·코스·조</b>로 들어갑니다. 표에서 <b>✕</b>를 누르면 다시 미배정으로 돌아옵니다. 빈 상태에서도 이렇게 직접 조를 짜서 [✅ 수동 조편성 확정]을 누르면 그대로 저장됩니다.</span></div>';
    html += '<div class="adm-grp__manbar">' +
      '<label class="adm-grp__f"><span>부문</span><select id="grpManDiv">' +
        GRP_DIVS.map(function(d){ return '<option value="' + aesc(d) + '"' + (d === tg.div ? ' selected' : '') + '>' + aesc(d) + '</option>'; }).join('') +
      '</select></label>' +
      '<label class="adm-grp__f"><span>타임</span><select id="grpManTime">' +
        times.map(function(t){ return '<option value="' + aesc(t.start) + '"' + (t.start === tg.time ? ' selected' : '') + '>' + aesc(t.start) + ' ' + grpTeeLabel(t.tee) + '</option>'; }).join('') +
      '</select></label>' +
      '<label class="adm-grp__f"><span>코스</span><select id="grpManCourse">' +
        ['AB', 'CD'].map(function(c){ return '<option value="' + c + '"' + (c === tg.course ? ' selected' : '') + '>' + grpCourseLabel(c) + ' 구장</option>'; }).join('') +
      '</select></label>' +
      '<label class="adm-grp__f"><span>조</span><select id="grpManGroup">' +
        '<option value="">자동 (빈 자리 → 새 조)</option>' +
        tg.groups.map(function(g){
          return '<option value="' + g.no + '"' + (gno === g.no ? ' selected' : '') + '>' + (g.hole_label || (g.no + '조')) + ' (' + g.used + '/4)</option>';
        }).join('') +
        '<option value="' + nextNo + '"' + (gno === nextNo ? ' selected' : '') + '>새 조 (' + nextNo + '조)</option>' +
      '</select></label>' +
      '<span class="adm-grp__manchip">' + (grpGroupLabel(sc.stage, sc.day, sc.round, tg.time, tg.course, tg.div) || '—') + ' · ' +
        grpCourseLabel(tg.course) + ' 구장 · ' + aesc(tg.div) + ' · ' + target + '조</span>' +
    '</div>';
    html += '<div class="adm-grp__manpool" id="grpManPool">' +
      (pool.length ? pool.map(function(p){
        return '<button type="button" class="adm-grp__manp" data-grp-man-add="' + aesc(p.phone) + '" data-grp-man-div="' + aesc(p.div) + '" title="' + aesc(p.div + ' · ' + p.club) + '">' +
          '<b>' + aesc(p.name) + '</b><small>' + aesc(p.div) + (p.club ? ' · ' + aesc(p.club) : '') + '</small></button>';
      }).join('') : '<span class="adm-grp__manempty">미배정 선수가 없습니다 — 모두 배정되었습니다. 다른 부문을 고르거나 표에서 ✕로 빼세요.</span>') +
    '</div>';
    html += '<div class="adm-grp__manacts">' +
      '<span id="grpManHint">미배정 <b>' + pool.length + '</b>명 · 배정 <b>' + grpScopeRows(sc.stage, sc.round, sc.day).length + '</b>명</span>' +
      '<button type="button" class="adm-grp__btn" id="grpManClear">↺ 이 범위 전체 비우기</button>' +
      '<button type="button" class="adm-grp__btn adm-grp__btn--gold" id="grpManSave">✅ 수동 조편성 확정</button>' +
    '</div></div>';
    return html;
  }
  function grpManualAdd(phone){
    var sc = grpManualScope();
    var pool = grpManualPool();
    var who = null;
    pool.forEach(function(p){ if (!who && p.phone === String(phone)) who = p; });
    if (!who){ grp.tone = 'warn'; grp.msg = '이미 배정된 선수입니다.'; return; }
    var tg = grpManualTargets();
    var rows = grpScopeRows(sc.stage, sc.round, sc.day);
    var same = rows.filter(function(r){
      return r.division === tg.div && r.course === tg.course && String(r.start_time) === String(tg.time);
    });
    var gno = Number(grp.man.group) || 0;
    if (!gno){
      var used = {};
      same.forEach(function(r){ var k = Number(r.group_no) || 1; used[k] = (used[k] || 0) + 1; });
      Object.keys(used).map(Number).sort(function(a, b){ return a - b; }).forEach(function(k){
        if (!gno && used[k] < 4) gno = k;
      });
      if (!gno){
        var maxNo = 0;
        Object.keys(used).forEach(function(k){ maxNo = Math.max(maxNo, Number(k)); });
        gno = maxNo + 1;
      }
    }
    var slot = 0;
    same.filter(function(r){ return Number(r.group_no) === gno; }).forEach(function(r){ slot = Math.max(slot, Number(r.slot) || 0); });
    if (slot >= 4){ grp.tone = 'bad'; grp.msg = gno + '조는 이미 4명입니다 — 다른 조를 고르세요.'; renderGrouping(); return; }
    var waitLabel = (sc.stage === 'final' && gno > GRP_FINAL_HOLES)
      ? (grpWaitHoleFor(tg.course) + '-' + (gno - GRP_FINAL_HOLES)) : '';
    var row = {
      stage: sc.stage, round_no: sc.round, day_label: sc.day, division: tg.div,
      tee: grpTeeOf(tg.time) || 'am', start_time: tg.time, course: tg.course,
      group_no: gno, hole_label: waitLabel, slot: slot + 1, member_name: who.name, member_phone: who.phone,
      member_club: who.club, member_gender: '', category: '', score: null, qualified: false,
      src_tee: who.src ? who.src.tee : '', src_course: who.src ? who.src.course : ''
    };
    grp.rows = grp.rows.concat([grpRowOut(row)]);
    grp.tone = 'ok';
    grp.msg = who.name + ' 님을 ' + tg.time + ' ' + grpCourseLabel(tg.course) + ' ' + (waitLabel || (gno + '조')) + ' ' + (slot + 1) + '번으로 배정했습니다 — [✅ 수동 조편성 확정]을 누르면 저장됩니다.';
    renderGrouping();
  }
  function grpManualRemove(idx){
    var r = grp.rows[idx];
    if (!r) return;
    grp.rows.splice(idx, 1);
    grp.pick = -1;
    grp.tone = 'warn';
    grp.msg = r.member_name + ' 님을 미배정 명단으로 돌렸습니다.';
    renderGrouping();
  }
  function grpManualClear(){
    var sc = grpManualScope();
    grp.rows = grp.rows.filter(function(r){
      if (sc.stage === 'final') return !(r.stage === 'final' && Number(r.round_no) === sc.round);
      return !(r.stage === 'prelim' && norm(r.day_label) === norm(sc.day));
    });
    grp.pick = -1;
    grp.tone = 'warn';
    grp.msg = '이 범위의 배정을 모두 비웠습니다 — 명단에서 선수를 눌러 다시 짜세요.';
    renderGrouping();
  }
  function grpManualSave(){
    var sc = grpManualScope();
    var rows = grpScopeRows(sc.stage, sc.round, sc.day);
    if (!rows.length){ grp.tone = 'bad'; grp.msg = '확정할 배정이 없습니다 — 명단에서 선수를 눌러 조를 먼저 짜 주세요.'; renderGrouping(); return; }
    var seen = {}, dup = [];
    rows.forEach(function(r){
      var k = digits(r.member_phone);
      if (seen[k]) dup.push(r.member_name);
      seen[k] = 1;
    });
    grp.tone = 'ok';
    grp.msg = '수동 조편성 확정 — ' + rows.length + '명 · ' + grpGroupCount(rows) + '조' +
      (dup.length ? ' · 중복 배정 ' + dup.length + '명(' + dup.join(', ') + ')' : '') + ' · 크로노스 + 연맹에 공지하려면 [📢 동시 공지]를 누르세요.';
    grpSaveScope(sc.stage, sc.round, sc.day).then(function(){ renderGrouping(); });
  }
  function grpCellHTML(r, idx){
    if (!r) return '<div class="adm-grp__cell is-empty">빈 자리</div>';
    var head = '<div class="adm-grp__ply" data-grp-pick="' + idx + '" role="button" tabindex="0" title="눌러서 다른 선수와 자리를 바꿉니다">' +
      '<b>' + aesc(r.member_name || '—') + '</b>' +
      '<small>' + aesc(r.member_club || r.member_gender || '') + '</small></div>';
    var body = '';
    var srcTag = r.score_src === 'qr' ? '<span class="adm-grp__srctag is-qr">QR</span>'
      : (r.score_src === 'csv' ? '<span class="adm-grp__srctag is-csv">CSV</span>'
      : (r.score_src === 'referee' ? '<span class="adm-grp__srctag is-ref">홀심판</span>' : ''));
    var holeTag = (r.hole_scores && typeof r.hole_scores === 'object')
      ? '<span class="adm-grp__srctag">' + Object.keys(r.hole_scores).length + '홀</span>' : '';
    if (r.stage === 'prelim'){
      body = srcTag + holeTag + '<input class="adm-grp__score" type="number" min="0" max="300" inputmode="numeric" value="' + (r.score === null || r.score === undefined ? '' : r.score) + '" data-grp-score="' + idx + '" aria-label="' + aesc(r.member_name || '') + ' 타수" placeholder="타수" />' +
        scParTagOf(r.course, r.score) +
        '<label class="adm-grp__qrow"><input type="checkbox" data-grp-qual="' + idx + '"' + (r.qualified ? ' checked' : '') + ' /> 결선 진출</label>';
    } else {
      body = '<span class="adm-grp__src">예선 ' + grpTeeLabel(r.src_tee) + ' ' + grpCourseLabel(r.src_course) + '</span>';
    }
    var mv = '<select class="adm-grp__mv" data-grp-move="' + idx + '" aria-label="' + aesc(r.member_name || '') + ' 시간 이동">' +
      '<option value="">이동/교체 ▾</option>' +
      grpTimes().map(function(t){ return '<option value="' + aesc(t.start) + '">' + aesc(t.start) + ' ' + grpTeeLabel(t.tee) + '로</option>'; }).join('') +
      '</select>';
    var holeBtn = '<button type="button" class="adm-grp__holesbtn" data-grp-holes="' + idx + '" title="홀별 타수를 조회·수정합니다 (관리자 전용 · 심판 전송분도 수정 가능)">🕳 1~18홀</button>';
    var delBtn = grp.mode === 'manual'
      ? '<button type="button" class="adm-grp__del" data-grp-del="' + idx + '" title="이 선수를 미배정 명단으로 돌립니다">✕</button>' : '';
    return '<div class="adm-grp__cell' + (r.qualified ? ' is-q' : '') + (grp.pick === idx ? ' is-pick' : '') + '">' + head + body + mv + holeBtn + delBtn + '</div>';
  }
  function grpTableHTML(groups){
    if (!groups.length){
      return '<div class="adm-grp__empty"><b>아직 조편성이 없습니다</b>' +
        (grp.stage === 'final'
          ? '예선 [상위 50% 자동 선발] 후 [🎯 결선 3일 교차 조편성]을 실행해 주세요.'
          : (grp.mode === 'manual'
              ? '위 ✍️ 수동(수기) 조편성 패널의 미배정 명단에서 선수를 눌러 조를 직접 짜 보세요.'
              : '대회·일차를 고르고 [🎲 전체 랜덤]을 눌러 주세요. (또는 [📌 지정 + 랜덤] · [✍️ 수동(수기) 조편성])')) + '</div>';
    }
    return '<table class="adm-grp__tbl"><thead><tr>' +
      ['부문', '타임', '코스', '그룹', '조', '1번', '2번', '3번', '4번'].map(function(h){ return '<th>' + h + '</th>'; }).join('') +
      '</tr></thead><tbody>' + groups.map(function(g){
        return '<tr>' +
          '<td class="div">' + aesc(g.division) + '</td>' +
          '<td class="tm">' + aesc(g.start_time) + '<br /><span class="cs">' + grpTeeLabel(g.tee) + '</span></td>' +
          '<td class="cs">' + grpCourseLabel(g.course) + '<br /><span class="cs">18홀</span></td>' +
          '<td class="gno"><b>' + (g.group_label || '—') + '</b><br /><span class="cs">' + grpCourseLabel(g.course) + ' 구장</span></td>' +
          '<td class="no">' + grpGroupTitleOf(g) + '</td>' +
          g.slots.map(function(r){
            if (!r) return '<td>' + grpCellHTML(null) + '</td>';
            return '<td>' + grpCellHTML(r, grp.rows.indexOf(r)) + '</td>';
          }).join('') +
        '</tr>';
      }).join('') + '</tbody></table>';
  }
  function grpStatHTML(){
    var scoped = grpScopedRows();
    var groups = grpGroupsOf(scoped);
    var quals = scoped.filter(function(r){ return r.qualified; }).length;
    var issues = grp.stage === 'final' ? grpCrossIssues(grpScopeRows('final', grp.round, '')) : [];
    var scored = scoped.filter(function(r){ return r.score !== null && r.score !== undefined; }).length;
    var chips = [
      '<span class="adm-grp__chip">대상 <b>' + scoped.length + '</b>명</span>',
      '<span class="adm-grp__chip">조 <b>' + groups.length + '</b></span>'
    ];
    if (grp.stage === 'prelim'){
      chips.push('<span class="adm-grp__chip">결선 진출 <b>' + quals + '</b>명</span>');
      chips.push('<span class="adm-grp__chip' + (scored ? '' : ' adm-grp__chip--warn') + '">타수 입력 <b>' + scored + '</b>명</span>');
    } else {
      chips.push('<span class="adm-grp__chip' + (issues.length ? ' adm-grp__chip--warn' : ' adm-grp__chip--ok') + '">교차 규칙 ' + (issues.length ? '예외 <b>' + issues.length + '</b>건' : '위반 <b>0</b>건') + '</span>');
      var waits = groups.filter(function(g){ return g.hole_label; });
      chips.push('<span class="adm-grp__chip' + (waits.length ? ' adm-grp__chip--warn' : '') + '">대기조 <b>' + waits.length + '</b>조' +
        (waits.length ? ' (' + waits.map(function(g){ return aesc(g.hole_label); }).join(' · ') + ')' : '') + '</span>');
      chips.push('<span class="adm-grp__chip">결선 일차 <b>' + (GRP_FINAL_PLAN[Number(grp.round)] || '') + '</b> (' + (GRP_FINAL_EVENT_DAY[Number(grp.round)] || '') + ')</span>');
    }
    if (grpPinList().length) chips.push('<span class="adm-grp__chip adm-grp__chip--warn">시간 고정 <b>' + grpPinList().length + '</b>명</span>');
    var small = groups.filter(function(g){ var n = g.slots.filter(function(x){ return !!x; }).length; return n > 0 && n < 3; });
    chips.push('<span class="adm-grp__chip' + (small.length ? ' adm-grp__chip--warn' : '') + '">2인 이하 조 <b>' + small.length + '</b>개</span>');
    chips.push('<span class="adm-grp__chip">PAR A·B <b>' + scParTotals('AB').tot + '</b> · C·D <b>' + scParTotals('CD').tot + '</b></span>');
    chips.push('<span class="adm-grp__chip">' + (grp.source === 'db' ? 'DB 저장' : '이 브라우저 저장') + '</span>');
    return chips.join('');
  }
  function grpPublishedList(){
    return grpNotices().filter(function(n){ return norm(n.tournament) === norm(grp.tour); });
  }
  function renderGrouping(){
    var body = $('#admDataBody');
    if (!body) return;
    var cnt = $('#admDataCount');
    var scoped = grpScopedRows();
    if (cnt) cnt.textContent = scoped.length + '명 · ' + grpGroupsOf(scoped).length + '조';
    var days = grp.stage === 'final' ? ['결선 1일차', '결선 2일차', '결선 3일차'] : grpDayOptions();
    var dayVal = grp.stage === 'final' ? ('결선 ' + grp.round + '일차') : (grp.day || '');
    var dayLabelOf = function(d){
      if (grp.stage === 'final'){
        var n = Number((/\d+/.exec(d) || [0])[0]) || 1;
        return d + ' · ' + (GRP_FINAL_PLAN[n] || '') + ' (' + (GRP_FINAL_EVENT_DAY[n] || '') + ')';
      }
      var dv = grpDivOfDay(d);
      return d + (dv ? ' · ' + dv : '');
    };
    var set = grpSetNow();
    var html = '<div class="adm-grp">';
    html += '<div class="adm-grp__hd">';
    html += '<label class="adm-grp__f"><span>대회</span><select id="grpTour">' + grpTourNames().map(function(n){ return '<option value="' + aesc(n) + '"' + (n === grp.tour ? ' selected' : '') + '>' + aesc(n) + '</option>'; }).join('') + '</select></label>';
    html += '<label class="adm-grp__f"><span>단계</span><select id="grpStage"><option value="prelim"' + (grp.stage === 'prelim' ? ' selected' : '') + '>예선 (6일)</option><option value="final"' + (grp.stage === 'final' ? ' selected' : '') + '>결선 (1~3일)</option></select></label>';
    html += '<label class="adm-grp__f"><span>' + (grp.stage === 'final' ? '결선 일차' : '예선 일차') + '</span><select id="grpDay">' + days.map(function(d){ return '<option value="' + aesc(d) + '"' + (d === dayVal ? ' selected' : '') + '>' + aesc(d ? dayLabelOf(d) : '일차 미지정') + '</option>'; }).join('') + '</select></label>';
    html += '<label class="adm-grp__f"><span>부문</span><select id="grpDivision">' +
      '<option value="all"' + (grp.division === 'all' ? ' selected' : '') + '>전체</option>' +
      GRP_DIVS.map(function(d){ return '<option value="' + aesc(d) + '"' + (grp.division === d ? ' selected' : '') + '>' + aesc(d) + '</option>'; }).join('') +
      '</select></label>';
    html += '<label class="adm-grp__f"><span>대상</span><select id="grpTarget"><option value="paid"' + (grp.target === 'paid' ? ' selected' : '') + '>입금완료</option><option value="all"' + (grp.target === 'all' ? ' selected' : '') + '>전체(입금대기 포함)</option></select></label>';
    html += '</div>';
    html += '<div class="adm-grp__plan">📅 <b>9일 일정</b> — 예선 <b>1일차 남자</b> · <b>2일차 여자</b> · <b>3일차 혼성</b> · <b>4일차 남자</b> · <b>5일차 여자</b> · <b>6일차 혼성</b> &nbsp;|&nbsp; 결선 <b>1일차(7일차) 남자 종일</b> · <b>2일차(8일차) 여자 종일</b> · <b>3일차(9일차) 혼성 + 시상식</b> <em>· 부문별 예선 1~16그룹(앞 8·뒤 8) / 결선 1~8그룹</em></div>';
    html += '<div class="adm-grp__times">';
    html += '<span class="ttl">⏱️ 4타임 <em>· 관리자 화면에서 수정</em></span>';
    html += '<label class="adm-grp__f"><span>오전 1차</span><input class="t" id="grpAm1" value="' + aesc(set.am1) + '" maxlength="5" inputmode="numeric" /></label>';
    html += '<label class="adm-grp__f"><span>오전 2차</span><input class="t" id="grpAm2" value="' + aesc(set.am2) + '" maxlength="5" inputmode="numeric" /></label>';
    html += '<label class="adm-grp__f"><span>오후 1차</span><input class="t" id="grpPm1" value="' + aesc(set.pm1) + '" maxlength="5" inputmode="numeric" /></label>';
    html += '<label class="adm-grp__f"><span>오후 2차</span><input class="t" id="grpPm2" value="' + aesc(set.pm2) + '" maxlength="5" inputmode="numeric" /></label>';
    html += '<label class="adm-grp__f"><span>결선 회비(원)</span><input class="fee" id="grpFee" value="' + (Number(set.final_fee) || 50000) + '" inputmode="numeric" /></label>';
    html += '<label class="adm-grp__f"><span>입금 계좌 안내</span><input class="acct" id="grpAcct" value="' + aesc(set.account) + '" maxlength="200" placeholder="예: 국민 000-0000-0000 (예금주 크로노스)" /></label>';
    html += '<button type="button" class="adm-grp__save" id="grpSetSave">시간·회비 저장</button>';
    html += '</div>';
    /* 🅿 결선 전용 — 대기조 홀 · 결선 일차 수 (18홀 = 72명 정원, 초과분은 지정 홀 -1 대기조) */
    if (grp.stage === 'final'){
      html += '<div class="adm-grp__times adm-grp__wait">';
      html += '<span class="ttl">🅿 대기조 홀 <em>· 72명(18조) 초과 시 초과 조를 이 홀에 「지정홀-1」로 배정</em></span>';
      html += '<label class="adm-grp__f"><span>대기조 홀</span><select id="grpWaitHole" aria-label="대기조를 배정할 홀">' +
        '<option value=""' + (grpWaitHole() ? '' : ' selected') + '>자동 (A·B→A-1 · C·D→C-1)</option>' +
        GRP_HOLE_LETTERS.map(function(c){
          return '<optgroup label="' + c + '코스 (' + (c === 'A' || c === 'C' ? '1~9번 홀' : '10~18번 홀') + ')">' + (function(){
            var o = '';
            for (var h = 1; h <= 9; h++){
              var v = c + '-' + h;
              o += '<option value="' + v + '"' + (grpWaitHole() === v ? ' selected' : '') + '>' + v + ' ' +
                '(' + (c === 'A' || c === 'C' ? h : (h + 9)) + '번 홀)</option>';
            }
            return o;
          })() + '</optgroup>';
        }).join('') + '</select></label>';
      html += '<span class="adm-grp__fixday">결선 일차 <b>부문별 고정</b> — 남자 결선 1일차(7일차) · 여자 2일차(8일차) · 혼성 3일차(9일차)</span>';
      html += '<span class="adm-grp__waitnote">지정 홀 예: <b>D-3</b>(D코스 3번 = 12번 홀) → 초과 조는 <b>D-3-1</b> 대기조(한 홀에 <b>-1·-2</b> 두 조까지). 74명이면 4명×17조 + 3명×2조(총 19조)로 나뉩니다. 지정 홀은 그 구장 코스의 홀을 고르세요(A·B 구장 → A·B / C·D 구장 → C·D).</span>';
      html += '</div>';
    }
    html += '<div class="adm-grp__modes" id="grpModes" role="group" aria-label="조편성 방식">' +
      '<button type="button" class="adm-mode' + (grp.mode === 'random' ? ' is-on' : '') + '" id="grpDraw" data-grp-mode="random">' +
        '<b>🎲 전체 랜덤</b>' +
        '<span>대상자 전체를 시간 고정 없이 3~4명 조로 무작위 편성 — 누르면 바로 실행합니다.</span>' +
      '</button>' +
      '<button type="button" class="adm-mode' + (grp.mode === 'pin' ? ' is-on' : '') + '" id="grpModePin" data-grp-mode="pin">' +
        '<b>📌 지정 + 랜덤</b>' +
        '<span>특정 선수를 원하는 타임(08·10·13·15시)에 먼저 고정하고, 나머지만 무작위로 채우기.</span>' +
      '</button>' +
      '<button type="button" class="adm-mode' + (grp.mode === 'manual' ? ' is-on' : '') + '" id="grpModeManual" data-grp-mode="manual">' +
        '<b>✍️ 수동(수기) 조편성</b>' +
        '<span>원하는 타임·조에 선수를 직접 배정해 그대로 확정 — 빈 상태에서도 직접 조를 짜서 만들 수 있습니다.</span>' +
      '</button>' +
    '</div>';
    html += '<div class="adm-grp__acts">' +
      '<button type="button" class="adm-grp__btn adm-grp__btn--main" id="grpDraw" data-grp-mode="random">🎲 전체 랜덤 실행</button>' +
      '<button type="button" class="adm-grp__btn adm-grp__btn--gold" id="grpPinRun">📌 지정 + 랜덤 실행</button>' +
      '<button type="button" class="adm-grp__btn" id="grpDrawAgain">🔁 재추첨</button>' +
      '<button type="button" class="adm-grp__btn" id="grpQualify"' + (grp.stage === 'final' ? ' disabled' : '') + '>✅ 상위 50% 자동 선발</button>' +
      '<button type="button" class="adm-grp__btn adm-grp__btn--gold" id="grpFinal">🎯 결선 교차 조편성</button>' +
      '<button type="button" class="adm-grp__btn" id="grpSms">📋 통과자 문자 문구 복사</button>' +
      '<button type="button" class="adm-grp__btn adm-grp__btn--send" id="grpSmsSend">📩 예선 통과 안내 보내기</button>' +
      '<button type="button" class="adm-grp__btn" id="grpQualCsv">📇 통과자 명단 CSV</button>' +
      '<button type="button" class="adm-grp__btn" id="grpCsv">⬇ 엑셀(CSV)</button>' +
      '<button type="button" class="adm-grp__btn" id="grpPrint">🖨 인쇄 미리보기</button>' +
      '<button type="button" class="adm-grp__btn adm-grp__btn--sc" id="grpScorecard">🖨️ 스코어카드 인쇄</button>' +
      '<button type="button" class="adm-grp__btn adm-grp__btn--par" id="grpParSet">⛳ 구장별 PAR 설정</button>' +
      '<button type="button" class="adm-grp__btn adm-grp__btn--ref" id="grpRefSheets">⚖️ 홀 전담 심판 링크/PIN</button>' +
      '<button type="button" class="adm-grp__btn" id="grpScoreCsv">📥 점수 CSV 불러오기</button>' +
      '<button type="button" class="adm-grp__btn adm-grp__btn--bulk" id="grpScoreBulk">📥 점수 일괄 반영(업로드)</button>' +
      '<button type="button" class="adm-grp__btn" id="grpRankPrint">🏆 순위표 A4 인쇄</button>' +
      '<button type="button" class="adm-grp__btn" id="grpRankPublish">📢 최종 순위 동시 공지</button>' +
      '<button type="button" class="adm-grp__btn adm-grp__btn--live' + (grp.settings && grp.settings.live_on ? ' is-on' : '') + '" id="grpLiveToggle">📡 실시간 순위 공개 ' + (grp.settings && grp.settings.live_on ? 'ON' : 'OFF') + '</button>' +
      '<button type="button" class="adm-grp__btn adm-grp__btn--pub" id="grpPublish"' + (grpBusy ? ' disabled' : '') + '>📢 크로노스 + 연맹 동시 공지</button>' +
      '</div>';
    html += '<div class="adm-grp__stat">' + grpStatHTML() + '</div>';
    if (grp.msg) html += '<p class="adm-grp__msg' + (grp.tone === 'bad' ? ' is-bad' : (grp.tone === 'ok' ? ' is-ok' : '')) + '">' + aesc(grp.msg) + '</p>';
    html += '<p class="adm-grp__hint"><b>시간 고정</b>은 [📌 지정 + 랜덤]에서 정합니다(결선은 <b>시간 + 출발 홀</b>까지 지정). <b>선수 이름을 누른 뒤 다른 선수를 누르면 자리를 맞바꿀 수 있게 됩니다.</b> [이동/교체 ▾]에서 시간대를 고르면 빈 자리 또는 새 조로 옮겨집니다(자동 저장). [🎲 전체 랜덤]은 고정을 무시하고 전원을 다시 섞습니다. 결선은 <b>순위와 무관하게 무작위</b>로 편성되고, <b>72명(18조)을 넘는 조는 지정 홀 「-1」 대기조</b>로 배정됩니다.</p>';
    html += grpRenderPins();
    if (grp.sendOpen) html += grpSendPanelHTML();
    if (grp.mode === 'manual') html += grpRenderManual();
    html += '<div class="adm-grp__wrap">' + grpTableHTML(grpGroupsOf(scoped)) + '</div>';
    if (grp.sms) html += '<div class="adm-grp__sms"><div class="adm-grp__smshd"><b>📋 예선 통과자 문자 문구</b><span>복사해서 문자 발송에 붙여 넣으세요 (개별 이름은 명단 참고)</span></div><textarea id="grpSmsBox" rows="9" readonly>' + aesc(grp.sms) + '</textarea></div>';
    var pubs = grpPublishedList();
    html += '<div class="adm-grp__pub"><h4>📢 이 대회의 동시 공지 (' + pubs.length + '건) — 크로노스 홈페이지 + 연맹 알림마당</h4>' +
      (pubs.length ? pubs.map(function(n){
        return '<div class="adm-grp__pubrow"><span>' + aesc(n.created || '') + '</span><b>' + aesc(n.title || '') + '</b>' +
          '<span class="go"><button type="button" data-grp-view="' + aesc(n.id) + '">보기</button>' +
          '<button type="button" class="del" data-grp-unpub="' + aesc(n.id) + '">내리기</button></span></div>';
      }).join('') : '<div class="adm-grp__pubrow">아직 게시된 공지가 없습니다 — 조편성을 확정한 뒤 [📢 크로노스 + 연맹 동시 공지]를 눌러 주세요.</div>') +
      '</div>';
    html += '</div>';
    body.innerHTML = html;
    paintAdmChrome();
  }

  /* ---------------- 이동 · 교체 ---------------- */
  function grpMove(idx, start){
    var r = (grp.rows || [])[idx];
    if (!r || !start) return;
    var ti = grpTimeIndex(start);
    if (ti < 0){ grp.tone = 'bad'; grp.msg = '시간 형식이 맞지 않습니다.'; renderGrouping(); return; }
    var tee = ti < 2 ? 'am' : 'pm';
    var scope = grpScopeRows(r.stage, r.round_no, r.day_label).filter(function(x){
      return x.division === r.division && x.course === r.course;
    });
    var groups = {};
    scope.forEach(function(x){
      var k = x.tee + '|' + x.start_time + '|' + x.group_no;
      (groups[k] = groups[k] || []).push(x);
    });
    var targetKey = null, maxNo = 0;
    Object.keys(groups).forEach(function(k){
      var arr = groups[k];
      if (arr[0].tee !== tee || arr[0].start_time !== start) return;
      maxNo = Math.max(maxNo, arr[0].group_no);
      if (!targetKey && arr.length < 4) targetKey = k;
    });
    var newNo = targetKey ? groups[targetKey][0].group_no : (maxNo + 1);
    var used = (targetKey ? groups[targetKey] : []).filter(function(x){ return x !== r; }).map(function(x){ return x.slot; });
    var slot = 1;
    while (used.indexOf(slot) > -1 && slot < 4) slot++;
    if (used.length >= 4){ grp.tone = 'bad'; grp.msg = '그 조는 이미 4명입니다 — 다른 시간대나 [새 조]로 옮겨 주세요.'; renderGrouping(); return; }
    r.tee = tee; r.start_time = start; r.group_no = newNo; r.slot = slot;
    if (r.stage === 'final'){
      r.hole_label = (Number(newNo) > GRP_FINAL_HOLES)
        ? (grpWaitHoleFor(r.course) + '-' + (Number(newNo) - GRP_FINAL_HOLES)) : '';
    }
    grp.pick = -1;
    grp.tone = 'warn';
    grp.msg = r.member_name + ' 님을 ' + start + ' ' + (r.hole_label ? (r.hole_label + ' 대기조') : (newNo + '조')) + ' ' + slot + '번으로 옮겼습니다.';
    grpSaveScope(r.stage, r.round_no, r.day_label).then(function(){ renderGrouping(); });
  }
  function grpSwap(i, j){
    var a = (grp.rows || [])[i], b = (grp.rows || [])[j];
    if (!a || !b) return;
    if (a === b){ grp.pick = -1; renderGrouping(); return; }
    if (a.stage !== b.stage || a.division !== b.division || Number(a.round_no) !== Number(b.round_no) || norm(a.day_label) !== norm(b.day_label)){
      grp.tone = 'bad';
      grp.msg = '같은 단계·같은 일차·같은 부문 선수끼리만 자리를 바꿀 수 있습니다.';
      grp.pick = -1;
      renderGrouping();
      return;
    }
    ['member_name', 'member_phone', 'member_club', 'member_gender', 'category', 'src_tee', 'src_course', 'score', 'qualified', 'entry_id'].forEach(function(k){
      var t = a[k]; a[k] = b[k]; b[k] = t;
    });
    grp.pick = -1;
    grp.tone = 'warn';
    grp.msg = '두 선수의 자리를 맞바꿨습니다 — 자동 저장했습니다.';
    grpSaveScope(a.stage, a.round_no, a.day_label).then(function(){ renderGrouping(); });
  }

  /* ---------------- 문자 문구 · CSV ---------------- */
  function grpSmsText(){
    var set = grpSetNow();
    var scopeDay = grp.stage === 'final' ? '' : grp.day;
    var rows = (scopeDay !== '' ? grpScopeRows('prelim', 0, scopeDay) : (grp.rows || []));
    var quals = rows.filter(function(r){ return r.qualified; });
    var fee = Number(set.final_fee || 50000).toLocaleString('ko-KR');
    var lines = [];
    lines.push('[크로노스 × KPPGF] ' + grp.tour + ' 결선 진출 안내');
    lines.push('');
    lines.push('{이름} 님, 예선 ' + (scopeDay || '') + ' 상위 50%에 선발되어 결선에 진출하셨습니다.');
    lines.push('· 결선 일정: 결선 1·2·3일차 (조편성표는 홈페이지 공지와 문자로 안내)');
    lines.push('· 결선 회비: ' + fee + '원 입금 부탁드립니다.');
    lines.push('· 입금 계좌: ' + (set.account || '(대회 본부 계좌 안내)') );
    lines.push('· 입금 기한: 공지 후 3일 이내 (미입금 시 결선 진출이 취소됩니다)');
    lines.push('· 문의: 크로노스 대회 본부 ' + notifyPhoneNow());
    lines.push('');
    lines.push('[결선 진출자 명단 ' + quals.length + '명]');
    quals.forEach(function(r, i){
      lines.push((i + 1) + '. ' + r.member_name + ' ' + fmtTel(r.member_phone) + ' · ' + r.division + ' · 예선 ' + r.day_label + (r.score !== null && r.score !== undefined ? ' · ' + r.score + '타' : ''));
    });
    return lines.join('\n');
  }
  function grpCopyText(txt){
    var box = $('#grpSmsBox');
    try { if (box){ box.focus(); box.select(); } } catch (e){}
    if (navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(txt).catch(function(){});
    }
    return true;
  }
  function grpDownloadQualCsv(){
    var rows = grpScopeRows('prelim', 0, grp.day).filter(function(r){ return r.qualified; });
    if (!rows.length){ toast('결선 진출자가 없습니다', '먼저 [✅ 상위 50% 자동 선발]을 실행해 주세요'); return; }
    var out = rows.map(function(r, i){
      return [i + 1, r.member_name, fmtTel(r.member_phone), r.member_club || '', r.division,
              r.day_label, r.start_time, grpCourseLabel(r.course),
              (r.score === null || r.score === undefined) ? '' : r.score, '결선 진출'];
    });
    downloadCSV('크로노스_결선진출자명단_' + ymdNow() + '.csv',
      ['번호', '이름', '연락처', '소속클럽', '부문', '예선 일차', '예선 타임', '예선 코스', '예선 타수', '구분'], out);
    toast('결선 진출자 ' + out.length + '명을 CSV로 내려받았습니다', '문자 발송용 연락처 명단 · UTF-8 BOM');
  }
  function grpDownloadCsv(){
    var rows = grpScopedRows();
    if (!rows.length){ toast('내려받을 조편성이 없습니다', '먼저 조편성을 실행해 주세요'); return; }
    var groups = grpGroupsOf(rows);
    var out = [];
    groups.forEach(function(g){
      g.slots.forEach(function(r, i){
        out.push([
          g.division, g.group_label || '', g.start_time, grpTeeLabel(g.tee), grpCourseLabel(g.course), (g.hole_label || (g.group_no + '조')), (i + 1) + '번',
          r ? r.member_name : '', r ? fmtTel(r.member_phone) : '', r ? (r.member_club || '') : '',
          (r && r.score !== null && r.score !== undefined) ? r.score : '', (r && r.qualified) ? '진출' : '',
          (r && r.stage === 'final') ? (grpTeeLabel(r.src_tee) + ' ' + grpCourseLabel(r.src_course)) : ''
        ]);
      });
    });
    downloadCSV('크로노스_조편성_' + (grp.stage === 'final' ? ('결선' + grp.round + '일차') : grp.day || '예선') + '_' + ymdNow() + '.csv',
      ['부문', '그룹', '타임', '오전/오후', '코스', '조', '순번', '이름', '연락처', '소속', '타수', '결선진출', '예선 타임·코스'], out);
    toast('조편성 ' + out.length + '줄을 엑셀(CSV)로 내려받았습니다', 'UTF-8 BOM 포함 — 엑셀에서 한글이 깨지지 않습니다');
  }

  /* ---------------- 동시 공지 (크로노스 + 연맹) ---------------- */
  function grpTourDate(){
    var found = '';
    grpEntriesOfTour().forEach(function(e){
      if (found) return;
      var v = String(e.tournament_date || '');
      if (/^\d{4}-\d{2}-\d{2}/.test(v)) found = v.slice(0, 10);
    });
    if (found) return found;
    var card = null;
    $$('[data-tour-card]').forEach(function(c){ if (!card && norm(c.querySelector('h3') && c.querySelector('h3').textContent) === norm(grp.tour)) card = c; });
    if (card){
      var m = /(\d{4})\s*[.\-\/]\s*(\d{1,2})\s*[.\-\/]\s*(\d{1,2})/.exec(card.textContent || '');
      if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
    }
    return '';
  }
  function grpNoticeId(stage, round, day){
    var key = [grp.tour, stage, round, day].join('|');
    var h = 0, i;
    for (i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
    return 'g' + (stage === 'final' ? 'f' + round : 'p') + '-' + h.toString(36);
  }
  function grpNoticeBody(stage, round, day, rows){
    var set = grpSetNow();
    var groups = grpGroupsOf(rows);
    var lines = [];
    var label = stage === 'final' ? ('결선 ' + round + '일차') : ('예선 ' + day);
    lines.push('■ ' + grp.tour);
    lines.push('· ' + label + ' 조편성표 — ' + rows.length + '명 · ' + groups.length + '조 (조당 3~4인' + (groups.some(function(g){ return g.hole_label; }) ? ' · 대기조 포함' : '') + ')');
    lines.push('· 그룹 번호: ' + (stage === 'final' ? '결선 1~24그룹' : '예선 1~48그룹') +
               ' (A·B 구장이 앞 번호, C·D 구장이 뒤 번호 — 예: ' +
               (groups[0] && groups[0].group_label ? groups[0].group_label : '1그룹') + ' · ' +
               grpCourseLabel(groups[0] ? groups[0].course : 'AB') + ' 구장)');
    lines.push('· 4타임: 오전 ' + set.am1 + ' · ' + set.am2 + ' / 오후 ' + set.pm1 + ' · ' + set.pm2);
    lines.push('· 코스: A·B(18홀) / C·D(18홀)');
    lines.push('· 시간대는 접수 시 선택하지 않으며, 대회 본부가 무작위로 배정했습니다.');
    if (stage === 'final') lines.push('· 결선은 예선과 오전↔오후, A·B↔C·D 코스를 바꿔 편성했습니다.');
    lines.push('');
    var divs = GRP_DIVS.filter(function(d){ return groups.some(function(g){ return g.division === d; }); });
    divs.forEach(function(div){
      lines.push('【' + div + '】');
      var timesSeen = [], t2 = [];
      groups.forEach(function(g){
        if (g.division !== div) return;
        var key = g.tee + '|' + g.start_time + '|' + g.course;
        if (timesSeen.indexOf(key) < 0){ timesSeen.push(key); t2.push({ tee: g.tee, start: g.start_time, course: g.course }); }
      });
      t2.forEach(function(t){
        var gl = grpGroupLabel(stage, day, round, t.start, t.course, div);
        lines.push('▸ ' + (gl ? gl + ' · ' : '') + t.start + ' ' + grpTeeLabel(t.tee) + ' · ' + grpCourseLabel(t.course) + ' 구장');
        groups.forEach(function(g){
          if (g.division !== div || g.tee !== t.tee || g.start_time !== t.start || g.course !== t.course) return;
          var names = g.slots.map(function(r){ return r ? r.member_name : ''; }).filter(function(n){ return n; });
          lines.push('  ' + (g.hole_label ? (g.hole_label + ' 대기조') : (g.group_no + '조')) + '  ' + names.join(' · '));
        });
      });
      lines.push('');
    });
    lines.push('※ 조 편성은 대회 본부 사정에 따라 일부 조정될 수 있습니다.');
    lines.push('※ 문의: 크로노스 대회 본부 ' + notifyPhoneNow());
    var txt = lines.join('\n');
    if (txt.length > 30000){
      txt = txt.slice(0, 29800) + '\n…(전체 조편성표는 크로노스 홈페이지 [대회 조편성 공지]에서 확인해 주세요)';
    }
    return txt;
  }
  function grpPublish(){
    if (grpBusy) return;
    var stage = grp.stage;
    var round = stage === 'final' ? grp.round : 0;
    var day = stage === 'final' ? ('결선 ' + grp.round + '일차') : String(grp.day || '');
    var rows = grpScopeRows(stage, round, day);
    if (!rows.length){ grp.tone = 'bad'; grp.msg = '공지할 조편성이 없습니다 — 먼저 조편성을 실행해 주세요.'; renderGrouping(); return; }
    var body = grpNoticeBody(stage, round, day, rows);
    var id = grpNoticeId(stage, round, day);
    var title = '[조편성] ' + grp.tour + ' · ' + (stage === 'final' ? ('결선 ' + round + '일차') : ('예선 ' + day)) + ' 조편성표';
    title = title.slice(0, 118);
    var notice = {
      id: id, cat: 'contest', title: title, body: body,
      date: grpTourDate(), link: GRP_LINK, pinned: false,
      tournament: grp.tour, stage: stage, round_no: round, day_label: day,
      rows: rows.map(function(r){
        return { division: r.division, tee: r.tee, start_time: r.start_time, course: r.course,
                 group_no: r.group_no, hole_label: r.hole_label || '', slot: r.slot, member_name: r.member_name,
                 member_club: r.member_club, score: r.score, qualified: !!r.qualified };
      })
    };
    if (!adminHash){ grp.tone = 'bad'; grp.msg = '관리자 로그인이 필요합니다.'; renderGrouping(); return; }
    grpBusy = true;
    grp.tone = 'warn';
    grp.msg = '크로노스 + 연맹 동시 공지 올리는 중…';
    renderGrouping();
    rpc('kronos_grouping_publish', { p_password: adminHash, p_notice: notice }).then(function(r){
      grpBusy = false;
      var d = r.data || {};
      if (r.ok && d.ok){
        var today = new Date();
        var ymd = today.getFullYear() + '-' + ('0' + (today.getMonth() + 1)).slice(-2) + '-' + ('0' + today.getDate()).slice(-2);
        var rec = Object.assign({}, notice, { created: ymd, updated: ymd, sample: false, source: 'kronos_grouping' });
        contentMap['kronos.grouping.notice.' + id] = JSON.stringify(rec);
        contentMap['kppgf.notice.' + id] = JSON.stringify(Object.assign({}, rec, { rows: undefined }));
        signalContent();
        grp.tone = 'ok';
        grp.msg = '동시 공지 완료 — 크로노스 홈페이지 [대회 조편성 공지]와 연맹 알림마당(대회공지)에 똑같이 올렸습니다.';
        toast('크로노스 + 연맹 동시 공지 완료', title);
        renderGrouping();
        return;
      }
      if (d.error === 'DENIED'){
        grp.tone = 'bad';
        grp.msg = 'DB가 관리자 비밀번호를 거부했습니다 — 관리자 모드를 다시 열어 주세요.';
      } else if (r.status === 404 || r.status === 400){
        grp.tone = 'bad';
        grp.msg = 'DB에 동시 공지 함수가 아직 없습니다 — supabase/add_tournament_grouping.sql 을 실행해 주세요.';
      } else {
        grp.tone = 'bad';
        grp.msg = '동시 공지를 올리지 못했습니다. 잠시 후 다시 시도해 주세요.';
      }
      renderGrouping();
    }).catch(function(){
      grpBusy = false;
      grp.tone = 'bad';
      grp.msg = '동시 공지를 올리지 못했습니다. 잠시 후 다시 시도해 주세요.';
      renderGrouping();
    });
  }
  function grpUnpublish(id){
    if (!adminHash || !id) return;
    rpc('kronos_grouping_unpublish', { p_password: adminHash, p_id: String(id) }).then(function(r){
      var d = r.data || {};
      if (r.ok && d.ok){
        delete contentMap['kronos.grouping.notice.' + id];
        delete contentMap['kppgf.notice.' + id];
        signalContent();
        grp.tone = 'ok';
        grp.msg = '동시 공지를 내렸습니다 — 두 사이트에서 함께 사라집니다.';
        toast('동시 공지 내림', '크로노스 홈페이지 · 연맹 알림마당');
      } else {
        grp.tone = 'bad';
        grp.msg = (r.status === 404 || r.status === 400)
          ? 'DB에 동시 공지 함수가 없습니다 — add_tournament_grouping.sql 을 실행해 주세요.'
          : '공지를 내리지 못했습니다. 잠시 후 다시 시도해 주세요.';
      }
      renderGrouping();
    }).catch(function(){
      grp.tone = 'bad';
      grp.msg = '공지를 내리지 못했습니다. 잠시 후 다시 시도해 주세요.';
      renderGrouping();
    });
  }

  /* ======================================================================
     공개 — 대회 조편성 공지 보드 (크로노스 홈페이지)
     ====================================================================== */
  function grpNotices(){
    var out = [], map = contentMap || {};
    Object.keys(map).forEach(function(k){
      if (k.indexOf('kronos.grouping.notice.') !== 0) return;
      var o = null;
      try { o = JSON.parse(map[k]); } catch (e){ return; }
      if (!o || typeof o !== 'object' || o.deleted || !o.id) return;
      out.push(o);
    });
    out.sort(function(a, b){
      var ka = String(a.updated || a.created || ''), kb = String(b.updated || b.created || '');
      if (ka !== kb) return ka < kb ? 1 : -1;
      return String(a.title || '') < String(b.title || '') ? -1 : 1;
    });
    return out;
  }
  function grpBadgeOf(n){
    var final = n.stage === 'final';
    var day = String(n.day_label || '').replace('결선 ', '').replace('예선 ', '');
    return '<span class="grp-item__badge"><em>' + (final ? '결선' : '예선') + '</em>' + aesc(day || '조편성') + '</span>';
  }
  function paintGroupingBoard(){
    var list = $('#grpBoardList'), empty = $('#grpBoardEmpty');
    if (!list) return;
    var items = grpNotices();
    list.innerHTML = items.map(function(n){
      var rows = Array.isArray(n.rows) ? n.rows : [];
      var set = {};
      rows.forEach(function(r){ set[r.division] = 1; });
      var divs = Object.keys(set).join(' · ');
      return '<button class="grp-item" type="button" data-grp-notice="' + aesc(n.id) + '">' +
        grpBadgeOf(n) +
        '<span class="grp-item__main"><span class="grp-item__t">' + aesc(n.title || '조편성표') + '</span>' +
          '<span class="grp-item__sub">' + (n.date ? aesc(n.date) + ' · ' : '') + (rows.length ? rows.length + '명' : '조편성표') + (divs ? ' · ' + aesc(divs) : '') + ' · 연맹 알림마당 동시 게시</span></span>' +
        '<span class="grp-item__go">조편성표 보기 →</span></button>';
    }).join('');
    if (empty) empty.hidden = items.length > 0;
  }
  var grpViewData = null;
  function grpOpenNotice(id, direct){
    var n = direct || null;
    if (!n) grpNotices().forEach(function(x){ if (String(x.id) === String(id)) n = x; });
    if (!n) return;
    grpViewData = n;
    var rows = Array.isArray(n.rows) ? n.rows : [];
    var m = $('#grpView'), sc = $('#grpViewScrim');
    if (!m) return;
    $('#grpViewTitle').textContent = n.title || '조편성표';
    $('#grpViewSub').textContent = (n.stage === 'final' ? 'FINAL' : 'PRELIM') + ' GROUPING · KRONOS × KPPGF';
    var meta = [];
    if (n.tournament) meta.push('<span>' + aesc(n.tournament) + '</span>');
    meta.push('<span>' + aesc(n.day_label || '') + '</span>');
    if (rows.length) meta.push('<span>' + rows.length + '명</span>');
    meta.push('<span>등록 ' + aesc(n.created || n.updated || '') + '</span>');
    $('#grpViewMeta').innerHTML = meta.join('');
    var html = '';
    if (n.kind === 'ranking' && rows.length){
      html += '<div class="grpview__time"><h4>🏆 공식 순위표 <span>' + rows.length + '명</span></h4>';
      html += '<table class="grpview__tbl"><thead><tr><th style="width:56px">순위</th><th>성명</th><th>소속</th><th style="width:64px">총타</th><th style="width:190px">백카운트(후반합산·18→1)</th><th style="width:88px">비고</th></tr></thead><tbody>';
      var lastDiv = '';
      rows.forEach(function(r){
        if (r.division !== lastDiv){
          lastDiv = r.division;
          html += '<tr><td colspan="6" style="background:#F6EEDC;font-weight:800;color:#5D4413">' + aesc(r.division) + '</td></tr>';
        }
        html += '<tr><td class="no">' + (r.state === 2 ? (r.rank || '') : '—') + '</td><td><b>' + aesc(r.member_name || '') + '</b></td>' +
          '<td>' + aesc(r.member_club || '') + '</td><td class="no">' + (r.score === null || r.score === undefined ? '—' : r.score) + '</td>' +
          '<td style="font-size:10px;font-size:calc(10px * var(--fs-scale, 1));color:#55606F">' + aesc(scBcText(r.bc)) + '</td><td>' + aesc(r.note || '') + '</td></tr>';
      });
      html += '</tbody></table></div>';
    } else if (rows.length){
      var groups = grpPubGroups(rows);
      var keys = {};
      groups.forEach(function(g){ keys[g.division + '|' + g.tee + '|' + g.start_time] = 1; });
      Object.keys(keys).forEach(function(k){
        var parts = k.split('|');
        var div = parts[0], tee = parts[1], start = parts[2];
        var sub = groups.filter(function(g){ return g.division === div && g.tee === tee && g.start_time === start; });
        html += '<div class="grpview__time"><h4>' + aesc(div) + ' · ' + aesc(start) + ' <span>' + grpTeeLabel(tee) + '</span></h4>';
        html += '<table class="grpview__tbl"><thead><tr><th style="width:64px">조</th><th style="width:78px">코스</th><th>1번</th><th>2번</th><th>3번</th><th>4번</th></tr></thead><tbody>';
        sub.forEach(function(g){
          html += '<tr><td class="no">' + (g.hole_label ? aesc(g.hole_label) : (g.group_no + '조')) + '</td><td class="cs">' + grpCourseLabel(g.course) + '</td>' +
            g.slots.map(function(p){
              return '<td class="p">' + (p ? '<b>' + aesc(p.member_name || '') + '</b>' + (p.member_club ? '<small>' + aesc(p.member_club) + '</small>' : '') : '—') + '</td>';
            }).join('') + '</tr>';
        });
        html += '</tbody></table></div>';
      });
    } else {
      html = '<pre class="grpview__text">' + aesc(n.body || '') + '</pre>';
    }
    html += '<details class="grpview__full"><summary>공지 전문 보기</summary><pre class="grpview__text">' + aesc(n.body || '') + '</pre></details>';
    $('#grpViewBody').innerHTML = html;
    m.classList.add('on');
    m.setAttribute('aria-hidden', 'false');
    if (sc) sc.classList.add('on');
  }
  function grpPubGroups(rows){
    var map = {}, out = [];
    rows.forEach(function(r){
      var k = [r.division, r.tee, r.start_time, r.course, r.group_no].join('|');
      if (!map[k]){ map[k] = { division: r.division, tee: r.tee, start_time: r.start_time, course: r.course, group_no: r.group_no, hole_label: '', slots: [null, null, null, null] }; out.push(map[k]); }
      if (r.hole_label) map[k].hole_label = r.hole_label;
      map[k].slots[Math.max(0, Math.min(3, (Number(r.slot) || 1) - 1))] = r;
    });
    out.sort(function(a, b){
      var da = GRP_DIVS.indexOf(a.division), db = GRP_DIVS.indexOf(b.division);
      if (da !== db) return (da < 0 ? 9 : da) - (db < 0 ? 9 : db);
      if (a.start_time !== b.start_time) return a.start_time < b.start_time ? -1 : 1;
      if (a.course !== b.course) return a.course === 'AB' ? -1 : 1;
      return a.group_no - b.group_no;
    });
    return out;
  }
  function grpCloseNotice(){
    var m = $('#grpView'), sc = $('#grpViewScrim');
    if (m){ m.classList.remove('on'); m.setAttribute('aria-hidden', 'true'); }
    if (sc) sc.classList.remove('on');
  }
  function grpPrintNotice(){
    var n = grpViewData;
    if (!n) return;
    var rows = Array.isArray(n.rows) ? n.rows : [];
    var html = '<!doctype html><html lang="ko"><head><meta charset="utf-8" />' + FONT_LINK + '<title>' + aesc(n.title || '조편성표') + '</title>';
    html += '<style>body{font-family:"Pretendard Variable","Pretendard",-apple-system,BlinkMacSystemFont,"Malgun Gothic","Apple SD Gothic Neo",sans-serif;padding:24px;color:#0D1B2A}h1{font-size:18px;margin:0 0 4px}p.meta{font-size:11px;color:#666;margin:0 0 14px}h2{font-size:13px;margin:18px 0 6px;color:#8A6C22}table{width:100%;border-collapse:collapse;font-size:11px;margin-bottom:10px}th{background:#0D1B2A;color:#fff;padding:5px 6px;text-align:left}td{border-bottom:1px solid #ddd;padding:5px 6px;vertical-align:top}td.no{font-weight:700;color:#8A6C22;text-align:center}pre{white-space:pre-wrap;font-family:inherit;font-size:11px;line-height:1.7;border-top:1px dashed #bbb;padding-top:10px;margin-top:14px}small{color:#888;display:block}</style></head><body>';
    html += '<h1>' + aesc(n.title || '조편성표') + '</h1><p class="meta">' + aesc(n.tournament || '') + ' · ' + aesc(n.day_label || '') + (n.created ? ' · 등록 ' + aesc(n.created) : '') + '</p>';
    if (rows.length){
      grpPubGroups(rows).forEach(function(g, i, arr){
        var first = i === 0 || arr[i - 1].division !== g.division || arr[i - 1].start_time !== g.start_time;
        if (first) html += '<h2>' + aesc(g.division) + ' · ' + aesc(g.start_time) + ' (' + grpTeeLabel(g.tee) + ')</h2>';
        if (first) html += '<table><thead><tr><th style="width:44px">조</th><th style="width:56px">코스</th><th>1번</th><th>2번</th><th>3번</th><th>4번</th></tr></thead><tbody>';
        html += '<tr><td class="no">' + (g.hole_label ? aesc(g.hole_label) : g.group_no) + '</td><td>' + grpCourseLabel(g.course) + '</td>' + g.slots.map(function(p){ return '<td>' + (p ? aesc(p.member_name || '') + (p.member_club ? '<small>' + aesc(p.member_club) + '</small>' : '') : '—') + '</td>'; }).join('') + '</tr>';
        var last = i === arr.length - 1 || arr[i + 1].division !== g.division || arr[i + 1].start_time !== g.start_time;
        if (last) html += '</tbody></table>';
      });
    }
    html += '<pre>' + aesc(n.body || '') + '</pre></body></html>';
    var frame = document.getElementById('grpPrintFrame');
    if (!frame){
      frame = document.createElement('iframe');
      frame.id = 'grpPrintFrame';
      frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
      document.body.appendChild(frame);
    }
    frame.contentWindow.document.open();
    frame.contentWindow.document.write(html);
    frame.contentWindow.document.close();
    setTimeout(function(){ try { frame.contentWindow.focus(); frame.contentWindow.print(); } catch (e){} }, 240);
    toast('인쇄 · PDF 화면을 열었습니다', '인쇄 창에서 [PDF로 저장]을 고르면 파일로 보관할 수 있습니다');
  }
  function grpNoticeCsv(){
    var n = grpViewData;
    if (!n) return;
    var rows = Array.isArray(n.rows) ? n.rows : [];
    if (!rows.length){ toast('내려받을 조편성표가 없습니다', '조편성 표가 포함된 공지에서 내려받아 주세요'); return; }
    var out = [];
    grpPubGroups(rows).forEach(function(g){
      g.slots.forEach(function(p, i){
        out.push([g.division, g.start_time, grpTeeLabel(g.tee), grpCourseLabel(g.course), (g.hole_label || (g.group_no + '조')), (i + 1) + '번',
                  p ? p.member_name || '' : '', p ? p.member_club || '' : '',
                  (p && p.score !== null && p.score !== undefined) ? p.score : '', '' ]);
      });
    });
    downloadCSV('크로노스_조편성공지_' + ymdNow() + '.csv',
      ['부문', '타임', '오전/오후', '코스', '조', '순번', '이름', '소속', '타수', '비고'], out);
    toast('조편성표 ' + out.length + '줄을 내려받았습니다', n.title || '');
  }

  /* ---------------- 연결 ---------------- */
  function wireGrouping(){
    var body = $('#admDataBody');
    if (!body || body.getAttribute('data-grp-wire') === '1') return;
    body.setAttribute('data-grp-wire', '1');

    body.addEventListener('change', function(e){
      var t = e.target;
      if (!t || !t.getAttribute) return;
      if (t.id === 'grpTour'){ grp.tour = t.value; grp.day = ''; grp.loaded = false; grp.msg = ''; loadGroupingData(); return; }
      if (t.id === 'grpStage'){ grp.stage = t.value === 'final' ? 'final' : 'prelim'; grp.round = 1; grp.pick = -1; grp.msg = ''; renderGrouping(); return; }
      if (t.id === 'grpDay'){
        if (grp.stage === 'final'){ grp.round = Number((/\d+/.exec(t.value) || [1])[0]) || 1; }
        else grp.day = t.value;
        grp.pick = -1; grp.msg = ''; renderGrouping(); return;
      }
      if (t.id === 'grpDivision'){ grp.division = t.value || 'all'; renderGrouping(); return; }
      if (t.id === 'grpTarget'){ grp.target = t.value === 'all' ? 'all' : 'paid'; grp.msg = ''; renderGrouping(); return; }
      if (t.id === 'grpWaitHole'){
        grpWaitHoleSave(t.value);
        grp.tone = 'warn';
        grp.msg = '대기조 홀 — ' + (grpWaitHole() || '자동(A·B→A-1 · C·D→C-1)') + ' · [🎯 결선 교차 조편성]을 다시 실행하면 초과 조에 「지정홀-1」이 붙습니다.';
        renderGrouping(); return;
      }
      if (t.id === 'grpFinalDays'){
        grpFinalDaysSave(t.value);
        grp.tone = 'warn';
        grp.msg = '결선 일차 수 — ' + (grp.finalDays ? grp.finalDays + '일차(관리자 지정)' : '자동(인원·용량 기준)') + ' · [🎯 결선 교차 조편성]부터 적용됩니다.';
        renderGrouping(); return;
      }
      var pinHole = t.getAttribute('data-grp-pinhole');
      if (pinHole){
        grpPinSet(pinHole, t.getAttribute('data-grp-pin-name'), grpPinOf(pinHole), t.value);
        grpSavePins().then(function(){ var msgEl = body.querySelector('.adm-grp__msg'); if (msgEl) { msgEl.textContent = grp.msg; } });
        return;
      }
      var pinPhone = t.getAttribute('data-grp-pin');
      if (pinPhone){
        grpPinSet(pinPhone, t.getAttribute('data-grp-pin-name'), t.value, grpPinHoleOf(pinPhone));
        var c = $('#grpPinCount');
        if (c) c.textContent = grpPinList().length + '명 고정';
        grpSavePins().then(function(){ var msgEl = body.querySelector('.adm-grp__msg'); if (msgEl) { msgEl.textContent = grp.msg; } });
        return;
      }
      var mv = t.getAttribute('data-grp-move');
      if (mv !== null && mv !== undefined && mv !== ''){
        if (t.value) grpMove(Number(mv), t.value);
        return;
      }
      var q = t.getAttribute('data-grp-qual');
      if (q !== null && q !== undefined && q !== ''){
        var r = grp.rows[Number(q)];
        if (r){ r.qualified = !!t.checked; grpSaveScope(r.stage, r.round_no, r.day_label).then(function(){ renderGrouping(); }); }
      }
    });

    body.addEventListener('input', function(e){
      var t = e.target;
      if (!t || !t.getAttribute) return;
      var s = t.getAttribute('data-grp-score');
      if (s !== null && s !== undefined && s !== ''){
        var r = grp.rows[Number(s)];
        if (r) r.score = (t.value === '' ? null : Number(t.value));
      }
    });

    body.addEventListener('change', function(e){
      var t = e.target;
      if (!t || !t.id) return;
      if (t.id === 'grpManDiv' || t.id === 'grpManTime' || t.id === 'grpManCourse' || t.id === 'grpManGroup'){
        if (t.id === 'grpManDiv') grp.man.div = t.value;
        if (t.id === 'grpManTime') grp.man.time = t.value;
        if (t.id === 'grpManCourse') grp.man.course = t.value;
        if (t.id === 'grpManGroup') grp.man.group = t.value;
        renderGrouping();
      }
    });

    body.addEventListener('click', function(e){
      var t = e.target;
      var btn = function(sel){ return t && t.closest ? t.closest(sel) : null; };
      var pickEl = btn('[data-grp-pick]');
      if (pickEl && !(t.closest && t.closest('select')) && !(t.closest && t.closest('input'))){
        var idx = Number(pickEl.getAttribute('data-grp-pick'));
        if (grp.pick === -1){ grp.pick = idx; renderGrouping(); return; }
        if (grp.pick === idx){ grp.pick = -1; renderGrouping(); return; }
        grpSwap(grp.pick, idx);
        return;
      }
      var owner = t.closest ? t.closest('button[id]') : null;
      var oid = t.id || (owner ? owner.id : '');
      if (oid === 'grpDraw'){ grpModeSet('random'); grpRunDraw(false); return; }
      if (oid === 'grpDrawAgain'){ grpRunDraw(grp.mode === 'pin'); return; }
      if (oid === 'grpModePin'){ grpModeSet('pin'); return; }
      if (oid === 'grpModeManual'){ grpModeSet('manual'); return; }
      if (oid === 'grpPinRun'){ grpModeSet('pin'); grpRunDraw(true); return; }
      if (oid === 'grpManSave'){ grpManualSave(); return; }
      if (oid === 'grpManClear'){ grpManualClear(); return; }
      var manAdd = btn('[data-grp-man-add]');
      if (manAdd){ grpManualAdd(manAdd.getAttribute('data-grp-man-add')); return; }
      var manDel = btn('[data-grp-del]');
      if (manDel){ grpManualRemove(Number(manDel.getAttribute('data-grp-del'))); return; }
      if (t.id === 'grpQualify'){ grpQualify(); return; }
      if (t.id === 'grpFinal'){ grpDrawFinal(true); return; }
      if (t.id === 'grpCsv'){ grpDownloadCsv(); return; }
      if (t.id === 'grpPrint'){ grpPrintCurrent(); return; }
      if (t.id === 'grpScorecard'){ scPickOpen(); return; }
      if (t.id === 'grpParSet'){ parOpen(); return; }
      if (t.id === 'grpRefSheets'){ refSheetOpen(); return; }
      if (t.id === 'grpScoreCsv'){ scOpenCsv(); return; }
      if (t.id === 'grpScoreBulk'){ scBulkOpen(); return; }
      if (t.id === 'grpRankPrint'){ scRankPrintOpen(); return; }
      if (t.id === 'grpRankPublish'){ scRankNotice(); return; }
      if (t.id === 'grpLiveToggle'){ scLiveToggle(); return; }
      if (t.id === 'grpPublish'){ grpPublish(); return; }
      if (t.id === 'grpSetSave'){ grpSaveSetFromForm(); return; }
      if (t.id === 'grpSms'){ grp.sms = grpSmsText(); renderGrouping(); grpCopyText(grp.sms); toast('문자 문구를 만들었습니다', '아래 칸에서 복사하거나 자동 복사된 내용을 붙여 넣으세요'); return; }
      if (t.id === 'grpSmsSend'){ grp.sendOpen = true; grp.tone = 'warn'; grp.msg = '예선 통과 안내 — 진출자 명단을 확인하고 [확인했습니다 · 발송 준비 완료]를 눌러 주세요.'; renderGrouping();
        var sp = $('#grpSendPanel'); if (sp && sp.scrollIntoView) sp.scrollIntoView({ block: 'center' }); return; }
      if (t.id === 'grpSendClose'){ grp.sendOpen = false; renderGrouping(); return; }
      if (t.id === 'grpSendCopy'){ var txt = grpSmsText(); grpCopyText(txt);
        toast('통과 안내 문구를 복사했습니다', '문자 발송 앱에 붙여 넣으세요 (' + grpSendCandidates().length + '명)'); return; }
      if (t.id === 'grpSendCsv'){ grpDownloadQualCsv(); return; }
      if (t.id === 'grpSendOk'){
        var cands = grpSendCandidates();
        if (!cands.length){ grp.tone = 'bad'; grp.msg = '결선 진출자가 없습니다 — 먼저 [✅ 상위 50% 자동 선발]을 실행해 주세요.'; renderGrouping(); return; }
        if (!window.confirm('결선 진출 ' + cands.length + '명에게 예선 통과 안내(결선 회비 포함)를 보낼 준비를 마칩니다.\n명단과 문구를 확인하셨습니까?')) return;
        var rec = grpSendMark(cands.length);
        grp.tone = 'ok';
        grp.msg = '예선 통과 안내 발송 준비 완료 — ' + cands.length + '명 · ' + rec.at + ' (자동 발송 아님 · 사업자 연동 후 실제 발송으로 연결됩니다)';
        toast('발송 준비 완료', '진출 ' + cands.length + '명 · ' + rec.at);
        renderGrouping(); return;
      }
      if (t.id === 'grpQualCsv'){ grpDownloadQualCsv(); return; }
      var v = btn('[data-grp-view]');
      if (v){ grpOpenNotice(v.getAttribute('data-grp-view')); return; }
      var u = btn('[data-grp-unpub]');
      if (u){ grpUnpublish(u.getAttribute('data-grp-unpub')); return; }
    });
  }
  function grpSaveSetFromForm(){
    var v = function(id, dft){ var el = $(id); return el ? String(el.value || '').trim() : dft; };
    var next = {
      am1: v('#grpAm1', '08:00'), am2: v('#grpAm2', '10:00'),
      pm1: v('#grpPm1', '13:00'), pm2: v('#grpPm2', '15:00'),
      final_fee: Number(String(v('#grpFee', '50000')).replace(/[^0-9]/g, '') || 50000),
      account: v('#grpAcct', '')
    };
    var re = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
    if (!re.test(next.am1) || !re.test(next.am2) || !re.test(next.pm1) || !re.test(next.pm2)){
      grp.tone = 'bad';
      grp.msg = '시간은 24시간 표기 HH:MM 으로 입력해 주세요 (예: 08:00, 13:30).';
      renderGrouping(); return;
    }
    var arr = [next.am1, next.am2, next.pm1, next.pm2], uniq = {};
    for (var i = 0; i < arr.length; i++){
      if (uniq[arr[i]]){ grp.tone = 'bad'; grp.msg = '네 타임의 시간이 서로 달라야 합니다.'; renderGrouping(); return; }
      uniq[arr[i]] = 1;
    }
    grp.settings = Object.assign({}, grp.settings || {}, next);
    grpLocalPutSettings(grp.tour, next);
    if (!adminHash || !grp.tour){ grp.tone = 'warn'; grp.msg = '시간표를 이 브라우저에 저장했습니다.'; renderGrouping(); return; }
    rpc('kronos_grouping_settings_save', { p_password: adminHash, p_tournament_name: grp.tour, p_settings: next }).then(function(r){
      var d = r.data || {};
      if (r.ok && d.ok){
        grp.settings = Object.assign({}, GRP_DEFAULT_SET, d.settings || next);
        grp.tone = 'ok';
        grp.msg = '4타임 시간표를 저장했습니다 — 오전 ' + grp.settings.am1 + '·' + grp.settings.am2 + ' / 오후 ' + grp.settings.pm1 + '·' + grp.settings.pm2;
        toast('4타임 시간표 저장', next.am1 + ' · ' + next.am2 + ' · ' + next.pm1 + ' · ' + next.pm2);
      } else if (d.error === 'DUPLICATE_TIME' || d.error === 'INVALID_TIME'){
        grp.tone = 'bad';
        grp.msg = d.message || '시간 형식을 확인해 주세요.';
      } else {
        grp.tone = 'warn';
        grp.msg = '시간표를 서버에 저장하지 못해 이 브라우저에만 저장했습니다.';
      }
      renderGrouping();
    }).catch(function(){
      grp.tone = 'warn';
      grp.msg = '시간표를 서버에 저장하지 못해 이 브라우저에만 저장했습니다.';
      renderGrouping();
    });
  }
  function grpPrintCurrent(){
    var rows = grpScopedRows();
    if (!rows.length){ toast('인쇄할 조편성이 없습니다', '먼저 조편성을 실행해 주세요'); return; }
    var day = grp.stage === 'final' ? ('결선 ' + grp.round + '일차') : (grp.day || '예선');
    grpViewData = {
      id: 'preview', title: '[조편성] ' + grp.tour + ' · ' + day,
      tournament: grp.tour, day_label: day, stage: grp.stage,
      created: '', body: grpNoticeBody(grp.stage, grp.stage === 'final' ? grp.round : 0, day, rows),
      rows: rows.map(function(r){
        return { division: r.division, tee: r.tee, start_time: r.start_time, course: r.course,
                 group_no: r.group_no, hole_label: r.hole_label || '', slot: r.slot, member_name: r.member_name,
                 member_club: r.member_club, score: r.score, qualified: r.qualified };
      })
    };
    grpOpenNotice('preview', grpViewData);
  }
  /* 새 공지 목록(#notice)이 공개 조편성·순위표 공지를 그대로 읽고 열 수 있도록 공개합니다. */
  window.KronosNoticeFeed = {
    published: grpNotices,
    open: function(id){ grpOpenNotice(id); },
    close: grpCloseNotice
  };
  function initGroupingPublic(){
    if (window.KronosDB && window.KronosDB.addContentHandler){
      window.KronosDB.addContentHandler(function(){ paintGroupingBoard(); });
    } else {
      paintGroupingBoard();
    }
    var list = $('#grpBoardList');
    if (list) list.addEventListener('click', function(e){
      var b = e.target && e.target.closest ? e.target.closest('[data-grp-notice]') : null;
      if (b) grpOpenNotice(b.getAttribute('data-grp-notice'));
    });
    var c1 = $('#grpViewClose'), c2 = $('#grpViewClose2'), sc = $('#grpViewScrim');
    if (c1) c1.addEventListener('click', grpCloseNotice);
    if (c2) c2.addEventListener('click', grpCloseNotice);
    if (sc) sc.addEventListener('click', grpCloseNotice);
    var pr = $('#grpViewPrint');
    if (pr) pr.addEventListener('click', grpPrintNotice);
    var cs = $('#grpViewCsv');
    if (cs) cs.addEventListener('click', grpNoticeCsv);
    document.addEventListener('keydown', function(e){
      if (e.key !== 'Escape') return;
      var m = $('#grpView');
      if (m && m.classList.contains('on')) grpCloseNotice();
    });
  }

  /* ======================================================================
     경량 QR · A4 스코어카드 · 현장 점수 입력 (아래 블록)
     ====================================================================== */
/* ============================================================
   경량 자체 QR 생성기 (외부 CDN 의존 없음 · 오프라인 현장용)
   - 바이트 모드(UTF-8) · 오류정정 M · 버전 1~10 자동 선택
   - 결과: { size:n, m:[[true/false]] }
   ============================================================ */
var KronosQR = (function(){
  'use strict';

  /* 버전별 [ecCodewordsPerBlock, blocks1, data1, (blocks2, data2)] — 오류정정 M */
  var TBL = [null,
    [10, 1, 16],
    [16, 1, 28],
    [26, 1, 44],
    [18, 2, 32],
    [24, 2, 43],
    [16, 4, 27],
    [18, 4, 31],
    [22, 2, 38, 2, 39],
    [22, 3, 36, 2, 37],
    [26, 4, 43, 1, 44]
  ];
  var ALIGN = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

  /* ---- GF(256) ---- */
  var EXP = new Array(512), LOG = new Array(256);
  (function(){
    var x = 1;
    for (var i = 0; i < 255; i++){
      EXP[i] = x; LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) EXP[j] = EXP[j - 255];
  })();
  function gmul(a, b){ return (a === 0 || b === 0) ? 0 : EXP[LOG[a] + LOG[b]]; }

  function genPoly(n){
    var g = [1];
    for (var i = 0; i < n; i++){
      var ng = new Array(g.length + 1);
      for (var k = 0; k < ng.length; k++) ng[k] = 0;
      for (var j = 0; j < g.length; j++){
        ng[j] ^= g[j];
        ng[j + 1] ^= gmul(g[j], EXP[i]);
      }
      g = ng;
    }
    return g;
  }
  function rsEncode(data, ecLen){
    var gen = genPoly(ecLen);
    var res = data.concat(new Array(ecLen));
    for (var i = 0; i < res.length; i++) if (res[i] === undefined) res[i] = 0;
    for (var i2 = 0; i2 < data.length; i2++){
      var coef = res[i2];
      if (!coef) continue;
      for (var j = 0; j < gen.length; j++) res[i2 + j] ^= gmul(gen[j], coef);
    }
    return res.slice(data.length);
  }

  function utf8(s){
    var out = [], i, c;
    for (i = 0; i < s.length; i++){
      c = s.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800){ out.push(0xc0 | (c >> 6), 0x80 | (c & 63)); }
      else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length){
        var c2 = s.charCodeAt(i + 1);
        var cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
        i++;
        out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
      } else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
  }

  function pickVersion(n){
    for (var v = 1; v <= 10; v++){
      var cap = dataCodewords(v) * 8;
      var bits = 4 + (v < 10 ? 8 : 16) + n * 8;
      if (bits <= cap) return v;
    }
    return 0;
  }
  function dataCodewords(v){
    var t = TBL[v];
    var total = t[1] * t[2] + (t[3] ? t[3] * t[4] : 0);
    return total;
  }

  function buildBits(bytes, v){
    var bits = [];
    function put(num, len){ for (var i = len - 1; i >= 0; i--) bits.push((num >> i) & 1); }
    put(4, 4);
    put(bytes.length, v < 10 ? 8 : 16);
    for (var i = 0; i < bytes.length; i++) put(bytes[i], 8);
    var cap = dataCodewords(v) * 8;
    var term = Math.min(4, cap - bits.length);
    for (var t = 0; t < term; t++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);
    var words = [];
    for (var b = 0; b < bits.length; b += 8){
      var val = 0;
      for (var k = 0; k < 8; k++) val = (val << 1) | bits[b + k];
      words.push(val);
    }
    var pad = [0xEC, 0x11], p = 0;
    while (words.length < cap / 8) words.push(pad[p++ % 2]);
    return words;
  }

  function interleave(words, v){
    var t = TBL[v];
    var ecLen = t[0];
    var blocks = [];
    var idx = 0, i;
    var spec = [[t[1], t[2]]];
    if (t[3]) spec.push([t[3], t[4]]);
    spec.forEach(function(g){
      for (var b = 0; b < g[0]; b++){
        var data = words.slice(idx, idx + g[1]);
        idx += g[1];
        blocks.push({ data: data, ec: rsEncode(data, ecLen) });
      }
    });
    var out = [], maxLen = 0;
    blocks.forEach(function(b){ maxLen = Math.max(maxLen, b.data.length); });
    for (i = 0; i < maxLen; i++){
      blocks.forEach(function(b){ if (i < b.data.length) out.push(b.data[i]); });
    }
    for (i = 0; i < ecLen; i++) blocks.forEach(function(b){ out.push(b.ec[i]); });
    return out;
  }

  function bchFormat(data){
    var d = data << 10;
    while (bitLen(d) - bitLen(0x537) >= 0) d ^= 0x537 << (bitLen(d) - bitLen(0x537));
    return ((data << 10) | d) ^ 0x5412;
  }
  function bitLen(x){ var n = 0; while (x){ n++; x >>>= 1; } return n; }
  function bchVersion(v){
    var d = v << 12;
    while (bitLen(d) - bitLen(0x1f25) >= 0) d ^= 0x1f25 << (bitLen(d) - bitLen(0x1f25));
    return (v << 12) | d;
  }

  function matrix(v, codewords, mask){
    var size = v * 4 + 17;
    var m = [], res = [], r, c;
    for (r = 0; r < size; r++){
      m.push(new Array(size));
      res.push(new Array(size));
      for (c = 0; c < size; c++){ m[r][c] = false; res[r][c] = 0; }
    }
    function set(r2, c2, val){
      if (r2 < 0 || r2 >= size || c2 < 0 || c2 >= size) return;
      m[r2][c2] = !!val; res[r2][c2] = 1;
    }
    function finder(row, col){
      for (var dr = -1; dr <= 7; dr++){
        for (var dc = -1; dc <= 7; dc++){
          var on = (dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6) &&
                   ((dr === 0 || dr === 6 || dc === 0 || dc === 6) ||
                    (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
          set(row + dr, col + dc, on);
        }
      }
    }
    finder(0, 0); finder(0, size - 7); finder(size - 7, 0);

    for (var i = 8; i < size - 8; i++){ set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }

    var ap = ALIGN[v] || [];
    for (var a = 0; a < ap.length; a++){
      for (var b = 0; b < ap.length; b++){
        var ar = ap[a], ac = ap[b];
        if ((ar === 6 && ac === 6) || (ar === 6 && ac === size - 7) || (ar === size - 7 && ac === 6)) continue;
        for (var dr2 = -2; dr2 <= 2; dr2++){
          for (var dc2 = -2; dc2 <= 2; dc2++){
            var on2 = Math.max(Math.abs(dr2), Math.abs(dc2)) !== 1;
            set(ar + dr2, ac + dc2, on2);
          }
        }
      }
    }

    set(size - 8, 8, true);   /* dark module */

    /* 형식 정보 자리 예약 */
    for (i = 0; i <= 8; i++){ res[8][i] = 1; res[i][8] = 1; }
    for (i = 0; i < 8; i++){ res[8][size - 1 - i] = 1; res[size - 1 - i][8] = 1; }
    /* 버전 정보 자리 예약 (v7+) */
    if (v >= 7){
      for (i = 0; i < 6; i++) for (var j = 0; j < 3; j++){ res[i][size - 11 + j] = 1; res[size - 11 + j][i] = 1; }
    }

    /* 데이터 배치 */
    var bit = 0, total = codewords.length * 8;
    var up = true;
    for (var col = size - 1; col > 0; col -= 2){
      if (col === 6) col = 5;
      for (var k = 0; k < size; k++){
        var row = up ? size - 1 - k : k;
        for (var kk = 0; kk < 2; kk++){
          var cc = col - kk;
          if (res[row][cc]) continue;
          var vbit = 0;
          if (bit < total) vbit = (codewords[bit >> 3] >> (7 - (bit & 7))) & 1;
          bit++;
          m[row][cc] = !!vbit;
        }
      }
      up = !up;
    }

    /* 마스크 적용 */
    function maskFn(r3, c3){
      switch (mask){
        case 0: return (r3 + c3) % 2 === 0;
        case 1: return r3 % 2 === 0;
        case 2: return c3 % 3 === 0;
        case 3: return (r3 + c3) % 3 === 0;
        case 4: return (Math.floor(r3 / 2) + Math.floor(c3 / 3)) % 2 === 0;
        case 5: return ((r3 * c3) % 2) + ((r3 * c3) % 3) === 0;
        case 6: return (((r3 * c3) % 2) + ((r3 * c3) % 3)) % 2 === 0;
        default: return (((r3 + c3) % 2) + ((r3 * c3) % 3)) % 2 === 0;
      }
    }
    for (r = 0; r < size; r++) for (c = 0; c < size; c++) if (!res[r][c] && maskFn(r, c)) m[r][c] = !m[r][c];

    /* 형식 정보 (EC=M → 00) */
    var fmt = bchFormat((0 << 3) | mask);
    for (i = 0; i < 15; i++){
      var fb = ((fmt >> i) & 1) === 1;
      if (i < 6) m[i][8] = fb;
      else if (i < 8) m[i + 1][8] = fb;
      else m[size - 15 + i][8] = fb;
      if (i < 8) m[8][size - 1 - i] = fb;
      else if (i < 9) m[8][15 - i - 1 + 1] = fb;
      else m[8][15 - i - 1] = fb;
    }
    m[size - 8][8] = true;

    if (v >= 7){
      var vb = bchVersion(v);
      for (i = 0; i < 18; i++){
        var bitv = ((vb >> i) & 1) === 1;
        m[Math.floor(i / 3)][i % 3 + size - 11] = bitv;
        m[i % 3 + size - 11][Math.floor(i / 3)] = bitv;
      }
    }
    return m;
  }

  function penalty(m){
    var size = m.length, score = 0, r, c, i;
    function runLen(getter){
      var total = 0;
      for (var a = 0; a < size; a++){
        var run = 1, prev = getter(a, 0);
        for (var b = 1; b < size; b++){
          var cur = getter(a, b);
          if (cur === prev) run++;
          else { if (run >= 5) total += 3 + (run - 5); run = 1; prev = cur; }
        }
        if (run >= 5) total += 3 + (run - 5);
      }
      return total;
    }
    score += runLen(function(a, b){ return m[a][b]; });
    score += runLen(function(a, b){ return m[b][a]; });
    for (r = 0; r < size - 1; r++){
      for (c = 0; c < size - 1; c++){
        var v0 = m[r][c];
        if (v0 === m[r][c + 1] && v0 === m[r + 1][c] && v0 === m[r + 1][c + 1]) score += 3;
      }
    }
    var pat1 = [true, false, true, true, true, false, true, false, false, false, false];
    var pat2 = [false, false, false, false, true, false, true, true, true, false, true];
    function findPat(getter){
      var t = 0;
      for (var a = 0; a < size; a++){
        for (var b = 0; b <= size - 11; b++){
          var ok1 = true, ok2 = true;
          for (var k = 0; k < 11; k++){
            var v = getter(a, b + k);
            if (v !== pat1[k]) ok1 = false;
            if (v !== pat2[k]) ok2 = false;
          }
          if (ok1) t += 40;
          if (ok2) t += 40;
        }
      }
      return t;
    }
    score += findPat(function(a, b){ return m[a][b]; });
    score += findPat(function(a, b){ return m[b][a]; });
    var dark = 0;
    for (r = 0; r < size; r++) for (c = 0; c < size; c++) if (m[r][c]) dark++;
    var pct = dark * 100 / (size * size);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  }

  function encode(text){
    var bytes = utf8(String(text || ''));
    var v = pickVersion(bytes.length);
    if (!v) throw new Error('QR data too long');
    var words = interleave(buildBits(bytes, v), v);
    var best = null, bestScore = Infinity;
    for (var mask = 0; mask < 8; mask++){
      var m = matrix(v, words, mask);
      var sc = penalty(m);
      if (sc < bestScore){ bestScore = sc; best = m; }
    }
    return { size: best.length, m: best, version: v };
  }

  /* SVG 문자열 — px: 한 변(px), color: 모듈 색 */
  function svg(text, px, color){
    var q = encode(text), n = q.size, quiet = 4, total = n + quiet * 2;
    var d = '';
    for (var y = 0; y < n; y++){
      for (var x = 0; x < n; x++){
        if (q.m[y][x]) d += 'M' + (x + quiet) + ' ' + (y + quiet) + 'h1v1h-1z';
      }
    }
    var u = px / total;
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + (px).toFixed(1) + '" height="' + (px).toFixed(1) +
      '" viewBox="0 0 ' + total + ' ' + total + '" shape-rendering="crispEdges">' +
      '<rect width="' + total + '" height="' + total + '" fill="#ffffff"/>' +
      '<path d="' + d + '" fill="' + (color || '#16243E') + '"/></svg>';
  }

  return { encode: encode, svg: svg };
})();
if (typeof module !== 'undefined') module.exports = KronosQR;

  window.KronosQR = KronosQR;

  /* ======================================================================
     🖨️ A4 18홀 공식 스코어카드 · QR 현장 점수 입력 · 순위표
        · 시안 A(1장 1조) / 시안 B(1장 2조) — 조편성 데이터 자동 채움
        · 구장·코스 자동 전환(A·B → A/B, C·D → C/D) · 샷건 출발 홀 자동 강조
        · 2026-12-02: 상단 이름 박스(개인전 4인 카드 · 혼성 2팀 밴드) 삭제 →
          띠에 [그룹] [조] [★출발 홀] 배지만 큼직하게(4.5~5.5mm) · 타수 행 확대(14.2mm / 혼성 28.4mm)
        · 2조 가로형 머리는 1안(왼쪽 ‘A코스’ 병합)이 기본 — 비교는 ?halfhead=2
        · 외부 CDN 없는 자체 QR(오프라인 현장) + 4자리 확인코드(PIN)
        · QR 입력 → 총타·백카운트(18→1) → 상위 50% 선발 자동 반영
     ====================================================================== */
  var SC_PAR_F = [3, 4, 3, 4, 5, 3, 4, 3, 4];
  var SC_PAR_B = [4, 3, 4, 3, 5, 4, 3, 4, 3];
  var SC_IMG_WING = "assets/img/winged_k_white_gold.png";
  /* 인쇄 전용 워터마크 — 좌우 날개 균일화 + 12% 샴페인 골드 잉크 알파 PNG(multiply 전용) */
  var SC_IMG_WM = "assets/img/winged_k_watermark.png";
  var SC_IMG_SEAL = "assets/img/kppgf_seal.png";
  var SC_IMG_WORD = "assets/brand/wordmark_navy.png";
  var SC_BASE_URL = 'https://kronosparkgolf.com/?score=1&c=';
  var SC_PX = 3.7795275591;   /* 1mm = 3.78px (A4 인쇄 문서 기준) */
  var sc = { layout: 'a', groups: [], ctx: null, pages: 0, title: '', sub: '', pick: '' };

  /* ---------------- ⛳ 구장별 PAR (A·B / C·D) ----------------
     관리자(마스터·직원)가 홀마다 파3·파4·파5를 고르고 저장하면
     스코어카드 인쇄 · 조별 QR 입력 · 홀 심판 입력 · 순위표(±파)에 바로 반영됩니다.
     저장 위치: kronos_site_content 의 'kronos.tournament.course_pars' (모든 방문자 공용)
     기본값(미설정)은 기존과 같은 66타: [3,4,3,4,5,3,4,3,4 / 4,3,4,3,5,4,3,4,3] */
  var SC_PAR_KEY = 'kronos.tournament.course_pars';
  var SC_PAR_DEF = [3, 4, 3, 4, 5, 3, 4, 3, 4, 4, 3, 4, 3, 5, 4, 3, 4, 3];
  var SC_PAR_DEF_TOTAL = 66;
  var scParCache = { raw: null, map: null };

  function scParNormList(list, fallback){
    var out = [], i, v;
    for (i = 0; i < 18; i++){
      v = (list && list.length > i) ? Number(list[i]) : NaN;
      out.push(v === 3 || v === 4 || v === 5 ? v : ((fallback && fallback[i]) || SC_PAR_DEF[i]));
    }
    return out;
  }
  function scParNormMap(raw){
    var o = raw;
    if (typeof raw === 'string'){
      try { o = JSON.parse(raw); } catch (e){ o = null; }
    }
    o = (o && typeof o === 'object') ? o : {};
    return { AB: scParNormList(o.AB, SC_PAR_DEF), CD: scParNormList(o.CD, SC_PAR_DEF) };
  }
  function scParRaw(){
    var raw = '';
    try {
      var map = contentMapRef();
      if (map && map[SC_PAR_KEY] != null) raw = String(map[SC_PAR_KEY]);
    } catch (e){}
    if (!raw){
      try {
        var ls = JSON.parse(localStorage.getItem(CONTENT_LS) || '{}');
        if (ls && ls[SC_PAR_KEY] != null) raw = String(ls[SC_PAR_KEY]);
      } catch (e){}
    }
    return raw || '';
  }
  function scParsNow(){
    var raw = scParRaw();
    if (scParCache.raw === raw && scParCache.map) return scParCache.map;
    scParCache = { raw: raw, map: scParNormMap(raw) };
    return scParCache.map;
  }
  function scParsOf(course){ return scParsNow()[course === 'CD' ? 'CD' : 'AB']; }
  function scParAt(course, hole){
    var arr = scParsOf(course), h = Math.max(1, Math.min(18, Number(hole) || 1));
    return arr[h - 1];
  }
  function scParSum(course, from, to){
    var arr = scParsOf(course), t = 0, i;
    for (i = Math.max(0, from); i < Math.min(18, to); i++) t += arr[i];
    return t;
  }
  function scParTotals(course){
    var f = scParSum(course, 0, 9), b = scParSum(course, 9, 18);
    return { front: f, back: b, tot: f + b };
  }
  function scParLine(course){
    var t = scParTotals(course);
    return 'PAR ' + t.tot + ' (' + t.front + ' + ' + t.back + ')';
  }
  function scParDiffText(diff){ return diff === 0 ? 'E' : (diff > 0 ? '+' + diff : String(diff)); }
  function scParTagOf(course, score){
    if (score === null || score === undefined || score === '') return '';
    var n = Number(score);
    if (!isFinite(n)) return '';
    var d = n - scParTotals(course).tot;
    return '<span class="par-tag" title="' + aesc(scParLine(course) + ' 기준') + '">' + scParDiffText(d) + '</span>';
  }
  /* 설정이 DB에서 늦게 도착해도 QR 입력·심판 화면의 PAR 표기가 바로 맞춰지게 합니다. */
  function scParPaintLive(){
    var e = $('#scEntPar');
    if (e && scEnt && scEnt.code){
      var m = /^([DF])([0-9])-([0-9]{4})-([A-D])([A-D])-([MFX])-([0-9]{1,3})$/.exec(String(scEnt.code));
      if (m) e.textContent = scParLine(m[4] + m[5]);
    }
    var r = $('#refPar');
    if (r && ref) r.textContent = 'PAR ' + scParAt(ref.course, ref.hole);
    var sub = $('#refSub');
    if (sub && ref && sub.textContent){
      var pr = scParAt(ref.course, ref.hole);
      var t = sub.textContent
        .replace(/이 홀은 파\d+입니다/, '이 홀은 파' + pr + '입니다')
        .replace(/번 홀\(파\d+\)만/, '번 홀(파' + pr + ')만');
      if (t !== sub.textContent) sub.textContent = t;
    }
  }

  function scUrl(u){ return /^data:/i.test(u) ? u : (function(){ try { return new URL(u, location.href).href; } catch (e){ return u; } })(); }
  function scMm(v){ return v + 'mm'; }
  /* 18홀 가로형(2조) 머리 안 — 1 = 왼쪽 ‘A코스’ 병합(2026-12-02 확정 · 기본) · 2 = 왼쪽 ‘선수’ + 코스 이름 두 단(비교용, ?halfhead=2)
 */
  var SC_HALF_HEAD = (function(){
    try { var m = /[?&]halfhead=(\d)/.exec(location.search); return m ? Number(m[1]) : 1; } catch (e){ return 1; }
  })();
  function scPad2(n){ return ('0' + n).slice(-2); }
  function scDivLetter(div){ return div === '여자부' ? 'F' : (div === '혼성부' ? 'X' : 'M'); }
  function scDivOfLetter(L){ return L === 'F' ? '여자부' : (L === 'X' ? '혼성부' : '남자부'); }
  function scCourseLetter(course){ return course === 'CD' ? 'C' : 'A'; }
  function scCourseLabelOf(course){ return course === 'CD' ? 'C·D' : 'A·B'; }
  function scStartHole(no){ return ((Math.max(1, Number(no) || 1) - 1) % 18) + 1; }
  /* 스코어카드 출발 홀 — 대기조(D-3-1)는 지정 홀(3번), 일반 조는 조 번호 */
  function scStartHoleOfGroup(g){
    var h = grpHoleNoOfLabel(g && g.hole_label);
    return h || scStartHole(g && g.group_no);
  }
  /* 스코어카드·QR·순위표에 쓰는 조 표기 — 대기조는 'D-3-1', 일반 조는 '제 5 조' */
  function scGroupTitle(g){ return (g && g.hole_label) ? (g.hole_label + ' 대기조') : ('제 ' + ((g && Number(g.group_no)) || 1) + ' 조'); }
  function scCodeOf(g, stage, round, day){
    var tag = stage === 'final' ? ('F' + (Number(round) || 1)) : ('D' + (parseInt(day, 10) || 1));
    var time = String(g.start_time || '08:00').replace(/[^0-9]/g, '').slice(0, 4);
    if (time.length === 3) time = '0' + time;
    return tag + '-' + time + '-' + (g.course === 'CD' ? 'CD' : 'AB') + '-' + scDivLetter(g.division) + '-' + scPad2(g.group_no);
  }
  /* 4자리 확인 코드(PIN) — 2026-12-02 보안 패치로 **서버가 난수 발급한 PIN**만 씁니다.
     (예전에는 조 코드에서 계산했기 때문에 코드를 아는 사람은 PIN 도 알 수 있었습니다.)
     관리자 화면이 조편성을 열거나 저장할 때 kronos_group_pins_issue 로 받아 둡니다. */
  var SC_PINS = {};
  function scPinOf(code){
    var c = String(code || '').toUpperCase().replace(/^\s+|\s+$/g, '');
    return c ? (SC_PINS[c] || '') : '';
  }
  function scPinsSync(){
    if (!adminHash || !grp.tour) return Promise.resolve();
    var codes = [], seen = {};
    (grp.rows || []).forEach(function(r){
      var c = '';
      try { c = scCodeOf(r, r.stage, r.round_no, r.day_label); } catch (e){ c = ''; }
      if (c && !seen[c]){ seen[c] = 1; codes.push(c); }
    });
    if (!codes.length) return Promise.resolve();
    return rpc('kronos_group_pins_issue', { p_password: adminHash, p_codes: codes }).then(function(r){
      var d = r.data || {};
      if (r.ok && d.ok && d.pins){
        Object.keys(d.pins).forEach(function(k){ SC_PINS[String(k).toUpperCase()] = String(d.pins[k] || ''); });
      }
    }).catch(function(){});
  }
  function scScoreUrl(code){ return SC_BASE_URL + encodeURIComponent(code); }
  function scQr(text, px, color){ try { return window.KronosQR.svg(text, px, color || '#16243E'); } catch (e){ return ''; } }

  /* ---------------- 점수 · 백카운트 ---------------- */
  function scHoleVal(v){
    if (v === null || v === undefined || v === '') return null;
    var n = Number(String(v).replace(/[^0-9]/g, ''));
    return (isFinite(n) && n > 0 && n <= 30) ? n : null;
  }
  function scTotalOf(r){
    if (!r) return null;
    if (r.score !== null && r.score !== undefined && r.score !== '') return Number(r.score);
    var hs = r.hole_scores || null;
    if (!hs) return null;
    var sum = 0, any = false;
    for (var i = 1; i <= 18; i++){ var v = scHoleVal(hs[i]); if (v !== null){ sum += v; any = true; } }
    return any ? sum : null;
  }
  function scBcOf(r){
    if (r && Array.isArray(r.bc) && r.bc.length === 18) return r.bc;
    var hs = (r && r.hole_scores) || null;
    if (!hs) return null;
    var out = [];
    for (var h = 18; h >= 1; h--) out.push(scHoleVal(hs[h]) || 0);
    return out;
  }
  function scBcText(bc){
    if (!Array.isArray(bc) || !bc.length) return '—';
    return bc.join('-');
  }
  /* 완주 상태 — 2 완주(18홀) / 1 미완주(일부 홀 비음) / 0 불참·기권(타수 없음·0타 이하) */
  function scState(r){
    var total = scTotalOf(r);
    if (total === null || Number(total) <= 0) return 0;
    var hs = r && r.hole_scores, n = -1;
    if (hs && typeof hs === 'object'){
      n = 0;
      for (var i = 1; i <= 18; i++) if (scHoleVal(hs[i]) !== null) n++;
    } else if (r && r.holes_done !== undefined && r.holes_done !== null){
      /* 공개 순위표는 목록을 가볍게 받으므로(홀 타수는 이름을 누를 때) 진행 홀수를 씁니다. */
      n = Number(r.holes_done) || 0;
    }
    if (n > 0 && n < 18) return 1;
    return 2;
  }
  function scStateNote(st){ return st === 2 ? '' : (st === 1 ? '기권 · 미완주' : '불참 · 순위 외'); }
  /* 총타 오름차순 → 동타는 후반 9홀 합산 → 18번홀부터 1번홀 역순(백카운트) 비교
     불참(0타/빈칸)과 미완주(홀 일부 비음)는 절대 상위로 오르지 않고 항상 아래로 내려갑니다. */
  /* 후반 9홀(10~18번홀) 합산 — KPPGF 규정집 제20조 백카운트 1단계 */
  function scBackNine(r){
    var bc = scBcOf(r);
    if (Array.isArray(bc) && bc.length === 18){
      var s = 0;
      for (var i = 0; i < 9; i++) s += Number(bc[i]) || 0;   /* bc = [18,17,…,1] → 앞 9개가 10~18홀 */
      return s;
    }
    var hs = r && r.hole_scores;
    if (hs && typeof hs === 'object'){
      var s2 = 0;
      for (var h = 10; h <= 18; h++) s2 += scHoleVal(hs[h]) || 0;
      return s2;
    }
    return 0;
  }
  /* 공식 백카운트 정렬 (KPPGF 규정집 제20조 · 전국대회 18홀)
     ① 총타 오름차순 → ② 후반 코스(10~18홀) 합산 저타수 → ③ 18번 홀부터 1번 홀 역순 */
  function scCompare(a, b){
    var ka = scState(a), kb = scState(b);
    if (ka !== kb) return kb - ka;              /* 완주 → 미완주 → 불참 */
    var sa = scTotalOf(a), sb = scTotalOf(b);
    if (ka === 0) return String(a.member_name || '').localeCompare(String(b.member_name || ''));
    if (sa === null && sb === null) return String(a.member_name || '').localeCompare(String(b.member_name || ''));
    if (sa === null) return 1;
    if (sb === null) return -1;
    if (sa !== sb) return sa - sb;
    var fa = scBackNine(a), fb = scBackNine(b);
    if (fa !== fb) return fa - fb;              /* ② 후반 9홀 합산이 적은 선수가 위 */
    var ba = scBcOf(a) || [], bb = scBcOf(b) || [];
    for (var i = 0; i < 18; i++){               /* ③ 18번 홀 → 1번 홀 역순 */
      var va = Number(ba[i]) || 0, vb = Number(bb[i]) || 0;
      if (va !== vb) return va - vb;
    }
    return String(a.member_name || '').localeCompare(String(b.member_name || ''));
  }
  function scRanking(rows){
    var byDiv = {};
    (rows || []).forEach(function(r){ (byDiv[r.division] = byDiv[r.division] || []).push(r); });
    var out = [];
    GRP_DIVS.forEach(function(div){
      var arr = (byDiv[div] || []).slice().sort(scCompare);
      var prevKey = '', rank = 0, pos = 0;
      arr.forEach(function(r, i){
        var st = scState(r), total = scTotalOf(r);
        if (st === 2){
          pos++;
          var key = total + '|' + scBackNine(r) + '|' + (scBcOf(r) || []).join(',');
          if (key !== prevKey){ rank = pos; prevKey = key; }
        }
        out.push({
          division: div, rank: st === 2 ? rank : null, state: st,
          member_name: r.member_name, member_club: r.member_club,
          score: total, bc: st === 0 ? null : scBcOf(r), qualified: !!r.qualified && st === 2,
          group_no: r.group_no, start_time: r.start_time, course: r.course, slot: r.slot,
          note: st === 2 ? (r.qualified ? (rank <= 3 ? '수상 · 결선 진출' : '결선 진출') : (rank <= 3 ? '수상' : ''))
                         : scStateNote(st)
        });
      });
    });
    return out;
  }

  /* ---------------- 코스 시그니처 컬러 (A·B·C·D) --------------
     조의 코스 글자를 그대로 받아 헤더 띠·열 헤더에 자동으로 색을 입힙니다.
       A 딥 네이비 #0F2138 / #16304D   B 딥 에메랄드 #0F4A3A / #16634E
       C 딥 버건디 #5C1E2B / #782738   D 딥 브론즈  #6B4C1B / #856024
     d = 헤더 띠(진한 톤) · m = 열 헤더(한 단계 밝은 톤) — 흰 글씨 대비 10:1 이상인 다크 톤만 씁니다. */
  var SC_CC = {
    A: { d: '#0F2138', m: '#16304D', name: '딥 네이비' },
    B: { d: '#0F4A3A', m: '#16634E', name: '딥 에메랄드' },
    C: { d: '#5C1E2B', m: '#782738', name: '딥 버건디' },
    D: { d: '#6B4C1B', m: '#856024', name: '딥 브론즈' }
  };
  function scCc(letter){
    var L = String(letter == null ? '' : letter).toUpperCase().charAt(0);
    return SC_CC[L] || null;
  }
  function scCcOf(letter){ return scCc(letter) || SC_CC.A; }
  /* 국가대회 카드(table.sc) — 1조는 표 단위(tr.bar.ccA), 2조는 칸 단위(th.ccA)로 같은 4색을 씁니다. */
  function scCcCssSc(){
    var GOLD = '#B4945C', out = '', L, c;
    for (L in SC_CC){
      if (!SC_CC.hasOwnProperty(L)) continue;
      c = SC_CC[L];
      out +=
        'table.sc tr.bar.cc' + L + '{background:' + c.d + ';border-color:' + c.d + '}' +
        'table.sc tr.bar.cc' + L + ' th{background:' + c.d + ';border-color:' + c.d + '}' +
        'table.sc tr.bar.cc' + L + ' th.r{border-left:.45mm solid ' + GOLD + '}' +
        'table.sc tr.bar th.cc' + L + ':not(.hl){background:' + c.d + ';border-color:' + c.d + '}' +      /* 출발 홀(td.hl 샴페인)은 코스 색으로 덮지 않음 */
        'table.sc tr.bar th.pl.cc' + L + '{background:' + c.m + ';border-color:' + c.m + '}' +
        'table.sc tr.bar th.cc' + L + '.r{border-left:.45mm solid ' + GOLD + '}' +
        'table.sc tr.hd1.cc' + L + ' th.l{background:' + c.d + ';border-color:' + c.d + '}' +
        'table.sc tr.hd1 th.l.cc' + L + '{background:' + c.d + ';border-color:' + c.d + '}' +
        'table.sc tr.hd1.cc' + L + ' th:not(.l):not(.hl):not(.sub){background:' + c.m + ';border-color:' + c.m + '}' +
        'table.sc tr.hd1 th.cc' + L + ':not(.l):not(.hl):not(.sub){background:' + c.m + ';border-color:' + c.m + '}' +
        'table.sc tr.holes th.cc' + L + ':not(.hl):not(.sub){background:' + c.m + ';border-color:' + c.m + '}' +
        'table.sc tr.holes.cc' + L + ' th:not(.hl):not(.sub){background:' + c.m + ';border-color:' + c.m + '}' +
        'table.sc tr.holes th.sub.cc' + L + '{background:' + c.m + ';border-color:' + c.m + ';color:#F5EAD4}';
    }
    /* 2조 오른쪽 끝 '소계·합계' 칸 — 두 코스 어느 쪽도 아닌 샴페인 골드 */
    out += 'table.sc tr.bar th.ccG{background:' + GOLD + ';border-color:' + GOLD + ';color:#fff;' +
      'border-left:.45mm solid #96773F}';
    return out;
  }
  /* 동호회 카드(table.kt) — 면마다 그 코스 색 */
  function scCcCssKt(){
    var GOLD = '#B38F52', GOLD_L = '#DCC08C', out = '', L, c;
    for (L in SC_CC){
      if (!SC_CC.hasOwnProperty(L)) continue;
      c = SC_CC[L];
      out +=
        '.kff table.kt tr.kbar.cc' + L + ' th.crs{background:' + c.d + ';border-color:' + c.d + '}' +
        '.kff table.kt tr.kbar.cc' + L + ' th.hh:not(.hl){background:' + c.m + ';border-color:' + c.m + '}' +
        '.kff table.kt tr.kbar.cc' + L + ' th.sub{background:' + GOLD + ';border-color:' + GOLD + '}' +
        '.kff table.kt tr.khd.cc' + L + ' th:not(.hl):not(.sub){background:' + c.m + ';border-color:' + c.m + '}';
    }
    return out;
  }

  /* ---------------- 스코어카드 문서 (A4) ---------------- */
  function scCss(){
    var NAVY = '#16243E', GOLD = '#B4945C', GOLD_L = '#D9C49A', CREAM = '#FBF7EE';
    var LINE = '#A9B4C6', GRAY = '#5B6779';
    var HL_FILL = '#FBF0D8', HL_FILL2 = '#F6E4BE', HL_PAR = '#EFDDB6', HL_SIG = '#F7E8C8',
        HL_HEAD = '#E8D3A6', HL_WM = '#DFC69C', HL_INK = '#6B4E1E', HL_LINE = '#8E7038';
    return '@page{size:A4 portrait;margin:0}' +
      'html,body{margin:0;padding:0;background:#fff;color:' + NAVY + ';' +
      'font-family:"Pretendard Variable","Pretendard",-apple-system,BlinkMacSystemFont,"Noto Sans KR","Malgun Gothic","Apple SD Gothic Neo",sans-serif;' +
      '-webkit-print-color-adjust:exact;print-color-adjust:exact;font-size:3mm}' +
      '*{box-sizing:border-box;margin:0;padding:0}' +
      'img{display:block}' +
      '.sheet{position:relative;isolation:isolate;width:210mm;height:297mm;background:#fff;display:flex;flex-direction:column;overflow:hidden;page-break-after:always;break-after:page}' +
      /* 워터마크 — 표·글씨 위에 multiply 로 얹어 흰 면만 은은한 샴페인 골드로 물들고 검정 글씨·표 선·QR 은 그대로 */
      '.scwm{position:absolute;pointer-events:none;mix-blend-mode:multiply;z-index:3}' +
      '.sheet:last-child{page-break-after:auto;break-after:auto}' +
      /* 밴드 */
      '.band{background:' + NAVY + ';color:#fff;display:flex;align-items:center;padding:1.2mm 4mm;position:relative;overflow:hidden}' +
      '.band .seal{flex:0 0 auto}' +
      '.band .htxt{flex:1 1 auto;padding-left:3.2mm;min-width:0}' +
      '.eyebrow{font-size:2.35mm;letter-spacing:.3mm;color:' + GOLD_L + ';line-height:1.35;white-space:nowrap;overflow:hidden}' +
      '.h1{font-weight:700;color:#fff;letter-spacing:.05mm;line-height:1.22;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.h2{color:#DCE2EC;letter-spacing:.02mm;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.qrcard{flex:0 0 auto;background:#fff;border:.45mm solid ' + GOLD + ';border-radius:1.6mm;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:.8mm}' +
      '.qrlab{color:' + NAVY + ';font-weight:700;letter-spacing:.05mm;font-variant-numeric:tabular-nums}' +
      '.qrpins{color:#fff;background:' + GOLD + ';font-weight:700;border-radius:.8mm;letter-spacing:.12mm;font-variant-numeric:tabular-nums;display:inline-block}' +
      '.qrdesc{color:' + GRAY + ';text-align:center;line-height:1.28}' +
      /* 조 정보 띠 */
      '.strip{background:' + CREAM + ';border-top:.3mm solid ' + GOLD + ';border-bottom:.3mm solid ' + GOLD + ';display:flex;align-items:center;padding:0 3mm;gap:2.4mm}' +
      '.chip{background:' + NAVY + ';color:#fff;font-weight:700;border-radius:.8mm;padding:.9mm 3mm 1mm;letter-spacing:.1mm;white-space:nowrap}' +
      '.chip b{color:' + GOLD_L + '}' +
      '.sbadge{background:' + GOLD + ';color:#fff;font-weight:700;border-radius:.8mm;display:inline-flex;align-items:center;letter-spacing:.06mm;border:.3mm solid #96773F;white-space:nowrap}' +
      '.sbadge u{text-decoration:none;color:#FFF6E2;margin-right:1.2mm}' +
      '.sbadge em{font-style:normal;font-variant-numeric:tabular-nums;font-weight:700;margin-right:.6mm}' +
      '.strip .meta{color:' + NAVY + ';letter-spacing:.02mm}' +
      '.strip .meta b{font-variant-numeric:tabular-nums}' +
      '.strip .r{margin-left:auto;color:' + GRAY + ';text-align:right;white-space:nowrap}' +
      /* 선수 카드 */
      '.roster{display:flex}' +
      '.pcard{flex:1 1 0;border:.3mm solid ' + LINE + ';border-left:1.2mm solid ' + GOLD + ';display:flex;align-items:center;padding:1.6mm 2mm;background:#fff;min-width:0}' +
      '.pcard+.pcard{margin-left:3mm}' +
      '.no{flex:0 0 auto;width:6.4mm;height:6.4mm;border-radius:50%;border:.35mm solid ' + GOLD + ';color:' + NAVY + ';font-weight:700;display:flex;align-items:center;justify-content:center;margin-right:2mm;font-variant-numeric:tabular-nums}' +
      '.pname{font-weight:700;color:' + NAVY + ';line-height:1.1;letter-spacing:.15mm;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}' +
      '.pteam{color:' + GRAY + ';line-height:1.25;letter-spacing:.05mm;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.pcard.is-empty .pname{color:#B3BBC8}' +
      /* 안내 */
      '.instr{display:flex;align-items:center;background:#fff;border:.3mm dashed ' + GOLD + ';padding:0 2.2mm}' +
      '.zbadge{flex:0 0 auto;width:6.2mm;height:6.2mm;background:' + NAVY + ';color:' + GOLD_L + ';font-weight:700;display:flex;align-items:center;justify-content:center;margin-right:2.2mm;border-radius:.6mm}' +
      '.instr .t{color:' + NAVY + ';letter-spacing:.02mm;line-height:1.35}' +
      '.instr .t em{font-style:normal;font-weight:700;color:' + GOLD + '}' +
      '.instr .t u{text-decoration:none;color:' + HL_INK + ';font-weight:700}' +
      /* 표 */
      'table.sc{width:100%;border-collapse:collapse;table-layout:fixed}' +
      'table.sc th,table.sc td{border:.28mm solid ' + LINE + ';padding:0;overflow:hidden}' +
      'table.sc tr.bar th{background:' + NAVY + ';color:#fff;font-weight:700;border-color:' + NAVY + ';border-bottom:.3mm solid #46536A;letter-spacing:.08mm;text-align:left}' +
      'table.sc tr.bar th.l{padding-left:2.2mm}' +
      'table.sc tr.bar th.r{text-align:center;color:' + GOLD_L + ';border-left:.4mm solid ' + GOLD + ';white-space:nowrap;letter-spacing:.03mm}' +
      'table.sc tr.bar th.m{text-align:center;border-left:.3mm solid #3A4860}' +
      /* 18홀 가로형(2조) — ‘선수’·‘A 소계/B 소계/합계’는 두 줄 병합, ‘A코스’‘B코스’는 9칸 병합 */
      'table.sc tr.bar th.pl{background:' + NAVY + ';text-align:center;padding:0;letter-spacing:.06mm;line-height:1}' +
      'table.sc tr.bar th.cn{text-align:center;padding:0;font-weight:700;line-height:1;letter-spacing:.08mm}' +
      'table.sc tr.bar th.sub{background:' + GOLD + ';border-color:' + GOLD + ';text-align:center;padding:0;' +
        'font-weight:700;white-space:nowrap;letter-spacing:.02mm}' +
      'table.sc tr.bar th.hl{background:' + HL_HEAD + ';color:' + NAVY + ';border:.5mm solid ' + HL_LINE + ';padding:0;line-height:1;text-align:center}' +      /* 1안 병합 칸 */
      'table.sc tr.bar th.hl .hn{display:block;font-weight:700;line-height:1.05}' +
      'table.sc tr.bar th.hl .hs{display:block;font-weight:700;color:' + HL_INK + ';line-height:1.12;letter-spacing:.01mm}' +
      /* 한 줄 머리 — 코스명 바와 홀 번호줄을 합친 헤더(tournament). ‘A코스’·홀 번호·소계가 큼직하게 */
      'table.sc tr.hd1 th{color:#fff;font-weight:700;text-align:center;border-color:' + NAVY + ';line-height:1;' +
        'font-variant-numeric:tabular-nums}' +
      'table.sc tr.hd1 th.l{background:' + NAVY + ';letter-spacing:.06mm;font-variant-numeric:normal}' +
      'table.sc tr.hd1 th.sub{background:' + GOLD + ';border-color:' + GOLD + ';letter-spacing:.03mm;white-space:nowrap}' +
      'table.sc tr.hd1 th.hl{background:' + HL_HEAD + ';color:' + NAVY + ';border:.5mm solid ' + HL_LINE + ';padding:0;line-height:1}' +
      'table.sc tr.hd1 th.hl .hn{display:block;font-weight:700;line-height:1.06}' +
      'table.sc tr.hd1 th.hl .hs{display:block;font-weight:700;color:' + HL_INK + ';line-height:1.12;letter-spacing:.01mm}' +
      'table.sc tr.holes th{background:' + NAVY + ';color:#fff;font-weight:700;text-align:center;border-color:' + NAVY + ';font-variant-numeric:tabular-nums;line-height:1}' +
      'table.sc tr.holes th.pl{text-align:left;padding-left:2mm;letter-spacing:.05mm;font-variant-numeric:normal}' +
      'table.sc tr.holes th.sub{background:' + GOLD + ';border-color:' + GOLD + '}' +
      'table.sc tr.holes th.hl{background:' + HL_HEAD + ';color:' + NAVY + ';border-left:.85mm solid ' + HL_LINE + ';border-right:.85mm solid ' + HL_LINE + ';border-top:.5mm solid ' + HL_LINE + ';border-bottom:.5mm solid ' + HL_LINE + ';padding:0;line-height:1}' +
      'table.sc tr.holes th.hl .hn{display:block;font-weight:700;line-height:1.06}' +
      'table.sc tr.holes th.hl .hs{display:block;font-weight:700;color:' + HL_INK + ';line-height:1.12;letter-spacing:.01mm}' +
      'table.sc tr.par th{background:#EDEFF4;color:' + NAVY + ';text-align:center;font-weight:700;font-variant-numeric:tabular-nums}' +
      'table.sc tr.par th.pl{text-align:left;padding-left:2mm;color:' + GRAY + ';letter-spacing:.12mm;font-variant-numeric:normal}' +
      'table.sc tr.par th.sub{background:#F1E7D3;color:#7A5F30}' +
      'table.sc tr.par th.hl{background:' + HL_PAR + ';color:' + NAVY + ';border-left:.85mm solid ' + HL_LINE + ';border-right:.85mm solid ' + HL_LINE + '}' +
      'table.sc td.hc{position:relative;background:#fff}' +
      'table.sc td.hc .tw{position:absolute;left:0;right:0;top:0;height:37%;display:flex;align-items:center;justify-content:center;color:#D2D9E5;line-height:1;background:#F5F7FB;border-bottom:.22mm solid #BFC7D4}' +
      'table.sc td.hc .nb{position:absolute;left:0;right:0;bottom:0;height:63%;background:#fff}' +
      'table.sc td.hc.hl{background:' + HL_FILL + ';border-left:.85mm solid ' + HL_LINE + ';border-right:.85mm solid ' + HL_LINE + '}' +
      'table.sc td.hc.hl .tw{color:' + HL_WM + ';background:#F2E4C4;border-bottom:.22mm solid #A9834B}' +
      'table.sc td.hc.hl .nb{background:' + HL_FILL2 + '}' +
      'table.sc td.sub{background:#F7F2E7}' +
      'table.sc td.sub2{background:#F3ECDC}' +
      'table.sc td.pl{padding:.8mm 1.8mm}' +
      'table.sc td.pl .row{display:flex;align-items:center;min-width:0}' +
      'table.sc td.pl .nn{width:5.2mm;height:5.2mm;border-radius:50%;border:.28mm solid ' + GOLD + ';color:' + NAVY + ';font-weight:700;display:flex;align-items:center;justify-content:center;margin-right:1.6mm;flex:0 0 auto}' +
      'table.sc td.pl .nm{font-weight:700;letter-spacing:.12mm;line-height:1.05;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      'table.sc td.pl .tm{color:' + GRAY + ';line-height:1.2;letter-spacing:.04mm;margin-top:.3mm;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      'table.sc td.pl.is-empty .nm{color:#C3CAD6}' +
      'table.sc tr.srow th.pl{background:' + CREAM + ';text-align:left;padding-left:1.8mm;border-top:.55mm solid ' + GOLD + '}' +
      'table.sc tr.srow th.pl span{display:block;font-weight:700;color:' + NAVY + ';letter-spacing:.1mm;line-height:1.15}' +
      'table.sc tr.srow th.pl b{display:block;font-weight:400;color:' + GRAY + ';letter-spacing:.08mm;line-height:1.15}' +
      'table.sc tr.srow td.sg{background:#FFFDF6;border-top:.55mm solid ' + GOLD + ';position:relative}' +
      'table.sc tr.srow td.sg .ln{position:absolute;left:.9mm;right:.9mm;bottom:1.9mm;border-bottom:.25mm dotted #BFA36F}' +
      'table.sc tr.srow td.sg.hl{background:' + HL_SIG + ';border-left:.85mm solid ' + HL_LINE + ';border-right:.85mm solid ' + HL_LINE + '}' +
      'table.sc tr.srow td.sg.hl .ln{border-bottom:.3mm dotted ' + HL_LINE + '}' +
      /* 서명 */
      '.sig{display:flex;flex-direction:column}' +
      '.sig .lbl{display:flex;align-items:center;color:' + NAVY + ';font-weight:700;letter-spacing:.12mm}' +
      '.sig .lbl .rule{flex:1;height:.3mm;background:' + GOLD + ';margin-left:2.4mm}' +
      '.sigrow{display:flex}' +
      '.sigbox{flex:1 1 0;border:.3mm solid ' + LINE + ';position:relative;background:#fff}' +
      '.sigbox+.sigbox{margin-left:2mm}' +
      '.sigbox .cap{position:absolute;top:.9mm;left:1.6mm;color:' + GRAY + ';letter-spacing:.04mm}' +
      '.sigbox .cap b{color:' + NAVY + '}' +
      '.sigbox .ln{position:absolute;left:2mm;right:2mm;bottom:3.4mm;border-bottom:.3mm solid #CBD2DE}' +
      /* 하단 */
      '.memo{border:.28mm solid ' + LINE + ';padding:1.4mm 2mm;position:relative}' +
      '.memo .cap{color:' + GRAY + ';letter-spacing:.1mm}' +
      '.memo .cap b{color:' + GOLD + '}' +
      '.memo .ln{position:absolute;left:2mm;right:2mm;border-bottom:.25mm dotted #CBD2DE}' +
      '.hq{border:.28mm solid ' + LINE + ';display:flex;align-items:center;padding:1mm}' +
      '.hq .t{padding-left:1.8mm}' +
      '.hq .t b{display:block;font-weight:700;letter-spacing:.06mm}' +
      '.hq .t span{display:block;color:' + GRAY + ';line-height:1.3;margin-top:.4mm}' +
      '.foot{display:flex;align-items:center;border-top:.3mm solid ' + NAVY + '}' +
      '.foot .note{color:' + NAVY + ';letter-spacing:.02mm}' +
      '.foot .note b{color:#8C2F2F}' +
      '.foot .brand{margin-left:auto;display:flex;align-items:center;color:' + GRAY + '}' +
      '.foot .brand .off{color:' + GOLD + ';font-weight:700;margin-left:1.2mm}' +
      '.foot .brand img{margin-left:2.2mm}' +
      '.cut{height:11mm;display:flex;align-items:center;position:relative}' +
      '.cut .dash{flex:1;border-top:.35mm dashed #9AA5B8}' +
      '.cut .lb{font-size:2.1mm;color:' + GRAY + ';letter-spacing:.35mm;padding:0 2.2mm}' +
      '.half{height:133.5mm;display:flex;flex-direction:column}' +
      '.roster1{display:flex;align-items:center;border:.28mm solid ' + LINE + ';border-left:1.1mm solid ' + GOLD + ';padding:0 2mm}' +
      '.half{position:relative}' +
      '.roster1 .rc{color:' + NAVY + ';letter-spacing:.02mm;margin-right:4.2mm;white-space:nowrap}' +
      '.roster1 .rn{font-weight:700;color:' + GOLD + '}' +
      '.roster1 .rc i{font-style:normal;color:' + GRAY + '}' +
      '.roster1 .rlab{margin-left:auto;color:' + GRAY + ';letter-spacing:.2mm;white-space:nowrap;display:flex;align-items:center;gap:3.2mm}' +
      '.sig2{display:flex}' +
      '.foot2{display:flex;align-items:center;border-top:.3mm solid ' + NAVY + '}' +
      '.foot2 .r{margin-left:auto;color:' + GRAY + ';display:flex;align-items:center}' +
      '.foot2 .r img{margin-left:1.8mm}' +
      scCcCssSc();
  }

  function scBandHTML(o){
    /* o: {code, pin, tour, meta, bandH, sealMm, titleSize, subSize, cardW, cardH, qrPx} */
    var codeLine = (o.noDesc ? '' : 'SCAN · ') + o.code;
    return '<div class="band" style="height:' + scMm(o.bandH) + '">' +
      '<img class="seal" src="' + aesc(scUrl(SC_IMG_SEAL)) + '" style="width:' + scMm(o.sealMm) + ';height:' + scMm(o.sealMm) + '" alt="">' +
      '<div class="htxt">' +
        '<div class="eyebrow" style="font-size:' + scMm(o.eyebrowSize || 2.35) + '">사단법인 대한프로파크골프연맹 &nbsp;·&nbsp; KPPGF &nbsp;×&nbsp; KRONOS &nbsp;·&nbsp; OFFICIAL SCORECARD</div>' +
        '<div class="h1" style="font-size:' + scMm(o.titleSize) + '">' + aesc(o.tour) + '</div>' +
        '<div class="h2" style="font-size:' + scMm(o.subSize) + '">' + aesc(o.meta) + '</div>' +
      '</div>' +
      '<div class="qrcard" style="width:' + scMm(o.cardW) + ';height:' + scMm(o.cardH) + '">' +
        scQr(scScoreUrl(o.code), o.qrPx * SC_PX) +
        '<div class="qrlab" style="font-size:' + scMm(o.codeSize) + ';margin-top:.6mm">' + aesc(codeLine) + '</div>' +
        '<div class="qrpins" style="font-size:' + scMm(o.pinSize) + ';margin-top:.6mm;padding:.25mm 1.6mm">PIN ' + aesc(o.pin) + '</div>' +
        (o.noDesc ? '' : '<div class="qrdesc" style="font-size:' + scMm(o.descSize) + ';margin-top:.5mm">QR 스캔 후 PIN 입력<br>이 조 점수 즉시 전송</div>') +
      '</div>' +
    '</div>';
  }

  /* 2026-12-02 — 상단 이름 박스(개인전 4인 카드 · 혼성 2팀 밴드)는 삭제했습니다.
     표 왼쪽 ‘선수’ 칸에 이름이 이미 크게 들어가므로 위쪽에 같은 이름을 또 두지 않습니다.
     (scRosterCards · scBestBallBand 는 쓰는 곳이 없어 함께 지웠습니다.) */

  function scHoleTh(i, hl, fsNo, fsSt, cc, rs){
    var cl = (hl ? 'hl' : '') + (cc ? (hl ? ' ' : '') + 'cc' + cc : '');
    var span = rs ? ' rowspan="' + rs + '"' : '';
    if (hl) return '<th class="' + cl + '"' + span + '><span class="hn" style="font-size:' + scMm(fsNo) + '">' + i + '</span><span class="hs" style="font-size:' + scMm(fsSt) + '">★출발</span></th>';
    return '<th' + (cl ? ' class="' + cl + '"' : '') + span + ' style="font-size:' + scMm(fsNo) + '">' + i + '</th>';
  }
  function scHoleCell(hl, fsZw){
    return '<td class="hc' + (hl ? ' hl' : '') + '"><span class="tw" style="font-size:' + scMm(fsZw) + '">正</span><span class="nb"></span></td>';
  }
  function scSigCell(hl){ return '<td class="sg' + (hl ? ' hl' : '') + '"><span class="ln"></span></td>'; }
  /* 혼성부 = 베스트볼(2인 1팀) — 한 조 2팀, 스코어카드는 2줄(2팀)로 기록합니다. */
  function grpIsBestBall(div){ return String(div || '') === '혼성부'; }
  function scGroupLines(g){
    if (grpIsBestBall(g.division)){
      var a = [g.slots[0], g.slots[1]].filter(Boolean);
      var b = [g.slots[2], g.slots[3]].filter(Boolean);
      var mk = function(arr){
        return { names: arr.map(function(x){ return x.member_name; }).join(' · '),
                 club: arr[0] ? String(arr[0].member_club || '') : '', empty: !arr.length, no: '', team: true };
      };
      return [mk(a), mk(b),
              { names: '', club: '', empty: true, blank: true, no: '' },
              { names: '', club: '', empty: true, blank: true, no: '' }];
    }
    return g.slots.map(function(p, i){
      return { names: p ? String(p.member_name || '') : '', club: p ? String(p.member_club || '') : '',
               empty: !p, no: String(i + 1) };
    });
  }
  function scLineCell(line, nameSize, teamSize, noSize){
    /* 번호뱃지·지역/클럽명 없이 이름만 — 이름 열 정중앙 */
    if (line.empty){
      return line.blank
        ? '<td class="pl is-empty"><div class="row">&nbsp;</div></td>'
        : '<td class="pl is-empty"><div class="row" style="justify-content:center"><span style="min-width:0;text-align:center">' +
          '<span class="nm" style="font-size:' + scMm(nameSize) + '">빈 자리</span></span></div></td>';
    }
    return '<td class="pl"><div class="row" style="justify-content:center">' +
      '<span style="min-width:0;text-align:center">' +
        '<span class="nm" style="font-size:' + scMm(nameSize) + '">' + aesc(line.names) + '</span>' +
      '</span></div></td>';
  }
  function scPlayerCell(p, nameSize, teamSize, noSize){
    /* 번호·지역/클럽명 없이 이름만 (현재 다른 화면에서 쓰지 않지만 규칙을 맞춰 둡니다) */
    if (!p) return '<td class="pl is-empty"><div class="row" style="justify-content:center">' +
      '<span style="min-width:0;text-align:center"><span class="nm" style="font-size:' + scMm(nameSize) + '">빈 자리</span></span></div></td>';
    return '<td class="pl"><div class="row" style="justify-content:center"><span style="min-width:0;text-align:center">' +
      '<span class="nm" style="font-size:' + scMm(nameSize) + '">' + aesc(p.member_name || '') + '</span></span></div></td>';
  }

  function scTableA(g, front, start){
    /* 혼성 베스트볼은 2팀뿐 — 빈 줄 없이 두 줄을 표 높이만큼 크게 나눠 씁니다.
       표 제목은 'A/B(C/D)코스 1~9홀', 우측은 'A 소계 · B 소계' / '합계' 로 적고,
       두 번째 표 홀 번호는 10~18 이 아니라 1~9 (출발 홀은 start-9 로 강조)입니다. */
    var best = grpIsBestBall(g.division);
    var nRows = best ? 2 : 4;
    var rowH = best ? 27.1 : 13.5, headH = 7.2, parH = 5.6, barH = 4.4, sigH = 9.4;
    var tblH = barH + headH + parH + rowH * nRows + sigH;
    var hdH = barH + headH;                 /* 코스명 바 + 홀 번호줄 → 한 줄 머리(11.4mm) */
    var fw = (186 - 36 - 16) / 9, bw = (186 - 36 - 13 - 16) / 9;
    var CL = front ? scCourseLetter(g.course) : (g.course === 'CD' ? 'D' : 'B');
    var label = CL + '코스';
    var holes = [1,2,3,4,5,6,7,8,9];
    /* 두 번째 표는 홀 표기 1~9 · 실제 홀 10~18 → start(10~18)를 1~9로 되돌려 강조 */
    var isStart = function(i){ return front ? (i === start) : (i + 9 === start); };
    var subLbl = CL + ' 소계';
    var parAll = scParsOf(g.course);
    var par = front ? parAll.slice(0, 9) : parAll.slice(9, 18);
    var parOut = scParSum(g.course, 0, 9), parIn = scParSum(g.course, 9, 18), parTot = parOut + parIn;
    var colgroup = '<colgroup><col style="width:36mm">' +
      holes.map(function(){ return '<col style="width:' + (front ? fw : bw).toFixed(3) + 'mm">'; }).join('') +
      (front ? '<col style="width:16mm">' : '<col style="width:13mm"><col style="width:16mm">') + '</colgroup>';
    var h = '<table class="sc" style="height:' + scMm(tblH) + ';' + (front ? '' : 'margin-top:2.2mm') + '">' + colgroup;
    /* 한 줄 머리 — 왼쪽 ‘A코스’ + 홀 1~9(큼직) + 오른쪽 ‘A 소계’(B코스는 ‘B 소계·합계’). 코스명 바는 없습니다. */
    h += '<tr class="hd1 cc' + CL + '" style="height:' + scMm(hdH) + '">' +
      '<th class="l" style="font-size:5.3mm">' + label + '</th>' +
      holes.map(function(i){ return scHoleTh(i, isStart(i), 5.2, 2.3); }).join('') +
      (front ? '<th class="sub" style="font-size:' + (best ? 4.2 : 4.6) + 'mm">' + subLbl + '</th>'
             : '<th class="sub" style="font-size:' + (best ? 3.5 : 3.8) + 'mm">' + subLbl + '</th>' +
               '<th class="sub" style="font-size:' + (best ? 3.5 : 3.8) + 'mm">합계</th>') +
      '</tr>';
    h += '<tr class="par" style="height:' + scMm(parH) + '"><th class="pl" style="font-size:2.5mm">PAR</th>' +
      holes.map(function(i, k){ return '<th class="' + (isStart(i) ? 'hl' : '') + '" style="font-size:3.2mm">' + par[k] + '</th>'; }).join('') +
      (front ? '<th class="sub" style="font-size:3.2mm">' + parOut + '</th>' : '<th class="sub" style="font-size:3.2mm">' + parIn + '</th><th class="sub" style="font-size:3.2mm">' + parTot + '</th>') +
      '</tr>';
    var lines = scGroupLines(g);
    for (var i = 0; i < nRows; i++){
      h += '<tr class="tr-x" style="height:' + scMm(rowH) + '">' + scLineCell(lines[i], best ? 4.4 : 4.1, 2.4, 2.9) +
        holes.map(function(x){ return scHoleCell(isStart(x), best ? 3.6 : 3.2); }).join('') +
        (front ? '<td class="sub"></td>' : '<td class="sub"></td><td class="sub2"></td>') + '</tr>';
    }
    h += '<tr class="srow" style="height:' + scMm(sigH) + '"><th class="pl"><span style="font-size:2.45mm">심판 서명</span><b style="font-size:1.55mm">REFEREE SIGN</b></th>' +
      holes.map(function(x){ return scSigCell(isStart(x)); }).join('') +
      (front ? '<td class="sub"></td>' : '<td class="sub"></td><td class="sub"></td>') + '</tr>';
    h += '</table>';
    return h;
  }

  function scSheetA(g, ctx){
    var start = scStartHoleOfGroup(g);
    var CL = start <= 9 ? scCourseLetter(g.course) : (g.course === 'CD' ? 'D' : 'B');
    var code = scCodeOf(g, ctx.stage, ctx.round, ctx.day);
    var pin = scPinOf(code) || '····';
    var meta = (g.group_label ? g.group_label + ' · ' : '') + ctx.dayLabel + ' · ' + g.start_time + ' ' + grpTeeLabel(g.tee) + ' · ' + g.division +
      ' · ' + scCourseLabelOf(g.course) + ' 구장 (18홀) · ' + scGroupTitle(g);
    var h = '<div class="sheet" style="padding:10mm 12mm 8mm">';
    /* 12% 샴페인 골드 날개 K 워터마크 — A4 정중앙 1개(폭 165mm = 본문 78%) */
    h += '<img class="scwm" src="' + aesc(scUrl(SC_IMG_WM)) + '" alt="" ' +
      'style="left:105mm;top:148.5mm;width:165mm;transform:translate(-50%,-50%)">';
    h += scBandHTML({ code: code, pin: pin, tour: ctx.tour, meta: meta, bandH: 32, sealMm: 19.5,
      titleSize: 4.55, subSize: 2.95, cardW: 29, cardH: 29, qrPx: 16.2,
      codeSize: 1.6, pinSize: 2.2, descSize: 1.2 });
    /* 조 정보 띠 — 2026-12-02 개편: [그룹] [조] [★출발 홀] 세 배지만 큼직하게.
       구장·홀수·PAR·편성 같은 자질구레한 문구는 띄지 않습니다(밴드 부제에 이미 있음).
       띠 24mm · 배지 21mm · 글자 8.4mm (기존 13mm/5.0mm 대비 약 2.2배) —
       세 배지는 flex-grow로 폭을 나눠 한 줄에 좌우 균형 있게 꽉 채웁니다. */
    h += '<div class="strip" style="height:24mm;gap:4mm">' +
      (g.group_label ? '<span class="chip" style="flex:1 1 auto;display:inline-flex;align-items:center;justify-content:center;height:21mm;font-size:8.4mm;padding:0 5mm;border-radius:2.2mm;letter-spacing:.25mm">' + aesc(g.group_label) + '</span>' : '') +
      '<span class="chip" style="flex:1 1 auto;display:inline-flex;align-items:center;justify-content:center;height:21mm;font-size:8.4mm;padding:0 5mm;border-radius:2.2mm;letter-spacing:.25mm">' + (g.hole_label ? ('<b>' + aesc(g.hole_label) + '</b>&nbsp;대기조') : ('제&nbsp;<b>' + g.group_no + '</b>&nbsp;조')) + '</span>' +
      '<span class="sbadge" style="flex:1 1 auto;justify-content:center;height:21mm;font-size:8.4mm;padding:0 5mm;border-radius:2.2mm"><u style="font-size:6.2mm;margin-right:1.8mm">★</u><em>' + CL + start + '</em>번 홀 출발</span>' +
      '</div>';
    h += grpIsBestBall(g.division)
      ? '<div style="flex:0 0 7mm;height:7mm;margin-top:1.8mm;display:flex;align-items:center;gap:2mm;padding:0 2.2mm;' +
        'border:.3mm dashed #B4945C;background:#fff">' +
        '<span style="flex:0 0 auto;background:#16243E;color:#D9C49A;font-weight:700;font-size:3.2mm;padding:.6mm 1.6mm;border-radius:.8mm">★</span>' +
        '<span style="font-size:2.7mm;line-height:1.45;color:#16243E">출발 홀은 <b style="color:#6B4E1E">' + CL + start + '번 홀</b>입니다. ' +
        '<em style="font-style:normal;font-weight:700;color:#B4945C">2인 1팀 베스트볼</em> — 팀당 한 줄로 기록합니다.</span></div>'
      : '<div class="instr" style="height:6.8mm;margin-top:1.8mm"><span class="zbadge" style="font-size:3.3mm">★</span>' +
        '<span class="t" style="font-size:2.95mm">출발 홀은 <u>' + CL + start + '번 홀</u>입니다. 각 홀마다 타수 숫자를 <em>아래 칸에 크게</em> 기입하고, 위 칸(<em>正</em>)은 보조 체크용으로 활용해 주세요.</span></div>';
    h += '<div style="margin-top:2mm">' + scTableA(g, true, start) + '</div>';
    h += scTableA(g, false, start);
    var sigSlots = g.slots.map(function(p, i){
      return { names: p ? String(p.member_name || '') : '', empty: !p, no: String(i + 1) };
    });
    h += '<div class="sig" style="height:19mm;margin-top:2.2mm">' +
      '<div class="lbl" style="font-size:2.5mm;height:4mm">선수 본인 서명 <span style="font-weight:400;font-size:2.2mm;color:#5B6779">&nbsp;PLAYER SIGNATURE</span><span class="rule"></span></div>' +
      '<div class="sigrow" style="flex:1">' +
        sigSlots.map(function(p){
          return '<div class="sigbox"><div class="cap" style="font-size:2.1mm;text-align:center">' + (p.empty ? '—' : '<b>' + aesc(p.names || '') + '</b>') + ' 본인 서명</div><div class="ln"></div></div>';
        }).join('') +
      '</div></div>';
    /* 2026-12-02 — 메모/특이사항 칸은 20mm → 16.5mm로 줄여 띠·표에 높이를 넘깁니다(QR 14.4mm). */
    h += '<div style="display:flex;height:16.5mm;margin-top:1.6mm">' +
      '<div class="memo" style="flex:1"><div class="cap" style="font-size:2.1mm">메모 / 특이사항 &nbsp;<b>MEMO</b></div>' +
        '<div class="ln" style="bottom:3.6mm"></div><div class="ln" style="bottom:8.6mm"></div></div>' +
      '<div class="hq" style="flex:0 0 54mm;margin-left:3mm;padding:.9mm 1.6mm">' + scQr(scScoreUrl(code), 14.4 * SC_PX) +
        '<div class="t"><b style="font-size:2.05mm">본부 접수용 QR</b><span style="font-size:1.75mm">제출 시 스캔<br>' + aesc(code) + ' · PIN ' + aesc(pin) + '</span></div></div>' +
      '</div>';
    h += '<div class="foot" style="height:7.8mm;margin-top:auto">' +
      '<div class="note" style="font-size:2.35mm"><b>※</b> 경기 종료 후 타수 확인 및 서명하여 대회 본부에 제출해 주세요.</div>' +
      '<div class="brand" style="font-size:2.05mm">사단법인 대한프로파크골프연맹<span class="off">공식 대행</span>' +
        '<img src="' + aesc(scUrl(SC_IMG_WORD)) + '" style="height:2.5mm" alt="KRONOS">' +
        '<img src="' + aesc(scUrl(SC_IMG_WING)) + '" style="height:6.0mm" alt="KRONOS 엠블럼">' +
      '</div></div>';
    h += '</div>';
    return h;
  }

  function scHalfB(g, ctx){
    var start = scStartHoleOfGroup(g);
    var CL = start <= 9 ? scCourseLetter(g.course) : (g.course === 'CD' ? 'D' : 'B');
    var CLf = scCourseLetter(g.course), CLb = (g.course === 'CD' ? 'D' : 'B');
    var code = scCodeOf(g, ctx.stage, ctx.round, ctx.day);
    var pin = scPinOf(code) || '····';
    var meta = (g.group_label ? g.group_label + ' · ' : '') + ctx.dayLabel + ' · ' + g.start_time + ' ' + grpTeeLabel(g.tee) + ' · ' + g.division +
      ' · ' + scCourseLabelOf(g.course) + ' 구장 (18홀) · ' + scGroupTitle(g);
    var rowH = 12.2, cnH = 4.6, headH = 6.6, parH = 4.6, sigH = 7.6;
    var tblH = cnH + headH + parH + rowH * 4 + sigH;
    var holeW = (190 - 27 - 10.5 - 10.5 - 12.5) / 18;
    var h = '<div class="half">';
    h += scBandHTML({ code: code, pin: pin, tour: ctx.tour, meta: meta, bandH: 26.5, sealMm: 14.2,
      titleSize: 3.5, subSize: 2.4, cardW: 24, cardH: 24.4, qrPx: 13.2,
      eyebrowSize: 2.0, codeSize: 1.35, pinSize: 2.1, descSize: 1.2, noDesc: true });
    var roster = g.slots.map(function(p){
      return p ? '<span class="rc" style="font-size:2.9mm">' + aesc(p.member_name || '') + '</span>' : '';
    }).join('');
    h += '<div class="roster1" style="height:8mm">' + roster +
      '<span class="rlab" style="font-size:2.2mm"><b class="chip" style="font-size:2.7mm;padding:.5mm 2.2mm .6mm">' + (g.hole_label ? ('<b>' + aesc(g.hole_label) + '</b> 대기조') : ('제 ' + g.group_no + ' 조')) + '</b>' +
      '<span style="font-size:2.2mm">' + scCourseLabelOf(g.course) + ' 구장 · 18홀</span>' +
      '<span class="sbadge" style="font-size:2.3mm;padding:.4mm 2mm"><u style="font-size:1.9mm">★</u><em>' + CL + start + '</em> 출발</span></span></div>';
    h += '<div class="instr" style="height:6mm;margin-top:1.2mm"><span class="zbadge" style="width:5mm;height:5mm;font-size:2.6mm">★</span>' +
      '<span class="t" style="font-size:2.55mm">출발 홀은 <u>' + CL + start + '번 홀</u>입니다. 각 홀마다 타수 숫자를 <em>아래 칸에 크게</em> 기입하고, 위 칸(<em>正</em>)은 보조 체크용으로 활용해 주세요.</span></div>';
    /* 표 */
    var colgroup = '<colgroup><col style="width:27mm">' +
      (function(){ var s = ''; for (var i = 0; i < 18; i++) s += '<col style="width:' + holeW.toFixed(3) + 'mm">'; return s; })() +
      '<col style="width:10.5mm"><col style="width:10.5mm"><col style="width:12.5mm"></colgroup>';
    h += '<div style="margin-top:1.4mm;position:relative">' + '<img class="scwm" src="' + aesc(scUrl(SC_IMG_WM)) + '" alt="" ' +
      'style="left:50%;top:50%;width:99.8mm;transform:translate(-50%,-50%)">' +
      '<table class="sc" style="height:' + scMm(tblH) + '">' + colgroup;
    /* 머리 — 18홀 가로형(2조) 두 가지 안
       1안(SC_HALF_HEAD=1): 왼쪽 ‘A코스’(두 줄 병합) + 앞 9홀 숫자를 두 줄 높이로 크게 · 뒤 9홀은 ‘B코스’ 두 단
       2안(SC_HALF_HEAD=2·기본): 왼쪽 ‘선수’ + ‘A코스’‘B코스’ 대칭 두 단
       1~9홀·‘소계 · 합계’ 같은 중복 글씨는 두 안 모두 넣지 않습니다. */
    if (SC_HALF_HEAD === 1){
      h += '<tr class="bar" style="height:' + scMm(cnH) + '">' +
        '<th class="pl cnbig cc' + CLf + '" rowspan="2" style="font-size:4.0mm">' + CLf + '코스</th>';
      for (var i0 = 1; i0 <= 9; i0++) h += scHoleTh(i0, i0 === start, 5.2, 1.8, CLf, 2);
      h += '<th class="cn cc' + CLb + '" colspan="9" style="font-size:3.3mm">' + CLb + '코스</th>' +
        '<th class="sub" rowspan="2" style="font-size:2.8mm">' + CLf + ' 소계</th>' +
        '<th class="sub" rowspan="2" style="font-size:2.8mm">' + CLb + ' 소계</th>' +
        '<th class="sub" rowspan="2" style="font-size:2.8mm">합계</th></tr>';
      h += '<tr class="holes" style="height:' + scMm(headH) + '">';
      for (var i1 = 1; i1 <= 9; i1++) h += scHoleTh(i1, i1 + 9 === start, 4.3, 1.8, CLb);
      h += '</tr>';
    } else {
      h += '<tr class="bar" style="height:' + scMm(cnH) + '">' +
        '<th class="pl cc' + CLf + '" rowspan="2" style="font-size:3.5mm">선수</th>' +
        '<th class="cn cc' + CLf + '" colspan="9" style="font-size:3.3mm">' + CLf + '코스</th>' +
        '<th class="cn cc' + CLb + '" colspan="9" style="font-size:3.3mm">' + CLb + '코스</th>' +
        '<th class="sub" rowspan="2" style="font-size:2.8mm">' + CLf + ' 소계</th>' +
        '<th class="sub" rowspan="2" style="font-size:2.8mm">' + CLb + ' 소계</th>' +
        '<th class="sub" rowspan="2" style="font-size:2.8mm">합계</th></tr>';
      h += '<tr class="holes" style="height:' + scMm(headH) + '">';
      /* 두 번째 9홀도 1~9 로 표기 — 출발 홀은 실제 10~18 을 1~9 로 되돌려 강조 */
      for (var i2 = 1; i2 <= 9; i2++) h += scHoleTh(i2, i2 === start, 4.3, 1.8, CLf);
      for (var i2b = 1; i2b <= 9; i2b++) h += scHoleTh(i2b, i2b + 9 === start, 4.3, 1.8, CLb);
      h += '</tr>';
    }
    h += '<tr class="par" style="height:' + scMm(parH) + '"><th class="pl" style="font-size:2.1mm">PAR</th>';
    var parB = scParsOf(g.course);
    for (var i3 = 1; i3 <= 9; i3++) h += '<th class="' + (i3 === start ? 'hl' : '') + '" style="font-size:2.5mm">' + parB[i3 - 1] + '</th>';
    for (var i4 = 1; i4 <= 9; i4++) h += '<th class="' + (i4 + 9 === start ? 'hl' : '') + '" style="font-size:2.5mm">' + parB[i4 + 8] + '</th>';
    h += '<th class="sub" style="font-size:2.5mm">' + scParSum(g.course, 0, 9) + '</th><th class="sub" style="font-size:2.5mm">' + scParSum(g.course, 9, 18) + '</th><th class="sub" style="font-size:2.5mm">' + scParTotals(g.course).tot + '</th></tr>';
    for (var k = 0; k < 4; k++){
      var p = g.slots[k] || null;
      h += '<tr style="height:' + scMm(rowH) + '">' + (p
        ? '<td class="pl" style="padding:.6mm 1.4mm"><div class="row" style="justify-content:center"><span style="min-width:0;text-align:center">' +
          '<span class="nm" style="font-size:3.5mm">' + aesc(p.member_name || '') + '</span></span></div></td>'
        : '<td class="pl is-empty" style="padding:.6mm 1.4mm"><div class="row" style="justify-content:center"><span class="nm" style="font-size:3.5mm">빈 자리</span></div></td>');
      for (var i5 = 1; i5 <= 9; i5++) h += scHoleCell(i5 === start, 2.9);
      for (var i5b = 1; i5b <= 9; i5b++) h += scHoleCell(i5b + 9 === start, 2.9);
      h += '<td class="sub"></td><td class="sub"></td><td class="sub2"></td></tr>';
    }
    h += '<tr class="srow" style="height:' + scMm(sigH) + '"><th class="pl"><span style="font-size:1.95mm">심판 서명</span><b style="font-size:1.25mm">REFEREE</b></th>';
    for (var i6 = 1; i6 <= 9; i6++) h += scSigCell(i6 === start);
    for (var i6b = 1; i6b <= 9; i6b++) h += scSigCell(i6b + 9 === start);
    h += '<td class="sub"></td><td class="sub"></td><td class="sub"></td></tr></table></div>';
    h += '<div class="sig2" style="height:9.4mm;margin-top:1.2mm">' +
      g.slots.map(function(pp, i){
        return '<div class="sigbox"><div class="cap" style="font-size:1.85mm"><b>' + (pp ? aesc(pp.member_name || '') : '—') + '</b> 본인 서명</div><div class="ln" style="bottom:2.2mm"></div></div>';
      }).join('') + '</div>';
    h += '<div class="foot2" style="height:6.4mm;margin-top:.8mm;font-size:2.1mm">' +
      '<span><b>※</b> 경기 종료 후 타수 확인 및 서명하여 대회 본부에 제출해 주세요.</span>' +
      '<span class="r">사단법인 대한프로파크골프연맹 <span style="color:#B4945C;font-weight:700;margin-left:1mm">공식 대행</span>' +
        '<img src="' + aesc(scUrl(SC_IMG_WORD)) + '" style="height:2.1mm" alt="KRONOS">' +
        '<img src="' + aesc(scUrl(SC_IMG_WING)) + '" style="height:5.0mm" alt="KRONOS 엠블럼">' +
      '</span></div>';
    h += '</div>';
    return h;
  }

  function scDocHTML(layout, groups, ctx){
    var pages = 0, body = '';
    if (layout === 'b'){
      for (var i = 0; i < groups.length; i += 2){
        body += '<div class="sheet" style="padding:10mm">';
        body += scHalfB(groups[i], ctx);
        if (groups[i + 1]){
          body += '<div class="cut"><span class="lb">✂ 절취선 CUT LINE</span><span class="dash"></span><span class="lb">✂</span></div>';
          body += scHalfB(groups[i + 1], ctx);
        }
        body += '</div>';
        pages++;
      }
    } else {
      groups.forEach(function(g){ body += scSheetA(g, ctx); pages++; });
    }
    return '<!doctype html><html lang="ko"><head><meta charset="utf-8">' + FONT_LINK + '<title>' +
      aesc('KRONOS 스코어카드 ' + ctx.tour + ' ' + ctx.dayLabel) + '</title><style>' + scCss() + '</style></head><body>' + body + '</body></html>';
  }

  /* ---------------- 순위표 (A4 벽보) ---------------- */
  function scRankCss(){
    return '@page{size:A4 portrait;margin:0}' +
      'html,body{margin:0;padding:0;background:#fff;color:#16243E;font-family:"Noto Sans KR","Noto Sans CJK KR","Malgun Gothic",sans-serif;' +
      '-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
      '*{box-sizing:border-box;margin:0;padding:0}img{display:block}' +
      '.sheet{width:210mm;height:297mm;padding:10mm 12mm 8mm;display:flex;flex-direction:column;overflow:hidden;page-break-after:always}' +
      '.sheet:last-child{page-break-after:auto}' +
      '.hd{background:#16243E;color:#fff;display:flex;align-items:center;padding:2.4mm 4mm;border-radius:1.8mm}' +
      '.hd .t{flex:1;min-width:0}' +
      '.hd h1{font-size:6.4mm;line-height:1.15;letter-spacing:.1mm}' +
      '.hd .sub{font-size:2.6mm;color:#D9C49A;letter-spacing:.28mm;margin-top:.8mm}' +
      '.hd .badge{background:#B4945C;color:#fff;font-weight:700;font-size:3mm;padding:1.4mm 3mm;border-radius:1.2mm;white-space:nowrap}' +
      '.meta{display:flex;gap:2mm;flex-wrap:wrap;margin:3mm 0 0;font-size:2.5mm;color:#5B6779}' +
      '.meta span{border:.25mm solid #D4CBAF;border-radius:999px;padding:.6mm 2.4mm}' +
      'h2.sec{display:flex;align-items:center;gap:2.4mm;margin:6mm 0 2mm;font-size:4mm;color:#16243E}' +
      'h2.sec i{font-style:normal;background:#16243E;color:#D9C49A;font-size:2.6mm;letter-spacing:.3mm;padding:.8mm 2.2mm;border-radius:.8mm}' +
      'h2.sec span{font-size:2.5mm;color:#8B8577;font-weight:400}' +
      'table.rk{width:100%;border-collapse:collapse;table-layout:fixed;font-size:3mm}' +
      'table.rk th{background:#F1ECE0;color:#5D4413;font-size:2.4mm;letter-spacing:.08mm;padding:1.6mm 1.4mm;border-bottom:.4mm solid #B4945C;text-align:center}' +
      'table.rk td{padding:1.5mm 1.4mm;border-bottom:.22mm solid #DDE3EC;text-align:center;font-variant-numeric:tabular-nums}' +
      'table.rk td.nm{text-align:left;font-weight:700;font-size:3.4mm;letter-spacing:.1mm}' +
      'table.rk td.cl{text-align:left;color:#5B6779;font-size:2.6mm}' +
      'table.rk td.bc{font-size:1.9mm;color:#7A7361;letter-spacing:-.02mm;word-break:break-all;line-height:1.25}' +
      'table.rk td.rk1{font-weight:700;font-size:4mm;color:#16243E}' +
      'table.rk tr.top td{background:#FBF3DF}' +
      'table.rk tr.out td{background:#F7F5EF;color:#8B8577}' +
      'table.rk tr.out td.nm{color:#8B8577;font-weight:400}' +
      'table.rk tr.top td.rk1{color:#8A6C22}' +
      'table.rk .tag.dnf{background:#F1ECE0;color:#7A7361;border:.2mm solid #D4CBAF}' +
      'table.rk .tag{display:inline-block;font-size:2.1mm;font-weight:700;padding:.5mm 1.8mm;border-radius:999px;white-space:nowrap}' +
      'table.rk .tag.win{background:#16243E;color:#D9C49A}' +
      'table.rk .tag.up{background:#EDF5EF;color:#1E5A3A;border:.2mm solid #CCE4D5}' +
      'table.rk .tag.none{color:#A9A296}' +
      '.foot{margin-top:auto;border-top:.3mm solid #16243E;padding-top:2.2mm;display:flex;align-items:center;font-size:2.3mm;color:#5B6779}' +
      '.foot .brand{margin-left:auto;display:flex;align-items:center}' +
      '.foot .brand b{color:#B4945C;margin-left:1.2mm}';
  }

  function scRankDocHTML(rows, ctx){
    var ranked = scRanking(rows);
    var today = ymdNow();
    var divs = GRP_DIVS.filter(function(d){ return (rows || []).some(function(r){ return r.division === d; }); });
    var pagesData = [];
    divs.forEach(function(div){
      var list = ranked.filter(function(r){ return r.division === div; });
      var perPage = 28;
      var n = Math.max(1, Math.ceil(list.length / perPage));
      for (var i = 0; i < n; i++) pagesData.push({ div: div, list: list.slice(i * perPage, (i + 1) * perPage), part: i + 1, parts: n });
    });
    if (!pagesData.length) pagesData.push({ div: '', list: [], part: 1, parts: 1 });
    var pages = pagesData.length;
    var html = '';
    pagesData.forEach(function(pg, idx){
      var list = pg.list;
      var done = list.filter(function(r){ return r.state === 2; }).length;
      var out = list.length - done;
      html += '<div class="sheet">' +
        '<div class="hd"><div class="t"><h1>' + aesc(ctx.tour) + '</h1>' +
        '<div class="sub">OFFICIAL RESULT · ' + aesc(ctx.dayLabel) + ' · KRONOS × KPPGF</div></div>' +
        '<div class="badge">공식 순위표' + (pages > 1 ? ' ' + (idx + 1) + '/' + pages : '') + '</div></div>' +
        '<div class="meta"><span>' + aesc(ctx.dayLabel) + '</span><span>총타 오름차순</span><span>동타는 후반 9홀 합산 → 18→1홀 역순</span>' +
        '<span>완주 ' + done + (out ? ' · 미완주/불참 ' + out : '') + '</span>' +
        '<span>집계 ' + today.slice(0, 4) + '-' + today.slice(4, 6) + '-' + today.slice(6) + '</span></div>';
      if (!list.length){
        html += '<p style="margin-top:24mm;text-align:center;font-size:3.6mm;color:#8B8577">아직 입력된 타수가 없습니다 — QR 입력 또는 [점수 CSV 불러오기] 후 다시 인쇄해 주세요.</p>';
      } else {
        html += '<h2 class="sec"><i>' + aesc(pg.div) + '</i><span>' + list.length + '명 · 총타 → 백카운트 순' +
          (pg.parts > 1 ? ' · ' + pg.part + '/' + pg.parts + '장' : '') + '</span></h2>';
        html += '<table class="rk"><colgroup><col style="width:12mm"><col style="width:34mm"><col style="width:37mm">' +
          '<col style="width:13mm"><col style="width:13mm"><col><col style="width:24mm"></colgroup>' +
          '<thead><tr><th>순위</th><th>성명</th><th>소속</th><th>총타</th><th>±파</th><th>백카운트 (후반 9홀 합산 → 18→1홀)</th><th>합격 · 수상</th></tr></thead><tbody>';
        list.forEach(function(r){
          var cls = r.state === 2 && r.rank <= 3 ? ' class="top"' : (r.state === 2 ? '' : ' class="out"');
          var tag = r.state === 1 ? '<span class="tag dnf">기권 · 미완주</span>'
            : (r.state === 0 ? '<span class="tag dnf">불참 · 순위 외</span>'
            : (r.note.indexOf('수상') === 0 ? '<span class="tag win">' + aesc(r.note) + '</span>'
            : (r.qualified ? '<span class="tag up">결선 진출</span>' : '<span class="tag none">' + aesc(r.note || '') + '</span>')));
          html += '<tr' + cls + '><td class="rk1">' + (r.state === 2 ? r.rank : '—') + '</td><td class="nm">' + aesc(r.member_name || '') + '</td>' +
            '<td class="cl">' + aesc(r.member_club || '') + '</td><td>' + (r.score === null ? '—' : r.score) + '</td>' +
            '<td style="font-weight:800;color:#8A6C22">' + (r.score === null ? '—' : scParDiffText(Number(r.score) - scParTotals(r.course).tot)) + '</td>' +
            '<td class="bc">' + (r.state === 0 ? '—' : scBcText(r.bc)) + '</td><td>' + tag + '</td></tr>';
        });
        html += '</tbody></table>';
      }
      html += '<div class="foot"><span>※ 순위는 총타 오름차순, 동타는 후반 코스(10~18홀) 합산이 적은 선수가 위이며, 그래도 같으면 18번홀부터 1번홀 역순으로 비교(백카운트)합니다. 불참·기권·미완주는 순위에서 제외하고 맨 아래에 표기합니다.</span>' +
        '<span class="brand">사단법인 대한프로파크골프연맹<b>공식 대행 KRONOS</b>' +
        '<img src="' + aesc(scUrl(SC_IMG_WING)) + '" style="height:5.4mm;margin-left:2mm" alt=""></span></div></div>';
    });
    var doneN = ranked.filter(function(r){ return r.state === 2; }).length;
    return { html: '<!doctype html><html lang="ko"><head><meta charset="utf-8">' + FONT_LINK + '<title>' +
      aesc('KRONOS 공식 순위표 ' + ctx.tour) + '</title><style>' + scRankCss() + '</style></head><body>' + html + '</body></html>',
      pages: pages, count: doneN };
  }

  /* ---------------- 인쇄 미리보기 (전용 뷰 + window.print) ---------------- */
  function scShowDoc(html, pages, title, sub, layout){
    sc.pages = pages;
    sc.title = title;
    sc.sub = sub;
    sc.layout = layout || 'a';
    var v = $('#scView'), frame = $('#scFrame');
    if (!v || !frame) return;
    v.hidden = false;
    v.classList.add('on');
    $('#scViewTitle').textContent = title;
    $('#scViewSub').textContent = sub;
    $('#scViewPages').textContent = pages + '장 (A4 세로)';
    var seg = $('#scViewSeg');
    if (seg) seg.hidden = !(layout === 'a' || layout === 'b');
    ['a', 'b'].forEach(function(k){
      var b = $('#scView' + k.toUpperCase());
      if (b) b.classList.toggle('on', sc.layout === k);
    });
    frame.srcdoc = html;
    document.body.classList.add('sc-lock');
    setTimeout(scFit, 60);
    setTimeout(scFit, 400);
  }
  function scFit(){
    var frame = $('#scFrame'), stage = $('#scStage'), wrap = $('#scViewBody');
    if (!frame || !stage || !wrap) return;
    var avail = wrap.clientWidth - 28;
    var scale = Math.min(1, Math.max(0.2, avail / 794));
    var h = 1123 * Math.max(1, sc.pages);
    frame.style.width = '794px';
    frame.style.height = h + 'px';
    frame.style.transform = 'scale(' + scale + ')';
    stage.style.height = (h * scale) + 'px';
    stage.style.width = (794 * scale) + 'px';
  }
  function scPrintFrame(){
    var frame = $('#scFrame');
    if (!frame) return;
    try { frame.contentWindow.focus(); frame.contentWindow.print(); }
    catch (e){ toast('인쇄 창을 열지 못했습니다', '미리보기에서 Ctrl/⌘ + P 로 인쇄해 주세요'); }
  }
  function scCloseView(){
    var v = $('#scView');
    if (v){ v.classList.remove('on'); v.hidden = true; }
    document.body.classList.remove('sc-lock');
  }

  /* ---------------- 현재 범위(대회·단계·일차·부문) ---------------- */
  function scCtx(){
    var rows = grpScopedRows();
    var stage = grp.stage === 'final' ? 'final' : 'prelim';
    var round = stage === 'final' ? (Number(grp.round) || 1) : 0;
    var dayLabel = stage === 'final' ? ('결선 ' + round + '일차') : String(grp.day || '예선');
    return {
      tour: grp.tour || 'KRONOS 전국 파크골프 선수권대회',
      stage: stage, round: round, day: grp.day, dayLabel: dayLabel,
      division: grp.division, rows: rows, groups: grpGroupsOf(rows)
    };
  }
  function scSubLabel(ctx){
    return [ctx.tour, ctx.dayLabel, (grp.division === 'all' ? '전체 부문' : grp.division), ctx.groups.length + '조']
      .filter(function(x){ return x; }).join(' · ');
  }

  /* ---------------- 선택 모달 ---------------- */
  function scPickOpen(){
    var ctx = scCtx();
    if (!ctx.groups.length){ toast('인쇄할 조편성이 없습니다', '먼저 조편성을 실행해 주세요'); return; }
    sc.ctx = ctx;
    var m = $('#scPick');
    if (!m) return;
    $('#scPickSub').textContent = scSubLabel(ctx) + ' — 조당 A4 1장으로 자동 배치됩니다.';
    $('#scPickA').textContent = ctx.groups.length + '장';
    $('#scPickB').textContent = Math.ceil(ctx.groups.length / 2) + '장';
    sc.pick = sc.pick || 'a';
    scPickPaint();
    m.hidden = false; m.classList.add('on');
    document.body.classList.add('sc-lock');
  }
  function scPickPaint(){
    ['a', 'b'].forEach(function(k){
      var c = $('#scPickCard' + k.toUpperCase());
      if (c) c.classList.toggle('on', sc.pick === k);
    });
  }
  function scPickClose(){
    var m = $('#scPick');
    if (m){ m.classList.remove('on'); m.hidden = true; }
    if (!($('#scView') && $('#scView').classList.contains('on'))) document.body.classList.remove('sc-lock');
  }
  function scPreview(layout){
    var ctx = sc.ctx || scCtx();
    if (!ctx.groups.length){ toast('인쇄할 조편성이 없습니다', '먼저 조편성을 실행해 주세요'); return; }
    if (layout !== 'a' && layout !== 'b') layout = sc.pick || 'a';
    sc.pick = layout;
    var html = scDocHTML(layout, ctx.groups, ctx);
    var pages = layout === 'b' ? Math.ceil(ctx.groups.length / 2) : ctx.groups.length;
    scPickClose();
    scShowDoc(html, pages, (layout === 'b' ? '🖨️ 시안 B · A4 1장 2조' : '🖨️ 시안 A · A4 1장 1조'),
      scSubLabel(ctx), layout);
  }

  /* ======================================================================
     ⛳ 구장별 PAR 설정 모달 (마스터 · 직원)
        · A·B 구장(A 1~9 · B 10~18) / C·D 구장(C 1~9 · D 10~18)의 홀마다 3·4·5 선택
        · 전반·후반·총 PAR 실시간 계산 · 저장은 kronos_site_content 공용 키
        · 저장 즉시 스코어카드 인쇄 · QR 입력 · 심판 입력 · 순위표(±파)에 반영
     ====================================================================== */
  var parEdit = { course: 'AB', pars: null };

  function parOpen(){
    if (!adminHash){ toast('관리자 로그인이 필요합니다', '대표자 마스터 또는 직원으로 들어와 주세요'); return; }
    var m = $('#parModal');
    if (!m) return;
    parEdit.pars = JSON.parse(JSON.stringify(scParsNow()));
    parEdit.course = 'AB';
    parRender();
    m.hidden = false;
    m.classList.add('on');
    document.body.classList.add('sc-lock');
  }
  function parClose(){
    var m = $('#parModal');
    if (m){ m.classList.remove('on'); m.hidden = true; }
    if (!($('#scView') && $('#scView').classList.contains('on'))) document.body.classList.remove('sc-lock');
  }
  function parRender(){
    if (!parEdit.pars) parEdit.pars = JSON.parse(JSON.stringify(scParsNow()));
    $$('#parModal [data-par-tab]').forEach(function(b){
      b.classList.toggle('on', b.getAttribute('data-par-tab') === parEdit.course);
    });
    var arr = parEdit.pars[parEdit.course];
    var grid = $('#parGrid');
    if (!grid || !arr) return;
    var html = '';
    [[0, 9, parEdit.course === 'CD' ? 'C코스' : 'A코스'], [9, 18, parEdit.course === 'CD' ? 'D코스' : 'B코스']].forEach(function(seg){
      var sum = 0, holes = '';
      for (var i = seg[0]; i < seg[1]; i++){
        sum += arr[i];
        holes += '<div class="par-hole" data-par-hole="' + (i + 1) + '">' +
          '<span class="par-hole__n">' + (i + 1) + '번</span><span class="par-hole__btns">' +
          [3, 4, 5].map(function(v){
            var on = arr[i] === v;
            return '<button type="button" data-par-course="' + parEdit.course + '" data-par-hole="' + (i + 1) +
              '" data-par-val="' + v + '" class="' + (on ? 'on' : '') + '" aria-pressed="' + (on ? 'true' : 'false') +
              '" aria-label="' + (i + 1) + '번 홀 파' + v + '">' + v + '</button>';
          }).join('') + '</span></div>';
      }
      html += '<div class="par-nine"><div class="par-nine__hd"><b>' + seg[2] + ' · ' + (seg[0] + 1) + '~' + seg[1] + '홀</b>' +
        '<span>합계 ' + sum + '타</span></div><div class="par-holes">' + holes + '</div></div>';
    });
    grid.innerHTML = html;
    var front = 0, back = 0, k;
    for (k = 0; k < 18; k++){ if (k < 9) front += arr[k]; else back += arr[k]; }
    var sumEl = $('#parSum');
    if (sumEl){
      sumEl.innerHTML = (parEdit.course === 'CD' ? 'C·D 구장' : 'A·B 구장') + ' — 전반 <b>' + front + '</b> + 후반 <b>' + back +
        '</b> = 총 <b>' + (front + back) + '</b>타' +
        ((front + back) === SC_PAR_DEF_TOTAL ? ' <span style="color:#1E5A3A">(기본 66타)</span>' : ' <span style="color:#8C2F33">(기본 66타와 다름)</span>');
    }
  }
  function parSetHole(course, hole, val){
    var arr = parEdit.pars && parEdit.pars[course === 'CD' ? 'CD' : 'AB'];
    var h = Number(hole), v = Number(val);
    if (!arr || h < 1 || h > 18 || [3, 4, 5].indexOf(v) < 0) return;
    arr[h - 1] = v;
    parRender();
  }
  function parResetCurrent(){
    var c = parEdit.course;
    if (!parEdit.pars) return;
    parEdit.pars[c] = SC_PAR_DEF.slice();
    parRender();
    var msg = $('#parMsg');
    if (msg) msg.textContent = (c === 'CD' ? 'C·D' : 'A·B') + ' 구장을 기본값 66타로 되돌렸습니다 — [저장]을 눌러야 반영됩니다.';
  }
  function parSave(){
    if (!parEdit.pars) return;
    if (!adminHash){ toast('관리자 로그인이 필요합니다', '대표자 마스터 또는 직원으로 들어와 주세요'); return; }
    var payload = JSON.stringify({ AB: parEdit.pars.AB, CD: parEdit.pars.CD });
    var btn = $('#parSave'), msg = $('#parMsg');
    if (btn){ btn.disabled = true; btn.textContent = '저장 중…'; }
    if (msg){ msg.className = 'refm__note'; msg.textContent = ''; }
    var done = function(){ if (btn){ btn.disabled = false; btn.textContent = '저장'; } };
    saveSiteSetting([{ key: SC_PAR_KEY, value: payload }]).then(function(res){
      done();
      storeSettingLocal(SC_PAR_KEY, payload);
      scParCache = { raw: null, map: null };
      var ab = JSON.parse(payload).AB, cd = JSON.parse(payload).CD;
      var sum = function(a){ var t = 0; for (var i = 0; i < 18; i++) t += a[i]; return t; };
      if (res && res.ok){
        toast('구장별 PAR을 저장했습니다', 'A·B ' + sum(ab) + '타 · C·D ' + sum(cd) + '타 — 스코어카드·QR·심판 입력·순위표에 바로 반영');
        parClose();
        if (adminData.tab === 'grouping') renderGrouping();
        return;
      }
      var why = res && res.missing
        ? 'DB에 설정 저장 함수가 없습니다 — supabase/add_tournament_grouping.sql 을 다시 실행해 주세요. 지금은 이 브라우저에만 저장했습니다.'
        : (res && res.error === 'DENIED' ? '관리자 비밀번호가 거부되어 이 브라우저에만 저장했습니다. 관리자 모드를 다시 열어 주세요.'
        : (res && res.offline ? '서버에 연결할 수 없어 이 브라우저에만 저장했습니다.' : '서버에 저장하지 못해 이 브라우저에만 저장했습니다.'));
      if (msg){ msg.className = 'refm__note'; msg.textContent = why; }
      toast('이 브라우저에 저장했습니다', why);
      if (adminData.tab === 'grouping') renderGrouping();
    });
  }
  function wirePar(){
    var m = $('#parModal');
    if (!m) return;
    m.addEventListener('click', function(e){
      if (e.target === m){ parClose(); return; }
      var t = e.target;
      if (!t || !t.closest) return;
      var tab = t.closest('[data-par-tab]');
      if (tab){
        parEdit.course = tab.getAttribute('data-par-tab') === 'CD' ? 'CD' : 'AB';
        parRender();
        return;
      }
      var b = t.closest('[data-par-hole][data-par-val]');
      if (b){ parSetHole(b.getAttribute('data-par-course'), b.getAttribute('data-par-hole'), b.getAttribute('data-par-val')); return; }
    });
    var x = $('#parX'); if (x) x.addEventListener('click', parClose);
    var c = $('#parClose'); if (c) c.addEventListener('click', parClose);
    var r = $('#parReset'); if (r) r.addEventListener('click', parResetCurrent);
    var s = $('#parSave'); if (s) s.addEventListener('click', parSave);
    document.addEventListener('keydown', function(e){
      if (e.key !== 'Escape') return;
      var mm = $('#parModal');
      if (mm && !mm.hidden) parClose();
    });
  }
  window.KronosSCPars = {
    get: function(course){ return scParsOf(course).slice(); },
    totals: function(course){ return scParTotals(course); },
    line: function(course){ return scParLine(course); },
    hole: function(course, hole){ return scParAt(course, hole); },
    open: parOpen
  };

  /* ======================================================================
     ⚖️ 홀 전담 심판 링크 · PIN (관리자) / 심판 전용 화면
        · 7번 홀 심판은 하루 종일 7번 홀 화면만 켜 두고, 지나가는 모든 조의
          **7번 홀 타수만** 저장합니다. 18홀 심판이 모두 입력하면 전원 점수와
          실시간 순위표가 저절로 완성됩니다.
        · 조별 QR 입력과 같은 표·같은 열(hole_scores jsonb)을 쓰고,
          저장은 그 홀 키 하나만 병합(jsonb_set)하므로 서로 덮어쓰지 않습니다.
        · URL:  https://kronosparkgolf.com/?referee=1&comp=<대회키>&day=<일차>&course=<AB|CD>&hole=<1..18>
        · PIN:  대회키·일차·구장·홀 → 4자리 (SQL public.kronos_referee_pin 과 같은 식)
     ====================================================================== */
  var REF_BASE_URL = 'https://kronosparkgolf.com/?referee=1';
  var REF_ALPHA = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  var refm = { tour: '', day: '', key: '', course: 'AB', hole: 'all' };

  /* 대회 이름 → 8자리 대회키 (6자리 본문 + 2자리 검증) — SQL public.kronos_referee_comp_key 와 같은 식 */
  function refCompKey(name){
    var t = String(name == null ? '' : name).toUpperCase().replace(/^\s+|\s+$/g, '');
    if (!t) return '';
    var sum = 11, i, out = '', n;
    for (i = 0; i < t.length; i++) sum = (sum * 131 + t.charCodeAt(i) * (i + 4)) % 1000000007;
    n = sum;
    for (i = 0; i < 6; i++){ out = REF_ALPHA.charAt(n % 36) + out; n = Math.floor(n / 36); }
    n = (sum * 37 + 1237) % 1296;
    for (i = 0; i < 2; i++){ out += REF_ALPHA.charAt(n % 36); n = Math.floor(n / 36); }
    return out;
  }
  /* 4자리 심판 PIN — 2026-12-02 보안 패치로 **서버가 난수 발급한 PIN**만 씁니다.
     (예전에는 대회명에서 계산됐기 때문에 대회 이름만 알면 PIN 을 만들 수 있었습니다.)
     [심판 링크/PIN] 화면을 열 때 kronos_referee_pins_issue 로 18홀 PIN 을 받아 둡니다. */
  var REF_PINS = {};
  function refPinKey(comp, day, course, hole){
    return String(comp == null ? '' : comp).toUpperCase().replace(/^\s+|\s+$/g, '') + '|' +
           String(day == null ? '' : day).replace(/^\s+|\s+$/g, '') + '|' +
           String(course == null ? 'AB' : course).toUpperCase().replace(/^\s+|\s+$/g, '') + '|' +
           Math.max(1, Math.min(18, Number(hole) || 1));
  }
  function refPinOf(comp, day, course, hole){
    return REF_PINS[refPinKey(comp, day, course, hole)] || '';
  }
  function refPinSync(comp, day){
    if (!adminHash || !comp || !day) return Promise.resolve();
    return Promise.all(['AB', 'CD'].map(function(course){
      return rpc('kronos_referee_pins_issue', {
        p_password: adminHash, p_comp: comp, p_day: day, p_course: course
      }).then(function(r){
        var d = r.data || {};
        if (r.ok && d.ok && d.pins){
          Object.keys(d.pins).forEach(function(h){
            REF_PINS[refPinKey(comp, day, course, h)] = String(d.pins[h] || '');
          });
        }
      }).catch(function(){});
    }));
  }
  function refUrlOf(comp, day, course, hole){
    return REF_BASE_URL + '&comp=' + encodeURIComponent(String(comp || '')) +
      '&day=' + encodeURIComponent(String(day || '')) +
      '&course=' + (course === 'CD' ? 'CD' : 'AB') + '&hole=' + (Math.max(1, Math.min(18, Number(hole) || 1)));
  }
  function refDayLabelNow(){
    if (grp.stage === 'final') return '결선 ' + (Number(grp.round) || 1) + '일차';
    return String(grp.day || '');
  }
  function refCopy(text){
    try {
      if (navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(text).catch(function(){});
        return true;
      }
    } catch (e){}
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed'; ta.style.left = '-9999px';
      document.body.appendChild(ta); ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      return true;
    } catch (e2){ return false; }
  }
  function refmHoleList(){
    var out = [];
    for (var h = 1; h <= 18; h++){
      out.push({ hole: h, pin: refPinOf(refm.key, refm.day, refm.course, h),
                 url: refUrlOf(refm.key, refm.day, refm.course, h) });
    }
    return out;
  }
  function refSheetOpen(){
    if (!grp.tour){
      toast('대회를 먼저 골라 주세요', '조편성 관리에서 대회·일차를 선택하면 홀 심판 링크가 만들어집니다');
      return;
    }
    var day = refDayLabelNow();
    if (!day){
      toast('일차를 먼저 골라 주세요', '예선 일차를 고르면 그 일차의 홀 심판 링크가 나옵니다');
      return;
    }
    refm.tour = grp.tour;
    refm.day = day;
    refm.key = refCompKey(grp.tour);
    var selHole = $('#refmHole');
    if (selHole){
      var opts = '<option value="all">1~18홀 전체 · 링크표</option>';
      for (var h = 1; h <= 18; h++) opts += '<option value="' + h + '">' + h + '번 홀</option>';
      selHole.innerHTML = opts;
      selHole.value = refm.hole || 'all';
    }
    var selCourse = $('#refmCourse');
    if (selCourse) selCourse.value = refm.course === 'CD' ? 'CD' : 'AB';
    var sub = $('#refmSub');
    if (sub) sub.textContent = refm.tour + ' · ' + refm.day + ' · 대회키 ' + refm.key;
    refmRender();
    var m = $('#refModal');
    if (m){ m.hidden = false; m.classList.add('on'); }
    document.body.classList.add('sc-lock');
    /* 서버에서 이 일차·구장 18홀 PIN 을 받아 다시 그립니다(계산식 없음). */
    refPinSync(refm.key, refm.day).then(function(){ refmRender(); });
  }
  function refSheetClose(){
    var m = $('#refModal');
    if (m){ m.classList.remove('on'); m.hidden = true; }
    if (!($('#scView') && $('#scView').classList.contains('on'))) document.body.classList.remove('sc-lock');
  }
  function refmRender(){
    var body = $('#refmBody');
    if (!body) return;
    var courseLabel = refm.course === 'CD' ? 'C·D' : 'A·B';
    if (refm.hole !== 'all'){
      var one = refmHoleList().filter(function(x){ return String(x.hole) === String(refm.hole); })[0];
      if (!one){ body.innerHTML = ''; return; }
      body.innerHTML = '<div class="refm-card">' +
        '<div class="refm-card__qr">' + scQr(one.url, 104) + '</div>' +
        '<div class="refm-card__bd">' +
          '<div class="refm-card__hole">' + courseLabel + ' 구장 · ' + one.hole + '번 홀 심판 전용</div>' +
          '<div class="refm-card__pin">PIN <b>' + (one.pin || '····') + '</b></div>' +
          '<p class="refm-card__url">' + aesc(one.url) + '</p>' +
          '<div class="refm-card__keys">' + aesc(refm.day) + ' · 대회키 ' + aesc(refm.key) + '</div>' +
        '</div></div>' +
        '<p class="refm__note" style="margin-top:10px">이 심판 한 명에게만 이 링크와 PIN을 알려 주세요. 반 전체 링크표가 필요하면 홀을 <b>1~18홀 전체</b>로 바꾸고 [심판용 홀별 링크표 A4 인쇄]를 누르면 됩니다.</p>';
      return;
    }
    var list = refmHoleList();
    body.innerHTML = '<table class="refm-list"><thead><tr><th>홀</th><th>QR</th><th>심판 링크</th><th>PIN</th></tr></thead><tbody>' +
      list.map(function(x){
        return '<tr><td class="h">' + x.hole + '번</td>' +
          '<td class="q">' + scQr(x.url, 40) + '</td>' +
          '<td class="u">' + aesc(x.url) + '</td>' +
          '<td class="p">' + (x.pin || '····') + '</td></tr>';
      }).join('') + '</tbody></table>' +
      '<p class="refm__note" style="margin-top:10px">' + aesc(courseLabel) + ' 구장 · ' + aesc(refm.day) + ' · 18홀 중 <b>1~9번 홀은 ' + (refm.course === 'CD' ? 'C' : 'A') + '코스</b>, <b>10~18번 홀은 ' + (refm.course === 'CD' ? 'D' : 'B') + '코스</b>입니다. 각 홀 심판에게 자기 홀 한 줄(PIN 포함)을 오려서 드리면 됩니다.</p>';
  }
  function refmCopyText(){
    var label = refm.course === 'CD' ? 'C·D' : 'A·B';
    var head = '[크로노스 × KPPGF] 홀 전담 심판 안내\n' +
      '대회: ' + refm.tour + '\n일차: ' + refm.day + '\n구장: ' + label + ' 구장\n\n';
    var txt;
    if (refm.hole !== 'all'){
      var one = refmHoleList().filter(function(x){ return String(x.hole) === String(refm.hole); })[0];
      if (!one) return '';
      txt = head + label + ' 구장 ' + one.hole + '번 홀 심판\n· 링크: ' + one.url + '\n· PIN: ' + one.pin;
    } else {
      txt = head + refmHoleList().map(function(x){ return x.hole + '번 홀 · PIN ' + x.pin + ' · ' + x.url; }).join('\n');
    }
    return txt;
  }
  function refmPrintSheet(){
    var label = refm.course === 'CD' ? 'C·D' : 'A·B';
    var list = refmHoleList();
    var rows = list.map(function(x){
      var letter = (x.hole <= 9 ? (refm.course === 'CD' ? 'C' : 'A') : (refm.course === 'CD' ? 'D' : 'B'));
      return '<tr>' +
        '<td class="h"><b>' + letter + x.hole + '</b><span>' + x.hole + '번 홀</span></td>' +
        '<td class="q">' + scQr(x.url, 13.4 * SC_PX) + '</td>' +
        '<td class="u">' + aesc(x.url) + '</td>' +
        '<td class="p">' + x.pin + '</td></tr>';
    }).join('');
    var html = '<!doctype html><html lang="ko"><head><meta charset="utf-8" />' + FONT_LINK + '<title>홀 전담 심판 링크표</title>' +
      '<style>@page{size:A4 portrait;margin:0}' +
      'html,body{margin:0;padding:0;background:#fff;color:#16243E;font-family:"Pretendard Variable","Pretendard",-apple-system,BlinkMacSystemFont,"Malgun Gothic","Apple SD Gothic Neo",sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
      '*{box-sizing:border-box;margin:0;padding:0}img{display:block}' +
      '.sheet{width:210mm;min-height:297mm;padding:10mm 10mm 8mm;display:flex;flex-direction:column}' +
      '.hd{display:flex;align-items:center;gap:3mm;border-bottom:.5mm solid #16243E;padding-bottom:3mm;margin-bottom:4mm}' +
      '.hd img{width:13mm;height:13mm;border-radius:50%}' +
      '.hd .t{flex:1;min-width:0}' +
      '.kicker{font-size:2.4mm;letter-spacing:.4mm;color:#8A6C22;font-weight:700}' +
      'h1{margin:.8mm 0 0;font-size:5.6mm;line-height:1.2;letter-spacing:-.1mm}' +
      '.sub{margin-top:1.2mm;font-size:2.9mm;color:#5B6779;line-height:1.45}' +
      '.key{flex:0 0 auto;text-align:right;font-size:2.5mm;color:#5B6779;line-height:1.55;white-space:nowrap;padding-left:4mm}' +
      '.key b{display:block;font-size:3.2mm;color:#16243E;letter-spacing:.25mm}' +
      'table{width:100%;border-collapse:collapse;table-layout:fixed}' +
      'th{background:#16243E;color:#fff;font-size:2.5mm;font-weight:700;letter-spacing:.2mm;padding:1.6mm 2mm;text-align:left;border:.3mm solid #16243E}' +
      'td{border:.28mm solid #B9C2CE;padding:1mm 2mm;vertical-align:middle}' +
      'td.h{width:20mm;white-space:nowrap}td.h b{font-size:4.4mm;letter-spacing:-.1mm}td.h span{display:block;font-size:2.3mm;color:#5B6779}' +
      'td.q{width:15mm;padding:.6mm}td.q svg{display:block;margin:0 auto}' +
      'td.u{font-size:2.2mm;color:#3B4A5A;word-break:break-all;line-height:1.35}' +
      'td.p{width:19mm;font-size:4.6mm;font-weight:800;letter-spacing:.5mm;text-align:center;color:#8A6C22}' +
      'tr:nth-child(even) td{background:#FBF7EE}' +
      '.how{margin-top:4mm;border:.35mm dashed #B4945C;padding:2.6mm 3mm;font-size:2.7mm;line-height:1.6;color:#3B4A5A}' +
      '.how b{color:#16243E}.how em{font-style:normal;color:#8A6C22;font-weight:700}' +
      '.foot{margin-top:auto;display:flex;align-items:center;border-top:.3mm solid #16243E;padding-top:2mm;font-size:2.4mm;color:#5B6779}' +
      '.foot .r{margin-left:auto;color:#16243E;font-weight:700}' +
      '</style></head><body><div class="sheet">' +
      '<div class="hd"><img src="' + aesc(scUrl(SC_IMG_SEAL)) + '" alt="">' +
        '<div class="t"><div class="kicker">KPPGF × KRONOS · 홀 심판 SHEET</div>' +
        '<h1>홀 전담 심판 링크표 — ' + aesc(label) + ' 구장</h1>' +
        '<div class="sub">' + aesc(refm.tour) + ' · ' + aesc(refm.day) + ' · 1번~18번 홀</div></div>' +
        '<div class="key">대회키<b>' + aesc(refm.key) + '</b>일차 ' + aesc(refm.day) + '</div></div>' +
      '<table><thead><tr><th>홀</th><th>QR</th><th>심판 전용 링크 (휴대폰으로 열기)</th><th>PIN</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<div class="how"><b>사용 방법</b> — 각 홀 심판은 자기 홀 줄을 받아 <em>링크를 열고 PIN 4자리를 입력</em>합니다. 그러면 그 일차·그 구장의 <em>모든 타임 · 모든 조</em>가 순서대로 뜨고, 조를 눌러 <em>그 홀 타수 4명만</em> 입력하고 [저장 &amp; 다음 조]를 누르면 됩니다. · 1~9번 홀은 ' + (refm.course === 'CD' ? 'C' : 'A') + '코스, 10~18번 홀은 ' + (refm.course === 'CD' ? 'D' : 'B') + '코스입니다.</div>' +
      '<div class="foot">사단법인 대한프로파크골프연맹 · KRONOS — 대회 본부 운영용 (외부 배포 금지)<span class="r">kronosparkgolf.com</span></div>' +
      '</div></body></html>';
    refSheetClose();
    scShowDoc(html, 1, '⚖️ 홀 전담 심판 링크표', refm.tour + ' · ' + refm.day + ' · ' + label + ' 구장', 'ref');
  }
  function wireRefSheet(){
    var sub = $('#refmSub');
    var course = $('#refmCourse');
    if (course) course.addEventListener('change', function(){
      refm.course = course.value === 'CD' ? 'CD' : 'AB';
      refmRender();
    });
    var hole = $('#refmHole');
    if (hole) hole.addEventListener('change', function(){
      refm.hole = hole.value || 'all';
      refmRender();
    });
    var x = $('#refmX'); if (x) x.addEventListener('click', refSheetClose);
    var c = $('#refmClose'); if (c) c.addEventListener('click', refSheetClose);
    var m = $('#refModal');
    if (m) m.addEventListener('click', function(e){ if (e.target === m) refSheetClose(); });
    var cp = $('#refmCopy');
    if (cp) cp.addEventListener('click', function(){
      var txt = refmCopyText();
      if (!txt) return;
      refCopy(txt);
      toast('링크 + PIN을 복사했습니다', refm.hole === 'all' ? '18홀 전체를 한 번에 붙여 넣을 수 있습니다' : (refm.course === 'CD' ? 'C·D' : 'A·B') + ' 구장 ' + refm.hole + '번 홀');
    });
    var pr = $('#refmPrint');
    if (pr) pr.addEventListener('click', refmPrintSheet);
    document.addEventListener('keydown', function(e){
      if (e.key !== 'Escape') return;
      var mm = $('#refModal');
      if (mm && !mm.hidden) refSheetClose();
    });
  }

  /* ---------------- QR 현장 점수 입력 ---------------- */
  var scEnt = { code: '', pin: '', data: null, unlocked: false, busy: false, admin: false, msg: '', done: false };

  function scEntryCode(){
    var q = String(location.search || ''), h = String(location.hash || '');
    var src = /[?&]score=1(&|$)/.test(q) ? q : (/(^#|[?&])score=1(&|$)/.test(h) ? h : '');
    if (src === '') return null;
    var m = /[?&]c=([A-Za-z0-9%_-]+)/.exec(src);
    return m ? decodeURIComponent(m[1]).toUpperCase() : '';
  }
  function scEntryOpen(){
    var code = scEntryCode();
    if (code === null) return false;
    scEnt.code = code;
    var el = $('#scEntry');
    if (!el) return false;
    el.hidden = false;
    document.body.classList.add('sc-mode');
    document.title = 'KRONOS 조별 점수 입력';
    if (!code){ scEntryMsg('조 코드가 없습니다. 스코어카드 QR을 다시 스캔해 주세요.', 'bad'); return true; }
    var m = /^([DF])([0-9])-([0-9]{4})-([A-D])([A-D])-([MFX])-([0-9]{1,3})$/.exec(code);
    if (!m){ scEntryMsg('올바른 스코어카드 QR이 아닙니다 (' + code + ').', 'bad'); return true; }
    $('#scEntHead').innerHTML =
      '<span class="sc-ent__tag">' + (m[1] === 'F' ? '결선' : '예선') + '</span>' +
      '<b>' + m[2] + (m[1] === 'F' ? '일차' : '일차') + ' · ' + m[3].slice(0, 2) + ':' + m[3].slice(2) + ' ' +
      (Number(m[3]) < 1200 ? '오전' : '오후') + ' · ' + scDivOfLetter(m[6]) + '</b>' +
      '<span class="sc-ent__tag">' + m[4] + '·' + m[5] + ' 구장</span>' +
      '<span class="sc-ent__tag" id="scEntPar">' + scParLine(m[4] + m[5]) + '</span>' +
      '<span class="sc-ent__tag">' + aesc(grpGroupLabel(m[1] === 'F' ? 'final' : 'prelim', (m[1] === 'F' ? '결선 ' : '') + m[2] + '일차', Number(m[2]) || 0, m[3].slice(0, 2) + ':' + m[3].slice(2), m[4] + m[5], scDivOfLetter(m[6])) || ('제 ' + Number(m[7]) + ' 조')) + '</span>' +
      '<span class="sc-ent__tag">제 ' + Number(m[7]) + ' 조</span>';
    $('#scEntCode').textContent = code;
    var sHole = scStartHole(Number(m[7]) || 1);
    var CL = sHole <= 9 ? m[4] : m[5];
    $('#scEntStart').innerHTML = '<u>★</u><b>' + CL + sHole + '</b>번 홀 출발';
    $('#scEntTitle').textContent = '조별 18홀 공식 점수 입력';
    $('#scEntSub').textContent = '확인 코드를 입력하면 이 조 4명의 홀별 타수를 입력할 수 있습니다.';
    scEntryPaint();
    return true;
  }
  function scEntryMsg(txt, tone){
    var el = $('#scEntMsg');
    if (!el) return;
    el.textContent = txt || '';
    el.className = 'sc-ent__msg' + (tone ? ' is-' + tone : '');
    el.hidden = !txt;
  }
  function scEntryPaint(){
    var gate = $('#scEntGate'), list = $('#scEntList'), foot = $('#scEntFoot');
    if (!gate || !list) return;
    gate.hidden = scEnt.unlocked;
    list.hidden = !scEnt.unlocked;
    if (foot) foot.hidden = !scEnt.unlocked;
  }
  function scEntryLoad(pin, passwordHash){
    if (scEnt.busy) return Promise.resolve();
    scEnt.busy = true;
    scEntryMsg('조 정보를 불러오는 중…', '');
    var body = { p_code: scEnt.code };
    if (passwordHash) body.p_password = passwordHash; else body.p_pin = String(pin || '');
    return rpc('kronos_grouping_score_load', body).then(function(r){
      scEnt.busy = false;
      var d = r.data || {};
      if (r.ok && d.ok && d.tournament_name){
        scEnt.unlocked = true;
        scEnt.pin = String(pin || scEnt.pin || '');
        scEnt.data = d;
        scEntryMsg('');
        try { scEntryRender(); } catch (e){}
        scEntryPaint();
        return;
      }
      if (d.error === 'PIN_REQUIRED'){
        scEntryMsg('확인 코드(PIN)가 맞지 않습니다. 스코어카드 QR 옆 4자리를 확인해 주세요.', 'bad');
      } else if (d.error === 'GROUP_NOT_FOUND'){
        scEntryMsg('이 조의 조편성을 찾지 못했습니다 — 대회 본부에 문의해 주세요.', 'bad');
      } else if (d.error === 'INVALID_CODE'){
        scEntryMsg('조 코드 형식이 올바르지 않습니다.', 'bad');
      } else if (r.offline){
        scEntryMsg('서버에 연결할 수 없습니다. 현장 와이파이/데이터를 확인해 주세요.', 'bad');
      } else {
        scEntryMsg('조 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.', 'bad');
      }
      scEntryPaint();
    }).catch(function(){
      scEnt.busy = false;
      scEntryMsg('조 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.', 'bad');
    });
  }
  function scEntParOf(h, course){ return scParAt(course, h); }
  /* 이미 DB 에 기록된 홀(>= 1타) — 관리자 비밀번호로 연 경우가 아니면 잠깁니다. */
  function scEntHoleLocked(p, h){
    if (scEnt.passwordHash) return false;
    var hs = (p && p.hole_scores && typeof p.hole_scores === 'object') ? p.hole_scores : {};
    var v = hs[h];
    if (v === null || v === undefined || v === '') return false;
    var n = Number(String(v).replace(/[^0-9]/g, ''));
    return isFinite(n) && n >= 1;
  }
  function scEntLockPaint(){
    var el = $('#scEntLock');
    if (!el) return;
    var players = scEnt.data && Array.isArray(scEnt.data.players) ? scEnt.data.players : [];
    var locked = 0;
    players.forEach(function(p){ for (var h = 1; h <= 18; h++){ if (scEntHoleLocked(p, h)) locked++; } });
    el.hidden = !locked;
    el.innerHTML = locked
      ? '🔒 이미 기록된 <b>' + locked + '개 홀</b>은 잠겨 있습니다 — 심판/기존 입력 완료 홀은 <b>본부(관리자)</b>만 수정할 수 있습니다. 빈 홀에만 입력해 주세요.'
      : '';
  }
  function scEntryRender(){
    var d = scEnt.data || {}, players = Array.isArray(d.players) ? d.players : [];
    var start = scStartHoleOfGroup(d);
    var CL = start <= 9 ? scCourseLetter(d.course) : (d.course === 'CD' ? 'D' : 'B');
    var hd = $('#scEntHead');
    if (hd && d.hole_label && !hd.querySelector('.sc-ent__wait')){
      var sp = document.createElement('span');
      sp.className = 'sc-ent__tag sc-ent__wait';
      sp.textContent = d.hole_label + ' 대기조';
      hd.appendChild(sp);
    }
    $('#scEntTitle').textContent = d.tournament_name || '조별 공식 스코어 입력';
    $('#scEntSub').textContent = '홀마다 타수를 입력하고 [본부로 점수 전송]을 눌러 주세요.';
    $('#scEntStart').innerHTML = '<u>★</u><b>' + CL + start + '</b>번 홀 출발';
    var html = '';
    var bestBall = String(d.division || '') === '혼성부';
    var showSlots = bestBall ? [1, 3] : [1, 2, 3, 4];
    showSlots.forEach(function(slot){
      var p = null, mate = null;
      players.forEach(function(x){ if (Number(x.slot) === slot) p = x; });
      if (bestBall) players.forEach(function(x){ if (Number(x.slot) === slot + 1) mate = x; });
      if (!p && !mate) return;
      var lead = p || mate;
      var nm = [p, mate].filter(Boolean).map(function(x){ return x.member_name || ''; }).filter(Boolean).join(' · ');
      var hs = lead.hole_scores || {};
      html += '<div class="sc-pl" data-slot="' + slot + '">' +
        '<div class="sc-pl__hd"><span class="sc-pl__no">' + (bestBall ? '★' : slot) + '</span>' +
          '<b>' + aesc(nm || ('선수 ' + slot)) + '</b>' +
          '<small>' + aesc(lead.member_club || '') + (bestBall ? ' · 베스트볼' : '') + '</small>' +
          '<span class="sc-pl__tot" id="scTot' + slot + '"></span></div>' +
        '<div class="sc-pl__grid">';
      for (var h = 1; h <= 18; h++){
        var v = (hs[h] !== null && hs[h] !== undefined) ? hs[h] : '';
        var locked = scEntHoleLocked(p, h);
        html += '<label class="sc-hole' + (h === start ? ' is-start' : '') + (h === 10 ? ' is-back' : '') + (locked ? ' is-locked' : '') + '">' +
          '<span class="sc-hole__n">' + h + (locked ? '<em class="sc-hole__lock" aria-hidden="true">🔒</em>' : '') + '</span>' +
          '<input type="text" inputmode="numeric" maxlength="2" autocomplete="off" ' +
            'data-slot="' + slot + '" data-hole="' + h + '"' + (locked ? ' data-locked="1" readonly aria-readonly="true" title="이미 기록된 홀 — 수정은 대회 본부(관리자)만"' : '') +
            ' value="' + aesc(String(v)) + '" aria-label="' + slot + '번 선수 ' + h + '번홀 타수' + (locked ? ' (잠금)' : '') + '">' +
          '<span class="sc-hole__par">' + scEntParOf(h, d.course) + '</span></label>';
      }
      html += '</div></div>';
    });
    if (!html) html = '<p class="sc-ent__empty">이 조에 배정된 선수가 없습니다.</p>';
    $('#scEntList').innerHTML = html;
    scEntLockPaint();
    scEntryCalc();
    $('#scEntBtn').disabled = false;
    $('#scEntBtn').textContent = '본부로 점수 전송';
    if ($('#scEntSave')) $('#scEntSave').textContent = '중간 저장';
    $('#scEntNote').textContent = '';
  }
  function scEntryCalc(){
    var totals = {}, sumAll = 0, filled = 0, players = scEnt.data && Array.isArray(scEnt.data.players) ? scEnt.data.players.length : 0;
    $$('#scEntList .sc-pl').forEach(function(block){
      var slot = block.getAttribute('data-slot');
      var out = 0, inn = 0, n = 0, total = 0;
      block.querySelectorAll('input[data-hole]').forEach(function(inp){
        var v = scHoleVal(inp.value);
        var h = Number(inp.getAttribute('data-hole'));
        if (v === null) return;
        total += v; n++;
        if (h <= 9) out += v; else inn += v;
      });
      totals[slot] = { out: out, inn: inn, total: total, n: n };
      sumAll += total; filled += n;
      var el = $('#scTot' + slot);
      if (el){
        var pd = '';
        if (n >= 18){
          var dd = total - scParTotals(scEnt.data && scEnt.data.course).tot;
          pd = ' · <span class="sc-pl__prog">파 대비 ' + (dd === 0 ? 'E' : (dd > 0 ? '+' + dd : String(dd))) + '</span>';
        }
        el.innerHTML = 'OUT <b>' + out + '</b> · IN <b>' + inn + '</b> · 합계 <b>' + total + '</b>' +
          ' <span class="sc-pl__prog">' + (n >= 18 ? '18홀 완료' : n + '홀 진행') + '</span>' + pd;
      }
    });
    var sum = $('#scEntSum');
    if (sum) sum.innerHTML = '<b>' + players + '</b>명 · 입력 <b>' + filled + '</b>/' + (players * 18) + '칸';
    return totals;
  }
  function scEntrySubmit(kind){
    if (scEnt.busy) return;
    var rows = [], missing = [], players = scEnt.data && Array.isArray(scEnt.data.players) ? scEnt.data.players : [];
    var lockedTotal = 0, lockedHoles = {};
    players.forEach(function(p){
      var block = $('#scEntList .sc-pl[data-slot="' + Number(p.slot) + '"]');
      if (!block) return;
      var loaded = (p && p.hole_scores && typeof p.hole_scores === 'object') ? p.hole_scores : {};
      var holes = {}, n = 0, cleared = 0, lockedN = 0;
      block.querySelectorAll('input[data-hole]').forEach(function(inp){
        var h = inp.getAttribute('data-hole');
        /* 🔒 이미 기록된 홀은 DB가 그대로 유지합니다 — 보내지 않습니다(관리자만 수정). */
        if (inp.getAttribute('data-locked') === '1'){
          lockedTotal++;
          lockedN++;
          lockedHoles[h] = 1;
          return;
        }
        var v = scHoleVal(inp.value);
        var was = scHoleVal(loaded[h]);
        if (v !== null){
          holes[h] = v; n++;
        } else if (was !== null){
          /* 사용자가 지운 홀만 명시적으로 비움(null)으로 보냅니다 —
             불러온 뒤 그대로 빈 홀은 보내지 않아, 다른 홀 심판이 넣은 점수를 지우지 않습니다. */
          holes[h] = null; cleared++;
        }
      });
      if (n === 0 && cleared === 0) return;
      if (n + lockedN < 18) missing.push((p.member_name || ('선수' + p.slot)) + ' ' + (n + lockedN) + '/18홀');
      rows.push({ slot: Number(p.slot), hole_scores: holes });
    });
    if (String((scEnt.data && scEnt.data.division) || '') === '혼성부' && rows.length){
      /* 베스트볼 — 한 팀 점수를 팀의 두 선수 줄에 똑같이 기록합니다. */
      var bySlot = {};
      rows.forEach(function(r){ bySlot[r.slot] = r; });
      var pair = [];
      [1, 3].forEach(function(sl){
        var r = bySlot[sl] || bySlot[sl + 1];
        if (!r) return;
        pair.push({ slot: sl, hole_scores: r.hole_scores });
        pair.push({ slot: sl + 1, hole_scores: r.hole_scores });
      });
      rows = pair;
    }
    if (!rows.length){
      if (lockedTotal){
        scEntryMsg('🔒 이 조의 홀은 이미 모두 본부로 전송되어 잠겨 있습니다 — 수정은 대회 본부(마스터/직원)만 할 수 있습니다.', 'bad');
        return;
      }
      scEntryMsg('입력된 타수가 없습니다. 홀 타수를 입력해 주세요.', 'bad'); return;
    }
    var anyVal = rows.some(function(r){ return Object.keys(r.hole_scores).some(function(k){ return r.hole_scores[k] !== null; }); });
    if (!anyVal && kind === 'final'){ scEntryMsg('입력된 타수가 없습니다. 홀 타수를 입력해 주세요.', 'bad'); return; }
    if (kind === 'final' && missing.length && !window.confirm('아직 다 채우지 않은 선수가 있습니다:\n' + missing.join('\n') + '\n\n그대로 전송할까요?')) return;
    scEnt.busy = true;
    var btn = $(kind === 'save' ? '#scEntSave' : '#scEntBtn');
    if (btn){ btn.disabled = true; btn.textContent = kind === 'save' ? '저장 중…' : '전송 중…'; }
    scEntryMsg('');
    var body = { p_code: scEnt.code, p_rows: rows };
    if (scEnt.pin) body.p_pin = scEnt.pin;
    if (scEnt.passwordHash) body.p_password = scEnt.passwordHash;
    rpc('kronos_grouping_score_submit', body).then(function(r){
      scEnt.busy = false;
      var d = r.data || {};
      var lockList = function(arr){
        return (Array.isArray(arr) ? arr : []).map(function(x){ return Number(x); }).filter(function(x){ return x > 0; })
          .sort(function(a, b){ return a - b; }).join('·');
      };
      if (r.ok && d.ok){
        if (Array.isArray(d.players)) scEnt.data.players = d.players;
        var keepValues = {};
        $$('#scEntList input[data-hole]').forEach(function(inp){
          keepValues[inp.getAttribute('data-slot') + ':' + inp.getAttribute('data-hole')] = inp.value;
        });
        scEntryRender();
        $$('#scEntList input[data-hole]').forEach(function(inp){
          if (inp.getAttribute('data-locked') === '1') return;
          var k = inp.getAttribute('data-slot') + ':' + inp.getAttribute('data-hole');
          if (keepValues[k] !== undefined) inp.value = keepValues[k];
        });
        scEntryCalc();
        $('#scEntBtn').textContent = '본부로 점수 전송';
        $('#scEntSave').textContent = '중간 저장';
        var lockedNote = (lockedTotal || Number(d.locked) > 0)
          ? ' 🔒 이미 기록된 ' + (Object.keys(lockedHoles).length || Number(d.locked)) + '개 홀(' +
            (lockList(Object.keys(lockedHoles)) || lockList(d.locked_holes)) + '번)은 잠겨 있어 기존 값을 그대로 두었습니다 — 수정은 본부(관리자)만 할 수 있습니다.'
          : '';
        if (kind === 'save'){
          $('#scEntNote').innerHTML = '중간 저장되었습니다 — 본부 순위표에 <b>지금까지 타수</b>가 바로 반영됩니다. 남은 홀을 입력하고 [본부로 점수 전송]을 눌러 마무리해 주세요.';
          scEntryMsg('중간 저장 완료 — ' + (d.saved || rows.length) + '명 · 홀별 타수 누적 저장' + lockedNote, 'ok');
        } else {
          scEnt.done = true;
          $('#scEntBtn').disabled = true;
          $('#scEntBtn').textContent = '✓ 본부로 전송 완료';
          $('#scEntNote').innerHTML = '점수가 <b>대회 본부</b>로 전송되었습니다. 화면을 닫아도 됩니다. (수정이 필요하면 본부(마스터/직원)에게 요청해 주세요.)';
          scEntryMsg('전송 완료 — ' + (d.saved || rows.length) + '명의 타수를 저장했습니다.' + lockedNote, 'ok');
          try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e){}
        }
        return;
      }
      if (btn){ btn.disabled = false; btn.textContent = kind === 'save' ? '중간 저장' : '본부로 점수 전송'; }
      if (d.error === 'ALREADY_LOCKED'){
        scEntryMsg('🔒 ' + (lockList(d.locked_holes) || '이미 기록된') + '번 홀은 이미 본부로 전송되어 잠겨 있습니다 — 수정은 대회 본부(마스터/직원)만 할 수 있습니다.', 'bad');
      } else if (d.error === 'PIN_REQUIRED') scEntryMsg('확인 코드가 만료되었습니다. 새로고침 후 다시 시도해 주세요.', 'bad');
      else scEntryMsg('저장하지 못했습니다. 잠시 후 다시 시도해 주세요.', 'bad');
    }).catch(function(){
      scEnt.busy = false;
      if (btn){ btn.disabled = false; btn.textContent = kind === 'save' ? '중간 저장' : '본부로 점수 전송'; }
      scEntryMsg('저장하지 못했습니다. 네트워크를 확인해 주세요.', 'bad');
    });
  }
  function wireScoreEntry(){
    var gate = $('#scEntGate');
    if (!gate) return;
    var pinInput = $('#scEntPin');
    if (pinInput){
      pinInput.addEventListener('input', function(){
        pinInput.value = String(pinInput.value || '').replace(/[^0-9]/g, '').slice(0, 4);
      });
      pinInput.addEventListener('keydown', function(e){ if (e.key === 'Enter') scEntryPinGo(); });
    }
    var go = $('#scEntGo'); if (go) go.addEventListener('click', scEntryPinGo);
    var adm = $('#scEntAdmin');
    if (adm) adm.addEventListener('click', function(){
      var box = $('#scEntAdmBox');
      if (box){ box.hidden = !box.hidden; if (!box.hidden) $('#scEntAdmPw').focus(); }
    });
    var admGo = $('#scEntAdmGo');
    if (admGo) admGo.addEventListener('click', function(){
      var pw = String(($('#scEntAdmPw') || {}).value || '');
      if (!pw){ scEntryMsg('관리자 비밀번호를 입력해 주세요.', 'bad'); return; }
      scEnt.passwordHash = pw;
      scEnt.pin = '';
      scEntryLoad('', pw);
    });
    var btn = $('#scEntBtn'); if (btn) btn.addEventListener('click', function(){ scEntrySubmit('final'); });
    var sv = $('#scEntSave'); if (sv) sv.addEventListener('click', function(){ scEntrySubmit('save'); });
    var list = $('#scEntList');
    if (list){
      list.addEventListener('input', function(e){
        var t = e.target;
        if (!t || !t.getAttribute || !t.getAttribute('data-hole')) return;
        t.value = String(t.value || '').replace(/[^0-9]/g, '').slice(0, 2);
        scEntryCalc();
      });
      list.addEventListener('keydown', function(e){
        var t = e.target;
        if (!t || !t.getAttribute || !t.getAttribute('data-hole')) return;
        if (e.key !== 'Enter') return;
        e.preventDefault();
        var all = Array.prototype.slice.call(list.querySelectorAll('input[data-hole]'));
        var i = all.indexOf(t);
        if (i > -1 && all[i + 1]){ all[i + 1].focus(); all[i + 1].select(); }
      });
    }
  }
  function scEntryPinGo(){
    var el = $('#scEntPin');
    var pin = String(el ? el.value : '').replace(/[^0-9]/g, '');
    if (pin.length !== 4){ scEntryMsg('4자리 확인 코드를 입력해 주세요.', 'bad'); return; }
    scEnt.pin = pin;
    scEnt.passwordHash = '';
    scEntryLoad(pin, '');
  }

  /* ---------------- ⚖️ 홀 전담 심판 전용 화면 ---------------- */
  var ref = { comp: '', day: '', course: 'AB', hole: 7, key: '', pin: '', passwordHash: '',
              data: null, groups: [], cur: -1, busy: false, unlocked: false };

  function refQuery(){
    var q = String(location.search || '').replace(/^\?/, '');
    var h = String(location.hash || '').replace(/^#/, '');
    var src = /(^|&)referee=1(&|$)/.test(q) ? q : (/(^|&)referee=1(&|$)/.test(h) ? h : '');
    if (!src) return null;
    var o = {};
    src.split('&').forEach(function(kv){
      var i = kv.indexOf('=');
      if (i < 0) return;
      var k = kv.slice(0, i), v = kv.slice(i + 1).replace(/\+/g, ' ');
      try { o[k] = decodeURIComponent(v); } catch (e){ o[k] = v; }
    });
    var hole = Math.max(1, Math.min(18, Number(o.hole) || 1));
    return {
      comp: String(o.comp || ''), day: String(o.day || ''),
      course: String(o.course || 'AB').toUpperCase() === 'CD' ? 'CD' : 'AB', hole: hole
    };
  }
  function refCourseLabel(){ return ref.course === 'CD' ? 'C·D' : 'A·B'; }
  function refCourseLetter(h){
    if (ref.course === 'CD') return h <= 9 ? 'C' : 'D';
    return h <= 9 ? 'A' : 'B';
  }
  function refMsg(txt, tone){
    var el = $('#refMsg');
    if (!el) return;
    el.textContent = txt || '';
    el.className = 'sc-ent__msg' + (tone ? ' is-' + tone : '');
    el.hidden = !txt;
  }
  function refPaint(){
    var gate = $('#refGate'), list = $('#refList'), edit = $('#refEdit'), bar = $('#refBar'), sum = $('#refSum');
    if (gate) gate.hidden = ref.unlocked;
    if (list) list.hidden = !ref.unlocked || ref.cur >= 0;
    if (edit) edit.hidden = !ref.unlocked || ref.cur < 0;
    if (bar) bar.hidden = !ref.unlocked || ref.cur < 0;
    if (sum) sum.hidden = !ref.unlocked;
  }
  function refOpen(){
    var q = refQuery();
    if (!q) return false;
    var el = $('#refHole');
    if (!el) return false;
    ref.comp = q.comp; ref.day = q.day; ref.course = q.course; ref.hole = q.hole;
    el.hidden = false;
    document.body.classList.add('sc-mode');
    document.title = 'KRONOS 홀 심판 점수 입력 · ' + refCourseLetter(ref.hole) + ref.hole + '번 홀';
    var letter = refCourseLetter(ref.hole);
    $('#refTitle').textContent = refCourseLabel() + ' 구장 ' + ref.hole + '번 홀 심판 전용';
    $('#refSub').textContent = '이 홀은 파' + scParAt(ref.course, ref.hole) + '입니다. 이 홀을 지나가는 조의 ' + ref.hole + '번 홀 타수만 입력해 주세요. 18개 홀이 모두 채워지면 전원 점수와 실시간 순위표가 자동으로 완성됩니다.';
    $('#refHead').innerHTML =
      '<span class="sc-ent__tag">' + (ref.day || '일차 미지정') + '</span>' +
      '<span class="sc-ent__tag">' + refCourseLabel() + ' 구장</span>' +
      '<span class="sc-ent__tag" id="refPar">PAR ' + scParAt(ref.course, ref.hole) + '</span>' +
      '<b>' + ref.hole + '번 홀 전담</b>';
    $('#refHoleBadge').innerHTML = '<u>★</u><b>' + letter + ref.hole + '</b>번 홀';
    $('#refCode').textContent = 'REF ' + refCourseLetter(ref.hole) + ref.hole + ' · ' + (ref.comp || '—') + ' · ' + (ref.day || '');
    $('#refSaveLabel').textContent = ref.hole + '번 홀 저장 & 다음 조';
    refRenderList();
    refPaint();
    if (!ref.comp || !ref.day){ refMsg('심판 링크에 대회·일차 정보가 없습니다. 대회 본부에서 받은 링크를 다시 확인해 주세요.', 'bad'); }
    return true;
  }
  function refLoad(pin, passwordHash){
    if (ref.busy) return Promise.resolve();
    ref.busy = true;
    refMsg('홀 담당 조 목록을 불러오는 중…', '');
    var body = { p_comp: ref.comp, p_day: ref.day, p_course: ref.course, p_hole: ref.hole };
    if (passwordHash) body.p_password = passwordHash; else body.p_pin = String(pin || '');
    return rpc('kronos_referee_hole_load', body).then(function(r){
      ref.busy = false;
      var d = r.data || {};
      if (r.ok && d.ok && d.tournament_name){
        ref.unlocked = true;
        ref.pin = String(pin || '');
        ref.data = d;
        ref.groups = Array.isArray(d.groups) ? d.groups : [];
        ref.cur = -1;
        ref.key = String(d.comp || ref.key || '');
        $('#refTitle').textContent = refCourseLabel() + ' 구장 ' + ref.hole + '번 홀 심판 전용';
        $('#refSub').textContent = d.tournament_name + ' · ' + (d.day_label || ref.day) + ' · ' + refCourseLabel() + ' 구장 ' + ref.hole + '번 홀(파' + scParAt(ref.course, ref.hole) + ')만 입력합니다.';
        $('#refHead').innerHTML =
          '<span class="sc-ent__tag">' + aesc(String(d.day_label || ref.day)) + '</span>' +
          '<span class="sc-ent__tag">' + refCourseLabel() + ' 구장</span>' +
          '<span class="sc-ent__tag" id="refPar">PAR ' + scParAt(ref.course, ref.hole) + '</span>' +
          '<b>' + ref.hole + '번 홀 전담 심판</b>';
        refMsg('');
        refRenderList();
        refPaint();
        return;
      }
      if (d.error === 'PIN_REQUIRED'){
        refMsg('심판 PIN이 맞지 않습니다. 대회 본부에서 받은 4자리를 확인해 주세요.', 'bad');
      } else if (d.error === 'TOURNAMENT_NOT_FOUND'){
        refMsg('이 대회의 조편성을 찾지 못했습니다 — 대회 본부에 문의해 주세요.', 'bad');
      } else if (d.error === 'INVALID_COMP' || d.error === 'INVALID_DAY' || d.error === 'INVALID_COURSE'){
        refMsg('심판 링크가 올바르지 않습니다. 링크를 다시 확인해 주세요.', 'bad');
      } else if (r.status === 404 || d.code === 'PGRST202'){
        refMsg('DB에 홀 심판 함수가 아직 없습니다 — Supabase SQL Editor에서 supabase/add_tournament_grouping.sql 을 실행해 주세요.', 'bad');
      } else if (r.offline){
        refMsg('서버에 연결할 수 없습니다. 현장 와이파이/데이터를 확인해 주세요.', 'bad');
      } else {
        refMsg('홀 담당 조 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.', 'bad');
      }
      refPaint();
    }).catch(function(){
      ref.busy = false;
      refMsg('홀 담당 조 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.', 'bad');
    });
  }
  function refPlayerInfo(p){
    var tot = (p && p.total !== null && p.total !== undefined) ? Number(p.total) : null;
    var n = Number(p && p.holes_done) || 0;
    if (tot === null || !n) return '이 홀 전까지 누적 없음 — 이 홀이 첫 입력입니다';
    return '직전까지 합계 <b>' + tot + '타</b> · ' + (n >= 18 ? '18홀 완료' : n + '/' + 18 + '홀 진행');
  }
  function refRenderList(){
    var list = $('#refList'), sum = $('#refSum');
    if (!list) return;
    if (!ref.unlocked){ list.innerHTML = ''; if (sum) sum.innerHTML = ''; return; }
    var groups = ref.groups || [];
    var done = groups.filter(function(g){ return !!g.done; }).length;
    if (sum){
      sum.innerHTML = '<span>전체 <b>' + groups.length + '</b>조</span>' +
        '<span>입력완료 <b>' + done + '</b>조</span>' +
        '<span>남은 <b>' + Math.max(0, groups.length - done) + '</b>조</span>' +
        '<span>' + ref.hole + '번 홀</span>';
    }
    if (!groups.length){
      list.innerHTML = '<div class="sc-ent__empty">이 일차 · ' + refCourseLabel() + ' 구장에 편성된 조가 없습니다.<br>대회 본부에 조편성을 확인해 주세요.</div>';
      return;
    }
    var lastTime = '', html = '';
    groups.forEach(function(g, i){
      if (g.start_time !== lastTime){
        lastTime = g.start_time;
        html += '<div class="ref-list__hd">' + aesc(String(g.start_time || '시간 미지정')) + ' 타임</div>';
      }
      var filled = Number(g.filled) || 0, cnt = Number(g.count) || 0;
      var cls = g.done ? ' is-done is-locked' : (filled ? ' is-part' : '');
      var bd = g.done ? '🔒 전송완료' : (filled ? filled + '/' + cnt + ' 입력' : '미입력');
      var gl = g.group_label || grpGroupLabel('', ref.day, 0, g.start_time, ref.course, g.division);
      html += '<button type="button" class="ref-grp' + cls + '" data-ref-grp="' + i + '" data-ref-time="' + aesc(String(g.start_time || '')) + '" data-ref-no="' + (Number(g.group_no) || (i + 1)) + '">' +
        '<span class="ref-grp__no">' + (g.hole_label ? aesc(g.hole_label) : ((Number(g.group_no) || (i + 1)) + '조')) + '</span>' +
        '<span class="ref-grp__main"><b>' + aesc(String(g.start_time || '—')) + '</b>' +
        '<small>' + (gl ? '<em class="ref-grp__gl">' + aesc(gl) + '</em> · ' : '') + aesc(String(g.division || '')) + ' · ' + cnt + '명</small></span>' +
        '<span class="ref-grp__bd">' + bd + '</span></button>';
    });
    list.innerHTML = html;
  }
  function refGroupOpen(i){
    var g = (ref.groups || [])[i];
    if (!g) return;
    ref.cur = i;
    var players = Array.isArray(g.players) ? g.players : [];
    var tEl = $('#refEditTitle'), sEl = $('#refEditSub');
    var gl2 = g.group_label || grpGroupLabel('', ref.day, 0, g.start_time, ref.course, g.division);
    if (tEl) tEl.textContent = String(g.start_time || '') + ' · ' + (g.hole_label ? (g.hole_label + ' 대기조') : ((Number(g.group_no) || 1) + '조')) + (gl2 ? ' · ' + gl2 : '');
    if (sEl) sEl.textContent = String(g.division || '') + ' · ' + players.length + '명 · ' + ref.hole + '번 홀 · ' + refCourseLabel() + ' 구장';
    var html = '', lockedN = 0;
    var bestBall = String(g.division || '') === '혼성부';
    var showPls = [];
    if (bestBall){
      [1, 3].forEach(function(sl){
        var a = players.filter(function(x){ return Number(x.slot) === sl; })[0] || null;
        var b = players.filter(function(x){ return Number(x.slot) === sl + 1; })[0] || null;
        if (a || b) showPls.push({ slot: sl, a: a, b: b, pair: true });
      });
    } else {
      players.forEach(function(p, k){ showPls.push({ slot: Math.max(1, Number(p.slot) || (k + 1)), a: p, b: null, pair: false }); });
    }
    showPls.forEach(function(pp, k){
      var p = pp.a || pp.b || {};
      var slot = pp.slot;
      var v = (p.hole === null || p.hole === undefined || p.hole === '') ? '' : String(p.hole);
      var locked = v !== '';
      if (locked) lockedN++;
      var pname = pp.pair
        ? [pp.a, pp.b].filter(Boolean).map(function(x){ return String(x.member_name || ''); }).filter(Boolean).join(' · ')
        : String(p.member_name || ('선수 ' + slot));
      html += '<div class="ref-pl' + (locked ? ' is-locked' : '') + '" data-ref-pl="' + slot + '">' +
        '<div class="ref-pl__hd"><span class="ref-pl__no">' + (pp.pair ? '★' : slot) + '</span>' +
          '<b>' + aesc(pname) + '</b>' +
          '<small>' + aesc(String(p.member_club || '')) + (pp.pair ? ' · 베스트볼' : '') + (locked ? ' · 🔒 전송됨' : '') + '</small></div>' +
        '<div class="ref-pl__row">' +
          '<button type="button" class="ref-step" data-ref-step="-1" data-slot="' + slot + '"' + (locked ? ' disabled' : '') + ' aria-label="' + slot + '번 선수 ' + ref.hole + '번 홀 타수 줄이기">−</button>' +
          '<input type="text" class="ref-val' + (v ? ' is-filled' : '') + '" inputmode="numeric" maxlength="2" autocomplete="off" data-ref-val="' + slot + '"' + (locked ? ' data-locked="1" disabled' : '') + ' value="' + aesc(v) + '" placeholder="–" aria-label="' + slot + '번 선수 ' + ref.hole + '번 홀 타수">' +
          '<button type="button" class="ref-step" data-ref-step="1" data-slot="' + slot + '"' + (locked ? ' disabled' : '') + ' aria-label="' + slot + '번 선수 ' + ref.hole + '번 홀 타수 늘리기">＋</button>' +
        '</div>' +
        '<div class="ref-pl__foot">' + refPlayerInfo(p) + '</div>' +
        '</div>';
    });
    if (!html) html = '<p class="sc-ent__empty">이 조에 배정된 선수가 없습니다.</p>';
    $('#refPls').innerHTML = html;
    var allLocked = players.length > 0 && lockedN >= players.length;
    var saveBtn = $('#refSave'), saveLbl = $('#refSaveLabel');
    if (saveBtn) saveBtn.disabled = allLocked;
    if (saveLbl) saveLbl.textContent = allLocked ? ('🔒 ' + ref.hole + '번 홀 본부 전송 완료') : (ref.hole + '번 홀 저장 & 다음 조');
    refEditorCalc();
    if (allLocked){
      refMsg('🔒 본부 전송 완료 · 수정은 대회 본부(마스터/직원)에게 요청하세요', 'ok');
    } else if (lockedN > 0){
      refMsg('이미 전송된 ' + lockedN + '명은 잠겼습니다 — 비어 있는 ' + (players.length - lockedN) + '명만 입력해 주세요.', '');
    } else {
      refMsg('', '');
    }
    refPaint();
    try { window.scrollTo(0, 0); } catch (e){}
  }
  function refEditorCalc(){
    var n = 0, filled = 0, locked = 0;
    $$('#refPls input[data-ref-val]').forEach(function(inp){
      if (inp.getAttribute('data-locked') === '1'){ locked++; return; }
      var v = String(inp.value || '').replace(/[^0-9]/g, '');
      if (inp.value !== v) inp.value = v;
      var num = Number(v), ok = v !== '' && num >= 1 && num <= 30;
      inp.classList.toggle('is-filled', ok);
      n++; if (ok) filled++;
    });
    var sum = $('#refBarSum');
    if (sum) sum.innerHTML = (n + locked) + '명 중 <b>' + filled + '</b>명 입력' +
      (locked ? ' · 🔒 ' + locked + '명 전송됨' : '') + ' · ' + ref.hole + '번 홀 타수';
    return { n: n, filled: filled, locked: locked };
  }
  function refNextIndex(from){
    var groups = ref.groups || [], i;
    for (i = from + 1; i < groups.length; i++) if (!groups[i].done) return i;
    for (i = 0; i < groups.length; i++) if (!groups[i].done) return i;
    return -1;
  }
  function refSave(){
    if (ref.busy) return;
    var g = (ref.groups || [])[ref.cur];
    if (!g) return;
    var curBefore = ref.cur;
    var rows = [], filled = 0;
    $$('#refPls input[data-ref-val]').forEach(function(inp){
      if (inp.getAttribute('data-locked') === '1') return;   /* 이미 전송된 선수는 보내지 않음(잠금) */
      var slot = Number(inp.getAttribute('data-ref-val')) || 1;
      var v = String(inp.value || '').replace(/[^0-9]/g, '');
      var num = v === '' ? null : Number(v);
      if (num !== null && (num < 1 || num > 30)) num = null;
      if (num === null){} else filled++;
      rows.push({ division: g.division, start_time: g.start_time, group_no: Number(g.group_no) || 1,
                  slot: slot, value: num });
    });
    if (String(g.division || '') === '혼성부' && rows.length){
      /* 베스트볼 — 한 팀 점수를 팀의 두 선수 줄에 똑같이 기록합니다. */
      var byS = {};
      rows.forEach(function(r){ byS[r.slot] = r; });
      var pair2 = [];
      [1, 3].forEach(function(sl){
        var r = byS[sl] || byS[sl + 1];
        if (!r) return;
        pair2.push({ division: g.division, start_time: g.start_time, group_no: Number(g.group_no) || 1, slot: sl, value: r.value });
        pair2.push({ division: g.division, start_time: g.start_time, group_no: Number(g.group_no) || 1, slot: sl + 1, value: r.value });
      });
      rows = pair2;
    }
    if (!rows.length){
      refMsg('🔒 본부 전송 완료 · 수정은 대회 본부(마스터/직원)에게 요청하세요', 'ok');
      return;
    }
    if (!filled){
      if (!Number(g.filled)){
        refMsg('타수를 입력해 주세요 — −/＋ 버튼이나 숫자 키로 ' + ref.hole + '번 홀 타수를 넣을 수 있습니다.', 'bad');
        return;
      }
      if (!window.confirm('이 조 ' + rows.length + '명의 ' + ref.hole + '번 홀 타수를 모두 지울까요?')) return;
    }
    ref.busy = true;
    var btn = $('#refSave'), label = $('#refSaveLabel');
    if (btn) btn.disabled = true;
    if (label) label.textContent = '저장 중…';
    var body = { p_comp: ref.comp, p_day: ref.day, p_course: ref.course, p_hole: ref.hole, p_rows: rows };
    if (ref.passwordHash) body.p_password = ref.passwordHash; else body.p_pin = ref.pin;
    var savedName = String(g.start_time || '') + ' ' + (Number(g.group_no) || 1) + '조';
    rpc('kronos_referee_hole_submit', body).then(function(r){
      ref.busy = false;
      if (btn) btn.disabled = false;
      if (label) label.textContent = ref.hole + '번 홀 저장 & 다음 조';
      var d = r.data || {};
      if (r.ok && d.ok){
        if (Array.isArray(d.groups)) ref.groups = d.groups;
        ref.data = d;
        ref.cur = -1;
        refRenderList();
        refPaint();
        var next = refNextIndex(curBefore);
        var savedTxt = savedName + ' ' + ref.hole + '번 홀 ' + (d.saved || rows.length) + '명 저장';
        if (next >= 0){
          refGroupOpen(next);
          var ng = ref.groups[next] || {};
          refMsg(savedTxt + ' — 다음은 ' + String(ng.start_time || '') + ' ' + (Number(ng.group_no) || (next + 1)) + '조입니다.', 'ok');
        } else {
          refMsg(savedTxt + ' — 이 구장 ' + (ref.groups || []).length + '조를 모두 마쳤습니다. 수고하셨습니다!', 'ok');
        }
        return;
      }
      var msg;
      if (d.error === 'ALREADY_LOCKED') msg = '🔒 ' + savedName + ' ' + ref.hole + '번 홀은 이미 본부로 전송되어 잠겼습니다 — 수정은 대회 본부(마스터/직원)에게 요청해 주세요.';
      else if (d.error === 'PIN_REQUIRED') msg = '심판 PIN이 만료되었습니다. 화면을 새로고침한 뒤 다시 입력해 주세요.';
      else if (d.error === 'TOURNAMENT_NOT_FOUND') msg = '이 대회의 조편성을 찾지 못했습니다 — 대회 본부에 문의해 주세요.';
      else if (d.error === 'NOTHING_SAVED') msg = '저장할 조를 찾지 못했습니다 — 화면을 새로고침해 주세요.';
      else if (r.status === 404 || d.code === 'PGRST202') msg = 'DB에 홀 심판 함수가 아직 없습니다 — Supabase SQL Editor에서 supabase/add_tournament_grouping.sql 을 실행해 주세요.';
      else msg = '저장하지 못했습니다. 잠시 후 다시 시도해 주세요.';
      refMsg(msg, 'bad');
    }).catch(function(){
      ref.busy = false;
      if (btn) btn.disabled = false;
      if (label) label.textContent = ref.hole + '번 홀 저장 & 다음 조';
      refMsg('저장하지 못했습니다. 네트워크를 확인해 주세요.', 'bad');
    });
  }
  function refPinGo(){
    var el = $('#refPin');
    var pin = String(el ? el.value : '').replace(/[^0-9]/g, '');
    if (pin.length !== 4){ refMsg('4자리 심판 PIN을 입력해 주세요.', 'bad'); return; }
    if (!ref.comp || !ref.day){ refMsg('심판 링크에 대회·일차 정보가 없습니다. 대회 본부에서 받은 링크를 다시 확인해 주세요.', 'bad'); return; }
    ref.pin = pin;
    ref.passwordHash = '';
    refLoad(pin, '');
  }
  function wireReferee(){
    if (!$('#refHole')) return;
    var pinInput = $('#refPin');
    if (pinInput){
      pinInput.addEventListener('input', function(){
        pinInput.value = String(pinInput.value || '').replace(/[^0-9]/g, '').slice(0, 4);
      });
      pinInput.addEventListener('keydown', function(e){ if (e.key === 'Enter') refPinGo(); });
    }
    var go = $('#refPinGo'); if (go) go.addEventListener('click', refPinGo);
    var adm = $('#refAdmin');
    if (adm) adm.addEventListener('click', function(){
      var box = $('#refAdmBox');
      if (box){ box.hidden = !box.hidden; if (!box.hidden) $('#refAdmPw').focus(); }
    });
    var admGo = $('#refAdmGo');
    if (admGo) admGo.addEventListener('click', function(){
      var pw = String(($('#refAdmPw') || {}).value || '');
      if (!pw){ refMsg('관리자 비밀번호를 입력해 주세요.', 'bad'); return; }
      ref.passwordHash = pw; ref.pin = ''; refLoad('', pw);
    });
    var list = $('#refList');
    if (list) list.addEventListener('click', function(e){
      var b = e.target && e.target.closest ? e.target.closest('[data-ref-grp]') : null;
      if (!b) return;
      refGroupOpen(Number(b.getAttribute('data-ref-grp')));
    });
    var pls = $('#refPls');
    if (pls){
      pls.addEventListener('input', function(e){
        var t = e.target;
        if (!t || !t.getAttribute || !t.getAttribute('data-ref-val')) return;
        t.value = String(t.value || '').replace(/[^0-9]/g, '').slice(0, 2);
        refEditorCalc();
      });
      pls.addEventListener('click', function(e){
        var b = e.target && e.target.closest ? e.target.closest('[data-ref-step]') : null;
        if (!b) return;
        var slot = b.getAttribute('data-slot');
        var delta = Number(b.getAttribute('data-ref-step')) || 0;
        var inp = pls.querySelector('input[data-ref-val="' + slot + '"]');
        if (!inp) return;
        var cur = String(inp.value || '').replace(/[^0-9]/g, '');
        var v = cur === '' ? 3 : Math.max(1, Math.min(30, Number(cur) + delta));
        inp.value = String(v);
        refEditorCalc();
      });
      pls.addEventListener('keydown', function(e){
        var t = e.target;
        if (!t || !t.getAttribute || !t.getAttribute('data-ref-val')) return;
        if (e.key !== 'Enter') return;
        e.preventDefault();
        var all = Array.prototype.slice.call(pls.querySelectorAll('input[data-ref-val]'));
        var i = all.indexOf(t);
        if (i > -1 && all[i + 1]){ all[i + 1].focus(); all[i + 1].select(); }
      });
    }
    var back = $('#refBack');
    if (back) back.addEventListener('click', function(){ ref.cur = -1; refMsg(''); refRenderList(); refPaint(); });
    var sv = $('#refSave'); if (sv) sv.addEventListener('click', refSave);
  }

  /* ---------------- 점수 CSV 불러오기 ---------------- */
  function scParseCsv(text){
    var rows = [], row = [], cell = '', i = 0, q = false;
    text = String(text || '').replace(/^\uFEFF/, '');
    for (i = 0; i < text.length; i++){
      var c = text[i];
      if (q){
        if (c === '"'){ if (text[i + 1] === '"'){ cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ','){ row.push(cell); cell = ''; }
      else if (c === '\n'){ row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (c !== '\r') cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function(r){ return r.some(function(x){ return String(x).trim() !== ''; }); });
  }
  function scImportCsv(file){
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function(){
      var rows = scParseCsv(reader.result);
      if (!rows.length){ toast('CSV 를 읽지 못했습니다', '이름, 총타, 1~18홀 형식인지 확인해 주세요'); return; }
      var head = rows[0].map(function(x){ return String(x).replace(/\s+/g, ''); });
      var hasHead = head.some(function(h){ return /이름|성명|name/i.test(h); });
      var startIdx = hasHead ? 1 : 0;
      var colName = 0, colTotal = 1, colFirst = 2;
      if (hasHead){
        head.forEach(function(h, i){
          if (/이름|성명|name/i.test(h)) colName = i;
          else if (/총|합계|total/i.test(h)) colTotal = i;
          else if (/^1홀?$|^홀1$/.test(h)) colFirst = i;
        });
      }
      var scope = grpScopedRows();
      if (!scope.length){ toast('조편성이 없습니다', '먼저 조편성을 불러와 주세요'); return; }
      var byName = {};
      scope.forEach(function(r){
        var k = norm(r.member_name);
        (byName[k] = byName[k] || []).push(r);
      });
      var applied = [], missed = [], dup = [], noScore = [];
      for (var i = startIdx; i < rows.length; i++){
        var r2 = rows[i];
        var nm = norm(r2[colName]);
        if (!nm) continue;
        var list = byName[nm] || [];
        if (!list.length){ missed.push(String(r2[colName]).trim()); continue; }
        if (list.length > 1) dup.push(nm);
        var holes = {}, any = false, sum = 0;
        for (var hh = 0; hh < 18; hh++){
          var raw = r2[colFirst + hh];
          var v = scHoleVal(raw);
          if (v !== null){ holes[hh + 1] = v; sum += v; any = true; }
        }
        var total = scHoleVal(r2[colTotal]);
        if (!any && total === null){ noScore.push(nm); continue; }
        if (!any && total !== null){
          /* 홀 타수가 없으면 총타만 반영 (백카운트 없음) */
          list.forEach(function(r3){ r3.score = total; r3.hole_scores = null; r3.bc = null; r3.score_src = 'csv'; });
        } else {
          var bc = [];
          for (var h2 = 18; h2 >= 1; h2--) bc.push(holes[h2] || 0);
          var tot = total !== null ? total : sum;
          list.forEach(function(r3){ r3.score = tot; r3.hole_scores = holes; r3.bc = bc; r3.score_src = 'csv'; });
        }
        applied.push(nm + (any ? '' : ' (총타만)'));
      }
      if (!applied.length){
        toast('CSV 에서 일치하는 선수를 찾지 못했습니다', missed.slice(0, 4).join(', ') + (missed.length > 4 ? ' 외 ' + (missed.length - 4) + '명' : ''));
        return;
      }
      var stage = grp.stage === 'final' ? 'final' : 'prelim';
      var round = stage === 'final' ? (Number(grp.round) || 1) : 0;
      var day = stage === 'final' ? ('결선 ' + round + '일차') : String(grp.day || '');
      grp.tone = missed.length ? 'warn' : 'ok';
      grp.msg = '점수 CSV 반영 — ' + applied.length + '명' +
        (missed.length ? ' · 명단에 없는 이름 ' + missed.length + '명(' + missed.slice(0, 5).join(', ') + (missed.length > 5 ? ' 외' : '') + ')' : '') +
        (dup.length ? ' · 동명이인 ' + dup.length + '명은 모두 반영' : '');
      grpSaveScope(stage, round, day).then(function(){ renderGrouping(); });
      toast('점수 CSV ' + applied.length + '명 반영', '총타·백카운트가 함께 저장되었습니다');
    };
    reader.readAsText(file, 'utf-8');
  }
  function scOpenCsv(){
    var inp = $('#scCsvFile');
    if (!inp){
      inp = document.createElement('input');
      inp.type = 'file';
      inp.id = 'scCsvFile';
      inp.accept = '.csv,text/csv';
      inp.style.display = 'none';
      inp.addEventListener('change', function(){
        var f = inp.files && inp.files[0];
        inp.value = '';
        if (f) scImportCsv(f);
      });
      document.body.appendChild(inp);
    }
    inp.click();
  }

  /* ---------------- 📥 점수 일괄 반영(업로드) ----------------
     CSV 파일·붙여넣기(CSV/JSON) → 파싱 미리보기(매칭·오류 표시) →
     [빈 홀만 채우기] / [기존 점수도 덮어쓰기(관리자 권한)] 선택 →
     kronos_admin_batch_score_submit 으로 200줄씩 나눠 저장(총타·백카운트 자동 재계산). */
  var bulk = { wired: false, mode: 'fill', rows: [], previews: [], payload: [], parsed: false, busy: false };

  function scBulkScopeNow(){
    var stage = grp.stage === 'final' ? 'final' : 'prelim';
    var round = stage === 'final' ? (Number(grp.round) || 1) : 0;
    var day = stage === 'final' ? ('결선 ' + round + '일차') : String(grp.day || '');
    return { stage: stage, round: round, day: day };
  }
  function scBulkOpen(){
    var m = $('#bulkModal');
    if (!m) return;
    if (!grp.tour){ toast('대회를 먼저 고르세요', '조편성 관리에서 대회·일차를 고른 뒤 다시 눌러 주세요'); return; }
    if (!adminHash){ toast('관리자 로그인이 필요합니다', '대표자 마스터 또는 직원용 비밀번호로 관리자 모드를 열어 주세요'); return; }
    bulk.mode = 'fill';
    bulk.rows = []; bulk.previews = []; bulk.payload = []; bulk.parsed = false; bulk.busy = false;
    var sc = scBulkScopeNow();
    var label = (sc.stage === 'final' ? ('결선 ' + sc.round + '일차') : (sc.day || '일차 미지정'));
    $('#bulkScope').innerHTML = '<b>' + aesc(grp.tour) + '</b> · ' + aesc(label) +
      ' — 일차·부문·코스가 빈 줄은 이 범위로 채웁니다. 다른 일차 자료도 함께 넣을 수 있습니다.';
    var t = $('#bulkText'); if (t) t.value = '';
    var f = $('#bulkFile'); if (f) f.value = '';
    $('#bulkSum').innerHTML = 'CSV/JSON을 붙여 넣고 <b>[🔍 미리보기]</b>를 누르면 선수 매칭 결과가 나옵니다.';
    $('#bulkPrev').innerHTML = '';
    $('#bulkApply').disabled = true;
    $('#bulkApply').textContent = '✅ 반영하기';
    if ($('#bulkModeFill')) $('#bulkModeFill').checked = true;
    if ($('#bulkModeOver')) $('#bulkModeOver').checked = false;
    m.hidden = false;
    scBulkWire();
  }
  function scBulkClose(){
    var m = $('#bulkModal');
    if (m) m.hidden = true;
  }
  function scBulkWire(){
    if (bulk.wired) return;
    bulk.wired = true;
    var x = $('#bulkX'); if (x) x.addEventListener('click', scBulkClose);
    var c = $('#bulkClose'); if (c) c.addEventListener('click', scBulkClose);
    var m = $('#bulkModal');
    if (m) m.addEventListener('click', function(e){ if (e.target === m) scBulkClose(); });
    document.addEventListener('keydown', function(e){
      if (e.key !== 'Escape') return;
      var mm = $('#bulkModal');
      if (mm && !mm.hidden) scBulkClose();
    });
    var f = $('#bulkFile');
    if (f) f.addEventListener('change', function(){
      var file = f.files && f.files[0];
      f.value = '';
      if (!file) return;
      var rd = new FileReader();
      rd.onload = function(){
        var box = $('#bulkText');
        if (box) box.value = String(rd.result || '');
        scBulkParse();
      };
      rd.readAsText(file, 'utf-8');
    });
    var tpl = $('#bulkTpl'); if (tpl) tpl.addEventListener('click', scBulkTemplate);
    var ps = $('#bulkParse'); if (ps) ps.addEventListener('click', scBulkParse);
    var ap = $('#bulkApply'); if (ap) ap.addEventListener('click', scBulkApply);
    ['bulkModeFill', 'bulkModeOver'].forEach(function(id){
      var el = $('#' + id);
      if (!el) return;
      el.addEventListener('change', function(){
        bulk.mode = ($('#bulkModeOver') && $('#bulkModeOver').checked) ? 'overwrite' : 'fill';
        if (bulk.parsed) scBulkPreview();
      });
    });
  }
  function scBulkTemplate(){
    var sc = scBulkScopeNow();
    var rows = grpScopeRows(sc.stage, sc.round, sc.day).slice(0, 3);
    var head = ['조', '이름', '순번'];
    for (var h = 1; h <= 18; h++) head.push(h);
    var lines = [head.join(',')];
    var blank = function(){ var a = []; for (var i = 1; i <= 18; i++) a.push(''); return a; };
    if (rows.length){
      rows.forEach(function(r){ lines.push([r.group_no, r.member_name, r.slot].concat(blank()).join(',')); });
    } else {
      lines.push([1, '홍길동', 1].concat(blank()).join(','));
      lines.push([1, '김파크', 2].concat(blank()).join(','));
    }
    var text = lines.join('\r\n');
    var box = $('#bulkText');
    if (box) box.value = text;
    try {
      downloadCSV('크로노스_점수일괄반영_템플릿_' + ymdNow() + '.csv', head,
        (rows.length ? rows : [{ group_no: 1, member_name: '홍길동', slot: 1 }, { group_no: 1, member_name: '김파크', slot: 2 }])
          .map(function(r){ return [r.group_no, r.member_name, r.slot].concat(blank()); }));
    } catch (e){}
    var status = $('#bulkSum');
    if (status) status.innerHTML = '샘플 템플릿을 내려받고 입력칸에 넣었습니다 — <b>1~18홀</b> 칸에 타수를 적고 [🔍 미리보기]를 눌러 주세요. 부문·코스·타임이 섞여 있으면 머리글에 <code>division · course · start_time · day_label</code> 열을 더하세요.';
  }
  function scBulkHoleMap(src){
    var out = {};
    if (!src) return out;
    if (Array.isArray(src)){
      src.forEach(function(v, i){ var n = scHoleVal(v); if (i < 18 && n !== null) out[i + 1] = n; });
      return out;
    }
    if (typeof src !== 'object') return out;
    Object.keys(src).forEach(function(k){
      var m = /(\d{1,2})/.exec(String(k));
      if (!m) return;
      var h = Number(m[1]);
      if (h < 1 || h > 18) return;
      var n = scHoleVal(src[k]);
      if (n !== null) out[h] = n;
    });
    return out;
  }
  function scBulkParseCsv(text){
    var rows = scParseCsv(text);
    var out = [], errors = [];
    if (!rows.length) return { rows: out, errors: ['CSV 에서 읽을 줄이 없습니다.'] };
    var head = rows[0].map(function(x){ return String(x).replace(/\s+/g, ''); });
    var hasHead = head.some(function(h){ return /이름|성명|선수|name/i.test(h); }) ||
                  head.some(function(h){ return /^1홀?$|^hole1$/i.test(h); });
    var idx = { name: -1, group: -1, slot: -1, division: -1, course: -1, start: -1, day: -1, stage: -1, round: -1, holes: {} };
    if (hasHead){
      head.forEach(function(h, i){
        var low = h.toLowerCase();
        if (/^(?:이름|성명|선수명?|name)$/.test(low)){ if (idx.name < 0) idx.name = i; return; }
        if (/조번호|^조$|^그룹$|group/.test(low)){ if (idx.group < 0) idx.group = i; return; }
        if (/순번|^번$|^slot$|^no$/.test(low)){ if (idx.slot < 0) idx.slot = i; return; }
        if (/부문|division/.test(low)){ idx.division = i; return; }
        if (/코스|course/.test(low)){ idx.course = i; return; }
        if (/타임|시간|시각|start/.test(low)){ idx.start = i; return; }
        if (/일차|day/.test(low)){ idx.day = i; return; }
        if (/단계|stage/.test(low)){ idx.stage = i; return; }
        if (/회차|round/.test(low)){ idx.round = i; return; }
        var m = /^(?:홀)?(\d{1,2})(?:홀|번)?$/.exec(h) || /^hole(\d{1,2})$/i.exec(low);
        if (m){
          var n = Number(m[1]);
          if (n >= 1 && n <= 18 && !idx.holes[n]) idx.holes[n] = i;
        }
      });
    }
    var first = rows[hasHead ? 1 : 0] || [];
    var holeStart = -1;
    if (!Object.keys(idx.holes).length){
      /* 머리글이 없거나 홀 열 이름이 다를 때: 첫 칸이 숫자면 조, 다음이 이름, 그 뒤 18칸이 1~18홀 */
      var numericFirst = /^\d+$/.test(String(first[0] || '').replace(/[^0-9]/g, '')) && String(first[0] || '').trim() !== '';
      if (idx.name < 0) idx.name = numericFirst ? 1 : 0;
      if (idx.group < 0) idx.group = numericFirst ? 0 : -1;
      holeStart = Math.max(idx.name, idx.group) + 1;
    }
    for (var r = hasHead ? 1 : 0; r < rows.length; r++){
      var row = rows[r] || [];
      if (!row.length) continue;
      if (String(row[0] || '').trim().charAt(0) === '#') continue;
      var name = String(idx.name >= 0 ? (row[idx.name] || '') : '').trim();
      var holes = {};
      for (var h = 1; h <= 18; h++){
        var col = idx.holes[h] !== undefined ? idx.holes[h] : (holeStart >= 0 ? holeStart + h - 1 : -1);
        if (col < 0 || col >= row.length) continue;
        var v = scHoleVal(row[col]);
        if (v !== null) holes[h] = v;
      }
      if (!name && !Object.keys(holes).length) continue;
      if (!Object.keys(holes).length){ errors.push((r + 1) + '번째 줄 — 타수가 비어 있습니다'); continue; }
      if (!name){ errors.push((r + 1) + '번째 줄 — 이름이 비어 있습니다'); continue; }
      out.push({
        member_name: name,
        group_no: idx.group >= 0 ? String(row[idx.group] || '').replace(/[^0-9]/g, '') : '',
        slot: idx.slot >= 0 ? String(row[idx.slot] || '').replace(/[^0-9]/g, '') : '',
        division: idx.division >= 0 ? String(row[idx.division] || '').trim() : '',
        course: idx.course >= 0 ? String(row[idx.course] || '').trim() : '',
        start_time: idx.start >= 0 ? String(row[idx.start] || '').trim() : '',
        day_label: idx.day >= 0 ? String(row[idx.day] || '').trim() : '',
        stage: idx.stage >= 0 ? String(row[idx.stage] || '').trim() : '',
        round_no: idx.round >= 0 ? String(row[idx.round] || '').replace(/[^0-9]/g, '') : '',
        hole_scores: holes
      });
    }
    return { rows: out, errors: errors };
  }
  function scBulkParseJson(text){
    var data = null;
    try { data = JSON.parse(text); } catch (e){ return null; }
    var list = Array.isArray(data) ? data
      : (data && Array.isArray(data.rows) ? data.rows
      : (data && Array.isArray(data.players) ? data.players : null));
    if (!list) return null;
    var out = [];
    list.forEach(function(o){
      if (!o || typeof o !== 'object') return;
      var holes = scBulkHoleMap(o.hole_scores || o.holes || o.scores || null);
      if (!Object.keys(holes).length) return;
      out.push({
        member_name: String(o.member_name || o.name || '').trim(),
        group_no: o.group_no === undefined || o.group_no === null ? '' : String(o.group_no),
        slot: o.slot === undefined || o.slot === null ? '' : String(o.slot),
        division: String(o.division || '').trim(),
        course: String(o.course || '').trim(),
        start_time: String(o.start_time || o.time || '').trim(),
        day_label: String(o.day_label || o.day || '').trim(),
        stage: String(o.stage || '').trim(),
        round_no: o.round_no === undefined || o.round_no === null ? '' : String(o.round_no),
        hole_scores: holes
      });
    });
    return out;
  }
  function scBulkNormalize(o){
    var sc = scBulkScopeNow();
    var day = String(o.day_label || '').trim();
    var st = String(o.stage || '').trim().toLowerCase();
    var stage = (st === 'final' || st === '결선') ? 'final'
      : ((st === 'prelim' || st === '예선') ? 'prelim'
      : (day.indexOf('결선') === 0 ? 'final' : (day ? 'prelim' : sc.stage)));
    if (!day) day = stage === 'final' ? ('결선 ' + (Number(o.round_no) || sc.round || 1) + '일차') : sc.day;
    var round = 0;
    if (stage === 'final'){
      var dm = /결선\s*(\d)/.exec(day);
      round = Math.max(1, Math.min(3, Number(o.round_no) || (dm ? Number(dm[1]) : 0) || sc.round || 1));
    }
    var course = String(o.course || '').toUpperCase().replace(/[^A-Z]/g, '');
    if (course === 'CD' || course === 'DC') course = 'CD';
    else if (course === 'AB' || course === 'BA') course = 'AB';
    else course = '';
    var num = function(v){ var s = String(v === null || v === undefined ? '' : v).replace(/[^0-9]/g, ''); return s ? Number(s) : 0; };
    return {
      stage: stage, round_no: round, day_label: day,
      division: String(o.division || '').trim(), course: course,
      start_time: String(o.start_time || '').trim(),
      group_no: num(o.group_no), slot: num(o.slot),
      member_name: String(o.member_name || '').trim(),
      hole_scores: o.hole_scores || {}
    };
  }
  function scBulkFind(n){
    var bkey = function(v){ return norm(v).toLowerCase(); };
    var pool = (grp.rows || []).filter(function(r){
      return r.stage === n.stage && Number(r.round_no) === Number(n.round_no) && bkey(r.day_label) === bkey(n.day_label);
    });
    var strict = pool.filter(function(r){
      if (n.division && norm(r.division).toLowerCase() !== bkey(n.division)) return false;
      if (n.course && String(r.course).toUpperCase() !== n.course) return false;
      if (n.start_time && String(r.start_time) !== n.start_time) return false;
      if (n.group_no && Number(r.group_no) !== n.group_no) return false;
      if (n.slot && Number(r.slot) !== n.slot) return false;
      if (n.member_name && bkey(r.member_name) !== bkey(n.member_name)) return false;
      return true;
    });
    if (strict.length === 1) return { row: strict[0] };
    if (strict.length > 1) return { row: strict[0], multi: strict.length };
    if (n.member_name){
      var byName = pool.filter(function(r){ return bkey(r.member_name) === bkey(n.member_name); });
      if (byName.length === 1) return { row: byName[0], byName: true };
      if (byName.length > 1) return { row: null, ambiguous: byName.length };
    }
    return { row: null };
  }
  function scBulkMerge(target, hole_scores, mode){
    var prev = (target && target.hole_scores && typeof target.hole_scores === 'object') ? target.hole_scores : {};
    var holes = {}, i, v;
    for (i = 1; i <= 18; i++){ v = scHoleVal(prev[i]); if (v !== null) holes[i] = v; }
    var filled = 0, kept = 0;
    for (i = 1; i <= 18; i++){
      if (!Object.prototype.hasOwnProperty.call(hole_scores, String(i))) continue;
      v = scHoleVal(hole_scores[i]);
      var had = holes[i] !== undefined;
      if (mode !== 'overwrite' && had){ kept++; continue; }
      if (v === null){ if (had){ delete holes[i]; filled++; } }
      else { holes[i] = v; filled++; }
    }
    var total = 0, bc = [];
    for (i = 1; i <= 18; i++){ if (holes[i] !== undefined) total += holes[i]; }
    for (i = 18; i >= 1; i--) bc.push(holes[i] || 0);
    return { holes: holes, filled: filled, kept: kept, total: total, bc: bc, n: Object.keys(holes).length };
  }
  function scBulkParse(){
    var text = String(($('#bulkText') || {}).value || '');
    var sum = $('#bulkSum');
    if (!text.trim()){
      bulk.parsed = false; bulk.rows = []; bulk.payload = [];
      $('#bulkApply').disabled = true;
      $('#bulkPrev').innerHTML = '';
      if (sum) sum.innerHTML = '<span class="bad">붙여 넣은 내용이 없습니다.</span> 파일을 고르거나 CSV/JSON을 붙여 넣어 주세요.';
      return;
    }
    var t = text.trim();
    var rows = [], errors = [];
    if (t.charAt(0) === '[' || t.charAt(0) === '{'){
      var j = scBulkParseJson(t);
      if (j === null) errors.push('JSON 형식을 읽지 못했습니다 — [{…}, {…}] 배열인지 확인해 주세요.');
      else { rows = j; if (!j.length) errors.push('JSON 안에 타수(hole_scores)가 있는 선수가 없습니다.'); }
    } else {
      var c = scBulkParseCsv(t);
      rows = c.rows; errors = c.errors;
    }
    bulk.rows = rows;
    bulk.errors = errors;
    bulk.parsed = true;
    scBulkPreview();
  }
  function scBulkPreview(){
    var sum = $('#bulkSum'), prev = $('#bulkPrev');
    if (!bulk.parsed) return;
    var out = [], payload = [], matched = 0, mismatch = 0, errs = (bulk.errors || []).length;
    var seen = {};
    bulk.rows.forEach(function(o, i){
      var n = scBulkNormalize(o);
      var hit = scBulkFind(n);
      var item = { idx: i + 1, norm: n, target: hit.row || null, multi: hit.multi || 0, ambiguous: hit.ambiguous || 0, byName: !!hit.byName, merged: null, status: '', note: '' };
      if (!item.target){
        mismatch++;
        item.status = 'bad';
        item.note = item.ambiguous ? ('동명이인 ' + item.ambiguous + '명 — 조·순번을 적어 주세요') : '조편성 명단에 없습니다';
      } else {
        var key = (grp.rows || []).indexOf(item.target);
        if (seen[key]){
          item.status = 'bad';
          item.note = '같은 선수가 두 번 나옵니다';
          mismatch++;
        } else {
          seen[key] = 1;
          item.merged = scBulkMerge(item.target, n.hole_scores, bulk.mode);
          matched++;
          if (!item.merged.filled && item.merged.kept){ item.status = 'keep'; item.note = '이미 기록된 ' + item.merged.kept + '홀 유지 — 덮어쓰기는 [기존 점수도 덮어쓰기]'; }
          else { item.status = 'ok'; item.note = item.merged.n + '홀 · ' + item.merged.total + '타' + (item.byName ? ' · 이름으로 찾음' : ''); }
          payload.push({
            stage: n.stage, round_no: n.round_no, day_label: n.day_label,
            division: n.division, course: n.course, start_time: n.start_time,
            group_no: n.group_no, slot: n.slot, member_name: item.target.member_name,
            hole_scores: n.hole_scores
          });
        }
      }
      out.push(item);
    });
    bulk.previews = out;
    bulk.payload = payload;
    if (sum){
      sum.innerHTML = '반영 대상 <b class="ok">' + matched + '명</b> · 미매칭 <b class="' + (mismatch ? 'bad' : '') + '">' + mismatch + '건</b>' +
        (errs ? ' · 형식 오류 <b class="bad">' + errs + '건</b>' : '') +
        ' · 방식 <b>' + (bulk.mode === 'overwrite' ? '기존 점수도 덮어쓰기' : '빈 홀만 채우기') + '</b>' +
        (matched ? ' — [✅ 반영하기]를 누르면 조편성 명단·실시간 순위표에 바로 반영됩니다.' : ' — 반영할 수 있는 선수가 없습니다. 조·이름을 확인해 주세요.');
      if (errs) sum.innerHTML += '<br /><span class="bad">' + aesc((bulk.errors || []).slice(0, 4).join(' / ')) + '</span>';
    }
    if (prev){
      if (!out.length){ prev.innerHTML = ''; }
      else {
        var html = '<table><thead><tr><th>#</th><th>선수</th><th>위치</th><th>홀·타수</th><th>상태</th></tr></thead><tbody>';
        out.slice(0, 200).forEach(function(it){
          var where = it.target
            ? (grpGroupLabelOfRow(it.target) || '') + ' · ' + it.target.group_no + '조 ' + it.target.slot + '번 · ' + grpCourseLabel(it.target.course) +
              (it.norm.division ? ' · ' + it.norm.division : '')
            : (it.norm.day_label + ' · ' + (it.norm.group_no || '-') + '조 ' + (it.norm.slot || '-') + '번');
          html += '<tr class="' + (it.status === 'bad' ? 'bad' : (it.status === 'keep' ? 'keep' : '')) + '">' +
            '<td class="n">' + it.idx + '</td>' +
            '<td><b>' + aesc(it.norm.member_name || (it.target ? it.target.member_name : '—')) + '</b></td>' +
            '<td>' + aesc(where) + '</td>' +
            '<td class="n">' + (it.merged ? (it.merged.n + '홀 / ' + it.merged.total + '타') : '—') + '</td>' +
            '<td class="st ' + (it.status === 'bad' ? 'bad' : (it.status === 'keep' ? 'keep' : 'ok')) + '">' + aesc(it.note) + '</td></tr>';
        });
        html += '</tbody></table>';
        if (out.length > 200) html += '<p class="refm__note" style="margin:6px 8px">앞 200줄만 보여 줍니다 — ' + out.length + '줄을 모두 확인했습니다.</p>';
        prev.innerHTML = html;
      }
    }
    $('#bulkApply').disabled = !payload.length || bulk.busy;
  }
  function scBulkApplyLocal(){
    var touched = {};
    bulk.previews.forEach(function(it){
      if (!it.target || !it.merged) return;
      var r = it.target;
      r.hole_scores = it.merged.n ? it.merged.holes : null;
      r.score = it.merged.n ? it.merged.total : null;
      r.bc = it.merged.n ? it.merged.bc : null;
      r.score_src = 'admin';
      touched[r.stage + '|' + Number(r.round_no) + '|' + r.day_label] = { stage: r.stage, round: Number(r.round_no), day: r.day_label };
    });
    return Promise.all(Object.keys(touched).map(function(k){
      var t = touched[k];
      return grpSaveScope(t.stage, t.round, t.day).catch(function(){ return { ok: false }; });
    }));
  }
  function scBulkApply(){
    if (bulk.busy) return;
    if (!bulk.payload.length){ toast('반영할 선수가 없습니다', '미리보기에서 조·이름을 확인해 주세요'); return; }
    var modeTxt = bulk.mode === 'overwrite' ? '기존 점수도 덮어쓰기' : '빈 홀만 채우기';
    bulk.busy = true;
    var ap = $('#bulkApply');
    if (ap){ ap.disabled = true; ap.textContent = '반영 중…'; }
    var sum = $('#bulkSum');
    if (sum) sum.innerHTML = '반영 중… ' + bulk.payload.length + '명 · ' + modeTxt;
    var done = { saved: 0, holes: 0, kept: 0, unmatched: 0, missing: false, fail: 0 };
    var parts = [];
    for (var i = 0; i < bulk.payload.length; i += 200) parts.push(bulk.payload.slice(i, i + 200));
    var chain = Promise.resolve();
    parts.forEach(function(part){
      chain = chain.then(function(){
        return rpc('kronos_admin_batch_score_submit', {
          p_password: adminHash, p_tournament_name: grp.tour, p_rows: part, p_mode: bulk.mode
        }).then(function(r){
          var d = r.data || {};
          if (r.ok && d.ok){
            done.saved += Number(d.saved) || 0;
            done.holes += Number(d.updated_holes) || 0;
            done.kept += Number(d.kept) || 0;
            done.unmatched += Number(d.unmatched) || 0;
            return;
          }
          if (r.status === 404 || d.error === 'PGRST202' || r.offline){ done.missing = true; return; }
          if (d.error === 'MATCH_NOT_FOUND' || d.error === 'NOTHING_SAVED'){ done.unmatched += Number(d.unmatched) || part.length; return; }
          done.fail++;
        });
      });
    });
    chain.then(function(){
      var finish = function(local){
        bulk.busy = false;
        if (ap){ ap.disabled = false; ap.textContent = '✅ 반영하기'; }
        var msg = (done.saved || bulk.payload.length) + '명 · ' + done.holes + '홀 저장' +
          (done.kept ? ' · 기존 값 유지 ' + done.kept + '홀' : '') +
          (done.unmatched ? ' · 미매칭 ' + done.unmatched : '') +
          (done.fail ? ' · 실패 ' + done.fail + '묶음' : '') +
          (local ? ' (DB 연결 전 — 이 브라우저에 저장)' : '');
        if (sum) sum.innerHTML = '<b class="ok">✅ 점수 일괄 반영 완료</b> — ' + msg + ' · 조편성 명단과 실시간 순위표에 반영했습니다.';
        grp.tone = done.fail ? 'warn' : 'ok';
        grp.msg = '점수 일괄 반영(' + modeTxt + ') — ' + msg;
        toast('점수 일괄 반영 완료', msg);
        return (local ? Promise.resolve() : grpLoad()).then(function(){ renderGrouping(); });
      };
      if (done.missing){
        scBulkApplyLocal().then(function(){ finish(true); });
        return;
      }
      finish(false);
    }).catch(function(){
      bulk.busy = false;
      if (ap){ ap.disabled = false; ap.textContent = '✅ 반영하기'; }
      if (sum) sum.innerHTML = '<span class="bad">반영하지 못했습니다.</span> 잠시 후 다시 시도해 주세요.';
    });
  }

  /* ---------------- 순위표 인쇄 · 동시 공지 ---------------- */
  function scRankPrintOpen(){
    var ctx = scCtx();
    var ranked = scRanking(ctx.rows).filter(function(r){ return r.state === 2; });
    if (!ranked.length){ toast('순위표를 만들 타수가 없습니다', 'QR 입력 또는 [점수 CSV 불러오기] 후 다시 시도해 주세요'); return; }
    var doc = scRankDocHTML(ctx.rows, ctx);
    scShowDoc(doc.html, doc.pages, '🏆 공식 순위표 · A4 벽보', scSubLabel(ctx) + ' · 완주 ' + doc.count + '명', 'rank');
  }
  function scRankNotice(){
    var ctx = scCtx();
    var rankedAll = scRanking(ctx.rows);
    var ranked = rankedAll.filter(function(r){ return r.state === 2; });
    if (!ranked.length){ grp.tone = 'bad'; grp.msg = '공지할 순위가 없습니다 — 완주한 선수의 타수를 먼저 입력해 주세요.'; renderGrouping(); return; }
    if (!adminHash){ grp.tone = 'bad'; grp.msg = '관리자 로그인이 필요합니다.'; renderGrouping(); return; }
    var lines = [];
    lines.push('■ ' + ctx.tour);
    lines.push('· ' + ctx.dayLabel + ' 공식 순위표 — 완주 ' + ranked.length + '명');
    lines.push('· 정렬: 총타 오름차순 · 동타는 후반 코스(10~18홀) 합산 → 18번홀부터 1번홀 역순(백카운트) 비교');
    lines.push('');
    GRP_DIVS.forEach(function(div){
      var list = rankedAll.filter(function(r){ return r.division === div; });
      if (!list.length) return;
      lines.push('【' + div + '】');
      list.forEach(function(r){
        lines.push('  ' + (r.state === 2 ? (r.rank + '위') : '—') + '  ' + r.member_name +
          (r.member_club ? ' (' + r.member_club + ')' : '') +
          (r.state === 2 ? '  ' + r.score + '타  [BC ' + scBcText(r.bc) + ']' : '') +
          (r.note ? '  · ' + r.note : ''));
      });
      lines.push('');
    });
    lines.push('※ 동타 시 백카운트(18→1홀) 순으로 순위를 정합니다.');
    lines.push('※ 불참·기권·미완주 선수는 순위에서 제외하고 맨 아래에 표기했습니다.');
    lines.push('※ 문의: 크로노스 대회 본부 ' + notifyPhoneNow());
    var body = lines.join('\n').slice(0, 30000);
    var id = 'gr-' + (function(){
      var key = [ctx.tour, ctx.dayLabel, 'ranking'].join('|'), h = 0;
      for (var i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
      return h.toString(36);
    })();
    var notice = {
      id: id, cat: 'contest', title: ('[최종 순위] ' + ctx.tour + ' · ' + ctx.dayLabel + ' 공식 순위표').slice(0, 118),
      body: body, date: grpTourDate(), link: GRP_LINK, pinned: false,
      tournament: ctx.tour, stage: ctx.stage, round_no: ctx.round, day_label: ctx.dayLabel,
      kind: 'ranking',
      rows: rankedAll.map(function(r){
        return { division: r.division, rank: r.rank, state: r.state, member_name: r.member_name, member_club: r.member_club,
                 score: r.score, bc: r.bc, qualified: r.qualified, note: r.note };
      })
    };
    grpBusy = true;
    grp.tone = 'warn';
    grp.msg = '최종 순위를 크로노스 + 연맹에 동시 공지하는 중…';
    renderGrouping();
    rpc('kronos_grouping_publish', { p_password: adminHash, p_notice: notice }).then(function(r){
      grpBusy = false;
      var d = r.data || {};
      if (r.ok && d.ok){
        var ymd = ymdNow();
        var rec = Object.assign({}, notice, { created: ymd.slice(0,4) + '-' + ymd.slice(4,6) + '-' + ymd.slice(6), updated: ymd.slice(0,4) + '-' + ymd.slice(4,6) + '-' + ymd.slice(6), sample: false, source: 'kronos_grouping' });
        contentMap['kronos.grouping.notice.' + id] = JSON.stringify(rec);
        contentMap['kppgf.notice.' + id] = JSON.stringify(Object.assign({}, rec, { rows: undefined }));
        signalContent();
        grp.tone = 'ok';
        grp.msg = '최종 순위 동시 공지 완료 — 크로노스 [대회 조편성 공지]와 연맹 알림마당(대회공지)에 함께 올렸습니다.';
        toast('최종 순위 동시 공지 완료', notice.title);
      } else {
        grp.tone = 'bad';
        grp.msg = (r.status === 404 || r.status === 400)
          ? 'DB에 동시 공지 함수가 없습니다 — add_tournament_grouping.sql 을 실행해 주세요.'
          : '공지를 올리지 못했습니다. 잠시 후 다시 시도해 주세요.';
      }
      renderGrouping();
    }).catch(function(){
      grpBusy = false;
      grp.tone = 'bad';
      grp.msg = '공지를 올리지 못했습니다. 잠시 후 다시 시도해 주세요.';
      renderGrouping();
    });
  }

  function wireScorecard(){
    var pick = $('#scPick');
    if (!pick) return;
    $$('.sc-card').forEach(function(card){
      card.addEventListener('click', function(){
        sc.pick = card.getAttribute('data-sc-layout') || 'a';
        scPickPaint();
      });
    });
    var go = $('#scPickGo'); if (go) go.addEventListener('click', function(){ scPreview(sc.pick || 'a'); });
    var cx = $('#scPickCancel'); if (cx) cx.addEventListener('click', scPickClose);
    var x2 = $('#scPickX'); if (x2) x2.addEventListener('click', scPickClose);
    var pr = $('#scViewPrint'); if (pr) pr.addEventListener('click', scPrintFrame);
    var cl = $('#scViewClose'); if (cl) cl.addEventListener('click', scCloseView);
    var va = $('#scViewA'); if (va) va.addEventListener('click', function(){ scPreview('a'); });
    var vb = $('#scViewB'); if (vb) vb.addEventListener('click', function(){ scPreview('b'); });
    var scrim = $('#scPick');
    if (scrim) scrim.addEventListener('click', function(e){ if (e.target === scrim) scPickClose(); });
    window.addEventListener('resize', function(){ if ($('#scView') && $('#scView').classList.contains('on')) scFit(); });
    document.addEventListener('keydown', function(e){
      if (e.key !== 'Escape') return;
      var v = $('#scView');
      if (v && v.classList.contains('on')){ scCloseView(); return; }
      var p = $('#scPick');
      if (p && p.classList.contains('on')) scPickClose();
    });
  }

  /* 순위 계산 도우미 — 화면·인쇄·공지·공개 순위표가 모두 같은 규칙을 씁니다 */
  window.KronosSC = {
    state: scState, ranking: scRanking, compare: scCompare,
    codeOf: scCodeOf, pinOf: scPinOf, totalOf: scTotalOf, bcOf: scBcOf
  };

  /* 그룹 번호 계산기 — 검증 스크립트와 다른 화면이 같은 식을 쓰도록 공개합니다. */
  window.KronosGroup = {
    noOf: grpGroupNo, labelOf: grpGroupLabel, labelRow: grpGroupLabelOfRow,
    times: function(){ return grpTimes().map(function(t){ return t.start; }); },
    /* 결선 3~4인 균등 분할 · 지정 홀 대기조 — 검증 스크립트가 같은 식을 확인합니다. */
    splitSizes: grpSplitSizes,
    candidates: function(){ return (grpCandidates() || []).map(function(e){ return String(e.member_name) + '|' + String(e.play_date); }); },
    state: function(){ return { tour: grp.tour, stage: grp.stage, day: grp.day, mode: grp.mode, rows: (grp.rows || []).length, dayInList: grpDayOptions().indexOf(grp.day) }; },
    drawPrelim: function(){ grpDrawPrelim(false); },
    drawFinal: function(){ grpDrawFinal(true); },
    qualify: function(){ grpQualify(); },
    setDay: function(d){ grp.day = String(d || ''); renderGrouping(); },
    startHoleOf: grpStartHoleOfRow,
    holeNoOf: grpHoleNoOfLabel,
    waitHoleDefault: grpWaitHoleDefault,
    isWait: grpIsWaitRow,
    buildFinal: function(players, times, course, cap, withPins){
      var list = grpBuildFinalGroups((players || []).slice(), times || [], course || 'AB',
                                     cap || (GRP_FINAL_HOLES + GRP_WAIT_MAX), withPins !== false, function(){});
      return grpNumberFinalGroups(list, times || [], course || 'AB').map(function(g){
        return { start: g.start, group_no: g.group_no, hole: g.hole, hole_label: g.hole_label || '',
                 wait: !!g.wait, players: g.players.map(function(p){ return p.member_name; }) };
      });
    }
  };
  /* 공식 백카운트 정렬기 — 검증 스크립트가 같은 식을 확인할 수 있게 공개합니다.
     18홀: 총타 → 후반 9홀 합산 → 18→1홀 역순
     27·36홀(클럽): 총타 → 마지막 코스 합산 → 앞 코스 합산 → 마지막 코스 9→1홀 역순 */
  window.KronosBackcount = {
    backNine: scBackNine,
    compare18: scCompare,
    compareClub: function(a, b){ return clubCompareRows(a, b); },
    clubSums: function(p, defs){ return clubCourseSums(p, defs); }
  };

  /* ======================================================================
     📊 실시간 대회 스코어·순위표 (라이브 리더보드)
     · 전국대회 예선 1~48그룹 · 결선 1~24그룹 — 조편성표와 같은 그룹 번호
     · 필터: 대회(공개 중) · 단계 · 일차 · 그룹 · 부문 · 이름
     · 선수 이름을 누르면 그 행 아래에 1~18홀 타수 · PAR · 전반/후반 소계 ·
       총타 · ±파 · 백카운트 · 입력 출처(홀심판/QR/본부)가 펼쳐집니다.
     · 전날 경기를 마친 그룹도, 지금 홀 심판이 입력 중인 그룹도 15초마다 반영
     ====================================================================== */
  var lb = {
    stage: 'all', day: 'all', group: '', div: 'all', name: '',
    data: null, rows: [], days: [], on: false, at: '', busy: false,
    timer: null, open: {}, det: {}, modal: false, allOpen: false
  };
  var LB_SRC = { referee: '홀 심판', qr: '조별 QR', csv: '본부 CSV', admin: '본부 수정', manual: '본부 수기' };
  function lbFmtNow(){
    var d = new Date(), p = function(n){ return (n < 10 ? '0' : '') + n; };
    return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }
  function lbKeyOf(r){
    return [r.stage, Number(r.round_no) || 0, r.day_label, r.division, r.tee, r.course || '',
            String(r.start_time || ''), Number(r.group_no) || 0, Number(r.slot) || 0].join('|');
  }
  function lbGroupVal(stage, no){ return no ? ((stage === 'final' ? 'f' : 'p') + no) : ''; }
  function lbParseGroup(v){
    var s = String(v || '');
    if (!s) return { stage: '', no: 0 };
    return { stage: s.charAt(0) === 'f' ? 'final' : 'prelim', no: Number(s.slice(1)) || 0 };
  }
  /* 일차 선택지 — 서버가 돌려준 실제 일차 목록 + 예선 1~6일차 기본값 */
  function lbDayOptions(){
    var seen = {}, out = [];
    (lb.days || []).forEach(function(d){
      var v = String(d || '');
      if (!v || seen[v]) return;
      seen[v] = 1; out.push(v);
    });
    if (lb.stage !== 'final'){
      for (var i = 1; i <= 6; i++){
        var v2 = i + '일차';
        if (!seen[v2]){ seen[v2] = 1; out.push(v2); }
      }
    }
    if (lb.stage !== 'prelim'){
      for (var j = 1; j <= 3; j++){
        var v3 = '결선 ' + j + '일차';
        if (!seen[v3]){ seen[v3] = 1; out.push(v3); }
      }
    }
    out.sort(function(a, b){
      var fa = a.indexOf('결선') === 0 ? 1 : 0, fb = b.indexOf('결선') === 0 ? 1 : 0;
      if (fa !== fb) return fa - fb;
      var na = parseInt(a, 10) || 0, nb = parseInt(b, 10) || 0;
      return na - nb;
    });
    return out;
  }
  /* 그룹 필터 — 부문별 1~16그룹(예선) · 1~8그룹(결선). 일차를 고르면 그 일차의 8그룹만 보입니다. */
  function lbGroupOptions(){
    var stage = lb.stage, out = [];
    var push = function(st, from, to){
      for (var i = from; i <= to; i++){
        out.push({ value: lbGroupVal(st, i),
                   label: (st === 'final' ? '결선 ' : '') + i + '그룹' + (st === 'final' ? '' : (i >= 9 ? ' (둘째 주)' : ' (첫 주)')) });
      }
    };
    if (stage === 'all' || stage === 'prelim'){
      if (lb.day !== 'all'){
        var d = parseInt(lb.day, 10) || 0;
        if (d) push('prelim', d >= 4 ? 9 : 1, d >= 4 ? 16 : 8);
        else push('prelim', 1, 16);
      } else push('prelim', 1, 16);
    }
    if (stage === 'all' || stage === 'final') push('final', 1, 8);
    return out;
  }
  function lbSyncFilters(){
    var daySel = $('#lbDay'), grpSel = $('#lbGroup');
    if (daySel){
      var days = lbDayOptions();
      var cur = lb.day === 'all' ? 'all' : lb.day;
      daySel.innerHTML = '<option value="all">전체</option>' + days.map(function(d){
        return '<option value="' + aesc(d) + '">' + aesc(d) + '</option>';
      }).join('');
      daySel.value = days.indexOf(cur) >= 0 || cur === 'all' ? cur : 'all';
      if (daySel.value !== lb.day) lb.day = daySel.value;
    }
    if (grpSel){
      var gs = lbGroupOptions();
      var keep = String(lb.group || '');
      grpSel.innerHTML = '<option value="">전체</option>' + gs.map(function(g){
        return '<option value="' + aesc(g.value) + '">' + aesc(g.label) + '</option>';
      }).join('');
      grpSel.value = gs.some(function(g){ return g.value === keep; }) ? keep : '';
      if (grpSel.value !== keep) lb.group = grpSel.value;
    }
    var stSel = $('#lbStage');
    if (stSel) stSel.value = lb.stage;
    var nm = $('#lbName');
    if (nm && document.activeElement !== nm) nm.value = lb.name;
    $$('#lbTabs button').forEach(function(b){
      b.classList.toggle('on', b.getAttribute('data-lb-div') === lb.div);
      b.setAttribute('aria-pressed', b.getAttribute('data-lb-div') === lb.div ? 'true' : 'false');
    });
  }
  function lbParams(){
    var g = lbParseGroup(lb.group);
    var stage = lb.stage;
    if (g.stage && stage === 'all') stage = g.stage;
    return {
      p_tournament_name: (lb.data && lb.data.tournament_name) || null,
      p_stage: stage === 'all' ? '' : stage,
      p_day: lb.day === 'all' ? '' : lb.day,
      p_group: g.no || 0,
      p_division: lb.div === 'all' ? '' : lb.div,
      p_name: lb.name || '',
      p_with_holes: false
    };
  }
  function lbLoad(){
    if (lb.busy) return Promise.resolve();
    lb.busy = true;
    return rpc('kronos_grouping_public_leaderboard', lbParams()).then(function(r){
      lb.busy = false;
      var d = r.data || {};
      if (r.ok && d && d.ok){
        lb.on = !!d.on;
        lb.data = d;
        lb.rows = Array.isArray(d.rows) ? d.rows : [];
        lb.days = Array.isArray(d.days) ? d.days.slice() : [];
        lb.at = lbFmtNow();
      } else {
        lb.on = false;
        lb.rows = [];
      }
      lbRender();
    }).catch(function(){ lb.busy = false; });
  }
  function lbEmptyHTML(){
    var msg = '아직 입력된 타수가 없습니다 — 경기가 시작되면 이곳에 실시간 순위가 올라옵니다.';
    if (lb.name || lb.group || lb.div !== 'all' || lb.day !== 'all' || lb.stage !== 'all')
      msg = '조건에 맞는 선수가 없습니다 — 단계·일차·그룹·부문·이름 필터를 풀어 보세요.';
    return '<div class="lb-empty"><b>순위가 아직 없습니다</b>' + aesc(msg) + '</div>';
  }
  /* 홀별 PAR 배열 (구장별 PAR 설정을 그대로 씁니다) */
  function lbParsOf(course){
    try { return scParsOf(course); } catch (e){ return null; }
  }
  function lbHoleDetailHTML(d){
    var pars = lbParsOf(d.course) || [];
    var hs = (d.hole_scores && typeof d.hole_scores === 'object') ? d.hole_scores : {};
    var val = function(h){
      var v = hs[h] != null ? Number(String(hs[h]).replace(/[^0-9]/g, '')) : null;
      return (isFinite(v) && v > 0) ? v : null;
    };
    var front = 0, back = 0, holes = 0, fp = 0, bp = 0;
    for (var h = 1; h <= 18; h++){
      var v = val(h);
      if (v !== null){ holes++; if (h <= 9) front += v; else back += v; }
      var p = Number(pars[h - 1]) || 0;
      if (h <= 9) fp += p; else bp += p;
    }
    var total = (front || back) ? front + back : null;
    var parTot = (fp || bp) ? fp + bp : 0;
    if (total === null && d.score !== null && d.score !== undefined) total = Number(d.score);
    var diff = (total !== null && parTot) ? (total - parTot) : null;
    var cell = function(h){
      var v = val(h);
      var cls = 'hole' + (v === null ? ' is-empty' : '');
      return '<td class="' + cls + '">' + (v === null ? '·' : v) + '</td>';
    };
    var parCell = function(h){
      var p = Number(pars[h - 1]) || 0;
      return '<td class="par">' + (p || '·') + '</td>';
    };
    var row = function(label, from, to, fn){
      var s = '<tr><td class="lbl">' + label + '</td>';
      for (var i = from; i <= to; i++) s += fn(i);
      return s;
    };
    var html = '<div class="lb-det__in">';
    html += '<div class="lb-det__hd">' +
      '<b>' + aesc(d.member_name || '') + '</b>' +
      (grpGroupLabelOfRow(d) ? '<span class="tag">' + aesc(grpGroupLabelOfRow(d)) + '</span>' : '') +
      '<span>' + aesc(d.course_label || (d.course === 'CD' ? 'C·D' : 'A·B')) + ' 구장 · ' +
        aesc(String(d.start_time || '')) + ' · ' + (d.hole_label ? aesc(d.hole_label) + ' 대기조' : ('제 ' + (Number(d.group_no) || 1) + ' 조')) + ' · ' + aesc(d.division || '') + '</span>' +
      '<span>' + aesc(d.stage_label || (d.stage === 'final' ? '결선' : '예선')) + ' ' + aesc(d.day_label || '') + '</span>' +
      '<span class="src">입력 출처 ' + aesc(LB_SRC[d.score_src] || d.score_src || '—') + '</span>' +
      (d.qualified ? '<span class="src">결선 진출</span>' : '') +
      (d.holes_done ? '<span class="src">' + Number(d.holes_done) + '/18홀 입력</span>' : '') +
      '</div>';
    html += '<table class="lb-holes"><colgroup><col style="width:52px">' +
      '<col span="9"><col style="width:46px"><col span="9"><col style="width:46px"><col style="width:52px"><col style="width:48px"></colgroup><thead>';
    html += '<tr><th class="hh">홀</th>';
    for (var i1 = 1; i1 <= 9; i1++) html += '<th class="hh">' + i1 + '</th>';
    html += '<th class="hh">전반</th>';
    for (var i2 = 10; i2 <= 18; i2++) html += '<th class="hh">' + i2 + '</th>';
    html += '<th class="hh">후반</th><th class="hh">총타</th><th class="hh">±파</th></tr></thead><tbody>';
    html += row('PAR', 1, 9, parCell) + '<td class="sub">' + fp + '</td>';
    for (var i3 = 10; i3 <= 18; i3++) html += parCell(i3);
    html += '<td class="sub">' + bp + '</td><td class="sum">' + parTot + '</td><td class="sub">—</td></tr>';
    html += row('타수', 1, 9, cell) + '<td class="sub">' + (front || '·') + '</td>';
    for (var i4 = 10; i4 <= 18; i4++) html += cell(i4);
    html += '<td class="sub">' + (back || '·') + '</td>' +
      '<td class="sum">' + (total === null ? '—' : total) + '</td>' +
      '<td class="sub' + (diff === null ? '' : (diff < 0 ? ' minus' : (diff > 0 ? ' plus' : ''))) + '">' +
        (diff === null ? '—' : (diff === 0 ? 'E' : (diff > 0 ? '+' + diff : diff))) + '</td></tr>';
    html += '</tbody></table>';
    html += '<div class="lb-det__bc"><b>백카운트(18→1홀)</b> ' +
      (Array.isArray(d.bc) && d.bc.length ? aesc(scBcText(d.bc)) : '—') +
      '<span> · 총타 ' + (total === null ? '—' : total) + '타' + (diff === null ? '' : (diff === 0 ? ' (이븐)' : ' (' + (diff > 0 ? '+' + diff : diff) + '파)')) + '</span>' +
      (d.updated_at ? '<span> · 최근 입력 ' + aesc(String(d.updated_at)) + '</span>' : '') + '</div>';
    html += '</div>';
    return html;
  }
  function lbDetCell(r){
    var key = lbKeyOf(r);
    if (!lb.open[key]) return '<tr class="lb-det" hidden><td colspan="9"></td></tr>';
    var d = lb.det[key];
    var inner = d && d.ok !== false
      ? lbHoleDetailHTML(d)
      : '<div class="lb-det__msg">1~18홀 타수를 불러오는 중… <span>(잠시 후 다시 눌러 주세요)</span></div>';
    return '<tr class="lb-det"><td colspan="9">' + inner + '</td></tr>';
  }
  /* 혼성부(베스트볼 2인 1팀) — 한 팀 = 한 줄. 두 선수 이름을 합쳐 보여 줍니다. */
  function lbCollateTeams(rows){
    var out = [], map = {};
    rows.forEach(function(r){
      if (!grpIsBestBall(r.division)){ out.push(r); return; }
      var team = Number(r.slot) <= 2 ? 1 : 2;
      var k = [r.stage, r.round_no, r.day_label, r.division, r.course, r.start_time, r.group_no, team].join('|');
      if (!map[k]){
        map[k] = Object.assign({}, r, { team_no: team, team_names: String(r.member_name || '') });
        out.push(map[k]);
      } else if (String(r.member_name || '') && map[k].team_names.indexOf(String(r.member_name)) < 0){
        map[k].team_names += (map[k].team_names ? ' · ' : '') + String(r.member_name);
      }
    });
    out.forEach(function(r){ if (r.team_names) r.member_name = r.team_names; });
    return out;
  }
  function lbRender(){
    var box = $('#lbBoard');
    if (!box) return;
    box.hidden = !lb.on;
    if (!lb.on){
      if (lb.modal) lbModalClose();
      return;
    }
    lbSyncFilters();
    var summary = $('#lbMeta');
    if (summary){
      summary.innerHTML = '<span class="lb-live"><i></i>LIVE</span>' +
        (lb.data.tournament_name ? '<b>' + aesc(lb.data.tournament_name) + '</b>' : '') +
        '<span>' + (lb.name || lb.group || lb.div !== 'all' || lb.day !== 'all' || lb.stage !== 'all'
          ? '조건 검색 ' + lb.rows.length + '명'
          : '전체 ' + lb.rows.length + '명') + '</span>' +
        '<span>갱신 ' + aesc(lb.at || '—') + '</span>';
    }
    var list = lbCollateTeams(lb.rows.slice());
    list.sort(scCompare);
    var tbl = $('#lbTable');
    if (!tbl) return;
    if (!list.length){ tbl.innerHTML = lbEmptyHTML(); return; }
    var prevKey = '', rank = 0, pos = 0;
    var body = list.map(function(r){
      var st = scState(r), total = scTotalOf(r);
      var key = st !== 2 ? '' : (total + '|' + scBackNine(r) + '|' + (scBcOf(r) || []).join(','));
      if (st === 2){ pos++; if (key !== prevKey){ rank = pos; prevKey = key; } }
      var done = Number(r.holes_done) || 0;
      var prog = st === 0 ? '<b class="dnf">불참</b>'
        : (done >= 18 ? '<b class="done">18홀 완료</b>'
        : (done > 0 ? '<b>' + done + '홀 진행</b>' : '<b class="dnf">미완주</b>'));
      var k = lbKeyOf(r);
      var gLabel = grpGroupLabelOfRow(r);
      return '<tr class="lb-row' + (lb.open[k] ? ' is-open' : '') + (st === 2 && rank <= 3 ? ' top' : (st === 2 ? '' : ' out')) + '" data-lb-key="' + aesc(k) + '">' +
        '<td class="rk">' + (st === 2 ? rank : '—') + '</td>' +
        '<td class="nm"><button type="button" class="lb-name" data-lb-key="' + aesc(k) + '">' + aesc(r.member_name || '') + '</button></td>' +
        '<td class="cl">' + aesc(r.member_club || '') + '</td>' +
        '<td class="gr">' + (gLabel ? aesc(gLabel) : '—') + '<small>' + aesc(String(r.course_label || (r.course === 'CD' ? 'C·D' : 'A·B'))) + ' 구장 · ' + (r.hole_label ? aesc(r.hole_label) + ' 대기조' : ('제 ' + (Number(r.group_no) || 1) + '조')) + '</small></td>' +
        '<td class="tm">' + aesc(String(r.start_time || '')) + '<small> · ' + aesc(r.division || '') + '</small></td>' +
        '<td class="pg">' + prog + '</td>' +
        '<td class="sc">' + (total === null ? '—' : total) + '</td>' +
        '<td class="pd">' + (st === 2 && total !== null ? scParDiffText(total - scParTotals(r.course).tot) : '—') + '</td>' +
        '<td class="bc">' + (st === 0 ? '—' : scBcText(scBcOf(r))) + '</td>' +
        '</tr>' + lbDetCell(r);
    }).join('');
    tbl.innerHTML = '<table class="lb-tbl"><colgroup><col style="width:50px"><col><col><col style="width:150px">' +
      '<col style="width:120px"><col style="width:92px"><col style="width:60px"><col style="width:50px"><col style="width:170px"></colgroup>' +
      '<thead><tr><th>순위</th><th>성명</th><th>소속</th><th>그룹 · 조</th><th>타임 · 부문</th><th>진행</th><th>타수</th><th>±파</th><th>백카운트(18→1)</th></tr></thead>' +
      '<tbody>' + body + '</tbody></table>';
  }
  function lbDetailLoad(r){
    var key = lbKeyOf(r);
    return rpc('kronos_grouping_public_holes', {
      p_tournament_name: (lb.data && lb.data.tournament_name) || '',
      p_stage: r.stage === 'final' ? 'final' : 'prelim',
      p_round_no: Number(r.round_no) || 0,
      p_day_label: String(r.day_label || ''),
      p_division: String(r.division || ''),
      p_tee: r.tee === 'pm' ? 'pm' : 'am',
      p_course: r.course === 'CD' ? 'CD' : 'AB',
      p_start_time: String(r.start_time || ''),
      p_group_no: Number(r.group_no) || 1,
      p_slot: Number(r.slot) || 1
    }).then(function(res){
      lb.det[key] = (res.ok && res.data) ? res.data : { ok: false };
      lbRender();
    }).catch(function(){
      lb.det[key] = { ok: false };
      lbRender();
    });
  }
  function lbToggle(key){
    var r = null;
    (lb.rows || []).forEach(function(x){ if (!r && lbKeyOf(x) === key) r = x; });
    if (!r) return;
    if (lb.open[key]){ delete lb.open[key]; lbRender(); return; }
    lb.open[key] = 1;
    delete lb.det[key];
    lbRender();
    lbDetailLoad(r);
  }
  function lbExpandAll(){
    lb.allOpen = !lb.allOpen;
    lb.open = {};
    if (lb.allOpen) (lb.rows || []).forEach(function(r){ lb.open[lbKeyOf(r)] = 1; });
    lbRender();
    if (lb.allOpen) (lb.rows || []).slice(0, 60).forEach(function(r){ lbDetailLoad(r); });
    var b = $('#lbAll');
    if (b){ b.classList.toggle('is-on', lb.allOpen); b.textContent = lb.allOpen ? '↕ 모두 접기' : '↕ 전체 펼치기'; }
  }
  function lbModalOpen(){
    var box = $('#lbBoard'), host = $('#lbModalBody'), m = $('#lbModal'), sc = $('#lbScrim');
    if (!box || !host || !m) return;
    if (!lb.on){ toast('지금은 공개 중인 대회 순위표가 없습니다', '대회 본부가 실시간 순위 공개를 켜면 이곳에 순위가 올라옵니다'); return; }
    host.appendChild(box);
    m.classList.add('on');
    if (sc) sc.classList.add('on');
    m.hidden = false;
    document.body.classList.add('lb-lock');
    lb.modal = true;
    lbRender();
  }
  function lbModalClose(){
    var box = $('#lbBoard'), home = $('#lbHome'), m = $('#lbModal'), sc = $('#lbScrim');
    if (box && home) home.appendChild(box);
    if (m){ m.classList.remove('on'); m.hidden = true; }
    if (sc) sc.classList.remove('on');
    document.body.classList.remove('lb-lock');
    lb.modal = false;
  }
  function lbWire(){
    var tabs = $('#lbTabs');
    if (tabs) tabs.addEventListener('click', function(e){
      var b = e.target && e.target.closest ? e.target.closest('[data-lb-div]') : null;
      if (!b) return;
      lb.div = b.getAttribute('data-lb-div') || 'all';
      lb.open = {};
      lbLoad();
    });
    var st = $('#lbStage');
    if (st) st.addEventListener('change', function(){
      lb.stage = st.value || 'all';
      lb.group = '';
      lb.open = {};
      lbLoad();
    });
    var dy = $('#lbDay');
    if (dy) dy.addEventListener('change', function(){
      lb.day = dy.value || 'all';
      lb.group = '';
      lb.open = {};
      lbLoad();
    });
    var gp = $('#lbGroup');
    if (gp) gp.addEventListener('change', function(){
      lb.group = gp.value || '';
      var g = lbParseGroup(lb.group);
      if (g.stage && lb.stage === 'all') lb.stage = g.stage;
      lb.open = {};
      lbLoad();
    });
    var nm = $('#lbName');
    if (nm){
      var t = null;
      nm.addEventListener('input', function(){
        clearTimeout(t);
        t = setTimeout(function(){ lb.name = String(nm.value || '').trim(); lb.open = {}; lbLoad(); }, 320);
      });
      nm.addEventListener('keydown', function(e){ if (e.key === 'Enter'){ e.preventDefault(); nm.blur(); } });
    }
    var rf = $('#lbRefresh');
    if (rf) rf.addEventListener('click', function(){ lbLoad(); toast('실시간 순위표를 새로 불러왔습니다', '15초마다 자동 갱신됩니다'); });
    var al = $('#lbAll');
    if (al) al.addEventListener('click', lbExpandAll);
    var tbl = $('#lbTable');
    if (tbl) tbl.addEventListener('click', function(e){
      var b = e.target && e.target.closest ? e.target.closest('[data-lb-key]') : null;
      if (!b) return;
      lbToggle(b.getAttribute('data-lb-key'));
    });
    var full = $('#lbFull'), close = $('#lbClose');
    if (full) full.addEventListener('click', lbModalOpen);
    if (close) close.addEventListener('click', lbModalClose);
    var mx = $('#lbModalX'), sc = $('#lbScrim');
    if (mx) mx.addEventListener('click', lbModalClose);
    if (sc) sc.addEventListener('click', lbModalClose);
    var open = $('#lbOpen');
    if (open) open.addEventListener('click', function(){ lbModalOpen(); });
    document.addEventListener('keydown', function(e){
      if (e.key === 'Escape' && lb.modal) lbModalClose();
    });
    document.addEventListener('visibilitychange', function(){ if (!document.hidden) lbLoad(); });
    lbLoad();
    if (lb.timer) clearInterval(lb.timer);
    lb.timer = setInterval(function(){
      if (document.hidden) return;
      if (lb.on || ($('#lbBoard') && !$('#lbBoard').hidden)) lbLoad();
    }, 15000);
  }

  /* ---------------- 관리자 실시간 공개 ON/OFF ---------------- */
  function scLiveToggle(){
    if (!adminHash || !grp.tour){ toast('관리자 로그인이 필요합니다', '대회를 먼저 골라 주세요'); return; }
    var next = !(grp.settings && grp.settings.live_on);
    rpc('kronos_grouping_live_toggle', { p_password: adminHash, p_tournament_name: grp.tour, p_on: next }).then(function(r){
      var d = r.data || {};
      if (r.ok && d.ok){
        grp.settings = Object.assign({}, grp.settings || {}, { live_on: !!d.live_on });
        grp.tone = 'ok';
        grp.msg = d.live_on
          ? '실시간 순위 공개 ON — 크로노스 홈페이지 [실시간 대회 순위표]에 부문별 순위가 15초마다 갱신됩니다.'
          : '실시간 순위 공개 OFF — 홈페이지 순위표가 숨겨졌습니다.';
        toast(d.live_on ? '실시간 순위 공개 ON' : '실시간 순위 공개 OFF', '홈페이지 대회 섹션 순위표');
        renderGrouping();
        lbLoad();
      } else {
        grp.tone = 'bad';
        grp.msg = (r.status === 404 || r.status === 400)
          ? 'DB에 실시간 공개 함수가 없습니다 — add_tournament_grouping.sql 을 다시 실행해 주세요.'
          : '실시간 공개 상태를 바꾸지 못했습니다.';
        renderGrouping();
      }
    }).catch(function(){
      grp.tone = 'bad'; grp.msg = '실시간 공개 상태를 바꾸지 못했습니다.'; renderGrouping();
    });
  }

  /* ---------------- 내보내기 ---------------- */
  window.KronosDB = {
    config: { url: BASE, key: KEY },
    state: state,
    rpc: rpc,
    hashPassword: hashPassword,
    signup: signup,
    login: login,
    updateAddress: updateAddress,
    updateProfile: updateProfile,
    setAvatar: setAvatar,
    adminCheck: adminCheck,
    saveContent: saveContent,
    saveSiteSetting: saveSiteSetting,
    loadContent: loadContent,
    applyMap: applyMap,
    getContent: function(){ return contentMap; },
    getContentSource: function(){ return state.contentSource; },
    setContentHandler: function(fn){
      contentHandler = fn;
      if (contentLoaded) signalContent();
    },
    addContentHandler: function(fn){
      if (typeof fn !== 'function') return;
      contentHandlers.push(fn);
      if (contentLoaded){ try { fn(contentMap, state.contentSource); } catch (e){} }
    },
    adminSecret: function(){ return adminHash; },
    isAdmin: function(){ return adminOn; },
    isEditing: function(){ return adminOn && editOn; },
    adminRole: function(){ return adminRole; },
    isMaster: function(){ return adminOn && isMasterRole(); },
    isStaff: function(){ return adminOn && !isMasterRole(); },
    isOffline: function(){ return state.online === false; }
  };

  /* ======================================================================
     ⛳ 4번째 고객 가치 — 클럽 · 월례회 스마트 조편성 & 스코어카드
        · 총무 1명만 로그인 → 모임 이름·홀수·코스·명단 → 3~4명 조편성 → 인쇄
        · 조장은 카드 QR(?club_score=1&c=모임코드-조번호) + PIN 4자리로 우리 조만 입력
        · 총무는 총타만 숫자로 입력 → 순위 · 백카운트(마지막 코스 합산 → 마지막 홀 역순) · 시상표
        · 40명(10조)까지 무료 · 초과는 관리자 승인 코드 · 관리자 [⛳ 클럽 월례회 이용기록]
     ====================================================================== */
  var CLUB_LIMIT = 40;
  var CLUB_MAX = 200;
  var CLUB_LOCAL = 'kronos_club_local_v1';
  var CLUB_LAST = 'kronos_club_last_v1';
  var CLUB_BASE_URL = 'https://kronosparkgolf.com/?club_score=1&c=';
  var CLUB_IMG_EMBLEM = "assets/img/winged_k_white_gold.png";
  var CLUB_IMG_WORD = "assets/brand/wordmark_gold.png";
  var CLUB_IMG_WORD_NAVY = "assets/brand/wordmark_navy.png";
  var CLUB_LETTERS = 'ABCD';

  /* ---------------- KPPGF 공식 대행 KRONOS · 상담 전화번호 (관리자 수정 가능) ----------------
     기본값 010-3803-1110 · kronos_site_content 의 'kronos.club.agency_phone' 에 저장해
     #club 화면 배너·40명 초과 안내 박스에 즉시 반영합니다. 마스터·직원 모두 수정 가능. */
  var AGENCY_PHONE_KEY = 'kronos.club.agency_phone';
  var AGENCY_PHONE_DEFAULT = '010-3803-1110';
  function agencyPhoneNow(){
    var v = '';
    try {
      var map = contentMapRef();
      if (map && map[AGENCY_PHONE_KEY] != null) v = String(map[AGENCY_PHONE_KEY]);
    } catch (e){}
    if (!v){
      try {
        var ls = JSON.parse(localStorage.getItem(CONTENT_LS) || '{}');
        if (ls && ls[AGENCY_PHONE_KEY] != null) v = String(ls[AGENCY_PHONE_KEY]);
      } catch (e){}
    }
    return prettyTel(v || AGENCY_PHONE_DEFAULT);
  }
  function paintAgencyPhone(){
    var p = agencyPhoneNow(), d = digits(p);
    ['#clubAgencyPhone', '#clubApprovalPhone'].forEach(function(sel){
      var a = $(sel);
      if (!a) return;
      a.textContent = p;
      a.setAttribute('href', 'tel:' + d);
    });
    var inp = $('#clubAgencyPhoneInput');
    if (inp && document.activeElement !== inp) inp.value = p;
  }
  function saveAgencyPhone(){
    var inp = $('#clubAgencyPhoneInput'), msg = $('#clubAgencyPhoneMsg');
    var d = digits(inp ? inp.value : '');
    if (d.length < 9 || d.length > 11){
      if (msg){ msg.className = 'adm-club__msg is-bad'; msg.textContent = '전화번호를 확인해 주세요 — 예: 010-3803-1110'; }
      if (inp) inp.focus();
      return;
    }
    var pretty = prettyTel(d);
    if (inp) inp.value = pretty;
    if (!adminHash){
      if (msg){ msg.className = 'adm-club__msg is-bad'; msg.textContent = '관리자 로그인이 필요합니다.'; }
      return;
    }
    if (msg){ msg.className = 'adm-club__msg'; msg.textContent = '저장 중…'; }
    saveSiteSetting([{ key: AGENCY_PHONE_KEY, value: pretty }]).then(function(res){
      storeSettingLocal(AGENCY_PHONE_KEY, pretty);
      paintAgencyPhone();
      if (res && res.ok){
        if (msg){ msg.className = 'adm-club__msg is-ok'; msg.textContent = '대행 상담 전화번호를 저장했습니다 — 클럽 화면 배너에 바로 반영됩니다.'; }
        toast('대행 상담 전화번호 저장', pretty + ' · 클럽·월례회 화면 배너와 40명 초과 안내에 표시');
        return;
      }
      var why = res && res.missing
        ? 'DB에 설정 저장 함수가 없습니다 — supabase/add_tournament_grouping.sql 을 다시 실행해 주세요. 지금은 이 브라우저에만 저장했습니다.'
        : (res && res.error === 'DENIED' ? '관리자 비밀번호가 거부되어 이 브라우저에만 저장했습니다.'
        : (res && res.offline ? '서버에 연결할 수 없어 이 브라우저에만 저장했습니다.' : '서버에 저장하지 못해 이 브라우저에만 저장했습니다.'));
      if (msg){ msg.className = 'adm-club__msg is-bad'; msg.textContent = why; }
      toast('이 브라우저에 저장했습니다', why);
    });
  }

  var club = {
    meetCode: '', meetName: '', holes: 18, courses: ['A', 'B'], offset: 0, layout: '4f', spare: 0,
    roster: [], groups: [], approval: '', approvalOK: false, holeMode: false, busy: false,
    source: '', msg: '', tone: '', addOpen: false, ent: null,
    panel: '', pinAssign: {}, manAssign: {}, manG: 0, manActive: 1,
    dirty: false, lastSync: 0, rankTab: 'stroke'
  };

  function clubMe(){
    var s = null, m = null;
    try { s = JSON.parse(localStorage.getItem('kronos_session_v1') || 'null'); } catch (e){ s = null; }
    if (!s){ try { s = JSON.parse(sessionStorage.getItem('kronos_session_v1') || 'null'); } catch (e){ s = null; } }
    try { m = JSON.parse(localStorage.getItem('kronos_member_v1') || 'null'); } catch (e){ m = null; }
    var phone = digits((s && (s.phone || s.id)) || (m && m.phone) || '');
    var hash = String((s && s.hash) || (m && m.passwordHash) || '');
    var name = String((s && s.name) || (m && m.name) || '');
    if (phone.length < 10 || hash.length < 8) return null;
    return { phone: phone, hash: hash, name: name };
  }
  /* 모임코드 + 조 → 4자리 PIN — 2026-12-02 보안 패치로 **서버가 난수 발급한 값**만 씁니다.
     (예전에는 모임코드에서 계산돼 코드만 알면 PIN 을 만들 수 있었습니다.)
     서버가 모임 저장·불러오기 응답에 실어 보내 주면 여기에 담아 두고 인쇄에 씁니다. */
  var CLUB_PINS = {};
  function clubPinCacheKey(meetCode, group){
    return String(meetCode == null ? '' : meetCode).toUpperCase().replace(/^\s+|\s+$/g, '') +
           '|' + Math.max(1, Number(group) || 1);
  }
  function clubPinOf(meetCode, group){
    if (!meetCode) return '';
    return CLUB_PINS[clubPinCacheKey(meetCode, group)] || '';
  }
  function clubPinRemember(meetCode, group, pin){
    if (!meetCode || !pin) return;
    CLUB_PINS[clubPinCacheKey(meetCode, group)] = String(pin);
  }
  function clubPinRand(){
    var a = '23456789', s = '';
    for (var i = 0; i < 4; i++) s += a.charAt(Math.floor(Math.random() * a.length));
    return s;
  }
  function clubCodeOf(meetCode, group){
    return String(meetCode || '') + '-' + ('0' + (Number(group) || 1)).slice(-2);
  }
  function clubScoreUrl(code){ return CLUB_BASE_URL + encodeURIComponent(code); }
  function clubRand4(){
    var a = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', s = '';
    for (var i = 0; i < 4; i++) s += a.charAt(Math.floor(Math.random() * a.length));
    return s;
  }
  function clubStartOf(groupNo, offset){
    return ((Math.max(1, Number(groupNo) || 1) - 1 + (Number(offset) || 0)) % 9) + 1;
  }
  function clubHoleDefs(courses){
    var out = [];
    (courses || []).forEach(function(c, bi){
      for (var h = 1; h <= 9; h++) out.push({ key: (bi + 1) + '-' + c + h, course: c, hole: h, block: bi + 1 });
    });
    return out;
  }
  function clubFill(j){ var s = ''; for (var i = 0; i < j; i++) s += '&nbsp;'; return s; }

  /* ---------------- 명단 · 조편성 (3명/4명만) ---------------- */
  /* 참가 명단 — 이름만 적으면 줄바꿈 · 쉼표 · 띄어쓰기 어느 것으로 이어 적어도 한 사람씩 나눕니다.
     · "김철수 박영희 이만수" · "김철수, 박영희, 이만수" · 한 줄에 한 명 — 모두 3명
     · 소속을 함께 남기고 싶으면 "김철수(영진 클럽)" 처럼 괄호에 적습니다 (안 적으면 소속은 빈 값)
     · "1. 김철수" · "1) 김철수" · "① 김철수" · "- 김철수" 같은 번호·머리표는 이름에서 떼어 냅니다. */
  function clubCleanName(s){
    var t = String(s == null ? '' : s).replace(/[\u00a0\u3000]/g, ' ');
    t = t.replace(/[\s\-–—•·*+:]+$/, '');
    t = t.replace(/^[\s\-–—•·*+:]+/, '');
    t = t.replace(/^\d{1,3}\s*[).．、,:]\s*/, '');
    t = t.replace(/^[①-⑳]\s*/, '');
    t = t.replace(/^[\s\-–—•·*+:,]+/, '');
    t = t.replace(/\s*[\(（\[\{].*$/, '');
    t = t.replace(/[\s\-–—•·*+:,.、]+$/, '');
    t = t.replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
    return t.slice(0, 20);
  }
  function clubParseRoster(txt){
    var out = [];
    var raw = String(txt == null ? '' : txt).replace(/[\u00a0\u3000]/g, ' ');
    /* "이름(소속)" 은 먼저 떼어 두었다가 원래 순서 자리에 다시 끼워 넣습니다 */
    var bracketed = [];
    raw = raw.replace(/([^\s,，、;；\t\/|•·\(\)（）\[\]\{\}]+)\s*[\(（]([^\)）]*)[\)）]/g, function(_, nm, cl){
      var n = clubCleanName(nm);
      if (!n) return ' ';
      bracketed.push({
        name: n,
        club: String(cl || '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '').slice(0, 20)
      });
      return ' \u0001' + (bracketed.length - 1) + '\u0001 ';
    });
    /* 남은 글은 줄바꿈 · 쉼표 · 탭 · 세미콜론 · 슬래시 · 가운뎃점 · 띄어쓰기 어느 것으로도 나눕니다 */
    raw.split(/[\s,，、;；\t\/|•·]+/).forEach(function(tok){
      var mark = /^\u0001(\d+)\u0001$/.exec(tok);
      if (mark){
        var p = bracketed[Number(mark[1])];
        if (p) out.push({ name: p.name, club: p.club });
        return;
      }
      var nm = clubCleanName(tok);
      if (!nm) return;
      if (/^\d{1,3}[).．、]?$/.test(nm)) return;   /* 번호만 남은 조각 */
      out.push({ name: nm, club: '' });
    });
    return out;
  }
  /* N명 → [4,4,…,3] (1~2명 조는 절대 만들지 않음) */
  function clubPlan(n){
    if (n < 6) return null;
    var q = Math.floor(n / 4), r = n % 4, out = [], i;
    if (r === 0){ for (i = 0; i < q; i++) out.push(4); }
    else if (r === 3){ for (i = 0; i < q; i++) out.push(4); out.push(3); }
    else if (r === 2){ for (i = 0; i < q - 1; i++) out.push(4); out.push(3); out.push(3); }
    else { for (i = 0; i < q - 2; i++) out.push(4); out.push(3); out.push(3); out.push(3); }
    return out;
  }
  function clubPlanText(n){
    var p = clubPlan(n);
    if (!p) return n ? '최소 6명' : '—';
    var c4 = p.filter(function(x){ return x === 4; }).length;
    var c3 = p.filter(function(x){ return x === 3; }).length;
    var bits = [];
    if (c4) bits.push('4명조 ' + c4 + '개');
    if (c3) bits.push('3명조 ' + c3 + '개');
    return bits.join(' + ') + ' = ' + p.length + '조';
  }
  function clubShuffle(a){
    for (var i = a.length - 1; i > 0; i--){
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* ---------------- 로그인 게이트 ---------------- */
  function clubSyncGate(){
    var me = clubMe();
    var gate = $('#clubGate'), work = $('#clubWork'), score = $('#clubScore');
    if (!gate || !work) return;
    if (me){
      gate.hidden = true;
      work.hidden = false;
      if (score && club.groups.length) score.hidden = false;
      if (!club.groups.length) clubPaintResume();
    } else {
      gate.hidden = false;
      work.hidden = true;
      if (score) score.hidden = true;
    }
  }

  /* ---------------- 결과(조) 그리기 ---------------- */
  function clubStartLabel(groupNo){
    var c = (club.courses && club.courses[0]) || 'A';
    return c + clubStartOf(groupNo, club.offset);
  }
  function clubRenderGroups(){
    var box = $('#clubGroups');
    if (!box) return;
    var empty = $('#clubEmpty'), body = $('#clubResultBody');
    if (!club.groups.length){
      if (empty) empty.hidden = false;
      if (body) body.hidden = true;
      return;
    }
    if (empty) empty.hidden = true;
    if (body) body.hidden = false;
    var n = 0;
    club.groups.forEach(function(g){ n += g.players.length; });
    $('#clubResultName').textContent = club.meetName || '클럽 월례회';
    $('#clubResultMeta').textContent = (club.courses.join('·') + ' 코스 · ' + club.holes + '홀 · ' +
      club.groups.length + '조 · ' + n + '명' + (club.source === 'local' ? ' · 이 브라우저에 저장' : ''));
    $('#clubResultCode').textContent = club.meetCode ? ('모임코드 ' + club.meetCode) : '모임코드 —';
    var html = '';
    club.groups.forEach(function(g){
      var pin = g.pin || clubPinOf(club.meetCode, g.group_no);
      html += '<div class="club-gcard"><div class="club-gcard__hd">' +
        '<span class="club-gcard__no">제 ' + g.group_no + ' 조</span>' +
        '<span class="club-gcard__start">★ ' + aesc(clubStartLabel(g.group_no)) + ' 출발</span>' +
        '<span class="club-gcard__pin">' + aesc(clubCodeOf(club.meetCode, g.group_no)) + ' · PIN ' + aesc(pin) + '</span>' +
        '</div><ol>' + g.players.map(function(p){
          return '<li><i>' + (p.slot || '') + '</i><span>' + aesc(p.name) + '</span>' +
            (p.club ? '<small>' + aesc(p.club) + '</small>' : '') + '</li>';
        }).join('') + '</ol></div>';
    });
    box.innerHTML = html;
  }
  /* 홀수·코스를 바꾸면 조편성 결과는 다시 만들어야 합니다(점수가 없을 때만 비웁니다) */
  function clubSetupChanged(){
    clubBuildCourses();
    clubPanelsSync();
    if (!club.groups.length) return;
    var scored = club.groups.some(function(g){
      return (g.players || []).some(function(p){
        return (p.total !== null && p.total !== undefined) || p.absent || (p.holes && Object.keys(p.holes).length);
      });
    });
    if (scored) return;
    club.groups = [];
    club.meetCode = '';
    clubRenderGroups();
    clubRenderScore();
    var err = $('#clubErr');
    if (err) err.textContent = '모임 설정이 바뀌었습니다 — 명단을 확인하고 조편성을 다시 실행해 주세요.';
  }

  function clubPaintResume(){
    var bar = $('#clubResume');
    if (!bar) return;
    var last = null;
    try { last = JSON.parse(localStorage.getItem(CLUB_LAST) || 'null'); } catch (e){ last = null; }
    if (last && last.code && last.name && !club.groups.length){
      bar.hidden = false;
      $('#clubResumeName').textContent = String(last.name) + ' (' + String(last.code) + ')';
    } else {
      bar.hidden = true;
    }
  }

  /* ---------------- 모임 저장 (DB 우선 · 오프라인/미설치 시 이 브라우저) ---------------- */
  function clubLocalAll(){
    try { return JSON.parse(localStorage.getItem(CLUB_LOCAL) || '{}') || {}; } catch (e){ return {}; }
  }
  function clubLocalPut(obj){
    var all = clubLocalAll();
    all[obj.meetCode] = obj;
    try { localStorage.setItem(CLUB_LOCAL, JSON.stringify(all)); } catch (e){}
  }
  function clubLocalGet(code){
    var all = clubLocalAll();
    return all[String(code || '').toUpperCase()] || null;
  }
  function clubRemember(){
    try {
      localStorage.setItem(CLUB_LAST, JSON.stringify({ code: club.meetCode, name: club.meetName, holes: club.holes }));
    } catch (e){}
  }
  function clubUsageLog(action){
    var me = clubMe();
    if (!me || !club.meetName) return;
    var n = 0;
    club.groups.forEach(function(g){ n += (g.players || []).length; });
    rpc('kronos_club_usage_log', {
      p_phone: me.phone, p_hash: me.hash, p_meet_name: club.meetName, p_meet_code: club.meetCode || '',
      p_players: n, p_holes: club.holes, p_courses: club.courses.join('·'),
      p_layout: club.layout, p_action: action || 'group'
    }).catch(function(){});
  }
  function clubSaveMeet(){
    var me = clubMe();
    if (!me) return Promise.resolve({ ok: false, code: 'NO_LOGIN' });
    var payload = {
      meet_code: club.meetCode || '',
      meet_name: club.meetName,
      hole_count: club.holes,
      courses: club.courses,
      start_offset: club.offset,
      layout: club.layout,
      groups: club.groups.map(function(g){
        return { group_no: g.group_no, players: g.players.map(function(p){ return { name: p.name, club: p.club }; }) };
      })
    };
    var finishLocal = function(){
      if (!club.meetCode) club.meetCode = 'KR' + clubRand4();
      club.source = 'local';
      club.groups.forEach(function(g){
        if (!g.pin) g.pin = clubPinRand();
        clubPinRemember(club.meetCode, g.group_no, g.pin);
      });
      clubLocalPut({
        meetCode: club.meetCode, meetName: club.meetName, holes: club.holes, courses: club.courses,
        offset: club.offset, groups: club.groups.map(function(g){
          return { group_no: g.group_no, pin: g.pin || '', players: g.players.map(function(p){
            return { slot: p.slot, name: p.name, club: p.club, total: p.total, holes: p.holes,
                     absent: !!(p.absent), day_added: !!(p.day_added) };
          }) };
        })
      });
      clubRemember();
      return { ok: true, local: true };
    };
    return rpc('kronos_club_meet_save', {
      p_phone: me.phone, p_hash: me.hash, p_meet: payload, p_approval_code: club.approval || ''
    }).then(function(r){
      var d = r.data || {};
      if (r.ok && d.ok){
        club.meetCode = String(d.meet_code || '');
        club.source = 'db';
        (d.groups || []).forEach(function(x){
          clubPinRemember(club.meetCode, Number(x.group_no) || 0, x.pin);
        });
        club.groups.forEach(function(g){ g.pin = clubPinOf(club.meetCode, g.group_no) || g.pin || ''; });
        clubRemember();
        return { ok: true };
      }
      if (r.offline || r.status === 404 || r.status === 400 && /PGRST202/.test(JSON.stringify(d))) return finishLocal();
      if (d.error === 'APPROVAL_REQUIRED') return { ok: false, code: 'APPROVAL' };
      if (d.error === 'NOT_FOUND') return { ok: false, code: 'NOT_FOUND' };
      return { ok: false, code: d.error || ('HTTP ' + (r.status || 0)) };
    }).catch(function(){ return finishLocal(); });
  }

  /* ---------------- 조편성 방식 3가지 (전체 랜덤 · 지정+랜덤 · 수동) ---------------- */
  function clubPanelRoster(){ return clubParseRoster(($('#clubRoster') || {}).value); }
  function clubPanelsSync(){
    var pin = $('#clubPinPanel'), man = $('#clubManualPanel');
    if (pin && !pin.hidden) clubPinRender();
    if (man && !man.hidden) clubManRender();
  }
  function clubOpenPanel(which){
    club.panel = which || '';
    var pin = $('#clubPinPanel'), man = $('#clubManualPanel');
    if (pin) pin.hidden = club.panel !== 'pin';
    if (man) man.hidden = club.panel !== 'manual';
    if (club.panel === 'pin') clubPinRender();
    if (club.panel === 'manual') clubManRender();
    [['#clubDraw', ''], ['#clubModePin', 'pin'], ['#clubModeManual', 'manual']].forEach(function(p){
      var b = $(p[0]);
      if (!b) return;
      var on = club.panel === p[1];
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var err = $('#clubErr');
    if (err) err.textContent = '';
  }

  /* --- 지정(고정) 선수 → 조별 4칸 --- */
  function clubPinByGroup(){
    var out = {};
    Object.keys(club.pinAssign || {}).forEach(function(k){
      var arr = (club.pinAssign[k] || []).slice(0, 4);
      while (arr.length < 4) arr.push(null);
      var has = arr.some(function(x){ return x !== null && x !== undefined; });
      if (has) out[Number(k)] = arr;
    });
    return out;
  }
  function clubPinTotal(pins){
    var t = 0;
    Object.keys(pins || {}).forEach(function(k){
      (pins[k] || []).forEach(function(x){ if (x !== null && x !== undefined) t++; });
    });
    return t;
  }
  function clubPinCountOf(arr){
    var c = 0;
    (arr || []).forEach(function(x){ if (x !== null && x !== undefined) c++; });
    return c;
  }
  /* 고정 인원을 지키면서 3~4명 조로 나눌 수 있는 조 수·조별 인원을 찾는다 */
  function clubPinSizes(n, pins){
    var maxG = 0, total = 0;
    Object.keys(pins || {}).forEach(function(k){
      var c = clubPinCountOf(pins[k]);
      if (c){ maxG = Math.max(maxG, Number(k)); total += c; }
    });
    if (total > n) return { error: 'TOO_MANY' };
    var gMax = Math.floor(n / 3);
    if (maxG > gMax) return { error: 'GROUP_HIGH', max: gMax };
    for (var g = Math.max(Math.ceil(n / 4), maxG, 1); g <= gMax; g++){
      var extra = n - 3 * g;
      var forced = [];
      Object.keys(pins || {}).forEach(function(k){
        if (Number(k) <= g && clubPinCountOf(pins[k]) === 4) forced.push(Number(k));
      });
      if (forced.length > extra) continue;
      var sizes = [], i, free = [];
      for (i = 0; i < g; i++) sizes.push(3);
      forced.forEach(function(gn){ sizes[gn - 1] = 4; });
      for (i = 0; i < g; i++) if (sizes[i] === 3) free.push(i);
      clubShuffle(free);
      var need = extra - forced.length;
      for (i = 0; i < need && i < free.length; i++) sizes[free[i]] = 4;
      return { G: g, sizes: sizes, forced: forced };
    }
    return { error: 'NO_PLAN' };
  }
  function clubPinGroupCount(){
    var n = clubPanelRoster().length;
    var plan = clubPlan(n);
    var base = plan ? plan.length : 2;
    var maxG = 0;
    Object.keys(club.pinAssign || {}).forEach(function(k){
      if (clubPinCountOf(club.pinAssign[k])) maxG = Math.max(maxG, Number(k));
    });
    return Math.max(base, maxG, 1);
  }
  function clubPinRender(){
    var box = $('#clubPinGroups');
    if (!box) return;
    var roster = clubPanelRoster();
    var gcount = clubPinGroupCount();
    var used = {};
    Object.keys(club.pinAssign || {}).forEach(function(k){
      (club.pinAssign[k] || []).forEach(function(v){ if (v !== null && v !== undefined) used[v] = 1; });
    });
    var html = '';
    for (var g = 1; g <= gcount; g++){
      var arr = club.pinAssign[g] || [];
      var cnt = clubPinCountOf(arr);
      html += '<div class="club-pgroup" data-pg="' + g + '">' +
        '<div class="club-pgroup__hd"><span class="club-pgroup__no">제 ' + g + ' 조</span>' +
        '<span class="club-pgroup__cnt">' + cnt + '/4 고정</span></div>';
      for (var s = 0; s < 4; s++){
        var cur = (arr[s] === null || arr[s] === undefined) ? '' : String(arr[s]);
        html += '<select data-pin-g="' + g + '" data-pin-s="' + s + '" aria-label="제 ' + g + ' 조 ' + (s + 1) + '번 자리">' +
          '<option value="">— 비움 —</option>';
        for (var i = 0; i < roster.length; i++){
          if (used[i] && String(i) !== cur) continue;
          html += '<option value="' + i + '"' + (String(i) === cur ? ' selected' : '') + '>' + aesc(roster[i].name) + '</option>';
        }
        html += '</select>';
      }
      html += '</div>';
    }
    box.innerHTML = html;
    var hint = $('#clubPinHint');
    if (hint){
      var pins = clubPinByGroup();
      var sz = clubPinSizes(roster.length, pins);
      hint.className = 'club-panel__hint';
      if (sz.error === 'GROUP_HIGH') hint.textContent = '조 번호가 너무 큽니다 — ' + roster.length + '명은 최대 ' + sz.max + '조입니다.';
      else if (sz.error === 'TOO_MANY') hint.textContent = '지정한 선수가 명단 인원보다 많습니다.';
      else if (sz.error){ hint.className = 'club-panel__hint is-bad'; hint.textContent = '이 지정으로는 3~4명 조를 만들 수 없습니다 — 4명을 채운 조를 줄여 주세요.'; }
      else hint.textContent = roster.length + '명 → ' + sz.G + '조 (' + sz.sizes.join(' · ') + ') · 고정 ' + clubPinTotal(pins) + '명';
    }
  }
  function clubPinOnChange(e){
    var sel = e.target;
    if (!sel || !sel.getAttribute || sel.getAttribute('data-pin-g') === null) return;
    var g = Number(sel.getAttribute('data-pin-g'));
    var s = Number(sel.getAttribute('data-pin-s'));
    var arr = (club.pinAssign[g] || []).slice(0, 4);
    while (arr.length < 4) arr.push(null);
    arr[s] = sel.value === '' ? null : Number(sel.value);
    club.pinAssign[g] = arr;
    clubPinRender();
  }

  /* --- 수동(지정) 조편성 --- */
  function clubManDefaultGroups(){
    var n = clubPanelRoster().length;
    var plan = clubPlan(n);
    return Math.max(2, plan ? plan.length : 2);
  }
  function clubManMembers(){
    var out = {};
    Object.keys(club.manAssign || {}).forEach(function(k){
      var list = (club.manAssign[k] || []).filter(function(x){ return x !== null && x !== undefined; });
      if (list.length) out[Number(k)] = list;
    });
    return out;
  }
  function clubManRender(){
    var pool = $('#clubManPool'), box = $('#clubManGroups');
    if (!pool || !box) return;
    var roster = clubPanelRoster();
    var n = roster.length;
    if (!club.manG) club.manG = clubManDefaultGroups();
    var gcount = Math.max(1, club.manG);
    if (club.manActive > gcount) club.manActive = 1;
    var mem = clubManMembers(), assigned = {}, g, i;
    Object.keys(mem).forEach(function(k){ mem[k].forEach(function(idx){ assigned[idx] = Number(k); }); });
    var ph = '';
    for (i = 0; i < n; i++){
      if (assigned[i] !== undefined) continue;
      var opts = '<option value="">조 선택</option>';
      for (g = 1; g <= gcount; g++) opts += '<option value="' + g + '">' + g + '조</option>';
      ph += '<span class="club-pool__p"><button type="button" data-man-add="' + i + '" title="선택한 조로 넣기">' + aesc(roster[i].name) + '</button>' +
        '<select data-man-to="' + i + '" aria-label="' + aesc(roster[i].name) + ' 조 선택">' + opts + '</select></span>';
    }
    pool.innerHTML = ph || '<span class="club-man-pool__empty">모든 선수를 배정했습니다 — [✅ 수동 조편성 확정]을 눌러 주세요.</span>';
    var gh = '';
    for (g = 1; g <= gcount; g++){
      var list = mem[g] || [];
      gh += '<div class="club-pgroup' + (club.manActive === g ? ' is-active' : '') + '" data-mg="' + g + '">' +
        '<div class="club-pgroup__hd"><span class="club-pgroup__no">제 ' + g + ' 조</span>' +
        '<span class="club-pgroup__cnt' + (list.length < 3 || list.length > 4 ? ' is-bad' : '') + '">' + list.length + '/4</span>' +
        (gcount > 2 ? '<button type="button" class="club-pgroup__x" data-man-delgroup="' + g + '" title="이 조 비우기">×</button>' : '') +
        '</div><ul class="club-pgroup__mem">' +
        (list.length ? list.map(function(idx){
          return '<li>' + aesc((roster[idx] || {}).name || '') +
            '<button type="button" data-man-del="' + g + ':' + idx + '" title="빼기">×</button></li>';
        }).join('') : '<li class="is-empty">선수를 눌러 이 조에 넣기</li>') +
        '</ul></div>';
    }
    box.innerHTML = gh;
    var hint = $('#clubManHint');
    if (hint){
      var miss = n - Object.keys(assigned).length;
      hint.className = 'club-panel__hint' + (miss ? ' is-bad' : '');
      hint.textContent = miss ? ('미배정 ' + miss + '명') : (n + '명 전원 배정 완료');
    }
  }
  function clubManDelIdx(i){
    Object.keys(club.manAssign || {}).forEach(function(k){
      club.manAssign[k] = (club.manAssign[k] || []).filter(function(x){ return x !== i; });
    });
  }
  function clubManAdd(i, g){
    var roster = clubPanelRoster();
    if (i < 0 || i >= roster.length) return;
    g = Number(g) || club.manActive || 1;
    var arr = (club.manAssign[g] || []).filter(function(x){ return x !== null && x !== undefined; });
    if (arr.length >= 4){
      var err = $('#clubErr');
      if (err) err.textContent = '제 ' + g + ' 조는 4명이 가득 찼습니다 — 다른 조를 골라 주세요.';
      return;
    }
    clubManDelIdx(i);
    arr.push(i);
    club.manAssign[g] = arr;
    club.manActive = g;
    clubManRender();
  }
  function clubManClick(e){
    var t = e.target;
    if (!t || !t.closest) return;
    var del = t.closest('[data-man-del]');
    if (del){
      var parts = String(del.getAttribute('data-man-del')).split(':');
      var g = Number(parts[0]), i = Number(parts[1]);
      club.manAssign[g] = (club.manAssign[g] || []).filter(function(x){ return x !== i; });
      clubManRender();
      return;
    }
    var dg = t.closest('[data-man-delgroup]');
    if (dg){
      var gn = Number(dg.getAttribute('data-man-delgroup'));
      club.manAssign[gn] = [];
      if (club.manG > 2) club.manG--;
      clubManRender();
      return;
    }
    var add = t.closest('[data-man-add]');
    if (add){
      clubManAdd(Number(add.getAttribute('data-man-add')), club.manActive);
      return;
    }
    var card = t.closest('[data-mg]');
    if (card && t.tagName !== 'SELECT' && t.tagName !== 'OPTION'){
      club.manActive = Number(card.getAttribute('data-mg'));
      clubManRender();
    }
  }
  function clubManChange(e){
    var sel = e.target;
    if (!sel || !sel.getAttribute || sel.getAttribute('data-man-to') === null) return;
    var i = Number(sel.getAttribute('data-man-to'));
    var g = Number(sel.value);
    if (!g) return;
    clubManAdd(i, g);
  }

  /* ---------------- 조편성 실행 ---------------- */
  function clubGather(){
    var err = $('#clubErr');
    if (err) err.textContent = '';
    var me = clubMe();
    if (!me){ clubSyncGate(); toast('무료 회원 로그인 후 바로 사용할 수 있습니다', '로그인 · 회원가입은 10초면 됩니다'); return false; }
    var name = String(($('#clubMeetName') || {}).value || '').replace(/^\s+|\s+$/g, '');
    if (!name){ if (err) err.textContent = '모임 이름을 넣어 주세요. 예) 영진 클럽 11월 월례회'; var inp = $('#clubMeetName'); if (inp) inp.focus(); return false; }
    club.meetName = name;
    club.holes = Number(($('#clubHoles') || {}).value) || 18;
    club.courses = clubReadCourses();
    club.offset = Number(($('#clubOffset') || {}).value) || 0;
    /* 명단은 이름만 적어도 되고, 소속은 "이름(소속)" 으로 적으면 함께 살립니다 */
    club.roster = clubParseRoster(($('#clubRoster') || {}).value);
    var n = club.roster.length;
    if (n < 6){
      if (err) err.textContent = n
        ? ('지금 ' + n + '명입니다 — 파크골프 규정상 1~2명 조는 만들 수 없어, 최소 6명(3명조 2개)부터 조편성됩니다.')
        : '참가 명단을 입력해 주세요. (줄바꿈, 쉼표, 띄어쓰기 모두 가능)';
      return false;
    }
    if (n > CLUB_MAX){ if (err) err.textContent = '한 번에 ' + CLUB_MAX + '명까지 됩니다. 두 모임으로 나눠 주세요.'; return false; }
    if (n > CLUB_LIMIT && !club.approvalOK){
      var box = $('#clubApprovalBox');
      if (box) box.hidden = false;
      if (err) err.textContent = CLUB_LIMIT + '명을 넘었습니다 — 관리자가 발급한 승인 코드를 넣어 주세요.';
      var ap = $('#clubApproval'); if (ap) ap.focus();
      return false;
    }
    return true;
  }
  function clubCommitGroups(groups, btn){
    club.groups = groups;
    club.meetCode = '';
    club.busy = true;
    var btns = [$('#clubDraw'), $('#clubPinRun'), $('#clubManRun')];
    var saved = [];
    btns.forEach(function(b){ if (b){ saved.push([b, b.innerHTML]); b.disabled = true; } });
    if (btn) btn.innerHTML = '조편성 저장 중…';
    var err = $('#clubErr');
    clubSaveMeet().then(function(res){
      club.busy = false;
      saved.forEach(function(x){ x[0].disabled = false; x[0].innerHTML = x[1]; });
      if (!res.ok){
        if (res.code === 'APPROVAL'){
          var box2 = $('#clubApprovalBox'); if (box2) box2.hidden = false;
          if (err) err.textContent = '승인 코드가 맞지 않거나 사용 횟수를 다 썼습니다. 관리자에게 새 코드를 받아 주세요.';
        } else if (res.code === 'NO_LOGIN'){
          if (err) err.textContent = '로그인 정보가 만료되었습니다. 다시 로그인해 주세요.';
          clubSyncGate();
        } else {
          if (err) err.textContent = '조편성을 저장하지 못했습니다(' + res.code + '). 잠시 후 다시 시도해 주세요.';
        }
        return;
      }
      clubRenderGroups();
      clubRenderScore();
      clubUsageLog('group');
      if (res.local){
        toast('조편성 완료 — 이 브라우저에 저장했습니다', 'DB 연결 없이도 인쇄·집계가 그대로 됩니다 (QR 입력은 같은 기기에서만)');
      } else {
        toast('조편성 완료 — ' + club.groups.length + '조', '모임코드 ' + club.meetCode + ' · 스코어카드 인쇄로 넘어가세요');
      }
    });
  }
  /* ① 전체 랜덤 (기본) */
  function clubDraw(){
    if (club.busy) return;
    if (!clubGather()) return;
    var n = club.roster.length;
    var plan = clubPlan(n);
    if (!plan){ var err = $('#clubErr'); if (err) err.textContent = '조편성을 만들 수 없는 인원입니다.'; return; }
    var list = clubShuffle(club.roster.slice());
    var groups = [], k = 0;
    plan.forEach(function(size, gi){
      var players = [];
      for (var i = 0; i < size; i++){
        var p = list[k++];
        players.push({ slot: i + 1, name: p.name, club: p.club, total: null, holes: {}, absent: false, day_added: false });
      }
      groups.push({ group_no: gi + 1, players: players, pin: '' });
    });
    clubCommitGroups(groups, $('#clubDraw'));
  }
  /* ② 지정 + 랜덤 */
  function clubDrawPinned(){
    if (club.busy) return;
    if (!clubGather()) return;
    var err = $('#clubErr');
    var n = club.roster.length;
    var pins = clubPinByGroup();
    var seen = {}, dup = false, over = false;
    Object.keys(pins).forEach(function(k){
      pins[k].forEach(function(v){
        if (v === null || v === undefined) return;
        if (v >= n) return;
        if (seen[v]) dup = true;
        seen[v] = 1;
      });
      if (clubPinCountOf(pins[k]) > 4) over = true;
    });
    if (dup){ if (err) err.textContent = '같은 선수를 두 조에 넣을 수 없습니다 — 지정을 다시 확인해 주세요.'; return; }
    if (over){ if (err) err.textContent = '한 조에는 4명까지만 지정할 수 있습니다.'; return; }
    var sz = clubPinSizes(n, pins);
    if (sz.error === 'GROUP_HIGH'){
      if (err) err.textContent = '제 ' + (sz.max + 1) + ' 조 이후로는 지정할 수 없습니다 — ' + n + '명은 최대 ' + sz.max + '조입니다.';
      return;
    }
    if (sz.error === 'TOO_MANY'){ if (err) err.textContent = '지정한 선수가 명단 인원보다 많습니다.'; return; }
    if (sz.error){
      if (err) err.textContent = '지정한 인원으로는 3~4명 조를 만들 수 없습니다 — 4명을 채운 지정 조를 줄이거나, 지정을 3명 이하로 줄여 주세요. (1~2명 조는 만들 수 없습니다)';
      return;
    }
    var pool = [], i;
    for (i = 0; i < n; i++) if (!seen[i]) pool.push(i);
    clubShuffle(pool);
    var pi = 0, groups = [], g, s;
    for (g = 1; g <= sz.G; g++){
      var size = sz.sizes[g - 1];
      var slots = [];
      for (s = 0; s < size; s++) slots.push(null);
      var arr = pins[g] || [];
      for (s = 0; s < 4; s++){
        var v = arr[s];
        if (v === null || v === undefined || v >= n) continue;
        var pos = (s < size && slots[s] === null) ? s : slots.indexOf(null);
        if (pos >= 0) slots[pos] = v;
      }
      for (s = 0; s < size; s++){ if (slots[s] === null && pi < pool.length) slots[s] = pool[pi++]; }
      var players = slots.map(function(idx, j){
        var p = club.roster[idx] || { name: '', club: '' };
        return { slot: j + 1, name: p.name, club: p.club, total: null, holes: {}, absent: false, day_added: false };
      });
      groups.push({ group_no: g, players: players, pin: '' });
    }
    clubCommitGroups(groups, $('#clubPinRun'));
  }
  /* ③ 수동(지정) 조편성 확정 */
  function clubDrawManual(){
    if (club.busy) return;
    if (!clubGather()) return;
    var err = $('#clubErr');
    var n = club.roster.length;
    var mem = clubManMembers();
    var seen = {}, nums = [];
    Object.keys(mem).forEach(function(k){
      nums.push(Number(k));
      mem[k].forEach(function(idx){ if (idx < n) seen[idx] = 1; });
    });
    var missing = 0;
    for (var i = 0; i < n; i++) if (!seen[i]) missing++;
    if (missing){ if (err) err.textContent = '아직 조에 넣지 않은 선수가 ' + missing + '명 있습니다 — 모든 선수를 배정해 주세요.'; return; }
    nums.sort(function(a, b){ return a - b; });
    if (nums.length < 2){ if (err) err.textContent = '한 조로는 확정할 수 없습니다 — 3~4명 조 2개 이상으로 나눠 주세요.'; return; }
    var bad = [];
    nums.forEach(function(gn){
      var c = mem[gn].filter(function(x){ return x < n; }).length;
      if (c < 3 || c > 4) bad.push('제 ' + gn + ' 조 ' + c + '명');
    });
    if (bad.length){
      if (err) err.textContent = bad.join(' · ') + ' — 파크골프 규정상 1~2명 조는 만들 수 없고 한 조는 4명까지입니다. 3~4명으로 맞춰 주세요.';
      return;
    }
    var groups = nums.map(function(gn, gi){
      var players = mem[gn].filter(function(x){ return x < n; }).map(function(idx, j){
        var p = club.roster[idx] || { name: '', club: '' };
        return { slot: j + 1, name: p.name, club: p.club, total: null, holes: {}, absent: false, day_added: false };
      });
      return { group_no: gi + 1, players: players, pin: '' };
    });
    clubCommitGroups(groups, $('#clubManRun'));
  }

  function clubReadCourses(){
    var list = $$('#clubCourseSlots select');
    var out = list.map(function(s){ return String(s.value || 'A').toUpperCase(); });
    if (!out.length) out = ['A', 'B'];
    return out;
  }
  function clubBuildCourses(){
    var box = $('#clubCourseSlots');
    if (!box) return;
    var holes = Number(($('#clubHoles') || {}).value) || 18;
    var count = holes / 9;
    var prev = clubReadCourses();
    var html = '';
    for (var i = 0; i < count; i++){
      var def = prev[i] || CLUB_LETTERS.charAt(i % 4);
      html += '<span class="slot"><select data-course="' + i + '" aria-label="' + (i + 1) + '번째 코스">' +
        CLUB_LETTERS.split('').map(function(c){
          return '<option value="' + c + '"' + (c === def ? ' selected' : '') + '>' + c + '</option>';
        }).join('') + '</select><small>' + (i + 1) + '번째</small></span>';
    }
    box.innerHTML = html;
    if (typeof clubPanelsSync === 'function') clubPanelsSync();
    var off = $('#clubOffset');
    if (off){
      var cur = Number(off.value) || 0;
      var first = clubReadCourses()[0] || 'A';
      var opts = '';
      for (var o = 0; o < 9; o++){
        opts += '<option value="' + o + '"' + (o === cur ? ' selected' : '') + '>1조 = ' + first + (o + 1) + '번 홀</option>';
      }
      off.innerHTML = opts;
    }
  }
  function clubPaintCount(){
    var list = clubParseRoster(($('#clubRoster') || {}).value);
    var n = list.length;
    var c = $('#clubCount'), lim = $('#clubLimitNote'), prev = $('#clubGroupPreview');
    if (c) c.textContent = n + '명';
    if (lim){
      lim.className = n > CLUB_LIMIT ? 'hot' : (n >= 6 ? 'ok' : '');
      lim.textContent = n > CLUB_LIMIT ? (CLUB_LIMIT + '명 초과 — 승인 코드 필요') : (CLUB_LIMIT + "명까지 무료");
    }
    if (prev) prev.textContent = n >= 6 ? (clubPlanText(n) + ' (3~4명 조)') : (n ? '6명부터 조편성' : '—');
    var box = $('#clubApprovalBox');
    if (box){
      if (n > CLUB_LIMIT) box.hidden = false;
      else if (!club.approvalOK) box.hidden = true;
    }
  }
  function clubApprovalCheck(){
    var el = $('#clubApproval'), msg = $('#clubApprovalMsg');
    var code = String(($('#clubApproval') || {}).value || '').replace(/\s/g, '').toUpperCase();
    if (!code){ if (msg){ msg.className = 'bad'; msg.textContent = '승인 코드를 입력해 주세요.'; } return; }
    if (msg){ msg.className = ''; msg.textContent = '확인 중…'; }
    rpc('kronos_club_code_check', { p_code: code }).then(function(r){
      var d = r.data || {};
      if (r.ok && d.ok){
        club.approval = code;
        club.approvalOK = true;
        if (msg){
          msg.className = 'ok';
          msg.textContent = '승인 코드 확인 — 이 코드로 최대 ' + (d.max_players || 200) + '명까지 사용할 수 있습니다.' +
            (d.member_phone ? ' (' + d.member_phone + ' 회원 전용)' : ' (공용 코드)') +
            (d.uses_left == null ? ' · 사용 횟수 제한 없음' : ' · 남은 사용 ' + d.uses_left + '회');
        }
        return;
      }
      club.approvalOK = false;
      if (msg){
        msg.className = 'bad';
        msg.textContent = d.error === 'USED_UP' ? '이미 사용 횟수를 다 쓴 코드입니다. 새 코드를 받아 주세요.'
          : (r.offline ? '서버에 연결할 수 없어 코드를 확인하지 못했습니다.' : '코드가 맞지 않습니다. 관리자에게 다시 확인해 주세요.');
      }
    }).catch(function(){
      club.approvalOK = false;
      if (msg){ msg.className = 'bad'; msg.textContent = '코드를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.'; }
    });
  }

  /* ---------------- 스코어카드 인쇄 — A4 4면 반접기(9홀×4면) 한 가지 ---------------- */
  var FF_NAVY = '#14233C', FF_GOLD = '#B38F52', FF_GOLD_L = '#DCC08C';
  /* 글자 폭을 어림해 칸 폭에 맞게 글자 크기를 줄인다 (짧은 이름은 크고 시원하게) */
  function ffFit(text, base, widthMM){
    var t = String(text == null ? '' : text), w = 0, i, ch;
    for (i = 0; i < t.length; i++){
      ch = t.charAt(i);
      w += (/[ -~]/.test(ch) ? 0.56 : 1) * base;
    }
    if (w <= widthMM) return base;
    return Math.max(1.5, base * widthMM / w);
  }
  function clubPrintCss(){
    var NAVY = FF_NAVY, GOLD = FF_GOLD, LINE = '#A9B4C6';
    return '@page{size:A4 portrait;margin:0}' +
      'html,body{margin:0;padding:0;background:#fff;color:' + NAVY + ';' +
      'font-family:"Pretendard Variable","Pretendard",-apple-system,BlinkMacSystemFont,"Malgun Gothic","Apple SD Gothic Neo",sans-serif;' +
      '-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
      '*{box-sizing:border-box;margin:0;padding:0}img{display:block}' +
      '.sheet{position:relative;width:210mm;height:297mm;background:#fff;overflow:hidden;page-break-after:always;break-after:page}' +
      '.sheet:last-child{page-break-after:auto;break-after:auto}' +
      '.kff{position:relative;isolation:isolate;width:210mm;height:297mm;overflow:hidden}' +
      '.kff .ab{position:absolute}' +
      /* 12% 샴페인 골드 날개 K 워터마크 — 표·글씨 위에 multiply (검정 글씨·표 선·QR 은 그대로) */
      '.kff .scwm{position:absolute;pointer-events:none;mix-blend-mode:multiply;z-index:3}' +
      /* 접기 점선 — 1·2·3·4면 표 영역 안에서만 (세로 38~259mm · 가로 7~203mm) */
      '.kff .fold{position:absolute;z-index:5}' +
      '.kff .fold.v{left:104.8mm;top:38mm;width:.4mm;height:221mm;' +
        'background-image:linear-gradient(to bottom,#B7965C 0 .6mm,transparent .6mm 1.75mm);' +
        'background-size:.4mm 1.75mm;background-repeat:repeat-y}' +
      '.kff .fold.h{top:148.3mm;left:7mm;width:196mm;height:.4mm;' +
        'background-image:linear-gradient(to right,#B7965C 0 .6mm,transparent .6mm 1.75mm);' +
        'background-size:1.75mm .4mm;background-repeat:repeat-x}' +
      /* 상단 헤더 — 좌→우로 이어진 네이비 바 (가운데 99~111mm는 비움) */
      '.kff .hdr{background:' + NAVY + ';color:#fff;overflow:hidden}' +
      '.kff .acc{position:absolute;left:0;top:0;bottom:0;width:1.5mm;background:' + GOLD + ';z-index:2}' +
      '.kff .acc.r{left:auto;right:0}' +
      '.kff .hdta,.kff .hdtb{position:absolute;top:0;bottom:0;display:flex;align-items:center;z-index:1}' +
      '.kff .hdta{left:0;width:92mm;padding:3mm 0 3mm 4.6mm}' +
      '.kff .hdtb{right:0;width:92mm;padding:1.2mm 3.6mm 1.2mm 0}' +
      '.kff .htx{flex:1 1 auto;min-width:0}' +
      '.kff .hlogo{flex:0 0 auto;border-radius:50%;background:#fff;border:.4mm solid ' + GOLD + ';' +
        'display:flex;align-items:center;justify-content:center;margin-right:3.6mm}' +
      '.kff .hbrand{display:flex;align-items:center;line-height:1}' +
      '.kff .hsep{display:inline-block;width:.3mm;background:' + GOLD + ';align-self:stretch;margin:0 2mm}' +
      '.kff .heye{color:' + FF_GOLD_L + ';letter-spacing:.3mm;line-height:1;white-space:nowrap}' +
      '.kff .h1{font-weight:700;color:#fff;letter-spacing:.06mm;line-height:1.14;white-space:nowrap;overflow:hidden}' +
      '.kff .h1 .g{color:' + FF_GOLD_L + '}' +
      '.kff .h2{color:#D6DDE9;letter-spacing:.04mm;line-height:1.2;white-space:nowrap;overflow:hidden}' +
      '.kff .h2 .st{color:' + FF_GOLD_L + '}' +
      '.kff .r1{color:' + FF_GOLD_L + ';letter-spacing:.12mm;line-height:1;white-space:nowrap;overflow:hidden}' +
      '.kff .r2{font-weight:700;color:#fff;letter-spacing:.2mm;line-height:1.05;white-space:nowrap}' +
      '.kff .r2 .g{color:' + FF_GOLD_L + '}' +
      '.kff .r2 .lg{font-size:2.4mm;font-weight:400;color:#C6D0DF;letter-spacing:.2mm}' +
      '.kff .r3{color:#D6DDE9;letter-spacing:.05mm;line-height:1;white-space:nowrap;overflow:hidden}' +
      '.kff .r3 .st{color:' + FF_GOLD_L + '}' +
      '.kff .hqr{flex:0 0 auto;background:#fff;border:.4mm solid ' + GOLD + ';border-radius:1.2mm;' +
        'display:flex;flex-direction:column;align-items:center;justify-content:center;padding:.8mm .6mm}' +
      '.kff .hqp{color:' + NAVY + ';font-weight:700;letter-spacing:.1mm;line-height:1}' +
      '.kff .hqp b{color:' + GOLD + '}' +
      '.kff .hqd{color:#5B6779;line-height:1;letter-spacing:.02mm}' +
      /* 헤더 아래 한 줄 안내 */
      /* 한 줄 안내 — 2.7mm 한 줄(nowrap). 작은 글씨로 줄바꿈·글리프 뭉침이 생기지 않게 크기·자간을 고정 */
      '.kff .hnote{color:#5B6779;letter-spacing:0;line-height:1;white-space:nowrap;display:flex;align-items:center}' +
      '.kff .hnote .st{flex:0 0 auto;color:' + GOLD + ';margin-right:1.9mm}' +
      '.kff .hnote b{color:' + NAVY + '}' +
      '.kff .hnote u{text-decoration:none;color:#6B4E1E;font-weight:700}' +
      /* 9홀 표 */
      '.kff table.kt{position:absolute;width:95mm;border-collapse:collapse;table-layout:fixed}' +
      '.kff table.kt th,.kff table.kt td{border:.26mm solid ' + LINE + ';padding:0;overflow:hidden;line-height:1}' +
      '.kff table.kt tr.kbar th{background:' + NAVY + ';color:#fff;font-weight:700;border-color:' + NAVY + ';' +
        'border-bottom:.3mm solid #46536A;letter-spacing:.1mm;text-align:left}' +
      /* 한 줄 머리 — 통합 코스 칸(A코스) · 홀 1~9 · 소계 · 누계(총합)가 같은 높이에 큼직하게 */
      '.kff table.kt tr.kbar th{text-align:center;line-height:1;letter-spacing:.04mm}' +
      '.kff table.kt tr.kbar th.crs{vertical-align:middle;letter-spacing:.06mm;font-weight:700}' +
      '.kff table.kt tr.kbar th.crs .cn{display:block;line-height:1;white-space:nowrap}' +
      '.kff table.kt tr.kbar th.crs .cn i{font-style:normal;color:' + FF_GOLD_L + '}' +
      '.kff table.kt tr.kbar th.crs .cn em{font-style:normal;font-size:.58em;color:#C3CEDD;letter-spacing:.02mm}' +
      '.kff table.kt tr.kbar th.hh{font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:.02mm}' +
      '.kff table.kt tr.kbar th.sub{background:' + GOLD + ';border-color:' + GOLD + ';font-weight:700;letter-spacing:.04mm}' +
      '.kff table.kt tr.kbar th.hl{background:#E9D5A8;color:' + NAVY + ';border:.45mm solid #8E7038;padding:0;line-height:1}' +
      '.kff table.kt tr.kbar th.hl .hn{display:block;font-weight:700}' +
      '.kff table.kt tr.kbar th.hl .hs{display:block;font-weight:700;color:#6B4E1E;line-height:1;margin-top:.25mm}' +
      '.kff table.kt tr.khd th{background:' + NAVY + ';color:#fff;font-weight:700;text-align:center;' +
        'border-color:' + NAVY + ';line-height:1}' +
      '.kff table.kt tr.khd th.pl{text-align:left;padding-left:2.2mm;letter-spacing:.06mm;color:#E4E9F1}' +
      '.kff table.kt tr.khd th.sub{background:' + GOLD + ';border-color:' + GOLD + ';letter-spacing:.04mm}' +
      '.kff table.kt tr.khd th.hl{background:#E9D5A8;color:' + NAVY + ';border:.45mm solid #8E7038;padding:0;line-height:1}' +
      '.kff table.kt tr.khd th.hl .hn{display:block;font-weight:700}' +
      '.kff table.kt tr.khd th.hl .hs{display:block;font-weight:700;color:#6B4E1E;line-height:1}' +
      '.kff table.kt tr.kpar th{background:#EDEFF4;color:' + NAVY + ';text-align:center;font-weight:700;border-top:.45mm solid #46536A}' +
      '.kff table.kt tr.kpar th.pl{text-align:left;padding-left:2.2mm;color:#5B6779;letter-spacing:.12mm}' +
      '.kff table.kt tr.kpar th.pl b{font-weight:400;color:#98A2B3}' +
      '.kff table.kt tr.kpar th.ph{background:#F6F3EA}' +
      '.kff table.kt tr.kpar th.sub{background:#F1E7D3;color:#8A6E3C}' +
      '.kff table.kt tr.kpar th.hl{background:#F4E3BE;border-left:.8mm solid #8E7038;border-right:.8mm solid #8E7038}' +
      '.kff table.kt td.hc{position:relative;background:#fff}' +
      '.kff table.kt td.hc .tw{position:absolute;left:0;right:0;top:0;height:37%;display:flex;align-items:center;' +
        'justify-content:center;color:#C7D0DF;line-height:1;background:#F5F7FB;border-bottom:.22mm solid #BFC7D4}' +
      '.kff table.kt td.hc .nb{position:absolute;left:0;right:0;top:37%;bottom:0;background:#fff}' +
      '.kff table.kt td.hc.hl{border-left:.8mm solid #8E7038;border-right:.8mm solid #8E7038}' +
      '.kff table.kt td.hc.hl .tw{color:#D3B98A;background:#F2E4C4;border-bottom:.22mm solid #A9834B}' +
      '.kff table.kt td.hc.hl .nb{background:#F7E5BE}' +
      '.kff table.kt td.sub{background:#FAF6EC}' +
      '.kff table.kt td.sub2{background:#F7F1E3}' +
      '.kff table.kt td.pl{position:relative;padding:0}' +
      '.kff table.kt td.pl .row{position:absolute;left:1.3mm;right:1.3mm;top:50%;transform:translateY(-50%);' +
        'display:flex;flex-direction:column;align-items:center}' +
      '.kff table.kt td.pl .cap{display:block;line-height:1.08;text-align:center;white-space:nowrap;overflow:hidden;letter-spacing:.04mm}' +
      /* 서명칸 */
      '.kff .sig{position:absolute;border:.3mm solid #C0C8D6;background:#fff}' +
      '.kff .sig .gt{position:absolute;left:0;top:0;bottom:0;width:1.1mm;background:' + GOLD + '}' +
      '.kff .sig .sn{position:absolute;color:' + NAVY + ';font-weight:700;letter-spacing:.08mm;white-space:nowrap;overflow:hidden}' +
      '.kff .sig .sb{position:absolute;color:#5B6779;letter-spacing:.04mm}' +
      '.kff .sig .en{position:absolute;right:2.2mm;color:#AEB7C6;letter-spacing:.28mm}' +
      '.kff .sig .ln{position:absolute;left:2.4mm;right:2.4mm;border-bottom:.28mm solid #D3DAE4}' +
      /* 크레디트 */
      '.kff .cred{display:flex;align-items:center;justify-content:flex-end;color:#5B6779;white-space:nowrap}' +
      '.kff .cred .k{color:' + GOLD + ';font-weight:700;margin-right:1.6mm}' +
      '.kff .cred .bar{width:.25mm;height:2.4mm;background:#D3DAE4;margin:0 2mm}' +
      '.kff .cred .kw{color:' + NAVY + ';letter-spacing:.3mm;font-weight:700}' +
      scCcCssKt();
  }

  /* 9홀 표 1면 — 4면이 같은 규격, 코스가 없으면 공란 표 */
  function clubFFFace(o){
    var holes = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    var tail2 = o.isLast ? '총합' : '누계';
    var cols = '<colgroup><col style="width:21mm">' +
      holes.map(function(){ return '<col style="width:5.889mm">'; }).join('') +
      '<col style="width:10mm"><col style="width:11mm"></colgroup>';
    var ccs = (o.used && scCc(o.letter)) ? ' cc' + String(o.letter).toUpperCase() : '';
    /* 한 줄 머리 — 통합 코스 칸(‘A코스’) + 홀 1~9 + 소계 · 누계(총합). 모임·조는 상단 헤더에만 적습니다. */
    var crsFs = ffFit(o.letter + '코스' + (o.tag || ''), 7.0, 18.4).toFixed(2);
    var head = '<tr class="kbar' + ccs + '" style="height:16mm">' +
      '<th class="crs">' +
        (o.used
          ? '<span class="cn" style="font-size:' + crsFs + 'mm"><i>' + aesc(o.letter) + '</i>코스' +
            (o.tag ? '<em>' + aesc(o.tag) + '</em>' : '') + '</span>'
          : '') + '</th>' +
      holes.map(function(h){
        return h === o.start
          ? '<th class="hh hl"><span class="hn" style="font-size:5.4mm">' + h + '</span>' +
            '<span class="hs" style="font-size:2.3mm">★</span></th>'
          : '<th class="hh" style="font-size:5.4mm">' + h + '</th>';
      }).join('') +
      '<th class="sub" style="font-size:3.6mm">소계</th>' +
      '<th class="sub" style="font-size:' + (tail2.length > 1 ? '3.4' : '3.6') + 'mm">' + tail2 + '</th></tr>';
    var par = '<tr class="kpar" style="height:8mm"><th class="pl" style="font-size:2.15mm">PAR <b>수기</b></th>' +
      holes.map(function(h){ return '<th class="' + (h === o.start ? 'hl' : 'ph') + '"></th>'; }).join('') +
      '<th class="sub"></th><th class="sub"></th></tr>';
    var rows = '', i, s;
    for (i = 0; i < 4; i++){
      var p = (o.players || [])[i] || null;
      var nm = o.used ? ((p && p.name) ? p.name : '성명') : '';
      var cell = '';
      if (nm){
        var fs = (p && p.name) ? ffFit(nm, 5.0, 17.4) : 5.0;
        cell = '<div class="row"><span class="cap" style="font-size:' + fs.toFixed(2) + 'mm' +
          ((p && p.name) ? '' : ';color:#93A0B4') + '">' + aesc(nm) + '</span></div>';
      }
      rows += '<tr style="height:20.5mm"><td class="pl">' + cell + '</td>' +
        holes.map(function(h){
          return '<td class="hc' + (h === o.start ? ' hl' : '') + '">' +
            '<span class="tw" style="font-size:3.0mm">正</span><span class="nb"></span></td>';
        }).join('') +
        '<td class="sub"></td><td class="sub2"></td></tr>';
    }
    return '<table class="kt" style="left:' + o.x + 'mm;top:' + o.y + 'mm;height:106mm">' +
      cols + head + par + rows + '</table>';
  }

  /* 서명칸 4개 — 상단 헤더와 대칭 높이, 조편성된 선수 이름 + 사인 공란 */
  function clubFFSig(g){
    var xs = [7, 55.8, 108, 156.8], i, html = '';
    for (i = 0; i < 4; i++){
      var p = (g.players || [])[i] || null;
      var nm = (p && p.name) ? p.name : '성명';
      html += '<div class="sig ab" data-slot="' + (i + 1) + '" data-field="name" style="left:' + xs[i] +
        'mm;top:264.5mm;width:46.2mm;height:23mm">' +
        '<span class="gt"></span>' +
        '<span class="sn" style="left:3.4mm;top:2.9mm;font-size:' + ffFit(nm, 3.2, 35).toFixed(2) + 'mm">' + aesc(nm) + '</span>' +
        '<span class="sb" style="left:3.5mm;top:8.5mm;font-size:1.65mm">본인 서명</span>' +
        '<span class="en" style="top:2.8mm;font-size:1.45mm">SIGN</span>' +
        '<span class="ln" style="bottom:5.2mm"></span></div>';
    }
    return html;
  }

  /* A4 1장 = 1조 (210×297mm · 4면) */
  function clubFFCard(g, ctx){
    var players = g.players || [];
    var gno = g.group_no;
    var code = clubCodeOf(ctx.meetCode, gno);
    var pin = g.pin || clubPinOf(ctx.meetCode, gno);
    var courses = (ctx.courses || []).slice(0, 4);
    var meetName = ctx.meetName || '클럽 월례회';
    var startLabel = (courses[0] || 'A') + clubStartOf(gno, ctx.offset);
    var courseTxt = courses.join(' · ');
    var pos = [[7, 38], [108, 38], [7, 153], [108, 153]];
    /* 12% 샴페인 골드 날개 K 워터마크 — 면(A·B·C·D)마다 표 정중앙에 1개씩 총 4개(폭 72mm) */
    var wms = pos.map(function(q){
      return '<img class="scwm" src="' + aesc(scUrl(SC_IMG_WM)) + '" alt="" ' +
        'style="left:' + (q[0] + 47.5) + 'mm;top:' + (q[1] + 65) + 'mm;width:72mm;transform:translate(-50%,-50%)">';
    }).join('');
    var seen = {}, faces = '', f, c;
    for (f = 0; f < 4; f++){
      c = courses[f] || '';
      if (c) seen[c] = (seen[c] || 0) + 1;
      faces += clubFFFace({
        x: pos[f][0], y: pos[f][1], used: !!c, letter: c,
        tag: (c && seen[c] > 1) ? ('(' + seen[c] + ')') : '',
        isLast: (f === courses.length - 1),
        start: (f === 0) ? clubStartOf(gno, ctx.offset) : null,
        players: players, meetName: meetName, groupNo: gno
      });
    }
    var h1txt = meetName + ' · 제 ' + gno + ' 조' + (g.spare ? ' · 예비' : '');
    var h1fs = ffFit(h1txt, 4.9, 65).toFixed(2);
    var r1fs = ffFit(meetName + ' · ' + ctx.holes + '홀', 2.05, 62).toFixed(2);
    var r3fs = ffFit('★ ' + startLabel + '번 홀 출발 · ' + courseTxt + ' 코스', 2.4, 62).toFixed(2);
    var h2fs = ffFit(courseTxt + ' 코스 (' + ctx.holes + '홀) · ★ ' + startLabel + '번 홀 출발', 2.5, 65).toFixed(2);
    return '<div class="kff">' +
      '<div class="fold v"></div><div class="fold h"></div>' +
      /* 상단 통합 헤더 바 */
      '<div class="hdr ab" style="left:7mm;top:9mm;width:196mm;height:24mm">' +
        '<span class="acc"></span><span class="acc r"></span>' +
        '<div class="hdta">' +
          '<div class="hlogo" style="width:16.4mm;height:16.4mm">' +
            '<img src="' + aesc(scUrl(CLUB_IMG_EMBLEM)) + '" style="width:12.8mm" alt="">' +
          '</div>' +
          '<div class="htx">' +
            '<div class="hbrand" style="height:3.4mm">' +
              '<img src="' + aesc(scUrl(CLUB_IMG_WORD)) + '" style="height:3.4mm" alt="KRONOS">' +
              '<span class="hsep"></span><span class="heye" style="font-size:1.55mm">CLUB SCORECARD</span>' +
            '</div>' +
            '<div class="h1" style="font-size:' + h1fs + 'mm;margin-top:1.7mm">' + aesc(meetName) +
              ' <span class="g">· 제 ' + gno + ' 조' + (g.spare ? ' · 예비' : '') + '</span></div>' +
            '<div class="h2" style="font-size:' + h2fs + 'mm;margin-top:1.2mm">' + aesc(courseTxt) +
              ' 코스 (' + ctx.holes + '홀) &nbsp;·&nbsp; <span class="st">★ ' + aesc(startLabel) + '번 홀 출발</span></div>' +
          '</div>' +
        '</div>' +
        '<div class="hdtb">' +
          '<div class="htx">' +
            '<div class="r1" style="font-size:' + r1fs + 'mm">' + aesc(meetName) + ' &nbsp;·&nbsp; ' + ctx.holes + '홀</div>' +
            '<div class="r2" style="font-size:4.8mm;margin-top:1.5mm">제 <span class="g">' + gno +
              '</span> 조 <span class="lg">GROUP ' + gno + '</span></div>' +
            '<div class="r3" style="font-size:' + r3fs + 'mm;margin-top:1.4mm"><span class="st">★</span> ' +
              aesc(startLabel) + '번 홀 출발 &nbsp;·&nbsp; ' + aesc(courseTxt) + ' 코스</div>' +
          '</div>' +
          '<div class="hqr" style="width:23.6mm;height:21.2mm">' +
            '<div>' + scQr(clubScoreUrl(code), 15 * SC_PX) + '</div>' +
            '<div class="hqp" style="font-size:2.0mm;margin-top:.9mm">PIN <b>' + aesc(pin) + '</b></div>' +
            '<div class="hqd" style="font-size:1.35mm;margin-top:.45mm">QR로 스마트 스코어</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      /* 헤더 아래 한 줄 안내 */
      '<div class="hnote ab" style="left:7mm;top:33.9mm;width:95mm;font-size:2.7mm">' +
        '<span class="st">★</span>' +
        '<span>타수는 <b>아래 큰 칸</b>에 · 위 <u>正</u> 칸은 보조 체크 · <b>PAR</b>은 구장 <b>홀별</b>로 미리 기입</span>' +
      '</div>' +
      faces +
      wms +
      clubFFSig(g, ctx) +
      '<div class="cred ab" style="left:108mm;width:95mm;top:288.9mm;font-size:1.9mm">' +
        '<span class="k">공식 협력</span> (사)대한프로파크골프연맹' +
        '<span class="bar"></span><span class="kw" style="font-size:1.85mm">KRONOS</span>' +
        '<span style="margin-left:1.6mm;font-size:1.7mm">클럽 월례회 스마트 스코어카드</span>' +
      '</div>' +
    '</div>';
  }

  function clubCtx(){
    return {
      meetName: club.meetName, holes: club.holes, courses: club.courses.slice(),
      offset: club.offset, meetCode: club.meetCode, layout: club.layout
    };
  }
  function clubDocHTML(){
    var ctx = clubCtx();
    var list = club.groups.slice();
    var spare = Number(club.spare) || 0;
    for (var s = 0; s < spare; s++){
      list.push({ group_no: club.groups.length + s + 1, players: [], pin: '', spare: true });
    }
    var pages = list.map(function(g){
      return '<div class="sheet sheet--4f">' + clubFFCard(g, ctx) + '</div>';
    });
    return {
      html: '<!doctype html><html lang="ko"><head><meta charset="utf-8">' + FONT_LINK + '<title>' +
        aesc('KRONOS 스코어카드 · ' + (ctx.meetName || '클럽 월례회')) + '</title><style>' + clubPrintCss() +
        '</style></head><body>' + pages.join('') + '</body></html>',
      pages: pages.length, size: '4f'
    };
  }
  function clubShowDoc(html, pages, title, sub){
    var v = $('#scView'), frame = $('#scFrame');
    if (!v || !frame){ toast('인쇄 화면을 열지 못했습니다', '브라우저를 새로고침한 뒤 다시 시도해 주세요'); return; }
    sc.pages = pages;
    v.hidden = false;
    v.classList.add('on');
    var t = $('#scViewTitle'); if (t) t.textContent = title;
    var sb = $('#scViewSub'); if (sb) sb.textContent = sub;
    var pg = $('#scViewPages'); if (pg) pg.textContent = pages + '장 (A4 세로)';
    var seg = $('#scViewSeg'); if (seg) seg.hidden = true;
    frame.srcdoc = html;
    document.body.classList.add('sc-lock');
    setTimeout(scFit, 60);
    setTimeout(scFit, 420);
  }
  function clubPrint(){
    if (!club.groups.length){ toast('먼저 조편성을 해 주세요', '명단을 넣고 [조편성]을 누르면 인쇄할 수 있습니다'); return; }
    club.layout = '4f';
    club.spare = Number(($('#clubSpare') || {}).value) || 0;
    var doc = clubDocHTML();
    clubShowDoc(doc.html, doc.pages, '🖨️ A4 4면 반접기 · A4 1장 1조',
      [club.meetName, club.courses.join('·') + ' 코스', club.holes + '홀', (club.groups.length + club.spare) + '조'].join(' · '));
    clubUsageLog('print');
  }
  function clubCopyCodes(){
    var lines = ['[KRONOS] ' + club.meetName + ' — 프린터 없이 카톡으로 조장 링크 보내기',
      '모임코드 ' + club.meetCode, ''];
    club.groups.forEach(function(g){
      lines.push('제 ' + g.group_no + ' 조 (' + clubStartLabel(g.group_no) + '번 홀 출발)');
      lines.push('· 링크: ' + clubScoreUrl(clubCodeOf(club.meetCode, g.group_no)));
      lines.push('· PIN: ' + (g.pin || clubPinOf(club.meetCode, g.group_no)));
      lines.push('');
    });
    lines.push('※ 조장님은 로그인 없이 링크를 누르고 PIN 4자리만 넣으면 됩니다.');
    lines.push('※ 우리 조 점수만 넣으면 총무 화면 ④번 순위표로 바로 모입니다.');
    var txt = lines.join('\n');
    var done = function(){ toast('카톡으로 보낼 조장 링크를 복사했습니다', '동호회 단톡방에 그대로 붙여넣으세요'); };
    if (navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(txt).then(done).catch(function(){ clubCopyFallback(txt, done); });
    } else clubCopyFallback(txt, done);
  }
  function clubCopyFallback(txt, done){
    var ta = document.createElement('textarea');
    ta.value = txt;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); }
    catch (e){ toast('복사하지 못했습니다', '아래 내용을 길게 눌러 직접 복사해 주세요'); }
    document.body.removeChild(ta);
  }

  /* ---------------- 경기 후 집계 ---------------- */
  function clubTotalOf(p, defs){
    if (p.absent) return null;
    if (p.total !== null && p.total !== undefined && p.total !== ''){
      var n = Number(p.total);
      if (isFinite(n) && n > 0) return n;
      return null;
    }
    if (p.holes){
      var s = 0, any = false;
      defs.forEach(function(d){ var v = Number(p.holes[d.key]); if (v > 0){ s += v; any = true; } });
      return any ? s : null;
    }
    return null;
  }
  function clubBCOf(p, defs){
    var out = [];
    for (var i = defs.length - 1; i >= 0; i--){
      var v = Number((p.holes || {})[defs[i].key]);
      out.push(v > 0 ? v : 0);
    }
    return out;
  }
  /* 코스(9홀 블록)별 합산 — 27홀은 [A,B,C] · 36홀은 [A,B,C,D] 순서 */
  function clubCourseSums(p, defs){
    var sums = {}, blocks = [];
    defs.forEach(function(d){
      if (sums[d.block] === undefined){ sums[d.block] = 0; blocks.push(d.block); }
      var v = Number((p.holes || {})[d.key]);
      if (v > 0) sums[d.block] += v;
    });
    return blocks.sort(function(a, b){ return a - b; }).map(function(b){ return sums[b] || 0; });
  }
  function clubStateOf(p, defs){
    var t = clubTotalOf(p, defs);
    if (p.absent || t === null || t <= 0) return 0;
    if (p.holes){
      var n = 0;
      defs.forEach(function(d){ if (Number(p.holes[d.key]) > 0) n++; });
      if (n > 0 && n < defs.length) return 1;
    }
    return 2;
  }
  /* KPPGF 규정집 제20조 백카운트 정렬 (27·36홀 클럽 월례회)
     ① 총타 오름차순
     ② 마지막 코스 합산 → 직전 코스 합산 … (36홀 D→C→B→A, 27홀 C→B→A)
     ③ 그래도 동타면 마지막 코스 9번 홀부터 첫 홀까지 역순 */
  function clubCompareRows(a, b){
    if (a.state !== b.state) return b.state - a.state;
    if (a.state === 0) return String(a.name).localeCompare(String(b.name));
    if (a.total !== b.total) return (a.total || 0) - (b.total || 0);
    var ca = a.csum || [], cb = b.csum || [];
    for (var k = ca.length - 1; k >= 0; k--){
      if ((ca[k] || 0) !== (cb[k] || 0)) return (ca[k] || 0) - (cb[k] || 0);
    }
    for (var i = 0; i < 9; i++) if ((a.bc[i] || 0) !== (b.bc[i] || 0)) return (a.bc[i] || 0) - (b.bc[i] || 0);
    return String(a.name).localeCompare(String(b.name));
  }
  function clubRank(){
    var defs = clubHoleDefs(club.courses);
    var rows = [];
    club.groups.forEach(function(g){
      (g.players || []).forEach(function(p){
        rows.push({
          group_no: g.group_no, slot: p.slot, name: p.name || '', club: p.club || '',
          total: clubTotalOf(p, defs), state: clubStateOf(p, defs), bc: clubBCOf(p, defs),
          csum: clubCourseSums(p, defs), day_added: !!p.day_added, p: p
        });
      });
    });
    /* KPPGF 규정집 제20조 백카운트 (27·36홀 클럽 월례회)
       ① 총타 오름차순
       ② 마지막 코스 합산 → 직전 코스 합산 … (36홀 D→C→B→A, 27홀 C→B→A)
       ③ 그래도 동타면 마지막 코스 9번 홀부터 첫 홀까지 역순 */
    rows.sort(clubCompareRows);
    var rank = 0, pos = 0, prev = '';
    rows.forEach(function(r){
      if (r.state === 2){
        pos++;
        var key = r.total + '|' + (r.csum || []).join(',') + '|' + (r.bc || []).slice(0, 9).join(',');
        if (key !== prev){ rank = pos; prev = key; }
        r.rank = rank;
      } else r.rank = null;
    });
    return rows;
  }

  /* ---------------- ✨ 신페리오(New Peoria) 순위 ----------------
     18홀 = 12홀 · 27홀 = 18홀 · 36홀 = 24홀(9홀 코스마다 6홀)을 히든홀로 뽑습니다.
     핸디캡 = round((히든홀 타수 합계 × 1.5 − 기준 PAR) × 0.8, 1)
     네트   = 총타 − 핸디캡 → 네트 낮은 순, 동타면 총타 → KPPGF 제20조 백카운트
     🔒 공정성을 위해 히든홀은 모임코드 하나에 붙여 딱 1회만 확정되며
        다시 뽑기·초기화 버튼을 두지 않습니다(총무도 바꿀 수 없음). */
  function clubNpHash(str){
    var s = String(str == null ? '' : str), h = 2166136261, i;
    for (i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function clubNpRng(seed){
    var a = seed >>> 0;
    return function(){
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  /* 9홀 코스마다 6/9 를 균등하게 뽑아 2/3 히든홀 — 모임코드로 한 번 확정되면 영구 고정 */
  function clubNpHidden(){
    var defs = clubHoleDefs(club.courses);
    var key = ['NP', String(club.meetCode || ''), club.holes, (club.courses || []).join('')].join('|');
    var rnd = clubNpRng(clubNpHash(key));
    var blocks = {}, out = [];
    defs.forEach(function(d){ (blocks[d.block] = blocks[d.block] || []).push(d); });
    Object.keys(blocks).map(Number).sort(function(a, b){ return a - b; }).forEach(function(b){
      var list = blocks[b].slice(), i, j, t;
      for (i = list.length - 1; i > 0; i--){
        j = Math.floor(rnd() * (i + 1));
        t = list[i]; list[i] = list[j]; list[j] = t;
      }
      list.slice(0, Math.max(1, Math.round(list.length * 2 / 3))).forEach(function(d){ out.push(d); });
    });
    out.sort(function(a, b){ return a.block - b.block || a.hole - b.hole; });
    return out;
  }
  /* 기준 PAR — 관리자가 저장한 구장별 PAR(기본 66타)을 9홀 코스 단위로 나눕니다 */
  function clubNpParOf(course, hole){
    var c = String(course || 'A').toUpperCase();
    var arr = (c === 'C' || c === 'D') ? scParsOf('CD') : scParsOf('AB');
    var back = (c === 'B' || c === 'D');
    var h = Math.max(1, Math.min(9, Number(hole) || 1));
    return arr[(back ? 9 : 0) + h - 1];
  }
  function clubNpParTotal(){
    var t = 0;
    clubHoleDefs(club.courses).forEach(function(d){ t += clubNpParOf(d.course, d.hole); });
    return t;
  }
  /* 홀별 타수가 코스 전체에 채워졌을 때만 신페리오 계산 — 총타만 있으면 계산 불가 */
  function clubNpHolesFull(p){
    var defs = clubHoleDefs(club.courses), n = 0;
    defs.forEach(function(d){ if (p.holes && Number(p.holes[d.key]) > 0) n++; });
    return n === defs.length;
  }
  function clubNpRows(){
    var defs = clubHoleDefs(club.courses);
    var hidden = clubNpHidden();
    var par = clubNpParTotal();
    var rows = [];
    club.groups.forEach(function(g){
      (g.players || []).forEach(function(p){
        var total = clubTotalOf(p, defs);
        var r = {
          group_no: g.group_no, slot: p.slot, name: p.name || '', club: p.club || '',
          total: total, bc: clubBCOf(p, defs), csum: clubCourseSums(p, defs),
          day_added: !!p.day_added, p: p, hcap: null, net: null, hiddenSum: null, rank: null
        };
        if (p.absent || total === null || total <= 0) r.state = 0;
        else if (!clubNpHolesFull(p)) r.state = 1;
        else {
          r.state = 2;
          var hs = 0;
          hidden.forEach(function(d){ hs += Number(p.holes[d.key]) || 0; });
          r.hiddenSum = hs;
          r.hcap = Math.round((hs * 1.5 - par) * 0.8 * 10) / 10;
          r.net = Math.round((total - r.hcap) * 10) / 10;
        }
        rows.push(r);
      });
    });
    rows.sort(function(a, b){
      if (a.state !== b.state) return b.state - a.state;
      if (a.state !== 2) return String(a.name).localeCompare(String(b.name));
      if (a.net !== b.net) return a.net - b.net;
      if (a.total !== b.total) return (a.total || 0) - (b.total || 0);
      var ca = a.csum || [], cb = b.csum || [], k;
      for (k = ca.length - 1; k >= 0; k--) if ((ca[k] || 0) !== (cb[k] || 0)) return (ca[k] || 0) - (cb[k] || 0);
      for (k = 0; k < 9; k++) if ((a.bc[k] || 0) !== (b.bc[k] || 0)) return (a.bc[k] || 0) - (b.bc[k] || 0);
      return String(a.name).localeCompare(String(b.name));
    });
    var rank = 0, pos = 0, prev = '';
    rows.forEach(function(r){
      if (r.state !== 2) return;
      pos++;
      var key = r.net + '|' + r.total;
      if (key !== prev){ rank = pos; prev = key; }
      r.rank = rank;
    });
    var ties = {};
    rows.forEach(function(r){ if (r.state === 2) ties[r.rank] = (ties[r.rank] || 0) + 1; });
    rows.forEach(function(r){ if (r.state === 2) r.tie = ties[r.rank] > 1; });
    return rows;
  }
  function clubNpHiddenHTML(){
    var hidden = clubNpHidden(), all = clubHoleDefs(club.courses);
    var chips = hidden.map(function(d){
      return '<span class="club-np-hole"><i>' + aesc(d.course) + '</i>' + d.hole + '</span>';
    }).join('');
    return '<b>✨ 히든홀 ' + hidden.length + '/' + all.length + '</b>' + chips +
      '<span class="np-hint">시상식 발표용</span>' +
      '<span class="np-lock">🔒 공정한 시상을 위해 신페리오 히든홀은 모임당 1회만 자동 확정되며 재추첨할 수 없습니다.</span>';
  }
  function clubNpTableHTML(rows){
    var html = '<table><thead><tr><th style="width:44px">순위</th><th>성명</th><th>소속</th><th style="width:48px">조</th>' +
      '<th style="width:60px">총타<br />(Gross)</th><th style="width:64px">핸디캡</th><th style="width:64px">네트<br />(Net)</th>' +
      '<th style="width:132px">상태</th></tr></thead><tbody>';
    rows.forEach(function(r){
      var cls = r.state === 2 && r.rank <= 3 ? ' class="top"' : (r.state === 2 ? '' : ' class="out"');
      var tag;
      if (r.state === 2) tag = (r.rank <= 3 || r.tie)
        ? '<span class="tag win">' + (r.tie ? '공동 ' : '') + (r.rank === 1 ? '우승' : r.rank + '위') + '</span>'
        : '계산 완료';
      else if (r.state === 1) tag = '<span class="tag need">홀별 타수 필요(총타만 입력)</span>';
      else tag = '<span class="tag dnf">불참 · 순위 외</span>';
      html += '<tr' + cls + '><td><b>' + (r.state === 2 ? r.rank : '—') + '</b></td>' +
        '<td class="nm">' + aesc(r.name) + (r.day_added ? ' <small style="color:#8C6F33">추가</small>' : '') + '</td>' +
        '<td class="cl">' + aesc(r.club || '—') + '</td><td>' + r.group_no + '</td>' +
        '<td><b>' + (r.total === null ? '—' : r.total) + '</b></td>' +
        '<td class="np-hcap">' + (r.hcap === null ? '—' : r.hcap.toFixed(1)) + '</td>' +
        '<td class="np-net">' + (r.net === null ? '—' : r.net.toFixed(1)) + '</td>' +
        '<td>' + tag + '</td></tr>';
    });
    html += '</tbody></table>';
    html += '<p class="np-note">핸디캡 = (히든홀 타수 합계 × 1.5 − 기준 PAR ' + clubNpParTotal() + ') × 0.8 (소수 첫째 자리) · 네트 = 총타 − 핸디캡 · 동타면 총타가 낮은 순 → 백카운트 순입니다.<br />' +
      '총타만 입력한 선수는 신페리오 계산이 안 됩니다 — <b>홀별 타수</b>를 넣거나 조장 QR로 받아 주세요.</p>';
    return html;
  }
  function clubPaintRankTabs(){
    $$('#clubRankTabs .club-nptab[data-club-rank-tab]').forEach(function(b){
      var on = b.getAttribute('data-club-rank-tab') === club.rankTab;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }
  function clubHoleInputsHTML(p, defs){
    var perCourse = {};
    defs.forEach(function(d){ (perCourse[d.block] = perCourse[d.block] || []).push(d); });
    var html = '<div class="club-holes__row"><span class="club-holes__who">' + aesc(p.name || '—') + '</span>';
    Object.keys(perCourse).forEach(function(bi){
      html += '<span class="club-holes__blk"><em>' + aesc(perCourse[bi][0].course) + '</em>' +
        perCourse[bi].map(function(d){
          var v = p.holes && p.holes[d.key] != null ? p.holes[d.key] : '';
          var start = Number(bi) === 1 && d.hole === clubStartOf(p.group_no, club.offset);
          return '<input type="text" inputmode="numeric" maxlength="2" data-cl-h="' + aesc(d.key) + '" ' +
            'data-cl-g="' + p.group_no + '" data-cl-p="' + p.slot + '" value="' + aesc(String(v)) + '" ' +
            'class="' + (start ? 'is-start' : '') + '" aria-label="' + aesc(p.name || '') + ' ' + aesc(d.course) + d.hole + '홀" />';
        }).join('') + '</span>';
    });
    html += '<span class="club-holes__sum" data-cl-sum="' + p.group_no + '-' + p.slot + '">합 0</span></div>';
    return html;
  }
  function clubRenderScore(){
    var box = $('#clubScoreBody'), wrap = $('#clubScore');
    if (!box || !wrap) return;
    if (!club.groups.length){ wrap.hidden = true; box.innerHTML = ''; return; }
    wrap.hidden = false;
    var defs = clubHoleDefs(club.courses);
    var html = '';
    club.groups.forEach(function(g){
      html += '<div class="club-sgrp"><div class="club-sgrp__hd">' +
        '<b>제 ' + g.group_no + ' 조</b>' +
        '<span class="qr">QR ' + aesc(clubCodeOf(club.meetCode, g.group_no)) + ' · PIN ' + aesc(g.pin || clubPinOf(club.meetCode, g.group_no)) + '</span>' +
        '<span class="sp">★ ' + aesc(clubStartLabel(g.group_no)) + ' 출발 · ' + g.players.length + '명</span></div>' +
        '<table class="club-sgtbl"><thead><tr><th>선수 (대타는 여기서 수정)</th>' + (club.holeMode ? '<th>홀별</th>' : '') +
        '<th>총타</th><th>불참</th></tr></thead><tbody>';
      g.players.forEach(function(p){
        p.group_no = g.group_no;
        var tot = (p.total === null || p.total === undefined) ? '' : p.total;
        html += '<tr data-g="' + g.group_no + '" data-p="' + p.slot + '"' + (p.absent ? ' class="is-abs"' : '') + '>' +
          '<td class="nm"><input type="text" data-cl-name value="' + aesc(p.name || '') + '" aria-label="이름" />' +
          (p.club ? '<small>' + aesc(p.club) + (p.day_added ? ' · 당일 추가' : '') + '</small>' : (p.day_added ? '<small>당일 추가</small>' : '')) + '</td>' +
          (club.holeMode ? '<td class="ext">' + (p.holes ? Object.keys(p.holes).filter(function(k){ return Number(p.holes[k]) > 0; }).length : 0) + '/' + defs.length + '</td>' : '') +
          '<td class="tot"><input type="text" inputmode="numeric" maxlength="3" data-cl-total value="' + aesc(String(tot)) + '" aria-label="' + aesc(p.name || '') + ' 총타" /></td>' +
          '<td class="abs"><label><input type="checkbox" data-cl-absent' + (p.absent ? ' checked' : '') + ' />불참</label></td>' +
          '</tr>';
      });
      html += '</tbody></table>';
      if (club.holeMode){
        html += '<div class="club-holes">' + g.players.map(function(p){
          p.group_no = g.group_no;
          return clubHoleInputsHTML(p, defs);
        }).join('') + '</div>';
      }
      html += '</div>';
    });
    box.innerHTML = html;
    if (club.holeMode) clubSyncHoleSums();
    clubRenderRank();
    var addSel = $('#clubAddGroup');
    if (addSel){
      addSel.innerHTML = club.groups.map(function(g){
        return '<option value="' + g.group_no + '">제 ' + g.group_no + ' 조에 추가</option>';
      }).join('') + '<option value="new">새 조로 추가</option>';
    }
  }
  function clubSyncHoleSums(){
    var defs = clubHoleDefs(club.courses);
    var sums = {};
    $$('#clubScoreBody input[data-cl-h]').forEach(function(inp){
      var key = inp.getAttribute('data-cl-g') + '-' + inp.getAttribute('data-cl-p');
      var v = Number(String(inp.value || '').replace(/[^0-9]/g, ''));
      if (!sums[key]) sums[key] = { sum: 0, n: 0 };
      if (v > 0){ sums[key].sum += v; sums[key].n++; }
    });
    Object.keys(sums).forEach(function(k){
      var el = document.querySelector('[data-cl-sum="' + k + '"]');
      if (el) el.textContent = '합 ' + sums[k].sum + ' (' + sums[k].n + '/' + defs.length + ')';
    });
  }
  function clubRenderRank(){
    var box = $('#clubRankBox'), body = $('#clubRankBody');
    if (!box || !body) return;
    clubPaintRankTabs();
    if (!club.groups.length){ box.hidden = true; body.innerHTML = ''; return; }
    if (club.rankTab === 'peoria'){
      var nrows = clubNpRows();
      box.hidden = false;
      var hid = $('#clubNpHidden');
      if (hid){ hid.hidden = false; hid.innerHTML = clubNpHiddenHTML(); }
      var t1 = $('#clubRankTitle'), b1 = $('#clubRankNote');
      if (t1) t1.textContent = '✨ 신페리오 네트 순위';
      if (b1) b1.textContent = '네트 오름차순 · 동타는 총타 낮은 순 → 백카운트 순';
      body.innerHTML = clubNpTableHTML(nrows);
      return;
    }
    var hid0 = $('#clubNpHidden');
    if (hid0){ hid0.hidden = true; hid0.innerHTML = ''; }
    var t0 = $('#clubRankTitle'), b0 = $('#clubRankNote');
    if (t0) t0.textContent = '🏆 순위 미리보기';
    if (b0) b0.textContent = '총타 오름차순 · 동타는 마지막 코스 합산 → 앞 코스 합산 → 마지막 홀 역순';
    var rows = clubRank();
    var done = rows.filter(function(r){ return r.state === 2; }).length;
    if (!done && !rows.some(function(r){ return r.state === 0; })){ box.hidden = true; body.innerHTML = ''; return; }
    box.hidden = false;
    var html = '<table><thead><tr><th style="width:44px">순위</th><th>성명</th><th>소속</th><th style="width:48px">조</th>' +
      '<th style="width:52px">총타</th><th>백카운트 (마지막 코스 합산 · 마지막 홀 → 첫 홀)</th><th style="width:96px">상태</th></tr></thead><tbody>';
    rows.forEach(function(r){
      var cls = r.state === 2 && r.rank <= 3 ? ' class="top"' : (r.state === 2 ? '' : ' class="out"');
      var tag = r.state === 2 ? (r.rank <= 3 ? '<span class="tag win">' + (r.rank === 1 ? '우승' : r.rank + '위') + '</span>' : '')
        : '<span class="tag dnf">' + (r.state === 1 ? '미완주' : '불참 · 순위 외') + '</span>';
      html += '<tr' + cls + '><td><b>' + (r.state === 2 ? r.rank : '—') + '</b></td>' +
        '<td class="nm">' + aesc(r.name) + (r.day_added ? ' <small style="color:#8C6F33">추가</small>' : '') + '</td>' +
        '<td class="cl">' + aesc(r.club || '—') + '</td><td>' + r.group_no + '</td>' +
        '<td><b>' + (r.total === null ? '—' : r.total) + '</b></td>' +
        '<td class="bc">' + (r.state === 0 ? '—' : r.bc.join('-')) + '</td>' +
        '<td>' + tag + '</td></tr>';
    });
    html += '</tbody></table>';
    body.innerHTML = html;
  }
  function clubScoreRows(){
    var rows = [];
    club.groups.forEach(function(g){
      (g.players || []).forEach(function(p){
        var holes = null;
        if (p.holes){
          var keys = Object.keys(p.holes);
          if (keys.length) holes = p.holes;
        }
        rows.push({
          group_no: g.group_no, slot: p.slot, name: p.name || '', club: p.club || '',
          total: (p.total === null || p.total === undefined || p.total === '') ? null : Number(p.total),
          holes: holes, absent: !!p.absent, day_added: !!p.day_added
        });
      });
    });
    return rows;
  }
  function clubSaveScores(silent){
    var me = clubMe();
    var msg = $('#clubScoreMsg');
    if (!me){ if (msg){ msg.className = 'club-score__msg bad'; msg.textContent = '로그인 정보가 만료되었습니다.'; } return Promise.resolve(false); }
    if (!club.meetCode){
      if (msg){ msg.className = 'club-score__msg bad'; msg.textContent = '모임코드가 없습니다 — 먼저 조편성을 해 주세요.'; }
      return Promise.resolve(false);
    }
    var rows = clubScoreRows();
    var finish = function(ok, text, bad){
      if (msg){ msg.className = 'club-score__msg' + (bad ? ' bad' : ''); msg.textContent = text; }
      if (ok && !silent) toast(text, '조장 QR 입력분과 합쳐 저장됩니다');
      return ok;
    };
    if (club.source === 'local'){
      var rec = clubLocalGet(club.meetCode);
      if (rec){
        rec.groups = club.groups.map(function(g){
          return { group_no: g.group_no, players: g.players.map(function(p){
            return { slot: p.slot, name: p.name, club: p.club, total: p.total, holes: p.holes, absent: !!p.absent, day_added: !!p.day_added };
          }) };
        });
        clubLocalPut(rec);
      }
      return Promise.resolve(finish(true, '집계를 이 브라우저에 저장했습니다 (' + rows.length + '명).', false));
    }
    return rpc('kronos_club_meet_scores_save', {
      p_meet_code: club.meetCode, p_phone: me.phone, p_hash: me.hash,
      p_rows: rows, p_approval_code: club.approval || ''
    }).then(function(r){
      var d = r.data || {};
      if (r.ok && d.ok){
        club.dirty = false;
        clubUsageLog('score');
        return finish(true, '집계를 저장했습니다 — ' + (d.saved || rows.length) + '명' +
          (d.added ? ' (당일 추가 ' + d.added + '명 포함)' : '') + '.', false);
      }
      if (d.error === 'APPROVAL_REQUIRED'){
        if (msg){ msg.className = 'club-score__msg bad'; msg.textContent = '인원이 40명을 넘었습니다 — 승인 코드를 넣고 [확인]을 눌러 주세요.'; }
        var box = $('#clubApprovalBox'); if (box) box.hidden = false;
        var ap = $('#clubApproval'); if (ap) ap.focus();
        return false;
      }
      if (r.offline) return finish(true, '서버에 연결할 수 없어 이 브라우저에 저장했습니다.', false);
      return finish(false, '저장하지 못했습니다 (' + (d.error || ('HTTP ' + (r.status || 0))) + '). 잠시 후 다시 시도해 주세요.', true);
    }).catch(function(){ return finish(false, '저장하지 못했습니다. 네트워크를 확인해 주세요.', true); });
  }

  /* 조장 QR 입력분을 총무 화면으로 다시 불러오기 (자동/수동) */
  function clubRefreshScores(mode){
    var me = clubMe();
    if (!me || !club.meetCode || club.source !== 'db') return Promise.resolve(false);
    var silent = mode !== 'force';
    return rpc('kronos_club_meet_load', { p_meet_code: club.meetCode, p_phone: me.phone, p_hash: me.hash })
      .then(function(r){
        var d = r.data || {};
        if (!(r.ok && d.ok && Array.isArray(d.players))) return false;
        var map = {};
        d.players.forEach(function(p){ map[p.group_no + ':' + p.slot] = p; });
        var filled = 0;
        club.groups.forEach(function(x){
          (x.players || []).forEach(function(p){
            var s = map[x.group_no + ':' + p.slot];
            if (!s) return;
            var blank = (p.total === null || p.total === undefined) && !(p.holes && Object.keys(p.holes).length > 0) && !p.absent;
            if (silent && !blank) return;
            p.name = s.name || p.name;
            if (s.total !== null && s.total !== undefined){ p.total = s.total; filled++; }
            if (s.holes) p.holes = s.holes;
            p.absent = !!s.absent;
            p.day_added = !!s.day_added;
          });
        });
        club.lastSync = Date.now();
        if (filled){ club.dirty = false; clubRenderScore(); }
        var msg = $('#clubScoreMsg');
        if (!silent){
          if (msg){ msg.className = 'club-score__msg'; msg.textContent = filled
            ? ('조장 입력을 불러와 ' + filled + '명 점수를 합쳤습니다.')
            : '새로 들어온 조장 점수가 없습니다.'; }
          toast(filled ? ('조장 점수 ' + filled + '명을 불러왔습니다') : '새로 들어온 점수가 없습니다',
                '조장이 QR로 보낸 점수는 자동으로도 계속 합쳐집니다');
        }
        return filled > 0;
      }).catch(function(){ return false; });
  }

  /* ---------------- 순위표 · 시상표 (A4) ---------------- */
  function clubRankCss(){
    return '@page{size:A4 portrait;margin:0}' +
      'html,body{margin:0;padding:0;background:#fff;color:#16243E;font-family:"Pretendard Variable","Pretendard",-apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
      '*{box-sizing:border-box;margin:0;padding:0}img{display:block}' +
      '.sheet{width:210mm;height:297mm;padding:10mm 12mm 8mm;display:flex;flex-direction:column;overflow:hidden;page-break-after:always}' +
      '.sheet:last-child{page-break-after:auto}' +
      '.hd{background:#16243E;color:#fff;display:flex;align-items:center;padding:3mm 4mm;border-radius:1.6mm}' +
      '.hd .t{flex:1;min-width:0}' +
      '.hd h1{font-size:6.2mm;line-height:1.16;letter-spacing:.05mm}' +
      '.hd .sub{font-size:2.5mm;color:#D9C49A;letter-spacing:.22mm;margin-top:.7mm}' +
      '.hd .badge{background:#B4945C;color:#fff;font-weight:700;font-size:2.9mm;padding:1.3mm 3mm;border-radius:1mm;white-space:nowrap}' +
      '.meta{display:flex;gap:2mm;flex-wrap:wrap;margin:2.6mm 0 0;font-size:2.4mm;color:#5B6779}' +
      '.meta span{border:.25mm solid #D4CBAF;border-radius:999px;padding:.5mm 2.2mm}' +
      '.pod{display:flex;gap:3mm;margin:5mm 0 0}' +
      '.pod__c{flex:1 1 0;border:.3mm solid #D4CBAF;border-radius:2mm;padding:2.6mm 3mm;background:#FBF7EE}' +
      '.pod__c.g1{background:#FBF3DF;border-color:#B4945C}' +
      '.pod__c .r{font-size:2.4mm;color:#8A6C22;font-weight:700;letter-spacing:.2mm}' +
      '.pod__c .n{font-size:5mm;font-weight:700;line-height:1.2;margin-top:.6mm}' +
      '.pod__c .c{font-size:2.5mm;color:#7A7361}' +
      '.pod__c .s{font-size:3.6mm;font-weight:700;margin-top:.8mm;font-variant-numeric:tabular-nums}' +
      'h2.sec{display:flex;align-items:center;gap:2.2mm;margin:5mm 0 1.6mm;font-size:3.8mm}' +
      'h2.sec i{font-style:normal;background:#16243E;color:#D9C49A;font-size:2.4mm;letter-spacing:.26mm;padding:.7mm 2mm;border-radius:.7mm}' +
      'h2.sec span{font-size:2.4mm;color:#8B8577;font-weight:400}' +
      'table.rk{width:100%;border-collapse:collapse;table-layout:fixed;font-size:2.9mm}' +
      'table.rk th{background:#F1ECE0;color:#5D4413;font-size:2.3mm;letter-spacing:.06mm;padding:1.5mm 1.2mm;border-bottom:.4mm solid #B4945C;text-align:center}' +
      'table.rk td{padding:1.4mm 1.2mm;border-bottom:.22mm solid #DDE3EC;text-align:center;font-variant-numeric:tabular-nums}' +
      'table.rk td.nm{text-align:left;font-weight:700;font-size:3.3mm;letter-spacing:.08mm}' +
      'table.rk td.cl{text-align:left;color:#5B6779;font-size:2.5mm}' +
      'table.rk td.bc{font-size:1.9mm;color:#7A7361;word-break:break-all;line-height:1.25}' +
      'table.rk tr.top td{background:#FBF3DF}' +
      'table.rk tr.out td{background:#F7F5EF;color:#8B8577}' +
      'table.rk tr.out td.nm{font-weight:400;color:#8B8577}' +
      'table.rk .tag{display:inline-block;font-size:2mm;font-weight:700;padding:.4mm 1.6mm;border-radius:999px;white-space:nowrap}' +
      'table.rk .tag.win{background:#16243E;color:#D9C49A}' +
      'table.rk .tag.dnf{background:#F1ECE0;color:#7A7361}' +
      '.foot{margin-top:auto;border-top:.3mm solid #16243E;padding-top:2mm;display:flex;align-items:flex-start;gap:4mm;font-size:2.1mm;color:#5B6779}' +
      '.foot .note{flex:1 1 auto;min-width:0;line-height:1.55}' +
      '.foot .brand{flex:0 0 auto;margin-left:auto;display:flex;align-items:center;white-space:nowrap}' +
      '.foot .brand b{color:#B4945C;margin-left:1.2mm}' +
      /* ✨ 신페리오 순위표 */
      '.npchips{display:flex;flex-wrap:wrap;gap:1.2mm;align-items:center;margin:3mm 0 0;font-size:2.2mm;color:#5D4413}' +
      '.npchips b{background:#16243E;color:#EADFC6;border-radius:1mm;padding:.8mm 2mm;font-size:2.1mm;letter-spacing:.1mm}' +
      '.npchips span{border:.25mm solid #C8AE7D;border-radius:999px;padding:.5mm 1.8mm;background:#FBF3DF;font-weight:700;font-variant-numeric:tabular-nums}' +
      '.npformula{margin:2.2mm 0 0;font-size:2.15mm;color:#5B6779;line-height:1.5}' +
      '.pod__c .s small{font-weight:400;color:#7A7361}';
  }
  function clubRankDoc(){
    if (club.rankTab === 'peoria') return clubNpRankDoc();
    var rows = clubRank();
    var done = rows.filter(function(r){ return r.state === 2; });
    var out = rows.filter(function(r){ return r.state !== 2; });
    var today = ymdNow();
    var perPage = 30;
    var pagesData = [];
    for (var i = 0; i < Math.max(1, Math.ceil(rows.length / perPage)); i++){
      pagesData.push(rows.slice(i * perPage, (i + 1) * perPage));
    }
    var pages = pagesData.length;
    var html = '';
    pagesData.forEach(function(list, idx){
      var pod = '';
      if (idx === 0 && done.length){
        var medals = ['🥇 우승', '🥈 준우승', '🥉 3위'];
        for (var k = 0; k < 3; k++){
          var r = done[k];
          if (!r) break;
          pod += '<div class="pod__c' + (k === 0 ? ' g1' : '') + '"><div class="r">' + medals[k] + '</div>' +
            '<div class="n">' + aesc(r.name) + '</div><div class="c">' + aesc(r.club || ('제 ' + r.group_no + ' 조')) + '</div>' +
            '<div class="s">' + r.total + '타</div></div>';
        }
        if (pod) pod = '<div class="pod">' + pod + '</div>';
      }
      html += '<div class="sheet">' +
        '<div class="hd"><div class="t"><h1>' + aesc(club.meetName || '클럽 월례회') + '</h1>' +
        '<div class="sub">CLUB MONTHLY RESULT · ' + aesc(club.courses.join(' · ') + ' 코스 · ' + club.holes + '홀 · ' + club.groups.length + '조') + '</div></div>' +
        '<div class="badge">월례회 순위표 · 시상표' + (pages > 1 ? ' ' + (idx + 1) + '/' + pages : '') + '</div></div>' +
        '<div class="meta"><span>' + aesc(club.meetName || '') + '</span><span>총타 오름차순</span>' +
        '<span>동타는 마지막 코스 합산 → 마지막 홀 역순</span><span>완주 ' + done.length + (out.length ? ' · 미완주/불참 ' + out.length : '') + '</span>' +
        '<span>집계 ' + today.slice(0, 4) + '-' + today.slice(4, 6) + '-' + today.slice(6) + '</span>' +
        (club.meetCode ? '<span>모임코드 ' + aesc(club.meetCode) + '</span>' : '') + '</div>' +
        pod +
        '<h2 class="sec"><i>RANKING</i><span>' + rows.length + '명 · 총타 → 백카운트 순' +
        (pages > 1 ? ' · ' + (idx + 1) + '/' + pages + '장' : '') + '</span></h2>' +
        '<table class="rk"><colgroup><col style="width:12mm"><col style="width:34mm"><col style="width:32mm">' +
        '<col style="width:11mm"><col style="width:13mm"><col></colgroup>' +
        '<thead><tr><th>순위</th><th>성명</th><th>소속</th><th>조</th><th>총타</th><th>백카운트 (마지막 코스 합산 · 마지막 홀 → 첫 홀) · 비고</th></tr></thead><tbody>';
      if (!list.length){
        html += '<tr><td colspan="6" style="padding:20mm;color:#8B8577">아직 입력된 타수가 없습니다 — QR 입력 또는 총타 입력 후 다시 인쇄해 주세요.</td></tr>';
      }
      list.forEach(function(r){
        var cls = r.state === 2 && r.rank <= 3 ? ' class="top"' : (r.state === 2 ? '' : ' class="out"');
        var tag = r.state === 2 ? (r.rank <= 3 ? '<span class="tag win">' + (r.rank === 1 ? '우승' : r.rank + '위') + '</span>' : '')
          : '<span class="tag dnf">' + (r.state === 1 ? '미완주' : '불참 · 순위 외') + '</span>';
        html += '<tr' + cls + '><td><b>' + (r.state === 2 ? r.rank : '—') + '</b></td>' +
          '<td class="nm">' + aesc(r.name) + '</td><td class="cl">' + aesc(r.club || '—') + '</td>' +
          '<td>' + r.group_no + '</td><td><b>' + (r.total === null ? '—' : r.total) + '</b></td>' +
          '<td class="bc">' + (r.state === 0 ? '—' : (r.p && r.p.holes && Object.keys(r.p.holes).length ? r.bc.join('-') : '총타만 입력')) + ' ' + tag + (r.day_added ? ' <span class="tag dnf">당일 추가</span>' : '') + '</td></tr>';
      });
      html += '</tbody></table>' +
        '<div class="foot"><span class="note">※ 총타 오름차순, 동타는 <b>마지막 코스 합산 → 그 앞 코스 합산</b> 순으로 비교하고, 그래도 같으면 <b>마지막 코스의 마지막 홀부터</b> 첫 홀까지 역순(백카운트)으로 비교합니다. 불참·미완주는 순위 외로 맨 아래.</span>' +
        '<span class="brand">공식 협력 (사)대한프로파크골프연맹<b>KRONOS</b>' +
        '<img src="' + aesc(scUrl(CLUB_IMG_EMBLEM)) + '" style="height:5mm;margin-left:2mm" alt=""></span></div></div>';
    });
    return {
      html: '<!doctype html><html lang="ko"><head><meta charset="utf-8">' + FONT_LINK + '<title>' +
        aesc('KRONOS 클럽 월례회 순위표 · ' + (club.meetName || '')) + '</title><style>' + clubRankCss() +
        '</style></head><body>' + html + '</body></html>',
      pages: pages, done: done.length
    };
  }
  /* ✨ 신페리오 순위표 · 시상표 (A4) — 총타·핸디캡·네트·히든홀 정보 포함 */
  function clubNpRankDoc(){
    var rows = clubNpRows();
    var done = rows.filter(function(r){ return r.state === 2; });
    var need = rows.filter(function(r){ return r.state === 1; });
    var out = rows.filter(function(r){ return r.state === 0; });
    var hidden = clubNpHidden();
    var par = clubNpParTotal();
    var allHoles = clubHoleDefs(club.courses).length;
    var today = ymdNow();
    var perPage = 30;
    var pagesData = [];
    for (var i = 0; i < Math.max(1, Math.ceil(rows.length / perPage)); i++){
      pagesData.push(rows.slice(i * perPage, (i + 1) * perPage));
    }
    var pages = pagesData.length;
    var chips = hidden.map(function(d){ return '<span>' + aesc(d.course) + d.hole + '</span>'; }).join('');
    var html = '';
    pagesData.forEach(function(list, idx){
      var pod = '';
      if (idx === 0 && done.length){
        var medals = ['🥇 우승', '🥈 준우승', '🥉 3위'];
        for (var k = 0; k < 3; k++){
          var r = done[k];
          if (!r) break;
          pod += '<div class="pod__c' + (k === 0 ? ' g1' : '') + '"><div class="r">' + medals[k] + '</div>' +
            '<div class="n">' + aesc(r.name) + '</div><div class="c">' + aesc(r.club || ('제 ' + r.group_no + ' 조')) + '</div>' +
            '<div class="s">네트 ' + r.net.toFixed(1) + '타 <small>(총타 ' + r.total + ')</small></div></div>';
        }
        if (pod) pod = '<div class="pod">' + pod + '</div>';
      }
      html += '<div class="sheet">' +
        '<div class="hd"><div class="t"><h1>' + aesc(club.meetName || '클럽 월례회') + '</h1>' +
        '<div class="sub">NEW PEORIA RESULT · ' + aesc(club.courses.join(' · ') + ' 코스 · ' + club.holes + '홀 · ' + club.groups.length + '조') + '</div></div>' +
        '<div class="badge">신페리오 순위표 · 시상표' + (pages > 1 ? ' ' + (idx + 1) + '/' + pages : '') + '</div></div>' +
        '<div class="meta"><span>' + aesc(club.meetName || '') + '</span><span>네트 오름차순</span>' +
        '<span>동타는 총타 낮은 순 → 백카운트 순</span><span>기준 PAR ' + par + '</span>' +
        '<span>완주 ' + done.length + (need.length ? ' · 홀별 타수 필요 ' + need.length : '') + (out.length ? ' · 불참 ' + out.length : '') + '</span>' +
        '<span>집계 ' + today.slice(0, 4) + '-' + today.slice(4, 6) + '-' + today.slice(6) + '</span>' +
        (club.meetCode ? '<span>모임코드 ' + aesc(club.meetCode) + '</span>' : '') + '</div>' +
        '<div class="npchips"><b>✨ 히든홀 ' + hidden.length + '/' + allHoles + '</b>' + chips + '</div>' +
        '<p class="npformula">핸디캡 = (히든홀 타수 합계 × 1.5 − 기준 PAR ' + par + ') × 0.8 (소수 첫째 자리) · 네트 = 총타 − 핸디캡<br />' +
        '<b style="color:#8C2F2F">🔒 공정한 시상을 위해 신페리오 히든홀은 모임당 1회만 자동 확정되며 재추첨할 수 없습니다.</b></p>' +
        pod +
        '<h2 class="sec"><i>NET RANKING</i><span>' + rows.length + '명 · 네트 → 총타 → 백카운트 순' +
        (pages > 1 ? ' · ' + (idx + 1) + '/' + pages + '장' : '') + '</span></h2>' +
        '<table class="rk"><colgroup><col style="width:12mm"><col style="width:31mm"><col style="width:27mm">' +
        '<col style="width:10mm"><col style="width:15mm"><col style="width:15mm"><col style="width:15mm"><col></colgroup>' +
        '<thead><tr><th>순위</th><th>성명</th><th>소속</th><th>조</th><th>총타(Gross)</th><th>핸디캡</th><th>네트(Net)</th><th>비고</th></tr></thead><tbody>';
      if (!list.length){
        html += '<tr><td colspan="8" style="padding:20mm;color:#8B8577">아직 입력된 타수가 없습니다 — 홀별 타수를 입력하거나 조장 QR로 받은 뒤 다시 인쇄해 주세요.</td></tr>';
      }
      list.forEach(function(r){
        var cls = r.state === 2 && r.rank <= 3 ? ' class="top"' : (r.state === 2 ? '' : ' class="out"');
        var tag;
        if (r.state === 2) tag = (r.rank <= 3 || r.tie)
          ? '<span class="tag win">' + (r.tie ? '공동 ' : '') + (r.rank === 1 ? '우승' : r.rank + '위') + '</span>' : '';
        else if (r.state === 1) tag = '<span class="tag dnf">홀별 타수 필요(총타만 입력)</span>';
        else tag = '<span class="tag dnf">불참 · 순위 외</span>';
        html += '<tr' + cls + '><td><b>' + (r.state === 2 ? r.rank : '—') + '</b></td>' +
          '<td class="nm">' + aesc(r.name) + '</td><td class="cl">' + aesc(r.club || '—') + '</td>' +
          '<td>' + r.group_no + '</td><td><b>' + (r.total === null ? '—' : r.total) + '</b></td>' +
          '<td>' + (r.hcap === null ? '—' : r.hcap.toFixed(1)) + '</td>' +
          '<td><b>' + (r.net === null ? '—' : r.net.toFixed(1)) + '</b></td>' +
          '<td class="bc">' + tag + (r.day_added ? ' <span class="tag dnf">당일 추가</span>' : '') + '</td></tr>';
      });
      html += '</tbody></table>' +
        '<div class="foot"><span class="note">※ 신페리오 방식 — 9홀 코스마다 6홀씩(18홀 12 · 27홀 18 · 36홀 24)을 <b>히든홀</b>로 뽑아 <b>핸디캡 = (히든홀 타수 합계 × 1.5 − 기준 PAR) × 0.8</b>을 계산하고, <b>네트 = 총타 − 핸디캡</b>으로 순위를 정합니다. 동타는 총타가 낮은 순 → KPPGF 제20조 백카운트 순. 홀별 타수가 없어 총타만 입력한 선수는 순위 외로 표시합니다.</span>' +
        '<span class="brand">공식 협력 (사)대한프로파크골프연맹<b>KRONOS</b>' +
        '<img src="' + aesc(scUrl(CLUB_IMG_EMBLEM)) + '" style="height:5mm;margin-left:2mm" alt=""></span></div></div>';
    });
    return {
      html: '<!doctype html><html lang="ko"><head><meta charset="utf-8">' + FONT_LINK + '<title>' +
        aesc('KRONOS 신페리오 순위표 · ' + (club.meetName || '')) + '</title><style>' + clubRankCss() +
        '</style></head><body>' + html + '</body></html>',
      pages: pages, done: done.length
    };
  }
  function clubRankPrint(){
    var rows = club.rankTab === 'peoria' ? clubNpRows() : clubRank();
    if (!rows.length){ toast('인쇄할 순위가 없습니다', '먼저 조편성을 해 주세요'); return; }
    var doc = clubRankDoc();
    if (club.rankTab === 'peoria'){
      clubShowDoc(doc.html, doc.pages, '✨ 신페리오 순위표 · 시상표',
        [club.meetName, club.courses.join('·') + ' 코스', club.holes + '홀', doc.done + '명 완주', '히든홀 ' + clubNpHidden().length + '개'].join(' · '));
      return;
    }
    clubShowDoc(doc.html, doc.pages, '🏆 월례회 순위표 · 시상표',
      [club.meetName, club.courses.join('·') + ' 코스', club.holes + '홀', doc.done + '명 완주'].join(' · '));
  }
  function clubNpRankText(){
    var rows = clubNpRows();
    var hidden = clubNpHidden();
    var par = clubNpParTotal();
    var lines = ['✨ ' + (club.meetName || '클럽 월례회') + ' — 신페리오 순위 (' + club.courses.join('·') + ' 코스 · ' + club.holes + '홀)'];
    lines.push('히든홀 ' + hidden.length + '개: ' + hidden.map(function(d){ return d.course + d.hole; }).join(', '));
    lines.push('기준 PAR ' + par + ' · 핸디캡 = (히든홀 합계 × 1.5 − PAR) × 0.8 · 네트 = 총타 − 핸디캡');
    lines.push('');
    var done = rows.filter(function(r){ return r.state === 2; });
    var need = rows.filter(function(r){ return r.state === 1; });
    var out = rows.filter(function(r){ return r.state === 0; });
    if (!done.length) lines.push('아직 신페리오로 계산할 수 있는 선수가 없습니다 — 홀별 타수를 입력해 주세요.');
    done.forEach(function(r){
      lines.push(r.rank + '위 ' + r.name + (r.club ? ' (' + r.club + ')' : '') +
        ' — 총타 ' + r.total + ' · 핸디캡 ' + r.hcap.toFixed(1) + ' · 네트 ' + r.net.toFixed(1));
    });
    if (need.length) lines.push('— 홀별 타수 필요(총타만 입력): ' + need.map(function(r){ return r.name; }).join(', '));
    if (out.length) lines.push('— 불참 · 순위 외: ' + out.map(function(r){ return r.name; }).join(', '));
    lines.push('');
    lines.push('KRONOS 클럽 월례회 스마트 스코어카드 · kronosparkgolf.com');
    return lines.join('\n');
  }
  function clubRankText(){
    if (club.rankTab === 'peoria') return clubNpRankText();
    var rows = clubRank();
    var lines = ['🏆 ' + (club.meetName || '클럽 월례회') + ' (' + club.courses.join('·') + ' 코스 · ' + club.holes + '홀)'];
    var done = rows.filter(function(r){ return r.state === 2; });
    var out = rows.filter(function(r){ return r.state !== 2; });
    if (!done.length) lines.push('아직 입력된 타수가 없습니다.');
    done.forEach(function(r){
      lines.push(r.rank + '위 ' + r.name + (r.club ? ' (' + r.club + ')' : '') + ' ' + r.total + '타');
    });
    if (out.length){
      lines.push('— 불참 · 순위 외: ' + out.map(function(r){ return r.name; }).join(', '));
    }
    lines.push('');
    lines.push('KRONOS 클럽 월례회 스마트 스코어카드 · kronosparkgolf.com');
    return lines.join('\n');
  }
  function clubRankCopy(){
    var txt = clubRankText();
    var peoria = club.rankTab === 'peoria';
    var done = function(){ toast(peoria ? '신페리오 순위(히든홀·핸디·네트)를 복사했습니다' : '순위를 복사했습니다', '카톡 대화방에 붙여 넣으세요'); };
    if (navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(txt).then(done).catch(function(){ clubCopyFallback(txt, done); });
    } else clubCopyFallback(txt, done);
  }
  function clubCsvDownload(){
    var peoria = club.rankTab === 'peoria';
    var rows = peoria ? clubNpRows() : clubRank();
    if (!rows.length){ toast('내려받을 순위가 없습니다', '먼저 조편성을 해 주세요'); return; }
    var defs = clubHoleDefs(club.courses);
    var header = ['순위', '성명', '소속', '조', '총타', '상태', '당일추가']
      .concat(peoria ? ['핸디캡', '네트'] : [])
      .concat(defs.map(function(d){ return d.course + d.hole; }));
    var out = rows.map(function(r){
      var state = r.state === 2 ? (peoria ? '신페리오 완주' : '완주')
        : (r.state === 1 ? (peoria ? '홀별 타수 필요(총타만 입력)' : '미완주') : '불참 · 순위 외');
      var holeVals = defs.map(function(d){
        var v = r.p && r.p.holes ? r.p.holes[d.key] : '';
        return (v === null || v === undefined || v === '' || Number(v) <= 0) ? '' : Number(v);
      });
      return [r.state === 2 ? r.rank : '', r.name, r.club, r.group_no + '조',
        r.total === null ? '' : r.total, state, r.day_added ? 'Y' : '']
        .concat(peoria ? [r.hcap === null ? '' : r.hcap, r.net === null ? '' : r.net] : [])
        .concat(holeVals);
    });
    downloadCSV('크로노스_클럽월례회_' + (club.meetName || '순위').replace(/[\\/:*?"<>|\s]/g, '_') + (peoria ? '_신페리오' : '') + '_' + ymdNow() + '.csv', header, out);
    toast('순위 ' + out.length + '명을 엑셀(CSV)로 내려받았습니다', 'UTF-8 BOM 포함 — 엑셀에서 한글이 깨지지 않습니다');
  }

  /* ---------------- 조장 QR 입력 화면 ---------------- */
  function clubEntCodeFromUrl(){
    var q = String(location.search || ''), h = String(location.hash || '');
    var src = /[?&]club_score=1(&|$)/.test(q) ? q : (/(^#|[?&])club_score=1(&|$)/.test(h) ? h : '');
    if (src === '') return null;
    var m = /[?&]c=([A-Za-z0-9%_-]+)/.exec(src);
    return m ? decodeURIComponent(m[1]).toUpperCase() : '';
  }
  function clubEntOpen(){
    var code = clubEntCodeFromUrl();
    if (code === null) return false;
    var el = $('#clubEntry');
    if (!el) return false;
    el.hidden = false;
    document.body.classList.add('sc-mode');
    document.title = 'KRONOS 클럽 조별 스코어';
    club.ent = { code: code, pin: '', data: null, mode: 'holes', unlocked: false, busy: false };
    var head = $('#clubEntHead'), sub = $('#clubEntSub');
    var m = /^([A-Z0-9]{4,12})-([0-9]{1,2})$/.exec(code || '');
    if (!code || !m){
      clubEntMsg('카드의 QR을 다시 찍어 주세요 — 모임코드가 없습니다. (' + (code || '') + ')', 'bad');
      return true;
    }
    if (head){
      head.innerHTML = '<span class="sc-ent__tag">클럽 월례회</span><b>제 ' + Number(m[2]) + ' 조</b>' +
        '<span class="sc-ent__tag">' + m[1] + '</span>';
    }
    if (sub) sub.textContent = '카드에 인쇄된 PIN 4자리를 넣으면 우리 조 점수를 넣을 수 있습니다. 로그인은 필요 없습니다.';
    $('#clubEntCode').textContent = code;
    return true;
  }
  function clubEntMsg(txt, tone){
    var el = $('#clubEntMsg');
    if (!el) return;
    el.textContent = txt || '';
    el.className = 'sc-ent__msg' + (tone ? ' is-' + tone : '');
    el.hidden = !txt;
  }
  function clubEntPaint(){
    var ent = club.ent || {};
    var gate = $('#clubEntGate'), mode = $('#clubEntModeBox'), list = $('#clubEntList'), foot = $('#clubEntFoot');
    if (gate) gate.hidden = !!ent.unlocked;
    if (mode) mode.hidden = !ent.unlocked;
    if (list) list.hidden = !ent.unlocked;
    if (foot) foot.hidden = !ent.unlocked;
  }
  function clubEntLoad(pin){
    var ent = club.ent;
    if (!ent || ent.busy) return;
    ent.busy = true;
    clubEntMsg('조 정보를 불러오는 중…');
    rpc('kronos_club_group_load', { p_code: ent.code, p_pin: pin }).then(function(r){
      ent.busy = false;
      var d = r.data || {};
      if (r.ok && d.ok){
        ent.unlocked = true;
        ent.pin = pin;
        ent.data = d;
        clubEntMsg('');
        clubEntRender();
        clubEntPaint();
        return;
      }
      if (d.error === 'PIN_REQUIRED'){
        var nm = d.meet_name ? ('「' + d.meet_name + '」 ') : '';
        clubEntMsg(nm + 'PIN이 맞지 않습니다. 카드의 조 띠 옆 4자리를 확인해 주세요.', 'bad');
      } else if (d.error === 'MEET_NOT_FOUND'){
        clubEntMsg('이 모임을 찾지 못했습니다 — QR을 다시 찍거나 총무에게 문의해 주세요.', 'bad');
      } else if (d.error === 'INVALID_CODE'){
        clubEntMsg('QR 코드 형식이 올바르지 않습니다. 카드의 QR을 다시 찍어 주세요.', 'bad');
      } else if (r.offline){
        var local = clubLocalGet((/^([A-Z0-9]{4,12})-/.exec(ent.code) || [])[1] || '');
        if (local && ent.pin === clubPinOf(local.meetCode, Number((ent.code.split('-')[1] || 1)))){
          ent.unlocked = true;
          ent.data = clubLocalToPayload(local, Number(ent.code.split('-')[1] || 1));
          clubEntRender(); clubEntPaint(); return;
        }
        clubEntMsg('서버에 연결할 수 없습니다. 현장 와이파이/데이터를 확인해 주세요.', 'bad');
      } else {
        clubEntMsg('조 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.', 'bad');
      }
      clubEntPaint();
    }).catch(function(){
      ent.busy = false;
      clubEntMsg('불러오지 못했습니다. 네트워크를 확인해 주세요.', 'bad');
    });
  }
  function clubLocalToPayload(rec, groupNo){
    var g = null;
    (rec.groups || []).forEach(function(x){ if (Number(x.group_no) === groupNo) g = x; });
    if (!g) return null;
    return {
      ok: true, meet_name: rec.meetName, meet_code: rec.meetCode, hole_count: rec.holes,
      courses: rec.courses, start_offset: rec.offset, group_no: groupNo,
      group_count: (rec.groups || []).length,
      players: g.players.map(function(p){
        return { slot: p.slot, name: p.name, club: p.club, total: p.total, holes: p.holes || null, absent: !!p.absent };
      })
    };
  }
  function clubEntRender(){
    var ent = club.ent || {}, d = ent.data;
    if (!d){
      $('#clubEntList').innerHTML = '<p class="sc-ent__empty">조 정보가 없습니다.</p>';
      return;
    }
    club.courses = (d.courses || ['A', 'B']).slice();
    club.holes = Number(d.hole_count) || club.courses.length * 9;
    club.offset = Number(d.start_offset) || 0;
    var defs = clubHoleDefs(club.courses);
    var startLabel = (club.courses[0] || 'A') + clubStartOf(d.group_no, club.offset);
    $('#clubEntTitle').textContent = d.meet_name || '클럽 월례회';
    $('#clubEntSub').textContent = club.courses.join('·') + ' 코스 · ' + club.holes + '홀 · 제 ' + d.group_no + ' 조 (' +
      (d.group_count || 1) + '조 중) — 이름이 바뀌었으면 이름 칸에서 고치세요.';
    $('#clubEntStart').innerHTML = '<u>★</u><b>' + aesc(startLabel) + '</b>번 홀 출발';
    var perCourse = {};
    defs.forEach(function(h){ (perCourse[h.block] = perCourse[h.block] || []).push(h); });
    var html = '';
    (d.players || []).forEach(function(p){
      var slot = Number(p.slot) || 1;
      html += '<div class="cl-row" data-slot="' + slot + '">' +
        '<div class="cl-row__hd"><span class="no">' + slot + '</span>' +
          '<input type="text" class="nm" data-cl-name value="' + aesc(p.name || '') + '" aria-label="' + slot + '번 선수 이름" />' +
          (p.day_added ? '<small>당일 추가</small>' : '') + '</div>';
      if (ent.mode === 'total'){
        html += '<div class="cl-row__tot"><span>총타</span>' +
          '<input type="text" inputmode="numeric" maxlength="3" data-cl-total value="' +
          (p.total === null || p.total === undefined ? '' : p.total) + '" aria-label="' + slot + '번 선수 총타" /></div>';
      } else {
        Object.keys(perCourse).forEach(function(bi){
          html += '<div class="cl-blk"><b>' + aesc(perCourse[bi][0].course) + '코스 · 1~9홀</b><div class="cl-blk__grid">' +
            perCourse[bi].map(function(h){
              var v = p.holes && p.holes[h.key] != null ? p.holes[h.key] : '';
              var start = Number(bi) === 1 && h.hole === clubStartOf(d.group_no, club.offset);
              return '<label class="cl-hl' + (start ? ' is-start' : '') + '"><span>' + h.hole + '</span>' +
                '<input type="text" inputmode="numeric" maxlength="2" data-cl-h="' + aesc(h.key) + '" value="' + aesc(String(v)) +
                '" aria-label="' + slot + '번 선수 ' + aesc(h.course) + h.hole + '홀" /></label>';
            }).join('') + '</div></div>';
        });
      }
      html += '</div>';
    });
    $('#clubEntList').innerHTML = html || '<p class="sc-ent__empty">이 조에 배정된 선수가 없습니다.</p>';
    $$('#clubEntModeBox button').forEach(function(b){
      b.classList.toggle('on', b.getAttribute('data-cl-ent-mode') === ent.mode);
    });
    clubEntCalc();
  }
  function clubEntCalc(){
    var sumEl = $('#clubEntSum');
    if (!sumEl) return;
    var rows = $$('#clubEntList .cl-row'), t = 0, f = 0;
    rows.forEach(function(row){
      var s = 0, n = 0;
      row.querySelectorAll('input[data-cl-h]').forEach(function(inp){
        var v = Number(String(inp.value || '').replace(/[^0-9]/g, ''));
        if (v > 0){ s += v; n++; }
      });
      var tot = row.querySelector('input[data-cl-total]');
      if (tot){
        var tv = Number(String(tot.value || '').replace(/[^0-9]/g, ''));
        if (tv > 0) s = tv;
      }
      t += s; f += n;
    });
    sumEl.innerHTML = rows.length + '명 · 입력 <b>' + f + '</b>칸 · 합계 <b>' + t + '</b>타';
  }

  function clubEntSave(){
    var ent = club.ent;
    if (!ent || !ent.unlocked || ent.busy) return;
    var rows = [];
    var d = ent.data || {};
    $$('#clubEntList .cl-row').forEach(function(row){
      var slot = Number(row.getAttribute('data-slot')) || 1;
      var nmEl = row.querySelector('input[data-cl-name]');
      var totEl = row.querySelector('input[data-cl-total]');
      var holes = {}, any = false;
      row.querySelectorAll('input[data-cl-h]').forEach(function(inp){
        var k = inp.getAttribute('data-cl-h');
        var v = Number(String(inp.value || '').replace(/[^0-9]/g, ''));
        if (v > 0 && v <= 30){ holes[k] = v; any = true; }
      });
      var total = null;
      if (totEl && String(totEl.value || '').replace(/[^0-9]/g, '') !== '') total = Number(String(totEl.value).replace(/[^0-9]/g, ''));
      else if (any){ total = 0; Object.keys(holes).forEach(function(k){ total += holes[k]; }); }
      var row2 = { slot: slot, name: nmEl ? String(nmEl.value || '').trim() : '' };
      if (total !== null) row2.total = total;
      if (any) row2.holes = holes;
      rows.push(row2);
    });
    if (!rows.length){ clubEntMsg('입력할 선수가 없습니다.', 'bad'); return; }
    var btn = $('#clubEntSave');
    ent.busy = true;
    if (btn){ btn.disabled = true; btn.textContent = '전송 중…'; }
    var done = function(ok, txt){
      ent.busy = false;
      if (btn){ btn.disabled = false; btn.textContent = ok ? '✓ 전송 완료 (다시 보내면 수정)' : '조 점수 다시 전송'; }
      clubEntMsg(txt, ok ? 'ok' : 'bad');
      if (ok){ try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e){} }
    };
    rpc('kronos_club_group_submit', { p_code: ent.code, p_pin: ent.pin, p_rows: rows }).then(function(r){
      var dd = r.data || {};
      if (r.ok && dd.ok){
        if (Array.isArray(dd.players)) ent.data.players = dd.players;
        var keep = ent.mode;
        clubEntRender();
        ent.mode = keep;
        return done(true, '전송 완료 — ' + (dd.saved || rows.length) + '명을 저장했습니다. 총무 화면 순위표에 바로 반영됩니다.');
      }
      if (dd.error === 'PIN_REQUIRED') return done(false, '확인 코드가 만료되었습니다. 새로고침 후 다시 시도해 주세요.');
      if (dd.error === 'MEET_NOT_FOUND') return done(false, '모임을 찾지 못했습니다 — 총무에게 문의해 주세요.');
      if (r.offline){
        var mc2 = (ent.code.split('-')[0] || ''), gn2 = Number(ent.code.split('-')[1] || 1);
        var rec2 = clubLocalGet(mc2);
        if (rec2){
          (rec2.groups || []).forEach(function(g){
            if (Number(g.group_no) !== gn2) return;
            rows.forEach(function(rr){
              g.players.forEach(function(pp){
                if (Number(pp.slot) !== Number(rr.slot)) return;
                if (rr.name) pp.name = rr.name;
                if (rr.total !== undefined) pp.total = rr.total;
                if (rr.holes) pp.holes = rr.holes;
              });
            });
          });
          clubLocalPut(rec2);
          return done(true, '서버에 연결할 수 없어 이 브라우저에 저장했습니다.');
        }
        return done(false, '서버에 연결할 수 없습니다. 현장 데이터·와이파이를 확인해 주세요.');
      }
      return done(false, '저장하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    }).catch(function(){ done(false, '저장하지 못했습니다. 네트워크를 확인해 주세요.'); });
  }

  /* ---------------- 관리자 [⛳ 클럽 월례회 이용기록] ---------------- */
  var clubAdm = { list: null, busy: false, msg: '', issued: null };

  function loadAdmClub(){
    var body = $('#admDataBody');
    if (body) body.innerHTML = '<div class="adm-empty">클럽 월례회 이용기록을 불러오는 중…</div>';
    return rpc('kronos_club_admin_list', { p_password: adminHash }).then(function(r){
      var d = r.data || {};
      if (r.ok && d.ok){
        clubAdm.list = d;
        clubAdm.msg = '';
      } else {
        clubAdm.list = null;
        clubAdm.msg = d.error === 'DENIED'
          ? '<b>DB가 관리자 비밀번호를 거부했습니다.</b> 관리자 모드를 다시 열어 비밀번호를 확인해 주세요.'
          : (r.status === 404
            ? '<b>DB에 클럽 함수가 아직 없습니다.</b> Supabase SQL Editor에서 <code>supabase/add_club_monthly.sql</code>을 한 번 실행하면 이용기록이 쌓입니다.'
            : (r.offline ? '<b>서버에 연결할 수 없습니다.</b> 네트워크를 확인한 뒤 다시 열어 주세요.'
              : '<b>이용기록을 불러오지 못했습니다.</b> 잠시 후 다시 시도해 주세요.'));
      }
      paintAdmChrome();
      renderAdmClub();
    });
  }
  function clubActLabel(a){ return a === 'print' ? '스코어카드 인쇄' : (a === 'score' ? '집계 저장' : '조편성'); }
  /* 인쇄는 이제 A4 4면 반접기 한 가지 — 예전 기록(a4 = A4 1장 1조)도 같은 카드로 표기 */
  function clubLayoutLabel(l){
    if (l === 'a5') return '반절(2조)';
    if (l === 'a6') return '포켓(4조)';
    return '반접기A4';
  }
  function renderAdmClub(){
    var body = $('#admDataBody');
    if (!body) return;
    var d = clubAdm.list;
    var cnt = $('#admDataCount');
    var q = norm(adminData.query).toLowerCase();
    if (!d){
      if (cnt) cnt.textContent = '—';
      body.innerHTML = '<div class="adm-empty">' + (clubAdm.msg || '<b>표시할 이용기록이 없습니다</b>') + '</div>';
      return;
    }
    var events = (d.events || []).filter(function(e){
      return matchQuery(e, ['member_name', 'member_phone', 'meet_name', 'meet_code', 'course_combo'], q);
    });
    if (cnt) cnt.textContent = events.length + '건' + (events.length !== (d.events || []).length ? ' / 전체 ' + (d.events || []).length + '건' : '');
    var codes = d.codes || [];
    var html = '';
    html += '<div class="adm-club">';
    html += '<div class="adm-club__stat">' +
      '<span class="adm-club__chip">이용 기록 <b>' + (d.event_count || 0) + '</b>건</span>' +
      '<span class="adm-club__chip">이번 달 <b>' + (d.month_count || 0) + '</b>건</span>' +
      '<span class="adm-club__chip">모임 <b>' + (d.meet_count || 0) + '</b>개</span>' +
      '<span class="adm-club__chip">누적 참가 <b>' + (d.player_total || 0) + '</b>명</span>' +
      '<span class="adm-club__chip">승인 코드 <b>' + codes.filter(function(c){ return c.active; }).length + '</b>개 사용중</span>' +
      '</div>';
    html += '<div class="adm-club__setting">' +
      '<b>📞 KPPGF 공식 대행 상담 전화번호</b>' +
      '<span>클럽·월례회 화면의 공식 대행 배너와 40명 초과 안내에 표시됩니다. 마스터·직원 모두 수정할 수 있습니다.</span>' +
      '<div class="adm-club__row">' +
        '<label>전화번호<input id="clubAgencyPhoneInput" type="tel" inputmode="tel" maxlength="13" value="' + aesc(agencyPhoneNow()) + '" /></label>' +
        '<button type="button" class="adm-club__go" id="clubAgencyPhoneSave">저장</button>' +
      '</div>' +
      '<p class="adm-club__msg" id="clubAgencyPhoneMsg"></p>' +
      '</div>';
    html += '<div class="adm-club__issue">' +
      '<b>🔓 40명 초과 승인 코드 발급</b>' +
      '<span class="adm-club__hint">참가 40명을 넘는 모임을 열어 주는 코드입니다. 회원을 지정하면 그 회원만, 비우면 공용 코드가 됩니다.</span>' +
      '<div class="adm-club__row">' +
        '<label>회원 연락처<input id="clubAdmPhone" type="tel" inputmode="tel" maxlength="13" placeholder="비우면 공용" /></label>' +
        '<label>메모<input id="clubAdmLabel" type="text" maxlength="40" placeholder="예: 영진 클럽 12월 대회" /></label>' +
        '<label>최대 인원<input id="clubAdmMax" type="text" inputmode="numeric" maxlength="3" value="120" /></label>' +
        '<label>사용 횟수<input id="clubAdmUses" type="text" inputmode="numeric" maxlength="3" value="1" /></label>' +
        '<button type="button" class="adm-club__go" id="clubAdmIssue">코드 발급</button>' +
      '</div>' +
      '<p class="adm-club__msg' + (clubAdm.msg && clubAdm.msg.tone ? ' is-' + clubAdm.msg.tone : '') + '" id="clubAdmMsg">' + (clubAdm.msg && clubAdm.msg.text ? aesc(clubAdm.msg.text) : '') + '</p>' +
      '<div class="adm-club__issued" id="clubAdmIssued"' + (clubAdm.issued ? '' : ' hidden') + '>' +
        (clubAdm.issued
          ? ('발급 코드 <b>' + aesc(clubAdm.issued.code) + '</b> · 최대 ' + (clubAdm.issued.max_players || 0) + '명 · ' +
             (clubAdm.issued.max_uses == null ? '무제한' : clubAdm.issued.max_uses + '회') + ' · ' +
             (clubAdm.issued.member_phone ? aesc(fmtTel(clubAdm.issued.member_phone)) + ' 회원 전용' : '공용') +
             ' <button type="button" class="adm-club__copy" data-club-copy="' + aesc(clubAdm.issued.code) + '">코드 복사</button>' +
             '<span class="adm-club__hint">회원에게 코드를 알려 주세요. 회원은 조편성 화면의 [40명 초과 승인 코드] 칸에 넣고 [확인]을 누르면 됩니다.</span>')
          : '') +
      '</div>' +
      '</div>';
    html += '<h4 class="adm-club__h">발급한 승인 코드 (' + codes.length + ')</h4>';
    html += codes.length
      ? '<table class="adm-table adm-table--clubcodes"><thead><tr><th>코드</th><th>대상 회원</th><th>메모</th><th>최대 인원</th><th>사용</th><th>상태</th><th>발급일</th><th></th></tr></thead><tbody>' +
        codes.map(function(c){
          var uses = (c.max_uses == null ? '무제한' : c.used_count + ' / ' + c.max_uses);
          return '<tr>' +
            '<td><b style="letter-spacing:.08em">' + aesc(c.code) + '</b></td>' +
            '<td>' + (c.member_phone ? aesc(fmtTel(c.member_phone)) : '<span style="color:#55606F">공용</span>') + '</td>' +
            '<td class="wrap">' + aesc(c.label || '—') + '</td>' +
            '<td>' + (c.max_players || 0) + '명</td>' +
            '<td>' + uses + '</td>' +
            '<td>' + (c.active ? '<span class="st">사용 가능</span>' : '<span class="st st--cancel">해제됨</span>') + '</td>' +
            '<td>' + aesc(admDate(c.created_at, true)) + '</td>' +
            '<td>' + (c.active ? '<button type="button" class="adm-pay__btn" data-club-revoke="' + aesc(c.code) + '">해제</button>' : '—') + '</td>' +
            '</tr>';
        }).join('') + '</tbody></table>'
      : '<div class="adm-empty" style="padding:14px">아직 발급한 코드가 없습니다.</div>';
    html += '<h4 class="adm-club__h">이용기록 (' + events.length + ')</h4>';
    html += events.length
      ? '<table class="adm-table adm-table--club"><thead><tr><th>일시</th><th>회원</th><th>연락처</th><th>모임명</th><th>모임코드</th><th>인원</th><th>홀수</th><th>코스</th><th>인쇄</th><th>실행</th></tr></thead><tbody>' +
        events.map(function(e){
          return '<tr>' +
            '<td>' + aesc(admDate(e.created_at, true)) + '</td>' +
            '<td><b>' + aesc(e.member_name || '—') + '</b></td>' +
            '<td>' + aesc(fmtTel(e.member_phone)) + '</td>' +
            '<td class="tour">' + aesc(e.meet_name || '—') + '</td>' +
            '<td>' + aesc(e.meet_code || '—') + '</td>' +
            '<td>' + (e.player_count || 0) + '명</td>' +
            '<td>' + (e.hole_count || 0) + '홀</td>' +
            '<td>' + aesc(e.course_combo || '—') + '</td>' +
            '<td>' + aesc(clubLayoutLabel(e.layout)) + '</td>' +
            '<td>' + aesc(clubActLabel(e.action)) + '</td>' +
            '</tr>';
        }).join('') + '</tbody></table>'
      : '<div class="adm-empty" style="padding:14px">아직 이용기록이 없습니다 — 회원이 조편성을 실행하면 여기에 쌓입니다.</div>';
    html += '</div>';
    body.innerHTML = html;
    var phone = $('#clubAdmPhone');
    if (phone) phone.addEventListener('input', function(){ phone.value = fmtTel(phone.value); });
    var ap = $('#clubAgencyPhoneInput');
    if (ap) ap.addEventListener('input', function(){ ap.value = fmtTel(ap.value); });
    paintAgencyPhone();
  }
  function clubAdmIssue(){
    var msg = $('#clubAdmMsg');
    var phone = String(($('#clubAdmPhone') || {}).value || '').replace(/[^0-9]/g, '');
    var label = String(($('#clubAdmLabel') || {}).value || '').trim();
    var max = Number(String(($('#clubAdmMax') || {}).value || '120').replace(/[^0-9]/g, '')) || 120;
    var uses = Number(String(($('#clubAdmUses') || {}).value || '1').replace(/[^0-9]/g, '')) || 1;
    clubAdm.msg = { text: '발급 중…', tone: '' };
    if (msg){ msg.className = 'adm-club__msg'; msg.textContent = '발급 중…'; }
    rpc('kronos_club_admin_code_issue', {
      p_password: adminHash, p_member_phone: phone, p_label: label,
      p_max_players: max, p_max_uses: uses
    }).then(function(r){
      var d = r.data || {};
      if (r.ok && d.ok){
        clubAdm.issued = { code: d.code, max_players: d.max_players || max, max_uses: d.max_uses,
                           member_phone: d.member_phone || '' };
        clubAdm.msg = { text: '승인 코드를 발급했습니다 — 회원에게 코드를 알려 주세요.', tone: 'ok' };
        return loadAdmClub();
      }
      clubAdm.issued = null;
      clubAdm.msg = { tone: 'bad', text: d.error === 'NO_MEMBER'
        ? '그 연락처로 가입한 회원이 없습니다 — 연락처를 확인하거나 비워서 공용 코드로 발급하세요.'
        : (d.error === 'FORBIDDEN' ? '권한이 없습니다.' : (r.offline ? '서버에 연결할 수 없습니다.' : '발급하지 못했습니다. 잠시 후 다시 시도해 주세요.')) };
      renderAdmClub();
    }).catch(function(){
      clubAdm.msg = { text: '발급하지 못했습니다. 네트워크를 확인해 주세요.', tone: 'bad' };
      renderAdmClub();
    });
  }
  function clubAdmRevoke(code){
    var msg = $('#clubAdmMsg');
    rpc('kronos_club_admin_code_revoke', { p_password: adminHash, p_code: code }).then(function(r){
      var d = r.data || {};
      if (r.ok && d.ok){
        clubAdm.msg = { text: '코드 ' + code + ' 를 해제했습니다.', tone: 'ok' };
        clubAdm.issued = null;
        return loadAdmClub();
      }
      clubAdm.msg = { text: '해제하지 못했습니다.', tone: 'bad' };
      renderAdmClub();
    }).catch(function(){
      clubAdm.msg = { text: '해제하지 못했습니다.', tone: 'bad' };
      renderAdmClub();
    });
  }
  function clubAdmCsv(){
    var d = clubAdm.list;
    if (!d || !(d.events || []).length){ toast('내려받을 이용기록이 없습니다', '회원이 조편성을 실행하면 기록이 쌓입니다'); return; }
    var rows = d.events.map(function(e){
      return [admDate(e.created_at, true), e.member_name || '', fmtTel(e.member_phone), e.meet_name || '',
        e.meet_code || '', e.player_count || 0, e.hole_count || 0, e.course_combo || '',
        clubLayoutLabel(e.layout), clubActLabel(e.action)];
    });
    downloadCSV('크로노스_클럽월례회_이용기록_' + ymdNow() + '.csv',
      ['일시', '회원명', '연락처', '모임명', '모임코드', '인원', '홀수', '코스', '인쇄크기', '실행'], rows);
    toast('이용기록 ' + rows.length + '건을 엑셀(CSV)로 내려받았습니다', 'UTF-8 BOM 포함 — 엑셀에서 한글이 깨지지 않습니다');
  }

  /* ---------------- 연결 ---------------- */
  function wireClub(){
    var login = $('#clubLogin'), signup = $('#clubSignup');
    if (login) login.addEventListener('click', function(){
      var b = document.querySelector('[data-authopen="login"]');
      if (b) b.click();
    });
    if (signup) signup.addEventListener('click', function(){
      var b = document.querySelector('[data-authopen="signup"]');
      if (b) b.click();
    });
    var guide = $('#clubGuide');
    if (guide) guide.addEventListener('toggle', function(){});
    var holes = $('#clubHoles');
    if (holes) holes.addEventListener('change', clubSetupChanged);
    var box = $('#clubCourseSlots');
    if (box) box.addEventListener('change', clubSetupChanged);
    var roster = $('#clubRoster');
    if (roster) roster.addEventListener('input', function(){ clubPaintCount(); clubPanelsSync(); });
    var apGo = $('#clubApprovalGo');
    if (apGo) apGo.addEventListener('click', clubApprovalCheck);
    var apIn = $('#clubApproval');
    if (apIn) apIn.addEventListener('keydown', function(e){ if (e.key === 'Enter'){ e.preventDefault(); clubApprovalCheck(); } });
    var form = $('#clubForm');
    if (form) form.addEventListener('submit', function(e){ e.preventDefault(); clubDraw(); });
    var modePin = $('#clubModePin');
    if (modePin) modePin.addEventListener('click', function(){ clubOpenPanel(club.panel === 'pin' ? '' : 'pin'); });
    var modeMan = $('#clubModeManual');
    if (modeMan) modeMan.addEventListener('click', function(){ clubOpenPanel(club.panel === 'manual' ? '' : 'manual'); });
    var pinBox = $('#clubPinGroups');
    if (pinBox) pinBox.addEventListener('change', clubPinOnChange);
    var pinRun = $('#clubPinRun');
    if (pinRun) pinRun.addEventListener('click', clubDrawPinned);
    var manPanel = $('#clubManualPanel');
    if (manPanel){
      manPanel.addEventListener('click', clubManClick);
      manPanel.addEventListener('change', clubManChange);
    }
    var manRun = $('#clubManRun');
    if (manRun) manRun.addEventListener('click', clubDrawManual);
    var manAddG = $('#clubManAddGroup');
    if (manAddG) manAddG.addEventListener('click', function(){
      var max = Math.max(2, Math.floor(clubPanelRoster().length / 3));
      if (club.manG >= max){ toast('조를 더 늘릴 수 없습니다', '3~4명 조 ' + max + '개까지만 만들 수 있습니다'); return; }
      club.manG = Math.max(2, club.manG) + 1;
      clubManRender();
    });
    var manReset = $('#clubManReset');
    if (manReset) manReset.addEventListener('click', function(){
      club.manAssign = {}; club.manActive = 1; club.manG = clubManDefaultGroups(); clubManRender();
    });
    var print = $('#clubPrint');
    if (print) print.addEventListener('click', clubPrint);
    var codes = $('#clubCopyCodes');
    if (codes) codes.addEventListener('click', clubCopyCodes);
    var codes2 = $('#clubCopyCodes2');
    if (codes2) codes2.addEventListener('click', clubCopyCodes);
    var rankTabs = $('#clubRankTabs');
    if (rankTabs) rankTabs.addEventListener('click', function(e){
      var b = e.target && e.target.closest ? e.target.closest('[data-club-rank-tab]') : null;
      if (!b) return;
      club.rankTab = b.getAttribute('data-club-rank-tab') === 'peoria' ? 'peoria' : 'stroke';
      clubRenderRank();
      if (club.rankTab === 'peoria'){
        toast('신페리오 순위로 바꿨습니다', '히든홀·핸디캡·네트 순위 — 카톡 복사와 A4 인쇄도 이 순위로 나옵니다');
      }
    });
    var spare = $('#clubSpare');
    if (spare) spare.addEventListener('change', function(){
      var n = Number(spare.value) || 0;
      if (n) toast('여분 카드 ' + n + '조를 함께 인쇄합니다', 'A4 4면 반접기 · 이름칸이 빈 카드로 나옵니다');
    });
    // 집계
    var hd = $('#clubHoleMode');
    if (hd) hd.addEventListener('change', function(){ club.holeMode = !!hd.checked; clubRenderScore(); });
    var addBtn = $('#clubAddPlayer');
    if (addBtn) addBtn.addEventListener('click', function(){
      var boxAdd = $('#clubAddBox');
      if (boxAdd){ boxAdd.hidden = !boxAdd.hidden; if (!boxAdd.hidden){ var n = $('#clubAddName'); if (n) n.focus(); } }
    });
    var addX = $('#clubAddCancel');
    if (addX) addX.addEventListener('click', function(){ var b = $('#clubAddBox'); if (b) b.hidden = true; });
    var addGo = $('#clubAddGo');
    if (addGo) addGo.addEventListener('click', clubAddPlayer);
    var saveBtn = $('#clubSaveScores');
    if (saveBtn) saveBtn.addEventListener('click', function(){ clubSaveScores(false); });
    var rs = $('#clubResync');
    if (rs) rs.addEventListener('click', function(){ clubRefreshScores('force'); });
    var rp = $('#clubRankPrint');
    if (rp) rp.addEventListener('click', clubRankPrint);
    var rc = $('#clubRankCopy');
    if (rc) rc.addEventListener('click', clubRankCopy);
    var csv = $('#clubCsv');
    if (csv) csv.addEventListener('click', clubCsvDownload);
    var sbody = $('#clubScoreBody');
    if (sbody){
      sbody.addEventListener('input', function(e){
        var t = e.target;
        if (!t || !t.getAttribute) return;
        var tr = t.closest ? t.closest('tr[data-g]') : null;
        var g = null;
        if (tr){
          var gn = Number(tr.getAttribute('data-g')), pn = Number(tr.getAttribute('data-p'));
          club.groups.forEach(function(x){ if (x.group_no === gn) g = x; });
          var pl = g ? g.players.filter(function(p){ return p.slot === pn; })[0] : null;
          if (pl){
            if (t.hasAttribute('data-cl-name')) pl.name = String(t.value || '').slice(0, 20);
            if (t.hasAttribute('data-cl-total')){
              t.value = String(t.value || '').replace(/[^0-9]/g, '').slice(0, 3);
              pl.total = t.value === '' ? null : Number(t.value);
            }
          }
        }
        club.dirty = true;
        if (t.hasAttribute('data-cl-h')){
          var gn2 = Number(t.getAttribute('data-cl-g')), pn2 = Number(t.getAttribute('data-cl-p'));
          t.value = String(t.value || '').replace(/[^0-9]/g, '').slice(0, 2);
          club.groups.forEach(function(x){
            if (x.group_no !== gn2) return;
            x.players.forEach(function(p){
              if (p.slot !== pn2) return;
              p.holes = p.holes || {};
              var v = Number(t.value || '');
              if (v > 0 && v <= 30) p.holes[t.getAttribute('data-cl-h')] = v; else delete p.holes[t.getAttribute('data-cl-h')];
              var sum = 0;
              Object.keys(p.holes).forEach(function(k){ sum += Number(p.holes[k]) || 0; });
              p.total = sum || null;
              var trr = sbody.querySelector('tr[data-g="' + gn2 + '"][data-p="' + pn2 + '"] input[data-cl-total]');
              if (trr) trr.value = sum || '';
            });
          });
          clubSyncHoleSums();
        }
        clubRenderRank();
      });
      sbody.addEventListener('change', function(e){
        var t = e.target;
        if (!t || !t.hasAttribute || !t.hasAttribute('data-cl-absent')) return;
        var tr = t.closest('tr[data-g]');
        if (!tr) return;
        var gn = Number(tr.getAttribute('data-g')), pn = Number(tr.getAttribute('data-p'));
        club.groups.forEach(function(x){
          if (x.group_no !== gn) return;
          x.players.forEach(function(p){ if (p.slot === pn) p.absent = !!t.checked; });
        });
        tr.classList.toggle('is-abs', !!t.checked);
        clubRenderRank();
      });
    }
    // 조장 QR 화면
    var ep = $('#clubEntPin');
    if (ep){
      ep.addEventListener('input', function(){ ep.value = String(ep.value || '').replace(/[^0-9]/g, '').slice(0, 4); });
      ep.addEventListener('keydown', function(e){ if (e.key === 'Enter'){ e.preventDefault(); clubEntGo(); } });
    }
    var eg = $('#clubEntGo');
    if (eg) eg.addEventListener('click', clubEntGo);
    var em = $('#clubEntModeBox');
    if (em) em.addEventListener('click', function(e){
      var b = e.target && e.target.closest ? e.target.closest('[data-cl-ent-mode]') : null;
      if (!b || !club.ent || !club.ent.unlocked) return;
      club.ent.mode = b.getAttribute('data-cl-ent-mode');
      clubEntRender();
    });
    var es = $('#clubEntSave');
    if (es) es.addEventListener('click', clubEntSave);
    var el2 = $('#clubEntList');
    if (el2){
      el2.addEventListener('input', function(e){
        var t = e.target;
        if (!t || !t.getAttribute) return;
        if (t.hasAttribute('data-cl-h')) t.value = String(t.value || '').replace(/[^0-9]/g, '').slice(0, 2);
        if (t.hasAttribute('data-cl-total')) t.value = String(t.value || '').replace(/[^0-9]/g, '').slice(0, 3);
        clubEntCalc();
      });
    }
    // 지난 모임 이어서
    var rg = $('#clubResumeGo');
    if (rg) rg.addEventListener('click', clubResumeLoad);
    var rx = $('#clubResumeX');
    if (rx) rx.addEventListener('click', function(){
      try { localStorage.removeItem(CLUB_LAST); } catch (e){}
      clubPaintResume();
    });
    // 관리자 탭 버튼
    var ab = $('#admClub');
    if (ab) ab.addEventListener('click', function(){ openAdmData('club'); });
    var body = $('#admDataBody');
    if (body) body.addEventListener('click', function(e){
      var t = e.target;
      if (!t || !t.closest) return;
      var rv = t.closest('[data-club-revoke]');
      if (rv){
        if (rv.getAttribute('data-confirm') !== '1'){
          rv.setAttribute('data-confirm', '1');
          rv.textContent = '한 번 더 = 해제';
          setTimeout(function(){ if (rv.parentNode){ rv.setAttribute('data-confirm', '0'); rv.textContent = '해제'; } }, 4000);
          return;
        }
        clubAdmRevoke(rv.getAttribute('data-club-revoke'));
        return;
      }
      var cp = t.closest('[data-club-copy]');
      if (cp){
        var code = cp.getAttribute('data-club-copy');
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).catch(function(){});
        toast('승인 코드 ' + code + ' 를 복사했습니다', '회원에게 알려 주세요');
        return;
      }
      if (t.closest('#clubAdmIssue')) clubAdmIssue();
      if (t.closest('#clubAgencyPhoneSave')) saveAgencyPhone();
    });
    document.addEventListener('kronos:session', function(){ clubSyncGate(); });
    window.addEventListener('storage', function(){ clubSyncGate(); });
    clubBuildCourses();
    clubSyncGate();
    clubPaintCount();
    paintAgencyPhone();
    if (window.KronosDB && window.KronosDB.addContentHandler){
      window.KronosDB.addContentHandler(function(){ paintAgencyPhone(); scParCache = { raw: null, map: null }; });
    }
    setInterval(function(){
      var sec = $('#club');
      if (!sec) return;
      var r = sec.getBoundingClientRect();
      if (r.bottom < -400 || r.top > window.innerHeight + 400) return;
      clubSyncGate();
      if (!club.dirty && club.meetCode && club.source === 'db' && club.groups.length &&
          Date.now() - (club.lastSync || 0) > 8000 && !club.busy){
        var sc = $('#clubScore');
        if (sc && !sc.hidden) clubRefreshScores('auto');
      }
    }, 1600);
  }
  function clubEntGo(){
    var el = $('#clubEntPin');
    var pin = String(el ? el.value : '').replace(/[^0-9]/g, '');
    if (pin.length !== 4){ clubEntMsg('4자리 확인 코드를 입력해 주세요.', 'bad'); return; }
    club.ent.pin = pin;
    clubEntLoad(pin);
  }
  function clubResumeLoad(){
    var last = null;
    try { last = JSON.parse(localStorage.getItem(CLUB_LAST) || 'null'); } catch (e){ last = null; }
    if (!last || !last.code) return;
    var me = clubMe();
    if (!me) return;
    rpc('kronos_club_meet_load', { p_meet_code: last.code, p_phone: me.phone, p_hash: me.hash }).then(function(r){
      var d = r.data || {};
      if (r.ok && d.ok && d.meet){
        club.meetCode = d.meet.meet_code;
        club.meetName = d.meet.meet_name;
        club.holes = Number(d.meet.hole_count) || 18;
        club.courses = (d.meet.courses || ['A', 'B']).slice();
        club.offset = Number(d.meet.start_offset) || 0;
        club.groups = [];
        var map = {};
        (d.players || []).forEach(function(p){
          if (!map[p.group_no]){
            map[p.group_no] = { group_no: p.group_no, players: [], pin: p.pin };
            clubPinRemember(d.meet.meet_code, p.group_no, p.pin);
            club.groups.push(map[p.group_no]);
          }
          map[p.group_no].players.push({
            slot: p.slot, name: p.name, club: p.club, total: p.total, holes: p.holes || {},
            absent: !!p.absent, day_added: !!p.day_added
          });
        });
        club.source = 'db';
        $('#clubMeetName').value = club.meetName;
        $('#clubHoles').value = String(club.holes);
        clubBuildCourses();
        club.courses.forEach(function(c, i){
          var s = document.querySelector('#clubCourseSlots select[data-course="' + i + '"]');
          if (s) s.value = c;
        });
        $('#clubOffset').value = String(club.offset);
        $('#clubRoster').value = club.groups.reduce(function(acc, g){
          g.players.forEach(function(p){ acc.push(p.name + (p.club ? ' (' + p.club + ')' : '')); });
          return acc;
        }, []).join('\n');
        clubRenderGroups();
        clubRenderScore();
        clubPaintCount();
        toast('모임을 불러왔습니다', club.meetName + ' · ' + club.groups.length + '조');
        return;
      }
      var local = clubLocalGet(last.code);
      if (local){
        club.meetCode = local.meetCode;
        club.meetName = local.meetName;
        club.holes = local.holes;
        club.courses = local.courses.slice();
        club.offset = local.offset || 0;
        club.groups = local.groups.map(function(g){
          return { group_no: g.group_no, pin: (g.pin || clubPinOf(local.meetCode, g.group_no) || clubPinRand()), players: g.players.map(function(p){
            return { slot: p.slot, name: p.name, club: p.club, total: p.total, holes: p.holes || {}, absent: !!p.absent, day_added: !!p.day_added };
          }) };
        });
        club.source = 'local';
        $('#clubMeetName').value = club.meetName;
        $('#clubHoles').value = String(club.holes);
        clubBuildCourses();
        club.courses.forEach(function(c, i){
          var s = document.querySelector('#clubCourseSlots select[data-course="' + i + '"]');
          if (s) s.value = c;
        });
        clubRenderGroups();
        clubRenderScore();
        toast('이 브라우저에 저장된 모임을 불러왔습니다', club.meetName);
        return;
      }
      toast('모임을 불러오지 못했습니다', '모임코드를 확인해 주세요 (' + last.code + ')');
    }).catch(function(){ toast('모임을 불러오지 못했습니다', '네트워크를 확인해 주세요'); });
  }
  function clubAddPlayer(){
    var name = String(($('#clubAddName') || {}).value || '').trim();
    var clubName = String(($('#clubAddClub') || {}).value || '').trim();
    var sel = ($('#clubAddGroup') || {}).value || '';
    var msg = $('#clubScoreMsg');
    if (!name){ if (msg){ msg.className = 'club-score__msg bad'; msg.textContent = '추가할 분의 이름을 넣어 주세요.'; } return; }
    var total = 0;
    club.groups.forEach(function(g){ total += g.players.length; });
    if (total + 1 > CLUB_LIMIT && !club.approvalOK){
      if (msg){ msg.className = 'club-score__msg bad'; msg.textContent = '40명을 넘었습니다 — 승인 코드를 넣고 [확인]을 눌러 주세요.'; }
      var box = $('#clubApprovalBox'); if (box) box.hidden = false;
      return;
    }
    var target = null;
    if (sel === 'new' || !sel){
      target = { group_no: club.groups.length + 1, players: [], pin: clubPinOf(club.meetCode, club.groups.length + 1) };
      club.groups.push(target);
    } else {
      club.groups.forEach(function(g){ if (String(g.group_no) === String(sel)) target = g; });
    }
    if (!target){ if (msg){ msg.className = 'club-score__msg bad'; msg.textContent = '추가할 조를 고를 수 없습니다.'; } return; }
    var slot = 1;
    target.players.forEach(function(p){ if (p.slot >= slot) slot = p.slot + 1; });
    if (slot > 6){ if (msg){ msg.className = 'club-score__msg bad'; msg.textContent = '한 조에는 6명(예비 포함)까지만 넣을 수 있습니다.'; } return; }
    target.players.push({ slot: slot, name: name, club: clubName, total: null, holes: {}, absent: false, day_added: true });
    $('#clubAddName').value = '';
    $('#clubAddClub').value = '';
    clubRenderGroups();
    clubRenderScore();
    if (msg){ msg.className = 'club-score__msg'; msg.textContent = name + ' 님을 제 ' + target.group_no + ' 조에 추가했습니다 — 타수를 넣고 [집계 저장]을 눌러 주세요.'; }
    clubSaveScores(true);
  }

  /* ======================================================================
     🔓 관리자 전용 홀별 타수 수정 (대표자 마스터 + 직원용 실무)
        · 홀 전담 심판이 1회 전송하면 그 홀은 잠깁니다(ALREADY_LOCKED).
        · 잘못 들어간 홀은 관리자만 고칠 수 있습니다 — kronos_admin_update_hole_score
     ====================================================================== */
  var holeEdit = { idx: -1, row: null };

  function holeEditSum(){
    var out = 0, inn = 0, n = 0;
    $$('#holeEditGrid input[data-hole]').forEach(function(inp){
      var h = Number(inp.getAttribute('data-hole'));
      var v = Number(String(inp.value || '').replace(/[^0-9]/g, ''));
      if (!(v > 0 && v <= 30)) return;
      n++; if (h <= 9) out += v; else inn += v;
    });
    var el = $('#holeEditSum');
    if (el) el.innerHTML = 'OUT <b>' + out + '</b> · IN <b>' + inn + '</b> · 합계 <b>' + (out + inn) + '</b>타' +
      (n ? ' <span style="color:#55606F;font-weight:400">(' + n + '/18홀 입력)</span>' : ' <span style="color:#55606F;font-weight:400">— 입력 없음(저장하면 이 선수는 순위 외)</span>');
  }
  function holeEditOpen(idx){
    var r = (grp.rows || [])[idx];
    if (!r){ toast('선수를 찾지 못했습니다', '조편성을 다시 불러온 뒤 시도해 주세요'); return; }
    var m = $('#holeEdit');
    if (!m) return;
    holeEdit.idx = idx;
    holeEdit.row = r;
    var day = r.stage === 'final' ? ('결선 ' + (Number(r.round_no) || 1) + '일차') : (r.day_label || '');
    $('#holeEditTitle').textContent = (r.member_name || '선수') + ' · ' + (r.start_time || '') + ' ' + (Number(r.group_no) || 1) + '조';
    $('#holeEditSub').textContent = ['KRONOS ADMIN · HOLE SCORES', r.division, grpCourseLabel(r.course), day].filter(Boolean).join(' · ');
    var hs = (r.hole_scores && typeof r.hole_scores === 'object') ? r.hole_scores : {};
    var html = '';
    for (var h = 1; h <= 18; h++){
      var v = (hs[h] === null || hs[h] === undefined) ? '' : hs[h];
      html += '<label class="hole-edit__c"><span>' + h + '</span>' +
        '<input type="text" inputmode="numeric" maxlength="2" data-hole="' + h + '" value="' + aesc(String(v)) + '" aria-label="' + h + '번 홀 타수" /></label>';
    }
    $('#holeEditGrid').innerHTML = html;
    var msg = $('#holeEditMsg');
    if (msg){ msg.className = 'hole-edit__msg'; msg.textContent = ''; }
    holeEditSum();
    m.hidden = false;
    m.classList.add('on');
    m.setAttribute('aria-hidden', 'false');
    var sc = $('#holeEditScrim');
    if (sc) sc.classList.add('on');
  }
  function holeEditClose(){
    var m = $('#holeEdit'), sc = $('#holeEditScrim');
    if (m){ m.classList.remove('on'); m.setAttribute('aria-hidden', 'true'); m.hidden = true; }
    if (sc) sc.classList.remove('on');
    holeEdit.idx = -1; holeEdit.row = null;
  }
  function holeEditSave(){
    var r = holeEdit.row;
    if (!r){ return; }
    var holes = {}, msg = $('#holeEditMsg'), btn = $('#holeEditSave');
    $$('#holeEditGrid input[data-hole]').forEach(function(inp){
      var h = inp.getAttribute('data-hole');
      var v = Number(String(inp.value || '').replace(/[^0-9]/g, ''));
      holes[h] = (v > 0 && v <= 30) ? v : null;
    });
    if (btn){ btn.disabled = true; btn.textContent = '저장 중…'; }
    if (msg){ msg.className = 'hole-edit__msg'; msg.textContent = ''; }
    rpc('kronos_admin_update_hole_score', {
      p_password: adminHash,
      p_tournament_name: r.tournament_name || grp.tour,
      p_stage: r.stage || grp.stage || 'prelim',
      p_round_no: Number(r.round_no) || 0,
      p_day_label: r.day_label || '',
      p_division: r.division || '',
      p_start_time: r.start_time || '',
      p_group_no: Number(r.group_no) || 1,
      p_slot: Number(r.slot) || 1,
      p_holes: holes
    }).then(function(res){
      var d = res.data || {};
      if (btn){ btn.disabled = false; btn.textContent = '홀별 타수 저장'; }
      if (res.ok && d.ok){
        toast('홀별 타수를 저장했습니다', (r.member_name || '선수') + ' · 총타 ' + (d.score == null ? '—' : (d.score + '타')) + ' (본부 수정)');
        holeEditClose();
        return grpLoad().then(function(){ renderGrouping(); }).catch(function(){ renderGrouping(); });
      }
      if (msg){
        msg.className = 'hole-edit__msg bad';
        msg.textContent = d.error === 'FORBIDDEN' ? '권한이 없습니다 — 대표자 마스터 또는 직원용 비밀번호로 다시 로그인해 주세요.'
          : (d.error === 'ROW_NOT_FOUND' ? '이 선수를 조편성에서 찾지 못했습니다 — 새로고침 후 다시 시도해 주세요.'
          : (res.offline ? '서버에 연결할 수 없습니다.' : '저장하지 못했습니다 (' + (d.error || ('HTTP ' + (res.status || 0))) + ').'));
      }
    }).catch(function(){
      if (btn){ btn.disabled = false; btn.textContent = '홀별 타수 저장'; }
      if (msg){ msg.className = 'hole-edit__msg bad'; msg.textContent = '저장하지 못했습니다. 네트워크를 확인해 주세요.'; }
    });
  }
  function wireHoleEdit(){
    var m = $('#holeEdit');
    if (!m) return;
    var c1 = $('#holeEditClose'), c2 = $('#holeEditCancel'), sc = $('#holeEditScrim');
    if (c1) c1.addEventListener('click', holeEditClose);
    if (c2) c2.addEventListener('click', holeEditClose);
    if (sc) sc.addEventListener('click', holeEditClose);
    var sv = $('#holeEditSave');
    if (sv) sv.addEventListener('click', holeEditSave);
    var grid = $('#holeEditGrid');
    if (grid) grid.addEventListener('input', function(e){
      var t = e.target;
      if (!t || !t.getAttribute || !t.getAttribute('data-hole')) return;
      t.value = String(t.value || '').replace(/[^0-9]/g, '').slice(0, 2);
      holeEditSum();
    });
    var body = $('#admDataBody');
    if (body) body.addEventListener('click', function(e){
      var b = e.target && e.target.closest ? e.target.closest('[data-grp-holes]') : null;
      if (b) holeEditOpen(Number(b.getAttribute('data-grp-holes')));
    });
    document.addEventListener('keydown', function(e){
      if (e.key !== 'Escape') return;
      var mm = $('#holeEdit');
      if (mm && mm.classList.contains('on')) holeEditClose();
    });
  }

/*SMS-JS-START*/
/* ==================================================================
   관리자 · 안내 문자 발송 (SMS) — 그룹 / 선택 발송 + 발송 이력
   - 지금(사업자등록 전): 번호 일괄 복사 · 휴대폰 문자앱(sms:) · 이력 저장
   - 사업자등록 · 발신번호 사전등록 후: 유료 API(알리고/솔라피) 키를 연결하면
     같은 화면의 세 번째 버튼이 자동 발송으로 켜집니다.
   - 이력은 public.admin_sms_logs (site 값으로 연맹/크로노스 구분)에 저장합니다.
   ================================================================== */
var SMSX = {
  site: 'kppgf',
  title: '안내 문자 발송',
  sub: 'KPPGF ADMIN · SMS',
  vars: ['성명', '자격번호'],
  templates: [],
  toast: function(){}
};
var smsState = {
  people: [], groups: [], group: '', body: '', tpl: '', logs: [], tab: 'write',
  dup: 0, bad: 0, busy: false, label: '', onCopy: null
};

function smsEsc(s){
  return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function smsPhoneText(v){
  var d = String(v == null ? '' : v).replace(/\D/g, '').slice(0, 11);
  if (d.length < 4) return d;
  if (d.length < 8) return d.slice(0, 3) + '-' + d.slice(3);
  return d.slice(0, 3) + '-' + d.slice(3, d.length - 4) + '-' + d.slice(-4);
}
function smsValidPhone(p){ return /^01[016789][0-9]{7,8}$/.test(p); }
function smsDigits(v){ return String(v == null ? '' : v).replace(/\D/g, ''); }
function smsCleanList(list){
  var seen = {}, out = [], dup = 0, bad = 0;
  (list || []).forEach(function(p){
    if (!p) return;
    var ph = String(p.phone == null ? '' : p.phone).replace(/\D/g, '');
    if (!smsValidPhone(ph)){ bad++; return; }
    if (seen[ph]){ dup++; return; }
    seen[ph] = 1;
    out.push({
      name: String(p.name == null ? '' : p.name).trim(),
      phone: ph,
      label: String(p.label == null ? '' : p.label).trim(),
      cert_no: String(p.cert_no == null ? '' : p.cert_no).trim(),
      tournament: String(p.tournament == null ? '' : p.tournament).trim()
    });
  });
  return { people: out, dup: dup, bad: bad };
}
function smsRenderText(text, person){
  var s = String(text || '');
  var who = person || {};
  s = s.replace(/\{성명\}/g, who.name || '회원');
  s = s.replace(/\{자격번호\}/g, who.cert_no || who.label || '');
  s = s.replace(/\{대회명\}/g, who.tournament || smsState.tournament || '');
  return s;
}
function smsByteCount(text){
  var s = String(text || ''), n = 0;
  for (var i = 0; i < s.length; i++){
    var c = s.charCodeAt(i);
    n += (c < 128) ? 1 : 2;
  }
  return n;
}
function smsNowText(iso){
  if (!iso) return '—';
  var d = new Date(iso);
  if (isNaN(d.getTime())) return String(iso).slice(0, 16).replace('T', ' ');
  var p = function(n){ return (n < 10 ? '0' : '') + n; };
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}
function smsGroupPeople(){
  var g = null;
  (smsState.groups || []).forEach(function(x){ if (x.key === smsState.group) g = x; });
  return g ? g.people : [];
}
function smsSetStatus(msg, tone){
  var el = $('#smsStatus');
  if (!el) return;
  if (!msg){ el.className = 'smsx-status'; el.textContent = ''; return; }
  el.className = 'smsx-status on ' + (tone || 'info');
  el.innerHTML = msg;
}
function smsCopyText(text, done){
  var ok = function(){ if (done) done(true); };
  var fail = function(){
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.left = '-9999px';
      document.body.appendChild(ta); ta.select();
      var r = document.execCommand('copy');
      document.body.removeChild(ta);
      if (done) done(!!r);
    } catch (e){ if (done) done(false); }
  };
  try {
    if (navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(text).then(ok).catch(fail);
      return;
    }
  } catch (e){}
  fail();
}
function smsShowCopyBox(text){
  var box = $('#smsCopyBox'), inp = $('#smsCopyInput');
  if (!box || !inp) return;
  inp.value = text;
  box.classList.add('on');
  try { inp.focus(); inp.select(); } catch (e){}
}
function smsListChips(people){
  var host = $('#smsList');
  if (!host) return;
  if (!people.length){
    host.innerHTML = '<div class="smsx-empty">보낼 수 있는 연락처가 없습니다 — 명단에 휴대폰 번호가 있는지 확인해 주세요.</div>';
    return;
  }
  host.innerHTML = people.slice(0, 400).map(function(p){
    return '<span class="smsx-chip"><b>' + smsEsc(p.name || '이름없음') + '</b><span>' + smsEsc(smsPhoneText(p.phone)) + '</span>' +
      (p.label ? '<span>· ' + smsEsc(p.label) + '</span>' : '') + '</span>';
  }).join('') + (people.length > 400 ? '<span class="smsx-chip">+ ' + (people.length - 400) + '명 더</span>' : '');
}
function smsRenderGroups(){
  var host = $('#smsGroups');
  if (!host) return;
  host.innerHTML = (smsState.groups || []).map(function(g){
    return '<button type="button" class="smsx-grp' + (g.key === smsState.group ? ' on' : '') + '" data-sms-group="' + smsEsc(g.key) + '">' +
      smsEsc(g.label) + '<em>' + g.people.length + '명</em></button>';
  }).join('');
}
function smsRenderInfo(){
  var people = smsGroupPeople();
  var cnt = $('#smsCount');
  if (cnt) cnt.innerHTML = people.length + '명' + (smsState.people.length !== people.length ? ' <small>/ 전체 ' + smsState.people.length + '명</small>' : '');
  smsListChips(people);
  var warn = $('#smsWarn');
  if (warn){
    var msgs = [];
    if (smsState.dup) msgs.push('중복 번호 ' + smsState.dup + '개');
    if (smsState.bad) msgs.push('휴대폰 번호가 아니거나 비어 있는 ' + smsState.bad + '건');
    if (msgs.length){
      warn.hidden = false;
      warn.innerHTML = msgs.join(' · ') + '은 받는 사람에서 자동으로 뺐습니다.';
    } else {
      warn.hidden = true;
      warn.textContent = '';
    }
  }
  var copyBtn = $('#smsBtnCopy'), devBtn = $('#smsBtnDevice');
  var off = !people.length;
  if (copyBtn) copyBtn.disabled = off;
  if (devBtn) devBtn.disabled = off;
  smsRenderPreview();
  var dev = $('#smsDevHint');
  if (!dev){
    var node = document.createElement('p');
    node.id = 'smsDevHint';
    node.className = 'smsx-warn';
    node.style.background = '#F1F5FB';
    node.style.borderColor = '#D6E2F3';
    node.style.color = '#2C4A78';
    node.hidden = true;
    var acts = document.querySelector('.smsx-acts');
    if (acts && acts.parentNode) acts.parentNode.insertBefore(node, acts.nextSibling);
  }
}
function smsRenderPreview(){
  var box = $('#smsPrev');
  if (!box) return;
  var people = smsGroupPeople();
  var body = smsState.body || '';
  if (!people.length){ box.innerHTML = '<b>받는 사람에게 이렇게 보입니다</b>받는 사람을 먼저 골라 주세요.'; return; }
  if (!String(body).trim()){ box.innerHTML = '<b>받는 사람에게 이렇게 보입니다</b>위에서 템플릿을 고르거나 문구를 입력해 주세요.'; return; }
  var first = people[0];
  var head = people.length > 1 ? '1번 ' + smsEsc(first.name || '') + ' 님에게' : '이렇게 보입니다';
  var txt = smsRenderText(body, first);
  box.innerHTML = '<b>받는 사람에게 이렇게 보입니다 · ' + head + '</b>' + smsEsc(txt);
  var bytes = smsByteCount(txt);
  var meta = $('#smsBytes');
  if (meta) meta.textContent = String(txt).length + '자 · ' + bytes + '바이트 · ' + (bytes > 90 ? 'LMS(장문)' : 'SMS(단문)');
  var note = $('#smsReplaceNote');
  if (note) note.textContent = people.length > 1 ? ((SMSX.vars || []).join('·') + '는 한 명씩 보낼 때 자동 치환됩니다') : '';
  var devHint = $('#smsDevHint');
  if (devHint){
    if (people.length > 10){
      devHint.hidden = false;
      devHint.textContent = '받는 사람이 ' + people.length + '명입니다 — 휴대폰 문자앱은 10명을 넘으면 한 번에 열리지 않을 수 있으니 [번호 일괄 복사]를 권장합니다.';
    } else {
      devHint.hidden = true;
      devHint.textContent = '';
    }
  }
}
function smsFillTemplates(){
  var sel = $('#smsTpl');
  if (!sel) return;
  sel.innerHTML = SMSX.templates.map(function(t){
    return '<option value="' + smsEsc(t.key) + '">' + smsEsc(t.label) + '</option>';
  }).join('') + '<option value="custom">직접 입력 (빈 문구부터)</option>';
  sel.value = SMSX.templates.length ? SMSX.templates[0].key : 'custom';
}
function smsPickTemplate(key){
  var t = null;
  SMSX.templates.forEach(function(x){ if (x.key === key) t = x; });
  if (!t && SMSX.templates.length && key !== 'custom') key = SMSX.templates[0].key;
  SMSX.templates.forEach(function(x){ if (x.key === key) t = x; });
  smsState.tpl = key;
  var selT = $('#smsTpl'); if (selT) selT.value = key;
  smsState.body = t ? t.body : '';
  var ta = $('#smsText');
  if (ta) ta.value = smsState.body;
  smsSetStatus('', '');
  smsRenderPreview();
}
function smsTabTo(which){
  smsState.tab = which === 'hist' ? 'hist' : 'write';
  var w = $('#smsPaneWrite'), h = $('#smsPaneHist');
  var bw = $('#smsTabWrite'), bh = $('#smsTabHist');
  if (w) w.hidden = smsState.tab !== 'write';
  if (h) h.hidden = smsState.tab !== 'hist';
  if (bw){ bw.classList.toggle('on', smsState.tab === 'write'); bw.setAttribute('aria-selected', smsState.tab === 'write' ? 'true' : 'false'); }
  if (bh){ bh.classList.toggle('on', smsState.tab === 'hist'); bh.setAttribute('aria-selected', smsState.tab === 'hist' ? 'true' : 'false'); }
  if (smsState.tab === 'hist') smsLoadLogs();
}
function smsOpenModal(){
  var m = $('#smsModal'), sc = $('#smsScrim');
  if (!m) return;
  m.classList.add('on');
  m.setAttribute('aria-hidden', 'false');
  if (sc) sc.classList.add('on');
  smsTabTo('write');
  var ta = $('#smsText');
  if (ta) setTimeout(function(){ try { ta.focus(); } catch (e){} }, 200);
}
function smsIsOpen(){ var m = $('#smsModal'); return !!(m && m.classList.contains('on')); }
function smsCloseModal(){
  var m = $('#smsModal'), sc = $('#smsScrim');
  if (m){ m.classList.remove('on'); m.setAttribute('aria-hidden', 'true'); }
  if (sc) sc.classList.remove('on');
}
/* cfg: { people, groups:[{key,label,people}], defaultGroup, title, sub, label, onCopy } */
function smsOpen(cfg){
  cfg = cfg || {};
  var clean = smsCleanList(cfg.people || []);
  smsState.people = clean.people;
  smsState.dup = clean.dup;
  smsState.bad = clean.bad;
  smsState.label = cfg.label || '';
  smsState.tournament = cfg.tournament || '';
  smsState.onCopy = cfg.onCopy || null;
  smsState.groups = (cfg.groups || []).map(function(g){
    var c = smsCleanList(g.people || []);
    return { key: g.key, label: g.label, people: c.people };
  }).filter(function(g){ return g.people.length > 0; });
  if (!smsState.groups.length) smsState.groups = [{ key: 'all', label: '전체', people: smsState.people }];
  smsState.group = cfg.defaultGroup && smsState.groups.some(function(g){ return g.key === cfg.defaultGroup; })
    ? cfg.defaultGroup : smsState.groups[0].key;
  var t = $('#smsTitle'); if (t) t.textContent = cfg.title || SMSX.title;
  var s = $('#smsSub'); if (s) s.textContent = cfg.sub || SMSX.sub;
  smsFillTemplates();
  smsPickTemplate(cfg.defaultTpl || (SMSX.templates.length ? SMSX.templates[0].key : 'custom'));
  smsSetStatus('', '');
  var box = $('#smsCopyBox'); if (box) box.classList.remove('on');
  smsRenderGroups();
  smsRenderInfo();
  smsOpenModal();
}
function smsEnsureReady(){
  var people = smsGroupPeople();
  if (!people.length){ smsSetStatus('받는 사람이 없습니다 — 그룹을 다시 골라 주세요.', 'bad'); return null; }
  if (!String(smsState.body || '').trim()){ smsSetStatus('보낼 문구를 입력해 주세요.', 'bad'); var ta = $('#smsText'); if (ta) ta.focus(); return null; }
  if (!adminHash){ smsSetStatus('관리자 로그인이 풀렸습니다 — 관리자 모드를 다시 열어 주세요.', 'bad'); return null; }
  return people;
}
function smsGroupLabel(){
  var g = null;
  (smsState.groups || []).forEach(function(x){ if (x.key === smsState.group) g = x; });
  return (smsState.label ? smsState.label + ' · ' : '') + (g ? g.label : '전체');
}
function smsSaveLog(people, mode, status){
  var payload = people.map(function(p){
    return { name: p.name, phone: p.phone, label: p.cert_no || p.label || p.tournament || '' };
  });
  return smsCall('admin_sms_log_create', {
    p_site: SMSX.site,
    p_group_label: smsGroupLabel(),
    p_template_key: smsState.tpl,
    p_message: smsState.body,
    p_recipients: payload,
    p_mode: mode,
    p_status: status
  });
}
function smsCall(name, args){
  var p = {}, k;
  for (k in (args || {})) if (Object.prototype.hasOwnProperty.call(args, k)) p[k] = args[k];
  p.p_password = adminHash;
  return rpc(name, p).then(function(r){
    var d = r.data || {};
    if (r.ok && d.ok) return { ok: true, data: d };
    if (d && d.error) return { ok: false, error: d.error };
    if (r.status === 404 || r.status === 400) return { ok: false, error: 'NOT_INSTALLED' };
    if (r.offline) return { ok: false, error: 'OFFLINE' };
    return { ok: false, error: 'SERVER' };
  }).catch(function(){ return { ok: false, error: 'SERVER' }; });
}
function smsErrorText(err){
  if (err === 'DENIED') return '관리자 인증이 만료되었습니다 — 관리자 모드를 다시 열어 주세요.';
  if (err === 'NOT_INSTALLED') return 'DB에 문자 이력 함수가 아직 없습니다 — Supabase에서 supabase/add_admin_sms_logs.sql 을 한 번 실행해 주세요.';
  if (err === 'OFFLINE') return '서버에 연결할 수 없습니다 — 네트워크를 확인한 뒤 다시 시도해 주세요.';
  if (err === 'NO_RECIPIENTS') return '보낼 수 있는 휴대폰 번호가 없습니다.';
  if (err === 'EMPTY_MESSAGE') return '보낼 문구가 비어 있습니다.';
  if (err === 'TOO_MANY') return '한 번에 5,000명까지만 저장할 수 있습니다.';
  return '저장하지 못했습니다 — 잠시 후 다시 시도해 주세요.';
}
function smsDoCopy(){
  var people = smsEnsureReady();
  if (!people) return;
  var btn = $('#smsBtnCopy');
  if (btn) btn.disabled = true;
  var nums = people.map(function(p){ return p.phone; }).join(', ');
  smsCopyText(nums, function(ok){
    var extra = ok ? '' : ' (자동 복사가 막혀 아래 칸의 번호를 직접 복사해 주세요)';
    smsShowCopyBox(nums);
    smsSaveLog(people, 'manual_copy', ok ? 'copied' : 'logged').then(function(r){
      if (btn) btn.disabled = false;
      if (!r.ok){
        smsSetStatus('번호는 복사했지만 <b>이력 저장에 실패</b>했습니다. ' + smsErrorText(r.error) + extra, 'bad');
        return;
      }
      smsSetStatus('<b>발송 이력 #' + r.data.id + ' 저장 완료</b> · ' + people.length + '명의 번호를 복사했습니다' + extra +
        '<br>휴대폰 문자앱 또는 대량문자 사이트의 <b>받는 사람</b> 칸에 붙여넣으세요.', 'ok');
      SMSX.toast('번호 ' + people.length + '명을 복사했습니다', '발송 이력 #' + r.data.id + ' 저장 완료');
      if (smsState.tab === 'hist') smsLoadLogs();
    });
  });
}
function smsDoDevice(){
  var people = smsEnsureReady();
  if (!people) return;
  var nums = people.map(function(p){ return p.phone; }).join(',');
  var body = smsRenderText(smsState.body, people.length === 1 ? people[0] : { name: '회원' });
  var url = 'sms:' + nums + (String(body).trim() ? '?body=' + encodeURIComponent(body) : '');
  var btn = $('#smsBtnDevice');
  if (btn) btn.disabled = true;
  smsSaveLog(people, 'device_sms', 'device_opened').then(function(r){
    if (btn) btn.disabled = false;
    if (!r.ok){
      smsSetStatus('휴대폰 문자앱을 여는 대신 <b>이력 저장에 실패</b>했습니다. ' + smsErrorText(r.error), 'bad');
      return;
    }
    smsSetStatus('<b>휴대폰 문자앱을 엽니다</b> · 이력 #' + r.data.id + ' 저장 완료' +
      '<br>문자앱에서 받는 사람·문구를 확인한 뒤 <b>보내기</b>를 눌러 주세요.', 'ok');
    try { window.location.href = url; } catch (e){}
  });
}
function smsDoApi(){
  smsSetStatus('<b>아직 자동 발송은 꺼져 있습니다.</b> 사업자등록증과 <b>발신번호 사전등록</b>(통신 3사 · 알리고/솔라피)이 끝나면, ' +
    '알리고 또는 솔라피에서 발급한 <b>API 키</b>를 연결하는 즉시 이 버튼이 켜집니다. 그때까지는 <b>번호 일괄 복사</b>와 <b>휴대폰 문자앱</b>을 써 주세요.', 'info');
}
function smsLoadLogs(){
  var host = $('#smsHistList');
  if (!host) return;
  var cnt = $('#smsHistCount');
  if (!adminHash){ host.innerHTML = '<div class="smsx-hist-empty">관리자 로그인이 풀렸습니다 — 다시 열어 주세요.</div>'; return; }
  host.innerHTML = '<div class="smsx-hist-empty">이력을 불러오는 중…</div>';
  smsCall('admin_sms_log_list', { p_site: SMSX.site, p_limit: 40 }).then(function(r){
    if (!r.ok){
      host.innerHTML = '<div class="smsx-hist-empty">' + smsErrorText(r.error) + '</div>';
      return;
    }
    var logs = (r.data && r.data.logs) || [];
    smsState.logs = logs;
    if (cnt) cnt.textContent = logs.length ? logs.length + '건' : '—';
    if (!logs.length){
      host.innerHTML = '<div class="smsx-hist-empty">아직 문자 발송 이력이 없습니다.<br>[문자 보내기]에서 이력을 저장하면 여기에 쌓입니다.</div>';
      return;
    }
    var modeLabel = { manual_copy: '번호 복사', device_sms: '휴대폰 문자앱', api_pending: 'API 대기', api_sent: 'API 발송' };
    host.innerHTML = logs.map(function(l){
      var nums = (l.recipients || []).map(function(x){ return x.phone; }).join(', ');
      var names = (l.recipients || []).slice(0, 6).map(function(x){ return x.name || smsPhoneText(x.phone); }).join(' · ');
      return '<article class="smsx-log" data-sms-log="' + smsEsc(l.id) + '">' +
        '<div class="smsx-log__hd">' +
          '<b>' + smsEsc(l.group_label || '안내 문자') + '</b>' +
          '<span class="smsx-tag' + (l.mode === 'device_sms' ? ' smsx-tag--dev' : (l.mode === 'api_sent' || l.mode === 'api_pending' ? ' smsx-tag--api' : '')) + '">' + smsEsc(modeLabel[l.mode] || l.mode) + '</span>' +
          '<span class="smsx-tag">' + (l.recipient_count || 0) + '명</span>' +
          '<time>' + smsEsc(smsNowText(l.created_at)) + '</time>' +
        '</div>' +
        '<p class="smsx-log__msg">' + smsEsc(l.message || '') + '</p>' +
        '<p class="smsx-log__msg" style="color:#6C7F75">' + smsEsc(names) + (l.recipient_count > 6 ? ' 외 ' + (l.recipient_count - 6) + '명' : '') + '</p>' +
        '<div class="smsx-log__acts">' +
          '<button type="button" data-sms-copy-nums="' + smsEsc(l.id) + '">📋 번호 복사</button>' +
          '<button type="button" data-sms-copy-msg="' + smsEsc(l.id) + '">📄 문구 복사</button>' +
        '</div>' +
        '<input type="hidden" data-sms-nums="' + smsEsc(l.id) + '" value="' + smsEsc(nums) + '" />' +
      '</article>';
    }).join('');
  });
}
function smsFindLog(id){
  var out = null;
  (smsState.logs || []).forEach(function(l){ if (String(l.id) === String(id)) out = l; });
  return out;
}
function smsWire(){
  var m = $('#smsModal');
  if (!m) return;
  var c = $('#smsClose'); if (c) c.addEventListener('click', smsCloseModal);
  var sc = $('#smsScrim'); if (sc) sc.addEventListener('click', smsCloseModal);
  var tw = $('#smsTabWrite'); if (tw) tw.addEventListener('click', function(){ smsTabTo('write'); });
  var th = $('#smsTabHist'); if (th) th.addEventListener('click', function(){ smsTabTo('hist'); });
  var grp = $('#smsGroups');
  if (grp) grp.addEventListener('click', function(e){
    var b = e.target && e.target.closest ? e.target.closest('[data-sms-group]') : null;
    if (!b) return;
    smsState.group = b.getAttribute('data-sms-group');
    smsSetStatus('', '');
    smsRenderGroups();
    smsRenderInfo();
  });
  var tpl = $('#smsTpl');
  if (tpl) tpl.addEventListener('change', function(){ smsPickTemplate(tpl.value); });
  var ta = $('#smsText');
  if (ta) ta.addEventListener('input', function(){ smsState.body = ta.value; smsRenderPreview(); smsSetStatus('', ''); });
  var bc = $('#smsBtnCopy'); if (bc) bc.addEventListener('click', smsDoCopy);
  var bd = $('#smsBtnDevice'); if (bd) bd.addEventListener('click', smsDoDevice);
  var ba = $('#smsBtnApi'); if (ba) ba.addEventListener('click', smsDoApi);
  var cm = $('#smsCopyMsg');
  if (cm) cm.addEventListener('click', function(){
    smsCopyText(String(smsState.body || ''), function(ok){
      smsSetStatus(ok
        ? '보낼 문구를 복사했습니다 — <b>{성명}</b> 같은 치환 자리는 대량문자 서비스의 치환 문법에 맞게 바꿔 주세요.'
        : '문구를 복사하지 못했습니다 — 위 문구 칸을 길게 눌러 직접 복사해 주세요.', ok ? 'ok' : 'bad');
    });
  });
  var hr = $('#smsHistRefresh'); if (hr) hr.addEventListener('click', smsLoadLogs);
  var hl = $('#smsHistList');
  if (hl) hl.addEventListener('click', function(e){
    var t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    var cn = t.closest('[data-sms-copy-nums]');
    if (cn){
      var l1 = smsFindLog(cn.getAttribute('data-sms-copy-nums'));
      if (l1) smsCopyText((l1.recipients || []).map(function(x){ return x.phone; }).join(', '), function(){});
      return;
    }
    var cm = t.closest('[data-sms-copy-msg]');
    if (cm){
      var l2 = smsFindLog(cm.getAttribute('data-sms-copy-msg'));
      if (l2) smsCopyText(l2.message || '', function(){});
    }
  });
  document.addEventListener('keydown', function(e){
    if (e.key !== 'Escape') return;
    var mm = $('#smsModal');
    if (mm && mm.classList.contains('on')) smsCloseModal();
  });
}

/* ---------------- 크로노스 — 안내 문자 발송 연결 ---------------- */
SMSX.site = 'kronos';
SMSX.title = '크로노스 안내 문자 발송';
SMSX.sub = 'KRONOS ADMIN · SMS';
SMSX.vars = ['성명', '대회명'];
SMSX.templates = [
  { key: 'entry_apply', label: '대회 접수 · 입금 안내',
    body: '[크로노스] {성명}님, {대회명} 접수가 완료되었습니다.\n입금 계좌와 입금자명을 확인해 주세요. 입금 확인 후 조편성이 확정됩니다.' },
  { key: 'entry_paid', label: '입금 확인 · 조편성 안내',
    body: '[크로노스] {성명}님, {대회명} 참가비 입금이 확인되었습니다.\n조편성과 시간표는 크로노스 홈페이지에서 확인하실 수 있습니다.' },
  { key: 'entry_notice', label: '대회 일정 · 집결 공지',
    body: '[크로노스] {대회명} 안내 말씀드립니다.\n\n· 집결 시간: \n· 장소: \n\n시간에 맞춰 도착해 주시기 바랍니다.' },
  { key: 'member_notice', label: '크로노스 공지 안내',
    body: '[크로노스] {성명}님, 안내 말씀드립니다.\n\n· \n\n문의: 크로노스 고객센터' }
];
SMSX.toast = function(t, s){ try { toast(t, s); } catch (e){} };

var smsMemberSel = {};   /* 회원 명단 — phone(숫자) → true */
var smsEntrySel = {};    /* 대회 접수 명단 — 접수번호 → true */

function smsMemberPeople(list){
  return (list || []).map(function(m){
    return { name: m.name, phone: m.phone, label: m.region || '', cert_no: '', tournament: '' };
  });
}
function smsEntryPeople(list){
  return (list || []).map(function(e){
    return { name: e.member_name, phone: e.member_phone, label: e.division || '',
             cert_no: '', tournament: e.tournament_name || '' };
  });
}
function smsMemberSelected(){
  return (adminData.members || []).filter(function(m){ return smsMemberSel[smsDigits(m.phone)]; });
}
function smsMemberGroups(){
  var all = adminData.members || [];
  var groups = [{ key: 'all', label: '전체 회원', people: smsMemberPeople(all) }];
  var byRegion = {}, order = [];
  all.forEach(function(m){
    var r = norm(m.region || '');
    if (!r) return;
    if (!byRegion[r]){ byRegion[r] = []; order.push(r); }
    byRegion[r].push(m);
  });
  order.sort(function(a, b){ return a.localeCompare(b, 'ko'); });
  order.forEach(function(r){ groups.push({ key: 'r:' + r, label: '지역 · ' + r, people: smsMemberPeople(byRegion[r]) }); });
  var sel = smsMemberSelected();
  if (sel.length) groups.unshift({ key: 'sel', label: '체크한 회원', people: smsMemberPeople(sel) });
  return groups;
}
function smsOpenMembers(opts){
  opts = opts || {};
  var all = adminData.members || [];
  if (!all.length && adminHash && !opts._retried){
    toast('회원 명단을 불러오는 중입니다', '잠시만 기다려 주세요 — 곧 문자 발송 창이 열립니다');
    var p = loadAdmMembers();
    var go = function(){ opts._retried = true; smsOpenMembers(opts); };
    if (p && p.then) p.then(function(){ setTimeout(go, 120); }); else setTimeout(go, 900);
    return;
  }
  if (!all.length){
    toast('회원 명단을 먼저 불러와 주세요', '잠시 후 다시 시도해 주세요');
    return;
  }
  var groups = smsMemberGroups();
  var region = norm(adminData.region || '');
  var def = opts.selected ? 'sel' : (region ? 'r:' + region : 'all');
  smsOpen({
    people: smsMemberPeople(all),
    groups: groups,
    defaultGroup: def,
    defaultTpl: 'member_notice',
    label: '크로노스 회원',
    title: '크로노스 회원 안내 문자',
    sub: 'KRONOS ADMIN · MEMBERS SMS'
  });
}
function smsEntryBase(){
  return (adminData.entries || []).filter(function(e){
    if (adminData.tour && String(e.tournament_name || '') !== adminData.tour) return false;
    return String(e.status || '') !== '취소';
  });
}
function smsEntryGroups(){
  var base = smsEntryBase();
  var groups = [
    { key: 'all', label: '전체 접수자', people: smsEntryPeople(base) },
    { key: 'pending', label: '입금대기만', people: smsEntryPeople(base.filter(function(e){ return (e.payment_status || 'pending') === 'pending'; })) },
    { key: 'paid', label: '입금완료(확정)만', people: smsEntryPeople(base.filter(function(e){ return e.payment_status === 'paid'; })) }
  ];
  var byDiv = {}, order = [];
  base.forEach(function(e){
    var d = norm(e.division || '');
    if (!d) return;
    if (!byDiv[d]){ byDiv[d] = []; order.push(d); }
    byDiv[d].push(e);
  });
  order.sort(function(a, b){ return a.localeCompare(b, 'ko'); });
  order.forEach(function(d){ groups.push({ key: 'd:' + d, label: '부문 · ' + d, people: smsEntryPeople(byDiv[d]) }); });
  var sel = base.filter(function(e){ return smsEntrySel[String(e.id)]; });
  if (sel.length) groups.unshift({ key: 'sel', label: '체크한 접수자', people: smsEntryPeople(sel) });
  return { base: base, groups: groups, sel: sel };
}
function smsOpenEntries(opts){
  opts = opts || {};
  var d = smsEntryGroups();
  if (!d.base.length){
    toast('대회 접수자가 없습니다', '대회 접수 명단을 먼저 확인해 주세요');
    return;
  }
  smsOpen({
    people: smsEntryPeople(d.base),
    groups: d.groups,
    defaultGroup: d.sel.length ? 'sel' : (opts.group || 'all'),
    defaultTpl: 'entry_apply',
    label: '대회 접수자' + (adminData.tour ? ' · ' + adminData.tour : ''),
    tournament: adminData.tour || '',
    title: '대회 접수자 안내 문자',
    sub: 'KRONOS ADMIN · ENTRY SMS'
  });
}
/* 선택 상태 → 버튼 */
function smsSyncMemberSel(){
  var n = smsMemberSelected().length;
  var b = $('#admSmsSel');
  if (b){
    b.disabled = !n;
    b.innerHTML = '💬 선택 인원 문자' + (n ? ' (' + n + ')' : '');
  }
}
function smsSyncEntrySel(){
  var n = smsEntryBase().filter(function(e){ return smsEntrySel[String(e.id)]; }).length;
  var b = $('#admSmsEntrySel');
  if (b){
    b.disabled = !n;
    b.innerHTML = '💬 선택 접수자 문자' + (n ? ' (' + n + ')' : '');
  }
}
function smsFillRegionFilter(){
  var sel = $('#admRegionFilter');
  if (!sel) return;
  var seen = {}, order = [];
  (adminData.members || []).forEach(function(m){
    var r = norm(m.region || '');
    if (!r || seen[r]) return;
    seen[r] = 1; order.push(r);
  });
  order.sort(function(a, b){ return a.localeCompare(b, 'ko'); });
  var cur = adminData.region || '';
  sel.innerHTML = '<option value="">전체 지역</option>' +
    order.map(function(r){ return '<option value="' + smsEsc(r) + '"' + (r === cur ? ' selected' : '') + '>' + smsEsc(r) + '</option>'; }).join('');
  sel.value = cur;
}
function smsWireMembers(){
  var b1 = $('#admSmsAll'); if (b1) b1.addEventListener('click', function(){ smsOpenMembers({}); });
  var b2 = $('#admSmsAll2'); if (b2) b2.addEventListener('click', function(){ smsOpenMembers({}); });
  var b3 = $('#admSmsSel'); if (b3) b3.addEventListener('click', function(){ smsOpenMembers({ selected: true }); });
  var b4 = $('#admSmsEntries'); if (b4) b4.addEventListener('click', function(){ smsOpenEntries({}); });
  var b5 = $('#admSmsEntrySel'); if (b5) b5.addEventListener('click', function(){ smsOpenEntries({}); });
  var rg = $('#admRegionFilter');
  if (rg) rg.addEventListener('change', function(){ adminData.region = rg.value; renderAdmData(); });
}
/*SMS-JS-END*/

  function init(){
    wireAdmin();
    try { smsWire(); } catch (e) {}
    loadContent();
    try { seasonApply(document.documentElement.classList.contains('xmas')); } catch (e){}
    try {
      if (window.KronosDB && window.KronosDB.addContentHandler){
        window.KronosDB.addContentHandler(function(map){ try { seasonFromMap(map); } catch (e){} });
      }
    } catch (e){}
    initGroupingPublic();
    try { wireScorecard(); } catch (e){}
    try { wirePar(); } catch (e){}
    try {
      if (window.KronosDB && window.KronosDB.addContentHandler){
        window.KronosDB.addContentHandler(function(){ scParCache = { raw: null, map: null }; scParPaintLive(); });
      }
    } catch (e){}
    try { wireScoreEntry(); } catch (e){}
    try { wireRefSheet(); } catch (e){}
    try { wireReferee(); } catch (e){}
    try { wireClub(); } catch (e){}
    try { wireHoleEdit(); } catch (e){}
    try { if (!refOpen()){ if (!scEntryOpen()){ if (!clubEntOpen()) lbWire(); } } } catch (e){}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

/* ---------- block 2 (원본 index.html 21334행) ---------- */
(function(){
  'use strict';
  var $ = function(s,c){ return (c||document).querySelector(s); };
  var $$ = function(s,c){ return Array.prototype.slice.call((c||document).querySelectorAll(s)); };
  var won = function(n){ return n.toLocaleString('ko-KR') + '원'; };

  /* ---------------- header / nav ---------------- */
  var header = $('#header');
  function onScroll(){ header.classList.toggle('solid', window.scrollY > 40); }
  window.addEventListener('scroll', onScroll, {passive:true}); onScroll();

  var menuBtn = $('#menuBtn'), mobileNav = $('#mobileNav');
  menuBtn.addEventListener('click', function(){
    var on = mobileNav.classList.toggle('on');
    menuBtn.setAttribute('aria-expanded', on ? 'true' : 'false');
  });
  $$('#mobileNav a').forEach(function(a){
    a.addEventListener('click', function(){ mobileNav.classList.remove('on'); menuBtn.setAttribute('aria-expanded','false'); });
  });

  /* 메뉴가 열려 있는 동안 body.mnav-open — 편의 버튼·배경음 말풍선이 메뉴를 가리지 않게 */
  if (mobileNav && window.MutationObserver){
    var syncMnav = function(){ document.body.classList.toggle('mnav-open', mobileNav.classList.contains('on')); };
    new MutationObserver(syncMnav).observe(mobileNav, {attributes:true, attributeFilter:['class']});
    syncMnav();
  }

  /* ---------------- 시니어 UX · 큰 글씨 모드 ---------------- */
  (function(){
    var KEY = 'kronos_bigtext';
    var toggles = $$('[data-bigtext-toggle]');
    if (!toggles.length) return;
    function paint(on){
      toggles.forEach(function(t){
        t.setAttribute('aria-pressed', on ? 'true' : 'false');
        t.setAttribute('aria-label', on ? '본문 글씨를 원래 크기로 되돌리기' : '본문 글씨를 크게 보기');
        var a = t.querySelector('[data-bt-a]'); if (a) a.textContent = on ? '가−' : '가+';
        var l = t.querySelector('[data-bt-t]'); if (l) l.textContent = on ? (t.dataset.labelOn || '원래 크기') : (t.dataset.labelOff || '큰 글씨');
        var st = t.querySelector('[data-bt-s]'); if (st) st.textContent = on ? '켜짐' : '꺼짐';
      });
    }
    function setBig(on){
      document.documentElement.classList.toggle('bigtext', !!on);
      try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e){}
      paint(!!on);
    }
    var on = document.documentElement.classList.contains('bigtext');
    if (!on){ try { on = localStorage.getItem(KEY) === '1'; } catch (e){} if (on) document.documentElement.classList.add('bigtext'); }
    paint(on);
    toggles.forEach(function(t){
      t.addEventListener('click', function(){
        var next = !document.documentElement.classList.contains('bigtext');
        setBig(next);
        if (t.classList.contains('mnav-bigtext')){ mobileNav.classList.remove('on'); menuBtn.setAttribute('aria-expanded','false'); }
      });
    });
  })();

  /* ---------------- 시니어 UX · 맨 위로 ---------------- */
  (function(){
    var btn = document.getElementById('toTop');
    if (!btn) return;
    function onScroll2(){ btn.classList.toggle('on', window.scrollY > 360); }
    window.addEventListener('scroll', onScroll2, {passive:true}); onScroll2();
    btn.addEventListener('click', function(){
      try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e){ window.scrollTo(0, 0); }
    });
    /* BGM 플레이어(펼침·접힘·앱 설치 카드로 위로 비켜짐) 높이를 실측해
       항상 플레이어 '바로 위'에 놓습니다 — 겹침 없이 어디서나 누를 수 있게. */
    var saga = document.getElementById('sagaPlayer');
    if (saga){
      var bub = document.getElementById('sagaBubble');
      var place = function(){
        var r = saga.getBoundingClientRect();
        if (!r.height) return;
        var top = r.top;
        if (bub && getComputedStyle(bub).display !== 'none'){
          var br = bub.getBoundingClientRect();
          if (br.height) top = Math.min(top, br.top);
        }
        var mq = window.matchMedia('(max-width:760px)').matches;
        var bottom = Math.max(mq ? 80 : 88, Math.round(window.innerHeight - top + 10));
        btn.style.bottom = bottom + 'px';
        btn.style.right = (mq ? 14 : 22) + 'px';
      };
      place();
      setTimeout(place, 600);
      setTimeout(place, 2000);
      window.addEventListener('resize', place, {passive:true});
      window.addEventListener('orientationchange', function(){ setTimeout(place, 250); });
      if (window.MutationObserver){
        new MutationObserver(place).observe(saga, {attributes:true, attributeFilter:['class']});
        new MutationObserver(place).observe(document.body, {attributes:true, attributeFilter:['class']});
        if (bub) new MutationObserver(place).observe(bub, {attributes:true, attributeFilter:['class']});
      }
    }
  })();

  /* ---------------- reveal ---------------- */
  var rvEls = $$('.rv');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(en){ if (en.isIntersecting){ en.target.classList.add('in'); io.unobserve(en.target); } });
    }, {threshold:.12, rootMargin:'0px 0px -8% 0px'});
    rvEls.forEach(function(el){ io.observe(el); });
  } else {
    rvEls.forEach(function(el){ el.classList.add('in'); });
  }

  /* ---------------- toast ---------------- */
  var toast = $('#toast'), toastMsg = $('#toastMsg'), toastSub = $('#toastSub'), toastT;
  function showToast(msg, sub){
    toastMsg.childNodes[0].nodeValue = msg;
    toastSub.textContent = sub || '';
    toast.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(function(){ toast.classList.remove('on'); }, 3400);
  }

  /* ---------------- store filter ---------------- */
  $$('.filters .chip').forEach(function(chip){
    chip.addEventListener('click', function(){
      $$('.filters .chip').forEach(function(c){ c.setAttribute('aria-pressed','false'); });
      chip.setAttribute('aria-pressed','true');
      var f = chip.dataset.filter;
      $$('#products .product').forEach(function(p){
        var show = (f === 'all' || p.dataset.cat === f);
        p.style.display = show ? '' : 'none';
      });
    });
  });

  /* ---------------- cart ---------------- */
  var PRODUCTS = {
    cap:{name:'크로노스 투어 볼캡 네이비', opt:'네이비 / 프리사이즈', price:39000, img:'assets/products/cap.jpg'},
    bucket:{name:'크로노스 필드 벙거지 네이비', opt:'네이비 / 프리사이즈', price:42000, img:'assets/products/bucket.jpg'},
    beanie:{name:'크로노스 윈터 니트 비니 네이비', opt:'네이비 / 프리사이즈', price:35000, img:'assets/products/beanie.jpg'},
    ballgreen:{name:'크로노스 KPPGF 공인구 딥그린 에디션', opt:'2구 1세트 / 딥그린', price:24000, img:'assets/products/ball_green.jpg'},
    ballnajeon:{name:'크로노스 한국 전통 자개농 에디션', opt:'2구 1세트 / 흑칠·아이보리', price:38000, img:'assets/products/ball_najeon_ivory.jpg'}
  };
  var cart = {};          /* id -> qty */
  var cartEl = $('#cart'), scrim = $('#scrim'), cartList = $('#cartList');
  var cartCountEl = $('#cartCount'), cartTotalEl = $('#cartTotal'), cartTitleCount = $('#cartTitleCount');

  function cartQtyTotal(){ var n=0; for (var k in cart) n += cart[k]; return n; }
  function cartSum(){ var s=0; for (var k in cart) s += cart[k]*PRODUCTS[k].price; return s; }

  function renderCart(){
    var n = cartQtyTotal();
    cartCountEl.textContent = n;
    cartCountEl.classList.toggle('on', n > 0);
    cartTitleCount.textContent = n + ' ITEMS';
    cartTotalEl.textContent = won(cartSum());
    cartList.innerHTML = '';
    if (!n){
      var d = document.createElement('div');
      d.className = 'cart__empty';
      d.innerHTML = '<span class="ico">◌</span><div>장바구니가 비어 있습니다.<br />제품 스토어에서 마음에 드는 라인업을 담아 보세요.</div>';
      cartList.appendChild(d);
      return;
    }
    Object.keys(cart).forEach(function(id){
      var p = PRODUCTS[id], q = cart[id];
    if (!p) return;
      var row = document.createElement('div');
      row.className = 'ci';
      row.innerHTML =
        '<div class="ci__img"><img src="'+p.img+'" alt="" /></div>' +
        '<div class="ci__main">' +
          '<p class="ci__name">'+p.name+'</p>' +
          '<p class="ci__opt">'+p.opt+'</p>' +
          '<div class="ci__row">' +
            '<div class="stepper">' +
              '<button type="button" aria-label="수량 줄이기" data-cq="'+id+'" data-d="-1">−</button>' +
              '<output>'+q+'</output>' +
              '<button type="button" aria-label="수량 늘리기" data-cq="'+id+'" data-d="1">+</button>' +
            '</div>' +
            '<span class="ci__price">'+won(p.price*q)+'</span>' +
          '</div>' +
        '</div>';
      cartList.appendChild(row);
    });
  }

  function openCart(){
    cartEl.classList.add('on'); scrim.classList.add('on');
    cartEl.setAttribute('aria-hidden','false');
    document.body.style.overflow = 'hidden';
  }
  function closeCart(){
    cartEl.classList.remove('on'); scrim.classList.remove('on');
    cartEl.setAttribute('aria-hidden','true');
    document.body.style.overflow = '';
  }
  $('#cartBtn').addEventListener('click', openCart);
  $('#cartClose').addEventListener('click', closeCart);
  scrim.addEventListener('click', closeCart);
  document.addEventListener('keydown', function(e){ if (e.key === 'Escape') closeCart(); });

  /* product steppers */
  $$('.stepper[data-step]').forEach(function(st){
    var out = st.querySelector('output'), qty = 1;
    st.addEventListener('click', function(e){
      var b = e.target.closest('button'); if (!b) return;
      qty = Math.max(1, Math.min(20, qty + Number(b.dataset.d)));
      out.textContent = qty;
    });
    st.getQty = function(){ return qty; };
    st.resetQty = function(){ qty = 1; out.textContent = 1; };
  });

  $$('.btn-add').forEach(function(btn){
    btn.addEventListener('click', function(){
      var id = btn.dataset.add;
      var st = document.querySelector('.stepper[data-step="'+id+'"]');
      var qty = st && st.getQty ? st.getQty() : 1;
      cart[id] = (cart[id] || 0) + qty;
      renderCart();
      showToast('장바구니에 담았습니다', '사업자 등록 및 통신판매업 신고 후 정식 결제 오픈 예정');
      if (st && st.resetQty) st.resetQty();
      var badge = cartCountEl;
      badge.style.transform = 'scale(1.25)';
      setTimeout(function(){ badge.style.transform = ''; }, 180);
    });
  });

  cartList.addEventListener('click', function(e){
    var b = e.target.closest('button[data-cq]'); if (!b) return;
    var id = b.dataset.cq;
    cart[id] = (cart[id] || 0) + Number(b.dataset.d);
    if (cart[id] <= 0) delete cart[id];
    renderCart();
  });

  renderCart();

  /* 관리자 편집(DB 문구)과 장바구니 상품명·가격 동기화 */
  window.KronosDB.setContentHandler(function(map){
    if (!map) return;
    var changed = false;
    Object.keys(PRODUCTS).forEach(function(id){
      var p = PRODUCTS[id];
      var nm = map['product.' + id + '.name'];
      var pr = map['product.' + id + '.price'];
      if (nm && nm !== p.name){ p.name = nm; changed = true; }
      if (pr){
        var n = Number(String(pr).replace(/[^0-9]/g, ''));
        if (n > 0 && n !== p.price){ p.price = n; changed = true; }
      }
    });
    if (changed) renderCart();
  });

  /* ---------------- 가치 라운지(진단기) 연동 API ---------------- */
  window.KronosShop = {
    add: function(id, qty){
      if (!PRODUCTS[id]) return false;
      cart[id] = (cart[id] || 0) + (Math.max(1, Number(qty) || 1));
      renderCart();
      showToast('장바구니에 담았습니다', PRODUCTS[id].name + ' · 정식 결제는 사업자 등록 후 오픈');
      var badge = cartCountEl;
      badge.style.transform = 'scale(1.25)';
      setTimeout(function(){ badge.style.transform = ''; }, 180);
      return true;
    },
    open: openCart,
    view: function(id){
      var art = document.querySelector('#products .product[data-id="' + id + '"]');
      if (!art) return;
      var chip = document.querySelector('.filters .chip[data-filter="' + art.dataset.cat + '"]');
      if (chip) chip.click();
      var y = art.getBoundingClientRect().top + window.pageYOffset - 96;
      window.scrollTo({ top: y, behavior: 'smooth' });
      art.classList.remove('vt-flash');
      void art.offsetWidth;
      art.classList.add('vt-flash');
      setTimeout(function(){ art.classList.remove('vt-flash'); }, 1800);
    }
  };

  /* 공지 배너 닫기 */
  var noticeBar = $('#noticeBar');
  if (noticeBar){
    var noticeClose = $('#noticeClose');
    if (noticeClose) noticeClose.addEventListener('click', function(){ noticeBar.style.display = 'none'; });
  }

  /* ============================================================
     SMART SCORING · 18홀 · KPPGF 규정집 제20조 백카운트
     ============================================================ */
  var SC_PAR = [3,4,3,4,5,3,4,3,4, 4,3,4,3,4,5,3,4,3];
  var SC_TOTPAR = 66;
  var SC_SEED = [
    {no:101,name:'김도현',club:'대구 연합',s:[4,4,1,5,6,3,5,3,4, 4,3,4,3,4,5,3,4,3]},
    {no:102,name:'윤세라',club:'경산 연합',s:[4,4,3,4,5,3,4,3,4, 4,3,4,3,4,5,3,4,4]},
    {no:103,name:'박서준',club:'경북 파크골프협회',s:[3,4,3,4,5,3,4,3,4, 4,3,4,3,5,5,4,4,3]},
    {no:104,name:'정민석',club:'대구 연합',s:[4,4,3,5,5,3,4,3,4, 5,3,4,3,4,5,3,4,4]},
    {no:105,name:'이하늘',club:'구미 클럽',s:[4,4,4,4,5,3,4,3,4, 4,3,4,3,5,5,3,4,4]},
    {no:106,name:'강태윤',club:'칠곡 클럽',s:[4,4,4,4,5,4,4,4,4, 4,3,3,4,4,5,4,4,4]},
    {no:107,name:'한지훈',club:'안동 클럽',s:[4,4,4,4,5,3,4,4,4, 4,3,4,3,5,5,4,4,4]},
    {no:108,name:'최유진',club:'포항 파크골프',s:[4,4,4,4,5,3,4,3,4, 4,4,4,4,4,5,4,4,4]}
  ];
  function scCloneSeed(){
    return SC_SEED.map(function(p){ return {no:p.no, name:p.name, club:p.club, s:p.s.slice()}; });
  }
  var scData = scCloneSeed();
  var scSel = 0;
  var scPendingRecord = null;

  function scSum(a, from, to){
    var t = 0; for (var i = from; i < to; i++) t += (a[i] || 0); return t;
  }
  function scInfo(p){
    var front = scSum(p.s, 0, 9), back = scSum(p.s, 9, 18), tot = front + back;
    return {
      front: front, back: back, tot: tot, diff: tot - SC_TOTPAR,
      bk: [scSum(p.s, 15, 18), scSum(p.s, 12, 18), scSum(p.s, 9, 18), tot]
    };
  }
  function scDiff(v){ return v === 0 ? 'E' : (v > 0 ? '+' + v : String(v)); }
  function scRows(){
    var rows = scData.map(function(p, i){ var x = scInfo(p); x.p = p; x.i = i; return x; });
    rows.sort(function(a, b){
      if (a.tot !== b.tot) return a.tot - b.tot;
      for (var k = 0; k < 3; k++) if (a.bk[k] !== b.bk[k]) return a.bk[k] - b.bk[k];
      return a.p.no - b.p.no;
    });
    var prevTot = null, prevRank = 0;
    rows.forEach(function(r, i){
      r.rank = (prevTot === r.tot) ? prevRank : i + 1;
      r.tied = rows.filter(function(o){ return o.tot === r.tot; }).length > 1;
      prevTot = r.tot; prevRank = r.rank;
    });
    return rows;
  }
  function scTieSummary(rows){
    var groups = {}, order = [];
    rows.forEach(function(r){
      if (!groups[r.tot]){ groups[r.tot] = []; order.push(r.tot); }
      groups[r.tot].push(r);
    });
    var parts = [];
    order.forEach(function(t){
      var g = groups[t];
      if (g.length < 2) return;
      var steps = [];
      for (var i = 1; i < g.length; i++){
        var a = g[i-1], b = g[i], s = 18;
        if (a.bk[0] !== b.bk[0]) s = 3;
        else if (a.bk[1] !== b.bk[1]) s = 6;
        else if (a.bk[2] !== b.bk[2]) s = 9;
        if (steps.indexOf(s) < 0) steps.push(s);
      }
      var label = steps.map(function(n){ return n === 18 ? '서든데스' : n + '홀'; }).join('·');
      parts.push(t + '타 ' + g.length + '명 → ' + label + ' 백카운트');
    });
    return parts.length ? ('동타 ' + parts.length + '구간 · ' + parts.join(' / ')) : '현재 동타 없음 — 총타수 순서';
  }

  function scRenderChips(){
    var box = $('#scChips'); if (!box) return;
    box.innerHTML = '';
    scData.forEach(function(p, i){
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'sc-chip'; b.textContent = p.name;
      b.setAttribute('aria-pressed', i === scSel ? 'true' : 'false');
      b.addEventListener('click', function(){ scSel = i; scRenderCard(); });
      box.appendChild(b);
    });
  }
  function scPaintSummary(){
    var box = $('#scSum'); if (!box) return;
    var p = scData[scSel], x = scInfo(p), rows = scRows(), rank = 1, tied = false;
    rows.forEach(function(r){ if (r.i === scSel){ rank = r.rank; tied = r.tied; } });
    var cls = x.diff < 0 ? ' under' : (x.diff > 0 ? ' over' : '');
    box.innerHTML =
      '<div><small>총타수</small><b>' + x.tot + '<em>타</em></b></div>' +
      '<div><small>파 대비</small><b class="' + (cls ? cls.slice(1) : '') + '">' + scDiff(x.diff) + '<em>파66</em></b></div>' +
      '<div><small>현재 순위</small><b>' + (tied ? 'T' : '') + rank + '<em>/ ' + scData.length + '명</em></b></div>' +
      '<div><small>백카운트 3H</small><b>' + x.bk[0] + '<em>타</em></b></div>';
  }
  function scRenderNine(sel, off, label){
    var box = $(sel); if (!box) return;
    var p = scData[scSel], s = p.s;
    var sum = scSum(s, off, off + 9), par = scSum(SC_PAR, off, off + 9);
    var html = '<div class="sc-nine-cap"><b>' + label + '</b><span>' + sum + '타 · 파 ' + par + '</span></div>';
    html += '<table class="sc-nine"><thead><tr><th class="lbl"></th>';
    for (var i = 1; i <= 9; i++) html += '<th>' + i + '</th>';
    html += '</tr></thead><tbody><tr class="par"><td class="lbl">PAR</td>';
    for (i = 0; i < 9; i++) html += '<td>' + SC_PAR[off + i] + '</td>';
    html += '</tr><tr>';
    for (i = 0; i < 9; i++){
      var idx = off + i, v = s[idx], pr = SC_PAR[idx];
      var cls = 'sc-in' + (v < pr ? ' under' : '') + (v > pr ? ' over' : '') + (v === 1 ? ' hio' : '');
      html += '<td><input class="' + cls + '" type="number" inputmode="numeric" min="1" max="20" step="1" value="' + v + '" data-i="' + idx + '" aria-label="' + (idx + 1) + '번 홀 타수" /></td>';
    }
    html += '</tr></tbody></table>';
    box.innerHTML = html;
  }
  function scPaintHio(){
    var box = $('#scHio'); if (!box) return;
    var p = scData[scSel], holes = [];
    p.s.forEach(function(v, i){ if (v === 1) holes.push(i + 1); });
    if (!holes.length){ box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = '<b>🎯 홀인원 · ' + holes.join(', ') + '번 홀</b>' +
      '<span>명예의 전당과 내 파크골프 기록관에 남겨 보세요.</span>' +
      '<button type="button">기록관에 등록 →</button>';
    box.querySelector('button').addEventListener('click', function(){ scToRecord(true, holes[0]); });
  }
  function scRenderBoard(){
    var body = $('#scBoardBody'); if (!body) return;
    var rows = scRows(), html = '';
    rows.forEach(function(r){
      html += '<tr class="sc-row' + (r.tied ? ' tied' : '') + '" data-i="' + r.i + '" tabindex="0">' +
        '<td><span class="rank ' + (r.rank <= 3 ? 'rk' + r.rank : '') + '">' + (r.tied ? 'T' : '') + r.rank + '</span></td>' +
        '<td><span class="pname">' + r.p.name + '</span><span class="pclub">' + r.p.no + ' · ' + r.p.club + '</span></td>' +
        '<td class="num"><span class="tot">' + r.tot + '</span></td>' +
        '<td class="num">' + scDiff(r.diff) + '</td>' +
        '<td class="num sc-bk">' + r.bk[0] + '</td>' +
        '<td class="num sc-bk">' + r.bk[1] + '</td>' +
        '<td class="num sc-bk">' + r.bk[2] + '</td>' +
      '</tr>';
    });
    body.innerHTML = html;
    var note = $('#scTieNote');
    if (note) note.textContent = scTieSummary(rows);
  }
  function scRenderCard(){
    scRenderChips();
    scPaintSummary();
    scRenderNine('#scNineFront', 0, '전반 9홀');
    scRenderNine('#scNineBack', 9, '후반 9홀');
    scPaintHio();
    scRenderBoard();
  }

  function scFillRecord(){
    if (!scPendingRecord) return;
    var form = document.getElementById('hofForm');
    if (!form) return;
    var d = scPendingRecord; scPendingRecord = null;
    var f = document.getElementById('hofStrokes');
    if (f){ f.value = d.tot; f.dispatchEvent(new Event('input', {bubbles:true})); }
    var c = document.getElementById('hofCourse');
    if (c && !c.value) c.value = '크로노스 스마트 스코어링 (시연)';
    var r = document.querySelector('input[name="hofType"][value="18"]');
    if (r) r.checked = true;
    if (d.hio){ var h = document.getElementById('hofHio'); if (h) h.checked = true; }
    if (form.scrollIntoView) form.scrollIntoView({behavior:'smooth', block:'center'});
    showToast('스코어카드를 기록관 등록 양식에 채웠습니다', d.name + ' · ' + d.tot + '타' + (d.hio ? ' · 홀인원 ' + d.hole + '번 홀' : ''));
  }
  function scToRecord(isHio, hole){
    var p = scData[scSel], x = scInfo(p);
    scPendingRecord = {name:p.name, tot:x.tot, hio:!!isHio, hole:hole};
    var rec = document.getElementById('records');
    if (rec && rec.scrollIntoView) rec.scrollIntoView({behavior:'smooth', block:'start'});
    setTimeout(function(){
      var cta = document.querySelector('[data-hof-cta]');
      if (cta) cta.click();
      setTimeout(function(){
        if (document.getElementById('hofForm')) scFillRecord();
        else showToast('로그인하면 시연 스코어가 기록관에 연결됩니다', '명예의 전당 기록관은 크로노스 회원 로그인 후 이용할 수 있습니다');
      }, 420);
    }, 380);
  }

  var scWidget = $('#widget');
  if (scWidget){
    $$('.sw-tab', scWidget).forEach(function(t){
      t.addEventListener('click', function(){
        $$('.sw-tab', scWidget).forEach(function(x){ x.setAttribute('aria-selected', 'false'); });
        t.setAttribute('aria-selected', 'true');
        $$('.sw-pane', scWidget).forEach(function(p){ p.classList.remove('on'); });
        var key = t.getAttribute('data-sc-tab');
        var pane = document.getElementById('sc-' + key);
        if (pane) pane.classList.add('on');
        if (key === 'board') scRenderBoard();
        if (key === 'card') scRenderCard();
      });
    });
  }

  var scCardPane = $('#sc-card');
  if (scCardPane){
    scCardPane.addEventListener('input', function(e){
      var inp = e.target;
      if (!inp || !inp.classList || !inp.classList.contains('sc-in')) return;
      var i = Number(inp.getAttribute('data-i'));
      var v = parseInt(inp.value, 10);
      if (!isFinite(v) || v < 1) return;
      if (v > 20){ v = 20; inp.value = '20'; }
      scData[scSel].s[i] = v;
      var par = SC_PAR[i];
      inp.className = 'sc-in' + (v < par ? ' under' : '') + (v > par ? ' over' : '') + (v === 1 ? ' hio' : '');
      scPaintSummary();
      scPaintHio();
      scRenderBoard();
    });
    scCardPane.addEventListener('focusout', function(e){
      var inp = e.target;
      if (!inp || !inp.classList || !inp.classList.contains('sc-in')) return;
      var i = Number(inp.getAttribute('data-i'));
      var v = parseInt(inp.value, 10);
      if (!isFinite(v) || v < 1) inp.value = scData[scSel].s[i];
    });
  }

  var scBoardBody = $('#scBoardBody');
  if (scBoardBody){
    scBoardBody.addEventListener('click', function(e){
      var tr = e.target.closest('tr[data-i]'); if (!tr) return;
      scSel = Number(tr.getAttribute('data-i'));
      var tab = document.querySelector('.sw-tab[data-sc-tab="card"]');
      if (tab) tab.click();
    });
    scBoardBody.addEventListener('keydown', function(e){
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var tr = e.target.closest('tr[data-i]'); if (!tr) return;
      e.preventDefault();
      scSel = Number(tr.getAttribute('data-i'));
      var tab = document.querySelector('.sw-tab[data-sc-tab="card"]');
      if (tab) tab.click();
    });
  }

  var scToRoomBtn = $('#scToRoom');
  if (scToRoomBtn) scToRoomBtn.addEventListener('click', function(){ scToRecord(false, null); });
  var scResetBtn = $('#scReset');
  if (scResetBtn) scResetBtn.addEventListener('click', function(){
    scData = scCloneSeed(); scSel = 0; scRenderCard();
    showToast('샘플 스코어를 초기화했습니다', '동타 3구간이 백카운트로 갈리는 시연 데이터입니다');
  });
  document.addEventListener('kronos:session', function(){ setTimeout(scFillRecord, 600); });

  if ($('#scSum')) scRenderCard();

  /* --- join --- */
  $('#joinForm').addEventListener('submit', function(e){
    e.preventDefault();
    var name = $('#jName').value.trim(), club = $('#jClub').value.trim(), div = $('#jDiv').value;
    if (!name || !club) return;
    var no = 100 + Math.floor(Math.random()*900);
    var done = $('#joinDone');
    done.innerHTML = '<b>체험용 시안입니다 — 실제 접수되지 않았습니다.</b>' + name + ' · ' + club + ' · ' + div + '<br />실제 접수는 아래 <a href="#tournaments" style="color:inherit;font-weight:800;text-decoration:underline">전국대회 접수 창구</a>에서 회원 로그인 후 진행해 주세요.';
    done.classList.add('on');
    showToast('체험용 시안입니다 — 실제 접수되지 않았습니다', '전국대회 접수는 실제 접수 창구에서 진행해 주세요');
  });

  /* --- contact · 문의 접수 (DB kronos_inquiry_submit / 연결 안 되면 이 브라우저 저장) --- */
  var INQ_KEY = 'kronos_inquiries_v1';
  function inqSession(){
    try {
      var s = readJSON(localStorage, SESSION_KEY) || readJSON(sessionStorage, SESSION_KEY);
      return (s && (s.phone || s.id)) ? s : null;
    } catch (e) { return null; }
  }
  function inqLocalRead(){
    try {
      var raw = JSON.parse(localStorage.getItem(INQ_KEY) || 'null');
      return raw && Array.isArray(raw.items) ? raw.items : (Array.isArray(raw) ? raw : []);
    } catch (e) { return []; }
  }
  function inqLocalSave(o){
    try {
      var items = inqLocalRead();
      items.unshift(o);
      localStorage.setItem(INQ_KEY, JSON.stringify({ v: 1, items: items }));
    } catch (e) {}
  }
  function prettyPhone(v){
    var d = digits(v);
    if (d.length === 11) return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
    if (d.length === 10) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
    return String(v || '').trim();
  }
  function contactErr(msg){
    var el = $('#cErr');
    if (!el) return;
    el.textContent = msg || '';
    el.classList.toggle('on', !!msg);
  }
  /* 로그인 상태면 이름·연락처·이메일을 자동으로 채우고, 로그아웃하면 자동으로 채운 값만 비웁니다. */
  function contactPrefill(){
    var s = inqSession(), note = $('#cMemberNote');
    if (!s){
      if (note) note.classList.remove('on');
      /* 로그아웃·비로그인 전환 시에는 자동으로 채운 칸만 비웁니다.
         사용자가 직접 고쳐 쓴 칸(input 이벤트로 prefilled 표시가 지워진 칸)은 건드리지 않습니다. */
      ['#cName', '#cPhone', '#cEmail'].forEach(function(sel){
        var el = $(sel);
        if (!el || el.dataset.prefilled !== '1') return;
        el.value = '';
        delete el.dataset.prefilled;
      });
      return;
    }
    var nm = $('#cName'), ph = $('#cPhone'), em = $('#cEmail');
    if (nm && !nm.value.trim()){ nm.value = s.name || ''; nm.dataset.prefilled = '1'; }
    if (ph && !ph.value.trim()){ ph.value = prettyPhone(s.phone || s.id || ''); ph.dataset.prefilled = '1'; }
    if (em && !em.value.trim()){ em.value = s.email || ''; em.dataset.prefilled = '1'; }
    if (note) note.classList.add('on');
  }
  document.addEventListener('kronos:session', contactPrefill);
  setTimeout(contactPrefill, 0);   /* 이 블록 뒤쪽에서 세션·키가 준비된 다음 실행 */
  /* 입력을 다시 시작하면 이전 오류 안내를 지웁니다. 직접 고쳐 쓴 칸은 자동 채움 표시를 지웁니다. */
  ['#cName', '#cPhone', '#cEmail', '#cBody'].forEach(function(sel){
    var el = $(sel);
    if (el) el.addEventListener('input', function(){ contactErr(''); delete el.dataset.prefilled; });
  });

  $('#contactForm').addEventListener('submit', function(e){
    e.preventDefault();
    var form = this;
    var name  = ($('#cName').value || '').trim();
    var phone = digits($('#cPhone').value || '');
    var email = ($('#cEmail').value || '').trim();
    var cat   = ($('#cType').value || '기타').trim();
    var title = ($('#cTitle').value || '').trim();
    var body  = ($('#cBody').value || '').trim();

    contactErr('');
    if (!name){ contactErr('이름을 입력해 주세요'); $('#cName').focus(); return; }
    if (phone.length < 9 || phone.length > 11){ contactErr('연락처를 정확히 입력해 주세요 (010-0000-0000)'); $('#cPhone').focus(); return; }
    if (email && !isEmail(email)){ contactErr('이메일 형식을 확인해 주세요'); $('#cEmail').focus(); return; }
    if (body.length < 5){ contactErr('문의 내용을 5자 이상 적어 주세요'); $('#cBody').focus(); return; }
    var pv = $('#cPrivacy');
    if (!pv || !pv.checked){ contactErr('[필수] 개인정보 수집·이용에 동의해 주세요'); if (pv) pv.focus(); return; }

    var btn = $('#cSubmit'), label = btn ? btn.textContent : '';
    if (btn){ btn.disabled = true; btn.textContent = '접수 중…'; }
    var done = function(){ if (btn){ btn.disabled = false; btn.textContent = label; } };
    var s = inqSession();

    var cleared = function(){
      form.reset();
      contactPrefill();
      try { document.dispatchEvent(new CustomEvent('kronos:inquiry')); } catch (err) {}
    };
    var saveLocal = function(){
      done();
      inqLocalSave({
        id: 'local-' + Date.now(), author_name: name, author_phone: phone, author_email: email,
        category: cat, title: title || body.slice(0, 60), content: body,
        status: 'pending', answer: '', answered_at: null,
        created_at: new Date().toISOString(), is_member: !!s, local: true
      });
      cleared();
      showToast('문의를 이 브라우저에 저장했습니다',
        '지금은 회원 서버에 연결할 수 없습니다 · supabase/add_inquiries.sql 을 실행하면 DB로 접수됩니다');
    };

    var api = window.KronosDB && window.KronosDB.rpc;
    if (!api){ saveLocal(); return; }

    api('kronos_inquiry_submit', {
      p_name: name, p_phone: phone, p_email: email, p_category: cat,
      p_title: title, p_content: body,
      p_member_phone: s ? digits(s.phone || s.id || '') : null,
      p_pw_hash: s ? String(s.hash || '') : null,
      p_privacy_agreed: !!(pv && pv.checked)
    }).then(function(r){
      var d = (r && r.data) || {};
      if (r && r.ok && d.ok){
        done();
        cleared();
        showToast('문의가 접수되었습니다', s
          ? '답변은 마이페이지 · 내 문의 내역에서 확인하실 수 있습니다'
          : '영업일 기준 1~2일 안에 남겨 주신 연락처로 안내드립니다');
        return;
      }
      if (d.error === 'DUPLICATE'){
        done();
        showToast('이미 접수된 문의입니다', '같은 내용이 1분 안에 접수되어 한 건으로 처리했습니다');
        return;
      }
      if (d.error === 'CONTENT_REQUIRED'){ done(); contactErr('문의 내용을 입력해 주세요'); return; }
      if (d.error === 'NAME_REQUIRED'){ done(); contactErr('이름을 입력해 주세요'); return; }
      if (d.error === 'PHONE_INVALID'){ done(); contactErr('연락처를 정확히 입력해 주세요'); return; }
      if (d.error === 'EMAIL_INVALID'){ done(); contactErr('이메일 형식을 확인해 주세요'); return; }
      if (!r || r.offline || r.status === 404 || r.status === 400 || r.status === 0){ saveLocal(); return; }
      done();
      showToast('문의를 접수하지 못했습니다', '잠시 후 다시 시도해 주세요');
    }).catch(function(){ saveLocal(); });
  });

  /* ============================ AUTH · 로그인 / 회원가입 (체험용) ============================ */
  var MEMBER_KEY = 'kronos_member_v1', SESSION_KEY = 'kronos_session_v1';
  var authModal = $('#authModal'), authScrim = $('#authScrim');
  var authBody = authModal.querySelector('.auth-body');
  var member = null, session = null;

  function readJSON(store, key){
    try { var v = store.getItem(key); return v ? JSON.parse(v) : null; } catch(e){ return null; }
  }
  function writeJSON(store, key, val){
    try { if (val) store.setItem(key, JSON.stringify(val)); else store.removeItem(key); } catch(e){}
  }
  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
    });
  }
  member  = readJSON(localStorage, MEMBER_KEY);
  session = readJSON(localStorage, SESSION_KEY) || readJSON(sessionStorage, SESSION_KEY);

  function nameLabel(n){ n = n || '회원'; return n === '회원' ? '회원님' : n + ' 님'; }
  function digits(v){ return String(v == null ? '' : v).replace(/\D/g, ''); }
  function isEmail(v){ return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || '')); }
  function keyOf(v){ v = String(v || '').trim(); return v.indexOf('@') > -1 ? v.toLowerCase() : digits(v); }
  function memberMatches(m, id){
    if (!m) return false;
    var k = keyOf(id); if (!k) return false;
    return digits(m.phone) === k || (!!m.email && String(m.email).toLowerCase() === k);
  }
  function fmtPhone(v){
    var d = digits(v).slice(0, 11);
    if (d.length < 4) return d;
    if (d.length < 8) return d.slice(0,3) + '-' + d.slice(3);
    return d.slice(0,3) + '-' + d.slice(3, d.length - 4) + '-' + d.slice(-4);
  }

  /* --- 프로필 사진 (이 기기 우선 · 서버 RPC 되면 DB 에도 저장) --- */
  var AVATAR_KEY = 'kronos_avatars_v1', AVATAR_MAX_FILE = 12 * 1024 * 1024;
  var avatarMem = {}; /* 저장 공간이 부족해도 이번 화면에서는 바로 보이도록 */
  function avatarStore(){
    var s = readJSON(localStorage, AVATAR_KEY);
    return (s && typeof s === 'object' && !Array.isArray(s)) ? s : {};
  }
  function avatarKey(){
    if (session && session.phone) return digits(session.phone);
    if (session && session.id) return digits(session.id);
    if (member && member.phone) return digits(member.phone);
    return '';
  }
  function currentAvatar(){
    var k = avatarKey(), st = avatarStore();
    if (k && avatarMem[k]) return avatarMem[k];
    if (k && st[k]) return st[k];
    if (member && member.avatar) return member.avatar;
    return '';
  }
  function avatarInner(nm){
    var src = currentAvatar();
    var initial = String(nm || '회원').slice(0, 1);
    if (src) return '<img src="' + esc(src) + '" alt="' + esc(initial) + ' 프로필 사진" />';
    return esc(initial);
  }
  function storeAvatar(data){
    var k = avatarKey();
    if (!k) return '';
    if (data) avatarMem[k] = data; else delete avatarMem[k];
    var st = avatarStore();
    if (data) st[k] = data; else delete st[k];
    writeJSON(localStorage, AVATAR_KEY, st);
    if (member && digits(member.phone) === k){
      member.avatar = data || '';
      writeJSON(localStorage, MEMBER_KEY, member);
    }
    return k;
  }
  function paintAvatars(){
    var nm = (session && session.name) || (member && member.name) || '회원';
    var slotAv = document.querySelector('#memBox .mem__av');
    if (slotAv) slotAv.innerHTML = avatarInner(nm);
    var mobAv = document.querySelector('#mobileAuth .mem__av');
    if (mobAv) mobAv.innerHTML = avatarInner(nm);
    var mpAv = $('#mpAv');
    if (mpAv) mpAv.innerHTML = avatarInner(nm);
    var has = !!currentAvatar();
    var pick = $('#mpAvPick'), clr = $('#mpAvClear');
    if (pick) pick.textContent = has ? '사진 변경' : '사진 등록';
    if (clr) clr.hidden = !has;
  }
  /* 원본 사진 → 200×200 정사각 중앙 크롭 → JPEG(품질 .82) Data URL */
  function makeAvatarData(img){
    var SIZE = 200;
    var cv = document.createElement('canvas');
    cv.width = SIZE; cv.height = SIZE;
    var cx = cv.getContext('2d');
    cx.fillStyle = '#ffffff';
    cx.fillRect(0, 0, SIZE, SIZE);
    var w = img.naturalWidth || img.width || 0;
    var h = img.naturalHeight || img.height || 0;
    if (!w || !h) throw new Error('EMPTY_IMAGE');
    var side = Math.min(w, h);
    cx.drawImage(img, Math.floor((w - side) / 2), Math.floor((h - side) / 2), side, side, 0, 0, SIZE, SIZE);
    return cv.toDataURL('image/jpeg', 0.82);
  }
  function saveAvatarToServer(data, clear){
    var hash = (session && session.hash) || (member && member.passwordHash) || '';
    var phone = digits((session && session.phone) || (session && session.id) || (member && member.phone) || '');
    var wrap = $('#mpAvWrap');
    if (!hash || !phone){
      showToast(clear ? '프로필 사진을 삭제했습니다' : '프로필 사진을 저장했습니다', '이 브라우저에 저장되어 이 기기에서 보입니다');
      return Promise.resolve({ ok: true, local: true });
    }
    if (wrap) wrap.classList.add('is-busy');
    return window.KronosDB.setAvatar(phone, hash, data, clear).then(function(r){
      if (wrap) wrap.classList.remove('is-busy');
      if (r.ok){
        if (member && r.avatar !== undefined){
          member.avatar = r.avatar || '';
          writeJSON(localStorage, MEMBER_KEY, member);
        }
        showToast(clear ? '프로필 사진을 삭제했습니다' : '프로필 사진을 저장했습니다', '크로노스 서버와 이 브라우저에 저장되었습니다');
        return r;
      }
      if (r.error === 'INVALID_IMAGE' || r.error === 'IMAGE_TOO_LARGE'){
        showToast('사진을 서버에 저장하지 못했습니다', '다른 사진으로 다시 시도해 주세요');
        return r;
      }
      showToast(clear ? '프로필 사진을 삭제했습니다' : '프로필 사진을 저장했습니다',
        r.offline ? '회원 서버에 연결할 수 없어 이 기기에서만 보입니다'
                  : '회원 서버에는 아직 사진 칸이 없어 이 기기에서만 보입니다');
      return r;
    }).catch(function(){
      if (wrap) wrap.classList.remove('is-busy');
      showToast('사진을 서버에 저장하지 못했습니다', '이 브라우저에는 저장되어 이 기기에서 보입니다');
    });
  }
  function applyAvatar(data, clear){
    var k = storeAvatar(clear ? '' : data);
    if (!k){ showToast('로그인한 회원만 사진을 등록할 수 있습니다', '로그인 후 다시 시도해 주세요'); return; }
    paintAvatars();
    saveAvatarToServer(data, clear);
  }
  function readAvatarFile(file){
    if (!file) return;
    if (!/^image\//.test(file.type || '')){
      showToast('이미지 파일만 등록할 수 있습니다', 'JPG · PNG · WebP 사진을 선택해 주세요');
      return;
    }
    if (file.size > AVATAR_MAX_FILE){
      showToast('사진 용량이 너무 큽니다', '12MB 이하 사진을 선택해 주세요');
      return;
    }
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function(){
      var data = '';
      try { data = makeAvatarData(img); } catch (e) { data = ''; }
      URL.revokeObjectURL(url);
      if (!data || data.length > 400000){
        showToast('사진을 처리하지 못했습니다', '다른 사진으로 다시 시도해 주세요');
        return;
      }
      applyAvatar(data, false);
    };
    img.onerror = function(){
      URL.revokeObjectURL(url);
      showToast('사진을 읽지 못했습니다', 'JPG · PNG 사진으로 다시 시도해 주세요');
    };
    img.src = url;
  }

  /* --- 헤더·모바일 메뉴 상태 --- */
  function renderAuthSlots(){
    var slot = $('#authSlot'), mob = $('#mobileAuth');
    if (!slot || !mob) return;
    if (session){
      var nm = session.name || '회원';
      var initial = nm.slice(0,1);
      var m = memberMatches(member, session.id) ? member : null;
      var meta = [ (m && m.level) || '', (m && m.region) || '' ].filter(Boolean).join(' · ') || 'KRONOS MEMBERS';
      slot.innerHTML =
        '<div class="mem" id="memBox">' +
          '<button class="mem__btn" id="memBtn" type="button" aria-haspopup="true" aria-expanded="false" aria-label="회원 메뉴">' +
            '<span class="mem__av">' + avatarInner(nm) + '</span>' +
            '<span class="mem__name">' + esc(nameLabel(nm)) + '</span>' +
            '<span class="mem__caret" aria-hidden="true"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></span>' +
          '</button>' +
          '<div class="mem__menu" id="memMenu">' +
            '<div class="mem__hd"><b>' + esc(nameLabel(nm)) + '</b><small>' + esc(meta) + '</small></div>' +
            '<button type="button" data-mem="mypage">마이페이지</button>' +
            '<button type="button" class="danger" data-mem="logout">로그아웃</button>' +
          '</div>' +
        '</div>';
      mob.innerHTML =
        '<div class="mobile-auth">' +
          '<div class="m-member"><span class="mem__av">' + avatarInner(nm) + '</span>' +
            '<div><b>' + esc(nameLabel(nm)) + '</b><small>' + esc(meta) + '</small></div></div>' +
          '<div class="mobile-auth__row">' +
            '<button type="button" class="m-ghost" data-mem="mypage">마이페이지</button>' +
            '<button type="button" class="m-ghost danger" data-mem="logout">로그아웃</button>' +
          '</div>' +
        '</div>';
    } else {
      slot.innerHTML =
        '<div class="auth-cta" id="authCta">' +
          '<button type="button" data-authopen="login">로그인</button>' +
          '<span class="sep" aria-hidden="true"></span>' +
          '<button type="button" data-authopen="signup">회원가입</button>' +
        '</div>';
      mob.innerHTML =
        '<div class="mobile-auth"><div class="mobile-auth__row">' +
          '<button type="button" class="m-ghost" data-authopen="login">로그인</button>' +
          '<button type="button" class="m-gold" data-authopen="signup">회원가입</button>' +
        '</div></div>';
    }
    /* 명예의 전당·기록관이 로그인 상태 변화를 바로 반영하도록 알립니다. */
    try { document.dispatchEvent(new CustomEvent('kronos:session')); } catch (e) {}
  }

  /* --- 모달 열기 / 닫기 · 탭 --- */
  function setAuthView(v){
    authModal.setAttribute('data-view', v);
    $$('.auth-tab', authModal).forEach(function(t){
      t.setAttribute('aria-selected', t.dataset.auth === v ? 'true' : 'false');
    });
    $$('.auth-pane', authModal).forEach(function(p){
      p.classList.toggle('on', p.id === 'pane-' + v);
    });
    if (authBody) authBody.scrollTop = 0;
    if (v === 'mypage'){
      fillMypage();
      try { document.dispatchEvent(new CustomEvent('kronos:mypage')); } catch (e) {}
    }
  }
  var authLastFocus = null;
  function openAuth(v){
    if (v === 'mypage' && !session) v = 'login';
    authLastFocus = document.activeElement;
    setAuthView(v || 'login');
    authScrim.classList.add('on');
    authModal.classList.add('on');
    authModal.setAttribute('aria-hidden', 'false');
    mobileNav.classList.remove('on');
    menuBtn.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = 'hidden';
    setTimeout(function(){
      if (!authModal.classList.contains('on')) return;
      var f = authModal.querySelector('.auth-pane.on input:not([type="checkbox"])');
      if (f && window.innerWidth > 760){ try { f.focus({preventScroll:true}); } catch(e){ f.focus(); } }
    }, 260);
  }
  function closeAuth(){
    authModal.classList.remove('on');
    authScrim.classList.remove('on');
    authModal.setAttribute('aria-hidden', 'true');
    try { document.dispatchEvent(new CustomEvent('kronos:authclose')); } catch (e) {}
    if (!cartEl.classList.contains('on')) document.body.style.overflow = '';
    if (authLastFocus && document.contains(authLastFocus) && authLastFocus.focus){
      try { authLastFocus.focus({preventScroll:true}); } catch(e){}
    }
    authLastFocus = null;
  }
  function doMem(action){
    var box = $('#memBox');
    if (box){
      box.classList.remove('open');
      var mb = $('#memBtn'); if (mb) mb.setAttribute('aria-expanded', 'false');
    }
    if (action === 'logout'){ logout(); return; }
    if (action === 'mypage'){ openAuth('mypage'); }
  }
  function logout(){
    var who = session;
    session = null;
    writeJSON(localStorage, SESSION_KEY, null);
    writeJSON(sessionStorage, SESSION_KEY, null);
    /* 서버 세션도 즉시 폐기합니다(토큰이 남아 있어도 다시 쓸 수 없게). */
    try {
      if (who && who.hash && window.KronosDB && window.KronosDB.rpc){
        window.KronosDB.rpc('kronos_member_logout', {
          p_phone: digits(who.phone || who.id || ''), p_hash: String(who.hash || '')
        }).catch(function(){});
      }
    } catch (e){}
    renderAuthSlots();
    closeAuth();
    showToast('로그아웃되었습니다', '언제든 다시 로그인할 수 있습니다');
  }

  document.addEventListener('click', function(e){
    var opener = e.target.closest('[data-authopen]');
    if (opener){ e.preventDefault(); openAuth(opener.dataset.authopen); return; }
    var closer = e.target.closest('[data-authclose]');
    if (closer){ e.preventDefault(); closeAuth(); return; }
    var memBtnEl = e.target.closest('#memBtn');
    if (memBtnEl){
      var box = $('#memBox');
      var on = box.classList.toggle('open');
      memBtnEl.setAttribute('aria-expanded', on ? 'true' : 'false');
      return;
    }
    var memAct = e.target.closest('[data-mem]');
    if (memAct){ e.preventDefault(); doMem(memAct.dataset.mem); return; }
    if (!e.target.closest('.mem')){
      var b = $('#memBox');
      if (b){ b.classList.remove('open'); var mb = $('#memBtn'); if (mb) mb.setAttribute('aria-expanded', 'false'); }
    }
  });
  authScrim.addEventListener('click', closeAuth);
  document.addEventListener('kronos:auth', function(e){ openAuth((e.detail && e.detail.view) || 'login'); });
  $('#authClose').addEventListener('click', closeAuth);
  document.addEventListener('keydown', function(e){
    if (e.key !== 'Escape') return;
    if (pcLayer && pcLayer.classList.contains('on')){ closePostcode(); return; }
    if (authModal.classList.contains('on')) closeAuth();
  });
  /* 모달 안에서 키보드 포커스가 돌도록 */
  document.addEventListener('keydown', function(e){
    if (e.key !== 'Tab' || !authModal.classList.contains('on')) return;
    if (pcLayer && pcLayer.classList.contains('on')) return;
    var items = $$('button, input, select, textarea, a[href]', authModal).filter(function(el){
      return !el.disabled && el.type !== 'hidden' && el.offsetParent !== null;
    });
    if (!items.length) return;
    var first = items[0], last = items[items.length - 1];
    if (!authModal.contains(document.activeElement)){ e.preventDefault(); first.focus(); return; }
    if (e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
  });
  $$('.auth-tab', authModal).forEach(function(t){
    t.addEventListener('click', function(){ setAuthView(t.dataset.auth); });
  });

  /* --- 약관 동의 --- */
  var agreeBoxes = $$('.suAgree');
  var suAll = $('#suAll');
  if (suAll){
    suAll.addEventListener('change', function(){
      agreeBoxes.forEach(function(c){ c.checked = suAll.checked; });
      if (suAll.checked) $('#termsWarn').classList.remove('on');
    });
    agreeBoxes.forEach(function(c){
      c.addEventListener('change', function(){
        suAll.checked = agreeBoxes.every(function(x){ return x.checked; });
        if ($('#suAgreeTos').checked && $('#suAgreePrivacy').checked) $('#termsWarn').classList.remove('on');
      });
    });
  }
  $$('.terms__view', authModal).forEach(function(b){
    b.addEventListener('click', function(){
      var doc = document.getElementById('term-' + b.dataset.term);
      if (!doc) return;
      var open = doc.classList.toggle('on');
      b.textContent = open ? '접기' : '보기';
      b.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  });

  /* --- 입력 보조 · 오류 표시 --- */
  function clearFieldErrors(form){ $$('.field.bad', form).forEach(function(f){ f.classList.remove('bad'); }); }
  function fieldError(id, msg){
    var el = document.getElementById(id); if (!el) return;
    var f = el.closest('.field'); if (!f) return;
    f.classList.add('bad');
    var p = f.querySelector('.err'); if (p) p.textContent = msg;
  }
  $$('#signupForm .field input, #signupForm .field select').forEach(function(el){
    var clear = function(){ var f = el.closest('.field'); if (f) f.classList.remove('bad'); };
    el.addEventListener('input', clear);
    el.addEventListener('change', clear);
  });
  $$('#loginForm .field input').forEach(function(el){
    el.addEventListener('input', function(){ var f = el.closest('.field'); if (f) f.classList.remove('bad'); });
  });
  var liId = $('#liId');
  liId.addEventListener('input', function(){
    var v = liId.value;
    if (v && /^[0-9\-\s]+$/.test(v)) liId.value = fmtPhone(v);
  });
  var suPhone = $('#suPhone');
  suPhone.addEventListener('input', function(){
    suPhone.value = fmtPhone(suPhone.value);
  });
  /* 생년월일 콤보 채우기 */
  (function(){
    var y = $('#suBy'), m = $('#suBm'), d = $('#suBd'), i, o;
    if (!y || !m || !d) return;
    for (i = 1935; i <= 2010; i++){
      o = document.createElement('option'); o.value = String(i); o.textContent = String(i); y.appendChild(o);
    }
    for (i = 1; i <= 12; i++){
      o = document.createElement('option'); o.value = (i < 10 ? '0' + i : String(i)); o.textContent = i + '월'; m.appendChild(o);
    }
    for (i = 1; i <= 31; i++){
      o = document.createElement('option'); o.value = (i < 10 ? '0' + i : String(i)); o.textContent = i + '일'; d.appendChild(o);
    }
  })();

  /* --- 로그인 (Supabase DB 우선 · 연결 실패 시 이 브라우저 계정으로 폴백) --- */
  function beginSession(m, id, hash, remember){
    var name = (m && m.name) || (id.indexOf('@') > -1 ? id.split('@')[0] : '회원');
    session = {
      id: (m && m.phone) ? m.phone : id, name: name,
      phone: (m && m.phone) || (id.indexOf('@') > -1 ? '' : id),
      email: (m && m.email) || (id.indexOf('@') > -1 ? id : ''),
      hash: hash || '',
      address: (m && m.address) || '', addressDetail: (m && m.addressDetail) || '',
      birth: (m && m.birth) || '', gender: (m && m.gender) || '',
      ts: Date.now(), remember: !!remember
    };
    writeJSON(remember ? localStorage : sessionStorage, SESSION_KEY, session);
    writeJSON(remember ? sessionStorage : localStorage, SESSION_KEY, null);
  }
  function finishLogin(offline){
    var nm = session ? session.name : '회원';
    renderAuthSlots();
    closeAuth();
    $('#liPw').value = '';
    var remember = $('#liRemember').checked;
    showToast(nameLabel(nm) + ', 다시 오신 것을 환영합니다',
      offline ? '오프라인 모드 · 이 브라우저에 저장된 계정으로 로그인했습니다'
              : (remember ? '로그인 상태가 유지됩니다' : '브라우저를 닫으면 로그아웃됩니다'));
  }
  $('#loginForm').addEventListener('submit', function(e){
    e.preventDefault();
    clearFieldErrors(this);
    var id = liId.value.trim(), pw = $('#liPw').value;
    if (!id){ fieldError('liId', '휴대폰 번호 또는 이메일을 입력해 주세요'); liId.focus(); return; }
    if (id.indexOf('@') > -1){
      if (!isEmail(id)){ fieldError('liId', '이메일 형식을 확인해 주세요'); liId.focus(); return; }
    } else if (digits(id).length < 10 || digits(id).length > 11){
      fieldError('liId', '휴대폰 번호 10~11자리 또는 이메일을 입력해 주세요'); liId.focus(); return;
    }
    if (!pw){ fieldError('liPw', '비밀번호를 입력해 주세요'); $('#liPw').focus(); return; }

    var remember = $('#liRemember').checked;
    var btn = this.querySelector('.auth-submit');
    if (btn){ btn.dataset.label = btn.textContent; btn.disabled = true; btn.textContent = '로그인 중…'; }
    var done = function(){ if (btn){ btn.disabled = false; btn.textContent = btn.dataset.label || '로그인'; } };

    /* 비밀번호는 해시 없이 그대로 보내고, 돌려받은 세션 토큰만 저장합니다. */
    window.KronosDB.login(id, pw).then(function(res){
      if (res.ok){
        member = res.member || member;
        if (member) writeJSON(localStorage, MEMBER_KEY, member);
        beginSession(member, id, res.token, remember);
        finishLogin(false);
        return;
      }
      if (res.offline){
        done();
        fieldError('liPw', '지금은 회원 서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요');
        return;
      }
      if (res.error === 'LOCKED'){
        done();
        fieldError('liPw', '비밀번호를 ' + Math.ceil((res.retryAfter || 900) / 60) + '분 뒤에 다시 시도해 주세요 (연속 실패로 잠깐 잠겼습니다)');
        return;
      }
      done();
      if (typeof res.remaining === 'number' && res.remaining <= 3){
        fieldError('liPw', (id.indexOf('@') > -1 ? '이메일 또는 비밀번호가 일치하지 않습니다' : '휴대폰 번호 또는 비밀번호가 일치하지 않습니다') + ' — ' + res.remaining + '회 더 틀리면 15분 잠깁니다');
        return;
      }
      fieldError('liPw', id.indexOf('@') > -1 ? '이메일 또는 비밀번호가 일치하지 않습니다' : '휴대폰 번호 또는 비밀번호가 일치하지 않습니다');
    }).catch(function(){
      done();
      showToast('로그인 중 문제가 발생했습니다', '잠시 후 다시 시도해 주세요');
    });
  });

  /* --- 회원가입 --- */
  function fillDone(m){
    $('#doneTitle').textContent = '환영합니다, ' + nameLabel(m.name);
    $('#doneSub').textContent = '크로노스 멤버스 가입이 완료되어 바로 로그인 상태가 되었습니다. 장바구니와 대회 소식이 회원 계정에 연결됩니다.';
    var bits = [m.level, m.region, m.gender, m.birth, m.phone].filter(Boolean);
    $('#doneMeta').innerHTML = bits.map(function(b){ return '<span>' + esc(b) + '</span>'; }).join('');
  }
  $('#signupForm').addEventListener('submit', function(e){
    e.preventDefault();
    clearFieldErrors(this);
    var name = $('#suName').value.trim();
    var phone = digits($('#suPhone').value);
    var address = $('#suAddr').value.trim(), addressDetail = $('#suAddrDetail').value.trim();
    var by = $('#suBy').value, bm = $('#suBm').value, bd = $('#suBd').value;
    var birth = (by && bm && bd) ? by + '-' + bm + '-' + bd : '';
    var genderInput = document.querySelector('#signupForm input[name="suGender"]:checked');
    var gender = genderInput ? genderInput.value : '';
    var email = $('#suEmail').value.trim();
    var pw = $('#suPw').value, pw2 = $('#suPw2').value;
    var region = $('#suRegion').value, level = $('#suLevel').value, club = $('#suClub').value.trim();
    var fail = null;

    if (name.length < 2){ fieldError('suName', '이름을 2자 이상 입력해 주세요'); fail = fail || $('#suName'); }
    if (phone.length < 10 || phone.length > 11){ fieldError('suPhone', '휴대폰 번호를 정확히 입력해 주세요 (010-0000-0000)'); fail = fail || $('#suPhone'); }
    if (address.length < 2){
      fieldError('suAddr', '배송받으실 주소를 입력해 주세요'); fail = fail || $('#suAddr');
    } else if (address.length < 5){
      fieldError('suAddr', '도로명 또는 지번 주소를 정확히 입력해 주세요 (예: 대구광역시 북구 팔달로 123)'); fail = fail || $('#suAddr');
    } else if (!addressDetail){
      fieldError('suAddrDetail', '상세주소(동·호수)를 입력해 주세요'); fail = fail || $('#suAddrDetail');
    }
    if (!birth){
      fieldError('suBy', '생년월일을 선택해 주세요'); fail = fail || $('#suBy');
    } else {
      var dobj = new Date(Number(by), Number(bm) - 1, Number(bd));
      if (dobj.getFullYear() !== Number(by) || dobj.getMonth() !== Number(bm) - 1 || dobj.getDate() !== Number(bd)){
        fieldError('suBy', '올바른 생년월일을 선택해 주세요'); fail = fail || $('#suBy');
      }
    }
    if (!gender){ fieldError('suGenderM', '성별을 선택해 주세요'); fail = fail || $('#suGenderM'); }
    if (!region){ fieldError('suRegion', '거주 지역을 선택해 주세요'); fail = fail || $('#suRegion'); }
    if (email && !isEmail(email)){ fieldError('suEmail', '이메일 형식을 확인해 주세요 (선택 항목입니다)'); fail = fail || $('#suEmail'); }
    if (pw.length < 8){ fieldError('suPw', '비밀번호를 8자 이상으로 입력해 주세요'); fail = fail || $('#suPw'); }
    else if (pw.length > 72){ fieldError('suPw', '비밀번호는 72자 이하로 입력해 주세요'); fail = fail || $('#suPw'); }
    else if (phone && pw.replace(/[^0-9]/g, '') === phone){ fieldError('suPw', '휴대폰 번호와 같은 비밀번호는 사용할 수 없어요'); fail = fail || $('#suPw'); }
    else if (pw !== pw2){ fieldError('suPw2', '비밀번호가 일치하지 않습니다'); fail = fail || $('#suPw2'); }
    if (fail){ fail.focus(); return; }

    if (!$('#suAgreeTos').checked || !$('#suAgreePrivacy').checked){
      $('#termsWarn').classList.add('on');
      authBody.scrollTop = authBody.scrollHeight;
      showToast('필수 약관에 동의해 주세요', '이용약관과 개인정보 수집·이용 동의는 필수입니다');
      return;
    }

    var now = new Date();
    var phoneFmt = $('#suPhone').value.trim();
    var marketing = $('#suAgreeNews').checked;
    var signupBtn = this.querySelector('.auth-submit');
    var self = this;
    if (signupBtn){ signupBtn.dataset.label = signupBtn.textContent; signupBtn.disabled = true; signupBtn.textContent = '가입 처리 중…'; }
    var restore = function(){ if (signupBtn){ signupBtn.disabled = false; signupBtn.textContent = signupBtn.dataset.label || '가입하고 시작하기'; } };

    var payload = {
      name: name, phone: phone, password: pw,
      address: address, address_detail: addressDetail,
      gender: gender, birth: birth, email: email,
      club: club, region: region, tier: level,
      agree_marketing: marketing,
      privacy_agreed: !!($('#suAgreePrivacy') && $('#suAgreePrivacy').checked),
      terms_agreed: !!($('#suAgreeTos') && $('#suAgreeTos').checked),
      privacy_version: '2026-12-02'
    };
    window.KronosDB.signup(payload).then(function(res){
      if (!res.ok) return { res: res, token: '' };
      /* 가입 직후 같은 비밀번호로 로그인해 세션 토큰을 받습니다(비밀번호는 저장하지 않음). */
      return window.KronosDB.login(digits(phone), pw).then(function(l){
        return { res: res, token: (l && l.ok) ? l.token : '' };
      });
    }).then(function(x){
      var res = x.res;
      if (!res.ok && (res.error === 'DUPLICATE_PHONE' || res.error === 'DUPLICATE_EMAIL')){
        restore();
        if (res.error === 'DUPLICATE_EMAIL'){
          fieldError('suEmail', '이미 가입된 이메일입니다');
          $('#suEmail').focus();
          showToast('이미 가입된 이메일입니다', '다른 이메일을 쓰거나 비워 두셔도 됩니다');
          return;
        }
        fieldError('suPhone', '이미 가입된 휴대폰 번호입니다');
        $('#suPhone').focus();
        showToast('이미 가입된 휴대폰 번호입니다', '로그인하거나 다른 번호로 가입해 주세요');
        return;
      }
      if (!res.ok && res.error === 'WEAK_PASSWORD'){
        restore();
        var weak = res.reason || '';
        var pwMsg = weak === 'TOO_LONG' ? '비밀번호는 72자 이하로 입력해 주세요'
                  : weak === 'PHONE' ? '휴대폰 번호와 같은 비밀번호는 사용할 수 없어요'
                  : weak === 'RESERVED' ? '사용할 수 없는 비밀번호입니다 (kms_, kps_로 시작할 수 없어요)'
                  : '비밀번호를 8자 이상으로 입력해 주세요';
        fieldError('suPw', pwMsg);
        $('#suPw').focus();
        showToast('비밀번호를 다시 정해 주세요', pwMsg);
        return;
      }
      if (!res.ok && res.error === 'INVALID_PHONE'){
        restore();
        fieldError('suPhone', '휴대폰 번호를 정확히 입력해 주세요 (010-0000-0000)');
        $('#suPhone').focus();
        showToast('휴대폰 번호를 확인해 주세요', '숫자 10~11자리로 다시 입력해 주세요');
        return;
      }
      if (!res.ok && res.error === 'INVALID_NAME'){
        restore();
        fieldError('suName', '이름을 입력해 주세요');
        $('#suName').focus();
        showToast('이름을 확인해 주세요', '실명을 입력해 주세요');
        return;
      }
      if (!res.ok && res.error === 'PRIVACY_REQUIRED'){
        restore();
        $('#termsWarn').classList.add('on');
        authBody.scrollTop = authBody.scrollHeight;
        showToast('개인정보 수집·이용 동의가 필요합니다', '필수 약관에 동의한 뒤 다시 시도해 주세요');
        return;
      }
      if (!res.ok && !res.offline){
        restore();
        showToast('회원가입을 처리하지 못했습니다', '잠시 후 다시 시도해 주세요');
        return;
      }

      var offline = !!res.offline;
      member = (res.ok && res.member) ? res.member : {
        name: name, phone: phoneFmt,
        address: address, addressDetail: addressDetail,
        birth: birth, gender: gender, email: email,
        region: region, level: level, club: club,
        marketing: marketing,
        joined: now.getFullYear() + '-' + ('0'+(now.getMonth()+1)).slice(-2) + '-' + ('0'+now.getDate()).slice(-2)
      };
      writeJSON(localStorage, MEMBER_KEY, member);
      beginSession(member, phone, x.token, true);
      session.remember = true;
      writeJSON(localStorage, SESSION_KEY, session);
      restore();
      fillDone(member);
      setAuthView('done');
      renderAuthSlots();
      $$('.term-doc', authModal).forEach(function(d){ d.classList.remove('on'); });
      $$('.terms__view', authModal).forEach(function(b){ b.textContent = '보기'; });
      $('#termsWarn').classList.remove('on');
      self.reset();
      $('#suLevel').selectedIndex = 0;
      authBody.scrollTop = 0;
      showToast(nameLabel(name) + ', 회원가입을 축하합니다',
        offline ? '회원 서버에 연결할 수 없어 이 브라우저에만 저장했습니다'
                : '가입 정보가 크로노스 서버(DB)에 저장되었습니다');
    }).catch(function(){
      restore();
      showToast('회원가입 중 문제가 발생했습니다', '잠시 후 다시 시도해 주세요');
    });
  });

  /* --- 마이페이지 --- */
  function fillMypage(){
    if (!session) return;
    var m = memberMatches(member, session.id) ? member : null;
    var nm = session.name || (m && m.name) || '회원';
    var phone = (m && m.phone) || session.phone || '';
    var email = (m && m.email) || session.email || '';
    var addr = (m && m.address) || session.address || '';
    var addrDetail = (m && m.addressDetail) || session.addressDetail || '';
    var addrFull = [addr, addrDetail].filter(Boolean).join(' ');
    $('#mpAv').innerHTML = avatarInner(nm);
    var avPick = $('#mpAvPick'), avClear = $('#mpAvClear');
    if (avPick) avPick.textContent = currentAvatar() ? '사진 변경' : '사진 등록';
    if (avClear) avClear.hidden = !currentAvatar();
    $('#mpName').textContent = nameLabel(nm);
    $('#mpInfo').textContent = [ (m && m.level) || '', (m && m.region) || '' ].filter(Boolean).join(' · ') || 'KRONOS MEMBERS';
    var rows = [
      ['이름', nm],
      ['휴대폰', phone ? fmtPhone(phone) : '—'],
      ['주소', addrFull || '—'],
      ['생년월일', (m && m.birth) || session.birth || '—'],
      ['성별', (m && m.gender) || session.gender || '—'],
      ['이메일', email || '미등록 (선택 항목)'],
      ['거주 지역', (m && m.region) || '—'],
      ['보유 등급', (m && m.level) || '일반 동호인'],
      ['소속', (m && m.club) || '—'],
      ['가입일', (m && m.joined) || '—'],
      ['소식 알림', m ? (m.marketing ? '수신 동의' : '수신 안 함') : '—']
    ];
    $('#mpGrid').innerHTML = rows.map(function(r){
      var val = '<b>' + esc(r[1]) + '</b>';
      if (r[0] === '주소' && m) val += '<button type="button" class="mp-edit" data-mpaddr="1">변경</button>';
      return '<div class="mp-cell' + (r[0] === '주소' ? ' mp-cell--wide' : '') + '"><small>' + esc(r[0]) + '</small>' + val + '</div>';
    }).join('');
    var af = $('#mpAddrForm');
    if (af) af.classList.remove('on');
  }

  /* --- 마이페이지 · 회원정보 수정 (이름·휴대폰·성별·생년월일·주소·이메일·소속·지역·등급) --- */
  var MP_REGIONS = ['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주'];
  var MP_TIERS = ['일반 동호인', 'KPPGF 프로', 'KPPGF 지도자', 'KPPGF 심판'];
  var mpForm = $('#mpAddrForm'), mpErrBox = $('#mpAddrErr');

  /* 수정 폼의 연·월·일·지역·등급 선택지 채우기 (가입 폼과 같은 값) */
  (function(){
    var y = $('#mpBy'), m = $('#mpBm'), d = $('#mpBd'), i, o;
    if (y && m && d){
      for (i = 1935; i <= 2010; i++){ o = document.createElement('option'); o.value = String(i); o.textContent = String(i); y.appendChild(o); }
      for (i = 1; i <= 12; i++){ o = document.createElement('option'); o.value = (i < 10 ? '0' + i : String(i)); o.textContent = i + '월'; m.appendChild(o); }
      for (i = 1; i <= 31; i++){ o = document.createElement('option'); o.value = (i < 10 ? '0' + i : String(i)); o.textContent = i + '일'; d.appendChild(o); }
    }
    var tr = $('#mpTierInput');
    if (window.KXRegion) KXRegion.fill($('#mpRegionInput'));
    if (tr) MP_TIERS.forEach(function(t){ var op = document.createElement('option'); op.value = t; op.textContent = t; tr.appendChild(op); });
  })();

  function mpSetSelect(sel, value, fallback){
    if (!sel) return;
    var v = String(value == null ? '' : value);
    if (v && !Array.prototype.some.call(sel.options, function(o){ return o.value === v; })){
      var op = document.createElement('option'); op.value = v; op.textContent = v; sel.appendChild(op);
    }
    sel.value = v;
    if (sel.selectedIndex < 0 && fallback != null) sel.value = fallback;
  }
  function mpProfile(){
    var m = (session && memberMatches(member, session.id)) ? member : (member || {});
    return {
      name: (session && session.name) || m.name || '',
      phone: digits((m && m.phone) || (session && session.phone) || ''),
      gender: (m && m.gender) || (session && session.gender) || '',
      birth: (m && m.birth) || (session && session.birth) || '',
      address: (m && m.address) || (session && session.address) || '',
      addressDetail: (m && m.addressDetail) || (session && session.addressDetail) || '',
      email: (m && m.email) || (session && session.email) || '',
      club: (m && m.club) || '',
      region: (m && m.region) || '',
      tier: (m && m.level) || ''
    };
  }
  function mpClearErr(){
    if (mpErrBox){ mpErrBox.textContent = ''; mpErrBox.classList.remove('on'); }
    if (mpForm) $$('.mp-field.bad', mpForm).forEach(function(f){ f.classList.remove('bad'); });
  }
  function mpFail(msg, el){
    if (mpErrBox){
      mpErrBox.textContent = msg;
      mpErrBox.classList.add('on');
      try { mpErrBox.scrollIntoView({block:'nearest'}); } catch(e){}
    }
    if (el){
      var f = el.closest('.mp-field');
      if (f) f.classList.add('bad');
      try { el.focus({preventScroll:true}); } catch(e){ try { el.focus(); } catch(e2){} }
    }
  }
  function mpOpenEdit(focusAddr){
    if (!session || !mpForm) return;
    var p = mpProfile();
    $('#mpNameInput').value = p.name;
    $('#mpPhoneInput').value = fmtPhone(p.phone);
    $$('input[name="mpGender"]', mpForm).forEach(function(el){ el.checked = (el.value === p.gender); });
    var b = String(p.birth || '').split('-');
    mpSetSelect($('#mpBy'), b.length === 3 ? b[0] : '');
    mpSetSelect($('#mpBm'), b.length === 3 ? b[1] : '');
    mpSetSelect($('#mpBd'), b.length === 3 ? b[2] : '');
    $('#mpAddrInput').value = p.address || '';
    $('#mpAddrDetailInput').value = p.addressDetail || '';
    $('#mpEmailInput').value = p.email || '';
    $('#mpClubInput').value = p.club || '';
    if (window.KXRegion) KXRegion.set($('#mpRegionInput'), p.region || ''); else mpSetSelect($('#mpRegionInput'), p.region || '');
    mpSetSelect($('#mpTierInput'), p.tier || '일반 동호인');
    mpClearErr();
    mpForm.classList.add('on');
    var target = focusAddr ? $('#mpAddrInput') : $('#mpNameInput');
    try { target.focus({preventScroll:true}); } catch(e){ try { target.focus(); } catch(e2){} }
    try { mpForm.scrollIntoView({block:'nearest'}); } catch(e){}
  }
  function mpCloseEdit(){
    if (mpForm) mpForm.classList.remove('on');
    mpClearErr();
  }
  function mpCollect(){
    var g = document.querySelector('#mpAddrForm input[name="mpGender"]:checked');
    var by = $('#mpBy').value, bm = $('#mpBm').value, bd = $('#mpBd').value;
    return {
      name: $('#mpNameInput').value.trim(),
      phone: digits($('#mpPhoneInput').value),
      gender: g ? g.value : '',
      birth: (by && bm && bd) ? by + '-' + bm + '-' + bd : '',
      by: by, bm: bm, bd: bd,
      address: $('#mpAddrInput').value.trim(),
      addressDetail: $('#mpAddrDetailInput').value.trim(),
      email: $('#mpEmailInput').value.trim(),
      club: $('#mpClubInput').value.trim(),
      region: $('#mpRegionInput').value,
      tier: $('#mpTierInput').value
    };
  }
  /* 필수값 검증 — 가입 폼과 같은 기준 */
  function mpValidate(v){
    if (v.name.length < 2) return { msg: '이름을 2자 이상 입력해 주세요', el: $('#mpNameInput') };
    if (v.phone.length < 10 || v.phone.length > 11) return { msg: '휴대폰 번호를 정확히 입력해 주세요 (010-0000-0000)', el: $('#mpPhoneInput') };
    if (!v.gender) return { msg: '성별을 선택해 주세요', el: document.querySelector('#mpAddrForm input[name="mpGender"]') };
    if (!v.birth) return { msg: '생년월일을 선택해 주세요', el: $('#mpBy') };
    var dobj = new Date(Number(v.by), Number(v.bm) - 1, Number(v.bd));
    if (dobj.getFullYear() !== Number(v.by) || dobj.getMonth() !== Number(v.bm) - 1 || dobj.getDate() !== Number(v.bd)){
      return { msg: '올바른 생년월일을 선택해 주세요', el: $('#mpBy') };
    }
    if (v.address.length < 5) return { msg: '도로명 또는 지번 주소를 정확히 입력해 주세요 (예: 대구광역시 북구 팔달로 123)', el: $('#mpAddrInput') };
    if (!v.addressDetail) return { msg: '상세주소(동·호수)를 입력해 주세요', el: $('#mpAddrDetailInput') };
    if (!v.region) return { msg: '거주 지역을 선택해 주세요', el: $('#mpRegionInput') };
    if (v.email && !isEmail(v.email)) return { msg: '이메일 형식을 확인해 주세요 (선택 항목입니다)', el: $('#mpEmailInput') };
    return null;
  }
  /* 회원 객체·세션·헤더를 한 번에 갱신 (전화번호가 바뀌면 로그인 아이디도 새 번호로) */
  function mpApply(v, oldPhone, resMember){
    var next;
    if (resMember){
      next = resMember;
    } else {
      next = {
        name: v.name, phone: v.phone,
        address: v.address, addressDetail: v.addressDetail,
        gender: v.gender, birth: v.birth, email: v.email,
        club: v.club, region: v.region, level: v.tier,
        marketing: member ? !!member.marketing : false,
        joined: (member && member.joined) || '',
        updated: new Date().toISOString()
      };
    }
    if (member && member.passwordHash) next.passwordHash = member.passwordHash;
    if (!next.joined && member && member.joined) next.joined = member.joined;
    member = next;
    writeJSON(localStorage, MEMBER_KEY, member);
    if (session){
      var wasPhone = !session.id || digits(session.id) === digits(oldPhone);
      session.name = v.name;
      session.phone = v.phone;
      session.email = v.email;
      session.address = v.address;
      session.addressDetail = v.addressDetail;
      session.birth = v.birth;
      session.gender = v.gender;
      if (wasPhone) session.id = v.phone;
      if (readJSON(localStorage, SESSION_KEY)) writeJSON(localStorage, SESSION_KEY, session);
      else writeJSON(sessionStorage, SESSION_KEY, session);
    }
  }

  $('#mpGrid').addEventListener('click', function(e){
    if (!e.target.closest('[data-mpaddr]') || !session) return;
    mpOpenEdit(true);
  });
  var mpEditBtn = $('#mpEditBtn');
  if (mpEditBtn) mpEditBtn.addEventListener('click', function(){ mpOpenEdit(false); });
  var mpEditCloseBtn = $('#mpEditClose');
  if (mpEditCloseBtn) mpEditCloseBtn.addEventListener('click', mpCloseEdit);
  var mpAvPick = $('#mpAvPick'), mpAvFile = $('#mpAvFile'), mpAvClear = $('#mpAvClear');
  if (mpAvPick && mpAvFile) mpAvPick.addEventListener('click', function(){
    if (!session){ showToast('로그인 후 사진을 등록할 수 있습니다'); return; }
    mpAvFile.click();
  });
  if (mpAvFile) mpAvFile.addEventListener('change', function(){
    var f = mpAvFile.files && mpAvFile.files[0];
    mpAvFile.value = '';
    if (f) readAvatarFile(f);
  });
  if (mpAvClear) mpAvClear.addEventListener('click', function(){
    if (!session) return;
    if (!currentAvatar()){ showToast('등록된 프로필 사진이 없습니다'); return; }
    applyAvatar('', true);
  });
  $('#mpAddrCancel').addEventListener('click', mpCloseEdit);
  $('#mpAddrForm').addEventListener('submit', function(e){ e.preventDefault(); $('#mpAddrSave').click(); });
  var mpPhone = $('#mpPhoneInput');
  if (mpPhone) mpPhone.addEventListener('input', function(){
    var v = mpPhone.value;
    if (v && /^[0-9\-\s]+$/.test(v)) mpPhone.value = fmtPhone(v);
  });
  $$('#mpAddrForm input, #mpAddrForm select').forEach(function(el){
    el.addEventListener('input', mpClearErr);
    el.addEventListener('change', mpClearErr);
  });

  $('#mpAddrSave').addEventListener('click', function(){
    if (!session) return;
    mpClearErr();
    var v = mpCollect();
    var bad = mpValidate(v);
    if (bad){ mpFail(bad.msg, bad.el); return; }

    var btn = $('#mpAddrSave');
    var label = btn ? btn.textContent : '회원정보 저장';
    var done = function(){ if (btn){ btn.disabled = false; btn.textContent = label; } };
    var oldPhone = digits(((member && memberMatches(member, session.id)) ? member.phone : '') || session.phone || '');
    var hash = session.hash || (member && member.passwordHash) || '';
    var changedPhone = digits(oldPhone) !== digits(v.phone);
    var finish = function(msg, sub){
      mpCloseEdit();
      fillMypage();
      renderAuthSlots();
      showToast(msg, sub);
    };

    if (btn){ btn.disabled = true; btn.textContent = '저장 중…'; }

    /* 비밀번호 해시가 없는 세션(이 브라우저 전용)은 로컬에만 저장 */
    if (!oldPhone || !hash){
      mpApply(v, oldPhone, null);
      done();
      finish('회원정보가 저장되었습니다', '이 브라우저에 저장했습니다');
      return;
    }

    window.KronosDB.updateProfile(oldPhone, hash, v).then(function(res){
      done();
      if (res.ok){
        mpApply(v, oldPhone, res.member || null);
        finish('회원정보가 저장되었습니다',
          changedPhone ? '로그인 번호도 ' + fmtPhone(v.phone) + '로 바뀌었습니다' : '헤더와 마이페이지에 바로 반영되었습니다');
        return;
      }
      if (res.offline){
        mpApply(v, oldPhone, null);
        finish('서버에 연결할 수 없어 이 브라우저에만 저장했습니다', '연결되면 다시 저장해 주세요');
        return;
      }
      if (res.error === 'DUPLICATE_PHONE'){ mpFail('이미 가입된 휴대폰 번호입니다', $('#mpPhoneInput')); return; }
      if (res.error === 'DUPLICATE_EMAIL'){ mpFail('이미 가입된 이메일입니다', $('#mpEmailInput')); return; }
      if (res.error === 'INVALID_PHONE'){ mpFail('휴대폰 번호를 정확히 입력해 주세요 (010-0000-0000)', $('#mpPhoneInput')); return; }
      if (res.error === 'INVALID_NAME'){ mpFail('이름을 입력해 주세요', $('#mpNameInput')); return; }
      if (res.error === 'NOT_FOUND'){ mpFail('회원 정보를 확인할 수 없습니다. 로그아웃 후 다시 로그인해 주세요'); return; }
      if (res.fnMissing){
        mpFail('회원정보를 저장하지 못했습니다. Supabase에서 supabase/add_profile_edit.sql을 한 번 실행해 주세요');
        return;
      }
      mpFail('회원정보를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요');
    }).catch(function(){
      done();
      mpFail('회원정보 저장 중 문제가 발생했습니다. 잠시 후 다시 시도해 주세요');
    });
  });

  /* --- 주소 검색 · 다음(카카오) 우편번호 ---------------------------------
     - 스크립트는 [주소 검색] 버튼을 처음 누를 때 한 번만 불러옵니다(지연 로드).
     - 팝업 차단·모바일에 강한 embed(레이어) 방식으로 모달 위에 띄웁니다.
     - 불러오지 못하면(오프라인 등) 직접 입력할 수 있게 부드럽게 안내합니다.
     ------------------------------------------------------------------ */
  /* 카카오는 2026-11-30에 t1.daumcdn.net 종료를 공지했습니다(새 주소 t1.kakaocdn.net).
     새 도메인을 먼저 쓰고, 실패하면 예전 주소로 한 번 더 시도합니다. */
  var PC_SRC = [
    'https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js',
    'https://t1.daumcdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js'
  ];
  var pcLayer = $('#pcLayer'), pcHost = $('#pcHost');
  var pcWait = null;            /* 로드 대기 중인 콜백 */
  var pcTarget = null, pcDetail = null, pcOpen = false;

  function pcReady(){ return !!(window.daum && window.daum.Postcode); }

  function pcInject(src, cb){
    var done = false, timer;
    var finish = function(ok){
      if (done) return;
      done = true;
      clearTimeout(timer);
      cb(ok && pcReady() ? null : 'fail');
    };
    timer = setTimeout(function(){ finish(false); }, 7000);
    var s = document.createElement('script');
    s.src = src; s.async = true; s.charset = 'utf-8';
    s.referrerPolicy = 'no-referrer';   /* 외부 CDN 에 접속 경로를 넘기지 않습니다 */
    s.onload = function(){ finish(true); };
    s.onerror = function(){ finish(false); };
    document.head.appendChild(s);
  }

  function loadPostcode(cb){
    if (pcReady()){ cb(null); return; }
    if (pcWait){ pcWait.push(cb); return; }
    pcWait = [cb];
    var next = function(i){
      if (i >= PC_SRC.length){
        var list = pcWait || []; pcWait = null;
        list.forEach(function(f){ f('unavailable'); });
        return;
      }
      pcInject(PC_SRC[i], function(err){
        if (err){ next(i + 1); return; }
        var list = pcWait || []; pcWait = null;
        list.forEach(function(f){ f(null); });
      });
    };
    next(0);
  }

  function showPostcodeLayer(on){
    pcOpen = on;
    if (!pcLayer) return;
    pcLayer.classList.toggle('on', on);
    pcLayer.setAttribute('aria-hidden', on ? 'false' : 'true');
  }
  function closePostcode(){
    if (!pcOpen) return;
    showPostcodeLayer(false);
    setTimeout(function(){ if (!pcOpen && pcHost) pcHost.innerHTML = ''; }, 200);
  }
  function pcFail(msg, sub){
    closePostcode();
    showToast(msg, sub);
    if (pcTarget){ try { pcTarget.focus({preventScroll:true}); } catch(e){ try { pcTarget.focus(); } catch(e2){} } }
  }
  function openPostcode(inputId, detailId){
    var field = document.getElementById(inputId);
    if (!field || !pcLayer) return;
    var btn = document.querySelector('[data-postcode="' + inputId + '"]');
    pcTarget = field;
    pcDetail = detailId ? document.getElementById(detailId) : null;
    showPostcodeLayer(true);
    pcHost.innerHTML = '<p class="pc-msg">주소 검색을 불러오는 중…</p>';
    if (btn) btn.disabled = true;
    loadPostcode(function(err){
      if (btn) btn.disabled = false;
      if (!pcOpen) return;
      if (err || !pcReady()){
        pcFail('주소 검색을 불러오지 못했습니다', '주소는 직접 입력하실 수 있습니다');
        return;
      }
      pcHost.innerHTML = '';
      new window.daum.Postcode({
        oncomplete: function(data){
          var base = (data.userSelectedType === 'R' ? data.roadAddress : data.jibunAddress)
                     || data.roadAddress || data.jibunAddress || data.address || '';
          var full = '(' + (data.zonecode || '') + ') ' + base + (data.buildingName ? ' (' + data.buildingName + ')' : '');
          if (pcTarget){
            pcTarget.value = full;
            pcTarget.dispatchEvent(new Event('input', {bubbles:true}));
            var f = pcTarget.closest('.field, .mp-field');
            if (f) f.classList.remove('bad');
            var mpHost = pcTarget.closest('#mpAddrForm');
            if (mpHost){ var mErr = $('#mpAddrErr'); if (mErr){ mErr.textContent = ''; mErr.classList.remove('on'); } }
          }
          var detail = pcDetail;
          closePostcode();
          setTimeout(function(){ if (detail){ try { detail.focus(); } catch(e){ try { detail.focus(); } catch(e2){} } } }, 240);
        },
        onclose: function(){ closePostcode(); }
      }).embed(pcHost);
    });
  }

  document.addEventListener('click', function(e){
    var pb = e.target.closest('[data-postcode]');
    if (!pb) return;
    e.preventDefault();
    openPostcode(pb.dataset.postcode, pb.dataset.postcodeDetail);
  });
  if (pcLayer){
    pcLayer.addEventListener('click', function(e){ if (e.target === pcLayer) closePostcode(); });
    var pcCloseBtn = $('#pcClose');
    if (pcCloseBtn) pcCloseBtn.addEventListener('click', closePostcode);
  }

  /* --- 간편 로그인 안내 --- */
  $$('.social', authModal).forEach(function(b){
    b.addEventListener('click', function(){
      showToast(b.dataset.social + ' 간편 로그인은 준비 중입니다', '휴대폰 번호 또는 이메일로 로그인해 주세요');
    });
  });

  /* --- 비밀번호 찾기 (관리자 초기화 요청) --- */
  $('#findPw').addEventListener('click', function(){
    openFindPw();
  });

  /* 예전 저장 방식(SHA-256 해시)으로 남은 로그인 세션을 서버 세션 토큰으로 조용히 교체합니다. */
  (function migrateLegacySession(){
    if (!session || !session.hash) return;
    if (!/^[0-9a-f]{64}$/i.test(String(session.hash))) return;
    var key = session.phone || session.email || session.id || '';
    if (!key) return;
    try {
      window.KronosDB.login(key, session.hash).then(function(res){
        if (!res || !res.ok || !res.token) return;
        session.hash = res.token;
        var inLocal = !!readJSON(localStorage, SESSION_KEY);
        writeJSON(inLocal ? localStorage : sessionStorage, SESSION_KEY, session);
        renderAuthSlots();
      }).catch(function(){});
    } catch (e){}
  })();

  renderAuthSlots();
})();

/* ---------- block 3 (원본 index.html 23093행) ---------- */
/* ============================ KRONOS HALL OF FAME · 명예의 전당 & 내 기록관 ============================
   - 공개 보드 : KPPGF 창립 기념 시드 + 공개 동의 회원 기록(DB) + 이 브라우저 기록
   - 내 기록관 : 로그인 회원의 라운드 등록 · 요약 · 디지털 인증서 발급 (비로그인은 안내 + 샘플 인증서)
   - 저장      : Supabase RPC(kronos_record_add / kronos_records_public / kronos_records_mine)
                 함수 미설치·오프라인이면 localStorage(kronos_records_v1)로 100% 동작
   - 인증서    : 화면 카드 + <canvas> 1600×1120 즉석 렌더링 → PNG 다운로드 (카카오톡 공유용)
   ========================================================================================= */
(function(){
  'use strict';

  var $ = function(s, c){ return (c || document).querySelector(s); };
  var $$ = function(s, c){ return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  var LS_RECORDS = 'kronos_records_v1';
  var MEMBER_KEY = 'kronos_member_v1', SESSION_KEY = 'kronos_session_v1';
  var CFG = (window.KronosDB && window.KronosDB.config) || {};
  var BASE = String(CFG.url || '').replace(/\/+$/, '');
  var KEY = String(CFG.key || '');
  var TIMEOUT = 8000;
  var SERIF = '"Noto Serif CJK KR","Noto Serif KR","Nanum Myeongjo",Batang,serif';
  var SANS = '"Noto Sans CJK KR","Noto Sans KR","Malgun Gothic",sans-serif';
  /* build_deploy.py 가 단일 파일 미리보기에서 base64 로 바꿔 넣는 경로 (큰따옴표 유지) */
  var IMG_EMBLEM = "assets/brand/emblem_wingedk.png";
  var IMG_SEAL = "assets/brand/emblem_bronze.png";
  var IMG_KPPGF = "assets/img/kppgf_seal.png";

  var COURSES = [
    '대구 팔현 파크골프장', '대구 수성 파크골프장', '대구 달성 파크골프장', '대구 북구 파크골프장',
    '구미 낙동강 파크골프장', '포항 형산강 파크골프장', '경산 파크골프장', '안동 탈춤공원 파크골프장',
    '영천 파크골프장', '칠곡 파크골프장', '김천 파크골프장', '경주 파크골프장'
  ];

  /* KPPGF 창립 기념 시드 기록 — 실제 회원 기록이 등록되면 그대로 함께 표시됩니다. */
  var SEED = [
    { id:'seed-1', name:'김도현', club:'대구 연합', date:'2026-10-18', course:'대구 팔현 파크골프장', type:18, strokes:61,
      holeinone:true, eagle:false, best:false, is_public:true, cert_no:'KR-HIO-20261018-0417', seed:true, created_at:'2026-10-18T09:00:00Z' },
    { id:'seed-2', name:'박서준', club:'경북 파크골프협회', date:'2026-10-12', course:'구미 낙동강 파크골프장', type:36, strokes:118,
      holeinone:false, eagle:false, best:true, is_public:true, cert_no:'KR-BST-20261012-0088', seed:true, created_at:'2026-10-12T09:00:00Z' },
    { id:'seed-3', name:'최유진', club:'포항 파크골프', date:'2026-11-02', course:'포항 형산강 파크골프장', type:18, strokes:57,
      holeinone:false, eagle:true, best:false, is_public:true, cert_no:'KR-EGL-20261102-0152', seed:true, created_at:'2026-11-02T09:00:00Z' },
    { id:'seed-4', name:'한지훈', club:'안동 클럽', date:'2026-11-09', course:'안동 탈춤공원 파크골프장', type:18, strokes:56,
      holeinone:false, eagle:true, best:true, is_public:true, cert_no:'KR-EGL-20261109-0203', seed:true, created_at:'2026-11-09T09:00:00Z' }
  ];

  var state = {
    filter: 'all',
    dbReady: false,
    dbPublic: [],
    dbMine: [],
    local: [],
    byId: {}
  };

  var certCurrent = null, certSample = false, certAchCache = null;

  /* ---------------- 공통 유틸 ---------------- */
  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
    });
  }
  function digits(v){ return String(v == null ? '' : v).replace(/\D/g, ''); }
  function readJSON(store, key){
    try { var v = store.getItem(key); return v ? JSON.parse(v) : null; } catch (e) { return null; }
  }
  function sessionNow(){ return readJSON(localStorage, SESSION_KEY) || readJSON(sessionStorage, SESSION_KEY); }
  function memberNow(){ return readJSON(localStorage, MEMBER_KEY); }
  function phoneOf(s){ return digits((s && (s.phone || s.id)) || ''); }
  function nameLabel(n){ n = n || '회원'; return n === '회원' ? '회원님' : n + ' 님'; }
  function todayStr(){
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function fmtDate(d, sep){
    sep = sep || '.';
    var s = String(d || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s || '—';
    return s.replace(/-/g, sep);
  }
  var toastTimer = null;
  function toast(msg, sub){
    var box = $('#toast'), main = $('#toastMsg'), s = $('#toastSub');
    if (!box || !main) return;
    if (main.childNodes[0]) main.childNodes[0].nodeValue = msg;
    else main.textContent = msg;
    if (s) s.textContent = sub || '';
    box.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function(){ box.classList.remove('on'); }, 3600);
  }
  function myClub(s){
    var m = memberNow();
    if (m && digits(m.phone) === phoneOf(s) && m.club) return m.club;
    if (s && s.club) return s.club;
    if (m && m.club) return m.club;
    return 'KPPGF 동호인';
  }

  /* ---------------- 로컬 저장 (localStorage 폴백) ---------------- */
  function loadLocal(){
    var raw = readJSON(localStorage, LS_RECORDS);
    var items = (raw && Array.isArray(raw.items)) ? raw.items : (Array.isArray(raw) ? raw : []);
    return items.filter(function(r){ return r && r.date && r.course; });
  }
  function saveLocal(items){
    try { localStorage.setItem(LS_RECORDS, JSON.stringify({ v: 1, items: items })); } catch (e) {}
  }

  /* ---------------- Supabase RPC ---------------- */
  function rpc(name, body){
    if (!BASE || !KEY) return Promise.resolve({ ok: false, status: 0, offline: true });
    var headers = { apikey: KEY, 'Content-Type': 'application/json', Accept: 'application/json' };
    var init = { method: 'POST', headers: headers, body: JSON.stringify(body || {}), cache: 'no-store' };
    var ctrl = null, timer = null;
    if (typeof window.AbortController !== 'undefined'){
      ctrl = new window.AbortController();
      init.signal = ctrl.signal;
    }
    var run = fetch(BASE + '/rest/v1/rpc/' + name, init).then(function(res){
      return res.text().then(function(txt){
        var data = null;
        try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = txt; }
        return { ok: res.ok, status: res.status, data: data };
      });
    }).catch(function(err){
      return { ok: false, status: 0, offline: true, error: String((err && err.message) || err) };
    });
    var guard = new Promise(function(resolve){
      timer = setTimeout(function(){
        try { if (ctrl) ctrl.abort(); } catch (e) {}
        resolve({ ok: false, status: 0, offline: true, error: 'timeout' });
      }, TIMEOUT);
    });
    return Promise.race([run, guard]).then(function(r){ clearTimeout(timer); return r; });
  }
  function mapDb(r){
    if (!r) return null;
    return {
      id: 'db-' + (r.id == null ? Math.random().toString(36).slice(2) : r.id),
      db: true,
      name: r.name || '회원',
      club: r.club || '',
      date: String(r.played_on || r.date || '').slice(0, 10),
      course: r.course || '',
      type: Number(r.rounds || r.type) === 36 ? 36 : 18,
      strokes: Number(r.strokes) || 0,
      holeinone: !!r.holeinone,
      eagle: !!r.eagle,
      best: !!r.best,
      is_public: !!r.is_public,
      cert_no: r.cert_no || '',
      created_at: r.created_at || ''
    };
  }

  /* ---------------- 보드 데이터 ---------------- */
  function byDateDesc(a, b){
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return String(b.created_at || '').localeCompare(String(a.created_at || ''));
  }
  function boardItems(){
    var seen = {}, out = [];
    var pub = (state.dbPublic || [])
      .concat((state.dbMine || []).filter(function(r){ return r.is_public; }))
      .concat((state.local || []).filter(function(r){ return r.is_public; }));
    SEED.concat(pub).forEach(function(r){
      var k = (r.cert_no || '') + '|' + r.name + '|' + r.date + '|' + r.course;
      if (seen[k]) return;
      seen[k] = 1;
      out.push(r);
    });
    out.sort(byDateDesc);
    return out;
  }
  function matches(r, f){
    if (f === 'hio') return !!r.holeinone;
    if (f === 'eagle') return !!r.eagle;
    if (f === 'best') return !!r.best;
    return true;
  }
  function flagsOf(r){
    var a = [];
    if (r.holeinone) a.push('홀인원');
    if (r.eagle) a.push('이글');
    if (r.best) a.push('생애 최저타');
    return a;
  }

  function cardHTML(r){
    var primary = r.holeinone ? 'hio' : (r.eagle ? 'eagle' : 'best');
    var tag = r.holeinone ? 'Hole in One' : (r.eagle ? 'Eagle' : 'Life Best');
    var flags = flagsOf(r);
    return '<article class="hof-card">' +
      '<div class="hof-card__top"><span class="hof-tag hof-tag--' + primary + '">' + tag + '</span>' +
        '<span class="hof-card__date">' + fmtDate(r.date) + '</span></div>' +
      '<h3>' + esc(r.name) + '</h3>' +
      '<p class="hof-card__club">' + esc(r.club || 'KPPGF 동호인') + '</p>' +
      '<span class="hof-card__ach"><i>◆</i>' + esc(flags.join(' · ')) + '</span>' +
      '<div class="hof-card__meta">' +
        '<span>구장<b>' + esc(r.course) + '</b></span>' +
        '<span>라운드<b>' + r.type + '홀</b></span>' +
        '<span>총타수<b>' + r.strokes + '타</b></span>' +
      '</div>' +
      '<div class="hof-card__foot">' +
        '<span class="hof-card__seed">' + (r.seed ? 'KPPGF 창립 기념' : (r.db ? 'KRONOS 회원' : 'KRONOS 기록관')) + '</span>' +
        (flags.length ? '<button class="hof-card__btn" type="button" data-cert-board="' + esc(r.id) + '">인증서 보기</button>' : '') +
      '</div>' +
    '</article>';
  }

  function renderBoard(){
    var grid = $('#hofGrid');
    if (!grid) return;
    var all = boardItems();
    state.byId = {};
    all.forEach(function(r){ state.byId[r.id] = r; });
    if (sessionNow()){
      myRecords().forEach(function(r){ state.byId[r.id] = r; });
    }

    var counts = {
      all: all.length,
      hio: all.filter(function(r){ return r.holeinone; }).length,
      eagle: all.filter(function(r){ return r.eagle; }).length,
      best: all.filter(function(r){ return r.best; }).length
    };
    Object.keys(counts).forEach(function(k){
      var el = $('#hofN-' + k);
      if (el) el.textContent = counts[k];
    });
    var ca = $('#hofCountAll'), ch = $('#hofCountHio'), ce = $('#hofCountEagle'), cb = $('#hofCountBest');
    if (ca) ca.textContent = counts.all;
    if (ch) ch.textContent = counts.hio;
    if (ce) ce.textContent = counts.eagle;
    if (cb) cb.textContent = counts.best;

    var list = all.filter(function(r){ return matches(r, state.filter); });
    grid.innerHTML = list.length
      ? list.map(cardHTML).join('')
      : '<div class="hof-empty">아직 이 부문에 등재된 기록이 없습니다.<br />첫 기록의 주인공이 되어 보세요.</div>';
  }

  /* ---------------- 내 기록 ---------------- */
  function myRecords(){
    var s = sessionNow();
    var phone = phoneOf(s);
    if (!phone) return [];
    var local = (state.local || []).filter(function(r){ return digits(r.phone) === phone; });
    var seen = {};
    return (state.dbMine || []).concat(local).filter(function(r){
      var k = (r.cert_no || '') + '|' + r.date + '|' + r.course + '|' + r.strokes;
      if (seen[k]) return false;
      seen[k] = 1;
      return true;
    }).sort(byDateDesc);
  }

  function statHTML(value, unit, cls){
    return '<div class="hof-stat' + (cls ? ' ' + cls : '') + '">' +
      '<small>' + value[0] + '</small><b>' + value[1] + (unit ? '<em>' + unit + '</em>' : '') + '</b></div>';
  }

  function loginHTML(){
    return '<div class="hof-login">' +
      '<div>' +
        '<h4>로그인하면 기록이 평생 남습니다</h4>' +
        '<p>라운드 타수를 등록하면 기록관에 쌓이고, 홀인원·이글·최저타에는 공식 인증서가 나옵니다.</p>' +
        '<div class="hof-login__acts">' +
          '<button class="hof-login__gold" type="button" data-authopen="login">로그인</button>' +
          '<button class="hof-login__ghost" type="button" data-authopen="signup">회원가입</button>' +
          '<button class="hof-login__ghost" type="button" id="hofSampleBtn">샘플 인증서 미리보기</button>' +
        '</div>' +
      '</div>' +
      '<ul class="hof-perks">' +
        '<li><i>1</i><span>라운드 수 · 라이프 베스트 · 홀인원 · 이글</span></li>' +
        '<li><i>2</i><span>동의하면 <b>명예의 전당 보드</b>에 등재</span></li>' +
        '<li><i>3</i><span><b>디지털 인증서(PNG)</b> 저장·공유</span></li>' +
      '</ul>' +
    '</div>';
  }

  function roomHTML(s){
    return '<div class="hof-room__grid">' +
      '<div class="hof-panel">' +
        '<div class="hof-panel__hd"><b>내 요약</b><span>' + esc(nameLabel(s.name)) + '</span></div>' +
        '<div class="hof-stats">' +
          statHTML(['총 라운드 수', '<span id="hofStatRounds">0</span>'], '회') +
          statHTML(['라이프 베스트', '<span id="hofStatBest">—</span>'], '', 'hof-stat--gold') +
          statHTML(['홀인원', '<span id="hofStatHio">0</span>'], '회') +
          statHTML(['이글', '<span id="hofStatEagle">0</span>'], '회') +
        '</div>' +
        '<form class="hof-form" id="hofForm" novalidate>' +
          '<p class="hof-form__title"><i>+</i>라운드 기록 등록</p>' +
          '<div class="hof-form__grid">' +
            '<div class="hof-field" data-f="hofDate">' +
              '<label for="hofDate">라운드 날짜</label>' +
              '<input id="hofDate" type="date" max="' + todayStr() + '" value="' + todayStr() + '" />' +
            '</div>' +
            '<div class="hof-field" data-f="hofCourse">' +
              '<label for="hofCourse">구장명</label>' +
              '<input id="hofCourse" type="text" list="hofCourseList" autocomplete="off" placeholder="예: 대구 팔현 파크골프장" />' +
            '</div>' +
          '</div>' +
          '<div class="hof-form__grid">' +
            '<div class="hof-field" data-f="hofType">' +
              '<label>라운드 유형</label>' +
              '<div class="hof-seg" role="radiogroup" aria-label="라운드 유형">' +
                '<label><input type="radio" name="hofType" value="18" checked /><span>18홀</span></label>' +
                '<label><input type="radio" name="hofType" value="36" /><span>36홀</span></label>' +
              '</div>' +
            '</div>' +
            '<div class="hof-field" data-f="hofStrokes">' +
              '<label for="hofStrokes">총 타수</label>' +
              '<input id="hofStrokes" type="number" inputmode="numeric" min="30" max="150" placeholder="예: 72" />' +
              '<span class="hof-hint" id="hofStrokeHint">18홀 기준 보통 55~90타</span>' +
            '</div>' +
          '</div>' +
          '<div class="hof-field" data-f="hofFlags">' +
            '<label>달성 기록 <em>해당 시 체크</em></label>' +
            '<div class="hof-checks">' +
              '<label class="hof-check"><input type="checkbox" id="hofHio" /><span>홀인원</span></label>' +
              '<label class="hof-check"><input type="checkbox" id="hofEagle" /><span>이글</span></label>' +
              '<label class="hof-check"><input type="checkbox" id="hofBest" /><span>생애 최저타</span></label>' +
            '</div>' +
          '</div>' +
          '<label class="hof-agree"><input type="checkbox" id="hofPublic" />' +
            '<span><b>명예의 전당 공개</b>에 동의합니다' +
            '<em>이름·소속·구장·타수만 공개되며, 연락처와 주소는 공개되지 않습니다.</em></span></label>' +
          '<p class="hof-form__err" id="hofErr" role="alert"></p>' +
          '<div class="hof-form__acts">' +
            '<button class="hof-submit" type="submit" id="hofSubmit">기록 등록</button>' +
            '<button class="hof-reset" type="button" id="hofReset">입력 초기화</button>' +
          '</div>' +
          '<datalist id="hofCourseList">' + COURSES.map(function(c){ return '<option value="' + esc(c) + '"></option>'; }).join('') + '</datalist>' +
        '</form>' +
      '</div>' +
      '<div class="hof-panel">' +
        '<div class="hof-panel__hd"><b>내 기록</b><span id="hofMyCount">0 라운드</span></div>' +
        '<div class="hof-list" id="hofList"></div>' +
      '</div>' +
    '</div>';
  }

  function recHTML(r){
    var flags = flagsOf(r);
    return '<div class="hof-rec">' +
      '<div class="hof-rec__top">' +
        '<div><p class="hof-rec__course">' + esc(r.course) + '</p>' +
          '<p class="hof-rec__sub">' + fmtDate(r.date) + ' · ' + r.type + '홀 라운드</p></div>' +
        '<span class="hof-rec__score">' + r.strokes + '<em>타</em></span>' +
      '</div>' +
      '<div class="hof-rec__bottom">' +
        '<div class="hof-rec__tags">' +
          flags.map(function(f){ return '<span class="hof-mini">' + f + '</span>'; }).join('') +
          (r.is_public ? '<span class="hof-mini hof-mini--pub">공개</span>' : '') +
          (r.db ? '<span class="hof-mini hof-mini--db">DB</span>' : '') +
        '</div>' +
        (flags.length ? '<button class="hof-certbtn" type="button" data-cert-mine="' + esc(r.id) + '">인증서 발급</button>' : '') +
      '</div>' +
    '</div>';
  }

  function renderMy(){
    var s = sessionNow();
    if (!s) return;
    var mine = myRecords();
    state.byId = state.byId || {};
    mine.forEach(function(r){ state.byId[r.id] = r; });

    var best = null;
    mine.forEach(function(r){ if (!best || r.strokes < best.strokes) best = r; });
    var setText = function(sel, v){ var el = $(sel); if (el) el.textContent = v; };
    setText('#hofStatRounds', mine.length);
    setText('#hofStatHio', mine.filter(function(r){ return r.holeinone; }).length);
    setText('#hofStatEagle', mine.filter(function(r){ return r.eagle; }).length);
    var bestEl = $('#hofStatBest');
    if (bestEl){
      bestEl.innerHTML = best ? (best.strokes + '<em>타 · ' + best.type + '홀</em>') : '—';
    }
    var cnt = $('#hofMyCount');
    if (cnt) cnt.textContent = mine.length + ' 라운드';
    var list = $('#hofList');
    if (list){
      list.innerHTML = mine.length
        ? mine.map(recHTML).join('')
        : '<div class="hof-empty-list">아직 등록한 라운드가 없습니다.<br />첫 라운드를 등록하고 <b>명예의 전당</b>에 이름을 올려 보세요.</div>';
    }
  }

  function refreshMode(){
    var el = $('#hofMode'), txt = $('#hofModeTxt');
    if (!el || !txt) return;
    var s = sessionNow();
    var db = !!(s && s.hash && state.dbReady);
    el.classList.toggle('db', db);
    if (db){
      txt.textContent = '크로노스 서버(DB)에 저장';
      el.title = 'Supabase kronos_records 테이블에 저장됩니다';
    } else if (s){
      txt.textContent = '이 브라우저에 저장';
      el.title = 'Supabase SQL 설치 전이라 이 브라우저(localStorage)에 저장됩니다';
    } else {
      txt.textContent = '로그인하면 기록 저장';
      el.title = '로그인 후 라운드 기록을 등록할 수 있습니다';
    }
  }

  function renderRoom(){
    var body = $('#hofRoomBody');
    if (!body) return;
    var s = sessionNow();
    var key = s ? (phoneOf(s) + '|' + (s.name || '') + '|' + (s.hash ? 'h' : 'l')) : '';
    if (body.getAttribute('data-key') === key){
      renderMy();
      refreshMode();
      return;
    }
    body.setAttribute('data-key', key);
    if (!s){
      body.innerHTML = loginHTML();
    } else {
      body.innerHTML = roomHTML(s);
      wireForm();
    }
    renderMy();
    refreshMode();
  }

  /* ---------------- 기록 등록 ---------------- */
  function fieldFail(id, msg){
    var f = $('.hof-field[data-f="' + id + '"]');
    if (f) f.classList.add('bad');
    var err = $('#hofErr');
    if (err){ err.textContent = msg; err.classList.add('on'); }
    var input = f ? f.querySelector('input') : null;
    if (input){ try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); } }
  }
  function clearFail(){
    $$('.hof-field', $('#hofForm') || document).forEach(function(f){ f.classList.remove('bad'); });
    var err = $('#hofErr');
    if (err){ err.textContent = ''; err.classList.remove('on'); }
  }
  function formType(){
    var r = document.querySelector('input[name="hofType"]:checked');
    return r && String(r.value) === '36' ? 36 : 18;
  }
  function setStrokeHint(){
    var t = formType();
    var inp = $('#hofStrokes'), hint = $('#hofStrokeHint');
    if (inp){
      inp.min = t === 36 ? '60' : '30';
      inp.max = t === 36 ? '300' : '150';
      inp.placeholder = t === 36 ? '예: 130' : '예: 72';
    }
    if (hint) hint.textContent = t === 36 ? '36홀 기준 보통 110~180타' : '18홀 기준 보통 55~90타';
    autoBest();
  }
  function bestOfType(t){
    var best = null;
    myRecords().forEach(function(r){ if (r.type === t && (best === null || r.strokes < best)) best = r.strokes; });
    return best;
  }
  function autoBest(){
    var inp = $('#hofStrokes'), chk = $('#hofBest');
    if (!inp || !chk) return;
    var v = Number(inp.value);
    if (!v) return;
    var best = bestOfType(formType());
    if (best === null || v < best) chk.checked = true;
  }
  function validate(v){
    if (!v.date) return { id: 'hofDate', msg: '라운드 날짜를 선택해 주세요' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date)) return { id: 'hofDate', msg: '날짜를 다시 선택해 주세요' };
    if (v.date > todayStr()) return { id: 'hofDate', msg: '오늘 이후 날짜는 등록할 수 없습니다' };
    if (v.date < '2000-01-01') return { id: 'hofDate', msg: '날짜를 다시 확인해 주세요' };
    if (v.course.length < 2) return { id: 'hofCourse', msg: '구장명을 입력해 주세요 (예: 대구 팔현 파크골프장)' };
    var min = v.type === 36 ? 60 : 30, max = v.type === 36 ? 300 : 150;
    if (!v.strokes) return { id: 'hofStrokes', msg: '총 타수를 입력해 주세요' };
    if (v.strokes < min || v.strokes > max){
      return { id: 'hofStrokes', msg: v.type + '홀 총 타수는 ' + min + '~' + max + '타 사이로 입력해 주세요' };
    }
    return null;
  }
  function newCertNo(code, date){
    var d = String(date || todayStr()).replace(/-/g, '');
    var n = String(Math.floor(Math.random() * 9000) + 1000);
    return 'KR-' + code + '-' + d + '-' + n;
  }
  function saveRecord(rec){
    var s = sessionNow();
    if (!s || !s.hash || !phoneOf(s) || !BASE) return Promise.resolve({ ok: false, localOnly: true });
    return rpc('kronos_record_add', {
      p_phone: phoneOf(s),
      p_hash: String(s.hash),
      p: {
        date: rec.date, course: rec.course, rounds: rec.type, strokes: rec.strokes,
        holeinone: rec.holeinone, eagle: rec.eagle, best: rec.best,
        is_public: rec.is_public, cert_no: rec.cert_no
      }
    }).then(function(r){
      if (r.ok && r.data && r.data.ok && r.data.record){
        state.dbReady = true;
        return { ok: true, record: mapDb(r.data.record) };
      }
      return { ok: false, status: r.status, offline: !!r.offline, error: (r.data && r.data.error) || '' };
    });
  }

  function submitRecord(){
    var s = sessionNow();
    if (!s){
      toast('로그인이 필요합니다', '로그인 후 라운드 기록을 등록할 수 있습니다');
      return;
    }
    clearFail();
    var v = {
      date: ($('#hofDate') || {}).value || '',
      course: (($('#hofCourse') || {}).value || '').trim(),
      type: formType(),
      strokes: Number((($('#hofStrokes') || {}).value || '').replace(/[^\d]/g, '')),
      hio: !!($('#hofHio') && $('#hofHio').checked),
      eagle: !!($('#hofEagle') && $('#hofEagle').checked),
      best: !!($('#hofBest') && $('#hofBest').checked),
      isPublic: !!($('#hofPublic') && $('#hofPublic').checked)
    };
    var bad = validate(v);
    if (bad){ fieldFail(bad.id, bad.msg); return; }

    var best = bestOfType(v.type);
    var isBest = v.best || best === null || v.strokes < best;
    var flags = { holeinone: v.hio, eagle: v.eagle, best: isBest };
    var code = flags.holeinone ? 'HIO' : (flags.eagle ? 'EGL' : (flags.best ? 'BST' : 'REC'));
    var cert = (flags.holeinone || flags.eagle || flags.best) ? newCertNo(code, v.date) : '';
    var rec = {
      id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      phone: phoneOf(s),
      name: s.name || '회원',
      club: myClub(s),
      date: v.date, course: v.course, type: v.type, strokes: v.strokes,
      holeinone: flags.holeinone, eagle: flags.eagle, best: flags.best,
      is_public: v.isPublic, cert_no: cert,
      created_at: new Date().toISOString()
    };

    var btn = $('#hofSubmit');
    if (btn){ btn.disabled = true; btn.textContent = '저장 중…'; }
    var done = function(){ if (btn){ btn.disabled = false; btn.textContent = '기록 등록'; } };

    saveRecord(rec).then(function(res){
      var sub;
      if (res.ok){
        state.dbMine = [res.record].concat(state.dbMine || []);
        sub = '크로노스 서버에 저장했습니다' + (rec.is_public ? ' · 명예의 전당에 공개' : '');
      } else {
        state.local = (state.local || []).concat([rec]);
        saveLocal(state.local);
        sub = '이 브라우저에 저장했습니다' + (rec.is_public ? ' · 공개 기록은 이 브라우저에서만 보입니다' : '');
      }
      done();
      resetForm();
      renderBoard();
      renderMy();
      refreshMode();
      var msg = '라운드 기록을 등록했습니다';
      if (cert) msg += ' · 인증서 발급 가능';
      if (isBest && best !== null && v.strokes < best){
        sub += ' · 생애 최저타 갱신(' + best + '타 → ' + v.strokes + '타)';
      }
      toast(msg, sub);
    }).catch(function(){
      done();
      state.local = (state.local || []).concat([rec]);
      saveLocal(state.local);
      resetForm();
      renderBoard();
      renderMy();
      toast('이 브라우저에 기록을 저장했습니다', '서버 연결이 되면 다시 등록해 주세요');
    });
  }

  function resetForm(keepDate){
    var d = $('#hofDate'), c = $('#hofCourse'), st = $('#hofStrokes');
    if (d) d.value = keepDate ? todayStr() : todayStr();
    if (c) c.value = '';
    if (st) st.value = '';
    ['#hofHio', '#hofEagle', '#hofBest', '#hofPublic'].forEach(function(sel){
      var el = $(sel); if (el) el.checked = false;
    });
    var r = document.querySelector('input[name="hofType"][value="18"]');
    if (r) r.checked = true;
    clearFail();
    setStrokeHint();
  }

  function wireForm(){
    var form = $('#hofForm');
    if (!form) return;
    form.addEventListener('submit', function(e){ e.preventDefault(); submitRecord(); });
    var reset = $('#hofReset');
    if (reset) reset.addEventListener('click', function(){ resetForm(); toast('입력란을 비웠습니다'); });
    $$('input[name="hofType"]', form).forEach(function(r){ r.addEventListener('change', setStrokeHint); });
    var st = $('#hofStrokes');
    if (st) st.addEventListener('input', autoBest);
    $$('#hofForm input', form).forEach(function(el){
      el.addEventListener('input', function(){
        var f = el.closest('.hof-field');
        if (f) f.classList.remove('bad');
        var err = $('#hofErr');
        if (err){ err.textContent = ''; err.classList.remove('on'); }
      });
    });
    setStrokeHint();
  }

  /* ---------------- 인증서 ---------------- */
  function achOf(rec){
    var flags = [];
    if (rec.holeinone) flags.push('홀인원');
    if (rec.eagle) flags.push('이글');
    if (rec.best) flags.push('생애 최저타');
    var key = rec.holeinone ? 'hio' : (rec.eagle ? 'eagle' : 'best');
    var map = {
      hio: { code:'HIO', en:'HOLE IN ONE', kr:'홀인원 달성', title:'디지털 홀인원 인증서',
             lead:'한 번의 티샷으로 홀컵을 넣은 기록을 크로노스 명예의 전당에 공식 등재합니다.' },
      eagle: { code:'EGL', en:'EAGLE', kr:'이글 달성', title:'디지털 이글 인증서',
             lead:'파보다 두 타 적게 마친 기록을 크로노스 명예의 전당에 공식 등재합니다.' },
      best: { code:'BST', en:'LIFE BEST', kr:'생애 최저타', title:'디지털 최저타 인증서',
             lead:'자신의 최저 타수를 갱신한 기록을 크로노스 명예의 전당에 공식 등재합니다.' }
    };
    var a = map[key];
    return {
      key: key, code: a.code, en: a.en, title: a.title, lead: a.lead,
      kr: flags.length > 1 ? flags.join(' · ') + ' 달성' : a.kr,
      flags: flags
    };
  }
  function clubLine(rec){
    var c = String(rec.club || '').trim();
    if (!c || c === 'KPPGF 동호인') return 'KPPGF 동호인';
    return c + ' · KPPGF 회원';
  }

  function openCert(rec, sample){
    if (!rec) return;
    certCurrent = rec;
    certSample = !!sample;
    var a = achOf(rec);
    certAchCache = a;
    var no = rec.cert_no || (sample ? 'KR-' + a.code + '-DEMO-0001' : newCertNo(a.code, rec.date));
    $('#certTitle').textContent = a.title;
    $('#certAch').textContent = a.en;
    $('#certAchKr').textContent = a.kr;
    $('#certLead').textContent = a.lead;
    $('#certName').textContent = rec.name || '회원';
    $('#certClub').textContent = clubLine(rec);
    $('#certDetails').innerHTML = [
      ['라운드 날짜', fmtDate(rec.date)],
      ['구 장', rec.course || '—'],
      ['라운드', (rec.type || 18) + '홀'],
      ['총 타수', (rec.strokes || '—') + '타']
    ].map(function(c){
      return '<div class="cert-cell"><small>' + c[0] + '</small><b>' + esc(c[1]) + '</b></div>';
    }).join('');
    $('#certNo').textContent = no;
    $('#certIssued').textContent = fmtDate(todayStr()) + ' 발급';
    var tag = $('#certSample');
    if (tag) tag.hidden = !sample;

    var scrim = $('#certScrim'), modal = $('#certModal');
    scrim.classList.add('on');
    modal.classList.add('on');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    $('#certClose').focus({ preventScroll: true });
    drawCert(rec, sample);
  }
  function closeCert(){
    var scrim = $('#certScrim'), modal = $('#certModal');
    if (!modal || !modal.classList.contains('on')) return;
    scrim.classList.remove('on');
    modal.classList.remove('on');
    modal.setAttribute('aria-hidden', 'true');
    var authOpen = document.querySelector('.auth-modal.on');
    var cartOpen = document.querySelector('.cart.on');
    if (!authOpen && !cartOpen) document.body.style.overflow = '';
  }

  /* ---------------- 캔버스 PNG 렌더링 ---------------- */
  var imgCache = {};
  function loadImg(src){
    if (!src) return Promise.resolve(null);
    if (imgCache[src]) return Promise.resolve(imgCache[src].ok ? imgCache[src].img : null);
    return new Promise(function(resolve){
      var im = new Image();
      im.onload = function(){ imgCache[src] = { ok: true, img: im }; resolve(im); };
      im.onerror = function(){ imgCache[src] = { ok: false }; resolve(null); };
      im.src = src;
    });
  }
  function drawCert(rec, sample){
    var cv = $('#certCanvas');
    if (!cv) return Promise.resolve(null);
    var W = 1600, H = 1120;
    cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    return Promise.all([loadImg(IMG_EMBLEM), loadImg(IMG_SEAL), loadImg(IMG_KPPGF)]).then(function(imgs){
      var emblem = imgs[0], seal = imgs[1], kppgf = imgs[2];
      var a = achOf(rec);
      var no = rec.cert_no || (sample ? 'KR-' + a.code + '-DEMO-0001' : newCertNo(a.code, rec.date));

      /* 배경 */
      var g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#07111B'); g.addColorStop(.46, '#0D1B2A'); g.addColorStop(1, '#13263B');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

      var glow = ctx.createRadialGradient(W / 2, 30, 0, W / 2, 30, 780);
      glow.addColorStop(0, 'rgba(200,174,125,.24)'); glow.addColorStop(1, 'rgba(200,174,125,0)');
      ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);

      /* 미세 그리드 */
      ctx.strokeStyle = 'rgba(200,174,125,.055)'; ctx.lineWidth = 1;
      for (var gx = 80; gx < W; gx += 80){ ctx.beginPath(); ctx.moveTo(gx + .5, 0); ctx.lineTo(gx + .5, H); ctx.stroke(); }
      for (var gy = 80; gy < H; gy += 80){ ctx.beginPath(); ctx.moveTo(0, gy + .5); ctx.lineTo(W, gy + .5); ctx.stroke(); }

      var vg = ctx.createRadialGradient(W / 2, H / 2, 140, W / 2, H / 2, 880);
      vg.addColorStop(0, 'rgba(7,17,27,0)'); vg.addColorStop(1, 'rgba(7,17,27,.6)');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

      /* 이중 골드 프레임 + 코너 장식 */
      ctx.strokeStyle = 'rgba(200,174,125,.6)'; ctx.lineWidth = 2; ctx.strokeRect(44, 44, W - 88, H - 88);
      ctx.strokeStyle = 'rgba(200,174,125,.24)'; ctx.lineWidth = 1; ctx.strokeRect(62, 62, W - 124, H - 124);
      ctx.strokeStyle = 'rgba(212,175,55,.9)'; ctx.lineWidth = 3;
      [[62, 62, 1, 1], [W - 62, 62, -1, 1], [62, H - 62, 1, -1], [W - 62, H - 62, -1, -1]].forEach(function(c){
        ctx.beginPath();
        ctx.moveTo(c[0], c[1] + 26 * c[3]);
        ctx.lineTo(c[0], c[1]);
        ctx.lineTo(c[0] + 26 * c[2], c[1]);
        ctx.stroke();
      });

      function txt(str, x, y, o){
        o = o || {};
        var size = o.size || 24, weight = o.weight || 400;
        ctx.font = weight + ' ' + size + 'px ' + (o.sans ? SANS : SERIF);
        ctx.fillStyle = o.color || '#F7F4EE';
        str = String(str == null ? '' : str);
        if (o.track){
          var chars = Array.from(str);
          var widths = chars.map(function(ch){ return ctx.measureText(ch).width; });
          var total = widths.reduce(function(s, w){ return s + w; }, 0) + o.track * (chars.length - 1);
          var sx = o.align === 'right' ? x - total : (o.align === 'left' ? x : x - total / 2);
          ctx.textAlign = 'left';
          for (var i = 0; i < chars.length; i++){
            ctx.fillText(chars[i], sx, y);
            sx += widths[i] + o.track;
          }
        } else {
          ctx.textAlign = o.align || 'center';
          ctx.fillText(str, x, y);
        }
      }
      function divider(y, half){
        var lg = ctx.createLinearGradient(W / 2 - half, 0, W / 2 + half, 0);
        lg.addColorStop(0, 'rgba(200,174,125,0)');
        lg.addColorStop(.5, 'rgba(200,174,125,.7)');
        lg.addColorStop(1, 'rgba(200,174,125,0)');
        ctx.strokeStyle = lg; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(W / 2 - half, y); ctx.lineTo(W / 2 + half, y); ctx.stroke();
        ctx.save(); ctx.translate(W / 2, y); ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#C8AE7D'; ctx.fillRect(-3, -3, 6, 6); ctx.restore();
      }

      /* 상단 공동 엠블럼 — KRONOS × KPPGF */
      var kH = 92, sH = 92, gap = 26, xW = 22;
      if (emblem && kppgf){
        var kW = kH * (emblem.width / emblem.height);
        var totalW = kW + gap + xW + gap + sH;
        var sx = (W - totalW) / 2;
        ctx.drawImage(emblem, sx, 92, kW, kH);
        txt('×', sx + kW + gap + xW / 2, 152, { size: 20, color: 'rgba(200,174,125,.62)' });
        ctx.drawImage(kppgf, sx + kW + gap * 2 + xW, 92, sH, sH);
      } else if (emblem){
        var kWi = kH * (emblem.width / emblem.height);
        ctx.drawImage(emblem, (W - kWi) / 2, 92, kWi, kH);
      }
      txt('KRONOS × KPPGF', W / 2, 258, { size: 30, weight: 600, track: 11, color: '#C8AE7D' });
      txt('KOREA PROFESSIONAL PARK GOLF FEDERATION · OFFICIAL PARTNER', W / 2, 290, { size: 13, weight: 500, track: 4, color: 'rgba(247,244,238,.42)', sans: true });
      divider(318, 210);

      txt('CERTIFICATE OF ACHIEVEMENT', W / 2, 356, { size: 16, weight: 500, track: 8, color: 'rgba(247,244,238,.55)', sans: true });
      txt('디지털 인증서', W / 2, 408, { size: 38, weight: 600, color: '#F7F4EE', track: 4 });

      /* 달성 내용 */
      txt(a.en, W / 2, 514, { size: 72, weight: 600, color: '#D4AF37', track: 4 });
      txt(a.kr, W / 2, 558, { size: 22, weight: 500, color: 'rgba(247,244,238,.78)', sans: true, track: 2 });
      txt(a.lead, W / 2, 604, { size: 16, color: 'rgba(247,244,238,.46)', sans: true });

      /* 성명 */
      txt('성 명', W / 2, 656, { size: 12, weight: 600, track: 6, color: 'rgba(200,174,125,.62)', sans: true });
      txt(rec.name || '회원', W / 2, 736, { size: 74, weight: 600, color: '#FFFFFF', track: 2 });
      txt(clubLine(rec), W / 2, 776, { size: 20, color: 'rgba(247,244,238,.72)', sans: true, track: 1 });

      /* 상세 4칸 */
      var cells = [
        ['라운드 날짜', fmtDate(rec.date)],
        ['구 장', rec.course || '—'],
        ['라운드', (rec.type || 18) + '홀'],
        ['총 타수', (rec.strokes || '—') + '타']
      ];
      var xs = [290, 630, 970, 1310];
      cells.forEach(function(c, i){
        txt(c[0], xs[i], 828, { size: 11, weight: 600, track: 4, color: 'rgba(200,174,125,.68)', sans: true });
        var vs = 20, val = String(c[1]);
        ctx.font = '600 ' + vs + 'px ' + SERIF;
        while (ctx.measureText(val).width > 296 && vs > 12){
          vs -= 1;
          ctx.font = '600 ' + vs + 'px ' + SERIF;
        }
        txt(val, xs[i], 866, { size: vs, weight: 600, color: '#F7F4EE' });
      });
      ctx.strokeStyle = 'rgba(200,174,125,.18)'; ctx.lineWidth = 1;
      [460, 800, 1140].forEach(function(x){
        ctx.beginPath(); ctx.moveTo(x, 812); ctx.lineTo(x, 876); ctx.stroke();
      });
      ctx.beginPath(); ctx.moveTo(120, 906); ctx.lineTo(W - 120, 906); ctx.stroke();

      /* 도장 · 서명 · 인증번호 */
      if (seal){
        var cx = 252, cy = 966, r = 45;
        ctx.save();
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
        ctx.fillStyle = '#E9E1D2'; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
        ctx.drawImage(seal, cx - r, cy - r, r * 2, r * 2);
        ctx.restore();
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(200,174,125,.85)'; ctx.lineWidth = 2; ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, cy, r + 5, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(200,174,125,.25)'; ctx.lineWidth = 1; ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(200,174,125,.45)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(648, 992); ctx.lineTo(952, 992); ctx.stroke();
      txt('이승민', W / 2, 980, { size: 30, weight: 600, color: '#F7F4EE', track: 2 });
      txt('KRONOS 대표', W / 2, 1022, { size: 11, weight: 500, track: 3, color: 'rgba(247,244,238,.5)', sans: true });

      txt('CERT NO.', 1378, 936, { size: 9, weight: 600, track: 3, color: 'rgba(200,174,125,.72)', sans: true, align: 'right' });
      txt(no, 1378, 964, { size: 15, weight: 500, color: '#F7F4EE', sans: true, align: 'right' });
      txt('ISSUED ' + fmtDate(todayStr()), 1378, 988, { size: 10, color: 'rgba(247,244,238,.46)', sans: true, align: 'right' });
      txt('kronosparkgolf.com', 1378, 1010, { size: 10, color: 'rgba(200,174,125,.5)', sans: true, align: 'right' });

      txt('(사)대한프로파크골프연맹 공식 공인구 인증 · 전국대회 운영 파트너', W / 2, 1044, { size: 11, weight: 500, track: 3, color: 'rgba(247,244,238,.4)', sans: true });

      if (sample){
        ctx.save();
        ctx.translate(W / 2, H / 2);
        ctx.rotate(-Math.PI / 9);
        ctx.font = '700 150px ' + SANS;
        ctx.fillStyle = 'rgba(212,175,55,.055)';
        ctx.textAlign = 'center';
        ctx.fillText('SAMPLE', 0, 50);
        ctx.restore();
      }
      return cv;
    });
  }

  function downloadCert(){
    if (!certCurrent) return;
    var btn = $('#certDownload');
    if (btn){ btn.disabled = true; btn.textContent = '이미지 만드는 중…'; }
    var restore = function(){ if (btn){ btn.disabled = false; btn.textContent = '인증서 이미지 저장 (PNG)'; } };
    drawCert(certCurrent, certSample).then(function(cv){
      if (!cv) throw new Error('canvas');
      return new Promise(function(resolve){ cv.toBlob(function(b){ resolve(b); }, 'image/png'); });
    }).then(function(blob){
      if (!blob) throw new Error('blob');
      var a = certAchCache || achOf(certCurrent);
      var safeName = String(certCurrent.name || 'member').replace(/[\\/:*?"<>|\s]/g, '');
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = 'KRONOS_' + (certSample ? 'SAMPLE_' : '') + '인증서_' + a.code + '_' + safeName + '_' + String(certCurrent.date || '').replace(/-/g, '') + '.png';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function(){ URL.revokeObjectURL(url); }, 5000);
      restore();
      toast('인증서 이미지를 저장했습니다', '카카오톡·문자로 바로 보낼 수 있습니다');
    }).catch(function(){
      restore();
      toast('인증서 이미지를 만들지 못했습니다', '잠시 후 다시 시도해 주세요');
    });
  }

  /* ---------------- 이벤트 ---------------- */
  function sampleRecord(){
    return {
      id: 'sample',
      name: '체험 동호인',
      club: 'KRONOS 데모 클럽',
      date: todayStr(),
      course: '대구 팔현 파크골프장',
      type: 18,
      strokes: 64,
      holeinone: true,
      eagle: false,
      best: true,
      is_public: false,
      cert_no: 'KR-HIO-DEMO-0001'
    };
  }

  function wire(){
    $$('.hof-chip').forEach(function(chip){
      chip.addEventListener('click', function(){
        $$('.hof-chip').forEach(function(c){ c.setAttribute('aria-pressed', 'false'); });
        chip.setAttribute('aria-pressed', 'true');
        state.filter = chip.getAttribute('data-hof') || 'all';
        renderBoard();
      });
    });

    var grid = $('#hofGrid');
    if (grid){
      grid.addEventListener('click', function(e){
        var b = e.target.closest('[data-cert-board]');
        if (!b) return;
        var rec = state.byId[b.getAttribute('data-cert-board')];
        if (rec) openCert(rec, false);
      });
    }

    var cta = $('[data-hof-cta]');
    if (cta){
      cta.addEventListener('click', function(){
        if (!sessionNow()){
          document.dispatchEvent(new CustomEvent('kronos:auth', { detail: { view: 'login' } }));
          return;
        }
        var form = $('#hofForm');
        if (form && form.scrollIntoView) form.scrollIntoView({ block: 'center' });
        setTimeout(function(){
          var f = $('#hofCourse');
          if (f){ try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); } }
        }, 340);
      });
    }

    var body = $('#hofRoomBody');
    if (body){
      body.addEventListener('click', function(e){
        if (e.target.closest('#hofSampleBtn')){
          openCert(sampleRecord(), true);
          return;
        }
        var b = e.target.closest('[data-cert-mine]');
        if (b){
          var rec = state.byId[b.getAttribute('data-cert-mine')];
          if (rec) openCert(rec, false);
        }
      });
    }

    var scrim = $('#certScrim'), close = $('#certClose'), close2 = $('#certClose2'), dl = $('#certDownload');
    if (scrim) scrim.addEventListener('click', closeCert);
    if (close) close.addEventListener('click', closeCert);
    if (close2) close2.addEventListener('click', closeCert);
    if (dl) dl.addEventListener('click', downloadCert);
    document.addEventListener('keydown', function(e){
      if (e.key === 'Escape') closeCert();
    });

    document.addEventListener('kronos:session', function(){
      state.local = loadLocal();
      renderBoard();
      renderRoom();
      refreshMode();
    });
    window.addEventListener('storage', function(e){
      if (!e.key || e.key === LS_RECORDS || e.key === SESSION_KEY || e.key === MEMBER_KEY){
        state.local = loadLocal();
        renderBoard();
        renderRoom();
        refreshMode();
      }
    });
  }

  function loadAll(){
    var s = sessionNow();
    var jobs = [];
    jobs.push(rpc('kronos_records_public', { p_limit: 60 }).then(function(r){
      if (r.ok && r.data && r.data.ok && Array.isArray(r.data.records)){
        state.dbReady = true;
        state.dbPublic = r.data.records.map(mapDb).filter(Boolean);
        renderBoard();
        refreshMode();
      }
    }));
    if (s && s.hash && phoneOf(s)){
      jobs.push(rpc('kronos_records_mine', { p_phone: phoneOf(s), p_hash: String(s.hash) }).then(function(r){
        if (r.ok && r.data && r.data.ok && Array.isArray(r.data.records)){
          state.dbReady = true;
          state.dbMine = r.data.records.map(mapDb).filter(Boolean);
          renderMy();
          refreshMode();
        }
      }));
    }
    return Promise.all(jobs);
  }

  function init(){
    if (!$('#hofGrid')) return;
    state.local = loadLocal();
    wire();
    renderBoard();
    renderRoom();
    refreshMode();
    loadAll();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.KronosRecords = {
    state: state,
    seeds: SEED,
    refresh: function(){ state.local = loadLocal(); renderBoard(); renderRoom(); refreshMode(); },
    board: boardItems,
    mine: myRecords,
    openCert: openCert,
    draw: drawCert,
    sample: sampleRecord
  };
})();

/* ---------- block 4 (원본 index.html 24128행) ---------- */
/* ============================ KRONOS × KPPGF · 전국대회 참가 접수 ============================
   - 회원(로그인)만 접수 : 비회원이 [접수하기]를 누르면 로그인·회원가입 안내 후,
                          로그인이 끝나면 같은 대회 접수 모달로 이어집니다.
   - 저장 : Supabase RPC(kronos_entry_submit / kronos_entry_my_list / kronos_entry_cancel)
            함수가 없거나 오프라인이면 localStorage(kronos_entries_v1)로 동작합니다.
   - 마이페이지 : 내 대회 접수 내역 조회 · 취소
   ========================================================================================== */
(function(){
  'use strict';

  var $ = function(s, c){ return (c || document).querySelector(s); };
  var $$ = function(s, c){ return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var SESSION_KEY = 'kronos_session_v1', MEMBER_KEY = 'kronos_member_v1';
  var LS_ENTRIES = 'kronos_entries_v1';
  var CFG = (window.KronosDB && window.KronosDB.config) || {};
  var BASE = String(CFG.url || '').replace(/\/+$/, '');
  var KEY = String(CFG.key || '');
  var TIMEOUT = 9000;

  var pendingTour = null, currentTour = null;
  var state = { mine: [], inquiries: [] };
  /* 참가 일차 · 일차별 정원(선착순 마감) */
  var entryDays = [], dayPick = '', daysSource = 'default';

  function readJSON(store, key){
    try { var v = store.getItem(key); return v ? JSON.parse(v) : null; } catch (e) { return null; }
  }
  function sessionNow(){ return readJSON(localStorage, SESSION_KEY) || readJSON(sessionStorage, SESSION_KEY); }
  function memberNow(){ return readJSON(localStorage, MEMBER_KEY); }
  function digits(v){ return String(v == null ? '' : v).replace(/\D/g, ''); }
  function norm(s){ return String(s == null ? '' : s).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim(); }
  function aesc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
    });
  }
  function fmtTel(v){
    var d = digits(v);
    if (d.length === 11) return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
    if (d.length === 10) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
    return d;
  }
  function fmtDay(v){
    if (!v) return '';
    var d = new Date(v);
    if (isNaN(d.getTime())) return String(v).slice(0, 10);
    var p = function(n){ return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '.' + p(d.getMonth() + 1) + '.' + p(d.getDate());
  }
  var toastT = null;
  function toast(msg, sub){
    var box = $('#toast'), main = $('#toastMsg'), s = $('#toastSub');
    if (!box || !main) return;
    if (main.childNodes[0]) main.childNodes[0].nodeValue = msg; else main.textContent = msg;
    if (s) s.textContent = sub || '';
    box.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(function(){ box.classList.remove('on'); }, 4200);
  }

  function rpc(name, body){
    if (!BASE || !KEY) return Promise.resolve({ ok: false, status: 0, offline: true });
    var headers = { apikey: KEY, 'Content-Type': 'application/json', Accept: 'application/json' };
    var init = { method: 'POST', headers: headers, body: JSON.stringify(body || {}), cache: 'no-store' };
    var ctrl = null, timer = null;
    if (typeof window.AbortController !== 'undefined'){
      ctrl = new window.AbortController();
      init.signal = ctrl.signal;
    }
    var run = fetch(BASE + '/rest/v1/rpc/' + name, init).then(function(res){
      return res.text().then(function(txt){
        var data = null;
        try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = txt; }
        return { ok: res.ok, status: res.status, data: data };
      });
    }).catch(function(err){
      return { ok: false, status: 0, offline: true, error: String((err && err.message) || err) };
    });
    var guard = new Promise(function(resolve){
      timer = setTimeout(function(){
        try { if (ctrl) ctrl.abort(); } catch (e) {}
        resolve({ ok: false, status: 0, offline: true, error: 'timeout' });
      }, TIMEOUT);
    });
    return Promise.race([run, guard]).then(function(r){ clearTimeout(timer); return r; });
  }

  /* ---------------- 로컬 저장 ---------------- */
  function localEntries(){
    var raw = readJSON(localStorage, LS_ENTRIES);
    var items = raw && Array.isArray(raw.items) ? raw.items : (Array.isArray(raw) ? raw : []);
    return items.filter(function(x){ return x && x.tournament_name; });
  }
  function saveLocalEntries(items){
    try { localStorage.setItem(LS_ENTRIES, JSON.stringify({ v: 1, items: items })); } catch (e) {}
  }
  function saveLocalEntry(o){
    var items = localEntries();
    items.unshift(o);
    saveLocalEntries(items);
    return o;
  }

  /* ---------------- 대회 카드 읽기 ---------------- */
  function tourOf(card){
    var nameEl = card.querySelector('h3');
    var meta = [];
    $$('.trn-meta > div', card).forEach(function(d){
      var dt = d.querySelector('dt'), dd = d.querySelector('dd');
      if (dt && dd) meta.push({ label: norm(dt.textContent), value: norm(dd.textContent) });
    });
    var pick = function(lbl){
      for (var i = 0; i < meta.length; i++){ if (meta[i].label === lbl) return meta[i].value; }
      return '';
    };
    return {
      key: card.getAttribute('data-tour-card') || '',
      name: nameEl ? norm(nameEl.textContent) : '전국대회',
      date: pick('일시'),
      place: pick('장소'),
      due: pick('접수 마감'),
      fee: pick('참가비')
    };
  }
  function cardByName(name){
    var found = null;
    $$('[data-tour-card]').forEach(function(card){
      if (!found && tourOf(card).name === name) found = card;
    });
    return found;
  }

  /* ---------------- 참가 부문 · 종목 · 만 나이 자격 검증 ---------------- */
  /* 회원정보 생년월일(YYYY-MM-DD)로 만 나이를 계산해 부문 자격을 판정합니다.
     지금은 일반부만 노출하지만, 시니어부·프로부를 다시 열 때 DIVISION_DEFS의 active만
     true로 바꾸면 만 65세 자격 검증이 그대로 동작합니다 (시니어 전용 대회 포함). */
  var SENIOR_AGE = 65;
  var AGE_RULE_MSG = '만 65세 이상 회원만 신청 가능합니다 (회원 생년월일 기준)';
  var DIVISION_DEFS = [
    { value: '일반부', label: '일반부', minAge: 0, active: true },
    { value: '시니어부', label: '시니어부 (65세 이상)', minAge: SENIOR_AGE, active: false },
    { value: '프로부', label: '프로부', minAge: 0, active: false }
  ];
  var CATEGORY_DEFS = [
    { value: '개인전', label: '개인전', active: true },
    { value: '혼성전', label: '혼성전', active: true }
  ];
  function memberBirth(){
    var s = sessionNow() || {}, m = memberNow() || {};
    return String(s.birth || m.birth || '').trim();
  }
  function parseYmd(v){
    var t = String(v || '').replace(/[^0-9]/g, '');
    if (t.length !== 8) return null;
    var y = Number(t.slice(0, 4)), mo = Number(t.slice(4, 6)), d = Number(t.slice(6, 8));
    var dt = new Date(y, mo - 1, d);
    if (!y || dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
    return dt;
  }
  function fullAgeOn(birth, ref){
    var b = parseYmd(birth);
    if (!b || !ref) return null;
    var a = ref.getFullYear() - b.getFullYear();
    var passed = (ref.getMonth() > b.getMonth()) || (ref.getMonth() === b.getMonth() && ref.getDate() >= b.getDate());
    return passed ? a : a - 1;
  }
  function tourStart(tour){
    var m = /(\d{4})\s*[.\-\/]\s*(\d{1,2})\s*[.\-\/]\s*(\d{1,2})/.exec(String((tour && tour.date) || ''));
    if (!m) return null;
    var dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return isNaN(dt.getTime()) ? null : dt;
  }
  function isSeniorTour(tour){ return /시니어/.test(String((tour && tour.name) || '')); }
  function entryEligibility(tour){
    var birth = memberBirth();
    var ref = tourStart(tour) || new Date();
    var age = fullAgeOn(birth, ref);
    var senior = isSeniorTour(tour);
    return {
      birth: birth, age: age, ref: ref, seniorTour: senior,
      minAge: senior ? SENIOR_AGE : 0,
      blocked: senior && (age === null || age < SENIOR_AGE)
    };
  }
  function paintEntryChoices(tour){
    var dv = $('#entryDivision'), ct = $('#entryCategory'), note = $('#entryDivisionNote');
    var el = entryEligibility(tour);
    if (dv){
      var keep = dv.value || '일반부', opts = [], i, def, need, ok;
      for (i = 0; i < DIVISION_DEFS.length; i++){
        def = DIVISION_DEFS[i];
        if (!def.active) continue;
        need = Math.max(def.minAge || 0, el.minAge || 0);
        ok = !need || (el.age !== null && el.age >= need);
        opts.push({ value: def.value, label: ok ? def.label : def.label + ' · 신청 불가', disabled: !ok });
      }
      if (!opts.length) opts.push({ value: '일반부', label: '일반부', disabled: false });
      dv.innerHTML = opts.map(function(o){
        return '<option value="' + aesc(o.value) + '"' + (o.disabled ? ' disabled' : '') + '>' + aesc(o.label) + '</option>';
      }).join('');
      var usable = opts.filter(function(o){ return !o.disabled; });
      var pick = usable.filter(function(o){ return o.value === keep; })[0] || usable[0];
      if (pick) dv.value = pick.value; else dv.selectedIndex = 0;
    }
    if (ct){
      ct.innerHTML = CATEGORY_DEFS.filter(function(d){ return d.active; }).map(function(d){
        return '<option value="' + aesc(d.value) + '">' + aesc(d.label) + '</option>';
      }).join('');
      ct.value = '개인전';
    }
    if (note){
      var msg = '';
      if (el.blocked) msg = AGE_RULE_MSG + (el.age !== null ? ' · 회원 만 ' + el.age + '세' : ' · 회원 생년월일 미등록');
      note.textContent = msg;
      note.classList.toggle('on', !!msg);
    }
    syncEntrySubmit();
    return el;
  }

  /* ---------------- 참가 일차 · 일차별 정원 (선착순 마감) --------------
     · 서버(kronos_entry_day_counts)에 등록된 일차가 있으면 그 목록을 쓰고,
       아직 미등록이거나 SQL 설치 전이면 기본 7일차 틀(1일차~7일차 · 각 750명)을 보여 줍니다.
     · 잔여가 0명이거나 접수가 닫힌 일차는 [마감] 배지와 함께 고를 수 없습니다.
     · 접수할 때 고른 일차 값을 p_play_date 로 보내고, DB가 그 일차 정원을 검사합니다. */
  var DAY_DEFAULT_COUNT = 7, DAY_DEFAULT_CAP = 750;
  function defaultEntryDays(){
    var out = [], i;
    for (i = 1; i <= DAY_DEFAULT_COUNT; i++){
      out.push({
        day_label: i + '일차', play_date: i + '일차', capacity: DAY_DEFAULT_CAP,
        is_open: true, sort_order: i, current_count: 0, remaining: DAY_DEFAULT_CAP
      });
    }
    return out;
  }
  function normEntryDays(list){
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function(d, i){
      if (!d || typeof d !== 'object') return;
      var cap = Math.floor(Number(d.capacity));
      if (!isFinite(cap) || cap <= 0) cap = DAY_DEFAULT_CAP;
      cap = Math.max(1, Math.min(100000, cap));
      var used = Math.floor(Number(d.current_count));
      if (!isFinite(used) || used < 0) used = 0;
      var left = Math.floor(Number(d.remaining));
      if (!isFinite(left)) left = Math.max(0, cap - used);
      var label = norm(d.day_label) || ((i + 1) + '일차');
      out.push({
        day_label: label,
        play_date: norm(d.play_date) || label,
        capacity: cap,
        is_open: d.is_open !== false,
        sort_order: Number(d.sort_order) || (i + 1),
        current_count: used,
        remaining: Math.max(0, left)
      });
    });
    out.sort(function(a, b){ return (a.sort_order - b.sort_order) || String(a.day_label).localeCompare(String(b.day_label)); });
    return out;
  }
  function dayUsable(d){ return !!d && d.is_open !== false && d.remaining > 0; }
  function pickedDay(){
    var found = null, first = null;
    entryDays.forEach(function(d){
      if (!found && d.play_date === dayPick) found = d;
      if (!first && dayUsable(d)) first = d;
    });
    if (found && dayUsable(found)) return found;
    return first;
  }
  function dayStatText(d){
    if (d.is_open === false) return '정원 ' + d.capacity + '명 · 접수 마감';
    if (d.remaining <= 0) return '잔여 0 / ' + d.capacity + '명';
    return '잔여 ' + d.remaining + ' / ' + d.capacity + '명';
  }
  function syncEntrySubmit(){
    var btn = $('#entrySubmit');
    if (!btn) return;
    var el = entryEligibility(currentTour || {});
    if (el.blocked){
      btn.disabled = true;
      btn.textContent = '만 65세 이상만 신청 가능';
      return;
    }
    if (!entryDays.some(dayUsable)){
      btn.disabled = true;
      btn.textContent = '정원 마감';
      return;
    }
    btn.disabled = false;
    btn.textContent = '접수 완료하기';
  }
  function paintEntryDays(){
    var box = $('#entryDayList'), note = $('#entryDaysNote');
    if (!box) return;
    var pick = pickedDay();
    if (pick) dayPick = pick.play_date;
    box.innerHTML = entryDays.map(function(d, i){
      var full = !dayUsable(d);
      var on = !full && pick && pick.play_date === d.play_date;
      var closed = d.is_open === false;
      return '<button type="button" class="day-chip' + (on ? ' is-on' : '') + (full ? ' is-full' : '') + '"' +
        ' role="radio" aria-checked="' + (on ? 'true' : 'false') + '"' +
        ' data-day="' + i + '" data-day-state="' + (closed ? 'closed' : (full ? 'full' : 'open')) + '"' +
        (full ? ' disabled aria-disabled="true"' : '') +
        ' title="' + aesc(d.day_label + ' · ' + dayStatText(d) + ' (' + d.current_count + '/' + d.capacity + '명)') + '">' +
        (full ? '<i class="day-chip__badge">마감</i>' : '') +
        '<b>' + aesc(d.day_label) + '</b>' +
        '<span>' + aesc(d.play_date === d.day_label ? '일정 추후 공지' : d.play_date) + '</span>' +
        '<em>' + aesc(dayStatText(d)) + '</em>' +
      '</button>';
    }).join('');
    box.setAttribute('data-days-source', daysSource);
    box.setAttribute('data-days-count', String(entryDays.length));
    if (note){
      var msg = daysSource === 'default'
        ? '아직 일차별 일정이 등록되지 않아 기본 7일 틀(1일차~7일차 · 각 ' + DAY_DEFAULT_CAP + '명)로 안내합니다. 확정된 일정은 대회 본부 안내를 따릅니다.'
        : '';
      note.textContent = msg;
      note.classList.toggle('on', !!msg);
    }
    syncEntrySubmit();
  }
  function pickDayIndex(i){
    var d = entryDays[i];
    if (!dayUsable(d)) return;
    dayPick = d.play_date;
    paintEntryDays();
  }
  function loadEntryDays(tour){
    entryDays = defaultEntryDays();
    daysSource = 'default';
    dayPick = '';
    paintEntryDays();
    if (!tour || !tour.name) return Promise.resolve();
    var tourName = tour.name;
    return rpc('kronos_entry_day_counts', { p_tournament_name: tourName }).then(function(r){
      if (!currentTour || currentTour.name !== tourName) return;
      var list = (r && r.ok && Array.isArray(r.data)) ? normEntryDays(r.data) : [];
      if (list.length){
        entryDays = list;
        daysSource = 'server';
      } else {
        entryDays = defaultEntryDays();
        daysSource = 'default';
      }
      dayPick = '';
      paintEntryDays();
    }).catch(function(){ paintEntryDays(); });
  }

  /* ---------------- 입금자명 · 참가비 · 환불 규정 ---------------- */
  function wonText(n){
    if (n === null || n === undefined || n === '' || isNaN(Number(n))) return '—';
    var s = String(Math.round(Number(n))), out = '';
    for (var i = 0; i < s.length; i++){
      if (i && (s.length - i) % 3 === 0) out += ',';
      out += s[i];
    }
    return out + '원';
  }
  /* 대회 카드의 '개인전 50,000원 · 혼성전 50,000원' 문구에서 종목별 참가비를 찾습니다. */
  function entryFeeOf(tour, category){
    var txt = String((tour && tour.fee) || '');
    var m = new RegExp(String(category || '') + '\\s*:?\\s*([0-9][0-9,]*)\\s*원').exec(txt);
    if (!m) m = /([0-9][0-9,]{2,})\s*원/.exec(txt);
    if (!m) return null;
    var n = Number(String(m[1]).replace(/[^0-9]/g, ''));
    return n > 0 ? n : null;
  }
  function depositorDefault(){
    var s = sessionNow() || {}, m = memberNow() || {};
    var nm = norm(s.name || m.name || '');
    var ph = digits(s.phone || m.phone || '');
    if (!nm) return '';
    return (nm + (ph ? ph.slice(-4) : '')).slice(0, 40);
  }
  function entryDepositorOf(e){
    var dep = norm((e && e.depositor_name) || '');
    if (dep) return dep;
    var nm = norm((e && e.member_name) || '');
    var ph = digits((e && e.member_phone) || '');
    return nm ? (nm + (ph ? ph.slice(-4) : '')).slice(0, 40) : '';
  }
  function updateEntryFee(){
    var feeEl = $('#entryFeeAmt');
    if (!feeEl || !currentTour) return;
    var cat = $('#entryCategory') ? $('#entryCategory').value : '개인전';
    var fee = entryFeeOf(currentTour, cat);
    feeEl.textContent = fee ? wonText(fee) : (norm(currentTour.fee) || '—');
  }
  /* 대회 카드의 일시에서 대회일을 YYYY-MM-DD 로 추출 (취소·환불 기한 계산용) */
  function dateIso(d){
    if (!d) return null;
    var p = function(n){ return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function tourDateIso(tour){ return dateIso(tourStart(tour)); }

  /* ---------------- 접수 모달 ---------------- */
  function entryErr(msg){
    var e = $('#entryErr');
    if (!e) return;
    if (!msg){ e.textContent = ''; e.classList.remove('on'); return; }
    e.textContent = msg; e.classList.add('on');
  }
  function openEntry(tour){
    var s = sessionNow();
    if (!s){ openGate(tour); return; }
    currentTour = tour;
    var m = memberNow() || {};
    var nm = s.name || m.name || '회원';
    var phone = digits(s.phone || m.phone || '');
    var sets = function(sel, txt){ var el = $(sel); if (el) el.textContent = txt; };
    sets('#entryTourName', tour.name);
    sets('#entryTourMeta', [tour.date, tour.place, tour.due ? '접수 마감 ' + tour.due : ''].filter(Boolean).join(' · '));
    sets('#entryAv', nm.slice(0, 1));
    sets('#entryName', nm + ' 님');
    /* 거주 지역 — 회원정보 값을 그대로 채우고, 없으면(간편 인증 등) 빈 칸으로 열어 반드시 고르게 합니다. */
    var rgSel = $('#entryRegion');
    if (rgSel && window.KXRegion){
      KXRegion.fill(rgSel);
      KXRegion.set(rgSel, m.region || s.region || '');
    }
    paintEntryRegion();
    sets('#entryClub', [(rgSel && rgSel.value) || '거주 지역 미등록', phone ? fmtTel(phone) : ''].filter(Boolean).join(' · '));
    var dv = $('#entryDivision'), memo = $('#entryMemo');
    loadEntryDays(tour);
    paintEntryChoices(tour);
    if (memo) memo.value = '';
    var depEl = $('#entryDepositor');
    if (depEl) depEl.value = depositorDefault();
    var agEl = $('#entryRefundAgree'), agWrap = $('#entryAgreeWrap');
    if (agEl) agEl.checked = false;
    if (agWrap) agWrap.classList.remove('is-miss');
    updateEntryFee();
    entryErr('');

    var em = $('#entryModal'), sc = $('#entryScrim');
    if (!em) return;
    em.classList.add('on');
    em.setAttribute('aria-hidden', 'false');
    if (sc) sc.classList.add('on');
    document.body.style.overflow = 'hidden';
    setTimeout(function(){ if (dv) dv.focus(); }, 200);
  }
  /* 접수 모달의 거주 지역 표시(자동 채움 / 직접 선택 필요) */
  function paintEntryRegion(){
    var sel = $('#entryRegion'), note = $('#entryRegionNote'), box = $('#entryRegionBox'), err = $('#entryRegionErr');
    if (!sel) return '';
    var v = sel.value || '';
    var m = memberNow() || {}, s = sessionNow() || {};
    var saved = (m.region || s.region || '');
    if (box) box.classList.toggle('is-miss', !v);
    if (err) err.classList.remove('on');
    if (note){
      if (v && saved && KXRegion.norm(v) === KXRegion.norm(saved)){
        note.textContent = '회원정보의 거주 지역을 불러왔습니다';
        note.classList.remove('is-miss');
      } else if (v){
        note.textContent = '선택한 지역으로 접수합니다';
        note.classList.remove('is-miss');
      } else {
        note.textContent = '거주 지역을 꼭 선택해 주세요';
        note.classList.add('is-miss');
      }
    }
    var small = $('#entryClub');
    if (small){
      var phone = digits(s.phone || m.phone || '');
      small.textContent = [v || '거주 지역 미등록', phone ? fmtTel(phone) : ''].filter(Boolean).join(' · ');
    }
    return v;
  }
  /* 접수 모달에서 거주 지역을 바꾸면 안내·회원 배지를 바로 갱신 */
  document.addEventListener('change', function(e){
    if (e.target && e.target.id === 'entryRegion'){
      var box = $('#entryRegionBox'), err = $('#entryRegionErr');
      if (box) box.classList.toggle('is-miss', !e.target.value);
      if (err) err.classList.remove('on');
      paintEntryRegion();
    }
  });
  function closeEntry(){
    var em = $('#entryModal'), sc = $('#entryScrim');
    if (em){ em.classList.remove('on'); em.setAttribute('aria-hidden', 'true'); }
    if (sc) sc.classList.remove('on');
    if (!$('#authModal') || !$('#authModal').classList.contains('on')) document.body.style.overflow = '';
    currentTour = null;
  }
  function submitEntry(){
    var s = sessionNow();
    if (!s || !currentTour){ entryErr('로그인이 필요합니다. 다시 로그인해 주세요.'); return; }
    var phone = digits(s.phone || (memberNow() || {}).phone || '');
    var hash = String(s.hash || '');
    var dvSel = $('#entryDivision');
    if (dvSel && dvSel.options[dvSel.selectedIndex] && dvSel.options[dvSel.selectedIndex].disabled){
      entryErr(AGE_RULE_MSG); return;
    }
    var el = entryEligibility(currentTour);
    if (el.blocked){
      entryErr(AGE_RULE_MSG + (el.age !== null ? ' · 회원 만 ' + el.age + '세' : ' · 회원 생년월일 미등록'));
      return;
    }
    var division = $('#entryDivision') ? $('#entryDivision').value : '일반부';
    var category = $('#entryCategory') ? $('#entryCategory').value : '개인전';
    var memo = $('#entryMemo') ? $('#entryMemo').value.trim() : '';
    if (!phone || !hash){ entryErr('로그인 정보를 확인할 수 없습니다. 로그아웃 후 다시 로그인해 주세요.'); return; }

    /* 참가 일차 — 잔여석이 없거나 닫힌 일차는 보낼 수 없습니다. */
    var day = pickedDay();
    if (!day){
      entryErr('모든 일차의 정원이 마감되었습니다. 빈자리가 생기면 다시 신청해 주세요.');
      loadEntryDays(currentTour);
      return;
    }
    if (!dayUsable(day)){
      entryErr('선택하신 일차의 정원이 마감되었습니다. 다른 일차를 선택해 주세요.');
      loadEntryDays(currentTour);
      return;
    }
    dayPick = day.play_date;

    /* 환불 규정 필수 동의 — 체크하지 않으면 접수 진행 안 됨 */
    var agEl = $('#entryRefundAgree'), agWrap = $('#entryAgreeWrap');
    if (!agEl || !agEl.checked){
      if (agWrap) agWrap.classList.add('is-miss');
      entryErr('[필수] 참가비 환불 규정을 확인하고 동의에 체크해야 접수할 수 있습니다. 안내문 아래 체크박스를 눌러 주세요.');
      if (agEl){ try { agEl.focus(); } catch (e) {} }
      return;
    }
    if (agWrap) agWrap.classList.remove('is-miss');

    /* 개인정보 수집·이용 + 이름·소속 공개 동의 (필수) */
    var pvEl = $('#entryPrivacyAgree'), rsEl = $('#entryRosterAgree');
    if (!pvEl || !pvEl.checked || !rsEl || !rsEl.checked){
      entryErr('[필수] 개인정보 수집·이용 동의와 조편성표·순위표 이름·소속·거주 지역 공개 동의에 모두 체크해 주세요.');
      try { ((pvEl && !pvEl.checked) ? pvEl : rsEl).focus(); } catch (e) {}
      return;
    }

    /* 거주 지역 필수 — 간편 인증 회원처럼 비어 있으면 접수를 막습니다 */
    var regionEl = $('#entryRegion');
    var regionVal = regionEl ? KXRegion.norm(regionEl.value) : '';
    if (!regionVal){
      var rbox = $('#entryRegionBox'), rerr = $('#entryRegionErr');
      if (rbox) rbox.classList.add('is-miss');
      if (rerr){ rerr.textContent = '거주 지역을 선택해야 접수할 수 있습니다. 시·도와 시·군·구를 골라 주세요.'; rerr.classList.add('on'); }
      entryErr('거주 지역을 선택해 주세요.');
      try { regionEl.focus({preventScroll:true}); regionEl.scrollIntoView({block:'center'}); } catch (e) {}
      return;
    }

    var depositor = $('#entryDepositor') ? norm($('#entryDepositor').value) : '';
    if (!depositor) depositor = depositorDefault();
    var fee = entryFeeOf(currentTour, category);

    var btn = $('#entrySubmit');
    if (btn){ btn.disabled = true; btn.textContent = '접수 중…'; }
    var done = function(){ if (btn){ btn.disabled = false; btn.textContent = '접수 완료하기'; } };
    var tour = currentTour;

    var body = {
      p_phone: phone, p_pw_hash: hash, p_tournament: tour.name,
      p_division: division, p_category: category, p_memo: memo,
      p_depositor_name: depositor, p_entry_fee: fee,
      p_tournament_date: tourDateIso(tour), p_refund_agreed: true,
      p_play_date: day.play_date, p_region: regionVal,
      p_privacy_agreed: !!(pvEl && pvEl.checked), p_roster_agreed: !!(rsEl && rsEl.checked)
    };
    /* 일차 SQL(add_tournament_capacity.sql) 설치 전 DB — 참가 일차만 빼고 한 번 더 */
    var bodyNoDay = {
      p_phone: phone, p_pw_hash: hash, p_tournament: tour.name,
      p_division: division, p_category: category, p_memo: memo,
      p_depositor_name: depositor, p_entry_fee: fee,
      p_tournament_date: tourDateIso(tour), p_refund_agreed: true, p_region: regionVal,
      p_privacy_agreed: !!(pvEl && pvEl.checked), p_roster_agreed: !!(rsEl && rsEl.checked)
    };
    /* 입금 SQL(add_tournament_payment.sql) 설치 전 DB — 입금 정보 없이 한 번 더 */
    var bodyLegacy = {
      p_phone: phone, p_pw_hash: hash, p_tournament: tour.name,
      p_division: division, p_category: category, p_memo: memo
    };
    var missingFn = function(r){
      var d = r.data || {};
      return !r.offline && (r.status === 404 || d.code === 'PGRST202' || d.code === '42883' || d.code === '22023');
    };
    rpc('kronos_entry_submit', body).then(function(r){
      if (missingFn(r)) return rpc('kronos_entry_submit', bodyNoDay).then(function(r2){ r2.noDay = true; return r2; });
      return r;
    }).then(function(r){
      if (missingFn(r)) return rpc('kronos_entry_submit', bodyLegacy).then(function(r2){ r2.legacy = true; return r2; });
      return r;
    }).then(function(r){
      var d = r.data || {};
      if (r.ok && d.ok){
        done();
        var dayTag = (r.legacy || r.noDay) ? '' : day.play_date;
        if (r.legacy){
          toast('전국대회 참가 접수가 완료되었습니다', '입금자명은 관리자 명단 SQL(add_tournament_payment.sql) 설치 후 자동 반영됩니다');
        } else if (fee){
          toast('전국대회 참가 접수가 완료되었습니다', (dayTag ? dayTag + ' · ' : '') + '입금자명 ' + depositor + ' · 참가비 ' + wonText(fee) + ' — 같은 이름으로 입금해 주세요');
        } else {
          toast('전국대회 참가 접수가 완료되었습니다', tour.name + (dayTag ? ' · ' + dayTag : '') + ' · ' + division + ' · ' + category + ' · 입금자명 ' + depositor);
        }
        closeEntry();
        refreshMine();
        return;
      }
      if (d.error === 'CAPACITY_FULL'){
        done();
        entryErr(d.message || '선택하신 일차의 정원이 마감되었습니다. 다른 일차를 선택하거나 빈자리가 생기면 다시 신청해 주세요.');
        loadEntryDays(tour);
        return;
      }
      if (d.error === 'DAY_CLOSED'){
        done();
        entryErr(d.message || '선택하신 일차는 접수가 마감되었습니다. 다른 일차를 선택해 주세요.');
        loadEntryDays(tour);
        return;
      }
      if (d.error === 'DUPLICATE'){ done(); entryErr('이미 같은 대회·부문·종목으로 접수하셨습니다. 마이페이지에서 내역을 확인해 주세요.'); return; }
      if (d.error === 'NOT_FOUND'){ done(); entryErr('회원 정보를 확인하지 못했습니다. 로그아웃 후 다시 로그인해 주세요.'); return; }
      if (d.error === 'INVALID_TOURNAMENT'){ done(); entryErr('대회 정보를 확인할 수 없습니다. 페이지를 새로 고친 뒤 다시 시도해 주세요.'); return; }
      if (r.offline || r.status === 0 || r.status === 404){
        done();
        var m = memberNow() || {};
        saveLocalEntry({
          id: 'local-' + Date.now(),
          tournament_name: tour.name,
          division: division,
          category: category,
          memo: memo,
          play_date: day.play_date,
          status: '접수완료',
          created_at: new Date().toISOString(),
          member_name: s.name || m.name || '회원',
          member_phone: phone,
          member_club: m.club || '',
          depositor_name: depositor,
          payment_status: 'pending',
          paid_at: null,
          entry_fee: fee,
          refund_agreed: true,
          tournament_date: tourDateIso(tour),
          local: true
        });
        toast('접수 내역을 이 브라우저에 저장했습니다',
          (r.status === 404 ? 'DB 접수 함수(SQL) 설치 전입니다' : '지금은 회원 서버에 연결할 수 없습니다') + ' · 마이페이지에서 확인할 수 있습니다');
        closeEntry();
        refreshMine();
        return;
      }
      done();
      entryErr('접수하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    }).catch(function(){
      done();
      entryErr('접수 중 문제가 발생했습니다. 잠시 후 다시 시도해 주세요.');
    });
  }

  /* ---------------- 비회원 차단 → 로그인 → 접수 이어가기 ---------------- */
  function openGate(tour){
    pendingTour = tour;
    var gate = $('#authGate');
    if (gate){
      gate.innerHTML = '<b>전국대회 접수는 회원가입 및 로그인 후 신청하실 수 있습니다</b>' +
        aesc(tour.name) + ' — 로그인하시면 바로 접수 창구로 이어집니다.';
      gate.classList.add('on');
    }
    toast('로그인이 필요합니다', '전국대회 접수는 회원가입 및 로그인 후 신청하실 수 있습니다');
    document.dispatchEvent(new CustomEvent('kronos:auth', { detail: { view: 'login' } }));
  }

  /* ---------------- 내 접수 내역 ---------------- */
  function renderMyEntries(list){
    var box = $('#mpEntryList'), cnt = $('#mpEntryCount');
    if (!box) return;
    var s = sessionNow();
    if (!s){
      if (cnt) cnt.textContent = '0 건';
      box.innerHTML = '<div class="mp-empty">로그인하면 내 대회 접수 내역을 확인할 수 있습니다.</div>';
      return;
    }
    var items = list || state.mine || [];
    if (cnt) cnt.textContent = items.length + ' 건';
    if (!items.length){
      box.innerHTML = '<div class="mp-empty">아직 접수한 대회가 없습니다. <b>전국대회 접수</b> 창구에서 참가 신청을 해보세요.</div>';
      return;
    }
    box.innerHTML = items.map(function(e){
      var off = String(e.id).indexOf('local-') === 0;
      var canceled = e.status === '취소';
      var pay = e.payment_status || 'pending';
      var bits = [e.division, e.category].filter(Boolean).join(' · ');
      var dep = entryDepositorOf(e);
      var payMap = {
        pending:  { cls: 'pay-badge--pending',  label: '입금대기' },
        paid:     { cls: 'pay-badge--paid',     label: '입금완료' },
        refund_pending: { cls: 'pay-badge--refund',   label: '환불대기' },
        refunded: { cls: 'pay-badge--refunded', label: '환불완료' },
        auto_cancelled: { cls: 'pay-badge--auto', label: '미입금 자동취소' }
      };
      var pm = payMap[pay] || payMap.pending;
      var payBadge = '<span class="pay-badge mp-entry__pay ' + pm.cls + '">' + pm.label + '</span>';
      var depTail = '';
      if (pay === 'paid') depTail = e.paid_at ? ' · ' + aesc(fmtDay(e.paid_at)) + ' 확인' : ' · 확인됨';
      else if (pay === 'refund_pending') depTail = ' · 100% 환불 대기중';
      else if (pay === 'refunded') depTail = e.refunded_at ? ' · ' + aesc(fmtDay(e.refunded_at)) + ' 환불완료' : ' · 환불완료';
      else if (pay === 'auto_cancelled') depTail = ' · 48시간 미입금으로 자동취소 — 다시 접수할 수 있습니다';
      else if (!canceled) depTail = ' · 같은 이름으로 입금해 주세요';
      var depLine = dep ? '<div class="mp-entry__dep">입금자명 <b>' + aesc(dep) + '</b>' + depTail + '</div>' : '';
      return '<div class="mp-entry">' +
        '<div>' +
          '<div class="mp-entry__t">' + aesc(e.tournament_name || '전국대회') + '</div>' +
          '<div class="mp-entry__m">' + aesc(bits) + (bits ? ' · ' : '') + aesc(fmtDay(e.created_at)) + (off ? ' · 이 브라우저 저장' : '') + '</div>' +
          (e.play_date ? '<div class="mp-entry__m">참가 일차 <b>' + aesc(e.play_date) + '</b></div>' : '') +
          (e.memo ? '<div class="mp-entry__m">메모: ' + aesc(e.memo) + '</div>' : '') +
          depLine +
        '</div>' +
        '<div class="mp-entry__r">' +
          '<span class="mp-entry__st' + (canceled ? ' mp-entry__st--cancel' : '') + '">' + aesc(e.status || '접수완료') + '</span>' + payBadge +
          (canceled ? '' : '<button type="button" class="mp-entry__cancel" data-entry-cancel="' + aesc(e.id) + '">접수 취소</button>') +
        '</div>' +
      '</div>';
    }).join('');
  }
  function markAppliedCards(){
    var active = {};
    (state.mine || []).forEach(function(e){ if (e.status !== '취소') active[e.tournament_name] = e; });
    $$('[data-tour-card]').forEach(function(card){
      var t = tourOf(card);
      var btn = card.querySelector('.trn-apply');
      if (!btn) return;
      var entry = active[t.name] || null;
      var on = !!entry;
      btn.classList.toggle('is-done', on);
      btn.innerHTML = on ? '접수 완료 · 내역 보기 <span aria-hidden="true">✓</span>' : '접수하기 <span aria-hidden="true">→</span>';

      /* 접수한 대회 카드에는 바로 취소할 수 있는 버튼을 붙입니다. */
      var cbtn = card.querySelector('.trn-cancel');
      if (on && entry){
        if (!cbtn){
          cbtn = document.createElement('button');
          cbtn.type = 'button';
          cbtn.className = 'trn-cancel';
          if (btn.parentNode) btn.parentNode.insertBefore(cbtn, btn.nextSibling);
        }
        cbtn.setAttribute('data-trn-cancel', String(entry.id));
        cbtn.setAttribute('data-tour-name', t.name);
        var paid = (entry.payment_status === 'paid');
        cbtn.textContent = paid ? '접수 취소 (7일 전까지 100% 환불)' : '접수 취소';
        cbtn.setAttribute('data-confirm', '0');
      } else if (cbtn && cbtn.parentNode){
        cbtn.parentNode.removeChild(cbtn);
      }
    });
  }
  function refreshMine(){
    var s = sessionNow();
    if (!s){
      state.mine = [];
      renderMyEntries([]);
      markAppliedCards();
      return Promise.resolve();
    }
    var phone = digits(s.phone || s.id || '');
    var hash = String(s.hash || '');
    if (!phone || !hash){
      state.mine = localEntries();
      renderMyEntries();
      markAppliedCards();
      return Promise.resolve();
    }
    return rpc('kronos_entry_my_list', { p_phone: phone, p_pw_hash: hash }).then(function(r){
      var d = r.data || {};
      state.mine = (r.ok && d.ok && Array.isArray(d.entries) ? d.entries : []).concat(localEntries());
      renderMyEntries();
      markAppliedCards();
    }).catch(function(){
      state.mine = localEntries();
      renderMyEntries();
      markAppliedCards();
    });
  }
  /* ---------------- 내 문의 내역 (고객 문의 ↔ 관리자 답변) ---------------- */
  var LS_INQ = 'kronos_inquiries_v1';
  function localInquiries(){
    try {
      var raw = readJSON(localStorage, LS_INQ);
      var items = raw && Array.isArray(raw.items) ? raw.items : (Array.isArray(raw) ? raw : []);
      return items.filter(function(x){ return x && x.content; });
    } catch (e) { return []; }
  }
  function renderMyInquiries(list){
    var box = $('#mpInqList'), cnt = $('#mpInqCount');
    if (!box) return;
    var s = sessionNow();
    if (!s){
      if (cnt) cnt.textContent = '—';
      box.innerHTML = '<div class="mp-empty">로그인하면 내가 남긴 문의와 관리자 답변을 여기에서 확인할 수 있습니다.</div>';
      return;
    }
    var items = list || state.inquiries || [];
    if (cnt) cnt.textContent = items.length + ' 건';
    if (!items.length){
      box.innerHTML = '<div class="mp-empty">아직 문의한 내용이 없습니다. <b>고객지원 · 문의</b>에서 궁금한 점을 남겨 보세요.</div>';
      return;
    }
    box.innerHTML = items.map(function(x){
      var answered = x.status === 'answered';
      var off = String(x.id).indexOf('local-') === 0 || !!x.local;
      return '<div class="mp-entry">' +
        '<div>' +
          '<div class="mp-entry__t">' + aesc(x.title || x.category || '문의') + '</div>' +
          '<div class="mp-entry__m">' + aesc(x.category || '문의') + ' · ' + aesc(fmtDay(x.created_at)) + (off ? ' · 이 브라우저 저장' : '') + '</div>' +
          '<div class="mp-entry__m mp-inq__body">' + aesc(x.content || '') + '</div>' +
          (answered && x.answer
            ? '<div class="mp-inq__ans"><b>관리자 답변' + (x.answered_at ? ' · ' + aesc(fmtDay(x.answered_at)) : '') + '</b>' + aesc(x.answer) + '</div>'
            : '') +
        '</div>' +
        '<div class="mp-entry__r"><span class="mp-entry__st' + (answered ? '' : ' mp-inq__st--wait') + '">' +
          (answered ? '답변 완료' : '답변 대기') + '</span></div>' +
      '</div>';
    }).join('');
  }
  var inqOff = false;   /* 문의 함수(SQL) 미설치·연결 실패 시 반복 요청 방지 */
  function refreshInquiries(){
    var box = $('#mpInqList');
    if (!box) return Promise.resolve();
    var s = sessionNow();
    if (!s){ state.inquiries = []; renderMyInquiries([]); return Promise.resolve(); }
    var phone = digits(s.phone || s.id || ''), hash = String(s.hash || '');
    var merge = function(db){
      state.inquiries = (db || []).concat(localInquiries());
      renderMyInquiries();
    };
    if (!phone || !hash || inqOff){ merge([]); return Promise.resolve(); }
    return rpc('kronos_my_inquiries', { p_phone: phone, p_hash: hash }).then(function(r){
      var d = r.data || {};
      if (r.ok && d.ok){ merge(Array.isArray(d.inquiries) ? d.inquiries : []); return; }
      if (r.status === 404 || r.status === 400) inqOff = true;
      merge([]);
    }).catch(function(){ merge([]); });
  }
  /* ---------------- 접수 취소 · 환불 규정 연동 ---------------- */
  function entryById(id){
    var found = null;
    (state.mine || []).forEach(function(x){ if (!found && String(x.id) === String(id)) found = x; });
    return found;
  }
  function ymdObj(v){
    var m = /^(\d{4})[.\-\/](\d{1,2})[.\-\/](\d{1,2})/.exec(String(v || ''));
    if (!m) return null;
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return isNaN(d.getTime()) ? null : d;
  }
  /* 대회일까지 남은 날 (오늘 = 0, D-6 = 6). 모르면 null */
  function entryDaysBefore(e){
    var d = ymdObj(e && e.tournament_date);
    if (!d && e){
      var card = cardByName(e.tournament_name || '');
      if (card) d = tourStart(tourOf(card));
    }
    if (!d) return null;
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((d.getTime() - today.getTime()) / 86400000);
  }
  /* 취소 가능 여부 판정 — 입금·환불 규정과 같은 기준 */
  function cancelVerdict(e){
    var pay = (e && e.payment_status) || 'pending';
    if (pay === 'refunded') return { mode: 'blocked', msg: '이미 환불까지 완료된 접수입니다.' };
    if (pay === 'refund_pending') return { mode: 'blocked', msg: '이미 취소되어 환불 대기중인 접수입니다.' };
    if (pay !== 'paid') return { mode: 'cancel', msg: '' };
    var d = entryDaysBefore(e);
    if (d === null) return {
      mode: 'refund',
      msg: '대회일 정보를 확인하지 못해, 접수 취소 후 운영팀이 환불 여부를 확인합니다.'
    };
    if (d < 7) return {
      mode: 'blocked',
      msg: '대회일 6일 전~당일은 환불 불가 기간으로 온라인 취소가 제한됩니다. (대회일 ' + d + '일 전)'
    };
    return {
      mode: 'refund',
      msg: '대회일 7일 전 취소로 100% 환불 대상입니다. 운영팀 확인 후 입금 계좌로 환불 처리됩니다.'
    };
  }
  function cancelEntry(id){
    var s = sessionNow();
    if (!s) return;
    var target = entryById(id);
    var v = target ? cancelVerdict(target) : { mode: 'cancel', msg: '' };
    if (v.mode === 'blocked'){ toast('온라인 취소가 제한됩니다', v.msg); refreshMine(); return; }

    if (String(id).indexOf('local-') === 0){
      var items = localEntries();
      items.forEach(function(x){
        if (String(x.id) !== String(id)) return;
        x.status = '취소';
        x.cancelled_at = new Date().toISOString();
        if ((x.payment_status || 'pending') === 'paid' && v.mode === 'refund') x.payment_status = 'refund_pending';
      });
      saveLocalEntries(items);
      if (v.mode === 'refund') toast('접수를 취소했습니다 · 100% 환불 대상', v.msg);
      else toast('접수를 취소했습니다', '입금 전 접수라 환불할 금액이 없습니다');
      refreshMine();
      return;
    }

    var phone = digits(s.phone || s.id || ''), hash = String(s.hash || '');
    rpc('kronos_entry_cancel', { p_phone: phone, p_pw_hash: hash, p_entry_id: Number(id) }).then(function(r){
      var d = r.data || {};
      if (r.ok && d.ok){
        if (d.refund_pending) toast('접수를 취소했습니다 · 100% 환불 대상', d.message || v.msg);
        else toast('접수를 취소했습니다', '입금 전 접수라 환불할 금액이 없습니다');
        refreshMine();
        return;
      }
      if (d.error === 'REFUND_WINDOW'){
        toast('온라인 취소가 제한됩니다', d.message || '대회일 6일 전~당일은 환불 불가 기간입니다');
        refreshMine();
        return;
      }
      if (d.error === 'ALREADY_CANCELED'){ toast('이미 취소된 접수입니다', ''); refreshMine(); return; }
      if (d.error === 'NOT_FOUND'){ toast('찾을 수 없는 접수입니다', '새로 로그인한 뒤 다시 시도해 주세요'); refreshMine(); return; }
      if (r.offline || r.status === 404) toast('지금은 취소할 수 없습니다', '네트워크 연결과 DB 접수 함수(SQL) 설치를 확인해 주세요');
      else toast('접수를 취소하지 못했습니다', '잠시 후 다시 시도해 주세요');
      refreshMine();
    }).catch(function(){ toast('접수를 취소하지 못했습니다', '잠시 후 다시 시도해 주세요'); });
  }

  /* ---------------- 이벤트 ---------------- */
  function wire(){
    $$('[data-tour-card]').forEach(function(card){
      var btn = card.querySelector('.trn-apply');
      if (!btn) return;
      btn.addEventListener('click', function(){
        var t = tourOf(card);
        if (!sessionNow()){ openGate(t); return; }
        openEntry(t);
      });
    });
    var ec = $('#entryClose'), ecan = $('#entryCancel'), esc2 = $('#entryScrim'), esub = $('#entrySubmit');
    if (ec) ec.addEventListener('click', closeEntry);
    if (ecan) ecan.addEventListener('click', closeEntry);
    if (esc2) esc2.addEventListener('click', closeEntry);
    if (esub) esub.addEventListener('click', submitEntry);
    var dayList = $('#entryDayList');
    if (dayList) dayList.addEventListener('click', function(e){
      var b = e.target.closest ? e.target.closest('[data-day]') : null;
      if (!b || b.disabled) return;
      pickDayIndex(Number(b.getAttribute('data-day')));
      entryErr('');
    });
    var catSel = $('#entryCategory');
    if (catSel) catSel.addEventListener('change', updateEntryFee);
    var agEl = $('#entryRefundAgree'), agWrap = $('#entryAgreeWrap');
    if (agEl) agEl.addEventListener('change', function(){ if (agEl.checked && agWrap) agWrap.classList.remove('is-miss'); });
    document.addEventListener('keydown', function(e){
      if (e.key !== 'Escape') return;
      var em = $('#entryModal');
      if (em && em.classList.contains('on')) closeEntry();
    });

    var myBtn = $('[data-trn-mypage]');
    if (myBtn) myBtn.addEventListener('click', function(){
      document.dispatchEvent(new CustomEvent('kronos:auth', { detail: { view: sessionNow() ? 'mypage' : 'login' } }));
    });

    document.addEventListener('click', function(e){
      var el = e.target.closest ? e.target.closest('[data-entry-cancel],[data-trn-cancel]') : null;
      if (!el) return;
      var onCard = el.hasAttribute('data-trn-cancel');
      var id = onCard ? el.getAttribute('data-trn-cancel') : el.getAttribute('data-entry-cancel');
      if (!id) return;
      var entry = entryById(id);
      var verdict = entry ? cancelVerdict(entry) : { mode: 'cancel', msg: '' };

      if (el.getAttribute('data-confirm') !== '1'){
        if (verdict.mode === 'blocked'){ toast('온라인 취소가 제한됩니다', verdict.msg); return; }
        el.setAttribute('data-confirm', '1');
        el.textContent = '한 번 더 누르면 취소';
        if (verdict.mode === 'refund') toast('입금완료 건 · 100% 환불 대상', verdict.msg + ' 한 번 더 누르면 취소됩니다.');
        setTimeout(function(){
          if (el && el.parentNode){ el.setAttribute('data-confirm', '0'); el.textContent = onCard ? (verdict.mode === 'refund' ? '접수 취소 (7일 전까지 100% 환불)' : '접수 취소') : '접수 취소'; }
        }, 5000);
        return;
      }
      el.setAttribute('data-confirm', '0');
      el.textContent = '취소 처리 중…';
      cancelEntry(id);
    });

    document.addEventListener('kronos:session', function(){ refreshMine(); refreshInquiries(); });
    document.addEventListener('kronos:mypage', function(){ refreshMine(); refreshInquiries(); });
    document.addEventListener('kronos:inquiry', refreshInquiries);
    document.addEventListener('kronos:authclose', function(){
      var gate = $('#authGate');
      if (gate){ gate.classList.remove('on'); gate.innerHTML = ''; }
      var t = pendingTour;
      pendingTour = null;
      if (t && sessionNow()) setTimeout(function(){ openEntry(t); }, 160);
    });
    window.addEventListener('storage', function(e){
      if (!e.key || e.key === SESSION_KEY || e.key === LS_ENTRIES || e.key === LS_INQ){ refreshMine(); refreshInquiries(); }
    });
  }

  function init(){
    if (!$('#tournaments')) return;
    wire();
    refreshMine();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.KronosEntry = {
    state: state,
    open: function(i){ var c = $('[data-tour-card="' + i + '"]'); if (c) openEntry(tourOf(c)); },
    refresh: refreshMine,
    mine: function(){ return state.mine; },
    inquiries: refreshInquiries,
    myInquiries: function(){ return state.inquiries; },
    local: localEntries,
    days: function(){ return entryDays.slice(); },
    day: function(){ return dayPick; },
    daySource: function(){ return daysSource; }
  };
})();

/* ---------- block 5 (원본 index.html 25163행) ---------- */
/* ============================ KRONOS SAGA · BGM PLAYER ============================
   수노(Suno) 작곡 2트랙을 이어서 무한 반복합니다.
     1. KRONOS (1:10) · 2. 크로노스 세계로 (2:06)
   재생 후보를 순서대로 시도합니다.
     1) assets/audio/kronos_saga_N.m4a — 사이트와 함께 배포하는 음원 (실제로 소리가 나는 파일)
     2) assets/audio/kronos_saga_N.mp3 — 나중에 MP3로 교체할 경우
     3) Suno CDN 주소 — 2026-11-27 확인 시 암호화 스트림이라 브라우저에서 재생되지 않음(기록용)
   ============================================================================== */
(function(){
  'use strict';
  var root = document.getElementById('sagaPlayer');
  if (!root) return;

  var CDN = 'https://d2lwuy8qc234o3.cloudfront.net/1/clip/';
  var TRACKS = [
    { title: 'KRONOS',
      files: [
        'assets/audio/kronos_saga_2.m4a',
        'assets/audio/kronos_saga_2.mp3',
        CDN + 'b8487e7a-03e0-4890-b751-0d9eea534120.m4a'
      ] },
    { title: '크로노스 세계로',
      files: [
        'assets/audio/kronos_saga_1.m4a',
        'assets/audio/kronos_saga_1.mp3',
        CDN + '56fcc9d3-fe68-4da1-9b42-07bd91bafec1.m4a'
      ] }
  ];

  var audio = new Audio();
  audio.preload = 'none';
  audio.volume = 0.6;

  var idx = 0, repeatAll = true, playing = false, missing = false, started = false;
  var wantsPlay = false;
  var tryAt = [0, 0];        /* 다음에 시도할 후보 번호 */
  var picked = ['', ''];     /* 실제로 골라진 경로 */
  var fallbackTimer = null;

  var playBtn = document.getElementById('sagaPlay');
  var icon = document.getElementById('sagaIcon');
  var titleEl = document.getElementById('sagaTitle');
  var barEl = document.getElementById('sagaBar');
  var timeEl = document.getElementById('sagaTime');
  var hintEl = document.getElementById('sagaHint');
  var bubble = document.getElementById('sagaBubble');
  var loopBtn = document.getElementById('sagaLoop');
  var minBtn = document.getElementById('sagaMin');
  var miniBtn = document.getElementById('sagaMini');
  var trackBtns = Array.prototype.slice.call(root.querySelectorAll('[data-track]'));

  var ICON_PLAY = '<path d="M8 5.5v13l11-6.5z"/>';
  var ICON_PAUSE = '<path d="M8 5h3v14H8zM14 5h3v14h-3z"/>';
  var HINT_DEFAULT = '수노 작곡 · 2트랙 연속 반복 재생';

  function fmt(sec){
    if (!isFinite(sec) || sec < 0) sec = 0;
    var m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function trackSrc(i){ return picked[i] || TRACKS[i].files[0]; }

  function setTrackButtons(){
    trackBtns.forEach(function(b, i){ b.setAttribute('aria-pressed', i === idx ? 'true' : 'false'); });
    titleEl.textContent = TRACKS[idx].title;
  }

  function setPlayingUI(on){
    playing = on;
    root.classList.toggle('is-playing', on);
    playBtn.setAttribute('aria-label', on ? '일시정지' : '재생');
    icon.innerHTML = on ? ICON_PAUSE : ICON_PLAY;
    if (!on) barEl.style.width = '0%';
  }

  function showMissing(){
    missing = true;
    root.classList.add('is-missing');
    hintEl.innerHTML = '음원을 불러오지 못했습니다 · 잠시 후 <b>재생</b> 버튼을 다시 눌러 주세요';
    setPlayingUI(false);
  }

  function markReady(){
    missing = false;
    root.classList.remove('is-missing');
  }

  function applySrc(){
    var s = trackSrc(idx);
    if (audio.getAttribute('src') !== s) audio.src = s;
  }

  /* 다음 후보로 넘어갑니다. 더 시도할 후보가 없으면 false. */
  function nextCandidate(){
    var list = TRACKS[idx].files || [];
    while (tryAt[idx] < list.length){
      var p = list[tryAt[idx]++];
      try {
        audio.src = p;
        picked[idx] = p;
        return true;
      } catch(e){}
    }
    return false;
  }

  /* 미디어 실패(error 이벤트·재생 거부)는 한 번만 처리하고, 같은 실패로 인한
     중복 호출은 타이머로 묶어 넘깁니다. */
  function queueFallback(){
    if (fallbackTimer) return;
    fallbackTimer = setTimeout(function(){
      fallbackTimer = null;
      var wasMissing = missing;
      if (!nextCandidate()){
        if (!wasMissing) showMissing();
        return;
      }
      markReady();
      try { audio.load(); } catch(e){}
      if (wantsPlay) requestPlay();
    }, 80);
  }

  function requestPlay(){
    applySrc();
    var p = audio.play();
    if (p && p.then){
      p.then(function(){
        started = true;
        setPlayingUI(true);
        hideBubble();
        hintEl.textContent = HINT_DEFAULT;
      }).catch(function(err){
        if (err && err.name === 'NotAllowedError'){
          wantsPlay = false;
          hintEl.textContent = '브라우저 정책상 재생 버튼을 한 번 더 눌러 주세요';
          setPlayingUI(false);
          return;
        }
        queueFallback();
      });
    }
  }

  function play(){
    if (missing){                 /* 다시 시도할 때는 1순위부터 */
      picked[idx] = '';
      tryAt[idx] = 0;
    }
    wantsPlay = true;
    markReady();
    requestPlay();
  }

  function pause(){
    wantsPlay = false;
    audio.pause();
    setPlayingUI(false);
  }

  function toggle(){
    if (playing) { pause(); return; }
    play();
  }

  function next(){
    idx = (idx + 1) % TRACKS.length;
    setTrackButtons();
    applySrc();
    if (playing) play();
  }

  function hideBubble(){
    bubble.classList.remove('on');
    try { localStorage.setItem('kronos_saga_hint', '1'); } catch(e){}
  }

  /* ---- events ---- */
  playBtn.addEventListener('click', toggle);
  miniBtn.addEventListener('click', function(){
    root.classList.remove('is-min');
    hideBubble();
    try { localStorage.setItem('kronos_saga_min', '0'); } catch(e){}
  });
  minBtn.addEventListener('click', function(){
    root.classList.add('is-min');
    try { localStorage.setItem('kronos_saga_min', '1'); } catch(e){}
  });
  loopBtn.addEventListener('click', function(){
    repeatAll = !repeatAll;
    loopBtn.setAttribute('aria-pressed', repeatAll ? 'true' : 'false');
    loopBtn.title = repeatAll ? '2트랙 연속 반복' : '한 곡만 재생';
    hintEl.textContent = repeatAll ? HINT_DEFAULT : '한 곡만 재생 · 반복 꺼짐';
  });
  trackBtns.forEach(function(b){
    b.addEventListener('click', function(){
      var i = Number(b.getAttribute('data-track'));
      if (i === idx){ if (!playing) play(); return; }
      idx = i;
      setTrackButtons();
      barEl.style.width = '0%';
      if (playing){
        play();
      } else {
        hintEl.textContent = '재생 버튼을 누르면 ' + TRACKS[idx].title + ' 이 시작됩니다';
      }
    });
  });

  audio.addEventListener('ended', function(){
    if (repeatAll){
      idx = (idx + 1) % TRACKS.length;
      setTrackButtons();
      applySrc();
      play();
    } else {
      setPlayingUI(false);
      hintEl.textContent = '재생 완료 · 반복을 켜면 2트랙이 이어집니다';
    }
  });
  audio.addEventListener('timeupdate', function(){
    if (audio.duration && isFinite(audio.duration)){
      barEl.style.width = (audio.currentTime / audio.duration * 100).toFixed(2) + '%';
      timeEl.textContent = fmt(audio.currentTime);
    }
  });
  audio.addEventListener('loadedmetadata', function(){
    markReady();
    if (isFinite(audio.duration)) timeEl.textContent = fmt(audio.duration);
  });
  audio.addEventListener('canplay', function(){ markReady(); });
  audio.addEventListener('error', function(){
    if (fallbackTimer) return;
    queueFallback();
  });
  audio.addEventListener('pause', function(){ if (playing && !fallbackTimer) setPlayingUI(false); });

  /* ---- first-visit guidance ---- */
  var minPref = null, hintSeen = null;
  try { minPref = localStorage.getItem('kronos_saga_min'); hintSeen = localStorage.getItem('kronos_saga_hint'); } catch(e){}
  if (minPref === '0') root.classList.remove('is-min');
  else if (minPref === null && window.innerWidth >= 900) root.classList.remove('is-min');

  if (!hintSeen){
    setTimeout(function(){
      if (!started) bubble.classList.add('on');
    }, 1800);
    setTimeout(function(){ if (!started) bubble.classList.remove('on'); }, 12000);
  }

  bubble.addEventListener('click', function(){
    root.classList.remove('is-min');
    play();
    hideBubble();
  });
  bubble.addEventListener('keydown', function(e){
    if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); bubble.click(); }
  });
})();

/* ---------- block 6 (원본 index.html 25425행) ---------- */
/* ============================ 가치 라운지 · 맞춤 진단 / 룰 사전 ============================ */
(function(){
  'use strict';
  var $ = function(s,c){ return (c||document).querySelector(s); };
  var $$ = function(s,c){ return Array.prototype.slice.call((c||document).querySelectorAll(s)); };
  var won = function(n){ return Number(n).toLocaleString('ko-KR') + '원'; };

  /* ---------------- 탭 전환 ---------------- */
  var tabs = $$('.vt-tab');
  function showTab(key){
    tabs.forEach(function(t){
      var on = t.dataset.vt === key;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      var panel = document.getElementById(t.getAttribute('aria-controls'));
      if (panel) panel.hidden = !on;
    });
  }
  tabs.forEach(function(t, i){
    t.addEventListener('click', function(){ showTab(t.dataset.vt); });
    t.addEventListener('keydown', function(e){
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      var n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      n.focus(); showTab(n.dataset.vt);
    });
  });

  /* ---------------- [A] 1분 맞춤 클럽·공 진단기 ---------------- */
  var HEIGHTS = {
    u160:{label:'160cm 미만', len:82},
    s160:{label:'160~170cm', len:83},
    s170:{label:'170~180cm', len:85},
    t180:{label:'180cm 이상', len:86}
  };
  var STYLES = {
    soft:{label:'여성 · 부드러운 스윙', w:0, flex:0},
    ctrl:{label:'남성 · 컨트롤 중시', w:1, flex:1},
    power:{label:'남성 · 파워 히터', w:2, flex:2}
  };
  var EXPS = {
    beg:{label:'입문(6개월 미만)', flex:-1},
    mid:{label:'중급(1~3년)', flex:0},
    adv:{label:'상급 · 대회 출전', flex:1}
  };
  var COURSES = {
    natural:{label:'천연잔디 · 평지', w:0, flex:0},
    mat:{label:'인조매트 · 빠른 그린', w:-1, flex:0},
    undul:{label:'언듈레이션(경사) 많은 구장', w:1, flex:0}
  };
  var WEIGHTS = [520, 535, 550];
  var FLEXES = ['Soft', 'Regular', 'Stiff'];
  var PRODUCT = {
    ballgreen:{kind:'공식 공인구', name:'크로노스 KPPGF 공인구 딥그린 에디션', opt:'2구 1세트', price:24000, img:"assets/products/ball_green.jpg", why:'KPPGF 공인구 · 대회·공식 라운드 규정 대응'},
    ballnajeon:{kind:'공식 공인구', name:'크로노스 한국 전통 자개농 에디션', opt:'2구 1세트', price:38000, img:"assets/products/ball_najeon_ivory.jpg", why:'자개농 헤리티지 에디션 · 라운드의 격을 올리는 선택'},
    cap:{kind:'모자·착용품', name:'크로노스 투어 볼캡 네이비', opt:'네이비 / 프리사이즈', price:39000, img:"assets/products/cap.jpg", why:'경량 6패널 · 스윙 시 시야를 가리지 않음'},
    bucket:{kind:'모자·착용품', name:'크로노스 필드 벙거지 네이비', opt:'네이비 / 프리사이즈', price:42000, img:"assets/products/bucket.jpg", why:'와이드 브림 · 인조매트의 빛 반사와 그늘 확보'}
  };
  /* 관리자 편집으로 상품명·가격이 바뀌면 리포트도 따라가도록 화면에서 읽습니다. */
  function liveProduct(id){
    var p = PRODUCT[id], out = {kind:p.kind, name:p.name, opt:p.opt, price:p.price, img:p.img, why:p.why};
    var nm = document.querySelector('[data-edit-key="product.' + id + '.name"]');
    var pr = document.querySelector('[data-edit-key="product.' + id + '.price"]');
    if (nm && nm.textContent.trim()) out.name = nm.textContent.trim();
    if (pr){
      var n = Number(String(pr.textContent).replace(/[^0-9]/g, ''));
      if (n > 0) out.price = n;
    }
    return out;
  }
  function clamp(n, a, b){ return Math.max(a, Math.min(b, n)); }
  function esc(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

  var form = $('#vtForm'), resultEl = $('#vtResult'), lastFit = null;

  function readFit(){
    function val(name){ var el = form.querySelector('input[name="' + name + '"]:checked'); return el ? el.value : ''; }
    return {h:val('vtH'), s:val('vtS'), e:val('vtE'), c:val('vtC')};
  }

  function compute(v){
    var H = HEIGHTS[v.h], S = STYLES[v.s], E = EXPS[v.e], C = COURSES[v.c];
    var len = H.len;
    var wIdx = clamp(S.w + C.w, 0, 2);
    var fIdx = clamp(S.flex + E.flex + C.flex, 0, 2);
    var ballId = (v.s === 'soft' || v.e === 'beg') ? 'ballnajeon' : 'ballgreen';
    var capId = (v.s === 'soft' || v.c === 'mat') ? 'bucket' : 'cap';
    return {v:v, H:H, S:S, E:E, C:C, len:len, weight:WEIGHTS[wIdx], wIdx:wIdx, flex:FLEXES[fIdx], fIdx:fIdx, ballId:ballId, capId:capId};
  }

  function whyText(r){
    var bits = [];
    if (r.v.e === 'beg') bits.push('입문은 샤프트를 한 단계 부드럽게');
    if (r.v.e === 'adv') bits.push('대회 출전은 한 단계 단단하게');
    if (r.v.c === 'mat') bits.push('빠른 그린은 헤드 무게를 한 단계 가볍게');
    if (r.v.c === 'undul') bits.push('경사 구장은 헤드를 한 단계 무겁게');
    return '키 <b>' + esc(r.H.label) + '</b> 기준 클럽 <b>' + r.len + 'cm</b>, ' +
      esc(r.S.label) + ' · ' + esc(r.E.label) + ' · ' + esc(r.C.label) + ' 조건을 반영했습니다.' +
      (bits.length ? ' (' + bits.join(', ') + ')' : '');
  }

  function tips(r){
    var c = r.v.c, e = r.v.e, out = [];
    if (c === 'mat') out.push('<b>인조매트·빠른 그린</b>은 공이 덜 미끄러집니다. ' + r.weight + 'g 헤드로 백스윙을 10% 줄이면 홀 뒤로 흘리는 3퍼트가 줄어듭니다.');
    else if (c === 'undul') out.push('<b>경사 구장</b>은 ' + r.weight + 'g 헤드로 손목을 쓰지 말고 어깨로만 스트로크하세요. 오르막은 20% 길게, 내리막은 홀 30cm 앞에서 멈추는 느낌이 기준입니다.');
    else out.push('<b>천연잔디</b>는 결을 타므로 퍼팅 전 라이를 한 번 더 보세요. ' + r.weight + 'g 헤드로 임팩트를 낮게 유지하면 잔디에 파묻히지 않습니다.');
    if (e === 'beg') out.push('<b>입문 6개월</b>은 거리보다 직진입니다. ' + r.len + 'cm 클럽으로 어깨 회전 없이 팔자(진자) 스윙만 반복하면 페어웨이 유지율이 먼저 올라갑니다.');
    else if (e === 'adv') out.push('<b>상급·대회</b>는 당일 그린 속도 파악이 먼저입니다. 1~3홀에서 굴림을 확인한 뒤 헤드 무게는 그대로 두고 백스윙 크기만 조정하세요.');
    else out.push('<b>중급</b>은 편차 줄이기입니다. 5m·10m·15m 거리별 백스윙 크기를 정해 두고 같은 크기로 10번씩 반복하세요.');
    return out;
  }

  function prodRow(id){
    var p = liveProduct(id);
    return '<div class="vt-prod">' +
      '<div class="vt-prod__img"><img fetchpriority="low" src="' + p.img + '" alt="' + esc(p.name) + '" loading="lazy" /></div>' +
      '<div class="vt-prod__main">' +
        '<span class="vt-prod__k">' + p.kind + '</span>' +
        '<span class="vt-prod__n">' + esc(p.name) + '</span>' +
        '<span class="vt-prod__p">' + won(p.price) + ' · ' + esc(p.opt) + '</span>' +
        '<span class="vt-prod__why">' + esc(p.why) + '</span>' +
      '</div>' +
      '<div class="vt-prod__acts">' +
        '<button class="vt-mini vt-mini--solid" type="button" data-vt-add="' + id + '">담기</button>' +
        '<button class="vt-mini" type="button" data-vt-view="' + id + '">보기</button>' +
      '</div>' +
    '</div>';
  }

  function renderReport(r){
    var ball = liveProduct(r.ballId), cap = liveProduct(r.capId);
    var sum = ball.price + cap.price;
    var t = tips(r);
    resultEl.innerHTML =
      '<div class="vt-rep__hd">' +
        '<div><b>크로노스 맞춤 피팅 리포트</b><span>' + esc(r.H.label) + ' · ' + esc(r.S.label) + ' · ' + esc(r.E.label) + ' · ' + esc(r.C.label) + '</span></div>' +
        '<button class="vt-rerun" type="button" data-vt-rerun>다시 진단</button>' +
      '</div>' +
      '<div class="vt-specs">' +
        '<div class="vt-spec"><em>CLUB LENGTH</em><b>' + r.len + '<small>cm</small></b></div>' +
        '<div class="vt-spec"><em>HEAD WEIGHT</em><b>' + r.weight + '<small>g</small></b></div>' +
        '<div class="vt-spec"><em>SHAFT</em><b>' + r.flex + '</b></div>' +
      '</div>' +
      '<p class="vt-why">' + whyText(r) + '</p>' +
      '<div class="vt-lab"><span>추천 공 · 모자</span><span>담기 · 보기</span></div>' +
      '<div class="vt-prods">' + prodRow(r.ballId) + prodRow(r.capId) + '</div>' +
      '<ul class="vt-tips"><li>' + t[0] + '</li><li>' + t[1] + '</li></ul>' +
      '<div class="vt-set"><span class="vt-set__sum">추천 2종 합계<b>' + won(sum) + '</b></span>' +
        '<button class="vt-set__btn" type="button" data-vt-add="' + r.ballId + ',' + r.capId + '">추천 2종 함께 담기</button></div>';
    lastFit = r;
  }

  function runFit(showErrors){
    var v = readFit(), missing = [];
    ['h','s','e','c'].forEach(function(k){ if (!v[k]) missing.push(k); });
    $$('.vt-q', form).forEach(function(q){ q.classList.toggle('err', missing.indexOf(q.dataset.q) > -1); });
    if (missing.length){
      if (showErrors){
        var first = form.querySelector('.vt-q.err');
        if (first && first.scrollIntoView) first.scrollIntoView({ behavior:'smooth', block:'center' });
      }
      return;
    }
    renderReport(compute(v));
    if (showErrors && window.matchMedia && window.matchMedia('(max-width:1080px)').matches){
      var y = resultEl.getBoundingClientRect().top + window.pageYOffset - 86;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
  }

  if (form){
    form.addEventListener('submit', function(e){ e.preventDefault(); runFit(true); });
    form.addEventListener('change', function(e){
      var q = e.target.closest ? e.target.closest('.vt-q') : null;
      if (q) q.classList.remove('err');
      if (lastFit) runFit(false);   /* 한 번 진단한 뒤에는 선택을 바꾸면 바로 다시 계산 */
    });
  }

  resultEl.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-vt-rerun')){
      lastFit = null;
      resultEl.innerHTML = '<div class="vt-empty"><span class="vt-empty__ico" aria-hidden="true">◎</span><b>크로노스 맞춤 피팅 리포트</b><p>4가지를 다시 고르고 <b>진단하기</b>를 눌러 주세요.</p></div>';
      var first = form.querySelector('input');
      if (first) first.focus({ preventScroll:true });
      return;
    }
    var add = b.getAttribute('data-vt-add'), view = b.getAttribute('data-vt-view');
    if (add){
      var ids = add.split(',');
      if (window.KronosShop){
        ids.forEach(function(id){ window.KronosShop.add(id, 1); });
        if (ids.length > 1) window.KronosShop.open();
      }
      return;
    }
    if (view && window.KronosShop) window.KronosShop.view(view);
  });

  /* ---------------- [B] 3초 구장 룰·벌타 사전 ---------------- */
  var RULES = [
    {q:'OB(아웃오브바운즈)에 공이 나갔어요. 어떻게 처리하나요?', badge:'+2타', tone:'pen', cat:'벌타·구제', tags:['OB','아웃오브바운즈','경계','드롭존','아웃'],
      tip:'2벌타 · 마지막으로 벗어난 지점에서 2클럽, 홀 컵 먼 쪽',
      body:['OB 말뚝 2개를 잇는 경계선을 공이 완전히 벗어나면 OB입니다. 말뚝 연장선 바깥쪽에 걸쳐만 있으면 OB가 아닙니다.',
            'OB는 2벌타. 경계를 마지막으로 벗어난 지점에서 홀 컵과 가깝지 않은 방향으로 2클럽 이내에 공을 놓고 칩니다.',
            '대회요강·로컬룰로 특설 OB티(드롭존)가 있는 홀은 그 지점에서 플레이합니다. OB 말뚝 근처에서 동반자 판정 없이 그냥 치면 추가 2벌타입니다.'],
      ref:'규정 제31조 · 별표5(6. OB 판정 및 처치)'},
    {q:'워터 해저드에 공이 빠졌습니다.', badge:'+2타', tone:'pen', cat:'벌타·구제', tags:['해저드','워터','물','연못','벙커'],
      tip:'+2타 · 빠진 경계에서 2클럽, 홀 컵 먼 쪽',
      body:['워터 해저드와 벙커는 규정상 ‘해저드’입니다. 해저드에 공이 들어가 플레이할 수 없으면 2벌타를 받고, 공이 빠진 가까운 쪽 경계에서 2클럽 이내·홀 컵에서 먼 지점에 놓고 다시 칩니다.',
            '구제 지점을 그렇게 잡지 않고 플레이하면 추가 2벌타. 특설 드롭존이 있으면 그곳에서 칩니다.',
            '참고: 비 온 뒤 생긴 작은 물웅덩이(캐주얼 워터)는 벌타 없는 구제 대상입니다.'],
      ref:'규정 제32조 · 별표5(10·11)'},
    {q:'나무뿌리·덤불에 걸려 스윙이 안 됩니다. (언플레이어블)', badge:'+2타', tone:'pen', cat:'벌타·구제', tags:['언플레이어블','플레이 불가','나무뿌리','바위','덤불'],
      tip:'+2타 · 정지 지점에서 2클럽, 홀 컵 먼 쪽',
      body:['나무뿌리·바위·덤불로 스윙이 제한되거나 위치가 위험하면 스스로 언플레이어블을 선언할 수 있습니다.',
            '2벌타를 받고, 공이 멈춰 있던 지점에서 홀 컵과 가깝지 않은 방향으로 2클럽 이내에 공을 놓고 경기를 재개합니다.',
            '선수 본인 판단으로 선언하는 것이며, 동반자·경기위원에게 알리고 진행하세요.'],
      ref:'규정 제33조'},
    {q:'공을 찾지 못했습니다. (분실구 · 로스트볼)', badge:'+2타', tone:'pen', cat:'벌타·구제', tags:['분실구','로스트볼','3분','예비볼','잃어버림'],
      tip:'+2타 · 3분 넘으면 분실구, 추정 지점에 예비볼',
      body:['찾기 시작해 3분이 지나도록 못 찾으면 분실구입니다. 3분을 넘겨 찾다가 플레이가 늦어지면 그것도 2벌타입니다.',
            '2벌타를 받고, 분실된 것으로 추정되는 지점을 마커(동반자)와 확인한 뒤 그 자리에서 예비 볼을 놓고 플레이합니다. 이견이 있으면 경기위원 판단을 따릅니다.'],
      ref:'규정 제30조 · 별표5(6-마)'},
    {q:'스윙을 했는데 공에 안 맞았습니다. (헛스윙)', badge:'무벌타', tone:'free', cat:'티샷·그린', tags:['헛스윙','스트로크','타수','공 안 맞음','빈스윙'],
      tip:'무벌타 · 헛스윙은 타수에 들어가지 않음',
      body:['의도적으로 스윙했지만 클럽 헤드가 공에 닿지 않았다면 스트로크로 계산하지 않습니다. 벌타도 없고 타수도 올라가지 않습니다.',
            '주의: 연습 스윙 중 클럽 헤드에 공이 맞아 티에서 공이 떨어진 경우는 1타 가산입니다.'],
      ref:'규정 제26조② · 별표5(2-가~마)'},
    {q:'내 공이 동반자 공·몸에 맞았습니다. / 동반자가 내 공을 건드렸습니다.', badge:'무벌타 (대부분)', tone:'free', cat:'벌타·구제', tags:['동반자','맞음','충돌','접촉','원위치','동반구'],
      tip:'맞은 쪽은 대개 무벌타, 고의로 멈춘 사람이 +2타',
      body:['친 공이 동반자의 몸에 맞으면 무벌타입니다. 공은 그 자리에서 그대로 플레이합니다.',
            '동반자의 클럽·발에 맞아 내 공이 멈춘 경우도 무벌타입니다.',
            '동반 플레이어의 공으로 샷을 하면 2벌타(내 공은 원위치). 내 공이 움직이는 중 동반자가 샷을 해 충돌하면 동반자에게 2벌타, 동반자가 고의로 내 공을 멈추게 해도 동반자 2벌타입니다.'],
      ref:'별표5(3-바 · 4-나·라·바·사)'},
    {q:'마크 없이 공을 집어 올렸습니다.', badge:'+2타', tone:'pen', cat:'티샷·그린', tags:['마크','집어 올림','볼 마크','이물질','2벌타'],
      tip:'+2타 · 마크 먼저, 그다음에 집기',
      body:['마크 없이 공을 집어 올리거나 이동시키면 2벌타입니다. 마크 요구가 없는데 임의로 집어 이물질을 제거한 경우도 2벌타입니다.',
            '마크 요청을 받으면 마크한 뒤 집어 올려야 하고, 요구에 응하지 않으면 매너위반입니다. 마크 도중 공이 절반 이상 움직이면 2벌타입니다.'],
      ref:'규정 제28조③ · 별표5(5. 마크 행위)'},
    {q:'그린에서 누가 먼저 퍼팅하나요? 마크는 어떻게 하나요?', badge:'순서 위반 = 매너위반', tone:'info', cat:'티샷·그린', tags:['그린','퍼팅','순서','마크','홀컵','원위치'],
      tip:'먼 공부터 · 순서 위반은 매너위반(벌타 없음)',
      body:['두 번째 샷부터는 홀 컵에서 가장 먼 사람이 먼저 칩니다. 그린 위에서도 같습니다.',
            '티샷 전에는 동반자 공에 마크를 요구할 수 없고, 20m가 넘는 목표 방향의 동반자 공에도 마크를 요구할 수 없습니다.',
            '홀 컵 가까이에 있는 공은 마크해 두고 순서가 되면 놓고 퍼팅합니다. 홀인을 하지 않고 집어 올리면 2벌타, 홀인 없이 다음 홀로 이동하면 실격입니다.'],
      ref:'규정 제27조③ · 별표5(5·8)'},
    {q:'카트도로·배수구·스프링클러에 공이 걸렸습니다. (인공장애물)', badge:'무벌타', tone:'free', cat:'벌타·구제', tags:['카트도로','인공장애물','수리지','배수구','구제','무벌타','스프링클러'],
      tip:'무벌타 · 가장 가까운 구제 지점에서 2클럽',
      body:['수리지(GUR), 배수구·보호시설·방송장비처럼 움직일 수 없는 인공 장애물에 공이 있거나 스탠스·스윙에 걸리면 벌타 없이 구제받습니다.',
            '장애물을 피한 가장 가까운 완전 구제 지점에서 2클럽 이내, 홀 컵에 가깝지 않은 쪽에 놓습니다. (2026.09.01 개정)',
            '카트도로를 인공 장애물로 볼지는 코스 규정·로컬룰에 따르므로 대회 전 공지된 로컬룰을 확인하세요. 낙엽·비닐 같은 이동 장애물은 치워도 무벌타입니다.'],
      ref:'규정 제34조 · 별표5(7. 장애물 주변)'},
    {q:'티샷 순서(오너)는 어떻게 정하나요?', badge:'순서 규정', tone:'info', cat:'티샷·그린', tags:['오너','티샷','순서','조 편성','추첨'],
      tip:'첫 홀은 편성·추첨, 이후엔 직전 홀 최소타자 먼저',
      body:['첫 홀은 조 편성표나 추첨으로 정합니다.',
            '두 번째 홀부터는 직전 홀에서 가장 적은 타수를 기록한 사람이 먼저 티샷합니다.',
            '안전이나 진행을 위해 동반자 동의가 있으면 순서를 바꿀 수 있습니다. 홀을 잘못 들어가 다른 홀에서 오너가 플레이하면 조원 2벌타입니다.'],
      ref:'규정 제27조①②④ · 별표5(13. 홀 잘못 진입)'},
    {q:'티마커 밖에 서도 되나요? 티는 어디에 두나요?', badge:'+2타', tone:'pen', cat:'티샷·그린', tags:['티','티마커','티잉구역','스탠스','티샷'],
      tip:'공은 구역 안, 발은 밖 OK · 밖에 두고 치면 +2타',
      body:['공은 반드시 티잉 구역 안에 놓아야 합니다. 스탠스(발)는 구역 밖으로 나가도 됩니다.',
            '티잉 구역 밖에 공을 놓고 티샷하면 2벌타. 티 위에 공을 놓지 않고 스트로크해도 무벌타입니다.',
            '티샷한 공이 실제로 움직였는데 구역을 벗어나지 않았어도 인플레이 상태로 봅니다.'],
      ref:'규정 제25조 · 별표5(2. 티잉 구역)'},
    {q:'티샷한 공이 티에서 떨어지거나 티잉 구역 안에 멈췄습니다.', badge:'1타 가산', tone:'add', cat:'티샷·그린', tags:['1타 가산','티','연습 스윙','티잉구역','다시'],
      tip:'1타 가산 · 티 위에 다시 놓고 칩니다',
      body:['연습 스윙 중 클럽 헤드에 공이 맞아 티에서 떨어진 경우, 그리고 스트로크한 공이 티잉 구역 안에 멈춘 경우는 1타를 가산하고 다시 티샷합니다.',
            '반대로 티 위에 공을 놓지 않고 스트로크한 경우와, 의도한 스윙이 헛스윙이 된 경우는 무벌타입니다.'],
      ref:'별표5(2-다·라·마·사)'},
    {q:'동타 시 백카운트 — 순위는 어떻게 정하나요?', badge:'순위 규정', tone:'info', cat:'대회·장비', tags:['동타 시 백카운트','백카운트','카운트백','동타','순위','서든데스','컷오프'],
      tip:'마지막 코스 합산 → 마지막 홀 역순, 같으면 서든데스',
      body:['경기 종료 후 동타면 대회 요강이 정한 방식으로 순위를 정합니다. 백 카운트(Back Count)는 추가 경기 없이 스코어카드 기록으로 순위를 가립니다.',
            '① 마지막 코스 합산이 적은 선수가 위입니다 — 36홀은 D→C→B 코스 순, 27홀은 C→B 코스 순, 18홀은 후반 9홀(10~18번 홀) 합산 순.',
            '② 코스 합산까지 동타면 마지막 코스의 9·8·7번 홀부터 역순으로 타수를 비교합니다. 18홀이면 18번 홀부터 1번 홀까지 역순입니다.',
            '서든 데스는 18홀까지 같을 때 진행하고, 컷오프 대회는 통과 인원·기준 타수·적용 시점을 사전에 공지합니다.'],
      ref:'규정 제20조'},
    {q:'복장 규정이 있나요?', badge:'경고·시정', tone:'info', cat:'대회·장비', tags:['복장','청바지','레깅스','트레이닝복','유니폼','에티켓'],
      tip:'청바지·트레이닝복·레깅스 단독 착용 금지',
      body:['단정하고 품위 있는 복장이 원칙입니다. 청바지·트레이닝복·등산복처럼 골프 에티켓에 현저히 벗어나는 복장은 금지됩니다.',
            '반바지·스커트 없이 레깅스만 단독 착용, 과도한 노출, 혐오·차별·정치적 메시지가 들어간 복장도 금지입니다.',
            '대회마다 요강으로 세부 기준을 공지합니다. 경미한 위반이나 경기 시작 전 발견은 시정 명령·경고로 처리됩니다.'],
      ref:'규정 제58조·제59조'},
    {q:'공과 클럽은 아무거나 써도 되나요? (공인구·클럽 규정)', badge:'사용 규정', tone:'info', cat:'대회·장비', tags:['공인구','클럽','용구','예비볼','개조'],
      tip:'공인구만 · 개조 클럽 금지',
      body:['연맹 공식 대회·투어에서는 연맹이 공인한 공인구만 사용합니다. 로컬룰·특정대회·아마추어대회는 예외가 있을 수 있습니다.',
            '경기 중에는 같은 색·같은 브랜드의 공인구로 예비 볼 2개까지 교체해 쓸 수 있습니다.',
            '클럽은 연맹 규격·성능 기준을 충족해야 하고 인위적 개조나 비공인 부착물 장착은 금지입니다. (산하 단체 대회는 비공인 클럽 허용)'],
      ref:'규정 제62조·제63조'},
    {q:'동반자 공을 잘못 쳤습니다. (오구 플레이)', badge:'+2타', tone:'pen', cat:'벌타·구제', tags:['오구','다른 공','wrong ball','원위치'],
      tip:'+2타 · 내 공은 원위치에서 다시',
      body:['다른 사람의 공으로 샷을 하면 오구 플레이로 2벌타입니다. 내 공은 원위치에 두고 다시 플레이합니다.',
            '공 거치대에 있는 다른 조원의 공으로 스트로크한 경우(티샷 전)는 무벌타입니다.'],
      ref:'규정 제37조① · 별표5(2-아·3-바)'},
    {q:'밀어내기·퍼 올리기는 어떻게 되나요? (부정 스트로크)', badge:'+2타', tone:'pen', cat:'벌타·구제', tags:['부정 스트로크','밀어내기','퍼올리기','끌어당기기','반칙'],
      tip:'+2타 · 정상 스윙이 아니면 부정 스트로크',
      body:['클럽 헤드로 공을 쳐서 보내는 정상 스윙이 아니라 밀어내기·퍼 올리기·끌어당기기로 공을 보내면 부정 스트로크로 2벌타입니다.',
            '손·발·도구로 공을 옮기거나 조작해 결과에 영향을 줘도 부정 스트로크입니다. 반복되면 경기위원회가 추가 벌타·중대 위반으로 올릴 수 있습니다.'],
      ref:'규정 제26조③④ · 제37조'},
    {q:'벙커 안에서 모래를 고르면 안 되나요?', badge:'+2타', tone:'pen', cat:'벌타·구제', tags:['벙커','모래','클럽 헤드','고무래'],
      tip:'+2타 · 모래 고르기 금지, 발자국은 정리',
      body:['공 주변 모래를 고르거나 클럽 헤드를 모래에 눌러 놓으면 2벌타입니다.',
            '어드레스 때 클럽 헤드가 공 뒤 모래에 살짝 닿는 것은 무벌타입니다. 스트로크 후 발자국을 고무래로 정리하지 않으면 매너위반입니다.'],
      ref:'별표5(9. 벙커에서 행위)'},
    {q:'페어웨이·벙커에 물이 고여 있습니다. (캐주얼 워터)', badge:'무벌타', tone:'free', cat:'벌타·구제', tags:['캐주얼 워터','물웅덩이','비','무벌타','수리지','해저드'],
      tip:'페어웨이는 무벌타 · 벙커 밖으로 꺼내면 +2타',
      body:['공이나 스탠스가 물웅덩이·수리지·배수구에 걸리면 벌타 없이 구제받습니다. 가까운 쪽 경계에서 2클럽 이내, 홀 컵에서 먼 지점에 놓습니다.',
            '단, 해저드(벙커) 안 물웅덩이에서 공을 벙커 밖으로 꺼내 플레이하면 2벌타입니다.'],
      ref:'별표5(9-사·11. 캐주얼 워터)'},
    {q:'스코어카드에 실제보다 적게 적으면 어떻게 되나요?', badge:'실격', tone:'pen', cat:'대회·장비', tags:['스코어카드','타수','실격','마커','전자스코어'],
      tip:'적게 적으면 실격, 많게 적으면 그 점수 인정',
      body:['실제 타수보다 적게 적어 제출하면 실격입니다. 많게 적은 경우에는 적힌 점수를 인정합니다.',
            '마커는 동반 선수의 타수를 정확히 기록하고 홀마다 서로 확인합니다. 전자스코어 대회에서는 전자 기록을 공식 기록으로 우선합니다.'],
      ref:'규정 제40조·제41조'}
  ];

  var POPULAR = ['OB','해저드','헛스윙','마크','동타 시 백카운트','분실구','언플레이어블','카트도로'];
  var state = {q:'', cat:'all'};
  var listEl = $('#vtList'), countEl = $('#vtCount'), searchEl = $('#vtSearch'), clearEl = $('#vtSearchClear'), tagsEl = $('#vtTags');

  function norm(s){ return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  function matchRule(r, q){
    if (!q) return {ok:true, score:0};
    var nq = norm(q), toks = nq.split(' ').filter(Boolean);
    var title = norm(r.q), tags = norm(r.tags.join(' ')), rest = norm(r.body.join(' ') + ' ' + r.tip + ' ' + r.ref + ' ' + r.cat);
    var all = title + ' ' + tags + ' ' + rest, score = 0;
    for (var i = 0; i < toks.length; i++){ if (all.indexOf(toks[i]) === -1) return {ok:false, score:0}; }
    if (title.indexOf(nq) > -1) score += 3; else if (tags.indexOf(nq) > -1) score += 2; else score += 1;
    return {ok:true, score:score};
  }
  function mark(text, q){
    var out = esc(text);
    if (!q) return out;
    norm(q).split(' ').filter(Boolean).forEach(function(tk){
      var re = new RegExp('(' + tk.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
      out = out.replace(re, '<mark>$1</mark>');
    });
    return out;
  }
  function ruleHTML(r, q){
    return '<details class="vt-rule" data-cat="' + esc(r.cat) + '">' +
      '<summary><span class="vt-rule__q">' + mark(r.q, q) + '</span>' +
        '<span class="vt-badge vt-badge--' + r.tone + '">' + esc(r.badge) + '</span>' +
        '<span class="vt-rule__chev" aria-hidden="true"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></span></summary>' +
      '<div class="vt-rule__body">' +
        '<span class="vt-rule__tip">3초 요약 · ' + esc(r.tip) + '</span>' +
        r.body.map(function(p){ return '<p>' + esc(p) + '</p>'; }).join('') +
        '<div class="vt-rule__foot"><span>근거 · ' + esc(r.ref) + '</span><span>· ' + esc(r.cat) + '</span></div>' +
      '</div></details>';
  }
  function renderRules(){
    var q = state.q.trim(), hits = [];
    RULES.forEach(function(r){
      if (state.cat !== 'all' && r.cat !== state.cat) return;
      var m = matchRule(r, q);
      if (m.ok) hits.push({r:r, s:m.score});
    });
    hits.sort(function(a, b){ return b.s - a.s; });
    listEl.innerHTML = hits.length
      ? hits.map(function(h){ return ruleHTML(h.r, q); }).join('')
      : '<div class="vt-emptyres"><b>찾는 규칙이 없습니다</b>\u2018해저드\u2019처럼 짧은 단어로 다시 검색하거나 아래 버튼으로 전체를 보세요.' +
        '<br /><button type="button" data-vt-reset>전체 규칙 보기</button></div>';
    countEl.innerHTML = q || state.cat !== 'all'
      ? '검색 결과 <b>' + hits.length + '</b>개 · 전체 ' + RULES.length + '개'
      : '전체 <b>' + RULES.length + '</b>개 · 벌타·구제 ' + RULES.filter(function(r){ return r.cat === '벌타·구제'; }).length + ' · 티샷·그린 ' + RULES.filter(function(r){ return r.cat === '티샷·그린'; }).length + ' · 대회·장비 ' + RULES.filter(function(r){ return r.cat === '대회·장비'; }).length;
    if (clearEl) clearEl.classList.toggle('on', !!q);
  }
  function setQuery(q){
    state.q = q;
    if (searchEl) searchEl.value = q;
    renderRules();
  }

  /* 인기 태그 */
  if (tagsEl){
    POPULAR.forEach(function(t){
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'vt-tag'; b.textContent = t;
      b.addEventListener('click', function(){
        $$('.vt-tag', tagsEl).forEach(function(x){ x.removeAttribute('aria-pressed'); });
        b.setAttribute('aria-pressed', 'true');
        setQuery(t);
        if (searchEl) searchEl.focus({ preventScroll:true });
      });
      tagsEl.appendChild(b);
    });
  }
  if (searchEl){
    searchEl.addEventListener('input', function(){
      state.q = searchEl.value;
      $$('.vt-tag', tagsEl).forEach(function(x){ x.removeAttribute('aria-pressed'); });
      $$('.vt-tag', tagsEl).forEach(function(x){ if (x.textContent.trim() === searchEl.value.trim()) x.setAttribute('aria-pressed', 'true'); });
      renderRules();
    });
    searchEl.addEventListener('keydown', function(e){ if (e.key === 'Escape') setQuery(''); });
  }
  if (clearEl){
    clearEl.addEventListener('click', function(){ setQuery(''); if (searchEl) searchEl.focus({ preventScroll:true }); });
  }
  $$('.vt-cat').forEach(function(c){
    c.addEventListener('click', function(){
      $$('.vt-cat').forEach(function(x){ x.setAttribute('aria-pressed', 'false'); });
      c.setAttribute('aria-pressed', 'true');
      state.cat = c.dataset.vtcat;
      renderRules();
    });
  });
  listEl.addEventListener('click', function(e){
    if (e.target.closest('[data-vt-reset]')){ setQuery(''); state.cat = 'all';
      $$('.vt-cat').forEach(function(x){ x.setAttribute('aria-pressed', x.dataset.vtcat === 'all' ? 'true' : 'false'); });
      renderRules(); }
  });
  renderRules();
})();

/* ============================ 앱처럼 바탕화면에 추가 (PWA) ============================ */
(function () {
  var modal = document.getElementById('appm');
  if (!modal) return;
  var scrim = document.getElementById('appmScrim');
  var closeBtn = document.getElementById('appmClose');
  var primary = document.getElementById('appmInstall');
  var note = document.getElementById('appmNote');
  var tabs = [].slice.call(modal.querySelectorAll('[data-appm-tab]'));
  var panes = [].slice.call(modal.querySelectorAll('[data-appm-pane]'));
  var lastFocus = null;
  /* 설치 창(beforeinstallprompt)은 브라우저가 한 번만 prompt() 를 허용합니다.
     하단 자동 안내 카드(.appx)와 이 모달이 같은 이벤트를 나눠 쓰도록 창에 얇은 다리를 놓습니다. */
  var KR = window.KRONOS_INSTALL = window.KRONOS_INSTALL || { deferred: null, listeners: [], installed: false };
  function notifyInstall(reason) {
    (KR.listeners || []).forEach(function (fn) { try { fn(reason); } catch (e) {} });
  }
  function setPrimary(on) {
    if (primary) primary.hidden = !on;
    if (note) note.hidden = !on;
  }
  KR.promptInstall = function () {
    var ev = KR.deferred;
    if (!ev) return null;
    KR.deferred = null;
    setPrimary(false);
    notifyInstall('used');
    try { ev.prompt(); } catch (e) { return null; }
    return ev.userChoice || null;
  };
  KR.openGuide = function () { openModal(); };
  // 카톡 인앱 브라우저에서는 이 배너를 한 단계 더 강조합니다(문구는 항상 동일하게 노출).
  var kakaoNote = document.getElementById('appmKakaoNote');
  if (kakaoNote && /KAKAOTALK/i.test(navigator.userAgent || '')) kakaoNote.classList.add('is-kakao');

  function toast(msg, sub) {
    var box = document.getElementById('toast'), main = document.getElementById('toastMsg'), s = document.getElementById('toastSub');
    if (!box || !main) return;
    main.childNodes[0].nodeValue = msg;
    if (s) s.textContent = sub || '';
    box.classList.add('on');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { box.classList.remove('on'); }, 3600);
  }

  function selectTab(name) {
    tabs.forEach(function (t) { t.setAttribute('aria-selected', String(t.dataset.appmTab === name)); });
    panes.forEach(function (p) { p.classList.toggle('on', p.dataset.appmPane === name); });
  }

  function guessDevice() {
    var ua = navigator.userAgent || '';
    if (/iPad|iPhone|iPod/.test(ua)) return 'ios';
    if (/Macintosh/.test(ua) && 'ontouchend' in document) return 'ios';
    return 'android';
  }

  function isStandalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  }

  function openModal() {
    var nav = document.getElementById('mobileNav');
    var menuBtn = document.getElementById('menuBtn');
    if (nav && nav.classList.contains('on')) {
      nav.classList.remove('on');
      if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
    }
    lastFocus = document.activeElement;
    selectTab(guessDevice());
    scrim.classList.add('on');
    modal.classList.add('on');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    setTimeout(function () {
      (KR.deferred ? primary : closeBtn).focus({ preventScroll: true });
    }, 120);
  }

  function closeModal() {
    scrim.classList.remove('on');
    modal.classList.remove('on');
    modal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }

  document.addEventListener('click', function (e) {
    var trigger = e.target.closest('[data-app-install]');
    if (!trigger) return;
    e.preventDefault();
    openModal();
  });

  closeBtn.addEventListener('click', closeModal);
  scrim.addEventListener('click', closeModal);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && modal.classList.contains('on')) closeModal();
    if (e.key === 'Tab' && modal.classList.contains('on')) {
      var focusables = modal.querySelectorAll('button:not([hidden])');
      if (!focusables.length) return;
      var first = focusables[0], last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  tabs.forEach(function (t) { t.addEventListener('click', function () { selectTab(t.dataset.appmTab); }); });

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    KR.deferred = e;
    if (primary) primary.hidden = false;
    if (note) note.hidden = false;
    notifyInstall('available');
  });

  if (primary) {
    primary.addEventListener('click', function () {
      var choice = KR.promptInstall();
      if (!choice) return;
      choice.then(function (c) {
        if (c && c.outcome === 'accepted') {
          closeModal();
          toast('크로노스가 바탕화면에 추가되었습니다', '바탕화면의 크로노스 아이콘으로 바로 열 수 있습니다.');
        }
      }).catch(function () {});
    });
  }

  window.addEventListener('appinstalled', function () {
    KR.deferred = null;
    KR.installed = true;
    if (primary) primary.hidden = true;
    if (note) note.hidden = true;
    notifyInstall('installed');
  });

  if (isStandalone()) document.documentElement.classList.add('is-app');

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }
})();

/* ---------- block 7 (원본 index.html 25987행) ---------- */
/* ============================ 📲 접속 즉시 앱 설치 안내 (하단 플로팅 카드) ============================
   · 이미 앱(PWA)으로 열려 있으면(display-mode: standalone / navigator.standalone) 절대 띄우지 않습니다.
   · 첫 화면에서 1.2초 뒤 아래에서 부드럽게 올라오고, 스크롤을 시작하면 조용히 사라집니다.
   · ✕ = 3일간 안 봄 · [오늘 그만 보기] = 오늘 하루 안 봄 (localStorage · 기기별)
   · 안드로이드(설치 창 지원) → [📲 바로 설치하기] = 브라우저 공식 설치 창(beforeinstallprompt)
   · 카카오톡 안 → [설치 방법 보기] · 아이폰 사파리 등 → [📲 추가 방법 보기] = 기존 설치 안내 모달
   =============================================================================== */
(function () {
  'use strict';

  var box   = document.getElementById('appx');
  var desc  = document.getElementById('appxDesc');
  var go    = document.getElementById('appxGo');
  var later = document.getElementById('appxLater');
  var xBtn  = document.getElementById('appxClose');
  if (!box || !desc || !go) return;

  var KR = window.KRONOS_INSTALL = window.KRONOS_INSTALL || { deferred: null, listeners: [], installed: false };
  var KEY = 'kronos_install_card_until';
  var DAY = 86400000;
  var DESC = '매번 주소 찾을 필요 없이 터치 한 번으로 바로 열려요';
  var WARN = '⚠️ 카톡에선 설치가 안 돼요 · 아래 버튼 눌러 확인';

  var shown = false, dismissed = false, watch = null, attempt = 0;

  function isKakao() { return /KAKAOTALK/i.test(navigator.userAgent || ''); }

  function isStandalone() {
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
    } catch (e) {}
    return navigator.standalone === true || KR.installed === true;
  }

  /* 당일: 오늘 자정까지 · ✕: 3일 · 설치 완료: 1년 */
  function snoozedUntil() { try { return parseInt(localStorage.getItem(KEY) || '0', 10) || 0; } catch (e) { return 0; } }
  function snooze(ms) { try { localStorage.setItem(KEY, String(Date.now() + ms)); } catch (e) {} }
  function endOfToday() { var d = new Date(); d.setHours(24, 0, 0, 0); return Math.max(d.getTime() - Date.now(), 0); }

  /* 다른 창·메뉴·관리자 표시줄이 떠 있으면 카드는 양보합니다(겸침·잘림 방지). */
  function overlayOpen() {
    return !!document.querySelector(
      '.auth-modal.on, .cart.on, .cert-modal.on, .appm.on, .lb-modal.on, .scpv-modal.on,' +
      '.adm-modal.on, .adm-bar.on, .grpview-modal.on, #mobileNav.on, .scrim.on'
    );
  }

  function toast(msg, sub) {
    var b = document.getElementById('toast'), m = document.getElementById('toastMsg'), s = document.getElementById('toastSub');
    if (!b || !m || !m.firstChild) return;
    m.firstChild.nodeValue = msg;
    if (s) s.textContent = sub || '';
    b.classList.add('on');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { b.classList.remove('on'); }, 3600);
  }

  /* 상황별 문구·버튼 — 카톡 / 바로 설치(설치 창) / 안내 모달 */
  function apply() {
    var m = isKakao() ? 'kakao' : (KR.deferred ? 'prompt' : 'manual');
    box.setAttribute('data-mode', m);
    desc.textContent = (m === 'kakao') ? WARN : DESC;
    desc.classList.toggle('is-warn', m === 'kakao');
    go.textContent = (m === 'kakao') ? '설치 방법 보기' : (m === 'prompt' ? '📲 바로 설치하기' : '📲 추가 방법 보기');
  }

  function startWatch() {
    if (watch) return;
    watch = setInterval(function () { if (shown && overlayOpen()) hide(false); }, 800);
  }

  function reveal() {
    if (shown || dismissed) return;
    if (isStandalone()) { hide(true); return; }
    if (overlayOpen()) {
      if (++attempt > 24) return;
      setTimeout(reveal, 700);
      return;
    }
    apply();
    shown = true;
    box.hidden = false;
    box.removeAttribute('aria-hidden');
    document.body.classList.add('appx-on');
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { if (shown) box.classList.add('on'); });
    });
    startWatch();
  }

  function hide(permanent) {
    if (permanent) dismissed = true;
    if (watch) { clearInterval(watch); watch = null; }
    if (!shown) { box.hidden = true; return; }
    shown = false;
    box.classList.remove('on');
    box.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('appx-on');
    setTimeout(function () { if (!shown) box.hidden = true; }, 380);
  }

  go.addEventListener('click', function () {
    apply();
    if (KR.deferred && typeof KR.promptInstall === 'function') {
      var choice = KR.promptInstall();
      if (choice) {
        choice.then(function (c) {
          if (c && c.outcome === 'accepted') {
            snooze(365 * DAY);
            hide(true);
            toast('크로노스가 바탕화면에 추가되었습니다', '바탕화면의 크로노스 아이콘으로 바로 열 수 있습니다.');
          }
        }).catch(function () {});
        return;
      }
    }
    /* 카톡·아이폰·설치 창 미지원 → 기존 설치 안내 모달 */
    if (typeof KR.openGuide === 'function') KR.openGuide();
    else {
      var t = document.querySelector('[data-app-install]');
      if (t) t.click();
    }
    hide(false);
  });

  if (later) later.addEventListener('click', function () { snooze(endOfToday()); hide(true); });
  if (xBtn) xBtn.addEventListener('click', function () { snooze(3 * DAY); hide(true); });

  /* 모바일 메뉴를 열면 바로 비켜 줍니다(메뉴가 카드 위에 오도록). */
  var menuBtn = document.getElementById('menuBtn');
  if (menuBtn) menuBtn.addEventListener('click', function () { if (shown) hide(false); });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && shown) { snooze(endOfToday()); hide(true); }
  });

  /* 스크롤을 시작하면(첫 화면을 떠나면) 소리 없이 걷어냅니다 — 본문을 가리지 않도록. */
  var startY = window.pageYOffset || 0;
  window.addEventListener('scroll', function () {
    if (!shown) return;
    if (Math.abs((window.pageYOffset || 0) - startY) > 120) hide(false);
  }, { passive: true });

  /* 설치 창이 늦게 도착하면 버튼을 [📲 바로 설치하기] 로 바꿔 줍니다. */
  (KR.listeners || (KR.listeners = [])).push(function (reason) {
    if (reason === 'installed') { snooze(365 * DAY); hide(true); return; }
    if (shown) apply();
  });

  if (isStandalone() || snoozedUntil() > Date.now()) { box.hidden = true; return; }
  setTimeout(reveal, 1200);
})();

/* ---------- block 8 (원본 index.html 26141행) ---------- */
/* ============================ 🖨️ 스코어카드 미리보기 모달 ============================
   #club 상단 [스코어카드 미리보기] → A4 4면 반접기 실제 출력본을 띄우는 라이트박스.
   · 열기: 카드 버튼 / 닫기: ✕ · 하단 닫기 · 바깥 배경 · ESC
   · [🔍 확대해서 보기] 토글 → 원본 폭(1200px)으로 키우고 좌우·상하 스크롤(마우스 드래그 가능)
   · 열려 있는 동안에는 모달 안에서만 Tab 포커스가 돌고, 닫으면 누른 버튼으로 포커스가 돌아옵니다.
   ============================================================================================ */
(function () {
  'use strict';

  var btn = document.getElementById('scpvOpen');
  var modal = document.getElementById('scpvModal');
  if (!btn || !modal) return;

  var scrim = document.getElementById('scpvScrim');
  var bd = document.getElementById('scpvBody');
  var img = document.getElementById('scpvImg');
  var zoomBtn = document.getElementById('scpvZoom');
  var closeBtn = document.getElementById('scpvClose');
  var xBtn = document.getElementById('scpvX');
  var lastFocus = null;

  function isOpen() { return modal.classList.contains('on'); }

  /* 다른 팝업(로그인·장바구니·수료증·앱설치·작업물 라이트박스)이 함께 열려 있으면
     본문 스크롤 잠금은 그쪽이 풀도록 남겨 둡니다. */
  function otherOverlayOpen() {
    return !!document.querySelector('.auth-modal.on, .cart.on, .cert-modal.on, .appm.on, .lb-modal.on');
  }

  function open() {
    if (isOpen()) return;
    lastFocus = document.activeElement;
    if (img && img.loading !== 'eager') img.loading = 'eager';
    if (scrim) scrim.classList.add('on');
    modal.classList.add('on');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    if (bd) { bd.scrollTop = 0; bd.scrollLeft = 0; }
    /* visibility 히든 → 표시 전환(0.26s)이 끝난 뒤에 초점을 옮깁니다. */
    setTimeout(function () {
      if (!isOpen()) return;
      var a = document.activeElement;
      if (a && a !== btn && a !== document.body) return;
      try { (xBtn || closeBtn || btn).focus({ preventScroll: true }); } catch (e) {}
    }, 300);
  }

  function close() {
    if (!isOpen()) return;
    if (scrim) scrim.classList.remove('on');
    modal.classList.remove('on');
    modal.setAttribute('aria-hidden', 'true');
    setZoom(false);
    if (!otherOverlayOpen()) document.body.style.overflow = '';
    if (lastFocus && lastFocus.focus) {
      try { lastFocus.focus({ preventScroll: true }); } catch (e) {}
    }
    lastFocus = null;
  }

  function setZoom(on) {
    var z = !!on;
    modal.classList.toggle('is-zoom', z);
    if (zoomBtn) {
      zoomBtn.classList.toggle('scpv-tool--on', z);
      zoomBtn.setAttribute('aria-pressed', z ? 'true' : 'false');
      zoomBtn.textContent = z ? '↔ 전체로 보기' : '🔍 확대해서 보기';
    }
    if (bd) { bd.scrollLeft = 0; bd.scrollTop = 0; }
  }

  btn.addEventListener('click', function (e) {
    e.preventDefault();
    open();
  });
  if (scrim) scrim.addEventListener('click', close);
  if (closeBtn) closeBtn.addEventListener('click', close);
  if (xBtn) xBtn.addEventListener('click', close);
  if (zoomBtn) zoomBtn.addEventListener('click', function () {
    setZoom(!modal.classList.contains('is-zoom'));
  });
  if (img) img.addEventListener('dblclick', function () {
    setZoom(!modal.classList.contains('is-zoom'));
  });

  /* ESC 닫기 + 모달 안 포커스 순환 */
  document.addEventListener('keydown', function (e) {
    if (!isOpen()) return;
    if (e.key === 'Escape' || e.key === 'Esc') {
      e.preventDefault();
      close();
      return;
    }
    if (e.key === 'Tab') {
      var f = modal.querySelectorAll('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])');
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) {
        e.preventDefault();
        first.focus();
      }
    }
  });

  /* 확대 상태에서 마우스로 잡고 끌어서 보기 */
  if (bd) {
    var drag = null;
    bd.addEventListener('mousedown', function (e) {
      if (!modal.classList.contains('is-zoom') || e.button !== 0) return;
      drag = { x: e.clientX, y: e.clientY, l: bd.scrollLeft, t: bd.scrollTop };
      bd.classList.add('is-drag');
      e.preventDefault();
    });
    window.addEventListener('mousemove', function (e) {
      if (!drag) return;
      bd.scrollLeft = drag.l - (e.clientX - drag.x);
      bd.scrollTop = drag.t - (e.clientY - drag.y);
    });
    window.addEventListener('mouseup', function () {
      if (!drag) return;
      drag = null;
      bd.classList.remove('is-drag');
    });
    window.addEventListener('resize', function () {
      if (isOpen() && !modal.classList.contains('is-zoom')) bd.scrollLeft = 0;
    });
  }
})();

/* ---------- block 9 (원본 index.html 26275행) ---------- */
/* ============================ 바로가기 · 동그란 퀵 아이콘 ============================
   최상단 원형 아이콘 — 누르면 고정 헤더에 가리지 않게 부드럽게 이동합니다.
   · 룰·벌타는 #rules, 맞춤진단은 #diag 섹션으로 바로 이동합니다 (2026-12-02 섹션 분리).
   · 로고(홈)는 이제 최상단(자주 찾는 메뉴)부터 보이도록 맨 위로 이동합니다.
   ==================================================================================== */
(function(){
  'use strict';
  var HEADER = 78;

  /* 로고 = 홈: 페이지 맨 위(자주 찾는 메뉴)부터 보이게 */
  var brand = document.querySelector('.site-header .brand');
  if (brand) brand.addEventListener('click', function(e){
    if (e.defaultPrevented) return;   /* 공통 섹션 이동 모듈이 처리 */
    e.preventDefault();
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (err){ window.scrollTo(0, 0); }
  });

  function scrollToId(id){
    var el = document.getElementById(id);
    if (!el) return false;
    var y = el.getBoundingClientRect().top + (window.pageYOffset || 0) - (HEADER + 10);
    y = Math.max(0, y);
    try { window.scrollTo({ top: y, behavior: 'smooth' }); } catch (e){ window.scrollTo(0, y); }
    return true;
  }
  Array.prototype.forEach.call(document.querySelectorAll('[data-quick]'), function(a){
    a.addEventListener('click', function(e){
      /* 공통 섹션 이동 모듈(히스토리 기록 + 뒤로 가기 복귀)이 먼저 처리했으면 그대로 둡니다 */
      if (e.defaultPrevented) return;
      var k = a.getAttribute('data-quick');
      if (k === 'rules'){ e.preventDefault(); scrollToId('rules'); return; }
      if (k === 'fit'){ e.preventDefault(); scrollToId('diag'); return; }
      var id = (a.getAttribute('href') || '').replace(/^#/, '');
      if (id && document.getElementById(id)){ e.preventDefault(); scrollToId(id); }
    });
  });
})();

/* ---------- block 10 (원본 index.html 26314행) ---------- */
/* ============================ 보안·개인정보 보호 UI (2026-12-02 1단계 패치) ============================
   - 개인정보처리방침 전문 모달 · 비밀번호 찾기(관리자 초기화 요청)
   - 마이페이지: 비밀번호 변경 · 회원 탈퇴(개인정보 파기)
   - 관리자: 회원 비밀번호 초기화(임시 비밀번호 발급) · 초기화 요청 확인
   ========================================================================================= */
(function(){
  'use strict';
  var LS = 'kronos_session_v1';
  function q(s, c){ return (c || document).querySelector(s); }
  function val(sel){ var el = q(sel); return el ? String(el.value || '') : ''; }
  function readS(){
    try {
      var v = localStorage.getItem(LS) || sessionStorage.getItem(LS);
      return v ? JSON.parse(v) : null;
    } catch (e){ return null; }
  }
  function writeS(s){
    try {
      var store = localStorage.getItem(LS) ? localStorage : sessionStorage;
      store.setItem(LS, JSON.stringify(s));
    } catch (e){}
  }
  function rpc(name, body){
    if (!window.KronosDB || !window.KronosDB.rpc) return Promise.resolve({ ok: false, offline: true });
    return window.KronosDB.rpc(name, body);
  }
  function say(msg, sub){
    var box = document.getElementById('toast');
    var main = document.getElementById('toastMsg');
    var s = document.getElementById('toastSub');
    if (!box || !main) return;
    if (main.childNodes.length) main.childNodes[0].nodeValue = msg; else main.textContent = msg;
    if (s) s.textContent = sub || '';
    box.classList.add('on');
    clearTimeout(say._t);
    say._t = setTimeout(function(){ box.classList.remove('on'); }, 3800);
  }
  function openModal(id){
    var m = document.getElementById(id);
    if (!m) return;
    m.classList.add('on');
    m.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }
  function closeModal(id){
    var m = document.getElementById(id);
    if (!m) return;
    m.classList.remove('on');
    m.setAttribute('aria-hidden', 'true');
    if (!document.querySelector('.pmodal.on')) document.body.style.overflow = '';
  }

  /* ---------- 개인정보처리방침 ---------- */
  window.openPrivacy = function(){ openModal('privacyModal'); };
  document.addEventListener('click', function(e){
    var open = e.target.closest && e.target.closest('[data-privacy-open]');
    if (open){ e.preventDefault(); openModal('privacyModal'); return; }
    var close = e.target.closest && e.target.closest('[data-privacy-close]');
    if (close){ e.preventDefault(); closeModal('privacyModal'); return; }
    var fclose = e.target.closest && e.target.closest('[data-findpw-close]');
    if (fclose){ e.preventDefault(); closeModal('findPwModal'); return; }
    var modal = e.target.classList && e.target.classList.contains('pmodal') ? e.target : null;
    if (modal){ closeModal(modal.id); }
  });
  document.addEventListener('keydown', function(e){
    if (e.key !== 'Escape') return;
    ['privacyModal', 'findPwModal', 'admResetModal'].forEach(function(id){
      var m = document.getElementById(id);
      if (m && m.classList.contains('on')) closeModal(id);
    });
  });

  /* ---------- 비밀번호 찾기 (관리자 초기화 요청) ---------- */
  window.openFindPw = function(){
    var err = q('#fpErr'); if (err) err.textContent = '';
    openModal('findPwModal');
    setTimeout(function(){ var el = q('#fpId'); if (el) el.focus(); }, 150);
  };
  var fpSend = q('#fpSend');
  if (fpSend) fpSend.addEventListener('click', function(){
    var id = val('#fpId').trim();
    var err = q('#fpErr');
    if (!id){ if (err) err.textContent = '휴대폰 번호 또는 이메일을 입력해 주세요'; return; }
    fpSend.disabled = true;
    fpSend.textContent = '접수 중…';
    rpc('kronos_member_reset_request', { p_id: id, p_name: val('#fpName').trim() }).then(function(r){
      fpSend.disabled = false;
      fpSend.textContent = '초기화 요청';
      var d = (r && r.data) || {};
      if (r && r.ok && d.ok){
        closeModal('findPwModal');
        q('#fpId').value = '';
        q('#fpName').value = '';
        say('초기화 요청이 접수되었습니다', '운영팀이 본인 확인 후 임시 비밀번호를 안내드립니다');
        return;
      }
      if (r && r.offline){ if (err) err.textContent = '지금은 서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.'; return; }
      if (err) err.textContent = '요청을 접수하지 못했습니다. 잠시 후 다시 시도해 주세요.';
    }).catch(function(){
      fpSend.disabled = false;
      fpSend.textContent = '초기화 요청';
      if (err) err.textContent = '요청을 접수하지 못했습니다. 잠시 후 다시 시도해 주세요.';
    });
  });

  /* ---------- 마이페이지: 비밀번호 변경 ---------- */
  var pwBtn = q('#mpPwBtn'), pwForm = q('#mpPwForm'), pwCancel = q('#mpPwCancel');
  if (pwBtn && pwForm) pwBtn.addEventListener('click', function(){
    pwForm.hidden = !pwForm.hidden;
    var wd = q('#mpWdBox'); if (wd) wd.hidden = true;
    var err = q('#mpPwErr'); if (err) err.textContent = '';
    if (!pwForm.hidden){ setTimeout(function(){ var el = q('#mpPwCur'); if (el) el.focus(); }, 120); }
  });
  if (pwCancel) pwCancel.addEventListener('click', function(){
    if (pwForm){ pwForm.hidden = true; pwForm.reset(); }
    var err = q('#mpPwErr'); if (err) err.textContent = '';
  });
  var pwSave = q('#mpPwSave');
  if (pwSave) pwSave.addEventListener('click', function(){
    var s = readS();
    var err = q('#mpPwErr');
    var put = function(m){ if (err) err.textContent = m; };
    if (!s || !s.hash){ put('로그인이 필요합니다. 다시 로그인해 주세요.'); return; }
    var cur = val('#mpPwCur'), n1 = val('#mpPwNew'), n2 = val('#mpPwNew2');
    if (!cur){ put('현재 비밀번호를 입력해 주세요'); return; }
    if (n1.length < 8){ put('새 비밀번호를 8자 이상으로 입력해 주세요'); return; }
    if (n1 !== n2){ put('새 비밀번호가 일치하지 않습니다'); return; }
    if (n1 === cur){ put('지금 쓰는 비밀번호와 다른 비밀번호를 입력해 주세요'); return; }
    put('');
    pwSave.disabled = true;
    pwSave.textContent = '변경 중…';
    var phone = String(s.phone || s.id || '').replace(/[^0-9]/g, '');
    /* 현재 비밀번호를 그대로 보내 본인 확인 + bcrypt 저장(서버) */
    rpc('kronos_member_change_password', { p_phone: phone, p_hash: cur, p_new_password: n1 }).then(function(r){
      pwSave.disabled = false;
      pwSave.textContent = '비밀번호 저장';
      var d = (r && r.data) || {};
      if (r && r.ok && d.ok){
        s.hash = String(d.token || s.hash);
        writeS(s);
        if (pwForm){ pwForm.hidden = true; pwForm.reset(); }
        say('비밀번호를 변경했습니다', '다른 기기의 로그인은 모두 해제되었습니다');
        return;
      }
      if (r && r.offline){ put('지금은 서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.'); return; }
      if (d.error === 'NOT_FOUND'){ put('현재 비밀번호가 올바르지 않습니다'); return; }
      if (d.error === 'TOO_SHORT'){ put('새 비밀번호를 8자 이상으로 입력해 주세요'); return; }
      if (d.error === 'TOO_LONG'){ put('새 비밀번호는 72자 이하로 입력해 주세요'); return; }
      if (d.error === 'PHONE'){ put('휴대폰 번호와 같은 비밀번호는 사용할 수 없어요'); return; }
      if (d.error === 'RESERVED'){ put('사용할 수 없는 비밀번호 형식입니다'); return; }
      if (d.error === 'SAME_AS_OLD'){ put('지금 쓰는 비밀번호와 다른 비밀번호를 입력해 주세요'); return; }
      put('비밀번호를 변경하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    }).catch(function(){
      pwSave.disabled = false;
      pwSave.textContent = '비밀번호 저장';
      put('비밀번호를 변경하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    });
  });

  /* ---------- 마이페이지: 회원 탈퇴 ---------- */
  var wdBtn = q('#mpWithdrawBtn'), wdBox = q('#mpWdBox'), wdCancel = q('#mpWdCancel');
  if (wdBtn && wdBox) wdBtn.addEventListener('click', function(){
    wdBox.hidden = !wdBox.hidden;
    if (pwForm) pwForm.hidden = true;
    var err = q('#mpWdErr'); if (err) err.textContent = '';
    if (!wdBox.hidden) setTimeout(function(){ var el = q('#mpWdPw'); if (el) el.focus(); }, 120);
  });
  if (wdCancel) wdCancel.addEventListener('click', function(){
    if (wdBox){ wdBox.hidden = true; }
    var a = q('#mpWdAgree'); if (a) a.checked = false;
    var p = q('#mpWdPw'); if (p) p.value = '';
    var err = q('#mpWdErr'); if (err) err.textContent = '';
  });
  var wdGo = q('#mpWdGo');
  if (wdGo) wdGo.addEventListener('click', function(){
    var s = readS();
    var err = q('#mpWdErr');
    var put = function(m){ if (err) err.textContent = m; };
    if (!s || !s.hash){ put('로그인이 필요합니다. 다시 로그인해 주세요.'); return; }
    var pw = val('#mpWdPw');
    var agreed = q('#mpWdAgree');
    if (!pw){ put('비밀번호를 입력해 주세요'); return; }
    if (!agreed || !agreed.checked){ put('탈퇴 안내를 확인하고 동의에 체크해 주세요'); return; }
    put('');
    wdGo.disabled = true;
    wdGo.textContent = '처리 중…';
    var phone = String(s.phone || s.id || '').replace(/[^0-9]/g, '');
    rpc('kronos_member_withdraw', { p_phone: phone, p_hash: pw, p_reason: 'self' }).then(function(r){
      wdGo.disabled = false;
      wdGo.textContent = '탈퇴 처리';
      var d = (r && r.data) || {};
      if (r && r.ok && d.ok){
        try { localStorage.removeItem('kronos_session_v1'); } catch (e){}
        try { sessionStorage.removeItem('kronos_session_v1'); } catch (e){}
        try { localStorage.removeItem('kronos_member_v1'); } catch (e){}
        if (wdBox) wdBox.hidden = true;
        say('회원 탈퇴가 완료되었습니다', '개인정보가 파기되었습니다. 그동안 이용해 주셔서 감사합니다');
        setTimeout(function(){ location.reload(); }, 1400);
        return;
      }
      if (r && r.offline){ put('지금은 서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.'); return; }
      if (d.error === 'NOT_FOUND'){ put('비밀번호가 올바르지 않습니다'); return; }
      put('탈퇴 처리에 실패했습니다. 잠시 후 다시 시도해 주세요.');
    }).catch(function(){
      wdGo.disabled = false;
      wdGo.textContent = '탈퇴 처리';
      put('탈퇴 처리에 실패했습니다. 잠시 후 다시 시도해 주세요.');
    });
  });

  /* ---------- 관리자: 회원 비밀번호 초기화 ---------- */
  function buildResetModal(){
    if (document.getElementById('admResetModal')) return;
    var d = document.createElement('div');
    d.className = 'pmodal';
    d.id = 'admResetModal';
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-modal', 'true');
    d.setAttribute('aria-hidden', 'true');
    d.innerHTML =
      '<div class="pmodal__panel pmodal__panel--sm">' +
        '<div class="pmodal__hd"><b>회원 비밀번호 초기화</b>' +
          '<button type="button" class="pmodal__x" data-admreset-close aria-label="닫기">✕</button></div>' +
        '<div class="pmodal__bd">' +
          '<p>회원의 휴대폰 번호를 넣으면 <b>임시 비밀번호</b>를 만들어 화면에 한 번만 보여 줍니다. ' +
          '임시 비밀번호는 회원에게 직접 안내해 주세요(회원은 로그인 후 [비밀번호 변경]에서 바꿀 수 습니다).</p>' +
          '<label class="mp-field"><span>회원 휴대폰 번호</span>' +
            '<input id="admResetPhone" type="tel" inputmode="numeric" placeholder="010-0000-0000" /></label>' +
          '<p class="err" id="admResetErr"></p>' +
          '<div id="admResetOut" hidden style="margin:10px 0 0;padding:12px 14px;border-radius:10px;background:#F2F7EE;border:1px solid #D6E6C9">' +
            '<div style="font-size:12px;font-size:calc(12px * var(--fs-scale, 1));color:#4A5A75">임시 비밀번호 (한 번만 표시)</div>' +
            '<div id="admResetTempPw" style="font-size:22px;font-size:calc(22px * var(--fs-scale, 1));font-weight:800;letter-spacing:.12em;color:#1B2739;margin:4px 0 2px"></div>' +
            '<div id="admResetWho" style="font-size:12px;font-size:calc(12px * var(--fs-scale, 1));color:#4A5A75"></div>' +
          '</div>' +
          '<h4 style="margin:18px 0 6px;font-size:12.5px;font-size:calc(12.5px * var(--fs-scale, 1));color:#0E1B2E">최근 초기화 요청</h4>' +
          '<div id="admResetReq" style="font-size:12.4px;font-size:calc(12.4px * var(--fs-scale, 1));line-height:1.8;color:#33405A">—</div>' +
        '</div>' +
        '<div class="pmodal__ft">' +
          '<button type="button" class="pmodal__ok" id="admResetGo">임시 비밀번호 발급</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(d);
    d.addEventListener('click', function(e){
      if (e.target === d) closeModal('admResetModal');
      if (e.target.closest && e.target.closest('[data-admreset-close]')) closeModal('admResetModal');
    });
  }
  function loadResetRequests(){
    var box = q('#admResetReq');
    if (!box) return;
    var secret = window.KronosDB && window.KronosDB.adminSecret ? window.KronosDB.adminSecret() : '';
    rpc('kronos_admin_list_reset_requests', { p_password: secret }).then(function(r){
      var d = (r && r.data) || {};
      if (!(r && r.ok && d.ok)) { box.textContent = '요청 목록을 불러오지 못했습니다.'; return; }
      var list = (d.requests || []).filter(function(x){ return x.status === 'pending'; });
      if (!list.length){ box.textContent = '대기 중인 요청이 없습니다.'; return; }
      box.innerHTML = list.map(function(x){
        var pod = x.created_at ? String(x.created_at).slice(0, 16).replace('T', ' ') : '';
        return '<div style="padding:6px 0;border-bottom:1px solid #EEF1F6">' +
          '<b>' + (x.member_name || x.name || '—') + '</b> · ' + (x.phone || '') +
          '<div style="font-size:11.5px;font-size:calc(11.5px * var(--fs-scale, 1));color:#7A879C">' + pod + ' · ' + (x.member_exists ? '가입 회원' : '확인 필요') + '</div></div>';
      }).join('');
    }).catch(function(){ box.textContent = '요청 목록을 불러오지 못했습니다.'; });
  }
  var resetBtn = document.getElementById('admResetPw');
  if (resetBtn) resetBtn.addEventListener('click', function(){
    buildResetModal();
    var err = q('#admResetErr'); if (err) err.textContent = '';
    var out = q('#admResetOut'); if (out) out.hidden = true;
    openModal('admResetModal');
    loadResetRequests();
    setTimeout(function(){ var el = q('#admResetPhone'); if (el) el.focus(); }, 150);
  });
  document.addEventListener('click', function(e){
    var go = e.target.closest && e.target.closest('#admResetGo');
    if (!go) return;
    var err = q('#admResetErr');
    var phone = String(val('#admResetPhone')).replace(/[^0-9]/g, '');
    var secret = window.KronosDB && window.KronosDB.adminSecret ? window.KronosDB.adminSecret() : '';
    if (phone.length < 10){ if (err) err.textContent = '휴대폰 번호를 정확히 입력해 주세요'; return; }
    if (err) err.textContent = '';
    go.disabled = true;
    go.textContent = '발급 중…';
    rpc('kronos_admin_reset_member_password', { p_password: secret, p_phone: phone }).then(function(r){
      go.disabled = false;
      go.textContent = '임시 비밀번호 발급';
      var d = (r && r.data) || {};
      if (r && r.ok && d.ok){
        var out = q('#admResetOut'), pw = q('#admResetTempPw'), who = q('#admResetWho');
        if (out) out.hidden = false;
        if (pw) pw.textContent = d.temp_password || '';
        if (who) who.textContent = (d.name || '회원') + ' · ' + (d.phone || phone) + ' · 이 화면을 닫으면 다시 볼 수 없습니다';
        loadResetRequests();
        return;
      }
      if (d.error === 'NOT_FOUND'){ if (err) err.textContent = '탈퇴했거나 없는 회원입니다'; return; }
      if (d.error === 'DENIED'){ if (err) err.textContent = '관리자 권한이 필요합니다 — 다시 로그인해 주세요'; return; }
      if (err) err.textContent = '발급하지 못했습니다. 잠시 후 다시 시도해 주세요.';
    }).catch(function(){
      go.disabled = false;
      go.textContent = '임시 비밀번호 발급';
      if (err) err.textContent = '발급하지 못했습니다. 잠시 후 다시 시도해 주세요.';
    });
  });

  /* ---------- 엑셀(CSV) 다운로드 감사 기록 ----------
     개인정보가 담긴 CSV 를 내려받았을 때 관리자 감사 기록을 남깁니다. */
  function logExport(kind){
    var secret = window.KronosDB && window.KronosDB.adminSecret ? window.KronosDB.adminSecret() : '';
    if (!secret) return;
    rpc('kronos_admin_log_export', { p_password: secret, p_kind: kind, p_count: 0 }).catch(function(){});
  }
  document.addEventListener('click', function(e){
    var t = e.target.closest && e.target.closest('button, a');
    if (!t) return;
    var label = (t.textContent || '').replace(/\s+/g, ' ');
    if (!/CSV|엑셀/.test(label)) return;
    if (!document.body.classList.contains('adm-on')) return;
    if (/회원/.test(label)) logExport('members');
    else if (/접수|대회/.test(label)) logExport('entries');
    else if (/문의/.test(label)) logExport('inquiries');
    else if (/클럽|월례/.test(label)) logExport('club');
  });
})();

/* ---------- block 11 (원본 index.html 26641행) ---------- */
/* 히어로 배경 사진 좌표 정렬 — 배경 사진의 비율을 유지한 채 히어로 영역을 덮고,
   그 위의 산타 워터마크를 사진 좌표(%)로 정확히 붙입니다. */
(function(){
  var hero=document.querySelector('.hero'), fit=document.getElementById('heroFit');
  if(!hero||!fit) return;
  return;
  function run(){
    var mob = window.innerWidth <= 1080;
    var ar = mob ? 1411/2808 : 2400/1350;
    var w = hero.clientWidth, h = hero.clientHeight;
    var mw = w, mh = w/ar;
    if (mh < h){ mh = h; mw = h*ar; }
    fit.style.transform='none';
    fit.style.width = mw+'px';
    fit.style.height = mh+'px';
    fit.style.left = ((w-mw)/2)+'px';
    fit.style.top = ((h-mh)/2)+'px';
  }
  run();
  window.addEventListener('resize', run);
  window.addEventListener('load', run);
  try { new ResizeObserver(run).observe(hero); } catch(e){}
})();

/* ---------- block 12 (원본 index.html 26667행) ---------- */
/* ============================================================
   거주 지역 — 시·도 → 시·군·구 2단 선택 (2026-12-05 개편)
   · 회원가입 · 마이페이지 수정 · 대회 접수에서 같은 선택기를 씁니다.
   · 저장 값은 "대구광역시 북구"처럼 시·도 + 시·군·구 전체 이름입니다.
   · 화면에는 네이티브 <select> 대신 순백 2단 패널을 띄웁니다.
     (네이티브 select 는 값 보관용으로만 남기고 감춥니다 —
      모바일에서 첫 줄 '거주 지역 선택 (필수)' 에 파란 선택 동그라미가 찍혀
      이미 고른 것처럼 보이던 문제를 없앱니다. '시·도 전체' 항목도 없습니다.)
   · 전국대회 조편성은 이 값을 기준으로 같은 지역이 한 조에 겹치지 않게 배정합니다.
   ============================================================ */
(function(){
  'use strict';
  if (window.KXRegion) return;

  /* 시·도 → 시·군·구. 하위가 없는 곳(세종)은 빈 목록 — 1단계 클릭으로 바로 확정합니다. */
  var DATA = {
    '서울특별시': ['종로구','중구','용산구','성동구','광진구','동대문구','중랑구','성북구','강북구','도봉구','노원구','은평구','서대문구','마포구','양천구','강서구','구로구','금천구','영등포구','동작구','관악구','서초구','강남구','송파구','강동구'],
    '부산광역시': ['중구','서구','동구','영도구','부산진구','동래구','남구','북구','해운대구','사하구','금정구','강서구','연제구','수영구','사상구','기장군'],
    '대구광역시': ['중구','동구','서구','남구','북구','수성구','달서구','달성군','군위군'],
    '인천광역시': ['중구','동구','미추홀구','연수구','남동구','부평구','계양구','서구','강화군','옹진군'],
    '광주광역시': ['동구','서구','남구','북구','광산구'],
    '대전광역시': ['동구','중구','서구','유성구','대덕구'],
    '울산광역시': ['중구','남구','동구','북구','울주군'],
    '세종특별자치시': [],
    '경기도': ['수원시','고양시','용인시','성남시','부천시','화성시','안산시','남양주시','안양시','평택시','시흥시','파주시','의정부시','김포시','광주시','광명시','군포시','하남시','오산시','이천시','안성시','양주시','구리시','포천시','여주시','동두천시','과천시','가평군','양평군','연천군'],
    '강원특별자치도': ['춘천시','원주시','강릉시','동해시','태백시','속초시','삼척시','홍천군','횡성군','영월군','평창군','정선군','철원군','화천군','양구군','인제군','고성군','양양군'],
    '충청북도': ['청주시','충주시','제천시','보은군','옥천군','영동군','증평군','진천군','괴산군','음성군','단양군'],
    '충청남도': ['천안시','공주시','보령시','아산시','서산시','논산시','계룡시','당진시','금산군','부여군','서천군','청양군','홍성군','예산군','태안군'],
    '전북특별자치도': ['전주시','군산시','익산시','정읍시','남원시','김제시','완주군','진안군','무주군','장수군','임실군','순창군','고창군','부안군'],
    '전라남도': ['목포시','여수시','순천시','나주시','광양시','담양군','곡성군','구례군','고흥군','보성군','화순군','장흥군','강진군','해남군','영암군','무안군','함평군','영광군','장성군','완도군','진도군','신안군'],
    '경상북도': ['포항시','경주시','김천시','안동시','구미시','영주시','영천시','상주시','문경시','경산시','의성군','청송군','영양군','영덕군','청도군','고령군','성주군','칠곡군','예천군','봉화군','울진군','울릉군'],
    '경상남도': ['창원시','진주시','통영시','사천시','김해시','밀양시','거제시','양산시','의령군','함안군','창녕군','고성군','남해군','하동군','산청군','함양군','거창군','합천군'],
    '제주특별자치도': ['제주시','서귀포시']
  };
  /* 옛 표기(짧은 이름) → 표준 이름 */
  var ALIAS = {
    '서울':'서울특별시','부산':'부산광역시','대구':'대구광역시','인천':'인천광역시',
    '광주':'광주광역시','대전':'대전광역시','울산':'울산광역시','세종':'세종특별자치시',
    '경기':'경기도','강원':'강원특별자치도','강원도':'강원특별자치도',
    '충북':'충청북도','충남':'충청남도','전북':'전북특별자치도','전라북도':'전북특별자치도',
    '전남':'전라남도','경북':'경상북도','경남':'경상남도','제주':'제주특별자치도','제주도':'제주특별자치도'
  };

  var ORDER = Object.keys(DATA);
  var EMPTY = '시·도 → 시·군·구 선택 (필수)';

  function has(o, k){ return Object.prototype.hasOwnProperty.call(o, k); }
  function norm(v){ return String(v == null ? '' : v).replace(/\u00a0/g,' ').replace(/\s+/g,' ').trim(); }

  function build(){
    var out = [];
    ORDER.forEach(function(prov){
      out.push(prov);
      DATA[prov].forEach(function(g){ out.push(prov + ' ' + g); });
    });
    return out;
  }
  var ALL = build();

  /* ---------- 저장 값 해석 ---------- */
  /* "대구" · "대구 북구" · "대구광역시 북구" · "세종특별자치시 세종시" 어느 쪽이 와도 표준 값으로. */
  function resolve(value){
    var v = norm(value);
    if (!v) return '';
    if (ALL.indexOf(v) >= 0) return v;
    if (ALIAS[v] && ALL.indexOf(ALIAS[v]) >= 0) return ALIAS[v];
    var parts = v.split(' ');
    var head = parts.shift();
    var prov = ALIAS[head] || head;
    if (!has(DATA, prov)) return '';
    var rest = parts.join(' ');
    if (!rest) return ALL.indexOf(prov) >= 0 ? prov : '';
    /* 하위가 없는 시·도(세종) — "세종특별자치시 세종시" 같은 옛 값은 시·도 이름만 */
    if (!DATA[prov].length) return prov;
    var cand = prov + ' ' + rest;
    if (ALL.indexOf(cand) >= 0) return cand;
    /* "대구 수성" · "경기 수원" 같은 줄인 표기 */
    var hit = DATA[prov].filter(function(g){ return g.indexOf(rest) === 0 || rest.indexOf(g) === 0; })[0];
    if (hit) return prov + ' ' + hit;
    return prov;
  }

  /* 값에서 시·도만 */
  function provOf(v){
    v = norm(v);
    if (!v) return '';
    if (has(DATA, v)) return v;
    var head = v.split(' ')[0];
    var p = ALIAS[head] || head;
    return has(DATA, p) ? p : '';
  }

  /* 시·도만 뽑기 — 같은 지역 판정의 넓은 기준 */
  function province(value){
    var v = norm(value);
    if (!v) return '';
    if (has(DATA, v)) return v;
    var p = v.split(' ')[0];
    return ALIAS[p] || p;
  }

  /* ---------- 스타일 (한 번만 주입 · 양 사이트 공통) ---------- */
  var CSS = [
    '.kxrg,.kxrg-btn{--kxrg-fs:var(--fs-scale,var(--kppgf-fs,1))}',
    'select.kxrg-native{position:absolute!important;width:1px!important;height:1px!important;margin:-1px!important;padding:0!important;border:0!important;overflow:hidden!important;clip:rect(0 0 0 0)!important;clip-path:inset(50%)!important;white-space:nowrap!important;opacity:0!important;pointer-events:none!important;-webkit-appearance:none!important;appearance:none!important;background:none!important}',
    '.kxrg-btn{display:flex;align-items:center;gap:9px;width:100%;min-height:46px;padding:10px 13px;border:1px solid #C9D4E2;border-radius:11px;background:#FFFFFF;color:var(--ink,#0D1B2A);font-family:var(--sans,inherit);font-size:calc(13.6px * var(--kxrg-fs, 1));line-height:1.35;text-align:left;cursor:pointer;transition:border-color .18s,box-shadow .18s,background .18s;-webkit-tap-highlight-color:transparent}',
    '.kxrg-btn:hover{border-color:var(--gold,#C8AE7D)}',
    '.kxrg-btn:active{transform:translateY(1px)}',
    '.kxrg-btn:focus-visible{outline:none;border-color:var(--gold,#C8AE7D);box-shadow:0 0 0 3px rgba(200,174,125,.22)}',
    '.kxrg-btn__txt{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700;letter-spacing:-.01em}',
    '.kxrg-btn__txt.is-empty{font-weight:500;color:#8794A6}',
    '.kxrg-btn__ar{flex:none;color:#95A2B4;transition:color .18s}',
    '.kxrg-btn.has-value .kxrg-btn__ar{color:var(--ink,#0D1B2A)}',
    '.auth-body .field .kxrg-btn{padding:11px 13px;border-radius:10px;font-size:calc(13px * var(--kxrg-fs, 1))}',
    '.mp-field .kxrg-btn{padding:10px 12px;border-radius:9px;font-size:calc(12.5px * var(--kxrg-fs, 1))}',
    '.entry-region .kxrg-btn{border-color:rgba(13,27,42,.14);border-radius:10px;padding:10px 12px;font-size:calc(12.8px * var(--kxrg-fs, 1))}',
    '.field.bad .kxrg-btn,.mp-field.bad .kxrg-btn{border-color:#FECACA;background:#FEF2F2}',
    '.entry-region.is-miss .kxrg-btn{border-color:#E7A79B;background:#FEF6F4}',
    '.kxrg{position:fixed;inset:0;z-index:3000;visibility:hidden;opacity:0;pointer-events:none;transition:opacity .2s,visibility 0s .24s}',
    '.kxrg.on{visibility:visible;opacity:1;pointer-events:auto;transition:opacity .2s}',
    '.kxrg__scrim{position:absolute;inset:0;background:rgba(7,17,27,.55);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}',
    '.kxrg__panel{position:absolute;left:50%;bottom:0;width:min(560px,100%);max-height:92vh;display:flex;flex-direction:column;overflow:hidden;background:#FFFFFF;border-radius:22px 22px 0 0;box-shadow:0 -28px 70px -30px rgba(0,0,0,.5);transform:translate(-50%,16px);transition:transform .26s cubic-bezier(.2,.9,.3,1);padding-bottom:env(safe-area-inset-bottom)}',
    '.kxrg.on .kxrg__panel{transform:translate(-50%,0)}',
    '.kxrg__grab{flex:none;width:44px;height:4px;border-radius:999px;background:#E4E9F1;margin:9px auto 0}',
    '.kxrg__hd{flex:none;display:flex;align-items:center;gap:8px;padding:11px 14px;border-bottom:1px solid #EFF2F7}',
    '.kxrg__back,.kxrg__x{flex:none;display:inline-flex;align-items:center;justify-content:center;gap:3px;height:38px;padding:0 11px;border:1px solid #E1E7EF;border-radius:10px;background:#F7F9FC;color:#334155;font-family:inherit;font-size:calc(12.4px * var(--kxrg-fs, 1));font-weight:800;cursor:pointer;transition:border-color .16s,color .16s}',
    '.kxrg__back[hidden]{display:none!important}',
    '.kxrg__back:hover,.kxrg__x:hover{border-color:var(--gold,#C8AE7D);color:#7A5F1E}',
    '.kxrg__x{background:#FFFFFF}',
    '.kxrg__ttl{flex:1;min-width:0}',
    '.kxrg__ttl b{display:block;font-family:var(--serif,var(--sans,inherit));font-size:calc(16.5px * var(--kxrg-fs, 1));font-weight:800;letter-spacing:-.01em;color:#0D1B2A;line-height:1.28;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.kxrg__ttl span{display:block;margin-top:2px;font-size:calc(11.4px * var(--kxrg-fs, 1));color:#6B7789;line-height:1.4}',
    '.kxrg__body{flex:1;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:13px 14px 20px}',
    '.kxrg__grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}',
    '.kxrg__grid[hidden]{display:none!important}',
    '.kxrg__opt{display:flex;align-items:center;justify-content:center;min-height:50px;padding:9px 6px;border:1.5px solid #DFE6F0;border-radius:12px;background:#FFFFFF;color:#16283D;font-family:inherit;font-size:calc(14.6px * var(--kxrg-fs, 1));font-weight:700;letter-spacing:-.01em;line-height:1.25;text-align:center;cursor:pointer;transition:border-color .15s,background .15s,transform .12s;-webkit-tap-highlight-color:transparent}',
    '.kxrg__opt:hover{border-color:var(--gold,#C8AE7D);background:#FFFCF3}',
    '.kxrg__opt:active{transform:scale(.985)}',
    '.kxrg__opt:focus-visible{outline:none;border-color:var(--gold,#C8AE7D);box-shadow:0 0 0 3px rgba(200,174,125,.24)}',
    '.kxrg__opt.is-cur{border-color:var(--gold,#C8AE7D);background:#FFFBF0}',
    '.kxrg__opt.is-on{background:var(--navy,var(--forest,#0D1B2A));border-color:var(--navy,var(--forest,#0D1B2A));color:#FFFFFF}',
    '@media (min-width:721px){',
    '  .kxrg__grab{display:none}',
    '  .kxrg__panel{top:50%;bottom:auto;width:min(600px,calc(100vw - 40px));max-height:86vh;border-radius:20px;transform:translate(-50%,calc(-50% + 12px));box-shadow:0 40px 90px -40px rgba(0,0,0,.55)}',
    '  .kxrg.on .kxrg__panel{transform:translate(-50%,-50%)}',
    '  .kxrg__grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}',
    '  .kxrg__opt{min-height:52px;font-size:calc(15px * var(--kxrg-fs, 1))}',
    '}'
  ].join('\n');

  function injectCSS(){
    if (document.getElementById('kxrg-style')) return;
    var st = document.createElement('style');
    st.id = 'kxrg-style';
    st.appendChild(document.createTextNode(CSS));
    (document.head || document.documentElement).appendChild(st);
  }

  /* ---------- 화면(버튼 + 2단 패널) 만들기 ---------- */
  function panelHTML(){
    return '<div class="kxrg__scrim" data-kxrg-close></div>' +
      '<div class="kxrg__panel" role="dialog" aria-modal="true" aria-label="거주 지역 선택">' +
        '<div class="kxrg__grab" aria-hidden="true"></div>' +
        '<div class="kxrg__hd">' +
          '<button type="button" class="kxrg__back" data-kxrg-back hidden><span aria-hidden="true">‹</span>시·도</button>' +
          '<div class="kxrg__ttl"><b></b><span></span></div>' +
          '<button type="button" class="kxrg__x" data-kxrg-close>닫기</button>' +
        '</div>' +
        '<div class="kxrg__body">' +
          '<div class="kxrg__grid kxrg__grid--prov"></div>' +
          '<div class="kxrg__grid kxrg__grid--dist" hidden></div>' +
        '</div>' +
      '</div>';
  }

  function buildUI(sel){
    if (sel.__kxrg) return;
    injectCSS();

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'kxrg-btn';
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '<span class="kxrg-btn__txt is-empty"></span>' +
      '<svg class="kxrg-btn__ar" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
    sel.parentNode.insertBefore(btn, sel.nextSibling);

    sel.classList.add('kxrg-native');
    sel.setAttribute('aria-hidden', 'true');
    sel.setAttribute('tabindex', '-1');

    var root = document.createElement('div');
    root.className = 'kxrg';
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML = panelHTML();
    document.body.appendChild(root);

    var st = sel.__kxrg = {
      btn: btn, root: root,
      ttl: root.querySelector('.kxrg__ttl b'),
      sub: root.querySelector('.kxrg__ttl span'),
      back: root.querySelector('[data-kxrg-back]'),
      body: root.querySelector('.kxrg__body'),
      provGrid: root.querySelector('.kxrg__grid--prov'),
      distGrid: root.querySelector('.kxrg__grid--dist'),
      prov: '', open: false, prevOverflow: ''
    };

    btn.addEventListener('click', function(){ open(sel); });
    Array.prototype.forEach.call(root.querySelectorAll('[data-kxrg-close]'), function(b){
      b.addEventListener('click', function(){ close(sel); });
    });
    st.back.addEventListener('click', function(){ showProv(sel); });

    st.provGrid.addEventListener('click', function(e){
      var b = e.target && e.target.closest ? e.target.closest('[data-kxrg-prov]') : null;
      if (!b) return;
      var prov = b.getAttribute('data-kxrg-prov');
      if (!has(DATA, prov)) return;
      /* 세종특별자치시처럼 하위 시·군·구가 없는 곳은 1단계 클릭으로 확정 */
      if (!DATA[prov].length){ commit(sel, prov); return; }
      showDist(sel, prov);
    });
    st.distGrid.addEventListener('click', function(e){
      var b = e.target && e.target.closest ? e.target.closest('[data-kxrg-dist]') : null;
      if (!b) return;
      commit(sel, st.prov + ' ' + b.getAttribute('data-kxrg-dist'));
    });

    root.addEventListener('keydown', function(e){
      var k = e.key, code = e.keyCode;
      if (k === 'Escape' || code === 27){
        /* 뒤에 열린 로그인·접수 모달까지 같이 닫히지 않게 여기서 멈춥니다. */
        e.preventDefault(); e.stopPropagation();
        close(sel); return;
      }
      if (k !== 'Tab' && code !== 9) return;
      var list = root.querySelectorAll('.kxrg__opt, .kxrg__back:not([hidden]), .kxrg__x');
      if (!list.length) return;
      var first = list[0], last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first){ e.preventDefault(); try{ last.focus(); }catch(err){} }
      else if (!e.shiftKey && document.activeElement === last){ e.preventDefault(); try{ first.focus(); }catch(err){} }
    });

    /* 값이 밖에서 바뀌면(폼 초기화·코드 대입) 화면 글자도 따라갑니다. */
    sel.addEventListener('change', function(){ paint(sel); });
    if (sel.form){
      sel.form.addEventListener('reset', function(){ setTimeout(function(){ paint(sel); }, 0); });
    }
    /* 감춘 select 로 focus() 가 오면(필수 입력 오류 안내 등) 화면 버튼으로 넘깁니다. */
    sel.addEventListener('focus', function(){
      if (document.activeElement === sel){ try{ btn.focus({preventScroll:true}); }catch(err){ try{ btn.focus(); }catch(err2){} } }
    });
  }

  function paint(sel){
    var st = sel.__kxrg; if (!st) return;
    var v = norm(sel.value);
    var t = st.btn.querySelector('.kxrg-btn__txt');
    if (t){
      t.textContent = v || EMPTY;
      t.classList.toggle('is-empty', !v);
    }
    st.btn.classList.toggle('has-value', !!v);
    st.btn.setAttribute('aria-label', v ? ('거주 지역 ' + v + ' · 눌러서 변경') : '거주 지역 선택 (필수)');
  }

  /* ---------- 1단계 : 시·도 ---------- */
  function showProv(sel){
    var st = sel.__kxrg; if (!st) return;
    st.prov = '';
    st.ttl.textContent = '거주 지역 선택';
    st.sub.textContent = '시·도를 먼저 눌러 주세요';
    st.back.hidden = true;
    st.distGrid.hidden = true;
    st.provGrid.hidden = false;

    if (st.provGrid.getAttribute('data-built') !== '1'){
      var html = [];
      ORDER.forEach(function(prov){
        html.push('<button type="button" class="kxrg__opt" data-kxrg-prov="' + prov + '">' + prov + '</button>');
      });
      st.provGrid.innerHTML = html.join('');
      st.provGrid.setAttribute('data-built', '1');
    }
    var cur = provOf(norm(sel.value));
    Array.prototype.forEach.call(st.provGrid.children, function(b){
      b.classList.toggle('is-cur', !!cur && b.getAttribute('data-kxrg-prov') === cur);
    });
    st.body.scrollTop = 0;
  }

  /* ---------- 2단계 : 시·군·구 ---------- */
  function showDist(sel, prov){
    var st = sel.__kxrg; if (!st) return;
    st.prov = prov;
    st.ttl.textContent = prov;
    st.sub.textContent = DATA[prov].length + '곳 중 하나를 눌러 주세요';
    st.back.hidden = false;
    st.provGrid.hidden = true;
    st.distGrid.hidden = false;

    var cur = norm(sel.value);
    st.distGrid.innerHTML = DATA[prov].map(function(g){
      var v = prov + ' ' + g;
      return '<button type="button" class="kxrg__opt' + (cur === v ? ' is-on' : '') + '" data-kxrg-dist="' + g + '">' + g + '</button>';
    }).join('');
    st.body.scrollTop = 0;
  }

  /* ---------- 열기 / 닫기 / 확정 ---------- */
  function open(sel){
    var st = sel && sel.__kxrg;
    if (!st || st.open) return;
    st.open = true;
    st.prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    st.btn.setAttribute('aria-expanded', 'true');
    st.root.classList.add('on');
    st.root.setAttribute('aria-hidden', 'false');

    var v = norm(sel.value);
    var p = provOf(v);
    if (p && DATA[p] && DATA[p].length) showDist(sel, p);
    else showProv(sel);

    setTimeout(function(){
      var t = st.distGrid.querySelector('.is-on') || st.provGrid.querySelector('.is-cur');
      if (!t) t = st.root.querySelector('.kxrg__grid:not([hidden]) .kxrg__opt');
      if (!t) t = st.back;
      if (t){ try{ t.focus({preventScroll:true}); }catch(e){ try{ t.focus(); }catch(e2){} } }
    }, 60);
  }

  function close(sel){
    var st = sel && sel.__kxrg;
    if (!st || !st.open) return;
    st.open = false;
    st.root.classList.remove('on');
    st.root.setAttribute('aria-hidden', 'true');
    st.btn.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = st.prevOverflow || '';
    st.prevOverflow = '';
    try{ st.btn.focus({preventScroll:true}); }catch(e){ try{ st.btn.focus(); }catch(e2){} }
  }

  function clearError(sel){
    if (!sel.closest) return;
    var f = sel.closest('.field'); if (f) f.classList.remove('bad');
    var m = sel.closest('.mp-field'); if (m) m.classList.remove('bad');
    var r = sel.closest('.entry-region'); if (r) r.classList.remove('is-miss');
  }

  function commit(sel, value){
    var picked = value && ALL.indexOf(value) >= 0 ? value : '';
    sel.value = picked;
    paint(sel);
    clearError(sel);
    close(sel);
    try{ sel.dispatchEvent(new Event('change', { bubbles: true })); }
    catch(e){
      var ev = document.createEvent('HTMLEvents');
      ev.initEvent('change', true, true);
      sel.dispatchEvent(ev);
    }
  }

  /* ---------- 공개 API ---------- */
  function fill(sel, current){
    if (!sel) return;
    if (sel.dataset.kxRegionV !== '2'){
      sel.dataset.kxRegionV = '2';
      var html = ['<option value="">' + EMPTY + '</option>'];
      ORDER.forEach(function(prov){
        /* 옛 값(시·도만 저장된 경우) 호환용 — 화면에는 보이지 않습니다. */
        html.push('<option value="' + prov + '">' + prov + '</option>');
        DATA[prov].forEach(function(g){
          html.push('<option value="' + prov + ' ' + g + '">' + prov + ' ' + g + '</option>');
        });
      });
      sel.innerHTML = html.join('');
    }
    buildUI(sel);
    if (current !== undefined) set(sel, current); else paint(sel);
  }

  function set(sel, value){
    if (!sel) return '';
    sel.value = resolve(value);
    paint(sel);
    return sel.value;
  }

  function ready(fn){
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  }
  ready(function(){
    Array.prototype.forEach.call(document.querySelectorAll('select[data-kx-region]'), function(sel){ fill(sel); });
  });

  window.KXRegion = { data: DATA, all: ALL, fill: fill, set: set, province: province, norm: norm, resolve: resolve, open: open };
})();

/* ---------- block 13 (원본 index.html 27074행) ---------- */
/* ===== KRONOS 3-SECTION UI ===== */
/* ============================ KRONOS 3-SECTION UI (2026-12-04) ============================
   #notice · #tournaments · #records 전면 개편 — 순수 HTML/CSS/SVG 창작 UI
   - 기존 기능(대회 접수 폼·참가 취소·조편성 공지·명예의 전당 기록/인증서·기록 등록)은
     원래 DOM 을 그대로 옮겨 쓰기만 하고, 화면만 새로 그립니다.
   - 실서버 반영 없음(시안).
   ========================================================================================= */
(function(){
  'use strict';

  var $ = function(s, c){ return (c || document).querySelector(s); };
  var $$ = function(s, c){ return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
      return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c];
    });
  }
  function pad2(n){ return (n < 10 ? '0' : '') + n; }
  function ymd(d){ return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function parseDate(v){
    var s = String(v || '').trim();
    var m = /^(\d{4})[.\-\/]?(\d{1,2})[.\-\/]?(\d{1,2})/.exec(s);
    if (!m) return null;
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return isNaN(d.getTime()) ? null : d;
  }
  function normDate(v){
    var d = parseDate(v);
    return d ? ymd(d) : '';
  }
  function today0(){ var n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); }
  function daysFromToday(iso){
    var d = parseDate(iso);
    if (!d) return 99999;
    return Math.round((today0().getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86400000);
  }
  function md(iso){ var d = parseDate(iso); return d ? (d.getMonth() + 1) + '.' + pad2(d.getDate()) : ''; }
  function fullDate(iso){
    var d = parseDate(iso);
    if (!d) return '';
    var dow = ['일','월','화','수','목','금','토'][d.getDay()];
    return d.getFullYear() + '. ' + (d.getMonth() + 1) + '. ' + d.getDate() + '.(' + dow + ')';
  }
  function readJSON(store, key){ try { var v = store.getItem(key); return v ? JSON.parse(v) : null; } catch (e){ return null; } }
  function sessionNow(){ return readJSON(localStorage, 'kronos_session_v1') || readJSON(sessionStorage, 'kronos_session_v1'); }
  function isLogged(){ return !!sessionNow(); }
  function myName(){
    var s = sessionNow();
    return (s && (s.name || s.nick)) ? String(s.name || s.nick) : '회원';
  }

  var ICO = (function(){
    function u(name){ return '<svg class="krx-ico" viewBox="0 0 48 48" aria-hidden="true"><use href="#kico-' + name + '"/></svg>'; }
    return {
      notice: u('megaphone'),
      tour: u('flag'),
      apply: u('checklist'),
      lookup: u('trophy'),
      calendar: u('calendar'),
      chart: u('chart'),
      target: u('star'),
      trophy: u('trophy'),
      medal: u('medal-gold'),
      bell: u('bell'),
      flag: u('flag'),
      cup: u('cup'),
      info: u('info'),
      check: u('shield')
    };
  })();

  /* ==================================================================
     1) 공지사항 데이터
     - [대회] / [일반] 분류 · 상단 고정 · N 배지(7일 이내)
     - 대회 본부가 공개한 조편성·순위표 공지(#grouping)는 [대회]로 자동 합류
     ================================================================== */
  var NOTICES = [
    { id:'n01', cat:'tour', pinDate:true, date:'2026-12-04', title:'제1회 KPPGF × KRONOS 전국 파크골프 선수권대회 참가 접수 안내',
      body:'(사)대한프로파크골프연맹과 크로노스가 공동 주최하는 제1회 전국 파크골프 선수권대회 참가 접수를 시작합니다.\n\n· 대회일 : 2027. 4. 17.(토) ~ 4. 18.(일)\n· 장소 : 대구 스타디움 파크골프장\n· 접수 마감 : 2027. 3. 31.(수) 18:00\n· 참가비 : 개인전 50,000원 · 혼성전 50,000원\n\n크로노스 회원 로그인 후 [대회 참가접수 → 참가 신청]에서 접수할 수 있습니다. 접수 후 안내되는 입금 계좌로 참가비를 입금해 주세요. 시간대는 접수 순서가 아니라 본부가 무작위로 조편성해 공지합니다.' },
    { id:'n02', cat:'tour', date:'2026-12-01', title:'2027 영남일보배 전국 파크골프 페스티벌 개최 확정',
      body:'영남일보 · (사)대한프로파크골프연맹 · 크로노스가 함께하는 2027 영남일보배 전국 파크골프 페스티벌이 확정되었습니다.\n\n· 대회일 : 2027. 5. 22.(토) ~ 5. 23.(일)\n· 장소 : 경주 보문호 파크골프장\n· 접수 예정 : 2027. 4. 1.(목) ~ 4. 30.(금)\n\n세부 요강과 접수 일정은 확정되는 대로 다시 공지합니다.' },
    { id:'n03', cat:'etc', date:'2026-11-28', title:'KPPGF 공인구 1차 사전 예약 접수 안내',
      body:'KPPGF 공식 공인구 1차 사전 예약을 받습니다.\n\n· 대상 : 크로노스 공인구 3종(아이보리·딥그린·핑크)\n· 예약 기간 : 2026. 12. 1.(화) ~ 12. 20.(일)\n· 출고 : 2027. 1. 5.(화)부터 순차 발송\n\n사전 예약분은 정식 출시가보다 우선 배정되며, 수량이 한정되어 조기 마감될 수 있습니다.' },
    { id:'n04', cat:'tour', date:'2026-11-25', title:'제2회 KPPGF 회장배 시니어 파크골프 대회 일정 안내',
      body:'제2회 KPPGF 회장배 시니어 파크골프 대회 일정을 안내합니다.\n\n· 대회일 : 2027. 9. 11.(토)\n· 장소 : 구미 낙동강 파크골프장\n· 참가 자격 : 만 60세 이상 KPPGF 등록 동호인\n· 접수 마감 : 2027. 8. 20.(금) 18:00\n\n시니어 부문은 안전을 위해 라운드 중 그늘 휴식과 수분 보충 시간을 별도로 운영합니다.' },
    { id:'n05', cat:'etc', date:'2026-11-22', title:'겨울철 라운드 안전 수칙 및 구장 이용 안내',
      body:'기온이 낮아지는 겨울철, 안전한 라운드를 위해 아래 수칙을 꼭 지켜 주세요.\n\n· 라운드 전 10분 이상 준비운동으로 몸을 충분히 데웁니다.\n· 장갑·귀마개·방한복을 착용하고, 미끄러운 그린에서는 보폭을 줄입니다.\n· 결빙된 구간은 우회하고, 얼어붙은 볼은 무리하게 치지 않습니다.\n· 어지럼증·가슴 통증이 느껴지면 즉시 라운드를 멈추고 가까운 스태프에게 알립니다.' },
    { id:'n06', cat:'tour', date:'2026-11-20', title:'대회 참가비 입금 기한 · 미입금 자동취소 기준 안내',
      body:'대회 접수 후 참가비 입금 기한을 안내합니다.\n\n· 입금 기한 : 접수 후 48시간 이내\n· 입금자명 : 접수 시 입력한 입금자명과 동일하게 입금\n· 미입금 시 : 48시간 경과 후 자동취소되며, 대기 순번으로 자리가 넘어갑니다.\n\n자동취소된 접수는 다시 접수할 수 있습니다. 마이페이지 [내 접수 내역]에서 입금 상태를 확인해 주세요.' },
    { id:'n07', cat:'etc', date:'2026-11-18', title:'크로노스 앱 설치 · 홈 화면 추가 방법',
      body:'크로노스를 스마트폰 홈 화면에 추가하면 앱처럼 바로 열 수 있습니다.\n\n[안드로이드]\n· 크롬에서 kronosparkgolf.com 접속 → 오른쪽 위 ⋮ → [홈 화면에 추가]\n\n[아이폰]\n· 사파리에서 접속 → 하단 공유 버튼 → [홈 화면에 추가]\n\n화면 위 [앱으로 추가] 버튼을 눌러도 같은 안내가 열립니다.' },
    { id:'n08', cat:'tour', date:'2026-11-15', title:'조편성표 공개 일정 및 확인 방법',
      body:'대회 조편성표는 대회 3일 전까지 크로노스 홈페이지와 KPPGF 연맹 알림마당에 동시에 게시됩니다.\n\n· 확인 : [공지사항] 목록의 [대회] 분류 → 해당 조편성 공지 선택\n· 내용 : 부문·시간대·조·코스·출발 홀\n· 인쇄 : 조편성표 화면 아래 [인쇄 · PDF로 저장]\n\n시간대는 본부가 무작위로 편성하며, 현장 사정에 따라 일부 변경될 수 있습니다.' },
    { id:'n09', cat:'etc', date:'2026-11-12', title:'개인정보 처리방침 개정 안내',
      body:'크로노스 개인정보 처리방침이 2026년 12월 1일부터 아래와 같이 개정됩니다.\n\n· 수집 항목 : 이름·연락처·소속·주소(선택)·라운드 기록\n· 이용 목적 : 회원 관리, 대회 접수·조편성, 명예의 전당 게시(동의 시)\n· 보유 기간 : 회원 탈퇴 후 30일 이내 파기\n\n명예의 전당에는 이름·소속·구장·타수만 공개되며, 연락처와 주소는 공개되지 않습니다.' },
    { id:'n10', cat:'tour', date:'2026-11-10', title:'스마트 스코어링 현장 입력 매뉴얼 배포',
      body:'대회 현장에서 18홀 타수를 폰으로 입력하는 스마트 스코어링 매뉴얼을 배포합니다.\n\n· 조장은 스코어카드의 QR을 찍고 PIN 4자리로 우리 조만 입력합니다.\n· 입력 즉시 합계·파 대비·순위가 다시 계산됩니다.\n· 동타는 후반 코스 합산 → 18번 홀 역순(KPPGF 규정집 제20조)으로 순위를 정합니다.\n\n매뉴얼은 [스마트 스코어링] 화면의 [접수 화면(시안)] 탭에서도 확인할 수 있습니다.' },
    { id:'n11', cat:'etc', date:'2026-11-07', title:'고객지원 상담 시간 안내',
      body:'크로노스 고객지원 상담 시간을 안내합니다.\n\n· 평일 : 09:00 ~ 18:00 (점심 12:00 ~ 13:00)\n· 주말·공휴일 : 휴무\n· 전화 : 010-3803-1110\n· 온라인 : [고객지원 · 문의]에서 남기면 순차 답변\n\n대회 당일 현장 문의는 본부 운영 데스크로 연락해 주세요.' },
    { id:'n12', cat:'tour', date:'2026-11-05', title:'제1회 전국대회 예선 그룹 배정 안내',
      body:'제1회 전국대회 예선 그룹 배정 결과를 안내합니다.\n\n· 예선 1~48그룹 / 결선 1~24그룹\n· 예선 상위 50%는 결선 진출\n· 조편성표는 [공지사항 → 대회]에서 확인\n\n배정된 시간대 20분 전까지 접수 데스크에서 본인 확인을 마쳐 주세요.' },
    { id:'n13', cat:'etc', date:'2026-11-02', title:'KPPGF 공식 규정집(2026.09.01) 개정 요약',
      body:'(사)대한프로파크골프연맹 공식 규정집 개정 내용을 요약합니다.\n\n· 제20조 동타 처리 : 후반 코스 합산 → 18번 홀 역순\n· OB·해저드 구제 절차 문구 정리\n· 대회 장비(공·채) 검사 기준 명확화\n\n전문은 [룰 사전]에서 상황별로 검색할 수 있습니다.' },
    { id:'n14', cat:'tour', date:'2026-10-30', title:'클럽 월례회 지원 프로그램 신청 안내',
      body:'동호회 월례회를 크로노스로 운영하면 조편성·스코어카드 인쇄·순위 집계를 무료로 지원합니다.\n\n· 대상 : 40명(10조) 이하 동호회\n· 지원 : 3~4명 조편성, A4 4면 스코어카드, QR 현장 입력, 순위·백카운트\n· 신청 : [클럽 조편성] 화면에서 모임 코드 발급\n\n40명을 넘는 모임은 고객지원으로 문의해 주세요.' },
    { id:'n15', cat:'etc', date:'2026-10-27', title:'크로노스 볼 정품 인증 방법 안내',
      body:'크로노스 공인구의 정품 인증 방법을 안내합니다.\n\n· 볼 측면의 날개 K 엠블럼과 일련번호를 확인합니다.\n· [제품 스토어] → 정품 인증에서 일련번호를 입력합니다.\n· 정품 확인 시 KPPGF 공인구 인증서가 발급됩니다.\n\n정품 인증이 되지 않는 제품은 고객지원으로 연락해 주세요.' },
    { id:'n16', cat:'tour', date:'2026-10-24', title:'전국대회 자원봉사자 모집 안내',
      body:'전국대회 운영을 함께할 자원봉사자를 모집합니다.\n\n· 모집 인원 : 40명\n· 활동 : 접수 데스크, 조편성 안내, 스코어 입력 지원\n· 혜택 : 대회 기념품, 식사, 봉사활동 확인서\n\n참여를 원하시면 [고객지원 · 문의]로 이름과 연락처를 남겨 주세요.' },
    { id:'n17', cat:'etc', date:'2026-10-20', title:'사이트 서비스 점검 안내 (10. 23. 새벽)',
      body:'보다 안정적인 서비스 제공을 위해 아래 시간에 서버 점검을 진행합니다.\n\n· 점검 : 2026. 10. 23.(금) 02:00 ~ 04:00\n· 영향 : 대회 접수·마이페이지·기록관 일시 이용 불가\n\n점검 시간에는 접수와 기록 저장이 잠시 멈추니 미리 저장해 주세요.' }
  ];

  function publishedNotices(){
    var out = [];
    try {
      var feed = window.KronosNoticeFeed;
      var list = (feed && typeof feed.published === 'function') ? feed.published() : [];
      (list || []).forEach(function(n){
        if (!n || !n.id) return;
        var d = normDate(n.created || n.updated) || '';
        out.push({
          id: 'pub-' + n.id,
          pubId: String(n.id),
          cat: 'tour',
          tag: (n.stage === 'final' || n.kind === 'ranking') ? '순위표' : '조편성',
          date: d,
          title: n.title || '대회 조편성 공지',
          body: n.body || '',
          rows: Array.isArray(n.rows) ? n.rows.length : 0
        });
      });
    } catch (e){}
    return out;
  }
  function noticeAll(){
    var list = publishedNotices().concat(NOTICES);
    list.sort(function(a, b){
      var pa = a.pinDate ? 1 : 0, pb = b.pinDate ? 1 : 0;
      if (pa !== pb) return pb - pa;
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return 0;
    });
    return list;
  }
  function noticesBy(cat){
    var list = noticeAll();
    return cat && cat !== 'all' ? list.filter(function(n){ return n.cat === cat; }) : list;
  }
  function isNew(n){ var d = daysFromToday(n.date); return d >= 0 && d <= 7; }

  /* ==================================================================
     2) 내 기록관 데이터 (내 기록 + 대회 접수) · 체험 예시
     ================================================================== */
  var demoOn = false;

  function liveRounds(){
    var out = [];
    try {
      var mine = (window.KronosRecords && window.KronosRecords.mine) ? window.KronosRecords.mine() : [];
      (mine || []).forEach(function(r){
        out.push({
          date: normDate(r.date),
          course: r.course || '',
          type: Number(r.type) || 18,
          strokes: Number(r.strokes) || 0,
          hio: !!r.holeinone,
          eagle: !!r.eagle,
          best: !!r.best,
          cert: r.cert_no || '',
          demo: false
        });
      });
    } catch (e){}
    return out;
  }
  function liveEntries(){
    var out = [];
    try {
      var mine = (window.KronosEntry && window.KronosEntry.state) ? (window.KronosEntry.state.mine || []) : [];
      (mine || []).forEach(function(e){
        var d = normDate(e.play_date) || normDate(e.tournament_date) || normDate(e.created_at);
        out.push({
          date: d,
          name: e.tournament_name || '전국대회',
          division: [e.division, e.category].filter(Boolean).join(' · '),
          status: e.status || '접수완료',
          pay: e.payment_status || '',
          id: e.id,
          demo: false
        });
      });
    } catch (e){}
    return out;
  }
  function demoRounds(){
    var now = new Date();
    /* 오늘부터 거슬러 올라간 날짜만 사용합니다 (미래 기록은 만들지 않음). */
    var plan = [
      [3, 18, 64], [9, 18, 61], [15, 36, 128], [24, 18, 66],
      [33, 18, 63], [41, 18, 60], [50, 18, 67], [57, 36, 131],
      [66, 18, 62], [75, 18, 65], [84, 18, 59], [92, 36, 126],
      [101, 18, 64], [110, 18, 61], [120, 18, 63], [131, 36, 129],
      [140, 18, 62], [150, 18, 66], [160, 18, 60], [172, 18, 65],
      [185, 18, 61], [200, 36, 127]
    ];
    var courses = ['대구 팔현 파크골프장', '대구 수성 파크골프장', '구미 낙동강 파크골프장', '포항 형산강 파크골프장', '경산 파크골프장'];
    return plan.map(function(p, i){
      var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - p[0]);
      return {
        date: ymd(d), course: courses[i % courses.length], type: p[1], strokes: p[2],
        hio: i === 7, eagle: i === 2 || i === 12, best: i === 10, cert: '', demo: true
      };
    });
  }
  function demoEntries(){
    var now = new Date();
    var mk = function(mo, day, name, div, status){
      return { date: ymd(new Date(now.getFullYear(), now.getMonth() - mo, day)), name: name, division: div, status: status, pay: 'paid', id: 'demo-' + day, demo: true };
    };
    return [
      mk(1, 14, '제1회 KPPGF × KRONOS 전국 파크골프 선수권대회', '개인전 · 남자부', '접수완료'),
      mk(3, 8, '2027 영남일보배 전국 파크골프 페스티벌', '혼성전', '접수완료'),
      mk(5, 21, '제2회 KPPGF 회장배 시니어 파크골프 대회', '개인전 · 남자부', '접수완료')
    ];
  }
  function rounds(){
    var live = liveRounds();
    if (demoOn && !live.length) return demoRounds();
    return live;
  }
  function entries(){
    var live = liveEntries();
    if (demoOn && !live.length) return demoEntries();
    return live;
  }
  function hasMyData(){ return liveRounds().length + liveEntries().length > 0; }
  function userKey(){ var s = sessionNow(); return s ? ('u' + String(s.phone || s.id || s.name || '')) : 'guest'; }

  /* ==================================================================
     3) 명예의 전당 순위 — 참가 확정 + 라운드 기록 합산
     ================================================================== */
  var DEMO_PEOPLE = [
    { name:'김정호', club:'대구 연합', entries:9, records:14 },
    { name:'박영숙', club:'경북 파크골프협회', entries:8, records:13 },
    { name:'이만수', club:'구미 클럽', entries:7, records:12 },
    { name:'최금자', club:'포항 파크골프', entries:7, records:10 },
    { name:'정대현', club:'대구 북구 클럽', entries:6, records:11 },
    { name:'한상우', club:'경산 파크골프', entries:5, records:9 },
    { name:'오미경', club:'안동 클럽', entries:5, records:8 },
    { name:'서동철', club:'칠곡 파크골프', entries:4, records:8 }
  ];

  function participantRows(){
    var out = [];
    try {
      (publishedNotices()).forEach(function(n){
        var rows = [];
        try {
          var feed = window.KronosNoticeFeed;
          var src = (feed && feed.published ? feed.published() : []).filter(function(x){ return String(x.id) === n.pubId; })[0];
          rows = (src && Array.isArray(src.rows)) ? src.rows : [];
        } catch (e){}
        rows.forEach(function(r){
          if (!r || !r.member_name) return;
          out.push({
            tour: n.title.replace(/^\[[^\]]*\]\s*/, ''),
            date: n.date,
            name: String(r.member_name),
            club: r.member_club || '',
            division: r.division || '',
            time: r.start_time || '',
            group: r.group_no || '',
            hole: r.hole_label || '',
            demo: false
          });
        });
      });
    } catch (e){}
    return out;
  }

  function peopleMap(){
    var map = {};
    function put(name, club, demo){
      var k = String(name || '').trim();
      if (!k) return null;
      if (!map[k]) map[k] = { name:k, club:club || '', entries:{}, records:[], demo:!!demo };
      else if (club && !map[k].club) map[k].club = club;
      return map[k];
    }
    participantRows().forEach(function(r){
      var p = put(r.name, r.club, false);
      if (!p) return;
      var key = r.tour + '|' + r.date;
      p.entries[key] = { date: r.date, tour: r.tour, time: r.time };
      p.club = p.club || r.club;
    });
    var board = [];
    try { board = (window.KronosRecords && window.KronosRecords.board) ? window.KronosRecords.board() : []; } catch (e){}
    (board || []).forEach(function(rec){
      var p = put(rec.name, rec.club, false);
      if (!p) return;
      p.records.push({ date: normDate(rec.date), strokes: Number(rec.strokes) || 0, type: Number(rec.type) || 18 });
    });
    if (isLogged()){
      var nm = myName();
      var me = put(nm, '', false);
      liveEntries().forEach(function(e){ if (me && e.date) me.entries['my|' + e.name + '|' + e.date] = { date:e.date, tour:e.name, time:'' }; });
      liveRounds().forEach(function(r){ if (me) me.records.push({ date:r.date, strokes:r.strokes, type:r.type }); });
    }
    return map;
  }

  function inPeriod(iso, mode){
    if (!iso) return false;
    var d = parseDate(iso);
    if (!d) return false;
    var now = new Date();
    if (mode === 'year') return d.getFullYear() === now.getFullYear();
    if (mode === 'month') return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    return true;
  }

  /* ---------------- Supabase 전체회원 집계 (kronos_participation_ranking) ----------------
     · 2026-12-04 운영 DB에 공개된 RPC. 비공개 회원까지 포함한 전체 합산 순위를 돌려줍니다.
     · 응답: { ok:true, period:'year', rows:[{rank,name,club,entries,records,total}, ...] }
     · 실서버 데이터가 아직 0건이면 rows: [] 이므로, 시안 확인용 예시 명단과 안내 문구를 함께 보여 줍니다. */
  var rankState = {
    year:  { status:'idle', rows:null, at:0, err:'' },
    all:   { status:'idle', rows:null, at:0, err:'' },
    month: { status:'idle', rows:null, at:0, err:'' }
  };

  function rankFetch(mode){
    var st = rankState[mode];
    if (!st || st.status === 'loading') return Promise.resolve(st);
    var db = window.KronosDB;
    var call;
    if (db && db.rpc){
      call = db.rpc('kronos_participation_ranking', { p_period: mode });
    } else {
      var cfg = (db && db.config) || {};
      var base = String(cfg.url || '').replace(/\/+$/, ''), key = String(cfg.key || '');
      if (!base || !key){ st.status = 'offline'; return Promise.resolve(st); }
      call = fetch(base + '/rest/v1/rpc/kronos_participation_ranking', {
        method:'POST', cache:'no-store',
        headers:{ apikey:key, 'Content-Type':'application/json', Accept:'application/json' },
        body: JSON.stringify({ p_period: mode })
      }).then(function(res){
        return res.text().then(function(txt){
          var data = null; try { data = txt ? JSON.parse(txt) : null; } catch (e){ data = null; }
          return { ok:res.ok, status:res.status, data:data };
        });
      }).catch(function(err){ return { ok:false, status:0, error:String((err && err.message) || err) }; });
    }
    st.status = 'loading';
    return call.then(function(r){
      var d = (r && r.data) || {};
      var list = Array.isArray(d.rows) ? d.rows : null;
      if (r && r.ok && d && d.ok !== false && list){
        st.status = 'ok';
        st.rows = list.map(function(x, i){
          var e = Number(x.entries) || 0, rec = Number(x.records) || 0;
          return {
            rank: Number(x.rank) || (i + 1),
            name: String(x.name || '회원'),
            club: String(x.club || ''),
            entries: e, records: rec,
            total: Number(x.total) || (e + rec)
          };
        });
        st.err = '';
      } else {
        st.status = 'error';
        st.err = String((r && (r.error || ('HTTP ' + (r.status || 0)))) || 'error');
      }
      st.at = Date.now();
      return st;
    });
  }

  function ranking(mode){
    var st = rankState[mode];
    if (st && st.status === 'ok' && st.rows && st.rows.length){
      var meNm = isLogged() ? myName() : '';
      return st.rows.slice(0, 10).map(function(x){
        return {
          name: x.name, club: x.club, entries: x.entries, records: x.records, total: x.total,
          demo: false, server: true, me: !!(meNm && x.name === meNm)
        };
      });
    }
    var map = peopleMap();
    var rows = [];
    Object.keys(map).forEach(function(k){
      var p = map[k];
      var e = 0, r = 0;
      Object.keys(p.entries).forEach(function(x){ if (inPeriod(p.entries[x].date, mode)) e++; });
      p.records.forEach(function(x){ if (inPeriod(x.date, mode)) r++; });
      if (e + r > 0) rows.push({ name:p.name, club:p.club, entries:e, records:r, total:e + r, demo:p.demo });
    });
    rows.sort(function(a, b){
      if (b.total !== a.total) return b.total - a.total;
      if (b.records !== a.records) return b.records - a.records;
      return a.name < b.name ? -1 : 1;
    });
    var meNm = isLogged() ? myName() : '';
    rows.forEach(function(x){ if (meNm && x.name === meNm) x.me = true; });
    if (rows.length < 6){
      var scale = mode === 'month' ? 0.25 : (mode === 'year' ? 0.8 : 1);
      var exist = {};
      rows.forEach(function(x){ exist[x.name] = 1; });
      DEMO_PEOPLE.forEach(function(dp, i){
        if (exist[dp.name]) return;
        if (rows.length >= 8) return;
        var e = Math.max(1, Math.round(dp.entries * scale) - (i % 2));
        var r = Math.max(1, Math.round(dp.records * scale) - (i % 3));
        rows.push({ name:dp.name, club:dp.club, entries:e, records:r, total:e + r, demo:true });
      });
      rows.sort(function(a, b){
        if (b.total !== a.total) return b.total - a.total;
        if (b.records !== a.records) return b.records - a.records;
        return a.name < b.name ? -1 : 1;
      });
    }
    return rows.slice(0, 10);
  }

  /* ==================================================================
     4) 시트(모달) 프레임
     ================================================================== */
  var sheet, scrim, sheetBody, sheetTitle, sheetSub, sheetIco;
  var sheetOpen = false, lastFocus = null, mountedNode = null, mountedInfo = null, currentView = null;
  var bodyLockPrev = '';

  function setHead(icon, title, sub){
    sheetIco.innerHTML = icon || ICO.info;
    sheetTitle.textContent = title || '안내';
    sheetSub.textContent = sub || 'KRONOS';
  }
  function openSheet(opt){
    if (!sheet) return;
    currentView = opt.view || null;
    lastFocus = document.activeElement;
    setHead(opt.icon, opt.title, opt.sub);
    sheet.classList.toggle('krx-sheet--dark', !!opt.dark);
    sheetBody.innerHTML = '';
    if (opt.html){
      var wrap = document.createElement('div');
      wrap.className = 'krx-sheet__intro';
      wrap.innerHTML = opt.html;
      sheetBody.appendChild(wrap);
    }
    if (opt.node){
      mountedNode = opt.node;
      mountedInfo = { el:opt.node, parent:opt.node.parentNode, next:opt.node.nextSibling };
      mountedNode.classList.remove('krx-legacy');
      mountedNode.classList.add('krx-legacy--inflow');
      mountedNode.removeAttribute('aria-hidden');
      sheetBody.appendChild(mountedNode);
    }
    sheet.classList.add('on');
    scrim.classList.add('on');
    sheet.setAttribute('aria-hidden', 'false');
    document.body.classList.add('krx-lock');
    sheetOpen = true;
    if (opt.after) { try { opt.after(); } catch (e){} }
    setTimeout(function(){
      try { sheet.focus({ preventScroll: true }); } catch (e){ try { sheet.focus(); } catch (e2){} }
    }, 120);
  }
  function unmountNode(){
    if (!mountedNode) return;
    var el = mountedNode, info = mountedInfo;
    mountedNode = null; mountedInfo = null;
    el.classList.add('krx-legacy');
    el.classList.remove('krx-legacy--inflow');
    el.setAttribute('aria-hidden', 'true');
    if (info && info.parent){
      var ref = (info.next && info.next.parentNode === info.parent) ? info.next : null;
      info.parent.insertBefore(el, ref);
    } else if (el.parentNode){
      el.parentNode.removeChild(el);
    }
  }
  function closeSheet(silent){
    if (!sheetOpen) return;
    sheet.classList.remove('on');
    scrim.classList.remove('on');
    sheet.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('krx-lock');
    sheetOpen = false;
    currentView = null;
    setTimeout(function(){ if (!sheetOpen){ sheetBody.innerHTML = ''; sheet.classList.remove('krx-sheet--dark'); } }, 280);
    unmountNode();
    if (!silent && lastFocus && lastFocus.focus) { try { lastFocus.focus({ preventScroll: true }); } catch (e){} }
    lastFocus = null;
  }

  /* ==================================================================
     5) 공지 — 목록 · 상세
     ================================================================== */
  var nState = { cat: 'all', shown: 5 };

  function noticeRowHTML(n){
    var catLabel = n.cat === 'tour' ? '대회' : '일반';
    var tag = n.tag ? '<em class="' + (n.cat === 'etc' ? 'is-etc' : '') + '">' + esc(n.tag) + '</em>' : '';
    var cat = tag || '<em class="' + (n.cat === 'etc' ? 'is-etc' : '') + '">' + catLabel + '</em>';
    return '<li class="krx-nrow">' +
      '<button class="krx-nrow__btn" type="button" data-krx-notice="' + esc(n.id) + '">' +
        '<span class="krx-nrow__ico" aria-hidden="true">' +
          '<svg class="krx-ico" viewBox="0 0 48 48"><use href="#kico-' + (n.cat === 'tour' ? 'megaphone' : 'bell') + '"/></svg>' +
        '</span>' +
        '<span class="krx-nrow__t">' + cat + esc(n.title) + (isNew(n) ? '<i class="krx-new">N</i>' : '') + '</span>' +
        '<span class="krx-nrow__d">' + md(n.date) + '</span>' +
        '<span class="krx-nrow__go" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg></span>' +
      '</button></li>';
  }

  function paintNotices(){
    var list = $('#krxNoticeList');
    if (!list) return;
    var items = noticesBy(nState.cat);
    var shown = items.slice(0, nState.shown);
    list.innerHTML = shown.length
      ? shown.map(noticeRowHTML).join('')
      : '<li><div class="krx-empty">아직 이 분류의 공지가 없습니다. 새 공지가 올라오면 이곳에 표시됩니다.</div></li>';
    var more = $('#krxNoticeMore');
    if (more){
      var left = items.length - shown.length;
      more.hidden = left <= 0;
      more.innerHTML = '더보기' + (left > 0 ? ' <small style="font-weight:700;color:#8A6C22">(' + left + ')</small>' : '') + ' <span aria-hidden="true">›</span>';
    }
    $$('.krx-tab[data-krx-ncat]').forEach(function(b){
      var on = b.getAttribute('data-krx-ncat') === nState.cat;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function openNotice(id){
    var n = noticesBy('all').filter(function(x){ return x.id === id; })[0];
    if (!n) return;
    if (n.pubId && window.KronosNoticeFeed && window.KronosNoticeFeed.open){
      window.KronosNoticeFeed.open(n.pubId);
      return;
    }
    var acts = '';
    if (n.cat === 'tour'){
      acts = '<div class="krx-detail__acts">' +
        '<button class="krx-goldbtn" type="button" data-krx-tour="apply">참가 신청 바로가기 ↗</button>' +
        '<button class="krx-ghostbtn" type="button" data-krx-close>닫기</button></div>';
    } else {
      acts = '<div class="krx-detail__acts"><button class="krx-ghostbtn" type="button" data-krx-close>닫기</button></div>';
    }
    openSheet({
      view: 'notice-detail',
      icon: ICO.notice,
      title: '공지사항',
      sub: n.cat === 'tour' ? 'KPPGF × KRONOS · 대회 공지' : 'KRONOS · 일반 공지',
      html: '<article class="krx-detail">' +
        '<div class="krx-detail__meta">' +
          '<span class="krx-badge' + (n.cat === 'etc' ? ' krx-badge--soon' : '') + '">' + (n.cat === 'tour' ? '대회' : '일반') + '</span>' +
          (isNew(n) ? '<span class="krx-new" style="display:inline-grid;height:auto;padding:3px 8px">NEW</span>' : '') +
          '<time datetime="' + esc(n.date) + '">' + esc(fullDate(n.date)) + '</time>' +
        '</div>' +
        '<h3>' + esc(n.title) + '</h3>' +
        '<div class="krx-detail__body">' + esc(n.body || '내용이 준비 중입니다.') + '</div>' +
        acts +
      '</article>'
    });
  }

  /* ==================================================================
     6) 대회 — 안내 · 신청 · 참가자 조회 · 공지
     ================================================================== */
  function tourCards(){
    return $$('[data-tour-card]').map(function(card){
      var q = function(s){ var el = card.querySelector(s); return el ? el.textContent.trim() : ''; };
      var meta = {};
      $$('.trn-meta > div', card).forEach(function(d){
        var dt = d.querySelector('dt'), dd = d.querySelector('dd');
        if (dt && dd) meta[dt.textContent.trim()] = dd.textContent.trim();
      });
      var tag = card.querySelector('.trn-tag');
      var i = card.getAttribute('data-tour-card');
      return {
        idx: i,
        name: q('h3'),
        host: q('.trn-card__host'),
        date: meta['일시'] || '',
        place: meta['장소'] || '',
        due: meta['접수 마감'] || '',
        fee: meta['참가비'] || '',
        tag: tag ? tag.textContent.trim() : '',
        tagCls: tag ? (tag.className.indexOf('soon') >= 0 ? 'soon' : (tag.className.indexOf('closing') >= 0 ? 'close' : '')) : ''
      };
    });
  }

  function tourGuideHTML(){
    var cards = tourCards();
    var body = cards.map(function(t, i){
      return '<section class="krx-tg__card">' +
        '<div class="krx-tg__top">' +
          '<span class="krx-tg__no">0' + (i + 1) + '</span>' +
          '<span class="krx-badge' + (t.tagCls ? ' krx-badge--' + t.tagCls : '') + '">' + esc(t.tag || '안내') + '</span>' +
        '</div>' +
        '<h3>' + esc(t.name) + '</h3>' +
        '<p class="krx-tg__host">' + esc(t.host) + '</p>' +
        '<dl class="krx-tg__meta">' +
          '<div><dt>일시</dt><dd>' + esc(t.date) + '</dd></div>' +
          '<div><dt>장소</dt><dd>' + esc(t.place) + '</dd></div>' +
          '<div><dt>접수 마감</dt><dd>' + esc(t.due) + '</dd></div>' +
          '<div><dt>참가비</dt><dd>' + esc(t.fee) + '</dd></div>' +
        '</dl>' +
        '<div class="krx-tg__acts">' +
          '<button class="krx-goldbtn" type="button" data-krx-tour="apply">이 대회 참가 신청 ↗</button>' +
          '<button class="krx-textbtn" type="button" data-krx-tour="lookup">참가자 조회 ›</button>' +
        '</div>' +
      '</section>';
    }).join('');
    return '<p class="krx-note" style="margin:0 0 14px">' +
        '<span class="krx-note__ico" aria-hidden="true"><svg class="krx-ico" viewBox="0 0 48 48"><use href="#kico-info"/></svg></span>' +
        '<span>접수 마감 전까지 참가 신청을 받습니다. <b>취소·환불</b>은 대회일 7일 전까지 100% 환급이며, 이후에는 환불되지 않습니다.</span></p>' +
      '<div class="krx-tg">' + body + '</div>';
  }

  function openTourView(which){
    if (which === 'guide'){
      openSheet({ view:'tour-guide', icon:ICO.tour, title:'대회 안내', sub:'KPPGF × KRONOS 전국대회', html:tourGuideHTML() });
      return;
    }
    if (which === 'apply'){
      var src = $('#krxTourSrc');
      openSheet({
        view:'tour-apply', icon:ICO.apply, title:'참가 신청', sub:'회원 로그인 후 접수 · 마이페이지에서 취소',
        html:'<p class="krx-note" style="margin:0 0 14px">' +
          '<span class="krx-note__ico" aria-hidden="true"><svg class="krx-ico" viewBox="0 0 48 48"><use href="#kico-info"/></svg></span>' +
          '<span>원하는 대회의 <b>접수하기</b>를 누르면 접수 폼이 열립니다. 참가비 입금 기한은 접수 후 <b>48시간</b>입니다.</span></p>',
        node: src,
        after: function(){
          /* 카드가 시트로 옮겨진 뒤 접수 상태 표시를 다시 맞춥니다. */
          try { if (window.KronosEntry && window.KronosEntry.refresh) window.KronosEntry.refresh(); } catch (e){}
        }
      });
      return;
    }
    if (which === 'lookup'){ openLookup(); return; }
    if (which === 'notice'){ openTourNotices(); return; }
  }

  var tourNoticeShown = 5;
  function openTourNotices(){
    tourNoticeShown = 5;
    openSheet({
      view:'tour-notice', icon:ICO.notice, title:'공지사항 · 대회', sub:'[대회] 분류 공지만 모아 보기',
      html: tourNoticeHTML()
    });
  }
  function tourNoticeHTML(){
    var all = noticesBy('tour');
    var items = all.slice(0, tourNoticeShown);
    var left = all.length - items.length;
    return '<div class="krx-tabs" style="padding:0 0 12px">' +
        '<button class="krx-tab on" type="button">대회 공지 ' + all.length + '</button>' +
        '<button class="krx-tab" type="button" data-krx-tour="notice-all">전체 공지 보기</button>' +
      '</div>' +
      '<ul class="krx-notice-list">' + (items.length ? items.map(noticeRowHTML).join('') : '<li><div class="krx-empty">아직 [대회] 분류 공지가 없습니다.</div></li>') + '</ul>' +
      (left > 0
        ? '<button class="krx-more" type="button" data-krx-tournotice-more>더보기 <small style="font-weight:700;color:#8A6C22">(' + left + ')</small> <span aria-hidden="true">›</span></button>'
        : '') +
      '<button class="krx-more" type="button" data-krx-tour="notice-all">공지사항 전체 보기 <span aria-hidden="true">›</span></button>';
  }

  /* ---------- 참가자 조회 ---------- */
  var lookupState = { q: '', tour: 'all' };

  function usingDemoParticipants(){ return participantRows().length === 0; }
  function participantPool(){
    var rows = participantRows();
    if (!rows.length){
      /* 공개된 조편성표가 아직 없을 때: 화면 확인용 예시 (표에 '예시' 표시) */
      var tours = tourCards();
      var times = ['08:00', '08:40', '09:20', '10:00', '10:40'];
      var divs = ['개인전 · 남자부', '개인전 · 여자부', '혼성전'];
      return DEMO_PEOPLE.slice(0, 8).map(function(p, i){
        var t = tours[i % Math.max(1, tours.length)] || { name:'전국대회' };
        return {
          tour: t.name, date: '2026-12-04', name: p.name, club: p.club,
          division: divs[i % divs.length], time: times[i % times.length],
          group: String((i % 12) + 1), hole: '', demo: true
        };
      });
    }
    var seen = {}, out = [];
    rows.forEach(function(r){
      var k = r.tour + '|' + r.name;
      if (seen[k]) return;
      seen[k] = 1;
      out.push(r);
    });
    return out;
  }

  function lookupListHTML(){
    var pool = participantPool();
    var q = lookupState.q.replace(/\s+/g, '');
    var rows = pool.filter(function(r){
      if (lookupState.tour !== 'all' && r.tour !== lookupState.tour) return false;
      if (!q) return true;
      return String(r.name + r.club + r.division).replace(/\s+/g, '').indexOf(q) >= 0;
    });
    if (!rows.length){
      return '<div class="krx-empty">조건에 맞는 참가자를 찾지 못했습니다.<br />이름을 다시 확인하거나 다른 대회를 골라 보세요.</div>';
    }
    return '<div class="krx-list">' + rows.slice(0, 30).map(function(r){
      var initial = String(r.name).slice(0, 1);
      return '<div class="krx-person">' +
        '<span class="krx-person__av" aria-hidden="true">' + esc(initial) + '</span>' +
        '<span class="krx-person__t"><b>' + esc(r.name) + (r.demo ? ' <i class="krx-badge krx-badge--demo" style="vertical-align:2px">예시</i>' : '') + '</b>' +
          '<small>' + esc(r.club || 'KPPGF 동호인') + (r.division ? ' · ' + esc(r.division) : '') + '</small></span>' +
        '<span class="krx-person__r">' + (r.time ? '<b>' + esc(r.time) + '</b>' + (r.group ? esc(r.group) + '조' : '') : '<b>확정</b>') + '</span>' +
      '</div>';
    }).join('') + '</div>';
  }

  function lookupMineHTML(){
    if (!isLogged()){
      return '<div class="krx-empty"><b>로그인하면 내 접수 내역을 바로 확인할 수 있습니다.</b><br />접수한 대회·부문·입금 상태와 취소까지 이곳에서 처리됩니다.' +
        '<div style="margin-top:14px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap">' +
        '<button class="krx-goldbtn" type="button" data-authopen="login">로그인</button>' +
        '<button class="krx-ghostbtn" type="button" data-authopen="signup">회원가입</button></div></div>';
    }
    var mine = liveEntries();
    if (!mine.length){
      return '<div class="krx-empty"><b>' + esc(myName()) + ' 님의 접수 내역이 아직 없습니다.</b><br />[참가 신청]에서 원하는 대회를 접수해 보세요.<div style="margin-top:12px"><button class="krx-goldbtn" type="button" data-krx-tour="apply">참가 신청 열기 ↗</button></div></div>';
    }
    var payLabel = { paid:'입금완료', pending:'입금대기', refund_pending:'환불대기', refunded:'환불완료', auto_cancelled:'미입금 자동취소' };
    return '<div class="krx-mine">' + mine.map(function(e){
      var canceled = e.status === '취소';
      return '<div class="krx-mine__item">' +
        '<div><b>' + esc(e.name) + '</b>' +
          '<small>' + esc(e.division || '') + (e.division ? ' · ' : '') + esc(e.date || '') + (e.pay ? ' · ' + esc(payLabel[e.pay] || e.pay) : '') + '</small></div>' +
        '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:flex-end">' +
          '<span class="krx-mine__st">' + esc(canceled ? '접수취소' : (e.status || '접수완료')) + '</span>' +
          (!canceled && e.id && String(e.id).indexOf('demo-') !== 0
            ? '<button class="krx-textbtn" type="button" data-entry-cancel="' + esc(e.id) + '" data-confirm="0">접수 취소</button>'
            : '') +
        '</div>' +
      '</div>';
    }).join('') + '</div>';
  }

  function openLookup(){
    var tours = tourCards();
    var sel = '<select id="krxLookTour" aria-label="대회 선택"><option value="all">전체 대회</option>' +
      tours.map(function(t){ return '<option value="' + esc(t.name) + '">' + esc(t.name) + '</option>'; }).join('') + '</select>';
    var html = '<div class="krx-tabs" style="padding:0 0 14px">' +
        '<button class="krx-tab on" type="button" data-krx-looktab="mine">내 접수 현황</button>' +
        '<button class="krx-tab" type="button" data-krx-looktab="all">확정 참가자 명단</button>' +
      '</div>' +
      '<div id="krxLookMine">' + lookupMineHTML() + '</div>' +
      '<div id="krxLookAll" hidden>' +
        (usingDemoParticipants()
          ? '<div class="krx-srcnote"><b>예시 명단</b> 아직 공개된 조편성표가 없어 화면 확인용 예시 참가자를 보여 줍니다. 대회 본부가 조편성을 공지하면 실제 명단으로 바뀝니다.</div>'
          : '') +
        '<div class="krx-search">' +
          '<input type="search" id="krxLookQ" placeholder="이름 · 소속으로 찾기" autocomplete="off" aria-label="참가자 검색" />' +
          sel +
        '</div>' +
        '<div class="krx-lookup__sum"><span><b id="krxLookCount">0</b>명의 참가자가 확인되었습니다</span><span>부문 · 시간대 · 조</span></div>' +
        '<div id="krxLookList">' + lookupListHTML() + '</div>' +
      '</div>';
    openSheet({
      view:'lookup', icon:ICO.lookup, title:'참가자 조회', sub:'내 접수 현황 · 확정 참가자 명단',
      html: html,
      after: function(){
        var q = $('#krxLookQ'), t = $('#krxLookTour');
        var upd = function(){
          lookupState.q = q ? q.value : '';
          lookupState.tour = t ? t.value : 'all';
          var box = $('#krxLookList'); if (box) box.innerHTML = lookupListHTML();
          var cnt = $('#krxLookCount');
          if (cnt) cnt.textContent = participantPool().filter(function(r){
            if (lookupState.tour !== 'all' && r.tour !== lookupState.tour) return false;
            var s = lookupState.q.replace(/\s+/g, '');
            return !s || String(r.name + r.club + r.division).replace(/\s+/g, '').indexOf(s) >= 0;
          }).length;
        };
        if (q) q.addEventListener('input', upd);
        if (t) t.addEventListener('change', upd);
        upd();
      }
    });
  }

  /* ==================================================================
     7) 명예의 전당 — 순위표 · 명예 기록
     ================================================================== */
  function rankTableHTML(mode){
    var st = rankState[mode] || {};
    var rows = ranking(mode);
    var serverRows = !!(st.status === 'ok' && st.rows && st.rows.length);
    var emptyOk = !!(st.status === 'ok' && st.rows && !st.rows.length);
    var chips = '<div class="krx-rank__chips">' +
      ['year:올해', 'all:전체 기간', 'month:이번 달'].map(function(x){
        var kv = x.split(':');
        return '<button class="krx-tab' + (kv[0] === mode ? ' on' : '') + '" type="button" data-krx-rank="' + kv[0] + '">' + kv[1] + '</button>';
      }).join('') + '</div>';
    var sync = '';
    if (serverRows){
      sync = '<div class="krx-sync"><span><b>집계 서버 연동 완료</b> — Supabase 전체 회원 집계입니다. 참가 확정 + 라운드 기록을 합산하고, 동점은 라운드 기록이 많은 순서입니다. 연락처는 공개되지 않습니다.</span></div>';
    } else if (emptyOk){
      sync = '<div class="krx-sync krx-sync--sample"><span><b>집계 서버 연동 완료</b> — 지금은 실제 참가·기록이 0건이라 시안 확인용 <span class="krx-badge krx-badge--demo">예시</span> 명단을 보여 드립니다. 실제 참가/기록이 쌓이면 이 자리에 실제 순위가 자동으로 표시됩니다.</span></div>';
    } else if (st.status === 'loading'){
      sync = '<div class="krx-sync"><span>전체 회원 집계를 불러오는 중입니다…</span></div>';
    } else if (st.status === 'error'){
      sync = '<div class="krx-sync krx-sync--err"><span><b>집계 서버에 연결하지 못했습니다</b> — 아래는 시안용 <span class="krx-badge krx-badge--demo">예시</span> 명단입니다. 잠시 뒤 다시 열면 자동으로 다시 시도합니다.</span></div>';
    }
    var basis = '<div class="krx-rank__basis">' +
      '<span class="krx-note__ico" aria-hidden="true"><svg class="krx-ico" viewBox="0 0 48 48"><use href="#kico-info"/></svg></span>' +
      '<span><b>집계 기준</b> — 전국대회 참가 확정 횟수 + 내 기록관 라운드 기록 횟수를 합산합니다. 동점은 라운드 기록이 많은 순서입니다.</span></div>';
    var head = sync + basis;
    if (!rows.length){
      return chips + head + '<div class="krx-empty">아직 집계된 참가·기록이 없습니다. 대회에 참가하거나 라운드 기록을 등록하면 순위에 오릅니다.</div>';
    }
    var body = rows.map(function(r, i){
      var medal = i === 0 ? '<span class="krx-medal">1</span>' : (i === 1 ? '<span class="krx-medal krx-medal--2">2</span>' : (i === 2 ? '<span class="krx-medal krx-medal--3">3</span>' : (i + 1)));
      return '<tr' + (r.me ? ' class="is-me"' : '') + '>' +
        '<td class="no">' + medal + '</td>' +
        '<td class="name"><b>' + esc(r.name) + '</b>' + (r.demo ? ' <span class="krx-badge krx-badge--demo" style="vertical-align:1px">예시</span>' : '') +
          '<small>' + esc(r.club || 'KPPGF 동호인') + '</small>' +
          '<small class="krx-hide-l">대회 참가 ' + r.entries + ' · 라운드 기록 ' + r.records + '</small></td>' +
        '<td class="num krx-hide-s">' + r.entries + '</td>' +
        '<td class="num krx-hide-s">' + r.records + '</td>' +
        '<td class="num">' + r.total + '</td>' +
      '</tr>';
    }).join('');
    var foot = serverRows
      ? 'Supabase 전체 회원 집계 · 방금 불러온 순위입니다.'
      : (emptyOk ? '실제 집계 0건 · 위 명단은 시안 확인용 예시입니다.'
        : 'KPPGF 창립 기념 예시 기록과 공개에 동의한 회원 기록을 합산한 순위입니다. 연락처는 공개되지 않습니다.');
    return chips + head +
      '<table class="krx-rank"><thead><tr><th style="width:56px">순위</th><th>이름 · 소속</th><th class="num krx-hide-s" style="width:84px">대회 참가</th><th class="num krx-hide-s" style="width:84px">라운드 기록</th><th class="num" style="width:76px">합계</th></tr></thead><tbody>' + body + '</tbody></table>' +
      '<div class="krx-total"><span>' + foot + '</span><span>상위 10명</span></div>' +
      '<button class="krx-more" type="button" data-krx-hofboard>홀인원 · 이글 · 최저타 명예 기록 보기 <span aria-hidden="true">›</span></button>';
  }

  function openRank(mode){
    var titles = { year:'올해의 우수 참여자', all:'활동 우수자 명단', month:'월별 우수 참여자' };
    var subs = { year:'올해 참가 확정 + 라운드 기록', all:'전체 기간 합산 순위', month:'이번 달 참가 + 기록' };
    openSheet({
      view:'rank', icon:ICO.trophy, title:titles[mode] || '명예의 전당', sub:subs[mode] || '',
      html: rankTableHTML(mode),
      after: function(){}
    });
    /* 총회원 집계 RPC — 캐시가 1분 넘었거나 아직 없으면 불러와서 표만 다시 그립니다. */
    var st = rankState[mode];
    if (st.status === 'loading') return;
    if (st.status === 'ok' && Date.now() - st.at < 60000) return;
    rankFetch(mode).then(function(){
      if (currentView !== 'rank') return;
      if ((sheetTitle.textContent || '') !== (titles[mode] || '명예의 전당')) return;
      var box = $('#krxSheetBody');
      if (!box) return;
      var top = box.scrollTop || 0;
      box.innerHTML = rankTableHTML(mode);
      box.scrollTop = top;
    });
  }

  function hofBoardView(filter){
    var board = [];
    try { board = (window.KronosRecords && window.KronosRecords.board) ? window.KronosRecords.board() : []; } catch (e){}
    var f = filter || 'all';
    var list = (board || []).filter(function(r){
      if (f === 'hio') return !!r.holeinone;
      if (f === 'eagle') return !!r.eagle;
      if (f === 'best') return !!r.best;
      return true;
    });
    var chips = '<div class="krx-rank__chips">' +
      [['all','전체'], ['hio','홀인원'], ['eagle','이글'], ['best','최저타']].map(function(x){
        return '<button class="krx-tab' + (x[0] === f ? ' on' : '') + '" type="button" data-krx-hof="' + x[0] + '">' + x[1] + '</button>';
      }).join('') + '</div>';
    var cards = list.map(function(r){
      var tag = r.holeinone ? ['홀인원','#C8AE7D'] : (r.eagle ? ['이글','#2E7A50'] : ['생애 최저타','#3D6E96']);
      var flags = [r.holeinone ? '홀인원' : '', r.eagle ? '이글' : '', r.best ? '생애 최저타' : ''].filter(Boolean).join(' · ');
      return '<article class="krx-hofcard" data-krx-cert="' + esc(r.id) + '" role="button" tabindex="0">' +
        '<div class="krx-hofcard__top">' +
          '<span class="krx-badge" style="color:' + tag[1] + ';border-color:' + tag[1] + '55;background:' + tag[1] + '14">' + tag[0] + '</span>' +
          '<small>' + esc(String(r.date || '').replace(/-/g, '.')) + '</small>' +
        '</div>' +
        '<h4>' + esc(r.name) + '</h4>' +
        '<small>' + esc(r.club || 'KPPGF 동호인') + '</small>' +
        '<div class="krx-hofcard__ach">◆ ' + esc(flags) + '</div>' +
        '<div class="krx-hofcard__meta"><span>' + esc(r.course || '') + '</span><span><b>' + (r.strokes || '—') + '</b>타 · ' + (r.type || 18) + '홀</span></div>' +
      '</article>';
    }).join('');
    return chips + (list.length ? '<div class="krx-hofgrid">' + cards + '</div>' :
      '<div class="krx-empty">이 부문에 등재된 기록이 아직 없습니다.</div>') +
      '<div class="krx-total"><span>카드를 누르면 공식 인증서를 미리 볼 수 있습니다.</span><span>' + list.length + '건</span></div>';
  }

  function openHofBoard(filter){
    openSheet({
      view:'hof-board', icon:ICO.medal, title:'명예 기록', sub:'홀인원 · 이글 · 생애 최저타',
      html: hofBoardView(filter),
      after: function(){}
    });
  }

  function openRecordRoom(){
    var room = $('#krxHofRoomSrc');
    if (!room) return;
    openSheet({
      view:'record-room', icon:ICO.apply, dark:true, title:'라운드 기록 등록', sub:'내 기록관 · 명예의 전당 연동',
      node: room
    });
  }

  /* ==================================================================
     8) 내 기록관 — 달력 · 통계 · 목표
     ================================================================== */
  var calState = { y: 0, m: 0, sel: '' };
  var statState = { mode: 'month' };

  function demoBanner(){
    if (demoOn && !hasMyData()){
      return '<div class="krx-srcnote"><b>체험 예시</b> 데이터로 보고 있습니다. 실제 기록은 로그인 후 라운드를 등록하면 쌓입니다.' +
        '<button type="button" data-krx-demooff>예시 끄기</button></div>';
    }
    if (!isLogged() && !demoOn){
      return '<div class="krx-srcnote"><b>로그인 전</b>에는 내 기록이 비어 있습니다. 화면을 먼저 보려면 예시 데이터로 확인해 보세요.' +
        '<button type="button" data-krx-demo>체험 예시 보기</button></div>';
    }
    return '';
  }

  function roundsOnDate(iso){
    return rounds().filter(function(r){ return r.date === iso; });
  }
  function entriesOnDate(iso){
    return entries().filter(function(e){ return e.date === iso; });
  }
  function markedDates(){
    var m = {};
    rounds().forEach(function(r){ m[r.date] = m[r.date] || {}; m[r.date].round = true; });
    entries().forEach(function(e){ if (e.date){ m[e.date] = m[e.date] || {}; m[e.date].tour = true; } });
    return m;
  }

  function calendarHTML(){
    if (!calState.y){ var n = new Date(); calState.y = n.getFullYear(); calState.m = n.getMonth(); }
    var y = calState.y, m = calState.m;
    var first = new Date(y, m, 1);
    var startDow = first.getDay();
    var daysIn = new Date(y, m + 1, 0).getDate();
    var prevDays = new Date(y, m, 0).getDate();
    var marks = markedDates();
    var t = today0();
    var cells = [];
    var dow = ['일','월','화','수','목','금','토'];
    dow.forEach(function(d, i){ cells.push('<div class="krx-cal__dow' + (i === 0 ? ' sun' : (i === 6 ? ' sat' : '')) + '">' + d + '</div>'); });
    for (var i = 0; i < startDow; i++){
      cells.push('<div class="krx-cal__day out">' + (prevDays - startDow + i + 1) + '</div>');
    }
    for (var d = 1; d <= daysIn; d++){
      var iso = y + '-' + pad2(m + 1) + '-' + pad2(d);
      var dowi = new Date(y, m, d).getDay();
      var mk = marks[iso] || {};
      var cls = 'krx-cal__day' + (dowi === 0 ? ' sun' : (dowi === 6 ? ' sat' : ''));
      if (t.getFullYear() === y && t.getMonth() === m && t.getDate() === d) cls += ' today';
      if (calState.sel === iso) cls += ' on';
      cells.push('<button class="' + cls + '" type="button" data-krx-cald="' + iso + '" aria-label="' + (m + 1) + '월 ' + d + '일">' +
        '<span>' + d + '</span>' +
        '<span class="krx-cal__dots">' +
          (mk.round ? '<i class="krx-cal__dot"></i>' : '') +
          (mk.tour ? '<i class="krx-cal__dot krx-cal__dot--tour"></i>' : '') +
        '</span></button>');
    }
    var tail = (7 - ((startDow + daysIn) % 7)) % 7;
    for (var z = 1; z <= tail; z++) cells.push('<div class="krx-cal__day out">' + z + '</div>');

    var selHtml = '';
    if (calState.sel){
      var rs = roundsOnDate(calState.sel), es = entriesOnDate(calState.sel);
      var dayItems = '';
      if (rs.length + es.length){
        dayItems += rs.map(function(r){
          return '<div class="krx-dayitem"><span class="krx-person__av" aria-hidden="true">⛳</span>' +
            '<span class="krx-dayitem__t"><b>' + esc(r.course) + '</b><small>라운드 · ' + (r.type || 18) + '홀' + (r.hio ? ' · 홀인원' : '') + (r.eagle ? ' · 이글' : '') + (r.best ? ' · 생애 최저타' : '') + '</small></span>' +
            '<span class="krx-dayitem__v">' + (r.strokes || '—') + '<em>타</em></span></div>';
        }).join('');
        dayItems += es.map(function(e){
          return '<div class="krx-dayitem"><span class="krx-person__av" aria-hidden="true">🏆</span>' +
            '<span class="krx-dayitem__t"><b>' + esc(e.name) + '</b><small>대회 참가 · ' + esc(e.division || '') + '</small></span>' +
            '<span class="krx-dayitem__v">' + esc(e.status || '참가') + '</span></div>';
        }).join('');
      } else {
        dayItems = '<div class="krx-dayitem"><span class="krx-dayitem__t"><b>기록이 없는 날입니다</b><small>다른 날짜를 눌러 확인해 보세요.</small></span></div>';
      }
      selHtml = '<div class="krx-daylist"><h4>' + esc(fullDate(calState.sel)) + ' 기록</h4>' + dayItems + '</div>';
    }
    return demoBanner() +
      '<div class="krx-cal">' +
        '<div class="krx-cal__hd"><b>' + y + '년 ' + (m + 1) + '월</b>' +
          '<div class="krx-cal__nav">' +
            '<button type="button" data-krx-cal="prev" aria-label="이전 달">‹</button>' +
            '<button type="button" data-krx-cal="next" aria-label="다음 달">›</button>' +
          '</div></div>' +
        '<div class="krx-cal__grid">' + cells.join('') + '</div>' +
        '<div class="krx-cal__legend"><span><i></i>라운드 기록</span><span><i class="tour"></i>대회 참가</span><span>날짜를 누르면 그날 기록이 열립니다</span></div>' +
      '</div>' + selHtml;
  }

  function series(mode){
    var rs = rounds().slice();
    var now = new Date();
    var out = [];
    var i, d;
    if (mode === 'day'){
      for (i = 13; i >= 0; i--){
        d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        var iso = ymd(d);
        var list = rs.filter(function(r){ return r.date === iso; });
        out.push({ key: iso, label: (d.getMonth() + 1) + '/' + d.getDate(), n: list.length, avg: avgStrokes(list) });
      }
    } else if (mode === 'year'){
      for (i = 4; i >= 0; i--){
        var yy = now.getFullYear() - i;
        var l2 = rs.filter(function(r){ return String(r.date).slice(0, 4) === String(yy); });
        out.push({ key: String(yy), label: yy + '년', n: l2.length, avg: avgStrokes(l2) });
      }
    } else {
      for (i = 11; i >= 0; i--){
        var mm = new Date(now.getFullYear(), now.getMonth() - i, 1);
        var ym = mm.getFullYear() + '-' + pad2(mm.getMonth() + 1);
        var l3 = rs.filter(function(r){ return String(r.date).slice(0, 7) === ym; });
        out.push({ key: ym, label: (mm.getMonth() + 1) + '월', n: l3.length, avg: avgStrokes(l3) });
      }
    }
    return out;
  }
  /* 36홀 기록은 18홀 기준으로 환산해 평균을 냅니다. */
  function avgStrokes(list){
    if (!list || !list.length) return 0;
    var s = 0;
    list.forEach(function(r){
      var v = Number(r.strokes) || 0;
      s += (Number(r.type) === 36 ? v / 2 : v);
    });
    return Math.round((s / list.length) * 10) / 10;
  }
  function best18(list){
    if (!list || !list.length) return 0;
    var b = 9999;
    list.forEach(function(r){
      var v = Number(r.strokes) || 0;
      if (!v) return;
      v = (Number(r.type) === 36 ? v / 2 : v);
      if (v < b) b = v;
    });
    return b === 9999 ? 0 : Math.round(b * 10) / 10;
  }

  function chartSVG(mode){
    var data = series(mode);
    var W = 720, H = 250, L = 44, R = 60, T = 26, B = 34;
    var iw = W - L - R, ih = H - T - B;
    var maxN = Math.max(2, Math.max.apply(null, data.map(function(d){ return d.n; })));
    var strokes = data.filter(function(d){ return d.avg > 0; }).map(function(d){ return d.avg; });
    var minA = strokes.length ? Math.min.apply(null, strokes) : 50;
    var maxA = strokes.length ? Math.max.apply(null, strokes) : 80;
    if (maxA - minA < 6){ maxA = minA + 6; }
    var pad = Math.max(3, (maxA - minA) * 0.35);
    var lo = Math.floor(minA - pad), hi = Math.ceil(maxA + pad);
    var step = iw / data.length;
    var barW = Math.min(38, step * 0.46);
    var s = '<svg class="krx-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="라운드 수와 평균 타수 그래프">';
    s += '<defs><linearGradient id="krxBarGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8FCBA5"/><stop offset="1" stop-color="#2E7A50"/></linearGradient>' +
      '<linearGradient id="krxGaugeGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2E7A50"/><stop offset="1" stop-color="#C8AE7D"/></linearGradient></defs>';
    /* 가로 기준선 */
    var lastLabel = null;
    for (var g = 0; g <= 3; g++){
      var gy = T + (ih / 3) * g;
      s += '<line class="krx-chart__axis" x1="' + L + '" y1="' + gy + '" x2="' + (W - R) + '" y2="' + gy + '"/>';
      var v = Math.round(maxN - (maxN / 3) * g);
      if (v !== lastLabel){
        s += '<text class="krx-chart__lbl" x="' + (L - 8) + '" y="' + (gy + 4) + '" text-anchor="end">' + v + '</text>';
        lastLabel = v;
      }
    }
    data.forEach(function(d, i){
      var cx = L + step * i + step / 2;
      var bh = d.n ? Math.max(4, (d.n / maxN) * ih) : 0;
      if (bh){
        s += '<rect class="krx-chart__bar" x="' + (cx - barW / 2) + '" y="' + (T + ih - bh) + '" width="' + barW + '" height="' + bh + '" rx="5"/>';
        s += '<text class="krx-chart__val" x="' + cx + '" y="' + (T + ih - bh - 6) + '" text-anchor="middle">' + d.n + '</text>';
      }
      s += '<text class="krx-chart__lbl" x="' + cx + '" y="' + (H - 10) + '" text-anchor="middle">' + esc(d.label) + '</text>';
    });
    /* 평균 타수 선 */
    var pts = [];
    data.forEach(function(d, i){
      if (!d.avg) return;
      var cx = L + step * i + step / 2;
      var y = T + ih - ((d.avg - lo) / (hi - lo)) * ih;
      pts.push([cx, y, d.avg]);
    });
    if (pts.length > 1){
      s += '<path class="krx-chart__line" d="M' + pts.map(function(p){ return p[0] + ' ' + p[1]; }).join(' L ') + '"/>';
    }
    pts.forEach(function(p){
      s += '<circle class="krx-chart__dot" cx="' + p[0] + '" cy="' + p[1] + '" r="3.6"><title>' + p[2] + '타</title></circle>';
    });
    /* 오른쪽 축 — 평균 타수 눈금 */
    if (strokes.length){
      [['hi', hi], ['mid', Math.round((hi + lo) / 2)], ['lo', lo]].forEach(function(t){
        var y = T + ih - ((t[1] - lo) / (hi - lo)) * ih;
        s += '<text class="krx-chart__lbl" x="' + (W - R + 7) + '" y="' + (y + 4) + '" fill="#B4924F" font-size="10.5">' + t[1] + '타</text>';
      });
    }
    s += '</svg>';
    return s;
  }

  function statsHTML(){
    var rs = rounds();
    var total = rs.length;
    var avg = avgStrokes(rs);
    var best = best18(rs);
    var tourN = entries().length;
    var seg = '<div class="krx-seg" role="group" aria-label="통계 기간">' +
      [['day','일별'], ['month','월별'], ['year','연별']].map(function(x){
        return '<button type="button" class="' + (statState.mode === x[0] ? 'on' : '') + '" data-krx-stat="' + x[0] + '">' + x[1] + '</button>';
      }).join('') + '</div>';
    return demoBanner() + seg +
      '<div class="krx-sumbar">' +
        '<div><b>' + total + '</b><small>총 라운드</small></div>' +
        '<div><b>' + (avg || '—') + '</b><small>평균 타수</small></div>' +
        '<div><b>' + (best || '—') + '</b><small>최저 타수</small></div>' +
        '<div><b>' + tourN + '</b><small>대회 참가</small></div>' +
      '</div>' +
      '<div class="krx-chartwrap">' + chartSVG(statState.mode) +
        '<div class="krx-chart__legend"><span><i></i>라운드 수</span><span><i class="line"></i>평균 타수</span></div>' +
      '</div>' +
      (total ? '' : '<div class="krx-empty" style="margin-top:14px">라운드 기록이 쌓이면 일별·월별·연별 그래프가 채워집니다.</div>');
  }

  var GOALS_KEY = 'kronos_goals_v1';
  function loadGoals(){
    var all = readJSON(localStorage, GOALS_KEY) || {};
    var g = all[userKey()] || {};
    return {
      rounds: Number(g.rounds) || 50,
      strokes: Number(g.strokes) || 68,
      entries: Number(g.entries) || 4
    };
  }
  function saveGoals(g){
    var all = readJSON(localStorage, GOALS_KEY) || {};
    all[userKey()] = g;
    try { localStorage.setItem(GOALS_KEY, JSON.stringify(all)); return true; } catch (e){ return false; }
  }
  function actualGoals(){
    var y = new Date().getFullYear();
    var rs = rounds().filter(function(r){ return String(r.date).slice(0, 4) === String(y); });
    var es = entries().filter(function(e){ return String(e.date).slice(0, 4) === String(y); });
    return { rounds: rs.length, strokes: avgStrokes(rs), entries: es.length };
  }
  var gaugeSeq = 0;
  function gauge(pct, label, sub){
    var r = 42, c = 2 * Math.PI * r;
    var p = Math.max(0, Math.min(100, pct));
    var gid = 'krxGaugeGrad' + (++gaugeSeq);
    return '<div class="krx-gauge">' +
      '<svg viewBox="0 0 110 110" aria-hidden="true">' +
        '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2E7A50"/><stop offset="1" stop-color="#C8AE7D"/></linearGradient></defs>' +
        '<circle class="krx-gauge__track" cx="55" cy="55" r="' + r + '"/>' +
        '<circle class="krx-gauge__fill" cx="55" cy="55" r="' + r + '" style="stroke:url(#' + gid + ')" stroke-dasharray="' + c + '" stroke-dashoffset="' + (c * (1 - p / 100)) + '"/>' +
        '<text class="krx-gauge__pct" x="55" y="61" text-anchor="middle" font-size="20">' + Math.round(pct) + '%</text>' +
      '</svg>' +
      '<b>' + esc(label) + '</b><small>' + esc(sub) + '</small></div>';
  }
  function goalsHTML(){
    var g = loadGoals(), a = actualGoals();
    var p1 = g.rounds ? (a.rounds / g.rounds) * 100 : 0;
    var p2 = (a.strokes && g.strokes) ? (g.strokes / a.strokes) * 100 : 0;
    var p3 = g.entries ? (a.entries / g.entries) * 100 : 0;
    return demoBanner() +
      '<div class="krx-goals">' +
        gauge(p1, '연간 라운드', a.rounds + ' / ' + g.rounds + '회') +
        gauge(p2, '평균 타수', (a.strokes || '—') + ' / 목표 ' + g.strokes + '타') +
        gauge(p3, '대회 참가', a.entries + ' / ' + g.entries + '회') +
      '</div>' +
      '<div class="krx-goalform">' +
        '<h4>목표 설정</h4>' +
        '<p>올해 목표를 직접 정하면 실제 기록과 비교해 달성률을 보여 드립니다. 저장한 목표는 이 브라우저에 보관됩니다.</p>' +
        '<div class="krx-goalform__grid">' +
          '<div class="krx-field"><label for="krxGoalRounds">연간 라운드 수</label><input id="krxGoalRounds" type="number" min="1" max="365" inputmode="numeric" value="' + g.rounds + '" /><span>예: 50회</span></div>' +
          '<div class="krx-field"><label for="krxGoalStrokes">목표 평균 타수</label><input id="krxGoalStrokes" type="number" min="40" max="150" inputmode="numeric" value="' + g.strokes + '" /><span>낮을수록 달성률이 올라갑니다</span></div>' +
          '<div class="krx-field"><label for="krxGoalEntries">대회 참가 횟수</label><input id="krxGoalEntries" type="number" min="1" max="50" inputmode="numeric" value="' + g.entries + '" /><span>예: 4회</span></div>' +
        '</div>' +
        '<div class="krx-goalform__acts">' +
          '<span class="krx-goalform__msg" id="krxGoalMsg"></span>' +
          '<button class="krx-goldbtn" type="button" data-krx-goalsave>목표 저장</button>' +
        '</div>' +
      '</div>';
  }

  /* ==================================================================
     9) 이벤트 배선
     ================================================================== */
  function viewKicker(){
    var v = currentView;
    if (v === 'calendar') return '<span>' + demoBanner() + '</span>';
    return '';
  }

  function openMine(which){
    if (which === 'calendar'){
      openSheet({ view:'calendar', icon:ICO.calendar, title:'참여 이력', sub:'월별 달력 · 날짜를 누르면 그날 기록', html: calendarHTML() });
    } else if (which === 'stats'){
      openSheet({ view:'stats', icon:ICO.chart, title:'나의 활동 통계', sub:'일별 · 월별 · 연별 라운드와 평균 타수', html: statsHTML() });
    } else if (which === 'goals'){
      openSheet({ view:'goals', icon:ICO.target, title:'나의 목표 달성 현황', sub:'목표 대비 달성률', html: goalsHTML() });
    }
  }

  function refreshCurrentView(){
    if (!sheetOpen || !currentView) return;
    if (currentView === 'calendar'){
      sheetBody.innerHTML = calendarHTML();
    } else if (currentView === 'stats'){
      sheetBody.innerHTML = statsHTML();
    } else if (currentView === 'goals'){
      sheetBody.innerHTML = goalsHTML();
    } else if (currentView === 'lookup'){
      var m = $('#krxLookMine'); if (m) m.innerHTML = lookupMineHTML();
      var l = $('#krxLookList'); if (l) l.innerHTML = lookupListHTML();
    } else if (currentView === 'rank'){
      var r = sheetBody.querySelector('.krx-rank__chips');
      var mode = 'year';
      if (r){ var on = r.querySelector('.on'); if (on && on.getAttribute('data-krx-rank')) mode = on.getAttribute('data-krx-rank'); }
      sheetBody.innerHTML = rankTableHTML(mode);
    } else if (currentView === 'hof-board'){
      var c = sheetBody.querySelector('.krx-rank__chips .on');
      var f = c ? c.getAttribute('data-krx-hof') : 'all';
      sheetBody.innerHTML = hofBoardView(f);
    }
  }

  function findNotice(id){ return noticesBy('all').filter(function(n){ return n.id === id; })[0]; }

  function openCertById(id){
    try {
      var board = (window.KronosRecords && window.KronosRecords.board) ? window.KronosRecords.board() : [];
      var rec = (board || []).filter(function(r){ return String(r.id) === String(id); })[0];
      if (rec && window.KronosRecords.openCert) window.KronosRecords.openCert(rec, false);
    } catch (e){}
  }

  function wire(){
    /* 섹션 공통 클릭 */
    document.addEventListener('click', function(e){
      var t = e.target;
      if (!t || !t.closest) return;

      var ncat = t.closest('[data-krx-ncat]');
      if (ncat){
        nState.cat = ncat.getAttribute('data-krx-ncat') || 'all';
        nState.shown = 5;
        paintNotices();
        return;
      }
      if (t.closest('[data-krx-tournotice-more]')){
        tourNoticeShown += 5;
        sheetBody.innerHTML = tourNoticeHTML();
        return;
      }
      if (t.closest('#krxNoticeMore')){
        nState.shown += 5;
        paintNotices();
        return;
      }
      var nrow = t.closest('[data-krx-notice]');
      if (nrow){
        openNotice(nrow.getAttribute('data-krx-notice'));
        return;
      }
      var tour = t.closest('[data-krx-tour]');
      if (tour){
        var w = tour.getAttribute('data-krx-tour');
        if (w === 'notice-all'){
          closeSheet(true);
          var sec = $('#notice');
          if (sec && sec.scrollIntoView) sec.scrollIntoView({ behavior:'smooth', block:'start' });
          nState.cat = 'all'; nState.shown = 5; paintNotices();
          return;
        }
        openTourView(w);
        return;
      }
      var rank = t.closest('[data-krx-rank]');
      if (rank){ openRank(rank.getAttribute('data-krx-rank')); return; }
      if (t.closest('[data-krx-hofboard]')){ openHofBoard('all'); return; }
      var hf = t.closest('[data-krx-hof]');
      if (hf){
        var f = hf.getAttribute('data-krx-hof');
        var wrap = $('#krxSheetBody');
        if (wrap) wrap.innerHTML = hofBoardView(f);
        return;
      }
      var cert = t.closest('[data-krx-cert]');
      if (cert){ openCertById(cert.getAttribute('data-krx-cert')); return; }
      if (t.closest('[data-krx-recordadd]')){ openRecordRoom(); return; }
      var mine = t.closest('[data-krx-mine]');
      if (mine){ openMine(mine.getAttribute('data-krx-mine')); return; }
      if (t.closest('[data-krx-close]')){ closeSheet(); return; }
      if (t.closest('[data-krx-lb]')){
        closeSheet(true);
        var b = $('#lbOpen'); if (b) b.click();
        return;
      }

      /* 조회 탭 */
      var lt = t.closest('[data-krx-looktab]');
      if (lt){
        var which = lt.getAttribute('data-krx-looktab');
        $$('[data-krx-looktab]').forEach(function(x){ x.classList.toggle('on', x === lt); });
        var mm = $('#krxLookMine'), aa = $('#krxLookAll');
        if (mm) mm.hidden = which !== 'mine';
        if (aa) aa.hidden = which !== 'all';
        return;
      }

      /* 달력 */
      var cn = t.closest('[data-krx-cal]');
      if (cn){
        var dir = cn.getAttribute('data-krx-cal');
        var y = calState.y, m = calState.m;
        if (dir === 'prev'){ m--; if (m < 0){ m = 11; y--; } }
        else { m++; if (m > 11){ m = 0; y++; } }
        calState.y = y; calState.m = m; calState.sel = '';
        if (sheetBody) sheetBody.innerHTML = calendarHTML();
        return;
      }
      var cd = t.closest('[data-krx-cald]');
      if (cd){
        calState.sel = cd.getAttribute('data-krx-cald');
        if (sheetBody) sheetBody.innerHTML = calendarHTML();
        return;
      }

      /* 통계 */
      var st = t.closest('[data-krx-stat]');
      if (st){
        statState.mode = st.getAttribute('data-krx-stat') || 'month';
        if (sheetBody) sheetBody.innerHTML = statsHTML();
        return;
      }

      /* 목표 */
      if (t.closest('[data-krx-goalsave]')){
        var gg = {
          rounds: Number(($('#krxGoalRounds') || {}).value) || 1,
          strokes: Number(($('#krxGoalStrokes') || {}).value) || 68,
          entries: Number(($('#krxGoalEntries') || {}).value) || 1
        };
        var ok = saveGoals(gg);
        var msg = $('#krxGoalMsg');
        if (msg) msg.textContent = ok ? '목표를 저장했습니다 · ' + (isLogged() ? '내 계정 기준' : '이 브라우저 기준') : '저장하지 못했습니다. 잠시 후 다시 시도해 주세요.';
        if (ok && sheetBody){
          var scroll = sheetBody.scrollTop;
          sheetBody.innerHTML = goalsHTML();
          sheetBody.scrollTop = scroll;
          var m2 = $('#krxGoalMsg'); if (m2) m2.textContent = '목표를 저장했습니다 · ' + (isLogged() ? '내 계정 기준' : '이 브라우저 기준');
        }
        return;
      }

      /* 체험 예시 */
      if (t.closest('[data-krx-demo]')){
        demoOn = true;
        refreshCurrentView();
        return;
      }
      if (t.closest('[data-krx-demooff]')){
        demoOn = false;
        refreshCurrentView();
        return;
      }
    });

    /* 키보드: 카드 열기 */
    document.addEventListener('keydown', function(e){
      if (e.key === 'Enter' || e.key === ' '){
        var el = document.activeElement;
        if (el && el.getAttribute && el.getAttribute('data-krx-cert')){
          e.preventDefault();
          openCertById(el.getAttribute('data-krx-cert'));
        }
      }
      if (e.key === 'Escape'){
        if (!sheetOpen) return;
        var higher = ['#entryModal.on', '#grpView.on', '#certModal.on', '#CertModal.on', '.cert-scrim.on'];
        for (var i = 0; i < higher.length; i++){
          if ($(higher[i])) return;
        }
        closeSheet();
      }
    });

    if (scrim) scrim.addEventListener('click', function(){ closeSheet(); });
    var x = $('#krxSheetX');
    if (x) x.addEventListener('click', function(){ closeSheet(); });

    /* 공개 조편성 공지가 늦게 로드되면 목록을 다시 그립니다. */
    if (window.KronosDB && window.KronosDB.addContentHandler){
      window.KronosDB.addContentHandler(function(){ paintNotices(); });
    }
    document.addEventListener('kronos:session', function(){
      paintNotices();
      if (sheetOpen) refreshCurrentView();
    });
  }

  function init(){
    sheet = $('#krxSheet');
    scrim = $('#krxScrim');
    sheetBody = $('#krxSheetBody');
    sheetTitle = $('#krxSheetTitle');
    sheetSub = $('#krxSheetSub');
    sheetIco = $('#krxSheetIco');
    if (!sheet) return;
    paintNotices();
    wire();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.KronosUI = {
    openNotice: openNotice,
    openTour: openTourView,
    openRank: openRank,
    openHofBoard: openHofBoard,
    openRecordRoom: openRecordRoom,
    openMine: openMine,
    close: closeSheet,
    notices: function(){ return noticesBy('all'); },
    ranking: function(mode){ return ranking(mode || 'all'); },
    demo: function(on){ demoOn = on !== false; }
  };
})();

/* ---------- block 14 (원본 index.html 28535행) ---------- */
/* ===== KRONOS APPLICANT PREFILL (preview only) ===== */
/* ============================================================
   KRONOS 미리보기 전용 — 대회 참가 '참가자 정보' 자동 채움 / 회원정보 저장
   · 회원정보에 있는 값(이름·생년월일·성별·휴대폰)은 자동 채움 (소속 입력란은 제거, 거주 지역은 접수 모달에서 필수)
   · 회원정보에 없는 값은 빈 칸 → 사용자가 직접 입력해 접수
   · 접수 시 새로 입력·수정한 값이 있으면 kronos_member_update_profile 로
     회원정보에 먼저 저장한 뒤 원래 접수(kronos_entry_submit)를 그대로 진행
   · 원본 documents/kronos-homepage/index.html 은 건드리지 않습니다.
   ============================================================ */
(function(){
  'use strict';
  if (window.__krxApplicant) return;
  window.__krxApplicant = true;

  var MEMBER_KEY = 'kronos_member_v1', SESSION_KEY = 'kronos_session_v1';
  var KEYS = ['name', 'birth', 'gender', 'phone'];
  var SEL = { name:'#kaxName', birth:'#kaxBirth', gender:'#kaxGender', phone:'#kaxPhone' };
  var busy = false, bypass = false;

  function q(sel){ return document.querySelector(sel); }
  function rd(k){ try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e){ return null; } }
  function wr(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch (e){} }
  function session(){ return rd(SESSION_KEY); }
  function member(){ return rd(MEMBER_KEY); }
  function digits(v){ return String(v == null ? '' : v).replace(/\D/g, ''); }
  function norm(s){ return String(s == null ? '' : s).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim(); }
  function fmtPhone(v){
    var d = digits(v);
    if (d.length === 11) return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
    if (d.length === 10) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
    return String(v || '');
  }
  function isoOf(v){
    var d = digits(v);
    if (d.length === 8) return d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6, 8);
    return String(v || '').trim();
  }
  /* '1972-06-09' / '19720609' / '720609' → 'YYYY-MM-DD' (없거나 틀리면 '') */
  function birthIso(raw){
    var d = digits(raw);
    if (!d) return '';
    var y, m, day;
    if (d.length === 8){ y = Number(d.slice(0, 4)); m = Number(d.slice(4, 6)); day = Number(d.slice(6, 8)); }
    else if (d.length === 6){
      var yy = Number(d.slice(0, 2));
      y = (yy <= new Date().getFullYear() % 100) ? 2000 + yy : 1900 + yy;
      m = Number(d.slice(2, 4)); day = Number(d.slice(4, 6));
    } else return '';
    var dt = new Date(y, m - 1, day);
    if (!y || dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== day) return '';
    var p = function(n){ return (n < 10 ? '0' : '') + n; };
    return y + '-' + p(m) + '-' + p(day);
  }
  function genderOf(v){
    var s = norm(v);
    if (!s) return '';
    if (/^(남|남성|male|m)$/i.test(s)) return '남';
    if (/^(여|여성|female|f)$/i.test(s)) return '여';
    return '';
  }
  function profile(){
    var s = session() || {}, m = member() || {};
    var same = m && digits(m.phone) === digits(s.phone || s.id || '');
    var base = same ? m : (m || {});
    return {
      name: norm(s.name || base.name || ''),
      birth: birthIso(s.birth || base.birth || '') || isoOf(s.birth || base.birth || ''),
      gender: genderOf(base.gender || s.gender || ''),
      phone: digits(s.phone || s.id || base.phone || ''),
      member: base
    };
  }

  function field(k){ return q(SEL[k]); }
  function val(k){
    var el = field(k);
    if (!el) return '';
    return el.tagName === 'SELECT' ? el.value : norm(el.value);
  }
  function put(k, v){
    var el = field(k);
    if (!el) return;
    if (el.tagName === 'SELECT'){
      el.value = v || '';
      if (el.value !== (v || '')) el.value = '';
    } else {
      el.value = v || '';
    }
    if (el.value) el.dataset.prefilled = '1';
    else delete el.dataset.prefilled;
  }

  /* 프로필 → 폼. 비어 있는 칸은 그대로 두고(직접 입력), 자동 채운 칸은 최신 값으로 갱신. */
  function prefill(){
    var p = profile();
    KEYS.forEach(function(k){
      var el = field(k);
      if (!el) return;
      var v = k === 'phone' ? fmtPhone(p.phone) : p[k];
      if (el.dataset.prefilled === '1'){ put(k, v); return; }
      if (!norm(el.value)) put(k, v);
    });
    updateNote();
  }

  /* 저장 직후: 방금 저장한 값으로 칸을 정리(720609 → 1972-06-09)하고 자동 채움 상태로 표시 */
  function refreshAll(){
    var p = profile();
    KEYS.forEach(function(k){ put(k, k === 'phone' ? fmtPhone(p.phone) : p[k]); });
  }

  function filledCount(){
    return KEYS.filter(function(k){
      var el = field(k);
      return el && norm(el.value);
    }).length;
  }
  function updateNote(msg, tone){
    var n = q('#kaxNote');
    if (!n) return;
    var p = profile();
    var missing = KEYS.filter(function(k){ return !norm((field(k) || {}).value); });
    var nameMissing = !norm((field('name') || {}).value);
    if (!msg){
      if (filledCount() === 0){
        msg = '로그인 정보에서 참가자 정보를 찾지 못했습니다. 4개 항목을 직접 입력해 주세요.';
      } else if (!missing.length){
        msg = '회원정보에서 4개 항목을 모두 채웠습니다. 접수 전에 한 번 더 확인해 주세요.';
      } else {
        msg = '회원정보에 없는 ' + missing.length + '개 항목(' +
          missing.map(function(k){ return ({ name:'이름', birth:'생년월일', gender:'성별', phone:'휴대폰' })[k]; }).join('·') +
          ')은 직접 입력해 주세요. 입력한 값은 접수와 함께 회원정보에 저장됩니다.';
      }
      if (nameMissing) msg = '이름은 필수입니다. ' + msg;
    }
    n.textContent = msg;
    n.dataset.tone = tone || '';
  }

  function collect(){
    return {
      name: val('name'),
      birth: val('birth'),
      birthIso: birthIso(val('birth')),
      gender: val('gender'),
      phone: digits(val('phone'))
    };
  }
  function validate(){
    var c = collect();
    if (!c.name) return '이름을 입력해 주세요.';
    if (c.birthIso === '' && digits(c.birth)) return '생년월일을 1972-06-09 또는 720609 형식으로 입력해 주세요.';
    if (c.phone && (c.phone.length < 10 || c.phone.length > 11)) return '휴대폰 번호를 정확히 입력해 주세요 (010-0000-0000).';
    return '';
  }
  /* 프로필과 달라진 값만 추립니다. 없으면 null → 원래 접수 흐름 그대로 */
  function changes(){
    var p = profile(), c = collect(), out = {};
    if (c.name && c.name !== p.name) out.name = c.name;
    if (c.birthIso && c.birthIso !== p.birth) out.birth = c.birthIso;
    if (c.gender && c.gender !== p.gender) out.gender = c.gender;
    if (c.phone && c.phone !== p.phone) out.phone = c.phone;
    return Object.keys(out).length ? out : null;
  }

  function applyLocal(ch){
    var s = session() || {}, m = member() || {};
    var next = Object.assign({}, m);
    if (ch.name !== undefined) next.name = ch.name;
    if (ch.birth !== undefined) next.birth = ch.birth;
    if (ch.gender !== undefined) next.gender = ch.gender;
    if (ch.phone !== undefined) next.phone = ch.phone;
    wr(MEMBER_KEY, next);
    var ns = Object.assign({}, s);
    if (ch.name !== undefined) ns.name = ch.name;
    if (ch.birth !== undefined) ns.birth = ch.birth;
    if (ch.gender !== undefined) ns.gender = ch.gender;
    if (ch.phone !== undefined){ ns.phone = ch.phone; if (digits(s.id) === digits(s.phone)) ns.id = ch.phone; }
    wr(SESSION_KEY, ns);
  }

  function saveProfile(ch){
    var s = session() || {}, m = member() || {};
    var oldPhone = digits(s.phone || s.id || m.phone || '');
    var payload = {
      p_old_phone: oldPhone,
      p_password_hash: String(s.hash || ''),
      p_new_phone: ch.phone || oldPhone,
      p_name: ch.name || norm(m.name || s.name || ''),
      p_address: m.address || '',
      p_address_detail: m.addressDetail || m.address_detail || '',
      p_gender: ch.gender !== undefined ? ch.gender : (m.gender || ''),
      p_birth: ch.birth !== undefined ? ch.birth : (m.birth || ''),
      p_email: m.email || '',
      p_club: m.club || '',
      p_region: m.region || '',
      p_tier: m.tier || ''
    };
    var done = function(saved){ applyLocal(ch); return { ok: true, saved: saved }; };
    var db = window.KronosDB;
    if (!db || !db.rpc || !s.hash) return Promise.resolve(done('local'));
    return db.rpc('kronos_member_update_profile', payload).then(function(r){
      var d = (r && r.data) || {};
      if (r && r.ok && d && d.ok && d.member){
        var mem = d.member;
        wr(MEMBER_KEY, mem);
        var ns = Object.assign({}, s);
        ns.name = mem.name || ns.name;
        ns.phone = digits(mem.phone || ns.phone);
        if (digits(s.id) === digits(s.phone)) ns.id = ns.phone;
        ns.birth = mem.birth || ns.birth;
        ns.gender = mem.gender || ns.gender;
        wr(SESSION_KEY, ns);
        return { ok: true, saved: 'server' };
      }
      if (d && d.error === 'DUPLICATE_PHONE') return { ok: false, error: '이미 가입된 휴대폰 번호입니다. 다른 번호를 사용해 주세요.' };
      if (d && d.error === 'INVALID_PHONE') return { ok: false, error: '휴대폰 번호를 정확히 입력해 주세요.' };
      if (d && d.error === 'INVALID_NAME') return { ok: false, error: '이름을 입력해 주세요.' };
      /* 미리보기·오프라인·체험 세션: 이 브라우저에만 저장하고 접수는 계속 진행 */
      return done('local');
    }).catch(function(){ return done('local'); });
  }

  function showErr(msg){
    var e = q('#entryErr');
    if (!e) return;
    e.textContent = msg || '';
    e.classList.toggle('on', !!msg);
  }
  function refreshHeader(){
    var s = session() || {}, m = member() || {};
    var nm = norm(s.name || m.name || '') || '회원';
    var region = norm(m.region || s.region || '');
    var phone = digits(s.phone || s.id || m.phone || '');
    var set = function(sel, txt){ var el = q(sel); if (el) el.textContent = txt; };
    set('#entryAv', nm.slice(0, 1));
    set('#entryName', nm + ' 님');
    set('#entryClub', [region || '거주 지역 미등록', phone ? fmtPhone(phone) : ''].filter(Boolean).join(' · '));
  }
  function needsRepaint(){
    var dv = q('#entryDivision');
    return !!(dv && dv.options && dv.options[dv.selectedIndex] && dv.options[dv.selectedIndex].disabled);
  }
  /* 나이·부문 규칙이 새 생년월일로 다시 계산되어야 할 때만 접수 모달을 다시 그립니다. */
  function reopenEntry(){
    var title = norm((q('#entryTourName') || {}).textContent || '');
    var cards = Array.prototype.slice.call(document.querySelectorAll('[data-tour-card]'));
    var card = cards.filter(function(c){
      var h = c.querySelector('h3');
      return h && norm(h.textContent) === title;
    })[0];
    var btn = card && card.querySelector('.trn-apply');
    if (btn) btn.click();
  }

  function setBusy(on){
    var b = q('#entrySubmit');
    if (!b) return;
    if (on){ b.dataset.krxLabel = b.textContent; b.disabled = true; b.textContent = '회원정보 저장 중…'; }
    else { b.disabled = false; b.textContent = b.dataset.krxLabel || '접수 완료하기'; }
  }

  /* 접수 버튼: 프로필과 다른 값이 있으면 회원정보 저장 → 원래 접수 진행 */
  document.addEventListener('click', function(e){
    var btn = e.target && e.target.closest ? e.target.closest('#entrySubmit') : null;
    if (!btn || bypass || busy) return;
    var err = validate();
    if (err){ e.preventDefault(); e.stopImmediatePropagation(); showErr(err); updateNote(err, 'miss'); return; }
    var ch = changes();
    if (!ch) return;
    e.preventDefault(); e.stopImmediatePropagation();
    busy = true; setBusy(true); showErr('');
    updateNote('회원정보에 저장하는 중입니다…');
    saveProfile(ch).then(function(r){
      busy = false; setBusy(false);
      if (!r.ok){ showErr(r.error || '회원정보를 저장하지 못했습니다.'); updateNote(r.error || '', 'miss'); return; }
      refreshAll();
      refreshHeader();
      updateNote(r.saved === 'server'
        ? '회원정보에 저장했습니다. 접수를 계속합니다.'
        : '미리보기 · 입력한 값을 이 브라우저에 저장했습니다. 접수를 계속합니다.', 'ok');
      if (needsRepaint()){ reopenEntry(); return; }
      bypass = true;
      try { btn.click(); } finally { setTimeout(function(){ bypass = false; }, 400); }
    });
  }, true);

  function onEdit(e){
    var t = e.target;
    if (!t || !t.getAttribute || t.getAttribute('data-kax') === null) return;
    delete t.dataset.prefilled;
    showErr('');
    updateNote();
  }
  function wire(){
    var box = q('#krxApplicant');
    if (box && !box.dataset.wired){
      box.dataset.wired = '1';
      box.addEventListener('input', onEdit);
      box.addEventListener('change', onEdit);
    }
    var modal = q('#entryModal');
    if (modal && !modal.dataset.wired){
      modal.dataset.wired = '1';
      var mo = new MutationObserver(function(){
        if (modal.classList.contains('on')) setTimeout(prefill, 40);
      });
      mo.observe(modal, { attributes: true, attributeFilter: ['class'] });
    }
    document.addEventListener('kronos:session', function(){ setTimeout(prefill, 0); });
    prefill();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})();

/* ---------- block 15 (원본 index.html 28875행) ---------- */
/* 룰 사전 상단 연맹 슬라이드 확대 뷰어 (2026-12-05 추가) */
(function(){
  var lb = document.getElementById('krsLb');
  var openBtn = document.getElementById('krsOpen');
  if (!lb || !openBtn) return;
  var img = document.getElementById('krsLbImg');
  var frame = document.getElementById('krsLbFrame');
  var btnClose = document.getElementById('krsLbClose');
  var btnIn = document.getElementById('krsLbIn');
  var btnOut = document.getElementById('krsLbOut');
  var btnFit = document.getElementById('krsLbFit');
  var MAX = 6, scale = 1, tx = 0, ty = 0, lastFocus = null;
  var drag = null, pinch = null, touchStart = null, lastTap = 0, touchZoomAt = 0;

  function clamp(v, a, b){ return v < a ? a : (v > b ? b : v); }
  function apply(){
    img.style.transform = 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px) scale(' + scale.toFixed(3) + ')';
    frame.style.cursor = scale > 1.01 ? 'grab' : 'zoom-in';
  }
  function bound(){
    var w = img.clientWidth, h = img.clientHeight;
    var mx = Math.max(0, (w * (scale - 1)) / 2), my = Math.max(0, (h * (scale - 1)) / 2);
    tx = clamp(tx, -mx, mx); ty = clamp(ty, -my, my);
  }
  function reset(){ scale = 1; tx = 0; ty = 0; apply(); }
  function zoomTo(ns, cx, cy){
    ns = clamp(ns, 1, MAX);
    if (cx === undefined){ cx = 0; cy = 0; }
    var k = ns / scale;
    tx = cx - (cx - tx) * k;
    ty = cy - (cy - ty) * k;
    scale = ns;
    if (scale <= 1.001){ tx = 0; ty = 0; scale = 1; }
    bound(); apply();
  }
  function open(){
    lastFocus = document.activeElement;
    lb.classList.add('on');
    lb.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    reset();
    setTimeout(function(){ try { btnClose.focus(); } catch (e){} }, 40);
  }
  function close(){
    lb.classList.remove('on');
    lb.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    drag = null; pinch = null; touchStart = null;
    reset();
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  openBtn.addEventListener('click', open);
  btnClose.addEventListener('click', close);
  btnFit.addEventListener('click', reset);
  btnIn.addEventListener('click', function(){ zoomTo(scale * 1.5); });
  btnOut.addEventListener('click', function(){ zoomTo(scale / 1.5); });

  document.addEventListener('keydown', function(e){
    if (!lb.classList.contains('on')) return;
    if (e.key === 'Escape'){ close(); }
    else if (e.key === '+' || e.key === '='){ e.preventDefault(); zoomTo(scale * 1.4); }
    else if (e.key === '-' || e.key === '_'){ e.preventDefault(); zoomTo(scale / 1.4); }
    else if (e.key === '0'){ e.preventDefault(); reset(); }
    else if (e.key === 'Tab'){
      var f = [btnClose, btnOut, btnFit, btnIn];
      var i = f.indexOf(document.activeElement);
      e.preventDefault();
      if (e.shiftKey) f[(i <= 0 ? f.length : i) - 1].focus();
      else f[(i + 1) % f.length].focus();
    }
  });

  img.addEventListener('dblclick', function(e){
    e.preventDefault();
    /* 터치 두 번 톡톡으로 이미 확대/복원된 직후 브라우저가 보내는 dblclick 은 무시 */
    if (Date.now() - touchZoomAt < 700) return;
    if (scale > 1.01){ reset(); return; }
    var r = frame.getBoundingClientRect();
    zoomTo(2.6, e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2);
  });
  frame.addEventListener('wheel', function(e){
    if (!lb.classList.contains('on')) return;
    e.preventDefault();
    var r = frame.getBoundingClientRect();
    zoomTo(scale * (e.deltaY < 0 ? 1.12 : 1 / 1.12), e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2);
  }, { passive: false });

  frame.addEventListener('mousedown', function(e){
    if (scale <= 1.01) return;
    drag = { x: e.clientX, y: e.clientY, tx: tx, ty: ty };
    frame.style.cursor = 'grabbing';
    e.preventDefault();
  });
  window.addEventListener('mousemove', function(e){
    if (!drag) return;
    tx = drag.tx + (e.clientX - drag.x);
    ty = drag.ty + (e.clientY - drag.y);
    bound(); apply();
  });
  window.addEventListener('mouseup', function(){
    if (drag){ drag = null; frame.style.cursor = scale > 1.01 ? 'grab' : 'zoom-in'; }
  });

  function dist(t){
    var dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }
  frame.addEventListener('touchstart', function(e){
    if (e.touches.length === 2){
      pinch = { d: dist(e.touches), s: scale };
      touchStart = null;
      e.preventDefault();
    } else if (e.touches.length === 1){
      touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
      if (scale > 1.01) drag = { x: e.touches[0].clientX, y: e.touches[0].clientY, tx: tx, ty: ty };
    }
  }, { passive: false });
  frame.addEventListener('touchmove', function(e){
    if (e.touches.length === 2 && pinch){
      e.preventDefault();
      zoomTo(pinch.s * (dist(e.touches) / pinch.d));
    } else if (drag && e.touches.length === 1){
      e.preventDefault();
      tx = drag.tx + (e.touches[0].clientX - drag.x);
      ty = drag.ty + (e.touches[0].clientY - drag.y);
      bound(); apply();
    }
  }, { passive: false });
  /* 두 번 톡톡 = 확대 / 원래 크기 (모바일) */
  frame.addEventListener('touchend', function(e){
    if (pinch){ pinch = null; touchStart = null; return; }
    var el = e.changedTouches[0];
    var moved = (touchStart && el) ? Math.abs(el.clientX - touchStart.x) + Math.abs(el.clientY - touchStart.y) : 99;
    drag = null;
    if (touchStart && moved < 14){
      var now = Date.now();
      if (now - lastTap < 340){
        touchZoomAt = Date.now();
        if (scale > 1.01){ reset(); }
        else {
          var r = frame.getBoundingClientRect();
          zoomTo(2.6, el.clientX - r.left - r.width / 2, el.clientY - r.top - r.height / 2);
        }
        lastTap = 0;
      } else { lastTap = now; }
    }
    touchStart = null;
  });
})();

/* ---------- block 16 (원본 index.html 29027행) ---------- */
(function () {
  "use strict";

  /* ============================================================
     ① 6가지 필드 역할 유형
     ============================================================ */
  var TYPES = {
    PRO: {
      code: "PRO", key: "승부사", roleShort: "프로 선수형", ico: "🏆", name: "승부사 프로 선수형", color: "#0F5132",
      tags: ["집중력", "승부욕", "기록 관리", "결단력"],
      desc: "한 번 잡은 목표는 끝까지 밀고 나갑니다. 스코어를 정확히 기억하고, 지고 있으면 오히려 더 집중하는 타입입니다. 연습한 만큼 기록으로 돌려받는 순간을 가장 좋아합니다. 대회에 나가면 본인은 물론 클럽의 얼굴이 되어 줍니다.",
      pair: { code: "INS", why: "흔들릴 때 자세를 다시 잡아 주는 코치" },
      gear: "KPPGF 공인구 크로노스 투어 볼과 스마트 스코어링 — 1타 단위 기록과 백카운트까지 자동으로 남습니다.",
      gearName: "스마트 스코어링 · 공인구",
      ctas: [
        { label: "KPPGF 프로 인증서 보기", sub: "연맹 자격 안내", href: "https://kppgf.org/#qualification", ext: true, gold: true },
        { label: "전국대회 참가하기", sub: "접수 창구 바로가기", href: "#tournaments" }
      ]
    },
    INS: {
      code: "INS", key: "코칭", roleShort: "공인 지도자형", ico: "🎓", name: "코칭 공인 지도자형", color: "#16304A",
      tags: ["설명력", "인내심", "관찰력", "성장 지원"],
      desc: "내가 잘 치는 것보다 누가 늘어날 때 더 기쁩니다. 상대의 자세와 스윙을 금방 알아보고, 어려운 말 없이 쉽게 알려 줍니다. 초보가 많은 모임에서 없어서는 안 될 사람입니다.",
      pair: { code: "PRO", why: "배우려는 마음이 큰 선수" },
      gear: "1분 맞춤 진단기로 제자 키와 스윙에 맞는 채·공을 찾아 주고, 연맹 규정집으로 정확하게 가르칩니다.",
      gearName: "맞춤 진단기 · 규정집",
      ctas: [
        { label: "KPPGF 공인 지도자 자격", sub: "연맹 자격 안내", href: "https://kppgf.org/#qualification", ext: true, gold: true },
        { label: "맞춤 진단기 열기", sub: "제자 채·공 찾기", href: "#diag" }
      ]
    },
    REF: {
      code: "REF", key: "원칙", roleShort: "공인 심판형", ico: "⚖️", name: "원칙 공인 심판형", color: "#6E2B33",
      tags: ["정확", "규정 이해", "공정", "신뢰"],
      desc: "모두가 같은 규칙으로 쳐야 라운드가 즐겁다고 믿습니다. 애매한 상황을 그냥 넘기지 않고 규정에서 답을 찾습니다. 처음엔 엄격해 보여도, 시간이 지나면 가장 믿음직한 사람이 됩니다.",
      pair: { code: "GAL", why: "딱딱해지기 쉬운 판정을 부드럽게 감싸 주는 짝" },
      gear: "3초 룰 사전으로 벌타 판정을 바로 확인하고, A4 4면 스코어카드로 조 진행을 정확하게 기록합니다.",
      gearName: "3초 룰 사전 · 스코어카드",
      ctas: [
        { label: "KPPGF 공인 심판 자격", sub: "연맹 자격 안내", href: "https://kppgf.org/#qualification", ext: true, gold: true },
        { label: "3초 룰 사전 열기", sub: "벌타 판정 바로 보기", href: "#rules" }
      ]
    },
    DIR: {
      code: "DIR", key: "리더", roleShort: "클럽 총무형", ico: "🤝", name: "리더 클럽 총무형", color: "#2E5A88",
      tags: ["조직력", "책임감", "일정 관리", "화합"],
      desc: "모임이 척척 돌아가야 내 라운드도 즐겁습니다. 명단과 조편성, 차량과 식사까지 머릿속에 정리되어 있습니다. 회원들이 \"총무님 덕분에 편했다\"고 말할 때 가장 보람을 느낍니다.",
      pair: { code: "PAR", why: "운영을 함께 짊어질 기획자" },
      gear: "클럽 월례회 스마트 조편성(40명까지 무료) — 명단만 넣으면 조편성과 스코어카드 인쇄까지 한 번에 끝납니다.",
      gearName: "스마트 조편성 · 40명 무료",
      ctas: [
        { label: "클럽 조편성 시작하기", sub: "월례회 40명까지 무료", href: "#club", gold: true },
        { label: "전국대회 운영 대행 문의", sub: "010-3803-1110", href: "#support" }
      ]
    },
    PAR: {
      code: "PAR", key: "전략", roleShort: "비즈니스형", ico: "📈", name: "전략 파크골프 비즈니스형", color: "#8A6C22",
      tags: ["시장 감각", "기획", "협상", "네트워킹"],
      desc: "필드 밖에서도 파크골프의 판이 보입니다. 사람이 모이는 곳에 무엇이 필요한지 빨리 알아채고, 숫자로 따져 계획을 세웁니다. 좋아하는 일이 사업이 될 수 있다는 걸 아는 사람입니다.",
      pair: { code: "DIR", why: "현장을 맡아 줄 총무" },
      gear: "크로노스 공인 파트너 프로그램으로 용품 유통과 대회 운영 제휴를 함께합니다.",
      gearName: "공인 파트너 · 사업 제휴",
      ctas: [
        { label: "크로노스 공인 파트너 문의", sub: "용품·사업 제휴", href: "#support", gold: true },
        { label: "용품 스토어 보기", sub: "공인구·모자 라인업", href: "#store" }
      ]
    },
    GAL: {
      code: "GAL", key: "분위기 메이커", roleShort: "갤러리형", ico: "🎉", name: "분위기 메이커 명품 갤러리형", color: "#A8503A",
      tags: ["친화력", "유머", "배려", "추억 만들기"],
      desc: "오늘 라운드의 온도는 내가 만듭니다. 잘 못 쳐도 웃게 만들고, 사진과 이야기로 하루를 남깁니다. 상금보다 함께 웃은 기억을 오래 간직하는 타입입니다.",
      pair: { code: "REF", why: "흐트러짐 없이 판을 잡아 주는 짝" },
      gear: "전국대회 참가·응원 안내와 명예의 전당에서 우리 클럽의 기록과 추억을 함께 남깁니다.",
      gearName: "전국대회 · 명예의 전당",
      ctas: [
        { label: "전국대회 참가·응원 신청", sub: "접수·관람 안내", href: "#tournaments", gold: true },
        { label: "명예의 전당 보기", sub: "우리 클럽 기록", href: "#records" }
      ]
    }
  };
  var TYPE_ORDER = ["PRO", "INS", "REF", "DIR", "PAR", "GAL"];

  /* 유형별 파스텔 포인트 (칩 바탕 · 테두리 · 아이콘 바탕) */
  var PASTEL = {
    PRO: { b: "#EDF9F1", d: "#C9E8D5", i: "#F4FCF7" },
    INS: { b: "#EEF4FC", d: "#CFDFF4", i: "#F4F8FD" },
    REF: { b: "#FDF0F2", d: "#EDCDD3", i: "#FDF4F5" },
    DIR: { b: "#EFF5FF", d: "#D3E2F8", i: "#F4F8FF" },
    PAR: { b: "#FFF9E6", d: "#EDDCA9", i: "#FFFBEE" },
    GAL: { b: "#FFF3ED", d: "#F5D8C8", i: "#FFF6F1" }
  };

  /* 성향 해설 — 친근한 세 줄 (강점 · 조심 · 팁) */
  var INSIGHT = {
    PRO: {
      strength: "압박 속에서도 손이 흔들리지 않아요. 중요한 한 타를 남겨 두는 담대함이 있습니다.",
      watch: "지고 있으면 말수가 확 줄어요. 함께 치는 사람이 눈치를 볼 수 있습니다.",
      tip: "이긴 날엔 동반자 칭찬부터, 진 날엔 다음 라운드 약속부터 꺼내 보세요."
    },
    INS: {
      strength: "상대의 자세에서 원인을 금방 찾아내고, 어려운 말 없이 짧게 알려 줍니다.",
      watch: "가르치고 싶은 마음이 앞서면 내 라운드가 뒤로 밀려요. 내 차례도 챙기세요.",
      tip: "한 라운드에 한 가지만 알려 주세요. 배우는 사람이 훨씬 편안해집니다."
    },
    REF: {
      strength: "애매한 상황에서도 규정이라는 기준이 있어 흔들리지 않습니다.",
      watch: "옳은 말도 말투가 딱딱하면 오해를 사요. 한 박자 부드럽게 꺼내 보세요.",
      tip: "판정 전에 ‘같이 한번 확인해 볼까요’ 한마디면 신뢰가 두 배가 됩니다."
    },
    DIR: {
      strength: "명단·차량·식사까지 미리 챙겨 두어 모두가 편하게 라운드합니다.",
      watch: "혼자 다 짊어지다 지쳐요. 맡길 수 있는 일은 나눠도 괜찮습니다.",
      tip: "조편성은 스마트 조편성에 맡기고, 현장 인사에 집중해 보세요."
    },
    PAR: {
      strength: "사람이 모이는 곳에서 필요한 것을 빨리 알아채고 숫자로 계획합니다.",
      watch: "재미를 다 계산하면 함께 치는 사람이 부담을 느낄 수 있어요.",
      tip: "사업 이야기는 18홀 뒤에, 앞 9홀은 온전히 라운드로 즐겨 보세요."
    },
    GAL: {
      strength: "잘 못 쳐도 모두를 웃게 만드는 힘이 있어요. 라운드의 온도를 올립니다.",
      watch: "분위기에 집중하다 보면 내 스코어가 흘러가기 쉬워요.",
      tip: "사진은 마지막 홀에서 한 장, 그 전엔 샷에 집중해 보세요."
    }
  };

  /* 상장 3줄 요약 */
  var CERT_SUMMARY = {
    PRO: ["목표를 세우면 끝까지 밀고 나가는 승부사", "스코어와 기록을 숫자로 챙기는 결단력의 소유자", "지고 있을수록 더 강해지는 대회형 선수"],
    INS: ["누가 늘어날 때 가장 기뻐하는 코치형", "상대의 자세를 한눈에 읽고 쉽게 알려주는 사람", "초보가 많은 모임에 꼭 필요한 든든한 안내자"],
    REF: ["모두가 같은 규칙으로 쳐야 즐겁다 믿는 원칙주의자", "애매한 상황을 규정에서 답 찾는 정확한 심판형", "시간이 지날수록 가장 믿음직해지는 사람"],
    DIR: ["모임이 척척 돌아가게 만드는 클럽의 총무형", "명단·일정·차량까지 머릿속에 정리된 운영 달인", "‘총무님 덕분에 편했다’는 말에 보람을 느끼는 사람"],
    PAR: ["필드 밖에서 파크골프의 판을 읽는 전략가", "사람이 모이는 곳에서 기회를 찾는 사업형", "좋아하는 일을 숫자로 키워내는 기획자"],
    GAL: ["오늘 라운드의 온도를 만드는 분위기 메이커", "잘 못 쳐도 모두를 웃게 만드는 친화력", "사진과 이야기로 하루를 남기는 추억 수집가"]
  };

  /* ============================================================
     ② 18문항 — 파크골프 상황 + MBTI 4축 + 역할 6유형 동시 측정
        o.t = 역할 유형, o.p = 역할 점수(2 강 / 1 약)
        o.a = MBTI 극, o.w = 극 점수(1~2)
     ============================================================ */
  var QUESTIONS = [
    { ax: "EI", q: "필드에 도착했습니다. 라운드 전, 내가 먼저 하는 일은?",
      o: [
        { t: "PRO", p: 2, a: "I", w: 2, x: "혼자 조용히 퍼팅 연습부터 한다" },
        { t: "INS", p: 2, a: "E", w: 1, x: "아는 얼굴 보면 먼저 다가가 안부를 묻는다" },
        { t: "REF", p: 1, a: "I", w: 1, x: "오늘 코스 규정과 순서를 확인한다" },
        { t: "DIR", p: 1, a: "E", w: 2, x: "조원들에게 오늘 일정을 큰 소리로 알린다" }
      ] },
    { ax: "SN", q: "동반자가 OB 라인인지 애매한 공을 쳤습니다. 나는?",
      o: [
        { t: "REF", p: 1, a: "S", w: 2, x: "규정대로 OB로 보고 다시 치게 한다" },
        { t: "DIR", p: 2, a: "S", w: 1, x: "조장과 상의해 지금 자리에서 정한다" },
        { t: "INS", p: 1, a: "N", w: 1, x: "왜 그런 샷이 나왔는지 짚어 준다" },
        { t: "PAR", p: 2, a: "N", w: 2, x: "우리 클럽만의 규칙을 글로 만들자고 한다" }
      ] },
    { ax: "TF", q: "새 파크골프 채를 살 때, 내가 제일 먼저 보는 것은?",
      o: [
        { t: "REF", p: 2, a: "T", w: 2, x: "규격과 품질이 검증된 제품인지" },
        { t: "DIR", p: 2, a: "F", w: 2, x: "우리 회원들이 많이 쓰는 채인지" },
        { t: "PAR", p: 1, a: "T", w: 1, x: "가격과 쓸모를 따져 본다" },
        { t: "GAL", p: 1, a: "F", w: 1, x: "들었을 때 느낌과 디자인이 좋은지" }
      ] },
    { ax: "JP", q: "월례회 날 아침, 내가 가장 먼저 하는 일은?",
      o: [
        { t: "DIR", p: 1, a: "J", w: 2, x: "조편성과 도착 시간을 다시 확인한다" },
        { t: "GAL", p: 2, a: "P", w: 2, x: "그날 기분과 날씨에 따라 계획을 정한다" },
        { t: "PRO", p: 2, a: "P", w: 1, x: "발 닿는 대로 몸을 풀며 컨디션을 살핀다" },
        { t: "PAR", p: 1, a: "J", w: 1, x: "준비물과 코스 순서를 미리 챙긴다" }
      ] },
    { ax: "EI", q: "3홀 연속 보기가 나왔습니다. 그때 내가 하는 말은?",
      o: [
        { t: "GAL", p: 2, a: "E", w: 2, x: "\"오늘은 그런 날이야\" 하고 크게 웃는다" },
        { t: "PRO", p: 1, a: "I", w: 1, x: "말없이 다음 홀 전략을 다시 짠다" },
        { t: "PAR", p: 2, a: "I", w: 2, x: "혼자 원인을 정리하고 다음 홀을 준비한다" },
        { t: "INS", p: 1, a: "E", w: 1, x: "\"이렇게 해 보세요\" 하고 옆사람을 돕는다" }
      ] },
    { ax: "SN", q: "클럽 회장이 \"다음 달 대회, 도와줄 사람?\" 하고 물었습니다.",
      o: [
        { t: "REF", p: 2, a: "S", w: 2, x: "작년 요강 그대로 준비하자고 말한다" },
        { t: "PRO", p: 1, a: "S", w: 1, x: "작년 내 성적부터 확인해 목표를 세운다" },
        { t: "INS", p: 2, a: "N", w: 1, x: "처음 나가는 회원을 위한 안내를 만들자고 한다" },
        { t: "GAL", p: 1, a: "N", w: 2, x: "어떤 재미난 순서를 넣을지 상상해 본다" }
      ] },
    { ax: "TF", q: "한 타 차 승부, 마지막 퍼팅을 앞두고 내 머릿속은?",
      o: [
        { t: "PRO", p: 2, a: "T", w: 2, x: "넣어야 이긴다는 계산부터 한다" },
        { t: "INS", p: 2, a: "F", w: 2, x: "상대에게 \"좋은 승부였다\"고 먼저 말한다" },
        { t: "REF", p: 1, a: "T", w: 1, x: "순서와 룰을 한 번 더 확인한다" },
        { t: "DIR", p: 1, a: "F", w: 1, x: "함께 치는 분 기분이 상하지 않았는지 살핀다" }
      ] },
    { ax: "JP", q: "파크골프를 처음 시작한 지인이 \"어떻게 쳐?\" 하고 묻습니다.",
      o: [
        { t: "INS", p: 1, a: "J", w: 2, x: "미리 정한 순서대로 하나씩 가르친다" },
        { t: "DIR", p: 2, a: "P", w: 2, x: "일단 나와서 편하게 쳐 보자고 한다" },
        { t: "PAR", p: 2, a: "J", w: 1, x: "장비와 시작 비용을 정리해 준다" },
        { t: "REF", p: 1, a: "P", w: 1, x: "그날그날 궁금한 것부터 알려준다" }
      ] },
    { ax: "EI", q: "다른 조가 규칙을 어긴 것 같습니다. 나는?",
      o: [
        { t: "REF", p: 2, a: "E", w: 2, x: "조장에게 가서 바로 이야기한다" },
        { t: "DIR", p: 2, a: "E", w: 1, x: "우리 조 사람들과 먼저 의논한다" },
        { t: "GAL", p: 1, a: "I", w: 1, x: "모르는 척 조용히 넘어간다" },
        { t: "PAR", p: 1, a: "I", w: 2, x: "다음에 생길 일까지 생각하며 지켜본다" }
      ] },
    { ax: "SN", q: "점심시간, 내가 앉아 있는 자리는?",
      o: [
        { t: "GAL", p: 2, a: "S", w: 2, x: "오늘 라운드 이야기로 웃음이 끊이지 않는 자리" },
        { t: "PAR", p: 1, a: "N", w: 1, x: "다음 대회와 용품 이야기가 오가는 자리" },
        { t: "PRO", p: 2, a: "S", w: 1, x: "내 기록과 장비를 정리하는 자리" },
        { t: "DIR", p: 1, a: "N", w: 2, x: "클럽을 앞으로 어떻게 키울지 이야기하는 자리" }
      ] },
    { ax: "TF", q: "새로 생긴 구장에 가 봤습니다. 가장 먼저 궁금한 것은?",
      o: [
        { t: "PAR", p: 2, a: "T", w: 2, x: "이용료와 운영 방식" },
        { t: "GAL", p: 2, a: "F", w: 2, x: "경치와 사진 찍을 자리" },
        { t: "PRO", p: 1, a: "T", w: 1, x: "코스 난이도와 홀 길이" },
        { t: "INS", p: 1, a: "F", w: 1, x: "함께 온 사람들이 좋아할지" }
      ] },
    { ax: "JP", q: "내 채가 마음처럼 안 될 때, 나는?",
      o: [
        { t: "INS", p: 2, a: "J", w: 2, x: "연습 계획을 세워 매일 조금씩 고친다" },
        { t: "REF", p: 2, a: "J", w: 1, x: "규격과 그립을 하나씩 점검한다" },
        { t: "GAL", p: 1, a: "P", w: 2, x: "기분 전환으로 다른 코스를 찾아 나선다" },
        { t: "PRO", p: 1, a: "P", w: 1, x: "일단 많이 쳐 보며 몸에 익힌다" }
      ] },
    { ax: "EI", q: "클럽 회비를 어떻게 쓸지 이야기할 때, 나는?",
      o: [
        { t: "PRO", p: 2, a: "E", w: 2, x: "먼저 나서서 내 생각을 말한다" },
        { t: "DIR", p: 1, a: "E", w: 1, x: "다들 어떻게 생각하는지 듣고 정리한다" },
        { t: "INS", p: 2, a: "I", w: 2, x: "혼자 계산해 보고 조용히 건의한다" },
        { t: "REF", p: 1, a: "I", w: 1, x: "정해진 규정대로 하자고 말한다" }
      ] },
    { ax: "SN", q: "전국대회 소식이 들렸습니다. 나는?",
      o: [
        { t: "REF", p: 1, a: "S", w: 2, x: "요강과 일정부터 꼼꼼히 확인한다" },
        { t: "DIR", p: 2, a: "N", w: 1, x: "우리 클럽이 나갈 판을 그려 본다" },
        { t: "INS", p: 1, a: "S", w: 1, x: "작년 우승자와 기록을 찾아본다" },
        { t: "PAR", p: 2, a: "N", w: 2, x: "대회를 우리 사업으로 키울 수 있을지 본다" }
      ] },
    { ax: "TF", q: "동반자가 \"허리가 아프다\"고 합니다. 나는?",
      o: [
        { t: "REF", p: 2, a: "T", w: 2, x: "대타 규정과 진행 방법을 확인한다" },
        { t: "GAL", p: 1, a: "F", w: 1, x: "오늘은 쉬자고 하고 자리를 만든다" },
        { t: "DIR", p: 2, a: "F", w: 2, x: "괜찮은지 살피며 옆에서 함께 쉰다" },
        { t: "PAR", p: 1, a: "T", w: 1, x: "일정과 조를 다시 짜서 무리 없게 한다" }
      ] },
    { ax: "SN", q: "내 공과 동반자 공이 딱 붙어 있습니다. 나는?",
      o: [
        { t: "PRO", p: 2, a: "S", w: 2, x: "마크하고 순서를 확인한다" },
        { t: "GAL", p: 2, a: "S", w: 1, x: "웃으며 \"누구 공이지?\" 하고 확인한다" },
        { t: "DIR", p: 1, a: "N", w: 1, x: "다음부터는 공에 표시를 하자고 제안한다" },
        { t: "PAR", p: 1, a: "N", w: 2, x: "클럽 차원의 표시 규칙을 만들자고 한다" }
      ] },
    { ax: "JP", q: "크로노스 같은 용품과 서비스에 바라는 점은?",
      o: [
        { t: "GAL", p: 2, a: "P", w: 1, x: "쓸 때마다 기분 좋은 디자인이면 좋겠다" },
        { t: "PAR", p: 2, a: "J", w: 2, x: "가격과 혜택이 미리 정해져 있으면 좋겠다" },
        { t: "PRO", p: 1, a: "J", w: 1, x: "성능이 숫자로 보이면 좋겠다" },
        { t: "INS", p: 1, a: "P", w: 2, x: "배우기 쉽게 하나씩 안내해 주면 좋겠다" }
      ] },
    { ax: "EI", q: "파크골프에서 가장 뿌듯한 순간은?",
      o: [
        { t: "GAL", p: 1, a: "E", w: 1, x: "다 같이 웃으며 라운드를 마쳤을 때" },
        { t: "PRO", p: 1, a: "E", w: 2, x: "모두 앞에서 우승 소감을 말할 때" },
        { t: "INS", p: 2, a: "I", w: 2, x: "제자가 조용히 늘어난 걸 확인할 때" },
        { t: "REF", p: 2, a: "I", w: 1, x: "공정하게 끝났다는 말을 들을 때" }
      ] }
  ];

  /* ============================================================
     ③ MBTI — 4축 · 16가지 쉬운 풀이
     ============================================================ */
  var AXES = [
    { key: "EI", name: "에너지", sub: "사람 사이에서? 혼자서?", L: ["E", "외향"], R: ["I", "내향"] },
    { key: "SN", name: "시야", sub: "지금 눈앞? 앞으로의 판?", L: ["S", "현실"], R: ["N", "전략"] },
    { key: "TF", name: "판단 기준", sub: "규칙과 기준? 사람 마음?", L: ["T", "원칙"], R: ["F", "공감"] },
    { key: "JP", name: "경기 스타일", sub: "미리 정하기? 그때그때?", L: ["J", "계획"], R: ["P", "유연"] }
  ];

  var MBTI_LINES = {
    ISTJ: "약속과 규칙을 지키는 필드의 어른. 조용히 제 몫을 다합니다.",
    ISFJ: "말없이 챙겨 주는 살림꾼. 함께 치는 사람이 편안해집니다.",
    INFJ: "사람 마음을 먼저 읽는 조언자. 한마디가 오래 남습니다.",
    INTJ: "혼자 판을 그리는 설계자. 조용히 이기는 길을 찾습니다.",
    ISTP: "군더더기 없이 해내는 장인. 채 하나로 말합니다.",
    ISFP: "자기 감각을 믿는 낭만파. 필드의 공기를 즐깁니다.",
    INFP: "마음이 따뜻한 이야기꾼. 라운드마다 이야기를 만듭니다.",
    INTP: "왜 그런지 궁금한 탐구자. 원리를 알면 못 칠 게 없습니다.",
    ESTP: "지금 이 순간에 강한 승부사. 과감한 한 타가 무기입니다.",
    ESFP: "필드의 분위기 메이커. 어디서든 웃음이 따라옵니다.",
    ENFP: "새로운 걸 좋아하는 개척자. 사람을 불러 모으는 힘이 있습니다.",
    ENTP: "아이디어가 끊이지 않는 책사. 판을 바꾸는 재미를 압니다.",
    ESTJ: "맡으면 끝내는 총무형. 모임이 척척 돌아갑니다.",
    ESFJ: "먼저 챙기고 먼저 웃는 살림 리더. 모두의 편이 되어 줍니다.",
    ENFJ: "사람을 키우는 코치. 함께 잘되는 길을 찾습니다.",
    ENTJ: "목표가 정해지면 밀어붙이는 지휘자. 판을 키웁니다."
  };

  /* 역할 유형의 기본 성향 — 4축 동점일 때만 사용 */
  var ROLE_MBTI = { PRO: "ENTJ", INS: "ENFJ", REF: "ISTJ", DIR: "ESFJ", PAR: "ESTJ", GAL: "ESFP" };

  /* ============================================================
     ④ 상태 · 화면 전환
     ============================================================ */
  var root = document.getElementById("dna");
  if (!root) return;

  var el = {
    stage: document.getElementById("dnaStage"),
    screens: root.querySelectorAll("[data-dna]"),
    chips: document.getElementById("dnaTypeChips"),
    start: document.getElementById("dnaStart"),
    no: document.getElementById("dnaNo"),
    bar: document.getElementById("dnaBarWrap"),
    barWrap: root.querySelector(".dna-quiz__bar"),
    pct: document.getElementById("dnaPct"),
    q: document.getElementById("dnaQ"),
    qsub: document.getElementById("dnaQsub"),
    opts: document.getElementById("dnaOpts"),
    prev: document.getElementById("dnaPrev"),
    badgeIco: document.getElementById("dnaBadgeIco"),
    badgeCode: document.getElementById("dnaBadgeCode"),
    mbti: document.getElementById("dnaMbti"),
    roleName: document.getElementById("dnaRoleName"),
    mbtiLine: document.getElementById("dnaMbtiLine"),
    roleTags: document.getElementById("dnaRoleTags"),
    roleDesc: document.getElementById("dnaRoleDesc"),
    insights: document.getElementById("dnaInsights"),
    name: document.getElementById("dnaName"),
    certMake: document.getElementById("dnaCertMake"),
    certModal: document.getElementById("dnaCertModal"),
    certCanvas: document.getElementById("dnaCertCanvas"),
    certDownload: document.getElementById("dnaCertDownload"),
    certCopy: document.getElementById("dnaCertCopy"),
    certClose: document.getElementById("dnaCertClose"),
    gauges: document.getElementById("dnaGauges"),
    bars: document.getElementById("dnaBars"),
    barsNote: document.getElementById("dnaBarsNote"),
    pair: document.getElementById("dnaPair"),
    gear: document.getElementById("dnaGear"),
    gearName: document.getElementById("dnaGearName"),
    ctas: document.getElementById("dnaCtas"),
    tieNote: document.getElementById("dnaTieNote"),
    share: document.getElementById("dnaShare"),
    again: document.getElementById("dnaAgain"),
    toast: document.getElementById("dnaToast"),
    saveNote: document.getElementById("dnaSaveNote"),
    startSaved: document.getElementById("dnaStartSaved"),
    startSavedView: document.getElementById("dnaStartSavedView"),
    mpDnaBody: document.getElementById("mpDnaBody"),
    mpDnaState: document.getElementById("mpDnaState")
  };

  var answers = new Array(QUESTIONS.length).fill(-1);
  var cur = 0;
  var lastResult = null;
  var locked = false;

  function show(name) {
    el.screens.forEach(function (s) {
      if (s.getAttribute("data-dna") === name) {
        s.hidden = false;
        s.classList.add("is-on");
      } else {
        s.hidden = true;
        s.classList.remove("is-on");
      }
    });
  }

  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add("on");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.toast.classList.remove("on"); }, 2600);
  }

  /* ============================================================
     로그인 필수 — 상장(인증서)에 회원 이름이 들어가므로 로그인 후 이용
     · 크로노스 기존 로그인 세션(kronos_session_v1)과 로그인 모달을 그대로 씁니다.
     ============================================================ */
  var SESSION_KEY = "kronos_session_v1";
  var nameEdited = false;
  var pendingStart = false;

  function readSession() {
    var out = null;
    try { out = JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch (e) { out = null; }
    if (!out) { try { out = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null"); } catch (e) { out = null; } }
    return out && typeof out === "object" ? out : null;
  }
  function isMember() { return !!readSession(); }
  function memberName() {
    var s = readSession();
    if (!s) return "";
    var n = s.name || s.nick || "";
    return String(n).replace(/\s+/g, " ").trim();
  }
  function openLoginModal() {
    var opener = document.querySelector('[data-authopen="login"]');
    if (opener) { opener.click(); return true; }
    return false;
  }
  /* 결과 화면 성명란을 로그인 회원 이름으로 자동 세팅(직접 고친 값은 그대로 둡니다) */
  function fillMemberName() {
    if (!el.name) return;
    var nm = memberName();
    if (!nm) return;
    if (!nameEdited || !el.name.value.trim()) el.name.value = nm;
  }
  if (el.name) el.name.addEventListener("input", function () { nameEdited = true; });
  fillMemberName();
  /* 로그인/로그아웃이 끝나면 이름을 다시 채우고, 시작을 눌렀던 경우 바로 시작 */
  document.addEventListener("kronos:session", function () {
    fillMemberName();
    if (pendingStart && isMember()) { pendingStart = false; beginQuiz(); }
  });

  /* --- 시작 화면: 6유형 칩 --- */
  el.chips.innerHTML = TYPE_ORDER.map(function (code) {
    var t = TYPES[code], p = PASTEL[code];
    return '<div class="dna-type" style="--tb:' + p.b + ';--td:' + p.d + ';--ti:' + p.i + '">' +
      '<span class="dna-type__ico" aria-hidden="true">' + t.ico +
      '</span><span class="dna-type__bd"><b>' + t.key + "</b><span>" + t.roleShort +
      "</span></span></div>";
  }).join("");

  /* --- 질문 렌더 --- */
  function renderQ() {
    var q = QUESTIONS[cur];
    el.no.textContent = cur + 1;
    var pct = Math.round(((cur + 1) / QUESTIONS.length) * 100);
    if (!el.bar.children.length) {
      el.bar.innerHTML = QUESTIONS.map(function () { return "<i></i>"; }).join("");
    }
    Array.prototype.forEach.call(el.bar.children, function (seg, si) {
      seg.className = si < cur ? "is-done" : (si === cur ? "is-cur" : "");
    });
    el.pct.textContent = pct + "%";
    el.bar.setAttribute("aria-valuenow", String(cur + 1));
    el.q.textContent = q.q;
    el.qsub.textContent = "가장 가까운 것을 하나만 골라 주세요.";
    el.opts.innerHTML = "";
    q.o.forEach(function (o, i) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "dna-opt" + (answers[cur] === i ? " is-pick" : "");
      b.setAttribute("data-i", String(i));
      b.innerHTML = '<span class="dna-opt__no" aria-hidden="true">' + (i + 1) + "</span>" +
        '<span class="dna-opt__tx">' + o.x + "</span>" +
        '<span class="dna-opt__ar" aria-hidden="true">›</span>';
      b.addEventListener("click", function () { pick(i); });
      el.opts.appendChild(b);
    });
    el.prev.disabled = cur === 0;
  }

  function pick(i) {
    if (locked) return;
    locked = true;
    answers[cur] = i;
    var nodes = el.opts.querySelectorAll(".dna-opt");
    nodes.forEach(function (n) { n.classList.remove("is-pick"); });
    if (nodes[i]) nodes[i].classList.add("is-pick");
    setTimeout(function () {
      locked = false;
      if (cur < QUESTIONS.length - 1) {
        cur += 1;
        renderQ();
      } else {
        finish();
      }
    }, 240);
  }

  function prevQ() {
    if (cur === 0) return;
    cur -= 1;
    renderQ();
  }

  /* --- 계산 --- */
  function compute() {
    var role = { PRO: 0, INS: 0, REF: 0, DIR: 0, PAR: 0, GAL: 0 };
    var ax = { EI: { L: 0, R: 0 }, SN: { L: 0, R: 0 }, TF: { L: 0, R: 0 }, JP: { L: 0, R: 0 } };
    var axDef = { EI: ["E", "I"], SN: ["S", "N"], TF: ["T", "F"], JP: ["J", "P"] };
    answers.forEach(function (ai, qi) {
      if (ai < 0) return;
      var o = QUESTIONS[qi].o[ai];
      role[o.t] += o.p;
      var pair = axDef[QUESTIONS[qi].ax];
      if (o.a === pair[0]) ax[QUESTIONS[qi].ax].L += o.w;
      else ax[QUESTIONS[qi].ax].R += o.w;
    });

    var ranked = TYPE_ORDER.map(function (c) { return { code: c, score: role[c] }; })
      .sort(function (a, b) {
        if (b.score !== a.score) return b.score - a.score;
        return TYPE_ORDER.indexOf(a.code) - TYPE_ORDER.indexOf(b.code);
      });
    var top = ranked[0];
    var def = ROLE_MBTI[top.code];

    var letters = "", gauges = [];
    AXES.forEach(function (a, idx) {
      var s = ax[a.key], tot = s.L + s.R;
      var lPct = Math.round(((s.L + 1) / (tot + 2)) * 100);
      var tie = s.L === s.R;
      var letter = tie ? def.charAt(idx) : (s.L > s.R ? a.L[0] : a.R[0]);
      letters += letter;
      gauges.push({ axis: a, letter: letter, lPct: lPct, rPct: 100 - lPct, winL: letter === a.L[0], tie: tie });
    });

    return { role: role, ranked: ranked, top: top, mbti: letters, gauges: gauges };
  }

  /* --- 결과 렌더 (새 테스트 결과와 저장된 결과 복원에 함께 씁니다) --- */
  function present(r, opts) {
    opts = opts || {};
    lastResult = r;
    fillMemberName();
    var t = TYPES[r.top.code];
    var mbtiPair = r.mbti.split("").map(function (ch) {
      return { E: "I", I: "E", S: "N", N: "S", T: "F", F: "T", J: "P", P: "J" }[ch];
    }).join("");
    var rolePair = TYPES[t.pair.code];

    el.badgeIco.textContent = t.ico;
    el.badgeCode.textContent = t.code;
    el.mbti.textContent = r.mbti;
    el.roleName.textContent = t.name;
    el.mbtiLine.innerHTML = "<b>쉬운 풀이</b> " + MBTI_LINES[r.mbti];
    el.roleTags.innerHTML = t.tags.map(function (x) { return "<i>" + x + "</i>"; }).join("");
    el.roleDesc.textContent = t.desc;

    var ins = INSIGHT[r.top.code];
    el.insights.innerHTML =
      '<div class="dna-insight dna-insight--a"><b><i aria-hidden="true">💪</i>필드에서의 강점</b><p>' + ins.strength + '</p></div>' +
      '<div class="dna-insight dna-insight--b"><b><i aria-hidden="true">🧊</i>이런 때 조심</b><p>' + ins.watch + '</p></div>' +
      '<div class="dna-insight dna-insight--c"><b><i aria-hidden="true">🌱</i>더 즐기는 팁</b><p>' + ins.tip + '</p></div>';

    el.gauges.innerHTML = r.gauges.map(function (g) {
      return '<div class="dna-gauge ' + (g.winL ? "is-win-l" : "is-win-r") + '">' +
        '<div class="dna-gauge__hd"><b>' + g.axis.name + "</b><span>" + g.axis.sub + "</span></div>" +
        '<div class="dna-gauge__row">' +
          '<span class="dna-gauge__end is-l"><i>' + g.axis.L[0] + "</i>" + g.axis.L[1] + " <b>" + g.lPct + "%</b></span>" +
          '<span class="dna-gauge__track"><i style="width:' + g.lPct + '%"></i><u style="width:' + g.rPct + '%"></u></span>' +
          '<span class="dna-gauge__end is-r"><b>' + g.rPct + "%</b> " + g.axis.R[1] + ' <i>' + g.axis.R[0] + "</i></span>" +
        "</div></div>";
    }).join("");

    var anyTie = r.gauges.some(function (g) { return g.tie; });
    el.tieNote.hidden = !anyTie;
    if (anyTie) {
      el.tieNote.innerHTML = "※ 두 성향이 똑같이 나온 축(50 대 50)은 <b>가장 높은 역할 유형의 성향</b>으로 정했습니다.";
    }

    var second = r.ranked[1];
    el.barsNote.innerHTML = "보조 성향 · <b style=\"color:#0F5132\">" + TYPES[second.code].ico + " " +
      TYPES[second.code].roleShort + "</b>";

    var max = Math.max.apply(null, r.ranked.map(function (x) { return x.score; })) || 1;
    el.bars.innerHTML = r.ranked.map(function (x) {
      var T2 = TYPES[x.code];
      var w = Math.round((x.score / max) * 100);
      return '<div class="dna-bar' + (x.code === r.top.code ? " is-top" : "") + '" style="--c:' + T2.color + '">' +
        '<span class="dna-bar__nm"><i></i><span>' + T2.ico + " " + T2.roleShort + "</span></span>" +
        '<span class="dna-bar__track"><i class="dna-bar__fill" data-w="' + w + '"></i></span>' +
        '<span class="dna-bar__val">' + x.score + " / 18</span>" +
        (x.code === r.top.code ? '<span class="dna-bar__crown" aria-label="최고 적성">★</span>' : "") +
        "</div>";
    }).join("");

    el.pair.innerHTML =
      '<div class="dna-pair__row"><span class="dna-pair__k">MBTI 짝</span><span class="dna-pair__v"><b><i>' +
        mbtiPair + "</i> · 네 글자가 모두 반대 — 서로를 채워 주는 짝</b>" + MBTI_LINES[mbtiPair] + "</span></div>" +
      '<div class="dna-pair__row"><span class="dna-pair__k">역할 짝</span><span class="dna-pair__v"><b><i>' +
        rolePair.ico + " " + rolePair.name + "</i></b>" + t.pair.why + "</span></div>";

    el.gear.textContent = t.gear;
    el.gearName.textContent = t.gearName;

    el.ctas.innerHTML = t.ctas.map(function (c) {
      return '<a class="dna-cta__btn' + (c.gold ? " dna-cta__btn--gold" : "") + '" href="' + c.href + '"' +
        (c.ext ? ' target="_blank" rel="noopener"' : "") + "><span>" + c.label +
        (c.sub ? "<small>" + c.sub + "</small>" : "") + '</span><i aria-hidden="true">' + (c.ext ? "↗" : "→") + "</i></a>";
    }).join("");

    show("result");
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        el.bars.querySelectorAll(".dna-bar__fill").forEach(function (f) {
          f.style.width = f.getAttribute("data-w") + "%";
        });
      });
    });

    if (!opts.quiet && el.stage && el.stage.scrollIntoView) {
      var y = el.stage.getBoundingClientRect().top + window.pageYOffset - 92;
      window.scrollTo({ top: y, behavior: "smooth" });
    }
  }

  /* --- 새 테스트 완료 — 결과 화면 + 로그인 회원이면 DB 저장 --- */
  function finish() {
    var r = compute();
    present(r);
    dnaSave(r);
  }

  /* ============================================================
     ⑥ 회원 DB 저장 · 마이페이지 '🧬 나의 파크골프 DNA' · 저장된 결과 복원
     · 테스트를 마치면 kronos_dna_save 로 본인 결과를 저장합니다.
     · 마이페이지·인트로에서는 kronos_dna_get 으로 내 결과만 불러옵니다.
     ============================================================ */
  var dnaSaved = null;      /* 서버에 저장된 최신 결과(마이페이지·인트로 공용 캐시) */
  var dnaRefreshT = null;

  function dnaEsc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function dnaPhone() {
    var s = readSession();
    if (!s) return "";
    var v = s.phone || (String(s.id || "").indexOf("@") < 0 ? s.id : "");
    return String(v || "").replace(/[^0-9]/g, "");
  }
  function dnaSecret() { var s = readSession(); return s ? String(s.hash || "") : ""; }
  function canSave() { return !!(dnaPhone() && dnaSecret()); }

  /* 결과 → 저장 형식 */
  function dnaPayload(r) {
    return {
      v: 1,
      mbti: r.mbti,
      topCode: r.top.code,
      secondCode: r.ranked[1] ? r.ranked[1].code : "",
      ranked: r.ranked.map(function (x) { return { code: x.code, score: x.score }; }),
      gauges: r.gauges.map(function (g) { return { key: g.axis.key, letter: g.letter, lPct: g.lPct }; }),
      answers: answers.slice(),
      testedAt: new Date().toISOString()
    };
  }

  function paintSaveNote(msg, kind) {
    if (!el.saveNote) return;
    if (!msg) { el.saveNote.hidden = true; el.saveNote.textContent = ""; el.saveNote.className = "dna-save-note"; return; }
    el.saveNote.hidden = false;
    el.saveNote.textContent = msg;
    el.saveNote.className = "dna-save-note" + (kind === "saved" ? " on" : (kind === "bad" ? " bad" : ""));
  }

  /* 테스트 완료 → 내 결과 저장(로그인 상태에서만) */
  function dnaSave(r) {
    if (!canSave()) { paintSaveNote("로그인 정보를 확인할 수 없어 저장하지 못했습니다. 로그아웃 후 다시 로그인해 주세요.", "bad"); return; }
    var body = dnaPayload(r);
    paintSaveNote("결과를 마이페이지에 저장하는 중…", "saving");
    window.KronosDB.rpc("kronos_dna_save", {
      p_phone: dnaPhone(), p_secret: dnaSecret(), p_result: body
    }).then(function (res) {
      var d = res && res.data;
      if (res && res.ok && d && d.ok) {
        if (d.tested_at) body.testedAt = d.tested_at;
        dnaSaved = body;
        paintSaveNote("결과를 마이페이지에 저장했어요 · 언제든 다시 볼 수 있습니다.", "saved");
        renderMypage(dnaSaved, "show");
        renderStartSaved(dnaSaved);
      } else if (d && d.error === "AUTH") {
        paintSaveNote("로그인 정보가 만료되어 저장하지 못했습니다. 다시 로그인해 주세요.", "bad");
      } else {
        paintSaveNote("결과를 저장하지 못했습니다. 잠시 후 다시 테스트해 주세요.", "bad");
      }
    }).catch(function () {
      paintSaveNote("결과를 저장하지 못했습니다. 네트워크를 확인해 주세요.", "bad");
    });
  }

  /* 내 저장 결과 불러오기 (본인 인증 실패·결과 없음 → null) */
  function dnaFetch() {
    if (!canSave()) return Promise.resolve(null);
    return window.KronosDB.rpc("kronos_dna_get", {
      p_phone: dnaPhone(), p_secret: dnaSecret()
    }).then(function (res) {
      var d = res && res.data;
      return (res && res.ok && d && d.ok) ? (d.result || null) : null;
    }).catch(function () { return null; });
  }

  /* 저장된 결과 → 결과 화면 데이터 (점수·응답 그대로 복원) */
  function storedToResult(st) {
    if (!st || typeof st !== "object") return null;
    var mbti = String(st.mbti || "").toUpperCase();
    var ranked = [];
    (Array.isArray(st.ranked) ? st.ranked : []).forEach(function (x) {
      if (x && TYPES[x.code] && isFinite(Number(x.score))) ranked.push({ code: String(x.code), score: Number(x.score) });
    });
    var gauges = [];
    (Array.isArray(st.gauges) ? st.gauges : []).forEach(function (g, i) {
      var ax = null;
      AXES.forEach(function (a) { if (g && g.key === a.key) ax = a; });
      if (!ax) ax = AXES[i] || null;
      if (!ax) return;
      var lp = Math.round(Number(g && g.lPct));
      if (!isFinite(lp)) return;
      lp = Math.max(0, Math.min(100, lp));
      var letter = String((g && g.letter) || "").toUpperCase();
      if (letter !== ax.L[0] && letter !== ax.R[0]) letter = lp >= 50 ? ax.L[0] : ax.R[0];
      gauges.push({ axis: ax, letter: letter, lPct: lp, rPct: 100 - lp, winL: letter === ax.L[0], tie: lp === 50 });
    });

    if (/^[EI][SN][TF][JP]$/.test(mbti) && ranked.length === TYPE_ORDER.length
        && gauges.length === AXES.length && TYPES[ranked[0].code]) {
      return { role: null, ranked: ranked, top: ranked[0], mbti: mbti, gauges: gauges };
    }
    /* 저장된 점수표가 없거나 깨졌으면 저장된 응답으로 다시 계산 */
    var ans = Array.isArray(st.answers) ? st.answers : [];
    if (ans.length === QUESTIONS.length && ans.every(function (v) {
      var n = Number(v);
      return isFinite(n) && n >= 0 && n < 4 && Math.floor(n) === n;
    })) {
      answers = ans.map(Number);
      return compute();
    }
    return null;
  }

  function applyStored(st, opts) {
    var r = storedToResult(st);
    if (!r) return false;
    if (Array.isArray(st.answers) && st.answers.length === QUESTIONS.length) {
      answers = st.answers.map(Number);
    }
    cur = 0;
    present(r, opts);
    return true;
  }

  function dnaDateKo(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    try {
      return new Intl.DateTimeFormat("ko-KR", {
        timeZone: "Asia/Seoul", year: "numeric", month: "long", day: "numeric"
      }).format(d);
    } catch (e) {
      return d.getFullYear() + "년 " + (d.getMonth() + 1) + "월 " + d.getDate() + "일";
    }
  }

  /* DNA 섹션 인트로 — 저장된 결과 바로 보기 */
  function renderStartSaved(st) {
    if (!el.startSaved) return;
    var t = st && TYPES[st.topCode];
    if (!isMember() || !st || !t) { el.startSaved.hidden = true; return; }
    var meta = document.getElementById("dnaStartSavedMeta");
    if (meta) meta.textContent = String(st.mbti || "") + " · " + t.name;
    el.startSaved.hidden = false;
  }

  /* 마이페이지 — 저장된 결과 요약 카드 / 테스트 전 안내 */
  function renderMypage(st, state) {
    var body = el.mpDnaBody;
    if (!body) return;
    if (state === "loading") {
      if (el.mpDnaState) el.mpDnaState.textContent = "불러오는 중…";
      body.innerHTML = '<p class="mp-dna__load">저장된 결과를 불러오는 중입니다…</p>';
      return;
    }
    if (!isMember()) {
      if (el.mpDnaState) el.mpDnaState.textContent = "로그인 필요";
      body.innerHTML = '<p class="mp-dna__load">로그인하면 저장된 DNA 결과를 여기서 볼 수 있습니다.</p>';
      return;
    }
    var t = st && TYPES[st.topCode];
    if (!st || !t) {
      if (el.mpDnaState) el.mpDnaState.textContent = "아직 없음";
      body.innerHTML =
        '<div class="mp-dna__empty">' +
          '<b>아직 테스트 전입니다</b>' +
          '<span>파크골프 이야기 18문항, 2분이면 내 MBTI 네 글자와 필드 역할 6가지가 나옵니다.</span>' +
          '<button type="button" class="mp-dna__btn mp-dna__btn--main" data-mpdna="start">지금 2분 테스트 시작하기 →</button>' +
        '</div>';
      return;
    }
    var when = dnaDateKo(st.testedAt);
    var second = st.secondCode && TYPES[st.secondCode] ? TYPES[st.secondCode] : null;
    if (el.mpDnaState) el.mpDnaState.textContent = "저장됨";
    body.innerHTML =
      '<div class="mp-dna__card">' +
        '<div class="mp-dna__top">' +
          '<span class="mp-dna__badge" aria-hidden="true">' + t.ico + '</span>' +
          '<div class="mp-dna__main">' +
            '<p class="mp-dna__mbti"><b>' + dnaEsc(st.mbti) + '</b><span>' + dnaEsc(t.name) + '</span></p>' +
            '<p class="mp-dna__meta">' + (when ? '검사일 <b>' + dnaEsc(when) + '</b>' : '검사일 <b>기록 없음</b>') +
              (second ? ' · 보조 성향 <b>' + dnaEsc(second.roleShort) + '</b>' : '') + '</p>' +
          '</div>' +
        '</div>' +
        '<div class="mp-dna__acts">' +
          '<button type="button" class="mp-dna__btn mp-dna__btn--main" data-mpdna="view">결과 자세히 보기</button>' +
          '<button type="button" class="mp-dna__btn mp-dna__btn--gold" data-mpdna="cert">🏆 상장 다시 저장</button>' +
          '<button type="button" class="mp-dna__btn" data-mpdna="retest">다시 테스트하기</button>' +
        '</div>' +
      '</div>';
  }

  function refreshDnaViews() {
    if (!isMember()) {
      dnaSaved = null;
      renderStartSaved(null);
      renderMypage(null, "empty");
      return;
    }
    renderStartSaved(dnaSaved);
    renderMypage(dnaSaved, dnaSaved ? "show" : "loading");
    dnaFetch().then(function (st) {
      dnaSaved = st;
      renderMypage(st, "show");
      renderStartSaved(st);
    });
  }
  function scheduleDnaViews() {
    clearTimeout(dnaRefreshT);
    dnaRefreshT = setTimeout(refreshDnaViews, 140);
  }

  /* 마이페이지 모달 닫기 — 뒤로 가기 기록도 함께 정리됩니다(닫기 버튼과 같은 경로) */
  function closeMypage() {
    var modal = document.getElementById("authModal");
    if (modal && modal.classList.contains("on")) {
      var x = document.getElementById("authClose");
      if (x) { x.click(); return true; }
      try { document.dispatchEvent(new CustomEvent("kronos:authclose")); } catch (e) {}
    }
    return false;
  }

  function withStored(cb) {
    if (dnaSaved) { cb(dnaSaved); return; }
    dnaFetch().then(function (st) { if (st) dnaSaved = st; cb(st); });
  }

  /* [결과 자세히 보기] — 모달을 닫고 #dna 결과 화면을 그대로 복원 */
  function viewStored() {
    closeMypage();
    withStored(function (st) {
      setTimeout(function () {
        if (!st) { toast("저장된 결과가 없습니다. 먼저 테스트를 해 주세요."); return; }
        if (!applyStored(st, { quiet: true })) { toast("저장된 결과를 여는 데 문제가 있었습니다. 다시 테스트해 주세요."); return; }
        var toStage = function () {
          if (!el.stage) return;
          var y = el.stage.getBoundingClientRect().top + window.pageYOffset - 92;
          window.scrollTo({ top: y, behavior: "smooth" });
        };
        if (window.__pickleBack && window.__pickleBack.jump) {
          window.__pickleBack.jump("dna");
          setTimeout(toStage, 340);
        } else {
          toStage();
        }
      }, 320);
    });
  }

  /* [🏆 상장 다시 저장] — 저장된 결과 + 회원 성명으로 상장 모달 */
  function certStored() {
    closeMypage();
    withStored(function (st) {
      setTimeout(function () {
        if (!st) { toast("저장된 결과가 없습니다. 먼저 테스트를 해 주세요."); return; }
        if (!applyStored(st, { quiet: true })) { toast("저장된 결과를 여는 데 문제가 있었습니다."); return; }
        openCert();
      }, 320);
    });
  }

  /* [다시 테스트하기] — 모달을 닫고 1번 문항부터 */
  function retestNow() {
    closeMypage();
    setTimeout(function () {
      if (!isMember()) { pendingStart = true; if (!openLoginModal()) pendingStart = false; return; }
      pendingStart = false;
      fillMemberName();
      beginQuiz();
      if (el.stage && el.stage.getBoundingClientRect) {
        var y = el.stage.getBoundingClientRect().top + window.pageYOffset - 92;
        window.scrollTo({ top: y, behavior: "smooth" });
      }
    }, 320);
  }


  /* --- 공유 --- */
  function share() {
    if (!lastResult) return;
    var t = TYPES[lastResult.top.code];
    var txt = "[크로노스 파크골프 DNA 테스트]\n나의 결과: " + lastResult.mbti + " · " + t.name +
      "\n\"" + MBTI_LINES[lastResult.mbti] + "\"\n파크골프 이야기 18문항, 2분이면 나옵니다.\nhttps://kronosparkgolf.com/#dna";
    if (navigator.share) {
      navigator.share({ title: "내 파크골프 DNA 결과", text: txt, url: "https://kronosparkgolf.com/#dna" })
        .catch(function () { copy(txt); });
    } else {
      copy(txt);
    }
  }

  function copy(txt) {
    var done = function () { toast("결과를 복사했어요. 자녀·동호회에 붙여 넣어 보세요."); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(done, function () { legacyCopy(txt, done); });
    } else {
      legacyCopy(txt, done);
    }
  }

  function legacyCopy(txt, done) {
    var ta = document.createElement("textarea");
    ta.value = txt;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); done(); } catch (e) { toast("복사가 안 되면 화면을 길게 눌러 저장해 주세요."); }
    document.body.removeChild(ta);
  }

  /* ============================================================
     ⑤ 🏆 상장(인증서) 스타일 결과표 — Canvas 1080×1440
     ============================================================ */
  var CERT_W = 1080, CERT_H = 1440;
  var CERT_FONT = '"Pretendard Variable","Pretendard","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  var certLogo = null, certLogoTried = false;

  function certSetF(ctx, w, s) { ctx.font = w + " " + s + "px " + CERT_FONT; }

  function loadCertLogo() {
    if (certLogo || certLogoTried) return Promise.resolve(certLogo);
    return new Promise(function (res) {
      var im = new Image();
      im.onload = function () { certLogo = im; certLogoTried = true; res(im); };
      im.onerror = function () { certLogoTried = true; res(null); };
      im.src = "assets/brand/wordmark_navy.png";
    });
  }

  function cTxt(ctx, txt, x, y, o) {
    o = o || {};
    ctx.save();
    certSetF(ctx, o.w || 600, o.size || 24);
    ctx.fillStyle = o.color || "#2B3A2E";
    ctx.textAlign = o.align || "center";
    ctx.textBaseline = o.base || "alphabetic";
    if (o.track) { try { ctx.letterSpacing = o.track + "px"; } catch (e) {} }
    if (o.alpha != null) ctx.globalAlpha = o.alpha;
    ctx.fillText(String(txt == null ? "" : txt), x, y);
    ctx.restore();
  }

  function cTrack(ctx, txt, cx, y, size, weight, color, track) {
    certSetF(ctx, weight, size);
    var chars = Array.from(txt);
    var ws = chars.map(function (c) { return ctx.measureText(c).width; });
    var total = ws.reduce(function (a, b) { return a + b; }, 0) + track * (chars.length - 1);
    var x = cx - total / 2;
    ctx.save(); ctx.fillStyle = color; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    chars.forEach(function (c, i) { ctx.fillText(c, x, y); x += ws[i] + track; });
    ctx.restore();
    return total;
  }

  function cRR(ctx, x, y, w, h, r) {
    r = Math.min(r, h / 2, w / 2);
    ctx.beginPath();
    if (ctx.roundRect) { ctx.roundRect(x, y, w, h, r); return; }
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function cLine(ctx, x1, y1, x2, y2, color, w) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = w || 1;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore();
  }

  function cDiamond(ctx, x, y, r, color) {
    ctx.save(); ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function cLeaf(ctx, x, y, ang, len, wid, fill) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.beginPath(); ctx.ellipse(0, 0, len, wid, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill; ctx.fill();
    ctx.restore();
  }

  function cLaurel(ctx, sx, sy, cx, cy, ex, ey) {
    ctx.save();
    ctx.strokeStyle = "#A98A46"; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(cx, cy, ex, ey); ctx.stroke();
    var N = 9;
    for (var i = 0; i < N; i++) {
      var t = 0.10 + (i / (N - 1)) * 0.84, mt = 1 - t;
      var x = mt * mt * sx + 2 * mt * t * cx + t * t * ex;
      var y = mt * mt * sy + 2 * mt * t * cy + t * t * ey;
      var dx = 2 * mt * (cx - sx) + 2 * t * (ex - cx);
      var dy = 2 * mt * (cy - sy) + 2 * t * (ey - cy);
      var ang = Math.atan2(dy, dx);
      var len = 19 - Math.abs(t - 0.5) * 8;
      var gold = i % 3 === 0;
      cLeaf(ctx, x - Math.sin(ang) * 7, y + Math.cos(ang) * 7, ang - 0.92, len, 6.6, gold ? "#C7A052" : "#8D9A55");
      cLeaf(ctx, x + Math.sin(ang) * 7, y - Math.cos(ang) * 7, ang + 0.92, len - 2, 5.8, gold ? "#D4B061" : "#9AA763");
    }
    ctx.restore();
  }

  function cArcText(ctx, txt, cx, cy, r, center, span, size, weight, reverse) {
    var chars = Array.from(txt);
    var step = span / Math.max(1, chars.length - 1);
    ctx.save();
    certSetF(ctx, weight || 700, size || 16);
    ctx.fillStyle = "rgba(176,58,44,.92)";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    chars.forEach(function (ch, i) {
      var idx = reverse ? (chars.length - 1 - i) : i;
      var a = center - span / 2 + step * idx;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.rotate(a + (reverse ? -Math.PI / 2 : Math.PI / 2));
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    });
    ctx.restore();
  }

  function kstParts() {
    var out = {};
    try {
      new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" })
        .formatToParts(new Date()).forEach(function (p) { out[p.type] = p.value; });
    } catch (e) {
      var d = new Date();
      out.year = String(d.getFullYear()); out.month = ("0" + (d.getMonth() + 1)).slice(-2); out.day = ("0" + d.getDate()).slice(-2);
    }
    return out;
  }
  function certDateKo() {
    var o = kstParts();
    return o.year + "년 " + parseInt(o.month, 10) + "월 " + parseInt(o.day, 10) + "일";
  }
  function certNo() {
    var o = kstParts();
    return "KR-DNA-" + o.year + o.month + o.day + "-" + (lastResult ? lastResult.mbti : "XXXX");
  }
  function mbtiPairOf(mbti) {
    return mbti.split("").map(function (ch) {
      return { E: "I", I: "E", S: "N", N: "S", T: "F", F: "T", J: "P", P: "J" }[ch];
    }).join("");
  }

  function paintCertificate(ctx, r, t, name, logo) {
    var W = CERT_W, H = CERT_H;

    /* ---- 크림빛 한지 바탕 ---- */
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#FCF7EA"); bg.addColorStop(0.44, "#FDFAF1"); bg.addColorStop(1, "#F6EDDA");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

    var glow = ctx.createRadialGradient(W / 2, 430, 60, W / 2, 430, 780);
    glow.addColorStop(0, "rgba(255,255,255,.92)"); glow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);

    var vig = ctx.createRadialGradient(W / 2, H / 2, 320, W / 2, H / 2, 860);
    vig.addColorStop(0, "rgba(122,90,40,0)"); vig.addColorStop(1, "rgba(122,90,40,.11)");
    ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);

    /* 한지 섬유질 */
    var seed = 20261205;
    function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
    ctx.save();
    for (var i = 0; i < 1150; i++) {
      var fx = rnd() * W, fy = rnd() * H, fl = 5 + rnd() * 34, fa = rnd() * Math.PI;
      ctx.strokeStyle = "rgba(158,128,74," + (0.026 + rnd() * 0.05) + ")";
      ctx.lineWidth = 0.7 + rnd() * 0.7;
      ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + Math.cos(fa) * fl, fy + Math.sin(fa) * fl); ctx.stroke();
    }
    ctx.restore();

    /* ---- 이중 금테 ---- */
    ctx.strokeStyle = "#B8913C"; ctx.lineWidth = 3.2; ctx.strokeRect(46, 46, W - 92, H - 92);
    ctx.strokeStyle = "rgba(184,145,60,.55)"; ctx.lineWidth = 1.2; ctx.strokeRect(61, 61, W - 122, H - 122);
    ctx.strokeStyle = "rgba(184,145,60,.30)"; ctx.lineWidth = 1; ctx.strokeRect(74, 74, W - 148, H - 148);
    function corner(x, y, sx, sy) {
      ctx.save(); ctx.translate(x, y); ctx.scale(sx, sy);
      ctx.strokeStyle = "#B8913C"; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(0, 40); ctx.lineTo(0, 0); ctx.lineTo(40, 0); ctx.stroke();
      ctx.strokeStyle = "rgba(184,145,60,.5)"; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(10, 52); ctx.lineTo(10, 10); ctx.lineTo(52, 10); ctx.stroke();
      cDiamond(ctx, 20, 20, 5, "#C7A052");
      ctx.restore();
    }
    corner(46, 46, 1, 1); corner(W - 46, 46, -1, 1);
    corner(46, H - 46, 1, -1); corner(W - 46, H - 46, -1, -1);

    /* ---- 상단 KRONOS 로고 ---- */
    if (logo) {
      var lw = 300, lh = lw * (logo.height / logo.width);
      ctx.drawImage(logo, (W - lw) / 2, 92, lw, lh);
    } else {
      cTxt(ctx, "KRONOS", W / 2, 122, { size: 40, w: 800, track: 10, color: "#0B1D44" });
    }
    cTxt(ctx, "KRONOS × KPPGF · PARK GOLF DNA TEST", W / 2, 160, { size: 16, w: 700, track: 6, color: "#8A6C22" });

    cTxt(ctx, "파크골프 DNA 성향 인증서", W / 2, 228, { size: 54, w: 800, color: "#143024" });
    cTxt(ctx, "PARK GOLF DNA CERTIFICATE", W / 2, 258, { size: 14, w: 600, track: 8, color: "#AC8C48" });

    cLine(ctx, 300, 290, 480, 290, "rgba(184,145,60,.55)", 1);
    cLine(ctx, 600, 290, 780, 290, "rgba(184,145,60,.55)", 1);
    cDiamond(ctx, W / 2, 290, 6, "#C7A052");

    /* ---- 성명 ---- */
    cTxt(ctx, "성 명", W / 2, 344, { size: 16, w: 700, track: 10, color: "#A98A46" });
    var nameSize = 48, nm = String(name).trim() || "파크골프 동호인";
    function nameWidth(size) {
      certSetF(ctx, 800, size);
      return Array.from(nm).reduce(function (a, c) { return a + ctx.measureText(c).width; }, 0) + 10 * (Array.from(nm).length - 1);
    }
    while (nameSize > 30 && nameWidth(nameSize) > 620) nameSize -= 2;
    cTrack(ctx, nm, W / 2, 404, nameSize, 800, "#0B2418", 10);

    var ug = ctx.createLinearGradient(200, 0, W - 200, 0);
    ug.addColorStop(0, "rgba(184,145,60,0)"); ug.addColorStop(0.5, "rgba(184,145,60,.85)"); ug.addColorStop(1, "rgba(184,145,60,0)");
    ctx.strokeStyle = ug; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(200, 426); ctx.lineTo(W - 200, 426); ctx.stroke();

    /* ---- 월계수 + 대문자 배지 ---- */
    cLaurel(ctx, 540, 590, 408, 566, 252, 470);
    cLaurel(ctx, 540, 590, 672, 566, 828, 470);

    var badgeTxt = r.mbti + "  ·  " + t.name;
    certSetF(ctx, 800, 30);
    var badgeW = Math.min(740, ctx.measureText(badgeTxt).width + 92);
    var badgeH = 74, badgeX = (W - badgeW) / 2, badgeY = 462;
    ctx.save();
    ctx.shadowColor = "rgba(80,58,16,.28)"; ctx.shadowBlur = 22; ctx.shadowOffsetY = 8;
    cRR(ctx, badgeX, badgeY, badgeW, badgeH, 14); ctx.fillStyle = "#0F5132"; ctx.fill();
    ctx.restore();
    ctx.strokeStyle = "#C7A052"; ctx.lineWidth = 2; cRR(ctx, badgeX + 1.5, badgeY + 1.5, badgeW - 3, badgeH - 3, 12.5); ctx.stroke();
    ctx.strokeStyle = "rgba(255,246,220,.35)"; ctx.lineWidth = 1; cRR(ctx, badgeX + 7, badgeY + 7, badgeW - 14, badgeH - 14, 9); ctx.stroke();
    cTxt(ctx, badgeTxt, W / 2, badgeY + 48, { size: 30, w: 800, color: "#FFF8E4", track: 1 });

    /* ---- 핵심 성향 3줄 ---- */
    cTxt(ctx, "핵 심 성 향", W / 2, 642, { size: 15, w: 700, track: 8, color: "#A98A46" });
    cLine(ctx, 240, 636, 430, 636, "rgba(184,145,60,.4)", 1);
    cLine(ctx, 650, 636, 840, 636, "rgba(184,145,60,.4)", 1);
    (CERT_SUMMARY[r.top.code] || []).forEach(function (line, i) {
      cTxt(ctx, line, W / 2, 694 + i * 54, { size: 27, w: 600, color: "#2E3D31" });
    });

    /* ---- MBTI 4축 미니 막대 ---- */
    cTxt(ctx, "MBTI 4가지 성향", W / 2, 872, { size: 15, w: 700, track: 6, color: "#A98A46" });
    cLine(ctx, 250, 866, 430, 866, "rgba(184,145,60,.4)", 1);
    cLine(ctx, 650, 866, 830, 866, "rgba(184,145,60,.4)", 1);

    var cellX = [160, 552], cellW = 368;
    r.gauges.forEach(function (g, idx) {
      var col = idx % 2, row = Math.floor(idx / 2);
      var x = cellX[col], y = 906 + row * 90;
      var lPct = Math.round(g.lPct), rPct = 100 - lPct;

      cTxt(ctx, g.axis.name, x, y, { size: 19, w: 800, color: "#26402F", align: "left" });
      cTxt(ctx, g.axis.L[0] + "  ·  " + g.axis.R[0], x + cellW, y, { size: 14, w: 700, color: "#A6B0A6", align: "right" });

      /* 트랙 */
      var bx = x, by = y + 12, bw = cellW, bh = 20;
      ctx.save(); cRR(ctx, bx, by, bw, bh, 10); ctx.clip();
      ctx.fillStyle = "#EFDDA6"; ctx.fillRect(bx, by, bw, bh);
      var lg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      lg.addColorStop(0, "#1B7A4B"); lg.addColorStop(1, "#0F5132");
      ctx.fillStyle = lg; ctx.fillRect(bx, by, bw * lPct / 100, bh);
      ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.fillRect(bx, by, bw, 3);
      ctx.restore();
      ctx.strokeStyle = "rgba(138,108,34,.35)"; ctx.lineWidth = 1; cRR(ctx, bx, by, bw, bh, 10); ctx.stroke();
      cLine(ctx, bx + bw * lPct / 100, by - 2, bx + bw * lPct / 100, by + bh + 2, "rgba(255,255,255,.9)", 2);

      var winL = g.letter === g.axis.L[0];
      cTxt(ctx, g.axis.L[0] + " " + g.axis.L[1] + " " + lPct + "%", x, y + 58, { size: 14, w: winL ? 800 : 600, color: winL ? "#0F5132" : "#9AA79C", align: "left" });
      cTxt(ctx, rPct + "% " + g.axis.R[1] + " " + g.axis.R[0], x + cellW, y + 58, { size: 14, w: winL ? 600 : 800, color: winL ? "#9AA79C" : "#8A6C22", align: "right" });
    });

    /* ---- 찰떡 궁합 ---- */
    var px = 140, py = 1090, pw = W - 280, ph = 92;
    cRR(ctx, px, py, pw, ph, 14); ctx.fillStyle = "rgba(255,249,232,.9)"; ctx.fill();
    ctx.strokeStyle = "#E7D6A6"; ctx.lineWidth = 1.4; cRR(ctx, px, py, pw, ph, 14); ctx.stroke();
    cTxt(ctx, "찰 떡 궁 합", W / 2, py + 27, { size: 14, w: 700, track: 5, color: "#8A6C22" });
    var pairCode = TYPES[t.pair.code];
    var pairMbti = mbtiPairOf(r.mbti);
    cTxt(ctx, pairMbti + " · " + pairCode.name, W / 2, py + 58, { size: 25, w: 800, color: "#26402F" });
    cTxt(ctx, t.pair.why, W / 2, py + 80, { size: 16, w: 600, color: "#6B7A6F" });

    /* ---- 발급일 · 인장 ---- */
    cLine(ctx, 120, 1216, W - 120, 1216, "rgba(184,145,60,.35)", 1);
    cTxt(ctx, certDateKo() + " 발급", 132, 1256, { size: 20, w: 700, color: "#4A5C50", align: "left" });
    cTxt(ctx, "인증번호 " + certNo(), 132, 1284, { size: 14, w: 600, color: "#9A8757", align: "left" });

    /* 붉은 인장 (KRONOS × KPPGF) */
    var scx = 876, scy = 1270, sr = 72;
    ctx.save(); ctx.translate(scx, scy); ctx.rotate(-0.10);
    ctx.strokeStyle = "rgba(176,58,44,.9)"; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.arc(0, 0, sr, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, 0, sr - 11, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    cArcText(ctx, "KRONOS", scx, scy, sr - 26, -Math.PI / 2, 1.5, 15, 800, false);
    cArcText(ctx, "KPPGF", scx, scy, sr - 26, Math.PI / 2, 1.0, 14, 800, true);
    cTxt(ctx, "DNA", scx, scy + 2, { size: 30, w: 900, color: "rgba(176,58,44,.95)", track: 1 });
    cTxt(ctx, "인 증", scx, scy + 26, { size: 12, w: 700, color: "rgba(176,58,44,.9)", track: 3 });

    /* ---- 하단 ---- */
    cTxt(ctx, "kronosparkgolf.com  ·  KRONOS × KPPGF", W / 2, 1362, { size: 14, w: 600, track: 4, color: "#A08A5A" });

    /* 파스텔 미세 광택 (상단) */
    var shine = ctx.createLinearGradient(0, 46, 0, 260);
    shine.addColorStop(0, "rgba(255,244,214,.5)"); shine.addColorStop(1, "rgba(255,244,214,0)");
    ctx.fillStyle = shine; ctx.fillRect(47, 47, W - 94, 214);
  }

  function drawCertificate(name) {
    var r = lastResult;
    if (!r) return Promise.resolve(false);
    var t = TYPES[r.top.code];
    var cv = el.certCanvas;
    cv.width = CERT_W; cv.height = CERT_H;
    var ctx = cv.getContext("2d");
    var fontsReady = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
    return Promise.all([fontsReady, loadCertLogo()]).then(function (res) {
      paintCertificate(ctx, r, t, name, res[1]);
      return true;
    });
  }

  function certCurrentName() {
    var v = (el.name && el.name.value ? el.name.value : "").replace(/\s+/g, " ").trim();
    return Array.from(v || "파크골프 동호인").slice(0, 16).join("");
  }

  function openCert() {
    if (!lastResult) { toast("먼저 테스트를 완료해 주세요."); return; }
    el.certModal.classList.add("on");
    el.certModal.setAttribute("aria-hidden", "false");
    document.body.classList.add("dna-lock");
    drawCertificate(certCurrentName()).then(function () {
      setTimeout(function () { try { el.certClose.focus(); } catch (e) {} }, 50);
    });
  }

  function closeCert() {
    el.certModal.classList.remove("on");
    el.certModal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("dna-lock");
    try { el.certMake.focus(); } catch (e) {}
  }

  function certFileName() {
    return "크로노스-파크골프-DNA-상장_" + (lastResult ? lastResult.mbti : "") + ".png";
  }

  function downloadCert() {
    var cv = el.certCanvas;
    function save(url) {
      var a = document.createElement("a");
      a.href = url; a.download = certFileName();
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      toast("상장 이미지를 저장했어요. 다운로드 폴더를 확인해 보세요.");
    }
    if (cv.toBlob) {
      cv.toBlob(function (blob) {
        if (!blob) { toast("저장이 안 되었어요. 이미지를 길게 눌러 저장해 주세요."); return; }
        var url = URL.createObjectURL(blob);
        save(url);
        setTimeout(function () { URL.revokeObjectURL(url); }, 8000);
      }, "image/png");
    } else {
      save(cv.toDataURL("image/png"));
    }
  }

  function certText() {
    var r = lastResult, t = TYPES[r.top.code];
    var out = [];
    out.push("[크로노스 파크골프 DNA 성향 인증서]");
    out.push("성명: " + certCurrentName());
    out.push("성향: " + r.mbti + " · " + t.name);
    out.push("MBTI: " + r.gauges.map(function (g) {
      return g.axis.L[0] + " " + Math.round(g.lPct) + "% / " + g.axis.R[0] + " " + Math.round(g.rPct) + "%";
    }).join(" · "));
    out.push("");
    out.push("핵심 성향");
    (CERT_SUMMARY[r.top.code] || []).forEach(function (s, i) { out.push((i + 1) + ". " + s); });
    out.push("찰떡 궁합: " + mbtiPairOf(r.mbti) + " · " + TYPES[t.pair.code].name);
    out.push("발급일: " + certDateKo() + " · " + certNo());
    out.push("https://kronosparkgolf.com/#dna");
    return out.join("\n");
  }

  function copyCertText() {
    var txt = certText();
    function done() { toast("결과 문구를 복사했어요. 카카오톡·문자에 붙여 넣어 보세요."); }
    if (navigator.share) {
      navigator.share({ title: "내 파크골프 DNA 성향 인증서", text: txt })
        .then(function () { toast("공유 창을 열었어요."); })
        .catch(function () {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(txt).then(done, function () { legacyCopy(txt, done); });
          } else legacyCopy(txt, done);
        });
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(done, function () { legacyCopy(txt, done); });
    } else legacyCopy(txt, done);
  }

  /* --- 이벤트 --- */
  function beginQuiz() {
    cur = 0;
    answers = new Array(QUESTIONS.length).fill(-1);
    renderQ();
    show("quiz");
    /* 휴대폰 뒤로 가기 — 테스트 진행 중에는 사이트를 벗어나지 않고 이전 문항으로 */
    if (window.__pickleBack && window.__pickleBack.push) window.__pickleBack.push();
  }
  /* 휴대폰 뒤로 가기 훅 — 퀴즈 중이면 이전 문항, 첫 문항·결과 화면이면 시작 화면 */
  (function () {
    var hook = function () {
      var quiz = document.querySelector('[data-dna="quiz"]');
      var res = document.querySelector('[data-dna="result"]');
      var quizOn = quiz && !quiz.hidden;
      var resOn = res && !res.hidden;
      if (!quizOn && !resOn) return false;
      if (quizOn && cur > 0) {
        prevQ();
        if (window.__pickleBack && window.__pickleBack.push) window.__pickleBack.push();
        return true;
      }
      show("start");
      return true;
    };
    window.__pickleHooks = window.__pickleHooks || [];
    window.__pickleHooks.push(hook);
  })();

  el.start.addEventListener("click", function () {
    if (!isMember()) {
      pendingStart = true;
      toast("로그인하시면 내 이름으로 된 파크골프 DNA 성향 인증서를 바로 발급받으실 수 있습니다.");
      if (!openLoginModal()) pendingStart = false;
      return;
    }
    pendingStart = false;
    fillMemberName();
    beginQuiz();
  });
  el.prev.addEventListener("click", prevQ);
  el.again.addEventListener("click", function () {
    cur = 0;
    answers = new Array(QUESTIONS.length).fill(-1);
    lastResult = null;
    show("start");
    var y = el.stage.getBoundingClientRect().top + window.pageYOffset - 92;
    window.scrollTo({ top: y, behavior: "smooth" });
  });
  el.share.addEventListener("click", share);

  /* 상장 */
  el.certMake.addEventListener("click", openCert);
  el.certDownload.addEventListener("click", downloadCert);
  el.certCopy.addEventListener("click", copyCertText);
  el.certClose.addEventListener("click", closeCert);
  Array.prototype.forEach.call(el.certModal.querySelectorAll("[data-cert-close]"), function (n) {
    n.addEventListener("click", closeCert);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && el.certModal.classList.contains("on")) closeCert();
  });
  if (el.name) {
    el.name.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); openCert(); }
    });
  }

  /* --- 저장된 결과 · 마이페이지 연동 --- */
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest ? e.target.closest("[data-mpdna]") : null;
    if (!b) return;
    var act = b.getAttribute("data-mpdna");
    if (act === "view") { e.preventDefault(); viewStored(); }
    else if (act === "cert") { e.preventDefault(); certStored(); }
    else if (act === "retest" || act === "start") { e.preventDefault(); retestNow(); }
  });
  if (el.startSavedView) {
    el.startSavedView.addEventListener("click", function () {
      withStored(function (st) {
        if (!st) { toast("저장된 결과가 없습니다. 먼저 테스트해 주세요."); return; }
        if (!applyStored(st)) toast("저장된 결과를 여는 데 문제가 있었습니다.");
      });
    });
  }
  document.addEventListener("kronos:session", scheduleDnaViews);
  document.addEventListener("kronos:mypage", scheduleDnaViews);
  scheduleDnaViews();

  window.KronosDNA = {
    refresh: refreshDnaViews,
    stored: function () { return dnaSaved; },
    view: viewStored,
    cert: certStored,
    retest: retestNow
  };
})();

/* ---------- block 17 (원본 index.html 30455행) ---------- */
/* ============================================================================
   휴대폰 '뒤로 가기' 버튼 지원 (2026-12-07)
   · 모달·라이트박스·드로어·관리자 패널이 열릴 때 히스토리 한 칸을 쌓고,
     폰의 뒤로 가기를 누르면 사이트 밖으로 나가지 않고 열린 창을 하나 닫습니다.
   · 화면 안 ×·배경 클릭으로 닫았을 때는 쌓아 둔 기록을 함께 되돌려
     다음 뒤로 가기가 꼬이지 않게 합니다.
   ========================================================================== */
(function () {
  'use strict';
  if (window.__pickleBack) return;

  var SPECS = [{"sel": "#authModal", "close": "#authClose"}, {"sel": "#entryModal", "close": "#entryClose"}, {"sel": "#privacyModal", "close": "[data-privacy-close]"}, {"sel": "#findPwModal", "close": "[data-findpw-close]"}, {"sel": "#appm", "close": "#appmClose"}, {"sel": "#certModal", "close": "#certClose"}, {"sel": "#admModal", "close": "#admClose"}, {"sel": "#admPwModal", "close": "#admPwClose"}, {"sel": "#admData", "close": "#admDataClose"}, {"sel": "#smsModal", "close": "#smsClose"}, {"sel": "#grpView", "close": "#grpViewClose"}, {"sel": "#scpvModal", "close": "#scpvX"}, {"sel": "#lbModal", "close": "#lbModalX"}, {"sel": "#krsLb", "close": "#krsLbClose"}, {"sel": "#holeEdit", "close": "#holeEditClose"}, {"sel": "#scPick", "close": "#scPickX"}, {"sel": "#refModal", "close": "#refmX"}, {"sel": "#parModal", "close": "#parX"}, {"sel": "#bulkModal", "close": "#bulkX"}, {"sel": "#krxSheet", "close": "#krxSheetX"}, {"sel": "#dnaCertModal", "close": "#dnaCertClose"}, {"sel": "#cart", "close": "#cartClose"}, {"sel": "#stfRoot", "close": "#stfClose"}, {"sel": "#stfPanel", "close": "#stfPanelClose"}, {"sel": "#lgdRoot", "close": "#lgdClose"}, {"sel": "#lgdFormPanel", "close": "#lgdFormClose"}, {"sel": "#lgdReceiptPanel", "close": "#lgdReceiptClose"}, {"sel": "#lgdHistPanel", "close": "#lgdHistClose"}, {"sel": ".kxrg", "close": ".kxrg__x"}, {"sel": "#mobileNav", "cls": "on", "close": "#menuBtn"}];
  var KEY = '__pickleOverlay';
  var stack = [];
  var skipPop = 0;
  var pendingBack = 0;
  var closingOwn = [];
  var hooks = [];
  var queued = false;
  var COMBINED = SPECS.map(function (s) { return s.sel; }).join(',');

  function all(sel, root) {
    try { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
    catch (e) { return []; }
  }

  function isOpen(el, sp) {
    if (!el || !el.isConnected || el.hidden) return false;
    if (sp.cls) return el.classList.contains(sp.cls);
    var aria = el.getAttribute('aria-hidden');
    if (aria === 'true') return false;
    /* aria-hidden 을 쓰지 않는 창은 화면에 그려졌는지로 판단합니다 */
    if (aria === 'false') return true;
    var cs = window.getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    return true;
  }

  function clickClose(o) {
    var el = o.el, sp = o.sp, btn = null;
    if (!isOpen(el, sp)) return;
    if (sp.close) {
      try { btn = el.querySelector(sp.close); } catch (e) { btn = null; }
      if (!btn) {
        try {
          var out = document.querySelector(sp.close);
          if (out && out !== el && !el.contains(out)) btn = out;
        } catch (e) { btn = null; }
      }
    }
    if (!btn) {
      btn = el.querySelector('.adm-x, .pmodal__x, .scpv-x, .krs-lb__x, .cert-close-x, .smsx__x, .auth-x, .deck-modal__x, .krx-sheet__x, .dna-cmodal__x, [aria-label*="\uB2EB\uAE30"]');
    }
    if (btn) {
      try { btn.click(); } catch (e) {}
      /* 닫기 버튼이 실제로 창을 닫지 못하는 예외 상황(스크립트 오류·미연결 등) 대비 */
      setTimeout(function () {
        if (isOpen(o.el, sp)) forceHide(o);
      }, 180);
      return;
    }
    forceHide(o);
  }

  /* 마지막 수단 — 열린 상태를 직접 되돌립니다 */
  function forceHide(o) {
    var el = o.el, sp = o.sp;
    if (o.usesHidden) { try { el.hidden = true; } catch (e) {} }
    el.classList.remove('on');
    el.classList.remove('open');
    if (!sp.cls) el.setAttribute('aria-hidden', 'true');
    if (!document.querySelector('[aria-hidden="false"][role="dialog"]')) {
      document.body.style.overflow = '';
    }
  }

  function pushEntry() {
    try {
      history.pushState({ __pickleOverlay: String(Date.now()) }, '', location.href);
    } catch (e) {}
  }

  function queue() {
    if (queued) return;
    queued = true;
    if (window.requestAnimationFrame) requestAnimationFrame(sync);
    else setTimeout(sync, 16);
  }

  function sync() {
    queued = false;
    var found = [];
    for (var i = 0; i < SPECS.length; i++) {
      var sp = SPECS[i], list = all(sp.sel);
      for (var j = 0; j < list.length; j++) {
        if (isOpen(list[j], sp)) found.push({ el: list[j], sp: sp });
      }
    }

    /* 닫힌 창 정리 */
    var removed = [];
    stack = stack.filter(function (o) {
      for (var k = 0; k < found.length; k++) if (found[k].el === o.el) return true;
      removed.push(o);
      return false;
    });
    var backtrack = 0;
    removed.forEach(function (o) {
      var ix = closingOwn.indexOf(o.el);
      if (ix >= 0) { closingOwn.splice(ix, 1); return; }
      /* 안의 링크를 눌러 다른 곳으로 이동하며 닫힌 경우에는 기록을 건드리지 않습니다 */
      if (o.href && o.href !== location.href) return;
      /* 방금 누른 섹션 이동으로 닫혔을 때도 기록을 건드리지 않습니다 */
      if (jumpAt && Date.now() - jumpAt < 1500) return;
      skipPop++;
      backtrack++;
      try { history.back(); } catch (e) { skipPop--; }
    });
    if (backtrack) {
      pendingBack += backtrack;
      setTimeout(queue, 350); /* popstate 가 오지 않는 예외 상황 대비 */
      return;
    }

    /* 새로 열린 창 */
    found.forEach(function (f) {
      for (var k = 0; k < stack.length; k++) if (stack[k].el === f.el) return;
      f.href = location.href;
      /* hidden 속성으로 여닫는 창인지 (닫을 때 hidden=true 로 되돌리기 위해) */
      f.usesHidden = !f.sp.cls && !f.el.classList.contains('on') &&
                     f.el.getAttribute('aria-hidden') !== 'false';
      stack.push(f);
      pushEntry();
    });
  }

  function closeTop() {
    var o = stack[stack.length - 1];
    if (!o) return false;
    closingOwn.push(o.el);
    clickClose(o);
    queue();
    return true;
  }

  /* ==========================================================================
     같은 페이지 섹션 이동 · 뒤로 가기 복귀 (2026-12-07)
     · '주요 서비스'(연맹 '자주 찾는 메뉴')·상단 메뉴·히어로 버튼처럼 이 페이지 안의
       #섹션 으로 이동하는 링크를 누르면, 누르기 직전 스크롤 위치를 히스토리에 한 칸
       쌓고 이동합니다. (e.preventDefault + scrollIntoView 만 해서 기록이 남지 않던 문제)
     · 폰의 뒤로 가기는 사이트를 벗어나지 않고 그 자리(주요 서비스 위치)로 돌아옵니다.
       여러 섹션을 옮겨 다녀도 누른 순서의 거꾸로 한 단계씩 돌아옵니다.
     ========================================================================== */
  var JUMP = '__sectionJump';
  var jumps = [];
  var jumpAt = 0;
  var movedAt = 0;

  /* 브라우저 기본 스크롤 복원이 우리 복귀 위치를 덮어쓰지 않도록 직접 관리합니다 */
  try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) {}

  function scrollNow() {
    return window.pageYOffset || document.documentElement.scrollTop || 0;
  }

  function jumpIdOf(a) {
    if (!a || !a.getAttribute) return '';
    if (a.target === '_blank' || a.hasAttribute('download')) return '';
    var h = a.getAttribute('href') || '';
    if (h.charAt(0) !== '#' || h.length < 2) return '';
    var id = h.slice(1);
    try { id = decodeURIComponent(id); } catch (e) {}
    return document.getElementById(id) ? id : '';
  }

  function scrollToId(id, smooth) {
    var el = document.getElementById(id);
    if (!el) return false;
    if (smooth) {
      try { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return true; } catch (e) {}
    }
    var root = document.documentElement, prev = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    try { el.scrollIntoView({ block: 'start' }); } catch (e2) {}
    root.style.scrollBehavior = prev;
    return true;
  }

  function scrollToY(y) {
    var root = document.documentElement, prev = root.style.scrollBehavior;
    function put() {
      root.style.scrollBehavior = 'auto';
      try { window.scrollTo(0, y); } catch (e) {}
      root.style.scrollBehavior = prev;
    }
    function check() {
      if (Date.now() - movedAt < 400) return;          /* 사용자가 먼저 움직였으면 그대로 둡니다 */
      if (Math.abs(scrollNow() - y) > 2) put();         /* 기본 복원이 덮어썼으면 다시 맞춤 */
    }
    put();
    setTimeout(check, 90);
    setTimeout(check, 280);
  }

  /* 해당 섹션으로 실제 이동했을 때의 스크롤 위치 (헤더 가림 여백 반영) */
  function targetY(id) {
    var el = document.getElementById(id);
    if (!el) return null;
    var pad = 0;
    try { pad = parseFloat(window.getComputedStyle(document.documentElement).scrollPaddingTop) || 0; } catch (e) {}
    try {
      var sm = window.getComputedStyle(el).scrollMarginTop;
      if (sm && sm !== 'auto') pad = Math.max(pad, parseFloat(sm) || 0);
    } catch (e) {}
    return Math.max(0, Math.round(el.getBoundingClientRect().top + scrollNow() - pad));
  }

  function jumpTo(id) {
    var y = scrollNow();
    var ty = targetY(id);
    /* 이미 그 자리면 기록을 쌓지 않습니다(뒤로 가기가 한 번 헛돌지 않게) */
    if (ty !== null && Math.abs(ty - y) < 8) { scrollToId(id, true); return; }
    try {
      history.pushState({ __sectionJump: true, returnY: y, target: id }, '', '#' + id);
      jumps.push({ y: y, target: id });
      jumpAt = Date.now();
    } catch (e) {}
    scrollToId(id, true);
  }

  /* 새로고침·다시 열기 뒤에도 섹션 기록을 이어받습니다 */
  try {
    var st0 = history.state;
    if (st0 && st0[JUMP] && st0.target) jumps.push({ y: st0.returnY || 0, target: st0.target });
  } catch (e) {}

  /* 사용자가 직접 스크롤하기 시작하면 위치 보정을 멈춥니다 */
  (function () {
    var evs = ['touchstart', 'touchmove', 'wheel', 'pointerdown', 'keydown'];
    function mark() { movedAt = Date.now(); }
    for (var i = 0; i < evs.length; i++) {
      try { window.addEventListener(evs[i], mark, { passive: true }); } catch (e) { window.addEventListener(evs[i], mark); }
    }
  })();

  /* 이 페이지 안의 #섹션 링크 — 캡처 단계에서 먼저 가로채 히스토리를 남깁니다 */
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented) return;
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var t = e.target;
    var a = null;
    try { a = t && t.closest ? t.closest('a[href]') : null; } catch (err) { a = null; }
    var id = a ? jumpIdOf(a) : '';
    if (!id) return;
    e.preventDefault();
    jumpTo(id);
  }, true);


  window.addEventListener('popstate', function (e) {
    if (skipPop > 0) {
      skipPop--;
      if (pendingBack > 0) pendingBack--;
      queue();
      return;
    }
    if (stack.length) { closeTop(); return; }
    for (var i = hooks.length - 1; i >= 0; i--) {
      try { if (hooks[i]()) return; } catch (err) {}
    }
    /* 섹션 이동에서 뒤로 돌아온 경우 — 사이트를 벗어나지 않고 그 자리로 복귀 */
    if (jumps.length) {
      var jr = jumps.pop();
      scrollToY(jr.y);
      return;
    }
    /* 앞으로 가기로 섹션에 다시 들어온 경우 */
    if (e.state && e.state[JUMP] && e.state.target) {
      jumps.push({ y: e.state.returnY || 0, target: e.state.target });
      scrollToId(e.state.target, false);
      return;
    }
    /* 이미 닫힌 창의 남은 기록을 만나면 조용히 한 칸 더 되돌립니다 */
    if (e.state && e.state[KEY]) {
      skipPop++;
      try { history.back(); } catch (err) { skipPop--; }
    }
  });

  function relevant(m) {
    if (!m.target || m.target.nodeType !== 1) return false;
    if (m.type === 'attributes') {
      if (m.attributeName === 'style') return false;
      var t = m.target;
      try {
        if (t.matches && t.matches(COMBINED)) return true;
        if (t.closest && t.closest(COMBINED)) return true;
      } catch (e) {}
      return false;
    }
    var nodes = m.addedNodes || [];
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (!n || n.nodeType !== 1) continue;
      try {
        if (n.matches && n.matches(COMBINED)) return true;
        if (n.querySelector && n.querySelector(COMBINED)) return true;
      } catch (e) {}
    }
    return false;
  }

  if (window.MutationObserver) {
    var mo = new MutationObserver(function (list) {
      for (var i = 0; i < list.length; i++) {
        if (relevant(list[i])) { queue(); return; }
      }
    });
    mo.observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['class', 'aria-hidden', 'hidden']
    });
  }

  /* 다시 앞으로 돌아왔을 때(pageshow) 상태 초기화 */
  window.addEventListener('pageshow', function (e) {
    if (e.persisted) { stack = []; skipPop = 0; pendingBack = 0; closingOwn = []; jumps = []; queue(); }
  });

  /* 이 모듈보다 먼저 등록된 뒤로 가기 훅(예: DNA 테스트)을 이어받습니다 */
  if (window.__pickleHooks && window.__pickleHooks.length) {
    for (var hi = 0; hi < window.__pickleHooks.length; hi++) {
      if (typeof window.__pickleHooks[hi] === 'function') hooks.push(window.__pickleHooks[hi]);
    }
  }

  window.__pickleBack = {
    push: function () {
      if (skipPop > 0 || pendingBack > 0) setTimeout(pushEntry, 520);
      else pushEntry();
    },
    register: function (fn) { if (typeof fn === 'function') hooks.push(fn); },
    isOpen: function () { return stack.length > 0; },
    jump: function (id) { if (document.getElementById(id)) jumpTo(id); },
    debug: function () { return { stack: stack.map(function (o) { return o.sp.sel; }) }; }
  };

  queue();
})();
