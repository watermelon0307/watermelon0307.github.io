package io.github.watermelon0307.warmth.device.core;

import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/** 桌面只收四個彙總數字。沒有帳戶、名稱、卡片、相片或交易。 */
public final class WalletDigest {
    public final String currency;
    public final Double spending, available, progress, renewal;
    public final long created;
    private final LocalDate date;

    private WalletDigest(String currency, Double spending, Double available, Double progress,
                         Double renewal, long created, LocalDate date) {
        this.currency = currency;
        this.spending = spending;
        this.available = available;
        this.progress = progress;
        this.renewal = renewal;
        this.created = created;
        this.date = date;
    }

    private static Double number(Object v) {
        if (v == null) return null;
        if (!(v instanceof Number)) throw new IllegalArgumentException();
        double n = ((Number) v).doubleValue();
        if (!Double.isFinite(n) || Math.abs(n) > 1e14) throw new IllegalArgumentException();
        return n;
    }

    public static WalletDigest share(boolean approved, String currency, Object spending,
                                     Object available, Object progress, Object renewal,
                                     long now, ZoneId zone) {
        if (!approved || currency == null || !currency.matches("[A-Z]{3}") || spending == null)
            throw new IllegalArgumentException();
        Double portion = number(progress), subscription = number(renewal);
        if ((portion != null && (portion < 0 || portion > 1)) || (subscription != null && subscription < 0))
            throw new IllegalArgumentException();
        return new WalletDigest(currency, number(spending), number(available), portion, subscription,
            now, Instant.ofEpochMilli(now).atZone(zone).toLocalDate());
    }

    private static String value(Double n) { return n == null ? "" : n.toString(); }
    private static Double read(String s) { return s.isEmpty() ? null : Double.valueOf(s); }

    public String pack() {
        return date + "|" + created + "|" + currency + "|" + spending + "|" +
            value(available) + "|" + value(progress) + "|" + value(renewal);
    }

    /** 日期或時區跨日、時鐘倒轉、超過一天及損壞資料，一律退回只有捷徑的狀態。 */
    public static WalletDigest current(String saved, long now, ZoneId zone) {
        if (saved == null || saved.length() > 180) return null;
        try {
            String[] s = saved.split("\\|", -1);
            if (s.length != 7) return null;
            long time = Long.parseLong(s[1]);
            if (time <= 0 || time > now || now - time >= 86400000L) return null;
            WalletDigest d = share(true, s[2], read(s[3]), read(s[4]), read(s[5]), read(s[6]), time, zone);
            LocalDate today = Instant.ofEpochMilli(now).atZone(zone).toLocalDate();
            return s[0].equals(today.toString()) && today.equals(d.date) ? d : null;
        } catch (RuntimeException e) { return null; }
    }

    public String asOf(ZoneId zone) {
        return Instant.ofEpochMilli(created).atZone(zone).format(DateTimeFormatter.ofPattern("MM/dd HH:mm",Locale.ROOT));
    }

    public String label(Double n) {
        return n == null ? "—" : new DecimalFormat("#,##0.###", DecimalFormatSymbols.getInstance(Locale.ROOT)).format(n);
    }

    public String goal() {
        return progress == null ? "—" : new DecimalFormat("0.#%",DecimalFormatSymbols.getInstance(Locale.ROOT)).format(progress);
    }
}
