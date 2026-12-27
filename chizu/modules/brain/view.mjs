import {html,useEffect,useRef,useState} from '../../core/lib.mjs';
import {Page,Area,Btn,Icon,IconBtn,Empty,pickFiles,sheet} from '../../core/ui.mjs';
import {usePane} from '../../core/router.mjs';
import {me} from '../../core/account.mjs';
import {store} from '../../core/store.mjs';
import {isOn} from '../../core/registry.mjs';
import {aiReady} from '../../ai/providers.mjs';
import {excerpt} from './evidence.mjs';
import {kinds,extract,release} from './files.mjs';
import {ask,categories as types,icons,library,current,sourcePath,verify,changed,forModel} from './library.mjs';
import {Name,pickSources,keep,compose} from './panels.mjs';

function Books(){
  return html`<svg class="kb-books" aria-hidden="true" viewBox="0 0 128 100" fill="none" stroke-linejoin="round" stroke-linecap="round">
    <path d="M5 88H121" stroke="var(--ink-2)" stroke-width="2"/>
    <g stroke-width="1.8">
    ${[[11,26,22,'--sea'],[34,8,24,'--caramel'],[59,20,23,'--taro'],[82,15,21,'--matcha']].map(([x,y,w,c],i)=>
      html`<g transform=${i===3?'rotate(12 82 87)':null} stroke=${'var('+c+'-ink)'}>
        <rect x=${x} y=${y} width=${w} height=${87-y} rx="4" fill=${'var('+c+'-soft)'}/>
        <path d=${'M'+(x+5)+' '+(y+9)+'h'+(w-10)+' M'+(x+5)+' 79h'+(w-10)}/>
        ${!i||i===2?html`<path d=${'M'+(x+w/2)+' '+(y+18)+'v20'}/>`:
          html`<path d=${'M'+(x+w/2)+' 34l2 5 4 2-4 2-2 5-2-5-4-2 4-2Z'} fill=${'var('+c+')'}/>`}
      </g>`)}
    </g></svg>`;
}
function Marked({row}){
  const out=[];
  let a=0;
  for(const [start,end] of row.marks){
    out.push(row.quote.slice(a,start),html`<mark>${row.quote.slice(start,end)}</mark>`);
    a=end;
  }
  return [...out,row.quote.slice(a)];
}
function Original({row}){
  const {doc,at,quote}=row,marker=useRef();
  useEffect(()=>{marker.current?.scrollIntoView({block:'center'});},[]);
  if(!current(doc))return html`<p role="alert">${changed}</p>`;
  return html`<div class="kb-panel">
    <b dir="auto" translate="no">${doc.title}</b>
    <pre class="kb-file" translate="no" dir="auto">${doc.text.slice(0,at)}<mark ref=${marker}>${quote}</mark>${doc.text.slice(at+quote.length)}</pre>
  </div>`;
}
function Source({row,index,go}){
  const [full,set]=useState(false),{doc}=row;
  if(!current(doc))return null;
  const {before,after}=full?excerpt(doc,row):{};
  const open=()=>{
    if(!current(doc))return;
    if(doc.type==='file')return sheet(()=>html`<${Original} row=${row}/>`,{title:'暫用文件',size:'l',icon:'file-text'});
    go(sourcePath(row));
  };
  return html`<article class="kb-hit" aria-label=${'出處 '+(index+1)}>
    <header>
      <span class="kb-number">${index+1}</span>
      <small><${Icon} n=${icons[doc.type]}/>${types[doc.type]}${row.page?' · p.'+row.page:''} · 第 ${row.paragraph} 段</small>
    </header>
    <h3 dir="auto" translate="no">${doc.title}</h3>
    ${doc.group&&html`<small dir="auto" translate="no">${doc.group}</small>`}
    <blockquote translate="no" dir="auto">
      ${full&&html`<span>${before}</span>`}<${Marked} row=${row}/>${full&&html`<span>${after}</span>`}
    </blockquote>
    <footer class="kb-flex">
      ${(row.at>0||row.quote.length<doc.text.length)&&html`<${Btn} kind="plain" size="s" aria-expanded=${full} onClick=${()=>set(!full)}>${full?'收起前後文':'看前後文'}</${Btn}>`}
      <span class="sp"/><${Btn} kind="plain" size="s" iconEnd="arrow-up-right" onClick=${open}>開啟來源</${Btn}>
    </footer>
  </article>`;
}
function Results({result,go}){
  const [lines,set]=useState([]),refs=useRef();
  if(!verify(result))return html`<p role="alert">${changed}</p>`;
  const ai=result.rows.some(row=>current(row.doc,forModel))&&aiReady('write','know');
  if(!result.rows.length)return html`<${Empty} icon="file-search" title="找不到相符的原文" text="試試較短的關鍵字，或擴大搜尋範圍。"/>`;
  const jump=n=>{
    const at=refs.current?.children[n-1];
    at?.scrollIntoView({block:'center'});
    at?.querySelector('button')?.focus({preventScroll:true});
  };
  return html`<section class="kb-results">
    <div class="kb-flex"><h2 role="status">相關原文 · ${result.rows.length}</h2>
      <span class="sp"/>
      ${isOn('notes')&&html`<${Btn} size="s" icon="notebook-pen" onClick=${()=>keep(result,lines,go)}>存成筆記</${Btn}>`}
      ${ai&&html`<${Btn} class="kb-ai" size="s" icon="sparkles" onClick=${()=>compose(result,set)}>AI 整理</${Btn}>`}
    </div>
    ${lines.length>0&&html`<div class="kb-answer">
      <h3><${Icon} n="sparkles"/> AI 整理</h3>
      ${lines.map(x=>html`<div>
        <p translate="no" dir="auto">${x.answer}</p>
        <button type="button" onClick=${()=>jump(x.source)}><b>${x.source}</b><span translate="no" dir="auto">${x.quote}</span></button></div>`)}
      <small>請核對引文與 AI 的說明。</small></div>`}
    <div ref=${refs} class="kb-hits">${result.rows.map((row,i)=>html`<${Source} row=${row} go=${go} index=${i}/>`)}</div>
  </section>`;
}
function Saved({go}){
  if(!isOn('notes'))return null;
  const list=store.all('note',{archived:false}).filter(n=>n.knowledgeAnswer&&!n.secret&&!n.locked&&!n.private&&!n.encrypted)
    .sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)).slice(0,6);
  return list.length?html`<section class="kb-sources"><h2>已存問答</h2>
    <div class="kb-list">${list.map(item=>html`<button type="button" class="kb-option" onClick=${()=>go('#/notes/'+item.id)}>
      <${Icon} n="note"/><span dir="auto" translate="no">${item.title}</span><${Icon} n="caret-right"/></button>`)}</div>
  </section>`:null;
}
function Shelf({docs,select,go}){
  return html`<aside class="kb-shelf">
    <header class="kb-intro"><div>
      <h2>搜尋範圍</h2>
      <strong>${docs.length} 份來源</strong>
    </div><${Books}/></header>
    <div class="kb-sources">
      ${Object.entries(types).map(([type,name])=>{
        const found=docs.filter(d=>d.type===type);
        return found.length?html`<button type="button" class="kb-category" onClick=${()=>select(new Set(found.map(d=>d.id)))}>
          <${Icon} n=${icons[type]}/>${name}<span class="sp"/><b>${found.length}</b><${Icon} n="caret-right"/></button>`:null;
      })}
      <small>不含上鎖、封存或已存問答。</small>
    </div>
    <${Saved} go=${go}/>
  </aside>`;
}
function Notebook(){
  const pane=usePane(),go=url=>pane.go(url);
  const [input,write]=useState(''),[picked,select]=useState(null),[result,show]=useState(null);
  const [busy,wait]=useState(false),[processed,progress]=useState(0),[error,report]=useState('');
  const [files,update]=useState([]),[reading,setReading]=useState(false);
  const active=useRef(),editor=useRef(),generation=useRef(0),job=useRef(),live=useRef([]);
  const storeFiles=value=>{live.current=value;update(value);};
  useEffect(()=>()=>{job.current?.abort();release(live.current);},[]);
  useEffect(()=>()=>active.current?.abort(),[]);
  const docs=[...files,...library()],scope=picked?docs.filter(d=>picked.has(d.id)):docs;
  const lost=!!picked&&scope.length!==picked.size;
  const reset=()=>{
    active.current?.abort();active.current=null;
    progress(0);report('');wait(false);show(null);
  };
  const choose=selection=>{reset();select(selection);};
  const question=async()=>{
    if(!input.trim()||busy||reading||lost||!scope.length)return;
    reset();wait(true);generation.current++;
    const ctl=active.current=new AbortController();
    try{
      const response=await ask(input,scope,{signal:ctl.signal,progress});
      if(!ctl.signal.aborted)show(response);
    }catch(e){
      if(!ctl.signal.aborted)report(e.message);
    }finally{
      if(ctl===active.current){active.current=null;wait(false);}
    }
  };
  const pick=()=>pickSources(picked,choose,files);
  const attach=async()=>{
    if(reading)return;
    job.current?.abort();
    const owner=me.peek().id,ctl=job.current=new AbortController();
    try{
      const uploads=await pickFiles({accept:kinds,multiple:true});
      if(!uploads?.length||ctl.signal.aborted)return;
      reset();setReading(true);
      const {docs:more,errors}=await extract(uploads,files,owner,ctl.signal);
      if(ctl.signal.aborted){release(more);return;}
      if(more.length){
        const next=[...files,...more];
        storeFiles(next);
        choose(new Set(next.map(d=>d.id)));
      }
      if(errors.length)report(errors.join('、'));
    }catch(e){
      if(!ctl.signal.aborted)report(e.message||'讀取檔案失敗');
    }finally{
      if(job.current===ctl){job.current=null;setReading(false);}
    }
  };
  const stop=()=>{job.current?.abort();job.current=null;setReading(false);};
  const remove=doc=>{
    release([doc]);reset();storeFiles(files.filter(d=>d!==doc));
    if(picked?.has(doc.id)){
      const next=new Set(picked);next.delete(doc.id);
      select(next.size?next:null);
      if(!next.size)write('');
    }
  };
  const narrow=doc=>{if(current(doc)){choose(new Set([doc.id]));editor.current?.focus();}};
  return html`<${Page} title="知識問答" wide class="kb-page">
    <div class="kb-body">
      <div class="kb-main">
        <form class="kb-search" onSubmit=${event=>{event.preventDefault();question();}}>
          <h2>想查什麼？</h2>
          <${Area} aria-label="向知識庫提問" areaRef=${editor} rows=${2} value=${input}
            placeholder="例如，期末成果什麼時候交？" maxlength="360" onEnter=${question}
            onInput=${value=>{reset();write(value);}}/>
          <div class="kb-flex">
            <${Btn} icon="library" size="s" onClick=${pick} aria-haspopup="dialog" disabled=${!docs.length||reading}>
              ${picked?'已選 '+scope.length+' 份':'全部來源'}
            </${Btn}>
            <${IconBtn} n="paperclip" label="加入暫用文件" disabled=${reading||busy} onClick=${attach}/>
            ${picked&&html`<${Btn} size="s" kind="plain" onClick=${()=>choose(null)}>使用全部</${Btn}>`}
            <span class="sp"/>
            ${reading?html`<${Btn} key="stop" onClick=${stop}>停止</${Btn}>`:
            busy?html`<${Btn} key="cancel" onClick=${reset}>停止</${Btn}>`:
              html`<${Btn} key="ask" kind="primary" type="submit" icon="magnifying-glass" disabled=${!input.trim()||!scope.length||lost}>查詢</${Btn}>`}
          </div>
          ${files.length>0&&html`<div class="kb-attachments">
            <small>暫用文件只在這頁使用，離開後清除。</small>
            ${files.map(d=>html`<div key=${d.id}><${Icon} n="file-text"/><span translate="no" dir="auto">${d.title}</span>
              <${IconBtn} n="x" label=${'移除 '+d.title} disabled=${reading} onClick=${()=>remove(d)}/></div>`)}
          </div>`}
          ${picked&&scope.length>0&&scope.some(d=>d.type!=='file')&&html`<div class="kb-choice" dir="auto" translate="no">${scope.slice(0,3).map(d=>d.title).join(' · ')}${scope.length>3?' …':''}</div>`}
        </form>
        ${reading?html`<small role="status">正在讀取文件</small>`:
        busy?html`<small role="status">查找中 ${processed} / ${scope.length}</small>`:
          html`<small>在本機找原文。用「」框住完整關鍵字。</small>`}
        ${(error||lost)&&html`<p role="alert">${error||changed}</p>`}
        ${!docs.length&&html`<${Empty} icon="library" title="先加入一份資料" text="寫一篇筆記、製作知識卡，或在研究室加入原文。"
          action=${isOn('notes')?html`<${Btn} onClick=${()=>go('#/notes')}>開啟筆記</${Btn}>`:null}/>`}
        ${result&&!lost?html`<${Results} key=${generation.current} result=${result} go=${go}/>`:
          !busy&&scope.length>0&&html`<section class="kb-sources">
            <div class="kb-flex"><h2>${picked?'已選來源':'最近更新'}</h2><span class="sp"/><${Btn} size="s" kind="plain" onClick=${pick} iconEnd="caret-right">選擇來源</${Btn}></div>
            <small>點一份資料，單獨查詢。</small>
            <div class="kb-list">
              ${scope.slice(0,6).map(doc=>html`<button key=${doc.id} type="button" class="kb-option" onClick=${()=>narrow(doc)}>
                <${Icon} n=${icons[doc.type]}/><${Name} doc=${doc}/><${Icon} n="magnifying-glass"/>
              </button>`)}
            </div>
          </section>`}
      </div>
      <${Shelf} docs=${docs} select=${choose} go=${go}/>
    </div>
  </${Page}>`;
}
export default function Knowledge(){
  return html`<${Notebook} key=${me.value.id}/>`;
}
