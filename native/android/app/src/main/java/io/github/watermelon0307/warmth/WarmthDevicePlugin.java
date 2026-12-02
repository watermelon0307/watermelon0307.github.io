package io.github.watermelon0307.warmth;

import android.Manifest;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.RemoteInput;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.Parcelable;
import android.os.PowerManager;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import io.github.watermelon0307.warmth.core.AppMatch;
import io.github.watermelon0307.warmth.core.NotifStore;
import io.github.watermelon0307.warmth.core.UsageCalc;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 原生外掛 WarmthDevice：網頁裡的 window.YWDevice（yw-device-android.js）透過它用 Android 的正式權限做事。
 * 方法名稱與參數照 App 線的架構文件 §4.4；成功 resolve，失敗 reject(台灣繁體中文說明, 錯誤碼)，
 * 錯誤碼：UNSUPPORTED／DENIED／NEED_SETUP／NEED_GESTURE／NEED_CONFIRM／CANCEL／BUSY。
 * 事件：notification、share、watch、deeplink、overlay、nudge、resume。
 *
 * 不做的事：不用無障礙服務替她點螢幕、不要求看全部套件、不自己回任何人（回覆一定要頁面帶 confirmed:true）。
 */
@CapacitorPlugin(name = "WarmthDevice", permissions = { @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }) })
public class WarmthDevicePlugin extends Plugin {

    private static final Handler main = new Handler(Looper.getMainLooper());

    @Override
    public void load() {
        Hub.attach(this);
    }

    /** 給 Hub 用：把原生事件送到頁面。分享、連結在頁面還沒聽之前先留著 */
    void emit(String type, JSObject data) {
        boolean retain = "share".equals(type) || "deeplink".equals(type);
        notifyListeners(type, data, retain);
    }

    @Override
    protected void handleOnResume() {
        Hub.appVisible = true;
        JSObject o = new JSObject();
        o.put("at", System.currentTimeMillis());
        notifyListeners("resume", o);   // 她可能剛從系統設定回來：頁面重新讀一次能力
    }

    @Override
    protected void handleOnPause() {
        Hub.appVisible = false;
    }

    /** 她把餘溫從最近使用的 App 裡滑掉：頁面不在了，一起看的畫面沒有人接，就停掉（不在背景白白錄螢幕） */
    @Override
    protected void handleOnDestroy() {
        Activity a = getActivity();
        if (a != null && a.isFinishing() && ScreenCaptureService.watching) ScreenCaptureService.command(getContext(), ScreenCaptureService.ACTION_STOP);
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (Intent.ACTION_SEND.equals(action) || Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            final Intent copy = new Intent(intent);
            execute(() -> takeShare(copy));
        } else if (Intent.ACTION_VIEW.equals(action) && intent.getData() != null && "warmth".equals(intent.getData().getScheme())) {
            JSObject o = new JSObject();
            o.put("url", intent.getData().toString());
            o.put("at", System.currentTimeMillis());
            emit("deeplink", o);
        }
    }

    /* =========================================================
       能力與權限
       ========================================================= */

    @PluginMethod
    public void capabilities(PluginCall call) {
        Context c = getContext();
        boolean notif = notifGranted();
        boolean listener = WarmthNotificationListener.granted(c);
        boolean usage = Usage.granted(c);
        boolean overlay = Overlay.allowed(c);
        boolean restricted = restrictedLikely();
        JSObject caps = new JSObject();
        caps.put("push", notif ? cap("yes", "開著的時候先把之後的訊息排成這支手機的通知，到點就跳", null, batteryNote()) : cap("setup", "允許餘溫傳通知", arr("notifications"), batteryNote()));
        caps.put("apps.open", cap("yes", "直接打開這支手機裝好的 App", null, null));
        JSArray readNeeds = listener ? null : restricted ? arr("restrictedSettings", "notificationAccess") : arr("notificationAccess");
        caps.put("notifications.read", cap(listener ? "yes" : "setup", "妳挑哪些 App 的通知可以給 TA 看；只放在手機記憶體，最多 50 則、24 小時", readNeeds, null));
        caps.put("notifications.reply", cap(listener ? "partial" : "setup", "通知上有「回覆」的才能回；每次都會先給妳看過再送", readNeeds, "微信等沒有回覆按鈕的通知回不了"));
        caps.put("screen.capture", cap("yes", "每次都會跳系統視窗問妳；在別的 App 裡點 TA 的小泡泡 →「給 TA 看這個畫面」最方便", null, null));
        caps.put("screen.watch", overlay ? cap("yes", "妳開始後，TA 每隔一陣子看一眼畫面，在小泡泡裡說一句；狀態列會一直顯示正在分享，隨時可以結束", null, null)
            : cap("setup", "開始後 TA 每隔一陣子看一眼畫面；要先允許「顯示在其他應用程式上層」，TA 才能在小泡泡裡說話", arr("overlay"), null));
        caps.put("share.in", cap("yes", "在別的 App 按分享 → 餘溫（給 TA 看）", null, null));
        JSArray nudgeNeeds = new JSArray();
        if (!usage) nudgeNeeds.put("usageAccess");
        if (!notif) nudgeNeeds.put("notifications");
        caps.put("nudge", nudgeNeeds.length() == 0 ? cap("yes", "妳選的 App 用過頭時，TA 傳通知提醒（最多晚 15 分鐘）", null, batteryNote()) : cap("setup", "妳選的 App 用過頭時，TA 傳通知提醒（最多晚 15 分鐘）", nudgeNeeds, batteryNote()));
        caps.put("usage", usage ? cap("yes", "讀得到這支手機的使用時間；送給 TA 的只有 App 名字和分鐘數", null, null) : cap("setup", "到系統設定開「使用情況存取權」", arr("usageAccess"), null));
        caps.put("overlay", overlay ? cap("yes", "TA 的小泡泡可以浮在別的 App 上，可以拖、可以收起來", null, null) : cap("setup", "到系統設定開「顯示在其他應用程式上層」", arr("overlay"), null));
        JSObject r = new JSObject();
        r.put("caps", caps);
        r.put("android", deviceInfo());
        call.resolve(r);
    }

