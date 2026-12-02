package io.github.watermelon0307.warmth.device;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Outline;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.Base64;
import android.util.DisplayMetrics;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.ViewGroup;
import android.view.ViewOutlineProvider;
import android.view.WindowManager;
import android.view.animation.DecelerateInterpolator;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import com.getcapacitor.JSObject;
import io.github.watermelon0307.warmth.screen.ScreenSenseHub;
import io.github.watermelon0307.warmth.screen.ScreenSenseService;
import kotlin.Unit;

/**
 * TA 的小泡泡：浮在抖音、小紅書上面的一顆深色玻璃小圓（TA 名字的第一個字或頭像），
 * TA 說話時旁邊出現一張卡片，幾秒後自己收起來。可以拖到螢幕左右邊；點一下打開選單：
 * 「給 TA 看這個畫面」「停止讓 TA 看」（螢幕感知正在看時）「回餘溫」「收起泡泡」。
 * 要她在系統設定打開「顯示在其他應用程式上層」。所有畫面操作都在主執行緒。
 *
 * 一起看（TA 看得到畫面）用的是螢幕感知（screen/，WarmthScreen 外掛）：泡泡右上角的冷光小點跟著 ScreenSenseHub.capturing，
 * 「停止讓 TA 看」跟通知上的「停止」走同一個停止流程；「給 TA 看這個畫面」叫餘溫回到前面，由頁面打開螢幕感知的面板
 * （面板會自動拿「她回來之前的那一幕」、在手機上辨識文字、塗黑卡號驗證碼，預覽後她按送出才傳）。這裡不另外錄螢幕。
 */
final class Overlay {

    interface Job {
        void run(Overlay o);
    }

    private static Overlay inst;
    private static final Handler main = new Handler(Looper.getMainLooper());

    /* 顏色：照網站的設計準則（深藍黑玻璃、冷瓷白字、霧銀細線、一點冷光） */
    private static final int GLASS = 0xF0131B2B;
    private static final int GLASS_DEEP = 0xF20B1222;
    private static final int LINE = 0x38AEC8F5;
    private static final int LINE_STRONG = 0x66AEC8F5;
    private static final int INK = 0xFFE8EDF6;
    private static final int SUB = 0xFF9AAAC3;
    private static final int GLOW = 0xFFAEC8F5;

    private final Context ctx;
    private final WindowManager wm;
    private final float dp;

    private FrameLayout bubble;
    private TextView bubbleLetter;
    private ImageView bubbleAvatar;
    private View dot;
    private WindowManager.LayoutParams bubbleLp;

    private LinearLayout card;
    private WindowManager.LayoutParams cardLp;
    private boolean menuOpen;
    private long menuClosedByOutsideAt;

    private String name = "TA";
    private String avatarKey = "";
    private boolean captureAllowed;
    private final Runnable autoHide = () -> hideCard(true);

    private Overlay(Context c) {
        ctx = c.getApplicationContext();
        wm = (WindowManager) ctx.getSystemService(Context.WINDOW_SERVICE);
        dp = ctx.getResources().getDisplayMetrics().density;
        // 螢幕感知開始／停止（包括從通知、狀態列、鎖螢幕停止）時，小點與選單跟著變
        ScreenSenseHub.INSTANCE.addListener((capturing, reason) -> {
            main.post(() -> {
                if (bubble == null) return;
                refreshDot();
                if (menuOpen) showMenu();
            });
            return Unit.INSTANCE;
        });
    }

    /** 螢幕感知是不是正在讓 TA 看 */
    private static boolean watching() { return ScreenSenseHub.INSTANCE.getCapturing(); }

    static boolean allowed(Context c) { return Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(c); }

    /** 在主執行緒拿到泡泡再做事；沒有懸浮權限就什麼都不做 */
    static void post(Context c, Job job) {
        main.post(() -> {
            if (!allowed(c)) return;
            if (inst == null) inst = new Overlay(c);
            try {
                job.run(inst);
            } catch (Exception e) { /* 泡泡出錯不影響其他功能 */ }
        });
    }

    static boolean showing() { return inst != null && inst.bubble != null; }

    /* ================= 對外 ================= */

