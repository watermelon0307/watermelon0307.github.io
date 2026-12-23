// 把網站裡的每一件整理成版型要的樣子。media：附件 id → { src, small, w, h, image }（預覽是 blob:，匯出是檔案路徑）
import { titleOf } from '../../core/registry.mjs';
import { blobIdsIn } from '../../core/blobs.mjs';
import { blocksToHtml } from '../../fmt/html.mjs';
import { entryOf } from './data.mjs';
import { at, esc, paras, safe } from './design/kit.mjs';

const shown = (site) => site.items.filter((x) => !x.hide).map((x) => ({ x, e: entryOf(x) })).filter(({ x, e }) => e.ok && (x.type !== 'link' || safe(x.url)));   // 還沒填網址的連結先不出現
/** 這個網站會帶出去的附件 */
export function assetsOf(site) {
  const out = new Set(site.avatar ? [site.avatar] : []);
  for (const { x, e } of shown(site)) { if (e.coverId) out.add(e.coverId); for (const m of x.images || []) out.add(m.blob); if (e.note) blobIdsIn(e.note.blocks, out); }
  return [...out];
}
// 筆記的 HTML 要再清一次：頁面已經有大標題所以往下降一級；data-wiki 會寫出沒公開的筆記名稱，拿掉
function clean(html, media) {
  const bySrc = new Map([...media.values()].filter((m) => m.w).map((m) => [esc(at(m.src, '../')), m]));
  return html.replace(/ data-wiki="[^"]*"/g, '').replace(/<(\/?)h([1-5])(?=[\s>])/g, (_, s, n) => `<${s}h${+n + 1}`)
    .replace(/<img src="([^"]+)"/g, (all, src) => { const m = bySrc.get(src); return `${all}${m ? ` width="${m.w}" height="${m.h}"` : ''} loading="lazy" decoding="async"`; });
}
// 內文等真的要用到才排，幾百則的網站改一個字也不會卡
const lazy = (o, k, make) => Object.defineProperty(o, k, { enumerable: true, configurable: true, get() { const value = make(); Object.defineProperty(o, k, { value, enumerable: true }); return value; } });

export function resolve(site, media = new Map()) {
  const list = shown(site), slugOf = new Map(), key = (s) => String(s || '').trim().toLowerCase();
  for (const { x, e } of list) if (e.note) for (const name of [e.note.id, titleOf(e.note), ...(e.note.aliases || [])]) if (key(name)) slugOf.set(key(name), x.slug);
  const picture = (id, alt, caption) => { const m = id && media.get(id); return m?.image ? { ...m, id, alt: alt || '', caption: caption || '' } : null; };
  return list.map(({ x, e }) => {
    const out = { id: x.id, type: x.type, slug: x.slug, title: e.title, summary: e.summary, date: e.date, tags: e.tags, role: x.role || '', section: x.section || '', url: safe(x.url) };
    if (x.type === 'work') { out.images = (x.images || []).map((m) => picture(m.blob, m.alt || (x.images.length === 1 ? e.title : ''), m.caption)).filter(Boolean); out.cover = out.images[0] || null; out.text = x.text || ''; out.html = paras(x.text); }
    if (e.note) {
      out.cover = picture(e.coverId, e.title); out.images = e.note.cover && out.cover ? [out.cover] : []; out.text = e.text;
      lazy(out, 'body', () => { const to = new Set(), html = blocksToHtml(e.note, { title: false, asset: (id) => { const m = media.get(id); return m ? at(m.src, '../') : null; }, noteHref: (name) => { const s = slugOf.get(key(name)); if (s && s !== x.slug) to.add(s); return s ? s + '.html' : ''; } }); return { html: clean(html, media), to: [...to] }; });
      lazy(out, 'html', () => out.body.html); lazy(out, 'to', () => out.body.to);
    }
    return out;
  });
}
