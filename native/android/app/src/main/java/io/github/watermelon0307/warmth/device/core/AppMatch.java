package io.github.watermelon0307.warmth.device.core;

import java.text.Normalizer;
import java.util.List;
import java.util.Locale;

/**
 * 「幫我開小紅書」：用名字找這支手機裝好的 App。先比完全一樣，再比開頭，再比包含；
 * 全形半形、大小寫、空白都不管。找不到回 -1（不要亂開一個差不多的）。純 Java。
 */
public final class AppMatch {

    public static final class Entry {
        public final String label;
        public final String pkg;

        public Entry(String label, String pkg) {
            this.label = label == null ? "" : label;
            this.pkg = pkg == null ? "" : pkg;
        }
    }

    private AppMatch() {}

    public static String norm(String s) {
        if (s == null) return "";
        String n = Normalizer.normalize(s, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT);
        return n.replaceAll("[\\s·・\\-_.:：]", "");
    }

    public static int best(List<Entry> apps, String query) {
        String q = norm(query);
        if (q.isEmpty()) return -1;
        for (int i = 0; i < apps.size(); i++) if (apps.get(i).pkg.equalsIgnoreCase(query.trim())) return i;
        int starts = -1, contains = -1;
        for (int i = 0; i < apps.size(); i++) {
            String l = norm(apps.get(i).label);
            if (l.isEmpty()) continue;
            if (l.equals(q)) return i;
            if (starts < 0 && l.startsWith(q)) starts = i;
            if (contains < 0 && q.length() >= 2 && l.contains(q)) contains = i;
        }
        return starts >= 0 ? starts : contains;
    }
}
