import CoreImage
import CoreMedia
import ImageIO
import ReplayKit

/// 螢幕廣播擴充：你從系統選單按「開始廣播」之後，iOS 把整個螢幕的畫面交給這裡。
///
/// - 每 2 秒留一張，縮到長邊 1280、存成 JPEG，放進 App Group 的暫存區（最多 3 張循環覆蓋）；
///   其他畫面直接丟掉，不累積（擴充的記憶體很少，論壇回報約 50 MB，iPad 畫面大更要省）。
/// - 不讀任何 App 的介面或文字（iOS 沒有這種 API）；文字辨識由主 App 在你回到餘溫時用 Vision 在裝置上做。
/// - 廣播期間 iOS 會顯示錄影標示；你在餘溫按「停止」時，這裡看到停止要求就自己結束廣播。
/// - 結束時把暫存區清空。
class SampleHandler: RPBroadcastSampleHandler {
    private let ctx = CIContext(options: [.cacheIntermediates: false])
    private let queue = DispatchQueue(label: "io.github.watermelon0307.warmth.broadcast")
    private var timer: DispatchSourceTimer?
    private var lastFrame: TimeInterval = 0
    private var slot = 0
    private var finished = false
    private let interval: TimeInterval = 2.0
    private let maxSide: CGFloat = 1280

    override func broadcastStarted(withSetupInfo setupInfo: [String: NSObject]?) {
        ScreenShare.markStarted(Date().timeIntervalSince1970)
        let t = DispatchSource.makeTimerSource(queue: queue)
        t.schedule(deadline: .now() + 1, repeating: 1)
        t.setEventHandler { [weak self] in self?.tick() }
        t.resume()
        timer = t
    }

    private func tick() {
        if finished { return }
        ScreenShare.heartbeat()
        if ScreenShare.stopRequested() {
            end(message: "你在餘溫按了停止，TA 不看了。")
        }
    }

    private func end(message: String) {
        if finished { return }
        finished = true
        timer?.cancel()
        timer = nil
        ScreenShare.markStopped()
        let err = NSError(domain: "io.github.watermelon0307.warmth.broadcast", code: 1, userInfo: [NSLocalizedDescriptionKey: message])
        finishBroadcastWithError(err)
    }

    override func broadcastPaused() {}

    override func broadcastResumed() {}

    override func broadcastFinished() {
        finished = true
        timer?.cancel()
        timer = nil
        ScreenShare.markStopped()
    }

    override func processSampleBuffer(_ sampleBuffer: CMSampleBuffer, with sampleBufferType: RPSampleBufferType) {
        guard sampleBufferType == .video, !finished else { return }
        let now = Date().timeIntervalSince1970
        if now - lastFrame < interval { return }
        lastFrame = now
        guard let pixels = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
        autoreleasepool {
            var image = CIImage(cvPixelBuffer: pixels)
            if let raw = CMGetAttachment(sampleBuffer, key: RPVideoSampleOrientationKey as CFString, attachmentModeOut: nil) as? NSNumber,
               let orientation = CGImagePropertyOrientation(rawValue: raw.uint32Value) {
                image = image.oriented(orientation)
            }
            let ext = image.extent
            let k = min(1, maxSide / max(ext.width, ext.height))
            if k < 1 {
                image = image.transformed(by: CGAffineTransform(scaleX: k, y: k))
            }
            image = image.transformed(by: CGAffineTransform(translationX: -image.extent.origin.x, y: -image.extent.origin.y))
            guard let space = CGColorSpace(name: CGColorSpace.sRGB) else { return }
            let quality = CIImageRepresentationOption(rawValue: kCGImageDestinationLossyCompressionQuality as String)
            guard let jpeg = ctx.jpegRepresentation(of: image, colorSpace: space, options: [quality: 0.6]) else { return }
            ScreenShare.writeFrame(jpeg, width: Int(image.extent.width), height: Int(image.extent.height), at: now, slot: slot)
            slot += 1
        }
    }
}
