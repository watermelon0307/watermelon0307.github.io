// 四象限的四格：叫什麼、哪一件在哪一格、怎麼放過去、怎麼聽懂「重要不緊急」。畫面（matrix.mjs）和芝芝的工具用同一份。
import { store } from '../../core/store.mjs';
import { today, diffDays } from '../../core/time.mjs';

export const QUADS = [{ id: '11', name: '先做', sub: '重要又緊急', none: '沒有火燒眉毛的事。' }, { id: '10', name: '排時間', sub: '重要，不急', none: '真正重要的事常常在這裡。' }, { id: '01', name: '快速處理', sub: '緊急，沒那麼重要', none: '能交給別人的也放這裡。' }, { id: '00', name: '之後再說', sub: '不急也不重要', none: '' }];
export const quadName = (q) => { const x = QUADS.find((o) => o.id === q); return x ? `${x.name}（${x.sub}）` : ''; };
/** 兩個數字：重要嗎、急嗎。沒特別指定時，兩天內到期算急、重要性高算重要；自己放過的照放的 */
export const quadOf = (t) => `${(t.matrix?.important ?? ['high', 'critical'].includes(t.priority)) ? 1 : 0}${(t.matrix?.urgent ?? (!!t.due && diffDays(today(), t.due) <= 2)) ? 1 : 0}`;
// 重要性跟著格子改，清單和四象限才不會講不一樣的話
export const quadPatch = (t, q) => { const important = q[0] === '1', high = ['high', 'critical'].includes(t.priority); return { matrix: { important, urgent: q[1] === '1' }, ...(important !== high && { priority: important ? 'high' : 'normal' }) }; };
export const putQuad = (id, q) => store.update(id, quadPatch(store.peek(id), q), { label: `放到「${QUADS.find((x) => x.id === q).name}」` });

// ---------- 認句子 ----------
const NOT = '(?:不|沒(?:有)?(?:那麼|這麼|很)?|不是(?:很|那麼)?|不太|不用|不必|並不)(?:很|太|是很)?', axis = (s, word) => (new RegExp(NOT + word).test(s) ? '0' : new RegExp(word).test(s) ? '1' : '');
const NUMBERED = [[/第?[一1]象限/, '11'], [/第?[二2]象限/, '10'], [/第?[三3]象限/, '01'], [/第?[四4]象限/, '00']];
/** 「重要不緊急」「不急也不重要」「第二象限」「之後再說那一格」→ '10'；兩軸要都說到才算 */
export function quadIn(text) {
  const s = String(text).replace(/四象限(?:裡面?)?的?/, '').trim(), named = QUADS.find((q) => new RegExp(`^${q.name}(?:的?(?:那|這)?一?(?:格|區|欄)?(?:裡面?)?)?$`).test(s)); if (named) return named.id;
  const n = NUMBERED.find(([re]) => re.test(s)); if (n) return n[1]; const a = axis(s, '重要'), b = axis(s, '(?:緊急|急|趕)'); return a && b ? a + b : null;
}
/** 說到哪一軸就回哪一軸：「不重要的」→ { important: false }；「重要又緊急」→ 兩個都是 */
export const axesIn = (text) => Object.fromEntries([['important', axis(text, '重要')], ['urgent', axis(text, '(?:緊急|急|趕)')]].filter(([, v]) => v).map(([k, v]) => [k, v === '1']));
// 只由「重要、緊急」和連接它們的字組成，才是在說格子；「放到重要資料夾」不是
const BIT = `(?:${NOT})?(?:很|最|超|非常|比較)?(?:重要|緊急|急|趕)`, JOIN = '(?:[，、,\\s]|又|也|而且?|並且?|且|但是?|可是|不過|卻|跟|和|及|的)*', CELL = `(?:四象限(?:裡面?)?的?)?[「『]?(?:${BIT}${JOIN}${BIT}|第?[一二三四1-4]象限|(?:先做|排時間|快速處理|之後再說)(?=的?(?:那|這)?一?(?:格|區|欄)|[」』]?$))[」』]?的?(?:那|這)?一?(?:格子?|象限|區|欄|位置|事情?|那邊)?(?:裡面?|去)?`;
const PUT = new RegExp(`^(?:請|麻煩|幫我|再)*(?:把|將)?\\s*[「『]?(.{1,40}?)[」』]?\\s*(?:這件事|這件|那件)?(?:放|排|移|歸|列|丟|拖|搬|擺|分|算|設|標|改|調)(?:類|記|成|到|進|在|為|入|作|去)+\\s*(${CELL})(?:吧|好了)?$`), IS = new RegExp(`^[「『]?(.{2,40}?)[」』]?\\s*(?:是|屬於|算是?)\\s*(${CELL})$`), ADD = new RegExp(`^(?:請|麻煩|幫我|再)*(?:在|往)\\s*(${CELL})\\s*(?:再|多)?(?:加|新增|放|記)(?:上|入|進)?(?:一件|一個)?(?:待辦)?[：:\\s]*(.{1,40})$`);
/** 「把整理房間放到重要不緊急」→ { what, quad } */
export function putIn(text) {
  const s = text.trim().replace(/[。.!！]+$/, ''), add = ADD.exec(s), m = add ? [0, add[2], add[1]] : PUT.exec(s) || IS.exec(s), quad = m && quadIn(m[2]); if (!quad) return null;
  const what = m[1].replace(/^(?:待辦|任務)[：:\s]*|(?:的)?(?:這個|這件)?(?:待辦|任務)$/g, '').trim(); return what && !/^(?:它|這|那|什麼|哪)/.test(what) ? { what, quad } : null;
}
