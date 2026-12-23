// 共同相冊：大家一起放照片與遊戲截圖。首頁照日子往回翻，也可以整理成一本一本。
//
// 資料（app.store）：
//   album  一本：title 名字、body 說明、data.cover 封面照片的編號
//   photo  一張：編號＝檔案編號；body 說明、parent 放在哪一本（沒有＝不分本）
//          data { blob, w, h, at 拍攝時間（毫秒）, shot 是截圖, f 用來認出重複的指紋 }；標記 like＝喜歡
//   note   照片下面的一句留言：parent＝照片
// 縮圖、壓縮、排隊上傳在 album-photos.mjs；看大圖在 album-view.mjs；面板在 album-add.mjs。
// 一定要成立的事：幾百張也順（只畫捲得到的日子、只拿看得到的縮圖）；拿掉一本不會跟著丟掉照片；刪掉的 30 天內找得回來。
import { h, svg, css, icon, btn, iconBtn, avatars, empty, time } from '../social/kit.mjs';
import { cache, pid } from '../social/net.mjs';
import { markCount } from './store.mjs';
import { locked, see, uploads, newest, whenOf } from './album-photos.mjs';
import { addPhotos, askMove, bin, dropPhotos, editBook, months, removeBook, savePhotos } from './album-add.mjs';
import { openPhoto } from './album-view.mjs';

const ratio = (x) => Math.max(.56, Math.min(2.1, (x.data.w || 1) / (x.data.h || 1)));

/** 把照片排成一列一列：同一列一樣高，寬度照原本的比例分；換不換列看哪一種比較接近想要的高度（sum＝一列的比例總和） */
function lines(list, sum) {
  const out = [], off = (n) => Math.abs(1 / n - 1 / sum); let row = [], n = 0;
  for (const x of list) { const r = ratio(x); if (row.length && off(n) <= off(n + r)) { out.push([row, n]); row = []; n = 0; } row.push(x); n += r; }
  if (row.length) out.push([row, n]);
  return out;
}
const drawLines = (list, sum, cell) => lines(list, sum).map(([row, n], i) => h('div.al-line', { key: 'l' + i + row[0].id }, row.map((x) => cell(x, ratio(x) / Math.max(n, sum * .6) > .6)), n < sum * .6 && h('i', { style: { flexGrow: sum * .6 - n } })));

/** 可以點開、可以長按選很多張的照片：首頁和一本相冊共用 */
function photoTools(app, v, all) {
  const eye = see(v.body); v.on(eye.stop); let sel = null, title = null;
  const t = {
    get sel() { return sel; },
    start(id, name) { if (locked(app)) return; sel = new Set(id ? [id] : []); title = name; v.ask = () => { t.stop(); return false; }; t.show(); },
    stop() { sel = null; v.ask = null; t.show(); },
    show() { v.el.classList.toggle('al-sel', !!sel); t.bar?.(); v.redraw(); },
    flip(id) { if (sel.has(id)) sel.delete(id); else sel.add(id); t.show(); },
    title: () => (sel.size ? '已選 ' + sel.size + ' 張' : title || '選照片'),
    acts() {
      const ids = [...sel], none = !ids.length, one = (glyph, label, run) => h('button', { disabled: none, onclick: app.run(run) }, icon(glyph, 22), h('span', label));
      return h('div.al-acts', one('folder', '移動', async () => { if (await askMove(app, ids)) t.stop(); }), one('download', '儲存', () => savePhotos(app, ids)), one('layers', '拼貼', async () => { if (ids.length < 2 || ids.length > 12) { app.toast('拼貼要 2 到 12 張'); return; } const { hand } = await import('./collage.mjs'); hand(ids); t.stop(); app.open('collage'); }), one('trash', '刪除', async () => { if (await dropPhotos(app, ids)) t.stop(); }));
    },
    cell(x, big = false) {
      let hold = 0, held = false, x0 = 0, y0 = 0; const img = h('img'); eye.put(img, x.data.blob, big); const off = () => clearTimeout(hold);
      return h('button.al-p', { key: x.id, keep: true, style: { flexGrow: ratio(x), aspectRatio: String(ratio(x)) }, class: [sel?.has(x.id) && 'on'], 'aria-label': (x.body || '照片') + '，' + time.date(whenOf(x)), 'aria-pressed': sel ? sel.has(x.id) : undefined,
        onclick: () => { if (held) { held = false; return; } if (sel) t.flip(x.id); else openPhoto(app, all().map((p) => p.id), x.id); },
        onpointerdown: (e) => { x0 = e.clientX; y0 = e.clientY; held = false; off(); if (!sel) hold = setTimeout(() => { held = true; navigator.vibrate?.(8); t.start(x.id); }, 420); }, onpointermove: (e) => { if (Math.hypot(e.clientX - x0, e.clientY - y0) > 8) off(); }, onpointerup: off, onpointercancel: off, onpointerleave: off,
        oncontextmenu: (e) => { e.preventDefault(); if (!sel && e.pointerType !== 'touch') t.start(x.id); } }, img, h('span.so-check', icon('check')));
    }
  };
  return t;
}

