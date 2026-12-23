// 和瀏覽器擴充功能說話、把擴充功能包成 zip。擴充的程式在 tools/chizu-clipper/。
import { settings } from '../../core/settings.mjs';

export const FILES = ['manifest.json', 'background.js', 'popup.html', 'popup.css', 'popup.js', 'grab.js', 'marker.js', 'crop.js', 'README.txt', 'icons/16.png', 'icons/32.png', 'icons/48.png', 'icons/128.png'];
const BACKUP = 'https://watermelon0307.github.io/tools/chizu-clipper/';
export const canTalk = () => !!globalThis.chrome?.runtime?.sendMessage;
const OK_ID = /^[a-p]{32}$/;
/** 問擴充功能一件事；沒裝、停用、太久沒回都算失敗 */
export function askExt(id, message, ms = 8000) {
  return new Promise((ok, no) => {
    if (!OK_ID.test(id || '') || !canTalk()) { no(new Error('這個瀏覽器連不到芝芝的擴充功能。')); return; } const t = setTimeout(() => no(new Error('擴充功能沒有回應。到瀏覽器的擴充功能頁面看看它有沒有打開。')), ms);
    try { chrome.runtime.sendMessage(id, message, (r) => { clearTimeout(t); const e = chrome.runtime.lastError; if (e || !r) no(new Error('連不到擴充功能。它可能停用了，或是給別的網址用的。')); else if (r.error) no(new Error(r.error)); else ok(r); }); } catch (e) { clearTimeout(t); no(e); }
  });
}
export const rememberExt = (id) => { if (OK_ID.test(id || '') && settings.peek('clipper.ext') !== id) settings.set('clipper.ext', id); };
export const knownExt = () => settings.get('clipper.ext', '');
/** 擴充功能裡等著收進來的「稍後讀」有幾頁；沒裝就是 0 */
export async function waitingCount() { const id = settings.peek('clipper.ext', ''); if (!id || !canTalk()) return 0; try { return (await askExt(id, { type: 'count' }, 2000)).count || 0; } catch { return 0; } }

/** 擴充功能的 zip。順便把它只認得的網址換成現在這個站，才不會裝了卻連不起來 */
export async function buildZip(home) {
  const { zip } = await import('../../fmt/zip.mjs'), here = new URL('../../../tools/chizu-clipper/', import.meta.url).href, out = {};
  const get = async (name) => { for (const base of [here, BACKUP]) { try { const r = await fetch(base + name); if (r.ok) return new Uint8Array(await r.arrayBuffer()); } catch { /* 換下一個地方拿 */ } } throw new Error('擴充功能的檔案沒有下載完整，檢查網路後再試一次。'); };
  await Promise.all(FILES.map(async (f) => { out['芝芝剪藏/' + f] = await get(f); })); const text = (f) => new TextDecoder().decode(out['芝芝剪藏/' + f]), base = home.replace(/#.*$/, ''), m = JSON.parse(text('manifest.json'));
  const at = new URL(base); m.externally_connectable = { matches: [`${at.protocol}//${at.hostname}/*`] }; out['芝芝剪藏/manifest.json'] = JSON.stringify(m, null, 2); out['芝芝剪藏/background.js'] = text('background.js').replace(/const HOME = '[^']*'/, `const HOME = '${base}'`);
  return zip(out);
}
