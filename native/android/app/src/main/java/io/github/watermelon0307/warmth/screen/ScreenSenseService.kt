package io.github.watermelon0307.warmth.screen

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.Image
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.SystemClock
import android.util.DisplayMetrics
import android.view.Display
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import io.github.watermelon0307.warmth.R
import java.io.ByteArrayOutputStream
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * 「TA 正在看你的螢幕」：mediaProjection 類型的前景服務。
 *
 * 照 Android 14 以後的規定：
 *  - 每次開始都要先拿到使用者同意（外掛用 createScreenCaptureIntent 問過了），同意結果只用一次；
 *  - 拿到同意之後才成為前景服務，再呼叫 getMediaProjection；
 *  - 先註冊 MediaProjection.Callback 再 createVirtualDisplay，而且同一個 MediaProjection 只建立一次 VirtualDisplay
 *    （畫面大小改變用 VirtualDisplay#resize＋setSurface，不重建）；
 *  - 系統停止（狀態列的停止、鎖螢幕、另一個投影開始）會走 onStop，這裡跟著收掉並通知網頁。
 * 通知上有「停止」；停止後畫面全部清掉。畫面只放記憶體（最多 3 張縮小過的 JPEG），不寫檔。
 * 停止一律交給擷取執行緒做（stopOnWorker）：才不會在它正在讀 ImageReader 的那一張時，從主執行緒把 ImageReader 關掉。
 * 從「最近使用的 App」把餘溫滑掉也會停（manifest 的 stopWithTask＋onTaskRemoved），不會在沒有人看得到指示的情況下繼續擷取。
 */
class ScreenSenseService : Service() {
    companion object {
        const val ACTION_START = "io.github.watermelon0307.warmth.screen.START"
        const val ACTION_STOP = "io.github.watermelon0307.warmth.screen.STOP"
        const val EXTRA_CODE = "resultCode"
        const val EXTRA_DATA = "resultData"
        const val CHANNEL = "screen_sense"
        private const val NOTE_ID = 3107
        private const val INTERVAL_MS = 1500L
        private const val MAX_SIDE = 1280
    }

    private var projection: MediaProjection? = null
    private var display: VirtualDisplay? = null
    private var reader: ImageReader? = null
    private var thread: HandlerThread? = null
    private var handler: Handler? = null
    private var lastGrab = 0L
    private var started = false
    private var finished = false

    override fun onBind(intent: Intent?): IBinder? = null

    /** 停止交給擷取執行緒（跟 onImage 同一條），執行緒已經沒了才直接在這裡停 */
    private fun stopOnWorker(reason: String) {
        val h = handler
        if (h == null || !h.post { shutdown(reason) }) shutdown(reason)
    }

    /** 從「最近使用的 App」把餘溫滑掉：沒有人看得到「TA 正在看」了，跟著停 */
    override fun onTaskRemoved(rootIntent: Intent?) {
        stopOnWorker("task-removed")
        super.onTaskRemoved(rootIntent)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> stopOnWorker("user")
            ACTION_START -> {
                if (started) return START_NOT_STICKY
                finished = false
                val code = intent.getIntExtra(EXTRA_CODE, 0)
                val data: Intent? = if (Build.VERSION.SDK_INT >= 33) {
                    intent.getParcelableExtra(EXTRA_DATA, Intent::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra(EXTRA_DATA)
                }
                if (data == null) {
                    ScreenSenseHub.reportStop("no-consent")
                    stopSelf()
                    return START_NOT_STICKY
                }
                try {
                    goForeground()
                } catch (e: Exception) {
                    // 沒能成為前景服務就不能擷取。把真正的原因交給網頁（外掛的 awaitStart 會拿到）。
                    // 注意：用 startForegroundService 啟動、卻沒呼叫成 startForeground 的服務，系統有可能判定 App 違規而結束它；
                    // 外掛在開始前已經先確認通知可用，盡量不走到這裡（沒有真機驗證過這條路）。
                    ScreenSenseHub.reportStop("foreground:" + e.javaClass.simpleName)
                    stopSelf()
                    return START_NOT_STICKY
                }
                try {
                    begin(code, data)
                } catch (e: Exception) {
                    shutdown("error:" + e.javaClass.simpleName)
                }
            }
            // 系統自己重新啟動服務時不會帶著同意：不要自己開始
            else -> stopSelf()
        }
        return START_NOT_STICKY
    }

