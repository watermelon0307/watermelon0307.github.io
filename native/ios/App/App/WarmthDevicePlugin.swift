// 原生外掛 WarmthDevice（iPhone／iPad）：網頁裡的 window.YWDevice 透過 yw-device-ios.js 呼叫這裡。
// 方法名稱與 Android 版同一組（APP-ARCH.md §4.4）；iPhone 做不到的（讀別的 App 的通知、使用時間、懸浮、替她點螢幕）
// 這裡根本沒有，核心會照實回「做不到」。
//
// 成功：call.resolve([...])；失敗：call.reject(台灣繁體中文說明, 錯誤碼)，錯誤碼用
// UNSUPPORTED／DENIED／NEED_SETUP／NEED_GESTURE／NEED_CONFIRM／CANCEL／BUSY（核心會轉成頁面的 code）。
//
// 事件（retainUntilConsumed：頁面還沒載好時先留著）：
//   share     分享擴充、捷徑動作送進來的東西 {id, kind, text?, url?, image?, from, at, characterId?, app?}
//   deeplink  io.github.watermelon0307.warmth://… 連結（捷徑動作、小工具、通知）
//   resume    回到前景（權限可能變了）
//
// 一起看（螢幕廣播）不在這裡：用 main 上的螢幕感知外掛 WarmthScreen（ScreenSensePlugin.swift＋WarmthBroadcast 擴充），
// 畫面交回網頁、在裝置上辨識、她預覽後才傳。wt-app 原本的 B 版（廣播擴充拿她的金鑰直接打模型）沒有接進來。

import Foundation
import UIKit
import Capacitor
import UserNotifications
import WidgetKit

