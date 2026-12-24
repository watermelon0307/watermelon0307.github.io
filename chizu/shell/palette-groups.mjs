// 搜尋列要列出哪些東西、怎麼分組。畫面在 palette.mjs。
import { settings } from '../core/settings.mjs';
import { store } from '../core/store.mjs';
import { commandList, iconOf, isOn, kindInfo, kinds, moduleList, routeOf, runTool, titleOf } from '../core/registry.mjs';
import { foldText } from '../core/find.mjs';
import { go, link } from '../core/router.mjs';
import { fmtAgo } from '../core/time.mjs';
import { toast } from '../core/ui/overlay.mjs';
import { recentQueries, savedSearches } from '../core/search/saved.mjs';
import { ask } from './ai.mjs';

export const keysOf = (c) => { const own = settings.get('space.keys', {})[c.id] ?? settings.get('keys.custom', {})[c.id]; return own === '' ? [] : own ? [own] : [].concat(c.keys || []); };
// 比對：開頭 > 中間 > 依序出現的字；q 要先用 foldText 折過
export function match(q, ...texts) {
  let best = 0; for (const t0 of texts) { const t = foldText(t0); if (!t) continue; if (t === q) return 1; const i = t.indexOf(q); let s = i === 0 ? 0.92 : i > 0 ? 0.74 : 0; if (!s && q.length > 1) { let k = 0; for (const c of t) if (c === q[k]) k++; if (k === q.length) s = 0.34 * (q.length / t.length) + 0.2; } best = Math.max(best, s); } return best;
}
// 「最近改過」只放自己寫的東西；AI 人格、技能、資料夾這些設定類的不佔位置（找得到，只是不列）
const QUIET = new Set(['chat', 'persona', 'skill', 'team', 'prompt', 'flownode', 'flowtpl', 'folder', 'calendar', 'habitlog']);
const bare = (t) => String(t).replace(/[\s…，。、,.]/g, '').slice(0, 24), same = (a, b) => { const x = bare(a), y = bare(b); return !!y && (x.startsWith(y) || y.startsWith(x)); };
const remember = (id) => settings.set('find.recent', (v = []) => [id, ...v.filter((x) => x !== id)].slice(0, 8));

const cmdItem = (c) => ({ key: 'c' + c.id, icon: c.icon || 'terminal-window', title: c.title, keys: keysOf(c)[0], sub: c.sub, about: c.sub, run: () => { remember('c' + c.id); c.run(); } });
const modItem = (m) => ({ key: 'm' + m.id, icon: m.icon, tone: m.tint, title: m.name, sub: isOn(m.id) ? m.desc : '目前收起來了', about: m.desc, hash: link(m.id), run: () => { remember('m' + m.id); go(link(m.id)); } });
const MEDIA = { image: '圖片', video: '影片', audio: '錄音', subs: '字幕' }, EXT = [[/\.(glb|gltf|obj|fbx|stl|blend|vrm|pmx|3mf|usdz)$/i, '3D 模型'], [/\.pdf$/i, 'PDF']];
export const kindLabel = (o) => (o.kind === 'media' && (MEDIA[o.mediaType] || EXT.find(([re]) => re.test(o.fileName || o.title || ''))?.[1])) || kindInfo(o.kind).name;
const pictureOf = (o) => (o.mediaType === 'image' && o.blobId) || (typeof o.poster === 'string' && o.poster.startsWith('blob_') && o.poster) || '';
/** 一筆內容。hit 是 core/search 的結果，spot 是命中的地方（哪一段、第幾秒） */
export function objItem(o, hit, spot) {
  const title = titleOf(o), text = hit?.hits?.find((x) => x.field === 'text'), plain = kindInfo(o.kind).private ? '' : [spot?.snippet, text?.snippet, kindInfo(o.kind).sub?.(o)].find((x) => x && !same(x, title)), at = plain && plain === spot?.snippet ? spot : null;
  return { key: o.id, icon: iconOf(o), pic: pictureOf(o), title, sub: plain || '', marks: at?.marks || (plain && plain === text?.snippet ? text.marks : null), place: [hit?.miss?.join('、'), at?.place].filter(Boolean).join('・'), meta: `${kindLabel(o)}・${fmtAgo(o.updatedAt)}`, object: o, miss: hit?.miss, hash: at?.hash || routeOf(o), run: () => go(at?.hash || routeOf(o) || '#/apps') };
}

