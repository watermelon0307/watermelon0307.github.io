// 兩種東西：picklist（常抽的清單，例如午餐）和 decision（認真想的決定）
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { shortId } from '../../core/id.mjs';
import { today, addDays, nowISO, fmtRelDay } from '../../core/time.mjs';
export const row = (name, d) => ({ id: 'o' + shortId(5), name, ...d }), WEIGHTS = ['', '一點點', '有點', '重要', '很重要', '最重要'];
export const STARTERS = [['午餐吃什麼', ['拉麵', '便當', '水餃', '壽司', '咖哩', '義大利麵']], ['週末做什麼', ['看電影', '在家休息', '爬山', '找朋友', '逛書店']], ['誰去洗碗', ['我', '你']]];
export const lists = () => store.all('picklist', { archived: false }).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
export const makeList = (title, names = [], o, id) => store.create('picklist', { ...(id && { id }), title, items: names.map((n) => (typeof n === 'string' ? row(n) : n)), log: [] }, { label: `新增清單「${title || '未命名'}」`, ...o });
export const activeList = () => { const id = settings.get('decide.list', null), l = id && store.get(id); return l && !l.deletedAt ? l : lists()[0] || null; };
/** 抽到的結果記下來（最近 60 次），看得出是不是老是抽到同一個 */
export const logPick = (id, how, result) => { const l = store.peek(id); if (l) store.update(id, { log: [{ at: nowISO(), how, result }, ...(l.log || [])].slice(0, 60) }, { undo: false }); };

export const DEFAULTS = { title: '', note: '', state: 'open', options: [], criteria: [], scores: {}, pros: {}, cons: {}, worst: {}, ahead: {}, by: null, choice: null, reason: '', sure: 70, expect: '', letter: '', decidedAt: null, reviewAt: null, review: null };
export const createDecision = (d = {}, o) => store.create('decision', { ...structuredClone(DEFAULTS), ...d, options: (d.options || []).map((x) => (typeof x === 'string' ? row(x) : x)), criteria: (d.criteria || []).map((x) => (typeof x === 'string' ? row(x, { weight: 3 }) : x)) }, { label: `新增決定「${d.title || '未命名'}」`, ...o });
export const titleFor = (d) => (d?.title || '').trim() || '還沒寫的決定', nameOf = (d, id) => d.options.find((o) => o.id === id)?.name || '還沒寫的選項';
export const isDue = (d) => d.state === 'decided' && d.reviewAt && d.reviewAt <= today();
export function stateText(d) { if (d.state === 'reviewed') return `選了「${nameOf(d, d.choice)}」，${{ better: '比想的好', same: '跟想的差不多', worse: '比想的差' }[d.review?.result] || '回頭看過了'}`; if (d.state === 'decided') return `選了「${nameOf(d, d.choice)}」，${isDue(d) ? '可以回頭看了' : d.reviewAt ? `${fmtRelDay(d.reviewAt)}回頭看` : '沒有設回頭看的日子'}`; return `${d.options.length} 個選項，還在想${d.by ? `，${fmtRelDay(d.by)}以前要決定` : ''}`; }
export const REVIEW = [{ v: 30, label: '一個月' }, { v: 90, label: '三個月' }, { v: 180, label: '半年' }, { v: 365, label: '一年' }], later = (n) => addDays(today(), n);
/** 有把握的時候準不準：把說「八成以上把握」的決定拿來看有幾個如預期 */
export function calibration(list) { const l = list.filter((d) => d.state === 'reviewed' && d.review), at = (a, b) => { const x = l.filter((d) => d.sure >= a && d.sure < b); return { n: x.length, ok: x.filter((d) => d.review.result !== 'worse').length }; }; return { n: l.length, sure: at(80, 101), half: at(0, 80), again: l.filter((d) => d.review.again).length }; }
