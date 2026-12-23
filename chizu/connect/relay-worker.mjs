// 芝芝的轉接：貼到你自己的 Cloudflare Workers。只收你的網頁、只轉到下面列出的主機。
// 部署後到 Settings → Variables and Secrets 新增一個 Secret，名稱 KEY，內容自己取一串長的字。
const ORIGIN = 'https://watermelon0307.github.io';
const HOSTS = ['dav.jianguoyun.com', 'api.notion.com'];

const DROP = ['x-relay-key', 'origin', 'referer', 'cookie', 'host'];
const open = (asked) => ({
  'Access-Control-Allow-Origin': ORIGIN,
  'Access-Control-Allow-Methods': 'GET, HEAD, POST, PUT, PATCH, DELETE, PROPFIND, REPORT, MKCOL, MOVE, COPY',
  'Access-Control-Allow-Headers': asked || 'Authorization, Content-Type, X-Relay-Key',
  'Access-Control-Expose-Headers': 'ETag, Location, Retry-After, Content-Length',
  'Access-Control-Max-Age': '86400',
  'Vary': 'Origin'
});
const no = (status, message) => new Response(JSON.stringify({ message }), { status, headers: { ...open(), 'Content-Type': 'application/json' } });

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: open(req.headers.get('Access-Control-Request-Headers')) });
    if (!env.KEY || req.headers.get('X-Relay-Key') !== env.KEY) return no(403, '轉接的通關密語不對');
    let to, res; try { to = new URL(new URL(req.url).searchParams.get('to')); } catch { return no(400, '沒有寫要轉到哪裡'); }
    const headers = new Headers(req.headers), read = ['GET', 'HEAD'].includes(req.method);
    DROP.forEach((k) => headers.delete(k));
    // 對方要轉去別的網址時也要在清單裡，不然帶著的金鑰會跟著送出去
    for (let hop = 0; hop < 5; hop++) {
      if (to.protocol !== 'https:' || !HOSTS.includes(to.hostname)) return no(403, '轉接沒有放行這個主機：' + to.hostname);
      res = await fetch(to, { method: req.method, headers, body: read ? undefined : req.body, redirect: 'manual' });
      const next = [301, 302, 303, 307, 308].includes(res.status) && res.headers.get('Location'); if (!next) break;
      if (!read) return no(502, '對方把這個位置移到了 ' + next + '，請改填那個網址');
      to = new URL(next, to);
    }
    const out = new Headers(res.headers);
    for (const [k, v] of Object.entries(open())) out.set(k, v);
    return new Response(res.body, { status: res.status, headers: out });
  }
};
