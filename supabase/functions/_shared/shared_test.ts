// 後端函式共用模組的測試：允許的來源（CORS）、內網位址、DNS 檢查。不連網。
//   node supabase/functions/_shared/shared_test.ts      （Node 22.6 以上，直接跑 TypeScript）
import assert from "node:assert/strict";
import { APP_ORIGIN, originOk, siteList, SITE } from "./origins.ts";
import { isIp, makeDnsGuard, makeDnsProbe, privateHost, v6words } from "./net.ts";
import { numConf } from "./user.ts";

// ---------- 來源 ----------
assert.deepEqual(siteList(), [SITE]);
assert.deepEqual(siteList("", undefined, null), [SITE]);
assert.deepEqual(siteList("", "https://a.example/, https://b.example"), ["https://a.example", "https://b.example"], "第一個有填的設定，去掉結尾的斜線");
assert.deepEqual(siteList("https://own.example", "https://shared.example"), ["https://own.example"], "函式自己的設定優先");
const sites = siteList();
for (const o of [SITE, "capacitor://localhost", "ionic://localhost", "https://localhost", "http://localhost", "http://localhost:5173", "https://127.0.0.1:8443", "http://127.0.0.1"]) assert.ok(originOk(o, sites), "允許 " + o);
for (const o of ["", "null", "https://evil.example", "https://localhost.evil.example", "http://localhost.evil", "capacitor://evil", "capacitor://localhost.evil", "https://watermelon0307.github.io.evil.example", "file://", "https://localhost:abc"]) assert.ok(!originOk(o, sites), "不允許 " + o);
assert.ok(originOk("https://own.example", ["https://own.example"]) && !originOk(SITE, ["https://own.example"]), "設定了網站清單就只認清單（App 與本機照樣允許）");
assert.ok(APP_ORIGIN.test("capacitor://localhost"));

// ---------- IPv6 解析 ----------
assert.deepEqual(v6words("::"), [0, 0, 0, 0, 0, 0, 0, 0]);
assert.deepEqual(v6words("::1"), [0, 0, 0, 0, 0, 0, 0, 1]);
assert.deepEqual(v6words("fe80::1%eth0"), [0xfe80, 0, 0, 0, 0, 0, 0, 1]);
assert.deepEqual(v6words("::ffff:1.2.3.4"), [0, 0, 0, 0, 0, 0xffff, 0x0102, 0x0304]);
assert.deepEqual(v6words("0:0:0:0:0:ffff:7f00:1"), [0, 0, 0, 0, 0, 0xffff, 0x7f00, 1]);
assert.deepEqual(v6words("2606:4700::6810:84e5"), [0x2606, 0x4700, 0, 0, 0, 0, 0x6810, 0x84e5]);
for (const bad of [":::", "1::2::3", "1:2:3:4:5:6:7:8:9", "12345::", "g::1", "::1.2.3.256", "1:2:3:4:5:6:7"]) assert.equal(v6words(bad), null, "看不懂：" + bad);

// ---------- 內網位址 ----------
const PRIVATE = [
  "localhost", "LOCALHOST.", "api.localhost", "printer.local", "db.internal", "nas.lan", "router.home", "x.home.arpa", "git.corp", "",
  "127.0.0.1", "127.1.2.3", "10.0.0.8", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255", "192.0.0.1", "198.18.0.1", "203.0.113.5",
  "[::1]", "::", "[::ffff:7f00:1]", "::ffff:127.0.0.1", "::ffff:10.1.2.3", "::ffff:169.254.169.254", "::ffff:0:7f00:1", "::7f00:1", "64:ff9b::a00:1", "64:ff9b:1::1", "2002:7f00:1::", "2002:c0a8:101::1",
  "2001:0:4136:e378:8000:63bf:3fff:fdd2", "2001:db8::1", "fc00::1", "fd12:3456::1", "fe80::1", "[fe80::1%25eth0]", "fec0::1", "ff02::1", "100::1", "999.1.1.1", "2130706433", "1::2::3",
];
for (const h of PRIVATE) assert.equal(privateHost(h), true, "要擋：" + h);
const PUBLIC = ["api.openai.com", "example.com", "8.8.8.8", "1.1.1.1", "172.32.0.1", "192.169.0.1", "100.128.0.1", "[2606:4700::6810:84e5]", "2001:4860:4860::8888", "::ffff:8.8.8.8", "64:ff9b::808:808", "2002:808:808::1", "localhost.example.com", "local.example.com", "0x.example"];
for (const h of PUBLIC) assert.equal(privateHost(h), false, "不擋：" + h);
// 網址會把各種寫法統一：URL.hostname 再交給 privateHost
for (const u of ["https://0x7f000001/", "https://127.1/", "https://2130706433/", "https://[::ffff:127.0.0.1]/", "https://[0:0:0:0:0:ffff:a00:1]/", "https://017700000001/"]) assert.equal(privateHost(new URL(u).hostname), true, "網址的其他寫法也要擋：" + u + " → " + new URL(u).hostname);
assert.ok(isIp("1.2.3.4") && isIp("[::1]") && isIp("::ffff:1.2.3.4") && !isIp("example.com"));

