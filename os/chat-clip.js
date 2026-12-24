/* 聊天室：TA 想拍一段影片的確認卡（IV9）
   TA 提議 → 這裡放一張卡 → 你按「開始拍」才送出；拍好了，影片會像 TA 傳來的一則訊息。
   後端：POST /api/clip/:訊息編號 { act:'go'|'no'|'look' }（yw-clip.js）；狀態存在那則訊息裡，重開還在。
   模板在 Main.dc.html 的 m.xCl 區塊，樣式共用 chat-memfile.css。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || !W.adapt || window.__xclChat) return;
  window.__xclChat = true;
  var WHY = {
    key: '金鑰不能用了', account: '智譜的帳號要先處理一下', closed: '這項服務現在用不了', busy: '現在排隊的人多，等一下再拍',
    content: '這個畫面智譜不給拍', net: '不確定有沒有送到', other: '智譜沒有拍成'
  };
  var FIX = { key: 1, account: 1, closed: 1 };

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__xcl) return;
    var root = W.root();
    if (!root || !W.live) return;
    inst.__xcl = true;
    var busy = {}, fail = {};
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else if (W.toast) W.toast(t); }
    function refresh() { try { inst.setState({}); } catch (e) { /* 略過 */ } }
    function thread(who) { return (inst.state.threads && inst.state.threads[who]) || []; }
    function nameOf(who) { var c = inst.__live && inst.__live.charOf && inst.__live.charOf[who]; return (c && c.name) || 'TA'; }
    function key(m) { return String(m.sid || m.id); }

    function paint(vm, m, who, t) {
      var a = m.clip || {}, k = key(m), st = a.st || 'ask', nm = nameOf(who), b = busy[k];
      var btn = !b && fail[k] && fail[k].setup || st === 'fail' && FIX[a.why] ? [['set', '去設定', 1], ['go', '再拍一次']]
        : { ask: [['go', b ? '送出中…' : '開始拍', 1], ['no', '不用了']], fail: a.why === 'content' ? [] : [['go', '再拍一次', 1]], lost: [['go', '再拍一次', 1]], slow: [['look', '再看一次', 1]], done: a.url ? [['open', '打開影片', 1]] : [] }[st] || [];
      var head = { ask: nm + ' 想拍一段影片給你', sent: nm + ' 正在拍', slow: '等了很久還沒好', done: a.url ? '拍好了' : nm + ' 拍好了', fail: '沒有拍成', lost: '沒有拍成', no: '這次不拍', old: '沒有拍' }[st] || '';
      var note = { ask: '免費。按了才會把這句話送到智譜。', sent: '要等幾分鐘，可以先做別的。', done: a.url ? '存不進這台裝置。連結會過期，要留就先存下來。' : '' }[st] || '';
      var er = fail[k] ? fail[k].t : st === 'fail' || st === 'lost' ? WHY[a.why] || WHY.other : '';
      Object.assign(vm, {
        isSys: false, xCl: true, xid: String(m.id), clCls: (st === 'no' || st === 'old' || st === 'done' && !a.url ? 'xmf-no' : 'xmf-' + st) + (b ? ' xmf-busy' : ''),
        clT: head, clTx: a.desc || '', clErrOn: !!er, clErr: er, clNoteOn: !!note, clNote: note, clOff: b ? 'true' : 'false', clActOn: btn.length > 0,
        clBtns: btn.map(function (x) { return { k: x[0], t: x[1], cls: x[2] ? 'p' : '', bg: x[2] ? t.sendBg : t.quoteBg, ink: x[2] ? t.sendInk : t.theirsText }; }),
        clAria: head + '：' + (a.desc || '')
      });
    }
    var prev = inst.renderVals;
    inst.renderVals = function () {
      var v = prev.apply(this, arguments);
      try {
        var who = inst.state.who, list = thread(who);
        if (v && Array.isArray(v.msgs)) v.msgs.forEach(function (vm, i) { var m = list[i]; if (vm && m && m.xk === 'clip') paint(vm, m, who, v.t || {}); });
      } catch (e) { console.warn('[chat-clip]', e); }
      return v;
    };

    function put(who, sid, act) {
      if (!act) { refresh(); return; }
      var th = Object.assign({}, inst.state.threads);
      th[who] = (th[who] || []).map(function (x) { return x.sid === sid ? Object.assign({}, x, { clip: act }) : x; });
      inst.setState({ threads: th });
    }
    function send(who, m, act) {
      var k = key(m);
      if (busy[k]) return;
      if (!m.sid) { flash('這張卡還沒存好，等一下再試'); return; }
      busy[k] = act; delete fail[k]; refresh();
      W.api('/api/clip/' + encodeURIComponent(m.sid), { body: { act: act } }).then(function (r) {
        delete busy[k]; put(who, m.sid, r && r.card && r.card.meta && r.card.meta.action);
      }, function (er) {
        delete busy[k];
        var d = er && er.data && typeof er.data === 'object' ? er.data : {}, c = d.card && d.card.meta && d.card.meta.action;
        fail[k] = { t: (er && er.message) || '連線失敗，沒有送出', setup: d.code === 'CLIP_SETUP' };
        if (c && c.st !== (m.clip || {}).st) delete fail[k];   // 別的畫面已經按過了：照最新的樣子
        put(who, m.sid, c);
      });
    }
    root.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-xcl]');
      if (!b || !root.contains(b)) return;
      if (inst.__xops && inst.__xops.multiOn && inst.__xops.multiOn()) return;
      e.preventDefault(); e.stopPropagation();
      var who = inst.state.who, id = b.getAttribute('data-xid'), k = b.getAttribute('data-xcl');
      var m = thread(who).filter(function (x) { return x.xk === 'clip' && String(x.id) === id; })[0];
      if (!m) return;
      if (k === 'set') W.go('AI.html#clips');
      else if (k === 'open') { if (/^https:\/\//i.test((m.clip || {}).url || '')) window.open(m.clip.url, '_blank', 'noopener,noreferrer'); }
      else send(who, m, k);
    }, true);
  });
})();
