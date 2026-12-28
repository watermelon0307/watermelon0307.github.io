import {html,useLayoutEffect,useState} from '../../core/lib.mjs';
import {Btn,Icon,Seg,sheet} from '../../core/ui.mjs';
import {safeName} from './workbook.mjs';

// 工作表名稱只供當下預覽，不寫入帳本。
function inspect(pages,usage,combine){
  try{
    const data=pages.length>1?combine(pages):pages[0].read();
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
    return {error:/^(合併前|欄位名稱或順序|欄位超過|請保留日期|用量檔過大)/.test(e.message)?e.message:'無法讀取這張工作表，請核對欄位或改選其他工作表。'};
  }
}

function Picker({pages,usage,combine,active,close}){
  const [mode,change]=useState('single'),[selected,set]=useState(null);
  const valid=active();
  useLayoutEffect(()=>{if(!valid)close();},[valid]);
  if(!valid)return null;
  const multiple=mode==='multi';
  const select=i=>{
    if(!active())return close();
    const old=selected?.indices||[];
    const indices=!multiple?[i]:old.includes(i)?old.filter(j=>j!==i):[...old,i].sort((a,b)=>a-b);
    set(indices.length?{indices,...inspect(indices.map(j=>pages[j]),usage,combine)}:null);
  };
  return html`<div class="le-form le-workbook">
    ${combine&&html`<${Seg} block label="匯入方式" value=${mode}
      options=${[{v:'single',label:'單張'},{v:'multi',label:'合併多張'}]}
      onChange=${next=>{if(next!==mode){change(next);set(null);}}}/>`}
    <p class="cz-dim">${multiple?'只合併同格式帳單。':''}已略過隱藏的工作表、列和欄。</p>
    <div class="le-workbook-pages" role="group" aria-label="可見工作表">
      ${pages.map((page,i)=>html`<button type="button" key=${i} aria-pressed=${!!selected?.indices.includes(i)}
        onClick=${()=>select(i)}>
        <small>${i+1}</small><b translate="no">${page.name}</b>
        <${Icon} n=${selected?.indices.includes(i)?'check-circle':'table'}/>
      </button>`)}
    </div>
    <div aria-live="polite">
      ${selected?.error?html`<p role="alert">${selected.error}</p>`:selected&&html`
        <b>${selected.summary}</b>
        ${selected.fields&&html`<p class="cz-dim" translate="no">${selected.fields}</p>`}`}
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
