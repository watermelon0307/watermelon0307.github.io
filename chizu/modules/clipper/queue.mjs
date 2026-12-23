// 擴充功能裡等著的「稍後讀」：收進來之後才請它清掉，中途出錯就不會不見。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { askExt } from './ext.mjs';
import { fromHtml } from './take.mjs';
import { addClip, addTabset, findClip, refreshClip, hasText } from './data.mjs';
import { cleanUrl } from './url.mjs';

export async function takeQueue() {
  const id = settings.peek('clipper.ext', ''), { items } = await askExt(id, { type: 'queue' }, 20000), ready = [];
  for (const x of items || []) { if (x.tabs) { const urls = x.tabs.map((t) => ({ url: cleanUrl(t.url), title: String(t.title || '') })).filter((t) => t.url); if (urls.length) ready.push({ urls, title: String(x.title || '') }); continue; } const url = cleanUrl(x.url), had = url && findClip(url); if (!url || (had && (hasText(had) || !x.html))) continue; let data = { url, title: String(x.title || ''), via: 'extension' }; if (x.html) { try { const r = await fromHtml(x.html, url, { via: 'extension' }); if (r.blocks.length) data = { ...r, title: r.title || data.title }; } catch (e) { console.warn('有一頁的內容整理不出來，先留網址', e); } } ready.push({ ...data, into: had?.id }); }
  store.tx('收進擴充功能裡的頁面', () => ready.forEach((d) => (d.urls ? addTabset(d) : d.into ? refreshClip(d.into, d) : addClip(d)))); await askExt(id, { type: 'clear', ids: (items || []).map((x) => x.id) }); return ready.length;
}
