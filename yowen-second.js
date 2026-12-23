/* 兩步驟驗證：開了驗證器的帳號，密碼／驗證碼／通行密鑰登入之後還要輸入 6 位數。
   只管畫面：YowenSecond.ask({ verify(code) }) → 通過回 true、按「改用其他帳號」回 false。
   真正擋住的是伺服器（warmth_link__gate、_shared/second.ts）；這裡不出現，憑證也什麼都叫不動。 */
(() => {
  "use strict";
  if (window.YowenSecond) return;
  const T = {
    title: ["兩步驟驗證", "两步验证", "2段階認証", "2단계 인증", "Two-step verification"],
    text: ["輸入驗證器 App 上的 6 位數。", "输入验证器 App 上的 6 位数。", "認証アプリの6桁のコードを入力してください。", "인증 앱의 6자리 코드를 입력하세요.", "Enter the 6-digit code from your authenticator app."],
    code: ["驗證碼", "验证码", "コード", "코드", "Code"],
    go: ["繼續", "继续", "続ける", "계속", "Continue"],
    busy: ["確認中", "确认中", "確認中", "확인 중", "Checking"],
    out: ["改用其他帳號", "改用其他账号", "別のアカウントを使う", "다른 계정 사용", "Use another account"],
    lost: ["拿不到驗證碼", "拿不到验证码", "コードを取得できない", "코드를 받을 수 없음", "Can't get a code"],
    help: ["換到另一支登記過的驗證器試試。全部都弄丟的話，請寫信給客服並說明註冊信箱，核對身分後才能解除。", "换到另一个登记过的验证器试试。全部都弄丢的话，请写信给客服并说明注册邮箱，核对身份后才能解除。", "登録済みの別の認証アプリをお試しください。すべて失った場合は、登録メールアドレスを添えてサポートへご連絡ください。本人確認のうえ解除します。", "등록한 다른 인증 앱을 사용해 보세요. 모두 잃어버렸다면 가입 이메일과 함께 고객센터에 문의해 주세요. 본인 확인 후 해제됩니다.", "Try another authenticator you registered. If you have lost them all, contact support with your sign-up email; we remove it after confirming it is you."],
  };
  const at = () => { let l = "zh-Hant"; try { l = localStorage.getItem("warmth.lang") || l; } catch { /* 略過 */ } return Math.max(0, ["zh-Hant", "zh-Hans", "ja", "ko", "en"].indexOf(l)); };
  const t = (k) => T[k][at()] || T[k][0];
  const CSS = `.y2{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:24px;box-sizing:border-box;background:radial-gradient(120% 70% at 20% 0,#24304b 0,transparent 60%),radial-gradient(90% 60% at 100% 100%,#2c2744 0,transparent 60%),#0d131f;color:#e9eef7;font:16px/1.6 "Noto Sans TC","PingFang TC",system-ui,sans-serif;overflow:auto}
.y2-in{width:min(100%,360px);padding:34px 26px 18px;border-radius:26px;box-sizing:border-box;background:rgba(255,255,255,.055);position:relative;-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px)}
.y2-in::before{content:"";position:absolute;inset:0;border-radius:inherit;padding:1px;pointer-events:none;background:linear-gradient(135deg,rgba(190,214,255,.7),rgba(226,200,240,.35) 32%,rgba(255,255,255,.08) 55%,rgba(186,226,232,.5));-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude}
.y2 h1{margin:0 0 8px;font:600 25px/1.35 "Noto Serif TC","Songti TC",serif;letter-spacing:.02em}.y2 p{margin:0;color:#b7c2d6;font-size:14.5px}
.y2 input{display:block;width:100%;height:62px;margin:24px 0 0;padding:0 0 0 .38em;box-sizing:border-box;border:1px solid rgba(200,216,244,.28);border-radius:16px;background:rgba(6,10,18,.45);color:#fff;font:500 27px/1 ui-monospace,"SF Mono",Menlo,monospace;letter-spacing:.38em;text-align:center;outline:0;-webkit-appearance:none;appearance:none}.y2 input:focus{border-color:#a9c4f2}
.y2 .er{min-height:22px;margin:9px 2px 7px;color:#ffb9b4;font-size:14px}.y2 button{display:block;width:100%;min-height:50px;border:0;border-radius:25px;font:600 16px/1 inherit;font-family:inherit;color:#0e1726;background:linear-gradient(120deg,#e8f0ff,#c6d8f7);cursor:pointer}.y2 button[disabled]{opacity:.45}
.y2 button.tx{min-height:46px;margin-top:4px;background:none;color:#b7c9ea;font-weight:500;font-size:14.5px}.y2 button:focus-visible{outline:2px solid #a9c4f2;outline-offset:2px}.y2 .hp{margin:4px 2px 12px;font-size:13.5px}.y2 .hp[hidden]{display:none}`;
  let now = null;
  function ask({ verify }) {
    if (now) return now;
    now = new Promise((resolve) => {
      const el = document.createElement("div"), before = document.activeElement; el.className = "y2"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-labelledby", "y2t"); el.dataset.noHans = "";
      el.innerHTML = `<style>${CSS}</style><form class="y2-in" novalidate><h1 id="y2t"></h1><p class="tx1"></p><input inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]*" enterkeyhint="go"><p class="er" role="alert"></p><button type="submit"></button><button type="button" class="tx" data-y="lost"></button><p class="hp" hidden></p><button type="button" class="tx" data-y="out"></button></form>`;
      const q = (s) => el.querySelector(s), form = q("form"), input = q("input"), er = q(".er"), go = q("[type=submit]"); let busy = false;
      q("h1").textContent = t("title"); q(".tx1").textContent = t("text"); input.setAttribute("aria-label", t("code")); go.textContent = t("go"); q("[data-y=lost]").textContent = t("lost"); q(".hp").textContent = t("help"); q("[data-y=out]").textContent = t("out");
      const end = (ok) => { now = null; el.remove(); try { before?.focus?.({ preventScroll: true }); } catch { /* 略過 */ } resolve(ok); };
      const set = (b) => { busy = b; go.disabled = b || input.value.length !== 6; go.textContent = t(b ? "busy" : "go"); input.readOnly = b; };
      async function send() {
        if (busy || input.value.length !== 6) return;
        er.textContent = ""; set(true);
        try { await verify(input.value); end(true); }
        catch (e) { set(false); if (e?.kind === "session") return end(false); er.textContent = e?.message || ""; if (e?.kind === "otp") input.value = ""; set(false); input.focus(); }
      }
      input.addEventListener("input", () => { input.value = input.value.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 65248)).replace(/\D/g, "").slice(0, 6); er.textContent = ""; set(false); if (input.value.length === 6) send(); });
      form.addEventListener("submit", (e) => { e.preventDefault(); send(); });
      q("[data-y=lost]").addEventListener("click", () => { q(".hp").hidden = !q(".hp").hidden; });
      q("[data-y=out]").addEventListener("click", () => { if (!busy) end(false); });
      el.addEventListener("keydown", (e) => { if (e.key !== "Tab") return; const f = [...el.querySelectorAll("input,button:not([disabled])")], i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } });
      set(false); (document.body || document.documentElement).appendChild(el); input.focus({ preventScroll: true });
    });
    return now;
  }
  window.YowenSecond = Object.freeze({ ask });
})();
