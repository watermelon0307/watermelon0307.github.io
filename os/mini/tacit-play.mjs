// 默契問答的一輪：作答 → 交出去 → 等對方 → 一題一題打開 → 對照。
// round.data.q = [{ k:'ab|pick|text|guess', t:'題目', o?:['選項'] }]，round.data.deck＝哪一疊
// answer.data = { a:[選項的順序或字；null＝跳過], g:[猜對方選的], say:{ 題號:'聊一句' } }
// 沒交出去之前拿不到別人的答案（伺服器擋，這裡看到的只有「寫好了」）；交了就不能改。
// 寫到一半的答案只留在這台裝置（vault 的 kv，鍵 tacit:<我>:<這一輪>），交出去就清掉。
import { h, icon, btn, iconBtn, textBtn, avatar, avatars, name, section, list, row, empty } from '../social/kit.mjs';
import { pid, uid } from '../social/net.mjs';
import { vault, save as keep } from '../social/media.mjs';
import { myMark } from './store.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { deckOf } from './tacit-bank.mjs';

export const KIND = { ab: '二選一', pick: '選一個', text: '短答', guess: '猜對方' };
const ZH = ['零', '一', '兩', '三', '四', '五', '六', '七', '八', '九', '十'];
export const count = (n) => ZH[n] || String(n);
const norm = (t) => String(t).toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');
/** 兩個答案比起來：same 一樣、diff 不一樣、text 各寫各的、skip 有人跳過 */
export const judge = (q, x, y) => (x == null || y == null ? 'skip' : q.k === 'text' ? (norm(x) && norm(x) === norm(y) ? 'same' : 'text') : x === y ? 'same' : 'diff');
export const said = (q, v) => (v == null ? '跳過' : q.k === 'text' ? v : q.o[v] ?? '');
const face = (r) => deckOf(r.data.deck).id;
export const toneOf = (r) => ['tc-' + face(r), deckOf(r.data.deck).tone];

/** 這一輪現在怎麼樣。step：write 等我寫、wait 等別人、open 可以看了、shut 結束了我沒寫 */
export function look(app, r) {
  const all = app.store.list('answer', { parent: r.id }), mine = all.find((a) => a.author === pid()) || null, gone = r.state === 'done';
  const others = all.filter((a) => a !== mine), seen = others.filter((a) => !a.sealed && Array.isArray(a.data.a)), left = app.room.people.filter((p) => !p.me && !all.some((a) => a.author === p.id));
  return { r, q: r.data.q, mine, others, seen, left, step: !mine ? (gone ? 'shut' : 'write') : seen.length ? 'open' : 'wait', fresh: !!mine && seen.length > 0 && !myMark(r, 'open') };
}
/** 每一題的樣子，拿來畫那一條。兩個人＝合起來或分開；一群人＝有多高的比例選一樣的 */
export function tape(app, L) {
  if (!L.mine || !L.seen.length) return L.q.map(() => ({ c: 'skip' }));
  if (app.room.direct) return L.q.map((q, i) => ({ c: judge(q, L.mine.data.a[i], L.seen[0].data.a[i]) }));
  return L.q.map((q, i) => { const p = tally(q, i, [L.mine, ...L.seen]); return p.total < 2 ? { c: 'skip' } : q.k === 'text' && p.top < 2 ? { c: 'text' } : { c: 'part', v: Math.max(.16, p.top / p.total) }; });
}
export const strip = (marks, big) => h('span.tc-tape', { 'aria-hidden': 'true', style: big ? { '--tw': '9px', '--th': '46px', '--tg': '8px' } : null }, marks.map((m) => h('i', { class: m.c, style: m.v ? { '--v': m.v } : null })));
function tally(q, i, all) {
  const by = new Map(); let total = 0;
  for (const a of all) { const v = a.data.a[i]; if (v == null) continue; total++; const k = q.k === 'text' ? norm(v) : v; by.set(k, [...(by.get(k) || []), a]); }
  return { by, total, top: Math.max(0, ...[...by.values()].map((x) => x.length)) };
}
const alike = (L, x, y) => L.q.reduce((n, q, i) => n + (judge(q, x.data.a[i], y.data.a[i]) === 'same' ? 1 : 0), 0);
const right = (L, me, other) => L.q.reduce((n, q, i) => n + (q.k === 'guess' && me.data.g?.[i] != null && me.data.g[i] === other.data.a[i] ? 1 : 0), 0);

