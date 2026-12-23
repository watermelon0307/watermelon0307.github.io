// 使用者自己做的節點：存成物件（kind 'flownode'），每一個登錄成 custom.<物件 id>，在隔離的環境裡執行。
//
//   { title, desc, icon, keywords, group:'data'|'action'|'code', timeoutSeconds,
//     fields:  [{ id, label, type, default, required, hint, options:[{v,label}], when:{ field, is } }]，type 用 FLOW.md 第 4 節那些
//     outputs: [{ id, name, type, sample }]，不寫就是一個 result
//     code:    函式的內容，看得到 input（{ 欄位代號: 值 }）和 api；return { 輸出代號: 值 }，或直接 return 一個值（給第一個輸出）
//     perm:    要用到的權限代號，有列的 api 才能用：
//                'network.request:api.example.com' → await api.fetch(網址, { method, headers, body, json })（只能連列出的網站；標頭可以寫 {{secret:名稱}}）
//                'tool.task_create' → await api.tool('task_create', { … })
//                'ai.generate' → await api.ai(提示詞, { system, json }) }
//
//   checkCustom(o) → [{ field, message }] 有問題的地方；tryCustom(o, params) → { ok, output, logs, error, ms } 工坊的試跑，不會真的動到資料。
import { store, ready } from '../../core/store.mjs';
import { defineKind, tools, PERMS } from '../../core/registry.mjs';
import { defineNode, dropNode, defaultsOf } from '../registry.mjs';
import { resolveParams } from '../expr.mjs';
import { permInfo } from './perms.mjs';
import { runCode, codeError } from './code.mjs';
import { bullets, clampNum, clip, fail, inputText, show, stopped, toText, undoWrite, uniq } from './util.mjs';

const ID = /^[a-z][a-z0-9_]*$/i, GROUP_OK = ['data', 'action', 'code'], RANK = Object.keys(PERMS);
export const CUSTOM = 'custom.', customType = (o) => CUSTOM + (typeof o === 'object' ? o.id : o);
export const blankNode = () => ({
  title: '', desc: '', icon: 'puzzle', group: 'code', keywords: '', timeoutSeconds: 10, perm: [],
  fields: [{ id: 'text', label: '文字', type: 'longtext', required: true, default: '', hint: '' }], outputs: [{ id: 'text', name: '結果', type: 'longtext', sample: '' }],
  code: '// input 是上面填的欄位，return 的東西會變成輸出\nreturn { text: input.text.trim() };\n'
});
defineKind({ kind: 'flownode', name: '自訂節點', icon: 'puzzle', color: 'taro', linkable: false, route: (o) => '#/agents/node/' + o.id, text: (o) => [o.title, o.desc, o.keywords].filter(Boolean).join('\n'), sub: (o) => o.desc || '', defaults: () => { const { title, icon, ...rest } = blankNode(); void title; return rest; } });

