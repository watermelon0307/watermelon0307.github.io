import {textFilter} from './text-filter.mjs';
import {batch} from '../../core/lib.mjs';
import {fold} from '../../text/hans.mjs';
import {exchange,planKinds,priceContext,pricePlan,savedValue,movement,rawPlan} from './plan-currency.mjs';
export {rawPlan};
import {currentDay} from './rollover.mjs';
import {ACC,cardLook,accountLoan} from './account-fields.mjs';
import {bankFields,checkedLabel,safeFields,linkedId,isBank,cycle,statementOf} from './bank-model.mjs';
// 收支的資料與算法。expense 的 amount 一律是正數，方向看 type：out 支出、in 收入、move 轉帳（account → to）。
// 外幣那筆另外存當時的匯率 rate（1 外幣＝多少 rateTo），之後改匯率不會動到舊帳；沒有匯率的不算進總額，畫面會說有幾筆。
//   expense { type, amount, currency, rate?, rateTo?, category, account, to?, date, time?, title, note, receipt, projectId, fixId? }
//           shop 店家, tags, need 這筆是不是必要（沒寫就看分類）, refundOf 退哪一筆（從支出扣掉，不算收入）, invoice 發票號碼, items 明細, split／payer／settle／bookId 見 split.mjs
//   account { type, start 期初餘額, currency（點數是 'pt:單位'）, order, closed, group, look 封面, hide 藏餘額, limit／close／due 信用卡額度與結帳繳款日, checks 對帳紀錄 }　budget { cat:'all'|分類, amount }
//   sub     { as:'fixed'|'sub'|'plan', type, amount, currency, category, account, to?, every:{ unit:'week'|'month'|'year', n }, start 第一次, next 下一次, end, times 共幾期, auto, remind 提前幾天, paused }
//           訂閱另有 grp trial url prices ended share uses alt；分期另有 total paid0 firstAmt
import { validDate } from './checks.mjs';
import {accountDay,atAccount,byAccountDay} from './account-dates.mjs';
export {accountDay};
import { catalogueFor, suggestPath } from './catalog.mjs';
import {captured,freezePosting} from './posting.mjs';
import {moneyValue} from './calc.mjs';
import { currencies, currencyIndex, digits, rounded } from './currencies.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { today, hm, addDays, addMonths, endOfMonth, diffDays, daysOf } from '../../core/time.mjs';
import {familySplit,shareCost,recurringCost,perYear,oneTime,occurrenceIndex} from './recurring.mjs';
import { mine, paidByMe, paidAmount, bookOf, meOf, sharesOf } from './split.mjs';
import {shut,bookShut,ready as lockReady} from './lock.mjs';

// 首次載入時先等本機帳本鎖檢查完，避免快速啟動把尚未讀取當成已上鎖。
await lockReady;

export const readable = e => {
  if (!e || e.deletedAt || shut()) return false;
  if(e.kind==='lbook')return !bookShut(e);
  if (!e.bookId) return true;
  const b=bookOf(e.bookId);
  return b?.kind==='lbook' && !b.deletedAt && !bookShut(b);
};
export const editable = e => readable(e) && (!e.bookId || !bookOf(e.bookId).archived && bookOf(e.bookId).role !== 'view');

// 標籤、同名分類和常用交易只參考同一本可見帳本，空白與 null 均代表個人帳本。
export function allowsSuggestions(bookId) {
  if(veiled())return false;
  const b=bookOf(bookId);
  return !bookId || (b?.kind==='lbook'&&!b.secret&&!b.locked&&!b.archived&&readable(b));
}
const visibleIn=(o,bookId)=>(o.bookId||null)===(bookId||null)&&
  !o.secret&&!o.locked&&!o.archived&&readable(o);
export function suggestedHistory(bookId,rows=store.all('expense',{archived:false})) {
  return allowsSuggestions(bookId)?rows.filter(o=>visibleIn(o,bookId)):[];
}
export function tagRecords(bookId,rows) {
  return suggestedHistory(bookId,rows).filter(o=>o.tags?.length);
}

