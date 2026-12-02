// 餘溫 iPhone App 與擴充共用、會碰到系統框架的小工具：縮圖、本機通知、鑰匙圈、找出這次安裝帶了哪些擴充。
// 主程式、分享擴充、廣播擴充都編進去（小工具擴充不需要）。純資料規則在 WarmthCore.swift。

import Foundation
import ImageIO
import CoreGraphics
import UniformTypeIdentifiers
import UserNotifications
import Security

// MARK: - 縮圖（ImageIO：不先把整張大圖解開，擴充的記憶體很少）

enum ImageKit {
    /// 任何圖片資料 → 長邊不超過 maxSide 的 JPEG（會照 EXIF 轉正）
    static func jpeg(from data: Data, maxSide: Int, quality: Double) -> (data: Data, w: Int, h: Int)? {
        guard let src = CGImageSourceCreateWithData(data as CFData, nil) else { return nil }
        let opts: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: maxSide,
            kCGImageSourceShouldCacheImmediately: true,
        ]
        guard let img = CGImageSourceCreateThumbnailAtIndex(src, 0, opts as CFDictionary) else { return nil }
        return encode(img, quality: quality)
    }

    /// 檔案網址版（相簿分享進來常常是檔案）
    static func jpeg(fromFile url: URL, maxSide: Int, quality: Double) -> (data: Data, w: Int, h: Int)? {
        guard let src = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
        let opts: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: maxSide,
            kCGImageSourceShouldCacheImmediately: true,
        ]
        guard let img = CGImageSourceCreateThumbnailAtIndex(src, 0, opts as CFDictionary) else { return nil }
        return encode(img, quality: quality)
    }

    static func encode(_ img: CGImage, quality: Double) -> (data: Data, w: Int, h: Int)? {
        let out = NSMutableData()
        guard let dst = CGImageDestinationCreateWithData(out as CFMutableData, UTType.jpeg.identifier as CFString, 1, nil) else { return nil }
        let props: [CFString: Any] = [kCGImageDestinationLossyCompressionQuality: quality]
        CGImageDestinationAddImage(dst, img, props as CFDictionary)
        guard CGImageDestinationFinalize(dst) else { return nil }
        return (out as Data, img.width, img.height)
    }

    /// 把一張 CGImage 縮到長邊 maxSide（廣播擴充用）
    static func scaled(_ img: CGImage, maxSide: Int) -> CGImage? {
        let size = WatchMath.fit(w: img.width, h: img.height, maxSide: maxSide)
        if size.0 == img.width && size.1 == img.height { return img }
        let info = CGImageAlphaInfo.noneSkipFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue
        guard size.0 > 0, size.1 > 0,
              let ctx = CGContext(data: nil, width: size.0, height: size.1, bitsPerComponent: 8, bytesPerRow: 0,
                                  space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: info) else { return nil }
        ctx.interpolationQuality = .medium
        ctx.draw(img, in: CGRect(x: 0, y: 0, width: size.0, height: size.1))
        return ctx.makeImage()
    }

    static func dataURL(_ jpeg: Data) -> String { "data:image/jpeg;base64," + jpeg.base64EncodedString() }

    /// 頁面給的 data:image/…;base64,… → Data
    static func decodeDataURL(_ s: String) -> Data? {
        guard s.hasPrefix("data:image/"), let comma = s.firstIndex(of: ",") else { return nil }
        return Data(base64Encoded: String(s[s.index(after: comma)...]))
    }
}

// MARK: - 本機通知（主程式、擴充都能發；權限是整個 App 共用的）

enum Notifier {
    /// userInfo 的 cap_extra 跟頁面用 LocalNotifications 排的通知同一個格式：她點了之後頁面知道要打開哪裡
    static func post(id: String, title: String, body: String, url: String, kind: String,
                     after seconds: TimeInterval = 0, completion: ((Bool) -> Void)? = nil) {
        let c = UNMutableNotificationContent()
        c.title = warmthClip(title, 60)
        c.body = warmthClip(body, 120)
        c.sound = .default
        c.threadIdentifier = "warmth"
        let extra: [String: Any] = ["src": "yw-native", "url": url, "kind": kind, "itemId": id]
        c.userInfo = ["cap_extra": extra]
        let trigger: UNNotificationTrigger? = seconds >= 1 ? UNTimeIntervalNotificationTrigger(timeInterval: seconds, repeats: false) : nil
        let req = UNNotificationRequest(identifier: id, content: c, trigger: trigger)
        UNUserNotificationCenter.current().add(req) { err in completion?(err == nil) }
    }

    static func cancel(_ ids: [String]) {
        guard !ids.isEmpty else { return }
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: ids)
    }

    /// granted｜denied｜prompt
    static func state(_ cb: @escaping (String) -> Void) {
        UNUserNotificationCenter.current().getNotificationSettings { s in
            switch s.authorizationStatus {
            case .authorized, .provisional, .ephemeral: cb("granted")
            case .denied: cb("denied")
            default: cb("prompt")
            }
        }
    }

    /// 還在排隊、id 開頭是 prefix 的通知
    static func pending(prefix: String, _ cb: @escaping ([String]) -> Void) {
        UNUserNotificationCenter.current().getPendingNotificationRequests { reqs in
            cb(reqs.map { $0.identifier }.filter { $0.hasPrefix(prefix) })
        }
    }
}

// MARK: - 鑰匙圈（B 版的模型金鑰；用 App Group 當共用群組，廣播擴充讀得到，別的 App 讀不到）

enum WarmthKeychain {
    static let service = "io.github.watermelon0307.warmth.live"

    private static func query(_ account: String) -> [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecAttrAccessGroup as String: WarmthGroup.current,
        ]
    }

    @discardableResult
    static func set(_ value: String, account: String) -> Bool {
        delete(account)
        var q = query(account)
        q[kSecValueData as String] = Data(value.utf8)
        q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        return SecItemAdd(q as CFDictionary, nil) == errSecSuccess
    }

    static func get(_ account: String) -> String? {
        var q = query(account)
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: AnyObject?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let d = out as? Data else { return nil }
        return String(data: d, encoding: .utf8)
    }

    static func has(_ account: String) -> Bool { get(account) != nil }

    static func delete(_ account: String) { SecItemDelete(query(account) as CFDictionary) }
}

// MARK: - 這次安裝帶了哪些擴充（免費帳號可能只裝了其中一個）

struct EmbeddedExtension {
    let bundleID: String
    let point: String
    let name: String
}

enum ExtensionInfo {
    static func embedded() -> [EmbeddedExtension] {
        guard let dir = Bundle.main.builtInPlugInsURL,
              let names = try? FileManager.default.contentsOfDirectory(atPath: dir.path) else { return [] }
        return names.filter { $0.hasSuffix(".appex") }.compactMap { n -> EmbeddedExtension? in
            guard let b = Bundle(url: dir.appendingPathComponent(n)), let id = b.bundleIdentifier,
                  let ext = b.infoDictionary?["NSExtension"] as? [String: Any],
                  let point = ext["NSExtensionPointIdentifier"] as? String else { return nil }
            return EmbeddedExtension(bundleID: id, point: point, name: (n as NSString).deletingPathExtension)
        }
    }

    static func find(_ point: String) -> EmbeddedExtension? { embedded().first { $0.point == point } }
}
