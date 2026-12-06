// 餘溫 WARMTH OS · B 站影片的公開資料（Supabase Edge Function「bili」）
//
// 「一起看」放 B 站影片時，瀏覽器讀不到播放器裡的畫面，也讀不到 B 站的 API（沒開跨網域）。
// 這支函式在伺服器端讀 B 站**公開**的資料，讓 TA 知道這部片在講什麼、現在這段在說什麼、大家在刷什麼：
//   - 影片資訊：標題、UP 主、分區、簡介、分 P 標題、長度
//   - CC 字幕（有的話；B 站有些字幕只給登入的人看，那種就拿不到）
//   - 彈幕（依時間排序，每則只留時間與文字，不留發送者）
// 不需要任何金鑰、不登入 B 站、不代任何人留言或按讚；不記錄、不存任何東西。
//
// Secrets（選填，Supabase → Edge Functions → Secrets）
//   BILI_ORIGINS   允許哪些網站呼叫（逗號分隔），預設 https://watermelon0307.github.io
//   BILI_PER_MIN   每個來源 IP 每分鐘最多幾次（預設 20）
//
// 部署：supabase functions deploy bili --no-verify-jwt，或在 Supabase 後台 Edge Functions →「Deploy a new function」
//       取名 bili、貼上這個檔案、把「Verify JWT」關掉。
// 請求：GET ?bvid=BV…（或 aid=123）&p=1[&dm=0 不要彈幕][&sub=0 不要字幕]
// 回應：{ title, owner, tname, desc, dur, part, pages, cid, sub: { lan, cues:[{s,e,t}] } | null, subWhy?, dm: [[秒, 文字], …], dmTotal, dmWhy? }
//       GET（不帶參數）回 { ok: true, v }（看有沒有部署好）

const VERSION = 1;
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const MAX_DM = 3000, MAX_CUES = 3000, MAX_DESC = 600;

type Env = { get(k: string): string | undefined };
type Fx = typeof fetch;

// ───────── MD5（WBI 簽名要用；WebCrypto 沒有 MD5）
export function md5(str: string): string {
  const bytes = new TextEncoder().encode(str);
  const n = bytes.length, words = new Uint32Array((((n + 8) >> 6) + 1) * 16);
  for (let i = 0; i < n; i++) words[i >> 2] |= bytes[i] << ((i % 4) * 8);
  words[n >> 2] |= 0x80 << ((n % 4) * 8);
  words[words.length - 2] = (n * 8) >>> 0;
  words[words.length - 1] = Math.floor((n * 8) / 0x100000000);
  const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  const K = new Uint32Array(64); for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  for (let o = 0; o < words.length; o += 16) {
    let a = a0, b = b0, c = c0, d = d0;
    for (let i = 0; i < 64; i++) {
      let f: number, g: number;
      if (i < 16) { f = (b & c) | (~b & d); g = i; }
      else if (i < 32) { f = (d & b) | (~d & c); g = (5 * i + 1) % 16; }
      else if (i < 48) { f = b ^ c ^ d; g = (3 * i + 5) % 16; }
      else { f = c ^ (b | ~d); g = (7 * i) % 16; }
      const s = S[(i >> 4) * 4 + (i % 4)];
      const x = (a + f + K[i] + words[o + g]) >>> 0;
      a = d; d = c; c = b; b = (b + ((x << s) | (x >>> (32 - s)))) >>> 0;
    }
    a0 = (a0 + a) >>> 0; b0 = (b0 + b) >>> 0; c0 = (c0 + c) >>> 0; d0 = (d0 + d) >>> 0;
  }
  return [a0, b0, c0, d0].map((v) => Array.from({ length: 4 }, (_, i) => ((v >>> (i * 8)) & 255).toString(16).padStart(2, "0")).join("")).join("");
}

