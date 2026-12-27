import {html,useState,useRef} from '../../core/lib.mjs';
import {usePane} from '../../core/router.mjs';
import {settings} from '../../core/settings.mjs';
import {widgets} from '../../core/registry.mjs';
import {Btn,Field,Select,Icon,Search,toast} from '../../core/ui.mjs';
import {layouts,currentLayout,saveLayout} from '../today/layout.mjs';
import {compareKey} from './questions.mjs';
import {tileModes} from './widget-catalog.mjs';
import {NativeCard} from './native-card.mjs';
import {Preview} from './widget-card.mjs';
import {shut} from './lock.mjs';

const short=w=>w.id.slice('ledger.'.length);
const complete=()=>[...widgets.values()].filter(w=>w.module==='ledger');
const preferred=w=>w.sizes.includes('m')?'m':w.sizes[0];
const skinOf=w=>settings.get('ledger.widgetModes',{})[short(w)]||'mint';
const titleForSize={s:'精簡',m:'標準',l:'詳細'};
function Editor({item,layout}){
  const pane=usePane(),saved=layout.items.find(x=>x.id===item.id);
  const [mode,style]=useState(()=>skinOf(item)),[size,choose]=useState(()=>item.sizes.includes(saved?.size)?saved.size:preferred(item));
  const dirty=!saved||mode!==skinOf(item)||size!==saved.size;
  function save(remove){
    if(shut())return;
    const key=short(item);
    if(!remove)settings.set('ledger.widgetModes',(prev={})=>({...prev,[key]:mode}));
    saveLayout(layout.id,l=>{
      const rows=l.items;
      const items=remove?rows.filter(x=>x.id!==item.id):
        rows.some(x=>x.id===item.id)?rows.map(x=>x.id===item.id?{...x,size}:x):[...rows,{id:item.id,size}];
      return {items};
    });
    toast(remove?'已從「'+layout.name+'」移除':'已儲存到「'+layout.name+'」',{action:{label:'回今日',run:()=>pane.go('#/today')}});
  }
  return html`<section class="le-card mc-edit">
    <header><h2>${item.title}</h2><small>${item.section||'起司錢包'}</small></header>
    <div class="mc-stage"><${Preview} id=${short(item)} skin=${mode} size=${size}/></div>
    <p>${item.desc}</p>
    <div class="mc-choices">
      <${Field} label="卡片樣式"><${Select} label="卡片樣式" options=${tileModes} value=${mode} onChange=${style}/></${Field}>
      <${Field} label="顯示內容"><${Select} label="顯示內容" options=${item.sizes.map(v=>({v,label:titleForSize[v]}))} value=${size} onChange=${choose}/></${Field}>
    </div>
    <small>樣式套用在所有佈局的同一張卡片。鎖定錢包或隱藏金額時，小組件會隱藏內容。</small>
    <div class="mc-actions">
      <${Btn} icon=${saved?'check':'plus'} kind="primary" disabled=${!dirty} onClick=${()=>save(false)}>${saved?'儲存變更':'加入今日'}</${Btn}>
      ${saved&&html`<${Btn} onClick=${()=>save(true)}>移除小組件</${Btn}>`}
    </div>
    ${item.report&&html`<${Btn} size="s" kind="plain" icon="chart-column" onClick=${()=>pane.go('#/ledger/library?template='+item.report)}>開啟報表</${Btn}>`}
  </section>`;
}
export function MoneyWidgets({seed}){
  const pane=usePane(),list=complete(),[key,set]=useState(seed||'daySpend'),[category,group]=useState(''),[q,filter]=useState('');
  const item=list.find(x=>short(x)===key)||list[0],top=useRef();
  const [lid,target]=useState(currentLayout().id),ls=layouts(),layout=ls.find(x=>x.id===lid)||currentLayout();
  const picked=new Set(layout.items.map(x=>x.id));
  const opts=[{v:'',label:'全部 '+list.length+' 張'},{v:'saved',label:'已加入 '+list.filter(w=>picked.has(w.id)).length+' 張'},
    ...[...new Set(list.map(w=>w.section||'常用'))].map(v=>({v,label:v}))];
  const matches=list.filter(w=>(!category||(category==='saved'?picked.has(w.id):category===(w.section||'常用')))&&
    compareKey(w.desc+w.title+(w.section||'')).includes(compareKey(q)));
  function select(w){
    set(short(w));if(pane.size==='narrow')top.current?.scrollIntoView({block:'start',behavior:'instant'});
  }
  return html`<div class="mc-hub" ref=${top}>
    <div class="le-main">
      <section class="le-card mc-config">
        <${Field} label="加入芝芝的今日佈局"><${Select} label="今日佈局" value=${layout.id} onChange=${target}
          options=${ls.map(x=>({v:x.id,label:x.name+(x.id===currentLayout().id?' · 目前':'')}))}/></${Field}>
        <${Btn} kind="plain" size="s" icon="house" onClick=${()=>pane.go('#/today')}>回今日</${Btn}>
      </section>
      <${Editor} key=${item.id+layout.id} layout=${layout} item=${item}/>
      <${NativeCard}/>
    </div>
    <div class="le-main">
      <section class="le-card mc-library">
        <header><h2>小組件庫</h2><${Select} label="小組件分類" size="s" value=${category} onChange=${group} options=${opts}/></header>
        <${Search} value=${q} onInput=${filter} placeholder="搜尋名稱或用途"/>
        <div class="mc-tiles">
          ${matches.map(w=>html`<button type="button" key=${w.id} aria-pressed=${w===item} onClick=${()=>select(w)}>
            <${Icon} n=${w.icon}/><span>${w.title}</span>${picked.has(w.id)&&html`<${Icon} n="check" aria-label="已加入"/>`}
          </button>`)}
          ${matches.length===0&&html`<small>找不到符合條件的小組件。</small>`}
        </div>
      </section>
    </div>
  </div>`;
}
