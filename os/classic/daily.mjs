// Loaded only when this classic screen is requested. The parent owns
// the existing React instance, local database, and signed-in session.
export const inputs = "$jA BaA CT Ct Jn Lt M Mc Mr NQ Nb Ot Qr Sc Vs WC Xi XjA _A aaA ai cJA dWA fs i1 ks o oA oJA oT rJA saA so tT taA ywLifeCalHm ywValidPlan zI";
export function create({$jA, BaA, CT, Ct, Jn, Lt, M, Mc, Mr, NQ, Nb, Ot, Qr, Sc, Vs, WC, Xi, XjA, _A, aaA, ai, cJA, dWA, fs, i1, ks, o, oA, oJA, oT, rJA, saA, so, tT, taA, ywLifeCalHm, ywValidPlan, zI}) {
  function ZC() {
    const e = /* @__PURE__ */ new Date();
    return `${e.getFullYear()}-${Nb(e.getMonth() + 1)}-${Nb(e.getDate())}`;
  }
  function zYA(e, A, t, i) {
    return i && !i.some((n) => n.id === e) ? null : `/chat/${e}?m=${encodeURIComponent(A)}${t ? `&at=${t}` : ""}`;
  }
  function hoA(e) {
    switch (e.phase) {
      case "period":
        return `經期第 ${e.day} 天`;
      case "soon":
        return e.inDays === 0 ? "預計今天來" : `預計 ${e.inDays} 天後`;
      case "late":
        return `晚了 ${e.daysLate} 天`;
      case "fertile":
        return "排卵期";
      default:
        return e.inDays != null ? `距離下次 ${e.inDays} 天` : "尚未記錄";
    }
  }
  function CHA() {
    const e = Ct(), A = Lt((g) => g.boot), [t, i] = M.useState(null), n = M.useCallback(() => oA.get("/api/life/today").then(i), []);
    if (M.useEffect(() => {
      n();
    }, [n]), !t) return o.jsx("div", { className: "page" });
    const s = A.characters.find((g) => g.id === t.careTarget), a = t.plans.filter((g) => g.active), r = t.plant.next ? Math.min(100, t.plant.points / t.plant.next * 100) : 100;
    return o.jsxs("div", { className: "page", children: [o.jsxs("div", { className: "hero-head", children: [o.jsxs("div", { children: [o.jsx("h1", { "data-text": "日常", "data-en": "LIFE // DAILY", children: "日常" }), o.jsx("div", { className: "sub", children: s ? `${s.name} 陪你過今天` : "一起把日子過好" })] }), s && o.jsx(Xi, { ch: s, size: 40, onClick: () => e(`/character/${s.id}`) })] }), o.jsxs("div", { className: "page-pad", children: [o.jsxs("div", { className: "task-card", style: { marginBottom: 12 }, children: [o.jsx("div", { className: "small", style: { opacity: 0.7 }, children: "每日小事" }), t.task.task ? o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "t", children: t.task.task.title }), o.jsx("div", { className: "small", style: { opacity: 0.8 }, children: t.task.task.detail }), o.jsxs("div", { className: "row", style: { marginTop: 12 }, children: [o.jsx("span", { style: { fontSize: 26 }, children: t.task.task.stickerInfo.emoji }), o.jsxs("span", { className: "small grow", style: { opacity: 0.7 }, children: ["完成可得「", t.task.task.stickerInfo.name, "」貼紙"] }), t.task.done ? o.jsx("span", { className: "tag", children: "已完成" }) : o.jsx("button", { className: "btn primary sm", onClick: async () => {
      await oA.post("/api/life/daily/complete"), _A.toast({ title: "完成了！", body: `貼紙已貼進手帳 ${t.task.task.stickerInfo.emoji}` }), n();
    }, children: "我完成了" })] })] }) : o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "t", children: "今天要和 TA 一起做什麼？" }), o.jsxs("button", { className: "btn primary sm", style: { marginTop: 10 }, onClick: () => oA.post("/api/life/daily/draw", { characterId: t.careTarget }).then(n), children: [o.jsx(Jn, { size: 15 }), " 抽一件小事"] })] })] }), o.jsxs("div", { className: "life-grid", children: [o.jsxs("div", { className: "card", children: [o.jsxs("div", { className: "tile-title", children: [o.jsx(oJA, { size: 15 }), " 喝水"] }), o.jsxs("div", { className: "tile-big", children: [t.trackers.water, " / 8 杯"] }), o.jsx("div", { className: "cups", children: Array.from({ length: 8 }, (g, I) => o.jsx("button", { className: `cup ${I < t.trackers.water ? "full" : ""}`, "aria-label": `第 ${I + 1} 杯`, onClick: () => I >= t.trackers.water && oA.post("/api/life/trackers", { kind: "water", value: 1 }).then(n) }, I)) })] }), o.jsxs("div", { className: "card", onClick: () => e("/life/plant"), style: { cursor: "pointer" }, children: [o.jsxs("div", { className: "tile-title", children: [o.jsx(cJA, { size: 15 }), " 一起養", t.plant.kindName] }), o.jsx("div", { className: "plant-emoji", children: t.plant.emoji }), o.jsxs("div", { className: "small muted center", children: [t.plant.stageName, t.plant.bloomed ? `・已開花 ${t.plant.bloomed} 次` : ""] }), o.jsx("div", { className: "progress", style: { marginTop: 6 }, children: o.jsx("i", { style: { width: `${r}%` } }) }), !t.plant.wateredToday && o.jsx("button", { className: "btn sm block", style: { marginTop: 8 }, onClick: (g) => {
      g.stopPropagation(), oA.post("/api/life/plant/water").then(n);
    }, children: "澆水" })] }), o.jsxs("div", { className: "card", onClick: () => e("/life/period"), style: { cursor: "pointer" }, children: [o.jsxs("div", { className: "tile-title", children: [o.jsx(XjA, { size: 15 }), " 經期"] }), o.jsx("div", { className: "tile-big", style: { fontSize: 18 }, children: hoA(t.period.phase) }), o.jsx("div", { className: "small muted", children: t.period.prediction.nextStart ? `下次約 ${t.period.prediction.nextStart.slice(5)}` : "記錄後 TA 會照顧你" })] }), o.jsxs("div", { className: "card", onClick: () => e("/life/wallet"), style: { cursor: "pointer" }, children: [o.jsxs("div", { className: "tile-title", children: [o.jsx(zI, { kind: "free", size: 18, still: true }), " 錢包"] }), o.jsx("div", { className: "tile-big", children: Qr(t.wallet, t.walletCurrency ?? i1) }), t.walletPaid && o.jsxs("div", { className: "small muted", style: { display: "flex", alignItems: "flex-start", gap: 6, margin: "2px 0 4px", overflowWrap: "anywhere" }, children: [o.jsx(zI, { kind: "paid", size: 18, still: true }), o.jsx("span", { children: `${t.walletPaid.text}・${t.walletPaid.store.text}` })] }), o.jsx("div", { className: "small muted", children: "在聊天的「＋ › 轉帳」給 TA 零用錢" })] }), o.jsxs("div", { className: "card", onClick: () => e("/life/mall"), style: { cursor: "pointer" }, children: [o.jsxs("div", { className: "tile-title", children: [o.jsx(CT, { size: 15 }), " 商城"] }), o.jsx("div", { className: "tile-big", style: { fontSize: 18 }, children: "買禮物" }), o.jsx("div", { className: "small muted", children: "買給自己或送給 TA；買到的東西在「我的物品」" })] }), o.jsxs("div", { className: "card wide", onClick: () => e("/life/plans"), style: { cursor: "pointer" }, children: [o.jsxs("div", { className: "tile-title", children: [o.jsx(saA, { size: 15 }), " 監督計畫 ", o.jsxs("span", { className: "muted", style: { marginLeft: "auto" }, children: [a.length, " 個"] })] }), a.length === 0 ? o.jsx("div", { className: "small muted", children: "搶購、健身、早睡、吃藥……讓 TA 準時來監督你" }) : a.slice(0, 3).map((g) => o.jsxs("div", { className: "row small", style: { padding: "3px 0" }, children: [o.jsx("span", { className: "muted", style: { width: 44 }, children: g.time }), o.jsx("span", { className: "grow ellipsis", children: g.title }), g.doneDates.includes(ZC()) ? o.jsx("span", { className: "tag", children: "已完成" }) : g.streak > 0 ? o.jsxs("span", { className: "muted", children: ["連續 ", g.streak] }) : null] }, g.id))] })] }), o.jsx("div", { className: "section-title", children: "更多" }), o.jsxs("div", { className: "life-grid", children: [o.jsx(GI, { icon: o.jsx(aaA, { size: 20 }), title: "待辦", desc: "可加進手機行事曆", onClick: () => e("/life/todos") }), s && o.jsx(GI, { icon: o.jsx(Mc, { size: 20 }), title: "小家", desc: `和 ${s.name} 的家`, onClick: () => e(`/home/${s.id}`) }), o.jsx(GI, { icon: o.jsx(tT, { size: 20 }), title: "生活足跡", desc: "TA 們做過的事", onClick: () => e("/footprints") }), s && o.jsx(GI, { icon: o.jsx(WC, { size: 20 }), title: "TA 的日記", desc: "每晚一篇", onClick: () => e(`/character/${s.id}/diary`) }), o.jsx(GI, { icon: o.jsx(oT, { size: 20 }), title: "手帳", desc: "每月新主題", onClick: () => e("/life/journal") }), o.jsx(GI, { icon: o.jsx(rJA, { size: 20 }), title: "健身", desc: t.trackers.workoutMin ? `今天 ${t.trackers.workoutMin} 分鐘` : "記錄運動", onClick: () => e("/life/workout") }), o.jsx(GI, { icon: o.jsx(WC, { size: 20 }), title: "背單詞", desc: "讓 TA 考你", onClick: () => e("/life/vocab") }), o.jsx(GI, { icon: o.jsx(BaA, { size: 20 }), title: "衣櫥", desc: "讓 TA 挑穿搭", onClick: () => e("/life/wardrobe") })] })] })] });
  }
  function GI({ icon: e, title: A, desc: t, onClick: i }) {
    return o.jsxs("button", { className: "card row", style: { textAlign: "left" }, onClick: i, children: [o.jsx("span", { style: { color: "var(--accent)" }, children: e }), o.jsxs("span", { className: "grow", children: [o.jsx("div", { style: { fontWeight: 600 }, children: A }), o.jsx("div", { className: "small muted", children: t })] })] });
  }
  function uHA() {
    const [e, A] = M.useState(ZC().slice(0, 7)), [t, i] = M.useState(null), [n, s] = M.useState(null), [a, r] = M.useState(""), g = M.useCallback(() => oA.get(`/api/life/journal?month=${e}`).then(i), [e]);
    if (M.useEffect(() => {
      g();
    }, [g]), !t) return o.jsx("div", { className: "page no-tab" });
    const [I, C] = e.split("-").map(Number), B = new Date(I, C - 1, 1).getDay(), c = new Date(I, C, 0).getDate(), E = new Map(t.days.map((m) => [m.date, m])), d = (m) => {
      const p = new Date(I, C - 1 + m, 1);
      A(`${p.getFullYear()}-${String(p.getMonth() + 1).padStart(2, "0")}`);
    }, f = n ? E.get(n) : void 0;
    return o.jsxs("div", { className: "page no-tab", style: { background: t.theme.color }, children: [o.jsx(ai, { title: "手帳", meta: `${I} 年 ${C} 月・${t.theme.name}`, right: o.jsxs(o.Fragment, { children: [o.jsx("button", { className: "btn ghost sm", onClick: () => d(-1), children: "‹" }), o.jsx("button", { className: "btn ghost sm", onClick: () => d(1), children: "›" })] }) }), o.jsxs("div", { className: "page-pad", style: { paddingTop: 14 }, children: [o.jsx("div", { className: "center", style: { fontSize: 30, letterSpacing: 10, opacity: 0.5 }, children: t.theme.pattern.repeat(5) }), o.jsxs("div", { className: "journal-grid", style: { marginTop: 10 }, children: [["日", "一", "二", "三", "四", "五", "六"].map((m) => o.jsx("div", { className: "center small", style: { color: t.theme.accent }, children: m }, m)), Array.from({ length: B }, (m, p) => o.jsx("div", {}, `b${p}`)), Array.from({ length: c }, (m, p) => {
      const y = `${e}-${String(p + 1).padStart(2, "0")}`, S = E.get(y);
      return o.jsxs("button", { className: `jday ${y === ZC() ? "today" : ""} ${S?.note ? "has-note" : ""}`, onClick: () => {
        s(y), r(S?.note ?? "");
      }, children: [p + 1, o.jsx("span", { className: "st", children: S?.stickers.slice(0, 2).map((b) => t.stickers[b]?.emoji).join("") })] }, y);
    })] }), o.jsx("div", { className: "section-title", children: "我的貼紙" }), o.jsxs("div", { className: "chips", children: [t.owned.length === 0 && o.jsx("span", { className: "small muted", children: "完成每日小事、主線劇情就能收集貼紙" }), t.owned.map((m) => o.jsxs("span", { className: "chip", children: [t.stickers[m.sticker]?.emoji, " ", t.stickers[m.sticker]?.name, " ×", m.n] }, m.sticker))] })] }), o.jsxs(Ot, { open: !!n, onClose: () => s(null), title: n ?? "", children: [o.jsx("div", { className: "chips", style: { marginBottom: 10 }, children: f?.stickers.map((m, p) => o.jsx("span", { style: { fontSize: 28 }, children: t.stickers[m]?.emoji }, p)) }), o.jsx("textarea", { className: "textarea", value: a, onChange: (m) => r(m.target.value), placeholder: "今天想記下什麼？" }), o.jsx("div", { className: "section-title", children: "貼上貼紙" }), o.jsx("div", { className: "chips", style: { marginBottom: 14 }, children: t.owned.map((m) => o.jsx("button", { className: "chip", onClick: async () => {
      await oA.put(`/api/life/journal/${n}`, { note: a, stickers: [...f?.stickers ?? [], m.sticker] }), g();
    }, children: t.stickers[m.sticker]?.emoji }, m.sticker)) }), o.jsx("button", { className: "btn primary block", onClick: async () => {
      await oA.put(`/api/life/journal/${n}`, { note: a }), s(null), g();
    }, children: "儲存" })] })] });
  }
  function BHA() {
    const e = Lt((g) => g.boot), [A, t] = M.useState([]), [i, n] = M.useState(false), [s, a] = M.useState({ title: "", time: "07:30", repeat: "daily", kind: "message", characterId: e.characters[0]?.id ?? "", date: ZC(), weekday: 1 });
    const [status,setStatus]=M.useState("loading"), [busy,setBusy]=M.useState(false);
    const current=M.useRef(0), pending=M.useRef(false);
    const r=M.useCallback(async()=>{
      const attempt=++current.current;
      try {
        const plans=await oA.get("/api/life/plans");
        if(!Array.isArray(plans))throw Error();
        if(attempt===current.current){ t(plans); setStatus("ready"); }
      } catch {
        if(attempt===current.current)setStatus("failed");
      }
    },[]);
    M.useEffect(()=>{
      r();
      return ()=>{ ++current.current; };
    },[r]);
    async function change(action,title) {
      if(pending.current)return;
      pending.current=true;
      setBusy(true);
      const start=current.current;
      try {
        await action();
      } catch(err) {
        if(start===current.current)_A.toast({title,body:err?.message || "請稍後再試。"});
      } finally {
        // A stale page may have attempted to check in after a restore.
        // Re-read the list without replaying the write.
        if(start===current.current)await r();
        pending.current=false;
        setBusy(false);
      }
    }
    return o.jsxs("div", { className: "page no-tab", children: [o.jsx(ai, { title: "監督計畫", right: o.jsx("button", { className: "icon-btn", "aria-label": "新增", onClick: () => n(true), children: o.jsx(ks, { size: 22 }) }) }), o.jsxs("div", { className: "page-pad", style: { paddingTop: 14 }, "aria-busy":busy || status==="loading", children: [
      status==="loading" && o.jsx("div",{role:"status",className:"small muted",children:"讀取計畫中…"}),
      status==="failed" && o.jsxs("div",{role:"alert",className:"card",children:[
        "暫時無法更新計畫。",o.jsx("button",{className:"btn sm",disabled:busy,onClick:()=>{setStatus("loading");r();},children:"重新讀取"})]}),
      status==="ready" && A.length === 0 && o.jsx(so, { icon: "⏰", children: "想早起、健身、搶購、按時吃藥？設好時間，TA 會準時來督促你（也可以打電話）。" }), A.map((g) => {
      const I = e.characters.find((B) => B.id === g.characterId), unavailable=g.historyUnavailable || !Array.isArray(g.doneDates);
      const C=!unavailable && g.doneDates.includes(ZC()), path="/api/life/plans/"+encodeURIComponent(g.id);
      return o.jsxs("div", { className: "card row", children: [o.jsx(Xi, { ch: I, size: 38 }), o.jsxs("div", { className: "grow", children: [o.jsx("div", { style: { fontWeight: 600 }, children: g.title }), o.jsxs("div", { className: "small muted", children: [{ once: g.date ?? "一次", daily: "每天", weekdays: "平日", weekly: `每週${"日一二三四五六"[g.weekday ?? 0]}` }[g.repeat], " ", !ywLifeCalHm(g.time) ? "全天・不提醒" : g.time + (g.kind === "call" ? "・打電話" : "・傳訊息"), "・", I?.name, g.streak > 0 ? `・連續 ${g.streak} 次` : ""] }), unavailable && o.jsx("div",{className:"small muted",children:"無法讀取打卡紀錄，原紀錄已保留。"})] }), unavailable ? null : C ? o.jsx("span", { className: "tag", children: "今天完成" }) : o.jsxs("button", { className: "btn sm", disabled:busy || status!=="ready", onClick: () => change(()=>oA.post(path+"/done"),"未完成打卡"), children: [o.jsx(Sc, { size: 14 }), " 打卡"] }), o.jsx("button", { className: "icon-btn", "aria-label": "刪除", disabled:busy || status!=="ready", onClick: () => confirm("刪除這個計畫？") && change(()=>oA.del(path),"未能刪除計畫"), children: o.jsx(Vs, { size: 15, color: "var(--ink-3)" }) })] }, g.id);
    })] }), o.jsxs(Ot, { open: i, onClose: () => n(false), title: "新增監督計畫", children: [o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "要做什麼" }), o.jsx("input", { className: "input", value: s.title, onChange: (g) => a({ ...s, title: g.target.value }), placeholder: "例：晚上九點健身三十分鐘、十點搶演唱會門票" })] }), o.jsxs("div", { className: "row", children: [o.jsxs("label", { className: "field grow", children: [o.jsx("span", { children: "時間" }), o.jsx("input", { className: "input", type: "time", value: s.time, onChange: (g) => a({ ...s, time: g.target.value }) }), o.jsx("small", { className:"muted",children:"留空為全天，不發提醒" })] }), o.jsxs("label", { className: "field grow", children: [o.jsx("span", { children: "誰來監督" }), o.jsx("select", { className: "select", value: s.characterId, onChange: (g) => a({ ...s, characterId: g.target.value }), children: e.characters.map((g) => o.jsx("option", { value: g.id, children: g.name }, g.id)) })] })] }), o.jsxs("div", { className: "field", children: [o.jsx("span", { children: "重複" }), o.jsx(fs, { value: s.repeat, onChange: (g) => a({ ...s, repeat: g }), options: [{ value: "once", label: "一次" }, { value: "daily", label: "每天" }, { value: "weekdays", label: "平日" }, { value: "weekly", label: "每週" }] })] }), s.repeat === "once" && o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "日期" }), o.jsx("input", { className: "input", type: "date", value: s.date, onChange: (g) => a({ ...s, date: g.target.value }) })] }), s.repeat === "weekly" && o.jsxs("div", { className: "field", children: [o.jsx("span", { children: "星期" }), o.jsx("div", { className: "chips", children: "日一二三四五六".split("").map((g, I) => o.jsx("button", { className: `chip ${s.weekday === I ? "on" : ""}`, onClick: () => a({ ...s, weekday: I }), children: g }, g)) })] }), s.time && o.jsxs("div", { className: "field", children: [o.jsx("span", { children: "提醒方式" }), o.jsx(fs, { value: s.kind, onChange: (g) => a({ ...s, kind: g }), options: [{ value: "message", label: "傳訊息" }, { value: "call", label: "打電話" }] })] }), o.jsx("button", { className: "btn primary block", disabled: busy || !ywValidPlan(s), onClick: () => change(async () => {
      await oA.post("/api/life/plans", s);
      n(false);
      a({ ...s, title: "" });
    },"未能建立計畫"), children: "建立" })] })] });
  }
  function EHA() {
    const [e, A] = M.useState(null), [t, i] = M.useState(ZC()), n = M.useCallback(() => oA.get("/api/life/period").then(A), []);
    if (M.useEffect(() => {
      n();
    }, [n]), !e) return o.jsx("div", { className: "page no-tab" });
    const s = e.logs[0] && !e.logs[0].end;
    return o.jsxs("div", { className: "page no-tab", children: [o.jsx(ai, { title: "經期照顧" }), o.jsxs("div", { className: "page-pad", style: { paddingTop: 14 }, children: [o.jsxs("div", { className: "card center", children: [o.jsx("div", { className: "small muted", children: "今天" }), o.jsx("div", { style: { fontSize: 28, fontWeight: 700, margin: "4px 0", color: "var(--accent)" }, children: hoA(e.phase) }), o.jsxs("div", { className: "small muted", children: ["平均週期 ", e.prediction.avgCycle, " 天・經期 ", e.prediction.avgLength, " 天", e.prediction.nextStart ? `・下次約 ${e.prediction.nextStart}` : ""] })] }), o.jsxs("div", { className: "card", children: [s ? o.jsx("button", { className: "btn primary block", onClick: () => oA.post("/api/life/period", { id: e.logs[0].id, start: e.logs[0].start, end: ZC() }).then(() => n()), children: "經期結束了（今天）" }) : o.jsxs(o.Fragment, { children: [o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "開始日期" }), o.jsx("input", { className: "input", type: "date", value: t, onChange: (a) => i(a.target.value) })] }), o.jsx("button", { className: "btn primary block", onClick: () => oA.post("/api/life/period", { start: t }).then(() => n()), children: "記錄經期開始" })] }), o.jsx("p", { className: "small muted", style: { marginBottom: 0 }, children: "經期前兩天、經期中，主要陪伴的角色會特別關心你（提醒保暖、喝熱的）。" })] }), o.jsx("div", { className: "section-title", children: "紀錄" }), e.logs.map((a) => o.jsxs("div", { className: "mem row", children: [o.jsxs("span", { className: "grow", children: [a.start, " → ", a.end ?? "進行中"] }), o.jsx("button", { className: "icon-btn", "aria-label": "刪除", onClick: () => oA.del(`/api/life/period/${a.id}`).then(() => n()), children: o.jsx(Vs, { size: 15, color: "var(--ink-3)" }) })] }, a.id))] })] });
  }
  function dHA() {
    const [e, A] = M.useState(null), t = () => oA.get("/api/life/plant").then(A);
    return M.useEffect(() => {
      t();
    }, []), e ? o.jsxs("div", { className: "page no-tab", children: [o.jsx(ai, { title: "一起養花" }), o.jsxs("div", { className: "page-pad", style: { paddingTop: 30 }, children: [o.jsx("div", { className: "center", style: { fontSize: 120, lineHeight: 1 }, children: e.emoji }), o.jsxs("h2", { className: "center", style: { fontFamily: "var(--serif)" }, children: [e.kindName, "・", e.stageName] }), o.jsx("div", { className: "progress", style: { margin: "10px 30px" }, children: o.jsx("i", { style: { width: `${e.next ? Math.min(100, e.points / e.next * 100) : 100}%` } }) }), o.jsx("p", { className: "small muted center", children: "每天澆一次水；連續照顧長得更快。開花後會送你一張貼紙，然後種下新的一盆。" }), e.points === 0 && o.jsx("div", { className: "chips", style: { justifyContent: "center", marginBottom: 12 }, children: e.kinds.map((i) => o.jsxs("button", { className: `chip ${e.kind === i.id ? "on" : ""}`, onClick: () => oA.post("/api/life/plant/water", { kind: i.id }).then(A), children: ["種", i.name] }, i.id)) }), o.jsx("button", { className: "btn primary block", disabled: e.wateredToday, onClick: () => oA.post("/api/life/plant/water").then(A), children: e.wateredToday ? "今天澆過水了" : "澆水" })] })] }) : o.jsx("div", { className: "page no-tab" });
  }
  function hHA() {
    const [e, A] = M.useState(null), [t, i] = M.useState("30"), [n, s] = M.useState("跑步");
    return M.useEffect(() => {
      oA.get("/api/life/today").then((a) => A(a.trackers));
    }, []), o.jsxs("div", { className: "page no-tab", children: [o.jsx(ai, { title: "健身" }), o.jsxs("div", { className: "page-pad", style: { paddingTop: 14 }, children: [o.jsxs("div", { className: "card", children: [o.jsx("div", { className: "chips", style: { marginBottom: 12 }, children: ["跑步", "重訓", "瑜伽", "游泳", "散步", "跳舞"].map((a) => o.jsx("button", { className: `chip ${n === a ? "on" : ""}`, onClick: () => s(a), children: a }, a)) }), o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "分鐘" }), o.jsx("input", { className: "input", inputMode: "numeric", value: t, onChange: (a) => i(a.target.value.replace(/\D/g, "")) })] }), o.jsx("button", { className: "btn primary block", onClick: async () => A(await oA.post("/api/life/trackers", { kind: "workout", value: Number(t) || 0, note: n })), children: "記錄（TA 會誇你）" })] }), o.jsx("div", { className: "section-title", children: "最近" }), e?.workouts.map((a, r) => o.jsxs("div", { className: "mem row", children: [o.jsxs("span", { className: "grow", children: [a.note, " ", a.value, " 分鐘"] }), o.jsx("span", { className: "small muted", children: Mr(a.created_at) })] }, r))] })] });
  }
  function fHA() {
    const e = Ct(), A = Lt((B) => B.boot), [t, i] = M.useState([]), [n, s] = M.useState(""), [a, r] = M.useState(""), [g, I] = M.useState(A.characters[0]?.id ?? ""), C = () => oA.get("/api/life/vocab").then(i);
    return M.useEffect(() => {
      C();
    }, []), o.jsxs("div", { className: "page no-tab", children: [o.jsx(ai, { title: "背單詞" }), o.jsxs("div", { className: "page-pad", style: { paddingTop: 14 }, children: [o.jsx("div", { className: "card", children: o.jsxs("div", { className: "row", children: [o.jsx("input", { className: "input", value: n, onChange: (B) => s(B.target.value), placeholder: "單字" }), o.jsx("input", { className: "input", value: a, onChange: (B) => r(B.target.value), placeholder: "意思" }), o.jsx("button", { className: "btn primary", onClick: async () => {
      n.trim() && (await oA.post("/api/life/vocab", { word: n.trim(), meaning: a.trim() }), s(""), r(""), C());
    }, children: "加入" })] }) }), o.jsxs("div", { className: "card row", children: [o.jsx("span", { className: "grow", children: "讓" }), o.jsx("select", { className: "select", style: { width: 140 }, value: g, onChange: (B) => I(B.target.value), children: A.characters.map((B) => o.jsx("option", { value: B.id, children: B.name }, B.id)) }), o.jsx("button", { className: "btn primary", disabled: !t.length, onClick: async () => {
      const B = await oA.post("/api/life/vocab/quiz", { characterId: g });
      e(`/chat/${B.conversationId}`);
    }, children: "考我" })] }), o.jsxs("div", { className: "section-title", children: ["單字本 ", t.length] }), t.map((B) => o.jsxs("div", { className: "mem row", children: [o.jsxs("span", { className: "grow", children: [o.jsx("b", { children: B.word }), " ", o.jsx("span", { className: "muted", children: B.meaning })] }), o.jsx("button", { className: "icon-btn", "aria-label": "刪除", onClick: () => oA.del(`/api/life/vocab/${B.id}`).then(C), children: o.jsx(Vs, { size: 15, color: "var(--ink-3)" }) })] }, B.id))] })] });
  }
  function mHA() {
    const e = Ct(), A = Lt((C) => C.boot), [t, i] = M.useState([]), [n, s] = M.useState({ name: "", category: "上衣", color: "" }), [a, r] = M.useState(A.characters[0]?.id ?? ""), g = () => oA.get("/api/life/wardrobe").then(i);
    M.useEffect(() => {
      g();
    }, []);
    const I = ["上衣", "下身", "外套", "洋裝", "鞋子", "配件"];
    return o.jsxs("div", { className: "page no-tab", children: [o.jsx(ai, { title: "衣櫥" }), o.jsxs("div", { className: "page-pad", style: { paddingTop: 14 }, children: [o.jsxs("div", { className: "card", children: [o.jsx("div", { className: "chips", style: { marginBottom: 10 }, children: I.map((C) => o.jsx("button", { className: `chip ${n.category === C ? "on" : ""}`, onClick: () => s({ ...n, category: C }), children: C }, C)) }), o.jsxs("div", { className: "row", children: [o.jsx("input", { className: "input", value: n.color, onChange: (C) => s({ ...n, color: C.target.value }), placeholder: "顏色", style: { width: 90 } }), o.jsx("input", { className: "input", value: n.name, onChange: (C) => s({ ...n, name: C.target.value }), placeholder: "例：針織開襟衫" }), o.jsx("button", { className: "btn primary", onClick: async () => {
      n.name.trim() && (await oA.post("/api/life/wardrobe", n), s({ ...n, name: "", color: "" }), g());
    }, children: "加入" })] })] }), o.jsxs("div", { className: "card row", children: [o.jsx("span", { className: "grow", children: "讓" }), o.jsx("select", { className: "select", style: { width: 140 }, value: a, onChange: (C) => r(C.target.value), children: A.characters.map((C) => o.jsx("option", { value: C.id, children: C.name }, C.id)) }), o.jsx("button", { className: "btn primary", onClick: async () => {
      const C = await oA.post("/api/life/wardrobe/pick", { characterId: a, occasion: "今天" });
      e(`/chat/${C.conversationId}`);
    }, children: "幫我挑" })] }), I.map((C) => {
      const B = t.filter((c) => c.category === C);
      return B.length ? o.jsxs("div", { children: [o.jsx("div", { className: "section-title", children: C }), B.map((c) => o.jsxs("div", { className: "mem row", children: [o.jsxs("span", { className: "grow", children: [c.color, " ", c.name] }), o.jsx("button", { className: "icon-btn", "aria-label": "刪除", onClick: () => oA.del(`/api/life/wardrobe/${c.id}`).then(g), children: o.jsx(Vs, { size: 15, color: "var(--ink-3)" }) })] }, c.id))] }, C) : null;
    })] })] });
  }
  function q_A() {
    const e = Lt((c) => c.boot?.characters ?? NQ), [A, t] = M.useState([]), [i, n] = M.useState(""), [s, a] = M.useState(""), [r, g] = M.useState(""), I = M.useCallback(() => oA.get("/api/todos").then((c) => {
      t(c.todos), n(location.origin + c.calendarUrl);
    }), []);
    M.useEffect(() => (I(), _A.onEvent((c) => c.type === "refresh" && c.scope === "todos" && void I())), [I]);
    const C = A.filter((c) => !c.doneAt), B = A.filter((c) => c.doneAt);
    return o.jsxs("div", { className: "page no-tab", children: [o.jsx(ai, { title: "待辦", meta: "你和 TA 一起記的事" }), o.jsxs("div", { className: "page-pad", style: { paddingTop: 12 }, children: [o.jsxs("div", { className: "card", children: [o.jsx("input", { className: "input", value: s, onChange: (c) => a(c.target.value), placeholder: "要做什麼？例：第三輪選課" }), o.jsxs("div", { className: "row", style: { marginTop: 8 }, children: [o.jsx("input", { className: "input", type: "datetime-local", value: r, onChange: (c) => g(c.target.value) }), o.jsx("button", { className: "btn primary", disabled: !s.trim(), onClick: async () => {
      await oA.post("/api/todos", { title: s, due: r || void 0 }), a(""), g(""), I();
    }, children: "加入" })] }), o.jsx("p", { className: "small muted", style: { marginBottom: 0 }, children: "聊天時說「幫我記一下」，TA 也會幫你加進來。" })] }), C.length === 0 && o.jsx(so, { icon: "✅", children: "沒有待辦，今天很自由。" }), C.map((c) => o.jsx(mV, { t: c, who: e.find((E) => E.id === c.createdBy), onChange: I }, c.id)), B.length > 0 && o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "section-title", children: "已完成" }), B.slice(0, 20).map((c) => o.jsx(mV, { t: c, who: e.find((E) => E.id === c.createdBy), onChange: I }, c.id))] }), o.jsx("div", { className: "section-title", children: "同步到手機行事曆" }), o.jsxs("div", { className: "card", children: [o.jsx("p", { className: "small", style: { marginTop: 0, color: "var(--ink-2)" }, children: "把下面的網址加到行事曆的「訂閱」，待辦、叫醒電話、監督計畫都會自動出現在你的行事曆（iPhone：設定 › 行事曆 › 帳號 › 加入帳號 › 其他 › 加入已訂閱的行事曆）。" }), o.jsx("div", { className: "mono", style: { padding: 10, borderRadius: 10, background: "var(--surface-2)" }, children: i.replace(/^https?/, "webcal") }), o.jsxs("button", { className: "btn sm", style: { marginTop: 8 }, onClick: async () => {
      await navigator.clipboard?.writeText(i.replace(/^https?/, "webcal")), _A.toast({ title: "已複製", body: "貼到行事曆的訂閱網址" });
    }, children: [o.jsx(taA, { size: 14 }), " 複製訂閱網址"] })] })] })] });
  }
  function mV({ t: e, who: A, onChange: t }) {
    return o.jsxs("div", { className: "mem row", style: { opacity: e.doneAt ? 0.55 : 1 }, children: [o.jsx("button", { className: "icon-btn", "aria-label": e.doneAt ? "標為未完成" : "完成", onClick: () => oA.put(`/api/todos/${e.id}`, { done: !e.doneAt }).then(t), children: o.jsx("span", { style: { width: 20, height: 20, borderRadius: 6, border: "2px solid var(--accent)", display: "grid", placeItems: "center", background: e.doneAt ? "var(--accent)" : "transparent", color: "#fff" }, children: e.doneAt ? o.jsx(Sc, { size: 13 }) : null }) }), o.jsxs("div", { className: "grow", style: { minWidth: 0 }, children: [o.jsx("div", { style: { textDecoration: e.doneAt ? "line-through" : void 0 }, children: e.title }), o.jsxs("div", { className: "small muted", children: [e.dueAt ? new Date(e.dueAt).toLocaleString("zh-TW", { month: "numeric", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit" }) : "沒有時間", A ? `・${A.name} 幫你記的` : ""] })] }), A && o.jsx(Xi, { ch: A, size: 24 }), e.dueAt && !e.doneAt && o.jsx("a", { className: "icon-btn", "aria-label": "加入行事曆", href: `/api/todos/${e.id}/ics`, children: o.jsx($jA, { size: 17 }) }), o.jsx("button", { className: "icon-btn", "aria-label": "刪除", onClick: () => oA.del(`/api/todos/${e.id}`).then(t), children: o.jsx(Vs, { size: 15, color: "var(--ink-3)" }) })] });
  }
  function hWA() {
    const e = Ct(), [A, t] = M.useState(null), [i, n] = M.useState(false), s = Lt((g) => g.boot?.conversations), a = M.useCallback(() => {
      n(false), _A.refreshLists().catch(() => {
      }), oA.get("/api/quotes").then(t).catch(() => n(true));
    }, []);
    M.useEffect(a, [a]);
    const r = async (g) => {
      if (confirm("從摘句本拿掉這一句？")) try {
        await oA.del(`/api/quotes/${g.id}`), t((I) => I?.filter((C) => C.id !== g.id) ?? null);
      } catch (I) {
        _A.toast({ title: "沒有拿掉", body: I.message });
      }
    };
    return o.jsxs("div", { className: "page no-tab", children: [o.jsx(ai, { title: "摘句本", meta: A ? `${A.length} 句` : void 0 }), o.jsxs("div", { className: "page-pad", style: { paddingTop: 14 }, children: [i && o.jsxs("p", { className: "small muted", children: ["讀不到摘句本。", o.jsx("button", { className: "btn ghost sm", onClick: a, children: "再試一次" })] }), A && !A.length && o.jsxs("div", { className: "empty", children: [o.jsx("div", { className: "big", children: "❝" }), o.jsx("div", { children: "還沒有收藏的句子" }), o.jsx("div", { className: "small", style: { marginTop: 6 }, children: "在聊天裡把訊息往左滑，或長按選「收進摘句本」。" })] }), A && A.length > 0 && o.jsxs(o.Fragment, { children: [o.jsx("p", { className: "small muted qb-intro", children: "想留下來的話都在這裡。" }), o.jsx("ul", { className: "qb-list", children: A.map((g) => {
      const I = zYA(g.conversationId, g.messageId, g.saidAt, s);
      return o.jsxs("li", { className: "qb-item", children: [o.jsx("blockquote", { children: g.text }), o.jsxs("div", { className: "qb-foot", children: [o.jsxs("span", { className: "grow", children: [g.author === "user" ? "我" : g.authorName, "・", dWA(g.saidAt)] }), I ? o.jsx("button", { onClick: () => e(I), children: "回到那則" }) : o.jsx("span", { className: "qb-gone", children: "那段對話已經刪除" }), o.jsx("button", { className: "del", onClick: () => {
        r(g);
      }, "aria-label": "從摘句本拿掉這一句", children: "拿掉" })] })] }, g.id);
    }) })] })] })] });
  }
  return {CHA, uHA, BHA, EHA, hWA, dHA, hHA, fHA, mHA, q_A};
}
