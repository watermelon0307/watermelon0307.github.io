import {html,useState,useEffect,useRef} from '../../core/lib.mjs';
import {store} from '../../core/store.mjs';
import {usePane} from '../../core/router.mjs';
import {Page,Btn,IconBtn,Icon,Seg,Input,Field,Search,Empty,sheet} from '../../core/ui.mjs';
import {isOn} from '../../core/registry.mjs';
import {localOnly} from '../../ai/providers.mjs';
import {Actions,Form,error} from '../living/common.mjs';
import {publicLink} from '../living/web.mjs';
import {topicTitle,matrix,excerpts} from './model.mjs';
import {list,change,create} from './data.mjs';
import {sourceForm,quoteForm,attach,fromNote,pickSources,remove} from './sources.mjs';
import {Report} from './report.mjs';

const path=id=>'#/research'+(id?'/'+id:'');
function edit(go,d,starter=''){
  sheet(({close})=>{
    const [q,set]=useState(d?.title||starter);
    const save=()=>{
      if(d)change(d,{title:topicTitle(q)},'修改研究題目');
      const id=d?.id||create(q).id;close();go(path(id));
    };
    return html`<${Form} commit=${save}>
      <${Field} label="研究問題" hint="先寫下想了解的事。題目只保存在本機資料庫，搜尋時再自行填寫公開關鍵字。">
        <${Input} value=${q} auto onInput=${set} maxlength="120" placeholder="不同城市怎麼規劃公共圖書館？"/>
      </${Field}>
      ${d?.report?.length>0&&html`<small>修改題目將清除已產生的報告段落，引文與來源會保留。</small>`}
      <${Actions} close=${close} valid=${!!q.trim()} old=${d} ok=${d?'儲存':'建立研究'} remove=${()=>{store.remove(d.id);go(path());}}/>
    </${Form}>`;
  },{title:d?'編輯研究':'新增研究',size:'s'});
}
// 知識庫查詢只傳出處位置。來源修訂後不再用舊位置標亮文字。
function Original({doc,source,query}){
  const tag=useRef(),{text}=source,start=Number(query.at),len=Number(query.len);
  const show=query.source===source.id&&String(doc.version)===query.v&&Number.isInteger(start)&&start>=0
    &&Number.isInteger(len)&&len>0&&len<=300&&start+len<=text.length;
  useEffect(()=>{
    const mark=tag.current;
    if(!mark||!show)return;
    mark.closest('details').open=true;
    const frame=requestAnimationFrame(()=>mark.scrollIntoView({block:'center'}));
    return ()=>cancelAnimationFrame(frame);
  },[show,start,len]);
  return html`<details><summary>保存的原文 · ${text.length} 字</summary><pre translate="no">${show?
    html`${text.slice(0,start)}<mark ref=${tag}>${text.slice(start,start+len)}</mark>${text.slice(start+len)}`:text}</pre></details>`;
}
function Materials({d,query}){
  const [q,set]=useState('');
  const matches=d.sources.map((s,i)=>({s,n:i+1,lines:q?excerpts(s.text,q,250,3):[]}))
    .filter(({s,lines})=>!q.trim()||lines.length||[s.title,s.author,s.publisher].join(' ').toLowerCase().includes(q.toLowerCase()));
  return html`<div class="lv-stack">
    <section class="lv-card">
      <header><h2>研究來源</h2><small>${d.sources.length} 份</small></header>
      <div class="lv-row">
        ${!localOnly()&&html`<${Btn} icon="search" kind="primary" onClick=${()=>pickSources(d)}>多來源搜尋</${Btn}>`}
        <${Btn} icon="file-plus" onClick=${()=>attach(d).catch(error)}>匯入文件</${Btn}>
        <${Btn} icon="plus" onClick=${()=>sourceForm(d)}>網址或文字</${Btn}>
        ${isOn('notes')&&html`<${Btn} icon="notebook-pen" onClick=${e=>fromNote(d,e.currentTarget).catch(error)}>選擇筆記</${Btn}>`}
      </div>
      ${!d.sources.length?html`<small>上傳 PDF、Word、網頁、表格或字幕檔。選出一段原文，再用相同的比較項目整理不同來源。</small>`:
        html`<${Search} value=${q} onInput=${set} placeholder="在所有來源中搜尋內文、書名或作者"/>`}
    </section>
    ${matches.map(({s,n,lines})=>html`<section key=${s.id} class="lv-card rs-source">
      <small>[${n}]　${[s.format,s.publisher,s.published,s.author].filter(Boolean).join(' · ')}</small>
      <h2>${s.title}</h2>
      ${s.text?html`<p>${lines.length?lines.join(' … '):s.text.slice(0,220)+(s.text.length>220?'…':'')}</p>
        <${Original} doc=${d} source=${s} query=${query}/>`:
        html`<p>目前只有書目。請編輯來源，補上可引用的內文。</p>`}
      <div class="lv-row">
        ${s.text&&html`<${Btn} size="s" icon="quotes" onClick=${()=>quoteForm(d,s)}>核對原文</${Btn}>`}
        ${s.url&&html`<${Btn} size="s" icon="external-link" onClick=${()=>{try{window.open(publicLink(s.url),'_blank','noopener,noreferrer');}catch(e){error(e);}}}>開啟來源</${Btn}>`}
        <span class="sp"/>
        <${IconBtn} label="編輯來源" n="pencil-simple" onClick=${()=>sourceForm(d,s)}/>
        <${IconBtn} label="移除來源" n="trash" onClick=${()=>remove(d,s)}/>
      </div>
    </section>`)}
    ${q&&!matches.length&&html`<p>這些來源裡找不到相符的內容。</p>`}
  </div>`;
}

