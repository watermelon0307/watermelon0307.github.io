package io.github.watermelon0307.warmth.device;

import android.app.KeyguardManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.provider.Settings;
import android.text.TextUtils;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;

/** A short-lived, non-focusable companion to the in-app HUD. Main thread only.
 * The web page supplies display text. There is no notification reader, service or disk cache. */
final class ChatHud {
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable onDismiss;
    private final Runnable expire = this::clear;
    private Context context;
    private WindowManager wm;
    private WindowManager.LayoutParams params;
    private LinearLayout card;
    private TextView header, lines;
    private boolean background, dismissed, listening;
    private String caption = "", text = "";
    private int width, font, left = -1, top = -1;
    private long deadline;
    private final BroadcastReceiver screenOff = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent intent) {
            if (Intent.ACTION_SCREEN_OFF.equals(intent.getAction())) clear();
        }
    };

    ChatHud(Runnable onDismiss) { this.onDismiss = onDismiss; }

    void background(boolean value) {
        background = value;
        if (value) draw();
        else removeWindow();
    }

    boolean update(Context c, String title, String status, String body, int widthDp, int fontSp, int ttlMs) {
        if (dismissed) return true; // Ignore updates already in flight until JS acknowledges close.
        context = c.getApplicationContext();
        if (!Settings.canDrawOverlays(context)) { clear(); return false; }
        caption = (title.isEmpty() ? "餘溫" : limit(title, 56)) + "  ·  " + limit(status, 88);
        text = limit(body, 7200);
        width = Math.max(180, Math.min(420, widthDp));
        font = Math.max(10, Math.min(16, fontSp));
        int ttl = Math.max(1, Math.min(600000, ttlMs));
        deadline = SystemClock.elapsedRealtime() + ttl;
        main.removeCallbacks(expire);
        main.postDelayed(expire, ttl);
        return draw();
    }

    private static String limit(String s, int size) {
        return s.length() <= size ? s : s.substring(0, size);
    }
    private DisplayMetrics metrics() { return context.getResources().getDisplayMetrics(); }
    private int dp(int n) { return Math.round(n * metrics().density); }
    private TextView label(int color) {
        TextView v = new TextView(context);
        v.setTextColor(color);
        v.setEllipsize(TextUtils.TruncateAt.END);
        return v;
    }
    private void clamp() {
        params.x = Math.max(0, Math.min(left, metrics().widthPixels - params.width));
        params.y = Math.max(0, Math.min(top, metrics().heightPixels - Math.max(dp(56), card.getHeight())));
    }

    private void createWindow() {
        wm = context.getSystemService(WindowManager.class);
        params = new WindowManager.LayoutParams(0, WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL |
                WindowManager.LayoutParams.FLAG_SECURE, PixelFormat.TRANSLUCENT);
        params.gravity = Gravity.TOP | Gravity.START;
        card = new LinearLayout(context);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(13), dp(4), dp(6), dp(4));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(0xf51e2c3f);
        bg.setCornerRadius(dp(18));
        bg.setStroke(dp(1), 0x4868b2ef);
        card.setBackground(bg);

        LinearLayout bar = new LinearLayout(context);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        header = label(0xffc0e2ff);
        header.setMaxLines(2);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setMinHeight(dp(42));
        header.setOnTouchListener(new View.OnTouchListener() {
            private float dx, dy;
            @Override public boolean onTouch(View v, MotionEvent event) {
                if (card == null) return false;
                switch (event.getActionMasked()) {
                    case MotionEvent.ACTION_DOWN:
                        dx = event.getRawX() - params.x;
                        dy = event.getRawY() - params.y;
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        left = Math.round(event.getRawX() - dx);
                        top = Math.round(event.getRawY() - dy);
                        clamp();
                        try { wm.updateViewLayout(card, params); } catch (RuntimeException lost) { clear(); }
                        return true;
                    default: return true;
                }
            }
        });
        bar.addView(header, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        TextView close = label(0xffdeeaf8);
        close.setText("×");
        close.setTextSize(21);
        close.setGravity(Gravity.CENTER);
        close.setContentDescription("關閉餘溫對話浮窗");
        close.setOnClickListener(v -> { clear(); dismissed = true; onDismiss.run(); });
        bar.addView(close, dp(42), dp(42));
        card.addView(bar);
        lines = label(0xffeff6ff);
        lines.setPadding(0, 0, dp(8), dp(9));
        lines.setLineSpacing(dp(3), 1f);
        card.addView(lines);
        IntentFilter filter = new IntentFilter(Intent.ACTION_SCREEN_OFF);
        if (Build.VERSION.SDK_INT >= 33) context.registerReceiver(screenOff, filter, Context.RECEIVER_NOT_EXPORTED);
        else context.registerReceiver(screenOff, filter);
        listening = true;
    }

    private boolean draw() {
        if (!background || context == null) return true;
        try {
            if (deadline <= SystemClock.elapsedRealtime() || !Settings.canDrawOverlays(context)
                    || !context.getSystemService(PowerManager.class).isInteractive()
                    || context.getSystemService(KeyguardManager.class).isKeyguardLocked()) {
                clear();
                return false;
            }
            boolean add = card == null;
            if (add) createWindow();
            params.width = Math.min(dp(width), metrics().widthPixels - dp(16));
            if (left < 0) left = metrics().widthPixels - params.width - dp(12);
            if (top < 0) top = dp(84);
            clamp();
            header.setTextSize(font + 1);
            header.setText(caption);
            lines.setTextSize(font);
            lines.setVisibility(text.isEmpty() ? View.GONE : View.VISIBLE);
            // Keep the newest rows in sight when the panel would cover most of the display.
            int maxLines = Math.max(2, Math.min(20, metrics().heightPixels / Math.max(1, 3 * lines.getLineHeight())));
            lines.setMaxLines(maxLines);
            String[] rows = text.split("\n");
            StringBuilder latest = new StringBuilder();
            for (int n = Math.max(0, rows.length - maxLines); n < rows.length; n++) {
                if (latest.length() != 0) latest.append('\n');
                latest.append(limit(rows[n], Math.max(8, (width - 20) / font)));
            }
            lines.setText(latest.toString());
            if (add) wm.addView(card, params);
            else wm.updateViewLayout(card, params);
            return true;
        } catch (RuntimeException lost) { clear(); return false; }
    }

    private void removeWindow() {
        if (listening) {
            try { context.unregisterReceiver(screenOff); } catch (IllegalArgumentException ignored) { }
            listening = false;
        }
        if (card != null) {
            try { wm.removeViewImmediate(card); } catch (RuntimeException ignored) { }
        }
        card = null;
        header = lines = null;
        wm = null;
        params = null;
    }

    void clear() {
        main.removeCallbacks(expire);
        removeWindow();
        caption = text = "";
        context = null;
        dismissed = false;
        deadline = 0;
    }
}
