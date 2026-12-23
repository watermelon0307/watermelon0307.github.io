// 個人表情包：分組、上傳、排序、改名、分享給朋友。資料在 sticker-box.mjs，修圖在 sticker-edit.mjs。
//   packsPane({ stage, v, redraw })          裝扮間的「表情」那一格
//   openPack(stage, { id })                  一包（自己的可以改；別人的可以整包收下）
//   addStickers(stage, 包｜null, [檔案…])     挑圖 → 看一眼 → 放進去
import { h, btn, css, empty, broken, icon, iconBtn, list, name, row, section, switchRow, waiting } from '../social/kit.mjs';
import { mediaURL, pick } from '../social/media.mjs';
import { rpc, uuid } from '../social/net.mjs';
import { shareCard } from '../social/share.mjs';
import { add, art, box, change, prepare } from './sticker-box.mjs';
await css(import.meta.url, './packs.css');

const peek = (p) => h('span.sk-pk', { class: p.items.length < 2 && 'one' }, p.items.length ? p.items.slice(0, 4).map((s) => art(s)) : icon('smile', 22));
let err = null, asked = 0;
export function packsPane({ stage, v, redraw }) {
  if (!v.__stk) { v.__stk = 1; v.on(box.on(redraw)); }
  if (Date.now() - asked > 4000) { asked = Date.now(); box.pull().then(() => { err = null; redraw(); }, (e) => { err = e; redraw(); }); }
  const d = box.get(); if (!d) return err ? broken(err, () => { asked = 0; err = null; redraw(); }) : waiting();
  const make = async () => { const n = await stage.ask({ title: '新的一包', placeholder: '例如：上班用', max: 20, ok: '建立', allowEmpty: false }); if (!n) return; const id = uuid(); box.keep(await rpc('sticker_pack_save', { p_id: id, p_name: n })); openPack(stage, { id }); };
  const ai = stage.run(async () => { const m = await import('./sticker-ai.mjs'); m.drawSticker(stage).catch((e) => stage.fail(e)); });   // 只等程式載好，不等面板關掉，不然按鈕一直在轉
  const line = (p) => row({ key: p.id, lead: peek(p), title: name(p.name), sub: p.count + ' 張' + (p.mine ? (p.hush ? '・審核中' : p.share ? '・可分享' : '') : p.owner.name && '・' + p.owner.name), class: 'sk-row', onclick: () => openPack(stage, { id: p.id }) });
  if (!d.mine.length && !d.kept.length) return h('div.of-emp', { key: 'no' }, h('div.sk-hint', icon('smile', 34)), h('p', '還沒有自己的表情'), h('div.sk-two', btn('上傳圖片', stage.run(() => addStickers(stage, null)), { kind: 'main', icon: 'upload', small: true }), btn('AI 生成', ai, { icon: 'sparkles', small: true })));
  return [h('div.sk-act', { key: 'act' }, btn('上傳', stage.run(() => addStickers(stage, null)), { kind: 'main', icon: 'upload', small: true }), btn('AI 生成', ai, { icon: 'sparkles', small: true }), btn('新的一包', stage.run(make), { icon: 'plus', small: true })), d.mine.length > 0 && section('我的', { key: 'mine', more: d.mine.length > 1 && { label: '排序', onclick: () => sortPacks(stage) } }, list(d.mine.map(line))), d.kept.length > 0 && section('收下的', { key: 'kept' }, list(d.kept.map(line)))];
}
function sortPacks(stage) {
  let ids = box.get().mine.map((p) => p.id); const s = stage.sheet({ title: '排序', body: () => list(ids.map((id, i) => { const p = box.get().mine.find((x) => x.id === id); return p && row({ key: id, lead: peek(p), title: name(p.name), class: 'sk-row', end: h('span.sk-ud', iconBtn('chevron-up', '往上', () => { if (i) { ids.splice(i - 1, 0, ids.splice(i, 1)[0]); s.redraw(); } }, { disabled: !i }), iconBtn('chevron-down', '往下', () => { ids.splice(i + 1, 0, ids.splice(i, 1)[0]); s.redraw(); }, { disabled: i === ids.length - 1 })) }); })), foot: () => btn('完成', stage.run(async () => { await change('packs', ids); s.close(); }), { kind: 'main', block: true }) });
}

