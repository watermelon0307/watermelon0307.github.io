// 把裝好的外掛接到芝芝各處：小工具、區塊、工具、指令、節點、匯入匯出、畫布、帽子、語言。
// 看 kind:'ext' 的物件變化自己接上或拿掉，所以安裝、停用、移除、從別台同步過來都走同一條路。
import { effect, untracked } from '../core/lib.mjs';
import { store } from '../core/store.mjs';
import { settings } from '../core/settings.mjs';
import { widgets, tools, commands, slots, regSig, defineWidget, defineTool, defineCommand, defineSlot, moreReady } from '../core/registry.mjs';
import { widgetFor, blockFor } from './parts.mjs';
import { runExt, tellConfig, extOf, allExts } from './run.mjs';
import { cleanShapes, paint } from './ui-check.mjs';
import * as goods from './goods.mjs';

const live = new Map();                                                             // extId → { key, off:[…] }
const bump = () => { regSig.value = regSig.peek() + 1; }, toolName = (r, p) => `x_${r.extId.replace(/-/g, '_')}_${p.id.replace(/-/g, '_')}`.slice(0, 64), icon = (r, p) => p.icon || r.icon || 'puzzle';
const PERMS = new Set(['read', 'create', 'update', 'delete', 'external']), schema = (s) => (s?.type === 'object' && s.properties ? s : { type: 'object', properties: s && typeof s === 'object' && !s.type ? s : {} });
const goesOut = (r) => r.manifest.permissions.some((p) => p.type === 'net');
const addTool = (r, p, kind, more) => { const name = toolName(r, p); defineTool({ name, title: p.title || p.name, desc: `${p.desc || p.name}（外掛「${r.title}」）`.slice(0, 600), perm: PERMS.has(p.perm) ? p.perm : goesOut(r) ? 'external' : 'read', icon: icon(r, p), module: 'store', params: schema(p.params), ext: r.extId, run: async (args) => { const v = await (await runExt(r.extId)).call(kind, p.id, [args]); return more ? more(v) : v && typeof v === 'object' && !Array.isArray(v) && ('message' in v || 'data' in v) ? { message: String(v.message || '完成').slice(0, 400), data: v.data } : { message: typeof v === 'string' ? v.slice(0, 400) : '完成', data: v }; } }); return () => tools.delete(name); };

const PLUG = {
  widgets: (r, p) => { const id = `x:${r.extId}:${p.id}`; defineWidget({ id, title: p.name, desc: p.desc || r.desc, icon: icon(r, p), sizes: Array.isArray(p.sizes) && p.sizes.every((s) => ['s', 'm', 'l'].includes(s)) && p.sizes.length ? p.sizes : ['m'], module: 'store', load: async () => ({ default: widgetFor(r.extId, p) }) }); return () => widgets.delete(id); },
  tools: (r, p) => addTool(r, p, 'tool'),
  sources: (r, p) => addTool(r, { ...p, id: 'source-' + p.id, name: `讀取${p.name}`, params: undefined, perm: undefined }, 'source', (v) => ({ message: `讀到 ${v?.rows?.length || 0} 列`, data: v })),
  commands: (r, p) => { const id = `x.${r.extId}.${p.id}`; defineCommand({ id, title: p.name, icon: icon(r, p), keywords: `${r.title} 外掛`, module: 'store', run: async () => { try { await (await runExt(r.extId)).call('command', p.id, []); } catch (e) { (await import('../core/ui.mjs')).toast(e.message, { tone: 'bad' }); } } }); return () => commands.delete(id); },
  importers: (r, p) => { const id = `x.${r.extId}.in.${p.id}`; defineCommand({ id, title: p.name, icon: icon(r, p), keywords: `匯入 ${r.title} 檔案`, module: 'store', run: () => import('./files.mjs').then((m) => m.openImporter(r.extId, p)) }); return () => commands.delete(id); },
  exporters: (r, p) => { const id = `x.${r.extId}.out.${p.id}`, kind = p.for || 'note', run = (o) => import('./files.mjs').then((m) => m.runExporter(r.extId, p, o)); defineCommand({ id, title: p.name, icon: icon(r, p), keywords: `匯出 ${r.title}`, module: 'store', run: () => run() }); defineSlot({ id, at: 'object.menu', module: 'store', item: (o) => (o.kind === kind ? { label: p.name, icon: icon(r, p), run: () => run(o) } : null) }); return () => { commands.delete(id); slots.delete(id); }; },
  canvas: async (r, p) => { const { STARTS } = await import('../modules/canvas/starts.mjs'), id = `x-${r.extId}-${p.id}`; let doc = r.docs?.[p.id]; if (!doc) { const { cleanDoc } = await import('./files.mjs'); doc = cleanDoc(await (await runExt(r.extId)).call('canvas', p.id, [{}])); const now = extOf(r.extId); if (now) store.update(now.id, { docs: { ...now.docs, [p.id]: doc } }, { undo: false, keepTime: true }); } STARTS.push({ group: p.group || 'idea', id, name: p.name, icon: icon(r, p), ext: r.extId, make: () => structuredClone(doc) }); return () => { const i = STARTS.findIndex((s) => s.id === id); if (i >= 0) STARTS.splice(i, 1); }; },
  nodes: async (r, p) => { const { defineNode, dropNode } = await import('../flow/registry.mjs'), type = `x.${r.extId}.${p.id}`; defineNode({ type, name: p.name, desc: p.desc, icon: icon(r, p), group: ['data', 'ai', 'action', 'logic', 'code'].includes(p.group) ? p.group : 'data', level: goesOut(r) ? 'external' : 'read', keywords: r.title, fields: Array.isArray(p.fields) ? p.fields : [], outputs: Array.isArray(p.outputs) ? p.outputs : [{ id: 'data', name: '結果', type: 'json' }], run: async (ctx) => { const v = await (await runExt(r.extId)).call('node', p.id, [ctx.params]); return v && typeof v === 'object' && !Array.isArray(v) ? v : { data: v }; } }); return () => dropNode(type); },
  hats: async (r, p) => { const [{ HATS }, { HAT_NAMES }, H] = await Promise.all([import('../mascot/hats.mjs'), import('../mascot/svg.mjs'), import('../mascot/parts.mjs')]), id = `x-${r.extId}-${p.id}`; HATS[id] = { name: p.name.slice(0, 8), tilt: Math.max(-20, Math.min(20, +p.tilt || 0)), draw: () => drawHat(p.shapes || p.data?.shapes, H) }; HAT_NAMES[id] = p.name.slice(0, 8); return () => { delete HATS[id]; delete HAT_NAMES[id]; if (settings.peek('mascot.look')?.hat === id) settings.set('mascot.look', (l) => ({ ...l, hat: 'plain' })); }; }
};
/** 帽子只收路徑和顏色，由芝芝自己畫上墨線，不收 SVG 原始碼 */
export function drawHat(list, H) { return cleanShapes((Array.isArray(list) ? list : []).slice(0, 40), 40).map((q) => { const c = paint(q.fill), fill = c && c !== 'none' ? c : '#ffd262', d = q.s === 'path' ? q.d : q.s === 'circle' ? H.disc(q.x || 0, q.y || 0, q.r || 4) : ''; if (!d) return ''; return q.stroke ? H.ink(d, [0.8, q.width || 2, 0.8], paint(q.stroke)) : q.round ? H.path(d, fill) : H.shape(d, fill); }).join(''); }

