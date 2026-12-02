package io.github.watermelon0307.warmth.device;

import android.content.Context;
import android.content.SharedPreferences;
import io.github.watermelon0307.warmth.device.core.NudgeLogic;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 這支手機上的小設定（只存設定，不存任何通知內容、截圖）：
 * 哪些 App 的通知可以給 TA 看、提醒放下手機的規則、泡泡停在哪裡。
 */
final class Prefs {

    private static final String FILE = "warmth_device";

    private Prefs() {}

    static SharedPreferences sp(Context c) { return c.getApplicationContext().getSharedPreferences(FILE, Context.MODE_PRIVATE); }

    /* ---------- 通知 ---------- */

    /** 頁面上的「看別的 App 的通知」開關（關著時通知一則都不收） */
    static boolean notifEnabled(Context c) { return sp(c).getBoolean("notif.enabled", false); }

    /** 套件名 → 餘溫的 App id */
    static Map<String, String> notifAllowed(Context c) {
        Map<String, String> m = new HashMap<>();
        try {
            JSONObject o = new JSONObject(sp(c).getString("notif.allowed", "{}"));
            Iterator<String> it = o.keys();
            while (it.hasNext()) {
                String k = it.next();
                m.put(k, o.optString(k, k));
            }
        } catch (Exception e) { /* 壞掉就當沒有 */ }
        return m;
    }

    static void setNotif(Context c, boolean enabled, Map<String, String> allowed) {
        sp(c).edit().putBoolean("notif.enabled", enabled).putString("notif.allowed", new JSONObject(allowed).toString()).apply();
    }

    /* ---------- 提醒放下手機 ---------- */

    static List<NudgeLogic.Rule> nudgeRules(Context c) {
        List<NudgeLogic.Rule> out = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(sp(c).getString("nudge.rules", "[]"));
            for (int i = 0; i < a.length(); i++) {
                JSONObject r = a.getJSONObject(i);
                out.add(new NudgeLogic.Rule(r.optString("app"), strings(r.optJSONArray("pkgs")), r.optInt("afterMin", 45), r.optString("characterId"), r.optString("name"), strings(r.optJSONArray("lines"))));
            }
        } catch (Exception e) { /* 壞掉就當沒有 */ }
        return out;
    }

    static String nudgeRulesJson(Context c) { return sp(c).getString("nudge.rules", "[]"); }

    static void setNudge(Context c, JSONArray rules, boolean preview, boolean overlay) {
        sp(c).edit().putString("nudge.rules", rules.toString()).putBoolean("nudge.preview", preview).putBoolean("nudge.overlay", overlay).apply();
    }

    static boolean nudgePreview(Context c) { return sp(c).getBoolean("nudge.preview", false); }

    static boolean nudgeOverlay(Context c) { return sp(c).getBoolean("nudge.overlay", false); }

    static Map<String, Long> nudgeLast(Context c) {
        Map<String, Long> m = new HashMap<>();
        try {
            JSONObject o = new JSONObject(sp(c).getString("nudge.last", "{}"));
            Iterator<String> it = o.keys();
            while (it.hasNext()) {
                String k = it.next();
                m.put(k, o.optLong(k));
            }
        } catch (Exception e) { /* 略過 */ }
        return m;
    }

    static void setNudgeLast(Context c, Map<String, Long> m) { sp(c).edit().putString("nudge.last", new JSONObject(m).toString()).apply(); }

    static long nudgeCheckedAt(Context c) { return sp(c).getLong("nudge.checkedAt", 0); }

    static void setNudgeCheckedAt(Context c, long t) { sp(c).edit().putLong("nudge.checkedAt", t).apply(); }

    /* ---------- 泡泡位置 ---------- */

    static int bubbleY(Context c, int def) { return sp(c).getInt("bubble.y", def); }

    static boolean bubbleLeft(Context c) { return sp(c).getBoolean("bubble.left", false); }

    static void setBubble(Context c, boolean left, int y) { sp(c).edit().putBoolean("bubble.left", left).putInt("bubble.y", y).apply(); }

    static List<String> strings(JSONArray a) {
        List<String> out = new ArrayList<>();
        if (a == null) return out;
        for (int i = 0; i < a.length(); i++) {
            String s = a.optString(i, "").trim();
            if (!s.isEmpty()) out.add(s);
        }
        return out;
    }
}
