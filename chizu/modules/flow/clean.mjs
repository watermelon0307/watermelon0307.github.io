// 分享之前的清理：金鑰拿掉、連線換成占位、只有你這裡才有的東西（資料夾、專案…）清空，再找出看起來像私人資訊的字給你看。
import { toJSON } from '../../flow/model.mjs';
import { nodeType, triggerType, resolveFields } from '../../flow/registry.mjs';

const OWN = { object: '你的內容', collection: '資料庫', folder: '資料夾', project: '專案', file: '檔案', flow: '另一條流程' };
const KEYLIKE = /^(authorization|proxy-authorization|cookie|x-?api-?key|api-?key|access-?token|token|secret|password|passwd|pwd)$/i;
const SECRET = [/\b(sk|pk|rk)[-_](?:[a-z]+[-_])?[A-Za-z0-9]{16,}/g, /\bgh[pousr]_[A-Za-z0-9]{20,}/g, /\bgithub_pat_[A-Za-z0-9_]{20,}/g, /\bxox[baprs]-[A-Za-z0-9-]{10,}/g, /\bAKIA[0-9A-Z]{16}\b/g, /\bAIza[0-9A-Za-z_-]{30,}/g, /\bBearer\s+[A-Za-z0-9._~+/-]{12,}=*/gi, /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, /\b\d{8,10}:AA[A-Za-z0-9_-]{30,}/g];
const URLKEY = /([?&](?:key|token|secret|api_?key|access_token|auth|sig|signature|password)=)[^&\s"'{}]+/gi;
const PRIVATE = [
  { kind: 'mail', name: '電子郵件', re: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g }, { kind: 'phone', name: '電話', re: /(?:\+?886[-\s]?|0)9\d{2}[-\s]?\d{3}[-\s]?\d{3}\b|\b1[3-9]\d{9}\b|\+\d{1,3}[-\s]?\d{2,4}[-\s]?\d{3,4}[-\s]?\d{3,4}\b/g },
  { kind: 'home', name: '內部網址', re: /https?:\/\/(?:localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+|[\w-]+\.local)(?::\d+)?[^\s"'<>]*/gi }
];
const scrub = (s) => { let n = 0; let out = s; for (const re of SECRET) out = out.replace(re, () => { n++; return ''; }); out = out.replace(URLKEY, (_, k) => { n++; return k; }); return [out, n]; };
// 走過每一個字串：fn(字串, 路徑) 回傳新的值
const walk = (v, fn, path = []) => (typeof v === 'string' ? fn(v, path) : Array.isArray(v) ? v.map((x, i) => walk(x, fn, [...path, i])) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, fn, [...path, k])])) : v);

/**
 * cleanFlow(flow, { hide: ['要換掉的字'] }) → { json, removed:[{ where, what, why:'key'|'conn'|'own' }], found:[{ where, kind, name, text }] }
 * 原本的流程不會被改動；json 可以直接交給 fromJSON
 */
export function cleanFlow(flow, { hide = [] } = {}) {
  const json = toJSON(flow), removed = [], found = new Map(), seen = (where) => (what, why) => removed.push({ where, what, why });
  const tidy = (params, def, where) => {
    const note = seen(where); if (!params) return params;
    const fields = def ? resolveFields(def, params) : []; let out = { ...params };
    for (const f of fields) {
      const v = out[f.id]; if (v == null || v === '') continue;
      if (f.type === 'secret') { delete out[f.id]; note(f.label, 'key'); } else if (f.type === 'connection' && !/\{\{/.test(String(v))) { delete out[f.id]; note(f.label, 'conn'); } else if (OWN[f.type] && !/\{\{/.test(String(v))) { delete out[f.id]; note(f.label || OWN[f.type], 'own'); }
    }
    out = Object.fromEntries(Object.entries(out).map(([k, v]) => { if (v && typeof v === 'object' && !Array.isArray(v)) return [k, Object.fromEntries(Object.entries(v).map(([h, x]) => { if (KEYLIKE.test(h) && typeof x === 'string' && x && !/^\{\{[^}]+\}\}$/.test(x)) { note(h, 'key'); return [h, '']; } return [h, x]; }))]; return [k, v]; }));
    return walk(out, (s, path) => { const [t, n] = scrub(s); if (n) note(path[0], 'key'); return t; });
  };
  json.nodes = json.nodes.map((n) => { const def = nodeType(n.type), where = flow.nodes.find((x) => x.id === n.id)?.name || n.id, params = tidy(n.params, def, where); return params && Object.keys(params).length ? { ...n, params } : (({ params: _, ...rest }) => rest)(n); });
  const { type, guard, x, y, ...rest } = json.trigger; json.trigger = { type, ...tidy(rest, triggerType(type), '觸發'), ...(guard && { guard }), ...(x != null && { x, y }) };
  if (json.variables) json.variables = json.variables.map((v) => { const [value, n] = typeof v.value === 'string' ? scrub(v.value) : [v.value, 0]; if (n || KEYLIKE.test(v.name)) { seen('變數')(v.name, 'key'); return { ...v, value: '' }; } return v; });
  const { errorFlowId, ...clean } = json;
  const out = walk(clean, (s, path) => { let t = s; for (const h of hide) t = t.split(h).join('（自己填）'); for (const p of PRIVATE) for (const m of t.matchAll(p.re)) if (!found.has(m[0])) found.set(m[0], { where: whereOf(flow, clean, path), kind: p.kind, name: p.name, text: m[0] }); return t; });
  return { json: out, removed, found: [...found.values()] };
}
const whereOf = (flow, json, path) => (path[0] === 'nodes' ? flow.nodes.find((n) => n.id === json.nodes[path[1]]?.id)?.name || '步驟' : path[0] === 'trigger' ? '觸發' : path[0] === 'description' ? '說明' : path[0] === 'name' ? '名稱' : path[0] === 'notes' ? '便利貼' : path[0] === 'variables' ? '變數' : '流程');
export const WHY = { key: '金鑰', conn: '連線', own: '只有你這裡有的資料' };
