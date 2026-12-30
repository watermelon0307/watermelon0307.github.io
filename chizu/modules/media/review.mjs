import {html,useState,useMemo,useRef,useLayoutEffect} from '../../core/lib.mjs';
import {Btn,Check,Input,Select,download} from '../../core/ui.mjs';
import {timelineText} from './timeline.mjs';
import {diffWords} from '../../text/diff.mjs';
import {kindLabel,passages,versionText,locationOf,firstChange,excerpt} from '../../text/versions.mjs';

export function VersionSetup({files,trim,reverse,update,busy,startRef}){
  if(files.length!==2)return html`<small role="status" class="studio-reminder">請勾選兩份來源。也能貼上原稿，按「加入來源」後再貼新稿。</small>`;
  return html`<div class="vr-setup" ref=${startRef}>
    ${files.map((f,i)=>html`<div><b>${i?'新稿':'原稿'}</b><span translate="no" dir="auto">${f.name}</span></div>`)}
    <${Btn} icon="arrow-right-left" size="s" disabled=${busy} onClick=${()=>update({reverse:!reverse})}>對調原稿與新稿</${Btn}>
    <div><${Check} on=${trim} label="本機比較時略過行首尾空白" disabled=${busy} onChange=${trim=>update({trim})}/>
    <small>本機比較時略過行首尾空白</small></div>
  </div>`;
}

function DiffItem({entry,d,index,open,busy}){
  const rows=passages(d,entry),[a,b]=rows;
  const change=entry.kind==='edit',at=change?firstChange(a.text,b.text):0;
  const short=rows.every(p=>!p||p.text.length<=850);
  const words=useMemo(()=>short&&change?diffWords(a.text,b.text):null,[entry,d]);
  return html`<article class=${'vr-item is-'+entry.kind}>
    <b><span>${index+1}</span>${kindLabel[entry.kind]}</b>
    ${rows.map((p,i)=>!p?null:html`<div class=${i?'vr-right':'vr-left'}>
      <button type="button" disabled=${busy} onClick=${e=>open(i,p,e.currentTarget)}>
        <span>${i?'新稿':'原稿'} · ${'第 '+locationOf(p)+' 行'}</span><span>查看原文</span>
      </button>
      ${(!i||entry.kind!=='move')&&html`<div class="vr-copy" data-private translate="no" dir="auto">${
        !p.text?html`<small translate="yes">空白行</small>`:
        words?words.map(w=>w.op==='same'?w.text:w.op===(i?'add':'del')?html`<mark>${w.text}</mark>`:null):
        excerpt(p.text,at,500)
      }</div>`}
    </div>`)}
  </article>`;
}

const PAGE=5;
const has=(doc,start,n,term)=>n>0&&doc.text.slice(doc.offsets[start],doc.offsets[start+n]-1).toLowerCase().includes(term);
export function Differences({d,busy,open}){
  const [kind,which]=useState('all'),[filter,find]=useState(''),[page,go]=useState(0);
  const head=useRef();
  useLayoutEffect(()=>{which('all');find('');go(0);},[d]);
  const query=filter.trim().toLowerCase();
  const matches=useMemo(()=>{
    const ids=[];
    d.items.forEach(({kind:k,i,n,j,m},index)=>{
      if(kind!=='all'&&kind!==k)return;
      if(!query||has(d.left,i,n,query)||has(d.right,j,m,query))ids.push(index);
    });
    return ids;
  },[d,kind,query]);
  const size=matches.length,last=Math.max(0,Math.ceil(size/PAGE)-1),start=PAGE*Math.min(last,page);
  function turn(index){
    go(index);
    requestAnimationFrame(()=>{
      head.current?.focus({preventScroll:true});
      head.current?.scrollIntoView({block:'start'});
    });
  }
  const save=()=>download(versionText(d,d.names,{width:Infinity,limit:Infinity}),'逐行比較.txt','text/plain;charset=utf-8');
  return html`<div class="vr-panel">
    <div class="studio-heading"><b>逐行比較</b>${!!d.items.length&&html`<${Btn} size="s" icon="download" disabled=${busy} onClick=${save}>匯出全部差異</${Btn}>`}</div>
    <small class="vr-names"><span>原稿</span> · <span translate="no">${d.names[0]}</span>　→　<span>新稿</span> · <span translate="no">${d.names[1]}</span></small>
    ${d.trim&&html`<small>已略過行首和行尾的空白。</small>`}
    ${d.items.length?html`
      <div class="vr-filter">
        ${['all',...Object.keys(d.counts).filter(k=>d.counts[k])].map(k=>html`<button
          type="button" aria-pressed=${kind===k} onClick=${()=>{which(k);go(0);}}>
          ${k==='all'?'全部':kindLabel[k]} <b>${k==='all'?d.items.length:d.counts[k]}</b>
        </button>`)}
      </div>
      <${Input} value=${filter} type="search" icon="search" clear aria-label="搜尋差異" placeholder="搜尋差異" onInput=${v=>{find(v);go(0);}}/>
      <div class="vr-numbers" tabindex="-1" aria-live="polite" ref=${head}>
        ${size?html`<small>${start+1}–${Math.min(size,start+PAGE)} / ${size}</small>`:html`<small>沒有符合的差異。</small>`}
        ${last>0&&html`<${Btn} size="s" disabled=${!start} onClick=${()=>turn(page-1)}>上一頁</${Btn}>
          <${Btn} size="s" disabled=${page>=last} onClick=${()=>turn(page+1)}>下一頁</${Btn}>`}
      </div>
      ${matches.slice(start,start+PAGE).map(index=>html`<${DiffItem} key=${index} index=${index} entry=${d.items[index]} d=${d} open=${open} busy=${busy}/>`)}
      ${last>0&&page<last&&html`<${Btn} size="s" onClick=${()=>turn(page+1)}>繼續查看</${Btn}>`}
      <small>下方文字是摘要，完整差異可另存為文字檔。</small>
    `:html`<small role="status" class="studio-reminder">兩份內容相同。</small>`}
  </div>`;
}

