package io.github.watermelon0307.warmth.device;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import io.github.watermelon0307.warmth.MainActivity;
import io.github.watermelon0307.warmth.R;

/**
 * 點通知、點泡泡回到餘溫：都帶一個 App 自己的網址（io.github.watermelon0307.warmth://…，跟 App 內登入回跳用同一個已註冊的 scheme），
 * 頁面收到 deeplink 事件再決定開哪一頁（yw-device-android.js 的 openTarget）。
 */
final class Links {

    /** strings.xml 的 custom_url_scheme（AndroidManifest 已經註冊） */
    static final String SCHEME = "io.github.watermelon0307.warmth";

    private Links() {}

    /** 例：url("nudge?app=douyin") → io.github.watermelon0307.warmth://nudge?app=douyin */
    static String url(String pathAndQuery) { return SCHEME + "://" + pathAndQuery; }

    static Intent intent(Context c, String url) {
        Intent i = new Intent(c, MainActivity.class);
        i.setAction(Intent.ACTION_VIEW);
        if (url != null) i.setData(Uri.parse(url));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        return i;
    }

    static PendingIntent openApp(Context c, String url) {
        return PendingIntent.getActivity(c, url == null ? 0 : url.hashCode(), intent(c, url), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static final String CHANNEL = "warmth.general";

    /** 回餘溫的小通知（點了泡泡的「給 TA 看這個畫面」、系統又不讓餘溫自己跳回來時） */
    static void notifyReturn(Context c, String text, String url) {
        android.app.NotificationManager nm = (android.app.NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (android.os.Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
            nm.createNotificationChannel(new android.app.NotificationChannel(CHANNEL, "餘溫", android.app.NotificationManager.IMPORTANCE_DEFAULT));
        }
        android.app.Notification.Builder b = android.os.Build.VERSION.SDK_INT >= 26 ? new android.app.Notification.Builder(c, CHANNEL) : new android.app.Notification.Builder(c);
        b.setSmallIcon(R.drawable.ic_stat_warmth).setColor(0xFFAEC8F5).setContentTitle("餘溫").setContentText(text)
            .setAutoCancel(true).setContentIntent(openApp(c, url));
        nm.notify(7304, b.build());
    }

    /** 從背景（泡泡、服務）叫餘溫回到前面；系統可能不允許（沒有懸浮權限時），就回 false */
    static boolean bringToFront(Context c, String url) {
        try {
            c.startActivity(intent(c, url));
            return true;
        } catch (Exception e) {
            return false;
        }
    }
}
