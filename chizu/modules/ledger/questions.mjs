// 規則查詢只負責選擇資料，不會觸發記帳或改分類。
import {samePaper} from './paper-bill.mjs';
import {monthHint} from './phrase.mjs';
import {queryText,clause,entriesQuestion,vaultQuestion} from './query-language.mjs';

export const examples=[
  '我這個月花了多少錢？','上個月買了哪些衣服？','我一年花了多少 AI 費用？','這瓶精華上次買多少錢？',
  '下個月有哪些訂閱要扣款？','我的旅行基金還有多少？','哪些退款還沒收到？','幫我找出重複記帳的項目',
  '幫我整理這個月的發票','幫我生成年度帳本','幫我修改昨天的記帳分類','這個專案目前花了多少？'
];
export const deskExamples=[...examples,
  '近 30 天單筆 100 元以上的支出，按商家統計',
  '有哪些待繳帳單？',
  '我的總資產是多少？',
  '未來 30 天現金流如何？',
  '信用卡待還多少？',
  '哪些訂單還沒付款？',
  '哪些優惠券快到期？',
  '有幾筆待確認帳單？',
  '這個月花最多錢的是什麼？',
  '哪些訂閱快到期？',
  '我的旅遊預算還剩多少？',
  '哪些報銷還沒入帳？',
  '有哪些未還的款項？',
  '願望清單哪些物品降價了？',
  '有哪些報價已達到期望價？',
  '這個月有哪些物品用完了？','回購花了多少錢？'];

