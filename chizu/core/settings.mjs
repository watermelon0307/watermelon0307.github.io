// 使用者設定：每個鍵一個 signal，存在 localStorage（餘溫的 yw-idn.js 會依帳號分開）。機密不放這裡，放 secrets.mjs。
import { signal } from './lib.mjs';
const KEY = 'chizu.settings', sigs = new Map();
let data = {};
try { data = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { data = {}; }
let t = 0;
const save = () => { clearTimeout(t); t = setTimeout(saveNow, 80); };
const saveNow = () => { clearTimeout(t); try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { console.warn('設定存不進去', e); } };
// 舊版自動產生的簡報只有日期，無法核對原本的授權。升級及還原備份時都不保留這份快取。
const legacyBrief = 'today.brief';
if (Object.hasOwn(data,legacyBrief)) {
  delete data[legacyBrief];
  save();
}
const sig = (k) => { let s = sigs.get(k); if (!s) sigs.set(k, s = signal(data[k])); return s; };

export const settings = {
  get(key, def) { const v = sig(key).value; return v === undefined ? def : v; },
  peek(key, def) { return data[key] === undefined ? def : data[key]; },
  set(key, value) { if (key === legacyBrief) return; if (typeof value === 'function') value = value(data[key]); if (value === undefined) delete data[key]; else data[key] = value; sig(key).value = value; save(); return value; },
  use(key, def) { return [settings.get(key, def), (v) => settings.set(key, v)]; },
  toggle(key, def = false) { return settings.set(key, !settings.peek(key, def)); },
  dump: () => ({ ...data }),
  load(obj) { for (const k of Object.keys(obj || {})) settings.set(k, obj[k]); saveNow(); }
};
if (typeof addEventListener === 'function') {
  addEventListener('pagehide', saveNow);
  addEventListener('storage', (e) => { if (e.key !== KEY || !e.newValue) return; try { const n = JSON.parse(e.newValue); delete n[legacyBrief]; for (const k of new Set([...Object.keys(n), ...Object.keys(data)])) if (JSON.stringify(n[k]) !== JSON.stringify(data[k])) { data[k] = n[k]; sig(k).value = n[k]; } } catch { /* 別的分頁寫壞就不理 */ } });
}
