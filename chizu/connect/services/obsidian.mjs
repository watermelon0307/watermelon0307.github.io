// Obsidian：直接選筆記庫的資料夾，或透過「Local REST API」外掛（手機以外、Safari 也能用）。
import { defineService } from '../registry.mjs';
import { folderFiles, walk } from '../folder.mjs';
import { cleanPath, encodePath, toBlob, checkUrl } from '../http.mjs';
import { fail } from '../errors.mjs';
import { today } from '../../core/time.mjs';

const base = (conn) => conn.config.url.replace(/\/+$/, '');
const rest = async (conn, path, { headers = {}, ...o } = {}) => { const url = base(conn) + path; return conn.fetch(url, { ...o, headers: { ...headers, Authorization: `Bearer ${await conn.secret('key', url)}` } }); };
const isApi = (conn) => conn.config.mode === 'api';
// 外掛的介面沒有大小和時間，只給名稱
const apiFiles = {
  list: async (conn, path, { signal } = {}) => ((await rest(conn, `/vault/${path ? encodePath(path) + '/' : ''}`, { signal })).data?.files || []).map((n) => { const dir = n.endsWith('/'), name = n.replace(/\/$/, ''); return { name, path: path ? `${path}/${name}` : name, dir, size: 0, at: null, etag: null }; }),
  get: async (conn, path, { as, signal }) => (await rest(conn, `/vault/${encodePath(path)}`, { as, signal })).data,
  put: async (conn, path, data, { type, signal } = {}) => { const blob = toBlob(data, type || 'text/markdown'); await rest(conn, `/vault/${encodePath(path)}`, { method: 'PUT', body: blob, headers: { 'Content-Type': /\.md$/i.test(path) ? 'text/markdown' : blob.type || 'application/octet-stream' }, as: 'none', signal }); return { path, etag: null, size: blob.size }; },
  remove: async (conn, path, { signal } = {}) => { await rest(conn, `/vault/${encodePath(path)}`, { method: 'DELETE', as: 'none', signal, accept: [404] }); },
  mkdir: async () => {}                                                             // 寫檔案時會自動建立
};
const pick = (conn) => (isApi(conn) ? apiFiles : folderFiles);
const files = { tryWrite: true, ...Object.fromEntries(['list', 'get', 'put', 'remove', 'mkdir'].map((k) => [k, (conn, ...a) => pick(conn)[k](conn, ...a)])) };
const notePath = (p) => { const s = cleanPath(p); return /\.(md|canvas|base)$/i.test(s) ? s : s + '.md'; };
const nameOf = (path) => path.split('/').pop().replace(/\.md$/i, '');
const notesIn = (conn, path, o) => walk(conn, pick(conn), { path: cleanPath(path), match: (f) => /\.md$/i.test(f.name), signal: o.signal });
const listText = (l) => l.map((n) => `- ${n.title}${n.excerpt ? `：${n.excerpt}` : ''}`).join('\n');

