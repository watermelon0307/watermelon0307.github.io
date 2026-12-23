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
    let to; try { to = new URL(new URL(req.url).searchParams.get('to')); } catch { return no(400, '沒有寫要轉到哪裡'); }
    if (to.protocol !== 'https:' || !HOSTS.includes(to.hostname)) return no(403, '轉接沒有放行這個主機：' + to.hostname);
    const headers = new Headers(req.headers);
    DROP.forEach((k) => headers.delete(k));
    const res = await fetch(to, { method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : req.body, redirect: 'follow' });
    const out = new Headers(res.headers);
    for (const [k, v] of Object.entries(open())) out.set(k, v);
    return new Response(res.body, { status: res.status, headers: out });
  }
};
