// 一句話 → 一筆收支。只認「已經花了、收到了」的說法；提醒、計畫、問句都不碰，留給待辦和芝芝。
//   read('昨天計程車 230 用信用卡') → { type:'out', title:'計程車', amount:230, category:'move', account, date, sure:0.95 }｜null
import { amounts, cnAmount } from '../../text/numbers.mjs';
import {paths} from './catalog.mjs';
import {fold} from '../../text/hans.mjs';
import {splitTotal,standaloneTotal} from './entry-total.mjs';
export {standaloneTotal};
import {UNIT,itemNumber,pieceCount} from './entry-number.mjs';
import {entryDates,spokenPrice,international,localDraft,notAnEntry,refundZh as refund,possibleMove} from './entry-language.mjs';
import { today } from '../../core/time.mjs';
import { validDate } from './checks.mjs';
import { dateSpans,withoutDates } from './date-words.mjs';
import { cats, guessCat, classifier, accounts, base, CURRENCIES } from './data.mjs';

const SPENT = /花了?|付了?|繳了?|刷了?|買了|請客|加值|訂了|儲值/, GOT = /收到|拿到|入帳|入账|進帳|进账|領到|领到|賺了?|赚了?|薪水|薪資|薪资|獎金|奖金|年終|退款|退稅|利息|股利|稿費|收入|賣掉|中獎|零用錢|壓歲錢/, MOVE = /轉(?:帳|了|到|去|給)?|提款|領錢|提領|領了?現金|存(?:到|進|入|了)|還(?:了)?(?:信用卡|卡費)|繳(?:了)?(?:信用卡|卡費)/;
// 沿用「紅包 500」的收入預設。寫了送出、給誰或支出時，依原句記為送禮。
const got = t => GOT.test(t) || (/^[紅红]包/.test(t) && !/[花送給给付]|[發发]出|支出/.test(t));
const DRAW = /提款|領錢|提領|領了?現金/, CARD = /(?:還|繳)(?:了)?(?:信用卡|卡費)/;
export function dayIn(t){
  const T=today(),spans=dateSpans(t,T);
  return spans.length?spans[0].date:T;
}
export function dateProblem(text){
  const invalid=dateSpans(entryDates(text),today()).find(x=>!x.date);
  return invalid?'「'+invalid.raw+'」不是有效日期，請核對後再記帳。':'';
}
// 一句話裡提到的帳戶：先比自己取的名稱，再比「現金、信用卡」這種種類
function accountsIn(t) {
  const L = accounts(), hit = [],lower=fold(t); for (const a of [...L].sort((x, y) => y.title.length - x.title.length)) { const i = lower.indexOf(fold(a.title)); if (a.title.length > 1 && i >= 0 && !hit.some((h) => h.i < i + a.title.length && i < h.i + h.w.length)) hit.push({ a, i, w: t.slice(i,i+a.title.length) }); }
  for (const [type, r] of [['cash', /[現现]金|\bcash\b|현금/i], ['card', /信用卡|刷卡|卡費|credit card|クレジットカード|신용카드/i], ['bank', /銀行|银行|帳戶|账户|戶頭|银行存款/], ['epay', /悠遊卡|一卡通|街口|line ?pay|行動支付/i], ['save', /儲蓄|存款|撲滿/]]) { const m = r.exec(t), a = m && L.find((x) => x.type === type); if (a && !hit.some((h) => h.a.id === a.id || (h.i <= m.index && m.index < h.i + h.w.length))) hit.push({ a, i: m.index, w: m[0] }); }
  return hit.sort((x, y) => x.i - y.i);
}
// 僅調整沒有國別的簡寫。明寫 NT$、美元、日圓等仍以原文為準。
function currencyIn(t,m,unit){
  if(unit==='CNY'){
    if(m.currency==='TWD'&&/(?:元|圆|圓|塊|块)(?:錢|钱)?$/u.test(m.text)&&!/[台臺]/.test(m.text)&&!/台幣|台币|臺幣|NTD|TWD|NT\$/i.test(t))return unit;
    if(m.currency==='JPY'&&/[¥￥]/.test(m.text)&&!/[ぁ-ん円]|日圓|日圆|日元|日幣|日币|JPY/i.test(t))return unit;
  }
  if(m.currency==='TWD'&&/^\s*[$＄]/.test(m.text)&&['USD','HKD','SGD','CAD','AUD'].includes(unit))return unit;
  return m.currency;
}
// 補登「品名：價格」時也要區分時間、日期與比值。例「車費 08:30」不能算成 30 元。
const followsSeparator = (text, start) => /\d\s*[:：/.-]\s*$/.test(text.slice(0, start));
function trailingPrice(text) {
  const m = /(\d+(?:\.\d{1,2})?)\s*$/.exec(text);
  if (!m || followsSeparator(text, m.index) || itemNumber(text,m.index,m.index+m[1].length)) return null;
  return { value:+m[1], currency:null, span:[m.index, text.length] };
}
function sum(t,unit) {
  const l=amounts(t).filter(x=>x.value>0&&!pieceCount(t,...x.span)&&(x.currency||!itemNumber(t,...x.span)));
  if (l.length) {
    const m=l.at(-1);
    const code=/\b(CN|JP)$/i.exec(t.slice(0,m.span[0]));
    if(code&&/^[¥￥]/.test(m.text))
      return {value:m.value,currency:code[1].toUpperCase()==='CN'?'CNY':'JPY',span:[code.index,m.span[1]],sure:true};
    return {value:m.value,currency:currencyIn(t,m,unit),span:m.span,sure:!!m.currency};
  }
  const m = /(?:^|[^\d.\-/:：])(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)(?![\d.,/:：-])/g;
  let x, last = null;
  while ((x = m.exec(t))) {
    const a = x.index + x[0].length - x[1].length, b = a + x[1].length;
    if (!followsSeparator(t, a) && !itemNumber(t,a,b)) last = { value: +x[1].replace(/,/g, ''), currency: null, span: [a, b], sure: false };
  }
  if(!last)last=spokenPrice(t);
  if (!last && SPENT.test(t)) { const c = /[一二兩三四五六七八九]?[十百千萬][一二兩三四五六七八九十百千萬零]*/.exec(t), v = c && cnAmount(c[0]); if (v >= 10 && !UNIT.test(t.slice(c.index + c[0].length))) last = { value: v, currency: null, span: [c.index, c.index + c[0].length], sure: false }; }   // 花了一千二
  const cur = last && CURRENCIES.find((c) => c.id !== 'TWD' && t.includes(c.name)); return last && cur ? { ...last, currency: cur.id, name: cur.name, sure: true } : last;
}
// 先看金額前的語法，再拿掉動詞。不能全句刪「花、付、刷、圓」，否則會改壞品名。
// 例如「豆花花了 45 元」「買了牙刷 55 元」「肉圓 60 元」。
function entryTitle(src,price,acc){
  const [start,end] = price.span;
  let before=src.slice(0,start).trimEnd(), after=src.slice(end).trimStart();
  if(price.currency)after=after.replace(/^(?:塊錢|块钱|[塊块元圓圆])(?=\s|$)/,'');
  before=before
    .replace(/(?:我)?(?:花費|花费|花掉|付出|支付了|付款了?|消費了?|消费了?)$/,' ')
    .replace(/(^|\s)我?(?:支付|花|付|繳|缴|刷)$/,'$1 ')
    .replace(/(?:我|剛|刚|又|再)(?:支付|花|付|繳|缴|刷)$/,' ')
    .replace(/([餐飯饭車车費费點点]|咖啡|交通|購物|购物|豆花|花盆|牙刷|禮物|礼物)(?:花|付|繳|缴|刷)$/,'$1 ');
  let t=before+' '+after;
  if(price.name)t=t.replace(price.name,' ');
  for(const h of acc){
    const w=h.w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    t=t.replace(new RegExp('(?:用|從|从|刷|以|付|到|進|去)?'+w+'(?:支付|付款|付|刷|裡|扣)?'),' ');
  }
  t=t.replace(/^我?(?:剛剛?|刚刚?)才?|^(?:先|又|再)(?=買了|买了|搭車|搭车|坐車|坐车|付了|花了)/,' ')
    .replace(/[總总]共|一共|[總总合小][計计](?=\s|花|付|$)|共(?=\s|花|付|$)|大概|大約|差不多|用信用卡|刷卡|付現|用現金/g,' ')
    .replace(/^\s*[+＋]/,'')
    .replace(/(?:我)?(?:花了|付了|繳了|缴了|刷了|買了|买了|收到(?:了)?|領到|领到|入帳|入账|進帳|进账|賺了?|赚了?)/g,' ')
    .replace(/[，,。；;、！!$＄]+|[.：:](?!\d)/g,' ').replace(/\s+/g,' ').trim()
    .replace(/^(?:了|的(?!士)|在|去)\s*/,'');
  // 數量詞包住價格時只取實際品項。「買了一杯 65 元的奶茶」記為「奶茶」。
  return t.replace(/^我\s+(?=\S)/,'')
    .replace(/^(?:[買买])?(?:一|1)(?:杯|份|碗|包|瓶|盒|件|張|本|個|袋|顆|支|片)\s*的\s*(?=\S)/,'')
    .replace(/^[買买](?:一|1)(?:件|張|本|杯|碗|袋|份)(?=\S)/,'')
    .replace(/^([零〇一二兩两三四五六七八九十\d]+(?:杯|份|碗|包|瓶|盒|件|張|本|個|袋|顆|支|片))\s*的\s*(?=\S)/,'$1');
}

