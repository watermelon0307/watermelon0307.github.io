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
import AVFoundation
import AudioToolbox
import EventKit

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
        CAPPluginMethod(name: "agendaPick", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "walletCard", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "charactersSet", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "controlStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "controlRun", returnType: CAPPluginReturnPromise),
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

    @objc func walletCard(_ call: CAPPluginCall) {
        guard let store = store else {
            call.reject("此安裝版本不支援小工具共用資料。", "UNSUPPORTED")
            return
        }
        let file = MoneySnapshot.file
        switch call.getString("action") {
        case "status":
            let now = warmthNowMs()
            if let data = store.read(MoneySnapshot.self, file), data.valid(at: now) {
                call.resolve(["ok": true, "active": true, "expires": Double(data.expires)])
            } else {
                store.remove(file)
                call.resolve(["ok": true, "active": false])
            }
            return
        case "clear":
            store.remove(file)
        case "save":
            guard call.getBool("approved") == true, let amount = call.getDouble("spending"),
                  let snap = MoneySnapshot.make(now: warmthNowMs(), currency: call.getString("currency") ?? "",
                      spending: amount, available: call.getDouble("available"),
                      progress: call.getDouble("progress"), renewal: call.getDouble("renewal")) else {
                call.reject("無法辨識這份錢包摘要。", "INVALID")
                return
            }
            do {
                let d = try JSONEncoder().encode(snap)
                try d.write(to: store.url(file), options: [.atomic, .completeFileProtection])
            } catch {
                call.reject("無法更新錢包小工具。", "WRITE_FAILED")
                return
            }
        default:
            call.reject("未知的小工具操作。", "INVALID")
            return
        }
        WidgetCenter.shared.reloadTimelines(ofKind: MoneySnapshot.kind)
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

// MARK: - WARMTH Remote（yw-phone-tools.js 的原生做法）
//
// controlStatus()               每個工具「這台現在」能不能用（真的問系統：有沒有閃光燈、通知與行事曆的授權…）
// controlRun({ tool, params })  真的去做，回 { text, data, verified }；做不到就 reject(原因, 錯誤碼)
//
// iPhone 不讓 App 做的（改系統音量、設「時鐘」的鬧鐘、打開別的設定頁、控制別的 App 的音樂、在別的 App 裡點按）這裡沒有，
// 也不會假裝有：頁面會改顯示「用捷徑做」的步驟（她自己建捷徑，餘溫用 shortcuts://run-shortcut 叫它）。
// 鬧鐘、計時在這裡是「這支手機的通知提醒」，結果文字裡會照實寫不是系統鬧鐘。
extension WarmthDevicePlugin {

    private static func st(_ state: String, _ reason: String = "", tryable: Bool = false) -> [String: Any] {
        ["state": state, "reason": reason, "tryable": tryable]
    }

    private static func calendarState() -> String {
        switch EKEventStore.authorizationStatus(for: .event) {
        case .notDetermined: return "prompt"
        case .restricted, .denied: return "denied"
        default: return "granted"   // 完整存取、只寫入、舊版的已授權
        }
    }

    @objc func controlStatus(_ call: CAPPluginCall) {
        Notifier.state { perm in
            DispatchQueue.main.async {
                var t: [String: Any] = [:]
                t["device.getInfo"] = WarmthDevicePlugin.st("ready")
                t["device.getBattery"] = WarmthDevicePlugin.st("ready")
                t["app.openPage"] = WarmthDevicePlugin.st("ready", "用 Safari 或對應的 App 打開；只開 https 網址")
                t["navigation.open"] = WarmthDevicePlugin.st("ready", "打開 Apple 地圖；要不要開始導航由妳按")
                t["message.draft"] = WarmthDevicePlugin.st("ready", "打開「訊息」或「郵件」的草稿；一定是妳自己按送出")
                t["system.openSettings"] = WarmthDevicePlugin.st("ready", "iPhone 只讓 App 打開「設定」裡餘溫自己那一頁，別的設定頁打不開")
                t["system.vibrate"] = UIDevice.current.userInterfaceIdiom == .phone ? WarmthDevicePlugin.st("ready") : WarmthDevicePlugin.st("no", "iPad 沒有震動馬達")
                let torch = AVCaptureDevice.default(for: .video)
                t["system.flashlight"] = (torch?.hasTorch ?? false) ? WarmthDevicePlugin.st("ready") : WarmthDevicePlugin.st("no", "這台裝置沒有閃光燈")
                let remind = "這是這支手機的通知提醒，不是「時鐘」的鬧鐘：靜音或專注模式時可能不會響。要系統鬧鐘可以用捷徑做"
                if perm == "granted" {
                    t["alarm.create"] = WarmthDevicePlugin.st("ready", remind)
                    t["timer.start"] = WarmthDevicePlugin.st("ready", remind)
                } else if perm == "denied" {
                    t["alarm.create"] = WarmthDevicePlugin.st("needs", "通知被關掉了：到「設定 › 餘溫 › 通知」打開")
                    t["timer.start"] = WarmthDevicePlugin.st("needs", "通知被關掉了：到「設定 › 餘溫 › 通知」打開")
                } else {
                    t["alarm.create"] = WarmthDevicePlugin.st("needs", "第一次用會先問妳要不要允許通知。" + remind, tryable: true)
                    t["timer.start"] = WarmthDevicePlugin.st("needs", "第一次用會先問妳要不要允許通知。" + remind, tryable: true)
                }
                switch WarmthDevicePlugin.calendarState() {
                case "granted": t["calendar.create"] = WarmthDevicePlugin.st("ready", "直接加進妳預設的行事曆")
                case "denied": t["calendar.create"] = WarmthDevicePlugin.st("needs", "行事曆被關掉了：到「設定 › 餘溫 › 行事曆」打開")
                default: t["calendar.create"] = WarmthDevicePlugin.st("needs", "第一次用會先問妳要不要允許加入行事曆", tryable: true)
                }
                call.resolve(["tools": t])
            }
        }
    }

    @objc func controlRun(_ call: CAPPluginCall) {
        let tool = call.getString("tool") ?? ""
        let p = call.getObject("params") ?? [:]
        switch tool {
        case "device.getInfo": controlInfo(call)
        case "device.getBattery": controlBattery(call)
        case "system.vibrate": controlVibrate(call)
        case "system.flashlight": controlTorch(call, on: (p["on"] as? String ?? "開") != "關")
        case "system.openSettings":
            guard (p["page"] as? String ?? "") == "餘溫" else {
                call.reject("iPhone 不讓 App 打開別的設定頁，只能打開餘溫自己那一頁", "UNSUPPORTED")
                return
            }
            controlOpen(call, UIApplication.openSettingsURLString, done: "打開了「設定」裡餘溫那一頁", fail: "設定打不開")
        case "app.openPage":
            let u = p["url"] as? String ?? ""
            guard u.lowercased().hasPrefix("https://") else { call.reject("只能打開 https:// 開頭的網址", "UNSUPPORTED"); return }
            controlOpen(call, u, done: "已打開；那一頁裡發生什麼，餘溫看不到", fail: "這個網址打不開", verified: false)
        case "app.openUrl":
            // 只給「用捷徑做」用：叫她自己建的捷徑
            let u = p["url"] as? String ?? ""
            guard u.hasPrefix("shortcuts://") else { call.reject("不能打開這種連結", "UNSUPPORTED"); return }
            controlOpen(call, u, done: "已請「捷徑」執行；有沒有做完，餘溫看不到", fail: "「捷徑」沒有打開", verified: false)
        case "navigation.open":
            let to = (p["to"] as? String ?? "").addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? ""
            guard !to.isEmpty else { call.reject("沒有目的地", "UNSUPPORTED"); return }
            controlOpen(call, "https://maps.apple.com/?daddr=\(to)", done: "已打開地圖；要不要開始導航由妳按", fail: "地圖打不開", verified: false)
        case "message.draft": controlDraft(call, p)
        case "alarm.create": controlRemind(call, p, alarm: true)
        case "timer.start": controlRemind(call, p, alarm: false)
        case "calendar.create": controlCalendar(call, p)
        default:
            call.reject("iPhone 的 App 版做不到這件事", "UNSUPPORTED")
        }
    }

    private func controlOpen(_ call: CAPPluginCall, _ target: String, done: String, fail: String, verified: Bool = true) {
        guard let url = URL(string: target) else { call.reject(fail, "UNSUPPORTED"); return }
        DispatchQueue.main.async {
            UIApplication.shared.open(url, options: [:]) { ok in
                if ok { call.resolve(["text": done, "verified": verified, "data": [String: Any]()]) } else { call.reject(fail, "DENIED") }
            }
        }
    }

    private func controlInfo(_ call: CAPPluginCall) {
        var sys = utsname()
        uname(&sys)
        let machine = withUnsafePointer(to: &sys.machine) { ptr in
            ptr.withMemoryRebound(to: CChar.self, capacity: 1) { String(cString: $0) }
        }
        DispatchQueue.main.async {
            let d = UIDevice.current
            let kind = d.userInterfaceIdiom == .pad ? "iPad" : "iPhone"
            let version = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? ""
            call.resolve([
                "text": "\(kind)（\(machine)）・\(d.systemName) \(d.systemVersion)・餘溫 App \(version)",
                "data": ["os": "ios", "osVersion": d.systemVersion, "model": machine, "kind": kind, "app": version],
            ])
        }
    }

    private func controlBattery(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let d = UIDevice.current
            d.isBatteryMonitoringEnabled = true
            let level = d.batteryLevel
            let state = d.batteryState
            guard level >= 0, state != .unknown else { call.reject("這台裝置現在讀不到電量", "UNSUPPORTED"); return }
            let pct = Int((level * 100).rounded())
            let charging = state == .charging || state == .full
            call.resolve(["text": "電量 \(pct)%" + (charging ? "，充電中" : "，沒有在充電"), "data": ["level": pct, "charging": charging]])
        }
    }

    private func controlVibrate(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard UIDevice.current.userInterfaceIdiom == .phone else { call.reject("iPad 沒有震動馬達", "UNSUPPORTED"); return }
            AudioServicesPlaySystemSound(kSystemSoundID_Vibrate)
            call.resolve(["text": "已請手機震動；關掉「系統觸覺回饋」或在專注模式時可能不會動", "verified": false, "data": [String: Any]()])
        }
    }

    private func controlTorch(_ call: CAPPluginCall, on: Bool) {
        guard let d = AVCaptureDevice.default(for: .video), d.hasTorch else {
            call.reject("這台裝置沒有閃光燈", "UNSUPPORTED")
            return
        }
        do {
            try d.lockForConfiguration()
            if on {
                if !d.isTorchAvailable { d.unlockForConfiguration(); call.reject("閃光燈現在不能用（可能太熱，或相機正被別的 App 用著）", "BUSY"); return }
                try d.setTorchModeOn(level: AVCaptureDevice.maxAvailableTorchLevel)
            } else {
                d.torchMode = .off
            }
            d.unlockForConfiguration()
        } catch {
            call.reject("系統沒有讓餘溫控制閃光燈", "DENIED")
            return
        }
        // 做完再讀一次真的狀態
        let lit = d.torchMode == .on
        if lit != on { call.reject(on ? "燈沒有亮" : "燈沒有關掉", "ERROR"); return }
        call.resolve(["text": on ? "手電筒開了（離開餘溫時系統可能會把它關掉）" : "手電筒關了", "data": ["on": lit]])
    }

    private func controlDraft(_ call: CAPPluginCall, _ p: [String: Any]) {
        let text = p["text"] as? String ?? ""
        let via = p["via"] as? String ?? "簡訊"
        let to = (p["to"] as? String ?? "").filter { $0.isLetter || $0.isNumber || "@.+-_".contains($0) }
        guard !text.isEmpty, let body = text.addingPercentEncoding(withAllowedCharacters: .alphanumerics) else { call.reject("草稿是空的", "UNSUPPORTED"); return }
        if via == "分享" {
            DispatchQueue.main.async { [weak self] in
                guard let vc = self?.bridge?.viewController else { call.reject("分享選單打不開", "ERROR"); return }
                let sheet = UIActivityViewController(activityItems: [text], applicationActivities: nil)
                sheet.popoverPresentationController?.sourceView = vc.view
                sheet.popoverPresentationController?.sourceRect = CGRect(x: vc.view.bounds.midX, y: vc.view.bounds.midY, width: 1, height: 1)
                sheet.completionWithItemsHandler = { _, completed, _, _ in
                    if completed { call.resolve(["text": "分享選單關了；送給誰、內容有沒有改，餘溫看不到", "verified": false, "data": [String: Any]()]) }
                    else { call.reject("妳關掉了分享選單，沒有送出", "CANCEL") }
                }
                vc.present(sheet, animated: true)
            }
            return
        }
        let target = via == "郵件" ? "mailto:\(to)?body=\(body)" : "sms:\(to)&body=\(body)"
        controlOpen(call, target, done: "已打開\(via)的草稿：內容填好了，要不要送出由妳決定（餘溫看不到有沒有送）", fail: "\(via)的草稿打不開", verified: false)
    }

    /// 鬧鐘、計時：排一則這支手機的通知（不是「時鐘」的鬧鐘，文字裡照實寫）
    private func controlRemind(_ call: CAPPluginCall, _ p: [String: Any], alarm: Bool) {
        let label = String((p["label"] as? String ?? "").prefix(24))
        let trigger: UNNotificationTrigger
        let when: String
        if alarm {
            let parts = (p["time"] as? String ?? "").split(separator: ":").compactMap { Int($0) }
            guard parts.count == 2, (0...23).contains(parts[0]), (0...59).contains(parts[1]) else { call.reject("時間格式不對", "UNSUPPORTED"); return }
            var dc = DateComponents()
            dc.hour = parts[0]
            dc.minute = parts[1]
            trigger = UNCalendarNotificationTrigger(dateMatching: dc, repeats: false)
            when = String(format: "%02d:%02d", parts[0], parts[1])
        } else {
            guard let m = WarmthDevicePlugin.int(p["minutes"]), m >= 1, m <= 600 else { call.reject("分鐘數不對", "UNSUPPORTED"); return }
            trigger = UNTimeIntervalNotificationTrigger(timeInterval: TimeInterval(m * 60), repeats: false)
            when = "\(m) 分鐘後"
        }
        let center = UNUserNotificationCenter.current()
        center.requestAuthorization(options: [.alert, .sound]) { granted, _ in
            guard granted else { call.reject("通知沒有打開，排不了提醒：到「設定 › 餘溫 › 通知」打開", "NEED_SETUP"); return }
            let c = UNMutableNotificationContent()
            c.title = alarm ? "鬧鐘 \(when)" : "計時到了"
            c.body = label.isEmpty ? "餘溫的提醒" : label
            c.sound = .default
            let id = "warmth.remote." + (alarm ? "alarm." : "timer.") + UUID().uuidString
            center.add(UNNotificationRequest(identifier: id, content: c, trigger: trigger)) { err in
                if err != nil { call.reject("提醒沒有排成", "ERROR"); return }
                let note = "這是這支手機的通知提醒，不是「時鐘」的鬧鐘：靜音或專注模式時可能不會響"
                call.resolve(["text": "排好了 \(when) 的提醒。" + note, "data": ["kind": "notification", "id": id, "when": when]])
            }
        }
    }

    private func controlCalendar(_ call: CAPPluginCall, _ p: [String: Any]) {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = TimeZone.current
        f.dateFormat = "yyyy-MM-dd HH:mm"
        let title = String((p["title"] as? String ?? "").prefix(60))
        guard let start = f.date(from: p["start"] as? String ?? ""), !title.isEmpty else { call.reject("日期時間或標題不對", "UNSUPPORTED"); return }
        let minutes = max(5, min(1440, WarmthDevicePlugin.int(p["minutes"]) ?? 60))
        let location = String((p["location"] as? String ?? "").prefix(80))
        if WarmthDevicePlugin.calendarState() == "denied" { call.reject("行事曆被關掉了：到「設定 › 餘溫 › 行事曆」打開", "NEED_SETUP"); return }
        let store = EKEventStore()
        let save: (Bool) -> Void = { granted in
            guard granted else { call.reject("妳沒有允許餘溫加入行事曆", "DENIED"); return }
            guard let cal = store.defaultCalendarForNewEvents else { call.reject("這支手機沒有可以寫入的行事曆", "NEED_SETUP"); return }
            let ev = EKEvent(eventStore: store)
            ev.calendar = cal
            ev.title = title
            ev.startDate = start
            ev.endDate = start.addingTimeInterval(TimeInterval(minutes * 60))
            if !location.isEmpty { ev.location = location }
            do {
                try store.save(ev, span: .thisEvent)
                call.resolve(["text": "加進行事曆了：「\(title)」", "data": ["title": title, "calendar": cal.title]])
            } catch {
                call.reject("行事曆沒有存進去", "ERROR")
            }
        }
        if #available(iOS 17.0, *) {
            store.requestWriteOnlyAccessToEvents { ok, _ in save(ok) }
        } else {
            store.requestAccess(to: .event) { ok, _ in save(ok) }
        }
    }
}

