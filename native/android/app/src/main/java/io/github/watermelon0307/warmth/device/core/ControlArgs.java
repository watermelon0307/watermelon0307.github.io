package io.github.watermelon0307.warmth.device.core;

import java.io.UnsupportedEncodingException;
import java.net.URLEncoder;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;

/**
 * WARMTH Remote（PhoneControl）的參數處理：時間、音量、設定頁、連結。純 Java，不碰 Android，單元測試在 app/src/test。
 * 頁面（yw-phone-tools.js）已經檢查過一次；原生這邊再檢查一次，不相信傳進來的東西。
 */
public final class ControlArgs {

    private ControlArgs() {}

    /** "07:30" → {7, 30}；不對回 null */
    public static int[] time(String s) {
        if (s == null) return null;
        String[] p = s.trim().replace('：', ':').split(":");
        if (p.length != 2) return null;
        try {
            int h = Integer.parseInt(p[0].trim()), m = Integer.parseInt(p[1].trim());
            if (h < 0 || h > 23 || m < 0 || m > 59) return null;
            return new int[] { h, m };
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static final DateTimeFormatter DT = DateTimeFormatter.ofPattern("uuuu-MM-dd HH:mm").withResolverStyle(ResolverStyle.STRICT);

    /** "2026-12-24 19:00"（這支手機的時區）→ 毫秒；不對回 -1（12 月 32 日這種也算不對） */
    public static long dateTime(String s, ZoneId zone) {
        if (s == null) return -1;
        try {
            return LocalDateTime.parse(s.trim(), DT).atZone(zone).toInstant().toEpochMilli();
        } catch (DateTimeParseException e) {
            return -1;
        }
    }

    /** 0–100 的百分比 → 系統的音量格數（0…max），四捨五入、超出範圍就夾住 */
    public static int volumeIndex(int percent, int max) {
        if (max <= 0) return 0;
        int p = Math.max(0, Math.min(100, percent));
        return Math.max(0, Math.min(max, Math.round(p * max / 100f)));
    }

    public static int volumePercent(int index, int max) {
        if (max <= 0) return 0;
        return Math.max(0, Math.min(100, Math.round(index * 100f / max)));
    }

    public static int clamp(int v, int lo, int hi) {
        return Math.max(lo, Math.min(hi, v));
    }

    /**
     * 可以打開的系統設定頁 → Intent 的 action。清單以外的（開發人員選項、裝置管理員、無障礙、安裝不明應用程式…）一律回 null：不由 TA 打開。
     * "餘溫" 回 "app"（這個 App 自己的設定頁，呼叫的人另外處理）。
     */
    public static String settingsAction(String page) {
        if (page == null) return null;
        switch (page.trim()) {
            case "WiFi": return "android.settings.WIFI_SETTINGS";
            case "藍牙": return "android.settings.BLUETOOTH_SETTINGS";
            case "顯示": return "android.settings.DISPLAY_SETTINGS";
            case "聲音": return "android.settings.SOUND_SETTINGS";
            case "電池": return "android.intent.action.POWER_USAGE_SUMMARY";
            case "日期與時間": return "android.settings.DATE_SETTINGS";
            case "通知": return "android.settings.APP_NOTIFICATION_SETTINGS";
            case "餘溫": return "app";
            default: return null;
        }
    }

    /** 只收 https 網址（不收 http、intent:、javascript:、file:…） */
    public static boolean httpsUrl(String s) {
        if (s == null) return false;
        String t = s.trim();
        if (t.length() < 12 || t.length() > 500) return false;
        if (!t.regionMatches(true, 0, "https://", 0, 8)) return false;
        for (int i = 0; i < t.length(); i++) {
            char c = t.charAt(i);
            if (c <= ' ' || c == '"' || c == '<' || c == '>' || c == '`' || c == '\'') return false;
        }
        return t.indexOf('.', 8) > 8;
    }

    /** geo:0,0?q=目的地 */
    public static String geoUri(String to) {
        return "geo:0,0?q=" + enc(to);
    }

    /** 收件人只留數字、英文字母與 @.+-_（電話或電子郵件） */
    public static String recipient(String s) {
        if (s == null) return "";
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < s.length() && b.length() < 80; i++) {
            char c = s.charAt(i);
            if ((c >= '0' && c <= '9') || (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c == '@' || c == '.' || c == '+' || c == '-' || c == '_') b.append(c);
        }
        return b.toString();
    }

    public static String enc(String s) {
        try {
            return URLEncoder.encode(s == null ? "" : s, "UTF-8").replace("+", "%20");
        } catch (UnsupportedEncodingException e) {
            return "";
        }
    }
}
