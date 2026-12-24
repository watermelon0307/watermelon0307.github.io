// 找照片：一句話裡的日期、顏色、最愛先抓出來，剩下的每個詞都要在說明、標籤、人、地方、相簿名稱、圖片描述或照片裡的字找得到。
import { nameOf } from '../../core/color.mjs';
import { foldText, has } from '../../core/find.mjs';
import { addDays, addMonths, startOfWeek, today } from '../../core/time.mjs';
import { sceneText, textOf } from '../files/about.mjs';
import { albums, clockOf, dayOf, nameOfWho, photos } from './data.mjs';

const COLORS = [['粉紅|粉', /粉紅/], ['紅', /^(?!.*粉).*紅/], ['橘|橙', /橘/], ['黃綠', /黃綠/], ['黃|金', /黃(?!綠)/], ['綠', /綠/], ['藍', /藍|青$/], ['青', /青/], ['紫', /紫/], ['棕|咖啡', /棕|橄欖/], ['黑', /黑|深灰/], ['白', /白|淺灰/], ['灰', /灰/]].map(([w, test]) => [new RegExp(`(?:${w})色(?:系)?(?:的)?`), test]);
const SEASON = { 春: [3, 4, 5], 夏: [6, 7, 8], 秋: [9, 10, 11], 冬: [12, 1, 2] }, PART = { 清晨: [4, 8], 早上: [5, 11], 中午: [11, 14], 下午: [12, 18], 傍晚: [16, 19], 晚上: [18, 28], 半夜: [23, 28] };
const p2 = (n) => String(n).padStart(2, '0'), CN = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 十一: 11, 十二: 12 }, num = (s) => CN[s] || +s;
const paint = new Map(), hue = (c) => { if (!paint.has(c)) paint.set(c, nameOf(c)); return paint.get(c); };

/** '去年夏天在台南的藍色照片' → { tests:[(照片)=>是不是], words:['台南'], said:['去年','夏天','藍色'] } */
export function readQuery(text, now = today()) {
  let s = ' ' + String(text || '').normalize('NFKC') + ' '; const tests = [], said = [], Y = +now.slice(0, 4);
  const cut = (re, make) => { s = s.replace(re, (...m) => { const t = make(...m); if (!t) return m[0]; tests.push(t); said.push(m[0].trim().replace(/的$/, '')); return ' '; }); };
  const span = (a, b) => (o) => { const d = dayOf(o); return d >= a && d <= b; }, year = (y) => (o) => dayOf(o).startsWith(String(y));
  cut(/(\d{4}-\d\d-\d\d)\s*(?:到|至|~|－|–|—)\s*(\d{4}-\d\d-\d\d)/, (_, a, b) => span(a, b)); cut(/(\d{4})-(\d\d)-(\d\d)/, (_, y, m, d) => span(`${y}-${m}-${d}`, `${y}-${m}-${d}`)); cut(/今天/, () => span(now, now)); cut(/昨天/, () => span(addDays(now, -1), addDays(now, -1))); cut(/(這|上)(?:個)?(?:禮拜|星期|週|周)/, (_, w) => { const a = addDays(startOfWeek(now), w === '上' ? -7 : 0); return span(a, addDays(a, 6)); });
  cut(/(這|上)個?月/, (_, w) => { const m = (w === '上' ? addMonths(now.slice(0, 8) + '01', -1) : now).slice(0, 7); return (o) => dayOf(o).startsWith(m); }); cut(/那年今天|往年今天/, () => (o) => dayOf(o).slice(5) === now.slice(5) && dayOf(o) < now);
  cut(/(今年|去年|前年)/, (_, w) => year(Y - { 今年: 0, 去年: 1, 前年: 2 }[w])); cut(/((?:19|20)\d\d)\s*年?/, (_, y) => year(y)); cut(/(十[一二]?|[一二三四五六七八九]|1[0-2]|0?[1-9])\s*月(?:\s*(\d{1,2})\s*[日號])?/, (_, m, d) => (o) => dayOf(o).slice(5, 7) === p2(num(m)) && (!d || dayOf(o).slice(8) === p2(d)));
  cut(/(?:[在]|^|\s|年)?([春夏秋冬])(?:天|季)/, (_, k) => (o) => SEASON[k].includes(+dayOf(o).slice(5, 7))); cut(new RegExp(Object.keys(PART).join('|')), (w) => (o) => { const c = clockOf(o); if (!c) return false; const h = +c.slice(0, 2); return [h, h + 24].some((x) => x >= PART[w][0] && x < PART[w][1]); });
  for (const [re, test] of COLORS) cut(re, () => (o) => (o.pal || []).slice(0, 3).some((c) => test.test(hue(c)))); cut(/最愛的?|喜歡的/, () => (o) => !!o.pinned);
  const words = s.replace(/(?:照片|相片|圖片|拍的|拍過的|照的)/g, ' ').replace(/(?:^|\s)(?:在|跟|和|與|的|有|我|那張|哪張|幫我|找|搜尋|看|一下)+(?=\S)/g, ' ').replace(/(?:的|時候|那天|那次|裡面|裡)(?=\s|$)/g, ' ').split(/[\s,，、。？?！!的]+/).filter((w) => w && !/^(在|跟|和|與|有|我|找|看|張|那|哪|是)$/.test(w));
  return { tests, words, said };
}
export function textFor(o, inside = albumWords()) { return [o.title, o.note, o.spot?.name, ...(o.tags || []), ...(o.people || []).map(nameOfWho), ...(inside.get(o.id) || []), sceneText(o), o.blobId ? textOf(o.blobId) : '']; }
function albumWords() { const m = new Map(); for (const a of albums()) for (const id of a.items) (m.get(id) || m.set(id, []).get(id)).push(a.title); return m; }
export function search(text, list = photos(), now) {
  const { tests, words } = readQuery(text, now); if (!tests.length && !words.length) return list; const inside = albumWords();
  return list.filter((o) => tests.every((t) => t(o)) && (!words.length || (() => { const all = textFor(o, inside); return words.every((w) => has(all, w)); })()));
}
/** 打到一半時給的建議：人、地方、標籤 */
export function hints(q, { people, spots }, tags, n = 6) { const t = foldText(q.trim()); return [...people.map((p) => ({ icon: 'user', text: p.name })), ...spots.map((p) => ({ icon: 'map-pin', text: p.name })), ...tags.map((x) => ({ icon: 'hash', text: x }))].filter((x) => !t || foldText(x.text).includes(t)).slice(0, n); }