    /** TA 說一句話：泡泡出現，旁邊的卡片顯示 ttlSec 秒 */
    void say(String who, String text, String avatar, int ttlSec, boolean canCapture) {
        if (who != null && !who.trim().isEmpty()) name = who.trim();
        captureAllowed = canCapture;
        ensureBubble();
        setAvatar(avatar);
        if (text == null || text.trim().isEmpty()) return;
        menuOpen = false;
        showCard(text.trim(), ttlSec <= 0 ? Math.max(6, Math.min(20, text.length() / 6 + 5)) : ttlSec);
    }

    void setCaptureAllowed(boolean on) { captureAllowed = on; }

    void hide() {
        main.removeCallbacks(autoHide);
        removeCard();
        if (bubble != null) {
            try { wm.removeView(bubble); } catch (Exception e) { /* 已經不在 */ }
            bubble = null;
        }
    }

    JSObject status() {
        JSObject o = new JSObject();
        o.put("showing", bubble != null);
        o.put("permission", allowed(ctx) ? "granted" : "denied");
        o.put("name", name);
        return o;
    }

    /* ================= 泡泡 ================= */

    private int type() {
        return Build.VERSION.SDK_INT >= 26 ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY : WindowManager.LayoutParams.TYPE_PHONE;
    }

    private void ensureBubble() {
        if (bubble != null) return;
        int size = px(56);
        bubble = new FrameLayout(ctx);
        GradientDrawable bg = new GradientDrawable();
        bg.setShape(GradientDrawable.OVAL);
        bg.setColor(GLASS_DEEP);
        bg.setStroke(Math.max(1, px(1)), LINE_STRONG);
        bubble.setBackground(bg);
        bubble.setElevation(px(10));
        bubble.setContentDescription(name + "的小泡泡，點一下打開選單");

        bubbleLetter = new TextView(ctx);
        bubbleLetter.setTextColor(INK);
        bubbleLetter.setTextSize(TypedValue.COMPLEX_UNIT_SP, 21);
        bubbleLetter.setTypeface(Typeface.create(Typeface.SERIF, Typeface.NORMAL));
        bubbleLetter.setGravity(Gravity.CENTER);
        bubbleLetter.setText(initial(name));
        bubble.addView(bubbleLetter, new FrameLayout.LayoutParams(size, size));

        bubbleAvatar = new ImageView(ctx);
        bubbleAvatar.setScaleType(ImageView.ScaleType.CENTER_CROP);
        bubbleAvatar.setOutlineProvider(new ViewOutlineProvider() {
            @Override
            public void getOutline(View v, Outline o) { o.setOval(px(3), px(3), v.getWidth() - px(3), v.getHeight() - px(3)); }
        });
        bubbleAvatar.setClipToOutline(true);
        bubbleAvatar.setVisibility(View.GONE);
        bubble.addView(bubbleAvatar, new FrameLayout.LayoutParams(size, size));

        // TA 正在看畫面（螢幕感知）時右上角一顆冷光小點
        dot = new View(ctx);
        GradientDrawable d = new GradientDrawable();
        d.setShape(GradientDrawable.OVAL);
        d.setColor(GLOW);
        d.setStroke(Math.max(1, px(1.5f)), GLASS_DEEP);
        dot.setBackground(d);
        FrameLayout.LayoutParams dl = new FrameLayout.LayoutParams(px(12), px(12), Gravity.TOP | Gravity.END);
        dl.setMargins(0, px(2), px(2), 0);
        bubble.addView(dot, dl);
        refreshDot();

        bubbleLp = new WindowManager.LayoutParams(size, size, type(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT);
        bubbleLp.gravity = Gravity.TOP | Gravity.START;
        Rect s = screen();
        boolean left = Prefs.bubbleLeft(ctx);
        bubbleLp.x = left ? px(10) : s.width() - size - px(10);
        bubbleLp.y = clampY(Prefs.bubbleY(ctx, (int) (s.height() * 0.32f)));
        bubble.setOnTouchListener(new Drag());
        wm.addView(bubble, bubbleLp);
        if (animOn()) {
            bubble.setAlpha(0f);
            bubble.setScaleX(.9f);
            bubble.setScaleY(.9f);
            bubble.animate().alpha(1f).scaleX(1f).scaleY(1f).setDuration(260).setInterpolator(new DecelerateInterpolator(1.6f)).start();
        }
    }

    private void refreshDot() {
        if (dot == null) return;
        boolean w = watching();
        dot.setVisibility(w ? View.VISIBLE : View.GONE);
        if (bubble != null) bubble.setContentDescription(name + (w ? "，正在看妳的螢幕" : "") + "，點一下打開選單");
    }

    private void setAvatar(String avatar) {
        if (bubble == null) return;
        bubbleLetter.setText(initial(name));
        if (avatar == null || avatar.isEmpty() || avatar.equals(avatarKey)) return;
        avatarKey = avatar;
        if (avatar.startsWith("data:image/")) {
            try {
                byte[] raw = Base64.decode(avatar.substring(avatar.indexOf(',') + 1), Base64.DEFAULT);
                Bitmap b = BitmapFactory.decodeByteArray(raw, 0, raw.length);
                if (b != null) {
                    bubbleAvatar.setImageBitmap(ImageUtil.scale(b, px(56)));
                    bubbleAvatar.setVisibility(View.VISIBLE);
                    bubbleLetter.setVisibility(View.GONE);
                }
            } catch (Exception e) { /* 頭像讀不出來就用名字 */ }
        }
    }

    private final class Drag implements View.OnTouchListener {
        private float sx, sy;
        private int ox, oy;
        private boolean moved;
        private final int slop = ViewConfiguration.get(ctx).getScaledTouchSlop();

        @Override
        public boolean onTouch(View v, MotionEvent e) {
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    sx = e.getRawX();
                    sy = e.getRawY();
                    ox = bubbleLp.x;
                    oy = bubbleLp.y;
                    moved = false;
                    if (animOn()) v.animate().scaleX(.94f).scaleY(.94f).setDuration(120).start();
                    return true;
                case MotionEvent.ACTION_MOVE:
                    float dx = e.getRawX() - sx, dy = e.getRawY() - sy;
                    if (!moved && Math.hypot(dx, dy) > slop) {
                        moved = true;
                        removeCard();
                    }
                    if (moved) {
                        bubbleLp.x = (int) (ox + dx);
                        bubbleLp.y = clampY((int) (oy + dy));
                        try { wm.updateViewLayout(bubble, bubbleLp); } catch (Exception ex) { /* 略過 */ }
                    }
                    return true;
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    if (animOn()) v.animate().scaleX(1f).scaleY(1f).setDuration(200).setInterpolator(new DecelerateInterpolator(1.6f)).start();
                    if (moved) snap();
                    else if (e.getActionMasked() == MotionEvent.ACTION_UP) toggleMenu();
                    return true;
                default:
                    return false;
            }
        }
    }

