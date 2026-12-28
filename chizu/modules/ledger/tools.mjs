// 收支的工具。整組屬於「財務紀錄」，AI 預設讀不到、改不了；自己打的句子在這台裝置上照規則記。
import {acceptsPersonal,toolAllows,canUseTotals} from './ai-access.mjs';
import { day, postingDay, monthlyStart, validAmount } from './checks.mjs';
import { actionTools } from './action-catalog.mjs';
import { vaultTools } from './vault-tools.mjs';
import { reportTools } from './report-catalog.mjs';
import { kindOff } from '../../core/privacy.mjs';
import { me } from '../../core/account.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { today, addDays, daysOf, startOfWeek, fmtRelDay } from '../../core/time.mjs';

const D = () => import('./data.mjs'), G = () => import('./subdata.mjs'), R = () => import('./read.mjs'), S = (title, more) => ({ type: 'string', title, ...more }), N = (title, more) => ({ type: 'number', title, ...more }), KIND = { out: '支出', in: '收入', move: '轉帳' };
function account(L,q){
  if(!q)return null;
  const usable=L.accounts().filter(x=>toolAllows(x)&&x.type!=='due'&&!L.isPoint(x.currency));
  const exact=usable.filter(a=>a.id===q||a.title===q);
  const matches=exact.length?exact:usable.filter(a=>a.title&&(a.title.includes(q)||String(q).includes(a.title)));
  if(matches.length!==1)throw Error('請用完整名稱指定一個可使用的帳戶');
  return matches[0].id;
}
const useDefault=L=>{
  const id=L.useAcc();
  return id&&toolAllows(store.peek(id))?id:null;
};
const category = (L, q, type, title) => { if (!q) return L.guessCat(title, type); const c = L.cats(type).find((x) => x.id === q || x.name === q); return c ? c.id : L.guessCat(q, type) || q; };
const cur = (L, c) => { if (!c) return L.base(); const x = L.CURRENCIES.find((y) => y.id === c.toUpperCase() || y.name === c); if (!x) throw new Error(`不認得「${c}」這個幣別`); return x.id; };
export const spanOf = (L, range) => { const T = today(), m = L.monthKey(); return { today: [T, T], yesterday: [addDays(T, -1), addDays(T, -1)], week: [startOfWeek(T, settings.peek('week.first', 1)), T], last: L.monthSpan(L.stepMonth(m, -1)), year: [T.slice(0, 4) + '-01-01', T], all: [null, null] }[range] || L.monthSpan(m); }, RANGE = { today: '今天', yesterday: '昨天', week: '這週', month: '這個月', last: '上個月', year: '今年', all: '全部' };

