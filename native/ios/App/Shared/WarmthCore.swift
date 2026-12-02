// 餘溫 iPhone App 與三個擴充（分享、螢幕廣播、小工具）共用的資料規則。
//
// 這個檔只用 Foundation：主程式、每個擴充都把它編進去，也能單獨在 macOS／Linux 用 swiftc 編譯，
// 跑 native/ios/Tests/CoreTests 的單元測試（GitHub Actions 的 iOS 建置會先跑一次）。
// 碰到 UIKit、ImageIO、通知、鑰匙圈的寫在 WarmthKit.swift。
//
// App Group 資料夾（group.io.github.watermelon0307.warmth）裡的東西：
//   Warmth/inbox/<id>.json＋<id>.jpg   分享擴充、捷徑動作送進來、主程式還沒交給頁面的東西（最多 40 筆、72 小時）
//   Warmth/frames/f-<毫秒>.jpg          一起看（螢幕廣播）時存的畫面（最多 30 張，交給頁面後刪掉）
//   Warmth/watch-config.json            頁面寫：一起看開關、間隔、哪位角色；停止要求
//   Warmth/watch-state.json             廣播擴充寫：是不是正在廣播、心跳、存了幾張
//   Warmth/live.json、live-lines.json   B 版（她同意後才有）：模型設定（不含金鑰）與 TA 已經用通知說過的話
//   Warmth/nudge.json                   提醒放下手機：每個 App 幾分鐘後、哪位角色、預先寫好的句子
//   Warmth/widget.json＋widget-avatar.jpg  小工具：TA 的最後一句或心情
//   Warmth/characters.json              「捷徑」裡挑角色用的名單（只有 id 與名字）
//   Warmth/links.json                   捷徑動作要主程式打開的連結（warmth://…），主程式打開時交給頁面

import Foundation

enum WarmthIDs {
    static let defaultGroup = "group.io.github.watermelon0307.warmth"
    static let mainBundle = "io.github.watermelon0307.warmth"
    static let scheme = "warmth"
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

// MARK: - 一起看（螢幕廣播）

struct WatchConfig: Codable, Equatable {
    /// 她在「這台手機」打開了「一起看」（頁面同步過來）；沒打開時廣播擴充一開始就停
    var allowed: Bool = false
    var intervalSec: Int = 20
    var characterId: String = ""
    var name: String = "TA"
    /// B 版：她同意讓這支手機直接用她的模型金鑰，廣播時 TA 用通知說話
    var live: Bool = false
    /// 頁面按「開始一起看」的時間
    var requestedAt: Int64 = 0
    /// 頁面要求停止的時間（廣播擴充看到比開始時間晚就停）
    var stopAt: Int64 = 0
}

struct WatchState: Codable, Equatable {
    var running: Bool = false
    var since: Int64 = 0
    var frames: Int = 0
    var lastFrameAt: Int64 = 0
    var heartbeat: Int64 = 0
    var endedAt: Int64 = 0
    /// B 版這次說了幾句
    var spoken: Int = 0
    /// 最後一次停下來的原因（給頁面看）
    var note: String = ""
}

enum WatchMath {
    static let maxFrames = 30
    /// 心跳超過這麼久沒更新就當作廣播已經不在了（擴充被系統收掉時不會有機會寫「停了」）
    static let staleMs: Int64 = 45_000

    static func clampInterval(_ s: Int) -> Int { s <= 0 ? 20 : max(8, min(300, s)) }

    static func due(now: Int64, last: Int64, intervalSec: Int) -> Bool {
        last == 0 || now - last >= Int64(clampInterval(intervalSec)) * 1000
    }

    static func alive(_ s: WatchState, now: Int64) -> Bool {
        s.running && now - max(s.heartbeat, s.since) < staleMs
    }

    static func shouldStop(config c: WatchConfig, state s: WatchState) -> Bool {
        !c.allowed || (c.stopAt > 0 && c.stopAt >= s.since)
    }

    /// 長邊縮到 maxSide 以內（不放大），保持比例
    static func fit(w: Int, h: Int, maxSide: Int) -> (Int, Int) {
        guard w > 0, h > 0 else { return (0, 0) }
        let m = max(w, h)
        if m <= maxSide { return (w, h) }
        let s = Double(maxSide) / Double(m)
        return (max(1, Int((Double(w) * s).rounded())), max(1, Int((Double(h) * s).rounded())))
    }
}

final class FrameStore {
    let dir: URL
    private let fm = FileManager.default

