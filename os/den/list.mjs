// 一份坑單。自己的可以改；別人的（公開、好友、分享碼）同一個畫面唯讀，標出「你也有」。
//   openList(stage, { id | code, state })。版面四種：清單、封面牆、時間軸、分類；數字一律從資料算（store.mjs 的 count）。
import { h, icon, iconBtn, btn, chips, segmented, finder, empty, waiting, broken, avatar, name, nameOf, section, list as rowsBox, row, time, css } from '../social/kit.mjs';
import { go } from '../social/go.mjs';
import { den, sift, count } from './store.mjs';
import { withOne, CATS, catName, statesOf, stateName, threeOf, trio, kindOf, GROUPS, ownCats, groupOf, whenOf } from './kinds.mjs';
import { face, thing, toneOf } from './covers.mjs';
import { itemRow, stateChip } from './bits.mjs';
import { baseKey } from './works.mjs';
await css(import.meta.url, './den.css');

const PAGE = 60, LAYOUTS = [['list', '清單'], ['wall', '封面牆'], ['line', '時間軸'], ['cats', '分類']];
const SORTED = [['born', '最近加入'], ['at', '最近更新'], ['title', '名稱'], ['score', '評分'], ['year', '年份'], ['since', '入坑日期'], ['state', '狀態']];
const blank = () => ({ state: '', cat: '', year: 0, tag: '', score: 0, own: {} });   // own＝自訂欄位：{ 欄位編號: 選的那個 }
const work = () => import('./work.mjs'), sets = () => import('./listset.mjs');

