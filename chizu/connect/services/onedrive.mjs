// OneDrive：用自己的應用程式識別碼登入（PKCE），只碰「應用程式」裡芝芝自己的資料夾。
import { defineService } from '../registry.mjs';
import { accessToken } from '../oauth.mjs';
import { toBlob, cleanPath, joinPath, encodePath, request } from '../http.mjs';
import { fileActions, sizeText } from '../filein.mjs';
import { fail } from '../errors.mjs';

const API = 'https://graph.microsoft.com/v1.0', BIG = 4 * 1024 * 1024, STEP = 320 * 1024 * 20;      // 分段大小一定要是 320 KB 的倍數
async function graph(conn, path, { headers = {}, ...o } = {}) { const url = API + path; return conn.fetch(url, { ...o, headers: { ...headers, Authorization: `Bearer ${await accessToken(conn, url)}` } }); }
const item = (conn, path, more = '') => { const p = encodePath(joinPath(conn.config.folder, path)); return p ? `/me/drive/special/approot:/${p}${more ? ':' + more : ''}` : `/me/drive/special/approot${more}`; };
const files = {
  tryWrite: true,
  async list(conn, path, { signal } = {}) {
    const out = []; let r = await graph(conn, item(conn, path, '/children'), { signal, query: { $top: 200, $select: 'id,name,size,folder,file,lastModifiedDateTime,eTag' }, accept: path ? [] : [404] });
    for (; ;) { out.push(...(r.data?.value || [])); const next = r.data?.['@odata.nextLink']; if (!next) break; r = await graph(conn, next.slice(API.length), { signal }); }
    return out.map((f) => ({ name: f.name, path: path ? `${path}/${f.name}` : f.name, dir: !!f.folder, size: f.size || 0, at: f.lastModifiedDateTime || null, etag: f.eTag || null }));
  },
  // 直接下載會被轉址到另一台主機，瀏覽器不准帶著授權跟過去；先拿一次性的下載網址再抓
  async get(conn, path, { as, signal, onProgress }) {
    const url = (await graph(conn, item(conn, path), { signal })).data?.['@microsoft.graph.downloadUrl']; if (!url) throw fail('notfound', `OneDrive 裡沒有「${path}」`, { steps: ['可能被移走或改名了'] });
    return (await request(url, { as, signal, onProgress, name: 'OneDrive', timeout: 60 })).data;
  },
  async put(conn, path, data, { type, ifMatch, overwrite = true, signal, onProgress } = {}) {
    const blob = toBlob(data, type), rule = overwrite ? 'replace' : 'fail', headers = ifMatch ? { 'If-Match': ifMatch } : {};
    const f = blob.size > BIG ? await session(conn, path, blob, { rule, headers, signal, onProgress }) : (await graph(conn, item(conn, path, '/content'), { method: 'PUT', query: { '@microsoft.graph.conflictBehavior': rule }, body: blob, headers: { ...headers, 'Content-Type': blob.type || 'application/octet-stream' }, signal, timeout: 60 })).data;
    return { path, etag: f?.eTag || null, size: blob.size };
  },
  remove: async (conn, path, { signal } = {}) => { await graph(conn, item(conn, path), { method: 'DELETE', as: 'none', signal, accept: [404] }); },
  async mkdir(conn, path, { signal } = {}) { const parts = cleanPath(path).split('/').filter(Boolean); for (let i = 0; i < parts.length; i++) await graph(conn, item(conn, parts.slice(0, i).join('/'), '/children'), { method: 'POST', signal, accept: [409], json: { name: parts[i], folder: {}, '@microsoft.graph.conflictBehavior': 'fail' } }); }
};
async function session(conn, path, blob, { rule, headers, signal, onProgress }) {
  const { data } = await graph(conn, item(conn, path, '/createUploadSession'), { method: 'POST', headers, signal, json: { item: { '@microsoft.graph.conflictBehavior': rule } } });
  for (let at = 0; ;) {                                                            // 上傳網址自己就是通行證，不能再帶授權標頭
    const end = Math.min(at + STEP, blob.size), r = await request(data.uploadUrl, { method: 'PUT', body: blob.slice(at, end), headers: { 'Content-Range': `bytes ${at}-${end - 1}/${blob.size}` }, name: 'OneDrive', signal, timeout: 60 });
    onProgress?.(end / blob.size); if (end >= blob.size) return r.data; at = end;
  }
}
export default defineService({
  id: 'onedrive', name: 'OneDrive', icon: 'cloud', group: 'files', desc: '備份到 OneDrive 的應用程式資料夾', keywords: 'microsoft 微軟 備份 雲端',
  hosts: ['graph.microsoft.com', 'login.microsoftonline.com'], how: 'direct', cors: 'ok', prep: '要先在 Microsoft 登錄一個應用程式', why: 'Microsoft 允許網頁直接連，但要用你自己登錄的應用程式，大約十分鐘。Microsoft 給網頁的登入一次只有 24 小時，所以每天第一次用時要再按一下「重新授權」。',
  auth: {
    type: 'oauth', oauth: { provider: 'microsoft', scopes: () => ['User.Read', 'Files.ReadWrite.AppFolder', 'offline_access'] },
    fields: [{ id: 'clientId', label: '應用程式（用戶端）識別碼', type: 'text', required: true, placeholder: '00000000-0000-…' }, { id: 'folder', label: '子資料夾', type: 'text', placeholder: '不填就是應用程式資料夾', advanced: true }],
    help: [
      { text: '在 Microsoft Entra 新增應用程式註冊，帳戶類型選「任何組織目錄和個人 Microsoft 帳戶」。', link: { label: '新增註冊', url: 'https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/CreateApplicationBlade' } },
      { text: '重新導向 URI 的平台一定要選「單頁應用程式（SPA）」，再貼上這個網址。', copy: 'redirect' },
      { text: '建立後，複製「應用程式（用戶端）識別碼」貼到下面。不用建立用戶端密碼。' }
    ]
  },
  errors: { 401: { message: 'OneDrive 的授權過期了', steps: ['按「重新授權」再登入一次'], code: 'expired' }, 507: { message: 'OneDrive 的空間滿了', steps: ['清出空間再試'], code: 'quota' } },
  tidy: (c) => ({ ...c, clientId: String(c.clientId || '').trim(), folder: cleanPath(c.folder) }),
  test: async (conn) => { const { data: me } = await graph(conn, '/me', { timeout: 20 }), root = await graph(conn, '/me/drive/special/approot', { accept: [404] }), q = (await graph(conn, '/me/drive', { query: { $select: 'quota' } }).catch(() => ({ data: null }))).data?.quota; conn.set({ account: me.userPrincipalName || me.mail }); return { who: me.mail || me.userPrincipalName || '', note: q?.remaining ? `還有 ${sizeText(q.remaining)}` : root.data?.name || '' }; },
  files, actions: fileActions(files)
});
