// 模型連線：把不同服務收成同一種呼叫方式。
//   chat({ provider, system, messages, tools, signal, onText, maxTokens }) → { text, calls:[{ id, name, args }], raw, usage, stop }
// messages：[{ role:'user'|'assistant'|'tool', content, images?:[dataURL], calls?, callId?, raw? }]；raw 是該服務的原始回覆，同一輪工具往返要原樣帶回去。
// 金鑰只從 Secret Manager 拿，不會出現在設定、日誌或匯出檔。
import { settings } from '../core/settings.mjs';
import { secrets } from '../core/secrets.mjs';
import { api, me, coins, shell } from '../core/account.mjs';
import { shortId } from '../core/id.mjs';
import { areaOf, readState } from '../core/privacy.mjs';
import { amount,officialError,record,estimate,receipts } from './charges.mjs';
import { addUse, overLimit, usedIn } from './limits.mjs';

export const PRESETS = [
  { id: 'warmth', type: 'warmth', name: '官方芝芝 AI', note: '用餘溫帳號登入就能用，不用自己準備金鑰；依餘溫的額度與虹幣計算', icon: 'cat', models: [{ id: 'warmth-basic', name: '基本' }, { id: 'warmth-advanced', name: '進階' }] },
  { id: 'openai', type: 'openai', name: 'OpenAI 相容服務', note: '支援對話或錄音轉文字的相容服務', icon: 'plugs-connected', base: 'https://api.openai.com/v1' },
  { id: 'anthropic', type: 'anthropic', name: 'Anthropic', note: '用你自己的金鑰直接連線', icon: 'plugs-connected', base: 'https://api.anthropic.com/v1' },
  { id: 'gemini', type: 'openai', name: 'Google Gemini', note: '用 Google 的 OpenAI 相容網址', icon: 'plugs-connected', base: 'https://generativelanguage.googleapis.com/v1beta/openai' },
  { id: 'deepseek', type: 'openai', name: 'DeepSeek', note: '用你自己的金鑰', icon: 'plugs-connected', base: 'https://api.deepseek.com/v1' },
  { id: 'openrouter', type: 'openai', name: 'OpenRouter', note: '一把金鑰接很多家模型', icon: 'plugs-connected', base: 'https://openrouter.ai/api/v1' },
  { id: 'ollama', type: 'openai', name: 'Ollama（本機）', note: '不離開這台電腦；要先設定 OLLAMA_ORIGINS', icon: 'desktop-tower', base: 'http://localhost:11434/v1', keyless: true },
  { id: 'lmstudio', type: 'openai', name: 'LM Studio（本機）', note: '不離開這台電腦；要先打開 CORS', icon: 'desktop-tower', base: 'http://localhost:1234/v1', keyless: true }
];
// 使用者加的連線：{ id, preset, type, name, base, model, secret(機密名稱), vision, tools, effort?(思考深度，有設定才送), context?(最多帶多少字的對話), maxOut?(一次最多回多少 token), embedModel?, audioModel?, audioFormat?, tested? }
export const providers = () => settings.get('ai.providers', [{ id: 'warmth', preset: 'warmth', type: 'warmth', name: '官方芝芝 AI', model: 'warmth-basic', vision: true, tools: true }]);
export const saveProvider = (p) => settings.set('ai.providers', (l = providers()) => (l.some((x) => x.id === p.id) ? l.map((x) => (x.id === p.id ? { ...x, ...p } : x)) : [...l, { ...p, id: p.id || 'p' + shortId() }]));
export const dropProvider = (id) => settings.set('ai.providers', providers().filter((x) => x.id !== id));
export const localOnly = () => settings.get('ai.localOnly', false);                 // 純本機模式：任何內容都不送出去
// 要看完整的主機名稱：localhost.example.com 這種不是本機
export const isLocal = (p) => { try { return /^(localhost|[\w-]+\.local|127(\.\d+){3}|10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2}|\[::1\])$/.test(new URL(p.base || '').hostname); } catch { return false; } };
// 這個用途該用哪個連線（工作路由：chat 對話、write 寫作、extract 整理、vision 看圖、code 產生 App）；都不能用就回 null，改走離線規則
export const usable = (p) => !!p && !(localOnly() && !isLocal(p)) && (p.type !== 'warmth' || me.value.signedIn) && (p.type === 'warmth' || !!p.model);
export function pickProvider(use = 'chat', want) {
  const list = providers(), id = want || settings.get('ai.route', {})[use] || settings.get('ai.default', 'warmth');
  const p = list.find((x) => x.id === id); return usable(p) ? p : settings.get('ai.fallback', true) ? list.find(usable) || null : null;
}
// area：要送出去的是哪一類資料，那一類關閉時就當作沒有模型（改用這台裝置上的做法）
export const aiReady = (use, area) => navigator.onLine !== false && !!pickProvider(use) && !(area && readState(areaOf(area)) === 'off');

