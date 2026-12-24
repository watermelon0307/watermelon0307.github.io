// 畫面用繁體還是簡體。轉換沿用餘溫的 yw-hans.js：只換畫面上的字，存起來的內容不動；正在編輯的地方照原樣，才不會改到你寫的東西。
import { settings } from './settings.mjs';
import { loadScript } from './ui/hooks.mjs';

const SRC = new URL('../../yw-hans.js', import.meta.url).href;
// auto：先看餘溫選了什麼語言，沒選過就看裝置的語言
export function wantsHans(v = settings.peek('lang', 'auto')) {
  if (v !== 'auto') return v === 'hans';
  let saved = ''; try { saved = localStorage.getItem('warmth.lang') || ''; } catch { /* 讀不到就看裝置 */ }
  for (const c of [saved, ...(navigator.languages || [navigator.language])]) { if (/^zh(?:[-_]?(?:hans|cn|sg)|$)/i.test(c)) return true; if (/^(?:zh[-_]?(?:hant|tw|hk|mo)|ja|ko|en)/i.test(c)) return false; }
  return false;
}
export async function applyLang() {
  const hans = wantsHans(), d = document.documentElement;
  window.WarmthI18n ||= { lang: () => (wantsHans() ? 'zh-Hans' : 'zh-Hant') };       // yw-hans.js 用它問現在是哪一種
  d.lang = hans ? 'zh-Hans' : 'zh-Hant-TW';
  if (hans && !window.YWHans) await loadScript(SRC); else document.dispatchEvent(new CustomEvent('warmth:lang'));
}
if (typeof addEventListener === 'function') addEventListener('storage', (e) => { if (e.key === 'warmth.lang' && settings.peek('lang', 'auto') === 'auto') applyLang(); });   // 在餘溫改語言，這裡跟著換（Node 的測試也會載到這個檔，那裡沒有視窗可以聽）
export const setLang = (v) => { settings.set('lang', v === 'auto' ? undefined : v); return applyLang(); };
