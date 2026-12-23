// 專案裡的一張卡片：在哪一欄、誰負責、期限、字數、標籤、檢查清單、附件、留言。資料寫法見 project-model.mjs。
//   move()  換欄（完成時寫進進度記錄，可以復原）    advance() 往下一欄
import { h, icon, iconBtn, btn, avatar, area, field, input, chips, section, empty, pic, progress, time } from '../social/kit.mjs';
import { blobURL, putBlob, dropBlob, pickPhotos, pick, readData, save as download } from '../social/media.mjs';
import { pickPeople, locked, lockBar, oops } from './parts.mjs';
import { dueInput, dueOf, link, visit } from './project-setup.mjs';
import * as M from './project-model.mjs';

const one = (t) => t.replace(/\s+/g, ' ').trim(), num = (t) => { const n = parseInt(String(t).replace(/[^\d]/g, ''), 10); return Number.isFinite(n) ? Math.min(n, 99999999) : null; };

/** 搬到別欄。搬進「終點」就記一筆完成；搬出來把那一筆收回 */
export async function move(app, project, card, laneId, pos) {
  const s = app.store, l = M.lanes(project), was = M.laneOf(card, l), to = l.find((x) => x.id === laneId); if (!to) return;
  const patch = { state: to.id, ...(pos == null ? {} : { pos }) }; await s.save(card.id, patch, { force: true }); if (!!was.end === !!to.end) return;
  const mine = (x) => x.data.t === 'done' && x.data.card === card.id;
  if (to.end) {
    if (!s.list('log', { parent: project.id, where: mine }).some((x) => x.made > s.now() - 6e5)) await s.add('log', { parent: project.id, title: card.title, data: { t: 'done', card: card.id } });
    app.toast('完成：' + card.title, { action: { label: '復原', run: () => move(app, project, s.get(card.id) || card, was.id, card.pos).catch((e) => app.stage.fail(e)) } });
  } else { const last = s.list('log', { parent: project.id, where: (x) => mine(x) && x.author === app.me && x.made > s.now() - 864e5 }).at(-1); if (last) await s.drop(last.id); }
}
export const advance = (app, project, card) => { const n = M.nextLane(card, M.lanes(project)); return n ? move(app, project, card, n.id) : Promise.resolve(); };

/** 改字數：只填目前寫到多少，差多少自己記進進度 */
export async function countSheet(app, project, card, fail) {
  const s = app.store, u = project.data.unit, f = { have: card.data.have ? String(card.data.have) : '', want: card.data.want ? String(card.data.want) : '' };
  const l = app.stage.sheet({ title: card.title, focus: true, body: () => { const d = (num(f.have) || 0) - (card.data.have || 0); return [field('目前' + u + '數', input({ value: f.have, mode: 'numeric', max: 9, placeholder: '0', oninput: (t) => { f.have = t; l.redraw(); } }), { hint: d ? (d > 0 ? '這次 +' : '這次 −') + M.count(Math.abs(d)) : null }), field('目標' + u + '數', input({ value: f.want, mode: 'numeric', max: 9, placeholder: '選填', oninput: (t) => { f.want = t; } }))]; },
    foot: [btn('儲存', app.run(async () => {
      const have = num(f.have) || 0, d = have - (card.data.have || 0); await s.save(card.id, { data: { have: have || null, want: num(f.want) } }, { force: true });
      if (d) await s.add('log', { parent: project.id, title: card.title, data: { t: 'count', card: card.id, n: d } }); l.close();
    }), { kind: 'main' })] });
  void fail; await l.done;
}

