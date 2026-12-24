// 第二大腦給芝芝用的動作（續）：頁面快照、換成立體的地圖。畫面上的按鈕和這裡叫的是同一份函式。
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { P, S, T } from '../home/life/tool.mjs';
import { noteArg } from '../notes/which.mjs';

const START = /^(?:請|麻煩|可以|幫忙|幫我|替我|我想要?|我要)+/, trim = (t) => t.trim().replace(START, '').replace(/[。！!]+$/, ''), note = S('筆記的編號或標題');
const snaps = () => import('./page-snaps.mjs'), whole = (s) => /知識庫|第二大腦|資料庫|全部|所有|整個|每一則/.test(s);

// ---------- 句子 ----------
const WITH = '(?:連同|連帶|連著|連|包含|包括|以及|加上|和|跟|與|還有)', THING = '(?:待辦|任務|日程|行程|附件|檔案|引用的?筆記|連到的?(?:東西|筆記))', MAKE = '(?:留|存|拍|做|建立?|保留|保存)(?:下來?|成|個)?(?:一|個)?[份張個]?', NOW = '(?:的?(?:現在|目前|當下|今天)(?:的)?(?:樣子|狀態|內容)?)?', ALSO = `(?:[，,、]?${WITH}(?:它|裡面|相關|連到|所有|全部)?的?.{0,20}?${THING}.{0,12}?)`;
const TAKE = [
  new RegExp(`^(?:把|將|幫|替|給|為)?(.{0,30}?)${NOW}${ALSO}?[，,]?(?:一起|一併|都)?(?:先)?${MAKE}(?:現在的|頁面|筆記)?快照$`),              // 把這一頁連同待辦留一份快照
  new RegExp(`^(?:把|將|幫|替)?(.{0,30}?)${NOW}${ALSO}(?:一起|一併|都|照現在的樣子)(?:先)?${MAKE}(?:起來|下來)?$`),                             // 這一頁和它的待辦一起存一份
  new RegExp(`^${MAKE}(.{0,30}?)的?(?:頁面)?快照$`)                                                                                                 // 留一份這一頁的快照
];
const CALLED = /[，,\s]*(?:名字|標題)?(?:叫做?|取名(?:叫|為)?|命名為?)\s*[「『]?([^「」『』]{1,30}?)[」』]?$/;
async function takeOf(raw, ctx) {
  let t = trim(raw); const name = CALLED.exec(t)?.[1]; if (name) t = t.replace(CALLED, ''); const m = TAKE.map((r) => r.exec(t)).find(Boolean); if (!m || whole(m[1]) || (!/快照/.test(t) && !/[則篇頁]|筆記/.test(m[1]))) return null;
  const got = await noteArg(m[1], 'note', ctx, '留下'); return got && { ...got, args: { ...got.args, ...(name && { label: name }) }, score: 0.94 };
}
const SEE = /^(?:打開|看看?|列出|找(?:一下)?|顯示|我)(?:一下)?(.{0,30}?)(?:之前|以前)?(?:有)?(?:留(?:下來?)?(?:過)?的|有哪些|的)?(?:頁面)?快照(?:有哪些|清單|列表)?[?？]?$/, WHICH = /^(.{0,30}?)(?:有)?(?:留(?:下來)?過)?(?:哪些|幾份|沒有)(?:頁面)?快照[?？]?$/, KEPT = /^(?:打開|看看?|列出)(?:留下來的頁面|頁面快照)$/;
async function seeOf(raw, ctx) { const t = trim(raw); if (KEPT.test(t)) return { args: {}, score: 0.93 }; const m = SEE.exec(t) || WHICH.exec(t); if (!m || whole(m[1])) return null; if (!m[1].trim()) return { args: {}, score: 0.92 }; const got = await noteArg(m[1], 'note', ctx, '看'); return got && { ...got, score: 0.93 }; }
const PART = '(?:的?(待辦|任務|日程|行程|內容|內文|筆記)(?:都)?)?', LAST = '(?:上次|上一份|最近|最新|之前)?(?:的|那份|那張|留的)?', BACK = [new RegExp(`^(?:把|將)?(.{0,30}?)${PART}(?:還原|恢復|換回|回到|變回)(?:到|成|回)?${LAST}快照(?:裡|時|那時候?)?(?:的)?(?:樣子|內容|時候)?$`), new RegExp(`^用${LAST}快照(?:把|將)?(.{0,30}?)${PART}(?:還原|恢復|換回來?|救回來)$`)], ONLY = { 待辦: 'task', 任務: 'task', 日程: 'event', 行程: 'event', 內容: 'page', 內文: 'page' };
async function backOf(raw, ctx) { const m = BACK.map((r) => r.exec(trim(raw))).find(Boolean); if (!m || whole(m[1])) return null; const got = await noteArg(m[1], 'note', ctx, '還原'); return got && { ...got, args: { ...got.args, ...(ONLY[m[2]] && { only: ONLY[m[2]] }) }, score: 0.94 }; }
const DEEP = '(立體|3D|三維|平面)', MAP = '(?:地圖|圖譜|關係圖|關聯圖)', VIEW = [
  /^(?:打開|看看?|開啟?|進入|帶我(?:去|看)|顯示)?(?:我的|芝芝)?的?(?:筆記|知識)的?(宇宙)$/,
  new RegExp(`^(?:打開|看看?|開啟?|切換?(?:到|成)|換成|顯示)(?:一下)?(?:我的)?(?:筆記|知識)?的?${DEEP}的?(?:知識|筆記)?${MAP}$`, 'i'),
  new RegExp(`^(?:把|將)?(?:我的)?(?:知識|筆記|第二大腦)?的?${MAP}(?:改|換|切換?|變|轉)(?:成|到|為)(?:用)?${DEEP}的?(?:看|顯示)?$`, 'i'),
  new RegExp(`^用${DEEP}的?(?:方式|${MAP})?(?:來)?看(?:一下|看)?(?:我的)?(?:全部|所有)?的?(?:筆記|知識庫|第二大腦|(?:知識|筆記)?${MAP})$`, 'i')
];
const NEAR = new RegExp(`^(?:打開|看看?|顯示)(?:一下)?(.{1,30}?)的?(?:周圍|附近)(?:的)?(筆記|${MAP})?$`);
async function viewOf(raw, ctx) {
  const t = trim(raw), m = VIEW.map((r) => r.exec(t)).find(Boolean); if (m) return { args: { view: m[1] === '平面' ? 'flat' : 'space' }, score: 0.94 };
  const n = NEAR.exec(t); if (!n || !(n[2] || /筆記|這[一]?[則篇頁]|[「『]/.test(n[1]))) return null; const got = await noteArg(n[1], 'note', ctx, '看'); return got && { ...got, score: 0.93 };
}

