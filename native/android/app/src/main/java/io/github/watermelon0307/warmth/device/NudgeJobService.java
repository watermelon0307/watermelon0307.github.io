package io.github.watermelon0307.warmth.device;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.net.Uri;
import android.os.Build;
import com.getcapacitor.JSObject;
import io.github.watermelon0307.warmth.R;
import io.github.watermelon0307.warmth.device.core.NudgeLogic;
import io.github.watermelon0307.warmth.device.core.UsageCalc;
import java.util.List;
import java.util.Map;
import java.util.Random;

/**
 * 提醒放下手機：系統大約每 15 分鐘叫一次（省電模式下會更晚），看她選的 App 這一段連續用了多久，
 * 超過她設的分鐘數就由 TA 傳一則通知（或在泡泡裡說一句）。同一個 App 45 分鐘內最多提醒一次。
 * 不常駐、不開前景服務；讀不到使用時間（她沒打開權限）就安靜跳過。
 */
public class NudgeJobService extends JobService {

    static final int JOB_ID = 7302;
    static final String CHANNEL = "warmth.nudge";

    @Override
    public boolean onStartJob(JobParameters params) {
        new Thread(() -> {
            try {
                run(getApplicationContext());
            } catch (Throwable t) { /* 這一次失敗就等下一次 */ }
            jobFinished(params, false);
        }, "warmth-nudge").start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) { return false; }

    static void schedule(Context c) {
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js == null) return;
        JobInfo ji = new JobInfo.Builder(JOB_ID, new ComponentName(c, NudgeJobService.class))
            .setPeriodic(15 * 60_000L)
            .setPersisted(true)
            .build();
        js.schedule(ji);
    }

    static void cancel(Context c) {
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js != null) js.cancel(JOB_ID);
    }

    static boolean scheduled(Context c) {
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js == null) return false;
        if (Build.VERSION.SDK_INT >= 24) return js.getPendingJob(JOB_ID) != null;
        return false;
    }

    /** 也可以由外掛直接叫（頁面開著、她剛設好時先檢查一次） */
    static int run(Context c) {
        List<NudgeLogic.Rule> rules = Prefs.nudgeRules(c);
        if (rules.isEmpty()) { cancel(c); return 0; }
        if (!Usage.granted(c)) return 0;
        long now = System.currentTimeMillis();
        long from = now - 6 * 3600_000L;
        Map<String, Long> last = Prefs.nudgeLast(c);
        List<NudgeLogic.Fire> fires = NudgeLogic.due(rules, Usage.events(c, from, now), from, now, last, new Random());
        Prefs.setNudgeCheckedAt(c, now);
        for (NudgeLogic.Fire f : fires) {
            last.put(f.rule.key(), now);
            deliver(c, f);
        }
        if (!fires.isEmpty()) Prefs.setNudgeLast(c, last);
        return fires.size();
    }

    private static void deliver(Context c, NudgeLogic.Fire f) {
        boolean preview = Prefs.nudgePreview(c);
        String line = f.line == null || f.line.isEmpty() ? f.rule.name + "想跟妳說：休息一下好不好" : f.line;
        JSObject ev = new JSObject();
        ev.put("app", f.rule.app);
        ev.put("pkg", f.pkg);
        ev.put("minutes", f.minutes);
        ev.put("characterId", f.rule.characterId);
        ev.put("name", f.rule.name);
        ev.put("line", line);
        ev.put("at", System.currentTimeMillis());
        Hub.emit("nudge", ev);
        // 她讓泡泡浮在上面、而且懸浮權限還在：TA 直接在泡泡裡說（她正在看那個 App）
        if (Prefs.nudgeOverlay(c) && Overlay.allowed(c)) {
            Overlay.post(c, o -> o.say(f.rule.name, line, null, 12, false));
            return;
        }
        ensureChannel(c);
        String url = Links.url("nudge?app=" + Uri.encode(f.rule.app) + "&character=" + Uri.encode(f.rule.characterId));
        Notification.Builder pub = builder(c).setContentTitle("餘溫").setContentText(f.rule.name + "想跟妳說句話");
        Notification n = builder(c)
            .setContentTitle(f.rule.name)
            .setContentText(NudgeLogic.body(f, preview))
            .setStyle(new Notification.BigTextStyle().bigText(NudgeLogic.body(f, preview)))
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setPublicVersion(pub.build())   // 鎖定畫面只看得到「某某想跟妳說句話」
            .setContentIntent(Links.openApp(c, url))
            .setAutoCancel(true)
            .setCategory(Notification.CATEGORY_REMINDER)
            .build();
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.notify(("nudge-" + f.rule.key()).hashCode(), n);
    }

    private static Notification.Builder builder(Context c) {
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CHANNEL) : new Notification.Builder(c);
        b.setSmallIcon(R.drawable.ic_stat_warmth).setColor(0xFFAEC8F5);
        if (Build.VERSION.SDK_INT < 26) b.setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_SOUND | Notification.DEFAULT_VIBRATE);
        return b;
    }

    public static void ensureChannel(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || nm.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, "提醒放下手機", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("妳選的 App 用太久時，TA 傳來的提醒");
        nm.createNotificationChannel(ch);
    }
}
