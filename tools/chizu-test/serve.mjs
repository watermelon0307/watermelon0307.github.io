// 起司測試用的靜態伺服器：把整個 repo 當網站根目錄（跟 GitHub Pages 一樣），供單元測試、截圖與走查使用。
// 用法：node tools/chizu-test/serve.mjs [port]　或　import { serve } from './serve.mjs'
import http from 'node:http';
import { readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.mp4': 'video/mp4',
  '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.pdf': 'application/pdf'
};

// 先整份讀進記憶體再回，長度用讀到的那一份算。以前是先量大小、再邊讀邊送：別人剛好在改那個檔案時，說的長度和送出去的對不上
// （瀏覽器那邊是讀到一半斷掉，或多出來的位元組把整條連線弄壞）；檔案短暫不存在時，讀取的錯誤沒有人接，整個伺服器就結束了，看起來都像隨機失敗。
// 別人存檔常常是「先清空、再寫」：剛好讀到空的、或大小跟剛量的不一樣，就等一下再讀，最多三次
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function read(file) {
  for (let i = 0; ; i++) {
    let st, body; try { st = statSync(file); if (!st.isFile()) return { dir: st.isDirectory() }; body = readFileSync(file); } catch { return {}; }
    if ((body.length && body.length === st.size) || i >= 2) return { body };
    await pause(40);
  }
}
// root：要當網站根目錄的資料夾，不給就是整個 repo（測試伺服器自己的測試才會給別的）
export function serve(port = 0, root = ROOT) {
  root = resolve(root);
  const answer = async (req, res) => {
    let path; try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400, { 'content-type': 'text/plain' }); res.end('400'); return; }
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(root, path)), { body, dir } = file === root || file.startsWith(root + sep) ? await read(file) : {};
    if (dir) { res.writeHead(301, { location: encodeURI(path) + '/' }); res.end(); return; }
    if (!body) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('404 ' + path); return; }
    const head = { 'content-type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store', 'accept-ranges': 'bytes' }, size = body.length;
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (range && (range[1] || range[2])) {
      const from = range[1] ? +range[1] : Math.max(0, size - +range[2]), to = range[1] && range[2] ? Math.min(+range[2], size - 1) : size - 1;
      if (from >= size || to < from) { res.writeHead(416, { ...head, 'content-range': `bytes */${size}`, 'content-length': 0 }); res.end(); return; }
      res.writeHead(206, { ...head, 'content-range': `bytes ${from}-${to}/${size}`, 'content-length': to - from + 1 }); res.end(body.subarray(from, to + 1));
      return;
    }
    res.writeHead(200, { ...head, 'content-length': size }); res.end(body);
  };
  // 一個要求出錯只影響那一個，伺服器不能因此結束
  const server = http.createServer((req, res) => { answer(req, res).catch((e) => { try { if (!res.headersSent) res.writeHead(500, { 'content-type': 'text/plain' }); res.end('500 ' + (e?.message || e)); } catch { /* 連線已經斷了 */ } }); });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok({ server, port: server.address().port, url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(r); }) })));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = await serve(+process.argv[2] || 4173);
  console.log(s.url + '/chizu/');
}
