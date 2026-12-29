import {MonthAmount,useMonthGrid} from './month-amount.mjs';
import {checkedLabel} from './bank-model.mjs';
// 每日手帳和原始帳目分開存，改心得或換排版不會改金額，也不跟著共同帳本分享。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { today, addDays, startOfWeek, daysOf, WEEK, fmtDate } from '../../core/time.mjs';
import { isOn,titleOf } from '../../core/registry.mjs';
import { action } from './deferred.mjs';
import { RetryTool } from './linked-tool.mjs';
import {useGallery,maskPhoto,ReceiptPicture,receiptPhoto,useReceiptWriter} from './receipt-photo.mjs';
import { Btn, Icon, IconBtn, Img, Field, Area, Select, Seg, sheet, toast, pickFiles, download } from '../../core/ui.mjs';
import * as L from './data.mjs';
import { Entry } from './parts.mjs';
import { books } from './split.mjs';
import { shut, bookShut } from './lock.mjs';
import { openEntry } from './form.mjs';

import {useQuickFocus} from './capture-target.mjs';
import { Story, dayOf, lineOf, details } from './journal-lines.mjs';
import { PageDesign, StoryPage } from './paper-design.mjs';
import { layoutOf,paperOf } from './papers.mjs';

export function photoSheet(id, label='收據', allowed=()=>true) {
  if (L.veiled() || !allowed() || !id?.startsWith('blob_')) return;
  sheet(()=>L.veiled() || !allowed() ? null : html`<${Img} id=${id} alt=${label} class="le-full-image" />`, {title:label,icon:'image',size:'m'});
}

export function Photos({ ids, change,onLoad }) {
  const {live}=useReceiptWriter();
  const [busy,setBusy]=useState(false);
  const add=async()=>{
    const files=await pickFiles({accept:'image/*',multiple:true});
    if(!files.length||!live()||busy)return;
    if(files.length+ids.length>8)return toast('請選擇最多 '+(8-ids.length)+' 張照片。');
    setBusy(true);onLoad?.(true);
    try {
      const list=[];
      for(const file of files){
        if(!live())return;
        list.push(await receiptPhoto(file));
      }
      if(live())change([...ids,...list]);
    }catch(e){if(live())toast(e.message||'有照片讀不到，請換一張試試。',{tone:'warn'});}
    finally{if(live()){setBusy(false);onLoad?.(false);}}
  };
  if(L.veiled())return html`<p class="cz-dim">照片和憑證已隱藏。</p>`;
  return html`<div class="le-photos">${ids.map((id,i)=>html`<div key=${id}>
    <${ReceiptPicture} photo=${id} alt=${`照片 ${i+1}`} />
    <${IconBtn} size="s" label=${`移除照片 ${i+1}`} n="x" disabled=${busy} onClick=${()=>change(ids.filter(x=>x!==id))} />
    ${i>0 && html`<${IconBtn} size="s" label=${`照片 ${i+1} 往前移`} n="caret-left" disabled=${busy} onClick=${()=>{const a=ids.slice();a.splice(i,1);a.splice(i-1,0,id);change(a);}} />`}
    ${id instanceof Blob&&html`<button type="button" class="le-cover-data" disabled=${busy}
      onClick=${()=>maskPhoto(id,after=>change(ids.map((v,k)=>k===i?after:v)))}>遮住資料</button>`}
  </div>`)}
  ${ids.length<8 && html`<${Btn} icon="image" busy=${busy} onClick=${add}>加照片</${Btn}>`}</div>`;
}

