// 回憶冊的編輯：一頁的內容、封面、目錄（換順序、加頁、刪頁）。每次只送有改的那一頁。
// 改了內容，伺服器會把之前的同意清掉（state 退回編輯中），所以完成之後要改，先問一次。
import { h, icon, btn, input, area, field, segmented } from '../social/kit.mjs';
import { uuid } from '../social/net.mjs';
import { pickPhotos } from './album-photos.mjs';
import { face, leaves, COVERS, CLOTHS, TEXT_MAX } from './yearbook-page.mjs';

const shot = (p) => ({ b: p.id, w: p.w, h: p.h, ...(p.text ? { c: p.text.slice(0, 60) } : {}) });
export const NAME = { cover: '封面', back: '封底', open: '扉頁', ch: '章名', pic: '照片', pics: '照片', span: '跨頁', text: '文章', list: '清單', end: '結語' };
/** 完成了、或已經有人同意：先說清楚。別人寫的同意也會一起清掉 */
export async function free(app, x) {
  if (x.state === '') return true;
  return app.stage.confirm({ title: '要修改這本書嗎？', text: x.state === 'done' ? '修改後，每個人都要重新同意才能匯出。' : '修改後，已經同意的人要重新同意。', ok: '修改' });
}
const put = (app, id, patch) => app.store.save(id, patch, { force: true });

// ---------- 一頁 ----------
export async function editPage(app, id, key) {
  const row = () => app.store.get(id), p0 = row()?.data['p_' + key]; if (!p0) return; let p = JSON.parse(JSON.stringify(p0));
  const sheet = app.stage.sheet({ title: '編輯' + NAME[p.t], body: () => {
    const t = p.t, say = (k, label, o = {}) => field(label, (o.multi ? area : input)({ value: p[k] || '', max: o.max || 60, rows: 6, tall: 300, placeholder: o.place, oninput: (v) => { p[k] = v; } }));
    return [
      ['pic', 'pics', 'span'].includes(t) && photos(),
      ['pic', 'pics', 'span'].includes(t) && p.pics.length < 2 && field('版面', segmented([['full', '滿版'], ['frame', '留邊'], ['side', '靠右'], ['span', '跨頁']], t === 'span' ? 'span' : p.look || ((p.pics[0]?.w || 1) / (p.pics[0]?.h || 1) < .95 ? 'full' : 'frame'), (v) => { if (v === 'span') { p.t = 'span'; delete p.look; } else { p.t = 'pic'; p.look = v; } sheet.redraw(); }, { name: 'yb-look', label: '版面' })),
      t === 'text' && photos(), t === 'ch' && [say('title', '章名', { max: 24, place: '輸入章名' }), say('when', '日期', { max: 30 }), say('quote', '引一句話', { max: 160, multi: true })],
      t === 'text' && [say('title', '標題', { max: 40, place: '可以不寫' }), say('text', '內文', { max: TEXT_MAX + 240, multi: true })], ['open', 'end'].includes(t) && say('text', '內文', { max: 420, multi: true, place: t === 'end' ? '寫給這本書的最後一句話' : '寫在最前面的話' }),
      t === 'list' && [say('title', '標題', { max: 24 }), field('一行一件', area({ value: (p.rows || []).map((r) => r.join(' ')).join('\n'), rows: 7, tall: 300, max: 700, oninput: (v) => { p.rows = v.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 9).map((l) => { const m = /^(\d{1,2}[./]\d{1,2})\s*(.*)$/.exec(l); return m ? [m[1].replace('/', '.'), m[2].slice(0, 60)] : ['', l.slice(0, 60)]; }); } }))],
      t === 'pics' && field('說明', input({ value: p.say || '', max: 40, placeholder: '寫一句話', oninput: (v) => { p.say = v; } })), ['pic', 'span'].includes(t) && p.pics[0] && field('說明', input({ value: (t === 'span' ? p.say : p.pics[0].c) || '', max: 60, placeholder: '寫一句話', oninput: (v) => { if (p.t === 'span') p.say = v; else p.pics[0].c = v; } }))
    ];
  }, foot: [btn('儲存', app.run(async () => {
    if (['pic', 'pics', 'span'].includes(p.t)) { if (!p.pics.length) { app.toast('放一張照片'); return; } if (p.pics.length > 1) p.t = 'pics'; else if (p.t === 'pics') p.t = 'pic'; if (p.t === 'span' && p0.t !== 'span') p.say = p.pics[0].c || ''; if (p.t === 'pic' && p0.t === 'span' && p.say) { p.pics[0].c = p.say; delete p.say; } }
    for (const k of Object.keys(p)) if (p[k] === '' || p[k] == null) delete p[k]; if (JSON.stringify(p) !== JSON.stringify(p0)) await put(app, id, { data: { ['p_' + key]: p } }); sheet.close(true);
  }), { kind: 'main', block: true })] });
  function photos() { const max = p.t === 'text' ? 1 : 4, ps = p.pics || []; return h('div.co-stick.yb-ed', { key: 'ph' }, ps.map((q, i) => h('button.al-c', { key: q.b, keep: true, 'aria-label': '拿掉第 ' + (i + 1) + ' 張', onclick: () => { p.pics = p.pics.filter((z) => z.b !== q.b); if (!p.pics.length && p.t === 'text') delete p.pics; sheet.redraw(); }, ref: (el) => thumbInto(el, q.b) }, h('span.yb-x', icon('x', 14)))), ps.length < max && h('button.al-c.add', { key: 'add', 'aria-label': '加照片', onclick: () => more(max - ps.length) }, icon('plus', 22))); }
  async function more(n) { const got = await pickPhotos(app, { title: '選照片', min: 1, max: n, ok: '放進來' }); if (got?.length) { p.pics = [...(p.pics || []), ...got.map(shot).filter((q) => !(p.pics || []).some((z) => z.b === q.b))]; if (p.pics.length > 1 && p.t !== 'text') { p.t = 'pics'; delete p.look; } sheet.redraw(); } }
  return (await sheet.done) === true;
}
async function thumbInto(el, id) { const { thumb } = await import('./album-photos.mjs'), im = h('img', { alt: '' }); el.prepend(im); thumb(id).then((u) => { im.src = u; im.classList.add('ok'); }, () => el.classList.add('lost')); }

