import {h,set} from '../shared/markup.mjs';
import {uuid} from '../shared/uuid.mjs';
import {t,lang} from './strings.mjs';
import * as v from './views.mjs';
import {media} from './media.mjs';
import {director} from './direction.mjs';
import {config,player} from './story.mjs';
import {release} from './picture.mjs';
import {sample} from './sample.mjs';
import {draw} from './figures.mjs';
import {assigned as sameActor,generate,prompt,proposal} from './cast.mjs';

import {room} from './improv.mjs';
import {outline} from './outline.mjs';
import {publish,capture} from './publish.mjs';
import {film,videoFormat} from './film.mjs';

const W=window.WOS,D=window.YWStage,A=window.YWAvatars;
const $=q=>document.querySelector(q),desk=$('#desk'),dialog=$('dialog'),sheet=$('#sheet');
const base='/api/core/stage',scope=window.YWIdn?.scope||'';
const scratchKey='warmth.stage.draft.'+JSON.stringify([W.draftOwner(),scope]);
const s={mode:'library',visible:false,closed:false,busy:false,dirty:false,tab:'cast',scene:0,
  list:null,cursor:0,q:'',row:null,actors:[],closets:new Map(),voices:new Map(),recover:null,
  generation:0,shown:-1,pending:null,queued:false,authority:0};
const current=()=>!s.closed&&W.isCurrentProfile();
const live=()=>current()&&s.visible;
const active=()=>live()&&s.mode==='show';
const actor=id=>s.actors.find(a=>a.id===id);
const getCast=role=>s.row?.cast.find(p=>p.role===role);
const theater=media(W,()=>live()&&(active()||book.preview()),key=>notify(v.message(key),true));
const book=director({s,live,panel,modal:()=>modal,close:closePanel,paint,dirty,notify,step,
  person:(cue,role)=>renderPerson(s.scene,cue,role)});
