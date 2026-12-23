// S3 相容儲存：Cloudflare R2、AWS S3、MinIO、Backblaze B2。簽章在瀏覽器裡自己算，密鑰不會送出去。
import { defineService } from '../registry.mjs';
import { sign, presign, sha256, encodeKey, UNSIGNED } from '../sigv4.mjs';
import { bucketCors } from '../cors.mjs';
import { tidyUrl, deep, textIn, kids } from '../dav.mjs';
import { parseXml } from '../../fmt/xml.mjs';
import { cleanPath, toBlob, PART } from '../http.mjs';
import { fileActions } from '../filein.mjs';
import { fail } from '../errors.mjs';

const BIG = 32 * 1024 * 1024;                                                      // 超過就分段上傳：斷線時只重傳那一段
const regionOf = (c) => c.region || (c.kind === 'aws' ? 'us-east-1' : c.kind === 'r2' ? 'auto' : 'us-east-1');
function tidy(c) {
  c.region = (c.region || '').trim(); c.bucket = String(c.bucket || '').trim(); c.prefix = cleanPath(c.prefix);
  c.url = c.kind === 'aws' ? `https://s3.${regionOf(c)}.amazonaws.com/` : tidyUrl(c.url);
  const u = new URL(c.url), last = u.pathname.split('/').filter(Boolean).pop();
  if (last && last === c.bucket) c.url = u.origin + '/';                            // R2 後台複製的網址常常已經帶了儲存桶名稱
  return c;
}
// 帶點的儲存桶名稱放進子網域時憑證會對不起來，MinIO 也多半只認路徑式，所以只有 AWS 用子網域
function bucketUrl(c) { const u = new URL(c.url); return c.kind === 'aws' && !c.bucket.includes('.') ? `https://${c.bucket}.${u.host}/` : `${u.origin}${u.pathname.replace(/\/?$/, '/')}${encodeKey(c.bucket)}/`; }
const keyOf = (c, path) => [c.prefix, path].filter(Boolean).join('/');
const urlOf = (conn, path) => bucketUrl(conn.config) + encodeKey(keyOf(conn.config, path));

