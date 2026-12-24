// 用一句話改應用（沒有模型也能用）：把話拆成一件一件的改動，每一件都能單獨取消。
// 聽得很清楚的才動手；沒把握的留給模型，沒有模型就給幾個最接近的改法讓人挑。
import { applyOps } from './ops.mjs';
import look from './edit/look.mjs';
import option from './edit/option.mjs';
import auto from './edit/auto.mjs';
import field, { adds, loose } from './edit/field.mjs';
import chart from './edit/chart.mjs';
import button from './edit/button.mjs';
import page from './edit/page.mjs';
import basic from './edit/basic.mjs';
import other from './edit/other.mjs';
import { nearOf } from './edit/near.mjs';
export { fieldChange, pageChange, searchChange, remindChange } from './edit/changes.mjs';

const NEXT = '圓|方一|直角|深色|淺色|固定|助手|提醒|每|排|照|加|多一|多加|多個|換|改|新增|增加|刪|拿掉|移除|去掉|可以|把|讓|還要|要|不要|並|首頁|名字|按鈕|每天|每週|字|圓角|選單|用';
const POLITE = /^(?:請|麻煩|拜託|可不可以|能不能|可以幫我|可以請你|幫我|幫忙|你|我想要?|我要|想要|想(?=把|加|新增|換|改|讓|請|多|再|在|用|有|放|移|刪|拿)|希望(?:可以|能)?|也|還(?=要|有|想|可以|能|得|加|把|新增|換|改|多)|再|並|就|然後)+/, TAIL = /(?:，|\s)*(?:好嗎|好不好|可以嗎|行嗎|嗎|謝謝你?|拜託|好了|吧|喔|啦)+$/;
const CUTS = new RegExp(`[，,。；;！!？?\\n]+|、(?=(?:再|也|還)?(?:${NEXT}))|(?:然後|再來|還有|並且|而且|順便|接著|另外)|再(?=加|把|新增|換|改|幫)`);
/** 應用裡的名字：「接著看」裡有「接著」、「想看」裡有「想」，拆句子時要整個留著 */
const namesOf = (spec) => [...new Set([...spec.pages, ...spec.dialogs].map((p) => p.title).concat(spec.tables.flatMap((t) => [t.name, t.titleName, ...(t.fields || []).flatMap((f) => [f.name, ...(f.options || []).map((o) => o.name)])])))].filter((n) => n && n.length > 1 && !n.includes('{{')).sort((a, b) => b.length - a.length);
export function clausesOf(said, names = []) {
  const at = (i) => String.fromCharCode(0xe000 + i), hide = names.reduce((s, n, i) => s.split(n).join(at(i)), String(said || '').replace(/\s+/g, ' ')), show = (s) => s.replace(/[\ue000-\uf8ff]/g, (c) => names[c.charCodeAt(0) - 0xe000]);
  return hide.split(CUTS).map((s) => show(s.replace(POLITE, '').replace(TAIL, '').trim())).filter((s) => s.length > 1)
    // 「加一頁，叫做心得」：後半句是前一句的名字
    .reduce((l, s) => (l.length && /^(?:叫做?|名叫|名字(?:是|叫))/.test(s) && /(?:頁面?|欄位?|格子?)$/.test(l.at(-1)) ? [...l.slice(0, -1), l.at(-1) + s] : [...l, s]), []);
}

// 先認講得最明白的：說了「欄位、選項、提醒、圖、按鈕、頁」的在前面，只說「加…」的最後
const RULES = [...look, ...adds.slice(0, 1), ...auto, ...option, ...field, ...button, ...chart, ...page, ...basic, ...adds.slice(1), ...other, loose];
/** 第一條認得的說了算；它沒把握的話，後面的也只當成建議，一起列給人挑 */
function read(s, spec, ctx) { const vague = []; for (const rule of RULES) { const hit = rule(s, spec, ctx); if (!hit?.length) continue; if (!vague.length && hit.every((c) => c.sure !== false)) return { hit }; vague.push(...hit.filter((c) => c.ops)); } return { vague }; }

/** 一句沒聽懂的話 → 最接近的幾個改法 */
export const nearFor = (spec, said) => nearOf(spec, said, read(said, spec, {}).vague || []);
/** (規格, 一句話) → { changes:[{ id, icon, title, sub, risky, ops }], left:[看不懂的話], have:[本來就有的], near:[{ said, changes }] }。後面的改動看得到前面的 */
export function editByRules(spec, said) {
  const changes = [], left = [], have = [], near = [], ctx = { last: null }; let now = spec;
  for (const s of clausesOf(said, namesOf(spec))) {
    // 「加一個月曆頁，還有地圖」：後半句沒有動詞，接著前一句的「加」
    let { hit, vague } = read(s, now, ctx); if (!hit && (changes.length || have.length) && [...s].length < 10 && !/^一?排|[0-9一二兩三四]\s*(?:個|張|欄|格)$|一點$|放在|顯示/.test(s)) { const more = read('加' + s, now, ctx); hit = more.hit; if (!vague.length) vague = more.vague || []; }
    if (!hit) { left.push(s); const some = nearOf(now, s, vague); if (some.length) near.push({ said: s, changes: some }); continue; }
    for (const { sure, field: name, ...c } of hit) { if (c.have) { have.push(c.have); continue; } changes.push({ id: 'c' + (changes.length + 1), ...c }); now = applyOps(now, c.ops).spec; ctx.last = c.ops.find((o) => o.op === 'field') || ctx.last; }
  }
  return { changes, left, have, near };
}