/** 正在放、沒放成的那一條 */
function uploadBar(app) {
  const q = uploads(app.room.id), live = q.live, bad = live.filter((j) => j.state === 'fail'), go = live.length - bad.length, all = q.done + live.length; if (!live.length) return null;
  return h('div.al-up', { key: 'up', role: 'status' },
    h('div.al-up-pics', live.slice(0, 5).map((j) => h('span', { key: j.id, class: [j.state === 'fail' && 'bad'] }, j.thumb ? h('img', { src: j.thumb }) : null))),
    h('div.al-up-x', h('b', go ? '上傳中 ' + (q.done + 1) + '／' + all : bad.length + ' 張上傳失敗'), go ? h('span.so-prog', h('i', { style: { width: Math.max(4, q.done / all * 100) + '%' } })) : h('small', bad[0].error)),
    !go && btn('重試', () => q.retry(), { small: true, kind: 'soft' }), !go && iconBtn('x', '取消上傳', () => q.drop(bad)));
}

/** 一本相冊的封面：左邊有書脊，沒有照片時是四個相角 */
function cover(app, b, eye, o = {}) {
  const s = app.store, list = s.list('photo', { parent: b.id }), has = list.find((x) => x.data.blob === b.data.cover) || list.sort(newest)[0], img = h('img'); if (has) eye.put(img, has.data.blob, o.big);
  return h('span.al-cover', { class: [!has && 'none'], key: 'c' + (has?.id || '') }, has ? img : corners());
}
const corners = () => [h('i'), h('i'), h('i'), h('i')];

