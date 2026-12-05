// sms-hook 函式（Supabase 的 Send SMS Hook）的測試：不連網、不用真的 Supabase 或簡訊服務。
//   node supabase/functions/sms-hook/sms_test.ts      （Node 22.6 以上，直接跑 TypeScript）
// 簽名演算法對照官方文件裡的範例（Standard Webhooks、阿里雲簽名 v1、騰訊雲 TC3-HMAC-SHA256），
// 其他用假的 fetch 檢查：只收簽過名的請求、地區與號碼、上限、各家請求的格式、錯誤代碼對應、記錄與回應裡沒有驗證碼和金鑰。
import assert from "node:assert/strict";
import { makeHandler, verifyWebhook, aliyunSign, aliPct, tc3Authorization, splitPhone, maskPhone, sha256hex } from "./index.ts";

// ---------- 官方範例 ----------
// Standard Webhooks（standard-webhooks／Svix 文件的範例）
assert.equal(await verifyWebhook("whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw", "msg_p5jXN8AQM9LWM0D4loKWxJek", "1614265330", '{"test": 2432232314}', "v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=", 1614265330), "ok");
// Supabase 後台給的格式帶 v1, 前綴；換密鑰時兩把都放
assert.equal(await verifyWebhook("v1,whsec_AAAA v1,whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw", "msg_p5jXN8AQM9LWM0D4loKWxJek", "1614265330", '{"test": 2432232314}', "v1,bad v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=", 1614265330), "ok");
assert.equal(await verifyWebhook("whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw", "msg_p5jXN8AQM9LWM0D4loKWxJek", "1614265330", '{"test": 2432232315}', "v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=", 1614265330), "bad");
assert.equal(await verifyWebhook("whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw", "msg_p5jXN8AQM9LWM0D4loKWxJek", "1614265330", '{"test": 2432232314}', "v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=", 1614265330 + 301), "expired");
// 阿里雲簽名 v1（ECS 文件的 DescribeRegions 範例、簡訊文件的 SendSms 範例）
assert.equal(await aliyunSign({ AccessKeyId: "testid", Action: "DescribeRegions", Format: "XML", SignatureMethod: "HMAC-SHA1", SignatureNonce: "3ee8c1b8-83d3-44af-a94f-4e0ad82fd6cf", SignatureVersion: "1.0", Timestamp: "2016-02-23T12:46:24Z", Version: "2014-05-26" }, "testsecret"), "OLeaidS1JvxuMvnyHOwuJ+uX5qY=");
assert.equal(await aliyunSign({ AccessKeyId: "testId", Action: "SendSms", Format: "XML", OutId: "123", PhoneNumbers: "15300000001", RegionId: "cn-hangzhou", SignName: "阿里云短信测试专用", SignatureMethod: "HMAC-SHA1", SignatureNonce: "45e25e9b-0a6f-4070-8c85-2956eda1b466", SignatureVersion: "1.0", TemplateCode: "SMS_71390007", TemplateParam: '{"customer":"test"}', Timestamp: "2017-07-12T02:42:19Z", Version: "2017-05-25" }, "testSecret"), "zJDF+Lrzhj/ThnlvIToysFRq6t4=");
assert.equal(aliPct("a b*c~d!'()"), "a%20b%2Ac~d%21%27%28%29");
// 騰訊雲 TC3-HMAC-SHA256（API 3.0 簽名文件的 CVM DescribeInstances 範例；金鑰照文件寫法帶星號）
{
  const auth = await tc3Authorization({ secretId: "AKIDz8krbsJ5yKBZQpn74WFkmLPx3*******", secretKey: "Gu5t9xGARNpq86cd98joQYCN3*******", service: "cvm", host: "cvm.tencentcloudapi.com",
    payload: '{"Limit": 1, "Filters": [{"Values": ["\\u672a\\u547d\\u540d"], "Name": "instance-name"}]}', timestamp: 1551113065 });
  assert.equal(auth, "TC3-HMAC-SHA256 Credential=AKIDz8krbsJ5yKBZQpn74WFkmLPx3*******/2019-02-25/cvm/tc3_request, SignedHeaders=content-type;host, Signature=2230eefd229f582d8b1b891af7107b91597240707d778ab3738f756258d7652c");
}
// 號碼
assert.deepEqual(splitPhone("886912345678"), { e164: "+886912345678", cc: "+886", national: "912345678" });
assert.deepEqual(splitPhone("+85291234567"), { e164: "+85291234567", cc: "+852", national: "91234567" });
assert.equal(splitPhone("12"), null);
assert.equal(maskPhone("+886912345678"), "+886 9•• ••• 678");
assert.equal(maskPhone("8613812345678"), "+86 1•• ••• 678");