// 鎖定時只有使用者自己輸入的無帳戶收支可以追加。不讀取歷史偏好、預設帳戶或既有交易。
// 全部驗證後才寫入，回覆只給筆數，不帶名稱、金額、帳戶或查詢連結。
async function appendManual(entries,owner,lock){
  const L=await D();
  const denied=()=>Error('收支上鎖了，先到起司錢包打開');
  const state=lock.peek();
  if(!state.on||state.open||state.failed||state.busy||me.peek().id!==owner)throw denied();
  if(!Array.isArray(entries)||!entries.length)throw Error('要說記哪幾筆');
  if(entries.length>100)throw Error('一次最多 100 筆');
  const rows=entries.map(a=>{
    if(!a||a.type!=null&&!['out','in'].includes(a.type)||a.account||a.to||a.bookId||a.id||a.refundOf||
      a.fee!=null||a.received!=null||a.projectId||a.split)throw denied();
    const currency=cur(L,a.currency),type=a.type||'out';
    const category=L.CATS[type].find(c=>c.id===a.category||c.name===a.category)?.id||null;
    const text=v=>String(v??'').trim();
    const row={type,currency,category,date:postingDay(a.date),amount:validAmount(Number(a.amount),currency,L.round),
      account:null,to:null,title:text(a.title),shop:text(a.shop).slice(0,40),note:text(a.note)};
    L.verifyEntry(row);
    return row;
  });
  const message=`記下 ${rows.length} 筆收支`;
  store.tx(message,()=>{for(const row of rows)store.create('expense',row,{label:message});});
  return {message};
}
const guard = t=>{
  const check=async (a,ctx)=>{
    const owner=me.peek().id;
    const simple=['create_expense','create_expenses'].includes(t.name);
    const personal=!ctx?.source||ctx.source==='user';
    const {ready,shut,lock}=await import('./lock.mjs');await ready;
    if(owner!==me.peek().id)throw Error('帳號已變更，請重新操作。');
    if(personal&&simple&&!a.account&&!a.to&&!a.items?.some(x=>x?.account)){
      if(!shut())return;
      return ()=>appendManual(t.name==='create_expense'?[a]:a.items,owner,lock);
    }
    if(shut())throw new Error('收支上鎖了，先到起司錢包打開');
    if(settings.get('ledger.veil',false))throw Error('金額已隱藏，請先在錢包顯示金額');
    if(!personal&&!acceptsPersonal()&&t.perm!=='read'&&!['delete_expenses','update_expense','refund_expense'].includes(t.name))throw Error('個人收支與資產未開放給 AI');
    if(!personal && (t.kinds || (t.name==='add_saving'?['fund']:t.name==='list_recurring'||t.name==='add_recurring'?['sub','expense']:['expense'])).some(kindOff))throw Error('這類財務資料未開放給 AI');
    if(['delete_expenses','update_expense','refund_expense'].includes(t.name)){
      const L=await D();
      const ids=t.name==='delete_expenses'?a.ids:[a.id];
      if(t.name==='delete_expenses'&&Array.isArray(ids)){
        const selected=new Set(ids);
        for(const id of selected){
          const e=store.peek(id);
          if(L.refundsOf(id).some(row=>!selected.has(row.id))||L.linkedFees(id).some(f=>!selected.has(f.id)))
            throw Error('請先核對相關退款、手續費或報銷入帳紀錄。');
          if(e?.orderId&&store.get(e.orderId)&&!store.get(e.orderId).deletedAt)
            throw Error('請先在購物管家解除訂單配對。');
        }
      }
      if(t.name==='update_expense'&&(a.amount!=null||a.account||a.date)){
        const row=store.peek(a.id);
        if(row?.type==='move'||row?.settle||row?.loanId||row?.adjust||L.feeParent(row)||L.linkedFees(a.id).length)
          throw Error('這筆有關聯紀錄，請到錢包核對日期、金額和帳戶。');
      }
      if(!Array.isArray(ids)||!ids.length||ids.some(id=>{
        const e=store.peek(id);
        return e?.kind!=='expense'||e.secret||e.locked||!L.editable(e)||(!personal&&!toolAllows(e))||
          (!personal&&e.bookId&&(kindOff('lbook')||store.peek(e.bookId)?.secret));
      }))throw new Error('交易不存在、已上鎖或只能查看');
    }
  };
  return {...t,async run(a,c){const append=await check(a||{},c);return append?append():t.run(a,c);},
    ...(t.preview && {async preview(a,c){if(await check(a||{},c))return null;return t.preview(a,c);}})};
};
const row = (L, a) => { const type = a.type === 'in' ? 'in' : 'out', n = Number(a.amount); if (!(n > 0)) throw new Error('每一筆都要有金額'); return { type, amount: validAmount(n,cur(L,a.currency),L.round), currency: cur(L, a.currency), title: a.title || '', shop: a.shop || '', category: category(L, a.category, type, a.title), account: account(L, a.account) || useDefault(L), date: postingDay(a.date), note: a.note || '' }; };