    init(_ store: WarmthStore) { dir = store.dir("frames") }

    static func name(at: Int64) -> String { "f-\(at).jpg" }

    static func time(of name: String) -> Int64? {
        guard name.hasPrefix("f-"), name.hasSuffix(".jpg") else { return nil }
        return Int64(name.dropFirst(2).dropLast(4))
    }

    func list() -> [(name: String, at: Int64)] {
        let files = (try? fm.contentsOfDirectory(atPath: dir.path)) ?? []
        return files.compactMap { f in FrameStore.time(of: f).map { (name: f, at: $0) } }.sorted { $0.at < $1.at }
    }

    @discardableResult
    func save(_ jpeg: Data, at: Int64) -> String? {
        let n = FrameStore.name(at: at)
        do { try jpeg.write(to: dir.appendingPathComponent(n), options: .atomic) } catch { return nil }
        let all = list()
        if all.count > WatchMath.maxFrames {
            for f in all.prefix(all.count - WatchMath.maxFrames) { try? fm.removeItem(at: dir.appendingPathComponent(f.name)) }
        }
        return n
    }

    /// 拿走 after 之後的畫面（最多 limit 張，取最新的；拿走就刪，較舊的也一起刪）
    func take(after: Int64 = 0, limit: Int = WatchMath.maxFrames) -> [(at: Int64, data: Data)] {
        let all = list()
        var out: [(at: Int64, data: Data)] = []
        let fresh = all.filter { $0.at > after }
        for f in fresh.suffix(max(0, limit)) {
            if let d = try? Data(contentsOf: dir.appendingPathComponent(f.name)) { out.append((at: f.at, data: d)) }
        }
        for f in all { try? fm.removeItem(at: dir.appendingPathComponent(f.name)) }
        return out
    }

