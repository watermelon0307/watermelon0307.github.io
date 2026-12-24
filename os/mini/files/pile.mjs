// 一疊檔案：一列長什麼樣、清單和縮圖兩種排法、按住選起來一起處理。桌上、抽屜、找檔案都用這一份。
import { h, icon, pic, progress, textBtn, time } from '../../social/kit.mjs';
import { keys, middle, quote, size } from './model.mjs';
import { thumbOf, takeMany } from './take.mjs';
import { Line } from './send.mjs';
import { box, drop, each, move, share, star, starred, who } from './acts.mjs';
import { openFile } from './paper.mjs';
import { mount } from './play.mjs';

/** 檔案的小樣子：照片就是照片，PDF 是第一頁，文字檔看得到開頭幾行，其他是寫著種類的一張紙 */
export function mini(f) {
  const { k, v } = f, d = v.data, art = thumbOf(f), at = { key: 'th' + v.id, 'aria-hidden': 'true', 'data-audit': 'off' };
  if (art && k.group !== 'doc') return h('span.files-th.pic', at, pic(art, { key: v.id }), k.view === 'film' ? icon('play', 13) : null);
  if (d.v) return h('span.files-th.wave', { ...at, class: k.tone }, d.v.filter((_, i) => i % 5 === 2).map((x) => h('i', { style: { height: 6 + x * 26 + 'px' } })));
  return h('span.files-th.sheet', { ...at, class: k.tone }, h('span.leaf', art ? pic(art, { key: v.id }) : d.x ? h('span.lines', { 'data-no-hans': '' }, d.x.slice(0, 200)) : null), h('em', (k.ext || '檔案').slice(0, 5).toUpperCase()));
}
/** 對上的字畫起來 */
const glow = (s, ks) => { if (!ks?.length || !s) return s; const low = s.toLowerCase(), out = []; let at = 0; while (at < s.length) { let i = -1, n = 0; for (const k of ks) { const j = low.indexOf(k, at); if (j >= 0 && (i < 0 || j < i)) { i = j; n = k.length; } } if (i < 0) break; if (i > at) out.push(s.slice(at, i)); out.push(h('mark', s.slice(i, i + n))); at = i + n; } if (at < s.length) out.push(s.slice(at)); return out; };
/** 長檔名從中間省略 */
export const label = (name, ks) => { const [a, z] = middle(name); return h('b.files-name', { 'data-no-hans': '' }, h('span', glow(a, ks)), z ? h('i', glow(z, ks)) : null); };