export function read(text,unit=base(),classify=guessCat) {
  const input=String(text||'').trim();
  if(!input||input.length>80||/\n/.test(input)||notAnEntry(input))return null;
  // 多語輸入會先在錢包核對。不要讓一般聊天的單筆捷徑繞過日期和退款檢查。
  if(international(input)&&(/[ぁ-んァ-ン가-힣円]/.test(input)||entryDates(input)!==input||/\b(?:refund|transfer|salary|payment|spent|paid|received|earned|income)\b/i.test(input)))return null;
  if(splitTotal(input,unit))return null;
  const T=today(),spans=dateSpans(input,T);
  if(spans.some(x=>!x.date)||spans.length>1)return null;
  const src=withoutDates(input,spans).trim();
  const s = sum(src,unit); if (!s || !(s.value > 0) || s.value > 1e9) return null;
  const plus = /^\s*[+＋]/.test(src), acc = accountsIn(src), type = MOVE.test(src) && !SPENT.test(src.replace(/繳(?:了)?(?:信用卡|卡費)/, '')) ? 'move' : plus || got(src) ? 'in' : 'out';
  const t = entryTitle(src,s,acc);
  const more = { amount: s.value, ...(s.currency && s.currency !== unit && { currency: s.currency }), date: spans[0]?.date||T };
  if(refund.test(src)){
    return {type:'in',title:t.slice(0,40)||'退款',...more,refundOf:'external',category:classify(t,'out'),account:acc[0]?.a.id||null,sure:.92};
  }
  if (type === 'move') {
    const L = accounts(), of = (k) => L.find((a) => a.type === k), draw = DRAW.test(src), bank = of('bank') || of('save'); if (!acc.length && !draw) return null;
    let from = null, to = null; if (draw) { from = acc.find((h) => h.a.type !== 'cash')?.a || bank; to = of('cash'); } else if (CARD.test(src)) { to = acc.find((h) => h.a.type === 'card')?.a || of('card'); from = acc.find((h) => h.a !== to)?.a || bank; } else { from = /從/.test(src) || !/到|進|存|給/.test(src) || acc.length > 1 ? acc[0].a : null; to = acc.find((h) => h.a !== from)?.a; from ||= bank && bank !== to ? bank : of('cash') || null; }
    return from && to && from !== to ? { type, title: '', ...more, account: from.id, to: to.id, sure: 0.94 } : null;
  }
  const category = classify(t || src, type) || (type === 'in' ? classify(src, 'in') : null), short = src.length <= 24 && (t.match(/\d+/g) || []).length <= 1, verb = SPENT.test(src) || got(src) || plus;
  // 沒寫單位的數字很容易是別的意思：要有花錢的動詞，或認得出是哪一類才算
  const sure = s.sure ? (verb || category ? 0.95 : 0.86) : verb && short ? 0.94 : category && short && s.value >= 5 ? 0.94 : 0; if (!sure) return null;
  return { type, title: t.slice(0, 40), ...more, category, account: acc[0]?.a.id || null, sure };
}
/** 問花了多少：「這個月花多少」「上個月餐飲花了多少」 */
export function ask(text) {
  const t = String(text || '').trim(); if (!/花|支出|收入|開銷|賺|餘額|剩多少錢|記帳/.test(t) || !/[？?]|多少|怎麼樣|統計|看|查|列/.test(t) || t.length > 40) return null;
  const range = /上個?月/.test(t) ? 'last' : /今天|今日/.test(t) ? 'today' : /昨天/.test(t) ? 'yesterday' : /(?:這|本)週|這星期/.test(t) ? 'week' : /今年|這一年/.test(t) ? 'year' : 'month', type = /收入|賺/.test(t) ? 'in' : 'out', c = [...cats(type)].sort((a, b) => b.name.length - a.name.length).find((x) => x.id !== 'other' && t.includes(x.name));
  const inferred=c?.id||guessCat(t,type),category=cats(type).find(x=>x.id===inferred)?.id;
  return { range, type, ...(category && { category }) };
}
// ── 一次好幾筆 ── 「早餐 65、咖啡 80，昨天計程車 230 刷卡」。記帳頁自己的輸入框用，所以比聊天裡寬鬆：有名稱有數字就算一筆
const SHOPS = '全聯 家樂福 好市多 大潤發 愛買 美廉社 全家 萊爾富 小七 7-11 統一超商 OK超商 屈臣氏 康是美 寶雅 大創 星巴克 路易莎 cama 麥當勞 肯德基 摩斯 必勝客 達美樂 八方雲集 壽司郎 藏壽司 鼎泰豐 誠品 博客來 蝦皮 momo PChome IKEA 宜家 無印良品 UNIQLO NET 燦坤 全國電子 中油 台塑 高鐵 台鐵 foodpanda UberEats Uber'.split(' ');
// NET 是商店，internet 和 Netflix 都不是。先試較長的商家名稱。
const shopNames=SHOPS.sort((a,b)=>b.length-a.length).map(name=>[
  name,/^[A-Za-z]+$/.test(name)?new RegExp('(?:^|[^A-Za-z])'+name+'(?![A-Za-z])','i'):null
]);
export function shopIn(t) {
  const text=String(t),lower=text.toLowerCase();
  for(const [name,word] of shopNames){
    if(word?word.test(text):lower.includes(name.toLowerCase()))return name;
  }
  return /(?:在|去)([\u4e00-\u9fffA-Za-z0-9]{2,10}?)(?:買|吃|喝|花了|付了|刷了|刷卡|看)/.exec(t)?.[1] || '';
}
const CODES=new Set(CURRENCIES.map(c=>c.id));
const NUM = /(?:nt\$|\$|＄)?\s*(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?\s*(?:塊錢|塊|元|圓|日圓|日幣|美元|美金|歐元|韓元)?/gi;
// 「午餐120 月票75」裡的月屬於下一個品名。「A4筆記本」中的 4 仍是型號。
const itemNames=new Set(paths.map(p=>fold(p.item)));
function startsAnotherItem(text,start,end){
  if(!start||/[a-z]/i.test(text[start-1]))return false;
  const m=/^\s*([^\s\d]{2,15}?)\s*(?=[$¥￥]?\d|[一二兩两三四五六七八九十百千])/.exec(text.slice(end,end+26));
  return !!m&&itemNames.has(fold(m[1]));
}
const cut = (s) => { // 「早餐 65 咖啡 80」中間沒有標點：在每個金額後面切開
  const clean=withoutDates(s,dateSpans(s,today()),'□');
  const ends=new Set();
  for(const m of clean.matchAll(NUM)){
    const end=m.index+m[0].length, raw=m[0].trim();
    const start=m.index+m[0].indexOf(raw);
    if(pieceCount(clean,start,start+raw.length))continue;
    if(/^\d[\d,.]*$/.test(raw)&&itemNumber(clean,start,start+raw.length)&&!startsAnotherItem(clean,start,end))continue;
    if(!/[\d/:.\-]/.test(clean[m.index-1]||''))ends.add(end);
  }
  // 口述內容可能沒有逗號。只把附有貨幣單位的中文數字當成分界，跳過「一杯」和日期。
  if(/[零〇一二兩两三四五六七八九十百千萬万]/.test(clean)){
    for(const m of clean.matchAll(/[零〇一二兩两三四五六七八九十百千萬万]{1,18}/g)){
      const end=m.index+m[0].length;
      if(!/[十百千萬万]/.test(m[0])||/^[\s]*[元圓圆塊块日美港韓歐台]/.test(clean.slice(end))||UNIT.test(clean.slice(end)))continue;
      if(spokenPrice(clean.slice(Math.max(0,m.index-16),end)))ends.add(end);
    }
    // 「一百二十元蛋餅…」跨到下一筆時，通用收據辨識會把「元蛋」排除。
    for(const m of clean.matchAll(/[零〇一二兩两三四五六七八九十百千萬万]{1,18}\s*元/g)){
      const end=m.index+m[0].length;
      if(startsAnotherItem(clean,m.index,end))ends.add(end);
    }
    for(const m of amounts(clean)){
      if(m.currency&&!pieceCount(clean,...m.span)&&/[零〇一二兩两三四五六七八九十百千萬万]/.test(m.text))ends.add(m.span[1]);
    }
  }
  if(ends.size<2)return [s];
  const points=[...ends].sort((a,b)=>a-b);
  const out=[];
  let start=0;
  for(const [i,point] of points.slice(0,-1).entries()){
    // 金額在前時，品名要跟著前一筆。「65 元的奶茶和 10 元的茶葉蛋」。
    const gap=s.slice(point,points[i+1]);
    const name=/^(\s*的\s*\S{1,24}?)(?:\s*(?:和|跟|與|与|及|加上|再買|再买)\s*|\s+|(?=搭車|搭车|坐車|坐车|早餐|午餐|晚餐|買了|买了|付了|刷了|花了))/.exec(gap);
    if(name){
      const titleEnd=point+name[1].length;
      out.push(s.slice(start,titleEnd));
      start=point+name[0].length;
      continue;
    }
    const tail=/^\s*(?:用|刷)?(?:信用卡|刷卡|付現|現金)/.exec(s.slice(point));
    const end=point+(tail?.[0].length||0);
    out.push(s.slice(start,end));
    const joiner=/^\s*(?:跟|和(?!牛|風|风|平)|以及|還有|加上|外加)(?=.{1,24}(?:\d|十|百|元))/.exec(s.slice(end));
    start=end+(joiner?.[0].length||0);
  }
  out.push(s.slice(start));
  return out;
};
/** → [{ type, title, amount, currency?, category, account, to?, date, shop }]；一筆都看不出來回空陣列 */
export function readMany(text,unit=base(),defaultDate=null,bookId=null) {
  return readEntries(text,unit,defaultDate,bookId).rows;
}
// 合計只供核對，不讓它成為一筆交易，也不讓單筆快捷鍵略過核對。
export function readEntries(text,unit=base(),defaultDate=null,bookId=null) {
  return parseEntries(text,unit,defaultDate,bookId,false);
}
// 主動貼進記帳欄的清單要逐行核對。只讀一次歷史分類，保留跨行的日期及付款帳戶。
export function readList(text,unit=base(),defaultDate=null,bookId=null) {
  return parseEntries(text,unit,defaultDate,bookId,text.includes('\n'));
}
function parseEntries(text,unit,defaultDate,bookId,byLine) {
  if(dateProblem(text))return {rows:[]};
  const check=splitTotal(text,unit,byLine);
  if(!check&&standaloneTotal(text.trim().replace(/[。！!]+$/,''),unit))
    return {rows:[],problem:'合計只供核對，請補上交易明細。'};
  if(!check&&/[+＋].*[=＝]/.test(text))return {rows:[]};
  const {rows,missing}=readDetails(check?.text??text,unit,defaultDate,bookId,!!check,byLine);
  if(missing)return {rows:[],missing,problem:`請核對第 ${missing} 行的用途與金額。`};
  return {rows,totals:check?.totals,partial:!!rows.length&&notAnEntry(text)};
}
// 「我剛買了牙刷，花了 50 元」聽寫時常斷成兩段。只合併同一句、前段沒有價格、後段只有價錢的情況。
const paymentLead=/^(?:我)?(?:花了?|花費|花费|刷卡|刷了?|付了?|支付了?|付款了?|共花了?|收到(?:了)?|入[帳账]|[領领]到)?\s*(?=[￥¥$＄€₩£\d零一二兩两三四五六七八九十百千]|CN|JP|US|HK|NT|TWD)/i;
function followsItem(item,part,unit){
  if(!item||item.length>52||part.length>35||!/[\p{Script=Han}a-z]/iu.test(item))return false;
  const lead=paymentLead.exec(part);
  if(!lead)return false;
  const price=sum(part,unit);
  if(!price||price.span[0]!==lead[0].length)return false;
  if(!/^\s*[元圓圆]?\s*(?:刷卡|付現|現金)?$/.test(part.slice(price.span[1])))return false;
  const caption=withoutDates(item,dateSpans(item,today())).trim();
  return !!caption&&!sum(caption,unit);
}
function detailGroups(text,unit){
  const groups=[];
  const source=entryDates(text).replace(/(\d),(?=\d{3}(?!\d))/g,'$1');
  for(const sentence of source.split(/[\n；;。！!]+|然後|然后|還有|还有|另外|以及/)){
    const first=groups.length;
    for(const part of sentence.split(/[，,、]+/)){
      const line=part.trim();
      if(!line)continue;
      if(groups.length>first&&followsItem(groups.at(-1),line,unit))groups[groups.length-1]+=' '+line;
      else groups.push(line);
    }
  }
  return groups;
}
// 在有合計的清單裡，「筆記本75」與「API75」都能認出。只接受完整的內建品名加一個價格。
// 沒有合計時仍保留「便利貼」指令和未標明金額的型號。
function pricedName(line){
  const hit=/^([\p{Script=Han}a-z]{2,16})\s*\d{1,9}(?:\.\d{1,2})?$/iu.exec(line);
  return !!hit&&itemNames.has(fold(hit[1]));
}
function lineParts(text,unit,hasTotal) {
  const groups=detailGroups(text,unit);
  // 單筆用途與價格有時會分開唸，例如「兩杯咖啡，總共 80 元」。
  if(groups.length===2&&!splitTotal(text,unit)){
    const stated=standaloneTotal(groups[1],unit);
    if(stated?.amount>0)groups.splice(0,2,groups[0]+' '+groups[1].trim());
  }
  return groups.flatMap(line=>{
    // 英文的金額常出現在品名之前。只有連接詞兩邊都有數字時才切分。
    if(international(line)){
      const pieces=line.split(/\s+(?:and(?: then)?|then|그리고|그리고요)\s+|それから/i);
      return pieces.length>1&&pieces.every(s=>/\d/.test(s))?pieces:[line];
    }
    if(notAnEntry(line.trim())&&!(hasTotal&&pricedName(line.trim())))return [];
    return cut(line.trim());
  }).map(s=>s.trim()).filter(Boolean);
}
function readDetails(text,unit,defaultDate,bookId,hasTotal,byLine) {
  const out=[],all=accountsIn(text);
  let suggest;
  const classify=(title,type)=>(suggest??=classifier(bookId))(title,type);
  let day=validDate(defaultDate)?defaultDate:null,every=null;
  const lines=byLine?text.split('\n'):[text];
  for(const [i,line] of lines.entries()){
    if(!line.trim())continue;
    if(byLine&&!hasTotal&&standaloneTotal(line.trim().replace(/[。！!]+$/,''),unit))return {missing:i+1};
    const start=out.length;
    for (const input of lineParts(line,unit,hasTotal)) {
      // 備援的「名稱＋數字」也要排除計畫、問句和提醒。
      const named=hasTotal&&pricedName(input);
      if(!named&&notAnEntry(input))continue;
      const spans=dateSpans(input,today()),said=spans.length>0;
      if(said)day=spans[0].date;
      const p=withoutDates(input,spans).trim();
      if (!/\d|[十百千萬万]|[一二兩两三四五六七八九]\s*(?:元|圓|圆|塊|块|美金|美元|日圓|日幣)/.test(p)) { const a = accountsIn(p)[0]; if (a && /都|全部|用|刷/.test(p)) every = a.a.id; continue; }
      if(!named&&international(p)){
        const row=localDraft(p,unit,CODES);
        if(row){
          const hit=accountsIn(p)[0],kind=row.refundOf?'out':row.type;
          const category=classify(row.title,kind)||cats(kind).find(c=>c.id===row.category)?.id||null;
          out.push({...row,category,account:hit?.a.id||null,date:day||today()});
        }
        continue;
      }
      let r = read(p,unit,classify);
      if (!r) {
        const s = sum(p,unit) || trailingPrice(p);
        if (!s || !(s.value > 0) || s.value > 1e9 || /[？?]/.test(p)) continue;
        const type = got(p) || /^\s*[+＋]/.test(p) ? 'in' : 'out';
        const title = (p.slice(0, s.span[0]) + ' ' + p.slice(s.span[1]))
          .replace(/塊錢|塊|元|\$/g, ' ').replace(/^\s*[+＋]/, '').replace(/\s+/g, ' ').trim().replace(/[：:]$/, '').trimEnd();
        r = { type, title: title.slice(0, 40), amount: s.value, ...(s.currency && s.currency !== unit && { currency: s.currency }),
          category: classify(title, type), account: accountsIn(p)[0]?.a.id || null, date: dayIn(p) };
      }
      if(refund.test(p))Object.assign(r,{type:'in',refundOf:'external',category:classify(r.title,'out')});
      else if(possibleMove.test(p)&&r.type!=='move')r.transferHint=true;
      const { sure, ...e } = r, shop = e.type === 'out' ? shopIn(p) : ''; if (day) e.date = day; if (shop) { e.shop = shop; const rest = (e.title || '').replace(shop, '').replace(/^(?:在|去|買|的)+/, '').trim(); if (rest.length > 1) e.title = rest; } out.push(e);
    }
    if(byLine&&out.length===start)return {missing:i+1};
  }
  if(every)for(const e of out)if(!e.account&&e.type!=='move')e.account=every;
  const rows=out.length>1&&all.length===1&&/都|全部/.test(text)
    ? out.map(e=>({...e,account:e.account||all[0].a.id})):out;
  return {rows};
}