// ── 分類 ── words：一句話裡出現這些就猜是這一類
const C = (id, name, icon, tint, words = '') => ({ id, name, icon, tint, words });
export const CATS = {
  out: [
    C('food', '餐飲', 'utensils', 'cheese', '早餐 早午餐 午餐 晚餐 宵夜 便當 吃飯 火鍋 拉麵 壽司 牛肉麵 餐廳 小吃 麥當勞 肯德基 披薩 漢堡 自助餐 飯糰 滷味 鹽酥雞 聚餐 燒肉 水餃 炒飯 麵包 小火鍋'),
    C('drink', '飲料點心', 'cup-soda', 'caramel', '咖啡 拿鐵 美式 飲料 奶茶 珍奶 手搖 果汁 茶飲 蛋糕 甜點 點心 零食 冰淇淋 餅乾 巧克力 星巴克 下午茶 甜甜圈'),
    C('daily', '日用', 'shopping-basket', 'matcha', '日用品 衛生紙 洗髮精 沐浴乳 洗衣精 牙膏 超市 全聯 家樂福 好市多 買菜 雜貨 水果 雞蛋 牛奶 蔬菜 便利商店 超商 垃圾袋'),
    C('move', '交通', 'bus', 'sea', '搭車 乘車 坐車 搭計程車 捷運 公車 計程車 小黃 高鐵 火車 台鐵 客運 加油 停車 悠遊卡 車票 車資 油錢 過路費 機車 騎車 共享單車 uber'),
    C('shop', '購物', 'shopping-bag', 'strawberry', '衣服 褲子 外套 鞋子 包包 帽子 耳機 手機殼 網購 蝦皮 化妝品 保養品 藥妝 飾品 手錶 相機 鍵盤 電腦'),
    C('fun', '娛樂', 'ticket', 'taro', '電影 演唱會 遊戲 課金 唱歌 展覽 門票 桌遊 音樂會 串流 樂園 公仔 扭蛋 密室 netflix spotify youtube disney'),
    C('home', '居家', 'home', 'cocoa', '房租 租金 房貸 水費 電費 水電 瓦斯 管理費 家具 家電 修理 維修 打掃'),
    C('phone', '通訊', 'smartphone', 'sea', '電話費 網路費 手機費 電信 月租 漫遊 儲值卡'),
    C('health', '醫療', 'stethoscope', 'strawberry', '看醫生 掛號 診所 牙醫 藥局 感冒藥 健身房 保健品 維他命 健檢 眼鏡 醫院'),
    C('study', '學習', 'book-open', 'taro', '課程 學費 文具 補習 教材 影印 報名費 買書 書店 考試費 筆記本'),
    C('gift', '人情', 'gift', 'strawberry', '禮物 請客 捐款 白包 包紅包 伴手禮 孝親 給媽媽 給爸爸 給家裡'),
    C('trip', '旅行', 'plane', 'sea', '機票 住宿 飯店 民宿 旅館 簽證 行李 旅遊'),
    C('pet', '寵物', 'paw-print', 'caramel', '貓砂 飼料 罐頭 獸醫 貓糧 狗糧 寵物'),
    C('beauty', '美妝', 'sparkles', 'strawberry', '精華液 面膜 乳霜 香水 唇膏 精華 保養 卸妝'),
    C('collect', '二次元', 'star', 'taro', '周邊 立牌 徽章 娃娃 同人誌'),
    C('gaming', '遊戲', 'gamepad-2', 'sea', '遊戲購買 DLC 月卡 造型 遊戲點數'),
    C('digital', '數位服務', 'cloud', 'sea', 'AI 影音 雲端 音樂訂閱 軟體 授權費 訂閱費'),
    C('dev', '專案開發', 'code', 'taro', 'API token 伺服器 主機費 網域 素材費 語音生成 生圖'),
    C('plants', '植物', 'sprout', 'matcha', '花盆 介質 園藝用品 花土 盆栽 肥料'),
    C('fee','帳戶費用','receipt','caramel','手續費 年費 帳戶費'),
    C('other', '其他', 'shapes', 'gray')
  ],
  in: [
    C('pay', '薪水', 'banknote', 'matcha', '薪水 薪資 月薪 工資 發薪'), C('bonus', '獎金', 'sparkles', 'cheese', '獎金 年終 分紅 紅利 中獎 發票中獎'), C('side', '接案', 'briefcase', 'caramel', '接案 稿費 兼職 打工 外快 委託 賣掉 賣出'),
    C('pocket', '零用', 'hand-coins', 'strawberry', '零用錢 紅包 生活費 壓歲錢'), C('refund', '退款', 'undo-2', 'sea', '退款 退費 退稅 報帳 退貨 補助'), C('invest', '投資', 'trending-up', 'taro', '利息 股利 配息 股息'), C('gain', '其他', 'shapes', 'gray')
  ]
};
export const cats = (type = 'out') => settings.get('ledger.cats', {})[type === 'in' ? 'in' : 'out'] || CATS[type === 'in' ? 'in' : 'out'];
/** 這筆算必要還是想要：自己標過的先，再看分類 */
const NEED = new Set(['food', 'daily', 'move', 'home', 'phone', 'health', 'study', 'pet']);
export const catNeed = (c) => c.need ?? NEED.has(c.id), needOf = (e) => e.need ?? catNeed(catOf(e.category, 'out'));
export const setCats = (type, list) => settings.set('ledger.cats', (o = {}) => { const n = { ...o }; if (list) n[type] = list; else delete n[type]; return Object.keys(n).length ? n : undefined; });
const NONE = { id: null, name: '未分類', icon: 'receipt', tint: 'gray' };
// 舊資料和自動化寫進來的可能是中文名稱
export const catOf = (id, type = 'out') => { if (!id) return NONE; const all = [...cats(type), ...cats(type === 'in' ? 'out' : 'in'), ...CATS.out, ...CATS.in]; return all.find((c) => c.id === id) || all.find((c) => c.name === id) || { ...NONE, id, name: String(id) }; };
const wordsOf = (c) => [c.name, ...(c.words || CATS.out.concat(CATS.in).find((x) => x.id === c.id)?.words || '').split(/[\s、,，]+/)].filter((w) => w.length > 1);
/** 從名稱猜分類：以前同一個名稱用過的先，再看關鍵字（比較長的字優先） */
export function classifier(bookId=null) {
  const past=new Map(), rules=new Map();
  for(const e of suggestedHistory(bookId)){
    if(!e.title||!e.category||!e.date||e.refundOf||e.adjust||e.type==='move')continue;
    const key=e.type+'|'+fold(e.title.trim()), last=past.get(key);
    if(!last||byNew(e,last)<0)past.set(key,e);
  }
  return (text,type='out')=>{
    const t=fold(String(text||'').trim());
    if(!t)return null;
    const e=past.get(type+'|'+t);
    if(e&&store.peek(e.id)===e&&allowsSuggestions(bookId)&&visibleIn(e,bookId))return e.category;
    if(!rules.has(type))rules.set(type,cats(type).flatMap(c=>[...wordsOf(c),...catalogueFor(c.id).flatMap(x=>[x.sub,x.item])].map(word=>({id:c.id,word:fold(word)}))).sort((a,b)=>b.word.length-a.word.length));
    return rules.get(type).find(x=>t.includes(x.word))?.id||null;
  };
}
export const guessCat=(text,type='out',bookId=null)=>classifier(bookId)(text,type);

// ── 錢 ──
export const CURRENCIES = currencies;
export const isPoint = (cur) => String(cur || '').startsWith('pt:');
export const base = () => settings.get('ledger.currency', 'TWD'), curOf = (id) => currencyIndex.get(id) || (isPoint(id) ? { id, name: id.slice(3), sign: '' } : { id, name: id, sign: id + ' ' }), whole = (cur) => digits(cur) === 0;
/** 金額遮起來：畫面上的數字換成圓點，真正的數字不動 */
export const veiled = () => settings.get('ledger.veil', false) || shut();
export const round = (n, cur = base()) => rounded(n,cur);
export const plain = (n, cur = base()) => { const v = round(Math.abs(n || 0), cur); return `${round(n || 0, cur) < 0 ? '−' : ''}${curOf(cur).sign}${v.toLocaleString('en-US', { minimumFractionDigits: whole(cur) || Number.isInteger(v) ? 0 : digits(cur) })}${isPoint(cur) ? ' ' + curOf(cur).name : ''}`; };
// 介面已選人民幣時，日圓另外標明。保留匯出用的完整幣別記號。
export function displayMoney(n,cur,sign,hide=false){
  if(hide||veiled())return sign+'••••';
  const value=plain(n,cur),original=curOf(cur).sign;
  return original&&sign!==original?value.replace(original,()=>sign):value;
}
export function displaySign(cur=base()){
  if(base()==='CNY'){
    if(cur==='CNY')return '¥';
    if(cur==='JPY')return 'JPY ';
  }
  return curOf(cur).sign;
}
export const fmt=(n,cur=base())=>displayMoney(n,cur,displaySign(cur));
export const rateFor = (cur) => (cur === base() ? 1 : settings.get('ledger.rates', {})[cur]?.r || null);
export const setRate = (cur, r) => settings.set('ledger.rates', (o = {}) => { const n = { ...o }; if (Number.isFinite(r) && r > 0) n[cur] = { r, at: today() }; else delete n[cur]; return Object.keys(n).length ? n : undefined; });
/** 換成主要幣別；沒有匯率回 null */
export function toBase(e, n) { const b = base(), c = e.currency || b; if (c === b) return n; const r = e.rate && e.rateTo === b ? e.rate : rateFor(c); return r ? n * r : null; }
/** 這筆算在我身上的錢。分帳只算自己那份 */
export const inBase = (e) => toBase(e, mine(e));
/** 換成某個幣別（共同帳本用），換不了回 null */
export function inCur(e, n, cur) { if ((e.currency || base()) === cur) return n; if(e.rate && e.rateTo===cur)return n*e.rate; const v = toBase(e, n), r = cur === base() ? 1 : rateFor(cur); return v == null || !r ? null : v / r; }

