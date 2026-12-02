package io.github.watermelon0307.warmth;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.DisplayMetrics;
import android.view.WindowManager;
import com.getcapacitor.JSObject;

/**
 * 截圖與一起看：系統規定螢幕錄製要在前景服務裡（狀態列會一直顯示正在分享），而且每次都要她在系統視窗同意。
 * - 截一張（ACTION_ONCE）：同意後等一下（讓系統視窗收起來）拿一張，送出後就停，什麼都不留。
 * - 一起看（ACTION_WATCH）：同意一次，之後每 intervalSec 秒看一眼；畫面沒變就不送；她回到餘溫、關螢幕、按暫停時不看。
 *   她隨時可以從通知、小泡泡、或系統的「停止分享」結束。畫面只在記憶體裡轉成 JPEG 交給頁面，不存檔。
 */
public class ScreenCaptureService extends Service {

    static final String ACTION_ONCE = "io.github.watermelon0307.warmth.capture.ONCE";
    static final String ACTION_WATCH = "io.github.watermelon0307.warmth.capture.WATCH";
    static final String ACTION_STOP = "io.github.watermelon0307.warmth.capture.STOP";
    static final String ACTION_PAUSE = "io.github.watermelon0307.warmth.capture.PAUSE";
    static final String ACTION_RESUME = "io.github.watermelon0307.warmth.capture.RESUME";
    static final String EXTRA_CODE = "code";
    static final String EXTRA_DATA = "data";
    static final String EXTRA_REQ = "req";
    static final String EXTRA_DELAY = "delayMs";
    static final String EXTRA_INTERVAL = "intervalSec";
    static final String EXTRA_NAME = "name";

    static final String CHANNEL = "warmth.capture";
    static final int NOTE_ID = 7301;

    /* 狀態（外掛、泡泡會讀） */
    static volatile boolean watching = false;
    static volatile boolean paused = false;
    static volatile long since = 0;
    static volatile int frames = 0;
    static volatile int intervalSec = 20;
    static volatile String watchName = "";
    private static volatile ScreenCaptureService self;

    private MediaProjection projection;
    private VirtualDisplay display;
    private ImageReader reader;
    private HandlerThread thread;
    private Handler handler;
    private long lastPrint;
    private boolean hasPrint;
    private boolean once;
    private boolean stopping;
    private String pendingReq;

