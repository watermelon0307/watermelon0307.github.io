// 推播函式的測試：不連網、不用真的 Supabase。
//   node supabase/functions/push/push_test.ts      （Node 22.6 以上，直接跑 TypeScript）
//   deno run supabase/functions/push/push_test.ts  （有 Deno 也可以）
// 內容：RFC 8291 附錄 A 的加密範例逐位元組比對、自己當瀏覽器解密、VAPID 簽章驗證、
//       假的 PostgREST＋假的推播服務跑一遍每個路由（訂閱、排程、到點送、404/410 刪訂閱、登入與密語檢查）。
import { b64u, unb64u, encrypt, ephemeralFrom, vapidHeader, newVapid, cleanItems, pushHostOk, makeHandler, topicOf } from "./index.ts";

let pass = 0, failN = 0;
const fails: string[] = [];
function ok(c: unknown, m: string) { if (c) pass++; else { failN++; fails.push(m); } }
function eq(a: unknown, b: unknown, m: string) { const x = JSON.stringify(a), y = JSON.stringify(b); if (x === y) pass++; else { failN++; fails.push(m + "\n    實際：" + x + "\n    應該：" + y); } }
const dec = new TextDecoder();
const cat = (...p: Uint8Array[]) => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; };

/* ---------- 1. RFC 8291 附錄 A ---------- */
{
  const as = await ephemeralFrom("BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8", "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw");
  const out = await encrypt(new TextEncoder().encode("When I grow up, I want to be a watermelon"),
    "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", "BTBZMqHH6r4Tts7J_aSIgg",
    { as, salt: unb64u("DGv6ra1nlYgDCS1FRnbzlw"), rs: 4096 });
  const head = unb64u("DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8");
  const ct = unb64u("8pfeW0KbunFT06SuDKoJH9Ql87S1QUrdirN6GcG7sFz1y1sqLgVi1VhjVkHsUoEsbI_0LpXMuGvnzQ");
  eq(b64u(out), b64u(cat(head, ct)), "RFC 8291 附錄 A 的密文要一模一樣");
}

/* ---------- 2. 自己當瀏覽器解密 ---------- */
async function hmac(key: Uint8Array, data: Uint8Array) { const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return new Uint8Array(await crypto.subtle.sign("HMAC", k, data)); }
type UA = { pub: Uint8Array; priv: CryptoKey; auth: Uint8Array; p256dh: string; authB64: string };
async function newUA(): Promise<UA> {
  const kp = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
  const pub = new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return { pub, priv: kp.privateKey, auth, p256dh: b64u(pub), authB64: b64u(auth) };
}
async function uaDecrypt(ua: UA, body: Uint8Array): Promise<string> {
  const salt = body.slice(0, 16), idlen = body[20], asPub = body.slice(21, 21 + idlen), ct = body.slice(21 + idlen);
  const asKey = await crypto.subtle.importKey("raw", asPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: asKey }, ua.priv, 256));
  const te = new TextEncoder();
  const prkKey = await hmac(ua.auth, ecdh);
  const ikm = await hmac(prkKey, cat(te.encode("WebPush: info\0"), ua.pub, asPub, new Uint8Array([1])));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, cat(te.encode("Content-Encoding: aes128gcm\0"), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, cat(te.encode("Content-Encoding: nonce\0"), new Uint8Array([1])))).slice(0, 12);
  const k = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
  const p = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce, tagLength: 128 }, k, ct));
  let end = p.length - 1;
  while (end >= 0 && p[end] === 0) end--;
  if (p[end] !== 2) throw new Error("padding delimiter");
  return dec.decode(p.slice(0, end));
}
{
  const ua = await newUA();
  const msg = JSON.stringify({ title: "餘溫", body: "沈硯傳了一則訊息" });
  const body = await encrypt(new TextEncoder().encode(msg), ua.p256dh, ua.authB64);
  eq(await uaDecrypt(ua, body), msg, "瀏覽器解得回原文（中文）");
  const body2 = await encrypt(new TextEncoder().encode(msg), ua.p256dh, ua.authB64);
  ok(b64u(body) !== b64u(body2), "每次加密的鹽與臨時金鑰都不一樣");
  let threw = false;
  try { await encrypt(new TextEncoder().encode("x"), b64u(new Uint8Array(10)), ua.authB64); } catch { threw = true; }
  ok(threw, "壞掉的 p256dh 要丟錯");
}

