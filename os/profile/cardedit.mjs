// 編輯名片：名片在上面，工具在下面。點名片上哪一塊就改哪一塊，版型和配色按了馬上換，照片直接在名片上拖。
// 沒有「儲存」：停手一下就存。連不上的時候留在這台裝置，回來會補存；別的裝置先改過就問要用哪一份。
//   openCardEdit(stage, { id })               自己的一張
//   openCardEdit(stage, { fresh, replace })   剛選好用途、還沒存的一張：什麼都沒改就離開，不會留下來
import { h, icon, btn, iconBtn, textBtn, row, segmented, switchRow, range, setRange, empty, waiting, broken, explain, css, okImg } from '../social/kit.mjs';
import { rpc, watch, me, minor } from '../social/net.mjs';
import { pickPhotos, putMedia } from '../social/media.mjs';
import { pickAudience, audienceText } from '../social/audience.mjs';
import { ORDER, templates, template, inkOf, mount, recrop, cardBox, image, photoOf } from './cards/art.mjs';
import { place } from './cards/print.mjs';
import { PURPOSES, purposeOf, KINDS, MAX_FIELDS, MAX_TEXT, filled, plain, weight, spaced } from './cards/words.mjs';
import { editField, editWords, pickField } from './cards/fields.mjs';
import { drag, shift } from './cards/sort.mjs';
import { openShare } from './cards/send.mjs';
import * as my from './cards/store.mjs';

const TABS = [['look', '樣式'], ['words', '內容'], ['photo', '照片'], ['set', '設定']], four = (n) => Math.round(n * 1e4) / 1e4;
/** 有些版型的一格沒有自己的框（display: contents），用裡面的東西算 */
function rectOf(el) { const r = el.getBoundingClientRect(); if (r.width) return r; const k = [...el.children].map((x) => x.getBoundingClientRect()).filter((x) => x.width); return k.length ? { left: Math.min(...k.map((x) => x.left)), top: Math.min(...k.map((x) => x.top)), right: Math.max(...k.map((x) => x.right)), bottom: Math.max(...k.map((x) => x.bottom)) } : r; }

/** 名字、一句話只框字，不框整格 */
function wordsOf(el) { const g = document.createRange(); g.selectNodeContents(el); const r = g.getBoundingClientRect(); return r.width ? r : rectOf(el); }