    @Override
    public IBinder onBind(Intent intent) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (action == null) { stopSelf(); return START_NOT_STICKY; }
        switch (action) {
            case ACTION_STOP:
                finish();
                return START_NOT_STICKY;
            case ACTION_PAUSE:
            case ACTION_RESUME:
                paused = ACTION_PAUSE.equals(action);
                notifyState();
                return START_NOT_STICKY;
            case ACTION_ONCE:
            case ACTION_WATCH:
                start(intent, ACTION_WATCH.equals(action));
                return START_NOT_STICKY;
            default:
                return START_NOT_STICKY;
        }
    }

    private void start(Intent intent, boolean watch) {
        once = !watch;
        String req = intent.getStringExtra(EXTRA_REQ);
        // 一定要先變成前景服務，才能拿螢幕錄製（Android 14 的規定）
        try {
            Notification n = note(watch ? "正在和" + nameOr(intent.getStringExtra(EXTRA_NAME)) + "一起看" : "正在截一張畫面給 TA 看", watch ? "點這裡回餘溫；不想讓 TA 看了就按「結束」" : "截好就會停");
            if (Build.VERSION.SDK_INT >= 29) startForeground(NOTE_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
            else startForeground(NOTE_ID, n);
        } catch (Exception e) {
            fail(req, "error", "系統不讓餘溫開始螢幕分享：" + e.getMessage());
            stopSelf();
            return;
        }
        if (projection != null || thread != null) {   // 舊的先收掉（每次同意只能用一次）
            if (pendingReq != null && !pendingReq.equals(req)) fail(pendingReq, "busy", "上一張還沒截完就被新的取代了");
            cleanup(true);
        }
        stopping = false;
        pendingReq = once ? req : null;
        self = this;
        thread = new HandlerThread("warmth-capture");
        thread.start();
        handler = new Handler(thread.getLooper());
        try {
            MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);
            Intent data = Build.VERSION.SDK_INT >= 33 ? intent.getParcelableExtra(EXTRA_DATA, Intent.class) : intent.getParcelableExtra(EXTRA_DATA);
            projection = mpm.getMediaProjection(intent.getIntExtra(EXTRA_CODE, 0), data);
            if (projection == null) throw new IllegalStateException("沒有拿到螢幕分享");
            projection.registerCallback(new MediaProjection.Callback() {
                @Override
                public void onStop() {   // 她從系統的「停止分享」結束
                    if (handler != null) handler.post(() -> finish());
                }
            }, handler);
            int maxSide = watch ? 720 : 1280;
            Rect r = screen();
            float s = Math.min(1f, maxSide / (float) Math.max(r.width(), r.height()));
            int w = Math.max(2, Math.round(r.width() * s) & ~1), h = Math.max(2, Math.round(r.height() * s) & ~1);
            int dpi = Math.max(72, Math.round(getResources().getDisplayMetrics().densityDpi * s));
            reader = ImageReader.newInstance(w, h, PixelFormat.RGBA_8888, 2);
            display = projection.createVirtualDisplay("warmth-capture", w, h, dpi, DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, reader.getSurface(), null, handler);
        } catch (Exception e) {
            fail(req, "error", "螢幕分享沒有開始：" + e.getMessage());
            finish();
            return;
        }
        if (watch) {
            watching = true;
            paused = false;
            since = System.currentTimeMillis();
            frames = 0;
            intervalSec = Math.max(8, Math.min(300, intent.getIntExtra(EXTRA_INTERVAL, 20)));
            watchName = nameOr(intent.getStringExtra(EXTRA_NAME));
            hasPrint = false;
            notifyState();
            handler.postDelayed(tick, 1500);
        } else {
            long delay = Math.max(300, Math.min(4000, intent.getLongExtra(EXTRA_DELAY, 700)));
            handler.postDelayed(() -> grabOnce(req, 0), delay);
        }
    }

    /** 截一張：第一張畫面可能還沒來，最多等 3 秒 */
    private void grabOnce(String req, int tries) {
        Image img = null;
        try {
            img = reader == null ? null : reader.acquireLatestImage();
            if (img == null) {
                if (tries < 20) { handler.postDelayed(() -> grabOnce(req, tries + 1), 150); return; }
                fail(req, "error", "沒有拿到畫面，再試一次");
            } else {
                Bitmap b = ImageUtil.fromImage(img);
                img.close();
                img = null;
                deliver(req, b, "capture");
            }
        } catch (Exception e) {
            fail(req, "error", "截圖失敗：" + e.getMessage());
        } finally {
            if (img != null) img.close();
        }
        if (once) finish();
    }

    /** 一起看時，泡泡上按「給 TA 看這個畫面」：直接用正在分享的畫面，不用再問一次 */
    static boolean grabNow(String req) {
        ScreenCaptureService s = self;
        if (s == null || !watching || paused || s.handler == null) return false;   // 暫停中不看
        s.handler.post(() -> {
            Image img = null;
            try {
                img = s.reader.acquireLatestImage();
                if (img == null) { s.fail(req, "busy", "畫面還沒準備好，等一下再按"); return; }
                s.deliver(req, ImageUtil.fromImage(img), "watch");
            } catch (Exception e) {
                s.fail(req, "error", "截圖失敗：" + e.getMessage());
            } finally {
                if (img != null) img.close();
            }
        });
        return true;
    }

    private void deliver(String req, Bitmap b, String source) {
        if (req != null && req.equals(pendingReq)) pendingReq = null;
        Bitmap sm = ImageUtil.scale(b, 1280);
        JSObject o = new JSObject();
        o.put("image", ImageUtil.dataUrl(sm, 75));
        o.put("w", sm.getWidth());
        o.put("h", sm.getHeight());
        o.put("source", source);
        o.put("at", System.currentTimeMillis());
        if (sm != b) sm.recycle();
        b.recycle();
        Hub.CaptureCallback cb = req == null ? null : Hub.captures.remove(req);
        if (cb != null) cb.done(o, null, null);
    }

    private void fail(String req, String code, String text) {
        if (req != null && req.equals(pendingReq)) pendingReq = null;
        Hub.CaptureCallback cb = req == null ? null : Hub.captures.remove(req);
        if (cb != null) cb.done(null, code, text);
    }

    /** 一起看：每 intervalSec 秒看一眼 */
    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            if (!watching || reader == null) return;
            Image img = null;
            try {
                img = reader.acquireLatestImage();   // 沒有新畫面（畫面沒動）就是 null
                if (img != null && !paused && !Hub.appVisible && screenOn()) {
                    Bitmap b = ImageUtil.fromImage(img);
                    img.close();
                    img = null;
                    long fp = ImageUtil.fingerprint(b);
                    boolean same = hasPrint && ImageUtil.distance(fp, lastPrint) <= 3;
                    lastPrint = fp;
                    hasPrint = true;
                    if (!same) {
                        frames++;
                        JSObject o = new JSObject();
                        o.put("type", "frame");
                        o.put("image", ImageUtil.dataUrl(b, 60));
                        o.put("w", b.getWidth());
                        o.put("h", b.getHeight());
                        o.put("at", System.currentTimeMillis());
                        o.put("n", frames);
                        Hub.emit("watch", o);
                    }
                    b.recycle();
                }
            } catch (Exception e) {
                /* 這一眼失敗就等下一眼 */
            } finally {
                if (img != null) img.close();
            }
            if (watching && handler != null) handler.postDelayed(this, intervalSec * 1000L);
        }
    };

    private boolean screenOn() {
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        return pm == null || pm.isInteractive();
    }

    private void notifyState() {
        if (watching) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.notify(NOTE_ID, note(paused ? "一起看暫停中" : "正在和" + watchName + "一起看", paused ? "TA 現在不會看畫面；按「繼續」再一起看" : "TA 每 " + intervalSec + " 秒看一眼；點這裡回餘溫"));
        }
        JSObject o = new JSObject();
        o.put("type", "state");
        o.put("running", watching);
        o.put("paused", paused);
        o.put("since", since);
        o.put("frames", frames);
        Hub.emit("watch", o);
        Overlay.post(this, ov -> ov.watchState(watching, paused, watchName));
    }

    private void finish() {
        if (stopping) return;   // 系統的 onStop 和我們自己停，只收一次
        stopping = true;
        if (pendingReq != null) fail(pendingReq, "error", "螢幕分享中途停了，這次沒有截到");
        boolean was = watching;
        cleanup(true);
        if (was || once) {
            JSObject o = new JSObject();
            o.put("type", "state");
            o.put("running", false);
            o.put("paused", false);
            o.put("frames", frames);
            Hub.emit("watch", o);
        }
        Overlay.post(this, ov -> ov.watchState(false, false, watchName));
        try {
            if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE);
        } catch (Exception e) { /* 略過 */ }
        stopSelf();
    }

    private void cleanup(boolean all) {
        watching = false;
        paused = false;
        try { if (display != null) display.release(); } catch (Exception e) { /* 略過 */ }
        try { if (reader != null) reader.close(); } catch (Exception e) { /* 略過 */ }
        try { if (projection != null) projection.stop(); } catch (Exception e) { /* 略過 */ }
        display = null;
        reader = null;
        projection = null;
        if (all) {
            if (thread != null) thread.quitSafely();
            thread = null;
            handler = null;
            self = null;
        }
    }

    /** 她把餘溫從最近使用的 App 滑掉：頁面不在了，畫面沒人接，就停 */
    @Override
    public void onTaskRemoved(Intent rootIntent) {
        if (watching) finish();
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        if (watching || projection != null) {
            cleanup(true);
            JSObject o = new JSObject();
            o.put("type", "state");
            o.put("running", false);
            Hub.emit("watch", o);
        }
        super.onDestroy();
    }

    private Rect screen() {
        WindowManager wm = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
        if (Build.VERSION.SDK_INT >= 30) return wm.getMaximumWindowMetrics().getBounds();
        DisplayMetrics dm = new DisplayMetrics();
        wm.getDefaultDisplay().getRealMetrics(dm);
        return new Rect(0, 0, dm.widthPixels, dm.heightPixels);
    }

    private static String nameOr(String n) { return n == null || n.trim().isEmpty() ? "TA" : n.trim(); }

    static void ensureChannel(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || nm.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, "一起看與截圖", NotificationManager.IMPORTANCE_LOW);
        ch.setDescription("螢幕正在分享給 TA 時，這則通知會一直在，方便妳隨時結束");
        ch.setShowBadge(false);
        nm.createNotificationChannel(ch);
    }

    private Notification note(String title, String text) {
        ensureChannel(this);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
        b.setSmallIcon(R.drawable.ic_stat_warmth)
            .setColor(0xFFAEC8F5)
            .setContentTitle(title)
            .setContentText(text)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(Links.openApp(this, "warmth://watch"));
        if (watching) {
            b.addAction(new Notification.Action.Builder(null, paused ? "繼續" : "暫停", self(paused ? ACTION_RESUME : ACTION_PAUSE)).build());
            b.addAction(new Notification.Action.Builder(null, "結束", self(ACTION_STOP)).build());
        }
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }

    private PendingIntent self(String action) {
        Intent i = new Intent(this, ScreenCaptureService.class).setAction(action);
        return PendingIntent.getService(this, action.hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** 從外面（泡泡、外掛）控制 */
    static void command(Context c, String action) {
        if (!watching && !ACTION_STOP.equals(action)) return;
        try {
            c.startService(new Intent(c, ScreenCaptureService.class).setAction(action));
        } catch (Exception e) { /* 服務已經不在 */ }
    }
}
