/* 餘溫音樂陪伴 API installer：掛進既有頁內 Hono，沿用角色、對話與 AI 生成管線。
   端點：POST /api/conversations/:id/music-nudge
   - recommend：角色主動把歌曲推薦卡發進聊天室，再用 AI 生成一段推薦理由
   - comment  ：就指定曲目，由角色依人設與對話脈絡發表看法
   - lyrics   ：就使用者自行匯入的歌詞節錄，討論意象與含義（不整段複述）
   不建立平行資料層；歌曲卡 enrich 走既有 ISA／hY 管線。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.YWMusicAPI = api;
})(typeof self !== "undefined" ? self : globalThis, function () {
  "use strict";

  const MODES = new Set(["recommend", "comment", "lyrics"]);
  const MUSIC_MODEL = "music_v2_5";
  const MUSIC_MIN_MS = 3000;
  const MUSIC_MAX_MS = 300000;

  function composeInput(body) {
    const prompt = String(body?.prompt ?? "").trim();
    const musicLengthMs = Number(body?.musicLengthMs);
    if ([...prompt].length < 4 || [...prompt].length > 2000) {
      return { error: "請輸入 4–2000 字的音樂提示，描述情緒、曲風、節奏與想聽到的聲音。" };
    }
    if (!Number.isInteger(musicLengthMs) || musicLengthMs < MUSIC_MIN_MS || musicLengthMs > MUSIC_MAX_MS) {
      return { error: "音樂長度需為 3–300 秒之間的整數毫秒。" };
    }
    if (body?.instrumental != null && typeof body.instrumental !== "boolean") {
      return { error: "純音樂選項格式不正確。" };
    }
    return { prompt, musicLengthMs, instrumental: body?.instrumental === true };
  }

  function upstreamMessage(status, detail) {
    if (status === 401 || status === 403) return "ElevenLabs 金鑰無效或沒有音樂生成權限，請檢查金鑰與帳戶方案。";
    if (status === 429) return "ElevenLabs 額度不足或請求太頻繁，請查看用量後再試。";
    if (status === 400 || status === 422) return `ElevenLabs 無法接受這個創作請求${detail ? `：${detail}` : "，請調整提示或時長。"}`;
    return `Eleven Music 暫時無法生成（上游狀態 ${status}），請稍後再試。`;
  }

  // ---------- ElevenLabs（唱歌用）：猜不準的地方都要容錯 ----------
  // 作曲的端點有的文件寫 /v1/music、有的寫 /v1/music/compose：先用上次成功的那個，404／405 就換另一個
  let musicPath = "/v1/music";
  const paths = () => [musicPath, musicPath === "/v1/music" ? "/v1/music/compose" : "/v1/music"];
  /** 把 ElevenLabs 的錯誤分成白話的幾類。code：auth perm plan quota busy rejected invalid path server
      先看 detail.status（invalid_api_key、missing_permissions、quota_exceeded、bad_prompt…），訊息文字只當補充；
      欄位名稱（composition_plan）不算「方案」，「character limit」（歌詞太長）不算額度。 */
  function classify(status, text) {
    let j = null; try { j = JSON.parse(text); } catch (e) { j = null; }
    const det = j && (j.detail != null ? j.detail : j);
    let msg = "", st = "";
    if (typeof det === "string") msg = det;
    else if (Array.isArray(det)) msg = det.map((x) => (x && (x.msg || x.message)) || "").filter(Boolean).join("; ");
    else if (det && typeof det === "object") { st = String(det.status || det.code || det.type || ""); msg = String(det.message || det.msg || ""); }
    if (!msg && !st) msg = String(text || "").slice(0, 200);
    const s = (st + " " + msg).toLowerCase().replace(/composition[_ .]?plans?|plan_id|planned/g, " ");
    const keyBad = /invalid_api_key|invalid api key|api key (?:is )?invalid|invalid_key/.test(s);
    const perm = /missing_permission|permission|not have access|no access|access_denied|access denied/.test(s);
    const quota = /quota|\bcredits?\b|insufficient_|insufficient credit|exceeds your/.test(s);
    const plan = /\b(?:plan|tier|subscription|subscribe|upgrade|paid)\b|payment_required|not available (?:on|for) your|only available/.test(s);
    const reject = /copyright|\bartists?\b|protected|trademark|bad_prompt|bad_composition|harmful|\bpolicy\b|terms of service|violat|guideline|inappropriate|moderation|prompt_suggestion/.test(s);
    let code = "server";
    if (status === 401) code = quota ? "quota" : keyBad ? "auth" : perm || plan ? "perm" : "auth";
    else if (status === 402) code = quota ? "quota" : "plan";
    else if (status === 403) code = quota ? "quota" : plan ? "plan" : "perm";
    else if (status === 429) code = quota ? "quota" : "busy";
    else if (status === 404 || status === 405) code = "path";
    else if (status === 400 || status === 409 || status === 413 || status === 422) code = reject ? "rejected" : quota ? "quota" : plan ? "plan" : "invalid";
    else if (status >= 500) code = "server";
    return { code, msg: [st, msg].filter(Boolean).join(": ").slice(0, 240), status };
  }
  /** 回來的是不是音檔（看開頭幾個位元組）：幾 KB 的錯誤網頁或文字不能當成唱好的歌 */
  function looksAudio(u) {
    if (!u || u.length < 4) return false;
    const a = u[0], b = u[1], c = u[2], d = u[3], tag = String.fromCharCode(a, b, c, d);
    if (tag.slice(0, 3) === "ID3" || tag === "RIFF" || tag === "OggS" || tag === "fLaC") return true;
    if (a === 0xff && (b & 0xe0) === 0xe0) return true;                       // MP3／AAC 的 frame sync
    if (u.length > 12 && String.fromCharCode(u[4], u[5], u[6], u[7]) === "ftyp") return true;
    return false;
  }
  async function elFetch(key, path, body, ac, accept, minBytes) {
    const isFile=typeof FormData!=="undefined"&&body instanceof FormData;
    const headers={"xi-api-key":key,accept:accept||"*/*"};
    if (!isFile) headers["content-type"]="application/json";
    const r = await fetch("https://api.elevenlabs.io" + path, { method: "POST", headers,
      credentials:"omit",redirect:"error",body:isFile?body:JSON.stringify(body),signal:ac.signal });
    if (!r.ok) return Object.assign({ ok: false }, classify(r.status, await r.text().catch(() => "")));
    const type = String(r.headers.get("content-type") || ""), min = minBytes || 2048;
    const bad = (why) => ({ ok: false, code: "badaudio", msg: why, status: r.status });
    let u;
    if (/json/.test(type)) {   // 有的版本回 JSON（音檔放在 base64 欄位裡）
      let j = null;
      try { j = await r.json(); } catch (e) { if (ac.signal.aborted) throw e; return { ok: false, code: "dropped", msg: "讀到一半連線斷了", status: r.status }; }
      const b64 = j && (j.audio_base64 || j.audio);
      if (!b64) return bad("回應裡沒有音檔");
      try { const bin = atob(String(b64)); u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); } catch (e) { return bad("回應裡的音檔解不開"); }
    } else {
      try { u = new Uint8Array(await r.arrayBuffer()); } catch (e) { if (ac.signal.aborted) throw e; return { ok: false, code: "dropped", msg: "讀到一半連線斷了", status: r.status }; }
      if (type && !/^audio\/|octet-stream/i.test(type)) return bad("回來的是 " + type.split(";")[0] + "（" + Math.round(u.length / 1024) + " KB），不是音檔");
    }
    if (u.length < min || !looksAudio(u)) return bad("回來的檔案只有 " + (u.length < 1024 ? u.length + " 位元組" : Math.round(u.length / 1024) + " KB") + (looksAudio(u) ? "" : "，而且不是音檔"));
    return { ok: true, bytes: u, type: /^audio\//i.test(type) ? type.split(";")[0] : "audio/mpeg" };
  }
  /** 請求丟出例外（沒有拿到任何回應）時分類：一送出就被擋（幾秒內）而且 ElevenLabs 其他端點連得到＝瀏覽器擋下（CORS）；
      等了一陣子才斷＝連線中斷（iPad 鎖螢幕、切到別的 App、網路切換），不是做不到 */
  async function thrownCode(key, e, t0) {
    const quick = Date.now() - t0 < 6000 && (!e || e.name === "TypeError" || /fetch|network|load/i.test(String(e && e.message)));
    if (!quick) return "dropped";
    return (await probe(key)) ? "cors" : "network";
  }
  /** ElevenLabs 其他端點連得到嗎（作曲那一下被瀏覽器擋掉時，用來分辨 CORS 與網路） */
  async function probe(key) {
    try { const r = await fetch("https://api.elevenlabs.io/v1/models", { headers: { "xi-api-key": key }, signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined }); return r.status > 0; } catch (e) { return false; }
  }

  function install(app, ctx, d) {
    if (!app || app.__ywMusicInstalled) return;
    app.__ywMusicInstalled = true;

    app.post("/api/music/compose", async (c) => {
      const input = composeInput(await c.req.json().catch(() => ({})));
      if (input.error) return c.json({ error: input.error }, 400);
      const saved = ctx.db.getSetting("voice_keys", {});
      const key = ctx.box.decrypt(saved.elevenlabsKey) || ctx.cfg.tts.elevenlabsKey;
      if (!key) return c.json({ error: "還沒連上 ElevenLabs。請先到「我的 → 通知與聲音 → 聲音與通話 → 聲音服務」連接。" }, 503);

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 180000);
      try {
        const upstream = await fetch("https://api.elevenlabs.io/v1/music", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "xi-api-key": key,
            accept: "audio/mpeg",
          },
          body: JSON.stringify({
            prompt: input.prompt,
            music_length_ms: input.musicLengthMs,
            instrumental: input.instrumental,
            model_id: MUSIC_MODEL,
            output_format: "mp3_48000_192",
          }),
          signal: controller.signal,
        });
        if (!upstream.ok) {
          const payload = await upstream.json().catch(() => null);
          const detail = String(payload?.detail?.message ?? payload?.detail ?? payload?.message ?? "").trim().slice(0, 240);
          return c.json({ error: upstreamMessage(upstream.status, detail) }, upstream.status === 429 ? 429 : 502);
        }
        const bytes = new Uint8Array(await upstream.arrayBuffer());
        if (!bytes.length) return c.json({ error: "Eleven Music 回傳了空白音檔，請再試一次。" }, 502);
        if (bytes.length > 25 * 1024 * 1024) return c.json({ error: "生成的音檔超過本機收藏上限 25MB。" }, 502);
        return new Response(bytes, {
          status: 200,
          headers: {
            "content-type": "audio/mpeg",
            "cache-control": "no-store",
            "x-music-model": MUSIC_MODEL,
          },
        });
      } catch (error) {
        const timedOut = error?.name === "AbortError";
        console.error("[music-compose]", timedOut ? "timeout" : error?.message ?? error);
        return c.json({ error: timedOut ? "生成等待超過 3 分鐘，請稍後再試；費用與生成狀態請以 ElevenLabs 帳戶為準。" : "連不上 Eleven Music，請檢查網路後再試。" }, timedOut ? 504 : 502);
      } finally {
        clearTimeout(timeout);
      }
    });

    // Only the Music result of this request may enter the optional
    // singing voice converter. No uploaded speech, no microphone, no
    // arbitrary URL or client-supplied destination voice.
    function target(cast) {
      if(!cast || typeof cast.characterId!=="string" || !cast.characterId || cast.characterId.length>200 ||
        !Number.isInteger(cast.shift)||Math.abs(cast.shift)>12 || globalThis.YWIdn?.isCurrent?.()===false) return null;
      const ch=d.character(ctx.db,cast.characterId);
      const voice=ch?.data?.voice;
      const rights=globalThis.YWSing?.rights?.(ch);
      if (!rights||rights.at!==cast.authorization||voice?.provider!=="elevenlabs"||
        !/^[a-zA-Z0-9_-]{4,120}$/.test(voice.voiceId)) return null;
      return voice.voiceId;
    }
    function convert(key,voice,track,shift,ac) {
      const form=new FormData();
      form.append("model_id","eleven_voice_changer_v2");
      form.append("voice_changer_mode","singing");
      form.append("pitch_shift_semitones",String(shift));
      form.append("audio",new Blob([track.bytes],{type:track.type}),"original.mp3");
      return elFetch(key,"/v1/voice-changer/"+encodeURIComponent(voice)+"?output_format=mp3_44100_128",form,ac,"audio/mpeg",2048);
    }
    // ---------- 唱歌（yw-sing.js）：完整歌曲與原創清唱 ----------
    const elKey = () => { const saved = ctx.db.getSetting("voice_keys", {}); return ctx.box.decrypt(saved.elevenlabsKey) || ctx.cfg.tts.elevenlabsKey || ""; };
    const singErr = (c, code, msg, status, extra) => c.json(Object.assign({ code, msg: String(msg || "").slice(0, 240), status: status || 0 }, extra || {}), code === "nokey" || code === "novoice" ? 400 : 502);
    // 這台裝置有沒有 ElevenLabs 金鑰（唱不成時的說明要分「沒接 AI」與「沒接 AI 也沒有金鑰」）；不回金鑰本身
    app.get("/api/sing/status", (c) => c.json({ key: !!elKey() }));

    app.post("/api/sing/music", async (c) => {
      const body = await c.req.json().catch(() => ({}));
      const attempts = (Array.isArray(body.attempts) ? body.attempts : []).filter((a) => a && typeof a.body === "object" && a.body).slice(0, 4);
      if (!attempts.length) return c.json({ code: "invalid", msg: "沒有作曲內容" }, 400);
      const cast=body.cast, voice=cast?target(cast):null;
      if (cast && !voice) return singErr(c,"rights","請先確認這個角色的音色授權。",403);
      if (globalThis.YWIdn?.isCurrent?.()===false) return singErr(c,"cancelled","已離開帳號");
      const key = elKey();
      if (!key) return singErr(c, "nokey", "還沒有 ElevenLabs 金鑰");
      const ms = Math.min(300000, Math.max(20000, Number(body.timeoutMs) || 180000));
      const ac = new AbortController(), outer = c.req.raw && c.req.raw.signal;
      const onAbort = () => ac.abort();
      if (outer) { if (outer.aborted) ac.abort(); else outer.addEventListener("abort", onAbort); }
      const timer = setTimeout(() => { ac.timedOut = true; ac.abort(); }, ms);
      const tried = [];
      let t0 = Date.now(), last = null, promptErr = null;
      try {
        for (const at of attempts) {
          let r = null;
          for (const p of paths()) {
            t0 = Date.now();
            r = await elFetch(key, p + "?output_format=" + encodeURIComponent(String(body.outputFormat || "mp3_44100_128")), at.body, ac, "audio/mpeg", 8192);
            if (r.code !== "path") { musicPath = p; break; }
          }
          tried.push(String(at.fmt || "") + ":" + (r.ok ? "ok" : r.code + (r.status ? " " + r.status : "")));
          if (r.ok) {
            if (ac.signal.aborted || globalThis.YWIdn?.isCurrent?.()===false) return singErr(c,"cancelled","已取消");
            if (voice) {
              if (target(cast)!==voice) return singErr(c,"rights","角色音色或授權已更新。",403);
              r=await convert(key,voice,r,cast.shift,ac);
              if(ac.signal.aborted||target(cast)!==voice) return singErr(c,"cancelled","已取消");
              if(!r.ok) return singErr(c,r.code==="invalid"||r.code==="path"?"model":r.code,"歌唱換聲未完成，未重新作曲。",r.status,{tried});
            }
            return new Response(r.bytes, { status: 200, headers: { "content-type": r.type || "audio/mpeg", "cache-control": "no-store", "x-sing-fmt": String(at.fmt || ""), "x-sing-tried": tried.join(",") } });
          }
          last = r; if (at.fmt === "prompt") promptErr = r;
          // Try another schema only after a format rejection. Never resubmit
          // a content refusal, a policy refusal or a possibly billed result.
          if (ac.signal.aborted || globalThis.YWIdn?.isCurrent?.()===false) return singErr(c,"cancelled","已取消");
          if (!["invalid","path"].includes(r.code)) return singErr(c, r.code, r.msg, r.status, { tried });
        }
        const e = promptErr || last || { code: "invalid", msg: "ElevenLabs 不接受這次的作曲請求", status: 0 };
        return singErr(c, e.code === "path" ? "invalid" : e.code, e.msg, e.status, { tried });
      } catch (e) {
        if (ac.signal.aborted && !ac.timedOut) return singErr(c, "cancelled", "取消了", 0, { tried });
        if (ac.timedOut) return singErr(c, "timeout", "等太久了", 0, { tried });
        // 沒有拿到任何回應：一送出就被擋＝瀏覽器擋下（CORS）；等了一陣子才斷＝連線中斷（可以再試）
        return singErr(c, await thrownCode(key, e, t0), String((e && e.message) || e), 0, { tried });
      } finally {
        clearTimeout(timer);
        if (outer) outer.removeEventListener("abort", onAbort);
      }
    });

    // TA 自己的聲音清唱：eleven_v3 的 [sings] 標籤（實驗性）。不走 /api/tts 的檔案快取——同樣的歌詞要能錄出不同的版本
    app.post("/api/sing/voice", async (c) => {
      const body = await c.req.json().catch(() => ({}));
      const ch = d.character(ctx.db, body.characterId);
      if (!ch) return c.json({ code: "novoice", msg: "找不到角色" }, 404);
      const v = (ch.data && ch.data.voice) || {};
      if (v.provider !== "elevenlabs" || !v.voiceId) return singErr(c, "novoice", "TA 的聲音不是 ElevenLabs 的聲音");
      const key = elKey();
      if (!key) return singErr(c, "nokey", "還沒有 ElevenLabs 金鑰");
      const text = String(body.text || "").slice(0, 2400);
      if (!text.trim()) return c.json({ code: "invalid", msg: "沒有歌詞" }, 400);
      const ac = new AbortController(), outer = c.req.raw && c.req.raw.signal;
      const onAbort = () => ac.abort();
      if (outer) { if (outer.aborted) ac.abort(); else outer.addEventListener("abort", onAbort); }
      const timer = setTimeout(() => { ac.timedOut = true; ac.abort(); }, Math.min(120000, Math.max(10000, Number(body.timeoutMs) || 60000)));
      const t0 = Date.now();
      try {
        const req = { text, model_id: "eleven_v3", voice_settings: { stability: 0, similarity_boost: typeof v.similarity === "number" ? v.similarity : 0.8 } };
        if (Number.isInteger(body.seed)) req.seed = body.seed;
        const r = await elFetch(key, "/v1/text-to-speech/" + encodeURIComponent(v.voiceId) + "?output_format=mp3_44100_128", req, ac, "audio/mpeg", 2048);
        if (!r.ok) return singErr(c, (r.code === "invalid" || r.code === "perm" || r.code === "plan") && /model|v3/i.test(r.msg) ? "model" : r.code, r.msg, r.status);
        return new Response(r.bytes, { status: 200, headers: { "content-type": r.type || "audio/mpeg", "cache-control": "no-store" } });
      } catch (e) {
        if (ac.signal.aborted && !ac.timedOut) return singErr(c, "cancelled", "取消了");
        if (ac.timedOut) return singErr(c, "timeout", "等太久了");
        return singErr(c, await thrownCode(key, e, t0), String((e && e.message) || e));
      } finally {
        clearTimeout(timer);
        if (outer) outer.removeEventListener("abort", onAbort);
      }
    });

    app.post("/api/conversations/:id/music-nudge", async (c) => {
      const body = await c.req.json().catch(() => ({}));
      const conv = d.conversation(ctx.db, c.req.param("id"));
      if (!conv) return c.json({ error: "找不到對話" }, 404);
      if (conv.type === "group") return c.json({ error: "目前只支援單人聊天室" }, 400);
      const character = d.character(ctx.db, conv.members?.[0]);
      if (!character) return c.json({ error: "找不到角色" }, 404);
      if (!MODES.has(body.mode)) return c.json({ error: "未知模式" }, 400);

      const title = String(body.title ?? "").trim().slice(0, 100);
      const artist = String(body.artist ?? "").trim().slice(0, 80);
      if (!title) return c.json({ error: "缺少曲名" }, 400);
      const who = artist ? `《${title}》（${artist}）` : `《${title}》`;
      let note = "";

      if (body.mode === "recommend") {
        // 角色主動發出的音樂推薦卡（sender 是角色，不冒充使用者）
        const msg = d.writeMessage(ctx, {
          conversationId: conv.id,
          sender: character.id,
          kind: "action",
          content: `想跟你分享一首歌：${title}${artist ? ` - ${artist}` : ""}`,
          meta: {
            action: { type: "music", title, artist: artist || undefined },
            song: d.songMeta(title, artist || undefined),
          },
        });
        d.enrichSong(ctx, msg.id, title, artist); // 背景補封面／試聽，失敗不影響卡片
        note =
          `你剛剛主動把歌曲${who}的分享卡片傳給對方，想推薦給對方聽。` +
          `用你自己的性格說一段推薦理由：為什麼這首歌讓你想到對方，或符合你們最近的對話氣氛。` +
          `不確定自己是否熟悉這首歌就坦白說是憑直覺或資料推薦，不要編造你聽過它的事實或假樂評。`;
      } else if (body.mode === "comment") {
        note =
          `對方正在聽${who}，想聽聽你的看法。` +
          `根據你對這首歌的認識與你們最近的對話，用你自己的性格發表對這首歌的觀點（曲風、氛圍、歌詞意象皆可）。` +
          `如果你不知道這首歌，就坦白說不熟，請對方分享聽感；不要編造歌曲細節、發行年份或假裝聽過。`;
      } else {
        const excerpt = String(body.lyricsExcerpt ?? "").trim().slice(0, 220);
        if (!excerpt) return c.json({ error: "這首歌還沒有可討論的歌詞" }, 400);
        note =
          `對方提供了${who}的幾段歌詞節錄（對方自行匯入的內容）：「${excerpt}」。` +
          `用你自己的性格聊聊這些歌詞的意象與含義，可以連結你們的關係或最近聊過的事。` +
          `最多引用其中一句，不要整段複述歌詞；不熟這首歌就聚焦在文字本身，不要假裝知道創作背景。`;
      }

      d.generate(ctx, { conv, character, directorNote: note })
        .catch((e) => console.error("[music-nudge]", e));
      return c.json({ ok: true });
    });
  }

  return { install, _classify: classify, _looksAudio: looksAudio };
});
