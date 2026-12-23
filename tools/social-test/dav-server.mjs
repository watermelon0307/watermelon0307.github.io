// 測試用的小 WebDAV：檔案放在記憶體，要帳號密碼。const d = await davServer({ cors: true }) → { url, files: Map, stop }
import { createServer } from 'node:http';
export async function davServer({ user = 'haru', pass = '密碼 1', cors = true } = {}) {
  const files = new Map(), dirs = new Set(), log = []; let n = 0; const auth = 'Basic ' + Buffer.from(user + ':' + pass).toString('base64'), o = { files, dirs, log, cors, put: (p, t) => { files.set(p, { body: Buffer.from(t), etag: '"' + ++n + '"' }); const s = p.split('/').slice(0, -1); s.forEach((_, i) => dirs.add(s.slice(0, i + 1).join('/'))); }, text: (p) => files.get(p)?.body.toString() };
  const srv = createServer((q, s) => {
    const p = decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/dav\/?/, '').replace(/\/$/, ''), bits = []; if (o.cors) { s.setHeader('Access-Control-Allow-Origin', '*'); s.setHeader('Access-Control-Allow-Methods', 'GET, PUT, DELETE, PROPFIND, MKCOL, OPTIONS'); s.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Depth'); }
    q.on('data', (b) => bits.push(b)); q.on('end', () => {
      if (q.method === 'OPTIONS') { s.statusCode = 204; return s.end(); } log.push(q.method + ' ' + p); if (q.headers.authorization !== auth) { s.statusCode = 401; return s.end(); }
      if (q.method === 'PROPFIND') { if (p && !dirs.has(p)) { s.statusCode = 404; return s.end(); } const up = p ? p + '/' : '', kid = (x) => x.startsWith(up) && x !== p && !x.slice(up.length).includes('/'), href = (x, d) => '/dav/' + x.split('/').map(encodeURIComponent).join('/') + (d ? '/' : '');
        const one = (x, d, tag) => '<D:response><D:href>' + href(x, d) + '</D:href><D:propstat><D:prop><D:resourcetype>' + (d ? '<D:collection/>' : '') + '</D:resourcetype>' + (tag ? '<D:getetag>' + tag.replace(/"/g, '&quot;') + '</D:getetag>' : '') + '</D:prop></D:propstat></D:response>'; s.statusCode = 207; return s.end('<?xml version="1.0"?><D:multistatus xmlns:D="DAV:">' + one(p, true) + [...dirs].filter(kid).map((x) => one(x, true)).join('') + [...files].filter(([x]) => kid(x)).map(([x, f]) => one(x, false, f.etag)).join('') + '</D:multistatus>'); }
      if (q.method === 'MKCOL') { s.statusCode = !p || dirs.has(p) ? 405 : 201; dirs.add(p); return s.end(); } const f = files.get(p);
      if (q.method === 'PUT') { const d = p.split('/').slice(0, -1).join('/'); if (d && !dirs.has(d)) { s.statusCode = 409; return s.end(); } files.set(p, { body: Buffer.concat(bits), etag: '"' + ++n + '"' }); s.statusCode = 201; return s.end(); }
      if (!f) { s.statusCode = 404; return s.end(); } if (q.method === 'DELETE') { files.delete(p); s.statusCode = 204; return s.end(); } s.end(f.body);
    });
  });
  srv.unref(); await new Promise((r) => srv.listen(0, '127.0.0.1', r)); o.url = 'http://127.0.0.1:' + srv.address().port + '/dav/'; o.stop = () => { srv.close(); srv.closeAllConnections(); }; return o;
}
