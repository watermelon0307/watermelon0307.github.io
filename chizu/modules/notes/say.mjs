// 沒有模型時，聽懂對一則筆記要做的事：改名、標籤、釘選、搬資料夾、合併、拆開、封存、摘要、找待辦。
// 每一句都要說得出是筆記：明講「這則筆記」，或名稱和某一則一字不差。「把客廳改名」「幫客廳貼標籤」不是筆記的事，讓給別人。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { same, warmFind } from '../../core/find.mjs';
import { parseWhen } from '../../nl/index.mjs';
import { nlContext } from '../../ai/rules.mjs';
import { NO_NOTE, noteArg } from './which.mjs';

const clean = (t) => String(t).trim().replace(/^(?:請|麻煩|幫我|我要|我想)+/, '').replace(/[。！!]$/, ''), bare = (s) => String(s || '').trim().replace(/^[「『"]|[」』"]$/g, '').trim();
const SAYS_NOTE = /(?:這|那)(?:一)?[則篇]|筆記/;
/** 說的是哪一則 → { args, ask? }；不是在說筆記就 null */
async function noteOf(raw, field, ctx, verb) {
  const s = bare(raw); if (!s) return null; await warmFind();
  const hit = store.all('note', { archived: false }).find((n) => same(titleOf(n), s)); if (hit) return { args: { [field]: hit.id } };
  return SAYS_NOTE.test(s) ? noteArg(raw, field, ctx, verb) : null;
}
/** 一種說法一列：[句型, (比對結果) → 其他參數；回 null 就不算] */
async function firstOf(t, rows, field, ctx, verb, score = 0.93) {
  const s = clean(t); if (s.length > 80 || /[?？]$|怎麼|如何|為什麼/.test(s)) return null;
  for (const [re, more] of rows) { const m = re.exec(s), args = m && (more ? more(m) : {}); if (!args) continue; const got = await noteOf(m[1], field, ctx, verb); if (got) return { ...got, args: { ...got.args, ...args }, score }; }
  return null;
}
const WHAT = '(?:把|將|幫|給|替|在)?(.{1,40}?)', tagsIn = (s) => s.split(/[、,，\s#＃]+/).map(bare).filter((x) => x && x.length <= 20);
const some = (key, l) => (l.length ? { [key]: l } : null);

const UPDATE = [
  [new RegExp(`^${WHAT}(?:改名|重新命名|更名)(?:成|為|叫做?)?\\s*(.{1,60})$`), (m) => ({ title: bare(m[2]) })],
  [new RegExp(`^${WHAT}的?(?:標題|名稱|名字)(?:改|換|設)(?:成|為|叫做?)\\s*(.{1,60})$`), (m) => ({ title: bare(m[2]) })],
  [new RegExp(`^${WHAT}(?:加上?|貼上?|標上?|打上?|加個)(?:一?個)?(?:標籤|tag)\\s*[：:]?\\s*(.{1,40})$`, 'i'), (m) => some('add_tags', tagsIn(m[2]))],
  [new RegExp(`^${WHAT}(?:加上?|貼上?|標上?|打上?|加個)\\s*(.{1,40}?)\\s*(?:的|這個)?(?:標籤|tag)$`, 'i'), (m) => some('add_tags', tagsIn(m[2]))],
  [new RegExp(`^${WHAT}(?:加上?|標上?|標)\\s*([#＃].{1,40})$`), (m) => some('add_tags', tagsIn(m[2]))],
  [new RegExp(`^${WHAT}的?\\s*[「『#＃]?([^「」『』\\s]{1,20}?)[」』]?\\s*標籤(?:拿掉|移除|刪掉|去掉)$`), (m) => some('remove_tags', tagsIn(m[2]))],
  [/^取消(?:釘選|置頂)(.{1,40})$/, () => ({ pinned: false })], [new RegExp(`^取消${WHAT}的?(?:釘選|置頂)$`), () => ({ pinned: false })], [new RegExp(`^${WHAT}(?:取消|不要)(?:釘選|置頂)(?:了)?$`), () => ({ pinned: false })],
  [new RegExp(`^${WHAT}(?:釘選(?:起來)?|釘起來|置頂|釘在最(?:上面|前面))$`), () => ({ pinned: true })], [/^(?:釘選|置頂)(.{1,40})$/, () => ({ pinned: true })],
  [new RegExp(`^${WHAT}(?:移到|移進|放到|放進|搬到|搬進|收進|歸到|丟進)\\s*[「『]?(.{1,20}?)[」』]?\\s*(?:的|這個)?資料夾(?:裡面?)?$`), (m) => ({ folder: m[2] })]
];
const ARCHIVE = [[new RegExp(`^${WHAT}(?:封存(?:起來)?|收進封存)$`)], [/^封存(.{1,40})$/]];
const UNPACK = [[/^(?:取消封存|解除封存)(.{1,40})$/, () => ({ archived: false })], [new RegExp(`^${WHAT}(?:取消封存|解除封存|從封存拿出來)$`), () => ({ archived: false })]];
const SPLIT = [[new RegExp(`^${WHAT}(?:照標題|依標題|按標題|依照標題)?(?:拆|切|分)(?:開|成|開成)(?:(?:好?幾|多|兩|[二三四五六七八九十\\d]+)[則篇份](?:筆記)?)?$`)]];
const SUM = [
  [/^(?:摘要|總結|濃縮)(?:一下)?(.{1,40}?)(?:的(?:內容|重點))?$/], [/^(?:整理|列出|抓)(?:一下)?(?:重點)?(.{1,40}?)的重點$/, () => ({ length: 'points' })], [/^(.{1,40}?)(?:的重點(?:是什麼|有哪些)?|重點整理)$/, () => ({ length: 'points' })],
  [/^(.{1,40}?)(?:是)?(?:在)?(?:講|說|寫)(?:了|些)?什麼$/], [new RegExp(`^${WHAT}(?:做|寫|整理)(?:成|出)?(?:一份|一段)?(?:的)?(?:摘要|懶人包)$`)]
];
const SORT = [[new RegExp(`^${WHAT}(?:分類|歸類|分個類)(?:一下)?$`), () => ({ apply: true })], [new RegExp(`^${WHAT}(?:適合|想|建議|推薦)(?:一下|什麼|哪些|幾個|一些)?(?:的)?標籤$`)]];
const THINGS = { 待辦: 'task', 待辦事項: 'task', 要做的事: 'task', 任務: 'task', 日程: 'event', 行程: 'event', 活動: 'event' }, NAMES = Object.keys(THINGS).sort((a, b) => b.length - a.length).join('|');
const pullOut = (want) => [
  [new RegExp(`^(?:從|在)(.{1,40}?)(?:裡面?|中)?(?:找出?|抓出?|挑出?|整理出?|列出?)(?:所有|有哪些|來)?的?(${NAMES})$`), (m) => THINGS[m[2]] === want && {}],
  [new RegExp(`^(?:把|將)?(.{1,40}?)(?:裡面?|中|內)?的?(${NAMES})(?:都|全部)?(?:找出來|抓出來|列出來|挑出來|(加|放|排)(?:進|到)(?:我的)?(?:待辦(?:清單)?|日曆|行事曆|月曆|日程))$`), (m) => THINGS[m[2]] === want && (m[3] ? { add: true } : {})]
];
/** 「把番茄鐘的做法排進下週五」：後面要真的是日子 */
const PLAN = [[/^(?:把|將)(.{1,40}?)(?:排(?:進|到|在)|設(?:在|成)?)(.{1,14}?)(?:要?(?:交|到期|完成|前))?$/, (m) => (parseWhen(m[2], nlContext())?.date ? { due: m[2].trim() } : null)]];

/** 「把遺忘曲線和間隔複習合併成一則筆記」：每一則都要對得上，差一則就不猜 */
const WHICH_TWO = '要合併哪幾則筆記？把名稱接在一起說，像「遺忘曲線和間隔複習」';
const MERGE = /^(?:把|將)?(.{2,90}?)(?:這[兩幾三四五]?[則篇]?)?(?:筆記)?(?:合併|合成|併成|併在一起|接在一起)(?:成|為|在一起|起來)?(?:一?[則篇份])?(?:筆記)?$/;
async function mergeOf(t, ctx) {
  const s = clean(t), m = MERGE.exec(s) || /^合併(.{2,90}?)(?:這[兩幾三四五]?[則篇])?(?:筆記)?$/.exec(s); if (!m) return null; await warmFind();
  const all = store.all('note', { archived: false }), id = (n) => all.find((o) => same(titleOf(o), bare(n)))?.id;
  // 名稱裡自己就可能有「和」：從左到右一刀一刀試，兩邊都對得上才切
  const cut = (x) => { const one = id(x); if (one) return [one]; for (const d of x.matchAll(/[、,，]|和|跟|與|及/g)) { const a = id(x.slice(0, d.index)), rest = a && cut(x.slice(d.index + d[0].length)); if (rest) return [a, ...rest]; } return null; };
  if (/^(?:這|剛剛(?:寫|做|記)?的?)[兩2幾三3][則篇]?$/.test(m[1])) {
    const last = (ctx?.last || []).filter((x) => store.peek(x)?.kind === 'note').slice(0, 2); if (last.length === 2 && /[兩2]/.test(m[1])) return { args: { ids: last.reverse() }, score: 0.92 };
    return /筆記|[則篇]/.test(s) ? { args: { ids: all.length ? all.slice(0, 1).map((o) => o.id) : [NO_NOTE] }, score: 0.92, ...(all.length > 1 && { ask: [{ field: 'ids', type: 'text', text: WHICH_TWO, apply: (a, v) => { a.ids = cut(String(v)) || [String(v)]; } }] }) } : null;
  }
  const ids = cut(m[1]); return ids?.length > 1 ? { args: { ids }, score: 0.94 } : null;
}

export const say = {
  update_note: (t, ctx) => firstOf(t, UPDATE, 'id', ctx, '改'),
  archive_note: async (t, ctx) => (await firstOf(t, UNPACK, 'id', ctx, '拿出來')) || firstOf(t, ARCHIVE, 'id', ctx, '封存'),
  split_note: (t, ctx) => firstOf(t, SPLIT, 'id', ctx, '拆'),
  merge_notes: mergeOf,
  summarize_note: (t, ctx) => (/^[這那](?:則|篇|個)?(?:什麼|是)/.test(clean(t)) ? null : firstOf(t, SUM, 'note', ctx, '摘要')),
  classify_note: (t, ctx) => firstOf(t, SORT, 'note', ctx, '分類'),
  extract_tasks: (t, ctx) => firstOf(t, pullOut('task'), 'note', ctx, '看'),
  extract_events: (t, ctx) => firstOf(t, pullOut('event'), 'note', ctx, '看'),
  schedule_note: (t, ctx) => firstOf(t, PLAN, 'note', ctx, '排')
};
