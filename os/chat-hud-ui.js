/* The web panel lives on the shell, so changing screens never starts a second listener. */
(() => {
  'use strict';
  const H = window.WarmthChatHUD, device = window.YWDevice;
  if (!H || window !== top || window.WarmthChatHUDView) return;
  const icon = path => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
  const wave = icon('M3 10v4m4.5-8v12M12 3v18m4.5-14v10M21 10v4');
  const gear = icon('M4 7h7m4 0h5M4 17h4m4 0h8M15 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M12 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0');
  const cross = icon('M6 6l12 12M18 6 6 18');
  const arrow = icon('m6 9 6 6 6-6');
  let panel, sheet, target, moving, permission = '', lastRows = '';
  const el = (selector, parent=sheet) => parent.querySelector(selector);
  const field = name => el('[name="'+name+'"]');
  const clip = (n,lo,hi) => Math.max(lo,Math.min(n,hi));
  // Desktop Chromium can host the same panel in an always-on-top window. Only a
  // direct button press may request it. On close the DOM returns to the shell.
  let detached=null, toneObserver=null;
  function restorePanel() {
    if (!detached) return;
    const previous=detached;
    detached=null;
    toneObserver?.disconnect(); toneObserver=null;
    document.body.append(panel);
    if (!previous.closed) previous.close();
    reposition();
  }
  async function detach() {
    const {prefs:p}=H.status();
    let popup;
    try {
      popup=await window.documentPictureInPicture.requestWindow({
        width:Math.max(260,p.widthDp),height:p.compact?74:248
      });
      if (!sheet.open || !H.show()) { popup.close(); return; }
      const doc=popup.document;
      doc.title='餘溫 · 對話浮窗';
      doc.documentElement.lang='zh-Hant';
      doc.documentElement.className='yh-window';
      // Reuse the already-loaded local stylesheet, including when offline.
      const source=document.querySelector('link[href$="os/chat-hud.css"]')?.sheet;
      const css=doc.createElement('style');
      css.textContent=Array.from(source.cssRules,rule=>rule.cssText).join('\n');
      doc.head.append(css);
      function applyTone() {
        const theme=getComputedStyle(document.documentElement);
        for (const k of theme) if (k.startsWith('--wk-')) doc.documentElement.style.setProperty(k,theme.getPropertyValue(k));
        doc.body.style.fontFamily=getComputedStyle(document.body).fontFamily;
      }
      applyTone();
      toneObserver=new MutationObserver(applyTone);
      toneObserver.observe(document.documentElement,{attributes:true,attributeFilter:['class','style','data-wos-tone']});
      detached=popup;
      doc.body.append(panel);
      popup.addEventListener('pagehide',()=>{
        if (detached===popup) { restorePanel(); H.hide(); }
      },{once:true});
      close();
    } catch {
      restorePanel();
      if (popup && !popup.closed) popup.close();
      notice('這個瀏覽器目前無法開啟獨立浮窗，可使用站內浮窗。');
    }
  }
  function place(x,y) {
    if (!panel || panel.hidden || detached) return;
    const view = window.visualViewport;
    const w = view?.width || innerWidth, h = view?.height || innerHeight;
    const left = view?.offsetLeft || 0, top = view?.offsetTop || 0;
    const padding = parseFloat(getComputedStyle(panel).getPropertyValue('scroll-padding-top')) || 8;
    panel.style.left = left+clip(x<0?w-panel.offsetWidth-14:x,8,w-panel.offsetWidth-8)+'px';
    panel.style.top = top+clip(y<0?94:y,padding,h-panel.offsetHeight-10)+'px';
  }
  function reposition() {
    if (!panel || panel.hidden || moving) return;
    const {x,y} = H.status().prefs;
    place(x,y);
  }
  function mountPanel() {
    panel=document.createElement('aside');
    panel.id='yw-hud';
    panel.setAttribute('aria-label','AI 對話浮窗');
    panel.innerHTML=`<div class="yh-head">
      <div class="yh-grab" tabindex="0" title="拖動或按方向鍵移動浮窗" aria-label="移動浮窗">
        <i>${wave}</i><div><strong></strong><span role="status"></span></div>
      </div>
      <button data-fold>${arrow}</button>
      <button data-config aria-label="浮窗設定" title="浮窗設定">${gear}</button>
      <button data-hide aria-label="關閉浮窗" title="關閉並暫停自動顯示">${cross}</button>
    </div><div class="yh-lines" tabindex="0" aria-label="最近的訊息和工具步驟"></div><footer></footer>`;
    document.body.append(panel);
    const grip=el('.yh-grab',panel);
    grip.onpointerdown=e=>{
      if (!e.isPrimary || e.button!==0) return;
      const rect=panel.getBoundingClientRect();
      grip.setPointerCapture(e.pointerId);
      moving={id:e.pointerId,x:e.clientX-rect.left,y:e.clientY-rect.top};
    };
    grip.onpointermove=e=>{
      if (moving?.id!==e.pointerId) return;
      place(e.clientX-moving.x-(window.visualViewport?.offsetLeft||0),e.clientY-moving.y-(window.visualViewport?.offsetTop||0));
    };
    const keepPosition=()=>H.configure({x:panel.offsetLeft-(window.visualViewport?.offsetLeft||0),y:panel.offsetTop-(window.visualViewport?.offsetTop||0)});
    grip.onlostpointercapture=()=>{ if (moving) { moving=null; keepPosition(); } };
    grip.onkeydown=e=>{
      const d={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]}[e.key];
      if (!d) return;
      e.preventDefault();
      place(Math.max(0,panel.offsetLeft+d[0]),Math.max(0,panel.offsetTop+d[1]));
      keepPosition();
    };
    el('[data-fold]',panel).onclick=()=>{
      const s=H.configure({compact:!H.status().prefs.compact});
      if (detached) try { detached.resizeTo(detached.outerWidth,s.prefs.compact?108:290); } catch { /* Browser controls size */ }
    };
    el('[data-config]',panel).onclick=()=>open();
    el('[data-hide]',panel).onclick=H.hide;
    window.addEventListener('resize',reposition);
    window.visualViewport?.addEventListener('resize',reposition);
    window.visualViewport?.addEventListener('scroll',reposition);
  }
  function paint(s,rows) {
    if (sheet?.open) refresh(s);
    if (!s.visible) {
      restorePanel();
      if (panel && !panel.hidden) {
        moving=null; panel.hidden=true;
        for (const selector of ['strong','[role=status]','.yh-lines','footer']) el(selector,panel).replaceChildren();
        lastRows='';
      }
      return;
    }
    if (!panel) mountPanel();
    const p=s.prefs;
    panel.hidden=false;
    panel.style.width=p.widthDp+'px';
    panel.style.fontSize=p.fontSize+'px';
    panel.dataset.state=s.state;
    panel.classList.toggle('yh-active',s.busy);
    panel.classList.toggle('yh-small',p.compact);
    el('strong',panel).textContent=s.title || 'AI 對話';
    const status=el('[role=status]',panel);
    if (status.textContent!==s.status) status.textContent=s.status;
    const fold=el('[data-fold]',panel);
    fold.setAttribute('aria-expanded',String(!p.compact));
    fold.setAttribute('aria-label',fold.title=p.compact?'展開最近訊息':'只顯示進度');
    const list=el('.yh-lines',panel);
    const hash=JSON.stringify([p.compact,rows]);
    if (lastRows!==hash) {
      lastRows=hash;
      const follow=list.scrollHeight-list.clientHeight-list.scrollTop<18;
      list.replaceChildren();
      if (!p.compact && !rows.length) list.textContent='下一則訊息會出現在這裡。';
      for (const row of rows) {
        const line=document.createElement('div'), tag=document.createElement('b'), content=document.createElement('span');
        tag.textContent=row.role; content.textContent=row.text;
        line.append(tag,content); list.append(line);
      }
      if (follow) list.scrollTop=list.scrollHeight;
    }
    el('footer',panel).textContent=[s.model,'工具 '+s.tools+' 次',s.active>1?s.active+' 個回覆中':''].filter(Boolean).join('　·　');
    if (!moving) place(p.x,p.y);
  }

  const check=(key,name,note='')=>`<label><span>${name}${note?'<small>'+note+'</small>':''}</span><input role="switch" type="checkbox" name="${key}"></label>`;
  const range=(key,name,min,max,step)=>`<label class="yh-range"><span>${name}</span><input type="range" name="${key}" min="${min}" max="${max}" step="${step}"><output></output></label>`;
  const notice=text=>{el('.yh-note').textContent=text;};
  function refresh(s) {
    const p=s.prefs;
    for (const input of sheet.querySelectorAll('input')) {
      const k=input.name;
      if (input.type==='checkbox') input.checked=p[k];
      else {
        input.value=p[k];
        input.nextElementSibling.textContent=p[k]+({maxLines:' 則',summaryChars:' 字'}[k]||' px');
      }
    }
    field('summaryChars').disabled=!p.summaryEnabled;
    const linked = p.filter==='bound' && !!p.boundChatId;
    const scope=field('scope');
    scope.querySelector('[value="bound"]').hidden=!linked;
    scope.value=linked?'bound':p.filter==='all'?'all':'next';
    el('[data-bind]').hidden=!target;
    if (target) el('[data-bind]').textContent='在「'+String(target.title||'此對話').slice(0,24)+'」開啟';
    el('[data-sync]').disabled=!s.id || s.busy;
    el('[data-digest]').disabled=!s.count;
    el('[data-switch]').textContent=s.visible?'暫時關閉':p.enabled?'顯示浮窗':'開啟並顯示';
    el('.yh-state').textContent=!p.enabled?'尚未開啟':device?.privacy?.paused?'裝置功能已暫停':
      s.dismissed?'已收起，點「顯示浮窗」恢復':(s.title?s.title+' · ':'')+s.status;
    el('.yh-pip').hidden=!!detached || !window.documentPictureInPicture?.requestWindow || s.android || !matchMedia('(any-pointer:fine)').matches;
    el('.yh-native').hidden=!s.android;
    el('[data-check]').textContent=[s.listening?'正在接收本機聊天事件':'尚未接收聊天事件',
      s.saved?'設定可用':'設定無法儲存',s.active+' 個回覆進行中',s.count+' 則暫存'].join(' · ');
    if (s.android) {
      const info=el('[data-permission]');
      info.hidden=permission==='unavailable' || !p.android || (device.privacy.enabled('overlay') && permission==='granted');
      info.textContent=!device.privacy.enabled('overlay')?'啟用裝置的懸浮泡泡並檢查權限':'開啟系統懸浮窗權限';
      el('.yh-perm').textContent=permission==='unavailable'?'這個 App 版本只支援站內浮窗。':!p.android?'':s.nativeFailure?'原生浮窗無法顯示，請檢查權限和 App 版本。':
        info.hidden?'已授權，切換到其他 App 時可顯示。':'目前只在餘溫內顯示。';
    }
    if (!s.saved) notice('瀏覽器無法儲存設定，本次仍可使用。');
  }
  async function checkPermission() {
    if (!sheet?.open || !H.status().android) return;
    const result=await device.overlay.status();
    permission=result.permission || '';
    field('android').disabled=!result.chatHud;
    if (!result.chatHud) permission='unavailable';
    if (sheet?.open) refresh(H.status());
  }
  function mountSheet() {
    sheet=document.createElement('dialog');
    sheet.id='yw-hud-settings';
    sheet.setAttribute('aria-labelledby','yh-title');
    sheet.innerHTML=`<header><i>${wave}</i><div><h2 id="yh-title">對話浮窗</h2><p class="yh-state"></p></div>
      <button aria-label="關閉設定" data-done>${cross}</button></header>
      <div class="yh-scroll">
        <button data-bind class="yh-primary"></button>
        <section>
          ${check('enabled','啟用對話浮窗','只顯示餘溫內的 AI 對話')}
          <label>跟隨對話<select name="scope"><option value="next">下一個回覆的對話</option><option value="bound">已綁定的對話</option><option value="all">所有 AI 對話</option></select></label>
          ${check('autoOpen','回覆時自動顯示','回覆結束 5 秒後收起')}
          ${check('compact','只顯示進度','關閉後會列出訊息和工具步驟')}
        </section>
        <h3>浮窗外觀</h3>
        <section>
          ${range('widthDp','寬度',180,420,10)}
          ${range('fontSize','字體',10,16,1)}
          ${range('maxLines','保留訊息',3,20,1)}
          <button data-reset>重設浮窗位置</button>
        </section>
        <h3>訊息摘要</h3>
        <section>
          ${check('summaryEnabled','自動摘錄長回覆','只在本機截取重點句，不會傳給模型')}
          ${range('summaryChars','長度門檻',200,4000,100)}
          <div class="yh-actions"><button data-sync>讀取最近訊息</button><button data-digest>摘錄長回覆</button></div>
        </section>
        <section class="yh-pip" hidden>
          <button data-pop>在桌面獨立顯示</button>
          <small>切換到其他視窗時仍可看見浮窗。展開後也會顯示訊息。</small>
        </section>
        <div class="yh-native" hidden>
          <h3>Android</h3><section>
          ${check('android','顯示在其他 App 上層','展開時，訊息也會顯示在其他 App 上。')}
          <button data-permission></button><small class="yh-perm"></small>
          </section>
        </div>
        <details><summary>檢查浮窗狀態</summary><small data-check></small></details>
        <p class="yh-help">拖曳標題可移動浮窗。點浮窗上的 × 會暫停自動顯示，回到這裡即可恢復。</p>
      </div>
      <p class="yh-note" role="status"></p>
      <footer><button data-switch class="yh-primary"></button><button data-done>完成</button></footer>`;
    document.body.append(sheet);
    sheet.oncancel=abortRead;
    sheet.onclose=()=>{if (!sheet.open) {abortRead();target=null;el('[data-bind]').textContent='';el('.yh-state').textContent='';}};
    sheet.addEventListener('click',e=>{
      if (e.target===sheet) {
        const b=sheet.getBoundingClientRect();
        if (e.clientX<b.left || e.clientX>b.right || e.clientY<b.top || e.clientY>b.bottom) close();
      }
      if (e.target.closest('[data-done]')) close();
    });
    sheet.oninput=e=>{
      const k=e.target.name;
      if (!k) return;
      notice('');
      if (k==='scope') H.configure({filter:e.target.value==='all'?'all':'bound',boundChatId:''});
      else H.configure({[k]:e.target.type==='checkbox'?e.target.checked:Number(e.target.value)});
      if (k==='android') checkPermission();
    };
    el('[data-pop]').onclick=detach;
    el('[data-bind]').onclick=()=>{
      if (!target) return;
      H.configure({enabled:true});
      H.bind(target.id,target.title);
      showPanel();
    };
    el('[data-switch]').onclick=()=>{
      if (!H.status().visible) showPanel();
      else { H.hide(); close(); }
    };
    el('[data-sync]').onclick=async()=>{
      notice('正在讀取本機訊息…');
      const btn=el('[data-sync]'), n=++syncAttempt;
      btn.disabled=true;
      const ok=await H.sync();
      if (n!==syncAttempt || !sheet.open) return;
      if (ok) {H.configure({compact:false});close();}
      else {
        const s=H.status();
        btn.disabled=!s.id || s.busy;
        notice('對話有更新或暫時無法讀取，請再試一次。');
      }
    };
    el('[data-digest]').onclick=()=>{
      if (H.digest()) close();
      else notice('目前沒有超過 200 字的 AI 回覆。');
    };
    el('[data-reset]').onclick=()=>{ H.configure({x:-1,y:-1}); notice('已移回右上角。'); };
    el('[data-permission]').onclick=async()=>{
      if (device.privacy.paused) return notice('請先在「這台手機」解除全部暫停。');
      device.privacy.set('overlay',true);
      await checkPermission();
      if (permission!=='granted') await device.permission.request('overlay');
      await checkPermission();
    };
    document.addEventListener('visibilitychange',()=>{ if (!document.hidden) checkPermission(); });
    device?.on?.('caps',checkPermission);
  }
  function showPanel() {
    if (!H.show()) return notice('請先檢查目前身分及裝置的隱私暫停設定。');
    close();
  }
  let syncAttempt=0;
  function abortRead() { syncAttempt++; H.cancelRead?.(); }
  function open(chat) {
    abortRead();
    restorePanel();
    if (!sheet) mountSheet();
    target=chat?.id?chat:null;
    notice('');
    refresh(H.status());
    if (!sheet.open) sheet.showModal();
    el('.yh-scroll').scrollTop=0;
    checkPermission();
  }
  function close() { if (sheet?.open) {abortRead();sheet.close();} }
  window.WarmthChatHUDView=Object.freeze({paint,open,close});
})();
