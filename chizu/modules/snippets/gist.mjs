// 和 GitHub Gist 往來。公開的 Gist 貼網址就讀得到；列出自己的、放上去，用「連接」裡的 GitHub 權杖。
import { connectionsFor, requestWith, request, fail } from '../../connect/index.mjs';
import { langFor, parseCmds, bodyOf } from './data.mjs';
import { fileName } from './make.mjs';
const API = 'https://api.github.com/gists';
export const hub = () => connectionsFor({ service: 'github' })[0] || null;
/** 網址或編號 → 編號 */
export const gistId = (t) => /gist\.github(?:usercontent)?\.com\/(?:[\w-]+\/)?([0-9a-f]{20,40})/i.exec(t || '')?.[1] || /^[0-9a-f]{20,40}$/i.exec(String(t || '').trim())?.[0] || '';
const noPower = (e) => { if ((e.status === 403 || e.status === 404) && e.code !== 'rate') return fail('forbidden', '這組 GitHub 權杖不能存取 Gist', { status: e.status, steps: ['到 GitHub 的權杖設定，把帳號權限裡的 Gists 開成讀取和寫入', '改好後不用重新連接，再試一次就好'] }); return e; };
const mine = (id, o) => requestWith(id, { headers: { Accept: 'application/vnd.github+json' }, ...o }).then((r) => r.data, (e) => { throw noPower(e); });

async function whole(g) { for (const f of Object.values(g.files || {})) if (f && f.truncated && f.raw_url) f.content = (await request(f.raw_url, { as: 'text', name: 'GitHub' })).data; return g; }                                                                                    // 大檔只給前面一段，要另外拿
export async function readGist(ref) {
  const id = gistId(ref), c = hub(); if (!id) throw fail('url', '這不是 Gist 的網址', { steps: ['網址長得像 gist.github.com/名稱/一串英數字'] });
  if (c) try { return await whole(await mine(c.id, { url: `${API}/${id}` })); } catch (e) { if (!['forbidden', 'denied', 'auth'].includes(e.code)) throw e; }   // 權杖不能讀 Gist，公開的還是可以直接讀
  return whole((await request(`${API}/${id}`, { name: 'GitHub', headers: { Accept: 'application/vnd.github+json' }, hints: { 404: { message: '找不到這份 Gist', steps: ['檢查網址', '不公開的也要有完整網址才讀得到'] }, 403: { message: 'GitHub 說太頻繁了', steps: ['沒有登入時一小時只能讀 60 次，接上 GitHub 就不會被擋'] } } })).data);
}
export const myGists = async () => { const c = hub(); return c ? mine(c.id, { url: API, query: { per_page: 60 } }) : []; };
/** 一份 Gist 裡每個檔案變成一份片段（還沒存） */
export function fromGist(g) {
  const files = Object.values(g.files || {}).filter((f) => f && typeof f.content === 'string'), desc = (g.description || '').trim();
  return files.map((f) => { const lang = langFor(f.content, f.filename), base = f.filename.replace(/\.[^.]+$/, ''), rows = lang === 'bash' && !/^#!/.test(f.content) ? parseCmds(f.content) : [], kit = rows.filter((r) => r.say).length > 1; return { title: files.length === 1 && desc && [...desc].length <= 40 ? desc : kit ? base : f.filename, note: files.length === 1 && [...desc].length <= 40 ? '' : desc, lang, ...(kit ? { type: 'set', cmds: rows } : { code: f.content.replace(/\r\n/g, '\n').replace(/\s+$/, '') }), gist: { id: g.id, file: f.filename, url: g.html_url, open: !!g.public } }; });
}
/** 放上去。放過的就更新同一份；回傳要記在片段上的 gist */
export async function sendGist(s, { file, open = false, code } = {}) {
  const c = hub(); if (!c) throw fail('setup', '還沒接上 GitHub'); const name = (file || fileName(s)).trim() || 'code.txt', old = s.gist?.id ? s.gist : null, content = (code ?? bodyOf(s)) || ' ', files = { [name]: { content } }; if (old?.file && old.file !== name) files[old.file] = null;
  const post = () => mine(c.id, { url: API, method: 'POST', json: { description: s.title, public: !!open, files } });
  const g = old ? await requestWith(c.id, { url: `${API}/${old.id}`, method: 'PATCH', headers: { Accept: 'application/vnd.github+json' }, json: { description: s.title, files } }).then((r) => r.data, (e) => { if (e.status === 404) return post(); throw noPower(e); }) : await post();   // 在網站上刪掉了就重新放一份
  return { id: g.id, file: name, url: g.html_url, open: !!g.public };
}
