// Home Assistant：讀家裡設備的狀態、執行開關。寵物的餵食器、飲水機、體重計多半已經接在裡面，芝芝只跟它說話，不直接碰各家設備。
import { defineService } from '../registry.mjs';
import { fail } from '../errors.mjs';

const call = async (conn, method, path, { body, as = 'json', ...o } = {}) => { const url = conn.config.url + path; return (await conn.fetch(url, { method, headers: { Authorization: 'Bearer ' + (await conn.secret('token', url)), ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }), as, timeout: 20, ...o })).data; };
const ENT = /^[a-z_]+\.[a-z0-9_]+$/;
const need = (id) => { const x = String(id || '').trim(); if (!ENT.test(x)) throw fail('bad', '實體編號的寫法不對', { steps: ['像 sensor.cat_feeder_level，在 Home Assistant 的「開發者工具 → 狀態」可以查到'] }); return x; };
const row = (s) => ({ id: s.entity_id, name: s.attributes?.friendly_name || s.entity_id, state: s.state, unit: s.attributes?.unit_of_measurement || '', at: s.last_updated || s.last_changed || null });
export default defineService({
  id: 'homeassistant', name: 'Home Assistant', icon: 'house', group: 'life', desc: '讀取家中設備狀態、執行開關', keywords: 'ha 智慧家庭 設備 感測器 matter mqtt zigbee 餵食器 飲水機',
  how: 'direct', cors: 'needs-setup', prep: 'Home Assistant 要先允許這個網頁連線', why: '網頁要連自己家裡的主機，主機得先允許。加兩行設定、重開一次就好。',
  auth: {
    type: 'token', fields: [
      { id: 'url', label: '網址', type: 'url', required: true, placeholder: 'https://home.example.com', hint: '平常打開 Home Assistant 的網址，要 https' },
      { id: 'token', label: '長期存取權杖', type: 'secret', secret: true, required: true, hint: '個人資料 → 安全性 → 最下面建立' }
    ],
    help: [{ text: '在 Home Assistant 的 configuration.yaml 加上 http: 與 cors_allowed_origins:，把下面這個網址列進去，再重新啟動。', copy: 'origin' }, { text: '到個人資料頁的「安全性」，建立一組長期存取權杖。不用的時候在同一頁撤銷。' }]
  },
  corsHelp: { message: 'Home Assistant 還沒允許這個網頁連線', steps: ['在 configuration.yaml 的 http: 底下加上 cors_allowed_origins，列入芝芝的網址，再重新啟動', '網址要用 https；家裡的 http 位址，網頁連不到'], copy: () => [{ id: 'cors', name: 'configuration.yaml', text: `http:\n  cors_allowed_origins:\n    - ${globalThis.location?.origin || 'https://watermelon0307.github.io'}` }] },
  errors: { 401: { message: '權杖不對，或已經撤銷', steps: ['重新建立一組長期存取權杖再貼上'] }, 404: { message: '找不到這個設備', steps: ['檢查實體編號，設備可能改名或移除了'], code: 'notfound' } },
  tidy(c) { const u = new URL(c.url); c.url = u.origin + u.pathname.replace(/\/(lovelace|dashboard|config|api).*$/, '').replace(/\/$/, ''); return c; },
  hostsOf: (c) => [new URL(c.url).hostname],
  async test(conn) { const r = await call(conn, 'GET', '/api/'); if (!r?.message) throw fail('url', '這個網址不是 Home Assistant', { steps: ['貼平常登入的那個網址'] }); const c = await call(conn, 'GET', '/api/config').catch(() => null); return { who: c?.location_name || new URL(conn.config.url).hostname, note: c?.version || '' }; },
  actions: [
    { id: 'state', name: '讀設備狀態', icon: 'activity', level: 'read', keywords: '感測器 溫度 剩餘 電量', fields: [{ id: 'entity', label: '實體編號', type: 'text', required: true, vars: true, placeholder: 'sensor.cat_feeder_level' }], outputs: [{ id: 'state', name: '狀態', type: 'text', sample: '68' }, { id: 'number', name: '數字', type: 'number', sample: 68 }, { id: 'unit', name: '單位', type: 'text', sample: '%' }, { id: 'name', name: '名稱', type: 'text', sample: '客廳餵食器' }], run: async (conn, p) => { const s = row(await call(conn, 'GET', '/api/states/' + need(p.entity))), n = parseFloat(s.state); return { ...s, number: Number.isFinite(n) ? n : null }; } },
    { id: 'list', name: '列出設備', icon: 'list', level: 'read', fields: [{ id: 'q', label: '名稱包含', type: 'text', vars: true }], outputs: [{ id: 'items', name: '設備', type: 'list', sample: [{ id: 'sensor.cat_feeder_level', name: '客廳餵食器', state: '68', unit: '%' }] }], run: async (conn, p) => { const q = String(p.q || '').toLowerCase(); return { items: (await call(conn, 'GET', '/api/states')).map(row).filter((x) => !q || (x.id + x.name).toLowerCase().includes(q)).slice(0, 600) }; } },
    { id: 'image', name: '攝影機截圖', icon: 'camera', level: 'read', fields: [{ id: 'entity', label: '攝影機編號', type: 'text', required: true, vars: true, placeholder: 'camera.living_room' }], outputs: [{ id: 'file', name: '圖片', type: 'file', sample: { id: 'blob_sample', name: '客廳.jpg', mime: 'image/jpeg', size: 184320 } }], run: async (conn, p) => ({ file: await call(conn, 'GET', '/api/camera_proxy/' + need(p.entity), { as: 'blob' }) }) },
    { id: 'press', name: '執行設備動作', icon: 'zap', level: 'external', keywords: '開關 按鈕 出糧', fields: [{ id: 'entity', label: '實體編號', type: 'text', required: true, vars: true, placeholder: 'button.cat_feeder_feed' }, { id: 'do', label: '動作', type: 'select', default: 'turn_on', options: [{ v: 'turn_on', label: '打開' }, { v: 'turn_off', label: '關掉' }, { v: 'press', label: '按一下' }] }], outputs: [{ id: 'ok', name: '有沒有成功', type: 'boolean', sample: true }], preview: (p) => `會對「${p.entity}」送出動作`,
      run: async (conn, p) => { const id = need(p.entity), d = id.split('.')[0]; await call(conn, 'POST', `/api/services/${p.do === 'press' ? (d === 'input_button' ? d : 'button') : 'homeassistant'}/${p.do || 'turn_on'}`, { body: { entity_id: id } }); return { ok: true }; } }
  ]
});