// ── 一筆 ──
export const byNew = (a, b) => b.date.localeCompare(a.date) || (b.time || '').localeCompare(a.time || '') || b.createdAt.localeCompare(a.createdAt);
export const nameOf = (e) => e.title || (e.settle ? '還錢' : e.type === 'move' ? '轉帳' : catOf(e.category, e.type).name);
// 共同帳本裡和我有關的也算進自己的收支；帳本可以關掉
export const personal = (e) => { if (isPoint(e.currency)) return false; if(e.kind==='lbook')return !bookShut(e);
  if (!e.bookId) return true; const b = bookOf(e.bookId); if (!b || b.deletedAt || b.count === false || b.financeProject) return false; return e.settle ? e.settle.from === b.me || e.settle.to === b.me : mine(e) > 0; };
/** 挑出一段時間的紀錄。book 給 id 只看那一本，沒給就是自己的收支 */
export function pick({ from, to, type, cat, account, project, q, search, book, tag, shop, need, fixed } = {}) {
  // q 是既有工具的單欄字串查詢。畫面傳 search 才用跨欄搜尋，不擴大工具讀取的範圍。
  const s=q?.trim().toLowerCase(),match=textFilter(search),all=store.all('expense',{archived:false});
  const source=account?atAccount(all,account):all;
  return source.filter(e=>{
    const d=accountDay(e,account);
    if(!d||from&&d<from||to&&d>to||!readable(e))return false;
    if(book?e.bookId!==book:!account&&!personal(e))return false;
    const include=(!tag || e.tags?.includes(tag)) && (!shop || e.shop === shop) && (need == null || (e.type === 'out' && needOf(e) === need)) && (fixed == null || (e.type === 'out' && !!e.fixId === fixed)) && (!type || e.type === type) && (!cat || catOf(e.category, e.type).id === cat) && (!project || e.projectId === project);
    if(!include||(!s&&!match))return include;
    const fields=[e.title, e.shop, e.note, e.invoice, ...(e.categoryPath||[]), ...(e.items||[]).map(x=>x.name), catOf(e.category, e.type).name, ...(e.tags || [])];
    if(s&&!fields.some(x=>String(x||'').toLowerCase().includes(s)))return false;
    return !match||match(fields,d);
  }).sort(account?byAccountDay(account):byNew);
}
export function total(list) { const r = { out: 0, in: 0, net: 0, miss: 0, n: list.length }; for (const e of list) { if (e.type === 'move') continue; const v = inBase(e); if (v == null) { r.miss++; continue; } if (e.refundOf) r.out -= v; else r[e.type === 'in' ? 'in' : 'out'] += v; } r.net = r.in - r.out; return r; }
export function byCat(list, type = 'out') { const m = new Map(); let all = 0; for (const e of list) { const back = !!e.refundOf; if ((back ? 'out' : e.type) !== type) continue; const v = inBase(e); if (v == null) continue; const c = catOf(e.category, type), g = m.get(c.name) || { cat: c, amount: 0, n: 0 }; g.amount += back ? -v : v; if (!back) g.n++; all += back ? -v : v; m.set(c.name, g); } return [...m.values()].filter((g) => g.amount > 0).map((g) => ({ ...g, part: all > 0 ? Math.min(1, g.amount / all) : 0 })).sort((a, b) => b.amount - a.amount); }
export function byDay(list,account){
  const by=new Map();
  for(const e of list){
    const d=accountDay(e,account);
    if(!by.has(d))by.set(d,[]);
    by.get(d).push(e);
  }
  return [...by];
}
const clean = (v) => { const { id, ...o } = v, cur = o.currency || base(), r = cur === base() && !o.rateTo ? null : o.rate || rateFor(cur); return { ...o, currency: cur, amount: round(o.amount, cur), rate: r, rateTo: r ? (o.rate && o.rateTo || base()) : null, title: (o.title || '').trim(), note: (o.note || '').trim(), ...(o.type === 'move' ? { category: null } : { to: null }), ...(o.shop != null && { shop: String(o.shop).trim().slice(0, 40) }) }; };
// 編輯或復原交易時，原消費和所有已入帳的退款必須仍能對上日期、幣別和可退餘額。
export const feeParent=e=>e?.feeFor||e?.bankFeeFor||e?.incomeFeeFor||null;
export const linkedFees=id=>id?store.where('expense',e=>feeParent(e)===id&&readable(e)):[];
function validateFee(fee,parent){
  const type=fee.feeFor?'move':fee.incomeFeeFor?'in':'out';
  if(fee.type!=='out'||fee.refundOf||fee.split||parent?.type!==type||parent.deletedAt||parent.refundOf||
    feeParent(parent)||!editable(parent)||(parent.account||null)!==(fee.account||null)||
    (parent.bookId||null)!==(fee.bookId||null)||parent.currency!==fee.currency||parent.date!==fee.date)
    throw Error('這筆有關聯的手續費，請先核對日期、帳戶、幣別及帳本。');
  if(fee.incomeFeeFor&&fee.amount>parent.amount)throw Error('手續費不可超過這筆收入。');
}
export function verifyEntry(v,prev){
  if(!Number.isFinite(v.amount)||v.amount<=0||v.amount>1e12)throw Error('請核對金額和幣別的小數位數');
  if(!validDate(v.date)||v.targetDate!=null&&!validDate(v.targetDate))throw Error('請核對交易日期');
  if(prev&&!editable(prev)||v.bookId&&!editable(v))throw Error('帳本已上鎖或無法編輯');
  for(const text of [v.title,v.note,v.shop,v.cost?.model,v.cost?.feature,v.cost?.tier,v.invoice,v.supplement,v.reference,v.originalRef,v.targetReference,v.targetInvoice,
    ...(v.tags||[]),...(v.categoryPath||[]),...(v.items||[]).map(row=>row?.name),...(v.split?.lines||[]).map(row=>row?.name)]){
    if(text)checkedLabel(text);
  }
  if(feeParent(v))validateFee(v,store.peek(feeParent(v)));
  if(prev&&!feeParent(prev)){
    for(const f of linkedFees(prev.id)){
      // 轉帳編輯器會一併更新兩邊帳戶、幣別與手續費。
      if(f.feeFor&&v.type==='move')continue;
      validateFee(f,v);
    }
  }
  // 選完帳戶之後仍可能在另一個視窗封存。舊單可改備註，新單不可寫到已停用的帳戶。
  for(const id of [v.account,v.to])if(id&&id!==prev?.account&&id!==prev?.to){
    const a=store.get(id);
    if(a?.kind!=='account'||a.deletedAt||a.closed||a.archived)throw Error('帳戶已停用，請換一個可用帳戶。');
  }
  const project=v.bookId&&bookOf(v.bookId)?.financeProject;
  if(project&&!prev){
    const p=store.get(project);
    if(p?.kind!=='project'||p.archived||p.deletedAt)throw Error('專案已移除或帳本已上鎖');
  }
  if(prev&&prev.bookId!==v.bookId&&(project||prev.bookId&&bookOf(prev.bookId)?.financeProject))
    throw Error('專案帳目不能移到其他帳本');
  if(project&&(project!==v.projectId||v.account||v.to||v.split||v.type==='move'||isPoint(v.currency)))
    throw Error('專案帳本只能記專案收支，不能連到個人帳戶');
  const orderId=prev?.orderId||v.orderId,order=orderId&&store.get(orderId);
  if(order?.kind==='moneyorder'&&!order.deletedAt&&
    (v.type!=='out'||v.amount!==order.amount||v.currency!==order.currency||v.split||v.bookId||v.date<order.date))
    throw Error('請先在訂單解除配對，再修改金額、幣別、日期或帳本。');
  const source=prev?.refundOf||v.refundOf;
  if(source&&v.type!=='in')throw Error('退款必須保留為退回的款項');
  if(source&&source!=='external'){
    const old=store.get(source);
    if(old?.kind!=='expense'||!editable(old)||old.type!=='out'||v.date<old.date||
      old.currency!==v.currency||(v.bookId||null)!==(old.bookId||null))throw Error('請核對原消費、日期、帳本和幣別');
    const paid=refundsOf(source).filter(o=>o.id!==prev?.id&&o.id!==v.id).reduce((n,e)=>n+e.amount,0);
    if(round(paid+v.amount,v.currency)>old.amount)throw Error('超過原交易可退餘額');
  }
  if(prev){
    const refunds=refundsOf(prev.id);
    if(refunds.length&&(v.type!=='out'||v.currency!==prev.currency||v.amount<round(refunded(prev.id),v.currency)||
        refunds.some(r=>r.date<v.date)||(v.bookId||null)!==(prev.bookId||null)))throw Error('這筆已有退款，請核對日期、幣別及已退金額。');
  }
}
export function canDrop(e){
  return e?.kind==='expense'&&editable(e)&&!refundsOf(e.id).length&&(!e.orderId||!store.get(e.orderId)||store.get(e.orderId).deletedAt);
}
// 調整交易的實際進出後，原本的銀行核對結果不再適用。重新分類或補備註則保留。
const statementFields=['type','amount','date','currency','account','to','targetCur','targetAmount','targetDate','targetReference','targetInvoice','rate','rateTo','reference','invoice','refundOf','bookId'];
function clearChecks(e){
  if(e?.checked&&Object.keys(e.checked).length)store.update(e.id,{checked:null},{label:'重新核對交易'});
}
export function save(v) {
  const parent=feeParent(v)||v.id&&feeParent(store.peek(v.id)||{});
  return parent?store.tx('更新手續費',()=>saveEntry(v)):saveEntry(v);
}
function saveEntry(v) {
  if(shut())throw Error('請先解鎖起司錢包。');
  const o = clean({ type: 'out', date: today(), ...safeFields(v) });
  const prev=v.id&&store.peek(v.id);
  // 手動更正入帳額另有確認流程，匯入和一般表單不能夾帶任意的帳戶扣款數字。
  delete o.posting;
  delete o.separateReview;delete o.separateCount;
  // 「分開保留」只適用於當時核對過的同一組消費。更正金額、歸屬或辨識欄位後重新提醒。
  if(prev?.separateReview&&[...statementFields,'title','category','shop','time','paperKey','projectId'].some(
    k=>Object.hasOwn(o,k)&&(prev[k]??null)!==(o[k]??null)))
    Object.assign(o,{separateReview:null,separateCount:null});
  if(prev?.type==='move'){
    if(o.type!=='move'||Object.hasOwn(o,'to')&&o.to!==prev.to)
      Object.assign(o,{targetDate:o.type==='move'&&o.targetDate||null,targetInvoice:null,targetReference:null,pairedDraftId:null});
    if(o.type!=='move')Object.assign(o,{targetAmount:null,targetCur:null});
    if(o.type!=='move'||Object.hasOwn(o,'account')&&o.account!==prev.account)o.reference=null;
  }
  const assigned=(o.bookId||prev?.bookId)&&bookOf(o.bookId||prev?.bookId)?.financeProject;
  if(assigned&&!o.projectId)o.projectId=assigned;
  const entry={...prev,...o};
  verifyEntry(entry,prev);
  if((entry.account&&entry.type!=='move')||prev?.posting){
    const posting=freezePosting(entry,accOf(entry.account),paidAmount(entry),prev,inCur);
    if(posting!==prev?.posting&&(posting||prev?.posting)){
      o.posting=posting;
      if(prev?.checked)o.checked=null;
    }
  }
  if(!prev&&feeParent(o))clearChecks(store.get(feeParent(o)));
  if(prev&&statementFields.some(k=>Object.hasOwn(o,k)&&(prev[k]??null)!==(o[k]??null))){
    if(prev.checked)o.checked=null;
    if(feeParent(prev))clearChecks(store.get(feeParent(prev)));
  }
  if(o.split){
    const numbers=obj=>Object.fromEntries(Object.entries(obj||{}).map(([k,n])=>[k,Number(n)]));
    const {parts,payments,lines}=o.split;
    o.split={...o.split,parts:numbers(parts),...(payments&&{payments:numbers(payments)}),
      ...(lines&&{lines:lines.map(l=>({...l,amount:Number(l.amount)}))})};
  }
  if(o.categoryPath==null)o.categoryPath=(prev&&prev.category===o.category&&prev.categoryPath)||suggestPath(o.category,o.title)||[];
  if(o.type==='move')o.categoryPath=[];
  if (v.id) { store.update(v.id, o, { label: `改「${nameOf(o)}」` }); return store.peek(v.id); }
  const active = o.loanId && o.loanId === o.account ? o.to : o.account;
  if (active && !isPoint(o.currency) && accOf(active)?.type !== 'due') settings.set('ledger.last', active);
  return store.create('expense', { time: o.date === today() ? hm() : null, ...o }, { label: `${o.type === 'in' ? '收入' : o.type === 'move' ? '轉帳' : '支出'} ${fmt(o.amount, o.currency)}` });
}
/** 這筆已經退了多少 */
// 同一份流水只掃一次。store 有異動（含復原、批次內的下一筆）會換陣列。
// 只快取關聯，帳本解鎖或權限變更後，每次取用仍重查能見度。
const bySource=new WeakMap();
export function refundsOf(id){
  if(!id||shut())return [];
  const rows=store.all('expense');
  let index=bySource.get(rows);
  if(!index){
    index=new Map();
    for(const e of rows){
      if(!e.refundOf)continue;
      if(!index.has(e.refundOf))index.set(e.refundOf,[]);
      index.get(e.refundOf).push(e);
    }
    bySource.set(rows,index);
  }
  return (index.get(id)||[]).filter(readable);
}
export const refunded = (id) => refundsOf(id).reduce((n, e) => n + e.amount, 0);
/** 退款：算在原來那一類，從支出扣掉 */
export const refund = (e, { amount, date = today(), account = e.account, note = '', reimbursement=false }) => save({ type: 'in', refundOf: e.id, ...(reimbursement&&{reimbursement:true}), amount, currency: e.currency, rate: e.rate, rateTo:e.rateTo, category: e.category, categoryPath:e.categoryPath, tags:e.tags||[], account, date, note, shop: e.shop || '', title: `${reimbursement?'報銷':'退款'}：${nameOf(e)}`.slice(0, 60), ...(e.bookId && { bookId: e.bookId }), ...(e.projectId && { projectId:e.projectId }), ...(e.split && { split: e.split, payer: e.payer }) });
/** 看起來是同一筆：同一天、同金額、同名稱；有發票號碼就只看號碼 */
export const twin = (o) => store.where('expense', (e) => e.id !== o.id && readable(e) && (e.bookId||null)===(o.bookId||null) && (o.invoice ? e.invoice === o.invoice : e.type === (o.type || 'out') && e.date === o.date && (e.currency||base())===(o.currency||base()) && e.amount === o.amount && (e.title || '') === (o.title || '') && !e.fixId), { archived: false })[0] || null;
export const drop = e => {
  if(!canDrop(store.peek(e.id)))return false;
  const fees=linkedFees(e.id);
  if(fees.some(f=>!canDrop(f)||f.claim))return false;
  return store.tx(`刪除「${nameOf(e)}」`,()=>{
    if(feeParent(e))clearChecks(store.get(feeParent(e)));
    store.remove([e.id,...fees.map(f=>f.id)]);return true;
  });
};

