// 好友標籤與好友分組。
//   openTags(stage)                          全部標籤，最上面一列進好友分組；openTag(stage, 編號) 一個標籤裡的人
//   openFolders(stage)                       分組：最多四層，展開收合；長按拖到別的分組，或選取之後「移到」
//   pickFolder(stage, folders, 現在的)        挑一個分組：回傳編號、null（未分組）、undefined（取消）；make：下面多一顆「新分組」，建好就選它
// 標籤一個人可以有很多個；分組像資料夾，一個人只在一個地方。兩種都只有自己看得到。
// 資料在通訊錄 rpc('contacts')，這裡改完就更新同一份快取。
import { h, svg, icon, btn, iconBtn, textBtn, avatar, avatars, row, list, section, input, field, empty, waiting, broken, name, nameOf } from './kit.mjs';
import { css } from './dom.mjs';
import { rpc, cache, watch } from './net.mjs';
import { contacts, pickFriends } from './share.mjs';
import { go } from './go.mjs';
await css(import.meta.url, './friend.css');

const COLORS = ['霧藍', '麥色', '苔綠', '豆沙', '藤紫', '陶土', '湖水', '灰'];
const book = () => cache('contacts', 2500000);
const tone = (t) => 't' + ((t.color || 0) % COLORS.length);
const sticker = (t) => svg('svg.ft-lead.' + tone(t), { viewBox: '0 0 34 24', 'aria-hidden': 'true', 'data-so': '' }, svg('path', { d: 'M11 1.5h17a4 4 0 0 1 4 4v13a4 4 0 0 1-4 4H11a4 4 0 0 1-3-1.4L1.8 14a3 3 0 0 1 0-4L8 2.9a4 4 0 0 1 3-1.4z' }), svg('circle', { cx: 9.5, cy: 12, r: 1.8 }));

/** 這兩頁都是「先給上次的，再更新」；改了東西叫 sync() */
function data(v, paint) {
  const D = { all: book().get(), error: null };
  D.sync = async () => { try { D.all = await contacts(); D.error = null; } catch (e) { D.error = e; } if (v.alive) paint(); };
  v.on(watch('list', D.sync, { first: true }).stop); v.onShow(() => { D.all = book().get() || D.all; paint(); });
  return D;
}

