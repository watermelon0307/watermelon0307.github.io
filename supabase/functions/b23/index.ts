// 餘溫 WARMTH OS · B 站短網址解析（Supabase Edge Function「b23」）
//
// 「一起看」貼 b23.tv／bili2233.cn 的短網址時，瀏覽器自己跟不了它的轉址（B 站沒開跨網域），
// 所以由這支函式在伺服器端跟著轉址走，只回傳最後的 bilibili 影片網址。不需要任何金鑰。
//
// 只接受 b23.tv、bili2233.cn 的網址；轉址的每一站都必須是 bilibili 的網域，最多跟 5 站。
// v2 起也解析抖音分享的 v.douyin.com 短網址：每一站都必須是抖音的網域，回 { url: douyin.com/video/<id>, vid, kind: "douyin" }。
// 回傳前把分享追蹤參數（share_source、share_medium、bbid、ts、mid、vd_source…）全部拿掉，只留 p（分 P）與 t（時間）。
// 不記錄網址、不存任何東西。
//
// Secrets（選填，Supabase → Edge Functions → Secrets）
//   B23_ORIGINS   允許哪些網站呼叫（逗號分隔），預設 https://watermelon0307.github.io
//   B23_PER_MIN   每個來源 IP 每分鐘最多幾次（預設 30）
//
// 部署：supabase functions deploy b23 --no-verify-jwt，或在 Supabase 後台 Edge Functions →「Deploy a new function」
//       取名 b23、貼上這個檔案、把「Verify JWT」關掉。
// 請求：GET ?u=<短網址>   回應：{ url, bvid?, aid?, vid?, kind }；GET（不帶 u）回 { ok: true, v }（看有沒有部署好）

import { originOk, siteList } from "../_shared/origins.ts";

const VERSION = 2;
const SHORT = /^(?:[\w-]+\.)?(?:b23\.tv|bili2233\.cn)$/i;
const DY_SHORT = /^v\.douyin\.com$/i;
const DY = /^(?:[\w-]+\.)*(?:douyin\.com|iesdouyin\.com)$/i;
const BILI = /^(?:[\w-]+\.)*(?:bilibili\.com|b23\.tv|bili2233\.cn|bilibili\.tv)$/i;
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15";

type Env = { get(k: string): string | undefined };