// ── 期間 ── 每個月可以從發薪日那天算起
export const first = () => Math.min(28, Math.max(1, settings.get('ledger.first', 1)));
export const monthKey = (d = currentDay()) => (+d.slice(8) >= first() ? d.slice(0, 7) : addMonths(d.slice(0, 8) + '01', -1).slice(0, 7));
export const monthSpan = (key) => { const f = String(first()).padStart(2, '0'), from = `${key}-${f}`; return [from, addDays(addMonths(from, 1), -1)]; };
export const stepMonth = (key, n) => addMonths(key + '-01', n).slice(0, 7);
export const monthName = (key) => `${+key.slice(0, 4) !== +today().slice(0, 4) ? key.slice(0, 4) + '年' : ''}${+key.slice(5)}月`;

// ── 帳戶 ──
export {ACC};
export const accounts = (all) => store.all('account', { archived: false }).filter((a) => all || !a.closed).sort((a, b) => (a.order || 0) - (b.order || 0) || a.createdAt.localeCompare(b.createdAt));
export const accOf = (id) => (id && store.get(id)) || null, accIcon = (a) => ACC.find((x) => x.id === a?.type)?.icon || 'wallet';
export const useAcc = () => { const l = accounts().filter(a=>a.type!=='due'&&!isPoint(a.currency)), want = settings.get('ledger.account') || settings.get('ledger.last'); return l.find((a) => a.id === want)?.id || l[0]?.id || null; };
export const missingEntries=id=>shut()||(id?atAccount(store.all('expense'),id):store.all('expense')).some(e=>!readable(e));
// 使用已知部分計算餘額，並保留尚未換算的筆數。不能拿部分餘額做現金盤點或餘額校正。
export function balanceInfo(a,till){
  let n=a.start||0,miss=0;
  for(const e of atAccount(store.all('expense'),a.id)){
    if(till&&accountDay(e,a.id)>till||!readable(e))continue;
    const v=accountDelta(e,a);
    if(v==null)miss++;
    else n+=v;
  }
  return {amount:round(n,a.currency||base()),miss};
}
export const balance=(a,till)=>balanceInfo(a,till).amount;
export const incompleteBalance='有交易尚未換算，請先補上匯率再調整餘額。';
export function saveAcc(id,{now,opening=false,...v}){
  if(shut()||id&&missingEntries(id))throw Error('請先解鎖相關帳本再調整餘額。');
  const old=id&&store.peek(id),type=v.type||old?.type||'cash',cur=v.currency||old?.currency||base();
  if(id&&(old?.kind!=='account'||old.deletedAt))throw Error('找不到帳戶。');
  if(now!=null&&(!Number.isFinite(now)||Math.abs(now)>1e12))throw Error('請核對餘額。');
  const title=checkedLabel(v.title??old?.title).slice(0,48);
  if(!title)throw Error('請填寫帳戶名稱。');
  if(id&&cur!==old.currency&&store.where('expense',e=>e.account===id||e.to===id).length)
    throw Error('已有交易的帳戶無法直接切換幣別，請另外新增外幣帳戶。');
  const o={title,type,currency:cur};
  if(v.look!==undefined)o.look=cardLook(v.look);
  if(v.loan!==undefined)o.loan=accountLoan(v.loan);
  for(const key of ['hide','expires','closed','limit','close','due','cardGroup']){
    if(Object.hasOwn(v,key))o[key]=v[key];
  }
  if(v.group!==undefined)o.group=v.group?checkedLabel(v.group).slice(0,24):null;
  if(v.bank!==undefined||old?.bank)o.bank=bankFields(type,v.bank??old?.bank);
  const groupId=old?linkedId(old):o.cardGroup;
  const family=groupId?accounts(true).filter(a=>linkedId(a)===groupId&&a.id!==id):[];
  if(id&&old.cardGroup&&v.cardGroup!==undefined&&v.cardGroup!==old.cardGroup)throw Error('不能更動已連結的卡片。');
  if(!id&&groupId||family.length){
    const source=family.find(a=>isBank(a)&&a.type===type);
    if(!source)throw Error('找不到原卡片，請重新選取。');
    if(family.some(a=>a.currency===cur))throw Error('這張卡已有同幣別的帳戶。');
    if(!id||old.cardGroup)o.bank=bankFields(type,source.bank);
  }
  if(!id)return store.create('account',{...o,order:accounts(true).length,start:round(now||0,cur)},{label:'加帳戶「'+title+'」'});
  const current=now!=null&&balanceInfo(old);
  if(current?.miss&&(opening||round(now,cur)!==current.amount))throw Error(incompleteBalance);
  if(now!=null&&(opening||cur!==old.currency)){
    const delta=balance({...old,start:0,currency:cur});
    o.start=round(now-delta,cur);
  }
  const diff=now==null||o.start!=null?0:round(now-current.amount,cur);
  if(!Number.isFinite(diff)||Math.abs(diff)>1e12||o.start!=null&&(!Number.isFinite(o.start)||Math.abs(o.start)>1e12))
    throw Error('請核對餘額。');
  store.tx('改帳戶「'+title+'」',()=>{
    if(diff){
      store.create('expense',{type:'move',amount:Math.abs(diff),currency:cur,account:diff<0?id:null,to:diff>0?id:null,
        date:today(),title:'餘額校正',note:'',adjust:true});
      o.checks=[...(old.checks||[]),{at:today(),real:now,diff}].slice(-36);
    }
    store.update(id,o);
    if(!old.cardGroup&&o.bank)for(const sibling of family){
      if(JSON.stringify(sibling.bank)!==JSON.stringify(o.bank))store.update(sibling.id,{bank:o.bank});
    }
  });
  return store.peek(id);
}
/** 資產、負債、淨值。點數另外算，不加進來；due 是分帳裡別人欠我的減我欠的 */
export function worth(till,due=0){
  let plus=Math.max(0,due),minus=Math.max(0,-due),miss=0;
  for(const a of accounts()){
    if(isPoint(a.currency))continue;
    const info=balanceInfo(a,till),v=toBase({currency:a.currency},info.amount);
    miss+=info.miss;
    if(v==null)miss++;
    else if(v>=0)plus+=v;
    else minus-=v;
  }
  return {n:round(plus-minus),plus:round(plus),minus:round(minus),miss};
}
export const points = () => accounts().filter((a) => isPoint(a.currency));
export const groupsOf = () => [...new Set(accounts(true).map((a) => a.group).filter(Boolean))];
/** 信用卡這一期：上次結帳到今天刷的，和上一期還沒繳的 */
export function accountDelta(e,a){
  if(!paidByMe(e)||e.account!==a.id&&e.to!==a.id)return 0;
  if(e.type==='move'&&e.to===a.id&&e.targetCur===a.currency&&e.targetAmount>0)return e.targetAmount;
  const paid=paidAmount(e),n=captured(e,a,paid)??inCur(e,paid,a.currency||base());
  if(n==null)return null;
  return e.type==='move'?(e.to===a.id?n:0)-(e.account===a.id?n:0):e.type==='in'?n:-n;
}
export function cardNotices(T=today()){
  return accounts().filter(x=>x.type==='card').map(a=>({a,b:billOf(a,0,T)})).filter(({a,b})=>
    b?.due&&b.left>0&&a.bank?.remind!==false&&addDays(b.due,-(a.bank?.remind??3))<=T).sort((x,y)=>x.b.due.localeCompare(y.b.due));
}

