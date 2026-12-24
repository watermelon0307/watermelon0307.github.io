// 腦袋清空：一大段零碎的想法拆成一件一件，各自猜好去處；看過再收。頁面和芝芝的工具都用這一份。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { nowISO } from '../../core/time.mjs';
import { runTool } from '../../core/registry.mjs';
import { fold } from '../../nl/fold.mjs';
import { startsAction, EVENT_WORD } from '../../nl/lexicon.mjs';
import { makeItem, suggest } from './sort.mjs';
import { build, prepare, convert, undoAll, tally } from './make.mjs';

const BULLET = /^\s*(?:[-*•・‧]|\d+[.)、]|[（(]\d+[)）]|\[[ x]?\])\s*/i, JOINER = /[。！？!?；;]+|[，,]?(?:然後|還有|另外|對了|再來)[，,]?/;
const LEAD = /^(?:還|也|又)?(?:要|得|想要?|記得|別忘了?|不要忘記|去)+/, WHEN = /(?:今|明|後|大後)天|今晚|明早|週[一二三四五六日末]|星期[一二三四五六日天]|禮拜[一二三四五六日天]|下個?[週月]|月底|年底|\d+\s*[月/號日點]/, BUY = /^(?:還|也)?(?:要|得|想|去|記得)*(?:買|帶|準備|補|訂|拿)/;
const starts = (s) => startsAction(fold(s)) || startsAction(fold(s.replace(LEAD, '')));
/** 一句裡用頓號、逗號連著的：各自是一件事就分開；「買牛奶、雞蛋、吐司」是同一趟，「下週一小考，範圍第三課」後半是補充，都留在一起 */
function pieces(line) {
  const out = []; if (!/[、，,]/.test(line) && /\s/.test(line) && line.split(/\s+/).every((p) => starts(p) || WHEN.test(p))) return line.split(/\s+/);
  for (const [, sep, part] of line.matchAll(/(^|[、，,])([^、，,]+)/g)) {
    const p = part.trim(), prev = out[out.length - 1]; if (!p) continue;
    const own = starts(p) || EVENT_WORD.test(fold(p)) || WHEN.test(p), joined = prev && !own && (sep === '、' ? BUY.test(prev) && [...p].length <= 6 : true);
    if (joined) out[out.length - 1] += sep + p; else out.push(p);
  }
  return out;
}
/** 先看換行；只有一段時才用句號、「還有」「然後」、頓號拆 */
export function splitDump(text) {
  const lines = String(text).split(/\n+/).map((l) => l.replace(BULLET, '').trim()).filter(Boolean); if (lines.length > 1) return lines.slice(0, 200);
  return (lines[0] || '').split(JOINER).flatMap(pieces).map((s) => s.trim().replace(/^[，、,]+|[，、,]+$/g, '')).filter((s) => s.length > 1).slice(0, 200);
}
export async function dumpRows(text) {
  const items = splitDump(text).map((t, i) => ({ id: 'dump' + i + ':' + t, version: 1, createdAt: nowISO(), ...makeItem({ text: t, from: 'dump' }) }));
  return Promise.all(items.map(async (item) => { const s = await suggest(item); return { item, plan: { ...s, to: s.to === 'note' ? 'keep' : s.to } }; }));
}

const putIn = (item, more) => store.create('inbox', { ...makeItem({ text: item.content || item.url, from: 'dump' }), ...more });
/** 交給別的功能收（購物清單、記帳、剪藏…）。有些功能要看收件箱裡的那一則，先真的放進去 */
async function handOver({ item, plan }) {
  const args = plan.args || plan.extra?.args || {}, needs = Object.entries(args).filter(([, v]) => v === item.id).map(([k]) => k);
  if (!needs.length) { const r = await runTool(plan.to.slice(5), args, { source: 'user' }); return { ids: r.ids || [], undo: [r.undoId] }; }
  const real = putIn(item), put = store.lastTx, r = await convert(real, { ...plan, args: { ...args, ...Object.fromEntries(needs.map((k) => [k, real.id])) } }); return { ids: r.ids, undo: [put, r.undo] };
}
/** 看過的每一件照上面寫的去處收好，一次復原 */
export async function saveDump(rows) {
  const n = tally(), steps = [], failed = [], here = rows.filter((r) => r.plan.to !== 'drop' && !r.plan.to.startsWith('tool:')), ready = await Promise.all(here.map((r) => prepare(r.item, r.plan)));
  for (const r of rows.filter((x) => x.plan.to.startsWith('tool:'))) try { const d = await handOver(r); steps.push(...d.undo); n.note(r.plan, d.ids); } catch (e) { failed.push(r); console.warn('腦袋清空：這一件沒有收成', e); }
  if (here.length || failed.length) {
    store.tx('腦袋清空', () => {
      here.forEach((r, i) => { const { to, until } = r.plan; if (to === 'keep' || to === 'later') { putIn(r.item, to === 'later' ? { remindAt: until } : null); n.add(to === 'later' ? 'later' : 'inbox'); } else n.note(r.plan, build(r.item, r.plan, ready[i]).ids); });
      failed.forEach((r) => { putIn(r.item); n.add('inbox'); });
    });
    steps.push(store.lastTx);
  }
  settings.set('inbox.dump', undefined);
  return { message: n.size() ? `收好了：${n.words()}` : '沒有東西要收', undo: undoAll('腦袋清空', steps), count: n.count() };
}