/* ---------- 3. VAPID ---------- */
{
  const v = await newVapid("https://watermelon0307.github.io");
  eq([unb64u(v.publicKey).length, unb64u(v.privateKey).length], [65, 32], "VAPID 金鑰格式和 web-push 一樣（公鑰 65、私鑰 32 位元組）");
  const now = Date.UTC(2026, 11, 2, 12);
  const h = await vapidHeader(v, "https://web.push.apple.com/QGuQyavXutnMH-abc", now);
  const m = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(h);
  ok(m, "Authorization 標頭是 vapid t=…, k=…");
  if (m) {
    const claims = JSON.parse(dec.decode(unb64u(m[2])));
    eq([claims.aud, claims.sub], ["https://web.push.apple.com", "https://watermelon0307.github.io"], "aud 是推播服務的來源、sub 是網站");
    ok(claims.exp > now / 1000 && claims.exp <= now / 1000 + 24 * 3600, "exp 在 24 小時內（Apple 要求）");
    const pub = await crypto.subtle.importKey("raw", unb64u(m[4]), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    const good = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pub, unb64u(m[3]), new TextEncoder().encode(m[1] + "." + m[2]));
    ok(good, "ES256 簽章驗得過");
    eq(m[4], v.publicKey, "k 是 VAPID 公鑰");
  }
}

/* ---------- 4. 檢查函式 ---------- */
{
  ok(pushHostOk("https://fcm.googleapis.com/fcm/send/abc"), "Chrome（FCM）");
  ok(pushHostOk("https://web.push.apple.com/abc"), "Safari／iPhone 主畫面");
  ok(pushHostOk("https://updates.push.services.mozilla.com/wpush/v2/abc"), "Firefox");
  ok(pushHostOk("https://wns2-par02p.notify.windows.com/w/?token=x"), "Edge（Windows）");
  ok(!pushHostOk("http://fcm.googleapis.com/x"), "不是 https 不收");
  ok(!pushHostOk("https://evil.example.com/x"), "不認得的主機不收（不讓函式替人打任意網址）");
  ok(!pushHostOk("https://fcm.googleapis.com.evil.com/x"), "假冒的網域不收");
  ok(pushHostOk("https://push.example.cn/x", [".example.cn"]), "PUSH_HOSTS 可以加網域");
  const now = 1_800_000_000_000;
  const c = cleanItems([
    { id: "p_1", at: now + 3600_000, kind: "message", title: "餘溫", body: "沈硯傳了一則訊息", url: "/chat/c1", tag: "msg-a" },
    { id: "p_2", at: now + 49 * 3600_000, kind: "message", title: "餘溫", body: "太遠" },
    { id: "p_3", at: now + 60_000, kind: "weird", title: "餘溫", body: "x" },
    { id: "p_4", at: now + 60_000, kind: "message", title: "餘溫", body: "長".repeat(121) },
    { id: "bad id!", at: now + 60_000, kind: "message", title: "餘溫", body: "x" },
    { id: "p_5", at: now + 60_000, kind: "call", title: "餘溫", body: "沈硯打電話來了", url: "https://evil.example.com/" },
    { id: "p_1", at: now + 7200_000, kind: "message", title: "餘溫", body: "重複的 id" },
  ], now) as { items: any[]; dropped: number };
  eq(c.items.map((x) => x.id), ["p_1", "p_5"], "只收 48 小時內、種類對、內文 120 字內、id 合法、不重複");
  eq(c.items[1].url, "/", "站外網址改成 /（通知點了不能被帶去別的網站）");
  eq(c.dropped, 5, "丟掉的有算");
  ok("error" in (cleanItems(new Array(31).fill({}), now) as object), "一次超過 30 則拒收");
}

