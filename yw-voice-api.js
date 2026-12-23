/* 餘溫聲音 API installer：掛進頁內的 Hono，給「設定 → 聲音與通話」用。
   目的：讓人用「名字」挑聲音，不用看、也不用貼任何聲音代碼。

   GET  /api/voices?provider=elevenlabs|fish|siliconflow|bailian
        → { ok:true, voices:[{ id, name, desc, preview, mine }] }
        → { ok:false, reason:"nokey"|"denied"|"noperm"|"busy"|"network"|"unsupported" }
   POST /api/voices/resolve  { provider, voiceId }
        → { ok:true, name, desc, preview }
        → { ok:false, reason:"notfound"|"nokey"|"denied"|"noperm"|"busy"|"network"|"unsupported" }
   POST /api/voices/check  { provider, key }
        → { ok:true, count } ／ { ok:false, reason }　存金鑰之前先試（不儲存）
          硅基流動、阿里雲百煉：{ ok:true, region:"cn"|"intl" }（國內站和國際站的金鑰不通用，兩邊都試）
   GET  /api/voices/builtin
        → { ok:true, chars:{ <角色 id>:{ cloud:true|false, same:true|false } } }
          官方角色有沒有內建的雲端聲音、現在用的是不是那一個（比對在這裡做，內建的代碼不用送到畫面）
   POST /api/characters/:id/voice-reset
        → 更新後的角色；不是官方角色、或角色庫裡沒有它 → 404
   GET  /api/voices/caps
        → { ok:true, keys:{ elevenlabs, fish, openai, siliconflow, bailian }, openaiInstruct }　哪幾家連上了、OpenAI 的聲音模型能不能吃「說話的樣子」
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
   YWVoiceAPI.speak(provider, opt)　硅基流動、阿里雲百煉唸一句，回 { res, ext, mime }
   YWVoiceAPI.cloudKeys(saved, decrypt, providers)　這兩家用哪一把金鑰、哪一站
   YWVoiceAPI.cloudStatus(status, code, text)　上游的錯誤 → 我們的狀態碼（402＝額度用完、451＝內容不肯唸）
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
  // 國內用得到的雲端聲音：硅基流動 SiliconFlow（CosyVoice2）、阿里雲百煉（千問 TTS）
  // ============================================================
  /* 兩家都允許瀏覽器跨網域呼叫，所以從這台裝置直接連過去，字和金鑰不經過餘溫的伺服器
     （硅基流動如果連不到、之前已經確認要走 relay，就跟聊天模型走同一條路）。
     金鑰：「聲音服務」裡自己填的優先；沒填就沿用「AI 服務」裡同一家的那一把。
     國內站和國際站的金鑰不通用，所以要記住是哪一站。包月方案（coding plan、token plan）的金鑰不能唸語音，不沿用。 */
  const CLOUD = {
    siliconflow: { cn: "https://api.siliconflow.cn", intl: "https://api.siliconflow.com", from: /^https?:\/\/api\.siliconflow\.(?:cn|com)(?:[/:]|$)/i, abroad: /siliconflow\.com/i },
    bailian: { cn: "https://dashscope.aliyuncs.com", intl: "https://dashscope-intl.aliyuncs.com", from: /^https?:\/\/(?:dashscope(?:-intl)?\.aliyuncs\.com|maas\.qianwenaiapi\.com|(?!token-plan|coding)[\w-]+\.(?:cn-beijing|ap-southeast-1)\.maas\.aliyuncs\.com)(?:[/:]|$)/i, abroad: /dashscope-intl|ap-southeast/i }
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
  /** 硅基流動跟聊天模型用同一個網域：查金鑰沿用同一套連線（連不到才走 relay）；唸語音只送一次，已確認要走 relay 才走 */
  const viaGet = () => (typeof globalThis.ywFx === "function" ? globalThis.ywFx : fetch);
  const viaPost = (url) => { const F = globalThis.ywFx; return typeof F === "function" && F.need && F.need[hostOf(url)] ? F : fetch; };

  /** 上游的錯誤 → 我們的狀態碼。餘額不足各家回的碼不一樣（硅基流動 403、百煉 400、ElevenLabs 401），統一成 402；內容不肯唸是 451 */
  function cloudStatus(status, code, text) {
    const t = (String(code || "") + " " + String(text || "")).toLowerCase();
    if (/^300(?:01|11)$/.test(String(code || ""))) return 402;   // 硅基流動：餘額不足、這個模型要用儲值的錢
    if (/throttling|requests rate limit/.test(t)) return 429;
    if (/arrearage|good standing|freetieronly|balance is insufficient|insufficient balance|insufficient_quota|quota_exceeded|余额不足|欠费/.test(t)) return 402;
    if (/invalidapikey|invalid api-?key|incorrect api key|api key is invalid|invalid token/.test(t)) return 401;
    if (/datainspection|data_inspection|inappropriate content/.test(t)) return 451;
    return Number(status) || 0;
  }
  const failed = (status) => Object.assign(new Error("語音服務錯誤 " + status), { status });
  async function refused(res) {
    const raw = await res.text().catch(() => "");
    let b = null;
    try { b = JSON.parse(raw); } catch (e) { b = null; }
    return cloudStatus(res.status, b && typeof b === "object" ? b.code : "", b && typeof b === "object" ? b.message : raw.slice(0, 300));
  }

  /** 百煉裡聽得懂「說話的樣子」的聲音；其他的只會照自己的方式唸 */
  const ACTS = new Set(["Cherry", "Serena", "Ethan", "Chelsie", "Momo", "Vivian", "Moon", "Maia", "Kai", "Nofish", "Eldric Sage", "Bellona", "Vincent", "Neil", "Elias", "Arthur", "Nini", "Seren", "Stella"]);
  const acts = (v) => !!v && (v.provider === "siliconflow" || (v.provider === "bailian" && ACTS.has(String(v.voiceId || ""))));

  const num = (n, a, b, d) => { n = Number(n); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d; };
  const isYue = (v) => /^(zh-HK|yue)/i.test(String((v && v.language) || ""));
  /** 這兩家的模型幾乎只學過簡體，送繁體常常唸錯：只換字形，不換用語；日文、韓文不動 */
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

  const bytesOf = (s) => new TextEncoder().encode(s).length;
  const CUTS = [/[^。！？!?…；;\n]*[。！？!?…；;\n]+|[^。！？!?…；;\n]+$/g, /[^，,、：:\s]*[，,、：:\s]+|[^，,、：:\s]+$/g];
  /** 百煉一次最多 600（用位元組算最保險）：在句子結束的地方分段，太長的句子退到逗號，再不行才照字切 */
  function pieces(text, max, level) {
    level = level || 0;
    if (bytesOf(text) <= max) return text.trim() ? [text.trim()] : [];
    const units = level < CUTS.length ? text.match(CUTS[level]) || [text] : Array.from(text), out = [];
    let cur = "";
    for (const u of units) {
      if (bytesOf(cur + u) <= max) { cur += u; continue; }
      if (cur.trim()) out.push(cur.trim());
      cur = "";
      if (bytesOf(u) <= max) cur = u; else { const sub = pieces(u, max, level + 1); cur = sub.pop() || ""; out.push(...sub); }
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }
  const speechLang = (text, lang) => /[\u3040-\u30ff]/.test(text) ? "Japanese" : /[\uac00-\ud7af]/.test(text) ? "Korean" : /[\u4e00-\u9fff]/.test(text) ? (/^ja/i.test(String(lang || "")) ? "Japanese" : "Chinese") : /^en/i.test(String(lang || "")) ? "English" : "Auto";

  let howOff = 0;   // 這把金鑰不能用「聽得懂說明」的那個模型：十分鐘內不再每句都先試一次
  async function qwenOne(o, text, how) {
    if (how && Date.now() - howOff < 600000) how = "";
    const v = o.voice, base = CLOUD.bailian[o.region === "intl" ? "intl" : "cn"];
    const ask = (h) => fetch(base + "/api/v1/services/aigc/multimodal-generation/generation", {
      method: "POST", signal: o.signal, headers: { authorization: "Bearer " + o.key, "content-type": "application/json" },
      body: JSON.stringify({ model: h ? "qwen3-tts-instruct-flash" : "qwen3-tts-flash", input: Object.assign({ text, voice: v.voiceId, language_type: speechLang(text, v.language) }, h ? { instructions: h, optimize_instructions: true } : {}) })
    });
    let res = await ask(how);
    if (!res.ok) {
      let st = await refused(res);
      // 聽得懂說明的那個模型這把金鑰不能用：退回一般的，照樣唸得出來（被拒絕的那一次不計費）
      if (how && (st === 400 || st === 403 || st === 404)) { res = await ask(""); st = res.ok ? 0 : await refused(res); if (!st) howOff = Date.now(); }
      if (st) throw failed(st);
    }
    const j = await res.json().catch(() => null), a = j && j.output && j.output.audio, url = String((a && a.url) || "");
    if (!/^https?:\/\//.test(url)) throw failed(cloudStatus(502, j && j.code, j && j.message));
    const file = await fetch(url.replace(/^http:/, "https:"), { signal: o.signal });   // 暫時的下載連結；給的常常是 http，網頁是 https 會被擋
    if (!file.ok) throw failed(502);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!bytes.length) throw failed(502);
    return bytes;
  }
  async function speakQwen(o) {
    const v = o.voice || {}, parts = pieces(hans(noMark(o.text), v.language), 590), how = acts(v) ? manner(v) : "";
    if (!parts.length) throw failed(400);
    const got = await Promise.all(parts.map((t) => qwenOne(o, t, how)));
    const rate = num(v.rate, 0.5, 2, 1), gain = num(v.volume, -10, 10, 0), kind = sniff(got[0]);
    let bytes = got[0];
    // 這家沒有語速、音量的參數：解開聲音自己調（速度變了，音高不變）
    if (kind.ext === "wav" && got.every((b) => sniff(b).ext === "wav") && (got.length > 1 || Math.abs(rate - 1) >= 0.01 || gain)) {
      const w = got.map(readWav);
      if (w.every((x) => x && x.sr === w[0].sr)) bytes = writeWav(loud(stretch(joinPcm(w.map((x) => x.pcm), w[0].sr), rate, w[0].sr), gain), w[0].sr);
      else if (got.length > 1) throw failed(502);   // 接不起來就照實失敗，不要只播第一段
    } else if (got.length > 1) {
      bytes = new Uint8Array(got.reduce((n, b) => n + b.length, 0));
      got.reduce((at, b) => (bytes.set(b, at), at + b.length), 0);
    }
    return { res: new Response(bytes, { headers: { "content-type": kind.mime } }), ext: kind.ext, mime: kind.mime };
  }

  // ---------- 聲音本身：WAV 讀寫、變速不變調、音量 ----------
  const tag4 = (b, i) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
  function sniff(b) {
    if (b.length > 12 && tag4(b, 0) === "RIFF" && tag4(b, 8) === "WAVE") return { ext: "wav", mime: "audio/wav" };
    return { ext: "mp3", mime: "audio/mpeg" };
  }
  /** 16 位元 PCM 的 WAV → 單聲道浮點；看不懂的格式回 null（就原封不動地播） */
  function readWav(b) {
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let i = 12, ch = 0, sr = 0, bits = 0, fmt = 0;
    while (i + 8 <= b.length) {
      const id = tag4(b, i), n = d.getUint32(i + 4, true), at = i + 8;
      if (id === "fmt " && at + 16 <= b.length) { fmt = d.getUint16(at, true); ch = d.getUint16(at + 2, true); sr = d.getUint32(at + 4, true); bits = d.getUint16(at + 14, true); }
      if (id === "data") {
        if (bits !== 16 || !ch || !sr || (fmt !== 1 && fmt !== 0xfffe)) return null;
        const len = Math.floor(Math.min(n, b.length - at) / 2 / ch), pcm = new Float32Array(len);   // 邊做邊送的檔，長度會寫成很大的數字：以實際有的為準
        for (let k = 0; k < len; k++) { let s = 0; for (let c = 0; c < ch; c++) s += d.getInt16(at + (k * ch + c) * 2, true); pcm[k] = s / ch / 32768; }
        return { sr, pcm };
      }
      i = at + n + (n & 1);
    }
    return null;
  }
  function writeWav(pcm, sr) {
    const out = new Uint8Array(44 + pcm.length * 2), d = new DataView(out.buffer), put = (i, s) => { for (let k = 0; k < 4; k++) out[i + k] = s.charCodeAt(k); };
    put(0, "RIFF"); d.setUint32(4, 36 + pcm.length * 2, true); put(8, "WAVE"); put(12, "fmt ");
    d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, sr, true); d.setUint32(28, sr * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true);
    put(36, "data"); d.setUint32(40, pcm.length * 2, true);
    for (let k = 0; k < pcm.length; k++) d.setInt16(44 + k * 2, Math.max(-32768, Math.min(32767, Math.round(pcm[k] * 32768))), true);
    return out;
  }
  /** 分段唸的接起來，中間留一點點空白 */
  function joinPcm(list, sr) {
    if (list.length === 1) return list[0];
    const gap = Math.round(sr * 0.08), out = new Float32Array(list.reduce((n, x) => n + x.length, 0) + gap * (list.length - 1));
    list.reduce((at, x) => (out.set(x, at), at + x.length + gap), 0);
    return out;
  }
  /** 變速不變調（WSOLA）：30 毫秒一格、疊一半；每一格都在附近找跟上一格接得最順的位置，聽不出接縫 */
  function stretch(x, rate, sr) {
    if (!(rate > 0) || Math.abs(rate - 1) < 0.01 || x.length < sr * 0.06) return x;
    const hop = Math.round(sr * 0.015), N = hop * 2, D = Math.round(sr * 0.008), n = Math.round(x.length / rate), pad = N + D;
    const p = new Float32Array(x.length + pad * 2 + N), out = new Float32Array(n + N), win = new Float32Array(N);
    p.set(x, pad);
    for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);   // 疊一半時，前後兩格加起來剛好是 1
    const like = (a, b, step) => { let s = 0, e = 1e-6; for (let i = 0; i < hop; i += step) { s += p[a + i] * p[b + i]; e += p[b + i] * p[b + i]; } return s / Math.sqrt(e); };
    let prev = pad;
    for (let k = 0, o = 0; o < n; k++, o += hop) {
      const want = pad + Math.min(x.length, Math.round(k * hop * rate));
      let pos = want;
      if (k) {
        const next = prev + hop;   // 上一格原本接著的聲音
        let best = like(next, want, 4), c = want;
        for (let q = want - D; q <= want + D; q += 4) { const s = like(next, q, 4); if (s > best) { best = s; c = q; } }
        best = like(next, c, 1); pos = c;
        for (let q = c - 3; q <= c + 3; q++) { if (q < want - D || q > want + D) continue; const s = like(next, q, 1); if (s > best) { best = s; pos = q; } }
      }
      for (let i = k ? 0 : hop; i < N; i++) out[o + i] += p[pos + i] * win[i];
      if (!k) for (let i = 0; i < hop; i++) out[i] = p[pos + i];   // 第一格前半沒有東西可以疊，照原樣
      prev = pos;
    }
    return out.subarray(0, n);
  }
  /** 音量（dB）；放大後太滿的地方慢慢收，不會破音 */
  function loud(x, gain) {
    if (!gain) return x;
    const g = Math.pow(10, gain / 20), out = new Float32Array(x.length);
    for (let i = 0; i < x.length; i++) { const y = x[i] * g, a = Math.abs(y); out[i] = a <= 0.8 ? y : Math.sign(y) * (0.8 + 0.2 * Math.tanh((a - 0.8) / 0.2)); }
    return out;
  }

  /** 唸一句。o＝{ key, region, text, voice, stream, signal }。失敗丟「語音服務錯誤 <狀態碼>」，不帶上游的原文 */
  function speak(provider, o) {
    if (provider === "siliconflow") return speakCosy(o);
    if (provider === "bailian") return speakQwen(o);
    return Promise.reject(failed(404));
  }

  function uuid() { try { return crypto.randomUUID(); } catch (e) { return "00000000-0000-4000-8000-" + String(Date.now()).slice(-12).padStart(12, "0"); } }
  /** 試一把金鑰（不花額度）：硅基流動讀模型清單；百煉查一個不存在的任務（金鑰對的話會照常回「沒有這個任務」） */
  async function tryKey(provider, key) {
    let other = "";
    for (const region of ["cn", "intl"]) {
      const base = CLOUD[provider][region], head = { authorization: "Bearer " + key, accept: "application/json" };
      const r = provider === "siliconflow" ? await get(base + "/v1/models?type=audio", head, viaGet()) : await get(base + "/api/v1/tasks/" + uuid(), head);
      if (r.ok || (provider === "bailian" && r.status === 404)) return { ok: true, region };
      if (r.status !== 401) other = other || reasonOf(r, false);
    }
    return { ok: false, reason: other || "denied" };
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
    // 內建的聲音在 os/voice-lib.js；這裡只有使用者自己在硅基流動做的（百煉沒有這種清單）
    if (provider === "siliconflow" || provider === "bailian") {
      const c = k.cloud[provider];
      if (!c.key) return { ok: false, reason: "nokey" };
      if (provider === "bailian") return { ok: true, voices: [] };
      const r = await get(CLOUD.siliconflow[c.region] + "/v1/audio/voice/list", { authorization: "Bearer " + c.key, accept: "application/json" }, viaGet());
      if (!r.ok) return { ok: false, reason: reasonOf(r, false) };
      const arr = r.body && (Array.isArray(r.body.result) ? r.body.result : Array.isArray(r.body.results) ? r.body.results : []) || [];
      return { ok: true, voices: arr.filter((x) => x && /^speech:/.test(String(x.uri || "")) && (!x.model || /cosyvoice/i.test(x.model))).map((x) => ({ id: String(x.uri), name: clip(x.customName || "", 40) || "沒有名字的聲音", desc: "你在硅基流動做的聲音", preview: "", mine: true })) };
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
        if (CLOUD[provider]) return c.json(await tryKey(provider, key));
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
      return c.json({ ok: true, keys: { elevenlabs: !!(av.elevenlabs || k.elevenlabs), fish: !!(av.fish || k.fish), openai: !!av.openai, siliconflow: !!k.cloud.siliconflow.key, bailian: !!k.cloud.bailian.key }, openaiInstruct: /gpt-4o|mini-tts/i.test(model) });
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

  return { install, speak, acts, cloudKeys, cloudStatus, _test: { pieces, cosyInput, manner, speechLang, sniff, readWav, writeWav, joinPcm, stretch, loud, tryKey, list, describe, mapEleven, mapFish, reasonOf, reasonOf2, isCloud, padText, search, design, designSave } };
});
