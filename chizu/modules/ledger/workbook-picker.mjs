import {html,useLayoutEffect,useState} from '../../core/lib.mjs';
import {Btn,Icon,Seg,sheet} from '../../core/ui.mjs';
import {colName} from '../../calc/refs.mjs';
import {safeName} from './workbook.mjs';

// 工作表名稱只供當下預覽，不寫入帳本。
function inspect(pages,usage,combine,align){
  try{
    const data=pages.length>1?combine(pages,{align}):pages[0].read();
    if(usage){
      const n=data.rows.length;
      if(!n&&!data.errors.length)return {error:'這張工作表沒有用量紀錄。'};
      return {data,summary:'用量 '+n+' 筆'+(data.errors.length?' · 待核對 '+data.errors.length+' 筆':'')};
    }
    if(data.length<2)return {error:'這張工作表沒有可讀的交易列。'};
    if(data.length>50001)return {error:'交易超過 50,000 筆，請分成幾份再試。'};
    const fields=data[0].filter(Boolean).slice(0,5).map(s=>safeName(s).slice(0,24)).join(' · ');
    const caption=pages.length>2?pages.length+' 張工作表':pages.map(p=>p.name).join('、');
    Object.defineProperty(data,'worksheet',{value:'Excel · '+caption});
    return {data,summary:(pages.length>1?pages.length+' 張 · ':'')+(data.length-1)+' 筆待預覽'+(data.skipped?' · 已略過 '+data.skipped+' 筆':''),fields};
  }catch(e){
    if(e.canAlign)return {canAlign:true,error:'欄位順序不同，可依「'+pages[0].name+'」的欄名對齊。'};
    return {error:/^(合併前|欄位名稱|欄位超過|請保留日期|用量檔過大)/.test(e.message)?e.message:'無法讀取這張工作表，請核對欄位或改選其他工作表。'};
  }
}

// 只在使用者展開時列出移動的欄位，每次顯示一張表，避免大檔案同時建立數千列。
function Alignment({data,indices,pages,cancel}){
  const [show,toggle]=useState(false),[at,change]=useState(0);
  const {target,aligned}=data.alignment,{index,order,columns}=aligned[at];
  const name=i=>pages[indices[i]].name;
  return html`<div class="le-workbook-aligned">
    <span>已對齊 ${aligned.length} 張 · 依「${name(0)}」</span>
    <${Btn} kind="plain" onClick=${cancel}>取消對齊</${Btn}>
    <details onToggle=${e=>toggle(e.currentTarget.open)}>
      <summary>對齊明細</summary>
      ${show&&html`<div class="le-workbook-mapping">
        ${aligned.length>1&&html`<select aria-label="核對工作表" value=${at} onChange=${e=>change(+e.target.value)}>
          ${aligned.map((a,i)=>html`<option value=${i}>${name(a.index)}</option>`)}
        </select>`}
        <p translate="no">${name(index)} → ${name(0)}</p>
        ${order.map((from,to)=>columns[from]!==target[to]&&html`<div>
          <b translate="no">${safeName(data[0][to])}</b>
          <span translate="no">${colName(columns[from])} → ${colName(target[to])}</span>
        </div>`)}
      </div>`}
    </details>
  </div>`;
}

function Picker({pages,usage,combine,active,close}){
  const [mode,change]=useState('single'),[selected,set]=useState(null);
  const valid=active();
  useLayoutEffect(()=>{if(!valid)close();},[valid]);
  if(!valid)return null;
  const multiple=mode==='multi';
  const review=(indices,align=false)=>{
    if(!active())return close();
    set(indices.length?{indices,...inspect(indices.map(j=>pages[j]),usage,combine,align)}:null);
  };
  const select=i=>{
    if(!active())return close();
    const old=selected?.indices||[];
    const indices=!multiple?[i]:old.includes(i)?old.filter(j=>j!==i):[...old,i].sort((a,b)=>a-b);
    review(indices);
  };
  return html`<div class="le-form le-workbook">
    ${combine&&html`<${Seg} block label="匯入方式" value=${mode}
      options=${[{v:'single',label:'單張'},{v:'multi',label:'合併多張'}]}
      onChange=${next=>{if(next!==mode){change(next);set(null);}}}/>`}
    <p class="cz-dim">${multiple?'欄名相同的帳單可合併。':''}已略過隱藏的工作表、列和欄。</p>
    <div class="le-workbook-pages" role="group" aria-label="可見工作表">
      ${pages.map((page,i)=>html`<button type="button" key=${i} aria-pressed=${!!selected?.indices.includes(i)}
        onClick=${()=>select(i)}>
        <small>${i+1}</small><b translate="no">${page.name}</b>
        <${Icon} n=${selected?.indices.includes(i)?'check-circle':'table'}/>
      </button>`)}
    </div>
    <div aria-live="polite">
      ${selected?.error?html`
        <p role="alert">${selected.error}</p>
        ${selected.canAlign&&html`<${Btn} onClick=${()=>review(selected.indices,true)}>依欄名對齊</${Btn}>`}`:selected&&html`
        <b>${selected.summary}</b>
        ${selected.data?.alignment&&html`<${Alignment} data=${selected.data} indices=${selected.indices} pages=${pages}
          cancel=${()=>review(selected.indices)}/>`}
        ${selected.fields&&html`<p class="cz-dim le-workbook-fields" translate="no">${selected.fields}</p>`}`}
    </div>
    <footer><${Btn} kind="plain" onClick=${()=>close()}>取消</${Btn}><span class="sp"/>
      <${Btn} kind="primary" disabled=${!selected?.data} onClick=${()=>close(active()?selected?.data:null)}>
        ${usage?'預覽用量':'預覽帳單'}
      </${Btn}>
    </footer>
  </div>`;
}

export function chooseWorkbookPage(pages,active,{usage=false,combine}={}){
  if(!active())return;
  return sheet(({close})=>html`<${Picker} pages=${pages} usage=${usage} combine=${combine} active=${active} close=${close}/>`,
    {title:'選擇工作表',sub:'Excel · '+pages.length+' 張',icon:'table',size:'m',privateArea:'money'}).done;
}
