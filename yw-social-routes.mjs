// ANGEL.NET 的路由只在第一次請求時綁定。每份存檔有獨立的服務與權限。
export const inputs = "socialState ywAnD ywCalendarChanged ywContactsChanged ywCrisisKind ywCrisisRes ywLifeCalendar ywRoomEngine ywV1Club ywV1List ywWorldChanged";
export function create(A, {socialState, ywAnD, ywCalendarChanged, ywContactsChanged, ywCrisisKind, ywCrisisRes, ywLifeCalendar, ywRoomEngine, ywV1Club, ywV1List, ywWorldChanged}) {
  const body = (c) => c.req.json().catch(() => ({}));
  const wrap = (fn) => async (c) => {
    const N = globalThis.YWAngel;
    if (!N) return c.json({ error: "ANGEL.NET 還沒載入完成，重新整理一次再試" }, 503);
    try {
      const D = ywAnD(A), response = await fn(c, N, D);
      if (response?.ok && D.current() && (
        (c.req.method === "POST" && /^\/api\/an\/(event\/[^/]+\/(time|checkin|rsvp)|community\/[^/]+\/(join|edit|archive))$/.test(c.req.path)) ||
        (c.req.method === "DELETE" && /^\/api\/an\/post\/[^/]+$/.test(c.req.path))
      )) {
        ywCalendarChanged(A);
        // 變更社團、活動或刪文可能讓相遇失去依據。通知只含模組，沒有角色及活動資料。
        ywContactsChanged(A);
      } else if (response?.ok && D.current() && c.req.method==="POST" && c.req.path==="/api/an/block")
        ywContactsChanged(A);
      return response;
    } catch (er) {
      return console.error("[angel2]", er), c.json({ error: "ANGEL.NET 暫時出了點問題，等一下再試" }, 500);
    }
  };
  // Keep chat context, permissions, timelines and the social feed available
  // even if an optional publishing/club module cannot be loaded.
  const action = fn => wrap(async (c,N,D) => {
    const signal=c.req.raw?.signal;
    const raw=D.db.raw, file=socialState.epoch;
    const loaded=N.write || await N.prepareActions?.(signal);
    if (signal?.aborted) return c.json({error:"已取消社群操作"},499);
    if (A.db!==D.db || D.db.raw!==raw || file!==socialState.epoch || socialState.restoring ||
        !D.current() || globalThis.YWAngel!==N)
      return c.json({error:"帳號或存檔已變更，請重新開啟社群"},409);
    if (!loaded) return c.json({error:"社群功能載入失敗，請確認連線後再試"},503);
    return fn(c,N,D);
  });
  const out = (c, r) => r == null ? c.json({ error: "找不到，可能已經被刪除了" }, 404) : r.error ? c.json({ error: r.error }, r.status || 400) : c.json(r);
  // These explicit user actions may be followed immediately by a reload.
  // Do not announce success before the IndexedDB transaction completes.
  // The composer and reply drafts keep their operation IDs for retry.
  const commitActivity = async (c, D, write, render, kind="活動") => {
    const epoch=socialState.epoch, raw=D.db.raw;
    const valid=()=>D.current() && D.db===A.db && raw===D.db.raw &&
      epoch===socialState.epoch && !socialState.restoring;
    const stale=()=>c.json({error:"存檔或使用身分已變更，請重新開啟"+kind+"確認。"},409);
    if(!valid())return stale();
    if(c.req.raw?.signal?.aborted)return c.json({error:"已取消社群操作"},499);
    if(!socialState.writable || raw?.opening || !raw?.key || typeof raw.flush!=="function" || raw.inTx)
      return c.json({error:"這部裝置目前無法儲存，請先確認網站資料與儲存空間。"},503);
    const result=D.db.tx(write);
    if(result && !result.error){
      try { await raw.flush(); }
      catch {
        if(!valid())return stale();
        return c.json({error:kind+"還沒存好。請先別離開，確認儲存空間後用原內容再試一次。"},507);
      }
      if(!valid())return stale();
    }
    return render(c,result);
  };
  // 你建立的社團（K1，yw-angel.js 的 createClub／editClub／archiveClub）：建立、編輯名稱主題介紹和邀請的角色、封存（不刪）／恢復。
  // 只收你自己的社團（依資料整理的興趣小組 403）；錯誤附 field，畫面把游標放回那一格；寫入都包在交易裡。
  const clubOut = (c, r) => r == null ? out(c, r) : r.error ? c.json({ error: r.error, field: r.field || "" }, r.status || 400) : c.json(r);
  // 社團活動（K2，yw-angel.js 的 event／reschedule／rsvp）：讀一個活動（表態、改期版本）、改時間（帶你看到的 ver：落後的 409、同一個時間重送回 duplicate）、
  // 你的表態（yes／maybe／no）。發起活動走 POST /api/an/post（event＋community＋startsAt）。錯誤附 field 和現在的 ver，寫入都包在交易裡。
  const evOut = (c, r) => r == null ? c.json({ error: "找不到這個活動，可能已經取消了" }, 404) : r.error ? c.json({ error: r.error, field: r.field || "", ver: r.ver ?? null }, r.status || 400) : c.json(r);

  return {
    get_home: wrap((c, N, D) => c.json(N.home(D, { tab: c.req.query("tab") || "", beforeId:c.req.query("beforeId"), before: Number(c.req.query("before")) || 0 }))),
    post_tick: wrap(async (c, N, D) => {
      const b = await body(c);
      // Existing opt-ins can schedule a live room on a social tick before
      // anyone has visited the list. Register the planner before making a
      // decision. Never trigger a tick merely because the module finished.
      const result = await N.tick(D, {
        signal:c.req.raw.signal, force:b.force===true, sync:b.sync===true, syncOnly:b.syncOnly===true,
        prepareSlots(signal) {
          if (globalThis.YWAngelRoom || D.db.getSetting("an:live.cfg",null)?.auto?.on!==true) return;
          // Restoring an existing room can need its slot kinds. Merely
          // creating accounts in an empty roster has no room to restore.
          if (b.syncOnly===true && !D.db.get("SELECT 1 FROM an_rooms WHERE deleted_at IS NULL LIMIT 1")) return;
          return ywRoomEngine(signal);
        }
      });
      if (c.req.raw.signal?.aborted) return c.json({error:"已取消社群更新"},499);
      if (!D.current() || globalThis.YWAngel!==N)
        return c.json({error:"帳號或存檔已變更，請重新開啟社群"},409);
      if (result.error) return out(c,result);
      if (result.decisions && D.current())A.bus.publish({type:"refresh",scope:"an:events"});
      if (result.world && D.current())ywWorldChanged(A,result.world);
      return c.json(result);
    }),
    // 動態、個人頁（author）、社群討論（community）共用游標：before＋beforeId 原樣交給 yw-angel.js 的 cursorOf 驗證，不合格回 400
    // as（配 author）：用別人的角度看（我的空間的訪客預覽「載入更早的」），規則是 yw-angel.js 的 allows／visFor
    get_feed: wrap((c, N, D) => out(c, N.feed(D, { tab: c.req.query("tab") || "", beforeId: c.req.query("beforeId") || "", before: c.req.query("before") || "", author: c.req.query("author") || "", community: c.req.query("community") || "", as: c.req.query("as") || "" }))),
    get_post_id: wrap((c, N, D) => {
      c.header("Cache-Control","private, no-store");
      return out(c,N.post(D,c.req.param("id"),{
        thread:c.req.query("thread"),cursor:c.req.query("cursor"),reply:c.req.query("reply")
      }));
    }),
    post_post: action(async (c, N, D) => {
      const input=await body(c);
      const render=(c,r)=>{
        if (r?.event && !r.error && D.current()) ywCalendarChanged(A);
        return r.error ? out(c, r) : c.json(r.crisis ? { ...r, help: ywCrisisRes(r.crisis) } : r);
      };
      return commitActivity(c,D,()=>N.write(D,input),render,input?.event?"活動":"貼文");
    }),
    delete_post_id: action((c, N, D) => commitActivity(c,D,()=>N.remove(D,c.req.param("id")),out,"刪文變更")),
    // 改你自己一則貼文的可見範圍（公開／熟人／只有自己）：別人的 403、活動和超過原文的引用 400（yw-angel.js 的 setVis）
    post_post_id_vis: action(async (c, N, D) => {
      const b = await body(c);
      return commitActivity(c,D,()=>N.setVis(D,c.req.param("id"),String(b.vis || "")),out,"可見範圍");
    }),
    post_post_id_react: action(async (c, N, D) => {
      const b = await body(c);
      return out(c, D.db.tx(() => N.react(D, c.req.param("id"), b.kind, b.on !== false)));
    }),
    post_post_id_comment: action(async (c, N, D) => {
      const b=await body(c);
      return commitActivity(c,D,()=>N.comment(D,c.req.param("id"),b),(c,r)=>{
        if (r.error) return out(c,r);
        const k=ywCrisisKind(b.text);
        return c.json(k ? { ...r, crisis:k, help:ywCrisisRes(k) } : r);
      },"留言");
    }),
    get_account_id: wrap((c, N, D) => out(c, N.account(D, c.req.param("id")))),
    // 角色主頁（N7）：你的角色的封面和精選（設定 an:prof，yw-angel.js 的 setProf）。不是你的角色 403、rev 不對 409、精選超過 3 則或不是 TA 的貼文 400（附 field）
    post_account_id_prof: action(async (c, N, D) => {
      const b = await body(c), r = D.db.tx(() => N.setProf(D, c.req.param("id"), b));
      return r == null ? out(c, r) : r.error ? c.json({ error: r.error, field: r.field || "", rev: r.rev }, r.status || 400) : c.json(r);
    }),
    get_people: action((c, N, D) => c.json({ people: N.people(D) })),
    post_follow: action(async (c, N, D) => {
      const b = await body(c);
      return commitActivity(c,D,()=>N.follow(D,String(b.target || ""),b.on !== false),out,"追蹤設定");
    }),
    post_block: action(async (c, N, D) => {
      const b = await body(c);
      return commitActivity(c,D,()=>N.block(D,String(b.target || ""),String(b.kind || "")),out,"封鎖與靜音設定");
    }),
    get_events: action((c, N, D) => c.json({ events: N.events(D) })),
    get_communities: wrap((c, N, D) => c.json({ communities: N.communities(D) })),
    get_community_id: action((c, N, D) => out(c, N.community(D, c.req.param("id"), { before: c.req.query("before") || "", beforeId: c.req.query("beforeId") || "" }))),
    post_community_id_join: action(async (c, N, D) => {
      const b = await body(c);
      return out(c, N.join(D, c.req.param("id"), b.on !== false));
    }),
    post_community: wrap(async (c, N, D) => {
      const b = await body(c);
      return clubOut(c, D.db.tx(() => N.createClub(D, b)));
    }),
    post_community_id_edit: action(async (c, N, D) => {
      const b = await body(c);
      return clubOut(c, D.db.tx(() => N.editClub(D, c.req.param("id"), b)));
    }),
    post_community_id_archive: action(async (c, N, D) => {
      const b = await body(c);
      return clubOut(c, D.db.tx(() => N.archiveClub(D, c.req.param("id"), b.on !== false)));
    }),
    // 舊版社團搬到新版（K4b，yw-angel.js 的 importV1／undoV1／v1Map；資料怎麼放見那裡）：舊版的 angel_clubs、angel_club_msgs 只讀（ywV1Club），不改不刪。
    // 清單（你加入或建立的舊版社團、搬到哪裡、舊版後來又多了幾則）、搬（按了才搬；再搬只補新的）、從新版社團頁移除帶入的紀錄（舊版不動）。
    get_v1clubs: wrap((c, N, D) => (N.migrate(D.db), c.json(ywV1List(A, N.v1Map(D.db))))),
    post_v1clubs_id_import: action((c, N, D) => {
      const src = ywV1Club(A, c.req.param("id"));
      return src ? clubOut(c, D.db.tx(() => N.importV1(D, src))) : c.json({ error: "找不到這個舊版社團" }, 404);
    }),
    post_community_id_v1undo: action((c, N, D) => clubOut(c, D.db.tx(() => N.undoV1(D, c.req.param("id"))))),
    post_community_id_slots: action(async (c, N, D) => {
      const input=await c.req.json().catch(()=>null);
      const personal=input?.personal===true;
      if(!personal)return out(c,N.clubSlots(D,c.req.param("id"),input));

      // Only this foreground request can opt into the calendar. Never
      // place a calendar reader on the shared actor/simulation bridge.
      const epoch=socialState.epoch, signal=c.req.raw.signal;
      const available=()=>D.current() && !document.hidden && !signal.aborted && epoch===socialState.epoch &&
        !socialState.restoring && typeof globalThis.YWTaskList?.meetingMinutes==="function";
      const stopped=()=>c.json({error:"目前無法完整比對餘溫行事曆，請重新查詢。"},409);
      if(!available())return stopped();
      let availability;
      try { ({availability}=await import('./os/agenda-availability.mjs')); }
      catch { return stopped(); }
      if(!available()||typeof availability!=="function")return stopped();
      const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
      // Five-minute private capability. Only the candidate starts and
      // duration enter, and only clash and all-day flags leave this scope.
      const check=(starts,minutes,except)=>{
        if(!available()||!zone||zone!==Intl.DateTimeFormat().resolvedOptions().timeZone)return null;
        const rows=availability(q=>ywLifeCalendar(A,{...q,busyOnly:true}),starts,minutes,except?"event:"+except:null);
        return available()?rows.map(row=>({busy:row.overlap>0,allDay:row.day>0})):null;
      };
      return out(c,N.clubSlots(D,c.req.param("id"),input,check));
    }),
    get_event_id: action((c, N, D) => evOut(c, N.event(D, c.req.param("id")))),
    post_event_id_time: action(async (c, N, D) => {
      const b = await body(c);
      return commitActivity(c,D,()=>N.reschedule(D,c.req.param("id"),b),evOut);
    }),
    post_event_id_checkin: action(async (c, N, D) => {
      const b=await body(c);
      return commitActivity(c,D,()=>N.checkIn(D,c.req.param("id"),b),evOut);
    }),
    post_event_id_rsvp: action(async (c, N, D) => {
      const b = await body(c);
      return commitActivity(c,D,()=>N.rsvp(D,c.req.param("id"),b),evOut);
    }),
    get_notes: action((c, N, D) => c.json({ notes: N.notes(D) })),
    post_notes_read: action((c, N, D) => c.json(N.readNotes(D))),
    get_favs: wrap((c, N, D) => c.json({ posts: N.favs(D) })),
    // 我的空間：簡介、帳號名稱、興趣、封面、主題色（設定 an:space，yw-angel.js 的 setSpace 驗證；rev 不對回 409，不蓋掉別處的修改）
    // 還沒打開過 ANGEL.NET 就沒有「我」這個帳號：先整理一次，「我的 › 個人主頁」才讀得到
    get_space: wrap((c, N, D) => {
      const part = c.req.query("view");
      let view = N.spaceView(D, part);
      if (!view) {
        D.db.tx(() => N.sync(D));
        view = N.spaceView(D, part);
      }
      return out(c, view);
    }),
    // 訪客預覽（唯讀）：?as=public｜friends｜帳號 id。和角色按讚、留言、聊天時帶的近況同一套可見規則（yw-angel.js 的 spacePreview）
    get_space_preview: action((c, N, D) => out(c, N.spacePreview(D, { as: c.req.query("as") || "" }))),
    post_space: action(async (c, N, D) => {
      const b = await body(c), r = D.db.tx(() => N.setSpace(D, b));
      return r.error ? c.json({ error: r.error, field: r.field || "" }, r.status || 400) : c.json(r.crisis ? { ...r, help: ywCrisisRes(r.crisis) } : r);
    }),
    // 從舊版 ANGEL.NET 帶入：只有你按了才寫，這裡已經有簡介或帳號名稱時回 409
    post_space_import: action(async (c, N, D) => {
      const b = await body(c);
      return out(c, D.db.tx(() => N.importLegacy(D, b)));
    }),
    // 置頂／取消置頂一則你自己的貼文（最多 3 則，滿了回 409；只能是你的動態或引用）。整份置頂清單、區塊順序走上面的 POST /api/an/space（帶 rev）
    post_space_pin: action(async (c, N, D) => {
      const b = await body(c), r = D.db.tx(() => N.pinPost(D, { post: b.post, on: b.on !== false, rev: typeof b.rev === "number" ? b.rev : undefined }));
      return r.error ? c.json({ error: r.error, field: r.field || "" }, r.status || 400) : c.json(r);
    }),
    get_cfg: wrap((c, N, D) => (N.migrate(D.db), c.json(N.cfg(D.db)))),
    post_cfg: wrap(async (c, N, D) => {
      const p=await body(c);
      if(!D.current())return c.json({error:"請重新開啟目前帳號的設定"},409);
      N.migrate(D.db);
      const settings=N.setCfg(D.db,p,D.now());
      if (p && (Object.hasOwn(p,"world") || Object.hasOwn(p,"worldActors") || (settings.world && Object.hasOwn(p,"freq")))) {
        let step;
        // 開關已落地。若暫時沒有空間寫入新篇章，下次前景排程可以重試，不復原已撤回的同意。
        try { if(settings.world && N.advanceWorld)step=D.db.tx(()=>N.advanceWorld(D)); }
        catch(err) { console.warn("[world] update deferred",err?.name); }
        if(D.current())ywWorldChanged(A,step,true);
      } else if(p && ["freq","participate","quiet"].some(key=>Object.hasOwn(p,key)) && D.current())ywContactsChanged(A);
      return c.json(settings);
    }),
    post_world_advance: wrap((c,N,D)=>{
      if(!D.current() || !N.advanceWorld)return c.json({error:"請重新整理事件"},409);
      N.migrate(D.db);
      const step=D.db.tx(()=>N.advanceWorld(D));
      if(D.current())ywWorldChanged(A,step);
      return c.json(step);
    }),
    post_world_id_choice: wrap(async(c,N,D)=>{
      const p=await body(c);
      if(!D.current() || !N.chooseWorld)return c.json({error:"請重新整理事件"},409);
      const result=D.db.tx(()=>N.chooseWorld(D,c.req.param("id"),p));
      if(result && !result.error && !result.duplicate && D.current())ywWorldChanged(A,{joined:true},true);
      return out(c,result);
    }),
    get_export: wrap((c, N, D) => (c.header("content-disposition", `attachment; filename="angel-net-${new Date().toISOString().slice(0, 10)}.json"`), c.json(N.exportAll(D.db)))),
  };
}