export class AIError extends Error { constructor(m, code, extra) { super(m); this.code = code; Object.assign(this, extra); } }
async function fail(r, p, meter) {
  let j = null; const t = await r.text().catch(() => ''); try { j = JSON.parse(t); } catch { /* 不是 JSON */ }
  const msg = j?.error?.message || j?.message || (typeof j?.error === 'string' ? j.error : '') || t.slice(0, 160), code = j?.error?.code || j?.code || r.status;
  if(meter && p.type==='warmth'){
    meter.status=officialError(j,r.status);
    if(meter.status==='pending'||meter.status==='refunded'||meter.status==='reused'){
      const note={pending:'費用尚待確認，請先核對餘溫用量與交易明細。',refunded:'官方已退回這次使用的額度或虹幣。',reused:'本次重送沒有新增扣款。'};
      throw new AIError('官方芝芝 AI 未能完成。'+note[meter.status], 'billing', {billing:meter.status,retry:false});
    }
  }
  if (r.status === 401 || r.status === 403) throw new AIError(p.type === 'warmth' ? '登入過期了，重新登入餘溫帳號就好' : `${p.name} 說金鑰不對或沒有權限`, 'auth');
  if (r.status === 402) throw new AIError(msg || '這個月的免費額度用完了', 'quota', { detail: j });
  if (r.status === 404) throw new AIError(`${p.name} 找不到這個模型或網址，請到模型中心檢查`, 'model');
  if (r.status === 429) throw new AIError('太頻繁了，休息一下再試', 'rate', { retry: +r.headers.get('retry-after') || 20 });
  if (r.status >= 500) throw new AIError(`${p.name} 暫時不穩定（${r.status}），等一下再試`, 'server');
  throw new AIError(`${p.name} 回報：${secrets.redact(msg) || r.status}`, code);
}
const netFail = (e, p) => { if (e.name === 'AbortError' || e instanceof AIError || e.code) throw e; throw new AIError(isLocal(p) ? `連不到 ${p.name}，確認它有在執行、也允許這個網站連線` : `連不到 ${p.name}。可能是網路斷線，或這個服務不允許網頁直接連線`, 'net'); };
async function* sse(res) {
  const rd = res.body.getReader(), td = new TextDecoder(); let buf = '';
  for (;;) { const { done, value } = await rd.read(); buf += done ? td.decode() : td.decode(value, { stream: true }); let i; while ((i = buf.search(/\r?\n\r?\n/)) >= 0) { const ev = buf.slice(0, i); buf = buf.slice(i).replace(/^\r?\n\r?\n/, ''); const rc = /^: warmth-rc (\d+) ?(\d*)/m.exec(ev); if (rc) yield { rc: +rc[1], left: rc[2] === '' ? null : +rc[2] }; const d = ev.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('\n'); if (d && d !== '[DONE]') { try { yield JSON.parse(d); } catch { /* 心跳或壞掉的片段 */ } } } if (done) return; }
}
const parseArgs = (s) => { if (s && typeof s === 'object') return s; try { return JSON.parse(s || '{}'); } catch { return null; } };
const host = (u) => new URL(u).hostname;

