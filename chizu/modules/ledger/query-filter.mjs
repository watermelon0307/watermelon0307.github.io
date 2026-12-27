import {html,useState} from '../../core/lib.mjs';
import {Btn,DateField,Field,Input,Select,Toggle,sheet} from '../../core/ui.mjs';
import {me} from '../../core/account.mjs';
import {choices,types,validateQuery} from './query-model.mjs';
import {groupLabels} from './reports.mjs';
import {homePrice} from './short-price.mjs';
import * as L from './data.mjs';

const options=items=>items.map(({id,title})=>({v:id,label:title}));
function Editor({result,apply,close,owner}){
  const [from,to]=L.monthSpan(L.monthKey());
  const blank={from,to,book:'',account:'',category:'',type:'',min:'',max:'',word:'',shop:'',tag:''};
  const [f,set]=useState(result?.filter||blank),[dimension,group]=useState(result?.dimension||'category');
  const [issue,warn]=useState('');
  if(L.veiled()||me.value.id!==owner)return null;
  const src=choices(),update=patch=>{set(old=>({...old,...patch}));warn('');};
  const save=e=>{
    e.preventDefault();
    if(L.veiled()||me.peek().id!==owner)return;
    try{apply(validateQuery(f),dimension);close();}
    catch(error){warn(error.message);}
  };
  const pick=(name,key,items)=>html`<${Field} row label=${name}>
    <${Select} label=${name} options=${items} value=${f[key]} onChange=${v=>update({[key]:v})}/>
  </${Field}>`;
  const word=(name,k,placeholder)=>html`<${Field} label=${name}>
    <${Input} aria-label=${name} value=${f[k]||''} onInput=${v=>update({[k]:v})} maxlength="180" placeholder=${placeholder}/>
  </${Field}>`;
  const limit=(key,label,sign)=>html`<${Field} label=${label}><div class="le-query-bound">
    <${Select} label=${label+'比較方式'} value=${f[key+'Open']?'open':'closed'}
      options=${[{v:'closed',label:sign[0]},{v:'open',label:sign[1]}]}
      onChange=${v=>update({[key+'Open']:v==='open'})}/>
    <${Input} aria-label=${label} inputmode="decimal" placeholder="不限" maxlength="18"
      value=${f[key]??''} onInput=${v=>update({[key]:v.normalize('NFKC').trim()})}/>
  </div></${Field}>`;
  return html`<form class="le-form le-query-form" onSubmit=${save}>
    <${Field} row label="全部日期"><${Toggle} label="全部日期" on=${!f.from}
      onChange=${v=>update(v?{from:null,to:null}:{from,to})}/></${Field}>
    ${f.from&&html`<div class="le-interval-days">${[['from','開始日'],['to','結束日']].map(([k,name])=>html`
      <${Field} label=${name}><${DateField} clear=${false} label=${name} value=${f[k]}
        onChange=${v=>update({[k]:v})}/></${Field}>`)}</div>`}
    ${pick('帳本','book',[{v:'',label:'計入個人收支'},...options(src.books)])}
    ${pick('帳戶','account',[{v:'',label:'全部帳戶'},...options(src.accounts)])}
    ${pick('類型','type',types)}
    ${pick('分類','category',[{v:'',label:'全部分類'},...options(src.cats)])}
    <${Field} row label="統計方式"><${Select} label="統計方式" value=${dimension}
      options=${Object.entries(groupLabels).map(([v,label])=>({v,label}))} onChange=${group}/></${Field}>
    <div class="le-query-limits">${limit('min','單筆下限','≥>')}${limit('max','單筆上限','≤<')}</div>
    <small class="cz-dim">${L.base()} · 依換算後的個人份額篩選。例如 ≥ ${homePrice(100)} 含 ${homePrice(100)}。</small>
    <div class="le-query-limits">${word('商家','shop','店名包含…')}${word('標籤','tag','完整標籤')}</div>
    ${word('關鍵字','word','交易、品項、備註')}
    <footer>
      ${issue&&html`<p role="alert" class="le-warn">${issue}</p>`}
      <${Btn} type="button" kind="plain" onClick=${()=>{set(blank);warn('');group('category');}}>重設條件</${Btn}>
      <span class="sp"/><${Btn} type="submit" kind="primary">套用條件</${Btn}>
    </footer>
  </form>`;
}
export function editFilter(result,apply){
  const owner=me.peek().id;
  return sheet(({close})=>html`<${Editor} result=${result} close=${close} owner=${owner} apply=${apply}/>`,
    {title:'自訂報表',cls:'le-query-sheet',privateArea:'money',size:'m',icon:'sliders-horizontal'});
}
