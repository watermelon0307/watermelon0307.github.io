// 一部作品。改了就存，沒有儲存鈕。自己的用 { id }；看別人的用 { item, list }（唯讀，可以加進自己的想看）。
import { h, icon, iconBtn, btn, chips, field, input, area, stepper, toggle, section, list as rowsBox, row, empty, time, css } from '../social/kit.mjs';
import { den } from './store.mjs';
import { CATS, STATE_ROWS, UNITS, catName, subsOf, statesOf, stateName, kindOf, lineOf, unitOf, ownCats } from './kinds.mjs';
import { face } from './covers.mjs';
import { star, rating, stateChip } from './bits.mjs';
import { kin, find, seriesName } from './works.mjs';
import { pickPhotos } from '../social/media.mjs';
await css(import.meta.url, './den.css');

const today = () => time.dayKey();
const WORKS = ['anime', 'manga', 'game', 'movie', 'series', 'novel', 'music', 'vocaloid', 'trpg', 'doujin', 'custom'], VERB = { manga: '讀', novel: '讀', doujin: '讀', game: '玩', music: '聽', vocaloid: '聽', trpg: '跑' };
/** 日期和次數怎麼說：漫畫是「讀完日期」，自訂坑單不一定是作品，用中性的說法 */
const words = (kind) => { const x = VERB[kind] || '看'; return kind === 'custom' ? { since: '開始日期', last: '完成日期', times: '次數', vers: '版本' } : { since: kind === 'goods' ? '購買日' : WORKS.includes(kind) || kindOf(kind).count ? '入坑日期' : '開始日期', last: x + '完日期', times: x + '過幾次', vers: '改編版本' }; };