// ---------- 標籤 ----------
/** 名稱與顏色。回傳 { name, color } 或 null */
async function editTag(stage, t) {
  const d = { name: t?.name || '', color: t?.color || 0 }; let bad = '';
  const s = stage.sheet({ title: t ? '編輯標籤' : '新標籤', focus: true, body: () => [
    field('名稱', input({ value: d.name, max: 16, raw: true, placeholder: '同學、遊戲搭子', oninput: (x) => { d.name = x; bad = ''; }, onenter: () => ok() }), { error: bad }),
    h('div.so-fld', { key: 'color' }, h('div.lb', '顏色'), h('div.ft-colors', { role: 'radiogroup', 'aria-label': '顏色' }, COLORS.map((c, i) => h('button', { key: i, class: 't' + i, role: 'radio', 'aria-checked': d.color === i, 'aria-label': c, onclick: () => { d.color = i; s.redraw(); } }, h('i', d.color === i && icon('check'))))))
  ], foot: btn(t ? '儲存' : '下一步', () => ok(), { kind: 'main' }) });
  const ok = () => { d.name = d.name.trim(); if (!d.name) { bad = '輸入名稱'; s.redraw(); return; } s.close(d); };
  const r = await s.done; return r?.name ? r : null;
}
export function openTags(stage) {
  return stage.push((v) => {
    const D = data(v, () => v.redraw());
    const make = stage.run(async () => {
      const d = await editTag(stage); if (!d) return;
      if (D.all?.tags.some((t) => t.name === d.name)) { stage.toast('已有同名標籤'); return; }
      const { id } = await rpc('tag_save', { p_name: d.name, p_color: d.color }), on = D.all?.friends.length ? await pickFriends(stage, { title: name(d.name), ok: '加入', allowEmpty: true }) : null;
      if (on?.length) await rpc('tag_save', { p_id: id, p_members: on }); await D.sync();
    });
    v.title('好友標籤').right(iconBtn('plus', '新標籤', make));
    v.draw(() => {
      const a = D.all; if (!a) return D.error ? broken(D.error, D.sync) : waiting();
      const door = list(row({ key: 'folders', icon: 'folder', tone: 't2', title: '好友分組', value: a.folders.length ? a.folders.length + ' 個' : '', onclick: () => go(stage, 'folders') }));
      if (!a.tags.length) return [door, empty({ icon: 'tag', title: '還沒有標籤', action: { label: '新標籤', onclick: make } })];
      return [door, section('標籤', { key: 'tags' }, list(a.tags.map((t) => { const who = a.friends.filter((f) => f.tags.includes(t.id)); return row({ key: t.id, lead: sticker(t), title: name(t.name), end: h('span.ft-end', who.length > 0 && avatars(who, 26, who.length > 3 ? 3 : 4), h('span.so-row-v', String(who.length))), chevron: true, label: t.name + '，' + who.length + ' 位', onclick: () => openTag(stage, t.id) }); })))];
    });
  });
}
export function openTag(stage, id) {
  return stage.push((v) => {
    let most = 60; const D = data(v, () => paint()), it = () => D.all?.tags.find((t) => t.id === id), who = () => D.all.friends.filter((f) => f.tags.includes(id));
    const edit = stage.run(async () => {
      const on = await pickFriends(stage, { title: '編輯成員', value: who().map((f) => f.id), ok: '完成', allowEmpty: true }); if (!on) return;
      await rpc('tag_save', { p_id: id, p_members: on }); await D.sync();
    });
    const menu = (e) => stage.menu(e.currentTarget, [
      { icon: 'pencil', label: '編輯標籤', run: async () => { const d = await editTag(stage, it()); if (d) stage.run(async () => { await rpc('tag_save', { p_id: id, p_name: d.name, p_color: d.color }); await D.sync(); })(); } },
      { icon: 'trash', label: '刪除標籤', bad: true, run: async () => { if (await stage.confirm({ title: '刪除這個標籤？', text: '好友不受影響。朋友圈與狀態若指定了這個標籤，會同時失效。', ok: '刪除', danger: true })) stage.run(async () => { await rpc('tag_drop', { p_id: id }); await D.sync(); v.close(); })(); } }]);
    const paint = () => { if (D.all && !it()) { v.close(); return; } v.redraw(); };
    v.title('標籤').right(iconBtn('more', '更多', menu)); v.foot(btn('編輯成員', edit, { icon: 'user-plus' }));
    v.draw(() => {
      const t = it(); if (!t) return D.error ? broken(D.error, D.sync) : waiting(); const people = who();
      return [h('h2.ft-name', { key: 'n', class: tone(t) }, name(t.name)),
        people.length ? section(people.length + ' 位好友', { key: 'p' }, list(people.slice(0, most).map((f) => row({ key: f.id, person: f, title: name(nameOf(f)), onclick: () => go(stage, 'friend', { id: f.id }) }))), people.length > most && btn('顯示更多', () => { most += 60; v.redraw(); }, { kind: 'text', block: true })) : empty({ small: true, title: '還沒有成員' })];
    });
  });
}

// ---------- 分組 ----------
/** 攤平成一列一列，每個帶深度（0 起） */
const flat = (fs, up = null, deep = 0) => fs.filter((f) => (f.parent || null) === up).flatMap((f) => [{ ...f, deep }, ...(deep < 3 ? flat(fs, f.id, deep + 1) : [])]);
const under = (fs, id) => [id, ...fs.filter((f) => f.parent === id).flatMap((f) => under(fs, f.id))];
const height = (fs, id) => 1 + Math.max(0, ...fs.filter((f) => f.parent === id).map((f) => height(fs, f.id)));

export async function pickFolder(stage, folders, value, { title = '移到', skip = [], tall = 0, top = '未分組', make = false } = {}) {
  const add = stage.run(async () => {
    const t = await stage.ask({ title: '新分組', label: '名稱', placeholder: '大學、公司', max: 16, allowEmpty: false, raw: true, ok: '新增' }); if (!t) return;
    const { id } = await rpc('folder_save', { p_name: t }); folders.push({ id, parent: null, name: t }); s.close({ id });
  });
  const s = stage.sheet({ title, foot: make && btn('新分組', add, { icon: 'folder-plus' }), body: () => h('div.so-list.ft-tree', { role: 'radiogroup' }, h('div.ft-f', h('button.ft-open', { role: 'radio', 'aria-checked': !value, onclick: () => s.close({ id: null }) }, h('b', top), !value && icon('check'))),
    flat(folders).filter((f) => !skip.includes(f.id) && f.deep + tall < 4).map((f) => h('div.ft-f', { key: f.id, style: { '--deep': f.deep } }, h('button.ft-open', { role: 'radio', 'aria-checked': value === f.id, onclick: () => s.close({ id: f.id }) }, icon('folder'), h('b', name(f.name)), value === f.id && icon('check'))))) });
  const r = await s.done; return r && 'id' in r ? r.id : undefined;
}