export const ledgerTools = [
  { name: 'create_expense', title: '記收支', icon: 'wallet', perm: 'create', keywords: '花錢 記帳 支出 收入 轉帳 買 付 薪水', desc: '記一筆收支。type：out 支出、in 收入、move 轉帳（account 轉到 to）。amount 是正數，只寫使用者說出來的數字。外幣寫 currency（TWD、JPY、USD…）。',
    params: { type: 'object', required: ['amount'], properties: { amount: N('金額'), type: S('種類', { enum: ['out', 'in', 'move'] }), title: S('名稱'), category: S('分類'), account: S('帳戶'), to: S('轉到哪個帳戶'), fee:N('轉帳手續費'), received:N('轉帳實際到帳金額'), currency: S('幣別'), date: S('哪一天', { description: 'YYYY-MM-DD，預設今天' }), note: S('備註') } },
    brief: (a) => [a.date && a.date !== today() && fmtRelDay(a.date), a.title || KIND[a.type || 'out'], a.amount != null && Number(a.amount).toLocaleString('en-US') + (a.currency && a.currency !== settings.peek('ledger.currency', 'TWD') ? ' ' + a.currency : '')].filter(Boolean).join('　'),
    async match(t) { const Q = await R(), r = Q.read(t), {rows,totals}=Q.readEntries(t); if (totals || !r || r.refundOf || rows.some(x=>x.refundOf||x.transferHint||x.reviewLanguage) || rows.filter((x) => x.category || x.type !== 'out').length > 1) return null; const { sure, ...a } = r; for (const k in a) if (a[k] == null || a[k] === '') delete a[k]; if (a.date === today()) delete a.date; return { args: a, score: sure }; },
    async run(a) {
      const L = await D(), type = KIND[a.type] ? a.type : 'out', n = Number(a.amount); if (!(n > 0)) throw new Error('要說多少錢'); const acc = account(L, a.account), to = type === 'move' ? account(L, a.to) : null; if (type === 'move' && (!acc || !to || acc === to)) throw new Error('轉帳要說從哪個帳戶到哪個帳戶');
      if(type!=='move'&&(a.fee!=null||a.received!=null))throw Error('只有轉帳可以填寫手續費和到帳金額');
      const currency=cur(L,a.currency||(type==='move'?store.peek(acc).currency:null));
      const data={type,amount:validAmount(n,currency,L.round),currency,title:a.title||'',
        category:type==='move'?null:category(L,a.category,type,a.title),account:acc||useDefault(L),to,date:postingDay(a.date),note:a.note||''};
      const e=type==='move'?L.moveWithFee(data,{fee:a.fee,received:a.received}):L.save(data);
      return { message: `${KIND[type]} ${L.fmt(e.amount, e.currency)}${e.title ? `　${e.title}` : ''}`, ids: [e.id], open: '#/ledger/' + e.id };
    } },
  { name: 'create_expenses', title: '一次記好幾筆', icon: 'list-checks', perm: 'create', keywords: '批次 記帳 多筆', desc: '一次記好幾筆收支，每一筆各自有金額和名稱。只寫使用者說出來的，不要自己補。', params: { type: 'object', required: ['items'], properties: { items: { type: 'array', title: '哪幾筆', items: { type: 'object', required: ['amount'], properties: { amount: N('金額'), type: S('種類', { enum: ['out', 'in'] }), title: S('名稱'), shop: S('店家'), category: S('分類'), account: S('帳戶'), currency: S('幣別'), date: S('哪一天') } } } } }, bulk: (a) => a.items?.length || 1,
    brief: (a) => (a.items || []).map((x) => `${x.title || KIND[x.type || 'out']} ${Number(x.amount || 0).toLocaleString('en-US')}`).join('、').slice(0, 60),
    async match(t) { const {rows:l,totals} = (await R()).readEntries(t); if (totals || l.length < 2 || l.some((x) => x.reviewLanguage || x.refundOf || x.transferHint || x.type === 'move' || !(x.category || x.type === 'in'))) return null; return { args: { items: l.map((x) => Object.fromEntries(Object.entries({ amount: x.amount, type: x.type === 'in' ? 'in' : null, title: x.title, shop: x.shop, category: x.category, account: x.account, currency: x.currency, date: x.date === today() ? null : x.date }).filter(([, v]) => v))) }, score: 0.94 }; },
    async run({ items }) { if (!items?.length) throw new Error('要說記哪幾筆'); if (items.length > 100) throw new Error('一次最多 100 筆'); const L = await D(), l = items.map((a) => row(L, a)), ids = []; store.tx(`記 ${l.length} 筆收支`, () => l.forEach((x) => ids.push(L.save(x).id))); return { message: [`記下 ${l.length} 筆`, ...l.map((x) => `- ${x.title || KIND[x.type]}　${x.type === 'in' ? '+' : ''}${L.fmt(x.amount, x.currency)}`)].join('\n'), ids, open: '#/ledger' }; } },
  { name:'query_wallet', title:'查起司錢包', icon:'wallet', perm:'read', area:'money',
    keywords:'查帳 退款 購買價格 報價 降價 訂閱 存錢罐 專案費用 重複交易 待繳費用 信用卡帳單 資產 現金流 訂單 優惠券', desc:'唯讀查詢消費紀錄、購買價格、基金、訂閱日曆、待確認退款與疑似重複交易。請帶入使用者原本的問題。',
    params:{type:'object',required:['question'],properties:{question:S('查帳問題')}},
    async match(t){
      if(!/多少|哪些|花了|查帳|幫我找|整理|未收到|還沒收到|價格|降價|報價|期望價|回購|空瓶|日均成本|列出|查看|[?？]/.test(t))return null;
      const {question}=await import('./questions.mjs'), q=question(t);
      if(q.intent==='subscription'&&!/月|年|週|扣款日|下次|續費/.test(t))return null;
      if(!['duplicate','fund','subscription','receipt','price','watch','usage','refund','unusual','orders','coupon','credit','assets','bills','forecast'].includes(q.intent)&&!(/(專案|AI|衣服|API).*(費用|花費|花了|支出)|買了哪些衣服/i.test(t)))return null;
      if(/修改|刪除|取消訂閱|幫我記|存進/.test(t))return null;
      return {args:{question:t},score:0.98};
    },
    async run({question}){
      const {report,reportText}=await import('./reports.mjs'), r=report(question,{ai:true});
      return {message:reportText(r).slice(0,4000),open:r.open||'#/ledger/desk'};
    }
  },
  { name: 'list_expenses', title: '查收支', icon: 'chart-column', perm: 'read', keywords: '花多少 支出 收入 統計 餘額', desc: '看一段時間花了多少、花在哪裡。range：today、yesterday、week、month、last（上個月）、year、all。只整理事實，不給投資建議。',
    params: { type: 'object', properties: { range: S('哪段時間', { enum: Object.keys(RANGE) }), type: S('種類', { enum: ['out', 'in'] }), category: S('分類'), account: S('帳戶'), query: S('關鍵字') } }, brief: (a) => [RANGE[a.range || 'month'], a.category].filter(Boolean).join('　'),
    async match(t) { const r = (await R()).ask(t); return r && { args: r, score: 0.95 }; },
    async run({ range = 'month', type = 'out', category: c, account: a, query } = {}) {
      const L = await D(), [from, to] = spanOf(L, range), cat = c && category(L, c, type), l = L.pick({ from, to, ...(cat && { cat }), ...(a && { account: account(L, a) }), q: query }).filter(toolAllows), t = L.total(l), g = L.byCat(l, type).slice(0, 6), head = `${RANGE[range] || '這個月'}${cat ? L.catOf(cat, type).name : ''}${type === 'in' ? '收入' : '花了'} ${L.fmt(type === 'in' ? t.in : t.out)}`;
      const b = !canUseTotals(L.pick())?null:!cat && type === 'out' && range === 'month' ? L.budgetOf('all') : cat && range === 'month' ? L.budgetOf(cat) : null, lines = [`**${head}**`, ...(cat ? l.slice(0, 6).map((e) => `- ${+e.date.slice(5, 7)}/${+e.date.slice(8)} ${L.nameOf(e)}　${L.fmt(e.amount, e.currency)}`) : g.map((x) => `- ${x.cat.name}　${L.fmt(x.amount)}（${Math.round(x.part * 100)}%）`)), !cat && type === 'out' && t.in > 0 && `收入 ${L.fmt(t.in)}，結餘 ${L.fmt(t.net)}`, b && (b.miss?'待核對匯率':b.over ? `超過預算 ${L.fmt(-b.left)}` : `預算還剩 ${L.fmt(b.left)}`), t.miss && `有 ${t.miss} 筆外幣還沒設匯率，沒有算進來`].filter(Boolean);
      return { message: l.length ? lines.join('\n') : `${RANGE[range] || '這個月'}${cat ? L.catOf(cat, type).name : ''}沒有紀錄`, data: l.slice(0, 200).map((e) => ({ id: e.id, 日期: e.date, 類型: KIND[e.type], 分類: L.catOf(e.category, e.type).name, 名稱: e.title || undefined, 金額: e.amount, 幣別: e.currency })), open: range === 'last' ? '#/ledger?m=' + L.stepMonth(L.monthKey(), -1) : '#/ledger' };
    } },
  { name: 'update_expense', title: '改收支', icon: 'pencil-simple', perm: 'update', desc: '改一筆收支的金額、分類、日期或名稱。id 從 list_expenses 來。', params: { type: 'object', required: ['id'], properties: { id: S('哪一筆'), amount: N('金額'), title: S('名稱'), category: S('分類'), date: S('哪一天'), account: S('帳戶'), note: S('備註') } },
    async preview({ id, ...a }) { const L = await D(), e = store.peek(id); if (e?.kind !== 'expense') return null; const show = { amount: (v) => L.fmt(v, e.currency), category: (v) => L.catOf(category(L, v, e.type), e.type).name, account: (v) => store.peek(v)?.title || v }, NAME = { amount: '金額', title: '名稱', category: '分類', date: '日期', account: '帳戶', note: '備註' }; return { changes: Object.keys(a).filter((k) => NAME[k] && a[k] != null).map((k) => ({ title: L.nameOf(e), field: NAME[k], from: e[k] == null || e[k] === '' ? '' : show[k] ? show[k](e[k]) : e[k], to: show[k] ? show[k](a[k]) : a[k] })) }; },
    async run({ id, ...a }) { const L = await D(), e = store.peek(id); if (e?.kind !== 'expense') throw new Error('找不到這筆收支'); if(a.amount!=null){
      const n=validAmount(a.amount,e.currency,L.round);
      if(e.refundOf||e.loanId||e.settle||e.split||e.adjust||e.claim||n<L.refunded(id))throw Error('這筆有關聯紀錄，請到錢包核對後再修改金額');
    } const n = L.save({ ...pickKeys(e), id, ...(a.amount != null && { amount: a.amount }), ...(a.title != null && { title: a.title }), ...(a.category && { category: category(L, a.category, e.type) }), ...(a.date && { date: postingDay(a.date) }), ...(a.account && { account: account(L, a.account) }), ...(a.note != null && { note: a.note }) }); return { message: `改好了：${L.nameOf(n)} ${L.fmt(n.amount, n.currency)}`, ids: [id], open: '#/ledger/' + id }; } },
  { name: 'delete_expenses', title: '刪除收支', icon: 'trash', perm: 'delete', desc: '把收支移到垃圾桶。ids 從 list_expenses 來。', params: { type: 'object', required: ['ids'], properties: { ids: { type: 'array', title: '哪幾筆', items: { type: 'string' } } } }, preview: ({ ids }) => ({ text: '會移到垃圾桶', items: ids.filter((i) => store.peek(i)?.kind === 'expense') }), run({ ids }) { const l = [...new Set(ids.filter(i=>store.peek(i)?.kind==='expense'))]; if (!l.length) throw new Error('找不到要刪除的收支'); store.remove(l); return { message: `${l.length} 筆移到垃圾桶`, ids: l }; } },
  { name: 'set_budget', title: '設預算', icon: 'wallet', perm: 'update', keywords: '預算 每月 上限', desc: '設一個月的預算。category 不填是整個月；amount 是 0 就拿掉。', params: { type: 'object', required: ['amount'], properties: { amount: N('金額'), category: S('分類') } }, brief: (a) => `${a.category || '整個月'}　${Number(a.amount || 0).toLocaleString('en-US')}`,
    async match(t) { const m = /^(?:把|幫我)?(?:設|設定|改)?(?:這個月|每個?月)?(?:的)?\s*(.{0,6}?)(?:的)?預算\s*(?:是|為|設(?:成|為)?|改(?:成|為)?|：|:)?\s*(?:nt\$|\$)?\s*([\d,]+)\s*(萬|千)?\s*(?:元|塊)?$/i.exec(t.trim()); if (!m) return null; const L = await D(), q = m[1].replace(/設|定|每|月|的|整個/g, '').trim(), c = q && L.cats('out').find((x) => x.name === q || x.id === L.guessCat(q)); if (q && !c) return null; return { args: { amount: +m[2].replace(/,/g, '') * ({ 萬: 1e4, 千: 1e3 }[m[3]] || 1), ...(c && { category: c.name }) }, score: 0.9 }; },
    async run({ amount, category: c }) { const L = await D(), cat = c ? category(L, c, 'out') : 'all'; if (!Number.isFinite(amount)||amount<0||amount>1e12) throw new Error('要說預算是多少'); if (cat !== 'all' && !L.cats('out').some((x) => x.id === cat)) throw new Error(`沒有「${c}」這個分類`); L.setBudget(cat, amount); return { message: `${cat === 'all' ? '這個月' : L.catOf(cat).name}的預算${amount > 0 ? `設成 ${L.fmt(amount)}` : '拿掉了'}`, open: '#/ledger/budget' }; } },
  { name: 'add_recurring', title: '加固定收支', icon: 'repeat', perm: 'create', keywords: '房租 訂閱 每月 固定 薪水 分期', desc: '新增固定收支。kind：fixed 一般固定、sub 訂閱、plan 分期（要給 times 期數，amount 是每期）。unit 是 day、week、month、year；start 是第一次的日期；auto 到期自動記下來。', params: { type: 'object', required: ['title', 'amount', 'unit'], properties: { title: S('名稱'), amount: N('金額'), kind: S('哪一種', { enum: ['fixed', 'sub', 'plan'] }), type: S('種類', { enum: ['out', 'in'] }), unit: S('單位', { enum: ['day', 'week', 'month', 'year'] }), every: { type: 'integer', title: '每幾個單位', default: 1 }, start: S('第一次'), monthDay:{type:'integer',title:'每月指定日',minimum:1,maximum:31}, times: { type: 'integer', title: '共幾期' }, category: S('分類'), account: S('帳戶'), currency: S('幣別'), auto: { type: 'boolean', title: '到期自動記' } } }, brief: (a) => [a.title, a.amount, { week: '每週', month: '每月', year: '每年' }[a.unit]].filter(Boolean).join('　'),
    async match(t) {
      const m = /^(.{1,12}?)\s*(每(?:個)?(?:天|日|月|週|星期|年)|月繳|年繳)\s*(?:(\d{1,2})\s*[號日])?\s*(?:要?(?:付|繳|扣|花)?)?\s*(?:nt\$|\$)?\s*([\d,]+)\s*(?:元|塊)?$/i.exec(t.trim()) || /^(每(?:個)?(?:天|日|月|週|星期|年))\s*(?:(\d{1,2})\s*[號日])?\s*(?:要?(?:付|繳|扣|花))?\s*(.{1,12}?)\s*(?:nt\$|\$)?\s*([\d,]+)\s*(?:元|塊)?$/i.exec(t.trim()); if (!m || /提醒|記得/.test(t)) return null; const back = /^每/.test(m[1]), title = (back ? m[3] : m[1]).trim(), w = back ? m[1] : m[2], d = +(back ? m[2] : m[3]) || 0, L = await D(), amount = +m[4].replace(/,/g, ''); if (!(amount >= 10)) return null;
      if(d>31||d&&/天|每日/.test(w))return null;
      const at=d && !/週|星期|年/.test(w)?monthlyStart(d):null, type = L.guessCat(title, 'in') && !L.guessCat(title, 'out') ? 'in' : 'out'; return { args: { title, amount, unit: /天|每日/.test(w)?'day':/週|星期/.test(w) ? 'week' : /年/.test(w) ? 'year' : 'month', ...(type === 'in' && { type }), ...(at && { start: at,monthDay:d }) }, score: 0.9 };
    },
    async run(a) { const L = await D(), type = a.type === 'in' ? 'in' : 'out'; if (!(a.amount > 0)) throw new Error('要說多少錢'); validAmount(a.amount,cur(L,a.currency),L.round);
      if(!a.title?.trim())throw Error('請填名稱');
      if(a.every!=null&&(!Number.isInteger(a.every)||a.every<1||a.every>24))throw Error('週期請填 1 到 24');
      if((a.kind==='plan'||a.times!=null)&&(!Number.isInteger(a.times)||a.times<2||a.times>360))throw Error('期數請填 2 到 360');
      if(a.monthDay!=null&&(a.unit!=='month'||!Number.isInteger(a.monthDay)||a.monthDay<1||a.monthDay>31))throw Error('請核對每月扣款日');
      if (!['day', 'week', 'month', 'year'].includes(a.unit)) throw new Error('請說明每天、每週、每月或每年'); const as = a.times ? 'plan' : a.kind === 'sub' || (!a.kind && type === 'out' && (await G()).grpIn(a.title)) ? 'sub' : 'fixed', s = L.saveSub(null, { as, ...(as === 'sub' && { grp: (await G()).grpIn(a.title) || 'other' }), type, title: a.title, amount: a.amount, currency: cur(L, a.currency), category: category(L, a.category, type, a.title), account: account(L, a.account) || useDefault(L), every: { unit: a.unit, n: Math.max(1, a.every || 1) }, start: day(a.start||(a.monthDay&&monthlyStart(a.monthDay))), monthDay:a.monthDay||null, times: a.times || null, auto: a.auto ?? true, remind: 1 }); if (s.auto && s.next === today()) L.runAuto(); return { message: `${L.everyText(s.every)}${type === 'in' ? '收入' : '支出'} ${L.fmt(s.amount, s.currency)}「${s.title}」`, ids: [s.id], open: '#/ledger/fixed' }; } },
  { name: 'list_recurring', title: '查固定收支', icon: 'repeat', perm: 'read', keywords: '訂閱 分期 房租 接下來 扣款', desc: '看固定收支、訂閱和分期：多少錢、下一次什麼時候。kind 不填是全部。', params: { type: 'object', properties: { kind: S('哪一種', { enum: ['fixed', 'sub', 'plan'] }) } }, brief: (a) => ({ sub: '訂閱', plan: '分期' })[a.kind] || '固定收支',
    async match(t) { const s = t.trim().replace(/[？?。]/g, ''); if (/^(?:我)?(?:有|訂了)?(?:哪些|幾個|多少)?訂閱(?:有哪些|了什麼|多少錢)?$/.test(s)) return { args: { kind: 'sub' }, score: 0.95 }; if (/^(?:我)?(?:還)?有?(?:哪些|幾個)?分期(?:還剩多少|還有哪些|有哪些)?$/.test(s)) return { args: { kind: 'plan' }, score: 0.95 }; return null; },
    async run({ kind } = {}) { const L = await D(), l = L.subs().filter((s) => toolAllows(s)&&L.live(s) && (!kind || L.asOf(s) === kind)).sort((a, b) => a.next.localeCompare(b.next)), cost=L.recurring(l.filter(s=>s.type==='out')), name = { sub: '訂閱', plan: '分期' }[kind] || '固定收支'; return { message: l.length ? [`**${l.length} 個${name}，每月約 ${L.estimate(cost.month)}**`, ...(cost.missing?[`${cost.missing} 筆缺匯率，未計入`]:[]), ...l.slice(0, 12).map((s) => { const p = L.planOf(s); return `- ${L.nameOf(s)}　${L.fmt(L.myPart(s,L.expectedAmount(s)),s.currency)}　${fmtRelDay(s.next)}${p ? `　還剩 ${L.fmt(p.left, s.currency)}` : ''}`; })].join('\n') : `還沒有${name}`, data: l.map((s) => ({ id: s.id, 名稱: L.nameOf(s), 金額: s.amount, 幣別: s.currency, 下一次: s.next })), open: '#/ledger/fixed' + (kind === 'sub' || kind === 'plan' ? '?t=' + kind : '') }; } },
  { name: 'refund_expense', title: '記退款', icon: 'undo-2', perm: 'update', keywords: '退錢 退貨', desc: '一筆支出退了多少。id 從 list_expenses 來；amount 不填是全退。退款從原本那一類的支出扣掉，不算收入。', params: { type: 'object', required: ['id'], properties: { id: S('哪一筆'), amount: N('退多少'), date: S('哪一天') } }, async preview({ id, amount }) { const L = await D(), e = store.peek(id); return e?.kind === 'expense' ? { text: `「${L.nameOf(e)}」退 ${L.fmt(amount ?? e.amount - L.refunded(id), e.currency)}` } : null; },
    async run({ id, amount, date }) { const L = await D(), e = store.peek(id); if (e?.kind !== 'expense' || e.type !== 'out') throw new Error('找不到這筆支出'); const rest = L.round(e.amount - L.refunded(id), e.currency), n = amount==null?rest:validAmount(amount,e.currency,L.round); if (!(n > 0) || n > rest) throw new Error(`最多還能退 ${L.fmt(rest, e.currency)}`); const r = L.refund(e, { amount: n, date: postingDay(date) }); return { message: `「${L.nameOf(e)}」退回 ${L.fmt(n, e.currency)}`, ids: [r.id], open: '#/ledger/' + r.id }; } },
  { name: 'add_saving', title: '存進目標', icon: 'piggy-bank', perm: 'update', keywords: '存錢 目標', desc: '把一筆錢記進存錢目標。goal 是目標名稱；amount 是負的代表拿出來。沒有這個目標時要先請使用者建立，不要自己編總額。', params: { type: 'object', required: ['goal', 'amount'], properties: { goal: S('哪個目標'), amount: N('多少') } }, brief: (a) => `${a.goal}　${Number(a.amount || 0).toLocaleString('en-US')}`,
    async match(t) { const m = /^(?:幫我)?(.{1,12}?)(?:基金|目標)?\s*(?:再)?存(?:了|進|入)?\s*(?:nt\$|\$)?\s*([\d,]+)\s*(?:元|塊)?$/i.exec(t.trim()) || /^(?:幫我)?存\s*(?:nt\$|\$)?\s*([\d,]+)\s*(?:元|塊)?(?:到|進|給)\s*(.{1,12})$/i.exec(t.trim()); if (!m) return null; const L = await D(), [g, n] = /^[\d,]+$/.test(m[1]) ? [m[2], m[1]] : [m[1], m[2]], f = L.funds().find((x) => !x.done && (x.title.includes(g.trim()) || g.includes(x.title))); return f ? { args: { goal: f.title, amount: +n.replace(/,/g, '') }, score: 0.96 } : null; },
    async run({ goal, amount }) { const L = await D(), fs=L.funds().filter(toolAllows),f = fs.find((x) => x.title === goal || x.id === goal) || fs.find((x) => x.title.includes(goal)); if (!f) throw new Error(`沒有「${goal}」這個存錢目標`); if(f.secret || f.locked || f.done)throw Error('無法變更這個存錢目標');
      amount=Math.sign(amount)*validAmount(Math.abs(amount),L.base(),L.round); const x = L.fundOf(f); if (amount < 0 && -amount > x.have) throw new Error('沒有存這麼多'); store.update(f.id, { logs: [...(f.logs || []), L.fundMove(f,amount)] }, { label: `存 ${amount}` }); const y = L.fundOf(store.peek(f.id)); return { message: `「${f.title}」${amount > 0 ? '存了' : '拿出'} ${L.fmt(Math.abs(amount))}，${y.p >= 1 ? '存到了' : `還差 ${L.fmt(y.left)}`}`, ids: [f.id], open: '#/ledger/' + f.id }; } },
  ...actionTools, ...reportTools,...vaultTools
].map(guard);
const pickKeys = (e) => Object.fromEntries(['type', 'amount', 'currency', 'rate', 'rateTo', 'category', 'account', 'to', 'date', 'time', 'title', 'note', 'receipt', 'projectId', 'shop', 'tags', 'need', 'split', 'payer', 'bookId', 'settle', 'refundOf', 'invoice', 'items'].filter((k) => e[k] !== undefined).map((k) => [k, e[k]]));