    private fun goForeground() {
        val nm = getSystemService(NotificationManager::class.java)
        val ch = NotificationChannel(CHANNEL, getString(R.string.screen_channel), NotificationManager.IMPORTANCE_LOW)
        ch.description = getString(R.string.screen_channel_desc)
        ch.setShowBadge(false)
        nm.createNotificationChannel(ch)
        val flags = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        val stopPi = PendingIntent.getService(this, 1, Intent(this, ScreenSenseService::class.java).setAction(ACTION_STOP), flags)
        val launch = packageManager.getLaunchIntentForPackage(packageName)
        val builder = NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_screen)
            .setContentTitle(getString(R.string.screen_note_title))
            .setContentText(getString(R.string.screen_note_text))
            .setStyle(NotificationCompat.BigTextStyle().bigText(getString(R.string.screen_note_text)))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .addAction(0, getString(R.string.screen_note_stop), stopPi)
        if (launch != null) builder.setContentIntent(PendingIntent.getActivity(this, 2, launch, flags))
        val type = if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION else 0
        ServiceCompat.startForeground(this, NOTE_ID, builder.build(), type)
    }

    private fun begin(code: Int, data: Intent) {
        val mpm = getSystemService(MediaProjectionManager::class.java)
        val mp = mpm.getMediaProjection(code, data) ?: throw IllegalStateException("沒有拿到 MediaProjection")
        projection = mp
        val t = HandlerThread("WarmthScreen")
        t.start()
        thread = t
        val h = Handler(t.looper)
        handler = h
        mp.registerCallback(object : MediaProjection.Callback() {
            override fun onStop() {
                h.post { shutdown("system") }
            }

            override fun onCapturedContentResize(width: Int, height: Int) {
                h.post { resize(width, height) }
            }

            override fun onCapturedContentVisibilityChanged(isVisible: Boolean) {
                ScreenSenseHub.contentVisible = isVisible
                if (!isVisible) ScreenSenseHub.lastBlankAt = System.currentTimeMillis()
            }
        }, h)
        val size = targetSize(0, 0)
        val r = makeReader(size[0], size[1])
        display = mp.createVirtualDisplay(
            "WarmthScreen", size[0], size[1], size[2],
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, r.surface, null, h,
        )
        started = true
        ScreenSenseHub.stopper = { h.post { shutdown("user") } }
        ScreenSenseHub.reportStart(true, "")
    }

    /** 縮到長邊 MAX_SIDE；回傳 [寬, 高, dpi] */
    private fun targetSize(contentW: Int, contentH: Int): IntArray {
        val dm = DisplayMetrics()
        val d = getSystemService(DisplayManager::class.java).getDisplay(Display.DEFAULT_DISPLAY)
        @Suppress("DEPRECATION")
        d.getRealMetrics(dm)
        val w0 = if (contentW > 0) contentW else dm.widthPixels
        val h0 = if (contentH > 0) contentH else dm.heightPixels
        val k = min(1f, MAX_SIDE.toFloat() / max(1, max(w0, h0)))
        val w = max(2, (w0 * k).roundToInt())
        val h = max(2, (h0 * k).roundToInt())
        return intArrayOf(w, h, max(72, (dm.densityDpi * k).roundToInt()))
    }

    private fun makeReader(w: Int, h: Int): ImageReader {
        val r = ImageReader.newInstance(w, h, PixelFormat.RGBA_8888, 2)
        r.setOnImageAvailableListener({ onImage(it) }, handler)
        reader = r
        return r
    }

    /** 旋轉、只分享單一 App 時畫面大小會變：照規定用 resize＋setSurface，不重建 VirtualDisplay */
    private fun resize(contentW: Int, contentH: Int) {
        val vd = display ?: return
        val size = targetSize(contentW, contentH)
        val old = reader
        val r = makeReader(size[0], size[1])
        vd.resize(size[0], size[1], size[2])
        vd.surface = r.surface
        try {
            old?.setOnImageAvailableListener(null, null)
            old?.close()
        } catch (_: Exception) {
        }
    }

    private fun onImage(r: ImageReader) {
        val img: Image = try {
            r.acquireLatestImage()
        } catch (_: Exception) {
            null
        } ?: return
        try {
            val now = SystemClock.elapsedRealtime()
            if (now - lastGrab < INTERVAL_MS) return
            // 你在餘溫裡：拍到的只會是餘溫自己，不存
            if (ScreenSenseHub.appVisible) return
            // 只分享單一 App、而那個 App 不在畫面上：拿到的是黑畫面，不存
            if (!ScreenSenseHub.contentVisible) {
                ScreenSenseHub.lastBlankAt = System.currentTimeMillis()
                return
            }
            lastGrab = now
            val pkg = ScreenSenseHub.foregroundPkg
            val label = ScreenSenseHub.foregroundLabel
            // 畫面上有排除名單裡的 App（要在系統設定打開餘溫的無障礙服務才認得出來；鍵盤、子母畫面也算）：這一張不存，之前的也一起丟掉。
            // 黏著的排除中：是哪個 App 已經由無障礙服務記下了，這裡不要用「目前在前面的」（可能是鍵盤）蓋掉
            if (ScreenSenseHub.excludedActive) {
                ScreenSenseHub.clearFrames()
                return
            }
            if (ScreenSenseHub.isExcluded(pkg, label)) {
                ScreenSenseHub.noteExcluded(pkg, label)
                return
            }
            val bmp = toBitmap(img)
            try {
                if (isBlank(bmp)) {
                    ScreenSenseHub.lastBlankAt = System.currentTimeMillis()
                    return
                }
                val out = ByteArrayOutputStream()
                bmp.compress(Bitmap.CompressFormat.JPEG, 72, out)
                // 轉檔的這段時間內可能剛好切到排除名單裡的 App：存之前再確認一次
                if (ScreenSenseHub.excludedActive) return
                ScreenSenseHub.pushFrame(ScreenSenseHub.Frame(out.toByteArray(), bmp.width, bmp.height, System.currentTimeMillis(), pkg, label))
            } finally {
                bmp.recycle()
            }
        } catch (_: Exception) {
        } finally {
            img.close()
        }
    }

    private fun toBitmap(img: Image): Bitmap {
        val plane = img.planes[0]
        val padded = plane.rowStride / plane.pixelStride
        val full = Bitmap.createBitmap(padded, img.height, Bitmap.Config.ARGB_8888)
        full.copyPixelsFromBuffer(plane.buffer)
        if (padded == img.width) return full
        val cropped = Bitmap.createBitmap(full, 0, 0, img.width, img.height)
        full.recycle()
        return cropped
    }

    /** 整張幾乎同一個顏色：受保護（FLAG_SECURE）的畫面、或分享的那個 App 不在前景時會是黑的 */
    private fun isBlank(b: Bitmap): Boolean {
        var lo = 255
        var hi = 0
        val stepX = max(1, b.width / 24)
        val stepY = max(1, b.height / 24)
        var y = stepY / 2
        while (y < b.height) {
            var x = stepX / 2
            while (x < b.width) {
                val c = b.getPixel(x, y)
                val l = (((c shr 16) and 0xff) + ((c shr 8) and 0xff) + (c and 0xff)) / 3
                if (l < lo) lo = l
                if (l > hi) hi = l
                x += stepX
            }
            y += stepY
        }
        return hi - lo < 8
    }

    @Synchronized
    private fun shutdown(reason: String) {
        if (finished) return
        finished = true
        started = false
        try {
            display?.release()
        } catch (_: Exception) {
        }
        display = null
        try {
            reader?.setOnImageAvailableListener(null, null)
            reader?.close()
        } catch (_: Exception) {
        }
        reader = null
        val mp = projection
        projection = null
        try {
            mp?.stop()
        } catch (_: Exception) {
        }
        thread?.quitSafely()
        thread = null
        handler = null
        ScreenSenseHub.reportStop(reason)
        try {
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        } catch (_: Exception) {
        }
        stopSelf()
    }

    override fun onDestroy() {
        stopOnWorker("destroyed")
        super.onDestroy()
    }
}
