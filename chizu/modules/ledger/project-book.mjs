// 專案收支另開一本。以前標在個人收支上的代付仍會影響原帳戶，不把它當成專案帳本的交易。
import {store} from '../../core/store.mjs';
import {shortId} from '../../core/id.mjs';
import {titleOf} from '../../core/registry.mjs';
import {bookShut,shut} from './lock.mjs';
import {costs,revenues} from './profit.mjs';
import * as L from './data.mjs';

export const assignedBook=id=>id&&store.all('lbook',{archived:false}).find(b=>b.financeProject===id);
export function startBook(id) {
  const project=store.get(id), old=assignedBook(id);
  if(shut()||bookShut(old)||project?.kind!=='project'||project.deletedAt||project.archived)
    throw Error('專案已移除或帳本已上鎖');
  if(old)return old;
  const me=shortId(6);
  return store.create('lbook',{financeProject:id,title:(titleOf(project).slice(0,16)+' · 專案'),
    solo:true,count:false,mark:'code',cycle:'month',tint:'cheese',currency:L.base(),
    me,members:[{name:'我',id:me}]},{label:'開獨立專案帳本'});
}

export function projectEntries({id,from,to,personal=false}={}) {
  const bookIds=new Set(store.all('lbook',{archived:false}).filter(b=>b.financeProject&&(!id||b.financeProject===id)&&L.readable(b)).map(b=>b.id));
  const date=e=>(!from||e.date>=from)&&(!to||e.date<=to)&&e.type!=='move'&&!L.isPoint(e.currency);
  if(personal)return L.pick({project:id,from,to}).filter(e=>e.projectId&&date(e));
  return store.where('expense',e=>bookIds.has(e.bookId)&&L.readable(e)&&date(e),{archived:false}).sort(L.byNew);
}

// 這份報表只放當下選擇的帳本及月份。一般收支活頁簿會帶入其他帳戶、固定費用，因此分開產生。
export function projectTable(rows) {
  const headings=['日期','專案','名稱','類型','項目','功能','會員方案','模型','輸入 Token','輸出 Token','快取 Token','虹幣','原幣','原金額',L.base()+' 收入',L.base()+' 成本'];
  return [headings,...rows.map(e=>{
    const c=attributes(e),n=L.inBase(e),income=e.type==='in'&&!e.refundOf;
    return [e.date,store.get(e.projectId)?.title||'已封存專案',L.nameOf(e),
      income?'收入':e.refundOf?'成本退回':'成本',c.label,c.feature||'',c.tier||'',c.model||'',
      ...['input','output','cache','coins'].map(k=>e.refundOf?'':c[k]??''),
      e.currency,e.amount,income?n??'':'',income||n==null?'':e.refundOf?-n:n];
  })];
}
export function attributes(e) {
  const linked=e.refundOf&&store.get(e.refundOf);
  const src=linked?.kind==='expense'&&linked.bookId===e.bookId&&L.readable(linked)?linked:e;
  const income=src.type==='in'&&!src.refundOf, c=src.cost||{};
  return {...c,label:(income?revenues:costs).find(x=>x.v===c.costKind)?.label||(income?'其他收入':'其他成本')};
}

export async function exportProject({id,from,to,personal},xlsx=false) {
  const [{download},{toDelimited},excel]=await Promise.all([import('../../core/ui.mjs'),import('../../calc/delimited.mjs'),
    xlsx?Promise.all([import('../../calc/book.mjs'),import('../../calc/xlsx.mjs')]):null]);
  if(shut()||L.veiled()||!personal&&id&&bookShut(assignedBook(id)))throw Error('請先解鎖帳本並顯示金額');
  const rows=projectEntries({id,from,to,personal});
  if(!rows.length)throw Error('這段時間沒有明細');
  const cells=projectTable(rows), totals=L.total(rows);
  const name=(personal?'個人代付':'專案損益')+'_'+from+'_'+to;
  if(!xlsx)return download('\uFEFF'+toDelimited(cells,',',{guard:true}),name+'.csv','text/csv;charset=utf-8');
  const [{Book},{toXLSX}]=excel;
  const safe=x=>typeof x==='string'&&/^[\s]*[=+\-@']/.test(x)?"'"+x:x;
  const doc=new Book({sheets:[
    {name:'收支',cells:[['期間','本位幣','收入','成本','未稅損益','缺匯率筆數'],[from+' – '+to,L.base(),totals.in,totals.out,totals.net,totals.miss]],widths:{A:185}},
    {name:'專案明細',cells:cells.map(r=>r.map(safe)),widths:{A:105,B:155,C:160,E:135},freeze:{rows:1}}
  ]});
  download(new Blob([toXLSX(doc)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),name+'.xlsx');
}
