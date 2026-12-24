// 一個檔案：上面看得到內容，下面是一張目錄卡（檔名、種類、誰放的、收在哪裡、備註），再下面是蓋日期章的那一格：每放一版蓋一個章。
import { h, avatar, icon, iconBtn, btn, empty, pic, time } from '../../social/kit.mjs';
import { pid } from '../../social/net.mjs';
import { isNo, look, sheet, size } from './model.mjs';
import { box, choose, drop, kindLine, mayDrop, move, note, rename, share, star, starred, visits, who } from './acts.mjs';
import { Line } from './send.mjs';
import { incoming } from './pile.mjs';
import { thumbOf, takeOne, urlOf } from './take.mjs';
import { mount, screen, tape } from './play.mjs';
import { open } from './read.mjs';
import { drawer } from './drawer.mjs';

export function openFile(app, id, { nav = null } = {}) {
  const q = Line.of(app); let last = null;
  app.page((v) => {
    v.el.classList.add('files-view', 'files-one'); const get = () => box(app).file(id);
    const bar = () => { const f = get(); v.title(f ? f.up?.name || '桌上' : '檔案庫', { sub: '' }); if (!f) { v.right(null); v.foot(); return; } last = f;
      v.right(iconBtn('star', starred(f) ? '拿掉星號' : '加星號', () => star(app, f).catch((e) => app.stage.fail(e)), { on: starred(f), fill: starred(f) }), iconBtn('more', '更多', (e) => app.stage.menu(e.currentTarget, menu(get()))));
      v.foot(btn('發到聊天', app.run(() => share(app, get())), { icon: 'send' }), btn('下載', app.run(() => takeOne(app, get())), { kind: 'main', icon: 'download' })); };
    const menu = (f) => [f.k.view && !['sound', 'film'].includes(f.k.view) && { icon: 'maximize', label: '全螢幕看', run: () => open(app, f, f.v, nav) }, { icon: 'pencil', label: '改名字', run: () => rename(app, f) }, { icon: 'folder', label: '收到別的抽屜', run: () => move(app, [f]) }, { icon: 'feather', label: f.x.body ? '改備註' : '寫備註', run: () => note(app, f) }, { icon: 'upload', label: '放新的一版', run: () => fresh(f) },
      mayDrop(app, f.x) ? '-' : null, mayDrop(app, f.x) ? { icon: 'trash', label: '刪掉', sub: f.vs.length > 1 ? '連 ' + (f.vs.length - 1) + ' 個舊的版本一起' : '', bad: true, run: async () => { if (await drop(app, [f])) v.close(); } } : null];
    const fresh = (f) => choose(app, { to: f.id, into: f.up?.id || null }).catch((e) => app.stage.fail(e));
    bar(); v.on(app.store.on(bar)); v.on(q.on(() => v.redraw())); const seen = visits(app); v.on(() => { if (last && !last.up) seen.set(null); });
    v.draw(() => {
      const f = get(); if (!f) return empty({ icon: 'file', title: '這個檔案不在了', text: last ? '「' + last.name + '」剛剛被刪掉了。放的人三十天內可以放回來。' : '可能已經被刪掉了。', action: { label: '回檔案庫', onclick: () => v.close(), kind: 'ghost' } });
      const job = q.jobs.some((j) => j.id === f.id || j.to === f.id);
      return [preview(app, f, nav, v), card(app, f), slip(app, f, () => fresh(f)), job ? h('div.files-tray.flat', { key: 'job' }, incoming(app, undefined, f.id)) : null];
    });
  });
}

/** 上面那一塊：照片就是照片，文件是疊在桌上的紙，聲音影片直接能放，其他是一張寫著種類的紙 */
function preview(app, f, nav, w) {
  const { v, k } = f, d = v.data, art = thumbOf(f), go = () => open(app, f, v, nav), key = 'pv' + v.id;
  if (k.view === 'sound') return h('div.files-stage', { key }, tape(app, v, w)); if (k.view === 'film') return h('div.files-stage', { key }, screen(app, v, w));
  if (k.view === 'image') { const r = d.w ? d.w / d.h : 1.4; return h('div.files-stage', { key }, h('button.files-photo', { onclick: go, 'aria-label': '看大圖', style: { '--r': r } }, art ? pic(art, { key: 't' }) : null, v.data.s < 6e6 ? h('span.full', mount((el) => { urlOf(v).then((u) => { const im = h('img', { alt: '' }); im.decoding = 'async'; im.onload = () => im.classList.add('ok'); im.src = u; el.append(im); }, () => {}); }, { key: 'full' })) : null)); }
  const paper = art ? pic(art, { key: 't' }) : k.view === 'table' && d.x ? h('table', { key: 'g' }, peek(d.x, k.ext).map((r) => h('tr', r.map((x) => h('td', { class: isNo(x) && 'no' }, x))))) : d.x ? h('span.lines', { key: 'x', 'data-no-hans': '', 'data-audit': 'off' }, d.x) : h('span.kind', { key: 'k', class: k.tone }, h('b', (k.ext || '檔案').toUpperCase()), h('small', k.view ? k.label : '這種檔案要下載之後才能打開'));
  return h('div.files-stage', { key }, h(k.view ? 'button.files-doc' : 'div.files-doc', { onclick: k.view ? go : undefined, 'aria-label': k.view ? '打開來看' : undefined, class: [art && 'page', d.x && !art && 'text', (d.c || 1) > 1 && 'more', k.view === 'table' && 'grid'], style: art && d.w ? { '--r': d.w / d.h } : null }, paper), k.view ? h('small.files-hint', { key: 'h' }, k.view === 'zip' ? '點開看裡面有什麼' : d.c > 1 ? '點開來看，一共 ' + d.c + ' 頁' : '點開來看') : null);
}

