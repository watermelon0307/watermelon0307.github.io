import {receiptsOf,findVouchers,ticketLines,hasVoucher} from './voucher-model.mjs';
import {namedRange} from './phrase.mjs';
import {infer,findRows,choices} from './query-model.mjs';
import {financeAnswer,supports} from './finance-answers.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { today, startOfWeek, addMonths, addDays } from '../../core/time.mjs';
import { kindOff } from '../../core/privacy.mjs';
import {toolAllows,canUseTotals} from './ai-access.mjs';
import {assignedBook,projectEntries} from './project-book.mjs';
import { envelopes,envelopeOf } from './allocation.mjs';
import * as L from './data.mjs';
import * as P from './possessions.mjs';
import * as Due from './due-data.mjs';
import { bookTotals } from './bookprefs.mjs';
import { books } from './split.mjs';
import { bookShut,shut } from './lock.mjs';
import { question, duplicates, unusual } from './questions.mjs';
import {queryKey} from './query-language.mjs';

export const groupLabels = {category:'分類',shop:'商家',account:'支付帳戶',month:'月份',week:'週起始日',date:'日期'};
export function periodOf(q, T=today()) {
  const m=L.monthKey(T), w=startOfWeek(T,settings.get('week.first',1)), y=String(q.year>=1000?q.year:+T.slice(0,4)-(q.period==='lastYear'||q.period==='specified'&&/去年/.test(q.clause)?1:0));
  switch(q.period){
    case 'upcoming':return [T,addDays(T,29)];
    case 'sevenDays':return [addDays(T,-6),T];
    case 'thirtyDays':return [addDays(T,-29),T];
    case 'halfYear':return [L.monthSpan(L.stepMonth(m,-5))[0],T];
    case 'today':return [T,T];
    case 'yesterday':return [addDays(T,-1),addDays(T,-1)];
    case 'week':return [w,addDays(w,6)];
    case 'lastWeek':return [addDays(w,-7),addDays(w,-1)];
    case 'last':return L.monthSpan(L.stepMonth(m,-1));
    case 'next':return L.monthSpan(L.stepMonth(m,1));
    case 'specified':return L.monthSpan(y+'-'+String(q.month).padStart(2,'0'));
    case 'rolling':return [addDays(addMonths(T,-12),1),T];
    case 'year':case 'lastYear':return [y+'-01-01',y+'-12-31'];
    case 'all':return [null,null];
    default:return L.monthSpan(m);
  }
}
const labels={
  category:e=>L.catOf(e.category,e.refundOf?'out':e.type).name,
  shop:e=>e.shop||'未填店家',account:e=>L.accOf(e.account)?.title||'未指定帳戶',
  month:e=>L.monthKey(e.date),week:e=>startOfWeek(e.date,settings.get('week.first',1)),date:e=>e.date
};
export function reportGroups(rows,dimension='category') {
  const groups=new Map();
  const group=Object.hasOwn(labels,dimension)?labels[dimension]:labels.category;
  for(const e of rows) {
    if(e.type==='move')continue;
    const k=group(e);
    if(!groups.has(k))groups.set(k,[]);
    groups.get(k).push(e);
  }
  const list=[...groups].map(([title,l])=>({title,...L.total(l)}));
  return list.sort((a,b)=>['date','week','month'].includes(dimension)?b.title.localeCompare(a.title):b.out-a.out||b.in-a.in);
}