/** 還沒打字：存起來的、最近找過、最近用過、最近改過、可以試試 */
export function idleGroups({ kind, search }) {
  const out = [], add = (title, items, more) => items.length && out.push({ title, items, ...more }), cmds = commandList(), mods = moduleList();
  if (!kind) {
    add('存起來的搜尋', savedSearches().slice(0, 6).map((s) => ({ key: 's' + s.id, icon: 'bookmark', title: s.text, about: '點一下，用現在的內容再找一次', stay: true, run: () => search(s.text, s) })));
    add('最近找過', recentQueries().slice(0, 4).map((t) => ({ key: 'q' + t, icon: 'clock', title: t, about: '再找一次', stay: true, run: () => search(t) })), { clear: true });
    add('最近用過', settings.peek('find.recent', []).map((k) => (k[0] === 'c' ? cmds.find((c) => c.id === k.slice(1)) : mods.find((m) => m.id === k.slice(1)))).filter(Boolean).slice(0, 5).map((x) => (x.run ? cmdItem(x) : modItem(x))));
  }
  const mine = (o) => !o.deletedAt && !o.secret && !store.veiled(o) && (kind ? o.kind === kind : kinds.has(o.kind) && !QUIET.has(o.kind) && kindInfo(o.kind).recent !== false && kindInfo(o.kind).route(o));
  add('最近改過', store.everything().filter(mine).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)).slice(0, kind ? 30 : 8).map((o) => objItem(o)));
  if (!kind) add('可以試試', cmds.filter((c) => c.tip).slice(0, 6).map(cmdItem));
  return out;
}

const pick = (l, f, n) => l.map((x) => [f(x), x]).filter((x) => x[0] > 0.3).sort((a, b) => b[0] - a[0]).slice(0, n);
export function commandGroups(term, { only = false, heard = () => 0 } = {}) {
  if (only && !term) return [{ title: '指令', items: commandList().map(cmdItem) }];
  const mods = only ? [] : pick(moduleList(), (m) => Math.max(match(term, m.name, m.en, m.id, ...(m.alias || []), ...(m.also || [])), heard(m.name)), 5), cmds = pick(commandList(), (c) => Math.max(match(term, c.title), match(term, c.keywords) * 0.8, heard(c.title)), only ? 40 : 5);
  return [{ title: '功能', items: mods.map((x) => modItem(x[1])) }, { title: '指令', items: cmds.map((x) => cmdItem(x[1])) }].filter((g) => g.items.length);
}

export const planGroup = (plans, q) => ({ title: '照這句話做', items: plans.map((p, i) => ({ key: 'p' + i, icon: p.tool.icon || 'magic-wand', tone: 'cheese', title: p.tool.title, sub: p.tool.brief?.(p.args) || p.text, about: p.tool.brief?.(p.args) || p.text, run: () => doPlan(p, q) })) });
async function doPlan(p, q) { if (p.ask?.length) return ask(q); try { const r = await runTool(p.tool.name, p.args, { source: 'user' }); toast(r.message || '好了', { undo: r.undoId }); if (r.open) go(r.open); } catch (e) { toast(e.message, { tone: 'bad' }); } }

const FAMILY = [['筆記', ['note', 'journal', 'sticky', 'folder', 'memo', 'meeting', 'webclip', 'transdoc', 'thought', 'idea']], ['待辦與日程', ['task', 'event', 'project', 'goal', 'habit', 'countdown']], ['檔案與影音', ['media', 'asset', 'file', 'photoalbum', 'font', 'book', 'paper', 'textbook']]];
const familyOf = (o) => FAMILY.find((f) => f[1].includes(o.kind))?.[0] || '其他';
/** 找到的內容：有條件時分成「最像你說的」和「差一點的」；沒有條件時先列最相關的，其餘照種類分開 */
export function hitGroups(res, { spots, wide, onWiden }) {
  const item = (x) => objItem(x.object, x, spots?.get(x.id)), out = [], add = (title, list, n, id = title) => { if (!list.length) return; const all = wide === id, items = list.slice(0, all ? 60 : n).map(item); if (!all && list.length > n + 1) items.push({ key: 'more' + id, icon: 'dots-three', title: `還有 ${list.length - n} 筆`, stay: true, more: true, run: () => onWiden(id) }); else if (!all && list.length === n + 1) items.push(item(list[n])); out.push({ title, items }); };
  if (res.sense.chips.length) { add(res.relaxed === 'words' ? `沒有寫到「${res.sense.words}」，先列條件符合的` : '最像你說的', res.best, 6); add(res.best.length ? '差一點的' : '沒有完全符合的，這些最接近', res.near, res.best.length ? 5 : 8); return out; }
  if (res.best.length <= 7) { add('內容', res.best, 7); return out; }
  add('最相關', res.best.slice(0, 4), 4); const rest = new Map(); for (const x of res.best.slice(4)) { const f = familyOf(x.object); rest.set(f, [...(rest.get(f) || []), x]); }
  for (const f of [...FAMILY.map((x) => x[0]), '其他']) add(f, rest.get(f) || [], 3); return out;
}
