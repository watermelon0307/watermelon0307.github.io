// Secret Manager：金鑰、密碼、Token 只放這裡，用不能匯出的 AES-GCM 金鑰加密後存進 IndexedDB。
// 流程、設定、日誌、匯出檔只會出現名字（{{secret:名稱}}），送出請求的那一刻才換成真的值。
import { signal } from './lib.mjs';
import { db } from './db.mjs';
import { nowISO } from './time.mjs';

const K = 'secrets.v1', live = new Map();                                          // name → 明文（只在記憶體，用過的才有；給遮蔽日誌用）
export const secretsSig = signal(0);
const enc = new TextEncoder(), dec = new TextDecoder();
async function key() {
  let k = await db.kvGet('secrets.key');
  if (!k) { k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); await db.kvSet('secrets.key', k); }
  return k;
}
const read = async () => (await db.kvGet(K)) || {};
// 每次都是「讀整包、改一格、寫回去」：兩個步驟同時跑（或兩個分頁）會把對方剛存的金鑰蓋掉，所以要排隊
let line = Promise.resolve();
function change(fn) {
  const work = async () => { const all = await read(), out = await fn(all); await db.kvSet(K, all); return out; }, locks = globalThis.navigator?.locks;
  const mine = line.then(() => (locks ? locks.request('chizu.secrets', work) : work())); line = mine.catch(() => {}); return mine;
}
export const secrets = {
  // hosts：這個機密只能送去哪些主機（空的＝不限）；note：給自己看的說明
  async set(name, value, { hosts = [], note = '' } = {}) {
    name = String(name).trim(); if (!name || !value) throw new Error('名稱和內容都要填');
    const iv = crypto.getRandomValues(new Uint8Array(12)), box = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(), enc.encode(value));
    await change((all) => { all[name] = { iv, box, hosts, note, tail: value.length > 8 ? value.slice(-4) : '', at: nowISO(), usedAt: all[name]?.usedAt || null }; });
    live.set(name, value); secretsSig.value++;
  },
  // 只改可以送去哪裡、說明，不用重新輸入內容
  async edit(name, { hosts, note } = {}) { await change((all) => { const s = all[name]; if (!s) throw new Error(`找不到「${name}」`); if (hosts) s.hosts = hosts; if (note !== undefined) s.note = note; }); secretsSig.value++; },
  async list() { const all = await read(); return Object.entries(all).map(([name, s]) => ({ name, hosts: s.hosts, note: s.note, tail: s.tail, at: s.at, usedAt: s.usedAt })); },
  async has(name) { return !!(await read())[name]; },
  // 取用要說明給誰用；host 不在允許清單就拒絕
  async use(name, host) {
    const all = await read(), s = all[name]; if (!s) throw new Error(`還沒設定「${name}」這個金鑰`);
    if (host && s.hosts?.length && !s.hosts.some((h) => host === h || host.endsWith('.' + h))) throw new Error(`「${name}」沒有允許送到 ${host}`);
    const v = dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: s.iv }, await key(), s.box));
    live.set(name, v); await change((now) => { if (now[name]) now[name].usedAt = nowISO(); }); return v;
  },
  async remove(name) { await change((all) => { delete all[name]; }); live.delete(name); secretsSig.value++; },
  // 把字串裡的 {{secret:名稱}} 換成真的值（只在送出請求時呼叫）
  async fill(text, host) { let out = String(text); for (const m of new Set(out.match(/\{\{\s*secret:[^}]+\}\}/g) || [])) out = out.split(m).join(await secrets.use(m.replace(/^\{\{\s*secret:|\s*\}\}$/g, '').trim(), host)); return out; },
  // 日誌用：把已知的機密和看起來像金鑰的字串蓋掉
  redact(v) {
    if (v == null || typeof v === 'number' || typeof v === 'boolean') return v;
    if (typeof v === 'string') { let s = v; for (const x of live.values()) if (x.length > 5) s = s.split(x).join('••••'); return s.replace(/\b(sk|pk|ghp|gho|github_pat|xox[abp]|AIza|ya29|glpat|ntn|secret)[-_A-Za-z0-9.]{12,}/g, '$1••••').replace(/(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{12,}/gi, '$1 ••••'); }
    if (Array.isArray(v)) return v.map(secrets.redact);
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, /pass(word)?|token|secret|api[-_]?key|authorization|cookie/i.test(k) && typeof x === 'string' ? '••••' : secrets.redact(x)]));
  }
};
