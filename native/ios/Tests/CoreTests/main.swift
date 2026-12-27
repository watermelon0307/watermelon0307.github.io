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

// ---------- 縮圖尺寸 ----------
check(ImageMath.fit(w: 1179, h: 2556, maxSide: 720) == (332, 720), "直式縮到長邊 720")
check(ImageMath.fit(w: 600, h: 400, maxSide: 720) == (600, 400), "小圖不放大")
check(ImageMath.fit(w: 0, h: 10, maxSide: 720) == (0, 0), "壞尺寸")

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
check(link.hasPrefix("io.github.watermelon0307.warmth://ask?"), "連結格式：\(link)")
let parsed = LinkMath.parse(link)
eq(parsed?.path ?? "", "ask", "讀回路徑")
eq(parsed?.query["text"] ?? "", "今天好累 & 想你", "中文與符號來回不變")
check(LinkMath.parse("https://example.com") == nil, "別的網址不算")
let lq = LinkQueue(store)
lq.push("io.github.watermelon0307.warmth://screen", now: 1000)
lq.push("io.github.watermelon0307.warmth://share", now: 2000)
eq(lq.take(now: 3000), ["io.github.watermelon0307.warmth://screen", "io.github.watermelon0307.warmth://share"], "照順序拿")
eq(lq.take(now: 3000), [], "拿過就沒有")
lq.push("io.github.watermelon0307.warmth://old", now: 0)
eq(lq.take(now: 700_000), [], "10 分鐘以前的不算")

let local = TimeZone(secondsFromGMT: 8 * 3600)!
var walletCalendar = Calendar(identifier: .gregorian)
walletCalendar.timeZone = local
let snapshotTime: Int64 = 1_798_000_000_000
if let money = MoneySnapshot.make(now: snapshotTime, currency: "TWD", spending: 820, available: 1920,
                                  progress: 0.425, renewal: 149, calendar: walletCalendar) {
    check(money.valid(at: snapshotTime, calendar: walletCalendar), "當日有效")
    check(!money.valid(at: money.expires, calendar: walletCalendar), "跨日後不讀前一天摘要")
    check(!money.valid(at: snapshotTime - 1, calendar: walletCalendar), "時間回撥不讀摘要")
    check(money.expires <= snapshotTime + 86400000, "不超過一天")
    let bytes = try JSONEncoder().encode(money)
    let json = try JSONSerialization.jsonObject(with: bytes) as! [String: Any]
    eq(Set(json.keys), Set(["madeAt","expires","currency","spending","available","progress","renewal"]), "只含數字與幣別")
} else { check(false, "可建立當日錢包摘要") }
check(MoneySnapshot.make(now: snapshotTime, currency: "twd", spending: 0) == nil, "幣別代碼格式")
check(MoneySnapshot.make(now: snapshotTime, currency: "USD", spending: .infinity) == nil, "非有限數字")
check(MoneySnapshot.make(now: snapshotTime, currency: "JPY", spending: 0, progress: 1.1) == nil, "進度上限")
eq(LinkMath.parse(LinkMath.make("wallet", [("view","add")]))?.query["view"], "add", "捷徑只開記帳表單")

let agenda = AgendaWindow(from: "2026-03-08", through: "2026-03-08", timezone: "America/New_York")!
eq(agenda.end.timeIntervalSince(agenda.start), 23 * 3600, "跨日光節約時間的一天")
check(AgendaWindow(from: "2026-01-01", through: "2026-01-31", timezone: "Asia/Taipei") != nil, "日程可帶入整個月")
check(AgendaWindow(from: "2026-01-01", through: "2026-02-01", timezone: "Asia/Taipei") == nil, "最多 31 天")
check(AgendaWindow(from: "2026-02-29", through: "2026-03-01", timezone: "UTC") == nil, "日期不能自動進位")
eq(agenda.reminder(DateComponents(year: 2026, month: 3, day: 8)), ["due":"2026-03-08"], "全天提醒不加時間")
eq(agenda.reminder(DateComponents(timeZone: local, year: 2026, month: 3, day: 9, hour: 1, minute: 28)), ["due":"2026-03-08", "time":"13:28"], "依日曆時區帶入提醒")
check(agenda.reminder(DateComponents(year: 2026, month: 3, day: 7)) == nil, "範圍外不帶入")
try? FileManager.default.removeItem(at: tmp)
print("\nWarmthCore：\(passed) 過、\(failed) 失敗")
exit(failed == 0 ? 0 : 1)
