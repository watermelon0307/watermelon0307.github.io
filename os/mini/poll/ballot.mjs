// 一張選票：投票前是表格（圈選欄、號次、選項），投完換成計票紙（正字）。
import { h, svg, icon, iconBtn, btn, avatar, avatars, pic, row, list, time, tone } from '../../social/kit.mjs';
import { rpc } from '../../social/net.mjs';
import { blobURL, pickPhotos, putBlob } from '../../social/media.mjs';
import { myMark } from '../store.mjs';
import { over, box, choices, ballot, unpack, count, outcome, strokes, upright } from './count.mjs';
import { editPoll } from './form.mjs';

const WEEK = '日一二三四五六', still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
/** 每張選票一種紙色，照編號固定 */
export const paper = (x) => tone(x.id);
/** 圈選章：圓圈裡一個卜。每次蓋的角度有一點不一樣 */
export const seal = (i = 0, cls) => svg('svg.poll-seal', { viewBox: '0 0 48 48', class: cls, style: { '--turn': [-7, 5, -3, 9, -11, 2][i % 6] + 'deg' }, 'aria-hidden': 'true', 'data-so': '' }, svg('circle', { cx: 24, cy: 24, r: 17.5 }), svg('path', { d: 'M22 10.5V37.5M22 21.5 31.5 28.5' }));
const STROKE = ['M4 6.2 20 5.4', 'M12 5.8 11.9 19.6', 'M12 12.4 18.6 11.9', 'M6.6 11.6 6.4 19.8', 'M2.4 20.2 21.6 19.6'];
/** 用正字記票 */
export const zheng = (n) => h('span.poll-zheng', { 'aria-hidden': 'true' }, strokes(n).map((k, g) => svg('svg', { key: g, viewBox: '0 0 24 24', 'data-so': '' }, STROKE.slice(0, k).map((d, s) => svg('path', { key: s, d, style: { '--i': Math.min(14, g * 5 + s) } })))));
const no = (n) => h('i.poll-no', String(n));
/** 日期的選項：{ m 月, d 日, w 星期幾 幾點 } */
export const dayOf = (k) => { const t = time.fromInput(k); if (!t) return null; const d = new Date(t); return { t, m: d.getMonth() + 1, d: d.getDate(), w: '星期' + WEEK[d.getDay()], at: k.length > 10 ? time.clock(t) : '', red: d.getDay() === 0, sat: d.getDay() === 6 }; };
/** 票匭：n 張票。還沒開票、還沒有投票的時候畫這個 */
export const chest = (inside, slip = true) => h('div.poll-chest', { 'aria-hidden': 'true' }, svg('svg', { viewBox: '0 0 240 188', 'data-so': '' },
  slip && svg('g.slip', svg('rect', { x: 84, y: 8, width: 66, height: 74, rx: 1.5, transform: 'rotate(-5 117 45)' }), svg('path.l', { d: 'M94 24.5 138 20.6M94.9 34.5 139 30.6M95.8 44.5 122 42.2' }), svg('circle.r', { cx: 132, cy: 43, r: 6.5 })),
  svg('path.lid', { d: 'M36 62h168a5 5 0 0 1 5 5v14a3 3 0 0 1-3 3H34a3 3 0 0 1-3-3V67a5 5 0 0 1 5-5Z' }), svg('path.slot', { d: 'M78 72h84' }), svg('path.box', { d: 'M40 84h160l-7 92a5 5 0 0 1-5 4.6H52a5 5 0 0 1-5-4.6Z' }), inside && svg('g.strip', { transform: 'rotate(3 186 86)' }, svg('rect', { x: 177, y: 58, width: 18, height: 50, rx: 1 }), svg('text', { x: 186, y: 99, 'text-anchor': 'middle' }, '封'))), h('div', inside));
