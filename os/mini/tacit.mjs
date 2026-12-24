// 默契問答：挑一疊題目，各自作答，都寫完才一起打開。
//   round 一輪（data.q 題目、data.deck 哪一疊）· answer 一個人對一輪的答案 · ask 自己出的題目（data 就是一題）
// 首頁由上到下：現在該做的一輪 → 六疊題目 → 以前的每一輪（每輪一條「一樣就合起來、不一樣就斷開」的記號）。
import { h, btn, iconBtn, avatar, row, section, list, segmented, field, input, switchRow, empty, time, css } from '../social/kit.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { DECKS, deckOf, draw } from './tacit-bank.mjs';
import { KIND, look, tape, strip, pair, openRound, toneOf } from './tacit-play.mjs';

const rounds = (app) => app.store.list('round', { where: (r) => Array.isArray(r.data.q) && r.data.q.length > 0, sort: (a, b) => b.made - a.made });
const ownDeck = (app) => app.store.list('ask', { where: (x) => x.data.t }).map((x) => ({ k: x.data.k, t: x.data.t, ...(x.data.o ? { o: x.data.o } : {}) }));
const pool = (app, id) => (id === 'own' ? ownDeck(app) : deckOf(id).q);

export default {
  async open(app, item) {
    await css(import.meta.url, './tacit.css');
    app.again = (deck) => prepare(app, deck);   // 結果頁的「再來一輪」
    home(app);
    if (item && app.store.get(item)?.kind === 'round') openRound(app, item);
  },
  brief(app) { const L = rounds(app).map((r) => look(app, r)).find((x) => x.step === 'write' || x.fresh); return L ? (L.step === 'write' ? '有一輪等你作答' : '可以打開了') : null; }
};

// ---------- 首頁 ----------
function home(app) {
  let more = 12;
  app.page((v) => {
    v.title('默契問答', { sub: app.room.title });
    v.right(app.more(() => [!locked(app) && { icon: 'pencil', label: '自己的題目', run: () => own(app) }]));
    v.draw(() => {
      const all = rounds(app).map((r) => look(app, r)), rank = (L) => (L.fresh ? 0 : L.step === 'write' ? 1 : L.step === 'wait' ? 2 : 9);
      const live = all.filter((L) => rank(L) < 9).sort((a, b) => rank(a) - rank(b) || b.r.made - a.r.made), now = live[0], rest = live.slice(1), past = all.filter((L) => L.step === 'open' && !L.fresh), can = !locked(app);
      const used = new Set(rounds(app).flatMap((r) => r.data.q.map((q) => q.t)));
      const deck = (d) => h('button.tc-deck', { key: d.id, class: [d.tone, 'tc-' + d.id], onclick: () => prepare(app, d.id), 'aria-label': d.name }, h('span.pile.tc-back', h('i', d.face)), h('b', d.name), h('small', (n => (n ? n + '／' : ''))(d.q.filter((q) => used.has(q.t)).length) + d.q.length + ' 題'));
      return [
        lockBar(app),
        now ? lead(now) : can ? start(used) : !past.length && h('p.so-wait', { key: 'none' }, '還沒有一起答過'),
        rest.length ? section('還有', { key: 'rest' }, list(rest.map((L) => row({ key: L.r.id, title: deckOf(L.r.data.deck).name + '・' + L.q.length + ' 題', value: L.fresh ? '可以打開' : L.step === 'write' ? '等你寫' : '等對方', onclick: () => openRound(app, L.r.id) })))) : null,
        can && section('挑一疊', { key: 'decks' }, h('div.tc-decks', DECKS.map(deck))),
        can && h('div.so-list', { key: 'own', style: { marginTop: '24px' } }, row({ icon: 'pencil', title: '自己的題目', value: ownDeck(app).length ? ownDeck(app).length + ' 題' : '', onclick: () => own(app) })),
        past.length ? section('玩過的', { key: 'past' }, list(past.slice(0, more).map(old)), past.length > more && btn('看更早的', () => { more += 24; v.redraw(); }, { kind: 'text', block: true })) : null
      ];
    });
    const lead = (L) => {
      const ready = L.fresh, write = L.step === 'write';
      return h('div.tc-now', { key: 'now' }, pair(app, L), h('div.t', h('div', h('h2', deckOf(L.r.data.deck).name), h('p', L.q.length + ' 題・' + time.ago(L.r.made))),
        btn(ready ? '打開' : write ? '作答' : '看看', () => openRound(app, L.r.id), { kind: ready || write ? 'main' : 'soft', class: 'fit' })));
    };
    // 沒有進行中的：直接放一題二選一，點了就帶著這個答案開一輪
    let pick = null;
    const start = (used) => {
      if (!pick || used.has(pick.t)) pick = draw([...deckOf('day').q, ...deckOf('like').q].filter((q) => q.k === 'ab'), 1, rounds(app).reverse().flatMap((r) => r.data.q.map((q) => q.t)), !app.room.direct)[0];   // 剛玩過的那題不要再端出來
      const q = pick; return h('div.tc-now.tc-first', { key: 'first' }, h('small', '各寫各的，再一起打開'), h('h2', q.t), h('div.tc-ab', q.o.map((t, o) => h('button', { key: o, onclick: () => prepare(app, 'mix', q, o) }, t))));
    };
    const old = (L) => { const marks = tape(app, L), n = marks.filter((m) => m.c === 'same').length;
      return h('button.tc-past-row', { key: L.r.id, class: toneOf(L.r), onclick: () => openRound(app, L.r.id) }, h('span', h('b', deckOf(L.r.data.deck).name), h('small', time.date(L.r.made) + (app.room.direct ? (n ? '・' + n + ' 題一樣' : '') : '・' + (L.seen.length + 1) + ' 人'))), strip(marks)); };
  });
}

