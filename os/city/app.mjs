import {h,set} from '../shared/markup.mjs';
import {t} from './strings.mjs';
import {pins,near,point,walkable,key,routes,next,width,depth} from './grid.mjs';
import {jobs,challenge} from './jobs.mjs';
import {location} from './engine.mjs';
import {View} from './view.mjs';
import {uuid} from '../shared/uuid.mjs';
import {postcard,souvenir} from './souvenir.mjs';
import {chart} from './paper.mjs';
import {preview} from './portrait.mjs';
import {layout,timeplate,status,tag,tool,stampCode} from './controls.mjs';
import * as panel from './panels.mjs';
import * as craft from './workshop.mjs';

const $=id=>document.getElementById('city-'+id);
const direction={ArrowUp:'N',ArrowRight:'E',ArrowDown:'S',ArrowLeft:'W',w:'N',a:'W',s:'S',d:'E'};
const shortcuts={m:'index',j:'jobs',q:'left',e:'right','+':'plus','=':'plus','-':'minus'};
const diff=(a,b)=>JSON.stringify(a)!==JSON.stringify(b);

export class Coast{
  constructor(root,trip,bridge,atlas=null){
    Object.assign(this,{root,trip,bridge,atlas,busy:false,gone:false,saving:false,stack:[],pad:false});
    this.abort=new AbortController();
    set(root,layout(bridge.shared,!!atlas));
    this.sheet=$('sheet');
    this.view=new View($('view'),this.city,{
      mode:value=>this.mode(value),tap:p=>this.tap(p),position:(angle,zoom)=>this.position(angle,zoom),
      labels:list=>this.labels(list),moving:on=>this.moving(on),
      fallback:()=>this.message(t('街景暫時無法使用，已切換為平面地圖。')),
      failed:()=>this.message(t('無法繪製地圖，仍可用地標清單移動。'),true)
    },atlas);
    const signal=this.abort.signal;
    const listen=(el,event,fn)=>el.addEventListener(event,fn,{signal});
    listen(root,'click',e=>{
      const b=e.target.closest('[data-city]');
      if(!b||b.disabled||this.blocked)return;
      e.preventDefault();
      if(b.dataset.city==='step'&&e.detail>0)return;
      if(this.bridge.shared&&!e.isTrusted)return;
      if(['keep','district','tide-embark','tide-return','tide-note','export-log','tide-dream'].includes(b.dataset.city)&&!e.isTrusted)return;
      this.act(b.dataset.city,b.dataset.key,b).catch(()=>this.message(t('操作沒有完成，請重新載入確認。'),true));
    });
    listen(this.sheet,'input',e=>this.input(e.target));
    listen(this.sheet,'cancel',e=>{e.preventDefault();this.back();});
    listen(root,'pointerdown',e=>{
      const b=e.target.closest('[data-city="step"]');
      if(!b||this.bridge.shared&&!e.isTrusted||!e.isPrimary||e.button!==0||this.blocked||this.sheet.open)return;
      e.preventDefault();b.setPointerCapture(e.pointerId);
      this.hold(b.dataset.key,'pointer'+e.pointerId);
    });
    for(const type of ['pointerup','lostpointercapture','pointercancel']){
      listen(document,type,e=>{if(this.held?.source==='pointer'+e.pointerId)this.release();});
    }
    listen(document,'pointermove',e=>{
      if(this.held?.source==='pointer'+e.pointerId&&!(e.buttons&1))this.release();
    });
    listen(document,'keydown',e=>{
      if(this.gone||this.bridge.shared&&!e.isTrusted||this.sheet.open||e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey)return;
      const k=e.key.length>1?e.key:e.key.toLowerCase();
      const d=direction[k],action=shortcuts[k];
      if(!d&&!action&&k!=='Escape')return;
      e.preventDefault();
      if(e.repeat||this.blocked)return;
      if(k==='Escape')this.back();
      else if(d)this.hold(d,k);
      else this.act(action);
    });
    listen(document,'keyup',e=>{
      if(this.held?.source===(e.key.length>1?e.key:e.key.toLowerCase()))this.release();
    });
    listen(window,'blur',()=>this.release());
    listen(document,'visibilitychange',()=>{if(document.hidden)this.release();});
    this.paint();
  }
  get city(){return this.trip.coast;}
  get form(){return this.stack.at(-1);}
  get blocked(){return this.busy||this.saving||this.gone||this.view.busy;}
  get paths(){
    if(this.at!==this.city.at){this.at=this.city.at;this.routes=(this.atlas?.routes||routes)(this.at);}
    return this.routes;
  }
  async start(){
    await this.view.renderAs(this.bridge.flat);
    if(!this.gone)$('view').focus({preventScroll:true});
  }
  controls(busy){
    this.busy=busy;
    if(this.sheet.open&&$('progress'))$('progress').hidden=!busy;
  }
  message(text,bad=false){
    if(this.gone)return;
    const box=$('feedback');
    if(this.sheet.open&&box){
      box.hidden=false;box.textContent=text;box.dataset.bad=String(bad);
    }else this.bridge.toast(text,bad);
  }
  error(e,fallback){
    const note={
      city_route:t('這一格無法通行，請選街道或空地。'),
      city_platform:t('請先確認所在月臺和集章條件。'),
      city_task:t('請核對目前委託與交付地點。'),
      city_answer:this.city.task&&craft.resultMessage(jobs[this.city.task.id].k)
    };
    this.message(note[e.message]||fallback,true);
  }
  mode(value){
    const b=$('mode'),flat=value==='flat';
    this.root.dataset.mode=value;b.disabled=value==='loading';
    b.textContent=b.disabled?'…':flat?'3D':'2D';
    b.title=t(flat?'切換到街景':'切換到平面地圖');
    b.setAttribute('aria-label',b.title);
  }
  moving(on){
    this.root.dataset.moving=String(on);
    $('motion').hidden=!on;
    $('status').hidden=on||this.pad;
    $('tags').hidden=on;
  }
  position(angle,zoom){
    const needle=this.root.querySelector('[data-city="north"] svg');
    needle.style.transform='rotate('+angle+'rad)';
    this.root.querySelector('[data-city="minus"]').disabled=zoom<=.52;
    this.root.querySelector('[data-city="plus"]').disabled=zoom>=1.93;
  }
  labels(list){
    const box=$('tags'),code=list.map(l=>l.pin.id+':'+l.goal).join(',');
    if(this.keys!==code){
      set(box,list.map(tag));this.keys=code;
    }
    list.forEach(({x,y},j)=>{
      const style=box.children[j].style;
      style.left=Math.round(x)+'px';style.top=Math.round(y)+'px';
    });
  }
  translate(){
    // Recreate the stage controls without destroying the canvas or drafts.
    if(this.gone)return;
    const shell=document.createElement('div');
    set(shell,layout(this.bridge.shared,!!this.atlas));
    for(const target of ['.ct-top','.ct-side','#city-pad','#city-motion','.ct-dock']){
      const prior=this.root.querySelector(target),next=shell.querySelector(target);
      next.hidden=prior.hidden;prior.replaceWith(next);
    }
    $('view').setAttribute('aria-label',shell.querySelector('#city-view').getAttribute('aria-label'));
    this.mode(this.view.mode);this.paint();
    this.keys=null;this.view.invalidate();
    if(this.sheet.open)this.show(true);
  }
  paint(){
    this.root.setAttribute('aria-label',t(this.atlas?'潮汐列島':'新霓市海岸線'));
    this.root.dataset.region=this.atlas?'islands':'coast';
    this.root.dataset.at=String(this.city.at);
    this.root.dataset.revision=String(this.trip.revision);
    set($('time'),(this.atlas?.timeplate||timeplate)(this.city));
    set($('status'),(this.atlas?.status||status)(this.city));
    this.root.querySelector('[data-city="pad"]').setAttribute('aria-pressed',String(this.pad));
    this.root.querySelector('.ct-dock [data-city="jobs"]').classList.toggle('current',!!this.city.task);
  }
  hold(d,source){
    if(this.view.motion||this.blocked)return;
    this.release();
    const hold=this.held={source};
    const run=async count=>{
      if(this.held!==hold||this.gone)return;
      if(!this.blocked&&!this.view.motion){
        if(!await this.step(d,count)){
          if(this.held===hold)this.release();
          return;
        }
      }
      if(this.held===hold)this.repeat=setTimeout(()=>run(3),count===1?330:320);
    };
    run(1);
  }
  release(){
    clearTimeout(this.repeat);this.held=null;
  }
  async step(d,n){
    const dir=this.view.direction(d);
    let moves='',at=this.city.at;
    while(moves.length<n){
      at=(this.atlas?.next||next)(at,dir);if(at<0)break;
      moves+=dir;
    }
    if(!moves){
      this.message(t('前方有障礙，請轉向或點地面繞行。'));
      return false;
    }
    return this.commit('walk',{moves});
  }
  tap(p){
    if(this.blocked||this.sheet.open)return;
    this.release();if(this.pad)this.togglePad();
    if(!(this.atlas?.walkable||walkable)(p.x,p.z)){
      this.message(t('這一格無法通行，請選街道或空地。'));
      return;
    }
    const site=this.atlas?.near||near;
    const at=key(p.x,p.z),pin=site(at);
    if(pin&&pin!==site(this.city.at))this.open('spot',pin.id);
    else if(at===this.city.at)this.open(pin?'spot':'index',pin?.id);
    else this.go(at);
  }
  go(at){
    const moves=this.paths.path(at);
    if(!moves){this.message(t('這一格無法通行，請選街道或空地。'));return;}
    return this.commit('walk',{moves});
  }
  async commit(op,payload){
    if(this.blocked||this.view.motion)return false;
    this.saving=true;
    let data;
    try{data=await this.bridge.save(this.atlas&&['walk','ride'].includes(op)?'tide-'+op:op,payload);}
    finally{this.saving=false;}
    if(!data||this.gone)return false;
    this.dismiss();
    this.trip=data;this.paint();
    this.view.update(this.city,op,payload);
    if(op==='style')this.message(t('已套用造型'));
    if(op==='accept'||op==='pickup')this.open('job',payload.id);
    if(op==='cancel')this.open('jobs');
    if(op==='deliver')this.open('complete',payload.id);
    if(op==='district')this.bridge.close(data.code);
    return true;
  }
  guard(){
    if(this.form?.action==='face'&&diff(this.form.face,this.city.face))return confirm(t('捨棄尚未套用的造型？'));
    if(this.form?.action==='game'&&diff(this.form.answer,craft.begin(jobs[this.form.id].k)))return confirm(t('離開這次作答？委託與物品會保留。'));
    return true;
  }
  back(){
    if(this.blocked)return;
    if(this.view.motion){this.view.finish();return;}
    if(!this.sheet.open){this.bridge.close();return;}
    if(!this.guard())return;
    this.forget(this.stack.pop());
    if(this.form)this.show();
    else this.dismiss();
  }
  disposeMap(){
    this.mapWatch?.disconnect();this.mapWatch=null;
    this.overview?.dispose();this.overview=this.redrawMap=null;
  }
  forget(f){
    if(f?.url)URL.revokeObjectURL(f.url);
  }
  async photo(){
    let record=null;
    const ready=await this.bridge.check(async valid=>{
      if(!this.view.renderer)throw Error('graphics');
      this.view.draw(performance.now());
      const image=await souvenir(this.view.canvas,this.city,this.view.mode,this.atlas);
      if(!valid())return;
      record={blob:image,url:URL.createObjectURL(image),key:uuid()};
      try{
        const test=new Image();test.src=record.url;
        await test.decode();
        if(!test.naturalWidth||!test.naturalHeight)throw Error('graphics');
      }catch{throw Error('graphics');}
    });
    if(!ready||!record){this.forget(record);return;}
    this.open('photo',null,record);
  }
  async keep(form){
    if(form?.action!=='photo')return;
    const ready=await this.bridge.check(async valid=>{
      await import('../album-store.js');
      const allowed=()=>valid()&&this.form===form&&this.sheet.open;
      if(!allowed())return;
      try{
        await window.WarmthAlbum.add(form.blob,{id:form.key,src:'coast',name:'WARMTH WORLD · '+t('旅行明信片')},null,allowed);
      }catch{throw Error('unavailable');}
    });
    if(ready&&this.form===form){this.dismiss();this.message(t('已存入一般相簿。'));}
  }
  dismiss(){
    if(!this.sheet.open)return;
    this.disposeMap();
    for(const f of this.stack)this.forget(f);
    this.sheet.close();this.sheet.replaceChildren();this.stack=[];
    if(!this.gone)$('view').focus({preventScroll:true});
  }
  open(action,id=null,extra=null){
    if(this.sheet.open)this.form.scroll=this.sheet.scrollTop;
    this.release();
    if(this.pad)this.togglePad();
    if(this.stack.length>=12)this.forget(this.stack.splice(1,1)[0]);
    const form={action,id,scroll:0,...extra};
    if(action==='index'){form.area=id??-1;form.query='';}
    if(action==='jobs')form.area=(this.atlas?.location||location)(this.city.at);
    if(action==='face'){form.group=0;form.face=this.city.face.slice();}
    if(action==='game')form.answer=this.atlas?this.atlas.begin(id):craft.begin(jobs[id].k);
    this.stack.push(form);
    this.show();
  }
  model(){
    const f=this.form,id=f.id,c=this.city;
    switch(f.action){
      case 'index':return panel.index(c,f);
      case 'spot':return panel.spot(this.trip,id,this.paths.distance);
      case 'rail':return panel.rail(this.trip,this.paths.distance);
      case 'stamp':return panel.stamp(this.trip,id);
      case 'line':return panel.line(c,id);
      case 'islands':return panel.departure(this.trip);
      case 'time':return panel.clock(c);
      case 'photo':return postcard(f);
      case 'face':return craft.styling(f);
      case 'log':return panel.log(this.trip);
      case 'jobs':return panel.offers(c,f);
      case 'job':return panel.job(c,id,this.paths.distance);
      case 'drop':return panel.cancel(id);
      case 'game':return craft.game(f);
      case 'complete':return panel.delivered(id);
      case 'help':return panel.help();
      default:throw Error('unavailable');
    }
  }
  show(keep=false){
    document.getElementById('toast').hidden=true;
    const {title,body,actions}=this.model(),f=this.form;
    const scroll=keep?this.sheet.scrollTop:f.scroll;
    this.disposeMap();
    set(this.sheet,h`<div class="ct-heading">
      ${this.stack.length>1?tool('back','返回','back'):''}
      <h2 id="city-title" tabindex="-1">${t(title)}</h2>${tool('close','關閉','close')}</div>
      <div class="ct-body">${body}</div>
      <div class="ct-footer">
        <p id="city-feedback" hidden role="alert"></p>
        <p id="city-progress" hidden role="status">${t('處理中…')}</p>
        ${actions?h`<div class="ct-actions">${actions}</div>`:''}</div>`);
    if(!this.sheet.open)this.sheet.showModal();
    if(f.action==='face')preview($('mirror'),f.face);
    if(f.action==='index'){
      this.renderResults();this.miniMap();
    }
    this.controls(this.busy);
    $('title').focus({preventScroll:true});
    this.sheet.scrollTop=scroll;
  }
  renderResults(){
    const s=this.form;
    set($('results'),panel.places(this.city,s,this.paths.distance));
  }
  miniMap(){
    const el=$('overview');
    try{
      const overview=this.overview=chart(el,this.atlas);
      const refresh=()=>{
        if(!el.isConnected||!el.clientWidth||!el.clientHeight)return;
        overview.resize(el.clientWidth,el.clientHeight,Math.min(devicePixelRatio||1,2));
        overview.paint({city:this.city,...point(this.city.at),mode:'index',elapsed:0,zoom:1});
      };
      this.redrawMap=refresh;this.mapWatch=new ResizeObserver(refresh);this.mapWatch.observe(el);refresh();
      el.addEventListener('click',e=>{
        const r=el.getBoundingClientRect();
        const p=overview.tap((e.clientX-r.left)*el.clientWidth/r.width,(e.clientY-r.top)*el.clientHeight/r.height);
        if(!p||this.blocked)return;
        const d=q=>Math.hypot(q.x-p.x,q.z-p.z);
        const pin=(this.atlas?.pins||pins).slice().sort((a,b)=>d(a)-d(b))[0];
        if(d(pin)<7)this.open('spot',pin.id);
        else if(p.x>=0&&p.x<width&&p.z>=0&&p.z<(this.atlas?.depth||depth))this.zone((this.atlas?.location||location)(key(p.x,p.z)));
      });
    }catch{el.hidden=true;this.message(t('無法繪製地圖，仍可用地標清單移動。'),true);}
  }
  zone(i){
    this.form.area=i;
    if(this.form.action==='index'){
      for(const b of this.sheet.querySelectorAll('[data-city="zone"]'))b.setAttribute('aria-pressed',String(Number(b.dataset.key)===i));
      this.renderResults();
    }else this.show(true);
  }
  togglePad(){
    this.release();
    this.pad=!this.pad;
    this.root.querySelector('[data-city="pad"]').setAttribute('aria-pressed',String(this.pad));
    $('pad').hidden=!this.pad;
    $('status').hidden=this.pad||!!this.view.motion;
  }
  input(el){
    const f=this.form;
    if(!f||this.blocked)return;
    if(el===$('query')){f.query=el.value;this.renderResults();}
    else if(el.hasAttribute('data-feature')){
      const i=Number(el.dataset.feature);
      f.face[i]=Number(el.value);
      document.getElementById('ct-o-'+i).value=String(f.face[i]+1);
      preview($('mirror'),f.face);
    }else if(el.hasAttribute('data-valve')){
      const i=Number(el.dataset.valve);
      f.answer[i]=Number(el.value);
      document.getElementById('ct-v-'+i).value=el.value;
      set($('water'),craft.water(challenge(jobs[f.id]),f.answer));
      $('feedback').hidden=true;
    }
  }
  async act(action,value,b){
    if(this.blocked)return;
    const id=value!==''&&value!=null?Number(value):null;
    const c=this.city,f=this.form;
    this.release();
    if(this.view.motion)this.view.finish();
    switch(action){
      case 'back':case 'exit':return this.back();
      case 'skip':return;
      case 'close':if(this.guard())this.dismiss();return;
      case 'photo':return this.photo();
      case 'keep':return this.keep(f);
      case 'mode':
        try{
          await this.view.renderAs(this.view.mode==='3d');
          if(!this.gone)this.bridge.prefer(this.view.mode==='flat');
        }
        catch{this.message(t('無法繪製地圖，仍可用地標清單移動。'),true);}
        return;
      case 'pad':return this.togglePad();
      case 'step':return this.step(value,1);
      case 'minus':case 'plus':return this.view.shift(action==='plus'?.17:-.17);
      case 'left':case 'right':return this.view.shift(0,action==='left'?-.36:.36);
      case 'north':case 'vista':this.dismiss();return this.view.center(action==='vista');
      case 'zone':return this.zone(id);
      case 'area':return this.open('index',id);
      case 'nearest':return this.open('spot',panel.closest(c,this.paths.distance).id);
      case 'active':return this.open('job',c.task.id);
      case 'walk':return this.go((this.atlas?.pins||pins)[id].at);
      case 'tide-embark':
        if(!this.bridge.shared&&!this.atlas&&f?.action==='islands')return this.commit(action,{confirm:true});
        return;
      case 'ride':return this.commit(action,{area:id});
      case 'district':return this.commit(action,{area:id,confirm:true});
      case 'album':return this.bridge.close(stampCode(id));
      case 'rest':return this.commit(action,{hour:id});
      case 'accept':case 'pickup':case 'cancel':return this.commit(action,{id});
      case 'save-face':return this.commit('style',{face:f.face.slice()});
      case 'undo-face':f.face=c.face.slice();return this.show(true);
      case 'trait-group':f.group=id;return this.show();
      case 'trait':{
        const i=Number(b.dataset.feature);
        f.face[i]=id;
        preview($('mirror'),f.face);
        for(const btn of b.parentElement.querySelectorAll('button'))btn.setAttribute('aria-pressed',String(btn===b));
        return;
      }
      case 'restart':case 'bulb':case 'post':{
        const a=f.answer,focus=b.matches(':focus-visible');
        if(action==='bulb')f.answer^=1<<id;
        else if(action==='restart')f.answer=craft.begin(jobs[f.id].k);
        else if(a.includes(id))a.splice(a.indexOf(id),1);
        else a.push(id);
        $('feedback').hidden=true;set($('puzzle'),craft.puzzle(f));
        if(focus&&id!=null)$('puzzle').querySelector('[data-key="'+id+'"]')?.focus({preventScroll:true});
        return;
      }
      case 'deliver':
        if(!jobs[id].k&&f.answer.length!==4){this.message(t('請先排好四封信。'),true);return;}
        return this.commit(action,{id,answer:f.answer});
      default:return this.open(action,id);
    }
  }
  dispose(){
    this.gone=true;this.release();
    this.abort.abort();this.dismiss();this.disposeMap();this.view.dispose();
    this.root.replaceChildren();
    for(const key of ['mode','revision','at','moving'])delete this.root.dataset[key];
  }
}
