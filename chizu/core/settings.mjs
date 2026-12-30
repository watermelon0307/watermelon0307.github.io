// 使用者設定依帳號分開。每個欄位獨立更新，其他分頁不能覆蓋本機尚未寫出的草稿。
import { signal, batch } from './lib.mjs';
const KEY = 'chizu.settings', sigs = new Map(), pending = new Set();
// 有獨立版本的資料（例如多段對話草稿）自行比較版本，避免拿整份清單互相覆寫。
const mergers = new Map();
export const mergeSetting = (key, merge) => { mergers.set(key, merge); };
const legacyBrief = 'today.brief';
const immediate = /^(?:ledger\.(?:veil|aiBooks)|ai\.(?:read|write|kinds|localOnly|providers|route)|voice\.(?:review|chatRead)|perm\.(?:tool|class|space)|modules\.off)$/;
function readDisk(fallback) {
  const raw = localStorage.getItem(KEY);
  if (raw == null) return Object.create(null);
  try {
    const value = JSON.parse(raw);
    if (value && !Array.isArray(value) && typeof value === 'object') return Object.assign(Object.create(null), value);
  } catch { /* 非 JSON 不可用來重設其他分頁的隱私選項 */ }
  if (fallback) return Object.assign(Object.create(null), fallback);
  throw Error('無法讀取設定');
}
let data, timer;
try { data = readDisk(); } catch { data = Object.create(null); }
const sig = k => {
  let s = sigs.get(k);
  if (!s) sigs.set(k, s = signal(data[k]));
  return s;
};

function put(k, value) {
  if (value === undefined) delete data[k];
  else data[k] = value;
  const s = sigs.get(k);
  if (s) s.value = value;
}
const same = (a,b) => a === b || JSON.stringify(a) === JSON.stringify(b);
function receive(next, previous) {
  delete next[legacyBrief];
  batch(() => {
    for (const k of new Set([...Object.keys(next), ...Object.keys(data)])) {
      if (same(data[k], next[k])) continue;
      const resolved = mergers.get(k)?.(next[k], previous?.[k], pending.has(k));
      if (resolved) {
        put(k, resolved.value);
        if (resolved.changed) { pending.add(k); save(); }
      } else if (!pending.has(k)) put(k, next[k]);
    }
  });
}
function refresh(event) {
  try {
    // 權限與一般偏好永遠從磁碟重讀。版本化清單還需比對每次通知，以免漏掉中間新增的草稿。
    const next = readDisk();
    let previous;
    if (mergers.size && event?.newValue) {
      const delivered = JSON.parse(event.newValue);
      previous = JSON.parse(event.oldValue || '{}');
      for (const k of mergers.keys()) {
        if (delivered && Object.hasOwn(delivered,k) && !same(delivered[k], previous?.[k])) next[k] = delivered[k];
      }
    }
    receive(next, previous);
  } catch { /* 保留本頁設定 */ }
}
function saveNow() {
  clearTimeout(timer);
  if (!pending.size) return;
  try {
    const latest = readDisk(data);
    for (const k of pending) {
      if (mergers.has(k) && !same(data[k],latest[k])) {
        const resolved = mergers.get(k)(latest[k], undefined, true);
        if (resolved) put(k, resolved.value);
      }
      if (data[k] === undefined) delete latest[k];
      else latest[k] = data[k];
    }
    delete latest[legacyBrief];
    localStorage.setItem(KEY, JSON.stringify(latest));
    // 封鎖儲存時有些瀏覽器會接受寫入卻不保留內容。這時繼續以本頁的設定為準。
    if (localStorage.getItem(KEY) == null) return;
    pending.clear();
    receive(latest);
  } catch (e) { console.warn('設定存不進去', e); }
}
const save = () => { clearTimeout(timer); timer = setTimeout(saveNow, 80); };
// 無法核對授權的舊簡報不寫回本機，也不從別頁或備份取回。
if (Object.hasOwn(data, legacyBrief)) {
  delete data[legacyBrief];
  pending.add(legacyBrief);
  save();
}
function update(key, value) {
  if (key === legacyBrief) return;
  if (typeof value === 'function') {
    let old = data[key];
    if (immediate.test(key) && !pending.has(key)) {
      try { old = readDisk()[key]; } catch { /* 仍可在本頁修改設定 */ }
    }
    value = value(old);
  }
  pending.add(key);
  put(key, value);
  return value;
}
export const settings = {
  get(key, def) { const v = sig(key).value; return v === undefined ? def : v; },
  peek(key, def) { return data[key] === undefined ? def : data[key]; },
  set(key, value) {
    const next = update(key, value);
    if (immediate.test(key)) saveNow();
    else save();
    return next;
  },
  use(key, def) { return [settings.get(key, def), (v) => settings.set(key, v)]; },
  toggle(key, def = false) { return settings.set(key, (v = def) => !v); },
  dump: () => ({ ...data }),
  load(obj) {
    batch(() => {
      for (const k of Object.keys(obj || {})) update(k, obj[k]);
      saveNow();
    });
  }
};
if (typeof addEventListener === 'function') {
  addEventListener('pagehide', saveNow);
  addEventListener('pageshow', e => { if (e.persisted) refresh(); });
  addEventListener('storage', e => { if (e.key === KEY || e.key === null) refresh(e); });
}