export function openFolders(stage) {
  const opened = cache('folders-open', 20000), on = new Set(opened.get() || []); let picking = null, busy = null;
  return stage.push((v) => {
    const D = data(v, () => v.redraw());
    const flip = (id) => { if (on.has(id)) on.delete(id); else on.add(id); opened.set([...on]); v.redraw(); };
    const make = stage.run(async (parent) => {
      const up = typeof parent === 'string' ? parent : null, t = await stage.ask({ title: up ? '新增子分組' : '新分組', label: '名稱', placeholder: '大學、公司', max: 16, allowEmpty: false, raw: true, ok: '新增' }); if (!t) return;
      const { id } = await rpc('folder_save', { p_name: t, p_parent: up }); on.add(up || id); on.add(id); opened.set([...on]); await D.sync();
    });
    const move = async (ids, folder) => {
      const people = D.all.friends.filter((f) => ids.includes(f.id) && (f.folder || null) !== folder); if (!people.length) return;
      for (const f of people) f.folder = folder; if (folder) on.add(folder); v.redraw();
      try { for (const f of people) await rpc('friend_set', { p_friend: f.id, p_patch: { folder } }); stage.toast(people.length + ' 位已移到「' + (D.all.folders.find((f) => f.id === folder)?.name || '未分組') + '」'); } finally { await D.sync(); }
    };
    const menu = (e, f) => { const fs = D.all.folders; stage.menu(e.currentTarget, [
      f.deep < 3 && { icon: 'folder-plus', label: '新增子分組', run: () => make(f.id) },
      { icon: 'pencil', label: '重新命名', run: async () => { const t = await stage.ask({ title: '重新命名', value: f.name, max: 16, allowEmpty: false, raw: true }); if (t && t !== f.name) stage.run(async () => { await rpc('folder_save', { p_id: f.id, p_name: t, p_parent: f.parent || null }); await D.sync(); })(); } },
      { icon: 'folder', label: '移到', run: async () => { const to = await pickFolder(stage, fs, f.parent || null, { skip: under(fs, f.id), tall: height(fs, f.id), top: '最外層' }); if (to !== undefined && to !== (f.parent || null)) stage.run(async () => { await rpc('folder_save', { p_id: f.id, p_name: f.name, p_parent: to }); if (to) on.add(to); await D.sync(); })(); } },
      { icon: 'trash', label: '刪除分組', bad: true, run: async () => { if (await stage.confirm({ title: ['刪除「', name(f.name), '」？'], text: '裡面的好友與子分組會移到上一層。', ok: '刪除', danger: true })) stage.run(async () => { await rpc('folder_drop', { p_id: f.id }); await D.sync(); })(); } }]); };
    const head = () => {
      v.title(picking ? (picking.size ? '已選 ' + picking.size + ' 位' : '選擇好友') : '好友分組');
      if (picking) v.right(textBtn('取消', () => { picking = null; head(); v.redraw(); })); else v.right(D.all?.friends.length > 0 && D.all.folders.length > 0 && iconBtn('square-check', '選取', () => { picking = new Set(); head(); v.redraw(); }), iconBtn('folder-plus', '新分組', make));
      if (picking) v.foot(btn('移到', stage.run(async () => { const to = await pickFolder(stage, D.all.folders); if (to === undefined) return; const ids = [...picking]; picking = null; head(); await move(ids, to); }), { kind: 'main', disabled: !picking.size })); else v.foot();
    };
    const person = (f, deep) => row({ key: f.id, class: busy === f.id && 'lift', person: f, size: 36, title: name(nameOf(f)), checked: picking ? picking.has(f.id) : undefined, chevron: false,
      onclick: () => { if (v.el.dataset.drag) return; if (!picking) { go(stage, 'friend', { id: f.id }); return; } if (picking.has(f.id)) picking.delete(f.id); else picking.add(f.id); head(); v.redraw(); } });
    v.draw(() => {
      const a = D.all; if (!a) return D.error ? broken(D.error, D.sync) : waiting(); head();
      if (!a.folders.length) return empty({ icon: 'folder', title: '還沒有分組', text: '最多可以分四層', action: { label: '新分組', onclick: make } });
      const tree = flat(a.folders), show = new Set(tree.filter((f) => !f.parent || (() => { let p = f.parent; while (p) { if (!on.has(p)) return false; p = a.folders.find((x) => x.id === p)?.parent; } return true; })()).map((f) => f.id));
      const n = (id) => { const all = under(a.folders, id); return a.friends.filter((f) => all.includes(f.folder)).length; }, loose = a.friends.filter((f) => !f.folder || !a.folders.some((x) => x.id === f.folder));
      const group = (id, label, deep, people, count, menuFor) => [h('div.ft-f', { key: 'f' + id, 'data-folder': id, style: { '--deep': deep } }, h('button.ft-open', { 'aria-expanded': on.has(id), onclick: () => flip(id) }, icon('chevron-right', 'turn'), icon(on.has(id) ? 'folder-open' : 'folder'), h('b', label), h('span', String(count))), menuFor && !picking && iconBtn('more', '更多', (e) => menu(e, menuFor)))];
      return [h('div.so-list.ft-tree', { key: 'tree' }, tree.filter((f) => show.has(f.id)).map((f) => { const people = a.friends.filter((x) => x.folder === f.id); return [group(f.id, name(f.name), f.deep, people, n(f.id), f), on.has(f.id) && people.map((p) => h('div', { key: 'p' + p.id, 'data-friend': p.id, style: { '--deep': f.deep, position: 'relative' } }, person(p, f.deep))), on.has(f.id) && !people.length && !a.folders.some((x) => x.parent === f.id) && h('p.ft-none', { key: 'e' + f.id, style: { '--deep': f.deep } }, '還沒有好友')]; })),
        section(null, { key: 'loose' }, h('div.so-list.ft-tree', group('none', '未分組', 0, loose, loose.length), on.has('none') && loose.map((p) => h('div', { key: 'p' + p.id, 'data-friend': p.id, style: { '--deep': 0, position: 'relative' } }, person(p, 0)))))];
    });
    v.on(drag(v, stage, { find: (id) => D.all?.friends.find((f) => f.id === id), can: () => !picking && !!D.all?.folders.length, lift: (id) => { busy = id; v.redraw(); }, drop: (id, folder) => move([id], folder === 'none' ? null : folder).catch((e) => stage.fail(e)) }));
  });
}

