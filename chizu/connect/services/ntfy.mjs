// ntfy：開源的推播。訂閱同一個主題的手機都會收到；也能反過來，把別的程式送來的訊息變成流程的觸發。
import { defineService } from '../registry.mjs';
import { request } from '../http.mjs';
import { tidyUrl } from '../dav.mjs';
import { fail } from '../errors.mjs';

const TOPIC = /^[-\w]{1,64}$/;
export const randomTopic = () => 'chizu-' + [...crypto.getRandomValues(new Uint8Array(12))].map((b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
const base = (conn) => (conn.config.url || 'https://ntfy.sh/').replace(/\/+$/, '');
const topicOf = async (conn) => { const t = await conn.secret('topic', base(conn)); if (!TOPIC.test(t)) throw fail('bad', '主題只能用英文、數字、底線和減號', { steps: ['按「換一個」讓芝芝產生'] }); return t; };
const auth = async (conn) => (conn.has('token') ? { Authorization: `Bearer ${await conn.secret('token', base(conn))}` } : {});
// 標題有中文時不能放標頭，所以用 JSON 送
async function send(conn, p, o = {}) {
  const { data } = await conn.fetch(base(conn), { method: 'POST', headers: await auth(conn), signal: o.signal, json: { topic: await topicOf(conn), title: p.title || undefined, message: p.message, priority: +p.priority || undefined, tags: p.tags?.length ? [].concat(p.tags) : undefined, click: p.click || undefined, delay: p.delay || undefined, markdown: p.markdown || undefined } });
  return { sent: true, id: data?.id || '' };
}
const messageOf = (m) => ({ id: m.id, title: m.title || '', message: m.message || '', at: new Date(m.time * 1000).toISOString(), tags: m.tags || [], priority: m.priority || 3, click: m.click || '' });
const parseLines = (text) => text.split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter((m) => m?.event === 'message').map(messageOf);
/** 一直聽著一個主題：onMessage(訊息)。回傳停止的函式。斷線時瀏覽器會自己重連，漏掉的從上一則接著拿 */
export function listenTopic({ url = 'https://ntfy.sh/', topic, token, since = '' }, onMessage, onState = () => {}) {
  if (!TOPIC.test(topic || '')) throw fail('bad', '主題只能用英文、數字、底線和減號', {});
  let last = since, es = null, timer = 0, stopped = false, wait = 2;
  const open = () => {
    const u = new URL(`${url.replace(/\/+$/, '')}/${topic}/sse`); if (last) u.searchParams.set('since', last);
    if (token) u.searchParams.set('auth', btoa('Bearer ' + token).replace(/=+$/, ''));            // EventSource 不能帶標頭，這是 ntfy 規定的寫法
    es = new EventSource(u); es.onopen = () => { wait = 2; onState('open'); };
    es.onmessage = (e) => { const m = JSON.parse(e.data); if (m.event !== 'message' || m.id === last) return; last = m.id; onMessage(messageOf(m)); };
    es.onerror = () => { onState('retry'); if (es.readyState !== 2 || stopped) return; clearTimeout(timer); timer = setTimeout(open, wait * 1000); wait = Math.min(wait * 2, 300); };   // 被伺服器關掉的，瀏覽器不會自己重連
  };
  open(); return () => { stopped = true; clearTimeout(timer); es?.close(); };
}
export async function readTopic({ url = 'https://ntfy.sh/', topic, token, since = '12h', signal }) { const { data } = await request(`${url.replace(/\/+$/, '')}/${topic}/json`, { query: { poll: 1, since }, as: 'text', name: 'ntfy', signal, headers: token ? { Authorization: `Bearer ${token}` } : {} }); return parseLines(data); }

export default defineService({
  id: 'ntfy', name: 'ntfy', icon: 'bell-ring', group: 'send', desc: '推播到手機，也能收別的程式送來的訊息', keywords: '推播 通知 手機 webhook', can: ['message'], allow: ['read', 'external'],
  how: 'direct', cors: 'ok', why: 'ntfy 允許網頁直接連，不用註冊。手機裝 ntfy App、訂閱同一個主題就會收到。',
  auth: { type: 'token', fields: [{ id: 'topic', label: '主題', type: 'secret', secret: true, required: true, make: { label: '換一個', run: randomTopic }, hint: '主題等於密碼：知道名稱的人都能讀和送。建議用自動產生的' }, { id: 'url', label: '伺服器', type: 'url', default: 'https://ntfy.sh/', advanced: true, hint: '用自己架的才要改' }, { id: 'token', label: '存取權杖', type: 'secret', secret: true, advanced: true, hint: '公開的 ntfy.sh 不用填' }],
    help: [{ text: '在手機安裝 ntfy App。', link: { label: '取得 ntfy', url: 'https://ntfy.sh/' } }, { text: '在 App 按加號，貼上下面的主題。連好之後按「傳一則測試推播」，手機有響就成功了。' }] },
  hostsOf: (c) => [new URL(c.url || 'https://ntfy.sh/').hostname],
  tidy: (c) => ({ ...c, url: tidyUrl(c.url || 'https://ntfy.sh/') }),
  errors: { 401: { message: '這個主題要登入才能用', steps: ['主題被別人保留了，換一個名稱', '自己架的伺服器，填上存取權杖'] }, 403: { message: '不能使用這個主題', steps: ['換一個主題名稱，或填上有權限的存取權杖'] }, 429: { message: 'ntfy 今天的次數用完了', steps: ['公開伺服器每天有上限，明天再試，或自己架一台'], code: 'rate' } },
  test: async (conn) => { const t = await topicOf(conn), { data } = await conn.fetch(`${base(conn)}/${t}/json`, { query: { poll: 1, since: '10m' }, headers: await auth(conn), as: 'text', timeout: 20 }); parseLines(data || ''); return { who: `${t.slice(0, 8)}…`, note: new URL(base(conn)).hostname }; },
  tryIt: { label: '傳一則測試推播', run: (conn) => send(conn, { title: '芝芝', message: '連線測試，手機有收到就成功了。' }) },
  actions: [
    { id: 'send', name: '推播到 ntfy', desc: '傳一則推播到訂閱這個主題的裝置', icon: 'bell-ring', level: 'external', fields: [{ id: 'title', label: '標題', type: 'text', vars: true }, { id: 'message', label: '內容', type: 'longtext', required: true, vars: true }, { id: 'click', label: '點了打開什麼', type: 'text', vars: true, advanced: true, placeholder: 'https://…' }, { id: 'priority', label: '重要程度', type: 'select', default: '3', options: [{ v: '5', label: '最高，一直響' }, { v: '4', label: '高' }, { v: '3', label: '一般' }, { v: '2', label: '低，不出聲' }], advanced: true }, { id: 'delay', label: '晚點再送', type: 'text', vars: true, advanced: true, placeholder: '30m、9am', hint: 'ntfy 的寫法，例如 30m 是三十分鐘後' }], outputs: [{ id: 'sent', name: '已送出', type: 'toggle', sample: true }, { id: 'id', name: '訊息編號', type: 'text', sample: 'abc123' }], preview: (p) => `會推播：${p.title ? p.title + '\n' : '\n'}${p.message}`, run: send },
    { id: 'read', name: '讀取 ntfy 訊息', desc: '這個主題最近收到的訊息', icon: 'inbox', level: 'read', fields: [{ id: 'since', label: '多久以內', type: 'select', default: '12h', options: [{ v: '10m', label: '10 分鐘' }, { v: '1h', label: '1 小時' }, { v: '12h', label: '12 小時' }] }], outputs: [{ id: 'messages', name: '訊息', type: 'list', sample: [{ title: '備份完成', message: '共 12 個檔案', at: '2026-05-01T08:00:00.000Z' }] }, { id: 'text', name: '整理成文字', type: 'text', sample: '- 備份完成：共 12 個檔案' }, { id: 'count', name: '數量', type: 'number', sample: 1 }],
      run: async (conn, p, o) => { const messages = parseLines((await conn.fetch(`${base(conn)}/${await topicOf(conn)}/json`, { query: { poll: 1, since: p.since }, headers: await auth(conn), as: 'text', signal: o.signal })).data || ''); return { messages, count: messages.length, text: messages.map((m) => `- ${[m.title, m.message].filter(Boolean).join('：')}`).join('\n') }; } }
  ]
});