async function search(conn, p, o) {
  const word = p.query.trim(); let notes;
  if (isApi(conn)) notes = (await rest(conn, '/search/simple/', { method: 'POST', query: { query: word, contextLength: 60 }, signal: o.signal })).data.slice(0, p.limit).map((r) => ({ title: nameOf(r.filename), path: r.filename, excerpt: (r.matches?.[0]?.context || '').replace(/\s+/g, ' ').trim() }));
  else {
    notes = [];
    for (const f of await notesIn(conn, '', o)) {
      if (o.signal?.aborted) throw fail('stopped', '已經停止'); const text = await folderFiles.get(conn, f.path, { as: 'text' }), i = text.toLowerCase().indexOf(word.toLowerCase());
      if (i >= 0 || f.name.toLowerCase().includes(word.toLowerCase())) notes.push({ title: nameOf(f.path), path: f.path, excerpt: i < 0 ? '' : text.slice(Math.max(0, i - 30), i + 60).replace(/\s+/g, ' ').trim() }); if (notes.length >= p.limit) break;
    }
  }
  return { notes, count: notes.length, text: listText(notes) };
}
// 接在後面，前面補一個換行，不會黏到上一段
async function append(conn, p, o) {
  const path = notePath(p.path), old = await pick(conn).get(conn, path, { as: 'text', signal: o.signal }).catch((e) => { if (e.code === 'notfound') return ''; throw e; });
  await pick(conn).put(conn, path, `${old.replace(/\s+$/, '')}${old.trim() ? '\n\n' : ''}${p.content}\n`, { signal: o.signal }); return { path };
}
const PATH = { id: 'path', label: '筆記', type: 'text', required: true, vars: true, placeholder: '日記/2026-05-01', hint: '筆記庫裡的路徑，不用寫 .md' }, CONTENT = { id: 'content', label: '內容', type: 'longtext', required: true, vars: true }, OUT_PATH = [{ id: 'path', name: '筆記路徑', type: 'text', sample: '日記/2026-05-01.md' }];
const OUT_NOTES = [{ id: 'notes', name: '筆記', type: 'list', sample: [{ title: '讀書計畫', path: '讀書計畫.md', excerpt: '這週讀完第三章' }] }, { id: 'text', name: '整理成文字', type: 'text', sample: '- 讀書計畫：這週讀完第三章' }, { id: 'count', name: '數量', type: 'number', sample: 1 }];
export default defineService({
  id: 'obsidian', name: 'Obsidian', logo: 'obsidian', group: 'notes', desc: '讀寫筆記庫，日記和摘要直接寫進去', keywords: '筆記庫 vault markdown',
  how: 'folder', cors: 'needs-setup', hostsOf: (c) => (c.mode === 'api' ? [new URL(c.url).hostname] : []),
  why: '最簡單的是直接選筆記庫的資料夾，要用電腦上的 Chrome 或 Edge。用其他瀏覽器的話，在 Obsidian 裝「Local REST API」外掛，Obsidian 開著的時候就能連。',
  auth: {
    type: 'token', folder: (c) => c.mode !== 'api',
    fields: [
      { id: 'mode', label: '怎麼連', type: 'select', default: 'folder', options: [{ v: 'folder', label: '選筆記庫資料夾' }, { v: 'api', label: '用外掛連' }] },
      { id: 'url', label: '外掛的網址', type: 'url', required: true, default: 'https://127.0.0.1:27124', when: (c) => c.mode === 'api', hint: '外掛設定頁上寫的那一個' },
      { id: 'key', label: 'API Key', type: 'secret', secret: true, required: true, when: (c) => c.mode === 'api' }
    ],
    help: [
      { when: (c) => c.mode !== 'api', text: '選筆記庫最外層的資料夾，就是裡面有 .obsidian 的那一個。' },
      { when: (c) => c.mode === 'api', text: '在 Obsidian 的「第三方外掛」安裝並啟用 Local REST API。', link: { label: '外掛說明', url: 'https://github.com/coddingtonbear/obsidian-local-rest-api' } },
      { when: (c) => c.mode === 'api', text: '第一次要先信任它的憑證：在新分頁打開外掛的網址，選「繼續前往」。', copy: 'https://127.0.0.1:27124' },
      { when: (c) => c.mode === 'api', text: '到外掛的設定頁複製 API Key 貼到下面。' }
    ]
  },
  tidy: (c) => (c.mode === 'api' ? { ...c, url: checkUrl(c.url).origin } : { mode: 'folder' }),
  errors: { 401: { message: 'API Key 不對', steps: ['到 Obsidian 的 Local REST API 設定頁重新複製'] } },
  async test(conn) {
    if (isApi(conn)) { const { data } = await rest(conn, '/', { timeout: 10 }); if (!data?.authenticated) throw fail('auth', 'API Key 不對', { steps: ['到 Obsidian 的 Local REST API 設定頁重新複製'] }); return { who: 'Local REST API', note: data.versions?.obsidian ? `Obsidian ${data.versions.obsidian}` : '' }; }
    const h = await conn.folder(), top = await folderFiles.list(conn, ''), vault = await h.getDirectoryHandle('.obsidian').then(() => true, () => false);
    return { who: h.name, note: `${top.length} 個項目`, warn: vault ? '' : '這個資料夾裡沒有 .obsidian，確認選的是筆記庫最外層' };
  },
  files,
  actions: [
    { id: 'read_note', name: '讀取 Obsidian 筆記', desc: '把一則筆記的內容讀進來', icon: 'file-text', level: 'read', fields: [PATH], outputs: [{ id: 'text', name: '內容', type: 'text', sample: '# 讀書計畫' }, { id: 'title', name: '標題', type: 'text', sample: '讀書計畫' }], run: async (conn, p, o) => ({ text: await pick(conn).get(conn, notePath(p.path), { as: 'text', signal: o.signal }), title: nameOf(notePath(p.path)) }) },
    { id: 'search_notes', name: '搜尋 Obsidian 筆記', desc: '找包含某些字的筆記', icon: 'file-search', level: 'read', fields: [{ id: 'query', label: '找什麼', type: 'text', required: true, vars: true }, { id: 'limit', label: '最多幾則', type: 'number', default: 20 }], outputs: OUT_NOTES, run: search },
    { id: 'list_notes', name: '列出 Obsidian 筆記', desc: '某個資料夾裡的所有筆記', icon: 'files', level: 'read', fields: [{ id: 'path', label: '資料夾', type: 'text', vars: true, placeholder: '不填就是整個筆記庫' }], outputs: OUT_NOTES, run: async (conn, p, o) => { const notes = (await notesIn(conn, p.path, o)).map((f) => ({ title: nameOf(f.path), path: f.path, at: f.at })); return { notes, count: notes.length, text: listText(notes) }; } },
    { id: 'append_note', name: '接在 Obsidian 筆記後面', desc: '沒有這則筆記時會建立', icon: 'file-plus-2', level: 'update', once: true, fields: [PATH, CONTENT], outputs: OUT_PATH, preview: (p) => `會接在「${notePath(p.path)}」後面：\n${String(p.content).slice(0, 200)}`, run: append },
    { id: 'append_daily', name: '寫進今天的日記', desc: '接在當天的日記後面', icon: 'notebook-pen', level: 'update', once: true, fields: [CONTENT, { id: 'folder', label: '日記資料夾', type: 'text', placeholder: '日記', hint: '和 Obsidian 的「每日筆記」設定一樣' }], outputs: OUT_PATH, preview: (p) => `會寫進 ${p.folder ? p.folder + '/' : ''}${today()}.md：\n${String(p.content).slice(0, 200)}`, run: (conn, p, o) => append(conn, { path: `${p.folder ? p.folder + '/' : ''}${today()}`, content: p.content }, o) },
    { id: 'write_note', name: '寫入 Obsidian 筆記', desc: '存一則筆記，已經有的會整份換掉', icon: 'file-pen-line', level: 'update', fields: [PATH, CONTENT], outputs: OUT_PATH, preview: (p) => `會把「${notePath(p.path)}」整份換成：\n${String(p.content).slice(0, 200)}`, run: async (conn, p, o) => { await pick(conn).put(conn, notePath(p.path), String(p.content), { signal: o.signal }); return { path: notePath(p.path) }; } }
  ]
});
