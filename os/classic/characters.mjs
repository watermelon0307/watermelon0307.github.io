// Loaded only when this classic screen is requested. The parent owns
// the existing React instance, local database, and signed-in session.
export const inputs = "A5A CS Ci Ct DJA Db EM Ft Gb H8 Hi HjA IT IaA Jn KC KaA Lt M Mb O8 OD Ol Ot P_A RQ Sc Sr Tl To Vl Vs WC Xi Yl Za ZaA Ze Zo _A _E __A _aA _w a5A ai bb c7 dJA dM e5A fM fs gT go hG i5A iJ kQ kb ks l5A m3 maA mh nJ nT o oA pJA pV rn s5A so uS vQ vaA yb ywReviewCharacter ywSessionOwner";
export function create({A5A, CS, Ci, Ct, DJA, Db, EM, Ft, Gb, H8, Hi, HjA, IT, IaA, Jn, KC, KaA, Lt, M, Mb, O8, OD, Ol, Ot, P_A, RQ, Sc, Sr, Tl, To, Vl, Vs, WC, Xi, Yl, Za, ZaA, Ze, Zo, _A, _E, __A, _aA, _w, a5A, ai, bb, c7, dJA, dM, e5A, fM, fs, gT, go, hG, i5A, iJ, kQ, kb, ks, l5A, m3, maA, mh, nJ, nT, o, oA, pJA, pV, rn, s5A, so, uS, vQ, vaA, yb, ywReviewCharacter, ywSessionOwner}) {
  function iYA({ s: e, busy: A, onShare: t, onDelete: i }) {
    const [n, s] = M.useState(false);
    return o.jsxs("li", { className: "stk-tile", children: [o.jsx("div", { className: "stk-thumb", children: n ? o.jsx("span", { className: "small muted", children: "圖片載不到" }) : o.jsx("img", { src: e.url, alt: "", loading: "lazy", onError: () => s(true) }) }), o.jsx("div", { className: "stk-name", children: e.name }), o.jsx("div", { className: "stk-meaning small muted", children: e.meaning || "（沒寫語意）" }), o.jsxs("div", { className: "stk-acts", children: [o.jsxs("button", { type: "button", className: `stk-share ${e.shared ? "on" : ""}`, "aria-pressed": e.shared, disabled: A, onClick: t, "aria-label": `${e.name}：所有角色共用`, title: e.shared ? "共用中" : "共用", children: [o.jsx(RQ, { size: 14, "aria-hidden": true }), " ", e.shared && o.jsx(Sc, { size: 12, strokeWidth: 3, className: "stk-share-ck", "aria-hidden": true }), o.jsx("span", { className: "stk-share-t", children: e.shared ? "共用中" : "共用" })] }), o.jsx("button", { type: "button", className: "stk-del", disabled: A, onClick: i, "aria-label": `刪除表情包：${e.name}`, children: o.jsx(Vs, { size: 15, "aria-hidden": true }) })] })] });
  }
  function nYA({ characterId: e, name: A, onCount: t }) {
    const [i, n] = M.useState(null), [s, a] = M.useState(false), [r, g] = M.useState(false), [I, C] = M.useState(null), [B, c] = M.useState(""), [E, d] = M.useState(""), [f, m] = M.useState(false), [p, y] = M.useState(""), [S, b] = M.useState(null), L = M.useRef(null), x = M.useCallback(() => {
      a(false), oA.get(`/api/characters/${e}/stickers`).then((z) => {
        n(z), t?.(z.own.length + z.shared.length);
      }).catch(() => a(true));
    }, [e]);
    M.useEffect(x, [x]);
    const J = async (z, q) => {
      if (!r) {
        g(true);
        try {
          await z(), x();
        } catch (H) {
          _A.toast({ title: q, body: H.message });
        } finally {
          g(false);
        }
      }
    }, R = async (z) => {
      const q = new FormData();
      q.append("file", z);
      try {
        const H = await oA.upload("/api/upload", q);
        C(H), B || c(z.name.replace(/\.[^.]+$/, "").slice(0, 16));
      } catch (H) {
        _A.toast({ title: "圖片沒有上傳成功", body: H.message });
      }
    }, Y = () => J(async () => {
      await oA.post(`/api/characters/${e}/stickers`, { name: B, meaning: E, url: I?.url, shared: f }), C(null), c(""), d("");
    }, "沒有加成功");
    M.useEffect(() => {
      if (!p.trim()) {
        b(null);
        return;
      }
      let z = true;
      const q = window.setTimeout(() => {
        oA.post("/api/stickers/import", { characterId: e, text: p, shared: f, dryRun: true }).then((H) => z && b(H)).catch(() => z && b(null));
      }, 300);
      return () => {
        z = false, window.clearTimeout(q);
      };
    }, [p, f, e]);
    const O = () => J(async () => {
      const z = await oA.post("/api/stickers/import", { characterId: e, text: p, shared: f });
      _A.toast({ title: `匯入了 ${z.added} 張`, body: z.skipped.length ? `${z.skipped.length} 行沒有匯入` : "" }), y(""), b(null);
    }, "沒有匯入成功"), P = i ? [...i.own, ...i.shared] : [];
    return o.jsxs("div", { className: "stk", children: [o.jsxs("p", { className: "ve-note", children: ["放你自己的圖，並寫上", o.jsx("b", { children: "語意" }), "（什麼時候用），", A || "TA", "才知道哪一張該在什麼時候發。這裡不內建任何表情包。", i && `每輪最多讓 TA 看到 ${i.contextMax} 張。`] }), s && o.jsxs("p", { className: "small muted", children: ["讀不到表情包。", o.jsx("button", { type: "button", className: "btn ghost sm", onClick: x, children: "再試一次" })] }), i && !P.length && o.jsx("div", { className: "stk-empty small muted", children: "還沒有表情包。從下面上傳一張，或貼上一批網址。" }), P.length > 0 && o.jsx("ul", { className: "stk-grid", children: P.map((z) => o.jsx(iYA, { s: z, busy: r, onShare: () => {
      J(() => oA.put(`/api/stickers/${z.id}`, { shared: !z.shared, characterId: e }), "沒有改成功");
    }, onDelete: () => {
      confirm(`刪除表情包「${z.name}」？${z.shared ? "這張是所有角色共用的。" : ""}`) && J(() => oA.del(`/api/stickers/${z.id}`), "沒有刪掉");
    } }, z.id)) }), o.jsxs("label", { className: "stk-shared-row", children: [o.jsx("input", { type: "checkbox", checked: f, onChange: (z) => m(z.target.checked) }), o.jsx("span", { children: "新加的表情包給所有角色共用" })] }), o.jsxs("div", { className: "stk-add", children: [o.jsx("div", { className: "stk-add-title", children: "上傳一張" }), o.jsxs("div", { className: "stk-add-row", children: [o.jsx("button", { type: "button", className: "stk-pick", onClick: () => L.current?.click(), "aria-label": I ? "換一張圖片" : "選一張圖片", children: I ? o.jsx("img", { src: I.url, alt: "" }) : o.jsx(KC, { size: 22, "aria-hidden": true }) }), o.jsx("input", { ref: L, type: "file", accept: "image/*", hidden: true, onChange: (z) => {
      const q = z.target.files?.[0];
      z.target.value = "", q && R(q);
    } }), o.jsxs("div", { className: "stk-add-fields", children: [o.jsx("input", { className: "input", value: B, maxLength: 16, placeholder: "名稱，例：貓貓探頭", "aria-label": "表情包名稱", onChange: (z) => c(z.target.value) }), o.jsx("input", { className: "input", value: E, maxLength: 40, placeholder: "語意，例：好奇、偷看、等你回", "aria-label": "表情包語意", onChange: (z) => d(z.target.value) })] })] }), o.jsx("button", { type: "button", className: "btn sm", disabled: r || !I || !B.trim(), onClick: () => {
      Y();
    }, children: "加入" })] }), o.jsxs("div", { className: "stk-add", children: [o.jsx("div", { className: "stk-add-title", children: "貼上一批" }), o.jsxs("p", { className: "small muted stk-format", children: ["一行一張：", o.jsx("code", { children: "名稱|語意 圖片網址" })] }), o.jsx("textarea", { className: "input stk-paste", rows: 4, value: p, placeholder: `貓貓探頭|好奇、偷看 https://…/a.png
  拍桌|生氣、不可以 https://…/b.gif`, "aria-label": "貼上一批表情包", onChange: (z) => y(z.target.value) }), S && o.jsxs("div", { className: "stk-preview", role: "status", children: [o.jsxs("div", { className: "small", children: ["會匯入 ", o.jsx("b", { children: S.items.length }), " 張", S.skipped.length > 0 && `，${S.skipped.length} 行不會匯入`] }), S.items.length > 0 && o.jsxs("ul", { className: "stk-pre-list", children: [S.items.slice(0, 8).map((z, q) => o.jsxs("li", { children: [o.jsx("b", { children: z.name }), o.jsx("span", { className: "small muted", children: z.meaning || "（沒寫語意）" })] }, q)), S.items.length > 8 && o.jsxs("li", { className: "small muted", children: ["…還有 ", S.items.length - 8, " 張"] })] }), S.skipped.length > 0 && o.jsxs("ul", { className: "stk-skip-list", children: [S.skipped.slice(0, 6).map((z, q) => o.jsxs("li", { children: [o.jsx("span", { className: "stk-skip-line", children: z.line }), o.jsx("span", { className: "small", children: z.reason })] }, q)), S.skipped.length > 6 && o.jsxs("li", { className: "small muted", children: ["…還有 ", S.skipped.length - 6, " 行"] })] })] }), o.jsxs("button", { type: "button", className: "btn sm", disabled: r || !S?.items.length, onClick: () => {
      O();
    }, children: ["匯入", S?.items.length ? ` ${S.items.length} 張` : ""] })] })] });
  }
  function ATA() {
    return "speechSynthesis" in window ? speechSynthesis.getVoices().filter((e) => e.lang.startsWith("zh")) : [];
  }
  function Y8({ v: e, active: A, busy: t, onVeto: i }) {
    const n = [{ label: "底色", text: e.base }, { label: "當下", text: e.current }, { label: "不確定", text: e.unsure }].filter((s) => s.text.trim());
    return o.jsxs("article", { className: `card inner-self${e.vetoed ? " vetoed" : ""}`, "aria-label": `第 ${e.version} 版${e.vetoed ? "，你說這不像 TA" : A ? "，TA 現在用這一版" : ""}`, children: [o.jsxs("div", { className: "inner-self-head", children: [o.jsxs("span", { className: "ver", children: ["第 ", e.version, " 版"] }), o.jsx("span", { className: "date", children: new Date(e.at).toLocaleDateString("zh-TW", { year: "numeric", month: "numeric", day: "numeric" }) }), e.vetoed ? o.jsx("span", { className: "inner-pill", children: "你說這不像 TA" }) : A ? o.jsx("span", { className: "inner-pill on", children: "TA 現在用這一版" }) : null] }), n.length === 0 ? o.jsx("p", { className: "inner-self-note", children: "這一版沒有內容。" }) : o.jsx("dl", { className: "inner-self-parts", children: n.map((s) => o.jsxs("div", { children: [o.jsx("dt", { children: s.label }), o.jsx("dd", { children: s.text })] }, s.label)) }), o.jsx("div", { className: "inner-self-act", children: e.vetoed ? o.jsxs(o.Fragment, { children: [o.jsxs("button", { className: "btn sm", disabled: t, onClick: () => i(e.version, true), children: [o.jsx(maA, { size: 15, "aria-hidden": "true" }), " 復原"] }), o.jsx("span", { className: "inner-self-hint", children: "TA 不再用這一版。復原後會重新採用。" })] }) : o.jsx("button", { className: "btn sm", disabled: t, onClick: () => i(e.version, false), children: "這不像 TA" }) })] });
  }
  function ZTA({ characterId: e, enabled: A }) {
    const { view: t, failed: i, reload: n } = _aA(A === false ? "" : e), [s, a] = M.useState(null), [r, g] = M.useState(null);
    M.useEffect(() => {
      a(t ? t.self ?? [] : null);
    }, [t]);
    const I = async (f, m) => {
      if (!s || r != null) return;
      const p = s;
      g(f), a(p.map((y) => y.version === f ? { ...y, vetoed: !m } : y));
      try {
        a(await oA.post(`/api/characters/${e}/self/${f}/veto`, m ? { undo: true } : {}));
      } catch (y) {
        a(p), _A.toast({ title: m ? "沒有復原" : "沒有記下來", body: y.message });
      } finally {
        g(null);
      }
    };
    if (A === false || t && !t.enabled) return null;
    const C = [...s ?? []].sort((f, m) => m.version - f.version), B = C.find((f) => !f.vetoed) ?? null, [c, ...E] = C, d = B && c && B.version !== c.version ? B : null;
    return o.jsxs("section", { className: "inner-self-sec", "aria-label": "TA 眼中的自己", children: [o.jsx("h2", { className: "inner-h", children: "TA 眼中的自己" }), o.jsx("p", { className: "inner-self-intro", children: "這是 TA 自己寫下的對自己的看法，聊天時會帶著最新的一版。按「這不像 TA」，TA 就停用那一版；之後可以復原。" }), i && !s && o.jsxs("p", { className: "inner-self-note", role: "alert", children: ["暫時讀不到 TA 寫的內容。", o.jsx("button", { className: "btn sm", onClick: n, children: "再試一次" })] }), !i && !s && o.jsx("p", { className: "inner-self-note", role: "status", children: "正在讀 TA 寫的內容…" }), s && C.length === 0 && o.jsx("p", { className: "inner-empty", children: "TA 還沒有寫過。大約每個月 TA 會自己寫一次，寫好會出現在這裡。" }), c && o.jsx(Y8, { v: c, active: B?.version === c.version, busy: r != null, onVeto: I }), s && C.length > 0 && !B && o.jsx("p", { className: "inner-self-note", children: "每一版你都說不像，所以 TA 現在不用任何一版，只照上面你寫的性格來。" }), E.length > 0 && o.jsxs("details", { className: "inner-self-older", children: [o.jsxs("summary", { children: [o.jsx(Ft, { size: 15, "aria-hidden": "true" }), "更早的 ", E.length, " 版", d ? `（TA 現在用第 ${d.version} 版）` : ""] }), E.map((f) => o.jsx(Y8, { v: f, active: B?.version === f.version, busy: r != null, onVeto: I }, f.version))] })] });
  }
  function t5A(e) {
    return e ? { official_shenyan: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNDAgMjQwIj4KICA8ZGVmcz4KICAgIDxsaW5lYXJHcmFkaWVudCBpZD0iZyIgeDE9IjAiIHkxPSIwIiB4Mj0iMSIgeTI9IjEiPjxzdG9wIG9mZnNldD0iMCIgc3RvcC1jb2xvcj0iIzNkNGE2MyIvPjxzdG9wIG9mZnNldD0iMSIgc3RvcC1jb2xvcj0iIzhkN2Y5ZSIvPjwvbGluZWFyR3JhZGllbnQ+CiAgICA8cmFkaWFsR3JhZGllbnQgaWQ9ImwiIGN4PSIzMCUiIGN5PSIyNSUiIHI9IjcwJSI+PHN0b3Agb2Zmc2V0PSIwIiBzdG9wLWNvbG9yPSIjZmZmIiBzdG9wLW9wYWNpdHk9IjAuMzUiLz48c3RvcCBvZmZzZXQ9IjEiIHN0b3AtY29sb3I9IiNmZmYiIHN0b3Atb3BhY2l0eT0iMCIvPjwvcmFkaWFsR3JhZGllbnQ+CiAgPC9kZWZzPgogIDxyZWN0IHdpZHRoPSIyNDAiIGhlaWdodD0iMjQwIiBmaWxsPSJ1cmwoI2cpIi8+CiAgPHJlY3Qgd2lkdGg9IjI0MCIgaGVpZ2h0PSIyNDAiIGZpbGw9InVybCgjbCkiLz4KICA8cGF0aCBkPSJNMTUwIDE1MGMxOC0zMCA1Mi0zMCA3MCAwIiBzdHJva2U9IiNmMmU2ZGEiIHN0cm9rZS13aWR0aD0iNSIgZmlsbD0ibm9uZSIgb3BhY2l0eT0iMC41NSIvPjxsaW5lIHgxPSIxODUiIHkxPSIxNTAiIHgyPSIxODUiIHkyPSIxODgiIHN0cm9rZT0iI2YyZTZkYSIgc3Ryb2tlLXdpZHRoPSI1IiBvcGFjaXR5PSIwLjU1Ii8+PHBhdGggZD0iTTE4NSAxODhjMCA5LTEyIDktMTIgMCIgc3Ryb2tlPSIjZjJlNmRhIiBzdHJva2Utd2lkdGg9IjUiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNTUiLz4KICA8dGV4dCB4PSIxMjAiIHk9IjE1MiIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZm9udC1mYW1pbHk9Ik5vdG8gU2VyaWYgVEMsIFNvbmd0aSBUQywgUE1pbmdMaVUsIHNlcmlmIiBmb250LXNpemU9IjEwNCIgZm9udC13ZWlnaHQ9IjYwMCIgZmlsbD0iI2YyZTZkYSI+56GvPC90ZXh0Pgo8L3N2Zz4K", official_jiangyubai: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNDAgMjQwIj4KICA8ZGVmcz4KICAgIDxsaW5lYXJHcmFkaWVudCBpZD0iZyIgeDE9IjAiIHkxPSIwIiB4Mj0iMSIgeTI9IjEiPjxzdG9wIG9mZnNldD0iMCIgc3RvcC1jb2xvcj0iI2Y2YTA3ZiIvPjxzdG9wIG9mZnNldD0iMSIgc3RvcC1jb2xvcj0iI2Y3Yzk3ZCIvPjwvbGluZWFyR3JhZGllbnQ+CiAgICA8cmFkaWFsR3JhZGllbnQgaWQ9ImwiIGN4PSIzMCUiIGN5PSIyNSUiIHI9IjcwJSI+PHN0b3Agb2Zmc2V0PSIwIiBzdG9wLWNvbG9yPSIjZmZmIiBzdG9wLW9wYWNpdHk9IjAuMzUiLz48c3RvcCBvZmZzZXQ9IjEiIHN0b3AtY29sb3I9IiNmZmYiIHN0b3Atb3BhY2l0eT0iMCIvPjwvcmFkaWFsR3JhZGllbnQ+CiAgPC9kZWZzPgogIDxyZWN0IHdpZHRoPSIyNDAiIGhlaWdodD0iMjQwIiBmaWxsPSJ1cmwoI2cpIi8+CiAgPHJlY3Qgd2lkdGg9IjI0MCIgaGVpZ2h0PSIyNDAiIGZpbGw9InVybCgjbCkiLz4KICA8cGF0aCBkPSJNMTcwIDY0djQ2YTEyIDEyIDAgMSAxLTgtMTFWNzJsMzAtOHYzNmExMiAxMiAwIDEgMS04LTExVjcweiIgZmlsbD0iI2ZmZmFmMiIgb3BhY2l0eT0iMC43Ii8+PGNpcmNsZSBjeD0iNjIiIGN5PSI3MCIgcj0iNSIgZmlsbD0iI2ZmZmFmMiIgb3BhY2l0eT0iMC44Ii8+PGNpcmNsZSBjeD0iNDgiIGN5PSI5OCIgcj0iMyIgZmlsbD0iI2ZmZmFmMiIgb3BhY2l0eT0iMC43Ii8+CiAgPHRleHQgeD0iMTIwIiB5PSIxNTIiIHRleHQtYW5jaG9yPSJtaWRkbGUiIGZvbnQtZmFtaWx5PSJOb3RvIFNlcmlmIFRDLCBTb25ndGkgVEMsIFBNaW5nTGlVLCBzZXJpZiIgZm9udC1zaXplPSIxMDQiIGZvbnQtd2VpZ2h0PSI2MDAiIGZpbGw9IiNmZmZhZjIiPueZvTwvdGV4dD4KPC9zdmc+Cg==", official_guwenzhou: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNDAgMjQwIj4KICA8ZGVmcz4KICAgIDxsaW5lYXJHcmFkaWVudCBpZD0iZyIgeDE9IjAiIHkxPSIwIiB4Mj0iMSIgeTI9IjEiPjxzdG9wIG9mZnNldD0iMCIgc3RvcC1jb2xvcj0iIzRkN2Y4NiIvPjxzdG9wIG9mZnNldD0iMSIgc3RvcC1jb2xvcj0iI2E5YzZjMiIvPjwvbGluZWFyR3JhZGllbnQ+CiAgICA8cmFkaWFsR3JhZGllbnQgaWQ9ImwiIGN4PSIzMCUiIGN5PSIyNSUiIHI9IjcwJSI+PHN0b3Agb2Zmc2V0PSIwIiBzdG9wLWNvbG9yPSIjZmZmIiBzdG9wLW9wYWNpdHk9IjAuMzUiLz48c3RvcCBvZmZzZXQ9IjEiIHN0b3AtY29sb3I9IiNmZmYiIHN0b3Atb3BhY2l0eT0iMCIvPjwvcmFkaWFsR3JhZGllbnQ+CiAgPC9kZWZzPgogIDxyZWN0IHdpZHRoPSIyNDAiIGhlaWdodD0iMjQwIiBmaWxsPSJ1cmwoI2cpIi8+CiAgPHJlY3Qgd2lkdGg9IjI0MCIgaGVpZ2h0PSIyNDAiIGZpbGw9InVybCgjbCkiLz4KICA8cGF0aCBkPSJNMTc4IDU2YTMwIDMwIDAgMSAwIDI0IDQ4IDI0IDI0IDAgMSAxLTI0LTQ4eiIgZmlsbD0iI2YzZmFmOCIgb3BhY2l0eT0iMC43Ii8+PHBhdGggZD0iTTQwIDE3MHE2MCAxOCAxMjAgMCIgc3Ryb2tlPSIjZjNmYWY4IiBzdHJva2Utd2lkdGg9IjQiIGZpbGw9Im5vbmUiIG9wYWNpdHk9IjAuNDUiLz4KICA8dGV4dCB4PSIxMjAiIHk9IjE1MiIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZm9udC1mYW1pbHk9Ik5vdG8gU2VyaWYgVEMsIFNvbmd0aSBUQywgUE1pbmdMaVUsIHNlcmlmIiBmb250LXNpemU9IjEwNCIgZm9udC13ZWlnaHQ9IjYwMCIgZmlsbD0iI2YzZmFmOCI+6IifPC90ZXh0Pgo8L3N2Zz4K" }[e] ?? null : null;
  }
  function n5A(e, A, t) {
    const i = A ?? {}, n = { ...e }, s = n, a = t ? t === "name" ? [] : [t] : i5A;
    for (const r of a) {
      const g = i[r];
      if (g != null) if (r === "personality") {
        if (typeof g != "object") continue;
        const I = Object.fromEntries(Object.entries(g).filter(([C, B]) => C in e.personality && typeof B == "number" && Number.isFinite(B)));
        n.personality = { ...e.personality, ...I };
      } else if (r === "speech") typeof g == "object" && (n.speech = { ...e.speech, ...g });
      else if (r === "growth") {
        const I = g.startRelation;
        I && !e.growth?.startRelation && (n.growth = { ...e.growth, enabled: e.growth?.enabled ?? true, startRelation: I });
      } else s[r] = g;
    }
    return n;
  }
  function o5A(e) {
    const A = (I, C) => [...new Set((I ?? []).map((B) => B.trim()).filter(Boolean))].slice(0, C), t = (I) => I?.trim() ?? "", i = A(e.tags?.core, 10), n = t(e.tags?.contrast), s = t(e.economy?.incomeTier), a = t(e.economy?.spending), r = t(e.birthday), g = { enabled: e.growth?.enabled !== false };
    return e.growth?.startRelation && (g.startRelation = e.growth.startRelation), e.growth?.track && (g.track = e.growth.track), { ...e, growth: g, emotion: { off: !!e.emotion?.off, showMood: e.emotion?.showMood !== false }, neverDo: A(e.neverDo, Za.neverDo), birthday: r, zodiac: nJ(r), district: t(e.district), tags: i.length || n ? { core: i, contrast: n } : null, likes: A(e.likes, Za.likes), dislikes: A(e.dislikes, Za.dislikes), landmines: A(e.landmines, Za.landmines), secrets: (e.secrets ?? []).filter((I) => I.text.trim()).slice(0, Za.secrets).map((I) => ({ text: I.text.trim(), revealed: !!I.revealed })), routine: uS(e.routine) ?? null, timezone: e.timezone || null, economy: s || a ? { incomeTier: s, spending: a } : null, proactiveDailyCap: typeof e.proactiveDailyCap == "number" ? e.proactiveDailyCap : null };
  }
  function wo({ title: e, status: A, open: t, children: i }) {
    return o.jsxs("details", { className: "ve-group", open: t, children: [o.jsxs("summary", { children: [o.jsx("span", { className: "ve-t", children: e }), o.jsx("span", { className: "ve-s", children: A }), o.jsx(Ft, { size: 16, className: "ve-chev", "aria-hidden": "true" })] }), o.jsx("div", { className: "ve-body", children: i })] });
  }
  function r5A({ label: e, busy: A, disabled: t, onClick: i }) {
    return o.jsx("button", { type: "button", className: `ve-regen${A ? " spin" : ""}`, "aria-label": `用 AI 重新生成「${e}」`, title: `用 AI 重新生成「${e}」`, disabled: t, onClick: (n) => {
      n.preventDefault(), i();
    }, children: o.jsx(IT, { size: 13 }) });
  }
  function Xv({ items: e, onChange: A, max: t, maxLength: i, placeholder: n, label: s }) {
    const [a, r] = M.useState(""), g = e.length >= t, I = () => {
      const C = a.trim();
      !C || g || (A([.../* @__PURE__ */ new Set([...e, C])]), r(""));
    };
    return o.jsxs("div", { children: [e.length > 0 && o.jsx("div", { className: "chips ve-chips", children: e.map((C) => o.jsxs("button", { type: "button", className: "chip on", "aria-label": `移除 ${C}`, onClick: () => A(e.filter((B) => B !== C)), children: [C, " ", o.jsx(rn, { size: 12, className: "x" })] }, C)) }), o.jsxs("div", { className: "ve-add", children: [o.jsx("input", { className: "input", value: a, maxLength: i, disabled: g, "aria-label": s, placeholder: g ? `最多 ${t} 個` : n, onChange: (C) => r(C.target.value), onKeyDown: (C) => {
      C.key === "Enter" && !C.nativeEvent.isComposing && (C.preventDefault(), I());
    } }), o.jsx("button", { type: "button", className: "btn sm", onClick: I, disabled: g || !a.trim(), children: "加入" })] })] });
  }
  const LANGS = [["zh-TW","中文（台灣）"],["zh-CN","中文（普通話）"],["zh-HK","中文（廣東話）"],["ja","日本語"],["en","English"],["ko","한국어"]];
  const PREVIEWS = {"zh-TW":"早安，今天會是怎樣的一天呢。","zh-CN":"早安，今天会是怎样的一天呢。","zh-HK":"早晨，今日會係點嘅一日呢。","ja":"おはよう。今日はどんな一日になるかな。","en":"Good morning. I wonder what today will bring.","ko":"좋은 아침이에요. 오늘은 어떤 하루가 될까요."};
  const SLIDERS = [["stability","穩定度",.45],["similarity","相似度",.8],["style","表現力",.2]];   // 預設跟後端一樣（中文對話念起來比較自然的一組）
  // Keep frequent slider events inside the small panel. Only an explicit
  // save reads these changes. Never attach them to an unrelated request.
  const VoiceDetails = M.memo(function VoiceDetails({voice, edits}) {
    const [changes, setChanges] = M.useState(edits.current);
    const [state, setState] = M.useState("");
    const speaking = M.useRef(null);
    const values = { ...voice, ...changes };
    const language = values.language || "zh-TW";
    const sample = PREVIEWS[language] || PREVIEWS["zh-TW"];
    function update(key, value) {
      edits.current = { ...edits.current, [key]: value };
      setChanges(edits.current);
    }
    function stop() {
      if (!speaking.current) return;
      speaking.current.onend = speaking.current.onerror = null;
      speaking.current = null;
      window.speechSynthesis?.cancel();
    }
    M.useEffect(() => {
      function hide() {
        if (document.hidden && speaking.current) { stop(); setState(""); }
      }
      document.addEventListener("visibilitychange", hide);
      return () => {
        document.removeEventListener("visibilitychange", hide);
        stop();
      };
    }, []);
    function play() {
      if (speaking.current) { stop(); setState(""); return; }
      if (!window.speechSynthesis || !window.SpeechSynthesisUtterance)
        return setState("此瀏覽器不支援朗讀");
      try {
        const u = new SpeechSynthesisUtterance(values.previewText?.trim() || sample);
        u.lang = language;
        if (window.YWSay?.fit) window.YWSay.fit(u);
        else {
          const match = speechSynthesis.getVoices().find(v =>
            v.lang?.toLowerCase().split("-")[0] === language.split("-")[0]);
          if (match) u.voice = match;
        }
        speechSynthesis.cancel();
        speaking.current = u;
        setState("停止試聽");
        u.onend = u.onerror = event => {
          if (speaking.current !== u) return;
          speaking.current = null;
          setState(event.type === "error" ? "無法朗讀，點此重試" : "");
        };
        speechSynthesis.speak(u);
      } catch {
        stop();
        setState("無法朗讀，點此重試");
      }
    }
    return o.jsxs("section", { className:"ywvf-card", "data-ywvf":"", "aria-label":"語言與音色細節", children:[
      o.jsxs("div", { className:"ywvf-title", children:["語言與音色細節", o.jsx("small",{children:"選填，隨角色一起儲存"})] }),
      o.jsxs("label", { className:"ywvf-row", children:[
        o.jsx("span",{children:"語言（試聽與通話朗讀使用）"}),
        o.jsx("select",{ "data-ywvf-lang":"", value:language, onChange:e=>update("language",e.target.value),
          children:LANGS.map(([key,title])=>o.jsx("option",{value:key,children:title},key)) })
      ] }),
      o.jsxs("label", { className:"ywvf-row", children:[
        o.jsx("span",{children:"音色名稱（備註）"}),
        o.jsx("input",{type:"text","data-ywvf-name":"",value:values.voiceName || "",placeholder:"例如清亮、沉穩",
          onChange:e=>update("voiceName",e.target.value)})
      ] }),
      o.jsx("div",{className:"ywvf-sliders",children:SLIDERS.map(([key,title,initial])=>{
        const value=Number.isFinite(values[key])?values[key]:initial;
        return o.jsxs("label",{children:[title,
          o.jsx("input",{type:"range",min:0,max:1,step:0.05,value,"data-ywvf-slider":key,
            onChange:e=>update(key,Number(e.target.value))}),
          o.jsx("b",{"data-ywvf-out":key,children:value.toFixed(2)})
        ]},key);
      })}),
      o.jsxs("label",{className:"ywvf-row",children:[
        o.jsx("span",{children:"試聽台詞"}),
        o.jsx("input",{type:"text","data-ywvf-preview":"",value:values.previewText || "",placeholder:sample,
          onChange:e=>update("previewText",e.target.value)})
      ]}),
      o.jsx("div",{className:"ywvf-row",children:o.jsx("button",{
        type:"button",className:"ywvf-preview-btn","data-ywvf-test":"",onClick:play,children:state||"用瀏覽器語音試聽"
      })})
    ]});
  });
  function editorData(data, edits) {
    const changed = { ...edits };
    for (const key of ["voiceName","previewText"]) {
      if (typeof changed[key]==="string") changed[key]=changed[key].trim();
    }
    return { ...data, voice:{ ...data.voice, ...changed } };
  }
  // Use the normalized initial form as the baseline. For changed fields,
  // compare against the original record, including the role's creation time.
  function editorPatch(original, loaded, next) {
    const patch={data:{}}, before={id:original.id, createdAt:original.createdAt, data:{}};
    for (const key of ["name","avatar","kind"]) {
      if (loaded[key] === next[key]) continue;
      patch[key]=next[key];
      before[key]=original[key];
    }
    for (const [key,value] of Object.entries(next.data)) {
      if (value === undefined || JSON.stringify(loaded.data[key]) === JSON.stringify(value)) continue;
      patch.data[key]=value;
      before.data[key]=original.data[key];
    }
    return {patch,before};
  }
  function _8() {
    const {id}=Zo();
    return o.jsx(CharacterEditor,{id},id ? "edit/"+id : "new");
  }
  function CharacterEditor({id:e}) {
    const [scope] = M.useState(() => oA.editScope?.());
    const [load, setLoad] = M.useState(e ? "loading" : "ready");
    const [retry, setRetry] = M.useState(0);
    const alive = M.useRef(false), saving = M.useRef(false);
    const original = M.useRef(null), baseline = M.useRef(null), edits = M.useRef({});
    const conversation = M.useRef(""), uploaded = M.useRef(null);
    const current = () => alive.current && scope && scope === oA.editScope?.();
    const A = Ct(), t = Lt((gA) => gA.boot), i = !!e, [n, s] = M.useState(""), [a, r] = M.useState(null), [g, I] = M.useState(false), [C, B] = M.useState(0), [c, E] = M.useState(H8), [d, f] = M.useState(""), [m, p] = M.useState(false), [y, S] = M.useState(null), [b, L] = M.useState(false), [x, J] = M.useState("custom"), [R, Y] = M.useState(""), [O, P] = M.useState(null), [z, q] = M.useState(""), [H, W] = M.useState("");
    M.useEffect(() => {
      const controller = new AbortController();
      alive.current = true;
      if (e && scope) {
        setLoad("loading");
        oA.read("/api/characters/"+encodeURIComponent(e)+"?view=editor", controller.signal).then(result => {
          if (controller.signal.aborted) return;
          const role = result.character;
          if (!current() || result.scope !== scope || role?.id !== e || !role.data)
            throw Error("存檔已切換，請重新開啟角色編輯器");
          const data = { ...H8, ...role.data };
          original.current = role;
          baseline.current = {name:role.name.trim(), avatar:role.avatar, kind:role.kind, data:o5A(data)};
          s(role.name); r(role.avatar); J(role.kind); I(role.kind === "memorial"); E(data);
          setLoad("ready");
        }).catch(error => {
          if (!controller.signal.aborted) { W(error.message); setLoad("failed"); }
        });
      }
      return () => { alive.current=false; controller.abort(); };
    }, [e, scope, retry]);
    M.useEffect(() => {
      if (load !== "ready" || location.hash !== "#active") return;
      const timer=setTimeout(() => document.getElementById("active")?.scrollIntoView({ behavior:"smooth" }),300);
      return () => clearTimeout(timer);
    }, [load]);
    const _ = (gA, YA) => E((eA) => ({ ...eA, [gA]: YA })), nA = { ...iJ, ...c.alive ?? {} }, rA = (gA, YA) => E((eA) => ({ ...eA, personality: { ...eA.personality, [gA]: YA } })), CA = (gA) => E((YA) => ({ ...YA, speech: { ...YA.speech, ...gA } })), BA = (gA) => E((YA) => ({ ...YA, voice: { ...YA.voice, ...gA } })), hA = (gA) => E((YA) => ({ ...YA, growth: { ...YA.growth, enabled: YA.growth?.enabled ?? true, ...gA } })), mA = (gA) => E((YA) => ({ ...YA, emotion: { ...YA.emotion, ...gA } })), IA = (gA) => E((YA) => ({ ...YA, tags: { core: YA.tags?.core ?? [], contrast: YA.tags?.contrast ?? "", ...gA } })), V = (gA) => E((YA) => ({ ...YA, economy: { incomeTier: YA.economy?.incomeTier ?? "", spending: YA.economy?.spending ?? "", ...gA } })), EA = async (gA) => {
      if (!O) {
        P(gA ?? "all"), q("");
        try {
          const YA = await oA.post("/api/characters/generate", { prompt: R.trim(), ...gA ? { field: gA } : {}, base: { name: n.trim(), data: c } }), eA = (!gA || gA === "name") && typeof YA.name == "string" && !!YA.name.trim(), k = !!YA.data && Object.keys(YA.data).some((v) => gA ? v === gA : true);
          eA && s(YA.name.trim()), k && E((v) => n5A(v, YA.data, gA)), !eA && !k && q("AI 這次沒有產生可用的內容，請再試一次。");
        } catch (YA) {
          q(YA.message || "生成失敗，請再試一次");
        }
        P(null);
      }
    }, cA = (gA, YA) => o.jsx(r5A, { label: YA, busy: O === gA, disabled: !!O, onClick: () => {
      EA(gA);
    } }), aA = async (gA) => {
      const YA = new FormData();
      YA.append("file", gA);
      const eA = await oA.upload("/api/upload", YA);
      _("cover", eA.url);
    }, dA = !!c.cover && /^(\/|https?:|data:|blob:)/.test(c.cover), xA = async (gA) => {
      const YA = new FormData();
      YA.append("file", await Ol(gA, Tl.avatar));
      const eA = await oA.upload("/api/upload", YA);
      r(eA.url);
    }, te = async () => {
      if (saving.current || load !== "ready") return;
      if (!n.trim()) return _A.toast({ title: "還差一步", body: "請幫 TA 取個名字" });
      const gA = x === "official" ? "official" : g ? "memorial" : "custom", YA = (c.birthday?.trim() && !OD(c.birthday) ? "生日請用「月-日」的格式，例如 03-14；不想填就留空。" : null) ?? _E({ age: c.age, relation: c.relation, growth: c.growth, kind: gA });
      if (YA) return W(YA), _A.toast({ title: "還不能儲存", body: YA });
      if (!current()) return W("存檔已切換，請重新開啟角色編輯器");
      if (y && !b) return W("請先勾選聲音使用確認");
      W(""); p(true); saving.current=true;
      let phase="profile";
      try {
        const k = o5A(editorData(c, edits.current));
        if (!ywReviewCharacter(k)) return;
        const next = {name:n.trim(), avatar:a, kind:gA, data:k};
        let role = original.current;
        if (role) {
          const changes=editorPatch(role,baseline.current,next);
          role=await oA.put("/api/characters/"+encodeURIComponent(role.id)+"?view=editor",{scope,...changes});
        } else {
          const result=await oA.post("/api/characters?view=editor",{...next,scope});
          role=result.character;
          conversation.current=result.conversationId;
        }
        // A later refresh or optional file transfer may fail. Reuse the
        // committed character on retry instead of creating another one.
        original.current=role;
        baseline.current=next;
        if (!current()) return;
        const eA=role.id;
        if (y && uploaded.current !== y) {
          phase="file";
          const v = new FormData();
          v.append("file", y);
          v.append("provider", t.tts.elevenlabs ? "elevenlabs" : "fish");
          v.append("consent", "true");
          await oA.upload("/api/characters/"+encodeURIComponent(eA)+"/voice-clone", v);
          uploaded.current=y;
          if (!current()) return;
        }
        phase="refresh";
        await _A.refreshLists();
        if (!current()) return;
        const room=conversation.current || _A.get().boot?.conversations.find(v=>v.type==="direct" && v.members[0]===eA)?.id;
        A(i || !room ? "/character/"+encodeURIComponent(eA) : "/chat/"+encodeURIComponent(room), {replace:true});
      } catch (error) {
        if (!alive.current) return;
        const title=phase==="profile" ? "尚未儲存" : phase==="file" ? "角色已儲存，音檔上傳失敗" : "角色已儲存，清單未更新";
        W(title+"。"+error.message);
        _A.toast({title,body:error.message});
      } finally {
        saving.current=false;
        if (alive.current) p(false);
      }
    }, vA = () => {
      const gA = { id: e ?? "preview", kind: "custom", name: n, avatar: a, data: editorData(c, edits.current), wallet: 0, pinned: false, createdAt: 0 };
      kb(c.opening || `嗨，我是${n || "你的新朋友"}。今天過得怎麼樣？`, gA);
    }, Ae = t.tts.elevenlabs || t.tts.fish, Fe = ATA(), VA = c.activeness ?? c.personality.clingy, DA = c.growth?.enabled !== false, FA = !c.emotion?.off, ne = nJ(c.birthday ?? ""), se = !!c.birthday?.trim() && !OD(c.birthday), pe = [0, 1, 2].map((gA) => c.tags?.core?.[gA] ?? ""), de = c.secrets ?? [], Me = c.neverDo ?? [], Te = t.llm.provider === "mock", yA = _E({ age: c.age, relation: c.relation, growth: c.growth, kind: x === "official" ? "official" : g ? "memorial" : "custom" });
    if (!scope || load !== "ready") {
      const loading=scope && load === "loading";
      return o.jsxs("div",{className:"page no-tab",children:[
        o.jsx(ai,{title:i?"編輯角色":"建立角色"}),
        o.jsxs("section",{className:"card",role:loading?"status":"alert","aria-busy":!!loading,children:[
          o.jsx("p",{children:loading?"正在讀取角色…":H||"請重新開啟餘溫，再編輯角色。"}),
          scope && !loading && o.jsx("button",{type:"button",className:"btn primary",onClick:()=>setRetry(v=>v+1),children:"重新讀取"})
        ]})
      ]});
    }
    return o.jsxs("div", { className: "page no-tab", children: [o.jsx(ai, { title: i ? "編輯角色" : "建立角色", right: o.jsx("button", { className: "btn primary sm", onClick: te, disabled: m, children: m ? "儲存中…" : "完成" }) }), o.jsxs("div", { className: "page-pad", inert: m, "aria-busy": m, children: [o.jsxs("div", { className: "center", style: { margin: "18px 0 8px" }, children: [o.jsxs("label", { style: { display: "inline-block", position: "relative", cursor: "pointer" }, children: [o.jsx(go, { src: a, name: n || "?", size: 92, frame: c.frame, frameFit: c.frameFit }), o.jsx("span", { className: "icon-btn accent", style: { position: "absolute", right: -4, bottom: -4, width: 32, height: 32, borderRadius: 16 }, children: o.jsx(Db, { size: 16 }) }), o.jsx("input", { type: "file", accept: "image/*", hidden: true, onChange: (gA) => gA.target.files?.[0] && xA(gA.target.files[0]) })] }), a && o.jsx("div", { children: o.jsxs("button", { className: "btn ghost sm", onClick: () => r(t5A(e)), children: [o.jsx(Mb, { size: 13 }), " 用回默認"] }) })] }), o.jsxs("div", { className: "cover-pick", children: [o.jsxs("label", { className: `cover-thumb ${dA ? "" : c.cover ?? "bg-dusk"}`, style: dA ? { backgroundImage: `url(${c.cover})` } : void 0, children: [o.jsxs("span", { className: "cover-cta", children: [o.jsx(Db, { size: 15 }), " ", dA ? "換背景圖" : "上傳主頁背景圖"] }), o.jsx("input", { type: "file", accept: "image/*", hidden: true, onChange: (gA) => gA.target.files?.[0] && aA(gA.target.files[0]) })] }), dA && o.jsxs("button", { className: "btn ghost sm", onClick: () => _("cover", void 0), children: [o.jsx(Mb, { size: 13 }), " 拿掉背景圖"] })] }), o.jsxs("div", { className: "card ve-gen", children: [o.jsxs("h3", { children: [o.jsx(Jn, { size: 16, "aria-hidden": "true" }), " 一句話生成"] }), o.jsxs("div", { className: "ve-gen-row", children: [o.jsx("input", { className: "input", value: R, maxLength: 500, "aria-label": "用一句話描述 TA", placeholder: "例：嘴硬心軟的咖啡店老闆，是我的大學學長", onChange: (gA) => Y(gA.target.value), onKeyDown: (gA) => {
      gA.key === "Enter" && !gA.nativeEvent.isComposing && (gA.preventDefault(), EA());
    } }), o.jsx("button", { type: "button", className: "btn primary", onClick: () => {
      EA();
    }, disabled: !!O, children: O === "all" ? "生成中…" : "生成" })] }), o.jsxs("p", { className: "ve-note tight", children: ["AI 會照這句話補完下面的人設；已經填好的會當作參考，頭像和聲線不會動。每一欄旁邊的 ", o.jsx(IT, { size: 11, "aria-hidden": "true" }), " 可以只重新生成那一欄。", Te ? "目前是離線示範模式，只會回一組固定範例；接上自己的 AI 之後才會照你寫的生成。" : "（離線示範模式下只會回一組固定範例。）"] }), O && O !== "all" && o.jsx("p", { className: "ve-note tight", role: "status", children: "正在重新生成這一欄…" }), z && o.jsx("div", { className: "ve-err", role: "alert", children: z })] }), o.jsx("div", { className: "section-title", children: "基本資料" }), o.jsxs("div", { className: "card", children: [o.jsxs("label", { className: "field", children: [o.jsxs("span", { children: ["名字", cA("name", "名字")] }), o.jsx("input", { className: "input", value: n, onChange: (gA) => s(gA.target.value), placeholder: "TA 叫什麼名字" })] }), x !== "official" && o.jsxs("div", { className: "row", style: { marginBottom: 14 }, children: [o.jsxs("div", { className: "grow", children: ["這是已經離開的人", o.jsx("div", { className: "small muted", children: "用你記得的樣子重現 TA；會標示「AI 重現」" })] }), o.jsx(Ci, { on: g, onChange: I })] }), o.jsxs("label", { className: "field", children: [o.jsxs("span", { children: ["你們的關係", cA("relation", "你們的關係")] }), o.jsx("input", { className: "input", value: c.relation, onChange: (gA) => _("relation", gA.target.value), placeholder: g ? "例：外婆，從小帶我長大" : "例：在一起三年的男朋友" })] }), o.jsxs("div", { className: "row", style: { gap: 10 }, children: [o.jsxs("label", { className: "field grow", children: [o.jsx("span", { children: "性別" }), o.jsx("input", { className: "input", value: c.gender, onChange: (gA) => _("gender", gA.target.value), placeholder: "男／女／…" })] }), o.jsxs("label", { className: "field grow", children: [o.jsx("span", { children: "年齡" }), o.jsx("input", { className: "input", value: c.age ?? "", onChange: (gA) => _("age", gA.target.value) })] })] }), yA && o.jsx("p", { className: "ve-note", children: yA }), o.jsxs("label", { className: "field", style: { marginBottom: 0 }, children: [o.jsx("span", { children: "職業／身份" }), o.jsx("input", { className: "input", value: c.occupation ?? "", onChange: (gA) => _("occupation", gA.target.value), placeholder: "會影響 TA 每天的行程" })] })] }), o.jsx("div", { className: "section-title", children: "關係與情緒" }), o.jsxs(wo, { title: "養成模式", status: DA ? "開啟" : "關閉", open: true, children: [o.jsxs("div", { className: "ve-row", children: [o.jsxs("div", { className: "grow", children: ["養成模式", o.jsx("div", { className: "small muted", children: "親密度慢慢累積，關係一階一階往前走，功能跟著解鎖。關掉＝功能不用等親密度解鎖，直接可以用；設了「看 TA 的手機／日記要先問過 TA」的話，還是要先問 TA。" })] }), o.jsx(Ci, { on: DA, onChange: (gA) => hA({ enabled: gA }), label: "養成模式" })] }), o.jsxs("label", { className: "field", style: DA ? void 0 : { opacity: 0.5 }, children: [o.jsx("span", { children: "初始關係" }), o.jsxs("select", { className: "select", value: c.growth?.startRelation ?? "", disabled: !DA, onChange: (gA) => hA({ startRelation: gA.target.value || void 0 }), children: [o.jsx("option", { value: "", children: "依「你們的關係」自動判斷" }), ZaA.map((gA) => o.jsx("option", { value: gA.value, children: gA.label }, gA.value))] })] }), i && o.jsx("p", { className: "ve-note", children: "初始關係只決定一開始的起點。這個角色已經建立，改這裡不會移動你們現在累積的親密度。" }), o.jsxs("label", { className: "field", style: { marginBottom: 0, opacity: DA ? void 0 : 0.5 }, children: [o.jsxs("span", { children: ["關係路線", o.jsx("em", { children: "戀愛路線的角色必須成年" })] }), o.jsx("select", { className: "select", value: c.growth?.track ?? "", disabled: !DA, onChange: (gA) => hA({ track: gA.target.value || void 0 }), children: s5A.map((gA) => o.jsx("option", { value: gA.value, children: gA.label }, gA.value)) })] })] }), o.jsxs(wo, { title: "情緒", status: FA ? "開啟" : "關閉", children: [o.jsxs("div", { className: "ve-row", children: [o.jsxs("div", { className: "grow", children: ["情緒引擎", o.jsx("div", { className: "small muted", children: "TA 會有自己的心情起伏，影響說話的語氣和回覆的快慢。關掉就不計算、也不顯示。" })] }), o.jsx(Ci, { on: FA, onChange: (gA) => mA({ off: !gA }), label: "情緒引擎" })] }), o.jsxs("div", { className: `ve-row${FA ? "" : " off"}`, style: { marginBottom: 0 }, children: [o.jsxs("div", { className: "grow", children: ["聊天頁顯示心情", o.jsx("div", { className: "small muted", children: FA ? "在聊天頁首 TA 的名字旁顯示現在的心情" : "情緒引擎關閉時不會顯示" })] }), o.jsx(Ci, { on: FA && c.emotion?.showMood !== false, onChange: (gA) => FA && mA({ showMood: gA }), label: "聊天頁顯示心情" })] }), o.jsxs("div", { className: "ve-row", style: { marginTop: 14 }, children: [o.jsxs("div", { className: "grow", children: ["看 TA 的手機要先問過 TA", o.jsx("div", { className: "small muted", children: "打開後，要先在手機頁向 TA 申請；TA 會依你們的關係和當下的心情決定給不給看" })] }), o.jsx(Ci, { on: c.privacyLock?.phone !== false, onChange: (gA) => E((YA) => ({ ...YA, privacyLock: { phone: gA, diary: !!YA.privacyLock?.diary } })), label: "看 TA 的手機要先問過 TA" })] }), o.jsxs("div", { className: "ve-row", style: { marginBottom: 0 }, children: [o.jsxs("div", { className: "grow", children: ["看 TA 的日記要先問過 TA", o.jsx("div", { className: "small muted", children: "打開後，整本日記都要 TA 同意才能翻；關閉時只有每篇一題的小問題" })] }), o.jsx(Ci, { on: !!c.privacyLock?.diary, onChange: (gA) => E((YA) => ({ ...YA, privacyLock: { phone: YA.privacyLock?.phone !== false, diary: gA } })), label: "看 TA 的日記要先問過 TA" })] }), o.jsxs("div", { className: "ve-row", style: { marginTop: 14, marginBottom: 0 }, children: [o.jsxs("div", { className: "grow", children: ["忙的時候晚點回", o.jsx("div", { className: "small muted", children: "預設關閉。打開後，TA 正在上班、開會、上課時可能先已讀，過一陣子才回，並說一聲剛才在忙" })] }), o.jsx(Ci, { on: !!c.busyReplies, onChange: (gA) => E((YA) => ({ ...YA, busyReplies: gA })), label: "忙的時候晚點回" })] })] }), o.jsx("div", { className: "section-title", children: "人設" }), o.jsxs("div", { className: "card", children: [o.jsxs("label", { className: "field", children: [o.jsxs("span", { children: ["性格與為人", o.jsx("em", { children: "寫具體的行為比形容詞有用" }), cA("persona", "性格與為人")] }), o.jsx("textarea", { className: "textarea", value: c.persona, onChange: (gA) => _("persona", gA.target.value), placeholder: "例：嘴上說不在意，其實比誰都在意。生氣時會已讀不回，需要你主動問怎麼了。" })] }), o.jsxs("label", { className: "field", children: [o.jsxs("span", { children: ["外貌", cA("appearance", "外貌")] }), o.jsx("input", { className: "input", value: c.appearance, onChange: (gA) => _("appearance", gA.target.value), placeholder: "例：短髮、戴銀框眼鏡，笑起來有酒窩" })] }), o.jsxs("label", { className: "field", style: { marginBottom: 0 }, children: [o.jsxs("span", { children: ["背景故事與共同回憶", cA("background", "背景故事")] }), o.jsx("textarea", { className: "textarea", value: c.background, onChange: (gA) => _("background", gA.target.value), placeholder: "你們怎麼認識、一起經歷過的事、TA 的家庭與過去…" })] })] }), i && o.jsxs("button", { className: "card row", style: { width: "100%", textAlign: "left", marginTop: 12 }, onClick: () => A(`/character/${e}/persona`), children: [o.jsxs("div", { className: "grow", children: [o.jsx("div", { style: { fontWeight: 600 }, children: "完整人設（自由書寫）" }), o.jsx("div", { className: "small muted", children: c.distilled ? `已寫 ${c.distilled.length} 字` : "想讓 TA 怎樣說話、記得什麼，都寫在這裡。可以不寫。" })] }), o.jsx(Ft, { size: 18, color: "var(--ink-3)" })] }), o.jsx("div", { className: "section-title", children: "更多人設（點開填寫，都可以留空）" }), o.jsxs(wo, { title: "基本", status: [ne, c.district?.trim()].filter(Boolean).join("・"), children: [o.jsxs("label", { className: "field", children: [o.jsxs("span", { children: ["生日", o.jsx("em", { children: ne || "月-日，例如 03-14" })] }), o.jsx("input", { className: "input", value: c.birthday ?? "", maxLength: 10, placeholder: "03-14", onChange: (gA) => _("birthday", gA.target.value), onBlur: (gA) => {
      const YA = gA.target.value.trim().match(/^(\d{2})(\d{2})$/);
      YA && _("birthday", `${YA[1]}-${YA[2]}`);
    }, "aria-invalid": se })] }), se && o.jsx("p", { className: "ve-note", children: "看不懂這個日期，請用「月-日」（例如 03-14）或「年-月-日」。" }), o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "住在哪一區" }), o.jsx("input", { className: "input", value: c.district ?? "", maxLength: 40, placeholder: "例：台北大安區", onChange: (gA) => _("district", gA.target.value) })] }), o.jsxs("label", { className: "field", children: [o.jsxs("span", { children: ["時區", o.jsx("em", { children: "TA 的時間、作息依這個算" })] }), o.jsxs("select", { className: "select", value: c.timezone ?? "", onChange: (gA) => _("timezone", gA.target.value || void 0), children: [o.jsx("option", { value: "", children: "跟我一樣" }), m3.map((gA) => o.jsx("option", { value: gA.id, children: gA.label }, gA.id)), c.timezone && !m3.some((gA) => gA.id === c.timezone) && o.jsx("option", { value: c.timezone, children: c.timezone })] })] })] }), o.jsxs(wo, { title: "標籤", status: [...pe, c.tags?.contrast ?? ""].map((gA) => gA.trim()).filter(Boolean).join("・"), children: [o.jsxs("div", { className: "ve-head", children: [o.jsx("p", { className: "ve-note", children: "三個核心特質，加一個讓人意外的反差。" }), cA("tags", "標籤")] }), o.jsxs("div", { className: "field", children: [o.jsx("span", { children: "核心特質" }), o.jsx("div", { className: "ve-tags", children: pe.map((gA, YA) => o.jsx("input", { className: "input", value: gA, maxLength: Za.tagLen, "aria-label": `核心特質 ${YA + 1}`, placeholder: ["溫柔", "嘴硬", "愛乾淨"][YA], onChange: (eA) => IA({ core: [...pe.map((k, v) => v === YA ? eA.target.value : k), ...(c.tags?.core ?? []).slice(3)] }) }, YA)) })] }), o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "反差" }), o.jsx("input", { className: "input", value: c.tags?.contrast ?? "", maxLength: 40, placeholder: "例：看起來很兇，其實怕黑", onChange: (gA) => IA({ contrast: gA.target.value }) })] })] }), o.jsxs(wo, { title: "喜好與雷點", status: [c.likes?.length ? `喜歡 ${c.likes.length}` : "", c.dislikes?.length ? `討厭 ${c.dislikes.length}` : "", c.landmines?.length ? `雷點 ${c.landmines.length}` : ""].filter(Boolean).join("・"), children: [o.jsxs("div", { className: "field", children: [o.jsxs("span", { children: ["喜歡的東西", cA("likes", "喜歡的東西")] }), o.jsx(Xv, { items: c.likes ?? [], onChange: (gA) => _("likes", gA), max: Za.likes, maxLength: 40, label: "喜歡的東西", placeholder: "例：手沖咖啡、下雨天" })] }), o.jsxs("div", { className: "field", children: [o.jsxs("span", { children: ["不喜歡的東西", cA("dislikes", "不喜歡的東西")] }), o.jsx(Xv, { items: c.dislikes ?? [], onChange: (gA) => _("dislikes", gA), max: Za.dislikes, maxLength: 40, label: "不喜歡的東西", placeholder: "例：香菜、被催" })] }), o.jsxs("div", { className: "field", children: [o.jsxs("span", { children: ["雷點", o.jsx("em", { children: "踩到會生氣" }), cA("landmines", "雷點")] }), o.jsx(Xv, { items: c.landmines ?? [], onChange: (gA) => _("landmines", gA), max: Za.landmines, maxLength: 60, label: "雷點", placeholder: "例：拿 TA 跟別人比較" })] })] }), o.jsxs(wo, { title: "秘密", status: de.filter((gA) => gA.text.trim()).length ? `${de.filter((gA) => gA.text.trim()).length} 個` : "", children: [o.jsxs("div", { className: "ve-head", children: [o.jsxs("p", { className: "ve-note", children: ["最多 ", Za.secrets, " 個。關係夠近的時候，TA 會自己找機會告訴你一個還沒說過的。"] }), cA("secrets", "秘密")] }), de.map((gA, YA) => o.jsxs("div", { className: "ve-secret", children: [o.jsxs("div", { className: "ve-line", style: { alignItems: "flex-start", marginBottom: 0 }, children: [o.jsx("textarea", { className: "textarea", value: gA.text, maxLength: 600, "aria-label": `秘密 ${YA + 1}`, placeholder: "例：其實很怕打雷，每次都假裝在整理書架", onChange: (eA) => _("secrets", de.map((k, v) => v === YA ? { ...k, text: eA.target.value } : k)) }), o.jsx("button", { type: "button", className: "icon-btn", "aria-label": `移除秘密 ${YA + 1}`, onClick: () => _("secrets", de.filter((eA, k) => k !== YA)), children: o.jsx(rn, { size: 16 }) })] }), o.jsxs("label", { className: "ve-check", children: [o.jsx("input", { type: "checkbox", checked: !!gA.revealed, onChange: (eA) => _("secrets", de.map((k, v) => v === YA ? { ...k, revealed: eA.target.checked } : k)) }), o.jsx("span", { children: "已經告訴過我" })] })] }, YA)), de.length < Za.secrets && o.jsxs("button", { type: "button", className: "btn sm", style: { marginTop: de.length ? 10 : 0 }, onClick: () => _("secrets", [...de, { text: "", revealed: false }]), children: [o.jsx(ks, { size: 14 }), " 新增秘密"] })] }), o.jsxs(wo, { title: "頭像框", status: CS(c.frame) ? "自訂" : t.dressup.frames.find((gA) => gA.id === c.frame)?.name ?? "", children: [o.jsx("div", { className: "fr-grid", role: "radiogroup", "aria-label": "頭像框", children: t.dressup.frames.filter((gA) => !yb(gA, t.ownedDressup)).map((gA) => o.jsxs("button", { type: "button", role: "radio", "aria-checked": (c.frame ?? "frame-none") === gA.id, className: `fr-item ${(c.frame ?? "frame-none") === gA.id ? "on" : ""}`, onClick: () => _("frame", gA.id), children: [o.jsx(go, { src: a, name: n || "?", size: 42, frame: gA.id }), o.jsx("span", { children: gA.name })] }, gA.id)) }), o.jsx(KaA, { avatar: a, name: n || "?", frame: c.frame, fit: c.frameFit, onChange: (gA) => {
      gA.frame !== void 0 && _("frame", gA.frame), gA.frameFit && _("frameFit", gA.frameFit);
    } })] }), e && o.jsx(wo, { title: "TA 的表情包", status: C ? `${C} 張` : "", children: o.jsx(nYA, { characterId: e, name: n, onCount: B }) }), o.jsxs(wo, { title: "TA 的社交圈", status: (c.circle ?? []).filter((gA) => gA.name.trim()).length ? `${(c.circle ?? []).filter((gA) => gA.name.trim()).length} 位` : "", children: [o.jsxs("div", { className: "ve-head", children: [o.jsx("p", { className: "ve-note", children: "TA 身邊的人，最多 6 位。TA 聊到自己的生活時會提起他們，手機裡的聊天記錄也會出現。" }), cA("circle", "社交圈")] }), (c.circle ?? []).map((gA, YA) => {
      const eA = (k) => _("circle", (c.circle ?? []).map((v, F) => F === YA ? { ...v, ...k } : v));
      return o.jsxs("div", { className: "ve-secret", children: [o.jsxs("div", { className: "ve-line", style: { marginBottom: 8 }, children: [o.jsx("input", { className: "input", value: gA.name, maxLength: 20, "aria-label": `第 ${YA + 1} 位的名字`, placeholder: "名字", onChange: (k) => eA({ name: k.target.value }) }), o.jsx("input", { className: "input", value: gA.role, maxLength: 20, "aria-label": `第 ${YA + 1} 位和 TA 的關係`, placeholder: "和 TA 的關係", onChange: (k) => eA({ role: k.target.value }) }), o.jsx("button", { type: "button", className: "icon-btn", "aria-label": `移除第 ${YA + 1} 位`, onClick: () => _("circle", (c.circle ?? []).filter((k, v) => v !== YA)), children: o.jsx(rn, { size: 16 }) })] }), !gA.role.trim() && o.jsx("div", { style: { display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }, children: ["媽媽", "爸爸", "最好的朋友", "同事", "室友", "前任"].map((k) => o.jsx("button", { type: "button", className: "btn sm", onClick: () => eA({ role: k }), children: k }, k)) }), o.jsx("input", { className: "input", value: gA.personaLine, maxLength: 80, "aria-label": `第 ${YA + 1} 位是怎樣的人`, placeholder: "一句話：這個人怎樣、和 TA 怎麼相處", onChange: (k) => eA({ personaLine: k.target.value }) })] }, YA);
    }), (c.circle ?? []).length < 6 && o.jsxs("button", { type: "button", className: "btn sm", style: { marginTop: (c.circle ?? []).length ? 10 : 0 }, onClick: () => _("circle", [...c.circle ?? [], { name: "", role: "", personaLine: "" }]), children: [o.jsx(ks, { size: 14 }), " 新增一位"] })] }), o.jsxs(wo, { title: "作息", status: c.routine ? `${c.routine.wake} 起床・${c.routine.sleep} 睡覺` : "照行程自動安排", children: [o.jsxs("div", { className: "ve-row", children: [o.jsxs("div", { className: "grow", children: ["固定作息", o.jsx("div", { className: "small muted", children: "開啟後 TA 每天的行程會照這五個時間排；關掉就依職業自動安排。" })] }), cA("routine", "作息"), o.jsx(Ci, { on: !!c.routine, onChange: (gA) => _("routine", gA ? { ..._w } : void 0), label: "固定作息" })] }), c.routine && o.jsx("div", { className: "ve-routine", children: c7.map((gA) => o.jsxs("label", { className: "field", children: [o.jsx("span", { children: gA.label }), o.jsx("input", { className: "input", type: "time", value: c.routine?.[gA.key] ?? _w[gA.key], onChange: (YA) => _("routine", { ..._w, ...c.routine, [gA.key]: YA.target.value || _w[gA.key] }) })] }, gA.key)) })] }), o.jsxs(wo, { title: "絕不會做的事", status: Me.filter((gA) => gA.trim()).length ? `${Me.filter((gA) => gA.trim()).length} 條` : "", children: [o.jsxs("div", { className: "ve-head", children: [o.jsxs("p", { className: "ve-note", children: ["最多 ", Za.neverDo, " 條。不管關係多親、你怎麼要求，TA 都不會做的事，每次回覆都會遵守。"] }), cA("neverDo", "絕不會做的事")] }), Me.map((gA, YA) => o.jsxs("div", { className: "ve-line", children: [o.jsx("input", { className: "input", value: gA, maxLength: 80, "aria-label": `絕不會做的事 ${YA + 1}`, placeholder: "例：不會說謊哄人開心", onChange: (eA) => _("neverDo", Me.map((k, v) => v === YA ? eA.target.value : k)) }), o.jsx("button", { type: "button", className: "icon-btn", "aria-label": `移除第 ${YA + 1} 條`, onClick: () => _("neverDo", Me.filter((eA, k) => k !== YA)), children: o.jsx(rn, { size: 16 }) })] }, YA)), Me.length < Za.neverDo && o.jsxs("button", { type: "button", className: "btn sm", onClick: () => _("neverDo", [...Me, ""]), children: [o.jsx(ks, { size: 14 }), " 新增一條"] })] }), o.jsxs(wo, { title: "經濟狀況", status: c.economy?.incomeTier?.trim() ?? "", children: [o.jsxs("div", { className: "ve-head", children: [o.jsx("p", { className: "ve-note", children: "會影響 TA 請客、送禮、花錢時的反應。" }), cA("economy", "經濟狀況")] }), o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "收入狀況" }), o.jsx("input", { className: "input", value: c.economy?.incomeTier ?? "", maxLength: 20, placeholder: "例：學生、小康、勉強打平、很有錢", onChange: (gA) => V({ incomeTier: gA.target.value }) })] }), o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "花錢習慣" }), o.jsx("input", { className: "input", value: c.economy?.spending ?? "", maxLength: 60, placeholder: "例：對自己很省，對喜歡的人很大方", onChange: (gA) => V({ spending: gA.target.value }) })] })] }), o.jsxs("div", { className: "section-title ve-title", children: ["五維人格", cA("personality", "五維人格")] }), o.jsxs("div", { className: "card", children: [o.jsx("div", { className: "chips", style: { marginBottom: 14 }, children: e5A.map((gA) => o.jsx("button", { className: "chip", onClick: () => E((YA) => ({ ...YA, personality: gA.p, speech: { ...YA.speech, length: gA.length } })), children: gA.name }, gA.name)) }), A5A.map((gA) => o.jsxs("div", { children: [o.jsxs("div", { className: "slider-row", children: [o.jsx("span", { className: "lab", children: gA.label }), o.jsx("input", { className: "slider", type: "range", min: 0, max: 100, value: c.personality[gA.key], onChange: (YA) => rA(gA.key, Number(YA.target.value)), "aria-label": gA.label }), o.jsx("span", { className: "val", children: c.personality[gA.key] })] }), o.jsxs("div", { className: "slider-hint row", style: { justifyContent: "space-between" }, children: [o.jsx("span", { style: { fontWeight: c.personality[gA.key] <= 35 ? 600 : 400 }, children: gA.lo }), o.jsx("span", { style: { fontWeight: c.personality[gA.key] >= 65 ? 600 : 400 }, children: gA.hi })] })] }, gA.key))] }), o.jsxs("div", { className: "section-title ve-title", children: ["說話方式", cA("speech", "說話方式")] }), o.jsxs("div", { className: "card", children: [o.jsxs("div", { className: "field", children: [o.jsx("span", { children: "口頭禪" }), o.jsx("div", { className: "chips", style: { marginBottom: 8 }, children: c.speech.catchphrases.map((gA) => o.jsxs("button", { className: "chip on", onClick: () => CA({ catchphrases: c.speech.catchphrases.filter((YA) => YA !== gA) }), children: [gA, " ", o.jsx(rn, { size: 12, className: "x" })] }, gA)) }), o.jsx("input", { className: "input", value: d, placeholder: "輸入後按 Enter 加入，例：好叭、哎呀、你說嘛", onChange: (gA) => f(gA.target.value), onKeyDown: (gA) => {
      gA.key === "Enter" && d.trim() && !gA.nativeEvent.isComposing && (gA.preventDefault(), CA({ catchphrases: [.../* @__PURE__ */ new Set([...c.speech.catchphrases, d.trim()])] }), f(""));
    } })] }), o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "常用表情" }), o.jsx("input", { className: "input", value: c.speech.emojis.join(" "), onChange: (gA) => CA({ emojis: gA.target.value.split(/\s+/).filter(Boolean) }), placeholder: "例：🥺 😤 💕（留空＝幾乎不用）" })] }), o.jsxs("div", { className: "field", children: [o.jsx("span", { children: "訊息長度" }), o.jsx(fs, { value: c.speech.length, onChange: (gA) => CA({ length: gA }), options: [{ value: "short", label: "短句連發" }, { value: "medium", label: "一兩句" }, { value: "long", label: "一大段" }] })] }), o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "TA 怎麼叫你" }), o.jsx("input", { className: "input", value: c.speech.callUser, onChange: (gA) => CA({ callUser: gA.target.value }), placeholder: t.user.nickname || "例：寶、笨蛋、小名" })] }), o.jsxs("label", { className: "field", style: { marginBottom: 0 }, children: [o.jsx("span", { children: "其他說話習慣" }), o.jsx("textarea", { className: "textarea", style: { minHeight: 64 }, value: c.speech.notes, onChange: (gA) => CA({ notes: gA.target.value }), placeholder: "例：不用句號、愛用波浪號～、生氣時只回「嗯」" })] })] }), o.jsx("div", { className: "section-title", children: "專屬聲線" }), o.jsxs("div", { className: "card", children: [o.jsxs("div", { className: "field", children: [o.jsx("span", { children: "聲音來源" }), o.jsx(fs, { value: c.voice.provider, onChange: (gA) => BA({ provider: gA }), options: [{ value: "browser", label: "內建朗讀" }, ...t.tts.openai ? [{ value: "openai", label: "AI 音色" }] : [], ...t.tts.elevenlabs ? [{ value: "elevenlabs", label: "克隆聲音" }] : t.tts.fish ? [{ value: "fish", label: "克隆聲音" }] : []] })] }), c.voice.provider === "browser" && Fe.length > 0 && o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "語音" }), o.jsxs("select", { className: "select", value: c.voice.browserVoice ?? "", onChange: (gA) => BA({ browserVoice: gA.target.value || void 0 }), children: [o.jsx("option", { value: "", children: "自動（中文）" }), Fe.map((gA) => o.jsx("option", { value: gA.name, children: gA.name }, gA.name))] })] }), c.voice.provider === "openai" && o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "音色" }), o.jsx("select", { className: "select", value: c.voice.voiceId ?? "alloy", onChange: (gA) => BA({ voiceId: gA.target.value }), children: ["alloy", "ash", "ballad", "coral", "echo", "sage", "shimmer", "verse"].map((gA) => o.jsx("option", { value: gA, children: gA[0].toUpperCase() + gA.slice(1) }, gA)) })] }), o.jsxs("div", { className: "slider-row", children: [o.jsx("span", { className: "lab", children: "語速" }), o.jsx("input", { className: "slider", type: "range", min: 0.6, max: 1.5, step: 0.05, value: c.voice.rate, onChange: (gA) => BA({ rate: Number(gA.target.value) }), "aria-label": "語速" }), o.jsx("span", { className: "val", children: c.voice.rate.toFixed(2) })] }), c.voice.provider === "browser" && o.jsxs("div", { className: "slider-row", children: [o.jsx("span", { className: "lab", children: "音高" }), o.jsx("input", { className: "slider", type: "range", min: 0.5, max: 1.6, step: 0.05, value: c.voice.pitch, onChange: (gA) => BA({ pitch: Number(gA.target.value) }), "aria-label": "音高" }), o.jsx("span", { className: "val", children: c.voice.pitch.toFixed(2) })] }), o.jsxs("button", { className: "btn sm", onClick: vA, children: [o.jsx(vQ, { size: 14 }), " 試聽"] }), Ae ? o.jsxs("div", { style: { marginTop: 16 }, children: [o.jsx("div", { className: "small muted", style: { marginBottom: 8 }, children: c.voice.clonedLabel ? "目前用的是用錄音做的聲音。" : "上傳 30 秒以上、清楚的說話錄音，可以克隆出 TA 的聲音。" }), o.jsx("input", { type: "file", accept: "audio/*,video/*", onChange: (gA) => S(gA.target.files?.[0] ?? null) }), y && o.jsxs("label", { className: "row small", style: { marginTop: 10, alignItems: "flex-start" }, children: [o.jsx("input", { type: "checkbox", checked: b, onChange: (gA) => L(gA.target.checked), style: { marginTop: 4 } }), o.jsx("span", { children: "我確認我有權使用這段聲音（是我自己、已取得本人同意，或是我已離世的家人／伴侶），只供我私人使用。" })] })] }) : o.jsx("p", { className: "small muted", style: { marginTop: 12 }, children: "想要更有活人感的聲音？在「我的 › AI 與語音」填入 ElevenLabs 或 Fish Audio 金鑰，就能上傳錄音克隆聲音。" })] }), o.jsx(VoiceDetails, { voice:c.voice, edits }), o.jsxs("div", { className: "section-title ve-title", children: ["開場白", cA("opening", "開場白")] }), o.jsx("div", { className: "card", children: o.jsx("textarea", { className: "textarea", value: c.opening, onChange: (gA) => _("opening", gA.target.value), placeholder: `建立後 TA 傳給你的第一則訊息，換行＝分成幾則。
  例：你終於來了
  我等你好久了` }) }), o.jsx("div", { className: "section-title", id: "active", children: "主動找你" }), o.jsxs("div", { className: "card", children: [o.jsxs("div", { className: "slider-row", children: [o.jsx("span", { className: "lab", children: "主動度" }), o.jsx("input", { className: "slider", type: "range", min: 0, max: 100, value: VA, onChange: (gA) => _("activeness", Number(gA.target.value)), "aria-label": "主動度" }), o.jsx("span", { className: "val", children: VA })] }), o.jsxs("div", { className: "slider-hint", children: [vaA(VA), "；你沒回時會慢慢放緩，睡覺時段不打擾（叫醒、提醒除外）"] }), o.jsxs("div", { className: "row", style: { marginTop: 6 }, children: [o.jsxs("div", { className: "grow", children: ["主動找你", o.jsx("div", { className: "small muted", children: "想起什麼會自己來找你；早上醒了、晚上睡前可能來打招呼" })] }), o.jsx(Ci, { on: !c.proactiveOff, onChange: (gA) => _("proactiveOff", !gA), label: "主動找你" })] }), o.jsxs("div", { className: `ve-row${c.proactiveOff ? " off" : ""}`, style: { margin: "14px 0 0" }, children: [o.jsxs("div", { className: "grow", children: ["每天最多主動幾則", o.jsx("div", { className: "small muted", children: "選「預設」用系統的設定；選 0 則＝這個角色完全不主動傳訊息" })] }), o.jsxs("select", { className: "select", "aria-label": "每天最多主動幾則", value: typeof c.proactiveDailyCap == "number" ? String(c.proactiveDailyCap) : "", onChange: (gA) => _("proactiveDailyCap", gA.target.value === "" ? void 0 : Number(gA.target.value)), children: [o.jsx("option", { value: "", children: "預設" }), Array.from({ length: a5A + 1 }, (gA, YA) => o.jsxs("option", { value: YA, children: [YA, " 則"] }, YA))] })] })] }), o.jsx("div", { className: "section-title", children: "思考與能力" }), o.jsxs("div", { className: "card", children: [o.jsxs("div", { className: "row", style: { marginBottom: 14 }, children: [o.jsxs("div", { className: "grow", children: ["深度思考", o.jsx("div", { className: "small muted", children: "回答前先想一想，更連貫，但更慢、更費 token；聊天裡會出現「想了一下」" })] }), o.jsx(Ci, { on: !!c.deepThinking, onChange: (gA) => _("deepThinking", gA), label: "深度思考" })] }), o.jsxs("div", { className: "row", children: [o.jsxs("div", { className: "grow", children: ["讓 TA 使用工具", o.jsx("div", { className: "small muted", children: "查天氣、記下重要的事、加待辦、換頭像、布置小家、外部服務" })] }), o.jsx(Ci, { on: !c.toolsOff, onChange: (gA) => _("toolsOff", !gA), label: "使用工具" })] })] }), o.jsx("div", { className: "section-title", children: "活人感" }), o.jsx("div", { className: "card", children: O8.map(([gA, YA, eA], k) => o.jsxs("div", { className: "row", style: { marginBottom: k < O8.length - 1 ? 14 : 0 }, children: [o.jsxs("div", { className: "grow", children: [YA, o.jsx("div", { className: "small muted", children: eA })] }), o.jsx(Ci, { on: nA[gA], onChange: (v) => _("alive", { ...nA, [gA]: v }), label: YA })] }, gA)) }), o.jsx("div", { className: "section-title", children: "進階" }), o.jsx("div", { className: "card", children: o.jsxs("label", { className: "field", style: { marginBottom: 0 }, children: [o.jsxs("span", { children: ["額外系統提示", o.jsx("em", { children: "選填，原樣接在人設最後" })] }), o.jsx("textarea", { className: "textarea mono", value: c.systemExtra ?? "", onChange: (gA) => _("systemExtra", gA.target.value), placeholder: `一般不用填。
  接 VCPToolBox 時，可以在這裡放它的佔位符，例如：
  {{VCPAllTools}}` })] }) }), i && o.jsxs("button", { className: "card row", style: { width: "100%", textAlign: "left", marginTop: 12 }, onClick: () => A(`/character/${e}/lore`), children: [o.jsxs("div", { className: "grow", children: [o.jsx("div", { style: { fontWeight: 600 }, children: "世界書" }), o.jsx("div", { className: "small muted", children: "聊到某些關鍵詞時，悄悄把對應的設定給 TA：常去的地方、認識的人、你們之間的梗" })] }), o.jsx(Ft, { size: 18, className: "muted" })] }), o.jsx("div", { className: "section-title", children: "紀念日" }), o.jsxs("div", { className: "card", children: [(c.anniversaries ?? []).map((gA, YA) => o.jsxs("div", { className: "row", style: { marginBottom: 8 }, children: [o.jsx("input", { className: "input", value: gA.label, onChange: (eA) => _("anniversaries", c.anniversaries.map((k, v) => v === YA ? { ...k, label: eA.target.value } : k)), placeholder: "名稱" }), o.jsx("input", { className: "input", type: "date", value: gA.date, onChange: (eA) => _("anniversaries", c.anniversaries.map((k, v) => v === YA ? { ...k, date: eA.target.value } : k)) }), o.jsx("button", { className: "icon-btn", "aria-label": "移除", onClick: () => _("anniversaries", c.anniversaries.filter((eA, k) => k !== YA)), children: o.jsx(rn, { size: 16 }) })] }, YA)), o.jsx("button", { className: "btn sm", onClick: () => _("anniversaries", [...c.anniversaries ?? [], { label: "", date: "" }]), children: "新增紀念日" }), o.jsx("div", { className: "small muted", style: { marginTop: 8 }, children: "TA 會在這些日子記得你們的事。" })] }), H && o.jsx("div", { className: "ve-err", role: "alert", style: { marginTop: 18 }, children: H }), o.jsx("button", { className: "btn primary block", style: { marginTop: 22 }, onClick: te, disabled: m, children: i ? "儲存" : "建立 TA" })] })] });
  }
  function g5A({ memory: e, name: A, onClose: t, onChanged: i }) {
    const n = Ct(), [s, a] = M.useState(null), [r, g] = M.useState(false), [I, C] = M.useState(false), B = e?.id ?? null;
    M.useEffect(() => {
      if (a(null), g(false), !B) return;
      let d = true;
      return oA.get(`/api/memories/${B}/detail`).then((f) => d && a(f)).catch(() => d && g(true)), () => {
        d = false;
      };
    }, [B]);
    const c = s?.memory ?? e, E = async () => {
      if (!(!c || I)) {
        C(true);
        try {
          await oA.put(`/api/memories/${c.id}`, { resolved: !c.resolved }), a((d) => d && { ...d, memory: { ...d.memory, resolved: !c.resolved } }), i();
        } catch (d) {
          _A.toast({ title: "沒有改成功", body: d.message });
        } finally {
          C(false);
        }
      }
    };
    return o.jsx(Ot, { open: !!e, onClose: t, title: "這件事", children: c && o.jsxs("div", { className: "memd", children: [o.jsx("p", { className: "memd-content", children: c.content }), c.state && o.jsxs("p", { className: "memd-state", children: ["現在：", c.state] }), o.jsxs("div", { className: "memd-meta small muted", children: [o.jsxs("span", { children: [mh(c.createdAt), " 記下"] }), o.jsx("span", { children: c.hits > 0 ? `被想起 ${c.hits} 次` : "還沒被想起過" }), c.resolved && o.jsx("span", { className: "tag gray", children: "已經過去" })] }), c.why && o.jsxs("section", { className: "memd-block", children: [o.jsxs("h4", { children: [A, "為什麼記住"] }), o.jsx("p", { children: c.why })] }), r && o.jsx("p", { className: "small muted", children: "來源與更正紀錄暫時讀不到。" }), s?.source && o.jsxs("section", { className: "memd-block", children: [o.jsx("h4", { children: "是從這句話記下的" }), o.jsxs("button", { className: "memd-source", onClick: () => n(`/chat/${s.source.conversationId}?m=${encodeURIComponent(s.source.messageId)}`), children: [o.jsxs("span", { className: "memd-quote", children: ["「", s.source.text, "」"] }), o.jsxs("span", { className: "memd-go", children: [mh(s.source.at), "・回到那則訊息", o.jsx(Ft, { size: 13, "aria-hidden": true })] })] })] }), s && (s.previous.length > 0 || s.supersededBy) && o.jsxs("section", { className: "memd-block", children: [o.jsx("h4", { children: "更正的經過" }), o.jsxs("ol", { className: "memd-chain", children: [s.previous.map((d) => o.jsxs("li", { className: "old", children: [o.jsx("span", { className: "small muted", children: mh(d.createdAt) }), d.content] }, d.id)), o.jsxs("li", { className: "cur", children: [o.jsxs("span", { className: "small muted", children: [mh(c.createdAt), "・", s.supersededBy ? "這一版" : "現在的版本"] }), c.content] }), s.supersededBy && o.jsxs("li", { children: [o.jsxs("span", { className: "small muted", children: [mh(s.supersededBy.createdAt), "・後來改成"] }), s.supersededBy.content] })] })] }), o.jsxs("button", { className: "btn block memd-resolve", onClick: E, disabled: I, children: [c.resolved ? o.jsx(HjA, { size: 16, "aria-hidden": true }) : o.jsx(dJA, { size: 16, "aria-hidden": true }), c.resolved ? "這件事還沒過去（取消沉底）" : "這件事已經過去了（沉底）"] }), o.jsxs("p", { className: "small muted memd-hint", children: ["沉底的事還留著、也搜尋得到，只是", A, "不太會再主動提起。不會被刪除。"] })] }) });
  }
  function I5A({ characterId: e, name: A }) {
    const t = Ct(), [i, n] = M.useState(null), [s, a] = M.useState(false), r = M.useCallback(() => {
      a(false), oA.get(`/api/characters/${e}/album`).then(n).catch(() => a(true));
    }, [e]);
    if (M.useEffect(() => {
      n(null), r();
    }, [r]), s) return o.jsxs(so, { icon: "🌧️", children: [o.jsx("p", { children: "回憶冊暫時打不開。" }), o.jsx("button", { className: "btn sm", onClick: r, children: "再試一次" })] });
    if (!i) return o.jsx("p", { className: "small muted center", style: { marginTop: 28 }, children: "翻開回憶冊…" });
    const g = (i.cards ?? []).filter((I) => I.card).sort((I, C) => I.card.date === C.card.date ? C.createdAt - I.createdAt : I.card.date < C.card.date ? 1 : -1);
    return o.jsxs("div", { children: [o.jsxs("div", { className: "album-head", children: [i.days > 0 ? o.jsxs("h2", { children: ["認識 ", A, " 第", o.jsx("b", { children: i.days }), "天"] }) : o.jsxs("h2", { children: ["你和 ", A, " 還沒說過話"] }), o.jsx("p", { children: i.days > 0 && i.firstAt ? `從 ${new Date(i.firstAt).toLocaleDateString("zh-TW")} 的第一則訊息算起` : "傳出第一則訊息的那天，就是第 1 天。" })] }), g.length === 0 ? o.jsxs(so, { icon: "🎞️", children: ["還沒有回憶卡。", o.jsx("br", {}), "重要的時刻（初遇、紀念日、關係更進一步）會自動留下一張；", o.jsx("br", {}), "也可以在聊天裡長按一則訊息，選「收藏為回憶」。"] }) : o.jsx("ol", { className: "album-line", children: g.map((I) => {
      const C = I.card, B = o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "date", children: C.date.replaceAll("-", "/") }), o.jsx("div", { className: "title", children: C.title }), C.line && o.jsx("div", { className: "line", children: C.line })] });
      return o.jsx("li", { className: "album-item", children: C.sourceMessageId && C.conversationId ? o.jsxs("button", { className: "mem album-card", onClick: () => t(`/chat/${C.conversationId}?m=${encodeURIComponent(C.sourceMessageId ?? "")}`), children: [B, o.jsxs("div", { className: "go", children: ["回到那一刻", o.jsx(Ft, { size: 13, "aria-hidden": "true" })] })] }) : o.jsx("div", { className: "mem album-card", children: B }) }, I.id);
    }) })] });
  }
  function c5A() {
    const { id: e = "" } = Zo(), [A] = Vl(), t = Lt((H) => H.boot?.characters.find((W) => W.id === e)), [i, n] = M.useState(() => l5A.find((H) => H === A.get("tab")) ?? "mem"), [s, a] = M.useState(null), [r, g] = M.useState(null), [I, C] = M.useState(""), [B, c] = M.useState(""), [E, d] = M.useState(""), [f, m] = M.useState(false), [p, y] = M.useState(""), [S, b] = M.useState(""), [L, x] = M.useState(null), J = () => oA.get(`/api/characters/${e}/memories`).then(a).catch(() => {
    });
    M.useEffect(() => {
      J();
    }, [e]);
    const R = (H) => {
      g(H), C(H === "new" ? "" : H.content), c(H === "new" ? "" : H.state);
    }, Y = async () => {
      I.trim() && (r === "new" ? await oA.post(`/api/characters/${e}/memories`, { content: I, state: B, importance: 3 }) : r && await oA.put(`/api/memories/${r.id}`, { content: I, state: B }), g(null), J());
    }, O = S.trim().toLowerCase(), P = (s?.memories ?? []).filter((H) => !O || H.content.toLowerCase().includes(O) || H.state.toLowerCase().includes(O)), z = s?.rules.filter((H) => H.source !== "ooc") ?? [], q = s?.rules.filter((H) => H.source === "ooc") ?? [];
    return o.jsxs("div", { className: "page no-tab", children: [o.jsx(ai, { title: `${t?.name ?? ""} 的事件簿`, meta: "TA 會在聊天時自然想起這些事" }), o.jsxs("div", { className: "page-pad", style: { paddingTop: 14 }, children: [o.jsx("div", { className: "mem-tabs", children: o.jsx(fs, { value: i, onChange: n, options: [{ value: "mem", label: `記得的事 ${s?.memories.length ?? ""}` }, { value: "album", label: "回憶冊" }, { value: "rules", label: "規則" }, { value: "open", label: "未結事項" }] }) }), i === "album" && o.jsx(I5A, { characterId: e, name: t?.name ?? "TA" }), i === "mem" && o.jsxs("div", { style: { marginTop: 14 }, children: [o.jsxs("button", { className: "btn block", style: { marginBottom: 14 }, onClick: () => R("new"), children: [o.jsx(ks, { size: 16 }), " 告訴 TA 一件事"] }), s?.thread && o.jsxs("div", { className: "mem", style: { marginBottom: 12 }, children: [o.jsx("div", { className: "date", children: "上次聊到哪（短期記憶，聊完自動更新）" }), o.jsx("div", { style: { marginTop: 4 }, children: s.thread })] }), s && s.memories.length > 0 && o.jsxs("div", { className: "mem-search", children: [o.jsx(Yl, { size: 16, "aria-hidden": true }), o.jsx("input", { className: "input", type: "search", value: S, onChange: (H) => b(H.target.value), placeholder: "搜尋 TA 記得的事", "aria-label": "搜尋記得的事" }), S && o.jsx("button", { className: "clear", "aria-label": "清除搜尋", onClick: () => b(""), children: o.jsx(rn, { size: 15 }) })] }), s?.memories.length === 0 && o.jsx(so, { icon: "📔", children: "聊得越多，TA 記得越多。重要的事會自動記下來。" }), s && s.memories.length > 0 && P.length === 0 && o.jsxs(so, { icon: "🔍", children: ["沒有找到「", S.trim(), "」。換個詞試試？"] }), P.map((H) => o.jsxs("div", { className: `mem ${H.resolved ? "is-resolved" : ""}`, children: [o.jsxs("div", { className: "date", children: [new Date(H.createdAt).toLocaleDateString("zh-TW"), H.pinned && o.jsx("span", { className: "tag", children: "釘選" }), H.source === "import" && o.jsx("span", { className: "tag gray", children: "匯入" }), H.source === "call" && o.jsx("span", { className: "tag gray", children: "通話" }), H.resolved && o.jsx("span", { className: "tag gray", children: "已經過去" }), H.why && o.jsx("span", { className: "tag gray", children: "有寫原因" }), H.hits > 0 && o.jsxs("span", { className: "muted", children: ["想起 ", H.hits, " 次"] }), o.jsxs("span", { className: "ops", children: [o.jsx("button", { "aria-label": "釘選", onClick: () => oA.put(`/api/memories/${H.id}`, { pinned: !H.pinned }).then(J), children: o.jsx(IaA, { size: 15, color: H.pinned ? "var(--accent)" : void 0 }) }), o.jsx("button", { "aria-label": "更正", onClick: () => R(H), children: o.jsx(gT, { size: 15 }) }), o.jsx("button", { "aria-label": "忘掉", onClick: () => confirm("讓 TA 忘掉這件事？") && oA.del(`/api/memories/${H.id}`).then(J), children: o.jsx(Vs, { size: 15 }) })] })] }), o.jsx("button", { className: "mem-open", onClick: () => x(H), "aria-label": `看這件事的詳情：${H.content.slice(0, 30)}`, children: H.content }), H.state && o.jsxs("div", { className: "state", children: ["現在：", H.state] })] }, H.id)), o.jsx(g5A, { memory: L, name: t?.name ?? "TA", onClose: () => x(null), onChanged: () => {
      J();
    } })] }), i === "rules" && o.jsxs("div", { style: { marginTop: 14 }, children: [o.jsx("p", { className: "small muted", children: "TA 必須遵守的規則，例如「不准叫我寶寶」「每天晚上十一點催我睡覺」「不要提到我前任」。" }), o.jsxs("div", { className: "row", style: { marginBottom: 8 }, children: [o.jsx("input", { className: "input", value: E, onChange: (H) => d(H.target.value), placeholder: "新增一條規則" }), o.jsx("button", { className: "btn primary", onClick: async () => {
      E.trim() && (await oA.post(`/api/characters/${e}/rules`, { content: E, global: f }), d(""), J());
    }, children: "加入" })] }), o.jsxs("label", { className: "row small muted", style: { marginBottom: 14 }, children: [o.jsx("input", { type: "checkbox", checked: f, onChange: (H) => m(H.target.checked) }), " 套用到所有角色"] }), z.map((H) => o.jsxs("div", { className: "mem row", children: [o.jsxs("span", { className: "grow mem-wrap", children: [H.content, " ", H.global && o.jsx("span", { className: "tag gray", children: "全部角色" })] }), o.jsx("button", { className: "icon-btn", "aria-label": "刪除", onClick: () => oA.del(`/api/rules/${H.id}`).then(J), children: o.jsx(Vs, { size: 15 }) })] }, H.id)), o.jsxs("div", { className: "ooc-group", children: [o.jsxs("div", { className: "ooc-title", children: [o.jsx(nT, { size: 15, "aria-hidden": "true" }), "不像 TA 的回饋"] }), o.jsx("p", { className: "small muted", style: { margin: "0 4px 10px" }, children: "每段對話只用最近 5 則仍有來源的語氣回饋。刪除回饋或原訊息後停止引用。無法核對對話的舊筆記僅供查看。" }), q.length === 0 && o.jsx("p", { className: "small muted center", style: { padding: "10px 0" }, children: "目前沒有回饋筆記。" }), q.map((H) => o.jsxs("div", { className: "mem row ooc-note", children: [o.jsxs("span", { className: "grow mem-wrap", children: [H.content,o.jsx("small",{className:"muted",children:H.scope==="conversation"?"（僅原對話）":"（舊版・僅供查看）"})] }), o.jsx("button", { className: "icon-btn", "aria-label": "刪除這則回饋", onClick: () => oA.del(`/api/rules/${H.id}`).then(J).catch(() => {
    }), children: o.jsx(Vs, { size: 15 }) })] }, H.id))] })] }), i === "open" && o.jsxs("div", { style: { marginTop: 14 }, children: [o.jsx("p", { className: "small muted", children: "還沒結束的事（約好要做的、等結果的、還在煩惱的）。TA 會主動追問後續。" }), o.jsxs("div", { className: "row", style: { marginBottom: 14 }, children: [o.jsx("input", { className: "input", value: p, onChange: (H) => y(H.target.value), placeholder: "例：下週三的面試結果" }), o.jsx("button", { className: "btn primary", onClick: async () => {
      p.trim() && (await oA.post(`/api/characters/${e}/unresolved`, { content: p }), y(""), J());
    }, children: "加入" })] }), s?.unresolved.length === 0 && o.jsx(so, { icon: "🌿", children: "目前沒有懸著的事。" }), s?.unresolved.map((H) => o.jsxs("div", { className: "mem row", children: [o.jsx("span", { className: "grow", children: H.content }), o.jsxs("button", { className: "btn sm", onClick: () => oA.post(`/api/unresolved/${H.id}/close`).then(J), children: [o.jsx(Sc, { size: 14 }), " 結束了"] })] }, H.id))] })] }), o.jsxs(Ot, { open: !!r, onClose: () => g(null), title: r === "new" ? "告訴 TA 一件事" : "更正這段記憶", children: [r !== "new" && o.jsx("p", { className: "small muted", style: { marginTop: -8 }, children: "舊的記憶會被標記為「已更正」並保留紀錄，不會被默默覆蓋。" }), o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "發生了什麼" }), o.jsx("textarea", { className: "textarea", value: I, onChange: (H) => C(H.target.value), placeholder: "例：我們第一次約會去了淡水看夕陽" })] }), o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "現在的狀態" }), o.jsx("input", { className: "input", value: B, onChange: (H) => c(H.target.value), placeholder: "例：一直說好要再去一次，還沒去" })] }), o.jsx("button", { className: "btn primary block", onClick: Y, children: "儲存" })] })] });
  }
  function C5A() {
    const request=M.useRef(null),[opening,setOpening]=M.useState("");
    const owner=M.useRef(ywSessionOwner()),[catalog,setCatalog]=M.useState(null),[attempt,retry]=M.useState(0);
    const valid=()=>owner.current&&owner.current===ywSessionOwner()&&globalThis.YWIdn?.isCurrent?.()!==false;
    M.useEffect(()=>{
      let active=true;
      Promise.all([oA.get("/api/characters?view=group"),oA.get("/api/providers").catch(()=>null)])
        .then(([chars,info])=>{
          if(!active)return;
          if(!valid()){setCatalog({error:"帳號已變更，請重新開啟群聊。"});return;}
          const provider=info?.active?.provider;
          setCatalog({list:chars.filter(ch=>ch.available),canOpen:!!provider&&!["mock","sandbox"].includes(provider)});
        }).catch(()=>{if(active)setCatalog({error:"無法讀取角色，請重試"});});
      return ()=>{active=false;};
    },[attempt]);
    const e = Ct(), A = catalog?.list||[], [t, i] = M.useState([]), [n, s] = M.useState(""), [a, r] = M.useState({}), [g, I] = M.useState(false), C = [];
    if(!catalog||catalog.error||!A.length)return o.jsxs("div",{className:"page no-tab",children:[
      o.jsx(ai,{title:"建立群聊"}),o.jsxs("div",{className:"page-pad",role:"status",children:[
        !catalog?"正在讀取角色…":catalog.error||"目前沒有能加入群聊的角色。請先新增角色，或到角色頁確認互動權限。",
        catalog?.error&&valid()&&o.jsx("button",{className:"btn sm",onClick:()=>{setCatalog(null);retry(x=>x+1);},children:"重試"})]})
    ]});
    for (let E = 0; E < t.length; E++) for (let d = E + 1; d < t.length; d++) C.push([t[E], t[d]]);
    const B = (E) => A.find((d) => d.id === E)?.name ?? "", c = async () => {
      I(true);
      try {
        const relations=C.flatMap(([d,f])=>{
          const text=a[`${d}|${f}`]?.trim();
          return text?[{a:d,b:f,text}]:[];
        });
        if(!valid())throw Error("帳號已變更，請重新開啟群聊。");
        const expected=t.map(id=>A.find(ch=>ch.id===id)).map(ch=>[ch.name,ch.createdAt]);
        const body={title:n||t.map(B).join("、").slice(0,256),members:t,relations,expected,
          owner:JSON.parse(owner.current)[0],opening:catalog.canOpen&&t.includes(opening)?opening:""};
        const signature=JSON.stringify(body);
        if(request.current?.signature!==signature)request.current={signature,id:Ze("group_")};
        const E=await oA.post("/api/core/groups/create",{...body,operationId:request.current.id});
        if(valid())await _A.refreshLists();
        if(valid())e(`/chat/${E.id}`, { replace: true });
      } catch (E) {
        _A.toast({ title: "建立失敗", body: E.message });
      }
      I(false);
    };
    return o.jsxs("div", { className: "page no-tab", children: [o.jsx(ai, { title: "建立群聊", right: o.jsx("button", { className: "btn primary sm", disabled: t.length < 2 || t.length>12 || g, onClick: c, children: "建立" }) }), o.jsxs("div", { className: "page-pad", children: [o.jsx("div", { className: "section-title", children: "邀請誰（2 至 12 位）" }), o.jsx("div", { className: "dress-grid", children: A.map((E) => {
      const d = t.includes(E.id);
      return o.jsxs("button", { className: `dress-item ${d ? "on" : ""}`, disabled:g||!d&&t.length>=12, onClick: () => {setOpening("");i((f) => d ? f.filter((m) => m !== E.id) : [...f, E.id]);}, children: [o.jsx(Xi, { ch: E, size: 52 }), E.name] }, E.id);
    }) }), o.jsx("div", { className: "section-title", children: "群組名稱" }), o.jsx("input", { className: "input", value: n, onChange: (E) => s(E.target.value), maxLength:256, placeholder: "例：頂樓會議、廢物聯盟" }),
      t.length>1&&catalog.canOpen&&o.jsxs("label",{className:"field",children:["開場角色",o.jsxs("select",{className:"input",disabled:g,value:opening,onChange:x=>setOpening(x.target.value),children:[
        o.jsx("option",{value:"",children:"自己先發言"}),...t.map((id,index)=>o.jsx("option",{value:id,children:(index+1)+" · "+B(id)},id))
      ]}),o.jsx("small",{className:"muted",children:"選擇角色後，建立群組時會請目前的群聊模型生成一句，可能用到額度。"})]}),
      C.length > 0 && o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "section-title", children: "他們彼此認識嗎？（選填）" }), o.jsxs("div", { className: "card", children: [o.jsx("p", { className: "small muted", style: { marginTop: 0 }, children: "新增的關係也會用在社交平台。留空會沿用既有紀錄，若填寫的關係與紀錄不同，請先到角色頁核對。" }), C.map(([E, d]) => o.jsxs("label", { className: "field", children: [o.jsxs("span", { children: [B(E), " × ", B(d)] }), o.jsx("input", { className: "input", value: a[`${E}|${d}`] ?? "", maxLength:200, onChange: (f) => r({ ...a, [`${E}|${d}`]: f.target.value }), placeholder: "例：大學室友，互相看不順眼但很挺對方" })] }, `${E}|${d}`))] })] })] })] });
  }
  function B5A() {
    const e = Ct(), [A, t] = M.useState(""), [i, n] = M.useState(null), [s, a] = M.useState(null), [r, g] = M.useState([]), [I, C] = M.useState(false), [B, c] = M.useState(""), [E, d] = M.useState(""), [f, m] = M.useState(""), [p, y] = M.useState(true), [S, b] = M.useState(""), [L, x] = M.useState(false), J = async (Y) => {
      x(true);
      try {
        let O;
        if (Y) {
          const P = new FormData();
          P.append("file", Y), O = await oA.upload("/api/import/parse", P);
        } else O = await oA.post("/api/import/parse", { text: A });
        if (n(O), O && O.speakers.length) {
          const P = O.speakers.find((z) => /^(我|me|自己)$/i.test(z.speaker))?.speaker ?? null;
          a(P), g(O.speakers.filter((z) => z.speaker !== P).slice(0, 1).map((z) => z.speaker));
        }
      } catch (O) {
        _A.toast({ title: "讀不懂這個檔案", body: O.message });
      }
      x(false);
    }, R = async () => {
      if (!(!i || !r.length)) {
        x(true);
        try {
          const Y = await oA.post("/api/import/create", { importId: i.importId, targets: r, me: s, kind: I ? "memorial" : "custom", relation: B, age: E.trim() || void 0, hint: f, asGroup: p && r.length > 1, groupTitle: S });
          await _A.refreshLists(), e(Y.conversationId ? `/chat/${Y.conversationId}` : `/character/${Y.characterIds[0]}`, { replace: true });
        } catch (Y) {
          _A.toast({ title: "建立失敗", body: Y.message });
        }
        x(false);
      }
    };
    return o.jsxs("div", { className: "page no-tab", children: [o.jsx(ai, { title: "從聊天記錄匯入" }), o.jsxs("div", { className: "page-pad", children: [!i && o.jsxs(o.Fragment, { children: [o.jsxs("div", { className: "card", style: { marginTop: 16 }, children: [o.jsx("h3", { children: "上傳聊天記錄" }), o.jsxs("p", { className: "small muted", style: { marginTop: 0 }, children: ["支援 LINE 匯出的 .txt（聊天室 › 設定 › 傳送聊天記錄）、微信匯出 txt，或「名字：內容」格式。記錄只存在", fM, "。"] }), o.jsxs("label", { className: "btn primary block", style: { cursor: "pointer" }, children: [o.jsx(bb, { size: 18 }), " 選擇檔案", o.jsx("input", { type: "file", accept: ".txt,.csv,text/plain", hidden: true, onChange: (Y) => Y.target.files?.[0] && J(Y.target.files[0]) })] })] }), o.jsxs("div", { className: "card", children: [o.jsx("h3", { children: "或直接貼上" }), o.jsx("textarea", { className: "textarea", style: { minHeight: 140 }, value: A, onChange: (Y) => t(Y.target.value), placeholder: `阿凱：剛剛那段太好笑了
  小魚：哈哈哈哈 你真的很煩
  我：你們又在吵什麼` }), o.jsx("button", { className: "btn block", style: { marginTop: 10 }, disabled: !A.trim() || L, onClick: () => J(), children: "分析" })] })] }), i && o.jsxs(o.Fragment, { children: [o.jsxs("p", { className: "small muted", style: { marginTop: 16 }, children: ["讀到 ", i.total, " 則訊息（", i.format === "line" ? "LINE" : i.format.startsWith("wechat") ? "微信" : "一般格式", "）。選出「你」是誰，再勾選要還原的人。"] }), i.speakers.map((Y) => {
      const O = s === Y.speaker, P = r.includes(Y.speaker);
      return o.jsxs("div", { className: "card", children: [o.jsxs("div", { className: "row", children: [o.jsxs("div", { className: "grow", children: [o.jsx("b", { children: Y.speaker }), " ", o.jsxs("span", { className: "muted small", children: [Y.count, " 則・平均 ", Y.avgLength, " 字"] })] }), o.jsx("button", { className: `chip ${O ? "on" : ""}`, onClick: () => {
        a(O ? null : Y.speaker), g((z) => z.filter((q) => q !== Y.speaker));
      }, children: "這是我" }), !O && o.jsx("button", { className: `chip ${P ? "on" : ""}`, onClick: () => g((z) => P ? z.filter((q) => q !== Y.speaker) : [...z, Y.speaker]), children: "還原 TA" })] }), o.jsx("div", { className: "small muted", style: { marginTop: 6 }, children: [Y.topPhrases.slice(0, 4).join("、"), Y.topEmojis.join(" "), Y.laughStyle && `笑法「${Y.laughStyle}」`, Y.burstAvg >= 1.8 && `習慣連發 ${Y.burstAvg} 則`].filter(Boolean).join("｜") || "—" })] }, Y.speaker);
    }), o.jsxs("div", { className: "card", children: [o.jsxs("div", { className: "row", style: { marginBottom: 14 }, children: [o.jsxs("div", { className: "grow", children: ["TA 已經離開了", o.jsx("div", { className: "small muted", children: "會標示「AI 重現」" })] }), o.jsx(Ci, { on: I, onChange: C })] }), o.jsxs("label", { className: "field", children: [o.jsxs("span", { children: ["TA 的年齡", o.jsx("em", { children: "選填" })] }), o.jsx("input", { className: "input", inputMode: "numeric", value: E, onChange: (Y) => d(Y.target.value), placeholder: "例如 28", maxLength: 3 }), o.jsx("div", { className: "small muted", style: { marginTop: 4 }, children: "年齡只作為角色設定，不影響關係路線；之後可以在編輯頁改。" })] }), r.length > 1 && o.jsxs(o.Fragment, { children: [o.jsxs("div", { className: "row", style: { marginBottom: 12 }, children: [o.jsxs("div", { className: "grow", children: ["直接重建成群組", o.jsx("div", { className: "small muted", children: "延續原本的群聊，大家會像以前一樣互相接話" })] }), o.jsx(Ci, { on: p, onChange: y })] }), p && o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "群組名稱" }), o.jsx("input", { className: "input", value: S, onChange: (Y) => b(Y.target.value), placeholder: "原本的群名" })] })] }), o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "你們的關係" }), o.jsx("input", { className: "input", value: B, onChange: (Y) => c(Y.target.value), placeholder: "例：高中最好的朋友" })] }), o.jsxs("label", { className: "field", style: { marginBottom: 0 }, children: [o.jsx("span", { children: "補充（選填）" }), o.jsx("textarea", { className: "textarea", value: f, onChange: (Y) => m(Y.target.value), placeholder: "記錄裡看不出來、但你知道的事：TA 的個性、你們的回憶…" })] })] }), o.jsx("button", { className: "btn primary block", style: { marginTop: 16 }, disabled: !r.length || L, onClick: R, children: L ? "正在還原說話方式…" : `還原 ${r.length} 位` }), o.jsx("button", { className: "btn ghost block", style: { marginTop: 6 }, onClick: () => n(null), children: "重新上傳" })] })] })] });
  }
  function W_A(e, A, t) {
    const i = [], n = new Date(e ?? Date.now());
    n.setHours(0, 0, 0, 0);
    const s = /* @__PURE__ */ new Date();
    for (let a = 0; a < (A ? 3660 : __A) && s.getTime() >= n.getTime(); a++) i.push(hG(s)), s.setDate(s.getDate() - 1);
    for (const a of t) i.includes(a) || i.push(a);
    return i.sort().reverse();
  }
  function K_A(e) {
    return e ? Math.max(0, Math.ceil((e - Date.now()) / 1e3)) : 0;
  }
  function Z_A() {
    const { id: e = "" } = Zo(), A = Ct(), t = Lt((cA) => cA.boot?.characters.find((aA) => aA.id === e)), i = t?.name ?? "TA", n = hG(/* @__PURE__ */ new Date()), [s, a] = M.useState(null), [r, g] = M.useState(false), [I, C] = M.useState(() => (/* @__PURE__ */ new Date()).getHours() >= 21 ? n : hG(new Date(Date.now() - 864e5))), [B, c] = M.useState("loading"), [E, d] = M.useState(null), [f, m] = M.useState(() => /* @__PURE__ */ new Set([n.slice(0, 7)])), [p, y] = M.useState(""), [S, b] = M.useState(false), [L, x] = M.useState(null), [J, R] = M.useState(false), [, Y] = M.useState(0), O = M.useCallback(() => {
      g(false), oA.get(`/api/characters/${e}/diary`).then(a).catch(() => g(true));
    }, [e]);
    M.useEffect(() => {
      a(null), O();
    }, [O]);
    const P = M.useCallback(() => {
      let cA = true;
      return c("loading"), oA.get(`/api/characters/${e}/diary?date=${I}`).then((aA) => {
        cA && (c(aA.entry), d(aA.lock));
      }).catch(() => cA && c("error")), () => {
        cA = false;
      };
    }, [e, I]);
    M.useEffect(() => (y(""), x(null), R(false), d(null), P()), [P]);
    const z = K_A(s?.privacy.cooldownUntil ?? null);
    M.useEffect(() => {
      if (!z) return;
      const cA = window.setInterval(() => Y((aA) => aA + 1), 1e3);
      return () => window.clearInterval(cA);
    }, [z > 0]);
    const q = M.useMemo(() => W_A(t?.createdAt, !!s?.full, s?.dates ?? []), [t?.createdAt, s?.full, s?.dates]), H = M.useMemo(() => {
      const cA = /* @__PURE__ */ new Map();
      for (const aA of q) {
        const dA = aA.slice(0, 4), xA = aA.slice(0, 7);
        cA.has(dA) || cA.set(dA, /* @__PURE__ */ new Map());
        const te = cA.get(dA);
        te.has(xA) || te.set(xA, []), te.get(xA).push(aA);
      }
      return [...cA.entries()];
    }, [q]), W = s?.dates ?? [], _ = s?.opened ?? [], nA = !!s?.privacy.locked, rA = (cA) => !s?.full && (nA || !_.includes(cA)), CA = (cA) => m((aA) => {
      const dA = new Set(aA);
      return dA.has(cA) ? dA.delete(cA) : dA.add(cA), dA;
    }), BA = async () => {
      if (!S) {
        b(true);
        try {
          const cA = await oA.post(`/api/characters/${e}/privacy/request`, { target: "diary" });
          x({ kind: "reply", text: cA.reply || (cA.granted ? "可以看了。" : "TA 沒有答應。") }), O(), cA.granted && P();
        } catch (cA) {
          x({ kind: "info", text: cA instanceof To && cA.status === 429 ? "剛問過，過一下再問。" : cA.message }), O();
        } finally {
          b(false);
        }
      }
    }, hA = async () => {
      if (!(S || !p.trim())) {
        b(true);
        try {
          const cA = await oA.post(`/api/characters/${e}/diary/answer`, { date: I, answer: p });
          d(cA.lock), cA.correct ? (c(cA.entry), x(null), O()) : (y(""), x({ kind: "wrong", text: (cA.lock.attemptsLeft ?? 0) > 0 ? `不對。今天還可以再試 ${cA.lock.attemptsLeft} 次。` : "今天答錯太多次，日記本鎖起來了。明天再來。" }));
        } catch (cA) {
          x({ kind: "info", text: cA.message });
        } finally {
          b(false);
        }
      }
    }, mA = async () => {
      if (!S) {
        b(true), R(false);
        try {
          const cA = await oA.post(`/api/characters/${e}/diary/key`, { date: I });
          c(cA.entry), d({ date: I, locked: false, reason: null, keys: cA.keys }), x(cA.caught ? { kind: "caught", text: `${i}發現你偷看了日記。` } : null), O();
        } catch (cA) {
          x({ kind: "info", text: cA.message });
        } finally {
          b(false);
        }
      }
    }, IA = E?.keys ?? s?.keys ?? 0, V = E?.attemptsLeft ?? 0, EA = B && B !== "loading" && B !== "error" ? B : null;
    return o.jsxs("div", { className: "page no-tab", children: [o.jsx(ai, { title: `${i} 的日記`, meta: "只寫給自己看的那種" }), o.jsxs("div", { className: "page-pad", style: { paddingTop: 12 }, children: [s && !s.full && o.jsxs("div", { className: "diary-lock", role: "note", children: [o.jsx(Hi, { size: 15, "aria-hidden": "true" }), o.jsx("span", { children: nA ? o.jsxs(o.Fragment, { children: [o.jsxs("b", { children: [i, "把日記鎖起來了。"] }), "要先問過 TA 才能翻。"] }) : o.jsxs(o.Fragment, { children: [o.jsx("b", { children: "每一篇都有一道小鎖。" }), "答對一題就能打開那一篇；關係更近之後會全部打開。"] }) })] }), o.jsxs("div", { className: "card dy-entry", "aria-live": "polite", children: [o.jsxs("div", { className: "dy-date", children: [I.replaceAll("-", "/"), EA && o.jsxs("span", { children: ["・心情：", EA.mood] })] }), B === "loading" && o.jsx("p", { className: "muted", children: "翻開日記本…" }), B === "error" && o.jsxs("p", { className: "muted", children: ["日記本暫時翻不開。", o.jsx("button", { className: "btn ghost sm", onClick: () => P(), children: "再試一次" })] }), EA && o.jsx("div", { className: "dy-text", children: EA.text }), B === null && !E?.locked && o.jsx("p", { className: "muted", children: I === n ? `${i}今晚 9 點後才會寫今天的日記。` : `這天${i}沒有寫日記。` }), B === null && E?.locked && E.reason === "privacy" && o.jsxs("div", { className: "dy-gate", children: [o.jsx(Hi, { size: 22, "aria-hidden": "true" }), o.jsxs("p", { children: ["這本日記要 ", i, " 同意才能看。"] }), o.jsx("button", { className: "btn primary", onClick: BA, disabled: S || z > 0, children: z > 0 ? `${z} 秒後可以再問` : `向 ${i} 申請查看` }), o.jsx("p", { className: "small muted", children: "TA 會在聊天裡回你；答應的話可以看幾個小時。" })] }), B === null && E?.locked && E.reason === "quiz" && o.jsxs("div", { className: "dy-gate", children: [o.jsx(Hi, { size: 22, "aria-hidden": "true" }), o.jsx("p", { className: "dy-q", children: E.question }), E.answerable !== false && V > 0 && o.jsxs("form", { className: "dy-answer", onSubmit: (cA) => {
      cA.preventDefault(), hA();
    }, children: [o.jsx("input", { className: "input", value: p, onChange: (cA) => y(cA.target.value), placeholder: "你的答案", "aria-label": "你的答案", maxLength: 80 }), o.jsx("button", { className: "btn primary", type: "submit", disabled: S || !p.trim(), children: "打開" })] }), E.answerable !== false && o.jsx("p", { className: "small muted", children: V > 0 ? `今天還可以答錯 ${V} 次` : "今天答錯太多次，日記本鎖起來了。明天再來。" }), J ? o.jsxs("div", { className: "dy-confirm", role: "alertdialog", "aria-label": "確認使用備用鑰匙", children: [o.jsxs("p", { children: ["用鑰匙偷偷打開，", i, "有可能會發現。要用嗎？"] }), o.jsxs("div", { className: "row", children: [o.jsx("button", { className: "btn sm", onClick: () => R(false), children: "先不要" }), o.jsx("button", { className: "btn primary sm", onClick: mA, disabled: S, children: "用一把鑰匙" })] })] }) : o.jsxs("button", { className: "btn sm", onClick: () => R(true), disabled: S || IA <= 0, children: [o.jsx(pJA, { size: 15, "aria-hidden": "true" }), " ", IA > 0 ? `用備用鑰匙（剩 ${IA} 把）` : "沒有備用鑰匙了（每週補一把）"] })] }), L && o.jsxs("div", { className: `dy-note ${L.kind}`, role: "status", children: [L.kind === "reply" && o.jsxs("b", { children: [i, "："] }), L.text, (L.kind === "caught" || L.kind === "reply") && o.jsxs("button", { className: "btn ghost sm", onClick: () => {
      oA.get(`/api/characters/${e}/home?view=conversation`).then((cA) => A(`/chat/${cA.conversationId}`)).catch(() => {
      });
    }, children: [o.jsx(Sr, { size: 14, "aria-hidden": "true" }), " 去聊天看看"] })] })] }), o.jsx("div", { className: "section-title", children: s?.full ? "所有的日記" : "最近的日記" }), r && o.jsxs("p", { className: "small muted", children: ["日記列表讀不到。", o.jsx("button", { className: "btn ghost sm", onClick: O, children: "再試一次" })] }), H.length === 0 && !r && o.jsx("p", { className: "small muted", children: "還沒有可以翻的日子。" }), H.map(([cA, aA]) => o.jsxs("section", { className: "dy-year", children: [H.length > 1 && o.jsxs("h3", { children: [cA, " 年"] }), [...aA.entries()].map(([dA, xA]) => {
      const te = f.has(dA);
      return o.jsxs("div", { className: "dy-month", children: [o.jsxs("button", { className: "dy-month-h", "aria-expanded": te, onClick: () => CA(dA), children: [o.jsx(kQ, { size: 15, className: te ? "" : "shut", "aria-hidden": "true" }), Number(dA.slice(5)), " 月", o.jsxs("span", { className: "small muted", children: ["寫了 ", xA.filter((vA) => W.includes(vA)).length, " 篇"] })] }), te && o.jsx("div", { className: "dy-days", children: xA.map((vA) => {
        const Ae = W.includes(vA), Fe = rA(vA);
        return o.jsxs("button", { className: `dy-day ${vA === I ? "on" : ""} ${Ae ? "has" : ""}`, onClick: () => C(vA), "aria-label": `${vA}${Ae ? "，寫了日記" : ""}${Fe ? "，鎖著" : ""}`, "aria-pressed": vA === I, children: [o.jsx("span", { children: vA === n ? "今天" : Number(vA.slice(8)) }), Ae && (Fe ? o.jsx(Hi, { size: 11, "aria-hidden": "true" }) : o.jsx(DJA, { size: 11, "aria-hidden": "true" }))] }, vA);
      }) })] }, dA);
    })] }, cA))] })] });
  }
  // One writer per open character. The scope also changes after a save
  // import. A quick return waits for the previous write before reading.
  const personaWrites = new Map();
  function openPersona(id, publish) {
    const scope = oA.editScope(), slot = JSON.stringify([scope,id]);
    const key = "warmth.persona.draft.1." + slot;
    const path = "/api/characters/" + encodeURIComponent(id) + "?view=persona-editor";
    const reader = new AbortController(), writer = new AbortController();
    let role, text = "", comparison, status = "loading", message = "";
    let active = true, retired = false, composing = false, saving = false, queued = false;
    let timer, checkpoint, volatile = false;
    const current = () => !retired && scope && scope === oA.editScope() && window.YWIdn?.isCurrent?.() !== false;
    const valid = row => current() && row?.scope === scope && row.id === id &&
      typeof row.text === "string" && (!role || row.createdAt === role.createdAt);
    function show(next, note = "") {
      status = next;
      message = note;
      if (active) publish({role, text, comparison, status, message, volatile});
    }
    function cancelTimers() {
      clearTimeout(timer);
      clearTimeout(checkpoint);
    }
    function retire() {
      if (retired) return;
      retired = true;
      cancelTimers();
      reader.abort();
      writer.abort();
      role = comparison = null;
      text = "";
      show("expired", "已切換存檔或帳號，請重新開啟這位角色。");
    }
    // Keep only unsaved input, scoped to this tab, account, save and
    // character. Drafts never enter the AI memory, messages or a prompt.
    function remember() {
      clearTimeout(checkpoint);
      if (!role || !current()) return;
      try {
        if (text === role.text && !saving && !comparison) sessionStorage.removeItem(key);
        else sessionStorage.setItem(key, JSON.stringify({createdAt:role.createdAt, previous:role.text, text}));
        volatile = false;
      } catch { volatile = true; }
    }
    function restore() {
      let draft;
      try { draft = JSON.parse(sessionStorage.getItem(key)); } catch {}
      text = role.text;
      if (!draft || draft.createdAt !== role.createdAt || typeof draft.text !== "string" ||
          typeof draft.previous !== "string" || draft.text === role.text) {
        if (draft) remember();
        return show("ready");
      }
      text = draft.text;
      if (draft.previous === role.text) return show("recovered");
      comparison = role;
      role = {...role, text:draft.previous};
      show("conflict");
    }
    async function read() {
      try {
        const previous = personaWrites.get(slot);
        if (previous) await previous;
        if (!active) return;
        if (!current()) return retire();
        const loaded = await oA.read(path,reader.signal);
        if (!active) return;
        if (!valid(loaded)) return retire();
        role = loaded;
        restore();
      } catch (error) {
        if (active && !retired) show("unavailable", error.message || "暫時無法讀取角色。");
      }
    }
    async function compare() {
      if (!active || !current()) return retire();
      show("checking");
      try {
        const latest = await oA.read(path,reader.signal);
        if (!active) return;
        if (!valid(latest)) return retire();
        if (latest.text === text) {
          role = latest;
          comparison = null;
          remember();
          show("saved");
        } else {
          comparison = latest;
          show("conflict");
        }
      } catch (error) {
        if (active && !retired) show("checkFailed", error.message || "暫時無法核對。");
      }
    }
    // Navigating to another character flushes this save. A change of
    // identity or database cancels it, including after route unmount.
    async function write() {
      do {
        queued = false;
        if (!role || !current()) return retire();
        const payload = {scope, createdAt:role.createdAt, previous:role.text, text};
        sending();
        let updated;
        try {
          updated = await oA.putScoped(path,payload,writer.signal);
        } catch (error) {
          saving = false;
          cancelTimers();
          if (!current() || error.status === 409 && !error.body?.conflict) return retire();
          remember();
          if (error.body?.conflict) {
            if (active) await compare();
          } else show("failed",error.message || "暫時無法儲存。");
          return;
        }
        saving = false;
        if (!valid(updated)) return retire();
        if (updated.text !== payload.text) {
          cancelTimers();
          remember();
          show("failed","儲存內容未通過核對，請重試。");
          return;
        }
        // A text-only save changes neither the inbox nor the role order.
        // Do not fetch every conversation and character (including avatars).
        const boot = _A.get().boot;
        const row = boot?.characters?.find(r => r.id === id && r.createdAt === updated.createdAt);
        if (row && (row.data.distilled ?? "") === payload.previous) {
          const value = {...row, data:{...row.data,distilled:updated.text}};
          _A.set({boot:{...boot, characters:boot.characters.map(r => r === row ? value : r)}});
        }
        role = updated;
        remember();
        if (text === role.text) {
          cancelTimers();
          show("saved");
          return;
        }
        show("editing");
      } while (queued && !composing && text.length <= pV);
    }
    function sending() {
      saving = true;
      remember();
      show("saving");
    }
    function flush() {
      cancelTimers();
      if (!role || !current()) return retire();
      if (composing || comparison || ["checking","checkFailed"].includes(status) || text.length > pV) {
        remember();
        return;
      }
      if (saving) { queued = true; remember(); return; }
      if (text === role.text) { remember(); return show("ready"); }
      const job = write().finally(() => {
        if (personaWrites.get(slot) === job) personaWrites.delete(slot);
        if (!active) unwatch();
      });
      personaWrites.set(slot,job);
    }
    function change(value) {
      if (!role || !current()) return retire();
      text = value;
      cancelTimers();
      checkpoint = setTimeout(remember,180);
      if (comparison || ["checking","checkFailed"].includes(status)) return show(status,message);
      show("editing");
      if (!composing && text.length <= pV) timer = setTimeout(flush,800);
    }
    function settle() {
      if (!role || !current()) return;
      remember();
      if (status === "editing" || saving) flush();
    }
    function hidden() { if (document.hidden) settle(); }
    const events = ["yw:owner-leaving","yw:writer-paused","yowen:logout"];
    const unwatch = () => events.forEach(event => document.removeEventListener(event,retire));
    events.forEach(event => document.addEventListener(event,retire));
    document.addEventListener("visibilitychange",hidden);
    window.addEventListener("pagehide",settle);
    read();
    return {
      change, flush, compare,
      composing(on) { composing = on; if (on) clearTimeout(timer); },
      choose(keepDraft) {
        if (!comparison || !current()) return;
        role = comparison;
        comparison = null;
        if (!keepDraft) text = role.text;
        flush();
      },
      close() {
        active = false;
        document.removeEventListener("visibilitychange",hidden);
        window.removeEventListener("pagehide",settle);
        reader.abort();
        cancelTimers();
        settle();
        if (!saving) unwatch();
      }
    };
  }
  function V_A() {
    const {id = ""} = Zo();
    return o.jsx(PersonaEditor,{id},id);
  }
  function PersonaEditor({id}) {
    const navigate = Ct(), editor = M.useRef(null);
    const [attempt,retry] = M.useState(0);
    const [view,setView] = M.useState({status:"loading"});
    M.useLayoutEffect(() => {
      const session = openPersona(id,setView);
      editor.current = session;
      return () => { editor.current = null; session.close(); };
    }, [id,attempt]);
    const {role, text = "", status, message, comparison, volatile} = view;
    const limit = text.length > pV;
    const notice = limit ? "文字超過上限，尚未儲存" : ({
      loading:"讀取中…",ready:"自動儲存",editing:"編輯中…",saving:"儲存中…",
      saved:"已自動儲存",conflict:"請核對版本",checking:"核對版本中…",
      failed:"尚未儲存",checkFailed:"未完成核對",recovered:"已復原本分頁草稿"
    })[status];
    const topbar = o.jsx(ai, {title:role ? role.name+" 的性格" : "角色性格",
      meta:role ? text.length+" / "+pV+" 字，"+notice : notice});
    const action = (label, onClick) => o.jsx("button",{className:"btn",type:"button",onClick,children:label});
    if (!role) return o.jsxs("div",{className:"page no-tab",children:[topbar,
      o.jsxs("section",{className:"yw-view-state",role:message?"alert":"status",children:[
        message || "正在讀取角色性格…",
        status==="unavailable" && action("重試",()=>{setView({status:"loading"});retry(n=>n+1);})
      ]})
    ]});
    const form = editor.current;
    const review = status==="conflict";
    const feedback = role.feedbackCount;
    return o.jsxs("div",{className:"page no-tab", "data-persona-state":status,
      style:{display:"flex",flexDirection:"column",paddingBottom:0},children:[
        topbar,
        (message || volatile || review || status==="recovered") && o.jsxs("section",{
          className:"card",role:message||review?"alert":"status",
          style:{margin:"12px 14px 0",padding:14,flexShrink:0},children:[
            volatile && o.jsx("p",{children:"本分頁無法保留草稿，離開前請確認儲存成功。"}),
            message && o.jsx("p",{children:message}),
            status==="recovered" && o.jsx("p",{children:"上次的文字還沒存進角色。可以繼續編輯，或確認後儲存。"}),
            (status==="recovered"||status==="failed") && !limit && action(status==="failed"?"重試儲存":"儲存草稿",form.flush),
            status==="checkFailed" && action("重新核對",form.compare),
            review && o.jsxs(o.Fragment,{children:[
              o.jsx("p",{children:"另一處已修改性格。下方保留你的草稿，選擇前不會覆寫。"}),
              o.jsxs("details",{open:true,children:[
                o.jsx("summary",{children:"目前已儲存的內容"}),
                o.jsx("div",{style:{whiteSpace:"pre-wrap",overflowWrap:"anywhere",maxHeight:"20vh",overflowY:"auto"},
                  children:comparison.text||"（空白）"})
              ]}),
              !limit && action("以草稿更新",()=>form.choose(true)),
              action("捨棄草稿並採用已存版本",()=>form.choose(false))
            ]})
          ]
        }),
        o.jsx("div",{className:"card",style:{flex:1,margin:"12px 14px 18px",display:"flex"},children:
          o.jsx("textarea",{className:"textarea","aria-label":"角色性格",maxLength:pV,
            style:{flex:1,border:0,background:"transparent",boxShadow:"none",resize:"none",fontSize:16,lineHeight:1.8,minHeight:"60vh"},
            value:text,onChange:event=>form.change(event.target.value),
            onCompositionStart:()=>form.composing(true),
            onCompositionEnd:event=>{form.composing(false);form.change(event.currentTarget.value);},
            placeholder:"想讓 TA 怎樣說話、記得什麼，都寫在這裡。可以不寫。\n\n也可以把你在其他平台寫好的角色設定整份貼過來。這裡的內容優先於上一頁的欄位。"
          })
        }),
        o.jsx(ZTA,{characterId:id,enabled:role.emotion}),
        feedback>0 && o.jsxs("button",{className:"ooc-link",style:{flexShrink:0},
          onClick:()=>navigate("/character/"+encodeURIComponent(id)+"/memories?tab=rules"),
          children:[o.jsx(nT,{size:15,"aria-hidden":"true"}),
            o.jsxs("span",{children:["另外有 ",feedback," 則「不像 TA」的回饋筆記也會影響 TA 說話。到事件簿的「規則」可以查看、刪除。"]}),
            o.jsx(Ft,{size:14,"aria-hidden":"true"})]})
    ]});
  }
  function z_A(e, A) {
    return (A ? e.split(/\n+/) : e.split(/[\s,，、]+/)).map((t) => t.trim()).filter(Boolean);
  }
  function X_A() {
    const { id: e = "" } = Zo(), t = Lt((p) => p.boot?.characters.find((y) => y.id === e))?.name ?? "TA", [i, n] = M.useState(null), [s, a] = M.useState(null), [r, g] = M.useState(null), [I, C] = M.useState(false), B = M.useCallback(() => {
      e && (a(null), oA.get(`/api/characters/${e}/lore`).then(n).catch((p) => a(p.message)));
    }, [e]);
    M.useEffect(() => {
      B();
    }, [B]);
    const c = async (p) => {
      const { id: y, ...S } = p;
      try {
        return y ? await oA.put(`/api/lore/${y}`, S) : await oA.post("/api/lore", S);
      } catch (b) {
        return _A.toast({ title: "存不了", body: b.message }), null;
      }
    }, E = async () => {
      if (!r || I) return;
      C(true);
      const p = await c(r);
      if (C(false), !p) return;
      const y = [], S = [...r.keywords, ...r.exclude].filter((b) => !p.keywords.includes(b) && !p.exclude.includes(b));
      S.length && y.push(`這些詞太短、太長或重複，沒有收進去：${S.join("、")}`), [...p.content].length < [...r.content.trim()].length && y.push(`內容太長，只留下前 ${[...p.content].length} 個字`), [...p.title].length < [...r.title.trim()].length && y.push("標題太長，已經截短"), y.length && _A.toast({ title: "已儲存，但有調整", body: y.join("；") }), g(null), B();
    }, d = async () => {
      if (!(!r?.id || I) && confirm(`刪除「${r.title || "這條設定"}」？刪掉就找不回來了。`)) {
        C(true);
        try {
          await oA.del(`/api/lore/${r.id}`), g(null), B();
        } catch (p) {
          _A.toast({ title: "刪不了", body: p.message });
        } finally {
          C(false);
        }
      }
    }, f = async (p, y) => {
      n((x) => x?.map((J) => J.id === p.id ? { ...J, enabled: y } : J) ?? x);
      const { id: S, updatedAt: b, ...L } = p;
      try {
        await oA.put(`/api/lore/${S}`, { ...L, enabled: y });
      } catch (x) {
        _A.toast({ title: "切換失敗", body: x.message });
      }
      B();
    }, m = async (p) => {
      if (I) return;
      C(true);
      const y = await c(p(e));
      C(false), y && B();
    };
    return e ? o.jsxs("div", { className: "page no-tab", children: [o.jsx(ai, { title: "世界書", meta: `${t} 聊到才會想起的設定`, right: o.jsx("button", { className: "icon-btn", "aria-label": "新增一條設定", onClick: () => g(Gb(e)), children: o.jsx(ks, { size: 22 }) }) }), o.jsxs("div", { className: "page-pad", style: { paddingTop: 14 }, children: [o.jsxs("div", { className: "card small lore-intro", children: ["你最近說的話提到某條的", o.jsx("b", { children: "關鍵詞" }), "時，", t, "會悄悄拿到那條設定（你看不到，但 TA 會自然地用上）。沒提到的不會送出去，所以可以放很多條：常去的地方、認識的人、你們之間的梗。"] }), s && o.jsxs("div", { className: "err-box", style: { marginTop: 12 }, children: ["讀不到世界書：", s, o.jsx("button", { className: "btn sm ghost", onClick: B, children: "再試一次" })] }), i && !i.length && !s && o.jsxs(o.Fragment, { children: [o.jsxs(so, { icon: o.jsx(WC, { size: 40, strokeWidth: 1.4 }), children: ["還沒有任何設定。", o.jsx("br", {}), "先加一個範例看看，再改成你們自己的。"] }), o.jsx("div", { className: "lore-examples", children: P_A.map((p) => o.jsxs("button", { className: "btn block", disabled: I, onClick: () => {
      m(p.make);
    }, children: [p.icon === "place" ? o.jsx(EM, { size: 16 }) : o.jsx(dM, { size: 16 }), " ", p.label] }, p.label)) })] }), i?.map((p) => o.jsxs("div", { className: `card lore-item ${p.enabled ? "" : "off"}`, children: [o.jsxs("div", { className: "row lore-head", children: [o.jsxs("button", { className: "grow lore-open", onClick: () => g({ ...p }), "aria-label": `編輯設定：${p.title}`, children: [o.jsx("span", { className: "lore-title", children: p.title }), o.jsx("span", { className: `tag ${p.characterId ? "" : "gray"}`, children: p.characterId ? `只給 ${t}` : "共用" })] }), o.jsx(Ci, { on: p.enabled, onChange: (y) => {
      f(p, y);
    }, label: `啟用：${p.title}` })] }), o.jsxs("button", { className: "lore-body", onClick: () => g({ ...p }), tabIndex: -1, "aria-hidden": true, children: [o.jsx("span", { className: "lore-preview", children: p.content }), o.jsxs("span", { className: "lore-kws", children: [p.keywords.slice(0, 6).map((y) => o.jsx("span", { className: `lore-kw ${p.regex ? "mono" : ""}`, children: y }, y)), p.keywords.length > 6 && o.jsxs("span", { className: "lore-kw more", children: ["＋", p.keywords.length - 6] }), p.exclude.length > 0 && o.jsxs("span", { className: "lore-kw veto", children: ["排除 ", p.exclude.length] })] })] })] }, p.id)), i && i.length > 0 && o.jsxs("button", { className: "btn block", style: { marginTop: 14 }, onClick: () => g(Gb(e)), children: [o.jsx(ks, { size: 16 }), " 新增一條設定"] })] }), o.jsx(Ot, { open: !!r, onClose: () => !I && g(null), title: r?.id ? "修改設定" : "新增設定", children: r && o.jsx($_A, { draft: r, name: t, characterId: e, busy: I, onChange: g, onSave: () => {
      E();
    }, onDelete: () => {
      d();
    } }) })] }) : null;
  }
  function $_A({ draft: e, name: A, characterId: t, busy: i, onChange: n, onSave: s, onDelete: a }) {
    const r = e.regex || e.prob !== 100 || !!e.group || e.sticky > 0 || e.cooldown > 0, [g, I] = M.useState(r), C = (E, d) => n({ ...e, [E]: d }), B = e.title.trim() && e.content.trim() && e.keywords.length > 0, c = (E) => Math.max(0, Math.floor(Number(E)) || 0);
    return o.jsxs("div", { className: "lore-form", children: [o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "標題" }), o.jsx("input", { className: "input", value: e.title, onChange: (E) => C("title", E.target.value), placeholder: "例：老地方、阿哲、那次颱風" })] }), o.jsxs("label", { className: "field", children: [o.jsxs("span", { children: ["內容", o.jsxs("em", { children: ["給 ", A, " 看的說明，寫具體一點"] })] }), o.jsx("textarea", { className: "textarea", value: e.content, onChange: (E) => C("content", E.target.value), placeholder: "是什麼、在哪裡、跟你們有什麼關係。兩三句就好。" })] }), o.jsx(wV, { label: "關鍵詞", hint: e.regex ? "正規表示式：一行一條，按 Enter 加入" : "你說到這些詞就會想起來。用逗號或空白分開；一個字的詞太容易誤觸發，不會收", words: e.keywords, regex: e.regex, placeholder: e.regex ? "例：第[一二三]次見面" : "例：老地方 咖啡店", onChange: (E) => C("keywords", E) }), o.jsx(wV, { label: "排除詞", optional: true, hint: "訊息裡有這些詞就不觸發（例如你在說別間店的時候）", words: e.exclude, regex: false, placeholder: "例：星巴克", onChange: (E) => C("exclude", E) }), o.jsxs("div", { className: "field", children: [o.jsx("span", { children: "誰看得到" }), o.jsx(fs, { value: e.characterId ? "one" : "all", onChange: (E) => C("characterId", E === "one" ? t : null), options: [{ value: "one", label: `只給 ${A}` }, { value: "all", label: "所有角色共用" }] })] }), o.jsxs("div", { className: "row lore-row", children: [o.jsxs("div", { className: "grow", children: ["啟用", o.jsx("div", { className: "small muted", children: "關掉就暫時不會被想起，內容還留著" })] }), o.jsx(Ci, { on: e.enabled, onChange: (E) => C("enabled", E), label: "啟用這條設定" })] }), o.jsxs("button", { className: "lore-fold", "aria-expanded": g, onClick: () => I((E) => !E), children: [o.jsx(kQ, { size: 16, className: g ? "" : "shut", "aria-hidden": true }), "進階設定", !g && r && o.jsx("span", { className: "tag", children: "有設定" })] }), g && o.jsxs("div", { className: "lore-adv", children: [o.jsxs("div", { className: "lore-prob", children: [o.jsx("label", { htmlFor: "lore-prob", children: "觸發機率" }), o.jsx("input", { id: "lore-prob", className: "slider", type: "range", min: 0, max: 100, step: 5, value: e.prob, onChange: (E) => C("prob", Number(E.target.value)) }), o.jsxs("span", { className: "val", children: [e.prob, "%"] })] }), o.jsx("p", { className: "small muted lore-note", children: "提到關鍵詞時，有這麼高的機會想起來。想讓 TA 偶爾才提起就調低。" }), o.jsxs("div", { className: "lore-nums", children: [o.jsxs("label", { className: "field", children: [o.jsxs("span", { children: ["持續幾輪", o.jsx("em", { children: "想起後接著幾輪都帶著" })] }), o.jsx("input", { className: "input", type: "number", inputMode: "numeric", min: 0, value: e.sticky, onChange: (E) => C("sticky", c(E.target.value)) })] }), o.jsxs("label", { className: "field", children: [o.jsxs("span", { children: ["冷卻幾輪", o.jsx("em", { children: "用完後幾輪內不再想起" })] }), o.jsx("input", { className: "input", type: "number", inputMode: "numeric", min: 0, value: e.cooldown, onChange: (E) => C("cooldown", c(E.target.value)) })] })] }), o.jsxs("label", { className: "field", children: [o.jsxs("span", { children: ["分組", o.jsx("em", { children: "選填。同一組一次只會想起最新修改的那一條" })] }), o.jsx("input", { className: "input", value: e.group, onChange: (E) => C("group", E.target.value), placeholder: "例：住處（搬家前、搬家後各一條）" })] }), o.jsxs("div", { className: "row lore-row", children: [o.jsxs("div", { className: "grow", children: ["用正規表示式比對", o.jsx("div", { className: "small muted", children: "給熟悉的人用。寫錯或太複雜的樣式會被拒絕；不確定就不要開。" })] }), o.jsx(Ci, { on: e.regex, onChange: (E) => n({ ...e, regex: E }), label: "關鍵詞用正規表示式" })] })] }), o.jsx("button", { className: "btn primary block", disabled: !B || i, onClick: s, children: i ? "儲存中…" : "儲存" }), !B && o.jsx("p", { className: "small muted lore-note center", children: "要有標題、內容，和至少一個關鍵詞" }), e.id && o.jsxs("button", { className: "btn ghost danger block", disabled: i, onClick: a, children: [o.jsx(Vs, { size: 15 }), " 刪除這條設定"] })] });
  }
  function wV({ label: e, hint: A, optional: t, words: i, regex: n, placeholder: s, onChange: a }) {
    const [r, g] = M.useState(""), I = (B) => {
      const c = z_A(B, n).filter((E) => !i.includes(E));
      c.length && a([...i, ...c.filter((E, d) => c.indexOf(E) === d)]), g("");
    }, C = (B) => {
      B.key === "Enter" || !n && (B.key === "," || B.key === "，" || B.key === "、") ? (B.preventDefault(), I(r)) : B.key === "Backspace" && !r && i.length && a(i.slice(0, -1));
    };
    return o.jsxs("div", { className: "field", children: [o.jsxs("span", { children: [e, t && o.jsx("em", { children: "選填" })] }), i.length > 0 && o.jsx("div", { className: "chips lore-chips", children: i.map((B) => o.jsxs("span", { className: `chip ${n ? "mono" : ""}`, children: [o.jsx("span", { className: "lore-chip-t", children: B }), o.jsx("button", { className: "x lore-chip-x", "aria-label": `移除 ${B}`, onClick: () => a(i.filter((c) => c !== B)), children: o.jsx(rn, { size: 13 }) })] }, B)) }), o.jsx("input", { className: `input ${n ? "mono" : ""}`, value: r, onChange: (B) => {
      const c = B.target.value;
      !n && /[\s,，、]$/.test(c) && c.trim() ? I(c) : g(c);
    }, onKeyDown: C, onBlur: () => r.trim() && I(r), placeholder: s, "aria-label": e, autoCapitalize: "off", autoCorrect: "off" }), o.jsx("div", { className: "small muted lore-note", children: A })] });
  }
  return {_8, c5A, C5A, B5A, Z_A, V_A, X_A};
}
