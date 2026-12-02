// 「一起看」開始前的小視窗：說清楚會發生什麼，中間是系統的螢幕廣播按鈕（RPSystemBroadcastPickerView，
// 已指定餘溫的廣播擴充）。iPhone 規定一定要她自己按這顆鈕、再按「開始直播」，App 不能替她開始。
// 設計照餘溫的樣子：深藍黑底、霧銀細線、一圈冷光；沒有 emoji、按鈕至少 44pt；系統「減少動態效果」打開時不呼吸。

import UIKit
import ReplayKit

enum WarmthPalette {
    static let bg = UIColor(red: 9 / 255, green: 14 / 255, blue: 25 / 255, alpha: 1)        // #090E19
    static let bg2 = UIColor(red: 19 / 255, green: 27 / 255, blue: 43 / 255, alpha: 1)      // #131B2B
    static let ink = UIColor(red: 232 / 255, green: 237 / 255, blue: 246 / 255, alpha: 1)   // #E8EDF6
    static let sub = UIColor(red: 154 / 255, green: 170 / 255, blue: 195 / 255, alpha: 1)   // #9AAAC3
    static let glow = UIColor(red: 174 / 255, green: 200 / 255, blue: 245 / 255, alpha: 1)  // #AEC8F5
    static let gold = UIColor(red: 205 / 255, green: 181 / 255, blue: 138 / 255, alpha: 1)  // #CDB58A
    static let line = UIColor(red: 174 / 255, green: 200 / 255, blue: 245 / 255, alpha: 0.18)

    static func serif(_ size: CGFloat, _ weight: UIFont.Weight) -> UIFont {
        let base = UIFont.systemFont(ofSize: size, weight: weight)
        if let d = base.fontDescriptor.withDesign(.serif) { return UIFont(descriptor: d, size: size) }
        return base
    }
}

final class BroadcastSheetController: UIViewController {
    private let extensionID: String
    private let name: String
    private let intervalSec: Int
    private let live: Bool
    private let picker = RPSystemBroadcastPickerView(frame: CGRect(x: 0, y: 0, width: 76, height: 76))
    private let ring = CAShapeLayer()
    private let ringHost = UIView()
    private let status = UILabel()
    private var started = false

    init(extensionID: String, name: String, intervalSec: Int, live: Bool) {
        self.extensionID = extensionID
        self.name = name
        self.intervalSec = intervalSec
        self.live = live
        super.init(nibName: nil, bundle: nil)
        modalPresentationStyle = .pageSheet
        if let s = sheetPresentationController {
            s.detents = [.medium(), .large()]
            s.prefersGrabberVisible = true
            s.preferredCornerRadius = 28
        }
    }

    required init?(coder: NSCoder) { fatalError("不用 storyboard") }

