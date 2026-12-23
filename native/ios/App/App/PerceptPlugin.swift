// 原生外掛 WarmthPercept（iPhone／iPad）：感知的採集端。網頁裡的 yw-percept-collect.js 呼叫這裡，
// 收到的東西交給 window.YWPercept（yw-percept.js）判斷要不要把 TA 叫醒。
//
// 這裡只採集、不判斷：要不要叫醒、紙條怎麼寫、TA 要不要開口，全在網頁那一側。
// 只開她在「感知」打開的項目；她關掉一項，這裡就停掉那一項的監聽。
//
// 方法：
//   configure({ sources: [id], places: [{label, lat, lon, r}] })   要採哪些、常去的地方（座標只留在這台手機）
//   requestPermissions({ sources: [id] })                           依項目向系統要權限（健康、位置、動作、相簿、音樂、行事曆、提醒、專注）
//   locate({ check? }) → { lat, lon }｜{ code: denied|error }        自動定位（yw-locate.js）：App 開著時拿一次大概的位置，和感知的開關無關；
//                                                                   check＝true 只回 { state: granted|denied|prompt }，不會跳詢問
//   drain() → { items: [{ source, value, at }] }                     App 在背景時排隊的東西，拿走就清掉
// 事件：percept（App 在前景時直接送；網頁那邊重複收到也沒關係，核心會去重）
//
// 用到的 Apple 框架與每一項怎麼讀：
//   睡眠 sleepAnalysis（昨晚睡著的時間加總）｜心率 heartRate、restingHeartRate｜步數 stepCount 今天累計｜
//   運動 HKWorkout｜生理期 menstrualFlow｜心情 HKStateOfMind（iOS 18）——HealthKit，HKObserverQuery＋背景傳送
//   到了常去的地方 CLCircularRegion 進出｜換了城市 顯著位置變化＋CLGeocoder 反查城市名（只回城市名，座標不出這個檔）
//   在路上 CMMotionActivityManager｜在聽的歌 MPMusicPlayerController.systemMusicPlayer（Apple Music／音樂 App）
//   戴上耳機 AVAudioSession 路由變化｜新照片 PHPhotoLibrary 變化（只數張數：新增、自拍、截圖，不讀照片內容）
//   螢幕共享 UIScreen.isCaptured（錄影、鏡像輸出、共享）｜專注模式 INFocusStatusCenter｜日程、提醒事項 EventKit｜電量 UIDevice
//   在用的 App：iPhone 不讓 App 知道別的 App 在前景，做不到（Android 版用使用時間）。
//   天氣：網頁那邊用 open-meteo（座標四捨五入到約 10 公里）。

import Foundation
import UIKit
import Capacitor
import HealthKit
import CoreLocation
import CoreMotion
import MediaPlayer
import AVFoundation
import Photos
import EventKit
import Intents

