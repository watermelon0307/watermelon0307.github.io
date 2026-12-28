// The shell retains the React instance, session and database.
export const inputs = "CT Ct Jl Jn KC Lt M Mc Mr Ol Ot Qr Sb Tl Vl Xi YoA _A ai ee fs hDA i1 o oA rn so wn zI";
export function create({CT, Ct, Jl, Jn, KC, Lt, M, Mc, Mr, Ol, Ot, Qr, Sb, Tl, Vl, Xi, YoA, _A, ai, ee, fs, hDA, i1, o, oA, rn, so, wn, zI}) {
const AG = ee("Armchair", [["path", { d: "M19 9V6a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v3", key: "irtipd" }], ["path", { d: "M3 16a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-9a.5.5 0 0 1-.5-.5V11a2 2 0 0 0-4 0z", key: "1qyhux" }], ["path", { d: "M5 18v2", key: "ppbyun" }], ["path", { d: "M19 18v2", key: "gy7782" }]]);
function cHA({ freeText: e, freeNote: A, paid: t, compact: i = false, coinSize: n = 64 }) {
  const s = t?.freeName ?? "免費虹幣";
  return i ? o.jsxs("div", { className: "coin-wallet compact", children: [o.jsxs("span", { className: "coin-mini", "data-currency": "free", children: [o.jsx(zI, { kind: "free", size: n, still: true }), o.jsx("span", { children: s }), o.jsx("b", { children: e })] }), t && o.jsxs("span", { className: "coin-mini", "data-currency": "paid", children: [o.jsx(zI, { kind: "paid", size: n, still: true }), o.jsx("span", { children: t.name }), o.jsx("b", { children: t.text }), o.jsx("span", { children: `・${t.store.text}` })] })] }) : o.jsxs("section", { className: "coin-wallet", "aria-label": "兩種虹幣的餘額", children: [o.jsxs("div", { className: "card coin-row", "data-currency": "free", children: [o.jsx(zI, { kind: "free", size: n, label: s }), o.jsxs("div", { className: "coin-row-body", children: [o.jsx("span", { className: "coin-row-name", children: `${s}（遊戲內取得）` }), o.jsx("span", { className: "coin-row-amount", children: e }), A && o.jsx("span", { className: "coin-row-hint", children: A }), t?.freeHint && o.jsx("span", { className: "coin-row-hint", children: t.freeHint })] })] }), t && o.jsxs("div", { className: "card coin-row", "data-currency": "paid", children: [o.jsx(zI, { kind: "paid", size: n, label: t.name }), o.jsxs("div", { className: "coin-row-body", children: [o.jsx("span", { className: "coin-row-name", children: `${t.name}（儲值取得）` }), o.jsx("span", { className: "coin-row-amount", children: t.text }), o.jsx("span", { className: "coin-status", "data-store": t.store.open ? "open" : "closed", children: t.store.text }), t.minorNote && o.jsx("span", { className: "coin-row-hint", children: t.minorNote })] })] }), t && o.jsx("p", { className: "coin-wallet-rule", children: `${t.rule}虹幣都是遊戲內的虛擬幣，不能兌換成現金。` })] });
}
function QHA() {
  const e = Ct(), [A, t] = M.useState(null), i = Lt((a) => a.boot);
  if (M.useEffect(() => {
    oA.get("/api/life/wallet").then(t);
  }, []), !A) return o.jsx("div", { className: "page no-tab" });
  const n = (a) => A.characters.find((r) => r.id === a)?.name ?? "TA", s = A.currency ?? i1;
  return o.jsxs("div", { className: "page no-tab", children: [o.jsx(ai, { title: "虛擬錢包" }), o.jsxs("div", { className: "page-pad", style: { paddingTop: 14 }, children: [o.jsx(cHA, { freeText: Qr(A.user, s), freeNote: hDA(A.user, s, A.hongbiPerYuan), paid: A.paid, coinSize: 72 }), o.jsx("div", { className: "section-title", children: "TA 們手上的零錢" }), o.jsx("div", { className: "list", children: A.characters.map((a) => o.jsxs("button", { className: "list-item", onClick: () => {
    const r = i.conversations.find((g) => g.type === "direct" && g.members[0] === a.id);
    r && e(`/chat/${r.id}`);
  }, children: [o.jsx(Xi, { ch: i.characters.find((r) => r.id === a.id), size: 32 }), o.jsx("span", { className: "grow", children: a.name }), o.jsx("span", { className: "muted", children: Qr(a.wallet, s) })] }, a.id)) }), o.jsx("p", { className: "small muted", children: "在聊天的「＋ › 轉帳」給 TA 錢。TA 過節時可能會發紅包給你。" }), o.jsx("div", { className: "section-title", children: "明細" }), A.tx.length === 0 && o.jsx("div", { className: "small muted", children: "還沒有紀錄" }), A.tx.map((a) => o.jsxs("div", { className: "mem row", children: [o.jsxs("span", { className: "grow", children: [a.direction === "to_char" ? `轉給 ${n(a.characterId)}` : a.direction === "spend" ? `${n(a.characterId)} 幫你點了 ${a.note}` : `${n(a.characterId)} 的${a.kind === "redpacket" ? "紅包" : "轉帳"}`, o.jsxs("div", { className: "small muted", children: [Mr(a.createdAt), a.note && a.direction !== "spend" ? `・${a.note}` : ""] })] }), o.jsxs("b", { style: { color: a.direction === "from_char" ? "var(--ok)" : "var(--ink-2)" }, children: [a.direction === "from_char" ? "+" : a.direction === "to_char" ? "−" : "", Qr(a.amount, s)] })] }, a.id))] })] });
}
const cWA = [{ value: "mall", label: "商城" }, { value: "bag", label: "我的物品" }], za = "me";
function mG({ value: e, onChange: A, characters: t, label: i }) {
  return o.jsxs("div", { className: "lv-target", role: "radiogroup", "aria-label": i, children: [o.jsx("span", { className: "lv-target-lab", children: i }), o.jsxs("div", { className: "lv-target-row", children: [o.jsx("button", { role: "radio", "aria-checked": e === za, className: `lv-who ${e === za ? "on" : ""}`, onClick: () => A(za), children: "自己" }), t.map((n) => o.jsxs("button", { role: "radio", "aria-checked": e === n.id, className: `lv-who ${e === n.id ? "on" : ""}`, onClick: () => A(n.id), children: [o.jsx(Xi, { ch: n, size: 22 }), o.jsx("span", { children: n.name })] }, n.id))] })] });
}
function mT({ what: e, onRetry: A }) {
  return o.jsxs("div", { className: "lv-error", role: "alert", children: [o.jsxs("div", { children: [e, "讀不到。"] }), o.jsx("button", { className: "btn sm", onClick: A, children: "再試一次" })] });
}
const cR = "自訂";
function BWA({ to: e, setTo: A, characters: t, onBalance: i, onBought: n }) {
  const [s, a] = M.useState(null), [r, g] = M.useState(false), [I, C] = M.useState("全部"), [B, c] = M.useState(null), [E, d] = M.useState(""), [f, m] = M.useState(false), [p, y] = M.useState(""), [S, b] = M.useState(""), [L, x] = M.useState(""), [J, R] = M.useState(null), [Y, O] = M.useState(false), P = M.useCallback(() => {
    g(false), oA.get("/api/life/mall").then((BA) => {
      a(BA), i(BA.balance);
    }).catch(() => g(true));
  }, [i]);
  M.useEffect(P, [P]);
  const z = s?.balance ?? 0, q = e === za ? "自己" : t.find((BA) => BA.id === e)?.name ?? "TA", H = async (BA, hA) => {
    if (!f) {
      m(true);
      try {
        const mA = await oA.post("/api/life/mall/buy", BA);
        _A.toast({ title: e === za ? "買好了" : `送給${q}了`, body: `${mA.entry.item}${mA.points > 0 ? `・親密度 +${mA.points}` : ""}・餘額 ${wn(mA.balance)} 元` }), a((IA) => IA && { ...IA, balance: mA.balance }), i(mA.balance), n(), hA();
      } catch (mA) {
        _A.toast({ title: "沒有買成", body: mA.message });
      } finally {
        m(false);
      }
    }
  }, W = async (BA) => {
    O(true);
    try {
      const hA = new FormData();
      hA.append("file", await Ol(BA, Tl.item));
      const mA = await oA.upload("/api/upload", hA);
      R(mA.url);
    } catch (hA) {
      _A.toast({ title: "圖片沒傳上去", body: hA.message });
    } finally {
      O(false);
    }
  };
  if (r) return o.jsx(mT, { what: "商城", onRetry: P });
  if (!s) return o.jsx("div", { className: "lv-loading", children: "讀取商品中…" });
  const _ = ["全部", ...s.categories, cR], nA = s.items.filter((BA) => I === "全部" || BA.category === I), rA = Number(L), CA = p.trim().length > 0 && Number.isFinite(rA) && rA > 0 && rA <= s.custom.maxPrice;
  return o.jsxs("div", { children: [o.jsx(mG, { value: e, onChange: A, characters: t, label: "買給" }), o.jsx("div", { className: "lv-chips", role: "group", "aria-label": "商品分類", children: _.map((BA) => o.jsxs("button", { className: `lv-chip ${I === BA ? "on" : ""}`, "aria-pressed": I === BA, onClick: () => C(BA), children: [BA === cR && o.jsx(Jn, { size: 13, "aria-hidden": true }), BA] }, BA)) }), I === cR ? o.jsxs("div", { className: "card lv-custom", children: [o.jsxs("p", { className: "small muted", style: { marginTop: 0 }, children: ["商城裡沒有的東西，自己做一個：取名字、寫兩句描述、定個價，還可以放一張圖。", e === za ? "" : `送出後${q}會收到這份禮物。`] }), o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "名稱" }), o.jsx("input", { className: "input", maxLength: s.custom.nameMax, placeholder: "手寫的生日卡片", value: p, onChange: (BA) => y(BA.target.value) })] }), o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "描述" }), o.jsx("textarea", { className: "input", rows: 2, maxLength: s.custom.descMax, placeholder: "裡面寫了三行字，還畫了一隻貓", value: S, onChange: (BA) => b(BA.target.value) })] }), o.jsxs("label", { className: "field", children: [o.jsxs("span", { children: ["價格（元，最多 ", wn(s.custom.maxPrice), "）"] }), o.jsx("input", { className: "input", inputMode: "numeric", value: L, onChange: (BA) => x(BA.target.value.replace(/\D/g, "")) })] }), o.jsx("div", { className: "lv-upload", children: J ? o.jsxs("div", { className: "lv-upload-img", children: [o.jsx("img", { src: J, alt: "商品圖片" }), o.jsx("button", { "aria-label": "拿掉圖片", onClick: () => R(null), children: o.jsx(rn, { size: 15 }) })] }) : o.jsxs("label", { className: "lv-upload-btn", children: [o.jsx(KC, { size: 20, "aria-hidden": true }), o.jsx("span", { children: Y ? "上傳中…" : "放一張圖（可不放）" }), o.jsx("input", { type: "file", accept: "image/*", hidden: true, disabled: Y, onChange: (BA) => {
    const hA = BA.target.files?.[0];
    BA.target.value = "", hA && W(hA);
  } })] }) }), CA && rA > z && o.jsxs("div", { className: "small lv-short", children: ["餘額不夠（還差 ", wn(rA - z), " 元）"] }), o.jsx("button", { className: "btn primary block", disabled: f || !CA || rA > z, onClick: () => {
    H({ custom: { name: p.trim(), desc: S.trim(), price: rA, image: J ?? void 0 }, to: e }, () => {
      y(""), b(""), x(""), R(null);
    });
  }, children: f ? "處理中…" : e === za ? "買下來" : `送給${q}` })] }) : nA.length === 0 ? o.jsx(so, { icon: o.jsx(CT, { size: 30 }), children: "這個分類還沒有商品" }) : o.jsx("div", { className: "lv-grid", children: nA.map((BA) => o.jsxs("button", { className: "lv-good", onClick: () => {
    c(BA), d("");
  }, children: [o.jsxs("span", { className: "lv-good-tags", children: [o.jsx("span", { className: "lv-tag", children: BA.category }), BA.big && o.jsxs("span", { className: "lv-tag gift", children: [o.jsx(Jl, { size: 11, "aria-hidden": true }), " 貴重"] }), BA.homeSlot && o.jsxs("span", { className: "lv-tag", children: [o.jsx(AG, { size: 11, "aria-hidden": true }), " 可擺小家"] })] }), o.jsx("span", { className: "lv-good-name", children: BA.name }), o.jsx("span", { className: "lv-good-desc", children: BA.desc }), o.jsxs("span", { className: "lv-price", children: [wn(BA.price), " 元"] })] }, BA.id)) }), o.jsx(Ot, { open: !!B, onClose: () => c(null), title: B?.name, children: B && o.jsxs("div", { className: "lv-detail", children: [o.jsxs("div", { className: "lv-good-tags", children: [o.jsx("span", { className: "lv-tag", children: B.category }), B.big && o.jsxs("span", { className: "lv-tag gift", children: [o.jsx(Jl, { size: 11, "aria-hidden": true }), " 貴重（送出會留下一張回憶卡）"] }), B.homeSlot && o.jsxs("span", { className: "lv-tag", children: [o.jsx(AG, { size: 11, "aria-hidden": true }), " 可以擺進小家"] })] }), o.jsx("p", { className: "lv-detail-desc", children: B.desc }), o.jsx(mG, { value: e, onChange: A, characters: t, label: "買給" }), e !== za && o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "附一句話" }), o.jsx("input", { className: "input", maxLength: 40, placeholder: "看到就想到你", value: E, onChange: (BA) => d(BA.target.value) })] }), o.jsxs("div", { className: "lv-detail-pay", children: [o.jsxs("div", { children: [o.jsxs("div", { className: "lv-cart-total", children: [wn(B.price), " 元"] }), o.jsx("div", { className: `small ${B.price > z ? "lv-short" : "muted"}`, children: B.price > z ? `餘額不夠（還差 ${wn(B.price - z)} 元）` : `餘額 ${wn(z)} 元` })] }), o.jsx("button", { className: "btn primary", disabled: f || B.price > z, onClick: () => {
    H({ itemId: B.id, to: e, note: E.trim() || void 0 }, () => c(null));
  }, children: f ? "處理中…" : e === za ? "買給自己" : `送給${q}` })] })] }) })] });
}
function EWA({ version: e }) {
  const A = Lt((f) => f.boot), [t, i] = M.useState(null), n = async (f, m) => {
    try {
      const p = `gift:${f.itemId}`, y = await oA.post(`/api/home/${m}/place`, { itemId: p }), S = A.characters.find((L) => L.id === m)?.name ?? "TA", b = YoA(y, p, f.item, S);
      b.kind === "placed" ? _A.toast({ title: "擺進小家了", body: `在你和${S}的小家，點這裡去看看`, url: `/home/${m}` }) : _A.toast({ title: b.title, body: b.kind === "pending" ? `${b.body}點這裡去看看。` : b.body, url: `/home/${m}` });
    } catch (p) {
      _A.toast({ title: "沒有擺成功", body: p.message });
    }
  }, [s, a] = M.useState(null), [r, g] = M.useState(false), [I, C] = M.useState("all"), B = M.useCallback(() => {
    g(false), oA.get("/api/life/inventory").then(a).catch(() => g(true));
  }, []);
  if (M.useEffect(B, [B, e]), r) return o.jsx(mT, { what: "我的物品", onRetry: B });
  if (!s) return o.jsx("div", { className: "lv-loading", children: "讀取中…" });
  const c = (f) => f.from !== "user" ? "got" : f.to === "user" ? "mine" : "sent", E = s.filter((f) => I === "all" || c(f) === I), d = (f) => new Date(f).toLocaleDateString("zh-TW");
  return o.jsxs("div", { children: [o.jsx("div", { className: "lv-chips", role: "group", "aria-label": "篩選", children: [["all", "全部"], ["got", "TA 送我的"], ["sent", "我送出的"], ["mine", "自己買的"]].map(([f, m]) => o.jsx("button", { className: `lv-chip ${I === f ? "on" : ""}`, "aria-pressed": I === f, onClick: () => C(f), children: m }, f)) }), E.length === 0 ? o.jsx(so, { icon: o.jsx(Sb, { size: 30 }), children: s.length === 0 ? "還沒有任何東西。去商城逛逛，或等 TA 送你一份禮物。" : "這一類還沒有東西" }) : o.jsx("ul", { className: "lv-bag", children: E.map((f) => {
    const m = c(f);
    return o.jsxs("li", { children: [f.image ? o.jsx("img", { className: "lv-bag-img", src: f.image, alt: "" }) : o.jsx("span", { className: `lv-bag-ic ${m}`, "aria-hidden": true, children: m === "got" ? o.jsx(Jl, { size: 18 }) : f.homeSlot ? o.jsx(AG, { size: 18 }) : o.jsx(Sb, { size: 18 }) }), o.jsxs("div", { className: "lv-bag-main", children: [o.jsx("div", { className: "lv-bag-name", children: f.item }), o.jsxs("div", { className: "small muted", children: [m === "got" ? `${f.fromName}送你的` : m === "sent" ? `送給${f.toName}` : "自己買的", "・", d(f.createdAt), f.category ? `・${f.category}` : ""] }), f.note && o.jsxs("div", { className: "lv-bag-note", children: ["「", f.note, "」"] }), f.homeSlot && f.itemId && o.jsxs("button", { className: "btn sm lv-bag-place", onClick: () => {
      const p = m === "got" ? f.from : m === "sent" ? f.to : null;
      p ? n(f, p) : i(f);
    }, children: [o.jsx(Mc, { size: 14, "aria-hidden": true }), " 擺進小家"] })] })] }, f.id);
  }) }), o.jsxs(Ot, { open: !!t, onClose: () => i(null), title: "擺到哪個小家？", children: [o.jsx("p", { className: "small muted", style: { marginTop: 0 }, children: "自己買的家具，每個小家都可以擺一份。" }), o.jsx("div", { className: "lv-home-pick", children: A.characters.map((f) => o.jsxs("button", { className: "lv-home-who", onClick: () => {
    const m = t;
    i(null), m && n(m, f.id);
  }, children: [o.jsx(Xi, { ch: f, size: 40 }), o.jsx("span", { children: f.name })] }, f.id)) })] })] });
}
function QWA() {
  const e = Lt((m) => m.boot), [A, t] = Vl(), i = e.characters, n = A.get("to"), [s, a] = M.useState(n && i.some((m) => m.id === n) ? n : za), r = A.get("tab"), g = r === "bag" ? r : "mall", [I, C] = M.useState(null), [B, c] = M.useState(0), E = (m) => {
    const p = new URLSearchParams(A);
    p.set("tab", m), t(p, { replace: true });
  }, d = M.useCallback((m) => C(m), []), f = M.useCallback(() => c((m) => m + 1), []);
  return o.jsxs("div", { className: "page no-tab lv-page", children: [o.jsx(ai, { title: "商城", right: I !== null ? o.jsxs("span", { className: "lv-balance", "aria-label": `餘額 ${wn(I)} 元`, children: [wn(I), " 元"] }) : void 0 }), o.jsxs("div", { className: "page-pad lv-pad", children: [o.jsx(fs, { value: g, options: cWA, onChange: E }), o.jsxs("div", { className: "lv-body", children: [g === "mall" && o.jsx(BWA, { to: s, setTo: a, characters: i, onBalance: d, onBought: f }), g === "bag" && o.jsx(EWA, { version: B })] })] })] });
}
return { QHA, QWA };
}