// ---- OpenAI 相容（官方芝芝也走這種格式）----
const toOpenAI = (system, messages) => [...(system ? [{ role: 'system', content: system }] : []), ...messages.map((m) => (m.role === 'tool' ? { role: 'tool', tool_call_id: m.callId, content: m.content } : m.role === 'assistant' ? { role: 'assistant', content: m.content || (m.calls?.length ? null : ''), ...(m.calls?.length ? { tool_calls: m.calls.map((c) => ({ id: c.id, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.args || {}) } })) } : null), ...m.raw } : { role: 'user', content: m.images?.length ? [{ type: 'text', text: m.content }, ...m.images.map((u) => ({ type: 'image_url', image_url: { url: u } }))] : m.content }))];
// 等待金鑰解鎖或登入憑證更新時，使用者可能已取消、切換帳號或收回來源權限。
function readyToSend(o,owner){
  if(o.signal?.aborted)throw new DOMException('已取消','AbortError');
  if(owner!==me.peek().id)throw new AIError('帳號已切換，請重新確認。','auth');
  if(o.canSend&&!o.canSend())throw new AIError('權限或來源資料已變更，請重新確認。','none');
}
async function openai(p, o) {
  const body = { model: p.model, messages: toOpenAI(o.system, o.messages), stream: true, ...(p.effort ? { reasoning_effort: p.effort } : null), ...(o.tools?.length ? { tools: o.tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.desc, parameters: t.params } })) } : null) };
  let res, paid = 0;
  if (p.type === 'warmth') {
    body.max_tokens = Math.min(o.maxTokens || 2048, 4096); body.warmth = { p: 'task', k: 'chizu', id: o.reqId };
    res = await api('/v1/chat/completions', { method: 'POST', signal: o.signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) },()=>readyToSend(o,o.meter.owner));
    const balance=amount(res.headers.get('x-warmth-coins'));
    if(balance!=null&&o.meter.owner===me.peek().id)coins.value=balance;
    o.meter.hold=amount(res.headers.get('x-warmth-rc'));
    if(!/event-stream/.test(res.headers.get('content-type')||''))o.meter.cost=o.meter.hold;
    paid=o.meter.cost??0;
  } else {
    if (o.maxTokens || p.maxOut) body.max_tokens = o.maxTokens || p.maxOut; body.stream_options = { include_usage: true };
    const url = p.base.replace(/\/+$/, '') + '/chat/completions', key = p.secret ? await secrets.use(p.secret, host(url)) : '';
    if(p.secret)readyToSend(o,o.meter.owner);
    res = await fetch(url, { method: 'POST', signal: o.signal, headers: { 'content-type': 'application/json', ...(key ? { Authorization: 'Bearer ' + key } : null) }, body: JSON.stringify(body) }).catch((e) => netFail(e, p));
  }
  if (!res.ok) await fail(res, p, o.meter);
  let text = '', usage = null, stop = ''; const calls = [], extra = {};
  const take = (d) => { if (d.content) { const s = typeof d.content === 'string' ? d.content : d.content.map((x) => x.text || '').join(''); text += s; o.onText?.(s, text); } if (d.reasoning_content && p.type !== 'warmth') extra.reasoning_content = (extra.reasoning_content || '') + d.reasoning_content; for (const c of d.tool_calls || []) { const i = c.index ?? calls.length, x = (calls[i] ||= { id: '', name: '', s: '' }); if (c.id) x.id = c.id; if (c.function?.name) x.name += c.function.name; if (c.function?.arguments) x.s += c.function.arguments; } };
  if (/event-stream/.test(res.headers.get('content-type') || '')) { for await (const j of sse(res)) { if (j.rc != null && p.type==='warmth') {
      const actual=amount(j.rc),left=amount(j.left);
      if(actual!=null){paid=actual;o.meter.cost=actual;}
      if(left!=null&&o.meter.owner===me.peek().id)coins.value=left;
      continue;
    } if (j.error) throw new AIError(j.error.message || '回覆中斷了', j.error.code || 'server'); const c = j.choices?.[0]; if (c?.delta) take(c.delta); if (c?.finish_reason) stop = c.finish_reason; if (j.usage) usage = j.usage; } }
  else { const j = await res.json(), c = j.choices?.[0]; if (!c) throw new AIError('收到的回覆是空的，請再試一次', 'empty'); take({ ...c.message, tool_calls: c.message.tool_calls?.map((x, index) => ({ ...x, index })) }); stop = c.finish_reason; usage = j.usage; }
  return { text, stop, calls: calls.filter((c) => c?.name).map((c) => ({ id: c.id || 'call_' + shortId(), name: c.name, args: parseArgs(c.s) })), raw: Object.keys(extra).length ? extra : undefined, usage: usage && { in: usage.prompt_tokens || 0, out: usage.completion_tokens || 0 }, coins: paid };
}