@objc(WarmthDevicePlugin)
public class WarmthDevicePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WarmthDevicePlugin"
    public let jsName = "WarmthDevice"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "capabilities", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "permissionStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "permissionRequest", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "appsList", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "appsOpen", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sharePending", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "linksPending", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "nudgeSet", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "nudgeClear", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "nudgeStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "widgetUpdate", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "widgetClear", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "charactersSet", returnType: CAPPluginReturnPromise),
    ]

    /// 頁面傳來的數字可能是 NSNumber、Int 或 Double
    static func int(_ v: Any?) -> Int? {
        if let n = v as? NSNumber { return n.intValue }
        if let i = v as? Int { return i }
        if let d = v as? Double { return Int(d) }
        return nil
    }

    private let store: WarmthStore? = WarmthStore.shared()
    private var shareBuffer: [[String: Any]] = []

    // MARK: - 生命週期

    override public func load() {
        let nc = NotificationCenter.default
        nc.addObserver(self, selector: #selector(appDidBecomeActive), name: UIApplication.didBecomeActiveNotification, object: nil)
        nc.addObserver(self, selector: #selector(openURL(_:)), name: Notification.Name.capacitorOpenURL, object: nil)
        nc.addObserver(self, selector: #selector(intentQueued), name: WarmthIntentBox.queued, object: nil)
        DispatchQueue.main.async { [weak self] in self?.deliverAll() }
    }

    /// 「捷徑」的動作（問 TA、打開聊天）在 App 已經開著時執行：馬上交給頁面
    @objc private func intentQueued() {
        DispatchQueue.main.async { [weak self] in self?.deliverAll() }
    }

    deinit { NotificationCenter.default.removeObserver(self) }

    @objc private func appDidBecomeActive() {
        notifyListeners("resume", data: [:])
        deliverAll()
    }

    @objc private func openURL(_ n: Notification) {
        guard let o = n.object as? [String: Any], let url = o["url"] as? URL, url.scheme == WarmthIDs.scheme else { return }
        DispatchQueue.main.async { [weak self] in
            self?.notifyListeners("deeplink", data: ["url": url.absoluteString, "from": "url"], retainUntilConsumed: true)
            self?.deliverAll()
        }
    }

    /// 回到前景時把 App Group 裡等著的東西交給頁面：捷徑的連結、分享進來的東西
    private func deliverAll() {
        guard let store = store else { return }
        for u in LinkQueue(store).take() {
            notifyListeners("deeplink", data: ["url": u, "from": "intent"], retainUntilConsumed: true)
        }
        for item in takeInbox(store) {
            shareBuffer.append(item)
            notifyListeners("share", data: item, retainUntilConsumed: true)
        }
        if shareBuffer.count > 20 { shareBuffer.removeFirst(shareBuffer.count - 20) }
    }

    private func takeInbox(_ store: WarmthStore) -> [[String: Any]] {
        InboxStore(store).take().map { pair -> [String: Any] in
            let (it, img) = pair
            var d: [String: Any] = ["id": it.id, "kind": it.kind, "from": it.from, "at": NSNumber(value: it.at)]
            if let t = it.text { d["text"] = t }
            if let u = it.url { d["url"] = u }
            if let c = it.characterId { d["characterId"] = c }
            if let a = it.app { d["app"] = a }
            if let img = img {
                d["image"] = ImageKit.dataURL(img)
                if let w = it.w { d["w"] = w }
                if let h = it.h { d["h"] = h }
            }
            return d
        }
    }

    // MARK: - 能力表

    private func cap(_ level: String, _ how: String, needs: [String] = [], note: String = "") -> [String: Any] {
        ["level": level, "how": how, "needs": needs, "note": note]
    }

    @objc func capabilities(_ call: CAPPluginCall) {
        Notifier.state { perm in
            DispatchQueue.main.async {
                let exts = ExtensionInfo.embedded()
                let hasShare = exts.contains { $0.point == WarmthIDs.sharePoint }
                let hasWidget = exts.contains { $0.point == WarmthIDs.widgetPoint }
                let group = self.store != nil
                let noGroup = "這次安裝沒有開 App Group，擴充和餘溫之間傳不了東西；用 SideStore／AltStore 重裝時要保留 App Group"
                let freeNote = "這次安裝沒有帶這個擴充（免費 Apple ID 最多只能留一個擴充）"
                var caps: [String: Any] = [:]

                if perm == "granted" {
                    caps["push"] = self.cap("yes", "開著的時候先把 TA 之後的訊息排成這支手機的通知，到點就跳", note: "最多先排 64 則；超過一兩天沒打開餘溫，就不會有新的（沒有遠端推播）")
                } else {
                    caps["push"] = self.cap("setup", "允許餘溫傳通知，TA 先寫好的訊息到點就跳", needs: ["notifications"],
                                            note: perm == "denied" ? "通知被關掉了：到「設定 → 通知 → 餘溫」打開" : "最多先排 64 則；很久沒打開餘溫，就不會有新的")
                }
                caps["apps.open"] = self.cap("partial", "妳點一下就打開", note: "iPhone 不讓 App 在妳沒點的時候自己打開別的 App")
                // 截圖、一起看：螢幕感知（WarmthScreen＋WarmthBroadcast）負責，能力由 yw-device-ios.js 依它回報
                if hasShare && group {
                    caps["share.in"] = self.cap("yes", "在抖音、小紅書、相簿、Safari 按分享 → 餘溫「給 TA 看」")
                } else {
                    caps["share.in"] = self.cap("no", "", note: hasShare ? noGroup : freeNote + "；可以改用「給 TA 看」捷徑（捷徑與收件匣）")
                }
                caps["nudge"] = self.cap("setup", "「捷徑」個人自動化：打開抖音時執行「開始放下手機計時」，關閉時執行「取消放下手機計時」",
                                         needs: perm == "granted" ? ["shortcuts"] : ["shortcuts", "notifications"])
                caps["shortcuts"] = self.cap("yes", "「捷徑」App 搜尋「餘溫」：問 TA 一句話、把畫面給 TA 看、打開聊天、放下手機計時")
                if hasWidget && group {
                    caps["widget"] = self.cap("setup", "長按主畫面 → 左上角「＋」→ 搜尋「餘溫」")
                } else {
                    caps["widget"] = self.cap("no", "", note: hasWidget ? noGroup : freeNote)
                }
                let device = UIDevice.current
                let ios: [String: Any] = [
                    "system": device.systemVersion,
                    "device": device.userInterfaceIdiom == .pad ? "tablet" : "phone",
                    "group": group,
                    "extensions": exts.map { $0.name },
                    "notifications": perm,
                    "appVersion": (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String) ?? "",
                    "build": (Bundle.main.infoDictionary?["CFBundleVersion"] as? String) ?? "",
                ]
                call.resolve(["caps": caps, "ios": ios])
            }
        }
    }

    // MARK: - 權限

    @objc func permissionStatus(_ call: CAPPluginCall) {
        let id = call.getString("id") ?? ""
        switch id {
        case "notifications":
            Notifier.state { st in call.resolve(["state": st]) }
        case "broadcast":
            call.resolve(["state": ExtensionInfo.find(WarmthIDs.broadcastPoint) != nil ? "granted" : "unsupported"])
        case "shortcuts":
            call.resolve(["state": "granted"])
        default:
            call.resolve(["state": "unsupported"])
        }
    }

    @objc func permissionRequest(_ call: CAPPluginCall) {
        let id = call.getString("id") ?? ""
        guard id == "notifications" else { permissionStatus(call); return }
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { _, _ in
            Notifier.state { st in call.resolve(["state": st]) }
        }
    }

    @objc func openSettings(_ call: CAPPluginCall) {
        let id = call.getString("id") ?? ""
        DispatchQueue.main.async {
            var target = UIApplication.openSettingsURLString
            if id == "notifications" { target = UIApplication.openNotificationSettingsURLString }
            if id == "shortcuts" { target = "shortcuts://" }
            guard let url = URL(string: target) else { call.resolve(["opened": false]); return }
            UIApplication.shared.open(url, options: [:]) { ok in call.resolve(["opened": ok]) }
        }
    }

    // MARK: - 開別的 App（她點的那一下）

    @objc func appsList(_ call: CAPPluginCall) {
        let apps = (call.getArray("apps") as? [[String: Any]]) ?? []
        DispatchQueue.main.async {
            let out: [[String: Any]] = apps.map { a in
                let s = a["url"] as? String ?? ""
                var installed = false
                if let u = URL(string: s), !s.isEmpty { installed = UIApplication.shared.canOpenURL(u) }
                return ["id": a["id"] as? String ?? "", "name": a["name"] as? String ?? "", "installed": installed]
            }
            call.resolve(["apps": out])
        }
    }

    @objc func appsOpen(_ call: CAPPluginCall) {
        let name = call.getString("name") ?? "這個 App"
        let target = call.getString("url") ?? ""
        let fallback = call.getString("fallback") ?? ""
        guard let url = URL(string: target), !target.isEmpty else {
            call.reject("不知道怎麼打開「\(name)」", "UNSUPPORTED")
            return
        }
        DispatchQueue.main.async {
            UIApplication.shared.open(url, options: [:]) { ok in
                if ok { call.resolve(["text": "已打開「\(name)」", "via": "native"]); return }
                if let web = URL(string: fallback), !fallback.isEmpty {
                    UIApplication.shared.open(web, options: [:]) { ok2 in
                        if ok2 { call.resolve(["text": "這支手機好像沒有裝「\(name)」，改開網頁版", "via": "web"]) }
                        else { call.reject("打不開「\(name)」", "NEED_SETUP") }
                    }
                    return
                }
                call.reject("這支手機好像沒有裝「\(name)」", "NEED_SETUP")
            }
        }
    }

    // MARK: - 分享進來的東西、捷徑排的連結

    @objc func sharePending(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            var items = self.shareBuffer
            self.shareBuffer = []
            if let store = self.store { items.append(contentsOf: self.takeInbox(store)) }
            call.resolve(["items": items])
        }
    }

    @objc func linksPending(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let links = self.store.map { LinkQueue($0).take() } ?? []
            call.resolve(["links": links])
        }
    }

    // MARK: - 提醒放下手機（「捷徑」自動化叫 App 動作排本機通知，不經過伺服器）

    @objc func nudgeSet(_ call: CAPPluginCall) {
        let raw = (call.getArray("rules") as? [[String: Any]]) ?? []
        let rules: [NudgeRule] = raw.prefix(20).compactMap { d in
            let app = d["app"] as? String ?? ""
            if app.isEmpty { return nil }
            let lines = ((d["lines"] as? [Any]) ?? []).compactMap { $0 as? String }.prefix(8).map { warmthClip($0, 120) }
            return NudgeRule(app: app,
                             afterMin: max(1, min(600, WarmthDevicePlugin.int(d["afterMin"]) ?? 45)),
                             characterId: d["characterId"] as? String ?? "",
                             name: warmthClip(d["name"] as? String ?? "TA", 20),
                             lines: Array(lines))
        }
        guard let store = store else { call.reject("這次安裝沒有開 App Group，捷徑讀不到提醒的設定", "UNSUPPORTED"); return }
        let cfg = NudgeConfig(rules: rules, preview: call.getBool("preview") ?? false, updatedAt: warmthNowMs())
        store.write(cfg, "nudge.json")
        call.resolve(["rules": rules.count])
    }

    @objc func nudgeClear(_ call: CAPPluginCall) {
        store?.remove("nudge.json")
        Notifier.pending(prefix: "yw-nudge-") { ids in
            Notifier.cancel(ids)
            call.resolve(["cancelled": ids.count])
        }
    }

    @objc func nudgeStatus(_ call: CAPPluginCall) {
        let cfg = store?.read(NudgeConfig.self, "nudge.json")
        Notifier.pending(prefix: "yw-nudge-") { ids in
            let rules: [[String: Any]] = (cfg?.rules ?? []).map {
                ["app": $0.app, "afterMin": $0.afterMin, "characterId": $0.characterId, "name": $0.name, "lines": $0.lines.count]
            }
            call.resolve(["rules": rules, "preview": cfg?.preview ?? false, "pending": ids.map { String($0.dropFirst("yw-nudge-".count)) }])
        }
    }

    // MARK: - 小工具、捷徑裡的角色名單

    @objc func widgetUpdate(_ call: CAPPluginCall) {
        guard let store = store else { call.reject("這次安裝沒有開 App Group，小工具讀不到", "UNSUPPORTED"); return }
        var snap = WidgetSnapshot(characterId: call.getString("characterId") ?? "",
                                  name: warmthClip(call.getString("name") ?? "TA", 20),
                                  line: warmthClip(call.getString("line") ?? "", 80),
                                  mood: warmthClip(call.getString("mood") ?? "", 20),
                                  at: Int64(call.getDouble("at") ?? Double(warmthNowMs())),
                                  avatarFile: nil)
        if let s = call.getString("avatar"), let d = ImageKit.decodeDataURL(s), let small = ImageKit.jpeg(from: d, maxSide: 180, quality: 0.85) {
            if (try? small.data.write(to: store.url("widget-avatar.jpg"), options: .atomic)) != nil { snap.avatarFile = "widget-avatar.jpg" }
        } else if call.getString("avatar") == nil, let old = store.read(WidgetSnapshot.self, "widget.json"), old.characterId == snap.characterId {
            snap.avatarFile = old.avatarFile   // 同一位角色沒給新頭像就沿用
        }
        store.write(snap, "widget.json")
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve(["ok": true])
    }

    @objc func widgetClear(_ call: CAPPluginCall) {
        store?.remove("widget.json")
        store?.remove("widget-avatar.jpg")
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve(["ok": true])
    }

    @objc func charactersSet(_ call: CAPPluginCall) {
        let raw = (call.getArray("characters") as? [[String: Any]]) ?? []
        let list: [CharacterRef] = raw.prefix(80).compactMap { d in
            guard let id = d["id"] as? String, !id.isEmpty else { return nil }
            return CharacterRef(id: id, name: warmthClip(d["name"] as? String ?? id, 20))
        }
        store?.write(list, "characters.json")
        call.resolve(["count": list.count])
    }
}