function DiaryEditor({ date,bookId,close }) {
  const gallery=useGallery();
  const was=dayOf(date,bookId),[version]=useState(()=>was?.version);
  const [caption,set]=useState(was?.caption||''), [photos,images]=useState(was?.photos||[]), [style,look]=useState(layoutOf(was?.style).id);
  const [paper,tint]=useState(paperOf(was?.paper).id);
  if (!L.readable({bookId})) return null;
  const save=()=>gallery.store(photos,photos=>{
    if(!L.readable({bookId}))return false;
    if(version!==dayOf(date,bookId)?.version)throw Error('手帳已變更，請重新打開後再編輯。');
    checkedLabel(caption);
    const o={ title:`${date} 消費手帳`,date,bookId,caption:caption.trim(),photos,style,paper };
    if (was) store.update(was.id,o,{label:'修改消費手帳'});
    else store.create('moneyday',o,{label:'新增消費手帳'});
    close();toast('手帳存好了',{undo:true});
  });
  return html`<div class="le-form">
    <${Field} label="今天的故事"><${Area} rows=${4} value=${caption} onInput=${set} maxlength="2000" auto placeholder="留下一段回憶…" /></${Field}>
    <${Field} label="照片與票根" hint="最多 8 張，手帳只保留在自己的資料裡。"><${Photos} ids=${photos} change=${images} onLoad=${gallery.onLoad}/></${Field}>
    ${photos.length<8&&html`<div><${Btn} icon="paintbrush" onClick=${()=>import('./scrapbook.mjs').then(x=>x.openPaper(id=>images(old=>[...old,id].slice(0,8))))}>手寫與拼貼</${Btn}></div>`}
    <${PageDesign} date=${date} style=${style} change=${look} paper=${paper} tint=${tint}
      caption=${caption} photos=${photos}/>
    <footer>${was && html`<${Btn} kind="plain" icon="trash" onClick=${()=>{if(!L.readable(was)||version!==dayOf(date,bookId)?.version)return toast('手帳已變更，請重新打開。');if(was.stories?.length)store.update(was.id,{photos:[],caption:'',style:'list',paper:'oat'},{label:'移除手帳'});else store.remove(was.id,{label:'移除手帳'});close();toast('已移除當日手帳，交易和單筆心得保留',{undo:true});}}>移除手帳</${Btn}>`}<span class="sp"/>
      <${Btn} kind="primary" disabled=${gallery.busy||!photos.length&&!caption.trim()} onClick=${save}>儲存手帳</${Btn}></footer>
  </div>`;
}

// 切日期、切帳本、離開或上鎖後，不讓下載中的舊請求打開當時的手帳。
let copyJob, attempts = 0;
const copyNotes = action(() => {
  if (copyJob) return copyJob;
  const url = new URL('./handoff.mjs', import.meta.url);
  if (attempts) url.searchParams.set('retry', attempts);
  copyJob = import(url.href).catch(error => {
    attempts++;
    copyJob = null;
    throw error;
  });
  return copyJob;
}, 'dayNotes');

function Daily({ date, rows, book, calendar }) {
  useQuickFocus(calendar,date);
  const bookId=book?.id||null, page=dayOf(date,bookId), written=!!(page?.caption||page?.photos?.length), total=L.total(rows), [busy,set]=useState(false);
  const edit=()=>sheet(({close})=>html`<${DiaryEditor} date=${date} bookId=${bookId} close=${close}/>`,{title:fmtDate(date),icon:'notebook-pen'});
  const exportPage=async()=>{
    if (!L.readable({bookId})) return;
    set(true);
    try {
      const mask=L.veiled(), { journalPNG }=await import('./journal-png.mjs');
      const blob=await journalPNG({date,caption:page?.caption,photos:mask?[]:page?.photos,style:page?.style,paper:page?.paper,
        available:()=>L.readable({bookId})&&L.veiled()===mask&&dayOf(date,bookId)?.version===page?.version&&
          rows.every(e=>L.readable(store.get(e.id))&&store.get(e.id).version===e.version),
        rows:rows.map(e=>[L.nameOf(e),e.type==='move'?'轉帳':(e.type==='in'?'+':'−')+L.fmt(L.mine(e),e.currency),details(lineOf(page,e)),mask?[]:lineOf(page,e)?.photos]),
        summary:`我的支出  ${L.fmt(total.out)}${total.miss?'（缺匯率的交易未計入）':''}`});
      if (!L.readable({bookId}) || mask!==L.veiled() || rows.some(e=>!L.readable(e))) return;
      download(blob,`消費手帳-${date}.png`);
    } catch(e){ toast(e.message||'無法產生手帳圖片',{tone:'bad'}); }
    finally { set(false); }
  };
  return html`<section class=${'le-card le-jday is-'+layoutOf(page?.style).id}>
    <header><h2>${fmtDate(date)}</h2><b>${L.fmt(total.out)}</b></header>
    ${book && html`<p class="cz-dim">合計只算自己分到的，明細顯示整筆。</p>`}
    ${total.miss>0 && html`<p class="cz-dim">有 ${total.miss} 筆外幣還沒設匯率，沒有算進來</p>`}
    <div class="le-acts">
      ${book?.role!=='view' && html`<${Btn} kind="primary" icon="plus" onClick=${()=>openEntry({date,bookId})}>補登交易</${Btn}>`}
      <${Btn} icon="notebook-pen" disabled=${L.veiled()} onClick=${edit}>${written?'修改手帳':'寫手帳'}</${Btn}>
      ${!L.veiled()&&(!book||book.solo)&&(written||rows.length>0)&&(isOn('notes')
        ? html`<${Btn} kind="plain" size="s" icon="copy" onClick=${e=>copyNotes(date,rows,page,e.currentTarget)}>複製到筆記</${Btn}>`
        : html`<${RetryTool} id="notes" name="筆記"/>`)}
      ${(page||rows.length>0) && html`<${IconBtn} label="匯出手帳長圖" n="download" disabled=${busy} onClick=${exportPage}/>`}
    </div>
    ${written&&html`<${StoryPage} date=${date} page=${L.veiled()?{...page,photos:[]}:page} show=${id=>photoSheet(id,'手帳照片',()=>L.readable(page))}/>`}
    ${!rows.length && html`<p class="cz-dim">這一天還沒有交易。</p>`}
    ${rows.map(e=>html`<div key=${e.id}><div class="le-jrow">
      <${Entry} e=${e} book=${book}/>
      ${e.receipt && !L.veiled() && html`<${IconBtn} label=${`查看${L.nameOf(e)}收據`} n="image" onClick=${()=>photoSheet(e.receipt,'收據',()=>L.readable(e))}/>`}
    </div>
    <${Story} e=${e} page=${page} bookId=${bookId} Photos=${Photos} photoSheet=${photoSheet}/>
    </div>`)}
  </section>`;
}

