// Memos：自己架的輕量筆記。讀、找、寫都可以。
import { defineService } from '../registry.mjs';
import { tidyUrl } from '../dav.mjs';
import { fail } from '../errors.mjs';

const api = async (conn, path, { headers = {}, ...o } = {}) => { const url = conn.config.url.replace(/\/+$/, '') + '/api/v1/' + path; return conn.fetch(url, { ...o, headers: { ...headers, Authorization: `Bearer ${await conn.secret('token', url)}` } }); };
const page = (conn, m) => { const id = String(m.name || '').split('/').pop(); return id ? `${conn.config.url.replace(/\/+$/, '')}/${/^\d+$/.test(id) && m.uid ? 'm/' + m.uid : 'memos/' + id}` : ''; };
const memoOf = (conn, m) => ({ id: m.name || String(m.id ?? ''), text: m.content || '', at: m.displayTime || m.createTime || null, tags: m.tags || m.property?.tags || [], visibility: String(m.visibility || '').toLowerCase(), pinned: !!m.pinned, url: page(conn, m) });
const first = (s) => s.split('\n').find((l) => l.trim())?.replace(/^#+\s*/, '').slice(0, 80) || '';
const needV1 = { code: 'url', message: '這台 Memos 的版本太舊，或網址不對', steps: ['更新到 0.22 以上', '網址填平常打開 Memos 的那一個，不用加 /api'] };
async function list(conn, p, o) {
  const memos = [], want = p.limit || 20, word = (p.query || '').trim().toLowerCase(), since = +p.days > 0 ? Date.now() - p.days * 86400000 : 0; let pageToken;
  // 各版本的篩選語法不一樣，所以拿回來再自己篩
  do { const { data } = await api(conn, 'memos', { signal: o.signal, query: { pageSize: 100, pageToken } }), got = (data?.memos || []).map((m) => memoOf(conn, m)); memos.push(...got.filter((m) => (!word || m.text.toLowerCase().includes(word)) && (!since || Date.parse(m.at) >= since))); pageToken = data?.nextPageToken; if (since && got.length && Date.parse(got[got.length - 1].at) < since) break; } while (pageToken && memos.length < want);
  const out = memos.slice(0, want); return { memos: out, count: out.length, text: out.map((m) => `- ${first(m.text)}（${(m.at || '').slice(0, 10)}）`).join('\n') };
}
export default defineService({
  id: 'memos', name: 'Memos', icon: 'notebook-tabs', group: 'notes', desc: '讀寫自己架的 Memos', keywords: 'usememos 筆記 自架',
  how: 'direct', cors: 'ok', why: 'Memos 本身就允許網頁連，只要網址是 https。放在家裡的，要先有一個 https 網址。',
  auth: { type: 'token', fields: [{ id: 'url', label: '網址', type: 'url', required: true, placeholder: 'https://memos.example.com', hint: '平常打開 Memos 的網址' }, { id: 'token', label: '存取權杖', type: 'secret', secret: true, required: true }],
    help: [{ text: '打開你的 Memos，到「設定 → 我的帳號 → 存取權杖」建立一組，期限自己決定。' }, { text: '把網址和權杖貼到下面。' }] },
  errors: { 401: { message: 'Memos 不認得這組權杖', steps: ['權杖可能過期了，重新建立一組'] }, 404: needV1 },
  tidy: (c) => ({ ...c, url: tidyUrl(c.url).replace(/\/(api(\/v\d)?|explore|home|setting)\/$/, '/') }),
  async test(conn) {
    const { data } = await api(conn, 'memos', { query: { pageSize: 1 }, timeout: 20 }); if (!data || !('memos' in data)) throw fail(needV1.code, needV1.message, needV1);
    const me = await api(conn, 'auth/status', { method: 'POST', json: {}, timeout: 8 }).catch(() => api(conn, 'auth/sessions/current', { timeout: 8 })).catch(() => null), u = me?.data?.user || me?.data; const name = u?.nickname || u?.displayName || u?.username || ''; return { who: name || new URL(conn.config.url).hostname, note: '', warn: name ? '' : '連得上，但看不出是哪個帳號。讀到的如果只有公開的 memo，就是權杖沒有生效' };
  },
  actions: [
    { id: 'list_memos', name: '讀取 Memos', desc: '最近的 memo，可以只看包含某些字的', icon: 'list', level: 'read', fields: [{ id: 'days', label: '最近幾天', type: 'number', default: 7, hint: '0 是不限' }, { id: 'query', label: '包含的字', type: 'text', vars: true }, { id: 'limit', label: '最多幾則', type: 'number', default: 20 }], outputs: [{ id: 'memos', name: 'memo', type: 'list', sample: [{ id: 'memos/1', text: '買牛奶', at: '2026-05-01T08:00:00Z', tags: ['生活'] }] }, { id: 'text', name: '整理成文字', type: 'text', sample: '- 買牛奶（2026-05-01）' }, { id: 'count', name: '數量', type: 'number', sample: 1 }], run: list },
    { id: 'create_memo', name: '新增 memo', desc: '寫一則到 Memos', icon: 'square-pen', level: 'create', once: true, fields: [{ id: 'content', label: '內容', type: 'longtext', required: true, vars: true, hint: '可以用 Markdown 和 #標籤' }, { id: 'visibility', label: '誰看得到', type: 'select', default: 'PRIVATE', options: [{ v: 'PRIVATE', label: '只有我' }, { v: 'PROTECTED', label: '登入的人' }, { v: 'PUBLIC', label: '所有人' }] }], outputs: [{ id: 'url', name: '連結', type: 'text', sample: 'https://memos.example.com/m/…' }, { id: 'id', name: '編號', type: 'text', sample: 'memos/1' }], preview: (p) => `會在 Memos 新增：\n${p.content}`,
      run: async (conn, p, o) => { const m = (await api(conn, 'memos', { method: 'POST', signal: o.signal, json: { content: p.content, visibility: p.visibility } })).data; return { id: m.name, url: page(conn, m) }; } },
    { id: 'update_memo', name: '修改 memo', desc: '把某一則換成新的內容', icon: 'pencil', level: 'update', fields: [{ id: 'id', label: 'memo 編號', type: 'text', required: true, vars: true, placeholder: 'memos/1' }, { id: 'content', label: '新的內容', type: 'longtext', required: true, vars: true }], outputs: [{ id: 'id', name: '編號', type: 'text', sample: 'memos/1' }], preview: (p) => `會把 ${p.id} 換成：\n${p.content}`,
      run: async (conn, p, o) => { const id = String(p.id).replace(/^\/?(memos\/)?/, 'memos/'); await api(conn, id, { method: 'PATCH', signal: o.signal, query: { updateMask: 'content' }, json: { name: id, content: p.content } }); return { id }; } }
  ]
});
