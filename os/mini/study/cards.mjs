// 單字卡：一疊一疊用鐵環穿起來的卡片。大家共用同一疊字，什麼時候再看一次是每個人自己的（recall.mjs）。
import { h, svg, icon, btn, iconBtn, avatar, input, area, field, section, segmented, chips, finder, empty, select, copy } from '../../social/kit.mjs';
import { rpc, uuid, prefs } from '../../social/net.mjs';
import { pick, readText } from '../../social/media.mjs';
import { marks, myMark } from '../store.mjs';
import { due, firm, gap, parse, toText, LANGS } from './recall.mjs';
import { drill } from './drill.mjs';

const TONES = ['t0', 't6', 't2', 't1', 't5', 't3', 't4', 't7'], FRESH = 15;
export const fresh = () => prefs.peek('study.fresh', FRESH);
/** 鐵環：從洞裡出來，壓過卡片、繞過左邊，再鑽到卡片後面 */
export const ring = () => svg('svg.study-ring', { viewBox: '0 0 36 36', 'data-so': '', 'aria-hidden': 'true' }, svg('circle.h', { cx: 25, cy: 18.4, r: 4.2 }), ['b', 'a', 'c'].map((k) => svg('path.' + k, { d: k === 'c' ? 'M21.6 10.2A11 11 0 0 0 3.6 14.6' : 'M25 18A11 11 0 1 0 10.4 28.4' })));
/** 每一疊有幾張、我今天要看幾張。一次算完，不要一疊算一次 */
function tally(app) {
  const out = new Map(), now = app.store.now(); for (const w of app.store.list('word')) { const o = out.get(w.parent) || { n: 0, due: 0, neu: 0, firm: 0 }, k = myMark(w, 'know'); o.n++; if (!k) o.neu++; else { if (due(k, now)) o.due++; if (firm(k)) o.firm++; } out.set(w.parent, o); }
  return (id) => { const o = out.get(id) || { n: 0, due: 0, neu: 0, firm: 0 }; return { ...o, today: o.due + Math.min(o.neu, fresh()) }; };
}
const pinned = (x) => !!myMark(x, 'star');
const decks = (app) => app.store.list('deck', { sort: (a, b) => pinned(b) - pinned(a) || b.changed - a.changed });
const words = (app, id) => app.store.list('word', { parent: id });
const count = (o) => (!o.n ? '還沒有卡片' : o.today ? '今天 ' + o.today + ' 張' : '今天看完了');

/** 主頁：一疊一疊排開 */
export function deckTiles(app) {
  const all = decks(app); if (!all.length) return h('div.study-first', { key: 'none' }, h('span.study-pack.t0', { 'aria-hidden': 'true' }, h('i'), h('i'), h('span.top', h('b', 'word')), ring()), h('div', h('p', '把要背的字做成一疊，兩個人都能加、各背各的。'), btn('做一疊', () => newDeck(app), { small: true, icon: 'plus' })));
  const of = tally(app);
  return h('div.study-decks', { key: 'all' }, all.map((x) => { const o = of(x.id); return h('button.study-deck', { key: x.id, onclick: () => openDeck(app, x.id), 'aria-label': x.title + '，' + o.n + ' 張，' + count(o) }, pack(x, o), h('small', { class: o.today > 0 && 'on' }, count(o))); }));
}
const pack = (x, o, big) => h('span.study-pack', { class: [x.data.tone || 't0', big && 'big', o.n > 1 && 'two', o.n > 40 && 'more'], 'aria-hidden': 'true' }, h('i'), h('i'), h('span.top', h('b.so-clip2', { 'data-no-hans': '' }, x.title), h('small', o.n + ' 張')), ring());

export async function newDeck(app, old) {
  const f = { title: old?.title || '', tone: old?.data.tone || TONES[app.store.list('deck').length % TONES.length], a: old?.data.a || '', b: old?.data.b || '' };
  const l = app.stage.sheet({ title: old ? '這一疊' : '做一疊單字卡', focus: !old, body: () => [
    field('名字', input({ value: f.title, placeholder: '例如：日文 N3 動詞', max: 40, oninput: (t) => { f.title = t; }, onenter: () => app.run(save)() })),
    h('div.so-fld', h('div.lb', '封面'), h('div.study-dyes', { role: 'radiogroup', 'aria-label': '封面的顏色' }, TONES.map((t, i) => h('button', { key: t, class: t, role: 'radio', 'aria-checked': f.tone === t, 'aria-label': '第 ' + (i + 1) + ' 種顏色', onclick: () => { f.tone = t; l.redraw(); } })))),
    h('div.study-two', field('正面怎麼唸', select(LANGS, f.a, (t) => { f.a = t; }, { label: '正面怎麼唸' })), field('背面怎麼唸', select(LANGS, f.b, (t) => { f.b = t; }, { label: '背面怎麼唸' })))
  ], foot: () => btn(old ? '儲存' : '做好了', app.run(() => save()), { kind: 'main' }) });
  const save = async () => {
    const title = f.title.replace(/\s+/g, ' ').trim(); if (!title) throw new Error('給這一疊一個名字。'); const data = { tone: f.tone, a: f.a || null, b: f.b || null };
    if (old) { await app.store.save(old.id, { title, data }); l.close(); return; }
    const p = app.store.add('deck', { title, data: Object.fromEntries(Object.entries(data).filter(([, v]) => v)) }); await p; l.close(); openDeck(app, p.id);
  };
}

