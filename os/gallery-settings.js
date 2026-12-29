/* 心象美術館 — 展館設定 SETTINGS（PART 02、15、16、13、06.4）
 *   · 數值樣式（六種）、畫質與效能（高畫質／標準／節能／靜態＋自動調節）、聲音（環境音與互動音，分別調整、靜音）
 *   · 無障礙：減少動態效果、關閉音效、關閉震動、高對比文字、字體放大、完整文字數值模式
 *   · 情緒引擎：更新模式（即時／節能／靜態）、這位角色的性格與數值怎麼來
 *   · 資料管理：快照筆數與佔用、匯出 JSON、清除某角色的歷史、清空收藏（都要確認）
 *   · 展館選擇頁：用目前角色的狀態拍的封面＋動態預覽、材質、風格、操作方式、效能需求
 * 掛法：IGX.over.settings / IGX.over.halls 接管 gallery.js 的同名頁面；IGX.hook.* 接管按鈕。只改呈現，不改數值。
 */
(function () {
  'use strict';
  var IGX = window.IGX, WS = window.WarmthState;
  if (!IGX || !WS) return;
  var esc = IGX.esc, S = IGX.S, root = document.getElementById('igroot'), toast = IGX.toast;
  (function () { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'gallery-studio.css'; document.head.appendChild(l); })();

  // ---------- 無障礙設定 ----------
  var A_KEY = 'warmth.gallery.a11y';
  var A = { reduce: false, soundOff: false, vibrateOff: false, contrast: false, font: 0, textMode: false };
  try { var sv = JSON.parse(localStorage.getItem(A_KEY) || '{}') || {}; Object.keys(A).forEach(function (k) { if (sv[k] !== undefined) A[k] = sv[k]; }); } catch (e) { /* 略過 */ }
  function aSave() { try { localStorage.setItem(A_KEY, JSON.stringify(A)); } catch (e) { /* 略過 */ } }
  function applyA() {
    root.classList.toggle('a11y-reduce', !!A.reduce || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches));
    root.classList.toggle('a11y-hc', !!A.contrast);
    root.classList.toggle('a11y-f1', A.font === 1); root.classList.toggle('a11y-f2', A.font === 2);
    root.classList.toggle('a11y-text', !!A.textMode);
    var au = window.IGAudio;
    if (au) { if (A.soundOff) { au.set({ muted: true }); if (au.get().on) au.enable(false); } }
    paintSr();
  }
  // 螢幕閱讀器與「完整文字數值模式」：用一段文字說清楚這件作品現在的樣子（不只靠顏色）
  var sr = document.createElement('div'); sr.className = 'ig-sr'; sr.setAttribute('role', 'status'); sr.setAttribute('aria-live', 'polite'); root.appendChild(sr);
  function paintSr() {
    if (!S.snap) {
      sr.textContent = '';
      document.getElementById('igstage')?.removeAttribute('aria-label');
      return;
    }
    var D = IGX.DEFS, v = S.snap.values, idx = v.map(function (x, i) { return i; }).filter(function (i) { return i < 21; }).sort(function (a, b) { return v[b] - v[a]; }).slice(0, 3);
    sr.textContent = (S.ch && !S.hideName ? S.ch.name + '的' : '') + IGX.HBY[S.hall].zh + '。最突出的是：' + idx.map(function (i) { return D[i].zh + WS.band(v[i]); }).join('、') + '。愉悅度' + WS.band(v[21]) + '，喚醒度' + WS.band(v[22]) + '，穩定度' + WS.band(v[23]) + '。角色模擬參數，不是心理診斷。';
    var st = document.getElementById('igstage'); if (st) st.setAttribute('aria-label', sr.textContent);
  }
  IGX.hook.painted = paintSr;
  // 震動回饋（短、輕）：只在使用者主動點選時，且沒有關閉
  window.addEventListener('ig3d-evt', function (e) {
    var d = e && e.detail; if (!d || A.vibrateOff || !navigator.vibrate) return;
    if (d.type === 'tap') navigator.vibrate(8); else if (d.type === 'long') navigator.vibrate([12, 30, 12]);
  });
  IGX.A11Y = A; IGX.a11yApply = applyA;

  // ---------- 舞台右上角的聲音鍵 ----------
  var stage = document.getElementById('igstage'), snd = document.createElement('button');
  snd.className = 'ig-snd'; snd.setAttribute('data-g', 'snd'); snd.type = 'button';
  snd.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><g class="on"><path d="M15.5 9a4 4 0 0 1 0 6"/><path d="M18 6.5a7.5 7.5 0 0 1 0 11"/></g><path class="off" d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';
  root.appendChild(snd);
  function paintSnd() {
    var au = window.IGAudio, on = !!(au && au.get().on && !au.get().muted);
    snd.classList.toggle('on', on); snd.setAttribute('aria-pressed', on); snd.setAttribute('aria-label', on ? '關閉聲音' : '開啟聲音（預設是關的）');
    snd.hidden = !au || !au.supported() || A.soundOff;
  }
  if (window.IGAudio) window.IGAudio.onChange(paintSnd);
  IGX.hook.snd = function () {
    var au = window.IGAudio; if (!au) return;
    if (A.soundOff) { toast('音效已在設定裡關閉'); return; }
    if (au.get().muted) au.set({ muted: false });
    var on = au.enable(!au.get().on); paintSnd();
    toast(on ? '聲音開啟：每座展館有自己的環境音；再按一次關閉' : '聲音關閉');
    if (on) au.play(S.hall, 'tap', 3);
  };
  paintSnd();

  // ---------- 小零件 ----------
  function sw(on, act, v, label) { return '<button class="igs-row" data-g="' + act + '"' + (v != null ? ' data-v="' + v + '"' : '') + ' role="switch" aria-checked="' + !!on + '"><span>' + esc(label) + '</span><i class="igs-sw' + (on ? ' on' : '') + '" aria-hidden="true"></i></button>'; }
  function rng(k, label, val) { return '<label class="igs-rg"><span>' + esc(label) + '<em>' + Math.round(val * 100) + '</em></span><input type="range" min="0" max="100" value="' + Math.round(val * 100) + '" data-r="' + k + '" aria-label="' + esc(label) + '"></label>'; }
  function chips(act, cur, items) { return '<div class="ig-row" data-wk-capsule="igs-' + act + '" data-wk-capsule-on="#igroot[data-hall=midnight] .on" style="margin-top:8px">' + items.map(function (it) { return '<button class="ig-chip' + (cur === it[0] ? ' on' : '') + '" data-g="' + act + '" data-v="' + it[0] + '" aria-pressed="' + (cur === it[0]) + '">' + esc(it[1]) + '</button>'; }).join('') + '</div>'; }
  function sec(k, zh, body) { return '<section class="igs-sec"><h3>' + zh + '</h3>' + body + '</section>'; }   // k：舊的英文小標，已不顯示

  // ---------- 設定頁 ----------
  var PERF_NOTE = {
    auto: '依裝置與即時幀率自己調：太慢時先降解析度，再減少粒子。',
    high: '完整模型、環境反射、透射材質、高品質陰影與粒子，目標接近 60 FPS。',
    standard: '保留主要材質與動畫，降低粒子數量、反射解析度、陰影品質與像素比。',
    eco: '降低動畫更新頻率（24 FPS）、減少光學效果、像素比 1，省電。',
    static: '只畫一張藝術快照就停下來，不持續執行 3D；要旋轉時請改回其他模式。'
  };
  // Reopening the same settings sheet during an outstanding scan
  // reuses the read; completed results are never cached across visits.
  var statsVersion=0, pendingStats=null;
  function pendingSummary(cid) {
    if (pendingStats && pendingStats.cid===cid) return pendingStats.promise;
    var job={cid:cid};
    job.promise=Promise.all([
      WS.historyStats(cid,0,Date.now()+1),
      IGX.archive ? IGX.archive.count() : Promise.resolve(0)
    ]).finally(function(){if(pendingStats===job)pendingStats=null;});
    pendingStats=job;
    return job.promise;
  }
  function openSettings(keep) {
    var au = window.IGAudio, ag = au ? au.get() : { on: false, master: .7, ambient: .7, sfx: .8, muted: false }, pf = window.IG3D ? window.IG3D.perf() : { mode: 'auto', modes: [] };
    var h = '<div class="ig-k">設定</div><div class="ig-h">展館設定</div>';
    h += sec('VALUES', '數值怎麼顯示', chips('style', S.style, [['star', '星芒節點＋小數'], ['plaque', '藝術銘牌'], ['percent', '百分比'], ['decimal', '小數'], ['text', '文字'], ['none', '無數值']]));
    h += sec('PERFORMANCE', '畫質與效能', chips('perf', pf.mode, [['auto', '自動'], ['high', '高畫質'], ['standard', '標準'], ['eco', '節能'], ['static', '靜態']]) +
      '<p class="ig-note" id="igs-pn">' + esc(PERF_NOTE[pf.mode] || '') + '</p><p class="igs-live" id="igs-live"></p>');
    h += sec('SOUND', '聲音', au && au.supported() ? sw(ag.on && !ag.muted, 'snd-on', null, '開啟聲音（預設關閉）') + '<div class="igs-rgs">' + rng('master', '總音量', ag.master) + rng('ambient', '環境音', ag.ambient) + rng('sfx', '互動音', ag.sfx) + '</div>' +
      sw(ag.muted, 'snd-mute', null, '靜音') + '<p class="ig-note">四座展館各有自己的環境音（午夜的低頻空間音、銀河的流動 pad、花房的微風與風鈴、雕塑的石材共振）與互動音，全部即時合成、不載入音檔。</p>' : '<p class="ig-note">這個瀏覽器不支援 WebAudio，沒有聲音可以開。</p>');
    h += sec('ACCESSIBILITY', '無障礙', sw(A.reduce, 'a11y', 'reduce', '減少動態效果（鏡頭直接切換，不持續擺動）') + sw(A.soundOff, 'a11y', 'soundOff', '關閉音效') + sw(A.vibrateOff, 'a11y', 'vibrateOff', '關閉震動回饋') + sw(A.contrast, 'a11y', 'contrast', '高對比文字') +
      '<div class="igs-k" style="margin-top:12px">字體大小</div>' + chips('a11y-font', String(A.font), [['0', '標準'], ['1', '放大'], ['2', '特大']]) + sw(A.textMode, 'a11y', 'textMode', '完整文字數值模式（每項都用文字說明）') +
      (A.textMode ? '<button class="ig-btn" data-g="textlist" style="width:100%;margin-top:8px">打開 24 項文字總覽</button>' : ''));
    h += sec('PRIVACY', '隱私', sw(S.hideName, 'hidename', null, '畫面上隱藏角色名'));
    h += sec('ENGINE', '情緒引擎', '<div class="igs-k">更新模式</div>' + chips('eng-mode', WS.mode(), [['realtime', '即時'], ['eco', '節能'], ['static', '靜態']]) +
      '<p class="ig-note" id="igs-em">' + ({ realtime: '角色事件一發生就更新。', eco: '合併短時間內的多次更新，少存快照。', static: '暫停更新，保留最後有效快照。' })[WS.mode()] + '</p><p class="ig-note" id="igs-ex">…</p>');
    h += sec('DATA', '資料管理', '<p class="ig-note" id="igs-dm">讀取中…</p><div class="igs-btns"><button class="ig-btn" data-g="dm-export">匯出快照 JSON</button><button class="ig-btn" data-g="dm-del">清除這位角色的歷史</button><button class="ig-btn" data-g="dm-clear">清空收藏</button></div><div id="igs-cf"></div>');
    h += '<div class="ig-box"><h4>關於這些數值</h4><p class="ig-note" style="margin:0">' + esc(WS.NOTICE) + ' 這裡不做排名，也不會把任何狀態變成你的責任，更不會因為你離線、沒回覆或沒登入而讓角色的數值變差。分享與匯出預設不含角色資料。</p></div>';
    IGX.openSheet(h, '設定', true, { opaque: true });
    if (keep) { var sb = document.querySelector('#igsheet .ig-sheet'); if (sb) sb.scrollTop = keep; }
    liveStats(); dataStats();
    var who=S.cid, masked=!!S.hideName, note=document.getElementById('igs-ex');
    function current() {
      return note?.isConnected && S.cid===who && !!S.hideName===masked &&
        window.WOS?.isCurrentProfile?.()!==false && window.YWIdn?.isCurrent?.()!==false;
    }
    if (who) WS.explain(who,{hideName:masked}).then(function (t) {
      if (current()) note.textContent=t;
    }).catch(function () { if (current()) note.textContent='暫時無法讀取這位角色的說明'; });
  }
  var liveT = null;
  function liveStats() {
    clearTimeout(liveT);
    var el = document.getElementById('igs-live'); if (!el || !window.IG3D) return;
    var p = window.IG3D.perf(), m = window.IG3D.memory() || {};
    var covered = document.getElementById('igsheet')?.hasAttribute('data-ig-opaque');
    var detail = p.frozen ? '已畫成快照' : covered ? '設定開啟時暫停繪製' : p.paused ? '已暫停' : '';
    if (p.fps && !p.paused) detail += (detail ? ' · 暫停前 ' : '') + p.fps + ' FPS';
    el.textContent = p.zh + (detail ? ' · ' + detail : '') + ' · 像素比 ' + (p.pr || 0).toFixed(2) + ' · 繪製 ' + (m.calls || 0) + ' 次 · 幾何 ' + (m.geometries || 0) + ' · 貼圖 ' + (m.textures || 0) + (p.lvl ? ' · 已自動降級 ' + p.lvl + ' 級' : '');
    if (!covered && !p.frozen) liveT = setTimeout(liveStats, 1000);
  }
  function dataStats(fresh) {
    var el=document.getElementById('igs-dm');if(!el)return;
    var cid=S.cid, version=++statsVersion;
    if (fresh) pendingStats=null;
    function valid() {
      return el.isConnected && version===statsVersion && S.cid===cid &&
        window.WOS?.isCurrentProfile?.()!==false && window.YWIdn?.isCurrent?.()!==false;
    }
    pendingSummary(cid).then(function(result){
      if (!valid()) return;
      var summary=result[0], kb=Math.max(1,Math.round(summary.bytes/1024));
      el.textContent=(S.ch && !S.hideName ? S.ch.name : '這位角色')+' 有 '+summary.count+
        ' 筆快照（約 '+kb+' KB，保留 90 天），收藏 '+result[1]+' 件。';
    }).catch(function(){
      if (valid()) el.textContent='快照資料讀取失敗，請稍後重試。';
    });
  }
  function confirmBox(msg, act) {
    var b = document.getElementById('igs-cf'); if (!b) return;
    b.innerHTML = '<div class="igs-confirm" role="alertdialog"><p>' + esc(msg) + '</p><div><button class="ig-btn" data-g="dm-cancel">取消</button><button class="ig-btn pri" data-g="' + act + '">確定</button></div></div>';
    b.scrollIntoView && b.scrollIntoView({ block: 'nearest' });
  }
  function dl(name, text, type) { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type || 'application/json' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
  function sheetTop() { var sb = document.querySelector('#igsheet .ig-sheet'); return sb ? sb.scrollTop : 0; }

  var H = IGX.hook;
  H.perf = function (b, v) {
    if (!window.IG3D) return;
    var st = sheetTop(); window.IG3D.setPerf(v); toast('畫質：' + window.IG3D.perf().zh + '，重新載入展館中');
    IGX.mount(); openSettings(st);
  };
  H['snd-on'] = function () { var au = window.IGAudio; if (!au) return; if (A.soundOff) { toast('音效已在無障礙裡關閉'); return; } if (au.get().muted) au.set({ muted: false }); au.enable(!au.get().on); paintSnd(); openSettings(sheetTop()); if (au.get().on) au.play(S.hall, 'tap', 3); };
  H['snd-mute'] = function () { var au = window.IGAudio; if (!au) return; au.set({ muted: !au.get().muted }); paintSnd(); openSettings(sheetTop()); };
  H.a11y = function (b, v) {
    A[v] = !A[v]; aSave();
    if (v === 'soundOff' && !A[v] && window.IGAudio) window.IGAudio.set({ muted: false });
    applyA(); paintSnd();
    if (v === 'textMode') { S.style = A.textMode ? 'text' : S.style; IGX.persist(); IGX.paintVals(); }
    if (v === 'reduce' || v === 'contrast') { if (v === 'reduce') IGX.mount(); }
    openSettings(sheetTop());
  };
  H['a11y-font'] = function (b, v) { A.font = +v; aSave(); applyA(); openSettings(sheetTop()); };
  H['eng-mode'] = function (b, v) { WS.setMode(v); openSettings(sheetTop()); toast(({ realtime: '即時：事件一發生就更新', eco: '節能：合併短時間內的更新', static: '靜態：暫停更新，保留最後有效快照' })[v]); };
  H['dm-export'] = function (button) {
    var cid = S.cid, hidden = S.hideName, name = S.ch && S.ch.name;
    if (!cid || (button && button.disabled)) return;
    if (button) button.disabled = true;
    return WS.readHistory(cid, 0, Date.now() + 1).then(function (hs) {
      if (cid !== S.cid || window.WOS?.isCurrentProfile?.()===false || window.YWIdn?.isCurrent?.()===false) { toast('角色已切換，已取消匯出'); return; }
      var mask = hidden || S.hideName;
      var snapshots = hs.map(function (x) {
        return { snapshotId: mask ? 'snapshot-' + x.at : x.sid || (cid + '|' + x.at), schemaVersion: x.sv || 1,
          timestamp: x.at, values: x.v, sourceType: x.src || 'derived', generationSeed: mask ? null : x.seed || null, eventReferences: mask ? [] : x.ev || [] };
      });
      dl('心象快照-' + (mask ? 'untitled' : name) + '.json', JSON.stringify({
        schema: 'warmth.emotion-snapshots', schemaVersion: 2, exportedAt: Date.now(),
        characterId: mask ? null : cid, notice: WS.NOTICE, snapshots: snapshots
      }, null, 1));
      toast('已匯出 ' + hs.length + ' 筆快照（不含聊天內容）');
    }).catch(function () {
      toast('無法完整匯出快照，請稍後重試');
    }).finally(function () { if (button) button.disabled = false; });
  };
  var approvedDelete = null;
  H['dm-del'] = function () {
    if (!S.cid) return;
    clearVersion++;clearChoice=null;
    confirmBox('清除 ' + (S.ch && !S.hideName ? S.ch.name : '這位角色') + ' 的全部心象快照與事件？歷史曲線與時間軸會變空，已收藏的作品不受影響。', 'dm-del-ok');
    approvedDelete = { cid: S.cid, button: document.querySelector('#igs-cf [data-g="dm-del-ok"]') };
  };
  H['dm-del-ok'] = function (button) {
    var choice = approvedDelete;
    if (!choice || !button || button !== choice.button || button.disabled) return;
    approvedDelete = null;
    function valid() { return choice.cid === S.cid && button.isConnected; }
    if (!valid()) { toast('角色已切換，請重新確認'); button.disabled = true; return; }
    button.disabled = true;
    return WS.clearHistory(choice.cid, valid).then(function (result) {
      if (S.cid !== choice.cid) return;
      clearTimeout(window.WOS.__igT);
      if (window.IGUI && window.IGUI.forgetHistory) window.IGUI.forgetHistory();
      toast(result.eventsRemoved ? '已清除這位角色的快照與事件' : '已清除快照，但未能移除事件');
      dataStats(true);
      if (button.isConnected) document.getElementById('igs-cf').innerHTML = '';
    }, function () {
      toast('快照未清除，請重新確認後再試');
      if (button.isConnected) document.getElementById('igs-cf').innerHTML = '';
    });
  };
  // Keep the existing lost-PIN recovery path. Clearing private works
  // requires a separate, explicit acknowledgement of the locked count.
  var clearChoice=null, clearVersion=0;
  H['dm-clear'] = function(button) {
    if (!IGX.archive || !button || button.disabled) return;
    var cid=S.cid, version=++clearVersion, box=document.getElementById('igs-cf');
    if (!box) return;
    approvedDelete=null;clearChoice=null;
    button.disabled=true;
    box.textContent='正在核對收藏…';
    function live(){return box.isConnected && version===clearVersion && cid===S.cid && button.isConnected;}
    return IGX.archive.prepareClear().then(function(plan){
      if (!live()) return;
      var privateCount=plan.locked;
      var warning='清空所有角色共 '+plan.works.length+' 件收藏及自訂展覽？收藏的快照、縮圖與美化設定也會刪除，無法復原。';
      if (privateCount) warning+='其中有 '+privateCount+' 件鎖定作品。';
      confirmBox(warning,'dm-clear-ok');
      var ok=box.querySelector('[data-g=dm-clear-ok]'), field;
      if (privateCount) {
        var label=document.createElement('label');
        label.className='iga-f';
        label.textContent='請輸入「清空收藏」確認';
        field=document.createElement('input');
        field.type='text';field.autocomplete='off';field.maxLength=12;
        label.appendChild(field);
        ok.parentNode.before(label);
        ok.disabled=true;
        field.addEventListener('input',function(){ok.disabled=field.value.trim()!=='清空收藏';});
      }
      clearChoice={button:ok,plan:plan,live:live,field:field};
    },function(){if(live()) box.textContent='無法核對所有收藏，尚未刪除任何資料。';})
      .finally(function(){button.disabled=false;});
  };
  H['dm-clear-ok'] = function(button) {
    var choice=clearChoice;
    if (!button || button.disabled || !choice || choice.button!==button) return;
    function valid(){
      return choice.live() && button.isConnected &&
        (!choice.field || (choice.field.isConnected && choice.field.value.trim()==='清空收藏'));
    }
    if (!valid()) { toast('資料已切換，請重新確認'); return; }
    clearChoice=null;button.disabled=true;
    if (choice.field) choice.field.disabled=true;
    return IGX.archive.clear(choice.plan,valid).then(function(){
      if (choice.live()) { toast('收藏已清空'); dataStats(true); }
    },function(){
      if (choice.live()) toast('收藏未清空，請重新確認後再試');
    }).finally(function(){if(button.isConnected)document.getElementById('igs-cf').innerHTML='';});
  };
  H['dm-cancel'] = function () {
    approvedDelete=null;clearChoice=null;clearVersion++;
    var c=document.getElementById('igs-cf');if(c)c.innerHTML='';
  };
  H.textlist = function () {
    var D = IGX.DEFS, v = S.snap.values, G = IGX.GROUPS;
    var h = '<div class="ig-k">文字總覽</div><div class="ig-h">24 項狀態（文字版）</div><ul class="igs-tl">' + D.map(function (d, i) {
      var g = G.filter(function (x) { return x.key === d.g; })[0];
      return '<li><b>' + esc(d.zh) + '</b><span>' + esc(g ? g.zh : '') + '・' + WS.band(v[i]) + '・' + (v[i] / 100).toFixed(2) + '・' + ({ up: '比上一筆高', down: '比上一筆低', flat: '和上一筆差不多' })[(S.snap.dir && S.snap.dir[i]) || 'flat'] + '</span></li>';
    }).join('') + '</ul><p class="ig-note">' + esc(WS.NOTICE) + '</p>';
    IGX.openSheet(h, '文字總覽', true, { opaque: true });
  };
  document.getElementById('igsheet').addEventListener('input', function (e) {
    var t = e.target; if (!t.matches || !t.matches('[data-r]') || !window.IGAudio) return;
    var k = t.getAttribute('data-r'), p = {}; p[k] = t.value / 100; window.IGAudio.set(p);
    var em = t.parentNode.querySelector('em'); if (em) em.textContent = t.value;
  });
  // 靜態模式下點作品：說明為什麼不會動
  document.getElementById('igstage').addEventListener('click', function () { if (window.IG3D && window.IG3D.perf().frozen) toast('靜態模式：作品不持續運算；到設定改成其他模式才能旋轉'); });
  IGX.over.settings = function () { openSettings(); };
  var _paint = IGX.paint;

  // ---------- 展館選擇頁（PART 06.4） ----------
  var HALL_META = {
    midnight: { no: 'EXHIBITION 01', mat: '光學玻璃・透射與色散', style: '深藍黑色現代藝術展廳裡的星芒結晶；24 片各自有切面與倒角的玻璃。', ops: ['單指旋轉、雙指縮放', '雙指拉開＝解構，捏合＝聚合', '點一片看展覽牌，長按只看一項'], perf: ['重', '大量透射材質與鏡面倒影；低階裝置建議用標準或節能'] },
    galaxy: { no: 'EXHIBITION 02', mat: '液態金屬・鏡面反射', style: '懸在鏡面水池上的液態螺旋，連續曲面與流動。', ops: ['拖曳液面牽引、拉伸', '點流體起漣漪，點水面起波紋', '長按背景放慢時間'], perf: ['重', '即時流體曲面與水面倒影；低階裝置建議節能'] },
    conservatory: { no: 'EXHIBITION 03', mat: '手工彩繪玻璃・鑲邊', style: '新藝術風格的拱形花窗，透射的彩色光斑落在地上。', ops: ['點亮玻璃、滑過依序點亮', '拖曳日光改變投影', '長按讓花瓣浮出窗面'], perf: ['重', '一百多片透射玻璃與投影；低階裝置建議標準'] },
    sculpture: { no: 'EXHIBITION 04', mat: '黑曜石・霧面金屬', style: '黑色極簡美術館裡錯位切層的雕塑，重量與秩序。', ops: ['單指旋轉、雙指拉開分解', '點切層高亮，長按單獨觀察', '拖動聚光燈改變陰影'], perf: ['輕', '單一聚光燈與陰影；多數裝置都順暢'] }
  };
  var COV_KEY = 'warmth.gallery.covers2';
  function covers() { try { return JSON.parse(localStorage.getItem(COV_KEY) || '{}') || {}; } catch (e) { return {}; } }
  var baking = false;
  function bakeCovers() {
    if (baking || !window.IG3D || !S.snap) return Promise.resolve();
    baking = true;
    var keep = { hall: S.hall }, out = {}, cid = S.cid, list = IGX.HALLS.filter(function (x) { return x.open; }).map(function (x) { return x.k; });
    var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
    var seq = Promise.resolve();
    list.forEach(function (hk) {
      seq = seq.then(function () {
        S.hall = hk; IGX.mount(); return wait(1700).then(function () {
          var c = window.IG3D.ctx(); if (!c) return; var frames = [];
          c.state.auto = false; c.state.mode = 'whole';
          var k = 0;
          function nextFrame() {
            if (k >= 4) return Promise.resolve();
            c.state.ry = 0.2 + k * 1.57; k++;
            return wait(260).then(function () {
              var art = window.IG3D.ctx() && window.IG3D.ctx().capture(320, 200, { canvas: true });
              if (art && art.getContext) { var cv = document.createElement('canvas'); cv.width = 320; cv.height = 200; var x = cv.getContext('2d'); IGX.paintBg(x, 320, 200); x.drawImage(art, 0, 0, 320, 200); frames.push(cv.toDataURL('image/jpeg', 0.74)); }
            }).then(nextFrame);
          }
          return nextFrame().then(function () { out[hk] = frames; });
        });
      });
    });
    return seq.then(function () {
      S.hall = keep.hall; IGX.mount();
      var all = covers(); delete all[cid]; all[cid] = out;
      // 只留最近兩位角色的封面，避免佔太多儲存空間
      var ks = Object.keys(all); while (ks.length > 2) delete all[ks.shift()];
      try { localStorage.setItem(COV_KEY, JSON.stringify(all)); } catch (e) { /* 略過 */ }
      baking = false;
    }, function () { baking = false; S.hall = keep.hall; IGX.mount(); });
  }
  function openHalls() {
    var cv = covers(), mine = cv[S.cid] || null, au = window.IGAudio;
    var h = '<div class="ig-k">展館</div><div class="ig-h">選一座展館</div><p class="ig-note" style="margin-top:6px">同一份狀態、同一位角色，在不同材質下會長成不同的作品。' + (mine ? '預覽是用' + esc(S.ch ? S.ch.name : '') + '現在的狀態拍的。' : '') + '</p>';
    // 目前展出的這座展館，直接用畫面上的作品拍一張封面（不需要先拍預覽）
    var liveShot = null;
    try { var lc = window.IG3D && window.IG3D.ctx(); if (lc && lc.hall === S.hall && !lc.paused) { var art = lc.capture(320, 200, { canvas: true }); if (art && art.getContext) { var lcv = document.createElement('canvas'); lcv.width = 320; lcv.height = 200; var lx = lcv.getContext('2d'); IGX.paintBg(lx, 320, 200); lx.drawImage(art, 0, 0, 320, 200); liveShot = lcv.toDataURL('image/jpeg', 0.8); } } } catch (er) { liveShot = null; }
    IGX.HALLS.forEach(function (x) {
      var m = HALL_META[x.k] || {}, fr = mine && mine[x.k];
      if (!fr && liveShot && x.k === S.hall) fr = [liveShot];
      h += '<article class="ig-hall igh' + (S.hall === x.k ? ' on' : '') + '" style="--hc:' + x.sw[1] + '">' +
        '<div class="igh-cv" aria-hidden="true">' + (fr ? fr.map(function (u, i) { return '<img src="' + u + '" alt="" style="' + (fr.length === 1 ? 'animation:none;opacity:1' : 'animation-delay:' + (i * 3) + 's') + '">'; }).join('') : '<span class="igh-ph" style="background:radial-gradient(120% 90% at 30% 20%,' + (x.sw[1] || '#223') + '66,transparent 62%),linear-gradient(155deg,' + (x.sw[0] || '#05080F') + ',#05080F)"><i>' + esc(x.en.toUpperCase()) + '</i><em>' + esc(m.mat || '') + '</em><small>' + (baking ? '拍攝預覽中…' : '按下方「拍攝預覽」看作品封面') + '</small></span>') + '</div>' +
        '<div class="igh-b"><div class="en">' + esc((m.no || '') + ' · ' + x.en.toUpperCase()) + '</div><div class="zh">' + esc(x.zh) + '</div>' +
        '<dl><dt>材質</dt><dd>' + esc(m.mat || '') + '</dd><dt>風格</dt><dd>' + esc(m.style || x.p) + '</dd><dt>操作</dt><dd>' + (m.ops || []).map(esc).join('<br>') + '</dd><dt>效能</dt><dd><b>' + esc((m.perf || ['', ''])[0]) + '</b>　' + esc((m.perf || ['', ''])[1]) + '</dd></dl>' +
        '<div class="igh-act"><button class="ig-btn' + (S.hall === x.k ? '' : ' pri') + '" data-g="hall" data-v="' + x.k + '">' + (S.hall === x.k ? '正在展出' : '切換到這座展館') + '</button><button class="ig-btn" data-g="hall-preview" data-v="' + x.k + '">預覽</button></div></div></article>';
    });
    h += '<div class="igs-btns"><button class="ig-btn" data-g="hall-bake">' + (mine ? '重新拍攝預覽' : '拍攝預覽（約 10 秒）') + '</button></div><p class="ig-note">拍攝預覽會依序載入四座展館再回到目前的展館；預覽只存在這台裝置，不含任何聊天內容。</p>';
    IGX.openSheet(h, '展館', true);
  }
  H['hall-bake'] = function () { toast('依序拍攝四座展館，請稍等'); IGX.closeSheet(); bakeCovers().then(function () { toast('預覽拍好了'); openHalls(); }); };
  H['hall-preview'] = function (b, v) {
    // 預覽：先看那座展館，不改變「目前展館」的設定；點舞台下方的「回到原本的展館」才離開
    var back = S.hall; if (v === back) { IGX.closeSheet(); return; }
    IGX.closeSheet(); S.hall = v; IGX.mount(); IGX.paint();
    var bar = document.createElement('div'); bar.className = 'igs-prev'; bar.innerHTML = '<span>預覽：' + esc(IGX.HBY[v].zh) + '</span><button data-g="prev-keep">留在這座</button><button data-g="prev-back">回到' + esc(IGX.HBY[back].zh) + '</button>';
    bar.setAttribute('data-back', back); root.appendChild(bar);
  };
  H['prev-keep'] = function (b) { var bar = b.parentNode; bar.remove(); IGX.persist(); };
  H['prev-back'] = function (b) { var bar = b.parentNode, bk = bar.getAttribute('data-back'); bar.remove(); S.hall = bk; S.mode = 'whole'; S.tools = { auto: true }; IGX.mount(); IGX.paint(); };
  IGX.over.halls = openHalls;

  // ---------- 鍵盤操作（桌面版 PART 06.5）：方向鍵旋轉、＋／－縮放、空白鍵暫停旋轉、E 解構、F 收藏、1–6 換分類 ----------
  document.addEventListener('keydown', function (e) {
    var t = e.target; if (e.ctrlKey || e.metaKey || e.altKey || (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (!document.getElementById('igsheet').hidden) return;
    var c = window.IG3D && window.IG3D.ctx(); if (!c || c.frozen) return;
    var st = c.state, k = e.key, used = true;
    if (k === 'ArrowLeft') st.ry -= 0.12; else if (k === 'ArrowRight') st.ry += 0.12; else if (k === 'ArrowUp') st.rx = Math.max(-0.9, st.rx - 0.08); else if (k === 'ArrowDown') st.rx = Math.min(1, st.rx + 0.08);
    else if (k === '+' || k === '=') st.dist = Math.max(5.5, st.dist * 0.92); else if (k === '-' || k === '_') st.dist = Math.min(14, st.dist * 1.08);
    else if (k === ' ') { S.tools.auto = !S.tools.auto; window.IG3D.set('auto', S.tools.auto); IGX.paint(); }
    else if (k === 'e' || k === 'E') window.IG3D.set('mode', S.mode === 'explode' ? 'whole' : 'explode');
    else if (k === 'f' || k === 'F') { if (IGX.over.favorite) IGX.over.favorite(); }
    else if (/^[1-6]$/.test(k)) { S.cat = IGX.GROUPS[+k - 1].key; IGX.paint(); }
    else used = false;
    if (used) e.preventDefault();
  });
  applyA();
  if (window.IGAudio) { var au0 = window.IGAudio; if (A.soundOff) au0.set({ muted: true }); }
  IGX.settings = { A: A, apply: applyA, open: openSettings };
})();
