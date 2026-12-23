// 回憶拼貼：挑照片、寫幾句話 → 先排好一頁 → 自己再改 → 存成圖片。兩個人可以同時改同一頁。
//
// 資料（app.store）：collage 一頁：title 名字
//   data { layout, size, bg, say:{ title, lines }, e_<編號>: 一個元件 }
//   每個元件自己一個鍵，所以兩個人同時動不同的東西會自動合在一起；拿掉就是把那個鍵給 null。標記 like、here（誰也開著）
// 版型在 collage-layouts.mjs（純計算）、畫面在 collage-page.mjs、編輯在 collage-edit.mjs。排版是規則，不用 AI，不扣虹幣。
import { h, svg, css, icon, btn, empty, segmented, field, input, area, time } from '../social/kit.mjs';
import { pid } from '../social/net.mjs';
import { locked, lockBar } from './parts.mjs';
import { albumStore, brief, locked as shut, pickPhotos, see } from './album-photos.mjs';
import { LAYOUTS, SIZES, compose, range, relay, stuff } from './collage-layouts.mjs';
import { page } from './collage-page.mjs';
import { edit, remove, savePage } from './collage-edit.mjs';
await Promise.all([css(import.meta.url, './collage.css'), css(import.meta.url, './album.css')]);

let given = null;
/** 相冊裡選好照片再過來：先放著，拼貼打開時接手（照片那一列的編號） */
export const hand = (ids) => { given = ids; };

/** 選版型、寫標題和幾句話。o 有 data 就是替那一頁換版型。回傳要存的 { title, data } 或 null */
export async function arrange(app, photos, o = {}) {
  const old = o.data, was = old ? stuff(old) : { photos, title: '', lines: [], size: 'a' }; let kind = old?.layout || 'blank', size = was.size, title = was.title, lines = was.lines;
  const v = app.stage.push((v) => {
    v.el.classList.add('co-set'); v.title(old ? '更換版型' : '選擇版型'); const eye = see(v.body); v.on(eye.stop);
    const make = (k) => { const { bg, els } = compose(k, { photos: was.photos, title, lines, size }); return { size, bg, ...els }; };
    const write = async () => { const r = await words(app, title, lines); if (r && v.alive) { [title, lines] = r; v.redraw(); } };
    const box = h('div.co-big', { key: 'big', keep: true }); let shown = '';
    const big = () => { const W = box.clientWidth - 40, H = box.clientHeight - 22, [w, hh] = SIZES[size], key = [kind, size, title, lines, W, H].join('|'); if (W < 50 || H < 50 || key === shown) return; shown = key; box.replaceChildren(page(make(kind), { k: Math.min(W / w, H / hh), big: true })); };
    if ('ResizeObserver' in window) { const ro = new ResizeObserver(big); ro.observe(box); v.on(() => ro.disconnect()); }
    v.draw(() => {
      queueMicrotask(big); const k = 66 / 1080, all = [title, ...lines].filter(Boolean);
      return [box, h('div.co-kinds', { key: 'kinds', role: 'tablist', 'aria-label': '版型' }, LAYOUTS.map(([id, label]) => h('button', { key: id, role: 'tab', 'aria-selected': kind === id, onclick: (e) => { kind = id; v.redraw(); e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); } }, page(make(id), { k, eye }), h('small', label)))),
        h('div.co-ask', { key: 'ask' }, h('button.co-say', { class: !all.length && 'none', onclick: write, 'aria-label': '標題與文字' }, icon('pencil'), h('span.so-clip', all.length ? [...all[0]].slice(0, 9).join('') + ([...all[0]].length > 9 ? '…' : '') : '寫標題和幾句話')), segmented([['a', '4:5'], ['b', '9:16']], size, (x) => { size = x; v.redraw(); }, { name: 'co-size', label: '尺寸' }))];
    });
    v.foot(btn(old ? '套用' : '開始編輯', () => v.close({ kind }), { kind: 'main', block: true }));
  });
  if (!(await v.done)) return null;
  const o2 = { photos: was.photos, title, lines, size }; return { title: title.slice(0, 60), data: relay(old, kind, o2) };
}
async function words(app, title, lines) {
  let t = title, s = lines.join('\n');
  const l = app.stage.sheet({ title: '標題與文字', focus: !title, body: () => [field('標題', input({ value: t, max: 24, placeholder: '輸入標題', oninput: (x) => { t = x; } })), field('幾句話', area({ value: s, max: 240, rows: 4, placeholder: '一行一句，最多四句', oninput: (x) => { s = x; } }))], foot: [btn('完成', () => l.close(true), { kind: 'main', block: true })] });
  return (await l.done) === true ? [t.trim(), s.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 4)] : null;
}

