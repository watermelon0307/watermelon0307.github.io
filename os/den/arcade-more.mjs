// 沒有對錯的四個：成分鑑定、推角問卷、百題問答、主題賓果，加上「用自己的圖出剪影題」。
import { h, icon, btn, iconBtn, area, input, field, list, row, section, empty, waiting, broken, css } from '../social/kit.mjs';
import { go } from '../social/go.mjs';
import { den } from './store.mjs';
import { GAMES, bank, ready, dna, typeOf, interest, lines, shuffle, norm } from './arcade-core.mjs';
import { share, local, keepBest } from './arcade-kit.mjs';
import { shoot, inner } from './made.mjs';
await css(import.meta.url, './arcade.css');
export const SEEN = new Set(['done', 'doing', 'hold', 'again', 'in', 'fade']);
/** 存成圖片時跟畫面上一樣寬 */
const wide = (v, node) => shoot(h('div', { style: { width: inner(v, 460) + 'px' } }, node), { bg: true, pad: 16 });
const today = () => { const d = new Date(); return d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0'); };
const start = (v, ids, then) => { const go = () => ready(...ids).then(async () => { const got = await Promise.all(ids.map(bank)); if (v.alive) { v.err = null; then(...got); v.redraw(); } }, (e) => { v.err = e; if (v.alive) v.redraw(); }); go(); return go; };

// ---------- 成分鑑定：一張成分標示 ----------
const NOT = new Set(['goods', 'cafe', 'place', 'event', 'oshi', 'cosplay', 'artist', 'seiyuu', 'vtuber', 'trpg']);
export function openDna(stage) {
  return stage.push((v) => {
    let rules = null, r = null, seen = false; v.title(GAMES.dna.name); v.el.classList.add('ar');
    const count = () => { if (!rules || !v.alive) return; const got = new Set(), items = den.lists().filter((l) => !NOT.has(l.kind)).flatMap((l) => den.items(l.id)).filter((x) => { const k = norm(x.title) + x.cat; if (got.has(k)) return false; got.add(k); return true; }); r = dna(items, rules); v.redraw(); tools(); };
    const again = start(v, ['dna'], (b) => { rules = b.rows; den.ready().catch(() => {}).then(() => { seen = true; count(); }); }); v.on(den.on(count));
    const tools = () => { const ok = r && r.tagged >= 5; v.right(ok && iconBtn('share', '分享', () => share(stage, { game: 'dna', score: r.labels[0] ? r.labels[0].name : r.parts[0][0] + ' ' + r.parts[0][1] + '%', note: r.parts.slice(0, 3).map((p) => p[0] + ' ' + p[1] + '%').join('、'), make: () => wide(v, card(r)) }))); };
    v.draw(() => { if (!r || !seen) return v.err ? broken(v.err, again) : waiting();
      if (r.tagged < 5) return empty({ icon: 'library', title: '坑單的作品還不夠', text: (r.n < 5 ? '滿 5 部才能鑑定，現在 ' : '填了題材、沒棄坑的才算，現在 ') + r.tagged + ' 部', action: { label: r.n < 5 ? '新增作品' : '打開坑單', onclick: () => go(stage, 'library') } });
      return [h('div.ar-pad', { key: 'c' }, card(r)), r.labels.length > 0 && section('為什麼有這些標示', { key: 'w' }, list(r.labels.slice(0, 12).map((x) => row({ key: x.name, title: x.name, sub: x.why }))))]; });
  });
}
const card = (r) => h('article.ar-dna', h('header', h('h2', '成分標示'), h('small', today())), h('dl.top', h('div', h('dt', '內容量'), h('dd', r.n + ' 部')), h('div', h('dt', '已看完'), h('dd', r.facts.done + ' 部')), r.facts.want > 0 && h('div', h('dt', '待看'), h('dd', r.facts.want + ' 部')), r.facts.from > 0 && h('div', h('dt', '年份'), h('dd', r.facts.from === r.facts.to ? r.facts.from : r.facts.from + '–' + r.facts.to)), r.facts.avg != null && h('div', h('dt', '平均分數'), h('dd', String(r.facts.avg)))),
  h('ul.parts', r.parts.map(([k, p], i) => h('li', { key: k, class: i ? '' : 'a' }, h('span', k), h('i', { style: { '--v': p / 100 } }), h('b', p + '%')))), r.labels.length > 0 && h('div.adds', h('h3', '添加物'), h('p', r.labels.slice(0, 6).map((x) => x.name).join('、'))), h('footer', h('span', '保存方式'), '放在喜歡的作品旁邊'));

// ---------- 推角問卷：每題兩張卡，結果是一封信 ----------
export function openType(stage) {
  return stage.push((v) => {
    let q = null, types = null, at = 0, picks = [], res = null; v.title(GAMES.type.name); v.el.classList.add('ar');
    const again = start(v, ['type'], (b) => { q = b.rows; types = b.types; });
    const pick = (k) => { picks[at] = k; if (at + 1 < q.length) { at++; v.redraw(); } else { res = types[typeOf(picks, q)]; v.ask = null; v.redraw(); v.right(iconBtn('share', '分享', () => share(stage, { game: 'type', score: res[0], note: res[2].join('、'), make: () => wide(v, letter()) }))); v.foot(btn('重新作答', () => { at = 0; picks = []; res = null; v.right(); v.foot(); v.redraw(); }, { block: true })); } };
    const letter = () => h('article.ar-letter', h('small', '你會推的人'), h('h2', res[0]), h('p', res[1]), h('ul', res[2].map((x) => h('li', { key: x }, x))));
    v.guard(() => { if (!res && at > 0) { at--; v.redraw(); return false; } return true; });
    v.draw(() => { if (!q) return v.err ? broken(v.err, again) : waiting(); if (res) return h('div.ar-pad', { key: 'res' }, letter());
      const [t, a, b] = q[at]; return [h('div.ar-steps', { key: 'bar', role: 'progressbar', 'aria-valuemin': 1, 'aria-valuemax': q.length, 'aria-valuenow': at + 1, 'aria-label': '第 ' + (at + 1) + ' 題，共 ' + q.length + ' 題' }, q.map((_, i) => h('i', { key: i, class: i <= at && 'on' }))),
        h('div.ar-two', { key: 'q' + at }, h('h2', t), h('button', { class: 'a', 'aria-pressed': picks[at] === 0, onclick: () => pick(0) }, h('span', a)), h('em', '還是'), h('button', { class: 'b', 'aria-pressed': picks[at] === 1, onclick: () => pick(1) }, h('span', b)))]; });
  });
}

// ---------- 百題問答：索引卡，想停就停 ----------
export function openHundred(stage) {
  return stage.push((v) => {
    let q = null, d = local.get('hundred') || { at: 0, a: {} }, turn = ''; v.title(GAMES.hundred.name); v.el.classList.add('ar', 'ar-100');
    const again = start(v, ['hundred'], (b) => { q = b.rows; d.at = Math.min(d.at, q.length - 1); foot(); }), n = () => Object.values(d.a).filter((x) => x.trim()).length, keep = () => local.set('hundred', d);
    const move = (k) => { d.at = Math.max(0, Math.min(q.length - 1, d.at + k)); turn = k > 0 ? 'next' : 'prev'; keep(); v.redraw(); foot(); };
    const foot = () => { v.right(iconBtn('list', '全部題目', all)); v.foot(btn('看報告' + (n() ? '（' + n() + '）' : ''), () => report(stage, q, d, () => { d = { at: 0, a: {} }; keep(); v.redraw(); foot(); }), { class: 'fit', disabled: !n() }), btn(d.a[d.at]?.trim() ? '下一題' : '跳過', () => (d.at + 1 < q.length ? move(1) : report(stage, q, d)), { kind: 'main', disabled: d.at + 1 >= q.length && !n() })); };
    const all = async () => { const k = await stage.choose({ title: '跳到', items: [...new Set(q.map((x) => x[0]))].map((g) => { const first = q.findIndex((x) => x[0] === g), idx = q.map((x, i) => (x[0] === g ? i : -1)).filter((i) => i >= 0); return { id: first, title: g, value: idx.filter((i) => d.a[i]?.trim()).length + ' / ' + idx.length }; }) }); if (k != null) { d.at = k; move(0); } };
    v.draw(() => { if (!q) return v.err ? broken(v.err, again) : waiting(); const [g, t] = q[d.at];
      return h('div.ar-index', { key: 'x' }, h('article', { key: d.at, class: turn }, h('header', h('span', g), h('b', String(d.at + 1).padStart(3, '0'))), h('h2', t), area({ key: 'a' + d.at, value: d.a[d.at] || '', max: 120, rows: 3, placeholder: '寫下答案', label: t, oninput: (x) => { const had = !!d.a[d.at]?.trim(); if (x) d.a[d.at] = x; else delete d.a[d.at]; keep(); if (had !== !!x.trim()) foot(); } })),
        h('nav', btn('上一題', () => move(-1), { kind: 'text', disabled: d.at === 0 }), h('span', n() ? '已答 ' + n() + ' 題' : '答案只留在這台裝置'))); });
  });
}
const PAGE = 14;
function report(stage, q, d, wipe) {
  const mine = Object.keys(d.a).map(Number).filter((i) => d.a[i].trim()).sort((a, b) => a - b), sum = interest(d.a, q); let on = mine.slice(0, PAGE); keepBest('hundred', mine.length);
  return stage.push((v) => {
    v.title('興趣報告'); v.el.classList.add('ar'); const sheet = () => h('article.ar-rep', h('header', h('h2', '興趣報告'), h('small', '百題問答・答了 ' + mine.length + ' 題・' + today())), sum.length > 0 && h('dl.sum', sum.map(([k, t]) => h('div', { key: k }, h('dt', k), h('dd', { 'data-no-hans': '' }, t)))), h('dl', on.map((i) => h('div', { key: i }, h('dt', h('i', String(i + 1)), q[i][1]), h('dd', { 'data-no-hans': '' }, d.a[i].trim())))));
    v.right(iconBtn('share', '分享', () => share(stage, { game: 'hundred', score: mine.length, unit: '題', note: sum[0]?.[1] || '', make: () => wide(v, sheet()) })), wipe && iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [{ icon: 'trash', label: '清掉全部答案', bad: true, run: async () => { if (await stage.confirm({ title: '清掉全部答案？', text: '這台裝置上的 ' + mine.length + ' 個答案都會刪除，無法復原。', ok: '清掉', danger: true })) { v.close(); wipe(); } } }])));
    v.draw(() => [h('div.ar-pad', { key: 'r' }, sheet()), mine.length > PAGE && list(row({ key: 'c', title: '放哪幾題', value: on.length + ' / ' + PAGE, onclick: pick }))]);
    const pick = () => { const s = stage.sheet({ title: '選最多 ' + PAGE + ' 題', full: true, body: () => list(mine.map((i) => row({ key: i, title: q[i][1], sub: d.a[i], checked: on.includes(i), square: true, onclick: () => { on = on.includes(i) ? on.filter((x) => x !== i) : on.length < PAGE ? [...on, i].sort((a, b) => a - b) : on; s.redraw(); v.redraw(); } }))) }); };
  });
}

