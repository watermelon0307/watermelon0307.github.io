// 知識庫的資料：哪些東西算、現在分成哪幾個主題、連到哪裡。主題在背景算好就記著，內容改了再算。
import { signal, useEffect } from '../../core/lib.mjs';
import { db } from '../../core/db.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { kinds, titleOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { docOf, openInside } from '../../core/search/gather.mjs';
import { graphOf, linksIn } from '../notes/links.mjs';
import { createNote, isBlankNote, isSealed, openedAt, startDraft, wordsOf } from '../notes/data.mjs';
import { dryness, paraOf, stageOf, WATER } from './think.mjs';

// 自己寫的、讀進來留著的。待辦、日程、檔案不算「知識」，但有連到的會出現在圖上
export const KNOW = ['note', 'webclip', 'book', 'paper', 'textbook', 'idea', 'thought', 'transdoc'];
export function pool({ archived = true } = {}) { return KNOW.filter((k) => kinds.has(k)).flatMap((k) => store.all(k, archived ? {} : { archived: false })).filter((o) => !o.secret && !(o.kind === 'note' && (isSealed(o) || isBlankNote(o)))); }
export const peek = (id) => store.peek(id);
export const para = (o) => paraOf(o, peek);
export const setPara = (ids, v) => store.tx(v ? '放到知識庫的哪一格' : '改回自動分', () => [].concat(ids).forEach((id) => store.update(id, { para: v || null }, { keepTime: true })));

/** 長度、連了幾條、長到哪裡、多久沒澆水 */
export function vitals(o, degree) {
  const size = o.kind === 'note' ? wordsOf(o).length : docOf(o).text.length, links = degree?.get(o.id) ?? linksOfNote(o), stage = stageOf(o, { size, links }); return { size, links, stage, ...dryness(o, stage, Date.now(), { ...WATER, ...settings.peek('brain.water', {}) }), opened: openedAt().get?.(o.id) || 0 };
}
const linksOfNote = (o) => (o.kind === 'note' ? linksIn(o).length : 0) + (o.links?.length || 0);

/** 建立一則筆記並打開 */
export async function writeNew(fields, label) { const n = await createNote(fields, { label }); go('#/notes/' + n.id); return n; }
/** 打開空白的一則；寫下第一個字才真的建立，沒寫就不留東西 */
export const startNew = (fields = {}) => go('#/notes/' + startDraft(fields));

// ---------- 圖 ----------
/** 筆記和它連到的東西 → { nodes, edges }。還沒寫的是 ghost */
export function mapOf(list = pool()) {
  const notes = list.filter((o) => o.kind === 'note'), g = graphOf(notes, { others: true }), had = new Set(g.nodes.map((n) => n.id)), nodes = [...g.nodes], edges = [...g.edges];
  for (const o of list) if (!had.has(o.id)) { had.add(o.id); nodes.push({ id: o.id, title: titleOf(o), kind: o.kind, tags: o.tags || [], time: o.createdAt }); }
  for (const o of list) if (o.kind !== 'note') for (const l of o.links || []) if (had.has(l?.to)) edges.push({ from: o.id, to: l.to, rel: l.rel, directed: true });
  return { nodes, edges };
}
export function degrees(edges) { const n = new Map(); for (const e of edges) { n.set(e.from, (n.get(e.from) || 0) + 1); n.set(e.to, (n.get(e.to) || 0) + 1); } return n; }