/** 新的一頁：挑照片 → 選版型 → 進編輯 */
async function create(app, photos) {
  photos ||= await pickPhotos(app, { title: '選照片', min: 1, max: 12, ok: '下一步' }); if (!photos?.length) return;
  const r = await arrange(app, photos); if (!r) return;
  const q = app.store.add('collage', { title: r.title || range(photos), data: r.data }); edit(app, q.id, arrange); try { await q; } catch (e) { app.stage.fail(e); }
}

const sheets = () => h('div.co-fan', h('span', art('M14 14h76v54H14ZM14 78h34v38H14ZM56 78h34v38H56Z')), h('span', art('M16 18h72v40H16ZM16 68h72M16 80h72M16 92h50M16 104h34')), h('span', art('M20 16h64v64H20ZM32 92h40M40 104h24')));
const art = (d) => svg('svg', { viewBox: '0 0 104 130', 'aria-hidden': 'true', 'data-so': '', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg('path', { d }));

function home(app) {
  const s = app.store;
  app.page((v) => {
    const eye = see(v.body); v.on(eye.stop); let shown = 24; const go = app.run(() => create(app));
    v.title('回憶拼貼', { sub: app.room.title }); v.right(app.more());
    const off = shut(app); if (!off) v.foot(btn('新的拼貼', go, { kind: 'main', icon: 'plus' }));
    v.draw(() => {
      const all = s.list('collage', { sort: (a, b) => b.changed - a.changed }), n = document.documentElement.classList.contains('wos-wide') ? 3 : 2;
      if (!all.length) return [lockBar(app), h('div.co-zero', { key: 'zero' }, sheets(), empty({ title: '還沒有拼貼' }))];
      const w = Math.floor(((v.body.clientWidth || 390) - (n === 3 ? 56 + Math.max(0, v.body.clientWidth - 720) : 40) - 16 * (n - 1)) / n), cols = Array.from({ length: n }, () => []), tall = Array(n).fill(0);
      for (const x of all.slice(0, shown)) { const [W, H] = SIZES[x.data.size] || SIZES.a, i = tall.indexOf(Math.min(...tall)); tall[i] += H / W + .4; cols[i].push(x); }
      const who = (x) => (x.editor && x.editor !== x.author ? app.room.people.length > 2 ? '多人編輯' : '一起編輯' : x.author === pid() ? '我' : app.room.nameOf(x.author));
      return [lockBar(app), h('div.co-wall', { key: 'wall', style: { '--n': n } }, cols.map((c, i) => h('div', { key: i }, c.map((x) => h('button.co-one', { key: x.id, onclick: () => edit(app, x.id, arrange), oncontextmenu: (e) => { e.preventDefault(); act(app, x, e.currentTarget); }, 'aria-label': (x.title || '拼貼') + '，' + time.ago(x.changed) }, page(x.data, { k: w / 1080, eye }), h('b.so-clip', x.title || '未命名'), h('small', who(x) + '　' + time.ago(x.changed))))))), all.length > shown ? h('div.al-more', { key: 'more' }, btn('更多', () => { shown += 24; v.redraw(); }, { kind: 'text' })) : null];
    });
  });
}
function act(app, x, at) {
  const run = (f) => () => Promise.resolve(f()).catch((e) => app.stage.fail(e));
  app.stage.menu(at, [{ icon: 'download', label: '儲存圖片', run: run(() => savePage(app, x)) }, !locked(app) && { icon: 'send', label: '傳到聊天', run: run(() => app.share(x)) }, !locked(app) && (x.author === pid() || app.lead) && { icon: 'trash', label: '刪除', bad: true, run: run(() => remove(app, x)) }]);
}

export default {
  async open(app, item) {
    home(app); const x = item && app.store.get(item); if (x) { edit(app, x.id, arrange); return; } if (item) app.toast('這張拼貼已刪除');
    if (given) { const ids = given; given = null; try { const s = await albumStore(app), photos = ids.map((id) => s.get(id)).filter(Boolean).map(brief); if (photos.length) create(app, photos).catch((e) => app.stage.fail(e)); } catch (e) { app.stage.fail(e); } }
  },
  brief(app) { const n = app.store.list('collage').length; return n ? n + ' 張拼貼' : ''; }
};
