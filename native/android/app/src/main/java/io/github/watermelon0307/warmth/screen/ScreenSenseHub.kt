package io.github.watermelon0307.warmth.screen

import android.content.Context
import android.os.Handler
import android.os.Looper
import java.util.concurrent.CopyOnWriteArraySet

/**
 * 螢幕感知的共用狀態：外掛（WebView 那邊）、擷取服務（MediaProjection）、無障礙服務（認 App、讀文字）在同一個程序裡，
 * 透過這裡交換「現在有沒有在看」、最近幾張畫面、最近讀到的文字、畫面上有沒有排除名單裡的 App。
 *
 * 隱私：畫面與文字只放在記憶體（最多幾張、幾秒內的），停止時全部清掉；不寫檔、不進資料庫。
 */
object ScreenSenseHub {
    class Frame(val jpeg: ByteArray, val width: Int, val height: Int, val at: Long, val pkg: String?, val label: String?)
    class TextSnap(val text: String, val pkg: String?, val label: String?, val at: Long, val hadPassword: Boolean)
    /** 畫面上的一個應用程式視窗；pkg 與 label 都是 null ＝ 讀不到身分 */
    class AppWin(val pkg: String?, val label: String?, val active: Boolean)

    private const val PREFS = "warmth_screen"
    private const val MAX_FRAMES = 3
    private const val MAX_TEXTS = 3

    /** 預設排除：銀行、支付、錢包、密碼管理、驗證器、證券、健保（比對 App 名稱與套件名稱的子字串，不分大小寫）。跟 yw-screen.js 的 DEFAULT_EXCLUDE 一樣 */
    val DEFAULT_EXCLUDE = listOf(
        "bank", "銀行", "pay", "支付", "錢包", "wallet", "password", "密碼", "1password", "bitwarden", "lastpass", "keepass", "dashlane",
        "samsungpass", "samsung pass", "proton pass", "keychain", "authenticator", "驗證器", "otp", "證券", "broker", "crypto", "binance",
        "郵局", "chunghwa post", "國泰", "cathay", "富邦", "fubon", "台新", "richart", "永豐", "sinopac", "dawho", "玉山", "esun",
        "中信", "ctbc", "兆豐", "華南", "合庫", "彰銀", "元大", "yuanta", "凱基", "街口", "jko", "悠遊付", "健保", "nhi",
    )

    @Volatile var capturing = false
        private set
    @Volatile var since = 0L
        private set
    @Volatile var appVisible = true
    @Volatile var lastResumeAt = 0L
    @Volatile var a11yConnected = false
    @Volatile var readText = false
        private set
    @Volatile var foregroundPkg: String? = null
        private set
    @Volatile var foregroundLabel: String? = null
        private set
    /**
     * 畫面上有排除名單裡的 App（黏著）：看到一次就一直是 true，
     * 直到無障礙服務確認畫面上的應用程式視窗全都認得出來、而且沒有一個在名單裡，才變回 false。
     * 沒開無障礙服務時永遠是 false——那時認不出 App，排除名單不會生效（說明與文件都照實寫）。
     */
    @Volatile var excludedActive = false
        private set
    @Volatile var lastBlankAt = 0L
    @Volatile var lastExcluded: Pair<String?, String?>? = null
        private set
    @Volatile var lastExcludedAt = 0L
        private set
    /** Android 14 起：分享單一 App 時，那個 App 不在畫面上會變成 false（這時拿到的是黑畫面，不存） */
    @Volatile var contentVisible = true

    @Volatile private var exclude: List<String> = DEFAULT_EXCLUDE
    @Volatile private var loaded = false
    @Volatile private var lastFailure: String? = null
    private val lock = Any()
    private val frames = ArrayDeque<Frame>()
    private val texts = ArrayDeque<TextSnap>()
    private val listeners = CopyOnWriteArraySet<(Boolean, String) -> Unit>()
    private val main = Handler(Looper.getMainLooper())
    private var pendingStart: ((Boolean, String) -> Unit)? = null

    /** 擷取服務設定的停止方法（外掛按停止時呼叫） */
    @Volatile var stopper: (() -> Unit)? = null

    fun loadPrefs(ctx: Context) {
        if (loaded) return
        val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        readText = p.getBoolean("readText", false)
        val raw = p.getString("exclude", null)
        exclude = if (raw == null) DEFAULT_EXCLUDE else raw.split('\n').map { it.trim() }.filter { it.isNotEmpty() }
        loaded = true
    }

    fun saveOptions(ctx: Context, read: Boolean?, list: List<String>?) {
        val e = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
        if (read != null) { readText = read; e.putBoolean("readText", read) }
        if (list != null) {
            exclude = list.map { it.trim() }.filter { it.isNotEmpty() }.take(80)
            e.putString("exclude", exclude.joinToString("\n"))
        }
        e.apply()
        loaded = true
        if (read == false) clearTexts()
    }

