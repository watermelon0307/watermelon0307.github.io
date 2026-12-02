package io.github.watermelon0307.warmth.device.core;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.Test;

public class NotifStoreTest {

    static final long H = 3600_000L;

    static NotifStore.Item it(String key, String pkg, String app, long at, boolean reply) {
        return new NotifStore.Item(key, pkg, app, app, "小安", "晚上要不要一起吃飯？", at, reply ? new Object() : null);
    }

    @Test
    public void 最多五十則_新的在前() {
        NotifStore s = new NotifStore();
        for (int i = 0; i < 60; i++) s.put(it("k" + i, "jp.naver.line.android", "line", 1000 + i, false), 2000);
        assertEquals(50, s.size());
        List<NotifStore.Item> r = s.recent("", 0, 3, 2000);
        assertEquals(Arrays.asList("k59", "k58", "k57"), Arrays.asList(r.get(0).key, r.get(1).key, r.get(2).key));
        assertNull(s.get("k0"));
    }

    @Test
    public void 超過一天就丟() {
        NotifStore s = new NotifStore();
        s.put(it("old", "p", "line", 0, false), 0);
        s.put(it("new", "p", "line", 20 * H, false), 20 * H);
        assertEquals(1, s.recent("", 0, 10, 25 * H).size());
    }

    @Test
    public void 同一則更新會移到最新_可以篩App() {
        NotifStore s = new NotifStore();
        s.put(it("a", "jp.naver.line.android", "line", 1, true), 10);
        s.put(it("b", "com.tencent.mm", "wechat", 2, false), 10);
        s.put(it("a", "jp.naver.line.android", "line", 3, true), 10);
        assertEquals("a", s.recent("", 0, 10, 10).get(0).key);
        assertEquals(1, s.recent("wechat", 0, 10, 10).size());
        assertEquals(1, s.recent("com.tencent.mm", 0, 10, 10).size());
        assertTrue(s.get("a").canReply);
        assertFalse(s.get("b").canReply);
    }

    @Test
    public void 從允許清單拿掉就一起丟掉() {
        NotifStore s = new NotifStore();
        s.put(it("a", "jp.naver.line.android", "line", 1, true), 10);
        s.put(it("b", "com.tencent.mm", "wechat", 2, false), 10);
        Map<String, String> allow = new HashMap<>();
        allow.put("com.tencent.mm", "wechat");
        s.keepOnly(allow);
        assertEquals(1, s.size());
        assertNull(s.get("a"));
    }

    @Test
    public void 用名字找App() {
        List<AppMatch.Entry> apps = Arrays.asList(new AppMatch.Entry("小紅書", "com.xingin.xhs"), new AppMatch.Entry("抖音極速版", "com.ss.android.ugc.aweme.lite"),
            new AppMatch.Entry("抖音", "com.ss.android.ugc.aweme"), new AppMatch.Entry("ＹｏｕＴｕｂｅ", "com.google.android.youtube"), new AppMatch.Entry("LINE", "jp.naver.line.android"));
        assertEquals(2, AppMatch.best(apps, "抖音"));
        assertEquals(0, AppMatch.best(apps, "小紅"));
        assertEquals(3, AppMatch.best(apps, "youtube"));
        assertEquals(4, AppMatch.best(apps, "line"));
        assertEquals(1, AppMatch.best(apps, "極速版"));
        assertEquals(-1, AppMatch.best(apps, "微信"));
        assertEquals(-1, AppMatch.best(apps, " "));
        assertEquals(0, AppMatch.best(apps, "com.xingin.xhs"));
    }
}
