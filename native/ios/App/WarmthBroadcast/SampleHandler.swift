// 「一起看」的螢幕廣播擴充（ReplayKit Broadcast Upload Extension）。
//
// 她從餘溫的「一起看」或控制中心的錄影鈕（長按 →「餘溫」→ 開始直播）開始；狀態列一直有紅色時間，點它就能停。
// - 沒有在餘溫打開「一起看」：一開始就停（照實說原因），不存任何畫面。
// - 每 intervalSec 秒（預設 20）只取一張：縮到長邊 720、JPEG 0.6，存進 App Group（最多 30 張），用完就丟。
//   擴充的記憶體上限大約 50 MB：不留整串影格、CIContext 只建一次、每張都在 autoreleasepool 裡處理。
// - A 版（預設）：結束時跳一則本機通知「回餘溫聽 TA 說」，主程式打開時把畫面交給頁面，TA 一次說。
// - B 版（她在餘溫同意過才有）：用她存在這支手機鑰匙圈的模型金鑰，直接問她自己設定的模型，
//   每句至少隔 minGapSec 秒、每天最多 maxPerDay 句，用通知說出來；說過的話留給主程式補進聊天。
//   提示詞是頁面照人設、分級與安全規則組好的，這裡不自己組。
// - 餘溫要停（她按「停止一起看」或關掉開關）：下一張就停。

import ReplayKit
import CoreImage
import CoreMedia
import ImageIO
import Foundation

final class SampleHandler: RPBroadcastSampleHandler {
    private let ci = CIContext(options: [.cacheIntermediates: false])
    private var store: WarmthStore?
    private var config = WatchConfig()
    private var state = WatchState()
    private var lastFrame: Int64 = 0
    private var lastCheck: Int64 = 0
    private var asking = false
    private var recent: [String] = []
    private var finished = false
    /// 畫面在 ReplayKit 的執行緒、模型回應在網路的執行緒：改 state 都要先拿這把鎖
    private let lock = NSLock()

    override func broadcastStarted(withSetupInfo setupInfo: [String: NSObject]?) {
        guard let store = WarmthStore.shared() else {
            stop("這次安裝沒有開 App Group，一起看用不了。用 SideStore／AltStore 重新安裝時要保留 App Group。")
            return
        }
        self.store = store
        config = store.read(WatchConfig.self, "watch-config.json") ?? WatchConfig()
        guard config.allowed else {
            stop("要先到餘溫的「這台手機」打開「一起看」，TA 才會看。")
            return
        }
        let now = warmthNowMs()
        FrameStore(store).clear()   // 上一次沒交出去的舊畫面不要混進來
        state = WatchState(running: true, since: now, frames: 0, lastFrameAt: 0, heartbeat: now, endedAt: 0, spoken: 0, note: "")
        store.write(state, "watch-state.json")
    }

    override func broadcastPaused() {
        state.heartbeat = warmthNowMs()
        store?.write(state, "watch-state.json")
    }

    override func broadcastResumed() {
        state.heartbeat = warmthNowMs()
        store?.write(state, "watch-state.json")
    }

    override func broadcastFinished() {
        end(note: "")
    }

    override func processSampleBuffer(_ sampleBuffer: CMSampleBuffer, with sampleBufferType: RPSampleBufferType) {
        guard sampleBufferType == .video, !finished, let store = store else { return }
        let now = warmthNowMs()

        // 每 1.5 秒看一次餘溫有沒有叫停，順便更新心跳
        if now - lastCheck >= 1500 {
            lastCheck = now
            if let c = store.read(WatchConfig.self, "watch-config.json") { config = c }
            if WatchMath.shouldStop(config: config, state: state) {
                stop(config.allowed ? "已經停止一起看。" : "「一起看」在餘溫裡被關掉了，已經停止。")
                return
            }
            lock.lock()
            state.heartbeat = now
            store.write(state, "watch-state.json")
            lock.unlock()
        }

        guard WatchMath.due(now: now, last: lastFrame, intervalSec: config.intervalSec) else { return }
        lastFrame = now

        autoreleasepool {
            guard let jpeg = frameJPEG(sampleBuffer) else { return }
            FrameStore(store).save(jpeg, at: now)
            lock.lock()
            state.frames += 1
            state.lastFrameAt = now
            state.heartbeat = now
            store.write(state, "watch-state.json")
            lock.unlock()
            if config.live { speak(jpeg, now: now) }
        }
    }

    // MARK: - 取一張畫面

