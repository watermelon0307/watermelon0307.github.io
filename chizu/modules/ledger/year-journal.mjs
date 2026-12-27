// 年度手帳只用個人視圖可見的交易與主動放進手帳的照片，收據不會自動成為封面。
import { html,useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn,IconBtn, Img, download, toast } from '../../core/ui.mjs';
import { shut } from './lock.mjs';
import { lineOf,details } from './journal-lines.mjs';
import * as L from './data.mjs';

function highlights(r){
  const days=store.where('moneyday',d=>!d.bookId&&d.date>=r.from&&d.date<=r.to&&L.readable(d));
  const pages=new Map(days.map(d=>[d.date,d]));
  return r.months.flatMap(({k,label})=>{
    const list=r.list.filter(e=>e.type!=='move'&&e.date.startsWith(k));
    if(!list.length)return [];
    const seen=list.map(e=>{
      const day=pages.get(e.date), story=lineOf(day,e), photo=story?.photos?.[0]||day?.photos?.[0];
      const text=details(story)||day?.caption||'';
      return {e,day,photo,text,score:(photo?4:0)+(text?2:0)+(e.type==='out'&&!e.fixId?1:0)};
    }).sort((a,b)=>b.score-a.score||a.e.date.localeCompare(b.e.date))[0];
    const total=L.total(list), cat=L.byCat(list)[0]?.cat.name;
    return [{...seen,k,label,total,cat,count:list.length,days:new Set(list.map(e=>e.date)).size}];
  });
}
export function YearJournal({r}){
  const [busy,set]=useState(false),pane=usePane(),months=highlights(r);
  if(!months.length||shut())return null;
  const exportYear=async()=>{
    if(L.veiled())return;
    set(true);
    try{
      const {journalPNG}=await import('./journal-png.mjs');
      const rows=months.map(x=>[x.label+' · '+L.nameOf(x.e),L.fmt(x.total.out),x.text.slice(0,120),x.photo?[x.photo]:[]]);
      const available=()=>!L.veiled()&&r.list.every(e=>L.readable(store.get(e.id))&&store.peek(e.id)?.version===e.version)&&
        months.every(x=>!x.day||x.day.version===store.peek(x.day.id)?.version);
      const data=await journalPNG({heading:r.y+' 年的消費手帳',available,rows,caption:months.length+' 個月 · '+months.reduce((n,x)=>n+x.days,0)+' 天有收支',
        summary:'全年支出  '+L.fmt(r.t.out)+(r.t.miss?'（未計入缺匯率的交易）':'')});
      if(!available())return;
      download(data,'年度消費手帳-'+r.y+'.png');
    }catch(e){toast(e.message||'無法匯出這一年的手帳。',{tone:'warn'});}
    finally{set(false);}
  };
  return html`<section class="le-card le-year-journal"><header>
    <h2>年度消費回憶</h2>
    ${!L.veiled()&&html`<${IconBtn} n="download" label="匯出年度手帳" disabled=${busy} onClick=${exportYear}/>`}
  </header>
    ${!L.veiled()&&html`<div class="le-acts"><${Btn} icon="book-open" size="s" onClick=${()=>import('./magazine.mjs').then(m=>m.openMagazine(r))}>年度消費雜誌</${Btn}></div>`}
    <div class="le-highlights">
      ${months.map(({k,label,photo,e,text,days,count,total,cat})=>html`<button type="button" key=${k} onClick=${()=>pane.go('#/ledger/journal?day='+e.date)}>
        <div class="le-year-pic">${photo&&!L.veiled()?html`<${Img} id=${photo} alt=""/>`:html`<span>${k.slice(-2)}</span>`}<small>${label}</small></div>
        <strong>${L.nameOf(e)}</strong><p>${text||days+' 天 · '+count+' 筆收支'+(cat?' · '+cat+'支出最多':'')}</p>
        <span>支出 ${L.fmt(total.out)}${total.miss?' · 缺匯率':''}</span>
      </button>`)}
    </div>
  </section>`;
}