// ---------- 封面 ----------
export async function editCover(app, id) {
  const x = app.store.get(id), d = x.data; let title = x.title, sub = d.sub || '', c = { look: 'cloth', c: CLOTHS[0], ...(d.cover || {}) };
  const pick = async () => { const got = await pickPhotos(app, { title: '封面照片', max: 1, value: c.b ? [c.b] : [], ok: '用這張' }); if (got?.[0]) { c = { ...c, b: got[0].id, w: got[0].w, h: got[0].h }; sheet.redraw(); } };
  const sheet = app.stage.sheet({ title: '封面', body: () => {
    const y = { ...x, title, data: { ...d, sub, cover: c } };
    return [h('div.yb-covers', { key: 'c', role: 'group', 'aria-label': '封面樣式' }, COVERS.map(([k, label]) => h('button', { key: k, 'aria-pressed': c.look === k, onclick: () => { c = { ...c, look: k }; sheet.redraw(); } }, face({ t: 'cover', k: 'cover' }, { ...y, data: { ...y.data, cover: { ...c, look: k } } }, { k: .125 }), h('span', label)))),
      field('書名', input({ value: title, max: 30, placeholder: '輸入書名', oninput: (v) => { title = v; } })), field('副標', input({ value: sub, max: 40, placeholder: '可以不寫', oninput: (v) => { sub = v; } })),
      c.look !== 'photo' && h('div.co-dots', { key: 'dots', role: 'group', 'aria-label': '顏色' }, CLOTHS.map((k) => h('button', { key: k, 'aria-pressed': c.c === k, 'aria-label': '顏色 ' + k, style: { '--c': k }, onclick: () => { c = { ...c, c: k }; sheet.redraw(); } }))),
      c.look !== 'type' && btn(c.b ? '更換照片' : '選照片', pick, { icon: 'image', key: 'p', class: 'yb-swap' })];
  }, foot: [btn('儲存', app.run(async () => { await put(app, id, { title: title.trim().slice(0, 30) || '回憶冊', data: { sub: sub.trim() || null, cover: c } }); sheet.close(true); }), { kind: 'main', block: true })] });
  return (await sheet.done) === true;
}