@objc(PerceptPlugin)
public class PerceptPlugin: CAPPlugin, CAPBridgedPlugin, CLLocationManagerDelegate, PHPhotoLibraryChangeObserver {
    public let identifier = "PerceptPlugin"
    public let jsName = "WarmthPercept"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "configure", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestPermissions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "drain", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "locate", returnType: CAPPluginReturnPromise),
    ]

    private static let queueKey = "warmth.percept.queue"
    private static let stateKey = "warmth.percept.state"
    private let defaults = UserDefaults.standard
    private let lock = NSLock()

    private var sources = Set<String>()
    private var places: [(label: String, lat: Double, lon: Double, r: Double)] = []

    private let health: HKHealthStore? = HKHealthStore.isHealthDataAvailable() ? HKHealthStore() : nil
    private var healthQueries: [HKQuery] = []
    private lazy var location: CLLocationManager = {
        let m = CLLocationManager()
        m.delegate = self
        m.desiredAccuracy = kCLLocationAccuracyHundredMeters
        return m
    }()
    private lazy var spot = SpotOnce()
    private let geocoder = CLGeocoder()
    private let motion = CMMotionActivityManager()
    private var motionOn = false
    private var musicOn = false
    private var photosOn = false
    private var photoCounts: (all: Int, selfies: Int, shots: Int)? = nil
    private var observersOn = false

    // MARK: - 生命週期

    public override func load() {
        if let saved = defaults.dictionary(forKey: PerceptPlugin.stateKey) {
            sources = Set((saved["sources"] as? [String]) ?? [])
            places = ((saved["places"] as? [[String: Any]]) ?? []).compactMap(PerceptPlugin.place)
        }
        // App 被系統在背景叫醒（顯著位置變化、區域進出）時也要接得上
        DispatchQueue.main.async { self.apply() }
    }

    private static func place(_ d: [String: Any]) -> (label: String, lat: Double, lon: Double, r: Double)? {
        guard let l = d["label"] as? String, let lat = (d["lat"] as? NSNumber)?.doubleValue, let lon = (d["lon"] as? NSNumber)?.doubleValue else { return nil }
        return (l, lat, lon, (d["r"] as? NSNumber)?.doubleValue ?? 200)
    }

    private func isOn(_ id: String) -> Bool { sources.contains(id) }

    // MARK: - 方法

    @objc func configure(_ call: CAPPluginCall) {
        let list = (call.getArray("sources") as? [String]) ?? []
        let ps = ((call.getArray("places") as? [[String: Any]]) ?? []).compactMap(PerceptPlugin.place)
        DispatchQueue.main.async {
            self.sources = Set(list)
            self.places = ps
            self.defaults.set(["sources": list, "places": ps.map { ["label": $0.label, "lat": $0.lat, "lon": $0.lon, "r": $0.r] }], forKey: PerceptPlugin.stateKey)
            self.apply()
            self.snapshot()
            call.resolve(["ok": true, "sources": list])
        }
    }

    /// 走系統的「使用 App 期間」權限，只問一次；內嵌網頁自己的定位會在重開 App 後再問一次。
    /// 座標只交給網頁當場比對城市（四捨五入到約 1 公里），這裡不存。
    @objc func locate(_ call: CAPPluginCall) {
        let check = call.getBool("check") ?? false
        DispatchQueue.main.async {
            if check { call.resolve(["state": self.spot.state]); return }
            self.spot.get { call.resolve($0) }
        }
    }

    @objc func drain(_ call: CAPPluginCall) {
        lock.lock()
        let items = (defaults.array(forKey: PerceptPlugin.queueKey) as? [[String: Any]]) ?? []
        defaults.removeObject(forKey: PerceptPlugin.queueKey)
        lock.unlock()
        call.resolve(["items": items])
    }

    @objc override public func requestPermissions(_ call: CAPPluginCall) {
        let want = Set((call.getArray("sources") as? [String]) ?? [])
        let group = DispatchGroup()
        var denied: [String] = []
        let note = { (s: String) in DispatchQueue.main.async { denied.append(s) } }

        let hk = want.intersection(["sleep", "heart", "steps", "workout", "cycle", "mood"])
        if !hk.isEmpty, let store = health {
            group.enter()
            store.requestAuthorization(toShare: nil, read: readTypes(hk)) { ok, _ in if !ok { note("health") }; group.leave() }
        }
        if !want.intersection(["place", "city"]).isEmpty {
            DispatchQueue.main.async { self.location.requestAlwaysAuthorization() }
        }
        if want.contains("transit"), CMMotionActivityManager.isActivityAvailable() {
            group.enter()
            motion.queryActivityStarting(from: Date().addingTimeInterval(-60), to: Date(), to: .main) { _, _ in group.leave() }
        }
        if want.contains("photos") {
            group.enter()
            PHPhotoLibrary.requestAuthorization(for: .readWrite) { st in if st != .authorized && st != .limited { note("photos") }; group.leave() }
        }
        if want.contains("music") {
            group.enter()
            MPMediaLibrary.requestAuthorization { st in if st != .authorized { note("music") }; group.leave() }
        }
        let ek = EKEventStore()
        if want.contains("calendar") {
            group.enter()
            if #available(iOS 17.0, *) {
                ek.requestFullAccessToEvents { ok, _ in if !ok { note("calendar") }; group.leave() }
            } else {
                ek.requestAccess(to: .event) { ok, _ in if !ok { note("calendar") }; group.leave() }
            }
        }
        if want.contains("reminders") {
            group.enter()
            if #available(iOS 17.0, *) {
                ek.requestFullAccessToReminders { ok, _ in if !ok { note("reminders") }; group.leave() }
            } else {
                ek.requestAccess(to: .reminder) { ok, _ in if !ok { note("reminders") }; group.leave() }
            }
        }
        if want.contains("focus") {
            group.enter()
            INFocusStatusCenter.default.requestAuthorization { st in if st != .authorized { note("focus") }; group.leave() }
        }
        group.notify(queue: .main) {
            self.apply()
            self.snapshot()
            call.resolve(["ok": denied.isEmpty, "denied": denied])
        }
    }

    // MARK: - 送出

    private func emit(_ source: String, _ value: [String: Any], at: Date = Date()) {
        let item: [String: Any] = ["source": source, "value": value, "at": NSNumber(value: Int64(at.timeIntervalSince1970 * 1000)), "origin": "ios"]
        DispatchQueue.main.async {
            if UIApplication.shared.applicationState == .active {
                self.notifyListeners("percept", data: item)
            } else {
                self.lock.lock()
                var q = (self.defaults.array(forKey: PerceptPlugin.queueKey) as? [[String: Any]]) ?? []
                q.append(item)
                if q.count > 300 { q.removeFirst(q.count - 300) }
                self.defaults.set(q, forKey: PerceptPlugin.queueKey)
                self.lock.unlock()
            }
        }
    }

    // MARK: - 依開關啟停

    private func apply() {
        applyHealth()
        applyLocation()
        applyMotion()
        applyMusic()
        applyPhotos()
        applyObservers()
    }

    /// 打開時先把現在的狀態送一次（電量、耳機、螢幕共享、專注、日程、提醒）
    private func snapshot() {
        if isOn("battery") { battery() }
        if isOn("headphones") { route(initial: true) }
        if isOn("screenshare") { emit("screenshare", ["on": UIScreen.main.isCaptured]) }
        if isOn("focus") { focus() }
        if isOn("calendar") { calendar() }
        if isOn("reminders") { reminders() }
        if isOn("music") { nowPlaying() }
    }

    // MARK: - 健康

    private func readTypes(_ ids: Set<String>) -> Set<HKObjectType> {
        var s = Set<HKObjectType>()
        if ids.contains("sleep"), let t = HKObjectType.categoryType(forIdentifier: .sleepAnalysis) { s.insert(t) }
        if ids.contains("heart") {
            if let t = HKObjectType.quantityType(forIdentifier: .heartRate) { s.insert(t) }
            if let t = HKObjectType.quantityType(forIdentifier: .restingHeartRate) { s.insert(t) }
        }
        if ids.contains("steps"), let t = HKObjectType.quantityType(forIdentifier: .stepCount) { s.insert(t) }
        if ids.contains("workout") { s.insert(HKObjectType.workoutType()) }
        if ids.contains("cycle"), let t = HKObjectType.categoryType(forIdentifier: .menstrualFlow) { s.insert(t) }
        if ids.contains("mood"), #available(iOS 18.0, *) { s.insert(HKObjectType.stateOfMindType()) }
        return s
    }

    private func sampleType(_ id: String) -> HKSampleType? {
        switch id {
        case "sleep": return HKObjectType.categoryType(forIdentifier: .sleepAnalysis)
        case "heart": return HKObjectType.quantityType(forIdentifier: .heartRate)
        case "steps": return HKObjectType.quantityType(forIdentifier: .stepCount)
        case "workout": return HKObjectType.workoutType()
        case "cycle": return HKObjectType.categoryType(forIdentifier: .menstrualFlow)
        case "mood":
            if #available(iOS 18.0, *) { return HKObjectType.stateOfMindType() }
            return nil
        default: return nil
        }
    }

    private func applyHealth() {
        guard let store = health else { return }
        healthQueries.forEach { store.stop($0) }
        healthQueries = []
        for id in ["sleep", "heart", "steps", "workout", "cycle", "mood"] {
            guard let type = sampleType(id) else { continue }
            if !isOn(id) { store.disableBackgroundDelivery(for: type) { _, _ in }; continue }
            let q = HKObserverQuery(sampleType: type, predicate: nil) { [weak self] _, done, err in
                if err == nil { self?.readHealth(id) }
                done()
            }
            store.execute(q)
            healthQueries.append(q)
            let freq: HKUpdateFrequency = id == "steps" ? .hourly : .immediate
            store.enableBackgroundDelivery(for: type, frequency: freq) { _, _ in }
            readHealth(id)
        }
    }

    private func readHealth(_ id: String) {
        guard let store = health, isOn(id) else { return }
        let now = Date()
        switch id {
        case "sleep":
            guard let t = HKObjectType.categoryType(forIdentifier: .sleepAnalysis) else { return }
            let pred = HKQuery.predicateForSamples(withStart: now.addingTimeInterval(-36 * 3600), end: now)
            let q = HKSampleQuery(sampleType: t, predicate: pred, limit: HKObjectQueryNoLimit, sortDescriptors: nil) { [weak self] _, res, _ in
                let asleep = (res as? [HKCategorySample] ?? []).filter { PerceptPlugin.isAsleep($0.value) }
                guard let last = asleep.map({ $0.endDate }).max() else { return }
                // 只算最近一晚：最後一段睡眠結束往前 16 小時內的
                let night = asleep.filter { $0.endDate > last.addingTimeInterval(-16 * 3600) }
                let secs = PerceptPlugin.union(night.map { ($0.startDate, $0.endDate) })
                // 睡醒 20 分鐘以後才算「這一晚結束了」，避免半夜醒來就回報
                guard now.timeIntervalSince(last) > 20 * 60, secs > 3600 else { return }
                var deep = 0.0
                if #available(iOS 16.0, *) {
                    deep = PerceptPlugin.union(night.filter { $0.value == HKCategoryValueSleepAnalysis.asleepDeep.rawValue }.map { ($0.startDate, $0.endDate) })
                }
                let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"
                var v: [String: Any] = ["hours": secs / 3600, "night": f.string(from: last)]
                if deep > 0 { v["deep"] = (deep / 360).rounded() / 10 }
                self?.emit("sleep", v, at: last)
            }
            store.execute(q)
        case "heart":
            guard let t = HKObjectType.quantityType(forIdentifier: .heartRate) else { return }
            latest(t) { [weak self] s in
                guard let s = s as? HKQuantitySample, now.timeIntervalSince(s.endDate) < 20 * 60 else { return }
                let bpm = s.quantity.doubleValue(for: HKUnit.count().unitDivided(by: .minute()))
                let active = (s.metadata?[HKMetadataKeyHeartRateMotionContext] as? NSNumber)?.intValue == HKHeartRateMotionContext.active.rawValue
                self?.resting { r in
                    var v: [String: Any] = ["bpm": bpm, "active": active]
                    if let r = r { v["resting"] = r }
                    self?.emit("heart", v, at: s.endDate)
                }
            }
        case "steps":
            guard let t = HKObjectType.quantityType(forIdentifier: .stepCount) else { return }
            let start = Calendar.current.startOfDay(for: now)
            let pred = HKQuery.predicateForSamples(withStart: start, end: now)
            let q = HKStatisticsQuery(quantityType: t, quantitySamplePredicate: pred, options: .cumulativeSum) { [weak self] _, st, _ in
                guard let n = st?.sumQuantity()?.doubleValue(for: .count()) else { return }
                let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"
                self?.emit("steps", ["today": n, "day": f.string(from: now)])
            }
            store.execute(q)
        case "workout":
            latest(HKObjectType.workoutType()) { [weak self] s in
                guard let w = s as? HKWorkout, now.timeIntervalSince(w.endDate) < 3 * 3600 else { return }
                var v: [String: Any] = ["type": PerceptPlugin.workoutKind(w.workoutActivityType), "minutes": Int(w.duration / 60), "id": w.uuid.uuidString]
                if let kcal = w.statistics(for: HKQuantityType(.activeEnergyBurned))?.sumQuantity()?.doubleValue(for: .kilocalorie()) { v["kcal"] = kcal }
                self?.emit("workout", v, at: w.endDate)
            }
        case "cycle":
            guard let t = HKObjectType.categoryType(forIdentifier: .menstrualFlow) else { return }
            let pred = HKQuery.predicateForSamples(withStart: now.addingTimeInterval(-10 * 86400), end: now)
            let q = HKSampleQuery(sampleType: t, predicate: pred, limit: HKObjectQueryNoLimit, sortDescriptors: [NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: true)]) { [weak self] _, res, _ in
                let flows = (res as? [HKCategorySample] ?? []).filter { $0.value != HKCategoryValueMenstrualFlow.none.rawValue }
                guard let last = flows.last else { self?.emit("cycle", ["phase": "none"]); return }
                let recent = now.timeIntervalSince(last.endDate) < 36 * 3600
                // 這一次從哪天開始：往回找，中間斷超過兩天就是上一次
                var startDay = last.startDate
                for s in flows.reversed() where startDay.timeIntervalSince(s.endDate) < 2 * 86400 { startDay = min(startDay, s.startDate) }
                let day = Calendar.current.dateComponents([.day], from: Calendar.current.startOfDay(for: startDay), to: now).day ?? 0
                self?.emit("cycle", recent ? ["phase": "period", "day": day + 1] : ["phase": "none"])
            }
            store.execute(q)
        case "mood":
            if #available(iOS 18.0, *) {
                latest(HKObjectType.stateOfMindType()) { [weak self] s in
                    guard let m = s as? HKStateOfMind, now.timeIntervalSince(m.startDate) < 6 * 3600 else { return }
                    let label = m.labels.first.map(PerceptPlugin.moodLabel) ?? (m.valence < -0.2 ? "不太好" : m.valence > 0.2 ? "不錯" : "還好")
                    self?.emit("mood", ["label": label, "valence": m.valence, "id": m.uuid.uuidString], at: m.startDate)
                }
            }
        default: break
        }
    }

    private func latest(_ type: HKSampleType, _ done: @escaping (HKSample?) -> Void) {
        guard let store = health else { return done(nil) }
        let q = HKSampleQuery(sampleType: type, predicate: nil, limit: 1, sortDescriptors: [NSSortDescriptor(key: HKSampleSortIdentifierEndDate, ascending: false)]) { _, res, _ in done(res?.first) }
        store.execute(q)
    }

    private func resting(_ done: @escaping (Double?) -> Void) {
        guard let t = HKObjectType.quantityType(forIdentifier: .restingHeartRate) else { return done(nil) }
        latest(t) { s in done((s as? HKQuantitySample)?.quantity.doubleValue(for: HKUnit.count().unitDivided(by: .minute()))) }
    }

    private static func isAsleep(_ v: Int) -> Bool {
        if #available(iOS 16.0, *) {
            return [HKCategoryValueSleepAnalysis.asleepUnspecified.rawValue, HKCategoryValueSleepAnalysis.asleepCore.rawValue,
                    HKCategoryValueSleepAnalysis.asleepDeep.rawValue, HKCategoryValueSleepAnalysis.asleepREM.rawValue].contains(v)
        }
        return v == HKCategoryValueSleepAnalysis.asleep.rawValue
    }

    /// 多個來源（手錶、手機、其他 App）的睡眠時段會重疊：取聯集再加總
    private static func union(_ spans: [(Date, Date)]) -> Double {
        let s = spans.sorted { $0.0 < $1.0 }
        var total = 0.0
        var cur: (Date, Date)? = nil
        for sp in s {
            if let c = cur, sp.0 <= c.1 { cur = (c.0, max(c.1, sp.1)) } else {
                if let c = cur { total += c.1.timeIntervalSince(c.0) }
                cur = sp
            }
        }
        if let c = cur { total += c.1.timeIntervalSince(c.0) }
        return total
    }

    private static func workoutKind(_ t: HKWorkoutActivityType) -> String {
        switch t {
        case .swimming: return "swimming"
        case .running: return "running"
        case .walking: return "walking"
        case .cycling: return "cycling"
        case .yoga: return "yoga"
        case .traditionalStrengthTraining, .functionalStrengthTraining: return "strength"
        case .highIntensityIntervalTraining: return "hiit"
        case .socialDance, .cardioDance: return "dance"
        case .hiking: return "hiking"
        case .badminton: return "badminton"
        case .basketball: return "basketball"
        case .tennis: return "tennis"
        default: return "other"
        }
    }

    @available(iOS 18.0, *)
    private static func moodLabel(_ l: HKStateOfMind.Label) -> String {
        switch l {
        case .happy: return "開心"
        case .calm: return "平靜"
        case .content: return "滿足"
        case .excited: return "興奮"
        case .grateful: return "感恩"
        case .hopeful: return "有希望"
        case .relieved: return "鬆了口氣"
        case .sad: return "難過"
        case .anxious: return "焦慮"
        case .stressed: return "壓力大"
        case .annoyed, .irritated: return "有點煩"
        case .frustrated: return "挫折"
        case .angry: return "生氣"
        case .lonely: return "孤單"
        case .worried: return "擔心"
        case .overwhelmed: return "喘不過氣"
        case .drained: return "很累"
        case .disappointed: return "失望"
        case .scared: return "害怕"
        default: return "有些情緒"
        }
    }

    // MARK: - 位置：常去的地方、換城市（座標不離開這個檔）

    private func applyLocation() {
        let want = isOn("place") || isOn("city")
        let st = location.authorizationStatus
        guard want, st == .authorizedAlways || st == .authorizedWhenInUse else {
            location.stopMonitoringSignificantLocationChanges()
            location.monitoredRegions.forEach { location.stopMonitoring(for: $0) }
            return
        }
        location.startMonitoringSignificantLocationChanges()
        let ids = Set(places.map { "warmth.place." + $0.label })
        location.monitoredRegions.filter { !ids.contains($0.identifier) }.forEach { location.stopMonitoring(for: $0) }
        if isOn("place"), CLLocationManager.isMonitoringAvailable(for: CLCircularRegion.self) {
            for p in places.prefix(18) {
                let r = CLCircularRegion(center: CLLocationCoordinate2D(latitude: p.lat, longitude: p.lon), radius: max(100, min(p.r, location.maximumRegionMonitoringDistance)), identifier: "warmth.place." + p.label)
                r.notifyOnEntry = true
                r.notifyOnExit = true
                location.startMonitoring(for: r)
            }
        }
    }

    public func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) { applyLocation() }

    public func locationManager(_ manager: CLLocationManager, didEnterRegion region: CLRegion) {
        guard isOn("place"), region.identifier.hasPrefix("warmth.place.") else { return }
        emit("geo", ["place": String(region.identifier.dropFirst("warmth.place.".count)), "state": "arrive"])
    }

    public func locationManager(_ manager: CLLocationManager, didExitRegion region: CLRegion) {
        guard isOn("place"), region.identifier.hasPrefix("warmth.place.") else { return }
        emit("geo", ["place": String(region.identifier.dropFirst("warmth.place.".count)), "state": "leave"])
    }

    public func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard isOn("city"), let loc = locations.last else { return }
        // 城市名用系統反查（Apple 的服務，和「地圖」App 一樣）；只把城市名交給網頁
        geocoder.reverseGeocodeLocation(loc, preferredLocale: Locale(identifier: "zh_Hant_TW")) { [weak self] marks, _ in
            guard let m = marks?.first, let city = m.locality ?? m.subAdministrativeArea ?? m.administrativeArea else { return }
            self?.emit("geo", ["city": city])
        }
    }

    public func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) { /* 拿不到就等下一次 */ }

    // MARK: - 在路上

    private func applyMotion() {
        guard CMMotionActivityManager.isActivityAvailable() else { return }
        if isOn("transit") && !motionOn {
            motionOn = true
            var last = ""
            var since = Date()
            motion.startActivityUpdates(to: .main) { [weak self] a in
                guard let a = a, a.confidence != .low else { return }
                let mode = a.automotive ? "driving" : a.cycling ? "cycling" : a.running ? "running" : a.walking ? "walking" : a.stationary ? "still" : ""
                guard !mode.isEmpty, mode != last else { return }
                last = mode
                since = a.startDate
                self?.emit("transit", ["mode": mode, "minutes": Int(Date().timeIntervalSince(since) / 60)], at: a.startDate)
            }
        } else if !isOn("transit") && motionOn {
            motionOn = false
            motion.stopActivityUpdates()
        }
    }

    // MARK: - 在聽的歌（Apple Music／音樂 App）

    private func applyMusic() {
        let p = MPMusicPlayerController.systemMusicPlayer
        if isOn("music") && !musicOn {
            musicOn = true
            p.beginGeneratingPlaybackNotifications()
            NotificationCenter.default.addObserver(self, selector: #selector(nowPlaying), name: .MPMusicPlayerControllerNowPlayingItemDidChange, object: p)
            NotificationCenter.default.addObserver(self, selector: #selector(nowPlaying), name: .MPMusicPlayerControllerPlaybackStateDidChange, object: p)
        } else if !isOn("music") && musicOn {
            musicOn = false
            p.endGeneratingPlaybackNotifications()
            NotificationCenter.default.removeObserver(self, name: .MPMusicPlayerControllerNowPlayingItemDidChange, object: p)
            NotificationCenter.default.removeObserver(self, name: .MPMusicPlayerControllerPlaybackStateDidChange, object: p)
        }
    }

    private var lastSong = ""
    @objc private func nowPlaying() {
        guard isOn("music") else { return }
        let p = MPMusicPlayerController.systemMusicPlayer
        guard p.playbackState == .playing, let item = p.nowPlayingItem, let title = item.title else { return }
        // 同一首從頭開始（單曲循環）也算一次：播放位置在開頭才送
        let key = "\(item.persistentID)"
        if key == lastSong && p.currentPlaybackTime > 3 { return }
        lastSong = key
        emit("music", ["title": title, "artist": item.artist ?? "", "playing": true])
    }

    // MARK: - 耳機、螢幕共享、電量、專注模式

    private func applyObservers() {
        let nc = NotificationCenter.default
        if !observersOn {
            observersOn = true
            nc.addObserver(self, selector: #selector(routeChanged), name: AVAudioSession.routeChangeNotification, object: nil)
            nc.addObserver(self, selector: #selector(captureChanged), name: UIScreen.capturedDidChangeNotification, object: nil)
            nc.addObserver(self, selector: #selector(battery), name: UIDevice.batteryLevelDidChangeNotification, object: nil)
            nc.addObserver(self, selector: #selector(battery), name: UIDevice.batteryStateDidChangeNotification, object: nil)
            nc.addObserver(self, selector: #selector(becameActive), name: UIApplication.didBecomeActiveNotification, object: nil)
        }
        UIDevice.current.isBatteryMonitoringEnabled = isOn("battery")
    }

    @objc private func becameActive() {
        if isOn("focus") { focus() }
        if isOn("calendar") { calendar() }
        if isOn("reminders") { reminders() }
        if isOn("steps") { readHealth("steps") }
    }

    @objc private func routeChanged(_ n: Notification) { route(initial: false) }

    private var lastHeadphones: Bool? = nil
    private func route(initial: Bool) {
        guard isOn("headphones") else { return }
        let outs = AVAudioSession.sharedInstance().currentRoute.outputs
        let hp = outs.first { [.headphones, .bluetoothA2DP, .bluetoothHFP, .bluetoothLE].contains($0.portType) }
        let on = hp != nil
        if lastHeadphones == on && !initial { return }
        lastHeadphones = on
        emit("headphones", ["on": on, "name": hp?.portName ?? ""])
    }

    @objc private func captureChanged() {
        guard isOn("screenshare") else { return }
        emit("screenshare", ["on": UIScreen.main.isCaptured])
    }

    @objc private func battery() {
        guard isOn("battery") else { return }
        let d = UIDevice.current
        guard d.batteryLevel >= 0 else { return }
        emit("battery", ["level": Int((d.batteryLevel * 100).rounded()), "charging": d.batteryState == .charging || d.batteryState == .full])
    }

    private func focus() {
        guard INFocusStatusCenter.default.authorizationStatus == .authorized, let f = INFocusStatusCenter.default.focusStatus.isFocused else { return }
        emit("focus", ["on": f])
    }

    // MARK: - 日程、提醒事項

    private func eventsAllowed(_ t: EKEntityType) -> Bool {
        let st = EKEventStore.authorizationStatus(for: t)
        if #available(iOS 17.0, *) { return st == .fullAccess }
        return st == .authorized
    }

    private func calendar() {
        guard eventsAllowed(.event) else { return }
        let store = EKEventStore(), now = Date()
        let pred = store.predicateForEvents(withStart: now.addingTimeInterval(-5 * 60), end: now.addingTimeInterval(90 * 60), calendars: nil)
        for ev in store.events(matching: pred).filter({ !$0.isAllDay }).prefix(5) {
            emit("calendar", ["title": ev.title ?? "行程", "startsAt": NSNumber(value: Int64(ev.startDate.timeIntervalSince1970 * 1000)), "id": ev.calendarItemIdentifier])
        }
    }

    private func reminders() {
        guard eventsAllowed(.reminder) else { return }
        let store = EKEventStore()
        let pred = store.predicateForIncompleteReminders(withDueDateStarting: nil, ending: Date(), calendars: nil)
        store.fetchReminders(matching: pred) { [weak self] list in
            let r = list ?? []
            self?.emit("reminders", ["overdue": r.count, "titles": r.prefix(5).compactMap { $0.title }])
        }
    }

    // MARK: - 新照片（只數張數）

    private func applyPhotos() {
        let st = PHPhotoLibrary.authorizationStatus(for: .readWrite)
        let ok = st == .authorized || st == .limited
        if isOn("photos") && ok && !photosOn {
            photosOn = true
            photoCounts = counts()
            PHPhotoLibrary.shared().register(self)
        } else if (!isOn("photos") || !ok) && photosOn {
            photosOn = false
            PHPhotoLibrary.shared().unregisterChangeObserver(self)
        }
    }

    private func counts() -> (all: Int, selfies: Int, shots: Int) {
        func album(_ t: PHAssetCollectionSubtype) -> Int {
            guard let c = PHAssetCollection.fetchAssetCollections(with: .smartAlbum, subtype: t, options: nil).firstObject else { return 0 }
            return PHAsset.fetchAssets(in: c, options: nil).count
        }
        return (PHAsset.fetchAssets(with: .image, options: nil).count, album(.smartAlbumSelfPortraits), album(.smartAlbumScreenshots))
    }

    public func photoLibraryDidChange(_ changeInstance: PHChange) {
        // 拍照時會連續觸發：等一下再數，數字比較準
        NSObject.cancelPreviousPerformRequests(withTarget: self, selector: #selector(countPhotos), object: nil)
        DispatchQueue.main.async { self.perform(#selector(self.countPhotos), with: nil, afterDelay: 20) }
    }

    @objc private func countPhotos() {
        guard isOn("photos") else { return }
        let now = counts(), was = photoCounts ?? now
        photoCounts = now
        let added = now.all - was.all
        guard added > 0 else { return }
        emit("photos", ["added": added, "selfies": max(0, now.selfies - was.selfies), "screenshots": max(0, now.shots - was.shots)])
    }
}

// MARK: - 自動定位：拿一次大概的位置

/// 和感知用的 CLLocationManager 分開：不背景、不持續，同時間只有一個請求。只在主執行緒用。
private final class SpotOnce: NSObject, CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    private var waiting: [([String: Any]) -> Void] = []

    override init() {
        super.init()
        manager.desiredAccuracy = kCLLocationAccuracyKilometer
        manager.delegate = self
    }

    var state: String {
        switch manager.authorizationStatus {
        case .authorizedAlways, .authorizedWhenInUse: return "granted"
        case .notDetermined: return "prompt"
        default: return "denied"
        }
    }

    func get(_ done: @escaping ([String: Any]) -> Void) {
        waiting.append(done)
        if waiting.count == 1 || state != "prompt" { start() }
    }

    private func start() {
        switch state {
        case "granted": manager.requestLocation()
        case "prompt": manager.requestWhenInUseAuthorization()
        default: finish(["code": "denied"])
        }
    }

    private func finish(_ result: [String: Any]) {
        let all = waiting
        waiting = []
        all.forEach { $0(result) }
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        if !waiting.isEmpty && state != "prompt" { start() }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let c = locations.last?.coordinate else { return }
        finish(["lat": (c.latitude * 100).rounded() / 100, "lon": (c.longitude * 100).rounded() / 100])
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        finish(["code": (error as? CLError)?.code == .denied ? "denied" : "error"])
    }
}
