import {h,set} from '../shared/markup.mjs';
import {uuid} from '../shared/uuid.mjs';
import {defaults,recipe,serialize,deserialize,landing,lamp,hasLight,tile,districts,fault} from './atlas.mjs';
import {IslesSession,takeGroup} from './session.mjs';
import {IslandView} from './render.mjs';
import {t,describe} from './strings.mjs';
import * as ui from './views.mjs';

const W=window.WOS,L=window.WarmthLink,$=id=>document.getElementById(id);
const root=$('isles'),scroll=$('scroll'),main=$('main'),sheet=$('sheet');
const scope=W.draftOwner(),current=()=>!closed&&W.isCurrentProfile()&&scope===W.draftOwner();
let visible=false,closed=false,life=0,task=null,modal=null,home,error,highlight,noticeTimer,crewTimer;
let page='home',editor,view,mode,wide,vr,xr=false,music;
const s=new IslesSession(L,current,notify);
const playable=()=>['solo','preview','group'].includes(page);
const active=(run=life)=>run===life&&visible&&current();
const changed=()=>editor&&serialize(editor.layout)!==serialize(home.layout);
function model(){
  if(page==='group')return s.world;
  if(!home)return null;
  const {x,z,avatar,lit,layout}=home;
  const preview=page==='preview';
  return {layout:preview?editor.layout:layout,lit,me:'self',
    people:[{id:'self',name:t('我'),avatar,...(preview?editor.at:{x,z})}]};
}
function guard(run){
  if(!active(run))throw fault('RETIRED');
}
async function api(path,body){
  const run=life;
  guard(run);
  const result=await W.api('/api/core/'+path,body?{body}:undefined);
  guard(run);
  return result;
}
function dismiss(){
  if(sheet.open)sheet.close();
  modal=null;sheet.replaceChildren();clearTimeout(crewTimer);
}
function dialog(kind,title,body,extra={}){
  if(!active())return;
  modal={kind,...extra};
  set(sheet,h`<div class="row sheet-title"><h2 id="title">${title}</h2>
    <span class="space"></span>${ui.tool('dismiss',t('關閉'),'close')}</div>
    <div id="warning" role="alert" hidden></div><div id="sending" role="status" hidden></div>
    <div id="body">${body}</div>`);
  if(!sheet.open)sheet.showModal();
  sheet.scrollTop=0;
  sheet.querySelector('button')?.focus({preventScroll:true});
  status();
}
function prompt(kind,label,text,action,symbol='',warn=false){
  dialog(kind,label,h`<p>${text}</p><div class="confirm">${ui.button('dismiss',t('取消'))}
    ${ui.button(action,label,warn?'danger':'primary','',symbol)}</div>`);
}
function toast(text,failed=false){
  if(!active())return;
  const el=sheet.open?$('warning'):$('toast');
  if(!el)return;
  el.textContent=text;el.hidden=false;el.classList.toggle('error',failed);
  if(sheet.open)sheet.scrollTop=0;
  else{
    clearTimeout(noticeTimer);
    noticeTimer=setTimeout(()=>{el.hidden=true;},failed?5900:2900);
  }
}
function status(){
  const waiting=!!(task||s.busy);
  root.setAttribute('aria-busy',String(waiting));
  const el=$('status'),inline=$('sending');
  el.hidden=!waiting||sheet.open;
  if(!el.hidden)el.textContent=task?.label||t('正在同步…');
  if(inline){
    inline.hidden=!waiting;
    if(waiting)inline.textContent=task?.label||t('正在同步…');
  }
}
async function run(fn,label=t('處理中…')){
  if(!active()||task)return;
  const tok=task={life,label};status();
  try{return await fn();}
  catch(e){
    if(!active(tok.life)||e?.code==='RETIRED')return;
    if((e?.data?.error||e?.message)==='profile_changed'||e?.code==='AUTH'){retire();return;}
    if(e?.data?.error==='isles_conflict'||e?.message==='isles_conflict'){
      if(page==='design'&&editor){
        dialog('conflict',t('進度已變更'),h`<p>${t('其他視窗已儲存新進度。可先另存目前布置，再重新載入。')}</p>
          <div class="confirm">${ui.button('export',t('另存地圖'))}${ui.button('restore',t('重新載入'),'primary')}</div>`);
        return;
      }
      await load();toast(t('已讀取最新進度，請重新確認。'),true);return;
    }
    toast(describe(e),true);
  }finally{
    if(task===tok){task=null;status();}
  }
}
function replace(el,html){
  const a=document.activeElement;
  const restore=el.contains(a)&&a?.dataset.act?[a.dataset.act,a.dataset.id]:null;
  set(el,html);
  if(restore){
    Array.from(el.querySelectorAll('[data-act]')).find(b=>b.dataset.act===restore[0]&&b.dataset.id===restore[1])?.focus({preventScroll:true});
  }
}
function clearView(){
  stopMusic();
  view?.destroy();view=null;
  mode='loading';wide=vr=xr=false;
}
function navigate(next){
  dismiss();clearView();page=next;
  $('toast').hidden=true;
  scroll.scrollTop=0;
  paint();
  main.focus({preventScroll:true});
}
function paint(){
  if(!active())return;
  document.documentElement.lang=globalThis.WarmthI18n?.lang()||'zh-Hant';
  root.dataset.page=page;
  replace($('top'),ui.top(page));
  if(!home){
    replace(main,h`<div class="paper empty"><p>${error?describe(error):t('正在載入…')}</p>
      ${error&&ui.button('restore',t('重試'),'primary','','refresh')}</div>`);
  }else if(playable())draw();
  else if(page==='home')replace(main,ui.home(home));
  else if(page==='design')replace(main,ui.design(editor.layout,editor.slot,changed(),editor.history.length));
  else if(page==='lobby')replace(main,ui.lobby(s,highlight,describe));
  status();
}
async function load(){
  const run=life;
  error=null;
  if(!home)paint();
  try{
    const data=await api('isles');
    guard(run);
    home=data;
  }catch(e){
    if(active(run)){error=e;home=null;paint();}
    return;
  }
  editor=null;
  const hint=takeGroup(s.user,storage());
  navigate('home');
  if(hint){highlight=hint;authorize();}
}
function storage(){
  try{return sessionStorage;}catch{return null;}
}
async function write(op,data){
  const req={id:uuid(),base:home.rev,op,data};
  try{home=await api('isles',req);}
  catch(e){
    if(e?.status===409||e?.status===400||e?.code==='RETIRED')throw e;
    // A host may have committed before its window was suspended. Only the
    // exact last receipt acknowledges this write. Never silently overwrite.
    const snapshot=await api('isles');
    if(snapshot.receipt?.id!==req.id)throw e;
    home=snapshot;
  }
}
function controls(){
  if($('controls'))replace($('controls'),ui.controls(mode,wide,vr,xr));
}
function draw(){
  const m=model();
  if(!m){
    clearView();dismiss();
    set(main,h`<div class="paper empty"><p>${s.error?describe(s.error):t('正在同步…')}</p>
      <div class="confirm">${ui.button('leave',t('離場'))}${ui.button('reload',t('更新'),'primary','','refresh')}</div></div>`);
    return;
  }
  if(!view){
    set(main,ui.mapshell());
    const v=view=new IslandView($('world'),{
      me:t('我'),time:()=>s.time(),
      move:pos=>run(()=>move(pos)),light:i=>run(()=>light(i)),miss:()=>toast(t('請點選島上的空地或步橋。')),
      mode:k=>{
        if(view!==v)return;
        mode=k;
        const wait=$('mode');
        wait.hidden=!['loading','error'].includes(k);
        wait.textContent=k==='loading'?t('正在載入…'):t('目前無法繪製地圖。');
        controls();
      },
      fallback:()=>{if(view===v){vr=false;toast(t('目前使用平面地圖。'));}},
      supported:()=>{if(view===v){vr=true;controls();}},
      xr:on=>{if(view===v){xr=on;controls();}},
      overview:on=>{if(view===v){wide=on;controls();}}
    });
    v.mount(false).catch(()=>active()&&view===v&&toast(t('目前無法繪製地圖。'),true));
  }
  view.update(m);
  replace($('hud'),ui.hud(m,t(({group:'真人聯機',solo:'單人',preview:'預覽'})[page])));
  replace($('dock'),ui.dock(m,page));
  if(modal?.kind==='crew')drawCrew();
}
function drawCrew(){
  clearTimeout(crewTimer);
  if(!active()||!s.world||modal?.kind!=='crew')return;
  replace($('body'),ui.crew(s.world,s.time(),!!music?.chosen));
  const ttl=s.world.people.map(p=>Date.parse(p.at)+6000-s.time()).filter(v=>v>0);
  if(ttl.length)crewTimer=setTimeout(drawCrew,Math.min(6010,...ttl)+16);
}
function notify(type,e){
  if(!active())return;
  if(type==='air'){music?.wake();return;}
  if(type==='stop'||type==='air_voice')return;
  if(type==='sending'||type==='settled'){status();return;}
  if(type==='left'||type==='expired'){
    navigate('lobby');
    if(type==='expired')toast(describe(e),true);
    return;
  }
  if(type==='enter'){navigate('group');return;}
  if(type==='map'&&page==='group'){draw();return;}
  if(type==='create'||type==='close')toast(t(type==='create'?'已開島，請自行加入。':'場次已關閉。'));
  if(type==='fault'||type==='offline')dismiss();
  if(page==='lobby'||page==='group')paint();
}