export function billOf(a,ago=0,date=today()){
  if(a?.type!=='card'||!a.close||missingEntries(a.id))return null;
  const period=cycle(a,date,ago);
  if(!period)return null;
  const list=pick({account:a.id,from:period.from,to:period.next}).filter(paidByMe).map(e=>({
    id:e.id,date:accountDay(e,a.id),type:e.type,value:accountDelta(e,a),fee:!!e.feeFor||e.fee||e.tags?.includes('年費')
  }));
  const previous=balanceInfo(a,addDays(period.from,-1));
  const bill=statementOf(a,date,balance(a,period.last),list,ago);
  return previous.miss?{...bill,miss:bill.miss+previous.miss}:bill;
}

// ── 預算 ──
const pricing=()=>priceContext(base(),settings.get('ledger.planFX'),settings.get('ledger.rates'));
export const planView=o=>pricePlan(o,pricing());
export const planOrigin=o=>o.currency||pricing().origin;
export function planCurrencies(){
  if(shut())return [];
  const list=new Set();
  for(const k of planKinds)for(const o of store.all(k).filter(readable)){
    list.add(planOrigin(o));
    for(const c of [o.amountUnit,o.reserveUnit,o.goalUnit])if(c)list.add(c);
    for(const x of o.logs||[])if(x.currency)list.add(x.currency);
    for(const x of Object.values(o.extra||{}))if(x.currency)list.add(x.currency);
  }
  return [...list];
}
export const missingPlans=()=>shut()?[]:planKinds.flatMap(k=>store.all(k).filter(o=>readable(o)&&!planView(o)));
// 兩台各自新增的預算會有不同編號。請本人核對，不讓顯示、提醒和寫入取到不同資料。
export function budgetGroups(){
  const map=new Map();
  if(!shut())for(const row of store.all('budget',{archived:false})){
    if(!map.has(row.cat))map.set(row.cat,[]);
    map.get(row.cat).push(row);
  }
  return map;
}
export const duplicateBudgets=()=>[...budgetGroups()].filter(([,rows])=>rows.length>1);
export function budgets(){
  const plans=new Map();
  for(const [cat,rows] of budgetGroups()){
    if(rows.length!==1)continue;
    const plan=planView(rows[0]);
    if(plan)plans.set(cat,plan);
  }
  return plans;
}
export function keepBudget(before,chosen){
  if(veiled())throw Error('請先顯示金額，再核對預算。');
  const now=budgetGroups().get(chosen?.cat);
  if(!before.includes(chosen)||!now||now.length!==before.length||now.length<2||now.some(o=>!before.includes(o)))
    throw Error('這筆規劃已在別處更新，請重新開啟。');
  return store.remove(now.filter(o=>o!==chosen).map(o=>o.id),{label:'核對重複預算'});
}
export function setBudget(cat,amount){
  if(shut())throw Error('請先解鎖錢包。');
  const rows=budgetGroups().get(cat)||[],b=rows[0],n=round(amount||0);
  if(rows.length>1)throw Error('有多份相同分類的預算，請先核對。');
  if(b&&!planView(b))throw Error('有預算或目標無法換算，請核對匯率與金額精度。');
  if(n>0)return b?store.update(b.id,{amount:n,amountUnit:base()},{label:'改預算'}):
    store.create('budget',{cat,amount:n,currency:base()},{label:'設預算'});
  if(b)store.remove(b.id,{label:'拿掉預算'});
}
/** 這個月用了多少、還剩多少、照剩下的天數一天可以花多少；pace 是這個月過了幾成 */
export function budgetOf(cat, key = monthKey()) {
  const b=budgets().get(cat);
  if (!b || shut()) return null;
  const [from,to]=monthSpan(key), T=currentDay();
  // 只有支出和退款影響預算。未換算的收入不應抹去日均可用額度。
  const sumFor=(from,to)=>{
    const rows=pick({from,to,...(cat!=='all'&&{cat})});
    return {...total(rows.filter(e=>e.type==='out'||e.refundOf)),active:rows.length>0};
  };
  const t=sumFor(from,to), used=Math.max(0,t.out),days=diffDays(from,to)+1;
  const gone=T<from?0:T>to?days:diffDays(from,T)+1;
  let carry=0,miss=t.miss;
  if(b.carry){
    const prev=sumFor(...monthSpan(stepMonth(key,-1)));
    miss+=prev.miss;
    if(prev.active && !prev.miss)carry=Math.max(0,b.amount-Math.max(0,prev.out));
  }
  // 追加只屬於指定月份，不影響之後基本額度和上期結轉。
  const extra=b.extra?.[key]?.amount||0,amount=round(b.amount+carry+extra),left=round(amount-used);
  const remaining=T<from?days:T>to?0:days-gone+1;
  const day=remaining&&T>=from&&left>0&&!miss?left/remaining:null;
  // 依幣別最小單位向下分配，月底最後一天仍可使用當天餘額。
  const scale=10**digits(base());
  const daily=day===null?null:Math.floor(Math.round(left*scale)/remaining)/scale;
  return {cat,amount,extra,carry,miss,used,left,pace:gone/days,days:remaining,day,daily,over:left<0};
}
/** 最近三個有紀錄的月份平均；都沒有就回 null，不猜 */
export function average(cat, key = monthKey()) { const v = []; for (let i = 1; i <= 3; i++) { const [from, to] = monthSpan(stepMonth(key, -i)); if (pick({ from, to, type: 'out' }).length) v.push(Math.max(0, total(pick({ from, to, ...(cat !== 'all' && { cat }) })).out)); } return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; }

