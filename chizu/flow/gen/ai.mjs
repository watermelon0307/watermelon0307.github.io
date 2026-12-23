// 請模型排流程。給它一份精簡的節點目錄和規則先排好的初稿；回來的東西一律當成草稿檢查：
// 沒有的節點拿掉、沒被要求的對外步驟拿掉、時間以規則讀到的為準、修不好就整份不用（回 { note }，由 generate.mjs 退回規則版）。
import { normalize, layout, validate, toJSON, removeNodes, diffFlows, neededPermissions } from '../model.mjs';
import { nodeType, triggerType, nodeList, triggerList, defaultsOf } from '../registry.mjs';
import { fold } from './words.mjs';

let brain = null, loading = null;                                                    // 沒有模型也能用，所以用到才載入；載入失敗就當作沒有模型
export const loadBrain = () => (loading ||= import('../../ai/agent.mjs').then((m) => (brain = m), (e) => { console.warn('AI 沒有載入，改用規則', e.message); return null; }));
export const modelReady = () => { try { return !!brain?.aiReady('code'); } catch { return false; } };

// ---------- 目錄 ----------
const optionIds = (f) => (Array.isArray(f.options) ? `(${f.options.map((o) => o.v).filter((v) => v !== '').join('|')})` : '');
const fieldText = (f) => `${f.id}${f.required ? '*' : ''}${optionIds(f)}`;
const outs = (d) => { try { return (typeof d.outputs === 'function' ? d.outputs({}) : d.outputs || []).map((o) => o.id).filter((x) => x !== 'by').join(','); } catch { return ''; } };
const line = (d) => `${d.type}「${d.name}」{${(d.fields || []).filter((f) => !f.advanced || f.required).map(fieldText).join(', ')}}${outs(d) ? `→${outs(d)}` : ''}`;
const linked = (ctx) => new Set((ctx.connections || []).map((c) => c.service));
/** 只放用得到的：芝芝自己的節點全部放，外部服務只放已經連上的，或句子裡提到的 */
export function catalog(ctx, text = '') {
  const on = linked(ctx), said = fold(text), nodes = nodeList({ withTools: false }).filter((d) => { const s = /^service\.([^.]+)/.exec(d.type)?.[1]; return !d.hidden && !/^custom\./.test(d.type) && (!s || on.has(s) || said.includes(s)); });
  return { nodes: nodes.map(line).join('\n'), triggers: triggerList().map(line).join('\n') };
}
const SYSTEM = `你是自動化流程的設計助手。依使用者的一句話，排出一條能執行的流程，只輸出 JSON，不要說明。
格式：{"title":"8 個字左右","desc":"一句話","executionMode":"auto|approval|draft|manual","trigger":{"type":"…","欄位":"…"},"nodes":[{"id":"英文小寫","type":"目錄裡的型別","name":"白話動詞短句","params":{},"dependsOn":["前一步 id"],"parent":null}],"notes":["給使用者看的一句話"]}
規則：
1. type 只能用目錄裡有的。沒有的功能不要硬湊，寫在 notes。
2. 只做使用者說的事。使用者沒有說要寄信、傳到外部服務、刪除、連到網站，就絕對不要加。
3. 用 {{步驟id.輸出}} 引用前面的結果，引用到的步驟一定要在前面（直接或間接 dependsOn）。觸發器帶來的用 {{trigger.欄位}}。日期用 {{current_date | date:"M月D日"}}。
4. 沒有先後關係的步驟並排，不要硬串成一條。條件用 logic.if，後面的步驟寫 "dependsOn":["check:true"] 或 "check:false"；conditions 是 {"op":"and","rules":[{"left":"{{…}}","op":"eq|ne|gt|gte|lt|lte|has|lacks|empty|filled","right":值}]}。
5. 迴圈 logic.foreach 是容器，裡面的步驟 parent 寫它的 id、用 {{item}}。
6. 金鑰、密碼不可以寫進流程；connection 只能填我給你的連線編號，沒有就留空字串。
7. 芝芝內的文字用繁體中文、台灣用語，短句，不用表情符號和驚嘆號。`;
const slim = (flow) => { const j = toJSON(flow); return { title: j.name, trigger: j.trigger, nodes: j.nodes.map(({ x, y, ...n }) => n), executionMode: j.executionMode }; };
function ask({ text, answers, rules, ctx }) {
  const c = catalog(ctx, text), known = Object.entries(answers || {}).map(([k, v]) => `${k}：${v}`).join('\n'), names = (l) => (l || []).slice(0, 30).map((x) => `${x.id}＝${x.title || x.name}`).join('、');
  return [`觸發器：\n${c.triggers}`, `節點：\n${c.nodes}`, `我有的：\n資料夾 ${names(ctx.folders) || '沒有'}\n專案 ${names(ctx.projects) || '沒有'}\n資料庫 ${names(ctx.collections) || '沒有'}\n連線 ${(ctx.connections || []).map((x) => `${x.id}＝${x.name}(${x.service})`).join('、') || '沒有'}`,
    `用規則排的初稿（時間已經讀對，照它的觸發器；步驟可以排得更好）：\n${JSON.stringify(slim(rules.flow))}`, known && `使用者補充：\n${known}`, `使用者說：${text}`].filter(Boolean).join('\n\n');
}