export function openWork(stage, { id, item, list } = {}) {
  return item && !id ? readOnly(stage, item, list) : stage.push((v) => {
    let it = den.item(id), l = it && den.list(it.list), wait = 0, draft = {}, more = false;
    const flush = async () => { clearTimeout(wait); const p = draft; draft = {}; if (Object.keys(p).length) { try { it = await den.put({ id, ...p }); } catch (e) { stage.fail(e); } } };
    /** 打字的欄位等一下再存；按的馬上存 */
    const type = (k, x) => { draft[k] = x; clearTimeout(wait); wait = setTimeout(flush, 500); };
    const set = stage.run(async (p) => { await flush(); it = await den.put({ id, ...p }); v.redraw(); });
    v.on(() => { flush(); }); v.onHide(flush);
    v.right(iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [
      { icon: it.hide ? 'eye' : 'eye-off', label: it.hide ? '允許別人看' : '不給別人看', run: () => set({ hide: it.hide ? null : true }) },
      { icon: 'folder', label: '移到別的坑單', run: move }, '-', { icon: 'trash', label: '刪除', bad: true, run: async () => { const undo = await den.drop(id); draft = {}; v.close(); stage.toast('刪掉「' + it.title + '」', { action: { label: '復原', run: undo } }); } }])));
    const move = async () => { const all = den.lists().filter((x) => x.id !== l.id); if (!all.length) { stage.toast('還沒有別的坑單。'); return; } const to = await stage.choose({ title: '移到', items: all.map((x) => ({ id: x.id, title: x.title })) }); if (to) { await set({ list: to }); stage.toast('已移到「' + den.list(to).title + '」'); } };
    const state = async (s) => {
      if (s === it.state) return; const p = { state: s };
      if (['done', 'again'].includes(s) && !it.last && it.state !== 'wait') p.last = today();
      if (['doing', 'in', 'again'].includes(s) && !it.since) p.since = today();
      if (s === 'done' && it.progress?.of) p.progress = { ...it.progress, n: it.progress.of };
      if (s === 'done' && !it.times) p.times = 1; if (s === 'again') p.times = (it.times || 1) + 1;
      await set(p);
    };
    const rename = async () => { const t = await stage.ask({ title: '名稱', value: it.title, max: 120, allowEmpty: false, raw: true }); if (t) set({ title: t }); };
    const picture = async () => {
      const own = it.cover, to = own ? await stage.choose({ title: '封面', items: [{ id: 'new', title: '換一張', icon: 'image' }, { id: 'off', title: '拿掉', icon: 'x', bad: true }] }) : 'new'; if (!to) return;
      if (to === 'off') return set({ cover: null });
      const [p] = await pickPhotos({ multi: false, side: 720, bytes: 260000 }); if (p) set({ cover: await den.saveImage(p.data) });
    };
    const kindSheet = () => {
      const own = ownCats(l.kind), used = own ? [...new Set(den.items(l.id).map((i) => i.topic).filter(Boolean))].slice(0, 24) : [];
      const s = stage.sheet({ title: own ? '分類' : '作品資料', body: () => [
        own ? field(l.kind === 'goods' ? '作品' : '分類', h('div', input({ value: it.topic, max: 40, placeholder: '自己取名', label: '分類', oninput: (t) => type('topic', t) }), used.length ? h('div', { style: { marginTop: '12px' } }, chips(used.map((t) => [t, t]), it.topic, async (t) => { await set({ topic: it.topic === t ? null : t }); s.redraw(); }, { label: '用過的分類' })) : null)) : field('分類', chips(CATS.map((c) => [c[0], c[1]]), it.cat, async (c) => { await set({ cat: c, sub: null }); s.redraw(); })), subsOf(it.cat).length ? field('類型', chips(subsOf(it.cat).map((x) => [x, x]), it.sub, async (x) => { await set({ sub: it.sub === x ? null : x }); s.redraw(); })) : null,
        own ? null : field('題材', input({ value: it.topic, max: 40, placeholder: '例如黑暗奇幻', oninput: (t) => type('topic', t) })), field('年份', input({ value: it.year || '', mode: 'numeric', max: 4, placeholder: '四位數', oninput: (t) => type('year', /^\d{4}$/.test(t) ? +t : null) })),
        field('系列', input({ value: seriesName(it.series), max: 80, placeholder: '選填', oninput: (t) => type('series', t) })), field('別名', input({ value: it.alt.join('、'), max: 300, placeholder: '用、分開', oninput: (t) => type('alt', t.split(/[、,，;；]/)) }))
      ], onClose: () => flush().then(() => v.redraw()) });
    };

    v.draw(() => {
      it = den.item(id); l = it && den.list(it.list); if (!it || !l) return empty({ title: '這一筆已經刪掉了' });
      const K = kindOf(l.kind), work = WORKS.includes(l.kind), W = words(l.kind), allowed = new Set(statesOf(l.kind).map(([s]) => s)), pr = it.progress, unit = pr?.unit || unitOf(l) || '集', twins = den.twins(it).filter((x) => x.list !== it.list);
      const val = (k) => (k in draft ? draft[k] : it[k]);
      return [
        h('header.dn-top', { key: 'top' }, h('button.cov', { onclick: picture, 'aria-label': '換封面' }, face(it), !it.cover && h('i', icon('image-plus', 15))), h('div', h('button.t', { onclick: rename, 'aria-label': '改名稱' }, h('h2', { 'data-no-hans': '' }, it.title)),
          h('button.k', { onclick: kindSheet }, [lineOf(it) || '填分類', it.year && String(it.year)].filter(Boolean).join('・'), icon('chevron-right', 14)), it.hide && h('span.so-tag.quiet', icon('eye-off'), '不公開'))),
        it.state === 'wait' ? h('p.dn-ask', { key: 'ask' }, '還沒確認。選一個狀態就會加入坑單。') : null,
        h('div.dn-states', { key: 'st', role: 'radiogroup', 'aria-label': '狀態' }, K.only ? pills(K.only, it, l, state) : STATE_ROWS.map(([, set1]) => pills(set1.filter((s) => allowed.has(s)), it, l, state))),
        l.rate !== 'off' ? h('div.dn-rate', { key: 'rate' }, stars(it.score, l.rate, (n) => set({ score: n }))) : null,
        section('', { key: 'when' }, rowsBox(
          unitOf(l) || pr ? h('div.so-row.bare.dn-prog', { key: 'p' }, h('span.so-row-x', h('b', '進度')), h('button.v', { onclick: () => progressSheet(), 'aria-label': '改進度' }, pr ? h('b', pr.n + (pr.of && unit !== '%' ? ' / ' + pr.of : '')) : '未填', ' ' + (pr ? unit : '')), h('button.so-ib', { onclick: () => set({ progress: { n: Math.min((pr?.n || 0) + 1, pr?.of || 99999), of: pr?.of || 0, unit }, ...(it.state === 'want' || it.state === 'wait' ? { state: 'doing', since: it.since || today() } : {}) }), 'aria-label': '加一' + unit }, icon('plus', 20))) : null,
          work ? row({ key: 'n', title: W.times, end: stepper(it.times || 0, (n) => set({ times: n || null }), { min: 0, max: 999, label: '次數' }) }) : null,
          work || !K.at || it.since ? dateRow('since', W.since, it, set) : null, work ? dateRow('last', W.last, it, set) : null)),
        h('div.dn-bodyfld', { key: 'note' }, area({ value: val('note') || '', max: 1000, rows: 1, placeholder: '寫短評', label: '短評', oninput: (t) => type('note', t) })),
        l.fields.length ? section('', { key: 'f' }, rowsBox(l.fields.map((f) => custom(stage, f, it, (x) => set({ f: { [f.id]: x } }))))) : null,
        work ? section(W.vers, { key: 'vers', more: { label: '新增', onclick: () => version(-1) } }, it.vers.length ? rowsBox(it.vers.map((x, i) => row({ key: 'v' + i, title: x.name || catName(x.cat) || '版本', sub: [x.name && catName(x.cat), x.sub, x.times > 1 && x.times + ' 次'].filter(Boolean).join('・'), value: stateName(x.state, { cat: x.cat }), onclick: () => version(i) }))) : l.kind === 'custom' ? null : h('p.so-note', '動畫、漫畫、劇場版可各自記錄。')) : null,
        section('標籤', { key: 'tags' }, h('div.so-chips', it.tags.map((t) => h('button.so-chip.on', { key: t, onclick: () => set({ tags: it.tags.filter((x) => x !== t) }), 'aria-label': '拿掉標籤 ' + t }, t, icon('x', 13))), h('button.so-chip', { key: '+', onclick: tagging }, icon('plus', 15), '標籤'))),
        twins.length ? section('其他坑單也有', { key: 'tw' }, rowsBox(twins.slice(0, 6).map((x) => row({ key: x.id, title: x.title, sub: den.list(x.list)?.title, value: stateName(x.state, { kind: den.list(x.list)?.kind, cat: x.cat }), onclick: () => openWork(stage, { id: x.id }) })))) : null,
        family(it, l)
      ];
    });
    const tagging = async () => { const seen = [...new Set(den.items(l.id).flatMap((i) => i.tags))].filter((t) => !it.tags.includes(t)).slice(0, 20); let own = '';
      const s = stage.sheet({ title: '加標籤', focus: true, body: () => [input({ max: 20, placeholder: '輸入標籤', label: '標籤', oninput: (t) => { own = t; }, onenter: () => s.close(own) }), seen.length ? h('div', { style: { marginTop: '16px' } }, chips(seen.map((t) => [t, t]), null, (t) => s.close(t))) : null], foot: () => btn('加入', () => s.close(own), { kind: 'main' }) });
      const t = await s.done; if (typeof t === 'string' && t.trim()) set({ tags: [...it.tags, t.trim()] }); };
    const progressSheet = async () => { const pr = it.progress || {}, base = unitOf(l) || '集'; let n = pr.n ?? '', of = pr.of || '', unit = pr.unit || base;
      const s = stage.sheet({ title: '進度', focus: true, body: () => [h('div.dn-two', field('目前', input({ value: n, mode: 'numeric', max: 5, oninput: (t) => { n = t; } })), unit === '%' ? null : field('全部', input({ value: of, mode: 'numeric', max: 5, placeholder: '不確定', oninput: (t) => { of = t; } }))), field('單位', chips([...new Set([base, unit, ...UNITS])].map((x) => [x, x]), unit, (x) => { unit = x; s.redraw(); }))], foot: () => btn('儲存', () => s.close('ok'), { kind: 'main' }) });
      if ((await s.done) === 'ok') set({ progress: unit === '%' ? { n: Math.min(100, +n || 0), of: 100, unit } : { n: +n || 0, of: +of || 0, unit } }); };
    const version = async (i) => { const x = { name: '', cat: '', sub: '', state: 'done', times: 1, ...it.vers[i] };
      const s = stage.sheet({ title: i < 0 ? '新增版本' : words(l.kind).vers, body: () => [field('種類', chips(CATS.filter((c) => !['oc', 'vtuber'].includes(c[0])).map((c) => [c[0], c[1]]), x.cat, (c) => { x.cat = c; x.sub = ''; s.redraw(); })), subsOf(x.cat).length ? field('類型', chips(subsOf(x.cat).map((t) => [t, t]), x.sub, (t) => { x.sub = t; s.redraw(); })) : null,
        field('名稱', input({ value: x.name, max: 60, placeholder: '例如第二季、漫畫版', oninput: (t) => { x.name = t; } })), field('狀態', chips(statesOf('anime'), x.state, (t) => { x.state = t; s.redraw(); })), row({ title: '次數', end: stepper(x.times || 0, (n) => { x.times = n; s.redraw(); }, { min: 0, max: 999 }) })],
        foot: () => [i >= 0 && btn('刪除', () => s.close('drop'), { kind: 'bad' }), btn('儲存', () => { if (!x.cat && !x.name.trim()) { stage.toast('選一個種類，或寫個名稱。'); return; } s.close('ok'); }, { kind: 'main' })] });
      const r = await s.done; if (r === 'ok') set({ vers: i < 0 ? [...it.vers, x] : it.vers.map((y, k) => (k === i ? x : y)) }); else if (r === 'drop') set({ vers: it.vers.filter((_, k) => k !== i) }); };
    /** 同系列還沒放進來的：一鍵放進想看 */
    const family = (it, l) => { const w = find(it.title, it.cat)?.work, all = w ? kin(w.id) : []; if (!all.length || l.kind !== 'anime') return null; const have = new Set(den.items(l.id).map((x) => x.key.split('@')[0])), rest = all.filter((x) => !have.has('w:' + x.id)).slice(0, 5); if (!rest.length) return null;
      return section('同系列', { key: 'kin' }, rowsBox(rest.map((x) => row({ key: x.id, title: x.title, sub: [catName(x.cat), x.year || ''].filter(Boolean).join('・'), end: btn('想看', stage.run(async () => { await den.put({ list: l.id, title: x.title, cat: x.cat, sub: x.sub, topic: x.topic, year: x.year, series: x.series, state: 'want' }); stage.toast('加入想看'); }), { small: true, kind: 'soft' }) })))); };
    v.on(den.on(() => v.redraw()));
  });
}
const pills = (set, it, l, on) => h('div.g', set.map((s) => h('button', { key: s, role: 'radio', 'aria-checked': String(it.state === s), class: it.state === s && 'on', onclick: () => on(s) }, stateName(s, { kind: l.kind, cat: it.cat }))));
const dateRow = (k, title, it, set) => h('label.so-row.bare.dn-date', { key: k }, h('span.so-row-x', h('b', title)), h('span.v', { class: !it[k] && 'no' }, it[k] ? pretty(it[k]) : '未填'), h('input', { type: 'date', value: /^\d{4}-\d{2}-\d{2}$/.test(it[k] || '') ? it[k] : '', max: '2199-12-31', 'aria-label': title, onchange: (e) => set({ [k]: e.currentTarget.value || null }) }));
const pretty = (d) => { const [y, m, x] = d.split('-'); return [y + ' 年', m && +m + ' 月', x && +x + ' 日'].filter(Boolean).join(' '); };
/** 大顆的評分：五星可以半顆（點左半邊），再點同一個就清掉；十分是一排數字 */
function stars(score, rate, set) {
  if (rate === 'ten') return h('div.ten', { role: 'radiogroup', 'aria-label': '評分' }, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => h('button', { key: n, role: 'radio', 'aria-checked': String(score === n * 10), class: [score >= n * 10 && 'on'], onclick: () => set(score === n * 10 ? null : n * 10) }, String(n))));
  return h('div.five', { role: 'group', 'aria-label': '評分，現在 ' + (score == null ? '沒有' : score / 20 + ' 顆星') }, [0, 1, 2, 3, 4].map((i) => h('button', { key: i, 'aria-label': i + 1 + ' 顆星', onclick: (e) => { const r = e.currentTarget.getBoundingClientRect(), half = e.clientX && e.clientX < r.left + r.width / 2, n = i * 20 + (half ? 10 : 20); set(score === n ? null : n); } }, star(Math.max(0, Math.min(1, (score || 0) / 20 - i)), 30))), h('small', score == null ? '評分' : (score / 20).toFixed(1)));
}
/** 自訂欄位的一列 */
function custom(stage, f, it, set) {
  const x = it.f[f.id], key = 'f' + f.id, say = (t) => h('span.so-row-v', { 'data-no-hans': '' }, t);
  if (f.type === 'check') return row({ key, title: f.name, end: toggle(!!x, (b) => set(b || null), f.name) });
  if (f.type === 'date') return dateRow2(key, f.name, x, set);
  if (f.type === 'stars') return row({ key, title: f.name, onclick: async () => { const r = await stage.choose({ title: f.name, value: x, items: [5, 4, 3, 2, 1].map((n) => ({ id: n, title: n + ' 顆星' })).concat({ id: 0, title: '不評' }) }); if (r != null) set(r || null); }, end: x ? rating(x * 20, 'five') : say('未填') });
  if (f.type === 'choice') return row({ key, title: f.name, value: x || '未填', onclick: async () => { const r = await stage.choose({ title: f.name, value: x, items: [...(f.options || []).map((t) => ({ id: t, title: t })), x ? { id: '-', title: '清空', bad: true } : null] }); if (r) set(r === '-' ? null : r); } });
  if (f.type === 'image') return row({ key, title: f.name, end: x ? h('button.dn-shot', { onclick: async () => { const r = await stage.choose({ title: f.name, items: [{ id: 'see', title: '看大圖' }, { id: 'new', title: '換一張' }, { id: 'off', title: '拿掉', bad: true }] }); if (r === 'see') stage.viewer([{ src: () => den.imageURL(x) }]); else if (r === 'off') set(null); else if (r === 'new') photo(set); }, 'aria-label': '看' + f.name }, face({ ...it, cover: x }, { ratio: 1 })) : say('加照片'), onclick: x ? undefined : () => photo(set) });
  const open = f.type === 'link' && /^https:\/\//.test(x || '');
  return row({ key, title: f.name, value: x == null || x === '' ? '未填' : String(x), onclick: async () => {
    if (open) { const r = await stage.choose({ title: f.name, items: [{ id: 'go', title: '打開連結' }, { id: 'edit', title: '修改' }] }); if (r === 'go') { window.open(x, '_blank', 'noopener,noreferrer'); return; } if (!r) return; }
    const t = await stage.ask({ title: f.name, value: x ?? '', max: f.type === 'number' ? 12 : 1000, raw: true, mode: f.type === 'number' ? 'decimal' : f.type === 'link' ? 'url' : undefined, placeholder: f.type === 'link' ? 'https://' : '', multi: false, check: (s) => (f.type === 'number' && s && !Number.isFinite(+s) ? '這一欄只能填數字。' : f.type === 'link' && s && !/^https:\/\/[^\s]+$/.test(s) ? '連結要用 https:// 開頭。' : '') });
    if (t != null) set(t === '' ? null : f.type === 'number' ? +t : t);
  } });
}
const photo = async (set) => { const [p] = await pickPhotos({ multi: false, side: 1280, bytes: 520000 }); if (p) set(await den.saveImage(p.data)); };
const dateRow2 = (key, title, x, set) => h('label.so-row.bare.dn-date', { key }, h('span.so-row-x', h('b', title)), h('span.v', { class: !x && 'no' }, x ? pretty(x) : '未填'), h('input', { type: 'date', value: x || '', 'aria-label': title, onchange: (e) => set(e.currentTarget.value || null) }));