    func clear() { for f in list() { try? fm.removeItem(at: dir.appendingPathComponent(f.name)) } }
}

// MARK: - B 版：廣播時 TA 直接用她的模型說一句（她同意才有）

/// 頁面（頁內後端）組好的設定；金鑰不在這裡，存在鑰匙圈
struct LivePack: Codable, Equatable {
    /// openai（OpenAI 相容）｜anthropic
    var kind: String
    var baseUrl: String
    var model: String
    /// 頁面照人設、分級與安全規則組好的系統提示詞（原生端不自己組）
    var system: String
    var characterId: String
    var name: String
    var minGapSec: Int = 45
    var maxPerDay: Int = 40
    var maxTokens: Int = 120
    var consentAt: Int64 = 0
}

struct LiveQuota: Codable, Equatable {
    var day: String = ""
    var count: Int = 0
    var lastAt: Int64 = 0
}

struct LiveLine: Codable, Equatable {
    var text: String
    var at: Int64
    var characterId: String
}

enum LiveMath {
    static func dayKey(_ ms: Int64, tz: TimeZone = .current) -> String {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = tz
        let c = cal.dateComponents([.year, .month, .day], from: Date(timeIntervalSince1970: Double(ms) / 1000))
        return String(format: "%04ld-%02ld-%02ld", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }

    static func canSpeak(_ q: LiveQuota, pack: LivePack, now: Int64, tz: TimeZone = .current) -> Bool {
        let gap = Int64(max(30, min(600, pack.minGapSec))) * 1000
        if q.lastAt > 0 && now - q.lastAt < gap { return false }
        let today = dayKey(now, tz: tz)
        let used = q.day == today ? q.count : 0
        return used < max(1, min(200, pack.maxPerDay))
    }

    static func spent(_ q: LiveQuota, now: Int64, tz: TimeZone = .current) -> LiveQuota {
        let today = dayKey(now, tz: tz)
        return LiveQuota(day: today, count: (q.day == today ? q.count : 0) + 1, lastAt: now)
    }

    /// 模型回來的字整理成一句：拿掉 <think>…</think>、引號、換行；「略過」或空白＝這次不說
    static func clean(_ raw: String, max: Int = 80) -> String? {
        var s = raw
        while let a = s.range(of: "<think>"), let b = s.range(of: "</think>", range: a.upperBound..<s.endIndex) {
            s.removeSubrange(a.lowerBound..<b.upperBound)
        }
        if let a = s.range(of: "<think>") { s.removeSubrange(a.lowerBound..<s.endIndex) }
        s = s.replacingOccurrences(of: "\r", with: " ").replacingOccurrences(of: "\n", with: " ")
        s = s.trimmingCharacters(in: .whitespacesAndNewlines)
        let quotes: Set<Character> = ["\"", "「", "」", "“", "”", "'"]
        while let f = s.first, quotes.contains(f) { s.removeFirst() }
        while let l = s.last, quotes.contains(l) { s.removeLast() }
        s = s.trimmingCharacters(in: .whitespacesAndNewlines)
        if s.isEmpty { return nil }
        let skip = ["略過", "（略過）", "(略過)", "SKIP", "skip", "PASS"]
        if skip.contains(s) || s.hasPrefix("略過") { return nil }
        return warmthClip(s, max)
    }

    /// 端點：OpenAI 相容 → <baseUrl>/chat/completions；Anthropic → <baseUrl>/v1/messages
    static func endpoint(_ pack: LivePack) -> URL? {
        var base = pack.baseUrl.trimmingCharacters(in: .whitespacesAndNewlines)
        while base.hasSuffix("/") { base.removeLast() }
        if pack.kind == "anthropic" {
            if base.isEmpty { base = "https://api.anthropic.com" }
            if base.hasSuffix("/v1/messages") { return URL(string: base) }
            return URL(string: base.hasSuffix("/v1") ? base + "/messages" : base + "/v1/messages")
        }
        if base.isEmpty { base = "https://api.openai.com/v1" }
        if base.hasSuffix("/chat/completions") { return URL(string: base) }
        return URL(string: base + "/chat/completions")
    }

    /// 給模型的那一則使用者訊息（文字部分）；recent 是這次一起看已經說過的話，避免重複
    static func userText(recent: [String]) -> String {
        var t = "這是她現在手機畫面的截圖。用一句自然的話回應她正在看的東西（30 字以內，像傳訊息一樣，不要描述截圖本身）。如果畫面跟上一次差不多、或沒什麼好說的，只回「略過」。"
        let r = recent.suffix(3).filter { !$0.isEmpty }
        if !r.isEmpty { t += "\n剛剛已經說過：" + r.joined(separator: "／") }
        return t
    }

    /// 組請求的 JSON（不含金鑰）；金鑰由呼叫的人放進標頭
    static func body(_ pack: LivePack, jpegBase64: String, recent: [String]) -> [String: Any] {
        let text = userText(recent: recent)
        let maxTok = max(32, min(400, pack.maxTokens))
        let textPart: [String: Any] = ["type": "text", "text": text]
        if pack.kind == "anthropic" {
            let source: [String: Any] = ["type": "base64", "media_type": "image/jpeg", "data": jpegBase64]
            let imagePart: [String: Any] = ["type": "image", "source": source]
            let user: [String: Any] = ["role": "user", "content": [imagePart, textPart]]
            let out: [String: Any] = ["model": pack.model, "max_tokens": maxTok, "system": pack.system, "messages": [user]]
            return out
        }
        let imageURL: [String: Any] = ["url": "data:image/jpeg;base64," + jpegBase64]
        let imagePart: [String: Any] = ["type": "image_url", "image_url": imageURL]
        let system: [String: Any] = ["role": "system", "content": pack.system]
        let user: [String: Any] = ["role": "user", "content": [textPart, imagePart]]
        let out: [String: Any] = ["model": pack.model, "max_tokens": maxTok, "messages": [system, user]]
        return out
    }

    /// 從回應 JSON 取出文字
    static func parse(_ kind: String, _ json: Any) -> String? {
        guard let o = json as? [String: Any] else { return nil }
        if kind == "anthropic" {
            let parts = (o["content"] as? [[String: Any]]) ?? []
            let t = parts.compactMap { ($0["type"] as? String) == "text" ? $0["text"] as? String : nil }.joined()
            return t.isEmpty ? nil : t
        }
        guard let ch = (o["choices"] as? [[String: Any]])?.first, let msg = ch["message"] as? [String: Any] else { return nil }
        if let s = msg["content"] as? String { return s }
        if let parts = msg["content"] as? [[String: Any]] {
            let t = parts.compactMap { $0["text"] as? String }.joined()
            return t.isEmpty ? nil : t
        }
        return nil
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

    /// warmth://ask?text=…&character=…、warmth://chat?character=…、warmth://watch、warmth://share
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
