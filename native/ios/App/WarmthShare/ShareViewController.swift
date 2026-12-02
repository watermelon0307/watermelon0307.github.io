// 分享擴充「給 TA 看」：在抖音、小紅書、相簿、Safari 按分享 → 餘溫，把連結、圖片（最多 4 張）、文字交給 TA。
// 擴充不能直接打開餘溫：東西先放進 App Group 的收件匣，跳一則本機通知「交給沈硯了」，她點了（或下次打開餘溫）TA 就接著聊。
// 不讀別的東西、不上傳：只在這支手機裡交給餘溫。

import UIKit
import UniformTypeIdentifiers
import UserNotifications

private enum Palette {
    static let bg = UIColor(red: 9 / 255, green: 14 / 255, blue: 25 / 255, alpha: 1)
    static let card = UIColor(red: 19 / 255, green: 27 / 255, blue: 43 / 255, alpha: 1)
    static let ink = UIColor(red: 232 / 255, green: 237 / 255, blue: 246 / 255, alpha: 1)
    static let sub = UIColor(red: 154 / 255, green: 170 / 255, blue: 195 / 255, alpha: 1)
    static let glow = UIColor(red: 174 / 255, green: 200 / 255, blue: 245 / 255, alpha: 1)
    static let gold = UIColor(red: 205 / 255, green: 181 / 255, blue: 138 / 255, alpha: 1)
    static let line = UIColor(red: 174 / 255, green: 200 / 255, blue: 245 / 255, alpha: 0.18)
    static let button = UIColor(red: 186 / 255, green: 208 / 255, blue: 247 / 255, alpha: 1)
    static let buttonInk = UIColor(red: 8 / 255, green: 18 / 255, blue: 42 / 255, alpha: 1)

    static func serif(_ size: CGFloat, _ weight: UIFont.Weight) -> UIFont {
        let base = UIFont.systemFont(ofSize: size, weight: weight)
        if let d = base.fontDescriptor.withDesign(.serif) { return UIFont(descriptor: d, size: size) }
        return base
    }
}

/// 從分享選單拿到的一樣東西
private struct Shared {
    var kind: String          // image｜url｜text
    var image: (data: Data, w: Int, h: Int)?
    var url: String?
    var text: String?
}

final class ShareViewController: UIViewController {
    private var items: [Shared] = []
    private var characters: [CharacterRef] = []
    private var chosen: String?
    private let store = WarmthStore.shared()

    private let preview = UIStackView()
    private let summary = UILabel()
    private let note = UITextField()
    private let send = UIButton(type: .system)
    private let chips = UIStackView()
    private let status = UILabel()
    private var chipButtons: [UIButton] = []

    override func viewDidLoad() {
        super.viewDidLoad()
        overrideUserInterfaceStyle = .dark
        view.backgroundColor = Palette.bg
        characters = store?.read([CharacterRef].self, "characters.json") ?? []
        chosen = store?.read(String.self, "share-last.json") ?? characters.first?.id
        if let c = chosen, !characters.contains(where: { $0.id == c }) { chosen = characters.first?.id }
        buildUI()
        load()
    }

    // MARK: 畫面

