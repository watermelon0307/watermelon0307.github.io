// 願望的資料與動作。放在共用的資料庫格式裡：collection.system 'wishes' ＋ record.props
import { store } from '../../core/store.mjs';
import { addDays, nowISO, today, fmtDate } from '../../core/time.mjs';

export const TYPES = [{ v: 'want', label: '想要的', icon: 'gift' }, { v: 'go', label: '想去的', icon: 'map-pin' }, { v: 'do', label: '想做的', icon: 'sparkles' }, { v: 'be', label: '想成為的', icon: 'sprout' }, { v: 'gift', label: '送人的', icon: 'hand-heart' }];
export const typeOf = (w) => TYPES.find((t) => t.v === w.props?.type) || TYPES[0];
const opt = (id, name, color, done) => ({ id, name, color, ...(done && { done }) });
export const FIELDS = [
  { id: 'type', name: '種類', type: 'select', options: [opt('want', '想要的', 'cheese'), opt('go', '想去的', 'sea'), opt('do', '想做的', 'strawberry'), opt('be', '想成為的', 'matcha'), opt('gift', '送人的', 'taro')] },
  { id: 'state', name: '狀態', type: 'status', options: [opt('want', '還想要', 'matcha'), opt('wait', '先放著', 'gray'), opt('done', '實現了', 'cheese', true), opt('drop', '放下了', 'gray', true)] },
  { id: 'price', name: '價格', type: 'currency', currency: 'TWD' }, { id: 'saved', name: '存到', type: 'currency', currency: 'TWD' }, { id: 'stars', name: '多想要', type: 'rating', max: 5 }, { id: 'why', name: '為什麼', type: 'longtext' }, { id: 'photo', name: '照片', type: 'image' }, { id: 'url', name: '連結', type: 'url' }, { id: 'tags', name: '標籤', type: 'tags' },
  { id: 'until', name: '放到哪天再決定', type: 'date' }, { id: 'done', name: '實現的日子', type: 'date' }, { id: 'forName', name: '送給', type: 'text' }, { id: 'by', name: '哪天之前', type: 'date' }
];
export const VIEWS = [{ id: 'cards', type: 'gallery', name: '卡片', sort: [], filter: { op: 'and', rules: [] }, show: ['type', 'price'], cover: 'photo', opts: {} }, { id: 'table', type: 'table', name: '表格', sort: [], filter: { op: 'and', rules: [] }, show: ['type', 'state', 'price', 'saved', 'stars'], opts: {} }];

export const book = () => store.all('collection').find((c) => c.system === 'wishes');
export const ensureBook = () => book() || store.create('collection', { title: '願望', system: 'wishes', home: '#/wishes', icon: 'tree-deciduous', color: 'matcha', fields: FIELDS, views: VIEWS }, { undo: false });
export const wishes = () => { const b = book(); return b ? store.all('record').filter((r) => r.collectionId === b.id) : []; };
/** want 想要｜wait 還在放｜ask 三十天到了，要問一次｜done 實現｜drop 放下 */
export const stateOf = (w, T = today()) => { const p = w.props || {}; return p.done ? 'done' : p.state === 'drop' ? 'drop' : p.until ? (p.until > T ? 'wait' : 'ask') : 'want'; };
export const part = (w) => (w.props?.price > 0 ? Math.min(1, Math.max(0, (w.props.saved || 0) / w.props.price)) : 0);
export const money = (n) => `${Math.round(n || 0).toLocaleString('en-US')} 元`;

export const add = ({ title, ...props }) => store.create('record', { collectionId: ensureBook().id, home: '#/wishes', title: title.trim(), props: { type: 'want', state: props.until ? 'wait' : 'want', ...props } }, { label: '掛上願望' });
export const setProps = (id, x, label = '改願望') => store.update(id, { props: { ...store.peek(id).props, ...x } }, { label });
export const wait = (id) => setProps(id, { until: addDays(today(), 30), state: 'wait' }, '先放三十天');
export const keepWant = (id) => setProps(id, { until: null, state: 'want' }, '還是想要');
export const drop = (id) => setProps(id, { until: null, state: 'drop' }, '放下了');
export function save(id, amount) { const w = store.peek(id), saved = Math.max(0, (w.props.saved || 0) + amount); return store.update(id, { props: { ...w.props, saved }, saves: [...(w.saves || []), { at: nowISO(), amount: saved - (w.props.saved || 0) }].slice(-200) }, { label: amount < 0 ? '拿出一些' : '存一點' }); }
/** 實現了。spend 有值就順便在記帳留一筆 */
export function fulfil(id, { spend = 0, date = today() } = {}) {
  return store.tx('願望實現了', () => { const w = setProps(id, { done: date, until: null, state: 'done' }); if (spend > 0) store.create('expense', { title: w.title, type: 'out', amount: spend, currency: 'TWD', date, category: w.props.type === 'go' ? '旅行' : w.props.type === 'gift' ? '禮物' : '購物', links: [{ to: id, rel: '願望' }] }); return w; });
}

