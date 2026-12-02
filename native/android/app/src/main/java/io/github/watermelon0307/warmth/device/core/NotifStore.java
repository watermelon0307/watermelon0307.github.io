package io.github.watermelon0307.warmth.device.core;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 她允許的 App 的通知：只放在記憶體（App 關掉就沒了），最多 50 則、24 小時。
 * 不寫進硬碟、不上傳；TA 只有在頁面叫 recent() 的那一次看得到。純 Java。
 */
public final class NotifStore {

    public static final int MAX = 50;
    public static final long KEEP_MS = 24L * 3600_000L;

    public static final class Item {
        public final String key;
        public final String pkg;
        public final String app;       // 餘溫的 App id；不在清單裡就是套件名
        public final String appName;
        public final String title;
        public final String text;
        public final long at;
        public final boolean canReply;
        /** 回覆用的系統物件（Notification.Action）；純 Java 這邊不碰它 */
        public final Object reply;
        public boolean replied;

        public Item(String key, String pkg, String app, String appName, String title, String text, long at, Object reply) {
            this.key = key;
            this.pkg = pkg;
            this.app = app;
            this.appName = appName;
            this.title = title == null ? "" : title;
            this.text = text == null ? "" : text;
            this.at = at;
            this.reply = reply;
            this.canReply = reply != null;
        }
    }

    private final LinkedHashMap<String, Item> items = new LinkedHashMap<>();

    public synchronized void put(Item it, long now) {
        items.remove(it.key);          // 同一則更新了（聊天 App 會一直改同一則）：移到最新
        items.put(it.key, it);
        trim(now);
    }

    public synchronized Item get(String key) { return items.get(key); }

    public synchronized void remove(String key) { items.remove(key); }

    public synchronized void clear() { items.clear(); }

    public synchronized int size() { return items.size(); }

    /** 新到舊；app 是空字串就全部（只會有她允許的 App） */
    public synchronized List<Item> recent(String app, long since, int limit, long now) {
        trim(now);
        List<Item> all = new ArrayList<>(items.values());
        List<Item> out = new ArrayList<>();
        for (int i = all.size() - 1; i >= 0 && out.size() < limit; i--) {
            Item it = all.get(i);
            if (it.at < since) continue;
            if (app != null && !app.isEmpty() && !app.equals(it.app) && !app.equals(it.pkg)) continue;
            out.add(it);
        }
        return out;
    }

    /** 她把某個 App 從允許清單拿掉：那個 App 已經收著的也一起丟掉 */
    public synchronized void keepOnly(Map<String, String> allowedPkgToApp) {
        Iterator<Map.Entry<String, Item>> it = items.entrySet().iterator();
        while (it.hasNext()) if (!allowedPkgToApp.containsKey(it.next().getValue().pkg)) it.remove();
    }

    private void trim(long now) {
        Iterator<Map.Entry<String, Item>> it = items.entrySet().iterator();
        while (it.hasNext()) if (now - it.next().getValue().at > KEEP_MS) it.remove();
        while (items.size() > MAX) {
            Iterator<String> k = items.keySet().iterator();
            k.next();
            k.remove();
        }
    }

    /** 給模型的文字要短：一則最多 n 個字 */
    public static String clip(String s, int n) { return NudgeLogic.clip(s, n); }
}
