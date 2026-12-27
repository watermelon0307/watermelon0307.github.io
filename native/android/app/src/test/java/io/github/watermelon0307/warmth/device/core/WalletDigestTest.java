package io.github.watermelon0307.warmth.device.core;

import org.junit.Test;
import static org.junit.Assert.*;
import java.time.Instant;
import java.time.ZoneId;

public class WalletDigestTest {
    private static final ZoneId TZ=ZoneId.of("Asia/Taipei");
    private static final long T=Instant.parse("2026-12-26T15:57:30Z").toEpochMilli();

    @Test public void 當日手動分享與撤回() {
        WalletDigest d=WalletDigest.share(true,"CNY",820,-150.5,.425,149,T,TZ);
        WalletDigest r=WalletDigest.current(d.pack(),T+123,TZ);
        assertNotNull(r);
        assertEquals("CNY",r.currency);
        assertEquals("820",r.label(r.spending));
        assertEquals("-150.5",r.label(r.available));
        assertEquals("42.5%",r.goal());
        assertEquals("149",r.label(r.renewal));
        assertEquals("12/26 23:57",r.asOf(TZ));
        assertNull(WalletDigest.current(null,T,TZ));
        assertNull(WalletDigest.current(d.pack(),T+150000,TZ));
        assertNull(WalletDigest.current(d.pack(),T-1,TZ));
        assertNull(WalletDigest.current(d.pack(),T,ZoneId.of("Asia/Tokyo")));
    }
    @Test public void 只分享支出也能顯示() {
        WalletDigest d=WalletDigest.share(true,"TWD",0,null,null,null,T,TZ);
        WalletDigest r=WalletDigest.current(d.pack(),T,TZ);
        assertNotNull(r);
        assertEquals("0",r.label(r.spending));
        assertNull(r.renewal);
        assertNull(r.available);
        assertNull(r.progress);
        assertEquals("—",r.goal());
    }
    @Test public void 不收未確認或額外的資料() {
        assertThrows(IllegalArgumentException.class,()->WalletDigest.share(false,"TWD",6,null,null,null,T,TZ));
        assertThrows(IllegalArgumentException.class,()->WalletDigest.share(true,"USD my bank",6,null,null,null,T,TZ));
        assertThrows(IllegalArgumentException.class,()->WalletDigest.share(true,"CNY",3,4,1.2,10,T,TZ));
        assertThrows(IllegalArgumentException.class,()->WalletDigest.share(true,"TWD",0,null,null,-1,T,TZ));
        for(Object value:new Object[]{null,"4","午餐",Double.NaN,Double.POSITIVE_INFINITY,1e16})
            assertThrows(IllegalArgumentException.class,()->WalletDigest.share(true,"CNY",value,null,null,null,T,TZ));
        WalletDigest d=WalletDigest.share(true,"TWD",120,null,null,null,T,TZ);
        assertNull(WalletDigest.current(d.pack()+"|帳單",T,TZ));
        assertNull(WalletDigest.current(d.pack().replace("120.0","NaN"),T,TZ));
    }
}
