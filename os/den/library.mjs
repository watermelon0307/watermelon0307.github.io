// 我的坑單：一座自己的小圖書館。最上面是正在看的（按一下多一集），再來是清單，底下是書架、目錄、年份三種看法。
// 別人的坑單也在這裡（openLibrary({ user })）：先看兩個人都看過什麼，再逛他的架上。
import { h, icon, btn, iconBtn, chips, list, row, empty, broken, css, nameOf, avatar, time } from '../social/kit.mjs';
import { rpc, me, prefs, uuid, maybe, watch } from '../social/net.mjs';
import { save } from '../social/media.mjs';
import { pickAudience, audienceText, audienceIcon } from '../social/audience.mjs';
import { go } from '../social/go.mjs';
import * as store from './lib/store.mjs';
import { STATES, stateName, kindName, statusText, today, stars, unitName, unitOf, num, countable } from './lib/base.mjs';
import { BLANK, narrowed, match, sort, SORTS, counts, kindCounts, tagCounts, byLetter, letterName } from './lib/query.mjs';
import { cover } from './lib/cover.mjs';
import { listCover } from './lib/listcover.mjs';
import { windowed } from './lib/win.mjs';
import { tally, hold, addTo, score, mark, whose } from './lib/bits.mjs';
import { openForm, tagBox } from './lib/form.mjs';
import { parse, settle } from './lib/parse.mjs';
import { shelfLines, indexLines, yearLines, words, under } from './lib/shelf.mjs';

