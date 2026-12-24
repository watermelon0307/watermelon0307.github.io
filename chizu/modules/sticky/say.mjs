// 一句話 → 便利貼牆的哪個動作（沒有接模型時用）。只認「貼什麼、貼哪面牆、照什麼分」，做事的在 tools.mjs。
import { nlContext } from '../../ai/rules.mjs';
import { warmFind } from '../../core/find.mjs';
import { chineseNumber } from '../../nl/number.mjs';
import { parseWhen } from '../../nl/index.mjs';
import { WALL, allOf, named, nameIn, oneArg, openOne, pieces, plain } from '../../canvas/which.mjs';
import { notesOn } from './data.mjs';

const NOTE = '(?:便利貼|便條紙?|便籤)', COLORS = [['黃', /黃/], ['粉', /粉|紅/], ['紫', /紫/], ['綠', /綠/], ['藍', /藍/], ['棕', /棕|咖啡|褐/], ['灰', /灰/]], many = (w) => (!w ? 0 : /\d/.test(w) ? +w : /幾|些/.test(w) ? 2 : chineseNumber(w) || 0);
const first = (table, s) => table.find(([, re]) => re.test(s || ''))?.[0], bare = (s) => s.trim().replace(/^[「『"]([^「」『』]+)[」』"]$/, '$1').trim();