// 和「感知」分開。每次都要使用者在系統視窗選一個清單；不開背景監聽，不回傳帳號、備註、邀請或會議連結。
extension WarmthDevicePlugin {
    @objc func agendaPick(_ call: CAPPluginCall) {
        guard let kind = call.getString("kind"), kind == "event" || kind == "task",
              let from = call.getString("from"), let to = call.getString("to"),
              let tz = call.getString("timezone"), let span = AgendaWindow(from: from, through: to, timezone: tz) else {
            call.reject("請選 1 到 31 天。", "RANGE")
            return
        }
        DispatchQueue.main.async { [weak self] in
            guard let vc = self?.bridge?.viewController, vc.presentedViewController == nil,
                  UIApplication.shared.applicationState == .active else {
                call.reject("請在前景開啟芝芝。", "BUSY")
                return
            }
            let isTask = kind == "task"
            let what = isTask ? "未完成的提醒事項" : "行事曆中的日程"
            let ask = UIAlertController(title: "允許芝芝預覽\(what)？",
                message: "\(from) 至 \(to)（\(tz)）\n接下來可選一份清單。確認匯入後才會儲存。", preferredStyle: .alert)
            ask.addAction(UIAlertAction(title: "取消", style: .cancel) { _ in call.resolve(["ok": true,"cancelled": true]) })
            ask.addAction(UIAlertAction(title: "選取清單", style: .default) { _ in
                let store = EKEventStore()
                let access: (Bool, Error?) -> Void = { ok, _ in
                    DispatchQueue.main.async {
                        guard ok else { call.reject("未取得讀取權限，可在「設定」調整。", "DENIED"); return }
                        let lists = store.calendars(for: isTask ? .reminder : .event)
                        guard !lists.isEmpty else { call.reject("沒有可選取的清單。", "EMPTY"); return }
                        let picker = UIAlertController(title: isTask ? "選取提醒清單" : "選取行事曆",
                            message: "\(from) 至 \(to)", preferredStyle: .alert)
                        picker.addAction(UIAlertAction(title: "取消", style: .cancel) { _ in call.resolve(["ok": true,"cancelled": true]) })
                        for list in lists {
                            let name = [list.source?.title, list.title].compactMap { $0 }.joined(separator: " · ")
                            picker.addAction(UIAlertAction(title: name, style: .default) { _ in
                                if isTask {
                                    WarmthDevicePlugin.readTasks(call, store, list, span)
                                } else {
                                    WarmthDevicePlugin.readEvents(call, store, list, span)
                                }
                            })
                        }
                        // 已授權時回呼可能早於上一張視窗消失。系統權限提示也可能還在關閉中。
                        WarmthDevicePlugin.presentLists(call, vc, picker, 12)
                    }
                }
                if #available(iOS 17.0, *) {
                    if isTask { store.requestFullAccessToReminders(completion: access) }
                    else { store.requestFullAccessToEvents(completion: access) }
                } else {
                    store.requestAccess(to: isTask ? .reminder : .event, completion: access)
                }
            })
            vc.present(ask, animated: true)
        }
    }

    private static func presentLists(_ call: CAPPluginCall, _ vc: UIViewController,
                                     _ picker: UIAlertController, _ attempts: Int) {
        if UIApplication.shared.applicationState == .active, vc.viewIfLoaded?.window != nil,
           vc.presentedViewController == nil {
            vc.present(picker, animated: true)
        } else if attempts > 0 {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { presentLists(call, vc, picker, attempts - 1) }
        } else {
            call.reject("請回到芝芝再選取。", "BUSY")
        }
    }

    private static func readEvents(_ call: CAPPluginCall, _ store: EKEventStore, _ list: EKCalendar, _ span: AgendaWindow) {
        let predicate = store.predicateForEvents(withStart: span.start, end: span.end, calendars: [list])
        let events = store.events(matching: predicate).filter { $0.status != .canceled }
        guard events.count <= 250 else { call.reject("超過 250 筆，請縮短日期範圍。", "LIMIT"); return }
        let f = ISO8601DateFormatter()
        let items: [[String: Any]] = events.compactMap { event in
            guard let from = event.startDate, let to = event.endDate else { return nil }
            let tz = event.timeZone ?? TimeZone.current
            return ["title": String((event.title ?? "").prefix(160)),
                    "from": event.isAllDay ? span.day(from, in: tz) : f.string(from: from),
                    "to": event.isAllDay ? span.day(to, in: tz) : f.string(from: to),
                    "allDay": event.isAllDay, "free": event.availability == .free,
                    "place": String((event.location ?? "").prefix(240))]
        }
        call.resolve(["ok": true, "items": items])
    }

    private static func readTasks(_ call: CAPPluginCall, _ store: EKEventStore, _ list: EKCalendar, _ span: AgendaWindow) {
        let predicate = store.predicateForIncompleteReminders(withDueDateStarting: span.start, ending: span.end, calendars: [list])
        store.fetchReminders(matching: predicate) { [store] result in
            _ = store
            guard let reminders = result else { call.reject("無法讀取提醒清單。", "DENIED"); return }
            guard reminders.count <= 250 else { call.reject("超過 250 筆，請縮短日期範圍。", "LIMIT"); return }
            let items: [[String: Any]] = reminders.compactMap { r in
                guard !r.isCompleted, let due = r.dueDateComponents, let fields = span.reminder(due) else { return nil }
                var item: [String: Any] = fields
                item["task"] = true
                item["title"] = String((r.title ?? "").prefix(160))
                return item
            }
            call.resolve(["ok": true, "items": items])
        }
    }
}