/** 長按一位好友拖到別的分組。沒按夠久就是一般的點與捲動，不搶手勢 */
function drag(v, stage, o) {
  let id = null, t = 0, ghost = null, x0 = 0, y0 = 0, over = null, roll = 0, at = null;
  const end = () => { clearTimeout(t); cancelAnimationFrame(roll); ghost?.remove(); over?.classList.remove('over'); if (id && ghost) { o.lift(null); setTimeout(() => { delete v.el.dataset.drag; }, 60); } id = ghost = over = at = null; };
  const place = () => {
    const R = stage.root.getBoundingClientRect(), k = R.width / stage.root.offsetWidth || 1; ghost.style.transform = `translate3d(${(at.x - R.left) / k - 24}px,${(at.y - R.top) / k - 58}px,0)`;
    const hit = document.elementFromPoint(at.x, at.y)?.closest('[data-folder]'), next = hit && v.el.contains(hit) ? hit : null; if (next !== over) { over?.classList.remove('over'); over = next; over?.classList.add('over'); }
    const B = v.body.getBoundingClientRect(); cancelAnimationFrame(roll);
    const pull = at.y < B.top + 60 ? -6 : at.y > B.bottom - 60 ? 6 : 0; if (pull) roll = requestAnimationFrame(() => { if (!ghost) return; v.body.scrollTop += pull; place(); });
  };
  const down = (e) => {
    const n = e.target.closest('[data-friend]'); if (!n || e.button || !o.can()) return; end(); id = n.dataset.friend; x0 = e.clientX; y0 = e.clientY; at = { x: x0, y: y0 };
    t = setTimeout(() => { const f = o.find(id); if (!f) return; v.el.dataset.drag = '1'; ghost = h('div.ft-ghost', avatar(f, 36), name(nameOf(f))); stage.root.append(ghost); navigator.vibrate?.(8); o.lift(id); place(); }, 420);
  };
  const move = (e) => { if (!id) return; at = { x: e.clientX, y: e.clientY }; if (!ghost) { if (Math.hypot(at.x - x0, at.y - y0) > 8) end(); return; } place(); };
  const up = () => { const f = over?.dataset.folder, who = id, ok = ghost && f; end(); if (ok) o.drop(who, f); };
  const hold = (e) => { if (ghost && e.cancelable) e.preventDefault(); };
  const el = v.body, evs = [[el, 'pointerdown', down], [window, 'pointermove', move], [window, 'pointerup', up], [window, 'pointercancel', end], [el, 'contextmenu', (e) => { if (e.target.closest('[data-friend]')) e.preventDefault(); }]];
  evs.forEach(([a, n, f]) => a.addEventListener(n, f)); el.addEventListener('touchmove', hold, { passive: false });
  return () => { end(); evs.forEach(([a, n, f]) => a.removeEventListener(n, f)); el.removeEventListener('touchmove', hold); };
}
