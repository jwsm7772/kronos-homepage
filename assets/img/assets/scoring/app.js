/* ==========================================================================
   파크골프 전자 스코어링 — 대회 본부 / 홀 기록원 / 선수 조회
   단일 페이지·무네트워크. 저장은 pickle.widget.save 하나만 쓴다.
   ========================================================================== */
(function () {
  'use strict';

  /* ---------------------------------------------------------------- 상수 */
  var COURSES = ['A', 'B', 'C', 'D'];
  var HOLES = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  var GROUP_COUNT = 12;
  var TEAM_SIZE = 4;
  var MIN_STROKE = 1;
  var MAX_STROKE = 15;

  var DEFAULT_PARS = {
    A: [3, 4, 3, 4, 5, 3, 4, 3, 4],
    B: [4, 3, 5, 3, 4, 4, 3, 5, 3],
    C: [3, 5, 4, 3, 4, 3, 5, 4, 3],
    D: [4, 3, 4, 5, 3, 4, 3, 4, 5]
  };

  /* 대회 분위기를 바로 볼 수 있는 시드 데이터: 1~4조 16명, A코스 9홀 + B코스 5홀 기록 완료 */
  var SAMPLE = [
    ['이승민', 'M', [5, 3, 2, 6, 4, 3, 3, 5, 4, 4, 3, 5, 3, 4]],
    ['황성훈', 'M', [3, 4, 2, 4, 5, 3, 4, 4, 4, 5, 3, 4, 4, 3]],
    ['김정수', 'M', [2, 5, 3, 4, 4, 3, 3, 3, 5, 5, 3, 5, 3, 4]],
    ['박만복', 'M', [3, 3, 3, 5, 5, 3, 6, 3, 4, 4, 2, 5, 5, 4]],
    ['최영자', 'F', [4, 5, 4, 4, 5, 3, 4, 3, 4, 6, 2, 5, 5, 4]],
    ['정순임', 'F', [6, 4, 2, 4, 5, 5, 4, 2, 6, 5, 3, 6, 4, 4]],
    ['강태식', 'M', [4, 5, 3, 2, 5, 4, 4, 6, 4, 4, 3, 7, 3, 5]],
    ['조말순', 'F', [2, 5, 4, 5, 7, 3, 3, 7, 4, 5, 3, 7, 4, 5]],
    ['윤재호', 'M', [3, 4, 4, 4, 5, 3, 4, 3, 4, 4, 3, 4, 3, 3]],
    ['임복순', 'F', [3, 4, 4, 4, 6, 2, 3, 2, 3, 6, 3, 5, 3, 4]],
    ['한상철', 'M', [5, 4, 3, 4, 5, 3, 5, 4, 4, 4, 2, 5, 3, 7]],
    ['서금자', 'F', [3, 5, 3, 3, 6, 2, 5, 2, 3, 4, 3, 6, 3, 4]],
    ['오현우', 'M', [3, 4, 2, 3, 5, 3, 3, 3, 4, 5, 5, 5, 4, 4]],
    ['배영숙', 'F', [3, 3, 2, 4, 5, 2, 4, 4, 4, 7, 4, 6, 3, 4]],
    ['노동철', 'M', [4, 3, 3, 6, 7, 3, 3, 3, 5, 5, 3, 4, 4, 5]],
    ['심미경', 'F', [3, 4, 4, 6, 5, 4, 5, 3, 4, 5, 3, 6, 5, 4]]
  ];

  /* ---------------------------------------------------------------- 런타임 */
  var W = (window.pickle && window.pickle.widget) || shim();

  function shim() {
    var mem = null;
    return {
      get state() { return mem; },
      save: function (d) { mem = d; return Promise.resolve(); },
      signal: function () {},
      onstate: null,
      oncommand: null,
      close: function () {}
    };
  }

  var state = null;
  var draft = {};
  var dirty = {};
  var draftKey = '';
  var keypadFor = null;
  var autoNext = true;
  var lastSignal = 0;
  var lastQuery = '';

  var el = {};
  ['eventName', 'tabs', 'courseChips', 'holeChips', 'groupChips', 'recHoleCode', 'recTitle',
    'recSub', 'recBadges', 'playerList', 'btnParFill', 'btnSubmit', 'submitLabel', 'autoNext',
    'kpis', 'matrix', 'progNote', 'lbBody', 'lbFilters', 'lbTable', 'cutbar', 'btnCut', 'btnAward',
    'searchForm', 'searchInput', 'quickChips', 'lookupResult', 'toast', 'btnData', 'dataSheet',
    'btnCloseSheet', 'fieldEvent', 'newNo', 'newName', 'newGroup', 'newGender', 'btnAddPlayer',
    'roster', 'rosterCount', 'btnReset', 'btnSample', 'clock'
  ].forEach(function (id) { el[id] = document.getElementById(id); });

  /* ---------------------------------------------------------------- 상태 */
  function K(c, h) { return c + '-' + h; }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function parOf(s, c, h) { return s.pars[c][h - 1]; }

  function coursePar(s, c) { return s.pars[c].reduce(function (a, b) { return a + b; }, 0); }

  function totalPar(s) { return COURSES.reduce(function (a, c) { return a + coursePar(s, c); }, 0); }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function sampleState() {
    var s = {
      v: 1,
      event: '2026 전국 파크골프 선수권대회',
      pars: clone(DEFAULT_PARS),
      players: [],
      scores: {},
      nextId: 1
    };
    SAMPLE.forEach(function (row, i) {
      var id = 'p' + (s.nextId++);
      var p = {
        id: id,
        no: 101 + i,
        name: row[0],
        group: 1 + Math.floor(i / TEAM_SIZE),
        gender: row[1]
      };
      s.players.push(p);
      var m = {};
      row[2].forEach(function (v, k) {
        var c = k < 9 ? 'A' : 'B';
        var h = k < 9 ? k + 1 : k - 9 + 1;
        m[K(c, h)] = v;
      });
      s.scores[id] = m;
    });
    s.ui = { view: 'recorder', course: 'A', hole: 1, group: 1, filter: 'all', query: '' };
    s.metrics = {};
    return s;
  }

  function blankState() {
    var s = sampleState();
    Object.keys(s.scores).forEach(function (id) { s.scores[id] = {}; });
    return s;
  }

  function migrate(raw) {
    var s = clone(raw);
    if (!s.pars || !s.pars.A) s.pars = clone(DEFAULT_PARS);
    if (!s.players) s.players = [];
    if (!s.scores) s.scores = {};
    if (!s.event) s.event = '2026 전국 파크골프 선수권대회';
    if (!s.nextId) s.nextId = s.players.length + 1;
    if (!s.ui) s.ui = {};
    s.ui.view = s.ui.view || 'recorder';
    s.ui.course = COURSES.indexOf(s.ui.course) >= 0 ? s.ui.course : 'A';
    s.ui.hole = s.ui.hole >= 1 && s.ui.hole <= 9 ? s.ui.hole : 1;
    s.ui.group = s.ui.group >= 1 && s.ui.group <= GROUP_COUNT ? s.ui.group : 1;
    s.ui.filter = ['all', 'cut', 'award'].indexOf(s.ui.filter) >= 0 ? s.ui.filter : 'all';
    s.ui.query = s.ui.query || '';
    if (!s.metrics) s.metrics = {};
    s.players.forEach(function (p) {
      if (!s.scores[p.id]) s.scores[p.id] = {};
      p.group = clamp(p.group || 1, 1, GROUP_COUNT);
    });
    return s;
  }

  /* -------------------------------------------------------------- 집계 */
  function scoreOf(s, p, c, h) {
    var m = s.scores[p.id] || {};
    return typeof m[K(c, h)] === 'number' ? m[K(c, h)] : null;
  }

  function courseTotal(s, p, c) {
    var sum = 0, n = 0;
    HOLES.forEach(function (h) {
      var v = scoreOf(s, p, c, h);
      if (v !== null) { sum += v; n++; }
    });
    return { sum: sum, n: n };
  }

  function playerTotals(s, p) {
    var total = 0, n = 0, byCourse = {}, parPlayed = 0;
    COURSES.forEach(function (c) {
      var t = courseTotal(s, p, c);
      byCourse[c] = t;
      total += t.sum;
      n += t.n;
      HOLES.forEach(function (h) {
        if (scoreOf(s, p, c, h) !== null) parPlayed += parOf(s, c, h);
      });
    });
    return { total: total, n: n, byCourse: byCourse, parPlayed: parPlayed };
  }

  function playersInGroup(s, g) {
    return s.players
      .filter(function (p) { return p.group === g; })
      .sort(function (a, b) { return a.no - b.no; });
  }

  /* 공식 동타 처리: 총타수 → D·C·B·A 코스 합계 → D-9홀부터 역순 */
  function compareRows(a, b) {
    if (a.n === 0 && b.n > 0) return 1;
    if (b.n === 0 && a.n > 0) return -1;
    if (a.total !== b.total) return a.total - b.total;
    var i, c, tA, tB, va, vb;
    for (i = 0; i < COURSES.length; i++) {
      c = ['D', 'C', 'B', 'A'][i];
      tA = a.byCourse[c]; tB = b.byCourse[c];
      if (tA.n > 0 && tB.n > 0 && tA.sum !== tB.sum) return tA.sum - tB.sum;
    }
    for (i = 0; i < COURSES.length; i++) {
      c = ['D', 'C', 'B', 'A'][i];
      for (var h = 9; h >= 1; h--) {
        va = a.sc[K(c, h)]; vb = b.sc[K(c, h)];
        if (typeof va === 'number' && typeof vb === 'number' && va !== vb) return va - vb;
      }
    }
    return 0;
  }

  function ranked(s) {
    var rows = s.players.map(function (p) {
      var t = playerTotals(s, p);
      return { p: p, sc: s.scores[p.id] || {}, total: t.total, n: t.n, byCourse: t.byCourse, parPlayed: t.parPlayed };
    });
    rows.sort(compareRows);
    rows.forEach(function (r, i) {
      r.pos = i + 1;
      r.tiedBefore = i > 0 && rows[i - 1].total === r.total && r.n > 0;
      r.tiedAfter = i < rows.length - 1 && rows[i + 1].total === r.total && r.n > 0;
    });
    return rows;
  }

  function cutRank(s) { return Math.max(1, Math.ceil(s.players.length / 2)); }

  function holeStats(s, c, h) {
    var count = 0;
    s.players.forEach(function (p) {
      if (scoreOf(s, p, c, h) !== null) count++;
    });
    return count;
  }

  function groupHoleDone(s, g, c, h) {
    var ps = playersInGroup(s, g);
    if (!ps.length) return false;
    return ps.every(function (p) { return scoreOf(s, p, c, h) !== null; });
  }

  function recordedHoles(s) {
    var n = 0;
    s.players.forEach(function (p) { n += Object.keys(s.scores[p.id] || {}).length; });
    return n;
  }

  function metricsOf(s) {
    var rows = ranked(s);
    var done = recordedHoles(s);
    var expect = s.players.length * 36;
    var best = null;
    for (var i = 0; i < rows.length; i++) { if (rows[i].n > 0) { best = rows[i]; break; } }
    return {
      players_total: s.players.length,
      groups_active: Object.keys(s.players.reduce(function (m, p) { m[p.group] = 1; return m; }, {})).length,
      holes_recorded: done,
      holes_expected: expect,
      progress_pct: expect ? Math.round((done / expect) * 100) : 0,
      leader_strokes: best ? best.total : 0,
      leaderboard_rows: rows.length
    };
  }

  /* ---------------------------------------------------------------- 저장 */
  function render() {
    el.eventName.textContent = state.event;
    renderTabs();
    if (state.ui.view === 'recorder') renderRecorder();
    if (state.ui.view === 'hq') renderHQ();
    if (state.ui.view === 'lookup') renderLookup();
  }

  function commit(next, opts) {
    state = next;
    state.metrics = metricsOf(state);
    render();
    try {
      var pr = W.save(state);
      if (pr && pr.catch) pr.catch(function () {});
    } catch (e) { /* 저장 실패는 화면을 막지 않는다 */ }
    return Promise.resolve();
  }

  function signal(text) {
    var now = Date.now();
    if (now - lastSignal < 3000) return;
    lastSignal = now;
    try { W.signal(text); } catch (e) {}
  }

  var toastTimer = null;
  function toast(msg, warn) {
    el.toast.textContent = msg;
    el.toast.classList.toggle('is-warn', !!warn);
    el.toast.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.classList.remove('is-on'); }, 2400);
  }

  function fmtDelta(d) {
    if (d === 0) return 'E';
    return d > 0 ? '+' + d : '−' + Math.abs(d);
  }

  function deltaClass(d) {
    return d < 0 ? 'delta--under' : (d > 0 ? 'delta--over' : 'delta--even');
  }

  /* ---------------------------------------------------------------- 탭 */
  function setView(v) {
    if (state.ui.view === v) return;
    var next = clone(state);
    next.ui.view = v;
    commit(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderTabs() {
    Array.prototype.forEach.call(el.tabs.querySelectorAll('.tab'), function (b) {
      b.setAttribute('aria-selected', b.dataset.view === state.ui.view ? 'true' : 'false');
    });
    ['recorder', 'hq', 'lookup'].forEach(function (v) {
      document.getElementById('view-' + v).hidden = state.ui.view !== v;
    });
  }

  /* ---------------------------------------------------------- ① 기록원 */
  function ensureDraft(force) {
    var key = state.ui.course + '|' + state.ui.hole + '|' + state.ui.group;
    if (!force && key === draftKey) return;
    draftKey = key;
    draft = {};
    dirty = {};
    keypadFor = null;
    var par = parOf(state, state.ui.course, state.ui.hole);
    playersInGroup(state, state.ui.group).forEach(function (p) {
      var v = scoreOf(state, p, state.ui.course, state.ui.hole);
      draft[p.id] = v === null ? par : v;
    });
  }

  function playerCardHTML(p, par) {
    var val = draft[p.id];
    var d = val - par;
    var valCls = d < 0 ? ' is-under' : (d > 0 ? ' is-over' : '');
    var dCls = d < 0 ? 'parstate--under' : (d > 0 ? 'parstate--over' : 'parstate--even');
    var dTxt = d === 0 ? '파' : fmtDelta(d);
    var touched = dirty[p.id] ? ' is-touched' : '';
    var pad = '';
    if (keypadFor === p.id) {
      var btns = '';
      for (var n = 1; n <= 9; n++) {
        btns += '<button type="button" data-act="set" data-v="' + n + '" aria-pressed="' + (val === n) + '">' + n + '</button>';
      }
      pad = '<div class="keypad" role="group" aria-label="타수 직접 선택">' + btns + '</div>';
    }
    return '<div class="pcard' + touched + '" data-pid="' + p.id + '">' +
      '<div class="pcard__id">' +
        '<span class="pcard__no">' + p.no + '</span>' +
        '<div style="min-width:0">' +
          '<p class="pcard__name">' + esc(p.name) + '</p>' +
          '<p class="pcard__meta">' + p.group + '조 · ' + (p.gender === 'F' ? '여' : '남') +
            ' · <span class="parstate ' + dCls + '">' + dTxt + '</span></p>' +
        '</div>' +
      '</div>' +
      '<div class="stepper">' +
        '<button class="step step--minus" type="button" data-act="minus" aria-label="' + esc(p.name) + ' 타수 줄이기">−</button>' +
        '<button class="stepval' + valCls + '" type="button" data-act="val" aria-label="' + esc(p.name) + ' 타수 ' + val + ', 직접 입력">' + val + '</button>' +
        '<button class="step step--plus" type="button" data-act="plus" aria-label="' + esc(p.name) + ' 타수 늘리기">+</button>' +
      '</div>' + pad + '</div>';
  }

  function esc(t) {
    return String(t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function renderRecorder() {
    ensureDraft(false);
    var ui = state.ui;

    el.courseChips.innerHTML = COURSES.map(function (c) {
      var done = 0;
      s_playersEach(function (p) {
        HOLES.forEach(function (h) { if (scoreOf(state, p, c, h) !== null) done++; });
      });
      var total = state.players.length * 9;
      return '<button class="cchip" type="button" data-course="' + c + '" aria-pressed="' + (c === ui.course) + '">' +
        c + ' 코스<small>파 ' + coursePar(state, c) + ' · ' + done + '/' + total + '</small></button>';
    }).join('');

    el.holeChips.innerHTML = HOLES.map(function (h) {
      var done = groupHoleDone(state, ui.group, ui.course, h);
      return '<button class="hchip' + (done ? ' is-done' : '') + '" type="button" data-hole="' + h + '" aria-pressed="' + (h === ui.hole) + '">' +
        '<b>' + h + '</b><small>파' + parOf(state, ui.course, h) + '</small></button>';
    }).join('');

    var gchips = '';
    for (var g = 1; g <= GROUP_COUNT; g++) {
      var ps = playersInGroup(state, g);
      gchips += '<button class="gchip' + (ps.length ? '' : ' is-empty') + '" type="button" data-group="' + g + '" aria-pressed="' + (g === ui.group) + '" title="' + g + '조 ' + ps.length + '명">' + g + '</button>';
    }
    el.groupChips.innerHTML = gchips;

    var group = playersInGroup(state, ui.group);
    var par = parOf(state, ui.course, ui.hole);
    el.recHoleCode.textContent = ui.course + '-' + ui.hole;
    el.recTitle.textContent = ui.course + ' 코스 ' + ui.hole + '번 홀';
    el.recSub.textContent = '파 ' + par + ' · ' + ui.group + '조 · ' + group.length + '명';

    if (!group.length) {
      el.playerList.innerHTML = '<div class="players-empty">' + ui.group + '조에 등록된 선수가 없습니다.' +
        '<br><button class="btn btn--ghost" type="button" data-act="addgroup">이 조에 선수 등록</button></div>';
    } else {
      el.playerList.innerHTML = group.map(function (p) { return playerCardHTML(p, par); }).join('');
    }

    refreshSubmitState();
  }

  function s_playersEach(fn) { state.players.forEach(fn); }

  function refreshSubmitState() {
    var ui = state.ui;
    var group = playersInGroup(state, ui.group);
    var done = groupHoleDone(state, ui.group, ui.course, ui.hole);
    var badges = '';
    if (!group.length) {
      badges = '<span class="badge badge--wait">선수 없음</span>';
    } else if (done) {
      badges = '<span class="badge badge--done">제출 완료 · 수정 가능</span>';
    } else {
      var filled = group.filter(function (p) { return scoreOf(state, p, ui.course, ui.hole) !== null; }).length;
      badges = '<span class="badge badge--wait">기록 중 ' + filled + '/' + group.length + '</span>';
    }
    el.recBadges.innerHTML = badges;
    el.submitLabel.textContent = done ? '수정 저장 · 본부 전송' : '홀 완료 · 본부 전송';
  }

  function refreshCard(pid) {
    var host = el.playerList.querySelector('[data-pid="' + pid + '"]');
    if (!host) { renderRecorder(); return; }
    var p = state.players.filter(function (x) { return x.id === pid; })[0];
    if (!p) return;
    var par = parOf(state, state.ui.course, state.ui.hole);
    var val = draft[pid];
    var d = val - par;
    var valEl = host.querySelector('.stepval');
    valEl.textContent = val;
    valEl.className = 'stepval' + (d < 0 ? ' is-under' : (d > 0 ? ' is-over' : ''));
    var st = host.querySelector('.parstate');
    st.textContent = d === 0 ? '파' : fmtDelta(d);
    st.className = 'parstate ' + (d < 0 ? 'parstate--under' : (d > 0 ? 'parstate--over' : 'parstate--even'));
    host.classList.toggle('is-touched', !!dirty[pid]);
    Array.prototype.forEach.call(host.querySelectorAll('.keypad button'), function (b) {
      b.setAttribute('aria-pressed', String(Number(b.dataset.v) === val));
    });
  }

  function stepPlayer(pid, dir) {
    var par = parOf(state, state.ui.course, state.ui.hole);
    var v = draft[pid];
    if (typeof v !== 'number') v = par;
    draft[pid] = clamp(v + dir, MIN_STROKE, MAX_STROKE);
    dirty[pid] = true;
    refreshCard(pid);
  }

  function setPlayerScore(pid, v) {
    draft[pid] = clamp(v, MIN_STROKE, MAX_STROKE);
    dirty[pid] = true;
    refreshCard(pid);
  }

  function advanceHole() {
    var ui = state.ui;
    var ci = COURSES.indexOf(ui.course);
    var nextHole = ui.hole + 1;
    var nextCourse = ui.course;
    if (nextHole > 9) {
      nextHole = 1;
      nextCourse = COURSES[(ci + 1) % COURSES.length];
    }
    var next = clone(state);
    next.ui.hole = nextHole;
    next.ui.course = nextCourse;
    commit(next);
  }

  function submitHole() {
    var ui = state.ui;
    var group = playersInGroup(state, ui.group);
    if (!group.length) { toast(ui.group + '조에 등록된 선수가 없습니다', true); return; }
    var c = ui.course, h = ui.hole;
    var next = clone(state);
    group.forEach(function (p) {
      if (!next.scores[p.id]) next.scores[p.id] = {};
      next.scores[p.id][K(c, h)] = clamp(draft[p.id], MIN_STROKE, MAX_STROKE);
    });
    dirty = {};
    commit(next, { silent: true });
    toast(c + '-' + h + ' · ' + ui.group + '조 저장 완료 · 본부 반영');
    signal(ui.group + '조 ' + c + '-' + h + '홀 ' + group.length + '명 기록이 본부 리더보드에 반영됐습니다.');
    if (autoNext) advanceHole();
  }

  /* ------------------------------------------------------------- ② 본부 */
  function renderHQ() {
    var rows = ranked(state);
    var done = recordedHoles(state);
    var expect = state.players.length * 36;
    var pct = expect ? Math.round((done / expect) * 100) : 0;
    var best = null;
    for (var i = 0; i < rows.length; i++) { if (rows[i].n > 0) { best = rows[i]; break; } }

    var avg = 0, avgN = 0;
    rows.forEach(function (r) { if (r.n > 0) { avg += r.total; avgN++; } });
    avg = avgN ? avg / avgN : 0;
    el.kpis.innerHTML = [
      kpi('참가 선수', state.players.length + '명', '조 ' + Object.keys(state.players.reduce(function (m, p) { m[p.group] = 1; return m; }, {})).length + '개 편성'),
      kpi('기록 진행률', pct + '%', done + ' / ' + expect + '홀'),
      kpi('평균 타수', avgN ? avg.toFixed(1) : '–', '기록 선수 ' + avgN + '명 기준'),
      kpi('선두', best ? best.total + '타' : '–', best ? fmtDelta(best.total - best.parPlayed) + ' · ' + best.n + '홀 파 ' + best.parPlayed : '기록 대기')
    ].join('');

    el.progNote.textContent = done + '개 홀 기록 · ' + pct + '%';

    /* 36홀 매트릭스 */
    var maxCount = Math.max(1, state.players.length);
    var head = '<div class="mrow"><div class="mrow__label"></div>';
    HOLES.forEach(function (h) { head += '<div class="mcolhead">' + h + '</div>'; });
    head += '</div>';
    var body = '';
    COURSES.forEach(function (c) {
      body += '<div class="mrow"><div class="mrow__label">' + c + '</div>';
      HOLES.forEach(function (h) {
        var n = holeStats(state, c, h);
        var lvl = n === 0 ? 0 : (n >= maxCount ? 3 : (n >= maxCount * 0.6 ? 2 : 1));
        var sel = (c === state.ui.course && h === state.ui.hole) ? ' mcell--sel' : '';
        body += '<button class="mcell mcell--s' + lvl + sel + '" type="button" data-c="' + c + '" data-h="' + h +
          '" title="' + c + '-' + h + ' · ' + n + '명 기록">' + (n || '·') + '</button>';
      });
      body += '</div>';
    });
    el.matrix.innerHTML = head + body;

    /* 필터 */
    Array.prototype.forEach.call(el.lbFilters.querySelectorAll('.chip'), function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.filter === state.ui.filter));
    });

    /* 순위표 */
    var cut = cutRank(state);
    var list = rows;
    if (state.ui.filter === 'cut') list = rows.filter(function (r) { return r.pos <= cut; });
    if (state.ui.filter === 'award') list = rows.filter(function (r) { return r.pos <= 200; });

    var html = '';
    list.forEach(function (r) {
      var d = r.total - r.parPlayed;
      var rkCls = r.pos === 1 ? ' rk--1' : (r.pos === 2 ? ' rk--2' : (r.pos === 3 ? ' rk--3' : ''));
      var inCut = r.pos <= cut;
      var st = inCut ? '<span class="st-chip st-chip--pass">결선</span>' : '<span class="st-chip st-chip--cut">컷오프</span>';
      if (r.pos <= 200 && state.ui.filter === 'award') st = '<span class="st-chip st-chip--award">시상</span>';
      if (r.n === 0) st = '<span class="st-chip st-chip--live">미시작</span>';
      var tie = (r.tiedBefore || r.tiedAfter) ? ' title="동타 · 백카운트 적용"' : '';
      html += '<tr data-pid="' + r.p.id + '"' + (r.pos === cut && r.pos < rows.length ? ' class="is-cutline"' : '') + '>' +
        '<td class="c-rank"><span class="rk' + rkCls + '">' + r.pos + '</span></td>' +
        '<td class="c-no">' + r.p.no + '</td>' +
        '<td class="c-name"><span class="bib">' + r.p.no + '</span>' + esc(r.p.name) + (r.tiedBefore || r.tiedAfter ? '<span class="tie">동타</span>' : '') + '</td>' +
        '<td class="c-grp">' + r.p.group + '</td>' +
        '<td class="c-course">' + (r.byCourse.A.n ? r.byCourse.A.sum : '–') + '</td>' +
        '<td class="c-course">' + (r.byCourse.B.n ? r.byCourse.B.sum : '–') + '</td>' +
        '<td class="c-course">' + (r.byCourse.C.n ? r.byCourse.C.sum : '–') + '</td>' +
        '<td class="c-course">' + (r.byCourse.D.n ? r.byCourse.D.sum : '–') + '</td>' +
        '<td class="c-total">' + (r.n ? r.total : '–') + '</td>' +
        '<td class="c-delta"><span class="delta ' + deltaClass(r.n ? d : 0) + '">' + (r.n ? fmtDelta(d) : '–') + '</span></td>' +
        '<td class="c-state">' + st + '</td></tr>';
    });
    if (!html) html = '<tr><td colspan="11" style="padding:20px;text-align:center;color:var(--pickle-text-tertiary,#8b98a6)">조건에 맞는 선수가 없습니다</td></tr>';
    el.lbBody.innerHTML = html;

    var passCount = rows.filter(function (r) { return r.pos <= cut && r.n > 0; }).length;
    el.cutbar.innerHTML = '결선 진출 기준 <b>상위 50% = ' + cut + '위까지</b> · 현재 통과 <b>' + passCount + '명</b> / ' + state.players.length + '명' +
      (state.ui.filter === 'award' ? ' · 시상 대상 상위 200위 표시 중' : '');
  }

  function kpi(label, value, sub) {
    return '<div class="kpi"><p class="kpi__label">' + label + '</p><p class="kpi__value">' + value + '</p><p class="kpi__sub">' + sub + '</p></div>';
  }

  /* ------------------------------------------------------- ③ 선수 조회 */
  function findPlayers(q) {
    var t = String(q).trim();
    if (!t) return [];
    var lower = t.toLowerCase();
    return state.players.filter(function (p) {
      return String(p.no) === t || String(p.no).indexOf(t) === 0 || p.name.indexOf(t) >= 0 || p.name.toLowerCase().indexOf(lower) >= 0;
    }).sort(function (a, b) { return a.no - b.no; });
  }

  function renderLookup() {
    var q = state.ui.query || '';
    if (el.searchInput.value !== q && document.activeElement !== el.searchInput) el.searchInput.value = q;

    el.quickChips.innerHTML = state.players.slice(0, 8).map(function (p) {
      return '<button type="button" data-no="' + p.no + '">' + p.no + ' ' + esc(p.name) + '</button>';
    }).join('');

    if (!q) {
      el.lookupResult.innerHTML = '<div class="empty-state"><h3>배번이나 이름으로 조회하세요</h3>' +
        '<p>전체 36홀 스코어카드와 현재 순위, 결선 진출 여부를 바로 확인할 수 있습니다.</p></div>';
      return;
    }

    var hits = findPlayers(q);
    if (!hits.length) {
      el.lookupResult.innerHTML = '<div class="empty-state"><h3>일치하는 선수가 없습니다</h3><p>배번(예: 101) 또는 이름(예: 이승민)을 다시 확인해 주세요.</p></div>';
      return;
    }

    var rows = ranked(state);
    var cut = cutRank(state);
    var p = hits[0];
    var row = rows.filter(function (r) { return r.p.id === p.id; })[0];
    var d = row.total - row.parPlayed;
    var inCut = row.pos <= cut;

    var listHtml = '';
    if (hits.length > 1) {
      listHtml = '<div class="quick" style="margin-top:0">' + hits.map(function (h) {
        return '<button type="button" data-no="' + h.no + '" ' + (h.id === p.id ? 'style="border-color:var(--pg-green);color:var(--pg-green-2)"' : '') + '>' + h.no + ' ' + esc(h.name) + '</button>';
      }).join('') + '</div>';
    }

    var idcard = '<div class="idcard">' +
      '<div class="idcard__top"><span class="idcard__no">BIB ' + p.no + '</span>' +
        '<span class="st-chip ' + (inCut ? 'st-chip--pass' : 'st-chip--cut') + '">' + (inCut ? '결선 진출권' : '컷오프') + '</span></div>' +
      '<p class="idcard__name">' + esc(p.name) + '</p>' +
      '<p class="idcard__meta">' + p.group + '조 · ' + (p.gender === 'F' ? '여자부' : '남자부') + ' · ' + row.n + '/36홀 기록</p>' +
      '<div class="idcard__stats">' +
        '<div><p class="idstat__k">현재 순위</p><p class="idstat__v">' + row.pos + '<span style="font-size:13px;opacity:.7"> / ' + rows.length + '</span></p></div>' +
        '<div><p class="idstat__k">총타수</p><p class="idstat__v">' + (row.n ? row.total : '–') + '</p></div>' +
        '<div><p class="idstat__k">파대비</p><p class="idstat__v">' + (row.n ? fmtDelta(d) : '–') + '</p></div>' +
      '</div></div>';

    var sc = '<div class="card scorecard">';
    COURSES.forEach(function (c) {
      var ct = row.byCourse[c];
      sc += '<div class="sc-course"><div class="sc-head">' +
        '<p class="sc-head__title">' + c + ' 코스</p>' +
        '<span class="sc-head__sum">' + (ct.n ? '소계 ' + ct.sum : '미기록') + ' <span class="tiny">/ 파 ' + coursePar(state, c) + '</span></span></div>' +
        '<div class="sc-grid">';
      HOLES.forEach(function (h) {
        var v = scoreOf(state, p, c, h);
        var par = parOf(state, c, h);
        var cls = 'sc-cell';
        if (v === null) cls += ' is-empty';
        else if (v < par) cls += ' is-birdie';
        else if (v > par) cls += ' is-over';
        sc += '<div class="' + cls + '"><span class="sc-cell__par">' + par + '</span><span class="sc-cell__val">' + (v === null ? '–' : v) + '</span></div>';
      });
      sc += '</div></div>';
    });
    sc += '</div>';

    el.lookupResult.innerHTML = listHtml + idcard + sc;
  }

  /* ------------------------------------------------------------ 초기화면 */
  function bootstrap() {
    if (W.state && W.state.players) {
      state = migrate(W.state);
    } else {
      state = sampleState();
      state.metrics = metricsOf(state);
      try { var pr = W.save(state); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {}
    }
    el.autoNext.checked = autoNext;
    render();
  }

  /* -------------------------------------------------------------- 이벤트 */
  el.tabs.addEventListener('click', function (e) {
    var b = e.target.closest('.tab');
    if (b) setView(b.dataset.view);
  });

  el.courseChips.addEventListener('click', function (e) {
    var b = e.target.closest('[data-course]');
    if (!b) return;
    var next = clone(state);
    next.ui.course = b.dataset.course;
    commit(next);
  });

  el.holeChips.addEventListener('click', function (e) {
    var b = e.target.closest('[data-hole]');
    if (!b) return;
    var next = clone(state);
    next.ui.hole = Number(b.dataset.hole);
    commit(next);
  });

  el.groupChips.addEventListener('click', function (e) {
    var b = e.target.closest('[data-group]');
    if (!b) return;
    var next = clone(state);
    next.ui.group = Number(b.dataset.group);
    commit(next);
  });

  el.playerList.addEventListener('click', function (e) {
    var addBtn = e.target.closest('[data-act="addgroup"]');
    if (addBtn) { openSheet(); el.newGroup.value = String(state.ui.group); return; }
    var card = e.target.closest('[data-pid]');
    if (!card) return;
    var pid = card.dataset.pid;
    var b = e.target.closest('[data-act]');
    if (!b) return;
    var act = b.dataset.act;
    if (act === 'minus') stepPlayer(pid, -1);
    else if (act === 'plus') stepPlayer(pid, 1);
    else if (act === 'set') setPlayerScore(pid, Number(b.dataset.v));
    else if (act === 'val') {
      keypadFor = keypadFor === pid ? null : pid;
      renderRecorder();
    }
    refreshSubmitState();
  });

  el.btnParFill.addEventListener('click', function () {
    var par = parOf(state, state.ui.course, state.ui.hole);
    playersInGroup(state, state.ui.group).forEach(function (p) { draft[p.id] = par; dirty[p.id] = true; });
    renderRecorder();
    toast('전원 파 ' + par + '타로 맞췄습니다');
  });

  el.btnSubmit.addEventListener('click', submitHole);

  el.autoNext.addEventListener('change', function () { autoNext = el.autoNext.checked; });

  el.matrix.addEventListener('click', function (e) {
    var b = e.target.closest('[data-c]');
    if (!b) return;
    var next = clone(state);
    next.ui.course = b.dataset.c;
    next.ui.hole = Number(b.dataset.h);
    next.ui.view = 'recorder';
    commit(next);
  });

  el.lbFilters.addEventListener('click', function (e) {
    var b = e.target.closest('[data-filter]');
    if (!b) return;
    var next = clone(state);
    next.ui.filter = b.dataset.filter;
    commit(next);
  });

  el.lbBody.addEventListener('click', function (e) {
    var tr = e.target.closest('[data-pid]');
    if (!tr) return;
    var p = state.players.filter(function (x) { return x.id === tr.dataset.pid; })[0];
    if (!p) return;
    var next = clone(state);
    next.ui.view = 'lookup';
    next.ui.query = String(p.no);
    commit(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  el.btnCut.addEventListener('click', function () {
    var cut = cutRank(state);
    var rows = ranked(state);
    var pass = rows.filter(function (r) { return r.pos <= cut && r.n > 0; }).length;
    var next = clone(state);
    next.ui.filter = 'cut';
    commit(next);
    toast('결선 진출 ' + pass + '명 선발 · 상위 ' + cut + '위까지');
    signal('본부에서 결선 진출자 ' + pass + '명을 선발했습니다.');
  });

  el.btnAward.addEventListener('click', function () {
    var rows = ranked(state);
    var n = Math.min(200, rows.length);
    var next = clone(state);
    next.ui.filter = 'award';
    commit(next);
    toast('시상 대상 상위 ' + n + '명 표시');
    signal('본부에서 시상 대상 상위 ' + n + '명을 확인했습니다.');
  });

  el.searchForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var q = el.searchInput.value.trim();
    var next = clone(state);
    next.ui.query = q;
    commit(next);
  });

  el.quickChips.addEventListener('click', function (e) {
    var b = e.target.closest('[data-no]');
    if (!b) return;
    var next = clone(state);
    next.ui.query = b.dataset.no;
    commit(next);
  });

  el.lookupResult.addEventListener('click', function (e) {
    var b = e.target.closest('[data-no]');
    if (!b) return;
    var next = clone(state);
    next.ui.query = b.dataset.no;
    commit(next);
  });

  /* ------------------------------------------------------------- 데이터 시트 */
  function openSheet() {
    el.dataSheet.hidden = false;
    el.fieldEvent.value = state.event;
    var opts = '';
    for (var g = 1; g <= GROUP_COUNT; g++) opts += '<option value="' + g + '">' + g + '조</option>';
    el.newGroup.innerHTML = opts;
    el.newGroup.value = String(state.ui.group);
    var nextNo = 101;
    state.players.forEach(function (p) { if (p.no >= nextNo) nextNo = p.no + 1; });
    el.newNo.value = String(nextNo);
    el.newName.value = '';
    renderRoster();
  }

  function closeSheet() { el.dataSheet.hidden = true; }

  function renderRoster() {
    el.rosterCount.textContent = '(' + state.players.length + '명)';
    el.roster.innerHTML = state.players
      .slice()
      .sort(function (a, b) { return a.no - b.no; })
      .map(function (p) {
        return '<div class="rrow"><span class="rrow__no">' + p.no + '</span>' +
          '<span class="rrow__name">' + esc(p.name) + '</span>' +
          '<span class="rrow__meta">' + p.group + '조 · ' + (p.gender === 'F' ? '여' : '남') + '</span>' +
          '<button type="button" data-del="' + p.id + '">삭제</button></div>';
      }).join('');
  }

  el.btnData.addEventListener('click', openSheet);
  el.btnCloseSheet.addEventListener('click', closeSheet);
  el.dataSheet.addEventListener('click', function (e) {
    if (e.target.dataset && e.target.dataset.close) closeSheet();
  });

  el.fieldEvent.addEventListener('change', function () {
    var next = clone(state);
    next.event = el.fieldEvent.value.trim() || state.event;
    commit(next);
    el.fieldEvent.value = next.event;
  });

  el.btnAddPlayer.addEventListener('click', function () {
    var no = parseInt(el.newNo.value, 10);
    var name = el.newName.value.trim();
    var group = parseInt(el.newGroup.value, 10) || 1;
    var gender = el.newGender.value;
    if (!no || no < 1 || no > 9999) { toast('배번을 1~9999 사이 숫자로 입력해 주세요', true); return; }
    if (!name) { toast('선수 이름을 입력해 주세요', true); return; }
    if (state.players.some(function (p) { return p.no === no; })) { toast('이미 등록된 배번입니다: ' + no, true); return; }
    var next = clone(state);
    var id = 'p' + (next.nextId++);
    next.players.push({ id: id, no: no, name: name, group: group, gender: gender });
    next.scores[id] = {};
    next.ui.group = group;
    commit(next);
    renderRoster();
    el.newNo.value = String(no + 1);
    el.newName.value = '';
    toast(name + ' 선수를 ' + group + '조에 등록했습니다');
    signal(name + ' 선수가 ' + group + '조 ' + no + '번으로 등록됐습니다.');
  });

  el.roster.addEventListener('click', function (e) {
    var b = e.target.closest('[data-del]');
    if (!b) return;
    var id = b.dataset.del;
    var p = state.players.filter(function (x) { return x.id === id; })[0];
    if (!p) return;
    var next = clone(state);
    next.players = next.players.filter(function (x) { return x.id !== id; });
    delete next.scores[id];
    commit(next);
    renderRoster();
    toast(p.name + ' 선수를 명단에서 삭제했습니다');
  });

  function armConfirm(btn, label, fn) {
    if (btn.dataset.armed === '1') {
      btn.dataset.armed = '';
      btn.textContent = label;
      fn();
      return;
    }
    btn.dataset.armed = '1';
    var original = btn.textContent;
    btn.textContent = '다시 누르면 실행됩니다';
    setTimeout(function () {
      btn.dataset.armed = '';
      btn.textContent = original;
    }, 4000);
  }

  el.btnReset.addEventListener('click', function () {
    armConfirm(el.btnReset, '스코어 전체 리셋', function () {
      var next = clone(state);
      Object.keys(next.scores).forEach(function (id) { next.scores[id] = {}; });
      commit(next);
      renderRoster();
      toast('입력된 스코어를 모두 지웠습니다');
      signal('본부에서 전체 스코어를 초기화했습니다.');
    });
  });

  el.btnSample.addEventListener('click', function () {
    armConfirm(el.btnSample, '샘플 데이터 복원', function () {
      var fresh = sampleState();
      fresh.ui = { view: state.ui.view, course: state.ui.course, hole: state.ui.hole, group: state.ui.group, filter: state.ui.filter, query: state.ui.query };
      commit(fresh);
      renderRoster();
      toast('샘플 대회 데이터를 복원했습니다');
      signal('샘플 대회 데이터를 다시 불러왔습니다.');
    });
  });

  /* ------------------------------------------------------------ 캐릭터 명령 */
  W.oncommand = function (line) {
    var parts = String(line || '').trim().split(/\s+/);
    var word = parts[0];
    var args = parts.slice(1);

    if (word === 'view') {
      var v = (args[0] || '').toLowerCase();
      var map = { recorder: 'recorder', hq: 'hq', lookup: 'lookup', 기록: 'recorder', 본부: 'hq', 조회: 'lookup' };
      if (!map[v]) throw new Error('화면은 recorder, hq, lookup 중 하나입니다.');
      var n1 = clone(state); n1.ui.view = map[v]; commit(n1); return;
    }

    if (word === 'hole') {
      var m = /^([ABCD])-?([1-9])$/i.exec(args[0] || '');
      if (!m) throw new Error('홀은 A-1 처럼 코스와 홀 번호로 지정합니다.');
      var n2 = clone(state);
      n2.ui.course = m[1].toUpperCase();
      n2.ui.hole = Number(m[2]);
      n2.ui.view = 'recorder';
      commit(n2); return;
    }

    if (word === 'group') {
      var g = parseInt(args[0], 10);
      if (!g || g < 1 || g > GROUP_COUNT) throw new Error('조는 1~12 사이 숫자입니다.');
      var n3 = clone(state); n3.ui.group = g; n3.ui.view = 'recorder'; commit(n3); return;
    }

    if (word === 'score') {
      var no = parseInt(args[0], 10);
      var hm = /^([ABCD])-?([1-9])$/i.exec(args[1] || '');
      var strokes = parseInt(args[2], 10);
      if (!no) throw new Error('첫 번째 인자는 선수 배번입니다.');
      if (!hm) throw new Error('두 번째 인자는 A-1 같은 홀입니다.');
      if (!strokes || strokes < MIN_STROKE || strokes > MAX_STROKE) throw new Error('타수는 ' + MIN_STROKE + '~' + MAX_STROKE + ' 사이입니다.');
      var p = state.players.filter(function (x) { return x.no === no; })[0];
      if (!p) throw new Error(no + '번 선수를 찾을 수 없습니다.');
      var n4 = clone(state);
      var key = K(hm[1].toUpperCase(), Number(hm[2]));
      if (!n4.scores[p.id]) n4.scores[p.id] = {};
      n4.scores[p.id][key] = strokes;
      commit(n4);
      toast(p.name + ' ' + key + ' ' + strokes + '타 기록');
      return;
    }

    if (word === 'find') {
      var q = args.join(' ').trim();
      if (!q) throw new Error('배번이나 이름이 필요합니다.');
      if (!findPlayers(q).length) throw new Error(q + ' 에 해당하는 선수가 없습니다.');
      var n5 = clone(state);
      n5.ui.view = 'lookup';
      n5.ui.query = q;
      commit(n5); return;
    }

    if (word === 'reset') {
      var n6 = clone(state);
      Object.keys(n6.scores).forEach(function (id) { n6.scores[id] = {}; });
      commit(n6);
      toast('스코어를 초기화했습니다');
      return;
    }

    throw new Error('알 수 없는 명령입니다: ' + word);
  };

  W.onstate = function (data) {
    if (!data) return;
    state = migrate(data);
    var anyDirty = Object.keys(dirty).length > 0;
    ensureDraft(!anyDirty);
    render();
    if (!el.dataSheet.hidden) renderRoster();
  };

  /* -------------------------------------------------------------- 시계 */
  function tickClock() {
    var d = new Date();
    el.clock.textContent = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }
  tickClock();
  setInterval(tickClock, 20000);

  bootstrap();
})();