const keysOf = async (conn, url) => ({ key: await conn.secret('key', url), secret: await conn.secret('secret', url) });
async function call(conn, method, url, { body, headers = {}, query, as = 'text', ...o } = {}) {
  const u = new URL(url); for (const [k, v] of Object.entries(query || {})) if (v !== undefined) u.searchParams.set(k, v);
  const hash = typeof body === 'string' || !body ? await sha256(body || '') : UNSIGNED;
  const signed = await sign({ method, url: u.href, headers, hash, ...(await keysOf(conn, u.href)), region: regionOf(conn.config) });
  return conn.fetch(u.href, { method, body, headers: signed, as, timeout: 45, ...o });
}
const etag = (r) => r.headers.get('etag')?.replace(/"/g, '') || null;

const files = {
  tryWrite: true,
  async list(conn, path, { signal, max = 5000 } = {}) {
    const base = keyOf(conn.config, path), prefix = base ? base + '/' : '', out = []; let token;
    do {
      const root = parseXml((await call(conn, 'GET', bucketUrl(conn.config), { query: { 'list-type': 2, delimiter: '/', prefix, 'continuation-token': token }, signal })).data), res = deep(root, 'listbucketresult')[0];
      if (!res) throw fail('url', '回來的不是儲存桶的清單', { steps: ['確認端點網址是 S3 API 那一個，不是公開網址或管理頁'] });
      const add = (key, more) => { const name = key.slice(prefix.length).replace(/\/$/, ''); if (name) out.push({ name, path: path ? `${path}/${name}` : name, ...more }); };
      kids(res, 'commonprefixes').forEach((p) => add(textIn(p, 'prefix'), { dir: true, size: 0, at: null, etag: null }));
      kids(res, 'contents').forEach((f) => add(textIn(f, 'key'), { dir: false, size: +textIn(f, 'size') || 0, at: textIn(f, 'lastmodified') || null, etag: textIn(f, 'etag').replace(/"/g, '') || null }));
      token = textIn(res, 'nextcontinuationtoken') || undefined;
    } while (token && out.length < max);
    return out;
  },
  get: async (conn, path, { as, signal, onProgress }) => (await call(conn, 'GET', urlOf(conn, path), { as, signal, onProgress })).data,
  async put(conn, path, data, { type, signal, onProgress, ifMatch, overwrite = true } = {}) {
    const blob = toBlob(data, type);
    if (blob.size > BIG) return putParts(conn, path, blob, { signal, onProgress });
    const headers = { 'Content-Type': blob.type, ...(ifMatch ? { 'If-Match': `"${ifMatch}"` } : {}), ...(overwrite ? {} : { 'If-None-Match': '*' }) };
    const r = await call(conn, 'PUT', urlOf(conn, path), { body: blob, headers, as: 'none', signal }); onProgress?.(1);
    return { path, etag: etag(r), size: blob.size };
  },
  remove: async (conn, path, { signal } = {}) => { await call(conn, 'DELETE', urlOf(conn, path), { as: 'none', signal, accept: [404] }); },
  mkdir: async () => {}                                                             // S3 沒有資料夾，存檔時路徑自然就有
};
async function putParts(conn, path, blob, { signal, onProgress }) {
  const url = urlOf(conn, path), size = Math.max(PART, Math.ceil(blob.size / 9000)), id = textIn(deep(parseXml((await call(conn, 'POST', url, { query: { uploads: '' }, headers: { 'Content-Type': blob.type }, signal })).data), 'initiatemultipartuploadresult')[0], 'uploadid');
  if (!id) throw fail('format', '儲存空間沒有接受分段上傳', { steps: ['確認這組金鑰可以寫入這個儲存桶'] });
  try {
    const tags = [], total = Math.ceil(blob.size / size);
    for (let n = 1; n <= total; n++) { tags.push(await onePart(conn, url, id, n, blob.slice((n - 1) * size, n * size), signal)); onProgress?.(n / total); }
    const xml = `<CompleteMultipartUpload>${tags.map((t, i) => `<Part><PartNumber>${i + 1}</PartNumber><ETag>"${t}"</ETag></Part>`).join('')}</CompleteMultipartUpload>`;
    const done = await call(conn, 'POST', url, { query: { uploadId: id }, body: xml, signal, timeout: 120 });
    if (/<Error>/.test(done.data || '')) throw fail('server', '檔案傳完了，但儲存空間沒有接起來', { detail: textIn(deep(parseXml(done.data), 'error')[0], 'message'), steps: ['再執行一次'] });   // 成功碼裡面也可能包著錯誤
    return { path, etag: null, size: blob.size };
  } catch (e) { await call(conn, 'DELETE', url, { query: { uploadId: id }, as: 'none' }).catch(() => {}); throw e; }   // 沒傳完的段落會一直佔空間
}
async function onePart(conn, url, id, n, body, signal) {
  for (let i = 0; ; i++) {
    try {
      const t = etag(await call(conn, 'PUT', url, { query: { partNumber: n, uploadId: id }, body, as: 'none', signal })); if (t) return t;
      throw fail('cors', '讀不到上傳後的識別碼', { steps: ['在儲存桶的跨網域設定裡，ExposeHeaders 要有 ETag'], copy: [{ id: 'cors', name: '跨網域設定', text: bucketCors() }] });
    } catch (e) { if (i >= 2 || !['server', 'timeout', 'unreachable', 'rate'].includes(e.code)) throw e; await new Promise((r) => setTimeout(r, 800 * (i + 1))); }
  }
}
async function test(conn) {
  const r = await call(conn, 'GET', bucketUrl(conn.config), { query: { 'list-type': 2, 'max-keys': 1, prefix: conn.config.prefix ? conn.config.prefix + '/' : '' }, timeout: 20 });
  if (!/<ListBucketResult/.test(r.data || '')) throw fail('url', '這個端點回來的不是儲存桶清單', { steps: ['確認端點是 S3 API 那一個', 'MinIO 的 API 和管理頁是不同的埠號，通常是 9000 和 9001'] });
  return { who: conn.config.bucket, note: '' };
}
const denied = (d) => ({ message: /signature/i.test(d) ? '密鑰不對，簽章對不起來' : /RequestTimeTooSkewed|time/i.test(d) ? '這台裝置的時間不準，儲存空間拒絕了' : '這組金鑰不能用這個儲存桶', code: /signature|InvalidAccessKey/i.test(d) ? 'auth' : 'forbidden', steps: /RequestTimeTooSkewed/i.test(d) ? ['把裝置的時間改成自動設定'] : ['重新複製一次 Access Key ID 和 Secret', '確認金鑰的權限有包含這個儲存桶的「物件讀取和寫入」', '區域要和儲存桶一致，R2 填 auto'] });
export default defineService({
  id: 's3', name: 'S3 儲存空間', icon: 'database', group: 'files', desc: '備份到 Cloudflare R2、AWS S3 或自己的 MinIO', keywords: 'r2 cloudflare aws minio backblaze b2 物件儲存 備份',
  how: 'direct', cors: 'needs-setup', prep: '儲存桶要先貼上一段跨網域設定',
  why: '儲存桶預設不讓網頁連。到後台貼一次跨網域設定就好，內容芝芝已經準備好。',
  auth: {
    type: 'token',
    fields: [
      { id: 'kind', label: '哪一種', type: 'select', default: 'r2', options: [{ v: 'r2', label: 'Cloudflare R2' }, { v: 'aws', label: 'AWS S3' }, { v: 'minio', label: 'MinIO' }, { v: 'other', label: '其他' }] },
      { id: 'url', label: '端點', type: 'url', required: true, when: (c) => c.kind !== 'aws', placeholder: 'https://帳戶編號.r2.cloudflarestorage.com', hint: (c) => (c.kind === 'minio' ? 'API 的網址，不是管理頁' : '後台的「S3 API」那一行') },
      { id: 'region', label: '區域', type: 'text', required: true, when: (c) => c.kind === 'aws', placeholder: 'ap-northeast-1' },
      { id: 'bucket', label: '儲存桶名稱', type: 'text', required: true, placeholder: 'chizu-backup' },
      { id: 'key', label: 'Access Key ID', type: 'secret', secret: true, required: true },
      { id: 'secret', label: 'Secret Access Key', type: 'secret', secret: true, required: true, hint: '只用來在這台裝置上算簽章，不會送出去' },
      { id: 'prefix', label: '放在哪個資料夾', type: 'text', default: 'chizu', hint: '儲存桶裡的路徑，可以留白' }
    ],
    help: [
      { when: (c) => c.kind === 'r2', text: '到 Cloudflare 後台的 R2 建立儲存桶，再到「管理 API 權杖」建立一組，權限選「物件讀取和寫入」，只給這個儲存桶。', link: { label: '打開 Cloudflare 後台', url: 'https://dash.cloudflare.com/?to=/:account/r2' } },
      { when: (c) => c.kind === 'aws', text: '在 IAM 建立一個只能存取這個儲存桶的使用者，再產生存取金鑰。不要用主帳號的金鑰。', link: { label: '打開 IAM', url: 'https://console.aws.amazon.com/iam/' } },
      { when: (c) => ['minio', 'other'].includes(c.kind), text: '在管理頁建立儲存桶，再產生一組只能存取它的金鑰。' },
      { text: '在儲存桶的「CORS」設定貼上這一段。', copy: 'bucket' }
    ]
  },
  hostsOf: (c) => [new URL(c.url).hostname],
  corsHelp: { message: '儲存桶還沒開放網頁連線', steps: ['到儲存桶的 CORS 設定貼上下面這段，存檔後等幾秒再試', '已經貼過的話，檢查儲存桶名稱和端點：名稱錯的時候，回應也不會帶標頭'], copy: () => [{ id: 'cors', name: '跨網域設定', text: bucketCors() }] },
  errors: { 403: denied, 404: { message: '找不到這個儲存桶或檔案', steps: ['檢查儲存桶名稱，要全部小寫', 'AWS 的話，區域也要對'], code: 'notfound' }, 301: { message: '區域不對', steps: ['改成儲存桶所在的區域'], code: 'url' } },
  tidy, test, files,
  actions: [...fileActions(files), { id: 'share_link', name: '產生下載連結', desc: '有期限的連結，拿到的人都能下載', icon: 'link', level: 'share', once: false, fields: [{ id: 'path', label: '檔案', type: 'text', required: true, vars: true }, { id: 'hours', label: '幾小時後失效', type: 'number', default: 24 }], outputs: [{ id: 'url', name: '連結', type: 'text', sample: 'https://…' }],
    preview: (p) => `會替「${p.path}」產生一個 ${p.hours || 24} 小時內有效的下載連結`,
    run: async (conn, p) => { const url = urlOf(conn, cleanPath(p.path)); return { url: await presign({ url, ...(await keysOf(conn, url)), region: regionOf(conn.config), expires: Math.round((+p.hours || 24) * 3600) }) }; } }]
});