/** 表格的開頭幾列：最多四欄六列 */
const peek = (x, ext) => { const l = x.split('\n').filter((r) => !r.startsWith('【工作表：')).slice(0, 6); return (ext === 'csv' ? sheet(l.join('\n')) : l.map((r) => r.split('\t'))).map((r) => [0, 1, 2, 3].map((i) => (r[i] || '').trim())); };

/** 檔名裡的底線、連字號後面可以換行，中文詞不要從中間斷開 */
const soft = (s) => (s.match(/[^_\-–—.]*[_\-–—.]+|[^_\-–—.]+/g) || [s]).flatMap((x, i) => (i ? [h('wbr'), x] : [x]));

/** 目錄卡 */
function card(app, f) {
  const from = f.vs.at(-1).data.g, line = (label, value, onclick, o = {}) => h(onclick ? 'button.ln' : 'div.ln', { key: label, onclick, class: o.class }, h('i', label), h('span', o.at || null, value));
  return h('article.files-catalog', { key: 'card' }, h('span.by', avatar(app.room.person(f.vs.at(-1).author), 36)), h('h2', { 'data-no-hans': '' }, soft(f.base), f.ext ? h('i', '.' + f.ext) : null),
    line('種類', kindLine(f)), line('大小', size(f.size) + (f.vs.length > 1 ? '，' + f.vs.length + ' 版一共 ' + size(f.all) : '')), line('放進來', who(app, f.vs.at(-1).author) + '，' + time.at(f.vs.at(-1).made)),
    from ? line('從聊天', (from.p ? who(app, from.p) + '在' : '') + time.date(from.t) + '傳的') : null,
    line('收在', f.up ? path(f.up) : '桌上，還沒收', f.up ? () => drawer(app, f.up.id) : () => move(app, [f], '收到哪個抽屜')), line('備註', f.x.body ? h('span.note', f.x.body) : h('em', '寫一句這是什麼'), () => note(app, f), { class: 'nt' }),
    f.k.risk ? h('p.warn', { key: 'risk' }, icon('shield-alert', 16), '這種檔案打開會執行程式。確定是誰給的、要做什麼再下載。') : null, h('i.hole', { 'aria-hidden': 'true' }));
}
const path = (n) => { const out = []; for (let k = n; k; k = k.up) out.unshift(k.name); return out.join('，裡面的'); };

/** 日期章：最新的在上面。點一版可以看、下載、換回來 */
function slip(app, f, fresh) {
  const s = app.store, tilt = [-2.2, 1.4, -.8, 2.1, -1.5];
  const act = (v, i, anchor) => app.stage.menu(anchor, [look(v.title, v.data.m).view && { icon: 'eye', label: i ? '看這一版' : '看現在這一版', run: () => open(app, f, v) }, { icon: 'download', label: '下載這一版', run: () => takeOne(app, f, v).catch((e) => app.stage.fail(e)) },
    i > 0 && { icon: 'rotate', label: '換回這一版', sub: '現在的會留著', run: () => back(v) }, v.author === pid() && { icon: 'feather', label: v.body ? '改這一版的說明' : '說明這一版改了什麼', run: async () => { const t = await app.stage.ask({ title: '這一版改了什麼', value: v.body, max: 200, placeholder: '例如：改了第二天的行程' }); if (t != null) s.save(v.id, { body: t }).catch((e) => app.stage.fail(e)); } },
    f.vs.length > 1 && mayDrop(app, v) && '-', f.vs.length > 1 && mayDrop(app, v) && { icon: 'trash', label: '刪掉這一版', bad: true, run: async () => { try { await s.drop(v.id); app.toast('刪掉了這一版', { action: { label: '復原', run: () => s.restore(v.id).catch((e) => app.stage.fail(e)) } }); } catch (e) { app.stage.fail(e); } } }]);
  const back = async (v) => { try { const { g, ...data } = v.data; await s.add('version', { parent: f.id, title: v.title, body: '換回 ' + time.date(v.made) + '的那一版', data }); app.toast('換回來了，原本的那一版還在下面。'); } catch (e) { app.stage.fail(e); } };
  return h('section.files-due', { key: 'due' }, h('h3', h('span', f.vs.length > 1 ? '放過 ' + f.vs.length + ' 版' : '只有這一版'), h('button', { onclick: fresh }, icon('upload', 17), '放新的一版')),
    h('ol', f.vs.map((v, i) => { const t = new Date(v.made); return h('li', { key: v.id }, h('button', { onclick: (e) => act(v, i, e.currentTarget), 'aria-label': (i ? '' : '現在這一版，') + who(app, v.author) + '在' + time.date(v.made) + '放的' }, h('time', { class: i ? '' : 'now', style: { rotate: tilt[(v.made / 1000 | 0) % 5] + 'deg' } }, h('b', t.getFullYear() + '.' + (t.getMonth() + 1) + '.' + t.getDate()), h('small', time.clock(v.made))), h('span.t', h('b', { 'data-no-hans': '' }, who(app, v.author)), v.body ? h('small', v.body) : v.title !== f.name && i ? h('small.so-clip', { 'data-no-hans': '' }, v.title) : null), h('span.s', size(v.data.s || 0)))); })));
}
