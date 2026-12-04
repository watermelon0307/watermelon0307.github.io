package io.github.watermelon0307.warmth.device;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.hardware.camera2.CameraAccessException;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.media.AudioManager;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.provider.AlarmClock;
import android.provider.CalendarContract;
import android.provider.Settings;
import android.view.KeyEvent;
import com.getcapacitor.JSObject;
import io.github.watermelon0307.warmth.device.core.ControlArgs;
import java.time.ZoneId;

/**
 * WARMTH Remote 的原生做法（網頁那邊是 yw-phone-tools.js）：用 Android 的正式 API 與 Intent 真的去做，做完回真的結果。
 *
 *   status()            每個工具這支手機現在能不能用（真的問系統：有沒有閃光燈、有沒有震動馬達、音量是不是固定的）
 *   run(tool, params)   回 { text, data, verified }；做不到丟 Fail(錯誤碼, 給她看的說明)
 *
 * verified=false：已經交給系統或別的 App（時鐘、行事曆、地圖、訊息），之後她存了沒有、送了沒有，這裡看不到，照實說。
 * 不做的事：不用無障礙服務替她點螢幕、不自己送出任何訊息、不打開清單以外的設定頁（見 docs/app/gui-agent-phase2.md）。
 */
final class PhoneControl {

    static final class Fail extends Exception {
        final String code;

        Fail(String code, String message) {
            super(message);
            this.code = code;
        }
    }

    private PhoneControl() {}

    private static JSObject st(String state, String reason) {
        JSObject o = new JSObject();
        o.put("state", state);
        o.put("reason", reason);
        return o;
    }

    static JSObject status(Context c) {
        JSObject t = new JSObject();
        t.put("device.getInfo", st("ready", ""));
        t.put("device.getBattery", st("ready", ""));
        t.put("app.openPage", st("ready", "用瀏覽器或對應的 App 打開；只開 https 網址"));
        String media = "送出系統的媒體按鍵：正在播音樂的那個 App（包括別的 App）會收到";
        t.put("media.play", st("ready", media));
        t.put("media.pause", st("ready", media));
        t.put("media.next", st("ready", media));
        t.put("media.previous", st("ready", media));
        AudioManager am = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
        t.put("media.setVolume", am == null || am.isVolumeFixed() ? st("no", "這台裝置的音量是固定的，改不了") : st("ready", "系統的媒體音量"));
        Vibrator v = vibrator(c);
        t.put("system.vibrate", v != null && v.hasVibrator() ? st("ready", "") : st("no", "這台裝置沒有震動馬達"));
        t.put("system.openSettings", st("ready", "只打開清單裡的設定頁；裡面的開關由妳自己按"));
        t.put("system.flashlight", torchCamera(c) != null ? st("ready", "") : st("no", "這台裝置沒有閃光燈"));
        t.put("alarm.create", st("ready", "交給系統的「時鐘」App 設鬧鐘"));
        t.put("timer.start", st("ready", "交給系統的「時鐘」App 計時"));
        t.put("calendar.create", st("ready", "打開行事曆的新增畫面，妳按儲存才會存"));
        t.put("navigation.open", st("ready", "打開地圖 App；要不要開始導航由妳按"));
        t.put("message.draft", st("ready", "打開訊息、郵件或分享選單的草稿；一定是妳自己按送出"));
        JSObject r = new JSObject();
        r.put("tools", t);
        return r;
    }