// 從任何一個 bilibili 網址整理出乾淨的網址（只留 p、t）
export function tidy(u: string): { url: string; bvid?: string; aid?: string; kind: string } | null {
  let x: URL;
  try { x = new URL(u); } catch { return null; }
  if (!/^https?:$/.test(x.protocol) || !BILI.test(x.hostname) || SHORT.test(x.hostname)) return null;
  const q = x.searchParams, keep = new URLSearchParams();
  const p = q.get("p") || q.get("page"), t = q.get("t") || q.get("start_progress");
  if (p && /^\d{1,4}$/.test(p) && p !== "1") keep.set("p", p);
  if (t && /^[\d.hms]{1,12}$/.test(t)) keep.set("t", q.get("t") ? t : String(Math.floor(Number(t) / 1000) || 0));
  const tail = keep.toString() ? "?" + keep.toString() : "";
  const path = x.pathname;
  let m: RegExpMatchArray | null;
  if ((m = path.match(/\/video\/(bv[0-9A-Za-z]{10})(?![0-9A-Za-z])/i)) || (m = (q.get("bvid") || "").match(/^(bv[0-9A-Za-z]{10})$/i))) {
    const bvid = "BV" + m[1].slice(2);
    return { url: "https://www.bilibili.com/video/" + bvid + "/" + tail, bvid, kind: "video" };
  }
  if ((m = path.match(/\/video\/av(\d{1,12})/i)) || (m = (q.get("aid") || "").match(/^(\d{1,12})$/))) {
    return { url: "https://www.bilibili.com/video/av" + m[1] + "/" + tail, aid: m[1], kind: "video" };
  }
  if ((m = path.match(/\/bangumi\/play\/(ep|ss)(\d{1,12})/i))) return { url: "https://www.bilibili.com/bangumi/play/" + m[1].toLowerCase() + m[2], kind: "bangumi" };
  if (/^live\./i.test(x.hostname) && (m = path.match(/^\/(?:h5\/|blanc\/)?(\d{1,12})/))) return { url: "https://live.bilibili.com/" + m[1], kind: "live" };
  if (/\/cheese\/play\//i.test(path)) return { url: "https://www.bilibili.com" + path, kind: "paid" };
  return { url: x.origin + path, kind: "other" };
}

// 抖音：從轉址後的網址拿出影片 id（/video/<id>、/share/video/<id>、modal_id=<id>）
export function tidyDy(u: string): { url: string; vid: string; kind: string } | null {
  let x: URL;
  try { x = new URL(u); } catch { return null; }
  if (!/^https?:$/.test(x.protocol) || !DY.test(x.hostname) || DY_SHORT.test(x.hostname)) return null;
  const m = x.pathname.match(/\/(?:share\/)?video\/(\d{15,21})(?!\d)/) || (x.searchParams.get("modal_id") || x.searchParams.get("vid") || "").match(/^(\d{15,21})$/);
  return m ? { url: "https://www.douyin.com/video/" + m[1], vid: m[1], kind: "douyin" } : null;
}

// 轉址落在一個 HTML 頁（有些短網址不給 302、用網頁轉）：從頁面裡找影片號碼
function fromHtml(html: string): string {
  const m = html.match(/https?:\/\/(?:www\.|m\.)?bilibili\.com\/video\/(?:BV[0-9A-Za-z]{10}|av\d{1,12})[^"'<>\s]*/i)
    || html.match(/https?:\/\/(?:www\.|m\.)?bilibili\.com\/bangumi\/play\/(?:ep|ss)\d{1,12}/i)
    || html.match(/https?:\/\/live\.bilibili\.com\/\d{1,12}/i);
  if (m) return m[0];
  const b = html.match(/["'\/](BV[0-9A-Za-z]{10})(?![0-9A-Za-z])/);
  return b ? "https://www.bilibili.com/video/" + b[1] + "/" : "";
}

export function makeHandler(env: Env, fx: typeof fetch = fetch) {
  const get = (k: string) => String(env.get(k) ?? "").trim();
  const hits = new Map<string, number[]>();
  const allowed = (o: string) => originOk(o, siteList(get("B23_ORIGINS"), get("WARMTH_ORIGINS")));   // 網站＋App（capacitor://localhost、https://localhost）＋本機測試：_shared/origins.ts
  function cors(req: Request) {
    const o = req.headers.get("origin") || "";
    const h: Record<string, string> = { "Vary": "Origin", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Max-Age": "86400" };
    if (allowed(o)) h["Access-Control-Allow-Origin"] = o;
    return h;
  }
  const json = (req: Request, status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json; charset=utf-8", "Cache-Control": status === 200 ? "public, max-age=86400" : "no-store" } });
  const fail = (req: Request, status: number, code: string, error: string) => json(req, status, { error, code, v: VERSION });
  function limited(ip: string) {
    const per = Number(get("B23_PER_MIN")) || 30, now = Date.now();
    const a = (hits.get(ip) || []).filter((t) => now - t < 60_000);
    if (a.length >= per) { hits.set(ip, a); return true; }
    a.push(now); if (hits.size > 2000) hits.clear(); hits.set(ip, a); return false;
  }

  return async function handle(req: Request): Promise<Response> {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
    if (req.method !== "GET") return fail(req, 405, "method", "只接受 GET");
    const origin = req.headers.get("origin") || "";
    if (origin && !allowed(origin)) return fail(req, 403, "origin", "這個網站不能用");
    const u = new URL(req.url).searchParams.get("u") || "";
    if (!u) return json(req, 200, { ok: true, v: VERSION });
    let start: URL;
    try { start = new URL(u.trim()); } catch { return fail(req, 400, "bad_url", "看不懂這個網址"); }
    const dy = DY_SHORT.test(start.hostname);
    if (!/^https?:$/.test(start.protocol) || !(SHORT.test(start.hostname) || dy) || start.pathname.length > 40 || !(dy ? /^\/[0-9A-Za-z_-]+\/?$/ : /^\/[0-9A-Za-z]+\/?$/).test(start.pathname)) return fail(req, 400, "not_short", "只解析 b23.tv／bili2233.cn／v.douyin.com 的短網址");
    const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "?";
    if (limited(ip)) return fail(req, 429, "busy", "解析得太頻繁了，等一分鐘再試");

    let at = "https://" + start.hostname.toLowerCase() + start.pathname;
    for (let hop = 0; hop < 5; hop++) {
      let r: Response;
      try {
        const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 6000);
        try { r = await fx(at, { method: "GET", redirect: "manual", headers: { "User-Agent": UA, "Accept": "text/html,*/*;q=0.8", "Accept-Language": "zh-TW,zh;q=0.9" }, signal: ctl.signal }); }
        finally { clearTimeout(tm); }
      } catch (e) {
        console.error("[b23] fetch failed:", e && (e as Error).message);
        return fail(req, 502, "upstream", dy ? "連不到抖音，等一下再試" : "連不到 B 站，等一下再試");
      }
      if (r.status >= 300 && r.status < 400) {
        const loc = r.headers.get("location") || "";
        try { await r.body?.cancel(); } catch { /* 略過 */ }
        let next: URL;
        try { next = new URL(loc, at); } catch { return fail(req, 502, "bad_redirect", "B 站給了看不懂的轉址"); }
        if (dy) {
          if (!DY.test(next.hostname)) return fail(req, 422, "not_douyin", "這個短網址不是指向抖音");
          const d2 = tidyDy(next.href);
          if (d2) return json(req, 200, { ...d2, v: VERSION });
          at = next.href;
          continue;
        }
        if (!BILI.test(next.hostname)) return fail(req, 422, "not_bili", "這個短網址不是指向 bilibili");
        const done = tidy(next.href);
        if (done && done.kind !== "other") return json(req, 200, { ...done, v: VERSION });
        at = next.href;
        continue;
      }
      if (r.status === 404) return fail(req, 404, "gone", "這個短網址已經失效了");
      if (!r.ok) return fail(req, 502, "upstream", "B 站回了錯誤（" + r.status + "）");
      const html = (await r.text()).slice(0, 400_000);
      if (dy) {
        const d3 = tidyDy(at) || (() => { const m = html.match(/(?:\/video\/|modal_id=|"aweme_id":")(\d{15,21})(?!\d)/); return m ? tidyDy("https://www.douyin.com/video/" + m[1]) : null; })();
        return d3 ? json(req, 200, { ...d3, v: VERSION }) : fail(req, 422, "unknown", "找不到這個短網址指向哪一支影片");
      }
      const found = fromHtml(html), done = found ? tidy(found) : tidy(at);
      if (done && done.kind !== "other") return json(req, 200, { ...done, v: VERSION });
      return fail(req, 422, "unknown", "找不到這個短網址指向哪一部影片");
    }
    return fail(req, 508, "loop", "轉址太多次了");
  };
}

// Supabase Edge Functions（Deno）的進入點；在 Node 裡測試時不會執行
const D = (globalThis as any).Deno;
if (D && typeof D.serve === "function") {
  D.serve(makeHandler({ get: (k: string) => D.env.get(k) }));
}
