package io.github.watermelon0307.warmth.device;

import android.app.admin.DevicePolicyManager;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Handler;
import android.os.Looper;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * 原生外掛 WarmthPhone：「鎖機時也鎖住真的手機螢幕」（只有 Android；網頁端在 os/phone-agent.js，透過 YWNative.plugin 取得）。
 *
 * status()                      → { supported, adminActive }
 * requestAdmin({ explanation }) → 打開系統的「啟用裝置管理員」畫面，她回來之後 → { supported, adminActive, canceled }
 * lockNow()                     → 關掉螢幕並鎖上 → { supported, adminActive, locked:true }；還沒授權 reject(…, "NEED_SETUP")
 * removeAdmin()                 → 停用裝置管理員 → { supported, adminActive }
 * 失敗一律 reject(台灣繁體中文說明, 錯誤碼 UNSUPPORTED／NEED_SETUP／DENIED)，跟 WarmthDevice 一樣。
 *
 * 誠實的範圍：lockNow 只是「關螢幕＋鎖上」，她用自己的密碼（PIN、圖形、密碼）就回得來，擋不住她；
 * Android 規定這一次之後要輸入密碼，指紋或臉部解鎖可能暫時不能用。餘溫裡的鎖屏（誰鎖的、條件、解鎖時間、緊急解鎖）由網頁照舊顯示。
 * 什麼時候呼叫、要不要呼叫（她有沒有打開開關、TA 有沒有鎖機權限、每天次數）全部由網頁決定；這裡只做這四件事。
 * （phone-harness 那種從電腦用 adb 操作手機的做法，在手機上的 App 裡用不了，所以不走那條路。）
 */
@CapacitorPlugin(name = "WarmthPhone")
public class WarmthPhonePlugin extends Plugin {

    private static final String DEFAULT_WHY =
        "餘溫只拿「鎖定螢幕」這一項權限：你允許的角色鎖機、或夜間門禁到點時，順便把螢幕關掉。回來要用你自己的密碼，餘溫不能清除資料、不能改密碼，也看不到手機裡的東西。";

    private final Handler main = new Handler(Looper.getMainLooper());

    private DevicePolicyManager dpm() {
        return (DevicePolicyManager) getContext().getSystemService(Context.DEVICE_POLICY_SERVICE);
    }

    private ComponentName admin() {
        return WarmthAdminReceiver.component(getContext());
    }

    /** 有些裝置（例如部分平板、手錶、車機）沒有裝置管理員這項功能 */
    private boolean supported() {
        return dpm() != null && getContext().getPackageManager().hasSystemFeature(PackageManager.FEATURE_DEVICE_ADMIN);
    }

    private boolean active() {
        DevicePolicyManager d = dpm();
        return d != null && d.isAdminActive(admin());
    }

    private JSObject state() {
        JSObject o = new JSObject();
        o.put("supported", supported());
        o.put("adminActive", active());
        return o;
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(state());
    }

    @PluginMethod
    public void requestAdmin(PluginCall call) {
        if (!supported()) {
            call.reject("這支手機沒有「裝置管理員」功能，餘溫關不了它的螢幕", "UNSUPPORTED");
            return;
        }
        if (active()) {
            JSObject o = state();
            o.put("canceled", false);
            call.resolve(o);
            return;
        }
        String why = call.getString("explanation", DEFAULT_WHY);
        if (why == null || why.trim().isEmpty()) why = DEFAULT_WHY;
        if (why.length() > 400) why = why.substring(0, 400);
        Intent i = new Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN);
        i.putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, admin());
        i.putExtra(DevicePolicyManager.EXTRA_ADD_EXPLANATION, why);
        try {
            // 系統畫面回來時交給 onAdminResult（Capacitor 的 @ActivityCallback）
            startActivityForResult(call, i, "onAdminResult");
        } catch (ActivityNotFoundException | SecurityException e) {
            call.reject("這支手機打不開「啟用裝置管理員」的畫面", "UNSUPPORTED");
            getBridge().releaseCall(call);
        }
    }

    @ActivityCallback
    private void onAdminResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        // 以系統實際的狀態為準（有的品牌按了「啟用」回來的 resultCode 不一定是 OK）
        JSObject o = state();
        o.put("canceled", !active());
        call.resolve(o);
        getBridge().releaseCall(call);
    }

    @PluginMethod
    public void lockNow(PluginCall call) {
        if (!supported()) {
            call.reject("這支手機沒有「裝置管理員」功能，餘溫關不了它的螢幕", "UNSUPPORTED");
            return;
        }
        if (!active()) {
            call.reject("還沒授權：到「TA 與手機」的「真的手機螢幕」按「授權」，餘溫才關得了螢幕", "NEED_SETUP");
            return;
        }
        try {
            dpm().lockNow();
        } catch (SecurityException e) {
            call.reject("系統不讓餘溫關螢幕（可能剛剛被停用了）", "DENIED");
            return;
        }
        JSObject o = state();
        o.put("locked", true);
        call.resolve(o);
    }

    @PluginMethod
    public void removeAdmin(PluginCall call) {
        DevicePolicyManager d = dpm();
        if (d == null || !active()) {
            call.resolve(state());
            return;
        }
        try {
            d.removeActiveAdmin(admin());
        } catch (SecurityException e) {
            call.reject("系統不讓餘溫自己停用；請到系統設定的「裝置管理應用程式」關掉餘溫", "DENIED");
            return;
        }
        // 系統停用是非同步的（先送「已停用」廣播再移除）：最多等 2 秒，回報真的狀態
        waitInactive(call, 10);
    }

    private void waitInactive(PluginCall call, int triesLeft) {
        if (!active() || triesLeft <= 0) {
            call.resolve(state());
            return;
        }
        main.postDelayed(() -> waitInactive(call, triesLeft - 1), 200);
    }
}
