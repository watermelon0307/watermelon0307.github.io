package io.github.watermelon0307.warmth.device.core;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 從系統的使用事件（UsageStatsManager.queryEvents）算出每個 App 在前景多久。
 * 純 Java、不碰 Android，單元測試直接跑。
 *
 * 為什麼不用 queryAndAggregateUsageStats：它的每日桶子對不齊「今天」，數字常常差很多；
 * 用事件自己加總最準（系統的「數位健康」也是這樣算）。
 */
public final class UsageCalc {

    /** 和 android.app.usage.UsageEvents.Event 的常數一樣 */
    public static final int RESUMED = 1;          // ACTIVITY_RESUMED（舊名 MOVE_TO_FOREGROUND）
    public static final int PAUSED = 2;           // ACTIVITY_PAUSED（舊名 MOVE_TO_BACKGROUND）
    public static final int SCREEN_OFF = 16;      // SCREEN_NON_INTERACTIVE
    public static final int KEYGUARD_SHOWN = 17;
    public static final int STOPPED = 23;         // ACTIVITY_STOPPED
    public static final int DEVICE_SHUTDOWN = 26;

    /** 一段連續使用不會超過這麼久（事件漏掉時避免算出一整天） */
    public static final long MAX_SESSION_MS = 6L * 3600_000L;

    public static final class Ev {
        public final String pkg;
        public final String cls;
        public final int type;
        public final long t;

        public Ev(String pkg, String cls, int type, long t) {
            this.pkg = pkg == null ? "" : pkg;
            this.cls = cls == null ? "" : cls;
            this.type = type;
            this.t = t;
        }
    }

    /** 一段前景時間 [start, end)；open＝到最後都還在前景 */
    public static final class Span {
        public final String pkg;
        public final long start;
        public final long end;
        public final boolean open;

        Span(String pkg, long start, long end, boolean open) {
            this.pkg = pkg;
            this.start = start;
            this.end = end;
            this.open = open;
        }
    }

    private UsageCalc() {}

    /**
     * 把事件變成一段一段的前景時間。events 要照時間排好（系統給的就是）。
     * queryStart 之前就已經在前景的 App（第一個事件是 PAUSED）從 queryStart 算起。
     */
    public static List<Span> spans(List<Ev> events, long queryStart, long now) {
        List<Span> out = new ArrayList<>();
        Map<String, Set<String>> resumed = new HashMap<>();
        Map<String, Long> since = new HashMap<>();
        Set<String> seen = new HashSet<>();
        for (Ev e : events) {
            if (e.type == SCREEN_OFF || e.type == KEYGUARD_SHOWN || e.type == DEVICE_SHUTDOWN) {
                for (String p : new ArrayList<>(since.keySet())) close(out, p, since, resumed, e.t);
                continue;
            }
            if (e.pkg.isEmpty()) continue;
            if (e.type == RESUMED) {
                seen.add(e.pkg);
                Set<String> s = resumed.get(e.pkg);
                if (s == null) resumed.put(e.pkg, s = new HashSet<>());
                if (s.isEmpty() && !since.containsKey(e.pkg)) since.put(e.pkg, e.t);
                s.add(e.cls);
            } else if (e.type == PAUSED || e.type == STOPPED) {
                Set<String> s = resumed.get(e.pkg);
                if (s == null || s.isEmpty()) {
                    // 查詢開始前就在前景、這是第一個看到的事件：從查詢開始算
                    if (!seen.contains(e.pkg) && e.type == PAUSED) {
                        seen.add(e.pkg);
                        add(out, e.pkg, queryStart, e.t, false);
                    }
                    continue;
                }
                s.remove(e.cls);
                if (s.isEmpty()) close(out, e.pkg, since, resumed, e.t);
            }
        }
        for (String p : new ArrayList<>(since.keySet())) {
            long st = since.get(p);
            if (now - st > MAX_SESSION_MS) add(out, p, st, st + MAX_SESSION_MS, false);
            else add(out, p, st, now, true);
        }
        return out;
    }

    private static void close(List<Span> out, String pkg, Map<String, Long> since, Map<String, Set<String>> resumed, long t) {
        Long st = since.remove(pkg);
        Set<String> s = resumed.get(pkg);
        if (s != null) s.clear();
        if (st != null) add(out, pkg, st, Math.min(t, st + MAX_SESSION_MS), false);
    }

    private static void add(List<Span> out, String pkg, long start, long end, boolean open) {
        if (end > start) out.add(new Span(pkg, start, end, open));
    }

    /** 每個 App 在 [from, to) 之間的前景毫秒數 */
    public static Map<String, Long> foreground(List<Ev> events, long queryStart, long from, long to, long now) {
        Map<String, Long> ms = new HashMap<>();
        for (Span s : spans(events, queryStart, now)) {
            long a = Math.max(s.start, from), b = Math.min(s.end, to);
            if (b > a) ms.put(s.pkg, (ms.containsKey(s.pkg) ? ms.get(s.pkg) : 0L) + (b - a));
        }
        return ms;
    }

    /**
     * 某個 App「這一段連續用了多久」（毫秒）：中間離開不到 gapMs（例如回個訊息）算同一段。
     * 現在已經不在前景、而且離開超過 gapMs，回傳 0。
     */
    public static long currentSession(List<Ev> events, String pkg, long queryStart, long now, long gapMs) {
        List<Span> mine = new ArrayList<>();
        for (Span s : spans(events, queryStart, now)) if (s.pkg.equals(pkg)) mine.add(s);
        if (mine.isEmpty()) return 0;
        Span last = mine.get(mine.size() - 1);
        if (!last.open && now - last.end > gapMs) return 0;
        long start = last.start;
        for (int i = mine.size() - 2; i >= 0; i--) {
            Span s = mine.get(i);
            if (start - s.end <= gapMs) start = s.start;
            else break;
        }
        long end = last.open ? now : last.end;
        return Math.max(0, end - start);
    }
}
