import Capacitor
import UIKit

/// 餘溫的 Capacitor 畫面：在這裡註冊寫在 App 專案裡的本地外掛。
/// Capacitor 9 拿掉了 Main.storyboard，改由 CapacitorView.makeUIViewController 回傳這個子類別。
class WarmthBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(ScreenSensePlugin())
        // 「這台手機」的其他原生功能（開 App、分享進來、捷徑動作、小工具、放下手機提醒）
        bridge?.registerPluginInstance(WarmthDevicePlugin())
        // 感知：她的生活有動靜才叫醒 TA（健康、位置、音樂、耳機、照片、行事曆…；只採她打開的項目）
        bridge?.registerPluginInstance(PerceptPlugin())
    }
}
