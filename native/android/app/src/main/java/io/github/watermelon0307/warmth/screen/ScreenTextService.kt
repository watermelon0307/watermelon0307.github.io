package io.github.watermelon0307.warmth.screen

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.os.SystemClock
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

/**
 * 選用：讀「你正在用的 App 名稱」與「畫面上的文字」，讓 TA 不只看到畫面。
 *
 * 規則：
 *  - 只有你在系統的無障礙設定打開它、在餘溫裡打開「讀文字」、而且正在讓 TA 看（擷取中）的時候才讀；
 *  - 你在餘溫裡、排除名單裡的 App、系統介面一律不讀；密碼欄位跳過；
 *  - 只讀，不點、不滑、不輸入（設定檔沒有 canPerformGestures，也不呼叫 performAction）；
 *  - 讀到的字只放記憶體（最近 3 筆），停止時清掉。
 * isAccessibilityTool 照實設成 false（這不是協助身心障礙的工具），所以系統過一陣子會跳隱私提醒，這是應該的。
 */
class ScreenTextService : AccessibilityService() {
    private var lastRead = 0L

    override fun onServiceConnected() {
        super.onServiceConnected()
        ScreenSenseHub.loadPrefs(this)
        ScreenSenseHub.a11yConnected = true
    }

    override fun onUnbind(intent: Intent?): Boolean {
        ScreenSenseHub.a11yConnected = false
        ScreenSenseHub.clearTexts()
        return super.onUnbind(intent)
    }

    override fun onInterrupt() {}

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        val e = event ?: return
        val pkg = e.packageName?.toString() ?: return
        if (pkg == "com.android.systemui") return   // 通知欄、狀態列不算換了 App
        if (e.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) ScreenSenseHub.setForeground(pkg, labelOf(pkg))
        if (!ScreenSenseHub.capturing || !ScreenSenseHub.readText || ScreenSenseHub.appVisible) return
        if (pkg == packageName) return
        val fg = ScreenSenseHub.foregroundPkg ?: pkg
        val label = ScreenSenseHub.foregroundLabel
        if (ScreenSenseHub.isExcluded(fg, label) || ScreenSenseHub.isExcluded(pkg, null)) {
            ScreenSenseHub.noteExcluded(fg, label)
            return
        }
        val now = SystemClock.elapsedRealtime()
        if (now - lastRead < 2000) return
        lastRead = now
        val root = rootInActiveWindow ?: return
        val rootPkg = root.packageName?.toString() ?: fg
        if (rootPkg == packageName || ScreenSenseHub.isExcluded(rootPkg, null)) return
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
        if (text.isNotEmpty()) ScreenSenseHub.pushText(ScreenSenseHub.TextSnap(text, rootPkg, label, System.currentTimeMillis(), password))
    }

    private fun labelOf(pkg: String): String? = try {
        packageManager.getApplicationLabel(packageManager.getApplicationInfo(pkg, 0)).toString()
    } catch (_: Exception) {
        null
    }
}