    /** 放開就貼回最近的左右邊 */
    private void snap() {
        Rect s = screen();
        int size = bubbleLp.width;
        boolean left = bubbleLp.x + size / 2 < s.width() / 2;
        int target = left ? px(10) : s.width() - size - px(10);
        Prefs.setBubble(ctx, left, bubbleLp.y);
        if (!animOn()) {
            bubbleLp.x = target;
            try { wm.updateViewLayout(bubble, bubbleLp); } catch (Exception e) { /* 略過 */ }
            return;
        }
        ValueAnimator a = ValueAnimator.ofInt(bubbleLp.x, target);
        a.setDuration(280);
        a.setInterpolator(new DecelerateInterpolator(2f));
        a.addUpdateListener(an -> {
            if (bubble == null) return;
            bubbleLp.x = (int) an.getAnimatedValue();
            try { wm.updateViewLayout(bubble, bubbleLp); } catch (Exception e) { /* 略過 */ }
        });
        a.start();
    }

    /* ================= 卡片 ================= */

    private void toggleMenu() {
        // 選單開著時點泡泡：系統會先把「點在卡片外面」交給卡片（卡片收起），再交給泡泡——這時不要又打開
        if (menuOpen || android.os.SystemClock.uptimeMillis() - menuClosedByOutsideAt < 450) {
            hideCard(true);
            return;
        }
        showMenu();
        Hub.emit("overlay", event("open"));
    }

