// 餘溫的主畫面：Capacitor 的 WebView（載入線上的 https://watermelon0307.github.io/），
// 多登記一個我們自己的原生外掛 WarmthDevice（Capacitor「Custom Native iOS Code」的正規做法）。
// Main.storyboard 的類別改成這個。

import UIKit
import Capacitor

class MainViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(WarmthDevicePlugin())
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        // 網頁還沒畫出來之前、橡皮筋拉過頭時，露出來的都是餘溫的深藍黑，不是白色
        let bg = WarmthPalette.bg
        view.backgroundColor = bg
        webView?.backgroundColor = bg
        webView?.scrollView.backgroundColor = bg
        // 深色畫面配淺色狀態列字（之後 SystemBars 外掛要改也還改得動）
        statusBarStyle = .lightContent
        setNeedsStatusBarAppearanceUpdate()
    }
}
