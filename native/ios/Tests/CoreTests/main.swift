// WarmthCore 的單元測試（不需要 iPhone、不需要 Xcode 專案）
//
//   swiftc -o /tmp/warmth-core-tests native/ios/App/Shared/WarmthCore.swift native/ios/Tests/CoreTests/main.swift
//   /tmp/warmth-core-tests
//
// GitHub Actions 的 iOS 建置在封存之前先跑這支；macOS、Linux 的 swiftc 都編得過。

import Foundation

var passed = 0
var failed = 0
func check(_ cond: Bool, _ msg: String, line: Int = #line) {
    if cond { passed += 1 } else { failed += 1; print("✗ 第 \(line) 行：\(msg)") }
}
func eq<T: Equatable>(_ a: T, _ b: T, _ msg: String, line: Int = #line) {
    if a == b { passed += 1 } else { failed += 1; print("✗ 第 \(line) 行：\(msg)\n    實際：\(a)\n    應該：\(b)") }
}

let tmp = FileManager.default.temporaryDirectory.appendingPathComponent("warmth-core-\(UUID().uuidString)", isDirectory: true)
let store = WarmthStore(root: tmp)

// ---------- 小工具 ----------
eq(warmthClip("沈硯想跟妳說", 4), "沈硯想…", "依字截斷、加省略號")
eq(warmthClip("短", 4), "短", "沒超過就不動")
eq(warmthClip("👩‍❤️‍👨😀😀", 2), "👩‍❤️‍👨…", "表情符號不會被切一半")

// ---------- App Group 名字（AltStore／SideStore 重簽後） ----------
eq(WarmthGroup.identifier(info: [:]), "group.io.github.watermelon0307.warmth", "沒有 ALTAppGroups 用原名")
eq(WarmthGroup.identifier(info: ["ALTAppGroups": ["group.io.github.watermelon0307.warmth.ABCDE12345"]]), "group.io.github.watermelon0307.warmth.ABCDE12345", "AltStore 改過的名字優先")
eq(WarmthGroup.identifier(info: [:], hostInfo: ["ALTAppGroups": ["group.other", "group.io.github.watermelon0307.warmth.X"]]), "group.io.github.watermelon0307.warmth.X", "擴充沒寫就看主程式，挑同前綴的")
check(WarmthGroup.hostInfo(bundleURL: URL(fileURLWithPath: "/tmp/App.app")) == nil, "不是 .appex 就沒有主程式")

// ---------- 檔案讀寫 ----------
check(store.write(["a": 1], "x.json"), "寫得進去")
eq(store.read([String: Int].self, "x.json") ?? [:], ["a": 1], "讀得回來")
store.remove("x.json")
check(!store.exists("x.json"), "刪得掉")

// ---------- 收件匣 ----------
do {
    let inbox = InboxStore(store)
    let t0: Int64 = 1_764_000_000_000
    try inbox.add(InboxItem(id: "a", kind: "url", text: "好好笑", url: "https://v.douyin.com/abc/", imageFile: nil, w: nil, h: nil, from: "share-extension", at: t0, characterId: nil, app: "douyin"), image: nil)
    try inbox.add(InboxItem(id: "b", kind: "image", text: nil, url: nil, imageFile: nil, w: 2, h: 1, from: "intent", at: t0 + 1, characterId: "official_shenyan", app: nil), image: Data([0xFF, 0xD8, 0xFF]))
    eq(inbox.list(now: t0 + 5).map { $0.id }, ["a", "b"], "照時間排")
    eq(inbox.list(now: t0 + 5).last?.imageFile ?? "", "b.jpg", "圖片檔名記在說明檔裡")
    let got = inbox.take(now: t0 + 10)
    eq(got.count, 2, "拿走兩筆")
    eq(got[1].1 ?? Data(), Data([0xFF, 0xD8, 0xFF]), "圖片一起拿到")
    eq(inbox.count(now: t0 + 10), 0, "拿走就刪")
    // 72 小時以前的不給
    try inbox.add(InboxItem(id: "old", kind: "text", text: "舊的", url: nil, imageFile: nil, w: nil, h: nil, from: "intent", at: t0, characterId: nil, app: nil), image: nil)
    eq(inbox.list(now: t0 + InboxStore.maxAgeMs + 1).count, 0, "過期的不列出")
    inbox.prune(now: t0 + InboxStore.maxAgeMs + 1)
    eq((try? FileManager.default.contentsOfDirectory(atPath: inbox.dir.path))?.count ?? -1, 0, "過期的會被刪掉")
    // 最多 40 筆
    for i in 0..<45 {
        try inbox.add(InboxItem(id: "n\(i)", kind: "text", text: "\(i)", url: nil, imageFile: nil, w: nil, h: nil, from: "intent", at: t0 + Int64(i), characterId: nil, app: nil), image: nil)
    }
    let left = inbox.list(now: t0 + 100)
    eq(left.count, InboxStore.maxItems, "超過 40 筆從最舊的刪")
    eq(left.first?.id ?? "", "n5", "留下最新的 40 筆")
    _ = inbox.take(now: t0 + 100)
    check(InboxStore.newID(now: 5).hasPrefix("in-5-"), "id 帶時間")
} catch {
    check(false, "收件匣丟錯：\(error)")
}

