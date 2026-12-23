// Google 雲端硬碟：預設只碰芝芝自己建立的檔案（drive.file），備份用這樣就夠。
import { defineService } from '../registry.mjs';
import { google, googleAuth, googleErrors, googleRevoke, GOOGLE_WHY, GOOGLE_HOSTS } from '../google.mjs';
import { accessToken } from '../oauth.mjs';
import { toBlob, cleanPath, parentOf, nameOf, PART } from '../http.mjs';
import { fileActions, sizeText } from '../filein.mjs';
import { fail } from '../errors.mjs';

const API = 'https://www.googleapis.com/drive/v3', UP = 'https://www.googleapis.com/upload/drive/v3/files', DIR = 'application/vnd.google-apps.folder', BIG = 5 * 1024 * 1024;
const quote = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const FIELDS = 'id,name,mimeType,size,modifiedTime,md5Checksum,webViewLink';
async function query(conn, q, signal) {
  const out = []; let pageToken;
  do { const { data } = await google(conn, `${API}/files`, { signal, query: { q, fields: `nextPageToken,files(${FIELDS})`, pageSize: 1000, orderBy: 'folder,name', pageToken, spaces: 'drive' } }); out.push(...(data.files || [])); pageToken = data.nextPageToken; } while (pageToken && out.length < 5000);
  return out;
}
// 雲端硬碟用編號不用路徑：一層一層找。找到的資料夾記起來，備份幾百個檔案時才不會每次重找
const known = new Map();
async function dirId(conn, path, { create = false, signal } = {}) {
  let parent = 'root', at = '';
  for (const name of [...cleanPath(conn.config.folder || '芝芝').split('/'), ...cleanPath(path).split('/')].filter(Boolean)) {
    at += '/' + name; const key = conn.id + at; let id = known.get(key);
    if (!id) {
      id = (await query(conn, `name=${quote(name)} and ${quote(parent)} in parents and mimeType='${DIR}' and trashed=false`, signal))[0]?.id;
      if (!id && !create) return null;
      id ||= (await google(conn, `${API}/files`, { method: 'POST', signal, query: { fields: 'id' }, json: { name, mimeType: DIR, parents: [parent] } })).data.id;
      if (conn.id !== 'draft') known.set(key, id);
    }
    parent = id;
  }
  return parent;
}
const forget = (conn) => { for (const k of [...known.keys()]) if (k.startsWith(conn.id + '/')) known.delete(k); };
async function find(conn, path, signal) { const dir = await dirId(conn, parentOf(path), { signal }); return dir ? (await query(conn, `name=${quote(nameOf(path))} and ${quote(dir)} in parents and mimeType!='${DIR}' and trashed=false`, signal))[0] || null : null; }
const missing = (path) => fail('notfound', `雲端硬碟裡沒有「${path}」`, { steps: ['芝芝只看得到自己建立的檔案'] });
const entry = (path) => (f) => ({ name: f.name, path: path ? `${path}/${f.name}` : f.name, dir: f.mimeType === DIR, size: +f.size || 0, at: f.modifiedTime || null, etag: f.md5Checksum || null });
const files = {
  tryWrite: true,
  async list(conn, path, { signal } = {}) { const dir = await dirId(conn, path, { signal }); return dir ? (await query(conn, `${quote(dir)} in parents and trashed=false`, signal)).map(entry(path)) : []; },
  async get(conn, path, { as, signal, onProgress }) { const f = await find(conn, path, signal); if (!f) throw missing(path); return (await google(conn, `${API}/files/${f.id}`, { query: { alt: 'media' }, as, signal, onProgress })).data; },
  async put(conn, path, data, o = {}) {
    const blob = toBlob(data, o.type), save = async () => { const old = await find(conn, path, o.signal); if (old && o.overwrite === false) throw fail('conflict', `「${path}」已經存在`, {}); if (old && o.ifMatch && old.md5Checksum !== o.ifMatch) throw fail('conflict', `「${path}」在別的地方改過了`, { steps: ['先重新讀取，再改一次'] }); const meta = old ? {} : { name: nameOf(path), parents: [await dirId(conn, parentOf(path), { create: true, signal: o.signal })] }; return (blob.size > BIG ? sendBig : sendSmall)(conn, old?.id, meta, blob, o); };
    let f; try { f = await save(); } catch (e) { if (e.code !== 'notfound') throw e; forget(conn); f = await save(); }   // 記住的資料夾被刪掉了：重找一次
    return { path, etag: f.md5Checksum || null, size: blob.size };
  },
  async remove(conn, path, { signal } = {}) { const f = await find(conn, path, signal); if (f) await google(conn, `${API}/files/${f.id}`, { method: 'DELETE', as: 'none', signal, accept: [404] }); },
  mkdir: async (conn, path, { signal } = {}) => { await dirId(conn, path, { create: true, signal }); }
};
async function sendSmall(conn, id, meta, blob, { signal }) {
  const edge = 'chizu' + crypto.randomUUID().replace(/-/g, ''), body = new Blob([`--${edge}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${edge}\r\nContent-Type: ${blob.type || 'application/octet-stream'}\r\n\r\n`, blob, `\r\n--${edge}--`]);
  return (await google(conn, id ? `${UP}/${id}` : UP, { method: id ? 'PATCH' : 'POST', query: { uploadType: 'multipart', fields: 'id,md5Checksum' }, headers: { 'Content-Type': `multipart/related; boundary=${edge}` }, body, signal, timeout: 60 })).data;
}
// 大檔分段傳：拿到一個上傳位置，一段一段接
async function sendBig(conn, id, meta, blob, { signal, onProgress }) {
  const start = await google(conn, id ? `${UP}/${id}` : UP, { method: id ? 'PATCH' : 'POST', query: { uploadType: 'resumable', fields: 'id,md5Checksum' }, headers: { 'X-Upload-Content-Type': blob.type || 'application/octet-stream' }, json: meta, as: 'none', signal }), to = start.headers.get('location');
  if (!to) throw fail('format', 'Google 沒有給上傳位置', { steps: ['再執行一次'] });
  for (let at = 0; ;) {
    const end = Math.min(at + PART, blob.size), r = await google(conn, to, { method: 'PUT', body: blob.slice(at, end), headers: { 'Content-Range': `bytes ${at}-${end - 1}/${blob.size}` }, accept: [308], signal, timeout: 60 });
    onProgress?.(end / blob.size); if (r.status !== 308) return r.data;
    const got = /-(\d+)$/.exec(r.headers.get('range') || ''); at = got ? +got[1] + 1 : end;
  }
}
export default defineService({
  id: 'gdrive', name: 'Google 雲端硬碟', logo: 'google-drive', group: 'files', desc: '備份到雲端硬碟的「芝芝」資料夾', keywords: 'google drive 備份 雲端',
  hosts: GOOGLE_HOSTS, how: 'direct', cors: 'ok', prep: '要先申請一組自己的 Client ID', why: GOOGLE_WHY + '芝芝只要求「自己建立的檔案」這一項權限，看不到你雲端硬碟裡的其他東西。',
  auth: googleAuth({ api: 'drive.googleapis.com', apiName: 'Google Drive API', scopes: () => ['drive.file'], fields: [{ id: 'folder', label: '資料夾名稱', type: 'text', default: '芝芝', hint: '會建在雲端硬碟最上層' }] }),
  errors: googleErrors, revoke: googleRevoke, tidy: (c) => ({ ...c, folder: cleanPath(c.folder) || '芝芝' }),
  test: async (conn) => { await accessToken(conn, API); const { data } = await google(conn, `${API}/about`, { query: { fields: 'user(emailAddress),storageQuota(limit,usage)' }, timeout: 20 }), q = data.storageQuota || {}; conn.set({ account: data.user?.emailAddress }); return { who: data.user?.emailAddress || '', note: q.limit ? `還有 ${sizeText(q.limit - q.usage)}` : '' }; },
  files, actions: fileActions(files)
});
