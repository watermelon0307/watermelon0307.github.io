import Capacitor
import UIKit
#if targetEnvironment(simulator)
import WebKit
#endif

/// 餘溫的 Capacitor 畫面：在這裡註冊寫在 App 專案裡的本地外掛。
/// Capacitor 9 拿掉了 Main.storyboard，改由 CapacitorView.makeUIViewController 回傳這個子類別。
class WarmthBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(ScreenSensePlugin())
        // 「這台手機」的其他原生功能（開 App、分享進來、捷徑動作、小工具、放下手機提醒）
        bridge?.registerPluginInstance(WarmthDevicePlugin())
        // 感知：她的生活有動靜才叫醒 TA（健康、位置、音樂、耳機、照片、行事曆…；只採她打開的項目）
        bridge?.registerPluginInstance(PerceptPlugin())
        #if targetEnvironment(simulator)
        let arguments = ProcessInfo.processInfo.arguments
        if arguments.contains("--warmth-check-gate") || arguments.contains("--warmth-check-login") {
            checkStartup(enter: arguments.contains("--warmth-check-login"), attempts: 90)
        }
        #endif
    }

    #if targetEnvironment(simulator)
    // Only in the disposable simulator launch checks. Report one success
    // bit for this process, never the URL, WebView text, account or session.
    private func checkStartup(enter: Bool, attempts: Int) {
        guard attempts > 0 else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [weak self] in
            guard let self = self, let view = self.webView else { return }
            let script = """
            (() => {
              if (location.pathname !== '/intro/index.html' || !window.WARMTH_INTRO?.provider) return false;
              const visible = e => {
                if (!e || e.disabled) return false;
                const b = e.getBoundingClientRect();
                return b.width > 0 && b.height > 0 &&
                  e.contains(document.elementFromPoint(b.x + b.width/2, b.y + b.height/2));
              };
              if (visible(document.querySelector('#app[data-state="auth"] #emailInput'))) return true;
              const gate = document.querySelector('#gateSound:not(.wait):not([aria-disabled="true"])');
              if (!visible(gate) || /重新載入|重新载入/.test(gate.textContent)) return false;
              if (!\(enter)) return true;
              if (!window.__warmthGateTapped) {
                window.__warmthGateTapped = true;
                document.getElementById('gateQuiet').click();
              }
              return false;
            })()
            """
            view.evaluateJavaScript(script) { [weak self] result, _ in
                guard result as? Bool == true else {
                    self?.checkStartup(enter: enter, attempts: attempts - 1)
                    return
                }
                let pid = ProcessInfo.processInfo.processIdentifier
                let flag = FileManager.default.temporaryDirectory.appendingPathComponent("warmth-ready-\(pid)")
                try? Data([1]).write(to: flag, options: .atomic)
            }
        }
    }
    #endif
}
