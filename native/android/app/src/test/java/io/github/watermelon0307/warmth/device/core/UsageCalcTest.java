package io.github.watermelon0307.warmth.device.core;

import static org.junit.Assert.assertEquals;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import org.junit.Test;

public class UsageCalcTest {

    static final long M = 60_000L;
    static final String DY = "com.ss.android.ugc.aweme";
    static final String XHS = "com.xingin.xhs";

    static UsageCalc.Ev ev(String pkg, int type, long minute) { return new UsageCalc.Ev(pkg, "A", type, minute * M); }

    @Test
    public void 一段一段加起來() {
        List<UsageCalc.Ev> e = Arrays.asList(
            ev(DY, UsageCalc.RESUMED, 10), ev(DY, UsageCalc.PAUSED, 40),
            ev(XHS, UsageCalc.RESUMED, 40), ev(XHS, UsageCalc.PAUSED, 55),
            ev(DY, UsageCalc.RESUMED, 60), ev(DY, UsageCalc.PAUSED, 70));
        Map<String, Long> f = UsageCalc.foreground(e, 0, 0, 100 * M, 100 * M);
        assertEquals(40 * M, (long) f.get(DY));
        assertEquals(15 * M, (long) f.get(XHS));
    }

    @Test
    public void 只算範圍內的部分() {
        List<UsageCalc.Ev> e = Arrays.asList(ev(DY, UsageCalc.RESUMED, 10), ev(DY, UsageCalc.PAUSED, 40));
        Map<String, Long> f = UsageCalc.foreground(e, 0, 30 * M, 100 * M, 100 * M);
        assertEquals(10 * M, (long) f.get(DY));
    }

    @Test
    public void 查詢開始前就在前景() {
        List<UsageCalc.Ev> e = Arrays.asList(ev(DY, UsageCalc.PAUSED, 20));
        Map<String, Long> f = UsageCalc.foreground(e, 5 * M, 5 * M, 100 * M, 100 * M);
        assertEquals(15 * M, (long) f.get(DY));
    }

    @Test
    public void 還開著的算到現在_關螢幕就停() {
        List<UsageCalc.Ev> e = Arrays.asList(ev(DY, UsageCalc.RESUMED, 10), new UsageCalc.Ev("", "", UsageCalc.SCREEN_OFF, 25 * M), ev(XHS, UsageCalc.RESUMED, 30));
        Map<String, Long> f = UsageCalc.foreground(e, 0, 0, 100 * M, 50 * M);
        assertEquals(15 * M, (long) f.get(DY));
        assertEquals(20 * M, (long) f.get(XHS));
    }

    @Test
    public void 同一個App換畫面不算離開() {
        List<UsageCalc.Ev> e = Arrays.asList(
            new UsageCalc.Ev(DY, "Main", UsageCalc.RESUMED, 0), new UsageCalc.Ev(DY, "Detail", UsageCalc.RESUMED, 5 * M),
            new UsageCalc.Ev(DY, "Main", UsageCalc.PAUSED, 5 * M), new UsageCalc.Ev(DY, "Main", UsageCalc.STOPPED, 6 * M),
            new UsageCalc.Ev(DY, "Detail", UsageCalc.PAUSED, 20 * M));
        assertEquals(20 * M, (long) UsageCalc.foreground(e, 0, 0, 100 * M, 100 * M).get(DY));
    }

    @Test
    public void 連續使用_中間回個訊息不算中斷() {
        List<UsageCalc.Ev> e = Arrays.asList(
            ev(DY, UsageCalc.RESUMED, 0), ev(DY, UsageCalc.PAUSED, 30),
            ev("jp.naver.line.android", UsageCalc.RESUMED, 30), ev("jp.naver.line.android", UsageCalc.PAUSED, 32),
            ev(DY, UsageCalc.RESUMED, 32));
        assertEquals(50 * M, UsageCalc.currentSession(e, DY, 0, 50 * M, 3 * M));
        // 中間離開 10 分鐘：重新算
        List<UsageCalc.Ev> e2 = Arrays.asList(ev(DY, UsageCalc.RESUMED, 0), ev(DY, UsageCalc.PAUSED, 30), ev(DY, UsageCalc.RESUMED, 40));
        assertEquals(10 * M, UsageCalc.currentSession(e2, DY, 0, 50 * M, 3 * M));
        // 已經離開很久：0
        List<UsageCalc.Ev> e3 = Arrays.asList(ev(DY, UsageCalc.RESUMED, 0), ev(DY, UsageCalc.PAUSED, 30));
        assertEquals(0, UsageCalc.currentSession(e3, DY, 0, 50 * M, 3 * M));
    }

    @Test
    public void 漏掉離開事件不會算出一整天() {
        List<UsageCalc.Ev> e = Arrays.asList(ev(DY, UsageCalc.RESUMED, 0));
        long f = UsageCalc.foreground(e, 0, 0, 24 * 60 * M, 24 * 60 * M).get(DY);
        assertEquals(UsageCalc.MAX_SESSION_MS, f);
    }

    @Test
    public void 提醒_超過才提醒_冷卻45分鐘() {
        NudgeLogic.Rule r = new NudgeLogic.Rule("douyin", Arrays.asList(DY, "com.ss.android.ugc.aweme.lite"), 30, "official_shenyan", "沈硯", Arrays.asList("看很久了，眼睛休息一下好不好"));
        List<NudgeLogic.Rule> rules = Arrays.asList(r);
        Map<String, Long> last = new HashMap<>();
        Random rnd = new Random(1);
        List<UsageCalc.Ev> e = new ArrayList<>(Arrays.asList(ev("com.ss.android.ugc.aweme.lite", UsageCalc.RESUMED, 0)));
        assertEquals(0, NudgeLogic.due(rules, e, 0, 20 * M, last, rnd).size());
        List<NudgeLogic.Fire> f = NudgeLogic.due(rules, e, 0, 35 * M, last, rnd);
        assertEquals(1, f.size());
        assertEquals(35, f.get(0).minutes);
        assertEquals("沈硯想跟妳說句話", NudgeLogic.body(f.get(0), false));
        assertEquals("看很久了，眼睛休息一下好不好", NudgeLogic.body(f.get(0), true));
        last.put(r.key(), 35 * M);
        assertEquals(0, NudgeLogic.due(rules, e, 0, 70 * M, last, rnd).size());
        assertEquals(1, NudgeLogic.due(rules, e, 0, 81 * M, last, rnd).size());
    }

    @Test
    public void 提醒分鐘數有上下限() {
        assertEquals(5, new NudgeLogic.Rule("a", null, 0, null, null, null).afterMin);
        assertEquals("TA", new NudgeLogic.Rule("a", null, 0, null, "", null).name);
    }

    @Test
    public void 剪字不切壞表情符號() {
        assertEquals("ab…", NudgeLogic.clip("abcdef", 3));
        assertEquals("😀😀…", NudgeLogic.clip("😀😀😀😀", 3));
        assertEquals("短", NudgeLogic.clip("短", 3));
    }
}
