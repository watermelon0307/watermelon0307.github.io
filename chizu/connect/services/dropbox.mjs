// Dropbox：用自己的 App key 登入（PKCE），只碰「應用程式/芝芝」這個資料夾。
import { defineService } from '../registry.mjs';
import { accessToken } from '../oauth.mjs';
import { toBlob, cleanPath, joinPath, PART } from '../http.mjs';
import { fileActions, sizeText } from '../filein.mjs';
import { fail } from '../errors.mjs';

const RPC = 'https://api.dropboxapi.com/2/', DATA = 'https://content.dropboxapi.com/2/', BIG = 100 * 1024 * 1024;
const at = (conn, path) => { const p = joinPath(conn.config.folder, path); return p ? '/' + p : ''; };
// 標頭只能放英數：中文檔名要寫成 \uXXXX
const argOf = (o) => JSON.stringify(o).replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
const auth = async (conn, url) => ({ Authorization: `Bearer ${await accessToken(conn, url)}` });
async function rpc(conn, name, json = null, o = {}) { const url = RPC + name; return conn.fetch(url, { method: 'POST', body: JSON.stringify(json), headers: { ...(await auth(conn, url)), 'Content-Type': 'application/json' }, ...o }); }
async function content(conn, name, arg, o = {}) { const url = DATA + name; return conn.fetch(url, { method: 'POST', headers: { ...(await auth(conn, url)), 'Dropbox-API-Arg': argOf(arg), ...(o.body ? { 'Content-Type': 'application/octet-stream' } : {}) }, timeout: 60, ...o }); }
const missing = (e) => /not_found/.test(e.detail || '');
const files = {
  tryWrite: true,
  async list(conn, path, { signal } = {}) {
    const out = []; let r; try { r = (await rpc(conn, 'files/list_folder', { path: at(conn, path), limit: 2000 }, { signal })).data; } catch (e) { if (missing(e) && !path) return []; throw e; }
    for (;;) { out.push(...r.entries); if (!r.has_more) break; r = (await rpc(conn, 'files/list_folder/continue', { cursor: r.cursor }, { signal })).data; }
    return out.map((f) => ({ name: f.name, path: path ? `${path}/${f.name}` : f.name, dir: f['.tag'] === 'folder', size: f.size || 0, at: f.server_modified || null, etag: f.rev || null }));
  },
  get: async (conn, path, { as, signal, onProgress }) => (await content(conn, 'files/download', { path: at(conn, path) }, { as, signal, onProgress })).data,
  async put(conn, path, data, { type, ifMatch, overwrite = true, signal, onProgress } = {}) {
    const blob = toBlob(data, type), commit = { path: at(conn, path), mode: ifMatch ? { '.tag': 'update', update: ifMatch } : overwrite ? 'overwrite' : 'add', autorename: false, mute: true };
    const { data: f } = blob.size > BIG ? await session(conn, commit, blob, { signal, onProgress }) : await content(conn, 'files/upload', commit, { body: blob, signal });
    return { path, etag: f.rev, size: blob.size };
  },
  async remove(conn, path, { signal } = {}) { await rpc(conn, 'files/delete_v2', { path: at(conn, path) }, { signal }).catch((e) => { if (!missing(e)) throw e; }); },
  async mkdir(conn, path, { signal } = {}) { await rpc(conn, 'files/create_folder_v2', { path: at(conn, path), autorename: false }, { signal }).catch((e) => { if (!/conflict\/folder/.test(e.detail)) throw e; }); }
};
async function session(conn, commit, blob, { signal, onProgress }) {
  const id = (await content(conn, 'files/upload_session/start', { close: false }, { body: blob.slice(0, PART), signal })).data.session_id; let offset = Math.min(PART, blob.size);
  for (; blob.size - offset > PART; offset += PART) { await content(conn, 'files/upload_session/append_v2', { cursor: { session_id: id, offset }, close: false }, { body: blob.slice(offset, offset + PART), as: 'none', signal }); onProgress?.(offset / blob.size); }
  const r = await content(conn, 'files/upload_session/finish', { cursor: { session_id: id, offset }, commit }, { body: blob.slice(offset), signal }); onProgress?.(1); return r;
}
// Dropbox 的「找不到」「衝突」「空間滿了」全都回 409，要看內容才分得出來
const conflict = (d) => (/not_found/.test(d) ? { message: 'Dropbox 裡沒有這個檔案', steps: ['可能被移走或改名了'], code: 'notfound' } : /insufficient_space/.test(d) ? { message: 'Dropbox 的空間滿了', steps: ['清出空間再試'], code: 'quota' } : { message: 'Dropbox 上的檔案已經被改過', steps: ['先重新讀取，再改一次'], code: 'conflict' });
export default defineService({
  id: 'dropbox', name: 'Dropbox', logo: 'dropbox', group: 'files', desc: '備份到 Dropbox 的應用程式資料夾', keywords: '備份 雲端 同步',
  hosts: ['dropboxapi.com'], how: 'direct', cors: 'ok', prep: '要先建立一個自己的 Dropbox App', why: 'Dropbox 允許網頁直接連，但要用你自己建立的 App key，大約五分鐘。登入一次之後會自動續期。',
  auth: {
    type: 'oauth', oauth: { provider: 'dropbox', scopes: () => ['account_info.read', 'files.metadata.read', 'files.content.read', 'files.content.write'] },
    fields: [{ id: 'clientId', label: 'App key', type: 'text', required: true }, { id: 'folder', label: '子資料夾', type: 'text', placeholder: '不填就是應用程式資料夾', advanced: true }],
    help: [
      { text: '在 Dropbox 建立 App：選 Scoped access，再選 App folder，名稱隨意。', link: { label: '建立 App', url: 'https://www.dropbox.com/developers/apps/create' } },
      { text: '到 Permissions 分頁，勾選 files.content.read 和 files.content.write，按 Submit。這一步要在登入之前做。' },
      { text: '回到 Settings 分頁，在 Redirect URIs 加上這個網址。', copy: 'redirect' },
      { text: '複製 App key 貼到下面。App secret 不用填，也不要給任何人。' }
    ]
  },
  errors: { 400: (d) => (/scope/i.test(d) ? { message: 'App 沒有開檔案權限', steps: ['到 Permissions 勾選 files.content.read 和 files.content.write 並按 Submit', '回來按「重新授權」'], code: 'forbidden' } : null), 401: (d) => (/scope/i.test(d) ? { message: 'App 沒有開檔案權限', steps: ['到 Permissions 勾選 files.content.read 和 files.content.write 並按 Submit', '回來按「重新授權」'], code: 'forbidden' } : { message: 'Dropbox 的授權失效了', steps: ['按「重新授權」再登入一次'], code: 'expired' }), 409: conflict },
  tidy: (c) => ({ ...c, clientId: String(c.clientId || '').trim(), folder: cleanPath(c.folder) }),
  revoke: async (conn) => { await rpc(conn, 'auth/token/revoke', null, { as: 'none' }); return true; },
  test: async (conn) => { const { data: me } = await rpc(conn, 'users/get_current_account', null, { timeout: 20 }), { data: s } = await rpc(conn, 'users/get_space_usage').catch(() => ({ data: null })); conn.set({ account: me.email }); return { who: me.email, note: s?.allocation?.allocated ? `還有 ${sizeText(s.allocation.allocated - s.used)}` : '' }; },
  files, actions: fileActions(files)
});