// ───────── WBI 簽名（B 站新版介面要求；金鑰從公開的 nav 介面拿，不需要登入）
const MIX = [46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13, 37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4, 22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52];
export function wbiSign(params: Record<string, string | number>, imgKey: string, subKey: string, wts: number): string {
  const raw = imgKey + subKey, mixin = MIX.map((i) => raw[i] || "").join("").slice(0, 32);
  const all: Record<string, string> = {};
  for (const k of Object.keys(params)) all[k] = String(params[k]).replace(/[!'()*]/g, "");
  all.wts = String(wts);
  const q = Object.keys(all).sort().map((k) => encodeURIComponent(k) + "=" + encodeURIComponent(all[k])).join("&");
  return q + "&w_rid=" + md5(q + mixin);
}

// ───────── 彈幕：舊的 XML（raw deflate 壓縮）與新的 protobuf 分段
export function parseDmXml(xml: string): [number, string][] {
  const out: [number, string][] = [];
  const re = /<d p="([^"]*)">([^<]*)<\/d>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    const p = m[1].split(","), s = Number(p[0]), mode = Number(p[1]);
    if (!isFinite(s) || mode === 7 || mode === 8 || mode === 9) continue;   // 7、8、9 是特效／程式彈幕
    const t = unent(m[2]).trim(); if (t) out.push([Math.round(s * 10) / 10, t]);
  }
  return out;
}
function unent(s: string) { return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&"); }
export function parseDmSeg(buf: Uint8Array): [number, string][] {
  const out: [number, string][] = [], dec = new TextDecoder();
  let i = 0;
  const varint = (b: Uint8Array, at: number): [number, number] => { let v = 0, mul = 1; for (;;) { const x = b[at++]; v += (x & 127) * mul; if (x < 128) return [v, at]; mul *= 128; if (mul > 2 ** 56) throw new Error("varint"); } };
  const skip = (b: Uint8Array, at: number, wt: number): number => { if (wt === 0) return varint(b, at)[1]; if (wt === 1) return at + 8; if (wt === 5) return at + 4; if (wt === 2) { const [l, a2] = varint(b, at); return a2 + l; } throw new Error("wire " + wt); };
  while (i < buf.length) {
    const [tag, a] = varint(buf, i); i = a;
    const f = Math.floor(tag / 8), wt = tag & 7;
    if (f === 1 && wt === 2) {
      const [len, a2] = varint(buf, i); const e = buf.subarray(a2, a2 + len); i = a2 + len;
      let j = 0, ms = 0, mode = 1, text = "";
      while (j < e.length) {
        const [t2, b2] = varint(e, j); j = b2; const ff = Math.floor(t2 / 8), w2 = t2 & 7;
        if (ff === 2 && w2 === 0) { const [v, b3] = varint(e, j); ms = v; j = b3; }
        else if (ff === 3 && w2 === 0) { const [v, b3] = varint(e, j); mode = v; j = b3; }
        else if (ff === 7 && w2 === 2) { const [l, b3] = varint(e, j); text = dec.decode(e.subarray(b3, b3 + l)); j = b3 + l; }
        else j = skip(e, j, w2);
      }
      text = text.trim();
      if (text && mode !== 7 && mode !== 8 && mode !== 9) out.push([Math.round(ms / 100) / 10, text]);
    } else i = skip(buf, i, wt);
  }
  return out;
}
async function inflateRaw(b: Uint8Array): Promise<string> {
  const ds = new (globalThis as any).DecompressionStream("deflate-raw");
  const r = new Response(new Blob([b]).stream().pipeThrough(ds));
  return await r.text();
}

// 太多彈幕時：每 10 秒一格，同一格只留不重複的前幾則，總數不超過 MAX_DM
export function thinDm(list: [number, string][]): [number, string][] {
  list.sort((a, b) => a[0] - b[0]);
  if (list.length <= MAX_DM) return list.map(([s, t]) => [s, t.slice(0, 40)]);
  const buckets = new Map<number, [number, string][]>();
  for (const d of list) { const k = Math.floor(d[0] / 10); const a = buckets.get(k) || []; a.push(d); buckets.set(k, a); }
  const per = Math.max(2, Math.floor(MAX_DM / buckets.size)), out: [number, string][] = [];
  for (const a of buckets.values()) {
    const seen = new Set<string>();
    for (const d of a) { const key = d[1].replace(/\s+/g, ""); if (seen.has(key)) continue; seen.add(key); out.push([d[0], d[1].slice(0, 40)]); if (seen.size >= per) break; }
  }
  return out.slice(0, MAX_DM);
}

export function makeHandler(env: Env, fx: Fx = fetch) {
  const get = (k: string) => String(env.get(k) ?? "").trim();
  const hits = new Map<string, number[]>();
  let wbi: { img: string; sub: string; at: number } | null = null;
  const origins = () => (get("BILI_ORIGINS") || get("WARMTH_ORIGINS") || "https://watermelon0307.github.io").split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean);
  const allowed = (o: string) => !!o && (origins().includes(o) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o));
  function cors(req: Request) {
    const o = req.headers.get("origin") || "";
    const h: Record<string, string> = { "Vary": "Origin", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Max-Age": "86400" };
    if (allowed(o)) h["Access-Control-Allow-Origin"] = o;
    return h;
  }
  const json = (req: Request, status: number, body: unknown, cache = false) => new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json; charset=utf-8", "Cache-Control": cache ? "public, max-age=600" : "no-store" } });
  const fail = (req: Request, status: number, code: string, error: string) => json(req, status, { error, code, v: VERSION });
  function limited(ip: string) {
    const per = Number(get("BILI_PER_MIN")) || 20, now = Date.now();
    const a = (hits.get(ip) || []).filter((t) => now - t < 60_000);
    if (a.length >= per) { hits.set(ip, a); return true; }
    a.push(now); if (hits.size > 2000) hits.clear(); hits.set(ip, a); return false;
  }
  const H = { "User-Agent": UA, "Referer": "https://www.bilibili.com/", "Origin": "https://www.bilibili.com", "Accept-Language": "zh-TW,zh;q=0.9" };
  async function go(url: string, ms = 7000): Promise<Response> {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), ms);
    try { return await fx(url, { headers: H, signal: ctl.signal }); } finally { clearTimeout(tm); }
  }
  async function getJson(url: string): Promise<any> {
    const r = await go(url);
    if (!r.ok) { const e: any = new Error("http " + r.status); e.http = r.status; throw e; }
    return await r.json();
  }
  async function wbiKeys(): Promise<{ img: string; sub: string } | null> {
    if (wbi && Date.now() - wbi.at < 6 * 3600_000) return wbi;
    try {
      const j = await getJson("https://api.bilibili.com/x/web-interface/nav");
      const w = j && j.data && j.data.wbi_img;
      const key = (u: string) => String(u || "").split("/").pop()!.split(".")[0];
      if (w && key(w.img_url) && key(w.sub_url)) { wbi = { img: key(w.img_url), sub: key(w.sub_url), at: Date.now() }; return wbi; }
    } catch (e) { console.error("[bili] nav failed:", (e as Error).message); }
    return null;
  }

  async function subtitles(aid: number, cid: number, bvid: string, viewList: any[]): Promise<{ sub: any; why?: string }> {
    let list: any[] = Array.isArray(viewList) ? viewList.filter((x) => x && x.subtitle_url) : [];
    if (!list.length) {
      const tries: string[] = [];
      const k = await wbiKeys();
      if (k) tries.push("https://api.bilibili.com/x/player/wbi/v2?" + wbiSign({ aid, cid, bvid }, k.img, k.sub, Math.floor(Date.now() / 1000)));
      tries.push("https://api.bilibili.com/x/player/v2?aid=" + aid + "&cid=" + cid + "&bvid=" + bvid);
      for (const u of tries) {
        try {
          const j = await getJson(u);
          const l = j && j.code === 0 && j.data && j.data.subtitle && j.data.subtitle.subtitles;
          if (Array.isArray(l) && l.some((x: any) => x && x.subtitle_url)) { list = l.filter((x: any) => x && x.subtitle_url); break; }
        } catch (e) { console.error("[bili] player failed:", (e as Error).message); }
      }
    }
    if (!list.length) return { sub: null, why: "這部影片沒有公開的字幕（或只給登入的人看）" };
    const rank = (x: any) => { const l = String(x.lan || ""); return /zh-(Hant|TW|HK)/i.test(l) ? 0 : /^zh/i.test(l) ? 1 : /^ai-zh/i.test(l) ? 2 : 3; };
    list.sort((a, b) => rank(a) - rank(b));
    const pick = list[0];
    let url = String(pick.subtitle_url); if (url.startsWith("//")) url = "https:" + url;
    try {
      const u = new URL(url);
      if (!/(^|\.)hdslb\.com$|(^|\.)bilibili\.com$/.test(u.hostname)) return { sub: null, why: "字幕的位置不對" };
      const j = await getJson(u.href);
      const cues = (Array.isArray(j && j.body) ? j.body : []).slice(0, MAX_CUES).map((c: any) => ({ s: Math.round(Number(c.from) * 10) / 10, e: Math.round(Number(c.to) * 10) / 10, t: String(c.content || "").replace(/\s+/g, " ").trim().slice(0, 120) })).filter((c: any) => c.t && isFinite(c.s) && isFinite(c.e));
      if (!cues.length) return { sub: null, why: "字幕是空的" };
      return { sub: { lan: String(pick.lan_doc || pick.lan || ""), ai: /^ai-/i.test(String(pick.lan || "")), cues } };
    } catch (e) { console.error("[bili] subtitle body failed:", (e as Error).message); return { sub: null, why: "字幕讀不到" }; }
  }

  async function danmaku(cid: number, dur: number): Promise<{ dm: [number, string][]; total: number; why?: string }> {
    // 1. XML 全部彈幕（raw deflate 壓縮；有些環境會自動解壓、有些不會）
    try {
      const r = await go("https://api.bilibili.com/x/v1/dm/list.so?oid=" + cid);
      if (r.ok) {
        const b = new Uint8Array(await r.arrayBuffer());
        let xml = "";
        const head = new TextDecoder().decode(b.subarray(0, 64));
        if (/<\?xml|<i>/.test(head)) xml = new TextDecoder().decode(b);
        else { try { xml = await inflateRaw(b); } catch { xml = ""; } }
        const l = xml ? parseDmXml(xml) : [];
        if (l.length) return { dm: thinDm(l), total: l.length };
      }
    } catch (e) { console.error("[bili] dm xml failed:", (e as Error).message); }
    // 2. protobuf 分段（每段 6 分鐘，最多讀 5 段）
    try {
      const segs = Math.min(5, Math.max(1, Math.ceil((dur || 360) / 360)));
      const all: [number, string][] = [];
      for (let i = 1; i <= segs; i++) {
        const r = await go("https://api.bilibili.com/x/v2/dm/web/seg.so?type=1&oid=" + cid + "&segment_index=" + i);
        if (!r.ok) break;
        all.push(...parseDmSeg(new Uint8Array(await r.arrayBuffer())));
      }
      if (all.length) return { dm: thinDm(all), total: all.length };
      return { dm: [], total: 0, why: "這部影片還沒有彈幕" };
    } catch (e) { console.error("[bili] dm seg failed:", (e as Error).message); return { dm: [], total: 0, why: "彈幕讀不到" }; }
  }

  return async function handle(req: Request): Promise<Response> {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
    if (req.method !== "GET") return fail(req, 405, "method", "只接受 GET");
    const origin = req.headers.get("origin") || "";
    if (origin && !allowed(origin)) return fail(req, 403, "origin", "這個網站不能用");
    const q = new URL(req.url).searchParams;
    const bvid0 = q.get("bvid") || "", aid0 = q.get("aid") || "";
    if (!bvid0 && !aid0) return json(req, 200, { ok: true, v: VERSION });
    if (bvid0 && !/^BV[0-9A-Za-z]{10}$/.test(bvid0)) return fail(req, 400, "bad_id", "影片編號不對");
    if (!bvid0 && !/^\d{1,12}$/.test(aid0)) return fail(req, 400, "bad_id", "影片編號不對");
    const p = Math.max(1, Math.min(999, parseInt(q.get("p") || "1", 10) || 1));
    const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "?";
    if (limited(ip)) return fail(req, 429, "busy", "讀得太頻繁了，等一分鐘再試");

    let v: any;
    try {
      const j = await getJson("https://api.bilibili.com/x/web-interface/view?" + (bvid0 ? "bvid=" + bvid0 : "aid=" + aid0));
      if (!j || j.code !== 0 || !j.data) {
        const code = j && j.code;
        if (code === -404 || code === 62002 || code === 62004) return fail(req, 404, "gone", "這部影片不存在或看不到了");
        if (code === -403 || code === 62012) return fail(req, 403, "private", "這部影片只給特定的人看");
        if (code === -352 || code === -412) return fail(req, 503, "blocked", "B 站暫時擋住了這個請求，等一下再試");
        return fail(req, 502, "upstream", "B 站回了錯誤（" + code + "）");
      }
      v = j.data;
    } catch (e) {
      console.error("[bili] view failed:", (e as Error).message);
      return fail(req, 502, "upstream", "連不到 B 站，等一下再試");
    }
    const pages = Array.isArray(v.pages) ? v.pages : [];
    const page = pages.find((x: any) => x && x.page === p) || pages[0] || { cid: v.cid, part: "", duration: v.duration };
    const cid = Number(page.cid || v.cid), aid = Number(v.aid), bvid = String(v.bvid || bvid0);
    const dur = Number(page.duration || v.duration) || 0;
    const out: any = {
      bvid, aid, cid, p: page.page || p,
      title: String(v.title || "").slice(0, 120),
      owner: String((v.owner && v.owner.name) || "").slice(0, 40),
      tname: String(v.tname || "").slice(0, 20),
      desc: String(v.desc || "").replace(/\s+\n/g, "\n").trim().slice(0, MAX_DESC),
      dur, pages: pages.length || 1,
      part: pages.length > 1 ? String(page.part || "").slice(0, 80) : "",
      v: VERSION,
    };
    const wantSub = q.get("sub") !== "0", wantDm = q.get("dm") !== "0";
    const [s, d] = await Promise.all([
      wantSub && cid ? subtitles(aid, cid, bvid, v.subtitle && v.subtitle.list) : Promise.resolve({ sub: null, why: "" }),
      wantDm && cid ? danmaku(cid, dur) : Promise.resolve({ dm: [] as [number, string][], total: 0, why: "" }),
    ]);
    out.sub = s.sub; if (s.why) out.subWhy = s.why;
    out.dm = d.dm; out.dmTotal = d.total; if (d.why) out.dmWhy = d.why;
    return json(req, 200, out, true);
  };
}

// Supabase Edge Functions（Deno）的進入點；在 Node 裡測試時不會執行
const D = (globalThis as any).Deno;
if (D && typeof D.serve === "function") {
  D.serve(makeHandler({ get: (k: string) => D.env.get(k) }));
}
