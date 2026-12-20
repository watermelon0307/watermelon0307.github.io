import {h,set} from '../shared/markup.mjs';
import {t,error,capName} from './strings.mjs';

const W=window.WOS,A=window.YWApps,kit=window.YWDevKit;
export const api=(op,body)=>W.api('/api/core/extensions/'+op,body?{body}:undefined);
export function signature(pkg,pin) {
  return h`<div class="stamp"><strong>${pkg.sdk.id} · v${pkg.sdk.version}</strong>
    <small>SHA-256</small><code dir="ltr">${pin}</code></div>`;
}
export const capabilities=m=>m.permissions.length
  ?h`<div class="tags">${m.permissions.map(k=>h`<span>${capName(k)}</span>`)}</div>`
  :h`<small>${t('未要求任何能力')}</small>`;
function makeBox(el,pkg,opts) {
  return A.run(el,pkg.html,{title:pkg.name,sdk:opts.info,onChannel:opts.channel,
    onError:()=>opts.status(t('程式發生錯誤')),onBlocked:()=>opts.status(t('已攔下外部資源'))});
}
export function preview(el,pkg,status) {
  let last=0;
  return makeBox(el,pkg,{info:{...pkg.sdk,preview:true},status,
    channel(port){
      port.onmessage=({data:m})=>{
        if(!m || m.id!==last+1)return;
        last=m.id;
        let problem='invalid_request';
        try {
          kit.check(kit.record(m,['id','cap','data']) && pkg.sdk.permissions.includes(m.cap),'permission_denied');
          const req=kit.request(m.cap,m.data,Date.now());
          status(t('只預覽，未寫入')+' · '+capName(m.cap)+'\n'+req.title+'\n'+(req.text||new Date(req.due).toLocaleString()));
          problem='preview';
        }catch(err){status(error(err));}
        port.postMessage({id:m.id,error:problem});
      };
    }});
}

