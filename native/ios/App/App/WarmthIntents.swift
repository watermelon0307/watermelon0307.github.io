// 「捷徑」App 裡的餘溫動作（App Intents，iOS 16 起；寫在主程式裡，不佔擴充名額）：
//   問 TA 一句話          打開餘溫，把這句話交給 TA（可以指定角色）
//   把畫面給 TA 看        接在「截圖」後面，把圖交給 TA（不打開餘溫；可以設成背面輕點兩下）
//   打開餘溫的聊天        直接打開和某位角色的聊天
//   開始／取消放下手機計時  給個人自動化「打開抖音時／關閉抖音時」用：直接排、取消這支手機的本機通知，不經過伺服器
//   WARMTH Remote：播放或暫停餘溫的音樂、開關手電筒、幾分鐘後提醒我、加一個行事曆活動（見檔案後段）
// 角色名單由頁面寫進 App Group（characters.json，只有 id 與名字）。

import AppIntents
import Foundation
import UserNotifications
import EventKit

// MARK: - 交給主程式的小郵筒

enum WarmthIntentBox {
    /// 主程式正在前景時，外掛收到這個就馬上把東西交給頁面
    static let queued = Notification.Name("WarmthIntentQueued")

    static func ask(text: String, characterId: String?) throws {
        guard let store = WarmthStore.shared() else { throw WarmthIntentError.noGroup }
        let t = warmthClip(text.trimmingCharacters(in: .whitespacesAndNewlines), 2000)
        guard !t.isEmpty else { throw WarmthIntentError.empty }
        let now = warmthNowMs()
        try InboxStore(store).add(InboxItem(id: InboxStore.newID(now: now), kind: "ask", text: t, url: nil, imageFile: nil, w: nil, h: nil,
                                            from: "intent", at: now, characterId: characterId, app: nil), image: nil)
        LinkQueue(store).push(LinkMath.make("ask", characterId.map { [("character", $0)] } ?? []), now: now)
        NotificationCenter.default.post(name: queued, object: nil)
    }

    static func open(_ url: String) throws {
        guard let store = WarmthStore.shared() else { throw WarmthIntentError.noGroup }
        LinkQueue(store).push(url)
        NotificationCenter.default.post(name: queued, object: nil)
    }
}

enum WarmthIntentError: Error, CustomLocalizedStringResourceConvertible {
    case noGroup, badImage, empty

    var localizedStringResource: LocalizedStringResource {
        switch self {
        case .noGroup: return "這次安裝沒有開 App Group，餘溫收不到；用 SideStore／AltStore 重裝時要保留 App Group"
        case .badImage: return "這張圖讀不出來"
        case .empty: return "沒有要說的話"
        }
    }
}

// MARK: - 角色

struct WarmthCharacter: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "角色"
    static var defaultQuery = WarmthCharacterQuery()

    var id: String
    var name: String

    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
}

struct WarmthCharacterQuery: EntityQuery {
    func entities(for identifiers: [String]) async throws -> [WarmthCharacter] {
        all().filter { identifiers.contains($0.id) }
    }

    func suggestedEntities() async throws -> [WarmthCharacter] { all() }

    private func all() -> [WarmthCharacter] {
        let list = WarmthStore.shared()?.read([CharacterRef].self, "characters.json") ?? []
        return list.map { WarmthCharacter(id: $0.id, name: $0.name) }
    }
}

// MARK: - App（放下手機計時用）

enum WarmthApp: String, AppEnum {
    case douyin, xhs, tiktok, bilibili, youtube, instagram, threads, weibo, kuaishou, x, facebook, other

    static var typeDisplayRepresentation: TypeDisplayRepresentation = "App"
    static var caseDisplayRepresentations: [WarmthApp: DisplayRepresentation] = [
        .douyin: "抖音", .xhs: "小紅書", .tiktok: "TikTok", .bilibili: "嗶哩嗶哩", .youtube: "YouTube",
        .instagram: "Instagram", .threads: "Threads", .weibo: "微博", .kuaishou: "快手", .x: "X",
        .facebook: "Facebook", .other: "其他 App",
    ]

