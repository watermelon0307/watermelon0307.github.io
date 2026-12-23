// Discord：用頻道的 webhook 傳訊息。只能送到那一個頻道，不能讀訊息。
import { defineService } from '../registry.mjs';
import { fail } from '../errors.mjs';
import { fileIn } from '../filein.mjs';

const HOOK = /^https:\/\/((?:canary\.|ptb\.)?discord(?:app)?\.com)\/api\/(?:v\d+\/)?webhooks\/\d+\/[\w-]+/;
const urlOf = async (conn) => { const u = (await conn.secret('url', 'https://discord.com/')).trim(), m = HOOK.exec(u); if (!m) throw fail('url', '這不是 Discord 的 webhook 網址', { steps: ['網址會長得像 https://discord.com/api/webhooks/一串數字/一串英數', '到頻道設定的「整合」重新複製'] }); return m[0].replace(/^https:\/\/[^/]+/, 'https://discord.com'); };
// 一則最多 2000 字：盡量在換行的地方切，不要切在字中間
export function splitText(text, max) {
  const out = []; let rest = String(text ?? '');
  while (rest.length > max) { let i = rest.lastIndexOf('\n', max); if (i < max / 2) i = rest.lastIndexOf(' ', max); if (i < max / 2) i = /[\ud800-\udbff]/.test(rest[max - 1]) ? max - 1 : max; out.push(rest.slice(0, i)); rest = rest.slice(i).replace(/^\n/, ''); }
  return [...out, rest].filter((s) => s.trim());
}
async function send(conn, p, o) {
  const url = await urlOf(conn), parts = splitText(p.content, 2000), file = p.file ? await fileIn(p.file) : null, base = { username: p.username || undefined, allowed_mentions: { parse: p.mention ? ['everyone', 'roles', 'users'] : [] } }; let id = '';
  if (!parts.length && !file) throw fail('bad', '沒有內容可以傳', {});
  for (const [i, content] of (parts.length ? parts : ['']).entries()) {
    const last = i === Math.max(parts.length, 1) - 1, json = { ...base, content };
    const body = file && last ? formOf(json, file) : null, r = await conn.fetch(url, { method: 'POST', query: { wait: true, thread_id: p.thread }, ...(body ? { body } : { json }), signal: o.signal, timeout: 60 }); id = r.data?.id || '';
  }
  return { sent: true, id };
}
const formOf = (json, file) => { const f = new FormData(); f.set('payload_json', JSON.stringify(json)); f.set('files[0]', file.blob, file.name); return f; };
export default defineService({
  id: 'discord', name: 'Discord', logo: 'discord', group: 'send', desc: '把通知和摘要傳到你的頻道', keywords: '頻道 訊息 通知 webhook', can: ['message'],
  hosts: ['discord.com'], how: 'direct', cors: 'ok', why: 'Discord 允許網頁直接傳到 webhook，貼上網址就能用。只能傳到那個頻道，看不到任何訊息。',
  auth: { type: 'url', fields: [{ id: 'url', label: 'Webhook 網址', type: 'secret', secret: true, required: true, placeholder: 'https://discord.com/api/webhooks/…', hint: '這串網址等於密碼，拿到的人都能在你的頻道發言' }],
    help: [{ text: '在 Discord 打開頻道設定 → 整合 → Webhook → 新 Webhook。你要有這個伺服器的管理權限。' }, { text: '取個名字，選好頻道，按「複製 Webhook 網址」貼到下面。' }] },
  errors: { 401: { message: '這個 webhook 已經失效', steps: ['到頻道設定的「整合」重新複製'] }, 404: { message: '這個 webhook 已經被刪掉了', steps: ['到頻道設定的「整合」建立一個新的'], code: 'auth' }, 400: { message: 'Discord 不接受這則訊息', steps: ['內容不能是空的，附件大小要在頻道的限制內'], code: 'bad' } },
  tidy: (c) => c, test: async (conn) => { const { data } = await conn.fetch(await urlOf(conn), { timeout: 20 }); return { who: data.name, note: '' }; },
  tryIt: { label: '傳一則測試訊息', run: (conn) => send(conn, { content: '芝芝連線測試，收到就代表成功了。' }, {}) },
  actions: [{ id: 'send_message', name: '傳到 Discord', desc: '在頻道發一則訊息', icon: 'send', level: 'external', fields: [{ id: 'content', label: '內容', type: 'longtext', required: true, vars: true, hint: '可以用 Markdown，太長會自動分成幾則' }, { id: 'file', label: '附件', type: 'file', vars: true, advanced: true }, { id: 'username', label: '顯示的名字', type: 'text', vars: true, advanced: true }, { id: 'thread', label: '討論串 ID', type: 'text', vars: true, advanced: true }, { id: 'mention', label: '內容裡的 @ 要真的提醒人', type: 'toggle', default: false, advanced: true }], outputs: [{ id: 'sent', name: '已送出', type: 'toggle', sample: true }, { id: 'id', name: '訊息編號', type: 'text', sample: '1234567890' }], preview: (p) => `會傳到 Discord：\n${p.content}`, run: send }]
});