// ---------- 這個節點能用的功能 ----------
const permsOf = (o) => uniq([].concat(o.perm || []).map(String).filter(Boolean)), hostsOf = (o) => permsOf(o).filter((p) => p.startsWith('network.request:')).map((p) => p.slice(16).toLowerCase());
const levelOf = (o) => permsOf(o).reduce((m, p) => { const l = permInfo(p).level; return RANK.indexOf(l) > RANK.indexOf(m) ? l : m; }, 'read');
function apiOf(o, ctx, undo) {
  const perms = permsOf(o), hosts = hostsOf(o), api = {};
  if (hosts.length) api.fetch = async (url, { method = 'GET', headers = {}, body, json } = {}) => {
    let host; try { host = new URL(url).host.toLowerCase(); } catch { throw new Error(`網址不對：${clip(url, 60)}`); } if (!hosts.includes(host)) throw new Error(`這個節點沒有連到 ${host} 的權限，請到自訂節點加上。`);
    const [{ request }, { secrets }] = await Promise.all([import('../../connect/http.mjs'), import('../../core/secrets.mjs')]), sent = {}; for (const [k, v] of Object.entries(headers)) sent[k] = await secrets.fill(String(v), host);
    const r = await request(url, { method, headers: sent, ...(json !== undefined ? { json } : body !== undefined ? { body: String(body) } : {}), as: 'text', signal: ctx.signal, name: host }); let data = r.data; try { data = JSON.parse(r.data); } catch { /* 不是 JSON 就給文字 */ }
    return { status: r.status, data, text: String(r.data ?? '') };
  };
  const mine = perms.filter((p) => p.startsWith('tool.')).map((p) => p.slice(5));
  if (mine.length) api.tool = async (name, args = {}) => { if (!mine.includes(name)) throw new Error(`這個節點沒有「${tools.get(name)?.title || name}」的權限，請到自訂節點加上。`); const r = await ctx.tool(name, args); if (r?.undoId) undo.push(r.undoId); return { data: r?.data ?? null, message: r?.message || '', ids: r?.ids || [] }; };
  if (perms.includes('ai.generate')) api.ai = (prompt, { system, json } = {}) => ctx.complete({ prompt: String(prompt), system, json: json || undefined, use: 'write' });
  return api;
}

// ---------- 登錄 ----------
const fieldOf = ({ when, ...f }) => ({ vars: !['toggle', 'code', 'select'].includes(f.type), ...f, ...(when?.field ? { when: (p) => [].concat(when.is ?? true).includes(p[when.field]) } : {}) });
const outsOf = (o) => { const l = (o.outputs || []).filter((x) => x && ID.test(x.id || '')); return l.length ? l.map((x) => ({ ...x, name: x.name || x.id, type: x.type || 'text' })) : [{ id: 'result', name: '結果', type: 'json', sample: null }]; };
export function toDef(o) {
  const outs = outsOf(o), level = levelOf(o);
  return {
    type: customType(o), custom: o.id, name: (o.title || '').trim() || '未命名的節點', desc: o.desc || '你自己做的節點', icon: o.icon || 'puzzle', group: GROUP_OK.includes(o.group) ? o.group : 'code', keywords: `自訂 ${o.keywords || ''}`,
    fields: (o.fields || []).filter((f) => f && ID.test(f.id || '')).map(fieldOf), outputs: outs, perm: uniq(['code.run', ...permsOf(o)]), level, once: level === 'external',
    summary: (p) => { const f = (o.fields || []).find((x) => p[x.id] !== undefined && p[x.id] !== '' && p[x.id] !== null && typeof p[x.id] !== 'object'); return f ? `${f.label || f.id}：${show(p[f.id])}` : clip(o.desc || '', 30); },
    preview: async () => `會執行你做的「${o.title || '自訂節點'}」，它可以：\n${bullets(permsOf(o).map((x) => permInfo(x).name))}`,
    run: (ctx) => runNode(o, outs, ctx),
    undo: async (out) => { let n = 0; for (const id of [...(out?.undoIds || [])].reverse()) n += String(id).startsWith('fu_') ? await undoWrite(id) : store.undoStep(id) ? 1 : 0; return n; }
  };
}
async function runNode(o, outs, ctx) {
  const undo = [], first = (o.fields || [])[0], input = { ...ctx.params }; stopped(ctx.signal);
  // 第一個文字欄位沒填，就用前一步的結果，和內建的節點一樣
  if (first && ['text', 'longtext'].includes(first.type) && (input[first.id] === undefined || input[first.id] === '')) input[first.id] = inputText(ctx, null);
  const miss = (o.fields || []).filter((f) => f.required && (!f.when || String(input[f.when.field]) === String(f.when.is)) && (input[f.id] === undefined || input[f.id] === null || input[f.id] === '' || (Array.isArray(input[f.id]) && !input[f.id].length))); if (miss.length) throw fail(`還沒填${miss.map((f) => `「${f.label || f.id}」`).join('')}。`);
  const { value, logs } = await runCode(ctx, o.code, { input, seconds: clampNum(o.timeoutSeconds, 10, 1, 120), api: apiOf(o, ctx, undo) }), keyed = value && typeof value === 'object' && !Array.isArray(value) && outs.some((x) => x.id in value);
  const out = keyed ? value : { [outs[0].id]: value }; return { ...out, ...(typeof out.text === 'string' ? {} : { text: toText(out[outs[0].id]) }), logs, ...(undo.length ? { undoIds: undo, undoId: undo.at(-1), $undo: undo.at(-1) } : {}) };
}
const known = new Set();
export function syncCustom() {
  const now = new Set(); for (const o of store.all('flownode')) { const d = toDef(o); defineNode(d); now.add(d.type); known.add(d.type); }
  for (const t of known) if (!now.has(t)) { dropNode(t); known.delete(t); }
}
const mine = (e) => (e.changes ? e.changes.some((c) => (c.after || c.before)?.kind === 'flownode') : (e.ids || []).some((id) => String(id).startsWith('flownode_')));
store.on((e) => { if (mine(e)) syncCustom(); }); ready.then(syncCustom, () => {});