    /// 對到頁面寫的規則（other＝任何 App）
    var ruleKey: String { self == .other ? "any" : rawValue }

    var label: String {
        switch self {
        case .douyin: return "抖音"
        case .xhs: return "小紅書"
        case .tiktok: return "TikTok"
        case .bilibili: return "嗶哩嗶哩"
        case .youtube: return "YouTube"
        case .instagram: return "Instagram"
        case .threads: return "Threads"
        case .weibo: return "微博"
        case .kuaishou: return "快手"
        case .x: return "X"
        case .facebook: return "Facebook"
        case .other: return ""
        }
    }
}

// MARK: - 動作

struct AskTAIntent: AppIntent {
    static var title: LocalizedStringResource = "問 TA 一句話"
    static var description = IntentDescription("打開餘溫，把這句話交給 TA，TA 接著跟妳聊。")
    static var openAppWhenRun: Bool = true

    @Parameter(title: "想說的話")
    var text: String

    @Parameter(title: "給誰")
    var character: WarmthCharacter?

    static var parameterSummary: some ParameterSummary {
        Summary("把\(\.$text)交給\(\.$character)")
    }

    @MainActor
    func perform() async throws -> some IntentResult {
        try WarmthIntentBox.ask(text: text, characterId: character?.id)
        return .result()
    }
}

struct GiveScreenIntent: AppIntent {
    static var title: LocalizedStringResource = "把畫面給 TA 看"
    static var description = IntentDescription("把截圖或任何圖片交給餘溫：下次打開餘溫時先給妳看預覽、塗黑卡號和驗證碼，妳按傳送 TA 才看。可以接在「截圖」後面，再到「設定 → 輔助使用 → 觸控 → 背面輕點」設成點兩下。")

    @Parameter(title: "圖片", supportedTypeIdentifiers: ["public.image"], inputConnectionBehavior: .connectToPreviousIntentResult)
    var image: IntentFile

    @Parameter(title: "給誰")
    var character: WarmthCharacter?

    static var parameterSummary: some ParameterSummary {
        Summary("把\(\.$image)給\(\.$character)看")
    }

    func perform() async throws -> some IntentResult & ProvidesDialog {
        guard let store = WarmthStore.shared() else { throw WarmthIntentError.noGroup }
        guard let jpg = ImageKit.jpeg(from: image.data, maxSide: 1280, quality: 0.8) else { throw WarmthIntentError.badImage }
        let now = warmthNowMs()
        try InboxStore(store).add(InboxItem(id: InboxStore.newID(now: now), kind: "image", text: nil, url: nil, imageFile: nil, w: jpg.w, h: jpg.h,
                                            from: "intent", at: now, characterId: character?.id, app: nil), image: jpg.data)
        let who = character?.name ?? "TA"
        return .result(dialog: IntentDialog(stringLiteral: "收到了：打開餘溫，看過預覽再傳給\(who)"))
    }
}

struct OpenChatIntent: AppIntent {
    static var title: LocalizedStringResource = "打開餘溫的聊天"
    static var description = IntentDescription("直接打開和某位角色的聊天。")
    static var openAppWhenRun: Bool = true

    @Parameter(title: "和誰")
    var character: WarmthCharacter

    static var parameterSummary: some ParameterSummary {
        Summary("打開和\(\.$character)的聊天")
    }

    @MainActor
    func perform() async throws -> some IntentResult {
        try WarmthIntentBox.open(LinkMath.make("chat", [("character", character.id)]))
        return .result()
    }
}

struct StartNudgeIntent: AppIntent {
    static var title: LocalizedStringResource = "開始放下手機計時"
    static var description = IntentDescription("給「捷徑」的個人自動化用：打開抖音時執行，過一段時間 TA 傳通知提醒妳放下手機。關閉抖音時執行「取消放下手機計時」。")

