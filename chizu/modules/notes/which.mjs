// 一句話裡說的是哪一則筆記：「番茄鐘的做法這則筆記」照名稱找；「這則筆記」是眼前打開的那一則，沒有打開就用剛做好的。
// 對不上就不猜，列出接近的讓人選。要挑筆記的工具都用這一份，同一種說法到哪裡都聽得懂。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { route } from '../../core/router.mjs';
import { foldText, same, warmFind } from '../../core/find.mjs';
import { dateOf } from '../../core/time.mjs';
import { place } from '../../ai/context.mjs';

const isNote = (o) => o?.kind === 'note' && !o.deletedAt, notes = () => store.all('note', { archived: false });
const newest = (list = notes()) => [...list].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));

const JUST = '(?:剛剛|剛才|最新|最近|最後|上一)', SEEN = '(?:我)?(?:現在|目前|正在|眼前)(?:打開|開著|在?看|在?寫)?的?', ONE = '(?:這|那)?(?:一)?[則篇份張頁個]?', WORD = '(?:的)?(?:筆記|文章|內容|文字|頁面)';
const HERE = new RegExp(`^(?:${SEEN}|${JUST}(?:寫|做|記|改|打開|新增|建立)?(?:好|完)?的?)?${ONE}(?:${WORD})*$`), QUOTED = /[「『《〈"“]([^「」『』《》〈〉"“”]{1,60})[」』》〉"”]/;
const HEAD = /^(?:把|將|用|從|拿|幫|我寫的|我的|那則|這則|標題(?:叫|是)?)+/, TAIL = new RegExp(`(?:的)?(?:這|那)(?:一)?[則篇份張頁個](?:${WORD})*$|(?:${WORD})+$`);

/** 正在看的那一則；不在筆記頁就是空的 */
export function openNote() {
  const at = route.peek(), id = place.peek()?.ids?.find((i) => isNote(store.peek(i))) || (at.id === 'notes' && at.path?.[0]); return isNote(store.peek(id)) ? id : '';
}
/** 句子裡沒有說名稱，指的是「這一則」 */
export const saysHere = (raw) => !QUOTED.test(raw) && HERE.test(String(raw).trim());

function byName(names) {
  const all = notes(), exact = names.map((n) => all.find((o) => same(titleOf(o), n))).find(Boolean); if (exact) return { id: exact.id };
  for (const k of names.map(foldText).filter((n) => n.length > 1)) {
    const l = all.filter((o) => { const t = foldText(titleOf(o)); return t.includes(k) || (t.length > 2 && k.includes(t)); });
    if (l.length === 1 && Math.min(k.length, titleOf(l[0]).length) * 2 >= Math.max(k.length, titleOf(l[0]).length)) return { id: l[0].id };      // 只說了一小截的不算數，拿去問
    if (l.length) return { near: newest(l) };
  }
  return { near: [] };
}
/** → { id }｜{ name, near } 說了名稱但不確定是哪一則｜{ here: true } 說「這則」但沒有打開任何一則。ctx.last 是剛做出來的東西 */
export async function whichNote(raw = '', ctx = {}) {
  const text = String(raw).trim(), last = () => (ctx.last || []).find((i) => isNote(store.peek(i))); await warmFind();
  if (saysHere(text)) { const id = new RegExp(JUST).test(text) ? last() || newest()[0]?.id : openNote() || last(); return id ? { id } : { here: true, near: [] }; }
  const quoted = QUOTED.exec(text)?.[1], bare = text.replace(TAIL, ''), names = quoted ? [quoted] : [...new Set([text, bare, bare.replace(HEAD, '')])].filter(Boolean), got = byName(names);
  return got.id ? got : { name: names.at(-1), near: got.near };
}
/** 還不知道是哪一則時要問的題目；一則筆記都沒有就沒得問，回 null */
export function askNote(field, { name, near = [] } = {}, verb = '用') {
  const list = [...near, ...newest().filter((o) => !near.includes(o))].slice(0, 5); if (!list.length) return null;
  return { field, text: !name ? `要${verb}哪一則筆記？` : near.length ? `「${name}」是哪一則？` : `找不到「${name}」這則筆記，要${verb}哪一則？`, options: list.map((o) => ({ value: o.id, label: titleOf(o) })) };
}
/** 一則筆記都沒有時填這個：讓工具說「還沒有筆記」，不要把這句話記成待辦 */
export const NO_NOTE = '這則筆記';
/** 給 match 用：句子裡那一段 → { args, ask }。找得到就填進 field，找不到就問；不像在說筆記、又沒得問，回 null */
export async function noteArg(raw, field, ctx, verb) {
  const w = await whichNote(raw, ctx), q = !w.id && askNote(field, w, verb); if (w.id) return { args: { [field]: w.id } }; if (q) return { args: {}, ask: [q] };
  return !String(raw).trim() || /[這那]一?[則篇]|筆記/.test(raw) ? { args: { [field]: NO_NOTE } } : null;
}
// ---------- 「今天的筆記」「這週寫的筆記」 ----------
const SPAN = /^(?:我)?(今天|今日|昨天|前天|這週|本週|這星期|上週|上星期|這個月|本月|上個月|上月)(?:所有|全部)?(?:寫|記|做|改|新增)?(?:過|下)?的?(?:所有|全部|每一則)?的?(?:筆記|文章)$/;
/** 那段時間寫過、改過的筆記 → { when, ids }，新的在前；不是在說時間回 null */
export async function notesIn(raw) {
  const m = SPAN.exec(String(raw).trim()); if (!m) return null;
  const [{ parseQuery, parseWhen }, { nlContext }] = await Promise.all([import('../../nl/index.mjs'), import('../../ai/rules.mjs')]), c = nlContext(), r = parseQuery(`${m[1]}的日程`, c)?.range, d = r?.from ? null : parseWhen(m[1], c)?.date, from = r?.from || d, to = r?.to || from;
  return { when: m[1], ids: from ? newest(notes().filter((o) => [o.daily, dateOf(o.createdAt), dateOf(o.updatedAt)].some((x) => x && x >= from && x <= to))).map((o) => o.id) : [] };
}
/** 編號或名稱 → 給人看的名稱（確認卡、一句話說明用） */
export const noteTitle = (ref) => { const o = store.peek(ref); return o ? titleOf(o) : String(ref || ''); };
