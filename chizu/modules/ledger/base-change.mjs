// 只顯示本機換算，不向外部服務查價。先核對再改主要幣別。
import {html,useState} from '../../core/lib.mjs';
import {me} from '../../core/account.mjs';
import {Field,Input,Btn,Icon,sheet,toast} from '../../core/ui.mjs';
import {homePrice} from './short-price.mjs';
import {parseRate} from './calc.mjs';
import * as L from './data.mjs';

const label=o=>o.kind==='budget'?(o.cat==='all'?'月度預算':L.catOf(o.cat).name):o.title;
const number=(v,unit)=>v.map(n=>homePrice(n,unit,false,true)).join(' / ');

function Convert({was,next,owner,close}){
  const [amount,set]=useState(()=>String(L.rateFor(next)||''));
  const [result,show]=useState(null),[error,warn]=useState(''),[count,limit]=useState(8);
  const edit=v=>{set(v);show(null);warn('');};
  if(L.veiled()||me.value!==owner||was!==L.base())return html`<p role="alert">主要幣別或權限已變更，請重新開啟。</p>`;
  const apply=e=>{
    e.preventDefault();
    try{
      const n=parseRate(amount);
      if(!result){show(L.previewBase(next,n));limit(8);warn('');return;}
      L.changeBase(next,n,result);
      close();
      toast('已變更主要幣別');
    }catch(err){show(null);warn(err.message);}
  };
  return html`<form class="le-form le-base-change" onSubmit=${apply}>
    <div class="le-rate-pair">
      <b>${was}</b><${Icon} n="arrow-right"/><b>${next}</b>
    </div>
    <${Field} label=${`1 ${next} = ? ${was}`} hint="輸入你要採用的匯率，不會連線銀行。">
      <${Input} inputmode="decimal" placeholder="0" maxlength="24" aria-label="換算匯率" value=${amount} onInput=${edit}/>
    </${Field}>
    ${error&&html`<p class="le-warn" role="alert">${error}</p>`}
    ${!result?html`<p class="cz-dim">帳戶和交易保留原幣。預算與存錢目標會按這次確認的匯率顯示。</p>`:
      html`<section class="le-plan-prices" aria-live="polite">
        <p>1 ${next} = ${amount} ${was}</p>
        ${result.rows.length>0&&html`<h3>預算與目標</h3>
          <ul>${result.rows.slice(0,count).map(({o,before,after})=>html`<li key=${o.id}>
            <strong translate="no">${label(o)}</strong>
            <small>${was} · ${number(before,was)}</small>
            <b>${next} · ${number(after,next)}</b>
          </li>`)}</ul>
          ${count<result.rows.length&&html`<${Btn} size="s" onClick=${()=>limit(count+8)}>繼續查看</${Btn}>`}
        `}
        <p class="cz-dim">原幣紀錄不變。存錢罐顯示已存金額與目標，之後新增的金額用新幣別記錄。</p>
        <p class="cz-dim">使用金額條件的財務規則需要重新核對。</p>
      </section>`}
    <footer><${Btn} onClick=${()=>close()}>取消</${Btn}><span class="sp"/>
      <${Btn} type="submit" kind="primary" disabled=${!amount.trim()}>${result?'確認切換':'預覽換算'}</${Btn}>
    </footer>
  </form>`;
}

export function selectBase(next){
  const was=L.base(),owner=me.peek();
  if(was===next)return;
  if(L.veiled())return toast('請先顯示金額，再切換主要幣別。');
  if(!L.needBaseRate()){L.changeBase(next);return;}
  return sheet(({close})=>html`<${Convert} was=${was} next=${next} owner=${owner} close=${close}/>`,
    {size:'s',icon:'coins',title:'切換主要幣別'}).done;
}