// 保留引號中的完整品名，避免把名稱裡的「本月」、「降價」當成篩選條件。
const down=/降價|跌價|價格(?:有)?(?:下降|降低|下跌)|比上次便宜|較上次低|price drops?|dropped in price|値下がり|値下げ|가격이? (?:내려|하락)/i;
const goal=/期望價|目標價|預期價格|target price|希望価格|목표가/i;
const quotedPrice=/最新報價|最低報價|物品報價|報價(?:多少|紀錄|歷史)|價格追蹤|最新價格|(?:latest|lowest) (?:quote|price)|最安値|最新の価格|최근 가격|최저가/i;
export function watchQuery(text,quoted=''){
  if(!down.test(text)&&!goal.test(text)&&!quotedPrice.test(text))return null;
  const wish=/願望清單|wish\s*list|欲しい物|위시리스트/i;
  const term=quoted||text.replace(/wish\s*list|欲しい物で?|위시리스트(?:에서)?|に達|에 도달/gi,'').replace(down,'').replace(goal,'').replace(quotedPrice,'')
    .replace(/(?:今天|今日|昨日|昨天|本週|本周|這個月|本月|上個月|這月|上月|去年|今年|所有|全部|最近|近)\s*(?:\d+\s*天)?/g,'')
    .replace(/我的?|幫我|請|哪些|什麼|有沒有|有|已達到|達到|已達|已到|到了|目前|幫忙|查看|查詢?|這[瓶件本台張顆部個]|願望清單|物品|商品|報價|紀錄|價格|多少錢?|比|便宜|了|呢|嗎|的|是|[？?，,]/g,'')
    .replace(/\b(?:which|what|are|were|the|my|did|any|items?|for|is|have|has|met|reached|show|me|list|to)\b/gi,'')
    .replace(/した物|した商品|物は|商品は|ですか|です|の|は|물건|간|한|은|는|얼마/g,'').trim();
  return {keyword:term,drop:down.test(text),goal:goal.test(text),wish:wish.test(text),low:/最低|lowest|最安値|최저가/i.test(text)};
}
export function usageQuery(text,quoted=''){
  const type=/回購|回购/.test(text)?'repeat':/日均成本|每天成本/.test(text)?'daily':
    /用完|空瓶/.test(text)&&!/用完.*(?:預算|額度|點數|虹幣)|(?:預算|額度|零用錢|信用卡|點數|虹幣).*用完/.test(text)?'finished':null;
  if(!type)return null;
  const keyword=quoted||text
    .replace(/(?:\d{4}[./年-])?\d{1,2}(?:月|[./-]\d{1,2}日?)|\d{4}年|(?:最)?近\s*\d+\s*(?:天|個月|週)/gu,'')
    .replace(/本月|這個?月|上個?月|本週|上週|今天|今日|昨日|昨天|當月|今年|去年|全部|所有|曾經|至今|目前|最近/g,'')
    .replace(/回[購购]|日均成本|每天成本|用完|空瓶|購入|物品|多少錢?|幾次|幾件|幾瓶|合計|總共|花費|花了|成本|費用|哪些|什麼|記錄|紀錄|清單|我的?|幫我|幫忙|查[詢看]?|請|列出|這[瓶件本台張顆部個]|有|買的?|了|的是?|是|嗎|支出|[，,]/gu,'')
    .replace(/\b(?:how|much|have|did|i|my|show|me|on|any|which|what|items?|are|is|the|of|list|this|for|in|have)\b/gi,'')
    .replace(/もの|商品|はいくら|した|にいくら|は|の|を|ですか|え|물건|얼마인가요|비용|에|은|한|을|는|이|인가요/g,'').trim();
  return {type,keyword};
}
export function question(input) {
  const full=queryText(input),text=clause(full).trim();
  const quoted=full.match(/「([^」]+)」/)?.[1]?.trim()||'';
  const watch=watchQuery(text,quoted),usage=usageQuery(text,quoted);
  const intent=/重[複覆].*(記帳|交易|項目|帳目)|重[複覆]$/.test(text)?'duplicate':
    /未確認|待確認|待核對|待确认|待核对/.test(text)?'pending':
    /現金流|现金流|預估餘額|预计余额|未來.*餘額|未来.*余额/.test(text)?'forecast':
    /信用卡.*(帳單|账单|待還|待还|繳款|還款|还款|未出帳|未出账)|待繳卡費|卡費.*(繳|多少)/.test(text)?'credit':
    /淨資產|總資產|帳戶餘額|銀行.*餘額|我的資產|总资产|净资产|账户余额/.test(text)||vaultQuestion(text)?'assets':
    /待繳|待缴|待支付款項|即將到期.*帳單|即將繳費|要繳.*(錢|費|帳單)|繳費日|生活繳費/.test(text)?'bills':
    /優惠券|优惠券|折價券/.test(text)?'coupon':
    /退款.*(沒|待|處理|收到)|(?:沒|待|未).*退款/.test(text)?'refund':
    /訂單|订单|待付款|待收[貨货]|待出[貨货]|包裹|物流|售後|售后/.test(text)?'orders':
    /報銷|報帳/.test(text)?'claim':
    /借入|借出|借還|應收|應付|未還|誰欠|我欠/.test(text)?'due':
    /訂閱|續費|扣款日/.test(text)?'subscription':
    /基金|存錢罐|儲蓄罐|存了多少/.test(text)?'fund':
    /發票|收據/.test(text)?'receipt':
    watch?'watch':usage?'usage':
    /上次買|上一次買|購買價格|買過多少|之前買|歷史價格/.test(text)?'price':
    /修改|改成|改.*分類|重新分類/.test(text)?'edit':
    /專案|項目成本/.test(text)?'project':
    /年度帳本|年報|年度報告/.test(text)?'year':
    /預算/.test(text)?'budget':
    /異常|大額/.test(text)?'unusual':'spend';
  const ym=monthHint(text);
  const period=ym?'specified':/快到期|即將|最近要|近期要/.test(text)&&intent==='subscription'?'upcoming':/昨天|昨日/.test(text)?'yesterday':/今天|今日/.test(text)?'today':
    /上[個]?月/.test(text)?'last':/下[個]?月/.test(text)?'next':
    /近\s*(?:七|7)\s*天|最近一[週周]/.test(text)?'sevenDays':/近\s*(?:三十|30)\s*天/.test(text)?'thirtyDays':/半年|六個月|6個月/.test(text)?'halfYear':
    /上[週周]|上星期/.test(text)?'lastWeek':/本[週周]|這[週周]|這星期|週報|周報/.test(text)?'week':
    /去年/.test(text)?'lastYear':/今年|年度|年報|\d{4}年/.test(text)?'year':
    /一年|12個月|十二個月/.test(text)?'rolling':
    /本月|當月|這個?月/.test(text)?'month':
    /歷年|全部|所有|至今|目前|曾經|上次|上一次/.test(text)||['price','duplicate','project','watch','usage'].includes(intent)?'all':'month';
  const year=+(ym?.[1]||text.match(/(\d{4})年/)?.[1]||0);
  const by=text.match(/(?:按|每|依|逐|以)\s*(商家|店家|商店|付款方式|支付方式|帳戶|分類|月|天|日|週|周)/)?.[1];
  const dimension=by?(/商家|店家|商店/.test(by)?'shop':/付款|支付|帳戶/.test(by)?'account':/週|周/.test(by)?'week':by==='月'?'month':/天|日/.test(by)?'date':'category'):/商家|店家|商店/.test(text)?'shop':/付款|支付|帳戶/.test(text)?'account':/每[週周]|按[週周]|逐[週周]/.test(text)?'week':/每月|按月|逐月/.test(text)?'month':/每天|每日|按日|逐日/.test(text)?'date':'category';
  const keyword=quoted||text.replace(/(幫我|請|我的?|查詢?|這[瓶件本台張顆部個]|上一次買|上次買|之前買|買過|購買|歷史價格|價格|當時|多少錢?|花了|花費|了嗎|的|是|元|[？?，, ])/g,'').trim();
  const match=!entriesQuestion(text)&&text.match(/(?:買了?哪些|買了?什麼|買過哪些|有沒有買|搜尋|查找|關鍵字|有沒有|查一下)\s*(.+)$/);
  return {text:full,clause:text,intent,period,year,month:ym?+ym[2]:null,dimension,
    ...(intent==='usage'&&{usage}),...(intent==='watch'&&{watch}),keyword:intent==='usage'?usage.keyword:intent==='watch'?watch.keyword:intent==='price'?keyword:match?.[1]?.trim()||''};
}
export const compareKey = s=>String(s||'').normalize('NFKC').trim().toLowerCase().replace(/\s/g,'');
// 交易編號和發票是兩條獨立線索。一筆同時命中兩條線索時，報表仍只能算一次。
// 無單號的手記才採用同日、同名和同額的近似比對，避免將有不同編號的兩次消費當成一筆。
export function duplicates(list,{includeKept=false}={}) {
  const rows=list.filter(e=>e.type!=='move'&&!e.refundOf&&!e.adjust&&!e.settle);
  const ids=new Map(),amounts=new Map(),parents=rows.map((_,i)=>i);
  const root=i=>{
    while(parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i];}
    return i;
  };
  for(const [i,e] of rows.entries()){
    const scope=[e.bookId||'',e.type,e.currency];
    let hasId=false;
    for(const field of ['reference','invoice']){
      const value=field==='invoice'?compareKey(e.invoice):String(e.reference||'').trim();
      if(!value)continue;
      const k=JSON.stringify([...scope,field,value]);
      if(ids.has(k))parents[root(i)]=root(ids.get(k));
      else ids.set(k,i);
      hasId=true;
    }
    const key=JSON.stringify([...scope,e.date,e.amount,compareKey(e.title||e.shop||e.category)]);
    if(!amounts.has(key))amounts.set(key,{all:[],manual:false});
    const bucket=amounts.get(key);
    bucket.all.push(i);
    if(!hasId)bucket.manual=true;
  }
  for(const {all,manual} of amounts.values()){
    if(!manual||all.length<2)continue;
    const parent=root(all[0]);
    for(let j=1;j<all.length;j++)parents[root(all[j])]=parent;
  }
  const groups=new Map();
  for(let i=0;i<rows.length;i++){
    const r=root(i);
    if(!groups.has(r))groups.set(r,[]);
    groups.get(r).push(rows[i]);
  }
  return [...groups.values()].filter(g=>g.length>1&&g.some(e=>!samePaper(g[0],e))&&(includeKept||!keptSeparate(g)));
}
export function keptSeparate(group){
  const mark=group[0]?.separateReview;
  return !!mark&&typeof mark==='string'&&/^separate_[0-9A-Z]{26}$/.test(mark)&&
    group.every(e=>e.separateReview===mark&&e.separateCount===group.length&&!e.bookId&&!e.split&&!e.projectId);
}
export function unusual(rows,amount) {
  const l=rows.filter(e=>e.type==='out' && amount(e)>0);
  if(l.length<5) return [];
  const vals=l.map(amount).sort((a,b)=>a-b);
  const median=(vals[Math.floor((vals.length-1)/2)]+vals[Math.floor(vals.length/2)])/2;
  return l.filter(e=>amount(e)>3*median).sort((a,b)=>amount(b)-amount(a));
}
