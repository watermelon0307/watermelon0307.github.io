// 每一種玩法的規則和「現在輪到誰」。都從這一局的紀錄（turn）算出來，每台裝置算的結果一樣；有謎底的由伺服器發牌（20270337）。
import { marks, myMark } from '../store.mjs';

export const PLAYS = {
  soup: { name: '海龜湯', who: '兩個人以上', min: 2, sub: '一個離奇的結局，只能用是非題把真相問出來', how: ['主持人知道湯底，其他人看湯面發問', '主持人只回答是、不是，或是無關', '猜到了就拉開布幕'] },
  have: { name: '我有你沒有', who: '兩到八個人', min: 2, max: 8, sub: '說一件你做過的事，沒做過的人折一根手指', how: ['每個人先伸出五根手指', '輪流說一件自己真的做過的事', '沒做過的人折一根，留到最後的人贏'] },
  truth: { name: '真心話', who: '兩個人以上', min: 2, sub: '輪流坐上那張椅子', how: ['問一個想知道的問題', '坐在椅子上的人回答，也可以說這題不答', '答完換他問'] },
  chain: { name: '接龍', who: '兩個人以上', min: 2, sub: '接詞，或是一人一句寫成一個故事', how: ['詞語接龍：開頭要接上一個詞的最後一個字', '一人一句：順著前面的人寫下去', '不能自己接自己'] },
  taboo: { name: '禁語', who: '兩到十二個人', min: 2, max: 12, sub: '不說那五個詞，讓對方猜到題目', how: ['出題的人看得到詞和五個禁語', '用別的話形容，每次一句', '猜中就換下一個人出題'] },
  spy: { name: '誰是臥底', who: '三到十二個人', min: 3, max: 12, sub: '有一個人拿到的詞，跟大家不一樣', how: ['每個人用一句話形容自己的詞', '大家都說完，一起打開，再投票', '臥底撐到最後就贏'] },
  table: { name: '桌遊輔助', who: '一個人也可以', min: 1, sub: '骰子、計分、順序和計時', how: ['骰子由伺服器丟，誰都不能挑', '分數大家都能記', '計時器每個人看到的都一樣'] }
};
export const ORDER = Object.keys(PLAYS);
export const LV = ['都可以', '好猜', '普通', '難'], THICK = ['', '清湯', '濃湯', '老湯'];

export const turns = (app, id) => app.store.list('turn', { parent: id });
export const games = (app) => app.store.list('game', { where: (g) => PLAYS[g.data.play] });
/** 在玩的人：開局時選的，去掉已經離開的；沒有寫就是現在這些人 */
export const crew = (app, g) => { const l = (g.data.who || []).filter((p) => app.room.map?.has(p)); return l.length ? l : app.room.people.map((p) => p.id); };
const DAY = 864e5;
/** 簡繁寫法不同也算同一個字 */
const same = (s) => { const c = String(s || '').toLowerCase().replace(/臺/g, '台'); return globalThis.YWHans?.conv(c) ?? c; };
export const bare = (s) => String(s || '').replace(/[\s\p{P}\p{S}]+/gu, '');

