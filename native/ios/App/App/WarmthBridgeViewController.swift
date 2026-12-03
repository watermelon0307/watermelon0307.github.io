import Capacitor
import UIKit

/// 餘溫的 Capacitor 畫面：在這裡註冊寫在 App 專案裡的本地外掛。
/// Capacitor 9 拿掉了 Main.storyboard，改由 CapacitorView.makeUIViewController 回傳這個子類別。
class WarmthBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(ScreenSensePlugin())
        // 「這台手機」的其他原生功能（開 App、分享進來、捷徑動作、小工具、放下手機提醒）
        bridge?.registerPluginInstance(WarmthDevicePlugin())
    }
}
