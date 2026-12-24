import {Coast} from './app.mjs';
import {set} from '../shared/markup.mjs';
import {frameAt} from './glass.mjs';
import {jobs} from './jobs.mjs';
import {light} from './engine.mjs';
import {timeplate} from './controls.mjs';
import {preview} from './portrait.mjs';
import {t} from './strings.mjs';
import {atlas,solve} from './islands.mjs';
import {jobs as repairs} from './tide-work.mjs';
import {tide} from './tide-engine.mjs';
import {nearest,places} from './tide-panels.mjs';
import {harborPlan,openSignals,survey} from './harbor-model.mjs';
import * as harbor from './harbor.mjs';
import * as team from './relay.mjs';
import {action as consent,activeSign,meetingAction,platform,districtCard} from './meet-model.mjs';
import {uuid} from '../shared/uuid.mjs';
import {stationPanel,route,stampFile} from './meet.mjs';
import {gardenPanel,stationBed} from './garden.mjs';
import {preparePlant,bed} from './garden-model.mjs';

const $=id=>document.getElementById('city-'+id);
const shared=new Set(['back','exit','skip','close','mode','pad','step','minus','plus','left','right','north',
  'vista','zone','area','nearest','active','walk','ride','index','rail','jobs','job','crew','harbor','return','wave','spot','line','help','time']);
