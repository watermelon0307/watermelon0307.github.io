// 一句話 → 一筆收支。只認「已經花了、收到了」的說法；提醒、計畫、問句都不碰，留給待辦和芝芝。
//   read('昨天計程車 230 用信用卡') → { type:'out', title:'計程車', amount:230, category:'move', account, date, sure:0.95 }｜null
import { amounts, cnAmount } from '../../text/numbers.mjs';
import {fold} from '../../text/hans.mjs';
import {entryDates,international,localDraft,notPosted} from './entry-language.mjs';
import { today } from '../../core/time.mjs';
import { validDate } from './checks.mjs';
import { dateSpans,withoutDates } from './date-words.mjs';
import { cats, guessCat, classifier, accounts, base, CURRENCIES } from './data.mjs';

// 待入帳通知、尚在申請的退款都不代表款項已經發生。
const refund=/退款|退費|退费|退錢|退钱|退回(?:了)?(?:貨款|款項)|刷退|退刷/;
const possibleMove=/轉帳|轉賬|转账|提領|提款|領現|存入|轉到|轉出|轉入|匯到|還款|还款|(?:還|繳)(?:了)?(?:信用卡|卡費)/;
const unconfirmed=/(?:尚未|还没|還沒|還未|沒有|没|沒|未|等待|待|正在|准备|準備)(?:收[到款]?|到[帳賬账]?|繳|缴|付款|支付|處理|确认|確認|扣款|入帳|入账|退[款錢回费費]|匯款|轉帳)|退[款费費](?:中|申請|申请|處理|处理|待[審审])|(?:申請|申请)(?:了)?(?:退|取消)|(?:交易|付款|支付|轉帳|轉賬|转账|扣款|匯款|退款|訂單|订单)(?:已經?|已)?(?:失敗|失败|取消|撤銷|撤销|關閉|关闭)|(?:取消|撤銷|撤销)(?:了)?(?:訂單|订单|交易|支付)/;
const NOT_YET = /[？?]|多少|幾|提醒|記得|記住|別忘|要(?:買|付|繳|去|存|還|交|花)|想(?:買|要|去)|打算|計畫|預算|每(?:個)?(?:月|週|天|年)|明天|明日|明早|明晚|後天|預計|下(?:週|個月|星期)|目標|如果|^(?:請|幫我)?(?:加|新增|建立|寫|開)?(?:一?[個則篇筆張])?(?:待辦|日程|行程|筆記|備忘|便利貼|專案|手帳|提醒|任務)/;
const SPENT = /花了?|付了?|繳了?|刷了?|買了|請客|加值|訂了|儲值/, GOT = /^紅包|收到|拿到|入帳|入账|進帳|进账|領到|领到|賺了?|赚了?|薪水|薪資|薪资|獎金|奖金|年終|退款|退稅|利息|股利|稿費|收入|賣掉|中獎|零用錢|壓歲錢/, MOVE = /轉(?:帳|了|到|去|給)?|提款|領錢|提領|領了?現金|存(?:到|進|入|了)|還(?:了)?(?:信用卡|卡費)|繳(?:了)?(?:信用卡|卡費)/;
const UNIT = /^\s*(?:分鐘|分|小時|點|時|頁|次|杯|瓶|公斤|公克|kg|g|ml|毫升|cc|公里|km|公尺|m|步|下|個|字|人|歲|%|％|：|:|\/|／|-|年|月|日|號|天|週|集|章|題|組|張|本|件|份|樓|度|折|倍|台|隻|顆|片|集|期|班|桌|位|名|排)/i;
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
function sum(t,unit) {
  const l = amounts(t).filter((x) => x.value > 0 && !UNIT.test(t.slice(x.span[1]))); if (l.length) { const m = l.at(-1); return { value: m.value, currency: currencyIn(t,m,unit), span: m.span, sure: !!m.currency }; }
  const m = /(?:^|[^\d.\-/:：])(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)(?![\d.,/:：-])/g; let x, last = null; while ((x = m.exec(t))) { const a = x.index + x[0].length - x[1].length, b = a + x[1].length; if (!UNIT.test(t.slice(b))) last = { value: +x[1].replace(/,/g, ''), currency: null, span: [a, b], sure: false }; }
  if (!last && SPENT.test(t)) { const c = /[一二兩三四五六七八九]?[十百千萬][一二兩三四五六七八九十百千萬零]*/.exec(t), v = c && cnAmount(c[0]); if (v >= 10 && !UNIT.test(t.slice(c.index + c[0].length))) last = { value: v, currency: null, span: [c.index, c.index + c[0].length], sure: false }; }   // 花了一千二
  const cur = last && CURRENCIES.find((c) => c.id !== 'TWD' && t.includes(c.name)); return last && cur ? { ...last, currency: cur.id, name: cur.name, sure: true } : last;
}
export function read(text,unit=base(),classify=guessCat) {
  const input=String(text||'').trim();
  if(!input||input.length>80||notPosted(input)||/\n/.test(input)||unconfirmed.test(input)||NOT_YET.test(input))return null;
  // 多語輸入會先在錢包核對。不要讓一般聊天的單筆捷徑繞過日期和退款檢查。
  if(international(input)&&(/[ぁ-んァ-ン가-힣円]/.test(input)||entryDates(input)!==input||/\b(?:refund|transfer|salary|payment|spent|paid|received|earned|income)\b/i.test(input)))return null;
  const T=today(),spans=dateSpans(input,T);
  if(spans.some(x=>!x.date)||spans.length>1)return null;
  const src=withoutDates(input,spans).trim();
  const s = sum(src,unit); if (!s || !(s.value > 0) || s.value > 1e9) return null;
  const plus = /^\s*[+＋]/.test(src), acc = accountsIn(src), type = MOVE.test(src) && !SPENT.test(src.replace(/繳(?:了)?(?:信用卡|卡費)/, '')) ? 'move' : plus || GOT.test(src) ? 'in' : 'out';
  let t = src.slice(0, s.span[0]) + ' ' + src.slice(s.span[1]); if (s.name) t = t.replace(s.name, ' '); for (const h of acc) t = t.replace(new RegExp(`(?:用|從|刷|以|付|到|進|去)?${h.w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:付|刷|裡|扣)?`), ' ');
  t = t.replace(/^剛/, ' ').replace(/總共|一共|共|大概|大約|差不多|用信用卡|刷卡|付現|用現金/g, ' ').replace(/^\s*[+＋]/, '').replace(/(?:我)?(?:花了?|付了?|繳了?|刷了?|買了|收到|領到|入帳|進帳|賺了?)/g, ' ').replace(/[，,。.、；;！!：:$＄]+/g, ' ').replace(/(?:塊錢|塊|元|圓)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:了|的|在|去)\s*/, '');
  // 數量詞包住價格時只取實際品項。「買了一杯 65 元的奶茶」記為「奶茶」。
  t=t.replace(/^(?:買)?(?:一|1)(?:杯|份|碗|包|瓶|盒|件|張|本|個|袋)\s*的\s*(?=\S)/, '').replace(/^買(?:一|1)(?:件|張|本|杯|碗|袋|份)(?=\S)/,'');
  const more = { amount: s.value, ...(s.currency && s.currency !== unit && { currency: s.currency }), date: spans[0]?.date||T };
  if(refund.test(src)){
    return {type:'in',title:t.slice(0,40)||'退款',...more,refundOf:'external',category:classify(t,'out'),account:acc[0]?.a.id||null,sure:.92};
  }
  if (type === 'move') {
    const L = accounts(), of = (k) => L.find((a) => a.type === k), draw = DRAW.test(src), bank = of('bank') || of('save'); if (!acc.length && !draw) return null;
    let from = null, to = null; if (draw) { from = acc.find((h) => h.a.type !== 'cash')?.a || bank; to = of('cash'); } else if (CARD.test(src)) { to = acc.find((h) => h.a.type === 'card')?.a || of('card'); from = acc.find((h) => h.a !== to)?.a || bank; } else { from = /從/.test(src) || !/到|進|存|給/.test(src) || acc.length > 1 ? acc[0].a : null; to = acc.find((h) => h.a !== from)?.a; from ||= bank && bank !== to ? bank : of('cash') || null; }
    return from && to && from !== to ? { type, title: '', ...more, account: from.id, to: to.id, sure: 0.94 } : null;
  }
  const category = classify(t || src, type) || (type === 'in' ? classify(src, 'in') : null), short = src.length <= 24 && (t.match(/\d+/g) || []).length <= 1, verb = SPENT.test(src) || GOT.test(src) || plus;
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
export function shopIn(t) { const low = String(t).toLowerCase(), hit = SHOPS.filter((s) => low.includes(s.toLowerCase())).sort((a, b) => b.length - a.length)[0]; if (hit) return hit; return /(?:在|去)([\u4e00-\u9fffA-Za-z0-9]{2,10}?)(?:買|吃|喝|花|付|刷|看)/.exec(t)?.[1] || ''; }
const CODES=new Set(CURRENCIES.map(c=>c.id));
const NUM = /(?:nt\$|\$|＄)?\s*(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?\s*(?:塊錢|塊|元|圓|日圓|日幣|美元|美金|歐元|韓元)?/gi;
const cut = (s) => { // 「早餐 65 咖啡 80」中間沒有標點：在每個金額後面切開
  const clean=withoutDates(s,dateSpans(s,today()),'□');
  const at = []; let m; NUM.lastIndex = 0; while ((m = NUM.exec(clean))) { const end = m.index + m[0].length; if (!UNIT.test(s.slice(end)) && !/[\d/:.\-]$/.test(s.slice(0, m.index).trimEnd().slice(-1) === '$' ? '' : s.slice(0, m.index).slice(-1))) at.push(end); } if (at.length < 2) return [s]; const out = []; let i = 0; at.forEach((e, k) => { const tail = /^\s*(?:用|刷)?(?:信用卡|刷卡|付現|現金)/.exec(s.slice(e)); const end = k === at.length - 1 ? s.length : e + (tail?.[0].length || 0); out.push(s.slice(i, end)); i = end; }); return out.filter((x) => x.trim());
};
/** → [{ type, title, amount, currency?, category, account, to?, date, shop }]；一筆都看不出來回空陣列 */
export function readMany(text,unit=base(),defaultDate=null,bookId=null) {
  if(dateProblem(text))return [];
  const groups=entryDates(text).replace(/(\d),(?=\d{3}(?!\d))/g,'$1')
    .split(/[\n，,、；;。！!]+|然後|然后|還有|还有|另外|以及/);
  const out=[],all=accountsIn(text);
  let suggest;
  const classify=(title,type)=>(suggest??=classifier(bookId))(title,type);
  const parts=groups.flatMap(line=>{
    // 英文的金額常出現在品名之前。只有連接詞兩邊都有數字時才切分。
    if(international(line)){
      const pieces=line.split(/\s+(?:and(?: then)?|then|그리고|그리고요)\s+|それから/i);
      return pieces.length>1&&pieces.every(s=>/\d/.test(s))?pieces:[line];
    }
    return cut(line.trim());
  }).map(s=>s.trim()).filter(Boolean);
  let day=validDate(defaultDate)?defaultDate:null,every=null;
  for (const input of parts) {
    // 備援的「名稱＋數字」也要排除計畫、問句和提醒。
    if(unconfirmed.test(input)||NOT_YET.test(input)||notPosted(input))continue;
    const spans=dateSpans(input,today()),said=spans.length>0;
    if(said)day=spans[0].date;
    const p=withoutDates(input,spans).trim();
    if (!/\d|[一二兩三四五六七八九]?[十百千萬]/.test(p)) { const a = accountsIn(p)[0]; if (a && /都|全部|用|刷/.test(p)) every = a.a.id; continue; }
    if(international(p)){
      const row=localDraft(p,unit,CODES);
      if(row){
        const hit=accountsIn(p)[0],kind=row.refundOf?'out':row.type;
        const category=classify(row.title,kind)||cats(kind).find(c=>c.id===row.category)?.id||null;
        out.push({...row,category,account:hit?.a.id||null,date:day||today()});
      }
      continue;
    }
    let r = read(p,unit,classify); if (!r) { const s = sum(p,unit) || (() => { const m = /(\d+(?:\.\d{1,2})?)\s*$/.exec(p); return m && !UNIT.test(p.slice(m.index + m[1].length)) ? { value: +m[1], currency: null, span: [m.index, p.length] } : null; })(); if (!s || !(s.value > 0) || s.value > 1e9 || /[？?]/.test(p)) continue; const type = GOT.test(p) || /^\s*[+＋]/.test(p) ? 'in' : 'out', title = (p.slice(0, s.span[0]) + ' ' + p.slice(s.span[1])).replace(/塊錢|塊|元|\$/g, ' ').replace(/^\s*[+＋]/, '').replace(/\s+/g, ' ').trim(); r = { type, title: title.slice(0, 40), amount: s.value, ...(s.currency && s.currency !== unit && { currency: s.currency }), category: classify(title, type), account: accountsIn(p)[0]?.a.id || null, date: dayIn(p) }; }
    if(refund.test(p))Object.assign(r,{type:'in',refundOf:'external',category:classify(r.title,'out')});
    else if(possibleMove.test(p)&&r.type!=='move')r.transferHint=true;
    const { sure, ...e } = r, shop = e.type === 'out' ? shopIn(p) : ''; if (day) e.date = day; if (shop) { e.shop = shop; const rest = (e.title || '').replace(shop, '').replace(/^(?:在|去|買|的)+/, '').trim(); if (rest.length > 1) e.title = rest; } out.push(e);
  } if (every) for (const e of out) if (!e.account && e.type !== 'move') e.account = every; return out.length > 1 && all.length === 1 && /都|全部/.test(text) ? out.map((e) => ({ ...e, account: e.account || all[0].a.id })) : out;
}