export function openPack(stage, { id }) {
  return stage.push((v) => {
    let p = null, err = null, edit = false; const on = new Set(); let order = null;
    const find = () => { const d = box.get(); return d && [...d.mine, ...d.kept].find((x) => x.id === id); };
    const load = async () => { err = null; const had = find(); if (had) p = had; v.redraw(); try { await box.pull(true); p = find() || await rpc('sticker_pack', { p_id: id }); } catch (e) { if (e.code !== 'NET' || !p) { p = null; err = e; } } if (v.alive) v.redraw(); };
    v.on(box.on(() => { const x = find(); if (x) { p = x; order = null; for (const s of on) if (!x.items.some((i) => i.id === s)) on.delete(s); } if (v.alive) v.redraw(); }));
    const save = async (o) => box.keep(await rpc('sticker_pack_save', { p_id: id, p_name: p.name, ...o }));
    const rename = async () => { const n = await stage.ask({ title: '這包的名字', value: p.name, max: 20, allowEmpty: false }); if (n && n !== p.name) await save({ p_name: n }); };
    const drop = async () => { if (!await stage.confirm({ title: '刪掉「' + p.name + '」', text: '裡面的 ' + p.count + ' 張表情都會刪除，' + (p.fans ? '收下這包的 ' + p.fans + ' 位朋友也會看不到，' : '') + '不能復原。聊天裡傳過的還在。', ok: '刪除', danger: true })) return; box.keep(await rpc('sticker_pack_drop', { p_id: id })); v.close(); stage.toast('刪掉了'); };
    const share = async () => { if (!p.count) return stage.toast('先放幾張表情'); if (!p.share) { if (!await stage.confirm({ title: '分享這包', text: '收到的人可以整包收下、傳給別人用，包裡的圖他們都看得到。之後可以關掉。', ok: '分享' })) return; await save({ p_share: true }); } await shareCard(stage, { t: 'stickers', id }, '[表情包] ' + p.name); };
    const keep = async (yes) => { const r = await rpc('sticker_pack', { p_id: id, p_keep: yes }); if (yes) p = r; await box.pull(true).catch(() => {}); if (!yes) { stage.toast('拿掉了'); return v.close(); } stage.toast('收下了，聊天時點表情就有'); v.redraw(); };
    const one = (s) => {
      const url = () => mediaURL(s.m), l = stage.sheet({ title: s.name || '表情', body: [h('div.sk-big', art(s, { size: 168 })), p.mine && list(
        row({ icon: 'pencil', title: '名字', value: s.name || '沒有', onclick: async () => { l.close(); const n = await stage.ask({ title: '表情的名字', value: s.name, max: 20, placeholder: '例如：收到' }); if (n != null) change('name', [s.id], n).catch((e) => stage.fail(e)); } }),
        !s.anim && row({ icon: 'crop', title: '修圖', onclick: async () => { l.close(); try { const r = await editSticker(stage, { url: await url(), name: s.name }); if (!r) return; await add(id, [{ ...r, name: r.name || s.name }]); const x = find(), last = x.items[x.items.length - 1], ids = x.items.map((i) => i.id).filter((i) => i !== last.id && i !== s.id); ids.splice(x.items.findIndex((i) => i.id === s.id), 0, last.id); await change('drop', [s.id]); await change('sort', ids); } catch (e) { stage.fail(e); } } }),
        row({ icon: 'chevron-up', title: '移到最前面', chevron: false, onclick: async () => { l.close(); try { await change('sort', [s.id, ...p.items.map((i) => i.id).filter((i) => i !== s.id)]); } catch (e) { stage.fail(e); } } }),
        row({ icon: 'trash', title: '刪除', bad: true, onclick: async () => { l.close(); if (await stage.confirm({ title: '刪掉這張表情', text: '從這包移除，不能復原。聊天裡傳過的還在。', ok: '刪除', danger: true })) change('drop', [s.id]).catch((e) => stage.fail(e)); } }))] });
    };
    const menu = (b) => stage.menu(b, p.mine ? [{ icon: 'pencil', label: '改名', run: () => stage.run(rename)() }, { icon: 'grip', label: '整理', run: () => { edit = true; v.redraw(); } }, '-', { icon: 'trash', label: '刪掉這包', bad: true, run: () => stage.run(drop)() }] : [p.got && { icon: 'x', label: '拿掉這包', run: () => stage.run(() => keep(false))() }, { icon: 'flag', label: '檢舉', bad: true, run: async () => { const { go } = await import('../social/go.mjs'); go(stage, 'report', { user: p.owner, kind: 'stickers', ref: p.id, name: p.name }); } }]);
    const move = async () => { const to = await stage.choose({ title: '移到', items: box.get().mine.filter((x) => x.id !== id).map((x) => ({ id: x.id, title: x.name, sub: x.count + ' 張', icon: 'folder' })) }); if (!to) return; await change('move', p.items.filter((s) => on.has(s.id)).map((s) => s.id), to); on.clear(); };
    // 長按之後拖著走：短按是勾選，直接滑是捲動
    let drag = null, timer = 0; const items = () => (order || p.items);
    const down = (s) => (e) => { if (!edit || e.button) return; const el = e.currentTarget; drag = { s, on: false, x: e.clientX, y: e.clientY, el }; clearTimeout(timer); timer = setTimeout(() => { if (drag) { drag.on = true; order = [...p.items]; el.classList.add('lift'); try { el.setPointerCapture(e.pointerId); } catch { /* 已經放開 */ } } }, e.pointerType === 'mouse' ? 120 : 260); };
    const moving = (e) => { if (!drag) return; if (!drag.on) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) { clearTimeout(timer); drag = null; } return; } const t = document.elementsFromPoint(e.clientX, e.clientY).map((x) => x.closest?.('.sk-c[data-id]')).find((x) => x && x !== drag.el); if (!t) return; const a = order.findIndex((s) => s.id === drag.s.id), b = order.findIndex((s) => s.id === t.dataset.id); if (a < 0 || b < 0 || a === b) return; order.splice(b, 0, order.splice(a, 1)[0]); v.redraw.now(); };
    const up = () => { clearTimeout(timer); const x = drag; drag = null; if (!x?.on) return; x.el.classList.remove('lift'); x.el.__skip = 1; setTimeout(() => { x.el.__skip = 0; }, 60); const ids = order.map((s) => s.id); change('sort', ids).catch((e) => { order = null; v.redraw(); stage.fail(e); }); };
    v.draw(() => {
      v.title(p?.name || '表情包', { sub: p && !p.mine && p.owner.name ? p.owner.name + ' 的' : '' });
      if (!p) { v.right(); v.foot(); return err ? (err.code === 'LINK_NOT_FOUND' ? empty({ icon: 'smile', title: '這包已經不分享了' }) : broken(err, load)) : waiting(); }
      v.right(edit ? h('button.so-tb', { onclick: () => { edit = false; on.clear(); v.redraw(); } }, '完成') : iconBtn('more', '更多', (e) => menu(e.currentTarget)));
      if (edit) v.foot(btn('移到別包', stage.run(move), { disabled: !on.size || box.get().mine.length < 2 }), btn('刪除' + (on.size ? '（' + on.size + '）' : ''), stage.run(async () => { if (!await stage.confirm({ title: '刪掉 ' + on.size + ' 張', text: '從這包移除，不能復原。', ok: '刪除', danger: true })) return; await change('drop', [...on]); on.clear(); }), { kind: 'bad', disabled: !on.size }));
      else if (p.mine) v.foot(btn('分享', stage.run(share), { icon: 'send' }), btn('加圖', stage.run(() => addStickers(stage, id)), { kind: 'main', icon: 'plus' }));
      else v.foot(p.got ? btn('傳給好友', stage.run(() => shareCard(stage, { t: 'stickers', id }, '[表情包] ' + p.name)), { icon: 'send', disabled: !p.share }) : btn('整包收下', stage.run(() => keep(true)), { kind: 'main', icon: 'download' }));
      if (!p.items.length) return empty({ icon: 'image-plus', title: '這包還是空的' });
      return [h('div.sk-g', { key: 'g', class: edit && 'edit', onpointermove: moving, onpointerup: up, onpointercancel: up, ontouchmove: (e) => { if (drag?.on) e.preventDefault(); } }, items().map((s) => h('button.sk-c', { key: s.id, data: { id: s.id }, 'aria-label': s.name || '表情', 'aria-pressed': edit ? on.has(s.id) : undefined, onpointerdown: down(s), oncontextmenu: (e) => edit && e.preventDefault(), onclick: (e) => { if (e.currentTarget.__skip) return; if (!edit) return one(s); if (on.has(s.id)) on.delete(s.id); else on.add(s.id); v.redraw(); } }, art(s), edit && on.has(s.id) && h('i.ck', icon('check', 13))))),
        p.mine && !edit && h('div.of-end', { key: 'opt' }, list(switchRow({ title: '允許整包收藏', sub: p.hush ? '被檢舉，審核中' : p.fans ? p.fans + ' 人收下' : '', on: p.share, onchange: (x) => save({ p_share: x }).catch((e) => { stage.fail(e); v.redraw(); }) })))];
    });
    load();
  });
}