    static JSObject run(Context c, Activity a, String tool, JSObject p) throws Fail {
        if (p == null) p = new JSObject();
        switch (tool == null ? "" : tool) {
            case "device.getInfo": return info(c);
            case "device.getBattery": return battery(c);
            case "app.openPage": {
                String url = p.getString("url", "");
                if (!ControlArgs.httpsUrl(url)) throw new Fail("UNSUPPORTED", "只能打開 https:// 開頭的網址");
                start(c, a, new Intent(Intent.ACTION_VIEW, Uri.parse(url.trim())).addCategory(Intent.CATEGORY_BROWSABLE), "這個網址沒有 App 可以打開");
                return done("已打開；那一頁裡發生什麼，餘溫看不到", false);
            }
            case "media.play": return mediaKey(c, KeyEvent.KEYCODE_MEDIA_PLAY, "play");
            case "media.pause": return mediaKey(c, KeyEvent.KEYCODE_MEDIA_PAUSE, "pause");
            case "media.next": return mediaKey(c, KeyEvent.KEYCODE_MEDIA_NEXT, "next");
            case "media.previous": return mediaKey(c, KeyEvent.KEYCODE_MEDIA_PREVIOUS, "previous");
            case "media.setVolume": return volume(c, intOf(p, "level", -1));
            case "system.vibrate": return vibrate(c);
            case "system.flashlight": return torch(c, !"關".equals(p.getString("on", "開")));
            case "system.openSettings": return settings(c, a, p.getString("page", ""));
            case "alarm.create": return alarm(c, a, p);
            case "timer.start": return timer(c, a, p);
            case "calendar.create": return calendar(c, a, p);
            case "navigation.open": {
                String to = p.getString("to", "").trim();
                if (to.isEmpty()) throw new Fail("UNSUPPORTED", "沒有目的地");
                start(c, a, new Intent(Intent.ACTION_VIEW, Uri.parse(ControlArgs.geoUri(to))), "這支手機沒有地圖 App");
                return done("已打開地圖，目的地「" + to + "」；要不要開始導航由妳按", false);
            }
            case "message.draft": return draft(c, a, p);
            default: throw new Fail("UNSUPPORTED", "Android 的 App 版做不到這件事");
        }
    }

    /* ---------- 小工具 ---------- */

    private static JSObject done(String text, boolean verified) {
        JSObject r = new JSObject();
        r.put("text", text);
        r.put("verified", verified);
        r.put("data", new JSObject());
        return r;
    }

    private static int intOf(JSObject p, String key, int dflt) {
        try {
            Object v = p.opt(key);
            if (v instanceof Number) return ((Number) v).intValue();
            if (v instanceof String) return Integer.parseInt(((String) v).trim());
        } catch (NumberFormatException e) { /* 用預設值 */ }
        return dflt;
    }

    private static void start(Context c, Activity a, Intent i, String missing) throws Fail {
        try {
            if (a == null) i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            (a != null ? a : c).startActivity(i);
        } catch (ActivityNotFoundException e) {
            throw new Fail("UNSUPPORTED", missing);
        } catch (SecurityException e) {
            throw new Fail("DENIED", "系統沒有讓餘溫打開它");
        }
    }

    private static Vibrator vibrator(Context c) {
        if (Build.VERSION.SDK_INT >= 31) {
            VibratorManager vm = (VibratorManager) c.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            return vm == null ? null : vm.getDefaultVibrator();
        }
        return (Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE);
    }

    /** 有閃光燈的後鏡頭（沒有後鏡頭就任何一顆有閃光燈的）；沒有回 null */
    private static String torchCamera(Context c) {
        CameraManager cm = (CameraManager) c.getSystemService(Context.CAMERA_SERVICE);
        if (cm == null) return null;
        String any = null;
        try {
            for (String id : cm.getCameraIdList()) {
                CameraCharacteristics ch = cm.getCameraCharacteristics(id);
                Boolean flash = ch.get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
                if (flash == null || !flash) continue;
                Integer facing = ch.get(CameraCharacteristics.LENS_FACING);
                if (facing != null && facing == CameraCharacteristics.LENS_FACING_BACK) return id;
                if (any == null) any = id;
            }
        } catch (CameraAccessException | RuntimeException e) {
            return any;
        }
        return any;
    }

    /* ---------- 各個工具 ---------- */

    private static JSObject info(Context c) {
        JSObject d = new JSObject();
        d.put("os", "android");
        d.put("osVersion", Build.VERSION.RELEASE);
        d.put("sdk", Build.VERSION.SDK_INT);
        d.put("brand", Build.MANUFACTURER);
        d.put("model", Build.MODEL);
        String app = "";
        try {
            app = c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName;
        } catch (Exception e) { /* 讀不到版本就空著 */ }
        d.put("app", app);
        JSObject r = new JSObject();
        r.put("text", Build.MANUFACTURER + " " + Build.MODEL + "・Android " + Build.VERSION.RELEASE + "・餘溫 App " + app);
        r.put("data", d);
        return r;
    }

    private static JSObject battery(Context c) throws Fail {
        BatteryManager bm = (BatteryManager) c.getSystemService(Context.BATTERY_SERVICE);
        if (bm == null) throw new Fail("UNSUPPORTED", "這台裝置讀不到電量");
        int pct = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
        if (pct < 0 || pct > 100) throw new Fail("UNSUPPORTED", "這台裝置讀不到電量");
        boolean charging = bm.isCharging();
        JSObject d = new JSObject();
        d.put("level", pct);
        d.put("charging", charging);
        JSObject r = new JSObject();
        r.put("text", "電量 " + pct + "%" + (charging ? "，充電中" : "，沒有在充電"));
        r.put("data", d);
        return r;
    }