/** 別人的一部：看得到的才有，沒有的不說 */
function readOnly(stage, it, list) {
  return stage.push((v) => {
    const mine = () => den.items(null).find((x) => x.key.split('@')[0] === it.key.split('@')[0]);
    v.draw(() => {
      const W = words(list.kind), have = it.key && mine(), rows = [it.progress && ['進度', it.progress.n + (it.progress.of && it.progress.unit !== '%' ? ' / ' + it.progress.of : '') + ' ' + (it.progress.unit || '')], it.times > 1 && ['次數', it.times + ' 次'], it.since && [W.since, pretty(it.since)], it.last && [W.last, pretty(it.last)], ...(list.fields || []).filter((f) => it.f[f.id] != null && f.type !== 'image').map((f) => [f.name, f.type === 'check' ? '是' : f.type === 'stars' ? it.f[f.id] + ' 顆星' : f.type === 'date' ? pretty(it.f[f.id]) : String(it.f[f.id])])].filter(Boolean);
      v.foot(have ? btn('你也有：' + stateName(have.state, { kind: den.list(have.list)?.kind, cat: have.cat }), () => openWork(stage, { id: have.id }), {}) : btn('加入想看', stage.run(async () => { const m = list.kind === 'anime' ? await den.needMain() : den.lists({ kind: list.kind })[0] || (await den.putList({ kind: list.kind, title: list.title && kindOf(list.kind).name, fields: kindOf(list.kind).fields })); await den.put({ list: m.id, title: it.title, cat: it.cat, sub: it.sub, topic: it.topic, year: it.year, series: it.series, alt: it.alt, state: 'want' }); v.redraw(); stage.toast('加入「' + m.title + '」'); }), { kind: 'main', icon: 'plus' }));
      return [h('header.dn-top', h('span.cov', face(it)), h('div', h('h2', { 'data-no-hans': '' }, it.title), h('p.k', [lineOf(it), it.year && String(it.year)].filter(Boolean).join('・')), h('p.k', stateChip(it, list.kind)), rating(it.score, list.rate))),
        it.note ? h('blockquote.dn-quote', it.note) : null, rows.length ? section('', rowsBox(rows.map(([a, b]) => row({ key: a, title: a, value: b })))) : null,
        it.vers.length ? section(W.vers, rowsBox(it.vers.map((x, i) => row({ key: i, title: x.name || catName(x.cat), value: stateName(x.state, { cat: x.cat }) })))) : null, it.tags.length ? section('標籤', h('div.so-chips', it.tags.map((t) => h('span.so-tag.quiet', t)))) : null];
    });
    v.on(den.on(() => v.redraw()));
  });
}
