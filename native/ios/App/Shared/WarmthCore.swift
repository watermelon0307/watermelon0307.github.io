// 餘溫 iPhone App 與兩個擴充（分享 WarmthShare、小工具 WarmthWidget）共用的資料規則（WarmthDevice 外掛用）。
// 螢幕廣播（WarmthBroadcast）是螢幕感知的，資料放在自己的 ScreenShare.swift（App Group 裡的 screen/ 資料夾）；
// 它只借這個檔的 WarmthGroup 決定 App Group 的名字（SideStore／AltStore 重簽後會改名），所以這個檔也編進廣播擴充。
//
// 這個檔只用 Foundation：主程式、每個擴充都把它編進去，也能單獨在 macOS／Linux 用 swiftc 編譯，
// 跑 native/ios/Tests/CoreTests 的單元測試（GitHub Actions 的 iOS 建置會先跑一次）。
// 碰到 UIKit、ImageIO、通知、鑰匙圈的寫在 WarmthKit.swift。
//
// App Group 資料夾（group.io.github.watermelon0307.warmth）裡的東西：
//   Warmth/inbox/<id>.json＋<id>.jpg   分享擴充、捷徑動作送進來、主程式還沒交給頁面的東西（最多 40 筆、72 小時）
//   Warmth/nudge.json                   提醒放下手機：每個 App 幾分鐘後、哪位角色、預先寫好的句子
//   Warmth/widget.json＋widget-avatar.jpg  小工具：TA 的最後一句或心情
//   Warmth/characters.json              「捷徑」裡挑角色用的名單（只有 id 與名字）
//   Warmth/links.json                   捷徑動作要主程式打開的連結（io.github.watermelon0307.warmth://…），主程式打開時交給頁面

import Foundation

enum WarmthIDs {
    static let defaultGroup = "group.io.github.watermelon0307.warmth"
    static let mainBundle = "io.github.watermelon0307.warmth"
    /// 跟 Info.plist 的 CFBundleURLSchemes 同一個（main 已註冊，App 內登入回跳也用它）
    static let scheme = "io.github.watermelon0307.warmth"
    static let broadcastPoint = "com.apple.broadcast-services-upload"
    static let sharePoint = "com.apple.share-services"
    static let widgetPoint = "com.apple.widgetkit-extension"
}

/// 現在時間（毫秒，跟網頁的 Date.now() 一樣）
func warmthNowMs() -> Int64 { Int64((Date().timeIntervalSince1970 * 1000).rounded()) }

/// 依「字」截斷（不會把中文或表情符號切一半），超過就加「…」
func warmthClip(_ s: String, _ n: Int) -> String {
    if n <= 0 { return "" }
    if s.count <= n { return s }
    return String(s.prefix(max(0, n - 1))) + "…"
}

// MARK: - App Group 的名字

enum WarmthGroup {
    /// AltStore／SideStore 用她的 Apple ID 重新簽名時，會把 App Group 改成「原名＋她的團隊編號」，
    /// 並把新名字寫進 Info.plist 的 ALTAppGroups。所以先看 ALTAppGroups，沒有才用原名。
    /// 擴充自己的 Info.plist 沒寫的話，再看外面那個主程式的 Info.plist。
    static func identifier(info: [String: Any]?, hostInfo: [String: Any]? = nil) -> String {
        for dict in [info, hostInfo] {
            if let groups = dict?["ALTAppGroups"] as? [String], !groups.isEmpty {
                return groups.first(where: { $0.hasPrefix(WarmthIDs.defaultGroup) }) ?? groups[0]
            }
        }
        return WarmthIDs.defaultGroup
    }

    /// 擴充（.appex）所在的主程式 Info.plist：App.app/PlugIns/X.appex → App.app/Info.plist
    static func hostInfo(bundleURL: URL) -> [String: Any]? {
        guard bundleURL.pathExtension == "appex" else { return nil }
        let host = bundleURL.deletingLastPathComponent().deletingLastPathComponent()
        guard let data = try? Data(contentsOf: host.appendingPathComponent("Info.plist")) else { return nil }
        return (try? PropertyListSerialization.propertyList(from: data, format: nil)) as? [String: Any]
    }

    static var current: String {
        identifier(info: Bundle.main.infoDictionary, hostInfo: hostInfo(bundleURL: Bundle.main.bundleURL))
    }

    static var containerURL: URL? {
        #if os(iOS)
        return FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: current)
        #else
        return nil
        #endif
    }
}

// MARK: - 存取 App Group 裡的檔案

final class WarmthStore {
    let root: URL
    private let fm = FileManager.default

    init(root: URL) {
        self.root = root
        try? fm.createDirectory(at: root, withIntermediateDirectories: true)
    }