const FACE = [['shelf', '書架'], ['index', '目錄'], ['years', '年份']], DESK = 12;
export async function openLibrary(stage, params) {
  await css(import.meta.url, './library.css'); const user = params?.user; if (user && user !== me()?.id) return openShelf(stage, user, params);
  return stage.push((v) => {
    const view = { face: 'shelf', sort: 'moved', ...prefs.peek('library.view', {}) }, f = { ...BLANK, state: params?.state || '', tags: params?.tag ? [params.tag] : [] }; let lists = null, picked = null, desk = [], moving = null, old = null;
    const cols = () => (v.body.clientWidth >= 700 ? 6 : 3), win = windowed(v.body, { height: { shelf: 212, head: 58, line: 44, letter: 44, year: 300 }, onwidth: () => v.alive && v.redraw() }); v.on(win.stop);
    const remember = () => prefs.set('library.view', { face: view.face, sort: view.sort });
    const retry = () => store.boot().catch(() => {}), readLists = () => maybe(rpc('lists'), { lists: [] }).then((r) => { lists = r.lists; if (v.alive) v.redraw(); }, () => {});
    v.el.classList.add('dl-wide');

    /* ---------- 上面：正在看的 ---------- */
    const desktop = (works) => {
      const now = works.filter((w) => w.state === 'doing'), ids = now.map((w) => w.id); desk = [...desk.filter((id) => ids.includes(id)), ...ids.filter((id) => !desk.includes(id))];   // 按了加一不換位置：手指底下的那本不會跑掉
      if (!desk.length) return null; const pile = desk.slice(0, DESK).map((id) => now.find((w) => w.id === id)), one = pile.length === 1;
      return h('section.dl-desk', { key: 'desk', class: one && 'one', 'aria-label': '正在看的' }, pile.map((w) => h('article', { key: w.id }, h('button.dl-desk-cv', { 'aria-label': w.title, ...hold((el) => workMenu(el, w), () => go(stage, 'work', { id: w.id })) }, cover(w)), h('div', { key: 'x' }, h('button.dl-desk-t', { onclick: () => go(stage, 'work', { id: w.id }), tabindex: '-1', 'aria-hidden': 'true' }, h('b.so-clip2', w.title), one && h('small', [kindName(w.kind), w.creator].filter(Boolean).join('　'))), tally(stage, w)))));
    };
    const listRow = () => (lists?.length || lists) && h('section.dl-lists', { key: 'lists' }, h('header.dl-h', h('h2', '清單'), h('button', { onclick: newList }, icon('plus', 17), '新的一張')), lists.length ? listsOf(stage, lists) : h('button.dl-lists-0', { onclick: newList }, h('span', '把推薦的排成一張'), h('small', '入坑指南、今年必看、哭過的十部')));
    const newList = stage.run(async () => { const title = await stage.ask({ title: '清單的名字', max: 40, placeholder: '入坑指南', allowEmpty: false, ok: '建立' }); if (!title) return; const id = uuid(); await rpc('list_save', { p_id: id, p_list: { title, ink: Math.floor(Math.random() * 18), items: [] } }); go(stage, 'list', { id }); });

    /* ---------- 中間：三種看法、狀態、篩選 ---------- */
    const tools = (works, n) => { const c = counts(works), extra = narrowed(f);
      return h('div.dl-tools', { key: 'tools' }, h('div.dl-faces', { role: 'tablist', 'aria-label': '怎麼看' }, FACE.map(([k, label]) => h('button', { key: k, role: 'tab', 'aria-selected': view.face === k, onclick: () => { view.face = k; if (k === 'index' && view.sort === 'moved') view.sort = 'title'; if (k === 'shelf' && view.sort === 'title') view.sort = 'moved'; remember(); v.redraw(); } }, label)), h('button.dl-filter', { key: 'filter', class: extra && 'on', 'aria-label': '篩選與排序' + (extra ? '，用了 ' + extra + ' 項' : ''), onclick: filterSheet }, icon('sliders', 20), extra ? h('i', extra) : null)),
        view.face !== 'years' && words([['', '全部', c['']], ...STATES.filter(([k]) => c[k] || k === f.state).map(([k, t]) => [k, t, c[k]])], f.state, (k) => { f.state = k; v.redraw(); }, '狀態'),
        extra ? h('p.dl-hits', { key: 'hits' }, '符合的 ' + n + ' 部', h('button', { onclick: () => { Object.assign(f, { kinds: [], tags: [], stars: 0, only: '' }); v.redraw(); } }, '清除篩選')) : null); };
    const filterSheet = () => { const works = store.all(), tags = tagCounts(works).slice(0, 40), kinds = kindCounts(works), draw = () => { s.redraw(); foot(); v.redraw(); }, set = (k) => (x) => { f[k] = x; draw(); };
      const s = stage.sheet({ title: '篩選與排序', body: () => [h('p.dl-lab', '排序'), chips(SORTS, view.sort, (x) => { view.sort = x; remember(); draw(); }, { label: '排序' }), kinds.length > 1 && [h('p.dl-lab', '分類'), chips(kinds.map(([k, t, n]) => [k, t + ' ' + n]), f.kinds, set('kinds'), { multi: true, label: '分類' })], h('p.dl-lab', '評分'), chips([[0, '都可以'], [8, '四顆星以上'], [9, '四顆半以上'], [10, '滿分']], f.stars, set('stars'), { label: '評分' }), tags.length ? [h('p.dl-lab', '標籤'), chips(tags.map(([t, n]) => [t, t + ' ' + n]), f.tags, set('tags'), { multi: true, label: '標籤' })] : null, h('p.dl-lab', '只看'), chips([['again', '重看過的'], ['unrated', '還沒評分'], ['private', '只有自己看得到的']], f.only, (x) => set('only')(x || ''), { off: true, label: '只看' })] });
      const foot = () => { const n = match(works, f).length; s.foot(btn(n ? '看這 ' + n + ' 部' : '沒有符合的', () => s.close(), { kind: 'main' })); }; foot(); };

    /* ---------- 一部作品的長按選單、一次改很多部 ---------- */
    const workMenu = (el, w) => stage.menu(el, [{ icon: 'square-check', label: '選取', run: () => { picked = new Set([w.id]); choosing(); } }, { icon: 'list', label: '放進清單', run: () => addTo(stage, [w.id]) }, { icon: w.private ? 'eye' : 'lock', label: w.private ? '讓別人也看得到' : '只有自己看得到', run: () => { store.change(w.id, { private: !w.private }, 0); stage.toast(w.private ? '看得到坑單的人也看得到它了' : '只有你看得到了'); } }, '-', { icon: 'trash', label: '刪掉', bad: true, run: () => remove([w.id]) }]);
    const remove = async (ids) => { try { const p = store.drop(ids); stage.toast(ids.length > 1 ? '刪掉 ' + ids.length + ' 部了' : '刪掉了', { action: { label: '復原', run: stage.run(() => store.undrop(ids)) } }); await p; } catch (e) { stage.fail(e); } };
    const tap = (w) => { if (picked) { if (picked.has(w.id)) picked.delete(w.id); else picked.add(w.id); choosing(); } else go(stage, 'work', { id: w.id }); };
    const cell = { tap, held: (el, w) => (picked ? tap(w) : workMenu(el, w)), get picked() { return picked; } };
    const choosing = () => { v.guard(picked && (() => { picked = null; choosing(); return false; })); bar(); foot(); v.redraw(); };   // 選到一半按返回：先結束選取
    const each = (patch, text) => { const ids = [...picked], was = ids.map((id) => [id, store.get(id)]).filter((x) => x[1]).map(([id, w]) => [id, Object.fromEntries(Object.keys(patch(w)).map((k) => [k, w[k] ?? null]))]); for (const id of ids) { const w = store.get(id); if (w) store.change(id, patch(w), 120); } picked = null; choosing(); stage.toast(text(ids.length), { action: { label: '復原', run: () => { for (const [id, x] of was) store.change(id, x, 120); } } }); };
    const actions = () => { const n = picked.size, none = !n, act = (glyph, label, run) => h('button', { key: label, disabled: none, onclick: run }, icon(glyph, 21), h('span', label));
      return h('div.dl-acts', { key: 'acts' }, act('circle-check', '狀態', stage.run(async () => { const to = await stage.choose({ title: n + ' 部移到', items: STATES.map(([k, t]) => ({ id: k, title: t })) }); if (to) each((w) => ({ state: to, ...(to === 'done' && w.total ? { progress: w.total } : {}) }), (c) => c + ' 部移到' + stateName(to)); })), act('tag', '標籤', stage.run(async () => { let tags = []; const known = tagCounts(store.all()).map(([t]) => t), s = stage.sheet({ title: '加標籤', body: () => h('div.so-fld', tagBox(tags, (t) => { tags = t; s.redraw(); }, { known })), foot: () => [btn('加到 ' + n + ' 部', () => { const i = s.body.querySelector('input'); if (i?.value.trim() && !tags.includes(i.value.trim())) tags = [...tags, i.value.trim().slice(0, 16)]; s.close(tags); }, { kind: 'main' })] }); const got = await s.done; if (got?.length) each((w) => ({ tags: [...new Set([...(w.tags || []), ...got])].slice(0, 12) }), (c) => c + ' 部加上標籤了'); })),
        act('list', '清單', stage.run(async () => { await addTo(stage, [...picked]); picked = null; choosing(); })), act('lock', '不公開', () => each(() => ({ private: true }), (c) => c + ' 部只有你看得到了')), act('trash', '刪掉', stage.run(async () => { const ids = [...picked]; if (ids.length > 5 && !(await stage.confirm({ title: '刪掉 ' + ids.length + ' 部？', text: '進度和日記會一起刪掉。三十天內可以復原。', ok: '刪掉', danger: true }))) return; picked = null; choosing(); remove(ids); }))); };

    /* ---------- 底下：找，也是記 ---------- */
    let typed = null;
    /** 「芙莉蓮 13」單獨看猜不出 13 是集數還是續集；坑單裡真的有《芙莉蓮》，就是集數 */
    const reading = (q) => { const row = parse(q)[0] || null; if (!row || row.progress || !/\s\d{1,4}$/.test(row.title) || store.find(row)[0]) return row; const now = parse(q, { state: 'doing' })[0], had = now?.progress && (store.find(now)[0] || match(store.all(), { q: now.title })[0]); return had && countable(had) ? { ...now, state: '' } : row; };
    const quick = () => {   // 打「芙莉蓮 13」＝把手上那部改到第 13 集；沒有的就是新的一部
      const q = f.q.trim(); if (!q) return null; if (typed?.q !== q) typed = { q, row: reading(q) }; const r = typed.row, title = r?.title || q, near = r ? store.find(r)[0] || (title.length > 1 && match(store.all(), { q: title })[0]) || null : null;
      if (near) { const set = {}; if (r.progress && r.progress !== near.progress) set.progress = near.total ? Math.min(near.total, r.progress) : r.progress; if (r.total && r.total !== near.total) set.total = r.total; if (r.rating && r.rating !== near.rating) set.rating = r.rating; if (r.state && r.state !== near.state && (r.state !== 'doing' || !['done'].includes(near.state))) set.state = r.state; else if (set.progress && near.state === 'want') set.state = 'doing';
        if (Object.keys(set).length && near.title !== q) return h('button.dl-quick', { key: 'quick', onclick: () => { const was = Object.fromEntries(Object.keys(set).map((k) => [k, near[k] ?? null])); store.change(near.id, set, 0); clear(); stage.toast('記下了', { action: { label: '復原', run: () => store.change(near.id, was, 0) } }); } }, cover(near, { size: 34 }), h('span', h('b.so-clip', near.title), h('small', '改成' + [set.state && stateName(set.state, near.kind), set.progress && mark(set.progress, near), set.rating && stars(set.rating) + ' 顆星', set.total && '共 ' + num(set.total) + ' ' + unitName(near)].filter(Boolean).join('、'))), icon('check', 20)); }
      if (store.find({ title })[0]) return null; const w = settle({ ...(r || { title }) }, { kind: r?.kind || prefs.peek('library.kind', 'anime'), state: r?.progress ? 'doing' : 'want' });
      return h('button.dl-quick', { key: 'quick', onclick: () => { clear(); openForm(stage, { seed: { title: w.title, alt: w.alt || '', kind: w.kind, state: w.state, progress: w.progress || 0, total: w.total || '', unit: w.unit || unitOf(w.kind), rating: w.rating || null, year: w.year || '', creator: w.creator || '', tags: w.tags || [] } })?.done.then((id) => { if (id) landed(id); }); } }, cover(w, { size: 34 }), h('span', h('b.so-clip', '記下《' + w.title + '》'), h('small', kindName(w.kind) + '，' + statusText(w))), icon('plus', 20)); };
    const clear = () => { f.q = ''; const i = v.el.querySelector('.dl-omni input'); if (i) { i.value = ''; i.blur(); } foot(); v.redraw(); };
    const landed = (id) => { const w = store.get(id); if (w) stage.toast('放進' + stateName(w.state, w.kind) + '了', { action: { label: '打開', run: () => go(stage, 'work', { id }) } }); };
    const omni = () => h('div.dl-omni', { key: 'omni' }, icon('search', 19), h('input', { type: 'search', value: f.q, placeholder: '找作品，或記一部新的', 'aria-label': '找作品，或記一部新的', enterkeyhint: 'search', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', oninput: (e) => { f.q = e.currentTarget.value; foot(); v.redraw(); }, onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.currentTarget.blur(); } if (e.key === 'Escape') { e.stopPropagation(); clear(); } }, onpaste: (e) => { const t = e.clipboardData?.getData('text/plain') || ''; if (/\S\s*\n\s*\S/.test(t)) { e.preventDefault(); go(stage, 'recognise', { text: t }); } } }),
      f.q ? h('button.so-ib', { key: 'x', 'aria-label': '清除', onclick: clear }, icon('circle-x', 19)) : h('button.so-ib', { key: 'scan', 'aria-label': '貼上清單、截圖或檔案', onclick: () => go(stage, 'recognise') }, icon('scan-line', 21)));
    const foot = () => { if (!store.state().ready || (!store.all().length && !f.q)) v.foot(); else v.foot(picked ? actions() : omni()); };

    /* ---------- 頂列 ---------- */
    const menu = (e) => stage.menu(e.currentTarget, [{ icon: 'plus', label: '記一部新的', run: () => openForm(stage)?.done.then((id) => id && landed(id)) }, { icon: 'scan-line', label: '辨識成坑單', sub: '貼上文字、截圖、檔案', run: () => go(stage, 'recognise') }, store.all().length && { icon: 'square-check', label: '選取', run: () => { picked = new Set(); choosing(); } }, '-', { icon: audienceIcon(store.state().shelf), label: '誰看得到', sub: audienceText(store.state().shelf), run: stage.run(async () => { const r = await pickAudience(stage, { title: '誰看得到我的坑單', value: store.state().shelf, sub: { me: '清單和名片還是可以單獨分享' } }); if (r) { await store.setShelf(r); stage.toast('改好了'); } }) }, { icon: 'scroll', label: '興趣檔案', run: () => go(stage, 'archive') }, { icon: 'history', label: '最近的匯入', run: batches }, store.all().length && { icon: 'download', label: '匯出', run: exporting }]);
    const batches = stage.run(async () => { const r = await rpc('work_batches'); const s = stage.sheet({ title: '最近的匯入', body: () => (r.batches.length ? h('div.so-list.flat', r.batches.map((b) => row({ key: b.id, title: (b.source || '一次加很多') + '，' + (b.n + (b.back || 0)) + ' 部', sub: time.at(b.at), end: btn('復原', stage.run(async () => { if (!(await stage.confirm({ title: '拿掉這次加的 ' + b.n + ' 部？', text: b.back ? '另外 ' + b.back + ' 部改回匯入前的樣子。' : '', ok: '復原', danger: true }))) return; const x = await store.undoMany(b.id); s.close(); stage.toast('拿掉 ' + x.gone + ' 部' + (x.back ? '，改回 ' + x.back + ' 部' : '') + '了'); }), { small: true }) }))) : empty({ small: true, icon: 'history', title: '還沒有匯入過' })) }); });
    const exporting = stage.run(async () => { const how = await stage.choose({ title: '匯出坑單', items: [{ id: 'json', icon: 'file-text', title: '完整備份', sub: '之後可以原樣加回來' }, { id: 'csv', icon: 'table', title: '試算表', sub: 'CSV，Excel 和 Numbers 都打得開' }] }); if (!how) return; const works = store.all(), day = today();
      if (how === 'json') { await save(JSON.stringify({ warmth: 'library', at: new Date().toISOString(), works: works.map(({ rev, moved, notes, cover: _, ...w }) => w) }, null, 1), '坑單 ' + day + '.json', 'application/json'); return; }
      const q = (x) => { const t = String(x ?? ''); return /[",\n]/.test(t) || /^[=+\-@]/.test(t) ? '"' + (/^[=+\-@]/.test(t) ? "'" : '') + t.replace(/"/g, '""') + '"' : t; }, head = ['名稱', '別名', '分類', '年份', '作者', '狀態', '進度', '總數', '單位', '評分', '開始', '看完', '重看', '標籤', '短評'];
      await save('\ufeff' + [head, ...works.map((w) => [w.title, w.alt, kindName(w.kind), w.year, w.creator, stateName(w.state), w.progress || '', w.total, unitName(w), stars(w.rating), w.started, w.finished, w.again, (w.tags || []).join('、'), w.say])].map((r) => r.map(q).join(',')).join('\r\n'), '坑單 ' + day + '.csv', 'text/csv'); });
    const bar = () => { if (picked) { v.title(picked.size ? '選了 ' + picked.size + ' 部' : '點作品來選'); v.right(h('button.so-tb', { onclick: () => { picked = null; choosing(); } }, '完成')); return; } const n = store.all().length; v.title('我的坑單', { sub: n ? n + ' 部' : '' }); v.right(iconBtn('more', '更多', menu)); };

    /* ---------- 空的 ---------- */
    const blank = () => h('div.dl-blank', { key: 'blank' }, h('div.dl-blank-cv', { 'aria-hidden': 'true' }, [['想看', 'novel', 8, 2], ['在看', 'anime', 4, 0], ['看完', 'film', 13, 1]].map(([t, kind, style, tone]) => h('span', { key: t }, cover({ title: t, kind, art: 1 + style + tone * 32 })))),
      h('h2', '從正在看的那一部開始'), h('p', '記下看到第幾集，之後按一下就好。'), btn('記一部', () => openForm(stage)?.done.then((id) => id && landed(id)), { kind: 'main' }),
      list(row({ icon: 'clipboard', tone: 't0', title: '貼上寫好的清單', sub: '備忘錄、訊息、試算表都可以', onclick: () => go(stage, 'recognise') }), row({ icon: 'file-text', tone: 't2', title: '從別的網站搬來', sub: 'MyAnimeList、Bangumi、豆瓣、Netflix…', onclick: () => go(stage, 'recognise', { from: 'file' }) }), old && row({ icon: 'archive', tone: 't4', title: '搬舊的次元小窩', sub: old.length + ' 部作品，舊的會留著', onclick: () => go(stage, 'recognise', { rows: old, source: '舊的次元小窩' }) })));
    const ghosts = () => h('div.dl-ghost', { key: 'ghost', 'aria-hidden': 'true' }, h('div', [0, 1, 2].map((i) => h('i', { key: i }))), h('div.g', Array.from({ length: 6 }, (_, i) => h('i', { key: i }))));

    /* ---------- 整頁 ---------- */
    v.draw(() => {
      const st = store.state(), works = store.all(); bar(); if (!st.ready) return st.error ? broken(st.error, retry) : ghosts(); if (!works.length && !f.q) return blank();
      const hits = match(works, f), looking = !!f.q.trim(), sorted = view.face === 'years' ? hits : sort(hits, view.sort), n = cols();
      const lines = view.face === 'years' && !looking ? yearLines(hits, { ...cell, open: yearSheet }) : view.face === 'index' ? indexLines(sorted, view.sort, cell) : shelfLines(sorted, { cols: n, cell, grouped: !f.state && !looking && !narrowed(f), all: (s) => { f.state = s; v.redraw(); requestAnimationFrame(() => v.inner.querySelector('.dl-tools')?.scrollIntoView({ block: 'start' })); }, desk: DESK });
      return [!looking && !picked && old && !prefs.peek('library.oldhome') ? h('div.dl-old', { key: 'old' }, h('span', '舊的次元小窩裡有 ' + old.length + ' 部作品'), btn('搬過來', () => go(stage, 'recognise', { rows: old, source: '舊的次元小窩' }), { small: true, kind: 'soft' }), iconBtn('x', '不用了', () => { prefs.set('library.oldhome', 1); v.redraw(); })) : null,
        looking || picked ? null : [desktop(works), listRow()], looking ? h('div.dl-found', { key: 'found' }, quick()) : tools(works, hits.length), view.face === 'index' && !looking && view.sort === 'title' && hits.length > 60 ? rail(byLetter(sorted).map(([l]) => l), (l) => win.to('l' + l, 8)) : null,
        lines.length ? win.set(lines) : h('p.dl-none', { key: 'none' }, looking ? '坑單裡沒有「' + f.q.trim() + '」' : view.face === 'years' ? '看完的作品寫上日期，就會排在這裡' : '這裡還沒有作品')];
    });
    const yearSheet = (title, months, at) => { const some = months.map((m, i) => [i, m]).filter(([, m]) => m.length).sort((a, b) => (a[0] || 99) - (b[0] || 99)), s = stage.sheet({ title, full: true, body: () => some.map(([i, m]) => h('section.dl-month', { key: i, data: { m: i } }, months.length > 1 && h('h3', i ? i + ' 月' : '不記得月份', h('sup', m.length)), h('div', m.map((w) => h('button', { key: w.id, onclick: () => { s.close(); go(stage, 'work', { id: w.id }); } }, cover(w), h('b.so-clip2', w.title), score(w.rating)))))) }); const near = at && some.map(([i]) => i).filter((i) => i && i <= at).at(-1); if (near) requestAnimationFrame(() => { const x = s.body.querySelector(`[data-m="${near}"]`); if (x) s.body.scrollTop = x.offsetTop - 8; }); };
    store.use(v, () => { v.redraw(); foot(); }, (e) => stage.fail(e)).then(() => { if (v.alive) { foot(); v.redraw(); } }, () => v.alive && v.redraw()); v.on(watch(['home'], readLists, { first: true, poll: 60000 }).stop); v.onShow(() => { readLists(); foot(); }); foot();
    import('./lib/anima.mjs').then((m) => m.oldWorks()).then(async (r) => { if (!v.alive) return; await store.boot().catch(() => {}); const left = (r || []).filter((x) => !store.find(x).length); if (left.length && v.alive) { old = left; v.redraw(); } }).catch(() => {});
  });
}
/** 一排清單的封面；只有一張的時候旁邊寫上前言 */
const listsOf = (stage, lists) => h('div.dl-lists-x', { class: lists.length === 1 && 'one' }, lists.map((l) => h('button', { key: l.id, onclick: () => go(stage, 'list', { id: l.id }), 'aria-label': l.title + '，' + l.n + ' 部' }, listCover(l), lists.length === 1 && h('span', { 'data-no-hans': '' }, l.intro ? h('span.so-clip3', l.intro) : null, h('small', l.n + ' 部')))));
/** 右邊那條字頭：按住滑動，跳到那一組 */
function rail(letters, jump) {
  const pick = (el, e) => { const r = el.getBoundingClientRect(), i = Math.max(0, Math.min(letters.length - 1, Math.floor(((e.clientY - r.top) / r.height) * letters.length))); if (el.__at !== i) { el.__at = i; jump(letters[i]); } };
  return h('div.dl-rail', { key: 'rail' }, h('div', { role: 'slider', tabindex: '0', 'aria-label': '跳到字頭', 'aria-valuemin': 1, 'aria-valuemax': letters.length, 'aria-valuenow': 1, 'aria-valuetext': letterName(letters[0]), onpointerdown: (e) => { const el = e.currentTarget; el.__at = -1; try { el.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } el.__on = true; pick(el, e); }, onpointermove: (e) => { if (e.currentTarget.__on) pick(e.currentTarget, e); }, onpointerup: (e) => { e.currentTarget.__on = false; }, onpointercancel: (e) => { e.currentTarget.__on = false; }, onkeydown: (e) => { const el = e.currentTarget, d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); el.__at = Math.max(0, Math.min(letters.length - 1, (el.__at || 0) + d)); jump(letters[el.__at]); } } }, letters.map((l) => h('span', { key: l }, l === 'あ' ? 'あ' : l === '0' ? '#' : l === '他' ? '…' : l))));
}

