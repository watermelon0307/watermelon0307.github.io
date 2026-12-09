// 轉送函式（relay、mcp）共用：不能被拿去連內網、本機、雲端 metadata 這類位址（審計 H2、M11）
//
// 兩層檢查：
// 1. 網址本身：localhost、*.local、*.internal 這類名字；私有、保留的 IPv4／IPv6，
//    包括把 IPv4 包在 IPv6 裡的寫法（例如 [::ffff:127.0.0.1]，網址會把它寫成 [::ffff:7f00:1]）。
// 2. 解析 DNS 之後：名字看起來是公開的，解析出來卻是內網（例如 127.0.0.1.nip.io）也擋。
// 還擋不到的：檢查之後 DNS 才換成內網位址（DNS rebinding）。要完全擋住得把連線固定在檢查過的 IP，Edge Functions 的 fetch 做不到。

const BAD_NAME = /^(localhost|.*\.localhost|.*\.local|.*\.internal|.*\.intranet|.*\.lan|.*\.home|.*\.home\.arpa|.*\.corp|.*\.private)$/i;

// 私有、保留、不該從伺服器連出去的 IPv4
function badV4(a: number, b: number, c: number, d: number): boolean {
  if ([a, b, c, d].some((x) => !(x >= 0 && x <= 255))) return true;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;          // CGNAT
  if (a === 169 && b === 254) return true;                    // link-local，雲端的 metadata 就在這裡
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;   // IETF 保留、文件用
  if (a === 198 && (b === 18 || b === 19)) return true;       // 效能測試用
  if (a === 198 && b === 51 && c === 100) return true;        // 文件用
  if (a === 203 && b === 0 && c === 113) return true;         // 文件用
  if (a >= 224) return true;                                  // multicast、保留、廣播
  return false;
}

// IPv6 → 8 個 16 位元的數字；看不懂就回 null
export function v6words(s: string): number[] | null {
  let h = String(s || "").toLowerCase();
  const pct = h.indexOf("%");
  if (pct >= 0) h = h.slice(0, pct);                          // fe80::1%eth0 的 zone
  let tail: number[] = [];
  const m4 = h.match(/^(.*:)(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m4) {
    const p = [m4[2], m4[3], m4[4], m4[5]].map(Number);
    if (p.some((x) => x > 255)) return null;
    tail = [(p[0] << 8) | p[1], (p[2] << 8) | p[3]];
    h = m4[1].endsWith("::") ? m4[1] : m4[1].slice(0, -1);
  }
  const parts = h.split("::");
  if (parts.length > 2) return null;
  const hex = (x: string) => (/^[0-9a-f]{1,4}$/.test(x) ? parseInt(x, 16) : NaN);
  const head = parts[0] ? parts[0].split(":").map(hex) : [];
  const rest = parts.length === 2 ? (parts[1] ? parts[1].split(":").map(hex) : []) : null;
  if ([...head, ...(rest || [])].some((x) => Number.isNaN(x))) return null;
  const n = head.length + (rest ? rest.length : 0) + tail.length;
  if (rest === null) return n === 8 ? [...head, ...tail] : null;
  if (n > 7) return null;
  return [...head, ...new Array(8 - n).fill(0), ...rest, ...tail];
}

function badV6(w: number[]): boolean {
  const zero = (i: number, j: number) => w.slice(i, j).every((x) => x === 0);
  const inner = (hi: number, lo: number) => badV4(hi >> 8, hi & 255, lo >> 8, lo & 255);
  if (zero(0, 6)) return true;                                          // ::、::1、::a.b.c.d（已經廢棄的寫法）
  if (zero(0, 5) && w[5] === 0xffff) return inner(w[6], w[7]);          // ::ffff:a.b.c.d（IPv4 包在 IPv6 裡）
  if (zero(0, 4) && w[4] === 0xffff && w[5] === 0) return inner(w[6], w[7]);
  if (w[0] === 0x64 && w[1] === 0xff9b && zero(2, 6)) return inner(w[6], w[7]);   // NAT64
  if (w[0] === 0x64 && w[1] === 0xff9b && w[2] === 1) return true;      // NAT64 本地用
  if (w[0] === 0x2002) return inner(w[1], w[2]);                        // 6to4
  if (w[0] === 0x2001 && w[1] === 0) return true;                       // Teredo
  if (w[0] === 0x2001 && w[1] === 0x0db8) return true;                  // 文件用
  if (w[0] === 0x0100 && zero(1, 4)) return true;                       // 丟棄用
  if ((w[0] & 0xfe00) === 0xfc00) return true;                          // fc00::/7 私有
  if ((w[0] & 0xffc0) === 0xfe80) return true;                          // fe80::/10 link-local
  if ((w[0] & 0xffc0) === 0xfec0) return true;                          // fec0::/10（已經廢棄）
  if ((w[0] & 0xff00) === 0xff00) return true;                          // multicast
  return false;
}

export const isIp = (host: string) => { const h = String(host || "").replace(/^\[|\]$/g, ""); return /^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.includes(":"); };

// 網址的主機名稱（URL.hostname；IPv6 會帶中括號）或解析出來的位址 → 是不是內網／本機／保留位址
export function privateHost(host: string): boolean {
  const h = String(host || "").trim().toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!h || BAD_NAME.test(h)) return true;
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) return badV4(+m[1], +m[2], +m[3], +m[4]);
  if (h.includes(":")) { const w = v6words(h); return !w || badV6(w); }
  if (/^[\d.]+$/.test(h)) return true;                        // 2130706433 這類數字寫法（網址通常會先轉成點分，這裡保險）
  return false;
}

