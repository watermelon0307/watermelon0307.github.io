// 整張表格：標題列和第一欄固定、點標題排序、複製到試算表、存成共享資料庫的一張表。
import { h, icon, iconBtn, copy } from '../../social/kit.mjs';
import { ready, inline } from './view.mjs';
import { numeric, order, tsv } from './cells.mjs';

/** t：排版器給的表格 { head, rows, align, raw }；o：{ room 存進哪個聊天室的共享資料庫, edit(raw, align) 拿來改 } */
export async function openTable(stage, t, o = {}) {
  await ready(); const body = t.raw.slice(1), bare = t.raw[0].every((c) => !c.trim()), nums = numeric(t.raw); let by = -1, dir = 1;
  const side = (n) => t.align[n] || (nums[n] ? 'r' : ''), kit = { sp: { n: 0 } };
  // 每一格先做好，排序只是換位置：捲動的地方和已經看過的隱藏文字都還在
  const rows = t.rows.map((r) => h('tr', r.map((k, n) => h(n ? 'td' : 'th', { class: side(n), scope: n ? undefined : 'row' }, h('p', inline(k, kit))))));
  return stage.push((v) => {
    v.el.classList.add('ri-full'); v.title('表格', { sub: body.length + ' 列 ' + t.head.length + ' 欄' + (body.length > 1 && !bare ? '，點標題排序' : '') });
    // 複製的是現在看到的順序
    const seen = () => (by < 0 ? body : order(body, by, dir).map((i) => body[i]));
    v.right(iconBtn('copy', '複製到試算表', async () => stage.toast((await copy(tsv(bare ? seen() : [t.raw[0], ...seen()]))) ? '複製好了，可以貼到試算表' : '這個瀏覽器不讓複製')),
      (o.edit || o.room) && iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [o.edit && { label: '拿來改', sub: '改好再傳一張新的', icon: 'pencil', run: () => o.edit(t.raw, t.align) }, o.room && { label: '存到共享資料庫', sub: '大家一起接著填', icon: 'table', run: async () => { stage.toast('正在存到共享資料庫'); try { const id = await keepTable(o.room, { grid: t.raw }); if (v.alive) o.kept?.(id); } catch (x) { stage.fail(x); } } }])));
    const sort = (n) => { if (by !== n) { by = n; dir = 1; } else if (dir === 1) dir = -1; else { by = -1; dir = 1; } v.redraw.now(); };
    v.draw(() => h('div.ri-sheet.ri', { tabindex: '0', role: 'region', 'aria-label': '表格內容' }, h('table', !bare && h('thead', h('tr', t.head.map((k, n) => h('th', { scope: 'col', class: side(n), 'aria-sort': by === n ? (dir > 0 ? 'ascending' : 'descending') : undefined }, h('button', { onclick: () => sort(n), 'aria-label': '照「' + (t.raw[0][n] || '第 ' + (n + 1) + ' 欄') + '」排序' }, h('span', inline(k, { ...kit, flat: true })), by === n && icon(dir > 0 ? 'arrow-up' : 'arrow-down')))))), h('tbody', (by < 0 ? body.map((_, i) => i) : order(body, by, dir)).map((i) => rows[i])))));

  });
}
/** 變成共享資料庫（小程式 table）的一張表。欄位的類型用猜的；回傳那張表的 id */
export async function keepTable(room, { grid }) {
  const bare = grid[0].every((c) => !c.trim()), nums = numeric(grid);
  const [{ MiniStore }, { Sheet, newId }, { guess }] = await Promise.all([import('../../mini/store.mjs'), import('../../mini/table/model.mjs'), import('../../mini/table/csv.mjs')]);
  const store = new MiniStore(room, 'table'), body = grid.slice(1), kind = (n) => { const g = guess(body.map((r) => r[n] || '')); return nums[n] && g === 'text' ? 'num' : g === 'one' ? 'text' : g; };
  await store.open();
  try {
    const cols = grid[0].map((c, n) => ({ id: n ? newId() : 't', n: (bare ? '' : c.trim().slice(0, 24)) || (n ? '第 ' + (n + 1) + ' 欄' : '名稱'), t: kind(n), o: (n + 1) * 1024 })), data = Object.fromEntries(cols.map((c) => ['c:' + c.id, c.id === 't' ? { n: c.n } : { n: c.n, t: c.t, o: c.o }]));
    const title = (bare ? '聊天裡的表格' : cols[0].n + '、' + (cols[1]?.n || '') + (cols.length > 2 ? '…' : '')).replace(/、$/, '').slice(0, 40), item = await store.add('sheet', { title, data, pos: store.after(store.list('sheet')) });
    const sh = new Sheet({ store, room: { people: [] } }, item.id);
    try { await sh.bulk(body.map((r) => { const v = {}; cols.forEach((c, n) => { const real = sh.col(c.id), x = real && sh.parse(real, r[n] || ''); if (x != null && x !== '') v[c.id] = x; else if (r[n]?.trim() && c.id === 't') v.t = r[n].trim(); }); return v; }).filter((v) => Object.keys(v).length)); } finally { sh.off(); }
    return item.id;
  } finally { store.close(); }
}