// ---------- 貼 ----------
const HOW_MANY = '(\\d+|[一二兩三四五六七八九十幾]+)?\\s*[張個]?', PAPER = '(?:新的?)?((?:淺|深|粉)?[黃紅粉紫綠藍棕灰]|咖啡)?色?的?';
const STICK = [
  new RegExp(`^(?:(?:在|往)(.{1,30}?)(?:上|裡)?(?:面)?)?(?:貼|寫|新增|加|記|黏)(?:上|下)?${HOW_MANY}${PAPER}${NOTE}(?:(?:到|在)(.{1,30}?)(?:上|裡)?(?:面)?)?[：:，,\\s]*([\\s\\S]+)$`),
  new RegExp(`^(?:在|往)(.{0,30}?牆)(?:上|裡)?(?:面)?(?:貼|寫|加|新增|記|黏)(?:上|下)?${HOW_MANY}${PAPER}[：:]\\s*([\\s\\S]+)$`),
  new RegExp(`^(?:貼|加|寫|記)(?:到|在|上)(.{0,30}?牆)(?:上|裡)?(?:面)?[：:]\\s*([\\s\\S]+)$`), new RegExp(`^(?:把|將)[「『"](.+)[」』"](?:貼到|貼在|貼上|加到|放到|記到)(.{0,30}?牆)(?:上|裡)?(?:面)?(?:去)?$`)
];
/** 說了「一張」就是一張；說了三張、或直接貼到牆上的「A、B、C」，一件事一張 */
function read(s) {
  let m = STICK[0].exec(s); if (m) return { wall: m[1] || m[4], n: many(m[2]), color: m[3], body: m[5] };
  m = STICK[1].exec(s); if (m) return { wall: m[1], n: many(m[2]) || 2, color: m[3], body: m[4], each: true };
  m = STICK[2].exec(s); if (m) return { wall: m[1], n: 2, body: m[2], each: true }; m = STICK[3].exec(s); return m && { wall: m[2], n: 1, body: m[1] };
}
export async function stick(t) {
  const s = plain(t); if (new RegExp(`^(?:貼|寫|新增|加)(?:上)?(?:一?張)?(?:新的?)?${NOTE}$`).test(s)) return { args: {}, score: 0.95, ask: [{ field: 'text', text: '便利貼上要寫什麼？' }] };
  const x = read(s); if (!x || !x.body.trim() || (!x.each && /^(?:到|在|上)/.test(x.body))) return null;
  const list = x.n > 1 ? pieces(x.body) : [bare(x.body)], color = first(COLORS, x.color), named = x.wall && /牆$|^[「『"]/.test(x.wall.trim()) ? await oneArg(x.wall, 'wall', WALL, '貼在') : { args: {} };
  return { ...named, args: { ...named.args, ...(list.length > 1 ? { texts: list } : { text: list[0] }), ...(color && { color }) }, score: 0.95 };
}

// ---------- 分組、排整齊 ----------
const BY = [['color', /顏色|顔色/], ['person', /負責人|誰|人員/], ['date', /日期|時間|期限|截止|哪天|月份/], ['content', /內容|主題|類別|種類|意思/], ['auto', /分組|分類|歸類|分堆/]];
const TIDY = '(?:整理|排整齊|排好|排齊|排列|對齊|分組|分類|歸類|分堆|分開|排|分)(?:整齊|好|開)*', HOW = '(?:(?:照|依|按|用|以)(?:照)?(.{1,8}?)(?:來|去)?)?';
const NOTES = [new RegExp(`^(?:把|將)?(.{0,30}?)(?:上|裡)?(?:面)?的?(?:所有|全部)?(?:的)?${NOTE}(?:都|全部|重新)*${HOW}${TIDY}$`), new RegExp(`^${HOW}(?:重新)?(?:整理|排好|排整齊|分組|分類)(?:好)?(.{0,30}?)(?:上|裡)?(?:面)?的?(?:所有|全部)?(?:的)?${NOTE}$`)];
const WALLS = [new RegExp(`^(?:把|將)?(.{0,30}?牆)(?:都|全部|重新)*${HOW}${TIDY}$`), new RegExp(`^(?:重新)?(?:整理|排好|排整齊)(.{0,30}?牆)$`)], ALONE = new RegExp(`^(?:照|依|按)(?:照)?(顏色|顔色|內容|主題|負責人)(?:來)?(?:分組|分類|歸類|分堆|排好|排整齊|整理)(?:好)?$`);
const loose = (w) => notesOn(w).filter((s) => !s.locked).length;
export async function tidy(t) {
  const s = plain(t), by = first(BY, s), how = by && { by }; if (/畫布|白板|收件箱/.test(s)) return null; await warmFind();
  const a = NOTES[0].exec(s), b = !a && NOTES[1].exec(s), about = a ? a[1] : b ? b[2] : null; if (about !== null && !/要|記得|明天|後天|今天|下?[週周]/.test(about)) { const at = /牆$|^[「『"]/.test(about.trim()) ? await oneArg(about, 'wall', WALL, '整理') : { args: {} }; return { ...at, args: { ...at.args, ...how }, score: 0.94 }; }
  // 「把靈感牆排整齊」：真的有這面牆、或說的是便利貼牆才算，不然可能是家裡的牆
  const w = WALLS.map((r) => r.exec(s)).find(Boolean); if (w) { const name = nameIn(w[1], WALL), hit = name ? named(WALL, name) : /便利貼牆/.test(w[1]) || openOne(WALL); return hit ? { args: { ...(hit.id && name && { wall: hit.id }), ...how }, score: 0.94 } : null; }
  if (!ALONE.test(s)) return null; const open = openOne(WALL), one = open || allOf(WALL)[0]; return one && loose(one) > 1 ? { args: how || {}, score: open ? 0.95 : 0.82 } : null;
}

// ---------- 變成待辦 ----------
const TURN = new RegExp(`^(?:把|將)(.{0,60}?)(?:的)?(?:這|那)?(?:幾|[一二兩三四五六七八九十\\d]+)?[張個]?${NOTE}(.{0,60}?)(?:都|也)?(?:變成|轉成|轉為|改成|排成|加進|加到|放進|當成)(?:我的)?(待辦|任務|日程|行程)(?:清單)?(?:[，,\\s]*(.{1,16}?)(?:以前|之前|前|到期|截止|要做完|做完)?)?$`);
/** 選到的那幾張：牆正打開著，而且真的選了 */
function chosen() { const s = typeof window !== 'undefined' && window.__wall; return s?.surface && s.id === openOne(WALL)?.id ? s.picked() : []; }
export function toTask(t, ctx) {
  const m = TURN.exec(plain(t)); if (!m) return null; const words = bare(`${m[1]}${m[2]}`.replace(/^(?:上面)?(?:寫著|寫了|寫|內容是)|(?:上面)?(?:寫著|寫的)$/g, '').replace(/^(?:這|那)$/, '')).replace(/的$/, ''), as = /日程|行程/.test(m[3]) ? 'event' : 'task', due = m[4] && parseWhen(m[4], ctx || nlContext())?.date, more = { as, ...(due && { due }) };
  if (words) return { args: { find: words, ...more }, score: 0.94 }; const ids = chosen(); return ids.length ? { args: { ids, ...more }, score: 0.94 } : { args: more, score: 0.9, ask: [{ field: 'find', text: '要變成待辦的是哪一張？說上面的幾個字' }] };
}
