import {h,set} from '../shared/markup.mjs';
import {api,signature,capabilities,preview} from './player.mjs';
import {editions,publisher,stamped} from './editions.mjs';
import demo from './example.mjs';
import {t,capName,error,outcome} from './strings.mjs';

const W=window.WOS,A=window.YWApps,K=window.YWDevKit;
const $=q=>document.querySelector(q),main=$('#content'),sheet=$('#sheet');
const owner=W.draftOwner();
const nav=[['library','已安裝'],['edit','程式編輯'],['shelf','發行'],['log','操作紀錄']];
const back=h`<svg width="22" height="22" aria-hidden="true" viewBox="0 0 24 24"><path d="m15 5-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
const brand=h`<svg class="brand" aria-hidden="true" viewBox="0 0 128 110" fill="none">
  <path d="M6 70 38 18 123 42 95 93Z" stroke="currentColor" opacity=".5" stroke-dasharray="4 5"/>
  <path d="m5 56 36-44 77 21-35 45z" fill="currentColor" opacity=".14"/>
  <g stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
  <path d="M51 33 29 46l13 16m36-26 14 15-23 13m3-44L49 78" />
  <path d="M103 72v24M91 84h24M20 13v12M14 19h12" stroke-width="2"/></g></svg>`;
let page='library',draft=null,busy=false,visible=false,dead=false,formRunner,revision=0;
let queuedResume=false;
let review=null,log=[],next=null,focusId=location.hash.slice(1),hasChanges=false;
if(focusId==='shelf'){page='shelf';focusId='';}
const state=new Map();
const current=()=>!dead&&W.isCurrentProfile()&&owner===W.draftOwner();
const foreground=n=>current()&&visible&&revision===n;
const buttons=(key,label,extra='')=>h`<button type="button" data-do="${key}" class="${extra}">${t(label)}</button>`;
const shelf=editions({main,dialog,buttons,notify,foreground,show,install:installEdition});
const checks=(p=[])=>K.permissions.map(key=>h`<label class="check">
 <input name="grant" type="checkbox" value="${key}" ${p.includes(key)?'checked':''}>
 <span>${capName(key)}<small>${key}</small></span></label>`);
const field=(name,label,v,len)=>h`<label>${t(label)}
  <input name="${name}" value="${v}" maxlength="${len}" autocomplete="off" spellcheck="false"></label>`;
function notify(text) {
  const el=$('#status');el.hidden=!text;
  set(el,text?h`<span>${text}</span>${buttons('dismiss','關閉')}`:'');
}
function waiting(on) {
  busy=on;
  $('#progress').hidden=!on;
  $('#progress').textContent=on?t('正在處理…'):'';
  $('#developer').setAttribute('aria-busy',String(on));
}
function tabs() {
  set($('#bar'),h`<button type="button" class="back" aria-label="${t('返回')}" data-do="back">${back}</button>
    <div><small class="kicker">WARMTH DEVELOPER</small><h1>${t('開發者控制台')}</h1></div>
    ${buttons('guide','手冊','quiet')}`);
  set($('#tabs'),nav.map(([id,label])=>h`<button type="button" aria-pressed="${String(page===id)}"
    data-do="${id}">${t(label)}</button>`));
}
function close() {
  if(sheet.open)sheet.close();
  sheet.replaceChildren();
  review=null;
}
function dialog(title,content,action) {
  close();
  review=action;
  set(sheet,h`<div class="stack"><div class="flex">
    <h2 id="heading">${t(title)}</h2>${buttons('close','關閉','quiet')}</div>
    ${content}<p role="alert" id="problem" hidden></p></div>`);
  sheet.showModal();sheet.scrollTop=0;
}
function card(m) {
  const app=state.get(m.id);
  const canRun=!!app?.enabled;
  return h`<article class="sheet stack" data-id="${m.id}">
    <div class="name"><b class="badge" aria-hidden="true">${m.emoji}</b><div>
      <h3>${m.name}</h3><small>${m.author} · v${m.sdk?.version}</small></div>
      <span class="pill ${canRun?'green':''}">${t(!app?'核對失敗':canRun?'已啟用':'未啟用')}</span></div>
    <code dir="ltr">${m.sdk?.id}</code>
    ${m.desc?h`<p>${m.desc}</p>`:''}
    ${app?.stamp?publisher(app.stamp):''}
    ${app?capabilities(app.sdk):h`<p role="alert">${t('程式或儲存內容不符，無法開啟。')}</p>`}
    ${app?h`<details><summary>SHA-256</summary><code dir="ltr">${app.pin}</code></details>`:''}
    <div class="flex">
      ${canRun?buttons('open','打開','ink'):''}
      ${app?buttons('access',canRun?'停用':'檢視並啟用',canRun?'':'ink'):''}
      ${app?buttons('code','檢視程式'):''}
      ${app?buttons('home',m.home?'移出主畫面':'放到主畫面'):''}
      ${app?buttons('export',app.stamp?'匯出簽章版':'匯出'):''}${buttons('remove','卸載','danger')}
    </div></article>`;
}
// Public runtime files only. A worker must confirm its exact build.
// Installation and explicit launch approval never wait for warmup.
let runtime;
function service(){
  try{return navigator.serviceWorker;}
  catch{return null;}
}
function prepareRuntime(force=false){
  const target=$('#runtime-state');
  if(!target||!current()||!visible)return;
  const worker=service()?.controller;
  const build=window.top.document.querySelector('meta[name=yw-build]')?.content;
  if(!worker||!build){target.hidden=true;return;}
  target.hidden=false;
  const n=revision;
  if(!runtime||runtime.worker!==worker||runtime.build!==build||force){
    let done;
    const result=new Promise(resolve=>{done=resolve;});
    const task=runtime={worker,build,result};
    const channel=new MessageChannel();
    const finish=value=>{
      clearTimeout(timer);
      channel.port1.close();
      task.done=true;
      done(value);
    };
    const timer=setTimeout(()=>finish(false),14500);
    channel.port1.onmessage=event=>finish(event.data===true);
    try{worker.postMessage({type:'yw-sdk-offline',build},[channel.port2]);}
    catch{finish(false);}
  }
  const job=runtime;
  if(!job.done)set(target,t('正在準備離線執行頁…'));
  job.result.then(ready=>{
    if(!foreground(n)||runtime!==job||!target.isConnected)return;
    set(target,ready?t('這台裝置已備妥離線執行頁。'):h`<span>${t('離線執行頁尚未備妥。請確認連線、儲存空間及省流量設定。')}</span>
      ${buttons('retry-runtime','重試')}`);
  });
}
service()?.addEventListener('controllerchange',()=>prepareRuntime(true));
for(const event of ['online','offline'])window.addEventListener(event,()=>prepareRuntime(true));
async function library(n) {
  const list=A.list().filter(m=>m.sdk);
  const rows=await Promise.all(list.map(async m=>{
    try{
      const result=await api('inspect/'+m.id);
      K.check(K.source(m)===(result.source??''),'changed');
      if(m.seal)result.stamp=await stamped(A.exportObj(m.id),m.seal,m.handoffs);
      return [m.id,result];
    }catch{return [m.id,null];}
  }));
  if(!foreground(n))return;
  state.clear();
  for(const [id,row] of rows)state.set(id,row);
  set(main,h`<div class="stack max">
    <section class="hero stack">
      <div class="flex"><div><small class="kicker">SDK 1.0 · WEB</small>
        <h2>${t('從一行文字開始')}</h2></div>${brand}</div>
      <p>${t('試寫一個小工具，把選定的文字帶到檔案或行事曆。')}</p>
      <div class="flex">${buttons('sample','打開範例','white')}${buttons('import','匯入套件','glass')}</div>
    </section>
    <div class="flex"><h2>${t('此身分的應用')} · ${list.length}</h2>${buttons('lab','APP 工坊','quiet')}</div>
    <small>${t('開啟雲端存檔後，程式會隨存檔同步。啟用決定只留在這台裝置。')}</small>
    ${list.length?h`<small class="flex" id="runtime-state" role="status" hidden></small>`:''}
    <div class="grid">${list.length?list.map(card):h`<div class="sheet empty">
      <b>${t('尚未安裝 SDK 應用')}</b><p>${t('先預覽範例，再回到編輯頁檢查程式。')}</p></div>`}</div>
  </div>`);
  if(list.length)prepareRuntime();
  if(focusId) {
    const el=Array.from(main.querySelectorAll('[data-id]')).find(m=>m.dataset.id===focusId);
    if(el){el.scrollIntoView({block:'nearest'});el.classList.add('active');}
    focusId='';
  }
}
function editor(p) {
  draft=p;
  const m=p.sdk;
  set(main,h`<div class="max stack">
    <div class="flex"><h2>${t('程式編輯')}</h2>
      <div class="flex">${buttons('sample','載入範例')}${buttons('import','匯入套件')}</div></div>
    <small>${t('本頁只保留這次的編輯。離開前請匯出套件。')}</small>
    <div class="columns">
    <section class="stack sheet">
      <form id="fields" class="stack" autocomplete="off">
        <div class="grid">${field('appName','名稱',p.name,16)}${field('author','作者',p.author,24)}</div>
        ${field('description','簡介',p.description,80)}
        ${field('id','套件 ID',m.id,64)}
        <div class="trio">${field('version','版本',m.version,17)}${field('emoji','圖案',p.icon.emoji,8)}
          <label>${t('顏色')}<input type="color" name="color" value="${p.icon.color}"></label></div>
        <fieldset class="stack"><legend>${t('可申請的能力')}</legend>${checks(m.permissions)}</fieldset>
        <label class="stack" for="source">HTML · UTF-8 · ≤ 150 KB
          <textarea spellcheck="false" rows="12" id="source" name="html" maxlength="150000" autocapitalize="off" autocomplete="off" autocorrect="off"></textarea></label>
      </form>
      <div class="flex">${buttons('preview','預覽')}${buttons('package','匯出')}${buttons('install','核對與安裝','ink')}${buttons('sdk-submit','發行前核對')}</div>
      <div role="alert" id="issue" hidden></div>
    </section>
    <section class="sheet stack tryout">
      <div class="flex"><h3>${t('隔離預覽')}</h3><small>${t('不寫入存檔')}</small></div>
      <div id="testbox"><p>${t('按「預覽」執行目前程式。')}</p></div>
      <pre id="trace" role="status"></pre>
    </section>
    </div></div>`);
  $('#source').value=p.html;
  $('#fields').addEventListener('submit',ev=>ev.preventDefault());
}
function capture() {
  if(!$('#fields'))return draft;
  const f=new FormData($('#fields'));
  return {schema:'warmth.app',schemaVersion:1,name:f.get('appName'),author:f.get('author'),
    description:f.get('description'),icon:{emoji:f.get('emoji'),color:f.get('color')},
    sdk:{id:f.get('id'),version:f.get('version'),api:1,permissions:f.getAll('grant')},html:f.get('html')};
}
function pack() {
  const v=K.normalize(capture()),text=JSON.stringify(v,null,2)+'\n';
  return K.parse(text);
}
function stopPreview() {
  if(formRunner){formRunner.stop();formRunner=null;}
  if($('#testbox'))set($('#testbox'),h`<p>${t('按「預覽」執行目前程式。')}</p>`);
  if($('#trace'))$('#trace').textContent='';
}
function showPreview() {
  const p=pack();
  stopPreview();
  const box=$('#testbox');
  box.replaceChildren();
  formRunner=preview(box,p,s=>{$('#trace').textContent=s;});
  box.closest('section').scrollIntoView({block:'nearest'});
}
function download(p,seal,history) {
  const signed=seal?{pkg:p,seal,...history?.length?{history}:{}}:p;
  const url=URL.createObjectURL(new Blob([JSON.stringify(signed,null,2)+'\n'],{type:'application/json'}));
  const link=document.createElement('a');
  link.download=p.sdk.id+'-'+p.sdk.version+(seal?'.warmth-release.json':'.warmth-app.json');
  link.href=url;document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function notifyAccess(aid) {
  try{window.top.dispatchEvent(new CustomEvent('warmth:sdk:changed',{detail:{aid}}));}catch{}
}
async function installEdition(n,p,seal,row,history) {
  const old=A.list().find(m=>m.sdk?.id===p.sdk.id);
  let problem='',previous='';
  if(old){
    try{
      K.source(old);
      K.check(old.seal,'source_conflict');
      await window.YWRelease.handoff.authorize(p,seal,history,{pkg:A.exportObj(old.id),seal:old.seal,history:old.handoffs});
      if(old.seal.key!==seal.key)previous=await window.YWRelease.fingerprint(old.seal.key);
    }catch(e){problem=error(e);}
  }
  if(shelf.valid(n))return reviewPackage('install',p,seal.pin,old,null,{row,seal,history,problem,previous});
}
function reviewPackage(kind,p,pin,old,record,edition) {
  const change=!!old;
  dialog(kind==='enable'?'這台裝置的啟用確認':change?'核對升級':'核對安裝',h`
    <h3>${p.name} · ${p.author||t('未署名')}</h3>
    ${old?h`<p>${t('取代已安裝版本')} v${old.sdk.version} · ${old.author||t('未署名')}</p>`:''}
    ${signature(p,pin)}
    ${edition?publisher(edition.row):record?.stamp?publisher(record.stamp):''}
    ${capabilities(p.sdk)}
    <details><summary>${t('檢視程式')}</summary><pre class="code" dir="ltr">${p.html}</pre></details>
    <p class="warn">${t((edition||record?.stamp)?'簽章可核對發行來源，無法保證身分、著作權或安全性。':'作者與 ID 由製作者填寫。指紋可比對檔案，無法證明作者身分。')}</p>
    ${edition?.problem?h`<p role="alert">${edition.problem}</p>`:h`
    <small>${t(kind==='enable'?'每次打開都要選擇允許的請求。':'安裝後需另外啟用。原有檔案和待辦將保留。')}</small>
    ${edition?.previous?h`<div class="stack key-upgrade">
      <strong>${t('此版更換了發行金鑰。')}</strong>
      <small>${t('已安裝版本的金鑰指紋')}</small><code dir="ltr">${edition.previous}</code>
      <small>${t('新金鑰指紋')}</small><code dir="ltr">${edition.row.fingerprint}</code>
      <label class="check"><input id="key-update" type="checkbox">${t('我同意採用這個應用的新發行金鑰。')}</label>
    </div>`:''}
    <label class="check"><input id="accept" type="checkbox">${t('已核對版本與來源')}</label>
    <button type="button" data-do="approve" class="ink" disabled>${t(kind==='enable'?'啟用':change?'升級':'安裝')}</button>`}`,
    {kind,p,pin,old,record,edition});
}
async function audit(n,append=false) {
  const data=await api('log'+(append&&next?'?before='+next:''));
  if(!foreground(n))return;
  const anchor=main.scrollTop;
  log=append?log.concat(data.rows):data.rows;next=data.next;
  set(main,h`<div class="max stack">
    <div class="flex"><h2>${t('操作紀錄')}</h2>${buttons('refresh','重新整理')}</div>
    <small>${t('保留最近 400 筆決定與執行結果。未記錄檔名、內文或提醒時間。')}</small>
    ${!log.length?h`<p class="sheet">${t('還沒有操作紀錄。')}</p>`:''}
    ${log.map(row=>h`<div class="sheet stack">
      <div class="flex"><b>${outcome(row.action)}</b><span class="pill">${outcome(row.outcome)}</span></div>
      <code>${row.package} · v${row.version}</code><small>${new Date(row.created).toLocaleString()}</small>
      <details><summary>SHA-256</summary><code>${row.digest}</code></details></div>`)}
    ${next?buttons('more','顯示更早紀錄'):''}</div>`);
  if(append)main.scrollTop=anchor;
}
function help() {
  dialog('手冊',h`
    <p>${t('套件以 UTF-8 輸出，含單一 HTML。版本示例 1.2.0，更新時數字必須遞增。')}</p>
    <div class="stamp"><small>notes.propose</small>
    <code>await window.WarmthSDK.proposeNote({title:"Leaf", text:"A green day."})</code></div>
    <div class="stamp"><small>agenda.propose</small>
    <code>await window.WarmthSDK.proposeReminder({title:"Look back", due:Date.now()+3600000})</code></div>
    <p>${t('提醒時間採用毫秒，限未來 366 天內。文字上限 8000 字元。每 10 分鐘最多 12 次核對。')}</p>
    <p>${t('請勿輸入帳密。應用不提供帳號、通訊、裝置或真實檔案存取。')}</p>
    <small>${t('預覽只回傳 preview。正式執行時，只有本次核准的寫入會回傳成功。')}</small>
    <div class="flex">${buttons('demo-download','下載範例')}</div>`);
}
async function show(tab) {
  if(page==='edit')draft=capture();
  stopPreview();
  close();
  shelf.reset();
  const n=++revision;
  page=tab;tabs();notify('');
  main.scrollTop=0;
  if(tab==='edit')editor(draft||K.normalize(demo));
  else {
    set(main,h`<p class="max" role="status">${t('正在處理…')}</p>`);
    if(tab==='shelf')await shelf.browse(n);
    else if(tab==='log')await audit(n);
    else await library(n);
  }
}
function errMessage(err) {
  const target=sheet.open?$('#problem'):page==='edit'?$('#issue'):null;
  if(!target) {
    if(!main.querySelector('.max.stack'))set(main,h`<div class="max stack"><p role="alert">${error(err)}</p>${buttons('refresh','重試')}</div>`);
    return notify(error(err));
  }
  target.hidden=false;target.textContent=error(err);
  target.scrollIntoView({block:'nearest'});
}
async function run(fn) {
  if(busy||!visible||!current())return;
  notify('');
  waiting(true);
  if($('#issue'))$('#issue').hidden=true;
  try { await fn(); }
  catch(err){if(current()&&visible)errMessage(err);}
  finally {
    waiting(false);
    if(queuedResume){queuedResume=false;resume();}
  }
}
function changeDraft(p) {
  if(hasChanges){
    dialog('取代編輯內容？',h`<p>${t('尚未匯出的修改會被取代。')}</p>
      ${buttons('replace','取代','danger')}`,{kind:'replace',p});
  }else return load(p);
}
async function load(p) {
  draft=p;hasChanges=false;
  if(page==='edit')main.replaceChildren();
  await show('edit');
}
async function access(app,enabled) {
  const {aid,pin,generation}=app;
  await api('enable',{aid,pin,generation,enabled,...(app.source?{source:app.source}:{})});
  notifyAccess(aid);focusId=aid;
  await show('library');
}
async function action(k,b,n) {
  if(nav.some(([tab])=>tab===k))return show(k);
  if(k==='back')return W.back();
  if(k==='lab')return W.go('AppLab.html#mine');
  if(k==='close')return close();
  if(k==='dismiss')return;
  if(k==='refresh'){runtime=null;return show(page);}
  if(k==='retry-runtime')return prepareRuntime(true);
  if(k==='more')return audit(n,true);
  if(k==='guide')return help();
  if(k==='demo-download')return download(demo);
  if(k==='sample')return changeDraft(K.normalize(demo));
  if(k==='import')return $('#upload').click();
  if(k==='replace' && review?.kind==='replace')return load(review.p);
  if(k==='copy-source' && review?.kind==='copy')return changeDraft(review.p);
  if(k==='preview')return showPreview();
  if(k==='package'){download(pack());hasChanges=false;return;}
  if(k==='sdk-submit') {stopPreview();return shelf.prepare(n,pack());}
  if(k.startsWith('sdk-'))return shelf.act(k,b,n,review);
  if(k==='install') {
    stopPreview();
    const p=pack(),pin=await K.digest(p);
    if(!foreground(n))return;
    const old=A.list().find(m=>m.sdk?.id===p.sdk.id);
    if(old){window.YWRelease.upgrade(old.seal,null);K.check(K.compare(p.sdk.version,old.sdk.version)>0,'obsolete');}
    return reviewPackage('install',p,pin,old);
  }
  if(k==='approve') {
    if(!review || !$('#accept')?.checked)return;
    const info=review;
    if(info.kind==='enable')return access(info.record,true);
    if(info.kind!=='install')return;
    if(info.edition){
      const fresh=await shelf.fetchEdition(n,info.edition.row);
      K.check(!info.edition.problem&&fresh.seal.signature===info.edition.seal.signature&&
        JSON.stringify(fresh.history)===JSON.stringify(info.edition.history),'changed');
    }
    const aid=await A.installSDK(info.p,info.pin,info.old?.pin||'',
      ()=>foreground(n)&&review===info&&(!info.edition||shelf.valid(n)),info.edition?.seal,
      info.edition?.history,$('#key-update')?.checked===true);
    notifyAccess(aid);
    if(!foreground(n))return;
    focusId=aid;if(!info.edition)hasChanges=false;
    await show('library');notify(t('已安裝，請核對後啟用。'));
    return;
  }
  if(k==='delete'&&review?.kind==='remove') {
    const {aid,pin}=review;
    K.check(A.remove(aid,pin),'changed',409);
    notifyAccess(aid);
    return show('library');
  }
  const aid=b.closest('[data-id]')?.dataset.id;
  const m=A.meta(aid);
  K.check(m?.sdk,'missing_app',404);
  if(k==='remove'){
    dialog('卸載',h`<b>${m.name} · ${m.sdk.id} v${m.sdk.version}</b>
      <p>${t('將移除這個程式與圖示。已建立的檔案及待辦會保留。')}</p>
      ${buttons('delete','確認卸載','danger')}`,{kind:'remove',aid,pin:m.pin});return;
  }
  const info=state.get(aid);
  K.check(info&&info.pin===m.pin&&K.source(m)===(info.source??''),'changed',409);
  const pkg=A.exportObj(aid);
  K.check(pkg && info.pin===await K.digest(pkg),'changed',409);
  const release=m.seal?await window.YWRelease.handoff.authorize(pkg,m.seal,m.handoffs):null;
  if(!foreground(n))return;
  if(k==='access'){
    const record={...info,aid};
    if(info.enabled)return access(record,false);
    return reviewPackage('enable',pkg,info.pin,null,record);
  }
  if(k==='open')return W.go('MyApp.html#'+aid,b);
  if(k==='code')return changeDraft(pkg);
  if(k==='export')return download(pkg,m.seal,release?.history);
  if(k==='home'){
    K.check(A.patch(aid,{home:!m.home}),'storage',409);
    focusId=aid;
    return show('library');
  }
}
$('#developer').addEventListener('click',ev=>{
  const button=ev.target.closest('[data-do]');
  if(!button||!ev.isTrusted||button.disabled)return;
  run(()=>action(button.dataset.do,button,revision));
});
$('#upload').addEventListener('change',e=>{
  const f=e.target.files?.[0],r=revision;
  e.target.value='';
  if(f)run(async()=>{
    K.check(f.size<=450000,'package_limit');
    const text=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());
    let doc;
    try{doc=JSON.parse(text);}catch{K.check(false,'invalid_json');}
    if(!foreground(r))return;
    if(!K.record(doc,['pkg','seal','history'],['pkg','seal']))return changeDraft(K.parse(text));
    const p=K.normalize(doc.pkg),seal=await stamped(p,doc.seal,doc.history);
    if(foreground(r))dialog('發行資訊',h`<h3>${p.name} · ${p.author}</h3>
      ${signature(p,seal.pin)}${publisher(seal)}${capabilities(p.sdk)}
      <details><summary>${t('檢視程式')}</summary><pre class="code" dir="ltr">${p.html}</pre></details>
      <p>${t('已核對簽章。請從發行頁確認上架狀態與安裝，編輯副本不含簽章。')}</p>
      ${buttons('shelf','已審核應用')}${buttons('copy-source','編輯副本')}`,{kind:'copy',p});
  });
});
sheet.addEventListener('cancel',ev=>{ev.preventDefault();if(!busy)close();});
sheet.addEventListener('change',e=>{
  if(review?.kind==='submit')sheet.querySelector('[data-do=sdk-send]').disabled=!$('#confirm-release')?.checked||!$('[name=rights]:checked');
  if(e.target.id==='accept'||e.target.id==='key-update'){
    const transferred=!review?.edition?.previous||$('#key-update')?.checked;
    sheet.querySelector('[data-do=approve]').disabled=!$('#accept')?.checked||!transferred;
  }
  if(e.target.id==='key-accept'&&review?.kind==='exchange')
    sheet.querySelector('button.ink[data-do^=sdk-key-]').disabled=!e.target.checked;
});
main.addEventListener('keydown',ev=>{
  if(ev.isTrusted&&!ev.isComposing&&ev.target.id==='find-sdk'&&ev.key==='Enter'){
    ev.preventDefault();run(()=>shelf.act('sdk-search',null,revision));
  }
});
main.addEventListener('input',ev=>{
  if(ev.target.closest('#fields')){hasChanges=true;stopPreview();}
});
function resume() {
  if(!current()||!visible)return;
  if(page==='edit'&&$('#fields'))return;
  if(busy){queuedResume=true;return;}
  run(()=>show(page));
}
W.onVisibility(v=>{
  visible=v;
  if(v)resume();
  else{revision++;runtime=null;shelf.reset(true);stopPreview();close();}
});
W.onOwnerChange(()=>{
  dead=true;revision++;runtime=null;shelf.reset(true);stopPreview();close();
  state.clear();log=[];draft=null;
  main.replaceChildren();notify('');
});
window.addEventListener('hashchange',()=>{
  focusId=location.hash.slice(1);
  if(focusId==='shelf'){focusId='';run(()=>show('shelf'));}
  else run(()=>show('library'));
});
window.addEventListener('storage',e=>{
  if(page==='library' && visible && !sheet.open && (!e.key||/warmth\.(?:myapps$|myapp\.|local\.sdk\.)/.test(e.key)))resume();
});
