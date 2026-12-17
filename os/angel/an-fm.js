/* ANGEL.NET 2 · 電台（an-fm.js，F1）：「直播」分頁的「電台」子頁、電台頁（播放器、節目單、歌單、最近刪除）。
 * - 電台＝R0 房間引擎裡 kind 'radio' 的房間（/api/an/rooms…），主持人一定是你的角色；一集節目走 F1 的 /api/an/rooms/:id/fm
 *   （yw-angel-room.js 的 fmAir：主持人自己的模型、計費 YWAngel.BILL_K、每天上限；只在你按「播一集」時寫，後端不會自己開播）。
 * - 每一段主持稿都標「AI 生成」，可以展開看根據；放的歌是網易雲上真的歌（os/ncm-client.js 的 YWNcmClient 找歌、拿播放地址）。
 *   找不到、放不了、連不上都照實說（只給歌名＋「在網易雲打開」），跳到下一段，不換別首、不放替代音檔。網易雲沒有電台（DJ）節目。
 * - 朗讀：「TA 的聲音」走 /api/tts（分段、帶 prev 讓語氣連貫；TA 沒有雲端聲音時照實說並改用系統朗讀）、「系統朗讀」免費、「只看文字」不出聲。
 * - 退出即停（AN.fm.stopAll）：停掉計時、取消進行中的請求（朗讀、網易雲、寫節目）、停掉電台裡的聲音和系統朗讀。關掉電台、換分頁
 *   （包住 an-room.js 的 AN.room.stopAll，an-main.js 換分頁時會叫）、pagehide 都算離開；疊上別的抽屜、外殼把畫面收起來（wos:hidden／
 *   wos:covered）、切到背景時先停，回到畫面時剛才在播的接著播。不輪詢、沒有範本稿、沒有假歌。
 * - 畫面對角色一律用「TA」；按鈕至少 44px。
 * - 深夜故事（F2，檔尾一段）：按「請 TA 寫一個故事」才寫（POST …/fm/story，一次模型呼叫，和電台共用每天上限），存成節目單的一集（kind 'story'，標「AI 生成」＋根據）。
 *   「TA 的聲音」念故事時先開費用抽屜（段數、字數、官方語音的虹幣與今天剩的字數），按了才念；走外殼的 YWVoiceOut.speakLong（每段最多 600 字、帶上一段 prev，
 *   外殼收起這一頁時它自己停）。睡眠定時（15／30／60／90 分）時間到：聲音、朗讀、請求、背景音全部停；背景音沿用時光研究所的音境（TLSound）。 */