const SIZE = 520000;   // 一個檔案的上限：伺服器收 720 KB 的編碼，換回原檔大約這麼大
export function cardPage(app, projectId, cardId) {
  const s = app.store;
  app.page((v) => {
    v.el.classList.add('pj-view', 'one'); const fail = oops(app, () => v.redraw()), project = () => s.get(projectId), card = () => s.get(cardId), lock = () => locked(app); let text = {}, timers = {}, sending = false;
    const save = (patch) => s.save(cardId, patch).catch((e) => { if (e.code === 'CONFLICT') app.toast(app.room.nameOf(e.item?.editor) + '剛剛也改了這裡，先留下他的。', { action: { label: '用我的', run: () => s.save(cardId, patch, { force: true }).catch(fail) } }); else fail(e); });
    // 標題與說明：停下來一秒就存，離開這頁也存
    const flush = (k) => { clearTimeout(timers[k]); const c = card(); if (text[k] == null || !c) return; const t = k === 'title' ? one(text[k]) : text[k].trim(); text[k] = null; if (t !== c[k] && (k !== 'title' || t)) save({ [k]: t }); };
    const typed = (k) => (t) => { text[k] = t; clearTimeout(timers[k]); timers[k] = setTimeout(() => flush(k), 1000); }; v.on(() => { flush('title'); flush('body'); });

    const who = async () => { const c = card(), team = new Set(M.crew(s.get(projectId), []).map((x) => x.id)); let on = c.duty;   // 專案的成員排前面
      const l = app.stage.sheet({ title: '負責人', body: () => pickPeople(app.room, on ? [on] : [], (ids) => { on = ids[0] || null; l.close(); if (on !== c.duty) save({ duty: on }); }, { one: true, people: [...app.room.people].sort((x, y) => team.has(y.id) - team.has(x.id)) }) }); };
    const dates = () => { const c = card(), f = { a: c.data.from || '', b: c.due }; const l = app.stage.sheet({ title: '期限', body: () => [field('開始（選填）', input({ type: 'date', value: f.a, onchange: (t) => { f.a = t; } })), field('完成', input({ type: 'date', value: dueInput(f.b), onchange: (t) => { f.b = dueOf(t); } }))],
      foot: [(c.due || c.data.from) && btn('清除', () => { l.close(); save({ due: null, data: { from: null } }); }, { class: 'fit' }), btn('儲存', () => { if (f.a && f.b && time.fromKey(f.a) > f.b) { app.toast('開始比完成還晚，換一天。'); return; } l.close(); save({ due: f.b, data: { from: f.a || null } }); }, { kind: 'main' })] }); };
    const label = () => { const p = project(), l = app.stage.sheet({ title: '標籤', body: () => chips(M.tags(p).map((t) => [t.id, t.n]), card()?.data.tags || [], (ids) => { save({ data: { tags: ids.length ? ids : null } }); l.redraw.now(); }, { multi: true }) }); };

    // ---- 檢查清單 ----
    const item = (id, patch) => { const c = card(), old = c?.data['k_' + id]; if (c) save({ data: { ['k_' + id]: patch && { ...old, ...patch } } }); };
    const addItem = (el) => { const t = one(el.value).slice(0, 120); if (!t) { el.focus(); return; } el.value = ''; const all = M.checks(card()); if (all.length >= 60) { app.toast('一張卡片最多 60 項，拆成兩張。'); return; } save({ data: { ['k_' + M.sid()]: { t, o: (all.at(-1)?.o ?? 0) + 1 } } }); };
    const editItem = async (k) => { const l = app.stage.sheet({ title: '檢查項目', focus: true, body: field('內容', input({ id: 'pjk', value: k.t, max: 120, onenter: () => ok() })), foot: [btn('刪除', () => { l.close(); item(k.id, null); app.toast('刪掉了', { action: { label: '復原', run: () => save({ data: { ['k_' + k.id]: { t: k.t, d: k.d, o: k.o } } }) } }); }, { kind: 'bad', class: 'fit' }), btn('儲存', () => ok(), { kind: 'main' })] }); const ok = () => { const t = one(l.body.querySelector('input').value); if (!t) return; l.close(); if (t !== k.t) item(k.id, { t }); }; };

    // ---- 附件 ----
    const attach = async (list) => { for (const x of list) await s.save(cardId, { data: { ['a_' + M.sid()]: { ...x, o: Date.now() } } }, { force: true }); };
    const room = () => { const n = 24 - M.files(card()).length; if (n <= 0) app.toast('一張卡片最多 24 個附件。'); return n; };
    const photos = app.run(async () => { const n = room(); if (n <= 0) return; const got = await pickPhotos({ max: Math.min(9, n) }), out = []; for (const p of got) out.push({ b: await putBlob(app.room.id, p.data, p.name), m: 'img', n: (p.name || '').slice(0, 60) }); await attach(out); });
    const file = async () => { if (room() <= 0) return; try { const [x] = await pick({ accept: '.pdf,.txt,.md,application/pdf,text/plain,text/markdown' }); if (!x) return; if (x.size > SIZE) throw new Error('檔案太大（上限 500 KB），先放雲端再貼網址。'); let data = await readData(x); if (!/^data:(application\/pdf|text\/)/.test(data)) data = data.replace(/^data:[^,]*,/, 'data:text/plain;base64,'); await attach([{ b: await putBlob(app.room.id, data, x.name), m: 'file', n: x.name.slice(0, 60) }]); } catch (e) { fail(e); } };
    const url = async () => { if (room() <= 0) return; let good = ''; const u = await app.stage.ask({ title: '貼網址', placeholder: 'https://', max: 500, raw: true, mode: 'url', allowEmpty: false, ok: '加入', check: (t) => { good = link(t); return good ? '' : '這不是能打開的網址（要 https）。'; } }); if (u) attach([{ u: good, n: new URL(good).hostname.replace(/^www\./, '') }]).catch(fail); };
    const unfile = (a) => { save({ data: { ['a_' + a.id]: null } }); app.toast('拿掉了', { action: { label: '復原', run: () => { clearTimeout(gone); const { id, ...x } = a; save({ data: { ['a_' + id]: x } }); } } }); const gone = a.b && setTimeout(() => { if (!M.files(s.get(cardId)).some((x) => x.b === a.b)) dropBlob(a.b).catch(() => {}); }, 9000); };
    const openFile = async (a) => { if (a.u) { visit(app, a.u); return; } try { const r = await fetch(await blobURL(a.b)); await download(await r.blob(), a.n || '附件'); } catch (e) { fail(e); } };
    const see = (id) => { const all = M.files(card()).filter((a) => a.m === 'img'); app.stage.viewer(all.map((a) => ({ src: () => blobURL(a.b) })), all.findIndex((a) => a.id === id), { actions: lock() ? [] : [{ icon: 'trash', label: '拿掉這張', run: (_, i, l) => { l.close(); unfile(all[i]); } }] }); };

    // ---- 留言 ----
    const quick = h('input', { 'aria-label': '留言', placeholder: '留言', maxlength: 1000, enterkeyhint: 'send', autocomplete: 'off', onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); say(); } } });
    const say = async () => { const t = quick.value.trim(); if (!t || sending) { quick.focus(); return; } quick.value = ''; sending = true; try { const p = s.add('log', { parent: cardId, body: t, data: { t: 'say' } }); requestAnimationFrame(() => requestAnimationFrame(() => v.body.scrollTo({ top: v.body.scrollHeight, behavior: 'smooth' }))); await p; } catch (e) { quick.value ||= t; fail(e); } sending = false; };
    const sayMenu = (x) => (e) => { if (x.author === app.me || app.lead) app.stage.menu(e.currentTarget, [{ icon: 'trash', label: '刪除留言', bad: true, run: () => s.drop(x.id).catch(fail) }]); };

    v.right(app.more(() => (lock() ? [] : [{ icon: 'copy', label: '複製卡片', run: async () => { const c = card(); try { await s.add('card', { title: c.title, body: c.body, duty: c.duty, due: c.due, state: c.state, parent: projectId, pos: c.pos + 1, data: Object.fromEntries(Object.entries(c.data).filter(([k]) => !k.startsWith('a_') && k !== 'have').map(([k, x]) => [k, k.startsWith('k_') ? { ...x, d: null } : x])) }); app.toast('複製好了'); } catch (e) { fail(e); } } },
      { icon: 'trash', label: '刪除卡片', bad: true, run: async () => { try { text = {}; await s.drop(cardId); v.close(); app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(cardId).catch(fail) } }); } catch (e) { fail(e); } } }]), { share: card }));

    v.draw(() => {
      const p = project(), c = card(); if (!p || !c) { v.title('卡片'); v.foot(); return empty({ icon: 'kanban', title: '這張卡片已經刪掉了', action: { label: '回專案', onclick: () => v.close(), kind: 'ghost' } }); }
      v.el.classList.toggle('off', lock()); const L = M.lanes(p), at = M.laneOf(c, L), K = M.checks(c), A = M.files(c), pics = A.filter((a) => a.m === 'img'), rest = A.filter((a) => a.m !== 'img'), T = M.tags(p), mine = T.filter((t) => (c.data.tags || []).includes(t.id)), d = M.until(c.due, s.now(), at.end), off = lock(), says = s.list('log', { parent: cardId }).sort((a, b) => a.made - b.made), u = p.data.unit;
      v.title(p.title); v.foot(off ? null : h('div.mi-quick', { key: 'say' }, quick, iconBtn('send', '送出留言', say)));
      const line = (key, name, value, onclick) => h('button.pj-line', { key, disabled: off, onclick }, h('span', name), h('span.val', value || h('em', '未設定')), !off && icon('chevron-right', 'chev'));
      return [lockBar(app), p.data.type === 'pic' && pics[0] && h('div.pj-hero', { key: 'hero' }, pic(() => blobURL(pics[0].b), { key: pics[0].b, alt: '看圖片', onclick: () => see(pics[0].id) })),
        h('div.pj-name', { key: 'name' }, area({ key: 'title', value: c.title, max: 120, rows: 1, label: '卡片標題', disabled: off, tall: 220, placeholder: '輸入標題', oninput: typed('title'), onblur: () => flush('title') })),
        h('div.pj-steps', { key: 'steps', role: 'radiogroup', 'aria-label': '進度' }, L.map((l, i) => h('button', { key: l.id, role: 'radio', 'aria-checked': l === at, class: [l.t, i < L.indexOf(at) && 'past'], disabled: off, onclick: () => l !== at && move(app, p, c, l.id).catch(fail) }, h('i'), h('span.so-clip', l.n)))),
        h('div.so-list.pj-lines', { key: 'lines' }, line('who', '負責人', c.duty && h('span.who', avatar(app.room.person(c.duty), 26), h('span.so-clip', { 'data-no-hans': '' }, c.duty === app.me ? '我' : app.room.nameOf(c.duty))), who), line('due', '期限', d && [h('span', { class: d.late && 'late' }, (c.data.from ? time.date(time.fromKey(c.data.from)) + ' – ' : '') + time.date(c.due)), !at.end && d.text !== d.date && h('small', { class: d.late && 'late' }, d.text)], dates),
          u && line('num', u + '數', (c.data.have || c.data.want) && [h('span', M.count(c.data.have || 0) + (c.data.want ? ' / ' + M.count(c.data.want) : '')), c.data.want > 0 && progress(c.data.have || 0, c.data.want)], () => countSheet(app, p, c, fail)), T.length > 0 && line('tag', '標籤', mine.length > 0 && mine.map((t) => h('span.so-tag', { key: t.id, class: t.t }, t.n)), label)),
        (K.length > 0 || !off) && section('檢查清單', { key: 'check', class: 'pj-checks' }, h('div.so-list', K.map((k) => h('div.pj-check', { key: k.id, class: k.d && 'done' }, h('button.tick', { role: 'checkbox', 'aria-checked': !!k.d, 'aria-label': k.t, disabled: off, onclick: () => item(k.id, { d: k.d ? null : true }) }, h('span.so-check.sq', icon('check'))), h('button.t', { disabled: off, onclick: () => editItem(k) }, k.t))),
          !off && h('div.pj-check.add', { key: 'add' }, h('span.tick', icon('plus', 18)), h('input', { placeholder: '加一項', 'aria-label': '加一項', maxlength: 120, enterkeyhint: 'done', autocomplete: 'off', onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addItem(e.currentTarget); } }, onblur: (e) => { if (e.currentTarget.value.trim()) addItem(e.currentTarget); } })))),
        (c.body || !off) && section('說明', { key: 'body' }, area({ key: 'body', value: c.body, max: 8000, rows: 3, tall: 420, label: '說明', placeholder: '補充說明', disabled: off, oninput: typed('body'), onblur: () => flush('body') })),
        (A.length > 0 || !off) && section('附件', { key: 'files', class: 'pj-files' }, pics.length > 0 && h('div.so-grid', { style: { '--n': 3 } }, pics.map((a) => pic(() => blobURL(a.b), { key: a.id, ratio: 1, alt: '看圖片', onclick: () => see(a.id) }))),
          rest.map((a) => h('div.pj-file', { key: a.id }, h('button', { onclick: () => openFile(a) }, icon(a.u ? 'link' : 'file-text', 18), h('span.so-clip', { 'data-no-hans': '' }, a.n || '附件')), !off && iconBtn('x', '拿掉附件', () => unfile(a)))),
          !off && h('div.pj-add', { key: 'add' }, h('button', { onclick: photos }, icon('image-plus', 18), '照片'), h('button', { onclick: file }, icon('paperclip', 18), '檔案'), h('button', { onclick: url }, icon('link', 18), '網址'))),
        says.length > 0 && section('留言', { key: 'says' }, h('div.pj-says', says.map((x) => h('div.pj-say', { key: x.id }, avatar(app.room.person(x.author), 32), h('div', h('small', h('b', { 'data-no-hans': '' }, x.author === app.me ? '我' : app.room.nameOf(x.author)), time.ago(x.made)), h('p', { 'data-no-hans': '' }, x.body)), (x.author === app.me || app.lead) && !off && iconBtn('more', '更多', sayMenu(x)))))),
        h('p.pj-by', { key: 'by' }, (c.author === app.me ? '我' : app.room.nameOf(c.author)) + ' ' + time.ago(c.made) + '建立')];
    });
  });
}