export type Resolver = (host: string) => Promise<string[]>;

// 解析 DNS：任何一個位址是內網就擋。解析不到（或執行環境不給查 DNS）就交給 fetch（它一樣會解析失敗）。
// 結果記 60 秒，同一個中轉站連續聊天不用每次都查。
export function makeDnsGuard(resolve: Resolver | null, ttl = 60_000) {
  const cache = new Map<string, { bad: boolean; exp: number }>();
  return async function resolvesPrivate(host: string): Promise<boolean> {
    const h = String(host || "").trim().toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
    if (!resolve || !h || isIp(h)) return false;
    const now = Date.now(), hit = cache.get(h);
    if (hit && hit.exp > now) return hit.bad;
    let ips: string[] = [];
    try { ips = await resolve(h); } catch { ips = []; }
    const bad = (ips || []).some((ip) => privateHost(String(ip)));
    if (cache.size > 500) cache.clear();
    cache.set(h, { bad, exp: now + ttl });
    return bad;
  };
}

// 時間到就用預設值（計時器一定會清掉）
function within<T>(p: Promise<T>, ms: number, dflt: T): Promise<T> {
  return new Promise((res) => {
    const t = setTimeout(() => res(dflt), ms);
    p.then((v) => { clearTimeout(t); res(v); }, () => { clearTimeout(t); res(dflt); });
  });
}

// Supabase Edge Functions（Deno）：查 A 與 AAAA，各最多等 3 秒。沒有 Deno.resolveDns 就回 null（只做第 1 層檢查）
export function denoResolver(D: any): Resolver | null {
  if (!D || typeof D.resolveDns !== "function") return null;
  const one = (h: string, t: string) => within<string[]>(Promise.resolve().then(() => D.resolveDns(h, t)), 3000, []);
  return async (h: string) => {
    const [a, b] = await Promise.all([one(h, "A"), one(h, "AAAA")]);
    return [...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])].map(String);
  };
}

// 部署後確認用：這個執行環境真的查得到 DNS 嗎（每個執行個體只試一次）
export function makeDnsProbe(resolve: Resolver | null) {
  let st: Promise<string> | null = null;
  return () => {
    if (!resolve) return Promise.resolve("off");
    if (!st) st = within(resolve("example.com").then((ips) => (ips.length ? "on" : "empty"), () => "error"), 4000, "timeout");
    return st;
  };
}