/** 一輪的頁面：照現在的狀況給作答、等待或結果 */
export function openRound(app, id, first) {
  const r = app.store.get(id); if (!r?.data.q?.length) { app.toast('這一輪已經不在了'); return; }
  const L = look(app, r);
  if (L.step === 'write') return locked(app) ? app.toast('你們現在不是好友，不能作答') : play(app, r, first);
  if (L.step === 'shut') { app.toast('這一輪已經結束了'); return; }
  if (L.step === 'wait') return waiting(app, id);
  return L.fresh && app.room.direct ? reveal(app, id) : result(app, id);
}

// ---------- 作答 ----------
/** first：首頁那一題點了哪個，帶進來就從第二題開始 */
export function play(app, r, first = null) {
  const q = r.data.q, n = q.length, key = 'tacit:' + uid() + ':' + r.id, other = app.room.direct ? app.room.others[0] : null;
  let a = Array(n).fill(null), g = Array(n).fill(null), i = 0, sent = false, move = 0; if (first != null) { a[0] = first; i = 1; }
  const wrote = (k) => (q[k].k === 'text' ? !!a[k]?.trim() : q[k].k === 'guess' ? a[k] != null && g[k] != null : a[k] != null);
  const missed = () => q.filter((_, k) => !wrote(k)).length, stay = () => vault.set('kv', key, { a, g, i, at: Date.now() });
  app.page((v) => {
    v.inner.classList.add('tc-full'); v.on(() => clearTimeout(move));
    const go = (k) => { clearTimeout(move); i = Math.max(0, Math.min(n, k)); v.body.scrollTop = 0; stay(); v.redraw.now(); };
    // 點完停一下再翻頁：看得到自己選了哪個
    const next = () => { stay(); v.redraw.now(); clearTimeout(move); if (wrote(i)) move = setTimeout(() => go(i + 1), 320); };
    vault.get('kv', key).then((d) => { if (!d || !v.alive || d.a?.length !== n) return; a = d.a; g = d.g || g; i = Math.min(n, d.i || 0); v.redraw(); });
    v.draw(() => {
      const last = i >= n; v.title(deckOf(r.data.deck).name, { sub: last ? '看一遍' : i + 1 + '／' + n }); foot();
      return [h('div.tc-steps', { key: 'steps', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': n, 'aria-valuenow': Math.min(i, n), 'aria-label': '進度' }, q.map((_, k) => h('i', { class: k === i ? 'now' : wrote(k) ? 'on' : k < i || last ? 'miss' : '' }))), last ? check() : ask(q[i], i)];
    });
    const ask = (x, k) => h('div.tc-full', { key: 'q' + k, style: { flex: '1' } },
      h('div.tc-ask', { class: x.k !== 'text' && 'mid' }, x.k === 'guess' && h('small', other ? '選你的，也猜對方的' : '選你的，也猜大家的'), h('h2', x.t)),
      x.k === 'ab' ? h('div.tc-ab', { role: 'radiogroup', 'aria-label': x.t }, x.o.map((t, o) => h('button', { key: o, role: 'radio', 'aria-checked': a[k] === o, onclick: () => { a[k] = o; next(); } }, t)))
        : x.k === 'pick' ? h('div.tc-opts', { role: 'radiogroup', 'aria-label': x.t }, x.o.map((t, o) => h('button.tc-opt', { key: o, role: 'radio', 'aria-checked': a[k] === o, onclick: () => { a[k] = o; next(); } }, h('i', String.fromCharCode(65 + o)), h('span', t))))
          : x.k === 'guess' ? two(x, k) : write(k));
    const two = (x, k) => h('div.tc-two',
      h('div.hd', h('span'), h('b', '我'), h('b.so-clip', other ? name(app.room.nameOf(other.id)) : '大家')),
      x.o.map((t, o) => h('div', { key: o }, h('span', t), h('button', { role: 'radio', 'aria-checked': a[k] === o, 'aria-label': '我選' + t, onclick: () => { a[k] = o; next(); } }, h('span.so-check', icon('check'))),
        h('button.g', { role: 'radio', 'aria-checked': g[k] === o, 'aria-label': '猜' + (other ? '對方' : '大家') + '選' + t, onclick: () => { g[k] = o; next(); } }, h('span.so-check', icon('check'))))));
    const write = (k) => h('div.tc-paper', h('textarea', { key: 'w' + k, rows: 4, maxlength: 200, 'aria-label': q[k].t, placeholder: '寫一句就好', value: a[k] || '', oninput: (e) => { const had = wrote(k); a[k] = e.currentTarget.value; stay(); if (had !== wrote(k)) foot(); } }));
    const check = () => h('div', { key: 'check' }, h('div.tc-ask', h('h2', missed() ? '還有 ' + missed() + ' 題空著' : '都寫好了')),
      h('div.so-list', { style: { margin: '0 var(--pad)' } }, q.map((x, k) => h('div.tc-q', { key: k }, h('i', String(k + 1)), h('button.open', { onclick: () => go(k), 'aria-label': '改第 ' + (k + 1) + ' 題' }, h('small', x.t), wrote(k) ? said(x, a[k]) : h('span', { style: { color: 'var(--ink3)' } }, '跳過'), x.k === 'guess' && wrote(k) && h('small', '猜 ' + (other ? app.room.nameOf(other.id) : '大家') + '：' + x.o[g[k]])), icon('chevron-right', 'chev')))),
      h('p.so-note', { style: { margin: '14px 26px 0' } }, missed() > 2 || missed() === n ? '最多跳過兩題，補完再交。' : '交出去之後不能再改。'));
    const foot = () => {
      if (i >= n) return v.foot(btn('交出去', app.run(send), { kind: 'main', block: true, disabled: missed() > 2 || missed() === n }));
      const ok = wrote(i);
      v.foot(i > 0 && btn(null, () => go(i - 1), { key: 'back', icon: 'arrow-left', label: '上一題', class: 'fit' }), btn(ok ? (i === n - 1 ? '看一遍' : '下一題') : '跳過', () => go(i + 1), { key: 'next', kind: ok ? 'main' : 'text' }));
    };
    const send = async () => {
      const clean = a.map((x, k) => (!wrote(k) ? null : q[k].k === 'text' ? x.trim() : x)), data = { a: clean }; if (q.some((x) => x.k === 'guess')) data.g = q.map((x, k) => (x.k === 'guess' && wrote(k) ? g[k] : null));
      try { await app.store.add('answer', { parent: r.id, data }); } catch (e) { if (e?.code !== 'LINK_ALREADY') { oops(app, v.redraw)(e); return; } }
      sent = true; vault.del('kv', key).catch(() => {}); await app.store.sync().catch(() => {});
      const now = app.store.get(r.id); if (v.alive) app.stage.pop(v); if (now) openRound(app, r.id);
    };
    v.onHide(() => { if (!sent) stay(); });
  });
}

// ---------- 等別人 ----------
/** 一張卡、兩半：誰寫好了（封起來）、誰還沒 */
export function pair(app, L, big) {
  const { room } = app, other = room.direct ? room.others[0] || { id: L.others[0]?.author } : null, done = L.others.map((a) => a.author);
  const half = (key, people, label, ok, st) => (ok ? h('div.tc-half.shut.tc-back', { key, class: toneOf(L.r) }, h('span.lbl', people, h('span.so-clip', label), h('span.st', st)))
    : h('div.tc-half', { key }, people, h('b.so-clip', label), h('span.st', st)));
  const box = [half('me', avatar(room.me, 28, { plain: true }), '我', !!L.mine, L.mine ? '寫好了' : '還沒寫')];
  if (room.direct) box.push(half('you', avatar(room.person(other?.id), 28, { plain: true }), name(room.nameOf(other?.id)), done.length > 0, done.length ? '寫好了' : '還沒寫'));
  else box.push(half('you', done.length ? avatars(done.map((p) => room.person(p)), 28, 4) : icon('users'), done.length ? done.length + ' 人' : '其他人', done.length > 0, done.length ? '寫好了' : '還沒寫'));
  return h('div.tc-pair', { class: big && 'big' }, box);
}
function waiting(app, id) {
  app.page((v) => {
    v.title('默契問答', { sub: app.room.title });
    v.draw(() => {
      const r = app.store.get(id); if (!r) return empty({ icon: 'heart', title: '這一輪已經不在了' });
      const L = look(app, r), ready = L.step === 'open', one = app.room.direct;
      v.foot(locked(app) ? null : ready ? btn('打開', () => { app.stage.pop(v); openRound(app, id); }, { kind: 'main' }) : btn('提醒' + (one ? '對方' : '大家'), app.run(() => app.share(r, '等你作答')), { kind: 'main', icon: 'bell' }));
      return [lockBar(app), h('div.tc-ask', { style: { paddingBottom: '20px' } }, h('h2', ready ? (one ? '兩個人都寫好了' : L.seen.length + 1 + ' 個人寫好了') : one ? '等對方寫完' : '你是第一個寫好的')),
        h('div', { style: { margin: '0 var(--pad)' } }, pair(app, L, true)),
        h('div.so-btns', { style: { margin: '20px var(--pad) 0' } }, btn('看我寫的', () => my(L), { kind: 'text' }))];
    });
  });
  const my = (L) => app.stage.sheet({ title: '我寫的', body: h('div.so-list.flat', L.q.map((x, k) => h('div.tc-q', { key: k, style: { paddingLeft: '24px' } }, h('i', String(k + 1)), h('span', h('small', x.t), said(x, L.mine.data.a[k]))))) });
}

// ---------- 一題一題打開 ----------
function reveal(app, id) {
  let i = 0, on = false;
  const L = look(app, app.store.get(id)), him = L.seen[0], q = L.q, his = app.room.nameOf(him.author);
  app.push((v) => {
    v.inner.classList.add('tc-full');
    const end = () => { app.store.mark(id, 'open', true).catch(() => {}); app.stage.pop(v); result(app, id); };
    v.right(textBtn('全部打開', end));
    const flip = () => { if (on) return; on = true; v.redraw.now(); };
    v.draw(() => {
      const x = q[i], a = L.mine.data.a[i], b = him.data.a[i], j = judge(x, a, b), g = x.k === 'guess';
      v.title(deckOf(L.r.data.deck).name, { sub: i + 1 + '／' + q.length });
      v.foot(on ? [btn('聊一句', () => talk(app, look(app, app.store.get(id)), i), { key: 'say', icon: 'message', kind: 'soft' }), btn(i === q.length - 1 ? '看結果' : '下一題', () => { if (i === q.length - 1) return end(); i++; on = false; v.redraw.now(); }, { key: 'go', kind: 'main' })] : btn('打開', flip, { key: 'go', kind: 'main' }));
      const side = (key, who, text, val, hit, flap) => h('div.tc-side', { key }, h('span.who', who, h('span.so-clip', text)), hit, h('div.a', { 'aria-hidden': key === 'you' && !on ? 'true' : null, class: [val == null && 'none', x.k === 'text' && [...String(val || '')].length > 24 && 'long'], 'data-no-hans': x.k === 'text' ? '' : null }, on && j === 'same' && key === 'me' && h('small', x.k === 'text' ? '你們都寫了' : '你們都選了'), said(x, val)), flap);
      const hit = (mine, real) => (on && g && mine != null && real != null ? h('span.hit', mine === real ? '猜中了' : '猜 ' + x.o[mine]) : null);
      return [h('div.tc-steps', { key: 'steps', 'aria-hidden': 'true' }, q.map((_, k) => h('i', { class: k < i || (k === i && on) ? 'on' : k === i ? 'now' : '' }))),
        h('div.tc-ask', { key: 'ask', style: { padding: '28px 26px 20px' } }, h('h2', { style: { fontSize: '23px' } }, x.t)),
        h('div.tc-open', { key: 'open' + i, class: [toneOf(L.r), on && 'on', on && j], onclick: flip }, side('me', avatar(app.room.me, 24, { plain: true }), '我', a, hit(L.mine.data.g?.[i], b)),
          side('you', avatar(app.room.person(him.author), 24, { plain: true }), name(his), on ? b : a, hit(him.data.g?.[i], a), h('div.flap.tc-back', h('span', '寫好了')))),
        h('p.tc-line', { key: 'line', 'aria-live': 'polite' }, on && j === 'same' ? h('span.so-sr', '你們都選了' + said(x, a)) : '')];
    });
  });
}

// ---------- 聊一句 ----------
async function talk(app, L, i) {
  const old = L.mine.data.say?.[i] || '', t = await app.stage.ask({ title: '聊一句', label: L.q[i].t, value: old, placeholder: '輸入一句話', max: 120, multi: true, ok: '留言' }); if (t == null || t === old) return;
  const say = { ...(app.store.get(L.mine.id)?.data.say || {}) }; if (t) say[i] = t; else delete say[i];
  try { await app.store.save(L.mine.id, { data: { say: Object.keys(say).length ? say : null } }); } catch (e) { app.stage.fail(e); }
}

// ---------- 結果 ----------
export function result(app, id) {
  let sheet = null;
  app.page((v) => {
    v.right(app.more(() => { const r = app.store.get(id); return r ? [{ icon: 'share', label: '分享結果', run: () => share(app, look(app, r)) }, { icon: 'image', label: '存成圖片', run: app.run(() => shot(v, r)) },
      !app.room.direct && app.lead && r.state !== 'done' && { icon: 'check', label: '結束這一輪', run: () => app.store.save(id, { state: 'done' }).catch(oops(app, v.redraw)) },
      (r.author === app.me || app.lead) && !locked(app) && { icon: 'trash', label: '刪除這一輪', bad: true, run: () => drop(app, v, id) }] : []; }));
    v.draw(() => {
      const r = app.store.get(id); if (!r) { v.foot(); return empty({ icon: 'heart', title: '這一輪已經不在了' }); }
      const L = look(app, r); v.title(deckOf(r.data.deck).name, { sub: L.q.length + ' 題' });
      if (!L.seen.length) return waitText(L);
      if (!myMark(r, 'open') && !app.room.direct) queueMicrotask(() => app.store.mark(id, 'open', true).catch(() => {}));
      v.foot(locked(app) ? null : btn('再來一輪', () => { app.stage.pop(v); app.again?.(r.data.deck); }, { kind: 'main' }));
      return [lockBar(app), h('div', { key: 'sum', ref: (el) => { sheet = el; } }, app.room.direct ? both(app, L) : crowd(app, L))];
    });
    const shot = async (view, r) => { const { snap } = await import('../social/snap.mjs'); const blob = await snap(sheet, { scale: 2, bg: true, pad: 20 }); keep(blob, '默契問答-' + deckOf(r.data.deck).name + '.png', 'image/png'); };
  });
}
const waitText = () => empty({ icon: 'hourglass', title: '還沒有人寫完' });
const share = (app, L) => { const n = app.room.direct && L.seen[0] ? alike(L, L.mine, L.seen[0]) : 0; return app.share(L.r, n ? L.q.length + ' 題裡，' + n + ' 題一樣' : deckOf(L.r.data.deck).name + '的結果').catch((e) => app.stage.fail(e)); };
async function drop(app, v, id) {
  if (!await app.stage.confirm({ title: '刪除這一輪？', text: '兩邊的答案會一起刪掉。', ok: '刪除', danger: true })) return;
  try { await app.store.drop(id); if (v.alive) v.close(); app.toast('刪掉了', { action: { label: '復原', run: () => app.store.restore(id).catch((e) => app.stage.fail(e)) } }); } catch (e) { app.stage.fail(e); }
}
const words = (L, x, y) => L.q.flatMap((q, i) => (judge(q, x.data.a[i], y.data.a[i]) === 'same' ? [said(q, x.data.a[i])] : []));
const lines = (app, L, i) => [L.mine, ...L.seen].filter((a) => a.data.say?.[i]).map((a) => { const me = a === L.mine; return h('p.tc-say', { key: a.id, role: me ? 'button' : null, tabindex: me ? 0 : null, onclick: me ? () => talk(app, L, i) : null }, h('b', me ? '我' : name(app.room.nameOf(a.author))), h('span', { 'data-no-hans': '' }, a.data.say[i])); });
const head = (app, L, i) => h('div.qh', h('span', L.q[i].t), !locked(app) && iconBtn('message', '聊一句', () => talk(app, L, i), { key: 'say', on: !!L.mine.data.say?.[i] }));

function both(app, L) {
  const him = L.seen[0], n = alike(L, L.mine, him), got = right(L, L.mine, him), w = words(L, L.mine, him), his = app.room.nameOf(him.author);
  const cell = (q, v, g, real, key) => h('div', { key, class: [q.k === 'text' && 't', v == null && 'none'], 'data-no-hans': q.k === 'text' ? '' : null }, said(q, v), g != null && real != null && h('small', g === real ? '猜中了' : '猜 ' + q.o[g]));
  return [h('div.tc-sum', { class: toneOf(L.r) }, h('small', n ? '你們都選了' : '這次'), h('p', n ? w.map((t, k) => h('span', { key: k, 'data-no-hans': '' }, t)) : '各有各的答案'), strip(tape(app, L), true),
    h('small', { style: { marginTop: '12px' } }, [count(n) + '題一樣', L.q.some((q) => q.k === 'guess') && '你猜中 ' + got + ' 題'].filter(Boolean).join('・'))),
  h('div.tc-led', { class: toneOf(L.r) }, h('div.hd', h('span', avatar(app.room.me, 22, { plain: true }), '我'), h('span', avatar(app.room.person(him.author), 22, { plain: true }), h('span.so-clip', name(his)))),
    L.q.map((q, i) => { const a = L.mine.data.a[i], b = him.data.a[i], same = judge(q, a, b) === 'same'; return h('div.tc-item', { key: i }, head(app, L, i), h('div.tc-cells', same ? h('div', { key: 'one' }, said(q, a), q.k === 'guess' && h('small', '你' + (L.mine.data.g?.[i] === b ? '猜中' : '沒猜中') + '・對方' + (him.data.g?.[i] === a ? '猜中' : '沒猜中'))) : [cell(q, a, L.mine.data.g?.[i], b, 'me'), cell(q, b, him.data.g?.[i], a, 'you')]), lines(app, L, i)); }))];
}

function crowd(app, L) {
  const all = [L.mine, ...L.seen], who = (a) => app.room.person(a.author), near = L.seen.map((a) => [alike(L, L.mine, a), a]).sort((x, y) => y[0] - x[0]);
  let best = [0, null, null]; for (let x = 0; x < all.length; x++) for (let y = x + 1; y < all.length; y++) { const n = alike(L, all[x], all[y]); if (n > best[0]) best = [n, all[x], all[y]]; }
  const label = (a) => (a === L.mine ? '我' : app.room.nameOf(a.author)), small = all.length > 2 && all.length <= 8;
  return [h('div.tc-sum', { class: toneOf(L.r) }, h('small', all.length + ' 個人寫好了' + (L.left.length ? '・還有 ' + L.left.length + ' 人' : '')), h('p', best[1] ? ['最像的是', h('br'), h('span', { 'data-no-hans': '' }, label(best[1]) + ' 和 ' + label(best[2]))] : '每個人都不一樣'), strip(tape(app, L), true)),
    near[0]?.[0] ? section('和你最像', { key: 'near' }, h('div.so-list', near.filter((x) => x[0]).slice(0, 3).map(([n, a]) => row({ key: a.id, person: who(a), title: name(app.room.nameOf(a.author)), value: n + ' 題一樣' })))) : null,
    small && section('誰和誰最像', { key: 'grid' }, h('div.so-card', { style: { padding: '14px' } }, h('div.tc-grid', { style: { '--n': all.length } }, h('span'), all.map((a) => avatar(who(a), 26, { plain: true })), all.map((x) => [avatar(who(x), 26, { plain: true }), all.map((y) => { const n = x === y ? 0 : alike(L, x, y); return x === y ? h('i.no', '') : h('i', { style: { '--v': n / L.q.length }, 'aria-label': label(x) + '和' + label(y) + n + '題一樣' }, String(n)); })])))),
    section('一題一題看', { key: 'all' }, L.q.map((q, i) => { const t = tally(q, i, all), av = (as) => avatars((as || []).map(who), 22, 5);
      return h('div.tc-item', { key: i }, head(app, L, i), h('div.tc-poll', q.k === 'text' ? all.filter((a) => a.data.a[i] != null).map((a) => h('div', { key: a.id, class: a === L.mine && 'mine' }, h('span', { 'data-no-hans': '' }, a.data.a[i]), avatar(who(a), 22, { plain: true })))
        : q.o.map((o, k) => { const as = t.by.get(k); return h('div', { key: k, class: [L.mine.data.a[i] === k && 'mine', !as && 'zero'], style: { '--v': as ? as.length / t.total : 0 } }, h('span', o), av(as)); })), lines(app, L, i)); }))];
}