// ---------- 主題賓果：手寫圈圈 ----------
export function openBingo(stage) {
  return stage.push((v) => {
    let sets = null, d = local.get('bingo'); v.title(GAMES.bingo.name); v.el.classList.add('ar'); const keep = () => local.set('bingo', d);
    const fresh = (t) => { const s = sets.find((x) => x[0] === t) || sets[0], c = shuffle(s[1]).slice(0, 24); c.splice(12, 0, '送你一格'); d = { t: s[0], c, m: c.map((_, i) => (i === 12 ? 1 : 0)) }; keep(); };
    const again = start(v, ['bingo'], (b) => { sets = b.rows; if (!d?.c || d.c.length !== 25) fresh(sets[0][0]); tools(); });
    const won = () => lines(d.m), board = () => { const L = won(), in_ = new Set(L.flat()); return h('article.ar-bingo', h('header', h('h2', d.t), h('small', L.length ? L.length + ' 條線' : today())), h('div.grid', { role: 'group', 'aria-label': d.t }, d.c.map((t, i) => h('button', { key: i, class: [in_.has(i) && 'won', i === 12 && 'free'], 'aria-pressed': !!d.m[i], onclick: () => { if (i === 12) return; const had = won().length; d.m[i] = d.m[i] ? 0 : 1; keep(); const n = won().length; if (n > had) keepBest('bingo', n); v.redraw(); } }, d.m[i] ? ring(i) : null, h('span', t))))); };
    const tools = () => v.right(iconBtn('share', '分享', () => share(stage, { game: 'bingo', score: won().length, unit: '條線', note: d.t + '，圈了 ' + (d.m.reduce((a, b) => a + b, 0) - 1) + ' 格', make: () => wide(v, board()) })));
    v.draw(() => { if (!sets) return v.err ? broken(v.err, again) : waiting(); return [h('div.ar-pad', { key: 'b' }, board()), list(row({ key: 't', title: '主題', value: d.t, onclick: change }), row({ key: 'n', title: '重新抽一張', chevron: false, onclick: async () => { if (d.m.filter(Boolean).length > 1 && !(await stage.confirm({ title: '重新抽一張？', text: '現在圈好的會清掉。', ok: '重新抽' }))) return; fresh(d.t); v.redraw(); } }))]; });
    const change = async () => { const t = await stage.choose({ title: '主題', value: d.t, items: sets.map((s) => ({ id: s[0], title: s[0] })) }); if (t && t !== d.t) { if (d.m.filter(Boolean).length > 1 && !(await stage.confirm({ title: '換成「' + t + '」？', text: '現在圈好的會清掉。', ok: '換主題' }))) return; fresh(t); v.redraw(); } };
  });
}
// 每一圈都畫得不太一樣，像用筆圈的
const RINGS = ['M50 8C24 6 6 26 8 52c2 26 24 42 46 40 24-2 40-22 38-46C90 20 70 4 40 12', 'M58 9C30 2 8 22 7 48c-1 26 18 44 44 44 26 0 42-18 42-44C93 24 76 8 46 6', 'M42 8C18 14 4 34 9 58c5 24 28 38 50 34 24-4 38-26 34-48C89 20 66 4 38 14'];
const ring = (i) => h('svg-ring', { class: 'r' + (i % 3), 'aria-hidden': 'true', ref: (el) => { if (!el.firstChild) el.innerHTML = '<svg data-so viewBox="0 0 100 100" preserveAspectRatio="none"><path d="' + RINGS[i % 3] + '"/></svg>'; }, keep: true });