// ---------- 路由 ----------
const SECRET_B64 = Buffer.from("this-is-a-test-hook-secret-32by!").toString("base64");
const HOOK = "v1,whsec_" + SECRET_B64;
const NOW = Date.UTC(2026, 11, 5, 12, 0, 0);
const OTP = "482916";
const SECRETS: Record<string, string> = {
  SEND_SMS_HOOK_SECRETS: HOOK, SUPABASE_URL: "https://sb.test", SUPABASE_SERVICE_ROLE_KEY: "svc-secret-value",
  ALIYUN_SMS_ACCESS_KEY_ID: "ali-id", ALIYUN_SMS_ACCESS_KEY_SECRET: "ali-secret-value", ALIYUN_SMS_SIGN_NAME: "餘溫", ALIYUN_SMS_TEMPLATE_CODE: "SMS_000001",
  TENCENT_SMS_SECRET_ID: "AKIDtest", TENCENT_SMS_SECRET_KEY: "tc-secret-value", TENCENT_SMS_SDK_APP_ID: "1400000000", TENCENT_SMS_SIGN_NAME: "餘溫", TENCENT_SMS_TEMPLATE_ID: "100001",
  TWILIO_ACCOUNT_SID: "ACtest", TWILIO_AUTH_TOKEN: "tw-secret-value", TWILIO_MESSAGING_SERVICE_SID: "MGtest",
};
type Seen = { url: URL; init: any };
function setup(o: { env?: Record<string, string>; take?: any; takeStatus?: number; ali?: any; tc?: any; tw?: [number, any]; down?: string } = {}) {
  const seen: Seen[] = [], logs: string[] = [];
  const env: Record<string, string> = { ...SECRETS, ...(o.env || {}) };
  const fx = (async (url: string, init: any = {}) => {
    const u = new URL(String(url)); seen.push({ url: u, init });
    if (o.down && u.host.includes(o.down)) throw new TypeError("fetch failed");
    if (u.pathname === "/rest/v1/rpc/warmth_sms_take") return new Response(JSON.stringify(o.take ?? { ok: true, id: 7 }), { status: o.takeStatus || 200 });
    if (u.pathname.startsWith("/rest/v1/warmth_sms_sends")) return new Response("", { status: 204 });
    if (u.host === "dysmsapi.aliyuncs.com") return new Response(JSON.stringify(o.ali ?? { Code: "OK", Message: "OK", BizId: "1", RequestId: "r" }));
    if (u.host === "sms.tencentcloudapi.com") return new Response(JSON.stringify(o.tc ?? { Response: { SendStatusSet: [{ Code: "Ok", Message: "send success" }], RequestId: "r" } }));
    if (u.host === "api.twilio.com") { const [s, j] = o.tw ?? [201, { sid: "SM1", status: "queued" }]; return new Response(JSON.stringify(j), { status: s }); }
    return new Response("?", { status: 599 });
  }) as unknown as typeof fetch;
  const h = makeHandler({ get: (k: string) => env[k] }, fx, () => NOW);
  async function hook(payload: unknown, sign: { secret?: string; ts?: number; id?: string } = {}) {
    const body = JSON.stringify(payload), id = sign.id || "msg_1", ts = String(sign.ts ?? Math.floor(NOW / 1000));
    const key = Buffer.from((sign.secret || SECRET_B64), "base64");
    const sig = (await import("node:crypto")).createHmac("sha256", key).update(`${id}.${ts}.${body}`).digest("base64");
    return h(new Request("https://x.test/functions/v1/sms-hook", { method: "POST", body, headers: { "content-type": "application/json", "webhook-id": id, "webhook-timestamp": ts, "webhook-signature": "v1," + sig } }));
  }
  return { seen, logs, h, hook };
}
const payload = (phone: string, extra: any = {}) => ({ user: { id: "u1", phone, ...extra.user }, sms: { otp: OTP, ...extra.sms } });
// 攔住 console：記錄裡不能有驗證碼、金鑰、完整號碼
const logged: string[] = [];
const orig = console.log, origErr = console.error;
console.log = (...a: unknown[]) => { logged.push(a.map(String).join(" ")); };
console.error = (...a: unknown[]) => { logged.push(a.map(String).join(" ")); };
const clean = async (r: Response) => { const t = await r.text(); for (const s of [OTP, "secret-value", SECRET_B64]) assert.ok(!t.includes(s), "回應裡不可以有 " + s); return t ? JSON.parse(t) : null; };

