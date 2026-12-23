// 一列打開來的樣子：像一張登記卡。上面是圖和名稱，下面一欄一行，改了就存，不用按儲存。
import { h, icon, btn, iconBtn, empty, time, name } from '../../social/kit.mjs';
import { toText } from './formula.mjs';
import { face, glyph, thumb, openLink } from './face.mjs';
import { editCell, starPick, tally, addPics, seePics, editLink } from './edit.mjs';

export function openRow(ctx, id, o = {}) {
  const { app, sh } = ctx, stage = app.stage; let last = null;
  return app.page((v) => {
    const typing = new Map(), timers = new Map();   // 正在打的字先留在這裡：別人同時改別格，不會把它蓋掉
    const base = new Map(), save = (c) => { clearTimeout(timers.get(c.id)); if (!typing.has(c.id)) return; const t = typing.get(c.id), row = sh.row(id), was = base.get(c.id) || row; typing.delete(c.id); base.delete(c.id); if (row && t !== sh.say(was, c, true)) ctx.put(was, c, t); };
    const type = (c, t) => { if (!typing.has(c.id)) base.set(c.id, sh.row(id)); typing.set(c.id, t); clearTimeout(timers.get(c.id)); timers.set(c.id, setTimeout(() => save(c), 1600)); };
    v.on(() => { for (const cid of [...typing.keys()]) { const c = sh.col(cid); if (c) save(c); } });
    const go = (d) => { const list = ctx.look().rows, i = list.findIndex((r) => r.id === id), r = list[i + d]; if (!r) return; for (const cid of [...typing.keys()]) save(sh.col(cid)); id = r.id; v.body.scrollTop = 0; v.redraw.now(); feet(); };
    const feet = () => { const list = ctx.look().rows, i = list.findIndex((r) => r.id === id); if (list.length < 2 || i < 0) { v.foot(); return; } v.foot(h('div.tbl-turn', btn('上一列', () => go(-1), { icon: 'chevron-left', kind: 'text', disabled: i <= 0 }), h('span.so-num', i + 1 + ' / ' + list.length), btn('下一列', () => go(1), { kind: 'text', disabled: i >= list.length - 1, class: 'next', icon: 'chevron-right' }))); };
    v.title(sh.item?.title || '表格'); v.el.classList.add('tbl-form');
    v.right(ctx.more(() => { const row = sh.row(id); return row ? ctx.rowMenu(row, () => v.close(), true).filter(Boolean) : []; }));
    const control = (row, c) => {
      const val = sh.raw(row, c), sheetFor = (body, label) => h('button.tbl-v', { 'aria-label': c.n + '：' + (sh.say(row, c) || '沒有填'), onclick: () => editCell(ctx, sh.row(id) || row, c) }, body || h('span.tbl-hint', label));
      if (c.t === 'text') return h('textarea.tbl-in1', { value: typing.get(c.id) ?? sh.say(row, c, true), rows: 1, maxlength: 2000, placeholder: '寫在這裡', 'aria-label': c.n, 'data-no-hans': '', ref: tall, oninput: (e) => { tall(e.currentTarget); type(c, e.currentTarget.value); }, onblur: () => save(c) });
      if (c.t === 'num') { const t = typing.get(c.id) ?? sh.say(row, c, true); return h('span.tbl-num', { style: { '--n': t.length || 1 } }, h('input.tbl-in1', { value: t, inputmode: 'decimal', placeholder: '0', 'aria-label': c.n, autocomplete: 'off', enterkeyhint: 'done', oninput: (e) => { e.currentTarget.parentNode.style.setProperty('--n', e.currentTarget.value.length || 1); type(c, e.currentTarget.value); }, onblur: () => save(c), onkeydown: (e) => { if (e.key === 'Enter') e.currentTarget.blur(); } }), c.u && h('span.u', { 'aria-hidden': 'true' }, h('small', c.u))); }
      if (c.t === 'check') return h('button.tbl-v', { role: 'checkbox', 'aria-checked': !!val, 'aria-label': c.n, onclick: () => ctx.put(row, c, !val, true) }, h('span.so-check.sq', { class: val && 'on' }, icon('check')));
      if (c.t === 'star') return starPick(val, (n) => ctx.put(row, c, n, true)); if (c.t === 'tally') return tally(ctx, row, c, () => v.redraw());
      if (c.t === 'calc') return h('div.tbl-v.tbl-calc', face(sh, row, c, true) || h('span.tbl-hint', '還沒有數字可以算'), h('small', c.run.error || toText(c.f, sh.cols)));
      if (c.t === 'link') return val ? h('div.tbl-v', h('button.tbl-go', { onclick: () => openLink(val.u) }, face(sh, row, c), icon('external-link', { style: { '--i': '14px' } })), iconBtn('pencil', '改網址', () => editLink(ctx, row, c))) : sheetFor(null, '貼上網址');
      if (c.t === 'pic') return h('div.tbl-pics', (val || []).map((b, i) => h('button', { key: b.b, 'aria-label': '看第 ' + (i + 1) + ' 張', onclick: () => seePics(ctx, row, c, i) }, thumb(b))), (val || []).length < 9 && h('button.add', { key: 'add', 'aria-label': '加圖片', onclick: app.run(() => addPics(ctx, row, c)) }, icon('image-plus')));
      return sheetFor(val != null && face(sh, row, c, true), { one: '選一個', many: '選幾個', date: '選日期', who: '選人' }[c.t]);
    };
    const tall = (el) => requestAnimationFrame(() => { if (el.isConnected) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } });
    v.draw(() => {
      const row = sh.row(id); if (!row) return empty({ icon: 'table', title: '這一列已經不在了', text: '可能剛剛被別人刪掉。', action: { label: '回到表格', onclick: () => v.close(), kind: 'ghost' } });
      last = row; const cols = sh.cols, t = cols[0], cover = cols.find((c) => c.t === 'pic' && sh.raw(row, c)), shots = cover && sh.raw(row, cover);
      const side = cover && shots.length === 1 && (shots[0].w || 1) / (shots[0].h || 1) < 1.05;   // 一張直的圖（封面）：名稱放它旁邊
      return h('div.tbl-card', { class: [cover && 'has', side && 'side'] },
        cover && h('div.tbl-hero', { key: 'hero' }, shots.map((b, i) => h('button', { key: b.b, style: { aspectRatio: String(Math.max(.62, Math.min(1.8, b.w / b.h || 1))) }, 'aria-label': '看大圖', onclick: () => seePics(ctx, row, cover, i) }, thumb(b)))),
        h('div.tbl-sheet', { key: 'sheet' },
          h('textarea.tbl-title', { key: 't', value: typing.get('t') ?? row.title, rows: 1, maxlength: 120, placeholder: t.n, 'aria-label': t.n, 'data-no-hans': '', enterkeyhint: 'done', ref: tall, oninput: (e) => { tall(e.currentTarget); type(t, e.currentTarget.value); }, onblur: () => save(t), onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.currentTarget.blur(); } } }),
          h('dl.tbl-dl', cols.slice(1).filter((c) => c !== cover).map((c) => h('div', { key: c.id, data: { col: c.id } }, h('dt', icon(glyph(c.t), { style: { '--i': '15px' } }), h('span', c.n)), h('dd', control(row, c))))),
          cover && h('dl.tbl-dl.more', { key: 'pics' }, h('div', h('dt', icon('image', { style: { '--i': '15px' } }), h('span', cover.n)), h('dd', control(row, cover)))),
          h('p.tbl-by', { key: 'by' }, name(app.room.nameOf(row.x.author)), ' 加的', row.x.editor && row.x.changed - row.x.made > 60000 && ['，', name(app.room.nameOf(row.x.editor)), ' ' + time.ago(row.x.changed) + '改過'])));
    });
    feet();
    if (o.focus) setTimeout(() => { const f = o.focus === 't' ? v.inner.querySelector('.tbl-title') : v.inner.querySelector(`[data-col="${CSS.escape(o.focus)}"] :is(input,textarea,button)`); f?.scrollIntoView({ block: 'center' }); f?.focus(); }, 340);
  });
}