    @Parameter(title: "哪個 App", default: .douyin)
    var app: WarmthApp

    @Parameter(title: "幾分鐘後提醒（0＝照餘溫裡的設定）", default: 0)
    var minutes: Int

    static var parameterSummary: some ParameterSummary {
        Summary("用\(\.$app)過\(\.$minutes)分鐘後提醒")
    }

    func perform() async throws -> some IntentResult & ProvidesDialog {
        let settings = await UNUserNotificationCenter.current().notificationSettings()
        guard settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional else {
            return .result(dialog: "餘溫還不能傳通知：打開餘溫 →「這台手機」→ 允許通知")
        }
        let cfg = WarmthStore.shared()?.read(NudgeConfig.self, "nudge.json")
        let rule = NudgeMath.rule(for: app.ruleKey, in: cfg)
        let mins = NudgeMath.minutes(asked: max(0, min(600, minutes)), rule: rule)
        let c = NudgeMath.content(rule, preview: cfg?.preview ?? false, seed: Int(warmthNowMs() / 1000), appName: app.label)
        let link = LinkMath.make("chat", rule.map { [("character", $0.characterId)] } ?? [])
        Notifier.post(id: NudgeMath.identifier(app: app.ruleKey), title: c.title, body: c.body, url: link, kind: "nudge",
                      after: TimeInterval(mins * 60))
        return .result(dialog: IntentDialog(stringLiteral: "\(mins) 分鐘後提醒妳"))
    }
}

struct StopNudgeIntent: AppIntent {
    static var title: LocalizedStringResource = "取消放下手機計時"
    static var description = IntentDescription("給「捷徑」的個人自動化用：關閉抖音時執行，取消還沒跳出來的提醒。")

    @Parameter(title: "哪個 App", default: .douyin)
    var app: WarmthApp

    static var parameterSummary: some ParameterSummary {
        Summary("取消\(\.$app)的提醒")
    }

    func perform() async throws -> some IntentResult {
        Notifier.cancel([NudgeMath.identifier(app: app.ruleKey)])
        return .result()
    }
}

// MARK: - 不用設定就出現在「捷徑」與 Siri 的動作

// MARK: - WARMTH Remote 的動作（妳自己在「捷徑」裡執行的，所以不用再問一次；一樣記進 WARMTH Remote 的操作紀錄）
//   播放或暫停餘溫的音樂、開關手電筒：打開餘溫，由頁面的 YWPhoneTools 執行（<scheme>://remote?tool=…）
//   幾分鐘後提醒我：直接排一則這支手機的通知，不打開餘溫
//   加一個行事曆活動：打開餘溫（第一次要在前景問行事曆權限），寫進預設行事曆
// 做不到的照實不做：「時鐘」的鬧鐘、系統音量、別的 App 的音樂——那些用「捷徑」內建的動作。

struct RemoteMusicIntent: AppIntent {
    static var title: LocalizedStringResource = "播放或暫停餘溫的音樂"
    static var description = IntentDescription("打開餘溫，把餘溫自己的播放器切換成播放或暫停。控制不了別的 App 的音樂。")
    static var openAppWhenRun: Bool = true

    @MainActor
    func perform() async throws -> some IntentResult {
        try WarmthIntentBox.open(LinkMath.make("remote", [("tool", "media.toggle")]))
        return .result()
    }
}

struct RemoteTorchIntent: AppIntent {
    static var title: LocalizedStringResource = "用餘溫開關手電筒"
    static var description = IntentDescription("打開餘溫，開或關手電筒，並記在 WARMTH Remote 的操作紀錄裡。")
    static var openAppWhenRun: Bool = true

    @Parameter(title: "打開", default: true)
    var on: Bool

    static var parameterSummary: some ParameterSummary {
        Summary("手電筒\(\.$on)")
    }

    @MainActor
    func perform() async throws -> some IntentResult {
        try WarmthIntentBox.open(LinkMath.make("remote", [("tool", "system.flashlight"), ("on", on ? "on" : "off")]))
        return .result()
    }
}

