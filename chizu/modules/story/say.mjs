// 劇情、分鏡、動畫、企劃書聽得懂的說法：標到哪個階段、做到哪了、標成定稿、存一版。
import { place } from '../../ai/context.mjs';
import { store } from '../../core/store.mjs';
import { designOf, works } from '../creator/data.mjs';
import { KINDS, list } from './data.mjs';
import { isFinal } from './final.mjs';

const bare = (s) => String(s || '').replace(/[「」『』《》〈〉\s]/g, ''), tidy = (t) => t.trim().replace(/^(?:請|麻煩|幫我|幫忙)+/, '').replace(/[。！!？?～~]+$/, '');
const WORD = [['design', /企劃書|GDD/i], ['shots', /分鏡/], ['motion', /動畫|動圖/], ['story', /劇情|劇本/]], NAME = { design: '企劃書', ...Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [k, v.name])) };
const books = () => works().filter((w) => designOf(w.id).length).map((w) => ({ id: w.id, kind: 'design', title: w.title, workId: w.id }));
const all = (kinds) => kinds.flatMap((k) => (k === 'design' ? books() : list(k)));
const longest = (l) => [...l].sort((a, b) => bare(b.title).length - bare(a.title).length);
/** 話裡指的是哪一份 → { o }｜{ ask: 可以選的 }｜null 沒有提到。kinds 是這句話可以說的種類 */
export function which(text, kinds = ['shots', 'motion', 'story', 'design']) {
  const k = bare(text), wordsIn = (s) => WORD.filter(([id, re]) => kinds.includes(id) && re.test(s)).map(([id]) => id), plain = (o) => /^(?:分支劇情|劇情|分鏡|動畫)$/.test(bare(o.title));
  // 先照名字找，而且每一種都找：分鏡可以叫「開場動畫」，名字裡的「動畫」不是在說種類。名字以外還有別的種類（「晚潮郵局的分鏡」）才往下照種類找
  const named = longest(all(kinds)).find((o) => bare(o.title).length > 1 && !plain(o) && k.includes(bare(o.title))), rest0 = named ? wordsIn(k.replace(bare(named.title), '')) : []; if (named && (!rest0.length || rest0.includes(named.kind))) return { o: named };
  const said = named ? rest0 : wordsIn(k), pool = all(said.length ? said.slice(0, 1) : kinds), here = (place.peek()?.ids || []).map((id) => pool.find((o) => o.id === id)).find(Boolean);
  const w = longest(works()).find((x) => k.includes(bare(x.title))), own = w ? pool.filter((o) => o.workId === w.id) : []; if (w && own.length) return own.length === 1 ? { o: own[0], work: w } : { ask: own, work: w };
  if (!said.length) return here && /這[一]?[份支格個]|目前|現在/.test(k) ? { o: here } : null; if (here && !w) return { o: here };
  const rest = k.replace(/^把|這[一]?[份支個]|我的|的/g, '').split(new RegExp(WORD.find(([id]) => id === said[0])[1].source, 'i'))[0]; if (!pool.length) return { none: NAME[said[0]] };
  return pool.length === 1 && !rest ? { o: pool[0] } : { ask: pool, missing: rest };
}
/** 沒有指名時，眼前打開的那一份（分鏡頁、劇情頁、動畫頁；企劃書的一章在 openChapter） */
const open = (kinds) => { const ids = place.peek()?.ids || [], o = all(kinds.filter((k) => k !== 'design')).find((x) => ids.includes(x.id)); return o ? { o } : null; };
const askOne = (field, w, what) => ({ field, text: w.missing ? `沒有叫「${w.missing}」的${what}，是哪一份？` : `哪一份${what}？`, type: 'pick', options: w.ask.slice(0, 8).map((o) => ({ value: o.id, label: o.title })) });
const done = (w, args, score, what = '') => (w.none ? { score: Math.min(score, 0.8), args } : w.o ? { score, args: { title: w.o.id, ...args } } : { score: Math.min(score, 0.86), args, ask: [askOne('title', w, what || NAME[w.ask[0].kind])] });

