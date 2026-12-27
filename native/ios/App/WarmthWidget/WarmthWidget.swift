// 桌面小工具「TA 的最後一句」：TA 的頭像、名字、最近一句話（或心情），點一下回到和 TA 的聊天。
// 資料是頁面寫進 App Group 的 widget.json（頁面決定要不要放那句話；沒放就只寫「傳了一則訊息」）。
// 小、中、鎖定畫面（長方形）三種大小。深藍黑底、霧銀細線、一點冷光，跟餘溫一樣。

import WidgetKit
import SwiftUI
import UIKit

private enum Tone {
    static let ink = Color(red: 232 / 255, green: 237 / 255, blue: 246 / 255)
    static let sub = Color(red: 154 / 255, green: 170 / 255, blue: 195 / 255)
    static let glow = Color(red: 174 / 255, green: 200 / 255, blue: 245 / 255)
    static let gold = Color(red: 205 / 255, green: 181 / 255, blue: 138 / 255)
    static let top = Color(red: 20 / 255, green: 30 / 255, blue: 54 / 255)
    static let bottom = Color(red: 9 / 255, green: 14 / 255, blue: 25 / 255)
}

struct WarmthEntry: TimelineEntry {
    let date: Date
    let snap: WidgetSnapshot?
    let avatar: UIImage?
}

struct WarmthProvider: TimelineProvider {
    func placeholder(in context: Context) -> WarmthEntry {
        WarmthEntry(date: Date(), snap: WidgetSnapshot(characterId: "", name: "沈硯", line: "今天也辛苦了，早點睡。", mood: "", at: warmthNowMs(), avatarFile: nil), avatar: nil)
    }

    func getSnapshot(in context: Context, completion: @escaping (WarmthEntry) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : load())
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<WarmthEntry>) -> Void) {
        // 頁面更新時會叫 WidgetKit 重畫；這裡只是每半小時把「幾小時前」更新一下
        completion(Timeline(entries: [load()], policy: .after(Date().addingTimeInterval(1800))))
    }

    private func load() -> WarmthEntry {
        let store = WarmthStore.shared()
        let snap = store?.read(WidgetSnapshot.self, "widget.json")
        var img: UIImage?
        if let f = snap?.avatarFile, let s = store, let d = try? Data(contentsOf: s.url(f)) { img = UIImage(data: d) }
        return WarmthEntry(date: Date(), snap: snap, avatar: img)
    }
}

private struct Avatar: View {
    let image: UIImage?
    let name: String
    let size: CGFloat

    var body: some View {
        ZStack {
            Circle().fill(LinearGradient(colors: [Color(red: 0.17, green: 0.23, blue: 0.38), Color(red: 0.07, green: 0.1, blue: 0.18)],
                                         startPoint: .topLeading, endPoint: .bottomTrailing))
            if let img = image {
                Image(uiImage: img).resizable().scaledToFill()
            } else {
                Text(String(name.prefix(1)))
                    .font(.system(size: size * 0.42, weight: .regular, design: .serif))
                    .foregroundColor(Tone.ink)
            }
        }
        .frame(width: size, height: size)
        .clipShape(Circle())
        .overlay(Circle().stroke(Tone.glow.opacity(0.45), lineWidth: 1))
        .accessibilityHidden(true)
    }
}

