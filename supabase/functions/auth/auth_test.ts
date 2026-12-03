// 登入函式的測試：不連網、不用真的 Supabase，也不會真的發簡訊。
//   node supabase/functions/auth/auth_test.ts      （Node 22.6 以上，直接跑 TypeScript）
// 內容：阿里雲／騰訊雲簽章對官方文件的範例值、手機號整理、
//       假的 PostgREST＋Auth＋簡訊商＋微信／QQ 跑一遍每條路（發碼、頻率限制、驗證、建帳號、綁定、
//       同一台裝置跳轉、另一台裝置掃碼確認、別人拿走 ticket 也換不到登入、state 不能重用、解除綁定）。
// 資料庫裡那兩個函式（warmth_auth_otp_issue／try）在這裡用 JS 照同樣的規則模擬；SQL 本身另外在 Postgres 16 跑過。
import { aliyunSign, tc3Auth, normPhone, maskPhone, parseLoose, deviceLabel, safeReturn, sha256hex, makeHandler } from "./index.ts";

let pass = 0, failN = 0;
const fails: string[] = [];
function ok(c: unknown, m: string) { if (c) pass++; else { failN++; fails.push(m); } }
function eq(a: unknown, b: unknown, m: string) { const x = JSON.stringify(a), y = JSON.stringify(b); if (x === y) pass++; else { failN++; fails.push(m + "\n    實際：" + x + "\n    應該：" + y); } }

/* ---------- 1. 簽章：官方文件的範例 ---------- */
{
  const p = { AccessKeyId: "testId", Action: "SendSms", Format: "XML", OutId: "123", PhoneNumbers: "15300000001", RegionId: "cn-hangzhou", SignName: "阿里云短信测试专用", SignatureMethod: "HMAC-SHA1", SignatureNonce: "45e25e9b-0a6f-4070-8c85-2956eda1b466", SignatureVersion: "1.0", TemplateCode: "SMS_71390007", TemplateParam: '{"customer":"test"}', Timestamp: "2017-07-12T02:42:19Z", Version: "2017-05-25" };
  eq(await aliyunSign(p, "testSecret"), "zJDF+Lrzhj/ThnlvIToysFRq6t4=", "阿里雲簡訊文件的簽章範例");
  const payload = '{"Limit": 1, "Filters": [{"Values": ["\\u672a\\u547d\\u540d"], "Name": "instance-name"}]}';
  // 騰訊雲 TC3：照官方文件的步驟，用 node:crypto 另外算一次來對照（這裡不放文件裡那組範例金鑰：
  // 它長得像真的金鑰，會被 GitHub 的金鑰掃描擋下來。開發時已經用那組範例對過，結果一致）。
  const { createHash, createHmac } = await import("node:crypto");
  const sid = "test-secret-id", skey = "test-secret-key", ts = 1551113065, date = "2019-02-25", host = "cvm.tencentcloudapi.com", ct = "application/json; charset=utf-8";
  const canon = ["POST", "/", "", "content-type:" + ct + "\nhost:" + host + "\n", "content-type;host", createHash("sha256").update(payload).digest("hex")].join("\n");
  const scope = date + "/cvm/tc3_request";
  const toSign = ["TC3-HMAC-SHA256", String(ts), scope, createHash("sha256").update(canon).digest("hex")].join("\n");
  const hm = (k: string | Buffer, m: string) => createHmac("sha256", k).update(m).digest();
  const sig = createHmac("sha256", hm(hm(hm("TC3" + skey, date), "cvm"), "tc3_request")).update(toSign).digest("hex");
  const a = await tc3Auth({ secretId: sid, secretKey: skey, service: "cvm", host, payload, timestamp: ts, contentType: ct });
  eq(a, "TC3-HMAC-SHA256 Credential=" + sid + "/" + scope + ", SignedHeaders=content-type;host, Signature=" + sig, "騰訊雲 TC3 簽章和照文件步驟另外算的一致");
}

