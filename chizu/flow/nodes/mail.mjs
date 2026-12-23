// 信件：存草稿、寄出。用連接的信箱（connect/）或 MCP 的信箱工具；兩個都沒有時，把信放進收件箱，附一個用郵件程式打開的連結。
import { tools } from '../../core/registry.mjs';
import { alerts } from '../../core/remind.mjs';
import { connection, connectionsFor, runAction } from '../../connect/connections.mjs';
import { actionOf } from '../../connect/registry.mjs';
import { defineNode } from '../registry.mjs';
import { connIssues } from './conn.mjs';
import { clip, dedupeField, dedupeKey, fail, inputText, joinParts, markSent, oneLine, plainText, sentBefore, show, stopped, toText, undoWrite, upsert, write } from './util.mjs';

const ADDRESS = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/, bare = (s) => /<([^>]+)>\s*$/.exec(s)?.[1] || s;
const people = (v, label) => { const l = (Array.isArray(v) ? v.map((x) => x?.email || toText(x)) : toText(v).split(/[,，;；、\n]+/)).map((s) => s.trim()).filter(Boolean), bad = l.find((s) => !ADDRESS.test(bare(s).trim())); if (bad) throw fail(`${label}「${clip(bad, 40)}」不是正確的信箱。`); return l; };
function letterOf(ctx, { needTo }) {
  const p = ctx.params, to = people(p.to, '收件人'), cc = people(p.cc, '副本'), body = plainText(inputText(ctx, p.body, { rich: true })).trim(), subject = oneLine(toText(p.subject), 200) || clip(body.split('\n').find((l) => l.trim()) || '', 60);
  if (needTo && !to.length) throw fail('還沒填收件人。'); if (!body && !toText(p.subject).trim()) throw fail('沒有主旨也沒有內容，沒有東西可以寄。'); return { to: to.join(', '), cc: cc.join(', '), subject: subject || '（沒有主旨）', body, file: p.file || undefined };
}
const readLetter = (m, max = 1200) => [`收件人：${m.to || '（還沒填）'}`, m.cc ? `副本：${m.cc}` : null, `主旨：${m.subject}`, '', clip(m.body, max)].filter((x) => x !== null).join('\n');
// 郵件程式對網址長度有上限，太長的內容只帶前面，完整的在收件箱
export const mailto = (m) => { const make = (body) => `mailto:${encodeURIComponent(m.to).replace(/%40/g, '@').replace(/%2C%20/g, ',')}?${[['subject', m.subject], m.cc && ['cc', m.cc], ['body', body]].filter(Boolean).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`; let n = m.body.length, url = make(m.body); while (url.length > 1900 && n > 20) { n = Math.floor(n * 0.8); url = make(m.body.slice(0, n) + '…'); } return url; };

// ---------- 從哪裡寄 ----------
const FIELD = { id: 'connection', label: '用哪個信箱', type: 'connection', service: 'mail', can: 'mail', hint: '沒有連接信箱時，會幫你把信寫好放進收件箱，由你自己寄。' };
// 沒有指定、又只連了一個信箱，就用那一個
function boxOf(p, action) { const id = typeof p.connection === 'object' && p.connection ? p.connection.id : p.connection, own = id ? connection(id) : null; if (id && !own) throw fail('這一步用的信箱連線已經中斷，請重新選一個。', 'missing'); const c = own || (connectionsFor({ can: 'mail' }).length === 1 ? connectionsFor({ can: 'mail' })[0] : null); return c && actionOf(c.service, action) ? c : null; }
const MCP_NAME = { create_draft: /draft/i, send_mail: /send.*(?:mail|message)|(?:mail|message).*send/i };
const mcpTool = (action) => [...tools.values()].find((t) => t.mcp && MCP_NAME[action].test(t.mcp.name) && (action !== 'send_mail' || !/draft/i.test(t.mcp.name)) && ['to', 'subject', 'body'].every((k) => t.params?.properties?.[k])) || null;
const viaMCP = async (ctx, t, m) => { const props = t.params.properties, args = Object.fromEntries(Object.entries({ ...m, to: props.to.type === 'array' ? m.to.split(', ') : m.to, cc: m.cc && (props.cc?.type === 'array' ? m.cc.split(', ') : m.cc) }).filter(([k, v]) => props[k] && v)), r = await ctx.tool(t.name, args); return r.data?.id || r.data?.draftId || r.data?.messageId || ''; };
/** 沒有信箱可以用：寫好放進收件箱，並跳一張卡，按一下就用郵件程式打開 */
async function byHand(ctx, m) {
  const url = mailto(m), { value: r, undoId } = await write(`自動化：信件草稿「${clip(m.subject, 30)}」`, () => upsert(ctx, 'inbox', { type: 'text', title: `信件草稿：${m.subject}`, content: readLetter(m, 1e6), url }, { key: dedupeKey(ctx, ['mail', m.to, m.subject], 'day') })), key = `flow-mail-${r.object.id}`;
  alerts.value = [...alerts.peek().filter((a) => a.key !== key), { key, t: Date.now(), title: '信寫好了，還沒寄出', body: `${m.to ? `給 ${m.to}：` : ''}${m.subject}`, icon: 'mail', tone: 'cheese', open: '#/inbox/' + r.object.id, actions: [{ id: 'mail', label: '用郵件程式打開', run: () => { location.href = url; } }] }].slice(-6);
  ctx.log?.('還沒有連接信箱，信先放在收件箱，打開就能用你的郵件程式寄出', 'warn'); return { id: r.object.id, url, undoId };
}
const summary = (p) => joinParts([p.to && `給 ${show(p.to)}`, show(p.subject)], '・') || '還沒填收件人';
const LETTER = [{ id: 'subject', label: '主旨', type: 'text', vars: true, hint: '不填就用內容的第一行。' }, { id: 'body', label: '內容', type: 'longtext', vars: true, hint: '不填就用前一步的結果。' }, { id: 'cc', label: '副本', type: 'text', vars: true, advanced: true }, { id: 'file', label: '附件', type: 'file', vars: true, advanced: true }];