    /// App Group 打不開（例如安裝方式沒有幫她註冊 App Group）就回 nil：呼叫的地方要照實告訴她
    static func shared() -> WarmthStore? {
        guard let base = WarmthGroup.containerURL else { return nil }
        return WarmthStore(root: base.appendingPathComponent("Warmth", isDirectory: true))
    }

    func url(_ name: String) -> URL { root.appendingPathComponent(name) }

    func dir(_ name: String) -> URL {
        let u = root.appendingPathComponent(name, isDirectory: true)
        try? fm.createDirectory(at: u, withIntermediateDirectories: true)
        return u
    }

    func read<T: Decodable>(_ type: T.Type, _ name: String) -> T? {
        guard let data = try? Data(contentsOf: url(name)) else { return nil }
        return try? JSONDecoder().decode(type, from: data)
    }

    @discardableResult
    func write<T: Encodable>(_ value: T, _ name: String) -> Bool {
        guard let data = try? JSONEncoder().encode(value) else { return false }
        do { try data.write(to: url(name), options: .atomic); return true } catch { return false }
    }

    func remove(_ name: String) { try? fm.removeItem(at: url(name)) }

    func exists(_ name: String) -> Bool { fm.fileExists(atPath: url(name).path) }
}

// MARK: - 收件匣：分享擴充與捷徑動作送進來的東西

struct InboxItem: Codable, Equatable {
    var id: String
    /// image｜url｜text｜ask（「問 TA」）｜chat（打開某個聊天）
    var kind: String
    var text: String?
    var url: String?
    /// 圖片檔名（同一個資料夾裡的 <id>.jpg）
    var imageFile: String?
    var w: Int?
    var h: Int?
    /// share-extension｜intent｜backtap
    var from: String
    var at: Int64
    var characterId: String?
    var app: String?
}

final class InboxStore {
    static let maxItems = 40
    static let maxAgeMs: Int64 = 72 * 3600 * 1000
    let dir: URL
    private let fm = FileManager.default

    init(_ store: WarmthStore) { dir = store.dir("inbox") }

    static func newID(now: Int64 = warmthNowMs()) -> String {
        "in-\(now)-\(UInt32.random(in: 0...UInt32.max) % 1_000_000)"
    }

    /// 先寫圖、再寫說明檔：讀的人只看 .json，所以不會讀到寫一半的圖
    func add(_ item: InboxItem, image: Data?) throws {
        var it = item
        if let image = image {
            let name = it.id + ".jpg"
            try image.write(to: dir.appendingPathComponent(name), options: .atomic)
            it.imageFile = name
        }
        let data = try JSONEncoder().encode(it)
        try data.write(to: dir.appendingPathComponent(it.id + ".json"), options: .atomic)
        prune(now: it.at)
    }

    func list(now: Int64 = warmthNowMs()) -> [InboxItem] {
        let files = (try? fm.contentsOfDirectory(atPath: dir.path)) ?? []
        var out: [InboxItem] = []
        for f in files where f.hasSuffix(".json") {
            guard let d = try? Data(contentsOf: dir.appendingPathComponent(f)),
                  let it = try? JSONDecoder().decode(InboxItem.self, from: d) else { continue }
            if now - it.at <= InboxStore.maxAgeMs { out.append(it) }
        }
        return out.sorted { $0.at == $1.at ? $0.id < $1.id : $0.at < $1.at }
    }

    func imageData(_ item: InboxItem) -> Data? {
        guard let f = item.imageFile else { return nil }
        return try? Data(contentsOf: dir.appendingPathComponent(f))
    }

    func remove(_ item: InboxItem) {
        try? fm.removeItem(at: dir.appendingPathComponent(item.id + ".json"))
        if let f = item.imageFile { try? fm.removeItem(at: dir.appendingPathComponent(f)) }
    }

    /// 全部拿走（拿完就刪）：主程式交給頁面時用
    func take(now: Int64 = warmthNowMs()) -> [(InboxItem, Data?)] {
        prune(now: now)
        let items = list(now: now)
        var out: [(InboxItem, Data?)] = []
        for it in items {
            out.append((it, imageData(it)))
            remove(it)
        }
        return out
    }

