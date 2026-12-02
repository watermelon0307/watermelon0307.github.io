package io.github.watermelon0307.warmth.screen

import android.Manifest
import android.app.Activity
import android.app.NotificationManager
import android.content.ComponentName
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.projection.MediaProjectionManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Base64
import androidx.activity.result.ActivityResult
import androidx.core.content.ContextCompat
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import java.io.ByteArrayOutputStream
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * JS 端：Capacitor.registerPlugin('WarmthScreen')（yw-screen.js 透過 YWNative.plugin 取得）。
 *
 * status()              → { capturing, since, platform, sdk, readText, accessibility: { enabled, connected }, frames }
 * start()               → 先確認通知可用（通知列的「停止」）→ 系統同意視窗（每次都會問）→ 前景服務開始擷取 → { capturing, reason }
 *                         reason：'notifications'（通知被關掉）、'denied'（系統視窗沒有按同意）、'foreground:…'／'error:…'／'timeout'
 * stop()                → { capturing: false }
 * snapshot({ when, maxSide, quality }) → { image(base64 JPEG), width, height, at, text, textSource, app, excluded, reason }
 *                         app（你在用的 App）與 text 只在開了「讀文字」時才給；排除判斷不受讀文字開關影響
 * setOptions({ readText, exclude })    讀文字開關與排除名單（存在 SharedPreferences，只有開關與關鍵字）
 * openAccessibilitySettings() / openAppSettings()
 * 事件 'state'：{ capturing, reason }（使用者從通知或狀態列停止、鎖螢幕、另一個投影開始時也會送）
 */
@CapacitorPlugin(
    name = "WarmthScreen",
    permissions = [Permission(alias = "notifications", strings = [Manifest.permission.POST_NOTIFICATIONS])],
)
class ScreenSensePlugin : Plugin() {
    private val onState: (Boolean, String) -> Unit = { capturing, reason ->
        val d = JSObject()
        d.put("capturing", capturing)
        d.put("reason", reason)
        notifyListeners("state", d)
    }

    override fun load() {
        ScreenSenseHub.loadPrefs(context)
        ScreenSenseHub.addListener(onState)
    }

    override fun handleOnResume() {
        ScreenSenseHub.appVisible = true
        ScreenSenseHub.lastResumeAt = System.currentTimeMillis()
    }

    override fun handleOnPause() {
        ScreenSenseHub.appVisible = false
    }

    override fun handleOnDestroy() {
        ScreenSenseHub.removeListener(onState)
    }

    @PluginMethod
    fun status(call: PluginCall) {
        call.resolve(statusObj())
    }

    private fun statusObj(): JSObject {
        val o = JSObject()
        o.put("capturing", ScreenSenseHub.capturing)
        o.put("since", ScreenSenseHub.since)
        o.put("platform", "android")
        o.put("sdk", Build.VERSION.SDK_INT)
        o.put("readText", ScreenSenseHub.readText)
        val a = JSObject()
        a.put("enabled", a11yEnabled())
        a.put("connected", ScreenSenseHub.a11yConnected)
        o.put("accessibility", a)
        o.put("frames", ScreenSenseHub.frameCount())
        return o
    }

    private fun a11yEnabled(): Boolean {
        val list = Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: return false
        val me = ComponentName(context, ScreenTextService::class.java)
        return list.split(':').any { ComponentName.unflattenFromString(it) == me }
    }

    @PluginMethod
    fun start(call: PluginCall) {
        if (ScreenSenseHub.capturing) {
            call.resolve(JSObject().put("capturing", true))
            return
        }
        // 「一鍵停止」要永遠找得到：離開餘溫之後，通知列上的「停止」就是那顆鍵（Android 13／14 的狀態列沒有可以點的分享標示）。
        // 所以通知沒開就不開始，請她先打開（Android 13 起要權限；也可能被她在設定裡關掉了）。
        if (Build.VERSION.SDK_INT >= 33) {
            val st = getPermissionState("notifications")
            if (st == PermissionState.PROMPT || st == PermissionState.PROMPT_WITH_RATIONALE) {
                requestPermissionForAlias("notifications", call, "afterNotifications")
                return
            }
        }
        if (!notificationsUsable()) {
            call.resolve(JSObject().put("capturing", false).put("reason", "notifications"))
            return
        }
        askConsent(call)
    }

    @PermissionCallback
    private fun afterNotifications(call: PluginCall) {
        if (!notificationsUsable()) {
            call.resolve(JSObject().put("capturing", false).put("reason", "notifications"))
            return
        }
        askConsent(call)
    }

    private fun notificationsUsable(): Boolean {
        val nm = context.getSystemService(NotificationManager::class.java) ?: return false
        if (!nm.areNotificationsEnabled()) return false
        val ch = nm.getNotificationChannel(ScreenSenseService.CHANNEL)
        return ch == null || ch.importance != NotificationManager.IMPORTANCE_NONE
    }

    private fun askConsent(call: PluginCall) {
        val mpm = context.getSystemService(MediaProjectionManager::class.java)
        if (mpm == null) {
            call.reject("這台裝置不支援螢幕擷取")
            return
        }
        // 每次都重新問：同意結果只用一次（Android 14 起的規定）
        startActivityForResult(call, mpm.createScreenCaptureIntent(), "onConsent")
    }

