package io.github.watermelon0307.warmth;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.media.projection.MediaProjectionConfig;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Bundle;

/**
 * 透明的小畫面，只用來跳出系統的「要開始分享螢幕嗎？」：從懸浮泡泡按「給 TA 看這個畫面」時用。
 * 它在自己的工作裡（不會把餘溫拉到前面），結束後底下還是她剛剛在看的 App，服務再截那個畫面。
 */
public class CaptureConsentActivity extends Activity {

    static final String EXTRA_REQ = "req";
    private static final int REQ = 7303;
    private String req;
    private boolean asked;

    static void start(Context c, String req) {
        Intent i = new Intent(c, CaptureConsentActivity.class).putExtra(EXTRA_REQ, req);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION | Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS);
        c.startActivity(i);
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        req = getIntent().getStringExtra(EXTRA_REQ);
        if (b != null) asked = b.getBoolean("asked");
        if (asked) return;
        asked = true;
        MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        try {
            // 截「現在這個畫面」：直接要整個螢幕（Android 14 起不然會先問要分享哪一個 App）
            Intent ask = Build.VERSION.SDK_INT >= 34 ? mpm.createScreenCaptureIntent(MediaProjectionConfig.createConfigForDefaultDisplay()) : mpm.createScreenCaptureIntent();
            startActivityForResult(ask, REQ);
        } catch (Exception e) {
            done(null, "error", "這支手機打不開螢幕分享");
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putBoolean("asked", asked);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQ) return;
        if (resultCode != RESULT_OK || data == null) {
            done(null, "cancel", "妳沒有同意，這次就不截了");
            return;
        }
        Intent svc = new Intent(this, ScreenCaptureService.class).setAction(ScreenCaptureService.ACTION_ONCE)
            .putExtra(ScreenCaptureService.EXTRA_CODE, resultCode)
            .putExtra(ScreenCaptureService.EXTRA_DATA, data)
            .putExtra(ScreenCaptureService.EXTRA_REQ, req)
            .putExtra(ScreenCaptureService.EXTRA_DELAY, 650L);
        try {
            if (Build.VERSION.SDK_INT >= 26) startForegroundService(svc);
            else startService(svc);
        } catch (Exception e) {
            done(null, "error", "螢幕分享沒有開始：" + e.getMessage());
            return;
        }
        finish();
        overridePendingTransition(0, 0);
    }

    private void done(com.getcapacitor.JSObject ok, String code, String text) {
        Hub.CaptureCallback cb = req == null ? null : Hub.captures.remove(req);
        if (cb != null) cb.done(ok, code, text);
        finish();
        overridePendingTransition(0, 0);
    }
}