// ---------- 一起看 ----------
eq(WatchMath.clampInterval(0), 20, "沒給間隔用 20 秒")
eq(WatchMath.clampInterval(1), 8, "最短 8 秒")
eq(WatchMath.clampInterval(9999), 300, "最長 300 秒")
check(WatchMath.due(now: 100, last: 0, intervalSec: 20), "第一張馬上取")
check(!WatchMath.due(now: 19_000, last: 1, intervalSec: 20), "不到間隔不取")
check(WatchMath.due(now: 20_001, last: 1, intervalSec: 20), "到間隔就取")
check(WatchMath.fit(w: 1179, h: 2556, maxSide: 720) == (332, 720), "直式縮到長邊 720")
check(WatchMath.fit(w: 600, h: 400, maxSide: 720) == (600, 400), "小圖不放大")
check(WatchMath.fit(w: 0, h: 10, maxSide: 720) == (0, 0), "壞尺寸")
var st = WatchState(running: true, since: 1000, frames: 0, lastFrameAt: 0, heartbeat: 1000, endedAt: 0, spoken: 0, note: "")
check(WatchMath.alive(st, now: 2000), "剛開始是活的")
check(!WatchMath.alive(st, now: 1000 + WatchMath.staleMs + 1), "心跳太久沒更新就當作停了")
st.running = false
check(!WatchMath.alive(st, now: 2000), "停了就不是活的")
var cfg = WatchConfig()
st = WatchState(running: true, since: 5000)
check(WatchMath.shouldStop(config: cfg, state: st), "她沒打開一起看：一開始就停")
cfg.allowed = true
check(!WatchMath.shouldStop(config: cfg, state: st), "打開了就繼續")
cfg.stopAt = 4000
check(!WatchMath.shouldStop(config: cfg, state: st), "上一次的停止要求不影響這一次")
cfg.stopAt = 6000
check(WatchMath.shouldStop(config: cfg, state: st), "這一次開始之後按了停止：停")
check(store.write(cfg, "watch-config.json") && store.read(WatchConfig.self, "watch-config.json") == cfg, "設定存得回來")

do {
    let frames = FrameStore(store)
    for i in 1...35 { frames.save(Data([UInt8(i)]), at: Int64(i) * 1000) }
    eq(frames.list().count, WatchMath.maxFrames, "最多留 30 張")
    eq(frames.list().first?.at ?? 0, 6000, "刪最舊的")
    eq(FrameStore.time(of: "f-123.jpg") ?? 0, 123, "檔名讀得出時間")
    check(FrameStore.time(of: "x.jpg") == nil, "別的檔不算")
    let taken = frames.take(after: 30_000, limit: 3)
    eq(taken.map { $0.at }, [33_000, 34_000, 35_000], "拿最新的幾張")
    eq(frames.list().count, 0, "拿完全部清掉")
}

// ---------- B 版：說話的節奏與清理 ----------
let pack = LivePack(kind: "openai", baseUrl: "https://api.example.com/v1/", model: "gpt-x", system: "你是沈硯。", characterId: "official_shenyan", name: "沈硯", minGapSec: 45, maxPerDay: 2, maxTokens: 120, consentAt: 1)
let tz = TimeZone(identifier: "Asia/Taipei")!
var q = LiveQuota()
let n0: Int64 = 1_764_000_000_000
check(LiveMath.canSpeak(q, pack: pack, now: n0, tz: tz), "第一句可以說")
q = LiveMath.spent(q, now: n0, tz: tz)
check(!LiveMath.canSpeak(q, pack: pack, now: n0 + 10_000, tz: tz), "45 秒內不說第二句")
check(LiveMath.canSpeak(q, pack: pack, now: n0 + 46_000, tz: tz), "45 秒後可以")
q = LiveMath.spent(q, now: n0 + 46_000, tz: tz)
check(!LiveMath.canSpeak(q, pack: pack, now: n0 + 200_000, tz: tz), "一天最多 maxPerDay 句")
check(LiveMath.canSpeak(q, pack: pack, now: n0 + 86_400_000, tz: tz), "隔天重新算")
eq(LiveMath.dayKey(0, tz: TimeZone(identifier: "UTC")!), "1970-01-01", "日期字串")
eq(LiveMath.clean("<think>想一下</think>「這隻貓好胖」\n"), "這隻貓好胖", "拿掉思考與引號")
check(LiveMath.clean("略過") == nil, "略過＝不說")
check(LiveMath.clean("   ") == nil, "空白＝不說")
check(LiveMath.clean("<think>沒想完") == nil, "只有沒收尾的思考＝不說")
eq(LiveMath.clean(String(repeating: "哈", count: 100), max: 10) ?? "", "哈哈哈哈哈哈哈哈哈…", "太長截斷")
eq(LiveMath.endpoint(pack)?.absoluteString ?? "", "https://api.example.com/v1/chat/completions", "OpenAI 相容端點")
var ap = pack; ap.kind = "anthropic"; ap.baseUrl = ""
eq(LiveMath.endpoint(ap)?.absoluteString ?? "", "https://api.anthropic.com/v1/messages", "Anthropic 預設端點")
ap.baseUrl = "https://proxy.example.com/v1"
eq(LiveMath.endpoint(ap)?.absoluteString ?? "", "https://proxy.example.com/v1/messages", "Anthropic 自訂端點")
let ob = LiveMath.body(pack, jpegBase64: "QUJD", recent: ["一", "二"])
check(JSONSerialization.isValidJSONObject(ob), "OpenAI 請求是合法 JSON")
let om = (ob["messages"] as? [[String: Any]]) ?? []
eq(om.first?["content"] as? String ?? "", "你是沈硯。", "系統提示詞照頁面給的")
let ab = LiveMath.body(ap, jpegBase64: "QUJD", recent: [])
check(JSONSerialization.isValidJSONObject(ab), "Anthropic 請求是合法 JSON")
eq(ab["system"] as? String ?? "", "你是沈硯。", "Anthropic 的系統提示詞")
check(!(String(data: try! JSONSerialization.data(withJSONObject: ob), encoding: .utf8) ?? "").contains("key"), "請求內容沒有金鑰欄位")
eq(LiveMath.parse("openai", ["choices": [["message": ["content": "嗨"]]]]) ?? "", "嗨", "讀 OpenAI 回應")
eq(LiveMath.parse("anthropic", ["content": [["type": "text", "text": "嗯"], ["type": "text", "text": "哼"]]]) ?? "", "嗯哼", "讀 Anthropic 回應")
check(LiveMath.parse("openai", ["error": "x"]) == nil, "錯誤回應讀不到字")
check(LiveMath.userText(recent: ["a"]).contains("剛剛已經說過：a"), "告訴模型說過什麼")

