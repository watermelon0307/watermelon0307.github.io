import Foundation

/// 主 App 與螢幕廣播擴充（WarmthBroadcast）共用的小暫存區：App Group 容器裡的 screen/ 資料夾。
///
/// - 只留最近 3 張縮小過的畫面（循環覆蓋），廣播結束、你按停止就全部刪掉；不進相簿、不備份、不上雲。
/// - 擴充每秒寫一次心跳；主 App 用心跳判斷「現在是不是正在廣播」。
/// - 主 App 要停止時寫入 stopRequest，擴充看到就自己結束廣播（App 不能直接關掉別的程序的廣播）。
/// 這個檔案同時編進主 App 與擴充，所以不能 import Capacitor。
/// App Group 的名字跟分享擴充、小工具用同一套規則（Shared/WarmthCore.swift 的 WarmthGroup）：
/// 平常是 group.io.github.watermelon0307.warmth；用 SideStore／AltStore 以她的 Apple ID 重簽時，重簽工具會把它改成
/// 「原名＋她的團隊編號」並寫進 Info.plist 的 ALTAppGroups，這裡就跟著用新名字，主 App 與廣播擴充才對得上。
/// 所以 WarmthCore.swift 也要編進廣播擴充（native/scripts/ios-add-device.rb 會加）。
enum ScreenShare {
    static let appGroup: String = WarmthGroup.current
    static let maxFrames = 3

    private static let kHeartbeat = "screen.heartbeat"
    private static let kStartedAt = "screen.startedAt"
    private static let kStopRequest = "screen.stopRequest"
    private static let kFrames = "screen.frames"

    struct Frame {
        let url: URL
        let at: TimeInterval
        let width: Int
        let height: Int
    }

    static var defaults: UserDefaults? { UserDefaults(suiteName: appGroup) }

    static var folder: URL? {
        guard let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup) else { return nil }
        let dir = base.appendingPathComponent("screen", isDirectory: true)
        if !FileManager.default.fileExists(atPath: dir.path) {
            try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            var u = dir
            var v = URLResourceValues()
            v.isExcludedFromBackup = true
            try? u.setResourceValues(v)
        }
        return dir
    }

    // MARK: 擴充端

    static func markStarted(_ at: TimeInterval) {
        clearFrames()
        let d = defaults
        d?.set(at, forKey: kStartedAt)
        d?.set(at, forKey: kHeartbeat)
        d?.removeObject(forKey: kStopRequest)
    }

    static func heartbeat() {
        defaults?.set(Date().timeIntervalSince1970, forKey: kHeartbeat)
    }

    static func markStopped() {
        clearFrames()
        let d = defaults
        d?.set(0, forKey: kHeartbeat)
        d?.set(0, forKey: kStartedAt)
    }

    /// 主 App 在廣播開始之後按了停止嗎？
    static func stopRequested() -> Bool {
        guard let d = defaults else { return false }
        let stop = d.double(forKey: kStopRequest)
        return stop > 0 && stop >= d.double(forKey: kStartedAt)
    }

    static func writeFrame(_ jpeg: Data, width: Int, height: Int, at: TimeInterval, slot: Int) {
        guard let dir = folder, let d = defaults else { return }
        let name = "frame-\(slot % maxFrames).jpg"
        let url = dir.appendingPathComponent(name)
        do {
            try jpeg.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        } catch {
            return
        }
        var list = (d.array(forKey: kFrames) as? [[String: Any]]) ?? []
        list.removeAll { ($0["file"] as? String) == name }
        list.append(["file": name, "at": at, "w": width, "h": height])
        if list.count > maxFrames { list.removeFirst(list.count - maxFrames) }
        d.set(list, forKey: kFrames)
    }

    // MARK: 主 App 端

    static func isBroadcasting() -> Bool {
        guard let d = defaults else { return false }
        let hb = d.double(forKey: kHeartbeat)
        return hb > 0 && Date().timeIntervalSince1970 - hb < 4
    }

    static func startedAt() -> TimeInterval { defaults?.double(forKey: kStartedAt) ?? 0 }

    static func requestStop() {
        defaults?.set(Date().timeIntervalSince1970, forKey: kStopRequest)
    }

    /// 最新的一張、而且拍在 `before` 之前（回到餘溫那一刻之前）的畫面
    static func latestFrame(before: TimeInterval) -> Frame? {
        guard let dir = folder, let list = defaults?.array(forKey: kFrames) as? [[String: Any]] else { return nil }
        let frames = list.compactMap { o -> Frame? in
            guard let f = o["file"] as? String, let at = o["at"] as? Double else { return nil }
            let url = dir.appendingPathComponent(f)
            guard FileManager.default.fileExists(atPath: url.path) else { return nil }
            return Frame(url: url, at: at, width: (o["w"] as? Int) ?? 0, height: (o["h"] as? Int) ?? 0)
        }
        return frames.filter { $0.at <= before }.max { $0.at < $1.at }
    }

    static func clearFrames() {
        if let dir = folder, let items = try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil) {
            for u in items { try? FileManager.default.removeItem(at: u) }
        }
        defaults?.removeObject(forKey: kFrames)
    }
}
