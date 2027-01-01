// 這個模組只提供處理函式。每個已開啟的存檔各自綁定服務，
// 載入模組本身不會讀取個資、寫入資料庫或呼叫模型。
export const inputs = "$s E$ Lo Xn Ye ZE Ze canSave dY ea ec jx ms nnA oJ onA osA ot pY pa readFileEpoch readStore rnA rsA snA st ywBlkMsg ywBranchRoot ywBranchRows ywBurstCurrent ywChDeps ywChatDayCounts ywConfirmRemoval ywConvSet ywDropChannel ywExcerptText ywFdContent ywFdRead ywHiddenSourceMeta ywHistoryPending ywHistoryPlan ywMemExtra ywMemModes ywMemTags ywMemWriter ywMemoDisplayName ywMemoDrafts ywMemoKinds ywMemoLine ywMemoRangeMax ywMemoRoom ywMemoSafeText ywMemoSql ywMemoSys ywMemoWhy ywMemoryChanged ywMemoryReader ywMemoryReady ywPM ywPrivateReader ywQText ywQuoteGone ywRawMsg ywRecallGuard ywRecentForReader ywRemovalChecks ywRemovalState ywRoleRequest ywRoomBusy ywRoomFail ywRoomReply ywSeal ywSealDrop ywSearchFold ywSearchMessages ywSessionOwner ywSlotAfter ywSourceChanged ywTalkKinds ywTalkSql ywVaRe ywVoiceMember ywWhOf ywYieldForInput zA";
export function create(A, {$s, E$, Lo, Xn, Ye, ZE, Ze, canSave, dY, ea, ec, jx, ms, nnA, oJ, onA, osA, ot, pY, pa, readFileEpoch, readStore, rnA, rsA, snA, st, ywBlkMsg, ywBranchRoot, ywBranchRows, ywBurstCurrent, ywChDeps, ywChatDayCounts, ywConfirmRemoval, ywConvSet, ywDropChannel, ywExcerptText, ywFdContent, ywFdRead, ywHiddenSourceMeta, ywHistoryPending, ywHistoryPlan, ywMemExtra, ywMemModes, ywMemTags, ywMemWriter, ywMemoDisplayName, ywMemoDrafts, ywMemoKinds, ywMemoLine, ywMemoRangeMax, ywMemoRoom, ywMemoSafeText, ywMemoSql, ywMemoSys, ywMemoWhy, ywMemoryChanged, ywMemoryReader, ywMemoryReady, ywPM, ywPrivateReader, ywQText, ywQuoteGone, ywRawMsg, ywRecallGuard, ywRecentForReader, ywRemovalChecks, ywRemovalState, ywRoleRequest, ywRoomBusy, ywRoomFail, ywRoomReply, ywSeal, ywSealDrop, ywSearchFold, ywSearchMessages, ywSessionOwner, ywSlotAfter, ywSourceChanged, ywTalkKinds, ywTalkSql, ywVaRe, ywVoiceMember, ywWhOf, ywYieldForInput, zA}) {

function ywSaveBranch(A,source,rows,messageId,name) {
    const id=Ze("c_"),now=A.now().getTime(),last=rows.last;
    const settings={branchOf:source.id,branchPoint:messageId,quiet:!!source.settings?.quiet};
    if(source.settings?.noRecall===true)settings.noRecall=true;   // 從完全隔離的頻道分出去，仍然是隔離的
    A.db.tx(()=>{
      A.db.run("INSERT INTO conversations(id,type,title,members,settings,created_at,last_message_at,last_read_at) VALUES(?,'direct',?,?,?,?,?,?)",
        id,name,JSON.stringify(source.members),JSON.stringify(settings),now,last,last);
      // SQLite spools INSERT..SELECT from the same table. Bound each
      // spool and keep all batches inside the original transaction.
      const plain=JSON.stringify({noMem:now,branchCopy:true});
      for (let i=0;i<rows.ids.length;i+=512) {
        const ids=rows.ids.slice(i,i+512);
        A.db.run(`INSERT INTO messages(id,conversation_id,sender,content,created_at,meta)
          SELECT yw_branch_id(),?,m.sender,m.content,m.created_at,
            CASE WHEN instr(m.meta,'/uploads/fd_')>0 THEN yw_branch_meta(m.meta,?) ELSE ? END
          FROM json_each(?) k CROSS JOIN messages m ON m.rowid=CAST(k.value AS INTEGER)
          WHERE m.conversation_id=? ORDER BY k.key`,
          id,now,plain,JSON.stringify(ids),source.id);
        if (A.db.get("SELECT changes() AS n")?.n!==ids.length) throw Error("Incomplete branch");
      }
      globalThis.YWChapters?.carry(A,ywChDeps,source.id,id,last);   // 封好的章節也帶一份：分出去的 TA 一樣接得上
    });
    return id;
}

function ywChannelName(title) {
  const name=typeof title==="string"?title.replace(/\s+/g," ").trim():"";
  return name&&[...name].length<=48?name:"";
}

function ywNewChannel(e,source,title,memory="on") {
  const root=source?.type==="direct"&&source.members.length===1&&ywBranchRoot(e.db,source);
  if(!root)throw ywRoomFail(404,"找不到這段對話");
  const name=ywChannelName(title), mode=ywMemModes[memory];
  if(!name)throw ywRoomFail(400,"頻道名稱要 1 到 48 個字");
  if(!mode)throw ywRoomFail(400,"請選擇這條頻道的記憶方式");
  const base=Xn(e.db,root).settings, id=Ze("c_"), now=e.now().getTime();
  // 只沿用聊天方式的偏好。主線的封檔線、置頂、一起聽、背景都不帶過來。
  const keep=Object.fromEntries(["contextSize","burst","voiceMessages","think","choices","web","os","memShow","compactHistory"]
    .filter(k=>base[k]!==undefined).map(k=>[k,base[k]]));
  e.db.run("INSERT INTO conversations(id,type,title,members,settings,created_at,last_message_at,last_read_at) VALUES(?,'direct',?,?,?,?,?,?)",
    id,name,JSON.stringify(source.members),JSON.stringify({...keep,branchOf:root,topic:true,...mode}),now,now,now);
  return id;
}

function ywRoomTimes(db,id) {
  db.run(`UPDATE conversations SET last_message_at=COALESCE((SELECT MAX(created_at) FROM messages
    WHERE conversation_id=conversations.id AND deleted_at IS NULL),created_at) WHERE id=?`,id);
}

// 跟著訊息走的資料：記憶的來源、摘句、對口氣的指正、記憶卡片。少搬一樣，記憶就會因為來源對不上而看不見。
function ywCarryLinks(db,to,key) {
  const inside="IN (SELECT value FROM json_each(?))";
  db.run(`UPDATE memory_inputs SET conversation_id=? WHERE message_id ${inside}`,to,key);
  db.run(`UPDATE quotes SET conversation_id=? WHERE message_id ${inside}`,to,key);
  db.run(`UPDATE rules SET ooc_room=? WHERE ooc_room IS NOT NULL AND ooc_message ${inside}`,to,key);
  db.run(`UPDATE memories SET card=json_set(card,'$.conversationId',?) WHERE source_message_id ${inside}
    AND CASE WHEN json_valid(card) THEN json_type(card,'$.conversationId') END IS NOT NULL`,to,key);
}

// 還沒整理進記憶的那幾則，改由新的房間接著整理；已經整理過的不再整理一次
function ywCarryExtract(db,from,to,key) {
  const source=db.getSetting(`extract:${from}`,null)||{count:0,since:0}, target=db.getSetting(`extract:${to}`,null);
  const left=db.get(`SELECT MIN(created_at) first,COALESCE(SUM(sender='user'),0) n FROM messages
    WHERE id IN (SELECT value FROM json_each(?)) AND created_at>? AND deleted_at IS NULL
      AND COALESCE(json_extract(meta,'$.noMem'),0)=0`,key,Number(source.since)||0);
  if(left.first!=null)db.setSetting(`extract:${from}`,{...source,count:Math.max(0,(Number(source.count)||0)-left.n)});
  if(!target)db.setSetting(`extract:${to}`,{count:left.n,since:Number(source.since)||0});
  else if(left.first!=null)db.setSetting(`extract:${to}`,{...target,count:(Number(target.count)||0)+left.n,since:Math.min(Number(target.since)||0,left.first-1)});
}

function ywCarryPins(e,from,to,ids) {
  const a=Xn(e.db,from), b=Xn(e.db,to), pins=Array.isArray(a?.settings.pins)?a.settings.pins:[];
  const moving=pins.filter(p=>p&&ids.has(p.id));
  if(!moving.length||!b)return;
  ywConvSet(e,from,{pins:pins.filter(p=>!moving.includes(p))});
  ywConvSet(e,to,{pins:[...Array.isArray(b.settings.pins)?b.settings.pins:[],...moving]});
}

function ywRoomsMoved(e,from,to,ids) {
  ywSourceChanged(e,from);
  // 兩邊的畫面、向量索引與收藏都從這兩個事件更新
  e.bus.publish({type:"messages_removed",conversationId:from,ids,movedTo:to});
  e.bus.publish({type:"messages_moved",from,to,ids});
  ywHistoryChanged(e,to);
  e.bus.publish({type:"refresh",scope:"conversations"});
}

function ywMoveMessages(e,room,body) {
  const {db}=e, from=Xn(db,room), wanted=Array.isArray(body?.ids)?[...new Set(body.ids)]:[];
  if(from?.type!=="direct"||from.members.length!==1)throw ywRoomFail(400,"只有一對一的對話可以搬");
  if(!wanted.length||wanted.length>200||wanted.some(id=>typeof id!=="string"||!id||id.length>200))
    throw ywRoomFail(400,"一次可以搬 1 到 200 則");
  const existing=body.to?Xn(db,body.to):null, root=ywBranchRoot(db,from);
  if(!root||body.to&&(existing?.type!=="direct"||existing.id===room||ywBranchRoot(db,existing)!==root))
    throw ywRoomFail(400,"只能搬到同一位角色的對話");
  if(!body.to&&!ywChannelName(body.title))throw ywRoomFail(400,"頻道名稱要 1 到 48 個字");
  if(ywRoomBusy(e,room)||existing&&ywRoomBusy(e,existing.id))throw ywRoomFail(409,"TA 正在回覆，等說完再搬");
  const picked=db.all(`SELECT m.id,m.turn_id,m.variant,m.sender,m.created_at,m.meta FROM json_each(?) x CROSS JOIN messages m ON m.id=x.value
    LEFT JOIN turns t ON t.id=m.turn_id WHERE m.conversation_id=? AND m.deleted_at IS NULL AND ${ywTalkSql}
    AND (m.turn_id IS NULL OR m.variant=t.active_variant) ORDER BY m.created_at,m.rowid`,JSON.stringify(wanted),room);
  if(picked.length!==wanted.length)throw ywRoomFail(409,"有幾則已經變動，請重新選一次");
  if(picked.some(m=>st(m.meta,{})?.visit))throw ywRoomFail(400,"串門的對話不能單獨搬走");
  const seal=Number(existing?.settings.sealAt)||0, under=picked.filter(m=>m.created_at<=seal).length;
  if(under&&body.sealed!==true)throw ywRoomFail(409,"那條頻道有封檔線",{sealed:under});
  const byTurn=new Map();
  for(const m of picked)if(m.turn_id)byTurn.set(m.turn_id,[...byTurn.get(m.turn_id)||[],m]);
  const at=e.now().getTime(), done=db.tx(()=>{
    const to=existing?existing.id:ywNewChannel(e,from,body.title,body.memory), hush=ywQuietOn(e,to);
    const undo={rows:[],turns:[],made:[],created:!existing}, ids=new Set(), plain=picked.filter(m=>!m.turn_id);
    // 搬進「只看不記」的頻道：之後不再拿去整理；已經整理成記憶的那幾則不動，不然搬個位置記憶就不見了
    const kept=id=>!!db.get("SELECT 1 FROM memories WHERE source_message_id=? UNION ALL SELECT 1 FROM memory_inputs WHERE message_id=? LIMIT 1",id,id);
    const move=(id,turn,variant,meta,next)=>{
      const parsed=st(meta,{})||{}, mark=hush&&!parsed.noMem&&!kept(id);
      ids.add(id);
      undo.rows.push([id,turn,variant,mark?1:0]);
      db.run("UPDATE messages SET conversation_id=?,turn_id=?,variant=?,meta=? WHERE id=? AND conversation_id=?",
        to,next===undefined?turn:next,next===undefined?variant:0,mark?JSON.stringify({...parsed,noMem:at,quiet:true}):meta,id,room);
    };
    for(const [turn,list] of byTurn){
      const row=db.get("SELECT * FROM turns WHERE id=?",turn);
      const all=db.get(`SELECT COUNT(*) n FROM messages m WHERE m.turn_id=? AND m.conversation_id=? AND m.deleted_at IS NULL
        AND m.variant=? AND ${ywTalkSql}`,turn,room,list[0].variant).n;
      if(all===list.length){
        // 整輪都選了：每個版本一起過去，之後照樣可以左右切換、重新生成
        undo.turns.push(turn);
        for(const m of db.all("SELECT id,turn_id,variant,meta FROM messages WHERE turn_id=? AND conversation_id=? ORDER BY rowid",turn,room))
          move(m.id,m.turn_id,m.variant,m.meta);
        db.run("UPDATE turns SET conversation_id=? WHERE id=?",to,turn);
      } else {
        // 只選了一輪裡的幾則：原本那輪留在原地，搬走的自成一輪
        const next=Ze("t_");
        undo.made.push(next);
        db.run("INSERT INTO turns(id,conversation_id,created_at) VALUES(?,?,?)",next,to,row?.created_at??list[0].created_at);
        for(const m of list)move(m.id,m.turn_id,m.variant,m.meta,next);
      }
    }
    for(const m of plain)move(m.id,null,m.variant,m.meta);
    const key=JSON.stringify([...ids]);
    if(db.get("SELECT COUNT(*) n FROM messages WHERE conversation_id=? AND id IN (SELECT value FROM json_each(?))",to,key).n!==ids.size)
      throw Error("訊息沒有完整搬過去");
    ywCarryLinks(db,to,key);
    ywCarryExtract(db,room,to,key);
    ywCarryPins(e,room,to,ids);
    const read=existing?existing.unread===0:true, name=Xn(db,to).title;
    const note=ywRawMsg(e,{conversationId:room,sender:"system",kind:"system",content:`${picked.length} 則移到「${name}」`,
      meta:{noMem:at,moved:{to,n:picked.length,at,undo}},at:picked[0].created_at});
    ywRoomTimes(db,room);ywRoomTimes(db,to);
    if(read)db.run("UPDATE conversations SET last_read_at=MAX(last_read_at,last_message_at) WHERE id=?",to);
    return {to,name,note:note.id,ids:[...ids],created:!existing};
  });
  ywRoomsMoved(e,room,done.to,done.ids);
  return {ok:true,to:done.to,name:done.name,count:picked.length,created:done.created,first:picked[0].id,note:done.note};
}

async function ywUndoMove(e,noteId) {
  const {db}=e, note=typeof noteId==="string"&&db.get("SELECT * FROM messages WHERE id=? AND kind='system' AND deleted_at IS NULL",noteId);
  const moved=note&&st(note.meta,{})?.moved, undo=moved?.undo;
  if(!undo||!Array.isArray(undo.rows))throw ywRoomFail(404,"找不到這次搬移");
  const back=note.conversation_id, away=Xn(db,moved.to);
  if(!away)throw ywRoomFail(410,"那條頻道已經刪掉，這幾則也一起刪了");
  if(ywRoomBusy(e,back)||ywRoomBusy(e,away.id))throw ywRoomFail(409,"TA 正在回覆，等說完再移回來");
  const result=db.tx(()=>{
    const ids=new Set();
    let shown=0;
    for(const turn of undo.turns)if(db.get("SELECT 1 FROM turns WHERE id=? AND conversation_id=?",turn,away.id)){
      // 搬過去之後重新生成的版本也跟著回來
      for(const m of db.all("SELECT id FROM messages WHERE turn_id=? AND conversation_id=?",turn,away.id))ids.add(m.id);
      db.run("UPDATE messages SET conversation_id=? WHERE turn_id=? AND conversation_id=?",back,turn,away.id);
      db.run("UPDATE turns SET conversation_id=? WHERE id=?",back,turn);
    }
    for(const [id,turn,variant,mark] of undo.rows){
      const m=db.get("SELECT conversation_id,meta,deleted_at FROM messages WHERE id=?",id);
      if(!m||m.conversation_id!==away.id&&!ids.has(id))continue;
      const meta=st(m.meta,{})||{};
      if(mark&&meta.noMem===moved.at){delete meta.noMem;delete meta.quiet;}
      db.run("UPDATE messages SET conversation_id=?,turn_id=?,variant=?,meta=? WHERE id=?",back,turn,variant,JSON.stringify(meta),id);
      ids.add(id);
      if(m.deleted_at==null)shown++;
    }
    for(const turn of undo.made)if(!db.get("SELECT 1 FROM messages WHERE turn_id=?",turn))db.run("DELETE FROM turns WHERE id=?",turn);
    const key=JSON.stringify([...ids]);
    ywCarryLinks(db,back,key);
    ywCarryExtract(db,away.id,back,key);
    ywCarryPins(e,away.id,back,ids);
    db.run("DELETE FROM messages WHERE id=?",note.id);
    ywRoomTimes(db,back);ywRoomTimes(db,away.id);
    db.run("UPDATE conversations SET last_read_at=MAX(last_read_at,last_message_at) WHERE id=?",back);
    return {ids:[...ids],count:shown,
      empty:!!undo.created&&!db.get(`SELECT 1 FROM messages m WHERE m.conversation_id=? AND m.deleted_at IS NULL LIMIT 1`,away.id)};
  });
  ywRoomsMoved(e,away.id,back,result.ids);
  e.bus.publish({type:"messages_removed",conversationId:back,ids:[note.id],purged:true});
  // 這次搬移新開的頻道搬空了就收掉，回到搬之前的樣子
  if(result.empty)await ywDropChannel(e,away.id,{});
  return {ok:true,count:result.count,to:back,removed:result.empty};
}

function ywChannelStats(e,id) {
  const conv=Xn(e.db,id);
  if(conv?.type!=="direct")return null;
  const rooms="SELECT id FROM messages WHERE conversation_id=?";
  return {messages:e.db.get(`SELECT COUNT(*) n FROM messages m LEFT JOIN turns t ON t.id=m.turn_id WHERE m.conversation_id=? AND m.deleted_at IS NULL
      AND ${ywTalkSql} AND (m.turn_id IS NULL OR m.variant=t.active_variant)`,id).n,
    memories:e.db.get(`SELECT COUNT(*) n FROM memories WHERE character_id=? AND retracted_at IS NULL AND superseded_by IS NULL ${e.db.memorySourceFilter}
      AND (source_message_id IN (${rooms}) OR id IN (SELECT memory_id FROM memory_inputs WHERE conversation_id=?))`,conv.members[0],id,id).n};
}

function ywPrepareRemoval(e,c) {
  c.header("Cache-Control","private, no-store");
  if(!ywRoleRequest(e,c.req.raw)()) throw ywRoomFail(409,"請重新確認帳號");
  const id=c.req.param("id"), drop=c.req.query("drop")==="1";
  const {stamp,...target}=ywRemovalState(e,id,drop);
  const raw=e.db.raw, now=Date.now(), check=Ze("rm_");
  let tickets=ywRemovalChecks.get(raw);
  if (!tickets) ywRemovalChecks.set(raw,tickets=new Map());
  for(const [k,row] of tickets)if(row.until<=now)tickets.delete(k);
  while(tickets.size>=16)tickets.delete(tickets.keys().next().value);
  tickets.set(check,{stamp,until:now+120000,memory:raw.asrRevision});
  const counts=drop&&c.req.query("counts")==="1"?ywChannelStats(e,id):null;
  return {...target,...counts,check};
}

function ywRecallMark(e, msgId, b) {
  const verdict=String(b?.verdict||""), text=String(b?.text||"");
  if (!["stale","miss","undo"].includes(verdict)) return {error:"不認得的標記",status:400};
  const db=e.db, row=db.get(`SELECT m.*, c.members AS room_members FROM messages m
    JOIN conversations c ON c.id=m.conversation_id AND c.type='direct'
    WHERE m.id=? AND m.kind='thinking' AND m.deleted_at IS NULL
      AND NOT (${ywHiddenSourceMeta("m.meta")})
      AND CASE WHEN c.settings IS NULL THEN 1 WHEN json_valid(c.settings)
        THEN COALESCE(json_type(c.settings,'$.noRecall'),'')<>'true' END
      AND (m.turn_id IS NULL OR EXISTS(SELECT 1 FROM turns v WHERE v.id=m.turn_id
        AND v.conversation_id=m.conversation_id AND v.active_variant=m.variant))`,msgId);
  const members=st(row?.room_members,null);
  if (!row || !Array.isArray(members) || members.length!==1 || typeof members[0]!=="string" || row.sender!==members[0])
    return {error:"找不到這一輪對話",status:404};
  const cid=members[0], meta=st(row.meta,{}), id=meta?.memIds?.[text];
  if (!text || typeof id!=="string" || !id || !Array.isArray(meta.mems) || !meta.mems.includes(text))
    return {error:"這一段不是記憶館裡的記憶，沒辦法標記",status:400};
  // An old/imported card can mention someone else's memory. Never trust its
  // resource id, even when the text and the row id are both valid.
  const mem=db.get(`SELECT hits,retracted_at,superseded_by FROM memories
    WHERE character_id=? AND id=? AND kind<>'dream'`,cid,id);
  if (!mem) return {error:"這條記憶已經不在了",status:404};
  const marks=Object.assign(Object.create(null),meta.memMark);
  const stamps=Object.assign(Object.create(null),meta.memMarkTime);
  const prev=marks[text]||"", desired=verdict==="undo"?"":verdict;
  const prior=stamps[text], now=e.now().getTime();
  const conflict={error:"這條記憶已經更新，請重新開啟再核對。",status:409};
  if (b.memoryId!=null && b.memoryId!==id || b.characterId!=null && b.characterId!==cid) return conflict;
  const cool=Object.assign(Object.create(null),db.getSetting(`mem:cool:${cid}`,{}));
  if (!Number.isSafeInteger(cool[id])) delete cool[id];
  const result=()=>({ok:true,mark:marks[text]||"",memoryId:id,coolUntil:cool[id]>now?cool[id]:0});
  // Retrying after a lost receipt must not move the expiry or debit another hit.
  if (prev===desired) return result();
  if (b.previous!=null && b.previous!==prev || mem.superseded_by) return conflict;
  if (prev==="stale" ? mem.retracted_at==null || prior && prior.at!==mem.retracted_at : mem.retracted_at!=null) return conflict;
  // A newer decision in another turn wins. A legacy mark has no timestamp.
  if (prev==="miss" && prior && cool[id]>now && prior.until!==cool[id]) return conflict;
  for (const k of Object.keys(cool)) if (!(cool[k]>now)) delete cool[k];
  const next=db.tx(()=>{
    if (prev==="stale") db.run("UPDATE memories SET retracted_at=NULL WHERE id=? AND character_id=?",id,cid);
    if (prev==="miss") {
      if (Number.isSafeInteger(prior?.before) && prior.before>now && prior.before<prior.until) cool[id]=prior.before;
      else delete cool[id];
      if (prior?.debited===true) db.run("UPDATE memories SET hits=hits+1 WHERE id=? AND character_id=?",id,cid);
    }
    delete stamps[text];
    if (desired==="stale") {
      db.run("UPDATE memories SET retracted_at=? WHERE id=? AND character_id=?",now,id,cid);
      stamps[text]={at:now};
    } else if (desired==="miss") {
      const before=cool[id]||0, until=Math.max(now+7*864e5,before+1);
      stamps[text]={before,until,debited:mem.hits>0};
      cool[id]=until;
      db.run("UPDATE memories SET hits=MAX(hits-1,0) WHERE id=? AND character_id=?",id,cid);
    }
    if (desired) marks[text]=desired;
    else delete marks[text];
    if (Object.keys(marks).length) meta.memMark=marks;
    else delete meta.memMark;
    if (Object.keys(stamps).length) meta.memMarkTime=stamps;
    else delete meta.memMarkTime;
    db.setSetting(`mem:cool:${cid}`,cool);
    const json=JSON.stringify(meta);
    db.run("UPDATE messages SET meta=? WHERE id=?",json,msgId);
    return ea({...row,meta:json});
  });
  // Never publish or remove an index entry on a rolled-back edit.
  ywMemoryChanged(e,cid,desired==="stale"?[id]:[]);
  e.bus.publish({type:"message_update",message:next});
  return result();
}

// o.all：連同所有章節一起解開；不然一次退一步（只封檔的那段 → 最後一章 → 再上一章）
function ywUnseal(e, convId, o = {}) {
  const conv = Xn(e.db, convId);
  if (!conv) return null;
  const CH = conv.type === "direct" ? globalThis.YWChapters : null;
  const r = e.db.tx(() => {
    const undo = CH ? CH.undoLast(e, conv, o.all === true) : { back: 0, lines: [] }, gone = [...undo.lines, ...ywSealDrop(e, conv.id)];
    const st = ywConvSet(e, conv.id, undo.back ? { sealAt: undo.back } : { sealAt: null, sealMem: null });
    return { gone, st, edits: CH ? CH.lines(e, ywChDeps, conv.id) : [] };
  });
  e.bus.publish({ type: "messages_removed", conversationId: conv.id, ids: r.gone, sealAt:r.st?.sealAt??0 }), CH?.told(e, r.edits);
  return { ok: true, settings: r.st };
}

function ywHistoryChanged(e, id) {
  let pending = ywHistoryPending.get(e);
  if (!pending) ywHistoryPending.set(e, pending = new Map());
  const job = pending.get(id);
  if (job) { job.updated = Date.now(); return; }
  const entry = { updated: Date.now() };
  pending.set(id, entry);
  function notify() {
    if (Date.now() - entry.updated < 40) { setTimeout(notify, 40); return; }
    pending.delete(id);
    e.bus.publish({ type: "messages_removed", conversationId: id, ids: [] });
  }
  setTimeout(notify, 40);
}

function ywManualAdd(e, convId, b) {
  // 補記只需要成員，不需要角色卡、上一則預覽或未讀總數。
  const conv = e.db.get("SELECT id, members FROM conversations WHERE id = ?", convId);
  if (conv) conv.members = st(conv.members, []);
  if (!conv) return { error: "找不到這段聊天", status: 404 };
  const text = String(b.text ?? "").trim().slice(0, 4e3), who = b.as === "user" || !b.as ? "user" : String(b.as);
  if (!text) return { error: "寫點什麼再補上", status: 400 };
  if (who !== "user" && !(Array.isArray(conv.members) && conv.members.includes(who))) return { error: "這個人不在這段聊天裡", status: 400 };
  const now = e.now().getTime(), last = e.db.get("SELECT MAX(created_at) t FROM messages WHERE conversation_id = ?", conv.id)?.t ?? 0;
  let at;
  if (b.afterId) {
    const r = e.db.get("SELECT created_at t FROM messages WHERE id = ? AND conversation_id = ?", String(b.afterId), conv.id);
    if (!r) return { error: "找不到要接在後面的那一則", status: 404 };
    at = ywSlotAfter(e, conv.id, r.t);
  } else if (Number(b.at) > 0) {
    const want = Math.min(Math.floor(Number(b.at)), now);   // 不補到未來
    at = e.db.get("SELECT 1 x FROM messages WHERE conversation_id = ? AND created_at = ?", conv.id, want) ? ywSlotAfter(e, conv.id, want) : want;
  } else at = Math.max(now, last + 1);
  const m = ywRawMsg(e, { conversationId: conv.id, sender: who, kind: "text", content: text, meta: { manual: now }, at });
  at > last && e.db.run("UPDATE conversations SET last_message_at = ?, last_read_at = ? WHERE id = ?", at, at, conv.id);
  // 補記立即落庫，僅合併「重新讀取歷史」通知。真正的刪除及版本切換仍會立即通知。
  ywHistoryChanged(e, conv.id);
  return { ok: true, message: m };
}

// A preview and a full panel can overlap. Share full reads with either
// caller, but never let a late, partial preview replace an exact count.
// Install the room entry before the first yield, so a late completion
// cannot erase another room, an eviction or a newer revision.
async function ywChatDayCount(db,id,start,end,where,preview,revision,changed,scope) {
  const raw=db.raw;
  let counts=ywChatDayCounts.get(raw);
  if (!counts) ywChatDayCounts.set(raw,counts=new Map());
  let room=counts.get(id);
  if (!room || room.start!==start || room.end!==end || room.revision!==revision || room.scope!==scope) {
    room={start,end,revision,scope};
    if (counts.size>=8 && !counts.has(id)) counts.delete(counts.keys().next().value);
    counts.set(id,room);
  }
  if (room.result && (preview || room.result.n!==null)) return room.result;

  let job=room.exact || (preview && room.preview);
  if (!job) {
    const key=preview ? 'preview' : 'exact';
    const observers=new Set([changed]);
    // Each caller owns its own cancellation signal. Keep scanning only
    // while at least one observer is still interested in this revision.
    const unused=()=>{
      for (const stale of observers) if (!stale()) return false;
      return true;
    };
    job=room[key]={observers};
    job.done=ywScanDay(db,id,start,end,where,preview,unused).then(value=>{
      if (!value || unused()) return null;
      if (value.n!==null || !room.result) room.result=value;
      return room.result;
    }).finally(()=>{delete room[key]});
  } else job.observers.add(changed);
  try { return await job.done; }
  finally { job.observers.delete(changed); }
}

async function ywScanDay(db,id,start,end,where,preview,changed) {

  // 只在日期索引讀取分段位置，正文不離開 SQLite。若整段都在同一毫秒，
  // 以索引內的 rowid 接續，直到讀完該時間為止，不重掃前幾頁。
  const span=`FROM messages m WHERE m.conversation_id=? AND m.sender='user' AND m.deleted_at IS NULL`;
  let low=Math.max(0,start), after=start<=0, pos=null, at=null, n=0, slice=performance.now();
  for (;;) {
    const bound=after ? 'm.created_at>?' : 'm.created_at>=?';
    const page=pos===null ? bound+' AND m.created_at<?' : 'm.created_at=? AND m.rowid>=?';
    const edge=db.get(`SELECT m.created_at t,CAST(m.rowid AS TEXT) p ${span} AND ${page}
      ORDER BY m.created_at,m.rowid LIMIT 1 OFFSET 2048`,id,low,pos??end);
    const tied=pos!==null || edge?.t===low;
    let range=where+' AND ', bind=[id,low];
    if (tied) {
      range+='m.created_at=?';
      if (pos!==null) { range+=' AND m.rowid>=?'; bind.push(pos); }
      if (edge) { range+=' AND m.rowid<?'; bind.push(edge.p); }
    } else {
      range+=bound+' AND m.created_at<?';
      bind.push(edge?.t??end);
    }
    const row=preview
      ? db.get(`SELECT count(*) n, min(at) at FROM (SELECT m.created_at at ${range} ORDER BY m.created_at LIMIT ?)`,...bind,65-n)
      : db.get(`SELECT count(*) n, min(m.created_at) at ${range}`,...bind);
    at ??= row.at;
    n+=row.n;
    if (preview && n>64) { n=null; break; }
    if (!edge && !tied) break;
    if (edge) low=edge.t;
    pos=tied && edge ? edge.p : null;
    after=!edge;
    if (performance.now()-slice>=5) {
      await ywYieldForInput();
      if (changed()) return null;
      slice=performance.now();
    }
  }
  return {n,at};
}

// 好感面板只需要日期與今日條數。按日使用 idx_user_direct_msg 跳過較舊的訊息，
// 不載入正文，不依賴畫面已經捲到第幾頁，也不修改養成模式的 relationship。
async function ywChatAffection(e, conv, todayOnly, preview, current, scope) {
  const raw=e.db.raw, revision=raw.watchRoom(conv.id);
  const changed=()=>!current() || raw.watchRoom(conv.id)!==revision;
  const now = e.now(), start = new Date(now), end = new Date(now);
  start.setHours(0, 0, 0, 0);
  end.setHours(24, 0, 0, 0);
  const where = `FROM messages m LEFT JOIN turns t ON t.id=m.turn_id
    WHERE m.conversation_id=? AND m.sender='user' AND m.deleted_at IS NULL
      AND m.kind IN ('text','voice','image','sticker')
      AND (m.turn_id IS NULL OR m.variant=t.active_variant) AND (m.meta='{}' OR (json_valid(m.meta)
      AND NOT EXISTS (SELECT 1 FROM json_each(m.meta) f WHERE f.key IN
        ('branchCopy','rejected','recalled','manual','imported','flowCommand','error','visit') AND f.value IS NOT NULL AND f.value!=0)))`;
  const today=await ywChatDayCount(e.db,conv.id,+start,+end,where,preview,revision,changed,scope);
  if (!today || changed()) return null;
  const days=today.at ? [today.at] : [];
  // 已有的等級上限為五級，每級 100 點。按本地日曆翻日，夏令時間也適用。
  // 每批只解析一次 SQL。最後一段找出更早的首個有效日期，跳過空白月份。
  const cursor = new Date(start), batch = 32;
  let slice=performance.now();
  while (!todayOnly && days.length<500) {
    const ranges=[];
    for (let n=0; n<batch; n++) {
      const endAt=+cursor;
      cursor.setDate(cursor.getDate()-1);
      cursor.setHours(0,0,0,0);
      ranges.push([+cursor,endAt]);
    }
    ranges.push([0,+cursor]);
    const rows=e.db.all(`SELECT (SELECT m.created_at ${where}
        AND m.created_at>0 AND m.created_at>=json_extract(r.value,'$[0]') AND m.created_at<json_extract(r.value,'$[1]')
        ORDER BY m.created_at DESC LIMIT 1) AS at FROM json_each(?) r ORDER BY r.key`,conv.id,JSON.stringify(ranges));
    for (const row of rows) if (row.at && days.length<500) days.push(row.at);
    const older=rows.at(-1)?.at;
    if (!(older && older<+cursor)) break;
    cursor.setTime(older);
    cursor.setHours(0,0,0,0);
    if (performance.now()-slice>6) {
      await ywYieldForInput();
      if (changed()) return null;
      slice=performance.now();
    }
  }
  const done=e.now().getTime();
  if (done<+start || done>=+end) return null;
  return {characterId:conv.members[0],conversationId:conv.id,day:Ye(now),today:today.n,days,untilMidnight:+end-done};
}

function ywChatDays(e, convId, tz) {
  const off = Math.max(-840, Math.min(840, Number(tz) || 0)) * 6e4;   // tz＝Date#getTimezoneOffset()（分鐘）
  return e.db.all(`SELECT CAST((m.created_at - ?) / 86400000 AS INTEGER) d, COUNT(*) n, SUM(CASE WHEN m.sender = 'user' THEN 1 ELSE 0 END) mine, MIN(m.created_at) first, m.id fid
     FROM messages m LEFT JOIN turns t ON t.id = m.turn_id
     WHERE m.conversation_id = ? AND m.deleted_at IS NULL AND (m.turn_id IS NULL OR m.variant = t.active_variant) AND m.kind IN ${ywTalkKinds}
     GROUP BY d ORDER BY d`, off, convId).map((r) => ({ day: new Date(Number(r.d) * 864e5).toISOString().slice(0, 10), n: Number(r.n) || 0, mine: Number(r.mine) || 0, first: Number(r.first) || 0, id: r.fid }));
}

function ywMemoLabel(x, pref) {
  const safe = (v) => typeof v == "string" && (!pref || ywMemoSafeText(v, pref)) ? v : "";
  const { title, keys } = ywMemExtra({ title: safe(x?.title), keys: ywMemTags(x?.keys ?? x?.tags).filter(safe) });
  return { ...title ? { title } : {}, ...keys.length ? { keys } : {} };
}

function ywMemoClean(list, pref) {
  return (Array.isArray(list) ? list : []).map((x) => ({ content: String(x && x.content || "").replace(/\s+/g, " ").trim().slice(0, 300), kind: ywMemoKinds.includes(x && x.kind) ? x.kind : "event", importance: Math.max(1, Math.min(5, Math.round(Number(x && x.importance)) || 3)), ...ywMemoLabel(x, pref) })).filter((x) => x.content).slice(0, 5);
}

function ywMemoDigest(data) {
  return Lo.createHash("sha256").update(JSON.stringify(data)).digest("hex");
}

function ywMemoStale() {
  return {status:409,code:"MEMORY_STALE",error:"訊息、帳號或記憶設定已變動，請重新選取訊息產生草稿。"};
}

// 補轉只接受使用者傳出的原聲。讀取錄音、送辨識及回寫逐字稿前，
// 都要核對這一則訊息，不能將舊錄音的結果套到已更換的來源。
function ywVoiceSource(e, id, room, actor, audio) {
  if(!ywBurstCurrent(e))return null;
  const row=e.db.get(`SELECT m.* FROM messages m WHERE m.id=? AND m.deleted_at IS NULL
    AND m.kind='voice' AND m.sender='user' AND (m.turn_id IS NULL OR EXISTS
      (SELECT 1 FROM turns t WHERE t.id=m.turn_id AND t.conversation_id=m.conversation_id AND t.active_variant=m.variant))`,id);
  if(!row || (room!==undefined && row.conversation_id!==room))return null;
  const m=ea(row), url=m.meta?.audio?.url;
  if(!m.meta?.noText || m.meta.recalled || m.meta.rejected || m.meta.hidden ||
      typeof url!=="string" || !ywVaRe.test(url) || (audio!==undefined && url!==audio))return null;
  return ywVoiceMember(e,Xn(e.db,m.conversationId,"route"),actor) ? m : null;
}

function ywMemoRange(e, room, {from,to,skip}) {
  const at=ywMemoRoom(e,room), {db}=e;
  if(at.why)return {status:409,code:"MEMSUM_"+at.why.toUpperCase(),error:ywMemoWhy[at.why]};
  if(![from,to].every(Number.isFinite)||from<0||to<=from)return {status:400,error:"時間範圍不對"};
  const {cid,ch,pref,seal}=at, low=Math.max(seal,from-1);
  // 整理過的在資料庫裡就跳過、另外數，不佔這次要看的 6000 則（不然聊得多的人永遠輪不到後面）
  const used=`EXISTS (SELECT 1 FROM memory_inputs mi JOIN memories m ON m.id=mi.memory_id WHERE mi.message_id=src.id AND m.character_id=?)`;
  const scope=`FROM messages src LEFT JOIN turns t ON t.id=src.turn_id
    WHERE src.conversation_id=? AND src.created_at>? AND src.created_at<? AND ${ywMemoSql(db)}`;
  const args=[room,low,to,cid,cid,cid];
  const rows=db.all(`SELECT src.* ${scope} ${skip?`AND NOT ${used}`:""} ORDER BY src.created_at,src.id LIMIT 6000`,...args,...(skip?[cid]:[]));
  const done=skip?db.get(`SELECT count(*) n ${scope} AND ${used}`,...args,cid).n:0;
  const all=[]; let held=0;
  for(const row of rows){
    const m=ea(row);
    ywMemoLine(m,pref) ? all.push([m.id,m.createdAt]) : held++;
  }
  const model=e.llm.get({characterId:cid});
  return {ok:true,character:{id:cid,name:ch.name},items:all.slice(0,ywMemoRangeMax),count:all.length,over:rows.length>=6000,max:ywMemoRangeMax,size:60,
    done,held,sealed:seal>from,ai:!!model&&model.name!=="mock"};
}

function ywMemoSelection(e, room, ids) {
  if(!Array.isArray(ids) || !ids.length || ids.length>60 ||
    ids.some(id=>typeof id!=="string" || !id || id.length>200))return null;
  const {db}=e;
  // 貼圖和通話紀錄本來就不寫進記憶：選到就略過，不要讓整批退回（TA 會自己附貼圖）
  const aside=new Set(db.all("SELECT id FROM messages WHERE id IN (SELECT value FROM json_each(?)) AND conversation_id=? AND (kind IN ('sticker','call') OR kind='action' AND json_valid(meta) AND json_extract(meta,'$.action.type') IN ('memfile','clip'))",JSON.stringify(ids),room).map(r=>r.id));
  const selected=[...new Set(ids)].filter(id=>!aside.has(id));
  if(!selected.length)return null;
  const scope=ywMemoRoom(e,room);
  if(scope.why)return null;
  const {cid,ch,pref,seal}=scope;
  const rows=db.all(`SELECT src.* FROM json_each(?) ids CROSS JOIN messages src ON src.id=ids.value
    LEFT JOIN turns t ON t.id=src.turn_id
    WHERE src.conversation_id=? AND src.created_at>? AND ${ywMemoSql(db)}
    ORDER BY src.created_at,src.id`,JSON.stringify(selected),room,seal,cid,cid,cid).map(ea);
  // Never send a partial selection. Dropping just one private line could
  // still let a previously generated paragraph through on a second call.
  if(rows.length!==selected.length)return null;
  const inputs=[], lines=[];
  for(const m of rows){
    const line=ywMemoLine(m,pref);
    if(!line)return null;
    inputs.push([m.id,m.createdAt,line.edited]);
    lines.push(line.text);
  }
  const me=ot(db), nick=me.nickname||me.name;
  const name=ywMemoDisplayName(nick,pref,"對方"), role=ywMemoDisplayName(ch.name,pref,"角色");
  const stamp=ywMemoDigest([room,cid,ch.name,nick,name,role,pref,seal,inputs,lines,
    rows.map(m=>[m.sender,m.kind,m.turnId,m.variant,ywQText(m)])]);
  return {cid,ch,pref,rows,inputs,lines,stamp,name,role};
}

// 草稿的領取券：只留核對用的資料，不留草稿內容
function ywMemoTicket(e, {room,cid,stamp,owner,epoch}) {
  let tickets=ywMemoDrafts.get(e.db);
  if(!tickets)ywMemoDrafts.set(e.db,tickets=new Map());
  const now=Date.now();
  for(const [id,r] of tickets)if(!r.batch?.writing && (now>=r.until||!r.valid()))tickets.delete(id);
  if(tickets.size>=64){
    const oldest=[...tickets].find(([,r])=>!r.batch?.writing);
    if(!oldest)return null;
    tickets.delete(oldest[0]);
  }
  const draftId=Lo.randomBytes(16).toString("hex");
  tickets.set(draftId,{owner,epoch,room,cid,stamp,until:now+30*60*1000,valid:ywRecallGuard(e.db,cid)});
  return draftId;
}

// 記憶總結續做：你看過的草稿還在，訊息也都沒變，就換一張新的領取券，不必再用一次模型
function ywMemoResume(e, room, {ids,stamp,since}) {
  const scope=ywMemoSelection(e,room,ids), owner=ywSessionOwner();
  if(!owner||!scope||scope.stamp!==stamp||!ywMemoryReady(e,scope.cid))return ywMemoStale();
  // 上次按了儲存、還沒收到結果就關掉：已經寫進去的不再寫一次
  const saved=e.db.get(`SELECT count(DISTINCT mi.message_id) n FROM memory_inputs mi JOIN memories m ON m.id=mi.memory_id
    WHERE m.character_id=? AND m.created_at>=? AND mi.message_id IN (SELECT value FROM json_each(?))`,
    scope.cid,Number(since)||Infinity,JSON.stringify(scope.inputs.map(x=>x[0]))).n;
  if(saved===scope.inputs.length)return {ok:true,already:true};
  const draftId=ywMemoTicket(e,{room,cid:scope.cid,stamp,owner,epoch:readFileEpoch()});
  return draftId?{ok:true,draftId}:{status:429,error:"正在儲存其他草稿，請稍後再試。"};
}

async function ywMemoDraft(e, room, ids, signal, strict=false) {
  const scope=ywMemoSelection(e,room,ids);
  if(!scope)return {status:400,error:"請選取 1 到 60 則目前可納入長期記憶的訊息。"};
  const {cid,ch,rows,stamp}=scope, owner=ywSessionOwner(), epoch=readFileEpoch();
  if(!owner||signal?.aborted||!ywMemoryReady(e,cid))return ywMemoStale();
  const ctrl=new AbortController(), reader=ywMemoryReader(e,cid,ctrl);
  const cancel=()=>ctrl.abort();
  signal?.addEventListener("abort",cancel,{once:true});
  try {
    const {name,role}=scope;
    const lines=rows.map((m,k)=>`${m.sender==="user"?name:role}：${scope.lines[k]}`);
    const model=e.llm.get({characterId:cid});
    if(!reader.current())return ywMemoStale();
    let draft=[], replied=false, failed="";
    if(model&&model.name!=="mock")try {
      const reply=await model.stream({purpose:"task",maxTokens:800,system:ywMemoSys,signal:reader.signal,
        messages:[{role:"user",content:`角色：${role}\n對方的稱呼：${name}\n今天：${Ye(e.now())}\n\n挑出來的訊息：\n${lines.join("\n")}`}],
        mock:{kind:"extract"}});
      const result=ms(String(reply||""))?.memories;
      if(Array.isArray(result)){
        replied=true;
        const checked=result.slice(0,5).map(it=>({...it,content:typeof it?.content==="string"
          ? ywMemoSafeText(it.content,scope.pref) : null}));
        draft=ywMemoClean(checked,scope.pref).slice(0,3);
      }
    }catch(x){
      // The local quotation fallback is also subject to the recheck below.
      // 額度用完、金鑰不對、沒網路：用聊天室錯誤卡同一套說法，原始錯誤先遮掉金鑰再給
      const E=globalThis.YWErr, raw=String(x?.message||"");
      failed=E?.say?.(x)||(E?.scrub?E.scrub(raw):"").trim().slice(0,120);
    }
    if(!reader.current()||ywMemoSelection(e,room,ids)?.stamp!==stamp)return ywMemoStale();
    const ai=draft.length>0;
    // 記憶總結不拿原句湊數：沒有值得記的就說沒有，模型沒回好就說沒有成功
    if(strict&&!ai)return replied ? {ok:true,ai:true,empty:true,count:rows.length,draft:[],stamp} :
      {status:502,code:"MEMSUM_MODEL",error:!model||model.name==="mock" ? "還沒有接上 AI 模型，沒辦法整理" :
        "這一批沒有整理成功，可以再試一次"+(failed?"："+failed:"")};
    if(!ai)draft=[{content:`${Ye(new Date(rows[0].createdAt))} 聊到：${lines.join("／")}`.slice(0,300),kind:"event",importance:3}];
    const draftId=ywMemoTicket(e,{room,cid,stamp,owner,epoch});
    if(!draftId)return {status:429,error:"正在儲存其他草稿，請稍後再試。"};
    return {ok:true,draftId,ai,character:{id:cid,name:ch.name},count:rows.length,draft,...(strict?{stamp}:{})};
  } finally {
    signal?.removeEventListener("abort",cancel);
    reader.close();
  }
}

async function ywMemoSave(e, room, b, signal) {
  const {db}=e, raw=db.raw, ticket=ywMemoDrafts.get(db)?.get(b.draftId);
  const current=()=>ticket && ticket.room===room && !signal?.aborted && ticket.until>Date.now() &&
    ticket.owner===ywSessionOwner() && ticket.epoch===readFileEpoch() && ticket.valid() &&
    ywMemoryReady(e,ticket.cid) && ywMemoDrafts.get(e.db)?.get(b.draftId)===ticket;
  if(!current())return ywMemoStale();
  const scope=ywMemoSelection(e,room,b.ids);
  if(!scope||scope.stamp!==ticket.stamp)return ywMemoStale();
  if(!readStore()||!canSave()||!raw.key||raw.inTx)return {status:507,code:"MEMORY_SAVE",error:"本機存檔尚未就緒，請稍後重試。"};
  if(!Array.isArray(b.items)||!b.items.length||b.items.length>5||
    b.items.some(it=>typeof it?.content!=="string"||!it.content.trim()||it.content.length>300))
    return {status:400,error:"請檢查記憶內容和長度。"};
  const {cid,ch,inputs,lines,pref}=scope, items=ywMemoClean(b.items,pref), digest=ywMemoDigest(items);
  if(ticket.batch && ticket.batch.digest!==digest)return ywMemoStale();
  if(!ticket.batch) {
    const refs=JSON.stringify(inputs), ids=[], refused=[];
    // 一次選了超過 60 則時分成好幾批草稿：存下其中一批會改到記憶版本，同一輪其他還有效的草稿跟著換新，不用重新整理
    const mates=[...ywMemoDrafts.get(db)?.values()??[]].filter(r=>r!==ticket&&r.cid===cid&&r.owner===ticket.owner&&!r.batch&&r.valid());
    try {
      db.tx(()=>{
        for(const [idx,item] of items.entries()){
          const content=ywMemoSafeText(item.content,pref);
          if(!content || (!pref.prefs&&item.kind==="preference")){
            refused.push(idx);
            continue;
          }
          const m=$s(e,cid,{...item,content,source:"user",sourceMessageId:inputs[0][0],sourceQuote:lines[0].slice(0,80)});
          if(!m?.id||m.id==="mem_off")throw Error("missing memory");
          db.run(`INSERT INTO memory_inputs(memory_id,message_id,conversation_id,sent_at,edited_at)
            SELECT ?,json_extract(value,'$[0]'),?,json_extract(value,'$[1]'),json_extract(value,'$[2]')
            FROM json_each(?)`,m.id,room,refs);
          if(db.get("SELECT changes() AS n").n!==inputs.length)throw Error("incomplete source list");
          ids.push(m.id);
        }
      });
    }catch{
      return {status:500,code:"MEMORY_WRITE",error:"記憶和來源未能一起儲存，請重試。"};
    }
    if(!ids.length)return {ok:true,saved:[],refused,character:ch.name};
    // Publish the receipt synchronously before yielding to any other save.
    // Retries can now flush the same SQLite transaction without inserting.
    ticket.batch={digest,ids,refused,stored:false,writing:null};
    ywMemoryChanged(e,cid);
    ticket.valid=ywRecallGuard(db,cid);
    for(const r of mates)r.valid=ywRecallGuard(db,cid);
  }
  const batch=ticket.batch;
  if(!batch.stored){
    if(!batch.writing)batch.writing=raw.flush().then(()=>batch.stored=true,()=>false).finally(()=>{batch.writing=null;});
    const stored=await batch.writing;
    if(!current()||ywMemoSelection(e,room,b.ids)?.stamp!==ticket.stamp)return ywMemoStale();
    if(!stored)return {status:507,code:"MEMORY_SAVE",error:"本機尚未存妥。請保持頁面開啟，釋放儲存空間後再按一次記下來。"};
  }
  const saved=db.all(`SELECT m.* FROM json_each(?) ids CROSS JOIN memories m ON m.id=ids.value
    WHERE m.character_id=? AND m.retracted_at IS NULL AND m.superseded_by IS NULL ORDER BY ids.key`,
    JSON.stringify(batch.ids),cid).map(ec);
  if(saved.length!==batch.ids.length)return ywMemoStale();
  return {ok:true,saved,refused:batch.refused,character:ch.name};
}

function ywQuietOn(e, convId) {
  const r = e.db.get("SELECT settings FROM conversations WHERE id = ?", convId);
  return !!r && typeof r.settings == "string" && r.settings.includes('"quiet":true');
}

async function ywToolHistory(e,c) {
  c.header("Cache-Control","private, no-store");
  const current=ywRoleRequest(e,c.req.raw), id=c.req.param("id"), actor=c.req.query("actor");
  const changed=()=>c.json({error:"這段對話已變動，請重新開啟"},409);
  if (!current() || window.YWPhoneAgent?.locked) return changed();
  const reader=ywPrivateReader(e,id,actor);
  if (!reader) return c.json({error:"找不到所選角色的私人對話"},404);
  const q=Array.from(String(c.req.query("q")||"").trim()).slice(0,80).join("");
  let rows;
  if (q) {
    const revision=e.db.raw.watchRoom(id);
    const req={raw:c.req.raw,query:key=>key==="q"?q:key==="visibleOnly"?"1":undefined};
    rows=await ywSearchMessages(e,id,req,reader);
    if (!current() || window.YWPhoneAgent?.locked || !rows || revision!==e.db.raw.watchRoom(id) ||
        ywPrivateReader(e,id,actor)?.seal!==reader.seal)return changed();
  } else {
    rows=ywRecentForReader(e,reader,100);
  }
  // A private annotation that matched the index should not cause even a
  // snippet of its surrounding message to be returned.
  const needle=q&&ywSearchFold(q);
  return c.json({rows:rows.map(ywExcerptText).filter(row=>row.text&&(!needle||ywSearchFold(row.text).includes(needle)))});
}

function FUA(e, A) {
  const t = e.db.get("SELECT id FROM quotes WHERE message_id = ?", A);
  if (t) return e.db.run("DELETE FROM quotes WHERE id = ?", t.id), { saved: false, quote: null };
  const i = e.db.get("SELECT * FROM messages WHERE id = ? AND deleted_at IS NULL", A);
  if (!i) return null;
  const n = ea(i);
  if (n.kind !== "text" && n.kind !== "voice" || n.meta.recalled || !n.content.trim()) return null;
  const s = Ze("q_"), a = [...n.content + (n.meta.sub ? `（${n.meta.sub}）` : "")].slice(0, e.data.tuning.keepsakes.quoteMaxChars).join("");
  return e.db.run("INSERT INTO quotes (id, message_id, conversation_id, text, author, author_name, said_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", s, n.id, n.conversationId, a, n.sender, osA(e, n.sender), n.createdAt, e.now().getTime()), { saved: true, quote: rsA(e.db.get("SELECT * FROM quotes WHERE id = ?", s)) };
}

function GUA(e, A) {
  return e.db.all("SELECT message_id FROM quotes WHERE conversation_id = ?", A).map((t) => t.message_id);
}

// A deferred module and the local JSON body can resolve at different
// times. Recheck the account, writer, save and signal after both waits,
// immediately before allowing any edit or import to start.
function withBody(handle, optional=false) {
  return async c=>{
    const request=c.req.raw, current=ywRoleRequest(A,request);
    const stop=()=>request.signal?.aborted
      ? c.json({error:"已取消這次操作。"},499)
      : c.json({error:"使用中的帳號或存檔已變更，請重新開啟對話。"},409);
    if (!current()) return stop();
    let payload={};
    if (!optional || request.body!=null) {
      try { payload=await c.req.json(); } catch { payload=null; }
      if (!current()) return stop();
      if (!payload || typeof payload!=="object" || Array.isArray(payload))
        return c.json({error:"無法讀取送出的內容，請檢查後重試。"},400);
    }
    return handle(c,payload);
  };
}

  return {
    post_messages_id_subtitle: async (c) => {
    const E = await ywNL.retry(A, c.req.param("id"));
    return c.json(E, E.error ? 404 : 200);
  },
    get_conversations_id_excerpts: c=>ywToolHistory(A,c),
    post_conversations_id_branches: async c => {
    const current=ywRoleRequest(A,c.req.raw);
    const {messageId,title,inboxRow}=await c.req.json();
    c.header("Cache-Control","private, no-store");
    if (!current() || globalThis.YWIdn?.isCurrent?.()===false || window.YWPhoneAgent?.locked)
      return c.json({error:"請重新確認目前的帳號和對話"},409);
    const source=Xn(A.db,c.req.param("id"),'route');
    const name=typeof title==="string"?title.trim():"";
    if(source?.type!=="direct"||!name||name.length>48||typeof messageId!=="string")
      return c.json({error:"請選擇私聊訊息並輸入 1 至 48 字的分支名稱"},400);
    try {
      const rows=ywBranchRows(A.db,source,messageId,'copy');
      if(!rows)return c.json({error:"找不到可用的分支起點"},404);
      const id=ywSaveBranch(A,source,rows,messageId,name);
      // The copy has committed. A preview failure must never look like
      // a failed write. Older callers still receive just the receipt.
      const receipt={id,count:rows.ids.length};
      if (inboxRow===true && current() && globalThis.YWIdn?.isCurrent?.()!==false && !window.YWPhoneAgent?.locked) {
        try { receipt.inboxRow=oJ(A.db,{id},null,true); }
        catch { /* The reader can refresh the inbox without copying again. */ }
      }
      return c.json(receipt);
    } catch {
      return c.json({error:"無法完整儲存分支，請重試。"},500);
    }
  },
    post_conversations_id_channels: withBody((c,payload) => {
    const body=payload;
    return ywRoomReply(c,()=>{
      const id=A.db.tx(()=>ywNewChannel(A,Xn(A.db,c.req.param("id")),body?.title,body?.memory));
      A.bus.publish({type:"refresh",scope:"conversations"});
      return Xn(A.db,id);
    });
  }),
    get_conversations_id_channel: c => {
    const stats=ywChannelStats(A,c.req.param("id"));
    return stats?c.json(stats):c.json({error:"找不到這條頻道"},404);
  },
    get_conversations_id_removal: c=>ywRoomReply(c,()=>ywPrepareRemoval(A,c)),
    post_conversations_id_move: withBody((c,payload) => {
    const body=payload;
    return ywRoomReply(c,()=>ywMoveMessages(A,c.req.param("id"),body));
  }),
    post_messages_id_unmove: c => ywRoomReply(c,()=>ywUndoMove(A,c.req.param("id"))),
    get_conversations_id_quotes: (c) => c.json(GUA(A, c.req.param("id"))),
    post_messages_id_quote: (c) => {
    const E = FUA(A, c.req.param("id"));
    return E ? c.json(E) : c.json({ error: "這則訊息不能收進摘句本" }, 400);
  },
    post_conversations_id_history: withBody((c,payload) => {
    // 把別的 App（DeepSeek 等）匯出的聊天記錄放進這段對話：記錄 → 分隔線 → 原本的開場白（建角色時自動發的那幾則挪到最後）
    const E = payload;
    const cid = c.req.param("id"), cv = Xn(A.db, cid);
    if (!cv) return c.json({ error: "找不到這段對話" }, 404);
    const ch = cv.members[0];
    if (cv.type !== "direct" || cv.members.length !== 1 || !ch) return c.json({ error: "僅可匯入新角色的私聊" }, 400);
    const old = A.db.all("SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at", cid);
    if (old.length > 8 || old.some(m => m.sender === "user" || m.deleted_at != null || st(m.meta, {}).imported))
      return c.json({ error: "只能匯入尚未聊過的新對話" }, 400);
    if (ywBlkMsg(A, { conversationId: cid, sender: ch })) return c.json({ error: "無法匯入已封鎖角色的對話" }, 400);
    let list, skipped, redacted, truncated, note = "";
    try {
      ({ list, skipped, redacted, truncated } = ywHistoryPlan(Array.isArray(E?.messages) ? E.messages : []));
      const checked = ywPM().secrets(String(E?.note || "").trim());
      if (!checked.hard) note = checked.clean.slice(0, 80);
    } catch {
      return c.json({ error: "無法檢查聊天內容，未匯入" }, 503);
    }
    if (!list.length) return c.json({ error: "沒有可匯入的訊息，請檢查空白或敏感內容" }, 400);
    const now = A.now().getTime(), src = ["paste", "deepseek"].includes(E.source) ? E.source : "import";
    const divider = Math.min(now, old[0]?.created_at ?? now) - 1;
    const real = list.every((m, k) => Number.isSafeInteger(m.at) && m.at > 0 && m.at < divider - list.length && (!k || m.at >= list[k - 1].at));
    const quiet = ywQuietOn(A, cid), added = [];
    try {
      A.db.tx(() => {
        let last = 0;
        function insert(sender, kind, text, time) {
          const id = Ze("m_"), meta = { imported: true, source: src };
          if (quiet && kind === "text") Object.assign(meta, { noMem: now, quiet: true });
          A.db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,?,?,?,?,?)",
            id, cid, sender, kind, text, JSON.stringify(meta), time);
          added.push(ea(A.db.get("SELECT * FROM messages WHERE id = ?", id)));
        }
        list.forEach((m, k) => {
          last = real ? Math.max(m.at, last + 1) : divider - (list.length - k) * 60000;
          insert(m.from === "user" ? "user" : ch, "text", m.text, last);
        });
        insert("system", "system", note || "— 以上是匯入的聊天記錄，接下來的對話由 AI 延續 —", divider);
        A.db.run("UPDATE conversations SET last_message_at = ?, last_read_at = ? WHERE id = ?", old.at(-1)?.created_at ?? divider, now, cid);
      });
    } catch {
      return c.json({ error: "聊天匯入失敗，原對話已保留" }, 500);
    }
    for (const message of added) A.bus.publish({ type: "message", message });
    return c.json({ ok: true, count: list.length, skipped, redacted, truncated });
  }),
    post_messages_id_choice: withBody(async (c,payload) => {
    // 選項卡：你選好了 → 卡片標成已回答，你的選擇當成一則訊息傳給 TA
    const E = payload, d = A.db.get("SELECT * FROM messages WHERE id = ? AND deleted_at IS NULL", c.req.param("id"));
    if (!d) return c.json({ error: "找不到這張選項卡" }, 404);
    const f = ea(d), ac = f.meta && f.meta.action;
    if (f.kind !== "action" || !ac || ac.type !== "choice") return c.json({ error: "這則不是選項卡" }, 400);
    if (ac.st === "done") return c.json({ error: "這題已經回答過了" }, 409);
    const opts = Array.isArray(ac.opts) ? ac.opts : [], pk = [...new Set((Array.isArray(E.pick) ? E.pick : []).map((x) => Math.floor(Number(x))).filter((x) => x >= 0 && x < opts.length))].sort((a, b) => a - b), other = typeof E.other == "string" ? E.other.replace(/\s+/g, " ").trim().slice(0, 60) : "";
    if (!pk.length && !other) return c.json({ error: "還沒有選" }, 400);
    if (!ac.multi && pk.length > 1) return c.json({ error: "這題只能選一個" }, 400);
    const picks = [...pk.map((x) => opts[x]), ...other ? [other] : []], card = pa(A, f.id, f.content, { ...f.meta, action: { ...ac, st: "done", picked: pk, other: other || void 0, at: A.now().getTime() } });
    const msg = await nnA(A, f.conversationId, `「${ac.q}」我選：${picks.join("、")}`);
    return c.json({ card, message: msg });
  }),
    post_conversations_id_clear: async (c) => c.json({ summarized: await jx(A, c.req.param("id")) }),
    post_conversations_id_wipe: c=>ywRoomReply(c,()=>ywConfirmRemoval(A,c,false)),
    get_conversations_id_variants: (c) => c.json(A.db.all("SELECT id, active_variant, variant_count FROM turns WHERE conversation_id = ? AND variant_count > 1", c.req.param("id")).map((r) => ({ turnId: r.id, active: r.active_variant, count: r.variant_count }))),
    post_messages_id_rollback: (c) => c.json({ removed: onA(A, c.req.param("id")) }),
    put_messages_id: withBody((c,payload) => {
    const E = payload, d = A.db.get("SELECT * FROM messages WHERE id = ? AND deleted_at IS NULL", c.req.param("id"));
    if (!d) return c.json({ error: "找不到這則訊息" }, 404);
    // 帶著文件的訊息：改的是文件下面那句話，檔案照舊
    const ywFx = Array.isArray(d && st(d.meta, {}).files), ywSaid = String(E.text ?? "").trim().slice(0, 4e3), f = ea(d), m = ywFx && typeof E.text == "string" ? ywFdContent(f.meta.files, ywSaid) : ywSaid;
    if (f.sender !== "user" || f.kind !== "text" || f.meta.recalled) return c.json({ error: "只能編輯自己傳的文字訊息" }, 400);
    if (!m) return c.json({ error: "內容不能是空的" }, 400);
    const ywEm = m === f.content ? { ...f.meta } : { ...f.meta, edited: A.now().getTime(), original: f.meta.original ?? (ywFx ? f.meta.caption || "（只有檔案）" : f.content), ...ywFx ? { caption: ywSaid } : {} };
    if (typeof E.whisper == "string") {   // 悄悄話一起改：清空就拿掉
      const ywW = ywWhOf(E.whisper);
      ywW ? ywEm.whisper = { ...f.meta.whisper || {}, t: ywW } : delete ywEm.whisper;
    }
    if(m!==f.content){
      const source=Xn(A.db,d.conversation_id,'route');
      // A branch can only exist if at least one message sorts after
      // the pivot. Check the end of the conversation index first. Keep
      // the full visibility test for ties, exclusions and older edits.
      if(source?.type==="direct" && A.db.get(`SELECT id=? AS final FROM messages
          WHERE conversation_id=? ORDER BY created_at DESC,rowid DESC LIMIT 1`,f.id,source.id)?.final!==1){
        const rows=ywBranchRows(A.db,source,f.id,'undo');
        if(rows){
          try {
            const result=A.db.tx(()=>{
              const name="編輯前 · "+A.now().toLocaleString("zh-TW");
              const branchId=ywSaveBranch(A,source,rows,f.id,name);
              return {...pa(A,f.id,m,ywEm),branchId};
            });
            ywSourceChanged(A,source,f.id);
            return c.json(result);
          } catch {
            return c.json({error:"無法儲存編輯與分支，請重試。"},500);
          }
        }
      }
    }
    const edited=pa(A, f.id, m, ywEm);
    if (m!==f.content || typeof E.whisper==="string") ywSourceChanged(A,f.conversationId,f.id);
    return c.json(edited);
  }),
    post_messages_id_recall: async (c) => {
    const d = A.db.get("SELECT * FROM messages WHERE id = ? AND deleted_at IS NULL", c.req.param("id"));
    if (!d) return c.json({ error: "找不到這則訊息" }, 404);
    const f = ea(d);
    if (f.sender !== "user") return c.json({ error: "只能撤回自己傳的訊息" }, 400);
    if (A.now().getTime() - f.createdAt > 12e4) return c.json({ error: "超過 2 分鐘就不能撤回了" }, 400);
    const ywR = pa(A, f.id, f.content, { ...f.meta, recalled: true, recalledBy: "user" });
    ywSourceChanged(A,f.conversationId,f.id);
    return ywQuoteGone(A, f.id, "recalled"), c.json(ywR);
  },
    get_messages_id: (c) => {
    // 單獨讀一則（點引用框跳回原文、訊息詳情）：撤回的不給原文，刪除的只說刪了
    const d = A.db.get("SELECT * FROM messages WHERE id = ?", c.req.param("id"));
    if (!d) return c.json({ error: "找不到這則訊息" }, 404);
    const f = ea(d);
    if (d.deleted_at != null) return c.json({ id: f.id, conversationId: f.conversationId, gone: "deleted", createdAt: f.createdAt, sender: f.sender });
    if (f.meta.recalled) return c.json({ id: f.id, conversationId: f.conversationId, gone: "recalled", createdAt: f.createdAt, sender: f.sender });
    const tv = f.turnId ? A.db.get("SELECT active_variant, variant_count FROM turns WHERE id = ?", f.turnId) : null;
    return c.json({ ...f, text: ywQText(f), variants: tv ? { active: tv.active_variant, count: tv.variant_count, mine: f.variant } : null });
  },
    post_messages_id_flag: withBody((c,payload) => {
    // 不納入記憶：之後整理記憶、向量記憶、角色主動引用都跳過這則（聊天畫面照樣顯示）
    const E = payload, d = A.db.get("SELECT * FROM messages WHERE id = ? AND deleted_at IS NULL", c.req.param("id"));
    if (!d) return c.json({ error: "找不到這則訊息" }, 404);
    const f = ea(d), meta = { ...f.meta };
    if (typeof E.noMem == "boolean") E.noMem ? meta.noMem = A.now().getTime() : delete meta.noMem;
    if (E.memId === null) delete meta.memId;
    if (typeof E.whKeep == "boolean" && meta.whisper && typeof meta.whisper == "object") meta.whisper = E.whKeep ? { ...meta.whisper, keep: true } : { t: meta.whisper.t };   // 悄悄話「留住」：之後的對話、想起記憶都看得到
    const updated = pa(A, f.id, f.content, meta);
    if (typeof E.noMem === "boolean" && !!f.meta.noMem !== !!meta.noMem) {
      ywSourceChanged(A,f.conversationId,f.id);
    }
    return c.json(updated);
  }),
    post_conversations_id_memorize: withBody(async (c,payload) => {
    // 多選生成記憶。只有這份存檔裡仍有效的草稿能以原來的選取確認一次。
    const E=payload, room=c.req.param("id"), signal=c.req.raw.signal;
    const d=E.save ? await ywMemoSave(A,room,E,signal) : E.resume ? ywMemoResume(A,room,E) : await ywMemoDraft(A,room,E.ids,signal,E.strict===true);
    return d.error ? c.json({error:d.error,code:d.code},d.status) : c.json(d);
  }),
    get_conversations_id_memo_range: (c) => {
    // 記憶總結：先算這段時間有幾則可以整理、要用幾次模型，不會送出任何內容
    const d=ywMemoRange(A,c.req.param("id"),{from:Number(c.req.query("from")),to:Number(c.req.query("to")),skip:c.req.query("skip")!=="0"});
    return d.error ? c.json({error:d.error,code:d.code},d.status) : c.json(d);
  },
    post_messages_id_seal: withBody((c,payload) => {
    // 只封檔到這一則：這則和它以上的對話不再送給 TA（聊天畫面照樣看得到）。連同前情提要一起封走 POST /api/conversations/:id/chapters
    const E = ywSeal(A, c.req.param("id"), { mem: (payload)?.mem });
    return E ? c.json(E) : c.json({ error: "找不到這則訊息" }, 404);
  },true),
    post_conversations_id_unseal: withBody((c,payload) => {
    const E = ywUnseal(A, c.req.param("id"), { all: (payload)?.all === true });
    return E ? c.json(E) : c.json({ error: "not found" }, 404);
  },true),
    post_conversations_id_insert: withBody((c,payload) => {
    // 補記一則：{ as:"user"|角色 id, text, afterId?, at? }，不會觸發回覆
    const E = ywManualAdd(A, c.req.param("id"), payload);
    return E.error ? c.json({ error: E.error }, E.status) : c.json(E);
  }),
    post_messages_id_mem_mark: async (c) => {
    const writer=ywMemWriter(A,c,"本機存檔未就緒，記憶尚未標記。");
    if (writer.error) return writer.error;
    const body=await c.req.json().catch(()=>null);
    if (writer.stale()) return writer.conflict();
    let result;
    try { result=ywRecallMark(A,c.req.param("id"),body); }
    catch { return c.json({error:"無法更新這一輪的記憶標記，請重新核對。"},500); }
    return result.error ? c.json({error:result.error},result.status) : writer.confirm(result);
  },
    get_conversations_id_days: async (c) => {
    const id=c.req.param("id");
    const recipients=()=>A.db.get("SELECT type,members FROM conversations WHERE id=?",id);
    const row=recipients();
    if (!row) return c.json({error:"not found"},404);
    if (c.req.query("view")==="affection") {
      const members=st(row.members,[]);
      if (row.type!=="direct" || !Array.isArray(members) || members.length!==1) return c.json({error:"僅適用於私聊"},400);
      const raw=A.db.raw, signal=c.req.raw.signal, today=c.req.query("today")==="1", preview=c.req.query("preview")==="1";
      const owner=ywSessionOwner(), epoch=readFileEpoch(), store=readStore();
      const current=()=>!signal.aborted && A.db.raw===raw && epoch===readFileEpoch() && store===readStore()
        && globalThis.YWIdn?.isCurrent?.()!==false && owner===ywSessionOwner();
      const scope=JSON.stringify([owner,members[0]]);
      for (let attempt=0;attempt<2 && current();attempt++) {
        const data=await ywChatAffection(A,{id,members},today,preview,current,scope);
        if (!current()) break;
        const check=recipients();
        if (check?.type!==row.type || check.members!==row.members) break;
        if (data) return c.json(data);
      }
      return c.json({error:"紀錄已變更，請重新核對"},signal.aborted?499:409);
    }
    return c.json({days:ywChatDays(A,id,c.req.query("tz"))});
  },
    post_messages_id_remember: withBody((c,payload) => {
    // 記憶標記：把這則（或選取的一段）寫進角色的長期記憶，記下來源訊息
    const E = payload, d = A.db.get("SELECT * FROM messages WHERE id = ? AND deleted_at IS NULL", c.req.param("id"));
    if (!d) return c.json({ error: "找不到這則訊息" }, 404);
    const f = ea(d), cv = Xn(A.db, f.conversationId);
    if (f.meta.recalled || f.kind === "system" || f.kind === "tool" || f.kind === "thinking") return c.json({ error: "這則訊息不能記住" }, 400);
    const chId = cv?.type === "direct" ? cv.members[0] : f.sender !== "user" ? f.sender : null, ch = chId ? zA(A.db, chId) : null;
    if (!ch) return c.json({ error: "找不到要記住這件事的角色" }, 400);
    const full = ywQText(f).replace(/\s+/g, " ").trim(), p = typeof E.part == "string" ? E.part.replace(/\s+/g, " ").trim() : "", body = (p && full.includes(p) ? p : full).slice(0, 300);
    if (!body) return c.json({ error: "這則沒有文字可以記" }, 400);
    const u = ot(A.db), un = u.nickname || u.name || "對方", who = f.sender === "user" ? un : f.sender === ch.id ? "我" : zA(A.db, f.sender)?.name ?? "有人";
    try {
      const mem = $s(A, ch.id, { content: `${who}說過：「${body}」`, kind: "event", importance: 4, source: "user", sourceMessageId: f.id, sourceQuote: body.slice(0, 80) });
      return pa(A, f.id, f.content, { ...f.meta, memId: mem.id }), c.json({ ok: true, memory: mem, character: ch.name });
    } catch (ywE) {
      if (ywE instanceof ZE) return c.json({ error: ywE.message }, 400);
      throw ywE;
    }
  },true),
    post_messages_id_react: withBody((c,payload) => {
    const E = payload, d = typeof E.emoji == "string" && E.emoji.trim() ? E.emoji.trim() : null, f = dY(A, c.req.param("id"), "user", d);
    return f ? (d && rnA(A, f, d), c.json(f)) : c.json({ error: "not found" }, 404);
  }),
    delete_messages_id: (c) => (pY(A, c.req.param("id")), ywQuoteGone(A, c.req.param("id"), "deleted"), c.json({ ok: true })),
    post_messages_id_keep: (c) => {
    const E = E$(A, c.req.param("id"));
    return E ? c.json(E) : c.json({ error: "這則訊息不能收藏" }, 400);
  },
    post_messages_id_ooc: withBody(async (c,payload) => {
    const E = payload, d = await snA(A, c.req.param("id"), String(E.reason ?? "other"), String(E.note ?? ""));
    return d ? c.json({ ok: true, note: d }) : c.json({ error: "請選擇仍在這段對話中的角色原始回覆" }, 400);
  },true),
    get_messages_id_files: (c) => {
    // 點開檔案卡：每個檔案的全文（就是帶給 TA 的那一份）。撤回、刪除的不給
    const d = A.db.get("SELECT * FROM messages WHERE id = ? AND deleted_at IS NULL", c.req.param("id")), f = d && ea(d);
    if (!f || f.meta.recalled || !Array.isArray(f.meta.files)) return c.json({ error: "找不到這個檔案" }, 404);
    return c.json({ head: !!f.meta.fdHead, files: f.meta.files.map(({ url, head, ...x }) => { const text = ywFdRead(A, url); return { ...x, text: text ?? String(head || ""), lost: text == null }; }) });
  },
    put_messages_id_files: withBody((c,payload) => {
    // { head: true }＝之後回覆只帶檔案開頭（省額度、模型讀不下時用）；false＝恢復帶全文
    const E = payload, d = A.db.get("SELECT * FROM messages WHERE id = ? AND deleted_at IS NULL", c.req.param("id")), f = d && ea(d);
    if (!f || f.meta.recalled || !Array.isArray(f.meta.files)) return c.json({ error: "找不到這個檔案" }, 404);
    if (typeof E.head !== "boolean") return c.json({ error: "請選擇要帶多少內容" }, 400);
    const { fdHead: _h, ...m } = f.meta;
    return c.json(pa(A, f.id, f.content, E.head ? { ...m, fdHead: true } : m));
  }),
    get_messages_id_transcript: (c) => {
    c.header("Cache-Control","private, no-store");
    const m=ywVoiceSource(A,c.req.param("id"),c.req.query("conversationId"),c.req.query("characterId"));
    return m ? c.json({audio:m.meta.audio.url}) : c.json({error:"錄音已變更或無法補文字"},409);
  },
    put_messages_id_transcript: withBody((c,payload) => {
    const E=payload;
    const f=ywVoiceSource(A,c.req.param("id"),E.conversationId,E.characterId,E.audio);
    if (!f || c.req.raw.signal?.aborted) return c.json({ error: "這則語音已變更或不需要補文字" }, 409);
    const t10 = String(E.text ?? "").trim();
    if (t10.length>4000)return c.json({error:"逐字稿超過 4000 字，原聲仍然保留"},413);
    if (!t10) return c.json({ error: "沒有文字可以存" }, 400);
    const { noText: _n, ...m } = f.meta, saved = pa(A, f.id, t10, m);
    return ywSourceChanged(A, f.conversationId, f.id), c.json(saved);
  }),
  };
}