// ---------- 提醒放下手機 ----------
let rule = NudgeRule(app: "douyin", afterMin: 30, characterId: "official_shenyan", name: "沈硯", lines: ["抖音滑夠了吧", "眼睛休息一下"])
let anyRule = NudgeRule(app: "any", afterMin: 60, characterId: "c2", name: "林見", lines: [])
let ncfg = NudgeConfig(rules: [anyRule, rule], preview: false, updatedAt: 1)
eq(NudgeMath.rule(for: "douyin", in: ncfg)?.name ?? "", "沈硯", "同一個 App 的規則優先")
eq(NudgeMath.rule(for: "xhs", in: ncfg)?.name ?? "", "林見", "沒有就用「任何 App」")
check(NudgeMath.rule(for: "xhs", in: nil) == nil, "沒有設定")
eq(NudgeMath.minutes(asked: 0, rule: rule), 30, "沒指定就用規則的分鐘")
eq(NudgeMath.minutes(asked: 5, rule: rule), 5, "捷徑指定的分鐘優先")
eq(NudgeMath.minutes(asked: 0, rule: nil), 45, "都沒有就 45 分鐘")
eq(NudgeMath.minutes(asked: 9999, rule: nil), 600, "最多 600 分鐘")
let c1 = NudgeMath.content(rule, preview: false, seed: 1, appName: "抖音")
eq(c1.title, "餘溫", "沒開預覽：標題只寫餘溫")
eq(c1.body, "沈硯想跟妳說句話（抖音）", "沒開預覽：不寫那句話")
let c2 = NudgeMath.content(rule, preview: true, seed: 1, appName: "抖音")
eq(c2.title, "沈硯", "開了預覽：標題是角色")
eq(c2.body, "眼睛休息一下", "開了預覽：寫那句話")
eq(NudgeMath.content(anyRule, preview: true, seed: 0, appName: "").body, "林見想跟妳說句話", "沒有句子就退回不帶內容")
eq(NudgeMath.identifier(app: ""), "yw-nudge-any", "通知 id")

// ---------- 連結 ----------
let link = LinkMath.make("ask", [("text", "今天好累 & 想你"), ("character", "official_shenyan")])
check(link.hasPrefix("warmth://ask?"), "連結格式：\(link)")
let parsed = LinkMath.parse(link)
eq(parsed?.path ?? "", "ask", "讀回路徑")
eq(parsed?.query["text"] ?? "", "今天好累 & 想你", "中文與符號來回不變")
check(LinkMath.parse("https://example.com") == nil, "別的網址不算")
let lq = LinkQueue(store)
lq.push("warmth://watch", now: 1000)
lq.push("warmth://share", now: 2000)
eq(lq.take(now: 3000), ["warmth://watch", "warmth://share"], "照順序拿")
eq(lq.take(now: 3000), [], "拿過就沒有")
lq.push("warmth://old", now: 0)
eq(lq.take(now: 700_000), [], "10 分鐘以前的不算")

try? FileManager.default.removeItem(at: tmp)
print("\nWarmthCore：\(passed) 過、\(failed) 失敗")
exit(failed == 0 ? 0 : 1)
