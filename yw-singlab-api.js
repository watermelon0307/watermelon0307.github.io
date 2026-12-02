/* 餘溫 WARMTH · 試唱實驗（唱歌第三階段 Phase 0）的頁內後端 —— window.YWSingLabAPI

   為什麼要有這一支
   試唱實驗（os/SingLab.html）要用她存在這台裝置的 ElevenLabs 金鑰，直接打 api.elevenlabs.io 的幾個新端點（作曲、分離人聲、
   換聲、對話、紀錄、額度）。金鑰一直只放在頁內後端（/api/settings/voice 回給畫面的是遮過的），所以照 yw-music-api.js 的做法，
   在後端加一條轉送路由：畫面只說「要做哪一件事」，這裡帶上金鑰轉給 ElevenLabs，回應原樣交回去（狀態碼、主體、內容類型）。

   規矩
   ・只開白名單裡的端點（OPS）；沒有 /v1/music/upload、/v1/music/finetunes，也不轉送任意網址。
   ・voice_id 一律從角色查（cid＝角色 id），不收任意 voice_id。
   ・金鑰不回給畫面、不寫進任何紀錄；回應只多帶幾個標頭（x-lab-path 實際打的路徑、x-lab-ms 等到回應標頭的毫秒數、
     ElevenLabs 自己的 request-id／history-item-id／retry-after 讀得到的話，前面加 x-up-）。
   ・畫面按「停」會把請求的 signal 往下傳到 ElevenLabs 那一條（已經送出的可能照樣扣錢，畫面上照實說）。
   ・重試、排隊、額度檢查都在畫面那一邊（os/singlab.js），這裡一次只轉一個、不自己重試。

   入口：網址帶 ?singlab（跟 ?voicecheck 一樣）時，外殼開好後直接打開試唱實驗。之後語音設定頁的唱歌區塊會再加一個入口。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.YWSingLabAPI = api;
})(typeof self !== "undefined" ? self : globalThis, function () {
  "use strict";

  const BASE = "https://api.elevenlabs.io";
  const FMT = /^(mp3|pcm|ulaw|alaw|opus|wav)_[0-9a-z_]{2,20}$/;
  const ID = /^[A-Za-z0-9_-]{1,80}$/;
  // op → 方法、路徑、允許帶的查詢參數；voice＝路徑要角色的 voice_id；json＝主體是 JSON；multipart＝主體原樣轉送
  const OPS = {
    user: { m: "GET", path: () => "/v1/user" },
    sub: { m: "GET", path: () => "/v1/user/subscription" },
    voice: { m: "GET", path: (v) => "/v1/voices/" + encodeURIComponent(v), voice: true },
    music: { m: "POST", path: () => "/v1/music", q: ["output_format"], json: true },
    detailed: { m: "POST", path: () => "/v1/music/detailed", q: ["output_format"], json: true },
    stems: { m: "POST", path: () => "/v1/music/stem-separation", q: ["output_format"], multipart: true },
    vc: { m: "POST", path: (v) => "/v1/voice-changer/" + encodeURIComponent(v), q: ["output_format"], voice: true, multipart: true },
    vclegacy: { m: "POST", path: (v) => "/v1/speech-to-speech/" + encodeURIComponent(v), q: ["output_format"], voice: true, multipart: true },
    dialogue: { m: "POST", path: () => "/v1/text-to-dialogue/with-timestamps", q: ["output_format"], json: true, dialogue: true },
    history: { m: "GET", path: () => "/v1/history", q: ["source", "date_after_unix", "page_size"], voiceQuery: true },
    histaudio: { m: "GET", path: (v, u) => "/v1/history/" + encodeURIComponent(u.searchParams.get("id") || "") + "/audio", needId: true },
  };
  const PASS = ["x-request-id", "request-id", "history-item-id", "retry-after", "song-id", "x-character-count", "character-cost"];

  function err(c, status, lab, msg, extra) {
    return c.json(Object.assign({ lab, msg }, extra || {}), status);
  }

  function voiceOf(d, ctx, cid) {
    if (!cid || !ID.test(cid)) return null;
    let ch = null;
    try { ch = d.character(ctx.db, cid); } catch { ch = null; }
    const v = ch && ch.data && ch.data.voice;
    if (!v || v.provider !== "elevenlabs" || typeof v.voiceId !== "string" || !ID.test(v.voiceId)) return null;
    return v.voiceId;
  }

  function query(op, u, voiceId) {
    const out = new URLSearchParams();
    for (const k of op.q || []) {
      const v = u.searchParams.get(k);
      if (v == null || v === "") continue;
      if (k === "output_format" && !FMT.test(v)) continue;
      if (k === "source" && !/^(TTS|STS|Flows)$/.test(v)) continue;
      if ((k === "date_after_unix" || k === "page_size") && !/^\d{1,12}$/.test(v)) continue;
      out.set(k, v);
    }
    if (op.voiceQuery && voiceId) out.set("voice_id", voiceId);
    const s = out.toString();
    return s ? "?" + s : "";
  }

  function install(app, ctx, d) {
    if (!app || app.__ywSingLabInstalled) return;
    app.__ywSingLabInstalled = true;

    const keyOf = () => {
      try {
        const saved = ctx.db.getSetting("voice_keys", {}) || {};
        return ctx.box.decrypt(saved.elevenlabsKey) || (ctx.cfg && ctx.cfg.tts && ctx.cfg.tts.elevenlabsKey) || "";
      } catch { return ""; }
    };

    // 畫面先問：這台裝置有沒有存 ElevenLabs 金鑰（只回有或沒有）
    app.get("/api/singlab/ready", (c) => c.json({ key: !!keyOf() }));

    const handle = async (c) => {
      const name = c.req.param("op");
      const op = Object.prototype.hasOwnProperty.call(OPS, name) ? OPS[name] : null;
      if (!op) return err(c, 404, "badop", "試唱實驗不認得這個動作");
      if (c.req.method !== op.m) return err(c, 405, "badop", "方法不對");
      const key = keyOf();
      if (!key) return err(c, 503, "nokey", "這台裝置還沒有存 ElevenLabs 金鑰");
      const u = new URL(c.req.url);
      let voiceId = "";
      if (op.voice || op.voiceQuery) {
        voiceId = voiceOf(d, ctx, u.searchParams.get("cid") || "");
        if (!voiceId) return err(c, 400, "novoice", "這個角色沒有設定 ElevenLabs 的聲音");
      }
      if (op.needId && !ID.test(u.searchParams.get("id") || "")) return err(c, 400, "badop", "缺少紀錄編號");
      const path = op.path(voiceId, u);
      const headers = { "xi-api-key": key };
      let body;
      if (op.json) {
        let obj = null;
        try { obj = await c.req.json(); } catch { obj = null; }
        if (!obj || typeof obj !== "object") return err(c, 400, "badop", "主體不是 JSON");
        if (op.dialogue) {
          const ins = Array.isArray(obj.inputs) ? obj.inputs : [];
          if (!ins.length || ins.length > 20) return err(c, 400, "badop", "對話的句子數量不對");
          const mapped = [];
          for (const it of ins) {
            const v = voiceOf(d, ctx, String((it && it.character_id) || ""));
            if (!v) return err(c, 400, "novoice", "有角色沒有設定 ElevenLabs 的聲音");
            mapped.push({ text: String((it && it.text) || "").slice(0, 500), voice_id: v });
          }
          obj = Object.assign({}, obj, { inputs: mapped });
        }
        body = JSON.stringify(obj);
        headers["content-type"] = "application/json";
      } else if (op.multipart) {
        const ct = c.req.header("content-type") || "";
        if (!/^multipart\/form-data;\s*boundary=/i.test(ct)) return err(c, 400, "badop", "主體不是 multipart");
        body = await c.req.raw.arrayBuffer();
        headers["content-type"] = ct;
      }
      const t0 = Date.now();
      let up;
      try {
        up = await fetch(BASE + path + query(op, u, voiceId), { method: op.m, headers, body, signal: c.req.raw.signal });
      } catch (e) {
        const aborted = (e && e.name === "AbortError") || (c.req.raw.signal && c.req.raw.signal.aborted);
        return err(c, aborted ? 499 : 502, aborted ? "cancelled" : "network",
          aborted ? "已經取消" : "連不上 ElevenLabs（可能是網路，或瀏覽器擋了這個請求）",
          { name: String((e && e.name) || ""), detail: String((e && e.message) || e || "").slice(0, 200), path, ms: Date.now() - t0 });
      }
      const h = new Headers();
      h.set("content-type", up.headers.get("content-type") || "application/octet-stream");
      h.set("cache-control", "no-store");
      h.set("x-lab-path", path);
      h.set("x-lab-ms", String(Date.now() - t0));
      for (const k of PASS) { const v = up.headers.get(k); if (v) h.set("x-up-" + k, String(v).slice(0, 120)); }
      return new Response(up.body, { status: up.status, headers: h });
    };
    app.get("/api/singlab/el/:op", handle);
    app.post("/api/singlab/el/:op", handle);
  }

  // 入口：網址帶 ?singlab 時，等外殼開好再打開試唱實驗（只在最上層的頁面）
  try {
    if (typeof window !== "undefined" && window.top === window && /[?&]singlab(?:[=&]|$)/i.test(window.location.search || "")) {
      let tries = 0;
      const t = setInterval(() => {
        tries++;
        const OS = window.WarmthOS, html = document.documentElement;
        if (tries > 600) { clearInterval(t); return; }   // 最多等 5 分鐘（手機慢、或還停在開場）
        if (!OS || !OS.visible || html.classList.contains("wos-boot") || OS.legacy) return;
        clearInterval(t);
        try { OS.nav(new URL("os/SingLab.html", document.baseURI).href, {}); } catch { /* 外殼還沒準備好就算了 */ }
      }, 500);
    }
  } catch { /* 略過 */ }

  return { install, ops: Object.keys(OPS) };
});
