// 一句話改文字樣式：「把標題置中」「把『結論』放大」「整篇改成楷體」。和編輯器裡按的是同一種標記，按復原也回得去。
import * as M from '../../../editor/model.mjs';
import { markRange, plainOf } from '../../../editor/inline.mjs';
import { ALIGNABLE } from '../../../editor/blocks-text.mjs';
import { isTextType } from '../../../editor/registry.mjs';

// 說法 → 要改的欄位。前面的先比，「標楷體」才不會被當成別的
const TINT = { 紅: 'strawberry', 粉紅: 'strawberry', 橘: 'caramel', 橙: 'caramel', 黃: 'cheese', 綠: 'matcha', 藍: 'sea', 紫: 'taro', 棕: 'cocoa', 咖啡: 'cocoa' };
const LOOKS = [
  [/^(?:水平)?(?:置中|居中)(?:對齊)?$|^(?:放(?:在|到)?)?(?:正)?中間$|^對齊中間$/, () => ({ align: 'center' })],
  [/^(?:靠|齊|向)右(?:邊)?(?:對齊)?$|^對齊右邊$/, () => ({ align: 'right' })], [/^(?:靠|齊|向)左(?:邊)?(?:對齊)?$|^對齊左邊$/, () => ({ align: 'left' })],
  [/^(?:放到?)?(?:最|特)大(?:的?(?:字|字級|字體))?$/, () => ({ size: 'xl' })], [/^放大(?:一?點|一些)?$|^大(?:一?點|一些|一號)(?:的?字)?$|^大(?:字|的字)$/, () => ({ size: 'l' })],
  [/^縮小(?:一?點|一些)?$|^小(?:一?點|一些|一號)(?:的?字)?$|^小(?:字|的字)$/, () => ({ size: 's' })], [/^(?:一般|正常|原本|原來)的?(?:大小|字級)$/, () => ({ size: 'normal' })],
  [/^標?楷體(?:字)?$/, () => ({ font: 'kai' })], [/^(?:新?細?明體|宋體)(?:字)?$/, () => ({ font: 'ming' })], [/^等寬(?:字|字體)?$/, () => ({ font: 'mono' })], [/^(?:內文|一般|原本|原來)的?字體$/, () => ({ font: 'body' })],
  [/^(粉紅|紅|橘|橙|黃|綠|藍|紫|棕|咖啡)色?的?底色?$/, (m) => ({ bg: TINT[m[1]] })], [/^(粉紅|紅|橘|橙|黃|綠|藍|紫|棕|咖啡)色(?:的?字)?$/, (m) => ({ color: TINT[m[1]] })]
];
const lookOf = (s) => { for (const [re, make] of LOOKS) { const m = re.exec(s); if (m) return make(m); } return null; };
const PLEASE = /^(?:請|麻煩|幫我|幫忙|可以)*(?:把|將|讓)?/, TO = /(?:都|全部)?(?:改成|換成|變成|設成|設為|弄成|標成|調成|改用|用|改|換|調|標)?$/;
const HEADS = /^(?:(?:這|那)[則篇]?(?:筆記|文章)?的?)?(?:所有|全部|每個|每一個|各個)?的?(?:大|中|小)?標題$/, ALL = /^(?:(?:這|那)[則篇](?:筆記|文章)?|整[篇則份](?:筆記|文章)?|全文|內文|全部的?(?:字|文字|內容)?|所有的?(?:字|文字|內容))的?(?:字|文字)?$/;
const QUOTED = /^[「『"“]([^「」『』"“”]{1,60})[」』"”](?:(?:這|那)?(?:[一兩二三四五六七八九十\d]+|幾)?個?字|(?:這|那)?(?:一)?[段句行])?$/;

/** 「把 X 變成 Y」→ { find｜part, 要改的樣式 }；聽不懂回 null。has(字)：眼前的筆記裡有沒有這幾個字 */
export function readLook(text, has = () => false) {
  const s = String(text).trim().replace(/[。！!]$/, '').replace(PLEASE, ''); if (!s || s.length > 80) return null;
  for (let i = 1; i < s.length; i++) {
    const look = lookOf(s.slice(i)); if (!look) continue;
    const what = s.slice(0, i).replace(TO, '').trim(), quoted = QUOTED.exec(what)?.[1]; if (!what) continue;
    if (quoted) return { find: quoted, ...look }; if (HEADS.test(what)) return { part: 'heads', ...look }; if (ALL.test(what)) return { part: 'all', ...look };
    return what.length <= 30 && has(what) ? { find: what, ...look } : null;
  }
  return null;
}

const spotsOf = (text, find) => { const out = []; for (let i = text.indexOf(find); find && i >= 0; i = text.indexOf(find, i + find.length)) out.push([i, i + find.length]); return out; };
export const hasText = (blocks, find) => blocks.some((b) => (isTextType(b.type) && plainOf(M.runsOf(b)).includes(find)) || (b.cols || []).some((c) => hasText(c.blocks || [], find)));
/** → { blocks, count 改了幾段 }。鎖定的段落不動 */
export function styleBlocks(blocks, { find, part = 'all', align, size, font, color, bg }) {
  const marks = [['size', size, 'normal'], ['font', font, 'body'], ['color', color, 'none'], ['bg', bg, 'none']].filter(([, v]) => v).map(([k, v, none]) => [k, v === none ? false : v]); let count = 0;
  const one = (b) => {
    if (b.type === 'columns') return { ...b, cols: (b.cols || []).map((c) => ({ ...c, blocks: (c.blocks || []).map(one) })) };
    if (!isTextType(b.type) || b.locked) return b;
    const text = plainOf(M.runsOf(b)), spots = find ? spotsOf(text, find) : text && (part !== 'heads' || b.type === 'heading') ? [[0, text.length]] : []; if (!spots.length) return b;
    let runs = M.runsOf(b), next = b; for (const [a, z] of spots) for (const [k, v] of marks) runs = markRange(runs, a, z, k, v);
    if (marks.length) next = M.withRuns(b, runs); if (align && ALIGNABLE.has(b.type)) next = M.patchBlock(next, { align: align === 'left' ? undefined : align });
    if (next.content === b.content && (next.align || '') === (b.align || '')) return b; count++; return next;
  };
  return { blocks: blocks.map(one), count };
}