// ---------- 主題 ----------
export const topicSig = signal({ ready: false, busy: false, topics: [], of: {}, near: [], mentions: [], words: {}, themes: [], count: 0 });
const KEEP = 'brain.topics', V = 2; let worker = null, waiting = new Map(), n = 0, last = '', timer = 0, listening = false;
export const stampOf = (list) => { let s = 0; for (const o of list) s = (s * 31 + (Date.parse(o.updatedAt) || 0) + (o.version || 0) + (o.tags?.length || 0)) % 2147483647; return `${V}.${list.length}.${s}`; };
async function run(act, ...args) {
  if (worker !== false && typeof Worker === 'function') try {
    if (!worker) { worker = new Worker(new URL('./worker.mjs', import.meta.url), { type: 'module', name: 'chizu-brain' }); worker.onmessage = ({ data }) => { const p = waiting.get(data.n); waiting.delete(data.n); if (data.err) p?.no(new Error(data.err)); else p?.ok(data.ok); }; worker.onerror = () => { worker = false; waiting.forEach((p) => p.no(new Error('worker'))); waiting.clear(); }; }
    return await new Promise((ok, no) => { waiting.set(++n, { ok, no }); worker.postMessage({ n, act, args }); });
  } catch (e) { if (e.message !== 'worker') throw e; }
  return (await import(act === 'layout3' ? './space-layout.mjs' : './topics.mjs'))[act](...args);
}
/** 立體地圖的位置：一千個節點要算半秒，放在同一個 worker 裡 */
export const solidLayout = (graph, before) => run('layout3', graph, before);
export const forTopics = (o) => { const d = docOf(o); return { id: o.id, title: titleOf(o), tags: d.tags, text: d.text.slice(0, 20000), time: o.updatedAt }; };
/** 最近寫的各種東西（待辦、收件箱也看），拿來找「最近在想什麼」 */
const lately = () => ['note', 'idea', 'thought', 'memo', 'journal', 'inbox', 'task', 'sticky', 'webclip'].filter((k) => kinds.has(k)).flatMap((k) => store.all(k)).filter((o) => !o.secret && !(o.kind === 'note' && isSealed(o)));
export async function loadTopics(force = false) {
  const list = pool(), key = stampOf(list); if (!force && key === last && topicSig.peek().ready) return topicSig.peek(); if (topicSig.peek().busy) return topicSig.peek();
  topicSig.value = { ...topicSig.peek(), busy: true }; last = key; await openInside();
  try {
    const old = !force && (await db.kvGet(KEEP).catch(() => null)), days = settings.peek('brain.radar.days', 21);
    const g = mapOf(list), base = old?.key === key ? old.data : await run('buildTopics', list.map(forTopics), g.edges.map((e) => ({ from: e.from, to: e.to })));
    const themes = await run('recentThemes', lately().map(forTopics), { now: Date.now(), days }); if (old?.key !== key) db.kvSet(KEEP, { key, data: base }).catch(() => {});
    topicSig.value = { ...base, themes, ready: true, busy: false, count: list.length }; return topicSig.peek();
  } catch (e) { last = ''; topicSig.value = { ...topicSig.peek(), ready: true, busy: false }; throw e; }
}
/** 元件用：打開就算，內容改過兩秒後再算一次 */
export function useTopics() {
  useEffect(() => { loadTopics().catch((e) => console.warn('[第二大腦]', e)); if (!listening) { listening = true; store.on(() => { clearTimeout(timer); timer = setTimeout(() => loadTopics().catch(() => {}), 2000); }); } }, []);
  return topicSig.value;
}
export const topicOf = (id, t = topicSig.peek()) => t.topics.find((x) => x.id === t.of[id]) || null;
export const topicName = (t) => settings.get('brain.names', {})[t.hub] || t.name;
export const renameTopic = (t, name) => settings.set('brain.names', (m = {}) => ({ ...m, [t.hub]: name.trim() || undefined }));

// ---------- 建議連結 ----------
const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
/** 還沒連、但應該有關的 → [{ a, b, why, kind:'name'|'like', words, score }]，按過「不用」的不再出現 */
export function linkIdeas(t = topicSig.peek(), { of, limit = 60 } = {}) {
  const g = mapOf(), linked = new Set(g.edges.map((e) => pairKey(e.from, e.to))), no = settings.peek('brain.nolink', {}), out = [], seen = new Set(), live = (id) => { const o = store.peek(id); return o && !o.deletedAt && !o.archived && !o.daily; };
  const add = (a, b, more) => { const k = pairKey(a, b); if (seen.has(k) || linked.has(k) || no[k] || !live(a) || !live(b) || (of && a !== of && b !== of) || store.peek(a).notDupe?.includes(b)) return; seen.add(k); out.push({ key: k, a, b, ...more }); };
  for (const m of t.mentions) if (store.peek(m.from)?.kind === 'note') add(m.from, m.to, { kind: 'name', score: 1, words: [], why: `寫到了「${titleOf(store.peek(m.to) || {})}」，但還沒連過去` });
  for (const p of t.near) if (p.score > 0.2 && p.words.length > 1) add(p.a, p.b, { kind: 'like', score: p.score, words: p.words, why: `都提到${p.words.slice(0, 3).map((w) => `「${w}」`).join('')}` });
  return out.sort((x, y) => y.score - x.score).slice(0, limit);
}
export async function acceptLink(x, rel = null) {
  if (x.kind === 'name') { const { mentionsOf, linkMention } = await import('../notes/links.mjs'), hit = mentionsOf(x.b, 80).find((m) => m.note.id === x.a); if (hit) return linkMention(x.a, hit.at, titleOf(store.peek(x.b))); }
  store.tx('把兩則連起來', () => store.link(x.a, x.b, rel || undefined));
}
export const refuseLink = (x) => settings.set('brain.nolink', (m = {}) => { const l = Object.entries({ ...m, [x.key]: 1 }); return Object.fromEntries(l.slice(-600)); });
export const allowLink = (x) => settings.set('brain.nolink', (m = {}) => { const { [x.key]: _, ...rest } = m; return rest; });