// ---------- 動作 ----------
const roleName = { page: '內容', task: '待辦', event: '日程', note: '引用的筆記', file: '檔案' }, latest = async (id) => { const s = (await snaps()).snapsOf(id)[0]; if (!s) throw new Error(`「${titleOf(store.peek(id))}」還沒有留過快照`); return s; };
const target = async (ref, ctx) => { const { findNote } = await import('../notes/data.mjs'), o = store.peek(ref) || findNote(ref); if (!o || o.kind !== 'note' || o.deletedAt || store.veiled(o)) throw new Error('找不到這則筆記'); return o; };
/** 要換回來的：挑了種類就只有那幾樣；沒變的不用動 */
async function changed(ref, only, ctx) { const o = await target(ref, ctx), s = await latest(o.id), { diffOf } = await snaps(); return { s, list: diffOf(s).list.filter((r) => !['same', 'shut'].includes(r.state) && (!only || r.item.role === only)) }; }

export const list = [
  T('snapshot_note', '留一份頁面快照', 'create', 'camera', '把一則筆記連同它連到的待辦、日程、附件、引用的筆記，照現在的樣子留成一份。之後可以看、和現在比、只還原其中幾樣。', P({ note, label: S('這份叫什麼（可不填）') }, ['note']), {
    keywords: '頁面快照 連同待辦 留一份 保存現在的樣子', brief: () => '留一份頁面快照', match: takeOf,
    async run({ note: ref, label }, ctx) { const o = await target(ref, ctx), { takePage, sumOf } = await snaps(), s = await takePage(o.id, label), sum = sumOf(s); return { message: `「${titleOf(o)}」留好了${sum ? `，連同${sum}` : ''}`, ids: [s.id], open: '#/brain/snap/' + s.id }; } }),
  T('find_note_snapshots', '看頁面快照', 'read', 'file-clock', '列出留下來的頁面快照；可以只看某一則筆記的。', P({ note }), {
    keywords: '頁面快照 留下來的頁面', match: seeOf,
    async run({ note: ref }, ctx) { const o = ref && (await target(ref, ctx)), { snapsOf, sumOf } = await snaps(), l = snapsOf(o?.id), { fmtRelDay, dateOf } = await import('../../core/time.mjs'); return { message: l.length ? `有 ${l.length} 份：\n${l.slice(0, 8).map((s) => `・${s.title}（${fmtRelDay(dateOf(s.at))}${sumOf(s) ? '，' + sumOf(s) : ''}）`).join('\n')}` : o ? `「${titleOf(o)}」還沒有留過快照` : '還沒有留過頁面快照', ids: l.slice(0, 20).map((s) => s.id), open: o ? '#/brain/pages?note=' + o.id : '#/brain/pages' }; } }),
  T('restore_note_snapshot', '還原到上一份快照', 'update', 'undo-2', '把一則筆記（和它連到的東西）換回最近一份頁面快照的樣子。only 是只還原哪一種。還原前每一樣都會先存一版。', P({ note, only: S('只還原哪一種', { enum: ['page', 'task', 'event', 'note', 'file'], description: 'page 筆記內容、task 待辦、event 日程、note 引用的筆記、file 檔案；不填就是全部' }) }, ['note']), {
    keywords: '快照 還原 回到那時候', match: backOf,
    preview: async ({ note: ref, only }, ctx) => { const { list: l } = await changed(ref, only, ctx); return l.length ? l.map((r) => `・${roleName[r.item.role]}「${titleOf(r.was)}」：${r.text}`).join('\n') : '和快照一樣，沒有要還原的。'; },
    async run({ note: ref, only }, ctx) { const { s, list: l } = await changed(ref, only, ctx); if (!l.length) return { message: '和快照一樣，沒有要還原的。', open: '#/brain/snap/' + s.id }; const n = await (await snaps()).restoreItems(s, l.map((r) => r.item.id)); return { message: `${n} 樣換回快照的樣子了`, ids: l.map((r) => r.item.id), open: '#/notes/' + s.noteId, undo: true }; } }),
  T('show_note_map', '看筆記的關係圖', 'read', 'waypoints', '打開知識地圖。view：space 立體（可以轉著看）、flat 平面。給 note 就只看那一則周圍。', P({ view: S('平面或立體', { enum: ['space', 'flat'] }), note }), {
    keywords: '知識地圖 圖譜 立體 3D 筆記宇宙 周圍', match: viewOf,
    async run({ view, note: ref }, ctx) { const o = ref && (await target(ref, ctx)); if (view) settings.set('brain.look', (v = {}) => ({ ...v, space: view === 'space', list: false })); return { message: o ? `打開「${titleOf(o)}」周圍的筆記` : view === 'flat' ? '換成平面的了' : view ? '換成立體的了，拖著轉、點一下看內容' : '打開知識地圖', open: '#/brain' + (o ? '?near=' + o.id : '') }; } })
];
