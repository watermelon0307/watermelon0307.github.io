// Classic ANGEL.NET reuses the shell account, event source and local API.
export const inputs = "BJA CaA Ct FJA Ft Jn KC Lt M Mc Mr Ol RQ Sr Tl Vl XsA Yl _A dM eT fa ia jJA o oA pC rn uaA up validateAngelBackup wr";
export function create({BJA, CaA, Ct, FJA, Ft, Jn, KC, Lt, M, Mc, Mr, Ol, RQ, Sr, Tl, Vl, XsA, Yl, _A, dM, eT, fa, ia, jJA, o, oA, pC, rn, uaA, up, validateAngelBackup, wr}) {
  const CG = M.createContext(null);
  function Mn() {
    const e = M.useContext(CG);
    if (!e) throw new Error("useAngel 要在 AngelShell 裡用");
    return e;
  }
  const CoA = "yw_angel_theme";
  function OOA() {
    try {
      return localStorage.getItem(CoA) === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  }
  function HOA(e) {
    try {
      localStorage.setItem(CoA, e);
    } catch {
    }
  }
  function _OA(e) {
    const A = [];
    let t = 0;
    for (const i of e.matchAll(/#([\p{L}\p{N}_]{1,20})/gu)) i.index > t && A.push({ text: e.slice(t, i.index) }), A.push({ text: i[0], tag: i[1] }), t = i.index + i[0].length;
    return t < e.length && A.push({ text: e.slice(t) }), A;
  }
  function Oo({ who: e, size: A, onClick: t }) {
    const i = `an-avatar${A ? ` ${A}` : ""}`, n = e.avatar ? void 0 : { background: `linear-gradient(135deg, ${e.colors[1]}, ${e.colors[0]})` }, s = e.avatar ? o.jsx("img", { src: e.avatar, alt: "" }) : o.jsx("span", { "aria-hidden": true, children: e.emoji || e.name.slice(0, 1) });
    return t ? o.jsx("button", { className: i, style: n, onClick: t, "aria-label": `${e.name}的主頁`, children: s }) : o.jsx("span", { className: i, style: n, children: s });
  }
  function WOA() {
    return o.jsx("span", { className: "an-logo", "aria-hidden": true, children: o.jsxs("svg", { viewBox: "0 0 40 40", fill: "none", stroke: "currentColor", strokeWidth: "1.4", children: [o.jsx("ellipse", { cx: "20", cy: "7", rx: "7", ry: "3" }), o.jsx("path", { d: "M20 13v18M14 20h12M17 26Q7 28 3 12Q14 16 18 22M23 26Q33 28 37 12Q26 16 22 22M6 18l8 5m20-5-8 5" }), o.jsx("path", { d: "m20 29 3 5-3 4-3-4z" })] }) });
  }
  function KOA() {
    return o.jsxs("svg", { className: "an-heroart", viewBox: "0 0 340 170", "aria-hidden": true, children: [o.jsx("defs", { children: o.jsxs("linearGradient", { id: "an-wing", x2: "1", y2: "1", children: [o.jsx("stop", { stopColor: "#fff" }), o.jsx("stop", { offset: ".5", stopColor: "#c5aaff" }), o.jsx("stop", { offset: "1", stopColor: "#a1f4ff" })] }) }), o.jsxs("g", { fill: "none", stroke: "#fff", opacity: ".8", children: [o.jsx("circle", { cx: "215", cy: "85", r: "72" }), o.jsx("circle", { cx: "215", cy: "85", r: "63", strokeDasharray: "2 5" }), o.jsx("path", { d: "M0 85H340M215 0v170", strokeDasharray: "2 8" }), o.jsx("ellipse", { cx: "215", cy: "35", rx: "30", ry: "9", strokeWidth: "2" })] }), o.jsxs("g", { fill: "url(#an-wing)", stroke: "#fff", strokeWidth: "1.4", children: [o.jsx("path", { d: "M206 92Q158 30 75 26Q105 90 180 108L112 82Q145 133 205 129Z" }), o.jsx("path", { d: "M224 92Q272 30 333 26Q319 90 250 108L311 82Q281 133 225 129Z" }), o.jsx("path", { d: "m215 57 21 38-21 39-21-39z" })] }), o.jsx("g", { stroke: "#fff", strokeWidth: "1.5", children: o.jsx("path", { d: "M84 128v16m-8-8h16M304 18v12m-6-6h12M273 143v14m-7-7h14" }) }), o.jsx("text", { x: "215", y: "158", fill: "#7362ae", fontSize: "8", textAnchor: "middle", letterSpacing: "3", fontFamily: "ui-monospace, monospace", children: "HALO SIGNAL / 01" })] });
  }
  const ZOA = [[200, 155], [226, 178], [205, 188], [275, 142], [300, 159], [279, 176], [336, 166], [361, 187], [334, 198]];
  function uoA({ kind: e }) {
    return e === "cafe" ? o.jsx("div", { className: "an-art", role: "img", "aria-label": "示範插圖：咖啡廳", children: o.jsxs("svg", { viewBox: "0 0 600 245", children: [o.jsx("defs", { children: o.jsxs("linearGradient", { id: "an-cafebg", children: [o.jsx("stop", { stopColor: "#f3d8e7" }), o.jsx("stop", { offset: "1", stopColor: "#ccebdc" })] }) }), o.jsx("rect", { width: "600", height: "245", fill: "url(#an-cafebg)" }), o.jsx("circle", { cx: "495", cy: "38", r: "90", fill: "#fff", opacity: ".25" }), o.jsx("path", { d: "M0 177Q300 150 600 180V245H0", fill: "#e8d5ca" }), o.jsx("ellipse", { cx: "285", cy: "195", rx: "166", ry: "31", fill: "#fff9f5", stroke: "#d5bdbd", strokeWidth: "3" }), o.jsxs("g", { fill: "#a6d9bd", stroke: "#729e86", strokeWidth: "2", children: [o.jsx("circle", { cx: "216", cy: "171", r: "39" }), o.jsx("circle", { cx: "285", cy: "160", r: "41" }), o.jsx("circle", { cx: "349", cy: "181", r: "37" })] }), o.jsx("g", { fill: "#755151", children: ZOA.map(([A, t]) => o.jsx("circle", { cx: A, cy: t, r: "5" }, `${A}-${t}`)) }), o.jsx("path", { d: "M436 103h67l-6 62q-29 17-55 0z", fill: "#fff8f1", stroke: "#c5aeb2", strokeWidth: "2" }), o.jsx("ellipse", { cx: "469", cy: "103", rx: "34", ry: "9", fill: "#b99171" }), o.jsx("path", { d: "M502 116q42-8 21 24-8 10-23 7", fill: "none", stroke: "#fff8f1", strokeWidth: "9" }), o.jsx("text", { x: "28", y: "34", fill: "#775b7e", fontSize: "12", fontFamily: "monospace", letterSpacing: "3", children: "CAFÉ / 001" }), o.jsx("path", { d: "M72 66v24M60 78h24M558 43v18M549 52h18", stroke: "white", strokeWidth: "2" })] }) }) : o.jsx("div", { className: "an-art", role: "img", "aria-label": "示範插圖：電子天使", children: o.jsxs("svg", { viewBox: "0 0 600 245", children: [o.jsx("defs", { children: o.jsxs("linearGradient", { id: "an-angbg", children: [o.jsx("stop", { stopColor: "#ecd2fc" }), o.jsx("stop", { offset: ".5", stopColor: "#bcb6ff" }), o.jsx("stop", { offset: "1", stopColor: "#a9eff8" })] }) }), o.jsx("rect", { width: "600", height: "245", fill: "url(#an-angbg)" }), o.jsxs("g", { fill: "none", stroke: "white", opacity: ".6", children: [o.jsx("circle", { cx: "300", cy: "122", r: "100" }), o.jsx("circle", { cx: "300", cy: "122", r: "112", strokeDasharray: "3 7" }), o.jsx("path", { d: "M0 122h600M300 0v245", strokeDasharray: "3 8" })] }), o.jsx("ellipse", { cx: "300", cy: "51", rx: "43", ry: "12", stroke: "white", strokeWidth: "3", fill: "none" }), o.jsxs("g", { fill: "#fff", fillOpacity: ".73", stroke: "#fff", strokeWidth: "1.5", children: [o.jsx("path", { d: "M289 135Q235 58 106 45Q130 135 270 170Q182 153 139 115Q189 187 290 185Z" }), o.jsx("path", { d: "M311 135Q365 58 494 45Q470 135 330 170Q418 153 461 115Q411 187 310 185Z" })] }), o.jsx("path", { d: "m300 76 27 53-27 56-27-56z", fill: "#fff", fillOpacity: ".8", stroke: "#8c85d8", strokeWidth: "1.5" }), o.jsx("path", { d: "M300 76v109m-27-56h54", stroke: "#a49ae5" }), o.jsx("text", { x: "24", y: "28", fill: "#6553a0", fontSize: "11", fontFamily: "monospace", letterSpacing: "3", children: "E-ANGEL / COVER STUDY" }), o.jsx("text", { x: "300", y: "225", textAnchor: "middle", fill: "#5f5199", fontFamily: "monospace", fontSize: "13", letterSpacing: "6", children: "H A L O . E X E" })] }) });
  }
  const iR = 9, qOA = M.forwardRef(function({ onPosted: A }, t) {
    const { home: i, who: n, toast: s } = Mn(), [a, r] = M.useState(""), [g, I] = M.useState(i.categories[0]?.id ?? ""), [C, B] = M.useState(""), [c, E] = M.useState([]), [d, f] = M.useState(false), m = async (y) => {
      if (!y?.length || d) return;
      const S = iR - c.length;
      y.length > S && s("最多 9 張，多的沒有加進來"), f(true);
      try {
        for (const b of [...y].slice(0, S)) {
          const L = new FormData();
          L.append("file", await Ol(b, Tl.photo));
          const x = await oA.upload("/api/upload", L);
          E((J) => J.length < iR ? [...J, x.url] : J);
        }
      } catch (b) {
        s(`圖片沒傳上去：${b.message}`);
      } finally {
        f(false);
      }
    }, p = async (y) => {
      if (y.preventDefault(), !(!a.trim() && !c.length)) try {
        await oA.post("/api/posts", { content: a.trim(), images: c, category: g, art: C || null }), r(""), E([]), B(""), s("貼文已發布到 ANGEL.NET"), A();
      } catch (S) {
        s(`沒發出去：${S.message}`);
      }
    };
    return o.jsxs("form", { className: "an-glass an-compose", onSubmit: (y) => {
      p(y);
    }, children: [o.jsxs("div", { className: "an-flex", style: { alignItems: "flex-start" }, children: [o.jsx(Oo, { who: n("user", "user") }), o.jsx("textarea", { ref: t, value: a, maxLength: 1e3, onChange: (y) => r(y.target.value), placeholder: "分享你的日常、創作或想法…", "aria-label": "貼文內容" })] }), c.length > 0 && o.jsx("div", { className: "an-thumbs", children: c.map((y, S) => o.jsxs("div", { children: [o.jsx("img", { src: y, alt: `第 ${S + 1} 張` }), o.jsx("button", { type: "button", "aria-label": `移除第 ${S + 1} 張圖`, onClick: () => E((b) => b.filter((L) => L !== y)), children: o.jsx(rn, { size: 12 }) })] }, y)) }), o.jsxs("div", { className: "an-between an-tools", children: [o.jsxs("div", { className: "an-flex an-wrap", style: { gap: 6 }, children: [o.jsx("select", { className: "an-field", value: g, onChange: (y) => I(y.target.value), "aria-label": "貼文分類", children: i.categories.map((y) => o.jsx("option", { value: y.id, children: y.label }, y.id)) }), o.jsxs("select", { className: "an-field", value: C, onChange: (y) => B(y.target.value), "aria-label": "附加示範插圖", children: [o.jsx("option", { value: "", children: "無插圖" }), o.jsx("option", { value: "cafe", children: "咖啡廳" }), o.jsx("option", { value: "angel", children: "電子天使" })] }), o.jsxs("label", { className: "an-attach", children: [o.jsx(KC, { size: 15, strokeWidth: 1.7, "aria-hidden": true }), " ", o.jsx("span", { children: d ? "上傳中…" : c.length ? `已選 ${c.length} 張` : "上傳圖片" }), o.jsx("input", { type: "file", accept: "image/png,image/jpeg,image/webp,image/gif", multiple: true, "aria-label": "上傳貼文圖片", disabled: d || c.length >= iR, onChange: (y) => {
      m(y.target.files).finally(() => y.target.value = "");
    } })] })] }), o.jsx("button", { className: "an-primary", disabled: !a.trim() && !c.length || d, children: "發布" })] })] });
  });
  function nR({ text: e }) {
    const A = Ct();
    return o.jsx(o.Fragment, { children: _OA(e).map((t, i) => t.tag ? o.jsx("button", { className: "an-taglink", onClick: () => A(`/feed/explore?q=${encodeURIComponent(t.tag)}`), children: t.text }, i) : o.jsx("span", { children: t.text }, i)) });
  }
  async function sV(e, A, t, postId) {
    try {
      await navigator.clipboard.writeText(e), A("已複製貼文文字");
    } catch {
      t({ postId, title: "分享貼文", body: o.jsxs(o.Fragment, { children: [o.jsx("textarea", { className: "an-field", rows: 5, readOnly: true, value: e, "aria-label": "貼文文字" }), o.jsx("p", { className: "an-muted", children: "請手動選取並複製文字。" })] }) });
    }
  }
  function BoA({ p: e, onChange: A, marked: t }) {
    const i = Ct(), { who: n, showImages: s, toast: a, modal: r } = Mn(), [g, I] = M.useState(false), [C, B] = M.useState(""), [c, E] = M.useState(null), d = n(e.authorType, e.authorId), f = e.likes.includes("user"), m = e.authorType === "user", p = (b, L) => {
      n(b, L).linkable && i(b === "user" ? "/feed/me" : `/feed/u/${L}`);
    }, y = async (b) => {
      b.preventDefault(), C.trim() && (await oA.post(`/api/posts/${e.id}/comments`, { content: C.trim(), replyTo: c?.id ?? null }), B(""), E(null), A());
    }, S = () => r({ postId: e.id, title: "貼文操作", body: o.jsxs("div", { className: "an-flex an-wrap", children: [o.jsx("button", { className: "an-soft", onClick: () => (r(null), void sV(`${d.name}：${e.content}`, a, r, e.id)), children: "複製貼文" }), o.jsx("button", { className: "an-soft", onClick: () => {
      oA.post(`/api/angel/posts/${e.id}/share`, { text: "" }).then(() => (r(null), a("已轉發到你的主頁"), A()));
    }, children: "轉發到我的主頁" }), m && o.jsxs(o.Fragment, { children: [o.jsx("button", { className: "an-soft", onClick: () => r({ postId: e.id, title: "編輯貼文", body: o.jsx(VOA, { id: e.id, text: e.content, onDone: A }) }), children: "編輯" }), o.jsx("button", { className: "an-soft danger", onClick: () => r({ postId: e.id, title: "刪除貼文？", body: o.jsxs(o.Fragment, { children: [o.jsx("p", { children: "此操作會移除貼文及其留言。" }), o.jsx("button", { className: "an-primary", onClick: () => {
      oA.del(`/api/posts/${e.id}`).then(() => (r(null), a("已刪除貼文"), A()));
    }, children: "確認刪除" })] }) }), children: "刪除貼文" })] })] }) });
    return o.jsxs("article", { className: "an-glass an-post", children: [o.jsxs("div", { className: "an-flex", children: [o.jsx(Oo, { who: d, onClick: d.linkable ? () => p(e.authorType, e.authorId) : void 0 }), o.jsxs("div", { className: "an-grow", children: [o.jsx("button", { className: "an-name", onClick: () => p(e.authorType, e.authorId), disabled: !d.linkable, children: d.name }), " ", d.kind === "character" && o.jsx("span", { className: "an-tag", children: "TA" }), o.jsxs("div", { className: "an-muted", children: [d.handle ? `@${d.handle} · ` : "", Mr(e.createdAt), e.mood ? ` · ${e.mood}` : ""] })] }), o.jsx("button", { className: "an-action", "aria-label": "貼文選單", onClick: S, children: o.jsx(eT, { size: 19, strokeWidth: 1.7 }) })] }), e.content && o.jsx("div", { className: "an-posttext", children: o.jsx(nR, { text: e.content }) }), e.repost && o.jsxs("div", { className: "an-repost", children: [o.jsxs("div", { className: "an-muted an-flex", style: { gap: 4 }, children: [o.jsx(FJA, { size: 13 }), " 轉發自 ", n(e.repost.authorType, e.repost.authorId).name] }), o.jsx("div", { className: "an-posttext", style: { margin: "4px 0 0" }, children: o.jsx(nR, { text: e.repost.content }) })] }), e.images.length > 0 ? o.jsx("div", { className: `mo-grid n${Math.min(e.images.length, 9)} an-imgs`, children: e.images.map((b, L) => o.jsx("button", { className: "mo-cell", "aria-label": `看第 ${L + 1} 張圖，共 ${e.images.length} 張`, onClick: () => s(e.images, L, e.id), children: o.jsx("img", { src: b, alt: "使用者上傳的貼文圖片", loading: "lazy" }) }, b + L)) }) : e.art && o.jsx(uoA, { kind: e.art }), o.jsxs("div", { className: "an-actions", children: [o.jsxs("button", { className: `an-action${f ? " on" : ""}`, "aria-label": "按讚", "aria-pressed": f, onClick: () => {
      oA.post(`/api/posts/${e.id}/like`).then(A);
    }, children: [o.jsx(wr, { size: 19, strokeWidth: 1.7, fill: f ? "currentColor" : "none" }), " ", e.likes.length] }), o.jsxs("button", { className: "an-action", "aria-expanded": g, "aria-label": "留言", onClick: () => I(!g), children: [o.jsx(Sr, { size: 19, strokeWidth: 1.7 }), " ", e.comments.length] }), o.jsxs("button", { className: "an-action", onClick: () => {
      sV(`${d.name}：${e.content}`, a, r, e.id);
    }, children: [o.jsx(jJA, { size: 18, strokeWidth: 1.7 }), " 分享"] }), o.jsx("button", { className: `an-action an-last${e.saved ? " saved" : ""}`, "aria-label": "收藏", "aria-pressed": !!e.saved, onClick: () => {
      oA.post(`/api/angel/posts/${e.id}/save`).then((b) => (a(b.saved ? "已收藏" : "已取消收藏"), A()));
    }, children: o.jsx(XsA, { size: 19, strokeWidth: 1.7, fill: e.saved ? "currentColor" : "none" }) })] }), g && o.jsxs("div", { className: "an-commentbox", children: [e.comments.length ? e.comments.map((b) => {
      const L = n(b.authorType, b.authorId), x = b.replyTo ? e.comments.find((J) => J.id === b.replyTo) : null;
      return o.jsxs("div", { className: `an-comment${t?.has(b.id) ? " to-me" : ""}`, children: [o.jsx(Oo, { who: L, size: "sm", onClick: L.linkable ? () => p(b.authorType, b.authorId) : void 0 }), o.jsxs("div", { className: "an-grow", children: [o.jsxs("p", { children: [o.jsx("b", { children: L.name }), " ", b.authorType === "npc" ? o.jsx("span", { className: "an-tag", children: "TA 的熟人" }) : L.kind === "character" && o.jsx("span", { className: "an-tag", children: "TA" }), x && o.jsxs("span", { className: "an-muted", children: [" 回覆 ", n(x.authorType, x.authorId).name] })] }), o.jsx("p", { children: o.jsx(nR, { text: b.content }) })] }), b.authorType !== "user" && b.authorType !== "npc" && o.jsx("button", { className: "an-reply", onClick: () => E({ id: b.id, name: L.name }), children: "回覆" })] }, b.id);
    }) : o.jsx("div", { className: "an-muted", children: "尚未有留言。" }), o.jsxs("form", { className: "an-commentform", onSubmit: (b) => {
      y(b);
    }, children: [o.jsx("input", { className: "an-field", value: C, maxLength: 400, onChange: (b) => B(b.target.value), placeholder: c ? `回覆 ${c.name}…` : "留下留言…", "aria-label": c ? `回覆 ${c.name}` : "留言", required: true }), o.jsx("button", { className: "an-primary", children: "送出" })] })] })] });
  }
  function VOA({ id: e, text: A, onDone: t }) {
    const { modal: i, toast: n } = Mn(), [s, a] = M.useState(A);
    return o.jsxs("form", { onSubmit: (r) => {
      r.preventDefault(), oA.put(`/api/angel/posts/${e}`, { text: s }).then(() => (i(null), n("已更新貼文"), t()));
    }, children: [o.jsx("textarea", { className: "an-field", rows: 5, maxLength: 1e3, value: s, onChange: (r) => a(r.target.value), "aria-label": "貼文內容", required: true }), o.jsx("button", { className: "an-primary", style: { marginTop: 10 }, children: "儲存" })] });
  }
  function Pl({ view: e, title: A, sub: t }) {
    const i = Ct(), { home: n } = Mn(), [s] = Vl(), term = s.get("q") ?? "", [a, r] = M.useState(term);
    M.useEffect(() => r(term), [term]);
    return o.jsxs("header", { className: "an-top", children: [o.jsxs("div", { className: "an-grow", children: [o.jsxs("div", { className: "an-eyebrow", children: ["✦ ANGEL NETWORK / ", e] }), o.jsx("h1", { children: A }), t && o.jsx("div", { className: "an-muted", children: t })] }), o.jsxs("div", { className: "an-topactions", children: [o.jsxs("form", { className: "an-search", role: "search", onSubmit: (g) => {
      g.preventDefault(), i(`/feed/explore${a.trim() ? `?q=${encodeURIComponent(a.trim())}` : ""}`);
    }, children: [o.jsx(Yl, { size: 17, strokeWidth: 1.7, "aria-hidden": true }), o.jsx("input", { value: a, onChange: (g) => r(g.target.value), placeholder: "搜尋社群…", "aria-label": "搜尋社群" })] }), o.jsxs("button", { className: "an-action an-quick", "aria-label": `通知${n.unread ? `（${n.unread} 則未讀）` : ""}`, onClick: () => i("/feed/notes"), children: [o.jsx(up, { size: 19, strokeWidth: 1.7 }), n.unread > 0 && o.jsx("i", { className: "an-dot" })] }), o.jsx("button", { className: "an-action an-quick", "aria-label": "設定", onClick: () => i("/feed/settings"), children: o.jsx(uaA, { size: 19, strokeWidth: 1.7 }) })] })] });
  }
  // The header and list read the same page. Only keep a cursor in this
  // mounted view. A different tab or audience must never paint the old rows.
  // A hash navigation can precede React's commit. Don't start work for
  // an outgoing page or let a late response replace the next query.
  function onRoute(route) {
    const hash = window.location.hash;
    if (!hash.startsWith("#/")) return true;
    const target = hash.split("#", 2)[1];
    if (route === target) return true;
    try { return decodeURI(route) === decodeURI(target); }
    catch { return false; }
  }
  function usePostPage(query) {
    const location = ia();
    const route = location.pathname + location.search;
    const { tick, reload } = Mn();
    const [state, set] = M.useState(null);
    const active = M.useRef(null);
    const batch = M.useRef(null);
    const owner = M.useRef(null);
    const page = state?.query === query && state.tick === tick ? state : null;
    const read = M.useCallback(async (previous = null) => {
      if (owner.current !== read || !query || !onRoute(route) || (previous && (active.current || batch.current))) return;
      clearTimeout(batch.current);
      batch.current = null;
      active.current?.abort();
      const controller = new AbortController();
      active.current = controller;
      const cursor = previous?.cursor;
      const path = "/api/angel/posts?" + query + (cursor
        ? "&before=" + encodeURIComponent(cursor.createdAt) + "&beforeId=" + encodeURIComponent(cursor.id)
        : "");
      if (previous) set({ ...previous, pending: true, error: false });
      else set(old => old?.query === query && old.tick === tick && old.rows && !old.error
        ? { ...old, pending: true } : null);
      try {
        const items = await oA.read(path, controller.signal);
        if (active.current !== controller || !onRoute(route)) return;
        const last = items.at(-1);
        const rows = previous ? previous.rows.concat(items) : items;
        set({ query, tick, rows, cursor: items.length >= 30 ? last : null });
      } catch {
        if (active.current === controller && onRoute(route))
          set({ ...previous, query, tick, pending: false, error: true });
      } finally {
        if (active.current === controller) active.current = null;
      }
    }, [query, tick, route]);

    M.useEffect(() => {
      if (!query) return;
      owner.current = read;
      const stop = _A.onEvent(event => {
        if (event.type !== "feed" || batch.current) return;
        // Coalesce notifications, with a fixed deadline even during a long
        // burst. Ignore an earlier "more" response immediately.
        active.current?.abort();
        active.current = null;
        batch.current = setTimeout(() => read(), 80);
      });
      void read();
      return () => {
        stop();
        owner.current = null;
        clearTimeout(batch.current);
        batch.current = null;
        active.current?.abort();
        active.current = null;
      };
    }, [read, query]);
    return { page, read, changed: () => { void read(); void reload(); } };
  }

  function PostList({ source, empty, marked }) {
    const { page, read, changed } = source;
    const rows = page?.rows;
    if (!rows && !page?.error)
      return o.jsx("div", { className: "an-glass an-empty", role: "status", children: "讀取中…" });
    return o.jsxs(o.Fragment, { children: [
      rows?.length ? rows.map(post => o.jsx(BoA, { p: post, marked, onChange: changed }, post.id))
        : !page.error && o.jsx("div", { className: "an-glass an-empty", children: empty }),
      page.error && o.jsx("div", { className: "an-glass an-empty", role: "alert", children: "暫時無法讀取貼文。" }),
      (page.error || page.cursor) && o.jsx("button", {
        className: "an-soft an-wide", disabled: !!page.pending,
        onClick: () => read(rows ? page : null),
        children: page.pending ? "讀取中…" : page.error ? "重新讀取" : "載入更多"
      })
    ] });
  }
  function mM({ query, empty, marked }) {
    const source = usePostPage(query);
    return o.jsx(PostList, { source, empty, marked });
  }
  function EoA({ p: e, primary: A }) {
    const { reload: t, bump: i } = Mn();
    return e.kind === "character" ? null : o.jsx("button", { className: A ? "an-primary" : "an-soft an-small", onClick: () => {
      oA.post(`/api/angel/people/${e.id}/follow`).then(() => (i(), t()));
    }, children: e.following ? "已追蹤" : A ? "追蹤" : "＋追蹤" });
  }
  const uG = (e) => e.kind === "character" ? "character" : "netizen";
  function useAngelStories(initial) {
    const [groups, setGroups] = M.useState(initial);
    M.useEffect(() => {
      let generation = 0, timer;
      function schedule(items) {
        clearTimeout(timer);
        const next = Math.min(...items.flatMap(group => group.items.map(item => item.expiresAt)));
        if (Number.isFinite(next)) timer = setTimeout(refresh, Math.max(1, next - Date.now() + 1));
      }
      async function refresh() {
        const current = ++generation;
        try {
          const items = await oA.get("/api/angel/stories");
          if (current !== generation) return;
          setGroups(items);
          schedule(items);
        } catch {
          if (current === generation) setGroups([]);
        }
      }
      function storageChanged(event) { if (!event.key || event.key === "warmth.moments") refresh(); }
      function visible() { if (!document.hidden) refresh(); }
      refresh();
      window.addEventListener("storage", storageChanged);
      document.addEventListener("visibilitychange", visible);
      const off = _A.onEvent(event => { if (event.type === "refresh" && event.scope === "characters") refresh(); });
      return () => {
        generation++;
        clearTimeout(timer);
        off();
        window.removeEventListener("storage", storageChanged);
        document.removeEventListener("visibilitychange", visible);
      };
    }, [initial]);
    return groups;
  }
  function AngelStoryReader({ initial, type, id, bio, profile }) {
    const groups = useAngelStories(initial);
    const group = groups.find(item => item.authorId === id && item.authorType === type);
    return o.jsxs(o.Fragment, { children: [
      o.jsx(uoA, { kind: group ? "angel" : "cafe" }),
      group ? group.items.map(item => o.jsxs("article", { children: [
        item.content && o.jsx("p", { children: item.content }),
        item.images?.map((image, index) => image.preset
          ? o.jsx("div", { role: "img", "aria-label": WarmthMomentsStories.names[image.preset], className: "an-story-photo", style: { background: WarmthMomentsStories.backgrounds[image.preset] } }, index)
          : o.jsx("img", { className: "an-story-photo", src: image.src, alt: "限時動態相片 " + (index + 1) }, index)),
        o.jsx("small", { className: "an-muted", children: Mr(item.createdAt) })
      ] }, item.id)) : o.jsx("p", { children: bio || "目前沒有可見的限時動態。" }),
      group && o.jsx("div", { className: "an-muted", children: (type === "user" ? "自己發布" : "AI 虛構動態") + " · 24 小時後消失" }),
      o.jsx("button", { className: "an-soft an-wide", style: { marginTop: 12 }, onClick: profile, children: "查看個人主頁" })
    ] });
  }
  function POA() {
    const { home: e, who: A, bump: t, modal: i } = Mn(), n = Ct(), [s, a] = Vl(), [r, g] = M.useState("all"), [I, C] = M.useState(/* @__PURE__ */ new Set()), B = M.useRef(null);
    M.useEffect(() => {
      s.get("compose") && (B.current?.focus(), a({}, { replace: true }));
    }, [s, a]), M.useEffect(() => {
      oA.get("/api/feed/unread").then((p) => {
        p.count && (C(new Set(p.commentIds)), oA.post("/api/feed/seen").catch(() => {
        }));
      }).catch(() => {
      });
    }, []);
    const c = [{ id: "all", label: "推薦" }, { id: "following", label: "關注" }, ...e.categories.map((p) => ({ id: p.id, label: p.label }))], E = r === "all" ? "tab=all" : r === "following" ? "tab=following" : `category=${r}`, d = useAngelStories(e.stories), f = e.people.filter((p) => !d.some((y) => y.authorId === p.id)), m = (p, y) => {
      const S = d.find(group => group.authorType === p && group.authorId === y), b = A(p, y);
      if (S && p !== "user") oA.post("/api/angel/stories/seen", { ids: S.items.map(item => item.id) }).catch(() => {});
      i({ title: `${b.name} · 限時動態`, body: o.jsx(AngelStoryReader, { initial: d, type: p, id: y,
        bio: e.people.find(person => person.id === y)?.bio, profile: () => { i(null); n(p === "user" ? "/feed/me" : `/feed/u/${y}`); } }) });
    };
    return o.jsxs(o.Fragment, { children: [o.jsx(Pl, { view: "home", title: "動態廣場" }), o.jsxs("section", { className: "an-hero", children: [o.jsx(KOA, {}), o.jsx("div", { className: "an-eyebrow", children: "STAR CITY / SOCIAL TERMINAL" }), o.jsx("h2", { children: "今日訊號已連接。" }), o.jsx("p", { children: "探索虛構居民的創作、日常與社團故事。" }), o.jsxs("span", { className: "an-tag", children: ["SOCIAL SIMULATION · DAY ", e.world.day] })] }), e.caught > 0 && o.jsxs("p", { className: "an-muted", style: { margin: "-6px 4px 12px" }, children: [o.jsx(Jn, { size: 12 }), " 你不在的時候，世界又推進了 ", e.caught, " 個回合"] }), o.jsx("div", { className: "an-tabs", role: "tablist", children: c.map((p) => o.jsx("button", { role: "tab", "aria-selected": r === p.id, className: r === p.id ? "active" : "", onClick: () => g(p.id), children: p.label }, p.id)) }), o.jsxs("div", { className: "an-glass an-stories", role: "list", "aria-label": "限時動態", children: [d.map((p) => {
      const y = A(p.authorType, p.authorId);
      return o.jsxs("button", { className: "an-story has", role: "listitem", onClick: () => m(p.authorType, p.authorId), "aria-label": `${y.name}的限時動態`, children: [o.jsx(Oo, { who: y }), o.jsx("span", { className: "an-sname", children: y.name })] }, p.authorId);
    }), f.map((p) => {
      const y = A(uG(p), p.id);
      return o.jsxs("button", { className: "an-story", role: "listitem", onClick: () => m(uG(p), p.id), children: [o.jsx(Oo, { who: y }), o.jsx("span", { className: "an-sname", children: p.name })] }, p.id);
    })] }), o.jsx(qOA, { ref: B, onPosted: t }), o.jsx(mM, { query: E, marked: I, empty: r === "following" ? "還沒有關注誰的貼文。到「探索話題」追蹤喜歡的居民吧。" : "這個分類還沒有貼文。" })] });
  }
  function zOA() {
    const { home, modal, tick } = Mn();
    const [params] = Vl();
    const query = (params.get("q") ?? "").trim();
    const location = ia();
    const route = location.pathname + location.search;
    const navigate = Ct();
    const [result, set] = M.useState(null);
    const [revision, refresh] = M.useReducer(n => n + 1, 0);
    const current = query && result?.query === query && result.tick === tick && result.revision === revision
      ? result : null;
    M.useEffect(() => {
      if (!query || !onRoute(route)) { set(null); return; }
      const controller = new AbortController();
      const finish = data => {
        if (!controller.signal.aborted && onRoute(route)) set({ query, tick, revision, data });
      };
      // Search is submitted explicitly. Changing the route, editing a post
      // or withdrawing access invalidates both people and posts together.
      oA.read("/api/angel/search?q=" + encodeURIComponent(query), controller.signal)
        .then(finish, () => finish(null));
      return () => controller.abort();
    }, [query, tick, revision, route]);
    const topics = home.topics.length ? home.topics.map(item => item.tag) : home.trendFallback;
    const people = query ? current?.data?.people : home.people.filter(person => person.kind !== "character");
    const posts = current?.data?.posts;
    return o.jsxs(o.Fragment, { children: [
      o.jsx(Pl, { view: "explore", title: "探索話題", sub: query ? "搜尋：" + query : "發現有趣的虛構居民與內容" }),
      o.jsxs("div", { className: "an-glass an-widget", style: { marginBottom: 14 }, children: [
        o.jsx("h3", { children: "話題索引" }),
        [...new Set([...topics, ...home.trendFallback])].slice(0, 8).map(tag =>
          o.jsxs("button", { className: "an-soft an-small", style: { margin: 3 },
            onClick: () => navigate("/feed/explore?q=" + encodeURIComponent(tag)), children: ["#", tag] }, tag))
      ] }),
      o.jsxs("div", { className: "an-glass an-widget", style: { marginBottom: 14 }, children: [
        o.jsxs("div", { className: "an-between", children: [
          o.jsx("h3", { children: "居民搜尋結果" }),
          o.jsx("button", { className: "an-soft", onClick: () => modal({
            title: "建立虛構居民", body: o.jsx(BG, {})
          }), children: "＋ 建立居民" })
        ] }),
        people && (people.length ? people.map(person => o.jsxs("div", { className: "an-item", children: [
          o.jsx(Oo, { who: { name: person.name, emoji: person.emoji, colors: person.colors, avatar: person.avatar } }),
          o.jsxs(fa, { to: "/feed/u/" + person.id, className: "an-grow", style: {
            color: "inherit", textDecoration: "none"
          }, children: [
            o.jsx("b", { children: person.name }),
            o.jsx("div", { className: "an-muted", children: person.bio || "@" + person.handle })
          ] }),
          o.jsx(EoA, { p: person })
        ] }, person.id)) : o.jsx("div", { className: "an-muted", children: "沒有符合的居民。" }))
      ] }),
      !query ? o.jsx(mM, { query: "tab=all", empty: "還沒有貼文。" })
        : !current ? o.jsx("div", { className: "an-glass an-empty", role: "status", children: "搜尋中…" })
        : !posts ? o.jsxs("div", { className: "an-glass an-empty", role: "alert", children: [
          o.jsx("p", { children: "暫時無法搜尋社群。" }),
          o.jsx("button", { className: "an-soft", onClick: refresh, children: "重新搜尋" })
        ] })
        : posts.length ? posts.map(post => o.jsx(BoA, { p: post, onChange: refresh }, post.id))
        : o.jsx("div", { className: "an-glass an-empty", children: "找不到相關貼文。" })
    ] });
  }
  // K4b：舊版社團搬到新版。打開新版的那個社團：寫 sessionStorage「an:open」（7af 的深連結：ANGEL.NET 開機或回到前景時讀一次就清掉），
  // 再離開舊版畫面、打開 os/Angel.html（和 TA 的手機「在 ANGEL.NET 打開」同一套）
  function ywV1Open(id) {
    try { sessionStorage.setItem("an:open", JSON.stringify({ community: id, t: Date.now() })); } catch { /* 寫不進去：至少打開 ANGEL.NET */ }
    const W = window.WarmthOS;
    if (!W) return;
    W.leaveLegacy(), W.nav("Angel.html");
    // ANGEL.NET 本來就在最上面（打開舊版前看的就是它）：nav 不會換頁、也不會發 wos:shown，叫它讀一次 an:open（讀過就清掉，重複叫無害）
    for (const fr of document.querySelectorAll("iframe")) {
      try { /\/Angel\.html$/.test(fr.contentWindow.location.pathname) && fr.contentDocument.dispatchEvent(new CustomEvent("wos:uncovered")); } catch { /* 別的來源的框：略過 */ }
    }
  }
  function ywV1Row(r, toast, reload) {
    if (!r.moved && r.builtin && !r.joined) return null;
    const go = () => oA.post(`/api/an/v1clubs/${encodeURIComponent(r.id)}/import`).then((x) => (toast(x.duplicate ? "已經搬過了，舊版沒有新的訊息" : x.created ? `已搬到新版「${x.name}」：群聊紀錄 ${x.total} 則` : `已補上舊版後來的 ${x.added} 則訊息`), reload())).catch((I) => toast(I.message)), btn = { className: "an-soft", style: { minHeight: 44 } };
    return o.jsxs("div", { className: "an-between an-v1", style: { marginTop: 10, gap: 8, flexWrap: "wrap" }, children: [r.moved ? o.jsxs("span", { className: "an-muted", style: { flex: "1 1 180px", lineHeight: 1.55 }, children: [o.jsx("span", { className: "an-tag", style: { marginRight: 6, fontSize: 11 }, children: "已搬到新版" }), `新版 ANGEL.NET 的「${r.moved.name}」${r.moved.archived ? "（已封存）" : ""}。這裡的舊版社團照樣能用${r.more ? `，之後又多了 ${r.more} 則訊息` : ""}。`] }) : o.jsx("span", { className: "an-muted", style: { flex: "1 1 180px", lineHeight: 1.55 }, children: "可以把名稱、介紹和群聊紀錄複製到新版 ANGEL.NET；舊版這裡不會被改動。" }), o.jsxs("span", { className: "an-flex", style: { gap: 8, flexWrap: "wrap" }, children: [r.moved && r.more > 0 && o.jsx("button", { ...btn, onClick: go, children: "補上新訊息" }), r.moved ? o.jsx("button", { ...btn, onClick: () => ywV1Open(r.moved.id), children: "在新版打開" }) : o.jsx("button", { ...btn, onClick: go, children: "搬到新版" })] })] });
  }
  function XOA() {
    const { home: e, who: A, reload: t, modal: i, toast: n } = Mn(), s = Ct(), a = (r) => {
      oA.post(`/api/angel/clubs/${r.id}/${r.joined ? "leave" : "join"}`).then(() => (n(r.joined ? "已退出社團" : "已加入社團"), t()));
    };
    return o.jsxs(o.Fragment, { children: [o.jsx(Pl, { view: "groups", title: "興趣社團", sub: "建立與管理自己的虛擬興趣社群。" }), o.jsxs("div", { className: "an-between", style: { marginBottom: 14 }, children: [o.jsxs("span", { className: "an-muted", children: [e.clubs.length, " 個虛構社團"] }), o.jsx("button", { className: "an-primary", onClick: () => i({ title: "建立興趣社團", body: o.jsx($OA, {}) }), children: "＋ 建立社團" })] }), e.clubs.map((r) => o.jsxs("section", { className: "an-glass an-group", children: [o.jsxs("div", { className: "an-flex", children: [o.jsx("span", { className: "an-groupicon", style: { background: `linear-gradient(135deg, ${r.color}, #b7ecfc)` }, children: r.emoji }), o.jsxs("div", { className: "an-grow", children: [o.jsx("h3", { children: r.name }), o.jsx("p", { className: "an-muted", children: r.desc })] }), o.jsx("button", { className: "an-soft", onClick: () => a(r), children: r.joined ? "已加入" : "加入" })] }), o.jsxs("div", { className: "an-between", style: { marginTop: 12 }, children: [o.jsxs("div", { className: "an-members", children: [(r.residents ?? r.members).slice(0, 6).map((g) => o.jsx(Oo, { who: A("netizen", g), size: "sm" }, g)), o.jsxs("span", { className: "an-muted", children: [(r.residents ?? r.members).length, " 位虛構居民"] })] }), o.jsx("button", { className: "an-soft", disabled: !r.joined, onClick: () => s(`/feed/messages/${r.id}`), children: "開啟群聊" })] }), ywV1Row(r, n, t)] }, r.id))] });
  }
  function $OA() {
    const { home: e, modal: A, toast: t, reload: i } = Mn(), [n, s] = M.useState([]), a = e.people.filter((r) => r.kind !== "character");
    return o.jsxs("form", { onSubmit: (r) => {
      r.preventDefault();
      const g = new FormData(r.currentTarget);
      if (!n.length) return t("請至少選一位成員");
      oA.post("/api/angel/clubs", { name: g.get("name"), desc: g.get("desc"), emoji: g.get("emoji") || "✧", members: n }).then(() => (A(null), t("社團已建立"), i())).catch((I) => t(I.message));
    }, children: [o.jsxs("label", { children: ["社團名稱", o.jsx("input", { className: "an-field", name: "name", maxLength: 20, required: true })] }), o.jsxs("label", { children: ["社團簡介", o.jsx("textarea", { className: "an-field", name: "desc", rows: 2, maxLength: 60, required: true })] }), o.jsxs("label", { children: ["社團圖示", o.jsx("input", { className: "an-field", name: "emoji", maxLength: 4, placeholder: "✧" })] }), o.jsx("p", { children: "選擇虛構成員" }), a.map((r) => o.jsxs("label", { className: "an-check", children: [o.jsx("input", { type: "checkbox", checked: n.includes(r.id), onChange: (g) => s(g.target.checked ? [...n, r.id].slice(0, 12) : n.filter((I) => I !== r.id)) }), " ", r.name] }, r.id)), o.jsx("button", { className: "an-primary an-wide", style: { marginTop: 12 }, children: "建立" })] });
  }
  function AHA() {
    const { home: e, who: A } = Mn(), [t, i] = M.useState([]);
    M.useEffect(() => {
      oA.get("/api/angel/dm").then(i);
    }, []);
    const n = e.clubs.filter((a) => a.joined), s = e.people.filter((a) => a.kind !== "character");
    return o.jsxs(o.Fragment, { children: [o.jsx(Pl, { view: "messages", title: "訊息中心", sub: "私人訊息與已加入的群組" }), o.jsxs("div", { className: "an-glass an-widget", children: [o.jsx("h3", { children: "群聊" }), n.length === 0 && o.jsx("p", { className: "an-muted", children: "還沒有加入社團。到「興趣社團」加入後就能群聊。" }), n.map((a) => o.jsxs(fa, { to: `/feed/messages/${a.id}`, className: "an-trend an-flex", style: { textDecoration: "none" }, children: [o.jsx("span", { className: "an-groupicon", children: a.emoji }), o.jsxs("div", { className: "an-grow", children: [o.jsx("b", { children: a.name }), o.jsxs("span", { className: "an-muted", children: [a.lastSample && o.jsx("span", { className: "an-tag", style: { marginRight: 6, fontSize: 11 }, children: "範例" }), a.last ?? "開始討論"] })] }), o.jsx(Ft, { size: 18, strokeWidth: 1.7 })] }, a.id)), o.jsx("div", { className: "an-divider" }), o.jsx("h3", { children: "AI 居民" }), s.map((a) => {
      const r = t.find((g) => g.peer === a.id);
      return o.jsxs(fa, { to: `/feed/messages/${a.id}`, className: "an-trend an-flex", style: { textDecoration: "none" }, children: [o.jsx(Oo, { who: A("netizen", a.id) }), o.jsxs("div", { className: "an-grow", children: [o.jsxs("b", { children: [a.name, " ", r && r.unread > 0 && o.jsxs("span", { className: "an-unread", children: ["· ", r.unread] })] }), o.jsx("span", { className: "an-muted", children: r?.last ?? a.bio })] }), o.jsx(Ft, { size: 18, strokeWidth: 1.7 })] }, a.id);
    })] })] });
  }
  function eHA({ id: e }) {
    // 社團群聊：hold＝成員現在說不了話的原因（打開就看得到）；miss＝剛才那句成員沒接話的原因。兩個都照後端給的真實原因顯示
    const { home: A, who: t, reload: i, toast: n } = Mn(), s = A.clubs.find((p) => p.id === e), a = A.people.find((p) => p.id === e), [r, g] = M.useState(null), [I, C] = M.useState(""), [B, c] = M.useState(false), [hold, setHold] = M.useState(null), [miss, setMiss] = M.useState(null), go = Ct(), E = M.useRef(null), d = M.useCallback(async () => {
      if (s) {
        const p = await oA.get(`/api/angel/clubs/${e}`);
        g(p.chat.map((y) => ({ id: y.id, who: y.authorId, type: y.authorType, text: y.content, src: y.src }))), setHold(p.reply ?? null);
      } else if (a) {
        const p = await oA.get(`/api/angel/dm/${e}`);
        g(p.map((y) => ({ id: y.id, who: y.fromMe ? "user" : e, type: y.fromMe ? "user" : "netizen", text: y.content })));
      }
    }, [s, a, e]);
    if (M.useEffect(() => {
      d().then(() => i());
    }, [e]), M.useEffect(() => {
      E.current && (E.current.scrollTop = E.current.scrollHeight);
    }, [r, B]), !s && !a) return o.jsx("div", { className: "an-glass an-empty", children: "找不到這個聊天。" });
    const f = async (p) => {
      p.preventDefault();
      const y = I.trim();
      if (!(!y || B)) {
        C(""), c(true), setMiss(null), g((S) => [...S ?? [], { id: `tmp${Date.now()}`, who: "user", type: "user", text: y }]);
        try {
          const S = await oA.post(s ? `/api/angel/clubs/${e}/chat` : `/api/angel/dm/${e}`, { text: y });
          s && setMiss(S?.notice ?? null), await d(), s && i();
        } catch (S) {
          n(S.message);
        } finally {
          c(false);
        }
      }
    }, m = s ? s.name : a.name, note = s ? miss ?? hold : null;
    return o.jsxs(o.Fragment, { children: [o.jsx(Pl, { view: "messages", title: m }), o.jsx(fa, { to: "/feed/messages", className: "an-soft", style: { display: "inline-block", marginBottom: 12, textDecoration: "none" }, children: "‹ 返回訊息" }), s?.moved && o.jsxs("div", { className: "an-glass an-v1", role: "note", style: { marginBottom: 12, padding: "10px 14px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 12px" }, children: [o.jsxs("span", { className: "an-muted", style: { flex: "1 1 200px", lineHeight: 1.55 }, children: [o.jsx("span", { className: "an-tag", style: { marginRight: 6, fontSize: 11 }, children: "已搬到新版" }), `群聊紀錄複製到了新版的「${s.moved.name}」。這裡照樣可以聊；之後的新訊息可以在「興趣社團」按「補上新訊息」帶過去。`] }), o.jsx("button", { type: "button", className: "an-soft", style: { minHeight: 44 }, onClick: () => ywV1Open(s.moved.id), children: "在新版打開" })] }), o.jsxs("section", { className: "an-glass", children: [o.jsxs("div", { className: "an-chatlog", ref: E, children: [r?.some((p) => p.src === "sample") && o.jsx("p", { className: "an-muted", style: { margin: 0, lineHeight: 1.6 }, children: "標「範例」的句子是舊版在沒有 AI 模型時自動補上的範本句，不是成員說的話。" }), r?.length === 0 && o.jsx("div", { className: "an-empty", children: "開始一個話題吧。" }), r?.map((p) => {
      const y = t(p.type, p.who), S = p.type === "user";
      return o.jsxs("div", { className: `an-chatline${S ? " mine" : ""}`, children: [o.jsxs("div", { className: "an-muted", children: [y.name, p.src && o.jsx("span", { className: "an-tag", style: { marginLeft: 6, fontSize: 11 }, children: p.src === "sample" ? "範例" : "AI 生成" })] }), o.jsx("div", { className: "an-bubble", children: p.text })] }, p.id);
    }), B && A.auto.sim && !(s && hold) && o.jsx("div", { className: "an-chatline", children: o.jsx("div", { className: "an-bubble", children: o.jsxs("span", { className: "an-typing", "aria-label": "對方正在輸入", children: [o.jsx("i", {}), o.jsx("i", {}), o.jsx("i", {})] }) }) })] }), note && o.jsxs("div", { className: "an-clubnote", role: "status", style: { margin: "0 15px 12px", padding: "10px 12px", border: "1px solid var(--an-line)", borderRadius: 12, background: "#a68be914", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 12px" }, children: [o.jsxs("div", { style: { flex: "1 1 200px", minWidth: 0 }, children: [o.jsx("b", { style: { display: "block", fontSize: 13 }, children: "成員暫時無法回應" }), o.jsx("span", { className: "an-muted", style: { display: "block", marginTop: 2, lineHeight: 1.55 }, children: note.text })] }), note.act && o.jsx("button", { type: "button", className: "an-soft", style: { minHeight: 44 }, onClick: () => go(note.act === "ai" ? "/me/ai" : "/feed/settings"), children: note.act === "ai" ? "設定 AI 模型" : "打開設定" })] }), o.jsxs("form", { className: "an-commentform", style: { padding: "0 15px 15px" }, onSubmit: (p) => {
      f(p);
    }, children: [o.jsx("input", { className: "an-field", value: I, maxLength: s ? 200 : 300, onChange: (p) => C(p.target.value), placeholder: "輸入訊息…", "aria-label": "訊息內容", required: true }), o.jsx("button", { className: "an-primary", "aria-label": "送出", children: o.jsx(CaA, { size: 17, strokeWidth: 1.7 }) })] })] })] });
  }
  function tHA() {
    const { reload: e, tick: A } = Mn(), t = Ct(), [i, n] = M.useState(null), s = M.useCallback(() => oA.get("/api/angel/notes").then((g) => n(g.items)), []);
    M.useEffect(() => {
      s();
    }, [s, A]);
    const a = (g) => {
      g.kind === "follow" && g.ref ? t(`/feed/u/${g.ref}`) : g.kind === "club" && g.ref ? t(`/feed/messages/${g.ref}`) : g.kind === "world" && g.ref ? t(`/feed/explore?q=${encodeURIComponent(g.ref.replace(/^#/, ""))}`) : (g.kind === "comment" || g.kind === "reply") && t("/feed/me");
    }, r = i?.filter((g) => !g.read).length ?? 0;
    return o.jsxs(o.Fragment, { children: [o.jsx(Pl, { view: "notices", title: "通知中心" }), o.jsxs("div", { className: "an-between", style: { marginBottom: 12 }, children: [o.jsxs("span", { className: "an-muted", children: [r, " 則未讀"] }), o.jsx("button", { className: "an-soft", onClick: () => {
      oA.post("/api/angel/notes/read").then(() => (s(), void e()));
    }, children: "全部標為已讀" })] }), o.jsxs("div", { className: "an-glass an-widget", children: [i === null && o.jsx("div", { className: "an-empty", children: "讀取中…" }), i?.length === 0 && o.jsx("div", { className: "an-empty", children: "尚無通知。" }), i?.map((g) => o.jsxs("button", { className: "an-item an-trend", style: { display: "flex", margin: 0 }, onClick: () => a(g), children: [g.read ? o.jsx(up, { size: 19, strokeWidth: 1.7 }) : o.jsx(Jn, { size: 19, strokeWidth: 1.7, color: "#d45a9f" }), o.jsxs("div", { className: "an-grow", children: [o.jsx("b", { children: g.title }), o.jsx("div", { className: "an-muted", children: g.body }), o.jsxs("div", { className: "an-muted", children: [Mr(g.at), g.read ? "" : " · 未讀"] })] })] }, g.id))] })] });
  }
  function iHA() {
    return o.jsxs(o.Fragment, { children: [o.jsx(Pl, { view: "saved", title: "收藏庫" }), o.jsx(mM, { query: "tab=saved", empty: "收藏喜歡的貼文後，它們會出現在這裡。" })] });
  }
  function aV({ id: e }) {
    const { home: A, who: t, modal: i } = Mn(), n = Ct(), s = Lt((E) => E.boot), a = !e, r = e ? A.people.find((E) => E.id === e) : null;
    const source = usePostPage(a ? "tab=mine" : r ? `author=${encodeURIComponent(e)}` : null);
    const g = source.page?.rows ? (source.page.cursor ? "≥" : "") + source.page.rows.length : source.page?.error ? "—" : null;
    if (!a && !r) return o.jsx("div", { className: "an-glass an-empty", children: "找不到這位居民。" });
    const C = a ? t("user", "user") : t(uG(r), r.id), B = r ? A.clubs.filter((E) => E.members.includes(r.id)) : A.clubs.filter((E) => E.joined), c = () => {
      if (r) if (r.kind === "character") {
        const E = s.conversations.find((d) => d.type === "direct" && d.members.includes(r.id));
        n(E ? `/chat/${E.id}` : `/character/${r.id}`);
      } else n(`/feed/messages/${r.id}`);
    };
    return o.jsxs(o.Fragment, { children: [o.jsx(Pl, { view: "profile", title: a ? "我的主頁" : "居民檔案" }), o.jsxs("section", { className: "an-glass", style: { marginBottom: 16 }, children: [o.jsx("div", { className: "an-profilecover" }), o.jsxs("div", { className: "an-profilebody", children: [o.jsx(Oo, { who: C, size: "lg" }), o.jsxs("div", { className: "an-between", children: [o.jsxs("div", { children: [o.jsxs("h2", { children: [C.name, " ", !a && r.kind === "character" && o.jsx("span", { className: "an-tag", children: "TA" })] }), o.jsxs("div", { className: "an-muted", children: ["@", a ? A.me.handle : r.handle] })] }), o.jsxs("div", { className: "an-flex an-wrap", style: { justifyContent: "flex-end", gap: 6 }, children: [(a || r.kind !== "character") && o.jsx("button", { className: "an-soft", onClick: () => i({ title: "換頭像", body: o.jsx(sHA, { personId: a ? "user" : r.id }) }), children: "換頭像" }), a ? o.jsx("button", { className: "an-soft", onClick: () => i({ title: "編輯個人主頁", body: o.jsx(nHA, {}) }), children: "編輯資料" }) : o.jsx(EoA, { p: r, primary: true })] })] }), o.jsx("p", { children: a ? A.me.bio || "還沒有簡介。" : r.bio }), (a ? [] : r.interests).map((E) => o.jsxs("span", { className: "an-pill", children: ["#", E] }, E)), B.map((E) => o.jsxs(fa, { to: `/feed/messages/${E.id}`, className: "an-pill", style: { textDecoration: "none" }, children: [E.emoji, " ", E.name] }, E.id)), o.jsx("div", { className: "an-divider" }), o.jsxs("div", { className: "an-flex an-wrap", children: [o.jsxs("b", { children: [g ?? "…", " 貼文"] }), a ? o.jsxs(o.Fragment, { children: [o.jsxs("span", { className: "an-muted", children: [A.me.following, " 追蹤"] }), o.jsxs("span", { className: "an-muted", children: [A.me.followers, " 追蹤者"] })] }) : o.jsxs(o.Fragment, { children: [o.jsxs("span", { className: "an-muted", children: [r.followers, " 追蹤者"] }), r.followsYou && r.kind !== "character" && o.jsx("span", { className: "an-tag", children: "追蹤了你" }), o.jsxs("button", { className: "an-soft", onClick: c, children: [o.jsx(Sr, { size: 15, strokeWidth: 1.7, style: { verticalAlign: -3 } }), " ", r.kind === "character" ? "聊天室" : "私人訊息"] })] })] })] })] }), o.jsx(PostList, { source, empty: "還沒有貼文。" })] });
  }
  function nHA() {
    const { home: e, modal: A, toast: t, reload: i } = Mn();
    return o.jsxs("form", { onSubmit: (n) => {
      n.preventDefault();
      const s = new FormData(n.currentTarget);
      oA.put("/api/angel/me", { name: s.get("name"), handle: s.get("handle"), bio: s.get("bio") }).then(() => (A(null), t("主頁已更新"), i())).catch((a) => t(a.message));
    }, children: [o.jsxs("label", { children: ["顯示名稱", o.jsx("input", { className: "an-field", name: "name", defaultValue: e.me.name, maxLength: 16, required: true })] }), o.jsxs("label", { children: ["帳號", o.jsx("input", { className: "an-field", name: "handle", defaultValue: e.me.handle, maxLength: 16, pattern: "[A-Za-z0-9_.]+", required: true })] }), o.jsxs("label", { children: ["簡介", o.jsx("textarea", { className: "an-field", name: "bio", rows: 3, maxLength: 80, defaultValue: e.me.bio })] }), o.jsx("button", { className: "an-primary an-wide", style: { marginTop: 12 }, children: "儲存" })] });
  }
  function BG({ edit: e }) {
    const { home: A, modal: t, toast: i, reload: n } = Mn(), s = Ct(), a = e ? Math.max(0, A.paletteNames.findIndex((r) => r.colors[0] === e.colors[0])) : 0;
    return o.jsxs("form", { onSubmit: (r) => {
      r.preventDefault();
      const g = new FormData(r.currentTarget), I = { name: g.get("name"), handle: g.get("handle"), personality: g.get("personality"), interests: String(g.get("tags") ?? ""), bio: g.get("bio"), palette: Number(g.get("palette")), colors: A.paletteNames[Number(g.get("palette"))]?.colors };
      (e ? oA.put(`/api/angel/people/${e.id}`, I) : oA.post("/api/angel/people", I)).then((B) => (t(null), i(e ? "居民資料已更新" : "虛構居民已建立"), n().then(() => s(`/feed/u/${B.id}`)))).catch((B) => i(B.message));
    }, children: [o.jsxs("label", { children: ["角色名稱", o.jsx("input", { className: "an-field", name: "name", maxLength: 16, defaultValue: e?.name, required: true })] }), o.jsxs("label", { children: ["帳號 ID", o.jsx("input", { className: "an-field", name: "handle", maxLength: 16, pattern: "[A-Za-z0-9_.]+", defaultValue: e?.handle, required: true })] }), o.jsxs("label", { children: ["個性", o.jsx("select", { className: "an-field", name: "personality", defaultValue: e ? A.personalities.find((r) => e.style.startsWith(r)) ?? A.personalities[0] : A.personalities[0], children: A.personalities.map((r) => o.jsx("option", { children: r }, r)) })] }), o.jsxs("label", { children: ["興趣（以逗號分隔）", o.jsx("input", { className: "an-field", name: "tags", maxLength: 100, placeholder: "插畫, 音樂, 遊戲", defaultValue: e?.interests.join(", "), required: true })] }), o.jsxs("label", { children: ["簡介", o.jsx("textarea", { className: "an-field", name: "bio", rows: 3, maxLength: 80, defaultValue: e?.bio, required: true })] }), o.jsxs("label", { children: ["頭像配色", o.jsx("select", { className: "an-field", name: "palette", defaultValue: a, children: A.paletteNames.map((r, g) => o.jsx("option", { value: g, children: r.name }, r.name)) })] }), o.jsx("button", { className: "an-primary an-wide", children: e ? "儲存" : "建立居民" })] });
  }
  async function QoA(e) {
    if (!e?.length) return 0;
    const A = [];
    for (const t of [...e].slice(0, 30)) {
      const i = new FormData();
      i.append("file", await Ol(t, Tl.photo)), A.push((await oA.upload("/api/upload", i)).url);
    }
    return (await oA.post("/api/angel/avatars", { urls: A })).added;
  }
  function doA({ list: e, onPick: A, current: t, onDelete: i }) {
    const { who: n } = Mn();
    return e.length ? o.jsx("div", { className: "an-avgrid", children: e.map((s) => {
      const a = s.owner ? n(s.owner === "user" ? "user" : "netizen", s.owner).name : null, r = !!s.owner && s.owner !== t;
      return o.jsxs("div", { className: `an-avcell${s.owner === t && t ? " on" : ""}${r && A ? " taken" : ""}`, children: [o.jsx("button", { disabled: !A || r, onClick: () => A?.(s), "aria-label": a ? `頭像（${a}在用）` : "未使用的頭像", children: o.jsx("img", { src: s.url, alt: "" }) }), o.jsx("span", { className: "an-muted", children: a ?? "未使用" }), i && o.jsx("button", { className: "an-avdel", "aria-label": "從頭像庫刪除", onClick: () => i(s), children: "×" })] }, s.id);
    }) }) : o.jsx("p", { className: "an-muted", children: "頭像庫還是空的，先上傳幾張圖片吧。" });
  }
  function sHA({ personId: e }) {
    const { reload: A, modal: t, toast: i } = Mn(), [n, s] = M.useState(null), [a, r] = M.useState(false), g = M.useCallback(() => oA.get("/api/angel/avatars").then(s), []);
    M.useEffect(() => {
      g();
    }, [g]);
    const I = async (C) => {
      try {
        await oA.put(`/api/angel/people/${e}/avatar`, { avatarId: C?.id ?? null }), t(null), i(C ? "頭像已更換" : "已改回預設頭像"), await A();
      } catch (B) {
        i(B.message);
      }
    };
    return o.jsxs(o.Fragment, { children: [o.jsx("p", { className: "an-muted", children: "每張頭像同時只能一個人用，已經有人用的會變淡。" }), n && o.jsx(doA, { list: n, current: e, onPick: (C) => {
      I(C);
    } }), o.jsxs("div", { className: "an-flex an-wrap", style: { marginTop: 12 }, children: [o.jsxs("label", { className: "an-soft an-click", children: [a ? "上傳中…" : "＋ 上傳到頭像庫", o.jsx("input", { type: "file", accept: "image/*", multiple: true, hidden: true, disabled: a, onChange: (C) => (r(true), void QoA(C.target.files).then(g).finally(() => (r(false), C.target.value = ""))) })] }), o.jsx("button", { className: "an-soft", onClick: () => {
      I(null);
    }, children: "改回預設頭像" })] })] });
  }
  function aHA() {
    const { reload: e, toast: A } = Mn(), [t, i] = M.useState(null), [n, s] = M.useState(false), a = M.useCallback(() => oA.get("/api/angel/avatars").then(i), []);
    return M.useEffect(() => {
      a();
    }, [a]), o.jsxs("section", { className: "an-glass an-setting", children: [o.jsxs("div", { className: "an-between", children: [o.jsx("h3", { children: "頭像庫" }), o.jsxs("label", { className: "an-soft an-click", children: [n ? "上傳中…" : "＋ 上傳頭像", o.jsx("input", { type: "file", accept: "image/*", multiple: true, hidden: true, disabled: n, onChange: (r) => (s(true), void QoA(r.target.files).then((g) => (A(`加入了 ${g} 張頭像`), a())).finally(() => (s(false), r.target.value = ""))) })] })] }), o.jsx("p", { className: "an-muted", children: "放進頭像庫的圖片可以分給居民和你自己使用，每張同時只給一個人，大家的頭像都不會重複。到居民檔案按「換頭像」可以指定。" }), t && o.jsx(doA, { list: t, onDelete: (r) => {
      oA.del(`/api/angel/avatars/${r.id}`).then(() => (a(), e()));
    } }), o.jsx("button", { className: "an-soft", style: { marginTop: 10 }, onClick: () => {
      oA.post("/api/angel/avatars/auto").then((r) => (A(r.assigned ? `分配給了 ${r.assigned} 位居民` : "沒有可以分配的頭像或居民"), a(), e()));
    }, children: "自動分配給還沒有頭像的居民" })] });
  }
  function oHA() {
    const { home: e, reload: A, modal: t, toast: i, theme: n, setTheme: s } = Mn(), a = Ct(), r = M.useRef(null), g = e.people.filter((E) => E.kind === "resident"), I = (E) => {
      oA.put("/api/angel/auto", E).then(() => A());
    }, C = () => {
      oA.post("/api/angel/tick", { force: true }).then((E) => {
        i(E.ran ? "已推進一個世界回合" : "這一小時推進太多次了，晚點再試"), A();
      });
    }, B = async () => {
      const E = await oA.get("/api/angel/export"), d = new Blob([JSON.stringify(E, null, 2)], { type: "application/json" }), f = document.createElement("a");
      f.href = URL.createObjectURL(d), f.download = "angel-net-backup.json", f.click(), window.setTimeout(() => URL.revokeObjectURL(f.href), 1e3), i("已產生 JSON 備份");
    }, c = async (E) => {
      if (!E) return;
      try {
        const backup = JSON.parse(await E.text());
        validateAngelBackup(backup);
        let pending = false;
        async function restore(mode) {
          if (pending) return;
          pending = true;
          try {
            const result = await oA.post(`/api/angel/import?mode=${mode}`, backup);
            t(null); i(`已匯入 ${result.counts.posts} 篇貼文、${result.counts.people} 位居民，略過 ${result.kept} 筆已存在或已收起的資料`); await A();
          } catch (error) { i(`匯入失敗：${error.message}`); }
          finally { pending = false; }
        }
        t({ title: "匯入 ANGEL.NET 備份", body: o.jsxs(o.Fragment, { children: [
          o.jsx("p", { children: `檔案含 ${backup.posts.length} 篇貼文、${backup.people.length} 位居民。合併時會保留同編號的本機資料。` }),
          o.jsx("button", { className: "an-primary", onClick: () => restore("merge"), children: "合併至現有資料" }),
          o.jsx("button", { className: "an-soft", onClick: () => t({ title: "取代本機社群資料？", body: o.jsxs(o.Fragment, { children: [
            o.jsx("p", { children: "現有居民、廣場貼文、留言、限動、群組、私訊、通知和社群設定將換成檔案裡的版本。" }),
            o.jsx("button", { className: "an-soft", onClick: () => t(null), children: "取消" }),
            o.jsx("button", { className: "an-primary", onClick: () => restore("replace"), children: "確認取代" })
          ] }) }), children: "用備份取代現有資料…" })
        ] }) });
      } catch (error) { i(`匯入失敗：${error.message}`); }
    };
    return o.jsxs(o.Fragment, { children: [o.jsx(Pl, { view: "settings", title: "設定與管理" }), o.jsxs("section", { className: "an-glass an-setting", children: [o.jsx("h3", { children: "外觀" }), o.jsxs("label", { children: [o.jsx("input", { type: "checkbox", checked: n === "dark", onChange: (E) => s(E.target.checked ? "dark" : "light") }), " 午夜電子天使深色主題"] })] }), o.jsxs("section", { className: "an-glass an-setting", children: [o.jsx("h3", { children: "社群模擬" }), o.jsxs("label", { children: [o.jsx("input", { type: "checkbox", checked: e.auto.sim, onChange: (E) => I({ sim: E.target.checked }) }), " 啟用居民自動回覆"] }), o.jsx("p", { className: "an-muted", children: "居民會照自己的個性用 AI 回覆你的貼文、留言、群聊與私訊（沒設定 AI 時，貼文、留言與私訊用規則式範本；社團群聊的成員不會接話）。關掉後只有 TA 會回應你。世界事件可手動推進，或在頁面開啟時定時推進。" }), o.jsx("button", { className: "an-soft", onClick: C, children: "推進世界事件" }), o.jsx("div", { className: "an-divider" }), o.jsxs("label", { children: [o.jsx("input", { type: "checkbox", checked: e.auto.on, onChange: (E) => I({ on: E.target.checked }) }), " 自動推進世界（頁面開啟時）"] }), o.jsxs("label", { children: ["每", " ", o.jsx("select", { className: "an-field", value: e.auto.interval, onChange: (E) => I({ interval: Number(E.target.value) }), "aria-label": "推進間隔", children: e.auto.intervals.map((E) => o.jsxs("option", { value: E, children: [E, " 秒"] }, E)) }), " ", "產生一次虛構事件"] }), o.jsxs("p", { className: "an-muted", children: ["輸入訊息或開啟視窗時會暫緩更新，以免中斷操作。每次推進最多用一次 AI，每小時最多 ", e.auto.hourCap, " 次；離開後回來補上的回合只用範本，社團群聊不補。"] })] }), o.jsxs("section", { className: "an-glass an-setting", children: [o.jsxs("div", { className: "an-between", children: [o.jsx("h3", { children: "居民管理" }), o.jsx("button", { className: "an-soft", onClick: () => t({ title: "建立虛構居民", body: o.jsx(BG, {}) }), children: "＋ 建立 AI 居民" })] }), o.jsx("p", { className: "an-muted", children: "設定名稱、興趣、個性與頭像配色。居民會參與社團、私聊及世界事件。" }), g.map((E) => o.jsxs("div", { className: "an-item", children: [o.jsx(Oo, { who: { name: E.name, emoji: E.emoji, colors: E.colors, avatar: null }, size: "sm" }), o.jsxs("div", { className: "an-grow", children: [o.jsx("b", { children: E.name }), o.jsxs("div", { className: "an-muted", children: ["@", E.handle] })] }), o.jsx("button", { className: "an-soft an-small", onClick: () => t({ title: `編輯 ${E.name}`, body: o.jsx(BG, { edit: E }) }), children: "編輯" }), o.jsx("button", { className: "an-soft an-small danger", onClick: () => t({ title: `刪除 ${E.name}？`, body: o.jsxs(o.Fragment, { children: [o.jsx("p", { children: "居民的貼文、留言與私訊會一起刪除。" }), o.jsx("button", { className: "an-primary", onClick: () => {
      oA.del(`/api/angel/people/${E.id}`).then(() => (t(null), i("已刪除居民"), A()));
    }, children: "確認刪除" })] }) }), children: "刪除" })] }, E.id)), o.jsx("button", { className: "an-soft", onClick: () => a("/feed/explore"), children: "查看居民" })] }), o.jsx(aHA, {}), o.jsxs("section", { className: "an-glass an-setting", children: [o.jsx("h3", { children: "世界事件紀錄" }), e.world.log.length ? e.world.log.map((E, d) => o.jsxs("div", { className: "an-worldlog", children: [o.jsxs("span", { className: "an-muted", children: ["DAY ", E.day, " · ", Mr(E.time)] }), o.jsx("p", { children: E.text })] }, d)) : o.jsx("p", { className: "an-muted", children: "尚未推進世界。" })] }), o.jsxs("section", { className: "an-glass an-setting", children: [o.jsx("h3", { children: "本機資料" }), o.jsx("p", { className: "an-muted", children: "這裡可備份廣場貼文、留言、追蹤、群聊與社群設定。角色的一般貼文與底下的留言由角色動態保存。從朋友圈發布的限動原稿由本機朋友圈保存。" }), o.jsxs("div", { className: "an-flex an-wrap", children: [o.jsx("button", { className: "an-soft", onClick: () => {
      B();
    }, children: "匯出 JSON 備份" }), o.jsx("button", { className: "an-soft", onClick: () => r.current?.click(), children: "匯入 JSON 備份" }), o.jsx("input", { ref: r, type: "file", accept: "application/json,.json", hidden: true, onChange: (E) => {
      c(E.target.files?.[0]).finally(() => E.target.value = "");
    } }), o.jsx("button", { className: "an-soft danger", onClick: () => t({ title: "重置全部資料？", body: o.jsxs(o.Fragment, { children: [o.jsx("p", { children: "重置會清除你和居民的廣場貼文、這些貼文下的留言，以及私訊、群聊、通知、居民和個人設定。角色的貼文、限動及貼文下的留言會保留。" }), o.jsx("button", { className: "an-primary", onClick: () => {
      oA.post("/api/angel/reset", { scope: "all" }).then(() => (t(null), i("已重置為初始資料"), A(), a("/feed")), error => i(`重置失敗：${error.message}`));
    }, children: "確認重置" })] }) }), children: "重置全部資料" })] })] }), o.jsxs("section", { className: "an-glass an-setting", children: [o.jsx("h3", { children: "其他頁面" }), o.jsxs("div", { className: "an-flex an-wrap", children: [o.jsx(fa, { className: "an-soft", style: { textDecoration: "none" }, to: "/feed/saved", children: "收藏貼文" }), o.jsx(fa, { className: "an-soft", style: { textDecoration: "none" }, to: "/feed/notes", children: "通知中心" }), o.jsx(fa, { className: "an-soft", style: { textDecoration: "none" }, to: "/feed/me", children: "個人主頁" })] })] })] });
  }
  function rHA() {
    const e = ia(), A = Ct();
    return M.useEffect(() => {
      const t = e.pathname.match(/^\/feed\/(?:club|dm)(?:\/([^/]+))?\/?$/);
      t && A(t[1] ? `/feed/messages/${t[1]}` : "/feed/messages", { replace: true });
    }, [e.pathname, A]), null;
  }
  const zh = [{ to: "/feed", label: "動態廣場", icon: Mc, end: true }, { to: "/feed/explore", label: "探索話題", icon: Yl }, { to: "/feed/clubs", label: "興趣社團", icon: RQ }, { to: "/feed/messages", label: "訊息", icon: Sr }, { to: "/feed/notes", label: "通知", icon: up }], gHA = [{ to: "/feed/saved", label: "收藏", icon: XsA }, { to: "/feed/me", label: "個人主頁", icon: dM }, { to: "/feed/settings", label: "設定", icon: uaA }], lHA = [zh[0], zh[1], zh[2], zh[3], { to: "/feed/me", label: "我的", icon: dM }];
  function IHA() {
    const e = Lt((W) => W.boot), A = ia(), t = Ct(), [i] = Vl(), [n, s] = M.useState(null), [a, r] = M.useState(false), [g, I] = M.useState(OOA), [C, B] = M.useState(0), [c, E] = M.useState(null), [d, f] = M.useState(null), [m, p] = M.useState(null), y = M.useRef(void 0);
    rHA();
    const currentHome = M.useRef(null);
    const mounted = M.useRef(false);
    const S = M.useCallback(async () => {
      if (!mounted.current) return;
      currentHome.current?.abort();
      const controller = new AbortController();
      currentHome.current = controller;
      try {
        const data = await oA.read("/api/angel/home", controller.signal);
        if (currentHome.current === controller) { s(data); r(false); }
      } catch {
        if (currentHome.current === controller) r(true);
      } finally {
        if (currentHome.current === controller) currentHome.current = null;
      }
    }, []);
    M.useEffect(() => {
      mounted.current = true;
      void S();
      return () => {
        mounted.current = false;
        currentHome.current?.abort();
        currentHome.current = null;
        window.clearTimeout(y.current);
      };
    }, [S]), M.useEffect(() => {
      const W = i.get("c");
      W && A.pathname === "/feed" && t(`/feed/u/${W}`, { replace: true });
    }, [i, A.pathname, t]), M.useEffect(() => (document.documentElement.dataset.wide = "angel", () => {
      delete document.documentElement.dataset.wide, delete document.documentElement.dataset.angelTheme;
    }), []), M.useEffect(() => {
      document.documentElement.dataset.angelTheme = g;
    }, [g]);
    M.useEffect(() => _A.onEvent(event => {
      if (event.scope !== "moments-audience") return;
      const removed = event.withdrawn || [];
      p(modal => modal && removed.includes(modal.postId) ? null : modal);
      E(image => image && removed.includes(image.postId) ? null : image);
      B(tick => tick + 1);
      void S();
    }), [S]);
    const b = M.useCallback((W) => {
      f(W), window.clearTimeout(y.current), y.current = window.setTimeout(() => f(null), 3e3);
    }, []), L = n?.auto, x = !!m;
    M.useEffect(() => {
      if (!L?.on) return;
      const W = window.setInterval(() => {
        const _ = document.activeElement, nA = !!_ && /^(INPUT|TEXTAREA|SELECT)$/.test(_.tagName);
        document.hidden || x || nA || oA.post("/api/angel/tick").then((rA) => {
          rA.ran && (B((CA) => CA + 1), S());
        }).catch(() => {
        });
      }, L.interval * 1e3);
      return () => window.clearInterval(W);
    }, [L?.on, L?.interval, x, S]);
    const J = (W) => {
      I(W), HOA(W);
    }, R = M.useCallback((W, _) => {
      if (W === "user") {
        const rA = n?.me;
        return { id: "user", type: W, name: rA?.name ?? (e.user.nickname || e.user.name || "我"), handle: rA?.handle ?? "me", emoji: (rA?.name ?? "我").slice(0, 1), colors: ["#ddd1ff", "#ddd1ff"], avatar: rA?.avatar ?? e.user.avatar ?? null, linkable: true, kind: "user" };
      }
      if (W === "npc") return { id: _, type: W, name: _, handle: null, emoji: _.slice(0, 1), colors: ["#e6def5", "#e6def5"], avatar: null, linkable: false, kind: "npc" };
      const nA = n?.people.find((rA) => rA.id === _);
      return nA ? { id: _, type: W, name: nA.name, handle: nA.handle, emoji: nA.emoji, colors: nA.colors, avatar: nA.kind === "character" ? e.characters.find((rA) => rA.id === _)?.avatar ?? nA.avatar : nA.avatar, linkable: true, kind: nA.kind } : { id: _, type: W, name: W === "character" ? "（已刪除）" : "網友", handle: null, emoji: "✧", colors: ["#e6def5", "#e6def5"], avatar: null, linkable: false, kind: "netizen" };
    }, [n, e]), Y = M.useMemo(() => n ? { home: n, reload: S, who: R, theme: g, setTheme: J, tick: C, bump: () => B((W) => W + 1), userAvatar: e.user.avatar ?? null, showImages: (W, _, postId) => E({ list: W, i: _, postId }), toast: b, modal: p } : null, [n, S, R, g, C, e.user.avatar, b]), O = (A.pathname.replace(/\/+$/, "") || "/feed").split("/").slice(2);
    let P = null;
    Y && (O[0] === "explore" ? P = o.jsx(zOA, {}) : O[0] === "clubs" ? P = o.jsx(XOA, {}) : O[0] === "messages" && O[1] ? P = o.jsx(eHA, { id: O[1] }, O[1]) : O[0] === "messages" ? P = o.jsx(AHA, {}) : O[0] === "notes" ? P = o.jsx(tHA, {}) : O[0] === "saved" ? P = o.jsx(iHA, {}) : O[0] === "me" ? P = o.jsx(aV, { id: null }, "me") : O[0] === "u" && O[1] ? P = o.jsx(aV, { id: O[1] }, O[1]) : O[0] === "settings" ? P = o.jsx(oHA, {}) : P = o.jsx(POA, {}));
    const z = (W) => o.jsxs(pC, { to: W.to, end: "end" in W ? W.end : false, className: ({ isActive: _ }) => _ ? "active" : "", children: [o.jsx(W.icon, { size: 19, strokeWidth: 1.7, "aria-hidden": true }), o.jsxs("span", { children: [W.label, W.to === "/feed/notes" && !!n?.unread && o.jsx("span", { className: "an-unread", children: " ·" }), W.to === "/feed/messages" && !!n?.dmUnread && o.jsx("span", { className: "an-unread", children: " ·" })] })] }, W.to), q = n ? (n.topics.length ? n.topics.map((W) => W.tag) : n.trendFallback).slice(0, 5) : [], H = n ? n.people.filter((W) => W.kind !== "character") : [];
    return o.jsxs("div", { className: `page angel${g === "dark" ? " dark" : ""}`, children: [o.jsxs("div", { className: "an-shell", children: [o.jsxs("aside", { className: "an-side an-glass an-sidebar", "aria-label": "ANGEL.NET 導覽", children: [o.jsxs(fa, { to: "/feed", className: "an-brand", children: [o.jsx(WOA, {}), o.jsxs("div", { children: [o.jsx("strong", { children: "ANGEL.NET" }), o.jsx("div", { className: "an-eyebrow", children: "電子天使網絡" })] })] }), o.jsx("button", { className: "an-primary an-wide", onClick: () => t("/feed?compose=1"), children: "＋ 發布新訊息" }), o.jsx("div", { className: "an-navlabel", children: "NETWORK / 01" }), o.jsx("nav", { className: "an-nav", children: zh.map(z) }), o.jsx("div", { className: "an-navlabel", children: "PERSONAL / 02" }), o.jsx("nav", { className: "an-nav", children: gHA.map(z) }), n && Y && o.jsxs(fa, { to: "/feed/me", className: "an-me", children: [o.jsx(Oo, { who: R("user", "user") }), o.jsxs("div", { className: "an-grow", children: [o.jsx("b", { children: n.me.name }), o.jsxs("div", { className: "an-muted", children: ["@", n.me.handle] })] }), o.jsx(Ft, { size: 18, strokeWidth: 1.7 })] })] }), o.jsxs("main", { children: [o.jsx("nav", { className: "an-mnav", "aria-label": "ANGEL.NET 導覽", children: lHA.map(z) }), a && o.jsxs("div", { className: "an-glass an-empty", children: ["讀不到 ANGEL.NET。", o.jsx("button", { className: "an-soft", onClick: () => {
      S();
    }, children: "再試一次" })] }), !n && !a && o.jsx("div", { className: "an-glass an-empty", children: "✦ 正在連接 ANGEL.NET…" }), Y && o.jsx(CG.Provider, { value: Y, children: P })] }), n && Y && o.jsxs("aside", { className: "an-right", "aria-label": "社群終端", children: [o.jsxs("section", { className: "an-glass an-widget", children: [o.jsx("div", { className: "an-eyebrow", children: "WORLD / 001" }), o.jsxs("div", { className: "an-between", children: [o.jsx("h3", { style: { margin: "4px 0" }, children: "星月市・社群終端" }), o.jsx(BJA, { size: 19, strokeWidth: 1.7, "aria-hidden": true })] }), o.jsx("div", { className: "an-divider" }), o.jsxs("div", { className: "an-between", children: [o.jsx("span", { className: "an-muted", children: "虛構居民" }), o.jsx("b", { children: H.length })] }), o.jsxs("div", { className: "an-between", children: [o.jsx("span", { className: "an-muted", children: "世界回合" }), o.jsxs("b", { children: ["DAY ", String(n.world.day).padStart(2, "0")] })] }), o.jsxs("button", { className: "an-soft an-wide", style: { marginTop: 12 }, onClick: () => {
      oA.post("/api/angel/tick", { force: true }).then((W) => {
        b(W.ran ? "已推進一個世界回合" : "這一小時推進太多次了，晚點再試"), B((_) => _ + 1), S();
      });
    }, children: ["推進社群事件 ", o.jsx(Jn, { size: 14, strokeWidth: 1.7, style: { verticalAlign: -2 } })] }), o.jsx("div", { className: "an-muted", style: { marginTop: 7 }, children: n.auto.on ? `自動模擬 · ${n.auto.interval} 秒／回合` : "手動模擬" })] }), o.jsxs("section", { className: "an-glass an-widget", children: [o.jsxs("div", { className: "an-between", children: [o.jsx("h3", { children: "熱門話題" }), o.jsx("span", { className: "an-eyebrow", children: "TREND" })] }), q.map((W, _) => o.jsxs("button", { className: "an-trend", onClick: () => t(`/feed/explore?q=${encodeURIComponent(W)}`), children: [o.jsxs("span", { className: "an-muted", children: ["0", _ + 1, " / 話題"] }), o.jsxs("b", { children: ["#", W] })] }, W))] }), o.jsxs("section", { className: "an-glass an-widget", children: [o.jsx("h3", { children: "探索虛構居民" }), H.slice(0, 4).map((W) => o.jsxs("div", { className: "an-item", children: [o.jsx(Oo, { who: R("netizen", W.id), size: "sm" }), o.jsxs(fa, { to: `/feed/u/${W.id}`, className: "an-grow", style: { color: "inherit", textDecoration: "none" }, children: [o.jsx("b", { children: W.name }), o.jsxs("div", { className: "an-muted", children: ["@", W.handle] })] }), o.jsx("button", { className: "an-soft an-small", onClick: () => {
      oA.post(`/api/angel/people/${W.id}/follow`).then(() => (B((_) => _ + 1), S()));
    }, children: W.following ? "已追蹤" : "＋追蹤" })] }, W.id))] }), o.jsxs("div", { className: "an-foot", children: ["ANGEL.NET · 餘溫社群終端", o.jsx("br", {}), "資料儲存於這台裝置。", o.jsx(fa, { className: "an-action", to: "/feed/settings", children: "隱私與設定" })] })] })] }), m && o.jsx("div", { className: "an-modal", onClick: (W) => W.target === W.currentTarget && p(null), children: o.jsxs("div", { className: "an-glass an-modalbox", role: "dialog", "aria-modal": "true", "aria-label": m.title, children: [o.jsxs("div", { className: "an-between", children: [o.jsx("h2", { children: m.title }), o.jsx("button", { className: "an-x", "aria-label": "關閉", onClick: () => p(null), children: "×" })] }), Y && o.jsx(CG.Provider, { value: Y, children: m.body })] }) }), d && o.jsx("div", { className: "an-toast", role: "status", children: d }), c && o.jsxs("div", { className: "mo-viewer", role: "dialog", "aria-modal": "true", "aria-label": `圖片 ${c.i + 1}／${c.list.length}`, onClick: () => E(null), children: [o.jsx("img", { src: c.list[c.i], alt: "", onClick: (W) => W.stopPropagation() }), o.jsx("button", { className: "mo-viewer-x", "aria-label": "關閉", onClick: () => E(null), children: o.jsx(rn, { size: 20 }) }), c.list.length > 1 && o.jsxs("div", { className: "mo-viewer-nav", onClick: (W) => W.stopPropagation(), children: [o.jsx("button", { disabled: c.i === 0, onClick: () => E({ ...c, i: c.i - 1 }), children: "上一張" }), o.jsxs("span", { children: [c.i + 1, "／", c.list.length] }), o.jsx("button", { disabled: c.i === c.list.length - 1, onClick: () => E({ ...c, i: c.i + 1 }), children: "下一張" })] })] })] });
  }
  return { IHA };
}
