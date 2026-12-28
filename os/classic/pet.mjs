// The shell retains the React instance, session and database.
export const inputs = "LTA M MTA To _A ai o oA";
export function create({LTA, M, MTA, To, _A, ai, o, oA}) {
function v8(e, A) {
  return e === "locked" ? A?.trim() || "還沒解鎖：到「戀人」階段就能一起養寵物" : e === "full" ? "你已經有一隻寵物了" : e === "species" ? "這種寵物現在不能選" : A?.trim() || "現在還不能領養";
}
const R8 = { unknown: "這個動作現在做不了", sick: "寵物生病了，先帶去看醫生", full: "牠已經很滿足了，等一下再來", cooldown: "剛做過，等一下再來", notSick: "寵物沒有生病，不用看醫生", noMoney: "錢包的錢不夠看醫生" };
function F8(e) {
  return e && e in R8 ? R8[e] : "這次沒有做成";
}
function yTA(e, A) {
  if (e == null || e <= A) return null;
  const t = Math.ceil((e - A) / 1e3);
  return t < 60 ? `還要 ${t} 秒` : `還要 ${Math.floor(t / 60)} 分 ${t % 60} 秒`;
}
const DTA = 3e3;
function bTA(e) {
  return e === "feed" ? "eating" : e === "play" ? "playing" : "walking";
}
function STA(e, A) {
  const i = [`pet-s-${A ?? e.state}`];
  return e.sick && i.push("pet-sick"), i.join(" ");
}
const fWA = ["cat", "dog", "rabbit", "hamster", "bird", "robot"], SV = { hunger: "飢餓", mood: "心情", energy: "精力", clean: "清潔" }, mWA = ["hunger", "mood", "energy", "clean"];
function pWA(e) {
  return e > 1 ? `💩 ×${e}` : "💩";
}
function wWA({ pet: e, animClass: A, popKey: t, onTap: i, onPoop: n }) {
  const s = A.includes("pet-s-sleeping"), a = t > 0 ? Array.from({ length: 6 }, (r, g) => {
    const I = g / 6 * Math.PI * 2, C = { "--dx": `${Math.round(Math.cos(I) * 46)}px`, "--dy": `${Math.round(Math.sin(I) * 46 - 20)}px` };
    return o.jsx("span", { className: "pet-particle", "aria-hidden": true, style: C }, `${t}-${g}`);
  }) : null;
  return o.jsxs("div", { className: "pet-stage", children: [o.jsxs("div", { className: `pet-pop-wrap ${t > 0 ? "pet-pop-anim" : ""}`, children: [o.jsxs("button", { type: "button", className: `pet-hit ${A}`, "aria-label": `${e.name}，${e.species.label}，點一下陪牠玩`, onClick: i, children: [o.jsx("span", { className: "pet-figure", children: o.jsx("span", { className: "pet-blink", children: e.species.emoji }) }), s && o.jsx("span", { className: "pet-zzz", "aria-hidden": true, children: "Z" })] }), a] }, t), e.poop > 0 && o.jsx("button", { type: "button", className: "pet-poop", "aria-label": `便便 ${e.poop} 個，點一下清潔`, onClick: n, children: pWA(e.poop) })] });
}
function yWA() {
  const [e, A] = M.useState(null), [t, i] = M.useState(null), [n, s] = M.useState(() => Date.now());
  if (M.useEffect(() => {
    const r = setInterval(() => s(Date.now()), 1e3);
    return () => clearInterval(r);
  }, []), M.useEffect(() => {
    oA.get("/api/pets").then(A).catch((r) => i(r.message));
  }, []), !e) return o.jsxs("div", { className: "page no-tab pet-page", children: [o.jsx(ai, { title: "寵物" }), o.jsx("div", { className: "page-pad", style: { paddingTop: 14 }, children: t ? o.jsxs("p", { className: "pet-err", children: ["讀不到寵物頁：", t] }) : o.jsx("p", { className: "pet-muted", children: "讀取中…" }) })] });
  const a = e.pets[0] ?? null;
  return o.jsxs("div", { className: "page no-tab pet-page", children: [o.jsx(ai, { title: "寵物" }), o.jsx("div", { className: "page-pad", style: { paddingTop: 14 }, children: a ? o.jsx(SWA, { pet: a, doctorPrice: e.doctorPrice, now: n, onChange: (r) => A({ ...e, pets: [r], canAdopt: false }) }) : e.unlock.unlocked ? o.jsx(bWA, { ov: e, onAdopted: (r) => A({ ...e, pets: [r], canAdopt: false }) }) : o.jsx(DWA, { unlock: e.unlock }) })] });
}
function DWA({ unlock: e }) {
  return o.jsxs("div", { className: "pet-card pet-lock-card", children: [o.jsx("span", { className: "pet-em", "aria-hidden": true, children: "🥚" }), o.jsx("h3", { children: "寵物還沒解鎖" }), o.jsx("p", { className: "pet-muted", children: e.hint || "和 TA 的關係到了，就能一起養寵物。" }), e.reason === "stageTooLow" && o.jsxs("p", { className: "pet-muted", children: ["需要的關係階段：第 ", e.needStage, " 階（戀人或至親）。"] })] });
}
function bWA({ ov: e, onAdopted: A }) {
  const [t, i] = M.useState(null), [n, s] = M.useState(""), [a, r] = M.useState(null), [g, I] = M.useState(false), C = new Map(e.species.map((E) => [E.id, E])), B = t ? e.names[t] ?? [] : [], c = async () => {
    if (!(!t || g)) {
      I(true), r(null);
      try {
        const E = await oA.post("/api/pets/adopt", { species: t, name: n });
        A(E);
      } catch (E) {
        const d = E instanceof To ? E.body?.reason : void 0;
        r(v8(d, E.message));
      } finally {
        I(false);
      }
    }
  };
  return o.jsx(o.Fragment, { children: o.jsxs("div", { className: "pet-card", children: [o.jsx("h3", { children: "想養哪一種？" }), o.jsx("div", { className: "pet-grid", role: "radiogroup", "aria-label": "物種", children: fWA.map((E) => {
    const d = C.get(E), f = MTA[E];
    if (!d && !f) return null;
    if (!d) return o.jsxs("button", { type: "button", className: "pet-btn locked", "aria-label": `${f.label}（鎖住：${LTA}）`, "aria-disabled": "true", disabled: true, children: [o.jsx("span", { className: "pet-em", "aria-hidden": true, children: f.emoji }), f.label, o.jsx("span", { className: "pet-sub", children: "🔒 要開世界包" })] }, E);
    const m = t === E;
    return o.jsxs("button", { type: "button", role: "radio", "aria-checked": m, className: `pet-btn ${m ? "on" : ""}`, "aria-label": d.label, onClick: () => i(E), children: [o.jsx("span", { className: "pet-em", "aria-hidden": true, children: d.emoji }), d.label] }, E);
  }) }), t && o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "pet-muted", style: { margin: "12px 0 6px" }, children: "名字（最多 5 個字，留空就隨機取一個）" }), o.jsx("input", { className: "pet-input", "aria-label": "寵物的名字", value: n, placeholder: B[0] ?? "", onChange: (E) => s(E.target.value) }), o.jsx("div", { className: "pet-grid", style: { gridTemplateColumns: "repeat(3, minmax(0, 1fr))", marginTop: 8 }, children: B.map((E) => o.jsx("button", { type: "button", className: `pet-btn ${n === E ? "on" : ""}`, "aria-label": `用名字 ${E}`, onClick: () => s(E), children: E }, E)) })] }), a && o.jsx("p", { className: "pet-err", role: "alert", children: a }), !e.canAdopt && !a && o.jsx("p", { className: "pet-muted", style: { marginTop: 10 }, children: v8("full") }), o.jsx("div", { style: { marginTop: 14 }, children: o.jsx("button", { type: "button", className: "pet-btn primary", style: { width: "100%" }, disabled: !t || !e.canAdopt || g, "aria-label": "領養", onClick: () => {
    c();
  }, children: g ? "領養中…" : "領養" }) })] }) });
}
function SWA({ pet: e, doctorPrice: A, now: t, onChange: i }) {
  const [n, s] = M.useState(false), [a, r] = M.useState(null), [g, I] = M.useState(0), [C, B] = M.useState(null), [c, E] = M.useState(false), [d, f] = M.useState(e.name);
  M.useEffect(() => {
    if (!C) return;
    const R = setTimeout(() => B(null), Math.max(0, C.until - Date.now()));
    return () => clearTimeout(R);
  }, [C]);
  const m = async (R) => {
    if (!n) {
      s(true), r(null);
      try {
        const Y = await oA.post(`/api/pets/${e.id}/care`, { action: R });
        i(Y.pet), R === "doctor" ? r(Y.ok ? `看好了，花了 ${Y.cost ?? A} 元` : F8(Y.reason)) : Y.ok ? (B({ state: bTA(R), until: Date.now() + DTA }), r(Y.leveledUp ? "牠升級了！" : null)) : r(F8(Y.reason));
      } catch (Y) {
        r(Y.message);
      } finally {
        s(false);
      }
    }
  }, p = () => {
    I((R) => R + 1), m("play");
  }, y = async () => {
    const R = d.trim();
    if (E(false), !(!R || R === e.name)) try {
      i(await oA.post(`/api/pets/${e.id}/name`, { name: R }));
    } catch (Y) {
      _A.toast({ title: "名字沒有改成", body: Y.message });
    }
  }, S = STA(e.anim, C?.state ?? null), b = (R) => yTA(e.cooldownUntil[R], t), L = (R, Y, O) => {
    const P = b(R);
    return o.jsxs("button", { type: "button", className: "pet-btn", disabled: n || !!P, "aria-label": P ? `${Y}，${P}` : Y, onClick: () => {
      m(R);
    }, children: [o.jsx("span", { className: "pet-em", "aria-hidden": true, children: R === "feed" ? "🍚" : R === "play" ? "🧶" : "🫧" }), Y, o.jsx("span", { className: "pet-sub", children: P ?? O })] });
  }, x = e.level, J = (R) => `${Math.max(0, Math.min(100, R))}%`;
  return o.jsxs(o.Fragment, { children: [o.jsxs("div", { className: "pet-card", children: [o.jsx(wWA, { pet: e, animClass: S, popKey: g, onTap: p, onPoop: () => {
    m("wash");
  } }), c ? o.jsxs("div", { style: { display: "flex", gap: 8, justifyContent: "center", marginTop: 6 }, children: [o.jsx("input", { className: "pet-input", style: { maxWidth: 180 }, "aria-label": "新的名字", value: d, onChange: (R) => f(R.target.value) }), o.jsx("button", { type: "button", className: "pet-btn primary", "aria-label": "存名字", onClick: () => {
    y();
  }, children: "存" })] }) : o.jsxs(o.Fragment, { children: [o.jsx("h2", { className: "pet-name", children: e.name }), o.jsxs("p", { className: "pet-sub", children: [e.species.label, e.ownerKind === "character" && e.ownerName ? `・${e.ownerName} 的寵物` : ""] }), o.jsx("div", { style: { display: "flex", justifyContent: "center", marginTop: 6 }, children: o.jsx("button", { type: "button", className: "pet-btn", "aria-label": `改名，目前叫 ${e.name}`, onClick: () => {
    f(e.name), E(true);
  }, children: "改名" }) })] }), e.sick && o.jsx("p", { className: "pet-err", role: "status", style: { textAlign: "center" }, children: "牠生病了，要帶去看醫生才會好。" }), a && o.jsx("p", { className: "pet-muted", role: "status", style: { textAlign: "center", marginTop: 8 }, children: a })] }), o.jsxs("div", { className: "pet-card", children: [o.jsxs("h3", { children: ["Lv ", x.level, "・經驗 ", x.into, "/", x.need] }), o.jsx("div", { className: "track", role: "img", "aria-label": `等級 ${x.level}，經驗 ${x.into} 之 ${x.need}`, style: { height: 10, borderRadius: 6, background: "var(--surface-2)", overflow: "hidden", border: "1px solid var(--line)" }, children: o.jsx("i", { style: { display: "block", height: "100%", width: J(x.into / Math.max(1, x.need) * 100), background: "var(--accent)" } }) })] }), o.jsxs("div", { className: "pet-card", children: [o.jsx("h3", { children: "狀態" }), mWA.map((R) => o.jsxs("div", { className: "pet-bar", role: "img", "aria-label": `${SV[R]}：${e.stateWords[R]}`, children: [o.jsx("span", { children: SV[R] }), o.jsx("span", { className: "track", "aria-hidden": true, children: o.jsx("i", { style: { width: J(e.stats[R]) } }) }), o.jsx("span", { className: "word", "aria-hidden": true, children: e.stateWords[R] })] }, R)), o.jsxs("div", { className: "pet-bar", role: "img", "aria-label": `和你的親近度 ${Math.round(e.affinityUser)}`, children: [o.jsx("span", { children: "和你" }), o.jsx("span", { className: "track", "aria-hidden": true, children: o.jsx("i", { style: { width: J(e.affinityUser) } }) }), o.jsx("span", { className: "word", "aria-hidden": true, children: "親近" })] }), o.jsxs("div", { className: "pet-bar", role: "img", "aria-label": `和 TA 的親近度 ${Math.round(e.affinityTa)}`, children: [o.jsx("span", { children: "和 TA" }), o.jsx("span", { className: "track", "aria-hidden": true, children: o.jsx("i", { style: { width: J(e.affinityTa) } }) }), o.jsx("span", { className: "word", "aria-hidden": true, children: "親近" })] })] }), o.jsxs("div", { className: "pet-card", children: [o.jsx("h3", { children: "照顧" }), o.jsxs("div", { className: "pet-actions", style: { gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }, children: [L("feed", "餵", "＋飽"), L("play", "玩", "＋心情"), L("wash", "洗", "＋清潔")] }), e.sick && o.jsx("div", { className: "pet-actions", style: { gridTemplateColumns: "1fr" }, children: o.jsxs("button", { type: "button", className: "pet-btn primary", disabled: n, "aria-label": `看醫生，${A} 元`, onClick: () => {
    m("doctor");
  }, children: ["🩺 看醫生（", A, " 元）"] }) })] })] });
}
return { yWA };
}