function Compare({d}){
  const groups=matrix(d);
  if(!groups.length)return html`<${Empty} icon="quotes" title="還沒有引文" text="到來源選擇「核對原文」。用相同的比較項目把不同來源並列。"/>`;
  return html`<div class="lv-stack">${groups.map(g=>html`<section key=${g.topic} class="lv-card">
    <header><h2>${g.topic}</h2><small>${g.count} 份來源 · ${g.rows.length} 段引文</small></header>
    <div class="rs-matrix">${g.rows.map(x=>{
      const s=d.sources[x.index-1];
      return html`<div key=${x.id}>
        <small>${x.stance} · [${x.index}] ${s.title}</small>
        <blockquote>${x.quote}</blockquote>
        ${x.note&&html`<p>我的解讀　${x.note}</p>`}
        <div class="lv-row">
          <${Btn} size="s" kind="plain" icon="pencil-simple" onClick=${()=>quoteForm(d,s,x)}>編輯引文</${Btn}>
          <${IconBtn} label="移除引文" n="trash" onClick=${()=>remove(d,s,x)}/>
        </div>
      </div>`;
    })}</div>
  </section>`)}</div>`;
}
const tabs=[{v:'sources',label:'來源'},{v:'compare',label:'觀點比較'},{v:'report',label:'報告'}];
export default function Research({path:p,query}){
  const {go}=usePane(),d=p[0]&&list().find(x=>x.id===p[0]);
  const [q,search]=useState('');
  if(p[0]){
    const tab=tabs.find(x=>x.v===query.tab)?.v||'sources';
    return html`<${Page} title="研究室" back=${()=>go(path())} actions=${d&&html`<${IconBtn} label="編輯研究" n="pencil-simple" onClick=${()=>edit(go,d)}/>`}>
      ${d?html`<div class="lv-body rs" key=${d.id}>
        <div class="rs-name"><h2>${d.title}</h2><small>${d.sources.length} 份來源　/　${d.evidence.length} 則引文</small></div>
        <${Seg} block label="研究整理" options=${tabs} value=${tab} onChange=${v=>go(path(d.id)+'?tab='+v,{replace:true})}/>
        ${tab==='compare'?html`<${Compare} d=${d}/>`:tab==='report'?html`<${Report} d=${d}/>`:html`<${Materials} d=${d} query=${query}/>`}
      </div>`:html`<p>找不到可讀的研究。</p>`}
    </${Page}>`;
  }
  const all=list(),matches=all.filter(x=>[x.title,...x.sources.map(s=>s.title)].join(' ').toLowerCase().includes(q.trim().toLowerCase()));
  return html`<${Page} title="研究室"><div class="lv-body rs">
    <div class="rs-intro">
      <div><small>CHIZHI RESEARCH</small><h2>從一個問題開始</h2>
        <p>蒐集資料、對照原文，寫一份能回到來源的報告。</p>
        <${Btn} kind="primary" icon="plus" onClick=${()=>edit(go)}>新增研究</${Btn}>
      </div>
      <svg viewBox="0 0 168 158" aria-hidden="true">
        <g stroke="currentColor" stroke-width="1.6" fill="var(--surface)">
          <path d="M14 31 L99 17 L116 119 L31 133 Z" fill="none"/>
          <rect x="45" y="24" width="85" height="111" rx="7" transform="rotate(9 88 80)"/>
          <path d="M64 46 110 54 M62 60 93 65 M58 85 108 93 M56 98 80 102" fill="none"/>
          <circle cx="100" cy="92" r="29" fill="none" stroke-width="4"/>
          <path d="M119 115 143 143" stroke-width="8" stroke-linecap="round"/>
        </g>
      </svg>
    </div>
    ${all.length>2&&html`<${Search} placeholder="搜尋研究題目和資料來源" value=${q} onInput=${search}/>`}
    ${!all.length&&html`<section class="lv-card">
      <header><h2>從題目範例開始</h2><small>可編輯</small></header>
      <div class="lv-list">${['城市圖書館如何延長開放時間？','植物在不同光照下有什麼變化？','怎麼比較不同筆記方法的優缺點？'].map((v,i)=>html`
        <button type="button" class="lv-open" key=${i} onClick=${()=>edit(go,null,v)}>
          <${Icon} n=${['book-open','plant','notebook-pen'][i]}/><span>${v}</span><span class="sp"/><${Icon} n="caret-right"/>
        </button>`)}</div>
      <small>選擇範例只會填入題目。按下搜尋前，不會把資料送到網站。</small>
    </section>`}
    <div class="rs-books">
      ${matches.map(o=>html`<button key=${o.id} type="button" class="lv-card" onClick=${()=>go(path(o.id))}>
        <small>${o.report.length?'已有報告':o.evidence.length?'整理引文':'蒐集資料'} · ${o.updatedAt.slice(0,10)}</small>
        <h2>${o.title}</h2><div class="lv-row"><small>${o.sources.length} 份來源 · ${o.evidence.length} 則引文</small>
        <span class="sp"/><${Icon} n="arrow-right"/></div>
      </button>`)}
    </div>${!matches.length&&!!q&&html`<p>沒有相符的研究。</p>`}
  </div></${Page}>`;
}