// ── 固定收支 ──
export {oneTime};
export const cycleText=s=>oneTime(s)?'一次':everyText(s.every);
export const UNITS = [{ v:'day',label:'天' }, { v: 'week', label: '週' }, { v: 'month', label: '個月' }, { v: 'year', label: '年' }];
export const everyText = ({ unit, n = 1 }) => (n === 1 ? { day:'每天', week: '每週', month: '每月', year: '每年' }[unit] : `每 ${n} ${{ day:'天', week: '週', month: '個月', year: '年' }[unit]}`);
/** 從第一次起的第 i 次是哪一天；月底的日子遇到短的月份用月底 */
export function nth(s, i) { const { unit, n = 1 } = s.every; if(unit==='day'||unit==='week')return addDays(s.start,(unit==='week'?7:1)*n*i); const m = s.start.slice(0, 8) + '01', a = addMonths(m, (unit === 'year' ? 12 : 1) * n * i), e = endOfMonth(a); const d = a.slice(0, 8) + (unit==='month' && s.monthDay ? String(s.monthDay).padStart(2,'0') : s.start.slice(8)); return d > e ? e : d; }
export function after(s,date){
  if(!validDate(s.start)||!validDate(date)||!s.every)return null;
  const step=Number(s.every.n??1),unit=s.every.unit;
  if(!Number.isInteger(step)||step<1||!['day','week','month','year'].includes(unit))return null;
  // 先跳過完整週期，再以原始日期判斷月底。長期流水不必每一筆都從起點重算。
  const months=(+date.slice(0,4)- +s.start.slice(0,4))*12+ +date.slice(5,7)- +s.start.slice(5,7);
  const i=Math.max(0,Math.floor(unit==='week'||unit==='day'?diffDays(s.start,date)/(step*(unit==='week'?7:1)):months/((unit==='year'?12:1)*step)));
  const d=nth(s,i),next=d>date?d:nth(s,i+1);
  return validDate(next)&&next>date&&(!s.end||next<=s.end)?next:null;
}
export const subs = () => shut()?[]:store.all('sub',{archived:false}).filter(readable);
/** 固定收支分三種：訂閱、分期、其他固定的。舊資料沒有寫，有期數的當分期 */
export const asOf = (s) => s.as || (s.times ? 'plan' : 'fixed');
export const live = (s) => !s.paused && !!s.next && (!s.end || s.next <= s.end);
export const dueSubs = (T = currentDay()) => subs().filter((s) => live(s) && s.next <= T).sort((a, b) => a.next.localeCompare(b.next));
/** 接下來這段日子會有哪些 */
export function ahead(from, to) { const out = []; for (const s of subs()) { if (!live(s)) continue; let d = s.next; for (let i = 0; d && d <= to && i < 400; i++) { if (d >= from) out.push({ sub: s, date: d }); d = after(s, d); } } return out.sort((a, b) => a.date.localeCompare(b.date)); }
export function annualCost(s) {
  const v=toBase(s,myPart(s));
  return v==null?null:perYear(s.every,v);
}
export const perMonth=s=>{const v=annualCost(s);return v==null?null:v/12;};
export const recurring=rows=>recurringCost(rows.filter(live),annualCost,today());
export const estimate=v=>v==null?'待核對匯率':fmt(v);
export function saveSub(id, v) {
  if(shut()||id&&!editable(store.peek(id)))throw Error('請先解鎖對應的帳本。');
  const prev=id&&store.peek(id), monthDay=v.every.unit==='month'&&(!prev||prev.start===v.start) ? v.monthDay || prev?.monthDay || null : null;
  const o = clean(v), start = v.start, s = { ...o, every: v.every, start, monthDay, times: v.times || null, end: v.times ? nth({ ...v, start, monthDay }, v.times - 1) : v.end || null, auto: !!v.auto, remind: v.remind ?? 1, paused: !!v.paused, autoBlocked:false };
  const was = id && store.peek(id), same = was && was.start === start && JSON.stringify(was.every) === JSON.stringify(v.every); s.next = same ? (was.next && (!s.end || was.next <= s.end) ? was.next : after(s, was.last || addDays(start, -1))) : start >= today() ? start : after(s, addDays(today(), -1));
  // 已經扣過款的，改金額時把原本的價格記下來
  if (was && (was.amount !== s.amount || was.currency!==s.currency) && was.last) s.prices = [...(was.prices || []), { at: today(), amount: was.amount, currency: was.currency }].slice(-24);
  if (id) { store.update(id, s, { label: `改「${nameOf(s)}」` }); return store.peek(id); } return store.create('sub', s, { label: `加「${nameOf(s)}」` });
}
/** 這一次記下來（或跳過），排到下一次。id 照日期固定，兩個分頁同時開也只會有一筆 */
export const expectedAmount=(s,on=s.next)=>s.firstAmt&&on===s.start?s.firstAmt:s.amount;
export function settle(id,{skip,amount,date,account,note,expected}={}){
  const s=store.peek(id);
  if(s?.kind!=='sub'||!s.next||!editable(s)||s.archived)return null;
  if(expected&&expected!==s)throw Error('這期帳單已變動，請重新確認。');
  const on=s.next,key=`expense_${id.slice(-10)}_${on.replace(/-/g,'')}`;
  let e=null;
  store.tx((skip?'跳過':'記下')+'「'+nameOf(s)+'」',()=>{
    if(!skip&&!store.has(key)){
      const v={id:key,type:s.type,amount:round(amount??expectedAmount(s),s.currency),currency:s.currency,
        rate:s.currency===base()?null:rateFor(s.currency),rateTo:s.currency===base()?null:base(),
        category:s.category,account:account===undefined?s.account:account,to:s.to,title:s.title,
        note:note??s.note??'',date:date||on,fixId:id,plannedAmount:expectedAmount(s),plannedDate:on,
        ...(s.tags?.length&&{tags:s.tags}),...(s.service&&{service:s.service}),
        ...(s.type==='out'&&s.share?.length&&{split:familySplit(s),payer:'me'})};
      verifyEntry(v);
      e=store.create('expense',v);
    }
    store.update(id,{next:after(s,on),last:on,autoBlocked:false});
  });
  return e;
}
export function possibleCharges(){
  const rows=['expense','moneydraft'].flatMap(kind=>store.all(kind,{archived:false}).filter(editable));
  const find=occurrenceIndex(rows,base());
  return s=>find(s,expectedAmount(s));
}
export const waitingPlans=()=>dueSubs().filter(s=>!s.auto&&editable(s));
// 每筆獨立寫入。帳戶變動或資料無法驗證時保留到期日，改由本人核對，其他服務照常補登。
export function runAuto(){
  let n=0,similar;
  for(const s of dueSubs()){
    if(!s.auto||!editable(s))continue;
    for(let i=0;i<60;i++){
      const x=store.peek(s.id);
      if(!x?.auto||!live(x)||x.next>today()||!editable(x)||x.archived)break;
      similar??=possibleCharges();
      if(similar(x).length){
        store.update(x.id,{auto:false,autoBlocked:true},{label:'疑似同筆收支，改為手動核對'});
        break;
      }
      try{
        if(settle(x.id,{expected:x}))n++;
        if(store.peek(x.id)?.next===x.next)break;
      }catch{
        if(store.peek(x.id)===x&&editable(x))store.update(x.id,{auto:false,autoBlocked:true},{label:'固定收支改為手動核對'});
        break;
      }
    }
  }
  return n;
}
/** 分期：繳了幾期、繳了多少、還剩多少。paid0 是開始記之前就繳過的期數 */
export const chargesOf = (id) => store.where('expense', (e) => e.fixId === id && readable(e)).sort((a, b) => a.date.localeCompare(b.date));
export const countOf = (s) => (s.times ? { at: Math.min(s.times + (s.paid0 || 0), (s.paid0 || 0) + chargesOf(s.id).length), all: s.times + (s.paid0 || 0) } : null);
export function planOf(s) { const c = countOf(s); if (!c) return null; const l = chargesOf(s.id), paid = (s.paid0 || 0) * s.amount + l.reduce((n, e) => n + e.amount, 0), all = (s.paid0 || 0) * s.amount + (s.firstAmt || s.amount) + s.amount * (s.times - 1), done = c.at >= c.all || !!s.cleared; return { ...c, paid, total: all, left: done ? 0 : Math.max(0, all - paid), done, end: s.end }; }
/** 每次付的錢裡我要負擔的 */
export const myPart=(s,amount=s.amount)=>shareCost(s,amount,s.currency||base());
// 把每次的價錢換成一年，月繳和年繳才比得起來
export {perYear};

