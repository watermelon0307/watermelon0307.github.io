package io.github.watermelon0307.warmth;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

/**
 * 餘溫 App 的唯一畫面：Capacitor 的 WebView 載入線上的 https://watermelon0307.github.io/（capacitor.config.json 的 server.url），
 * 原生功能由 WarmthDevicePlugin 交給頁面裡的 YWDevice。分享、warmth:// 連結都會經過 Bridge 交給外掛的 handleOnNewIntent。
 */
public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(WarmthDevicePlugin.class);   // 自己的外掛要在 super.onCreate 之前登記
        super.onCreate(savedInstanceState);
        // 網站還沒載好之前也是夜色，不閃白
        if (bridge != null && bridge.getWebView() != null) bridge.getWebView().setBackgroundColor(0xFF070D1F);
        ScreenCaptureService.ensureChannel(this);
        NudgeJobService.ensureChannel(this);
    }

    @Override
    public void onResume() {
        super.onResume();
        Hub.appVisible = true;
    }

    @Override
    public void onPause() {
        Hub.appVisible = false;
        super.onPause();
    }
}
