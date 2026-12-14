// 一起刷抖音（os/douyin-together.js）的純計算：從 MCP 工具結果挑影片、給 TA 的清單、存進訊息的卡片
//   node tools/douyin-test/douyin.test.mjs
// 假資料照抖音三種回傳長相寫：推薦流／個人作品（aweme_list）、搜尋（data[].aweme_info）、douyin-mcp 整理過的單支（video）與瀏覽器搜尋（results）。
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

// 這個檔在瀏覽器是一般的 <script>；沒有 window 時把純計算的部分放到 module.exports（倉庫的 package.json 是 ES 模組，所以這裡自己給它一個 module）
const mod = { exports: {} };
new Function("module", "window", readFileSync(new URL("../../os/douyin-together.js", import.meta.url), "utf8"))(mod, undefined);
const D = mod.exports;

let n = 0;
const t = (name, fn) => { fn(); n++; console.log("✓ " + name); };

t("掃碼版優先，保留唯讀版和原本帳號設定", () => {
  const old = { marketId: "dy" }, qr = { marketId: "dy2" }, byPort = { url: "http://localhost:8798/mcp" };
  const saved = [old, qr];
  assert.deepEqual(D.preferScan(saved), [qr, old]);
  assert.deepEqual(D.preferScan([old, byPort]), [byPort, old]);
  assert.deepEqual(saved, [old, qr]);
});

const raw = (id, over = {}) => ({
  aweme_id: id, aweme_type: 0, desc: "  第 " + id + " 支\n影片  ", author: { nickname: "作者" + id, sec_uid: "MS4w" },
  statistics: { digg_count: 246188, comment_count: 1601, share_count: 9 },
  video: { duration: 670800, width: 1920, height: 1080, cover: { url_list: ["https://p3-pc-sign.douyinpic.com/a/" + id + ".jpeg?x=1", "https://p9.example/b.jpeg"] } },
  music: { id: 1, aweme_id: "999999999999" }, ...over,
});

t("推薦流：aweme_list 照順序、欄位整理好", () => {
  const v = D.pick({ ok: true, text: "", structured: { status_code: 0, aweme_list: [raw("7717180131635595003"), raw("7710161000636452147")] } });
  assert.equal(v.length, 2);
  assert.deepEqual(v[0], { id: "7717180131635595003", d: "第 7717180131635595003 支 影片", a: "作者7717180131635595003", l: 246188, c: 1601, t: 671, cv: "https://p3-pc-sign.douyinpic.com/a/7717180131635595003.jpeg?x=1", w: 1920, h: 1080, img: 0 });
  assert.equal(v[1].id, "7710161000636452147");
});

t("只有文字（JSON 字串）也認得；不是 JSON、沒有影片就回空陣列", () => {
  assert.equal(D.pick({ text: JSON.stringify({ aweme_list: [raw("7000000000000000001")] }), structured: null }).length, 1);
  assert.deepEqual(D.pick({ text: "記下了：「生日是三月」", structured: null }), []);
  assert.deepEqual(D.pick({ text: '{"logged_in": true}', structured: { logged_in: true } }), []);
  assert.deepEqual(D.pick(null), []);
});

t("搜尋：data[].aweme_info；重複的只留一支；音樂裡的 aweme_id 不算", () => {
  const v = D.pick({ structured: { data: [{ type: 1, aweme_info: raw("7000000000000000002") }, { type: 1, aweme_info: raw("7000000000000000002") }, { type: 4, user_list: [] }, { type: 1, aweme_info: raw("7000000000000000003") }] } });
  assert.deepEqual(v.map((x) => x.id), ["7000000000000000002", "7000000000000000003"]);
});

t("留言不是影片（留言也帶 aweme_id）", () => {
  assert.deepEqual(D.pick({ structured: { comments: [{ cid: "1", aweme_id: "7000000000000000004", text: "哈哈" }, { comment_id: "2", aweme_id: "7000000000000000004", content: "好看" }] } }), []);
});

t("douyin-mcp 整理過的單支（get_video_detail）與瀏覽器搜尋結果", () => {
  const one = D.pick({ structured: { success: true, video: { aweme_id: "7000000000000000005", aweme_type: "0", title: "標題", desc: "", liked_count: "1.2w", comment_count: "35", video_duration: 15000, cover_url: "https://p3.douyinpic.com/c.jpeg", nickname: "小明", image_urls: [], image_count: 0 } } });
  assert.deepEqual(one, [{ id: "7000000000000000005", d: "標題", a: "小明", l: 12000, c: 35, t: 15, cv: "https://p3.douyinpic.com/c.jpeg", w: 0, h: 0, img: 0 }]);
  const br = D.pick({ structured: { success: true, results: [{ aweme_id: "7000000000000000006", title: "貓", author: "貓奴", likes: 88, comments: 3, shares: 1 }] } });
  assert.deepEqual(br[0], { id: "7000000000000000006", d: "貓", a: "貓奴", l: 88, c: 3, t: 0, cv: "", w: 0, h: 0, img: 0 });
});