    /// 太舊的刪掉；超過 40 筆從最舊的刪；沒有說明檔的孤兒圖片也刪
    func prune(now: Int64 = warmthNowMs()) {
        let files = (try? fm.contentsOfDirectory(atPath: dir.path)) ?? []
        var items: [InboxItem] = []
        var kept = Set<String>()
        for f in files where f.hasSuffix(".json") {
            let u = dir.appendingPathComponent(f)
            guard let d = try? Data(contentsOf: u), let it = try? JSONDecoder().decode(InboxItem.self, from: d) else {
                try? fm.removeItem(at: u); continue
            }
            if now - it.at > InboxStore.maxAgeMs { remove(it) } else { items.append(it) }
        }
        items.sort { $0.at < $1.at }
        while items.count > InboxStore.maxItems { remove(items.removeFirst()) }
        for it in items { kept.insert(it.id + ".json"); if let f = it.imageFile { kept.insert(f) } }
        for f in files where !kept.contains(f) && !f.hasSuffix(".json") {
            // 圖片寫好、說明檔還沒寫的那一瞬間不要刪：只刪一分鐘以前的
            let u = dir.appendingPathComponent(f)
            let mod = (try? fm.attributesOfItem(atPath: u.path)[.modificationDate] as? Date) ?? Date.distantPast
            if Date().timeIntervalSince(mod) > 60 { try? fm.removeItem(at: u) }
        }
    }

    func count(now: Int64 = warmthNowMs()) -> Int { list(now: now).count }
}

// MARK: - 縮圖尺寸

enum ImageMath {
    /// 長邊縮到 maxSide 以內（不放大），保持比例
    static func fit(w: Int, h: Int, maxSide: Int) -> (Int, Int) {
        guard w > 0, h > 0 else { return (0, 0) }
        let m = max(w, h)
        if m <= maxSide { return (w, h) }
        let s = Double(maxSide) / Double(m)
        return (max(1, Int((Double(w) * s).rounded())), max(1, Int((Double(h) * s).rounded())))
    }
}

// MARK: - 提醒放下手機

struct NudgeRule: Codable, Equatable {
    var app: String
    var afterMin: Int
    var characterId: String
    var name: String
    var lines: [String]
}

struct NudgeConfig: Codable, Equatable {
    var rules: [NudgeRule] = []
    /// 鎖定畫面的通知要不要直接寫出那句提醒（預設只寫「沈硯想跟妳說句話」）
    var preview: Bool = false
    var updatedAt: Int64 = 0
}

enum NudgeMath {
    static func identifier(app: String) -> String { "yw-nudge-" + (app.isEmpty ? "any" : app) }

    /// 先找同一個 App 的規則，沒有就用「任何 App」（any），再沒有就用第一條
    static func rule(for app: String, in cfg: NudgeConfig?) -> NudgeRule? {
        guard let cfg = cfg, !cfg.rules.isEmpty else { return nil }
        return cfg.rules.first(where: { $0.app == app }) ?? cfg.rules.first(where: { $0.app == "any" || $0.app == "*" }) ?? cfg.rules.first
    }

    static func minutes(asked: Int, rule: NudgeRule?) -> Int {
        let m = asked > 0 ? asked : (rule?.afterMin ?? 45)
        return max(1, min(600, m))
    }

    static func line(_ rule: NudgeRule?, seed: Int) -> String? {
        guard let lines = rule?.lines.filter({ !$0.trimmingCharacters(in: .whitespaces).isEmpty }), !lines.isEmpty else { return nil }
        return lines[abs(seed) % lines.count]
    }

    /// 通知的標題與內文：沒開預覽就只寫誰想跟她說話
    static func content(_ rule: NudgeRule?, preview: Bool, seed: Int, appName: String) -> (title: String, body: String) {
        let who = (rule?.name.isEmpty == false ? rule!.name : "TA")
        if preview, let l = line(rule, seed: seed) { return (who, warmthClip(l, 120)) }
        let tail = appName.isEmpty ? "" : "（\(appName)）"
        return ("餘溫", warmthClip("\(who)想跟妳說句話" + tail, 120))
    }
}

// MARK: - 小工具、捷徑裡的角色名單、待開的連結

struct WidgetSnapshot: Codable, Equatable {
    var characterId: String
    var name: String
    /// TA 的最後一句（頁面決定要不要放；沒放就只顯示心情或「傳了一則訊息」）
    var line: String
    var mood: String
    var at: Int64
    var avatarFile: String?
}

// 單次選擇顯示的當日摘要。不要把帳號、商家、交易內容、訂閱名稱放入小工具的共享區。
struct MoneySnapshot: Codable, Equatable {
    static let file = "cheese-wallet.json"
    static let kind = "ChizhiCheeseWallet"
    let madeAt: Int64
    let expires: Int64
    let currency: String
    let spending: Double
    let available: Double?
    let progress: Double?
    let renewal: Double?

