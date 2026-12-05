package io.github.watermelon0307.warmth;

import android.content.pm.ActivityInfo;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import io.github.watermelon0307.warmth.device.NudgeJobService;
import io.github.watermelon0307.warmth.device.WarmthDevicePlugin;
import io.github.watermelon0307.warmth.device.WarmthPhonePlugin;
import io.github.watermelon0307.warmth.screen.ScreenSensePlugin;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // 本地外掛要在 super.onCreate 之前註冊（Capacitor 官方寫法）
        registerPlugin(ScreenSensePlugin.class);
        // 「這台手機」的其他原生功能（開 App、通知、使用時間、放下手機、懸浮泡泡、分享進來）：device/
        registerPlugin(WarmthDevicePlugin.class);
        // 鎖機時也鎖住真的手機螢幕（裝置管理員 lockNow）：device/WarmthPhonePlugin.java，網頁端在 os/phone-agent.js
        registerPlugin(WarmthPhonePlugin.class);
        super.onCreate(savedInstanceState);
        NudgeJobService.ensureChannel(this);
        EdgeToEdge.enable(this);
        // 手機只用直向（WARMTH OS 是一支直式手機的設計）；平板（最短邊 600dp 以上）直向、橫向都可以。
        // Android 16 起大螢幕本來就會忽略方向限制，這裡也不去擋。
        if (getResources().getConfiguration().smallestScreenWidthDp < 600) {
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_USER_PORTRAIT);
        }
    }
}
