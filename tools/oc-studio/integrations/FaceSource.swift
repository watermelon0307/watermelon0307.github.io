// iOS 16+ SwiftUI source. Requires NSCameraUsageDescription and
// NSLocalNetworkUsageDescription in the containing app's Info.plist.
// Only send scalar coefficients, orientation and relative translation.
import ARKit
import SwiftUI
import UIKit
import simd

final class FaceSource: NSObject, ObservableObject, ARSessionDelegate {
    @Published private(set) var running = false
    @Published private(set) var message = "尚未連線"
    private let session = ARSession()
    private var connection: URLSessionWebSocketTask?
    private var origin: simd_float3?
    private var lastTime: TimeInterval = 0
    private var busy = false
    private var connected = false
    private var wasVisible = false
    private var background: NSObjectProtocol?
    private var timeout: DispatchWorkItem?

    override init() {
        super.init()
        session.delegateQueue = .main
        session.delegate = self
        background = NotificationCenter.default.addObserver(
            forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main
        ) { [weak self] _ in self?.stop() }
    }

    deinit {
        if let background { NotificationCenter.default.removeObserver(background) }
        session.pause()
        timeout?.cancel()
        connection?.cancel(with: .normalClosure, reason: nil)
    }

    func start(address: String, token: String) {
        guard !running else { return }
        guard ARFaceTrackingConfiguration.isSupported else { message = "這部裝置不支援 ARKit 面捕"; return }
        guard let url = URL(string: address), url.scheme == "wss", url.host != nil,
              url.user == nil, url.password == nil, url.query == nil, url.fragment == nil,
              !token.isEmpty else { message = "請輸入受信任的 WSS 網址與連線碼"; return }
        running = true
        message = "正在連線"
        let socket = URLSession.shared.webSocketTask(with: url)
        connection = socket
        let timeout = DispatchWorkItem { [weak self] in
            guard let self, self.connection === socket, !self.connected else { return }
            self.stop("連線逾時，請檢查端點和憑證")
        }
        self.timeout = timeout
        DispatchQueue.main.asyncAfter(deadline: .now() + 12, execute: timeout)
        socket.resume()
        guard let data = try? JSONSerialization.data(withJSONObject: [
            "type": "hello", "role": "source", "version": 1, "token": token
        ]) else { stop("無法建立訊息"); return }
        socket.send(.data(data)) { [weak self] error in
            DispatchQueue.main.async {
                guard let self, self.connection === socket else { return }
                if error != nil { self.stop("傳送失敗"); return }
                self.read(socket)
            }
        }
    }

    private func read(_ socket: URLSessionWebSocketTask) {
        socket.receive { [weak self] result in
            DispatchQueue.main.async {
                guard let self, self.connection === socket else { return }
                guard case let .success(response) = result else { self.stop("已斷線，請確認連線碼"); return }
                if !self.connected {
                    guard case let .string(text) = response, let data = text.data(using: .utf8),
                          let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                          object["type"] as? String == "ready", object["version"] as? Int == 1
                    else { self.stop("橋接協定錯誤"); return }
                    self.connected = true
                    self.timeout?.cancel()
                    self.timeout = nil
                    self.message = "等待臉部入鏡"
                    let config = ARFaceTrackingConfiguration()
                    config.maximumNumberOfTrackedFaces = 1
                    config.isWorldTrackingEnabled = false
                    self.session.run(config, options: [.resetTracking, .removeExistingAnchors])
                }
                self.read(socket)
            }
        }
    }

    func session(_ session: ARSession, didUpdate frame: ARFrame) {
        guard let socket = connection, connected, !busy, frame.timestamp-lastTime >= 0.015 else { return }
        lastTime = frame.timestamp
        guard let anchor = frame.anchors.compactMap({ $0 as? ARFaceAnchor }).first, anchor.isTracked else {
            if wasVisible { send(["type": "arkit", "tracked": false], socket: socket) }
            wasVisible = false
            if message != "等待臉部入鏡" { message = "等待臉部入鏡" }
            return
        }
        if !wasVisible { message = "正在傳送臉部動作" }
        wasVisible = true
        let pose = frame.camera.viewMatrix(for: .portrait) * anchor.transform
        let p = simd_float3(pose.columns.3.x, pose.columns.3.y, pose.columns.3.z)
        if origin == nil { origin = p }
        let cm = (p - (origin ?? p)) * 100
        let k: Float = 180 / .pi
        let angles = [atan2(pose.columns.1.z, pose.columns.2.z) * k,
                      asin(max(-1, min(1, -pose.columns.0.z))) * k,
                      atan2(pose.columns.0.y, pose.columns.0.x) * k]
        var scores = [String: Float]()
        for (key, value) in anchor.blendShapes { scores[key.rawValue] = value.floatValue }
        send(["type": "arkit", "angles": angles, "position": [cm.x, cm.y, cm.z],
              "scores": scores, "tracked": true], socket: socket)
    }

    private func send(_ packet: [String: Any], socket: URLSessionWebSocketTask) {
        guard let bytes = try? JSONSerialization.data(withJSONObject: packet) else { return }
        busy = true
        socket.send(.data(bytes)) { [weak self] error in
            DispatchQueue.main.async {
                guard let self, self.connection === socket else { return }
                self.busy = false
                if error != nil { self.stop("傳送中斷") }
            }
        }
    }

    func session(_ session: ARSession, didFailWithError error: Error) { stop("請檢查裝置、光線和相機權限") }
    func sessionWasInterrupted(_ session: ARSession) { stop("追蹤中斷，請重新開啟") }

    func stop(_ state: String = "已停止") {
        timeout?.cancel()
        timeout = nil
        session.pause()
        connection?.cancel(with: .normalClosure, reason: nil)
        connection = nil
        lastTime = 0
        origin = nil
        busy = false
        running = false
        wasVisible = false
        connected = false
        message = state
    }
}

struct FaceSourceView: View {
    @StateObject private var source = FaceSource()
    @State private var address = ""
    @State private var token = ""

    var body: some View {
        Form {
            Section("OC Studio · iPhone 面捕") {
                TextField("wss://主機:39541", text: $address).textInputAutocapitalization(.never)
                    .autocorrectionDisabled().disabled(source.running)
                SecureField("本次連線碼", text: $token).disabled(source.running)
                Text("開啟後，臉部係數、頭部角度與位移會傳到上方的裝置。請保持直向使用。")
                Button(source.running ? "關閉相機並中斷連線" : "連線並開啟前置相機") {
                    if source.running { source.stop() }
                    else { source.start(address: address, token: token) }
                }
                Text(source.message)
            }
        }.onDisappear { source.stop(); token = "" }
            .onReceive(NotificationCenter.default.publisher(for: UIApplication.didEnterBackgroundNotification)) { _ in
                token = ""
            }
    }
}
