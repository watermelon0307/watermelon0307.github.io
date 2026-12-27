// 報表只在開啟時運算。釘選只存模板代號，交易、查詢結果和搜尋字詞都不寫入設定。
import {me} from '../../core/account.mjs';
import { html,useState,useRef,useEffect } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { Btn,Icon,IconBtn,Search,Field,Select,DateField,download,toast,Seg,sheet } from '../../core/ui.mjs';
import { Entry } from './parts.mjs';
import { periods,families,templates,templateOf } from './report-catalog.mjs';
import {Preview} from '../media/slide-preview.mjs';
import { analyze,reportCSV,reportTable } from './analytics.mjs';
import { cell,columnName,allowedExpense,rangeFor } from './report-kit.mjs';
import { validDate } from './checks.mjs';
import { compareKey } from './questions.mjs';
import * as L from './data.mjs';

const saved=()=>settings.get('ledger.pins',[]).filter(id=>templateOf(id));
function Pin({t}){
  const list=saved(),on=list.includes(t.id);
  return html`<${IconBtn} n="star" label=${(on?'取消收藏':'收藏')+t.title} on=${on} onClick=${()=>
    settings.set('ledger.pins',on?list.filter(x=>x!==t.id):[t.id,...list])}/>`;
}
function Library({at}){
  const pane=usePane(), [key,pick]=useState('all'),[text,search]=useState(''),pins=saved();
  const options=[['all','全部'],['saved','收藏'],...families.map(([id,name])=>[id,name])];
  const term=compareKey(text);
  const show=t=>(key==='all'||key===t.family||key==='saved'&&pins.includes(t.id))&&
    (!term||compareKey(t.title+t.hint+t.group).includes(term));
  const groups=families.map(([id,name,icon])=>({id,name,icon,list:templates.filter(t=>t.family===id&&show(t))}))
    .filter(g=>g.list.length);
  return html`<div class="le-main le-library">
    <div class="le-library-controls">
      <${Search} aria-label="搜尋報表" placeholder="搜尋報表、分類或用途" value=${text} onInput=${search}/>
      <div role="group" aria-label="報表分類">${options.map(([id,name])=>html`
        <button key=${id} type="button" aria-pressed=${id===key} onClick=${()=>pick(id)}>${name}</button>
      `)}</div>
    </div>
    ${groups.length?html`<div class="le-library-grid">
      ${groups.map(g=>html`<section class="le-card" key=${g.id}>
        <header><${Icon} n=${g.icon}/><h2>${g.name}</h2><small>${g.list.length}</small></header>
        <div>${g.list.map(t=>html`<div class="le-library-option" key=${t.id}>
          <button type="button" onClick=${()=>pane.go(at('library',{template:t.id}))}>${t.title}</button>
          <${Pin} t=${t}/>
        </div>`)}</div>
      </section>`)}
    </div>`:html`<p class="le-card cz-dim">${key==='saved'&&!pins.length?'點報表旁的星號，將常看的報表放在這裡。':'沒有符合的報表，試試其他關鍵字。'}</p>`}
  </div>`;
}
function Detail({r,l,max}){
  const pane=usePane(), [show,toggle]=useState(false), [limit,more]=useState(15), open=show&&l.ids.length>0;
  const labels=html`<span class="le-report-title"><b>${l.label}</b>
    ${l.currency!==L.base()&&!L.isPoint(l.currency)&&html`<small>${l.currency}</small>`}
    ${(l.ids.length>0||l.link)&&html`<${Icon} n=${open?'caret-down':'caret-right'}/>`}
  </span>`;
  const values=html`<span class="le-report-cells">${r.cols.map((col,i)=>html`
    <span key=${col}><small>${columnName(col)}</small><b class=${col.endsWith('$')&&l.values[i]<0?'is-negative':''}>${cell(col,l.values[i],l.currency)}</b></span>
  `)}</span>`;
  const bar=max>0&&l.values[r.bar]!=null&&html`<span class="le-report-meter" aria-hidden="true"><i style=${{width:Math.max(0,l.values[r.bar])/max*100+'%'}}/></span>`;
  return html`<article>
    ${l.ids.length>0||l.link?html`<button type="button" class="le-report-line" aria-expanded=${l.ids.length?open:undefined}
      onClick=${()=>l.ids.length?toggle(!show):pane.go(l.link)}>${labels}${values}${bar}</button>`:
      html`<div class="le-report-line">${labels}${values}${bar}</div>`}
    ${open&&html`<div class="le-report-entries">
      ${l.ids.slice(0,limit).map(id=>{
        const e=store.get(id),b=e?.bookId&&store.get(e.bookId);
        return L.readable(e)&&allowedExpense(e,false)&&html`<${Entry} key=${id} e=${e} book=${b&&(r.id==='books'||b.role==='view')?b:null} day/>`;
      })}
      <div class="le-acts">
        ${limit<l.ids.length&&html`<${Btn} size="s" onClick=${()=>more(limit+15)}>更多交易</${Btn}>`}
        ${l.link&&html`<${Btn} size="s" onClick=${()=>pane.go(l.link)}>查看紀錄</${Btn}>`}
      </div>
    </div>`}
  </article>`;
}
const destinations=[
  {v:'xlsx',label:'Excel',detail:'報表與說明分頁，金額可計算。'},
  {v:'pdf',label:'PDF',detail:'開啟列印預覽。可選擇列印或另存 PDF。'},
  {v:'pptx',label:'PPTX',detail:'每頁可編輯。長表會自動分頁。'},
  {v:'json',label:'JSON',detail:'保留欄位、期間與數字，方便再次整理。'}
];
export function chooseExport(r,q){
  const owner=me.peek().id,unit=L.base(),expected=JSON.stringify(r);
  const options={owner,unit,id:r.id,q,expected};
  return sheet(({close})=>html`<${ReportExport} r=${r} close=${close} options=${options}/>`,
    {title:'匯出報表',size:'s',icon:'download'});
}
function ReportExport({r,close,options}){
  const [format,pick]=useState('xlsx'),[busy,setBusy]=useState(false),[error,warn]=useState('');
  const [deck,bake]=useState(null),[theme,dye]=useState('cheese'),[slide,flip]=useState(0);
  useEffect(()=>{
    if(format!=='pptx')return;
    let alive=true;
    bake(null);
    Promise.all([import('./report-presentation.mjs'),import('../../fmt/deck.mjs')])
      .then(([{reportPresentation},{deckThemes}])=>{
        if(!alive)return;
        const pages=reportPresentation(reportTable(r),r.bar,theme);
        bake({pages,themes:deckThemes.map(t=>({v:t.id,label:t.name}))});
      }).catch(e=>{if(alive)warn(e.message);});
    return ()=>{alive=false;};
  },[format,theme,r]);
  const ref=useRef();
  const active=()=>!!ref.current?.isConnected&&!ref.current.closest('.is-out');
  if(L.veiled()||me.value.id!==options.owner)return null;
  let same=false;
  try{same=JSON.stringify(analyze(r.id,options.q))===options.expected&&options.unit===L.base();}catch{}
  if(!same)return html`<p role="alert">報表或權限已變動，請重新確認後再匯出。</p>`;
  const save=async()=>{
    if(busy)return;
    setBusy(true);warn('');
    try{
      const {exportResult}=await import('./report-output.mjs');
      await exportResult({...options,format,active,theme});
      close();
    }catch(e){if(active()){setBusy(false);warn(e.message||'沒有匯出成功');}}
  };
  return html`<div class="le-form" ref=${ref}>
    <strong>${r.title}</strong><small class="cz-dim">${r.range} · ${r.lines.length} 項</small>
    <${Seg} label="報表格式" options=${destinations} value=${format} onChange=${f=>{if(!busy){pick(f);warn('');}}} block/>
    <p>${destinations.find(d=>d.v===format).detail}</p>
    ${format==='pptx'&&deck&&html`<div class="le-ppt">
      <${Preview} page=${deck.pages[slide]} label=${r.title}/>
      <div>
        <${Select} size="s" label="簡報配色" disabled=${busy} options=${deck.themes} value=${theme} onChange=${dye}/>
        <span class="sp"/>
        <${IconBtn} n="caret-left" label="上一頁" size="s" disabled=${!slide} onClick=${()=>flip(slide-1)}/>
        <span aria-live="polite">${slide+1} / ${deck.pages.length}</span>
        <${IconBtn} n="caret-right" label="下一頁" size="s" disabled=${slide+1>=deck.pages.length} onClick=${()=>flip(slide+1)}/>
      </div></div>`}
    ${r.warning&&html`<p class="le-warn">${r.warning}</p>`}
    <p class="cz-dim">只匯出目前報表的全部列，不含展開的交易明細。檔案未加密。</p>
    ${error&&html`<p class="le-warn" role="alert">${error}</p>`}
    <footer><${Btn} kind="plain" onClick=${()=>close()}>取消</${Btn}><span class="sp"/>
      <${Btn} kind="primary" busy=${busy} disabled=${format==='pptx'&&!deck} onClick=${save}>${format==='pdf'?'列印／存成 PDF':'匯出'}</${Btn}>
    </footer>
  </div>`;
}
function Result({t,q}){
  const [limit,more]=useState(30);
  if(L.veiled())return html`<p class="le-card cz-dim">金額已隱藏，請先在右上角選單顯示金額。</p>`;
  let r;
  try{ r=analyze(t.id,q); }catch(e){return html`<p class="le-card" role="alert">${e.message}</p>`;}
  const max=r.bar==null?0:r.lines.reduce((n,l)=>Math.max(n,l.values[r.bar]||0),r.cols[r.bar].endsWith('%')?100:0);
  const save=()=>{
    try{download(reportCSV(t.id,q),r.title+'-'+r.range+'.csv','text/csv;charset=utf-8');}
    catch(e){toast(e.message,{tone:'warn'});}
  };
  return html`<section class="le-card le-report-data">
    <header><span>${r.range} · ${r.lines.length} 項</span>
      <div class="le-report-export">
        <${Btn} icon="download" size="s" disabled=${!r.lines.length} onClick=${save}>匯出 CSV</${Btn}>
        <${IconBtn} n="caret-down" label="匯出其他格式" disabled=${!r.lines.length} onClick=${()=>chooseExport(r,q)}/>
      </div>
    </header>
    ${r.warning&&html`<p class="le-warn">${r.warning}</p>`}
    ${!r.lines.length&&html`<p class="cz-dim">沒有符合條件的紀錄。</p>`}
    <div>${r.lines.slice(0,limit).map((l,i)=>html`<${Detail} key=${l.label+i} l=${l} r=${r} max=${max}/>`)}</div>
    ${r.lines.length>limit&&html`<${Btn} onClick=${()=>more(limit+30)}>顯示更多</${Btn}>`}
  </section>`;
}
function Report({t,at,query,m}){
  const pane=usePane(), canPick=t.period!=='now';
  const initial=canPick&&((query.from||query.to||m!==L.monthKey()&&!query.period)?'custom':periods.find(p=>p.v===query.period)?.v);
  const [period,pick]=useState(initial||t.period),[a,b]=L.monthSpan(m);
  const [from,start]=useState(validDate(query.from)?query.from:a),[to,end]=useState(validDate(query.to)?query.to:b);
  const custom=period==='custom', q=custom?{period,from,to}:{period};
  const set=v=>{
    if(v==='custom'&&!custom){
      const last=rangeFor(t,q);
      start(last.from||a);end(last.to||b);
    }
    pick(v);
  };
  return html`<div class="le-main le-report-page">
    <section class="le-card le-report-controls">
      <header><${Btn} size="s" icon="caret-left" kind="plain" onClick=${()=>pane.go(at('library'))}>全部報表</${Btn}>
        <${Pin} t=${t}/>
      </header>
      <h2>${t.title}</h2>
      <p class="cz-dim">${t.hint}</p>
      ${canPick&&html`<${Field} row label="報表期間"><${Select} label="報表期間" value=${period} options=${periods} onChange=${set}/></${Field}>`}
      ${custom&&html`<div class="le-interval-days">
        <${Field} label="開始日"><${DateField} clear=${false} value=${from} onChange=${start}/></${Field}>
        <${Field} label="結束日"><${DateField} clear=${false} value=${to} onChange=${end}/></${Field}>
      </div>`}
    </section>
    <${Result} t=${t} q=${q} key=${JSON.stringify(q)}/>
  </div>`;
}
export function Gallery({query,at,m}){
  const t=templateOf(query.template);
  return t?html`<${Report} key=${t.id} t=${t} at=${at} m=${m} query=${query}/>`:html`<${Library} at=${at}/>`;
}