function renderPerson(scene,cue,role){
  const assignment=getCast(cue.role);
  const model=!assignment&&role&&config(s.row,scene).figures.find(x=>x.role===role.id)?.figure;
  if(!model)return theater.show($('#person'),role,cue,assignment).catch(issue);
  theater.clear();
  set($('#person'),draw(model,cue.feeling,role.name));
}
function endScene(){theater.clear();book.clear();}
// A device voice was selected for this performer. Do not silently
// transfer it to an unassigned stage name or to a replacement actor.
function reviewVoices(next,actors=s.actors) {
  for(const role of s.voices.keys()){
    const before=getCast(role),after=next.find(p=>p.role===role);
    if(!before&&!after)continue;
    const who=after&&actors.find(a=>a.id===after.cid);
    if(!before||!after||!who?.voice||!sameActor(before,who)||!sameActor(after,who))s.voices.delete(role);
  }
}
let timer=0,modal=null,scratch='',initialized=false;
const check=(ok,code='position_changed')=>{if(!ok) throw Error(code);};
const fresh=gen=>gen===s.generation&&current();
const cue=()=>({role:'',text:'',feeling:'neutral'});
const scene=()=>({id:uuid(),title:'',set:'twilight',lines:[cue()],exit:'next',choices:[]});
const startDoc=(script={format:D.format,roles:[],scenes:[scene()]},title='')=>({
  script,title,id:uuid(),rev:0,cast:[],slots:[],visual:[],position:initialPosition()
});
function initialPosition(){return {version:0,scene:0,line:0,started:false,finished:false,path:[],endings:[]};}
function notify(text='',bad=false) {
  const st=dialog.open?$('#error'):$('#status');
  st.textContent=text;
  st.classList.toggle('bad',bad);
}
function issue(error){
  if(s.closed)return;
  const reason=error?.data?.error||error.message;
  if(!current()||reason==='profile_changed')return retire();
  notify(v.message(reason),true);
}
let improv=null;
function retire(){
  improv?.destroy();improv=null;
  s.closed=true;s.visible=false;s.generation++;
  clearTimeout(timer);
  closePanel();endScene();
  s.voices.clear();s.closets.clear();
  Object.assign(s,{row:null,actors:[],recover:null,list:null,pending:null,original:null});
  scratch='';
  desk.replaceChildren();$('#nav').replaceChildren();$('#source').value='';
  notify(v.message('expired'),true);
}
function controls(busy) {
  s.busy=busy;
  desk.setAttribute('aria-busy',String(busy));
  desk.inert=busy;
  $('#nav').inert=busy;
  // Inert alone does not cover delayed native picker/input events on all
  // browsers. Mark fields unavailable while waiting for the cast or a save.
  for(const el of document.querySelectorAll('#desk :is(input,textarea,select,button),#nav button')) {
    if(busy&&!el.disabled){el.dataset.stageBusy='';el.disabled=true;}
    if(!busy&&el.hasAttribute('data-stage-busy')){
      el.disabled=false;delete el.dataset.stageBusy;
    }
  }
  $('#studio').classList.toggle('busy',busy);
  for (const ele of sheet.querySelectorAll('button:not([data-op="cancel"]),textarea'))ele.disabled=busy;
}
async function run(task) {
  if (!live()||s.busy)return;
  controls(true);notify();
  try {await task();}
  catch(e) {if(e.name!=='AbortError')issue(e);}
  finally {
    controls(false);
    if(s.queued&&live()){s.queued=false;refresh();}
  }
}
function closePanel(){
  modal?.controller?.abort();
  release(modal);
  modal=null;
  if(dialog.open)dialog.close();
  sheet.replaceChildren();$('#error').textContent='';
}
function panel(title,content,data){
  modal=data;
  set(sheet,h`<div class="spread"><h2 id="headline">${t(title)}</h2>${v.button('cancel','取消','quiet')}</div>${content}`);
  $('#error').textContent='';
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
}
function nav(){
  const el=$('#nav');
  if(s.mode==='improv')set(el,v.button('leaveRoom','結束對戲','quiet'));
  if(s.mode==='library')set(el,v.button('reload','重新整理','quiet'));
  if(s.mode==='edit')set(el,v.button('save','儲存','primary'));
  if(s.mode==='show')set(el,v.button('finish','退出演出','quiet'));
}
function translate(){
  document.documentElement.lang=lang();
  document.title=t('分鏡劇場')+' · WARMTH STUDIO';
  $('h1').textContent=t('分鏡劇場');
  $('#back').ariaLabel=t('返回');
}
function paint({top=false,focus=''}={}) {
  if(!live())return;
  nav();
  if(improv){improv.render();return;}
  const y=desk.scrollTop;
  if(s.mode==='library'&&s.list)set(desk,v.shelf(s));
  if(s.mode==='edit'){theater.clear();set(desk,v.editor(s));}
  if(s.mode==='show')perform();
  book.rendered();
  desk.scrollTop=top?0:y;
  if(s.busy)controls(true);
  // Only the original field may receive the deferred focus. A quick
  // tap on a different input or a redraw must win over our suggestion.
  const el=focus&&desk.querySelector(focus);
  if (el)requestAnimationFrame(()=>{
    if (!live()||s.busy||dialog.open||!desk.contains(el)||document.activeElement!==document.body)return;
    el.scrollIntoView({block:'nearest'});
    el.focus({preventScroll:true});
  });
}

