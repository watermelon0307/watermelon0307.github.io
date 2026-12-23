// 標籤與分組。標籤是掛在線上的行李吊牌，一個人可以有好幾張；分組是一疊有頁籤的檔案夾，一個人只在一個裡面，最多四層。
// 隱藏的好友也收在這一頁最下面。
import { h, svg, icon, btn, iconBtn, avatars, segmented, input, field, empty, waiting, broken, name, nameOf } from './kit.mjs';
import { rpc, watch } from './net.mjs';
import { contacts, pickFriends } from './share.mjs';
import { who } from './contacts.mjs';
import { go } from './go.mjs';
import { style, book, byName, press, change, label, TINTS, tree, folderPath, pickFolder } from './people.mjs';

const DEEP = 4;          // 伺服器收的層數
/** 通訊錄：先給上次的，之後別的裝置改了也會跟著變。回傳 { data, error, load, now } */
function follow(v) {
  const s = { data: book() || null, error: null };
  const load = () => contacts((d) => { s.data = d; s.error = null; if (v.alive) v.redraw(); }).catch((e) => { s.error = e; if (v.alive) v.redraw(); });
  const live = watch(['list'], load, { live: 60000 }); v.on(live.stop); v.onShow(() => { s.data = book() || s.data; v.redraw(); live.now(); });
  s.load = load; s.now = live.now; return s;
}
const seen = (data) => data.friends.filter((f) => !f.hidden);
const kids = (data, id) => data.folders.filter((x) => (x.parent || null) === id);
const under = (data, id) => [id, ...kids(data, id).flatMap((x) => under(data, x.id))];
const height = (data, id) => 1 + Math.max(0, ...kids(data, id).map((x) => height(data, x.id)));
/** 這張標籤或這個分組裡的人（隱藏的不列）。分組連底下幾層一起算 */
const inTag = (data, id) => seen(data).filter((f) => f.tags.includes(id)).sort(byName);
const inFolder = (data, id) => { const ids = new Set(under(data, id)); return seen(data).filter((f) => ids.has(f.folder)).sort(byName); };
const swap = (list, x, d) => { const l = list.map((y) => y.id), i = l.indexOf(x.id), j = i + d; if (j < 0 || j >= l.length) return null; [l[i], l[j]] = [l[j], l[i]]; return l; };

// ---------- 動作：標籤 ----------
/** 名字和顏色。t＝要改的那一張，不給就是新的。回傳編號 */
async function editTag(stage, s, t) {
  const used = new Set(s.data.tags.map((x) => x.color)), o = { name: t?.name || '', color: t?.color ?? Array.from({ length: TINTS }, (_, i) => i).find((i) => !used.has(i)) ?? 0 }; let err = '';
  const save = stage.run(async () => {
    const n = o.name.replace(/\s+/g, ' ').trim(); if (!n) return;
    if (s.data.tags.some((x) => x.name === n && x.id !== t?.id)) { err = '已經有「' + n + '」了'; l.redraw(); return; }
    const r = await rpc('tag_save', { p_id: t?.id ?? null, p_name: n, p_color: o.color }); s.now(); l.close(r.id);
  });
  const paint = () => { l.redraw(); foot(); }, foot = () => l.foot(btn(t ? '存好' : '做一張', save, { kind: 'main', block: true, disabled: !o.name.trim() }));
  const l = stage.sheet({ title: t ? '改標籤' : '新標籤', focus: !t, body: () => [h('div.pe-try', { key: 'try' }, label({ name: o.name.trim() || '標籤', color: o.color })),
    field('名字', input({ value: o.name, max: 16, placeholder: '例如 讀書會', oninput: (x) => { o.name = x; err = ''; paint(); }, onenter: save }), { error: err }),
    field('顏色', h('div.pe-inks', { role: 'radiogroup', 'aria-label': '顏色' }, Array.from({ length: TINTS }, (_, i) => h('button', { key: i, class: 'pe-c' + i, role: 'radio', 'aria-checked': o.color === i, 'aria-label': '第 ' + (i + 1) + ' 色', onclick: () => { o.color = i; paint(); } }, h('i', o.color === i && icon('check', 16))))))] });
  foot(); const id = await l.done; return typeof id === 'string' ? id : null;
}
const sortTags = async (s, ids) => { const at = new Map(s.data.tags.map((t) => [t.id, t])); s.data.tags = ids.map((id) => at.get(id)); try { await rpc('people_sort', { p_kind: 'tag', p_ids: ids }); } finally { s.now(); } };
async function dropTag(stage, s, t, back) {
  const order = s.data.tags.map((x) => x.id), members = s.data.friends.filter((f) => f.tags.includes(t.id)).map((f) => f.id);
  await rpc('tag_drop', { p_id: t.id }); s.data.tags = s.data.tags.filter((x) => x.id !== t.id); s.now(); back?.();
  stage.toast('「' + t.name + '」拿掉了', { action: { label: '復原', run: async () => { try { const r = await rpc('tag_save', { p_name: t.name, p_color: t.color, p_members: members }); await rpc('people_sort', { p_kind: 'tag', p_ids: order.map((x) => (x === t.id ? r.id : x)) }); s.now(); } catch (e) { stage.fail(e); } } } });
}
/** 選人：隱藏的好友不會出現在清單裡，原本就在的要留著 */
async function fill(stage, s, title, has, save) {
  const all = s.data.friends.filter(has), hid = all.filter((f) => f.hidden).map((f) => f.id);
  const ids = await pickFriends(stage, { title, value: all.filter((f) => !f.hidden).map((f) => f.id), only: (f) => !f.hidden, allowEmpty: all.length > 0 }); if (!ids) return;
  await save([...ids, ...hid]); s.now();
}