const matches=(text,k)=>queryKey(text).includes(queryKey(k));
const has=(e,k)=>[e.title,e.shop,e.note,e.cost?.model,labels.category(e),...(e.categoryPath||[]),...(e.tags||[]),...(e.items||[]).map(x=>x.name)].some(x=>matches(x,k));
const missing=(n)=>n?` · ${n} 筆缺匯率，未計入`:'';
const amounts=t=>`支出 ${L.fmt(t.out)} · 收入 ${L.fmt(t.in)} · 結餘 ${L.fmt(t.net)}${missing(t.miss)}`;
const expenseKinds=['expense','lbook'];
export function report(input,{project,dimension,ai=false,filter}={}) {
  if (shut()) throw Error('起司錢包已上鎖');
  const q=question(filter?'自訂報表':input), {text,intent,keyword}=q;
  let [from,to]=periodOf(q);
  if(filter)[from,to]=[filter.from,filter.to];
  else if(['spend','year','receipt','edit','project','price','watch','usage','duplicate','unusual','subscription'].includes(intent)){
    try{[from,to]=namedRange(q.clause,today())||[from,to];}
    catch(e){return {intent,from,to,range:'請核對日期',heading:e.message,rows:[],links:[],invalid:true};}
  }
  const range=from?from===to?from:`${from} – ${to}`:'全部紀錄';
  const type=Object.hasOwn(labels,dimension)?dimension:q.dimension, base={intent,from,to,range,dimension:type,rows:[],links:[]};
  if(supports(intent))return financeAnswer(q,base,ai);
  const subject=text.match(/「([^」]+)」/)?.[1].trim();
  const permitted=o=>!ai||toolAllows(o);
  const show=rows=>rows.filter(permitted);
  if (intent==='claim') {
    const links=Due.claims().filter(permitted).map(e=>({e,c:Due.claimOf(e)})).filter(({c})=>!/未|待|沒/.test(text)||c.left>0)
      .map(({e,c})=>({title:L.nameOf(e),sub:c.stage,value:'待收 '+L.fmt(c.left,e.currency),open:'#/ledger/dues?t=claims'}));
    return {...base,links,range:'目前',heading:`${links.length} 筆報銷紀錄`,open:'#/ledger/dues?t=claims'};
  }
  if (intent==='due') {
    const links=(ai&&kindOff('expense')?[]:Due.loans()).filter(a=>permitted(a)&&!a.hide&&(!ai||L.pick({account:a.id}).every(permitted))).map(a=>({a,n:L.balance(a)}))
      .filter(({n})=>/借入|應付|我欠/.test(text)?n<0:/借出|應收|誰欠/.test(text)?n>0:n!==0)
      .map(({a,n})=>({title:a.title,sub:n>0?'應收':'應付',value:L.fmt(Math.abs(n),a.currency),open:'#/ledger/acc/'+a.id}));
    return {...base,links,range:'目前',heading:`${links.length} 筆未結清款項`,open:'#/ledger/dues'};
  }
  if (intent==='subscription') {
    const links=L.ahead(from||today(),to||addMonths(today(),12)).filter(({sub:s})=>permitted(s)&&s.type==='out'&&L.asOf(s)==='sub'&&(!subject||matches(L.nameOf(s),subject)))
      .map(({sub:s,date})=>({id:s.id,title:L.nameOf(s),sub:date,value:L.fmt(L.myPart(s,L.expectedAmount(s,date)),s.currency),open:'#/ledger/'+s.id}));
    return {...base,links,heading:`${links.length} 筆訂閱預計扣款`,open:'#/ledger/fixed?t=sub'};
  }
  if(intent==='fund'){
    const funds=L.funds().filter(f=>permitted(f)&&(!subject||matches(f.title,subject)));
    const named=funds.filter(x=>{
      const stem=x.title.replace(/基金|目標/g,'').trim();
      return matches(text,x.title)||!!stem&&matches(text,stem);
    });
    const links=(named.length?named:funds).map(f=>{
      const x=L.fundOf(f);return {id:f.id,title:f.title,sub:`目標 ${L.fmt(f.goal)} · 還差 ${L.fmt(x.left)}`,value:L.fmt(x.have),open:'#/ledger/'+f.id};
    });
    return {...base,range:'目前',links,heading:`${links.length} 個儲蓄目標`,open:'#/ledger/funds'};
  }
  if(intent==='budget'){
    const key=from?L.monthKey(from):L.monthKey(),open='#/ledger/budget?m='+key;
    const links=[];
    const add=(id,title,t,amount,route=open,currency=L.base())=>{
      // 缺匯率時只報告已知支出，不將部分總和當作可用餘額。
      const sub=`已用 ${L.fmt(t.used??t.spent,currency)} / ${L.fmt(amount,currency)}${missing(t.miss)}`;
      links.push({id,title,sub,value:t.miss?'待核對匯率':'剩餘 '+L.fmt(t.left,currency),open:route});
    };
    const totals=!ai||canUseTotals(L.pick())&&![...expenseKinds,'budget'].some(kindOff);
    const conflicts=totals&&L.duplicateBudgets().some(([,rows])=>rows.every(permitted));
    if(totals)for(const x of L.budgets().values()){
      if(!permitted(x))continue;
      const b=L.budgetOf(x.cat,key);
      if(b)add(x.id,x.cat==='all'?'整月預算':L.catOf(x.cat).name,b,b.amount);
    }
    if(!ai || ![...expenseKinds,'envelope'].some(kindOff))for(const x of envelopes().filter(permitted)){
      if(ai&&!L.pick({book:x.bookId}).every(permitted))continue;
      const b=envelopeOf(x,key);
      if(b)add(x.id,x.title,b,b.amount);
    }
    if(!ai||!expenseKinds.some(kindOff))for(const b of books()){
      if(!b.budget||bookShut(b)||!permitted(b))continue;
      const entries=L.pick({book:b.id});
      if(ai&&!entries.every(permitted))continue;
      const t=bookTotals(b,entries,key===L.monthKey()?today():L.monthSpan(key)[1]);
      add(b.id,b.title,t,b.budget,'#/ledger/book/'+b.id,b.currency);
    }
    const alias=s=>queryKey(s).replace(/旅游|travel|여행/g,'旅行').replace(/预算|帐本/g,'');
    const named=links.filter(x=>alias(x.title)&&alias(text).includes(alias(x.title)));
    const selected=subject?links.filter(x=>matches(x.title,subject)):named.length?named:links;
    return {...base,range:L.monthName(key),links:selected,
      heading:conflicts?'有多份相同分類的預算，請先核對。':selected.length?'預算使用情況':subject?'沒有符合的預算':'還沒有設預算',open};
  }
  let rows=intent==='spend'?[]:show(L.pick({from,to})).filter(e=>e.type!=='move');
  if(intent==='duplicate'){
    const groups=duplicates(rows);
    return {...base,rows:groups.flat(),heading:`${groups.length} 組疑似重複交易`,note:'交易編號或發票相同，或同日、同名、同幣別及同金額。請先核對，不會自動刪除。'};
  }
  if(intent==='unusual') {
    const high=unusual(rows,L.inBase);
    return {...base,rows:high,heading:`${high.length} 筆較大的支出`,note:'至少需要 5 筆可換算的支出。列出金額高於這段期間中位數三倍的交易。'};
  }
  if(intent==='price') {
    const x=P.items().filter(a=>permitted(a)&&a.price!=null && a.state!=='wish' && (!from||(a.date>=from&&a.date<=to)) && matches(a.title,keyword));
    const ids=new Set(x.map(a=>a.expenseId));
    const links=x.map(a=>({id:a.id,title:a.title,sub:a.date+(a.shop?' · '+a.shop:''),value:L.fmt(a.price,a.currency),open:'#/ledger/items?id='+a.id}));
    for (const e of rows) {
      if(ids.has(e.id)||e.type!=='out'||!has(e,keyword)) continue;
      const parts=ticketLines({records:[e]}).filter(i=>!i.total&&matches(i.name,keyword));
      for(const obj of parts.length?parts:[{name:L.nameOf(e),amount:e.amount}]){
        const qty=obj.n>1?' × '+obj.n:'';
        const sub=[e.date,e.shop,obj.full&&qty?'每件均價 '+L.fmt(obj.amount/obj.n,e.currency):'',
          obj.full===false?'明細待核對':''].filter(Boolean).join(' · ');
        links.push({id:e.id,title:obj.name+qty,sub,value:obj.amount==null?'未填金額':L.fmt(obj.amount,e.currency),
          open:'#/ledger/'+e.id,...(!ai&&hasVoucher(e)&&{ticket:true})});
      }
    }
    links.sort((a,b)=>b.sub.localeCompare(a.sub));
    return {...base,heading:links.length?`最近一次 · ${links[0].value}`:'沒有找到購買價格',links,open:'#/ledger/items'};
  }
  let open='',note='';
  if(intent==='receipt'){
    const cards=findVouchers(receiptsOf(rows.filter(e=>!e.secret&&!e.locked)),{query:subject});
    rows=cards.flatMap(c=>c.records);
    note='依商家整理，匯出清單不含照片。';
    if(cards.length!==rows.length)note=`${cards.length} 張收據 · `+note;
    if(!ai)open='#/ledger/invoices';
  }
  if(intent==='edit') {
    rows=rows.filter(e=>!e.refundOf && L.editable(e));
    return {...base,rows,heading:'選擇要調整的交易',note:'選擇新分類後會先列出變更，確認才會儲存。'};
  }
  if(intent==='project'){
    const projects=store.all('project').filter(permitted);
    const named=projects.filter(o=>o.title&&(subject?queryKey(subject)===queryKey(o.title):matches(text,o.title)));
    const p=project?projects.find(o=>o.id===project):named.length===1?named[0]:null;
    if(!p&&(project||subject||named.length>1))return {...base,heading:'請選擇要查詢的專案',invalid:true};
    const isolated=show(projectEntries({id:p?.id,from,to}));
    const tagged=rows.filter(e=>e.projectId&&!assignedBook(e.projectId)&&(!p||e.projectId===p.id));
    rows=[...isolated,...tagged].sort(L.byNew);
    note=p?(ai&&!rows.length?'指定專案沒有已授權的交易':p.title):'各專案以獨立帳本為準，未開帳本時只看個人收支的專案標記。';
    open='#/ledger/costs'+(p?'?id='+p.id:'');
  }
  if(intent==='year') open='#/ledger/stats?v=year&y='+from?.slice(0,4);
  if(intent==='spend'){
    try{
      const scope=findRows(filter||infer(q,from,to,choices(ai)),ai);
      rows=scope.rows;
      base.filter=scope.filter;
      base.labels=scope.labels;
      base.unknown=scope.unknown;
      if(scope.unknown)note=`${scope.unknown} 筆缺匯率，無法核對單筆金額，已排除。`;
    }catch(e){return {...base,heading:e.message,invalid:true};}
  }
  const t=L.total(rows), by=intent==='receipt'?'shop':type, groups=reportGroups(rows,by);
  if(intent==='spend'&&/最多|最高|最大|第一名/.test(q.clause) && groups.length){
    const income=base.filter?.type==='in',k=income?'in':'out';
    const top=groups.reduce((a,b)=>a[k]>=b[k]?a:b);
    if(top[k]>0&&!L.veiled())note=`${groupLabels[by]}中${income?'收入':'支出'}最多的是「${top.title}」，共 ${L.fmt(top[k])}。`+note;
  }
  const summary=base.filter?.type==='refund'?`退款 ${L.fmt(-t.out)}${missing(t.miss)}`:
    base.filter?.type==='in'?`收入 ${L.fmt(t.in)}${missing(t.miss)}`:
    base.filter?.type==='out'?`支出 ${L.fmt(t.out)}${missing(t.miss)}`:amounts(t);
  return {...base,rows,groups,dimension:by,open,note,t,
    heading:!rows.length?'沒有符合的交易':intent==='receipt'?`${rows.length} 筆附憑證的交易`:summary};
}

export function reportText(r) {
  return [r.range,r.heading,r.note,...(r.links||[]).map(x=>[x.title,x.sub,x.value].filter(Boolean).join(' · ')),
    ...(r.groups||[]).map(x=>`${x.title}　${amounts(x)}`),
    ...(!r.groups?r.rows.map(e=>`${e.date} ${L.nameOf(e)} ${L.fmt(L.mine(e),e.currency)}`):[])
  ].filter(Boolean).join('\n');
}
