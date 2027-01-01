// ANGEL.NET 房間 的路由只在第一次請求時綁定。每份存檔有獨立的服務與權限。
export const inputs = "Go ywAnD ywAnFmSongs ywAnLiveLlm ywBurstCurrent ywCalendarChanged ywCrisisRes ywListenLogDo ywRoomEngine ywSessionOwner zA";
export function create(A, {Go, ywAnD, ywAnFmSongs, ywAnLiveLlm, ywBurstCurrent, ywCalendarChanged, ywCrisisRes, ywListenLogDo, ywRoomEngine, ywSessionOwner, zA}) {
  const body = (c) => c.req.json().catch(() => ({}));
  const wrap = (fn) => async (c) => {
    const signal=c.req.raw?.signal;
    let R=globalThis.YWAngelRoom;
    if (!R && globalThis.YWAngel) {
      const db=A.db, epoch=Go(A), owner=ywSessionOwner();
      R=await ywRoomEngine(signal);
      if (db!==A.db || epoch!==Go(A) || owner!==ywSessionOwner() || !ywBurstCurrent(A))
        return c.json({ error: "帳號或存檔已變更，請重新開啟房間" }, 409);
    }
    if (signal?.aborted) return c.json({ error: "已取消載入房間" }, 499);
    if (!globalThis.YWAngel || !R) return c.json({ error: "無法載入 ANGEL.NET 房間，請確認網路後再試" }, 503);
    try {
      const D = ywAnD(A), response = await fn(c, R, D);
      if (c.req.method === "POST" && response?.ok && /^\/api\/an\/(bookclub|books\/[^/]+\/(plan|progress))$/.test(c.req.path) && D.current()) ywCalendarChanged(A);
      return response;
    } catch (er) {
      return console.error("[angel-room]", er), c.json({ error: "ANGEL.NET 的房間暫時出了點問題，等一下再試" }, 500);
    }
  };
  const out = (c, r) => r == null ? c.json({ error: "找不到這個房間，可能已經關掉或刪除了" }, 404) : r.error ? c.json({ error: r.error }, r.status || 400) : c.json(r);
  const pub = (id) => { try { A.bus?.publish({ type: "refresh", scope: "an-room", id }); } catch { /* 略過 */ } };
  const q = (c, k) => c.req.query(k) || "";
  // 直播的內容（yw-angel-room.js 的 liveStep／liveStatus）：後端不會自己跑，畫面來叫才往下。
  //   GET  /api/an/rooms/:id/live：這一場、今天用了幾次、用哪個模型（route，同 /api/ai/design）、自動段落什麼時候能再叫、現在為什麼不說話（不呼叫模型）
  //   POST /api/an/rooms/:id/live { by:'auto'|'reply', msg?, visible, typing?, force? }：auto 只在畫面看得見（visible:true）時叫；reply 在你說了話之後叫。
  //   GET／POST /api/an/live/cfg { dayCap, auto:{on,cap}, stage:{voice,avatar} }：直播每天最多用幾次模型（0＝不寫直播內容）；RL3 的依作息開播與舞台（都預設關）。
  const live = (D) => (D.llmFor = (id) => ywAnLiveLlm(A, id), D);
  const reviewedBand = D=>{
    D.scoreFor=id=>ywAnLiveLlm(A,id,true);
    return D;
  };
  // 電台（F1，yw-angel-room.js 的 fm*）：節目只在你按「播一集」時寫（一次一個模型呼叫，主持人自己的模型，計費 YWAngel.BILL_K）；後端不會自己開播。
  //   GET  /api/an/rooms/:id/fm ?before&beforeId&deleted=1：節目單、歌單、今天用了幾次、現在能不能播一集（不呼叫模型）
  //   POST /api/an/rooms/:id/fm { ask?, force? }：播一集；POST /api/an/rooms/:id/fm/picks { song:{ ncm, title, artist }, on }：電台的歌單（只收網易雲的歌）
  //   DELETE /api/an/fm/shows/:sid（軟刪除）、POST /api/an/fm/shows/:sid/restore（復原）、POST /api/an/fm/shows/:sid/played；GET／POST /api/an/fm/cfg { dayCap }
  const fm = (D) => (live(D), D.songsFor = (id) => ywAnFmSongs(A, id), D);
  const outShow = (c, r) => r == null ? c.json({ error: "找不到這一集，可能電台已經刪除了" }, 404) : out(c, r);
  // 音樂房（F3，yw-angel-room.js 的 band*）：在電台裡和 2～4 位你的角色一起聽歌單裡的網易雲歌曲。只有畫面看得見、歌真的在放時才往下，
  //   一次一位角色、用 TA 自己的模型說一句（計費 YWAngel.BILL_K）；結束時每位角色各寫一筆一起聽的紀錄（ywListenLogDo，和 /api/listen/log 同一個）。
  //   GET  /api/an/rooms/:id/band：這一段、你可以選的角色、歌單、今天用了幾次（不呼叫模型、不寫資料）｜POST …/band { cast }：開始一起聽
  //   POST …/band/step { song:{ncm}, pos, dur, visible, only?, force? }｜POST …/band/end { song?, pos? }｜GET／POST /api/an/band/cfg { dayCap }
  const band = (D) => (fm(D), D.listenLog = (cid, E) => { const d = zA(A.db, cid); return d ? ywListenLogDo(A, d, E) : { ok: false }; }, reviewedBand(D));
  // 讀書會（K3，yw-angel-room.js 的「讀書會」一段）：書只來自你在一起看書（os/Read.html）按「帶到讀書會」帶過來的那一本；沒有匯入的書不能建立讀書會。
  //   GET  /api/an/books?community=：你的書（不含全文）｜POST /api/an/books { title, author?, text, ref }：從一起看書帶過來（同一份文字回 duplicate）
  //   GET  /api/an/books/:id?text=1：書、章節（未開始／討論中／已討論、討論則數）、排程、你的進度；text=1 才帶全文（一起看書打開伺服器那一份時用）
  //   POST /api/an/bookclub { book, name, about?, members, start, every, operationId? }：建立讀書會（K1 的社團＋排程）
  //   POST /api/an/books/:id/plan { start, every }｜/progress { pos } 或 { done, on }｜/room { no }：打開那一章的討論室（kind 'book'）
  //   GET／POST /api/an/rooms/:id/book { by:'ask'|'reply', msg?, force? }：成員的心得（只有你按了或說了話才呼叫模型；計費 YWAngel.BILL_K，用量標籤 angel_book）
  const bookOut = (c, r) => r == null ? c.json({ error: "找不到這本書，可能已經不在了" }, 404) : r.error ? c.json({ error: r.error, field: r.field || "" }, r.status || 400) : c.json(r);

  return {
    get_rooms: wrap((c, R, D) => out(c, R.list(D, { kind: q(c, "kind"), state: q(c, "state"), before: q(c, "before"), beforeId: q(c, "beforeId"), limit: Number(q(c, "limit")) || 0 }))),
    post_rooms: wrap(async (c, R, D) => {
      const b = await body(c), r = D.db.tx(() => R.create(D, { kind: b.kind, title: b.title, host: b.host, community: b.community, topic: b.topic }));
      return r.error || pub(r.id), out(c, r);
    }),
    get_rooms_id: wrap((c, R, D) => out(c, R.get(D, c.req.param("id"), { before: q(c, "before"), beforeId: q(c, "beforeId"), after: q(c, "after"), afterId: q(c, "afterId"), limit: Number(q(c, "limit")) || 0 }))),
    post_rooms_id_join: wrap((c, R, D) => out(c, D.db.tx(() => R.join(D, c.req.param("id"), "me")))),
    post_rooms_id_leave: wrap((c, R, D) => out(c, D.db.tx(() => R.leave(D, c.req.param("id"), "me")))),
    // 畫面送來的發言一律是你（author 'me'、gen 'user'）；角色的發言只能由之後的生成功能在後端交給 R.say
    post_rooms_id_msgs: wrap(async (c, R, D) => {
      const b = await body(c), id = c.req.param("id"), r = D.db.tx(() => R.say(D, id, { text: b.text, operationId: b.operationId }));
      if (!r || r.error) return out(c, r);
      return pub(id), c.json(r.crisis ? { ...r, help: ywCrisisRes(r.crisis) } : r);
    }),
    post_rooms_id_mute: wrap(async (c, R, D) => {
      const b = await body(c), id = c.req.param("id"), r = D.db.tx(() => R.mute(D, id, String(b.target || ""), b.on !== false));
      return r && !r.error && pub(id), out(c, r);
    }),
    post_rooms_id_report: wrap(async (c, R, D) => {
      const b = await body(c);
      return out(c, D.db.tx(() => R.report(D, c.req.param("id"), String(b.msg || ""), b.reason, b.on !== false)));
    }),
    get_rooms_id_reports: wrap((c, R, D) => out(c, R.reports(D, c.req.param("id")))),
    post_rooms_id_close: wrap((c, R, D) => {
      const id = c.req.param("id"), r = D.db.tx(() => R.close(D, id));
      return r && !r.error && pub(id), out(c, r);
    }),
    delete_rooms_id: wrap((c, R, D) => {
      const id = c.req.param("id"), r = D.db.tx(() => R.remove(D, id));
      return r && !r.error && pub(id), out(c, r);
    }),
    get_live_cfg: wrap((c, R, D) => c.json(R.liveCfg(D))),
    post_live_cfg: wrap(async (c, R, D) => {
      const b = await body(c);
      return out(c, D.db.tx(() => R.setLiveCfg(D, { dayCap: b.dayCap, auto: b.auto, stage: b.stage })));   // RL3：角色依作息自己開播（預設關）、舞台的聲音和形象
    }),
    get_rooms_id_live: wrap((c, R, D) => out(c, R.liveStatus(live(D), c.req.param("id")))),
    post_rooms_id_live: wrap(async (c, R, D) => {
      const b = await body(c), id = c.req.param("id");
      const r = await R.liveStep(live(D), id, { by: b.by === "reply" ? "reply" : "auto", msg: typeof b.msg === "string" ? b.msg : "", visible: b.visible === true, typing: b.typing === true, force: b.force === true, signal: c.req.raw.signal });
      return r && !r.error && r.made && pub(id), out(c, r);
    }),
    get_fm_cfg: wrap((c, R, D) => c.json(R.fmCfg(D))),
    post_fm_cfg: wrap(async (c, R, D) => {
      const b = await body(c);
      return out(c, D.db.tx(() => R.setFmCfg(D, { dayCap: b.dayCap })));
    }),
    get_rooms_id_fm: wrap((c, R, D) => out(c, R.fmStatus(fm(D), c.req.param("id"), { before: q(c, "before"), beforeId: q(c, "beforeId"), deleted: q(c, "deleted"), limit: Number(q(c, "limit")) || 0 }))),
    // Personal FM library. Same local identity and SQLite transaction as the shows.
    get_fm_story_edition: wrap((c,R,D) => out(c, R.fmNarratedMarks(D,undefined,c.req.param("edition")))),
    post_fm_story_edition: wrap(async (c,R,D) => {
      const value=await body(c), edition=c.req.param("edition");
      return out(c,D.db.tx(()=>R.fmNarratedMarks(D,value??null,edition)));
    }),
    post_fm_shelf: wrap(async (c,R,D) => out(c, R.fmShelf(D, await body(c)))),
    get_fm_album: wrap((c,R,D) => out(c, R.fmAlbum(D))),
    post_fm_album: wrap(async (c,R,D) => {
      const value = await body(c);
      return out(c, D.db.tx(() => R.fmAlbum(D, value)));
    }),
    get_rooms_id_fm_studio: wrap((c, R, D) => out(c, R.fmStudio(D, c.req.param("id")))),
    post_rooms_id_fm_studio: wrap(async (c, R, D) => {
      const b = await body(c), id = c.req.param("id");
      const result = D.db.tx(() => R.fmStudio(D, id, b));
      if (result?.episode && !result.repeated && D.current()) pub(id);
      return out(c, result);
    }),
    get_rooms_id_fm_library: wrap((c, R, D) => out(c, R.fmLibrary(D, c.req.param("id")))),
    post_rooms_id_fm_library: wrap(async (c, R, D) => {
      const b = await body(c);
      return out(c, D.db.tx(() => R.fmLibrary(D, c.req.param("id"), b)));
    }),
    post_rooms_id_fm_lineup: wrap(async (c, R, D) =>
      out(c, R.fmLineup(D,c.req.param("id"),await body(c)))),
    get_rooms_id_fm_recording_sid: wrap((c, R, D) => outShow(c, R.fmRecording(D, c.req.param("id"), c.req.param("sid")))),
    get_rooms_id_fm_episode_sid: wrap((c, R, D) => outShow(c, R.fmEpisode(D, c.req.param("id"), c.req.param("sid")))),
    post_rooms_id_fm_search: wrap(async (c, R, D) => out(c, R.fmSearch(D, c.req.param("id"), await body(c)))),
    post_rooms_id_fm: wrap(async (c, R, D) => {
      const b = await body(c), id = c.req.param("id");
      const r = await R.fmAir(fm(D), id, { ask: typeof b.ask === "string" ? b.ask.slice(0, 200) : "", force: b.force === true, signal: c.req.raw.signal });
      if (r && !r.error && r.crisis) r.help = ywCrisisRes(r.crisis);
      return r && !r.error && r.made && pub(id), out(c, r);
    }),
    // Only the shared LLM service is needed here. The special never requests
    // the private listening catalogue used by the ordinary radio format.
    // Only a confirmed relay turn can invoke one character's model.
    get_rooms_id_fm_relay: wrap(async (c,R,D)=>
      out(c,await R.fmRelay(reviewedBand(D),c.req.param("id"),undefined,c.req.raw.signal))),
    post_rooms_id_fm_relay: wrap(async (c,R,D)=>{
      const id=c.req.param("id"),b=await body(c);
      const result=await R.fmRelay(reviewedBand(D),id,b??null,c.req.raw.signal);
      if(result?.made&&!result.repeated&&D.current())pub(id);
      if(result?.crisis)result.help=ywCrisisRes(result.crisis);
      return out(c,result);
    }),
    get_rooms_id_fm_special: wrap(async (c,R,D) =>
      out(c,await R.fmSpecial(live(D),c.req.param("id")))),
    post_rooms_id_fm_special: wrap(async (c,R,D) => {
      const id=c.req.param("id"), p=await body(c);
      const result=await R.fmSpecial(live(D),id,p,c.req.raw.signal);
      if(result?.crisis)result.help=ywCrisisRes(result.crisis);
      if(result?.made&&D.current())pub(id);
      return out(c,result);
    }),
    post_rooms_id_fm_picks: wrap(async (c, R, D) => {
      const b = await body(c), id = c.req.param("id"), r = D.db.tx(() => R.fmPick(D, id, { song: b.song, on: b.on !== false }));
      return r && !r.error && pub(id), out(c, r);
    }),
    delete_fm_shows_sid: wrap((c, R, D) => outShow(c, D.db.tx(() => R.fmDelete(D, c.req.param("sid"), true)))),
    post_fm_shows_sid_restore: wrap((c, R, D) => outShow(c, D.db.tx(() => R.fmDelete(D, c.req.param("sid"), false)))),
    post_fm_shows_sid_played: wrap((c, R, D) => outShow(c, D.db.tx(() => R.fmPlayed(D, c.req.param("sid"))))),
    // 深夜故事（F2，yw-angel-room.js 的 fmStory）：POST /api/an/rooms/:id/fm/story { theme?, len:'s'|'m'|'l', force? }：主持人用自己的模型寫一個睡前故事，
    //   存成這個電台的一集（basis.kind 'story'）；一次一個模型呼叫，和電台共用每天上限、計費 YWAngel.BILL_K。你離開（請求取消）就不存。
    post_rooms_id_fm_story: wrap(async (c, R, D) => {
      const b = await body(c), id = c.req.param("id");
      const r = await R.fmStory(fm(D), id, { theme: typeof b.theme === "string" ? b.theme.slice(0, 200) : "", len: typeof b.len === "string" ? b.len : "", force: b.force === true, signal: c.req.raw.signal });
      if (r && !r.error && r.crisis) r.help = ywCrisisRes(r.crisis);
      return r && !r.error && r.made && pub(id), out(c, r);
    }),
    get_band_cfg: wrap((c, R, D) => c.json(R.bandCfg(D))),
    post_band_cfg: wrap(async (c, R, D) => { const b = await body(c); return out(c, D.db.tx(() => R.setBandCfg(D, { dayCap: b.dayCap }))); }),
    get_rooms_id_band: wrap((c, R, D) => out(c, R.bandStatus(band(D), c.req.param("id")))),
    get_rooms_id_band_partners: wrap((c,R,D)=>
      out(c,R.bandPartners(reviewedBand(D),c.req.param("id")))),
    post_rooms_id_band_partners: wrap(async (c,R,D)=>{
      const id=c.req.param("id"),p=await body(c);
      return out(c,D.db.tx(()=>R.bandPartners(reviewedBand(D),id,p??null)));
    }),
    post_rooms_id_band_original: wrap(async (c,R,D)=>{
      const id=c.req.param("id"),p=await body(c);
      const result=D.db.tx(()=>R.bandOriginal(reviewedBand(live(D)),id,p));
      if(result?.started&&D.current())pub(id);
      return out(c,result);
    }),
    post_rooms_id_band: wrap(async (c, R, D) => {
      const b = await body(c), id = c.req.param("id"), r = D.db.tx(() => R.bandStart(band(D), id, { cast: b.cast }));
      return r && !r.error && pub(id), out(c, r);
    }),
    post_rooms_id_band_step: wrap(async (c, R, D) => {
      const b = await body(c), id = c.req.param("id");
      const r = await R.bandStep(band(D), id, { song: b.song && typeof b.song == "object" ? { ncm: b.song.ncm,score:b.song.score } : null, ref:b.ref, permit:b.permit, pos: b.pos, dur: b.dur, visible: b.visible === true, only: b.only === "heard" ? "heard" : "", force: b.force === true, signal: c.req.raw.signal });
      return r && !r.error && r.made && pub(id), out(c, r);
    }),
    post_rooms_id_band_end: wrap(async (c, R, D) => {
      const b = await body(c), id = c.req.param("id"), r = D.db.tx(() => R.bandEnd(band(D), id, { song: b.song && typeof b.song == "object" ? { ncm: b.song.ncm,score:b.song.score } : null, ref:b.ref, pos: b.pos }));
      return r && !r.error && pub(id), out(c, r);
    }),
    get_books: wrap((c, R, D) => c.json(R.books(D, { community: q(c, "community") }))),
    post_books: wrap(async (c, R, D) => {
      const b = await body(c);
      return bookOut(c, D.db.tx(() => R.importBook(D, { title: b.title, author: b.author, text: b.text, ref: b.ref })));
    }),
    get_books_id: wrap((c, R, D) => bookOut(c, R.book(D, c.req.param("id"), q(c, "text") === "1"))),
    post_bookclub: wrap(async (c, R, D) => {
      const b = await body(c);
      return bookOut(c, D.db.tx(() => R.createBookClub(D, { book: b.book, name: b.name, about: b.about, members: b.members, start: b.start, every: b.every, operationId: b.operationId })));
    }),
    post_books_id_plan: wrap(async (c, R, D) => {
      const b = await body(c);
      return bookOut(c, D.db.tx(() => R.setPlan(D, c.req.param("id"), { start: b.start, every: b.every })));
    }),
    post_books_id_progress: wrap(async (c, R, D) => {
      const b = await body(c);
      return bookOut(c, D.db.tx(() => R.setProgress(D, c.req.param("id"), { pos: b.pos, done: b.done, on: b.on })));
    }),
    post_books_id_room: wrap(async (c, R, D) => {
      const b = await body(c), r = D.db.tx(() => R.openChapter(D, c.req.param("id"), Number(b.no)));
      return r && !r.error && pub(r.id), bookOut(c, r);
    }),
    get_rooms_id_book: wrap((c, R, D) => out(c, R.bookStatus(live(D), c.req.param("id")))),
    post_rooms_id_book: wrap(async (c, R, D) => {
      const b = await body(c), id = c.req.param("id");
      const r = await R.bookStep(live(D), id, { by: b.by === "reply" ? "reply" : "ask", msg: typeof b.msg === "string" ? b.msg : "", force: b.force === true, signal: c.req.raw.signal });
      return r && !r.error && r.made && pub(id), out(c, r);
    }),
  };
}
