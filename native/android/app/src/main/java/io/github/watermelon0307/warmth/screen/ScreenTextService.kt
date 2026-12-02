package io.github.watermelon0307.warmth.screen

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.os.SystemClock
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo

/**
 * 選用的無障礙服務，兩件事：
 *  1. 認出「畫面上有哪些 App」——排除名單靠它。只要你在系統設定打開這個服務，讓 TA 看的時候就會生效。
 *     看的是所有「應用程式視窗」（AccessibilityWindowInfo.TYPE_APPLICATION）：鍵盤、系統列、浮動的系統視窗不算換了 App，
 *     分割畫面、子母畫面裡只要有一個在排除名單，就整個不看；而且是「黏著」的——
 *     要確認畫面上換成了不在名單裡的 App 視窗才解除（ScreenSenseHub.updateWindows）。
 *  2. 開了「讀文字」才讀畫面上的文字與 App 名稱，交給 TA。
 *
 * 規則：
 *  - 沒有在讓 TA 看（擷取中）的時候什麼都不看、不記，連你在哪個 App 都不記；
 *  - 你在餘溫裡、排除名單裡的 App、非應用程式的視窗一律不讀；密碼欄位跳過；
 *  - 只讀，不點、不滑、不輸入（設定檔沒有 canPerformGestures，也不呼叫 performAction）；
 *  - 讀到的字只放記憶體（最近 3 筆），停止時清掉。
 * isAccessibilityTool 照實設成 false（這不是協助身心障礙的工具），所以系統過一陣子會跳隱私提醒，這是應該的。
 */
class ScreenTextService : AccessibilityService() {
    private var lastRead = 0L
    private var lastScan = 0L
    private val labels = HashMap<String, String?>()

    override fun onServiceConnected() {
        super.onServiceConnected()
        ScreenSenseHub.loadPrefs(this)
        ScreenSenseHub.a11yConnected = true
    }

    override fun onUnbind(intent: Intent?): Boolean {
        ScreenSenseHub.a11yConnected = false
        ScreenSenseHub.clearTexts()
        ScreenSenseHub.forgetWindows()
        return super.onUnbind(intent)
    }

    override fun onInterrupt() {}

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        val e = event ?: return
        if (!ScreenSenseHub.capturing) return
        val now = SystemClock.elapsedRealtime()
        val type = e.eventType
        // 這個事件本身屬於排除名單裡的 App（例如快速切過去又切回來，視窗清單還沒來得及看到）：寧可多擋
        val pkg = e.packageName?.toString()
        if (pkg != null && pkg != packageName && ScreenSenseHub.isExcluded(pkg, labelOf(pkg))) ScreenSenseHub.noteExcludedEvent(pkg, labelOf(pkg))
        if (type == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED || type == AccessibilityEvent.TYPE_WINDOWS_CHANGED || now - lastScan > 1500) {
            lastScan = now
            scanWindows()
        }
        if (!ScreenSenseHub.readText || ScreenSenseHub.appVisible || ScreenSenseHub.excludedActive) return
        if (now - lastRead < 2000) return
        lastRead = now
        readActive()
    }

    /** 畫面上所有的應用程式視窗；讀不到身分的視窗也算進去（ScreenSenseHub 會因此維持排除，不會解除） */
    private fun scanWindows() {
        val list: List<AccessibilityWindowInfo>? = try {
            windows
        } catch (_: Exception) {
            null
        }
        if (list.isNullOrEmpty()) return   // 讀不到視窗清單：維持原狀（排除中就繼續排除）
        val apps = ArrayList<ScreenSenseHub.AppWin>()
        for (w in list) {
            if (w.type != AccessibilityWindowInfo.TYPE_APPLICATION) continue
            val root: AccessibilityNodeInfo? = try {
                w.root
            } catch (_: Exception) {
                null
            }
            val pkg = root?.packageName?.toString()
            val title = w.title?.toString()
            val label = if (pkg != null) labelOf(pkg) ?: title else title
            apps.add(ScreenSenseHub.AppWin(pkg, label, w.isActive || w.isFocused))
        }
        ScreenSenseHub.updateWindows(apps)
    }

    private fun readActive() {
        val root = rootInActiveWindow ?: return
        val rootPkg = root.packageName?.toString() ?: return
        if (rootPkg == packageName) return
        val label = labelOf(rootPkg)
        if (ScreenSenseHub.isExcluded(rootPkg, label)) return
        // 作用中的視窗不是應用程式（鍵盤、系統對話框）就不讀
        val win: AccessibilityWindowInfo? = try {
            root.window
        } catch (_: Exception) {
            null
        }
        if (win != null && win.type != AccessibilityWindowInfo.TYPE_APPLICATION) return
        val sb = StringBuilder()
        var count = 0
        var password = false
        fun walk(n: AccessibilityNodeInfo?, depth: Int) {
            if (n == null || depth > 40 || count > 800 || sb.length > 4000) return
            count++
            if (n.isPassword) {
                password = true
                return
            }
            if (n.isVisibleToUser) {
                val t = n.text?.toString()?.trim().orEmpty()
                val s = if (t.isNotEmpty()) t else n.contentDescription?.toString()?.trim().orEmpty()
                if (s.isNotEmpty() && s.length < 600 && !sb.endsWith(s + "\n")) sb.append(s).append('\n')
            }
            for (i in 0 until n.childCount) walk(n.getChild(i), depth + 1)
        }
        try {
            walk(root, 0)
        } catch (_: Exception) {
            return
        }
        val text = sb.toString().trim().take(4000)
        // 讀的這段時間內可能剛好切到排除名單裡的 App：存之前再確認一次
        if (text.isNotEmpty() && !ScreenSenseHub.excludedActive) {
            ScreenSenseHub.pushText(ScreenSenseHub.TextSnap(text, rootPkg, label, System.currentTimeMillis(), password))
        }
    }

    /** App 名稱（中文關鍵字要靠它比對）。manifest 的 <queries> 讓有桌面圖示的 App 看得到；看不到時用視窗標題 */
    private fun labelOf(pkg: String): String? {
        if (labels.containsKey(pkg)) return labels[pkg]
        val l = try {
            packageManager.getApplicationLabel(packageManager.getApplicationInfo(pkg, 0)).toString()
        } catch (_: Exception) {
            null
        }
        if (labels.size > 300) labels.clear()
        labels[pkg] = l
        return l
    }
}