    /** 送出媒體按鍵，等一下再問系統「現在有沒有聲音在播」當作驗證（下一首、上一首驗證不了，照實說） */
    private static JSObject mediaKey(Context c, int code, String what) throws Fail {
        AudioManager am = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
        if (am == null) throw new Fail("UNSUPPORTED", "這台裝置沒有音訊服務");
        long now = SystemClock.uptimeMillis();
        am.dispatchMediaKeyEvent(new KeyEvent(now, now, KeyEvent.ACTION_DOWN, code, 0));
        am.dispatchMediaKeyEvent(new KeyEvent(now, now, KeyEvent.ACTION_UP, code, 0));
        SystemClock.sleep(600);
        boolean active = am.isMusicActive();
        JSObject d = new JSObject();
        d.put("playing", active);
        JSObject r = new JSObject();
        r.put("data", d);
        if ("play".equals(what)) {
            if (!active) throw new Fail("ERROR", "送出播放鍵了，但現在沒有任何 App 在播音樂（可能沒有 App 接手）");
            r.put("text", "音樂在播了");
        } else if ("pause".equals(what)) {
            if (active) throw new Fail("ERROR", "送出暫停鍵了，但還有聲音在播");
            r.put("text", "已暫停");
        } else {
            r.put("text", "送出「" + ("next".equals(what) ? "下一首" : "上一首") + "」了；有沒有換歌要看正在播的那個 App，這裡看不到");
            r.put("verified", false);
        }
        return r;
    }

    private static JSObject volume(Context c, int percent) throws Fail {
        if (percent < 0) throw new Fail("UNSUPPORTED", "音量要是 0 到 100");
        AudioManager am = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
        if (am == null || am.isVolumeFixed()) throw new Fail("UNSUPPORTED", "這台裝置的音量是固定的，改不了");
        int max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
        int want = ControlArgs.volumeIndex(percent, max);
        try {
            am.setStreamVolume(AudioManager.STREAM_MUSIC, want, AudioManager.FLAG_SHOW_UI);
        } catch (SecurityException e) {
            throw new Fail("DENIED", "系統沒有讓餘溫改音量（可能開著勿擾模式）");
        }
        int got = am.getStreamVolume(AudioManager.STREAM_MUSIC);   // 做完再讀一次真的音量
        int gotPct = ControlArgs.volumePercent(got, max);
        if (got != want) throw new Fail("ERROR", "音量沒有改成（現在是 " + gotPct + "%）");
        JSObject d = new JSObject();
        d.put("level", gotPct);
        JSObject r = new JSObject();
        r.put("text", "媒體音量調到 " + gotPct + "%");
        r.put("data", d);
        return r;
    }

    private static JSObject vibrate(Context c) throws Fail {
        Vibrator v = vibrator(c);
        if (v == null || !v.hasVibrator()) throw new Fail("UNSUPPORTED", "這台裝置沒有震動馬達");
        v.vibrate(VibrationEffect.createOneShot(220, VibrationEffect.DEFAULT_AMPLITUDE));
        return done("已請手機震動；開著勿擾或省電模式時可能不會動", false);
    }

    private static JSObject torch(Context c, boolean on) throws Fail {
        CameraManager cm = (CameraManager) c.getSystemService(Context.CAMERA_SERVICE);
        String id = torchCamera(c);
        if (cm == null || id == null) throw new Fail("UNSUPPORTED", "這台裝置沒有閃光燈");
        try {
            cm.setTorchMode(id, on);
        } catch (CameraAccessException e) {
            throw new Fail("BUSY", "閃光燈現在不能用（相機正被別的 App 用著）");
        } catch (RuntimeException e) {
            throw new Fail("DENIED", "系統沒有讓餘溫控制閃光燈");
        }
        JSObject d = new JSObject();
        d.put("on", on);
        JSObject r = new JSObject();
        r.put("text", on ? "手電筒開了" : "手電筒關了");
        r.put("data", d);
        return r;
    }

