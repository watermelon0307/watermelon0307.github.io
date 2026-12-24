// 你畫我猜：一個人看題目畫，其他人看著畫猜。
//   canvas（mode guess）.data：game 這一輪屬於哪一局、no 第幾題、secs 秒數（0＝不限時）、until 截止、len 幾個字、cat 分類、salt、h 答案的指紋、w 只差一個字的指紋
//   word 謎底（畫完之前伺服器只給出題的人看）　guess 猜的字；猜中的那一筆不寫出答案（state hit），別人才能繼續猜
import { h, svg, btn, iconBtn, avatar, segmented, input, waiting, empty } from '../../social/kit.mjs';
import { pid, minor, uuid, prefs } from '../../social/net.mjs';
import { marks, myMark } from '../store.mjs';
import { desk, tb } from './desk.mjs';
import { Table } from './table.mjs';
import { face } from './works.mjs';
import { openFilm } from './film.mjs';
import { settle } from './show.mjs';

// ---------- 題庫、比對 ----------
const libs = {}, lib = (file, ready) => (ready() ? Promise.resolve() : (libs[file] ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL(file, import.meta.url).href; s.onload = () => ok(); s.onerror = () => { delete libs[file]; s.remove(); no(Object.assign(new Error('題庫沒有載入，等一下再試'), { code: 'NET' })); }; document.head.append(s); })));
const ready = () => Promise.all([lib('../../dp-words.js', () => window.DPWords), lib('../../../yw-hans.js', () => window.YWHans)]);   // 簡繁都換成同一種再比
const norm = (t) => { const s = String(t || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''); return window.YWHans?.conv ? window.YWHans.conv(s) : s; };
const mark = (salt, s) => { let a = 0xdeadbeef, b = 0x41c6ce57; for (const c of salt + '|' + s) { const n = c.codePointAt(0); a = Math.imul(a ^ n, 2654435761); b = Math.imul(b ^ n, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); };
const holes = (s) => { const c = [...s]; return c.length < 2 ? [] : c.map((_, i) => c.map((x, j) => (i === j ? '＿' : x)).join('')); };
/** 答案變成指紋：猜的人在自己的手機上就能馬上比對，不用等出題的人 */
export function lock(word, alts = []) { const salt = Math.random().toString(36).slice(2, 10), all = [...new Set([word, ...alts].map(norm).filter(Boolean))].slice(0, 6); return { salt, len: [...word].length, ls: [...new Set(all.map((a) => [...a].length))], h: all.map((a) => mark(salt, a)), w: holes(all[0]).slice(0, 12).map((a) => mark(salt, a)) }; }
/** 'hit' 猜中、'near' 只差一個字、'' 不對 */
export function judge(d, text) { const s = norm(text), c = [...s]; if (!s) return ''; for (const n of d.ls || [d.len]) if (c.length >= n && c.length <= n + (n > 1 ? 2 : 0)) for (let i = 0; i + n <= c.length; i++) if (d.h?.includes(mark(d.salt, c.slice(i, i + n).join('')))) return 'hit'; return holes(s).some((x) => d.w?.includes(mark(d.salt, x))) ? 'near' : ''; }

// ---------- 一局 ----------
const rounds = (app, gid) => app.store.list('canvas').filter((x) => x.data.mode === 'guess' && x.data.game === gid).sort((a, b) => (a.data.no || 0) - (b.data.no || 0) || a.made - b.made);
const over = (app, it) => it.state === 'done' || (it.data.until && Date.parse(it.data.until) <= app.store.now());
const guesses = (app, id) => app.store.list('guess', { parent: id });
const hits = (app, id) => guesses(app, id).filter((g) => g.state === 'hit').sort((a, b) => a.made - b.made);
const word = (app, id) => { const w = app.store.list('word', { parent: id })[0]; return w && !w.sealed ? w : null; };
const lastGame = (app) => { const l = app.store.list('canvas').filter((x) => x.data.mode === 'guess'); return l.sort((a, b) => b.made - a.made)[0] || null; };
/** 正字：一筆一筆加上去 */
export function tally(n) { const S = ['M4 5h20', 'M14 5v20', 'M14 14h9', 'M8 13v12', 'M2 25h24'], out = []; for (let k = 0; k < Math.max(1, Math.ceil(n / 5)); k++) out.push(svg('svg', { key: k, viewBox: '0 0 28 30', 'data-so': '', 'aria-hidden': 'true' }, S.map((d, i) => (k * 5 + i < n ? svg('path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.6, 'stroke-linecap': 'round' }) : null)))); return h('span.draw-tally', { role: 'img', 'aria-label': n + ' 題' }, n ? out : h('i', '還沒有')); }
/** 稿紙格子 */
const cells = (text, n, cls) => h('span.draw-cells', { class: cls, style: { '--n': Math.max(1, n) } }, Array.from({ length: Math.max(1, n) }, (_, i) => h('i', { key: i }, h('span', { 'data-no-hans': '' }, [...(text || '')][i] || ''))));

/** 畫室桌上的那一疊 */
export function games(app) {
  const it = lastGame(app); if (!it) return null; const me = pid(), end = over(app, it), own = it.author === me, hit = hits(app, it.id).some((g) => g.author === me), who = app.room.nameOf(it.author);
  const say = !end ? (own ? (it.state === 'open' ? '等大家猜' : '換你畫') : hit ? '你猜中了' : it.state === 'open' || it.data.until ? '快來猜' : who + '準備要畫') : own && app.room.direct ? '等' + app.room.nameOf(app.room.others[0]?.id) + '出題' : '換你出題';
  return { say, mine: !end ? (own ? it.state !== 'open' : !hit) : !(own && app.room.direct), face: face(app, it), open: () => gamePage(app, it.data.game) };
}

export function gamePage(app, gid) {
  const { store: s, stage } = app;
  return app.page((v) => {
    v.title('你畫我猜'); v.el.classList.add('draw-game');
    v.draw(() => {
      const list = rounds(app, gid), cur = list.at(-1), live = cur && !over(app, cur) ? cur : null, past = list.filter((x) => x !== live).reverse(), score = new Map(); for (const r of list) for (const g of hits(app, r.id)) score.set(g.author, (score.get(g.author) || 0) + 1);
      const people = app.room.people.filter((p) => score.has(p.id) || list.some((r) => r.author === p.id)).concat(app.room.direct ? app.room.people : []).filter((p, i, a) => a.findIndex((q) => q.id === p.id) === i).sort((a, b) => (score.get(b.id) || 0) - (score.get(a.id) || 0)), own = cur?.author === pid();
      v.foot(live ? btn(own ? (live.state === 'open' ? '看大家猜得怎麼樣' : '繼續畫') : '去猜', () => round(app, live.id), { kind: 'main', block: true }) : own && app.room.direct ? h('p.draw-say', '換' + app.room.nameOf(app.room.others[0]?.id) + '出題') : btn(list.length ? '換我出題' : '我先出題', () => pose(app, gid), { kind: 'main', block: true }));
      return [h('div.draw-score', { key: 'score' }, people.map((p) => h('div', { key: p.id }, avatar(p, 34), h('b', { 'data-no-hans': '' }, app.room.nameOf(p.id)), tally(score.get(p.id) || 0)))),
        past.length ? h('div.draw-cards', { key: 'cards' }, past.slice(0, 60).map((r) => { const w = word(app, r.id), n = hits(app, r.id).length; return h('button.draw-qa', { key: r.id, onclick: () => round(app, r.id) }, h('span.pv', face(app, r)), h('b', w ? w.title : '　'), h('small', { 'data-no-hans': '' }, app.room.nameOf(r.author) + '畫，' + (n ? n + ' 人猜中' : '沒人猜中'))); })) : h('p.draw-say', { key: 'none' }, app.room.direct ? '一個人看題目畫，另一個人猜。' : '一個人看題目畫，其他人猜。')];
    });
    v.right(iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [{ icon: 'refresh', label: '重新開一局', sub: '分數從零算起', run: () => { v.close(); pose(app, uuid()); } }, { icon: 'send', label: '發到聊天', run: () => { const c = rounds(app, gid).at(-1); app.share(c, '你畫我猜').catch((x) => stage.fail(x)); } }])));
  });
}
export const newGame = (app) => { const l = lastGame(app); return l && app.store.now() - l.made < 12 * 36e5 ? gamePage(app, l.data.game) : pose(app, uuid()); };

/** 出題：三張題目卡挑一張，或自己寫 */
export function pose(app, gid) {
  const { store: s, stage } = app; let list = null, err = null, secs = prefs.peek('draw.secs', app.room.direct ? 0 : 90), on = 0;
  return app.push((v) => {
    v.title('出題'); v.el.classList.add('draw-pose'); const used = new Set(s.list('word').filter((x) => !x.sealed).map((x) => x.title));
    const deal = async () => { try { await ready(); err = null; list = window.DPWords.pick(3, { minor: minor(), exclude: used }); for (const x of list) used.add(x.w); on = 0; } catch (e) { err = e; } if (v.alive) v.redraw(); };
    const own = async () => { const t = await stage.ask({ title: '自己出題', placeholder: '例如：半夜的便利商店', max: 12, hint: '兩到八個字最好猜', ok: '用這個', allowEmpty: false }); if (!t) return; list = [{ w: t.trim(), cat: '', alts: [], own: true }]; on = 0; v.redraw(); };
    const go = app.run(async () => {
      const q = list[on]; if (!q) return; await ready(); const cat = window.DPWords.byCat(q.cat)?.zh || (q.own ? '自己出的題目' : ''), l = rounds(app, gid), id = uuid();
      await s.add('canvas', { title: '', data: { mode: 'guess', paper: 'white', size: 'square', La1: { n: '圖層一', o: 100, z: 1 }, game: gid, no: (l.at(-1)?.data.no || 0) + 1, secs, cat, ...lock(q.w, q.alts) }, pos: s.after(s.list('canvas')) }, id); await s.add('word', { parent: id, slot: 'w', title: q.w, data: q.own ? { own: 1 } : {} }); prefs.set('draw.secs', secs, 1500); if (v.alive) v.close(); round(app, id);
    });
    v.draw(() => [err ? empty({ icon: 'cloud-off', title: '題庫沒有載入', text: err.message, action: { label: '再試一次', onclick: deal } }) : !list ? waiting('在挑題目…') : h('div.draw-words', { key: 'w', role: 'radiogroup', 'aria-label': '題目' }, list.map((x, i) => h('button', { key: x.w, role: 'radio', 'aria-checked': i === on, onclick: () => { on = i; v.redraw(); } }, h('b', x.own ? { 'data-no-hans': '' } : null, x.w), h('small', x.own ? '自己出的' : (window.DPWords.byCat(x.cat)?.zh || '') + '，' + (window.DPWords.LV[x.lv] || ''))))),
      list ? h('div.draw-tools2', { key: 't' }, btn('換三個', deal, { icon: 'refresh', small: true }), btn('自己寫', own, { icon: 'pencil', small: true })) : null,
      list ? h('div.draw-set', { key: 's' }, h('b', '時間'), segmented([[60, '60 秒'], [90, '90 秒'], [120, '2 分'], [0, '不限']], secs, (n) => { secs = n; v.redraw(); }, { label: '時間' })) : null,
      list ? h('p.draw-say', { key: 'p' }, secs ? '開始之後大家一起看著你畫、一起猜。' : '慢慢畫，畫好再給大家猜。') : null]);
    v.foot(btn('就畫這個', go, { kind: 'main', block: true })); deal();
  });
}

// ---------- 一題 ----------
export function round(app, id) { const it = app.store.get(id); if (!it) return null; if (over(app, it)) return result(app, id); return it.author === pid() && it.state !== 'open' ? drawing(app, id) : watching(app, id); }
const clock = (app, it) => { const t = it.data.until ? Date.parse(it.data.until) - app.store.now() : NaN; return Number.isNaN(t) ? null : Math.max(0, t); };
/** 剩下幾秒：一條越來越短的線加一個數字 */
function timer(app, id, tick) { const el = h('div.draw-time', { keep: true, role: 'timer' }, h('i'), h('b')), draw = () => { const it = app.store.get(id), left = it && clock(app, it); el.hidden = left == null; if (left == null) return; const all = (it.data.secs || 60) * 1000; el.children[0].style.transform = `scaleX(${Math.min(1, left / all)})`; el.children[1].textContent = String(Math.ceil(left / 1000)); el.classList.toggle('hot', left < 10500); tick?.(left); }; let t = 0; const loop = () => { draw(); t = setTimeout(loop, document.hidden ? 1500 : 250); }; loop(); return { el, stop: () => clearTimeout(t) }; }
const slips = (app, id, { tap } = {}) => { const list = guesses(app, id).slice(-24); return h('div.draw-slips', { key: 'slips', role: 'log', 'aria-label': '猜了什麼' }, list.map((g) => { const hit = g.state === 'hit', warm = marks(g, 'warm').length > 0; return h(tap && !hit ? 'button.slip' : 'span.slip', { key: g.id, class: [hit && 'hit', warm && 'warm'], onclick: tap && !hit ? () => tap(g) : null, 'aria-label': tap && !hit ? app.room.nameOf(g.author) + '猜' + g.title + '，點一下說接近了' : null }, h('small', { 'data-no-hans': '' }, app.room.nameOf(g.author)), h('b', { 'data-no-hans': '' }, hit ? '猜中了' : g.title), warm && !hit ? h('em', '近了') : null); })); };

function drawing(app, id) {
  const { store: s } = app, w = word(app, id), it0 = s.get(id); let shut = false;
  const end = async (D) => { if (shut) return; shut = true; try { await D.T.ink.drain(4000).catch(() => {}); await s.save(id, { state: 'done', data: { until: null } }, { force: true }); } catch (e) { shut = false; app.stage.fail(e); return; } if (D.v.alive) D.v.close(); result(app, id); settle(app, id); };
  let T = null;
  return desk(app, id, {
    plain: true, sharing: false, name: () => '第 ' + (it0.data.no || 1) + ' 題', sub: () => it0.data.cat || null,
    may: (D) => { const it = s.get(id); return !!it && !over(app, it) && (!it.data.secs || !!it.data.until) && !D.lock; }, wait: (D) => app.toast(s.get(id)?.data.secs && !s.get(id).data.until ? '按開始再畫' : '時間到了'),
    top: (D) => { const it = s.get(id) || it0, wait = it.data.secs && !it.data.until; T ||= timer(app, id, (left) => { if (left <= 0) end(D); });
      return [h('div.draw-topic', { key: 'q' }, h('small', '題目'), h('b', { 'data-no-hans': w?.data.own ? '' : null }, w?.title || '　'), wait ? btn('開始', app.run(() => s.save(id, { data: { until: new Date(s.now() + it.data.secs * 1000).toISOString() } })), { kind: 'main', small: true }) : null), T.el, slips(app, id, { tap: (g) => s.mark(g.id, 'warm', myMark(g, 'warm') ? null : true).catch((e) => app.stage.fail(e)) })]; },
    done: (D) => { const it = s.get(id) || it0; return tb(it.data.secs ? '公布答案' : '畫好了', app.run(async () => { if (it.data.secs) { await end(D); return; } if (!D.T.total) { app.toast('先畫一筆'); return; } await D.T.ink.drain(); await s.save(id, { state: 'open' }); D.v.close(); await app.share(s.get(id), '你畫我猜：' + it.data.len + ' 個字').catch((e) => app.stage.fail(e)); })); },
    ready: (D) => { D.v.on(() => T?.stop()); }, live: (D) => { const it = s.get(id); if (it && !shut && !D.gone && app.room.others.length && hits(app, id).length >= app.room.others.length) end(D); else if (it && over(app, it) && !shut) end(D); }
  });
}

function watching(app, id) {
  const { store: s, stage } = app;
  return app.push((v) => {
    const it0 = s.get(id), T = new Table(app, id, { hand: { may: () => false }, on: { change: () => v.redraw() } }), mine_ = it0.author === pid(); T.hand.pad = { t: 10, r: 16, b: 10, l: 16 }; let shut = false, text = '';
    v.title('第 ' + (it0.data.no || 1) + ' 題', { sub: it0.data.cat || null }); v.el.classList.add('draw-watch'); const t = timer(app, id, (left) => { if (left <= 0) done(); });
    const field = input({ value: '', max: 24, placeholder: '猜猜看', label: '猜猜看', oninput: (x) => { text = x; v.redraw(); } }); field.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); send(); } });
    const done = () => { if (shut) return; shut = true; v.close(); result(app, id); };
    const send = async () => {
      const t_ = text.trim(), it = s.get(id); if (!t_ || !it) return; try { await ready(); } catch (e) { stage.fail(e); return; } const r = judge(it.data, t_); field.value = ''; text = ''; v.redraw();
      try { if (r === 'hit') { app.toast('猜中了'); await s.add('guess', { parent: id, title: '', state: 'hit', data: { ms: Math.round(s.now() - it.made) } }); if (app.room.others.filter((p) => p.id !== it.author).length + 1 <= hits(app, id).length) await s.save(id, { state: 'done', data: { until: null } }, { force: true }); } else { if (r === 'near') app.toast('只差一點點'); await s.add('guess', { parent: id, title: t_, state: r }); } } catch (e) { field.value = t_; text = t_; stage.fail(e); }
    };
    const give = app.run(async () => { if (!await stage.confirm({ title: '看答案？', text: '這一題就結束了。', ok: '看答案' })) return; await s.save(id, { state: 'done', data: { until: null } }, { force: true }); });
    v.draw(() => {
      const it = s.get(id) || it0, hit = hits(app, id).some((g) => g.author === pid()), wait = it.data.secs && !it.data.until && it.state !== 'open', n = it.data.len || 2;
      v.foot(mine_ ? btn('公布答案', give, { block: true }) : hit ? h('p.draw-say', '你猜中了，等其他人。') : h('div.draw-answer', { key: 'a' }, cells(text, Math.max(n, [...text].length > n ? Math.min([...text].length, n + 2) : n), 'live'), h('div.mi-quick', field, iconBtn('arrow-up', '猜這個', send))));
      return [h('div.draw-top', { key: 'top' }, t.el, slips(app, id, mine_ ? { tap: (g) => s.mark(g.id, 'warm', myMark(g, 'warm') ? null : true).catch((e) => stage.fail(e)) } : {})), h('div.draw-stage', { key: 'st' }, T.el, wait ? h('p.draw-note.mid', { key: 'w' }, app.room.nameOf(it.author) + '準備好就開始') : null)];
    });
    v.right(iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [it0.state === 'open' && { icon: 'play', label: '看他怎麼畫的', run: () => openFilm(app, id) }, (app.room.direct || mine_) && { icon: 'eye', label: '不猜了，看答案', run: give }, { icon: 'send', label: '發到聊天', run: () => app.share(s.get(id), '你畫我猜').catch((x) => stage.fail(x)) }].filter(Boolean))));
    v.on(s.on(() => { const it = s.get(id); if (!v.alive || shut) return; if (!it && s.loaded === true) { shut = true; v.close(); return; } if (it && over(app, it)) done(); else v.redraw(); })); v.on(() => { t.stop(); T.close({ snap: false }); }); queueMicrotask(() => T.open().catch((e) => stage.fail(e))); ready().catch(() => {});
  });
}

