// Ollama：這台電腦上的模型。內容不離開電腦，也不用虹幣。
import { defineService } from '../registry.mjs';
import { tidyUrl } from '../dav.mjs';
import { pageOrigin } from '../cors.mjs';
import { sizeText } from '../filein.mjs';
import { fail } from '../errors.mjs';

const base = (conn) => conn.config.url.replace(/\/+$/, '');
const api = async (conn, path, { headers = {}, ...o } = {}) => { const url = base(conn) + '/api/' + path; return conn.fetch(url, { ...o, headers: { ...headers, ...(conn.has('token') ? { Authorization: `Bearer ${await conn.secret('token', url)}` } : {}) } }); };
const modelOf = (m) => ({ id: m.name || m.model, name: (m.name || m.model || '').replace(/:latest$/, ''), size: m.size || 0, params: m.details?.parameter_size || '', family: m.details?.family || '', at: m.modified_at || null });
const models = async (conn, o = {}) => ((await api(conn, 'tags', o)).data?.models || []).map(modelOf);
const NONE = { steps: ['到 ollama.com/library 挑一個模型', '在終端機執行 ollama pull 加上它的名稱，下載完再按一次測試'] };
// 沒寫要用哪個，就用設定裡的；再沒有就用第一個下載的
async function modelFor(conn, want, o) { const name = String(want || conn.config.model || '').trim(); if (name) return name; const [m] = await models(conn, o); if (!m) throw fail('notfound', '這台 Ollama 還沒有模型', NONE); return m.id; }
const origins = () => [
  { id: 'mac', name: 'macOS', text: `launchctl setenv OLLAMA_ORIGINS "${pageOrigin()}"` },
  { id: 'win', name: 'Windows', text: `setx OLLAMA_ORIGINS "${pageOrigin()}"` },
  { id: 'linux', name: 'Linux', text: `sudo mkdir -p /etc/systemd/system/ollama.service.d\nprintf '[Service]\\nEnvironment="OLLAMA_ORIGINS=${pageOrigin()}"\\n' | sudo tee /etc/systemd/system/ollama.service.d/chizu.conf\nsudo systemctl daemon-reload && sudo systemctl restart ollama` }
];
async function generate(conn, p, o) {
  const model = await modelFor(conn, p.model, { signal: o.signal });
  const { data } = await api(conn, 'generate', { method: 'POST', signal: o.signal, timeout: 600, json: { model, prompt: p.prompt, system: p.system || undefined, format: p.json ? 'json' : undefined, think: false, stream: false }, hints: { 404: { code: 'notfound', message: `這台電腦上沒有「${model}」這個模型`, steps: [`在終端機執行 ollama pull ${model}`, '或改選已經下載的模型'] } } })
    .catch((e) => { if (e.status === 400 && /think/i.test(e.detail)) return api(conn, 'generate', { method: 'POST', signal: o.signal, timeout: 600, json: { model, prompt: p.prompt, system: p.system || undefined, format: p.json ? 'json' : undefined, stream: false } }); throw e; });   // 有些模型不認得「不要思考」這個參數
  const text = String(data?.response || '').replace(/^\s*<think>[\s\S]*?<\/think>\s*/, '').trim(); let json = null; if (p.json) { try { json = JSON.parse(text); } catch { throw fail('format', '模型回的不是正確的 JSON', { detail: text.slice(0, 200), steps: ['在要求裡把欄位寫清楚一點，或換大一點的模型'] }); } }
  return { text, json, model };
}
export default defineService({
  id: 'ollama', name: 'Ollama', logo: 'ollama', group: 'dev', desc: '用這台電腦上的模型，內容不離開電腦', keywords: '本機 模型 llm 離線 ai',
  how: 'local', cors: 'needs-setup', prep: '要先讓 Ollama 允許這個網頁',
  why: 'Ollama 預設只讓本機的程式連。設定一次允許的網址就好，之後芝芝打開就能用。Safari 不讓網頁連本機，請用 Chrome、Edge 或 Firefox。',
  auth: {
    type: 'url',
    fields: [{ id: 'url', label: '網址', type: 'url', required: true, default: 'http://localhost:11434' }, { id: 'model', label: '預設的模型', type: 'text', placeholder: '不填就用第一個', find: { label: '看有哪些', run: async (conn) => (await models(conn)).map((m) => ({ v: m.id, label: m.name, hint: [m.params, sizeText(m.size)].filter(Boolean).join('・') })) } }, { id: 'token', label: '存取權杖', type: 'secret', secret: true, advanced: true, hint: '前面有放反向代理時才需要' }],
    help: [
      { text: '安裝 Ollama，並下載至少一個模型。', link: { label: '下載 Ollama', url: 'https://ollama.com/download' } },
      { text: '在終端機執行這一行，讓 Ollama 允許芝芝的網頁。', codes: origins },
      { text: '把 Ollama 完全關掉再打開，設定才會生效。macOS 從選單列圖示結束，Windows 從右下角圖示結束。' }
    ]
  },
  corsHelp: { message: 'Ollama 開著，但還沒允許這個網頁', steps: ['在終端機執行下面這一行', '完全關掉 Ollama 再打開', '再按一次測試'], copy: origins },
  errors: { 403: { message: 'Ollama 還沒允許這個網頁', steps: ['照步驟設定 OLLAMA_ORIGINS，再重新打開 Ollama'], code: 'cors' }, 404: { message: '這個網址不是 Ollama', steps: ['預設是 http://localhost:11434'], code: 'url' } },
  tidy: (c) => ({ ...c, url: tidyUrl(/^[\w.-]+:\d+/.test(c.url) && !/:\/\//.test(c.url) ? 'http://' + c.url : c.url).replace(/\/(api|v1)\/$/, '/'), model: (c.model || '').trim() }),
  async test(conn) {
    const list = await models(conn, { timeout: 10 }), v = await api(conn, 'version', { timeout: 10 }).then((r) => r.data?.version, () => ''), want = conn.config.model;
    if (want && !list.some((m) => m.id === want || m.name === want)) throw fail('notfound', `這台電腦上沒有「${want}」這個模型`, { steps: [`在終端機執行 ollama pull ${want}`, list.length ? `或改選已經有的：${list.slice(0, 5).map((m) => m.name).join('、')}` : '或把這一欄清空'] });
    return { who: `Ollama${v ? ' ' + v : ''}`, note: list.length ? `${list.length} 個模型` : '', warn: list.length ? '' : '還沒有下載模型。到 ollama.com/library 挑一個，在終端機執行 ollama pull 加上它的名稱' };
  },
  // 連好之後，芝芝聊天和寫作也能用它
  extra: { label: '給芝芝當模型用', hint: '聊天、摘要、寫作都可以改用這台電腦上的模型', page: 'models', async run(conn) { const { saveProvider, providers } = await import('../../ai/providers.mjs'), model = await modelFor(conn), at = base(conn) + '/v1', old = providers().find((p) => p.base === at); saveProvider({ ...(old || { preset: 'ollama', type: 'openai', name: 'Ollama（本機）', base: at, keyless: true }), model }); return `已經加到模型清單，用的是 ${model}`; } },
  actions: [
    { id: 'list_models', name: '列出本機模型', desc: '這台電腦下載了哪些模型', icon: 'boxes', level: 'read', fields: [], outputs: [{ id: 'models', name: '模型', type: 'list', sample: [{ id: 'my-model:latest', name: 'my-model', params: '8.2B', size: 5200000000 }] }, { id: 'text', name: '整理成文字', type: 'text', sample: '- my-model（8.2B，5.2 GB）' }, { id: 'count', name: '數量', type: 'number', sample: 1 }], run: async (conn, p, o) => { const list = await models(conn, { signal: o.signal }); return { models: list, count: list.length, text: list.map((m) => `- ${m.name}（${[m.params, sizeText(m.size)].filter(Boolean).join('，')}）`).join('\n') }; } },
    { id: 'generate', name: '用本機模型寫', desc: '不用虹幣，內容不離開這台電腦', icon: 'cpu', level: 'external', once: false, fields: [{ id: 'prompt', label: '要它做什麼', type: 'longtext', required: true, vars: true }, { id: 'model', label: '模型', type: 'text', vars: true, placeholder: '不填就用連線設定的' }, { id: 'system', label: '角色與規則', type: 'longtext', vars: true, advanced: true }, { id: 'json', label: '回傳 JSON', type: 'toggle', default: false, advanced: true }], outputs: [{ id: 'text', name: '回答', type: 'longtext', sample: '今天有三件事…' }, { id: 'json', name: 'JSON', type: 'json', sample: null }, { id: 'model', name: '用了哪個模型', type: 'text', sample: 'my-model:latest' }], preview: (p) => `會請本機的模型回答：\n${String(p.prompt || '').slice(0, 300)}`, run: generate }
  ]
});
