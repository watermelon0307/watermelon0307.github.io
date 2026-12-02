import Capacitor
import Foundation
import ReplayKit
import UIKit
import Vision

/// JS 端：Capacitor.registerPlugin('WarmthScreen')（yw-screen.js 透過 YWNative.plugin 取得）。
///
/// iPhone／iPad 做得到的（照實）：
///  - 你按「開始」→ 跳出系統的螢幕廣播選單（RPSystemBroadcastPickerView，已預選「餘溫」）→ 你按「開始廣播」才開始；
///  - 廣播擴充每 2 秒留一張畫面（最多 3 張），你回到餘溫時拿「回來之前」的那一張，用 Vision 在這台裝置上辨識繁中／簡中／英文；
///  - iOS 不能讀別的 App 的介面或文字，也不會告訴 App 你在用哪個 App——TA 拿到的只有畫面和辨識出來的字；
///  - 餘溫在背景時 iOS 會暫停它，TA 要等你回到餘溫才看得到。
///  - 暫存畫面（App Group，最多 3 張）：廣播結束、按停止時刪；廣播被系統強制結束（擴充被收掉）時，
///    擴充自己沒機會刪，由這裡在偵測到「不再廣播」與 App 一開（load）時刪。
///
/// status()                              → { capturing, since, platform: 'ios' }
/// start()                               → 叫出系統廣播選單 → { capturing, picker: true }
/// showPicker({ x, y, w, h }) / hidePicker()  在網頁那一格（CSS 座標）放一顆看得見的系統廣播鈕（start 叫不出選單時的退路）
/// stop()                                → 請擴充結束廣播、清掉暫存 → { capturing: false }
/// snapshot({ when, maxSide, quality })  → { image(base64 JPEG), width, height, at, text, lines, textSource: 'vision', reason }
/// recognize({ image: base64 })          → { text, lines }（網頁選的截圖也在裝置上辨識）
///   lines：[{ text, x, y, w, h }]（0～1、左上角為原點）——網頁用來把卡號、驗證碼那幾行塗黑
/// 事件 'state'：{ capturing, reason }
@objc(ScreenSensePlugin)
public class ScreenSensePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ScreenSensePlugin"
    public let jsName = "WarmthScreen"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "snapshot", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "recognize", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setOptions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showPicker", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "hidePicker", returnType: CAPPluginReturnPromise),
    ]

    private var timer: Timer?
    private var wasLive = false
    private var activeAt: TimeInterval = Date().timeIntervalSince1970
    private var picker: RPSystemBroadcastPickerView?
    private var visiblePicker: RPSystemBroadcastPickerView?

    @objc override public func load() {
        purgeLeftovers()
        wasLive = ScreenShare.isBroadcasting()
        NotificationCenter.default.addObserver(self, selector: #selector(becameActive), name: UIApplication.didBecomeActiveNotification, object: nil)
        DispatchQueue.main.async { [weak self] in
            self?.timer = Timer.scheduledTimer(withTimeInterval: 1.5, repeats: true) { [weak self] _ in self?.poll() }
        }
    }

    /// 上次的廣播被系統強制結束、暫存畫面沒刪到：App 一開就刪
    private func purgeLeftovers() {
        if !ScreenShare.isBroadcasting() {
            ScreenShare.clearFrames()
        }
    }

    deinit {
        timer?.invalidate()
        NotificationCenter.default.removeObserver(self)
    }

    @objc private func becameActive() {
        activeAt = Date().timeIntervalSince1970
        poll()
    }

    private func poll() {
        let live = ScreenShare.isBroadcasting()
        if live != wasLive {
            wasLive = live
            // 心跳停了（廣播結束，或擴充被系統收掉而沒機會自己刪）：暫存畫面一律刪掉
            if !live {
                ScreenShare.clearFrames()
            }
            notifyListeners("state", data: ["capturing": live, "reason": live ? "" : "system"])
        }
    }

    @objc func status(_ call: CAPPluginCall) {
        call.resolve(["capturing": ScreenShare.isBroadcasting(), "since": ScreenShare.startedAt() * 1000, "platform": "ios"])
    }

    @objc func start(_ call: CAPPluginCall) {
        if ScreenShare.isBroadcasting() {
            call.resolve(["capturing": true])
            return
        }
        DispatchQueue.main.async { [weak self] in
            guard let self = self, let host = self.bridge?.viewController?.view else {
                call.reject("畫面還沒準備好，請再按一次")
                return
            }
            self.picker?.removeFromSuperview()
            let p = RPSystemBroadcastPickerView(frame: CGRect(x: 0, y: 0, width: 44, height: 44))
            p.preferredExtension = (Bundle.main.bundleIdentifier ?? "io.github.watermelon0307.warmth") + ".broadcast"
            p.showsMicrophoneButton = false
            p.alpha = 0.011
            host.addSubview(p)
            self.picker = p
            // 系統沒有「直接打開選單」的 API；官方元件就是一顆按鈕，替你按下去
            for case let button as UIButton in p.subviews {
                button.sendActions(for: .touchUpInside)
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self] in
                if self?.picker === p {
                    p.removeFromSuperview()
                    self?.picker = nil
                }
            }
            call.resolve(["capturing": false, "picker": true])
        }
    }

    /// 看得見的系統廣播鈕：疊在網頁上那一格（WKWebView 的 CSS 座標＝這個 view 的點座標，contentInset 是 never）
    @objc func showPicker(_ call: CAPPluginCall) {
        let x = CGFloat(call.getDouble("x") ?? 0)
        let y = CGFloat(call.getDouble("y") ?? 0)
        let w = CGFloat(max(44, call.getDouble("w") ?? 56))
        let h = CGFloat(max(44, call.getDouble("h") ?? 56))
        DispatchQueue.main.async { [weak self] in
            guard let self = self, let host = self.bridge?.viewController?.view else {
                call.reject("畫面還沒準備好")
                return
            }
            let p = self.visiblePicker ?? RPSystemBroadcastPickerView(frame: .zero)
            p.preferredExtension = (Bundle.main.bundleIdentifier ?? "io.github.watermelon0307.warmth") + ".broadcast"
            p.showsMicrophoneButton = false
            p.backgroundColor = .clear
            p.frame = CGRect(x: x, y: y, width: w, height: h)
            for case let button as UIButton in p.subviews {
                button.frame = p.bounds
                button.imageView?.tintColor = .white
            }
            if p.superview !== host { host.addSubview(p) }
            host.bringSubviewToFront(p)
            self.visiblePicker = p
            call.resolve()
        }
    }

    @objc func hidePicker(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            self?.visiblePicker?.removeFromSuperview()
            self?.visiblePicker = nil
            call.resolve()
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        ScreenShare.requestStop()
        ScreenShare.clearFrames()
        DispatchQueue.main.async { [weak self] in
            self?.visiblePicker?.removeFromSuperview()
            self?.visiblePicker = nil
        }
        call.resolve(["capturing": false])
    }

    @objc func setOptions(_ call: CAPPluginCall) {
        // iOS 沒有讀文字、也不知道你在哪個 App，排除名單只能在網頁端提醒
        call.resolve()
    }

    @objc func snapshot(_ call: CAPPluginCall) {
        guard ScreenShare.isBroadcasting() else {
            call.resolve(["image": "", "reason": "沒有在廣播：請先按開始，在系統選單選「餘溫」再按「開始廣播」"])
            return
        }
        let beforeApp = call.getString("when", "beforeApp") != "latest"
        let maxSide = CGFloat(min(2000, max(480, call.getInt("maxSide", 1280))))
        let quality = CGFloat(min(92, max(40, call.getInt("quality", 72)))) / 100
        // 回到餘溫那一刻前後是轉場畫面，往前多留 0.8 秒
        let cut = beforeApp ? activeAt - 0.8 : Date().timeIntervalSince1970 + 1
        guard let frame = ScreenShare.latestFrame(before: cut),
              let data = try? Data(contentsOf: frame.url),
              let image = UIImage(data: data) else {
            call.resolve(["image": "", "reason": "還沒有拿到畫面：開始廣播之後，切到你想給 TA 看的 App 停一兩秒，再回到餘溫"])
            return
        }
        DispatchQueue.global(qos: .userInitiated).async {
            let scaled = ScreenSensePlugin.fit(image, maxSide: maxSide)
            let jpeg = scaled.jpegData(compressionQuality: quality) ?? data
            let found = ScreenSensePlugin.recognizeText(scaled.cgImage)
            call.resolve([
                "image": jpeg.base64EncodedString(),
                "mime": "image/jpeg",
                "width": Int(scaled.size.width * scaled.scale),
                "height": Int(scaled.size.height * scaled.scale),
                "at": frame.at * 1000,
                "text": found.text,
                "lines": found.lines,
                "textSource": found.text.isEmpty ? "" : "vision",
            ])
        }
    }

    @objc func recognize(_ call: CAPPluginCall) {
        let raw = call.getString("image", "")
        let b64 = raw.components(separatedBy: ",").last ?? raw
        guard let data = Data(base64Encoded: b64, options: .ignoreUnknownCharacters), let image = UIImage(data: data) else {
            call.reject("讀不出這張圖")
            return
        }
        DispatchQueue.global(qos: .userInitiated).async {
            let found = ScreenSensePlugin.recognizeText(image.cgImage)
            call.resolve(["text": found.text, "lines": found.lines])
        }
    }

    static func fit(_ image: UIImage, maxSide: CGFloat) -> UIImage {
        let w = image.size.width * image.scale
        let h = image.size.height * image.scale
        let k = min(1, maxSide / max(w, h, 1))
        if k >= 1 { return image }
        let size = CGSize(width: (w * k).rounded(), height: (h * k).rounded())
        let format = UIGraphicsImageRendererFormat.default()
        format.scale = 1
        return UIGraphicsImageRenderer(size: size, format: format).image { _ in
            image.draw(in: CGRect(origin: .zero, size: size))
        }
    }

    /// Vision 在裝置上辨識：中文要把 zh-Hant／zh-Hans 放最前面，而且只能跟英文搭配；中文不支援語言校正。
    /// 回傳全文＋每一行的位置（0～1、左上角為原點；Vision 的 boundingBox 是左下角為原點，這裡翻過來）
    static func recognizeText(_ cg: CGImage?) -> (text: String, lines: [[String: Any]]) {
        guard let cg = cg else { return ("", []) }
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.usesLanguageCorrection = false
        request.recognitionLanguages = ["zh-Hant", "zh-Hans", "en-US"]
        let handler = VNImageRequestHandler(cgImage: cg, options: [:])
        do {
            try handler.perform([request])
        } catch {
            return ("", [])
        }
        let rows = (request.results ?? []).sorted { a, b in
            let dy = a.boundingBox.midY - b.boundingBox.midY
            return abs(dy) > 0.012 ? dy > 0 : a.boundingBox.minX < b.boundingBox.minX
        }
        var texts: [String] = []
        var lines: [[String: Any]] = []
        for row in rows {
            guard let s = row.topCandidates(1).first?.string else { continue }
            texts.append(s)
            let b = row.boundingBox
            lines.append(["text": s, "x": Double(b.minX), "y": Double(1 - b.maxY), "w": Double(b.width), "h": Double(b.height)])
        }
        return (String(texts.joined(separator: "\n").prefix(4000)), lines)
    }
}