const NUM = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }, num = (s) => (/\d/.test(s) ? +s : s === '十' ? 10 : s.length === 2 && s[0] === '十' ? 10 + NUM[s[1]] : s.length === 2 && s[1] === '十' ? NUM[s[0]] * 10 : NUM[s]), N = '(\\d{1,3}|[一二三四五六七八九十]{1,2})', G = '(?:格|鏡|個鏡頭|個分鏡|張)';
/** 「第 3 格」「第三到五格」「第 1 格到第 3 格」「前兩格」→ [3]、[3,4,5]、[1,2,3]、[1,2]；沒說就是 null */
export function shotNumbers(t) {
  const a = new RegExp(`第?\\s*${N}\\s*${G}?\\s*(?:到|至|~|～|-|—)\\s*第?\\s*${N}\\s*${G}`).exec(t), span = (x, y) => (x && y && y >= x && y - x < 200 ? Array.from({ length: y - x + 1 }, (_, i) => x + i) : null); if (a) return span(num(a[1]), num(a[2]));
  const f = new RegExp(`前\\s*(\\d{1,3}|[兩三四五六七八九十])\\s*${G}`).exec(t); if (f) return span(1, f[1] === '兩' ? 2 : num(f[1])); const many = [...t.matchAll(new RegExp(`第\\s*${N}\\s*(?:${G}|[、和跟與])`, 'g'))].map((m) => num(m[1])).filter(Boolean); return many.length ? many : null;
}
const STAGE = [['tween', '中間格|中割|補間'], ['key', '關鍵格|關鍵影格|原畫|描線|線稿'], ['color', '上色|著色|塗色'], ['comp', '合成|後製'], ['done', '完成|做完|畫完|做好|畫好'], ['', '草稿|草圖']], MID = STAGE.slice(0, 4).map((x) => x[1]).join('|'), stageOf = (word) => STAGE.find(([, re]) => new RegExp(`^(?:${re})$`).test(word))[0];
// 階段只看句尾：「…標成上色」的上色才算；「第 3 格的場景換成上色工作室」的上色是使用者要寫進去的字。「…畫完了」「…完成」是說做完了；「…上色做完了」「…線稿畫完了」說的是做到那個階段
const SET_END = new RegExp(`(?:(?:標記|標|設|改|換|進|推進|更新)(?:成|為|到|記成)|標記)(?:已經?)?(${STAGE.map((x) => x[1]).join('|')})(?:階段)?了?$`), TOLD_END = new RegExp(`(?:(?:(${MID})(?:(?:做|畫)?(?:完成|[好完]))?|(完成|做完|畫完|做好|畫好))了|(${MID})?(?:做|畫)?完成)$`);
const SHOT_WORDS = new RegExp(`(?:第?${N}${G}?(?:(?:到|至|~|～|-|—)第?${N})?|前(?:\\d{1,3}|[兩三四五六七八九十]))${G}|第${N}`, 'g'), FILL = /把|的|這[一]?[份支格個]|目前|現在|我的|我|終於|總算|剛剛?|整[份支個]|全部|通通|已經|都|也|分鏡|動畫|動圖|裡面?|[、，,和跟與]/g;
/** 句子去掉「哪一份、第幾格」之後還剩什麼。有剩（「第 2 格的台詞」的台詞）就是在說別的事 */
const leftover = (head, names) => names.reduce((k, n) => (n ? k.replace(bare(n), '') : k), bare(head)).replace(SHOT_WORDS, '').replace(FILL, '');
/** 「把第一集分鏡的第 3 格標成上色」「開場動畫畫完了」。要真的指得出是哪一份，不搶待辦的完成 */
export function stage(text) {
  const t = tidy(text); if (t.length > 60 || /定稿|多少|幾成|[嗎呢]$|到哪|什麼時候|之前|記得|提醒|明天|今天|後天|週|月|存成|匯出|關掉|怎麼|企劃|劇本|劇情/.test(t)) return null;
  const set = SET_END.exec(t), told = set ? null : TOLD_END.exec(t), end = set || told; if (!end) return null; const head = t.slice(0, end.index), id = set ? stageOf(set[1]) : told[1] || told[3] ? stageOf(told[1] || told[3]) : 'done', shots = shotNumbers(head);
  // 沒說名字就是眼前打開的那一份：要有說標成什麼，或說了第幾格。第幾格只有分鏡有，動畫整支算一個
  const w = which(head, ['shots', 'motion']) || ((set || shots) && open(shots ? ['shots'] : ['shots', 'motion'])); if (!w || w.none || (w.ask && !set && !shots) || (shots && w.o?.kind === 'motion')) return null;
  // 照名字找到那一份時 which 不帶作品：「晚潮郵局的開場動畫」的作品名也要扣掉，但只扣它自己所屬的那個作品
  const owner = w.o?.workId && works().find((x) => x.id === w.o.workId), rest = leftover(head, [w.o?.title, w.work?.title, owner?.title]); if (rest && !(w.missing && rest === leftover(w.missing, []))) return null;
  // 整份「標成草稿」而它現在是定稿：是要取消定稿，不是把每一格的階段都退回草稿
  if (!id && !shots && isFinal(w.o)) return null;
  // 靠「眼前打開的」猜的不到直接做的分數：標成完成會先給看再做
  const named = w.work || !w.o || bare(head).includes(bare(w.o.title)); return done(w, { stage: id || 'draft', ...(shots && { shots }) }, named ? 0.92 : 0.88);
}
/** 「這支動畫做到哪了」「第一集分鏡的進度」。看動畫看到哪一集的不接 */
export function howFar(text) {
  const t = tidy(text); if (t.length > 40 || !/(?:做|畫|進行|製作)到(?:哪|什麼|第幾)|進度|完成(?:了)?(?:多少|幾成|幾格|幾%)|(?:做|畫)(?:好|完)?了?(?:多少|幾成|幾格)|還(?:有|剩)幾格/.test(t) || /看到|追到|播到|標|設成|改成/.test(t)) return null;
  const w = which(t, ['shots', 'motion']); if (!w) return null; if (w.none) return { score: 0.86, args: {} }; if (w.work) return { score: 0.93, args: { work: w.work.title } }; return w.o ? { score: 0.93, args: { title: w.o.id } } : { score: 0.9, args: {} };
}
// 否定句和問句不是要做事：「還沒定稿」「不要存一版」「要不要定稿」「什麼時候定稿」
const NOPE = /不要|不用|不必|不想|別(?:把|再|急)|先別|還沒|沒有|要不要|該不該|能不能|可不可以|什麼時候|多久|怎麼|為什麼|[嗎呢]$/;
const ANY = ['shots', 'motion', 'story'], SHORT = /^(?:這[一]?[份支個章])?(?:標記?|設|改|換|記|當|算|變|退|更新)?(?:成|為|作|回)?(?:定稿|草稿|草圖)了?$|^取消定稿$/, DRAWN = ['shots', 'motion'];
const openChapter = () => { const ids = place.peek()?.ids || [], c = works().flatMap((w) => designOf(w.id)).find((x) => ids.includes(x.id)); return c ? { o: { id: c.id, kind: 'record', title: c.title } } : null; };
const chapter = (t) => { const k = bare(t); return longest(works().flatMap((w) => designOf(w.id))).find((c) => bare(c.title).length > 1 && k.includes(bare(c.title))) || null; };
/** 「把第一集分鏡標成定稿」「《晚潮郵局》的企劃書定稿了」「劇本改回草稿」 */
export function finish(text) {
  const t = tidy(text), on = /(?:標|設|改|記|當|算|變)(?:成|為|作)?定稿|定稿了$|定稿$/.test(t), off = /(?:(?:標記?|設|改|換|變|更新)(?:成|為|回)|退回)(?:草稿|草圖|未定稿)|取消定稿/.test(t); if ((!on && !off) || t.length > 50 || shotNumbers(t) || NOPE.test(t)) return null;
  // 分鏡和動畫的階段也有「草稿」：還不是定稿的那一份說「標成草稿」，是要把階段退回草稿（stage 接），不是取消定稿。動詞和 stage 的 SET_END 收同一組，定稿的那一份說「改成草稿」「換成草圖」才不會兩邊都不接
  const w = which(t), c = !w || (w.o?.kind === 'design' && !/企劃書|GDD/i.test(t)) ? chapter(t) : null, args = { state: off ? 'draft' : 'final' }, soft = !on && !/[改退變換標設]回|取消定稿|未定稿/.test(t), staged = (x) => soft && DRAWN.includes(x?.o?.kind) && !isFinal(x.o);
  // 「草圖」是畫的東西才有的說法：劇情、企劃書說「換成草圖」不是在取消定稿
  const sketch = !on && /草圖/.test(t) && !/草稿|未定稿|取消定稿/.test(t), odd = (x) => sketch && !DRAWN.includes((x.o || x.ask?.[0])?.kind); if (c) return sketch ? null : { score: 0.92, args: { title: c.id, ...args } }; if (w) return staged(w) || odd(w) ? null : done(w, args, 0.92);
  // 只說「標成定稿」：眼前打開的那一份
  const now = SHORT.test(t.replace(/^把/, '')) && (open(ANY) || openChapter()); return now && !staged(now) && !odd(now) ? done(now, args, 0.9) : null;
}
/** 「把第一集分鏡存一版」「企劃書存一版，叫送審版」 */
export function keep(text) {
  const t = tidy(text), m = /(?:存|留|記)(?:成|住|下)?(?:現在)?(?:這)?(?:一|個|一個)?(?:新)?版(?:本)?(?=$|[，,、\s]|叫|名)/.exec(t); if (!m || t.length > 60 || /還原|回到|恢復/.test(t) || NOPE.test(t.slice(0, m.index))) return null; const label = /(?:叫做?|名(?:稱|字)(?:是|叫)?|取名)\s*[「『]?([^」』，,。]{1,20})/.exec(t.slice(m.index))?.[1]?.trim(), head = t.slice(0, m.index) || t;
  const w = which(head), c = w ? null : chapter(head); if (c) return { score: 0.9, args: { title: c.id, ...(label && { label }) } }; if (w) return done(w, label ? { label } : {}, 0.92);
  // 只說「存一版」「存一版叫送審前」：眼前打開的那一份；什麼都沒開就不接。整句就只有這件事才算，前後還有別的話（「記一版」「存一版 明天再改」）不猜。「儲存、保存、保留、另存」的第一個字落在前面，要一起收
  const now = /^[存留]/.test(m[0]) && /^(?:把)?(?:這[一]?[份支個章])?(?:先|再)?(?:儲|保|另)?$/.test(t.slice(0, m.index)) && /^(?:[，,、\s]*(?:叫做?|名(?:稱|字)(?:是|叫)?|取名).{1,24})?$/.test(t.slice(m.index + m[0].length)) && (open(ANY) || openChapter()); return now ? done(now, label ? { label } : {}, 0.9) : null;
}
/** 工具收到的名字或編號 → 是哪一份。名字找不到就丟出看得懂的錯 */
export function pickOne(key, kinds) {
  if (!key) { const l = all(kinds); if (l.length === 1) return l[0]; throw new Error(l.length ? '有好幾份，說清楚是哪一份。' : '還沒有劇情、分鏡、動畫或企劃書。'); }
  const o = store.peek(key), k = bare(key); if (o && !o.deletedAt) return o.kind === 'project' ? books().find((b) => b.id === o.id) : o; const pool = [...all(kinds), ...(kinds.includes('design') ? works().flatMap((w) => designOf(w.id)).map((c) => c.raw) : [])], hit = pool.find((x) => bare(x.title) === k) || longest(pool).find((x) => bare(x.title).includes(k) || k.includes(bare(x.title)));
  if (!hit) throw new Error(`找不到「${key}」。`); return hit;
}
