import '../link-api.js';
import {h,set} from '../shared/markup.mjs';
import {fault} from '../shared/link-room.mjs';
import {initial} from './engine.mjs';
import {GlassDesk} from './glass.mjs';
import {Outing} from './outing.mjs';
import {CompanyMap,reason} from './company-map.mjs';
import {t} from './strings.mjs';
import {format} from './relay.mjs';
import {tool,chip} from './controls.mjs';
import {styling} from './workshop.mjs';
import {preview} from './portrait.mjs';
import {myPlants} from './garden.mjs';

const $=id=>document.getElementById('city-'+id);
const dock='新霓市・群組同行';
const same=(a,b)=>a&&b&&JSON.stringify(a)===JSON.stringify(b);
const places=n=>t(n===16?'最多 16 人':'最多 8 人');
function list(rooms,hint,large){
  if(hint)rooms=rooms.slice().sort((a,b)=>Number(b.room===hint)-Number(a.room===hint));
  return {title:dock,body:h`<div class="ct-boarding">
      <span>NEON CITY　/　02</span><h3>${t('城市接力')}</h3>
      <p>${t('一人在起點發出圖案，另一人在終點依規則重排。兩人都要留在現場。')}</p></div>
    <div class="ct-row"><b>${t('我的真人群組')}</b>${chip('refresh','重新整理','','plain','turn')}</div>
    ${rooms.length?h`<div class="ct-list">${rooms.map(r=>{
      const signal=r.outing;
      return h`<div class="ct-room" data-selected="${String(r.room===hint)}">
        <div class="ct-row"><b class="grow">${r.name}</b><small>${r.host?t('群主'):''}</small></div>
        <small>${signal?places(signal.capacity)+' · '+t('結束時間')+' · '+format(signal.until):t('目前沒有可加入的同行。')}</small>
        ${signal?.inside?h`<p>${t('你已入場，請從原分頁離開，或等候四十秒。')}</p>`:''}
        <div class="ct-actions">
          ${chip('glass','車站光窗',r.room,'','lamp')}
          ${r.myPlants?chip('my-plants','我種的花',r.room,'','tree'):''}
          ${signal&&!signal.inside?chip('style','選擇旅人',r.room,'strong','person'):''}
          ${r.host?signal?chip('finish','結束同行',r.room):chip('organize','開啟同行',r.room,'strong','map'):''}
        </div></div>`;
    })}</div>`:h`<p>${t('請先到聯機好友建立或加入真人群組。')}</p>`}
    <small>${t(large?'只有開場時已在群組的成員可以加入。':'群主開場後，原本就在群組的成員才能加入。最多八人同時在場。')}</small>`};
}
function review(form){
  const {mode,r}=form;
  if(mode==='my-plants'||mode==='check-remove')return myPlants(form);
  if(mode==='style'){
    const body=styling(form).body;
    return {title:'選擇旅人',body,actions:[chip('undo','還原'),chip('review','確認分享範圍','','strong','next')]};
  }
  if(mode==='review'){
    return {title:'確認分享範圍',body:h`<div class="ct-row"><canvas id="city-mirror" class="ct-chosen"></canvas>
      <div class="grow"><b>${r.name}</b><small>${places(r.outing.capacity)} · ${t('結束時間')} · ${format(r.outing.until)}</small></div></div>
      <div class="ct-note"><small>${t('你的顯示名稱')}</small><bdi id="city-label">${r.outing.asName}</bdi></div>
      <p>${t('同場群友會看見群組暱稱、旅人造型、遊戲位置、招呼和接力圖案。')}</p>
      <p>${t('從中央站出發。不讀取真實位置，不會分享你的手帳、角色或相簿。')}</p>
      <small>${t('離開後不再分享位置。關閉或切到背景會離場。斷線最遲四十秒後失效。')}</small>`,
      actions:chip('go','同意並入場','','strong','done')};
  }
  if(mode==='finish'){
    return {title:'結束同行',body:h`<b>${r.name}</b><p>${t('所有旅人將離場，本場共同進度無法再開啟。')}</p>`,
      actions:chip('end','確認結束','','strong','done')};
  }
  return {title:'開啟同行',body:h`<b>${r.name}</b>
    <p>${t(form.large?'只有開場時已在群組的成員可以加入。':'群主開場後，原本就在群組的成員才能加入。最多八人同時在場。')}</p>
    ${form.large?h`<div class="ct-note">
      <b id="ct-limit">${t('同時入場人數')}</b>
      <div class="ct-actions ct-seeds" role="group" aria-labelledby="ct-limit">
        ${[8,16].map(n=>h`<button type="button" class="ct-chip ${n===form.limit?'strong':''}"
          data-city="capacity" data-key="${n}" aria-pressed="${String(n===form.limit)}">${places(n)}</button>`)}
      </div>
      <small role="status">${t('海岸和列島共用名額。開場後無法更改上限。')}
        ${form.limit===16?t('十六人場需要新版餘溫。'):''}</small>
    </div>`:''}
    <p>${t('場次維持兩小時。開場不會自動入場、發送群聊訊息或扣除虹幣。')}</p>`,
    actions:chip('new','確認開場','','strong','done')};
}

