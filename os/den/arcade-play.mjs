// 有對錯的六個遊戲：角色知識王、世界觀競賽、意境猜番、剪影猜角色、動漫猜謎、年代挑戰。每個有自己的版面。
//   play(stage, game, { seed, n, only, qs, room, onDone })   onDone({ score, of, note, picks }) 給聊天室記成績；沒給就開成績單
import { h, svg, icon, btn, input, waiting, broken, css } from '../social/kit.mjs';
import { GAMES, deal, judge, fits, slot, ready } from './arcade-core.mjs';
import { suggest } from './works.mjs';
import { score } from './arcade-kit.mjs';
await css(import.meta.url, './arcade.css');

export function play(stage, game, o = {}) { return ({ riddle, years }[game] || choice)(stage, game, o); }
const end = (stage, v, game, o, r) => { v.ask = null; v.close(r); if (o.onDone) o.onDone(r); else score(stage, { game, ...r, note: r.note, again: o.again || (() => play(stage, game, { ...o, seed: undefined, qs: undefined })) }); };
const leave = (stage, v, going) => v.guard(() => !going() || stage.confirm({ title: '離開這一局？', text: '這一局的進度不會留下。', ok: '離開' }));
const load = (v, make, then) => { const go = () => make().then((x) => { if (v.alive) { v.err = null; then(x); } }, (e) => { v.err = e; if (v.alive) v.redraw(); }); go(); return go; };

