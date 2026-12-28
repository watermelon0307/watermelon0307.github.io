// 翻頁只改畫面筆數，篩選與加總始終針對同一份完整結果。
import {html,useLayoutEffect,useRef,useState} from '../../core/lib.mjs';
import {fmtDate,today} from '../../core/time.mjs';
import {IconBtn,Icon} from '../../core/ui.mjs';
import {Entry} from './parts.mjs';
import {byDay,total,fmt,accountDay,veiled} from './data.mjs';
import {hitField} from './text-filter.mjs';

function Pager({page,list,onPage,anchor,size,account}){
  const count=Math.ceil(list.length/size);
  if(count<2)return null;
  const range=i=>`${i*size+1}–${Math.min((i+1)*size,list.length)}`;
  return html`<div class="le-pager" role="group" aria-label="帳單分頁" ref=${anchor}>
    <${IconBtn} n="caret-left" label="上一頁" disabled=${page<=0} onClick=${()=>onPage(page-1)}/>
    <label>
      <span aria-live="polite">${range(page)} / ${list.length}</span><${Icon} n="caret-down"/>
      <select aria-label="跳至帳單範圍" value=${page} onChange=${e=>onPage(+e.currentTarget.value)}>
        ${Array.from({length:count},(_,i)=>html`<option key=${i} value=${i}>${range(i)} · ${accountDay(list[i*size],account)}</option>`)}
      </select>
    </label>
    <${IconBtn} n="caret-right" label="下一頁" disabled=${page>=count-1} onClick=${()=>onPage(page+1)}/>
  </div>`;
}

export function RecordPages({list,show,size=60,bottom=true,reveal,account}){
  const [current,set]=useState(0),start=useRef(),jump=useRef(false);
  const page=Math.min(current,Math.max(0,Math.ceil(list.length/size)-1));
  const from=page*size,rows=list.slice(from,from+size);
  useLayoutEffect(()=>{
    if(page!==current)set(page);
    if(!jump.current)return;
    jump.current=false;
    start.current?.querySelector('select')?.focus({preventScroll:true});
    start.current?.scrollIntoView({block:'start'});
  },[page,current]);
  const onPage=i=>{if(i!==page){jump.current=true;set(i);}};
  // 批次編輯新增一列時，直接翻到該列。之後使用者仍能自由切換頁面。
  useLayoutEffect(()=>{
    if(reveal&&Number.isInteger(reveal.index)&&reveal.index>=0&&reveal.index<list.length)
      set(Math.floor(reveal.index/size));
  },[reveal]);
  if(!list.length)return null;
  if(list.length<=size)return show(rows,from);
  return html`<${Pager} account=${account} page=${page} list=${list} anchor=${start} size=${size} onPage=${onPage}/>
    ${show(rows,from)}
    ${bottom&&html`<${Pager} account=${account} page=${page} list=${list} size=${size} onPage=${onPage}/>`}`;
}

export function EntryPages({list,search='',account}){
  const year=search&&today().slice(0,4), hit=search&&!veiled()&&hitField(search);
  const detail=e=>{
    if(!hit)return '';
    const fields=[e.shop,...(e.tags||[]).map(x=>'#'+x),...(e.items||[]).map(x=>x.name),...(e.categoryPath||[]),e.note];
    return [...new Set(fields.filter(x=>x&&x!==e.title&&hit(x)))].slice(0,3).join('・');
  };
  const entries=items=>html`<div>${items.map(e=>html`<${Entry} key=${e.id} e=${e} account=${account}
    day=${!!search} year=${search&&e.date.slice(0,4)!==year} detail=${detail(e)}/>`)}</div>`;
  // 一日若跨頁，日小計不會因為切頁而變成部分金額。
  const sums=search?null:new Map(byDay(list,account));
  const show=rows=>{
    if(search)return html`<section class="le-day">${entries(rows)}</section>`;
    return byDay(rows,account).map(([date,shown])=>{
      const group=sums.get(date),t=total(group),partial=group.length!==shown.length;
      const text=[t.in&&'+'+fmt(t.in),t.out&&fmt(t.out)].filter(Boolean).join('　');
      return html`<section class="le-day" key=${date}>
        <header><h2>${date===today()?'今天':fmtDate(date)}</h2><span class="sp"/>
          <span>${partial&&text&&html`<span>當日合計 </span>`}${text}</span></header>
        ${entries(shown)}
      </section>`;
    });
  };
  return html`<${RecordPages} account=${account} list=${list} show=${show}/>`;
}