    @ActivityCallback
    private fun onConsent(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val data = result.data
        if (result.resultCode != Activity.RESULT_OK || data == null) {
            call.resolve(JSObject().put("capturing", false).put("reason", "denied"))
            bridge.releaseCall(call)
            return
        }
        val i = Intent(context, ScreenSenseService::class.java)
            .setAction(ScreenSenseService.ACTION_START)
            .putExtra(ScreenSenseService.EXTRA_CODE, result.resultCode)
            .putExtra(ScreenSenseService.EXTRA_DATA, data)
        ScreenSenseHub.beginAttempt()
        try {
            ContextCompat.startForegroundService(context, i)
        } catch (e: Exception) {
            call.reject("螢幕感知的服務沒有啟動：" + (e.message ?: e.javaClass.simpleName))
            bridge.releaseCall(call)
            return
        }
        ScreenSenseHub.awaitStart(5000) { ok, reason ->
            call.resolve(JSObject().put("capturing", ok).put("reason", reason))
            bridge.releaseCall(call)
        }
    }

    @PluginMethod
    fun stop(call: PluginCall) {
        val s = ScreenSenseHub.stopper
        if (s != null) s() else context.stopService(Intent(context, ScreenSenseService::class.java))
        call.resolve(JSObject().put("capturing", false))
    }

    @PluginMethod
    fun snapshot(call: PluginCall) {
        val out = JSObject()
        if (!ScreenSenseHub.capturing) {
            call.resolve(out.put("image", "").put("reason", "沒有在看"))
            return
        }
        val beforeApp = call.getString("when", "beforeApp") != "latest"
        val maxSide = (call.getInt("maxSide", 1280) ?: 1280).coerceIn(480, 2000)
        val quality = (call.getInt("quality", 72) ?: 72).coerceIn(40, 92)
        val f = ScreenSenseHub.latestFrame(beforeApp)
        val ex = ScreenSenseHub.lastExcluded
        // 排除名單：現在畫面上有、或在這張畫面之後出現過、或這張畫面本身就是 → 不給
        if (ScreenSenseHub.excludedActive || (ex != null && ScreenSenseHub.lastExcludedAt > (f?.at ?: 0L)) || (f != null && ScreenSenseHub.isExcluded(f.pkg, f.label))) {
            out.put("excluded", true)
            val who = ex ?: Pair(f?.pkg, f?.label)
            out.put("app", appObj(who.first, who.second))   // 只顯示在她自己的面板上（「這個畫面不給看」），排除的畫面不會傳出去
            out.put("at", if (ex != null) ScreenSenseHub.lastExcludedAt else System.currentTimeMillis())
            call.resolve(out)
            return
        }
        if (f == null) {
            val blank = ScreenSenseHub.lastBlankAt > 0 && System.currentTimeMillis() - ScreenSenseHub.lastBlankAt < 15_000
            out.put("image", "")
            out.put(
                "reason",
                if (blank) "拿到的畫面是黑的：可能是受保護的 App（銀行、影音常會擋），或你分享的那個 App 不在畫面上"
                else "還沒有拿到畫面：切到你想給 TA 看的 App 停一兩秒，再回來",
            )
            call.resolve(out)
            return
        }
        var bytes = f.jpeg
        var w = f.width
        var h = f.height
        if (max(w, h) > maxSide) {
            val src = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
            if (src != null) {
                val k = maxSide.toFloat() / max(w, h)
                val dst = Bitmap.createScaledBitmap(src, max(1, (w * k).roundToInt()), max(1, (h * k).roundToInt()), true)
                val bo = ByteArrayOutputStream()
                dst.compress(Bitmap.CompressFormat.JPEG, quality, bo)
                bytes = bo.toByteArray()
                w = dst.width
                h = dst.height
                if (dst !== src) dst.recycle()
                src.recycle()
            }
        }
        out.put("image", Base64.encodeToString(bytes, Base64.NO_WRAP))
        out.put("mime", "image/jpeg")
        out.put("width", w)
        out.put("height", h)
        out.put("at", f.at)
        val t = if (ScreenSenseHub.readText) ScreenSenseHub.textNear(f.at) else null
        if (t != null) {
            out.put("text", t.text)
            out.put("textSource", "accessibility")
            if (t.hadPassword) out.put("skippedPassword", true)
        }
        // 你在用哪個 App：只有開了「讀文字」才交給 TA（說明頁是這樣寫的）
        if (ScreenSenseHub.readText) {
            val pkg = t?.pkg ?: f.pkg
            val label = t?.label ?: f.label
            if (pkg != null || label != null) out.put("app", appObj(pkg, label))
        }
        call.resolve(out)
    }

    private fun appObj(pkg: String?, label: String?): JSObject {
        val a = JSObject()
        a.put("id", pkg ?: "")
        a.put("label", label ?: "")
        return a
    }

    @PluginMethod
    fun setOptions(call: PluginCall) {
        val read = if (call.data.has("readText")) call.getBoolean("readText", false) else null
        val arr: JSArray? = call.getArray("exclude", null)
        val list = arr?.let { a -> (0 until a.length()).map { a.optString(it, "") } }
        ScreenSenseHub.saveOptions(context, read, list)
        call.resolve(statusObj())
    }

    @PluginMethod
    fun openAccessibilitySettings(call: PluginCall) {
        try {
            context.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            call.resolve()
        } catch (e: Exception) {
            call.reject("打不開無障礙設定")
        }
    }

    @PluginMethod
    fun openAppSettings(call: PluginCall) {
        try {
            val i = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null))
            context.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            call.resolve()
        } catch (e: Exception) {
            call.reject("打不開應用程式資訊")
        }
    }

    @PluginMethod
    fun recognize(call: PluginCall) {
        call.unimplemented("Android 版在 App 裡的網頁辨識文字（Tesseract，在這台裝置上）")
    }
}
