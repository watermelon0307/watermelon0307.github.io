// 劇情、分鏡、動畫、企劃書聽得懂的說法：標到哪個階段、做到哪了、標成定稿、存一版。
import { place } from '../../ai/context.mjs';
import { store } from '../../core/store.mjs';
import { designOf, works } from '../creator/data.mjs';
import { KINDS, list } from './data.mjs';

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
/** 沒有指名時，眼前打開的那一份（分鏡頁、劇情頁、動畫頁、企劃書的一章） */
const open = (kinds) => { const ids = place.peek()?.ids || [], o = all(kinds.filter((k) => k !== 'design')).find((x) => ids.includes(x.id)); return o ? { o } : null; };
const askOne = (field, w, what) => ({ field, text: w.missing ? `沒有叫「${w.missing}」的${what}，是哪一份？` : `哪一份${what}？`, type: 'pick', options: w.ask.slice(0, 8).map((o) => ({ value: o.id, label: o.title })) });
const done = (w, args, score, what = '') => (w.none ? { score: Math.min(score, 0.8), args } : w.o ? { score, args: { title: w.o.id, ...args } } : { score: Math.min(score, 0.86), args, ask: [askOne('title', w, what || NAME[w.ask[0].kind])] });

const NUM = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }, num = (s) => (/\d/.test(s) ? +s : s === '十' ? 10 : s.length === 2 && s[0] === '十' ? 10 + NUM[s[1]] : s.length === 2 && s[1] === '十' ? NUM[s[0]] * 10 : NUM[s]), N = '(\\d{1,3}|[一二三四五六七八九十]{1,2})', G = '(?:格|鏡|個鏡頭|個分鏡|張)';
/** 「第 3 格」「第三到五格」「前兩格」→ [3]、[3,4,5]、[1,2]；沒說就是 null */
export function shotNumbers(t) {
  const a = new RegExp(`第?\\s*${N}\\s*(?:到|至|~|～|-|—)\\s*第?\\s*${N}\\s*${G}`).exec(t), span = (x, y) => (x && y && y >= x && y - x < 200 ? Array.from({ length: y - x + 1 }, (_, i) => x + i) : null); if (a) return span(num(a[1]), num(a[2]));
  const f = new RegExp(`前\\s*(\\d{1,3}|[兩三四五六七八九十])\\s*${G}`).exec(t); if (f) return span(1, f[1] === '兩' ? 2 : num(f[1])); const many = [...t.matchAll(new RegExp(`第\\s*${N}\\s*(?:${G}|[、和跟與])`, 'g'))].map((m) => num(m[1])).filter(Boolean); return many.length ? many : null;
}
const STAGE = [['tween', /中間格|中割|補間/], ['key', /關鍵格|關鍵影格|原畫|描線|線稿/], ['color', /上色|著色|塗色/], ['comp', /合成|後製/], ['done', /完成|做完|畫完|做好|畫好/], ['', /草稿|草圖/]];
/** 「把第一集分鏡的第 3 格標成上色」「開場動畫畫完了」。要真的指得出是哪一份，不搶待辦的完成 */
export function stage(text) {
  const t = tidy(text), hit = STAGE.find(([, re]) => re.test(t)); if (!hit || t.length > 60 || /定稿|多少|幾成|[嗎呢]$|到哪|什麼時候|之前|記得|提醒|明天|今天|後天|週|月|存成|匯出|關掉|怎麼/.test(t)) return null;
  const shots = shotNumbers(t), set = /(?:標|設|改|換|進|推進|更新)(?:成|為|到|記成)|標記/.test(t), told = /(?:了|好了|完了)$|完成$/.test(t); if (!set && !told) return null; if (/企劃|劇本|劇情/.test(t)) return null;
  const w = which(t.replace(/(?:標|設|改|換|進|推進|更新)(?:成|為|到|記成).*$/, '') || t, ['shots', 'motion']) || ((set || shots) && open(['shots', 'motion'])); if (!w || w.none || (w.ask && !set && !shots)) return null;          // 「第 3 格標成上色」：沒說名字就是眼前打開的那一份
  return done(w, { stage: hit[0] || 'draft', ...(shots && { shots }) }, 0.92);
}
/** 「這支動畫做到哪了」「第一集分鏡的進度」。看動畫看到哪一集的不接 */
export function howFar(text) {
  const t = tidy(text); if (t.length > 40 || !/(?:做|畫|進行|製作)到(?:哪|什麼|第幾)|進度|完成(?:了)?(?:多少|幾成|幾格|幾%)|(?:做|畫)(?:好|完)?了?(?:多少|幾成|幾格)|還(?:有|剩)幾格/.test(t) || /看到|追到|播到|標|設成|改成/.test(t)) return null;
  const w = which(t, ['shots', 'motion']); if (!w) return null; if (w.none) return { score: 0.86, args: {} }; if (w.work) return { score: 0.93, args: { work: w.work.title } }; return w.o ? { score: 0.93, args: { title: w.o.id } } : { score: 0.9, args: {} };
}
const ANY = ['shots', 'motion', 'story'], SHORT = /^(?:這[一]?[份支個章])?(?:標|設|改|記|當|算|變)?(?:成|為|作|回)?(?:定稿|草稿)了?$|^取消定稿$/;
const openChapter = () => { const ids = place.peek()?.ids || [], c = works().flatMap((w) => designOf(w.id)).find((x) => ids.includes(x.id)); return c ? { o: { id: c.id, kind: 'record', title: c.title } } : null; };
const chapter = (t) => { const k = bare(t); return longest(works().flatMap((w) => designOf(w.id))).find((c) => bare(c.title).length > 1 && k.includes(bare(c.title))) || null; };
/** 「把第一集分鏡標成定稿」「《晚潮郵局》的企劃書定稿了」「劇本改回草稿」 */
export function finish(text) {
  const t = tidy(text), on = /(?:標|設|改|記|當|算|變)(?:成|為|作)?定稿|定稿了$|定稿$/.test(t), off = /(?:改回|退回|標成|設成|變回)(?:草稿|未定稿)|取消定稿/.test(t); if ((!on && !off) || t.length > 50 || shotNumbers(t)) return null;
  const w = which(t), c = !w || (w.o?.kind === 'design' && !/企劃書|GDD/i.test(t)) ? chapter(t) : null, args = { state: off ? 'draft' : 'final' }; if (c) return { score: 0.92, args: { title: c.id, ...args } }; if (w) return done(w, args, 0.92);
  const now = SHORT.test(t.replace(/^把/, '')) && (open(ANY) || openChapter()); return now ? done(now, args, 0.9) : null;          // 只說「標成定稿」：眼前打開的那一份
}
/** 「把第一集分鏡存一版」「企劃書存一版，叫送審版」 */
export function keep(text) {
  const t = tidy(text), m = /(?:存|留|記|做)(?:成|住|下)?(?:現在)?(?:這)?(?:一|個|一個)?(?:新)?版(?:本)?(?=$|[，,、\s]|叫|名)/.exec(t); if (!m || t.length > 60 || /還原|回到|恢復/.test(t)) return null; const label = /(?:叫做?|名(?:稱|字)(?:是|叫)?|取名)\s*[「『]?([^」』，,。]{1,20})/.exec(t.slice(m.index))?.[1]?.trim(), head = t.slice(0, m.index) || t;
  const w = which(head), c = w ? null : chapter(head); if (c) return { score: 0.9, args: { title: c.id, ...(label && { label }) } }; if (w) return done(w, label ? { label } : {}, 0.92);
  const now = m.index <= 2 && (open(ANY) || openChapter()); return now ? done(now, label ? { label } : {}, 0.9) : null;          // 只說「存一版」：眼前打開的那一份；什麼都沒開就不接
}
/** 工具收到的名字或編號 → 是哪一份。名字找不到就丟出看得懂的錯 */
export function pickOne(key, kinds) {
  if (!key) { const l = all(kinds); if (l.length === 1) return l[0]; throw new Error(l.length ? '有好幾份，說清楚是哪一份。' : '還沒有劇情、分鏡、動畫或企劃書。'); }
  const o = store.peek(key), k = bare(key); if (o && !o.deletedAt) return o.kind === 'project' ? books().find((b) => b.id === o.id) : o; const pool = [...all(kinds), ...(kinds.includes('design') ? works().flatMap((w) => designOf(w.id)).map((c) => c.raw) : [])], hit = pool.find((x) => bare(x.title) === k) || longest(pool).find((x) => bare(x.title).includes(k) || k.includes(bare(x.title)));
  if (!hit) throw new Error(`找不到「${key}」。`); return hit;
}
