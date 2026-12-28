// The shell retains the React instance, session and database.
export const inputs = "AT Ci Lt M NQ Ot Rb Vs _A aQ ai ee fM fh ks lQ lT o oA up ywTestProvider";
export function create({AT, Ci, Lt, M, NQ, Ot, Rb, Vs, _A, aQ, ai, ee, fM, fh, ks, lQ, lT, o, oA, up, ywTestProvider}) {
const a8 = ee("Gauge", [["path", { d: "m12 14 4-4", key: "9kzdfg" }], ["path", { d: "M3.34 19a10 10 0 1 1 17.32 0", key: "19p75a" }]]);
const RJA = ee("Radio", [["path", { d: "M4.9 19.1C1 15.2 1 8.8 4.9 4.9", key: "1vaf9d" }], ["path", { d: "M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5", key: "u1ii0m" }], ["circle", { cx: "12", cy: "12", r: "2", key: "1c9p78" }], ["path", { d: "M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5", key: "1j5fej" }], ["path", { d: "M19.1 4.9C23 8.8 23 15.1 19.1 19", key: "10b0cb" }]]);
function GB(e) {
  return e >= 1e6 ? `${(e / 1e6).toFixed(e >= 1e7 ? 0 : 1)}M` : e >= 1e4 ? `${(e / 1e3).toFixed(e >= 1e5 ? 0 : 1)}k` : Math.round(e).toLocaleString("en-US");
}
function FE(e) {
  return e <= 0 ? "0" : e < 0.01 ? "不到 0.01" : e >= 100 ? Math.round(e).toLocaleString("en-US") : e.toFixed(2);
}
const gYA = { none: "", ok: "還在預算內", near: "快到預算了", over: "已經超過預算" };
function lYA(e) {
  return e.budget ? e.spent === null || e.ratio === null ? `這個月的花費還算不出來（用的模型不在價目表裡），預算 ${FE(e.budget.amount)} ${e.budget.currency}。` : `這個月估算已用 ${FE(e.spent)}／${FE(e.budget.amount)} ${e.budget.currency}（${Math.round(e.ratio * 100)}%），${gYA[e.level]}。` : "";
}
function IYA() {
  const [e, A] = M.useState(null), [t, i] = M.useState(false), [n, s] = M.useState({ amount: "", currency: "", rate: "" }), [a, r] = M.useState(false), g = (b) => {
    A(b);
    const L = b.budget.budget;
    s({ amount: L ? String(L.amount) : "", currency: L?.currency ?? b.currency, rate: L && L.currency !== b.currency ? String(L.rate) : "" });
  }, I = M.useCallback(() => {
    i(false), oA.get("/api/usage").then(g).catch(() => i(true));
  }, []);
  M.useEffect(I, [I]);
  const C = async (b = false) => {
    if (!(a || !e)) {
      r(true);
      try {
        const L = n.currency.trim() || e.currency, x = b ? { amount: 0 } : { amount: Number(n.amount), currency: L, rate: L === e.currency ? 1 : Number(n.rate) };
        g(await oA.put("/api/usage/budget", x)), _A.toast(b || !(Number(n.amount) > 0) ? { title: "已經不設預算", body: "" } : { title: "預算存好了", body: `花到 ${Math.round(e.nearRatio * 100)}% 會在首頁提醒你` });
      } catch (L) {
        _A.toast({ title: "預算沒有存成", body: L.message });
      } finally {
        r(false);
      }
    }
  };
  if (t) return o.jsxs("div", { className: "card usage-card", children: [o.jsxs("h3", { children: [o.jsx(a8, { size: 16 }), " AI 用量"] }), o.jsxs("div", { className: "small muted", children: ["用量讀不到。", o.jsx("button", { className: "btn ghost sm usage-retry", onClick: I, children: "再試一次" })] })] });
  if (!e) return o.jsx("div", { className: "card usage-card small muted", children: "正在讀取 AI 用量…" });
  const B = (b) => b.inputTokens + b.outputTokens, c = Math.max(1, ...e.byDay.map(B)), E = Math.max(1, ...e.byPurpose.map(B)), d = e.budget, f = d.budget && d.budget.currency !== e.currency ? d.budget : null, m = (b) => `${Number(b.slice(5, 7))}/${Number(b.slice(8, 10))}`, p = !!n.currency.trim() && n.currency.trim() !== e.currency, y = n.amount === "" || Number(n.amount) >= 0, S = !p || Number(n.rate) > 0;
  return o.jsxs("div", { className: "card usage-card", children: [o.jsxs("h3", { children: [o.jsx(a8, { size: 16 }), " AI 用量（最近 ", e.days, " 天）"] }), e.total.calls === 0 ? o.jsxs("div", { className: "small muted", children: ["最近 ", e.days, " 天沒有呼叫過 AI。離線示範不會算在這裡。"] }) : o.jsxs(o.Fragment, { children: [o.jsxs("dl", { className: "usage-stats", children: [o.jsxs("div", { children: [o.jsx("dt", { children: "呼叫" }), o.jsxs("dd", { children: [e.total.calls.toLocaleString("en-US"), " 次"] })] }), o.jsxs("div", { children: [o.jsx("dt", { children: "估算花費" }), o.jsxs("dd", { children: [e.total.cost === null ? "未知" : `${FE(e.total.cost)} ${e.currency}`, e.total.cost !== null && f && o.jsxs("span", { className: "small muted usage-conv", children: ["約 ", FE(e.total.cost * f.rate), " ", f.currency] })] })] }), o.jsxs("div", { children: [o.jsx("dt", { children: "輸入" }), o.jsxs("dd", { children: [GB(e.total.inputTokens), " token", e.total.cacheReadTokens > 0 && o.jsxs("span", { className: "small muted usage-conv", children: ["其中 ", GB(e.total.cacheReadTokens), " 走快取"] })] })] }), o.jsxs("div", { children: [o.jsx("dt", { children: "輸出" }), o.jsxs("dd", { children: [GB(e.total.outputTokens), " token"] })] })] }), o.jsx("div", { className: "usage-spark", role: "img", "aria-label": `每天的用量，共 ${e.days} 天；用最多的一天是 ${GB(c)} token`, children: e.byDay.map((b) => o.jsx("i", { className: B(b) ? "" : "zero", style: { height: `${B(b) ? Math.max(6, B(b) / c * 100) : 0}%` }, title: `${m(b.date)}・${GB(B(b))} token・${b.calls} 次` }, b.date)) }), o.jsxs("div", { className: "usage-axis small muted", "aria-hidden": true, children: [o.jsx("span", { children: m(e.byDay[0].date) }), o.jsx("span", { children: "今天" })] }), o.jsx("div", { className: "section-title usage-sub", children: "用在哪裡" }), o.jsx("ul", { className: "usage-bars", children: e.byPurpose.map((b) => o.jsxs("li", { children: [o.jsxs("div", { className: "usage-row", children: [o.jsx("span", { className: "name", children: b.label }), o.jsxs("span", { className: "small muted", children: [b.calls, " 次・", GB(B(b)), " token", b.cost !== null ? `・${FE(b.cost)} ${e.currency}` : ""] })] }), o.jsx("div", { className: "usage-bar", "aria-hidden": true, children: o.jsx("i", { style: { width: `${Math.max(2, B(b) / E * 100)}%` } }) })] }, b.purpose)) }), e.estimatedCalls > 0 && o.jsxs("p", { className: "small muted usage-note", children: ["其中 ", e.estimatedCalls, " 次服務沒有回報用量，是用字數估的。"] }), e.unknownModels.length > 0 && o.jsxs("p", { className: "small muted usage-note", children: ["價目表裡沒有這些模型，它們的花費沒有算進去：", o.jsx("span", { className: "usage-models", children: e.unknownModels.join("、") })] })] }), o.jsx("div", { className: "divider" }), o.jsxs("div", { className: "usage-budget", children: [o.jsx("div", { className: "usage-sub-title", children: "每月預算" }), d.budget ? o.jsxs(o.Fragment, { children: [o.jsx("div", { className: `small usage-state ${d.level}`, children: lYA(d) }), d.ratio !== null && o.jsx("div", { className: `usage-meter ${d.level}`, role: "progressbar", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": Math.min(100, Math.round(d.ratio * 100)), "aria-label": "這個月用了預算的幾成", children: o.jsx("i", { style: { width: `${Math.min(100, Math.max(2, d.ratio * 100))}%` } }) })] }) : o.jsxs("div", { className: "small muted", children: ["還沒設預算。設了之後，這個月花到 ", Math.round(e.nearRatio * 100), "% 會在首頁提醒你。"] }), o.jsxs("div", { className: "usage-form", children: [o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "金額" }), o.jsx("input", { className: "input", type: "number", inputMode: "decimal", min: 0, step: "any", value: n.amount, onChange: (b) => s((L) => ({ ...L, amount: b.target.value })), placeholder: "例如 5" })] }), o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "幣別" }), o.jsx("input", { className: "input", value: n.currency, maxLength: 8, onChange: (b) => s((L) => ({ ...L, currency: b.target.value })), placeholder: e.currency })] })] }), p && o.jsxs("label", { className: "field", children: [o.jsxs("span", { children: ["匯率", o.jsxs("em", { children: ["1 ", e.currency, " 等於多少 ", n.currency.trim()] })] }), o.jsx("input", { className: "input", type: "number", inputMode: "decimal", min: 0, step: "any", value: n.rate, onChange: (b) => s((L) => ({ ...L, rate: b.target.value })), placeholder: "例如 32" })] }), o.jsxs("div", { className: "usage-actions", children: [o.jsx("button", { className: "btn primary", disabled: a || !y || !S || n.amount === "", onClick: () => {
    C();
  }, children: "存預算" }), d.budget && o.jsx("button", { className: "btn", disabled: a, onClick: () => {
    C(true);
  }, children: "不設預算" })] })] }), o.jsx("p", { className: "small muted usage-foot", children: "花費是照價目表估的（每一百萬 token 的價格，可以自己改），可能和實際帳單不一樣；離線示範不算。" })] });
}
function WarmthServiceDiagnostics() {
  const [report, setReport] = M.useState(null);
  const [busy, setBusy] = M.useState(false);
  const [message, setMessage] = M.useState("");
  const refresh = async (probe) => {
    setBusy(true);
    setMessage("");
    try {
      if (probe) await window.YWOfficial?.status(true);
      setReport(await window.YWDiag.services());
    } catch {
      setMessage("無法讀取服務狀態，請重新檢查。");
    } finally {
      setBusy(false);
    }
  };
  M.useEffect(() => { refresh(false); }, []);
  async function copy() {
    setBusy(true);
    try {
      const snapshot = await window.YWDiag.snapshot();
      await navigator.clipboard.writeText(JSON.stringify(snapshot, null, 2));
      setMessage("已複製診斷報告");
    } catch {
      setMessage("無法複製報告，請檢查剪貼簿權限。");
    } finally {
      setBusy(false);
    }
  }
  const gateway = { config: "未設定", ready: "已就緒", not_ready: "模型未就緒", missing: "找不到端點", access: "存取遭拒", rate: "請求過於頻繁", timeout: "連線逾時", unavailable: "暫時無法使用", invalid: "回應格式異常", network: "連線失敗" };
  const sync = { idle: "閒置", off: "未啟用", signedout: "未登入", unavailable: "無法使用", syncing: "同步中", error: "同步失敗", wait: "等待處理" };
  const rows = report ? [
    ["官方 Gateway", (gateway[report.gateway] || "尚未檢查") + (report.http ? " · HTTP " + report.http : "")],
    ["官方語音", { configured: "已設定", unconfigured: "未設定" }[report.voice] || "尚未確認"],
    ["雲端存檔", sync[report.sync] || "尚未確認"],
    ["本版外殼快取", { present: "已建立", missing: "尚未建立", timeout: "讀取逾時" }[report.cache] || "無法讀取"]
  ] : [];
  return o.jsxs("div", { className: "card", children: [
    o.jsx("h3", { children: "服務與儲存" }),
    rows.map(([name, value]) => o.jsxs("div", { className: "row small", children: [
      o.jsx("span", { className: "grow", children: name }), o.jsx("span", { children: value })
    ] }, name)),
    report?.checkedAt && o.jsx("p", { className: "small muted", children: "上次檢查官方服務 " + new Date(report.checkedAt).toLocaleString() }),
    o.jsxs("div", { className: "row", style: { marginTop: 12 }, children: [
      o.jsx("button", { className: "btn sm", disabled: busy, onClick: () => refresh(true), children: "重新檢查服務" }),
      o.jsx("button", { className: "btn sm ghost", disabled: busy, onClick: copy, children: "複製診斷報告" })
    ] }),
    o.jsx("div", { role: "status", className: "small muted", children: busy ? "處理中…" : message })
  ] });
}
function PHA() {
  const e = Lt((r) => r.boot?.characters ?? NQ), [A, t] = M.useState(null), [i, n] = M.useState({});
  const [attempt, retry] = M.useState(0);
  M.useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      active = false;
      controller.abort();
      t(false);
    }, 15000);
    fh("GET", "/api/diagnostics", undefined, controller.signal).then(data => {
      if (!active) return;
      const valid = data?.active && data.push && data.sse && data.rhythm &&
        [data.providers, data.mcp, data.scheduler?.upcoming, data.scheduler?.failed].every(Array.isArray);
      t(valid ? data : false);
    }, () => { if (active) t(false); }).finally(() => clearTimeout(timer));
    return () => { active = false; controller.abort(); clearTimeout(timer); };
  }, [attempt]);
  if (!A) return o.jsxs("div", { className: "page no-tab", children: [
    o.jsx(ai, { title: "連線診斷" }),
    o.jsxs("div", { className: "page-pad", children: [
      o.jsx("p", { role: "status", children: A === null ? "正在讀取診斷資料…" : "無法讀取本機診斷資料，請稍後重試。" }),
      A === false && o.jsx("button", { className: "btn block", onClick: () => { t(null); retry(value => value + 1); }, children: "重新讀取" })
    ] })
  ] });
  const s = (r) => e.find((g) => g.id === r)?.name ?? "", a = Math.round((Date.now() - A.serverTime) / 1e3);
  return o.jsxs("div", { className: "page no-tab", children: [o.jsx(ai, { title: "連線診斷", meta: "服務狀態與模型測試" }), o.jsxs("div", { className: "page-pad", style: { paddingTop: 14 }, children: [o.jsx(WarmthServiceDiagnostics, {}), o.jsxs("div", { className: "card", children: [o.jsxs("h3", { children: [o.jsx(aQ, { size: 16 }), " AI 服務"] }), o.jsxs("div", { className: "small muted", children: ["目前預設：", A.active.provider === "mock" ? "離線示範模式" : `${A.active.provider}・${A.active.model}`] }), A.providers.map((r) => o.jsxs("div", { style: { marginTop: 10 }, children: [o.jsxs("div", { className: "row", children: [o.jsxs("span", { className: "grow", children: [r.name, " ", o.jsx("span", { className: "muted small mono", children: r.model })] }), o.jsx("button", { className: "btn sm", disabled: i[r.id] === "…", onClick: async () => {
    n(previous => ({ ...previous, [r.id]: "…" }));
    const result = await ywTestProvider({ id: r.id });
    n(previous => ({ ...previous, [r.id]: result }));
  }, children: "測試" })] }), i[r.id] !== void 0 && o.jsx(Rb, { r: i[r.id] })] }, r.id))] }), o.jsx(IYA, {}), o.jsxs("div", { className: "card", children: [o.jsxs("h3", { children: [o.jsx(lT, { size: 16 }), " 外部服務（MCP）"] }), A.mcp.length === 0 && o.jsx("div", { className: "small muted", children: "沒有設定" }), A.mcp.map((r) => o.jsxs("div", { className: "row small", style: { padding: "3px 0" }, children: [o.jsx("span", { className: "grow", children: r.name }), o.jsx("span", { className: r.enabled ? "" : "muted", children: r.enabled ? "啟用" : "停用" })] }, r.id))] }), o.jsxs("div", { className: "card", children: [o.jsxs("h3", { children: [o.jsx(up, { size: 16 }), " 通知與即時連線"] }), o.jsxs("div", { className: "row small", children: [o.jsx("span", { className: "grow", children: "這台裝置的通知權限" }), o.jsx("span", { children: { granted: "已允許", denied: "已封鎖", default: "還沒問過", unsupported: "不支援（iPhone 請先加入主畫面）" }[lQ()] })] }), o.jsxs("div", { className: "row small", children: [o.jsx("span", { className: "grow", children: "已訂閱推播的裝置" }), o.jsxs("span", { children: [A.push.subscriptions, " 台"] })] }), o.jsxs("div", { className: "row small", children: [o.jsx("span", { className: "grow", children: "即時連線（App 開著的分頁）" }), o.jsxs("span", { children: [A.sse.clients, " 個"] })] }), o.jsxs("div", { className: "row small", children: [o.jsx("span", { className: "grow", children: "伺服器時區" }), o.jsxs("span", { children: [A.timezone, Math.abs(a) > 60 ? `（時間差 ${a} 秒）` : ""] })] })] }), o.jsxs("div", { className: "card", children: [o.jsxs("h3", { children: [o.jsx(AT, { size: 16 }), " 作息"] }), o.jsx("div", { className: "small", children: A.rhythm.text ?? "聊天資料還不夠，先用你設定的睡眠時段。" }), o.jsxs("div", { className: "small muted", style: { marginTop: 4 }, children: ["不打擾時段：", A.rhythm.start, "–", A.rhythm.end, "（", A.rhythm.source === "learned" ? "自動學習" : "手動設定", "）"] })] }), o.jsxs("div", { className: "card", children: [o.jsxs("h3", { children: [o.jsx(RJA, { size: 16 }), " 排程（接下來會發生的事）"] }), A.scheduler.upcoming.map((r, g) => o.jsxs("div", { className: "row small", style: { padding: "3px 0" }, children: [o.jsx("span", { className: "muted", style: { width: 90 }, children: new Date(r.runAt).toLocaleString("zh-TW", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) }), o.jsxs("span", { className: "grow ellipsis", children: [s(r.characterId), " ", r.label] })] }, g)), A.scheduler.failed.length > 0 && o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "divider" }), o.jsx("div", { className: "small", style: { color: "var(--danger)" }, children: "最近失敗的工作" }), A.scheduler.failed.map((r, g) => o.jsxs("div", { className: "small mono muted", children: [r.type, "：", r.last_error] }, g))] })] })] })] });
}
function zHA() {
  const [e, A] = M.useState([]), [t, i] = M.useState(null), [n, s] = M.useState({}), a = () => oA.get("/api/mcp").then(A);
  M.useEffect(() => {
    a();
  }, []);
  const r = async () => {
    if (t) try {
      const g = await oA.post("/api/mcp", t);
      i(null), await a(), s((C) => ({ ...C, [g.id]: "…" }));
      const I = await oA.post(`/api/mcp/${g.id}/test`);
      s((C) => ({ ...C, [g.id]: I }));
    } catch (g) {
      _A.toast({ title: "儲存失敗", body: g.message });
    }
  };
  return o.jsxs("div", { className: "page no-tab", children: [o.jsx(ai, { title: "外部服務（MCP）", meta: "所有 TA 共用", right: o.jsx("button", { className: "icon-btn", "aria-label": "新增", onClick: () => i({ name: "", url: "", token: "", enabled: true }), children: o.jsx(ks, { size: 22 }) }) }), o.jsxs("div", { className: "page-pad", style: { paddingTop: 14 }, children: [o.jsxs("div", { className: "card small", style: { color: "var(--ink-2)", lineHeight: 1.7 }, children: ["接上 MCP 服務，TA 就能用它們的工具，例如點咖啡、查路線。只支援 Streamable HTTP 網址。網址和 Token 加密存在", fM, "。"] }), e.map((g) => {
    const I = n[g.id];
    return o.jsxs("div", { className: "card", children: [o.jsxs("div", { className: "row", children: [o.jsxs("div", { className: "grow", style: { minWidth: 0 }, onClick: () => i(g), children: [o.jsxs("div", { style: { fontWeight: 600 }, children: [g.name, " ›"] }), o.jsx("div", { className: "small muted mono ellipsis", children: g.url })] }), o.jsx(Ci, { on: g.enabled, onChange: async (C) => {
      await oA.post("/api/mcp", { ...g, enabled: C }), a();
    }, label: "啟用" })] }), o.jsxs("div", { className: "row", style: { marginTop: 8 }, children: [o.jsx("button", { className: "btn sm", onClick: async () => {
      s((B) => ({ ...B, [g.id]: "…" }));
      const C = await oA.post(`/api/mcp/${g.id}/test`);
      s((B) => ({ ...B, [g.id]: C }));
    }, children: "測試" }), o.jsxs("button", { className: "btn sm ghost", onClick: () => confirm(`刪除「${g.name}」？`) && oA.del(`/api/mcp/${g.id}`).then(a), children: [o.jsx(Vs, { size: 14 }), " 刪除"] })] }), I === "…" && o.jsx("p", { className: "small muted", children: "連線中…" }), I && I !== "…" && (I.ok ? o.jsxs("div", { className: "ok-box", style: { marginTop: 8 }, children: ["連上了，有 ", I.tools.length, " 個工具：", I.tools.slice(0, 8).join("、")] }) : o.jsxs("div", { className: "err-box", style: { marginTop: 8 }, children: ["連不上：", o.jsx("span", { className: "mono", children: I.error })] }))] }, g.id);
  }), o.jsxs("button", { className: "btn block", onClick: () => i({ name: "", url: "", token: "", enabled: true }), children: [o.jsx(ks, { size: 16 }), " 添加一個服務"] })] }), o.jsx(Ot, { open: !!t, onClose: () => i(null), title: t?.id ? "修改服務" : "添加服務", children: t && o.jsxs(o.Fragment, { children: [o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "名稱" }), o.jsx("input", { className: "input", value: t.name ?? "", onChange: (g) => i({ ...t, name: g.target.value }), placeholder: "例：百度地圖" })] }), o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "網址（Streamable HTTP）" }), o.jsx("input", { className: "input mono", value: t.url ?? "", onChange: (g) => i({ ...t, url: g.target.value }), placeholder: "https://…/mcp" })] }), o.jsxs("label", { className: "field", children: [o.jsxs("span", { children: ["Token", o.jsx("em", { children: "選填" })] }), o.jsx("input", { className: "input mono", value: t.token ?? "", onChange: (g) => i({ ...t, token: g.target.value }), autoComplete: "off" })] }), o.jsx("button", { className: "btn primary block", disabled: !t.name?.trim() || !t.url?.trim(), onClick: r, children: "儲存並測試" })] }) })] });
}
return { PHA, zHA };
}
