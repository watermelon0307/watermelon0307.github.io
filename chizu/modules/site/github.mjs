// 放到使用者自己的 GitHub。登入與金鑰都在 connect 裡，這裡只決定要放什麼、放去哪
import { connection, connectionsFor, filesOf, requestWith } from '../../connect/index.mjs';
import { store } from '../../core/store.mjs';
import { nowISO } from '../../core/time.mjs';

const API = 'https://api.github.com', trim = (s) => String(s || '').replace(/^\/+|\/+$/g, '');
export const repoLinks = () => connectionsFor({ service: 'github', can: 'files' });
export const repoOf = (c) => String(c?.config?.repo || '').trim().replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/\.git$/, '').split('/').slice(0, 2).join('/');
const ask = (id, path, o) => requestWith(id, { url: API + path, headers: { Accept: 'application/vnd.github+json' }, ...o });
/** GitHub Pages 只能從根目錄或 /docs 開始，網址要扣掉那一段 */
export function urlFor(repo, folder, page) {
  const [owner, name] = repo.split('/'), src = page?.source?.path || (/^docs(\/|$)/.test(folder) ? '/docs' : '/'), root = page?.html_url || `https://${owner.toLowerCase()}.github.io/${name.toLowerCase() === owner.toLowerCase() + '.github.io' ? '' : name + '/'}`;
  const rest = src === '/docs' ? trim(folder.replace(/^docs/, '')) : folder; return root.replace(/\/*$/, '/') + (rest ? rest + '/' : '');
}
/** 放之前先看看那邊：是不是公開的、Pages 開了沒、會不會蓋到別的東西 */
export async function lookAt(connId, site) {
  const c = connection(connId), repo = repoOf(c), folder = trim(c?.config?.folder); if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('這個連線還沒有選儲存庫，到「連線」裡填上帳號/儲存庫');
  const r = (await ask(connId, `/repos/${repo}`)).data, branch = c.config.branch || r.default_branch || 'main', p = r.has_pages && (await ask(connId, `/repos/${repo}/pages`, { accept: [404, 403] })), page = p?.status === 200 ? p.data : null;
  const there = await filesOf(connId).list('').catch(() => []), mine = site.published?.connId === connId && site.published.repo === repo && site.published.folder === folder;
  return { connId, repo, folder, branch, open: !r.private, pages: !!page, url: urlFor(repo, folder, page), taken: !mine && there.some((f) => f.name === 'index.html'), old: mine ? site.published.files || [] : [] };
}
export async function push(site, place, built, { onProgress, signal } = {}) {
  const files = [...built.files].map(([path, data]) => ({ path, data })), remove = place.old.filter((p) => !built.files.has(p));
  const r = await filesOf(place.connId).putMany(files, { message: `更新網站：${site.title}`, remove, onProgress, signal });
  store.update(site.id, { connId: place.connId, baseUrl: site.baseUrl || place.url, published: { at: nowISO(), url: site.baseUrl || place.url, connId: place.connId, repo: place.repo, folder: place.folder, files: files.map((f) => f.path), commit: r.commit || null } }, { undo: false });
  return r;
}
/** 打開 GitHub Pages。權限不夠時 GitHub 會拒絕，畫面改教人自己開 */
export const openPages = (place) => ask(place.connId, `/repos/${place.repo}/pages`, { method: 'POST', json: { source: { branch: place.branch, path: /^docs(\/|$)/.test(place.folder) ? '/docs' : '/' } }, accept: [409] });