    private func frameJPEG(_ sampleBuffer: CMSampleBuffer) -> Data? {
        guard let pixels = CMSampleBufferGetImageBuffer(sampleBuffer) else { return nil }
        var image = CIImage(cvPixelBuffer: pixels)
        // 橫拿手機時，廣播來的畫面方向要轉正
        if let raw = CMGetAttachment(sampleBuffer, key: RPVideoSampleOrientationKey as CFString, attachmentModeOut: nil) as? NSNumber,
           let o = CGImagePropertyOrientation(rawValue: raw.uint32Value) {
            image = image.oriented(o)
        }
        let ext = image.extent.integral
        guard ext.width > 0, ext.height > 0 else { return nil }
        let size = WatchMath.fit(w: Int(ext.width), h: Int(ext.height), maxSide: 720)
        let scale = CGFloat(size.0) / ext.width
        let small = image.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
        guard let cg = ci.createCGImage(small, from: small.extent.integral) else { return nil }
        return ImageKit.encode(cg, quality: 0.6)?.data
    }

    // MARK: - B 版：TA 用通知說一句

    private func speak(_ jpeg: Data, now: Int64) {
        guard !asking, let store = store,
              let pack = store.read(LivePack.self, "live.json"),
              let key = WarmthKeychain.get("live-key") else { return }
        let quota = store.read(LiveQuota.self, "live-quota.json") ?? LiveQuota()
        guard LiveMath.canSpeak(quota, pack: pack, now: now), let url = LiveMath.endpoint(pack) else { return }
        // 先記下這次的額度，避免網路慢的時候連發
        store.write(LiveMath.spent(quota, now: now), "live-quota.json")
        asking = true

        var req = URLRequest(url: url, timeoutInterval: 25)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if pack.kind == "anthropic" {
            req.setValue(key, forHTTPHeaderField: "x-api-key")
            req.setValue("2023-06-01", forHTTPHeaderField: "anthropic-version")
        } else {
            req.setValue("Bearer " + key, forHTTPHeaderField: "Authorization")
        }
        lock.lock()
        let said = recent
        lock.unlock()
        let body = LiveMath.body(pack, jpegBase64: jpeg.base64EncodedString(), recent: said)
        req.httpBody = try? JSONSerialization.data(withJSONObject: body)

        URLSession.shared.dataTask(with: req) { [weak self] data, resp, _ in
            guard let self = self else { return }
            defer { self.asking = false }
            let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
            guard code >= 200, code < 300, let data = data,
                  let json = try? JSONSerialization.jsonObject(with: data),
                  let raw = LiveMath.parse(pack.kind, json),
                  let line = LiveMath.clean(raw, max: 80) else {
                if code == 401 || code == 403 {
                    self.lock.lock()
                    self.state.note = "模型金鑰被拒（\(code)），這次只存畫面"
                    self.config.live = false
                    store.write(self.state, "watch-state.json")
                    self.lock.unlock()
                }
                return
            }
            let at = warmthNowMs()
            self.lock.lock()
            self.recent.append(line)
            if self.recent.count > 5 { self.recent.removeFirst() }
            self.state.spoken += 1
            var lines = store.read([LiveLine].self, "live-lines.json") ?? []
            lines.append(LiveLine(text: line, at: at, characterId: pack.characterId))
            store.write(Array(lines.suffix(50)), "live-lines.json")
            store.write(self.state, "watch-state.json")
            self.lock.unlock()
            Notifier.post(id: "yw-live-\(at)", title: pack.name, body: line, url: LinkMath.make("watch"), kind: "watch")
        }.resume()
    }

    // MARK: - 結束

    private func stop(_ reason: String) {
        end(note: reason)
        let err = NSError(domain: "io.github.watermelon0307.warmth.broadcast", code: 1, userInfo: [NSLocalizedDescriptionKey: reason])
        finishBroadcastWithError(err)
    }

    private func end(note: String) {
        guard !finished else { return }
        finished = true
        guard let store = store else { return }
        let now = warmthNowMs()
        lock.lock()
        state.running = false
        state.endedAt = now
        if !note.isEmpty { state.note = note }
        store.write(state, "watch-state.json")
        lock.unlock()
        let frames = FrameStore(store).list().count
        if frames > 0 {
            let who = config.name.isEmpty ? "TA" : config.name
            let body = config.live ? "回餘溫看看\(who)剛剛說了什麼" : "回餘溫聽\(who)說說剛剛看到的"
            Notifier.post(id: "yw-watch-end-\(now)", title: "一起看結束了", body: body, url: LinkMath.make("watch"), kind: "watch")
        }
    }
}