    private static JSObject settings(Context c, Activity a, String page) throws Fail {
        String action = ControlArgs.settingsAction(page);
        if (action == null) throw new Fail("UNSUPPORTED", "這個設定頁不在可以打開的清單裡");
        Intent i;
        if ("app".equals(action)) i = Brand.appDetails(c);
        else {
            i = new Intent(action);
            if (Settings.ACTION_APP_NOTIFICATION_SETTINGS.equals(action)) i.putExtra(Settings.EXTRA_APP_PACKAGE, c.getPackageName());
        }
        start(c, a, i, "這支手機打不開那個設定頁");
        return done("打開了系統設定的「" + page + "」；裡面的開關由妳自己按", true);
    }

    private static JSObject alarm(Context c, Activity a, JSObject p) throws Fail {
        int[] t = ControlArgs.time(p.getString("time", ""));
        if (t == null) throw new Fail("UNSUPPORTED", "時間格式不對");
        String label = p.getString("label", "");
        Intent i = new Intent(AlarmClock.ACTION_SET_ALARM)
            .putExtra(AlarmClock.EXTRA_HOUR, t[0])
            .putExtra(AlarmClock.EXTRA_MINUTES, t[1])
            .putExtra(AlarmClock.EXTRA_MESSAGE, label == null || label.isEmpty() ? "餘溫" : label)
            .putExtra(AlarmClock.EXTRA_SKIP_UI, true);
        start(c, a, i, "這支手機沒有可以設鬧鐘的時鐘 App");
        return done(String.format(java.util.Locale.ROOT, "已交給「時鐘」設 %02d:%02d 的鬧鐘；有沒有設成請到時鐘 App 看一眼，餘溫讀不到它的鬧鐘清單", t[0], t[1]), false);
    }

    private static JSObject timer(Context c, Activity a, JSObject p) throws Fail {
        int m = intOf(p, "minutes", 0);
        if (m < 1 || m > 600) throw new Fail("UNSUPPORTED", "分鐘數不對");
        String label = p.getString("label", "");
        Intent i = new Intent(AlarmClock.ACTION_SET_TIMER)
            .putExtra(AlarmClock.EXTRA_LENGTH, m * 60)
            .putExtra(AlarmClock.EXTRA_MESSAGE, label == null || label.isEmpty() ? "餘溫" : label)
            .putExtra(AlarmClock.EXTRA_SKIP_UI, true);
        start(c, a, i, "這支手機沒有可以計時的時鐘 App");
        return done("已交給「時鐘」開始 " + m + " 分鐘的計時；餘溫讀不到它有沒有在跑", false);
    }

    private static JSObject calendar(Context c, Activity a, JSObject p) throws Fail {
        long begin = ControlArgs.dateTime(p.getString("start", ""), ZoneId.systemDefault());
        String title = p.getString("title", "").trim();
        if (begin < 0 || title.isEmpty()) throw new Fail("UNSUPPORTED", "日期時間或標題不對");
        int minutes = ControlArgs.clamp(intOf(p, "minutes", 60), 5, 1440);
        Intent i = new Intent(Intent.ACTION_INSERT, CalendarContract.Events.CONTENT_URI)
            .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, begin)
            .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, begin + minutes * 60000L)
            .putExtra(CalendarContract.Events.TITLE, title);
        String location = p.getString("location", "");
        if (location != null && !location.isEmpty()) i.putExtra(CalendarContract.Events.EVENT_LOCATION, location);
        start(c, a, i, "這支手機沒有行事曆 App");
        return done("打開了行事曆的新增畫面，內容填好了；妳按儲存才會存，有沒有存餘溫看不到", false);
    }

    /** 只開草稿：簡訊、郵件、分享選單。送出一定是她自己按 */
    private static JSObject draft(Context c, Activity a, JSObject p) throws Fail {
        String text = p.getString("text", "");
        if (text == null || text.trim().isEmpty()) throw new Fail("UNSUPPORTED", "草稿是空的");
        String via = p.getString("via", "分享");
        String to = ControlArgs.recipient(p.getString("to", ""));
        Intent i;
        if ("簡訊".equals(via)) {
            i = new Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:" + to)).putExtra("sms_body", text);
        } else if ("郵件".equals(via)) {
            i = new Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:" + to)).putExtra(Intent.EXTRA_TEXT, text);
        } else {
            via = "分享";
            i = Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null);
        }
        start(c, a, i, "這支手機沒有可以開「" + via + "」草稿的 App");
        return done("已打開" + via + "的草稿：內容填好了，要不要送出由妳決定（餘溫看不到有沒有送）", false);
    }
}
