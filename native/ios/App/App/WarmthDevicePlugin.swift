// 原生外掛 WarmthDevice（iPhone／iPad）：網頁裡的 window.YWDevice 透過 yw-device-ios.js 呼叫這裡。
// 方法名稱與 Android 版同一組（APP-ARCH.md §4.4）；iPhone 做不到的（讀別的 App 的通知、使用時間、懸浮、替她點螢幕）
// 這裡根本沒有，核心會照實回「做不到」。
//
// 成功：call.resolve([...])；失敗：call.reject(台灣繁體中文說明, 錯誤碼)，錯誤碼用
// UNSUPPORTED／DENIED／NEED_SETUP／NEED_GESTURE／NEED_CONFIRM／CANCEL／BUSY（核心會轉成頁面的 code）。
//
// 事件（retainUntilConsumed：頁面還沒載好時先留著）：
//   share     分享擴充、捷徑動作送進來的東西 {id, kind, text?, url?, image?, from, at, characterId?, app?}
//   watch     一起看 {type:'state', running} ／ {type:'frames', frames:[{image, at}]}（看完回來一次給）
//             ／ {type:'frame', image, at}（iPad 分割畫面這類餘溫還在前景時，即時給）／ {type:'line', text, at}（B 版已經用通知說過的話）
//   deeplink  warmth://… 連結（捷徑動作、小工具、通知）
//   resume    回到前景（權限可能變了）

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
        CAPPluginMethod(name: "watchStart", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "watchStop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "watchStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "watchAllow", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "nudgeSet", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "nudgeClear", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "nudgeStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "widgetUpdate", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "widgetClear", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "charactersSet", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "liveSet", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "liveClear", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "liveStatus", returnType: CAPPluginReturnPromise),
    ]

    static let liveKeyAccount = "live-key"

    /// 頁面傳來的數字可能是 NSNumber、Int 或 Double
    static func int(_ v: Any?) -> Int? {
        if let n = v as? NSNumber { return n.intValue }
        if let i = v as? Int { return i }
        if let d = v as? Double { return Int(d) }
        return nil
    }

    private let store: WarmthStore? = WarmthStore.shared()
    private var shareBuffer: [[String: Any]] = []
    private var pollTimer: Timer?
    private var lastAlive = false
    private var lastLiveFrameAt: Int64 = 0
    private weak var sheet: BroadcastSheetController?

    // MARK: - 生命週期

    override public func load() {
        let nc = NotificationCenter.default
        nc.addObserver(self, selector: #selector(appDidBecomeActive), name: UIApplication.didBecomeActiveNotification, object: nil)
        nc.addObserver(self, selector: #selector(appWillResignActive), name: UIApplication.willResignActiveNotification, object: nil)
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

    @objc private func appWillResignActive() {
        pollTimer?.invalidate()
        pollTimer = nil
    }

    @objc private func openURL(_ n: Notification) {
        guard let o = n.object as? [String: Any], let url = o["url"] as? URL, url.scheme == WarmthIDs.scheme else { return }
        DispatchQueue.main.async { [weak self] in
            self?.notifyListeners("deeplink", data: ["url": url.absoluteString, "from": "url"], retainUntilConsumed: true)
            self?.deliverAll()
        }
    }

    /// 回到前景時把 App Group 裡等著的東西交給頁面：捷徑的連結、分享進來的東西、一起看的畫面與 TA 說過的話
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
        deliverWatch(store, backlog: true)
        if WatchMath.alive(readState(store), now: warmthNowMs()) { startPolling() }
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

    // MARK: - 一起看：狀態、畫面、B 版說過的話

    private func readState(_ store: WarmthStore) -> WatchState { store.read(WatchState.self, "watch-state.json") ?? WatchState() }
    private func readConfig(_ store: WarmthStore) -> WatchConfig { store.read(WatchConfig.self, "watch-config.json") ?? WatchConfig() }

    private func deliverWatch(_ store: WarmthStore, backlog: Bool) {
        let now = warmthNowMs()
        let st = readState(store)
        let alive = WatchMath.alive(st, now: now)
        let cfg = readConfig(store)
        if alive != lastAlive {
            lastAlive = alive
            var d: [String: Any] = ["type": "state", "running": alive, "frames": st.frames, "spoken": st.spoken, "characterId": cfg.characterId]
            if !st.note.isEmpty { d["note"] = st.note }
            notifyListeners("watch", data: d, retainUntilConsumed: true)
            if alive { sheet?.markStarted() }
        }
        // B 版已經用通知說過的話：補進聊天
        if let lines = store.read([LiveLine].self, "live-lines.json"), !lines.isEmpty {
            store.remove("live-lines.json")
            for l in lines {
                notifyListeners("watch", data: ["type": "line", "text": l.text, "at": NSNumber(value: l.at), "characterId": l.characterId], retainUntilConsumed: true)
            }
        }
        let frames = FrameStore(store)
        if backlog || !alive {
            let got = frames.take()
            if !got.isEmpty {
                let list: [[String: Any]] = got.map { ["image": ImageKit.dataURL($0.data), "at": NSNumber(value: $0.at)] }
                notifyListeners("watch", data: ["type": "frames", "frames": list, "characterId": cfg.characterId, "name": cfg.name, "running": alive], retainUntilConsumed: true)
                lastLiveFrameAt = got.last?.at ?? lastLiveFrameAt
            }
        } else {
            // 還在廣播、餘溫在前景（iPad 分割畫面、或她切回來看一下）：只給最新的一張，TA 即時說
            let got = frames.take(after: lastLiveFrameAt, limit: 1)
            if let f = got.last {
                lastLiveFrameAt = f.at
                notifyListeners("watch", data: ["type": "frame", "image": ImageKit.dataURL(f.data), "at": NSNumber(value: f.at), "characterId": cfg.characterId])
            }
        }
    }

    private func startPolling() {
        guard pollTimer == nil else { return }
        let t = Timer(timeInterval: 2, repeats: true) { [weak self] _ in
            guard let self = self, let store = self.store else { return }
            self.deliverWatch(store, backlog: false)
            let alive = WatchMath.alive(self.readState(store), now: warmthNowMs())
            if !alive && self.sheet == nil {
                self.pollTimer?.invalidate()
                self.pollTimer = nil
            }
        }
        RunLoop.main.add(t, forMode: .common)
        pollTimer = t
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
                let hasCast = exts.contains { $0.point == WarmthIDs.broadcastPoint }
                let hasWidget = exts.contains { $0.point == WarmthIDs.widgetPoint }
                let group = self.store != nil
                let live = self.liveEnabled()
                let watching = self.store.map { WatchMath.alive(self.readState($0), now: warmthNowMs()) } ?? false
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
                caps["screen.capture"] = self.cap("partial", "在相簿或任何 App 按分享 → 餘溫；或「捷徑」的「把畫面給 TA 看」（可以設成背面輕點兩下）", needs: ["shortcuts"])
                if hasCast && group {
                    caps["screen.watch"] = self.cap(watching ? "yes" : "setup",
                                                    watching ? "正在一起看" : "從這裡或控制中心開始「螢幕廣播」，TA 每隔一陣子看一眼畫面",
                                                    needs: ["broadcast"],
                                                    note: live ? "TA 會用通知說一句（直接用妳的模型金鑰，妳同意過）" : "看完回到餘溫，TA 一次說給妳聽")
                } else {
                    caps["screen.watch"] = self.cap("no", "", note: hasCast ? noGroup : freeNote + "；可以改用分享連結或截圖")
                }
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
                    "live": live,
                    "watching": watching,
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
            call.resolve(["state": ExtensionInfo.find(WarmthIDs.broadcastPoint) != nil && store != nil ? "granted" : "unsupported"])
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

    // MARK: - 一起看

    @objc func watchStart(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let store = self.store else {
                call.reject("這次安裝沒有開 App Group，一起看用不了；用 SideStore／AltStore 重裝時要保留 App Group", "UNSUPPORTED")
                return
            }
            guard let ext = ExtensionInfo.find(WarmthIDs.broadcastPoint) else {
                call.reject("這次安裝沒有帶「一起看」的廣播擴充（免費 Apple ID 最多只能留一個擴充）", "UNSUPPORTED")
                return
            }
            let now = warmthNowMs()
            let st = self.readState(store)
            var cfg = self.readConfig(store)
            cfg.allowed = true
            cfg.intervalSec = WatchMath.clampInterval(call.getInt("intervalSec") ?? 20)
            cfg.characterId = call.getString("characterId") ?? cfg.characterId
            cfg.name = warmthClip(call.getString("name") ?? "TA", 20)
            cfg.live = self.liveEnabled() && (call.getBool("live") ?? true)
            cfg.requestedAt = now
            store.write(cfg, "watch-config.json")
            if WatchMath.alive(st, now: now) {
                call.resolve(["running": true, "since": NSNumber(value: st.since), "text": "已經在一起看了"])
                return
            }
            guard let host = self.bridge?.viewController else {
                call.reject("現在叫不出廣播視窗，請再按一次", "BUSY")
                return
            }
            let vc = BroadcastSheetController(extensionID: ext.bundleID, name: cfg.name, intervalSec: cfg.intervalSec, live: cfg.live)
            self.sheet = vc
            let top = host.presentedViewController ?? host
            top.present(vc, animated: true)
            self.startPolling()
            call.resolve(["running": false, "pending": true, "text": "按「開始直播」，倒數完就開始；之後切到抖音或小紅書就好"])
        }
    }

    @objc func watchStop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let store = self.store else { call.resolve(["running": false]); return }
            var cfg = self.readConfig(store)
            cfg.stopAt = warmthNowMs()
            store.write(cfg, "watch-config.json")
            let alive = WatchMath.alive(self.readState(store), now: warmthNowMs())
            call.resolve(["running": alive, "requested": true,
                          "text": alive ? "已請廣播停下來；如果螢幕上方的紅色時間還在，點它就能停止" : "沒有在一起看"])
        }
    }

    @objc func watchStatus(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let store = self.store else { call.resolve(["running": false, "available": false]); return }
            let st = self.readState(store)
            let alive = WatchMath.alive(st, now: warmthNowMs())
            call.resolve([
                "running": alive, "since": NSNumber(value: st.since), "frames": st.frames, "spoken": st.spoken,
                "pending": FrameStore(store).list().count, "note": st.note, "live": self.liveEnabled(),
                "available": ExtensionInfo.find(WarmthIDs.broadcastPoint) != nil,
            ])
        }
    }

    /// 頁面同步「一起看」開關：關掉時，廣播擴充下一張就停，還沒交給頁面的畫面也刪掉
    @objc func watchAllow(_ call: CAPPluginCall) {
        let allowed = call.getBool("allowed") ?? false
        DispatchQueue.main.async {
            guard let store = self.store else { call.resolve(["allowed": false]); return }
            var cfg = self.readConfig(store)
            cfg.allowed = allowed
            if !allowed {
                cfg.stopAt = warmthNowMs()
                FrameStore(store).clear()
                store.remove("live-lines.json")
            }
            store.write(cfg, "watch-config.json")
            call.resolve(["allowed": allowed])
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

    // MARK: - B 版：一起看時 TA 直接用她的模型說一句（一定要她同意；金鑰只進這支手機的鑰匙圈）

    private func liveEnabled() -> Bool {
        guard let store = store, store.exists("live.json") else { return false }
        return WarmthKeychain.has(WarmthDevicePlugin.liveKeyAccount)
    }

    @objc func liveSet(_ call: CAPPluginCall) {
        guard call.getBool("consent") == true else {
            call.reject("要先給妳看過說明、妳同意了才會存", "NEED_CONFIRM")
            return
        }
        guard let store = store else { call.reject("這次安裝沒有開 App Group，廣播擴充拿不到設定", "UNSUPPORTED"); return }
        let p = call.getObject("pack") ?? [:]
        let key = (call.getString("apiKey") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let kind = (p["kind"] as? String) == "anthropic" ? "anthropic" : ((p["kind"] as? String) == "openai" ? "openai" : "")
        let model = p["model"] as? String ?? ""
        let system = p["system"] as? String ?? ""
        guard !key.isEmpty, !kind.isEmpty, !model.isEmpty, !system.isEmpty else {
            call.reject("模型設定不完整（要有服務種類、模型、提示詞和金鑰）", "NEED_SETUP")
            return
        }
        let base = p["baseUrl"] as? String ?? ""
        if !base.isEmpty && !base.lowercased().hasPrefix("https://") {
            call.reject("這個模型的網址不是 https，iPhone 的擴充連不上", "UNSUPPORTED")
            return
        }
        let pack = LivePack(kind: kind, baseUrl: base, model: model, system: String(system.prefix(6000)),
                            characterId: p["characterId"] as? String ?? "", name: warmthClip(p["name"] as? String ?? "TA", 20),
                            minGapSec: max(30, min(600, WarmthDevicePlugin.int(p["minGapSec"]) ?? 45)),
                            maxPerDay: max(1, min(200, WarmthDevicePlugin.int(p["maxPerDay"]) ?? 40)),
                            maxTokens: max(32, min(400, WarmthDevicePlugin.int(p["maxTokens"]) ?? 120)),
                            consentAt: warmthNowMs())
        guard WarmthKeychain.set(key, account: WarmthDevicePlugin.liveKeyAccount) else {
            call.reject("這次安裝沒辦法把金鑰存進鑰匙圈（App Group 沒有開），B 版用不了", "UNSUPPORTED")
            return
        }
        store.write(pack, "live.json")
        var cfg = readConfig(store)
        cfg.live = true
        store.write(cfg, "watch-config.json")
        call.resolve(["enabled": true, "kind": kind, "model": model])
    }

    @objc func liveClear(_ call: CAPPluginCall) {
        WarmthKeychain.delete(WarmthDevicePlugin.liveKeyAccount)
        if let store = store {
            store.remove("live.json")
            store.remove("live-quota.json")
            var cfg = readConfig(store)
            cfg.live = false
            store.write(cfg, "watch-config.json")
        }
        call.resolve(["enabled": false])
    }

    @objc func liveStatus(_ call: CAPPluginCall) {
        let pack = store?.read(LivePack.self, "live.json")
        let q = store?.read(LiveQuota.self, "live-quota.json") ?? LiveQuota()
        let today = q.day == LiveMath.dayKey(warmthNowMs()) ? q.count : 0
        call.resolve([
            "enabled": liveEnabled(), "kind": pack?.kind ?? "", "model": pack?.model ?? "", "name": pack?.name ?? "",
            "today": today, "maxPerDay": pack?.maxPerDay ?? 0, "consentAt": NSNumber(value: pack?.consentAt ?? 0),
        ])
    }
}
