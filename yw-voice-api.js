/* 餘溫聲音 API installer：掛進頁內的 Hono，給「我的 → 通知與聲音 → 聲音與通話」用。
   目的：讓人用「名字」挑聲音，不用看、也不用貼任何聲音代碼。

   GET  /api/voices?provider=elevenlabs|fish|siliconflow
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
   GET  /api/voices/caps
        → { ok:true, keys:{ elevenlabs, fish, openai, siliconflow }, openaiInstruct }　哪幾家連上了、OpenAI 的聲音模型能不能吃「說話的樣子」
   GET  /api/voices/search?provider=elevenlabs|fish&q=&gender=f|m|n&age=teen|young|adult&lang=zh-TW|zh-CN|zh-HK|ja-JP|en-US|ko-KR&page=0
        → { ok:true, voices:[{ id, name, desc, preview, g, a }], more }　供應商的公開聲音庫（要先連上那一家；清單本身不花額度）
   POST /api/voices/design  { description, text, lang }
        → { ok:true, previews:[{ token, audio, mime }] }　ElevenLabs 依描述做幾個試聽（會用掉額度）。
          供應商給的暫時代碼只留在這裡（token 是我們自己的、一次性的）
   POST /api/voices/design/save  { token, name, description }
        → { ok:true, voiceId }　把選中的那一個存進使用者的 ElevenLabs 帳號
   POST /api/voices/clone  multipart { file, provider, consent:"true", name }
        → { ok:true, provider, voiceId }　用錄音做聲音（沿用外殼的 clone()，還沒有角色也能用，例如建立角色時）
   新路由失敗時一樣只回 reason：nokey／denied／noperm／plan（方案不支援）／quota（額度用完）／busy／baddesc／badaudio／consent／expired／network

   另外給 index.app.js 的語音合成用（不是路由）：
   YWVoiceAPI.speak(provider, opt)　用「AI 服務」那把金鑰的雲端聲音（SiliconFlow）唸一句，回 { res, ext, mime }
   YWVoiceAPI.cloudKeys(saved, decrypt, providers)　用哪一把金鑰、哪一站
   YWVoiceAPI.cloudStatus(status, code, text)　上游的錯誤 → 我們的狀態碼（402＝額度用完）
   YWVoiceAPI.acts(voice)　這個聲音聽不聽得懂「說話的樣子」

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
    let providers = [];
    try { providers = (ctx.llm && ctx.llm.configs && ctx.llm.configs()) || []; } catch (e) { providers = []; }
    return { elevenlabs: dec(saved.elevenlabsKey) || env.elevenlabsKey || "", fish: dec(saved.fishKey) || env.fishKey || "", cloud: cloudKeys(saved, dec, providers) };
  }

  async function get(url, headers, via) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await (via || fetch)(url, { method: "GET", headers, signal: controller.signal });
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

  // ============================================================
  // 用「AI 服務」那把金鑰的雲端聲音：SiliconFlow（CosyVoice2）
  // ============================================================
  /* 畫面上不提是哪一家（使用者 2026-12-24 的決定）：「AI 服務」裡有它的金鑰，那 8 個聲音就會出現在「精選」。
     允許瀏覽器跨網域呼叫，從這台裝置直接連過去，字和金鑰不經過餘溫的伺服器
     （如果連不到、之前已經確認要走 relay，就跟聊天模型走同一條路）。
     以前在「聲音服務」另外填過金鑰的人，照樣優先用那一把。國內站和國際站的金鑰不通用，所以要記住是哪一站。 */
  const CLOUD = {
    siliconflow: { cn: "https://api.siliconflow.cn", intl: "https://api.siliconflow.com", from: /^https?:\/\/api\.siliconflow\.(?:cn|com)(?:[/:]|$)/i, abroad: /siliconflow\.com/i }
  };
  function cloudKeys(saved, dec, providers) {
    const out = {};
    saved = saved || {};
    for (const id of Object.keys(CLOUD)) {
      const m = CLOUD[id], own = dec(saved[id + "Key"]) || "";
      const ai = (providers || []).find((p) => p && p.apiKey && m.from.test(String(p.baseUrl || "")));
      out[id] = own ? { key: own, region: saved[id + "Region"] === "intl" ? "intl" : "cn", own: true, shared: !!ai }
        : { key: ai ? ai.apiKey : "", region: ai && m.abroad.test(ai.baseUrl) ? "intl" : "cn", own: false, shared: !!ai };
    }
    return out;
  }
  const hostOf = (u) => { try { return new URL(u).host; } catch (e) { return ""; } };
  /** 跟聊天模型用同一個網域：查清單沿用同一套連線（連不到才走 relay）；唸語音只送一次，已確認要走 relay 才走 */
  const viaGet = () => (typeof globalThis.ywFx === "function" ? globalThis.ywFx : fetch);
  const viaPost = (url) => { const F = globalThis.ywFx; return typeof F === "function" && F.need && F.need[hostOf(url)] ? F : fetch; };

  /** 上游的錯誤 → 我們的狀態碼。餘額不足各家回的碼不一樣（SiliconFlow 403、ElevenLabs 401），統一成 402 */
  function cloudStatus(status, code, text) {
    const t = (String(code || "") + " " + String(text || "")).toLowerCase();
    if (/^300(?:01|11)$/.test(String(code || ""))) return 402;   // SiliconFlow：餘額不足、這個模型要用儲值的錢
    if (/requests rate limit/.test(t)) return 429;
    if (/balance is insufficient|insufficient balance|insufficient_quota|quota_exceeded|余额不足|欠费/.test(t)) return 402;
    if (/invalidapikey|invalid api-?key|incorrect api key|api key is invalid|invalid token/.test(t)) return 401;
    return Number(status) || 0;
  }
  const failed = (status) => Object.assign(new Error("語音服務錯誤 " + status), { status });
  async function refused(res) {
    const raw = await res.text().catch(() => "");
    let b = null;
    try { b = JSON.parse(raw); } catch (e) { b = null; }
    return cloudStatus(res.status, b && typeof b === "object" ? b.code : "", b && typeof b === "object" ? b.message : raw.slice(0, 300));
  }

  /** 聽得懂「說話的樣子」的雲端聲音 */
  const acts = (v) => !!v && v.provider === "siliconflow";

  const num = (n, a, b, d) => { n = Number(n); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d; };
  const isYue = (v) => /^(zh-HK|yue)/i.test(String((v && v.language) || ""));
  /** 這家的模型幾乎只學過簡體，送繁體常常唸錯：只換字形，不換用語；日文、韓文不動 */
  function hans(s, lang) {
    if (/^(ja|ko)/i.test(String(lang || ""))) return s;
    try { return (globalThis.YWHans && globalThis.YWHans.say && globalThis.YWHans.say(s)) || s; } catch (e) { return s; }
  }
  const noMark = (s) => String(s == null ? "" : s).replace(/<\|[^|<>]{0,40}\|>/g, "").replace(/\s+/g, " ").trim();
  /** 「說話的樣子」整理成一句給模型看的話。使用者寫的是形容（輕聲、帶點笑意），前面補「用这样的语气说」 */
  function manner(v) {
    const s = hans(noMark(v && v.instruct), "").slice(0, 200);
    return !s ? "" : /^(?:用|请|像|以|模仿|speak|say|read|use|in )/i.test(s) ? s : "用这样的语气说：" + s;
  }

  const COSY = "FunAudioLLM/CosyVoice2-0.5B";
  /** CosyVoice2：說話的樣子寫在正文前面，用 <|endofprompt|> 隔開，不會被唸出來 */
  function cosyInput(text, v) {
    const lead = [isYue(v) ? "用粤语说这句话" : "", manner(v)].filter(Boolean).join("，");
    return (lead ? lead + "<|endofprompt|>" : "") + hans(noMark(text), v && v.language);
  }
  async function speakCosy(o) {
    const v = o.voice || {}, url = CLOUD.siliconflow[o.region === "intl" ? "intl" : "cn"] + "/v1/audio/speech", id = String(v.voiceId || "");
    const res = await viaPost(url)(url, {
      method: "POST", signal: o.signal, headers: { authorization: "Bearer " + o.key, "content-type": "application/json" },
      body: JSON.stringify({ model: COSY, input: cosyInput(o.text, v), voice: /^speech:/.test(id) ? id : COSY + ":" + id, response_format: "mp3", stream: !!o.stream, speed: num(v.rate, 0.5, 2, 1), gain: num(v.volume, -10, 10, 0) })
    });
    if (!res.ok) throw failed(await refused(res));
    return { res, ext: "mp3", mime: "audio/mpeg" };
  }

  /** 唸一句。o＝{ key, region, text, voice, stream, signal }。失敗丟「語音服務錯誤 <狀態碼>」，不帶上游的原文 */
  function speak(provider, o) {
    if (provider === "siliconflow") return speakCosy(o);
    return Promise.reject(failed(404));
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
    // 內建的聲音在 os/voice-lib.js；這裡只有使用者自己在 SiliconFlow 做的
    if (provider === "siliconflow") {
      const c = k.cloud[provider];
      if (!c.key) return { ok: false, reason: "nokey" };
      const r = await get(CLOUD.siliconflow[c.region] + "/v1/audio/voice/list", { authorization: "Bearer " + c.key, accept: "application/json" }, viaGet());
      if (!r.ok) return { ok: false, reason: reasonOf(r, false) };
      const arr = r.body && (Array.isArray(r.body.result) ? r.body.result : Array.isArray(r.body.results) ? r.body.results : []) || [];
      return { ok: true, voices: arr.filter((x) => x && /^speech:/.test(String(x.uri || "")) && (!x.model || /cosyvoice/i.test(x.model))).map((x) => ({ id: String(x.uri), name: clip(x.customName || "", 40) || "沒有名字的聲音", desc: "你做的聲音", preview: "", mine: true })) };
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

  async function send(url, init, ms) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms || TIMEOUT_MS);
    try {
      const res = await fetch(url, Object.assign({}, init, { signal: controller.signal }));
      let body = null;
      try { body = await res.json(); } catch (e) { body = null; }
      return { status: res.status, ok: res.ok, body };
    } catch (e) {
      return { status: 0, ok: false, body: null };
    } finally {
      clearTimeout(timer);
    }
  }

  /** 新路由的原因代號：多分出「方案不支援」「額度用完」「描述／錄音不行」 */
  function reasonOf2(status, tagText, kind) {
    const tag = String(tagText || "").toLowerCase();
    if (!status) return "network";
    if (/quota|credit|character_limit/.test(tag)) return "quota";
    if (/missing_permission/.test(tag)) return "noperm";
    if (/subscription|plan|can_not_use|tier|upgrade/.test(tag) || status === 402) return "plan";
    if (status === 401) return "denied";
    if (status === 403) return kind === "clone" || kind === "design" ? "plan" : "noperm";
    if (status === 429) return "busy";
    if (status === 400 || status === 422) return kind === "clone" ? "badaudio" : kind === "design" ? "baddesc" : "network";
    return "network";
  }
  const tagOf = (r) => { const d = r && r.body && r.body.detail; return (d && (d.status || d.code || d.message)) || (r && r.body && (r.body.status || r.body.message)) || ""; };

  /** 我們的語言代碼 → 供應商的篩選 */
  const LANG = { "zh-TW": { el: "zh", locale: "cmn-TW", fish: "zh" }, "zh-CN": { el: "zh", fish: "zh" }, "zh-HK": { el: "zh", accent: "cantonese", fish: "zh" }, "ja-JP": { el: "ja", fish: "ja" }, "en-US": { el: "en", fish: "en" }, "en-GB": { el: "en", fish: "en" }, "ko-KR": { el: "ko", fish: "ko" } };
  const EL_AGE = { teen: "young", young: "young", adult: "middle_aged" };
  const EL_GENDER = { f: "female", m: "male", n: "neutral" };
  const gOf = (x) => { const k = String(x || "").toLowerCase(); return k === "female" ? "f" : k === "male" ? "m" : k ? "n" : ""; };
  const aOf = (x) => { const k = String(x || "").toLowerCase(); return k === "young" ? "young" : k === "middle_aged" || k === "old" ? "adult" : ""; };

  async function search(ctx, q) {
    const k = keys(ctx), provider = String(q.provider || ""), L = LANG[String(q.lang || "")] || null;
    const page = Math.max(0, Math.min(20, parseInt(q.page, 10) || 0)), text = clip(q.q || "", 60);
    if (provider === "elevenlabs") {
      if (!k.elevenlabs) return { ok: false, reason: "nokey" };
      const p = new URLSearchParams({ page_size: "30", page: String(page), sort: text ? "trending" : "usage_character_count_1y" });
      if (text) p.set("search", text);
      if (L && L.el) p.set("language", L.el);
      if (L && L.locale) p.set("locale", L.locale);
      if (L && L.accent) p.set("accent", L.accent);
      if (EL_GENDER[q.gender]) p.set("gender", EL_GENDER[q.gender]);
      if (EL_AGE[q.age]) p.set("age", EL_AGE[q.age]);
      const r = await get(EL + "/v1/shared-voices?" + p, { "xi-api-key": k.elevenlabs, accept: "application/json" });
      if (!r.ok) return { ok: false, reason: reasonOf(r, false) };
      const arr = r.body && Array.isArray(r.body.voices) ? r.body.voices : [];
      const voices = arr.filter((v) => v && v.voice_id && v.category !== "famous").map((v) => ({
        id: String(v.voice_id), name: clip(v.name || "", 40) || "沒有名字的聲音",
        desc: describe({ gender: v.gender, age: v.age, accent: v.accent }, v.description),
        preview: /^https:\/\//.test(String(v.preview_url || "")) ? String(v.preview_url) : "", g: gOf(v.gender), a: aOf(v.age)
      }));
      return { ok: true, voices, more: !!(r.body && r.body.has_more) };
    }
    if (provider === "fish") {
      if (!k.fish) return { ok: false, reason: "nokey" };
      const p = new URLSearchParams({ page_size: "30", page_number: String(page + 1), sort_by: "task_count" });
      if (text) p.set("title", text);
      if (L && L.fish) p.set("language", L.fish);
      const r = await get(FISH + "/model?" + p, { authorization: "Bearer " + k.fish, accept: "application/json" });
      if (!r.ok) return { ok: false, reason: reasonOf(r, false) };
      const arr = r.body && Array.isArray(r.body.items) ? r.body.items : [];
      const voices = arr.filter((v) => v && !v.dmca_taken_down && !v.takedown_category && !v.pvc_retire_effective_at).map(mapFish).filter(Boolean).map((v) => ({ id: v.id, name: v.name, desc: v.desc, preview: v.preview, g: "", a: "" }));
      return { ok: true, voices, more: arr.length >= 30 };
    }
    return { ok: false, reason: "unsupported" };
  }

  // 「描述一個聲音」：供應商給的暫時代碼留在這裡，頁面只拿到一次性的 token
  const designs = new Map();
  const PAD = {
    zh: "今天的風有點涼，記得多穿一件外套。我剛剛路過那間常去的咖啡店，想起你說過喜歡靠窗的位子。晚一點有空的話，我們一起去走走好不好？就算只是在河邊坐一會兒也很好。",
    yue: "今日啲風有啲涼，記得著多件外套呀。我啱啱經過嗰間成日去嘅咖啡店，諗起你話過鍾意坐窗邊。晏啲得閒嘅話，不如一齊出去行吓？就算淨係喺河邊坐一陣都好。",
    ja: "今日は少し風が冷たいから、上着を一枚多く着てね。さっきいつものカフェの前を通って、窓際の席が好きだって言ってたのを思い出したよ。あとで時間があったら、一緒に少し歩かない？川のそばに座るだけでもいいから。",
    en: "The wind is a little cold today, so remember to bring a jacket. I just walked past that coffee shop we always go to, and I remembered you said you like the seat by the window. If you have time later, shall we go for a walk together?"
  };
  const LANG_HINT = { "zh-TW": "Speaks Mandarin Chinese with a Taiwanese accent.", "zh-CN": "Speaks standard Mandarin Chinese.", "zh-HK": "Speaks Cantonese (Hong Kong).", "ja-JP": "Speaks Japanese.", "en-US": "Speaks American English.", "en-GB": "Speaks British English.", "ko-KR": "Speaks Korean." };
  /** 試聽稿要 100～1000 字：太短就接一段跟語言相符的日常話 */
  function padText(text, lang) {
    let t = clip(text || "", 900);
    const base = /^ja/.test(lang) ? PAD.ja : /^en/.test(lang) ? PAD.en : /HK/.test(lang) ? PAD.yue : PAD.zh;
    while (Array.from(t).length < 100) t = t ? t + (/^en/.test(lang) ? " " : "") + base : base;
    return Array.from(t).slice(0, 1000).join("");
  }
  async function design(ctx, body) {
    const k = keys(ctx);
    if (!k.elevenlabs) return { ok: false, reason: "nokey" };
    const lang = String(body && body.lang || "zh-TW");
    let desc = clip(body && body.description || "", 900);
    if (Array.from(desc).length < 8) return { ok: false, reason: "baddesc" };
    if (LANG_HINT[lang] && desc.indexOf(LANG_HINT[lang]) < 0) desc = desc + " " + LANG_HINT[lang];
    const text = padText(body && body.text, lang);
    const head = { "xi-api-key": k.elevenlabs, "content-type": "application/json", accept: "application/json" };
    const payload = JSON.stringify({ voice_description: desc, text, auto_generate_text: false });
    let r = await send(EL + "/v1/text-to-voice/design?output_format=mp3_44100_128", { method: "POST", headers: head, body: payload }, 60000);
    if (r.status === 404 || r.status === 405) r = await send(EL + "/v1/text-to-voice/create-previews?output_format=mp3_44100_128", { method: "POST", headers: head, body: payload }, 60000);
    if (!r.ok) return { ok: false, reason: reasonOf2(r.status, tagOf(r), "design") };
    const arr = r.body && Array.isArray(r.body.previews) ? r.body.previews : [];
    const now = Date.now();
    for (const [t, v] of designs) if (now - v.at > 30 * 60 * 1000) designs.delete(t);
    const previews = arr.filter((p) => p && p.audio_base_64 && p.generated_voice_id).slice(0, 3).map((p) => {
      const token = "d" + now.toString(36) + Math.random().toString(36).slice(2, 10);
      designs.set(token, { gid: String(p.generated_voice_id), at: now, desc });
      return { token, audio: String(p.audio_base_64), mime: String(p.media_type || "audio/mpeg") };
    });
    return previews.length ? { ok: true, previews } : { ok: false, reason: "network" };
  }
  async function designSave(ctx, body) {
    const k = keys(ctx);
    if (!k.elevenlabs) return { ok: false, reason: "nokey" };
    const hit = designs.get(String(body && body.token || ""));
    if (!hit) return { ok: false, reason: "expired" };
    const name = clip(body && body.name || "", 40) || "我描述的聲音";
    const head = { "xi-api-key": k.elevenlabs, "content-type": "application/json", accept: "application/json" };
    const payload = JSON.stringify({ voice_name: name, voice_description: clip(body && body.description || "", 900) || hit.desc, generated_voice_id: hit.gid });
    let r = await send(EL + "/v1/text-to-voice", { method: "POST", headers: head, body: payload }, 30000);
    if (r.status === 404 || r.status === 405) r = await send(EL + "/v1/text-to-voice/create-voice-from-preview", { method: "POST", headers: head, body: payload }, 30000);
    if (!r.ok || !r.body || !r.body.voice_id) return { ok: false, reason: r.ok ? "network" : reasonOf2(r.status, tagOf(r), "design") };
    designs.delete(String(body.token));
    return { ok: true, voiceId: String(r.body.voice_id) };
  }

  const isCloud = (v) => !!(v && v.provider && v.provider !== "browser" && (v.voiceId || v.provider === "openai"));

  // Join in memory once. A public catalogue can contain hundreds of
  // uninstalled roles. Never open a separate statement for every entry.
  function builtinMap(ctx, rows) {
    const out = Object.create(null);
    const offs = (ctx.data && Array.isArray(ctx.data.officials)) ? ctx.data.officials : [];
    const installed = new Map(rows.map(c => [c.id,c]));
    for (const o of offs) {
      if (!o) continue;
      const c = installed.get(o.id);
      if (!c) continue;
      const ov = (o.data && o.data.voice) || null;
      const cv = (c.data && c.data.voice) || {};
      const same = !!ov && (cv.provider || "browser") === (ov.provider || "browser") && String(cv.voiceId || "") === String(ov.voiceId || "") && String(cv.browserVoice || "") === String(ov.browserVoice || "");
      out[o.id] = { cloud: isCloud(ov), same };
    }
    return out;
  }
  function builtin(ctx, d) {
    if (d.listVoices) return builtinMap(ctx,d.listVoices(ctx.db));
    const rows = [];
    for (const role of ctx.data?.officials || []) {
      try {
        const c = d.character(ctx.db,role.id);
        if (c) rows.push(c);
      } catch {}
    }
    return builtinMap(ctx,rows);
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
        probe.llm = null;
        probe.db = { getSetting: () => ({}) };
        probe.box = { decrypt: () => "" };
        probe.cfg = { tts: provider === "fish" ? { fishKey: key } : { elevenlabsKey: key } };
        const r = await list(probe, provider);
        return c.json(r.ok ? { ok: true, count: r.voices.length } : { ok: false, reason: r.reason });
      } catch (e) { return c.json({ ok: false, reason: "network" }); }
    });

    app.get("/api/voices/caps", (c) => {
      let av = { elevenlabs: false, fish: false, openai: false }, model = "";
      try { if (d.tts && d.tts.available) av = d.tts.available(); } catch (e) { /* 略過 */ }
      try { model = String((d.tts && d.tts.keys && d.tts.keys().openaiTtsModel) || (ctx.cfg && ctx.cfg.tts && ctx.cfg.tts.openaiTtsModel) || ""); } catch (e) { model = ""; }
      const k = keys(ctx);
      return c.json({ ok: true, keys: { elevenlabs: !!(av.elevenlabs || k.elevenlabs), fish: !!(av.fish || k.fish), openai: !!av.openai, siliconflow: !!k.cloud.siliconflow.key }, openaiInstruct: /gpt-4o|mini-tts/i.test(model) });
    });

    app.get("/api/voices/search", async (c) => {
      const q = { provider: c.req.query("provider"), q: c.req.query("q"), gender: c.req.query("gender"), age: c.req.query("age"), lang: c.req.query("lang"), page: c.req.query("page") };
      try { return c.json(await search(ctx, q)); } catch (e) { return c.json({ ok: false, reason: "network" }); }
    });

    app.post("/api/voices/design", async (c) => {
      const body = await c.req.json().catch(() => ({}));
      try { return c.json(await design(ctx, body || {})); } catch (e) { return c.json({ ok: false, reason: "network" }); }
    });

    app.post("/api/voices/design/save", async (c) => {
      const body = await c.req.json().catch(() => ({}));
      try { return c.json(await designSave(ctx, body || {})); } catch (e) { return c.json({ ok: false, reason: "network" }); }
    });

    // 用錄音做聲音：沿用外殼的 clone()（ElevenLabs 即時複製／Fish Audio 私人模型）；還沒有角色也能用
    app.post("/api/voices/clone", async (c) => {
      let b = {};
      try { b = await c.req.parseBody(); } catch (e) { return c.json({ ok: false, reason: "badaudio" }); }
      if (String(b.consent) !== "true") return c.json({ ok: false, reason: "consent" });
      const f = b.file, provider = b.provider === "fish" ? "fish" : "elevenlabs";
      if (!f || typeof f.arrayBuffer !== "function" || !f.size || f.size > 20 * 1024 * 1024) return c.json({ ok: false, reason: "badaudio" });
      const k = keys(ctx);
      if (!(provider === "fish" ? k.fish : k.elevenlabs)) return c.json({ ok: false, reason: "nokey" });
      if (!d.tts || typeof d.tts.clone !== "function") return c.json({ ok: false, reason: "unsupported" });
      try {
        const name = clip(b.name || "", 40) || "我的聲音";
        const id = await d.tts.clone(provider, name + "-" + Date.now().toString(36), { data: new Uint8Array(await f.arrayBuffer()), filename: String(f.name || "voice.webm"), type: String(f.type || "audio/webm") });
        return id ? c.json({ ok: true, provider, voiceId: String(id) }) : c.json({ ok: false, reason: "network" });
      } catch (e) {
        // 錯誤原文（含上游回應）不回給頁面：只取狀態碼與原因標籤
        const m = String(e && e.message || ""), st = /\s(\d{3})\s*:/.exec(m);
        if (/尚未設定/.test(m)) return c.json({ ok: false, reason: "nokey" });
        return c.json({ ok: false, reason: reasonOf2(st ? Number(st[1]) : 0, m.replace(/^[^:]*:/, ""), "clone") });
      }
    });

    function current(c) {
      c.header?.("Cache-Control","private, no-store");
      return !d.currentVoice || d.currentVoice(c.req.raw);
    }
    app.get("/api/voices/builtin", (c) => {
      if (!current(c)) return c.json({error:"請重新開啟聲音設定"},409);
      try { return c.json({ ok: true, chars: builtin(ctx, d) }); } catch (e) { return c.json({ ok: false, chars: {} }); }
    });

    app.post("/api/characters/:id/voice-reset", (c) => {
      if (!current(c)) return c.json({error:"請重新開啟聲音設定"},409);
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

  return { install, speak, acts, cloudKeys, cloudStatus, builtinMap, _test: { cosyInput, manner, list, describe, mapEleven, mapFish, reasonOf, reasonOf2, isCloud, padText, search, design, designSave } };
});