// ---------- 工坊用：檢查與試跑 ----------
export function checkCustom(o) {
  const bad = [], add = (field, message) => bad.push({ field, message }), ids = (l) => (l || []).map((x) => x?.id || ''), twice = (l) => ids(l).find((id, i, a) => id && a.indexOf(id) !== i);
  if (!(o.title || '').trim()) add('title', '幫它取個名字。'); if (!String(o.code || '').trim()) add('code', '還沒有寫程式。');
  for (const [key, name] of [['fields', '欄位'], ['outputs', '輸出']]) { for (const id of ids(o[key])) if (!ID.test(id)) add(key, `${name}代號「${id || '空的'}」要用英文開頭，只能有英文、數字和底線。`); const d = twice(o[key]); if (d) add(key, `有兩個${name}都叫「${d}」。`); }
  for (const p of permsOf(o)) { if (p.startsWith('tool.') && !tools.has(p.slice(5))) add('perm', `找不到「${p.slice(5)}」這個工具，它可能被關掉了。`); if (p === 'network.request' || p === 'network.request:*') add('perm', '要連哪個網站，請寫出來，例如 api.example.com。'); }
  if (/\bapi\.fetch\b/.test(o.code || '') && !hostsOf(o).length) add('perm', '程式裡用了 api.fetch，但還沒有允許任何網站。'); if (/\bapi\.ai\b/.test(o.code || '') && !permsOf(o).includes('ai.generate')) add('perm', '程式裡用了 api.ai，但還沒有允許使用 AI。');
  return bad;
}
/** 試跑：工具只回報「會做什麼」，不會真的動到資料；連網站與 AI 要另外傳 { network:true, ai:true } 才會真的執行 */
export async function tryCustom(o, params = {}, { signal, network = false, ai = false } = {}) {
  const t0 = performance.now(), logs = [], def = toDef({ id: 'try', ...o }), log = (text, level = 'info') => logs.push({ level, text });
  const ctx = { params: resolveParams({ ...defaultsOf(def), ...params }, def.fields, {}), scope: {}, signal, log, mode: 'test', tool: async (name, args) => { log(`試跑：會使用「${tools.get(name)?.title || name}」${clip(JSON.stringify(args), 300)}`); return { data: null, message: '試跑，沒有真的執行', ids: [] }; }, complete: async (x) => { if (!ai) throw new Error('試跑時沒有開放使用 AI。'); return (await import('../../ai/agent.mjs')).complete({ signal, ...x }); } };
  const own = network ? o : { ...o, perm: permsOf(o).filter((p) => !p.startsWith('network.')) };
  try { const { logs: _, ...output } = await runNode(own, outsOf(o), ctx); void _; return { ok: true, output, logs, ms: Math.round(performance.now() - t0) }; } catch (e) { return { ok: false, error: { message: e.message, line: e.line || null, column: e.column || null }, logs, ms: Math.round(performance.now() - t0) }; }
}
export { codeError, fail as customFail };