struct WarmthWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: WarmthEntry

    private var name: String { entry.snap?.name ?? "餘溫" }

    private var words: String {
        guard let s = entry.snap else { return "打開餘溫，TA 的話會出現在這裡" }
        if !s.line.isEmpty { return s.line }
        if !s.mood.isEmpty { return s.mood }
        return "傳了一則訊息"
    }

    /// 鎖定畫面那一格一律不帶 TA 說的話（不用解鎖就看得到）
    private var lockWords: String { entry.snap == nil ? "打開餘溫" : "傳了一則訊息" }

    private var ago: String {
        guard let at = entry.snap?.at, at > 0 else { return "" }
        let f = RelativeDateTimeFormatter()
        f.locale = Locale(identifier: "zh_TW")
        f.unitsStyle = .short
        return f.localizedString(for: Date(timeIntervalSince1970: Double(at) / 1000), relativeTo: entry.date)
    }

    private var link: URL? {
        guard let id = entry.snap?.characterId, !id.isEmpty else { return URL(string: LinkMath.make("chat")) }
        return URL(string: LinkMath.make("chat", [("character", id)]))
    }

    var body: some View {
        content
            .widgetURL(link)
            .warmthBackground(family)
    }

    @ViewBuilder private var content: some View {
        switch family {
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 2) {
                Text(name).font(.system(size: 14, weight: .semibold, design: .serif)).lineLimit(1)
                Text(lockWords).font(.system(size: 13)).lineLimit(2)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        case .systemMedium:
            HStack(alignment: .top, spacing: 14) {
                Avatar(image: entry.avatar, name: name, size: 54)
                VStack(alignment: .leading, spacing: 6) {
                    HStack(alignment: .firstTextBaseline) {
                        Text(name).font(.system(size: 17, weight: .semibold, design: .serif)).foregroundColor(Tone.ink).lineLimit(1)
                        Spacer(minLength: 6)
                        Text(ago).font(.system(size: 11)).foregroundColor(Tone.sub).lineLimit(1)
                    }
                    Text(words).font(.system(size: 15)).foregroundColor(Tone.ink.opacity(0.92)).lineLimit(3).privacySensitive()
                    Spacer(minLength: 0)
                }
            }
        default:
            VStack(alignment: .leading, spacing: 8) {
                HStack(spacing: 8) {
                    Avatar(image: entry.avatar, name: name, size: 34)
                    Text(name).font(.system(size: 15, weight: .semibold, design: .serif)).foregroundColor(Tone.ink).lineLimit(1)
                }
                Text(words).font(.system(size: 13.5)).foregroundColor(Tone.ink.opacity(0.92)).lineLimit(4).privacySensitive()
                Spacer(minLength: 0)
                Text(ago).font(.system(size: 10.5)).foregroundColor(Tone.sub).lineLimit(1)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

private extension View {
    /// iOS 17 起小工具要用 containerBackground；更早的系統自己留邊、自己畫底
    @ViewBuilder
    func warmthBackground(_ family: WidgetFamily) -> some View {
        if family == .accessoryRectangular {
            if #available(iOS 17.0, *) {
                self.containerBackground(for: .widget) { Color.clear }
            } else {
                self
            }
        } else {
            if #available(iOS 17.0, *) {
                self.containerBackground(for: .widget) { WarmthBackdrop() }
            } else {
                self.padding(14).background(WarmthBackdrop())
            }
        }
    }
}

/// 深藍黑漸層＋右上角一點冷光＋一圈細線
private struct WarmthBackdrop: View {
    var body: some View {
        ZStack {
            LinearGradient(colors: [Tone.top, Tone.bottom], startPoint: .top, endPoint: .bottom)
            RadialGradient(colors: [Tone.glow.opacity(0.22), .clear], center: .topTrailing, startRadius: 4, endRadius: 140)
            RadialGradient(colors: [Tone.gold.opacity(0.08), .clear], center: .bottomLeading, startRadius: 4, endRadius: 120)
        }
    }
}

struct WarmthWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "WarmthLastWord", provider: WarmthProvider()) { entry in
            WarmthWidgetView(entry: entry)
        }
        .configurationDisplayName("TA 的最後一句")
        .description("TA 最近跟妳說的話或心情；點一下回到聊天。")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    }
}

// 鎖定畫面不讀取摘要。主畫面預設也只放捷徑，當日數字必須在 App 內手動分享。
struct MoneyEntry: TimelineEntry {
    let date: Date
    let snapshot: MoneySnapshot?
}
struct MoneyProvider: TimelineProvider {
    func placeholder(in context: Context) -> MoneyEntry {
        MoneyEntry(date: Date(), snapshot: nil)
    }

    private func entry(_ context: Context) -> MoneyEntry {
        let now = Date()
        guard context.family != .accessoryRectangular, !context.isPreview,
              let store = WarmthStore.shared(),
              let record = store.read(MoneySnapshot.self, MoneySnapshot.file),
              record.valid(at: Int64(now.timeIntervalSince1970 * 1000)) else {
            return MoneyEntry(date: now, snapshot: nil)
        }
        return MoneyEntry(date: now, snapshot: record)
    }

    func getSnapshot(in context: Context, completion: @escaping (MoneyEntry) -> Void) {
        completion(entry(context))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<MoneyEntry>) -> Void) {
        let first = entry(context)
        var entries = [first]
        if let snap = first.snapshot {
            entries.append(MoneyEntry(date: Date(timeIntervalSince1970: Double(snap.expires) / 1000), snapshot: nil))
        }
        completion(Timeline(entries: entries, policy: .never))
    }
}

