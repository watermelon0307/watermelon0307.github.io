/* 聊天室：記憶檔案的確認卡（VI2、VI8）
   TA 想把一件事寫進「關於你」的檔案，或你說了「記住這件事」時，後端（yw-memfile.js）在聊天裡放一張卡。
   三個按鈕：記下來／改一下／不要。沒按就沒有寫進去；按過的狀態存在那則訊息裡，重開還在，重按不會多寫一份。
   後端：POST /api/memfile/card/:訊息編號 { act:'save'|'no', edit?, force? }。
   模板欄位在 Main.dc.html 的 m.xMf 區塊；樣式在 chat-memfile.css；抽屜用 chat-menu.js 那一套（inst.__xmApi）。
   玩家的文字一律由模板或 esc 放進畫面。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || !W.adapt || window.__xmfChat) return;
  window.__xmfChat = true;
  var TAB = { you: '關於你', mind: '最近掛心', past: '以前的事' };
  var LEVEL = { always: '每次都帶', topic: '相關才帶', asked: '問到才帶' };

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__xmf) return;
    var root = W.root();
    if (!root || !W.live) return;
    inst.__xmf = true;
    var busy = {}, fail = {};

    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else if (W.toast) W.toast(t); }
    function refresh() { try { inst.setState({}); } catch (e) { /* 略過 */ } }
    function thread(who) { return (inst.state.threads && inst.state.threads[who]) || []; }
    function nameOf(who) { var c = inst.__live && inst.__live.charOf && inst.__live.charOf[who]; return (c && c.name) || 'TA'; }
    function find(who, id) { return thread(who).filter(function (m) { return m.xk === 'memfile' && String(m.id) === String(id); })[0] || null; }
    function key(m) { return String(m.sid || m.id); }

    function paint(vm, m, who) {
      var a = m.mf || {}, k = key(m), st = a.st || 'open', open = st === 'open', b = busy[k], up = a.op === 'update', nm = nameOf(who);
      var head = !open ? { saved: '已經記下來', no: '沒有記', gone: '這一條已經清掉了' }[st] || '' : a.why ? '要記住這件事嗎？' : up ? nm + ' 想更新一條記憶' : nm + ' 想記住這件事';
      Object.assign(vm, {
        isSys: false, xMf: true, xid: String(m.id), mfCls: 'xmf-' + st + (b ? ' xmf-busy' : ''), mfT: head,
        mfWhyOn: open && (a.why === 'call' || a.why === 'said'), mfWhy: a.why === 'call' ? '通話裡你說要記住的' : '這段聊天設成不寫進記憶，按了只會記下這一件',
        mfOldOn: open && up && !!a.before, mfOld: a.before || '',
        mfTxOn: st !== 'gone', mfName: a.name || '', mfNameOn: !!a.name, mfTx: a.content || '',
        mfTags: [TAB[a.tab] || TAB.you, LEVEL[a.level] || LEVEL.topic].concat(a.aliases && a.aliases.length ? ['也叫 ' + a.aliases.join('、')] : []).map(function (t) { return { t: t }; }),
        mfTagOn: st === 'open' || st === 'saved',
        mfErrOn: !!fail[k], mfErr: fail[k] || '',
        mfOpen: open, mfSaveT: b ? '正在記…' : '記下來', mfOff: b ? 'true' : 'false',
        mfSeeOn: st === 'saved', mfNoteOn: open, mfNote: up ? '還沒改。按「記下來」會換掉原本的寫法，誰看得到不變。' : '還沒寫進去。按「記下來」後只有 ' + nm + ' 看得到。',
        mfAria: head + '：' + (a.content || '')
      });
    }
    var prev = inst.renderVals;
    inst.renderVals = function () {
      var v = prev.apply(this, arguments);
      try {
        var who = inst.state.who, list = thread(who);
        if (v && Array.isArray(v.msgs)) v.msgs.forEach(function (vm, i) { var m = list[i]; if (vm && m && m.xk === 'memfile') paint(vm, m, who); });
      } catch (e) { console.warn('[chat-memfile]', e); }
      return v;
    };

    // 後端回來的卡是準的：直接換上，事件晚到也不會閃
    function put(who, sid, act) {
      if (!act) { refresh(); return; }
      var th = Object.assign({}, inst.state.threads);
      th[who] = (th[who] || []).map(function (x) { return x.sid === sid ? Object.assign({}, x, { mf: act }) : x; });
      inst.setState({ threads: th });
    }
    function send(who, m, body, after) {
      var k = key(m);
      if (busy[k]) return;
      if (!m.sid) { flash('這張卡還沒存好，等一下再試'); return; }
      busy[k] = body.act; delete fail[k]; refresh();
      W.api('/api/memfile/card/' + encodeURIComponent(m.sid), { body: body }).then(function (r) {
        delete busy[k];
        put(who, m.sid, r && r.card && r.card.meta && r.card.meta.action);
        if (after) after(null);
      }, function (er) {
        delete busy[k];
        var d = er && er.data && typeof er.data === 'object' ? er.data : {};
        if (d.code === 'MEMFILE_STALE' && d.entry && !d.entry.deletedAt) { refresh(); clash(who, m, body, d.entry); return; }
        // 改好了但還沒存進裝置：卡片維持沒按完的樣子，照實說，再按一次會接著存
        fail[k] = '沒有完成：' + ((er && er.message) || '連線失敗');
        if (d.code !== 'MEMFILE_SAVE' && d.card && d.card.meta) put(who, m.sid, d.card.meta.action); else refresh();
        if (after) after(er);
      });
    }
    // 那一條你後來自己改過：兩個版本放在一起讓你選，不直接蓋掉
    function clash(who, m, body, cur) {
      var X = inst.__xmApi; if (!X) { flash('那一條你後來改過了，請到記憶檔案看一下'); return; }
      var next = (body.edit && body.edit.content) || m.mf.content;
      X.openSheet('<div class="xm-peek"><b>這一條你後來改過</b><p>要換成新的說法，還是留著現在的？換掉之後，原本的還在這一條的紀錄裡。</p></div>' +
        '<div class="xm-sec">現在的</div><p class="xmf-q">' + X.esc(cur.content) + '</p><div class="xm-sec">要換成</div><p class="xmf-q">' + X.esc(next) + '</p>' +
        '<div class="xm-row"><button type="button" class="xm-btn" data-xm="close" data-first>留著現在的</button><button type="button" class="xm-btn p" data-xm="put">換成新的</button></div>',
        '這一條你後來改過', function (k) { if (k === 'put') { X.closeSheet(); send(who, m, Object.assign({}, body, { force: true })); } });
    }
    function chips(name, map, cur) {
      return '<div class="xm-chips" role="group">' + Object.keys(map).map(function (k) { return '<button type="button" class="xm-chip" data-xm="set" data-k="' + name + '" data-v="' + k + '" aria-pressed="' + (k === cur) + '">' + map[k] + '</button>'; }).join('') + '</div>';
    }
    function editor(who, m) {
      var X = inst.__xmApi, a = m.mf || {}; if (!X) { flash('還在載入，等一下再按'); return; }
      var d = { tab: TAB[a.tab] ? a.tab : 'you', level: LEVEL[a.level] ? a.level : 'topic' }, run = false;
      var el = X.openSheet('<div class="xm-peek"><b>改一下再記</b><p>按「記下來」才會寫進檔案，' + (a.op === 'update' ? '誰看得到不變' : '只有 ' + X.esc(nameOf(who)) + ' 看得到') + '。要改給誰看，到記憶檔案裡選。</p></div>' +
        '<label class="xm-fld"><span>要記的事</span><textarea class="xm-ta xmf-ta" data-in="content" rows="3" maxlength="300">' + X.esc(a.content || '') + '</textarea></label>' +
        '<label class="xm-fld"><span>主題（可以不填）</span><input data-in="name" maxlength="24" placeholder="例如：小狗、面試" value="' + X.esc(a.name || '') + '"></label>' +
        '<label class="xm-fld"><span>其他叫法（用、分開）</span><input data-in="aliases" maxlength="160" placeholder="例如：豆豆、那隻柴犬" value="' + X.esc((a.aliases || []).join('、')) + '"></label>' +
        '<div class="xm-sec">放在哪一頁</div>' + chips('tab', TAB, d.tab) + '<div class="xm-sec">什麼時候帶給 TA</div>' + chips('level', LEVEL, d.level) +
        '<p class="xmf-er" role="alert" hidden></p>' +
        '<div class="xm-row"><button type="button" class="xm-btn" data-xm="close">先不要改</button><button type="button" class="xm-btn p" data-xm="ok">記下來</button></div>',
        '改一下再記', function (k, b) {
          if (k === 'set') {
            var n = b.getAttribute('data-k'); d[n] = b.getAttribute('data-v');
            el.querySelectorAll('[data-k="' + n + '"]').forEach(function (c) { c.setAttribute('aria-pressed', String(c === b)); });
            return;
          }
          if (k !== 'ok' || run) return;
          var get = function (n2) { return String(el.querySelector('[data-in="' + n2 + '"]').value || '').trim(); }, er = el.querySelector('.xmf-er');
          if (!get('content')) { er.textContent = '寫一句要記的事'; er.hidden = false; el.querySelector('[data-in="content"]').focus(); return; }
          run = true; b.textContent = '正在記…'; er.hidden = true;
          send(who, m, { act: 'save', edit: { tab: d.tab, level: d.level, name: get('name'), content: get('content'), aliases: get('aliases').split(/[、,，|\n]/).map(function (t) { return t.trim(); }).filter(Boolean) } }, function (err) {
            run = false;
            if (!el.isConnected) return;
            if (!err) { X.closeSheet(); return; }
            b.textContent = '記下來'; er.textContent = '沒有記成：' + err.message; er.hidden = false;
          });
        });
    }
    root.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-xmf]');
      if (!b || !root.contains(b)) return;
      if (inst.__xops && inst.__xops.multiOn && inst.__xops.multiOn()) return;   // 多選中：點什麼都只是勾選
      e.preventDefault(); e.stopPropagation();
      var who = inst.state.who, m = find(who, b.getAttribute('data-xid')), k = b.getAttribute('data-xmf');
      if (!m) return;
      if (k === 'see') { W.go('MemFile.html' + (m.mf && m.mf.entryId ? '#e=' + encodeURIComponent(m.mf.entryId) : '')); return; }
      if (busy[key(m)]) return;
      if (k === 'edit') editor(who, m);
      else if (k === 'save' || k === 'no') send(who, m, { act: k });
    }, true);
  });
})();