// ---------- 檢查 ----------
// 會送到外面、或要連到外面查的節點，句子裡要有相關的字才留
const WORDS = [[/^weather\./, /天气|下雨|雨|气温|带伞|防晒|多热|多冷|穿什么/], [/^(mail\.|service\.gmail)/, /寄|信|mail/], [/^rss\./, /rss|文章|部落格|新闻|电子报|订阅|更新/], [/^http\./, /https?:|网址|网站|网页|api/], [/^mcp\./, /mcp|工具/], [/^tool\./, /工具|删|清/]];
const SERVICE = { gdrive: /google|云端硬碟|drive/, onedrive: /onedrive/, dropbox: /dropbox/, github: /github|repo|issue|commit|提交|专案/, webdav: /webdav|nas|备份|同步/, s3: /s3|r2/, obsidian: /obsidian/, notion: /notion/, discord: /discord/, telegram: /telegram/, ntfy: /ntfy|手机/, flomo: /flomo/, memos: /memos/, gcal: /google|日历/, caldav: /caldav|日历/, homeassistant: /home ?assistant|家电|灯|插座/ };
export function wanted(type, text, rules) {
  if (rules?.nodes.some((n) => n.type === type)) return true; const s = fold(text), svc = /^service\.([^.]+)/.exec(type)?.[1]; if (svc) return svc === 'gmail' ? /寄|信|mail/.test(s) : (SERVICE[svc] || new RegExp(svc)).test(s);
  const hit = WORDS.find(([re]) => re.test(type)); if (hit) return hit[1].test(s); const d = nodeType(type), lv = typeof d?.level === 'function' ? d.level({}) : d?.level; return !['external', 'share', 'delete'].includes(lv);
}
const KEYISH = /(?:sk|pk|ghp|gho|xox[bap]|AIza|eyJ)[-_A-Za-z0-9]{12,}/g;
/** 模型給的 JSON → 能用的流程；不能用就回 { bad:原因 } */
export function repair(raw, { text, ctx, rules }) {
  if (!raw || !Array.isArray(raw.nodes) || !raw.nodes.length) return { bad: '沒有排出步驟' }; const notes = [], ids = new Set((ctx.connections || []).map((c) => c.id));
  let nodes = raw.nodes.filter((n) => n && typeof n.type === 'string').map((n) => {
    const d = nodeType(n.type); if (!d) { notes.push(`「${n.name || n.type}」芝芝還做不到，先拿掉了。`); return null; }
    const fields = new Set((d.fields || []).map((f) => f.id)), params = { ...defaultsOf(d), ...Object.fromEntries(Object.entries(n.params || {}).filter(([k]) => fields.has(k))) };
    for (const f of d.fields || []) if (f.type === 'connection' && params[f.id] && !ids.has(params[f.id])) params[f.id] = (ctx.connections || []).find((c) => c.service === f.service)?.id || '';
    return { id: n.id, type: n.type, name: String(n.name || d.name).slice(0, 40), params: JSON.parse(JSON.stringify(params).replace(KEYISH, '')), dependsOn: [].concat(n.dependsOn || []).map(String).filter((x) => x !== 'trigger'), parent: n.parent || null, onError: { retries: d.level === 'external' ? 1 : 0 } };
  });
  const gone = raw.nodes.filter((n, i) => n?.id && !nodes[i]).map((n) => n.id); nodes = nodes.filter(Boolean); if (!nodes.length) return { bad: '用到的功能都不存在' };
  const base = rules.flow, trusted = base.trigger.type !== 'manual' || !triggerType(raw.trigger?.type) ? base.trigger : { type: raw.trigger.type, ...raw.trigger };   // 時間讀得懂就以規則為準，模型常把「七點」寫錯
  let flow = normalize({ ...base, title: String(raw.title || base.title).slice(0, 24), executionMode: base.executionMode, trigger: { ...trusted, x: null, y: null }, nodes: gone.length ? removeNodes({ nodes: [...nodes, ...gone.map((id) => ({ id, type: 'gone', dependsOn: [].concat(raw.nodes.find((n) => n.id === id)?.dependsOn || []), parent: null }))] }, gone).nodes : nodes });
  const extra = flow.nodes.filter((n) => !wanted(n.type, text, base)); if (extra.length) { flow = removeNodes(flow, extra.map((n) => n.id)); notes.push(`你沒有說要${extra.map((n) => `「${n.name}」`).join('、')}，先沒有放進去。`); }
  for (let i = 0; i < 6; i++) { const fix = validate(flow).find((x) => x.level === 'error' && x.fix); if (!fix) break; flow = fix.fix.apply(flow); }
  // 還沒連線、還沒選資料夾這種要使用者自己填的可以留著；接錯線、用到不存在的結果就整份不用
  const bad = validate(flow).filter((x) => x.level === 'error' && !x.field); if (bad.length || !flow.nodes.length) return { bad: bad[0]?.text || '沒有剩下的步驟' };
  const empty = validate(flow).filter((x) => x.level === 'error' && x.field).length, was = validate(base).filter((x) => x.level === 'error' && x.field).length; if (base.nodes.length && empty > was + 1) return { bad: '有太多欄位沒有填' };
  const outside = flow.nodes.some((n) => /^(service|mail|mcp)\./.test(n.type)); if (outside && flow.executionMode === 'auto' && base.executionMode !== 'auto') flow.executionMode = 'approval';
  flow = { ...flow, permissions: neededPermissions(flow) }; return { flow: layout(flow), notes: [...notes, ...(Array.isArray(raw.notes) ? raw.notes.filter((x) => typeof x === 'string').slice(0, 3) : [])] };
}