// ── 存錢目標 ── fund { title, goal, logs:[{ at, n, note }], due, look 蓋哪一棟, account, done }
export const funds = () => store.all('fund', { archived: false }).map(planView).filter(Boolean).sort((a, b) => !!a.done - !!b.done || a.createdAt.localeCompare(b.createdAt));
export const fundMove=(f,n)=>({at:today(),...movement(f,n,pricing())});
export const savedOf=f=>savedValue(f,pricing());
export function fundOf(f) {
  f=planView(f);
  if(!f)throw Error('請先補上存錢目標的匯率。');
  const have = savedOf(f), left = Math.max(0, f.goal - have), months = f.due && f.due > today() ? Math.max(1, Math.ceil(diffDays(today(), f.due) / 30.4)) : 0; return { have, left, p: f.goal ? Math.max(0, Math.min(1, have / f.goal)) : 0, each: left && months ? Math.ceil(left / months) : 0, months }; }
export { daysOf, mine, paidByMe, paidAmount, sharesOf, meOf };

// 主幣別切換只更新顯示規則與匯率，不重寫交易、帳戶、預算、信封或存錢明細。
const currencyKinds=[...planKinds,'expense','account','sub','moneydraft','moneyorder','moneyrule','lbook','possession','assetshot'];
const hasPrices=()=>currencyKinds.some(k=>store.all(k).length||store.all(k,{trash:true}).length);
export function needBaseRate(){
  return hasPrices()||Object.values(settings.get('ledger.rates',{})).some(x=>x?.r>0);
}
export function previewBase(next,r=rateFor(next)){
  if(shut()||veiled())throw Error('請先顯示金額，再切換主要幣別。');
  const was=base(),prior=settings.get('ledger.planFX'),market=settings.get('ledger.rates',{});
  if(!currencyIndex.has(next)||was===next)throw Error('請選擇其他幣別。');
  const {rates,plans}=!needBaseRate()&&r==null
    ?{rates:{},plans:{origin:next,unit:next,rates:{}}}
    :exchange(was,next,r,market,prior,today());
  const from=pricing(),to=priceContext(next,plans,rates);
  const rows=planKinds.flatMap(k=>store.all(k).filter(readable).map(o=>{
    const before=pricePlan(o,from),after=pricePlan(o,to);
    if(!before||!after)throw Error('有預算或目標無法換算，請核對匯率與金額精度。');
    const val=(x,c)=>o.kind==='fund'?[savedValue(o,c),x.goal]:[x.amount];
    return {o,before:val(before,from),after:val(after,to)};
  }));
  return {was,next,r,market,prior,rates,plans,rows};
}
export function changeBase(next,rate,preview){
  if(next===base())return;
  const current=previewBase(next,rate);
  if(preview&&(current.was!==preview.was||current.next!==preview.next||current.r!==preview.r||
    current.prior!==preview.prior||JSON.stringify(current.market)!==JSON.stringify(preview.market)||
    current.rows.length!==preview.rows.length||current.rows.some(({o},i)=>preview.rows[i]?.o!==o)))
    throw Error('匯率或規劃已變更，請重新預覽。');
  batch(()=>{
    settings.set('ledger.rates',current.rates);
    settings.set('ledger.planFX',current.plans);
    settings.set('ledger.currency',next);
  });
}

