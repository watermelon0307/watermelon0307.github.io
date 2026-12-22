/* 餘溫 WARMTH · 一起聽的紀錄（window.YWListenLog）——不管在哪個畫面聽，TA 都記得

   以前只有「音樂」那一頁開著時才會告訴 TA「正在一起聽什麼」、聽完寫進記憶；從聊天室按「一起聽」、歌交給外殼接著播、
   人留在聊天室或去別的 App 時，那一段 TA 完全不知道，聽完也不記得。現在改由外殼（最上層，換畫面也不會被關掉）記：

   - 一起聽開始（localStorage「warmth.listen」有人）：開一段紀錄「warmth.listen.sess」（存在 localStorage，重新整理也接得上）
   - 每換一首（外殼的播放器 WarmthOS.music 正在放的歌，或音樂頁用 YWListenLog.song() 回報的）：記下來，並告訴後端
     （/api/listen/now）——聊天室的 TA 就知道你們正在聽什麼
   - 一起聽結束（「warmth.listen」被清掉、換了人、或超過 45 分鐘沒有再邀請）：把整段送去 /api/listen/log——
     聊天室留一行紀錄、寫進 TA 的記憶、加進「你們一起聽過的歌」，下次聊天或再一起聽時 TA 會記得
   - 只有一個地方送出（這裡），音樂頁不再自己送，不會重複寫兩筆記憶

   畫面（iframe）用的介面：
     YWListenLog.map({ 代號: 角色 id })    聊天室、音樂頁載入角色後告訴這裡「代號 → 角色」（一起聽的狀態只存代號）
     YWListenLog.song(歌名, 歌手, 聽感)    音樂頁自己在放的歌（外殼的播放器看不到的那種）
     YWListenLog.solo(歌名, 歌手)          沒有一起聽、自己在聽的歌：換了一首就告訴正在聊天的 TA（/api/listen/swap）
     YWListenLog.chat([{ k: 'me'|'them', t }])  一起聽房間裡的對話（最後幾句，聽完一起寫進記憶） */