// ---------- DNS ----------
{
  const asked: string[] = [];
  const table: Record<string, string[]> = { "evil.example": ["93.184.216.34", "127.0.0.1"], "ok.example": ["93.184.216.34", "2606:2800:220:1:248:1893:25c8:1946"], "v6.example": ["::ffff:10.0.0.1"], "meta.example": ["169.254.169.254"] };
  const guard = makeDnsGuard(async (h) => { asked.push(h); if (h === "boom.example") throw new Error("SERVFAIL"); return table[h] || []; });
  assert.equal(await guard("evil.example"), true, "其中一個位址是內網就擋");
  assert.equal(await guard("v6.example"), true, "IPv6 包 IPv4 的內網也擋");
  assert.equal(await guard("meta.example"), true, "雲端 metadata");
  assert.equal(await guard("ok.example"), false);
  assert.equal(await guard("OK.example."), false, "大小寫、結尾的點都當同一個名字");
  assert.equal(asked.filter((h) => h === "ok.example").length, 1, "60 秒內同一個名字只查一次");
  assert.equal(await guard("boom.example"), false, "查不到就交給 fetch（不擋）");
  assert.equal(await guard("nx.example"), false, "沒有位址也不擋（fetch 會自己失敗）");
  assert.equal(await guard("8.8.8.8"), false, "IP 不用查 DNS（網址那一層已經檢查過）");
  assert.ok(!asked.includes("8.8.8.8"));
  assert.equal(await makeDnsGuard(null)("evil.example"), false, "執行環境不給查 DNS：只靠網址那一層");
  let t = 0;
  const ttlGuard = makeDnsGuard(async () => { t++; return ["1.1.1.1"]; }, 0);
  await ttlGuard("a.example"); await ttlGuard("a.example");
  assert.equal(t, 2, "記憶時間到了就重新查");
}
assert.equal(await makeDnsProbe(null)(), "off");
assert.equal(await makeDnsProbe(async () => ["93.184.216.34"])(), "on");
assert.equal(await makeDnsProbe(async () => [])(), "empty");
assert.equal(await makeDnsProbe(async () => { throw new Error("PermissionDenied"); })(), "error");
{
  let n = 0;
  const probe = makeDnsProbe(async () => { n++; return ["1.1.1.1"]; });
  await probe(); await probe();
  assert.equal(n, 1, "每個執行個體只試一次");
}

// ---------- 設定值 ----------
const env: Record<string, string> = { A: "", B: "0", C: "25", D: "abc", E: "-3" };
const get = (k: string) => env[k] ?? "";
assert.equal(numConf(get, "A", 7), 7, "沒設用預設");
assert.equal(numConf(get, "B", 7), 0, "0＝不限");
assert.equal(numConf(get, "C", 7), 25);
assert.equal(numConf(get, "D", 7), 7, "看不懂用預設");
assert.equal(numConf(get, "E", 7), 7, "負數用預設");
assert.equal(numConf(get, "missing", 9), 9);

console.log("shared ok");