    fun isExcluded(pkg: String?, label: String?): Boolean {
        if (pkg.isNullOrEmpty() && label.isNullOrEmpty()) return false
        val hay = ((pkg ?: "") + " " + (label ?: "")).lowercase()
        return exclude.any { it.isNotEmpty() && hay.contains(it.lowercase()) }
    }

    /**
     * 無障礙服務看到的「畫面上所有應用程式視窗」。鍵盤、系統列、系統視窗不在這份清單裡，所以不會被當成換了 App。
     * 有一個在排除名單 → 排除（清掉暫存）；全部認得出來而且都不在名單 → 解除；有認不出來的 → 維持原狀。
     */
    fun updateWindows(apps: List<AppWin>) {
        val hit = apps.firstOrNull { isExcluded(it.pkg, it.label) }
        if (hit != null) {
            excludedActive = true
            noteExcluded(hit.pkg, hit.label)
        } else if (apps.isNotEmpty() && apps.none { it.pkg == null && it.label == null }) {
            excludedActive = false
        }
        val active = apps.firstOrNull { it.active && it.pkg != null } ?: apps.firstOrNull { it.pkg != null }
        if (active != null) {
            foregroundPkg = active.pkg
            foregroundLabel = active.label
        }
    }

    /** 單一事件屬於排除名單裡的 App：先擋下來（之後的視窗清單會決定什麼時候解除） */
    fun noteExcludedEvent(pkg: String?, label: String?) {
        excludedActive = true
        noteExcluded(pkg, label)
    }

    fun forgetWindows() {
        foregroundPkg = null
        foregroundLabel = null
        excludedActive = false
    }

    fun noteExcluded(pkg: String?, label: String?) {
        lastExcluded = Pair(pkg, label)
        lastExcludedAt = System.currentTimeMillis()
        synchronized(lock) { frames.clear(); texts.clear() }
    }

    fun pushFrame(f: Frame) = synchronized(lock) {
        frames.addLast(f)
        while (frames.size > MAX_FRAMES) frames.removeFirst()
    }

    fun pushText(t: TextSnap) = synchronized(lock) {
        texts.addLast(t)
        while (texts.size > MAX_TEXTS) texts.removeFirst()
    }

    fun latestFrame(beforeApp: Boolean): Frame? = synchronized(lock) {
        // 回到餘溫的那一刻前後是轉場畫面，往前多留 0.7 秒
        val cut = if (beforeApp && lastResumeAt > 0) lastResumeAt - 700 else Long.MAX_VALUE
        frames.lastOrNull { it.at <= cut } ?: if (beforeApp) null else frames.lastOrNull()
    }

    /** 跟那張畫面同一時間（前後 10 秒內）讀到的文字；沒有畫面時拿最新的 */
    fun textNear(at: Long?): TextSnap? = synchronized(lock) {
        if (at == null) texts.lastOrNull() else texts.lastOrNull { kotlin.math.abs(it.at - at) < 10_000 }
    }

    fun frameCount(): Int = synchronized(lock) { frames.size }

    fun clearFrames() = synchronized(lock) { frames.clear() }

    fun clearTexts() = synchronized(lock) { texts.clear() }

    fun addListener(fn: (Boolean, String) -> Unit) { listeners.add(fn) }

    fun removeListener(fn: (Boolean, String) -> Unit) { listeners.remove(fn) }

    /** 外掛要啟動擷取服務之前呼叫：清掉上一次的失敗原因 */
    fun beginAttempt() { lastFailure = null }

    /** 外掛等擷取服務真的開始（或失敗），最多等 timeoutMs；服務已經先失敗的話直接回報那個原因 */
    fun awaitStart(timeoutMs: Long, cb: (Boolean, String) -> Unit) {
        main.post {
            if (capturing) { cb(true, ""); return@post }
            val failed = lastFailure
            if (failed != null) { cb(false, failed); return@post }
            pendingStart = cb
            main.postDelayed({
                val p = pendingStart
                if (p === cb) { pendingStart = null; cb(capturing, if (capturing) "" else (lastFailure ?: "timeout")) }
            }, timeoutMs)
        }
    }

    fun reportStart(ok: Boolean, reason: String) {
        if (ok) {
            capturing = true
            since = System.currentTimeMillis()
            excludedActive = false   // 開始的那一刻你在餘溫裡
            lastExcluded = null
        }
        main.post {
            val p = pendingStart
            pendingStart = null
            p?.invoke(ok, reason)
            if (ok) for (l in listeners) l(true, "")
        }
    }

    fun reportStop(reason: String) {
        val was = capturing
        if (!was) lastFailure = reason
        capturing = false
        since = 0L
        stopper = null
        synchronized(lock) { frames.clear(); texts.clear() }
        lastExcluded = null
        excludedActive = false
        foregroundPkg = null
        foregroundLabel = null
        contentVisible = true
        main.post {
            val p = pendingStart
            pendingStart = null
            p?.invoke(false, reason)
            if (was) for (l in listeners) l(false, reason)
        }
    }
}
