package io.github.watermelon0307.warmth.device;

import android.appwidget.AppWidgetManager;
import org.json.JSONObject;
import android.appwidget.AppWidgetProvider;
import android.appwidget.AppWidgetProviderInfo;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import io.github.watermelon0307.warmth.R;
import io.github.watermelon0307.warmth.device.core.WalletDigest;
import java.time.ZoneId;

/** 不開網路或讀帳本。更新時只讀使用者上次明確確認的當日摘要。 */
public final class WalletWidget extends AppWidgetProvider {
    static final String KEY = "day";
    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("wallet_widget", Context.MODE_PRIVATE);
    }
    static synchronized WalletDigest current(Context c) {
        String saved = prefs(c).getString(KEY, null);
        WalletDigest d = WalletDigest.current(saved, System.currentTimeMillis(), ZoneId.systemDefault());
        if (saved != null && d == null) prefs(c).edit().remove(KEY).apply();
        return d;
    }
    static synchronized void show(Context c, WalletDigest digest) {
        SharedPreferences.Editor e = prefs(c).edit();
        if (digest == null) e.remove(KEY);
        else e.putString(KEY, digest.pack());
        e.apply();
        refresh(c);
    }
    static boolean handle(Context c, JSONObject data) {
        String action = data.optString("action", "");
        switch (action) {
            case "status":
                refresh(c);
                break;
            case "clear":
                show(c, null);
                break;
            case "save":
                WalletDigest d = WalletDigest.share(Boolean.TRUE.equals(data.opt("approved")),
                    data.optString("currency"), data.opt("spending"), data.opt("available"),
                    data.opt("progress"), data.opt("renewal"), System.currentTimeMillis(), ZoneId.systemDefault());
                show(c, d);
                break;
            case "pin":
                AppWidgetManager m = AppWidgetManager.getInstance(c);
                if (!Boolean.TRUE.equals(data.opt("approved")) || m == null || !m.isRequestPinAppWidgetSupported()
                    || !m.requestPinAppWidget(new ComponentName(c, WalletWidget.class), null, null)) {
                    throw new UnsupportedOperationException();
                }
                break;
            default:
                throw new IllegalArgumentException();
        }
        return current(c) != null;
    }

    private static void refresh(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        if (m == null) return;
        render(c, m, m.getAppWidgetIds(new ComponentName(c, WalletWidget.class)));
    }
    private static synchronized void render(Context c, AppWidgetManager m, int[] ids) {
        WalletDigest d = current(c);
        for (int id : ids) {
            Bundle options = m.getAppWidgetOptions(id);
            int category = options.getInt(AppWidgetManager.OPTION_APPWIDGET_HOST_CATEGORY, 0);
            boolean home = category == AppWidgetProviderInfo.WIDGET_CATEGORY_HOME_SCREEN;
            RemoteViews view = new RemoteViews(c.getPackageName(), R.layout.wallet_widget);
            boolean seen = home && d != null;
            view.setViewVisibility(R.id.wallet_figure, seen ? View.VISIBLE : View.GONE);
            if (seen) {
                view.setTextViewText(R.id.wallet_stamp, d.asOf(ZoneId.systemDefault()));
                view.setTextViewText(R.id.wallet_figure, c.getString(R.string.wallet_spend, d.currency, d.label(d.spending)));
                view.setTextViewText(R.id.wallet_available, c.getString(R.string.wallet_left, d.label(d.available)));
                view.setTextViewText(R.id.wallet_renewal, c.getString(R.string.wallet_fixed, d.label(d.renewal)));
                view.setTextViewText(R.id.wallet_goal, c.getString(R.string.wallet_saved, d.goal()));
            } else {
                // 啟動器可能會沿用同一組 View；隱藏時也必須把前一次的文字清掉。
                view.setTextViewText(R.id.wallet_stamp, c.getString(R.string.wallet_options));
                view.setTextViewText(R.id.wallet_figure, "");
                view.setTextViewText(R.id.wallet_available, c.getString(R.string.wallet_budget));
                view.setTextViewText(R.id.wallet_renewal, c.getString(R.string.wallet_subs));
                view.setTextViewText(R.id.wallet_goal, c.getString(R.string.wallet_funds));
            }
            view.setOnClickPendingIntent(R.id.wallet_panel, Links.openApp(c, Links.url("wallet")));
            view.setOnClickPendingIntent(R.id.wallet_stamp, Links.openApp(c, Links.url("wallet?view=widgets")));
            view.setOnClickPendingIntent(R.id.wallet_add, Links.openApp(c, Links.url("wallet?view=add")));
            view.setOnClickPendingIntent(R.id.wallet_list, Links.openApp(c, Links.url("wallet?view=bills")));
            view.setOnClickPendingIntent(R.id.wallet_available, Links.openApp(c, Links.url("wallet?view=budget")));
            view.setOnClickPendingIntent(R.id.wallet_renewal, Links.openApp(c, Links.url("wallet?view=subs")));
            view.setOnClickPendingIntent(R.id.wallet_goal, Links.openApp(c, Links.url("wallet?view=funds")));
            m.updateAppWidget(id, view);
        }
    }
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { render(c, m, ids); }
    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle options) {
        render(c, m, new int[]{id});
    }
    @Override public void onDisabled(Context c) { show(c, null); }
    @Override public void onReceive(Context c, Intent i) {
        String a = i.getAction();
        if (Intent.ACTION_DATE_CHANGED.equals(a) || Intent.ACTION_TIME_CHANGED.equals(a)
            || Intent.ACTION_TIMEZONE_CHANGED.equals(a)) {
            refresh(c);
        } else super.onReceive(c, i);
    }
}
