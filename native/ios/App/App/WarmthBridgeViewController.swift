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
            reportStartup(2)
            checkStartup(enter: arguments.contains("--warmth-check-login"), attempts: 300)
        }
        #endif
    }

    #if targetEnvironment(simulator)
    // Only active on disposable simulators with the explicit launch flag.
    // One byte, scoped to this PID. Never export a URL, page content or error text.
    // See tools/store/ios_simulator.py for the fixed set of diagnostic stages.
    private var lastStartup: UInt8 = 0
    private func reportStartup(_ stage: UInt8) {
        guard stage != lastStartup else { return }
        let pid = ProcessInfo.processInfo.processIdentifier
        let flag = FileManager.default.temporaryDirectory.appendingPathComponent("warmth-ready-\(pid)")
        do {
            try Data([stage]).write(to: flag, options: .atomic)
            lastStartup = stage
        } catch {
            // A missing report will fail the external check.
        }
    }

    private func checkStartup(enter: Bool, attempts: Int) {
        guard attempts > 0 else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [weak self] in
            guard let self = self, let view = self.webView else { return }
            if self.lastStartup == 2 { self.reportStartup(3) }
            let script = """
            (() => {
              if (location.protocol === 'about:') return 4;
              if (location.pathname === '/native/launch.html') return 5;
              if (location.pathname === '/' || location.pathname === '/index.html') return 6;
              if (location.pathname !== '/intro/index.html') return 7;
              if (!window.WARMTH_INTRO) return 8;
              if (!window.WARMTH_INTRO.provider) return 9;
              const visible = e => {
                if (!e || e.disabled) return false;
                const b = e.getBoundingClientRect();
                return b.width > 0 && b.height > 0 &&
                  e.contains(document.elementFromPoint(b.x + b.width/2, b.y + b.height/2));
              };
              const email = document.querySelector('#app[data-state="auth"] #emailInput');
              if (email) {
                if (!visible(email)) return 14;
                // Hit-test without opening the public forum or sending network requests.
                if (!visible(document.getElementById('openGuestForum'))) return 16;
                if (!['zh-Hant', 'zh-Hans'].every(lang =>
                  visible(document.querySelector('#authCard [data-l="' + lang + '"]')))) return 17;
                return 1;
              }
              if (window.__warmthGateTapped) return 13;
              const gate = document.querySelector('#gateSound:not(.wait):not([aria-disabled="true"])');
              if (!gate) return 10;
              if (/重新載入|重新载入/.test(gate.textContent)) return 11;
              const direct = document.getElementById('gateDirect');
              if (!visible(gate) || !visible(direct) || !visible(document.getElementById('gateQuiet'))) return 12;
              if (!\(enter)) return 1;
              window.__warmthGateTapped = true;
              direct.click();
              return 13;
            })()
            """
            view.evaluateJavaScript(script) { [weak self] result, _ in
                guard let self = self else { return }
                let stage = (result as? NSNumber)?.intValue ?? 15
                let code = stage == 1 || (4...17).contains(stage) ? UInt8(stage) : 15
                self.reportStartup(code)
                if self.lastStartup != 1 {
                    self.checkStartup(enter: enter, attempts: attempts - 1)
                }
            }
        }
    }
    #endif
}