/** 挑圖 → 一張張看過、修過 → 放進去 */
export async function addStickers(stage, to, files) {
  const fs = files || await pick({ accept: 'image/png,image/webp,image/gif,image/jpeg,image/avif,image/heic', multi: true }); if (!fs.length) return null;
  let items = null; const bad = [], read = async () => { const out = []; for (const f of fs.slice(0, 40)) { try { out.push({ ...(await prepare(f)), key: uuid(), name: '' }); } catch (e) { bad.push(e.message); } } return out; };
  let into = to, busy = 0; const mine = () => box.get()?.mine || [];
  const v = stage.push((v) => {
    v.title('加進表情包', { sub: '點一張可以裁切、去背景、加字' });
    const go = async () => { busy = .01; v.redraw(); try { const was = new Set(mine().flatMap((p) => p.items.map((s) => s.id))), r = await add(into, items, (n, all) => { busy = n / all; v.redraw(); }); v.close(r.mine.flatMap((p) => p.items).filter((s) => !was.has(s.id))); stage.toast('放好了 ' + items.length + ' 張'); } finally { busy = 0; if (v.alive) v.redraw(); } };
    const fix = async (x) => { if (x.anim) return stage.toast('會動的圖不能裁切'); const r = await editSticker(stage, { url: x.url, name: x.name }); if (r) { Object.assign(x, r, { key: uuid() }); v.redraw(); } };
    Promise.all([read(), box.get() ? null : box.pull().catch(() => {})]).then(([r]) => { if (!v.alive) return; if (!r.length) { stage.toast(bad[0] || '沒有可以用的圖'); return v.close(null); } if (bad.length) stage.toast(bad.length + ' 張沒放進來：' + bad[0]); else if (fs.length > 40) stage.toast('一次最多 40 張，先放前 40 張'); items = r; into ||= mine()[0]?.id || null; v.redraw(); });
    v.draw(() => {
      if (!items) return waiting('讀取圖片…');
      v.foot(btn(busy ? '上傳中 ' + Math.round(busy * 100) + '%' : '放進去（' + items.length + '）', stage.run(go), { kind: 'main', disabled: !!busy || !items.length }));
      const P = mine().find((p) => p.id === into);
      return [h('div.sk-g.up', { key: 'g' }, items.map((x) => h('div.sk-u', { key: x.key }, h('button.sk-c', { 'aria-label': '修這張', disabled: !!busy, onclick: () => fix(x) }, h('span.sk-a.ok', h('img', { src: x.url }))), h('button.rm', { 'aria-label': '不要這張', disabled: !!busy, onclick: () => { items.splice(items.indexOf(x), 1); if (!items.length) v.close(null); else v.redraw(); } }, icon('x', 14)), x.name && h('small', x.name)))),
        mine().length > 0 && list(row({ key: 'to', icon: 'folder', title: '放進', value: P?.name || '我的表情', disabled: !!busy, onclick: async () => { const id = await stage.choose({ title: '放進', value: into, items: [...mine().map((p) => ({ id: p.id, title: p.name, sub: p.count + ' 張', icon: 'folder' })), { id: 'new', title: '新的一包', icon: 'plus' }] }); if (!id) return; if (id === 'new') { const n = await stage.ask({ title: '新的一包', max: 20, allowEmpty: false, ok: '建立' }); if (!n) return; into = uuid(); box.keep(await rpc('sticker_pack_save', { p_id: into, p_name: n })); } else into = id; v.redraw(); } }))];
    });
  });
  return v.done;
}
const editSticker = async (...a) => (await import('./sticker-edit.mjs')).editSticker(...a);

