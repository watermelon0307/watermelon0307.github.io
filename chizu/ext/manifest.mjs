// 外掛的說明書（manifest）：檢查寫法、比版本。純函式，錯誤都用白話說是哪一欄、要怎麼改。
import { API, PART_KEYS, needsCode } from './kinds.mjs';
import { parsePerm } from './perms.mjs';

const ID = /^[a-z][a-z0-9-]{1,39}$/, PART_ID = /^[a-z][a-z0-9-]{0,39}$/, VERSION = /^\d{1,5}\.\d{1,5}\.\d{1,5}(?:-[0-9a-z.-]{1,20})?$/i, MAX_PARTS = 60;
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, max) : typeof v === 'number' ? String(v) : '');

// ---------- 版本 ----------
const nums = (v) => String(v).split('-')[0].split('.').map((n) => +n || 0);
/** a 比 b 新是正數；1.0.0-beta 比 1.0.0 舊 */
export function cmpVersion(a, b) {
  const x = nums(a), y = nums(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  const p = String(a).includes('-'), q = String(b).includes('-'); return p === q ? 0 : p ? -1 : 1;
}
/** 需要的版本寫法：'>=1.0.0'、'^1.2.0'、'1.0.0 - 1.9.9'、'*'；看不懂的寫法回 null */
export function fits(range = '*', version = API) {
  const r = String(range).trim(); if (!r || r === '*') return true;
  const span = /^(\d[\w.]*)\s+-\s+(\d[\w.]*)$/.exec(r); if (span) return cmpVersion(version, span[1]) >= 0 && cmpVersion(version, span[2]) <= 0;
  const tests = r.split(/\s+/).map((one) => /^(>=|>|<=|<|=|\^|~)?\s*v?(\d+(?:\.\d+){0,2})$/.exec(one)); if (tests.some((m) => !m)) return null;
  return tests.every(([, op = '=', v]) => { const c = cmpVersion(version, v); return op === '>=' ? c >= 0 : op === '>' ? c > 0 : op === '<=' ? c <= 0 : op === '<' ? c < 0 : op === '^' ? c >= 0 && nums(version)[0] === nums(v)[0] : op === '~' ? c >= 0 && nums(version)[0] === nums(v)[0] && nums(version)[1] === nums(v)[1] : c === 0; });
}

// ---------- 檢查 ----------
/** 讀說明書 → { ok, manifest, errors }。errors 是可以直接給人看的句子 */
export function readManifest(raw) {
  const errors = [], bad = (m) => { if (errors.length < 12) errors.push(m); };
  if (!isObj(raw)) return { ok: false, manifest: null, errors: ['說明書不是一組資料。它要是一個 { } 包起來的 JSON'] };
  const m = { id: text(raw.id, 60), name: text(raw.name, 40), version: text(raw.version, 40), author: text(raw.author, 60) || '沒有寫', desc: text(raw.desc, 300), icon: text(raw.icon, 40) || 'puzzle', chizu: text(raw.chizu, 40) || '*', main: raw.main === undefined ? 'main.js' : text(raw.main, 120), home: /^https:\/\//.test(raw.home || '') ? text(raw.home, 300) : '', license: text(raw.license, 60) };
  if (!ID.test(m.id)) bad(`id 要用小寫英文、數字和減號，2 到 40 個字，例如 my-widget${m.id ? `（現在是「${m.id}」）` : ''}`);
  if (!m.name) bad('缺少 name（給人看的名字）');
  if (!VERSION.test(m.version)) bad(`version 要像 1.0.0 這樣三段數字${m.version ? `（現在是「${m.version}」）` : ''}`);
  if (fits(m.chizu) === null) bad(`chizu（需要的版本）看不懂「${m.chizu}」，可以寫 >=1.0.0`);
  m.permissions = readPerms(raw.permissions, bad); m.config = readConfig(raw.config, bad); m.changelog = readLog(raw.changelog);
  for (const key of PART_KEYS) { const l = readParts(key, raw[key], bad); if (l.length) m[key] = l; }
  if (!PART_KEYS.some((k) => m[k])) bad('沒有寫這個外掛提供什麼（widgets、blocks、themes…至少要有一種）');
  for (const p of m.permissions) if (p.host?.startsWith('@') && !m.config.some((c) => c.id === p.host.slice(1) && c.type === 'url')) bad(`權限 ${p.id} 指的設定欄位不存在，config 裡要有一個 type 是 url 的「${p.host.slice(1)}」`);
  return { ok: !errors.length, manifest: m, errors };
}
function readPerms(list, bad) {
  if (list === undefined) return []; if (!Array.isArray(list)) { bad('permissions 要是一個清單'); return []; }
  const seen = new Set();
  return list.slice(0, 40).flatMap((x) => { const id = text(typeof x === 'string' ? x : x?.id, 120), p = parsePerm(id); if (!p) { bad(`沒有「${id || JSON.stringify(x)}」這種權限`); return []; } if (seen.has(p.id)) return []; seen.add(p.id); return [{ ...p, why: text(x?.why, 120) }]; });
}
const FIELD_TYPES = ['text', 'number', 'toggle', 'select', 'url', 'secret', 'date'];
function readConfig(list, bad) {
  if (list === undefined) return []; if (!Array.isArray(list)) { bad('config 要是一個清單'); return []; }
  return list.slice(0, 30).flatMap((f) => {
    const id = text(f?.id, 40); if (!/^[a-z][a-zA-Z0-9]{0,39}$/.test(id)) { bad(`設定欄位的 id「${id}」要用英文字母開頭`); return []; }
    const type = FIELD_TYPES.includes(f.type) ? f.type : 'text', options = Array.isArray(f.options) ? f.options.slice(0, 200).map((o) => (isObj(o) ? { v: o.v ?? o.value, label: text(o.label, 60) || String(o.v) } : { v: o, label: String(o) })) : [];
    if (type === 'select' && !options.length) { bad(`設定「${id}」是選單，要給 options`); return []; }
    return [{ id, type, label: text(f.label, 40) || id, hint: text(f.hint, 160), options, required: f.required === true, default: type === 'secret' ? undefined : f.default }];
  });
}
const readLog = (v) => (typeof v === 'string' ? [{ version: '', text: text(v, 600) }] : Array.isArray(v) ? v.slice(0, 30).filter(isObj).map((x) => ({ version: text(x.version, 40), date: text(x.date, 20), text: text(x.text, 600) })) : []);
const NEEDS_NAME = new Set(['skills', 'mcp', 'templates', 'flows']);                   // 這幾種的名稱可能寫在檔案裡（title），不強迫
function readParts(key, list, bad) {
  if (list === undefined) return []; if (!Array.isArray(list)) { bad(`${key} 要是一個清單`); return []; }
  if (list.length > MAX_PARTS) bad(`${key} 太多了，最多 ${MAX_PARTS} 個`);
  const seen = new Set();
  return list.slice(0, MAX_PARTS).flatMap((x, i) => {
    if (!isObj(x)) { bad(`${key} 第 ${i + 1} 項要是一組資料`); return []; }
    const id = text(x.id, 60) || (NEEDS_NAME.has(key) ? `${key.replace(/s$/, '')}-${i + 1}` : ''); if (!PART_ID.test(id)) { bad(`${key} 第 ${i + 1} 項的 id 要用小寫英文、數字和減號`); return []; }
    if (seen.has(id)) { bad(`${key} 有兩個一樣的 id：${id}`); return []; } seen.add(id);
    const name = text(x.name ?? x.title, 40); if (!name && !NEEDS_NAME.has(key)) { bad(`${key} 的「${id}」沒有名字（name）`); return []; }
    return [{ ...x, id, name: name || id, desc: text(x.desc, 200), icon: text(x.icon, 40) }];
  });
}
/** 能不能在這一版的芝芝用 → '' 或白話的原因 */
export const whyNot = (m) => (fits(m.chizu) ? '' : `需要芝芝外掛介面 ${m.chizu}，現在是 ${API}`);
export { needsCode };
