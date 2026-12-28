import {html,useLayoutEffect,useMemo,useRef,useState} from '../../core/lib.mjs';
import {store} from '../../core/store.mjs';
import {newId} from '../../core/id.mjs';
import {Btn,Input,Field,Check,Seg,Area,sheet,download,pickFiles,toast} from '../../core/ui.mjs';
import {toDelimited} from '../../calc/delimited.mjs';
import {activeTarget} from './capture-target.mjs';
import {Currency} from './currency-select.mjs';
import {enqueue,pending} from './review-data.mjs';
import {readUsageText,readUsageFile,usageHeaders,usageGroups,modelKey,quoteGroup,reasons} from './usage-model.mjs';
import * as L from './data.mjs';

const num=n=>n.toLocaleString('en-US');
const template=()=>download('\uFEFF'+toDelimited([usageHeaders],',',{guard:true})+'\r\n','模型用量.csv','text/csv;charset=utf-8');
const available=t=>!!t?.projectId&&activeTarget(t)&&!L.veiled();
const idOf=(date,model,cur,feature,tier)=>JSON.stringify([date,model,cur,feature||'',tier||'']);

// 同一月份可能分批出帳。已經有整月合併的紀錄時，逐日匯入也要提醒。
function previous(bookId){
  const exact=new Set(),whole=new Set(),months=new Set();
  const rows=store.all('expense').filter(e=>e.bookId===bookId&&L.readable(e));
  for(const e of [...rows,...pending()]){
    if(e.bookId!==bookId||e.type!=='out'||!e.cost?.model)continue;
    const k=date=>idOf(date,e.cost.model,e.currency,e.cost.feature,e.cost.tier);
    exact.add(k(e.date));months.add(k(e.date.slice(0,7)));
    if(e.tags?.includes('用量月結'))whole.add(k(e.date.slice(0,7)));
  }
  return (g,period)=>{
    const key=date=>idOf(date,g.model,g.currency,g.feature,g.tier);
    const month=key(g.date.slice(0,7));
    return period==='month'?months.has(month):exact.has(key(g.date))||whole.has(month);
  };
}

function toDraft(g,scope,tariff,period){
  const {date,model,currency,amount,input,output,cache,coins,feature,tier}=g;
  const tags=['模型用量'];
  if(period==='month')tags.push('用量月結');
  const note=[g.from!==date?g.from+' – '+date:date,g.count+' 列','輸入含快取'];
  if(g.estimated){
    tags.push('費率試算');
    note.push('試算，請核對實際費用','每百萬 Token · '+currency,
      ...[['input','一般輸入'],['output','輸出'],['cache','快取']].filter(([k])=>tariff?.[k]?.trim()).map(([k,name])=>name+' '+tariff[k].trim()));
  }
  return {date,title:model+' · API',currency,amount,category:'dev',type:'out',tags,note:note.join(' · '),
    bookId:scope.bookId,projectId:scope.projectId,account:null,cost:{costKind:'api',model,input,output,cache,coins,feature,tier}};
}

function Rates({tariffs,prices,change}){
  const [show,more]=useState(6);
  return html`<section class="le-usage-rate">
    <h3>每百萬 Token 單價</h3>
    <p class="cz-dim">只試算沒有費用的列。依服務商提供的單價填寫，用不到的欄位可留空。</p>
    ${tariffs.slice(0,show).map(t=>html`<div key=${t.key}>
      <b translate="no">${t.model} · ${t.currency}</b>
      <div class="le-usage-inputs">${[['input','一般輸入'],['output','輸出'],['cache','快取']].map(([k,label])=>html`<${Field} key=${k} label=${label}>
        <${Input} value=${prices.get(t.key)?.[k]||''} inputmode="decimal" maxlength="25" placeholder="—"
          aria-label=${t.model+' '+t.currency+' '+label} onInput=${v=>change(t.key,k,v)}/>
      </${Field}>`)}</div>
    </div>`)}
    ${tariffs.length>show&&html`<${Btn} onClick=${()=>more(show+6)}>更多模型</${Btn}>`}
  </section>`;
}