// ---------- 海龜湯 ----------
export function soup(app, g) {
  const l = turns(app, g.id), host = g.duty || null, mine = host === app.me, ai = g.data.by === 'ai';
  const say = (t) => { const m = host && marks(t, 'say').find((x) => x.p === host); return m ? { v: m.v.v, t: m.v.t, at: m.at } : ai && t.data.v ? { v: t.data.v, t: t.data.say } : null; };
  const asks = l.filter((t) => t.data.k === 'ask' || t.data.k === 'tell'), open = asks.filter((t) => !say(t));
  return { l, host, mine, ai, say, asks, open, left: (g.data.cards || 0) - (g.data.open || 0), gone: !!host && !app.room.map?.has(host) };
}
// ---------- 我有你沒有 ----------
export function have(app, g) {
  const who = crew(app, g), n = g.data.n || 5, l = turns(app, g.id).filter((t) => t.data.k === 'have'), down = new Map(who.map((p) => [p, 0])), fell = new Map();
  l.forEach((t, i) => { for (const m of marks(t, 'have')) if (m.v === 'n' && m.p !== t.author && down.has(m.p)) { const k = down.get(m.p) + 1; down.set(m.p, k); if (k === n) fell.set(m.p, i); } });
  const up = (p) => Math.max(0, n - (down.get(p) || 0)), alive = who.filter((p) => up(p) > 0), last = l.at(-1), wait = last ? who.filter((p) => p !== last.author && (up(p) > 0 || fell.get(p) === l.length - 1) && !marks(last, 'have').some((m) => m.p === p)) : [];
  let next = who.includes(g.author) ? g.author : who[0]; if (last) { const at = Math.max(0, who.indexOf(last.author)); for (let i = 1; i <= who.length; i++) { const p = who[(at + i) % who.length]; if (up(p) > 0) { next = p; break; } } }
  const over = who.length > 1 && alive.length <= 1 && !wait.length, best = Math.max(-1, ...who.map((p) => fell.get(p) ?? Infinity));
  return { who, n, l, up, alive, last, wait, next, over, win: over ? who.filter((p) => (fell.get(p) ?? Infinity) === best) : [], need: l.filter((t) => t.author !== app.me && who.includes(app.me) && myMark(t, 'have', app.me) == null && (up(app.me) > 0 || t === last)) };
}
// ---------- 真心話 ----------
export function truth(app, g) {
  const who = crew(app, g), l = turns(app, g.id), done = new Set(l.filter((t) => t.data.k === 'a').map((t) => t.data.of)), qs = l.filter((t) => t.data.k === 'q'), open = qs.filter((t) => !done.has(t.id) && who.includes(t.data.to)), now = open.at(-1) || null, ans = l.filter((t) => t.data.k === 'a').at(-1);
  const asker = ans && who.includes(ans.author) ? ans.author : who.includes(g.author) ? g.author : who[0], since = ans?.made || g.made;
  return { who, l, qs, now, asker, late: !now && app.store.now() - since > DAY / 2, answer: (q) => l.find((t) => t.data.k === 'a' && t.data.of === q.id) };
}
// ---------- 接龍 ----------
export function chain(app, g) {
  const who = crew(app, g), story = g.data.mode === 's', l = turns(app, g.id).filter((t) => t.data.k === (story ? 's' : 'w')), good = [], bad = new Map(), seen = new Set([same(g.data.first)]); let tail = [...(g.data.first || '')].at(-1) || '', last = null;
  if (story) return { who, story, good: l, bad, last: l.at(-1)?.author || null, tail: '', n: l.length };
  for (const t of l) {
    const w = bare(t.body), c = [...w], why = who.length > 1 && t.author === last ? '不能自己接自己' : !t.data.swap && same(c[0]) !== same(tail) ? '慢了一步，上一個字已經換了' : seen.has(same(w)) ? '這個詞說過了' : '';
    if (why) { bad.set(t.id, why); continue; } seen.add(same(w)); good.push(t); tail = c.at(-1); last = t.author;
  }
  return { who, story, good, bad, last, tail, n: good.length, check(w, swap) { const c = [...bare(w)]; return c.length < 2 ? '至少兩個字' : c.length > 8 ? '最多八個字' : !swap && same(c[0]) !== same(tail) ? '要用「' + tail + '」開頭' : seen.has(same(bare(w))) ? '這個詞說過了，換一個' : ''; } };
}
// ---------- 桌遊 ----------
export function table(app, g) {
  const who = crew(app, g), l = turns(app, g.id), score = new Map(); let next = null, clock = null, rows = 0;
  for (const t of l) { const d = t.data; if (d.k === 'score') { for (const p in d.v) score.set(d.r + ':' + p, d.v[p]); rows = Math.max(rows, d.r); } else if (d.k === 'next') next = d.to; else if (d.k === 'clock') clock = d; }
  const total = (p) => { let n = 0; for (let r = 1; r <= rows; r++) n += +score.get(r + ':' + p) || 0; return n; };
  return { who, l, score, rows, total, next: who.includes(next) ? next : who[0], clock, rolls: l.filter((t) => t.data.k === 'roll'), order: l.filter((t) => t.data.k === 'draw').at(-1) };
}
/** 計時器現在剩幾秒。clock＝{ s 剩幾秒, at 從什麼時候開始跑（沒有就是停著） } */
export const left = (c, now) => (c ? Math.max(0, c.s - (c.at ? (now - c.at) / 1000 : 0)) : 0);

/** 現在輪到誰。→ { me 是不是在等我, text（可以是陣列，裡面有名字的節點）, n 有幾件事 } */
export function stand(app, g, says) {
  const me = app.me, d = g.data, wait = (p, t) => ({ me: false, text: ['等', says(p), t] });
  if (g.state === 'done') return { me: false, text: '落幕了' };
  if (d.play === 'soup') {
    if (d.blank) return { me: false, text: '還沒有題目' }; const s = soup(app, g); if (s.mine) return s.open.length ? { me: true, n: s.open.length, text: s.open.length + ' 題等你回答' } : { me: false, text: '等他們發問' };
    if (d.by === 'card') return { me: false, text: s.left ? '還有 ' + s.left + ' 張線索' : '線索翻完了' }; const mine = s.open.find((t) => t.author === me); return mine && s.host ? wait(s.host, '回答') : { me: !s.asks.some((t) => t.author === me), text: s.asks.length ? '問到第 ' + s.asks.length + ' 題' : '還沒有人發問' };
  }
  if (d.play === 'have') { const s = have(app, g); return s.over ? { me: false, text: '分出勝負了' } : s.need.length ? { me: true, n: s.need.length, text: '等你說有沒有' } : s.next === me ? { me: true, text: '輪到你說一件' } : s.wait.length ? { me: false, text: '等 ' + s.wait.length + ' 個人回答' } : wait(s.next, '說一件'); }
  if (d.play === 'truth') { const s = truth(app, g); return s.now ? (s.now.data.to === me ? { me: true, text: [says(s.now.author), '問了你一題'] } : wait(s.now.data.to, '回答')) : s.asker === me ? { me: true, text: '輪到你問' } : wait(s.asker, '發問'); }
  if (d.play === 'chain') { const s = chain(app, g), my = s.last !== me; return s.story ? { me: my && s.n > 0, text: my ? '換你接一句' : '等別人接下去' } : { me: my && s.n > 0, text: my ? '用「' + s.tail + '」接下去' : '等別人接「' + s.tail + '」' }; }
  if (d.play === 'taboo') { const l = turns(app, g.id), clue = l.some((t) => t.data.k === 'clue' && t.data.n === d.n); return g.duty === me ? { me: !clue || l.at(-1)?.data.k === 'miss', text: '輪到你形容' } : clue ? { me: true, text: '猜猜看是什麼' } : wait(g.duty, '給線索'); }
  if (d.play === 'spy') { const mine = d.alive.includes(me) && !d.did.includes(me), n = d.alive.length - d.did.length; return mine ? { me: true, text: d.step === 'say' ? '寫一句形容你的詞' : '換你投票' } : { me: false, text: '等 ' + n + ' 個人' + (d.step === 'say' ? '寫' : '投票') }; }
  const s = table(app, g); return { me: false, text: s.rows ? '記到第 ' + s.rows + ' 輪' : s.rolls.length ? '丟了 ' + s.rolls.length + ' 次骰子' : '剛擺好' };
}