    private JSObject deviceInfo() {
        Context c = getContext();
        JSObject o = new JSObject();
        o.put("sdk", Build.VERSION.SDK_INT);
        o.put("release", Build.VERSION.RELEASE);
        o.put("brand", Brand.id());
        o.put("manufacturer", Build.MANUFACTURER);
        o.put("model", Build.MODEL);
        o.put("battery", batteryUnrestricted() ? "unrestricted" : "optimized");
        o.put("restrictedLikely", restrictedLikely());
        o.put("installer", installer());
        try {
            o.put("appVersion", c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName);
        } catch (Exception e) { /* 略過 */ }
        return o;
    }

    private String batteryNote() {
        if (batteryUnrestricted()) return null;
        String b = Brand.id();
        if (b.isEmpty() || "google".equals(b)) return "把餘溫的電池設成「不限制」，通知才不會被延後";
        return "這支手機的系統很會清背景：把餘溫的電池設成「不限制」、打開自啟動，通知才準時";
    }

    @PluginMethod
    public void permissionStatus(PluginCall call) {
        String id = call.getString("id", "");
        String st = state(id);
        if (st == null) {
            call.reject("這一項不是這支手機的系統權限", "UNSUPPORTED");
            return;
        }
        JSObject r = new JSObject();
        r.put("state", st);
        call.resolve(r);
    }

    /** null＝不認得這一項（交給下一個轉接檔） */
    private String state(String id) {
        Context c = getContext();
        switch (id) {
            case "notifications": return notifGranted() ? "granted" : notifState();
            case "notificationAccess": return WarmthNotificationListener.granted(c) ? "granted" : "prompt";
            case "restrictedSettings": return WarmthNotificationListener.granted(c) || !restrictedLikely() ? "granted" : "prompt";
            case "usageAccess": return Usage.granted(c) ? "granted" : "prompt";
            case "overlay": return Overlay.allowed(c) ? "granted" : "prompt";
            case "batteryOptimization": return batteryUnrestricted() ? "granted" : "prompt";
            case "screenCapture": return "prompt";   // 每次都要問
            case "install": return "granted";
            case "autostart": return "prompt";       // 系統沒有辦法讀，只能帶她去看
            default: return null;
        }
    }