export class Company{
  constructor(root,bridge){
    this.root=root;this.bridge=bridge;this.shared=true;this.gone=false;
    root.dataset.shared='lobby';
    const abort=this.abort=new AbortController();
    const listen=(el,name,fn)=>el.addEventListener(name,fn,{signal:abort.signal});
    listen(root,'click',e=>{
      if(this.map||!e.isTrusted)return;
      const b=e.target.closest('[data-city]');
      if(b&&!b.disabled){
        e.preventDefault();
        this.command(b);
      }
    });
    listen(root,'input',e=>{
      const el=e.target,i=el.dataset.feature;
      if(this.map||this.busy||i==null||this.form?.mode!=='style')return;
      this.form.face[Number(i)]=Number(el.value);
      document.getElementById('ct-o-'+i).value=String(Number(el.value)+1);
      preview($('mirror'),this.form.face);
    });
    // modal cancel does not bubble
    root.addEventListener('cancel',e=>{
      if(!this.map){e.preventDefault();this.back();}
    },{capture:true,signal:abort.signal});
    listen(window,'offline',()=>this.net?.retire(fault('NET')));
    listen(window,'pagehide',()=>this.shutdown());
    listen(document,'visibilitychange',()=>{if(document.hidden)this.shutdown();});
  }
  shutdown(){
    if(this.gone)return;
    if(this.net)this.net.notify=()=>{};
    this.net?.close();
    this.clear();
    this.bridge.close();
  }
  controls(){}
  error(e,msg){this.bridge.toast(msg,true);}
  translate(){if(this.map)this.map.translate();else this.paint();}
  back(){
    if(this.gone)return;
    if(this.map)return this.map.back();
    if(this.busy)return this.shutdown();
    if(this.desk)return this.glassCommand('gw-back');
    if(!this.form)return this.shutdown();
    if(this.form.mode==='check-remove'){this.form.mode='my-plants';delete this.form.plant;}
    else if(this.form.mode==='review')this.form.mode='style';
    else this.form=null;
    this.paint(false);
  }
  start(){
    if(this.net)this.net.notify=()=>{};
    this.net?.close();
    this.net=new Outing(window.WarmthLink,this.bridge.current,k=>this.event(k));
    this.run(()=>this.net.start());
  }
  refresh(){
    if(this.net?.active()&&!this.busy)this.net.wake(0);
  }
  async run(fn){
    if(this.gone||this.busy)return;
    this.busy=true;this.failure=null;
    this.paint();
    const net=this.net;
    try{await fn();}
    catch(e){if(!this.gone&&this.net===net){this.failure=e;this.form=null;}}
    finally{
      if(this.net===net&&!this.gone){
        this.busy=false;
        if(!this.map)this.paint();
      }
    }
  }
  event(kind){
    if(this.gone)return;
    if(kind==='closed'||kind==='left'){
      this.clear();
      this.failure=this.net.error||fault('AUTH');
      this.busy=false;this.form=null;
      this.paint(false);
    }else if(kind==='wall'||kind==='fitted'){
      let refresh=true;
      if(!this.desk)this.desk=new GlassDesk(this.net.wall);
      else refresh=this.desk.receive(this.net.wall,kind==='fitted');
      if(!this.busy&&refresh)this.paint();
    }else if(kind==='list'){
      if(this.form&&(!this.net.rooms.some(x=>same(this.form.r,x))||
          this.form.mode==='organize'&&this.form.large!==(this.net.maxCapacity===16))){
        this.form=null;this.failure=fault('LINK_COAST_STALE');
      }
      if(!this.busy&&!this.form)this.paint();
    }else if(kind==='enter'||kind==='state'&&!!this.map?.atlas!==!!this.net.data.harbor?.inside){
      this.map?.dispose();
      this.form=null;
      $('sheet')?.close();
      this.root.dataset.shared='inside';
      this.map=new CompanyMap(this.root,{...this.bridge,shared:true,net:this.net,close:()=>this.shutdown(),
        prefer:value=>{this.bridge.flat=value;this.bridge.prefer(value);}});
      const map=this.map;
      map.start().catch(()=>{if(!this.gone&&map===this.map)this.net.retire(fault('BAD_VIEW'));});
    }else if(kind==='state'||kind==='clock')this.map?.sync();
  }
  paint(keep=true){
    if(this.gone||this.map)return;
    this.root.dataset.shared='lobby';
    const error=this.failure,form=this.form,desk=this.desk,focused=keep&&desk?document.activeElement?.dataset:null;
    const {title,body,actions}=error?{title:dock,body:h`<p role="alert">${reason(error)}</p>`,
      actions:error.code==='LOGIN'||error.code==='AUTH'?'':chip('retry','重新讀取','','strong','turn')}:
      desk?desk.render():form?review(form):this.busy&&!this.net.anchor?{title:dock,body:''}:list(this.net.rooms,this.bridge.hint,this.net.maxCapacity===16);
    if(!$('sheet'))set(this.root,h`<dialog id="city-sheet" aria-labelledby="city-title"></dialog>`);
    const sheet=$('sheet'),top=keep?sheet.scrollTop:0;
    if(desk)sheet.dataset.wall=desk.mode;else delete sheet.dataset.wall;
    set(sheet,h`<div class="ct-heading">${tool('return',form||desk?'返回':'回到旅途手帳','back')}
      <h2 id="city-title" tabindex="-1">${t(title)}</h2></div>
      <div class="ct-body">${body}</div><div class="ct-footer">
        ${this.busy?h`<p role="status">${t('處理中…')}</p>`:
          actions?h`<div class="ct-actions">${actions}</div>`:''}</div>`);
    if(this.busy)for(const b of sheet.querySelectorAll('button:not([data-city="return"]),input'))b.disabled=true;
    if(!sheet.open)sheet.showModal();
    if(form?.face&&$('mirror'))preview($('mirror'),form.face);
    const target=focused?.city&&Array.from(sheet.querySelectorAll('button:not(:disabled)')).find(el=>
      el.dataset.city===focused.city&&el.dataset.key===focused.key);
    (target||$('title')).focus({preventScroll:true});
    sheet.scrollTop=top;
  }
  glassCommand(op,key){
    const {leave,keep,submit,focus}=this.desk.command(op,key);
    if(leave){
      this.desk=null;
      return this.run(()=>this.net.browse(null));
    }
    if(submit)return this.run(()=>this.net.submitWall(...submit));
    this.paint(keep===true);
    if(focus!=null)$('sheet')?.querySelector('.gw-cell[data-key="'+focus+'"]')?.focus({preventScroll:true});
  }
  command(b){
    const {city:op,key}=b.dataset,f=this.form,net=this.net;
    if(op==='return')return this.back();
    if(this.busy||this.gone)return;
    if(this.desk)return this.glassCommand(op,key);
    if(op==='glass'&&!f&&net?.rooms.some(r=>r.room===key))return this.run(()=>net.browse(key));
    if(op==='retry')return this.start();
    if(op==='refresh')return this.run(()=>net.retry());
    if(op==='my-plants'&&!f){
      const r=net.rooms.find(x=>x.room===key);
      if(!r?.myPlants)return;
      this.form={mode:op,r};
      return this.paint(false);
    }
    if(op==='check-remove'&&f?.mode==='my-plants'){
      const plant=f.r.myPlants.find(p=>String(p[0])===key);
      if(!plant)return;
      this.form={mode:op,r:f.r,plant};
      return this.paint(false);
    }
    if(op==='uproot'&&f?.mode==='check-remove'&&String(f.plant[0])===key){
      this.form=null;
      return this.run(async()=>{
        await net.uproot(f.r.room,f.plant);
        if(!this.gone&&net===this.net)this.bridge.toast(t('已收回這盆花。'));
      });
    }
    if(['organize','finish','style'].includes(op)){
      const r=net.rooms.find(x=>x.room===key);
      if(!r)return;
      this.form={mode:op,r,group:0,shared:true,face:initial().face,large:net.maxCapacity===16,limit:8};
      return this.paint(false);
    }
    if(!f)return;
    if(op==='capacity'&&f.mode==='organize'&&f.large&&['8','16'].includes(key)){
      f.limit=Number(key);
      this.paint(true);
      $('sheet')?.querySelector('[data-city="capacity"][aria-pressed="true"]')?.focus({preventScroll:true});
      return;
    }
    if(op==='new'&&f.mode==='organize'||op==='end'&&f.mode==='finish'){
      this.form=null;
      return this.run(()=>net.manage(f.r,op==='end',f.limit));
    }
    if(op==='go'&&f.mode==='review')return this.run(()=>net.enter(f.r,f.face));
    if(f.mode!=='style')return;
    if(op==='review')f.mode='review';
    if(op==='undo')f.face=initial().face;
    if(op==='trait-group')f.group=Number(key);
    if(op==='trait'){
      f.face[Number(b.dataset.feature)]=Number(key);
      preview($('mirror'),f.face);
      for(const el of b.parentElement.querySelectorAll('button'))el.setAttribute('aria-pressed',String(el===b));
      return;
    }
    this.paint(false);
  }
  clear(){
    this.map?.dispose();this.map=null;this.form=this.desk=null;
    $('sheet')?.close();
    this.root.replaceChildren();
  }
  dispose(){
    this.gone=true;this.abort.abort();this.net?.close();this.clear();
    delete this.root.dataset.shared;
  }
}