// ---------- 四選一：版面跟著遊戲換 ----------
const TIME = 15;
function choice(stage, game, o) {
  return stage.push((v) => {
    let qs = o.qs || null, i = 0, pick = null, right = 0, run = 0, long = 0, left = TIME, tick = 0, next = 0; const misses = [], picks = []; const timed = game === 'roles';
    v.title(o.title || GAMES[game].name); v.el.classList.add('ar', 'ar-' + game);
    const paint = () => { v.right(qs && h('span.ar-at', (i + 1) + ' / ' + qs.length)); v.redraw(); foot(); }, clock = () => { clearInterval(tick); left = TIME; if (timed) { const end = Date.now() + TIME * 1000; tick = setInterval(() => { left = Math.max(0, (end - Date.now()) / 1000); const r = v.el.querySelector('.ar-ring'); if (r) { r.style.setProperty('--p', left / TIME); r.querySelector('b').firstChild.data = String(Math.ceil(left)); } if (left <= 0) answer(-1); }, 200); } };
    const again = load(v, async () => qs || deal(game, o), (x) => { qs = x; paint(); clock(); });
    const answer = (k) => { if (pick != null) return; clearInterval(tick); const q = qs[i]; pick = k; picks.push(k); if (k === q.a) { right++; run++; long = Math.max(long, run); next = setTimeout(step, 1100); } else { run = 0; misses.push({ q: q.q || q.what, a: q.opts[q.a], from: q.from }); } paint(); };
    const step = () => { clearTimeout(next); if (!v.alive) return; if (i + 1 >= qs.length) return end(stage, v, game, o, { score: right, of: qs.length, note: long > 2 ? '最多連對 ' + long + ' 題' : '', misses, picks }); i++; pick = null; paint(); clock(); v.body.scrollTo({ top: 0 }); };
    const foot = () => (pick != null && pick !== qs[i].a ? v.foot(btn(i + 1 < qs.length ? '下一題' : '看成績', step, { kind: 'main', block: true })) : v.foot());
    leave(stage, v, () => qs && i > 0); v.on(() => { clearInterval(tick); clearTimeout(next); });
    const opts = (q) => h('div.ar-opts', { key: 'o' + i, role: 'group', 'aria-label': '選項' }, q.opts.map((t, k) => h('button', { key: k, class: pick == null ? '' : k === q.a ? 'yes' : k === pick ? 'no' : 'rest', onclick: () => answer(k) }, h('i', 'ABCD'[k]), h('span', t), pick != null && (k === q.a || k === pick) && icon(k === q.a ? 'check' : 'x', 18))));
    const src = (q) => h('p.ar-src', { key: 'src', class: pick == null && 'hide', 'aria-hidden': pick == null ? 'true' : undefined }, pick === -1 ? '時間到，答案是「' + q.opts[q.a] + '」' : '出自《' + q.from + '》');
    const LOOK = {
      roles: (q) => h('div.ar-tag', { key: 't' }, h('span.ar-ring', { style: { '--p': left / TIME }, role: 'timer', 'aria-label': '剩下時間' }, h('b', String(Math.ceil(left)))), h('h2', { key: 'q' + i }, q.q), run > 1 && h('span.run', '連對 ' + run)),
      world: (q) => h('div.ar-book', { key: 't' }, h('small', '《' + q.from + '》'), h('h2', { key: 'q' + i }, q.q)),
      scene: (q) => h('div.ar-film', { key: 't' }, sky(q.w), h('p', { key: 'q' + i }, q.q)),
      shadow: (q) => h('div.ar-light', { key: 't', class: pick != null && 'on' }, h('span', silhouette(q.art)), h('small', pick != null ? q.what : q.body ? '這是誰？' : '這是誰的東西？'))
    };
    v.draw(() => { if (!qs) return v.err ? broken(v.err, again) : waiting(); const q = qs[i]; return [LOOK[game](q), opts(q), src(q)]; });
  });
}
export const silhouette = (paths) => svg('svg', { viewBox: '0 0 120 120', 'data-so': '', 'aria-hidden': 'true' }, paths.map((d) => svg('path', { d, 'fill-rule': 'evenodd' })));
// 意境的背景：照題目決定的一片天色與地平線，沒有任何作品的畫面
const SKY = [['#1B2A44', '#6E88AE'], ['#23233C', '#8A7AA4'], ['#1C2F36', '#6F9AA0'], ['#2C2430', '#B08A8E'], ['#1A2636', '#8BA2B8']];
function sky(id) {
  let n = 0; for (const c of id) n = (n * 31 + c.charCodeAt(0)) >>> 0; const [a, b] = SKY[n % SKY.length], y = 88 + n % 20, gid = 'ar' + n;
  const hill = (base, amp, k) => 'M0 ' + base + Array.from({ length: 9 }, (_, i) => ' Q' + (i * 40 + 20) + ' ' + (base - amp * (((n >> (i + k)) & 3) / 3)).toFixed(0) + ' ' + (i + 1) * 40 + ' ' + (base - ((n >> (i * 2 + k)) & 7)).toFixed(0)).join('') + 'V200H0z';
  return svg('svg', { viewBox: '0 0 360 200', preserveAspectRatio: 'xMidYMid slice', 'data-so': '', 'aria-hidden': 'true' }, svg('defs', svg('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 }, svg('stop', { offset: 0, 'stop-color': a }), svg('stop', { offset: 1, 'stop-color': b }))), svg('rect', { width: 360, height: 200, fill: `url(#${gid})` }),
    Array.from({ length: 14 }, (_, i) => svg('circle', { cx: (n * (i + 3) * 37) % 360, cy: (n * (i + 5) * 13) % 80, r: i % 4 ? .7 : 1.2, fill: '#fff', opacity: .7 })), svg('circle', { cx: 60 + n % 240, cy: 54, r: 11, fill: '#fff', opacity: .82 }), svg('path', { d: hill(y + 34, 40, 1), fill: a, opacity: .5 }), svg('path', { d: hill(y + 62, 30, 4), fill: a }));
}

// ---------- 動漫猜謎：線索紙條一條一條抽出來 ----------
function riddle(stage, game, o) {
  return stage.push((v) => {
    let qs = o.qs || null, i = 0, open = 1, text = '', said = '', state = '', total = 0, tips = []; const misses = [], picks = [];
    v.title(o.title || GAMES.riddle.name); v.el.classList.add('ar', 'ar-riddle'); const worth = () => qs[i].clues.length + 1 - open;
    const again = load(v, async () => { if (qs) await ready('riddle'); return qs || deal('riddle', { n: 5, ...o }); }, (x) => { qs = x; paint(); });
    const paint = () => { v.right(h('span.ar-at', (i + 1) + ' / ' + qs.length)); v.redraw(); foot(); };
    const got = (ok) => { state = ok ? 'yes' : 'no'; const n = ok ? worth() : 0; total += n; picks.push(n); if (!ok) misses.push({ q: qs[i].clues.at(-1), a: qs[i].answer }); open = qs[i].clues.length; tips = []; paint(); };
    const guess = () => { if (!text.trim() || state) return; const r = judge(text, qs[i].w && !qs[i].title ? qs[i].w : qs[i]); if (r === 'yes') return got(true); said = r === 'near' ? '很接近了' : '不是《' + text.trim() + '》'; text = ''; tips = []; if (r === 'no' && open < qs[i].clues.length) open++; paint(); };
    const next = () => { if (i + 1 >= qs.length) return end(stage, v, game, o, { score: total, of: qs.reduce((s, q) => s + q.clues.length, 0), misses, picks }); i++; open = 1; text = ''; said = ''; state = ''; paint(); };
    const foot = () => (state ? v.foot(btn(i + 1 < qs.length ? '下一部' : '看成績', next, { kind: 'main', block: true })) : v.foot(btn(open < qs[i].clues.length ? '下一條' : '放棄', () => { if (open < qs[i].clues.length) { open++; said = ''; paint(); } else got(false); }, { class: 'fit' }), btn('猜', guess, { kind: 'main' })));
    leave(stage, v, () => qs && (i > 0 || open > 1));
    v.draw(() => { if (!qs) return v.err ? broken(v.err, again) : waiting(); const q = qs[i], all = q.clues.length;
      return [h('ol.ar-clues', { key: 'c' + i }, q.clues.map((c, k) => h('li', { key: k, class: k < open ? 'on' : '' }, k < open ? h('span', c) : h('span.off', '還有 ' + (all - open) + ' 條'))).slice(0, open + (open < all ? 1 : 0))),
        state ? h('div.ar-reveal', { key: 'r', class: state }, h('small', state === 'yes' ? '答對了，' + picks.at(-1) + ' 分' : '答案是'), h('h2', q.answer)) :
          h('div.ar-guess', { key: 'g' }, h('p', { 'aria-live': 'polite' }, said || '現在猜中 ' + worth() + ' 分'), input({ id: 'ar-g', value: text, max: 40, raw: true, placeholder: '作品名稱', label: '作品名稱', mode: 'text', oninput: (x) => { text = x; tips = suggest(x, { limit: 4 }); v.redraw(); }, onenter: guess }),
            tips.length > 0 && h('div.tips', tips.map((w) => h('button', { key: w.id, onclick: () => { text = w.title; tips = []; v.redraw(); } }, w.title))))]; });
  });
}

// ---------- 年代挑戰：把作品放進時間線 ----------
function years(stage, game, o) {
  return stage.push((v) => {
    let qs = null, line = [], card = null, i = 1, hearts = 3, ok = 0, last = null, over = false; const misses = [], picks = [];
    v.title(o.title || GAMES.years.name); v.el.classList.add('ar', 'ar-years');
    const again = load(v, async () => o.qs || deal('years', { n: o.n || 21, ...o }), (x) => { qs = x; line = [qs[0]]; card = qs[1]; paint(); });
    const paint = () => { v.right(h('span.ar-hearts', { 'aria-label': '還可以錯 ' + hearts + ' 次' }, [0, 1, 2].map((k) => icon('heart', k < hearts ? 'fill' : 'off')))); v.redraw(); };
    const place = (at) => { if (!card || over) return; const good = fits(line, at, card), to = good ? at : slot(line, card); last = { w: card.w, good }; line = [...line.slice(0, to), card, ...line.slice(to)]; picks.push(good ? 1 : 0); if (good) ok++; else { hearts--; misses.push({ q: card.title, a: card.year + ' 年' }); }
      i++; card = qs[i] || null; if (!card || !hearts) { card = null; over = true; } paint(); if (over) v.foot(btn('看成績', () => end(stage, v, game, o, { score: ok, note: hearts === 3 ? '一次都沒放錯' : '', misses, picks }), { kind: 'main', block: true })); requestAnimationFrame(() => v.body.querySelector('.now')?.scrollIntoView({ block: 'center', behavior: 'smooth' })); };
    leave(stage, v, () => qs && i > 1 && !over);
    const gap = (at) => card && h('button.gap', { key: 'g' + at, onclick: () => place(at), 'aria-label': at === 0 ? '放在 ' + line[0].year + ' 年以前' : at === line.length ? '放在 ' + line.at(-1).year + ' 年以後' : '放在 ' + line[at - 1].year + ' 和 ' + line[at].year + ' 之間' }, h('i', icon('plus', 14)));
    v.draw(() => { if (!qs) return v.err ? broken(v.err, again) : waiting();
      return [h('div.ar-card', { key: 'card' }, card ? [h('small', '放到哪裡'), h('h2', { key: card.w }, card.title)] : [h('small', hearts ? '全部放完了' : '用完三次機會'), h('h2', '放對 ' + ok + ' 部')]),
        h('div.ar-line', { key: 'line' }, line.flatMap((c, k) => [gap(k), h('div.it', { key: c.w, class: last?.w === c.w && ['now', last.good ? 'yes' : 'no'] }, h('b', String(c.year)), h('span', c.title))]), gap(line.length))]; });
  });
}
