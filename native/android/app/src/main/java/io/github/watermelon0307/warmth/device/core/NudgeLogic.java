package io.github.watermelon0307.warmth.device.core;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Random;

/**
 * 「提醒妳放下手機」：她挑的 App 這一段連續用超過 afterMin 分鐘，就該提醒一次；
 * 同一條規則 45 分鐘內最多一次。句子是頁面（TA 的人設）先寫好的，這裡只挑一句。純 Java。
 */
public final class NudgeLogic {

    public static final long COOLDOWN_MS = 45L * 60_000L;
    /** 中間離開不到 3 分鐘（回個訊息又回來）算同一段 */
    public static final long GAP_MS = 3L * 60_000L;

    public static final class Rule {
        public final String app;          // 餘溫的 App id（douyin…）
        public final List<String> pkgs;   // 這個 App 可能的套件名（主程式＋極速版…）
        public final int afterMin;
        public final String characterId;
        public final String name;         // 角色名字，通知標題用
        public final List<String> lines;  // 提醒的句子（頁面先寫好）

        public Rule(String app, List<String> pkgs, int afterMin, String characterId, String name, List<String> lines) {
            this.app = app == null ? "" : app;
            this.pkgs = pkgs == null ? new ArrayList<String>() : pkgs;
            this.afterMin = Math.max(5, Math.min(600, afterMin));
            this.characterId = characterId == null ? "" : characterId;
            this.name = name == null || name.isEmpty() ? "TA" : name;
            this.lines = lines == null ? new ArrayList<String>() : lines;
        }

        public String key() { return app + "|" + characterId; }
    }

    public static final class Fire {
        public final Rule rule;
        public final String pkg;
        public final long minutes;
        public final String line;

        Fire(Rule rule, String pkg, long minutes, String line) {
            this.rule = rule;
            this.pkg = pkg;
            this.minutes = minutes;
            this.line = line;
        }
    }

    private NudgeLogic() {}

    public static List<Fire> due(List<Rule> rules, List<UsageCalc.Ev> events, long queryStart, long now, Map<String, Long> lastFired, Random rnd) {
        List<Fire> out = new ArrayList<>();
        for (Rule r : rules) {
            Long last = lastFired.get(r.key());
            if (last != null && now - last < COOLDOWN_MS) continue;
            for (String pkg : r.pkgs) {
                long ms = UsageCalc.currentSession(events, pkg, queryStart, now, GAP_MS);
                long min = ms / 60_000L;
                if (min >= r.afterMin) {
                    String line = r.lines.isEmpty() ? "" : r.lines.get(rnd.nextInt(r.lines.size()));
                    out.add(new Fire(r, pkg, min, line));
                    break;
                }
            }
        }
        return out;
    }

    /** 通知內文：沒開預覽就只說「某某想跟妳說句話」（鎖定畫面也只看得到這句） */
    public static String body(Fire f, boolean preview) {
        if (preview && f.line != null && !f.line.trim().isEmpty()) return clip(f.line.trim(), 120);
        return f.rule.name + "想跟妳說句話";
    }

    public static String clip(String s, int n) {
        if (s == null) return "";
        return s.codePointCount(0, s.length()) <= n ? s : s.substring(0, s.offsetByCodePoints(0, n - 1)) + "…";
    }
}