// ---------- 開一輪 ----------
export function prepare(app, id, first, chosen) {
  if (locked(app)) { app.toast('你們現在不是好友，不能開新的一輪'); return; }
  const deck = deckOf(id), group = !app.room.direct; let n = 7, tell = true, list_ = [];
  const used = () => rounds(app).reverse().flatMap((r) => r.data.q.map((q) => q.t)), deal = () => { list_ = first ? [first, ...draw(pool(app, id).filter((q) => q.t !== first.t), n - 1, used(), group)] : draw(pool(app, id), n, used(), group); };
  deal(); if (!list_.length) return own(app);
  app.push((v) => {
    v.title(deck.name); v.right(iconBtn('shuffle', '全部換掉', () => { deal(); v.redraw(); }));
    // 換一題：同一種題型優先，不和現在的重複
    const swap = (i) => { const now = new Set(list_.map((q) => q.t)), next = draw(pool(app, id).filter((q) => !now.has(q.t)), 1, used(), group)[0]; if (!next) { app.toast('這疊沒有別的題目了'); return; } list_[i] = next; v.redraw(); };
    const start = async () => {
      const p = app.store.add('round', { title: deck.name, data: { deck: id, q: list_ } });
      try { await p; } catch (e) { oops(app)(e); return; }
      if (tell) app.share({ id: p.id }, deck.name + '・' + list_.length + ' 題').catch(() => {});
      if (v.alive) app.stage.pop(v); openRound(app, p.id, first && list_[0] === first ? chosen : null);
    };
    v.foot(btn('開始作答', app.run(start), { kind: 'main' }));
    v.draw(() => [
      pool(app, id).length > 5 && segmented([[5, '5 題'], [7, '7 題'], [10, '10 題']], n, (x) => { n = x; deal(); v.redraw(); }, { name: 'tacit-n', label: '題數' }),   // 自己的題目不到六題：選幾題都一樣，就不放
      h('div.so-list', { key: 'q' }, list_.map((q, i) => h('div.tc-q', { key: q.t }, h('i', String(i + 1)), h('span', q.t, h('small', KIND[q.k])), iconBtn('refresh', '換一題', () => swap(i))))),
      h('div.so-list', { key: 'tell' }, switchRow({ title: '發到聊天', on: tell, onchange: (x) => { tell = x; } }))
    ]);
  });
}