// ---------- 一疊 ----------
export function openDeck(app, id, word) {
  const s = app.store; if (!s.get(id)) { app.toast('這一疊已經不在了'); return; }
  let q = '', most = 60, only = 'all';
  app.page((v) => {
    v.el.classList.add('study-stack-page');
    const menu = () => { const x = s.get(id); return !x ? [] : [{ icon: 'clipboard', label: '貼上一整批', sub: '試算表、CSV、一行一個都可以', run: () => paste(app, id) }, { icon: 'copy', label: '複製全部', sub: '可以貼到試算表', run: async () => app.toast(await copy(toText(words(app, id))) ? '複製好了' : '沒有複製成功') },
      { icon: 'pin', label: pinned(x) ? '不放在最前面' : '放在最前面', run: () => s.mark(id, 'star', pinned(x) ? null : true).catch((e) => app.stage.fail(e)) }, { icon: 'pencil', label: '名字、封面、怎麼唸', run: () => newDeck(app, x) }, { icon: 'send', label: '這一疊發到聊天', run: () => app.share(x).catch((e) => app.stage.fail(e)) },
      words(app, id).some((w) => myMark(w, 'know')) && { icon: 'rotate', label: '我的進度重來', run: () => again() }, (x.author === app.me || app.lead) && { icon: 'trash', label: '刪掉這一疊', bad: true, run: () => gone(x) }]; };
    const gone = async (x) => { if (!await app.stage.confirm({ title: '刪掉「' + x.title + '」？', text: '裡面的卡片和每個人背到哪了都會一起刪掉。', ok: '刪掉', danger: true })) return; v.close(); try { await s.drop(id); app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(id).catch((e) => app.stage.fail(e)) } }); } catch (e) { app.stage.fail(e); } };
    const again = async () => { if (!await app.stage.confirm({ title: '我的進度重來？', text: '這一疊對你來說都變成新的。別人的進度不會動。', ok: '重來' })) return; const all = words(app, id).filter((w) => myMark(w, 'know')); let n = 0; try { for (const w of all) { await s.mark(w.id, 'know', null); if (++n % 150 === 0) app.toast('還在清，' + n + '／' + all.length); } app.toast('都變成新的了'); } catch (e) { app.stage.fail(e); } };
    v.right(iconBtn('plus', '加一張', () => editWord(app, id)), app.more(menu));
    v.draw(() => {
      const x = s.get(id); if (!x) { v.foot(); return empty({ icon: 'layers', title: '這一疊已經不在了' }); }
      const all = words(app, id), now = s.now(), o = tally(app)(id), key = q.trim().toLowerCase(), mode = prefs.peek('study.mode', 'flip'), back = !!prefs.peek('study.back');
      const shown = all.filter((w) => { const k = myMark(w, 'know'); return (only === 'all' || (only === 'due' ? due(k, now) : only === 'new' ? !k : k && !firm(k) && (k.l || 0) > 0)) && (!key || (w.title + ' ' + w.body + ' ' + (w.data.ex || '')).toLowerCase().includes(key)); });
      v.title(x.title, { sub: all.length + ' 張' });
      if (!all.length) { v.foot(btn('一張一張寫', () => editWord(app, id), { icon: 'pencil' }), btn('貼上一整批', () => paste(app, id), { kind: 'main', icon: 'clipboard' })); return [h('div.study-hero', { key: 'hero' }, pack(x, o, true)), h('p.study-hint', { key: 'hint' }, '從試算表、網頁或筆記複製過來，一行一個就好。左邊是字，右邊是意思。')]; }
      const people = app.room.people.map((p) => { let seen = 0, held = 0; for (const w of all) { const k = marks(w, 'know').find((m) => m.p === p.id)?.v; if (k) { seen++; if (firm(k)) held++; } } return { p, seen, held }; }).filter((r) => r.seen || r.p.me).sort((a, b) => !!b.p.me - !!a.p.me || b.held - a.held);
      v.foot(btn(o.today ? '開始，' + o.today + ' 張' : '提早再看一次', () => drill(app, id, { mode, back, early: !o.today }), { kind: 'main', icon: 'play' }));
      return [
        h('div.study-hero', { key: 'hero' }, pack(x, o, true), h('div.t', h('p', h('b', String(o.due)), '張該再看一次'), h('p', h('b', String(Math.min(o.neu, fresh()))), '張新的'))),
        h('div.study-how', { key: 'how' }, segmented([['flip', '翻面'], ['type', '打字'], ['pick', '選答案']], mode, (m) => { prefs.set('study.mode', m); v.redraw(); }, { label: '怎麼背' }),
          h('button.study-side-btn', { onclick: () => { prefs.set('study.back', back ? null : 1); v.redraw(); }, 'aria-label': back ? '現在先看背面，按一下換成先看正面' : '現在先看正面，按一下換成先看背面' }, icon('repeat', 16), back ? '先看意思' : '先看字')),
        people.length > 0 && section('記得多少', { key: 'who' }, h('div.study-hold', people.map((r) => h('div', { key: r.p.id }, avatar(r.p, 28), h('b.so-clip', { 'data-no-hans': '' }, r.p.me ? '我' : app.room.nameOf(r.p.id)), h('span.bar', { role: 'img', 'aria-label': '記牢 ' + r.held + ' 張，看過 ' + r.seen + ' 張，全部 ' + all.length + ' 張' }, h('i', { style: { width: r.seen / all.length * 100 + '%' } }), h('i.on', { style: { width: r.held / all.length * 100 + '%' } })), h('small', '記牢 ' + r.held + '，看過 ' + r.seen))))),
        h('section.so-sec', { key: 'list' }, h('header.so-h', h('h2', '全部的卡片')), all.length > 12 && finder({ value: q, placeholder: '找一張', oninput: (t) => { q = t; most = 60; v.redraw(); } }),
          all.length > 12 && h('div.study-only', chips([['all', '全部'], ['due', '該再看的'], ['new', '還沒看過'], ['weak', '常忘的']], only, (t) => { only = t; most = 60; v.redraw(); }, { line: true, label: '只看' })),
          shown.length ? h('div.study-words', shown.slice(0, most).map((w) => { const k = myMark(w, 'know'); return h('button', { key: w.id, onclick: () => editWord(app, id, w) }, h('i.dot', { class: !k ? 'new' : firm(k) ? 'firm' : due(k, now) ? 'due' : '', 'aria-label': !k ? '還沒看過' : firm(k) ? '記牢了' : due(k, now) ? '該再看一次' : '下次 ' + gap(k, now) + '後' }), h('b', { 'data-no-hans': '' }, w.title), h('span', { 'data-no-hans': '' }, w.body)); }),
            shown.length > most && btn('再看 ' + Math.min(100, shown.length - most) + ' 張', () => { most += 100; v.redraw(); }, { kind: 'text', block: true, key: 'more' })) : h('p.study-none', '沒有符合的卡片。'))
      ];
    });
  });
  if (word) { const w = s.get(word); if (w) editWord(app, id, w); else app.toast('那張卡片已經不在了'); }
}

