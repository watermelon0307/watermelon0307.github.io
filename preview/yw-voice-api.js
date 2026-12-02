/* 餘溫聲音 API installer：掛進頁內的 Hono，給「設定 → 聲音與通話」用。
   目的：讓人用「名字」挑聲音，不用看、也不用貼任何聲音代碼。

   GET  /api/voices?provider=elevenlabs|fish
        → { ok:true, voices:[{ id, name, desc, preview, mine }] }
        → { ok:false, reason:"nokey"|"denied"|"noperm"|"busy"|"network"|"unsupported" }
   POST /api/voices/resolve  { provider, voiceId }
        → { ok:true, name, desc, preview }
        → { ok:false, reason:"notfound"|"nokey"|"denied"|"noperm"|"busy"|"network"|"unsupported" }
   POST /api/voices/check  { provider, key }
        → { ok:true, count } ／ { ok:false, reason }　存金鑰之前先試（不儲存）
   GET  /api/voices/builtin
        → { ok:true, chars:{ <角色 id>:{ cloud:true|false, same:true|false } } }
          官方角色有沒有內建的雲端聲音、現在用的是不是那一個（比對在這裡做，內建的代碼不用送到畫面）
   POST /api/characters/:id/voice-reset
        → 更新後的角色；不是官方角色、或角色庫裡沒有它 → 404

   上游出問題一律回 200＋ok:false＋reason（頁面拿得到原因，自己換成人話）。
   回應裡絕不夾帶上游的錯誤原文：那段文字常常含有聲音代碼、模型代號，甚至金鑰片段。
   供應商的回應格式是照公開文件寫的；格式對不上時當成空清單／讀不到名字，頁面會退回「用聲音代碼加入」。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.YWVoiceAPI = api;
})(typeof self !== "undefined" ? self : globalThis, function () {
  "use strict";

  const TIMEOUT_MS = 12000;
  const EL = "https://api.elevenlabs.io";
  const FISH = "https://api.fish.audio";

  function keys(ctx) {
    let saved = {};
    try { saved = ctx.db.getSetting("voice_keys", {}) || {}; } catch (e) { saved = {}; }
    const dec = (v) => { try { return ctx.box.decrypt(v) || ""; } catch (e) { return ""; } };
    const env = (ctx.cfg && ctx.cfg.tts) || {};
    return { elevenlabs: dec(saved.elevenlabsKey) || env.elevenlabsKey || "", fish: dec(saved.fishKey) || env.fishKey || "" };
  }

  async function get(url, headers) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, { method: "GET", headers, signal: controller.signal });
      let body = null;
      try { body = await res.json(); } catch (e) { body = null; }
      return { status: res.status, ok: res.ok, body };
    } catch (e) {
      return { status: 0, ok: false, body: null };
    } finally {
      clearTimeout(timer);
    }
  }

  /** 上游狀態 → 原因代號（只回代號，不回上游文字） */
  function reasonOf(r, single) {
    if (!r || r.status === 0) return "network";
    const d = r.body && r.body.detail;
    const tag = String((d && (d.status || d.code)) || (r.body && r.body.status) || "").toLowerCase();
    if (/missing_permission|permission/.test(tag)) return "noperm";
    if (r.status === 401) return "denied";
    if (r.status === 403) return "noperm";
    if (r.status === 429) return "busy";
    if (single && (r.status === 404 || r.status === 400 || r.status === 422)) return "notfound";
    return "network";
  }

  const clip = (s, n) => { const t = String(s == null ? "" : s).replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };

  /** ElevenLabs 的 labels（英文小標籤）→ 一行中文描述；對不到的就用它自己的描述 */
  function describe(labels, description) {
    const l = labels && typeof labels === "object" ? labels : {};
    const pick = (v, map) => { const k = String(v || "").toLowerCase().replace(/[\s-]+/g, "_"); return map[k] || ""; };
    const bits = [
      pick(l.gender, { female: "女聲", male: "男聲", neutral: "中性", non_binary: "中性" }),
      pick(l.age, { young: "年輕", middle_aged: "成熟", old: "年長" }),
      pick(l.accent, { american: "美式口音", british: "英式口音", australian: "澳洲口音", chinese: "中文", mandarin: "中文", taiwanese: "台灣腔", japanese: "日語", korean: "韓語", standard: "" })
    ].filter(Boolean);
    if (bits.length) return bits.join("，");
    return clip(description || l.description || "", 36);
  }

  function mapEleven(v) {
    if (!v || !v.voice_id) return null;
    return { id: String(v.voice_id), name: clip(v.name || "", 40) || "沒有名字的聲音", desc: describe(v.labels, v.description), preview: /^https:\/\//.test(String(v.preview_url || "")) ? String(v.preview_url) : "", mine: !!v.category && v.category !== "premade" };
  }
  function mapFish(v) {
    if (!v || !v._id) return null;
    const s = Array.isArray(v.samples) ? v.samples.find((x) => x && /^https:\/\//.test(String(x.audio || ""))) : null;
    return { id: String(v._id), name: clip(v.title || "", 40) || "沒有名字的聲音", desc: clip(v.description || "", 36), preview: s ? String(s.audio) : "", mine: true };
  }

  async function list(ctx, provider) {
    const k = keys(ctx);
    if (provider === "elevenlabs") {
      if (!k.elevenlabs) return { ok: false, reason: "nokey" };
      const r = await get(EL + "/v1/voices", { "xi-api-key": k.elevenlabs, accept: "application/json" });
      if (!r.ok) return { ok: false, reason: reasonOf(r, false) };
      const arr = r.body && Array.isArray(r.body.voices) ? r.body.voices : [];
      const voices = arr.map(mapEleven).filter(Boolean);
      voices.sort((a, b) => (a.mine === b.mine ? 0 : a.mine ? -1 : 1));   // 自己做的排前面
      return { ok: true, voices };
    }
    if (provider === "fish") {
      if (!k.fish) return { ok: false, reason: "nokey" };
      const r = await get(FISH + "/model?self=true&page_size=100&page_number=1", { authorization: "Bearer " + k.fish, accept: "application/json" });
      if (!r.ok) return { ok: false, reason: reasonOf(r, false) };
      const arr = r.body && Array.isArray(r.body.items) ? r.body.items : [];
      return { ok: true, voices: arr.map(mapFish).filter(Boolean) };
    }
    return { ok: false, reason: "unsupported" };
  }

  async function resolve(ctx, provider, voiceId) {
    const id = String(voiceId || "").trim();
    if (!id || id.length > 120 || /[\s/?#]/.test(id)) return { ok: false, reason: "notfound" };
    const k = keys(ctx);
    if (provider === "elevenlabs") {
      if (!k.elevenlabs) return { ok: false, reason: "nokey" };
      const r = await get(EL + "/v1/voices/" + encodeURIComponent(id), { "xi-api-key": k.elevenlabs, accept: "application/json" });
      if (!r.ok) return { ok: false, reason: reasonOf(r, true) };
      const v = mapEleven(r.body);
      return v ? { ok: true, name: v.name === "沒有名字的聲音" ? "" : v.name, desc: v.desc, preview: v.preview } : { ok: true, name: "", desc: "", preview: "" };
    }
    if (provider === "fish") {
      if (!k.fish) return { ok: false, reason: "nokey" };
      const r = await get(FISH + "/model/" + encodeURIComponent(id), { authorization: "Bearer " + k.fish, accept: "application/json" });
      if (!r.ok) return { ok: false, reason: reasonOf(r, true) };
      const v = mapFish(r.body);
      return v ? { ok: true, name: v.name === "沒有名字的聲音" ? "" : v.name, desc: v.desc, preview: v.preview } : { ok: true, name: "", desc: "", preview: "" };
    }
    return { ok: false, reason: "unsupported" };
  }

  const isCloud = (v) => !!(v && v.provider && v.provider !== "browser" && (v.voiceId || v.provider === "openai"));

  function builtin(ctx, d) {
    const out = {};
    const offs = (ctx.data && Array.isArray(ctx.data.officials)) ? ctx.data.officials : [];
    for (const o of offs) {
      const ov = (o && o.data && o.data.voice) || null;
      let c = null;
      try { c = d.character(ctx.db, o.id); } catch (e) { c = null; }
      if (!c) continue;
      const cv = (c.data && c.data.voice) || {};
      const same = !!ov && (cv.provider || "browser") === (ov.provider || "browser") && String(cv.voiceId || "") === String(ov.voiceId || "") && String(cv.browserVoice || "") === String(ov.browserVoice || "");
      out[o.id] = { cloud: isCloud(ov), same };
    }
    return out;
  }

  function install(app, ctx, d) {
    if (!app || app.__ywVoiceInstalled) return;
    app.__ywVoiceInstalled = true;
    d = d || {};

    app.get("/api/voices", async (c) => {
      const provider = String(c.req.query("provider") || "");
      try { return c.json(await list(ctx, provider)); } catch (e) { return c.json({ ok: false, reason: "network" }); }
    });

    app.post("/api/voices/resolve", async (c) => {
      const body = await c.req.json().catch(() => ({}));
      try { return c.json(await resolve(ctx, String(body && body.provider || ""), body && body.voiceId)); } catch (e) { return c.json({ ok: false, reason: "network" }); }
    });

    // 存金鑰之前先試一次：{ provider, key } → 用這把金鑰讀清單（不儲存、不回顯）
    app.post("/api/voices/check", async (c) => {
      const body = await c.req.json().catch(() => ({}));
      const provider = String(body && body.provider || ""), key = String(body && body.key || "").trim();
      if (!key || key.length > 400) return c.json({ ok: false, reason: "denied" });
      try {
        const probe = Object.create(ctx);
        probe.db = { getSetting: () => ({}) };
        probe.box = { decrypt: () => "" };
        probe.cfg = { tts: provider === "fish" ? { fishKey: key } : { elevenlabsKey: key } };
        const r = await list(probe, provider);
        return c.json(r.ok ? { ok: true, count: r.voices.length } : { ok: false, reason: r.reason });
      } catch (e) { return c.json({ ok: false, reason: "network" }); }
    });

    app.get("/api/voices/builtin", (c) => {
      try { return c.json({ ok: true, chars: builtin(ctx, d) }); } catch (e) { return c.json({ ok: false, chars: {} }); }
    });

    app.post("/api/characters/:id/voice-reset", (c) => {
      const id = c.req.param("id");
      const offs = (ctx.data && Array.isArray(ctx.data.officials)) ? ctx.data.officials : [];
      const o = offs.find((x) => x && x.id === id);
      let ch = null;
      try { ch = d.character(ctx.db, id); } catch (e) { ch = null; }
      if (!o || !ch || typeof d.updateCharacter !== "function") return c.json({ error: "not found" }, 404);
      const voice = Object.assign({ provider: "browser", rate: 1, pitch: 1 }, (o.data && o.data.voice) || {});
      const next = d.updateCharacter(ctx, id, { data: { voice } });
      return next ? c.json(next) : c.json({ error: "not found" }, 404);
    });
  }

  return { install, _test: { describe, mapEleven, mapFish, reasonOf, isCloud } };
});
