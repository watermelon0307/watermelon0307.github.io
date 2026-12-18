(() => {
'use strict';
const $=id=>document.getElementById(id);
const all=(q,el=document)=>[...el.querySelectorAll(q)];
const boxes=all('input[data-id]');
const keys=boxes.map(x=>x.dataset.id);
const main=keys.filter(k=>k.startsWith('U')),legacy=keys.filter(k=>k.startsWith('L'));
const marker='warmth.universe.progress',version=1;
const snapshot=$('snapshot');
const seed=JSON.parse(snapshot.textContent);
const unique=/^[0-9a-f]{20}$/.test(seed.id)?seed.id:'web';
const namespace='warmth.local.docs.universe.v1.'+unique+'.';
const initial=new Set(seed.checked);
const state=new Set(initial),pending=new Set();
const same=(a,b)=>a.size===b.size&&[...a].every(k=>b.has(k));
const count=ids=>ids.filter(k=>state.has(k)).length;
let usable=false,readOnly=false,undo=null,batch=null,alertTimer;
function announce(message){
  clearTimeout(alertTimer);
  $('toast').textContent=message;
  $('toast').hidden=false;
  alertTimer=setTimeout(()=>$('toast').hidden=true,4800);
}
function readable(){
  $('saved').textContent=readOnly?'發現不相容紀錄，已停寫，請先匯出':usable&&!pending.size?'已在此瀏覽器儲存':'僅暫存，請先匯出進度';
  $('saved').classList.toggle('error',!usable||readOnly||pending.size>0);
}
function setOne(k,v){if(v)state.add(k);else state.delete(k);}
function sync(){
  try{
    const values=new Map();
    for(const k of keys){
      const v=localStorage.getItem(namespace+k);
      if(v!==null&&v!=='1'&&v!=='0'){readOnly=true;return;}
      if(!pending.has(k))values.set(k,v===null?initial.has(k):v==='1');
    }
    for(const [k,value] of values)setOne(k,value);
    readOnly=false;
    usable=true;
  }catch{usable=false;}
}
// Independent keys prevent a stale tab from erasing a different checkbox.
// A failed write stays in memory and in every exported copy.
function persist(){
  if(readOnly)return;
  try{
    for(const k of [...pending]){
      const key=namespace+k,value=state.has(k)?'1':'0';
      localStorage.setItem(key,value);
      if(localStorage.getItem(key)!==value)throw Error();
      pending.delete(k);
    }
    usable=true;
  }catch{usable=false;}
}
function filter(){
  const query=$('query').value.trim().normalize('NFKC').toLowerCase(), view=$('view').value;
  let shown=0;
  for(const group of all('.group[data-set="U"]')){
    let local=0;
    const groupMatch=group.querySelector('h2').textContent.includes(query);
    for(const el of all('.check',group)){
      const ok=state.has(el.id);
      const mode=view==='all'||view==='ok'&&ok||view==='todo'&&!ok||view==='dev'&&el.classList.contains('dev');
      el.hidden=!(mode&&(groupMatch||el.textContent.normalize('NFKC').toLowerCase().includes(query)||el.id.toLowerCase()===query));
      if(!el.hidden)local++;
    }
    group.hidden=!local;
    shown+=local;
  }
  $('matches').textContent=shown?'顯示 '+shown+' 項':'沒有符合的項目，可清除篩選再試。';
}
function render(){
  for(const el of boxes){
    el.checked=state.has(el.dataset.id);
    el.closest('article').classList.toggle('complete',el.checked);
  }
  for(const g of all('.group')){
    const ns=all('input[data-id]',g).map(el=>el.dataset.id);
    g.querySelector('.subtotal').textContent=count(ns)+' / '+ns.length;
  }
  const n=count(main);
  $('score').textContent=n+' / '+main.length;
  $('percent').textContent=Math.round(n*100/main.length)+'%';
  $('bar').value=n;
  $('priorScore').textContent=count(legacy)+' / '+legacy.length;
  $('undo').hidden=!undo;
  readable();
  filter();
}
function refresh(){
  const before=new Set(state);
  sync();
  if(!same(state,before))undo=null;
  render();
}
function apply(next,remember=true){
  const before=new Set(state);
  for(const k of keys)if(next.has(k)!==state.has(k)){pending.add(k);setOne(k,next.has(k));}
  undo=remember&&!same(state,before)?{before,after:new Set(state)}:null;
  persist();render();
}
for(const box of boxes)box.onchange=()=>{
  const v=box.checked,k=box.dataset.id;
  sync();
  setOne(k,v);pending.add(k);undo=null;
  persist();render();
};
window.addEventListener('storage',e=>{if(!e.key||e.key.startsWith(namespace))refresh();});
window.addEventListener('pageshow',refresh);
window.addEventListener('pagehide',()=>{if(pending.size)persist();});
$('query').oninput=filter;
$('view').onchange=filter;
function reset(){$('view').value='all';$('query').value='';filter();}
$('resetFilter').onclick=reset;
for(const link of all('.groups a,.ref')){
  link.onclick=()=>{
    reset();
    requestAnimationFrame(()=>{
      const dest=$(link.hash.slice(1));
      dest?.focus({preventScroll:true});
      dest?.scrollIntoView({block:'start'});
    });
  };
}
function record(){
  return JSON.stringify({format:marker,version,checked:keys.filter(k=>state.has(k))},null,2);
}
function parse(raw){
  if(typeof raw!=='string'||raw.length>32768)throw Error();
  const data=JSON.parse(raw.replace(/^\uFEFF/u,''));
  if(!data||data.format!==marker||data.version!==version||!Array.isArray(data.checked)||
    data.checked.length>keys.length||!data.checked.every(id=>keys.includes(id))||
    new Set(data.checked).size!==data.checked.length)throw Error();
  return new Set(data.checked);
}
function checklist(series){
  const chosen=series==='U'?main:legacy;
  const lines=['# 餘溫　'+(series==='U'?'全平台開發驗收':'原始開發清單')+'　'+count(chosen)+' / '+chosen.length,''];
  for(const g of all('.group[data-set="'+series+'"]')){
    lines.push('## '+g.querySelector('h2,h3').textContent,'');
    for(const input of all('input[data-id]',g)){
      const k=input.dataset.id;
      const txt=input.labels[0].lastChild.textContent;
      lines.push('- ['+(state.has(k)?'x':' ')+'] '+k+' '+txt);
      if(series==='U')lines.push('  '+$(k).querySelector('p').textContent);
    }
    lines.push('');
  }
  return lines.join('\n');
}
function dialog(dialogEl){
  if(typeof dialogEl.showModal==='function')dialogEl.showModal();
  else {dialogEl.setAttribute('open','');dialogEl.scrollIntoView();}
}
function close(el){
  if(typeof el.close==='function')el.close();
  else el.removeAttribute('open');
}
function manual(content){
  const editing=content===null;
  $('purpose').textContent=editing?'貼上進度':'複製文字';
  $('advice').textContent=editing?'貼上從這份驗收簿匯出的 JSON，下一步會先顯示變更範圍。':'長按下方文字後選擇「全部選取」及「複製」。';
  $('buffer').value=content||'';
  $('buffer').readOnly=!editing;
  $('read').hidden=!editing;
  dialog($('editor'));
  $('buffer').focus();
  if(!editing)$('buffer').select();
}
for(const b of all('[data-copy]'))b.onclick=async()=>{
  refresh();
  const id=b.dataset.copy;
  const text=id==='json'?record():checklist(id);
  try{
    await navigator.clipboard.writeText(text);
    announce(id==='json'?'已複製進度文字。':'已複製整份清單。');
  }catch{manual(text);}
};
function download(filename,value,type){
  try{
    const link=document.createElement('a');
    if(!('download' in link))throw Error();
    const url=URL.createObjectURL(new Blob([value],{type:type+';charset=utf-8'}));
    link.href=url;link.download=filename;
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
    announce('請在瀏覽器下載紀錄確認檔案。');
  }catch{manual(type==='text/html'?record():value);}
}
$('export').onclick=()=>{refresh();download('warmth-universe.json',record(),'application/json');};
$('md').onclick=()=>{refresh();download('warmth-universe.md',checklist('U')+'\n'+checklist('L'),'text/markdown');};
$('print').hidden=typeof window.print!=='function';
$('print').onclick=()=>{reset();window.print();};
$('portable').onclick=async()=>{
  // Never serialize a live DOM: clipboard text, injected nodes and browser
  // extensions must stay out of exported HTML. Copy only a clean source page.
  refresh();
  try{
    if(location.protocol==='file:')throw Error();
    const page=new URL(location.href);
    page.hash='';page.search='';
    const cache=await offlinePage(page);
    const html=await (cache||await fetch(page,{cache:'no-store',credentials:'omit'})).text();
    const tag='<script id="snapshot" type="application/json">';
    const blank=tag+'{"checked":[]}';
    if(!html.startsWith('<!doctype html>')||html.split(blank).length!==2||!html.trimEnd().endsWith('</html>'))throw Error();
    const id=Array.from(crypto.getRandomValues(new Uint8Array(10)),b=>b.toString(16).padStart(2,'0')).join('');
    download('warmth-universe.html',html.replace(blank,tag+JSON.stringify({id,checked:keys.filter(k=>state.has(k))})),'text/html');
  }catch{announce('無法取得原始網頁，請先匯出 JSON。');}
};
function proposal(type,data){
  refresh();
  batch={before:new Set(state),type,data};
  const clear=type==='clear';
  const add=[...data].filter(k=>!state.has(k)).length;
  const remove=[...state].filter(k=>!data.has(k)).length;
  $('action').textContent=clear?'清空兩份清單的勾選？':'確認匯入內容';
  $('detail').textContent=clear?'將取消 '+state.size+' 個勾選。可取消並先匯出備份。':
    '新版 '+main.filter(k=>data.has(k)).length+' / 41，原版 '+legacy.filter(k=>data.has(k)).length+
    ' / 23。合併會新增 '+add+' 個勾選，完整套用還會取消 '+remove+' 個勾選。';
  $('merge').hidden=clear;
  $('overwrite').textContent=clear?'清空勾選':'完整套用';
  dialog($('confirm'));
  $('cancel').focus();
}
function commit(merge){
  if(!batch)return;
  const {before,data,type}=batch;
  close($('confirm'));batch=null;refresh();
  if(!same(before,state))return announce('這份進度已在其他分頁更新，請重新確認。');
  apply(merge?new Set([...state,...data]):data);
  announce(type==='clear'?'已清空勾選。':merge?'已合併勾選。':'已套用匯入進度。');
}
$('merge').onclick=()=>commit(true);
$('overwrite').onclick=()=>commit(false);
$('cancel').onclick=()=>{batch=null;close($('confirm'));};
$('confirm').oncancel=()=>{batch=null;};
$('clear').onclick=()=>proposal('clear',new Set());
$('undo').onclick=()=>{
  const prior=undo;refresh();
  if(!prior||!same(state,prior.after))return announce('已經有新的勾選，保留目前的進度。');
  apply(prior.before,false);announce('已復原上一個批次操作。');
};
$('paste').onclick=()=>manual(null);
$('close').onclick=()=>close($('editor'));
$('read').onclick=()=>{
  try{
    const data=parse($('buffer').value);
    close($('editor'));$('buffer').value='';
    proposal('import',data);
  }catch{$('advice').textContent='格式、版本或項目編號有誤，原有進度已保留。';}
};
$('import').onclick=()=>$('incoming').click();
$('incoming').onchange=async()=>{
  const file=$('incoming').files?.[0];$('incoming').value='';
  if(!file)return;
  try{
    if(file.size>32768)throw Error();
    proposal('import',parse(await file.text()));
  }catch{announce('無法匯入。請使用本清單匯出的 JSON，原有進度已保留。');}
};
async function offlinePage(page){
  try{
    const cache=await caches.open('warmth-universe-plan:'+page.pathname);
    return await cache.match(page.href);
  }catch{return null;}
}
async function offline(){
  if(location.protocol==='file:'||unique!=='web'){
    $('network').textContent='已開啟離線副本';
    $('portable').hidden=true;
    return;
  }
  const net=$('network'),path=location.pathname;
  if(!window.isSecureContext||!('serviceWorker' in navigator)||!path.endsWith('/checklist.html')){
    net.textContent='可下載離線網頁';return;
  }
  const page=new URL(path,location.origin);
  const ready=async()=>{
    if(navigator.serviceWorker.controller?.scriptURL!==new URL('checklist-sw.js',page).href)return false;
    if(!await offlinePage(page))return false;
    net.textContent='可離線開啟';return true;
  };
  try{
    if(await ready())return;
    const reg=await navigator.serviceWorker.register(new URL('checklist-sw.js',page),{scope:page.href,updateViaCache:'none'});
    if(reg.scope!==page.href)throw Error();
    navigator.serviceWorker.addEventListener('controllerchange',()=>void ready());
    if(!await ready())net.textContent='準備離線副本中';
    setTimeout(async()=>{if(!await ready())net.textContent='請下載離線網頁';},9000);
  }catch{net.textContent='請下載離線網頁';}
}
refresh();
offline();
})();