export function Journal({ m, query, at, calendar }) {
  const ref=useMonthGrid();
  const pane=usePane(), all=books(), book=all.find(b=>b.id===query.book), [from,to]=L.monthSpan(m);
  if (query.book && (!book || bookShut(book))) return html`<p>找不到這本帳，或是帳本已上鎖。</p><${Btn} onClick=${()=>pane.go('#/ledger/books')}>查看帳本</${Btn}>`;
  const w=settings.get('week.first',1), dates=daysOf(startOfWeek(from,w),addDays(startOfWeek(to,w),6));
  const list=L.pick({from,to,book:book?.id}), by=new Map(L.byDay(list)), T=today();
  const marked=new Set(store.where('moneyday',d=>L.readable(d)&&(d.bookId||null)===(book?.id||null)).map(d=>d.date));
  const fallback=T>=from&&T<=to?T:list[0]?.date||from;
  const date=dates.includes(query.day)&&query.day>=from&&query.day<=to?query.day:fallback;
  const heat=new Map([...by].map(([day,l])=>[day,Math.max(0,L.total(l).out)]));
  const max=L.veiled()?0:Math.max(0,...heat.values());
  const jump=(day,bookId=book?.id)=>pane.go(at('journal',{day,book:bookId}),{replace:true});
  return html`<div class="le-journal">
    <section class="le-card le-month">
      <header><h2>消費日曆</h2>${all.length>0 && html`<${Select} label="帳本" size="s" value=${book?.id||''} onChange=${v=>jump(date,v)} options=${[{v:'',label:'我的收支'},...all.filter(b=>!bookShut(b)).map(b=>({v:b.id,label:titleOf(b)}))]} />`}</header>
      <div ref=${ref} class="le-month-grid" role="group" aria-label="消費日曆">
        ${Array.from({length:7},(_,i)=>html`<span key=${i}>${WEEK[(w+i)%7]}</span>`)}
        ${dates.map(d=>{
          if (d<from||d>to) return html`<i key=${d}/>`;
          const rows=by.get(d)||[], t=L.total(rows), caption=rows.length?(t.miss&&t.miss===rows.length?'缺匯率':L.fmt(t.out)):'—';
          return html`<button type="button" key=${d} aria-pressed=${d===date}
            style=${max>0&&heat.get(d)>0?{'--intensity':Math.round(6+Math.sqrt(heat.get(d)/max)*23)+'%'}:null} aria-current=${d===T?'date':undefined}
            aria-label=${`${fmtDate(d)}，支出 ${caption}${marked.has(d)?'，有手帳':''}`} onClick=${()=>jump(d)}>
            <span>${+d.slice(8)}${marked.has(d)&&html`<${Icon} n="pen" />`}</span><${MonthAmount} text=${caption} count=${rows.length}/>
          </button>`;
        })}
      </div>
      ${max>0&&html`<div class="le-heat" aria-label="每日支出熱度"><span>支出少</span><i></i><span>多</span></div>`}
      <div class="le-acts"><${Btn} icon="map" kind="plain" size="s" onClick=${()=>pane.go(at('map',{book:book?.id}))}>消費地圖</${Btn}></div>
      <p class="cz-dim">${fmtDate(from)} – ${fmtDate(to)} · ${L.base()} · 我的支出 ${L.fmt(L.total(list).out)}</p>
    </section>
    <${Daily} calendar=${calendar} key=${date+(book?.id||'')} date=${date} rows=${by.get(date)||[]} book=${book}/>
  </div>`;
}