(function () {
  'use strict';
  var AN = window.AN, W = AN.W, esc = AN.esc, svg = AN.svg, IC = AN.IC;
  var I = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z"/>',
    pause: '<path d="M8.5 5.5v13M15.5 5.5v13"/>',
    next: '<path d="M6 5.5v13l9-6.5zM18 5.5v13"/>',
    stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2.5"/>',
    music: '<path d="M9 17.5V6.5l10-2v11"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="15.5" r="2.5"/>',
    radio: '<rect x="3.5" y="8" width="17" height="11.5" rx="2.5"/><path d="M7 8l9.5-4"/><circle cx="15.5" cy="13.75" r="2.6"/><path d="M7 12h3M7 15.5h3"/>',
    undo: '<path d="M9 7.5 5 11.5l4 4"/><path d="M5.5 11.5H14a5 5 0 0 1 0 10h-2"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="M15.5 15.5 20 20"/>',
    moon: '<path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z"/>'
  };
  var LIM = { title: 40, topic: 60, ask: 60 };
  var T = { readMin: 3500, perChar: 230, speakGuard: 6000, skip: 3500, minute: 60000, fade: 6, bgVol: 22 };   // F2：睡眠定時一分鐘多久、背景音淡出幾秒、背景音音量（測試會調短）   // 只看文字時每段停多久、系統朗讀沒回報結束時的保險、放不了的歌停多久再跳過（測試會調短）
  var VKEY = 'warmth.an.fm.voice', VOICES = [['voice', 'TA 的聲音'], ['system', '系統朗讀'], ['text', '只看文字']];
  var ACT = {   // F1 的 notice 按鈕代號 → 這一頁的動作（都真的能用；要換頁的，沒有外殼可以換頁時不放）
    angel: ['settings', 'ANGEL.NET 設定'], fm: ['fm-cap', '調整每天上限'], pause: ['lv-pause', '到「誰可以主動找你」恢復', 1],
    ai: ['fix-ai', '去設定 AI', 1], retry: ['fm-retry', '再試一次'], quota: ['fix-quota', '查看額度', 1], ledger: ['fix-ledger', '核對明細', 1],
    topup: ['fix-topup', '去充值', 1], login: ['fix-login', '重新登入']
  };
  function nameOf(a) { return a && a.id === 'me' ? '你' : a ? a.name : ''; }
  function voicePref() { try { var v = localStorage.getItem(VKEY); return v === 'system' || v === 'text' ? v : 'voice'; } catch (e) { return 'voice'; } }
  function setVoicePref(v) { try { localStorage.setItem(VKEY, v); } catch (e) { /* 存不了就只用在這一次 */ } }
  function ncm() { return window.YWNcmClient || null; }
  function norm(s) { return String(s == null ? '' : s).toLowerCase().replace(/[\s·・\-—_.,，。、'"「」《》〈〉()（）]+/g, ''); }
  function clean(t) { try { var VO = window.top.YWVoiceOut; if (VO && typeof VO.clean === 'function') return VO.clean(t); } catch (e) { /* 略過 */ } return t; }

  // ======================================================================
  // 「電台」子頁：播出中、停播、開電台、每天上限
  // ======================================================================
  var listSeq = 0;
  function row(r) {
    var host = r.host || {};
    return '<button type="button" class="an-row an-lv-row" data-a="fm-open" data-id="' + esc(r.id) + '"><span class="an-fm-av">' + AN.av(host, 44) + '</span>' +
      '<span class="an-rm"><b><span class="an-lv-nm">' + esc(r.title) + '</span>' + (r.open ? '<span class="an-lv-pill fm">播出中</span>' : '<span class="an-tag">停播</span>') + '</b>' +
      '<small>' + esc(nameOf(host) + ' 主持 · ' + AN.when(r.at) + ' 開台') + '</small>' + (r.topic ? '<small class="an-lv-topic">主題 · ' + esc(r.topic) + '</small>' : '') + '</span>' + svg(IC.chev) + '</button>';
  }
  function renderList(el) {
    var my = ++listSeq;
    return Promise.all([
      AN.api('/api/an/rooms?kind=radio&state=open&limit=40'),
      AN.api('/api/an/rooms?kind=radio&state=closed&limit=40'),
      AN.api('/api/an/fm/cfg').catch(function () { return null; })
    ]).then(function (res) {
      if (my !== listSeq) return;
      var open = res[0].rooms || [], done = res[1].rooms || [], cfg = res[2];
      var head = '<div class="an-sec an-lv-head"><h2>電台</h2>' + (AN.LIVE ? '<button type="button" class="an-link an-lv-new" data-a="fm-new">' + svg(I.plus) + '開電台</button>' : '') + '</div>';
      var day = cfg ? (cfg.dayCap ? '今天電台用了 ' + cfg.used + '/' + cfg.dayCap + ' 次模型' : '電台每天能做的集數設成 0：不做新節目') : '';
      var intro = '<div class="an-card an-lv-intro"><p>電台由你的角色主持。每一集的主持稿都是 AI 依角色資料寫的，每一段標「AI 生成」；放的歌是網易雲上真的歌，找不到就照實說、不換別首。你在聽才會播，離開電台就停。</p>' +
        (cfg ? '<div class="an-lv-introbar"><span class="an-hint">' + esc(day) + '</span><button type="button" class="an-link" data-a="fm-cap">調整每天上限</button></div>' : '') + '</div>';
      if (!open.length && !done.length) {
        el.innerHTML = head + intro + AN.empty('還沒有電台', '請你的角色開一個電台：取個名字、選主題，加幾首網易雲的歌，再按「播一集」。',
          AN.LIVE ? '<button type="button" class="an-btn sm an-lv-b" data-a="fm-new">' + svg(I.plus) + '開電台</button>' : '');
        return;
      }
      el.innerHTML = head + intro +
        (open.length ? '<div class="an-sec"><h2>播出中</h2><small>' + open.length + ' 台</small></div><div class="an-rows">' + open.map(row).join('') + '</div>' : '') +
        (done.length ? '<div class="an-sec"><h2>停播</h2><small>以前的節目照樣可以聽</small></div><div class="an-rows">' + done.map(row).join('') + '</div>' : '');
    });
  }
  var SUB = { render: renderList };
  AN.addSub('live', 'fm', SUB);
  function refreshList() { if (AN.S.tab === 'live' && AN.reload) AN.reload(true); }
  AN.on('fm-open', function (el) { openStation(el.getAttribute('data-id')); });

  // ---------- 每天上限（GET／POST /api/an/fm/cfg） ----------
  var CAPS = [0, 3, 6, 10, 20];
  function openCap() {
    var box = AN.panel({ title: '電台每天的上限', key: 'fm-cap', body: AN.skel(1) });
    AN.api('/api/an/fm/cfg').then(function (c) {
      if (!box.isConnected) return;
      var paint = function () {
        box.innerHTML = '<p class="an-bio">電台每做一集節目就呼叫一次模型。這裡設一天最多幾次（所有電台合計），用完就停，明天歸零。</p>' +
          '<div class="an-lv-caps" role="radiogroup" aria-label="每天最多幾次">' + CAPS.concat(CAPS.indexOf(c.dayCap) < 0 ? [c.dayCap] : []).sort(function (a, b) { return a - b; }).map(function (n) {
            return '<button type="button" role="radio" aria-checked="' + (n === c.dayCap) + '" data-n="' + n + '"><b>' + (n ? n : '關') + '</b><small>' + (n ? '次／天' : '不做新節目') + '</small></button>';
          }).join('') + '</div>' +
          '<div class="an-card an-lv-capnote"><p>今天已經用了 <b>' + c.used + '</b> 次' + (c.dayCap ? '，上限 ' + c.dayCap + ' 次' : '') + '。兩集之間至少隔 ' + Math.round(c.gap / 1000) + ' 秒。</p>' +
          '<p class="an-hint">用餘溫官方服務時算「其他背景工作」，不吃你聊天的額度；用你自己的服務商時照那家的價格計費。朗讀另外算：「TA 的聲音」照語音計費，「系統朗讀」免費。設成「關」時以前的節目照樣可以聽。</p></div>';
      };
      paint();
      box.addEventListener('click', function (e) {
        var b = e.target.closest('[data-n]');
        if (!b || b.disabled) return;
        var n = Number(b.getAttribute('data-n'));
        if (n === c.dayCap) return;
        box.querySelectorAll('[data-n]').forEach(function (x) { x.disabled = true; });
        AN.api('/api/an/fm/cfg', { dayCap: n }).then(function (r) {
          c = r; if (box.isConnected) paint();
          AN.toast(n ? '電台每天最多 ' + n + ' 次' : '電台的生成關了：不做新節目');
          if (cur) { cur.note = null; loadStatus(cur).catch(function () { /* 略過 */ }); }   // 上一次「播一集」留下的說明（例如「生成關著」）換成最新的狀態
          refreshList();
        }).catch(function (er) { if (box.isConnected) paint(); AN.toast('沒有存成：' + AN.why(er)); });
      });
    }).catch(function (e) { if (box.isConnected) box.innerHTML = AN.fail(e); });
  }
  AN.on('fm-cap', openCap);

  // ---------- 開電台 ----------
  AN.on('fm-new', function () {
    var box = AN.panel({ title: '開電台', key: 'fm-new', body: AN.skel(2) });
    Promise.all([AN.api('/api/an/people'), AN.api('/api/an/fm/cfg').catch(function () { return null; })]).then(function (res) {
      if (!box.isConnected) return;
      var mine = (res[0].people || []).filter(function (a) { return a && a.mine && !a.sys && !a.gone && a.block !== 'block'; }), cfg = res[1];
      if (!mine.length) { box.innerHTML = AN.empty('還沒有可以主持的角色', '電台由你的角色主持、用 TA 的口吻寫節目。先在餘溫建立一位角色，ANGEL.NET 整理好帳號之後就能開。'); return; }
      var st = { who: mine[0].id, sending: false }, left = cfg ? Math.max(0, cfg.dayCap - cfg.used) : null;
      box.innerHTML =
        '<div class="an-field"><span id="an-fm-hl">請哪一位主持</span><div class="an-rows an-lv-pick" role="radiogroup" aria-labelledby="an-fm-hl" data-pick></div><p class="an-hint">只能請你自己的角色主持；TA 照作息在睡覺時不做新節目。</p></div>' +
        '<div class="an-field"><label for="an-fm-t">電台名稱</label><input id="an-fm-t" maxlength="' + LIM.title + '" autocomplete="off" placeholder="例如：深夜暗房電台"><span class="an-count" data-tc aria-live="polite"></span></div>' +
        '<div class="an-field"><label for="an-fm-p">主題（選填）</label><input id="an-fm-p" maxlength="' + LIM.topic + '" autocomplete="off" placeholder="這個電台聊什麼"><div class="an-chips an-lv-chips" data-chips></div></div>' +
        '<div class="an-card an-lv-capnote"><p>電台名稱和主題會交給模型，讓主持人照著寫節目（AI 生成）。</p><p class="an-hint">每一集用 1 次模型' +
        (left != null ? (cfg.dayCap ? '；今天還能做 ' + left + ' 集' : '；電台每天的上限現在是 0，做不了新節目') : '') + '。放的歌只從你加進歌單的網易雲歌曲、你和 TA 一起聽過的、TA 手機今天的歌單裡挑。</p></div>' +
        '<p class="an-sp-err" data-err role="alert" hidden></p>' +
        '<div class="an-btns"><button type="button" class="an-btn wide an-lv-b" data-go>開電台</button></div>';
      var t = box.querySelector('#an-fm-t'), p = box.querySelector('#an-fm-p'), errEl = box.querySelector('[data-err]');
      function paint() {
        box.querySelector('[data-pick]').innerHTML = mine.map(function (a) {
          return '<button type="button" role="radio" class="an-row an-vis-o" aria-checked="' + (a.id === st.who) + '" data-acc="' + esc(a.id) + '">' + AN.av(a, 36) +
            '<span class="an-rm"><b>' + esc(a.name) + AN.badge(a) + '</b><small>' + esc([a.tag, a.block === 'mute' ? '已靜音' : ''].filter(Boolean).join(' · ')) + '</small></span><span class="an-vis-dot" aria-hidden="true"></span></button>';
        }).join('');
        var a = mine.find(function (x) { return x.id === st.who; }), it = a && a.interests || [];
        box.querySelector('[data-chips]').innerHTML = it.slice(0, 6).map(function (x) { return '<button type="button" class="an-chip an-lv-chip" data-topic="' + esc(x) + '">' + esc(x) + '</button>'; }).join('');
      }
      function count() { box.querySelector('[data-tc]').textContent = Array.from(t.value).length + '/' + LIM.title; }
      paint(); count();
      t.addEventListener('input', count);
      box.addEventListener('click', function (e) {
        var acc = e.target.closest('[data-acc]'), tp = e.target.closest('[data-topic]');
        if (acc) { st.who = acc.getAttribute('data-acc'); paint(); }
        else if (tp) p.value = tp.getAttribute('data-topic');
      });
      box.querySelector('[data-go]').addEventListener('click', function () {
        if (st.sending) return;
        var title = t.value.trim();
        if (!title) { errEl.hidden = false; errEl.textContent = '幫電台取個名字'; t.focus(); return; }
        st.sending = true; errEl.hidden = true;
        var go = box.querySelector('[data-go]'); go.disabled = true; go.textContent = '正在開台…';
        AN.api('/api/an/rooms', { kind: 'radio', title: title, host: st.who, topic: p.value.trim() }).then(function (r) {
          AN.closeSheet(true);
          refreshList();
          openStation(r.id);
        }).catch(function (er) {
          st.sending = false; go.disabled = false; go.textContent = '開電台';
          errEl.hidden = false; errEl.textContent = AN.why(er);
        });
      });
    }).catch(function (e) { if (box.isConnected) box.innerHTML = AN.fail(e); });
  });

  // ======================================================================
  // 電台頁
  // ======================================================================
  // cur：現在打開的電台 { id, key, box, st（GET …/fm 的回應）, show（播放器裡的那一集）, i（第幾段）, phase（talk｜song｜wait｜end）,
  //        playing, wasPlaying, timer, ctl（朗讀、網易雲的請求）, airCtl（寫節目的請求）, tok（每次停都換一個，晚到的回呼丟掉）, song（這一首的狀態） }
  var cur = null, pageVis = true;
  function pageShown() { return pageVis && !document.hidden && !document.documentElement.matches('.wos-parked,.wos-covered'); }
  function shown() { return !!(cur && cur.box.isConnected && pageShown() && !(AN.sheetEl.contains(cur.box) && !AN.sheetEl.classList.contains('on'))); }
  if (W.onVisibility) try { W.onVisibility(function (v) { pageVis = !!v; check(); }); } catch (e) { pageVis = true; }

  function audios(c) { return c && c.box ? Array.prototype.slice.call(c.box.querySelectorAll('audio')) : []; }
  // 停下來（不離開）：換掉 tok、清計時、取消請求、停聲音；歌記下播到哪裡
  function halt(c) {
    c.tok = {};
    clearTimeout(c.timer); c.timer = 0;
    if (c.ctl) { try { c.ctl.abort(); } catch (e) { /* 略過 */ } c.ctl = null; }
    if (c.vo) { try { c.vo.stop(); } catch (e) { /* 略過 */ } c.vo = null; }   // F2：外殼 YWVoiceOut 念到一半的故事（請求一起取消）
    bgOff(c);
    audios(c).forEach(function (a) { try { if (a.getAttribute('data-k') === 's' && c.phase === 'song') c.songPos = a.currentTime || 0; if (!a.paused) a.pause(); } catch (e) { /* 略過 */ } });
    try { if (window.speechSynthesis && (window.speechSynthesis.speaking || window.speechSynthesis.pending)) window.speechSynthesis.cancel(); } catch (e) { /* 略過 */ }
    c.playing = false;
  }
  // 退出即停。why＝'leave'（離開電台）：連寫到一半的節目也取消、放掉音檔；'tab'＝換分頁（右側欄開著的電台一起收起來）
  function stopAll(why) {
    var c = cur;
    if (!c) return;
    if (why !== 'leave' && why !== 'tab' && c.playing) c.wasPlaying = true;
    halt(c);
    if (why === 'tab') { c.wasPlaying = false; if (AN.aside.contains(c.box)) { AN.closeAside(); why = 'leave'; } }
    if (why === 'leave') {
      cur = null; c.wasPlaying = false;
      clearTimeout(c.sleepT); c.sleepT = 0;   // F2：睡眠定時一起清掉
      if (c.airCtl) { try { c.airCtl.abort(); } catch (e) { /* 略過 */ } c.airCtl = null; }
      audios(c).forEach(function (a) { try { a.removeAttribute('src'); a.load(); } catch (e) { /* 略過 */ } });
      if (c.blob) { try { URL.revokeObjectURL(c.blob); } catch (e) { /* 略過 */ } c.blob = ''; }
      AN.sheetEl.classList.remove('an-lv-full');
    }
    paintPlayer(c);
  }
  function check() {
    if (!cur) return;
    var c = cur;
    // 全高抽屜的樣式只在沒有直播間開著時由電台管（兩邊同時改會互相觸發，沒完沒了）
    if (!liveOn()) AN.sheetEl.classList.toggle('an-lv-full', !!c.box.isConnected && AN.sheetEl.contains(c.box));
    if (!c.box.isConnected) {
      stopAll();
      if (!AN.sheetOpen() && AN.aside.__key !== c.key) stopAll('leave');   // 整個收起來（不是疊了別的抽屜）＝離開電台
      return;
    }
    if (!shown()) stopAll();
    else if (c.wasPlaying && !c.playing && c.show) { c.wasPlaying = false; resume(c); }   // 回到畫面：剛才在播的接著播
  }
  function liveOn() { try { return !!(AN.room && AN.room.state && AN.room.state()); } catch (e) { return false; } }
  var mo = typeof MutationObserver === 'function' ? new MutationObserver(function () { check(); }) : null;
  if (mo) { mo.observe(AN.sheetEl, { childList: true, attributes: true, attributeFilter: ['class'] }); mo.observe(AN.aside, { childList: true }); }
  ['visibilitychange', 'wos:shown', 'wos:hidden', 'wos:covered', 'wos:uncovered'].forEach(function (t) { document.addEventListener(t, check); });
  window.addEventListener('pagehide', function () { stopAll('leave'); });
  // 換分頁：an-main.js 的 setTab 叫 AN.room.stopAll('tab')（an-room.js）；包一層，電台也一起停
  if (AN.room && typeof AN.room.stopAll === 'function' && !AN.room.stopAll.fm) {
    var liveStop = AN.room.stopAll;
    AN.room.stopAll = function (why) { liveStop(why); stopAll(why); };
    AN.room.stopAll.fm = true;
  }

  // ---------- 打開 ----------
  function goneHTML(title, text) { return '<div class="an-state an-gone" data-gone="room">' + svg(I.radio) + '<h3>' + esc(title) + '</h3><p>' + esc(text) + '</p></div>'; }
  function openStation(raw, replace) {
    var id = AN.cleanId(raw);
    if (replace) AN.closeSheet(true, true);
    if (!id) { AN.panel({ title: '電台', aside: true, key: 'fm:bad', body: AN.gone('bad') }); return; }
    if (cur) stopAll('leave');
    if (liveOn()) AN.room.stopAll('leave');   // 一次只開一個房間：開著的直播間先離開
    var key = 'fm:' + id, box = AN.panel({ title: '電台', aside: true, key: key, body: AN.skel(3) });
    var c = cur = { id: id, key: key, box: box, st: null, show: null, i: 0, phase: '', playing: false, wasPlaying: false, timer: 0, ctl: null, airCtl: null, tok: {}, song: null, voice: voicePref(), played: {},
      bg: nightPref().bg, bgOn: '', sleep: { mode: '', at: 0 }, sleepT: 0, costOk: {}, len: 'm' };   // F2：背景音、睡眠定時、看過費用的故事、故事長度
    AN.sheetEl.classList.toggle('an-lv-full', AN.sheetEl.contains(box));
    loadStatus(c, true).catch(function (e) {
      if (c !== cur) return;
      cur = null;
      box.innerHTML = e && e.kind === 'missing' ? goneHTML('找不到這個電台', '這個電台不在你的 ANGEL.NET：可能已經刪除，或是另一個身分的連結（每個身分各自一份）。')
        : e && e.status === 400 ? goneHTML('這不是電台', '這個連結指到 ANGEL.NET 的另一種房間。') : AN.fail(e);
    });
  }
  function loadStatus(c, first) {
    return AN.api('/api/an/rooms/' + encodeURIComponent(c.id) + '/fm').then(function (s) {
      if (c !== cur) return;
      c.st = s;
      if (first || !c.box.querySelector('.an-fm')) paint(c);
      else { paintShows(c); paintNote(c); paintBar(c); paintAir(c); paintStory(c); }
    });
  }

  // ---------- 畫 ----------
  function paint(c) {
    var s = c.st, r = s.station, host = r.host || {};
    c.box.innerHTML = '<div class="an-lv an-fm" data-room="' + esc(r.id) + '" style="--h:' + AN.hue(host.id) + '">' +
      '<section class="an-lv-stage an-fm-stage" aria-label="電台">' +
        '<div class="an-lv-top"><span class="an-fm-av">' + AN.av(host, 52) + '</span>' +
          '<span class="an-lv-tt"><b>' + esc(r.title) + '</b><small>' + esc(nameOf(host)) + ' 主持' + (r.topic ? ' · ' + esc(r.topic) : '') + '</small></span>' +
          (r.open ? '<span class="an-lv-pill fm">播出中</span>' : '<span class="an-lv-pill off">停播</span>') + '</div>' +
        '<div class="an-fm-player" data-player></div>' +
        '<div class="an-seg an-lv-seg an-fm-voice" role="group" aria-label="朗讀方式">' + VOICES.map(function (v) { return '<button type="button" data-voice="' + v[0] + '" aria-pressed="' + (c.voice === v[0]) + '">' + v[1] + '</button>'; }).join('') + '</div>' +
        '<div class="an-lv-bar" data-bar></div>' +
      '</section>' +
      '<div class="an-lv-note" data-note role="status" hidden></div>' +
      '<div data-air></div><div data-story></div>' +
      '<section class="an-fm-list"><div class="an-sec"><h2>節目單</h2><small data-count></small></div><div data-shows></div></section>' +
      '<audio data-k="v" preload="none" hidden></audio><audio data-k="s" preload="none" hidden></audio>' +
      '</div>';
    c.box.querySelector('.an-fm-voice').addEventListener('click', function (e) {
      var b = e.target.closest('[data-voice]');
      if (!b) return;
      c.voice = b.getAttribute('data-voice'); c.voiceNote = ''; c.voiceOff = false; setVoicePref(c.voice);
      c.box.querySelectorAll('[data-voice]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      paintAir(c); paintPlayer(c);
    });
    paintPlayer(c); paintBar(c); paintNote(c); paintAir(c); paintStory(c); paintShows(c);
  }
  function paintBar(c) {
    var el = c.box.querySelector('[data-bar]');
    if (!el) return;
    var s = c.st, r = s.station, n = s.picks.length, d = s.day;
    el.innerHTML = '<button type="button" class="an-lv-chipb" data-a="fm-picks">' + svg(I.music) + '<span>歌單 ' + n + ' 首' + (s.cands.total > n ? ' · 可放 ' + s.cands.total + ' 首' : '') + '</span></button>' +
      '<button type="button" class="an-lv-chipb" data-a="fm-cap">' + svg(IC.info) + '<span>今天 ' + d.used + '/' + d.cap + ' 次</span></button>' +
      '<button type="button" class="an-lv-chipb" data-a="fm-night" aria-pressed="' + !!(c.sleep && c.sleep.mode || c.bg) + '">' + svg(I.moon) + '<span>' + esc(nightLabel(c)) + '</span></button>' +
      (s.trash ? '<button type="button" class="an-lv-chipb" data-a="fm-trash">' + svg(IC.trash) + '<span>最近刪除 ' + s.trash + ' 集</span></button>' : '') +
      (r.canManage && r.open ? '<button type="button" class="an-btn danger sm an-lv-end" data-a="fm-end">' + svg(I.stop) + '停播</button>' : '');
  }
  function noticeHTML(n) {
    var acts = (n.acts || []).filter(function (a) { return ACT[a] && (!ACT[a][2] || W.go); }).map(function (a) { return '<button type="button" data-a="' + ACT[a][0] + '">' + esc(ACT[a][1]) + '</button>'; });
    return svg(IC.info) + '<span class="an-bt"><b>' + esc(n.title) + '</b><br>' + esc(n.text) + (acts.length ? '<span class="an-bacts">' + acts.join('') + '</span>' : '') + '</span>';
  }
  function paintNote(c) {
    var el = c.box.querySelector('[data-note]');
    if (!el) return;
    var s = c.st, n = c.note || (s && s.notice && s.why !== 'gap' ? s.notice : null);
    el.innerHTML = n ? noticeHTML(n) : ''; el.hidden = !n;
    el.setAttribute('data-kind', n ? n.kind || '' : '');
  }
  function voiceCost(c, segs) {
    if (c.voice === 'text') return '只看文字：不朗讀，每段停一下再往下。';
    if (c.voice === 'system') return '系統朗讀：用這台裝置的聲音，免費。';
    return 'TA 的聲音：用雲端語音分段朗讀' + (segs ? '，這一集 ' + segs + ' 段' : '，一集大約 3～8 段') + '，每段算一次語音（照你的語音服務計費）；TA 沒有設定雲端聲音時改用系統朗讀。';
  }
  function paintAir(c) {
    var el = c.box.querySelector('[data-air]');
    if (!el) return;
    paintStory(c);   // F2：「請 TA 寫一個故事」跟著「播一集」一起換狀態（同時只寫一個）
    var s = c.st, r = s.station;
    if (!r.open) { el.innerHTML = '<p class="an-lv-over">' + svg(I.stop) + '<span>' + esc((r.closedAt ? AN.when(r.closedAt) + ' ' : '') + '停播了。以前的節目照樣可以聽、可以刪；不再做新節目。') + '</span></p>'; return; }
    var left = Math.max(0, s.day.cap - s.day.used), songs = s.cands.total;
    var keep = el.querySelector('#an-fm-ask'), val = keep ? keep.value : '';
    el.innerHTML = '<div class="an-card an-fm-air">' +
      '<div class="an-field"><label for="an-fm-ask">聽眾留言（選填）</label><input id="an-fm-ask" maxlength="' + LIM.ask + '" autocomplete="off" placeholder="想聽主持人聊什麼"></div>' +
      '<p class="an-hint">' + esc('每一集用 1 次模型（今天還能做 ' + left + ' 集）。' + (songs ? '歌從 ' + songs + ' 首可放的歌裡挑，最多 ' + s.max.songs + ' 首。' : '現在沒有可以放的歌，這一集只會有談話；先到「歌單」加幾首網易雲的歌。') + voiceCost(c)) + '</p>' +
      '<div class="an-btns"><button type="button" class="an-btn wide an-lv-b" data-a="fm-air"' + (c.airCtl ? ' disabled aria-busy="true"' : '') + '>' + svg(I.radio) + (c.airCtl && c.airKind !== 'story' ? '正在寫這一集…' : '播一集') + '</button></div></div>';
    el.querySelector('#an-fm-ask').value = val;
  }
  function showRow(c, sh) {
    var on = c.show && c.show.id === sh.id, songs = sh.segs.filter(function (g) { return g.song; }).length;
    return '<div class="an-fm-show' + (on ? ' on' : '') + '" data-sid="' + esc(sh.id) + '">' +
      '<button type="button" class="an-fm-showb" data-a="fm-play" data-sid="' + esc(sh.id) + '" aria-label="' + esc('播放「' + sh.title + '」') + '">' + svg(on && c.playing ? I.pause : I.play) + '</button>' +
      '<span class="an-rm"><b>' + esc(sh.title) + '</b><small>' + esc(AN.when(sh.at) + ' · ' + (sh.kind === 'story' ? sh.chars + ' 字 · ' + sh.segs.length + ' 段' : sh.segs.length + ' 段 · ' + (songs ? songs + ' 首歌' : '只有談話'))) + '</small>' +
      '<small class="an-lv-meta"><span class="an-gen">' + esc(sh.genLabel) + '</span>' + (sh.kind === 'story' ? '<span class="an-fm-kind">' + svg(I.moon) + '深夜故事</span>' + (sh.ask ? '<span>' + esc('你想聽的：' + sh.ask) + '</span>' : '') : sh.ask ? '<span>回應你的留言</span>' : '') + '</small></span>' +
      (c.st.station.canManage ? '<button type="button" class="an-ic an-fm-del" data-a="fm-del" data-sid="' + esc(sh.id) + '" aria-label="' + esc('刪除「' + sh.title + '」') + '">' + svg(IC.trash) + '</button>' : '') + '</div>';
  }
  function paintShows(c) {
    var el = c.box.querySelector('[data-shows]'), cn = c.box.querySelector('[data-count]');
    if (!el) return;
    var s = c.st;
    if (cn) cn.textContent = s.count ? s.count + ' 集' : '';
    el.innerHTML = s.shows.length ? '<div class="an-rows an-fm-shows">' + s.shows.map(function (sh) { return showRow(c, sh); }).join('') + '</div>' +
      (s.more ? '<button type="button" class="an-btn ghost sm an-more" data-a="fm-more">載入更早的節目</button>' : '')
      : '<p class="an-hint an-lv-none">' + esc(s.station.open ? '還沒有節目。按上面的「播一集」，主持人會用 TA 的口吻寫一集（AI 生成）。' : '這個電台沒有留下節目。') + '</p>';
  }
  function segHTML(c, g, k) {
    var on = k === c.i;
    return '<li class="an-fm-seg' + (on ? ' on' : '') + '"><button type="button" class="an-fm-segb" data-a="fm-seg" data-i="' + k + '" aria-label="' + esc('從第 ' + (k + 1) + ' 段開始播') + '"><span class="an-txt">' + esc(g.text) + '</span>' +
      (g.song ? '<span class="an-fm-songl">' + svg(I.music) + esc('《' + g.song.title + '》' + (g.song.artist ? ' — ' + g.song.artist : '')) + '</span>' : '') + '</button>' +
      '<details class="an-fm-why"><summary><span class="an-gen">' + esc(g.genLabel) + '</span> · 看根據</summary><p>' + esc(g.basis || '') + '</p>' +
      (g.song ? '<p>歌：' + esc(g.song.fromLabel || '') + '（網易雲上真的歌，放之前才去找）</p>' : '') + '<p>這是 AI 依角色資料寫的，不是 TA 本人說的。</p></details></li>';
  }
  function songHTML(c) {
    var g = c.show && c.show.segs[c.i], so = g && g.song, st = c.song || {};
    if (!so || c.phase === 'talk' && !st.state) return '';
    var txt = st.state === 'loading' ? '正在網易雲找這首…' : st.state === 'playing' ? (st.trial ? '只有試聽片段（需要 VIP）' : '網易雲 · 播放中') : st.state === 'paused' ? '網易雲 · 暫停' : st.state === 'fail' ? st.msg : '接著放這首';
    return '<div class="an-fm-song' + (st.state === 'fail' ? ' bad' : '') + '" data-songst="' + esc(st.state || '') + '">' + svg(I.music) + '<span class="an-rm"><b>' + esc('《' + so.title + '》') + '</b><small>' + esc(so.artist || '歌手不明') + ' · ' + esc(txt) + '</small></span>' +
      (st.state === 'fail' && st.link ? '<a class="an-btn ghost sm an-lv-b an-fm-out" href="' + esc(st.link) + '" target="_blank" rel="noopener">在網易雲打開</a>' : '') + '</div>';
  }
  function paintPlayer(c) {
    bgSync(c);   // F2：背景音只在播的時候響
    var el = c.box && c.box.querySelector('[data-player]');
    if (!el) return;
    var sh = c.show;
    if (!sh) {
      el.innerHTML = '<div class="an-lv-now empty"><span class="an-txt">' + esc(c.slept ? '睡眠定時到了：聲音、朗讀和還在進行的請求都停了。晚安。' : c.st && c.st.shows.length ? '選一集開始聽，或按「播一集」做新的一集。' : c.st && c.st.station.open ? '還沒有節目：按「播一集」，主持人會寫第一集。' : '這個電台停播了。') + '</span></div>';
      return;
    }
    var g = sh.segs[c.i], end = c.phase === 'end';
    var now = end ? '<div class="an-lv-now empty"><span class="an-txt">這一集播完了。</span></div>' :
      '<div class="an-lv-now an-fm-now"><span class="an-fm-pos">' + esc('第 ' + (c.i + 1) + '/' + sh.segs.length + ' 段') + '</span><span class="an-txt' + (sh.kind === 'story' ? ' an-fm-tale' : '') + '">' + esc(g ? g.text : '') + '</span>' +
      '<span class="an-lv-meta"><span class="an-gen">' + esc(g ? g.genLabel : '') + '</span><span>' + esc(g ? g.basis : '') + '</span></span></div>';
    el.innerHTML = '<div class="an-fm-ttl"><b>' + esc(sh.title) + '</b><small>' + esc((sh.kind === 'story' ? '深夜故事 · ' : '') + AN.when(sh.at) + ' · ' + sh.genLabel) + '</small></div>' + now + songHTML(c) +
      (c.voiceNote ? '<p class="an-hint an-fm-vnote">' + esc(c.voiceNote) + '</p>' : '') +
      '<div class="an-fm-ctl">' +
        '<button type="button" class="an-fm-pp" data-a="fm-toggle" aria-label="' + (c.playing ? '暫停' : '播放') + '">' + svg(c.playing ? I.pause : I.play) + '</button>' +
        '<button type="button" class="an-ic" data-a="fm-next" aria-label="下一段"' + (end ? ' disabled' : '') + '>' + svg(I.next) + '</button>' +
        '<button type="button" class="an-ic" data-a="fm-stop" aria-label="停止">' + svg(I.stop) + '</button>' +
        '<span class="an-fm-state" aria-live="polite">' + esc(c.playing ? (c.phase === 'song' ? (c.song && c.song.state === 'fail' ? '這首跳過' : '放歌中') : '主持中') : end ? '播完了' : '暫停中') + '</span></div>' +
      '<details class="an-fm-run"' + (c.runOpen ? ' open' : '') + '><summary>這一集的節目單（' + sh.segs.length + ' 段）</summary><ol>' + sh.segs.map(function (x, k) { return segHTML(c, x, k); }).join('') + '</ol></details>';
    var d = el.querySelector('.an-fm-run');
    if (d) d.addEventListener('toggle', function () { c.runOpen = d.open; });
    var list = c.box.querySelectorAll('.an-fm-show');
    Array.prototype.forEach.call(list, function (x) {
      var on = x.getAttribute('data-sid') === sh.id; x.classList.toggle('on', on);
      var b = x.querySelector('.an-fm-showb'); if (b) b.innerHTML = svg(on && c.playing ? I.pause : I.play);
    });
  }

  // ---------- 播放 ----------
  function newCtl(c) {
    if (c.ctl) try { c.ctl.abort(); } catch (e) { /* 略過 */ }
    c.ctl = typeof AbortController === 'function' ? new AbortController() : { signal: undefined, abort: function () {} };
    return c.ctl;
  }
  function audioOf(c, k) { return c.box.querySelector('audio[data-k="' + k + '"]'); }
  function wait(c, ms, tok) {
    return new Promise(function (ok) { clearTimeout(c.timer); c.timer = setTimeout(function () { c.timer = 0; if (tok === c.tok) ok(); }, ms); });
  }
  function readMs(text) { return Math.max(T.readMin, Array.from(String(text || '')).length * T.perChar); }
  function play(c, sh, i) {
    halt(c);
    c.show = sh; c.i = Math.max(0, Math.min(i || 0, sh.segs.length - 1)); c.phase = ''; c.song = null; c.songPos = 0; c.songUrl = ''; c.voiceNote = '';
    c.playing = true; c.slept = false;
    if (!c.played[sh.id]) { c.played[sh.id] = 1; AN.api('/api/an/fm/shows/' + encodeURIComponent(sh.id) + '/played', {}).catch(function () { /* 只是記下聽過，沒記到不影響播放 */ }); }
    runSeg(c);
  }
  function runSeg(c) {
    var sh = c.show, g = sh && sh.segs[c.i];
    if (!g) { c.phase = 'end'; c.playing = false; paintPlayer(c); return; }
    var tok = c.tok = {};
    c.phase = 'talk'; c.song = null; c.songPos = 0; c.songUrl = '';
    c.playing = true; paintPlayer(c);
    speak(c, g, tok).then(function () {
      if (tok !== c.tok || !c.playing) return;
      if (g.song) playSong(c, g.song, tok); else nextSeg(c);
    });
  }
  function nextSeg(c) {
    halt(c); c.playing = true;
    c.i++; c.song = null; c.songPos = 0; c.songUrl = '';
    runSeg(c);
  }
  // 主持人的一段：TA 的聲音（/api/tts，帶上一段 prev）→ 失敗、TA 沒有雲端聲音就改用系統朗讀；系統朗讀；只看文字
  function speak(c, g, tok) {
    var text = clean(g.text), prev = c.i > 0 ? clean(c.show.segs[c.i - 1].text) : '';
    if (c.voice === 'text' || !text) return wait(c, readMs(text), tok);
    if (c.voice === 'system' || c.voiceOff) return say(c, text, tok);
    if (c.show && c.show.kind === 'story') return storySpeak(c, g, tok);   // F2：故事走外殼的 YWVoiceOut.speakLong
    var host = W.host, ctl = newCtl(c), hid = c.st.station.host && c.st.station.host.id;
    if (!host || !host.fetch || !hid) { c.voiceNote = '沒有接上餘溫，改用系統朗讀。'; return say(c, text, tok); }
    return Promise.resolve(host.fetch('/api/tts', { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: text, characterId: hid, prev: prev }) })).then(function (res) {
      if (tok !== c.tok) return;
      if (res.status === 204 || res.status === 404) { c.voiceOff = true; c.voiceNote = 'TA 還沒有設定雲端聲音，這一集改用系統朗讀（免費）。'; paintPlayer(c); return say(c, text, tok); }
      if (!res.ok) return res.json().catch(function () { return {}; }).then(function (j) { c.voiceNote = 'TA 的聲音這一段沒有做成（' + ((j && j.error) || 'HTTP ' + res.status) + '），改用系統朗讀。'; paintPlayer(c); return say(c, text, tok); });
      return res.blob().then(function (b) {
        if (tok !== c.tok) return;
        var a = audioOf(c, 'v');
        if (c.blob) try { URL.revokeObjectURL(c.blob); } catch (e) { /* 略過 */ }
        c.blob = URL.createObjectURL(b); a.src = c.blob;
        return new Promise(function (ok) {
          var done = function () { a.onended = a.onerror = null; ok(); };
          a.onended = done;
          a.onerror = function () { a.onended = a.onerror = null; if (tok !== c.tok) return; c.voiceNote = '這一段 TA 的聲音放不出來，改用系統朗讀。'; paintPlayer(c); say(c, text, tok).then(ok); };
          var p = a.play();
          if (p && p.catch) p.catch(function (e) { if (tok !== c.tok) return; blocked(c, e); });
        });
      });
    }).catch(function (e) { if (tok !== c.tok || (e && e.name === 'AbortError')) return; c.voiceNote = 'TA 的聲音沒有連上，改用系統朗讀。'; paintPlayer(c); return say(c, text, tok); });
  }
  // 系統朗讀：結束（或沒有回報結束時的保險時間）才往下；不支援就照「只看文字」停一下
  function say(c, text, tok) {
    var S = window.speechSynthesis;
    if (!S || typeof window.SpeechSynthesisUtterance !== 'function') return wait(c, readMs(text), tok);
    return new Promise(function (ok) {
      var fin = false, done = function () { if (fin) return; fin = true; clearTimeout(c.timer); c.timer = 0; if (tok === c.tok) ok(); };
      try {
        var u = new SpeechSynthesisUtterance(text);
        u.lang = 'zh-TW'; u.onend = done; u.onerror = done;
        S.cancel(); S.speak(u);
      } catch (e) { /* 改用保險時間 */ }
      clearTimeout(c.timer);
      c.timer = setTimeout(function () { c.timer = 0; done(); }, readMs(text) + T.speakGuard);
    });
  }
  function blocked(c, e) {   // 瀏覽器不讓自己出聲（iPhone 要先點一下）：停在這裡，按播放接著放
    halt(c); c.wasPlaying = false;
    c.voiceNote = '瀏覽器擋下了自動播放' + (e && e.name ? '（' + e.name + '）' : '') + '：按播放鍵接著聽。';
    paintPlayer(c);
  }
  // 放歌：有網易雲 id 就直接拿播放地址；只有歌名（一起聽聽過、TA 手機的歌單）就先搜尋，歌名（和歌手）對得上才放，不換別首
  function playSong(c, so, tok) {
    c.phase = 'song'; c.song = { state: 'loading' }; paintPlayer(c);
    var C = ncm(), ctl = newCtl(c);
    var fail = function (msg, id) {
      if (tok !== c.tok) return;
      c.song = { state: 'fail', msg: msg, link: id ? C.songUrl(id) : '' };
      paintPlayer(c);
      wait(c, T.skip, tok).then(function () { if (tok === c.tok && c.playing) nextSeg(c); });   // 照實說，停一下再往下一段
    };
    if (!C) { fail('音樂用戶端沒有載入，這首先跳過'); return; }
    var idP = so.ncm ? Promise.resolve(so.ncm) : C.search(so.title + (so.artist ? ' ' + so.artist : ''), { limit: 8, signal: ctl.signal }).then(function (d) {
      var t = norm(so.title), ar = norm(so.artist), hit = (d && d.songs || []).find(function (x) {
        return norm(x.name) === t && (!ar || (x.artists || []).some(function (a) { return norm(a) === ar; }));
      });
      return hit ? hit.id : null;
    });
    idP.then(function (id) {
      if (tok !== c.tok) return;
      if (!id) { fail('網易雲找不到這首，先跳過（不換別首）'); return; }
      return C.playurl(id, { signal: ctl.signal }).then(function (d) {
        if (tok !== c.tok) return;
        if (!d || !d.url) { fail((d && d.message) || '這首暫時無法播放', id); return; }
        c.songUrl = d.url; c.songId = id;
        startSong(c, tok, !!d.freeTrial);
      });
    }).catch(function (e) {
      if (tok !== c.tok || (e && (e.kind === 'abort' || e.name === 'AbortError'))) return;
      fail(e && e.message ? e.message : '音樂來源暫時連不上', so.ncm || null);
    });
  }
  function startSong(c, tok, trial) {
    var a = audioOf(c, 's');
    if (a.getAttribute('src') !== c.songUrl) a.src = c.songUrl;
    try { if (c.songPos) a.currentTime = c.songPos; } catch (e) { /* 略過 */ }
    c.song = { state: 'playing', trial: trial }; paintPlayer(c);
    a.onended = function () { if (tok === c.tok && c.playing) { a.onended = null; nextSeg(c); } };
    a.onerror = function () { if (tok !== c.tok) return; a.onerror = null; c.song = { state: 'fail', msg: '這首的音檔放不出來，先跳過（不換別首）', link: c.songId ? ncm().songUrl(c.songId) : '' }; paintPlayer(c); wait(c, T.skip, tok).then(function () { if (tok === c.tok && c.playing) nextSeg(c); }); };
    var p = a.play();
    if (p && p.catch) p.catch(function (e) { if (tok !== c.tok) return; blocked(c, e); c.song = { state: 'paused' }; paintPlayer(c); });
  }
  function resume(c) {
    if (!c.show || c.phase === 'end') return;
    c.playing = true; c.voiceNote = '';
    if (c.phase === 'song' && c.songUrl) { var tok = c.tok = {}; startSong(c, tok, c.song && c.song.trial); return; }
    if (c.phase === 'song') { var t2 = c.tok = {}; playSong(c, c.show.segs[c.i].song, t2); return; }
    runSeg(c);   // 主持的段落從這一段的開頭再唸一次
  }
  function pause(c) {
    halt(c); c.wasPlaying = false;
    if (c.phase === 'song' && c.song && c.song.state === 'playing') c.song = { state: 'paused', trial: c.song.trial };
    paintPlayer(c);
  }
  function findShow(c, id) { return c.st ? c.st.shows.find(function (x) { return x.id === id; }) || (c.show && c.show.id === id ? c.show : null) : null; }
  AN.on('fm-play', function (el) {
    var c = cur, sh = c && findShow(c, el.getAttribute('data-sid'));
    if (!sh) return;
    if (c.show && c.show.id === sh.id && c.phase !== 'end') { if (c.playing) pause(c); else gate(c, sh, c.i, function () { resume(c); }); return; }
    gate(c, sh, 0, function () {
      play(c, sh, 0);
      var p = c.box.querySelector('[data-player]'); if (p && p.scrollIntoView) try { p.scrollIntoView({ block: 'nearest', behavior: AN.reduce() ? 'auto' : 'smooth' }); } catch (e) { /* 略過 */ }
    });
  });
  AN.on('fm-toggle', function () { var c = cur; if (!c || !c.show) return; if (c.playing) pause(c); else if (c.phase === 'end') gate(c, c.show, 0, function () { play(c, c.show, 0); }); else gate(c, c.show, c.i, function () { resume(c); }); });
  AN.on('fm-next', function () { var c = cur; if (!c || !c.show || c.phase === 'end') return; nextSeg(c); });
  function clearPlayer(c) {   // 停止：這一集收起來，聲音放掉
    halt(c); c.wasPlaying = false; c.show = null; c.phase = ''; c.song = null; c.voiceNote = ''; c.voiceOff = false;
    audios(c).forEach(function (a) { try { a.removeAttribute('src'); a.load(); } catch (e) { /* 略過 */ } });
    paintPlayer(c);
  }
  AN.on('fm-stop', function () { if (cur) clearPlayer(cur); });
  AN.on('fm-seg', function (el) { var c = cur; if (!c || !c.show) return; c.runOpen = true; var i = Number(el.getAttribute('data-i')) || 0; gate(c, c.show, i, function () { play(c, c.show, i); }); });

  // ---------- 播一集（POST …/fm；只在你按的時候寫，一次一個模型呼叫） ----------
  function air(force) {
    var c = cur;
    if (!c || c.airCtl || !c.st.station.open) return;
    var ask = c.box.querySelector('#an-fm-ask'), text = ask ? ask.value.trim() : '';
    c.airCtl = typeof AbortController === 'function' ? new AbortController() : { signal: undefined, abort: function () {} };
    var ctl = c.airCtl;
    c.note = null; paintNote(c); paintAir(c);
    AN.api('/api/an/rooms/' + encodeURIComponent(c.id) + '/fm', { ask: text, force: !!force }, 'POST', ctl.signal).then(function (r) {
      if (c !== cur) return;
      c.airCtl = null;
      if (r.help) AN.help(r.help);
      if (r.made && r.show) {
        var a2 = c.box.querySelector('#an-fm-ask'); if (a2) a2.value = '';
        c.st.shows.unshift(r.show); c.st.count = (c.st.count || 0) + 1;
        c.st.day = r.day; c.st.notice = null; c.st.why = '';
        AN.toast('新的一集寫好了：「' + r.show.title + '」');
        paintShows(c); paintBar(c); paintAir(c); paintNote(c);
        play(c, r.show, 0);
        return;
      }
      c.note = r.why === 'cancelled' ? null : r.notice;
      if (r.day) c.st.day = r.day;
      paintAir(c); paintNote(c); paintBar(c);
    }).catch(function (e) {
      if (e && e.name === 'AbortError') return;
      if (c !== cur) return;
      c.airCtl = null;
      c.note = { kind: 'net', title: '這一集沒有寫成', text: AN.why(e), acts: e && e.status === 409 ? [] : ['retry'] };
      paintAir(c); paintNote(c);
      if (e && e.status === 409) loadStatus(c, true).catch(function () { /* 略過 */ });
    });
  }
  AN.on('fm-air', function () { if (cur) cur.lastKind = ''; air(false); });
  AN.on('fm-retry', function () { if (cur && cur.lastKind === 'story') writeStory(true); else air(true); });   // F2：故事沒寫成時「再試一次」重寫故事
  AN.on('fm-more', function (btn) {
    var c = cur;
    if (!c || !c.st.more || btn.getAttribute('aria-busy') === 'true') return;
    btn.setAttribute('aria-busy', 'true'); btn.textContent = '載入中…';
    AN.api('/api/an/rooms/' + encodeURIComponent(c.id) + '/fm?before=' + encodeURIComponent(c.st.more) + '&beforeId=' + encodeURIComponent(c.st.moreId || '')).then(function (r) {
      if (c !== cur) return;
      var have = new Set(c.st.shows.map(function (x) { return x.id; }));
      c.st.shows = c.st.shows.concat((r.shows || []).filter(function (x) { return !have.has(x.id); }));
      c.st.more = r.more; c.st.moreId = r.moreId;
      paintShows(c);
    }).catch(function (e) { btn.textContent = '再試一次'; btn.removeAttribute('aria-busy'); AN.toast('沒有載入：' + AN.why(e)); });
  });

  // ---------- 刪除（軟刪除）與復原 ----------
  AN.on('fm-del', function (btn) {
    var c = cur, id = btn.getAttribute('data-sid'), sh = c && findShow(c, id);
    if (!sh || btn.disabled) return;
    btn.disabled = true;
    AN.api('/api/an/fm/shows/' + encodeURIComponent(id), undefined, 'DELETE').then(function () {
      if (c !== cur) return;
      if (c.show && c.show.id === id) clearPlayer(c);   // 刪掉的正在播：先停
      c.st.shows = c.st.shows.filter(function (x) { return x.id !== id; }); c.st.count = Math.max(0, (c.st.count || 1) - 1); c.st.trash = (c.st.trash || 0) + 1;
      paintShows(c); paintBar(c); paintPlayer(c);
      var list = c.box.querySelector('[data-shows]');
      if (list) list.insertAdjacentHTML('afterbegin', '<div class="an-fm-gone" data-gone-sid="' + esc(id) + '"><span>' + esc('已刪除「' + sh.title + '」，可以在「最近刪除」復原') + '</span><button type="button" class="an-btn ghost sm an-lv-b" data-a="fm-undo" data-sid="' + esc(id) + '">' + svg(I.undo) + '復原</button></div>');
    }).catch(function (e) { btn.disabled = false; AN.toast('沒有刪除：' + AN.why(e)); });
  });
  function restore(id, then) {
    var c = cur;
    return AN.api('/api/an/fm/shows/' + encodeURIComponent(id) + '/restore', {}).then(function () {
      AN.toast('已復原');
      if (c && c === cur) loadStatus(c).then(then);
    }).catch(function (e) { AN.toast('沒有復原：' + AN.why(e)); throw e; });
  }
  AN.on('fm-undo', function (btn) { if (btn.disabled) return; btn.disabled = true; restore(btn.getAttribute('data-sid')).catch(function () { btn.disabled = false; }); });
  AN.on('fm-trash', function () {
    var c = cur;
    if (!c) return;
    var b = AN.panel({ title: '最近刪除', key: 'fm-trash', body: AN.skel(1) });
    function load() {
      AN.api('/api/an/rooms/' + encodeURIComponent(c.id) + '/fm?deleted=1&limit=40').then(function (r) {
        if (!b.isConnected) return;
        var list = r.shows || [];
        b.innerHTML = list.length ? '<p class="an-bio">刪掉的節目都還留著（匯出也帶得走），復原之後回到節目單。</p><div class="an-rows">' + list.map(function (x) {
          return '<div class="an-row an-lv-hrow"><span class="an-rm"><b>' + esc(x.title) + '</b><small>' + esc(AN.when(x.at) + ' 播出 · ' + (x.deletedAt ? AN.when(x.deletedAt) + ' 刪除' : '')) + '</small></span><button type="button" class="an-btn ghost sm an-lv-b" data-undo="' + esc(x.id) + '">復原</button></div>';
        }).join('') + '</div>' : AN.empty('沒有刪掉的節目', '這個電台沒有刪過任何一集。');
      }).catch(function (e) { if (b.isConnected) b.innerHTML = AN.fail(e); });
    }
    load();
    b.addEventListener('click', function (e) {
      var x = e.target.closest('[data-undo]');
      if (!x || x.disabled) return;
      x.disabled = true;
      restore(x.getAttribute('data-undo'), load).catch(function () { x.disabled = false; });
    });
  });

  // ---------- 歌單：只收網易雲搜得到的歌（YWNcmClient.search），連不上照實說 ----------
  AN.on('fm-picks', function () {
    var c = cur;
    if (!c) return;
    var s = c.st, can = s.station.canManage && s.station.open, sctl = null;
    var b = AN.panel({ title: '電台的歌單', key: 'fm-picks', body: '' });
    function pickRow(p, on) {
      return '<div class="an-row an-lv-hrow">' + svg(I.music) + '<span class="an-rm"><b>' + esc(p.title || p.name) + '</b><small>' + esc((p.artist != null ? p.artist : (p.artists || []).join('、')) || '歌手不明') + (p.noCopyright ? ' · 網易雲標示這首在你的地區放不了' : '') + '</small></span>' +
        (can ? '<button type="button" class="an-btn ghost sm an-lv-b" data-pick="' + esc(String(p.ncm || p.id)) + '" data-on="' + on + '">' + (on ? '加進歌單' : '拿掉') + '</button>' : '') + '</div>';
    }
    var found = [];
    function paintPicks() {
      var by = s.cands.by;
      b.innerHTML = '<p class="an-bio">主持人只會從這些歌裡挑（最多 ' + s.max.songs + ' 首一集）。歌單裡的是你從網易雲加的；另外' +
        (by.listen || by.phone ? '還有' + (by.listen ? '你和 TA 在「一起聽」聽過的 ' + by.listen + ' 首' : '') + (by.listen && by.phone ? '、' : '') + (by.phone ? 'TA 手機今天歌單的 ' + by.phone + ' 首' : '') + '，放之前會先在網易雲找，找不到就跳過。' : '目前沒有一起聽過或 TA 手機裡的歌。') + '</p>' +
        (can ? '<div class="an-fm-search"><input id="an-fm-q" type="search" maxlength="60" autocomplete="off" placeholder="搜尋網易雲的歌名或歌手" aria-label="搜尋網易雲的歌"><button type="button" class="an-btn sm an-lv-b" data-q>' + svg(I.search) + '搜尋</button></div><p class="an-hint" data-qmsg role="status"></p><div class="an-rows" data-found></div>' : '<p class="an-hint">' + esc(s.station.open ? '只有你或你的角色主持的電台才能改歌單。' : '停播的電台不能再改歌單。') + '</p>') +
        '<div class="an-sec"><h2>歌單</h2><small>' + s.picks.length + '/' + s.max.picks + ' 首</small></div>' +
        (s.picks.length ? '<div class="an-rows">' + s.picks.map(function (p) { return pickRow(p, false); }).join('') + '</div>' : '<p class="an-hint">歌單是空的。' + (can ? '搜尋網易雲，把想放的歌加進來。' : '') + '</p>');
      paintFound();
    }
    function paintFound() {
      var el = b.querySelector('[data-found]');
      if (!el) return;
      var have = {}; s.picks.forEach(function (p) { have[p.ncm] = 1; });
      el.innerHTML = found.filter(function (x) { return !have[x.id]; }).map(function (x) { return pickRow(x, true); }).join('');
    }
    function search() {
      var q = b.querySelector('#an-fm-q'), msg = b.querySelector('[data-qmsg]'), C = ncm(), kw = q ? q.value.trim() : '';
      if (!kw) { if (q) q.focus(); return; }
      if (!C) { msg.textContent = '音樂用戶端沒有載入，重新打開 ANGEL.NET 再試。'; return; }
      if (sctl) try { sctl.abort(); } catch (e) { /* 略過 */ }
      sctl = typeof AbortController === 'function' ? new AbortController() : null;
      msg.textContent = '正在搜尋網易雲…'; found = []; paintFound();
      C.search(kw, { limit: 20, signal: sctl ? sctl.signal : undefined }).then(function (d) {
        if (!b.isConnected) return;
        found = (d && d.songs || []).filter(function (x) { return x && x.id && x.name; }).slice(0, 20);
        msg.textContent = found.length ? '網易雲找到 ' + found.length + ' 首' : '網易雲找不到「' + kw + '」';
        paintFound();
      }).catch(function (e) { if (!b.isConnected || (e && e.kind === 'abort')) return; msg.textContent = e && e.message ? e.message : '音樂來源暫時連不上'; });
    }
    paintPicks();
    b.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target && e.target.id === 'an-fm-q' && !e.isComposing) { e.preventDefault(); search(); } });
    b.addEventListener('click', function (e) {
      if (e.target.closest('[data-q]')) { search(); return; }
      var x = e.target.closest('[data-pick]');
      if (!x || x.disabled) return;
      var on = x.getAttribute('data-on') === 'true', id = Number(x.getAttribute('data-pick'));
      var so = on ? found.find(function (y) { return y.id === id; }) : s.picks.find(function (y) { return +y.ncm === id; });
      if (!so) return;
      x.disabled = true;
      AN.api('/api/an/rooms/' + encodeURIComponent(c.id) + '/fm/picks', { song: { ncm: id, title: so.title || so.name, artist: so.artist != null ? so.artist : (so.artists || []).join('、') }, on: on }).then(function (r) {
        s.picks = r.picks || [];
        if (c === cur) loadStatus(c).catch(function () { /* 略過 */ }).then(function () { if (c.st) { s = c.st; } if (b.isConnected) { var q = b.querySelector('#an-fm-q'), v = q ? q.value : ''; paintPicks(); var q2 = b.querySelector('#an-fm-q'); if (q2) q2.value = v; } });
        AN.toast(on ? '加進歌單了' : '從歌單拿掉了');
      }).catch(function (er) { x.disabled = false; AN.toast('沒有成功：' + AN.why(er)); });
    });
  });

  // ---------- 停播（關房）：不再做新節目，以前的節目照樣可以聽 ----------
  AN.on('fm-end', function () {
    var c = cur;
    if (!c || !c.st.station.canManage) return;
    AN.confirm('停播這個電台？', '停播之後不再做新節目、不能改歌單；以前的節目都留著，照樣可以聽、可以刪。', '停播', true).then(function (ok) {
      if (!ok || c !== cur) return;
      AN.api('/api/an/rooms/' + encodeURIComponent(c.id) + '/close', {}).then(function () {
        AN.toast('電台停播了');
        refreshList();
        return loadStatus(c, true);
      }).catch(function (e) { AN.toast('沒有停播：' + AN.why(e)); });
    });
  });


  // ======================================================================
  // 深夜故事（F2）：TA 寫給你的故事、念之前先看語音費用、分段朗讀（帶 prev）、睡眠定時與背景音
  // ======================================================================
  var LENS = [['s', '短', '約 800 字'], ['m', '中', '約 1500 字'], ['l', '長', '約 3000 字']];
  var SLEEPS = [['', '不定時', '播完這一集停'], ['15', '15', '分鐘'], ['30', '30', '分鐘'], ['60', '60', '分鐘'], ['90', '90', '分鐘']];   // 和時光研究所的定時停止同一組時間
  var BGS = [['', '不要', '安靜'], ['rainlight', '細雨', '雨聲'], ['wavesoft', '海浪', '輕柔'], ['fire', '壁爐', '柴火聲'], ['brownnoise', '棕噪音', '低沉']];   // TLSound（os/timelab-sound.js）音庫裡的代號
  var NKEY = 'warmth.an.fm.night', PROV = { elevenlabs: 'ElevenLabs', fish: 'Fish Audio', openai: 'OpenAI', minimax: 'MiniMax', azure: 'Azure' };
  var DAY_CHARS = 20000, RC = 250;   // 官方語音的預設：每人每天 20000 字、每句 250 虹幣（實際以錢包明細為準）
  (function css() {   // 只有幾條：跟 angel.css 的 .an-fm-*／.an-lv-* 同一套變數（寫在這裡，不動共用的 angel.css）
    if (document.querySelector('style[data-an-story]')) return;
    var st = document.createElement('style'); st.setAttribute('data-an-story', '1');
    st.textContent = '.an-fm-story{display:flex;flex-direction:column;gap:10px;padding:14px 16px}' +
      '.an-fm-sth{display:flex;align-items:center;gap:8px}.an-fm-sth svg{width:18px;height:18px;flex:none;color:var(--acc)}.an-fm-sth b{font:600 16px/1.3 var(--serif)}' +
      '.an-fm-sth .an-gen{margin-left:auto;font-size:12px;font-weight:600;color:var(--ink2)}' +
      '.an-fm-story input{min-height:44px}.an-fm-story .an-hint,.an-fm-cost .an-hint{font-size:12.5px;line-height:1.55}' +
      '.an-fm-opts{grid-template-columns:repeat(3,minmax(0,1fr))}.an-fm-opts button{min-height:56px}.an-fm-opts button b{font-size:16px}' +
      '.an-lv-now .an-txt.an-fm-tale{display:block;white-space:pre-line;font-size:16px;line-height:1.85;max-height:min(42vh,340px);overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}.an-fm-kind{display:inline-flex;align-items:center;gap:3px;color:var(--acc);font-weight:600}.an-fm-kind svg{width:12px;height:12px}' +
      '.an-fm-cost p{margin:0 0 8px;line-height:1.6}.an-fm-cost p:last-child{margin-bottom:0}.an-fm-cost b{font-weight:600}' +
      '.an-fm-cbtns{display:flex;flex-direction:column;gap:8px}.an-fm-cbtns .an-btn{width:100%}' +
      '.an-fm-night .an-bio{margin:0 0 18px}.an-fm-night .an-field{margin-bottom:16px}.an-fm-night .an-field>span{display:block;margin-bottom:8px;font-size:13px;font-weight:600;color:var(--ink2)}' +
      '.an-lv-chipb[aria-pressed=true]{color:var(--acc)}.an-lv-chipb[aria-pressed=true] svg{color:var(--acc)}';
    document.head.appendChild(st);
  })();
  function topO(k) { try { return window.top[k] || null; } catch (e) { return null; } }
  function nightPref() { try { var v = JSON.parse(localStorage.getItem(NKEY) || '{}') || {}; return { bg: BGS.some(function (b) { return b[0] && b[0] === v.bg; }) ? v.bg : '' }; } catch (e) { return { bg: '' }; } }
  function setNightPref(bg) { try { localStorage.setItem(NKEY, JSON.stringify({ bg: bg || '' })); } catch (e) { /* 存不了就只用在這一次 */ } }
  function hm(t) { var d = new Date(t); return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); }
  function nightLabel(c) {
    var sl = c.sleep || {}, bg = BGS.filter(function (b) { return b[0] && b[0] === c.bg; })[0];
    return (sl.at ? '定時 ' + hm(sl.at) + ' 停' : '睡眠定時') + (bg ? ' · ' + bg[1] : '');
  }

  // ---------- 背景音（TLSound：時光研究所的音境，即時合成、不用下載；只在播的時候響） ----------
  var tlP = null;
  function loadTL() {
    if (window.TLSound) return Promise.resolve(window.TLSound);
    if (!tlP) tlP = new Promise(function (ok, no) {
      var sc = document.createElement('script');
      sc.src = 'timelab-sound.js?v=20261209e';   // 和 TimeLab.html 同一個網址
      sc.onload = function () { if (window.TLSound) ok(window.TLSound); else { tlP = null; no(new Error('背景音的元件沒有載入')); } };
      sc.onerror = function () { tlP = null; no(new Error('背景音的元件載不起來，可能是網路斷了')); };
      document.head.appendChild(sc);
    });
    return tlP;
  }
  function bgOff(c, fade) {
    var S = window.TLSound;
    if (c && c.bgOn && S) { try { S.set(c.bgOn, 0, { fd: fade || 1 }); } catch (e) { /* 略過 */ } }
    if (c) c.bgOn = '';
  }
  function bgSync(c) {
    if (!c) return;
    var want = c === cur && c.playing && c.bg ? c.bg : '', S = window.TLSound;
    if (want === (c.bgOn || '')) return;
    if (c.bgOn) bgOff(c);
    if (!want) return;
    if (!S) { loadTL().then(function () { bgSync(c); }, function (e) { if (c !== cur) return; c.bg = ''; c.voiceNote = (e && e.message) || '背景音載不起來'; paintPlayer(c); paintBar(c); }); return; }
    if (!S.ok() || !S.ready()) { c.bg = ''; c.voiceNote = '這個瀏覽器放不了背景音（沒有 Web Audio）。'; paintBar(c); return; }
    try { S.set(want, T.bgVol, { fd: 3 }); c.bgOn = want; } catch (e) { c.bgOn = ''; }
  }

  // ---------- 睡眠定時：時間到就全部停：聲音、朗讀、請求、寫到一半的故事；背景音慢慢淡出 ----------
  function setSleep(c, mode) {
    clearTimeout(c.sleepT); c.sleepT = 0; c.slept = false;
    var n = Number(mode) || 0;
    c.sleep = { mode: mode || '', at: n > 0 ? Date.now() + n * T.minute : 0 };
    if (n > 0) c.sleepT = setTimeout(function () { c.sleepT = 0; if (c === cur) sleepEnd(c); }, n * T.minute);
  }
  function sleepEnd(c) {
    clearTimeout(c.sleepT); c.sleepT = 0;
    if (c.bgOn) { bgOff(c, T.fade); }
    if (c.airCtl) { try { c.airCtl.abort(); } catch (e) { /* 略過 */ } c.airCtl = null; c.airKind = ''; }
    if (c.show) clearPlayer(c); else halt(c);
    c.wasPlaying = false; c.sleep = { mode: '', at: 0 }; c.slept = true;
    paintPlayer(c); paintBar(c); paintAir(c); paintStory(c);
  }
  AN.on('fm-night', function () {
    var c = cur;
    if (!c) return;
    var b = AN.panel({ title: '睡眠定時與背景音', key: 'fm-night', body: '' });
    function opts(list, on, k) {
      return list.map(function (o) { return '<button type="button" role="radio" aria-checked="' + (o[0] === on) + '" data-' + k + '="' + o[0] + '"><b>' + esc(o[1]) + '</b><small>' + esc(o[2]) + '</small></button>'; }).join('');
    }
    function paintN() {
      var sl = c.sleep || {};
      b.innerHTML = '<div class="an-fm-night"><p class="an-bio">聽著聽著睡著也沒關係：時間到了，電台和故事的聲音、朗讀、還在進行的請求全部停下，背景音慢慢淡出。離開電台、切到別的畫面也會停。</p>' +
        '<div class="an-field"><span id="an-fm-sl">睡眠定時</span><div class="an-lv-caps an-fm-opts" role="radiogroup" aria-labelledby="an-fm-sl">' + opts(SLEEPS, sl.mode || '', 'sleep') + '</div>' +
        '<p class="an-hint" role="status">' + esc(sl.at ? '會在 ' + hm(sl.at) + ' 停，不管播到哪裡。' : '沒有定時：播完這一集（或這個故事）就停在那裡，不會自己接下一集。') + '</p></div>' +
        '<div class="an-field"><span id="an-fm-bgl">背景音</span><div class="an-lv-caps an-fm-opts" role="radiogroup" aria-labelledby="an-fm-bgl">' + opts(BGS, c.bg || '', 'bg') + '</div>' +
        '<p class="an-hint">背景音是這台裝置即時合成的（和時光研究所的音境同一套），不用下載、不花錢；只在播的時候小聲墊著，暫停、停下、定時到了就停。</p></div></div>';
    }
    paintN();
    b.addEventListener('click', function (e) {
      var x = e.target.closest('[data-sleep],[data-bg]');
      if (!x || c !== cur) return;
      if (x.hasAttribute('data-sleep')) { setSleep(c, x.getAttribute('data-sleep')); AN.toast(c.sleep.at ? '會在 ' + hm(c.sleep.at) + ' 停' : '不定時：播完這一集就停'); }
      else {
        c.bg = x.getAttribute('data-bg'); setNightPref(c.bg);
        if (c.bg) loadTL().then(function (S) { try { S.ready(); } catch (er) { /* 略過 */ } }, function (er) { AN.toast((er && er.message) || '背景音載不起來'); });   // 在點擊裡先把聲音元件準備好（iPhone 要手勢）
        bgSync(c);
      }
      paintN(); paintBar(c);
    });
  });

  // ---------- 念之前先看費用（只有故事＋「TA 的聲音」＋雲端語音時；沿用直播舞台念出來的說法） ----------
  function hostVoice(c) {
    var hid = c.st.station.host && c.st.station.host.id;
    if (!c.hv) c.hv = Promise.all([AN.api('/api/characters/' + encodeURIComponent(hid)).catch(function () { return null; }), AN.api('/api/settings/voice').catch(function () { return null; })]).then(function (r) {
      var vo = r[0] && r[0].data && r[0].data.voice, k = r[1] || {}, env = k.env || {}, prov = vo && typeof vo === 'object' && typeof vo.provider === 'string' ? vo.provider : '';
      var cloud = !!prov && prov !== 'browser', own = prov === 'elevenlabs' ? !!(k.elevenlabsKey || env.elevenlabs) : prov === 'fish' ? !!(k.fishKey || env.fish) : cloud;
      var O = topO('YWOfficial'), official = cloud && !own && prov === 'elevenlabs' && !!(O && O.voiceOn && O.voiceOn());
      return { name: (r[0] && r[0].name) || nameOf(c.st.station.host) || 'TA', prov: prov, cloud: cloud, own: own, official: official };
    }, function () { c.hv = null; return null; });
    return c.hv;
  }
  function gate(c, sh, i, go) {
    if (!sh || sh.kind !== 'story' || c.voice !== 'voice' || c.voiceOff || c.costOk[sh.id]) { go(); return; }
    hostVoice(c).then(function (v) {
      if (c !== cur || !c.box.isConnected) return;
      if (!v || !v.cloud) { go(); return; }   // 系統聲音（或沒有設定）：不花錢，念的時候照實說
      if (!v.own && !v.official) { go(); c.voiceOff = true; c.voiceNote = v.name + ' 的聲音要用雲端語音，但現在沒有可用的金鑰、也沒有登入餘溫官方語音：這個故事改用系統朗讀（免費）。'; paintPlayer(c); return; }
      openCost(c, sh, i, v, go);
    });
  }
  function openCost(c, sh, i, v, go) {
    var segs = sh.segs.slice(i), n = segs.length, chars = segs.reduce(function (a, g) { return a + Array.from(clean(g.text).replace(/\s+/g, '')).length; }, 0);
    var O = topO('YWOfficial'), seen = O && O.voiceLeft ? O.voiceLeft() : null, rc = seen && seen.rc ? seen.rc : RC;
    var html = '<div class="an-card an-lv-capnote an-fm-cost">' +
      '<p><b>要念的：</b>' + esc((i ? '從第 ' + (i + 1) + ' 段念到最後，' : '') + '約 ' + chars + ' 字，用 ' + v.name + ' 的聲音（' + (PROV[v.prov] || v.prov) + '）分成 ' + n + ' 段念：每段最多 600 字、送一次雲端語音，接著上一段的語氣。') + '</p>';
    if (v.official) {
      html += '<p><b>費用：</b>' + esc('用餘溫官方語音，每段算一句、扣 ' + rc + ' 虹幣（' + (seen && seen.rc ? '上一句的價格' : '官方預設') + '），這個故事最多約 ' + (n * rc) + ' 虹幣，以錢包明細為準。') + '</p>' +
        '<p><b>今天剩的字數：</b>' + esc(seen ? '官方語音每天最多 ' + DAY_CHARS + ' 字（官方預設），念完上一句時還剩 ' + seen.left + ' 字。' + (chars > seen.left ? '這個故事比剩下的多，念到一半可能會停，之後改用系統朗讀。' : '') : '官方語音每天最多 ' + DAY_CHARS + ' 字（官方預設）；今天還剩多少，要念過一句官方語音之後這裡才知道。') + '</p>';
    } else html += '<p><b>費用：</b>' + esc('用你自己填的 ' + (PROV[v.prov] || v.prov) + ' 金鑰，由那家服務商照它的價格計費（約 ' + chars + ' 字、' + n + ' 次請求），不扣餘溫的虹幣。') + '</p>';
    html += '<p class="an-hint">念的是 AI 依角色資料寫的故事，不是 TA 本人說的。沒做成的那一段改用系統朗讀（免費），之後的段落也不再送雲端語音。睡眠定時到了、離開電台、切到別的畫面都會停，不再送新的請求。</p></div>' +
      '<div class="an-fm-cbtns"><button type="button" class="an-btn wide an-lv-b" data-cost="voice">知道費用了，用 TA 的聲音念</button>' +
      '<button type="button" class="an-btn ghost wide an-lv-b" data-cost="system">改用系統朗讀（免費）</button><button type="button" class="an-btn ghost wide an-lv-b" data-cost="text">只看文字</button></div>';
    var b = AN.panel({ title: '用 ' + v.name + ' 的聲音念故事', key: 'fm-cost', body: html });
    b.addEventListener('click', function (e) {
      var x = e.target.closest('[data-cost]');
      if (!x || c !== cur) return;
      var k = x.getAttribute('data-cost');
      if (k === 'voice') c.costOk[sh.id] = true;
      else { c.voice = k; c.voiceOff = false; setVoicePref(k); c.box.querySelectorAll('[data-voice]').forEach(function (y) { y.setAttribute('aria-pressed', String(y.getAttribute('data-voice') === k)); }); paintAir(c); }
      AN.closeSheet();   // 回到電台頁
      go();
    });
  }

  // ---------- 念故事的一段：外殼的 YWVoiceOut.speakLong（每段最多 600 字、帶上一段 prev；外殼收起這一頁時它自己停） ----------
  function storySpeak(c, g, tok) {
    var VO = topO('YWVoiceOut'), hid = c.st.station.host && c.st.station.host.id, prev = c.i > 0 ? c.show.segs[c.i - 1].text : '';
    if (!VO || typeof VO.speakLong !== 'function' || !hid) { c.voiceNote = '沒有接上餘溫的朗讀，改用系統朗讀（免費）。'; paintPlayer(c); return say(c, clean(g.text), tok); }
    return new Promise(function (ok) {
      var h = c.vo = VO.speakLong({ text: g.text, prev: prev, characterId: hid, owner: window });
      h.done.then(function (r) {
        if (c.vo === h) c.vo = null;
        if (tok !== c.tok) return;   // 停了（暫停、離開、睡眠定時、外殼收起）：不往下
        if (r === 'played') { ok(); return; }
        if (r === 'stopped') return;
        var st = h.status();
        c.voiceOff = true;   // 這個故事接下來不再送雲端語音（不會一直扣費或一直失敗）
        c.voiceNote = st === 204 || st === 404 ? 'TA 還沒有設定雲端聲音，這個故事改用系統朗讀（免費）。' : 'TA 的聲音這一段沒有做成（' + (st ? 'HTTP ' + st : '連不上') + '），這個故事接下來改用系統朗讀（免費）。';
        paintPlayer(c);
        say(c, h.parts.slice(h.at()).join(' ') || clean(g.text), tok).then(ok);
      });
    });
  }

  // ---------- 請 TA 寫一個故事（POST …/fm/story；只在你按的時候寫，一次模型呼叫） ----------
  function paintStory(c) {
    var el = c.box && c.box.querySelector('[data-story]');
    if (!el) return;
    var s = c.st, r = s.station;
    if (!r.open) { el.innerHTML = ''; return; }
    var keep = el.querySelector('#an-fm-theme'), val = keep ? keep.value : '', left = Math.max(0, s.day.cap - s.day.used), nm = nameOf(r.host) || 'TA', busy = c.airCtl && c.airKind === 'story';
    el.innerHTML = '<div class="an-card an-fm-story"><div class="an-fm-sth">' + svg(I.moon) + '<b>深夜故事</b><span class="an-gen">AI 生成</span></div>' +
      '<p class="an-hint">' + esc('請 ' + nm + ' 寫一個睡前故事給你：AI 依 TA 的角色資料寫的虛構故事，寫好放進下面的節目單，可以重聽、可以刪。') + '</p>' +
      '<div class="an-field"><label for="an-fm-theme">想聽什麼（選填）</label><input id="an-fm-theme" maxlength="40" autocomplete="off" placeholder="例如：下雨的書店、會發光的貓"></div>' +
      '<div class="an-lv-caps an-fm-opts" role="radiogroup" aria-label="故事長度">' + LENS.map(function (o) { return '<button type="button" role="radio" aria-checked="' + (c.len === o[0]) + '" data-len="' + o[0] + '"><b>' + o[1] + '</b><small>' + o[2] + '</small></button>'; }).join('') + '</div>' +
      '<p class="an-hint">' + esc('寫一個故事用 1 次模型，和電台節目共用每天的上限（今天還能 ' + left + ' 次）。念出來另外算：用「TA 的聲音」時，按播放前會先告訴你語音的費用。') + '</p>' +
      '<div class="an-btns"><button type="button" class="an-btn wide an-lv-b" data-a="fm-story"' + (c.airCtl ? ' disabled' + (busy ? ' aria-busy="true"' : '') : '') + '>' + svg(I.moon) + (busy ? '正在寫故事…' : '請 TA 寫一個故事') + '</button></div></div>';
    el.querySelector('#an-fm-theme').value = val;
    el.querySelector('[role=radiogroup]').addEventListener('click', function (e) {
      var x = e.target.closest('[data-len]');
      if (!x) return;
      c.len = x.getAttribute('data-len');
      el.querySelectorAll('[data-len]').forEach(function (y) { y.setAttribute('aria-checked', String(y === x)); });
    });
  }
  function writeStory(force) {
    var c = cur;
    if (!c || c.airCtl || !c.st.station.open) return;
    var th = c.box.querySelector('#an-fm-theme'), text = th ? th.value.trim() : '';
    c.airCtl = typeof AbortController === 'function' ? new AbortController() : { signal: undefined, abort: function () {} };
    c.airKind = 'story'; c.lastKind = 'story'; c.note = null;
    var ctl = c.airCtl;
    paintNote(c); paintAir(c); paintStory(c);
    AN.api('/api/an/rooms/' + encodeURIComponent(c.id) + '/fm/story', { theme: text, len: c.len, force: !!force }, 'POST', ctl.signal).then(function (r) {
      if (c !== cur || c.airCtl !== ctl) return;
      c.airCtl = null; c.airKind = '';
      if (r.help) AN.help(r.help);
      if (r.made && r.show) {
        var t2 = c.box.querySelector('#an-fm-theme'); if (t2) t2.value = '';
        c.st.shows.unshift(r.show); c.st.count = (c.st.count || 0) + 1;
        c.st.day = r.day; c.st.notice = null; c.st.why = '';
        AN.toast('故事寫好了：「' + r.show.title + '」');
        if (!c.playing) { halt(c); c.show = r.show; c.i = 0; c.phase = ''; c.song = null; c.voiceNote = ''; c.voiceOff = false; c.slept = false; }   // 放進播放器，按播放才念（不自己出聲）
        paintShows(c); paintBar(c); paintAir(c); paintStory(c); paintNote(c); paintPlayer(c);
        var p = c.box.querySelector('[data-player]'); if (p && p.scrollIntoView) try { p.scrollIntoView({ block: 'nearest', behavior: AN.reduce() ? 'auto' : 'smooth' }); } catch (e) { /* 略過 */ }
        return;
      }
      c.note = r.why === 'cancelled' ? null : r.notice;
      if (r.day) c.st.day = r.day;
      paintAir(c); paintStory(c); paintNote(c); paintBar(c);
    }).catch(function (e) {
      if (e && e.name === 'AbortError') return;
      if (c !== cur || c.airCtl !== ctl) return;
      c.airCtl = null; c.airKind = '';
      c.note = { kind: 'net', title: '這個故事沒有寫成', text: AN.why(e), acts: e && e.status === 409 ? [] : ['retry'] };
      paintAir(c); paintStory(c); paintNote(c);
      if (e && e.status === 409) loadStatus(c, true).catch(function () { /* 略過 */ });
    });
  }
  AN.on('fm-story', function () { writeStory(false); });

  AN.fm = { open: openStation, stopAll: stopAll, sub: SUB, T: T, state: function () {
    var c = cur;
    return c ? { id: c.id, show: c.show ? c.show.id : null, i: c.i, phase: c.phase, playing: c.playing, timer: !!c.timer, busy: !!c.ctl, airing: !!c.airCtl, song: c.song ? c.song.state : '',
      kind: c.show ? c.show.kind || 'radio' : '', vo: !!c.vo, sleep: c.sleep ? c.sleep.mode : '', sleepAt: c.sleep ? c.sleep.at : 0, sleepT: !!c.sleepT, bg: c.bg || '', bgOn: c.bgOn || '', slept: !!c.slept } : null;
  } };
})();
