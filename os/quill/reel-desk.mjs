import {set} from '../shared/markup.mjs';
import {uuid} from '../shared/uuid.mjs';
import {t} from './strings.mjs';
import {library} from './reel-store.mjs';
import {inspect,reader,live} from './reel-media.mjs';
import {play,monitor,render} from './reel-play.mjs';
import {mix,wave} from './reel-mix.mjs';
import * as m from './reel-model.mjs';
import * as v from './reel-views.mjs';

const accepts={
  photo:'image/jpeg,image/png,image/webp',
  video:'video/webm,video/mp4,video/quicktime',
  audio:'audio/wav,audio/x-wav,audio/mpeg,audio/mp4,audio/ogg,audio/webm',
  list:'.json,application/json'
};
const typeOf=kind=>kind==='layer'||kind==='music'?'audio':kind;
const base='/api/core/files';
const num=value=>value===undefined?0:Number(value);
const ask=text=>window.confirm(t(text));
const json=(doc)=>new Blob([m.serialize(doc)+'\n'],{type:'application/json'});

export function desk({owner,active,leave,top,main,scroll,W}){
  let retired=false,paused=false,working=null,view=null,result='',choose=null,dirty=false,receipt;
  let row=null,rows=[],files=null,index=0,tab='clip',cursor=0,sound=0;
  const current=()=>!retired&&!paused&&active()&&owner===W.draftOwner();
  const writable=()=>window.top.ywLock?.writable?.()!==false;
  const store=library({owner,live:current,writable});
  const listeners=new AbortController(),hooks={signal:listeners.signal};
  set(main,v.layout());
  const root=main.querySelector('#reel'),q=sel=>root.querySelector(sel);
  const controls=q('#reel-controls'),status=q('#reel-status'),warning=q('#reel-error'),upload=q('[data-reel-input]');
  function revoke(){
    if(result)URL.revokeObjectURL(result);
    result='';
    const area=q('.reel-result');
    if(area){area.replaceChildren();area.hidden=true;}
  }
  function warn(e){
    if(!current())return;
    warning.hidden=!e;
    warning.textContent=e?v.message(e):'';
    if(e)warning.scrollIntoView({block:'nearest'});
  }
  function report(text='',cancel=false){
    if(!current())return;
    status.hidden=!text;set(status,text?v.status(text,cancel):null);
  }
  function scrub(at){
    cursor=at;
    const input=q('[data-scrub]');
    if(!input)return;
    input.value=String(at);
    const strip=q('.sound-map');
    if(strip)strip.style.setProperty('--cursor',at*100/Number(strip.dataset.scale)+'%');
    q('output').textContent=m.clock(at)+' / '+m.clock(m.duration(row.doc));
    const now=m.locate(m.scenes(row.doc),at).i;
    for(const b of controls.querySelectorAll('[data-reel=choose]'))b.classList.toggle('on-air',Number(b.dataset.value)===now);
  }
  function progress(type,n,count){
    if(!current()||working?.signal.aborted)return;
    if(type==='run')scrub(n);
    const title=type==='mix'?'處理音訊…':type==='frame'?'逐格輸出中…':'播放中…';
    const label=type==='run'?m.clock(n):Math.round(n/count*100)+'%';
    const area=status.querySelector('span');
    if(area)area.textContent=t(title)+' '+label;
    else report(t(title)+' '+label,true);
  }
  function rewind(){
    view?.abort();view=null;
  }
  function still(){
    const canvas=q('canvas');
    if(!canvas||!row||!current())return;
    view??=monitor(canvas,store,row,warn);
    view.show(cursor);
  }
  function compactOption(){
    const slot=q('[data-compact]');
    if(!slot?.hidden)return;
    const doc=row.doc;
    import('./reel-compact.mjs').then(m=>m.available(doc)).catch(()=>false).then(ok=>{
      if(!current()||!slot.isConnected||doc!==row?.doc)return;
      if(ok){
        set(slot,v.button('export','逐格影片 WebM','compact','ink'));
        slot.hidden=false;
      }else slot.remove();
    });
  }
  function draw(focus=false){
    if(!current())return;
    revoke();rewind();dirty=false;choose=null;warn();
    if(!working)report();
    set(top,v.header(!!row));
    if(row){
      index=Math.max(0,Math.min(row.doc.clips.length-1,index));
      cursor=Math.max(0,Math.min(m.duration(row.doc)-1,cursor));
      sound=Math.max(0,Math.min(sound,m.layers(row.doc).length-1));
      set(controls,v.editor(row,index,tab,cursor,sound));
      v.focusSound(controls);
      compactOption();
      const track=q('.reel-track'),selected=q('.reel-track [aria-pressed=true]');
      if(track&&selected)track.scrollLeft=selected.offsetLeft-12;
      if(q('canvas')){scrub(cursor);void still();}
      if(focus)q('.card:last-child')?.scrollIntoView({block:'nearest'});
    }else set(controls,v.library(rows,files));
  }
  function loaded(next){
    row=next;tab='clip';index=0;sound=0;cursor=0;files=null;receipt=null;
    draw();scroll.scrollTop=0;
  }
  async function reload(signal){
    rows=await store.list(signal);
    loaded(rows.find(x=>x.id===row?.id)||null);
  }
  function permit(){return !dirty||ask('放棄尚未套用的欄位變更？');}
  function unlock(){
    controls.removeAttribute('inert');controls.setAttribute('aria-busy','false');
  }
  function stop(){
    working?.abort();working=null;rewind();unlock();report();
  }
  async function run(fn,wait='處理中…',cancel=false){
    if(!current()||working)return;
    const task=working=new AbortController();
    controls.setAttribute('aria-busy','true');
    // No edits may be typed into a form whose prior revision is committing.
    controls.setAttribute('inert','');
    rewind();warn();report(t(wait),cancel);
    try{
      const final=await fn(task.signal);
      if(current()&&working===task)report(final||'');
    }catch(e){
      if(working===task){report();warn(e);}
    }finally{if(working===task){working=null;unlock();}}
  }
  function back(){
    if(!current())return;
    if(working){stop();void still();return;}
    if(!permit())return;
    if(!row)return leave();
    row=null;tab='clip';files=null;dirty=false;
    return run(reload);
  }
  async function commit(doc,addition,signal,n=index,panel='clip',at=null,sel=sound){
    const next=await store.save(row,doc,addition,signal);
    live(signal);
    row=next;index=n;tab=panel;sound=sel;
    cursor=at??(m.scenes(row.doc)[Math.max(0,Math.min(index,row.doc.clips.length-1))]?.start||0);
    // The project heading also displays the durable revision.
    receipt=null;draw();
  }
  function saveSound(doc,n,signal,addition=null){
    const start=m.layers(doc)[n]?.start;
    return commit(doc,addition,signal,index,'layers',start<m.duration(doc)?start:cursor,n);
  }
  function appendSound(media,signal,addition=null){
    m.check(m.duration(row.doc)>0,'CUT_TRIM');
    const next=m.addSound(row.doc,media,cursor);
    if(!row.doc.layers&&!ask('加入第一段聲音會轉為多軌專案，舊版將看不到它。移除所有附加聲音可恢復原格式。繼續嗎？'))return;
    return saveSound(next,m.layers(next).length-1,signal,addition);
  }
  async function vfs(path,body){
    m.check(current()&&(!body||writable()),'CUT_SCOPE');
    try{return await W.api(base+path,body?{body}:undefined);}
    catch{m.check(false,'CUT_EXPORT');}
  }
  async function fileList(before,signal){
    m.check(m.whole(before,0,2000),'CUT_EXPORT');
    const list=await vfs('?q=.cut.json&cursor='+before);
    live(signal);m.check(Array.isArray(list.items),'CUT_EXPORT');
    files={items:list.items.filter(x=>x.kind==='text'&&/\.cut\.json$/i.test(x.title)),next:list.next,before};
    draw();
  }
  async function restore(doc,signal,verify){
    live(signal);
    if(!ask('另建本機專案？清單內不含素材，需另行連結原檔。'))return;
    if(verify)await verify();
    live(signal);loaded(await store.save(null,doc,null,signal));
  }
  async function fromFile(key,signal){
    const choice=files?.items.find(f=>f.id===key);
    m.check(choice&&/^[\w-]{12,64}$/.test(key),'CUT_EXPORT');
    const get=async()=>{
      const f=await vfs('/'+key);
      live(signal);
      m.check(f?.id===key&&f.kind==='text'&&f.rev===choice.rev&&f.title===choice.title,'CUT_EXPORT');
      return f.body;
    };
    const text=await get();
    return restore(m.parse(text),signal,async()=>m.check(await get()===text,'CUT_EXPORT'));
  }
  async function saveFile(title,signal){
    const name=m.wording(title,70)+'.cut.json',text=m.serialize(row.doc);
    await store.confirm(row,signal);live(signal);
    if(!ask('在虛擬檔案建立剪輯清單？若已開啟雲端存檔，字幕及素材指紋會一起同步。'))return;
    if(!receipt||receipt.title!==name||receipt.text!==text)
      receipt={id:uuid(),op:'create',kind:'text',text,title:name};
    const saved=await vfs('',receipt);
    live(signal);m.check(saved?.id===receipt.id&&saved.title===name,'CUT_EXPORT');
    dirty=false;
    return t('已保存在虛擬檔案。')+' '+name;
  }
  function pick(kind,expected){
    if(!current()||working)return;
    m.check(Object.hasOwn(accepts,typeOf(kind)),'CUT_MEDIA');
    choose={kind,expected,id:row?.id,rev:row?.rev};
    upload.value='';upload.accept=accepts[typeOf(kind)];upload.click();
  }
  async function addFile(file,picked,signal){
    const {kind,expected,id,rev}=picked;
    m.check(row?.id===id&&row?.rev===rev,'CUT_STALE');
    if(kind==='list'){
      m.check(!row&&file.size<=98304);
      const data=await file.arrayBuffer();live(signal);
      return restore(m.parse(new TextDecoder('utf-8',{fatal:true}).decode(data)),signal);
    }
    const a=await inspect(file,typeOf(kind),signal,expected);
    live(signal);
    if(expected)return commit(row.doc,a,signal,index,tab,cursor);
    if(kind==='layer')return appendSound(a.media,signal,a);
    if(kind==='music'){
      if(row.doc.music&&!ask('更換配樂並清除不再使用的本機副本？'))return;
      const data={media:a.media,start:0,offset:0,volume:30};
      return commit(m.edit(row.doc,'music',0,data),a,signal,index,'music',cursor);
    }
    return commit(m.edit(row.doc,'add',0,m.frame(a.media)),a,signal,row.doc.clips.length);
  }

  async function output(kind,signal){
    revoke();
    let file,ext;
    if(kind==='live'){
      file=await play(q('canvas'),store,row,0,true,signal,(phase,i,n)=>{
        progress(phase,i,n);if(phase==='run')status.querySelector('span').textContent=t('錄製中…')+' '+m.clock(i);
      });
      ext=file.type==='video/mp4'?'.mp4':'.webm';
    }else if(kind==='movie'||kind==='compact'){
      file=await render(store,row,signal,progress,kind==='compact');
      ext=kind==='compact'?'.webm':'.mov';
    }else if(kind==='wave'){
      const audio=await mix(row.doc,reader(store,row,signal),signal,(i,n)=>progress('mix',i,n));
      file=wave(audio);ext='.wav';
    }else if(kind==='srt'){
      file=new Blob([m.subtitles(row.doc)],{type:'text/plain;charset=utf-8'});ext='.srt';
    }else if(kind==='list'){file=json(row.doc);ext='.cut.json';}
    m.check(file?.size>0,'CUT_OUTPUT');
    await store.confirm(row,signal);live(signal);
    m.check(current(),'CUT_SCOPE');
    const name=row.doc.title.replace(/[\\/:*?"<>|]/g,'-')+ext;
    const area=q('.reel-result');
    result=URL.createObjectURL(file);
    set(area,v.download(result,name,file.size));area.hidden=false;
    area.scrollIntoView({block:'nearest'});
    if(kind==='live')scrub(0);
    void still();
    return t('檔案已備妥，請選擇儲存到裝置。');
  }
  async function submit(op,d,signal){
    m.check(current(),'CUT_SCOPE');
    if(op==='create'){
      const doc=m.create(d.title,d.canvas,d.palette);
      loaded(await store.save(null,doc,null,signal));return;
    }
    if(op==='files')return saveFile(d.filename,signal);
    if(op==='layer'||op==='layer-split'){
      return saveSound(m.formSound(row.doc,op,sound,d),sound+Number(op==='layer-split'),signal);
    }
    if(!['settings','title','music','clip'].includes(op))return;
    const next=m.formEdit(row.doc,index,op,d);
    if(op==='title')return commit(next,null,signal,row.doc.clips.length);
    if(op==='clip')return commit(next,null,signal);
    return commit(next,null,signal,index,tab,cursor);
  }
  async function action(op,k,signal){
    if(op==='reload')return reload(signal);
    if(op==='browse')return fileList(num(k),signal);
    if(op==='restore')return fromFile(k,signal);
    if(op==='open'||op==='delete'){
      const item=rows.find(r=>r.id===k);m.check(item,'CUT_STALE');
      if(op==='open')return loaded(await store.confirm(item,signal));
      if(!ask('移除整份專案及其在剪接台的素材副本？此操作無法復原。'))return;
      await store.save(item,null,null,signal);
      return reload(signal);
    }
    if(op==='export')return output(k,signal);
    if(op==='play'){
      await play(q('canvas'),store,row,cursor,false,signal,progress);
      live(signal);scrub(0);void still();return;
    }
    if(op==='layer-reuse')return appendSound(m.assets(row.doc).get(k),signal);
    if(op==='layer-copy')return saveSound(m.editSound(row.doc,'duplicate',sound),m.layers(row.doc).length,signal);
    if(op==='layer-delete'){
      if(!ask('移除這段聲音並清除不再使用的本機副本？'))return;
      return saveSound(m.editSound(row.doc,'delete',sound),sound,signal);
    }
    if(op==='no-music'){
      if(!ask('移除配樂並清除不再使用的本機副本？'))return;
      return commit(m.edit(row.doc,'music',0,null),null,signal,index,'music',cursor);
    }
    if(op==='remove'&&!ask('移除片段並清除不再使用的本機副本？'))return;
    let n=index,value;
    if(op==='move'){n=num(k);value=n;}
    if(op==='copy')n++;
    if(op==='split'){
      const item=m.scenes(row.doc)[index];
      value=cursor-item.start;
      m.check(m.whole(value,3,m.length(item.clip)-3),'CUT_SPLIT');
      n++;
    }
    return commit(m.edit(row.doc,op,index,value),null,signal,n);
  }
  function click(e){
    const b=e.target.closest('button[data-reel]');
    if(!b||!e.isTrusted||!current())return;
    const {reel:op,value:k}=b.dataset;
    e.preventDefault();e.stopPropagation();
    if(op==='back')return back();
    if(op==='stop'){stop();void still();return;}
    if(working)return;
    if(op==='reset'){draw();return;}
    if(op==='layer-back'){if(permit()){tab='layers';draw();}return;}
    if(op==='layer-align'){
      const input=q('form[data-cut=layer] [name=start]');
      if(input){input.value=String(cursor/m.ticks);dirty=true;input.focus();}
      return;
    }
    if(op==='reload'){if(permit())run(reload);return;}
    if(dirty){warn(new Error('CUT_EDIT'));return;}
    if(op==='layer-select'){
      const a=m.layers(row.doc)[num(k)];
      if(!a)return;
      sound=num(k);tab='layers';
      if(a.start<m.duration(row.doc))cursor=a.start;
      draw();return;
    }
    if(op==='layer-split'){
      tab=op;draw();q('[name=at]')?.focus();return;
    }
    if(op==='choose'){
      const item=m.scenes(row.doc)[num(k)];
      if(!item)return;
      index=item.i;cursor=item.start;tab='clip';draw();return;
    }
    if(op==='tab'||op==='title'){
      tab=op==='title'?'title':k;draw(true);
      if(op==='title')q('[name=caption]')?.focus();
      return;
    }
    if(op==='load')return pick('list');
    if(op==='pick')return pick(k);
    if(op==='match'){
      const ref=v.missing(row).find(x=>x.hash===k);
      if(ref)pick(ref.kind,ref);
      return;
    }
    run(signal=>action(op,k,signal),op==='export'||op==='play'?'準備播放與輸出…':'處理中…',
      op==='export'||op==='play');
  }
  root.addEventListener('click',click,hooks);
  top.addEventListener('click',click,hooks);
  root.addEventListener('input',e=>{
    if(working||!current())return;
    if(e.target.hasAttribute('data-scrub')){
      const n=Number(e.target.value);
      if(m.whole(n,0,m.duration(row.doc)-1)){
        scrub(n);
        still();
      }
    }else if(e.target.form?.dataset.cut)dirty=true;
  },hooks);
  root.addEventListener('submit',e=>{
    e.preventDefault();e.stopPropagation();
    if(!e.isTrusted||working||!current())return;
    const fields=Object.fromEntries(new FormData(e.target));
    run(signal=>submit(e.target.dataset.cut,fields,signal));
  },hooks);
  upload.addEventListener('change',()=>{
    const file=upload.files?.[0],picked=choose;
    choose=null;upload.value='';
    if(!file||!picked||!current()||working)return;
    run(signal=>addFile(file,picked,signal),'核對素材…',true);
  },hooks);
  function pause(){
    stop();revoke();choose=null;upload.value='';
    root.hidden=true;paused=true;
  }
  function resume(){
    if(retired||!paused)return;
    paused=false;
    if(!current())return;
    root.hidden=false;report();
    if(row)run(async signal=>{await store.confirm(row,signal);compactOption();void still();});
    else if(!dirty)run(reload);
  }
  function close(){
    pause();retired=true;listeners.abort();
    main.replaceChildren();top.replaceChildren();row=files=null;rows=[];receipt=null;
  }
  function translate(){
    if(!current()||working)return;
    report();set(top,v.header(!!row));
    if(!dirty&&!result)draw();
  }
  set(top,v.header(false));
  set(controls,v.retry());
  run(reload);
  return {pause,resume,back,close,translate};
}