    @PluginMethod
    public void permissionRequest(PluginCall call) {
        String id = call.getString("id", "");
        if ("notifications".equals(id)) {
            if (notifGranted()) {
                resolveState(call, "granted");
                return;
            }
            if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.DENIED) {
                requestPermissionForAlias("notifications", call, "notifPermDone");
                return;
            }
            // 13 以前沒有跳窗，或是她之前拒絕過：帶她去 App 的通知設定
            openFirst(call, id, appNotificationSettings());
            return;
        }
        if ("screenCapture".equals(id)) {
            resolveState(call, "prompt");
            return;
        }
        List<Intent> intents = settingsFor(id);
        if (intents == null) {
            call.reject("這一項不是這支手機的系統權限", "UNSUPPORTED");
            return;
        }
        if ("granted".equals(state(id)) && !"autostart".equals(id)) {
            resolveState(call, "granted");
            return;
        }
        openFirst(call, id, intents);
    }

    @PermissionCallback
    private void notifPermDone(PluginCall call) {
        resolveState(call, notifGranted() ? "granted" : "denied");
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        String id = call.getString("id", "app");
        List<Intent> intents = "notifications".equals(id) ? appNotificationSettings() : "app".equals(id) ? list(Brand.appDetails(getContext())) : settingsFor(id);
        if (intents == null) intents = list(Brand.appDetails(getContext()));
        openFirst(call, id, intents);
    }

    private List<Intent> settingsFor(String id) {
        Context c = getContext();
        switch (id) {
            case "notificationAccess": return list(WarmthNotificationListener.settingsIntent(c), new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
            case "restrictedSettings": return list(Brand.appDetails(c));
            case "usageAccess": return list(Usage.settingsIntent(c), new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS));
            case "overlay": return list(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + c.getPackageName())), new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION));
            case "batteryOptimization": return list(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + c.getPackageName())), new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS), Brand.appDetails(c));
            case "autostart": return Brand.autostartIntents(c);
            case "install": return list(Brand.appDetails(c));
            default: return null;
        }
    }

    private List<Intent> appNotificationSettings() {
        Context c = getContext();
        Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, c.getPackageName());
        return list(i, Brand.appDetails(c));
    }

    private void openFirst(PluginCall call, String id, List<Intent> intents) {
        Activity a = getActivity();
        for (Intent i : intents) {
            try {
                if (a == null) i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                (a != null ? a : getContext()).startActivity(i);
                JSObject r = new JSObject();
                String st = state(id);
                r.put("state", st == null ? "prompt" : st);
                r.put("opened", true);
                call.resolve(r);
                return;
            } catch (ActivityNotFoundException | SecurityException e) { /* 試下一個 */ }
        }
        call.reject("這支手機打不開那個設定頁，請到「設定 → 應用程式 → 餘溫」找", "UNSUPPORTED");
    }

    /* =========================================================
       開 App
       ========================================================= */

    @PluginMethod
    public void appsList(PluginCall call) {
        PackageManager pm = getContext().getPackageManager();
        JSArray out = new JSArray();
        JSArray apps = call.getArray("apps", new JSArray());
        for (int i = 0; i < apps.length(); i++) {
            JSONObject a = apps.optJSONObject(i);
            if (a == null) continue;
            String found = firstInstalled(pm, a.optString("pkg"), a.optJSONArray("alt"));
            JSObject o = new JSObject();
            o.put("id", a.optString("id"));
            o.put("name", a.optString("name"));
            o.put("installed", found != null);
            if (found != null) o.put("pkg", found);
            out.put(o);
        }
        JSObject r = new JSObject();
        r.put("apps", out);
        // all:true：連同其他有桌面圖示的 App（只有名字和套件名，給「幫我開某某」用）
        if (Boolean.TRUE.equals(call.getBoolean("all", false))) {
            JSArray others = new JSArray();
            for (AppMatch.Entry e : launchable(pm)) {
                JSObject o = new JSObject();
                o.put("name", e.label);
                o.put("pkg", e.pkg);
                others.put(o);
            }
            r.put("others", others);
        }
        call.resolve(r);
    }

    @PluginMethod
    public void appsOpen(PluginCall call) {
        PackageManager pm = getContext().getPackageManager();
        String name = call.getString("name", "");
        String pkg = firstInstalled(pm, call.getString("pkg", ""), call.getArray("alt", new JSArray()));
        if (pkg == null && !name.isEmpty()) {
            // 不在清單裡的 App：用名字在有桌面圖示的 App 裡找
            List<AppMatch.Entry> all = launchable(pm);
            int i = AppMatch.best(all, name);
            if (i >= 0) pkg = all.get(i).pkg;
        }
        if (pkg == null) {
            call.reject("這支手機沒有裝「" + (name.isEmpty() ? "這個 App" : name) + "」", "NEED_SETUP");
            return;
        }
        Intent launch = pm.getLaunchIntentForPackage(pkg);
        if (launch == null) {
            call.reject("「" + name + "」打不開（沒有桌面圖示）", "UNSUPPORTED");
            return;
        }
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);
        try {
            Activity a = getActivity();
            (a != null ? a : getContext()).startActivity(launch);
        } catch (Exception e) {
            call.reject("系統沒有讓餘溫打開「" + name + "」", "DENIED");
            return;
        }
        JSObject r = new JSObject();
        r.put("text", "已打開「" + (name.isEmpty() ? label(pm, pkg) : name) + "」");
        r.put("via", "native");
        r.put("pkg", pkg);
        call.resolve(r);
    }

    private static String firstInstalled(PackageManager pm, String pkg, JSONArray alt) {
        List<String> c = new ArrayList<>();
        if (pkg != null && !pkg.isEmpty()) c.add(pkg);
        if (alt != null) for (int i = 0; i < alt.length(); i++) c.add(alt.optString(i));
        for (String p : c) {
            if (p == null || p.isEmpty()) continue;
            if (pm.getLaunchIntentForPackage(p) != null) return p;
        }
        return null;
    }

    private List<AppMatch.Entry> launchable(PackageManager pm) {
        Intent i = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        Map<String, AppMatch.Entry> m = new LinkedHashMap<>();
        for (ResolveInfo ri : pm.queryIntentActivities(i, 0)) {
            String p = ri.activityInfo.packageName;
            if (p.equals(getContext().getPackageName()) || m.containsKey(p)) continue;
            m.put(p, new AppMatch.Entry(String.valueOf(ri.loadLabel(pm)), p));
        }
        List<AppMatch.Entry> out = new ArrayList<>(m.values());
        Collections.sort(out, (a, b) -> a.label.compareTo(b.label));
        return out;
    }

    private static String label(PackageManager pm, String pkg) {
        try {
            return String.valueOf(pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)));
        } catch (Exception e) {
            return pkg;
        }
    }

    /* =========================================================
       分享進來
       ========================================================= */

    private void takeShare(Intent intent) {
        try {
            String text = str(intent.getCharSequenceExtra(Intent.EXTRA_TEXT));
            String subject = str(intent.getCharSequenceExtra(Intent.EXTRA_SUBJECT));
            List<Uri> uris = new ArrayList<>();
            if (Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction())) {
                List<? extends Parcelable> ps = Build.VERSION.SDK_INT >= 33 ? intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri.class) : intent.<Parcelable>getParcelableArrayListExtra(Intent.EXTRA_STREAM);
                if (ps != null) for (Parcelable p : ps) if (p instanceof Uri) uris.add((Uri) p);
            } else {
                Parcelable p = Build.VERSION.SDK_INT >= 33 ? intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class) : intent.getParcelableExtra(Intent.EXTRA_STREAM);
                if (p instanceof Uri) uris.add((Uri) p);
            }
            String type = intent.getType() == null ? "" : intent.getType();
            long now = System.currentTimeMillis();
            int n = 0;
            for (Uri u : uris) {
                if (n >= 4 || !type.startsWith("image/")) break;
                Bitmap b = ImageUtil.decode(getContext().getContentResolver(), u, 1280);
                JSObject o = shareItem("image", now);
                o.put("image", ImageUtil.dataUrl(b, 80));
                o.put("w", b.getWidth());
                o.put("h", b.getHeight());
                if (!text.isEmpty()) o.put("text", text);
                b.recycle();
                deliverShare(o);
                n++;
            }
            if (n == 0 && (!text.isEmpty() || !subject.isEmpty())) {
                String url = firstUrl(text);
                JSObject o = shareItem(url != null ? "url" : "text", now);
                o.put("text", text.isEmpty() ? subject : text);
                if (!subject.isEmpty()) o.put("title", subject);
                if (url != null) o.put("url", url);
                deliverShare(o);
            }
        } catch (Exception e) {
            JSObject o = shareItem("error", System.currentTimeMillis());
            o.put("text", "分享進來的東西讀不出來");
            deliverShare(o);
        }
    }

    private JSObject shareItem(String kind, long at) {
        JSObject o = new JSObject();
        o.put("id", "sh-" + UUID.randomUUID());
        o.put("kind", kind);
        o.put("from", "intent");
        o.put("at", at);
        return o;
    }

    private void deliverShare(JSObject o) {
        Hub.queueShare(o);
        emit("share", o);
    }

    @PluginMethod
    public void sharePending(PluginCall call) {
        JSArray a = new JSArray();
        for (JSObject o : Hub.drainShares()) a.put(o);
        JSObject r = new JSObject();
        r.put("items", a);
        call.resolve(r);
    }

    private static String firstUrl(String s) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("https?://[^\\s，。、「」]+").matcher(s);
        return m.find() ? m.group() : null;
    }

    /* =========================================================
       看別的 App 的通知、回覆
       ========================================================= */

    @PluginMethod
    public void notificationsStatus(PluginCall call) {
        Context c = getContext();
        JSObject r = new JSObject();
        r.put("access", WarmthNotificationListener.granted(c) ? "granted" : "denied");
        r.put("connected", WarmthNotificationListener.connected);
        r.put("enabled", Prefs.notifEnabled(c));
        r.put("restrictedLikely", restrictedLikely());
        JSArray apps = new JSArray();
        for (String id : new java.util.TreeSet<>(Prefs.notifAllowed(c).values())) apps.put(id);
        r.put("apps", apps);
        r.put("held", Hub.notifs.size());
        call.resolve(r);
    }

    /** {apps:[{id, pkgs:[…]}], enabled}：哪些 App 的通知可以給 TA 看；enabled=false 時一則都不收、收著的也丟掉 */
    @PluginMethod
    public void notificationsAllow(PluginCall call) {
        Context c = getContext();
        Map<String, String> allowed = new HashMap<>();
        JSArray apps = call.getArray("apps", new JSArray());
        for (int i = 0; i < apps.length(); i++) {
            JSONObject a = apps.optJSONObject(i);
            if (a == null) continue;
            JSONArray pkgs = a.optJSONArray("pkgs");
            if (pkgs != null) for (int j = 0; j < pkgs.length(); j++) if (!pkgs.optString(j).isEmpty()) allowed.put(pkgs.optString(j), a.optString("id", pkgs.optString(j)));
        }
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", true));
        Prefs.setNotif(c, enabled, allowed);
        if (!enabled) Hub.notifs.clear();
        else Hub.notifs.keepOnly(allowed);
        JSObject r = new JSObject();
        r.put("apps", allowed.size());
        r.put("enabled", enabled);
        call.resolve(r);
    }

    @PluginMethod
    public void notificationsRecent(PluginCall call) {
        Context c = getContext();
        if (!WarmthNotificationListener.granted(c)) {
            call.reject(restrictedLikely() ? "還沒打開通知存取權：先到「應用程式資訊 → ⋮ → 允許受限制的設定」，再到「通知存取權」打開餘溫" : "還沒打開通知存取權：到系統設定的「通知存取權」打開餘溫", "NEED_SETUP");
            return;
        }
        if (!Prefs.notifEnabled(c) || Prefs.notifAllowed(c).isEmpty()) {
            call.reject("還沒選要給 TA 看哪些 App 的通知", "NEED_SETUP");
            return;
        }
        long since = call.getLong("since", 0L);
        int limit = Math.max(1, Math.min(20, call.getInt("limit", 10)));
        JSArray items = new JSArray();
        for (NotifStore.Item it : Hub.notifs.recent(call.getString("app", ""), since, limit, System.currentTimeMillis())) items.put(notifJson(it));
        JSObject r = new JSObject();
        r.put("items", items);
        call.resolve(r);
    }

    static JSObject notifJson(NotifStore.Item it) {
        JSObject o = new JSObject();
        o.put("key", it.key);
        o.put("app", it.app);
        o.put("appName", it.appName);
        o.put("title", it.title);
        o.put("text", it.text);
        o.put("at", it.at);
        o.put("canReply", it.canReply && !it.replied);
        return o;
    }

    @PluginMethod
    public void notificationsReply(PluginCall call) {
        if (!Boolean.TRUE.equals(call.getBoolean("confirmed", false))) {
            call.reject("送出前要先給妳看過", "NEED_CONFIRM");
            return;
        }
        String text = call.getString("text", "").trim();
        if (text.isEmpty()) {
            call.reject("回覆是空的", "CANCEL");
            return;
        }
        NotifStore.Item it = Hub.notifs.get(call.getString("key", ""));
        if (it == null) {
            call.reject("這則通知已經不在了（可能被滑掉或過期）", "UNSUPPORTED");
            return;
        }
        if (!(it.reply instanceof Notification.Action)) {
            call.reject("這則通知沒有「回覆」按鈕，只能妳自己打開「" + it.appName + "」回", "UNSUPPORTED");
            return;
        }
        final Notification.Action a = (Notification.Action) it.reply;
        final NotifStore.Item item = it;
        // 頁面帶 confirmed:true 只代表頁面問過她；原生這邊自己再跳一次系統視窗，她按「送出」才真的送
        // （頁面裡任何程式都叫得到這個外掛，不能只信一個布林值）
        Activity act = getActivity();
        if (act == null || act.isFinishing()) {
            call.reject("餘溫不在前景，沒辦法先給妳看過；打開餘溫再送", "BUSY");
            return;
        }
        final String msg = "用「" + it.appName + "」回給「" + it.title + "」：\n\n" + NotifStore.clip(text, 500);
        act.runOnUiThread(() -> {
            final boolean[] done = { false };
            new android.app.AlertDialog.Builder(act)
                .setTitle("要送出這則回覆嗎？")
                .setMessage(msg)
                .setNegativeButton("取消", (d, w) -> { if (!done[0]) { done[0] = true; call.reject("沒有送出", "CANCEL"); } })
                .setPositiveButton("送出", (d, w) -> { if (!done[0]) { done[0] = true; sendReply(call, a, item, text); } })
                .setOnCancelListener((d) -> { if (!done[0]) { done[0] = true; call.reject("沒有送出", "CANCEL"); } })
                .show();
        });
    }

    private void sendReply(PluginCall call, Notification.Action a, NotifStore.Item it, String text) {
        try {
            RemoteInput[] inputs = a.getRemoteInputs();
            Intent fill = new Intent();
            Bundle results = new Bundle();
            for (RemoteInput ri : inputs) results.putCharSequence(ri.getResultKey(), text);
            RemoteInput.addResultsToIntent(inputs, fill, results);
            if (Build.VERSION.SDK_INT >= 28) RemoteInput.setResultsSource(fill, RemoteInput.SOURCE_FREE_FORM_INPUT);
            a.actionIntent.send(getContext(), 0, fill);
            it.replied = true;
        } catch (Exception e) {
            call.reject("沒有送出去：" + e.getMessage(), "ERROR");
            return;
        }
        JSObject r = new JSObject();
        r.put("text", "已用「" + it.appName + "」回覆");
        r.put("logPreview", it.appName + "｜回覆 " + it.title + "：" + NotifStore.clip(text, 120));
        call.resolve(r);
    }

    /* =========================================================
       截圖、一起看
       ========================================================= */

    private PluginCall captureCall;
    private String captureMode = "behind";

    /** {mode:'behind'(預設：截下她上一個畫面)｜'self'(截餘溫自己)} */
    @PluginMethod
    public void screenCapture(PluginCall call) {
        if (ScreenCaptureService.watching && ScreenCaptureService.paused) {
            // 一起看暫停中：說好了暫停就不看，不偷拿分享中的畫面
            call.reject("一起看暫停中：在通知或小泡泡上按「繼續」，或先結束一起看再截圖", "CANCEL");
            return;
        }
        if (ScreenCaptureService.watching) {
            // 一起看正在進行：直接用分享中的畫面，不用再問
            String req = "cap-" + UUID.randomUUID();
            Hub.captures.put(req, (ok, code, text) -> finishCapture(call, ok, code, text));
            if (ScreenCaptureService.grabNow(req)) return;
            Hub.captures.remove(req);
        }
        if (captureCall != null) {
            call.reject("上一張還在截", "BUSY");
            return;
        }
        captureMode = call.getString("mode", "behind");
        MediaProjectionManager mpm = (MediaProjectionManager) getContext().getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        captureCall = call;
        Intent ask = Build.VERSION.SDK_INT >= 34 ? mpm.createScreenCaptureIntent(android.media.projection.MediaProjectionConfig.createConfigForDefaultDisplay()) : mpm.createScreenCaptureIntent();
        startActivityForResult(call, ask, "captureConsent");
    }

    @ActivityCallback
    private void captureConsent(PluginCall call, ActivityResult result) {
        PluginCall c = call != null ? call : captureCall;
        captureCall = null;
        if (c == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            c.reject("妳沒有同意，這次就不截了", "CANCEL");
            return;
        }
        String req = "cap-" + UUID.randomUUID();
        boolean behind = !"self".equals(captureMode);
        Hub.captures.put(req, (ok, code, text) -> {
            finishCapture(c, ok, code, text);
            if (behind) main.post(() -> {
                Links.bringToFront(getContext(), null);
                // 系統不一定讓背景的 App 自己回到前面：1.5 秒後還沒回來，就留一則通知讓她點回來
                main.postDelayed(() -> { if (!Hub.appVisible) Links.notifyReturn(getContext(), ok != null ? "截好了，回餘溫聽 TA 怎麼說" : "這次沒有截到，回餘溫再試一次"); }, 1500);
            });
        });
        // 前景服務要趁餘溫還在畫面上時開（系統不讓背景的 App 開螢幕錄製），開好再把餘溫退到後面，讓她上一個畫面露出來
        try {
            startCaptureService(ScreenCaptureService.ACTION_ONCE, result, req, behind ? 900L : 400L, 0, null);
        } catch (Exception e) {
            Hub.captures.remove(req);
            c.reject("螢幕分享沒有開始：" + e.getMessage(), "ERROR");
            return;
        }
        if (behind && getActivity() != null) getActivity().moveTaskToBack(true);
    }

    private void finishCapture(PluginCall call, JSObject ok, String code, String text) {
        if (ok != null) {
            ok.put("logPreview", "（螢幕截圖 " + ok.optInt("w") + "×" + ok.optInt("h") + "）");
            call.resolve(ok);
        } else call.reject(text == null ? "沒有截到" : text, code == null ? "ERROR" : code.toUpperCase());
    }

    private PluginCall watchCall;

    /** {intervalSec, characterId, name, app}：同意後開始；app 有給就順便打開那個 App */
    @PluginMethod
    public void watchStart(PluginCall call) {
        if (ScreenCaptureService.watching) {
            call.resolve(watchStatusJson());
            return;
        }
        if (watchCall != null) {
            call.reject("正在等妳在系統視窗按同意", "BUSY");
            return;
        }
        watchCall = call;
        MediaProjectionManager mpm = (MediaProjectionManager) getContext().getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        startActivityForResult(call, mpm.createScreenCaptureIntent(), "watchConsent");
    }

    @ActivityCallback
    private void watchConsent(PluginCall call, ActivityResult result) {
        PluginCall c = call != null ? call : watchCall;
        watchCall = null;
        if (c == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            c.reject("妳沒有同意，就先不一起看", "CANCEL");
            return;
        }
        String name = c.getString("name", "TA");
        try {
            startCaptureService(ScreenCaptureService.ACTION_WATCH, result, null, 0, c.getInt("intervalSec", 20), name);
        } catch (Exception e) {
            c.reject("一起看沒有開始：" + e.getMessage(), "ERROR");
            return;
        }
        if (Overlay.allowed(getContext())) {
            boolean canCap = Boolean.TRUE.equals(c.getBoolean("capture", true));
            Overlay.post(getContext(), o -> {
                o.watchState(true, false, name);
                o.say(name, c.getString("hello", "我在這裡陪妳看。不想讓我看了，點我就能結束。"), c.getString("avatar", ""), 7, canCap);
            });
        }
        // 順便幫她打開要看的 App
        String pkg = c.getString("pkg", "");
        if (!pkg.isEmpty()) {
            Intent launch = getContext().getPackageManager().getLaunchIntentForPackage(pkg);
            if (launch != null) {
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                main.postDelayed(() -> {
                    try { getContext().startActivity(launch); } catch (Exception e) { /* 打不開就算了 */ }
                }, 400);
            }
        }
        JSObject r = watchStatusJson();
        r.put("running", true);
        r.put("since", System.currentTimeMillis());
        c.resolve(r);
    }

    private void startCaptureService(String action, ActivityResult result, String req, long delay, int interval, String name) {
        Intent svc = new Intent(getContext(), ScreenCaptureService.class).setAction(action)
            .putExtra(ScreenCaptureService.EXTRA_CODE, result.getResultCode())
            .putExtra(ScreenCaptureService.EXTRA_DATA, result.getData());
        if (req != null) svc.putExtra(ScreenCaptureService.EXTRA_REQ, req);
        if (delay > 0) svc.putExtra(ScreenCaptureService.EXTRA_DELAY, delay);
        if (interval > 0) svc.putExtra(ScreenCaptureService.EXTRA_INTERVAL, interval);
        if (name != null) svc.putExtra(ScreenCaptureService.EXTRA_NAME, name);
        if (Build.VERSION.SDK_INT >= 26) getContext().startForegroundService(svc);
        else getContext().startService(svc);
    }

    @PluginMethod
    public void watchStop(PluginCall call) {
        ScreenCaptureService.command(getContext(), ScreenCaptureService.ACTION_STOP);
        JSObject r = new JSObject();
        r.put("running", false);
        call.resolve(r);
    }

    /** 頁面也可以暫停／繼續：{paused:true|false} */
    @PluginMethod
    public void watchPause(PluginCall call) {
        boolean p = Boolean.TRUE.equals(call.getBoolean("paused", true));
        ScreenCaptureService.command(getContext(), p ? ScreenCaptureService.ACTION_PAUSE : ScreenCaptureService.ACTION_RESUME);
        call.resolve(watchStatusJson());
    }

    @PluginMethod
    public void watchStatus(PluginCall call) { call.resolve(watchStatusJson()); }

    private JSObject watchStatusJson() {
        JSObject r = new JSObject();
        r.put("running", ScreenCaptureService.watching);
        r.put("paused", ScreenCaptureService.paused);
        r.put("since", ScreenCaptureService.since);
        r.put("frames", ScreenCaptureService.frames);
        r.put("intervalSec", ScreenCaptureService.intervalSec);
        return r;
    }

    /* =========================================================
       懸浮泡泡
       ========================================================= */

    /** {text, name, avatar(data URL), ttlSec, capture(泡泡上要不要有「給 TA 看這個畫面」)} */
    @PluginMethod
    public void overlayShow(PluginCall call) {
        if (!Overlay.allowed(getContext())) {
            call.reject("要先到系統設定允許「顯示在其他應用程式上層」", "NEED_SETUP");
            return;
        }
        String text = call.getString("text", "");
        String name = call.getString("name", "TA");
        String avatar = call.getString("avatar", "");
        int ttl = call.getInt("ttlSec", 0);
        boolean cap = Boolean.TRUE.equals(call.getBoolean("capture", false));
        Overlay.post(getContext(), o -> o.say(name, text, avatar, ttl, cap));
        JSObject r = new JSObject();
        r.put("showing", true);
        call.resolve(r);
    }

    @PluginMethod
    public void overlayHide(PluginCall call) {
        Overlay.post(getContext(), Overlay::hide);
        call.resolve();
    }

    @PluginMethod
    public void overlayStatus(PluginCall call) {
        JSObject r = new JSObject();
        r.put("showing", Overlay.showing());
        r.put("permission", Overlay.allowed(getContext()) ? "granted" : "denied");
        call.resolve(r);
    }

    /* =========================================================
       使用時間
       ========================================================= */

    @PluginMethod
    public void usageToday(PluginCall call) {
        java.util.Calendar cal = java.util.Calendar.getInstance();
        cal.set(java.util.Calendar.HOUR_OF_DAY, 0);
        cal.set(java.util.Calendar.MINUTE, 0);
        cal.set(java.util.Calendar.SECOND, 0);
        cal.set(java.util.Calendar.MILLISECOND, 0);
        usage(call, cal.getTimeInMillis(), System.currentTimeMillis());
    }

    @PluginMethod
    public void usageRange(PluginCall call) {
        long now = System.currentTimeMillis();
        long to = Math.min(now, call.getLong("to", now));
        long from = Math.max(now - 7L * 86400_000L, call.getLong("from", to - 86400_000L));
        usage(call, from, to);
    }

    private void usage(PluginCall call, long from, long to) {
        Context c = getContext();
        if (!Usage.granted(c)) {
            call.reject("要先到系統設定打開「使用情況存取權」", "NEED_SETUP");
            return;
        }
        long now = System.currentTimeMillis();
        long qs = from - 6 * 3600_000L;
        Map<String, Long> ms = UsageCalc.foreground(Usage.events(c, qs, to), qs, from, to, now);
        java.util.Set<String> skip = Usage.ignored(c);
        List<Map.Entry<String, Long>> list = new ArrayList<>(ms.entrySet());
        Collections.sort(list, (a, b) -> Long.compare(b.getValue(), a.getValue()));
        PackageManager pm = c.getPackageManager();
        JSArray items = new JSArray();
        int limit = Math.max(1, Math.min(40, call.getInt("limit", 15)));
        for (Map.Entry<String, Long> e : list) {
            if (items.length() >= limit) break;
            if (skip.contains(e.getKey())) continue;
            long min = Math.round(e.getValue() / 60_000.0);
            if (min < 1) continue;
            JSObject o = new JSObject();
            o.put("pkg", e.getKey());
            o.put("name", label(pm, e.getKey()));
            o.put("minutes", min);
            items.put(o);
        }
        JSObject r = new JSObject();
        r.put("items", items);
        r.put("from", from);
        r.put("to", to);
        call.resolve(r);
    }

    /* =========================================================
       提醒放下手機
       ========================================================= */

    /** {rules:[{app, pkgs[], afterMin, characterId, name, lines[]}], preview, overlay} */
    @PluginMethod
    public void nudgeSet(PluginCall call) {
        Context c = getContext();
        JSArray rules = call.getArray("rules", new JSArray());
        JSONArray clean = new JSONArray();
        for (int i = 0; i < rules.length() && i < 12; i++) {
            JSONObject r = rules.optJSONObject(i);
            if (r == null || r.optJSONArray("pkgs") == null || r.optJSONArray("pkgs").length() == 0) continue;
            try {
                JSONObject o = new JSONObject();
                o.put("app", r.optString("app"));
                o.put("pkgs", r.optJSONArray("pkgs"));
                o.put("afterMin", r.optInt("afterMin", 45));
                o.put("characterId", r.optString("characterId"));
                o.put("name", NotifStore.clip(r.optString("name", "TA"), 20));
                JSONArray lines = new JSONArray();
                JSONArray src = r.optJSONArray("lines");
                if (src != null) for (int j = 0; j < src.length() && j < 8; j++) if (!src.optString(j).trim().isEmpty()) lines.put(NotifStore.clip(src.optString(j).trim(), 120));
                o.put("lines", lines);
                clean.put(o);
            } catch (Exception e) { /* 這條壞掉就略過 */ }
        }
        Prefs.setNudge(c, clean, Boolean.TRUE.equals(call.getBoolean("preview", false)), Boolean.TRUE.equals(call.getBoolean("overlay", false)));
        if (clean.length() > 0) NudgeJobService.schedule(c);
        else NudgeJobService.cancel(c);
        JSObject r = new JSObject();
        r.put("rules", clean.length());
        r.put("usageAccess", Usage.granted(c) ? "granted" : "prompt");
        r.put("notifications", notifGranted() ? "granted" : "prompt");
        call.resolve(r);
    }

    @PluginMethod
    public void nudgeClear(PluginCall call) {
        Prefs.setNudge(getContext(), new JSONArray(), false, false);
        NudgeJobService.cancel(getContext());
        call.resolve();
    }

    @PluginMethod
    public void nudgeStatus(PluginCall call) {
        Context c = getContext();
        JSObject r = new JSObject();
        try {
            r.put("rules", new JSArray(Prefs.nudgeRulesJson(c)));
        } catch (Exception e) {
            r.put("rules", new JSArray());
        }
        r.put("scheduled", NudgeJobService.scheduled(c));
        r.put("checkedAt", Prefs.nudgeCheckedAt(c));
        r.put("usageAccess", Usage.granted(c) ? "granted" : "prompt");
        call.resolve(r);
    }

    /** 立刻檢查一次（設定頁的「現在試一次」） */
    @PluginMethod
    public void nudgeCheck(PluginCall call) {
        execute(() -> {
            int n = NudgeJobService.run(getContext());
            JSObject r = new JSObject();
            r.put("fired", n);
            call.resolve(r);
        });
    }

    /* =========================================================
       小工具
       ========================================================= */

    private boolean notifGranted() {
        NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null && !nm.areNotificationsEnabled()) return false;
        if (Build.VERSION.SDK_INT >= 33) return getPermissionState("notifications") == PermissionState.GRANTED;
        return true;
    }

    private String notifState() {
        if (Build.VERSION.SDK_INT >= 33) {
            PermissionState s = getPermissionState("notifications");
            if (s == PermissionState.DENIED) return "denied";
            if (s == PermissionState.GRANTED) return "denied";   // 權限給了但通知被關掉
            return "prompt";
        }
        return "denied";
    }

    private boolean batteryUnrestricted() {
        PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        return pm != null && pm.isIgnoringBatteryOptimizations(getContext().getPackageName());
    }

    private String installer() {
        try {
            PackageManager pm = getContext().getPackageManager();
            if (Build.VERSION.SDK_INT >= 30) {
                String s = pm.getInstallSourceInfo(getContext().getPackageName()).getInstallingPackageName();
                return s == null ? "" : s;
            }
            String s = pm.getInstallerPackageName(getContext().getPackageName());
            return s == null ? "" : s;
        } catch (Exception e) {
            return "";
        }
    }

    /**
     * Android 13 起，從瀏覽器或檔案管理員裝的 App 要先「允許受限制的設定」才能開通知存取權。
     * 系統沒有提供查詢的方法，只能推測：13 以上、不是從應用程式商店裝的。
     */
    private boolean restrictedLikely() {
        if (Build.VERSION.SDK_INT < 33) return false;
        String i = installer();
        return !(i.equals("com.android.vending") || i.equals("com.huawei.appmarket") || i.equals("com.xiaomi.market") || i.equals("com.heytap.market") || i.equals("com.oppo.market") || i.equals("com.bbk.appstore") || i.equals("com.sec.android.app.samsungapps"));
    }

    private void resolveState(PluginCall call, String state) {
        JSObject r = new JSObject();
        r.put("state", state);
        call.resolve(r);
    }

    private static JSObject cap(String level, String how, JSArray needs, String note) {
        JSObject o = new JSObject();
        o.put("level", level);
        o.put("how", how);
        o.put("needs", needs == null ? new JSArray() : needs);
        o.put("note", note == null ? "" : note);
        return o;
    }

    private static JSArray arr(String... s) {
        JSArray a = new JSArray();
        for (String x : s) a.put(x);
        return a;
    }

    private static List<Intent> list(Intent... i) {
        List<Intent> l = new ArrayList<>();
        Collections.addAll(l, i);
        return l;
    }

    private static String str(CharSequence s) { return s == null ? "" : s.toString().trim(); }
}