    private func buildUI() {
        let cancel = UIButton(type: .system)
        cancel.setTitle("取消", for: .normal)
        cancel.titleLabel?.font = .systemFont(ofSize: 16)
        cancel.tintColor = Palette.sub
        cancel.addTarget(self, action: #selector(cancelTapped), for: .touchUpInside)
        cancel.heightAnchor.constraint(greaterThanOrEqualToConstant: 44).isActive = true

        let heading = UILabel()
        heading.text = "給 TA 看"
        heading.font = Palette.serif(20, .semibold)
        heading.textColor = Palette.ink
        heading.accessibilityTraits = .header

        let top = UIStackView(arrangedSubviews: [heading, UIView(), cancel])
        top.alignment = .center

        preview.axis = .horizontal
        preview.spacing = 8
        preview.distribution = .fillEqually
        preview.heightAnchor.constraint(equalToConstant: 92).isActive = true
        preview.isHidden = true

        summary.numberOfLines = 4
        summary.font = .systemFont(ofSize: 14)
        summary.textColor = Palette.sub
        summary.text = "讀取中…"

        let card = UIStackView(arrangedSubviews: [preview, summary])
        card.axis = .vertical
        card.spacing = 10
        card.isLayoutMarginsRelativeArrangement = true
        card.layoutMargins = UIEdgeInsets(top: 14, left: 14, bottom: 14, right: 14)
        card.backgroundColor = Palette.card
        card.layer.cornerRadius = 20
        card.layer.borderWidth = 1
        card.layer.borderColor = Palette.line.cgColor

        chips.axis = .horizontal
        chips.spacing = 8
        let chipScroll = UIScrollView()
        chipScroll.showsHorizontalScrollIndicator = false
        chipScroll.translatesAutoresizingMaskIntoConstraints = false
        chips.translatesAutoresizingMaskIntoConstraints = false
        chipScroll.addSubview(chips)
        NSLayoutConstraint.activate([
            chips.topAnchor.constraint(equalTo: chipScroll.contentLayoutGuide.topAnchor),
            chips.bottomAnchor.constraint(equalTo: chipScroll.contentLayoutGuide.bottomAnchor),
            chips.leadingAnchor.constraint(equalTo: chipScroll.contentLayoutGuide.leadingAnchor),
            chips.trailingAnchor.constraint(equalTo: chipScroll.contentLayoutGuide.trailingAnchor),
            chips.heightAnchor.constraint(equalTo: chipScroll.frameLayoutGuide.heightAnchor),
            chipScroll.heightAnchor.constraint(equalToConstant: 44),
        ])
        for c in characters.prefix(20) {
            let b = UIButton(type: .system)
            b.setTitle(c.name, for: .normal)
            b.titleLabel?.font = .systemFont(ofSize: 15, weight: .medium)
            b.contentEdgeInsets = UIEdgeInsets(top: 0, left: 16, bottom: 0, right: 16)
            b.layer.cornerRadius = 22
            b.layer.borderWidth = 1
            b.accessibilityIdentifier = c.id
            b.addTarget(self, action: #selector(chipTapped(_:)), for: .touchUpInside)
            b.heightAnchor.constraint(equalToConstant: 44).isActive = true
            chips.addArrangedSubview(b)
            chipButtons.append(b)
        }
        paintChips()
        let who = UILabel()
        who.text = "交給誰"
        who.font = .systemFont(ofSize: 13, weight: .medium)
        who.textColor = Palette.sub
        let whoBlock = UIStackView(arrangedSubviews: [who, chipScroll])
        whoBlock.axis = .vertical
        whoBlock.spacing = 8
        whoBlock.isHidden = characters.isEmpty

        note.placeholder = "想跟 TA 說的話（可以不寫）"
        note.attributedPlaceholder = NSAttributedString(string: "想跟 TA 說的話（可以不寫）", attributes: [.foregroundColor: Palette.sub.withAlphaComponent(0.8)])
        note.font = .systemFont(ofSize: 16)
        note.textColor = Palette.ink
        note.tintColor = Palette.glow
        note.backgroundColor = Palette.card
        note.layer.cornerRadius = 14
        note.layer.borderWidth = 1
        note.layer.borderColor = Palette.line.cgColor
        note.leftView = UIView(frame: CGRect(x: 0, y: 0, width: 14, height: 1))
        note.leftViewMode = .always
        note.returnKeyType = .send
        note.addTarget(self, action: #selector(sendTapped), for: .editingDidEndOnExit)
        note.heightAnchor.constraint(equalToConstant: 48).isActive = true

        send.setTitle("交給 TA", for: .normal)
        send.titleLabel?.font = .systemFont(ofSize: 17, weight: .semibold)
        send.backgroundColor = Palette.button
        send.setTitleColor(Palette.buttonInk, for: .normal)
        send.setTitleColor(Palette.buttonInk.withAlphaComponent(0.4), for: .disabled)
        send.layer.cornerRadius = 26
        send.heightAnchor.constraint(equalToConstant: 52).isActive = true
        send.isEnabled = false
        send.addTarget(self, action: #selector(sendTapped), for: .touchUpInside)

        status.numberOfLines = 0
        status.font = .systemFont(ofSize: 13)
        status.textColor = Palette.gold
        status.textAlignment = .center
        status.isHidden = true

        let privacy = UILabel()
        privacy.numberOfLines = 0
        privacy.font = .systemFont(ofSize: 12)
        privacy.textColor = Palette.sub
        privacy.text = "只交給這支手機裡的餘溫；圖片會在餘溫裡先給妳看預覽、塗黑卡號和驗證碼，妳按傳送 TA 才看。"

        let stack = UIStackView(arrangedSubviews: [top, card, whoBlock, note, send, status, privacy])
        stack.axis = .vertical
        stack.spacing = 16
        stack.setCustomSpacing(10, after: top)
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 12),
            stack.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor, constant: 20),
            stack.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor, constant: -20),
            stack.bottomAnchor.constraint(lessThanOrEqualTo: view.keyboardLayoutGuide.topAnchor, constant: -12),
        ])
        if store == nil {
            showProblem("這次安裝沒有開 App Group，分享進不了餘溫。用 SideStore／AltStore 重新安裝時要保留 App Group。")
        }
    }

    private func paintChips() {
        for b in chipButtons {
            let on = b.accessibilityIdentifier == chosen
            b.backgroundColor = on ? Palette.glow.withAlphaComponent(0.16) : .clear
            b.layer.borderColor = (on ? Palette.glow : Palette.line).cgColor
            b.tintColor = on ? Palette.ink : Palette.sub
            b.accessibilityTraits = on ? [.button, .selected] : .button
        }
    }

    @objc private func chipTapped(_ b: UIButton) {
        chosen = b.accessibilityIdentifier
        paintChips()
    }

    private func showProblem(_ text: String) {
        status.text = text
        status.isHidden = false
        send.isEnabled = false
    }

    // MARK: 讀分享進來的東西

    private func load() {
        let providers = (extensionContext?.inputItems as? [NSExtensionItem] ?? []).flatMap { $0.attachments ?? [] }
        let group = DispatchGroup()
        let lock = NSLock()
        var images: [(Int, (data: Data, w: Int, h: Int))] = []
        var urls: [String] = []
        var texts: [String] = []
        let imageType = UTType.image.identifier
        let urlType = UTType.url.identifier
        let textType = UTType.plainText.identifier

        for (i, p) in providers.enumerated() {
            if p.hasItemConformingToTypeIdentifier(imageType) {
                if images.count >= 4 { continue }
                group.enter()
                p.loadFileRepresentation(forTypeIdentifier: imageType) { url, _ in
                    var out = url.flatMap { ImageKit.jpeg(fromFile: $0, maxSide: 1280, quality: 0.8) }
                    if out != nil {
                        lock.lock(); images.append((i, out!)); lock.unlock()
                        group.leave()
                        return
                    }
                    // 截圖編輯器分享出來的有時候不是檔案：改拿資料
                    p.loadDataRepresentation(forTypeIdentifier: imageType) { data, _ in
                        out = data.flatMap { ImageKit.jpeg(from: $0, maxSide: 1280, quality: 0.8) }
                        if let o = out { lock.lock(); images.append((i, o)); lock.unlock() }
                        group.leave()
                    }
                }
            } else if p.hasItemConformingToTypeIdentifier(urlType) {
                group.enter()
                p.loadItem(forTypeIdentifier: urlType, options: nil) { item, _ in
                    if let u = item as? URL, !u.isFileURL { lock.lock(); urls.append(u.absoluteString); lock.unlock() }
                    else if let s = item as? String { lock.lock(); urls.append(s); lock.unlock() }
                    group.leave()
                }
            } else if p.hasItemConformingToTypeIdentifier(textType) {
                group.enter()
                p.loadItem(forTypeIdentifier: textType, options: nil) { item, _ in
                    if let s = item as? String { lock.lock(); texts.append(s); lock.unlock() }
                    else if let d = item as? Data, let s = String(data: d, encoding: .utf8) { lock.lock(); texts.append(s); lock.unlock() }
                    group.leave()
                }
            }
        }

        group.notify(queue: .main) { [weak self] in
            guard let self = self else { return }
            var list: [Shared] = images.sorted { $0.0 < $1.0 }.prefix(4).map { Shared(kind: "image", image: $0.1, url: nil, text: nil) }
            let text = texts.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
            // 抖音、小紅書的分享多半是「一段文案＋短網址」：抓出網址，文案一起留著（TA 才知道標題、作者）
            var link = urls.first
            if link == nil, let found = ShareViewController.firstURL(in: text) { link = found }
            if let l = link {
                list.append(Shared(kind: "url", image: nil, url: l, text: text.isEmpty ? nil : warmthClip(text, 2000)))
            } else if !text.isEmpty {
                list.append(Shared(kind: "text", image: nil, url: nil, text: warmthClip(text, 4000)))
            }
            self.items = list
            self.render()
        }
    }

    static func firstURL(in text: String) -> String? {
        guard !text.isEmpty, let det = try? NSDataDetector(types: NSTextCheckingResult.CheckingType.link.rawValue) else { return nil }
        let r = det.firstMatch(in: text, options: [], range: NSRange(text.startIndex..., in: text))
        return r?.url?.absoluteString
    }

    private func render() {
        preview.arrangedSubviews.forEach { $0.removeFromSuperview() }
        let pics = items.compactMap { $0.image }
        for p in pics {
            let iv = UIImageView(image: UIImage(data: p.data))
            iv.contentMode = .scaleAspectFill
            iv.clipsToBounds = true
            iv.layer.cornerRadius = 12
            iv.isAccessibilityElement = true
            iv.accessibilityLabel = "要交給 TA 的圖片"
            preview.addArrangedSubview(iv)
        }
        if !pics.isEmpty && pics.count < 4 {
            for _ in pics.count..<4 { preview.addArrangedSubview(UIView()) }
        }
        preview.isHidden = pics.isEmpty
        var parts: [String] = []
        if !pics.isEmpty { parts.append("\(pics.count) 張圖片") }
        if let u = items.first(where: { $0.kind == "url" }) { parts.append(warmthClip(u.text ?? u.url ?? "", 120)) }
        if let t = items.first(where: { $0.kind == "text" }) { parts.append(warmthClip(t.text ?? "", 160)) }
        summary.text = parts.isEmpty ? "這裡沒有餘溫看得懂的東西（圖片、連結或文字）" : parts.joined(separator: "\n")
        send.isEnabled = !items.isEmpty && store != nil
    }

    // MARK: 送出

    @objc private func sendTapped() {
        guard send.isEnabled, let store = store else { return }
        send.isEnabled = false
        let say = (note.text ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let inbox = InboxStore(store)
        let now = warmthNowMs()
        do {
            for (i, it) in items.enumerated() {
                var text = it.text
                if i == 0 && !say.isEmpty { text = text.map { say + "\n" + $0 } ?? say }
                try inbox.add(InboxItem(id: InboxStore.newID(now: now + Int64(i)), kind: it.kind, text: text, url: it.url, imageFile: nil,
                                        w: it.image?.w, h: it.image?.h, from: "share-extension", at: now + Int64(i),
                                        characterId: chosen, app: ShareViewController.appOf(it.url)), image: it.image?.data)
            }
        } catch {
            showProblem("沒有放進去，可能是手機空間不夠。再試一次？")
            send.isEnabled = true
            return
        }
        if let c = chosen { store.write(c, "share-last.json") }
        let who = characters.first(where: { $0.id == chosen })?.name ?? "TA"
        let hasPic = items.contains { $0.image != nil }
        Notifier.post(id: "yw-share-\(now)", title: "交給\(who)了", body: hasPic ? "點這裡回餘溫，看過預覽再傳給\(who)" : "點這裡回餘溫，\(who)會接著跟妳聊", url: LinkMath.make("share"), kind: "share")
        status.text = "交給\(who)了"
        status.isHidden = false
        UIAccessibility.post(notification: .announcement, argument: status.text)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { [weak self] in
            self?.extensionContext?.completeRequest(returningItems: nil, completionHandler: nil)
        }
    }

    @objc private func cancelTapped() {
        extensionContext?.cancelRequest(withError: NSError(domain: "io.github.watermelon0307.warmth.share", code: 0, userInfo: [NSLocalizedDescriptionKey: "沒有分享"]))
    }

    /// 從網址認出是哪個 App 分享來的（給 TA 一點背景）
    static func appOf(_ url: String?) -> String? {
        guard let u = url, let host = URL(string: u)?.host?.lowercased() else { return nil }
        if host.contains("douyin") || host.contains("iesdouyin") { return "douyin" }
        if host.contains("xiaohongshu") || host.contains("xhslink") { return "xhs" }
        if host.contains("bilibili") || host == "b23.tv" { return "bilibili" }
        if host.contains("youtube") || host == "youtu.be" { return "youtube" }
        if host.contains("tiktok") { return "tiktok" }
        if host.contains("instagram") { return "instagram" }
        if host.contains("threads") { return "threads" }
        if host.contains("weibo") { return "weibo" }
        return nil
    }
}