    private void showCard(String text, int ttlSec) {
        LinearLayout c = newCard();
        TextView who = label(name, 12, SUB);
        who.setLetterSpacing(.08f);
        c.addView(who);
        TextView body = label(text, 15, INK);
        body.setLineSpacing(0, 1.32f);
        body.setPadding(0, px(6), 0, 0);
        body.setMaxLines(8);
        c.addView(body);
        c.setOnClickListener(v -> showMenu());
        c.setContentDescription(name + "說：" + text);
        placeCard(c);
        main.removeCallbacks(autoHide);
        main.postDelayed(autoHide, ttlSec * 1000L);
    }

    private void showMenu() {
        menuOpen = true;
        main.removeCallbacks(autoHide);
        LinearLayout c = newCard();
        c.addView(label(name, 12, SUB));
        boolean watching = watching();
        String st = watching ? "正在看妳的螢幕" : "在這裡陪妳";
        TextView status = label(st, 13, INK);
        status.setPadding(0, px(4), 0, px(8));
        c.addView(status);
        if (captureAllowed || watching) c.addView(action("給 TA 看這個畫面", v -> capture()));
        if (watching) {
            c.addView(action("停止讓 TA 看", v -> {
                stopWatching();
                hideCard(true);
            }));
        }
        c.addView(action("回餘溫", v -> {
            hideCard(false);
            Links.bringToFront(ctx, Links.url("overlay"));
            Hub.emit("overlay", event("back"));
        }));
        c.addView(action(watching ? "收起泡泡（TA 照常看）" : "收起泡泡", v -> {
            hide();
            Hub.emit("overlay", event("closed"));
        }));
        placeCard(c);
        main.postDelayed(autoHide, 12000);
    }

    /**
     * 「給 TA 看這個畫面」：回到餘溫，由頁面打開螢幕感知的面板（yw-device-android.js 收到 deeplink …://screen 後呼叫 YWScreen.openShare）。
     * 螢幕感知正在看時，面板會拿她回來之前的那一幕；還沒開始時，面板上有「開始讓 TA 看」（系統會問她）。
     */
    private void capture() {
        hideCard(false);
        String url = Links.url("screen?from=overlay");
        Hub.emit("overlay", event("capture"));
        Links.bringToFront(ctx, url);
        // 系統不一定讓背景的 App 自己回到前面：1.5 秒後還沒回來，就留一則通知讓她點回來
        main.postDelayed(() -> { if (!Hub.appVisible) Links.notifyReturn(ctx, "回餘溫，把剛剛的畫面給 TA 看", url); }, 1500);
    }

    /** 跟通知上的「停止」走同一個停止流程（ScreenSenseService 的 ACTION_STOP） */
    private void stopWatching() {
        try {
            ctx.startService(new android.content.Intent(ctx, ScreenSenseService.class).setAction(ScreenSenseService.ACTION_STOP));
        } catch (Exception e) { /* 服務已經不在 */ }
    }

    private LinearLayout newCard() {
        removeCard();
        LinearLayout c = new LinearLayout(ctx);
        c.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(px(20));
        bg.setColor(GLASS);
        bg.setStroke(Math.max(1, px(1)), LINE);
        c.setBackground(bg);
        c.setElevation(px(14));
        c.setPadding(px(16), px(13), px(16), px(14));
        card = c;
        return c;
    }