t("圖文作品標成 img；怪網址（http、javascript:、帶引號）不留", () => {
  const v = D.pick({ structured: { aweme_list: [raw("7000000000000000007", { images: [{ url_list: ["https://a/b.jpg"] }] }), raw("7000000000000000008", { video: { cover: { url_list: ["javascript:alert(1)", "http://x/y.jpg", 'https://x/"y.jpg'] } } })] } });
  assert.equal(v[0].img, 1);
  assert.equal(v[1].cv, "");
});

t("id 不是一串數字、或數字太大被 JSON 弄壞的不要", () => {
  assert.deepEqual(D.pick({ structured: { aweme_list: [{ aweme_id: "abc" }, { aweme_id: 7717180131635595003 }, { aweme_id: "12" }] } }), []);
});

t("推薦流裡混著的直播間卡片不算", () => {
  const v = D.pick({ structured: { aweme_list: [{ aweme_id: "7718075869218687795", aweme_type: 101, cell_room: { rawdata: "{}" }, statistics: {}, images: null }, { aweme_id: "7718075869218687796", statistics: {} }, raw("7000000000000000010")] } });
  assert.deepEqual(v.map((x) => x.id), ["7000000000000000010"]);
});

t("最多 24 支", () => {
  const many = Array.from({ length: 60 }, (_, i) => raw("70000000000000001" + String(i).padStart(2, "0")));
  assert.equal(D.pick({ structured: { aweme_list: many } }).length, 24);
});

t("給 TA 的清單：有標題、作者、讚數、長度、id，不超過上限", () => {
  const v = D.pick({ structured: { aweme_list: Array.from({ length: 20 }, (_, i) => raw("70000000000000002" + String(i).padStart(2, "0"), { desc: "很長的標題".repeat(30) })) } });
  const s = D.summary(v, 1400);
  assert.ok(Array.from(s).length <= 1400, "長度 " + Array.from(s).length);
  assert.match(s, /^抖音影片 20 支/);
  assert.match(s, /1\. 《很長的標題/);
  assert.match(s, /24\.6萬 讚，11:11（影片 id 7000000000000000200）/);
});

t("卡片：type=dyfeed、欄位再洗一次；沒有影片就不做卡", () => {
  const c = D.card([{ id: "7000000000000000009", d: "x".repeat(500), a: "a", l: "3", c: -1, t: 9e9, cv: "http://no", w: 1, h: 2, img: true, evil: "<script>" }, { id: "nope" }], "get_homefeed");
  assert.equal(c.type, "dyfeed");
  assert.equal(c.tool, "get_homefeed");
  assert.equal(c.items.length, 1);
  assert.deepEqual(Object.keys(c.items[0]).sort(), ["a", "c", "cv", "d", "h", "id", "img", "l", "t", "w"]);
  assert.equal(c.items[0].cv, "");
  assert.equal(c.items[0].t, 86400);
  assert.ok(Array.from(c.items[0].d).length <= 121);
  assert.equal(D.card([], "x"), null);
});

t("留言：整理過的（douyin-mcp）與原始 API 兩種長相都認得，空的不要", () => {
  const a = D.pickComments({ structured: { success: true, comments: [{ comment_id: "1", aweme_id: "7000000000000000004", content: " 好看\n哈哈 ", nickname: "小美", like_count: "12", sub_comment_count: "3", ip_location: "广东" }, { comment_id: "2", content: "" }], metadata: { cursor: 20 } } });
  assert.deepEqual(a, [{ u: "小美", t: "好看 哈哈", l: 12, r: 3, ip: "广东" }]);
  const b = D.pickComments({ structured: null, text: JSON.stringify({ comments: [{ cid: "9", text: "原始的", digg_count: 5, reply_comment_total: 0, ip_label: "上海", user: { nickname: "阿明" } }] }) });
  assert.deepEqual(b, [{ u: "阿明", t: "原始的", l: 5, r: 0, ip: "上海" }]);
  assert.deepEqual(D.pickComments({ text: "沒有留言", structured: null }), []);
  assert.equal(D.pickComments({ structured: { comments: Array.from({ length: 80 }, (_, i) => ({ cid: String(i), text: "c" + i })) } }).length, 30);
});

t("數字與時間的寫法、嵌入播放器網址", () => {
  assert.equal(D.fmtN(999), "999");
  assert.equal(D.fmtN(12345), "1.2萬");
  assert.equal(D.fmtN(246188), "24.6萬");
  assert.equal(D.fmtN(3456789), "346萬");
  assert.equal(D.fmtN(123456789), "1.2億");
  assert.equal(D.fmtT(671), "11:11");
  assert.equal(D.fmtT(3725), "1:02:05");
  assert.equal(D.fmtT(0), "");
  assert.equal(D.playerUrl("7717180131635595003", true), "https://open.douyin.com/player/video?vid=7717180131635595003&autoplay=1");
});

console.log("\n" + n + " 項都過了");
