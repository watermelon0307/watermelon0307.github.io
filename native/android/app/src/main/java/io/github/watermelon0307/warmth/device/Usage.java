package io.github.watermelon0307.warmth.device;

import android.app.AppOpsManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Process;
import android.provider.Settings;
import io.github.watermelon0307.warmth.device.core.UsageCalc;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** 系統的使用時間：她到「使用情況存取權」打開餘溫才讀得到。 */
final class Usage {

    private Usage() {}

    static boolean granted(Context c) {
        AppOpsManager aom = (AppOpsManager) c.getSystemService(Context.APP_OPS_SERVICE);
        if (aom == null) return false;
        int mode = Build.VERSION.SDK_INT >= 29
            ? aom.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), c.getPackageName())
            : aom.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), c.getPackageName());
        if (mode == AppOpsManager.MODE_DEFAULT) return c.checkCallingOrSelfPermission(android.Manifest.permission.PACKAGE_USAGE_STATS) == PackageManager.PERMISSION_GRANTED;
        return mode == AppOpsManager.MODE_ALLOWED;
    }

    static List<UsageCalc.Ev> events(Context c, long from, long to) {
        List<UsageCalc.Ev> out = new ArrayList<>();
        UsageStatsManager usm = (UsageStatsManager) c.getSystemService(Context.USAGE_STATS_SERVICE);
        if (usm == null) return out;
        UsageEvents ue = usm.queryEvents(from, to);
        if (ue == null) return out;
        UsageEvents.Event e = new UsageEvents.Event();
        while (ue.hasNextEvent()) {
            ue.getNextEvent(e);
            int t = e.getEventType();
            if (t == UsageCalc.RESUMED || t == UsageCalc.PAUSED || t == UsageCalc.STOPPED || t == UsageCalc.SCREEN_OFF || t == UsageCalc.KEYGUARD_SHOWN || t == UsageCalc.DEVICE_SHUTDOWN) {
                out.add(new UsageCalc.Ev(e.getPackageName(), e.getClassName(), t, e.getTimeStamp()));
            }
        }
        return out;
    }

    /** 不算進「她用了多久」的：餘溫自己、桌面、系統介面 */
    static Set<String> ignored(Context c) {
        Set<String> s = new HashSet<>();
        s.add(c.getPackageName());
        s.add("com.android.systemui");
        s.add("android");
        try {
            Intent home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
            for (ResolveInfo ri : c.getPackageManager().queryIntentActivities(home, 0)) s.add(ri.activityInfo.packageName);
        } catch (Exception e) { /* 略過 */ }
        return s;
    }

    static Intent settingsIntent(Context c) {
        Intent i = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
        if (Build.VERSION.SDK_INT >= 29) i.setData(Uri.parse("package:" + c.getPackageName()));
        return i;
    }
}