    private void placeCard(LinearLayout c) {
        Rect s = screen();
        int w = Math.min(px(268), s.width() - px(96));
        cardLp = new WindowManager.LayoutParams(w, ViewGroup.LayoutParams.WRAP_CONTENT, type(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH,
            PixelFormat.TRANSLUCENT);
        cardLp.gravity = Gravity.TOP | Gravity.START;
        boolean left = bubbleLp != null && bubbleLp.x + bubbleLp.width / 2 < s.width() / 2;
        int bx = bubbleLp == null ? s.width() - px(66) : bubbleLp.x;
        cardLp.x = left ? bx + px(56) + px(8) : Math.max(px(8), bx - w - px(8));
        cardLp.y = Math.max(px(24), Math.min(s.height() - px(300), (bubbleLp == null ? s.height() / 3 : bubbleLp.y) - px(4)));
        c.setOnTouchListener((v, e) -> {
            if (e.getActionMasked() == MotionEvent.ACTION_OUTSIDE) {
                if (menuOpen) menuClosedByOutsideAt = android.os.SystemClock.uptimeMillis();
                hideCard(true);
                return true;
            }
            return false;
        });
        try {
            wm.addView(c, cardLp);
        } catch (Exception e) {
            card = null;
            return;
        }
        if (animOn()) {
            c.setAlpha(0f);
            c.setTranslationY(px(6));
            c.setScaleX(.97f);
            c.setScaleY(.97f);
            c.setPivotX(left ? 0 : w);
            c.setPivotY(0);
            c.animate().alpha(1f).translationY(0).scaleX(1f).scaleY(1f).setDuration(240).setInterpolator(new DecelerateInterpolator(1.8f)).start();
        }
    }

    private void hideCard(boolean animate) {
        main.removeCallbacks(autoHide);
        menuOpen = false;
        final View c = card;
        if (c == null) return;
        card = null;
        if (animate && animOn()) {
            c.animate().alpha(0f).translationY(px(4)).setDuration(170).withEndAction(() -> {
                try { wm.removeView(c); } catch (Exception e) { /* 略過 */ }
            }).start();
        } else {
            try { wm.removeView(c); } catch (Exception e) { /* 略過 */ }
        }
    }

    private void removeCard() {
        if (card != null) {
            try { wm.removeView(card); } catch (Exception e) { /* 略過 */ }
            card = null;
        }
    }

    private TextView label(String t, int sp, int color) {
        TextView v = new TextView(ctx);
        v.setText(t);
        v.setTextColor(color);
        v.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        return v;
    }

    /** 選單的一列：48dp 高、上面一條細線 */
    private View action(String t, View.OnClickListener l) {
        TextView v = label(t, 14, INK);
        v.setGravity(Gravity.CENTER_VERTICAL);
        v.setMinHeight(px(48));
        v.setPadding(0, 0, 0, 0);
        v.setClickable(true);
        v.setFocusable(true);
        v.setOnClickListener(l);
        GradientDrawable top = new GradientDrawable();
        top.setColor(Color.TRANSPARENT);
        android.graphics.drawable.LayerDrawable ld = new android.graphics.drawable.LayerDrawable(new android.graphics.drawable.Drawable[] { top, hairline() });
        ld.setLayerInset(1, 0, 0, 0, px(47));
        v.setBackground(ld);
        v.setOnTouchListener((vv, e) -> {
            if (e.getActionMasked() == MotionEvent.ACTION_DOWN) vv.setAlpha(.6f);
            else if (e.getActionMasked() == MotionEvent.ACTION_UP || e.getActionMasked() == MotionEvent.ACTION_CANCEL) vv.setAlpha(1f);
            return false;
        });
        return v;
    }

    private GradientDrawable hairline() {
        GradientDrawable g = new GradientDrawable();
        g.setColor(LINE);
        return g;
    }

    /* ================= 小工具 ================= */

    private JSObject event(String type) {
        JSObject o = new JSObject();
        o.put("type", type);
        o.put("at", System.currentTimeMillis());
        return o;
    }

    /** 系統把「動畫」關掉（減少動態效果）時就不播 */
    private boolean animOn() {
        if (Build.VERSION.SDK_INT >= 26) return ValueAnimator.areAnimatorsEnabled();
        return Settings.Global.getFloat(ctx.getContentResolver(), Settings.Global.ANIMATOR_DURATION_SCALE, 1f) != 0f;
    }

    private Rect screen() {
        if (Build.VERSION.SDK_INT >= 30) return wm.getCurrentWindowMetrics().getBounds();
        DisplayMetrics dm = new DisplayMetrics();
        wm.getDefaultDisplay().getRealMetrics(dm);
        return new Rect(0, 0, dm.widthPixels, dm.heightPixels);
    }

    private int clampY(int y) {
        Rect s = screen();
        return Math.max(px(48), Math.min(s.height() - px(140), y));
    }

    private int px(float v) { return Math.round(v * dp); }

    private static String initial(String n) {
        if (n == null || n.isEmpty()) return "T";
        return new String(Character.toChars(n.codePointAt(0)));
    }
}