/* ---------- 5. 路由：假的 PostgREST＋假的推播服務 ---------- */
type Row = Record<string, any>;
function fakeSupabase(o: { now: () => number }) {
  const T: Record<string, Row[]> = { warmth_kv: [], warmth_push_subs: [], warmth_push_queue: [] };
  const pushes: { url: string; headers: Record<string, string>; body: Uint8Array }[] = [];
  const reply: Record<string, number> = {};   // endpoint → 推播服務要回的狀態碼
  let cronSecret = "c".repeat(48);
  let seq = 0;
  const users: Record<string, string> = { "tok-a": "u-a", "tok-b": "u-b" };
  const iso = (ms: number) => new Date(ms).toISOString();
  function match(row: Row, filters: [string, string][]) {
    return filters.every(([col, f]) => {
      const v = row[col];
      if (f === "is.null") return v == null;
      if (f === "not.is.null") return v != null;
      const [op, ...rest] = f.split("."); const arg = rest.join(".");
      if (op === "eq") return String(v) === arg;
      if (op === "lt") return v != null && Date.parse(v) < Date.parse(arg);
      if (op === "lte") return v != null && Date.parse(v) <= Date.parse(arg);
      if (op === "in") return arg.replace(/^\(|\)$/g, "").split(",").map((s) => s.replace(/^"|"$/g, "")).includes(String(v));
      throw new Error("filter " + f);
    });
  }
  const fx = async (input: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(String(input));
    const h = new Headers(init.headers || {});
    const J = (s: number, b: unknown) => new Response(b === undefined ? "" : JSON.stringify(b), { status: s, headers: { "content-type": "application/json" } });
    if (url.host === "proj.supabase.co" && url.pathname === "/auth/v1/user") {
      const t = (h.get("authorization") || "").replace(/^Bearer /, "");
      return users[t] ? J(200, { id: users[t] }) : J(401, { msg: "bad" });
    }
    if (url.host === "proj.supabase.co" && url.pathname.startsWith("/rest/v1/")) {
      if (h.get("apikey") !== "sb_secret_TEST") return J(401, { message: "no key" });
      const name = url.pathname.slice(9);
      if (name === "rpc/warmth_cron_ok") { const b = JSON.parse(String(init.body)); return J(200, b.s === cronSecret); }
      const rows = T[name];
      if (!rows) return J(404, { code: "PGRST205", message: "Could not find the table" });
      const filters: [string, string][] = [];
      let sel = "", conflict = "", order = "", limit = Infinity;
      url.searchParams.forEach((v, k) => { if (k === "select") sel = v; else if (k === "on_conflict") conflict = v; else if (k === "order") order = v; else if (k === "limit") limit = Number(v); else filters.push([k, v]); });
      const method = init.method || "GET";
      const prefer = h.get("prefer") || "";
      const pick = (r: Row) => { if (!sel) return { ...r }; const o: Row = {}; sel.split(",").forEach((c) => (o[c] = r[c])); return o; };
      if (method === "GET") {
        let hit = rows.filter((r) => match(r, filters));
        if (order) { const [col, dir] = order.split("."); hit = hit.map((r, i) => [r, i] as [Row, number]).sort((a, b) => ((String(a[0][col] ?? "") < String(b[0][col] ?? "") ? -1 : String(a[0][col] ?? "") > String(b[0][col] ?? "") ? 1 : a[1] - b[1]) * (dir === "desc" ? -1 : 1))).map((x) => x[0]); }
        return J(200, hit.slice(0, limit).map(pick));
      }
      if (method === "DELETE") { const keep = rows.filter((r) => !match(r, filters)); T[name] = keep; return new Response(null, { status: 204 }); }
      if (method === "PATCH") {
        const b = JSON.parse(String(init.body)); const hit = rows.filter((r) => match(r, filters));
        hit.forEach((r) => Object.assign(r, b));
        return /return=representation/.test(prefer) ? J(200, hit.map((r) => ({ ...r }))) : new Response(null, { status: 204 });
      }
      if (method === "POST") {
        const list = [].concat(JSON.parse(String(init.body)));
        const keys = conflict ? conflict.split(",") : name === "warmth_kv" ? ["k"] : ["id"];
        for (const b of list as Row[]) {
          const row: Row = { ...b };
          if (name === "warmth_push_subs" && !row.id) row.id = "s" + Math.random().toString(36).slice(2, 9);
          if (name === "warmth_push_subs" && !row.created_at) row.created_at = iso(o.now() + (seq++));
          if (name === "warmth_push_subs") { const dup = T[name].find((r) => r.endpoint === row.endpoint && !(r.user_id === row.user_id && r.device_id === row.device_id)); if (dup) return J(409, { message: "endpoint unique" }); }
          const ex = T[name].find((r) => keys.every((k) => r[k] === row[k]));
          if (ex) { if (/ignore-duplicates/.test(prefer)) continue; if (/merge-duplicates/.test(prefer)) { Object.assign(ex, row, { id: ex.id }); continue; } return J(409, { message: "dup" }); }
          if (name === "warmth_push_queue") { row.sent_at = row.sent_at ?? null; row.cancelled_at = row.cancelled_at ?? null; }
          T[name].push(row);
        }
        return new Response(null, { status: 201 });
      }
      return J(405, {});
    }
    // 推播服務
    const body = new Uint8Array(init.body as ArrayBuffer);
    const hh: Record<string, string> = {};
    h.forEach((v, k) => (hh[k] = v));
    pushes.push({ url: url.href, headers: hh, body });
    return new Response("", { status: reply[url.href] || 201 });
  };
  return { T, fx, pushes, reply, setCron: (s: string) => (cronSecret = s), cronSecret: () => cronSecret, iso };
}
try {
  let NOW = Date.UTC(2026, 11, 2, 12, 0, 0);
  const S = fakeSupabase({ now: () => NOW });
  const env = { get: (k: string) => ({ SUPABASE_URL: "https://proj.supabase.co", SUPABASE_SECRET_KEYS: '{"default":"sb_secret_TEST"}', SUPABASE_PUBLISHABLE_KEYS: '{"default":"sb_publishable_TEST"}' } as Record<string, string>)[k] };
  const H = makeHandler(env, S.fx as typeof fetch, { now: () => NOW });
  const BASE = "https://proj.supabase.co/functions/v1/push";
  const call = async (path: string, method = "GET", body?: unknown, hdr: Record<string, string> = {}) => {
    const r = await H(new Request(BASE + path, { method, headers: { "content-type": "application/json", origin: "https://watermelon0307.github.io", ...hdr }, body: body === undefined ? undefined : JSON.stringify(body) }));
    const t = await r.text();
    return { status: r.status, j: t ? JSON.parse(t) : null, h: r.headers };
  };
  const A = { authorization: "Bearer tok-a" };

  // 還沒建資料表
  const S0 = fakeSupabase({ now: () => NOW }); delete (S0.T as any).warmth_kv;
  const g0 = await makeHandler(env, S0.fx as typeof fetch, { now: () => NOW })(new Request(BASE));
  const j0 = await g0.json();
  eq([j0.ready, /push\.sql/.test(j0.why)], [false, true], "沒建資料表：ready=false，說要先執行 push.sql");

  let r = await call("");
  eq([r.status, r.j.ready, unb64u(r.j.vapidPublicKey).length], [200, true, 65], "GET：第一次自己產生 VAPID 金鑰");
  eq(r.h.get("access-control-allow-origin"), "https://watermelon0307.github.io", "CORS 允許餘溫的網站");
  const pub1 = r.j.vapidPublicKey;
  eq(S.T.warmth_kv.length, 1, "金鑰存進資料庫（私鑰只在 Supabase）");
  const H2 = makeHandler(env, S.fx as typeof fetch, { now: () => NOW });
  eq((await (await H2(new Request(BASE))).json()).vapidPublicKey, pub1, "函式重啟後用同一組金鑰（訂閱不會失效）");
  const evil = await H(new Request(BASE, { headers: { origin: "https://evil.example.com" } }));
  eq(evil.headers.get("access-control-allow-origin"), null, "別的網站不給 CORS");

  r = await call("/subscribe", "POST", { deviceId: "dev-iphone-1", subscription: { endpoint: "https://web.push.apple.com/x1", keys: {} } });
  eq([r.status, r.j.code], [401, "auth"], "沒登入不能訂閱");
  const ua = await newUA();
  r = await call("/subscribe", "POST", { deviceId: "dev-iphone-1", subscription: { endpoint: "https://evil.example.com/x", keys: { p256dh: ua.p256dh, auth: ua.authB64 } } }, A);
  eq([r.status, r.j.code], [400, "endpoint_host"], "不認得的推播主機拒收");
  r = await call("/subscribe", "POST", { deviceId: "dev-iphone-1", subscription: { endpoint: "https://web.push.apple.com/x1", keys: { p256dh: ua.p256dh, auth: ua.authB64 } } }, A);
  eq([r.status, r.j.ok, S.T.warmth_push_subs.length], [200, true, 1], "訂閱存起來");
  r = await call("/subscribe", "POST", { deviceId: "dev-iphone-1", subscription: { endpoint: "https://web.push.apple.com/x1", keys: { p256dh: ua.p256dh, auth: ua.authB64 } } }, A);
  eq(S.T.warmth_push_subs.length, 1, "同一台再訂閱一次不會多一筆");
  const ua2 = await newUA();
  r = await call("/subscribe", "POST", { deviceId: "dev-ipad-1", subscription: { endpoint: "https://fcm.googleapis.com/fcm/send/x2", keys: { p256dh: ua2.p256dh, auth: ua2.authB64 } } }, A);
  eq(S.T.warmth_push_subs.length, 2, "第二台裝置");

  // 排程
  const items = [
    { id: "p_j1", at: NOW + 10 * 60_000, kind: "message", title: "餘溫", body: "沈硯傳了一則訊息", url: "/chat/c1", tag: "msg-shenyan" },
    { id: "p_j2", at: NOW + 3 * 3600_000, kind: "reminder", title: "餘溫", body: "沈硯有件事要提醒妳", url: "/chat/c1", tag: "rem-1" },
  ];
  r = await call("/schedule", "PUT", { deviceId: "dev-iphone-1", items });
  eq(r.status, 401, "排程要登入");
  r = await call("/schedule", "PUT", { deviceId: "dev-iphone-1", items }, A);
  eq([r.status, r.j.scheduled, r.j.subscribed], [200, 2, true], "排了兩則");
  eq(S.T.warmth_push_queue.map((x) => x.id), ["u-a:dev-iphone-1:p_j1", "u-a:dev-iphone-1:p_j2"], "伺服器的 id 帶帳號與裝置（別人猜不到也蓋不掉）");
  r = await call("/schedule", "PUT", { deviceId: "dev-iphone-1", items: [items[1]] }, A);
  eq(S.T.warmth_push_queue.map((x) => x.id), ["u-a:dev-iphone-1:p_j2"], "整批取代：沒有的就拿掉");
  S.T.warmth_push_queue.push({ id: "nudge-u-a-douyin", user_id: "u-a", device_id: null, kind: "nudge", title: "餘溫", body: "沈硯想跟妳說句話", url: "/", tag: "nudge", due_at: S.iso(NOW + 3600_000), sent_at: null, cancelled_at: null });
  r = await call("/schedule", "PUT", { deviceId: "dev-iphone-1", items: [] }, A);
  eq(S.T.warmth_push_queue.map((x) => x.id), ["nudge-u-a-douyin"], "空陣列＝清空這台的排程（收件匣排的不動）");
  r = await call("/schedule", "PUT", { deviceId: "dev-iphone-1", items: [{ ...items[0], body: "長".repeat(130) }] }, A);
  eq([r.j.scheduled, r.j.dropped], [0, 1], "內文超過 120 字拒收");
  await call("/schedule", "PUT", { deviceId: "dev-iphone-1", items }, A);
  // 記得是哪一次登入開的：重新登入後編號會換；資料庫還沒有這一欄時照常
  {
    const tok = (sid: unknown) => "h." + btoa(JSON.stringify({ sub: "u-a", session_id: sid })) + ".s", s1 = "11111111-1111-4111-8111-111111111111", s2 = "22222222-2222-4222-8222-222222222222", N = fakeSupabase({ now: () => NOW });
    const HN = makeHandler(env, (async (u: any, i: any = {}) => String(u).includes("/auth/v1/user") ? out ? new Response('{"code":"session_not_found"}', { status: 403 }) : new Response(JSON.stringify({ id: "u-a" })) : old && String(i.body || "").includes("session_id") ? new Response('{"code":"PGRST204"}', { status: 400 }) : await N.fx(u, i)) as typeof fetch, { now: () => NOW }), sub = await newUA();
    let old = false, out = false;
    const go = async (path: string, t: string, b: unknown) => { const x = await HN(new Request(BASE + path, { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + t }, body: JSON.stringify(b) })); return { status: x.status, j: await x.json() }; };
    const on = { deviceId: "dev-seat-1", subscription: { endpoint: "https://web.push.apple.com/seat", keys: { p256dh: sub.p256dh, auth: sub.authB64 } } }, seat = () => N.T.warmth_push_subs.map((x) => x.session_id);
    r = await go("/subscribe", tok(s1), on); eq([r.status, seat()], [200, [s1]], "開通知時記下是哪一次登入");
    r = await go("/schedule", tok(s2), { deviceId: "dev-seat-1", items: [] }); eq([r.j.subscribed, seat()], [true, [s2]], "重新登入後換成新的");
    r = await go("/schedule", tok("not-a-session"), { deviceId: "dev-seat-1", items: [] }); eq([r.j.subscribed, seat()], [true, [s2]], "看不懂的編號不寫進去");
    r = await go("/schedule", tok(s1), { deviceId: "dev-other-9", items: [] }); eq([r.j.subscribed, seat()], [false, [s2]], "別台的不動");
    old = true; N.T.warmth_push_subs = [];
    r = await go("/subscribe", tok(s1), on); eq([r.status, N.T.warmth_push_subs.length, "session_id" in N.T.warmth_push_subs[0]], [200, 1, false], "資料庫還沒更新：照常訂閱");
    r = await go("/schedule", tok(s1), { deviceId: "dev-seat-1", items: [] }); eq([r.status, r.j.subscribed], [200, true], "資料庫還沒更新：照常排程");
    // 在別台把它登出了：剛剛查過身分的那五分鐘裡，也不能再把通知開回來（開了就會一直收到）
    old = false; out = true; N.T.warmth_push_subs = [];
    r = await go("/subscribe", tok(s1), on); eq([r.status, seat()], [401, []], "被登出的裝置不能重新開通知");
    r = await go("/schedule", tok(s1), { deviceId: "dev-seat-1", items: [] }); eq(r.status, 401, "問過一次就知道已經登出");
  }
  // 帳號 B 不能動到帳號 A 的
  await call("/schedule", "PUT", { deviceId: "dev-iphone-1", items: [] }, { authorization: "Bearer tok-b" });
  eq(S.T.warmth_push_queue.filter((x) => x.user_id === "u-a").length, 3, "別的帳號清不掉她的排程");

  // tick
  r = await call("/tick", "POST", {});
  eq(r.status, 401, "沒有密語不能叫 tick");
  r = await call("/tick", "POST", {}, { "x-warmth-cron": "wrong-secret-0123456789" });
  eq(r.status, 401, "密語錯不能叫 tick");
  r = await call("/tick", "POST", {}, { "x-warmth-cron": S.cronSecret() });
  eq([r.status, r.j.due], [200, 0], "還沒到點：不送");
  NOW += 11 * 60_000;
  r = await call("/tick", "POST", {}, { "x-warmth-cron": S.cronSecret() });
  eq([r.j.due, r.j.sent], [1, 1], "到點：送一則給那台 iPhone");
  eq(S.pushes.length, 1, "只送給排程的那台（不送 iPad）");
  const p = S.pushes[0];
  eq([p.url, p.headers["content-encoding"], p.headers["ttl"], p.headers["topic"]], ["https://web.push.apple.com/x1", "aes128gcm", "14400", await topicOf("msg-shenyan")], "加密方式、TTL、Topic");
  ok(/^[A-Za-z0-9_-]{22}$/.test(p.headers["topic"]) && !/shenyan|msg/.test(p.headers["topic"]), "Topic 標頭只送雜湊（推播服務看不出是哪位角色）");
  ok(/^vapid t=.+, k=/.test(p.headers["authorization"]), "帶 VAPID");
  const got = JSON.parse(await uaDecrypt(ua, p.body));
  eq([got.title, got.body, got.url, got.kind, got.id], ["餘溫", "沈硯傳了一則訊息", "/chat/c1", "message", "p_j1"], "推播內容只有標題、「沈硯傳了一則訊息」與要打開的聊天");
  ok(Object.keys(got).sort().join() === "at,body,id,kind,tag,title,url,v", "沒有多帶任何欄位");
  r = await call("/tick", "POST", {}, { "x-warmth-cron": S.cronSecret() });
  eq(r.j.due, 0, "送過的不會再送");
  await call("/schedule", "PUT", { deviceId: "dev-iphone-1", items: [{ ...items[0], at: NOW - 60_000 }, items[1]] }, A);
  eq(S.T.warmth_push_queue.filter((x) => x.id === "u-a:dev-iphone-1:p_j1" && x.sent_at == null).length, 0, "頁面重送同一則（同時間）不會再排一次");

  // 收件匣排的 nudge（device_id null → 每台都送）＋ 410 刪訂閱
  NOW += 50 * 60_000;
  S.reply["https://fcm.googleapis.com/fcm/send/x2"] = 410;
  const before = S.pushes.length;
  r = await call("/tick", "POST", {}, { "x-warmth-cron": S.cronSecret() });
  eq([r.j.due, r.j.sent, r.j.gone], [1, 1, 1], "nudge 送給兩台，其中一台 410");
  eq(S.pushes.length - before, 2, "兩台都試了");
  eq(S.T.warmth_push_subs.map((s) => s.device_id), ["dev-iphone-1"], "410 的訂閱刪掉");

  // 太久沒送的不補送
  S.T.warmth_push_queue.push({ id: "u-a:dev-iphone-1:old", user_id: "u-a", device_id: "dev-iphone-1", kind: "message", title: "餘溫", body: "x", url: "/", tag: null, due_at: S.iso(NOW - 2 * 3600_000), sent_at: null, cancelled_at: null });
  r = await call("/tick", "POST", {}, { "x-warmth-cron": S.cronSecret() });
  ok(S.T.warmth_push_queue.find((x) => x.id === "u-a:dev-iphone-1:old").cancelled_at, "到點兩小時還沒送的就取消，不補送");

  // 測試推播、退訂
  r = await call("/test", "POST", { deviceId: "dev-iphone-1" }, A);
  eq(r.j.ok, true, "測試推播");
  const t = JSON.parse(await uaDecrypt(ua, S.pushes[S.pushes.length - 1].body));
  eq(t.tag, "yw-test", "測試推播的內容");
  r = await call("/unsubscribe", "POST", { deviceId: "dev-iphone-1" }, A);
  eq([r.j.ok, S.T.warmth_push_subs.length], [true, 0], "退訂");
  r = await call("/test", "POST", { deviceId: "dev-iphone-1" }, A);
  eq(r.j.code, "no_sub", "退訂後測試說還沒開通知");
  r = await call("/nope", "POST", {}, A);
  eq(r.status, 404, "沒有的路徑");
  r = await call("/subscribe", "POST", { deviceId: "../x", subscription: {} }, A);
  eq(r.j.code, "device", "裝置代號要合法");

  /* ---------- 防灌爆 ---------- */
  // 每個帳號最多 10 台訂閱：第 11 台進來刪最舊的
  const B = { authorization: "Bearer tok-b" };
  for (let i = 0; i < 12; i++) {
    const u = await newUA();
    NOW += 1000;
    await call("/subscribe", "POST", { deviceId: "dev-b-" + i, subscription: { endpoint: "https://fcm.googleapis.com/fcm/send/b" + i, keys: { p256dh: u.p256dh, auth: u.authB64 } } }, B);
  }
  const bs = S.T.warmth_push_subs.filter((x) => x.user_id === "u-b").map((x) => x.device_id);
  eq([bs.length, bs.includes("dev-b-0"), bs.includes("dev-b-1"), bs.includes("dev-b-11")], [10, false, false, true], "每個帳號最多 10 台訂閱，多的刪最舊的");
  // tick 一輪最多 100 則
  const before2 = S.pushes.length;
  for (let i = 0; i < 150; i++) S.T.warmth_push_queue.push({ id: "u-b:dev-b-11:f" + i, user_id: "u-b", device_id: "dev-b-11", kind: "message", title: "餘溫", body: "x", url: "/", tag: null, due_at: S.iso(NOW - 60_000 + i), sent_at: null, cancelled_at: null });
  r = await call("/tick", "POST", {}, { "x-warmth-cron": S.cronSecret() });
  eq([r.j.due, r.j.more, S.pushes.length - before2], [100, true, 100], "一輪最多認領並送 100 則（最早到點的先）");
  eq(S.T.warmth_push_queue.filter((x) => x.user_id === "u-b" && x.sent_at == null && x.cancelled_at == null).length, 50, "沒輪到的還沒被標成送過");
  r = await call("/tick", "POST", {}, { "x-warmth-cron": S.cronSecret() });
  eq([r.j.due, r.j.more], [50, false], "下一輪送剩下的");
  // 推播服務回 403：訂閱刪掉；一直回 400：第 5 次刪掉
  S.reply["https://fcm.googleapis.com/fcm/send/b11"] = 403;
  S.T.warmth_push_queue.push({ id: "u-b:dev-b-11:g1", user_id: "u-b", device_id: "dev-b-11", kind: "message", title: "餘溫", body: "x", url: "/", tag: null, due_at: S.iso(NOW), sent_at: null, cancelled_at: null });
  r = await call("/tick", "POST", {}, { "x-warmth-cron": S.cronSecret() });
  eq([r.j.gone, S.T.warmth_push_subs.some((x) => x.device_id === "dev-b-11")], [1, false], "推播服務回 403 的訂閱刪掉");
  S.reply["https://fcm.googleapis.com/fcm/send/b10"] = 400;
  for (let i = 0; i < 5; i++) {
    NOW += 60_000;
    S.T.warmth_push_queue.push({ id: "u-b:dev-b-10:h" + i, user_id: "u-b", device_id: "dev-b-10", kind: "message", title: "餘溫", body: "x", url: "/", tag: null, due_at: S.iso(NOW), sent_at: null, cancelled_at: null });
    await call("/tick", "POST", {}, { "x-warmth-cron": S.cronSecret() });
  }
  eq(S.T.warmth_push_subs.some((x) => x.device_id === "dev-b-10"), false, "一直送不出去（400）的訂閱第 5 次刪掉");
  // 名單：WARMTH_USERS 有填就只讓名單上的帳號用
  const envL = { get: (k: string) => ({ SUPABASE_URL: "https://proj.supabase.co", SUPABASE_SECRET_KEYS: '{"default":"sb_secret_TEST"}', SUPABASE_PUBLISHABLE_KEYS: '{"default":"sb_publishable_TEST"}', WARMTH_USERS: "u-a" } as Record<string, string>)[k] };
  const HL = makeHandler(envL, S.fx as typeof fetch, { now: () => NOW });
  const callL = async (path: string, hdr: Record<string, string>, b: unknown) => { const x = await HL(new Request(BASE + path, { method: "POST", headers: { "content-type": "application/json", origin: "https://watermelon0307.github.io", ...hdr }, body: JSON.stringify(b) })); return { status: x.status, j: await x.json() }; };
  const ub = await newUA();
  r = await callL("/subscribe", B, { deviceId: "dev-b-x", subscription: { endpoint: "https://fcm.googleapis.com/fcm/send/bx", keys: { p256dh: ub.p256dh, auth: ub.authB64 } } });
  eq([r.status, r.j.code], [403, "not_allowed"], "WARMTH_USERS 以外的帳號不能訂閱");
  r = await callL("/unsubscribe", B, { deviceId: "dev-b-x" });
  eq(r.status, 200, "退訂不受名單限制");
  r = await callL("/subscribe", A, { deviceId: "dev-a-x", subscription: { endpoint: "https://fcm.googleapis.com/fcm/send/ax", keys: { p256dh: ub.p256dh, auth: ub.authB64 } } });
  eq(r.status, 200, "名單上的帳號照常訂閱");
} catch (e) { failN++; fails.push("路由測試丟錯：" + String((e as Error)?.stack || e)); }

console.log((failN ? "✗ " : "✓ ") + "push 函式  " + pass + " 過" + (failN ? "、" + failN + " 失敗" : ""));
fails.forEach((f) => console.log("    " + f));
if (failN) (globalThis as any).process ? (globalThis as any).process.exit(1) : (globalThis as any).Deno.exit(1);