// Tab-local crash recovery. Only one uncommitted script per tab. Do not
// copy private cast references, model proposals, voices or media into it.
function recover() {
  try {
    const raw=sessionStorage.getItem(scratchKey);
    if(!raw)return null;
    const r=JSON.parse(raw);
    check(Number.isFinite(r.at)&&typeof r.title==='string'&&r.title.length<=100);
    const script=D.script(r.script);
    return {script,visual:D.directions(script,r.visual||[],true),title:r.title,raw};
  }catch{return null;}
}
function clearScratch() {
  clearTimeout(timer);
  if(!scratch)return;
  try {if(sessionStorage.getItem(scratchKey)===scratch)sessionStorage.removeItem(scratchKey);}
  catch {notify(v.message('scratch'),true);}
  scratch='';
}
function store(){
  clearTimeout(timer);
  if(!current()||!s.dirty||!s.row)return false;
  try {
    const prior=sessionStorage.getItem(scratchKey);
    if(prior&&prior!==scratch)throw Error('conflict');
    const {title,script}=s.row;
    const line=JSON.stringify({title,script:D.script(script),visual:D.portable(script,s.row.visual).visual,at:Date.now()});
    sessionStorage.setItem(scratchKey,line);
    check(sessionStorage.getItem(scratchKey)===line);
    scratch=line;
    return true;
  }catch{notify(v.message('scratch'),true);return false;}
}
function dirty() {
  s.dirty=true;
  if($('#version'))$('#version').textContent=v.status(s);
  clearTimeout(timer);timer=setTimeout(store,300);
}
function abandon() {
  if(s.dirty && !confirm(t('放棄這次尚未儲存的修改？')))return false;
  return true;
}
async function library(cursor=s.cursor,q=s.q) {
  const gen=++s.generation;
  const data=await W.api(base+'?'+new URLSearchParams({cursor:String(cursor),q}));
  if(!fresh(gen))return;
  if(!data.items.length&&cursor>0)return library(0,q);
  if (s.mode==='edit')clearScratch();
  endScene();closePanel();
  Object.assign(s,{mode:'library',row:null,list:data,recover:recover(),cursor,q,pending:null,dirty:false});
  s.closets.clear();s.voices.clear();s.actors=[];s.original=null;
  paint({top:true});
}
async function roster(row) {
  const actors=(await W.api(base+'/actors')).map((a,i)=>({...a,no:i+1}));
  const closet=new Map();
  const cast=row.cast.filter(p=>actors.some(a=>sameActor(p,a)));
  await Promise.all(cast.map(async p=>{
    try {closet.set(p.cid,(await A.looks(p.cid)).items);}
    catch {closet.set(p.cid,[]);}
  }));
  return {actors,closets:closet,cast};
}
async function edit(row,isDraft=false,tab) {
  const gen=++s.generation,items=await roster(row);
  if(!fresh(gen))return;
  const missing=row.missing||row.cast.length!==items.cast.length;
  endScene();
  Object.assign(s,{mode:'edit',scene:0,testLine:0,row:{visual:[],slots:[],...row,cast:items.cast},actors:items.actors,closets:items.closets,
    tab:tab||(row.position.started?'run':isDraft?'cast':'write'),dirty:false,pending:null,recover:null,
    original:JSON.stringify(row.script)});
  s.voices.clear();
  if (isDraft)dirty();
  paint({top:true});
  if (missing)notify(v.message('missing_cast'),true);
}
async function open(id,at=0) {
  const gen=s.generation;
  check(/^[a-z0-9_-]{12,64}$/i.test(id)&&Number.isSafeInteger(at)&&at>=0,'missing_file');
  if(at){
    const old=await W.api('/api/core/files/'+id+'?at='+at);
    check(old.kind==='stage'&&old.reading===at,'file_changed');
    if(fresh(gen))return edit(startDoc(D.script(old.body),old.title.slice(0,84)+' · v'+at),true);
  } else {
    const row=await W.api(base+'/'+id);
    if(fresh(gen))return edit(row);
  }
}
function intent() {
  try {
    const raw=sessionStorage.getItem('warmth.stage.open');
    if(!raw)return;
    sessionStorage.removeItem('warmth.stage.open');
    const r=JSON.parse(raw);
    if (r.owner===W.draftOwner()&&r.scope===scope&&Date.now()-r.time>=0&&Date.now()-r.time<60000)return r;
  } catch {}
}
async function save(copy=false) {
  const row=s.row,gen=s.generation;
  check(row.title.trim(),'bad_filename');
  const title=copy?window.prompt(t('副本名稱'),row.title.slice(0,87)+' · '+t('副本')):row.title;
  if(title===null)return;
  const data=D.script(row.script);
  const reset=!copy&&(row.position.started||row.slots.length>0)&&s.dirty&&s.original!==JSON.stringify(data);
  if(reset&&!confirm(t(row.slots.length?'修改劇情會重設進度、結局和書籤。要保留原版請先另存副本。繼續儲存？':'修改劇情會重設本次進度和結局紀錄。保留原版請選「另存副本」。繼續儲存？')))return;
  const resetBook=!!row.detached&&!copy;
  if(resetBook&&!confirm(t('舊版曾修改劇本。重新開始編排並清除已失效的視覺設定和書籤？')))return;
  const body={title,script:data,cast:row.cast,id:copy?uuid():row.id,rev:copy?0:row.rev,
    version:copy?0:row.position.version,reset,resetBook,visual:row.visual};
  const next=await W.api(base,{body});
  if(!fresh(gen))return;
  clearScratch();
  reviewVoices(next.cast);
  s.row=next;s.dirty=false;s.pending=null;s.original=JSON.stringify(next.script);
  paint();
  notify(v.message('saved'));
}
function download(edition=false){
  const {title,script,visual}=s.row;
  const clean=edition?D.portable(script,visual):D.script(script);
  if(!confirm(t(edition?'匯出包含劇中設定、台詞、分支和內建視覺效果。請確認可以分享。相簿圖片、選角和書籤不會匯出。':'匯出會包含舞台名、劇中設定、台詞和分支。請確認這些內容可以分享。')))return;
  const url=URL.createObjectURL(new Blob([JSON.stringify(clean)],{type:'application/json'}));
  const a=document.createElement('a');
  a.download=(title.trim()||'Story').replace(/[\\/:*?"<>|]/g,'-')+(edition?'.story.json':'.stage.json');a.href=url;
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
async function importFile(file){
  if(!file)return;
  check(file.size<=D.maxEdition,'too_large');
  const gen=s.generation;
  const {script,visual}=D.unpack(await file.text(),false);
  const error=D.ready(script);
  if (!live()||!fresh(gen))return;
  if (error&&!confirm(v.message(error)+'\n'+t('以未完成的草稿開啟？')))return;
  if(fresh(gen))return edit({...startDoc(script,file.name.replace(/(?:\.(?:stage|story))?\.json$/i,'').slice(0,92)),visual},true,visual.length?'novel':'cast');
}

async function step(action,choice,detail={}) {
  const {row}=s;
  check(row?.rev&&!s.dirty,'file_changed');
  const gen=s.generation,pos=row.position;
  const stamp=JSON.stringify([row.id,row.rev,pos.version,action,choice,detail]);
  if (s.pending?.stamp!==stamp) {
    const reset=action==='start'&&pos.started&&!pos.finished;
    if(reset&&!confirm(t('從第一幕重新開始？目前讀到的位置將會重設。')))return;
    s.pending={stamp,body:{...detail,action,choice,rev:row.rev,version:pos.version,reset,key:uuid()}};
  }
  const result=await W.api(base+'/'+row.id+'/step',{body:s.pending.body});
  if(!fresh(gen)||s.row!==row)return;
  s.pending=null;
  const missing=result.cast.length<row.cast.length;
  reviewVoices(result.cast);
  row.position=result.position;row.cast=result.cast;row.slots=result.slots||[];
  if(action!=='erase')s.mode='show';
  paint({top:true});
  if (missing)notify(v.message('missing_cast'),true);
}
function currentLine() {
  const {position:p,script}=s.row,scene=script.scenes[p.scene];
  const l=scene.lines[p.line],role=script.roles.find(r=>r.id===l.role);
  const assigned=getCast(l.role);
  return {scene,l,role,assigned,p};
}
function voice(){
  if(!active()||!$('#voice'))return;
  const {l,assigned}=currentLine();
  const unavailable=assigned&&!actor(assigned.cid)?.voice;
  $('#voice').hidden=!!unavailable;
  if (unavailable)$('#voice').replaceChildren();
  else set($('#voice'),v.voice(s.voices.get(l.role)||''));
}
function perform() {
  const {scene,l,role,assigned,p}=currentLine();
  if (p.scene!==s.shown || !$('#person')) {
    theater.clear();
    set(desk,player(scene,p.scene,config(s.row,p.scene)));
    s.shown=p.scene;
  }
  set($('#dialogue'),v.caption(scene,p,role,p.scene+1<s.row.script.scenes.length));
  const log=$('details');
  log.ontoggle=()=>{if(active()&&log.open)set($('#log'),v.transcript(s.row));};
  if(log.open)set($('#log'),v.transcript(s.row));
  voice();
  renderPerson(p.scene,l,role);
}
async function resume(){
  const gen=s.generation,row=await W.api(base+'/'+s.row.id);
  if(!fresh(gen))return;
  check(row.rev===s.row.rev,'file_changed');
  check(row.position.started&&!row.position.finished&&!row.issue);
  reviewVoices(row.cast);
  s.mode='show';s.row=row;
  paint({top:true});
  if(row.missing)notify(v.message('missing_cast'),true);
}
function stop() {
  endScene();
  s.mode='edit';s.tab='run';s.shown=-1;
  paint({top:true});
}
async function ai(index) {
  const l=s.row.script.scenes[s.scene].lines[index],p=getCast(l.role);
  check(p,'role_permission');
  const data={controller:new AbortController(),p,index,l,scene:s.scene,gen:s.generation,authority:s.authority};
  panel('試寫台詞',h`<p>${t('正在查詢模型…')}</p>`,data);
  const preview=await proposal(W,p,data.controller.signal);
  if(modal!==data)return;
  check(s.authority===data.authority,'role_permission');
  data.preview=preview;
  const context=prompt(s.row.script,s.scene,index,'',lang());
  panel('試寫台詞',v.aiPanel(p,preview,context),data);
}
async function writeLine(){
  const data=modal;
  if (!data?.preview||!$('#style'))return;
  const {p,preview,index,scene}=data;
  const style=$('#style').value;
  const content=prompt(s.row.script,scene,index,style,lang());
  const valid=()=>live()&&modal===data&&fresh(data.gen)&&s.authority===data.authority&&s.scene===scene;
  check(valid(),'role_permission');
  panel('試寫台詞',h`<p>${t('正在生成，取消後不會套用台詞。')}</p>`,data);
  try {
    data.draft=await generate({W,p,proposal:preview,content,signal:data.controller.signal,current:valid});
    if(!valid())return;
    panel('預覽草稿',h`<p>${t('確認後會替換編輯中的這句台詞，仍需手動儲存。')}</p>
      <div class="words">${data.draft}</div>${v.button('accept','採用這句','primary')}`,data);
  } catch(err){
    if(modal===data)notify(v.message(err.message==='role_permission'?'forbidden':'ai_error'),true);
  }
}
function accept(){
  const data=modal;
  check(data?.draft&&data.authority===s.authority&&fresh(data.gen)&&
    data.scene===s.scene&&getCast(data.l.role)===data.p&&s.row.script.scenes[s.scene].lines[data.index]===data.l,'role_permission');
  data.l.text=data.draft;
  closePanel();dirty();paint({focus:'[data-cue="'+data.index+'"] textarea'});
}

function moveOrRemove(op,key) {
  const {roles,scenes}=s.row.script;
  const [action,kind]=op.split('-');
  const here=scenes[s.scene],i=Number(key);
  const list=({scene:scenes,role:roles,cue:here.lines,choice:here.choices})[kind];
  check(list?.[i]);
  const current=list[i];
  if(action==='cut') {
    if(!confirm(t('移除這個項目？移除角色後，原台詞會改成旁白。')))return;
    if (kind==='role') {
      s.row.cast=s.row.cast.filter(g=>g.role!==current.id);
      s.voices.delete(current.id);
      for(const v of s.row.visual)v.figures=v.figures.filter(x=>x.role!==current.id);
      for(const sc of scenes)for(const l of sc.lines)if(l.role===current.id)l.role='';
    }
    if(kind==='scene'){
      s.row.visual=s.row.visual.filter(v=>v.id!==current.id);
      for(const sc of scenes)for(const c of sc.choices)if(c.to===current.id)c.to='';
    }
    list.splice(i,1);
  } else {
    const target=action==='up'?i-1:i+1;
    check(!!list[target]);
    [list[i],list[target]]=[list[target],list[i]];
  }
  s.scene=Math.max(0,scenes.indexOf(here));
  dirty();paint({top:kind==='scene'});
}
const blank=()=>({caption:'',to:''});
async function change(field) {
  const {key:k,i}=field.dataset,val=field.value;
  if(k==='figure'||k==='visual'||k==='proof')return book.field(k,i,val);
  if(k==='voice'){
    const {l}=currentLine();
    s.voices.set(l.role,val);
    theater.stop();voice();return;
  }
  const {row}=s,{roles,scenes}=row.script;
  const sc=scenes[s.scene];
  if(k==='scene'){
    s.scene=scenes.findIndex(x=>x.id===val);s.testLine=0;paint();return;
  }
  if (k==='cast') {
    const r=roles[i],a=actor(val);
    const updated=row.cast.filter(p=>p.role!==r.id);
    if(a){
      check(!updated.some(p=>p.cid===val),'bad_cast');
      updated.push({role:r.id,cid:a.id,name:a.name,created:a.createdAt,actorKey:a.actorKey,look:''});
      if(!s.closets.has(a.id)) {
        let looks=[];
        try {looks=(await A.looks(a.id)).items;} catch {notify(v.message('lookMissing'),true);}
        if(!current()||s.row!==row)return;
        s.closets.set(a.id,looks);
      }
    }
    s.voices.delete(r.id);
    row.cast=updated;
  }
  if (k==='look') getCast(roles[i].id).look=val;
  if (k==='role'||k==='feeling')sc.lines[i][k]=val;
  if (k==='set')sc.set=val;
  if (k==='to')sc.choices[i].to=val;
  if (k==='exit') {
    if(sc.choices.some(c=>c.caption||c.to)&&!confirm(t('切換轉場會移除這一幕的分支選項。繼續？'))){
      field.value=sc.exit;return;
    }
    sc.exit=val;sc.choices=val==='choose'?[blank(),blank()]:[];
  }
  dirty();
  paint();
}
function type(field) {
  if (s.mode!=='edit'||!live()||s.busy||!field.dataset.key)return;
  const {key:k,i}=field.dataset,val=field.value;
  const {roles,scenes}=s.row.script,sc=scenes[s.scene];
  if(k==='project')s.row.title=val;
  if(k==='name'||k==='part')roles[i][k]=val;
  if(k==='title'){
    sc.title=val;
    const select=$('[data-key=scene]');
    if(select)select.options[s.scene].textContent=String(s.scene+1).padStart(2,'0')+' · '+(val||t('未命名'));
  }
  if(k==='text')sc.lines[i].text=val;
  if(k==='caption')sc.choices[i].caption=val;
  dirty();
}

function record(title,lines){
  closePanel();
  if(!videoFormat())return notify(t('裝置無法錄製影片。'),true);
  const data={controller:new AbortController(),kind:'record'};
  panel('錄製影片',h`<p>${t('以內建插畫錄製無聲影片，錄製期間請保持畫面開啟。')}</p>
    <button type="button" id="im-film" class="primary">${t('開始錄製')}</button>`,data);
  $('#im-film').onclick=async e=>{
    e.target.disabled=true;
    try{
      await film(title,lines,data.controller.signal,(i,n)=>{if(modal===data)$('#im-film').textContent=i+' / '+n;});
      if(modal===data)closePanel();
    }catch(err){
      if(modal===data){closePanel();if(err.name!=='AbortError')notify(t('裝置無法錄製影片。'),true);}
    }
  };
}
function played(){
  const {script,position}=s.row;
  return position.path.flatMap(i=>{
    const sc=script.scenes[i],v=config(s.row,i);
    return sc.lines.slice(0,i===position.scene?position.line+1:sc.lines.length).map(l=>({
      who:script.roles.find(r=>r.id===l.role)?.name||t('旁白'),text:l.text,set:sc.set,
      figure:v.figures.find(f=>f.role===l.role)?.figure,feeling:l.feeling
    }));
  });
}
function exitRoom(){
  if(!improv)return;
  improv.destroy();improv=null;
  s.mode=s.modeBefore;s.shown=-1;
  if(live()){paint({top:true});refresh();}
}
async function enterRoom(cid=''){
  if(improv)return;
  const gen=s.generation,authority=s.authority;
  const actors=await W.api(base+'/actors');
  if(!fresh(gen)||!live()||authority!==s.authority)return;
  const i=s.mode==='show'?s.row.position.scene:s.scene;
  endScene();s.modeBefore=s.mode;s.mode='improv';
  improv=room({W,s,live,panel,close:closePanel,modal:()=>modal,notify,exit:exitRoom,record});
  nav();
  try{improv.open({actors,row:s.row,i,cid});}
  catch(err){exitRoom();throw err;}
}
async function act(op,k,el){
  switch(op) {
    case 'room':return enterRoom();
    case 'leaveRoom':return improv?.leave();
    case 'publish':
      if(confirm(t('離線檔包含所有分支與結局，不含私人照片、造型和選角。繼續？')))publish(s.row);
      return;
    case 'txt':case 'png':return capture(s.row.title,played(),op,active);
    case 'film':return record(s.row.title,played());
    case 'outline':return outline({W,s,panel,close:closePanel,live,modal:()=>modal,apply:script=>{
      if(!live()||s.dirty||s.mode!=='edit'||s.busy)return;
      run(()=>edit({...startDoc(script,script.scenes[0].title),cast:s.row.cast},true,'novel'));
    }});
    case 'reload': return library();
    case 'prev': return library(s.cursor-50);
    case 'next': return library(s.list.next);
    case 'new':return edit(startDoc(),true);
    case 'sample':return edit({...startDoc(),...sample()},true,'novel');
    case 'open':return open(k);
    case 'files': W.go('Files.html',el);return;
    case 'import':$('#source').click();return;
    case 'discard':
      if (confirm(t('捨棄這份分頁草稿？'))) {
        scratch=s.recover.raw;clearScratch();s.recover=recover();paint();
      }
      return;
    case 'restore': {
      const r=s.recover;
      scratch=r.raw;
      return edit({...startDoc(r.script,r.title.slice(0,78)+' · '+t('復原稿')),visual:r.visual},true,'write');
    }
    case 'save':return save();
    case 'copy':return save(true);
    case 'export':return download();
    case 'edition':return download(true);
    case 'novel':s.tab='novel';s.testLine=0;paint({top:true});return;
    case 'cast':case 'write':case 'run':s.tab=op;paint({top:true});return;
    case 'jump':s.scene=Number(k);s.tab='write';paint({top:true});return;
    case 'wardrobe':{
      const p=getCast(s.row.script.roles[k].id);
      check(p,'role_permission');
      if(s.dirty&&!confirm(t('請先儲存劇本及選角，才能打開造型。現在儲存？')))return;
      if(s.dirty)await save();
      if(!live()||s.dirty)return;
      sessionStorage.setItem('warmth.avatar.char',p.cid);
      W.go('Avatar.html',el);return;
    }
    case 'begin':return step('start');
    case 'resume':return resume();
    case 'advance':return step('next');
    case 'choose':return step('choose',Number(k));
    case 'finish':return stop();
    case 'speak': {
      const {l,assigned}=currentLine();
      return theater.speak(l.text,s.voices.get(l.role),assigned);
    }
    case 'silence':return theater.stop();
    case 'ai':return ai(Number(k));
    case 'excerpt':$('#style').value=modal.preview.excerpt;return;
    case 'generate':return writeLine();
    case 'accept':return accept();
    case 'matchFigures':case 'art':case 'pick':case 'useArt':case 'beforeArt':case 'moreArt':case 'unpin':case 'clearStyle':
    case 'inspect':case 'sound':case 'marks':case 'mark':case 'recall':case 'erase':return book.handle(op,k);
  }
  if(/^(cut|up|down)-/.test(op))return moveOrRemove(op,k);
  const {roles,scenes}=s.row.script;
  const sc=scenes[s.scene];
  let focus;
  switch(op){
    case 'add-role':
      roles.push({id:uuid(),name:'',part:''});
      focus='[data-part="'+(roles.length-1)+'"] input';break;
    case 'add-scene':
      check(scenes.reduce((sum,x)=>sum+x.lines.length,0)<D.max.cues,'max_lines');
      scenes.push(scene());s.scene=scenes.length-1;focus='[data-key=title]';break;
    case 'add-cue':
      sc.lines.push(cue());
      focus='[data-cue="'+(sc.lines.length-1)+'"] textarea';break;
    case 'add-choice':
      sc.choices.push(blank());
      focus='[data-key=caption][data-i="'+(sc.choices.length-1)+'"]';break;
    default:return;
  }
  dirty();paint({focus,top:op==='add-scene'});
}
function back() {
  if(dialog.open){closePanel();return true;}
  if(s.busy)return true;
  if(improv){improv.leave();return true;}
  if(s.mode==='show'){stop();return true;}
  if(s.mode==='edit') {
    if(abandon())run(()=>library());
    return true;
  }
  return false;
}
function refresh() {
  if(!live()||s.busy||dialog.open) {s.queued=true;return;}
  if(improv){improv.render();return;}
  if(s.mode==='library')return run(()=>library());
  // Keep unsaved edits. A new revision must never be silently accepted.
  run(async()=>{
    const row=s.row,gen=s.generation;
    if (!row)return;
    if(s.mode==='show') {
      const freshRow=await W.api(base+'/'+row.id).catch(e=>{stop();throw e;});
      if(!fresh(gen))return;
      if(row.rev!==freshRow.rev||row.position.version!==freshRow.position.version){
        stop();throw Error('position_changed');
      }
    }
    const items=await roster(row);
    if(!fresh(gen))return;
    const missing=row.cast.length!==items.cast.length;
    reviewVoices(items.cast,items.actors);
    s.actors=items.actors;s.closets=items.closets;row.cast=items.cast;
    paint();
    if (missing)notify(v.message('missing_cast'),true);
  });
}
function invalidate() {
  s.authority++;
  if(improv){improv.invalidate();return;}
  endScene();
  if (dialog.open) {closePanel();notify(v.message('forbidden'),true);}
  refresh();
}
function activate(on) {
  s.visible=on;
  if(s.closed)return;
  if(!on) {
    improv?.pause();store();closePanel();endScene();return;
  }
  if(improv){improv.render();return;}
  const jump=intent();
  if(jump?.room&&typeof jump.cid==='string'&&!s.dirty&&!s.busy){
    initialized=true;
    run(async()=>{await library();if(live())await enterRoom(jump.cid);});
    return;
  }
  if(jump&&!s.dirty&&!s.busy) {
    initialized=true;
    run(async()=>{
      try {await open(jump.id,jump.at);}
      catch(e){await library();throw e;}
    });
    return;
  }
  if (!initialized) {initialized=true;run(()=>library());}
  else refresh();
}
$('#studio').addEventListener('click',e=>{
  const b=e.target.closest('[data-op]');if(!b)return;
  const {op,k}=b.dataset;
  if(op==='back'){if(!back())W.back();return;}
  if(op==='cancel'){closePanel();return;}
  run(()=>act(op,k,b));
});
$('#source').onchange=e=>{
  const file=e.target.files[0];e.target.value='';
  run(()=>importFile(file));
};
desk.addEventListener('submit',e=>{
  e.preventDefault();
  if(e.target.id==='search'){
    const q=new FormData(e.target).get('q').trim();
    run(()=>library(0,q));
  }
});
desk.addEventListener('input',e=>{
  if(e.target.matches('input,textarea'))type(e.target);
});
desk.addEventListener('change',e=>{
  if(!improv&&e.target.matches('select'))run(()=>change(e.target));
});
dialog.addEventListener('cancel',e=>{e.preventDefault();closePanel();});
document.addEventListener('warmth:lang',()=>{
  translate();
  if(!dialog.open)paint();
});
window.addEventListener('pagehide',()=>{improv?.pause();store();endScene();closePanel();});
window.addEventListener('storage',e=>{if(e.key==='warmth.avatar.rev')invalidate();});
globalThis.speechSynthesis?.addEventListener('voiceschanged',voice);
W.hasBack=()=>true; // The library also has the permanent back button.
W.handleBack=back;
translate();
if (!W.live||!D) {controls(false);notify(v.message('local'),true);}
else {
  W.onOwnerChange(retire);book.listen();
  W.on(e=>{
    if(s.closed||e.type!=='refresh')return;
    if(['characters','all','core:privacy'].includes(e.scope)&&s.mode!=='library')invalidate();
    else if (s.mode==='library'&&['files:change','all','core:privacy'].includes(e.scope))refresh();
  });
  W.onVisibility(activate);
}