// ---------- 用自己的圖出剪影題 ----------
export function openShade(stage) {
  return stage.push((v) => {
    let img = null, name = '', shown = false; v.title('出一題剪影'); v.el.classList.add('ar');
    const pick = stage.run(async () => { const { pickPhotos } = await import('../social/media.mjs'), [p] = await pickPhotos({ multi: false, max: 1, side: 900, bytes: 500000 }); if (!p) return; const { cutSheet } = await import('./cutout.mjs'), got = await cutSheet(stage, p.data); if (got) { img = got; shown = false; paint(); } });
    const paint = () => { v.redraw(); v.right(img && iconBtn('share', '分享', send)); v.foot(img ? [btn('換一張', pick, { class: 'fit' }), btn(shown ? '蓋回去' : '看答案', () => { shown = !shown; paint(); }, { kind: 'main' })] : btn('選圖片', pick, { kind: 'main', block: true, icon: 'image-plus' })); };
    const card = (open) => h('div.ar-light', { class: open && 'on' }, h('span', h('img', { src: img, alt: '', class: open ? '' : 'sil' })), h('small', open && name ? name : '這是誰？'));
    const send = () => share(stage, { game: 'shadow', score: '這是誰？', unit: '', note: '我出的一題', make: async () => wide(v, await baked()) });
    // 存成圖時先把剪影畫死在圖裡，別人拿到的檔案裡不會有原圖
    const baked = async () => { const im = await new Promise((ok, no) => { const x = new Image(); x.onload = () => ok(x); x.onerror = () => no(new Error('圖片讀不出來')); x.src = img; }), c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d'); g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#1B2433'; g.fillRect(0, 0, c.width, c.height); return h('div.ar-light', h('span', h('img', { src: c.toDataURL('image/png'), alt: '' })), h('small', '這是誰？')); };
    v.draw(() => (img ? [h('div', { key: 'c' }, card(shown)), h('div.ar-pad', { key: 'n' }, field('答案', input({ value: name, max: 20, placeholder: '角色名字', label: '答案', oninput: (x) => { name = x; } })))] : empty({ key: 'e', icon: 'image-plus', title: '拿你的推角來出題', text: '剪影用你自己的圖片產生，只在這台裝置處理，不會上傳。' }))); paint();
  });
}