/* ---------- 2. 手機號 ---------- */
{
  eq(normPhone("+86 138 0013 8000"), { phone: "+8613800138000", region: "86" }, "中國 +86");
  eq(normPhone("13800138000"), { phone: "+8613800138000", region: "86" }, "中國不寫區碼");
  eq(normPhone("0912-345-678"), { phone: "+886912345678", region: "886" }, "台灣 09 開頭");
  eq(normPhone("+8860912345678"), { phone: "+886912345678", region: "886" }, "台灣 +886 後面多打一個 0");
  eq(normPhone("+886912345678"), { phone: "+886912345678", region: "886" }, "台灣 +886");
  eq(normPhone("+852 6123 4567"), { phone: "+85261234567", region: "852" }, "香港 +852");
  eq(normPhone("0085291234567"), { phone: "+85291234567", region: "852" }, "00 開頭的國際碼");
  eq(normPhone("61234567"), { phone: "+85261234567", region: "852" }, "香港不寫區碼");
  ok("error" in normPhone("+14155550100"), "美國號碼不收");
  ok("error" in normPhone("+8612345678901"), "中國號碼第二碼不對");
  ok("error" in normPhone("+85221234567"), "香港市話不收");
  ok("error" in normPhone("+886212345678"), "台灣市話不收");
  ok("error" in normPhone("+8613800138000", ["852", "886"]), "沒開放的區碼");
  ok("error" in normPhone("abc"), "亂打");
  ok("error" in normPhone("+86138001380001"), "多一碼");
  eq(maskPhone("+8613800138000"), "+86 138****8000", "遮罩：中國");
  eq(maskPhone("+85261234567"), "+852 61****67", "遮罩：香港");
  eq(maskPhone("+886912345678"), "+886 912****5678", "遮罩：台灣");
  eq(parseLoose('callback( {"client_id":"1","openid":"ABC"} );'), { client_id: "1", openid: "ABC" }, "QQ 的 JSONP");
  eq(parseLoose("access_token=FE04&expires_in=7776000&refresh_token=88E4"), { access_token: "FE04", expires_in: "7776000", refresh_token: "88E4" }, "QQ 的 a=b&c=d");
  eq(parseLoose('{"access_token":"x"}'), { access_token: "x" }, "一般 JSON");
  eq(parseLoose("<html>oops</html>"), {}, "看不懂的回應");
  eq(deviceLabel("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"), "Windows · Chrome", "裝置說法");
  eq(deviceLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 MicroMessenger/8.0"), "iPhone · 微信", "微信裡");
  const O = ["https://watermelon0307.github.io"], F = "https://watermelon0307.github.io/intro/";
  eq(safeReturn("https://watermelon0307.github.io/intro/?next=%2F#x", O, F), "https://watermelon0307.github.io/intro/?next=%2F", "回站內，去掉 #");
  eq(safeReturn("https://evil.example/intro/", O, F), F, "別的網站不行");
  eq(safeReturn("https://watermelon0307.github.io.evil.example/", O, F), F, "長得像的網域不行");
  eq(safeReturn("javascript:alert(1)", O, F), F, "不是 https");
  eq(safeReturn("https://user:pw@watermelon0307.github.io/", O, F), F, "夾帶帳密的網址不行");
}

/* ---------- 3. 假的世界 ---------- */
type Row = Record<string, any>;
function world(envExtra: Record<string, string> = {}) {
  let t = Date.parse("2026-12-03T10:00:00Z");
  const T: Record<string, Row[]> = { warmth_auth_identities: [], warmth_auth_otp: [], warmth_auth_sms_log: [], warmth_auth_tickets: [] };
  const users: Row[] = [];
  const links: Record<string, string> = {};          // token_hash → email
  const sms: { provider: string; to: string; code: string; raw: string }[] = [];
  const logs: string[] = [];
  const calls: string[] = [];
  const tokensOf: Record<string, string> = {};        // 使用者的登入憑證（假的 JWT）→ uid
  let seq = 0, smsFail = false, captchaPass = true;
  const J = (status: number, body: unknown) => status === 204 ? new Response(null, { status }) : new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  const env: Record<string, string> = { SUPABASE_URL: "https://proj.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "eyJ.service.key", SUPABASE_ANON_KEY: "anon", ...envExtra };

  function match(row: Row, sp: URLSearchParams): boolean {
    for (const [k, v] of sp) {
      if (k === "select" || k === "order") continue;
      const val = row[k];
      if (v.startsWith("eq.")) { if (String(val) !== v.slice(3)) return false; }
      else if (v.startsWith("gt.")) { if (!(String(val) > v.slice(3))) return false; }
      else if (v.startsWith("in.(")) { const set = v.slice(4, -1).split(",").map((x) => x.replace(/^"|"$/g, "")); if (!set.includes(String(val))) return false; }
      else throw new Error("假 PostgREST 看不懂：" + k + "=" + v);
    }
    return true;
  }
  const keyOf: Record<string, string[]> = { warmth_auth_identities: ["provider", "subject"], warmth_auth_otp: ["phone"], warmth_auth_tickets: ["ticket_hash"] };

  const fx = (async (input: any, init: any = {}) => {
    const u = new URL(String(input)), method = (init.method || "GET").toUpperCase(), bodyText = typeof init.body === "string" ? init.body : "";
    calls.push(method + " " + u.host + u.pathname);
    const H = (n: string) => { const h = init.headers || {}; const k = Object.keys(h).find((x) => x.toLowerCase() === n.toLowerCase()); return k ? String(h[k]) : ""; };
    if (u.host === "proj.supabase.co") {
      if (u.pathname === "/auth/v1/user") { const uid = tokensOf[H("authorization").replace(/^Bearer /, "")]; return uid ? J(200, { id: uid }) : J(401, { msg: "bad" }); }
      if (H("apikey") !== "eyJ.service.key") return J(401, { message: "需要服務金鑰" });
      if (u.pathname === "/auth/v1/admin/users" && method === "POST") {
        const b = JSON.parse(bodyText);
        if (users.some((x) => x.email === b.email)) return J(422, { msg: "dup" });
        const nu = { id: "u" + (++seq), email: b.email, user_metadata: b.user_metadata || {}, app_metadata: b.app_metadata || {}, email_confirmed: !!b.email_confirm };
        users.push(nu); return J(200, nu);
      }
      const mu = /^\/auth\/v1\/admin\/users\/([\w-]+)$/.exec(u.pathname);
      if (mu) {
        const i = users.findIndex((x) => x.id === mu[1]);
        if (i < 0) return J(404, { msg: "no user" });
        if (method === "DELETE") { const [gone] = users.splice(i, 1); T.warmth_auth_identities = T.warmth_auth_identities.filter((x) => x.user_id !== gone.id); return J(200, {}); }
        return J(200, users[i]);
      }
      if (u.pathname === "/auth/v1/admin/generate_link") {
        const b = JSON.parse(bodyText), usr = users.find((x) => x.email === b.email);
        if (!usr || b.type !== "magiclink") return J(404, { msg: "no user" });
        const th = "th_" + (++seq); links[th] = usr.email;
        return J(200, { ...usr, hashed_token: th, verification_type: "magiclink" });
      }
      if (u.pathname === "/rest/v1/rpc/warmth_auth_otp_issue") {
        const a = JSON.parse(bodyText), L = T.warmth_auth_sms_log, ago = (ms: number) => t - ms;
        const mine = L.filter((x) => x.phone === a.p_phone), last = mine.length ? Math.max(...mine.map((x) => x.at)) : 0;
        if (last && last > ago(a.p_cooldown * 1000)) return J(200, JSON.stringify("cooldown:" + Math.max(1, Math.ceil((last + a.p_cooldown * 1000 - t) / 1000))));
        if (mine.filter((x) => x.at > ago(3600_000)).length >= a.p_phone_hour) return J(200, '"phone_hour"');
        if (mine.filter((x) => x.at > ago(86400_000)).length >= a.p_phone_day) return J(200, '"phone_day"');
        if (a.p_ip) {
          const ipL = L.filter((x) => x.ip === a.p_ip);
          if (ipL.filter((x) => x.at > ago(3600_000)).length >= a.p_ip_hour) return J(200, '"ip_hour"');
          if (ipL.filter((x) => x.at > ago(86400_000)).length >= a.p_ip_day) return J(200, '"ip_day"');
        }
        if (L.filter((x) => x.at > ago(86400_000)).length >= a.p_global_day) return J(200, '"global_day"');
        L.push({ phone: a.p_phone, ip: a.p_ip, at: t });
        T.warmth_auth_otp = T.warmth_auth_otp.filter((x) => x.phone !== a.p_phone).concat([{ phone: a.p_phone, code_hash: a.p_hash, attempts: 0, exp: t + a.p_ttl * 1000 }]);
        return J(200, '"ok"');
      }
      if (u.pathname === "/rest/v1/rpc/warmth_auth_otp_try") {
        const a = JSON.parse(bodyText), r = T.warmth_auth_otp.find((x) => x.phone === a.p_phone), drop = () => { T.warmth_auth_otp = T.warmth_auth_otp.filter((x) => x.phone !== a.p_phone); };
        if (!r) return J(200, '"none"');
        if (r.exp < t) { drop(); return J(200, '"expired"'); }
        if (r.attempts >= a.p_max) { drop(); return J(200, '"locked"'); }
        if (r.code_hash === a.p_hash) { drop(); return J(200, '"ok"'); }
        if (r.attempts + 1 >= a.p_max) { drop(); return J(200, '"locked"'); }
        r.attempts++; return J(200, JSON.stringify("bad:" + (a.p_max - r.attempts)));
      }
      const mt = /^\/rest\/v1\/(\w+)$/.exec(u.pathname);
      if (mt && T[mt[1]]) {
        const name = mt[1], prefer = H("prefer"), rep = /return=representation/.test(prefer);
        if (method === "GET") return J(200, T[name].filter((r) => match(r, u.searchParams)));
        if (method === "POST") {
          const rowsIn: Row[] = [].concat(JSON.parse(bodyText)), out: Row[] = [];
          for (const r of rowsIn) {
            const dup = T[name].some((x) => keyOf[name].every((k) => x[k] === r[k]));
            if (dup) { if (/ignore-duplicates/.test(prefer)) continue; return J(409, { code: "23505" }); }
            const nr = { id: "r" + (++seq), created_at: new Date(t).toISOString(), ...r }; T[name].push(nr); out.push(nr);
          }
          return rep ? J(201, out) : J(201, "");
        }
        if (method === "PATCH") { const hit = T[name].filter((r) => match(r, u.searchParams)); hit.forEach((r) => Object.assign(r, JSON.parse(bodyText))); return rep ? J(200, hit) : J(204, ""); }
        if (method === "DELETE") { T[name] = T[name].filter((r) => !match(r, u.searchParams)); return J(204, ""); }
      }
      return J(404, { message: "假 Supabase 沒有 " + u.pathname });
    }
    if (u.host === "dysmsapi.aliyuncs.com") {
      const sp = u.searchParams, p: Record<string, string> = {}; for (const [k, v] of sp) if (k !== "Signature") p[k] = v;
      if ((await aliyunSign(p, env.ALIYUN_ACCESS_KEY_SECRET)) !== sp.get("Signature")) return J(400, { Code: "SignatureDoesNotMatch" });
      if (smsFail) return J(200, { Code: "isv.BUSINESS_LIMIT_CONTROL", Message: "觸發流控" });
      sms.push({ provider: "aliyun", to: sp.get("PhoneNumbers")!, code: JSON.parse(sp.get("TemplateParam")!).code, raw: sp.get("SignName") + "|" + sp.get("TemplateCode") });
      return J(200, { Code: "OK", Message: "OK", BizId: "1" });
    }
    if (u.host === "sms.tencentcloudapi.com") {
      const want = await tc3Auth({ secretId: env.TENCENT_SECRET_ID, secretKey: env.TENCENT_SECRET_KEY, service: "sms", host: u.host, payload: bodyText, timestamp: Number(H("X-TC-Timestamp")), contentType: H("Content-Type") });
      if (want !== H("Authorization")) return J(200, { Response: { Error: { Code: "AuthFailure.SignatureFailure", Message: "簽章不對" } } });
      const b = JSON.parse(bodyText);
      sms.push({ provider: "tencent", to: b.PhoneNumberSet[0], code: b.TemplateParamSet[0], raw: (b.SignName || "") + "|" + b.TemplateId + "|" + b.TemplateParamSet.join(",") + "|" + H("X-TC-Region") });
      return J(200, { Response: { SendStatusSet: [{ Code: "Ok", Message: "send success" }] } });
    }
    if (u.host === "api.twilio.com") {
      if (H("Authorization") !== "Basic " + btoa(env.TWILIO_ACCOUNT_SID + ":" + env.TWILIO_AUTH_TOKEN)) return J(401, { code: 20003, message: "auth" });
      const f = new URLSearchParams(bodyText), m = /(\d{6})/.exec(f.get("Body") || "");
      sms.push({ provider: "twilio", to: f.get("To")!, code: m ? m[1] : "", raw: f.get("Body") + "|" + (f.get("From") || f.get("MessagingServiceSid")) });
      return J(201, { sid: "SM1", status: "queued" });
    }
    if (u.host === "challenges.cloudflare.com") return J(200, { success: captchaPass && new URLSearchParams(bodyText).get("response") === "good" });
    if (u.host === "graph.qq.com") {
      if (u.pathname === "/oauth2.0/token") return new Response(u.searchParams.get("code") === "qqcode-" + u.searchParams.get("client_id") && u.searchParams.get("client_secret") === env.QQ_APPKEY ? JSON.stringify({ access_token: "QQTOKEN", expires_in: 7776000 }) : 'callback( {"error":100020,"error_description":"code is reused error"} );');
      if (u.pathname === "/oauth2.0/me") return new Response('callback( {"client_id":"' + env.QQ_APPID + '","openid":"QQOPEN1","unionid":"QQUNION1"} );');
      if (u.pathname === "/user/get_user_info") return J(200, { ret: 0, nickname: "西瓜‮", figureurl_qq_2: "http://thirdqq.qlogo.cn/g?b=oidb&k=abc&s=100" });
    }
    if (u.host === "api.weixin.qq.com") {
      const mp = u.searchParams.get("appid") === env.WECHAT_MP_APPID;
      if (u.pathname === "/sns/oauth2/access_token") return u.searchParams.get("code") === "wxcode" ? J(200, { access_token: "WXTOKEN", openid: mp ? "WXOPEN_MP" : "WXOPEN_WEB", unionid: "WXUNION1" }) : J(200, { errcode: 40029, errmsg: "invalid code" });
      if (u.pathname === "/sns/userinfo") return J(200, { openid: u.searchParams.get("openid"), nickname: "小西瓜", headimgurl: "https://thirdwx.qlogo.cn/mmopen/abc/132" });
    }
    throw new Error("測試裡沒有準備這個網址：" + u.host + u.pathname);
  }) as unknown as typeof fetch;

  const handler = makeHandler({ get: (k) => env[k] }, fx, { now: () => t, log: (s) => logs.push(s) });
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const r = await handler(new Request("https://proj.supabase.co/functions/v1/auth" + path, { method, body: body === undefined ? undefined : JSON.stringify(body), redirect: "manual",
      headers: { origin: "https://watermelon0307.github.io", "cf-connecting-ip": "1.2.3.4", "user-agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36", ...(body === undefined ? {} : { "content-type": "application/json" }), ...headers } }));
    const text = await r.text(); let data: any = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return { status: r.status, data, loc: r.headers.get("location") || "", cors: r.headers.get("access-control-allow-origin") || "" };
  };
  return { T, users, links, sms, logs, calls, env, call, tokensOf, tick: (ms: number) => { t += ms; }, set: (o: { smsFail?: boolean; captchaPass?: boolean }) => { if (o.smsFail !== undefined) smsFail = o.smsFail; if (o.captchaPass !== undefined) captchaPass = o.captchaPass; } };
}
const ALI = { SMS_PROVIDER: "aliyun", ALIYUN_ACCESS_KEY_ID: "ak", ALIYUN_ACCESS_KEY_SECRET: "sk", ALIYUN_SMS_SIGN: "餘溫", ALIYUN_SMS_TEMPLATE: "SMS_1" };
const frag = (loc: string) => new URLSearchParams(loc.split("#")[1] || "");

/* ---------- 4. 沒設定時照實說沒開 ---------- */
{
  const w = world();
  const i = await w.call("GET", "");
  eq([i.status, i.data.ready, i.data.phone.regions, i.data.wechat.on, i.data.qq.on, i.data.captcha], [200, true, [], false, false, null], "什麼都沒填：三種方式都回報沒開");
  eq(i.cors, "https://watermelon0307.github.io", "正式網站可以呼叫");
  const s = await w.call("POST", "/phone/send", { phone: "+8613800138000" });
  eq([s.status, s.data.code], [503, "region_off"], "簡訊沒開通就不發");
  eq((await w.call("POST", "/oauth/start", { provider: "qq" })).data.code, "off", "QQ 沒開通");
  eq((await w.call("GET", "", undefined, { origin: "https://evil.example" })).cors, "", "別的網站拿不到 CORS");
  const none = makeHandler({ get: () => undefined });
  const r = await none(new Request("https://x/functions/v1/auth/phone/send", { method: "POST", body: "{}" }));
  eq(r.status, 503, "連服務金鑰都沒有：503");
}

/* ---------- 5. 手機號：發碼、頻率、驗證、建帳號 ---------- */
{
  const w = world({ ...ALI, SMS_ROUTE: "852:twilio,886:tencent", TWILIO_ACCOUNT_SID: "AC1", TWILIO_AUTH_TOKEN: "tok", TWILIO_FROM: "+15005550006",
    TENCENT_SECRET_ID: "tid", TENCENT_SECRET_KEY: "tkey", TENCENT_SMS_APPID: "1400", TENCENT_SMS_SIGN: "餘溫", TENCENT_SMS_TEMPLATE: "100", TENCENT_SMS_TEMPLATE_INTL: "200", TENCENT_SMS_PARAMS: "code,minutes" });
  eq((await w.call("GET", "")).data.phone.regions, ["86", "852", "886"], "三個地區都開");
  const s1 = await w.call("POST", "/phone/send", { phone: "138 0013 8000" });
  eq([s1.status, s1.data.ok, s1.data.cooldown, s1.data.to], [200, true, 60, "+86 138****8000"], "發碼成功");
  eq([w.sms.length, w.sms[0].provider, w.sms[0].to, w.sms[0].raw], [1, "aliyun", "13800138000", "餘溫|SMS_1"], "中國走阿里雲，簽章對、號碼不帶區碼");
  ok(/^\d{6}$/.test(w.sms[0].code), "驗證碼是 6 位數字");
  ok(!JSON.stringify(w.T.warmth_auth_otp).includes(w.sms[0].code), "資料庫裡沒有明碼的驗證碼");
  const s2 = await w.call("POST", "/phone/send", { phone: "+8613800138000" });
  eq([s2.status, s2.data.code, s2.data.cooldown], [429, "cooldown", 60], "60 秒內不能再發");
  eq(w.sms.length, 1, "被擋的那次沒有送簡訊");
  // 錯的碼
  const wrong = w.sms[0].code === "000000" ? "111111" : "000000";
  const v1 = await w.call("POST", "/phone/verify", { phone: "+8613800138000", code: wrong });
  eq([v1.status, v1.data.code, v1.data.left], [400, "wrong", 4], "錯一次：還剩 4 次");
  eq((await w.call("POST", "/phone/verify", { phone: "+8613800138000", code: "12" })).data.code, "code", "不是 6 位數");
  // 對的碼
  const v2 = await w.call("POST", "/phone/verify", { phone: "13800138000", code: w.sms[0].code });
  eq([v2.status, v2.data.ok, v2.data.isNew, !!v2.data.token_hash], [200, true, true, true], "驗證成功，新帳號，拿到一次性登入憑證");
  eq(w.users.length, 1, "建了一個帳號");
  ok(/^phone\.[0-9a-f]{24}@id\.warmth\.invalid$/.test(w.users[0].email), "內部信箱是亂數，不含手機號");
  eq([w.users[0].user_metadata.warmth_via, w.users[0].user_metadata.warmth_label], ["phone", "+86 138****8000"], "帳號上記著登入方式與遮罩後的號碼");
  eq(w.links[v2.data.token_hash], w.users[0].email, "登入憑證是發給這個帳號的");
  eq(w.T.warmth_auth_identities.map((x) => [x.provider, x.subject, x.user_id]), [["phone", "+8613800138000", w.users[0].id]], "手機號對到帳號");
  const v3 = await w.call("POST", "/phone/verify", { phone: "+8613800138000", code: w.sms[0].code });
  eq([v3.status, v3.data.code], [400, "expired"], "同一組驗證碼不能用第二次");
  // 再登入一次：同一個帳號
  w.tick(61_000);
  await w.call("POST", "/phone/send", { phone: "+8613800138000" });
  const v4 = await w.call("POST", "/phone/verify", { phone: "+8613800138000", code: w.sms[1].code });
  eq([v4.data.ok, v4.data.isNew, w.users.length], [true, false, 1], "第二次登入是同一個帳號，不是新帳號");
  // 錯 5 次作廢
  w.tick(61_000);
  await w.call("POST", "/phone/send", { phone: "+8613800138000" });
  const good = w.sms[2].code, bad = good === "999999" ? "888888" : "999999";
  const seen: string[] = [];
  for (let i = 0; i < 5; i++) seen.push((await w.call("POST", "/phone/verify", { phone: "+8613800138000", code: bad })).data.code);
  eq(seen, ["wrong", "wrong", "wrong", "wrong", "locked"], "錯 5 次作廢");
  eq((await w.call("POST", "/phone/verify", { phone: "+8613800138000", code: good })).data.code, "expired", "作廢後對的碼也不行");
  // 過期
  w.tick(61_000);
  await w.call("POST", "/phone/send", { phone: "+8613800138000" });
  w.tick(301_000);
  eq((await w.call("POST", "/phone/verify", { phone: "+8613800138000", code: w.sms[3].code })).data.code, "expired", "超過 5 分鐘過期");
  // 一小時 5 則
  w.tick(61_000);
  eq((await w.call("POST", "/phone/send", { phone: "+8613800138000" })).status, 200, "第 5 則");
  w.tick(61_000);
  eq((await w.call("POST", "/phone/send", { phone: "+8613800138000" })).data.code, "phone_hour", "同一個號碼一小時最多 5 則");
  // 香港走 Twilio、台灣走騰訊雲（國際範本、不帶簽名、新加坡區）
  const hk = await w.call("POST", "/phone/send", { phone: "+852 6123 4567" }, { "cf-connecting-ip": "5.5.5.5" });
  eq([hk.status, w.sms[w.sms.length - 1].provider, w.sms[w.sms.length - 1].to], [200, "twilio", "+85261234567"], "香港走 Twilio");
  ok(/【餘溫】驗證碼 \d{6}，5 分鐘內有效/.test(w.sms[w.sms.length - 1].raw), "港台簡訊是繁體");
  const tw = await w.call("POST", "/phone/send", { phone: "0912345678" }, { "cf-connecting-ip": "5.5.5.6" });
  const last = w.sms[w.sms.length - 1];
  eq([tw.status, last.provider, last.to], [200, "tencent", "+886912345678"], "台灣走騰訊雲，簽章對");
  eq(last.raw, "|200|" + last.code + ",5|ap-singapore", "騰訊雲港台：國際範本、沒有簽名、兩個變數、新加坡區");
  eq((await w.call("POST", "/phone/send", { phone: "+14155550100" })).data.code, "region", "其他國家不收");
  ok(!w.logs.some((l) => l.includes("13800138000")), "紀錄裡沒有完整的手機號");
}

/* ---------- 6. 同一個 IP 一小時 10 則、全站上限、簡訊商失敗、人機驗證 ---------- */
{
  const w = world({ ...ALI, SMS_DAILY_MAX: "12" });
  const res: number[] = [];
  for (let i = 0; i < 12; i++) { res.push((await w.call("POST", "/phone/send", { phone: "+86138001380" + String(10 + i) })).status); w.tick(11_000); }   // 每分鐘 6 次的粗限制，所以隔 11 秒
  eq(res, [200, 200, 200, 200, 200, 200, 200, 200, 200, 200, 429, 429], "同一個 IP 一小時最多 10 個號碼");
  eq((await w.call("POST", "/phone/send", { phone: "+8613800138030" }, { "cf-connecting-ip": "9.9.9.1" })).status, 200, "換一個 IP 可以（第 11 則）");
  eq((await w.call("POST", "/phone/send", { phone: "+8613800138031" }, { "cf-connecting-ip": "9.9.9.2" })).status, 200, "第 12 則");
  const g = await w.call("POST", "/phone/send", { phone: "+8613800138032" }, { "cf-connecting-ip": "9.9.9.3" });
  eq([g.status, g.data.code], [429, "global"], "全站一天的上限");
}
{
  const w = world(ALI);
  const burst: number[] = [];
  for (let i = 0; i < 8; i++) burst.push((await w.call("POST", "/phone/send", { phone: "+86138001381" + String(10 + i) })).status);
  eq(burst.filter((x) => x === 200).length, 6, "同一個 IP 一分鐘內連打：只放 6 次");
  w.set({ smsFail: true });
  const f = await w.call("POST", "/phone/send", { phone: "+8613900139000" }, { "cf-connecting-ip": "7.7.7.7" });
  eq([f.status, f.data.code], [502, "sms"], "簡訊商拒絕：回報送不出去");
  eq(w.T.warmth_auth_otp.filter((x) => x.phone === "+8613900139000").length, 0, "沒送出去的驗證碼不留著");
  ok(w.logs.some((l) => /簡訊送不出去.*isv\.BUSINESS_LIMIT_CONTROL/.test(l) && l.includes("+86 139****9000")), "紀錄裡有簡訊商的錯誤碼（號碼遮罩）");
}
{
  const w = world({ ...ALI, TURNSTILE_SITE_KEY: "site", TURNSTILE_SECRET: "sec" });
  eq((await w.call("GET", "")).data.captcha, { provider: "turnstile", siteKey: "site" }, "有設人機驗證就告訴網頁");
  eq((await w.call("POST", "/phone/send", { phone: "+8613800138000" })).data.code, "captcha", "沒帶人機驗證不發");
  eq((await w.call("POST", "/phone/send", { phone: "+8613800138000", captcha: "bad" })).data.code, "captcha", "人機驗證沒過不發");
  eq(w.sms.length, 0, "都沒有送簡訊");
  eq((await w.call("POST", "/phone/send", { phone: "+8613800138000", captcha: "good" })).status, 200, "過了才發");
}
{
  const w = world({ SMS_PROVIDER: "log" });
  eq((await w.call("POST", "/phone/send", { phone: "+85261234567" })).status, 200, "測試模式：不送簡訊");
  const m = /驗證碼是 (\d{6})/.exec(w.logs.join("\n"));
  ok(m, "測試模式的驗證碼只寫在函式紀錄裡");
  const v = await w.call("POST", "/phone/verify", { phone: "+85261234567", code: m![1] });
  ok(v.data.ok && !("devCode" in v.data), "測試模式也照樣驗證；回應裡不會有驗證碼");
}

/* ---------- 7. QQ：同一台裝置跳轉 ---------- */
const QQ = { QQ_APPID: "1010", QQ_APPKEY: "qqkey" };
{
  const w = world(QQ);
  eq((await w.call("GET", "")).data.qq, { on: true, qr: true }, "QQ 開了");
  const st = await w.call("POST", "/oauth/start", { provider: "qq", returnTo: "https://watermelon0307.github.io/intro/?next=%2F" });
  eq([st.status, st.data.expiresIn, !!st.data.ticket], [200, 300, true], "開始登入");
  ok(st.data.qrcode_content.startsWith("https://proj.supabase.co/functions/v1/auth/oauth/go?s=") && !st.data.qrcode_content.includes("&d="), "QR Code 的內容不含「同一台裝置」憑證");
  ok(!JSON.stringify(w.T.warmth_auth_tickets).includes(st.data.ticket), "資料庫裡只有 ticket 的雜湊");
  eq((await w.call("POST", "/oauth/check", { ticket: st.data.ticket })).data.status, "pending", "還沒掃：pending");
  const go = await w.call("GET", st.data.url.replace("https://proj.supabase.co/functions/v1/auth", ""));
  const au = new URL(go.loc);
  eq([go.status, au.origin + au.pathname, au.searchParams.get("client_id"), au.searchParams.get("redirect_uri"), au.searchParams.get("response_type")], [302, "https://graph.qq.com/oauth2.0/authorize", "1010", "https://proj.supabase.co/functions/v1/auth/oauth/cb/qq", "code"], "帶去 QQ 互聯的授權頁");
  const state = au.searchParams.get("state")!;
  eq((await w.call("POST", "/oauth/check", { ticket: st.data.ticket })).data.status, "scanned", "授權中：scanned");
  const cb = await w.call("GET", "/oauth/cb/qq?code=qqcode-1010&state=" + state);
  ok(cb.status === 302 && cb.loc.startsWith("https://watermelon0307.github.io/intro/?next=%2F#warmth_login="), "授權後回到原本那一頁，憑證放在 # 後面");
  const grant = frag(cb.loc).get("warmth_login")!;
  // 別人只有 ticket（沒有回到網站時的憑證）換不到登入
  const steal = await w.call("POST", "/oauth/check", { ticket: st.data.ticket });
  eq([steal.data.status, "token_hash" in steal.data], ["scanned", false], "只有 ticket 沒有 grant：拿不到登入");
  eq((await w.call("POST", "/oauth/check", { ticket: st.data.ticket, grant: "x".repeat(30) })).data.status, "scanned", "grant 不對也拿不到");
  const done = await w.call("POST", "/oauth/check", { ticket: st.data.ticket, grant });
  eq([done.data.status, done.data.isNew, done.data.user, !!done.data.token_hash], ["success", true, { name: "西瓜" }, true], "ticket＋grant：登入成功，暱稱裡的控制字元去掉了");
  eq(w.users[0].user_metadata.avatar_url, "https://thirdqq.qlogo.cn/g?b=oidb&k=abc&s=100", "頭像網址改成 https");
  eq(w.T.warmth_auth_identities.map((x) => x.subject).sort(), ["o:1010:QQOPEN1", "u:QQUNION1"], "openid 與 unionid 都記下來");
  eq((await w.call("POST", "/oauth/check", { ticket: st.data.ticket, grant })).data.status, "expired", "同一張 ticket 不能換第二次");
  const replay = await w.call("GET", "/oauth/cb/qq?code=qqcode-1010&state=" + state);
  ok(frag(replay.loc).get("error") === "expired", "同一個 state 不能重用");
  ok(!w.calls.some((c) => /graph\.qq\.com/.test(c) && w.calls.indexOf(c) > w.calls.lastIndexOf("GET graph.qq.com/user/get_user_info")), "重用 state 時沒有再去問 QQ");
  // 第二次登入：同一個帳號
  const st2 = await w.call("POST", "/oauth/start", { provider: "qq", returnTo: "https://evil.example/x" });
  const go2 = await w.call("GET", st2.data.url.replace("https://proj.supabase.co/functions/v1/auth", ""));
  const cb2 = await w.call("GET", "/oauth/cb/qq?code=qqcode-1010&state=" + new URL(go2.loc).searchParams.get("state"));
  ok(cb2.loc.startsWith("https://watermelon0307.github.io/intro/#warmth_login="), "returnTo 是別的網站：改回預設的登入頁");
  const done2 = await w.call("POST", "/oauth/check", { ticket: st2.data.ticket, grant: frag(cb2.loc).get("warmth_login") });
  eq([done2.data.status, done2.data.isNew, w.users.length], ["success", false, 1], "第二次是同一個帳號");
  // 使用者在 QQ 按了取消
  const st3 = await w.call("POST", "/oauth/start", { provider: "qq" });
  const go3 = await w.call("GET", st3.data.url.replace("https://proj.supabase.co/functions/v1/auth", ""));
  const cb3 = await w.call("GET", "/oauth/cb/qq?state=" + new URL(go3.loc).searchParams.get("state"));
  eq([frag(cb3.loc).get("error"), cb3.loc.split("#")[0]], ["denied", "https://watermelon0307.github.io/auth-return.html"], "取消授權：到說明頁");
  eq((await w.call("POST", "/oauth/check", { ticket: st3.data.ticket })).data, { ok: true, status: "expired", reason: "denied" }, "發起的那一頁知道被取消了");
  // code 不對
  const st4 = await w.call("POST", "/oauth/start", { provider: "qq" });
  const go4 = await w.call("GET", st4.data.url.replace("https://proj.supabase.co/functions/v1/auth", ""));
  const cb4 = await w.call("GET", "/oauth/cb/qq?code=nope&state=" + new URL(go4.loc).searchParams.get("state"));
  eq(frag(cb4.loc).get("error"), "provider_token", "QQ 不認這個 code");
  // 過期
  const st5 = await w.call("POST", "/oauth/start", { provider: "qq" });
  w.tick(601_000);
  ok(frag((await w.call("GET", st5.data.url.replace("https://proj.supabase.co/functions/v1/auth", ""))).loc).get("error") === "expired", "超過 10 分鐘：過期");
  eq((await w.call("POST", "/oauth/check", { ticket: st5.data.ticket })).data.status, "expired", "過期的 ticket");
  eq((await w.call("GET", "/oauth/go?s=" + "a".repeat(20))).loc.includes("error=expired"), true, "亂猜的 scan id");
}

/* ---------- 8. QQ：另一台裝置掃碼，要在手機上按確認 ---------- */
{
  const w = world(QQ);
  const st = await w.call("POST", "/oauth/start", { provider: "qq" });
  const phoneUA = { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148 QQ/9.0", "cf-connecting-ip": "8.8.8.8" };
  const go = await w.call("GET", st.data.qrcode_content.replace("https://proj.supabase.co/functions/v1/auth", ""), undefined, phoneUA);
  ok(new URL(go.loc).searchParams.get("display") === "mobile", "手機掃碼：QQ 的手機版授權頁");
  const cb = await w.call("GET", "/oauth/cb/qq?code=qqcode-1010&state=" + new URL(go.loc).searchParams.get("state"), undefined, phoneUA);
  const f = frag(cb.loc);
  eq([cb.loc.split("#")[0], f.get("device"), f.get("p"), !!f.get("confirm")], ["https://watermelon0307.github.io/auth-return.html", "Windows · Chrome", "qq", true], "手機上到「確認登入」頁，寫著是哪台裝置要登入");
  eq((await w.call("POST", "/oauth/check", { ticket: st.data.ticket })).data.status, "scanned", "還沒按確認：電腦那邊拿不到登入");
  eq((await w.call("POST", "/oauth/confirm", { confirm: "z".repeat(32), ok: true })).status, 400, "亂猜的確認憑證");
  const c = await w.call("POST", "/oauth/confirm", { confirm: f.get("confirm"), ok: true }, phoneUA);
  eq([c.status, c.data.done], [200, "allowed"], "按了確認");
  eq((await w.call("POST", "/oauth/confirm", { confirm: f.get("confirm"), ok: true })).status, 400, "確認憑證只能用一次");
  const done = await w.call("POST", "/oauth/check", { ticket: st.data.ticket });
  eq([done.data.status, !!done.data.token_hash], ["success", true], "確認後電腦那邊登入成功（掃碼不需要 grant）");
  // 按取消
  const st2 = await w.call("POST", "/oauth/start", { provider: "qq" });
  const go2 = await w.call("GET", st2.data.qrcode_content.replace("https://proj.supabase.co/functions/v1/auth", ""), undefined, phoneUA);
  const cb2 = await w.call("GET", "/oauth/cb/qq?code=qqcode-1010&state=" + new URL(go2.loc).searchParams.get("state"), undefined, phoneUA);
  await w.call("POST", "/oauth/confirm", { confirm: frag(cb2.loc).get("confirm"), ok: false }, phoneUA);
  eq((await w.call("POST", "/oauth/check", { ticket: st2.data.ticket })).data.reason, "denied", "手機上按取消：電腦那邊不會登入");
  // 帶著別人的 d（同一台裝置憑證）是錯的 → 當成掃碼，要確認
  const st3 = await w.call("POST", "/oauth/start", { provider: "qq" });
  const go3 = await w.call("GET", st3.data.qrcode_content.replace("https://proj.supabase.co/functions/v1/auth", "") + "&d=guess", undefined, phoneUA);
  const cb3 = await w.call("GET", "/oauth/cb/qq?code=qqcode-1010&state=" + new URL(go3.loc).searchParams.get("state"), undefined, phoneUA);
  ok(!!frag(cb3.loc).get("confirm"), "猜錯的同裝置憑證：照樣要確認");
}

/* ---------- 9. 微信：網站應用、服務號、unionid 對到同一個帳號 ---------- */
{
  const w = world({ WECHAT_WEB_APPID: "wxweb", WECHAT_WEB_SECRET: "s1" });
  eq((await w.call("GET", "")).data.wechat, { on: true, qr: false }, "只有網站應用：開了，但不能用自己畫的 QR Code");
  const st = await w.call("POST", "/oauth/start", { provider: "wechat" });
  ok(!("qrcode_content" in st.data) && !!st.data.url, "只給跳轉網址");
  const go = await w.call("GET", st.data.url.replace("https://proj.supabase.co/functions/v1/auth", ""));
  const au = new URL(go.loc);
  eq([au.origin + au.pathname, au.searchParams.get("appid"), au.searchParams.get("scope"), au.hash], ["https://open.weixin.qq.com/connect/qrconnect", "wxweb", "snsapi_login", "#wechat_redirect"], "帶去微信官方的掃碼頁");
  const cb = await w.call("GET", "/oauth/cb/wechat?code=wxcode&state=" + au.searchParams.get("state"));
  const done = await w.call("POST", "/oauth/check", { ticket: st.data.ticket, grant: frag(cb.loc).get("warmth_login") });
  eq([done.data.status, done.data.user, done.data.isNew], ["success", { name: "小西瓜" }, true], "微信登入成功");
  eq(w.T.warmth_auth_identities.map((x) => x.subject).sort(), ["o:wxweb:WXOPEN_WEB", "u:WXUNION1"], "記下 unionid 與這個應用的 openid");
  const st2 = await w.call("POST", "/oauth/start", { provider: "wechat" });
  const inWx = await w.call("GET", st2.data.url.replace("https://proj.supabase.co/functions/v1/auth", ""), undefined, { "user-agent": "Mozilla/5.0 (iPhone) MicroMessenger/8.0" });
  eq(frag(inWx.loc).get("error"), "open_in_browser", "只有網站應用時，在微信裡打開會請你改用瀏覽器");
}
{
  const w = world({ WECHAT_WEB_APPID: "wxweb", WECHAT_WEB_SECRET: "s1", WECHAT_MP_APPID: "wxmp", WECHAT_MP_SECRET: "s2" });
  eq((await w.call("GET", "")).data.wechat, { on: true, qr: true }, "有服務號：可以掃自己畫的 QR Code");
  // 先在電腦用網站應用登入
  const a = await w.call("POST", "/oauth/start", { provider: "wechat" });
  const ga = await w.call("GET", a.data.url.replace("https://proj.supabase.co/functions/v1/auth", ""));
  const ca = await w.call("GET", "/oauth/cb/wechat?code=wxcode&state=" + new URL(ga.loc).searchParams.get("state"));
  await w.call("POST", "/oauth/check", { ticket: a.data.ticket, grant: frag(ca.loc).get("warmth_login") });
  // 再用手機在微信裡（服務號）登入：openid 不同、unionid 相同 → 同一個帳號
  const b = await w.call("POST", "/oauth/start", { provider: "wechat" });
  const gb = await w.call("GET", b.data.url.replace("https://proj.supabase.co/functions/v1/auth", ""), undefined, { "user-agent": "Mozilla/5.0 (iPhone) MicroMessenger/8.0" });
  const ub = new URL(gb.loc);
  eq([ub.origin + ub.pathname, ub.searchParams.get("appid"), ub.searchParams.get("scope")], ["https://open.weixin.qq.com/connect/oauth2/authorize", "wxmp", "snsapi_userinfo"], "在微信裡：走服務號的網頁授權");
  const cbb = await w.call("GET", "/oauth/cb/wechat?code=wxcode&state=" + ub.searchParams.get("state"));
  const db2 = await w.call("POST", "/oauth/check", { ticket: b.data.ticket, grant: frag(cbb.loc).get("warmth_login") });
  eq([db2.data.status, db2.data.isNew, w.users.length], ["success", false, 1], "unionid 相同：是同一個帳號");
  eq(w.T.warmth_auth_identities.map((x) => x.subject).sort(), ["o:wxmp:WXOPEN_MP", "o:wxweb:WXOPEN_WEB", "u:WXUNION1"], "兩個 openid 都掛在同一個帳號下");
}

/* ---------- 10. 綁定到已經登入的帳號、解除綁定 ---------- */
{
  const w = world({ ...ALI, ...QQ });
  w.users.push({ id: "me", email: "me@example.com", user_metadata: { nick: "我" } });
  w.tokensOf["a.b.c"] = "me";
  const auth = { authorization: "Bearer a.b.c" };
  eq((await w.call("GET", "/identities")).status, 401, "沒登入不能看");
  eq((await w.call("GET", "/identities", undefined, { authorization: "Bearer anon" })).status, 401, "公開金鑰不是登入憑證");
  eq((await w.call("GET", "/identities", undefined, auth)).data, { ok: true, email: "me@example.com", items: [] }, "還沒綁定任何方式");
  await w.call("POST", "/phone/send", { phone: "+886912345678" });
  eq((await w.call("POST", "/phone/verify", { phone: "+886912345678", code: w.sms[0].code, link: true })).status, 401, "要綁定卻沒登入：不行，而且…");
  eq(w.T.warmth_auth_otp.length, 1, "…驗證碼還在，沒有被用掉");
  const l = await w.call("POST", "/phone/verify", { phone: "+886912345678", code: w.sms[0].code, link: true }, auth);
  eq([l.data.ok, l.data.linked, l.data.label, "token_hash" in l.data, w.users.length], [true, true, "+886 912****5678", false, 1], "綁定手機號：不建新帳號、不發登入憑證");
  // 之後用這個手機號登入 → 進到原本的郵箱帳號
  w.tick(61_000);
  await w.call("POST", "/phone/send", { phone: "+886912345678" });
  const v = await w.call("POST", "/phone/verify", { phone: "+886912345678", code: w.sms[1].code });
  eq([v.data.ok, v.data.isNew, w.links[v.data.token_hash], v.data.user], [true, false, "me@example.com", { name: "我" }], "用綁定的手機號登入：就是原本的帳號");
  // 綁 QQ
  const st = await w.call("POST", "/oauth/start", { provider: "qq", link: true }, auth);
  const go = await w.call("GET", st.data.url.replace("https://proj.supabase.co/functions/v1/auth", ""));
  const cb = await w.call("GET", "/oauth/cb/qq?code=qqcode-1010&state=" + new URL(go.loc).searchParams.get("state"));
  const done = await w.call("POST", "/oauth/check", { ticket: st.data.ticket, grant: frag(cb.loc).get("warmth_login") });
  eq([done.data.status, done.data.linked, "token_hash" in done.data, w.users.length], ["success", true, false, 1], "綁定 QQ");
  eq((await w.call("GET", "/identities", undefined, auth)).data.items.map((x: any) => [x.provider, x.label]), [["phone", "+886 912****5678"], ["qq", "西瓜"]], "看得到綁了哪些");
  // 另一個帳號想綁同一個 QQ → 不行
  w.users.push({ id: "other", email: "other@example.com", user_metadata: {} });
  w.tokensOf["x.y.z"] = "other";
  const st2 = await w.call("POST", "/oauth/start", { provider: "qq", link: true }, { authorization: "Bearer x.y.z" });
  const go2 = await w.call("GET", st2.data.url.replace("https://proj.supabase.co/functions/v1/auth", ""));
  const cb2 = await w.call("GET", "/oauth/cb/qq?code=qqcode-1010&state=" + new URL(go2.loc).searchParams.get("state"));
  eq(frag(cb2.loc).get("error"), "taken", "這個 QQ 已經綁定別的帳號");
  await w.call("POST", "/phone/send", { phone: "+886912345678" }, { "cf-connecting-ip": "6.6.6.6" });
  eq((await w.call("POST", "/phone/verify", { phone: "+886912345678", code: "000000", link: true }, { authorization: "Bearer x.y.z" })).status, 400, "（驗證碼不對）");
  // 解除
  eq((await w.call("POST", "/unlink", { provider: "wechat" }, auth)).status, 404, "沒綁的不能解除");
  eq((await w.call("POST", "/unlink", { provider: "qq" }, auth)).data.ok, true, "解除 QQ");
  eq(w.T.warmth_auth_identities.filter((x) => x.provider === "qq").length, 0, "openid 與 unionid 兩筆都清掉");
}
{
  // 只有手機號的帳號不能把唯一的登入方式解除
  const w = world({ SMS_PROVIDER: "log" });
  await w.call("POST", "/phone/send", { phone: "+85261234567" });
  const code = /驗證碼是 (\d{6})/.exec(w.logs.join("\n"))![1];
  await w.call("POST", "/phone/verify", { phone: "+85261234567", code });
  w.tokensOf["p.q.r"] = w.users[0].id;
  const u = await w.call("POST", "/unlink", { provider: "phone" }, { authorization: "Bearer p.q.r" });
  eq([u.status, u.data.code], [409, "last"], "唯一的登入方式不能解除");
  eq((await w.call("GET", "/identities", undefined, { authorization: "Bearer p.q.r" })).data.email, "", "內部信箱不會顯示給使用者");
}

/* ---------- 11. 其他 ---------- */
{
  const w = world(ALI);
  eq((await w.call("POST", "/phone/send", "x".repeat(9000))).status, 413, "內容太長");
  eq((await w.call("GET", "/nope")).status, 404, "沒有的路徑");
  eq((await w.call("OPTIONS", "/phone/send")).status, 204, "CORS 預檢");
  ok((await sha256hex("abc")) === "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", "SHA-256");
  // 資料表還沒建：講清楚要跑哪一份 SQL
  const w2 = world({ ...ALI, QQ_APPID: "1010", QQ_APPKEY: "k" });
  delete (w2.T as any).warmth_auth_tickets;
  const nt = await w2.call("POST", "/oauth/start", { provider: "qq" });
  eq([nt.status, nt.data.code, /auth\.sql/.test(nt.data.error)], [503, "no_tables", true], "還沒建資料表：說要執行 auth.sql");
}

console.log(`\n通過 ${pass} 項` + (failN ? `，失敗 ${failN} 項：\n  - ` + fails.join("\n  - ") : "，沒有失敗"));
if (failN) (globalThis as any).process?.exit?.(1);