// ---------- 自己的題目 ----------
function own(app) {
  app.page((v) => {
    v.title('自己的題目', { sub: app.room.title });
    v.draw(() => {
      const all = app.store.list('ask', { where: (x) => x.data.t, sort: (a, b) => b.made - a.made }), can = !locked(app);
      v.foot(can && all.length ? [btn('出一題', () => edit(app), { kind: 'soft', icon: 'plus' }), btn('用這疊開始', () => { app.stage.pop(v); prepare(app, 'own'); }, { kind: 'main' })] : null);
      return all.length ? [lockBar(app), h('div.so-list', all.map((x) => row({ key: x.id, title: x.data.t, sub: x.data.o ? x.data.o.join('、') : KIND.text, end: x.author === app.me ? null : avatar(app.room.person(x.author), 24, { plain: true }), onclick: x.author === app.me && can ? () => edit(app, x) : undefined })))]
        : empty({ icon: 'pencil', title: '出一題給對方', action: can && { label: '出一題', onclick: () => edit(app) } });
    });
  });
}
function edit(app, x) {
  const f = { k: x?.data.k || 'ab', t: x?.data.t || '', o: [...(x?.data.o || ['', ''])] }; let bad = '';
  const l = app.stage.sheet({ title: x ? '改這一題' : '出一題', focus: !x && 'input', body: () => [
    segmented(Object.entries(KIND), f.k, (k) => { f.k = k; if (k === 'ab') f.o.length = 2; bad = ''; l.redraw(); }, { name: 'tacit-k', label: '題型' }),
    h('div', { style: { height: '20px' } }),
    field('題目', input({ value: f.t, max: 40, placeholder: '例如：海還是山', label: '題目', oninput: (t) => { f.t = t; } }), { error: bad }),
    f.k !== 'text' && h('div.so-fld', { key: 'o' }, h('div.lb', h('span', '選項')), h('div', { style: { display: 'grid', gap: '10px' } }, f.o.map((t, i) => h('div', { key: i, style: { display: 'flex', alignItems: 'center' } }, input({ value: t, max: 16, placeholder: '選項 ' + (i + 1), label: '選項 ' + (i + 1), oninput: (y) => { f.o[i] = y; } }), f.o.length > 2 && iconBtn('x', '拿掉這個選項', () => { f.o.splice(i, 1); l.redraw(); }))),
      f.k !== 'ab' && f.o.length < 8 && btn('加選項', () => { f.o.push(''); l.redraw(); }, { kind: 'soft', small: true, icon: 'plus' })))
  ], foot: () => [x && btn(null, async () => { l.close(); try { await app.store.drop(x.id); app.toast('刪掉了', { action: { label: '復原', run: () => app.store.restore(x.id).catch((e) => app.stage.fail(e)) } }); } catch (e) { app.stage.fail(e); } }, { icon: 'trash', kind: 'bad', label: '刪除', class: 'fit' }), btn('存下來', app.run(save), { kind: 'main' })] });
  async function save() {
    const t = f.t.replace(/\s+/g, ' ').trim(), o = f.o.map((y) => y.replace(/\s+/g, ' ').trim()).filter(Boolean);
    bad = !t ? '還沒寫題目' : f.k !== 'text' && new Set(o).size < 2 ? '至少要兩個不一樣的選項' : ''; if (bad) { l.redraw(); return; }
    const data = { k: f.k, t, o: f.k === 'text' ? null : [...new Set(o)] };
    try { if (x) await app.store.save(x.id, { data }); else await app.store.add('ask', { title: t, data: data.o ? data : { k: f.k, t } }); l.close(); } catch (e) { oops(app)(e); }
  }
}
