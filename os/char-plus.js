/* 角色加強（WARMTH OS · 聊天）
   - 資料卡（點聊天室上面的頭像）的「TA 的世界」按鈕：角色的功能分類收在 os/ta-world.js 那張面板裡，動作和副標由這裡的 v.grow 給
   - 「養成模式」開關：關掉＝通話、視訊、紅包、看手機都不用等親密度解鎖（TA 把手機設成要先問過的話，還是要先問）
   - 「新角色」按鈕打開角色創建（Create.html）
   - 角色創建完成後：自動打開跟 TA 的聊天室（共用 WOS.conversationIntent）
   需要 adapters.js 的真資料（inst.__live）。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || window.__charPlus) return;
  window.__charPlus = true;
  // 雙向查手機（資料卡的「看 TA 的手機」「把手機給 TA 看」「允許 TA 主動要求查崗」）：os/snoop-chat.js
  if (W.loadScript) W.loadScript('snoop-chat.js');
  // 角色代購（資料卡的「讓 TA 幫我代購」「TA 的驚喜代購」開關）：os/shop-chat.js
  if (W.loadScript) W.loadScript('shop-chat.js');
  // 萬物互聯（資料卡的「讓 TA 用萬物互聯的工具」開關、「TA 能用的工具」→ Connect.html#roles/角色）：os/mcp-chat.js
  if (W.loadScript) W.loadScript('mcp-chat.js');

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__charp) return;
    inst.__charp = true;
    function live() { return inst.__live || null; }
    function charOf(who) { var L = live(); return L && L.charOf ? L.charOf[who] || null : null; }
    function refresh() { try { inst.setState({}); } catch (e) { /* 略過 */ } }
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else W.toast(t); }
    function growOn(ch) { return !(ch && ch.data && ch.data.growth && ch.data.growth.enabled === false); }
    function altSub(ch) {
      var A = null; try { A = window.top.YWCharAlts || null; } catch (e) { A = null; }
      var l = ch && A ? A.of(ch.id).filter(A.known) : [];
      return l.length ? l.map(function (a) { return '「' + a.nick + '」'; }).join('、') + (l.some(function (a) { return a.caught; }) ? '（有被你認出來的）' : '') : '分身帳號：在朋友圈、論壇用另一個名字說話';
    }

    // 進入夢境的副標：TA 有幾條世界線、上次在哪一條（外殼的 YWDream.lines，只讀；資料卡開著時才讀，3 秒內同一位不重讀）
    var dreamMemo = { k: '', t: 0, v: '' };
    function dreamSub(ch) {
      var def = '和 TA 進入平行世界，一句一句演一場夢';
      if (!ch || !inst.state.prof) return def;
      if (dreamMemo.k === ch.id && Date.now() - dreamMemo.t < 3000) return dreamMemo.v;
      var v = def;
      try { var Y = window.top.YWDream, L = Y && typeof Y.lines === 'function' ? Y.lines(ch.id) : null; if (L && L.count) v = L.count + ' 條世界線' + (L.cur ? '・上次在「' + L.cur.name + '」' : '') + '・點一下換線或開新的'; } catch (e) { v = def; }
      dreamMemo = { k: ch.id, t: Date.now(), v: v };
      return v;
    }

    // ---------- TA 的一天（資料卡最上面） ----------
    // 開資料卡時讀 GET /api/characters/:id/schedule?peek=1：只看已經排好的，不替 TA 排、不呼叫 AI。
    // 今天還沒排：給一顆「看 TA 今天做什麼」，按了才讀不帶 peek 的那一條（跟打開整頁一樣，會排好今天）。
    var DAY = {}, DAY_OPEN = '';
    var DAY_ON = 'linear-gradient(135deg, rgba(111,180,255,.34), rgba(157,140,255,.26))', DAY_OFF = 'var(--c-fill, rgba(255,255,255,.05))';
    function dayMin(t) { var m = /^(\d{1,2}):(\d{2})/.exec(String(t || '')); return m ? +m[1] * 60 + +m[2] : -1; }
    function dayLoad(ch, plan) {
      var c = DAY[ch.id] || (DAY[ch.id] = { st: 'wait' });
      if (c.busy) return;
      c.busy = true; c.at = Date.now(); c.plan = !!plan;
      W.api('/api/characters/' + encodeURIComponent(ch.id) + '/schedule' + (plan ? '' : '?peek=1')).then(function (d) {
        if (!d || d.error) throw new Error('bad');
        c.d = d; c.st = d.locked ? 'lock' : (d.today || []).length ? 'ok' : 'none';
      }, function () { if (!c.d) c.st = 'bad'; }).catch(function () { if (!c.d) c.st = 'bad'; }).then(function () { c.busy = c.plan = false; refresh(); dayScroll(); });
    }
    function dayScroll() {
      requestAnimationFrame(function () {
        var root = W.root(), box = root && root.querySelector('[data-day-strip]'), on = box && box.querySelector('[data-on="true"]');
        if (on) box.scrollLeft = Math.max(0, on.offsetLeft - box.offsetLeft - 12);
      });
    }
    function dayView(ch, open, go) {
      var v = { has: !!ch, ok: false, tell: '', act: '', go: go, rows: [], big: '', sub: '', when: '' };
      if (!ch) return v;
      var c = DAY[ch.id];
      if (!open) DAY_OPEN = '';
      else if (DAY_OPEN !== ch.id) {
        DAY_OPEN = ch.id;
        if (!c || Date.now() - c.at > 60000) setTimeout(function () { dayLoad(ch); }, 0); else dayScroll();
      }
      if (!c || (c.busy && !c.d)) { v.tell = c && c.plan ? 'TA 正在想今天要做什麼…' : '正在看 TA 在做什麼…'; return v; }
      if (c.plan) { v.tell = 'TA 正在想今天要做什麼…'; return v; }
      if (c.st === 'lock') { v.tell = String(c.d.locked); return v; }
      if (c.st === 'bad') { v.tell = '讀不到 TA 今天的行程'; v.act = '再試一次'; v.run = function () { dayLoad(ch); refresh(); }; return v; }
      if (c.st === 'none') { v.tell = 'TA 今天還沒決定要做什麼'; v.act = '看 TA 今天做什麼'; v.run = function () { dayLoad(ch, true); refresh(); }; return v; }
      var d = c.d, clock = dayMin(d.clock) + Math.floor((Date.now() - c.at) / 60000), i = -1;
      d.today.forEach(function (x, k) { if (d.now ? x.time === d.now : dayMin(x.time) <= clock) i = k; });   // 後端說現在是哪一段就是哪一段（剛過午夜時，昨晚最後一段還沒結束）
      var it = d.today[i < 0 ? 0 : i];
      v.ok = true;
      v.when = i < 0 ? '等等 ' + it.time : '現在 ' + ('0' + Math.floor(clock / 60) % 24).slice(-2) + ':' + ('0' + clock % 60).slice(-2);
      v.big = it.activity;
      v.sub = [it.place, i < 0 ? '' : d.resting ? '休息中' : it.busy ? '在忙' : '有空'].filter(Boolean).join('・');
      v.rows = d.today.map(function (x, k) { var on = k === i; return { t: x.time, a: x.activity, on: String(on), bg: on ? DAY_ON : DAY_OFF, op: !on && dayMin(x.time) < clock ? .5 : 1 }; });
      return v;
    }

    // 形象：這位角色現在用哪個（綁定在 localStorage「warmth.avatar.bind」，os/avatar-store.js 寫）
    function avatarSub(ch) {
      var b = null; try { b = ch ? (JSON.parse(localStorage.getItem('warmth.avatar.bind') || '{}') || {})[ch.id] : null; } catch (e) { b = null; }
      if (b) try { if (!window.top.YWRoleIdentity?.owns(ch.id,b)) b=null; } catch (_) { b=null; }
      return b && b.model ? '視訊通話用我導入的' + (b.kind === 'vrm' ? ' VRM' : ' Live2D') + '・可以換、調位置和背景' : '視訊通話時的樣子：內建，或自己導入 Live2D／VRM';
    }

    // ---------- 養成模式 ----------
    var busy = {};
    function setGrow(who) {
      var ch = charOf(who);
      if (!ch || busy[ch.id]) return;
      var was = growOn(ch), next = !was;
      var g = Object.assign({}, (ch.data && ch.data.growth) || {}, { enabled: next });
      busy[ch.id] = true;
      ch.data = Object.assign({}, ch.data || {}, { growth: g });   // 先換開關，存好再對一次
      refresh();
      W.api('/api/characters/' + encodeURIComponent(ch.id), { method: 'PUT', body: { data: { growth: g } } }).then(function (r) {
        if (r && r.data) ch.data = r.data;
        flash(next ? '養成模式開了：關係一階一階往前走，功能跟著解鎖' : '養成模式關了：通話、視訊、紅包都可以直接用');
      }, function (e) {
        ch.data = Object.assign({}, ch.data, { growth: Object.assign({}, g, { enabled: was }) });
        flash(e && e.message ? e.message : '沒有改成功');
      }).then(function () { delete busy[ch.id]; refresh(); });
    }

    // ---------- 新角色 ----------
    function openCreate() { W.go('Create.html'); }
    // ---------- 角色設定（Create.html 的 create-edit.js 讀 sessionStorage「warmth.charset.open」） ----------
    function openCharSet(id) {
      try { sessionStorage.setItem('warmth.charset.open', JSON.stringify({ id: id, t: Date.now() })); } catch (e) { /* 略過 */ }
      W.go('Create.html');
    }

    // ---------- TA 的世界 ----------
    function openWorld(what) {   // what＝'more' 開「更多管理」
      (W.taWorld ? Promise.resolve() : W.loadScript('ta-world.js')).then(function () {
        if (!W.taWorld) throw new Error('「TA 的世界」沒有載入成功，請再按一次');
        return what === 'more' ? W.taWorld.more(inst) : W.taWorld.open(inst);
      }).catch(function (e) { flash((e && e.message) || '打不開，請再按一次'); });
    }

    var orig = inst.renderVals;
    inst.renderVals = function () {
      var v = orig.apply(this, arguments);
      try {
        var who = inst.state.who, ch = charOf(who), on = growOn(ch);
        v.grow = {
          has: !!ch, on: String(on),
          sub: on ? '開著：關係慢慢累積，功能一階一階解鎖（打電話不受限制）' : '關了：視訊、紅包、看手機都不用等關係解鎖（手機設成要先問過的話，還是要先問 TA）',
          bg: on ? '#34C759' : 'var(--c-fill-2, rgba(255,255,255,.18))', kx: on ? 'translateX(20px)' : 'none',
          toggle: function () { setGrow(who); },
          chatSet: function () { if (inst.__chatSettings) inst.__chatSettings(who); },
          toGroup: function () { if (!ch) return; try { sessionStorage.setItem('warmth.group.new', ch.id); } catch (er) { /* 略過 */ } inst.setState({ prof: false }); W.go('Group.html'); },
          memory: function () { inst.setState({ prof: false }); if (inst.__openMemory) inst.__openMemory(who); else if (ch) { try { sessionStorage.setItem('warmth.memory.char', ch.id); } catch (er) { /* 略過 */ } W.go('Memory.html'); } },
          // 小劇場：帶這位角色過去寫一篇番外（os/theater.js 讀 sessionStorage「warmth.theater.char」）
          theater: function () { if (!ch) return; try { sessionStorage.setItem('warmth.theater.char', ch.id); } catch (er) { /* 略過 */ } inst.setState({ prof: false }); W.go('Theater.html'); },
          // TA 的小號：帶這位角色過去（os/alts.js 讀 sessionStorage「warmth.alts.char」；小號資料在 os/char-alts.js）
          alts: function () { if (!ch) return; try { sessionStorage.setItem('warmth.alts.char', ch.id); } catch (er) { /* 略過 */ } inst.setState({ prof: false }); W.go('Alts.html'); },
          altSub: altSub(ch),
          // 形象（os/Avatar.html）：視訊通話時用內建、我的 Live2D 或我的 VRM（os/avatar.js 讀 sessionStorage「warmth.avatar.char」）
          avatar: function () { if (!ch) return; try { sessionStorage.setItem('warmth.avatar.char', ch.id); } catch (er) { /* 略過 */ } inst.setState({ prof: false }); W.go('Avatar.html'); },
          avatarSub: avatarSub(ch),
          // 人格調配（os/Persona.html）：PERSONA STUDIO（os/persona.js 讀 sessionStorage「warmth.persona.char」；配方在 yw-persona.js）
          persona: function () { if (!ch) return; try { sessionStorage.setItem('warmth.persona.char', ch.id); } catch (er) { /* 略過 */ } inst.setState({ prof: false }); W.go('Persona.html'); },
          // 病嬌模式 V2（os/Shadow.html）：自己選擇進入的虛構心理驚悚劇情（os/shadow.js 讀 sessionStorage「warmth.shadow.char」；存檔在 yw-shadow.js）
          shadow: function () { if (!ch) return; try { sessionStorage.setItem('warmth.shadow.char', ch.id); } catch (er) { /* 略過 */ } inst.setState({ prof: false }); W.go('Shadow.html'); },
          shadowSub: (function () { try { var Y = (window.top && window.top.YWShadow) || window.YWShadow, sv = ch && Y && Y.store.get(ch.id); return sv && sv.started ? (sv.on ? '劇情進行中：' : '已退出：') + '第 ' + Y.stageOf(sv.prog).i + ' 階段「' + Y.stageOf(sv.prog).n + '」' : '虛構心理驚悚劇情：秘密日記、表裏人格、多結局'; } catch (er) { return '虛構心理驚悚劇情'; } })(),
          personaSub: (function () { try { var P = (window.top && window.top.YWPersona) || window.YWPersona, a = ch && P && P.store.active(ch.id); return a ? '使用中：「' + a.name + '」' : '混合傲嬌、腹黑、貓系…不用重新創角色'; } catch (er) { return '混合性格包，存好幾個人格版本'; } })(),
          // 進入夢境（os/Dream.html）：帶這位角色過去開一場 IF 線／AU（os/dream.js 讀 sessionStorage「warmth.dream.char」）
          dream: function () { if (!ch) return; try { sessionStorage.setItem('warmth.dream.char', ch.id); } catch (er) { /* 略過 */ } inst.setState({ prof: false }); W.go('Dream.html'); },
          dreamSub: dreamSub(ch),
          chatSub: '模型、記憶、主題',
          charSet: function () { if (!ch) return; inst.setState({ prof: false }); openCharSet(ch.id); },
          charSub: ch && (ch.kind === 'custom' || ch.kind === 'memorial') ? '形象、人設、音色' : '看設定、複製成自己的角色'
        };
        // TA 的一天：點聊天室上面的 TA，資料卡最上面直接看；整頁（安排、固定作息）在 os/Schedule.html
        v.day = dayView(ch, inst.state.prof, function () { if (!ch) return; try { sessionStorage.setItem('warmth.schedule.char', ch.id); } catch (er) { /* 略過 */ } inst.setState({ prof: false }); W.go('Schedule.html'); });
        // 生命檔案（os/LifeFile.html）：讀 GET /api/characters/:id/life（只讀，不會叫模型）；os/lifefile.js 讀 sessionStorage「warmth.life.char」
        v.grow.life = function () { if (!ch) return; try { sessionStorage.setItem('warmth.life.char', ch.id); } catch (er) { /* 略過 */ } inst.setState({ prof: false }); W.go('LifeFile.html'); };
        v.grow.lifeSub = 'TA 的人生故事、成長、經歷、興趣和夢';
        // TA 的世界（os/ta-world.js，按了才載）：上面這些入口和開關都收在那張分類面板裡，資料卡只留這一顆
        v.world = { has: !!ch, sub: '探索角色的生活與故事', go: function () { openWorld(); }, more: function () { openWorld('more'); } };
        v.newChar = openCreate;
      } catch (e) { /* 原型模式沒有真資料 */ }
      return v;
    };
    refresh();

    // ---------- 角色創建完成：打開跟 TA 的聊天室 ----------
    const OPEN_KEY=W.conversationIntent.key;
    let sequence=0;
    function pending() {
      const o=W.conversationIntent.take();
      if (!o) return;
      const owner=W.draftOwner(), current=++sequence;
      var L = live(), tries = 0;
      var go = function () {
        if (sequence!==current || W.draftOwner()!==owner) return;
        // 剛建立的角色：聊天列表可能還沒拿到這段對話（後端或網路慢）。重新讀幾次再打開，不要一次失敗就停住
        if (!inst.__openConv || !inst.__openConv(o.id)) {
          tries++;
          if (tries === 1) flash('聊天室還在準備，稍等一下');
          if (tries < 8) {
            setTimeout(function () {
              if (sequence!==current || W.draftOwner()!==owner) return;
              if (live()?.reload) live().reload().then(go,go); else go();
            }, 1200);
            return;
          }
          flash('聊天室打不開，請回到聊天列表點 TA 的名字');
          return;
        }
        // 從角色設定按「聊天設定」過來：聊天室開好就把聊天設定打開
        if (!o.set) return;
        let checks=0;
        const requested=live()?.keyOfConv?.[o.id];
        function openSettings() {
          if (sequence!==current || W.draftOwner()!==owner || live()?.convOf?.[requested]?.id!==o.id) return;
          if (inst.state.view==='chat' && inst.state.who!==requested) return;
          if (!inst.__chatSettings || inst.state.who!==requested || inst.state.view!=='chat') {
            if (++checks<20) setTimeout(openSettings,150);
            return;
          }
          inst.__chatSettings(requested);
        }
        setTimeout(openSettings,450);
      };
      if (L && L.reload) L.reload().then(go, go); else go();
    }
    window.addEventListener('storage', function (e) { if (e.key === OPEN_KEY && e.newValue) setTimeout(pending, 60); });
    document.addEventListener('wos:shown', function () { setTimeout(pending, 60); });
    window.addEventListener('focus', function () { setTimeout(pending, 60); });
    setTimeout(pending, 1200);

    // ---------- 角色設定存好了（或刪掉了）：名字、頭像、人設馬上換成新的 ----------
    var REV_KEY = 'warmth.char.rev', seenRev = 0;
    try { seenRev = (JSON.parse(localStorage.getItem(REV_KEY) || 'null') || {}).t || 0; } catch (e) { seenRev = 0; }
    function charRev() {
      var o = null;
      try { o = JSON.parse(localStorage.getItem(REV_KEY) || 'null'); } catch (e) { o = null; }
      if (!o || !o.t || o.t === seenRev) return;
      seenRev = o.t;
      var L = live(), who = inst.state.who, was = charOf(who);
      // 正在看的那位被刪掉了：先回到消息列表，不要停在一間已經不存在的聊天室
      if (o.del && was && was.id === o.id) {
        // 還開著的抽屜（例如 TA 的聊天設定）一起收掉
        try { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); } catch (e) { /* 略過 */ }
        if (inst.state.view === 'chat') { try { inst.setState({ view: 'inbox', prof: false, side: false }); } catch (e) { /* 略過 */ } }
      }
      // 被刪掉的那位：從聊天列表拿掉（重新讀資料只會補上還在的，不會自己把不在的移走）
      if (o.del && L && L.charOf) {
        Object.keys(L.charOf).forEach(function (k) {
          if (!L.charOf[k] || L.charOf[k].id !== o.id) return;
          var cv = L.convOf && L.convOf[k];
          if (cv && L.keyOfConv) delete L.keyOfConv[cv.id];
          if (L.convOf) delete L.convOf[k];
          delete L.charOf[k];
          if (Array.isArray(inst.ORDER)) inst.ORDER = inst.ORDER.filter(function (x) { return x !== k; });
        });
      }
      if (L && L.reload) L.reload().then(refresh, refresh);
    }
    window.addEventListener('storage', function (e) { if (e.key && e.key.indexOf(REV_KEY) >= 0) setTimeout(charRev, 60); });
    ['wos:shown', 'wos:uncovered'].forEach(function (ev) { document.addEventListener(ev, function () { setTimeout(charRev, 30); setTimeout(pending, 60); }); });
    window.addEventListener('focus', function () { setTimeout(charRev, 30); });
  });
})();
