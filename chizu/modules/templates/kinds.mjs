// 十種東西怎麼變成模板、模板怎麼變回東西。每一種都有：
//   list() 有哪些可以選｜read(id) → { title, desc, icon, tags, parts:[{ id, label, on }], body(選到的部分) }｜make(body, title) → { id?, open, undo? }
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { blobs } from '../../core/blobs.mjs';
import { titleOf, iconOf, routeOf, widgets } from '../../core/registry.mjs';
import { today } from '../../core/time.mjs';
import { newId } from '../../core/id.mjs';

const rows = (list, sub) => list.map((o) => ({ id: o.id, title: titleOf(o), icon: iconOf(o), sub: sub?.(o) || '' })), alive = (kind) => store.all(kind, { archived: false }).filter((o) => !o.secret && !o.locked && !o.private).sort((a, b) => ((a.updatedAt || '') < (b.updatedAt || '') ? 1 : -1)), need = (o) => { if (!o || o.deletedAt) throw new Error('這個東西不在了，換一個試試'); return o; };
const part = (id, label, on = true) => ({ id, label, on }), base = (o) => ({ title: titleOf(o), desc: o.desc || '', icon: iconOf(o), tags: o.tags || [] }), widgetName = (id) => widgets.get(id)?.title || '';

const page = {
  list: () => rows(alive('note')),
  async read(id) {
    const { readNote } = await import('../notes/data.mjs'), { note, blocks } = await readNote(id), { templateFrom } = await import('../notes/templates/fill.mjs'); return { ...base(note), desc: '', parts: [part('words', '寫好的字'), part('tags', '標籤', !!note.tags?.length), ...(note.cover ? [part('cover', '封面')] : [])], body: (on) => { const t = templateFrom({ ...note, blocks }, { clear: !on.has('words') }); return { title: t.name, tags: on.has('tags') ? t.tags : [], noteType: t.type, blocks: t.blocks, ...(on.has('cover') && note.cover && { cover: note.cover }) }; } };
  },
  async make(b, title) { const { createNote } = await import('../notes/data.mjs'), n = await createNote({ title: title || b.title, tags: b.tags, type: b.noteType, cover: b.cover, ...(b.blocks ? { blocks: b.blocks } : { markdown: b.markdown }) }); return { id: n.id }; }
};
const database = {
  list: () => rows(store.all('collection', { archived: false }).filter((c) => !c.system && !c.appId)),
  async read(id) { const c = need(store.get(id)), { dumpDatabase } = await import('../database/build.mjs'), d = dumpDatabase(id); return { ...base(c), parts: [part('rows', `裡面的 ${d.records.length} 筆資料`, false), part('views', `${d.views?.length || 0} 種看法`)], body: (on) => ({ dump: { ...d, records: on.has('rows') ? d.records : [], views: on.has('views') ? d.views : (d.views || []).slice(0, 1) } }) }; },
  async make(b, title) { const { buildDatabase, restoreDatabase } = await import('../database/build.mjs'), col = b.dump ? restoreDatabase(b.dump, { name: title }) : buildDatabase({ ...b.design, name: title || b.design.name }, { extra: (b.rows || []).map(([name, v]) => ({ title: name, ...v })) }); return { id: col.id }; }
};
const space = {
  async list() { const { spaces } = await import('../spaces/space.mjs'); return [{ id: 'now', title: '現在的樣子', icon: 'layout-grid', sub: '側欄、首頁和外觀照現在的' }, ...spaces().filter((s) => s.id && (s.saved || s.first)).map((s) => ({ id: s.id, title: s.title, icon: s.icon || 'layout-grid', sub: s.desc || '' }))]; },
  async read(id) {
    const { snapshot, spaceOf } = await import('../spaces/space.mjs'), s = id === 'now' ? null : need(spaceOf(id)), snap = !s || settings.peek('space') === id || !s.saved ? snapshot() : s.saved, first = snap.tabs?.find((t) => t.id === snap.tab)?.hash; if (s && !s.saved && s.theme) Object.assign(snap, { look: { ...snap.look, 'theme.id': s.theme }, nav: { ...snap.nav, 'nav.pins': s.pins }, today: { 'today.layout': s.today } });
    return { title: s?.title || '我的空間', desc: s?.desc || '', icon: s?.icon || 'layout-grid', tags: [], parts: [part('look', '外觀和主題'), part('nav', '側欄釘選'), part('today', '首頁的排法')], body: (on) => ({ title: s?.title || '我的空間', color: s?.color || '#FFD66B', saved: { look: on.has('look') ? snap.look || {} : {}, nav: on.has('nav') ? snap.nav || {} : {}, today: on.has('today') ? snap.today || {} : {}, first: /^#\/[a-z]+$/.test(first || '') ? first : null } }) };
  },
  async make(b, title) {
    const { newSpace, snapshot, switchTo } = await import('../spaces/space.mjs'), now = snapshot(), s = newSpace({ title: title || b.title, color: b.color, icon: 'layout-grid', keep: false }), hash = b.saved?.first || '#/today', some = (k) => (Object.keys(b.saved?.[k] || {}).length ? b.saved[k] : now[k]);
    store.update(s.id, { saved: { at: now.at, tabs: [{ id: 't1', hash }], tab: 't1', split: null, look: some('look'), nav: some('nav'), today: some('today'), persona: 'chizu', chat: null } }, { undo: false }); return { id: s.id, open: '#/spaces', say: `「${titleOf(s)}」準備好了`, then: { label: '換過去', run: () => switchTo(s.id) } };
  }
};
const agent = {
  async list() { const { personaList } = await import('../../ai/personas.mjs'); return personaList().map((p) => ({ id: p.id, title: p.title, icon: p.icon || 'bot', sub: p.role || p.desc || '' })); },
  async read(id) { const { personaRaw } = await import('../../ai/personas.mjs'), { toFile } = await import('../agents/persona-file.mjs'), p = need(personaRaw(id)), f = JSON.parse(toFile(p)); return { title: p.title, desc: p.desc || '', icon: p.icon || 'bot', tags: [], parts: [...(f.skills.length ? [part('skills', `會的 ${f.skills.length} 個技能`)] : []), ...(f.persona.vars?.length ? [part('vars', '他記住的設定', false)] : [])], body: (on) => ({ file: { ...f, persona: { ...f.persona, vars: on.has('vars') ? f.persona.vars : (f.persona.vars || []).map((v) => ({ ...v, value: '' })) }, skills: on.has('skills') ? f.skills : [] } }) }; },
  async make(b, title) { const { fromFile } = await import('../agents/persona-file.mjs'), { data, skills } = fromFile(JSON.stringify(b.file)); return { id: store.tx('新增助手', () => { const o = store.create('persona', { ...data, title: (title || data.title).slice(0, 24), tools: { ...data.tools, perms: ['read'] } }); skills.forEach((s) => store.create('skill', { ...s, on: true, from: '跟著模板來的', who: [o.id] })); return o; }).id, say: '助手加進來了，先只給他看的權限' }; }
};
const flow = {
  list: () => rows(alive('flow').filter((f) => !f.appId), (f) => f.desc), async read(id) { const f = need(store.get(id)), { toJSON } = await import('../../flow/index.mjs'); return { ...base(f), parts: [], body: () => ({ flow: { ...toJSON(f), id: undefined } }) }; },
  async make(b, title) { const { fromJSON } = await import('../../flow/index.mjs'), { flow: f, warnings } = fromJSON(b.flow), { id, ...rest } = f; return { id: store.create('flow', { ...rest, title: title || f.title, enabled: false, granted: [] }, { label: `新增「${title || f.title}」` }).id, say: warnings[0] || '流程加進來了，看過一遍再打開它' }; }
};
const layoutsNow = async () => import('../today/board.mjs');
const home = {
  async list() { const { layouts } = await layoutsNow(); return layouts().map((l) => ({ id: l.id, title: l.name, icon: l.icon || 'layout-dashboard', sub: `${l.items.length} 個小工具` })); },
  async read(id) { const { layouts } = await layoutsNow(), l = need(layouts().find((x) => x.id === id)); return { title: l.name, desc: '', icon: 'layout-dashboard', tags: [], parts: l.items.map((i) => part(i.id, widgetName(i.id) || '沒開的小工具', !!widgetName(i.id))), body: (on) => ({ name: l.name, items: l.items.filter((i) => on.has(i.id)).map(({ id: w, size, cfg }) => ({ id: w, size, ...(cfg && { cfg }) })) }) }; },
  async make(b, title) { const { newLayout, saveLayout } = await layoutsNow(), before = settings.peek('today.layout', 'day'), lost = b.items.filter((i) => !widgets.has(i.id)).length, id = newLayout(title || b.name); saveLayout(id, { name: (title || b.name).slice(0, 20), items: structuredClone(b.items) }); return { open: '#/today', say: lost ? `首頁換好了，有 ${lost} 個小工具這台沒有，先空著` : '首頁換好了', then: { label: '換回原來的', run: () => settings.set('today.layout', before) } }; }
};
const widget = {
  async list() { const { layouts } = await layoutsNow(); return layouts().flatMap((l) => l.items.filter((i) => widgets.has(i.id)).map((i) => ({ id: l.id + '|' + i.id, title: widgetName(i.id), icon: widgets.get(i.id).icon || 'layers', sub: `在「${l.name}」` }))).filter((x, i, a) => a.findIndex((y) => y.title === x.title) === i); },
  async read(id) { const [lid, wid] = id.split(/\|(.*)/s), { layouts } = await layoutsNow(), it = need(layouts().find((l) => l.id === lid)?.items.find((i) => i.id === wid)), has = Object.keys(it.cfg || {}).length; return { title: widgetName(wid) || '小工具', desc: '', icon: widgets.get(wid)?.icon || 'layers', tags: [], parts: has ? [part('cfg', '調好的設定')] : [], body: (on) => ({ id: wid, size: it.size, ...(has && on.has('cfg') && { cfg: it.cfg }) }) }; },
  async make(b) { if (!widgets.has(b.id)) throw new Error('這台沒有這個小工具。它可能來自還沒裝的外掛，或是那個功能關起來了。'); const { currentLayout, saveLayout } = await layoutsNow(), l = currentLayout(), before = l.items; saveLayout(l.id, (x) => ({ items: [...x.items.filter((i) => i.id !== b.id), structuredClone(b)] })); return { open: '#/today', say: `放到「${l.name}」首頁了`, then: { label: '復原', run: () => saveLayout(l.id, { items: before }) } }; }
};
const journal = {
  async list() { const { allPages, titleOfPage } = await import('../journal/data.mjs'); return allPages().slice(-200).reverse().map((p) => ({ id: p.id, title: titleOfPage(p) || p.date, icon: 'notebook', sub: p.date })); },
  async read(id) {
    const p = need(store.get(id)), { titleOfPage } = await import('../journal/data.mjs'), printed = (e) => e.d || (e.auto && !e.text), photos = p.elements.filter((e) => e.t === 'photo' && e.blob).length;
    return { title: titleOfPage(p) || '我的手帳頁', desc: '', icon: 'notebook', tags: [], parts: [part('words', '寫的字', false), ...(photos ? [part('photos', `${photos} 張照片`, false)] : []), part('deco', '貼紙和裝飾')], body: (on) => ({ title: on.has('words') ? p.title || '' : '', style: p.style, paper: p.paper, layout: p.layout, tags: [], elements: p.elements.flatMap((e) => {
      if (e.t === 'text' && !printed(e) && !on.has('words')) { const { done, h0, ...x } = e; return [{ ...x, text: '', ...(h0 && { h: h0 }), hint: (e.hint || e.text || '寫字').split('\n')[0].slice(0, 12) }]; } if (e.t === 'photo' && !on.has('photos')) { const { blob, poster, iw, ih, cap, fit, ...x } = e; return [{ ...x, role: 'photo' }]; } if (!on.has('words') && e.t === 'cal') return [{ ...e, notes: {} }]; if (!on.has('words') && e.t === 'table') return [{ ...e, cells: {} }]; if (!on.has('words') && e.t === 'track') { const { v, ...x } = e; return [x]; }
      return !on.has('deco') && ['sticker', 'tape', 'stamp', 'draw', 'shape'].includes(e.t) && !e.d && !e.role ? [] : [e]; }) }) };
  },
  async make(b, title) { const { addPage, elId } = await import('../journal/data.mjs'), p = addPage(today(), undefined, { title: b.title || '', style: b.style, paper: b.paper, layout: b.layout, tags: b.tags || [], elements: b.elements.map((e) => ({ ...e, id: elId() })) }, { label: `新增手帳「${title}」` }); return { id: p.id }; }
};
const form = {
  list: () => rows(alive('form'), (f) => `${f.questions?.length || 0} 題`),
  read(id) { const f = need(store.get(id)); return { ...base(f), parts: [part('desc', '說明'), part('look', '樣子和封面'), ...(f.rules?.length ? [part('rules', '條件')] : []), part('thanks', '填完看到的話')], body: (on) => ({ title: f.title, desc: on.has('desc') ? f.desc : '', mode: f.mode, questions: f.questions, rules: on.has('rules') ? f.rules : [], thanks: on.has('thanks') ? f.thanks : { title: '', text: '' }, ...(on.has('look') && { look: f.look }), sendText: f.sendText, numbered: f.numbered }) }; },
  async make(b, title) { const { createForm } = await import('../forms/model.mjs'); return { id: createForm({ ...structuredClone(b), title: title || b.title }).id }; }
};
const app = {
  list: () => rows(alive('app'), (a) => a.desc),
  async read(id) { const a = need(store.get(id)), { exportApp, importApp } = await import('../../genesis/install.mjs'), full = importApp(await exportApp(a, { data: true, as: 'object' })).spec, n = full.tables.reduce((s, t) => s + (t.rows?.length || 0), 0); return { ...base(a), parts: [part('rows', `裡面的 ${n} 筆資料`, false), ...(full.automations?.length ? [part('flows', `${full.automations.length} 條自動化`)] : [])], body: (on) => ({ spec: { ...full, tables: on.has('rows') ? full.tables : full.tables.map((t) => ({ ...t, rows: [] })), automations: on.has('flows') ? full.automations : [] } }) }; },
  async make(b, title) { const { installApp } = await import('../../genesis/install.mjs'); return { id: installApp({ ...b.spec, name: title || b.spec.name }, { from: 'template' }).id }; }
};
export const KINDS = { page, database, space, agent, flow, home, widget, journal, form, app };

// ---------- 圖片和檔案 ----------
const BLOB = /^blob_\w+$/, swap = (v, m) => (typeof v === 'string' ? m.get(v) || v : Array.isArray(v) ? v.map((x) => swap(x, m)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x, m)])) : v);
export function blobsIn(v, out = new Set()) { if (typeof v === 'string') { if (BLOB.test(v)) out.add(v); } else if (v && typeof v === 'object') Object.values(v).forEach((x) => blobsIn(x, out)); return out; }
/** 模板自己留一份檔案，原本的刪掉也不會破圖 */
export async function ownFiles(body) { const m = new Map(); for (const id of blobsIn(body)) { const r = await blobs.get(id); if (r) { const to = newId('blob'); await blobs.put(r.blob, { name: r.name, id: to }); m.set(id, to); } } return m.size ? swap(body, m) : body; }
export async function filesOf(bodies) { const out = {}; for (const id of blobsIn(bodies)) { const r = await blobs.get(id); if (r) out[id] = await new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = () => no(f.error); f.readAsDataURL(r.blob); }); } return out; }
/** 匯入的檔案放進檔案庫，內容裡的編號一起換。只收圖片、聲音、影片、字型 */
export async function adoptFiles(list, files) { const m = new Map(); for (const [id, url] of Object.entries(files || {})) { try { const blob = await (await fetch(url)).blob(), to = newId('blob'); await blobs.put(blob, { id: to, name: '模板附的檔案' }); m.set(id, to); } catch { /* 壞掉的圖就空著 */ } } return m.size ? list.map((t) => ({ ...t, body: swap(t.body, m) })) : list; }
export const openOf = (r) => r.open || (r.id && store.peek(r.id) && routeOf(store.peek(r.id))) || '#/today';
