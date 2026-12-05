package io.github.watermelon0307.warmth.device;

import android.app.admin.DeviceAdminReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;

/**
 * 「鎖機時也鎖住真的手機螢幕」用的裝置管理員（WarmthPhonePlugin）。
 * 只宣告一項政策 force-lock（res/xml/device_admin.xml）：能做的只有 DevicePolicyManager.lockNow()——關掉螢幕、鎖上，
 * 回來要她自己的密碼。不能清資料、不能改密碼、不能看手機裡的任何東西。
 * 她在「TA 與手機」按「授權」、在系統畫面按「啟用」才會生效；「解除授權」或系統的「裝置管理應用程式」隨時可以關。
 * 裝置管理員要先停用才能解除安裝餘溫（系統規定）。
 */
public class WarmthAdminReceiver extends DeviceAdminReceiver {

    public static ComponentName component(Context c) {
        return new ComponentName(c, WarmthAdminReceiver.class);
    }

    /** 她在系統設定停用前，系統會顯示這句 */
    @Override
    public CharSequence onDisableRequested(Context context, Intent intent) {
        return "停用之後，TA 鎖機時就不會再關掉這支手機的螢幕；餘溫裡的鎖屏照舊。";
    }
}