// ---------- 一張 ----------
function editWord(app, deck, old) {
  const s = app.store, blank = { t: '', b: '', ex: '' }, key = 'draft:study:' + deck; let f = old ? { t: old.title, b: old.body, ex: old.data.ex || '' } : { ...blank, ...prefs.peek(key) }, n = 0;
  const keep = () => { if (!old) prefs.set(key, f.t || f.b || f.ex ? f : null); };
  const l = app.stage.sheet({ title: old ? '這一張' : '加一張', focus: !old, body: () => [
    field('正面', input({ id: 'study-t', value: f.t, placeholder: '要背的字', max: 120, raw: true, oninput: (t) => { f.t = t; keep(); } })),
    field('背面', area({ value: f.b, placeholder: '意思、讀音', rows: 1, max: 1000, label: '背面', oninput: (t) => { f.b = t; keep(); } })),
    field('例句', area({ value: f.ex, placeholder: '選填', rows: 1, max: 300, label: '例句', oninput: (t) => { f.ex = t; keep(); } })),
    old && myMark(old, 'know') && h('p.so-note', state(myMark(old, 'know'), s.now())), n > 0 && h('p.so-note', { role: 'status' }, '加了 ' + n + ' 張')
  ], foot: () => [old && btn(null, async () => { l.close(); try { await s.drop(old.id); app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(old.id).catch((e) => app.stage.fail(e)) } }); } catch (e) { app.stage.fail(e); } }, { icon: 'trash', kind: 'bad', label: '刪除', class: 'fit' }), btn(old ? '儲存' : '加進去', app.run(() => save()), { kind: 'main' })] });
  const save = async () => {
    const t = f.t.replace(/\s+/g, ' ').trim(), b = f.b.trim(), ex = f.ex.trim(); if (!t || !b) throw new Error(t ? '背面還沒寫。' : '正面還沒寫。');
    if (old) { await s.save(old.id, { title: t, body: b, data: { ex: ex || null } }); l.close(); return; }
    const all = s.list('word', { parent: deck }); f = { ...blank }; keep(); n++;   // 連著加：存好就清空，繼續寫下一張
    s.add('word', { title: t, body: b, parent: deck, pos: s.after(s.list('word')), data: ex ? { ex } : {} }).catch((e) => { n--; if (!f.t && !f.b) { f = { t, b, ex }; keep(); } app.stage.fail(e); l.redraw(); });
    if (all.some((w) => w.title === t)) app.toast('這一疊已經有「' + t + '」，又加了一張'); l.redraw.now?.(); l.body.querySelector('#study-t')?.focus();
  };
}
const state = (k, now) => '看過 ' + k.n + ' 次' + (k.l ? '，忘過 ' + k.l + ' 次' : '') + '。' + (due(k, now) ? '該再看一次了。' : gap(k, now) + '後再看。');