/** 編輯器的區塊：關著的也要登記，筆記裡的那一塊才知道自己是誰的 */
async function wireBlocks(list) {
  const all = list.flatMap((r) => (r.manifest.blocks || []).map((p) => [r, p])); if (!all.length && !live.has('#blocks')) return; live.set('#blocks', { key: '', off: [] });
  const { defineBlock, blockType } = await import('../editor/registry.mjs');
  for (const [r, p] of all) { const type = `ext.${r.extId}.${p.id}`, key = `${r.hash}${r.on}`; if (blockType(type)?.key === key) continue; defineBlock({ type, key, name: p.name, group: p.group || 'more', icon: icon(r, p), keywords: `${p.keywords || ''} ${r.title} 外掛`, hidden: !r.on, when: () => !!extOf(r.extId)?.on, make: () => ({ content: '', data: p.data && typeof p.data === 'object' ? structuredClone(p.data) : {} }), View: blockFor(r.extId, p), toText: (b) => b.content || '' }); }
}
async function plug(r) {
  const slot = { key: r.hash, off: [] }; live.set(r.extId, slot);
  for (const [key, add] of Object.entries(PLUG)) for (const p of r.manifest[key] || []) { try { const off = await add(r, p); if (live.get(r.extId) === slot) slot.off.push(off); else off(); } catch (e) { console.warn(`外掛「${r.title}」的「${p.name}」接不上`, e); } }
  if (r.manifest.calendars && r.on) goods.refresh(r, { force: false }).catch(() => {}); bump();
}
function unplug(extId) { const s = live.get(extId); if (!s) return; live.delete(extId); for (const f of s.off) { try { f(); } catch { /* 已經不在了 */ } } bump(); }

let stopLang = null, langOn = '';
async function language(list) {
  const want = settings.peek('lang.pack') || '', [extId, id] = want.split('/'), r = list.find((x) => x.extId === extId && x.on), p = r?.manifest.languages?.find((l) => l.id === id), key = p ? want + r.hash : ''; if (key === langOn) return; langOn = key; stopLang?.(); stopLang = null;
  if (p) { const { startLang } = await import('./lang.mjs'); if (langOn === key) stopLang = startLang(p.words || p.data?.words || p.data || {}, p.id); }
}
let going = null, again = false;
async function match() {
  if (going) { again = true; return going; }
  going = (async () => { do { again = false; const list = allExts(); for (const [id, s] of [...live]) { if (id === '#blocks') continue; const r = list.find((x) => x.extId === id); if (!r?.on || r.hash !== s.key) unplug(id); } await wireBlocks(list); for (const r of list) { if (r.on && !live.has(r.extId)) await plug(r); else if (r.on) tellConfig(r); } await language(list); } while (again); })().finally(() => { going = null; }); return going;
}
/** 開機後叫一次；之後自己跟著變。多叫幾次也只會開始一次 */
let started = null;
export const startExts = () => (started ||= begin());
async function begin() { await moreReady(); effect(() => { store.all('ext'); settings.get('lang.pack'); untracked(() => match()); }); return match(); }