struct MoneyWidgetView: View {
    @Environment(\.widgetFamily) private var family
    @Environment(\.colorScheme) private var scheme
    let entry: MoneyEntry
    private var ink: Color { scheme == .dark ? Color(red: 0.88,green: 0.97,blue: 0.91) : Color(red: 0.06,green: 0.28,blue: 0.22) }
    private var mint: Color { scheme == .dark ? Color(red: 0.075,green: 0.19,blue: 0.16) : Color(red: 0.88,green: 0.96,blue: 0.91) }
    private var paper: Color { scheme == .dark ? Color(red: 0.11,green: 0.12,blue: 0.12) : Color(red: 1,green: 0.99,blue: 0.95) }
    private var fill: LinearGradient { LinearGradient(colors: [paper, mint], startPoint: .topLeading, endPoint: .bottomTrailing) }
    private var add: URL? { URL(string: LinkMath.make("wallet", [("view","add")])) }

    private func money(_ value: Double, _ code: String) -> String {
        let f = NumberFormatter()
        f.locale = Locale(identifier: "zh_TW")
        f.numberStyle = .currency
        f.currencyCode = code
        f.currencySymbol = code == "TWD" ? "NT$ " : code + " "
        f.minimumFractionDigits = 0
        f.maximumFractionDigits = 4
        return f.string(from: NSNumber(value: value)) ?? "—"
    }

    @ViewBuilder
    private func shortcut(_ view: String, _ label: String, _ symbol: String) -> some View {
        if let url = URL(string: LinkMath.make("wallet", [("view", view)])) {
            Link(destination: url) {
                Label(label, systemImage: symbol)
                    .font(.caption.bold()).padding(.vertical, 8).padding(.horizontal, 6)
                    .frame(maxWidth: .infinity).background(ink.opacity(0.08), in: Capsule())
            }
        }
    }

    private var card: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Label("起司錢包", systemImage: "wallet.pass").font(.subheadline.bold())
                Spacer()
                if let snapshot = entry.snapshot {
                    Text(Date(timeIntervalSince1970: Double(snapshot.madeAt) / 1000), style: .time)
                        .font(.caption2).opacity(0.73).privacySensitive()
                }
            }
            Spacer(minLength: 0)
            if let snap = entry.snapshot {
                HStack(alignment: .top, spacing: 14) {
                    VStack(alignment: .leading, spacing: 1) {
                        Text("今日支出").font(.caption)
                        Text(money(snap.spending, snap.currency)).font(.title3.bold())
                        if let available = snap.available {
                            Text("預算餘額 " + money(available, snap.currency)).font(.caption2)
                        }
                    }
                    if family == .systemMedium {
                        Spacer(minLength: 0)
                        VStack(alignment: .leading, spacing: 3) {
                            if let progress = snap.progress {
                                Text("存錢罐 " + progress.formatted(.percent.precision(.fractionLength(0...1))))
                                ProgressView(value: progress).tint(ink).frame(maxWidth: 120)
                            }
                            if let amount = snap.renewal {
                                Text("下次訂閱 " + money(amount, snap.currency))
                            }
                        }.font(.caption)
                    }
                }.monospacedDigit().privacySensitive()
            } else {
                Text("CHIZHI MONEY").font(.caption2.bold()).tracking(1.1).opacity(0.7)
                Text("記下今天的收支").font(.headline)
            }
            Spacer(minLength: 0)
            if family == .systemMedium {
                HStack(spacing: 6) {
                    shortcut("add", "記一筆", "plus")
                    shortcut("bills", "帳單", "list.bullet")
                    shortcut("budget", "預算", "chart.pie")
                }
            } else {
                Label("記一筆", systemImage: "plus.circle.fill").font(.subheadline.bold())
            }
        }
        .foregroundColor(ink)
        .minimumScaleFactor(0.63).lineLimit(1)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .widgetURL(add)
    }

    @ViewBuilder
    var body: some View {
        if family == .accessoryRectangular {
            VStack(alignment: .leading) {
                Label("起司錢包", systemImage: "wallet.pass").font(.headline)
                Text("＋ 快速記帳").font(.caption)
            }.widgetURL(add).warmthBackground(family)
        } else if #available(iOS 17.0, *) {
            card.containerBackground(for: .widget) { fill }
        } else {
            card.padding(12).background(fill)
        }
    }
}

struct MoneyWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: MoneySnapshot.kind, provider: MoneyProvider()) { entry in
            MoneyWidgetView(entry: entry)
        }
        .configurationDisplayName("起司錢包")
        .description("快速記帳、查看帳單與預算。鎖定畫面只放捷徑。")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    }
}

@main
struct WarmthWidgetBundle: WidgetBundle {
    var body: some Widget {
        WarmthWidget()
        MoneyWidget()
    }
}