// ---------- 貼上一整批 ----------
function paste(app, deck) {
  const s = app.store, have = new Set(s.list('word', { parent: deck }).map((w) => w.title)); let text = '', r = { words: [], bad: [] }, flip = false, dup = true, busy = 0;
  const pick1 = () => { const seen = new Set(); return r.words.map((w) => (flip ? { t: w.b.slice(0, 120), b: w.t, ex: w.ex } : w)).filter((w) => { const twice = have.has(w.t) || seen.has(w.t); seen.add(w.t); return !dup || !twice; }); };
  const l = app.stage.sheet({ title: '貼上一整批', full: true, focus: true, body: () => {
    const out = pick1(), skip = r.words.length - out.length;
    return [area({ key: 'src', value: text, rows: 6, tall: 200, raw: true, label: '貼在這裡', placeholder: 'apple\t蘋果\n食べる：吃\nwell-known - 有名的', oninput: (t) => { text = t; r = parse(t); l.redraw(); feet(); } }),
      !text.trim() && h('p.so-note', { key: 'how' }, '一行一個。中間用 Tab、逗號、冒號或「 - 」隔開都可以；從試算表整欄複製過來最方便，第三欄會變成例句。'),
      r.words.length > 0 && h('div.study-paste', { key: 'see' }, h('header', h('b', '看懂 ' + out.length + ' 張'), h('button', { onclick: () => { flip = !flip; l.redraw(); feet(); } }, icon('repeat', 15), '正反面對調')),
        h('div.rows', out.slice(0, 6).map((w, i) => h('div', { key: i }, h('b', { 'data-no-hans': '' }, w.t), h('span', { 'data-no-hans': '' }, w.b + (w.ex ? '　' + w.ex : ''))))), out.length > 6 && h('small', '還有 ' + (out.length - 6) + ' 張'),
        skip > 0 && dup && h('button.note', { onclick: () => { dup = false; l.redraw(); feet(); } }, skip + ' 張已經有了，先略過。還是要放進來'), r.bad.length > 0 && h('p.bad', r.bad.length + ' 行看不出意思在哪裡：' + r.bad.slice(0, 3).join('、') + (r.bad.length > 3 ? '…' : '')))];
  } });
  const feet = () => { const n = pick1().length; l.foot(btn('選檔案', app.run(async () => { const [f] = await pick({ accept: '.csv,.tsv,.txt,text/plain,text/csv' }); if (!f) return; if (f.size > 3e6) throw new Error('檔案太大了，分成幾個再放。'); text = await readText(f); r = parse(text); l.redraw(); feet(); }), { icon: 'file-text', class: 'fit' }), btn(busy ? '放了 ' + busy + ' 張' : n ? '放進去，' + n + ' 張' : '放進去', app.run(go), { kind: 'main', disabled: !n })); };
  const go = async () => {
    const out = pick1().map((w) => ({ id: uuid(), ...w })); busy = 0;
    for (let i = 0; i < out.length; i += 300) { const part = out.slice(i, i + 300); await rpc('study_words', { p_deck: deck, p_words: part }); busy = i + part.length; feet(); }
    await s.sync(); l.close(); app.toast('放好了，' + out.length + ' 張');
  };
  feet();
}