// 轉帳一進一出。保留實際到帳額，避免後續匯率帶動歷史餘額。手續費另列支出。
export const feeOf=id=>id?store.where('expense',e=>e.feeFor===id&&readable(e))[0]:null;
export function prepareMove(input,{fee=0,received}={}){
  const a=accOf(input.account),b=accOf(input.to);
  if(![a,b].every(x=>x?.kind==='account'&&!x.closed&&readable(x)&&!isPoint(x.currency))||a.id===b.id)
    throw Error('請選擇兩個不同且可用的帳戶。');
  if(input.currency!==a.currency)throw Error('請使用轉出帳戶的幣別。');
  if(input.id&&(!editable(store.peek(input.id))||store.peek(input.id)?.kind!=='expense'))throw Error('這筆轉帳無法修改。');
  const fx=b.currency!==a.currency;
  const credit=fx?moneyValue(received,b.currency):null;
  if(fx&&(!(credit>0)||credit>1e12))throw Error('請填寫實際到帳的外幣金額。');
  const charge=moneyValue(fee,a.currency)??0;
  if(!Number.isFinite(charge)||charge<0||charge>1e12)throw Error('請核對手續費。');
  return {a,charge,data:{...input,type:'move',targetCur:fx?b.currency:null,targetAmount:credit,split:null,payer:null}};
}
export function moveWithFee(input,options){
  const {a,charge,data}=prepareMove(input,options);
  const old=feeOf(input.id);
  if(old&&(!canDrop(old)||old.claim))throw Error('手續費已有退款或報銷，請先核對。');
  return store.tx(input.id?'修改轉帳明細':'記錄轉帳',()=>{
    const move=save(data);
    if(charge)save({id:old?.id,type:'out',currency:a.currency,rate:move.rate,rateTo:move.rateTo,date:move.date,time:move.time,
      ...(!input.id&&move.batchId&&{batchId:move.batchId,origin:move.origin||'file'}),
      feeFor:move.id,title:'轉帳手續費',category:'fee',amount:charge,account:a.id,bookId:move.bookId,projectId:move.projectId});
    else if(old){store.remove(old.id);clearChecks(store.get(move.id));}
    return store.peek(move.id);
  });
}