// ---------- 動作：分組 ----------
async function nameFolder(stage, s, f, parent = null) {
  const up = f ? f.parent || null : parent;
  const n = await stage.ask({ title: f ? '改名' : parent ? '在「' + s.data.folders.find((x) => x.id === parent)?.name + '」裡加一層' : '新分組', value: f?.name || '', max: 16, placeholder: '例如 家人', ok: f ? '存好' : '加上',
    check: (x) => (kids(s.data, up).some((y) => y.name === x.trim() && y.id !== f?.id) ? '這一層已經有「' + x.trim() + '」了' : '') });
  if (!n || n === f?.name) return null;
  const r = await rpc('folder_save', { p_id: f?.id ?? null, p_name: n, p_parent: up }); s.now(); return r.id;
}
const sortFolders = async (s, ids) => { const at = new Map(s.data.folders.map((x) => [x.id, x])), set = new Set(ids); s.data.folders = [...s.data.folders.filter((x) => !set.has(x.id)), ...ids.map((id) => at.get(id))]; try { await rpc('people_sort', { p_kind: 'folder', p_ids: ids }); } finally { s.now(); } };
async function moveFolder(stage, s, f) {
  const tall = height(s.data, f.id), to = await pickFolder(stage, f.parent || null, { title: '把「' + f.name + '」搬到', none: '最外層', not: new Set(under(s.data, f.id)), full: (x) => x.depth + 1 + tall > DEEP && '會超過四層' });
  if (to === undefined || (to.id || null) === (f.parent || null)) return;
  await rpc('folder_save', { p_id: f.id, p_parent: to.id }); s.now(); stage.toast('搬到' + (to.id ? '「' + folderPath(s.data.folders, to.id) + '」' : '最外層') + '了');
}
async function dropFolder(stage, s, f, back) {
  const order = kids(s.data, f.parent || null).map((x) => x.id), inner = kids(s.data, f.id).map((x) => x.id), members = s.data.friends.filter((x) => x.folder === f.id).map((x) => x.id);
  await rpc('folder_drop', { p_id: f.id }); s.now(); back?.();
  stage.toast('「' + f.name + '」拿掉了，好友都還在', { action: { label: '復原', run: async () => { try {
    const r = await rpc('folder_save', { p_name: f.name, p_parent: f.parent || null });
    if (members.length) await rpc('folder_fill', { p_id: r.id, p_ids: members }); for (const id of inner) await rpc('folder_save', { p_id: id, p_parent: r.id });
    await rpc('people_sort', { p_kind: 'folder', p_ids: order.map((x) => (x === f.id ? r.id : x)) }); s.now(); } catch (e) { stage.fail(e); } } } });
}

const tagMenu = (stage, s, t, back) => { const run = (fn) => () => fn().catch((e) => stage.fail(e)), move = (d) => { const ids = swap(s.data.tags, t, d); return { disabled: !ids, run: run(() => sortTags(s, ids)) }; }; return [
  { icon: 'pencil', label: '名字和顏色', run: run(() => editTag(stage, s, t)) }, { icon: 'user-plus', label: '選人', run: run(() => pickTag(stage, s, t)) }, { icon: 'arrow-left', label: '往前移', ...move(-1) }, { icon: 'arrow-right', label: '往後移', ...move(1) }, '-', { icon: 'trash', label: '刪除', bad: true, run: run(() => dropTag(stage, s, t, back)) }]; };
