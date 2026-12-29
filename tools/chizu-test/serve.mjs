// 起司測試用的靜態伺服器：把整個 repo 當網站根目錄（跟 GitHub Pages 一樣），供單元測試、截圖與走查使用。
// 用法：node tools/chizu-test/serve.mjs [port]　或　import { serve } from './serve.mjs'
import http from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.mp4': 'video/mp4',
  '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.pdf': 'application/pdf'
};

export function serve(port = 0, { manifest, respond } = {}) {
  const server = http.createServer((req, res) => {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (respond?.(path, req, res)) return;
    // 裝置橋接與跨分頁測試需要空白的同源文件。部分瀏覽器會直接下載 .webmanifest。
    if (path === '/__chizu_host.html') {
      res.writeHead(200, { 'content-type': TYPES['.html'] });
      res.end('<!doctype html><html lang="zh-Hant"><title>芝芝測試</title><body></body></html>');
      return;
    }
    // 重現從餘溫的根作用域首次切入芝芝，不需另外下載整套餘溫離線資料。
    if (path === '/__chizu_host_sw.js') {
      res.writeHead(200, { 'content-type': TYPES['.js'] });
      res.end("self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));");
      return;
    }
    // 同一個服務程式網址下，只切換版本清單。沿用正式站的快取時間以重現更新延遲。
    if (manifest && path === '/chizu/files.js') {
      res.writeHead(200, { 'content-type': TYPES['.js'], 'cache-control':'max-age=600' });
      res.end(manifest());return;
    }
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(ROOT, path));
    let st = null;
    try { st = file.startsWith(ROOT) ? statSync(file) : null; } catch { /* 找不到就 404 */ }
    if (st?.isDirectory()) { res.writeHead(301, { location: path + '/' }); res.end(); return; }
    if (!st) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('404 ' + path); return; }
    const head = { 'content-type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': /\/icons\/[\w-]+\.svg$/.test(path) ? 'max-age=600' : 'no-store',   // 圖示照正式網站可以快取，不然每多一個圖示就整份重讀
      'accept-ranges': 'bytes' };
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (range) {
      const from = range[1] ? +range[1] : Math.max(0, st.size - +range[2]);
      const to = range[1] && range[2] ? Math.min(+range[2], st.size - 1) : st.size - 1;
      res.writeHead(206, { ...head, 'content-range': `bytes ${from}-${to}/${st.size}`, 'content-length': to - from + 1 });
      createReadStream(file, { start: from, end: to }).pipe(res);
      return;
    }
    res.writeHead(200, { ...head, 'content-length': st.size });
    createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok({ server, port: server.address().port, url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(r); }) })));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = await serve(+process.argv[2] || 4173);
  console.log(s.url + '/chizu/');
}