struct RemoteRemindIntent: AppIntent {
    static var title: LocalizedStringResource = "餘溫：幾分鐘後提醒我"
    static var description = IntentDescription("排一則這支手機的通知提醒。這是通知，不是「時鐘」的計時器：靜音或專注模式時可能不會響。")

    @Parameter(title: "幾分鐘後", default: 10)
    var minutes: Int

    @Parameter(title: "提醒什麼", default: "時間到了")
    var label: String

    static var parameterSummary: some ParameterSummary {
        Summary("\(\.$minutes)分鐘後提醒我\(\.$label)")
    }

    func perform() async throws -> some IntentResult & ProvidesDialog {
        let settings = await UNUserNotificationCenter.current().notificationSettings()
        guard settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional else {
            return .result(dialog: "餘溫的通知還沒打開，排不了提醒：到「設定 › 餘溫 › 通知」打開")
        }
        let m = max(1, min(600, minutes))
        let c = UNMutableNotificationContent()
        c.title = "餘溫的提醒"
        c.body = warmthClip(label, 80)
        c.sound = .default
        let req = UNNotificationRequest(identifier: "warmth.remote.timer." + UUID().uuidString, content: c,
                                        trigger: UNTimeIntervalNotificationTrigger(timeInterval: TimeInterval(m * 60), repeats: false))
        try await UNUserNotificationCenter.current().add(req)
        return .result(dialog: IntentDialog(stringLiteral: "\(m) 分鐘後提醒妳"))
    }
}

struct RemoteEventIntent: AppIntent {
    static var title: LocalizedStringResource = "用餘溫加一個行事曆活動"
    static var description = IntentDescription("把一件事寫進這支手機預設的行事曆（第一次會問妳要不要允許）。")
    static var openAppWhenRun: Bool = true

    @Parameter(title: "標題")
    var eventTitle: String

    @Parameter(title: "開始時間")
    var start: Date

    @Parameter(title: "幾分鐘", default: 60)
    var minutes: Int

    static var parameterSummary: some ParameterSummary {
        Summary("在\(\.$start)加入\(\.$eventTitle)，\(\.$minutes)分鐘")
    }

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let store = EKEventStore()
        let granted: Bool
        if #available(iOS 17.0, *) {
            granted = (try? await store.requestWriteOnlyAccessToEvents()) ?? false
        } else {
            granted = (try? await store.requestAccess(to: .event)) ?? false
        }
        guard granted, let cal = store.defaultCalendarForNewEvents else {
            return .result(dialog: "餘溫還不能寫入行事曆：到「設定 › 餘溫 › 行事曆」打開")
        }
        let ev = EKEvent(eventStore: store)
        ev.calendar = cal
        ev.title = warmthClip(eventTitle, 60)
        ev.startDate = start
        ev.endDate = start.addingTimeInterval(TimeInterval(max(5, min(1440, minutes)) * 60))
        try store.save(ev, span: .thisEvent)
        return .result(dialog: IntentDialog(stringLiteral: "加進行事曆了：\(ev.title ?? "")"))
    }
}

struct WalletEntryIntent: AppIntent {
    static var title: LocalizedStringResource = "起司錢包記一筆"
    static var description = IntentDescription("打開支出草稿，填寫並確認後才會加入帳本。")
    static var openAppWhenRun: Bool = true
    static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication

    @MainActor
    func perform() async throws -> some IntentResult {
        try WarmthIntentBox.open(LinkMath.make("wallet", [("view", "add")]))
        return .result()
    }
}

struct WarmthShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: AskTAIntent(), phrases: ["在\(.applicationName)問 TA", "跟\(.applicationName)說一句話"])
        AppShortcut(intent: OpenChatIntent(), phrases: ["打開\(.applicationName)的聊天"])
        AppShortcut(intent: WalletEntryIntent(), phrases: ["用\(.applicationName)記一筆"])
    }
}