/** o：{ from() 現在這一頁的檔案, bar(), foot() 平常的頂列與底列, fresh(檔案), nav 看圖時左右滑的範圍 } */
export function pile(app, v, o) {
  const picked = new Set(); let on = false, most = 60, fired = false;
  const chosen = () => [...picked].map((id) => box(app).file(id)).filter(Boolean);
  const bar = () => { if (!on) return; const l = chosen(); v.title(l.length ? '選了 ' + l.length + ' 個' : '選檔案', { sub: l.length ? size(l.reduce((n, f) => n + f.size, 0)) : '點一下就選' }); v.right(textBtn('完成', stop)); v.foot(act('folder', '搬到', async (l_) => { if (await move(app, l_)) stop(); }), act('download', '下載', (l_) => takeMany(app, l_, o.name?.() || '檔案')), act('star', '星號', async (l_) => { const yes = !l_.every(starred); await each(l_, (f) => star(app, f, yes)); stop(); }), act('send', '發到聊天', async (l_) => { await each(l_.slice(0, 5), (f) => share(app, f)); stop(); }, (l_) => l_.length > 5), act('trash', '刪掉', async (l_) => { if (await drop(app, l_)) stop(); })); v.f.classList.add('files-acts'); };
  const act = (glyph, text, run, no) => { const l = chosen(); return h('button.files-act', { key: text, disabled: !l.length || !!no?.(l), onclick: app.run(async () => run(chosen())) }, icon(glyph, 20), h('span', text)); };
  const begin = (id) => { on = true; picked.clear(); if (id) picked.add(id); v.guard(async () => { stop(); return false; }); v.f?.classList.remove('files-front'); bar(); v.redraw(); };
  const stop = () => { on = false; picked.clear(); v.guard(null); v.f?.classList.remove('files-acts'); o.bar(); o.foot(); v.redraw(); };
  const hit = (f) => { if (fired) { fired = false; return; } if (!on) { openFile(app, f.id, { nav: o.nav?.() }); return; } if (picked.has(f.id)) picked.delete(f.id); else picked.add(f.id); bar(); v.redraw(); };
  const props = (f) => ({ key: f.id, data: { file: f.id }, class: [on && 'pick', picked.has(f.id) && 'on'], 'aria-pressed': on ? picked.has(f.id) : undefined, onclick: () => hit(f), oncontextmenu: (e) => { e.preventDefault(); if (!on && matchMedia('(hover: hover)').matches) begin(f.id); } });
  /** 按住一下就開始選 */
  const hold = (el) => { if (!el || el.__hold) return; el.__hold = true; let t = 0, at = null; const off = () => { clearTimeout(t); at = null; };
    el.addEventListener('pointerdown', (e) => { fired = false; const r = e.target.closest('[data-file]'); if (!r || on || e.pointerType === 'mouse') return; at = [e.clientX, e.clientY]; t = setTimeout(() => { if (!at) return; fired = true; navigator.vibrate?.(10); begin(r.dataset.file); }, 430); });
    el.addEventListener('pointermove', (e) => { if (at && Math.hypot(e.clientX - at[0], e.clientY - at[1]) > 9) off(); }); el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); };
  const tick = (f) => (on ? h('span.so-check', { key: 'c', class: picked.has(f.id) && 'on' }, icon('check')) : null);
  const card = (f, extra, q) => h('button.files-card', { ...props(f) }, tick(f), mini(f), h('span.t', label(f.name, q && keys(q)), h('small', (q && glow(quote(f, q), keys(q))) || who(app, f.who) + '，' + time.date(f.at) + (extra ? '，' + extra : ''))), h('span.r', starred(f) ? icon('star', 14) : null, o.fresh?.(f) ? h('i.files-new', { role: 'img', 'aria-label': '新的' }) : null, h('small', size(f.size))));
  const cell = (f) => h('button.files-cell', { ...props(f), 'aria-label': f.name }, mini(f), h('small', { 'data-no-hans': '' }, f.k.group === 'image' && f.v.data.t ? null : label(f.name)), o.fresh?.(f) ? h('i.files-new', { role: 'img', 'aria-label': '新的' }) : null, tick(f));
  const more = () => h('i.files-more', mount((el) => { const io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { io.disconnect(); most += 60; v.redraw(); } }, { root: v.body, rootMargin: '600px' }); io.observe(el); }, { key: 'more' + most }));
  return {
    get on() { return on; }, bar, begin, stop, hold,
    /** 清單。groups：arrange() 的結果；tabs：每一組前面插一張導卡 */
    cards(groups, { tabs = false, extra, q } = {}) { const out = []; let left = most, i = 0; for (const g of groups) { if (left <= 0) break; if (tabs && g.label) out.push(h('div.files-guide', { key: 'g' + g.key, class: 'p' + (i++ % 4) }, h('span', g.label))); for (const f of g.list.slice(0, left)) out.push(card(f, extra?.(f), q)); left -= g.list.length; } if (left < 0) out.push(more()); return out; },
    /** 縮圖：一格一張，像沖印店的小樣 */
    cells(groups) { const out = []; let left = most; for (const g of groups) { if (left <= 0) break; if (g.label) out.push(h('h3.files-day', { key: 'd' + g.key }, g.label)); out.push(h('div.files-cells', { key: 'c' + g.key }, g.list.slice(0, left).map(cell))); left -= g.list.length; } if (left < 0) out.push(more()); return out; },
    /** 資料變了：被別人刪掉的就不算選到 */
    settle() { if (!on) return; const b = box(app); let n = 0; for (const id of [...picked]) if (!b.file(id)) { picked.delete(id); n++; } if (n) bar(); }
  };
}

/** 正在放進來的：進度、先停著、繼續、不放了；一樣的、同名的在這裡問 */
export function incoming(app, into, file) {
  const q = Line.of(app), all = q.jobs.filter((j) => (file ? j.to === file : into === undefined || (j.into || null) === (into || null))); if (!all.length) return null;
  return h('div.files-in', { key: 'in', role: 'group', 'aria-label': '正在放進來' }, all.map((j) => {
    const n = j.done.length, of = j.parts.length, f = j.twin && box(app).file(j.twin), k = (t, what, kind) => h('button.so-btn.sm', { key: what, class: kind, onclick: () => q.tell(j.ver, what) }, t), ib = (glyph, t, what) => h('button.so-ib', { key: what, 'aria-label': t, onclick: () => q.tell(j.ver, what) }, icon(glyph, 19));
    const say = j.state === 'run' ? (j.meta ? size(Math.min(j.size, n / of * j.size)) + '／' + size(j.size) : '正在看是什麼檔案') : j.state === 'wait' ? (q.off ? '等網路，連上就接著放' : '排隊中') : j.state === 'pause' ? '停在 ' + Math.round(n / of * 100) + '%' : j.state === 'same' ? '一樣的檔案已經有了' + (f?.up ? '，在「' + f.up.name + '」' : '') : j.state === 'ask' ? '這裡已經有同名的檔案' : j.why;
    return h('div.files-job', { key: j.ver, class: j.state }, h('div.t', label(j.name), h('small', { role: j.state === 'stop' ? 'alert' : undefined }, say)),
      ['same', 'ask', 'stop'].includes(j.state) ? h('div.q', j.state === 'ask' ? k('當作新的一版', 'next', 'main') : null, j.state === 'same' && f ? h('button.so-btn.sm.main', { key: 'see', onclick: () => { q.tell(j.ver, 'drop'); openFile(app, f.id); } }, '看那一份') : null, j.state === 'stop' ? (j.lost ? null : k('再試一次', 'go', 'main')) : k('兩份都留', 'both'), k('不放了', 'drop', 'text')) : [j.state === 'pause' ? ib('play', '繼續', 'go') : ib('pause', '先停著', 'pause'), ib('x', '不放了', 'drop'), h('div.p', { key: 'p' }, progress(n, of, { label: j.name + '的進度' }))]);
  }));
}