const code={
  LINK_GARDEN_GROWN:'你已在本站種過花。',
  LINK_GLASS_ACCESS:'目前沒有街區權限。',
  LINK_GLASS_HOST:'請由群主開啟街區。',
  LINK_GLASS_STALE:'街區已更新，請重新選窗。',
  LINK_GLASS_DAY:'每日窗已換題，請重新選窗。',
  LINK_GLASS_PATTERN:'橫列與提示不符，請重新讀取。',
  LINK_GLASS_INPUT:'請重新核對操作。',
  LINK_COAST_PLAN:'地圖版本不同，請更新餘溫。',
  LINK_COAST_PUZZLE:'還差一點，請核對線索後再試。作答已保留。',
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
  LINK_COAST_PARTY_FULL:'十六個名額已滿，請等有人離場再試。',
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
    super(root,team.projection(net.data,net.time()),bridge,net.data.harbor?.inside?atlas:null);
    this.stamps=this.world.meet?.stamps;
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
    const meeting=!this.atlas&&!team.signals(this.world,this.now).length&&route(this.world,this.now);
    set(el,this.atlas?harbor.where(this.world,this.now):meeting||team.where(this.world,this.now,this.city));
    box.prepend(el.firstElementChild);
    this.root.dataset.peers=String(this.world.players.length);
    this.root.dataset.done=String(this.city.done.length);
    this.root.setAttribute('aria-label',t(this.atlas?'雙岸修復':'新霓市・群組同行'));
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
    if(this.atlas&&this.form?.action==='game'&&this.sheet.querySelector('#city-puzzle')&&
      !harbor.validGame(this.world,this.now,this.form))return this.show(true);
    if(this.form&&['stations','check-sign'].includes(this.form.action)&&
      Array.from(this.sheet.querySelectorAll('[data-sign-until]')).some(el=>Date.parse(el.dataset.signUntil)<=this.now))
      return this.show(true);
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
      const before=light(prev),phase=this.atlas&&tide(prev.clock).phase;
      prev.clock=Math.max(0,Math.floor((this.now-Date.parse(this.world.start))*.0012));
      const after=light(prev);
      if(after.shown!==before.shown)set($('time'),(this.atlas?.timeplate||timeplate)(prev));
      if(after.period!==before.period||after.sky!==before.sky||this.atlas&&phase!==tide(prev.clock).phase){
        this.view.invalidate();
        this.redrawMap?.();
        if(this.atlas&&['time','help'].includes(this.form?.action))this.show(true);
      }
      return;
    }
    const next=team.projection(this.world,this.now,prev);
    this.trip=next;
    this.paint();
    // A peer update must never interrupt a confirmed step or ride.
    const motion={hike:'walk',sail:'ride'}[ack?.op]||ack?.op;
    if(['walk','ride'].includes(motion))this.view.update(this.city,motion,ack.payload);
    else{
      this.view.city=this.city;
      this.view.invalidate();
    }
    if(this.form?.action==='index')this.redrawMap?.();
    else if(this.form&&!ack&&['jobs','job','crew','sort','spot','time','help','stations','check-sign','garden','check-plant'].includes(this.form.action)){
      // Update only a live panel. Keep the player's answer, keyboard focus
      // and scroll position. An expired turn cannot select a replacement.
      const el=document.activeElement,was=el?.dataset?.city,k=el?.dataset?.key;
      this.show(true);
      if(was)Array.from(this.sheet.querySelectorAll('[data-city]')).find(b=>b.dataset.city===was&&b.dataset.key===k)?.focus({preventScroll:true});
    }
    const mask=this.world.meet?.stamps;
    if(!ack&&Number.isInteger(this.stamps)&&(mask&~this.stamps)&&!this.form)this.message(t('會合成功，已集到本站的站章。'));
    this.stamps=mask;
    if(!ack&&prev.done.length!==this.city.done.length&&!this.form)this.message(t(this.atlas?'這份修復已完成。':'這份接力已完成。'));
  }
  guard(){
    const f=this.form;
    if(this.atlas&&f?.action==='game')return !harbor.validGame(this.world,this.now,f)||
      String(f.answer)===String(atlas.begin(f.id))||confirm(t('離開後會清除本次作答。確定返回？'));
    return super.guard();
  }
  renderResults(){
    if(!this.atlas)return super.renderResults();
    set($('results'),places(this.city,this.form,this.paths.distance));
  }
  model(){
    const f=this.form,d=this.world;
    if(this.atlas&&!['crew','wave'].includes(f.action))return harbor.panel(d,this.now,this.city,f,this.paths.distance,this.net.seat.name);
    switch(f.action){
      case 'harbor':return harbor.departure(d);
      case 'jobs':return team.offers(d,f,this.now);
      case 'job':return team.offer(d,this.now,jobs[f.id],this.paths.distance);
      case 'sort':return team.arrange(d,this.now,f);
      case 'stations':case 'check-sign':case 'file-stamps':case 'district-preview':
        return stationPanel(d,this.now,f,typeof this.bridge.fromStation==='function');
      case 'garden':case 'check-plant':return gardenPanel(d,f,this.net.seat.name);
      case 'crew':return team.crew(d,this.now);
      case 'wave':return team.greetings();
      case 'help':case 'time':return team.info(d,this.net.seat.name);
      case 'spot':{
        const m=super.model();
        return {...m,body:[m.body,frameAt(d.gallery,f.id),stationBed(d,f.id)]};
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
    if(this.blocked||this.view.motion)return false;
    if(this.atlas)op={walk:'hike',ride:'sail'}[op]||op;
    const sea=['hike','sail','land','light','repair','unlight'].includes(op);
    if(op!=='wave'){
      if(this.atlas?!sea:!meetingAction(op)&&!['walk','ride','signal','stop','deliver','embark','plant'].includes(op))return false;
      if(sea||op==='embark')payload={...payload,map:harborPlan};
    }
    if(['walk','ride','embark','land','hike','sail'].includes(op)){
      const me=team.self(this.world),turn=me.aid||me.relay;
      if(activeSign(me,this.now)&&!confirm(t('移動會收回目前的會合邀請。繼續嗎？')))return false;
      if(turn&&Date.parse(turn.until)>this.now&&!confirm(t('移動會收回目前的接力訊號。繼續嗎？')))return false;
      this.net.guard();
    }
    this.saving=true;this.controls(true);
    try{
      await this.net.move(op,payload);
      if(this.gone)return false;
      this.dismiss();
      if(['signal','deliver','light','repair'].includes(op))this.open('job',payload.job);
      if(meetingAction(op))this.open('stations');
      if(op==='plant'){
        this.open('garden');
        this.message(t(bed(this.world,payload.area)[4]===payload.species?'花已種在月臺。':'花圃已更新，請重新選擇。'));
      }
      if(op==='meet')this.message(t('會合成功，已集到本站的站章。'));
      if(op==='wave')this.message(t('已送出招呼。'));
      return true;
    }catch(e){
      if(!this.gone&&meetingAction(op)&&e.code==='LINK_COAST_TURN')
        this.message(t('邀請已失效，請重新查看車站。'),true);
      else if(!this.gone)this.message(this.atlas&&e.code==='LINK_COAST_DONE'?t('這份修復已完成。'):reason(e),true);
      return false;
    }finally{
      this.saving=false;
      if(!this.gone)this.controls(false);
    }
  }
  translate(){
    const f=this.form;
    if(f?.action==='file-stamps')f.doc=stampFile(f.mask,f.doc.id);
    super.translate();
  }
  async carryDistrict(f){
    const session=this.net,seat=session.seat;
    const current=()=>!this.gone&&!this.atlas&&this.form===f&&this.sheet.open&&!document.hidden&&
      seat&&session.seat===seat&&session.active()&&!session.writing&&
      districtCard(session.data,f.area,f.mask);
    const outdated=()=>this.message(t('站章已更新，請返回並重新預覽。'),true);
    if(!current())return outdated();
    this.saving=true;this.controls(true);
    try{
      // Even when a background read is already in progress, confirm
      // against a request started after the choice, with the same seat.
      if(session.reading)await session.reading;
      if(this.gone)return;
      if(!current())return outdated();
      await session.refresh();
      if(this.gone)return;
      const district=current();
      if(!district)return outdated();
      if(!this.bridge.fromStation(district))
        return this.message(t('無法帶回。請先回到手帳確認身分或處理待收藏的印章。'),true);
      this.bridge.close();
    }catch{
      if(!this.gone&&this.form===f)this.message(t('讀寫沒有完成。請檢查可用空間或更新餘溫，再試一次。'),true);
    }finally{
      this.saving=false;
      if(!this.gone)this.controls(false);
    }
  }
  async saveStamps(f){
    const session=this.net,seat=session.seat,doc=f.doc;
    const current=()=>!this.gone&&!this.atlas&&this.form===f&&this.sheet.open&&
      session.seat===seat&&session.active()&&session.data?.meet?.stamps===f.mask&&f.doc===doc;
    if(!current())return this.message(t('站章已更新，請返回並重新預覽。'),true);
    this.saving=true;this.controls(true);
    try{
      // No background saves. Recheck admission and the exact preview
      // after a read. A new stamp requires a new confirmation.
      await session.refresh();
      if(!current())return this.message(t('站章已更新，請返回並重新預覽。'),true);
      const file=await window.WOS.api('/api/core/files',{body:doc});
      if(this.gone||!session.active()||this.form!==f)return;
      if(file?.id!==doc.id)throw Error('no_receipt');
      this.forget(this.stack.pop());this.show();
      this.message(t('已另存到檔案')+' · '+doc.title);
    }catch{
      if(!this.gone&&this.form===f)this.message(t('讀寫沒有完成。請檢查可用空間或更新餘溫，再試一次。'),true);
    }finally{
      this.saving=false;
      if(!this.gone)this.controls(false);
    }
  }
  async act(action,value,b){
    if(this.blocked)return;
    if(this.atlas&&action==='nearest')return this.open('spot',nearest(this.paths.distance).id);
    if(shared.has(action))return super.act(action,value,b);
    this.release();
    if(this.view.motion)this.view.finish();
    const f=this.form;
    switch(action){
      case 'garden':
        if(!this.atlas&&this.world.garden)return this.open('garden');
        return;
      case 'pick-flower':{
        if(this.atlas||f?.action!=='garden'||!/^[012]$/.test(value))return;
        const at=platform(team.self(this.world));
        if(!preparePlant(this.world,at,+value))return this.show(true);
        return this.open('check-plant',at,{seed:+value});
      }
      case 'plant':{
        if(this.atlas||f?.action!=='check-plant'||String(f.seed)!==value)return;
        const data=preparePlant(this.world,f.id,f.seed);
        if(!data)return this.show(true);
        return this.commit('plant',data);
      }
      case 'stations':
        if(!this.atlas&&this.world.meet)return this.open('stations');
        return;
      case 'district-preview':{
        const mask=this.world.meet?.stamps;
        if(!this.atlas&&f?.action==='stations'&&this.bridge.fromStation&&districtCard(this.world,value,mask))
          return this.open(action,null,{area:value,mask});
        return;
      }
      case 'district-leave':
        if(f?.action==='district-preview'&&f.area===value&&this.bridge.fromStation)return this.carryDistrict(f);
        return;
      case 'file-stamps':{
        const mask=this.world.meet?.stamps;
        if(!this.atlas&&f?.action==='stations'&&mask)
          return this.open('file-stamps',null,{mask,doc:stampFile(mask,uuid())});
        return;
      }
      case 'save-stamps':
        if(f?.action==='file-stamps')return this.saveStamps(f);
        return;
      case 'check-sign':
        if(f?.action!=='stations')return;
        if(!consent(this.world,this.now,'meet',value))return this.show(true);
        return this.open('check-sign',null,{turn:value});
      case 'offer':case 'withdraw':case 'meet':{
        if(this.atlas||(action==='meet'?f?.action!=='check-sign'||f.turn!==value:f?.action!=='stations'))return;
        const payload=consent(this.world,this.now,action,value);
        if(!payload)return this.show(true);
        return this.commit(action,payload);
      }
      case 'embark':case 'land':
        if(f?.action===(action==='embark'?'harbor':'return'))return this.commit(action,{confirm:true});
        return;
      case 'survey':case 'receive':{
        if(!this.atlas||f?.action!=='job')return;
        const j=repairs[f.id],taking=action==='receive';
        const form={job:j.id,...taking?{turn:value}:{}};
        const id=taking?j.id:survey(j).id;
        if(!harbor.validGame(this.world,this.now,{...form,id}))return this.show(true);
        return this.open('game',id,form);
      }
      case 'unlight':
        if(this.atlas&&openSignals(this.world,this.now).some(p=>p.id===this.world.me&&p.aid.turn===value))
          return this.commit('unlight',{turn:value});
        return this.show(true);
      case 'specimen':case 'chart':case 'tile':case 'erase':
        return solve(f,action,Number(value),b);
      case 'submit-repair':{
        if(!this.atlas||f?.action!=='game')return;
        if(!harbor.validGame(this.world,this.now,f))return this.show(true);
        const payload={job:f.job,answer:f.answer.slice()};
        return f.turn?this.commit('repair',{...payload,turn:f.turn}):this.commit('light',payload);
      }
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
        if(this.atlas)return solve(f,action,Number(value),b);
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