// ---- Anthropic Messages API（瀏覽器直連）----
function toAnthropic(messages) {
  const out = [], push = (role, blocks) => { const last = out[out.length - 1]; if (last?.role === role) last.content.push(...blocks); else out.push({ role, content: blocks }); };
  for (const m of messages) {
    if (m.role === 'tool') push('user', [{ type: 'tool_result', tool_use_id: m.callId, content: m.content, ...(m.error ? { is_error: true } : null) }]);
    else if (m.role === 'assistant') { const b = m.raw || [...(m.content ? [{ type: 'text', text: m.content }] : []), ...(m.calls || []).map((c) => ({ type: 'tool_use', id: c.id, name: c.name, input: c.args || {} }))]; if (b.length) push('assistant', b); }
    else push('user', [...(m.images || []).map((u) => { const [h, d] = u.split(','); return { type: 'image', source: { type: 'base64', media_type: /:(.*?);/.exec(h)[1], data: d } }; }), { type: 'text', text: m.content || '（圖片）' }]);
  }
  return out;
}
async function anthropic(p, o) {
  const url = p.base.replace(/\/+$/, '') + '/messages', key = await secrets.use(p.secret, host(url));
  readyToSend(o,o.meter.owner);
  const own = host(url) === 'api.anthropic.com', body = { model: p.model, max_tokens: o.maxTokens || p.maxOut || 16000, stream: true, ...(p.effort ? { output_config: { effort: p.effort } } : null), system: o.system ? [{ type: 'text', text: o.system, cache_control: { type: 'ephemeral' } }] : undefined, messages: toAnthropic(o.messages), ...(o.tools?.length ? { tools: o.tools.map((t) => ({ name: t.name, description: t.desc, input_schema: t.params, ...(own ? { eager_input_streaming: true } : null) })) } : null) };
  const res = await fetch(url, { method: 'POST', signal: o.signal, headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' }, body: JSON.stringify(body) }).catch((e) => netFail(e, p));
  if (!res.ok) await fail(res, p);
  const blocks = []; let text = '', stop = '', usage = { in: 0, out: 0 };
  for await (const e of sse(res)) {
    if (e.type === 'message_start') usage.in = (e.message.usage?.input_tokens || 0) + (e.message.usage?.cache_read_input_tokens || 0) + (e.message.usage?.cache_creation_input_tokens || 0);
    else if (e.type === 'content_block_start') blocks[e.index] = { ...e.content_block, ...(e.content_block.type === 'tool_use' ? { input: '' } : null) };
    else if (e.type === 'content_block_delta') { const b = blocks[e.index], d = e.delta; if (d.type === 'text_delta') { b.text += d.text; text += d.text; o.onText?.(d.text, text); } else if (d.type === 'input_json_delta') b.input += d.partial_json; else if (d.type === 'thinking_delta') b.thinking += d.thinking; else if (d.type === 'signature_delta') b.signature = (b.signature || '') + d.signature; }
    else if (e.type === 'message_delta') { stop = e.delta.stop_reason || stop; usage.out = e.usage?.output_tokens || usage.out; }
    else if (e.type === 'error') throw new AIError(e.error?.message || '回覆中斷了', e.error?.type || 'server');
  }
  if (stop === 'refusal') throw new AIError('這個請求被模型的安全規則擋下來了，換個說法或換個模型試試', 'refusal');
  const calls = []; for (const b of blocks) if (b?.type === 'tool_use') { const a = parseArgs(b.input || '{}'); b.input = a || {}; if (stop === 'tool_use') calls.push({ id: b.id, name: b.name, args: a }); }   // 沒寫完的工具呼叫不執行
  return { text, calls, stop, raw: blocks.filter(Boolean), usage };
}

// 真正達到上限時維持硬停止。只在有同類統計、預估本次可能超過剩餘量時請使用者決定。
async function preflight(p,o,skip,owner){
  if(isLocal(p))return;
  const limits=settings.peek('ai.limits',{}), rows=receipts(owner);
  const guess=estimate(rows,p.id,o.use);
  const warnings=[];
  for(const span of ['day','month']){
    const budget=limits[span];
    if(!budget)continue;
    const used=usedIn(span,{skip,get:settings.peek});
    for(const [k,unit,n] of [['tokens','Token',guess.tokens],['coins','虹幣',guess.max]]){
      if(n&&+budget[k]>0&&used[k]+n>+budget[k])warnings.push((span==='day'?'今天':'本月')+'剩 '+Math.max(0,+budget[k]-used[k])+' '+unit+'，依近期紀錄，本次可能使用 '+n+' '+unit+'。');
    }
    if(p.type==='warmth'&&+budget.coins>0&&rows.some(r=>r.status==='pending'&&r.hold>0))
      warnings.push('還有未結算的虹幣，請先核對交易。');
  }
  if(!warnings.length)return;
  const ask=o.confirmBudget;
  if(!ask||!await ask([...new Set(warnings)].join('\n')))throw new AIError('這次可能超過設定的用量，已暫停。','limit');
  const over=overLimit(skip);
  if(over)throw new AIError(over.text,'limit');
}
export async function chat(o) {
  const p = o.provider || pickProvider(o.use); if (!p) throw new AIError('還沒有可以用的模型', 'none');
  const local = (id) => isLocal(providers().find((x) => x.id === id) || {}), over = !isLocal(p) && overLimit(local); if (over) throw new AIError(over.text, 'limit');
  const owner=me.peek().id,meter={owner};
  await preflight(p,o,local,owner);
  readyToSend(o,owner);
  const t0=performance.now(),entry={provider:p,purpose:o.use,owner,local:isLocal(p),walletTask:o.walletTask};
  try {
    const r = await (p.type === 'anthropic' ? anthropic : openai)(p, { reqId: shortId(12), ...o, meter });
    if (p.type==='warmth'&&!r.text?.trim()&&!r.calls?.length)throw new AIError('未收到完整的回覆，請核對用量。','empty');
    const ms=performance.now()-t0,unsettled=meter.hold!=null&&meter.cost==null;
    if(owner===me.peek().id){
      note(p,r,ms);
      record({...entry,...meter,usage:r.usage,status:unsettled?'pending':'complete',ms});
    }
    return { ...r, provider: p.id, ...(unsettled&&{billing:'pending'}) };
  } catch(e) {
    if(owner===me.peek().id){
      const status=meter.status||(p.type==='warmth'?'pending':e.name==='AbortError'?'cancelled':'failed');
      record({...entry,...meter,status,ms:performance.now()-t0});
    }
    throw e;
  }
}
// 有些服務會在清單裡附上規格（上下文長度、看不看得懂圖、會不會用工具）；沒附的就不寫，不用猜的
function specOf(m) {
  const context = +(m.context_length ?? m.context_window ?? m.max_input_tokens ?? m.max_context_length ?? 0) || undefined, sees = m.architecture?.input_modalities ?? m.input_modalities, can = m.supported_parameters;
  return { context, vision: Array.isArray(sees) ? sees.includes('image') : undefined, tools: Array.isArray(can) ? can.includes('tools') : undefined };
}
// 讀這個連線有哪些模型可以選
export async function listModels(p) {
  if (p.type === 'warmth') return PRESETS[0].models;
  const url = p.base.replace(/\/+$/, '') + '/models', key = p.secret ? await secrets.use(p.secret, host(url)) : '';
  const res = await fetch(url, { headers: p.type === 'anthropic' ? { 'x-api-key': key, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' } : key ? { Authorization: 'Bearer ' + key } : {} }).catch((e) => netFail(e, p));
  if (!res.ok) await fail(res, p); const j = await res.json(); return (j.data || j.models || []).map((m) => ({ id: m.id || m.name, name: m.display_name || m.id || m.name, ...specOf(m) }));
}
export async function testProvider(p) { const t = performance.now(), r = await chat({ provider: p, messages: [{ role: 'user', content: '只回一個字：好' }], maxTokens: 1024 }); return { ms: Math.round(performance.now() - t), text: r.text.trim(), usage: r.usage }; }
// 嵌入向量（語意搜尋用）；連線沒有這個功能就丟錯，搜尋會退回離線索引
export async function embed(p, texts, beforeSend) {
  const url = p.base.replace(/\/+$/, '') + '/embeddings', key = p.secret ? await secrets.use(p.secret, host(url)) : '', t0 = performance.now();
  const over = !isLocal(p) && overLimit((id) => isLocal(providers().find((x) => x.id === id) || {})); if (over) throw new AIError(over.text, 'limit');
  if(typeof beforeSend==='function')beforeSend();
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...(key ? { Authorization: 'Bearer ' + key } : null) }, body: JSON.stringify({ model: p.embedModel, input: texts }) }).catch((e) => netFail(e, p));
  if (!r.ok) await fail(r, p);
  const j = await r.json(); note(p, { usage: { in: j.usage?.prompt_tokens || j.usage?.total_tokens || 0, out: 0 } }, performance.now() - t0);
  return j.data.map((d) => d.embedding);
}

// 用量記在這台裝置（limits.mjs）：次數、Token、回覆字數、虹幣、費時
function note(p, r, ms) { addUse(p.id, { calls: 1, in: r.usage?.in || 0, out: r.usage?.out || 0, chars: r.text?.length || 0, coins: r.coins || 0, ms: Math.round(ms) }); }
export { shell };