/** 關防：聊天室的名字刻成印章。兩個字補「之印」，三個、五個字補「印」，跟刻印章的規矩一樣 */
export const kwan = (title) => { let t = (String(title || '').match(/\p{Script=Han}/gu) || []).slice(0, 6); if (t.length < 2) t = [...'投票專用']; t = [...t, ...(t.length === 2 ? '之印' : t.length % 2 ? '印' : '')]; return h('span.poll-kwan', { class: t.length > 4 && 'six', 'aria-hidden': 'true', 'data-no-hans': '' }, t.map((c, i) => h('i', { key: i }, c))); };
/** 直的一行字：一個字一格疊起來，不靠字型的直排資料 */
const down = (t) => [...t].map((c, i) => h('i', { key: i }, c));
/** 規則寫成一句話 */
export const rules = (x, n) => [x.data.rank ? '照喜歡的順序排' : x.data.many ? ((x.data.max || 12) < n ? '最多選 ' + x.data.max + ' 個' : '可以選好幾個') : '選一個', x.data.secret && '不記名', x.data.open && '可以自己加選項'].filter(Boolean).join('，');

export function openPoll(app, id) {
  const s = app.store, stage = app.stage; let pick = null, mode = null, idea = '', ideaPic = null, wasDone = null;
  return app.page((v) => {
    v.el.classList.add('poll-view'); v.title('投票', { sub: app.room.title }); const fail = (e) => stage.fail(e); let bell = 0;
    v.on(() => clearTimeout(bell));
    // 到了截止時間自己開票，不用等人重新整理
    const arm = (x) => { clearTimeout(bell); const t = Date.parse(x.data.until || '') - s.now(); if (x.state === 'done' || !(t > 0)) return; bell = setTimeout(() => (t < 6e4 ? s.refresh([id]).catch(() => {}) : null, v.redraw()), t < 6e4 ? t + 700 : t < 36e5 ? 3e4 : 6e5); };
    const may = (x) => x.author === app.me || app.lead;
    const get = () => { const x = s.get(id); if (x?.kind !== 'poll') return null; const kids = s.list('option', { parent: id }), opts = choices(x, kids); return { x, kids, opts, c: count(x, opts), done: over(x, s.now()), rank: !!x.data.rank, mine: unpack(myMark(x, box(x)), x.data.rank) }; };

    v.draw(() => {
      const g = get(); if (!g) { v.right(); v.foot(); return h('div.so-empty', chest(null, false), h('h2', '這個投票不在了'), h('p', '發起的人可能把它刪掉了。'), btn('看其他投票', () => v.close(), { kind: 'ghost' })); }
      const { x, opts, c, done, mine } = g, has = new Set(opts.map((o) => o.i)), left = mine.filter((i) => has.has(i)); arm(x);
      if (wasDone === false && done) { mode = 'see'; } wasDone = done;
      if (done) mode = 'see'; else mode ??= left.length ? 'see' : 'vote'; pick = (pick ?? left).filter((i) => has.has(i));
      v.right(iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, menu(get()))));
      const hidden = !done && (c.sealed || x.data.show === 'closed' || (x.data.show === 'voted' && !left.length)), end = done ? outcome(x, c) : null;
      foot(g, left, hidden);
      return h('div.poll-page', { class: paper(x) },
        h('div.poll-main', { key: 'main' },
          mode === 'vote' ? vote(g, left) : hidden ? sealed(g) : result(g, left, end)),
        h('div.poll-side', { key: 'side' }, side(g, left, end, hidden)));
    });

    const head = (x, n) => h('header.poll-head', { key: 'head' }, kwan(app.room.direct ? '' : app.room.title), h('h2', { 'data-no-hans': '' }, x.title || '投票'), x.body && h('p.pre', { 'data-no-hans': '' }, x.body), h('p.r', rules(x, n)));
    const photo = (o, cls) => (o.pic ? pic(() => blobURL(o.pic), { key: 'pic' + o.pic, class: 'poll-pic' + (cls ? ' ' + cls : ''), ratio: 1, alt: '看「' + o.text + '」的照片', onclick: () => stage.viewer([{ src: () => blobURL(o.pic), text: o.text }]) }) : null);
    const say = (o, up) => { const d = o.day && dayOf(o.day); return d ? h('span.poll-day', { class: d.red ? 'red' : d.sat && 'sat' }, h('small', d.m + ' 月'), h('b', String(d.d)), h('span', d.w + (d.at ? ' ' + d.at : ''))) : h('span.t', h('b', { 'data-no-hans': '' }, up ? down(o.text) : o.text), o.by && h('small', o.by === app.me ? '我加的' : app.room.nameOf(o.by) + '加的')); };

    // ---- 投票前：選票 ----
    const vote = (g, left) => {
      const { x, opts, rank, mine } = g, max = x.data.many ? x.data.max || 12 : 1, single = max === 1 && !rank, cols = !rank && !x.data.open && opts.length > 1 && (opts.length === 2 || (opts.length <= 4 && (opts.every((o) => o.day) || upright(opts)))), up = cols && !opts.some((o) => o.day) && upright(opts);
      const tap = (i) => { if (pick.includes(i)) pick = pick.filter((k) => k !== i); else if (single) pick = [i]; else if (rank || pick.length < max) pick = [...pick, i]; else { app.toast('最多選 ' + max + ' 個，先拿掉一個'); return; } v.redraw.now(); };
      const mark = (o) => { const at = pick.indexOf(o.i); return at < 0 ? null : rank ? h('b.poll-rank', { key: 'r' + at }, String(at + 1)) : seal(o.i, 'in'); };
      const cell = (o, n) => { const on = pick.includes(o.i);
        return h('div.poll-op', { key: o.i, 'data-i': o.i, class: [on && 'on', up && 'up', o.pic && 'has'] }, cols && photo(o),
          h('button.go', { role: single ? 'radio' : 'checkbox', 'aria-checked': on, 'aria-label': n + 1 + ' 號，' + o.text + (rank && on ? '，排第 ' + (pick.indexOf(o.i) + 1) : ''), onclick: () => tap(o.i) }, h('span.s', mark(o)), h('span.n', no(n + 1)), say(o, up)),
          !cols && photo(o), rank && on && pick.length > 1 && h('button.poll-grip', { 'aria-label': '拖曳「' + o.text + '」改順序，或按上下鍵', onpointerdown: (e) => drag(e, o.i), onkeydown: (e) => { const d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0, at = pick.indexOf(o.i); if (!d || !(at + d in pick)) return; e.preventDefault(); const next = [...pick]; [next[at], next[at + d]] = [next[at + d], next[at]]; move(next); v.inner.querySelector(`.poll-op[data-i="${o.i}"] .poll-grip`)?.focus(); } }, icon('grip')));
      };
      const at = (o) => opts.indexOf(o), order = rank ? [...pick.map((i) => opts.find((o) => o.i === i)), ...opts.filter((o) => !pick.includes(o.i))] : opts;
      return h('div.poll-paper', { key: 'ballot', class: ['vote', cols && 'cols', rank && 'ranked'], style: cols ? { '--n': opts.length } : null }, head(x, opts.length),
        !cols && h('div.poll-th', { key: 'th', 'aria-hidden': 'true' }, h('span', rank ? '順序' : '圈選'), h('span', '號次'), h('span', '選項')),
        h('div.poll-ops', { key: 'ops', role: single ? 'radiogroup' : 'group', 'aria-label': x.title }, cols && h('div.poll-lab', { key: 'lab', 'aria-hidden': 'true' }, h('span'), ['號次', '圈選', '選項'].map((t) => h('span', { key: t }, down(t)))), order.map((o) => cell(o, at(o)))),
        x.data.open && opts.length < 12 && adder(g, max, single), mine.length > 0 && !left.length && h('p.poll-gone', { key: 'gone', role: 'status' }, '你投的選項被拿掉了，再投一次。'));
    };
    // 自己加選項：加好就先幫自己蓋上去
    const adder = ({ x, opts, rank }, max, single) => {
      const add = app.run(async () => { const t = idea.replace(/\s+/g, ' ').trim(); if (!t) return; if (opts.some((o) => o.text === t)) { app.toast('已經有「' + t + '」了'); return; } const pic_ = ideaPic; idea = ''; ideaPic = null; v.redraw.now(); try { const y = await s.add('option', { parent: id, title: t, data: pic_ ? { pic: pic_ } : {} }); const i = y.data.i; if (Number.isInteger(i)) { if (single) pick = [i]; else if (rank || pick.length < max) pick = [...pick, i]; } v.redraw(); } catch (e) { idea ||= t; ideaPic ||= pic_; v.redraw(); throw e; } });
      return h('div.poll-add', { key: 'add' }, icon('plus', 18), h('input', { value: idea, maxlength: 80, placeholder: '加一個選項', 'aria-label': '加一個選項', enterkeyhint: 'done', autocomplete: 'off', 'data-no-hans': '', oninput: (e) => { const had = !!idea.trim(); idea = e.currentTarget.value; if (had !== !!idea.trim()) v.redraw(); }, onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(); } } }),
        ideaPic ? h('button.poll-thumb', { 'aria-label': '拿掉照片', onclick: () => { ideaPic = null; v.redraw(); } }, pic(() => blobURL(ideaPic), { key: ideaPic, ratio: 1 })) : iconBtn('image-plus', '放一張照片', app.run(async () => { const [p] = await pickPhotos({ max: 1, side: 900 }); if (p) { ideaPic = await putBlob(app.room.id, p.data, '選項'); v.redraw(); } })),
        idea.trim() && h('button.so-tb', { key: 'ok', onclick: add }, '加'));
    };
    // 換位置的時候滑過去，不要跳
    const move = (next) => { const tops = new Map([...v.inner.querySelectorAll('.poll-op')].map((el) => [el.dataset.i, el.getBoundingClientRect().top])), k = v.el.getBoundingClientRect().width / v.el.offsetWidth || 1; pick = next; v.redraw.now(); if (still()) return; for (const el of v.inner.querySelectorAll('.poll-op')) { const d = (tops.get(el.dataset.i) - el.getBoundingClientRect().top) / k; if (Math.abs(d) > 1) el.animate([{ transform: `translate3d(0,${d}px,0)` }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' }); } };
    const drag = (e, i) => {
      if (e.button) return; e.preventDefault(); const grip = e.currentTarget, all = pick.map((k) => v.inner.querySelector(`.poll-op[data-i="${k}"]`)), from = pick.indexOf(i), me = all[from], k = v.el.getBoundingClientRect().width / v.el.offsetWidth || 1, tops = all.map((el) => el.offsetTop), hs = all.map((el) => el.offsetHeight), y0 = e.clientY; let to = from;
      try { grip.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } me.classList.add('up-');
      const go = (ev) => { const dy = (ev.clientY - y0) / k, mid = tops[from] + hs[from] / 2 + dy; me.style.transform = `translate3d(0,${dy}px,0)`; to = tops.reduce((n, t, j) => (j !== from && (j < from ? mid < t + hs[j] / 2 : mid > t + hs[j] / 2) ? (j < from ? Math.min(n, j) : Math.max(n, j)) : n), from); all.forEach((el, j) => { if (j !== from) el.style.transform = j > from && j <= to ? `translate3d(0,${-hs[from]}px,0)` : j < from && j >= to ? `translate3d(0,${hs[from]}px,0)` : ''; }); };
      const end = () => { grip.removeEventListener('pointermove', go); grip.removeEventListener('pointerup', end); grip.removeEventListener('pointercancel', end); me.classList.remove('up-'); const next = [...pick]; if (next.includes(i)) next.splice(to, 0, ...next.splice(from, 1)); const at = new Map(all.map((el) => [el, el.getBoundingClientRect().top])); all.forEach((el) => { el.style.transform = ''; }); pick = next; v.redraw.now(); if (!still()) for (const el of all) { const d = (at.get(el) - el.getBoundingClientRect().top) / k; if (Math.abs(d) > 1) el.animate([{ transform: `translate3d(0,${d}px,0)` }, { transform: 'none' }], { duration: 180, easing: 'cubic-bezier(.2,.8,.2,1)' }); } };
      grip.addEventListener('pointermove', go); grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
    };

    // ---- 投完：計票紙 ----
    const result = (g, left, end) => {
      const { x, opts, c, done, rank } = g, unit = rank ? '分' : '票', win = end?.row, big = Math.max(...c.rows.map((r) => r.score)) > 60, at = (r) => opts.findIndex((o) => o.i === r.i), my = (r) => left.includes(r.i);
      const rows = done ? [...c.rows].filter((r) => r !== win).sort((a, b) => b.score - a.score || at(a) - at(b)) : c.rows, crowd = (r) => r.who.map((w) => app.room.person(w.p));
      const say_ = (r) => r.text + '，' + r.score + ' ' + unit + (my(r) ? '，我投的' : '') + (r.who.length ? '，看是誰投的' : '');
      const marks = (r) => (r.score > 0 ? h('span.m', { key: 'm' }, rank || big ? h('span.poll-bar', { style: { '--v': c.best ? r.score / c.best : 0 } }, h('i')) : zheng(r.score), my(r) && !rank && h('span.me', { key: 'me' }, seal(r.i), '我投的'), r.who.length > 0 && avatars(crowd(r), 28, 3)) : null);
      const order = (r) => (rank && (r.first > 0 || my(r)) ? h('small.f', { key: 'f' }, [r.first && r.first + ' 個人排第一', my(r) && '我排第 ' + (left.indexOf(r.i) + 1)].filter(Boolean).join('，')) : null), sum = (r) => h('span.c', h('b', { key: r.score }, String(r.score)), h('small', unit));
      const tap = (r, sel, ...kids) => (r.who.length ? h('button' + sel, { 'aria-label': say_(r), onclick: () => who(r.i) }, kids) : h('div' + sel, { role: 'group', 'aria-label': say_(r) }, kids));
      return h('div.poll-paper', { key: 'tally', class: 'count' }, head(x, opts.length),
        done && h('div.poll-end', { key: 'end', class: end.is }, win ? [win.day ? say(win) : h('h3', { 'data-no-hans': '' }, win.text), h('span.poll-stamp', { 'aria-hidden': 'true' }, h('i', '當'), h('i', '選')), end.is === 'drawn' && h('p', '平手，抽籤抽到的。'), tap(win, '.got', sum(win), h('span.x', marks(win), order(win)))]
          : [h('h3', end.is === 'few' ? '人數不夠，這次不算' : end.is === 'tie' ? '平手' : '沒有人投'), h('p', end.is === 'few' ? '說好至少 ' + x.data.quorum + ' 個人，只有 ' + c.n + ' 個人投。' : end.is === 'tie' ? c.top.map((r) => r.text).join('、') + '一樣多。' : '時間到了，票匭是空的。')]),
        rows.length > 0 && h('ol.poll-tally', { key: 'rows' }, rows.map((r) => h('li', { key: r.i, class: c.best > 0 && r.score === c.best && 'lead' }, tap(r, '', h('span.n', no(at(r) + 1)), h('span.x', say(r), marks(r), order(r)), sum(r))))),
        rank && h('p.poll-how', { key: 'how' }, '第一名 ' + opts.length + ' 分，往下一名少 1 分，加起來最高的贏。'));
    };
    // 截止前看不到：票在票匭裡
    const sealed = ({ x, c, opts }) => h('div.poll-paper', { key: 'box', class: 'count' }, head(x, opts.length), h('div.poll-boxed', { key: 'b' }, chest([h('b', String(c.n)), h('small', '張票')]), h('p', x.data.show === 'voted' && x.data.show !== 'closed' ? '投了才看得到結果。' : x.data.until ? time.at(x.data.until) + ' 開票' : '開票之前，誰都看不到結果。')));
    const who = (i) => { const l = stage.sheet({ title: '', body: () => { const g = get(), r = g?.c.rows.find((k) => k.i === i); if (!r) return h('p.so-lead', '這個選項不在了。'); l.title(r.text); return list([...r.who].sort((a, b) => a.r - b.r).map((w) => { const p = app.room.person(w.p); return row({ key: w.p, person: p, title: p.me ? '我' : app.room.nameOf(w.p), value: g.rank ? '排第 ' + (w.r + 1) : '' }); })); } }); const off = s.on(() => l.redraw()); l.done.then(off); };

    // ---- 旁邊：誰還沒投、什麼時候截止 ----
    const side = (g, left, end, hidden) => {
      const { x, c, done } = g, people = app.room.people, miss = c.voted ? people.filter((p) => !c.voted.includes(p.id)) : null, wait = miss ? miss.length : Math.max(0, people.length - c.n), others = miss && miss.filter((p) => !p.me), may_ = may(x), early = x.state === 'done' && !(Date.parse(x.data.until) <= s.now());
      return [
        (!done || c.n > 0) && h('div.poll-state', { key: 'st' }, h('b', String(c.n)), h('span', '個人投了'), h('small', done ? (early ? '提早開票' : time.at(x.data.until) + ' 截止') : x.data.until ? time.left(x.data.until, '開票中') : '')),
        !done && wait > 0 && !(app.room.direct && miss && !others.length) && h('div.poll-miss', { key: 'miss' }, h('div', h('p', app.room.direct && miss ? (miss.length > 1 ? '兩個人都還沒投' : app.room.nameOf(others[0].id) + '還沒投') : '還有 ' + wait + ' 位沒投'), others?.length > 0 && !app.room.direct && h('small', { 'data-no-hans': '' }, miss.slice(0, 5).map((p) => (p.me ? '我' : app.room.nameOf(p.id))).join('、') + (miss.length > 5 ? '…' : ''))),
          may_ && (!miss || others.length > 0) && (x.data.nudged ? h('span.done', '提醒過了') : btn('提醒一次', app.run(async () => { await s.save(id, { data: { nudged: s.now() } }, { force: true }); try { await app.share(x, ('還有 ' + (others ? others.length : wait) + ' 位沒投：' + x.title).slice(0, 60)); } catch (e) { s.save(id, { data: { nudged: null } }, { force: true }).catch(() => {}); throw e; } }), { kind: 'ghost', small: true }))),
        x.data.quorum > 0 && !done && c.n < x.data.quorum && h('p.poll-line', { key: 'q' }, '至少 ' + x.data.quorum + ' 個人投才算，還差 ' + (x.data.quorum - c.n) + ' 個。'),
        end?.is === 'tie' && may_ && btn('抽一個', app.run(async () => { const top = get().c.top, r = top[Math.floor(Math.random() * top.length)]; await s.save(id, { data: { win: r.i } }); }), { kind: 'soft', icon: 'shuffle', key: 'draw', block: true }),
        x.data.event && h('button.poll-to', { key: 'ev', onclick: () => app.open('calendar', x.data.event) }, icon('calendar-check', 18), h('span', '已經放進共同日程'), icon('chevron-right', 16)),
        h('p.poll-by', { key: 'by' }, avatar(app.room.person(x.author), 28), h('span', (x.author === app.me ? '我' : app.room.nameOf(x.author)) + '發起，' + time.ago(x.made) + (!done && x.data.until ? '，' + time.at(x.data.until) + ' 截止' : '')))
      ];
    };
    const foot = (g, left, hidden) => {
      const { x, c, done, opts, rank, mine } = g, win = done && outcome(x, c).row;
      if (done) { v.foot(win?.day && !x.data.event && may(x) ? btn('放進共同日程', app.run(() => plan(x, win)), { kind: 'main', icon: 'calendar-check' }) : null); return; }
      if (mode === 'see') { v.foot(btn(left.length ? '改投' : '去投票', () => { pick = [...left]; mode = 'vote'; v.redraw(); v.body.scrollTo({ top: 0 }); }, { kind: left.length ? 'ghost' : 'main' })); return; }
      const same = pick.length === left.length && pick.every((i, n) => (rank ? left[n] === i : left.includes(i))), back = left.length > 0 && !pick.length;
      v.foot(left.length ? btn('不改了', () => { pick = [...left]; mode = 'see'; v.redraw(); }, { class: 'fit' }) : !hidden && c.n > 0 && btn('先看結果', () => { mode = 'see'; v.redraw(); }, { class: 'fit' }),
        btn(back ? '收回我的票' : left.length ? '改成這樣' : '投下去', app.run(cast), { kind: back ? 'bad' : 'main', disabled: opts.length < 1 || (!pick.length && !mine.length) || (same && left.length > 0) }));
    };
    const cast = async () => {
      const { x, rank } = get(), want = [...pick], paper_ = v.inner.querySelector('.poll-paper.vote'), ghost = want.length && paper_ && !still() ? paper_.cloneNode(true) : null, box_ = v.inner.querySelector('.poll-main');
      if (ghost) { ghost.classList.add('ghost'); ghost.inert = true; ghost.setAttribute('aria-hidden', 'true'); }
      mode = 'see'; const sent = s.mark(id, box(x), want.length ? ballot(want, rank) : null); if (!want.length) mode = 'vote'; v.redraw.now(); v.body.scrollTo({ top: 0 });
      if (ghost) { box_.append(ghost); const a = ghost.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate3d(0,26px,0) scale(.86)', opacity: 1, offset: .45 }, { transform: 'translate3d(0,-34px,0) scale(.5)', opacity: 0 }], { duration: 340, easing: 'cubic-bezier(.4,0,.6,1)' }); a.onfinish = a.oncancel = () => ghost.remove(); }
      try { await sent; } catch (e) { mode = 'vote'; pick = want; v.redraw(); if (e.code === 'LINK_TOO_LATE') s.refresh([id]).catch(() => {}); throw e; }
    };
    // 選出來的日子 → 共同日程的活動。編號從投票的編號倒過來寫：重按、兩個管理者同時按，都是同一個活動
    const plan = async (x, r) => {
      const d = dayOf(r.day), title = await stage.ask({ title: '活動叫什麼', value: x.title.replace(/^(哪一?天|什麼時候|何時|幾號)(要|去|有空|可以|方便)?/, (m, _, go) => (go === '去' ? '去' : '')).replace(/(哪一?天|什麼時候)(有空|可以|方便)?/, '').replace(/[？?嗎呢]+$/, '').trim() || '聚會', max: 120, ok: '放進日程', allowEmpty: false }); if (!title) return;
      const eid = x.id.slice(0, 24) + [...x.id.slice(24)].reverse().join(''), tz = Intl.DateTimeFormat().resolvedOptions().timeZone, iso = (t) => new Date(t).toISOString();
      await rpc('mini_put', { p_room: app.room.id, p_app: 'calendar', p_kind: 'event', p_id: eid, p_item: { title, due: iso(d.t), data: d.at ? { tz, start: iso(d.t), end: iso(d.t + 72e5) } : { tz, allDay: true, start: r.day.slice(0, 10) } }, p_ver: null });
      await s.save(id, { data: { event: eid } }, { force: true }); app.toast('放進 ' + time.date(d.t), { action: { label: '去看看', run: () => app.open('calendar', eid) } });
    };

    const menu = (g) => {
      const { x, kids, c, done, opts } = g, m = may(x), own = kids.filter((k) => k.author === app.me || app.lead), soon = Date.parse(x.data.until || '') <= s.now();
      return [
        m && !done && { icon: 'vote', label: '現在開票', sub: '之後就不能再投了', run: async () => { if (await stage.confirm({ title: '現在就開票？', text: c.n ? '已經有 ' + c.n + ' 個人投了。開票之後不能再投，也不能改。' : '還沒有人投。', ok: '開票' })) s.save(id, { state: 'done' }).catch(fail); } },
        m && x.state === 'done' && !soon && { icon: 'undo', label: '重新開放投票', run: () => s.save(id, { state: '', data: { win: null } }).then(() => { mode = null; v.redraw(); }, fail) },
        m && !done && { icon: 'pencil', label: '編輯', run: () => editPoll(app, x) },
        !done && own.length > 0 && { icon: 'minus', label: '拿掉加上去的選項', run: async () => { const k = await stage.choose({ title: '拿掉哪一個', items: own.map((k) => ({ id: k.id, title: k.title, sub: k.author === app.me ? '我加的' : app.room.nameOf(k.author) + '加的' })) }); if (k) s.drop(k).then(() => app.toast('拿掉了', { action: { label: '復原', run: () => s.restore(k).catch(fail) } }), fail); } },
        { icon: 'send', label: '發到聊天', run: () => app.share(x).catch(fail) },
        { icon: 'copy', label: '再投一次', sub: '用一樣的選項開新的', run: () => editPoll(app, null, { copy: x, opts }) },
        m && '-', m && { icon: 'trash', label: '刪除', bad: true, run: () => { v.close(); s.drop(id).then(() => app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(id).catch(fail) } }), fail); } }
      ];
    };
  });
}