try {
  // GET：只說有沒有設定
  {
    const { h } = setup();
    const r = await h(new Request("https://x.test/functions/v1/sms-hook"));
    assert.deepEqual(await clean(r), { ok: true, v: 1, hook: true, providers: { aliyun: true, tencent: true, twilio: true } });
  }
  // 簽名：沒有、錯的、過期 → 401，不送簡訊
  {
    const { h, hook, seen } = setup();
    const r0 = await h(new Request("https://x.test/functions/v1/sms-hook", { method: "POST", body: JSON.stringify(payload("886912345678")) }));
    assert.equal(r0.status, 401);
    assert.equal((await hook(payload("886912345678"), { secret: Buffer.from("another-secret-another-secret-12").toString("base64") })).status, 401);
    assert.equal((await hook(payload("886912345678"), { ts: Math.floor(NOW / 1000) - 600 })).status, 401);
    assert.equal(seen.length, 0);
  }
  // 台灣號碼 → Twilio（預設），內容有驗證碼，帶 Messaging Service，Basic 驗證
  {
    const { hook, seen } = setup();
    const r = await hook(payload("886912345678"));
    assert.equal(r.status, 200);
    assert.deepEqual(await clean(r), {});
    const take = seen.find((s) => s.url.pathname === "/rest/v1/rpc/warmth_sms_take")!;
    const tb = JSON.parse(take.init.body);
    assert.equal(tb.p_hash, await sha256hex("+886912345678"));
    assert.ok(!take.init.body.includes("912345678"), "上限只用雜湊");
    assert.deepEqual([tb.p_region, tb.p_provider, tb.p_per_hour, tb.p_per_day, tb.p_global_hour], ["+886", "twilio", 5, 10, 300]);
    const tw = seen.find((s) => s.url.host === "api.twilio.com")!;
    assert.equal(tw.url.pathname, "/2010-04-01/Accounts/ACtest/Messages.json");
    const form = new URLSearchParams(tw.init.body);
    assert.equal(form.get("To"), "+886912345678");
    assert.equal(form.get("MessagingServiceSid"), "MGtest");
    assert.ok(form.get("Body")!.includes(OTP));
    assert.equal(tw.init.headers.Authorization, "Basic " + Buffer.from("ACtest:tw-secret-value").toString("base64"));
    const markReq = seen.find((s) => s.url.pathname.startsWith("/rest/v1/warmth_sms_sends"))!;
    assert.equal(markReq.url.search, "?id=eq.7");
    assert.deepEqual(JSON.parse(markReq.init.body), { ok: true, err: null });
  }
  // 大陸號碼 → 阿里雲：號碼不帶國碼、範本參數、簽名驗得過
  {
    const { hook, seen } = setup();
    assert.equal((await hook(payload("8613812345678"))).status, 200);
    const ali = seen.find((s) => s.url.host === "dysmsapi.aliyuncs.com")!;
    const q = Object.fromEntries(ali.url.searchParams);
    assert.equal(q.PhoneNumbers, "13812345678");
    assert.equal(q.TemplateParam, JSON.stringify({ code: OTP }));
    assert.equal(q.SignName, "餘溫");
    assert.equal(q.Action, "SendSms");
    assert.equal(q.Timestamp, "2026-12-05T12:00:00Z");
    const { Signature, ...rest } = q;
    assert.equal(Signature, await aliyunSign(rest, "ali-secret-value"));
    assert.ok(!ali.url.href.includes("ali-secret-value"));
  }
  // 沒設阿里雲 → 大陸號碼改走騰訊雲：TC3 簽名、+86 格式、範本參數
  {
    const env = { ALIYUN_SMS_ACCESS_KEY_ID: "" };
    const { hook, seen } = setup({ env });
    assert.equal((await hook(payload("8613812345678"))).status, 200);
    const tc = seen.find((s) => s.url.host === "sms.tencentcloudapi.com")!;
    const b = JSON.parse(tc.init.body);
    assert.deepEqual(b, { PhoneNumberSet: ["+8613812345678"], SmsSdkAppId: "1400000000", TemplateId: "100001", TemplateParamSet: [OTP], SignName: "餘溫" });
    assert.equal(tc.init.headers["X-TC-Action"], "SendSms");
    assert.equal(tc.init.headers["X-TC-Version"], "2021-01-11");
    assert.equal(tc.init.headers["X-TC-Region"], "ap-guangzhou");
    const want = await tc3Authorization({ secretId: "AKIDtest", secretKey: "tc-secret-value", service: "sms", host: "sms.tencentcloudapi.com", payload: tc.init.body, timestamp: NOW / 1000 });
    assert.equal(tc.init.headers.Authorization, want);
    assert.match(want, /Credential=AKIDtest\/2026-12-05\/sms\/tc3_request/);
  }
  // WARMTH_SMS_ROUTES：香港改走騰訊雲（國際範本）；沒有國際範本 → 地區不支援
  {
    const a = setup({ env: { WARMTH_SMS_ROUTES: "+852=tencent,*=twilio", TENCENT_SMS_TEMPLATE_ID_INTL: "200002" } });
    assert.equal((await a.hook(payload("85291234567"))).status, 200);
    assert.equal(JSON.parse(a.seen.find((s) => s.url.host === "sms.tencentcloudapi.com")!.init.body).TemplateId, "200002");
    const b = setup({ env: { WARMTH_SMS_ROUTES: "+852=tencent" } });
    const r = await b.hook(payload("85291234567"));
    assert.equal(r.status, 400);
    assert.match((await clean(r)).error.message, /region_not_allowed/);
  }
  // 換手機號：送到新號碼（user.phone_change）
  {
    const { hook, seen } = setup();
    assert.equal((await hook(payload("886912345678", { user: { phone_change: "85291234567" }, sms: { sms_type: "phone_change" } }))).status, 200);
    assert.equal(new URLSearchParams(seen.find((s) => s.url.host === "api.twilio.com")!.init.body).get("To"), "+85291234567");
  }
  // 沒開放的地區、不像手機號的號碼 → 400，不送、不記
  {
    const { hook, seen } = setup();
    const r1 = await hook(payload("447911123456"));
    assert.equal(r1.status, 400);
    assert.deepEqual(await clean(r1), { error: { http_code: 400, message: "region_not_allowed: 這個地區的手機號目前還不能收驗證碼。" } });
    const r2 = await hook(payload("886212345678"));                 // 台灣市話
    assert.equal(r2.status, 400);
    assert.match((await clean(r2)).error.message, /invalid phone number/);
    const c = setup({ env: { WARMTH_SMS_REGIONS: "+886" } });
    assert.equal((await c.hook(payload("85291234567"))).status, 400);
    assert.equal(seen.length, 0);
  }
  // 上限：號碼或全站到頂 → 429；資料庫出錯 → 500（不送，免得失控）；還沒建表 → 照送
  {
    const a = setup({ take: { ok: false, reason: "number_hour" } });
    const r = await a.hook(payload("886912345678"));
    assert.equal(r.status, 429);
    assert.match((await clean(r)).error.message, /sms_rate/);
    assert.ok(!a.seen.some((s) => s.url.host === "api.twilio.com"));
    const b = setup({ takeStatus: 500, take: { message: "boom" } });
    assert.equal((await b.hook(payload("886912345678"))).status, 500);
    assert.ok(!b.seen.some((s) => s.url.host === "api.twilio.com"));
    const c = setup({ takeStatus: 404, take: { code: "PGRST202" } });
    assert.equal((await c.hook(payload("886912345678"))).status, 200);
  }
  // 服務商的錯誤代碼 → 看得懂的錯誤；結果記成失敗（只記代碼）
  {
    const cases: [any, number, RegExp][] = [
      [{ ali: { Code: "isv.BUSINESS_LIMIT_CONTROL", Message: "觸發分鐘級流控" } }, 429, /sms_rate/],
      [{ ali: { Code: "isv.MOBILE_NUMBER_ILLEGAL" } }, 400, /invalid phone number/],
      [{ ali: { Code: "isv.AMOUNT_NOT_ENOUGH" } }, 500, /sms_provider/],
      [{ ali: { Code: "isv.SMS_TEMPLATE_ILLEGAL" } }, 500, /sms_provider/],
    ];
    for (const [o, status, re] of cases) {
      const s = setup(o);
      const r = await s.hook(payload("8613812345678"));
      assert.equal(r.status, status, JSON.stringify(o));
      assert.match((await clean(r)).error.message, re);
      const m = s.seen.find((x) => x.url.pathname.startsWith("/rest/v1/warmth_sms_sends"))!;
      assert.equal(JSON.parse(m.init.body).ok, false);
    }
    const tcCases: [any, number, RegExp][] = [
      [{ Response: { SendStatusSet: [{ Code: "LimitExceeded.PhoneNumberDailyLimit" }] } }, 429, /sms_rate/],
      [{ Response: { SendStatusSet: [{ Code: "InvalidParameterValue.IncorrectPhoneNumber" }] } }, 400, /invalid phone number/],
      [{ Response: { Error: { Code: "AuthFailure.SignatureFailure", Message: "x" } } }, 500, /sms_provider/],
      [{ Response: { SendStatusSet: [{ Code: "FailedOperation.InsufficientBalanceInSmsPackage" }] } }, 500, /sms_provider/],
    ];
    for (const [tc, status, re] of tcCases) {
      const s = setup({ tc, env: { ALIYUN_SMS_ACCESS_KEY_ID: "" } });
      const r = await s.hook(payload("8613812345678"));
      assert.equal(r.status, status, JSON.stringify(tc));
      assert.match((await clean(r)).error.message, re);
    }
    const twCases: [[number, any], number, RegExp][] = [
      [[429, { code: 20429, message: "Too Many Requests" }], 429, /sms_rate/],
      [[400, { code: 21211, message: "Invalid 'To' Phone Number" }], 400, /invalid phone number/],
      [[400, { code: 21408, message: "Permission to send an SMS has not been enabled for the region" }], 400, /region_not_allowed/],
      [[401, { code: 20003, message: "Authenticate" }], 500, /sms_provider/],
    ];
    for (const [tw, status, re] of twCases) {
      const s = setup({ tw });
      const r = await s.hook(payload("886912345678"));
      assert.equal(r.status, status, JSON.stringify(tw));
      assert.match((await clean(r)).error.message, re);
    }
    // 連不上服務商
    const d = setup({ down: "twilio" });
    assert.equal((await d.hook(payload("886912345678"))).status, 500);
  }
  // 服務商沒設定 → 500（說還沒設定好）
  {
    const s = setup({ env: { TWILIO_ACCOUNT_SID: "" } });
    const r = await s.hook(payload("886912345678"));
    assert.equal(r.status, 500);
    assert.match((await clean(r)).error.message, /還沒設定好/);
  }
  // 驗證碼格式不對 → 400
  {
    const s = setup();
    assert.equal((await s.hook({ user: { phone: "886912345678" }, sms: { otp: "" } })).status, 400);
  }
} finally {
  console.log = orig; console.error = origErr;
}
// 記錄裡：沒有驗證碼、金鑰、完整號碼（只有遮住的）
const all = logged.join("\n");
for (const s of [OTP, "secret-value", SECRET_B64, "912345678", "13812345678", "91234567"]) assert.ok(!all.includes(s), "記錄裡不可以有 " + s);
assert.ok(/\+886 9•• ••• 678/.test(all), "記錄裡用遮住的號碼");
console.log("sms-hook ok");
