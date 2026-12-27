// 財務助手只組合可以顯示的資料。餘額不能從局部的交易清單反推，相關流水不完整就跳過該帳戶。
import {store} from '../../core/store.mjs';
import {today,addDays} from '../../core/time.mjs';
import {kindOff} from '../../core/privacy.mjs';
import {acceptsPersonal,toolAllows} from './ai-access.mjs';
import * as L from './data.mjs';
import * as O from './order-data.mjs';
import * as P from './possessions.mjs';
import {purchased,spanOf,itemKey,compareDate} from './item-life.mjs';
import {priceHistory,vendor} from './price-history.mjs';
import {queryKey} from './query-language.mjs';
import {pending} from './review-data.mjs';
import {predict} from './forecast.mjs';
import {netPosition,positionRows} from './position.mjs';

const home='#/ledger/';
const kinds={
  usage:['possession','expense'],watch:['possession'],orders:['moneyorder','expense'],coupon:['moneycoupon','moneyorder'],
  credit:['account','expense'],assets:['account','expense'],forecast:['account','expense','sub'],
  bills:['sub'],refund:['expense']
};
export const supports=intent=>intent==='pending'||Object.hasOwn(kinds,intent);
const inDays=text=>{
  const m=text.match(/(\d{1,3})\s*[天日]/);
  return m?Math.max(1,Math.min(+m[1],365)):/一[周週]|下[周週]/.test(text)?7:30;
};
const link=(title,sub,value,route)=>({title,sub,value,open:home+route});
function scope(ai){
  const blocked=new Set(),incomplete=new Set();
  for(const e of store.all('expense')){
    if(!L.readable(e)||ai&&!toolAllows(e)){
      if(e.account)blocked.add(e.account);
      if(e.to)blocked.add(e.to);
      if(e.refundOf)incomplete.add(e.refundOf);
    }
  }
  return o=>!!o&&(!ai||toolAllows(o))&&!o.hide&&!blocked.has(o.id)&&
    !blocked.has(o.account)&&!blocked.has(o.to)&&!incomplete.has(o.id)&&!incomplete.has(o.expenseId);
}
export function financeAnswer(q,base,ai){
  const {clause:text,intent}=q,T=today(),days=inDays(text),end=addDays(T,days);
  const target={usage:q.usage?.type==='finished'?'items?t=empty':'items',watch:'items?t=price',coupon:'orders?t=coupon',orders:'orders',credit:'credit',assets:'accounts',forecast:'forecast',bills:'bills',refund:'items?t=refund',pending:'review'}[intent];
  const view=(heading,links=[],note='',range='目前',open=home+target)=>({...base,heading,links,note,range,open});
  if(ai&&(L.veiled()||intent==='pending'||!acceptsPersonal()||kinds[intent].some(kindOff)))
    return view('請在錢包查看或調整讀取權限');
  if(intent==='pending'){
    const count=pending().length+L.waitingPlans().length;
    return view(`${count} 筆待確認帳單`,[],'確認後才會計入收支。');
  }
  const allow=scope(ai);
  const note=ai?'只列已開放給財務助手的個人資料。':'';
  if(intent==='usage'){
    if(L.veiled())return view('請先顯示金額，再查看物品使用紀錄。');
    const {type,keyword}=q.usage;
    const repeat=type==='repeat',finished=type==='finished',key=queryKey(keyword);
    const list=P.items().filter(x=>allow(x)&&purchased(P.statusOf(x))&&queryKey(x.title).includes(key))
      .sort(compareDate);
    // 期間前的第一次購買也算在內，但不把第一次的金額列入回購支出。
    const seen=new Set(),found=[],totals=new Map();
    for(const x of list){
      if(repeat){
        const k=JSON.stringify([x.bookId||null,x.currency,itemKey(x.title)]);
        if(!seen.has(k)){seen.add(k);continue;}
      }
      const date=finished?x.finishedOn:repeat?x.date:x.openedOn;
      if(!date||finished&&x.state!=='empty'||base.from&&date<base.from||base.to&&date>base.to)continue;
      const span=spanOf(x,T),value=type==='daily'?span?.daily:x.price;
      if(type==='daily'&&!span)continue;
      const sub=[date,x.qty&&x.unit&&`${x.qty} ${x.unit}`,span&&`使用 ${span.days} 天`];
      if(!ai&&x.bookId)sub.push(store.get(x.bookId)?.title);
      if(!ai&&x.shop)sub.push(x.shop);
      if(repeat&&Number.isFinite(value)){
        const k=JSON.stringify([x.bookId||null,x.currency]);
        totals.set(k,{amount:(totals.get(k)?.amount||0)+value,currency:x.currency});
      }
      found.push(link(x.title,sub.filter(Boolean).join(' · '),
        value==null?'未填金額':L.fmt(value,x.currency)+(type==='daily'?' / 天':''),'items?id='+x.id));
    }
    found.sort((a,b)=>b.sub.localeCompare(a.sub));
    const one=totals.size===1&&found.every(row=>row.value!=='未填金額')&&totals.values().next().value;
    const heading=finished?`用完 ${found.length} 件`:repeat?`回購 ${found.length} 次`:`日均成本 · ${found.length} 件`;
    const hint=repeat?'同帳本、同幣別、同名物品從第二次購入起計，未扣部分退款。':
      finished?'按用完日查詢，金額為物品購入價。':'按開封日查詢，以購入價除以開封至用完或今天的日數。';
    return view(heading+(one?' · '+L.fmt(one.amount,one.currency):''),found,hint+note,base.range);
  }
  if(intent==='watch'){
    if(L.veiled())return view('請先顯示金額，再查看報價。');
    const {watch:w}=q;
    const found=[];
    for(const x of P.items()){
      if(!allow(x)||!x.quotes?.length||!queryKey(x.title).includes(queryKey(w.keyword)))continue;
      if((w.wish||w.goal)&&x.state!=='wish')continue;
      // 先排除區間之後的報價。查詢今天是否降價時，仍要和昨天或更早的前一筆比較。
      const quotes=base.to?x.quotes.filter(r=>r.date<=base.to&&(!w.low||r.date>=base.from)):x.quotes;
      const h=priceHistory({...x,quotes}),r=w.low?h.best:h.last;
      if(!r||base.from&&r.q.date<base.from||w.drop&&!h.cheaper||w.goal&&!h.reached)continue;
      const unit=`${x.qty} ${x.unit||'件'}`;
      const parts=[r.q.date,!ai&&vendor(r.q),unit];
      if(w.low)parts.push('最低報價');
      else{
        if(h.previous)parts.push('上次 '+L.fmt(h.previous.amount,x.currency));
        if(h.target!=null)parts.push('期望 '+L.fmt(h.target,x.currency));
        if(h.alert)parts.push(h.alert);
      }
      found.push(link(x.title,parts.filter(Boolean).join(' · '),L.fmt(r.amount,x.currency),'items?id='+x.id));
    }
    found.sort((a,b)=>b.sub.localeCompare(a.sub));
    const kind=w.goal?'已到期望價':w.drop?'較上次低':w.low?'最低報價':'最新報價';
    return view(`${kind} · ${found.length} 件`,found,'依物品規格換算已記錄的報價，未計入支出。'+note,base.range);
  }
  if(intent==='bills'){
    const explicit=/今天|今日|下個?月|這個?月|本月|本[周週]|\d+月/.test(text);
    const from=explicit?base.from:'0001-01-01',to=explicit?base.to:end;
    const bills=L.ahead(from,to).filter(({sub})=>sub.type==='out'&&allow(sub));
    const links=bills.map(({sub:s,date})=>link(L.nameOf(s),date+(date<T?' · 已過期':''),L.fmt(L.expectedAmount(s,date),s.currency),
      s.service?'bills':L.asOf(s)==='sub'?'fixed?t=sub':'fixed'));
    return view(`${links.length} 筆固定費用待繳`,links,note,explicit?base.range:'已到期及未來 '+days+' 天');
  }
  if(intent==='credit'){
    const links=[];
    for(const a of L.accounts().filter(a=>a.type==='card'&&allow(a))){
      const bill=L.billOf(a,0,T);
      const title=ai?'帳單 '+(links.length+1):a.title;
      if(!bill)links.push(link(title,'請補上帳單週期','待核對','credit?id='+a.id));
      else links.push(link(title,bill.due?'還款日 '+bill.due:'未設還款日',
        '待還 '+L.fmt(bill.left,a.currency)+' · 未出帳 '+L.fmt(bill.fresh,a.currency),'credit?id='+a.id));
    }
    return view(`${links.length} 份信用卡帳單`,links,note+'僅根據本機紀錄整理。');
  }
  if(intent==='forecast'){
    const f=predict(days,{include:allow});
    const tail=[note,'依現金、活存與電子支付等帳戶推估，包含已知的到期費用。',f.miss?'有未換算金額。':'',
      f.undated?'有未設定日期的帳單。':'',f.truncated?'有過多未處理期數，僅計入前 400 期。':''].join('');
    if(f.none)return view('沒有可用的流動帳戶',[],tail);
    const links=[link('目前餘額',T,L.fmt(f.start),'accounts'),link('預計流入','合計',L.fmt(f.in),'forecast'),
      link('預計流出','合計',L.fmt(f.out),'forecast'),link('最低預估餘額',f.low.date,L.fmt(f.low.v),'forecast')];
    return view('預估餘額 '+L.fmt(f.end),links,tail,`未來 ${days} 天 · 至 ${end}`);
  }
  if(intent==='assets'){
    const onlyBank=/銀行/.test(text);
    // 共同帳本與個人資產分開計。本機總覽可使用完整結算，工具不會取得其他成員的數字。
    const p=ai?{groups:[],owe:{list:[]},orders:O.upcomingDebt().filter(allow),physical:P.items().filter(x=>
      allow(x)&&x.assessed>0&&P.statusOf(x)==='owned'&&!x.bookId)}:netPosition();
    const rows=(ai?positionRows(p):p.rows).filter(r=>!r.hidden&&(!onlyBank||r.group==='銀行存款')&&
      (!r.id.startsWith('shared_')?allow(store.get(r.id)):!ai));
    let plus=0,minus=0,miss=0;
    const groups=new Map();
    for(const r of rows){
      const n=r.value;
      if(n==null){miss++;continue;}
      if(n>=0)plus+=n;else minus-=n;
      groups.set(r.group,(groups.get(r.group)||0)+n);
    }
    const links=[...groups].map(([name,v])=>link(name,L.base(),L.fmt(L.round(v)),'accounts'));
    const total=onlyBank?'銀行存款 ': /總資產|总资产/.test(text)?'總資產 ':'淨資產 ';
    return view(links.length?total+L.fmt(L.round(total==='總資產 '?plus:plus-minus)):'沒有可統計的項目',links,
      note+'已排除虛擬點數、隱藏與流水不完整的帳戶。'+(miss?`${miss} 項缺匯率。`:''));
  }
  const allOrders=O.orders(),orders=allOrders.filter(allow);
  if(intent==='coupon'){
    const links=O.coupons().filter(c=>allow(c)&&O.couponStatus(c,allOrders)==='可使用'&&
      (!/快|即將|到期/.test(text)||c.expires&&c.expires<=end))
      .map(c=>link(c.title,c.expires||'未設期限',c.percent?'折抵 '+c.discount+'%':'折抵 '+L.fmt(c.discount,c.currency),target));
    return view(`${links.length} 張可使用的優惠券`,links,note);
  }
  if(intent==='refund'){
    const goods=P.pending().filter(allow),seen=new Set(goods.map(x=>x.expenseId).filter(Boolean));
    const links=goods.map(x=>link(x.title,P.stateLabel(x.state),x.review||'','items?id='+x.id));
    for(const o of orders)if(!seen.has(o.expenseId)&&/退貨|退款/.test(o.service)&&O.stage(o)!=='已退款'){
      links.push(link(o.title,O.stage(o),o.review||'','orders?id='+o.id));
    }
    return view(`${links.length} 件退款待確認`,links,note,'目前',links[0]?.open||home+target);
  }
  const list=orders.filter(o=>{
    if(/取消/.test(text))return !!o.cancelled;
    if(/退款/.test(text))return /退款/.test(O.stage(o));
    if(/待付款|沒付|未付|没付/.test(text))return O.outstanding(o);
    if(/售後|售后/.test(text))return O.activeService(o);
    if(/待收[貨货]|還沒到|物流|包裹/.test(text))return O.isOpen(o);
    if(/待出[貨货]/.test(text))return O.stage(o)==='待出貨';
    return !o.cancelled;
  });
  const links=list.map(o=>link(o.title,[O.stage(o),O.outstanding(o)?o.due:O.isOpen(o)?o.shipment?.eta:''].filter(Boolean).join(' · '),
    L.fmt(o.amount,o.currency),'orders?id='+o.id));
  return view(`${links.length} 筆購物訂單`,links,note);
}