const intervals=[{v:'0',label:'自動分章'},{v:'30',label:'每 30 秒'},{v:'60',label:'每分鐘'},
  {v:'180',label:'每 3 分鐘'},{v:'300',label:'每 5 分鐘'},{v:'600',label:'每 10 分鐘'}];
export function ChapterSetup({interval,update,busy}){
  return html`<div class="vr-setup">
    <b>本機分章間隔</b>
    <${Select} label="本機分章間隔" options=${intervals} value=${String(interval)} disabled=${busy}
      onChange=${t=>update({interval:Number(t)})}/>
    <small>依字幕或影格的開始時間分組。每份來源各自計時，沒有時間的段落不推算秒數。</small>
  </div>`;
}

const GROUP=6;
export function References({items,files,busy,open,mode,interval}){
  const timed=mode==='時間軸與章節',question=mode==='根據來源回答';
  const [filter,find]=useState(''),[page,go]=useState(0),[file,pick]=useState(-1);
  const head=useRef();
  useLayoutEffect(()=>{find('');go(0);pick(-1);},[items]);
  const q=filter.trim().toLowerCase(),more=items.length>GROUP;
  const matches=useMemo(()=>items.filter(r=>{
    if(file!==-1&&r.index!==file)return false;
    return !q||r.text.toLowerCase().includes(q)||r.stamp?.toLowerCase().includes(q);
  }),[items,q,file]);
  const length=matches.length,start=page*GROUP;
  const change=i=>{
    go(i);
    requestAnimationFrame(()=>{head.current?.focus({preventScroll:true});head.current?.scrollIntoView({block:'start'});});
  };
  const save=()=>download(timelineText(files,interval),'時間軸與章節.md','text/markdown;charset=utf-8');
  return html`<details class="vr-panel vr-index" open=${timed||question}>
    <summary>${timed?'逐段時間軸':'回到原文'} <b>${items.length}</b></summary>
    <div class="vr-references">
      ${timed&&html`<${Btn} icon="download" size="s" disabled=${busy} onClick=${save}>匯出完整時間軸</${Btn}>`}
      ${more&&files.length>1&&html`<${Select} label="篩選來源" value=${String(file)} disabled=${busy}
        options=${[{v:'-1',label:'全部來源'},...files.map((f,i)=>({v:String(i),label:'['+(i+1)+'] '+f.name}))]}
        onChange=${v=>{pick(Number(v));go(0);}}/>`}
      ${(more||timed)&&html`<${Input} clear icon="search" type="search" aria-label="搜尋原文片段"
        placeholder="搜尋原文片段" value=${filter} onInput=${v=>{find(v);go(0);}}/>`}
      <div class="vr-numbers" tabindex="-1" aria-live="polite" ref=${head}>
        ${length?html`<small>${start+1}–${Math.min(length,start+GROUP)} / ${length}</small>`:html`<small>找不到相符的原文。</small>`}
        ${length>GROUP&&html`<${Btn} size="s" disabled=${!page} onClick=${()=>change(page-1)}>上一頁</${Btn}>
          <${Btn} size="s" disabled=${start+GROUP>=length} onClick=${()=>change(page+1)}>下一頁</${Btn}>`}
      </div>
      ${matches.slice(start,start+GROUP).map(ref=>html`<button type="button" class="vr-source"
        disabled=${busy} onClick=${e=>open(ref.index,ref,e.currentTarget)}>
        <span translate="no">[${ref.index+1}] ${files[ref.index].name}</span>
        <small>
          ${ref.chapter&&html`<b>${'第 '+ref.chapter+' 章'}</b>`}
          ${ref.page?'p.'+ref.page+' · ':''}
          ${ref.stamp||('第 '+(ref.line||ref.paragraph)+(ref.line?' 行':' 段'))}
        </small>
        <span dir="auto" translate="no" data-private>${excerpt(ref.text,q?Math.max(0,ref.text.toLowerCase().indexOf(q)):0,136)}</span>
      </button>`)}
    </div>
  </details>`;
}