const pickTag = (stage, s, t) => fill(stage, s, '哪些人是「' + t.name + '」', (f) => f.tags.includes(t.id), (ids) => rpc('tag_save', { p_id: t.id, p_members: ids }));
const pickInto = (stage, s, f) => fill(stage, s, '放進「' + f.name + '」', (x) => x.folder === f.id, (ids) => rpc('folder_fill', { p_id: f.id, p_ids: ids }));
const folderMenu = (stage, s, f, back) => { const run = (fn) => () => fn().catch((e) => stage.fail(e)), move = (d) => { const ids = swap(kids(s.data, f.parent || null), f, d); return { disabled: !ids, run: run(() => sortFolders(s, ids)) }; }, deep = folderPath(s.data.folders, f.id).split('／').length; return [
  { icon: 'pencil', label: '改名', run: run(() => nameFolder(stage, s, f)) }, { icon: 'user-plus', label: '選人', run: run(() => pickInto(stage, s, f)) }, { icon: 'folder-plus', label: '裡面再加一層', disabled: deep >= DEEP, run: run(() => nameFolder(stage, s, null, f.id)) },
  { icon: 'folder', label: '搬到別的分組', run: run(() => moveFolder(stage, s, f)) }, { icon: 'arrow-up', label: '往上移', ...move(-1) }, { icon: 'arrow-down', label: '往下移', ...move(1) }, '-', { icon: 'trash', label: '刪除', bad: true, run: run(() => dropFolder(stage, s, f, back)) }]; };

// ---------- 總頁 ----------
const page = (first) => async (stage) => {
  await style();
  return stage.push((v) => {
    let tab = first; const s = follow(v);
    const board = () => [h('div.pe-board', { key: 'tags' }, s.data.tags.map((t) => { const l = inTag(s.data, t.id); return h('div.pe-hang', { key: t.id, class: 'pe-c' + t.color % TINTS }, h('button', { 'aria-label': t.name + '，' + l.length + ' 位', ...(press(() => openTag(stage, t.id), (el) => stage.menu(el, tagMenu(stage, s, t)))) }, h('b.so-clip2', { 'data-no-hans': '' }, t.name), h('i', l.length ? l.length + ' 位' : '還沒有人'))); }),
      h('div.pe-hang.new', { key: '+' }, h('button', { onclick: stage.run(async () => { const id = await editTag(stage, s); if (id) openTag(stage, id); }) }, icon('plus', 20), h('span', '新標籤'))))];
    const drawer = () => [h('div.pe-files', { key: 'folders', role: 'tree', 'aria-label': '分組' }, tree(s.data.folders).map((f) => { const l = inFolder(s.data, f.id); return h('div.pe-file', { key: f.id, role: 'treeitem', 'aria-level': f.depth + 1, style: { '--deep': f.depth } },
      h('button.tab', { 'aria-label': f.name + '，' + l.length + ' 位', ...(press(() => openFolder(stage, f.id), (el) => stage.menu(el, folderMenu(stage, s, f)))) }, h('b.so-clip', { 'data-no-hans': '' }, f.name), h('i', String(l.length))), h('span.p', { 'aria-hidden': 'true' }, l.length > 0 && avatars(l.slice(0, 3), 28, 3)), iconBtn('more', f.name + ' 的更多動作', (e) => stage.menu(e.currentTarget, folderMenu(stage, s, f)))); })),
      h('button.pe-more.new', { key: '+', onclick: stage.run(() => nameFolder(stage, s, null)) }, '加一個分組')];
    v.draw(() => {
      v.title('標籤與分組', { big: true });
      if (!s.data) return s.error ? broken(s.error, s.load) : waiting();
      return [h('div.pe-seg', { key: 'seg' }, segmented([['tag', '標籤'], ['folder', '分組']], tab, (x) => { tab = x; v.redraw(); }, { label: '標籤或分組' })),
        tab === 'tag' ? (s.data.tags.length ? board() : empty({ key: 'none', icon: 'tag', title: '還沒有標籤', text: '一位好友可以貼好幾張。發動態的時候，能只給某一張看。', action: { label: '做一張', onclick: stage.run(async () => { const id = await editTag(stage, s); if (id) openTag(stage, id); }) } }))
          : s.data.folders.length ? drawer() : empty({ key: 'no', icon: 'folder', title: '還沒有分組', text: '把好友分成幾疊，通訊錄就能一疊一疊看。', action: { label: '加一個分組', onclick: stage.run(() => nameFolder(stage, s, null)) } }),
        h('nav.pe-doors.more.last', { key: 'hid' }, h('button.pe-door', { onclick: () => openHidden(stage) }, icon('eye-off'), h('span', '隱藏的好友'), h('span.end', icon('chevron-right', 16))))];
    });
    s.now();
  });
};
export const openTags = page('tag');
export const openFolders = page('folder');

