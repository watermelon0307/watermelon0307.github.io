// The profile, browser database, and React instance remain owned by the shell.
const pieces = [
  './neon-rpg.css', './neon-iso25d.css', './neon-galgame.css', './yw-closet.css',
  './neon-upgrade.js', './neon-rpg.js', './neon-iso25d.js', './neon-galgame.js', './yw-closet.js', './yw-city3d-guard.js'
];
export const prepare = asset => Promise.all(pieces.map(asset));

function watchCity() {
  const root = document.getElementById('root');
  const draw = () => window.dispatchEvent(new Event('warmth:city-draw'));
  const observer = new MutationObserver(draw);
  observer.observe(root, {childList:true, subtree:true});
  observer.observe(document.documentElement, {attributes:true, attributeFilter:['data-ui']});
  const tools = event => { if (event.target.closest?.('.city-tools')) draw(); };
  window.addEventListener('hashchange', draw);
  root.addEventListener('click', tools);
  draw();
  return () => {
    observer.disconnect();
    window.removeEventListener('hashchange', draw);
    root.removeEventListener('click', tools);
    window.dispatchEvent(new Event('warmth:city-exit'));
  };
}

export const inputs = "$sA $v AoA Ct EaA Hi JJA Jl Jn K8 Lb Lt M Mc Ot P8 PJA QM Qr RQ T5A To VaA Vl WC WjA XaA Xi ZjA _A aJA aQ aT daA deferredScene fs gQ gaA h5A haA iT j5A k5A ks n8 nJA o oA oG qC qJA qaA rn sJA tJA uT wr y5A zI zaA zsA";
export function create({$sA, $v, AoA, Ct, EaA, Hi, JJA, Jl, Jn, K8, Lb, Lt, M, Mc, Ot, P8, PJA, QM, Qr, RQ, T5A, To, VaA, Vl, WC, WjA, XaA, Xi, ZjA, _A, aJA, aQ, aT, daA, deferredScene, fs, gQ, gaA, h5A, haA, iT, j5A, k5A, ks, n8, nJA, o, oA, oG, qC, qJA, qaA, rn, sJA, tJA, uT, wr, y5A, zI, zaA, zsA}) {
  const fOA = { clear: QM, cloudy: sJA, rain: nJA, storm: tJA, fog: n8, grayfog: n8, meteor: uT, typhoon: PJA };
  function mOA(e) {
    return [{ id: "energy", label: "體力", value: e.stats.energy, warn: e.warn.energy }, { id: "mood", label: "心情", value: e.stats.mood, warn: e.warn.mood }, { id: "hunger", label: "飽足", value: e.stats.hunger, warn: e.warn.hunger }, { id: "health", label: "健康", value: e.player.health, warn: e.warn.health }, { id: "reputation", label: "聲望", value: e.player.reputation, warn: false }, { id: "stress", label: "壓力", value: e.player.stress, warn: e.warn.stress }];
  }
  const pOA = { energy: Lb, mood: EaA, hunger: qJA, health: wr, reputation: Jn, stress: aQ };
  function wOA({ me: e }) {
    const A = mOA(e), t = e.weather && fOA[e.weather.id] || QM;
    return o.jsxs("section", { className: "neon-status", "aria-label": "你在新霓市的狀態", children: [o.jsxs("div", { className: "neon-status-top", children: [o.jsxs("p", { className: "neon-wallet", "data-currency": "free", "aria-label": `錢包 ${e.money.text}`, children: [o.jsx(zI, { kind: "free", size: 24 }), o.jsx("span", { children: e.money.text })] }), e.money.paid && o.jsxs("p", { className: "neon-wallet neon-wallet-paid", "data-currency": "paid", "aria-label": `${e.money.paid.name} ${e.money.paid.text}，${e.money.paid.store.text}`, children: [o.jsx(zI, { kind: "paid", size: 24 }), o.jsx("span", { children: e.money.paid.text }), o.jsx("span", { className: "neon-forecast", children: e.money.paid.store.text })] }), e.weather && o.jsxs("p", { className: "neon-weather", "data-weather": e.weather.id, "aria-label": `今天天氣 ${e.weather.name}`, children: [o.jsx(t, { size: 16, "aria-hidden": true }), o.jsx("span", { children: e.weather.name }), e.weather.forecast.length > 0 && o.jsx("span", { className: "neon-forecast", children: `之後：${e.weather.forecast.map((i) => i.name).join("、")}` })] })] }), o.jsx("ul", { className: "neon-stats", children: A.map((i) => {
      const n = pOA[i.id] ?? Lb;
      return o.jsxs("li", { className: `neon-stat${i.warn ? " warn" : ""}`, "data-stat": i.id, children: [o.jsxs("span", { className: "neon-stat-name", children: [o.jsx(n, { size: 13, "aria-hidden": true }), i.label] }), o.jsx("span", { className: "neon-stat-val", children: i.value }), o.jsx("span", { className: "neon-meter", role: "meter", "aria-label": i.label, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": i.value, children: o.jsx("i", { style: { width: `${Math.max(0, Math.min(100, i.value))}%` } }) })] }, i.id);
    }) }), o.jsxs("p", { className: "neon-status-foot", children: [e.player.sick && o.jsxs("span", { className: "neon-sick", children: ["感冒中", e.player.sickUntilDay ? `（到第 ${e.player.sickUntilDay} 天）` : ""] }), e.tired && o.jsx("span", { className: "neon-sick", children: "太累了：只能休息、吃東西或睡覺" }), o.jsx("span", { children: `效率 ${Math.round(e.efficiency * 100)}%` }), o.jsx("span", { className: "neon-status-note", children: e.note })] })] });
  }
  const yOA = { sleep: zsA, bath: ZjA, noodle: aJA };
  function DOA(e, A) {
    if (e.blocked === "limit") return `今天已經${e.label} ${e.used} 次了`;
    if (e.blocked === "money") return "錢不夠";
    if (e.blocked === "sync") return "同步步調不用睡覺換日";
    const t = [];
    return e.id === "sleep" ? t.push("睡到隔天") : e.minutes > 0 && t.push(qaA(e.minutes)), e.priceYuan > 0 && t.push(Qr(e.priceYuan, A)), e.cap !== null && t.push(`還能 ${Math.max(0, e.cap - e.used)} 次`), t.join("・");
  }
  function bOA({ me: e, busy: A, onAct: t, note: i, error: n }) {
    const s = e.home;
    return o.jsxs("section", { className: "card neon-rental", "aria-label": `你的住處：${s.name}`, children: [o.jsxs("div", { className: "neon-rental-head", children: [o.jsx("span", { className: "neon-rental-ic", "aria-hidden": true, children: o.jsx(Mc, { size: 20 }) }), o.jsxs("div", { className: "neon-rental-title", children: [o.jsx("h3", { children: s.name }), o.jsx("p", { className: "neon-note", children: s.atHome ? "你在家" : "回家會花一段路程的時間" })] })] }), s.landlady && o.jsxs("p", { className: "neon-rental-line", children: [o.jsx("b", { children: s.landlady.name }), o.jsx("span", { children: s.landlady.line.replace(new RegExp(`^${s.landlady.name}`), "") })] }), o.jsx("p", { className: "neon-note", children: s.pantry.line }), o.jsx("div", { className: "neon-rental-acts", children: s.acts.map((a) => {
      const r = yOA[a.id], g = DOA(a, e.money.currency);
      return o.jsxs("button", { type: "button", className: "btn neon-btn neon-act", disabled: A || a.blocked !== null, "aria-label": `${a.label}（${g}）`, onClick: () => t(a.id), children: [o.jsx(r, { size: 18, "aria-hidden": true }), o.jsx("span", { className: "neon-act-label", children: a.label }), o.jsx("span", { className: "neon-act-hint", children: g })] }, a.id);
    }) }), i && o.jsx("p", { className: "neon-note", role: "status", children: i }), n && o.jsx("p", { className: "neon-error", role: "alert", children: n })] });
  }
  const SOA = { finance: "#3fbf8a", ent: "#ff7ab6", society: "#6f9cff", tech: "#9b7bff", weather: "#5ec8e5", notice: "#e0954b", crisis: "#ff5468" };
  function MOA({ news: e, placeName: A, onPlace: t }) {
    const i = (n) => e.companies.find((s) => s.id === n)?.name ?? n;
    return o.jsxs(o.Fragment, { children: [e.crisis && o.jsxs("div", { className: "news-crisis", role: "alert", children: [o.jsx("b", { children: "城市警報" }), "：今天發生了大事，部分地點關閉。"] }), o.jsx("div", { className: "news-list", children: e.items.map((n) => o.jsxs("article", { className: `news-item${e.read.includes(n.id) ? " read" : ""}`, children: [o.jsx("span", { className: "news-cat", style: { background: SOA[n.cat] ?? "var(--accent)" }, children: e.categories[n.cat] ?? n.cat }), o.jsx("h3", { children: n.headline }), o.jsx("p", { children: n.body }), o.jsxs("div", { className: "news-foot", children: [n.stock && o.jsxs("span", { className: `stock ${n.stock.pct >= 0 ? "up" : "down"}`, children: [n.stock.pct >= 0 ? o.jsx(haA, { size: 14 }) : o.jsx(daA, { size: 14 }), i(n.stock.company), " ", n.stock.pct >= 0 ? "+" : "", n.stock.pct, "%"] }), n.placeId && o.jsxs("button", { className: "chip-btn", onClick: () => t(n.placeId), children: ["看地點：", A(n.placeId)] })] })] }, n.id)) }), e.events.length > 0 && o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "section-title", children: "今天的地點活動" }), o.jsx("div", { className: "list", children: e.events.map((n, s) => o.jsxs("button", { className: "list-item", onClick: () => t(n.placeId), children: [o.jsx("span", { className: "ic", style: { background: n.kind === "closed" ? "#ff5468" : "#e0954b" }, children: o.jsx(aT, { size: 15 }) }), o.jsxs("span", { className: "grow", children: [o.jsx("span", { style: { display: "block" }, children: A(n.placeId) }), o.jsx("span", { className: "small muted", children: n.label })] }), o.jsx("span", { className: "tag", children: "看地圖" })] }, s)) })] })] });
  }
  function tV({ data: e, up: A, w: t = 64, h: i = 24 }) {
    if (e.length < 2) return o.jsx("svg", { width: t, height: i, "aria-hidden": true });
    const n = Math.min(...e), s = Math.max(...e), a = e.map((r, g) => `${(g / (e.length - 1) * t).toFixed(1)},${(i - 2 - (r - n) / (s - n || 1) * (i - 4)).toFixed(1)}`).join(" ");
    return o.jsx("svg", { width: t, height: i, viewBox: `0 0 ${t} ${i}`, "aria-hidden": true, className: `spark ${A ? "up" : "down"}`, children: o.jsx("polyline", { points: a, fill: "none", strokeWidth: "1.8", strokeLinejoin: "round", strokeLinecap: "round" }) });
  }
  const xI = (e) => Math.round(e).toLocaleString(), iV = (e) => `${e >= 0 ? "+" : ""}${e}%`;
  function LOA({ view: e, reload: A, initialSel: t = null, initialCurrency: i = "free" }) {
    const [n, s] = M.useState(t), [a, r] = M.useState(10), [g, I] = M.useState(false), [C, B] = M.useState(i), [c, E] = M.useState(null), d = e.companies.find((y) => y.id === n), f = d ? Math.round(d.price * a) : 0, m = Math.ceil(f * e.fee), p = async (y) => {
      if (d) {
        I(true), E(null);
        try {
          const S = await oA.post("/api/city/stocks/trade", { id: d.id, side: y, shares: a, currency: C });
          _A.toast({ title: y === "buy" ? `買進 ${d.name}` : `賣出 ${d.name}`, body: S.text }), A();
        } catch (S) {
          const b = S instanceof To ? S.body : void 0;
          b?.reason === "paid_blocked" ? E(b.text ?? e.paidNote) : _A.toast({ title: "交易失敗", body: b?.text ?? S.message });
        } finally {
          I(false);
        }
      }
    };
    return o.jsxs(o.Fragment, { children: [o.jsxs("div", { className: "card stock-sum", children: [o.jsxs("div", { children: [o.jsx("div", { className: "small muted", children: "持股市值" }), o.jsx("div", { className: "stock-big", children: xI(e.value) })] }), o.jsxs("div", { className: `stock-pl ${e.profit >= 0 ? "up" : "down"}`, children: [e.profit >= 0 ? o.jsx(haA, { size: 16 }) : o.jsx(daA, { size: 16 }), e.profit >= 0 ? "+" : "−", xI(Math.abs(e.profit))] }), o.jsxs("div", { className: "small muted stock-cash", children: ["可用免費虹幣 ", xI(e.cash), " ", e.unit, "・手續費 ", (e.fee * 100).toFixed(2), "%・第 ", e.day, " 天的收盤價"] })] }), o.jsx("p", { className: "small muted stock-note", children: "「消息」是今天新聞提到的漲跌，市場通常隔天才反應，幅度不一定，偶爾還會「利多出盡」。" }), o.jsx("div", { className: "stock-list", children: e.companies.map((y) => o.jsxs("button", { className: "stock-row", onClick: () => (s(y.id), r(10)), children: [o.jsxs("span", { className: "grow", children: [o.jsxs("span", { className: "stock-name", children: [y.name, y.tip !== null && o.jsxs("span", { className: `tag ${y.tip >= 0 ? "" : "gray"}`, children: ["消息 ", iV(y.tip)] })] }), o.jsxs("span", { className: "small muted", children: [y.sector, y.shares > 0 && `・持有 ${y.shares} 股`] })] }), o.jsx(tV, { data: y.history, up: y.price >= y.prev }), o.jsxs("span", { className: "stock-px", children: [o.jsx("b", { children: y.price.toLocaleString() }), o.jsx("small", { className: y.pct >= 0 ? "up" : "down", children: iV(y.pct) })] })] }, y.id)) }), o.jsx(Ot, { open: !!d, onClose: () => s(null), title: d?.name, children: d && o.jsxs("div", { className: "stock-trade", children: [o.jsx("p", { className: "city-desc", children: d.desc }), o.jsxs("div", { className: "stock-chart", children: [o.jsx(tV, { data: d.history, up: d.price >= d.prev, w: 320, h: 90 }), o.jsxs("div", { className: "small muted", children: ["近 ", d.history.length, " 天・現價 ", d.price.toLocaleString(), " ", e.unit] })] }), d.shares > 0 && o.jsxs("p", { className: "small", children: ["持有 ", d.shares, " 股，成本 ", xI(d.cost), "，市值 ", xI(d.value), "（", o.jsxs("span", { className: d.value >= d.cost ? "up" : "down", children: [d.value >= d.cost ? "+" : "−", xI(Math.abs(d.value - d.cost))] }), "）"] }), o.jsxs("div", { className: "bank-row", children: [o.jsx("button", { className: "icon-btn", "aria-label": "減少", onClick: () => r((y) => Math.max(1, y - 1)), children: "−" }), o.jsxs("b", { children: [a, " 股"] }), o.jsx("button", { className: "icon-btn", "aria-label": "增加", onClick: () => r((y) => Math.min(e.maxLot, y + 1)), children: "＋" })] }), o.jsxs("div", { className: "with-row", style: { justifyContent: "center" }, children: [[1, 10, 100].map((y) => o.jsx("button", { className: `chip-btn${a === y ? " on" : ""}`, onClick: () => r(y), children: y }, y)), d.shares > 0 && o.jsx("button", { className: `chip-btn${a === d.shares ? " on" : ""}`, onClick: () => r(Math.min(d.shares, e.maxLot)), children: "全部" })] }), o.jsxs("p", { className: "small muted", style: { textAlign: "center" }, children: ["約 ", xI(f), " + 手續費 ", xI(m), " ", e.unit, "（錢包以 50 ", e.unit, "為單位，買進進位、賣出捨去）"] }), o.jsxs("div", { className: "stock-currency", children: [o.jsx("span", { className: "small muted", children: "用哪一種虹幣" }), o.jsx(fs, { value: C, onChange: (y) => {
      B(y), E(null);
    }, options: [{ value: "free", label: "免費虹幣" }, { value: "paid", label: "付費虹幣" }] })] }), C === "paid" && !c && o.jsx("p", { className: "small muted stock-paid-hint", children: e.paidNote }), c && o.jsxs("div", { className: "stock-paid-block", role: "alert", children: [o.jsx(JJA, { size: 18, "aria-hidden": true }), o.jsxs("div", { children: [o.jsx("b", { children: "付費虹幣不能用在股市" }), o.jsx("p", { children: c })] })] }), o.jsxs("div", { className: "bank-row", children: [o.jsx("button", { className: "btn primary", disabled: g, onClick: () => {
      p("buy");
    }, children: "買進" }), o.jsx("button", { className: "btn", disabled: g || d.shares < a, onClick: () => {
      p("sell");
    }, children: "賣出" })] })] }) })] });
  }
  function nV({ side: e }) {
    return o.jsxs("div", { className: "lb-page-inner", children: [o.jsx("h4", { className: "lb-page-title", children: e.name }), o.jsx("p", { className: "lb-balance", children: e.balanceText }), o.jsx("p", { className: "lb-note", children: e.note }), o.jsx("h5", { children: "每日彙總" }), e.daily.length ? o.jsx("ul", { className: "lb-daily", children: e.daily.map((A) => o.jsxs("li", { children: [o.jsxs("span", { children: ["第 ", A.day, " 天"] }), o.jsx("span", { className: A.net >= 0 ? "up" : "down", children: A.netText }), o.jsxs("small", { children: ["收 ", A.incomeText, "・支 ", A.expenseText] })] }, A.day)) }) : o.jsx("p", { className: "lb-empty", children: "還沒有結算過的日子（睡一覺換日後才會有）。" }), o.jsx("h5", { children: "明細" }), e.entries.length ? o.jsx("ul", { className: "lb-entries", children: e.entries.map((A) => o.jsxs("li", { children: [o.jsxs("span", { className: "lb-day", children: ["第 ", A.day, " 天"] }), o.jsx("span", { className: "lb-label", children: A.label }), o.jsx("span", { className: `lb-amt ${A.amountJiao >= 0 ? "up" : "down"}`, children: A.amountText })] }, A.id)) }) : o.jsx("p", { className: "lb-empty", children: e.currency === "paid" ? "沒有任何付費虹幣的紀錄。" : "還沒有收支。" })] });
  }
  function NOA() {
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  }
  function kOA({ book: e, initialOpen: A = false, onBack: t }) {
    const [i, n] = M.useState(A), [s] = M.useState(NOA), a = M.useRef(null), r = M.useRef(null);
    M.useEffect(() => {
      if (!i) return;
      const I = (C) => {
        C.key === "Escape" && n(false);
      };
      return window.addEventListener("keydown", I), a.current?.focus({ preventScroll: true }), () => window.removeEventListener("keydown", I);
    }, [i]);
    const g = () => {
      n(false), window.setTimeout(() => r.current?.focus({ preventScroll: true }), s ? 0 : 50);
    };
    return o.jsxs("div", { className: "lb-wrap", children: [o.jsxs("div", { className: "lb-bar", children: [o.jsxs("button", { type: "button", className: "btn lb-back", onClick: t, children: [o.jsx(WjA, { size: 16, "aria-hidden": true }), " 返回地圖"] }), i && o.jsx("button", { type: "button", ref: a, className: "btn lb-shut", onClick: g, children: "闔上" })] }), o.jsx("div", { className: `lb-stage${i ? " is-open" : ""}${s ? " is-still" : ""}`, children: o.jsxs("div", { className: "lb-book", "aria-live": "polite", children: [o.jsx("section", { className: "lb-page lb-right", "aria-label": `${e.paid.name}的帳`, "aria-hidden": !i, children: o.jsx(nV, { side: e.paid }) }), o.jsxs("div", { className: "lb-cover", children: [o.jsxs("button", { type: "button", ref: r, className: "lb-front", "aria-expanded": i, "aria-label": `打開${e.title}`, onClick: () => n(true), disabled: i, tabIndex: i ? -1 : 0, children: [o.jsx("span", { className: "lb-emboss", "aria-hidden": true, children: o.jsx(WC, { size: 30 }) }), o.jsx("span", { className: "lb-title", children: e.title }), o.jsx("span", { className: "lb-owner", children: e.owner ? `${e.owner} 的帳` : "我的帳" }), o.jsx("span", { className: "lb-strap", "aria-hidden": true, children: o.jsx(Hi, { size: 12 }) }), o.jsx("span", { className: "lb-hint", children: "點一下翻開" })] }), o.jsx("section", { className: "lb-page lb-left lb-back-face", "aria-label": `${e.free.name}的帳`, "aria-hidden": !i, children: o.jsx(nV, { side: e.free }) })] })] }) })] });
  }
  function vOA({ seconds: e, taps: A, onDone: t }) {
    const [i, n] = M.useState(0), [s, a] = M.useState(e), r = M.useRef(false);
    return M.useEffect(() => {
      const g = window.setInterval(() => a((I) => Math.max(0, I - 1)), 1e3);
      return () => window.clearInterval(g);
    }, []), M.useEffect(() => {
      r.current || (i >= A ? (r.current = true, t(true)) : s <= 0 && (r.current = true, t(false)));
    }, [i, s, A, t]), o.jsxs("div", { className: "place-focus", role: "group", "aria-label": "專心做的小遊戲", children: [o.jsxs("p", { className: "small", children: [s, " 秒內點 ", A, " 下：", i, "/", A] }), o.jsx("div", { className: "place-focus-bar", "aria-hidden": true, children: o.jsx("i", { style: { width: `${Math.min(100, i / A * 100)}%` } }) }), o.jsx("button", { type: "button", className: "btn primary block place-focus-btn", onClick: () => n((g) => g + 1), children: "專心！" })] });
  }
  function ROA({ placeId: e, busy: A, onResult: t, focus: i = { seconds: 10, taps: 24 }, homeTarget: n = null }) {
    const s = Ct(), [a, r] = M.useState(null), [g, I] = M.useState(null), [C, B] = M.useState(false), [c, E] = M.useState(null), [d, f] = M.useState(null), m = M.useCallback(() => {
      oA.get(`/api/neon/place/${encodeURIComponent(e)}`).then((S) => (r(S), I(null))).catch(() => I("這個地點的資料讀不到，晚點再試。"));
    }, [e]);
    M.useEffect(() => {
      r(null), E(null), f(null), m();
    }, [m]);
    const p = async (S, b) => {
      B(true), E(null);
      try {
        const L = await oA.post(S, b);
        E({ ok: L.ok, text: [L.text, L.ok ? VaA(L.delta) : "", L.ok && L.moneyText ? L.moneyText : ""].filter(Boolean).join(" ") }), t(L), m();
      } catch {
        E({ ok: false, text: "沒有成功，晚點再試一次。" });
      } finally {
        B(false);
      }
    };
    if (g) return o.jsx("p", { className: "neon-error", children: g });
    if (!a) return o.jsx("p", { className: "small muted", children: "讀取中…" });
    const y = A || C;
    return o.jsxs("div", { className: "place-panel", children: [o.jsxs("p", { className: "place-crowd small", children: [o.jsx(RQ, { size: 14, "aria-hidden": true }), " 人潮：", a.crowd.name, a.crowd.line ? `・${a.crowd.line}` : ""] }), a.event && o.jsxs("p", { className: `place-event ${a.event.kind}`, children: [o.jsx(aT, { size: 14, "aria-hidden": true }), " 今天的新聞：", a.event.label] }), a.homeLink && (n ? o.jsxs("button", { type: "button", className: "btn block place-home", onClick: () => s(`${a.homeLink}/${encodeURIComponent(n)}`), children: [o.jsx(Mc, { size: 16, "aria-hidden": true }), " 進 3D 小家"] }) : o.jsx("p", { className: "small muted", children: "先建立一位 TA，3D 小家才有人可以一起布置。" })), c && o.jsx("p", { className: c.ok ? "place-note" : "neon-error", role: c.ok ? "status" : "alert", children: c.text }), a.actions.length > 0 && o.jsx("div", { className: "section-title", children: "在這裡可以做的事" }), o.jsx("div", { className: "place-acts", children: a.actions.map((S) => o.jsxs("div", { className: `place-act${S.blocked ? " blocked" : ""}`, children: [o.jsxs("button", { type: "button", className: "btn block", disabled: y || !!S.blocked, onClick: () => {
      p("/api/neon/act", { placeId: e, actionId: S.id });
    }, children: [o.jsx("span", { className: "place-act-label", children: S.label }), o.jsxs("span", { className: "place-act-meta small", children: [S.priceText, "・", S.minutes, " 分鐘", S.cap ? `・今天 ${S.used}/${S.cap}` : ""] })] }), S.eventLabel && !S.blocked && o.jsx("span", { className: "tag place-act-tag", children: S.eventLabel }), S.blockedText && o.jsx("p", { className: "small muted place-act-why", children: S.blockedText })] }, S.id)) }), a.gigs.length > 0 && o.jsxs(o.Fragment, { children: [o.jsxs("div", { className: "section-title", children: [o.jsx($sA, { size: 14, "aria-hidden": true }), " 短工（今天 ", a.gigsToday.done, "/", a.gigsToday.max, " 班）"] }), a.gigs.map((S) => o.jsxs("div", { className: `place-act${S.blocked ? " blocked" : ""}`, children: [o.jsxs("div", { className: "place-gig-head", children: [o.jsx("b", { children: S.label }), o.jsxs("span", { className: "small muted", children: [String(S.from).padStart(2, "0"), ":00–", String(S.to % 24).padStart(2, "0"), ":00・", S.hours, " 小時・", S.payText] })] }), d === S.id ? o.jsx(vOA, { seconds: i.seconds, taps: i.taps, onDone: (b) => {
      f(null), p("/api/neon/gig", { jobId: S.id, focus: b ? "won" : "lost" });
    } }) : o.jsxs("div", { className: "place-gig-btns", children: [o.jsx("button", { type: "button", className: "btn", disabled: y || !!S.blocked, onClick: () => {
      p("/api/neon/gig", { jobId: S.id, focus: "skip" });
    }, children: "接這班" }), o.jsx("button", { type: "button", className: "btn primary", disabled: y || !!S.blocked, onClick: () => f(S.id), children: "專心做（小遊戲）" })] }), S.blockedText && o.jsx("p", { className: "small muted place-act-why", children: S.blockedText })] }, S.id))] })] });
  }
  const FOA = deferredScene("city"), loA = "yw_city_mode";
  function xOA() {
    try {
      return localStorage.getItem(loA) === "3d" ? "3d" : "2d";
    } catch {
      return "2d";
    }
  }
  const IoA = "yw_neon_report_seen";
  function GOA() {
    try {
      const e = Number.parseInt(localStorage.getItem(IoA) ?? "", 10);
      return Number.isFinite(e) ? e : null;
    } catch {
      return null;
    }
  }
  function UOA(e) {
    try {
      localStorage.setItem(IoA, String(e));
    } catch {
    }
  }
  const coA = "yw_neon_gift_seen";
  function jOA() {
    try {
      return localStorage.getItem(coA) === "1";
    } catch {
      return false;
    }
  }
  function JB(e) {
    return qC(e instanceof Error ? e.message : void 0, e instanceof To ? e.status : void 0);
  }
  function JOA({ departed: e, onOpen: A, pending: t, busy: i }) {
    return o.jsxs("div", { className: "page city-page", children: [o.jsx("div", { className: "hero-head", children: o.jsxs("div", { children: [o.jsx("h1", { "data-text": "新霓市", "data-en": "NEO CITY // 2049", children: "新霓市" }), o.jsx("div", { className: "sub", children: "可選的世界包" })] }) }), o.jsx("div", { className: "page-pad", children: o.jsxs("div", { className: "card city-intro neon-off", children: [o.jsxs("span", { className: "neon-off-state", children: [o.jsx(Hi, { size: 13, "aria-hidden": true }), t ? "還差一步" : "目前關閉"] }), o.jsx(iT, { size: 28, "aria-hidden": true }), o.jsx("h3", { children: t ? "新霓市還差一步才能進城" : "新霓市目前是關閉的" }), o.jsx("p", { className: "small muted", children: "2049 年的霓虹海港城市，六個區、四十多個地點，三十多位住在這裡的人。開啟之後，你會先住進舊巷的出租屋，在城裡走動、偶遇 TA、帶 TA 一起出門；城市有自己的時鐘，走動會花時間，睡一覺就換到下一天。" }), o.jsx("p", { className: "small muted", children: t ? "要先看過內容說明、確認已滿 18 歲，再取一個只在城裡用的暱稱。" : "開啟之前，會先請你看過內容說明、確認已滿 18 歲，並取一個只在城裡用的暱稱。預設是關閉，不開也不影響其他功能。" }), o.jsx("p", { className: "small muted", children: zaA(e) }), o.jsx("button", { className: "btn primary block neon-btn", disabled: i, onClick: A, children: t ? "看內容說明" : "開啟新霓市" })] }) })] });
  }
  const YOA = ["map", "news", "stocks", "ledger"];
  function TOA() {
    M.useEffect(watchCity, []);
    const e = Ct(), [A, t] = Vl(), i = A.get("tab"), n = i && YOA.includes(i) ? i : "map", s = (kA) => t(kA === "map" ? {} : { tab: kA }, { replace: true }), a = Lt((kA) => kA.boot?.characters ?? []), [r, g] = M.useState(null), [I, C] = M.useState(xOA), [B, c] = M.useState("fit"), [E, d] = M.useState(null), [f, m] = M.useState(false), [p, y] = M.useState(null), [S, b] = M.useState(null), [L, x] = M.useState(null), [J, R] = M.useState(false), [Y, O] = M.useState(null), [P, z] = M.useState(null), [q, H] = M.useState(null), [W, _] = M.useState(false), [nA, rA] = M.useState(null), [CA, BA] = M.useState(null), [hA, mA] = M.useState(false), [IA, V] = M.useState(null), [EA, cA] = M.useState(false), [aA, dA] = M.useState(null), [xA, te] = M.useState(null), [vA, Ae] = M.useState(false), [Fe, VA] = M.useState(jOA), DA = M.useCallback(() => oA.get("/api/neon/me").then(V).catch(() => {
    }), []), [FA, ne] = M.useState(null), [se, pe] = M.useState(null), [de, Me] = M.useState(null), [Te, yA] = M.useState(null), gA = M.useCallback(() => oA.get("/api/neon/revenue").then(Me).catch(() => {
    }), []), YA = M.useCallback(() => oA.get("/api/city/news").then(ne).catch(() => {
    }), []), eA = M.useCallback(() => oA.get("/api/city/stocks").then(pe).catch(() => {
    }), []), k = M.useCallback(() => oA.get("/api/neon/ledger/book").then(yA).catch(() => {
    }), []), v = M.useCallback(() => oA.get("/api/world").then(g), []), F = M.useCallback(async (kA) => {
      try {
        const Ge = await oA.post("/api/neon/day/sync", kA ? { pace: kA } : {});
        return x(Ge), DA(), gA(), O(Ge.error ? qC(Ge.error, 500) : null), k5A(Ge.report, GOA()) && _(true), Ge;
      } catch (Ge) {
        return O(JB(Ge)), null;
      }
    }, [DA, gA]), G = M.useCallback(async () => {
      const kA = await oA.get("/api/world");
      return g(kA), !kA.enabled || kA.needsIntro ? (x(null), kA) : (await F(), kA);
    }, [F]), Z = AoA(a, () => {
      G();
    }), { showCard: iA } = Z;
    M.useEffect(() => {
      G().then((kA) => {
        kA.enabled && kA.needsIntro && iA();
      });
    }, []);
    const tA = L?.clock.day ?? null;
    M.useEffect(() => {
      L && (n === "news" && YA(), n === "stocks" && eA(), n === "ledger" && k());
    }, [n, tA, L, YA, eA, k]);
    const fA = (kA) => {
      C(kA);
      try {
        localStorage.setItem(loA, kA);
      } catch {
      }
    }, XA = () => {
      _(false), rA(null), L?.report && UOA(L.report.day);
    }, ie = async () => {
      if (hA) return mA(false);
      if (mA(true), !CA) try {
        const kA = await oA.get("/api/neon/day?history=1");
        BA(kA.history ?? []);
      } catch (kA) {
        BA([]), O(JB(kA));
      }
    }, $A = async (kA, Ge) => {
      R(true), O(null), z(null), H(null);
      try {
        const he = await oA.post(kA === "sleep" ? "/api/neon/sleep" : "/api/neon/next-day", { alarmMin: Ge });
        x(he.view);
        const it = P8(he.result, he.view.clock.sleeping?.text);
        he.result.changed ? (rA(it), BA(null), _(true)) : z(it), v(), DA();
      } catch (he) {
        const it = he instanceof To ? he.body : void 0;
        it?.view && x(it.view), O(JB(he));
      } finally {
        R(false);
      }
    }, ZA = async (kA) => {
      R(true), O(null), z(null), H(null), await F(kA), v(), R(false);
    }, Be = () => {
      VA(true);
      try {
        localStorage.setItem(coA, "1");
      } catch {
      }
    }, Le = async (kA, Ge) => {
      if (kA === "sleep" && Ge === void 0) return Ae(true);
      cA(true), te(null), dA(null);
      const he = L?.clock ?? null;
      try {
        const it = await oA.post("/api/neon/home/act", kA === "sleep" ? { action: kA, alarmMin: Ge } : { action: kA });
        if (V(it.me), !it.ok) te(it.text || qC(it.reason));
        else if (kA === "sleep" && it.sleep) {
          const ut = await F(), On = P8(it.sleep, ut?.clock.sleeping?.text);
          it.sleep.changed ? (rA(On), BA(null), _(true)) : dA(On);
        } else if (dA([it.text, VaA(it.delta)].filter(Boolean).join(" ")), it.time) {
          const ut = it.time;
          H(K8(he, ut)), x((On) => On && { ...On, clock: $v(On.clock, ut) ?? On.clock });
        }
        v();
      } catch (it) {
        te(JB(it)), DA();
      } finally {
        cA(false);
      }
    };
    if (!r) return o.jsx("div", { className: "page city-page" });
    if (!r.enabled || r.needsIntro && !L) return o.jsxs(o.Fragment, { children: [o.jsx(JOA, { departed: a, pending: r.enabled, busy: Z.busy, onOpen: () => {
      r.enabled ? Z.showCard() : Z.requestOn();
    } }), Z.card] });
    const Oe = r.places.find((kA) => kA.id === E) ?? null, LA = Oe ? r.districts.find((kA) => kA.id === Oe.district) : null, Ee = Oe ? r.characters.filter((kA) => kA.placeId === Oe.id) : [], NA = Oe ? r.npcs.filter((kA) => kA.place === Oe.id) : [], we = r.characters.filter((kA) => kA.canOuting), Ne = async (kA) => {
      if (!Oe) return;
      m(true), b(null);
      const Ge = L?.clock ?? null;
      try {
        const he = await oA.post("/api/world/visit", { placeId: Oe.id, withId: kA });
        if (y(he), d(null), z(null), O(null), he.time) {
          const it = he.time;
          if (H(K8(Ge, it)), x((ut) => ut && { ...ut, clock: $v(ut.clock, it) ?? ut.clock }), it.passedOut) {
            z("你在外面撐不住，在原地睡著了。");
            const ut = await F();
            ut && rA(`在外面睡著了。現在是第 ${ut.clock.day} 天 ${ut.clock.time}。`), BA(null), _(true);
          }
        }
        v(), DA(), (he.kind === "ta" || he.kind === "outing") && _A.refreshLists();
      } catch (he) {
        _A.toast({ title: "去不了", body: JB(he) });
      } finally {
        m(false);
      }
    }, ge = (kA) => {
      if (V(kA.me), kA.time) {
        const Ge = kA.time;
        H(kA.minutes ?? null), x((he) => he && { ...he, clock: $v(he.clock, Ge) ?? he.clock }), Ge.passedOut && F().then(() => _(true));
      }
      v();
    }, _e = async (kA) => {
      if (p?.kind === "npc") {
        m(true);
        try {
          b(await oA.post("/api/world/answer", { encounterId: p.encounter.id, option: kA })), v();
        } catch (Ge) {
          _A.toast({ title: "回應不了", body: JB(Ge) });
        } finally {
          m(false);
        }
      }
    };
    return o.jsxs("div", { className: "page city-page", children: [L ? o.jsx(j5A, { clock: L.clock, weather: IA?.weather ? { id: IA.weather.id, name: IA.weather.name } : null, spent: q, busy: J || f, note: P, error: Y, onPace: (kA) => {
      ZA(kA);
    }, onSleep: (kA, Ge) => {
      $A(kA, Ge);
    }, onOpenReport: () => _(true) }) : Y && o.jsxs("div", { className: "page-pad", children: [o.jsx("p", { className: "neon-error", role: "alert", children: Y }), o.jsx("button", { className: "btn neon-btn block", onClick: () => {
      F();
    }, children: "再試一次" })] }), L && IA && o.jsx(wOA, { me: IA }), L && IA?.starterGift && !Fe && o.jsxs("div", { className: "neon-gift", role: "status", children: [o.jsx(Jl, { size: 20, "aria-hidden": true }), o.jsxs("p", { children: ["收到新手禮 ", o.jsx("b", { children: IA.starterGift.text }), "，先在舊巷的出租屋住下來。"] }), o.jsx("button", { type: "button", className: "neon-close", "aria-label": "關閉新手禮的通知", onClick: Be, children: o.jsx(rn, { size: 18, "aria-hidden": true }) })] }), o.jsx("div", { className: "hero-head", children: o.jsxs("div", { children: [o.jsx("h1", { "data-text": "新霓市", "data-en": "NEO CITY // 2049", children: "新霓市" }), o.jsxs("div", { className: "sub", children: [r.era, !L && r.time ? `・現在 ${r.time.time}` : "", r.ap.on && o.jsxs("span", { className: "city-ap", children: [" ・行動力 ", r.ap.left, "/", r.ap.perDay] })] })] }) }), L && o.jsx("div", { className: "page-pad city-tabs", children: o.jsx(fs, { value: n, onChange: s, options: [{ value: "map", label: "地圖" }, { value: "news", label: "新聞" }, { value: "stocks", label: "股市" }, { value: "ledger", label: "帳本" }] }) }), L && n === "news" && o.jsx("div", { className: "page-pad", children: FA ? o.jsx(MOA, { news: FA, placeName: (kA) => r.places.find((Ge) => Ge.id === kA)?.name ?? kA, onPlace: (kA) => {
      s("map"), d(kA);
    } }) : o.jsx("p", { className: "small muted", children: "讀取中…" }) }), L && n === "stocks" && o.jsx("div", { className: "page-pad", children: se ? o.jsx(LOA, { view: se, reload: () => (eA(), DA(), void gA()) }) : o.jsx("p", { className: "small muted", children: "讀取中…" }) }), L && n === "ledger" && o.jsxs("div", { className: "page-pad", children: [de && o.jsx(oG, { rev: de }), Te ? o.jsx(kOA, { book: Te, initialOpen: A.get("open") === "1", onBack: () => s("map") }) : o.jsx("p", { className: "small muted", children: "讀取中…" })] }), (!L || n === "map") && o.jsxs(o.Fragment, { children: [L && de && de.day !== null && o.jsx("div", { className: "page-pad city-revenue", children: o.jsx(oG, { rev: de, onOpenBook: () => s("ledger") }) }), o.jsxs("div", { className: "city-map-wrap", children: [o.jsxs("div", { className: "city-tools", children: [o.jsx(fs, { value: I, onChange: fA, options: [{ value: "2d", label: "2D 地圖" }, { value: "3d", label: "3D 城市" }] }), I === "2d" && o.jsx("button", { className: "icon-btn city-zoom", "aria-label": B === "fit" ? "放大" : "看整座城", onClick: () => c((kA) => kA === "fit" ? "close" : "fit"), children: B === "fit" ? o.jsx(ks, { size: 18 }) : o.jsx(gaA, { size: 18 }) })] }), I === "2d" ? o.jsx(h5A, { view: r, selected: E, onPick: d, zoom: B }) : o.jsx(M.Suspense, { fallback: o.jsx("div", { className: "city3d city-loading", children: "城市的燈正在亮起來…" }), children: o.jsx(FOA, { view: r, selected: E, onPick: d }) }), o.jsx("div", { className: "city-legend", "aria-hidden": true, children: Object.entries(r.types).map(([kA, Ge]) => o.jsxs("span", { children: [o.jsx("i", { style: { background: gQ[kA]?.color } }), Ge] }, kA)) })] }), o.jsxs("div", { className: "page-pad", children: [L && IA && o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "section-title", children: "住處" }), o.jsx(bOA, { me: IA, busy: EA || J || f, onAct: (kA) => {
      Le(kA);
    }, note: aA, error: xA })] }), o.jsx("div", { className: "section-title", children: "TA 這個時段常在哪" }), o.jsx("div", { className: "list", children: r.characters.map((kA) => {
      const Ge = a.find((it) => it.id === kA.id), he = r.places.find((it) => it.id === kA.placeId);
      return o.jsxs("button", { className: "list-item", onClick: () => he && d(he.id), disabled: !he, children: [Ge ? o.jsx(Xi, { ch: Ge, size: 36 }) : null, o.jsxs("span", { className: "grow", children: [o.jsx("span", { style: { display: "block" }, children: kA.name }), o.jsx("span", { className: "small muted", children: kA.located ? he ? `常在${he.name}${kA.placeText ? `・${kA.placeText}` : ""}` : kA.placeText ? `${kA.placeText}（不在地圖上）` : "不知道在哪" : "還不知道 TA 在哪（要到「朋友」才看得到行程）" })] }), he && o.jsx("span", { className: "tag", children: "看地圖" })] }, kA.id);
    }) }), r.npcs.some((kA) => kA.met) && o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "section-title", children: "在城裡認識的人" }), o.jsx("div", { className: "list", children: r.npcs.filter((kA) => kA.met).map((kA) => o.jsxs("div", { className: "list-item", children: [o.jsx("span", { className: "ic", style: { background: "#6f6aa8" }, children: kA.name.slice(0, 1) }), o.jsxs("span", { className: "grow", children: [o.jsx("span", { style: { display: "block" }, children: kA.name }), o.jsxs("span", { className: "small muted", children: [kA.job, "・", r.places.find((Ge) => Ge.id === kA.place)?.name] })] }), o.jsxs("span", { className: "city-aff", "aria-label": `好感 ${kA.affinity}`, children: [o.jsx(wr, { size: 13 }), " ", kA.affinity] })] }, kA.id)) })] })] })] }), o.jsx(Ot, { open: !!Oe, onClose: () => d(null), title: Oe?.name, children: Oe && o.jsxs("div", { className: "city-place", children: [o.jsxs("div", { className: "city-place-meta", children: [o.jsx("span", { className: "tag", style: { background: `${gQ[Oe.type]?.color}33`, color: "var(--ink)" }, children: r.types[Oe.type] }), o.jsxs("span", { className: "small muted", children: [LA?.name, "・", LA?.en] }), Oe.hours && o.jsxs("span", { className: "small muted", children: [String(Oe.hours[0]).padStart(2, "0"), ":00–", String(Oe.hours[1]).padStart(2, "0"), ":00"] })] }), o.jsx("p", { className: "city-desc", children: Oe.desc }), Ee.length > 0 && o.jsxs("p", { className: "city-here", children: [o.jsx(Jn, { size: 14 }), " ", Ee.map((kA) => kA.name).join("、"), "這個時段常在這裡"] }), NA.length > 0 && o.jsxs("p", { className: "small muted", children: ["常在這裡的人：", NA.map((kA) => kA.met ? kA.name : "某位常客").join("、")] }), Oe.open ? o.jsxs("div", { className: "city-acts", children: [o.jsx("button", { className: "btn primary block", disabled: f || r.ap.on && r.ap.left <= 0, onClick: () => {
      Ne(null);
    }, children: f ? "出發中…" : r.ap.on && r.ap.left <= 0 ? "今天走不動了" : "去這裡" }), we.map((kA) => o.jsxs("button", { className: "btn block", disabled: f, onClick: () => {
      Ne(kA.id);
    }, children: ["帶 ", kA.name, " 一起去"] }, kA.id)), we.length === 0 && r.characters.length > 0 && r.outingHint && o.jsxs("p", { className: "small muted", children: [r.outingHint, "。"] })] }) : o.jsxs("p", { className: "city-closed", children: [o.jsx(Hi, { size: 14 }), " ", y5A(Oe.closedReason)] }), L && o.jsx(ROA, { placeId: Oe.id, busy: f, onResult: ge, homeTarget: a.find((kA) => kA.kind !== "memorial")?.id ?? null })] }) }), o.jsx(Ot, { open: !!p, onClose: () => (y(null), b(null)), title: p && "place" in p ? p.place : "新霓市", children: p && o.jsxs("div", { className: "city-result", children: [p.kind === "closed" && o.jsx("p", { children: "現在沒開，晚點再來。" }), p.kind === "tired" && o.jsx("p", { children: "今天走了好多地方，明天再出門吧。" }), p.kind === "locked" && o.jsx("p", { children: p.hint }), p.kind === "none" && o.jsx("p", { className: "city-desc", children: p.text }), p.kind === "asleep" && o.jsx("p", { children: p.text }), p.kind === "failed" && o.jsx("p", { className: "neon-error", role: "alert", children: p.text }), p.kind === "ta" && o.jsxs(o.Fragment, { children: [o.jsxs("p", { className: "city-meet", children: [o.jsx(Jn, { size: 16 }), " 在", p.place, "遇到了 ", p.characters.map((kA) => kA.name).join("、"), "！"] }), p.characters.map((kA) => o.jsxs("div", { children: [p.lines?.[kA.id] && o.jsx("p", { className: "city-quote", children: p.lines[kA.id] }), o.jsxs("button", { className: "btn primary block", onClick: () => e(`/chat/${kA.conversationId}`), children: ["去和 ", kA.name, " 聊天"] })] }, kA.id))] }), p.kind === "outing" && o.jsxs(o.Fragment, { children: [o.jsx("p", { className: "city-quote", children: p.text }), o.jsxs("p", { className: "small muted", children: ["你們一起逛了", p.place, "，TA 會在聊天裡接著聊。"] }), o.jsxs("button", { className: "btn primary block", onClick: () => e(`/chat/${p.character.conversationId}`), children: ["去和 ", p.character.name, " 聊天"] })] }), p.kind === "npc" && o.jsxs(o.Fragment, { children: [o.jsx("p", { className: "city-desc", children: p.encounter.scene.scene }), o.jsxs("p", { className: "city-quote", children: [o.jsx("b", { children: p.npc.name }), "：「", p.encounter.scene.line, "」"] }), S ? o.jsxs(o.Fragment, { children: [o.jsxs("p", { className: "city-quote", children: [o.jsx("b", { children: p.npc.name }), "：「", S.reply, "」"] }), o.jsxs("p", { className: "small muted", children: ["好感 ", S.delta >= 0 ? `+${S.delta}` : S.delta, "（現在 ", S.affinity, "）"] })] }) : o.jsx("div", { className: "city-acts", children: p.encounter.scene.options.map((kA, Ge) => o.jsx("button", { className: "btn block", disabled: f, onClick: () => {
      _e(Ge);
    }, children: kA.text }, Ge)) })] })] }) }), o.jsx(T5A, { revenue: de, open: W, onClose: XA, report: L?.report ?? null, away: L?.away ?? { days: 0, line: null }, headline: nA, history: CA, showHistory: hA, onToggleHistory: () => {
      ie();
    } }), L && o.jsx(XaA, { open: vA, mode: "sleep", clock: L.clock, busy: EA, onClose: () => Ae(false), onConfirm: (kA) => {
      Ae(false), Le("sleep", kA);
    } }), Z.card] });
  }
  return { TOA };
}
