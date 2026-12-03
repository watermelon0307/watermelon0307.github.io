package io.github.watermelon0307.warmth.device;

import com.getcapacitor.JSObject;
import io.github.watermelon0307.warmth.device.core.NotifStore;
import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.List;

/**
 * 原生各元件（通知監聽、懸浮泡泡、提醒工作）和外掛之間的小總機。
 * 頁面沒開（外掛不在）時，事件就丟掉；分享進來的東西例外，先排著等頁面來拿。
 */
final class Hub {

    private static WeakReference<WarmthDevicePlugin> plugin = new WeakReference<>(null);

    /** 她允許的 App 的通知（只在記憶體） */
    static final NotifStore notifs = new NotifStore();

    /** 分享進來、頁面還沒拿走的 */
    private static final List<JSObject> pendingShares = new ArrayList<>();

    /** 餘溫自己是不是正在畫面最上面 */
    static volatile boolean appVisible = false;

    private Hub() {}

    static void attach(WarmthDevicePlugin p) { plugin = new WeakReference<>(p); }

    static WarmthDevicePlugin plugin() { return plugin.get(); }

    static void emit(String type, JSObject data) {
        WarmthDevicePlugin p = plugin.get();
        if (p != null) p.emit(type, data);
    }

    static synchronized void queueShare(JSObject item) {
        pendingShares.add(item);
        while (pendingShares.size() > 10) pendingShares.remove(0);
    }

    static synchronized List<JSObject> drainShares() {
        List<JSObject> out = new ArrayList<>(pendingShares);
        pendingShares.clear();
        return out;
    }
}