    override func viewDidLoad() {
        super.viewDidLoad()
        overrideUserInterfaceStyle = .dark
        view.backgroundColor = WarmthPalette.bg

        let heading = UILabel()
        heading.text = "和\(name)一起看"
        heading.font = WarmthPalette.serif(24, .semibold)
        heading.textColor = WarmthPalette.ink
        heading.accessibilityTraits = .header

        let lead = UILabel()
        lead.numberOfLines = 0
        lead.font = .systemFont(ofSize: 15)
        lead.textColor = WarmthPalette.sub
        lead.text = "按下面的圓鈕，再按「開始直播」。倒數三秒後切到抖音或小紅書，\(name)每 \(intervalSec) 秒看一眼妳的畫面。"

        // 圓鈕：系統的廣播按鈕放在一圈冷光裡
        picker.preferredExtension = extensionID
        picker.showsMicrophoneButton = false
        picker.translatesAutoresizingMaskIntoConstraints = false
        for case let b as UIButton in picker.subviews {
            b.tintColor = WarmthPalette.glow
            b.imageView?.tintColor = WarmthPalette.glow
            b.accessibilityLabel = "開始螢幕廣播"
        }
        ringHost.translatesAutoresizingMaskIntoConstraints = false
        ringHost.layer.addSublayer(ring)
        ring.fillColor = WarmthPalette.bg2.cgColor
        ring.strokeColor = WarmthPalette.glow.withAlphaComponent(0.55).cgColor
        ring.lineWidth = 1
        ring.shadowColor = WarmthPalette.glow.cgColor
        ring.shadowRadius = 14
        ring.shadowOpacity = 0.45
        ring.shadowOffset = .zero
        ringHost.addSubview(picker)

        let hint = UILabel()
        hint.text = "按這裡開始"
        hint.font = .systemFont(ofSize: 13, weight: .medium)
        hint.textColor = WarmthPalette.glow
        hint.textAlignment = .center

        let notes = UIStackView()
        notes.axis = .vertical
        notes.spacing = 10
        let lines = [
            live ? "\(name)看到什麼，會用通知跟妳說一句（直接用妳的模型金鑰，妳同意過；每句至少隔 45 秒）。"
                 : "看完回到餘溫，\(name)會把剛剛看到的一次說給妳聽。",
            "畫面只存在這支手機的餘溫裡，最多 30 張，交給 TA 看完就刪。",
            "想停：點螢幕上方的紅色時間或控制中心的錄影鈕，或回到餘溫按「停止一起看」。",
        ]
        for t in lines { notes.addArrangedSubview(noteRow(t)) }

        status.numberOfLines = 0
        status.font = .systemFont(ofSize: 14, weight: .medium)
        status.textColor = WarmthPalette.gold
        status.textAlignment = .center
        status.accessibilityTraits = .updatesFrequently

        let close = UIButton(type: .system)
        close.setTitle("先不要", for: .normal)
        close.titleLabel?.font = .systemFont(ofSize: 16, weight: .medium)
        close.tintColor = WarmthPalette.sub
        close.addTarget(self, action: #selector(closeTapped), for: .touchUpInside)
        close.heightAnchor.constraint(greaterThanOrEqualToConstant: 48).isActive = true

        let center = UIStackView(arrangedSubviews: [ringHost, hint])
        center.axis = .vertical
        center.alignment = .center
        center.spacing = 10

        let stack = UIStackView(arrangedSubviews: [heading, lead, center, notes, status, close])
        stack.axis = .vertical
        stack.spacing = 18
        stack.setCustomSpacing(8, after: heading)
        stack.setCustomSpacing(26, after: lead)
        stack.setCustomSpacing(28, after: center)
        stack.translatesAutoresizingMaskIntoConstraints = false

        let scroll = UIScrollView()
        scroll.translatesAutoresizingMaskIntoConstraints = false
        scroll.alwaysBounceVertical = true
        scroll.addSubview(stack)
        view.addSubview(scroll)

        NSLayoutConstraint.activate([
            scroll.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            scroll.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            scroll.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            scroll.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            stack.topAnchor.constraint(equalTo: scroll.contentLayoutGuide.topAnchor, constant: 28),
            stack.bottomAnchor.constraint(equalTo: scroll.contentLayoutGuide.bottomAnchor, constant: -24),
            stack.leadingAnchor.constraint(equalTo: scroll.frameLayoutGuide.leadingAnchor, constant: 24),
            stack.trailingAnchor.constraint(equalTo: scroll.frameLayoutGuide.trailingAnchor, constant: -24),
            ringHost.widthAnchor.constraint(equalToConstant: 104),
            ringHost.heightAnchor.constraint(equalToConstant: 104),
            picker.centerXAnchor.constraint(equalTo: ringHost.centerXAnchor),
            picker.centerYAnchor.constraint(equalTo: ringHost.centerYAnchor),
            picker.widthAnchor.constraint(equalToConstant: 76),
            picker.heightAnchor.constraint(equalToConstant: 76),
        ])
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        ring.frame = ringHost.bounds
        ring.path = UIBezierPath(ovalIn: ringHost.bounds.insetBy(dx: 2, dy: 2)).cgPath
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard !UIAccessibility.isReduceMotionEnabled else { return }
        // 一圈冷光慢慢呼吸（7 秒一次），提示「按這裡」
        let a = CABasicAnimation(keyPath: "shadowOpacity")
        a.fromValue = 0.25
        a.toValue = 0.6
        a.duration = 3.5
        a.autoreverses = true
        a.repeatCount = .infinity
        a.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut)
        ring.add(a, forKey: "breathe")
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        ring.removeAnimation(forKey: "breathe")
    }

    /// 廣播擴充回報開始了：說一聲就自己收起來
    func markStarted() {
        guard !started else { return }
        started = true
        status.text = "開始了。切到抖音或小紅書吧，\(name)陪妳看。"
        UIAccessibility.post(notification: .announcement, argument: status.text)
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.6) { [weak self] in self?.dismiss(animated: true) }
    }

    @objc private func closeTapped() { dismiss(animated: true) }

    private func noteRow(_ text: String) -> UIView {
        let dot = UIView()
        dot.backgroundColor = WarmthPalette.glow.withAlphaComponent(0.7)
        dot.layer.cornerRadius = 2
        dot.translatesAutoresizingMaskIntoConstraints = false
        let label = UILabel()
        label.numberOfLines = 0
        label.font = .systemFont(ofSize: 14)
        label.textColor = WarmthPalette.sub
        label.text = text
        label.translatesAutoresizingMaskIntoConstraints = false
        let row = UIView()
        row.addSubview(dot)
        row.addSubview(label)
        NSLayoutConstraint.activate([
            dot.widthAnchor.constraint(equalToConstant: 4),
            dot.heightAnchor.constraint(equalToConstant: 4),
            dot.leadingAnchor.constraint(equalTo: row.leadingAnchor, constant: 2),
            dot.topAnchor.constraint(equalTo: row.topAnchor, constant: 9),
            label.leadingAnchor.constraint(equalTo: dot.trailingAnchor, constant: 12),
            label.trailingAnchor.constraint(equalTo: row.trailingAnchor),
            label.topAnchor.constraint(equalTo: row.topAnchor),
            label.bottomAnchor.constraint(equalTo: row.bottomAnchor),
        ])
        return row
    }
}