export function launch(el,aid) {
  const owner=W.draftOwner();
  let visible=false,dead=false,round=0,runner=null,active=null,timer,expire,review,current;
  const alive=r=>r===round && !dead && visible && W.isCurrentProfile() && W.draftOwner()===owner;
  const done=key=>api('close',{key}).catch(()=>{});
  const $=q=>el.querySelector(q);
  const manage=()=>W.go('Developer.html#'+aid);
  const manageButton=h`<button type="button" data-manage>${t('開發者控制台')}</button>`;
  function status(msg) {
    const p=$('[data-status]');
    if(p){p.hidden=!msg;p.textContent=msg||'';}
  }
  function clear() {
    round++;current=null;
    clearTimeout(timer);clearTimeout(expire);
    if(review?.open)review.close();
    review=null;
    runner?.stop();runner=null;
    if(active)done(active.key);
    active=null;
    el.replaceChildren();
  }
  function stop() {
    if(dead)return;
    dead=true;
    clear();
    while(off.length)off.pop()?.();
    window.removeEventListener('storage',changed);
  }
  async function render(reason='') {
    clear();
    const r=round;
    if(!alive(r))return;
    set(el,h`<p role="status">${t('正在核對版本…')}</p>`);
    try {
      const app=await api('inspect/'+aid);
      if(!alive(r))return;
      kit.check(app.enabled,'disabled',409);
      const pkg=A.exportObj(aid),meta=A.meta(aid);
      kit.check(pkg && meta && kit.source(meta)===(app.source??'') && await kit.digest(pkg)===app.pin,'changed',409);
      if(meta.seal)await window.YWRelease.handoff.authorize(pkg,meta.seal,meta.handoffs);
      if(!alive(r))return;
      current={app,pkg};
      set(el,h`<div class="gate stack">
        <small class="kicker">WARMTH SDK / 01</small>
        <h2>${t('這次允許哪些請求？')}</h2>
        ${reason&&h`<p role="alert" class="danger">${reason}</p>`}
        ${signature(pkg,app.pin)}
        <p>${t('每筆新增仍需你確認。關閉、切到背景或超過 30 分鐘後，本次授權與暫存內容會清除。')}</p>
        <p class="warn">${t('只執行你信任的程式。請勿輸入帳密或私人資料。')}</p>
        ${app.sdk.permissions.length?app.sdk.permissions.map(cap=>h`<label class="check">
          <input type="checkbox" value="${cap}"><span>${capName(cap)}<small>${cap}</small></span></label>`):capabilities(app.sdk)}
        <button type="button" class="ink" data-start>${t('開啟這一次')}</button>${manageButton}
      </div>`);
    }catch(err){
      if(!alive(r))return;
      set(el,h`<div class="gate stack"><h2>${t('未開啟應用')}</h2>
        <p role="alert">${error(err)}</p>${manageButton}
        <button type="button" data-retry>${t('重試')}</button></div>`);
    }
  }
  async function start(r) {
    if(!alive(r)||!current)return;
    const {app,pkg}=current;current=null;
    const grants=Array.from(el.querySelectorAll('input:checked'),i=>i.value);
    set(el,h`<p role="status">${t('正在核對版本…')}</p>`);
    try {
      const lease=await api('launch',{aid,pin:app.pin,generation:app.generation,permissions:grants});
      if(!alive(r)){done(lease.key);return;}
      active=lease;
      set(el,h`<div class="running">
        <div class="flex pad"><small>SDK 1 · ${app.sdk.id}</small>
          <button type="button" data-stop>${t('關閉並撤銷')}</button></div>
        <p hidden data-status role="status"></p>
        <div class="frame"></div>
        <dialog aria-labelledby="ask-title"></dialog></div>`);
      review=$('dialog');
      timer=setTimeout(()=>{if(alive(r))render(t('授權已失效'));},Math.max(0,lease.expires-Date.now()));
      runner=makeBox($('.frame'),pkg,{info:{...pkg.sdk,permissions:grants,preview:false},status,
        channel(port){connect(port,lease,r,app);}});
    }catch(err){if(alive(r))render(error(err));}
  }
  function connect(port,{key},r,app) {
    let last=0,busy=false;
    const answer=(id,ok,reason='denied')=>{
      if(alive(r))port.postMessage(ok?{id,ok:true}:{id,error:reason});
      busy=false;
    };
    port.onmessage=async({data:m})=>{
      if(!alive(r)||!m||typeof m!=='object'||m.id!==last+1)return;
      const id=++last;
      if(busy){port.postMessage({id,error:'busy'});return;}
      busy=true;
      let stage;
      try {
        kit.check(kit.record(m,['id','cap','data']),'invalid_request');
        const clean=kit.request(m.cap,m.data,Date.now());
        stage=await api('review',{key,cap:m.cap,data:clean});
        if(!alive(r))return;
      }catch(err){
        if(!alive(r))return;
        status(error(err));
        if(err.message==='session_closed')return render(error(err));
        return answer(id,false,['invalid_request','permission_denied','rate_limit'].includes(err.message)?err.message:'denied');
      }
      const {data,cap,ticket,expires}=stage,dialog=review;
      let settled=false;
      async function settle(allow) {
        if(!alive(r)||settled)return;
        settled=true;clearTimeout(expire);
        if(dialog.open)dialog.close();
        dialog.replaceChildren();
        status(t('正在處理…'));
        try{
          const {saved}=await api('decide',{key,ticket,allow});
          if(!alive(r))return;
          status(t(saved?'已新增':'已拒絕'));
          answer(id,saved===true);
        }catch(err){
          if(!alive(r))return;
          // Only the OS receives specific file errors or a possible lost reply.
          // No name collisions or execution details are sent to the package.
          status(err.status===409||err.status===400?error(err):t('未收到結果，請先查操作紀錄。'));
          answer(id,false);
          if(err.message==='session_closed')render(error(err));
        }
      }
      set(dialog,h`<div class="stack"><small class="kicker">WARMTH OS / SDK 1</small>
        <h2 id="ask-title">${capName(cap)}</h2>
        <b>${app.sdk.id} · v${app.sdk.version}</b>
        <div class="sheet"><strong dir="auto">${data.title}</strong>
          <pre dir="auto">${data.text||new Date(data.due).toLocaleString()}</pre>
          ${data.due?h`<small>${new Date(data.due).toISOString()}</small>`:''}
        </div>
        <small>${t('到期時間')} · ${new Date(expires).toLocaleTimeString()}</small>
        <label class="check"><input type="checkbox" data-ack>${t('已核對以上內容')}</label>
        <div class="flex">
          <button type="button" autofocus data-deny>${t('拒絕')}</button>
          <button type="button" class="ink" data-approve disabled>${t('僅新增這一筆')}</button>
        </div></div>`);
      const ack=$('[data-ack]'),yes=$('[data-approve]');
      ack.onchange=()=>{yes.disabled=!ack.checked;};
      yes.onclick=e=>{if(e.isTrusted&&ack.checked)settle(true);};
      $('[data-deny]').onclick=()=>settle(false);
      dialog.oncancel=e=>{e.preventDefault();settle(false);};
      try{dialog.showModal();}catch{return settle(false);}
      expire=setTimeout(()=>settle(false),Math.max(0,expires-Date.now()));
    };
  }
  function act(event) {
    const b=event.target.closest('button');
    if(!b||!visible||dead)return;
    if(b.hasAttribute('data-manage'))manage();
    if(b.hasAttribute('data-stop')||b.hasAttribute('data-retry'))render();
    if(b.hasAttribute('data-start')&&event.isTrusted)start(round);
  }
  function changed(event) {
    if(!visible||dead)return;
    if(event?.key && !/warmth\.(?:myapps?$|myapp\.|local\.sdk\.)/.test(event.key))return;
    if(event?.key && event.key.includes('myapp.data.'))return;
    if(event?.detail?.aid && event.detail.aid!==aid)return;
    render(t('授權已失效'));
  }
  const off=[];
  el.addEventListener('click',act);
  off.push(()=>el.removeEventListener('click',act));
  off.push(W.onVisibility(on=>{visible=on;if(on)render();else clear();}));
  off.push(W.listenHost('warmth:sdk:changed',changed));
  off.push(W.onOwnerChange(stop));
  window.addEventListener('storage',changed);
  return {stop};
}
