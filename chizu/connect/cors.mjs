// 自己架的伺服器要怎麼開放給芝芝連：產生可以直接貼上的設定。
// 重點有兩個，少一個都不行：① 回應要帶允許的標頭 ② 瀏覽器先送的 OPTIONS 不帶帳號密碼，要直接回 204，不能要求登入。
export const pageOrigin = () => globalThis.location?.origin || 'https://watermelon0307.github.io';

const METHODS = { web: 'GET, POST, PUT, PATCH, DELETE, OPTIONS', dav: 'GET, HEAD, PUT, DELETE, OPTIONS, PROPFIND, REPORT, MKCOL, MOVE, COPY' };
const HEADERS = { web: 'Authorization, Content-Type', dav: 'Authorization, Content-Type, Depth, Destination, Overwrite, If-Match, If-None-Match' };

// kind：web 一般 API｜dav WebDAV 與 CalDAV。upstream 是原本服務在那台機器上的位址
export function corsRecipes(kind = 'web', { origin = pageOrigin(), upstream = 'http://127.0.0.1:8080' } = {}) {
  const m = METHODS[kind], h = HEADERS[kind];
  return [
    { id: 'caddy', name: 'Caddy', text: `你的網域 {
  header {
    Access-Control-Allow-Origin "${origin}"
    Access-Control-Allow-Methods "${m}"
    Access-Control-Allow-Headers "${h}"
    Access-Control-Expose-Headers "ETag"
  }
  @pre method OPTIONS
  handle @pre {
    respond 204
  }
  handle {
    reverse_proxy ${upstream}
  }
}` },
    { id: 'nginx', name: 'nginx', text: `location / {
  if ($request_method = OPTIONS) {
    add_header Access-Control-Allow-Origin "${origin}" always;
    add_header Access-Control-Allow-Methods "${m}" always;
    add_header Access-Control-Allow-Headers "${h}" always;
    add_header Access-Control-Max-Age 86400 always;
    return 204;
  }
  add_header Access-Control-Allow-Origin "${origin}" always;
  add_header Access-Control-Expose-Headers "ETag" always;
  proxy_pass ${upstream};
}` },
    { id: 'headers', name: '只看標頭', text: `Access-Control-Allow-Origin: ${origin}
Access-Control-Allow-Methods: ${m}
Access-Control-Allow-Headers: ${h}
Access-Control-Expose-Headers: ETag` }
  ];
}
// 儲存桶的跨網域設定（S3、R2、MinIO 都收這個格式）
export const bucketCors = (origin = pageOrigin()) => JSON.stringify([{ AllowedOrigins: [origin], AllowedMethods: ['GET', 'PUT', 'POST', 'DELETE', 'HEAD'], AllowedHeaders: ['*'], ExposeHeaders: ['ETag'], MaxAgeSeconds: 3600 }], null, 2);