function stopMusic(){
  const old=music;
  music=null;
  old?.close();
  if($('musicbar')){$('musicbar').hidden=true;$('musicbar').replaceChildren();}
}
async function browse(){
  if(!s.world||music?.chosen)return;
  const seat=s.seat,token=life;
  const {IslandMusic}=await import('./music.mjs');
  guard(token);
  if(!s.world||s.seat!==seat)return;
  stopMusic();
  const instance=music=new IslandMusic(s,(now,e)=>{
    if(!active(token)||instance!==music)return;
    const bar=$('musicbar');
    if(bar){
      bar.hidden=!now;
      if(now)replace(bar,ui.musicBar(now));else bar.replaceChildren();
    }
    if(!now)music=null;
    if(e?.code==='LINK_ISLES_ACCESS'){s.fault(e);s.wake();return;}
    if(e&&e.code!=='RETIRED')toast(describe(e),true);
    if(modal?.kind==='crew')drawCrew();
  });
  const list=await instance.choices();
  if(active(token)&&seat===s.seat&&instance===music)
    dialog('music',t('跟隨配樂'),ui.choices(list),{list,instance});
}
function authorize(){
  prompt('allow',t('連接群組大廳'),t('將讀取你的 ANGEL.NET 群組與可加入的場次。開島和入場要另外確認。')+' '+t('首次連接 ANGEL.NET 會以目前的暱稱和頭像建立好友名片。'),'connect','group');
}
function startEdit(layout=home.layout){
  editor={layout:recipe(layout),slot:0,history:[],at:{x:home.x,z:home.z}};
  navigate('design');
}
function edit(change){
  const last=recipe(editor.layout);
  change(editor.layout);
  editor.layout=recipe(editor.layout);
  if(serialize(editor.layout)!==serialize(last)){
    editor.history.push(last);
    if(editor.history.length>40)editor.history.shift();
  }
  paint();
}
function outfit(avatar){
  if(modal?.kind==='dress'){
    modal.avatar=avatar;
    replace($('body'),ui.dress(avatar));
  }else dialog('dress',t('更換化身'),ui.dress(avatar),{avatar});
}
function signature(r){
  return JSON.stringify([r.id,r.name,r.host,r.space?.id,r.space?.generation,r.space?.inside,r.space?.sky,r.space?.style]);
}
async function move(data){
  if(!playable()||!model()||s.busy)return;
  if(tile(data.x,data.z)<0){toast(t('請點選島上的空地或步橋。'));return;}
  if(page==='group')return s.act('move',data);
  if(page==='preview')editor.at=data;
  else await write('move',data);
  draw();
}
async function light(code){
  if(page==='preview'||!playable()||!model()||s.busy)return;
  const {x,z}=model().people.find(p=>p.id===model().me);
  if(lamp(x,z)!==code||hasLight(model().lit,code))throw fault('LINK_ISLES_DISTANCE');
  if(page==='group')await s.act('light',{code});
  else{await write('light',{code});draw();}
  if(active()&&model())toast(model().lit===31?t('燈會特展已開放。'):t('已點亮')+' · '+t(districts[code].name));
}
function exhibit(i=0){
  const m=model();
  if(!m||m.lit!==31)return;
  dialog('show',t('燈會特展'),ui.gallery(i,m.layout),{i});
}
function saveFile(text,map){
  const id=uuid(),title=t('渡星群島')+'-'+id.slice(-10)+(map?'.isles.json':'.txt');
  const doc={op:'create',id,kind:'text',title,text};
  dialog('save',t('另存新檔'),h`<p>${t('只會將以下內容寫入本機虛擬檔案。')}</p>
    <bdi>${title}</bdi><pre>${text}</pre>
    <div class="confirm">${ui.button('dismiss',t('取消'))}${ui.button('save',t('另存新檔'),'primary','','save')}</div>`,{doc});
}
async function perform(a,id,b){
  const d=modal,i=Number(id);
  switch(a){
    case 'restore':
      s.stop();dismiss();return load();
    case 'help':return dialog('help',t('玩法'),ui.help());
    case 'app':
      if(['Voyage','Link','Files'].includes(id))W.go(id+'.html',b);
      return;
    case 'dress':return outfit(home.avatar);
    case 'cap':return outfit(i*6+d.avatar%6);
    case 'coat':return outfit(Math.floor(d.avatar/6)*6+i);
    case 'outfit':
      await write('avatar',{avatar:d.avatar});dismiss();return paint();
    case 'solo':return navigate('solo');
    case 'design':return startEdit();
    case 'preview':return navigate('preview');
    case 'files':{
      const data=await api('files?q=.isles.json&cursor='+i);
      return dialog('files',t('匯入地圖'),ui.files(data,i),{list:data.items});
    }
    case 'import':{
      const old=d.list.find(o=>o.id===id&&o.kind==='text');
      if(!old)throw fault('invalid_isles');
      const f=await api('files/'+encodeURIComponent(id));
      if(modal!==d||f.rev!==old.rev||f.kind!=='text'||f.removed!=null)throw fault('invalid_isles');
      const layout=deserialize(f.body);
      return dialog('import',t('檢查地圖'),ui.importMap(f.title,layout),{layout});
    }
    case 'load':return startEdit(d.layout);
    case 'area':editor.slot=i*6;return paint();
    case 'slot':editor.slot=i;return paint();
    case 'prop':return edit(o=>{o.props[editor.slot]=i;});
    case 'sky':case 'style':return edit(o=>{o[a]=i;});
    case 'reset':return edit(o=>Object.assign(o,defaults()));
    case 'undo':
      if(editor.history.length)editor.layout=editor.history.pop();
      return paint();
    case 'apply':
      await write('design',{layout:editor.layout});
      editor=null;navigate('home');return toast(t('已儲存地圖。'));
    case 'abandon':editor=null;return navigate('home');
    case 'export':return saveFile(serialize(editor.layout),true);
    case 'save':
      await api('files',d.doc);
      if(modal===d){
        dismiss();
        toast(t('已另存至虛擬檔案。'));
      }
      return;
    case 'show':return exhibit();
    case 'slide':return exhibit(i);
    case 'card':
      if(model()?.lit===31&&d.i===i)saveFile(ui.souvenir(i,model().layout),false);
      return;
    case 'lens':dismiss();return view.adjust(id);
    case 'mode':
      if(!view||mode==='loading'||xr)return;
      vr=false;
      return view.mount(mode!=='flat');
    case 'dest':return dialog('dest',t('地點'),ui.dest(model()));
    case 'jump':case 'next':{
      const n=a==='jump'?i:districts.findIndex((_,j)=>!hasLight(model().lit,j));
      dismiss();
      if(wide)view.adjust('wide');
      if(n>=0)return move(landing(n));
      return;
    }
    case 'light':return light(i);
    case 'vr':
      if(!vr||!view?.engine?.vr)return;
      if(music?.chosen){toast(t('請先關閉配樂。'));return;}
      if(xr)return view.engine.vr();
      return prompt('vr',t('進入 VR'),t('用控制器指向地面移動。靠近地標後，指向同一座地標旁的地面再按一下點燈。可由頭戴裝置退出。'),'headset','vr');
    case 'headset':
      dismiss();
      try{await view.engine.vr();}
      catch{toast(t('無法啟動 VR，請確認裝置和瀏覽器授權。'),true);}
      return;
    case 'authorize':highlight=null;return authorize();
    case 'connect':
      if(!s.user)throw fault('LOGIN');
      navigate('lobby');return s.start();
    case 'reload':return s.start();
    case 'create':case 'close':case 'enter':{
      const room=s.rooms.find(r=>r.id===id);
      if(!room)throw fault('LINK_ISLES_STALE');
      return dialog('approve',t(({create:'開島',close:'關閉場次',enter:'加入'})[a]),ui.consent(a,room,home),
        {op:a,room:id,key:signature(room),options:{avatar:home.avatar,layout:recipe(home.layout)}});
    }
    case 'confirm':{
      const room=s.rooms.find(r=>r.id===d.room);
      dismiss();
      if(!room||signature(room)!==d.key)throw fault('LINK_ISLES_STALE');
      highlight=room.id;
      return s.request(d.op,room,d.options);
    }
    case 'retry':return s.retry();
    case 'discard':return s.discard();
    case 'wave':return dialog('wave',t('表情'),ui.signals());
    case 'signal':dismiss();return s.act('wave',{code:i});
    case 'crew':
      dialog('crew',t('在場'),ui.crew(s.world,s.time(),!!music?.chosen));
      return drawCrew();
    case 'leave':return s.leave();
    case 'music':return browse();
    case 'tune':{
      if(d?.instance!==music||!music?.current())return;
      const choice=d.list.find(p=>p.id===id);
      dismiss();
      // Opening audio may be held by a system prompt. The stop button must
      // remain actionable, including while a late audio context is resuming.
      void music.listen(choice);
      return;
    }
    case 'air':
      return prompt('air',t('前往群組電台'),t('將離場並開啟同一群組的電台。收聽、上台或開啟麥克風都要另外操作。'),'radio','radio');
    case 'radio':{
      if(!s.world||!s.seat)return;
      const store=storage(),room=s.world.room;
      if(!store)throw fault('storage');
      store.setItem('warmth.air.open',JSON.stringify({room,at:Date.now(),user:s.user}));
      s.stop();navigate('home');W.go('Air.html',b);return;
    }
  }
}
function back(){
  if(!active())return false;
  if(task)return true;
  if(modal){dismiss();return true;}
  if(page==='group'){s.leave();return true;}
  if(page==='preview'){navigate('design');return true;}
  if(page==='design'&&changed()){
    prompt('abandon',t('放棄變更'),t('尚未儲存的布置將會消失。'),'abandon','',true);
    return true;
  }
  if(page==='home')return false;
  editor=null;
  if(s.enabled)s.stop();
  navigate('home');
  return true;
}
root.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');
  if(!b||!active()||b.disabled)return;
  e.preventDefault();
  const {act,id}=b.dataset;
  if(act==='back'){if(!back())W.back();return;}
  if(act==='mute'){stopMusic();if(modal?.kind==='crew')drawCrew();return;}
  if(task)return;
  if(act==='dismiss'){dismiss();return;}
  if(s.busy&&!['leave','help'].includes(act))return;
  run(()=>perform(act,id,b),['connect','files','import','mode','restore','reload'].includes(act)?t('正在載入…'):t('處理中…'));
});
sheet.addEventListener('cancel',e=>{e.preventDefault();if(!task)dismiss();});
root.addEventListener('keydown',e=>{
  if(!active()||modal||task||!playable()||e.ctrlKey||e.metaKey||e.altKey||s.busy||!model())return;
  const m=model(),me=m.people.find(p=>p.id===m.me);
  const key=e.key.toLowerCase();
  const delta=({arrowup:[0,-1],w:[0,-1],arrowdown:[0,1],s:[0,1],arrowleft:[-1,0],a:[-1,0],arrowright:[1,0],d:[1,0]})[key];
  if(!delta)return;
  e.preventDefault();if(e.repeat)return;
  run(()=>move({x:me.x+delta[0],z:me.z+delta[1]}));
});
W.handleBack=back;
W.hasBack=()=>true;
function suspend(){
  visible=false;life++;task=null;
  if(s.enabled)s.stop();
  if(page==='group'||page==='lobby')page='home';
  clearTimeout(noticeTimer);
  $('toast').hidden=true;
  dismiss();clearView();
  main.replaceChildren();
  if(closed){home=editor=highlight=null;root.replaceChildren();}
}
function retire(){
  if(closed)return;
  closed=true;suspend();
}
W.onOwnerChange(retire);
document.addEventListener('yw:owner-leaving',retire);
window.addEventListener('offline',()=>{if(active())s.disconnect();});
window.addEventListener('online',()=>{if(active()&&s.enabled)s.wake();});
document.addEventListener('warmth:lang',()=>{
  if(!active()||task)return;
  dismiss();clearView();paint();
});
W.onVisibility(show=>{
  if(closed)return;
  if(!show){suspend();return;}
  visible=true;
  if(!current()){retire();return;}
  if(editor){paint();return;}
  const resume=page==='solo';
  run(async()=>{await load();if(resume&&active()&&home&&!modal)navigate('solo');},t('正在載入…'));
});