// ── 芝芝用的工具 ──
const KIND = [['go', /(想)?去(?!年)|旅行|看(海|雪|極光)/], ['be', /(想)?(成為|變成|當上)/], ['do', /想(學|做|試|寫|煮|完成)|學會/]];
export function fromTool({ title, type, price, why, url, person, wait: w }) {
  if (!title?.trim()) throw new Error('願望要有個名字'); if (price < 0) throw new Error('價格不能是負的');
  const o = add({ title: title.trim().slice(0, 120), type: type || (person ? 'gift' : KIND.find(([, re]) => re.test(title))?.[0] || 'want'), ...(price && { price }), ...(why && { why }), ...(url && /^https?:/.test(url) && { url }), ...(person && { forName: person }), ...(w && { until: addDays(today(), 30), state: 'wait' }) });
  return { message: `「${o.title}」掛上去了${w ? `，${fmtDate(o.props.until)}再問你一次` : ''}`, ids: [o.id], open: '#/wishes/' + o.id };
}
const find = (name) => { const l = wishes().filter((w) => stateOf(w) !== 'drop'), hit = l.filter((w) => w.title.includes(name) || name.includes(w.title)); if (!hit.length) throw new Error(`樹上沒有「${name}」`); return hit[0]; };
export const previewSave = ({ title, amount }) => { const w = find(title); return { rows: [{ title: w.title, from: money(w.props.saved), to: money(Math.max(0, (w.props.saved || 0) + amount)) }] }; };
export function saveTool({ title, amount }) { if (!amount) throw new Error('要存多少呢'); const w = save(find(title).id, amount), p = part(w); return { message: `「${w.title}」存到 ${money(w.props.saved)}${w.props.price ? `，${p >= 1 ? '已經夠了' : `還差 ${money(w.props.price - w.props.saved)}`}` : ''}`, ids: [w.id], open: '#/wishes/' + w.id }; }
const priceIn = (s) => { const m = /(?:\$|NT\$?\s*)?(\d[\d,]*(?:\.\d+)?)\s*(萬)?\s*(?:元|塊|塊錢)/i.exec(s); return m ? { price: +m[1].replaceAll(',', '') * (m[2] ? 1e4 : 1), rest: s.replace(m[0], '').trim() } : { rest: s }; };
export function matchAdd(text) {
  const m = /^(?:請|幫我)*(?:許願|(?:把|將)?(.*?)(?:加到|加進|放進|掛到|掛上)?(?:我的)?(?:願望(?:清單|樹)?)(?:加上|加|新增|上|裡)?)[：:，,\s]*(.*)$/.exec(text.trim()); if (!m || /(有什麼|哪些|看|打開|找)/.test(text)) return null;
  const { price, rest } = priceIn((m[2] || m[1] || '').trim()), title = rest.replace(/^(我)?想要?(?=[一買])|^(我)?想要/, '').replace(/[，,、\s]+$/, '').trim(); return title ? { args: { title, ...(price && { price }) }, score: 0.9 } : { args: {}, score: 0.7, ask: [{ field: 'title', text: '想許什麼願？', options: [] }] };
}
export function matchSave(text) { const m = /^(?:請|幫我)*(?:為|幫|替)?(.+?)(?:又|再)?存了?\s*(\d[\d,]*)\s*(?:元|塊)?$/.exec(text.trim()); if (!m) return null; const name = m[1].replace(/(的)?願望$/, '').trim(); return wishes().some((w) => w.title.includes(name) || name.includes(w.title)) ? { args: { title: name, amount: +m[2].replaceAll(',', '') }, score: 0.9 } : null; }