export async function openCardEdit(stage, o = {}) {
  await css(import.meta.url, './cards.css');
  let card = o.fresh || my.peek()?.cards.find((c) => c.id === o.id) || null, ver = card?.ver || 0, all = null, error = null, gone = false;
  return stage.push((v) => {
    v.el.classList.add('pc-view');
    const face = h('div.pc-box.pc-lift'), mark = h('i.pc-mark', { hidden: true, 'aria-hidden': 'true' }), mat = h('div.pc-ed-m', face, mark), desk = h('div.pc-ed-d', { tabindex: '0', role: 'group', 'aria-label': '名片，點一塊就能改' }, mat);
    let tab = 'look', part = '', rev = 0, saved = 0, busy = null, timer = 0, failed = false, asking = false, stay = false, tag = '', turn = 0, sending = 0, zoom = null; const past = [], inks = new Map();

    // ---------- 畫 ----------
    const size = () => { const w = Math.min(desk.clientWidth - 48, 384) / 360, hh = (desk.clientHeight - 28) / (face.__H || 480); return { w: 360 * Math.max(.3, Math.min(w, Math.max(hh, .6))) }; };   // 很長的名片不縮到看不清楚，讓它自己捲
    const point = () => {
      const el = part && face.querySelector('[data-part="' + part + '"]'); mark.hidden = !el; if (!el) return;
      const b = face.getBoundingClientRect(), r = part.startsWith('f:') ? rectOf(el) : wordsOf(el), k = b.width / face.offsetWidth || 1; Object.assign(mark.style, { left: (r.left - b.left) / k - 5 + 'px', top: (r.top - b.top) / k - 4 + 'px', width: (r.right - r.left) / k + 10 + 'px', height: (r.bottom - r.top) / k + 8 + 'px' });
    };
    /** 面板打開的時候，把正在改的那一塊推到面板上面 */
    const lift = () => {
      const s = stage.layers.at(-1); mat.style.transform = ''; if (!s || !part || mark.hidden) return; const root = stage.root.getBoundingClientRect(), k = root.width / stage.root.offsetWidth || 1, r = mark.getBoundingClientRect(), top = (r.top - root.top) / k, low = (r.bottom - root.top) / k;
      const dy = Math.max(Math.min(0, s.el.offsetTop - 12 - low), 72 - top); if (dy < 0) mat.style.transform = 'translateY(' + dy + 'px)';
    };
    const show = async () => { if (!card || !desk.clientWidth) return; const c = card; await mount(face, c, size()); if (!v.alive || c !== card) return; mount(face, c, size()); point(); lift(); };
    const state = (t) => v.title('編輯名片', { sub: t });

    // ---------- 改、復原 ----------
    /** 改內容。why 一樣的連續修改算同一步；回傳不能改的原因或空字串 */
    function edit(patch, why = '') {
      const next = { ...card, ...patch }; if (weight(next) > MAX_TEXT && weight(next) > weight(card)) return '整張名片最多 ' + MAX_TEXT + ' 字，先刪掉一些';
      if (my.same(next, card)) return ''; if (!why || why !== tag) { past.push(my.bodyOf(card)); if (past.length > 60) past.shift(); } tag = why;
      card = next; rev++; plan(); show(); v.redraw(); return '';
    }
    const undo = () => { const old = past.pop(); if (!old) return; tag = ''; card = { ...card, ...old, src: null }; rev++; plan(); show(); v.redraw(); };

    // ---------- 存 ----------
    const plan = (ms = 900) => { clearTimeout(timer); timer = setTimeout(() => flush(), ms); if (failed) my.setDraft(card.id, { body: my.bodyOf(card), ver }); };
    async function flush(done = false) {
      clearTimeout(timer); while (busy) await busy; if (asking || !card || (rev === saved && ver && !done)) return true;
      busy = (async () => {
        const at = rev, dirty = rev !== saved || !ver; if (dirty) state('儲存中');
        try {
          const r = await my.save(card.id, { ...(dirty ? my.bodyOf(card) : {}), ...(done ? { done: true } : {}), ...(ver ? {} : { who: card.who }) }, dirty ? ver : 0);
          if (!ver) my.last.id = card.id; ver = r.ver; saved = at; failed = false; my.setDraft(card.id, null); card = { ...card, main: r.main, code: r.code, keeps: r.keeps, hidden: r.hidden, ver, at: r.at }; state(rev === saved ? '存好了' : ''); return true;
        } catch (e) {
          if (e.code === 'LINK_STALE') { ask(); return false; }
          if (e.code === 'LINK_NOT_FOUND') { gone = true; my.setDraft(card.id, null); v.redraw(); return false; }
          my.setDraft(card.id, { body: my.bodyOf(card), ver }); if (!failed || e.code !== 'NET') stage.toast(explain(e)); failed = true; state(e.code === 'NET' ? '先留在這台裝置' : '還沒存'); if (e.code === 'NET' && v.alive) timer = setTimeout(() => flush(), 8000); return false;
        }
      })();
      const ok = await busy; busy = null; if (v.alive) v.redraw(); if (ok && rev !== saved) plan(300); return ok;
    }
    const take = (c) => { card = { ...c }; ver = c.ver; saved = ++rev; failed = false; my.setDraft(c.id, null); show(); v.redraw(); };
    async function ask() {
      if (asking) return; asking = true; state('還沒存');
      try {
        const r = await rpc('card', { p_id: card.id }); if (!r.card) { gone = true; v.redraw(); return; }
        if (my.same(r.card, card)) { ver = r.card.ver; saved = rev; return; }
        const pick = await stage.choose({ title: '這張名片在別的裝置改過了', items: [{ id: 'mine', icon: 'smartphone', title: '用這台改的', sub: '另一台的內容會被蓋掉' }, { id: 'theirs', icon: 'cloud', title: '用另一台改的', sub: '按復原可以拿回這台的' }] });
        if (pick === 'theirs') { past.push(my.bodyOf(card)); take(my.put(r.card)); } else if (pick === 'mine') { ver = r.card.ver; plan(0); }
      } catch (e) { stage.fail(e); } finally { asking = false; }
    }
    const load = async () => {
      if (o.fresh && !ver) return; const id = o.id || card.id; let r; try { r = await rpc('card', { p_id: id }); } catch (e) { error = e; if (v.alive) v.redraw(); return; } error = null; if (!v.alive) return;
      if (!r.card?.mine) { gone = true; v.redraw(); return; } const x = my.draftOf(id);
      if (!turn++ && x && !my.same(r.card, x.body)) { card = { ...r.card, ...x.body }; ver = x.ver; rev++; failed = true; show(); v.redraw(); flush(); return; }   // 上次沒存到的接著存；那邊也改過就會問
      if (!card || (r.card.ver > ver && rev === saved && !busy)) take(my.put(r.card)); else if (!busy && rev === saved) card = { ...card, main: r.card.main, code: r.card.code, who: r.card.who, tags: r.card.tags, people: r.card.people, keeps: r.card.keeps, hidden: r.card.hidden };
      v.redraw();
    };

    // ---------- 每一塊 ----------
    async function openPart(p) {
      if (stage.layers.length) return; const why = 'p' + (++turn);
      if (p === 'photo') { tab = 'photo'; v.redraw(); return; } if (p === 'code') { tab = 'set'; v.redraw(); return; }
      part = p; let i = +p.slice(2), job;
      if (!p.startsWith('f:')) job = editWords(stage, { card, focus: p, set: (x) => edit(x, why) });
      else job = editField(stage, { get: () => card.fields[i], set: (f) => edit({ fields: card.fields.map((x, j) => (j === i ? f : x)) }, why), remove: () => remove(i), can: () => ({ up: i > 0, down: i < card.fields.length - 1 }), move: (d) => { const to = i + d; if (!card.fields[to]) return; edit({ fields: shift(card.fields, i, to) }, why + 'm'); i = to; part = 'f:' + i; show(); } });
      point(); const see = new ResizeObserver(lift), s = stage.layers.at(-1); if (s) see.observe(s.el);   // 面板變高（多了一行、鍵盤出來）也要看得到
      await job; see.disconnect(); part = ''; tag = ''; point(); lift();
    }
    const remove = (i) => { edit({ fields: card.fields.filter((x, j) => j !== i) }); stage.toast('拿掉了', { action: { label: '復原', run: undo } }); };
    const add = async () => { const f = await pickField(stage, { card }); if (!f) return; edit({ fields: [...card.fields, f] }); openPart('f:' + (card.fields.length - 1)); };

    // ---------- 照片 ----------
    const setPhoto = async (data, info) => {
      const n = ++sending; card = { ...card, src: data, crop: {} }; tab = 'photo'; show(); state('照片上傳中'); v.redraw();
      try { const id = await putMedia(data, info); if (n !== sending || !v.alive) return; card = { ...card, src: null }; edit({ photo: id, crop: card.crop }); state(''); } catch (e) { if (n !== sending) return; card = { ...card, src: null }; show(); state(''); v.redraw(); throw e; }
    };
    const choose = stage.run(async () => { const [x] = await pickPhotos({ multi: false, side: 1600, bytes: 900000 }); if (x) await setPhoto(x.data, { w: x.w, h: x.h, name: x.name }); });
    const face0 = () => { const a = me()?.avatar; return okImg(a) && a.startsWith('data:') ? a : ''; };
    /** 把照片移動 dx、dy（設計尺寸的點），再放大 s 倍；給 to 就是直接放大到那麼大（拉桿） */
    async function slide(dx, dy, s = 1, to = 0) {
      const slot = face.querySelector('[data-part="photo"]'); if (!slot) return; const w = slot.clientWidth, hh = slot.clientHeight, c = card.crop || {}, img = await image(await photoOf(card)), z = four(Math.min(4, Math.max(1, to || (c.s || 1) * s))), p = place(img, c, w, hh), q = z / (c.s || 1);
      const at = (box, was, full, d) => { const x = Math.min(0, Math.max(box - full, box / 2 - (box / 2 - was) * q + d)); return four((box / 2 - x) / full); };   // 以格子正中間放大
      card = { ...card, crop: { x: at(w, p.x, p.w * q, dx), y: at(hh, p.y, p.h * q, dy), s: z } }; recrop(face, card, { mini: true }); if (zoom) setRange(zoom, z);
    }
    const hold = new Map(); let from = null, moved = false, work = Promise.resolve();
    const settle = () => { if (!from) return; const now = card.crop; card = { ...card, crop: from }; from = null; edit({ crop: now }, ''); };
    const nudge = (...a) => { from ||= card.crop || {}; work = work.then(() => slide(...a)).catch(() => {}); return work; };
    desk.addEventListener('pointerdown', (e) => { if (e.button) return; moved = false; if (!e.target.closest('[data-part="photo"]') || !(card.photo || card.src)) return; hold.set(e.pointerId, [e.clientX, e.clientY]); });
    desk.addEventListener('pointermove', (e) => {
      const was = hold.get(e.pointerId); if (!was) return; const k = (face.getBoundingClientRect().width / 360) || 1, other = [...hold].find(([id]) => id !== e.pointerId)?.[1], dx = e.clientX - was[0], dy = e.clientY - was[1];
      if (!moved) { if (Math.hypot(dx, dy) < 6) return; moved = true; try { desk.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } }
      hold.set(e.pointerId, [e.clientX, e.clientY]); if (other) { const a = Math.hypot(was[0] - other[0], was[1] - other[1]), b = Math.hypot(e.clientX - other[0], e.clientY - other[1]); nudge(dx / 2 / k, dy / 2 / k, a > 8 ? b / a : 1); } else nudge(dx / k, dy / k);
    });
    const up = (e) => { if (!hold.delete(e.pointerId) || hold.size || !moved) return; tab = 'photo'; work.then(settle); };
    for (const t of ['pointerup', 'pointercancel']) desk.addEventListener(t, up);
    desk.addEventListener('wheel', (e) => { if (!e.target.closest('[data-part="photo"]') || !e.ctrlKey) return; e.preventDefault(); nudge(0, 0, Math.exp(-e.deltaY * .004)); clearTimeout(desk.__w); desk.__w = setTimeout(() => work.then(settle), 300); }, { passive: false });
    desk.addEventListener('click', (e) => { if (moved) { moved = false; return; } const p = e.target.closest('[data-part]')?.dataset.part; if (p) openPart(p); });
    desk.addEventListener('keydown', (e) => { const d = { ArrowLeft: [12, 0], ArrowRight: [-12, 0], ArrowUp: [0, 12], ArrowDown: [0, -12], '+': [0, 0, 1.1], '=': [0, 0, 1.1], '-': [0, 0, 1 / 1.1] }[e.key]; if (tab !== 'photo' || !d || !card.photo) return; e.preventDefault(); nudge(...d).then(settle); });

    // ---------- 工具 ----------
    const inkFor = (id) => (id === card.template ? card.ink : inks.get(id) || Object.keys(all.find((T) => T.id === id).inks)[0]);
    const style = (id) => { if (id === card.template) return; inks.set(card.template, card.ink); edit({ template: id, ink: inkFor(id) }); };
    /** 打開的時候，用著的那個版型在中間 */
    const middle = (el) => { if (el.__mid) return; el.__mid = true; requestAnimationFrame(() => { const on = el.querySelector('[aria-checked="true"]'); if (on) el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2; }); };
    const look = () => { if (!all) return waiting('版型準備中…'); const T = all.find((x) => x.id === card.template) || all[0], shown = { ...card, code: card.code };
      return [h('div.pc-rail', { key: 't', role: 'radiogroup', 'aria-label': '版型', ref: middle }, all.map((x) => h('button.pc-tpl', { key: x.id, role: 'radio', 'aria-checked': x.id === T.id, onclick: () => style(x.id) }, h('span', cardBox({ ...shown, template: x.id, ink: inkFor(x.id) }, { w: 78, h: 104, mini: true, key: 'm', class: 'pc-lift' })), h('b', x.name)))),
        h('div.pc-inks', { key: 'i', role: 'radiogroup', 'aria-label': '配色' }, Object.entries(T.inks).map(([k, [label, c]]) => h('button.pc-ink', { key: T.id + k, role: 'radio', 'aria-checked': inkOf(T, card.ink) === T.inks[k], 'aria-label': label, title: label, onclick: () => edit({ ink: k }) }, h('span', { style: { background: c.p, color: c.i, '--a': c.a } }, [...(card.title || '字')][0]))))]; };
    const line = (key, label, text, onclick) => h('button.pc-li', { key, onclick }, h('b', label), h('span', { class: !text && 'none', 'data-no-hans': '' }, text || '還沒寫'));
    const words = () => [line('t', '名字', [card.title, card.alt].filter(Boolean).join('，'), () => openPart('title')), line('l', '一句話', card.line, () => openPart('line')),
      card.fields.map((f, i) => h('div.pc-li.f', { key: 'f' + i, 'data-sort': i }, h('button', { onclick: () => openPart('f:' + i) }, h('b', { 'data-no-hans': '' }, f.l || KINDS[f.k][0]), h('span', { class: !filled(f) && 'none', 'data-no-hans': '' }, filled(f) ? plain(f) : '還沒寫')), h('button.pc-grip', { 'aria-label': '拖動「' + (f.l || KINDS[f.k][0]) + '」換順序', onpointerdown: (e) => drag(e, e.currentTarget.parentNode, (a, b) => edit({ fields: shift(card.fields, a, b) })) }, icon('grip', 18)))),
      card.fields.length < MAX_FIELDS && h('button.pc-li.add', { key: 'add', onclick: add }, icon('plus', 18), '加一格')];
    const photo = () => (card.photo || card.src ? [h('p.pc-hint', { key: 'p' }, '在名片上拖動照片'), h('div.pc-zoom', { key: 'z' }, icon('minus'), zoom = range(card.crop?.s || 1, (s, end) => { nudge(0, 0, 1, s); if (end) work.then(settle); }, { min: 1, max: 4, step: .02, label: '放大', key: 'r' }), icon('plus')),
      h('div.so-btns', { key: 'b' }, btn('換一張', choose, { icon: 'image' }), btn('拿掉', () => edit({ photo: null, crop: {} }), { icon: 'trash' }))]
      : [h('div.pc-none', { key: 'n' }, btn('放一張照片', choose, { icon: 'image-plus', kind: 'soft', block: true }), face0() && btn('用我的頭像', stage.run(() => setPhoto(face0(), { name: '頭像' })), { icon: 'user', block: true }))]);
    /** 誰看得到、主名片、代碼：要先有存好的一張 */
    const after = (fn) => stage.run(async () => { if (!(await flush()) || !ver) return; await fn(); if (v.alive) v.redraw(); });
    const setting = (x) => { card = { ...card, who: x.who, tags: x.tags, people: x.people, code: x.code, main: x.main }; };
    const set = () => h('div.so-list.flat', { key: 'set' },
      row({ key: 'who', icon: 'eye', tone: 't0', title: '誰看得到', value: card.hidden ? '檢查中，暫時收起' : audienceText(card), onclick: after(async () => { const a = await pickAudience(stage, { value: card, sub: { all: '有連結或代碼的人都打得開' } }); if (a) setting(await my.save(card.id, a)); }) }),
      !minor() && row({ key: 'code', icon: 'qr', tone: 't6', title: '分享代碼', value: card.code ? h('span.pc-num', { 'data-no-hans': '' }, spaced(card.code)) : '還沒有', onclick: after(async () => { setting({ ...card, ...(await openShare(stage, card, { mine: true })) }); }) }),
      switchRow({ key: 'main', icon: 'star', tone: 't1', title: '主名片', sub: card.main ? '主頁和聊天室先用這一張' : '', on: !!card.main, onchange: async (on) => { if (!on) { v.redraw.now(); throw new Error('要換主名片，去另一張打開就好'); } if (await flush()) setting(await my.save(card.id, { main: true })); v.redraw(); } }),
      row({ key: 'why', icon: 'tag', tone: 't4', title: '用途', value: purposeOf(card.purpose).name, onclick: async () => { const id = await stage.choose({ title: '用途', value: card.purpose, items: Object.entries(PURPOSES).map(([k, p]) => ({ id: k, title: p.name })) }); if (id && id !== card.purpose) edit({ purpose: id, ...(card.fields.some(filled) ? {} : { fields: purposeOf(id).fields.map(([k, l]) => ({ k, l, v: structuredClone(KINDS[k][2]) })) }) }); } }));

    state('');
    v.draw(() => {
      if (gone || (!card && !error)) { v.right(); return gone ? empty({ icon: 'id-card', title: '這張名片刪掉了' }) : waiting(); } if (!card) { v.right(); return broken(error, load); }
      v.right(iconBtn('undo', '復原', undo, { disabled: !past.length }), textBtn('完成', () => { stay = true; stage.back(); }));
      return h('div.pc-ed', { key: 'ed' }, desk, h('div.pc-ed-t', { key: 't' }, segmented(TABS, tab, (x) => { tab = x; v.redraw(); }, { name: 'card-tools', label: '工具', key: 'seg' }), h('div.pc-ed-c', { key: tab, class: 't-' + tab }, { look, words, photo, set }[tab]())));
    });

    const see = new ResizeObserver(() => { v.el.classList.toggle('pc-side', v.el.clientWidth > 700); show(); }); see.observe(desk); v.on(() => see.disconnect());   // 橫放的平板：名片在左邊，工具在右邊
    if (o.fresh && my.draftOf(card.id)) { rev++; failed = true; plan(0); }   // 離線時做的那一張：接著存
    template(card?.template || ORDER[0]).then(show); templates().then((x) => { all = x; if (v.alive) v.redraw(); }).catch((e) => { error = e; if (v.alive) v.redraw(); });
    const id = o.id || card.id; my.editing.add(id); v.on(() => my.editing.delete(id));
    load(); v.on(watch(['home'], load).stop); v.on(() => { clearTimeout(timer); sending++; });
    const hide = () => { if (document.visibilityState === 'hidden' && card && rev !== saved) flush(); }; document.addEventListener('visibilitychange', hide); v.on(() => document.removeEventListener('visibilitychange', hide));
    v.guard(async () => {
      if (gone || !card || (o.fresh && !ver && !rev && !stay)) return true; if (rev !== saved || !ver) my.setDraft(card.id, { body: my.bodyOf(card), ver });
      const job = flush(true); if (rev === saved && ver) return true; const ok = await Promise.race([job, new Promise((r) => setTimeout(() => r(null), 2500))]); if (ok !== true && !asking) stage.toast('先留在這台裝置，連上網路會補存'); return !asking;   // 另一台改過：先選好要用哪一份再走
    });
  }, null, { replace: !!o.replace });
}
