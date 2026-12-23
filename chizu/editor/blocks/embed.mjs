// 嵌入網址：先顯示一張卡片，點了才連到那個網站；認得的網站改用它們官方的嵌入網址。
import { html, useState } from '../../core/lib.mjs';
import { Icon, Brand, Btn } from '../../core/ui/base.mjs';
import { prompt } from '../../core/ui/overlay.mjs';
import { cx } from '../../core/ui/hooks.mjs';
import { BRANDS } from '../../icons/brands.mjs';
import { defineBlock } from '../registry.mjs';
import { embedOf } from './sites.mjs';
import { Box, Tool, More, Fill, HeightGrip, webUrl, hostOf, copy } from './kit.mjs';

const LOGO = { maps: null, docs: 'google-drive', youtube: 'youtube', bilibili: 'bilibili', spotify: 'spotify', figma: 'figma' };
export const siteMark = (url) => { const id = LOGO[embedOf(url)?.site] || (/(^|\.)github\.com$/.test(hostOf(url)) ? 'github' : /(^|\.)notion\.(so|site)$/.test(hostOf(url)) ? 'notion' : ''); return id && BRANDS.has(id) ? html`<${Brand} id=${id} size=${20} />` : html`<${Icon} n=${embedOf(url)?.video ? 'video' : 'globe'} />`; };
const shortUrl = (url) => { try { const u = new URL(url), p = decodeURI(u.pathname + u.search).replace(/\/$/, ''); return u.hostname.replace(/^www\./, '') + p; } catch { return url; } };

export function WebCard({ url, title, onLoad, load = '載入' }) {
  const made = embedOf(url);
  return html`<div class="eb-web"><span class="eb-web-i">${siteMark(url)}</span><span class="eb-web-t"><b>${title || made?.name || hostOf(url)}</b><small>${shortUrl(url)}</small></span>
    ${onLoad && html`<${Btn} size="s" onClick=${onLoad}>${load}</${Btn}>`}<a class="eb-t" href=${url} target="_blank" rel="noopener noreferrer" title="在新分頁打開" aria-label="在新分頁打開"><${Icon} n="external-link" /></a></div>`;
}
// 自己網站的頁面不給 allow-same-origin，不然裡面的程式可以把沙箱拆掉
const SAFE = 'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation';
export function WebFrame({ src, title, frameRef, ...p }) {
  const own = new URL(src, location.href).origin === location.origin;
  return html`<iframe ref=${frameRef} src=${src} title=${title} sandbox=${own ? SAFE : SAFE + ' allow-same-origin'} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" ...${p} />`;
}
export const readUrl = (text) => webUrl(/<iframe[^>]+src=["']([^"']+)/i.exec(text)?.[1].replace(/&amp;/g, '&') || text);

function EmbedBlock({ block, update, api, readOnly, selected }) {
  const [open, setOpen] = useState(false), [live, setLive] = useState(null), { url } = block;
  if (!url) return readOnly ? null : html`<${Box} kind="embed" ...${{ selected, readOnly }}><${Fill} icon="link" title="嵌入網頁" ask url=${{ placeholder: '貼上網址或嵌入碼', onUrl: (t) => update({ url: readUrl(t) }, { label: '嵌入網頁' }) }} /></${Box}>`;
  let safe = ''; try { safe = webUrl(url); } catch { /* 不是 https：只留卡片 */ }
  const made = safe ? embedOf(safe) : null, h = live ?? (block.h && block.h !== 360 ? block.h : made?.h || block.h || 360), name = block.title || made?.name || hostOf(url);
  const more = () => [
    { label: '改名稱', icon: 'pencil', run: async () => { const title = await prompt({ title: '顯示的名稱', value: block.title || '', placeholder: hostOf(url) }); if (title !== null) update({ title: title.trim() }, { label: '改名稱' }); } },
    { label: '改網址', icon: 'link', run: async () => { const t = await prompt({ title: '網址', value: url, validate: (v) => { try { readUrl(v); return ''; } catch (e) { return e.message; } } }); if (t) update({ url: readUrl(t) }, { label: '改網址' }); } },
    { label: '複製網址', icon: 'copy', run: () => copy(url, '網址複製好了') }
  ];
  return html`<${Box} kind="embed" class=${cx(open && 'is-open')} ...${{ selected, readOnly }} tools=${html`${open && html`<${Tool} n="chevrons-down-up" label="收成卡片" onClick=${() => setOpen(false)} />`}<${More} items=${more} />`}>
    <${WebCard} url=${url} title=${name} load=${made?.video ? '播放' : '載入'} onLoad=${safe && !open ? () => setOpen(true) : null} />
    ${open && html`<div class="eb-frame" style=${made?.ratio ? { aspectRatio: String(made.ratio), maxHeight: '78vh' } : { height: h + 'px' }}><${WebFrame} src=${made?.src || safe} title=${name} /></div>
      ${!made && html`<p class="eb-tip">如果一直是空白，代表這個網站不讓別人嵌入，改用右上角在新分頁打開</p>`}
      ${!readOnly && !made?.ratio && html`<${HeightGrip} h=${h} min=${120} max=${2000} onLive=${setLive} onDone=${(v) => update({ h: v }, { label: '調整高度', merge: 'h' + block.id })} />`}`}</${Box}>`;
}
defineBlock({ type: 'embed', name: '嵌入網頁', group: 'media', icon: 'link', keywords: 'embed iframe youtube figma 網址 連結 地圖 spotify 書籤 bookmark', View: EmbedBlock, toText: (b) => [b.title, b.url].filter(Boolean).join(' ') });
