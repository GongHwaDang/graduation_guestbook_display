/* 졸업 방명록 공용 저장소 연결 (Firebase 또는 체험 모드)
   - 컬렉션: graduation_messages (글), graduation_settings/roster (졸업생 명단)
   - 세 화면(쓰기, 전시, 관리)이 같이 써요. */
(function () {
  'use strict';
  var C = window.GB_CONFIG || {};
  var SDK = 'https://www.gstatic.com/firebasejs/10.14.1/';
  var MSG = 'graduation_messages', SET = 'graduation_settings';

  /* ---------- Firebase ---------- */
  async function firebaseBackend(cfg) {
    var mods = await Promise.all([
      import(SDK + 'firebase-app.js'),
      import(SDK + 'firebase-firestore.js'),
      import(SDK + 'firebase-auth.js')
    ]);
    var A = mods[0], F = mods[1], AU = mods[2];
    var app = A.initializeApp(cfg, 'graduation');
    var db = F.getFirestore(app), auth = AU.getAuth(app);
    var col = F.collection(db, MSG), rosterRef = F.doc(db, SET, 'roster');
    var names = function (s) { return s.exists() ? (s.data().names || []) : []; };
    var conv = function (d) {
      var x = d.data({ serverTimestamps: 'estimate' });
      x.id = d.id;
      x.createdAt = x.createdAt && x.createdAt.toMillis ? x.createdAt.toMillis() : Date.now();
      return x;
    };
    return {
      mode: 'firebase',
      getRoster: async function () { return names(await F.getDoc(rosterRef)); },
      subscribeRoster: function (cb) { return F.onSnapshot(rosterRef, function (s) { cb(names(s)); }, function (e) { console.error(e); }); },
      saveRoster: function (list) { return F.setDoc(rosterRef, { names: list }); },
      addMessage: function (data) {
        return F.addDoc(col, Object.assign({}, data, { hidden: false, createdAt: F.serverTimestamp() }));
      },
      subscribeMessages: function (cb, status) {
        return F.onSnapshot(F.query(col, F.orderBy('createdAt')), function (snap) {
          cb(snap.docs.map(conv)); status('ok');
        }, function (e) { console.error(e); status('error'); });
      },
      setHidden: function (id, h) { return F.updateDoc(F.doc(db, MSG, id), { hidden: h }); },
      removeMessage: function (id) { return F.deleteDoc(F.doc(db, MSG, id)); },
      login: function (e, p) { return AU.signInWithEmailAndPassword(auth, e, p); },
      logout: function () { return AU.signOut(auth); },
      onAuth: function (cb) { AU.onAuthStateChanged(auth, function (u) { cb(!!u); }); }
    };
  }

  /* ---------- 체험 모드 (이 기기 브라우저에만 저장) ---------- */
  function demoBackend(note) {
    var K = { m: 'gb-demo-msgs', r: 'gb-demo-roster', a: 'gb-demo-auth' };
    var subsM = [], subsR = [], authCbs = [];
    function get(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
    function seed() {
      if (localStorage.getItem(K.m) !== null) return;
      var R = ['김하늘','이서연','박민준','최지우','정도윤','강서준','조하은','윤예준','장지아','임시우','한유나','오주원','서수아','신이안','권채원','황지호','안다은','송건우','류소율','홍현우'];
      var SUR = ['김','이','박','최','정','강','조','윤','장','임'], GIV = ['하늘','서연','민준','지우','도윤','서준','하은','예준','지아','시우'];
      var P = ['선배님 덕분에 학교가 즐거웠어요. 졸업 축하해요!','운동장에서 같이 놀아 줘서 고마웠어요.','모르는 걸 물어보면 친절하게 알려 주셔서 고마웠어요.','중학교에서도 꼭 행복하세요!','복도에서 인사해 주셔서 기분이 좋았어요.','동생들을 챙겨 줘서 든든했어요. 감사합니다.'];
      var TP = ['여러분과 함께한 시간이 선생님에게도 큰 선물이었어요. 졸업을 축하해요.','교실 문을 열면 늘 웃고 있던 얼굴들, 오래 기억할게요.'];
      var s = 7; function rnd() { s = (s * 16807) % 2147483647; return s / 2147483647; }
      function pick(a) { return a[Math.floor(rnd() * a.length)]; }
      var list = [];
      for (var i = 0; i < 40; i++) {
        var t = rnd() < .12, one = rnd() > .55;
        list.push({ id: 'd' + i, grade: t ? 6 : 1 + Math.floor(rnd() * 5), name: t ? pick(['박지수','이현정','김도현']) : pick(SUR) + pick(GIV),
          to: one ? 'one' : 'all', toName: one ? pick(R.slice(0, 17)) : '', type: 'text', text: t ? pick(TP) : pick(P), hidden: false, createdAt: Date.now() - (40 - i) * 60000 });
      }
      localStorage.setItem(K.m, JSON.stringify(list));
      localStorage.setItem(K.r, JSON.stringify(R));
    }
    seed();
    function emitM() { var l = get(K.m, []); subsM.forEach(function (cb) { cb(l); }); }
    function emitR() { var l = get(K.r, []); subsR.forEach(function (cb) { cb(l); }); }
    addEventListener('storage', function (e) { if (e.key === K.m) emitM(); if (e.key === K.r) emitR(); });
    function setM(l) { localStorage.setItem(K.m, JSON.stringify(l)); emitM(); }
    var authed = function () { return sessionStorage.getItem(K.a) === '1'; };
    return {
      mode: 'demo', note: note || '체험 모드예요. 글이 이 기기 브라우저에만 저장돼요.',
      getRoster: async function () { return get(K.r, []); },
      subscribeRoster: function (cb) { subsR.push(cb); cb(get(K.r, [])); },
      saveRoster: async function (list) { localStorage.setItem(K.r, JSON.stringify(list)); emitR(); },
      addMessage: async function (data) {
        var l = get(K.m, []); l.push(Object.assign({}, data, { id: 'd' + Date.now() + Math.random().toString(36).slice(2, 6), hidden: false, createdAt: Date.now() })); setM(l);
      },
      subscribeMessages: function (cb, status) { subsM.push(cb); cb(get(K.m, [])); status('demo'); },
      setHidden: async function (id, h) { setM(get(K.m, []).map(function (m) { if (m.id === id) m.hidden = h; return m; })); },
      removeMessage: async function (id) { setM(get(K.m, []).filter(function (m) { return m.id !== id; })); },
      login: async function (e, p) {
        if (p !== C.DEMO_PIN) throw new Error('bad');
        sessionStorage.setItem(K.a, '1'); authCbs.forEach(function (cb) { cb(true); });
      },
      logout: async function () { sessionStorage.removeItem(K.a); authCbs.forEach(function (cb) { cb(false); }); },
      onAuth: function (cb) { authCbs.push(cb); cb(authed()); }
    };
  }

  /* ---------- 시작 ---------- */
  async function init() {
    var c = C.firebase || {};
    if (c.apiKey && c.projectId) {
      try { return await firebaseBackend(c); }
      catch (e) { console.error(e); return demoBackend('Firebase에 연결하지 못해 체험 모드로 열렸어요. 글이 이 기기 브라우저에만 저장돼요.'); }
    }
    return demoBackend();
  }

  /* ---------- 선생님 로그인 창 (전시와 관리 화면에서 써요) ---------- */
  function gate(be, title) {
    return new Promise(function (resolve) {
      var st = document.createElement('style');
      st.textContent = '.gbg{position:fixed;inset:0;z-index:99;display:grid;place-items:center;background:linear-gradient(180deg,#E4EFFA,#FCEEF2);font-family:"Gowun Dodum","Malgun Gothic",sans-serif;color:#2C3B57}.gbg[hidden]{display:none}.gbg form{background:#fff;border-radius:24px;padding:28px;width:min(92vw,380px);box-shadow:0 16px 44px rgba(100,140,190,.2)}.gbg h2{margin:0 0 4px;font:700 24px "Gowun Batang",serif}.gbg p{margin:0 0 16px;color:#5F6E88;font-size:15px}.gbg input{width:100%;min-height:50px;border:2px solid #D8E3EF;border-radius:14px;padding:0 14px;font:inherit;font-size:17px;margin-bottom:10px}.gbg button{width:100%;min-height:52px;border:0;border-radius:999px;background:#2C3B57;color:#fff;font:inherit;font-size:18px}.gbg .e{color:#B3304F;min-height:1.4em;font-size:15px;margin:0 0 8px}';
      document.head.appendChild(st);
      var ov = document.createElement('div');
      ov.className = 'gbg'; ov.hidden = true;
      var demo = be.mode === 'demo';
      ov.innerHTML = '<form><h2>' + title + '</h2><p>' + (demo ? (be.note + ' 비밀번호를 입력해 주세요.') : '선생님 계정으로 로그인해 주세요.') + '</p>' +
        (demo ? '' : '<input type="email" id="gbE" placeholder="이메일" autocomplete="username" aria-label="이메일">') +
        '<input type="password" id="gbP" placeholder="비밀번호" autocomplete="current-password" aria-label="비밀번호"><div class="e" id="gbX" role="alert"></div><button type="submit">로그인</button></form>';
      document.body.appendChild(ov);
      var done = false;
      be.onAuth(function (ok) {
        ov.hidden = ok;
        if (ok && !done) { done = true; resolve(); }
      });
      ov.querySelector('form').addEventListener('submit', function (e) {
        e.preventDefault();
        var em = ov.querySelector('#gbE'), pw = ov.querySelector('#gbP');
        ov.querySelector('#gbX').textContent = '';
        be.login(em ? em.value.trim() : '', pw.value).catch(function () {
          ov.querySelector('#gbX').textContent = demo ? '비밀번호가 맞지 않아요.' : '로그인하지 못했어요. 이메일과 비밀번호를 확인해 주세요.';
        });
      });
    });
  }
  function logout(be) { return be.logout().then(function () { location.reload(); }); }

  window.GB = { init: init, gate: gate, logout: logout };
})();