export function openList(stage, { id, code, state = '' } = {}) {
  return stage.push((v) => {
    let data = null, err = null, q = '', finding = false, shown = PAGE, picking = null, have = null;   // picking：批次選取中的編號
    const f = { ...blank(), state }, my = () => data?.list?.mine, look = { layout: 'list', sort: 'born' };
    const read = async (first) => {
      try {
        await den.ready(); const l = id && den.list(id); if (l) { id = l.id; data = { list: l, items: den.items(id) }; } else if (first || !data) { data = await den.open({ id, code }) || { none: true }; if (data.list?.mine) id = data.list.id; }
        if (first && data.list && !data.list.mine) { const room = (await import('./library.mjs')).ownRoom(data.list); if (room) { const m = await room(); if (v.alive) { stage.top === v ? m.openShared(stage, data) : null; stage.pop(v); } return; } }   // 推角、周邊、虛擬收藏用自己的畫面
        err = null; if (data.list && first) Object.assign(look, data.list.view?.layout && { layout: data.list.view.layout }, data.list.view?.sort && { sort: data.list.view.sort });
        if (data.list && !my()) have = new Set(den.items(null).filter((i) => i.state !== 'wait').map((i) => baseKey(i.key)));
      } catch (e) { err = e; }
      v.isList = data?.list?.id; if (!v.alive) return; if (id && my() && !den.list(id)) { v.close(); return; } bar(); v.redraw();
    };
    v.show = (st) => { Object.assign(f, blank(), { state: st }); q = ''; finding = false; reset(); v.redraw(); };   // 匯入完回到這一頁時用
    const kindIs = () => data.list.kind, group = (i) => groupOf(i, kindIs()), groupName = (c) => (ownCats(kindIs()) ? c : catName(c));
    const picks = () => Object.entries(f.own).filter(([, x]) => x), hasPick = (i) => picks().every(([k, x]) => (x === true ? !!i.f[k] : [].concat(i.f[k] ?? []).map(String).includes(x)));
    /** 時間軸、分類是整份先排好再一批一批畫；只排畫出來的那幾筆，往下捲的時候上面會一直插東西進來 */
    const items = () => { const l = sift(data.items, { ...f, cat: '', q, sort: look.sort }).filter((i) => (!f.cat || group(i) === f.cat) && hasPick(i)); return picking ? l : look.layout === 'line' ? l.sort((a, b) => whenOf(b, kindIs()).localeCompare(whenOf(a, kindIs()))) : look.layout === 'cats' ? byCat(l) : l; };
    const byCat = (l) => { const n = new Map(); l.forEach((i) => n.set(group(i), (n.get(group(i)) || 0) + 1)); const at = (i) => (ownCats(kindIs()) ? (group(i) ? -n.get(group(i)) : 1) : (CATS.findIndex((c) => c[0] === i.cat) + 99) % 99); return l.sort((a, b) => at(a) - at(b) || String(group(a)).localeCompare(String(group(b)))); };
    const reset = () => { shown = PAGE; };
    const openItem = (it) => (picking ? pick(it.id) : work().then((m) => m.openWork(stage, my() ? { id: it.id } : { item: it, list: data.list })));
    const pick = (x) => { picking.has(x) ? picking.delete(x) : picking.add(x); bar(); v.redraw(); };

    const bar = () => {
      const l = data?.list; if (!l) { v.title('坑單'); v.right(); v.foot(); return; }
      if (picking) {
        v.title('已選 ' + picking.size); v.right(h('button.so-tb', { onclick: () => { const all = items(); picking = new Set(picking.size === all.length ? [] : all.map((i) => i.id)); bar(); v.redraw(); } }, '全選'));
        const none = !picking.size; v.foot(btn('刪除', () => batchDrop(), { kind: 'bad', disabled: none }), btn('移到', () => batchMove(), { disabled: none }), btn('改狀態', () => batchState(), { kind: 'main', disabled: none })); return;
      }
      v.title(l.title); v.right(iconBtn('search', '搜尋作品', () => { finding = !finding; q = ''; v.redraw.now(); if (finding) v.el.querySelector('.so-find input')?.focus(); }, { on: finding }), iconBtn('more', '更多', (e) => menu(e.currentTarget)));
      v.foot(my() ? btn(withOne('新增', kindOf(l.kind)), () => add(), { kind: 'main', icon: 'plus' }) : null);
    };
    const add = (o) => import('./addworks.mjs').then((m) => m.openAddWorks(stage, { list: data.list.id, ...o }));
    const menu = (at) => {
      const l = data.list;
      stage.menu(at, my() ? [{ icon: 'chart', label: '統計', run: () => import('./stats.mjs').then((m) => m.openStats(stage, { id: l.id })) }, { icon: 'list-checks', label: '批次選取', run: () => { picking = new Set(); bar(); v.redraw(); } },
        { icon: 'send', label: '傳到聊天', run: () => sets().then((m) => m.sendList(stage, l)) }, '-', { icon: 'eye', label: '誰看得到', sub: seeName(l), run: () => sets().then((m) => m.openSee(stage, { id: l.id })) }, { icon: 'settings', label: '坑單設定', run: () => sets().then((m) => m.openListSet(stage, { id: l.id })) }]
        : [{ icon: 'chart', label: '統計', run: () => import('./stats.mjs').then((m) => m.openStats(stage, { data })) }, l.pub || code ? { icon: 'send', label: '傳到聊天', run: () => sets().then((m) => m.sendList(stage, l, code)) } : null, l.by === 'code' ? null : { icon: 'users', label: '和我對照', run: () => import('./same.mjs').then((m) => m.openSame(stage, { user: l.owner })) }, '-', { icon: 'flag', label: '檢舉', bad: true, run: () => sets().then((m) => m.reportList(stage, l, code)) }]);
    };

    v.draw(() => {
      if (!data) return err ? broken(err, () => read(true)) : waiting();
      if (data.none) return empty({ icon: 'lock', title: '看不到這份坑單', text: '可能已收回，或只給特定的人看。' });
      const l = data.list, s = count(data.items, l.kind), T = trio(l.kind);
      if (!data.items.length) return my() ? start(l) : [owner(l), empty({ icon: 'library', title: '還沒有公開的作品' })];
      const hits = items(), page = hits.slice(0, shown), filtered = !!(f.cat || f.year || f.tag || f.score || picks().length || (f.state && !['done', 'into', 'want', 'wait'].includes(f.state)));
      const quick = [['', '全部'], [T[0].join(), short(threeOf(l.kind)[0], stateName(T[0][0], { kind: l.kind }))], ['into', kindOf(l.kind).count ? stateName('doing', { kind: l.kind }) : l.kind === 'anime' ? '入坑中' : stateName('doing', { kind: l.kind })], ['want', stateName('want', { kind: l.kind })], ...(s.wait ? [['wait', '待確認 ' + s.wait]] : [])];
      return [
        my() ? null : owner(l), l.note && !picking ? h('p.dn-note', { key: 'note' }, l.note) : null,
        picking ? null : h('div.dn-three.top', { key: 'three' }, threeOf(l.kind).map((t, i) => h('button', { class: [i ? '' : 'a', same(f.state, T[i]) && 'on'], onclick: () => { f.state = same(f.state, T[i]) ? '' : T[i].join(); reset(); v.redraw(); }, 'aria-pressed': String(same(f.state, T[i])) }, h('b', String(s.three[i])), h('small', t)))),
        finding ? finder({ value: q, placeholder: '搜尋作品', oninput: (t) => { q = t; reset(); v.redraw(); } }) : null,
        h('div.dn-bar', { key: 'bar' }, chips(quick, quick.some(([x]) => same(f.state, x)) ? quick.find(([x]) => same(f.state, x))[0] : null, (x) => { f.state = x; reset(); v.redraw(); }, { line: true, label: '狀態' }), iconBtn('sliders', '篩選與版面', () => sheet(), { on: filtered })),
        filtered ? h('div.dn-tags', { key: 'tags' }, [f.cat && ['cat', groupName(f.cat)], f.year && ['year', f.year === 'none' ? '年份不明' : f.year + ' 年'], f.tag && ['tag', '#' + f.tag], f.score && ['score', scoreName(f.score, l.rate) + '以上'], f.state && !quick.some(([x]) => same(f.state, x)) && ['state', f.state.split(',').map((x) => stateName(x, { kind: l.kind })).join('、')], ...picks().map(([k, x]) => ['own.' + k, x === true ? l.fields.find((c) => c.id === k)?.name || '' : x])].filter(Boolean).map(([k, t]) => h('button.so-chip.on', { key: k, onclick: () => { if (k.startsWith('own.')) delete f.own[k.slice(4)]; else f[k] = blank()[k]; reset(); v.redraw(); }, 'aria-label': '取消篩選 ' + t }, t, icon('x', 14)))) : null,
        !hits.length ? empty({ small: true, title: withOne('沒有符合的', kindOf(l.kind)), action: { label: '清除篩選', onclick: () => { Object.assign(f, blank()); q = ''; finding = false; reset(); bar(); v.redraw(); } } })
          : (look.layout === 'wall' && !picking ? wall : look.layout === 'line' && !picking ? line : look.layout === 'cats' && !picking ? cats : plain)(page, l, hits),
        hits.length > shown ? more(shown, () => { shown += PAGE * 2; v.redraw(); }) : null,
        f.state === 'wait' && my() && hits.length && !picking ? h('p.so-note.dn-wait', { key: 'wn' }, '待確認的不算進統計，也不公開。') : null
      ];
    });

    // ---- 四種版面 ----
    const rowOf = (i, l) => itemRow(i, l, { onclick: () => openItem(i), checked: picking ? picking.has(i.id) : undefined, also: have?.has(baseKey(i.key)), hold: my() && !picking ? () => { picking = new Set([i.id]); bar(); v.redraw(); } : null });
    const plain = (page, l) => h('div.dn-items', { key: 'plain' }, page.map((i) => rowOf(i, l)));
    const wall = (page, l) => h('div.dn-wall', { key: 'wall' }, page.map((i) => h('button', { key: i.id, onclick: () => openItem(i), 'aria-label': i.title + '，' + stateName(i.state, { kind: l.kind, cat: i.cat }) }, face(i), h('b', { 'data-no-hans': '' }, i.title), have?.has(baseKey(i.key)) ? h('span.dn-also', '你也有') : stateChip(i, l.kind))));
    const line = (page, l) => { const by = groupBy(page, (i) => whenOf(i, l.kind).slice(0, 4)); return h('div.dn-line', { key: 'line' }, by.map(([y, all]) => h('section', { key: y || 'no', class: !y && 'no' }, h('h3', y || '未填日期'), h('div.dn-items', all.map((i) => rowOf(i, l)))))); };
    const cats = (page, l, hits) => { const n = {}; hits.forEach((i) => { n[group(i)] = (n[group(i)] || 0) + 1; }); const by = groupBy(page, group); return h('div.dn-line.cats', { key: 'cats' }, by.map(([c, all]) => h('section', { key: c || 'no' }, h('h3', groupName(c) || '未分類', h('i', String(n[c]))), h('div.dn-items', all.map((i) => rowOf(i, l)))))); };

    // ---- 篩選、排序、版面 ----
    const sheet = () => {
      const l = data.list, uniq = (fn) => [...new Set(data.items.flatMap(fn).filter(Boolean))], has = uniq(group), own = l.fields.filter((c) => ['choice', 'check'].includes(c.type)).map((c) => [c, c.type === 'check' ? (data.items.some((i) => i.f[c.id]) ? [true] : []) : uniq((i) => [].concat(i.f[c.id] ?? []).map(String)).slice(0, 24)]).filter(([, x]) => x.length), years = uniq((i) => i.year).sort((a, b) => b - a), tags = uniq((i) => i.tags).slice(0, 40), states = uniq((i) => i.state), rated = l.rate !== 'off' && data.items.some((i) => i.score != null);
      const keep = () => { if (my()) den.putList({ id: l.id, view: { ...den.list(l.id)?.view, ...look } }); reset(); v.redraw(); s.redraw(); foot(); };
      const off = { off: true }, set = (k) => (x) => { f[k] = x ?? blank()[k]; reset(); v.redraw(); s.redraw(); foot(); };   // off＝再點一次就取消
      const s = stage.sheet({ title: '篩選與版面', full: true, body: () => [
        section('版面', segmented(LAYOUTS, look.layout, (x) => { look.layout = x; keep(); }, { name: 'dn-layout', label: '版面' })),
        section('排序', chips(SORTED.filter(([k]) => (k !== 'score' || rated) && (k !== 'year' || years.length)), look.sort, (x) => { look.sort = x; keep(); }, { label: '排序' })),
        section('狀態', chips(statesOf(l.kind).filter(([k]) => states.includes(k)), f.state, set('state'), { ...off, label: '狀態' })),
        has.length > 1 && section('分類', chips(ownCats(l.kind) ? has.sort((a, b) => a.localeCompare(b)).slice(0, 40).map((c) => [c, c]) : CATS.filter((c) => has.includes(c[0])).map((c) => [c[0], c[1]]), f.cat, set('cat'), { ...off, label: '分類' })),
        ...own.map(([c, xs]) => section(c.name, { key: 'own' + c.id }, chips(xs.map((x) => [x, x === true ? '有' : x]), f.own[c.id], (x) => { f.own[c.id] = x; reset(); v.redraw(); s.redraw(); foot(); }, { ...off, label: c.name }))),
        rated && section('評分', chips([[60, 60], [80, 80], [100, 100]].map(([k]) => [k, scoreName(k, l.rate) + (k < 100 ? '以上' : '')]), f.score, set('score'), { ...off, label: '評分' })),
        years.length > 1 && section('年份', chips(years.map((y) => [y, String(y)]), f.year, set('year'), { ...off, label: '年份' })),
        tags.length > 0 && section('標籤', chips(tags.map((t) => [t, t]), f.tag, set('tag'), { ...off, label: '標籤' }))
      ] });
      const foot = () => s.foot(btn('清除', () => { Object.assign(f, blank()); reset(); v.redraw(); s.redraw(); foot(); }), btn('看 ' + items().length + ' ' + kindOf(l.kind).unit, () => s.close(), { kind: 'main' })); foot();
    };

    // ---- 批次 ----
    const over = (undo, text) => { picking = null; bar(); v.redraw(); stage.toast(text, undo && { action: { label: '復原', run: stage.run(async () => { await undo(); }) } }); };
    const batchState = async () => { const ids = [...picking], to = await stage.choose({ title: ids.length + ' ' + kindOf(data.list.kind).unit + '改成', items: statesOf(data.list.kind).map(([k, t]) => ({ id: k, title: t })) }); if (!to) return; const old = ids.map((x) => ({ id: x, state: den.item(x)?.state })); await den.put(ids.map((x) => ({ id: x, state: to }))); over(() => den.put(old), '已改成「' + stateName(to, { kind: data.list.kind }) + '」'); };
    const batchMove = async () => { const ids = [...picking], from = data.list.id, others = den.lists().filter((l) => l.id !== from); if (!others.length) { stage.toast('還沒有別的坑單。'); return; } const to = await stage.choose({ title: '移到', items: others.map((l) => ({ id: l.id, title: l.title })) }); if (!to) return; await den.put(ids.map((x) => ({ id: x, list: to }))); over(() => den.put(ids.map((x) => ({ id: x, list: from }))), '已移到「' + den.list(to).title + '」'); };
    const batchDrop = async () => { const ids = [...picking]; if (ids.length > 20 && !(await stage.confirm({ title: '刪除 ' + ids.length + ' ' + kindOf(data.list.kind).unit, text: '評分、短評和紀錄會一起刪掉。', ok: '刪除', danger: true }))) return; over(await den.drop(ids), '刪掉 ' + ids.length + ' ' + kindOf(data.list.kind).unit); };
    v.guard(() => { if (!picking) return true; picking = null; bar(); v.redraw(); return false; });

    // ---- 空的：三條路 ----
    const start = (l) => { const K = kindOf(l.kind); return h('div.dn-start', { key: 'start' }, thing(l.kind, { tone: toneOf(l), size: 132, img: l.cover?.img }), h('h2', withOne('還沒有', K)), rowsBox(
      row({ icon: 'pencil', title: '一部一部加'.replace(/部/g, K.unit), onclick: () => add() }), row({ icon: 'clipboard-list', title: '貼上清單', sub: '每行一' + K.unit, onclick: () => import('./io.mjs').then((m) => m.openPaste(stage, { list: l.id })) }),
      K.cats.length ? row({ icon: 'layers', title: '從常見作品挑', onclick: () => add({ browse: true }) }) : null)); };
    const owner = (l) => l.owner && h('button.dn-owner', { key: 'own', onclick: () => go(stage, 'person', { person: l.owner, id: l.owner.id }) }, avatar(l.owner, 28), h('span', name(nameOf(l.owner))), icon('chevron-right', 14));

    v.body.addEventListener('scroll', () => { const b = v.el.querySelector('.dn-bar'); v.el.classList.toggle('dn-stuck', !!b && v.body.scrollTop > 40 && b.getBoundingClientRect().top <= v.body.getBoundingClientRect().top + 1); }, { passive: true });
    bar(); v.on(den.on((hit) => { if (!data || my()) if (!id || hit.has(id) || !hit.size) read(); })); v.onShow(() => { if (data) read(); }); read(true);
  });
}
const same = (a, b) => String(a || '') === String(Array.isArray(b) ? b.join() : b || '') || (GROUPS[a] && String(GROUPS[a]) === String(b));
const short = (three, state) => state || three;
const scoreName = (n, rate) => (rate === 'ten' ? n / 10 + ' 分' : n / 20 + ' 星');
const groupBy = (list, fn) => { const m = new Map(); for (const i of list) { const k = fn(i); if (!m.has(k)) m.set(k, []); m.get(k).push(i); } return [...m]; };
export const seeName = (l) => ({ me: '僅自己', friends: '好友', picked: l.see_ids?.length + ' 位好友', public: '公開' }[l.see] || '僅自己') + (l.code ? '・分享碼' : '');
/** 捲到快到底時接著畫下一批 */
function more(n, next) { const el = h('div.dn-more', { key: 'more' + n }); requestAnimationFrame(() => { if (!el.isConnected) return; const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); next(); } }, { rootMargin: '900px' }); io.observe(el); }); return el; }
