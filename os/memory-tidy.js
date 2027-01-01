/* 餘溫・記憶館 — 「記憶管理」裡的「整理」（2026-12-12）
 * AI 先看過這位角色的記憶，列出建議；你一條一條勾選要不要，按「確定」才真的改。沒按確定什麼都不會動。
 * 五類：換標籤、補上常用的關鍵詞、整理成檔案（零散的整理成一份）、合併同一件事的脈絡、把舊的「還沒解決」改回已解決。
 * 沒接 AI（示範模式）時，用固定規則找建議（同樣的記憶永遠得到同樣的建議）。
 * 後端：POST /api/characters/:id/memories/tidy → { mock, planId, items }；POST …/tidy/apply { planId, accept }（yw-memory-routes.mjs 的 ywTidy*）。
 * 記憶內容都是玩家或 AI 寫的文字，一律經過 esc 才放進畫面。
 */
(function () {
  'use strict';
  var MM = window.MM; if (!MM || !MM.VIEWS) return;
  var S = MM.S, esc = MM.esc, toast = MM.toast;

  var CAT = [
    { k: 'tag', zh: '換標籤', note: '標籤放錯的，改成比較對的那一類' },
    { k: 'keys', zh: '補上常用的關鍵詞', note: '加上平常會怎麼說，聊到時比較想得起來' },
    { k: 'file', zh: '整理成檔案', note: '同一個主題的零散小事，整理成一份' },
    { k: 'merge', zh: '合併同一件事的脈絡', note: '同一件事的前後經過，合成一條' },
    { k: 'resolve', zh: '改回已解決', note: '舊的「還沒解決」其實已經有結果了' }
  ];
  var ui = { plan: null, pick: {}, busy: false };

  function section() {
    var name = esc(S.ch ? S.ch.name : 'TA');
    return '<section class="mm-panel mt-panel" id="mtidy" aria-label="整理記憶"><h3>整理</h3>' +
      '<div class="mm-line mt-line"><span class="tx">整理 ' + name + ' 的記憶<small>' + (S.mock ? '還沒接 AI：先用固定規則列出示範建議。' : 'AI 先看過一遍，列出建議。') + '你一條一條勾選，按「確定」才會真的改。</small></span>' +
      '<button class="mm-btn sm pri" data-mt="start">整理</button></div></section>';
  }
  var base = MM.VIEWS.control;
  MM.VIEWS.control = function () {
    var h = base.apply(this, arguments), mark = '<section class="mm-panel"><h3>記憶權限</h3>';
    return h.indexOf(mark) >= 0 ? h.replace(mark, section() + mark) : h + section();
  };

  function refLine(r) { return '<li><em>' + esc(r.kind) + '</em><span>' + esc(r.text) + '</span></li>'; }
  function itemHTML(it) {
    var on = ui.pick[it.id] !== false, head = '';
    if (it.type === 'tag') head = '標籤「' + esc(it.from || '') + '」改成「' + esc(it.toName || it.to) + '」';
    else if (it.type === 'keys') head = '補上：' + it.keys.map(function (k) { return '<i class="mt-kw">' + esc(k) + '</i>'; }).join('');
    else if (it.type === 'file') head = '整理成一份「' + esc(it.title || '檔案') + '」';
    else if (it.type === 'merge') head = '把 ' + it.refs.length + ' 條合成一條';
    else head = '改回已解決';
    var after = (it.type === 'file' || it.type === 'merge') ? '<p class="mt-new"><b>變成</b>' + esc(it.content) + (it.state ? '<small>現在：' + esc(it.state) + '</small>' : '') + '</p>' : '';
    return '<label class="mt-it' + (on ? ' on' : '') + '"><input type="checkbox" data-mt="pick" data-id="' + esc(it.id) + '"' + (on ? ' checked' : '') + '>' +
      '<span class="mt-box" aria-hidden="true"></span><span class="mt-body"><b class="mt-h">' + head + '</b>' +
      '<ul class="mt-refs">' + it.refs.map(refLine).join('') + '</ul>' + after + (it.why ? '<small class="mt-why">' + esc(it.why) + '</small>' : '') + '</span></label>';
  }
  function chosen() { return ui.plan ? ui.plan.items.filter(function (it) { return ui.pick[it.id] !== false; }) : []; }
  function paintFoot() {
    var b = document.querySelector('[data-mt="apply"]'); if (!b) return;
    var n = chosen().length;
    b.disabled = !n || ui.busy; b.textContent = ui.busy ? '整理中…' : n ? '確定（改 ' + n + ' 條）' : '一條都沒選';
  }
  function sheetHTML() {
    var P = ui.plan, name = esc(S.ch ? S.ch.name : 'TA');
    var h = '<p class="mm-st">整理 ' + name + ' 的記憶</p>';
    if (P.mock) h += '<p class="mt-demo">示範建議：還沒接 AI，這些是用固定規則找出來的。接上 AI 之後會由 AI 查看這位角色最多 80 段可整理的記憶與 30 個待辦事項。</p>';
    if (!P.items.length) return h + '<p class="mt-none">看過一遍了，現在沒有需要整理的地方。</p><div class="mm-sfoot"><button class="mm-btn pri" data-m="close">好</button></div>';
    h += '<p class="mt-lead">勾選的會照著改，取消勾選就是略過。沒按「確定」之前什麼都不會動。</p>';
    CAT.forEach(function (c) {
      var list = P.items.filter(function (it) { return it.type === c.k; });
      if (!list.length) return;
      h += '<section class="mt-cat" aria-label="' + esc(c.zh) + '"><h4>' + esc(c.zh) + '<span>' + list.length + '</span></h4><p class="mt-cn">' + esc(c.note) + '</p>' + list.map(itemHTML).join('') + '</section>';
    });
    return h + '<div class="mm-sfoot mt-foot"><button class="mm-btn" data-mt="skip">先不要</button><button class="mm-btn pri" data-mt="apply">確定</button></div>';
  }
  function start(b) {
    const cid=S.cid, owner=window.WOS.draftOwner();
    if (ui.busy || !cid || S.revoked || S.owner!==owner || window.WOS.isCurrentProfile?.()===false) return;
    MM.openSheet('<p class="mm-st">整理 ' + esc(S.ch ? S.ch.name : 'TA') + ' 的記憶</p><div class="mt-wait" role="status"><span class="mm-think"><i></i><i></i><i></i></span><p>' + (S.mock ? '正在用固定規則找…' : '正在檢視可整理的記憶…') + '</p></div><div class="mm-sfoot"><button type="button" class="mm-btn" data-m="close">停止整理</button></div>', '整理記憶');
    const ctx=MM.ctx(), controller=new AbortController();
    const job=ui={plan:null,pick:{},busy:true};
    if (b) b.disabled=true;
    function release() {
      if (b) b.disabled=false;
      job.busy=false;
      ctx.dispose=null;
    }
    ctx.dispose=()=>{
      release();
      controller.abort();
    };
    function ready(){
      if (ui!==job || controller.signal.aborted) return false;
      release();
      if (ctx===MM.ctx() && S.cid===cid && !S.revoked && S.owner===owner &&
          window.WOS.draftOwner()===owner && window.WOS.isCurrentProfile?.()!==false) return true;
      controller.abort();
      return false;
    }
    MM.api('/api/characters/' + encodeURIComponent(cid) + '/memories/tidy', { body: {}, signal:controller.signal }).then(function (r) {
      if (!ready()) return;
      let html;
      try {
        if (!r || !r.planId || !Array.isArray(r.items)) throw new Error('invalid proposal');
        job.plan=r;
        html=sheetHTML();
      } catch {
        job.plan=null;
        fail(new Error('無法讀取整理建議，沒有更改任何記憶。'));
        return;
      }
      MM.openSheet(html, '整理記憶');
      const review=MM.ctx();
      review.plan=r;
      review.dispose=()=>{
        controller.abort();
        job.plan=null;
        job.pick={};
        job.busy=false;
      };
      paintFoot();
    }, function (e) {
      if (ready()) fail(e);
    });
    function fail(e) {
      controller.abort();
      MM.openSheet('<p class="mm-st">整理記憶</p><p class="mt-none">' + esc(e && e.message ? e.message : '沒辦法整理') + '</p><div class="mm-sfoot"><button class="mm-btn" data-m="close">關閉</button><button class="mm-btn pri" data-mt="start">再試一次</button></div>', '整理記憶');
    }
  }
  function apply() {
    var job=ui, P = job.plan, acc = chosen().map(function (it) { return it.id; });
    var ctx=MM.ctx(), cid=S.cid, owner=window.WOS.draftOwner();
    var valid=()=>MM.ctx()===ctx && cid===S.cid && S.owner===owner && !S.revoked &&
      window.WOS.draftOwner()===owner && window.WOS.isCurrentProfile?.()!==false;
    if (!P || !acc.length || ui.busy || ctx.plan!==P || !valid()) return;
    ui.busy = ctx.pending = true; paintFoot();
    MM.api('/api/characters/' + encodeURIComponent(S.cid) + '/memories/tidy/apply', { body: { planId: P.planId, accept: acc } }).then(function (r) {
      job.busy=ctx.pending=false; job.plan = null;
      if (!valid()) return;
      var expiry=MM.transferExpiry(r?.replacements);
      MM.closeSheet();
      var n = (r && r.done) || 0, sk = (r && r.skipped && r.skipped.length) || 0;
      toast('已更新 ' + n + ' 條' + (sk ? '，未套用 ' + sk + ' 條，請重新核對' : '') + (expiry ? '' : '，請檢查保存期限'),3200);
      MM.reload();
    }, function (e) { job.busy=ctx.pending=false; if (!valid()) return; paintFoot(); toast(e && e.message ? e.message : '沒有整理成功'); });
  }
  window.addEventListener('pagehide',()=>{
    if (ui.busy && !MM.ctx().pending && MM.ctx().dispose) MM.closeSheet(true);
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-mt]'); if (!b || b.disabled) return;
    var k = b.getAttribute('data-mt');
    if (k === 'start') start(b.tagName === 'BUTTON' ? b : null);
    else if (k === 'apply') apply();
    else if (k === 'skip' && !ui.busy) { ui.plan = null; MM.closeSheet(); toast('先不整理，什麼都沒改'); }
  });
  document.addEventListener('change', function (e) {
    var t = e.target; if (!t || t.getAttribute('data-mt') !== 'pick') return;
    ui.pick[t.getAttribute('data-id')] = !!t.checked;
    var l = t.closest('.mt-it'); if (l) l.classList.toggle('on', !!t.checked);
    paintFoot();
  });
})();
