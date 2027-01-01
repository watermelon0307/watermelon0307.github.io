/* 餘溫・記憶館 — 「記憶管理」裡的「向量記憶」區
 * 開關、索引筆數、一鍵重建（有進度）、試搜一句看結果、清除、向量從哪裡來。
 * 真正的索引與搜尋在 os/vecmem.js（外殼那一份，記憶館打開時直接用它）。
 */
(function () {
  'use strict';
  var MM = window.MM; if (!MM || !MM.VIEWS) return;
  var S = MM.S, esc = MM.esc, toast = MM.toast;
  function sharedIndex() {
    try {
      const shared=window.top.YWVecMem;
      if (shared?.v===1) return window.YWVecMem=shared;
    } catch { /* an isolated frame has no shell index */ }
    return null;
  }
  var V = sharedIndex();
  let opening;
  function acquire() {
    const host=document.getElementById('mvec');
    if (!host || S.revoked || window.WOS?.isCurrentProfile?.()===false) return;
    if (!visible) { resume=true; return; }
    host.setAttribute('aria-busy','true');
    host.innerHTML='<h3>向量記憶</h3><p role="status">正在載入記憶索引…</p>';
    if (!opening) {
      opening=Promise.resolve().then(()=>window.top.__ywEnsureVector?.())
        .catch(()=>null).finally(()=>{opening=null;});
    }
    opening.then(()=>{
      if (!host.isConnected || S.revoked || window.WOS?.isCurrentProfile?.()===false) return;
      if (!visible) { resume=true; return; }
      if (!(V=sharedIndex())) {
        host.removeAttribute('aria-busy');
        host.innerHTML='<h3>向量記憶</h3><p role="status">記憶索引暫時無法載入。</p><button class="mm-btn" data-vm="retry">重新載入</button>';
        return;
      }
      host.outerHTML=section();
      fill();
    });
  }
  var ui = { cid:null, q:'' };
  let request = null;
  function cancelSearch() {
    request?.abort();
    request=null;
    const box=document.getElementById('mv-res');
    if (box) { box.removeAttribute('aria-busy'); box.replaceChildren(); }
  }
  function reset(cid) {
    cancelSearch();
    counting?.abort();
    ui={cid,q:''};
  }
  // Results are private, ephemeral DOM, never reusable markup. A query
  // draft may survive a repaint for this character only.
  MM.invalidateVector = function (forget=false) {
    if (forget) reset(null); else cancelSearch();
    document.querySelector('#mvec .mv-last')?.remove();
  };
  window.addEventListener('pagehide',()=>reset(null));
  function fmtD(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }

  function section() {
    if (!V) return '<section class="mm-panel mv-panel" id="mvec" aria-label="向量記憶"></section>';
    var cid = S.cid, on = V.enabled(cid), pf = MM.prefs ? MM.prefs() : { longTerm: true }, c = V.cfg();
    if (ui.cid!==cid) reset(cid);
    var h = '<section class="mm-panel mv-panel" id="mvec" aria-label="向量記憶"><h3>向量記憶</h3>';
    const status=V.policyStatus?.(cid);
    h += '<button class="mm-tog" role="switch" aria-checked="' + on + '" data-vm="on"' + (status?.rolesBlocked ? ' disabled' : '') + '><span class="tx"><b>憑意思想起舊事</b><small>聊天時，用「意思相近」從很久以前的對話和記憶裡找回有關的事，不只看關鍵字（例如你說「喵星人」，TA 想得起你提過的「貓咪」）。索引只存在這台裝置。</small></span><span class="mm-sw2" aria-hidden="true"></span></button>';
    if (status?.off || status?.local) {
      const paused=[status.off && '這位角色的向量記憶已暫停',status.local && '向量來源只用本機'].filter(Boolean).join('，');
      const until=status.tab ? '只在這個分頁生效。關閉分頁前請重試。' : '只在目前頁面生效。重新整理前請重試。';
      h+='<div class="mv-warn" role="alert" id="mv-pending">'+paused+'。未能儲存，'+until+
        '<button type="button" class="mm-btn sm" data-vm="save-pause">重試儲存</button></div>';
    }
    if (status?.rolesBlocked || status?.sourceBlocked) {
      const what=[status.rolesBlocked && '角色開關',status.sourceBlocked && '向量來源'].filter(Boolean).join('、');
      h+='<p class="mv-warn" role="alert">暫時無法讀取'+what+'，已停止相關查詢或連線。請檢查瀏覽器的儲存空間及權限，原設定會保留。</p>';
    }
    if (pf.longTerm === false) h += '<p class="mv-warn">「長期記憶」關著：這位角色不建索引、聊天時也不會用。</p>';
    h += '<div class="mm-line"><span class="tx">索引<small id="mv-count">計算中…</small></span><button class="mm-btn sm" data-vm="rebuild"' + (on && pf.longTerm !== false ? '' : ' disabled') + '>重建索引</button><button class="mm-btn sm warn" data-vm="clear">清除</button></div>';
    if (V.building(cid)) h+='<button class="mm-btn sm" data-vm="cancel">停止重建</button>';
    h += '<div class="mv-prog" id="mv-prog" hidden><div class="mv-bar"><i id="mv-bar"></i></div><small id="mv-ptx"></small></div>';
    h += '<div class="mm-line mv-src"><span class="tx">向量從哪裡來<small id="mv-src">' + esc(srcText(cid)) + '</small></span></div>';
    h += '<div class="mm-seg wk-cap-soft mv-seg" role="radiogroup" aria-label="向量來源">' +
      [['auto', '能用你的 AI 就用'], ['local', '只用本機']].map(function (o) { return '<button class="mm-chip' + (c.mode === o[0] ? ' on' : '') + '" role="radio" aria-checked="' + (c.mode === o[0]) + '" data-vm="mode" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>';
    h += '<label class="mm-field mv-model"><span>你的 AI 用的向量模型</span><input id="mv-model" maxlength="80" placeholder="text-embedding-3-small" value="' + esc(c.model) + '"></label>';
    h += '<div class="mv-try"><input id="mv-q" maxlength="200" placeholder="試搜一句，例如：你的喵星人還好嗎" value="' + esc(ui.q) + '" aria-label="試搜一句"><button class="mm-btn sm pri" data-vm="try">搜尋</button></div>';
    h += '<div id="mv-res" class="mv-res" role="status" aria-live="polite" aria-atomic="true"></div>';
    var ln = V.lastNote && V.lastNote(cid);
    if (ln && ln.lines && ln.lines.length) h += '<div class="mv-last"><small>上一句聊天時想起的</small>' + ln.lines.map(function (l) { return '<p>' + esc(l.replace(/^- /, '')) + '</p>'; }).join('') + '</div>';
    h += '<p class="mv-tip">刪掉記憶、封存、刪訊息、清空對話或刪角色時，索引會跟著刪。「清除」只清掉這位角色的索引，記憶和對話都不會動。</p>';
    return h + '</section>';
  }

  function srcText(cid) {
    var src = V.source(cid);
    return src.kind === 'api' ? '你的 AI（' + (src.name || '') + '・' + src.model + '）' : '本機（不用網路）' + (src.why ? '：' + src.why : '');
  }
  let counting, visible=!document.hidden, resume=false;
  function visibility(show) {
    visible=show;
    if (!show) cancelSearch();
    if (!show && counting && !counting.signal.aborted) {
      resume=true;
      counting.abort();
    } else if (show && resume) {
      fill();
    }
  }
  if (window.WOS?.onVisibility) {
    window.WOS.onVisibility(visibility);
    window.WOS.onOwnerChange?.(()=>reset(null));
  } else {
    document.addEventListener('visibilitychange',()=>visibility(!document.hidden));
    window.addEventListener('pageshow',()=>visibility(!document.hidden));
  }
  async function fill() {
    counting?.abort();
    resume=false;
    if (!V) { acquire(); return; }
    const el=document.getElementById('mv-count');
    if (!el || S.revoked) return;
    if (!visible) { resume=true; return; }
    const cid=S.cid, source=document.getElementById('mv-src');
    if (source) source.textContent=srcText(cid);
    if (V.building(cid)) document.getElementById('mv-prog').hidden=false;
    const task=counting=new AbortController();
    const active=()=>!task.signal.aborted && !S.revoked && cid===S.cid && el.isConnected && counting===task;
    const unmounted=new MutationObserver(()=>{ if (!active()) task.abort(); });
    unmounted.observe(document.getElementById('mvec')?.parentElement?.parentElement || document.body,{childList:true,subtree:true});
    try {
      const info=await V.overview?.(cid,{signal:task.signal});
      if (!active()) return;
      if (!info) await V.sync(cid);
      if (!active()) return;
      const c=info?.count || await V.count(cid);
      if (!active()) return;
      const total=c.total+' 筆（記憶 '+(c.mem||0)+'、對話 '+(c.msg||0)+(c.api?'，其中 '+c.api+' 筆有你的 AI 的向量':'')+'）';
      el.textContent=total;
      // Index stats are useful right away. Estimating the remaining work may
      // take many pages. Stop when this panel or character goes away.
      if (!V.allowed(cid) || V.building(cid)) return;
      try {
        const n=info ? await info.pending() : await V.pending(cid,{signal:task.signal});
        if (active() && n) el.textContent=total+'・還有 '+n+' 則舊訊息沒建索引';
      } catch { if (active()) el.textContent=total+'・無法估算未建立索引的訊息數'; }
    } catch { if (active()) el.textContent='讀不到索引，請重新開啟記憶管理'; }
    finally {
      unmounted.disconnect();
      if (counting===task) counting=null;
    }
  }

  var base = MM.VIEWS.control, after = MM.VIEWS.controlAfter;
  MM.VIEWS.control = function () {
    var h = base.apply(this, arguments), sec = section(), mark = '<section class="mm-panel"><h3>匯出與備份</h3>';
    return h.indexOf(mark) >= 0 ? h.replace(mark, sec + mark) : h + sec;
  };
  MM.VIEWS.controlAfter = function () { if (after) after.apply(this, arguments); fill(); };

  function progress(p) {
    var box = document.getElementById('mv-prog'), bar = document.getElementById('mv-bar'), tx = document.getElementById('mv-ptx');
    if (!box) return;
    box.hidden = false;
    var pct = p.total ? Math.round(p.done / p.total * 100) : 0;
    if (p.phase === 'read') { bar.style.width = '4%'; tx.textContent = '讀取記憶和對話…'; return; }
    if (p.phase === 'local' && !p.total) { tx.textContent = '本機已整理 '+p.done+' 筆'; return; }
    if (p.phase === 'local') { bar.style.width = Math.max(4, Math.round(pct * (V.source(S.cid).kind === 'api' ? 0.5 : 1))) + '%'; tx.textContent = '本機向量 ' + p.done + ' / ' + p.total; return; }
    if (p.phase === 'api') { bar.style.width = (50 + Math.round(pct / 2)) + '%'; tx.textContent = '你的 AI 的向量 ' + p.done + ' / ' + p.total; return; }
    if (p.phase === 'done') { bar.style.width = '100%'; tx.textContent = '完成'; }
  }

  function act(a, b) {
    if (!V) { if (a==='retry') acquire(); return; }
    if (S.revoked || window.WOS?.isCurrentProfile?.()===false) return;
    var cid = S.cid;
    switch (a) {
      case 'save-pause': {
        const pending=V.policyStatus?.(cid);
        if (pending?.off) V.setEnabled(cid,false);
        if (pending?.local) V.setCfg({mode:'local'});
        const next=V.policyStatus?.(cid);
        MM.render();
        toast(next?.off || next?.local ? '仍無法儲存，請檢查儲存空間及權限' : '停用設定已儲存');
        return;
      }
      case 'on':
        var nv = b.getAttribute('aria-checked') !== 'true';
        reset(cid);
        const saved=V.setEnabled(cid,nv);
        b.setAttribute('aria-checked',String(V.enabled(cid)));
        if (saved===false || V.enabled(cid)!==nv) toast('設定未儲存，這位角色暫停向量記憶');
        else toast('向量記憶：' + (nv ? '開' : '關') + (nv ? '' : '（索引還留著，要刪可以按「清除」）'));
        MM.render(); return;
      case 'cancel':
        V.cancel(cid);
        MM.render();
        return;
      case 'rebuild':
        counting?.abort();
        b.disabled = true;
        const job=V.rebuild(cid, function (p) { if (S.cid === cid) progress(p); });
        if(V.building(cid)){
          const stop=document.createElement('button');
          stop.type='button';stop.className='mm-btn sm';stop.dataset.vm='cancel';
          stop.textContent='停止重建';
          b.insertAdjacentElement('afterend',stop);
        }
        job.then(function (c) {
          if (S.cid !== cid) return;
          document.querySelector('[data-vm="cancel"]')?.remove();
          toast('重建好了：' + c.total + ' 筆' + (c.apiNew ? '（' + c.apiNew + ' 筆用你的 AI）' : ''));
          if (S.cid === cid) { fill(); var bt = document.querySelector('[data-vm="rebuild"]'); if (bt) bt.disabled = false; setTimeout(function () { var x = document.getElementById('mv-prog'); if (x && S.cid===cid && !V.building(cid)) x.hidden = true; }, 1600); }
        }, function (e) {
          if (S.cid !== cid || V.building(cid)) return;
          document.querySelector('[data-vm="cancel"]')?.remove();
          var prog = document.getElementById('mv-prog');
          if (prog) prog.hidden = true;
          toast(e && e.message ? e.message : '沒有重建成功');
          b.disabled = false;
          fill();
        });
        return;
      case 'clear':
        if (!confirm('清除 ' + S.ch.name + ' 的向量索引？記憶和對話都不會動，之後可以再重建。')) return;
        reset(cid);
        b.disabled=true;
        V.clear(cid).then(function (n) {
          if (S.cid!==cid) return;
          toast('清掉了 ' + n + ' 筆索引'); MM.render();
        },()=>{ if(S.cid===cid){b.disabled=false;toast('儲存空間目前無法清除索引，請重試。');} });
        return;
      case 'mode':
        reset(cid);
        const choice=b.getAttribute('data-v');
        V.setCfg({mode:choice});
        MM.render();
        toast(V.cfg().mode!==choice || V.policyStatus?.(cid)?.local ? '設定未儲存，暫時只用本機' :
          choice==='local' ? '只用本機的向量' : '能用你的 AI 就用');
        return;
      case 'try': {
        const input=document.getElementById('mv-q'), box=document.getElementById('mv-res');
        if (!visible || S.revoked || !input || !box || window.WOS?.isCurrentProfile?.()===false) return;
        const q=input.value.trim();
        if (!q) { toast('先打一句話'); return; }
        if (request && cid===ui.cid && ui.q.trim()===q) return;
        cancelSearch();
        ui={cid,q:input.value};
        const current=request=new AbortController();
        const active=()=>visible && !S.revoked && S.cid===cid && request===current &&
          !current.signal.aborted && box.isConnected && input.value.trim()===q && window.WOS?.isCurrentProfile?.()!==false;
        box.setAttribute('aria-busy','true');
        box.innerHTML='<p class="mv-empty">找找看…</p>';
        Promise.resolve().then(()=>active()?V.search(cid,q,{limit:6,signal:current.signal}):[]).then(function(r){
          if (!active()) return;
          if (!V.allowed(cid)) r=[];
          box.innerHTML = r.length ? r.map(function (h) {
            return '<div class="mv-hit"><span class="mv-k">' + (h.type === 'mem' ? '記憶' : (h.sender === 'user' ? '你說' : esc(S.ch.name) + '說')) + '</span><span class="tx">' + esc(h.text) + '<small>' + fmtD(h.at) + '・相似度 ' + h.score.toFixed(2) + '・' + (h.via === 'api' ? '你的 AI' : '本機') + '</small></span></div>';
          }).join('') : '<p class="mv-empty">沒有找到意思相近的舊事' + (V.allowed(cid) ? '' : '（向量記憶或長期記憶關著）') + '</p>';
        }).catch(()=>{
          if (active()) box.textContent='暫時無法搜尋，請再試一次。';
        }).finally(()=>{
          if (request===current) {
            request=null;
            box.removeAttribute('aria-busy');
          }
        });
        return;
      }
    }
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-vm]'); if (!b || b.disabled) return;
    act(b.getAttribute('data-vm'), b);
  });
  document.addEventListener('input', function (e) {
    if (e.target?.id !== 'mv-q' || S.revoked) return;
    cancelSearch();
    ui={cid:S.cid,q:e.target.value};
  });
  document.addEventListener('keydown', function (e) {
    if (e.isComposing || e.keyCode===229 || e.repeat) return;
    if (e.key === 'Enter' && e.target && e.target.id === 'mv-q') { e.preventDefault(); var b = document.querySelector('[data-vm="try"]'); if (b) act('try', b); }
  });
  document.addEventListener('change', function (e) {
    if (e.target?.id!=='mv-model' || S.revoked || window.WOS?.isCurrentProfile?.()===false) return;
    cancelSearch();
    const requested=e.target.value.trim(), result=V.setCfg({model:requested});
    const stored=result?.model===requested && !V.policyStatus?.(S.cid)?.sourceBlocked;
    if (!stored) { e.target.value=V.cfg().model; toast('無法儲存，已保留原本的向量模型'); }
    else toast(requested ? '向量模型改成 '+requested+'，按「重建索引」換新' : '用預設的向量模型');
    const source=document.getElementById('mv-src');
    if (source) source.textContent=srcText(S.cid);
  });
})();
