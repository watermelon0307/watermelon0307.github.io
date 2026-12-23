// 外掛目錄檔的讀法。純函式：只整理別人給的內容，不連網路。
import { PackError } from './pack.mjs';
import { KINDS } from './kinds.mjs';

/** 貼 GitHub 的檔案頁也可以，換成檔案本身的網址 */
export function tidyURL(text) {
  let u; try { u = new URL(String(text).trim()); } catch { throw new PackError('這不像網址，要用 https:// 開頭'); } if (u.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(u.hostname)) throw new PackError('只收 https 的網址，內容在路上才不會被改');
  const m = u.hostname === 'github.com' && /^\/([^/]+)\/([^/]+)\/(?:blob|raw)\/(.+)$/.exec(u.pathname); return m ? `https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}` : u.href;
}
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u202a-\u202e]/g, ' ').trim().slice(0, n);
export function readCatalog(raw, base) {
  let j = raw; if (typeof raw === 'string') { try { j = JSON.parse(raw); } catch { throw new PackError('這個網址打開的不是目錄檔（JSON）'); } } if (j?.chizu !== 'catalog' || !Array.isArray(j.items)) throw new PackError('這不是芝芝的外掛目錄。開頭要有 "chizu":"catalog" 和 items 清單');
  const known = new Set(KINDS.map((k) => k.id)), items = j.items.slice(0, 500).flatMap((x) => { let url; try { url = tidyURL(new URL(x.url, base).href); } catch { return []; } return /^[a-z][a-z0-9-]{1,39}$/.test(x.id || '') && x.name ? [{ id: x.id, name: text(x.name, 40), version: text(x.version, 20) || '0.0.0', desc: text(x.desc, 200), icon: /^[a-z][a-z0-9-]{0,40}$/.test(x.icon || '') ? x.icon : 'puzzle', author: text(x.author, 60), kinds: (Array.isArray(x.kinds) ? x.kinds : []).filter((k) => known.has(k)), url, sha256: /^[0-9a-f]{64}$/i.test(x.sha256 || '') ? x.sha256.toLowerCase() : null }] : []; });
  return { name: text(j.name, 60) || new URL(base).hostname, desc: text(j.desc, 200), items };
}