/* ---------- 朋友的坑單 ---------- */
/** 兩個人都在看的同一部：一條線上兩個人各站在哪一集 */
export function race(x, person, onclick) {
  const a = +x.mine.progress || 0, b = +x.theirs.progress || 0, top = Math.max(+x.mine.total || 0, +x.theirs.total || 0, a, b) || 1, at = (n) => Math.max(0.03, Math.min(0.97, n / top)), same = Math.abs(at(a) - at(b)) < 0.055;
  return h('button.dl-race', { key: x.key, onclick, 'aria-label': `《${x.title}》你${mark(a, x.mine)}，${nameOf(person)}${mark(b, x.theirs)}` }, cover({ title: x.title, kind: x.kind, ...x.mine }, { size: 40 }), h('span.x', h('b.so-clip', x.title), h('span.t', h('i.me', { style: { '--at': at(a) - (same && a <= b ? 0.028 : 0) + (same && a > b ? 0.028 : 0) } }, avatar(me(), 28, { plain: true })), h('i', { style: { '--at': at(b) + (same && a <= b ? 0.028 : 0) - (same && a > b ? 0.028 : 0) } }, avatar(person, 28, { plain: true })))), h('small', a === b ? '同一' + unitName(x.mine) : (a > b ? '你多 ' : '你少 ') + num(Math.abs(a - b)) + ' ' + unitName(x.mine)));
}
async function openShelf(stage, user, params) {
  return stage.push((v) => {
    let person = params?.person || { id: user }, works = [], lists = [], next = null, both = null, file = false, error = null, got = false, state = '', busy = false; const win = windowed(v.body, { height: { shelf: 212 }, onwidth: () => v.alive && v.redraw() }); v.on(win.stop); v.el.classList.add('dl-wide');
    const load = async (more) => { if (busy) return; busy = true; error = null; try { const r = await rpc('library', { p_user: user, p_before: more ? next : null }); if (!v.alive) return; person = r.person ? { ...person, ...r.person } : person; works = more ? [...works, ...r.works.filter((w) => !works.some((x) => x.id === w.id))] : r.works; next = r.next; if (!more) { lists = r.lists; file = !!r.archive; } got = true; } catch (e) { if (!more) error = e; else stage.fail(e); } finally { busy = false; if (v.alive) v.redraw(); } };
    const cell = { tap: (w) => go(stage, 'work', { id: w.id, person }), sub: under };
    v.draw(() => {
      v.title(h('span', whose(person, '的坑單'))); v.right(file && iconBtn('scroll', nameOf(person) + '的興趣檔案', () => go(stage, 'archive', { user, person }))); if (!got) return error ? (/NOT_FOUND|FORBIDDEN/.test(error.code || '') ? empty({ icon: 'lock', title: '現在看不到', text: '對方還沒有開放坑單，或只給一部分的朋友看。' }) : broken(error, () => load())) : h('div.dl-ghost', { 'aria-hidden': 'true' }, h('div.g', Array.from({ length: 9 }, (_, i) => h('i', { key: i }))));
      if (!works.length && !lists.length) return empty({ icon: 'library', title: '架上還沒有東西' }); const c = counts(works), list = state ? works.filter((w) => w.state === state) : works, n = v.body.clientWidth >= 700 ? 6 : 3;
      const run = (both?.works || []).filter((x) => x.mine.state === 'doing' && x.theirs.state === 'doing').slice(0, 3);
      const lines = shelfLines(list, { cols: n, cell }); if (next) lines.push({ key: 'more', type: 'more', draw: () => h('p.dl-more', { key: 'more', ref: (el) => { if (!el.__io) { el.__io = new IntersectionObserver((es) => es.some((x) => x.isIntersecting) && load(true), { root: v.body, rootMargin: '600px' }); el.__io.observe(el); } } }, '…') });
      return [both?.ok && both.both > 0 ? h('section.dl-both', { key: 'both' }, h('p', '你們有 ', h('b', both.both), ' 部一樣的坑'), h('small', [both.doing && '都在看 ' + both.doing + ' 部', both.done && '都看完 ' + both.done + ' 部'].filter(Boolean).join('，')), run.length ? h('div', run.map((x) => race(x, person, () => go(stage, 'work', { id: x.mine.id })))) : null,
        h('div.dl-strip', both.works.slice(0, 24).map((x) => h('button', { key: x.key, 'aria-label': x.title, onclick: () => go(stage, 'work', { id: x.mine.id }) }, cover({ title: x.title, kind: x.kind, ...x.mine }))))) : null,
      lists.length ? h('section.dl-lists', { key: 'lists' }, h('header.dl-h', h('h2', '清單')), listsOf(stage, lists)) : null,
      works.length ? h('div.dl-tools', { key: 'tools' }, words([['', '全部', next ? null : c['']], ...STATES.filter(([k]) => c[k]).map(([k, t]) => [k, t, next ? null : c[k]])], state, (k) => { state = k; v.redraw(); }, '狀態')) : null, list.length ? win.set(lines) : null];
    });
    load(); maybe(rpc('overlap', { p_friend: user }), null).then((r) => { both = r; if (v.alive) v.redraw(); }, () => {});
  });
}
