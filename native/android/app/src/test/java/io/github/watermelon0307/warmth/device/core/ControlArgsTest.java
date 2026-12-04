package io.github.watermelon0307.warmth.device.core;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.time.ZoneId;
import org.junit.Test;

public class ControlArgsTest {

    @Test
    public void 時間() {
        assertArrayEquals(new int[] { 7, 30 }, ControlArgs.time("07:30"));
        assertArrayEquals(new int[] { 7, 5 }, ControlArgs.time(" 7：05 "));
        assertNull(ControlArgs.time("24:00"));
        assertNull(ControlArgs.time("7:60"));
        assertNull(ControlArgs.time("七點半"));
        assertNull(ControlArgs.time(null));
    }

    @Test
    public void 日期時間_照手機的時區() {
        ZoneId tpe = ZoneId.of("Asia/Taipei");
        assertEquals(1798110000000L, ControlArgs.dateTime("2026-12-24 19:00", tpe));
        assertEquals(-1, ControlArgs.dateTime("2026-12-32 19:00", tpe));
        assertEquals(-1, ControlArgs.dateTime("2026-02-30 08:00", tpe));
        assertEquals(-1, ControlArgs.dateTime("明天晚上", tpe));
        assertEquals(-1, ControlArgs.dateTime(null, tpe));
    }

    @Test
    public void 音量換成系統的格數() {
        assertEquals(0, ControlArgs.volumeIndex(0, 15));
        assertEquals(15, ControlArgs.volumeIndex(100, 15));
        assertEquals(6, ControlArgs.volumeIndex(40, 15));
        assertEquals(15, ControlArgs.volumeIndex(250, 15));
        assertEquals(0, ControlArgs.volumeIndex(-5, 15));
        assertEquals(0, ControlArgs.volumeIndex(50, 0));
        assertEquals(40, ControlArgs.volumePercent(6, 15));
        assertEquals(100, ControlArgs.volumePercent(15, 15));
    }

    @Test
    public void 設定頁只開清單裡的() {
        assertEquals("android.settings.WIFI_SETTINGS", ControlArgs.settingsAction("WiFi"));
        assertEquals("app", ControlArgs.settingsAction("餘溫"));
        assertNull(ControlArgs.settingsAction("開發人員選項"));
        assertNull(ControlArgs.settingsAction("無障礙"));
        assertNull(ControlArgs.settingsAction("android.settings.ACCESSIBILITY_SETTINGS"));
        assertNull(ControlArgs.settingsAction(null));
    }

    @Test
    public void 只收https網址() {
        assertTrue(ControlArgs.httpsUrl("https://zh.wikipedia.org/wiki/Cat"));
        assertFalse(ControlArgs.httpsUrl("http://example.com"));
        assertFalse(ControlArgs.httpsUrl("intent://scan/#Intent;scheme=zxing;end"));
        assertFalse(ControlArgs.httpsUrl("javascript:alert(1)"));
        assertFalse(ControlArgs.httpsUrl("https://exa mple.com"));
        assertFalse(ControlArgs.httpsUrl("https://localhost"));
        assertFalse(ControlArgs.httpsUrl(null));
    }

    @Test
    public void 連結與收件人() {
        assertEquals("geo:0,0?q=%E5%8F%B0%E5%8C%97%20101", ControlArgs.geoUri("台北 101"));
        assertEquals("+886912345678", ControlArgs.recipient("+886 912-345-678".replace("-", "").replace(" ", "")));
        assertEquals("a@b.co", ControlArgs.recipient("a@b.co?cc=x@y.z".split("\\?")[0]));
        assertEquals("0912345678bodyhi", ControlArgs.recipient("0912345678&body=hi"));
        assertEquals(5, ControlArgs.clamp(3, 5, 10));
    }
}