// ---------- 一張標籤 ----------
function openTag(stage, id) {
  return stage.push((v) => {
    const s = follow(v), get = () => s.data?.tags.find((t) => t.id === id), shut = () => v.close(); let was = null;
    const pick = stage.run(() => pickTag(stage, s, get()));
    v.draw(() => {
      const t = get() || was; if (!t) { v.title('標籤'); return s.error ? broken(s.error, s.load) : waiting(); }
      if (!get()) { v.right(); v.foot(); return empty({ icon: 'tag', title: '這張標籤已經拿掉了' }); }
      was = t; const l = inTag(s.data, id);
      v.title(t.name); v.right(iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, tagMenu(stage, s, t, shut))));
      v.foot(btn(l.length ? '選人' : '貼到好友身上', pick, { kind: 'main', icon: 'user-plus' }));
      return [h('button.pe-tie', { key: 'tie', class: 'pe-c' + t.color % TINTS, 'aria-label': '改名字和顏色', onclick: stage.run(() => editTag(stage, s, t)) }, string(), h('span', h('b', { 'data-no-hans': '' }, t.name), h('i', l.length ? l.length + ' 位' : '還沒有人'))),
        h('div.pe-found', { key: 'who' }, l.map((f) => who(f, { tap: () => go(stage, 'friend', { id: f.id }), menu: (el) => stage.menu(el, [{ icon: 'x', label: '拿掉這張標籤', run: () => change(f, { tags: f.tags.filter((x) => x !== id) }, () => v.redraw()).catch((e) => stage.fail(e)) }]) })))];
    });
    s.now();
  });
}
/** 吊牌上的繩子：從孔穿出去，繞出畫面左邊 */
const string = () => svg('svg.cord', { viewBox: '0 0 64 96', 'aria-hidden': 'true' }, svg('path', { d: 'M46 48C34 30 18 26 0 34' }), svg('path', { d: 'M46 48C30 44 16 52 0 58' }));

// ---------- 一個分組 ----------
function openFolder(stage, id) {
  return stage.push((v) => {
    const s = follow(v), get = () => s.data?.folders.find((x) => x.id === id), shut = () => v.close(); let was = null;
    const pick = stage.run(() => pickInto(stage, s, get()));
    v.draw(() => {
      const f = get() || was; if (!f) { v.title('分組'); return s.error ? broken(s.error, s.load) : waiting(); }
      if (!get()) { v.right(); v.foot(); return empty({ icon: 'folder', title: '這個分組已經拿掉了' }); }
      was = f; const up = f.parent && folderPath(s.data.folders, f.parent), sub = kids(s.data, id), l = seen(s.data).filter((x) => x.folder === id).sort(byName);
      v.title(f.name); v.right(iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, folderMenu(stage, s, f, shut))));
      v.foot(btn('選人', pick, { kind: 'main', icon: 'user-plus' }));
      return [h('section.pe-open', { key: 'open' }, h('header', h('h2', { 'data-no-hans': '' }, f.name), up && h('p', { 'data-no-hans': '' }, up)),
        h('div.in', sub.map((x) => h('button.sub', { key: x.id, onclick: () => openFolder(stage, x.id) }, icon('folder', 19), h('b.so-clip', { 'data-no-hans': '' }, x.name), h('i', String(inFolder(s.data, x.id).length)), icon('chevron-right', 16))),
          l.length ? l.map((x) => who(x, { tap: () => go(stage, 'friend', { id: x.id }), menu: (el) => stage.menu(el, [{ icon: 'x', label: '從這裡拿出來', run: () => change(x, { folder: null }, () => v.redraw()).catch((e) => stage.fail(e)) }]) })) : h('p.no', sub.length ? '這一層沒有直接放人' : '裡面還沒有人')))];
    });
    s.now();
  });
}

// ---------- 隱藏的好友 ----------
function openHidden(stage) {
  return stage.push((v) => {
    const s = follow(v);
    v.draw(() => {
      v.title('隱藏的好友', { big: true });
      if (!s.data) return s.error ? broken(s.error, s.load) : waiting();
      const l = s.data.friends.filter((f) => f.hidden).sort(byName);
      if (!l.length) return empty({ icon: 'eye-off', title: '沒有隱藏的好友', text: '在好友頁的設定裡打開「隱藏」，那個人就會收到這裡。' });
      return [h('div.pe-found', { key: 'who' }, l.map((f) => h('div.pe-back', { key: f.id }, who(f, { tap: () => go(stage, 'friend', { id: f.id }), menu: () => {} }), btn('放回去', stage.run(async () => { await change(f, { hidden: false }, () => v.redraw()); stage.toast(nameOf(f) + ' 回到通訊錄了'); }), { small: true, kind: 'soft' })))),
        h('p.so-note.pe-quietly', { key: 'n' }, '不會出現在通訊錄和動態裡，傳來的訊息也不會跳通知。')];
    });
    s.now();
  });
}