defineNode({
  type: 'mail.draft', name: '寫信件草稿', desc: '存成草稿，你看過再自己寄', icon: 'mail-plus', group: 'action', keywords: '信件 郵件 email gmail 草稿 回信',
  fields: [{ ...FIELD, need: ['create'] }, { id: 'to', label: '收件人', type: 'text', vars: true, placeholder: 'name@example.com', hint: '好幾位用逗號分開。' }, ...LETTER],
  outputs: [{ id: 'draftId', name: '草稿編號', type: 'text', sample: 'draft_sample' }, { id: 'where', name: '存在哪裡', type: 'text', sample: '收件箱' }, { id: 'url', name: '用郵件程式打開的連結', type: 'text', sample: 'mailto:name@example.com?subject=%E9%80%B1%E5%A0%B1' }],
  check: (p) => connIssues(p.connection, ['create']), perm: 'mail.draft', level: 'create', summary, preview: async (ctx) => { const c = boxOf(ctx.params, 'create_draft'); return `會存一封草稿到「${c?.name || (mcpTool('create_draft') ? 'MCP 的信箱' : '收件箱')}」，不會寄出\n${readLetter(letterOf(ctx, {}))}`; },
  run: async (ctx) => {
    const m = letterOf(ctx, {}), c = boxOf(ctx.params, 'create_draft'), t = !c && mcpTool('create_draft'); stopped(ctx.signal);
    if (c && m.to) { const r = await runAction(c.id, 'create_draft', m, { signal: ctx.signal, log: ctx.log }); return { draftId: r.draftId || r.id || '', where: c.name, url: mailto(m) }; }
    if (t && m.to) return { draftId: await viaMCP(ctx, t, m), where: t.title, url: mailto(m) };
    const r = await byHand(ctx, m); return { draftId: r.id, where: '收件箱', url: r.url, undoId: r.undoId, $undo: r.undoId };
  },
  undo: async (out) => (out?.undoId ? undoWrite(out.undoId) : 0)
});
defineNode({
  type: 'mail.send', name: '寄信', desc: '用你的信箱直接寄出，寄出後收不回來', icon: 'send', group: 'action', keywords: '寄信 郵件 email gmail 發送',
  fields: [{ ...FIELD, need: ['external'] }, { id: 'to', label: '收件人', type: 'text', required: true, vars: true, placeholder: 'name@example.com', hint: '好幾位用逗號分開。' }, ...LETTER, { ...dedupeField('day'), options: [{ v: 'day', label: '同一天一樣的信只寄一次' }, { v: 'off', label: '每次都寄' }], hint: '收件人、主旨和內容都一樣才算同一封。' }],
  outputs: [{ id: 'sent', name: '已寄出', type: 'toggle', sample: true }, { id: 'id', name: '信件編號', type: 'text', sample: 'mail_sample' }, { id: 'text', name: '說明', type: 'text', sample: '已寄給 name@example.com' }],
  perm: 'mail.send', level: 'external', once: true, summary, check: (p) => connIssues(p.connection, ['external']), preview: async (ctx) => { const c = boxOf(ctx.params, 'send_mail'); return `${c || mcpTool('send_mail') ? `會用「${c?.name || 'MCP 的信箱'}」寄出這封信，寄出後收不回來` : '還沒有連接信箱，會先放進收件箱，由你自己寄'}\n${readLetter(letterOf(ctx, { needTo: true }))}`; },
  run: async (ctx) => {
    const m = letterOf(ctx, { needTo: true }), key = dedupeKey(ctx, ['mail.send', m.to, m.subject, m.body], ctx.params.dedupe || 'day'), past = await sentBefore(key); if (past) { ctx.log?.('今天已經寄過一樣的信，沒有再寄一次', 'warn'); return { sent: false, id: past.id || '', text: '今天已經寄過一樣的信' }; }
    const c = boxOf(ctx.params, 'send_mail'), t = !c && mcpTool('send_mail'); stopped(ctx.signal);
    if (!c && !t) { const r = await byHand(ctx, m); return { sent: false, id: r.id, text: '還沒有連接信箱，信放在收件箱，還沒寄出', undoId: r.undoId, $undo: r.undoId }; }
    const id = c ? (await runAction(c.id, 'send_mail', m, { signal: ctx.signal, log: ctx.log })).id || '' : await viaMCP(ctx, t, m); await markSent(key, { id }); ctx.log?.(`已寄給 ${m.to}`); return { sent: true, id, text: `已寄給 ${m.to}` };
  },
  undo: async (out) => (out?.undoId ? undoWrite(out.undoId) : 0)
});