function home(app) {
  const s = app.store, room = app.room.id, look = cache('album.look'), seenAt = cache('album.seen.' + room), q = uploads(room); let mode = look.get() || 'day', only = null, until = null, shown = 14, count = -1; const opened = new Set(), since = seenAt.get() || 0, latest = () => Math.max(0, ...s.list('photo').map((x) => x.made));
  const news = since ? s.list('photo', { where: (x) => x.author !== pid() && x.made > since, sort: (a, b) => a.made - b.made }).map((x) => x.id) : []; seenAt.set(latest());
  app.page((v) => {
    let all = []; const t = photoTools(app, v, () => all), eye = see(v.body); v.on(eye.stop);
    v.on(q.on((j) => { if (j) s.sync().catch(() => {}); if (j && !q.live.length && j.item) app.toast('已上傳 ' + q.done + ' 張', { action: { label: '發到聊天', run: () => app.share(s.get(j.id), q.done > 1 ? '新增 ' + q.done + ' 張照片' : j.body || '新增一張照片').catch((e) => app.stage.fail(e)) } }); v.redraw(); }));
    const more = app.more(() => [!locked(app) && { icon: 'folder-plus', label: '新相冊', run: () => editBook(app).then((id) => id && openBook(app, id)) }, !locked(app) && all.length > 0 && { icon: 'square-check', label: '選照片', run: () => t.start() }, { icon: 'trash', label: '最近刪除', run: () => bin(app) }]);
    t.bar = () => { v.title(t.sel ? t.title() : '共同相冊', { sub: t.sel ? '' : app.room.title }); v.right(t.sel ? iconBtn('x', '取消', () => t.stop()) : more); v.foot(t.sel ? t.acts() : locked(app) ? null : btn('新增照片', () => addPhotos(app), { kind: 'main', icon: 'image-plus' })); };
    t.bar();
    const more2 = h('div.al-end', { keep: true, key: 'end' }), io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { shown += 14; v.redraw(); } }, { root: v.body, rootMargin: '900px 0px' }); v.on(() => io.disconnect());
    const wide = () => document.documentElement.classList.contains('wos-wide');
    const filter = (e) => app.stage.menu(e.currentTarget, [[null, '全部', 'images'], ['like', '喜歡的', 'heart'], ['shot', '遊戲截圖', 'gamepad'], ...(app.room.direct ? [] : app.room.people.map((p) => [p.id, p.me ? '我' : app.room.nameOf(p.id), 'user']))].map(([k, label, glyph]) => ({ icon: glyph, label, on: only === k, run: () => { only = k; shown = 14; v.redraw(); } })));
    const jump = async () => { const m = await months(app, all.length ? s.list('photo') : []); if (m === undefined) return; until = m; shown = 14; v.redraw(); v.body.scrollTo({ top: 0 }); };

    v.draw(() => {
      const photos = s.list('photo'), last = new Map(); if (photos.length !== count) { count = photos.length; seenAt.set(latest()); } for (const x of photos) if (x.parent) last.set(x.parent, Math.max(last.get(x.parent) || 0, x.made));
      const books = s.list('album', { sort: (a, b) => (last.get(b.id) || 0) - (last.get(a.id) || 0) || b.made - a.made }), up = uploadBar(app);
      all = photos.filter((x) => (!only || (only === 'like' ? markCount(x, 'like') : only === 'shot' ? x.data.shot : x.author === only)) && (!until || whenOf(x) < until.to)).sort(newest);
      if (!photos.length && !books.length) return [up, up ? null : h('div.al-zero', { key: 'zero' }, page(), empty({ title: '還沒有照片' }))];
      const unseen = news.map((id) => s.get(id)).filter(Boolean);
      return [
        locked(app) && h('p.al-lock', { key: 'lock' }, '已不是好友，僅供查看'), up,
        unseen.length && !t.sel ? h('button.al-news', { key: 'news', onclick: () => { news.length = 0; openPhoto(app, unseen.map((x) => x.id), unseen[0].id); } }, h('span.al-fan', unseen.slice(-3).map((x) => { const img = h('img'); eye.put(img, x.data.blob); return h('i', { key: x.id }, img); })), h('b', who(app, unseen) + '新增 ' + unseen.length + ' 張'), icon('chevron-right', 16)) : null,
        books.length && !t.sel ? h('div.al-shelf', { key: 'shelf', role: 'list' }, books.map((b) => h('button.al-book1', { key: b.id, role: 'listitem', onclick: () => openBook(app, b.id) }, cover(app, b, eye), h('b.so-clip', b.title), h('small', s.list('photo', { parent: b.id }).length + ' 張'))), !locked(app) && h('button.al-book1.new', { key: 'new', onclick: () => editBook(app).then((id) => id && openBook(app, id)) }, h('span.al-cover', icon('plus', 22)), h('b', '新相冊'))) : null,
        photos.length ? h('header.al-bar', { key: 'bar' }, until || only ? h('button.al-clear', { onclick: () => { until = null; only = null; v.redraw(); } }, h('span.so-clip', [until && until.label + '以前', only && (only === 'like' ? '喜歡的' : only === 'shot' ? '遊戲截圖' : only === pid() ? '我' : app.room.nameOf(only))].filter(Boolean).join('、')), icon('x', 15)) : h('span', all.length + ' 張照片'), iconBtn('filter', '篩選', filter, { on: !!only }), iconBtn('calendar', '選擇月份', jump, { on: !!until }), iconBtn(mode === 'day' ? 'grid' : 'images', mode === 'day' ? '格狀' : '依日期', () => { mode = look.set(mode === 'day' ? 'grid' : 'day'); shown = 14; v.redraw(); })) : null,
        photos.length && !all.length ? h('p.al-none', { key: 'none' }, '沒有符合的照片') : null,
        mode === 'day' ? days(all) : grid(all), more2
      ];
    });
    const days = (list) => {
      const map = new Map(); for (const x of list) { const k = time.dayKey(whenOf(x)); if (!map.has(k)) map.set(k, []); map.get(k).push(x); }
      const keys = [...map.keys()], out = []; let year = new Date().getFullYear();
      if (keys.length > shown) io.observe(more2); else io.unobserve(more2);
      for (const k of keys.slice(0, shown)) {
        const at = time.fromKey(k), d = new Date(at), g = time.dayGap(at), mine = map.get(k), full = opened.has(k) || t.sel, few = full ? mine : mine.slice(0, mine.length > 9 ? 8 : 9), said = mine.filter((x) => x.body).slice(0, 2);
        if (d.getFullYear() !== year) { year = d.getFullYear(); out.push(h('h2.al-year', { key: 'y' + year }, year + ' 年')); }
        // 一天放很多張：大家最喜歡的（或第一張橫的）自己佔一列
        const star = few.length > 2 || (few.length > 1 && few.every((x) => ratio(x) > 1.15)) ? [...few].sort((a, b) => markCount(b, 'like') - markCount(a, 'like')).find((x) => ratio(x) > 1.15) : null, rest = star ? few.filter((x) => x !== star) : few, sum = wide() ? 3.6 : 2.15;
        out.push(h('section.al-day', { key: k }, h('header', g === 0 || g === -1 ? h('b.w', g ? '昨天' : '今天') : [h('b', String(d.getDate())), h('small', d.getMonth() + 1 + ' 月')], avatars([...new Set(mine.map((x) => x.author))].map((id) => app.room.person(id)), 22, 3)),
          h('div', star && h('div.al-line', { key: 'star' }, t.cell(star, true)), drawLines(rest, sum, t.cell), mine.length > few.length && h('button.al-rest', { onclick: () => { opened.add(k); v.redraw(); } }, '再 ' + (mine.length - few.length) + ' 張'), said.map((x) => h('p.al-words', { key: 's' + x.id }, x.body)))));
      }
      return out;
    };
    const grid = (list) => {
      const map = new Map(); let n = 0; const max = shown * 14; for (const x of list) { if (n++ >= max) break; const d = new Date(whenOf(x)), k = d.getFullYear() + '-' + d.getMonth(); if (!map.has(k)) map.set(k, []); map.get(k).push(x); }
      if (list.length > max) io.observe(more2); else io.unobserve(more2);
      return [...map].map(([k, xs]) => { const [y, m] = k.split('-'); return h('section.al-month', { key: k }, h('h2', (+y === new Date().getFullYear() ? '' : y + ' 年 ') + (+m + 1) + ' 月'), h('div.al-sq', xs.map((x) => t.cell(x)))); });
    };
  });
}
const who = (app, list) => { const ids = [...new Set(list.map((x) => x.author))]; return ids.length > 1 ? ids.length + ' 人' : app.room.nameOf(ids[0]); };

