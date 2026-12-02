package io.github.watermelon0307.warmth.device;

import android.app.Notification;
import android.app.RemoteInput;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Parcelable;
import android.provider.Settings;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import com.getcapacitor.JSObject;
import io.github.watermelon0307.warmth.device.core.NotifStore;
import java.util.Map;

/**
 * 她在系統「通知存取權」打開餘溫之後，系統會把每一則通知交給這裡。
 * 只留下她在「這台手機」勾選的 App、而且頁面的「看別的 App 的通知」開著的時候；其他的一律不看、不存。
 * 收下的只放記憶體（Hub.notifs），最多 50 則、24 小時。
 */
public class WarmthNotificationListener extends NotificationListenerService {

    static volatile boolean connected = false;

    @Override
    public void onListenerConnected() {
        connected = true;
    }

    @Override
    public void onListenerDisconnected() {
        connected = false;
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        try {
            handle(sbn);
        } catch (Throwable t) { /* 一則通知解析失敗不影響其他 */ }
    }

    @Override
    public void onNotificationRemoved(StatusBarNotification sbn) {
        // 她自己滑掉的通知，TA 也不用再看到
        if (sbn != null) Hub.notifs.remove(sbn.getKey());
    }

    private void handle(StatusBarNotification sbn) {
        if (sbn == null || getPackageName().equals(sbn.getPackageName())) return;
        Context c = getApplicationContext();
        if (!Prefs.notifEnabled(c)) return;
        Map<String, String> allowed = Prefs.notifAllowed(c);
        String pkg = sbn.getPackageName();
        if (!allowed.containsKey(pkg)) return;
        Notification n = sbn.getNotification();
        if (n == null) return;
        if ((n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;            // 群組摘要「3 則新訊息」不要
        if ((n.flags & Notification.FLAG_ONGOING_EVENT) != 0) return;            // 音樂播放、下載進度這類常駐的不要
        if (Notification.CATEGORY_PROGRESS.equals(n.category) || Notification.CATEGORY_TRANSPORT.equals(n.category)) return;

        Bundle ex = n.extras;
        String title = str(ex.getCharSequence(Notification.EXTRA_TITLE));
        String text = lastMessage(ex);
        if (text.isEmpty()) text = str(ex.getCharSequence(Notification.EXTRA_BIG_TEXT));
        if (text.isEmpty()) text = str(ex.getCharSequence(Notification.EXTRA_TEXT));
        if (title.isEmpty() && text.isEmpty()) return;

        NotifStore.Item it = new NotifStore.Item(
            sbn.getKey(), pkg, allowed.get(pkg), label(pkg),
            NotifStore.clip(title, 60), NotifStore.clip(text, 500),
            sbn.getPostTime(), replyAction(n));
        Hub.notifs.put(it, System.currentTimeMillis());

        JSObject o = WarmthDevicePlugin.notifJson(it);
        Hub.emit("notification", o);
    }

    /** 聊天 App 常用 MessagingStyle：拿最後一則訊息的文字（含寄件人） */
    private static String lastMessage(Bundle ex) {
        Parcelable[] msgs = ex.getParcelableArray(Notification.EXTRA_MESSAGES);
        if (msgs == null || msgs.length == 0) return "";
        Object last = msgs[msgs.length - 1];
        if (!(last instanceof Bundle)) return "";
        Bundle b = (Bundle) last;
        String t = str(b.getCharSequence("text"));
        String who = str(b.getCharSequence("sender"));
        return who.isEmpty() ? t : who + "：" + t;
    }

    /** 找通知上的「回覆」：有可以自由打字的 RemoteInput 的那個動作 */
    static Notification.Action replyAction(Notification n) {
        if (n.actions == null) return null;
        Notification.Action fallback = null;
        for (Notification.Action a : n.actions) {
            RemoteInput[] ri = a.getRemoteInputs();
            if (ri == null || ri.length == 0 || a.actionIntent == null) continue;
            boolean free = false;
            for (RemoteInput r : ri) if (r.getAllowFreeFormInput()) free = true;
            if (!free) continue;
            if (Build.VERSION.SDK_INT >= 28 && a.getSemanticAction() == Notification.Action.SEMANTIC_ACTION_REPLY) return a;
            if (fallback == null) fallback = a;
        }
        return fallback;
    }

    private String label(String pkg) {
        try {
            PackageManager pm = getPackageManager();
            ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
            return String.valueOf(pm.getApplicationLabel(ai));
        } catch (Exception e) {
            return pkg;
        }
    }

    private static String str(CharSequence cs) { return cs == null ? "" : cs.toString().trim(); }

    /** 系統設定裡有沒有打開「通知存取權」 */
    static boolean granted(Context c) {
        if (Build.VERSION.SDK_INT >= 27) {
            android.app.NotificationManager nm = (android.app.NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            return nm != null && nm.isNotificationListenerAccessGranted(new ComponentName(c, WarmthNotificationListener.class));
        }
        String flat = Settings.Secure.getString(c.getContentResolver(), "enabled_notification_listeners");
        if (flat == null) return false;
        ComponentName me = new ComponentName(c, WarmthNotificationListener.class);
        for (String s : flat.split(":")) {
            ComponentName cn = ComponentName.unflattenFromString(s);
            if (me.equals(cn)) return true;
        }
        return false;
    }

    /** 打開系統設定：Android 11 起可以直接到餘溫這一項 */
    static Intent settingsIntent(Context c) {
        if (Build.VERSION.SDK_INT >= 30) {
            Intent i = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS);
            i.putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, new ComponentName(c, WarmthNotificationListener.class).flattenToString());
            return i;
        }
        return new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
    }
}
