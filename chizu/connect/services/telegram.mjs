// Telegram：用自己的機器人傳訊息、收別人傳給機器人的訊息。
import { defineService } from '../registry.mjs';
import { fail } from '../errors.mjs';
import { fileIn } from '../filein.mjs';
import { splitText } from './discord.mjs';

// 權杖在網址裡，所以錯誤訊息一定要經過遮蔽（errors.mjs 會做）
const bot = async (conn, method, { form, ...o } = {}) => { const token = (await conn.secret('token', 'https://api.telegram.org/')).trim(); if (!/^\d+:[\w-]{20,}$/.test(token)) throw fail('auth', '權杖的格式不對', { steps: ['會長得像 123456789:AAF…', '到 @BotFather 重新複製整串'] }); return (await conn.fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', form: form || {}, ...o })).data.result; };
const chatName = (c) => c.title || [c.first_name, c.last_name].filter(Boolean).join(' ') || c.username || String(c.id);
const messageOf = (u) => { const m = u.message || u.edited_message || u.channel_post; return m && { id: m.message_id, text: m.text || m.caption || '', from: m.from ? chatName(m.from) : chatName(m.chat), chat: String(m.chat.id), chatName: chatName(m.chat), at: new Date(m.date * 1000).toISOString(), hasFile: !!(m.photo || m.document || m.voice || m.video) }; };
// 把訊息傳給機器人之後，就能從更新裡找到聊天室編號，不用自己查
async function findChats(conn) {
  const seen = new Map(); for (const u of await bot(conn, 'getUpdates', { form: { limit: 100 }, timeout: 20 })) { const c = (u.message || u.edited_message || u.channel_post || u.my_chat_member)?.chat; if (c) seen.set(String(c.id), chatName(c)); }
  if (!seen.size) throw fail('notfound', '還沒有人跟這個機器人說過話', { steps: ['打開 Telegram，找到你的機器人，按「開始」或隨便傳一句話', '要傳到群組的話，先把機器人加進群組，再在群組裡 @ 它', '回來再按一次'] });
  return [...seen].map(([v, label]) => ({ v, label }));
}
async function send(conn, p, o) {
  const chat = p.chat || conn.config.chat; if (!chat) throw fail('setup', '還沒選要傳到哪個聊天室', { steps: ['到這個連線的設定按「找聊天室」'] });
  const form = (more) => ({ chat_id: chat, disable_notification: p.quiet ? true : undefined, ...more }); let id;
  if (p.file) { const f = await fileIn(p.file), body = new FormData(), photo = /^image\/(png|jpe?g|webp)$/.test(f.blob.type) && f.blob.size < 10e6; for (const [k, v] of Object.entries(form({ caption: String(p.text || '').slice(0, 1024) }))) if (v !== undefined && v !== '') body.set(k, v); body.set(photo ? 'photo' : 'document', f.blob, f.name); id = (await bot(conn, photo ? 'sendPhoto' : 'sendDocument', { form: undefined, body, signal: o.signal, timeout: 60 })).message_id; }
  else for (const text of splitText(p.text, 4096)) id = (await bot(conn, 'sendMessage', { form: form({ text, parse_mode: p.format === 'html' ? 'HTML' : undefined }), signal: o.signal })).message_id;
  if (!id) throw fail('bad', '沒有內容可以傳', {}); return { sent: true, id };
}
export default defineService({
  id: 'telegram', name: 'Telegram', logo: 'telegram', group: 'send', desc: '傳通知給自己，或把傳給機器人的訊息收進來', keywords: '訊息 通知 bot 機器人 tg', can: ['message'], allow: ['read', 'external'],
  hosts: ['api.telegram.org'], how: 'direct', cors: 'ok', why: 'Telegram 允許網頁直接連，建立一個自己的機器人就能用。',
  auth: { type: 'token', fields: [{ id: 'token', label: '機器人權杖', type: 'secret', secret: true, required: true, placeholder: '123456789:AAF…' }, { id: 'chat', label: '傳到哪個聊天室', type: 'text', placeholder: '按右邊的按鈕自動找', find: { label: '找聊天室', run: findChats }, hint: '先在 Telegram 跟機器人說一句話，才找得到' }],
    help: [{ text: '在 Telegram 找 @BotFather，傳 /newbot，照著取名字，它會給你一組權杖。', link: { label: '打開 BotFather', url: 'https://t.me/BotFather' } }, { text: '打開你剛建立的機器人，按「開始」或傳一句話，它才能傳訊息給你。' }, { text: '把權杖貼到下面，再按「找聊天室」。' }] },
  errors: { 401: { message: 'Telegram 不認得這組權杖', steps: ['到 @BotFather 傳 /token 重新拿一次'] }, 404: { message: 'Telegram 不認得這組權杖', steps: ['確認整串都有複製到，包含冒號前面的數字'], code: 'auth' }, 403: { message: '機器人不能傳訊息給這個聊天室', steps: ['先在那個聊天室跟機器人說一句話', '確認沒有把機器人封鎖或踢出群組'] }, 400: (d) => (/chat not found/i.test(d) ? { message: '找不到這個聊天室', steps: ['先跟機器人說一句話，再按「找聊天室」'], code: 'notfound' } : null), 409: { message: '這個機器人正被別的程式使用', steps: ['同一個機器人只能有一個地方在讀訊息，先停掉另一邊'] } },
  test: async (conn) => { const me = await bot(conn, 'getMe', { timeout: 20 }), chat = conn.config.chat && await bot(conn, 'getChat', { form: { chat_id: conn.config.chat }, timeout: 20 }); return { who: '@' + me.username, note: chat ? `傳到「${chatName(chat)}」` : '', warn: chat ? '' : '還沒選聊天室，流程裡每次都要另外填' }; },
  tryIt: { label: '傳一則測試訊息', run: (conn) => send(conn, { text: '芝芝連線測試，收到就代表成功了。' }, {}) },
  actions: [
    { id: 'send_message', name: '傳到 Telegram', desc: '用你的機器人傳一則訊息', icon: 'send', level: 'external', fields: [{ id: 'text', label: '內容', type: 'longtext', vars: true, hint: '太長會自動分成幾則' }, { id: 'file', label: '附件', type: 'file', vars: true, advanced: true }, { id: 'chat', label: '聊天室', type: 'text', vars: true, advanced: true, placeholder: '不填就用連線設定的' }, { id: 'format', label: '格式', type: 'select', default: 'text', options: [{ v: 'text', label: '純文字' }, { v: 'html', label: 'HTML' }], advanced: true }, { id: 'quiet', label: '安靜地送，不出聲', type: 'toggle', default: false, advanced: true }], outputs: [{ id: 'sent', name: '已送出', type: 'toggle', sample: true }, { id: 'id', name: '訊息編號', type: 'number', sample: 42 }], preview: (p) => `會傳到 Telegram：\n${p.text || '（附件）'}`, run: send },
    { id: 'get_messages', name: '讀取 Telegram 訊息', desc: '別人傳給機器人的新訊息，最多回溯 24 小時', icon: 'inbox', level: 'read', fields: [{ id: 'mine', label: '只看設定的聊天室', type: 'toggle', default: true }, { id: 'done', label: '讀過就不再出現', type: 'toggle', default: true }], outputs: [{ id: 'messages', name: '訊息', type: 'list', sample: [{ text: '記得買牛奶', from: '小明', at: '2026-05-01T08:00:00.000Z' }] }, { id: 'text', name: '整理成文字', type: 'text', sample: '- 小明：記得買牛奶' }, { id: 'count', name: '數量', type: 'number', sample: 1 }],
      run: async (conn, p, o) => { const ups = await bot(conn, 'getUpdates', { form: { limit: 100 }, signal: o.signal }), messages = ups.map(messageOf).filter((m) => m && (!p.mine || !conn.config.chat || m.chat === String(conn.config.chat))); if (p.done && ups.length) await bot(conn, 'getUpdates', { form: { offset: ups[ups.length - 1].update_id + 1, limit: 1 }, signal: o.signal }); return { messages, count: messages.length, text: messages.map((m) => `- ${m.from}：${m.text || '（附件）'}`).join('\n') }; } }
  ]
});