// ── 提醒 ── 通知裡預設只寫名稱，不寫金額
export const REMIND = { on: true, at: '09:00', amount: false }, remindOf = (get = settings.peek) => ({ ...REMIND, ...get('ledger.remind', {}) });
export async function ledgerReminders({ from, to }) {
  const c = remindOf(); if (!c.on||(await import('./lock.mjs')).shut()) return []; const L = await D(), ymd = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, a = ymd(from), b = ymd(to), out = [];
  for (const { sub: s, date } of L.ahead(a, addDays(b, 31))) { if (s.remind < 0) continue; const d = addDays(date, -s.remind), when = s.remind === 0 ? '今天' : s.remind === 1 ? '明天' : `${s.remind} 天後`; if (!daysOf(a, b).includes(d)) continue; out.push({ key: `sub:${s.id}:${date}`, at: Date.parse(`${d}T${s.remindAt||c.at}:00`), title: s.trial && date === s.start ? `「${L.nameOf(s)}」免費試用${when}結束` : `「${L.nameOf(s)}」${when}${s.type === 'in' ? '入帳' : L.asOf(s) === 'sub' ? '續費' : '到期'}`, body: c.amount&&!L.veiled()&&!L.accOf(s.account)?.hide ? L.plain(L.expectedAmount(s,date), s.currency) : s.trial && date === s.start ? '不想續訂的話，記得先取消' : s.auto ? '到時候會自動記下來' : '到了記得回來按一下', icon: 'repeat', tone: 'matcha', open: s.service?'#/ledger/'+(s.type==='in'?'income':'bills'):'#/ledger/fixed' + (L.asOf(s) === 'sub' ? '?t=sub' : L.asOf(s) === 'plan' ? '?t=plan' : '') }); }
  // 信用卡：還有沒繳的才提醒
  for (const x of L.accounts()) { const y = L.billOf(x); if (!y?.due || !(y.left > 0)||x.bank?.remind===false) continue; for (const n of new Set([x.bank?.remind??3, 0])) { const d = addDays(y.due, -n); if (daysOf(a, b).includes(d)) out.push({ key: `card:${x.id}:${y.due}:${n}`, at: Date.parse(`${d}T${c.at}:00`), title: `「${x.title}」${n ? n+' 天後' : '今天'}是繳款日`, body: c.amount&&!x.hide&&!L.veiled() ? L.plain(y.left, x.currency) : '繳完記得回來記一筆', icon: 'credit-card', tone: 'taro', open: '#/ledger/acc/' + x.id }); } }
  if(!(await import('./lock.mjs')).shut()){
    const P=await import('./possessions.mjs');
    const remind=(date,key,title,open)=>{
      for(const n of [3,0]){
        const d=addDays(date,-n);
        if(d>=a&&d<=b)out.push({key:`${key}:${date}:${n}`,at:Date.parse(`${d}T${c.at}:00`),title:(n?'3 天後':'今天')+' · '+title,body:'打開起司錢包查看',icon:'wallet',tone:'matcha',open});
      }
    };
    const {upcoming}=await import('./order-data.mjs');
    for(const {o,date,label} of upcoming(a,daysOf(a,b).length+3)){
      remind(date,'orders:'+o.id+':'+label,o.title+' · '+label,o.kind==='moneycoupon'?'#/ledger/orders?t=coupon':'#/ledger/orders?id='+o.id);
    }
    for(const x of L.accounts())if(x.expires)remind(x.expires,'expires:'+x.id,`${x.title} 到期`,'#/ledger/acc/'+x.id);
    for(const x of P.items()){
      for(const d of P.reminders(x,a,daysOf(a,b).length+3))remind(d.date,`item:${x.id}:${d.label}`,`${x.title} · ${d.label}`,'#/ledger/items?id='+x.id);
    }
  }
  return out;
}
