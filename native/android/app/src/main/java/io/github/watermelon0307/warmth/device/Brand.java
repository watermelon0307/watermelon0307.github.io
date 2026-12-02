package io.github.watermelon0307.warmth.device;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * 各品牌把「背景執行／自啟動」藏在不同地方。這裡依序試各品牌已知的設定頁，打不開就退回「應用程式資訊」。
 * 這些設定頁的位置是各家系統版本常見的路徑，沒有在每一台真機上驗證過——打不開時頁面會照品牌寫出手動的路徑。
 */
final class Brand {

    private Brand() {}

    static String id() {
        String m = (Build.MANUFACTURER + " " + Build.BRAND).toLowerCase(Locale.ROOT);
        if (m.contains("huawei") || m.contains("honor")) return "huawei";
        if (m.contains("xiaomi") || m.contains("redmi") || m.contains("poco")) return "xiaomi";
        if (m.contains("oppo") || m.contains("realme") || m.contains("oneplus")) return "oppo";
        if (m.contains("vivo") || m.contains("iqoo")) return "vivo";
        if (m.contains("samsung")) return "samsung";
        if (m.contains("google")) return "google";
        return "";
    }

    /** 「自啟動／背景」設定頁，依序試 */
    static List<Intent> autostartIntents(Context c) {
        List<Intent> out = new ArrayList<>();
        switch (id()) {
            case "xiaomi":
                out.add(comp("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"));
                out.add(comp("com.miui.powerkeeper", "com.miui.powerkeeper.ui.HiddenAppsConfigActivity").putExtra("package_name", c.getPackageName()).putExtra("package_label", "餘溫"));
                break;
            case "huawei":
                out.add(comp("com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"));
                out.add(comp("com.huawei.systemmanager", "com.huawei.systemmanager.optimize.process.ProtectActivity"));
                out.add(comp("com.hihonor.systemmanager", "com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity"));
                break;
            case "oppo":
                out.add(comp("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"));
                out.add(comp("com.coloros.safecenter", "com.coloros.safecenter.startupapp.StartupAppListActivity"));
                out.add(comp("com.oppo.safe", "com.oppo.safe.permission.startup.StartupAppListActivity"));
                break;
            case "vivo":
                out.add(comp("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity"));
                out.add(comp("com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.BgStartUpManager"));
                break;
            case "samsung":
                out.add(comp("com.samsung.android.lool", "com.samsung.android.sm.battery.ui.BatteryActivity"));
                break;
            default:
                break;
        }
        out.add(appDetails(c));
        return out;
    }

    static Intent appDetails(Context c) {
        return new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + c.getPackageName()));
    }

    private static Intent comp(String pkg, String cls) {
        return new Intent().setComponent(new ComponentName(pkg, cls));
    }
}