// ---------- 目錄 ----------
/** 縮圖一頁一頁排開：點了跳過去；長按或「…」可以前移、後移、刪除 */
export function contents(app, id, { at, can, before, eye: E }) {
  return app.stage.push((v) => {
    v.title('目錄'); const eye = E(v.body); v.on(eye.stop); v.on(app.store.on(() => v.redraw()));
    const x = () => app.store.get(id), order = () => [...(x()?.data.order || [])], save = async (list, more = {}) => { if (await before()) await put(app, id, { data: { order: list, ...more } }); }, fail = (e) => app.stage.fail(e);
    const shift = (k, d) => { const o = order(), i = o.indexOf(k), j = i + d; if (j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; save(o).catch(fail); };
    const cut = async (k) => { const old = x().data['p_' + k], o = order(), i = o.indexOf(k); if (!(await before())) return; await put(app, id, { data: { order: o.filter((q) => q !== k), ['p_' + k]: null } }); app.toast('已刪除這一頁', { action: { label: '復原', run: () => { const o2 = order(); o2.splice(i, 0, k); put(app, id, { data: { order: o2, ['p_' + k]: old } }).catch(fail); } } }); };
    const menu = (el, l) => app.stage.menu(el, [{ icon: 'pencil', label: '編輯', run: () => before().then((ok) => ok && (l.t === 'cover' ? editCover(app, id) : editPage(app, id, l.k))).catch(fail) }, ...(['cover', 'open', 'end'].includes(l.k) ? [] : [{ icon: 'chevron-left', label: '往前移', run: () => shift(l.k, -1) }, { icon: 'chevron-right', label: '往後移', run: () => shift(l.k, 1) }]), l.k !== 'end' && l.k !== 'cover' && { icon: 'plus', label: '在後面加一頁', run: () => add(l.k).catch(fail) }, !['cover', 'open', 'end'].includes(l.k) && { icon: 'trash', label: '刪除', bad: true, run: () => cut(l.k).catch(fail) }]);
    const add = async (after) => {
      const t = await app.stage.choose({ title: '加一頁', items: [{ id: 'pic', title: '照片', icon: 'image' }, { id: 'text', title: '文章', icon: 'type' }, { id: 'ch', title: '章名', icon: 'bookmark' }, { id: 'list', title: '清單', icon: 'list' }] }); if (!t) return;
      let p = { ch: { t, title: '新的一章' }, text: { t, text: '' }, list: { t, title: '清單', rows: [] } }[t]; if (t === 'pic') { const got = await pickPhotos(app, { max: 4, ok: '放進來' }); if (!got?.length) return; p = got.length > 1 ? { t: 'pics', pics: got.map(shot) } : { t: 'pic', pics: got.map(shot) }; }
      const k = uuid().slice(0, 8), o = order(), i = after && o.includes(after) ? o.indexOf(after) + 1 : after === 'open' ? 0 : o.length; o.splice(i, 0, k); if (!(await before())) return; await put(app, id, { data: { order: o, ['p_' + k]: p } }); if (t !== 'pic') editPage(app, id, k).catch(fail);
    };
    v.draw(() => { const b = x(); if (!b) return null; const w = v.inner.clientWidth || 390, n = Math.max(3, Math.floor((w - 26) / 112)), cw = Math.min(150, (w - 40 - 14 * (n - 1)) / n), k = cw / 900;
      return h('div.yb-map', { key: 'map' }, leaves(b).filter((l) => l.t !== 'back').map((l) => h('button', { key: l.k, class: l.k === at() && 'on', 'aria-label': (l.no ? '第 ' + l.no + ' 頁，' : '') + NAME[l.t], onclick: () => v.close(l.k), oncontextmenu: (e) => { e.preventDefault(); if (can()) menu(e.currentTarget, l); } }, face(l, b, { k, eye }), h('span', l.t === 'ch' ? l.title : NAME[l.t]), can() && h('i.yb-dot', { role: 'button', 'aria-label': '更多', onclick: (e) => { e.stopPropagation(); menu(e.currentTarget, l); } }, icon('more', 18)))), can() && h('button.add', { key: 'add', onclick: () => add().catch(fail) }, h('span', { style: { width: cw + 'px', height: cw * 4 / 3 + 'px' } }, icon('plus', 24)), h('b', '加一頁'))); });
  });
}
