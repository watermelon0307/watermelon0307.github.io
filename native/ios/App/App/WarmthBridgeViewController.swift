import Capacitor
import UIKit

/// 餘溫的 Capacitor 畫面：在這裡註冊寫在 App 專案裡的本地外掛。
/// Capacitor 9 拿掉了 Main.storyboard，改由 CapacitorView.makeUIViewController 回傳這個子類別。
class WarmthBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(ScreenSensePlugin())
    }
}