/** 答案揭曉 */
export function result(app, id) {
  const { store: s } = app;
  return app.page((v) => {
    v.el.classList.add('draw-result'); const it0 = s.get(id); v.title('第 ' + (it0.data.no || 1) + ' 題', { sub: it0.data.cat || null });
    v.draw(() => {
      const it = s.get(id) || it0, w = word(app, id), hit = hits(app, id), wrong = guesses(app, id).filter((g) => g.state !== 'hit' && g.title), next = it === rounds(app, it.data.game).at(-1), own = it.author === pid();
      v.foot(btn('看縮時', () => openFilm(app, id), { icon: 'play' }), next && !(own && app.room.direct) ? btn('換我出題', () => { v.close(); pose(app, it.data.game); }, { kind: 'main' }) : null);
      return [h('div.draw-answered', { key: 'p' }, h('span.pv', face(app, it, { fresh: !it.data.thumb })), w ? cells(w.title, [...w.title].length, 'big') : h('p.draw-say', '答案還沒送到')),
        h('p.draw-say', { key: 's' }, hit.length ? hit.map((g) => app.room.nameOf(g.author)).join('、') + '猜中了' : '沒有人猜中'),
        wrong.length ? h('div.draw-slips.all', { key: 'w' }, wrong.slice(0, 60).map((g) => h('span.slip', { key: g.id }, h('small', { 'data-no-hans': '' }, app.room.nameOf(g.author)), h('b', { 'data-no-hans': '' }, g.title)))) : null];
    });
    if (s.list('word', { parent: id }).some((x) => x.sealed)) setTimeout(() => s.sync().catch(() => {}), 700);
  });
}
