// Home Assistant：看家裡裝置的狀態、開關裝置、執行場景。
import { defineService } from '../registry.mjs';
import { tidyUrl } from '../dav.mjs';
import { pageOrigin } from '../cors.mjs';
import { fail } from '../errors.mjs';

const api = async (conn, path, { headers = {}, ...o } = {}) => { const url = conn.config.url.replace(/\/+$/, '') + '/api/' + path; return conn.fetch(url, { ...o, headers: { ...headers, Authorization: `Bearer ${await conn.secret('token', url)}` } }); };
const KINDS = { light: '燈', switch: '開關', climate: '冷氣暖氣', fan: '風扇', cover: '窗簾與門', media_player: '影音', sensor: '感測器', binary_sensor: '偵測器', lock: '門鎖', vacuum: '掃地機', person: '人', scene: '場景', script: '腳本', automation: '自動化', weather: '天氣' };
const STATE = { on: '開著', off: '關著', open: '打開', closed: '關上', home: '在家', not_home: '不在家', locked: '鎖著', unlocked: '沒鎖', unavailable: '連不到', unknown: '不知道', idle: '待命', playing: '播放中', paused: '暫停', docked: '在充電座', cleaning: '打掃中', heat: '暖氣', cool: '冷氣', auto: '自動', dry: '除濕' };
const domainOf = (id) => String(id).split('.')[0];
const deviceOf = (s) => { const a = s.attributes || {}, n = Number(s.state); return { id: s.entity_id, name: a.friendly_name || s.entity_id, state: s.state, says: s.state !== '' && Number.isFinite(n) ? `${s.state}${a.unit_of_measurement ? ' ' + a.unit_of_measurement : ''}` : STATE[s.state] || s.state, number: s.state !== '' && Number.isFinite(n) ? n : null, unit: a.unit_of_measurement || '', kind: domainOf(s.entity_id), at: s.last_changed || null, attributes: a }; };
const text = (l) => l.map((d) => `- ${d.name}：${d.says}`).join('\n');
const entity = (v) => { const id = String(v || '').trim().toLowerCase(); if (!/^[a-z0-9_]+\.[a-z0-9_]+$/.test(id)) throw fail('bad', '裝置代號的格式不對', { steps: ['格式像 light.living_room', '用「讀取裝置狀態」可以看到每個裝置的代號'] }); return id; };
async function states(conn, p, o) {
  const word = String(p.query || '').trim().toLowerCase(), { data } = await api(conn, 'states', { signal: o.signal });
  const devices = data.filter((s) => !p.kind || p.kind === 'all' || domainOf(s.entity_id) === p.kind).map(deviceOf).filter((d) => !word || `${d.name} ${d.id}`.toLowerCase().includes(word)).sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant')).slice(0, p.limit || 200);
  return { devices, count: devices.length, text: text(devices) };
}
// 每種裝置「開、關」的指令不一樣。門鎖只幫忙鎖上，開鎖要自己用「呼叫服務」明確指定
const TURN = { cover: { on: 'cover.open_cover', off: 'cover.close_cover', toggle: 'cover.toggle' }, lock: { on: 'lock.lock' }, scene: { on: 'scene.turn_on' }, script: { on: 'script.turn_on', off: 'script.turn_off' }, button: { on: 'button.press' }, input_button: { on: 'input_button.press' }, vacuum: { on: 'vacuum.start', off: 'vacuum.return_to_base' } };
function turnOf(id, to) {
  const own = TURN[domainOf(id)]; if (!own) return 'homeassistant.' + { on: 'turn_on', off: 'turn_off', toggle: 'toggle' }[to];
  if (own[to]) return own[to];
  throw fail('bad', domainOf(id) === 'lock' ? '芝芝不會幫你開鎖' : `這種裝置不能「${{ on: '打開', off: '關掉', toggle: '切換' }[to]}」`, { steps: domainOf(id) === 'lock' ? ['真的需要的話，用「呼叫服務」指定 lock.unlock，並在前面加一步「請你確認」'] : ['改選別的動作'] });
}
const callService = async (conn, service, data, o) => { const [domain, name] = service.split('.'), r = await api(conn, `services/${domain}/${name}`, { method: 'POST', json: data, signal: o.signal, timeout: 45, hints: { 400: { code: 'bad', message: `Home Assistant 不接受「${service}」`, steps: ['檢查服務名稱與資料的欄位'] }, 404: { code: 'notfound', message: `沒有「${service}」這個服務`, steps: ['到 Home Assistant 的「開發工具 → 動作」看有哪些'] } } }); return (Array.isArray(r.data) ? r.data : []).map(deviceOf); };
async function turn(conn, p, o) {
  const ids = String(p.entity || '').split(/[,，\s]+/).filter(Boolean).map(entity), all = []; if (!ids.length) throw fail('bad', '還沒選裝置', {});
  for (const id of ids) { const to = p.to || 'on', data = { entity_id: id }; if (to === 'on' && domainOf(id) === 'light' && +p.brightness > 0) data.brightness_pct = Math.min(100, +p.brightness); all.push(...await callService(conn, data.brightness_pct ? 'light.turn_on' : turnOf(id, to), data, o)); }
  return { devices: all, count: ids.length, text: all.length ? text(all) : '已經送出，裝置原本就是這個狀態' };
}
const NAMES = { on: '打開', off: '關掉', toggle: '切換' };
const yaml = () => `http:\n  cors_allowed_origins:\n    - ${pageOrigin()}`;
const OUT = [{ id: 'devices', name: '裝置', type: 'list', sample: [{ id: 'light.living_room', name: '客廳燈', state: 'on', says: '開著', kind: 'light' }] }, { id: 'text', name: '整理成文字', type: 'text', sample: '- 客廳燈：開著' }, { id: 'count', name: '數量', type: 'number', sample: 1 }];
export default defineService({
  id: 'homeassistant', name: 'Home Assistant', logo: 'home-assistant', group: 'life', desc: '看家裡裝置的狀態，開燈、關冷氣、執行場景', keywords: '智能家居 智慧家庭 燈 冷氣 感測器 hass',
  how: 'direct', cors: 'needs-setup', prep: '要在 Home Assistant 加兩行設定',
  why: 'Home Assistant 允許網頁連，但要先在設定檔加上芝芝的網址。而且要用 https 的網址：http://homeassistant.local 這種，瀏覽器不讓網頁連。',
  auth: {
    type: 'token',
    fields: [{ id: 'url', label: '網址', type: 'url', required: true, placeholder: 'https://你的家.ui.nabu.casa', hint: '從外面打開 Home Assistant 用的 https 網址' }, { id: 'token', label: '長期存取權杖', type: 'secret', secret: true, required: true }],
    help: [
      { text: '在 Home Assistant 的 configuration.yaml 加上這幾行，存檔後重新啟動。', code: yaml },
      { text: '打開你的個人頁面 → 安全性，在最下面建立一組「長期存取權杖」，馬上複製。' },
      { text: '沒有 https 網址的話，用 Home Assistant Cloud、Cloudflare Tunnel 或 Tailscale 取得一個。', link: { label: '遠端連線說明', url: 'https://www.home-assistant.io/docs/configuration/remote/' } }
    ]
  },
  corsHelp: { message: 'Home Assistant 還沒允許這個網頁', steps: ['在 configuration.yaml 加上下面幾行，再重新啟動 Home Assistant', '已經有 http: 這一段的話，把 cors_allowed_origins 加在裡面，不要寫兩個 http:'], copy: () => [{ id: 'yaml', name: 'configuration.yaml', text: yaml() }] },
  errors: { 401: { message: 'Home Assistant 不認得這組權杖', steps: ['到個人頁面 → 安全性，重新建立一組'] }, 404: { message: '這個網址不是 Home Assistant', steps: ['貼打開首頁的那個網址就好，不用加 /api'], code: 'url' } },
  tidy: (c) => ({ ...c, url: tidyUrl(c.url).replace(/\/(api|lovelace|config|profile)(\/.*)?$/, '/') }),
  test: async (conn) => { const { data } = await api(conn, 'config', { timeout: 20 }); if (!data?.version) throw fail('url', '這個網址不是 Home Assistant', { steps: ['貼打開首頁的那個網址就好'] }); return { who: data.location_name || 'Home Assistant', note: data.version }; },
  actions: [
    { id: 'get_states', name: '讀取裝置狀態', desc: '家裡的裝置現在怎麼樣', icon: 'house', level: 'read', fields: [{ id: 'kind', label: '哪一種', type: 'select', default: 'all', options: [{ v: 'all', label: '全部' }, ...Object.entries(KINDS).map(([v, label]) => ({ v, label }))] }, { id: 'query', label: '名稱包含', type: 'text', vars: true }, { id: 'limit', label: '最多幾個', type: 'number', default: 200, advanced: true }], outputs: OUT, run: states },
    { id: 'get_state', name: '讀取一個裝置', desc: '例如現在的溫度，可以拿來當條件', icon: 'thermometer', level: 'read', fields: [{ id: 'entity', label: '裝置代號', type: 'text', required: true, vars: true, placeholder: 'sensor.bedroom_temperature' }], outputs: [{ id: 'state', name: '狀態', type: 'text', sample: '26.5' }, { id: 'number', name: '數值', type: 'number', sample: 26.5 }, { id: 'text', name: '說明', type: 'text', sample: '臥室溫度：26.5 °C' }, { id: 'device', name: '裝置', type: 'json', sample: { id: 'sensor.bedroom_temperature', name: '臥室溫度' } }],
      run: async (conn, p, o) => { const d = deviceOf((await api(conn, 'states/' + entity(p.entity), { signal: o.signal, hints: { 404: { code: 'notfound', message: `沒有「${p.entity}」這個裝置`, steps: ['用「讀取裝置狀態」看有哪些代號'] } } })).data); return { state: d.state, number: d.number, text: `${d.name}：${d.says}`, device: d }; } },
    { id: 'turn', name: '開關裝置', desc: '開燈、關冷氣、拉窗簾、執行場景', icon: 'power', level: 'external', fields: [{ id: 'entity', label: '裝置代號', type: 'text', required: true, vars: true, placeholder: 'light.living_room', hint: '好幾個用逗號分開；場景寫 scene. 開頭的代號' }, { id: 'to', label: '做什麼', type: 'select', default: 'on', options: [{ v: 'on', label: '打開、執行' }, { v: 'off', label: '關掉' }, { v: 'toggle', label: '切換' }] }, { id: 'brightness', label: '亮度', type: 'number', vars: true, advanced: true, when: (p) => p.to !== 'off', placeholder: '1–100', hint: '只有燈用得到' }], outputs: OUT, preview: (p) => `會${NAMES[p.to || 'on']} ${p.entity}`, run: turn },
    { id: 'call_service', name: '呼叫服務', desc: '直接指定 Home Assistant 的服務與資料', icon: 'terminal', level: 'external', fields: [{ id: 'service', label: '服務', type: 'text', required: true, vars: true, placeholder: 'climate.set_temperature' }, { id: 'entity', label: '裝置代號', type: 'text', vars: true, placeholder: 'climate.bedroom' }, { id: 'data', label: '資料', type: 'json', vars: true, placeholder: '{ "temperature": 26 }' }], outputs: OUT, preview: (p) => `會呼叫 ${p.service}${p.entity ? `（${p.entity}）` : ''}${p.data ? `\n${typeof p.data === 'string' ? p.data : JSON.stringify(p.data)}` : ''}`,
      run: async (conn, p, o) => { if (!/^[a-z0-9_]+\.[a-z0-9_]+$/.test(p.service)) throw fail('bad', '服務的格式不對', { steps: ['格式像 light.turn_on'] }); let data = p.data; if (typeof data === 'string' && data.trim()) { try { data = JSON.parse(data); } catch { throw fail('bad', '資料不是正確的 JSON', { steps: ['格式像 { "temperature": 26 }'] }); } } const list = await callService(conn, p.service, { ...(data || {}), ...(p.entity ? { entity_id: entity(p.entity) } : {}) }, o); return { devices: list, count: list.length, text: text(list) || '已經送出' }; } }
  ]
});