/** 一本相冊：封面照片鋪滿最上面，底下的照片照原本的比例排 */
function openBook(app, id) {
  const s = app.store;
  return app.page((v) => {
    let all = []; const t = photoTools(app, v, () => all), eye = see(v.body), q = uploads(app.room.id); let shown = 60; v.on(eye.stop); v.el.classList.add('al-book');
    v.on(q.on((j) => { if (j) s.sync().catch(() => {}); v.redraw(); }));
    v.body.addEventListener('scroll', () => v.el.classList.toggle('stuck', v.body.scrollTop > 236), { passive: true });
    const more = app.more(() => { const b = s.get(id); return !b || locked(app) ? [] : [{ icon: 'pencil', label: '編輯相冊', run: () => editBook(app, b) }, all.length > 0 && { icon: 'square-check', label: '選照片', run: () => t.start() }, { icon: 'send', label: '傳到聊天', run: () => app.share(b).catch((e) => app.stage.fail(e)) }, app.lead || b.author === pid() ? { icon: 'trash', label: '刪除相冊', bad: true, run: async () => { if (await removeBook(app, b)) v.close(); } } : null]; });
    t.bar = () => { v.title(t.sel ? t.title() : s.get(id)?.title || '相冊'); v.right(t.sel ? iconBtn('x', '取消', () => t.stop()) : more); v.foot(t.sel ? t.acts() : locked(app) ? null : btn('新增照片', () => addPhotos(app, { album: id }), { kind: 'main', icon: 'image-plus' })); };
    t.bar();
    const end = h('div.al-end', { keep: true, key: 'end' }), io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { shown += 60; v.redraw(); } }, { root: v.body, rootMargin: '900px 0px' }); v.on(() => io.disconnect());
    v.draw(() => {
      const b = s.get(id); if (!b) return empty({ title: '這本相冊已刪除' });
      if (!t.sel) v.title(b.title);
      all = s.list('photo', { parent: id, sort: newest }); v.el.classList.toggle('plain', !all.length);
      if (all.length > shown) io.observe(end); else io.unobserve(end);
      const at = all.map(whenOf), a = Math.min(...at), z = Math.max(...at), same = time.dayKey(a) === time.dayKey(z), people = [...new Set(all.map((x) => x.author))];
      return [
        h('header.al-hero', { key: 'hero' }, cover(app, b, eye, { big: true }), h('div', h('h1', b.title), h('p', all.length ? (same ? time.date(z) : time.date(a) + '－' + time.date(z)) + '　' + all.length + ' 張' : '還沒有照片'))),
        b.body || people.length > 2 ? h('div.al-about', { key: 'about' }, b.body && h('p', b.body), people.length > 2 && avatars(people.map((p) => app.room.person(p)), 26, 6)) : null,
        uploadBar(app), h('div.al-wall', { key: 'wall' }, drawLines(all.slice(0, shown), document.documentElement.classList.contains('wos-wide') ? 4 : 2.3, t.cell)), end
      ];
    });
  });
}

/** 第一次打開：一頁還沒貼照片的相冊 */
const page = () => svg('svg.al-art', { viewBox: '0 0 220 150', 'aria-hidden': 'true', 'data-so': '', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
  svg('path', { d: 'M110 34C92 22 62 20 26 26v98c36-6 66-4 84 8 18-12 48-14 84-8V26c-36-6-66-4-84 8Zm0 0v98', opacity: '.5' }),
  svg('path', { d: 'M46 58v-8h8M88 60v-8h-8M46 92v8h8M88 94v8h-8' }), svg('path', { d: 'M132 52l-1-8 8-1M174 47l-1-8-8 1M136 84l1 8 8-1M178 79l1 8-8 1' }));

export default {
  async open(app, item) {
    await css(import.meta.url, './album.css'); home(app);
    const x = item && app.store.get(item); if (x?.kind === 'album') openBook(app, x.id); else if (x?.kind === 'photo') openPhoto(app, app.store.list('photo', { sort: newest }).map((p) => p.id), x.id); else if (item) app.toast('這張照片已刪除');
  },
  brief(app) { const n = app.store.list('photo').length; return n ? n + ' 張照片' : ''; }
};