// ---------- 呼叫 ----------
const PATIENCE = 60000;
async function talk(complete, opt, signal) {
  const ctl = new AbortController(), stop = () => ctl.abort(), t = setTimeout(stop, PATIENCE); signal?.addEventListener('abort', stop, { once: true });
  try { return await complete({ use: 'code', json: true, maxTokens: 4000, signal: ctl.signal, ...opt }); } finally { clearTimeout(t); signal?.removeEventListener('abort', stop); }
}
const why = (e) => (e?.code === 'none' ? '' : e?.name === 'AbortError' ? '模型等太久沒有回覆，先用規則排好。' : `模型這次沒有幫上忙（${String(e?.message || e).slice(0, 60)}），先用規則排好。`);
const readJSON = (r) => { if (r && typeof r === 'object') return r; try { return brain?.parseJSON ? brain.parseJSON(r) : JSON.parse(r); } catch { return null; } };
/** 模型一邊寫，節點一邊長出來：每多讀到一個完整的節點就通知一次 */
function growing({ text, rules, onStep }) {
  let shown = 0; return (full) => {
    const part = readJSON(full), list = (Array.isArray(part?.nodes) ? part.nodes : []).filter((n) => n?.id && nodeType(n.type) && wanted(n.type, text, rules.flow)), ready = list.slice(0, Math.max(0, list.length - 1)); if (ready.length <= shown) return; shown = ready.length;
    try { onStep(layout(normalize({ ...rules.flow, title: part.title || rules.flow.title, nodes: ready.map((n) => ({ id: n.id, type: n.type, name: n.name, params: n.params || {}, dependsOn: [].concat(n.dependsOn || []).filter((d) => d !== 'trigger'), parent: n.parent || null })) }))); } catch { /* 寫到一半，等下一段 */ }
  };
}
export async function draftByModel({ text, answers, rules, ctx, onStep, signal, complete }) {
  await loadBrain(); const run = complete || brain?.complete; if (!run) return { note: '' };
  try {
    const got = readJSON(await talk(run, { system: SYSTEM, prompt: ask({ text, answers, rules, ctx }), ...(onStep && { onText: growing({ text, rules, onStep }) }) }, signal)), r = repair(got, { text, ctx, rules });
    if (!r.flow) return { note: `模型排的流程不能用（${r.bad}），改用規則排的。` }; onStep?.(r.flow); return { flow: r.flow, notes: [...new Set([...rules.notes, ...r.notes])] };
  } catch (e) { if (signal?.aborted) throw e; return { note: why(e) }; }
}
export async function editByModel({ flow, text, ctx, signal, complete }) {
  await loadBrain(); const run = complete || brain?.complete; if (!run) return { note: '' }; const c = catalog(ctx, text + flow.nodes.map((n) => n.type).join(' '));
  try {
    const prompt = [`觸發器：\n${c.triggers}`, `節點：\n${c.nodes}`, `現在的流程：\n${JSON.stringify(slim(flow))}`, `照下面這句話修改，其他地方不要動，輸出改好的完整流程：${text}`].join('\n\n'), got = readJSON(await talk(run, { system: SYSTEM, prompt }, signal));
    const r = repair(got, { text, ctx, rules: { flow } }); if (!r.flow) return { note: `模型改的流程不能用（${r.bad}），先沒有改。` };
    const old = new Map(flow.nodes.map((n) => [n.id, n])), next = { ...flow, title: r.flow.title, trigger: triggerType(got.trigger?.type) ? { ...flow.trigger, ...got.trigger, guard: flow.trigger.guard, x: null, y: null } : flow.trigger, nodes: r.flow.nodes.map((n) => { const o = old.get(n.id); return o && o.type === n.type ? { ...o, name: n.name, params: { ...o.params, ...n.params }, dependsOn: n.dependsOn, parent: n.parent } : n; }) };
    const changes = diffFlows(flow, next).map((x) => x.text).filter(Boolean); return changes.length ? { flow: normalize(next), changes, notes: r.notes } : { note: '看過了，沒有需要改的地方。' };
  } catch (e) { if (signal?.aborted) throw e; return { note: why(e).replace('先用規則排好', '先沒有改') }; }
}
