import {Coast} from './app.mjs';
import {set} from '../shared/markup.mjs';
import {frameAt} from './glass.mjs';
import {jobs} from './jobs.mjs';
import {light} from './engine.mjs';
import {timeplate} from './controls.mjs';
import {preview} from './portrait.mjs';
import {t} from './strings.mjs';
import * as team from './relay.mjs';

const $=id=>document.getElementById('city-'+id);
const shared=new Set(['back','exit','skip','close','mode','pad','step','minus','plus','left','right','north',
  'vista','zone','area','nearest','active','walk','ride','index','rail','jobs','job','crew','wave','spot','line','help','time']);
const code={
  LINK_GLASS_ACCESS:'目前沒有街區權限。',
  LINK_GLASS_HOST:'請由群主開啟街區。',
  LINK_GLASS_STALE:'街區已更新，請重新選窗。',
  LINK_GLASS_DAY:'每日窗已換題，請重新選窗。',
  LINK_GLASS_PATTERN:'橫列與提示不符，請重新讀取。',
  LINK_GLASS_INPUT:'請重新核對操作。',
  LINK_COAST_SLOW:'請稍候再做下一個動作。',
  LINK_COAST_TURN:'此訊號已結束，請選新的接力。',
  LINK_COAST_DONE:'這份接力已完成。',
  LINK_COAST_ORDER:'圖案順序需要調整。',
  LINK_COAST_INPUT:'請重新核對操作。',
  LINK_COAST_PATH:'請先抵達指定地點。',
  LINK_COAST_NAME:'顯示名稱已變更，請重新確認。',
  LINK_COAST_STALE:'場次已更新，請重新選擇。',
  LINK_COAST_OPEN:'場次已更新，請重新選擇。',
  LINK_COAST_SEAT:'你已入場，請從原分頁離開，或等候四十秒。',
  LINK_COAST_FULL:'本場已有八人。',
  LINK_COAST_EMPTY:'需要至少一位可邀請的群友。',
  LINK_COAST_GONE:'已離場或同行已結束。',
  LINK_COAST_ACCESS:'已離場或同行已結束。',
  LINK_COAST_SEQ:'位置已更新，請重新入場。',
  LINK_RATE:'操作次數已達上限，請稍後再試。',
  PLAN:'地圖版本不同，請更新餘溫。',
  LOGIN:'請先登入餘溫雲端帳號。',
  MISSING:'同行服務尚未提供，請稍後再試。',
  BAD_VIEW:'無法確認地圖，請重新整理。',
  AUTH:'身分已變更，請重新開啟。',
  UNCERTAIN:'未收到確認，請重新讀取。'
};
export const reason=e=>t(code[e?.code]||'連線中斷。請連網後重新讀取。');
export class CompanyMap extends Coast{
  constructor(root,bridge){
    const {net}=bridge;
    super(root,team.projection(net.data,net.time()),bridge);
    this.tick=setInterval(()=>this.timers(),500);
  }
  get net(){return this.bridge.net;}
  get world(){return this.net.data;}
  get now(){return this.net.time();}
  paint(){
    super.paint();
    const box=$('status');
    box.querySelector('.ct-route')?.remove();
    const el=document.createElement('div');
    set(el,team.where(this.world,this.now,this.city));
    box.prepend(el.firstElementChild);
    this.root.dataset.peers=String(this.world.players.length);
    this.root.dataset.done=String(this.city.done.length);
    this.root.setAttribute('aria-label',t('新霓市・群組同行'));
    const count=this.root.querySelector('.ct-dock [data-city=crew] span');
    count.textContent=t('同行')+' '+this.world.players.length;
    this.greetings();
    this.timers();
  }
  greetings(){
    const voices=this.world.players.filter(p=>p.id!==this.world.me&&team.says(p,this.now))
      .sort((a,b)=>Date.parse(b.gestured)-Date.parse(a.gestured)).slice(0,2);
    const signature=JSON.stringify(voices.map(p=>[p.name,team.says(p,this.now),p.gestured]));
    if(this.calls===signature)return;
    this.calls=signature;
    const el=$('shouts');
    el.replaceChildren(...voices.map(p=>{
      const tag=document.createElement('div'),who=document.createElement('bdi');
      who.textContent=p.name;tag.append(who,' · '+team.says(p,this.now));
      return tag;
    }));
  }
  timers(){
    if(this.gone||!this.world)return;
    if($('shouts').childElementCount)this.greetings();
    if(!this.root.querySelector('[data-until]'))return;
    for(const clock of this.root.querySelectorAll('[data-until]')){
      const n=Math.max(0,Math.ceil((Date.parse(clock.dataset.until)-this.now)/1000));
      const value=Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
      if(clock.textContent!==value)clock.textContent=value;
    }
  }
  sync(){
    const ack=this.net.ack,prev=this.city;
    if(this.world.same){
      const before=light(prev);
      prev.clock=Math.max(0,Math.floor((this.now-Date.parse(this.world.start))*.0012));
      const after=light(prev);
      if(after.shown!==before.shown)set($('time'),timeplate(prev));
      if(after.period!==before.period)this.view.invalidate();
      return;
    }
    const next=team.projection(this.world,this.now,prev);
    this.trip=next;
    this.paint();
    // A peer update must never interrupt a confirmed step or ride.
    if(ack&&['walk','ride'].includes(ack.op))this.view.update(this.city,ack.op,ack.payload);
    else{
      this.view.city=this.city;
      this.view.invalidate();
    }
    if(this.form?.action==='index')this.redrawMap?.();
    else if(this.form&&!ack&&['jobs','job','crew','sort','spot','time','help'].includes(this.form.action)){
      // Update only a live panel. Keep the player's answer, keyboard focus
      // and scroll position. An expired turn cannot select a replacement.
      const el=document.activeElement,was=el?.dataset?.city,k=el?.dataset?.key;
      this.show(true);
      if(was)Array.from(this.sheet.querySelectorAll('[data-city]')).find(b=>b.dataset.city===was&&b.dataset.key===k)?.focus({preventScroll:true});
    }
    if(!ack&&prev.done.length!==this.city.done.length&&!this.form)this.message(t('這份接力已完成。'));
  }
  model(){
    const f=this.form,d=this.world;
    switch(f.action){
      case 'jobs':return team.offers(d,f,this.now);
      case 'job':return team.offer(d,this.now,jobs[f.id],this.paths.distance);
      case 'sort':return team.arrange(d,this.now,f);
      case 'crew':return team.crew(d,this.now);
      case 'wave':return team.greetings();
      case 'help':case 'time':return team.info(d,this.net.seat.name);
      case 'spot':{
        const m=super.model();
        return {...m,body:[m.body,frameAt(d.gallery,f.id)]};
      }
      case 'index':case 'rail':case 'line':return super.model();
      default:throw Error('unsupported');
    }
  }
  show(keep){
    super.show(keep);
    for(const el of this.sheet.querySelectorAll('[data-portrait]'))preview(el,this.world.players[Number(el.dataset.portrait)].face);
    this.timers();
  }
  async commit(op,payload){
    if(this.blocked||this.view.motion||!['walk','ride','wave','signal','stop','deliver'].includes(op))return false;
    if(['walk','ride'].includes(op)){
      const me=team.self(this.world);
      if(me.relay&&Date.parse(me.relay.until)>this.now&&!confirm(t('移動會收回目前的接力訊號。繼續嗎？')))return false;
      this.net.guard();
    }
    this.saving=true;this.controls(true);
    try{
      await this.net.move(op,payload);
      if(this.gone)return false;
      this.dismiss();
      if(op==='signal')this.open('job',payload.job);
      if(op==='deliver')this.open('job',payload.job);
      if(op==='wave')this.message(t('已送出招呼。'));
      return true;
    }catch(e){
      if(!this.gone)this.message(reason(e),true);
      return false;
    }finally{
      this.saving=false;
      if(!this.gone)this.controls(false);
    }
  }
  async act(action,value,b){
    if(this.blocked)return;
    if(shared.has(action))return super.act(action,value,b);
    this.release();
    if(this.view.motion)this.view.finish();
    const f=this.form;
    switch(action){
      case 'leave':return this.bridge.close();
      case 'visit':{
        const p=this.world.players.find(x=>x.id===value);
        if(!p||p.cell===this.city.at)return this.show(true);
        return this.go(p.cell);
      }
      case 'signal':return this.commit('signal',{job:Number(value)});
      case 'stop':return this.commit('stop',{turn:value});
      case 'greet':return this.commit('wave',{code:Number(value)});
      case 'sort':return this.open('sort',null,{turn:value,order:[]});
      case 'symbol':case 'clear':{
        if(f?.action!=='sort')return;
        const i=Number(value);
        if(action==='clear')f.order=[];
        else if(f.order.includes(i))f.order.splice(f.order.indexOf(i),1);
        else f.order.push(i);
        const focus=b?.matches(':focus-visible');
        $('feedback').hidden=true;
        const box=document.getElementById('ct-board');
        set(box,team.board(f));
        if(focus)box.querySelector('[data-key="'+i+'"]')?.focus({preventScroll:true});
        this.sheet.querySelector('[data-city="submit"]').disabled=f.order.length!==4;
        return;
      }
      case 'submit':{
        const p=team.signals(this.world,this.now).find(p=>p.relay.id===value);
        if(!p||f?.turn!==value||f.order.length!==4)return this.show(true);
        return this.commit('deliver',{job:p.relay.job,turn:value,order:f.order.slice()});
      }
    }
  }
  dispose(){
    clearInterval(this.tick);
    delete this.root.dataset.peers;delete this.root.dataset.done;
    super.dispose();
  }
}
