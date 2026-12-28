// Loaded only when this classic screen is requested. The parent owns
// the existing React instance, local database, and signed-in session.
export const inputs = "$JA A1A AoA B8 BM BOA Bp C8 Ci Ct DV Db Eu FHA FWA Ft GY Hi HsA I8 JHA Jn KaA LHA LaA Lb Lt M Mb Mr NJA NQ Ol Ot PjA RHA RWA Rb Sl Sr THA TaA Tl UHA Ut VY VjA Vs Xi YJA Yl ZI Zo _A _oA aQ aR aaA ai bb c1A cT caA df eWA fM fT faA foA fs g1A gJA gM gOA gg go hM iT iy ks lQ lT mJA naA o oA pHA poA pr qjA r8 rOA rT rV rn roA s1A s8 sT t1A t8 tT uD uJA uT up vHA vQ vWA wJA wb wh woA yHA yV yb yh ywTestProvider zx";
export function create({$JA, A1A, AoA, B8, BM, BOA, Bp, C8, Ci, Ct, DV, Db, Eu, FHA, FWA, Ft, GY, Hi, HsA, I8, JHA, Jn, KaA, LHA, LaA, Lb, Lt, M, Mb, Mr, NJA, NQ, Ol, Ot, PjA, RHA, RWA, Rb, Sl, Sr, THA, TaA, Tl, UHA, Ut, VY, VjA, Vs, Xi, YJA, Yl, ZI, Zo, _A, _oA, aQ, aR, aaA, ai, bb, c1A, cT, caA, df, eWA, fM, fT, faA, foA, fs, g1A, gJA, gM, gOA, gg, go, hM, iT, iy, ks, lQ, lT, mJA, naA, o, oA, pHA, poA, pr, qjA, r8, rOA, rT, rV, rn, roA, s1A, s8, sT, t1A, t8, tT, uD, uJA, uT, up, vHA, vQ, vWA, wJA, wb, wh, woA, yHA, yV, yb, yh, ywTestProvider, zx}) {
  function xjA(e) {
    try {
      localStorage.setItem(HsA, e);
    } catch {
    }
    document.documentElement.dataset.fx = e;
  }
  function n1A(e, A) {
    const t = Number.isFinite(A) && A > 0 ? A : 1;
    return Number.isFinite(A) ? e === "low" ? 0.75 : Math.min(e === "high" ? 2 : 1.5, t) : 1;
  }
  class l1A {
    kind = "scene";
    rev = 0;
    subs = new hM();
    canvas;
    fill;
    constructor(A, t = "#000000") {
      this.canvas = A, this.fill = t;
    }
    bump() {
      this.rev++, this.subs.emit();
    }
    getFrame() {
      const A = this.canvas;
      return !A.isConnected || A.width === 0 || A.height === 0 ? null : { kind: "scene", layers: [{ source: A, bounds: df(A), pixelWidth: A.width, pixelHeight: A.height }], fill: this.fill, revision: this.rev };
    }
    subscribe(A) {
      return this.subs.add(A);
    }
    ready() {
      return this.canvas.isConnected && this.canvas.width > 0 && this.canvas.height > 0;
    }
    tainted() {
      return false;
    }
    dispose() {
      this.subs.clear();
    }
  }
  class I1A {
    kind = "wallpaper";
    rev = 0;
    subs = new hM();
    readable = null;
    onLoad = () => {
      this.readable = g1A(this.img), this.rev++, this.subs.emit();
    };
    img;
    container;
    fill;
    constructor(A, t, i = "#000000") {
      this.img = A, this.container = t, this.fill = i, A.addEventListener("load", this.onLoad), A.complete && A.naturalWidth > 0 && this.onLoad();
    }
    getFrame() {
      const { img: A } = this;
      if (!A.isConnected || !A.complete || !(A.naturalWidth > 0)) return null;
      const t = A1A(df(this.container), A.naturalWidth, A.naturalHeight);
      return { kind: "wallpaper", layers: [{ source: A, bounds: t, pixelWidth: A.naturalWidth, pixelHeight: A.naturalHeight }], fill: this.fill, revision: this.rev };
    }
    subscribe(A) {
      return this.subs.add(A);
    }
    ready() {
      return this.img.isConnected && this.img.complete && this.img.naturalWidth > 0;
    }
    tainted() {
      return this.readable === false;
    }
    dispose() {
      this.img.removeEventListener("load", this.onLoad), this.subs.clear();
    }
  }
  class C1A {
    kind = "backdrop";
    subs = new hM();
    off;
    base = null;
    baseAt = -1 / 0;
    baseKey = "";
    baseRev = 0;
    constructor() {
      this.off = Sl.subscribe(() => this.subs.emit());
    }
    paintBase(A, t) {
      const i = df(t);
      if (i.width <= 0 || i.height <= 0) return null;
      const n = this.base ?? document.createElement("canvas");
      this.base = n;
      const s = Math.max(1, Math.round(i.width * iy)), a = Math.max(1, Math.round(i.height * iy));
      n.width !== s && (n.width = s), n.height !== a && (n.height = a);
      const r = n.getContext("2d");
      if (!r) return null;
      r.setTransform(1, 0, 0, 1, 0, 0);
      const g = getComputedStyle(A);
      r.fillStyle = g.backgroundColor && g.backgroundColor !== "rgba(0, 0, 0, 0)" ? g.backgroundColor : getComputedStyle(document.body).backgroundColor || "#000", r.fillRect(0, 0, s, a), r.setTransform(iy, 0, 0, iy, 0, 0), B8(r, C8(g.backgroundImage), 0, 0, i.width, i.height);
      for (const I of t.querySelectorAll(".aur, .glow")) {
        const C = df(I), B = getComputedStyle(I);
        r.save(), r.globalAlpha = Number(B.opacity) || 1, B8(r, C8(B.backgroundImage), C.left - i.left, C.top - i.top, C.width, C.height), r.restore();
      }
      return this.baseRev++, n;
    }
    getFrame() {
      const { canvas: A, revision: t } = Sl.get();
      if (!A || !A.isConnected) return null;
      const i = A.parentElement, n = A.closest(".app");
      if (!i || !n) return null;
      const s = df(A), a = performance.now(), r = `${document.documentElement.dataset.ui}|${Math.round(s.width)}x${Math.round(s.height)}`;
      if ((!this.base || r !== this.baseKey || a - this.baseAt > c1A) && (this.paintBase(n, i), this.baseKey = r, this.baseAt = a), !this.base) return null;
      const g = [{ source: this.base, bounds: s, pixelWidth: this.base.width, pixelHeight: this.base.height }];
      A.width > 0 && A.height > 0 && g.push({ source: A, bounds: s, pixelWidth: A.width, pixelHeight: A.height });
      const I = getComputedStyle(document.body).backgroundColor || "#000";
      return { kind: "backdrop", layers: g, fill: I, revision: t * 4096 + this.baseRev };
    }
    subscribe(A) {
      return this.subs.add(A);
    }
    ready() {
      const A = Sl.get().canvas;
      return !!A && A.isConnected && !!A.closest(".app");
    }
    tainted() {
      return false;
    }
    dispose() {
      this.off(), this.subs.clear(), this.base = null;
    }
  }
  function lOA(e) {
    const A = wb[e], t = A.dark ? { "color.glassTint": A.color, "glass.tintOpacity": 0.32 } : { "color.glassTint": "#ffffff", "glass.tintOpacity": 0.24, "glass.shadow": 0.08 };
    return { id: `ui:${e}`, source: "ui-style", tokens: { ...t, ...gOA[e] } };
  }
  function IOA(e) {
    return { id: "player", source: "player", tokens: e.tokens, materials: e.materials };
  }
  function EOA(e, A) {
    const t = `${e}|${JSON.stringify(A)}`, i = wh.get(t);
    if (i) return i;
    const n = BOA.compile(rOA, [lOA(e), IOA(A)]), s = n.snapshot, a = { ui: e, draft: A, snapshot: s, material: s?.materials["glass.card"] ?? null, errors: n.ok ? [] : n.errors };
    return wh.set(t, a), wh.size > 64 && wh.delete(wh.keys().next().value), a;
  }
  function goA() {
    const e = Eu(roA("data-ui")), A = M.useSyncExternalStore(ZI.subscribe, ZI.draft, ZI.draft);
    return EOA(e, A);
  }
  function oV() {
    const {id:e}=Zo(), A=Ct(), t=Lt(g=>g.boot?.characters??NQ);
    const i=e && t.some(g=>g.id===e) ? e : t.find(g=>g.pinned)?.id ?? t[0]?.id;
    const [value,s]=M.useState(null), [error,setError]=M.useState("");
    const n=value?.character?.id===i ? value : null;
    const refresh=M.useRef(null), pokeTimer=M.useRef(0);
    M.useEffect(()=>{
      let active=true, busy=false;
      setError("");
      async function read() {
        if (!active || !i || busy || document.hidden) return;
        busy=true;
        try {
          const data=await oA.get(`/api/widget/${encodeURIComponent(i)}`);
          if (active) {
            s(data);
            setError(data ? "" : "這位角色已不存在");
          }
        } catch { if (active) setError("目前無法更新，請再試一次"); }
        finally {busy=false;}
      }
      refresh.current=read;
      read();
      const timer=setInterval(read,60000);
      document.addEventListener("visibilitychange",read);
      const unsub=_A.onEvent(ev=>{if ((ev.type==="schedule" && ev.characterId===i) || (ev.type==="refresh" && ev.scope==="all")) read();});
      return ()=>{
        active=false;
        refresh.current=null;
        clearInterval(timer);
        clearTimeout(pokeTimer.current);
        unsub();
        document.removeEventListener("visibilitychange",read);
      };
    },[i]);
    async function reply() {
      const current=refresh.current;
      try {
        const id=n.conversationId || (await oA.get(`/api/characters/${encodeURIComponent(i)}/home?view=conversation`)).conversationId;
        if (id && current && current===refresh.current) A(`/chat/${encodeURIComponent(id)}`);
      } catch { if (current===refresh.current) setError("對話開啟失敗，請再試一次"); }
    }
    const r = t.find((g) => g.id === i);
    return o.jsxs("div", { className: "page no-tab", children: [o.jsx(ai, { title: "桌面小組件" }), error && o.jsx("button",{className:"btn sm",onClick:()=>refresh.current?.(),children:error+" · 重試"}), !i && o.jsx("p",{className:"page-pad",children:"先加入想互動的角色"}), i && !n && !error && o.jsx("p",{role:"status",children:"正在讀取…"}), n && r && o.jsxs("div", { className: "widget", children: [o.jsxs("div", { className: "row", children: [o.jsx(Xi, { ch: r, size: 52 }), o.jsxs("div", { className: "grow", children: [o.jsx("div", { style: { fontWeight: 700, fontSize: 18 }, children: r.name }), o.jsx("div", { className: "now", children: n.activity ? `${n.activity.time} ${n.activity.activity}` : n.scheduleLocked ? "目前無法查看行程" : "今天還沒有行程" })] })] }), o.jsx("div", { style: { marginTop: 14, padding: "10px 12px", borderRadius: 14, background: "rgba(255,255,255,0.18)" }, children: n.lastMessage ? o.jsxs(o.Fragment, { children: [o.jsx("div", { children: n.lastMessage.content }), o.jsx("div", { className: "small", style: { opacity: 0.75, marginTop: 2 }, children: Mr(n.lastMessage.createdAt) })] }) : "還沒有訊息" }), o.jsxs("div", { className: "row", style: { marginTop: 14 }, children: [o.jsxs("button", { className: "btn sm grow", style: { background: "rgba(255,255,255,0.22)", color: "#fff", border: 0 }, onClick: async () => {
      const current=refresh.current;
      try {
        await oA.post(`/api/characters/${encodeURIComponent(r.id)}/poke`);
        if (current===refresh.current) {
          _A.toast({title:r.name,body:"戳到了！看看 TA 怎麼回"});
          clearTimeout(pokeTimer.current);
          pokeTimer.current=setTimeout(current,3000);
        }
      } catch { if (current===refresh.current) setError("目前聯絡不到這位角色"); }
    }, children: [o.jsx(Bp, { size: 15 }), " 戳一戳"] }), o.jsxs("button", { className: "btn sm grow", style: { background: "#fff", color: "#c46a5a", border: 0 }, onClick: reply, children: [o.jsx(Sr, { size: 15 }), " 回覆"] })] })] }), o.jsxs("div", { className: "page-pad", children: [o.jsx("div", { className: "section-title", children: "要顯示誰" }), o.jsx("div", { className: "chips", children: t.map((g) => o.jsx("button", { className: `chip ${g.id === i ? "on" : ""}`, onClick: () => A(`/widget/${g.id}`, { replace: true }), children: g.name }, g.id)) }), o.jsxs("div", { className: "card", style: { marginTop: 18 }, children: [o.jsx("h3", { children: "放到手機主畫面" }), o.jsxs("p", { className: "small muted", style: { margin: 0, lineHeight: 1.8 }, children: ["iPhone：Safari 分享 › 加入主畫面。", o.jsx("br", {}), "Android：Chrome 選單 › 加到主畫面，或長按 App 圖示選「TA 的近況」捷徑。", o.jsx("br", {}), "網頁 App 目前無法放系統原生的小組件；之後包成 App 版會補上。"] })] })] })] });
  }
  function wHA() {
    const [e, A] = M.useState(false), [t, i] = M.useState(""), [n, s] = M.useState(false), [a, r] = M.useState(""), g = pHA(), I = async () => {
      if (!n) {
        s(true), r("");
        try {
          const C = () => {
            try {
              localStorage.removeItem("yuwen.onboarding.resume");
            } catch {
            }
          };
          if (g?.reset) C(), await g.reset();
          else {
            await oA.del(`/api/data?confirm=${encodeURIComponent(yh)}`), C(), location.reload();
            return;
          }
        } catch (C) {
          r(C.message || "清除失敗，請再試一次");
        }
        s(false);
      }
    };
    return o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "section-title", children: "危險區" }), o.jsxs("div", { className: "dz", children: [o.jsxs("h3", { children: [o.jsx(faA, { size: 16, "aria-hidden": "true" }), " 清除全部資料"] }), o.jsxs("p", { children: ["所有角色、聊天記錄、回憶、日記、設定", g ? "" : "與 AI 金鑰", "都會刪掉，回到剛安裝的樣子，", o.jsx("b", { children: "無法復原" }), "。 建議先用上面的「", g ? "備份到檔案" : "匯出我的資料", "」留一份。"] }), g ? o.jsx("button", { className: "btn dz-go", onClick: I, disabled: n, children: n ? "清除中…" : "清除這個瀏覽器裡的全部資料" }) : e ? o.jsxs(o.Fragment, { children: [o.jsxs("label", { className: "field", children: [o.jsxs("span", { children: ["請輸入「", yh, "」確認"] }), o.jsxs("span", { className: "dz-confirm", children: [o.jsx("input", { className: "input", value: t, onChange: (C) => i(C.target.value), placeholder: yh, autoComplete: "off", "aria-label": `輸入「${yh}」確認` }), o.jsx("button", { className: "btn dz-go", onClick: I, disabled: n || t.trim() !== yh, children: n ? "清除中…" : "永久清除" })] })] }), o.jsx("button", { className: "btn ghost sm", onClick: () => {
      A(false), i("");
    }, children: "取消" })] }) : o.jsx("button", { className: "btn dz-open", onClick: () => A(true), children: "我要清除全部資料" }), a && o.jsx("div", { className: "ve-err", children: a })] })] });
  }
  function DHA(e) {
    const A = Math.floor((Date.now() - e) / yHA);
    return A <= 0 ? "今天更新" : `${A} 天前更新`;
  }
  function bHA() {
    const [e, A] = M.useState(null), [t, i] = M.useState(null), n = M.useCallback(() => {
      oA.get("/api/facts").then((r) => A(Array.isArray(r) ? r : [])).catch(() => A(null));
    }, []);
    if (M.useEffect(() => (n(), _A.onEvent((r) => {
      r.type === "refresh" && r.scope === "all" && n();
    })), [n]), !e) return null;
    const s = t ? e.find((r) => r.slot === t) : void 0, a = e.length;
    return o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "section-title", children: "TA 們知道的近況" }), o.jsxs("p", { className: "facts-lead", children: ["儲存的近況會提供給所有 TA。聊天整理出的建議，等你確認儲存後才會生效。", a === 0 && "目前還沒有記下任何近況，可以先自己填。"] }), o.jsx("div", { className: "list", children: foA.map((r) => {
      const g = e.find((I) => I.slot === r.slot);
      return o.jsx(Ut, { icon: r.icon, color: r.color, title: r.label, desc: g ? o.jsxs("span", { className: "facts-value", children: [o.jsx("span", { className: g.expired ? "facts-old" : "", children: g.value || "尚未設定" }), o.jsx("span", { className: "facts-meta", children: g.suggestion ? "待確認" : g.expired ? o.jsx("span", { className: "facts-tag", children: "已過期" }) : DHA(g.updatedAt) })] }) : "還不知道", right: o.jsx(Ft, { size: 18, className: "chev", "aria-hidden": true }), onClick: () => i(r.slot) }, r.slot);
    }) }), o.jsx(SHA, { slot: t, fact: s, onClose: () => i(null), onSaved: (r) => {
      A(r), i(null);
    } }, t ?? "none")] });
  }
  function SHA({ slot: e, fact: A, onClose: t, onSaved: i }) {
    const n = foA.find((E) => E.slot === e), [s, a] = M.useState(A?.value ?? ""), [r, g] = M.useState(false), [I, C] = M.useState(""), B = async () => {
      if (!e || r) return;
      const E = s.trim();
      if (!E) {
        C("請先填內容；想清掉這一格請按「刪除」。");
        return;
      }
      g(true), C("");
      try {
        i(await oA.put(`/api/facts/${e}`, { value: E }));
      } catch (d) {
        C(d.message || "沒有存成功，請再試一次"), g(false);
      }
    }, c = async () => {
      if (!(!e || r || !A) && confirm(`要刪掉「${n?.label}：${A.value}」嗎？TA 們之後不會再把它當成你的現況。`)) {
        g(true), C("");
        try {
          i(await oA.del(`/api/facts/${e}`));
        } catch (E) {
          C(E.message || "沒有刪成功，請再試一次"), g(false);
        }
      }
    };
    const dismiss = async () => {
      g(true);
      try {
        i(await oA.del(`/api/facts/${e}?suggestion=1`));
      } catch {
        C("無法略過建議，請重試。");
        g(false);
      }
    };
    const suggestion = A?.suggestion && o.jsxs("div", { className: "facts-history", children: [
      o.jsx("div", { className: "small muted", children: "聊天整理 · 待確認" }),
      o.jsx("p", { children: A.suggestion }),
      o.jsxs("div", { className: "facts-actions", children: [
        o.jsx("button", { className: "btn ghost", disabled: r, onClick: dismiss, children: "略過建議" }),
        o.jsx("button", { className: "btn", disabled: r, onClick: () => a(A.suggestion), children: "填入建議" })
      ] })
    ] });
    return o.jsxs(Ot, { open: !!e, onClose: t, title: n?.label, children: [suggestion, o.jsxs("label", { className: "field", children: [o.jsxs("span", { children: ["現在的狀況", o.jsx("em", { children: "一句話就好" })] }), o.jsx("input", { className: "input", value: s, maxLength: 60, placeholder: n?.example, onChange: (E) => a(E.target.value), onKeyDown: (E) => E.key === "Enter" && void B(), autoFocus: true })] }), A?.expired && o.jsx("p", { className: "facts-note", children: "這一格很久沒更新了，目前不會告訴 TA 們。按「儲存」就會重新生效。" }), A && A.history.length > 0 && o.jsxs("div", { className: "facts-history", children: [o.jsx("div", { className: "small muted", children: "之前是" }), o.jsx("ul", { children: A.history.map((E, d) => o.jsx("li", { children: E.value }, `${E.at}-${d}`)) })] }), I && o.jsx("p", { className: "facts-err", role: "alert", children: I }), o.jsxs("div", { className: "facts-actions", children: [A?.value && o.jsx("button", { className: "btn ghost danger", disabled: r, onClick: () => {
      c();
    }, children: "刪除" }), o.jsx("button", { className: "btn primary", disabled: r, onClick: () => {
      B();
    }, children: r ? "儲存中…" : "儲存" })] })] });
  }
  function MHA(e) {
    return e === "wallpaper" ? "桌布取樣" : e === "scene" ? "場景取樣" : "背景取樣";
  }
  function _a(e, A, t) {
    const i = e === "webgl" && t ? MHA(t) : e === "solid" ? "純色降級" : "毛玻璃降級";
    return { backend: e, reason: A, label: i, detail: LHA[A] };
  }
  function NHA(e) {
    return e.reducedTransparency ? _a("solid", "reduced-transparency", null) : e.requested === "solid" ? _a("solid", "requested", null) : e.requested === "css" ? _a("css", "requested", null) : e.requested === "svg" || e.requested === "native" ? _a("css", "unsupported-backend", null) : e.reducedMotion ? _a("css", "reduced-motion", null) : e.lite ? _a("css", "lite", null) : e.contextLost ? _a("solid", "context-lost", null) : e.webgl ? e.shaderFailed ? _a("css", "shader", null) : e.sceneKind ? e.tainted ? _a("css", "tainted", null) : e.overLimit ? _a("css", "over-limit", null) : _a("webgl", "ok", e.sceneKind) : _a("css", "no-source", null) : _a("css", "no-webgl", null);
  }
  let Dh = null;
  function xHA() {
    if (Dh !== null) return Dh;
    try {
      const A = document.createElement("canvas").getContext("webgl");
      Dh = !!A, A?.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      Dh = false;
    }
    return Dh;
  }
  class GHA {
    gl = null;
    program = null;
    shaders = [];
    buffer = null;
    texture = null;
    loc = {};
    texW = 0;
    texH = 0;
    crop = document.createElement("canvas");
    lost = false;
    disposed = false;
    onLost = (A) => {
      A.preventDefault(), this.lost = true, this.forget(), this.onState("lost");
    };
    onRestored = () => {
      this.lost = false;
      const A = this.init();
      this.onState(A === "ok" ? "restored" : "failed");
    };
    canvas;
    onState;
    constructor(A, t) {
      this.canvas = A, this.onState = t, A.addEventListener("webglcontextlost", this.onLost), A.addEventListener("webglcontextrestored", this.onRestored);
    }
    get isLost() {
      return this.lost;
    }
    init() {
      const A = this.gl ?? this.canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: false });
      if (!A) return "no-webgl";
      this.gl = A;
      const t = (r, g) => {
        const I = A.createShader(r);
        return I ? (A.shaderSource(I, g), A.compileShader(I), !A.getShaderParameter(I, A.COMPILE_STATUS) && !A.isContextLost() ? (A.deleteShader(I), null) : (this.shaders.push(I), I)) : null;
      }, i = t(A.VERTEX_SHADER, vHA), n = t(A.FRAGMENT_SHADER, RHA);
      if (!i || !n) return this.forget(true), "shader";
      const s = A.createProgram();
      if (!s) return "shader";
      if (A.attachShader(s, i), A.attachShader(s, n), A.linkProgram(s), !A.getProgramParameter(s, A.LINK_STATUS) && !A.isContextLost()) return A.deleteProgram(s), this.forget(true), "shader";
      this.program = s, A.useProgram(s);
      for (const r of FHA) this.loc[r] = A.getUniformLocation(s, r);
      this.buffer = A.createBuffer(), A.bindBuffer(A.ARRAY_BUFFER, this.buffer), A.bufferData(A.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), A.STATIC_DRAW);
      const a = A.getAttribLocation(s, "aPos");
      return A.enableVertexAttribArray(a), A.vertexAttribPointer(a, 2, A.FLOAT, false, 0, 0), this.texture = A.createTexture(), A.activeTexture(A.TEXTURE0), A.bindTexture(A.TEXTURE_2D, this.texture), A.texParameteri(A.TEXTURE_2D, A.TEXTURE_MIN_FILTER, A.LINEAR), A.texParameteri(A.TEXTURE_2D, A.TEXTURE_MAG_FILTER, A.LINEAR), A.texParameteri(A.TEXTURE_2D, A.TEXTURE_WRAP_S, A.CLAMP_TO_EDGE), A.texParameteri(A.TEXTURE_2D, A.TEXTURE_WRAP_T, A.CLAMP_TO_EDGE), A.pixelStorei(A.UNPACK_FLIP_Y_WEBGL, true), A.pixelStorei(A.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true), A.uniform1i(this.loc.uScene ?? null, 0), this.texW = this.texH = 0, "ok";
    }
    forget(A = false) {
      const t = this.gl;
      if (t && A && !t.isContextLost()) {
        this.texture && t.deleteTexture(this.texture), this.buffer && t.deleteBuffer(this.buffer), this.program && t.deleteProgram(this.program);
        for (const i of this.shaders) t.deleteShader(i);
      }
      this.texture = this.buffer = this.program = null, this.shaders = [], this.loc = {}, this.texW = this.texH = 0;
    }
    draw(A, t, i, n) {
      const s = this.gl;
      if (this.disposed || this.lost || !s || !this.program || !this.texture) return this.lost ? "lost" : "error";
      if (s.isContextLost()) return "lost";
      if (t.width <= 0 || t.height <= 0) return "empty";
      const a = t1A(i), r = I8(t.width + a * 2, t.height + a * 2, n), g = I8(t.width, t.height, n), I = this.crop;
      I.width !== r.w && (I.width = r.w), I.height !== r.h && (I.height = r.h);
      const C = I.getContext("2d");
      if (!C) return "error";
      C.setTransform(1, 0, 0, 1, 0, 0), C.globalAlpha = 1, C.fillStyle = A.fill, C.fillRect(0, 0, r.w, r.h);
      try {
        for (const y of A.layers) {
          if (!(y.bounds.width > 0 && y.bounds.height > 0)) continue;
          const S = $JA(t, a, y);
          S.sw > 0 && S.sh > 0 && C.drawImage(y.source, S.sx, S.sy, S.sw, S.sh, 0, 0, r.w, r.h);
        }
      } catch {
        return "error";
      }
      s.bindTexture(s.TEXTURE_2D, this.texture);
      try {
        r.w !== this.texW || r.h !== this.texH ? (s.texImage2D(s.TEXTURE_2D, 0, s.RGBA, s.RGBA, s.UNSIGNED_BYTE, I), this.texW = r.w, this.texH = r.h) : s.texSubImage2D(s.TEXTURE_2D, 0, 0, 0, s.RGBA, s.UNSIGNED_BYTE, I);
      } catch (y) {
        return y?.name === "SecurityError" ? "tainted" : "error";
      }
      this.canvas.width !== g.w && (this.canvas.width = g.w), this.canvas.height !== g.h && (this.canvas.height = g.h), s.viewport(0, 0, g.w, g.h), s.useProgram(this.program);
      const B = this.loc, c = n, E = Math.min(t.width, t.height) / 2, d = i.radius.map((y) => Math.min(y, E) * c), [f, m, p] = woA(i.tint);
      return s.uniform2f(B.uCard ?? null, t.width * c, t.height * c), s.uniform1f(B.uPad ?? null, a * c), s.uniform4f(B.uRadius ?? null, d[0], d[1], d[2], d[3]), s.uniform1f(B.uBevel ?? null, i.bevelPx), s.uniform1f(B.uDistortion ?? null, i.distortionPx * s1A(i.ior, i.thicknessPx) * c), s.uniform1f(B.uMaxDisp ?? null, i.maxDisplacementPx * c), s.uniform1f(B.uDispersion ?? null, i.dispersionPx), s.uniform1f(B.uBlur ?? null, i.blurPx), s.uniform1f(B.uScale ?? null, c), s.uniform3f(B.uTint ?? null, f, m, p), s.uniform1f(B.uTintOpacity ?? null, i.tintOpacity), s.uniform1f(B.uSaturation ?? null, i.saturation), s.uniform1f(B.uEdge ?? null, i.edgeStrength), s.uniform1f(B.uEdgeWidth ?? null, i.edgeWidthPx), s.uniform1f(B.uLightAngle ?? null, -i.lightAngleRad), s.uniform1f(B.uHighlight ?? null, i.highlightStrength), s.uniform1f(B.uShadow ?? null, i.shadowOpacity), s.clearColor(0, 0, 0, 0), s.clear(s.COLOR_BUFFER_BIT), s.drawArrays(s.TRIANGLE_STRIP, 0, 4), "ok";
    }
    dispose() {
      if (!this.disposed) {
        this.disposed = true, this.canvas.removeEventListener("webglcontextlost", this.onLost), this.canvas.removeEventListener("webglcontextrestored", this.onRestored), this.forget(true);
        try {
          this.gl?.getExtension("WEBGL_lose_context")?.loseContext();
        } catch {
        }
        this.gl = null, this.crop.width = this.crop.height = 0;
      }
    }
  }
  let sR = 0;
  function jHA(e, A) {
    const [t, i, n] = woA(e.tint).map((g) => Math.round(g * 255)), s = e.radius.map((g) => `${g}px`).join(" ");
    if (A === "solid") return { background: `rgba(${t}, ${i}, ${n}, 0.94)`, borderRadius: s, boxShadow: "inset 0 0 0 1px rgba(127, 127, 127, 0.35)" };
    const r = `blur(${Math.min(32, Math.max(8, e.blurPx * 4))}px) saturate(${Math.round(e.saturation * 100)}%)`;
    return { background: `rgba(${t}, ${i}, ${n}, ${Math.min(1, e.tintOpacity + 0.12).toFixed(2)})`, backdropFilter: r, WebkitBackdropFilter: r, borderRadius: s, boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.28)" };
  }
  function yoA({ material: e, provider: A, env: t, mode: i, matchHostRadius: n, chip: s = "tl", onStatus: a }) {
    const r = M.useRef(null), [g, I] = M.useState(false), [C, B] = M.useState(false), [c, E] = M.useState(false), [d, f] = M.useState(false), [m, p] = M.useState(false), [y, S] = M.useState(false), [b, L] = M.useState(null), x = M.useMemo(() => e && b ? { ...e, radius: b } : e, [e, b]), J = M.useRef(x);
    J.current = x, M.useEffect(() => {
      if (I(false), S(false), !A) {
        p(false);
        return;
      }
      const z = () => {
        p(A.ready()), A.tainted() && I(true);
      };
      return z(), A.subscribe(z);
    }, [A]);
    const R = NHA({ requested: i ?? x?.mode ?? "auto", webgl: xHA() && !d, sceneKind: A && m ? A.kind : null, tainted: g, contextLost: C, shaderFailed: c, reducedMotion: t.reducedMotion, lite: t.lite, reducedTransparency: t.reducedTransparency, overLimit: y }), Y = !!x && (R.backend === "webgl" || R.reason === "context-lost"), O = M.useRef(a);
    O.current = a, M.useEffect(() => {
      O.current?.(R);
    }, [R.backend, R.reason, R.label]), M.useLayoutEffect(() => {
      const z = r.current?.parentElement;
      if (z) return z.dataset.glass = R.backend, () => {
        delete z.dataset.glass;
      };
    }, [R.backend]), M.useLayoutEffect(() => {
      const z = r.current?.parentElement;
      if (!n || !z) return L(null);
      const q = getComputedStyle(z), H = (W) => Math.max(0, parseFloat(W) || 0);
      L([H(q.borderTopLeftRadius), H(q.borderTopRightRadius), H(q.borderBottomRightRadius), H(q.borderBottomLeftRadius)]);
    }, [n]), M.useEffect(() => {
      const z = r.current, q = z?.parentElement;
      if (!Y || !z || !q || !A) return;
      if (sR >= UHA) {
        S(true);
        return;
      }
      const H = document.createElement("canvas");
      H.className = "glass-canvas", z.prepend(H);
      const W = { dirty: true, visible: true, measure: () => {
      }, draw: () => {
      } }, _ = new GHA(H, (EA) => {
        EA === "lost" ? B(true) : EA === "restored" ? (B(false), gg.invalidate(W)) : E(true);
      }), nA = _.init();
      if (nA !== "ok") {
        _.dispose(), H.remove(), nA === "shader" ? E(true) : f(true);
        return;
      }
      sR++;
      let rA = { left: 0, top: 0, width: 0, height: 0 }, CA = null, BA = window.devicePixelRatio || 1;
      W.measure = () => {
        const EA = q.getBoundingClientRect();
        rA = { left: EA.left, top: EA.top, width: EA.width, height: EA.height }, CA = A.getFrame(), BA = window.devicePixelRatio || 1;
      }, W.draw = () => {
        const EA = J.current;
        if (!EA || !CA) return;
        _.draw(CA, rA, EA, n1A(EA.quality, BA)) === "tainted" && I(true);
      };
      const hA = gg.add(W), mA = A.subscribe(() => {
        J.current?.refresh !== "static" && gg.invalidate(W);
      }), IA = new ResizeObserver(() => gg.invalidate(W));
      IA.observe(q);
      const V = new IntersectionObserver((EA) => {
        W.visible = EA[EA.length - 1].isIntersecting, W.visible && gg.invalidate(W);
      });
      return V.observe(q), () => {
        hA(), mA(), IA.disconnect(), V.disconnect(), _.dispose(), H.remove(), sR--;
      };
    }, [Y, A]), M.useEffect(() => {
      gg.invalidateAll();
    }, [x]);
    const P = x && R.backend !== "webgl" ? jHA(x, R.backend) : void 0;
    return o.jsxs("div", { ref: r, className: `glass-layer ${R.backend}`, "aria-hidden": "true", children: [P && o.jsx("div", { className: "glass-fallback", style: P }), s !== "none" && o.jsx("span", { className: `glass-chip ${s} ${R.backend}`, title: R.detail, children: R.label })] });
  }
  function DoA(e) {
    const [A, t] = M.useState(null);
    return M.useEffect(() => {
      if (!e) return t(null);
      const i = new C1A();
      return t(i), () => {
        i.dispose(), t(null);
      };
    }, [e]), A;
  }
  async function gV(e) {
    try {
      await _A.saveUser(e);
    } catch (A) {
      _A.toast({ title: "沒有存成功", body: A.message });
    }
  }
  function YHA({ open: e, onClose: A }) {
    const t = Eu(Lt((i) => i.boot?.user.ui));
    return o.jsxs(Ot, { open: e, onClose: A, title: "介面風格", children: [o.jsx("p", { className: "small muted", style: { margin: "-6px 0 14px" }, children: "聊天室以外的頁面都會換；聊天室本身照「聊天室主題」。" }), o.jsx("div", { className: "ui-pick", role: "radiogroup", "aria-label": "介面風格", children: zx.map((i) => o.jsxs("button", { type: "button", role: "radio", "aria-checked": t === i.id, className: `ui-opt ${t === i.id ? "on" : ""}`, onClick: () => {
      _A.saveUser({ ui: i.id });
    }, children: [o.jsxs("span", { className: "pv", style: { background: i.preview, color: i.ink }, children: [o.jsx("i", { className: "pv-card" }), o.jsx("i", { className: "pv-btn", style: { background: i.a } })] }), o.jsx("span", { className: "t", children: i.name }), o.jsx("span", { className: "d", children: i.desc })] }, i.id)) })] });
  }
  function ProfileShortcuts() {
    const entries = window.__ywDiscover?.entries;
    if (!entries?.length) return null;
    return o.jsxs(o.Fragment, { children: [
      o.jsx("div", { className: "section-title ywd-title", children: "新功能" }),
      o.jsx("div", { className: "list ywd-list", children: entries.map(entry =>
        o.jsxs("button", { type: "button", className: "list-item ywd-item", "data-ywd": entry.id,
          onClick: entry.go, children: [
            o.jsx("span", { className: "ic", style: { background: entry.color }, "aria-hidden": true, children: entry.icon }),
            o.jsxs("span", { className: "grow", children: [
              o.jsx("span", { style: { display: "block" }, children: entry.title }),
              o.jsx("span", { className: "small muted", children: entry.desc })
            ] }),
            o.jsx("span", { className: "ywd-chev", "aria-hidden": true, children: "›" })
          ]
        }, entry.id)
      ) })
    ] });
  }
  function OHA() {
    const e = Ct(), A = Lt((L) => L.boot), t = A.user, i = AoA(A.characters, THA), [n, s] = M.useState(lQ()), [a, r] = M.useState(false), [g, I] = M.useState(VY), [C, B] = M.useState(false), c = goA(), E = fT(), d = c.draft.surfaces.meProfileCard, f = DoA(d), [m, p] = M.useState("loading");
    M.useEffect(() => {
      oA.get("/api/pets").then(p).catch(() => p("error"));
    }, []);
    const [y, S] = M.useState(null);
    M.useEffect(() => {
      t.world === "neon" && oA.get("/api/neon/rules").then((L) => S(L.apHint)).catch(() => S(null));
    }, [t.world]);
    const b = m === "loading" ? "讀取中…" : m === "error" ? "暫時讀不到" : m.pets[0] ? `${m.pets[0].name}・${TaA(m.pets[0])}` : "還沒有寵物";
    return o.jsxs("div", { className: "page", children: [o.jsx("div", { className: "hero-head", children: o.jsx("h1", { "data-text": "我的", "data-en": "USER // PROFILE", children: "我的" }) }), o.jsxs("div", { className: "page-pad", children: [false, o.jsxs("button", { className: `card row${d ? " glass-host" : ""}`, style: { width: "100%", textAlign: "left" }, onClick: () => r((L) => !L), children: [d && o.jsx(yoA, { material: c.material, provider: f, env: E, matchHostRadius: true, chip: "br" }), o.jsx(go, { src: t.avatar, name: t.name || "我", size: 58, frame: t.frame, frameFit: t.frameFit }), o.jsxs("div", { className: "grow", children: [o.jsx("div", { style: { fontWeight: 650, fontSize: 18 }, children: t.name || "還沒有名字" }), o.jsx("div", { className: "small muted", children: t.nickname ? `TA 們叫你「${t.nickname}」` : "設定 TA 們怎麼叫你" })] }), o.jsx(Ft, { size: 18, className: "chev", color: "var(--ink-3)" })] }), a && o.jsx(HHA, { onDone: () => r(false) }), o.jsx(ProfileShortcuts, {}), o.jsx("div", { className: "section-title", children: "個人化" }), o.jsxs("div", { className: "list", children: [o.jsx(Ut, { icon: o.jsx(r8, { size: 16 }), color: "#b77ba8", title: "裝扮空間", desc: "頭像框、聊天氣泡、主頁背景（每月上新）", right: o.jsx(Ft, { size: 18, className: "chev" }), onClick: () => e("/me/dressup") }), o.jsx(Ut, { icon: o.jsx(Jn, { size: 16 }), color: "#4f7cf0", title: "介面風格", desc: `目前：${zx.find((L) => L.id === Eu(t.ui))?.name}（共 ${zx.length} 套）`, right: o.jsx(Ft, { size: 18, className: "chev" }), onClick: () => B(true) }), o.jsx(Ut, { icon: o.jsx(uJA, { size: 16 }), color: "#00aaff", title: "WARMTH Theme Studio", desc: "Theme Engine、Material Lab 與專業視覺工作台", right: o.jsx(Ft, { size: 18, className: "chev" }), onClick: () => e("/studio") }), o.jsx(Ut, { icon: o.jsx(uJA, { size: 16 }), color: "#3f8fb0", title: "玻璃實驗室", desc: d ? "液態玻璃材質（頂部個人卡片已套用）" : "液態玻璃材質：預覽、調整、恢復官方", right: o.jsx(Ft, { size: 18, className: "chev" }), onClick: () => e("/me/glass") }), o.jsx(Ut, { icon: o.jsx(r8, { size: 16 }), color: "#6f6aa8", title: "聊天室風格", desc: `所有聊天的預設：${GY(null, t.chatStyle).name}（共 ${gM.length} 套，每個聊天也能各自選）`, right: o.jsx(Ft, { size: 18, className: "chev" }), onClick: () => e("/me/dressup?tab=skins") }), o.jsxs("div", { className: "list-item", children: [o.jsx("span", { className: "ic", style: { background: "#1aa6b8" }, children: o.jsx(Lb, { size: 16 }) }), o.jsxs("span", { className: "grow", children: [o.jsx("span", { style: { display: "block" }, children: "省電模式" }), o.jsx("span", { className: "small muted", children: "關掉故障閃爍、掃描與背景動畫（只影響這台裝置）" })] }), o.jsx(Ci, { on: g === "lite", label: "省電模式", onChange: (L) => {
      xjA(L ? "lite" : "full"), I(L ? "lite" : "full");
    } })] })] }), o.jsx("div", { className: "section-title", children: "世界" }), o.jsxs("div", { className: "list", children: [o.jsxs("div", { className: "list-item", children: [o.jsx("span", { className: "ic", style: { background: "#7c5cff" }, children: o.jsx(iT, { size: 16 }) }), o.jsxs("span", { className: "grow", children: [o.jsx("span", { style: { display: "block" }, children: "新霓市世界包" }), o.jsx("span", { className: "small muted", children: "2049 年的霓虹海港城市：城市地圖、偶遇、帶 TA 出門。預設關閉，開啟前會先看內容說明並確認已滿 18 歲。TA 會住在這座城裡（「已離開的人」不會）" })] }), o.jsx(Ci, { on: t.world === "neon", label: "新霓市世界包", onChange: (L) => {
      L ? i.requestOn() : i.turnOff();
    } })] }), t.world === "neon" && o.jsxs("div", { className: "list-item", children: [o.jsx("span", { className: "ic", style: { background: "#e0954b" }, children: o.jsx(Lb, { size: 16 }) }), o.jsxs("span", { className: "grow", children: [o.jsx("span", { style: { display: "block" }, children: "每日行動力" }), o.jsx("span", { className: "small muted", children: y ?? "每天有行動力上限，去一個地點會用掉一點。關著就能隨意走動" })] }), o.jsx(Ci, { on: !!t.worldAp, label: "每日行動力", onChange: (L) => {
      _A.saveUser({ worldAp: L });
    } })] })] }), i.card, o.jsx("div", { className: "section-title", children: "陪伴" }), o.jsxs("div", { className: "list", children: [o.jsx(Ut, { icon: o.jsx(NJA, { size: 16 }), color: "#d98a6a", title: "寵物", desc: b, right: o.jsx(Ft, { size: 18, className: "chev" }), onClick: () => e("/pet") }), o.jsx(Ut, { icon: o.jsx(up, { size: 16 }), color: "#e0954b", title: "主動訊息與來電通知", desc: n === "granted" ? "已開啟：App 沒開著，TA 也找得到你" : n === "denied" ? "已被瀏覽器封鎖，請到瀏覽器設定開啟" : n === "unsupported" ? "iPhone 請先「加入主畫面」再開啟" : "開啟後，TA 可以主動傳訊息、打電話給你", right: n === "granted" ? o.jsx("button", { className: "btn sm", onClick: () => oA.post("/api/push/test"), children: "測試" }) : n === "default" ? o.jsx("button", { className: "btn primary sm", onClick: async () => {
      A.vapidPublicKey && await poA(A.vapidPublicKey), s(lQ());
    }, children: "開啟" }) : void 0 }), o.jsx(Ut, { icon: o.jsx(naA, { size: 16 }), color: "#6f86c6", title: "桌面小組件", desc: "把 TA 的近況放到主畫面", right: o.jsx(Ft, { size: 18, className: "chev" }), onClick: () => e(`/widget/${A.characters[0]?.id ?? ""}`) }), o.jsx(Ut, { icon: o.jsx(tT, { size: 16 }), color: "#c39b62", title: "生活足跡", desc: "TA 們做過的每件事", right: o.jsx(Ft, { size: 18, className: "chev" }), onClick: () => e("/footprints") }), o.jsx(Ut, { icon: o.jsx(aaA, { size: 16 }), color: "#4f9d7a", title: "待辦與行事曆", right: o.jsx(Ft, { size: 18, className: "chev" }), onClick: () => e("/life/todos") }), o.jsx(Ut, { icon: o.jsx(caA, { size: 16 }), color: "#c98a5a", title: "摘句本", desc: "在聊天裡左滑收起來的句子", right: o.jsx(Ft, { size: 18, className: "chev" }), onClick: () => e("/quotes") }), o.jsx(Ut, { icon: o.jsx(BM, { size: 16 }), color: "#b77ba8", title: "主線劇情・雨季來信", right: o.jsx(Ft, { size: 18, className: "chev" }), onClick: () => e("/story") }), o.jsx(Ut, { icon: o.jsx(t8, { size: 16 }), color: "#8a7ac6", title: "角色之間會私下聊天", desc: "雙方開放手機後，將人設、興趣和關係送到 AI 服務生成，可能用到額度", right: o.jsx(Ci, { on: t.aiChats === true, onChange: (L) => {
      gV({ aiChats: L });
    }, label: "角色之間會私下聊天" }) }), o.jsxs("div", { className: "list-item", children: [o.jsx("span", { className: "ic", style: { background: "#5a9aa8" }, children: o.jsx(wJA, { size: 16 }) }), o.jsxs("span", { className: "grow", children: [o.jsx("span", { style: { display: "block" }, children: "用語風格" }), o.jsx("span", { className: "small muted", children: "TA 們用哪種說法" })] }), o.jsx("select", { className: "select", style: { width: "auto", maxWidth: "52%", flexShrink: 0 }, "aria-label": "用語風格", value: t.speechStyle ?? rV[0].value, onChange: (L) => {
      gV({ speechStyle: L.target.value });
    }, children: rV.map((L) => o.jsx("option", { value: L.value, children: L.label }, L.value)) })] }), o.jsx(Ut, { icon: o.jsx(bb, { size: 16 }), color: "#7a9e7e", title: "從聊天記錄匯入", right: o.jsx(Ft, { size: 18, className: "chev" }), onClick: () => e("/import") })] }), o.jsx(bHA, {}), o.jsx("div", { className: "section-title", children: "系統" }), o.jsxs("div", { className: "list", children: [o.jsx(Ut, { icon: o.jsx(t8, { size: 16 }), color: "#4c6ef5", title: "AI 與語音", desc: `目前：${A.llm.provider === "mock" ? "離線示範模式，點這裡十分鐘設定" : A.llm.model}`, right: o.jsx(Ft, { size: 18, className: "chev" }), onClick: () => e(A.providersConfigured ? "/me/ai" : "/me/ai/new") }), o.jsx(Ut, { icon: o.jsx(lT, { size: 16 }), color: "#7a9e7e", title: "外部服務（MCP）", desc: "讓 TA 能查路線、點咖啡…", right: o.jsx(Ft, { size: 18, className: "chev" }), onClick: () => e("/me/mcp") }), o.jsx(Ut, { icon: o.jsx(aQ, { size: 16 }), color: "#6f86c6", title: "連線診斷", desc: "測試連線、錯誤代碼、排程", right: o.jsx(Ft, { size: 18, className: "chev" }), onClick: () => e("/me/diagnostics") }), aR() ? o.jsxs(o.Fragment, { children: [o.jsx(Ut, { icon: o.jsx(s8, { size: 16 }), color: "#7d736a", title: "備份到檔案", desc: "資料只存在這個瀏覽器，記得定期備份", onClick: () => {
      aR()?.backup();
    } }), o.jsx(Ut, { icon: o.jsx(bb, { size: 16 }), color: "#7d736a", title: "從備份還原", desc: "換手機、換瀏覽器時用", onClick: () => {
      aR()?.restore();
    } })] }) : o.jsx(Ut, { icon: o.jsx(s8, { size: 16 }), color: "#7d736a", title: "匯出我的資料", desc: "所有角色、聊天、記憶（JSON）", onClick: () => window.open("/api/export", "_blank") }), o.jsx(Ut, { icon: o.jsx(cT, { size: 16 }), color: "#4f9d7a", title: "關於與安全", right: o.jsx(Ft, { size: 18, className: "chev" }), onClick: () => e("/me/about") })] }), o.jsx(wHA, {}), o.jsx(YHA, { open: C, onClose: () => B(false) }), o.jsxs("p", { className: "small muted me-build ywd-build", children: ["版本 ", window.__ywDiscover?.build || JHA] })] })] });
  }
  function HHA({ onDone: e }) {
    const A = Lt((a) => a.boot.user), t = Lt((a) => a.boot.rhythm), [i, n] = M.useState(A), s = (a, r) => n((g) => ({ ...g, [a]: r }));
    return o.jsxs("div", { className: "card", style: { marginTop: 12 }, children: [o.jsxs("label", { style: { display: "block", marginBottom: 14, cursor: "pointer" }, className: "row", children: [o.jsx(go, { src: i.avatar, name: i.name || "我", size: 48, frame: i.frame, frameFit: i.frameFit }), o.jsxs("span", { className: "btn sm", children: [o.jsx(Db, { size: 14 }), " 換頭像"] }), o.jsx("input", { type: "file", accept: "image/*", hidden: true, onChange: async (a) => {
      const r = a.target.files?.[0];
      if (!r) return;
      const g = new FormData();
      g.append("file", await Ol(r, Tl.avatar));
      const I = await oA.upload("/api/upload", g);
      s("avatar", I.url);
    } })] }), o.jsxs("div", { className: "row", children: [o.jsxs("label", { className: "field grow", children: [o.jsx("span", { children: "名字" }), o.jsx("input", { className: "input", value: i.name, onChange: (a) => s("name", a.target.value) })] }), o.jsxs("label", { className: "field grow", children: [o.jsx("span", { children: "TA 們怎麼叫你" }), o.jsx("input", { className: "input", value: i.nickname, onChange: (a) => s("nickname", a.target.value), placeholder: "小名" })] })] }), o.jsxs("div", { className: "row", children: [o.jsxs("label", { className: "field grow", children: [o.jsx("span", { children: "生日" }), o.jsx("input", { className: "input", type: "date", value: i.birthday, onChange: (a) => s("birthday", a.target.value) })] }), o.jsxs("label", { className: "field grow", children: [o.jsx("span", { children: "性別" }), o.jsx("input", { className: "input", value: i.gender, onChange: (a) => s("gender", a.target.value) })] })] }), o.jsxs("div", { className: "row", style: { marginBottom: 10 }, children: [o.jsxs("div", { className: "grow", children: ["自動學我的作息", o.jsx("div", { className: "small muted", children: t ? t.text : "多聊幾天就學得會；在那之前用下面的時間。" })] }), o.jsx(Ci, { on: i.autoRhythm !== false, onChange: (a) => s("autoRhythm", a) })] }), (i.autoRhythm === false || !t) && o.jsxs("div", { className: "row", children: [o.jsxs("label", { className: "field grow", children: [o.jsx("span", { children: "通常幾點睡" }), o.jsx("input", { className: "input", type: "time", value: i.sleepStart, onChange: (a) => s("sleepStart", a.target.value) })] }), o.jsxs("label", { className: "field grow", children: [o.jsx("span", { children: "通常幾點起" }), o.jsx("input", { className: "input", type: "time", value: i.sleepEnd, onChange: (a) => s("sleepEnd", a.target.value) })] })] }), o.jsxs("label", { className: "field", children: [o.jsxs("span", { children: ["關於你", o.jsx("em", { children: "TA 們都會知道" })] }), o.jsx("textarea", { className: "textarea", value: i.about, onChange: (a) => s("about", a.target.value), placeholder: "例：大學生，念設計，怕冷，喜歡貓，不吃香菜" })] }), o.jsx("button", { className: "btn primary block", onClick: async () => {
      await _A.saveUser(i), e();
    }, children: "儲存" })] });
  }
  function _HA() {
    const e = Lt((C) => C.boot), A = e.user, [t, i] = M.useState((new URLSearchParams(location.search).get("tab") === "skins", "skins")), [n, s] = M.useState(A.bubbleMine?.preset ? { bg: "#d9735f", color: "#ffffff", radius: 18 } : A.bubbleMine ?? { bg: "#d9735f", color: "#ffffff", radius: 18 }), a = (C) => C && C >= (/* @__PURE__ */ new Date()).toISOString().slice(0, 7), r = (C) => _A.saveUser(C), g = (C) => yb(C, e.ownedDressup), I = (C) => o.jsxs("span", { className: "dress-lock", title: `${C}才能拿到`, children: [o.jsx(Hi, { size: 10, "aria-hidden": true }), " ", C] });
    return o.jsxs("div", { className: "page no-tab", children: [o.jsx(ai, { title: "裝扮空間" }), o.jsxs("div", { className: "page-pad", style: { paddingTop: 14 }, children: [o.jsx(fs, { value: t, onChange: i, options: [{ value: "skins", label: "聊天室風格" }, { value: "bubbles", label: "氣泡" }, { value: "frames", label: "頭像框" }, { value: "backgrounds", label: "背景" }] }), t === "skins" && o.jsx("div", { style: { marginTop: 16 }, children: o.jsx(LaA, { value: GY(null, A.chatStyle), onPick: (C) => {
      r({ chatStyle: C });
    }, scan: A.scanlines ?? true, onScan: (C) => {
      r({ scanlines: C });
    }, isDefaultForAll: true }) }), t === "frames" && o.jsx("div", { className: "dress-grid fr-dress", style: { marginTop: 16 }, children: e.dressup.frames.map((C) => {
      const B = g(C);
      return o.jsxs("button", { className: `dress-item ${A.frame === C.id ? "on" : ""} ${B ? "locked" : ""}`, disabled: !!B, "aria-label": B ? `${C.name}（${B}才能拿到）` : void 0, onClick: () => r({ frame: C.id }), children: [B && I(B), a(C.month) && o.jsx("span", { className: "tag new", children: "新" }), o.jsx(go, { src: A.avatar, name: A.name || "我", size: 54, frame: C.id }), C.name] }, C.id);
    }) }), t === "frames" && o.jsx(KaA, { avatar: A.avatar, name: A.name || "我", frame: A.frame, fit: A.frameFit, onChange: (C) => r(C) }), t === "bubbles" && o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "dress-grid", style: { marginTop: 16 }, children: e.dressup.bubbles.map((C) => {
      const B = uD({ preset: C.id }, "theirs"), c = uD({ preset: C.id }, "mine"), E = g(C);
      return o.jsxs("button", { className: `dress-item ${A.bubbleMine?.preset === C.id ? "on" : ""} ${E ? "locked" : ""}`, disabled: !!E, "aria-label": E ? `${C.name}（${E}才能拿到）` : void 0, onClick: () => r({ bubbleMine: { preset: C.id }, bubbleTheirs: { preset: C.id } }), children: [E && I(E), a(C.month) && o.jsx("span", { className: "tag new", children: "新" }), o.jsxs("div", { className: "bg-paper", style: { width: "100%", borderRadius: 10, padding: 6, display: "flex", flexDirection: "column", gap: 4 }, children: [o.jsx("span", { ...B, style: { ...B.style, fontSize: 11, padding: "4px 8px", alignSelf: "flex-start" }, children: "早安" }), o.jsx("span", { ...c, style: { ...c.style, fontSize: 11, padding: "4px 8px", alignSelf: "flex-end" }, children: "早～" })] }), C.name] }, C.id);
    }) }), o.jsx("div", { className: "section-title", children: "自己調一個（我的氣泡）" }), o.jsxs("div", { className: "card", children: [o.jsxs("div", { className: "row", style: { marginBottom: 12 }, children: [o.jsxs("label", { className: "field grow", style: { margin: 0 }, children: [o.jsx("span", { children: "底色" }), o.jsx("input", { type: "color", value: n.bg ?? "#d9735f", onChange: (C) => s({ ...n, bg: C.target.value }), style: { width: "100%", height: 38, border: 0, background: "none" } })] }), o.jsxs("label", { className: "field grow", style: { margin: 0 }, children: [o.jsx("span", { children: "文字" }), o.jsx("input", { type: "color", value: n.color ?? "#ffffff", onChange: (C) => s({ ...n, color: C.target.value }), style: { width: "100%", height: 38, border: 0, background: "none" } })] })] }), o.jsxs("div", { className: "slider-row", children: [o.jsx("span", { className: "lab", children: "圓角" }), o.jsx("input", { className: "slider", type: "range", min: 4, max: 26, value: n.radius ?? 18, onChange: (C) => s({ ...n, radius: Number(C.target.value) }) }), o.jsx("span", { className: "val", children: n.radius })] }), o.jsxs("div", { className: "slider-row", children: [o.jsx("span", { className: "lab", children: "字級" }), o.jsx("input", { className: "slider", type: "range", min: 13, max: 19, value: n.fontSize ?? 15, onChange: (C) => s({ ...n, fontSize: Number(C.target.value) }) }), o.jsx("span", { className: "val", children: n.fontSize ?? 15 })] }), o.jsxs("div", { className: "row", style: { marginBottom: 12 }, children: [o.jsx("span", { className: "grow", children: "外框" }), o.jsx(Ci, { on: !!n.border, onChange: (C) => s({ ...n, border: C ? "1.5px solid rgba(0,0,0,0.12)" : void 0 }) })] }), o.jsx("div", { className: "bg-paper", style: { padding: 12, borderRadius: 12, display: "flex", justifyContent: "flex-end", marginBottom: 12 }, children: o.jsx("span", { ...uD(n, "mine"), children: "這是我的氣泡" }) }), o.jsx("button", { className: "btn primary block", onClick: () => r({ bubbleMine: n }), children: "套用" })] })] }), t === "backgrounds" && o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "section-title", children: "聊天背景" }), o.jsx("div", { className: "dress-grid", children: e.dressup.backgrounds.map((C) => {
      const B = g(C);
      return o.jsxs("button", { className: `dress-item ${A.chatBackground === C.id ? "on" : ""} ${B ? "locked" : ""}`, disabled: !!B, "aria-label": B ? `${C.name}（${B}才能拿到）` : void 0, onClick: () => r({ chatBackground: C.id }), children: [B && I(B), a(C.month) && o.jsx("span", { className: "tag new", children: "新" }), o.jsx("div", { className: `bg-swatch ${C.id}` }), C.name] }, C.id);
    }) }), o.jsxs("label", { className: "btn block", style: { marginTop: 14, cursor: "pointer" }, children: ["上傳自己的聊天背景", o.jsx("input", { type: "file", accept: "image/*", hidden: true, onChange: async (C) => {
      const B = C.target.files?.[0];
      if (!B) return;
      const c = new FormData();
      c.append("file", await Ol(B, Tl.wallpaper));
      const E = await oA.upload("/api/upload", c);
      await r({ chatBackground: E.url });
    } })] }), o.jsx("div", { className: "section-title", children: "角色主頁背景" }), o.jsx("p", { className: "small muted", children: "在角色主頁右上角「⋯ › 編輯角色」可以替每個角色換頭像框，主頁背景會跟著角色走。" })] })] })] });
  }
  function WHA() {
    const e = Lt((A) => A.boot);
    return o.jsxs("div", { className: "page no-tab", children: [o.jsx(ai, { title: "關於與安全" }), o.jsxs("div", { className: "page-pad", style: { paddingTop: 14 }, children: [o.jsxs("div", { className: "card", children: [o.jsxs("h3", { children: [o.jsx(mJA, { size: 16 }), " 餘溫"] }), o.jsx("p", { style: { marginTop: 0, color: "var(--ink-2)" }, children: "有些人離開了，溫度還在。" }), o.jsx("p", { className: "small muted", children: "這裡的每一個角色都是 AI。由你提供的描述與聊天記錄重現的人，是你記憶中的 TA，不是本人；我們在畫面上會標示「AI 重現」。 想念是很自然的事，但如果你發現自己越來越難離開這裡、或生活受到影響，請找身邊信任的人聊聊。" })] }), o.jsxs("div", { className: "card", children: [o.jsxs("h3", { children: [o.jsx(cT, { size: 16 }), " 需要有人聽你說話時"] }), e.crisisResources.map((A) => o.jsxs("div", { className: "row", style: { padding: "4px 0" }, children: [o.jsxs("span", { className: "grow", children: [A.name, " ", o.jsx("span", { className: "muted small", children: A.note })] }), o.jsx("a", { className: "btn sm", href: `tel:${A.phone}`, children: A.phone })] }, A.phone))] }), o.jsxs("div", { className: "card", children: [o.jsx("h3", { children: "你的資料" }), o.jsxs("p", { className: "small muted", style: { margin: 0 }, children: ["所有聊天、記憶、上傳的檔案都只存在", fM, "的 SQLite 資料庫。送給 AI 服務（Claude 或你設定的 OpenAI 相容服務）的只有產生回覆所需的內容。虛擬錢包與商城都是模擬的，不會產生任何真實交易。"] })] }), o.jsx("p", { className: "small muted center", children: "設計靈感：ex-skill（MIT）的五層人設、Latent 的分層記憶理念。" })] })] });
  }
  function KHA() {
    const [e, A] = M.useState(null), [t, i] = M.useState(false), [n, s] = M.useState(false), [a, r] = M.useState(null);
    if (M.useEffect(() => {
      oA.get("/api/settings/image").then(A).catch(() => i(true));
    }, []), t) return o.jsx("p", { className: "small muted", children: "讀不到生圖設定。" });
    if (!e) return null;
    const g = async () => {
      try {
        return A(await oA.put("/api/settings/image", { baseUrl: e.baseUrl, apiKey: e.apiKey, model: e.model })), true;
      } catch (I) {
        return _A.toast({ title: "沒有存成功", body: I.message }), false;
      }
    };
    return o.jsxs("div", { className: "card", children: [o.jsxs("p", { className: "small muted", style: { marginTop: 0, lineHeight: 1.6 }, children: ["不填的話，TA 傳的照片是一張有顏色和一句話的拍立得卡片。填了 OpenAI Images 相容的服務，才會真的生成照片（每天最多 ", e.dailyCap, " 張）。不會生成人像；「AI 重現」的角色只會生成風景和物品。"] }), o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "服務網址" }), o.jsx("input", { className: "input", value: e.baseUrl, placeholder: "https://api.openai.com/v1", autoComplete: "off", inputMode: "url", onChange: (I) => A({ ...e, baseUrl: I.target.value }) })] }), o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "API Key" }), o.jsx("input", { className: "input", value: e.apiKey, autoComplete: "off", onChange: (I) => A({ ...e, apiKey: I.target.value }) })] }), o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "模型" }), o.jsx("input", { className: "input", value: e.model, placeholder: "gpt-image-1", autoComplete: "off", onChange: (I) => A({ ...e, model: I.target.value }) })] }), o.jsxs("div", { className: "row", style: { gap: 8 }, children: [o.jsx("button", { className: "btn primary", disabled: n, onClick: async () => {
      s(true), r(null), await g() && _A.toast({ title: "已儲存", body: "" }), s(false);
    }, children: "儲存" }), o.jsxs("button", { className: "btn", disabled: n, onClick: async () => {
      s(true), r(null);
      try {
        await g() && r(await oA.post("/api/settings/image/test"));
      } catch (I) {
        r({ ok: false, message: I.message });
      }
      s(false);
    }, children: [o.jsx(aQ, { size: 14 }), " ", n ? "測試中…" : "測試生成一張"] })] }), o.jsxs("div", { className: "imgset-status", children: [o.jsx("span", { className: `tag ${e.configured ? "" : "gray"}`, children: e.configured ? "已設定" : "還沒設定（用文字卡）" }), o.jsxs("span", { className: "small muted", children: ["今天已生成 ", e.usedToday, "／", e.dailyCap, " 張"] })] }), a && o.jsx("div", { className: `imgset-result ${a.ok ? "ok" : "bad"}`, role: "status", children: a.message })] });
  }
  function ZHA() {
    const e = Ct(), [A, t] = M.useState(null), [i, n] = M.useState(null), [s, a] = M.useState({}), r = () => oA.get("/api/providers").then(t);
    return M.useEffect(() => {
      r(), oA.get("/api/settings/voice").then(n);
    }, []), A ? o.jsxs("div", { className: "page no-tab", children: [o.jsx(ai, { title: "AI 與語音" }), o.jsxs("div", { className: "page-pad", style: { paddingTop: 14 }, children: [o.jsxs("div", { className: "card", children: [o.jsx("div", { className: "small muted", children: "目前預設使用" }), o.jsx("div", { style: { fontWeight: 650, fontSize: 17 }, children: A.active.provider === "mock" ? "離線示範模式（還沒連上 AI）" : `${A.providers.find((g) => g.id === A.defaultId)?.name ?? A.active.provider}・${A.active.model}` }), A.active.provider === "mock" && o.jsx("button", { className: "btn primary block", style: { marginTop: 12 }, onClick: () => e("/me/ai/new"), children: "十分鐘設定 AI" })] }), o.jsx("div", { className: "section-title", children: "已設定的 AI 服務" }), A.providers.length === 0 && o.jsx("p", { className: "small muted", children: "還沒有。按下面「新增 AI 服務」跟著步驟走就好。" }), A.providers.map((g) => {
      const I = s[g.id];
      return o.jsxs("div", { className: "card", children: [o.jsxs("div", { className: "row", children: [o.jsxs("div", { className: "grow", children: [o.jsxs("div", { style: { fontWeight: 600 }, children: [g.name, " ", g.id === A.defaultId && o.jsx("span", { className: "tag", children: "預設" }), " ", g.fromEnv && o.jsx("span", { className: "tag gray", children: "伺服器設定" })] }), o.jsxs("div", { className: "small muted mono", children: [g.model || "（未選模型）", "・", g.apiKey] })] }), g.id !== A.defaultId && o.jsx("button", { className: "icon-btn", "aria-label": "設為預設", onClick: () => oA.post(`/api/providers/${g.id}/default`).then(r).then(() => _A.load()), children: o.jsx(uT, { size: 17 }) }), !g.fromEnv && o.jsx("button", { className: "icon-btn", "aria-label": "刪除", onClick: () => confirm(`刪除「${g.name}」？`) && oA.del(`/api/providers/${g.id}`).then(r).then(() => _A.load()), children: o.jsx(Vs, { size: 16, color: "var(--ink-3)" }) })] }), o.jsxs("div", { className: "row", style: { marginTop: 10 }, children: [o.jsxs("button", { className: "btn sm", onClick: async () => {
        a((B) => ({ ...B, [g.id]: "…" }));
        const C = await ywTestProvider({ id: g.id });
        a((B) => ({ ...B, [g.id]: C }));
      }, children: [o.jsx(aQ, { size: 14 }), " 測試連線"] }), !g.fromEnv && o.jsx("button", { className: "btn sm ghost", onClick: () => e(`/me/ai/new?edit=${g.id}`), children: "修改" })] }), I && o.jsx(Rb, { r: I })] }, g.id);
    }), o.jsxs("button", { className: "btn block", onClick: () => e("/me/ai/new"), children: [o.jsx(ks, { size: 16 }), " 新增 AI 服務"] }), o.jsxs("p", { className: "small muted", style: { marginTop: 10 }, children: ["可以設定好幾家；每個角色也能在聊天頁標題下方切換自己的模型。金鑰加密存在", fM, "。"] }), o.jsx("div", { className: "section-title", children: "更多" }), o.jsxs("div", { className: "list", children: [o.jsx(Ut, { icon: o.jsx(lT, { size: 16 }), color: "#7a9e7e", title: "外部服務（MCP）", desc: "讓 TA 能查路線、點咖啡…", right: o.jsx(Ft, { size: 18, className: "chev" }), onClick: () => e("/me/mcp") }), o.jsx(Ut, { icon: o.jsx(aQ, { size: 16 }), color: "#6f86c6", title: "連線診斷", desc: "測試連線、看錯誤代碼、看排程", right: o.jsx(Ft, { size: 18, className: "chev" }), onClick: () => e("/me/diagnostics") })] }), o.jsx("div", { className: "section-title", children: "TA 傳的照片（選填）" }), o.jsx(KHA, {}), o.jsx("div", { className: "section-title", children: "聲音克隆（選填）" }), i && o.jsxs("div", { className: "card", children: [o.jsxs("label", { className: "field", children: [o.jsxs("span", { children: ["ElevenLabs API Key ", i.env.elevenlabs ? "（伺服器已設定）" : ""] }), o.jsx("input", { className: "input", value: i.elevenlabsKey, onChange: (g) => n({ ...i, elevenlabsKey: g.target.value }), autoComplete: "off" })] }), o.jsxs("label", { className: "field", children: [o.jsxs("span", { children: ["Fish Audio API Key ", i.env.fish ? "（伺服器已設定）" : "", o.jsx("em", { children: "中文聲音效果好" })] }), o.jsx("input", { className: "input", value: i.fishKey, onChange: (g) => n({ ...i, fishKey: g.target.value }), autoComplete: "off" })] }), o.jsx("button", { className: "btn primary block", onClick: async () => {
      await oA.put("/api/settings/voice", i), await _A.load(), _A.toast({ title: "已儲存", body: "到角色編輯頁上傳錄音就能克隆聲音" });
    }, children: "儲存" })] })] })] }) : o.jsx("div", { className: "page no-tab" });
  }
  function qHA() {
    const e = Ct(), A = new URLSearchParams(location.search).get("edit"), [t, i] = M.useState(null), [n, s] = M.useState(null), [a, r] = M.useState(""), [g, I] = M.useState(""), [C, B] = M.useState(""), [c, E] = M.useState(null), [d, f] = M.useState(false), [m, p] = M.useState("openai"), y = M.useRef("openai"), S = (rA) => {
      y.current = rA, p(rA);
    }, [b, L] = M.useState(false), [x, J] = M.useState(false), [R, Y] = M.useState(null), O = !!n && (!!n.relay || n.id === "custom" || n.id === "vcp"), P = n?.relay ? m : n?.kind, z = n?.id === "anthropic" && a.trim().length > 10 && !a.trim().startsWith("sk-ant-") && !a.includes("…");
    M.useEffect(() => {
      oA.get("/api/providers/presets").then(async (rA) => {
        if (i(rA), A) {
          const BA = (await oA.get("/api/providers")).providers.find((hA) => hA.id === A);
          BA && (s(rA.presets.find((hA) => hA.id === BA.preset) ?? rA.presets[rA.presets.length - 1]), S(BA.kind), r(BA.apiKey), I(BA.baseUrl), B(BA.model));
        }
      });
    }, [A]);
    const q = (rA) => {
      s(rA), I(rA.baseUrl), B(rA.model), E(null), J(false), Y(null), L(false);
    }, H = async (rA) => {
      const CA = await ywTestProvider({ id: A ?? void 0, kind: P, preset: n.id, baseUrl: g, model: rA, apiKey: a });
      return CA.ok && n.relay && CA.kind && CA.kind !== m && (S(CA.kind), _A.toast({ title: "已自動切換格式", body: `這個中轉站用的是${CA.kind === "anthropic" ? " Claude" : " OpenAI"} 格式` })), CA;
    }, W = async () => {
      if (!n) return;
      E("…"), Y(null);
      const rA = await H(C);
      E(rA), J(rA.ok), rA.ok && !C && rA.models[0] && B(VHA(rA.models));
    }, _ = async (rA = false) => {
      if (n) {
        f(true);
        try {
          if (!rA) {
            Y("…");
            const BA = await H(C);
            if (Y(BA), !BA.ok) {
              f(false), L(true);
              return;
            }
          }
          L(false);
          const CA = n.relay ? y.current : P;
          await oA.post("/api/providers", { id: A ?? void 0, kind: CA, preset: n.id, name: n.relay ? `中轉站（${CA === "anthropic" ? "Claude 格式" : "OpenAI 格式"}）` : n.name.replace(/（.*）/, ""), baseUrl: g, model: C, apiKey: a, vision: n.vision, tools: n.tools ?? true, makeDefault: !A }), await _A.load(), _A.toast({ title: "設定完成", body: "角色現在由真正的 AI 回覆了" }), e("/me/ai", { replace: true });
        } catch (CA) {
          _A.toast({ title: "儲存失敗", body: CA.message });
        }
        f(false);
      }
    };
    if (!t) return o.jsx("div", { className: "page no-tab" });
    if (!n) return o.jsxs("div", { className: "page no-tab", children: [o.jsx(ai, { title: "選一家 AI", meta: "第 1 步，共 3 步" }), o.jsxs("div", { className: "page-pad", style: { paddingTop: 14 }, children: [o.jsx("p", { className: "small muted", style: { marginTop: 0 }, children: "完全沒經驗也沒關係，下一步會一步一步教你拿金鑰。" }), t.presets.map((rA) => o.jsxs("button", { className: "preset", onClick: () => q(rA), children: [o.jsxs("div", { className: "grow", children: [o.jsx("div", { style: { fontWeight: 600 }, children: rA.name }), o.jsxs("div", { className: "tagline", children: [rA.tag, rA.vision ? "・看得懂圖片" : ""] })] }), o.jsx(Ft, { size: 18, color: "var(--ink-3)" })] }, rA.id)), o.jsx("div", { className: "card small muted", children: t.note })] })] });
    const nA = x && c && c !== "…" ? c : null;
    return o.jsxs("div", { className: "page no-tab", children: [o.jsx(ai, { title: n.name, meta: nA ? "第 3 步：挑模型並完成" : "第 2 步：拿到金鑰、貼上", onBack: A ? void 0 : () => s(null) }), o.jsxs("div", { className: "page-pad", style: { paddingTop: 14 }, children: [o.jsxs("div", { className: "card", children: [o.jsx("h3", { children: "怎麼拿到金鑰" }), n.steps.map((rA, CA) => o.jsxs("div", { className: "wizard-step", children: [o.jsx("span", { className: "n", children: CA + 1 }), o.jsx("span", { children: rA })] }, CA)), n.signupUrl && o.jsxs("a", { className: "btn sm", href: n.signupUrl, target: "_blank", rel: "noreferrer", children: [o.jsx(gJA, { size: 14 }), " 打開 ", new URL(n.signupUrl).host] })] }), o.jsxs("div", { className: "card", children: [o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "貼上金鑰（API Key）" }), o.jsx("input", { className: "input mono", value: a, onChange: (rA) => {
      r(rA.target.value), E(null), J(false);
    }, placeholder: n.id === "anthropic" ? "sk-ant-…" : "sk-…", autoComplete: "off" })] }), z && o.jsxs("div", { className: "err-box", style: { marginBottom: 12 }, children: ["這把金鑰不是 sk-ant- 開頭，不是 Claude 官方的金鑰，多半是中轉站給的。", o.jsx("button", { className: "btn sm", style: { marginTop: 8 }, onClick: () => {
      const rA = t.presets.find((CA) => CA.relay);
      rA && q(rA);
    }, children: "改用「中轉站」設定" })] }), n.relay && o.jsxs("div", { className: "field", children: [o.jsx("span", { children: "中轉站的格式" }), o.jsx(fs, { value: m, onChange: (rA) => {
      S(rA), E(null), J(false);
    }, options: [{ value: "openai", label: "OpenAI 格式（大多數）" }, { value: "anthropic", label: "Claude 格式" }] })] }), (n.relay || (n.id === "custom" || !n.baseUrl) && n.kind === "openai") && o.jsxs("label", { className: "field", children: [o.jsxs("span", { children: ["Base URL", o.jsx("em", { children: "通常以 /v1 結尾" })] }), o.jsx("input", { className: "input mono", value: g, onChange: (rA) => {
      I(rA.target.value), E(null), J(false);
    }, placeholder: n.baseUrlHint ?? "https://…/v1" })] }), O && !x && o.jsxs("label", { className: "field", children: [o.jsxs("span", { children: ["模型", o.jsx("em", { children: "選填：中轉站沒有模型清單時，先填好名稱再測試" })] }), o.jsx("input", { className: "input mono", value: C, onChange: (rA) => {
      B(rA.target.value), E(null);
    }, placeholder: "例如 claude-sonnet-4-5、gpt-4o-mini" })] }), o.jsx("button", { className: "btn primary block", disabled: !a.trim() || c === "…" || !!n.relay && !g.trim(), onClick: W, children: c === "…" ? "測試中…" : "自動測試連線" }), c && o.jsx(Rb, { r: c })] }), nA && o.jsxs("div", { className: "card", children: [o.jsxs("label", { className: "field", children: [o.jsxs("span", { children: ["模型", o.jsx("em", { children: nA.models.length ? `服務商提供 ${nA.models.length} 個，可以直接挑` : "填服務商文件上的模型名稱" })] }), o.jsx("input", { className: "input mono", list: "wizard-models", value: C, onChange: (rA) => {
      B(rA.target.value), Y(null), L(false);
    }, placeholder: n.model }), o.jsx("datalist", { id: "wizard-models", children: nA.models.map((rA) => o.jsx("option", { value: rA }, rA)) })] }), o.jsx("button", { className: "btn primary block", disabled: d || !C.trim(), onClick: () => _(), children: d ? "用這個模型試聊一句…" : A ? "測試並儲存" : "完成，開始聊天" }), R && o.jsx(Rb, { r: R }), b && o.jsx("button", { className: "btn ghost block", style: { marginTop: 8 }, disabled: d, onClick: () => _(true), children: "仍要儲存（之後到「我的 › 連線診斷」再測）" })] }), o.jsx("p", { className: "small muted", children: t.note })] })] });
  }
  function VHA(e) {
    const A = e.filter((i) => !/embed|tts|whisper|dall-e|image|moderation|rerank|audio|realtime|search/i.test(i)), t = [/claude.*(sonnet|opus)/i, /claude/i, /gpt-4\.1|gpt-4o|gpt-5/i, /deepseek-flash|deepseek-v4/i, /qwen|glm|gemini|kimi|moonshot/i];
    for (const i of t) {
      const n = A.find((s) => i.test(s));
      if (n) return n;
    }
    return A[0] ?? e[0] ?? "";
  }
  function tWA({ chats: e, owner: A }) {
    const [t, i] = M.useState(null);
    return t ? o.jsxs("div", { className: "ph-thread", children: [o.jsxs("button", { className: "ph-back", onClick: () => i(null), children: [o.jsx(pr, { size: 16, "aria-hidden": true }), " ", t.with, t.role && o.jsx("span", { className: "ph-tag", children: t.role })] }), o.jsx("ol", { children: t.lines.map((n, s) => o.jsxs("li", { className: n.who === "ta" || n.who === A ? "me" : "them", children: [o.jsxs("span", { className: "sr", children: [n.who, "："] }), n.text] }, s)) }), o.jsxs("p", { className: "ph-sub ph-ro", children: ["唯讀：這是", A, "自己的對話，你只能看。"] })] }) : e.length ? o.jsx("ul", { className: "ph-chats", children: e.map((n) => o.jsx("li", { children: o.jsxs("button", { onClick: () => i(n), "aria-label": `看${A}和${n.with}的對話`, children: [o.jsx("span", { className: "av", "aria-hidden": true, children: [...n.with][0] ?? "?" }), o.jsxs("span", { className: "mid", children: [o.jsxs("span", { className: "nm", children: [n.with, n.kind === "ai" ? o.jsx("span", { className: "ph-tag", children: "你的角色" }) : n.role ? o.jsx("span", { className: "ph-tag", children: n.role }) : null] }), o.jsx("span", { className: "pv", children: n.lines[0]?.text ?? "" })] }), o.jsx("span", { className: "tm", children: eWA(n.at) })] }) }, n.id)) }) : o.jsx("p", { className: "ph-sub", children: "今天還沒有跟誰聊天。" });
  }
  function iWA({ photos: e }) {
    const [A, t] = M.useState(null), i = M.useRef(null), n = (a) => t((r) => r === null ? r : (r + a + e.length) % e.length);
    if (M.useEffect(() => {
      if (A === null) return;
      const a = (r) => {
        r.key === "Escape" && t(null), r.key === "ArrowLeft" && n(-1), r.key === "ArrowRight" && n(1);
      };
      return window.addEventListener("keydown", a), () => window.removeEventListener("keydown", a);
    }, [A, e.length]), !e.length) return o.jsx("p", { className: "ph-sub", children: "今天還沒拍照。" });
    const s = A === null ? null : e[A];
    return o.jsxs(o.Fragment, { children: [o.jsx("ul", { className: "ph-album", children: e.map((a, r) => o.jsx("li", { children: o.jsxs("button", { className: "ph-polaroid", onClick: () => t(r), "aria-label": `看照片：${a.kindLabel}，${a.caption}`, children: [o.jsx("span", { className: `pic ${DV(a.gradient)}`, children: o.jsx("span", { className: "ph-tag", children: a.kindLabel }) }), o.jsx("span", { className: "cap", children: a.caption })] }) }, a.id)) }), s && o.jsxs("div", { className: "ph-viewer", role: "dialog", "aria-label": "照片", onTouchStart: (a) => i.current = a.touches[0].clientX, onTouchEnd: (a) => {
      const r = a.changedTouches[0].clientX - (i.current ?? 0);
      Math.abs(r) > 40 && n(r < 0 ? 1 : -1);
    }, children: [o.jsx("button", { className: "vx", onClick: () => t(null), "aria-label": "關閉", children: o.jsx(rn, { size: 20 }) }), o.jsxs("div", { className: "ph-polaroid big", children: [o.jsx("span", { className: `pic ${DV(s.gradient)}`, children: o.jsx("span", { className: "ph-tag", children: s.kindLabel }) }), o.jsx("span", { className: "cap", children: s.caption })] }), e.length > 1 && o.jsxs("div", { className: "vnav", children: [o.jsx("button", { onClick: () => n(-1), "aria-label": "上一張", children: o.jsx(pr, { size: 20 }) }), o.jsxs("span", { children: [(A ?? 0) + 1, " / ", e.length] }), o.jsx("button", { onClick: () => n(1), "aria-label": "下一張", children: o.jsx(Ft, { size: 20 }) })] })] })] });
  }
  function nWA({ track: e, owner: A }) {
    const n = (I) => {
      const C = e.nodes[I];
      return C ? { x: 24 + C.x * 252, y: 24 + C.y * 150 } : null;
    }, s = e.path.map(n).filter((I) => !!I), a = s.map((I, C) => `${C ? "L" : "M"}${I.x.toFixed(1)} ${I.y.toFixed(1)}`).join(" "), r = e.path[e.path.length - 1], g = e.stops.length ? `${A}今天去過：${e.stops.map((I) => I.place).join("、")}` : `${A}今天還沒出門`;
    return o.jsxs("div", { className: "ph-track", children: [o.jsxs("svg", { viewBox: "0 0 300 210", role: "img", "aria-label": g, children: [o.jsxs("g", { className: "deco", "aria-hidden": true, children: [o.jsx("rect", { x: "14", y: "16", width: "86", height: "54", rx: "10" }), o.jsx("rect", { x: "118", y: "26", width: "64", height: "76", rx: "10" }), o.jsx("rect", { x: "200", y: "14", width: "86", height: "60", rx: "10" }), o.jsx("rect", { x: "22", y: "100", width: "72", height: "62", rx: "10" }), o.jsx("rect", { x: "196", y: "98", width: "84", height: "66", rx: "10" }), o.jsx("path", { d: "M0 86 H300 M108 0 V210 M190 0 V210 M0 176 H300" })] }), s.length > 1 && o.jsx("path", { className: "route", d: a, pathLength: 1 }), e.nodes.map((I, C) => {
      const B = n(C);
      return o.jsxs("g", { className: C === r ? "node cur" : "node", children: [o.jsx("circle", { cx: B.x, cy: B.y, r: C === r ? 7 : 5 }), o.jsx("text", { x: B.x, y: B.y + 19, textAnchor: "middle", children: I.place.slice(0, 6) })] }, I.place + C);
    })] }), e.stops.length ? o.jsx("ol", { className: "ph-stops", children: e.stops.map((I, C) => o.jsxs("li", { className: C === e.stops.length - 1 ? "cur" : "", children: [o.jsxs("span", { className: "time", children: [I.from, "–", I.to] }), o.jsxs("div", { children: [o.jsxs("div", { className: "act", children: [I.place, o.jsxs("span", { className: "place", children: [I.minutes, " 分鐘"] })] }), o.jsx("div", { className: "mood", children: I.activity })] })] }, C)) }) : o.jsx("p", { className: "ph-sub", children: "今天還沒有去哪裡。" })] });
  }
  function sWA({ wallet: e, owner: A }) {
    const t = (i) => `${Math.round(i)} 元`;
    return o.jsxs("div", { className: "ph-wallet", children: [o.jsxs("section", { children: [o.jsxs("header", { children: [o.jsx("h3", { children: "今天的花費" }), o.jsx("b", { children: t(e.total) })] }), o.jsxs("ul", { children: [e.entries.map((i, n) => o.jsxs("li", { children: [o.jsx("span", { className: "time", children: i.time }), o.jsxs("span", { className: "what", children: [i.purpose, o.jsx("small", { children: i.place })] }), o.jsx("span", { className: "amt", children: t(i.amount) })] }, n)), !e.entries.length && o.jsx("li", { className: "ph-sub", children: "今天還沒花錢。" })] })] }), o.jsxs("section", { className: "foryou", children: [o.jsxs("header", { children: [o.jsx("h3", { children: "為你花的" }), o.jsx("b", { children: t(e.forYou.total) })] }), o.jsxs("ul", { children: [e.forYou.recent.map((i, n) => o.jsxs("li", { children: [o.jsx("span", { className: "time", children: new Date(i.at).toLocaleDateString("zh-TW", { month: "numeric", day: "numeric" }) }), o.jsx("span", { className: "what", children: i.label }), o.jsx("span", { className: "amt", children: t(i.amount) })] }, n)), !e.forYou.recent.length && o.jsxs("li", { className: "ph-sub", children: [A, "還沒有為你花過錢。"] })] })] })] });
  }
  function aWA({ level: e }) {
    const A = e >= 70 ? qjA : e >= 30 ? PjA : VjA;
    return o.jsxs("span", { className: "ph-batt", "aria-label": `電量 ${e}%`, children: [e, "%", o.jsx(A, { size: 18, "aria-hidden": true })] });
  }
  function oWA({ song: e, playing: A, onToggle: t, note: i, n }) {
    return o.jsxs("li", { className: `ph-song ${A ? "on" : ""}`, children: [o.jsx("span", { className: `ph-art art-${n % 6}`, "aria-hidden": true, children: o.jsx(sT, { size: 16 }) }), o.jsx("button", { className: "ph-play", onClick: t, "aria-label": A ? `暫停 ${e.title}` : `試聽 ${e.title}`, children: A ? o.jsx(rT, { size: 18 }) : o.jsx(vQ, { size: 18 }) }), o.jsxs("div", { className: "ph-song-t", children: [o.jsx("div", { className: "t", children: e.title }), o.jsx("div", { className: "a", children: e.artist ?? "未知歌手" }), e.why && o.jsx("div", { className: "w", children: e.why }), i && o.jsx("div", { className: "n", children: i })] })] });
  }
  function rWA() {
    const { id: e = "" } = Zo(), A = Ct(), [t, i] = M.useState(null), [n, s] = M.useState(null), [a, r] = M.useState(null), [g, I] = M.useState(null), [C, B] = M.useState(false), [c, E] = M.useState(null), [d, f] = M.useState(() => Date.now()), [m, p] = M.useState(null), [y, S] = M.useState({}), b = M.useRef(null), [L, x] = M.useState(null), [J, R] = M.useState(false), Y = M.useCallback(() => {
      s(null), oA.get(`/api/characters/${e}/phone`).then(i).catch((mA) => s(mA.message));
    }, [e]);
    M.useEffect(() => {
      i(null), r(null), E(null), x(null), Y();
    }, [Y]);
    const O = !!t && !t.privacy.locked, P = t?.privacy.until ?? null;
    M.useEffect(() => {
      if (!O) return;
      let mA = true;
      return oA.get(`/api/characters/${e}/phone/extras`).then((IA) => mA && x(IA)).catch(() => {
      }), () => {
        mA = false;
      };
    }, [e, O, P]);
    const z = async (mA) => {
      if (!J) {
        R(true);
        try {
          const IA = await oA.post(`/api/characters/${e}/phone/mutual`, { on: mA });
          x((V) => V && { ...V, mutual: IA });
        } catch (IA) {
          _A.toast({ title: "沒有改成功", body: IA.message });
        } finally {
          R(false);
        }
      }
    }, q = t?.privacy.cooldownUntil ?? null;
    M.useEffect(() => {
      if (!q || q <= Date.now()) return;
      const mA = window.setInterval(() => f(Date.now()), 1e3);
      return () => window.clearInterval(mA);
    }, [q]);
    const H = M.useCallback(() => {
      b.current?.pause(), b.current = null, p(null);
    }, []);
    M.useEffect(() => H, [H]);
    const W = async () => {
      if (!C) {
        B(true);
        try {
          const mA = await oA.post(`/api/characters/${e}/privacy/request`, { target: "phone" });
          E(mA.reply || (mA.granted ? "好吧，給你看。" : "現在不太方便。")), f(Date.now()), mA.granted ? Y() : i((IA) => IA && { ...IA, privacy: mA.state });
        } catch (mA) {
          _A.toast({ title: "沒問成", body: mA.message });
        } finally {
          B(false);
        }
      }
    }, _ = async (mA, IA) => {
      if (m === mA) return H();
      H(), S((V) => ({ ...V, [mA]: "找試聽中…" }));
      try {
        const EA = (await oA.get(`/api/music/search?q=${encodeURIComponent(`${IA.title} ${IA.artist ?? ""}`.trim())}`)).find((aA) => aA.previewUrl)?.previewUrl;
        if (!EA) {
          S((aA) => ({ ...aA, [mA]: "找不到試聽" }));
          return;
        }
        const cA = new Audio(EA);
        b.current = cA, cA.onended = () => p((aA) => aA === mA ? null : aA), await cA.play(), p(mA), S((aA) => ({ ...aA, [mA]: "" }));
      } catch {
        S((V) => ({ ...V, [mA]: "找不到試聽" }));
      }
    }, nA = (mA) => {
      if (I(null), mA.state === "locked") return I(mA.hint ?? "還不能看");
      if (oA.post(`/api/characters/${e}/phone/open`, { app: mA.id }).catch(() => {
      }), mA.id === "diary") return A(`/character/${e}/diary`);
      r(mA.id);
    }, rA = t?.character.name ?? "TA", CA = q ? Math.max(0, Math.ceil((q - d) / 1e3)) : 0, BA = t?.apps.find((mA) => mA.id === a)?.label ?? "", hA = t?.schedule?.find((mA) => mA.now) ?? null;
    return o.jsxs("div", { className: "page no-tab ph-page", children: [o.jsxs("button", { className: "ph-exit", onClick: () => a ? (H(), r(null)) : A(-1), "aria-label": a ? "回到桌面" : "離開手機", children: [o.jsx(pr, { size: 20 }), a ? "桌面" : "返回"] }), o.jsxs("div", { className: "ph-device", children: [o.jsx("i", { className: "ph-key k-vol1", "aria-hidden": true }), o.jsx("i", { className: "ph-key k-vol2", "aria-hidden": true }), o.jsx("i", { className: "ph-key k-power", "aria-hidden": true }), o.jsxs("div", { className: `ph-frame wp-${t?.wallpaper ?? "ink"}`, role: "group", "aria-label": `${rA}的手機`, children: [o.jsx("div", { className: "ph-notch", "aria-hidden": true, children: o.jsx("i", { className: "cam" }) }), o.jsxs("div", { className: "ph-status", children: [o.jsx("span", { className: "ph-clock", children: t?.clock ?? "--:--" }), o.jsxs("span", { className: "ph-right", children: [o.jsx(YJA, { size: 15, "aria-hidden": true }), t && o.jsx(aWA, { level: t.battery })] })] }), n && o.jsxs("div", { className: "ph-center", children: [o.jsxs("p", { children: ["打不開", rA, "的手機。"] }), o.jsx("p", { className: "ph-sub", children: n }), o.jsx("button", { className: "ph-btn", onClick: Y, children: "再試一次" })] }), !t && !n && o.jsx("div", { className: "ph-center ph-sub", children: "開機中…" }), t && t.privacy.locked && o.jsxs("div", { className: "ph-center ph-lock", children: [o.jsx("div", { className: "ph-lock-ic", children: o.jsx(Hi, { size: 22, "aria-hidden": true }) }), o.jsx("div", { className: "ph-day", children: t.date.replaceAll("-", "/") }), o.jsx("div", { className: "ph-big", children: t.clock }), o.jsxs("p", { children: ["這是", rA, "的手機，要先問過 TA。"] }), c && o.jsxs("p", { className: "ph-reply", children: ["「", c, "」"] }), o.jsx("button", { className: "ph-btn", onClick: W, disabled: C || CA > 0, children: C ? `${rA}在想…` : CA > 0 ? `${CA} 秒後可以再問` : "向 TA 申請查看" }), o.jsx("p", { className: "ph-sub", children: "TA 答不答應，看你們的關係和 TA 現在的心情。回覆也會出現在聊天裡。" })] }), t && !t.privacy.locked && !a && o.jsxs("div", { className: "ph-desk", children: [o.jsxs("div", { className: "ph-widget", children: [o.jsxs("div", { className: "ph-w-time", children: [o.jsx("div", { className: "ph-big", children: t.clock }), o.jsx("div", { className: "ph-day", children: t.date.replaceAll("-", "/") })] }), hA && o.jsxs("div", { className: "ph-w-now", children: [o.jsx("span", { className: "k", children: "現在" }), o.jsx("span", { className: "v", children: hA.activity }), hA.place && o.jsxs("span", { className: "p", children: ["＠", hA.place] })] })] }), c && o.jsxs("p", { className: "ph-reply", children: ["「", c, "」"] }), o.jsx("div", { className: "ph-grid", children: t.apps.filter((mA) => mA.state !== "soon").map((mA) => o.jsxs("button", { className: `ph-app ${mA.state}`, onClick: () => nA(mA), "aria-label": mA.state === "locked" ? `${mA.label}（還沒解鎖）` : mA.label, children: [o.jsxs("span", { className: `ph-ic ic-${mA.id}`, children: [yV[mA.id], mA.state === "locked" && o.jsx("span", { className: "ph-badge", "aria-hidden": true, children: o.jsx(Hi, { size: 11 }) })] }), o.jsx("span", { className: "ph-label", children: mA.label })] }, mA.id)) }), g && o.jsxs("p", { className: "ph-hint", role: "status", children: [o.jsx(Hi, { size: 13, "aria-hidden": true }), " ", g] }), L?.mutual.available && o.jsxs("div", { className: "ph-mutual", children: [o.jsxs("div", { children: [o.jsx("b", { children: "互相開放手機" }), o.jsxs("span", { children: [rA, "知道你會看，也不會介意。"] })] }), o.jsx(Ci, { on: L.mutual.on, onChange: (mA) => {
      z(mA);
    }, label: "互相開放手機" })] }), t.privacy.enabled && t.privacy.until && o.jsxs("p", { className: "ph-sub ph-until", children: [rA, "答應讓你看到 ", new Date(t.privacy.until).toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit" })] })] }), t && !t.privacy.locked && a && o.jsxs("div", { className: `ph-screen app-${a}`, children: [o.jsxs("div", { className: "ph-app-head", children: [o.jsx("span", { className: `ph-ic sm ic-${a}`, "aria-hidden": true, children: yV[a] }), o.jsx("h2", { children: BA })] }), a === "search" && o.jsxs("div", { className: "ph-searchbar", "aria-hidden": true, children: [o.jsx(Yl, { size: 15 }), " 搜尋"] }), a === "schedule" && o.jsxs("ol", { className: "ph-timeline", children: [(t.schedule ?? []).map((mA, IA) => o.jsxs("li", { className: mA.now ? "now" : "", children: [o.jsx("span", { className: "time", children: mA.time }), o.jsxs("div", { className: "body", children: [o.jsxs("div", { className: "act", children: [mA.activity, mA.place && o.jsxs("span", { className: "place", children: ["＠", mA.place] }), mA.now && o.jsx("span", { className: "tagnow", children: "現在" }), mA.busy && o.jsx("span", { className: "tagbusy", children: "在忙" })] }), mA.mood && o.jsxs("div", { className: "mood", children: ["心情：", mA.mood] }), mA.inner && o.jsxs("div", { className: "inner", children: ["「", mA.inner, "」"] })] })] }, IA)), !t.schedule?.length && o.jsx("li", { className: "ph-sub", children: "今天沒有排行程。" })] }), a === "memo" && o.jsxs("div", { className: "ph-memos", children: [(t.day?.memos ?? []).map((mA, IA) => o.jsxs("article", { children: [o.jsx("h3", { children: mA.title }), o.jsx("p", { children: mA.body })] }, IA)), !t.day?.memos.length && o.jsx("p", { className: "ph-sub", children: "備忘錄是空的。" })] }), a === "search" && o.jsxs("ul", { className: "ph-searches", children: [(t.day?.searches ?? []).map((mA, IA) => o.jsxs("li", { children: [o.jsx(Yl, { size: 14, "aria-hidden": true }), mA] }, IA)), !t.day?.searches.length && o.jsx("li", { className: "ph-sub", children: "沒有搜尋紀錄。" })] }), a === "music" && o.jsxs("ul", { className: "ph-songs", children: [(t.day?.playlist ?? []).map((mA, IA) => o.jsx(oWA, { n: IA, song: mA, playing: m === IA, onToggle: () => {
      _(IA, mA);
    }, note: y[IA] || null }, IA)), !t.day?.playlist.length && o.jsx("li", { className: "ph-sub", children: "最近沒在聽歌。" })] }), (a === "chatlog" || a === "photos" || a === "track" || a === "wallet") && !L && o.jsx("p", { className: "ph-sub", children: "讀取中…" }), a === "chatlog" && L && (L.chats ? o.jsx(tWA, { chats: L.chats, owner: rA }) : o.jsx("p", { className: "ph-sub", children: "現在還看不到。" })), a === "photos" && L && (L.photos ? o.jsx(iWA, { photos: L.photos }) : o.jsx("p", { className: "ph-sub", children: "現在還看不到。" })), a === "track" && L && (L.track ? o.jsx(nWA, { track: L.track, owner: rA }) : o.jsx("p", { className: "ph-sub", children: "現在還看不到。" })), a === "wallet" && L && (L.wallet ? o.jsx(sWA, { wallet: L.wallet, owner: rA }) : o.jsx("p", { className: "ph-sub", children: "現在還看不到。" }))] }), o.jsx("div", { className: "ph-homebar", "aria-hidden": true }), o.jsx("i", { className: "ph-glare", "aria-hidden": true })] })] })] });
  }
  function xWA() {
    try {
      const e = localStorage.getItem(_oA);
      return e === "backdrop" || e === "wallpaper" ? e : "scene";
    } catch {
      return "scene";
    }
  }
  function CR(e) {
    return e === "player" ? "我的" : e?.startsWith("ui:") ? "風格" : "官方";
  }
  function MV(e, A) {
    const t = e.getContext("2d");
    if (!t) return;
    const i = e.width, n = e.height, s = i / Math.max(1, e.clientWidth), a = getComputedStyle(document.documentElement), r = a.getPropertyValue("--accent").trim() || "#6fb4ff", g = a.getPropertyValue("--accent-2").trim() || "#9d8cff", I = a.getPropertyValue("--bg").trim() || "#0a1330";
    t.setTransform(1, 0, 0, 1, 0, 0);
    const C = t.createLinearGradient(0, 0, i, n);
    C.addColorStop(0, I), C.addColorStop(0.5, r), C.addColorStop(1, g), t.fillStyle = C, t.fillRect(0, 0, i, n);
    const B = ["#ff4d6d", "#ffb703", "#06d6a0", "#118ab2", "#8338ec"], c = 26 * s;
    for (let d = 0; d * c < i + n; d++) t.fillStyle = B[d % B.length], t.globalAlpha = 0.55, t.beginPath(), t.moveTo(d * c * 2, 0), t.lineTo(d * c * 2 + c, 0), t.lineTo(d * c * 2 + c - n * 0.5, n), t.lineTo(d * c * 2 - n * 0.5, n), t.fill();
    t.globalAlpha = 0.6, t.strokeStyle = "#ffffff", t.lineWidth = Math.max(1, s);
    const E = 22 * s;
    t.beginPath();
    for (let d = 0; d < i; d += E) t.moveTo(d + 0.5, 0), t.lineTo(d + 0.5, n);
    for (let d = 0; d < n; d += E) t.moveTo(0, d + 0.5), t.lineTo(i, d + 0.5);
    t.stroke(), t.globalAlpha = 0.9;
    for (let d = 0; d < 4; d++) {
      const f = i * (0.2 + 0.6 * (0.5 + 0.5 * Math.sin(A / 1700 + d * 1.7))), m = n * (0.2 + 0.6 * (0.5 + 0.5 * Math.cos(A / 2300 + d * 2.1)));
      t.fillStyle = ["#ffffff", "#ff4d6d", "#06d6a0", "#ffd166"][d], t.beginPath(), t.arc(f, m, (16 + d * 6) * s, 0, Math.PI * 2), t.fill();
    }
    t.globalAlpha = 1, t.fillStyle = "#ffffff", t.font = `700 ${30 * s}px system-ui, sans-serif`, t.fillText("WARMTH 餘溫", 18 * s, n - 64 * s), t.font = `500 ${14 * s}px system-ui, sans-serif`, t.fillText("液態玻璃 · 折射測試 · 細線 0123456789", 18 * s, n - 40 * s);
  }
  function GWA(e) {
    return e && /^(\/uploads\/|blob:|data:image\/)/.test(e) ? e : null;
  }
  function UWA() {
    const e = goA(), A = fT(), t = GWA(Lt((V) => V.boot?.user.chatBackground)), [i, n] = M.useState(xWA), [s, a] = M.useState(true), [r, g] = M.useState(null), [I, C] = M.useState(""), [B, c] = M.useState(null), [E, d] = M.useState(null), f = M.useRef(null), m = M.useRef(null), p = M.useRef(null), y = M.useRef(null), S = M.useRef({ x: -1, y: -1 }), b = M.useRef(null), [L, x] = M.useState(null), J = DoA(i === "backdrop"), R = i === "backdrop" ? J : L, Y = e.material, O = e.draft, P = Y?.mode ?? "auto", z = (V) => {
      n(V);
      try {
        localStorage.setItem(_oA, V);
      } catch {
      }
    };
    M.useEffect(() => {
      if (i !== "scene") return;
      const V = m.current;
      if (!V) return;
      const EA = new l1A(V, "#000000"), cA = () => {
        const te = Math.min(2, window.devicePixelRatio || 1);
        V.width = Math.max(1, Math.round(V.clientWidth * te)), V.height = Math.max(1, Math.round(V.clientHeight * te)), MV(V, performance.now()), EA.bump();
      };
      cA();
      const aA = new ResizeObserver(cA);
      aA.observe(V), x(EA);
      const xA = s && !A.reducedMotion && !A.lite ? gg.addAnimator((te) => {
        MV(V, te), EA.bump();
      }) : () => {
      };
      return () => {
        xA(), aA.disconnect(), EA.dispose(), x(null);
      };
    }, [i, s, A.reducedMotion, A.lite]), M.useEffect(() => {
      if (i !== "wallpaper" || !r) return;
      const V = p.current, EA = f.current;
      if (!V || !EA) return;
      const cA = new I1A(V, EA, "#000000");
      return x(cA), () => {
        cA.dispose(), x(null);
      };
    }, [i, r]), M.useEffect(() => () => {
      r?.startsWith("blob:") && r !== t && URL.revokeObjectURL(r);
    }, [r, t]), M.useEffect(() => {
      const V = f.current, EA = y.current;
      !V || !EA || S.current.x >= 0 || (S.current = { x: Math.round((V.clientWidth - EA.offsetWidth) / 2), y: Math.round((V.clientHeight - EA.offsetHeight) / 2) - 24 }, EA.style.transform = `translate(${S.current.x}px, ${S.current.y}px)`);
    }, []), M.useEffect(() => {
      gg.resetStats();
      const V = window.setInterval(() => d(gg.stats()), 500);
      return () => window.clearInterval(V);
    }, [i, P]);
    const q = (V, EA) => {
      const cA = f.current, aA = y.current;
      if (!cA || !aA) return;
      const dA = Math.round(Math.min(Math.max(0, V), cA.clientWidth - aA.offsetWidth)), xA = Math.round(Math.min(Math.max(0, EA), cA.clientHeight - aA.offsetHeight));
      S.current = { x: dA, y: xA }, aA.style.transform = `translate(${dA}px, ${xA}px)`, gg.invalidateAll();
    }, H = (V) => {
      const EA = f.current?.getBoundingClientRect();
      EA && (b.current = { dx: V.clientX - EA.left - S.current.x, dy: V.clientY - EA.top - S.current.y, id: V.pointerId }, V.currentTarget.setPointerCapture(V.pointerId));
    }, W = (V) => {
      const EA = b.current, cA = f.current?.getBoundingClientRect();
      !EA || EA.id !== V.pointerId || !cA || q(V.clientX - cA.left - EA.dx, V.clientY - cA.top - EA.dy);
    }, _ = () => {
      b.current = null;
    }, nA = (V) => {
      const EA = V.shiftKey ? 32 : 8, aA = { ArrowLeft: [-EA, 0], ArrowRight: [EA, 0], ArrowUp: [0, -EA], ArrowDown: [0, EA] }[V.key];
      aA && (V.preventDefault(), q(S.current.x + aA[0], S.current.y + aA[1]));
    }, rA = (V, EA) => ZI.setDraft({ ...O, tokens: { ...O.tokens, [V]: EA } }), CA = (V) => {
      const EA = O.materials["glass.card"]?.props ?? {};
      ZI.setDraft({ ...O, materials: { ...O.materials, "glass.card": { kind: "glass", props: { ...EA, mode: V } } } });
    }, BA = e.snapshot?.sources ?? {}, hA = BA["material:glass.card.mode"], mA = (V) => {
      V && (C(V.name), g(URL.createObjectURL(V)));
    }, IA = M.useMemo(() => {
      if (!B) return "…";
      const V = E ? `${E.fps} fps` : "— fps", EA = E && E.p95 > 0 ? ` · 繪製 p50 ${E.p50.toFixed(1)}ms／p95 ${E.p95.toFixed(1)}ms` : "";
      return `backend ${B.backend} · ${B.label} · ${V}${B.backend === "webgl" ? EA : ""}`;
    }, [B, E]);
    return o.jsxs("div", { className: "page no-tab glass-lab", children: [o.jsx(ai, { title: "玻璃實驗室", meta: "液態玻璃材質" }), o.jsxs("div", { className: "page-pad", children: [o.jsxs("div", { ref: f, className: `lab-stage src-${i}`, children: [i === "scene" && o.jsx("canvas", { ref: m, className: "lab-scene" }), i === "wallpaper" && (r ? o.jsx("img", { ref: p, className: "lab-wall", src: r, alt: "桌布預覽", draggable: false }) : o.jsxs("p", { className: "lab-empty small", children: ["還沒有桌布：在下面選一張圖片", t ? "，或用聊天背景" : "", "。沒有來源時玻璃會降級成毛玻璃。"] })), o.jsxs("div", { ref: y, className: "glass-host lab-card", style: { borderRadius: Y ? Y.radius.map((V) => `${V}px`).join(" ") : void 0 }, tabIndex: 0, role: "group", "aria-label": "玻璃卡片（可拖動，方向鍵移動）", onPointerDown: H, onPointerMove: W, onPointerUp: _, onPointerCancel: _, onKeyDown: nA, children: [o.jsx(yoA, { material: Y, provider: R, env: A, chip: "tl", onStatus: c }), o.jsxs("div", { className: "lab-card-body", children: [o.jsx("b", { children: "液態玻璃" }), o.jsx("span", { className: "small", children: "拖動卡片，看後面的圖樣怎麼折射" })] })] }), o.jsxs("div", { className: "lab-hud", role: "status", children: [o.jsx("div", { children: IA }), B && B.reason !== "ok" && o.jsx("div", { className: "why", children: B.detail }), B?.backend === "webgl" && i === "backdrop" && o.jsx("div", { className: "why", children: "只取樣 App 背景層（底色依 CSS 重繪＋粒子 canvas），不含頁面上的其他元素" })] })] }), o.jsx("div", { className: "section-title", children: "取樣來源" }), o.jsx(fs, { value: i, options: FWA, onChange: z }), i === "scene" && o.jsxs("div", { className: "lab-row", children: [o.jsxs("span", { className: "grow", children: ["場景動畫", A.reducedMotion || A.lite ? "（減少動態或省電時不動）" : ""] }), o.jsx(Ci, { on: s, label: "場景動畫", onChange: a })] }), i === "wallpaper" && o.jsxs("div", { className: "lab-wall-pick", children: [o.jsxs("label", { className: "btn sm", children: ["選擇圖片", o.jsx("input", { type: "file", accept: "image/*", hidden: true, "data-testid": "lab-wall-file", onChange: (V) => mA(V.target.files?.[0]) })] }), t && o.jsx("button", { className: "btn sm", onClick: () => (C("聊天背景"), g(t)), children: "用聊天背景" }), o.jsx("span", { className: "small muted", children: I ? `目前：${I}` : "只在這台裝置預覽，不會上傳" })] }), o.jsx("div", { className: "section-title", children: "渲染後端" }), o.jsx(fs, { value: P, options: RWA, onChange: CA }), o.jsxs("p", { className: "small muted lab-note", children: ["自動：有可取樣來源且支援 WebGL 時用 WebGL 折射；省電、減少動態、沒有來源、來源跨網域或 WebGL 出錯時改用毛玻璃或純色，並標示原因。（", CR(hA), "）"] }), o.jsx("div", { className: "section-title", children: "材質參數" }), o.jsxs("div", { className: "lab-sliders", children: [vWA.map((V) => {
      const EA = Y ? Y[V.field] : 0, cA = Array.isArray(EA) ? EA[0] : EA;
      return o.jsxs("label", { className: "lab-slider", children: [o.jsx("span", { className: "t", children: V.label }), o.jsx("input", { type: "range", min: V.range[0], max: V.range[1], step: V.step, value: cA, "aria-label": V.label, "data-token": V.token, onChange: (aA) => rA(V.token, Number(aA.target.value)) }), o.jsxs("span", { className: "v", children: [Number(cA.toFixed(2)), V.unit, o.jsx("i", { className: `tag ${BA[V.token] === "player" ? "mine" : ""}`, children: CR(BA[V.token]) })] })] }, V.token);
    }), o.jsxs("label", { className: "lab-slider", children: [o.jsx("span", { className: "t", children: "染色" }), o.jsx("input", { type: "color", value: Y?.tint ?? "#ffffff", "aria-label": "染色顏色", onChange: (V) => rA("color.glassTint", V.target.value) }), o.jsxs("span", { className: "v", children: [Y?.tint, o.jsx("i", { className: `tag ${BA["color.glassTint"] === "player" ? "mine" : ""}`, children: CR(BA["color.glassTint"]) })] })] })] }), e.errors.length > 0 && o.jsxs("div", { className: "err-box", style: { marginTop: 12 }, children: ["設定有誤，沿用上一個可用的設定：", o.jsx("div", { className: "hint", children: e.errors.slice(0, 3).join("；") })] }), !ZI.persisted() && o.jsx("p", { className: "small muted", children: "這台裝置不能存設定，只在這次有效。" }), o.jsx("div", { className: "section-title", children: "套用到頁面" }), o.jsxs("div", { className: "lab-row", children: [o.jsxs("span", { className: "grow", children: ["「我」頁頂部的個人卡片使用玻璃", o.jsx("span", { className: "small muted", style: { display: "block" }, children: "取樣 App 背景層；沒有來源或省電時是毛玻璃" })] }), o.jsx(Ci, { on: O.surfaces.meProfileCard, label: "「我」頁頂部的個人卡片使用玻璃", onChange: (V) => ZI.setDraft({ ...O, surfaces: { meProfileCard: V } }) })] }), o.jsxs("button", { className: "btn block lab-reset", onClick: () => ZI.reset(), children: [o.jsx(Mb, { size: 15 }), " 恢復官方"] }), o.jsx("p", { className: "small muted lab-note", children: "預設值跟著介面風格；這裡的調整只存在這台裝置。" })] })] });
  }
  return {OHA, _HA, UWA, ZHA, qHA, WHA, rWA, oV};
}