    static func make(now: Int64, currency: String, spending: Double, available: Double? = nil,
                     progress: Double? = nil, renewal: Double? = nil, calendar: Calendar = .current) -> MoneySnapshot? {
        guard currency.utf8.count == 3, currency.utf8.allSatisfy({ $0 >= 65 && $0 <= 90 }),
              [spending, available, renewal].compactMap({ $0 }).allSatisfy({ $0.isFinite && abs($0) <= 1e14 }),
              progress.map({ $0.isFinite && (0...1).contains($0) }) ?? true,
              renewal.map({ $0 >= 0 }) ?? true else { return nil }
        let date = Date(timeIntervalSince1970: Double(now) / 1000)
        guard let end = calendar.dateInterval(of: .day, for: date)?.end else { return nil }
        let expires = min(Int64(end.timeIntervalSince1970 * 1000), now + 86400000)
        return MoneySnapshot(madeAt: now, expires: expires, currency: currency, spending: spending,
                             available: available, progress: progress, renewal: renewal)
    }
    func valid(at now: Int64, calendar: Calendar = .current) -> Bool {
        now >= madeAt && now < expires && calendar.isDate(Date(timeIntervalSince1970: Double(now) / 1000),
                                                        inSameDayAs: Date(timeIntervalSince1970: Double(madeAt) / 1000))
    }
}

struct CharacterRef: Codable, Equatable {
    var id: String
    var name: String
}

struct PendingLink: Codable, Equatable {
    var url: String
    var at: Int64
}

enum LinkMath {
    /// 查詢字串只留英數與 -._~，其他（中文、&、=、空白）一律百分比編碼，來回不會變
    static let safe = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")

    static func enc(_ s: String) -> String { s.addingPercentEncoding(withAllowedCharacters: safe) ?? "" }

    /// <scheme>://ask?text=…&character=…、<scheme>://chat?character=…、<scheme>://screen、<scheme>://share
    static func make(_ path: String, _ query: [(String, String)] = []) -> String {
        var s = WarmthIDs.scheme + "://" + path
        if !query.isEmpty { s += "?" + query.map { enc($0.0) + "=" + enc($0.1) }.joined(separator: "&") }
        return s
    }

    static func parse(_ s: String) -> (path: String, query: [String: String])? {
        guard let c = URLComponents(string: s), c.scheme == WarmthIDs.scheme else { return nil }
        var q: [String: String] = [:]
        for it in c.queryItems ?? [] { q[it.name] = it.value ?? "" }
        let path = (c.host ?? "") + c.path
        return (path, q)
    }
}

/// 捷徑動作排給主程式的連結（最多 10 個、10 分鐘內有效）
final class LinkQueue {
    let store: WarmthStore
    init(_ store: WarmthStore) { self.store = store }

    func push(_ url: String, now: Int64 = warmthNowMs()) {
        var a = (store.read([PendingLink].self, "links.json") ?? []).filter { now - $0.at < 600_000 }
        a.append(PendingLink(url: url, at: now))
        store.write(Array(a.suffix(10)), "links.json")
    }

    func take(now: Int64 = warmthNowMs()) -> [String] {
        let a = (store.read([PendingLink].self, "links.json") ?? []).filter { now - $0.at < 600_000 }
        store.remove("links.json")
        return a.map { $0.url }
    }
}

// 使用本地日曆加天數，讓日光節約時間的 23 或 25 小時日也只算一天。
struct AgendaWindow {
    let start: Date
    let end: Date
    let zone: TimeZone
    let calendar: Calendar

    init?(from: String, through: String, timezone: String) {
        guard let zone = TimeZone(identifier: timezone), from.utf8.count == 10, through.utf8.count == 10 else { return nil }
        var c = Calendar(identifier: .gregorian)
        c.timeZone = zone
        let f = DateFormatter()
        f.calendar = c
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = zone
        f.dateFormat = "yyyy-MM-dd"
        f.isLenient = false
        guard let start = f.date(from: from), let last = f.date(from: through),
              f.string(from: start) == from, f.string(from: last) == through, start <= last,
              let days = c.dateComponents([.day], from: start, to: last).day, days < 31,
              let end = c.date(byAdding: .day, value: 1, to: last) else { return nil }
        self.zone = zone
        self.calendar = c
        self.start = start
        self.end = end
    }

    func day(_ date: Date, in tz: TimeZone? = nil) -> String {
        let parts = calendar.dateComponents(in: tz ?? zone, from: date)
        return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
    }

    func reminder(_ parts: DateComponents) -> [String: String]? {
        guard parts.year != nil, parts.month != nil, parts.day != nil else { return nil }
        var c = parts.calendar ?? calendar
        c.timeZone = parts.timeZone ?? zone
        guard let date = c.date(from: parts), date >= start, date < end else { return nil }
        var value = ["due": day(date)]
        if parts.hour != nil {
            let v = calendar.dateComponents([.hour, .minute], from: date)
            value["time"] = String(format: "%02d:%02d", v.hour ?? 0, v.minute ?? 0)
        }
        return value
    }
}
