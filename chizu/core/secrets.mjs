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
// 把已核對的憑證與所屬的連線一起換掉。明文不會進入其他設定。
export async function commitSecrets(changes, entries = [], check = () => {}) {
  const prepared = [];
  for (const {name, value, hosts = [], note = ''} of changes) {
    if (!name || (!value && value !== null)) throw new Error('名稱和內容都要填');
    if (value === null) { prepared.push([name, null]); continue; }
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const box = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(), enc.encode(value));
    prepared.push([name, {iv, box, hosts, note, tail: value.length > 8 ? value.slice(-4) : '', at: nowISO()}]);
  }
  const rows = [...entries];
  if (prepared.length) {
    const all = {...await read()};
    for (const [name, cell] of prepared) {
      if (!cell) delete all[name];
      else all[name] = {...cell, usedAt: all[name]?.usedAt || null};
    }
    rows.push([K, all]);
  }
  check();
  await db.kvBatch(rows);
  for (const {name, value} of changes) if (value === null) live.delete(name); else live.set(name, value);
  if (prepared.length) secretsSig.value++;
}
export const secrets = {
  // hosts：這個機密只能送去哪些主機（空的＝不限）；note：給自己看的說明
  async set(name, value, { hosts = [], note = '' } = {}) {
    if (!value) throw new Error('名稱和內容都要填');
    await commitSecrets([{name: String(name).trim(), value, hosts, note}]);
  },
  // 只改可以送去哪裡、說明，不用重新輸入內容
  async edit(name, { hosts, note } = {}) { const all = await read(), s = all[name]; if (!s) throw new Error(`找不到「${name}」`); if (hosts) s.hosts = hosts; if (note !== undefined) s.note = note; await db.kvSet(K, all); secretsSig.value++; },
  async list() { const all = await read(); return Object.entries(all).map(([name, s]) => ({ name, hosts: s.hosts, note: s.note, tail: s.tail, at: s.at, usedAt: s.usedAt })); },
  async has(name) { return !!(await read())[name]; },
  // 取用要說明給誰用；host 不在允許清單就拒絕
  async use(name, host) {
    const all = await read(), s = all[name]; if (!s) throw new Error(`還沒設定「${name}」這個金鑰`);
    if (host && s.hosts?.length && !s.hosts.some((h) => host === h || host.endsWith('.' + h))) throw new Error(`「${name}」沒有允許送到 ${host}`);
    const v = dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: s.iv }, await key(), s.box));
    s.usedAt = nowISO(); await db.kvSet(K, all); live.set(name, v); return v;
  },
  async remove(name) { const all = await read(); delete all[name]; await db.kvSet(K, all); live.delete(name); secretsSig.value++; },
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

// 僅供短暫的單次匯入。明文只留在閉包，不進入金鑰清單、資料庫或跨分頁的快取。
export function oneTimeBearer(host,value,signal,until) {
  if(signal.aborted||!Number.isFinite(until)||!value||/[\r\n]/.test(value))throw Error('授權無法使用。');
  const clear=()=>{value='';clearTimeout(timer);signal.removeEventListener('abort',clear);};
  const timer=setTimeout(clear,Math.max(0,until-Date.now()));
  signal.addEventListener('abort',clear,{once:true});
  return url=>{
    if(!value||Date.now()>=until||url.protocol!=='https:'||url.host!==host||url.username||url.password)
      throw Error('這次授權已結束或讀取網址不符。');
    return 'Bearer '+value;
  };
}