(() => {
  "use strict";
  if (window.YWListenLog) return;

  const LS = "warmth.listen", SESS = "warmth.listen.sess", CIDS = "warmth.listen.cids";
  const MAX_AGE = 45 * 60000;   // 跟聊天室、音樂頁一樣：邀請超過 45 分鐘就算結束
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } };
  const write = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* 存不了就只在這次有效 */ } };
  const clip = (v, n) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n);
  const post = (path, body) => window.fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.ok, () => false);

  function cidOf(who) { const m = read(CIDS); return m && typeof m === "object" && typeof m[who] === "string" ? m[who] : ""; }
  /** 現在正在和誰一起聽（要知道是哪個角色才算） */
  function active() {
    const v = read(LS);
    if (!v || !v.who || Date.now() - (Number(v.at) || 0) > MAX_AGE) return null;
    const cid = cidOf(v.who);
    return cid ? { who: String(v.who), cid, key: cid + ":" + (Number(v.at) || 0) } : null;
  }

  let nowSent = "";
  let feelNow = "";
  function addSong(s, title, artist, feel) {
    title = clip(title, 80); artist = clip(artist, 60);
    if (!title) return false;
    if (s.songs.indexOf(title) < 0) s.songs = s.songs.concat([title]).slice(-30);
    s.last = { title, artist };
    write(SESS, s);
    // 音樂頁在這台裝置上量出來的節奏、響度（os/music-feel.js）；量好得比較晚就補送一次，你中途關掉就送一次空的把它收回
    // 外殼自己看到的歌不帶這一項（undefined）：同一首沿用原來的，不清掉
    const same = nowSent === s.cid + ":" + title;
    feel = feel === undefined ? (same ? feelNow : "") : clip(feel, 200);
    if (!same || feel !== feelNow) { nowSent = s.cid + ":" + title; feelNow = feel; post("/api/listen/now", { characterId: s.cid, song: { title, artist, feel } }); }
    return true;
  }
  /** 一段結束：送出去、清掉（先清再送：兩個分頁同時結束也只會送一次） */
  function finish(s) {
    write(SESS, null);
    nowSent = "";
    if (!s || !s.cid) return;
    const minutes = Math.max(0, Math.round(((Number(s.end) || Date.now()) - (Number(s.t0) || Date.now())) / 60000));
    post("/api/listen/log", { characterId: s.cid, songs: Array.isArray(s.songs) ? s.songs : [], minutes, chat: Array.isArray(s.chat) ? s.chat.slice(-8) : [] });
  }
  function session() {
    const v = active();
    let s = read(SESS);
    if (s && (!v || s.key !== v.key)) { finish(s); s = null; }
    if (!v) return null;
    if (!s) { s = { key: v.key, cid: v.cid, who: v.who, t0: Date.now(), end: Date.now(), songs: [], chat: [] }; write(SESS, s); }
    return s;
  }
  // 外殼播放器正在放的歌：連續兩次看到同一首在放（大約 6 秒）才算聽了這首，按錯馬上切走的不算
  let seen = "";
  // 自己在聽（沒有一起聽）的時候換了歌：告訴正在聊天的 TA（後端挑 30 分鐘內你傳過訊息的那段私聊），
  // TA 下一次回覆就知道你換了什麼歌，聊天室留一張「你換了《歌名》」。同一首要連續放一陣子才算，按錯馬上切走的不算
  let solo = null;
  function soloSong(title, artist) {
    title = clip(title, 80); artist = clip(artist, 60);
    if (!title) return false;
    const now = Date.now();
    if (solo && solo.title === title) { solo.at = now; return false; }
    const prev = solo;
    solo = { title, artist, at: now };
    if (!prev || now - prev.at > 20 * 60000) return false;
    post("/api/listen/swap", { song: { title, artist }, from: prev.title });
    return true;
  }
  let soloSeen = "";
  function tick() {
    // ANGEL FM is private listening. Do not treat it as a song change
    // or extend an earlier session at the expense of an unrelated player.
    if (window.WarmthOS?.music?.state?.radio) { solo = null; soloSeen = seen = ""; return; }
    const s = session();
    if (!s) {
      seen = "";
      let st0 = null;
      try { const M = window.WarmthOS && window.WarmthOS.music; st0 = M && M.state; } catch { st0 = null; }
      const so0 = st0 && st0.song && st0.playing ? st0.song : null, id0 = so0 ? clip(so0.name, 80) : "";
      if (id0 && id0 === soloSeen) soloSong(so0.name, so0.artist);
      soloSeen = id0;
      return;
    }
    solo = null; soloSeen = "";
    s.end = Date.now();
    let st = null;
    try { const M = window.WarmthOS && window.WarmthOS.music; st = M && M.state; } catch { st = null; }
    const so = st && st.song && st.playing ? st.song : null, id = so ? clip(so.name, 80) : "";
    if (id && id === seen) addSong(s, so.name, so.artist);
    else write(SESS, s);
    seen = id;
  }
  setInterval(tick, 3000);
  window.addEventListener("storage", (e) => { if (e.key === LS) setTimeout(tick, 50); });
  // 關掉 App 時一起聽也就結束了：下次打開時「warmth.listen」多半已經過期，這段會在那時送出（存在 localStorage）
  setTimeout(tick, 1500);

  window.YWListenLog = {
    map(o) {
      if (!o || typeof o !== "object") return;
      const m = Object.assign({}, read(CIDS) || {});
      Object.keys(o).forEach((k) => { if (k && typeof o[k] === "string" && o[k]) m[String(k).slice(0, 60)] = o[k].slice(0, 80); });
      write(CIDS, m);
      setTimeout(tick, 50);
    },
    song(title, artist, feel) { const s = session(); return s ? addSong(s, title, artist, feel) : false; },
    /** 音樂頁自己在放的歌（沒有一起聽的時候）：換歌時告訴正在聊天的 TA */
    solo(title, artist) { return session() ? false : soloSong(title, artist); },
    chat(list) {
      const s = session();
      if (!s || !Array.isArray(list)) return;
      s.chat = list.filter((x) => x && (x.k === "me" || x.k === "them") && typeof x.t === "string" && x.t.trim()).slice(-8).map((x) => ({ k: x.k, t: clip(x.t, 80) }));
      write(SESS, s);
    },
    get state() { return read(SESS); },
  };
})();