function Preview({report,scope,active,close,reset}){
  const [currency,unit]=useState(scope.currency),[period,group]=useState('day');
  const [included,count]=useState(true),[repeat,allow]=useState(false),[prices,set]=useState(new Map());
  const [picks,toggle]=useState(new Map()),[show,more]=useState(15);
  const {rows,errors,repeats}=report;
  const {groups,tariffs,ignored}=useMemo(()=>usageGroups(rows,{currency,period,included,repeat}),
    [rows,currency,period,included,repeat]);
  const previousRow=previous(scope.bookId),tooMany=groups.length>2000;
  const list=tooMany?[]:groups.map(g=>{
    const tariff=prices.get(modelKey(g.model,g.currency));
    const {problem,amount}=quoteGroup(g,tariff);
    const prior=previousRow(g,period),on=!problem&&(picks.get(g.key)??!prior);
    return {...g,problem,amount,prior,on,tariff};
  });
  const selected=list.filter(g=>g.on),trials=selected.filter(g=>g.estimated).length;
  const prior=list.filter(g=>g.prior&&!g.problem),skipped=list.filter(g=>g.problem).length;
  const totals=new Map();
  for(const g of selected)totals.set(g.currency,L.round((totals.get(g.currency)||0)+g.amount,g.currency));
  const fresh=cb=>v=>{cb(v);toggle(new Map());more(15);};
  const change=(id,k,v)=>set(prev=>new Map(prev).set(id,{...prev.get(id),[k]:v}));
  const select=checked=>toggle(new Map(list.map(g=>[g.key,checked&&!g.problem&&!g.prior])));
  const sent=useRef(false);
  const submit=()=>{
    if(sent.current||!active()||!selected.length)return;
    try{
      const check=previous(scope.bookId);
      if(selected.some(g=>!g.prior&&check(g,period)))throw Error('帳本有新紀錄，請再核對一次。');
      sent.current=true;
      const drafts=selected.map(g=>toDraft(g,scope,g.tariff,period));
      enqueue(drafts,'file',newId('batch'));
      close(selected.length);
    }catch(e){sent.current=false;toast(e.message,{tone:'warn'});}
  };
  const missing=rows.some(r=>!r.currency);
  return html`<div class="le-usage-list">
    <section class="le-usage-config">
      <div class="le-acts"><b>${num(rows.length)} 列用量</b><span class="sp"/>
        <${Btn} size="s" kind="plain" onClick=${reset}>重新選擇</${Btn}></div>
      ${errors.length>0&&html`<details><summary>${errors.length} 列未帶入</summary>
        ${errors.slice(0,30).map(e=>html`<p>第 ${e.line} 列 · ${reasons[e.reason]}</p>`)}
        ${errors.length>30&&html`<p>另有 ${errors.length-30} 列</p>`}</details>`}
      ${missing&&html`<${Field} row label="未填幣別時"><${Currency} size="s" value=${currency} onChange=${fresh(unit)}/></${Field}>`}
      <${Field} row label="合併用量"><${Seg} label="合併用量" value=${period} onChange=${fresh(group)}
        options=${[{v:'day',label:'按日'},{v:'month',label:'按月'}]}/></${Field}>
      <p class="cz-dim">同一模型、幣別、功能和方案先合計再四捨五入。按月合併採最後一次使用日。</p>
      ${rows.some(r=>r.cache>0)&&html`<label><${Check} label="輸入已含快取" on=${included} onChange=${fresh(count)}/>輸入已含快取</label>`}
      ${repeats>0&&html`<label><${Check} label="計入重複列" on=${repeat} onChange=${fresh(allow)}/>
        ${repeat?'已計入 '+repeats+' 列相同用量':'計入已略過的 '+ignored+' 列相同用量'}</label>`}
    </section>
    ${tooMany?html`<p role="alert">一次最多 2,000 筆，請按月合併或分開匯入。</p>`:html`
      ${tariffs.length>0&&html`<${Rates} tariffs=${tariffs} prices=${prices} change=${change}/>`}
      <div class="le-acts"><b>費用預覽</b><span class="sp"/>
        <${Btn} kind="plain" size="s" onClick=${()=>select(true)}>選取未重複</${Btn}>
        <${Btn} kind="plain" size="s" onClick=${()=>select(false)}>取消全選</${Btn}>
      </div>
      ${prior.length>0&&html`<p class="le-warn">有 ${prior.length} 筆同期間用量已記錄，請核對後再勾選。</p>`}
      ${list.slice(0,show).map(g=>html`<div class="le-usage-row" key=${g.key}>
        <${Check} on=${g.on} disabled=${!!g.problem} label=${'選取 '+g.date+' '+g.model+' '+g.first}
          onChange=${v=>toggle(new Map(picks).set(g.key,v))}/>
        <div>
          <div><b translate="no">${g.model}</b><strong>${g.problem?reasons[g.problem]:L.fmt(g.amount,g.currency)}</strong></div>
          <p>${g.date} · ${g.currency} · ${g.estimated?'試算':'帳單'}${g.prior?' · 已有紀錄':''}</p>
          ${(g.feature||g.tier)&&html`<p translate="no">${[g.feature,g.tier].filter(Boolean).join(' · ')}</p>`}
          <p>${g.count} 列 · 輸入 ${num(g.input)} · 輸出 ${num(g.output)} · 快取 ${num(g.cache)}
            ${g.coins>0&&' · 虹幣 '+num(g.coins)}</p>
        </div>
      </div>`)}
      ${show<list.length&&html`<${Btn} onClick=${()=>more(show+30)}>查看更多</${Btn}>`}
      <section class="le-usage-total" role="status">
        <strong>已選 ${selected.length} 筆${trials>0&&' · 含 '+trials+' 筆試算'}</strong>
        ${[...totals].map(([code,n])=>html`<b key=${code}>${L.fmt(n,code)}</b>`)}
        ${skipped>0&&html`<p>${skipped} 筆尚無法入帳，請看費用預覽。</p>`}
      </section>
      <p class="cz-dim">只建立專案草稿，不動個人收支。試算費用請與服務商帳單核對後再入帳。</p>
    `}
    <footer><${Btn} kind="plain" onClick=${()=>close()}>取消</${Btn}><span class="sp"/>
      <${Btn} kind="primary" disabled=${!selected.length} onClick=${submit}>送到待確認</${Btn}>
    </footer>
  </div>`;
}

function Import({scope,close}){
  const [text,write]=useState(''),[report,show]=useState(null),[error,warn]=useState(''),[busy,wait]=useState(false);
  const book=store.get(scope.bookId),alive=useRef(true),valid=available(scope);
  const active=()=>alive.current&&available(scope);
  useLayoutEffect(()=>{
    if(!valid)close();
    return ()=>{alive.current=false;};
  },[valid]);
  if(!valid)return null;
  const read=async file=>{
    if(!active()||busy)return;
    wait(true);warn('');
    try{
      const f=file&&(await pickFiles({accept:'.csv,.tsv,.xlsx,.json,text/csv,application/json'}))[0];
      if(!active()||file&&!f)return;
      const data=f?await readUsageFile(f,{choose:async pages=>{
        const {chooseWorkbookPage}=await import('./workbook-picker.mjs');
        return chooseWorkbookPage(pages,active,{usage:true});
      }}):readUsageText(text);
      if(!active()||!data)return;
      show(data);write('');
    }catch(e){
      if(active())warn(/^(請保留日期|用量檔過大|無法讀取用量|欄位引號|請只保留一張)/.test(e?.message)?e.message:'無法讀取，請改用含欄名的 CSV 或 JSON。');
    }finally{if(active())wait(false);}
  };
  return html`<div class="le-form le-usage">
    <p class="le-usage-book" translate="no">${book.title}</p>
    ${report?html`<${Preview} report=${report} scope=${scope} active=${active} close=${close} reset=${()=>show(null)}/>`:html`
      <section class="le-usage-config">
        <b>選擇用量報表</b>
        <p>保留日期、模型，以及費用或 Token 用量欄。金鑰和對話內容請先移除。</p>
        <div class="le-acts"><${Btn} kind="primary" icon="upload" onClick=${()=>read(true)} disabled=${busy}>選擇檔案</${Btn}>
          <${Btn} kind="plain" icon="download" onClick=${template}>下載欄位範本</${Btn}></div>
        <p class="cz-dim">CSV、TSV、Excel 或 JSON · 8 MB 以內</p>
      </section>
      <${Field} label="或貼上用量表">
        <${Area} aria-label="或貼上用量表" autocomplete="off" autocorrect="off" spellcheck=${false} disabled=${busy}
          value=${text} rows=5 maxlength="200000" placeholder="日期,模型,輸入 Token,輸出 Token,快取 Token,費用,幣別" onInput=${write}/>
      </${Field}>
      ${error&&html`<p role="alert" class="le-warn">${error}</p>`}
      <footer><${Btn} kind="plain" onClick=${()=>close()}>取消</${Btn}><span class="sp"/>
        <${Btn} kind="primary" onClick=${()=>read(false)} disabled=${busy||!text.trim()}>${busy?'處理中…':'預覽用量'}</${Btn}>
      </footer>`}
  </div>`;
}

export function openUsage(scope){
  if(!available(scope))return toast('請先顯示金額，並確認可以編輯專案帳本。');
  const ticket=sheet(({close})=>html`<${Import} scope=${scope} close=${close}/>`,
    {title:'匯入模型用量',size:'m',icon:'chart-bar',privateArea:'money'});
  ticket.done.then(n=>{
    if(n&&available(scope))toast('已送到待確認 · '+n+' 筆',{undo:true});
  });
}
