// ANGEL.NET 社交操作。只有呼叫對應路由時才載入。所有權限與狀態由同一套核心提供。
// No database or session is captured here. Each action receives a fresh request context.
export function createActions({
  cdb, accounts, feed, ME, clubInfo, topicName, view, evtCols, CLUB_LIM, migrate, log, clubFields,
  review, changedPermission, clubCols, WORLD_ROW, current, cfg, eventWindow, isMember, DAY,
  VISIT_CAP, hasTable, allowed, EVENT_FROM, AGREED, worldRoles, WORLD_HISTORY, organizer, J, columns,
  participating, DURATIONS, MAX_EVENT, quietNow, WORLD_FROM, EVT, keyed, qa, RSVP_LABEL, whenText,
  putRsvp, decideEvents, putTie, tie, blocks, handleOf, K, blocksOf, worksOf, asOf, space, visFor,
  VIS_ALL, AS_KIND, pinned, PALETTES, ctxLines, PIN_MAX, PIN_ID, BLOCKS, restrict, counts, oneLine,
  len, SPACE_LIM, handleOk, handleTaken, splitTags, coverOf, palIdx, pinProblem, workItems, WORK_MAX,
  legacyOf, profOf, profCover, hasAvatar, PROF_FEAT, PROF_MAX, featProblem, profRaw, WORLD_LEVEL,
  worldOutcome, WORLD_GRACE, clip, canSee, bump, V1, v1Id, v1Key
}) {

  // Communities and participation in events.
  function community(D, id, q) {
    var db = cdb(D), c = db.get('SELECT * FROM an_communities WHERE id = ?', id);
    if (!c) return null;
    var acc = accounts(db), mem = db.all('SELECT account, how FROM an_members WHERE community = ?', id).filter(function (r) { return acc.has(r.account); });
    // 討論和動態、個人頁用同一個游標（more＋moreId），畫面拿去 /api/an/feed?community= 載入更早的
    var f = feed(D, { community: id, before: q && q.before, beforeId: q && q.beforeId, limit: 20 });
    if (f.error) return f;
    var ids = mem.map(function (r) { return r.account; }), ais = ids.filter(function (x) { return x !== ME; }).length, info = clubInfo(c, ids, acc);
    return Object.assign({
      id: c.id, name: c.name, topic: c.owner ? c.topic : topicName(c.topic), about: c.about, joined: ids.indexOf(ME) >= 0,
      members: mem.map(function (r) { var v = view(acc.get(r.account)); v.how = r.how; return v; }),
      posts: f.posts, more: f.more, moreId: f.moreId,
      // 角色會不會在這裡開討論串：照實說（thread 格子的條件）
      threadNote: info.archived ? '已經封存：角色不會再開新的討論串。' : ais < 2 ? '要有兩位以上的角色成員，角色才會在這裡開討論串（現在 ' + ais + ' 位）。'
        : '成員每天最多在這裡開一串討論：要醒著、沒被你封鎖或靜音；生成暫停或安靜時段時不會有。',
      // K2：這個社團的活動（開始時間、表態、改期版本）；成員、沒封存才能發起
      events: clubEvents(evtCols(db), id, D.now()), canEvent: !info.archived && ids.indexOf(ME) >= 0
    }, info, info.v1 ? { v1: v1Info(db, id) } : {}, info.mine ? { limits: CLUB_LIM, invited: mem.filter(function (r) { return r.how === 'invite'; }).map(function (r) { return r.account; }) } : {});
  }
  function join(D, id, on) {
    var db = cdb(D), c = db.get('SELECT id, owner, archived_at FROM an_communities WHERE id = ?', id);
    if (!c) return null;
    if (c.archived_at) return { error: '這個社團已經封存：恢復後才能加入或退出', status: 409 };
    if (c.owner === ME) return { error: '這是你建立的社團，你一直是成員；不想要了可以封存（資料都會留著）', status: 400 };
    if (on) { db.run("INSERT OR IGNORE INTO an_members(community, account, how, created_at) VALUES(?,?,'user',?)", id, ME, D.now()); rejoinClub(evtCols(migrate(db)), id, ME); }
    else { db.run('DELETE FROM an_members WHERE community = ? AND account = ?', id, ME); leftClub(evtCols(migrate(db)), id, ME); }   // K2：退社就取消這個社團的活動提醒
    log(D, ME, on ? 'join' : 'leave', id, '');
    return { joined: !!on };
  }
  function ownClub(db, id) {
    var c = db.get('SELECT * FROM an_communities WHERE id = ?', id);
    if (!c) return { c: null };
    if (c.owner !== ME) return { error: '這是依資料整理的興趣小組，不能修改；可以自己建立一個社團', status: 403 };
    return { c: c };
  }
  function editClub(D, id, p) {
    var db = cdb(D), w = ownClub(db, id), c = w.c; p = p || {};
    if (w.error) return w;
    if (!c) return null;
    if (c.archived_at) return { error: '這個社團已經封存：先恢復才能編輯', status: 409 };
    var base = p.base && typeof p.base === 'object' ? p.base : null;   // 打開編輯時看到的內容：別處先改過就不蓋掉
    if (base && ['name', 'topic', 'about'].some(function (k) { return typeof base[k] === 'string' && base[k] !== (c[k] || ''); }))
      return { error: '這個社團剛剛在別的地方改過了：關掉再打開，看過最新的內容再改', status: 409 };
    var o = clubFields(D, p, c);
    if (o.error) return o;
    db.run('UPDATE an_communities SET name = ?, topic = ?, about = ? WHERE id = ?', o.name, o.topic, o.about, id);
    var added = 0, removed = 0, now = D.now();
    if (o.members) {   // 只動還在的 AI 帳號：已經停用的角色留著（TA 回來就恢復），你自己一直在
      var act = accounts(db), cur = db.all('SELECT account FROM an_members WHERE community = ?', id).map(function (r) { return r.account; });
      cur.forEach(function (a) { if (a !== ME && act.has(a) && o.members.indexOf(a) < 0) { db.run('DELETE FROM an_members WHERE community = ? AND account = ?', id, a); leftClub(evtCols(migrate(db)), id, a); removed++; } });
      o.members.forEach(function (a) { if (cur.indexOf(a) < 0) { db.run("INSERT INTO an_members(community, account, how, created_at) VALUES(?,?,'invite',?)", id, a, now); added++; } });
    }
    review(db);
    return { id: id, name: o.name, added: added, removed: removed };
  }
  function archiveClub(D, id, on) {
    var db = cdb(D), w = ownClub(db, id), c = w.c;
    if (w.error) return w;
    if (!c) return null;
    if (!!c.archived_at === !!on) return { id: id, archived: !!on, same: true };
    if (!on && (Number((db.get("SELECT COUNT(*) n FROM an_communities WHERE owner = 'me' AND archived_at IS NULL") || {}).n) || 0) >= CLUB_LIM.open)
      return { error: '你建立的社團最多同時開著 ' + CLUB_LIM.open + ' 個：先封存另一個再恢復', status: 409 };
    if (!on && db.get("SELECT id FROM an_communities WHERE owner = 'me' AND archived_at IS NULL AND name = ? AND id <> ?", c.name, id))
      return { error: '你已經有一個開著的社團也叫「' + c.name + '」：先把那一個改名或封存', status: 409 };
    db.run('UPDATE an_communities SET archived_at = ? WHERE id = ?', on ? D.now() : null, id);
    review(db);
    if(!on)changedPermission(db,D.now(),null,id);
    return { id: id, archived: !!on };
  }
  function edb(D) { return evtCols(clubCols(migrate(D.db))); }
  function chooseWorld(D,id,p) {
    const db=migrate(D.db), now=D.now(), w=db.get(WORLD_ROW+"WHERE w.event=? AND e.spread<>2",id);
    if(!w)return null;
    if(typeof D.current!=='function' || !current(D))return {status:409,error:'帳號已切換，請重新開啟事件'};
    if(!cfg(db).world)return {status:403,error:'世界事件目前已關閉'};
    if(p?.ver!==1 || (p.choice!=='a' && p.choice!=='b'))return {status:400,error:'請從目前這一場選擇一個方向'};
    if(w.choice)return w.choice===p.choice ? {id,choice:w.choice,duplicate:true} : {status:409,error:'已經選定這一場的方向'};
    if(w.resolved_at || eventWindow(w,now).phase!=='running')return {status:409,error:'請在活動進行中參與'};
    db.run("INSERT INTO an_visits(event,ver,account,arrived_at,until_at,source) VALUES(?,1,'me',?,?,'user')",id,now,w.ends_at);
    db.run("UPDATE an_world SET choice=? WHERE event=?",p.choice,id);
    log(D,ME,'check_in',id,'世界事件 · 本人選擇');
    return {id,choice:p.choice};
  }
  function canCheckIn(db,e,now) {
    return !!(e && e.src==='user' && eventWindow(e,now).phase==='running' &&
      (!e.community || (isMember(db,e.community,ME) && db.get('SELECT 1 FROM an_communities WHERE id=? AND archived_at IS NULL',e.community))) &&
      db.get("SELECT 1 FROM an_posts WHERE id=? AND deleted=0 AND event=? AND author=? AND vis='public'",e.ref,e.id,ME));
  }
  // 真人使用者只在明確按下報到時留下紀錄。建立活動或選「會到」本身從不計入出席。
  function checkIn(D, id, p) {
    const db=edb(D), now=D.now(), e=db.get('SELECT * FROM an_events WHERE id=?',id);
    if (!e || +e.spread===2) return null;
    if (typeof D.current!=='function' || !current(D)) return {error:'請重新開啟目前帳號的活動',status:409};
    if (p?.ver!==Number(e.ver)) return {error:'活動時間已經改變，請看過最新時間再報到',status:409};
    if (e.community && (!isMember(db,e.community,ME) || !db.get('SELECT 1 FROM an_communities WHERE id=? AND archived_at IS NULL',e.community))) return {error:'請確認社團未封存，且你仍是成員',status:403};
    const old=db.get("SELECT arrived_at FROM an_visits WHERE event=? AND ver=? AND account='me'",id,e.ver);
    if (old) return {id,ver:e.ver,at:Number(old.arrived_at),duplicate:true};
    if (!canCheckIn(db,e,now)) return {error:'只可以在進行中的活動報到',status:409};
    db.run("INSERT INTO an_visits(event,ver,account,arrived_at,until_at,source) VALUES(?,?,'me',?,?,'user')",
      id,e.ver,now,eventWindow(e,now).endsAt);
    log(D,ME,'check_in',id,'本人報到');
    return {id,ver:e.ver,at:now};
  }
  // 到場紀錄只存關聯鍵和時間。退社或被封鎖之後，不顯示這位成員的出席紀錄。
  function eventAttendance(e,phase,show,visits) {
    const out={mine:false,canCheckIn:false,people:[],pairs:0};
    if(!show || !['running','finished'].includes(phase))return out;
    const rows=visits.filter(v=>Number(v.ver)===Number(e.ver));
    const ids=new Map(rows.map(r=>[r.account,r.peer]));
    out.mine=ids.has(ME);
    out.people=rows.map(r=>({id:r.account,at:Number(r.arrived_at),source:r.source==='user'?'user':'rule'}));
    out.pairs=rows.filter(r=>r.peer && r.account<r.peer && ids.get(r.peer)===r.account).length;
    out.canCheckIn=!out.mine && e.src==='user' && phase==='running';
    return out;
  }
  // A private suggestion never creates a post, RSVP, job or invitation.
  // Persist only the chosen start and duration through write/reschedule.
  // The short-lived ticket is local to the current database and session.
  const slotTickets=new WeakMap(), SLOT=30*60000, SLOT_TTL=5*60000;
  function slotError(error='共同空檔已變更，請重新找時間或改用手動輸入。',status=409) {
    return {error,status,field:'slot'};
  }
  // Dates identify a particular local day, never a relative offset that
  // could silently target another day after a clock change or a retry.
  function slotPeriod(now,day,chosen,size) {
    const lead=new Date(now+10*60000), local=new Date(now);
    const next=lead.getTime()-(lead.getMinutes()%30)*60000-lead.getSeconds()*1000-lead.getMilliseconds()+SLOT;
    let start=next,lower=now+1,limit=now+DAY;
    if(day!==undefined){
      if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day))
        return slotError('請從接下來一週選一天。',400);
      const [y,m,d]=day.split('-').map(Number);
      const morning=new Date(y,m-1,d);
      if(!Number.isFinite(+morning) || morning.getDate()!==d || morning.getMonth()!==m-1 ||
          morning.getFullYear()!==y || +morning<=now ||
          +morning>+new Date(local.getFullYear(),local.getMonth(),local.getDate()+7))
        return slotError('日期已變更，請重新從接下來一週選一天。',409);
      // Local midnight to local midnight, including 23 and 25-hour days.
      lower=+morning;
      start=Math.max(next,lower);
      limit=+new Date(y,m-1,d+1);
    }
    const first=chosen??start,count=chosen===undefined?Math.floor((limit-first)/SLOT):size;
    if(!Number.isSafeInteger(first) || first<lower ||
        first+count*SLOT>limit || count<size || count>50)return slotError();
    return {first,count};
  }
  // A role that has reached its rolling limit cannot attend at the
  // proposed start. Only count confirmed visits in the current grant,
  // with independent permission for city events. Do not expose reasons.
  function limitSlots(D,c,actors,first,now) {
    const cap=VISIT_CAP[c.freq]||0;
    if(!cap || first>=now+DAY || !hasTable(D.db,'an_visits'))return;
    const db=D.db,byId=new Map(actors.map(a=>[a.id,a]));
    const check=(world,since,base)=>{
      const allowedIds=actors.filter(a=>!world||allowed(D,a.source,'world')).map(a=>a.id);
      if(!allowedIds.length || !(since>0 && since<=now))return;
      const rows=db.all("SELECT v.account AS id,v.arrived_at AS at FROM an_visits v JOIN ("+
        'SELECT a.id,e.id AS event,e.ver,e.starts_at,r.updated_at'+base+'AND a.id IN ('+allowedIds.map(()=>'?').join(',')+')) ok '+
        "ON v.account=ok.id AND v.event=ok.event AND v.ver=ok.ver WHERE v.source='rule' AND v.arrived_at>? AND v.arrived_at>=? "+
        'AND v.arrived_at>=ok.updated_at AND v.arrived_at>=ok.starts_at AND v.until_at>v.arrived_at AND v.until_at<=? ORDER BY v.arrived_at DESC LIMIT 65',
        ...allowedIds,first-DAY,since,now);
      if(rows.length>64)return false;
      for(const r of rows){
        const person=byId.get(r.id);
        if(r.at>=person.born)(person.visits ||= []).push(r.at);
      }
    };
    if(check(false,c.participateSince,EVENT_FROM+AGREED)===false ||
        (worldRoles(D,c) && hasTable(db,'an_world') && check(true,c.worldSince,WORLD_HISTORY)===false))
      return slotError('活動紀錄太多，請先核對行事曆。');
    for(const a of actors)if(a.visits?.length>=cap){
      const until=a.visits.sort((x,y)=>y-x)[cap-1]+DAY;
      a.cells.fill(0,0,Math.max(0,Math.ceil((until-first)/SLOT)));
    }
  }
  // A reunion is based on committed visits. The request names one event,
  // never a list of characters. A fresh opt-in does not reopen old visits.
  function returners(D,club,again,mine,c,now) {
    const db=D.db;
    if(!again || typeof again.id!=='string'|| !again.id || again.id.length>128 ||
       !Number.isSafeInteger(again.ver) || again.ver<1)
      return slotError('請重新選擇上次活動。',400);
    const e=db.get("SELECT e.*,p.basis FROM an_events e JOIN an_posts p ON e.ref=p.id AND p.event=e.id "+
      "AND p.community=e.community AND p.author='me' AND p.vis='public' AND p.deleted=0 "+
      "WHERE e.id=? AND e.community=? AND e.src='user' AND e.ver=?",again.id,club,again.ver);
    const win=e && eventWindow(e,now);
    if(!e || !organizer(e) || win.phase!=='finished' || mine.joined>e.created_at || J(e.basis,{})?.crisis ||
       !hasTable(db,'an_visits'))
      return slotError('上次活動已變更，請重新選擇已結束的活動。');
    if(columns(db,'an_events').includes('prior_event') &&
       db.get("SELECT 1 FROM an_events WHERE prior_event=? AND community=? AND src='user' AND spread<>2 LIMIT 1",e.id,club))
      return slotError('已經約好下一場了，請回活動頁確認。');
    const people=db.all("SELECT v.account AS id,v.arrived_at AS at FROM an_visits v JOIN ("+
      "SELECT a.id,e.id AS event,e.ver,r.updated_at"+EVENT_FROM+AGREED+"AND e.id=? AND e.ver=? AND e.community=?) ok "+
      "ON v.account=ok.id AND v.event=ok.event AND v.ver=ok.ver WHERE v.source='rule' "+
      "AND v.arrived_at>=ok.updated_at AND v.arrived_at>=? AND v.until_at>v.arrived_at AND v.until_at<=? "+
      "ORDER BY v.arrived_at,v.account LIMIT 64",e.id,e.ver,club,Math.max(e.starts_at,c.participateSince),win.endsAt);
    return new Map(people.map(a=>[a.id,a.at]));
  }
  function clubWindow(D,id,p,chosen,calendar) {
    const db=D.db, now=D.now(), c=cfg(db);
    if(!Number.isSafeInteger(now) || now<=0 || now>864e13-10*DAY ||
       typeof D.clubHours!=='function' || !participating(D,c))
      return slotError('請先在 ANGEL.NET 設定允許角色參與社團活動，並確認沒有暫停或進入安靜時段。',403);
    if(typeof id!=='string' || !id || id.length>128 || !p || typeof p!=='object' || Array.isArray(p) ||
       !DURATIONS.includes(p.durationMin))return slotError('請確認社團與活動長度。',400);
    const mine=db.get("SELECT m.created_at AS joined,c.created_at AS opened FROM an_members m "+
      "JOIN an_communities c ON c.id=m.community AND c.archived_at IS NULL WHERE m.community=? AND m.account='me'",id);
    if(!mine)return slotError('請先確認社團仍開放且你仍在社團內。',403);
    const duration=p.durationMin, size=duration/30;
    if(p.again!==undefined && (p.event!==undefined || p.ver!==undefined))
      return slotError('改時間和再約一場請分開操作。',400);
    const past=p.again===undefined?null:returners(D,id,p.again,mine,c,now);
    if(past?.error)return past;
    let exclude='',oldStart=0;
    if (p.event!==undefined || p.ver!==undefined) {
      if(typeof p.event!=='string' || !p.event || p.event.length>128 || !Number.isSafeInteger(p.ver))
        return slotError('請重新打開要改期的活動。',400);
      const old=db.get("SELECT e.* FROM an_events e JOIN an_posts p ON e.ref=p.id AND p.event=e.id AND p.community=e.community "+
        "AND p.author='me' AND p.vis='public' AND p.deleted=0 WHERE e.id=? AND e.community=? AND e.src='user'",p.event,id);
      const view=old && eventWindow(old,now);
      if(!old || p.ver!==old.ver || view.phase!=='upcoming' || view.durationMin!==duration)
        return slotError('活動狀態或時間已變更，請重新打開活動。');
      exclude=p.event;
      oldStart=old.starts_at;
    }
    const period=slotPeriod(now,p.day,chosen,size);
    if(period.error)return period;
    const {first,count}=period;
    const end=first+count*SLOT;
    // Only active self-owned members can supply a calendar. No client
    // supplied actor IDs, borrowed phones or unconfirmed friendships.
    const roster=db.all("SELECT a.id,a.ai,a.active,a.mine,m.created_at AS joined FROM an_members m "+
      "JOIN an_accounts a ON m.account=a.id AND a.kind IN ('char','official') AND a.active=1 AND a.ai=1 AND a.mine=1 "+
      "WHERE m.community=? AND NOT EXISTS(SELECT 1 FROM an_blocks b WHERE b.target=a.id) ORDER BY m.created_at,a.id LIMIT 64",id);
    const actors=[],zones=new Map();
    for(const a of roster){
      if(actors.length===12)break;
      if((past && (!past.has(a.id) || past.get(a.id)<a.joined)) || !allowed(D,a,'event'))continue;
      const data=D.clubHours(a.id,first,count,zones,past?.get(a.id));
      if(past && data?.born>past.get(a.id))continue;
      if(!data || !Number.isSafeInteger(data.born) || data.cells?.length!==count)continue;
      const cells=Array.from(data.cells,n=>n===2?2:n===1?1:0);
      actors.push({id:a.id,joined:a.joined,born:data.born,cells,source:a});
    }
    if(actors.length<2)return slotError(past?'要有至少兩位上次到場的角色仍允許參與。也可以改發一般活動。':'至少要有兩位允許社團活動、行程可用的自有角色，仍可手動輸入時間。',403);
    const limit=limitSlots(D,c,actors,first,now);
    if(limit)return limit;
    const free=new Uint8Array(count).fill(1);
    for(let i=0;i<count;i++) {
      const at=first+i*SLOT, d=new Date(at);
      // datetime-local cannot represent a repeated clock time uniquely.
      if (+new Date(d.getFullYear(),d.getMonth(),d.getDate(),d.getHours(),d.getMinutes())!==at) free[i]=0;
      if(c.quiet?.on)for(let n=0;n<30;n++)if(quietNow(c,at+n*60000)){free[i]=0;break;}
    }
    const limits="AND e.id<>? AND e.starts_at>? AND e.starts_at<? ";
    const args=[exclude,first-MAX_EVENT,end];
    const overlap=(grid,r)=>{
      const finish=eventWindow(r,now).endsAt;
      if(finish>first)grid.fill(0,Math.max(0,Math.floor((r.starts_at-first)/SLOT)),Math.ceil((finish-first)/SLOT));
    };
    // Avoid the organiser's existing events in other active clubs too.
    const booked=db.all("SELECT e.starts_at,e.ends_at FROM an_events e JOIN an_posts p ON p.id=e.ref AND p.event=e.id "+
      "AND p.author='me' AND p.deleted=0 AND p.vis='public' JOIN an_communities c ON c.id=e.community AND c.archived_at IS NULL "+
      "JOIN an_members u ON u.community=c.id AND u.account='me' WHERE e.src='user' AND e.spread<>2 "+limits+"LIMIT 257",...args);
    if(booked.length>256)return slotError('這段時間的活動太多，請先核對行事曆。');
    for(const row of booked)overlap(free,row);
    if(worldRoles(D,c) && hasTable(db,'an_world')) {
      const byId=new Map(actors.filter(a=>allowed(D,a.source,'world')).map(a=>[a.id,a]));
      const marks=Array(byId.size).fill('?').join(',');
      const rows=byId.size?db.all('SELECT a.id,e.starts_at,e.ends_at'+WORLD_FROM+limits+'AND r.updated_at BETWEEN ? AND ? AND a.id IN ('+marks+') LIMIT 257',
        ...args,c.worldSince,now,...byId.keys()):[];
      if(rows.length>256)return slotError('這段時間的活動太多，請先核對行事曆。');
      for(const r of rows)overlap(byId.get(r.id).cells,r);
    }
    const result=[];
    for(let i=0;i+size<=count;i++) {
      const start=first+i*SLOT;
      if(start===oldStart || free.subarray(i,i+size).includes(0))continue;
      // Do not suggest a stretch that jumps or repeats a local hour.
      if(new Date(start).getTimezoneOffset()!==new Date(start+duration*60000).getTimezoneOffset())continue;
      const match=[];
      let estimated=false;
      for(const a of actors) {
        const range=a.cells.slice(i,i+size);
        if(range.includes(0))continue;
        if(range.includes(1))estimated=true;
        match.push([a.id,a.born,a.joined,past?.get(a.id)]);
      }
      if(match.length<2)continue;
      const signature=JSON.stringify([id,mine.opened,mine.joined,c.participateSince,exclude,p.ver,p.day,p.again?.id,p.again?.ver,duration,start,match,estimated]);
      result.push({startsAt:start,available:match.length,estimated,signature});
    }
    if(!current(D))return slotError();
    if(calendar && result.length){
      // Filter *before* taking the three best options. The private
      // reader only returns flags. Never expose rejected times or
      // save calendar data with an event, a post or its receipt.
      let flags;
      try { flags=calendar(result.map(r=>r.startsAt),duration,exclude); } catch {}
      if(!current(D)||!Array.isArray(flags)||flags.length!==result.length ||
        !result.every((_,i)=>typeof flags[i]?.busy==='boolean'&&typeof flags[i]?.allDay==='boolean'))
        return slotError('目前無法完整比對餘溫行事曆，請重新查詢。');
      for(let i=result.length-1;i>=0;i--){
        if(flags[i].busy)result.splice(i,1);
        else result[i].allDay=flags[i].allDay;
      }
    }
    return {now,result};
  }
  function clubSlots(D,id,p,calendar) {
    if(p?.personal!==undefined && typeof p.personal!=='boolean')
      return slotError('請確認是否比對個人行事曆。',400);
    if(p?.personal!==true)calendar=undefined;
    else if(typeof calendar!=='function')return slotError('目前無法完整比對餘溫行事曆，請重新查詢。');
    const scan=clubWindow(D,id,p,undefined,calendar);
    if(scan.error)return scan;
    const {now,result}=scan, db=D.db;
    // Most available members first, then saved schedules, then earlier dates.
    result.sort((a,b)=>b.available-a.available || Number(a.estimated)-Number(b.estimated) || a.startsAt-b.startsAt);
    const slots=[],tickets=slotTickets.get(db)||new Map(),wall=Date.now();
    const stale=t=>now<t.at || now-t.at>=SLOT_TTL || wall<t.wall || wall-t.wall>=SLOT_TTL;
    for(const [key,t] of tickets)if(stale(t))tickets.delete(key);
    for(const {startsAt,available,estimated,signature,allDay} of result) {
      if(slots.some(s=>Math.abs(s.startsAt-startsAt)<p.durationMin*60000))continue;
      const ticket=D.id('slot_');
      tickets.set(ticket,{at:now,wall,signature,current:D.current,day:p.day,calendar,allDay});
      slots.push({startsAt,available,estimated,ticket,...(calendar?{allDay}:{})});
      if(slots.length===3)break;
    }
    while(tickets.size>48)tickets.delete(tickets.keys().next().value);
    slotTickets.set(db,tickets);
    return {slots,durationMin:p.durationMin,ttlMs:SLOT_TTL,...(calendar?{personal:true}:{}),...(p.day?{day:p.day}:{}),...(p.again?{returning:true}:{})};
  }
  // Run in the same SQLite transaction as the ordinary post or reschedule.
  // A repeated successful request may still retrieve its original receipt.
  function checkSlot(D,id,p,start,token) {
    if(token===undefined)return p.again===undefined?null:slotError('請先比對上次到場角色的空檔。');
    const now=D.now(),wall=Date.now();
    const stale=()=>p.again ? slotError('上次到場的成員或空檔已變更，請重新查詢或改發一般活動。') : slotError();
    const proof=typeof token==='string' && slotTickets.get(D.db)?.get(token);
    if(!proof || !Number.isSafeInteger(start) || now<proof.at || now-proof.at>=SLOT_TTL ||
       wall<proof.wall || wall-proof.wall>=SLOT_TTL || !current(proof))return stale();
    const scan=clubWindow(D,id,{...p,day:proof.day},start,proof.calendar);
    const matched=scan.result?.[0];
    return matched && matched.signature===proof.signature && matched.allDay===proof.allDay ? null : stale();
  }
  function evStart(v, now) {   // 開始時間：毫秒、在未來、一年以內；不合格回 { error, field }
    var t = typeof v === 'number' ? v : typeof v === 'string' && /^\d{10,16}$/.test(v) ? Number(v) : NaN;
    if (!Number.isFinite(t) || t % 1) return { error: '開始時間的格式不對', field: 'startsAt', status: 400 };
    if (t <= now) return { error: '開始時間要在現在之後', field: 'startsAt', status: 400 };
    if (t > now + EVT.ahead) return { error: '開始時間最多排到一年後', field: 'startsAt', status: 400 };
    return { at: t };
  }
  // 退社、被移出社團：那個社團的活動不再提醒（remind = -1），還沒看的活動通知拿掉（通知只帶參照，你已經看不到那個社團的活動）
  function leftClub(db, cm, acc) {
    if (!hasTable(db, 'an_rsvp')) return;
    db.run('UPDATE an_rsvp SET remind = -1 WHERE account = ? AND remind >= 0 AND event IN (SELECT id FROM an_events WHERE community = ?)', acc, cm);
    if (acc === ME) db.run("DELETE FROM an_notes WHERE kind = 'event' AND read = 0 AND post IN (SELECT ref FROM an_events WHERE community = ? AND ref IS NOT NULL)", cm);
  }
  function rejoinClub(db, cm, acc) {
    if (hasTable(db, 'an_rsvp')) db.run('UPDATE an_rsvp SET remind = 0 WHERE account = ? AND remind = -1 AND event IN (SELECT id FROM an_events WHERE community = ?)', acc, cm);
  }
  // 同一社團一次查完成員、貼文、各版表態及到場紀錄。30 個活動和 1 個活動使用相同查詢次數。
  // A link contains only the two public posts. Look both up again on
  // every read, including when one occurrence is outside the 30-card list.
  function clubSeries(db,cm,events,views,me,now) {
    if(!cm || cm.archived_at || !me || !events.some(e=>e.prior_event || e.starts_at<=now))return;
    const byId=new Map(views.map(e=>[e.id,e])),ids=[...byId.keys()],keys=ids.map(()=>'?').join(',');
    const rows=db.all(
      'SELECT a.id AS earlier,a.title AS first_title,a.starts_at AS first_time,a.ends_at,a.ref AS first_post,'+
      'b.id AS later,b.title AS last_title,b.starts_at AS last_time,b.ref AS last_post,b.created_at AS made '+
      'FROM an_events b JOIN an_events a ON a.id=b.prior_event AND a.community=b.community AND a.id<>b.id '+
      "JOIN an_posts p ON p.id=a.ref AND p.community=a.community AND p.event=a.id AND p.author='me' AND p.vis='public' AND p.deleted=0 "+
      "JOIN an_posts q ON q.id=b.ref AND q.community=b.community AND q.event=b.id AND q.author='me' AND q.vis='public' AND q.deleted=0 "+
      "WHERE a.community=? AND a.src='user' AND b.src='user' AND a.spread<>2 AND b.spread<>2 AND a.created_at>=? "+
      'AND a.starts_at<b.starts_at AND (a.id IN ('+keys+') OR b.id IN ('+keys+')) ORDER BY b.created_at,b.id LIMIT 61',
      cm.id,me.joined,...ids,...ids);
    if(rows.length>60)return;
    for(const r of rows) {
      const time=eventWindow({starts_at:r.first_time,ends_at:r.ends_at},now);
      if(time.phase!=='finished' || time.endsAt>r.made || r.made>now)continue;
      const previous=byId.get(r.earlier),next=byId.get(r.later);
      if(previous && !previous.following)
        previous.following={id:r.later,post:r.last_post,title:r.last_title,startsAt:r.last_time};
      if(next)next.previous={id:r.earlier,post:r.first_post,title:r.first_title,startsAt:r.first_time};
    }
  }
  function eventViews(db,events,now) {
    if (!events.length)return [];
    const community=events[0].community;
    const cm=community ? db.get('SELECT id,name,archived_at FROM an_communities WHERE id=?',community) : null;
    const members=community ? db.all("SELECT a.id,a.name,a.handle,a.avatar,a.tag,a.kind,a.ai,a.mine,a.active,m.created_at AS joined "+
        "FROM an_members m JOIN an_accounts a ON a.id=m.account AND a.active=1 "+
        "WHERE m.community=? AND NOT EXISTS(SELECT 1 FROM an_blocks b WHERE b.target=m.account) ORDER BY a.id",community)
      : db.all("SELECT *,0 AS joined FROM an_accounts WHERE id='me'");
    const acc=new Map(members.map(a=>[a.id,a])),mem=community ? [...acc.keys()] : [ME];
    const posts=keyed(db,'an_posts',events.map(e=>e.ref)),ids=events.map(e=>e.id),sql=ids.map(()=>'?').join(',');
    const rsvps=new Map(),visits=new Map();
    for (const id of ids){rsvps.set(id,Object.create(null));visits.set(id,[]);}
    for (const r of qa(db,"SELECT * FROM an_rsvp WHERE event IN ("+sql+")",ids))rsvps.get(r.event)[r.account]=r;
    for (const v of qa(db,"SELECT * FROM an_visits WHERE event IN ("+sql+") AND arrived_at<=? ORDER BY arrived_at,account",[...ids,now])) {
      const a=acc.get(v.account);
      if (a && (v.account===ME || (a.mine && a.joined<=v.arrived_at && acc.get(ME)?.joined<=v.arrived_at)))visits.get(v.event).push(v);
    }
    const views=events.map(e=>eventView(e,now,cm,acc,mem,posts.get(e.ref),rsvps.get(e.id),visits.get(e.id)));
    clubSeries(db,cm,events,views,acc.get(ME),now);
    return views;
  }
  function eventView(e,now,cm,acc,mem,post,rows,visits) {
    const cur=Number(e.ver)||1,windowInfo=eventWindow(e,now);
    const show=!!post && post.event===e.id && post.vis==='public' && post.author===ME &&
      !post.deleted && (!e.community || (cm && !cm.archived_at && acc.has(ME)));
    const attendance=eventAttendance(e,windowInfo.phase,show,visits);
    var counts = { yes: 0, maybe: 0, no: 0, said: 0, stale: 0, waiting: 0 }, told = 0, ais = 0;
    var list = mem.map(function (id) {
      var r = rows[id], a = acc.get(id);
      if(r?.gen==='sys' && !show)r=null;
      var answered = !!(r && r.gen && (r.state || r.ref)), stale = answered && Number(r.ver) < cur;
      counts[!answered ? 'waiting' : stale ? 'stale' : r.state || 'said']++;
      if (id !== ME) { ais++; if (r && Number(r.told) >= cur) told++; }
      return { who: view(a || { id: id, name: id === ME ? '你' : id, kind: 'char', ai: 1 }), state: answered ? r.state || 'said' : '', label: answered ? RSVP_LABEL[r.state || 'said'] : '還沒回覆',
        organizerDefault: !!(id===ME && answered && r.state==='yes' && r.updated_at===e.created_at && organizer(e)),
        gen: answered ? r.gen : '', genLabel: answered && r.gen === 'ai' ? 'AI 生成' : answered && r.gen === 'sys' ? '規則模擬' : '', text: answered && r.gen === 'ai' ? r.text : '', stale: !!stale, ver: r ? Number(r.ver) || 0 : 0, comment: r && r.ref || null, at: r ? Number(r.updated_at) : null };
    }).sort(function (x, y) { return (x.who.id === ME ? -1 : 0) - (y.who.id === ME ? -1 : 0) || (y.at || 0) - (x.at || 0); });
    var me = rows[ME], start = e.starts_at == null ? null : Number(e.starts_at);
    return {
      id: e.id, title: e.title, body: e.body, src: e.src, startsAt: start, when: start ? whenText(start) : '', ver: cur, mine: organizer(e),
      community: cm ? cm.id : null, communityName: cm ? cm.name : '', archived: !!(cm && cm.archived_at),
      post: post && !post.deleted ? post.id : null, started: start != null && start <= now, at: Number(e.created_at),
      member: e.community ? !!cm && acc.has(ME) : true, my: me && me.gen === 'user' ? { state: me.state, ver: Number(me.ver), stale: Number(me.ver) < cur, remind: Number(me.remind) } : null,
      ...windowInfo, attendance, asOf:now,
      rsvps: list, counts: counts, notice: cur > 1 ? { ver: cur, told: told, of: ais } : null
    };
  }
  function clubEvents(db, cm, now) {   // 還沒開始的照時間先後，已經開始的排後面（最近的先）
    return eventViews(db,db.all('SELECT * FROM an_events WHERE community = ? AND spread <> 2 ORDER BY (starts_at <= ?), CASE WHEN starts_at <= ? THEN -starts_at ELSE starts_at END LIMIT 30', cm, now, now),now);
  }
  function eventOf(D, id) {
    var db = edb(D), e = db.get('SELECT * FROM an_events WHERE id = ?', id);
    return e && Number(e.spread) !== 2 ? eventViews(db,[e],D.now())[0] : null;
  }
  // 改時間：只有發起人；帶打開時看到的 ver。比現在舊：時間一樣＝重送（duplicate），不一樣＝別處先改過（409，不蓋掉）
  function reschedule(D, id, p) {
    var db = edb(D), now = D.now(), e = db.get('SELECT * FROM an_events WHERE id = ?', id); p = p || {};
    if (!e || Number(e.spread) === 2) return null;
    if (!organizer(e)) return { error: '只有發起人可以改活動時間', status: 403 };
    var cur = Number(e.ver) || 1, base = Number(p.ver);
    if (!(base >= 1 && base % 1 === 0)) return { error: '少了版本：關掉再打開這個活動，看過最新的時間再改', field: 'ver', status: 400 };
    var s = evStart(p.startsAt, now);
    if (s.error) return s;
    if (base < cur) return Number(e.starts_at) === s.at ? { id: id, ver: cur, startsAt: s.at, duplicate: true }
      : { error: '這個活動剛剛在別的地方改過時間了（現在是 ' + (e.starts_at ? whenText(Number(e.starts_at)) : '沒有時間') + '）：看過最新的時間再改', status: 409, ver: cur };
    if (base > cur) return { error: '版本對不上：關掉再打開這個活動再改', status: 409, ver: cur };
    if (e.community) {
      var cm = db.get('SELECT archived_at FROM an_communities WHERE id = ?', e.community);
      if (cm && cm.archived_at) return { error: '這個社團已經封存：恢復後才能改活動', status: 409 };
    }
    if (Number(e.starts_at) === s.at) return { id: id, ver: cur, startsAt: s.at, same: true };
    if (e.starts_at!=null && e.starts_at<=now) return {error:'這場活動已開始，不能改期',status:409};
    if (e.community && !isMember(db,e.community,ME))return {error:'你已離開這個社團',status:403};
    const duration=eventWindow(e,now).durationMin||60;
    const conflict=checkSlot(D,e.community,{event:id,ver:cur,durationMin:duration},s.at,p.slot);
    if(conflict)return conflict;
    db.run('UPDATE an_events SET starts_at = ?, ends_at = ?, ver = ? WHERE id = ?', s.at,s.at+duration*60000,cur + 1, id);
    putRsvp(db, id, ME, { told: cur + 1 }, now);   // 改的人是你：你自己不用再收一次通知
    review(db);
    log(D, ME, 'event_time', id, '第 ' + (cur + 1) + ' 版：' + whenText(s.at));
    if (e.community && cfg(db).participate)decideEvents(D);
    return { id: id, ver: cur + 1, startsAt: s.at, was: e.starts_at == null ? null : Number(e.starts_at) };
  }
  // 你的表態（會到／還不確定／不能來）：要是成員、活動還沒開始；帶 ver 時要是現在這一版
  function rsvp(D, id, p) {
    var db = edb(D), now = D.now(), e = db.get('SELECT * FROM an_events WHERE id = ?', id); p = p || {};
    if (!e || Number(e.spread) === 2) return null;
    if (!/^(yes|maybe|no)$/.test(p.state || '')) return { error: '表態只能是「會到」「還不確定」「不能來」', field: 'state', status: 400 };
    if (e.starts_at == null) return { error: '這個活動沒有開始時間，不收表態', status: 400 };
    if (Number(e.starts_at) <= now) return { error: '活動已經開始了，不再收表態', status: 409 };
    if (e.src==='city') return {error:'世界事件在進行中才開放選擇',status:409};
    if (e.community) {
      var cm = db.get('SELECT archived_at FROM an_communities WHERE id = ?', e.community);
      if (cm && cm.archived_at) return { error: '這個社團已經封存：恢復後才能表態', status: 409 };
      if (!isMember(db, e.community, ME)) return { error: '你不在這個社團了：加入後才能表態', status: 403 };
    }
    var cur = Number(e.ver) || 1;
    if (p.ver != null && Number(p.ver) !== cur) return { error: '活動時間剛改過（現在是 ' + whenText(Number(e.starts_at)) + '）：看過最新的時間再表態', status: 409, ver: cur };
    var r = db.get("SELECT told FROM an_rsvp WHERE event = ? AND account = 'me'", id);
    putRsvp(db, id, ME, { state: p.state, gen: 'user', ver: cur, ref: null, text: '', told: Math.max(cur, r ? Number(r.told) : 0) }, now);
    log(D, ME, 'rsvp', id, RSVP_LABEL[p.state]);
    return { id: id, state: p.state, ver: cur };
  }

  // Contacts and profile actions.
  function block(D, target, kind) {
    var db = migrate(D.db);
    if (!target || target === ME || !db.get('SELECT id FROM an_accounts WHERE id = ?', target)) return null;
    if (kind === 'none') db.run('DELETE FROM an_blocks WHERE target = ?', target);
    else if (kind === 'block' || kind === 'mute') {
      db.run('INSERT INTO an_blocks(target, kind, created_at) VALUES(?,?,?) ON CONFLICT(target) DO UPDATE SET kind = excluded.kind', target, kind, D.now());
      if (kind === 'block') { putTie(D, ME, target, { follow: 0 }, 'block'); if (tie(db, target, ME)) putTie(D, target, ME, { follow: 0 }, 'block'); }
    } else return null;
    if(kind==='none')changedPermission(db,D.now(),target);
    review(db,target);
    return { target: target, kind: kind };
  }
  function follow(D, target, on) {
    var db = migrate(D.db);
    if (!target || target === ME || !db.get('SELECT id FROM an_accounts WHERE id = ?', target)) return null;
    var b = blocks(db);
    if (on && b[target] === 'block') return { error: '這個帳號被你封鎖了，先解除封鎖才能追蹤' };
    if (!!tie(db, ME, target)?.follow === !!on) return { follow: !!on, duplicate:true };
    putTie(D, ME, target, { follow: on ? 1 : 0 }, 'user');
    log(D, ME, on ? 'follow' : 'unfollow', target, '');
    return { follow: !!on };
  }
  function applyMe(db, sp, now) {   // 寫回 an_accounts 的 me（還沒整理過帳號時沒有這一列：下次 sync 會照 an:space 建）
    db.run('UPDATE an_accounts SET bio = ?, handle = ?, interests = ?, updated_at = ? WHERE id = ?', sp.bio, sp.handle || handleOf(ME), JSON.stringify(sp.interests), now, ME);
  }
  function putSpace(D, sp) {
    var db = D.db, now = D.now();
    sp.rev = sp.rev + 1; sp.at = now;
    if (sp.cover.kind === 'image') sp.photo = sp.cover.url;
    db.setSetting(K.space, { v: 1, bio: sp.bio, handle: sp.handle, interests: sp.interests, cover: sp.cover, photo: sp.photo || '', accent: sp.accent, legacy: sp.legacy, pins: sp.pins || [], blocks: sp.blocks || blocksOf(null), works: worksOf(sp.works), rev: sp.rev, at: sp.at });
    applyMe(db, sp, now);
    return sp;
  }
  // ---------- 訪客預覽（N6）：用別人的角度看我的空間（唯讀） ----------
  // as：'public'（沒有和你互相追蹤的帳號）、'friends'（和你互相追蹤的帳號）、或某個帳號 id。
  // 貼文、置頂、計數都走 allows()／visFor()（和角色按讚、留言、聊天時帶的近況同一套）；收藏、社群、活動、最近互動、關係、動作紀錄
  // 本來就只在你自己的空間顯示，預覽不回。指定角色時附上 ctxLines：和 TA 聊天時實際會帶進去的那幾行（依資料整理）。
  function spacePreview(D, q) {
    var db = migrate(D.db), w = asOf(db, q && q.as);
    if (w.error) return w;
    var as = w.as;
    if (as === ME) return { error: '這是你自己看到的樣子：關掉預覽就是了', status: 400 };
    var me = db.get("SELECT * FROM an_accounts WHERE id = 'me'");
    if (!me) return null;
    var sp = space(db), now = D.now(), b = blocks(db), vs = visFor(db, as, ME), who = null;
    var byVis = { public: 0, friends: 0, private: 0 };
    db.all("SELECT vis, COUNT(*) n FROM an_posts WHERE author = 'me' AND deleted = 0 AND kind <> 'story' GROUP BY vis").forEach(function (r) { if (byVis[r.vis] != null) byVis[r.vis] = Number(r.n) || 0; });
    if (!AS_KIND[as]) {
      var a = db.get('SELECT * FROM an_accounts WHERE id = ?', as);
      var mine = tie(db, ME, as), theirs = tie(db, as, ME);
      who = view(a); who.followed = !!(mine && mine.follow); who.followsMe = !!(theirs && theirs.follow); who.mutual = who.followed && who.followsMe; who.block = b[as] || '';
    }
    var f = vs.length ? feed(D, { author: ME, as: as, limit: 20 }) : { posts: [], more: null, moreId: null };
    var pin = pinned(D, sp, as);
    var out = {
      as: AS_KIND[as] ? as : 'account', who: who, vis: vs, counts: byVis,
      shown: vs.reduce(function (n, v) { return n + byVis[v]; }, 0),
      me: view(me), space: { bio: sp.bio, interests: sp.interests, cover: sp.cover, accent: sp.accent }, palettes: PALETTES,
      followers: Number((db.get("SELECT COUNT(*) n FROM an_ties WHERE b = 'me' AND follow = 1") || {}).n) || 0,
      following: Number((db.get("SELECT COUNT(*) n FROM an_ties WHERE a = 'me' AND follow = 1") || {}).n) || 0,
      pinned: pin.posts, pinsHidden: pin.hidden, feed: f.posts, more: f.more, moreId: f.moreId
    };
    // 作品集照同一套 visFor()；你關掉這個區塊、或那位看的人看不到時，只回幾件，不回是哪幾件
    var wOn = sp.blocks.some(function (x) { return x.id === 'works' && x.on; }), wSee = wOn && vs.indexOf(sp.works.vis) >= 0;
    out.works = { on: wOn, vis: sp.works.vis, items: wSee ? sp.works.items : [], hidden: wSee ? 0 : sp.works.items.length };
    if (who) { var cx = ctxLines(db, as, now, D); out.chat = { off: cx.off, items: cx.items }; }
    return out;
  }
  // 改一則貼文的可見範圍（只能是你的動態或引用；活動一律公開；引用不能比原文更公開，沿用 restrict）。
  // 之後角色按讚、留言、聊天帶近況、訪客預覽都照新的範圍（同一套 allows）；改之前已經按的讚、寫的留言留著，回 likes／comments 讓畫面照實說。
  // 別人引用這則的貼文：引用框照 restrict 改顯示「原貼文看不到」（quotedBy 幾則），那些貼文本身不改。
  var VIS_NAME = { public: '公開', friends: '熟人', private: '只有自己' };
  function setVis(D, id, vis) {
    var db = migrate(D.db);
    if (!Object.prototype.hasOwnProperty.call(VIS_NAME, vis)) return { error: '可見範圍只能是公開、熟人或只有自己', status: 400 };
    var p = typeof id === 'string' && PIN_ID.test(id) ? db.get('SELECT * FROM an_posts WHERE id = ?', id) : null;
    if (!p || p.deleted) return { error: '找不到這則貼文，可能已經刪除了', status: 404 };
    if (p.author !== ME) return { error: '只能改你自己的貼文', status: 403 };
    if (p.kind !== 'post' && p.kind !== 'quote') return { error: '這種貼文不能改可見範圍', status: 400 };
    if (p.event) return { error: '活動一律公開（城市新聞已經報導了）。不想讓人看到，可以刪除這則活動。', status: 400 };
    if (p.kind === 'quote' && p.ref) {
      var o = db.get('SELECT vis FROM an_posts WHERE id = ?', p.ref);
      if (o && restrict(vis, o.vis) !== vis) return { error: '引用的範圍不能比原文更公開：原文是「' + VIS_NAME[o.vis] + '」，這則最多只能是「' + VIS_NAME[restrict('public', o.vis)] + '」', status: 400, max: restrict('public', o.vis) };
    }
    var c = counts(db, [p.id])[p.id] || {}, res = { id: p.id, vis: vis, was: p.vis, likes: c.like || 0, comments: c.comments || 0 };
    res.quotedBy = Number((db.get("SELECT COUNT(*) n FROM an_posts WHERE ref = ? AND kind = 'quote' AND deleted = 0 AND author <> 'me'", p.id) || {}).n) || 0;
    if (p.vis === vis) { res.same = true; return res; }
    db.run('UPDATE an_posts SET vis = ? WHERE id = ?', vis, p.id);
    return res;
  }
  var REV_CLASH = '我的空間在別的地方改過了：重新打開再改，免得蓋掉那邊的修改。';
  function setSpace(D, p) {
    var db = migrate(D.db), sp = space(db), next = JSON.parse(JSON.stringify(sp)), hurt = '';
    p = p && typeof p === 'object' ? p : {};
    if (typeof p.rev !== 'number' || p.rev !== sp.rev) return { error: REV_CLASH, status: 409 };
    if (p.bio !== undefined) {
      if (p.bio !== null && typeof p.bio !== 'string') return { error: '簡介要是文字', status: 400 };
      var bio = oneLine(p.bio), n = len(bio);
      if (n > SPACE_LIM.bio) return { error: '簡介最多 ' + SPACE_LIM.bio + ' 個字（現在 ' + n + ' 個字）', status: 400 };
      next.bio = bio;
      hurt = bio && D.crisis ? D.crisis(bio) || '' : '';
    }
    if (p.handle !== undefined) {
      var h = typeof p.handle === 'string' ? p.handle.trim().replace(/^@/, '').toLowerCase() : '';
      if (p.handle !== null && typeof p.handle !== 'string') return { error: '帳號名稱要是文字', status: 400 };
      if (h && !handleOk(h)) return { error: '帳號名稱要 3～16 個字，只能用英文字母、數字、底線（_）和點（.）', status: 400, field: 'handle' };
      if (h && h !== sp.handle && handleTaken(db, h)) return { error: '@' + h + ' 已經有帳號在用了，換一個', status: 409, field: 'handle' };
      next.handle = h;
    }
    if (p.interests !== undefined) {
      var tags = splitTags(p.interests), long = tags.filter(function (x) { return len(x) > SPACE_LIM.interest; });
      if (long.length) return { error: '每個興趣最多 ' + SPACE_LIM.interest + ' 個字：「' + long[0] + '」太長了', status: 400, field: 'interests' };
      if (tags.length > SPACE_LIM.interests) return { error: '興趣最多 ' + SPACE_LIM.interests + ' 個（現在 ' + tags.length + ' 個）', status: 400, field: 'interests' };
      next.interests = tags;
    }
    if (p.cover !== undefined) {
      var cv = coverOf(p.cover);
      if (!p.cover || cv.kind !== p.cover.kind) return { error: '封面只能用預設、四種純色，或你上傳的照片', status: 400, field: 'cover' };
      next.cover = cv;
    }
    if (p.accent !== undefined) {
      if (p.accent !== -1 && !palIdx(p.accent)) return { error: '主題色只能用跟著主題或四種配色', status: 400, field: 'accent' };
      next.accent = p.accent;
    }
    if (p.legacy !== undefined) {
      if (p.legacy !== 'skip') return { error: '格式不對', status: 400 };
      next.legacy = 'skip';
    }
    if (p.pins !== undefined) {
      if (!Array.isArray(p.pins) || p.pins.some(function (x) { return typeof x !== 'string' || !PIN_ID.test(x); })) return { error: '置頂的格式不對', status: 400, field: 'pins' };
      var ids = p.pins.filter(function (x, i) { return p.pins.indexOf(x) === i; });
      if (ids.length > PIN_MAX) return { error: '最多置頂 ' + PIN_MAX + ' 則（現在選了 ' + ids.length + ' 則）：先取消一則再置頂', status: 400, field: 'pins' };
      var got = keyed(db, 'an_posts', ids);
      for (var k = 0; k < ids.length; k++) { var why = pinProblem(got.get(ids[k])); if (why) return why; }
      next.pins = ids;
    }
    if (p.blocks !== undefined) {
      var bl = Array.isArray(p.blocks) ? p.blocks : null, seen = {};
      if (!bl || bl.length !== BLOCKS.length || bl.some(function (b) {
        var bad = !b || typeof b !== 'object' || BLOCKS.indexOf(b.id) < 0 || seen[b.id] || typeof b.on !== 'boolean';
        if (!bad) seen[b.id] = 1;
        return bad;
      })) return { error: '區塊的格式不對：要列出全部 ' + BLOCKS.length + ' 個區塊，各一次', status: 400, field: 'blocks' };
      next.blocks = bl.map(function (b) { return { id: b.id, on: b.on }; });
    }
    if (p.works !== undefined) {
      var wk = p.works;
      if (!wk || typeof wk !== 'object' || Array.isArray(wk)) return { error: '作品集的格式不對', status: 400, field: 'works' };
      var nw = { vis: sp.works.vis, items: sp.works.items };
      if (wk.vis !== undefined) {
        if (VIS_ALL.indexOf(wk.vis) < 0) return { error: '可見範圍只能是公開、熟人或只有自己', status: 400, field: 'works' };
        nw.vis = wk.vis;
      }
      if (wk.items !== undefined) {
        var wi = workItems(wk.items);
        if (!Array.isArray(wk.items) || wi.length !== wk.items.length) return { error: '作品集裡有重複或不認得的項目', status: 400, field: 'works' };
        if (wi.length > WORK_MAX) return { error: '作品集最多 ' + WORK_MAX + ' 件（現在選了 ' + wi.length + ' 件）', status: 400, field: 'works' };
        nw.items = wi;
      }
      next.works = nw;
    }
    putSpace(D, next);
    return { space: next, crisis: hurt };
  }
  // 按了「從舊版 ANGEL.NET 帶入」：只在這裡還空著時寫入；帳號名稱已經有人用就只帶簡介，並說是哪個沒帶
  function importLegacy(D, p) {
    var db = migrate(D.db), sp = space(db);
    p = p && typeof p === 'object' ? p : {};
    if (typeof p.rev !== 'number' || p.rev !== sp.rev) return { error: REV_CLASH, status: 409 };
    if (sp.bio || sp.handle) return { error: '你已經寫了自己的簡介或帳號名稱，舊版的不會蓋過去', status: 409 };
    var l = legacyOf(D);
    if (!l) return { error: '舊版 ANGEL.NET 沒有可以帶入的帳號名稱或簡介', status: 404 };
    var skipped = null;
    if (l.handle && handleTaken(db, l.handle)) { skipped = { handle: l.handle, why: '@' + l.handle + ' 已經有帳號在用了，帳號名稱沒有帶入' }; l.handle = ''; }
    sp.bio = l.bio; sp.handle = l.handle; sp.legacy = 'done';
    putSpace(D, sp);
    return { space: sp, imported: { bio: !!l.bio, handle: !!l.handle }, skipped: skipped };
  }
  // 貼文「⋯」的置頂／取消置頂：只動這一則（不會蓋掉別處改的簡介等），所以 rev 可以不帶；帶了就要對。
  // 已經刪除的置頂在這次一起拿掉（回 dropped，畫面照實說）；滿 3 則時回 409，不擠掉舊的。
  function pinPost(D, p) {
    var db = migrate(D.db), sp = space(db);
    p = p && typeof p === 'object' ? p : {};
    if (p.rev !== undefined && p.rev !== sp.rev) return { error: REV_CLASH, status: 409 };
    var id = typeof p.post === 'string' && PIN_ID.test(p.post) ? p.post : '', on = p.on !== false;
    if (!id) return { error: '要置頂哪一則？', status: 400 };
    var got = keyed(db, 'an_posts', sp.pins.concat([id]));
    var live = sp.pins.filter(function (x) { return !pinProblem(got.get(x)); }), dropped = sp.pins.length - live.length;
    if (on) {
      if (live.indexOf(id) >= 0 && !dropped) return { pinned: true, pins: live, dropped: 0, duplicate: true, rev: sp.rev };
      var why = pinProblem(got.get(id));
      if (why) return why;
      if (live.indexOf(id) < 0) {
        if (live.length >= PIN_MAX) return { error: '最多置頂 ' + PIN_MAX + ' 則：先到我的空間取消一則再置頂', status: 409, field: 'pins' };
        live.unshift(id);   // 新置頂的排最前面
      }
    } else {
      if (live.indexOf(id) < 0 && !dropped) return { pinned: false, pins: live, dropped: 0, duplicate: true, rev: sp.rev };
      live = live.filter(function (x) { return x !== id; });
    }
    sp.pins = live;
    putSpace(D, sp);
    return { pinned: on, pins: live, dropped: dropped, rev: sp.rev };
  }
  // 只回滾我的空間：刪掉 an:space，me 的帳號名稱還原成 handleOf('me')、簡介和興趣清空（整個 ANGEL.NET 的 rollback 會刪 an:% 和表）
  function rollbackSpace(db) {
    db.run('DELETE FROM settings WHERE key = ?', K.space);
    if (hasTable(db, 'an_accounts')) db.run("UPDATE an_accounts SET handle = ?, bio = '', interests = '[]' WHERE id = ?", handleOf(ME), ME);
    return { ok: true, handle: handleOf(ME) };
  }
  // POST /api/an/account/:id/prof { rev, cover?, feat? }：只收你的角色；rev 對不上回 409（不蓋掉別處的修改）；不默默截斷
  function setProf(D, id, b) {
    var db = migrate(D.db), now = D.now();
    b = b && typeof b === 'object' ? b : {};
    var a = db.get('SELECT * FROM an_accounts WHERE id = ?', id);
    if (!a) return null;
    if (!(a.mine && a.ai && a.active && a.kind !== 'news')) return { error: '只能設定你自己的角色的主頁（這個帳號不是你的角色，或已經不在角色清單裡）', status: 403 };
    var cur = profOf(db, id);
    if (typeof b.rev !== 'number' || b.rev !== cur.rev) return { error: '這個主頁在別的地方改過了：重新打開再改一次', status: 409, rev: cur.rev };
    var next = { cover: cur.cover, feat: cur.feat };
    if (b.cover !== undefined) {
      if (b.cover === null) next.cover = null;   // 回到預設
      else {
        var cv = profCover(b.cover);
        if (!cv) return { error: '封面只能是 TA 的頭像、帳號顏色或四組配色之一', status: 400, field: 'cover' };
        if (cv.kind === 'avatar' && !hasAvatar(a)) return { error: 'TA 還沒有頭像圖片，不能用頭像當封面', status: 400, field: 'cover' };
        next.cover = cv;
      }
    }
    if (b.feat !== undefined) {
      if (!Array.isArray(b.feat)) return { error: '精選的格式不對', status: 400, field: 'feat' };
      var ids = [];
      for (var i = 0; i < b.feat.length; i++) {
        var x = b.feat[i];
        if (typeof x !== 'string' || !PIN_ID.test(x)) return { error: '精選的貼文代號格式不對', status: 400, field: 'feat' };
        if (ids.indexOf(x) < 0) ids.push(x);
      }
      if (ids.length > PROF_FEAT) return { error: '精選最多 ' + PROF_FEAT + ' 則（現在選了 ' + ids.length + ' 則）：先拿掉幾則再存', status: 400, field: 'feat' };
      var rows = keyed(db, 'an_posts', ids);
      for (var j = 0; j < ids.length; j++) { var pr = featProblem(db, rows.get(ids[j]), id, now); if (pr) return pr; }
      next.feat = ids;
    }
    var all = profRaw(db) || { v: 1, chars: {} }, chars = {};
    Object.keys(all.chars).forEach(function (k) { chars[k] = all.chars[k]; });
    var empty = !next.cover && !next.feat.length;
    if (!empty && !Object.prototype.hasOwnProperty.call(chars, id) && Object.keys(chars).length >= PROF_MAX) return { error: '已經設定了 ' + PROF_MAX + ' 位角色的主頁，到上限了：先把別位角色的封面和精選改回預設再設定這位', status: 409 };
    if (empty) delete chars[id];   // 都回到預設：不留一筆空的（上限只算真的有設定的角色）
    else chars[id] = { cover: next.cover, feat: next.feat, rev: cur.rev + 1, at: now };
    db.setSetting(K.prof, { v: 1, chars: chars });
    return { ok: true, rev: empty ? 0 : cur.rev + 1, cover: next.cover, feat: next.feat };
  }
  function rollbackProf(db) { db.run('DELETE FROM settings WHERE key = ?', K.prof); return { ok: true }; }

  function notes(D) {
    var db = migrate(D.db), acc = accounts(db, true);
    return db.all('SELECT * FROM an_notes ORDER BY created_at DESC LIMIT 60').map(function (n) { return { id: n.id, kind: n.kind, text: n.text, post: n.post, read: !!n.read, at: Number(n.created_at), who: n.actor ? view(acc.get(n.actor)) : null }; });
  }
  function readNotes(D) { migrate(D.db).run('UPDATE an_notes SET read = 1 WHERE read = 0'); return { ok: true }; }
  function worldCards(D,rows,acc,now) {
    const ids=rows.filter(e=>e.src==='city').map(e=>e.id), out=new Map();
    if(!ids.length)return out;
    const marks=ids.map(()=>'?').join(','), db=D.db, c=cfg(db);
    for(const w of qa(db,WORLD_ROW+" WHERE w.event IN ("+marks+")",ids)){
      const stage=eventWindow(w,now);
      const info={level:WORLD_LEVEL[w.level]||'世界事件',parent:w.parent,left:w.left_label,right:w.right_label,
        enabled:c.world,canChoose:!!(c.world && current(D) && !w.choice && !w.resolved_at && stage.phase==='running'),
        mine:w.choice==='a'?w.left_label:w.choice==='b'?w.right_label:'',
        result:w.resolved_at?worldOutcome(w):'',closeAt:Number(w.ends_at)+WORLD_GRACE};
      out.set(w.event,{info,actors:w.choice?[ME]:[]});
    }
    if(!c.worldActors || !c.worldSince || !current(D) || typeof D.allowed!=='function')return out;
    const checked=new Map();
    for(const v of qa(db,"SELECT v.event,v.account FROM an_visits v "+
        "WHERE v.source='rule' AND v.ver=1 AND v.event IN ("+marks+") AND v.arrived_at>=? AND v.until_at<=? "+
        "AND NOT EXISTS (SELECT 1 FROM an_blocks b WHERE b.target=v.account) ORDER BY v.arrived_at,v.account",
        [...ids,c.worldSince,now])){
      const entry=out.get(v.event), actor=acc.get(v.account);
      if(!entry || !actor?.mine)continue;
      if(!checked.has(v.account))checked.set(v.account,allowed(D,actor,'world'));
      if(checked.get(v.account))entry.actors.push(v.account);
    }
    return out;
  }
  function events(D) {
    var db = edb(D), acc = accounts(db, true), cmName = {};
    db.all('SELECT id, name FROM an_communities').forEach(function (c) { cmName[c.id] = c.name; });
    const now=D.now();
    const rows = db.all("SELECT * FROM an_events WHERE spread<>2 ORDER BY CASE WHEN src='city' AND ends_at>? THEN 0 ELSE 1 END,created_at DESC,id LIMIT 30",now);
    const world=worldCards(D,rows,acc,now);
    const ids = rows.map(r=>r.id);
    const linked = new Map(ids.length ? qa(db,"SELECT id,event FROM an_posts WHERE kind='news' AND deleted=0 AND event IN ("+ids.map(()=>'?').join(',')+")",ids).map(r=>[r.event,r]) : []);
    return rows.map(function (e) {
      var np = linked.get(e.id);
      const stage=eventWindow(e,now), chapter=world.get(e.id);
      // K2：社團活動、有開始時間的活動，在來源那一行寫出社團和時間（「事件」分頁照原樣顯示 srcLabel）
      var st0 = e.starts_at == null ? null : Number(e.starts_at), cmN = e.community ? cmName[e.community] || '' : '';
      var lab = chapter ? chapter.info.level+' · 本機模擬' : e.src === 'world' ? '世界頻道' : e.src === 'user' ? (cmN ? '你在社團「' + cmN + '」發起的活動' : '你發起的活動') : '社群';
      return { id: e.id, title: e.title, body: e.body, src: e.src, at: Number(e.created_at), actors: (chapter ? chapter.actors : J(e.actors, [])).map(function (x) { return view(acc.get(x)); }), news: np ? np.id : null,
        ...(chapter?{world:chapter.info,asOf:now}:{}),
        ...stage, srcLabel: lab + (st0 ? ' · ' + whenText(st0) + (stage.phase==='upcoming' ? ' 開始' : ' · '+stage.phaseLabel) + (Number(e.ver) > 1 ? '（改過時間）' : '') : ''), startsAt: st0, community: e.community || null, ver: Number(e.ver) || 1, post: e.ref || null };
    });
  }

  // ---------- 使用者的動作 ----------
  function write(D, body) {
    var db = edb(D), c = cfg(db), now = D.now(), text = clip(body && body.text, 500);
    if (!text) return { error: '寫點什麼再發布' };
    var vis = /^(public|friends|private)$/.test(body.vis) ? body.vis : c.vis, kind = 'post', ref = null, community = null, ev = null, starts = null;
    // K2：活動可以指定社團（要是成員、沒封存），社團活動一定要有開始時間；一般活動的開始時間選填
    if (body.again!==undefined && (!body.event || !body.community || !body.again || typeof body.again.id!=='string' ||
        !Number.isSafeInteger(body.again.ver) || body.vis!=='public'))return slotError('請確認要再約一場的社團與活動。',400);
    if (body.event && (body.quote || (body.vis && body.vis !== 'public'))) return { error:'活動需要明確選擇公開，且不能引用貼文。',status:400 };
    if (body.event && body.startsAt != null && body.startsAt !== '') { var sv = evStart(body.startsAt, now); if (sv.error) return sv; starts = sv.at; }
    if (body.event && body.community && starts == null) return { error: '社團活動要寫開始時間', field: 'startsAt', status: 400 };
    const duration=body.durationMin===undefined ? 60 : body.durationMin;
    if(body.event && (!DURATIONS.includes(duration) || (body.durationMin!==undefined && starts==null)))
      return {error:'請設定開始時間，長度限 30、60、90、120 或 180 分鐘',field:'durationMin',status:400};
    if (body.quote) {
      const q = db.get('SELECT * FROM an_posts WHERE id = ?', body.quote);
      if (!canSee(q,blocks(db),db,now) || q.kind === 'story') return { error: '要引用的貼文無法查看' };
      vis = restrict(vis,q.vis);
      kind = 'quote'; ref = q.id;
    }
    if (body.community) {
      var cmRow = clubCols(db).get('SELECT id, archived_at FROM an_communities WHERE id = ?', body.community);
      if (!cmRow) return { error: '找不到這個社群' };
      if (cmRow.archived_at) return { error: '這個社團已經封存：可以閱讀，但不能再發文。恢復後才能發文。', status: 409 };   // K1
      community = body.community;
    }
    var token = typeof body.operationId === 'string' && /^[a-zA-Z0-9_-]{16,64}$/.test(body.operationId) ? body.operationId : '';
    if (body.operationId!=null && !token) return {error:'送出識別碼無效，請先確認草稿。',status:400};
    var id = token ? 'ap_request_' + token : D.id('ap_');
    if (token) {
      var old = db.get('SELECT * FROM an_posts WHERE id=?', id);
      if (old) {
        var event = old.event && db.get('SELECT title, starts_at, ends_at, prior_event FROM an_events WHERE id=?', old.event);
        if (old.deleted || old.author!==ME || old.text!==text || old.ref!==ref || old.community!==community ||
            old.vis!==(body.event?'public':vis) || !!old.event!==!!body.event ||
            (body.event && (!event || (event.prior_event??null)!==(body.again?.id??null) || event.title!==clip(body.title || text,40) || (event.starts_at == null ? null : Number(event.starts_at))!==starts ||
              (starts!=null && eventWindow(event,now).durationMin!==duration))))
          return {error:'這份草稿已有不同的發布紀錄，請先核對動態。',status:409};
        return {id:id,event:old.event,crisis:J(old.basis,{}).crisis && D.crisis ? D.crisis(text) : '',duplicate:true};
      }
    }
    if (community && !db.get("SELECT 1 FROM an_members WHERE community=? AND account='me'",community))
      return {error:'你已不在這個社群，請重新選擇發布位置。',status:403};
    if (body.event) {
      const conflict=checkSlot(D,community,{durationMin:duration,again:body.again},starts,body.slot);
      if(conflict)return conflict;
      var title = clip(body.title || text, 40);
      ev = D.id('ev_');
      db.run("INSERT INTO an_events(id, title, body, src, ref, actors, spread, created_at, community, starts_at, ends_at, ver, prior_event) VALUES(?,?,?,'user',?,?,0,?,?,?,?,1,?)", ev, title, clip(text, EVT.body), id, JSON.stringify([ME]), now, community, starts, starts==null ? null : starts+duration*60000,body.again?.id??null);
      if (starts != null) putRsvp(db, ev, ME, { state: 'yes', gen: 'user', ver: 1, told: 1 }, now);   // 發起人預設「會到」（你自己的表態，可以改）
      vis = 'public';
    }
    // 說到很難受的貼文：不拿去給角色接話、不按讚（畫面上會給專線），只是好好留著
    var hurt = D.crisis ? D.crisis(text) : '';
    db.run("INSERT INTO an_posts(id, author, kind, text, ref, community, event, gen, basis, vis, created_at) VALUES(?,?,?,?,?,?,?,'user',?,?,?)", id, ME, kind, text, ref, community, ev, hurt ? '{"crisis":1}' : '{}', vis, now);
    log(D, ME, ev ? 'event' : kind === 'quote' ? 'quote' : 'post', ref || community || null, clip(text, 40));
    if (ev && community && !hurt && c.participate)decideEvents(D);
    return { id: id, vis, event: ev, crisis: hurt || '' };
  }
  function remove(D, id) {
    var db = migrate(D.db), p = db.get('SELECT author,event FROM an_posts WHERE id = ?', id);
    if (!p) return { error: '找不到這則貼文' };
    if (p.author !== ME) return { error: '只能刪除自己的貼文', status: 403 };
    db.run('UPDATE an_posts SET deleted = 1 WHERE id = ?', id);
    if (p.event && db.get("SELECT 1 FROM an_events WHERE id=? AND ref=? AND src='user'",p.event,id)) {
      // 沿用軟刪除，移除衍生的城市新聞。活動記錄保留在原表供備份還原。
      db.run("UPDATE an_posts SET deleted=1 WHERE kind='news' AND event=?",p.event);
      db.run("UPDATE an_events SET spread=2 WHERE id=?",p.event);
    }
    return { ok: true };
  }
  function react(D, id, kind, on) {
    var db = migrate(D.db), p = db.get('SELECT * FROM an_posts WHERE id = ?', id);
    if (!canSee(p,blocks(db),db,D.now())) return { error: '這則貼文已經不在了' };
    if (kind !== 'like' && kind !== 'fav') return { error: '不支援的操作' };
    if (on) db.run("INSERT OR IGNORE INTO an_reacts(post, actor, kind, why, created_at) VALUES(?,'me',?,'',?)", id, kind, D.now());
    else db.run("DELETE FROM an_reacts WHERE post = ? AND actor = 'me' AND kind = ?", id, kind);
    if (on && kind === 'like' && Number(db.get('SELECT changes() AS n').n)) { bump(D, ME, p.author, { fam: 0.01 }); log(D, ME, 'like', p.author, ''); }
    var c = counts(db, [id])[id] || {};
    return { likes: c.like || 0, favs: c.fav || 0, liked: !!c.my_like, faved: !!c.my_fav };
  }
  function comment(D, id, body) {
    var db = migrate(D.db), p = db.get('SELECT * FROM an_posts WHERE id = ?', id), text = clip(body && body.text, 300);
    if (!canSee(p,blocks(db),db,D.now())) return { error: '這則貼文已經不在了' };
    if (!text) return { error: '寫點什麼再送出' };
    var rt = body.replyTo || null;
    if (rt && (typeof rt!=='string' || !db.get("SELECT 1 FROM an_comments c WHERE id=? AND post=? AND deleted=0 AND NOT EXISTS (SELECT 1 FROM an_blocks b WHERE b.target=c.author AND b.kind='block')",rt,id)))
      return {error:'原留言無法查看。請重新開啟貼文確認回覆對象。',status:409};
    const token = typeof body.operationId === 'string' && /^[a-zA-Z0-9_-]{16,64}$/.test(body.operationId) ? body.operationId : '';
    if (body.operationId!=null && !token) return {error:'送出識別碼無效，請先確認草稿。',status:400};
    var cid = token ? 'ac_request_'+token : D.id('ac_');
    const receipt=()=>({id:cid,comments:counts(db,[id])[id]?.comments||0});
    if (token) {
      const prior = db.get('SELECT * FROM an_comments WHERE id=?',cid);
      if (prior) return !prior.deleted && prior.post===id && prior.author===ME && prior.text===text && prior.reply_to===rt
        ? {...receipt(),duplicate:true} : {error:'這則留言已有不同的紀錄，請先核對留言。',status:409};
    }
    db.run("INSERT INTO an_comments(id, post, author, reply_to, text, gen, created_at) VALUES(?,?,?,?,?,'user',?)", cid, id, ME, rt, text, D.now());
    bump(D, ME, p.author, { fam: 0.02 });
    log(D, ME, 'comment', p.author, clip(text, 40));
    return receipt();
  }
  function people(D) {
    var db = migrate(D.db), b = blocks(db), fol = {};
    var fme = {};
    db.all("SELECT b FROM an_ties WHERE a = 'me' AND follow = 1").forEach(function (r) { fol[r.b] = 1; });
    db.all("SELECT a FROM an_ties WHERE b = 'me' AND follow = 1").forEach(function (r) { fme[r.a] = 1; });   // TA 追蹤你（訪客預覽挑角色時看得出誰和你互相追蹤）
    return db.all("SELECT * FROM an_accounts WHERE active = 1 AND id <> 'me' ORDER BY mine DESC, kind = 'news' DESC, name").map(function (a) { var v = view(a, true); v.followed = !!fol[a.id]; v.followsMe = !!fme[a.id]; v.block = b[a.id] || ''; return v; });
  }

  // Explicit import of the original community data.
  function v1Day(t) { var d = new Date(t); return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate(); }
  function v1Account(db, id, name, now) {
    if (db.get('SELECT id FROM an_accounts WHERE id = ?', id)) return;
    db.run("INSERT INTO an_accounts(id, kind, tag, name, handle, avatar, bio, interests, style, habit, ai, mine, family, active, created_at, updated_at) VALUES(?,'v1','舊版虛構居民',?,?,NULL,?,'[]','','{}',1,0,0,0,?,?)",
      id, clip(oneLine(name || ''), 20) || '舊版居民', ('v1_' + id.slice(V1.acc.length).replace(/[^a-z0-9_]/gi, '').toLowerCase()).slice(0, 16),
      '舊版 ANGEL.NET 社團裡的虛構居民。這裡只放了 TA 在舊版社團群聊說過的話；TA 不會在新版發文或回覆。', now, now);
  }
  function v1Info(db, cm) {   // 社團頁：這個社團從哪個舊版社團帶來、紀錄串有幾則
    var p = db.get("SELECT id, basis, deleted FROM an_posts WHERE community = ? AND kind = 'v1' AND basis LIKE ? LIMIT 1", cm, V1.like);
    if (!p) return { gone: true };
    var b = J(p.basis, {}), n = db.get("SELECT SUM(CASE WHEN id LIKE 'v1c\\_%' ESCAPE '\\' THEN 1 ELSE 0 END) v, SUM(CASE WHEN id LIKE 'v1c\\_%' ESCAPE '\\' THEN 0 ELSE 1 END) o FROM an_comments WHERE post = ?", p.id) || {};
    return { club: b.club || '', name: b.name || '', at: Number(b.at) || 0, post: p.id, deleted: !!p.deleted, msgs: Number(n.v) || 0, later: Number(n.o) || 0 };
  }
  function importV1(D, src) {
    var db = cdb(D), now = D.now(), c = src && src.club;
    if (!c || typeof c.id !== 'string' || !c.id) return { error: '找不到這個舊版社團', status: 404 };
    if (!c.can) return { error: c.why || '這個舊版社團不能搬', status: 409 };
    var id = v1Id(c.id), pid = V1.post + v1Key(c.id), cur = db.get('SELECT * FROM an_communities WHERE id = ?', id), name = cur ? cur.name : '';
    var t0 = Number(c.at) > 0 && Number(c.at) <= now ? Number(c.at) : now;
    if (!cur) {
      if ((Number((db.get("SELECT COUNT(*) n FROM an_communities WHERE owner = 'me' AND archived_at IS NULL") || {}).n) || 0) >= CLUB_LIM.open)
        return { error: '你建立的社團最多同時開著 ' + CLUB_LIM.open + ' 個：先封存一個再搬（封存的都還在，可以恢復）', status: 409 };
      var base = clip(oneLine(c.name || ''), CLUB_LIM.name) || '舊版社團', taken = function (n) { return !!db.get("SELECT id FROM an_communities WHERE owner = 'me' AND archived_at IS NULL AND name = ?", n); };
      name = taken(base) ? clip(base, CLUB_LIM.name - 4) + '（舊版）' : base;
      if (taken(name)) return { error: '你已經有開著的社團叫「' + base + '」和「' + name + '」：先把其中一個改名或封存再搬', field: 'name', status: 409 };
      db.run("INSERT INTO an_communities(id, name, topic, about, last_thread, created_at, owner, archived_at) VALUES(?,?,?,?,0,?,'me',NULL)", id, name,
        clip(oneLine(c.topic || ''), CLUB_LIM.topic), clip(oneLine(c.about || ''), CLUB_LIM.about), t0);
      db.run("INSERT OR IGNORE INTO an_members(community, account, how, created_at) VALUES(?,?,'owner',?)", id, ME, now);
    }
    var msgs = (Array.isArray(src.msgs) ? src.msgs : []).filter(function (m) {
      return m && typeof m.id === 'string' && m.id && typeof m.text === 'string' && m.text.trim() && Number(m.at) > 0;
    }).sort(function (x, y) { return x.at - y.at || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0); });
    var post = db.get('SELECT * FROM an_posts WHERE id = ?', pid), revived = false, first = msgs.length ? Math.min(Number(msgs[0].at), now) : t0, b0 = post ? J(post.basis, {}) : {};
    if (!post) db.run("INSERT INTO an_posts(id, author, kind, text, ref, community, event, gen, basis, vis, expires_at, deleted, created_at) VALUES(?,?,'v1','',NULL,?,NULL,'sys','{}','private',NULL,0,?)", pid, ME, id, first);
    else if (post.deleted || post.community !== id) { db.run('UPDATE an_posts SET deleted = 0, community = ? WHERE id = ?', id, pid); revived = !!post.deleted; }
    var added = 0, left = 0;
    msgs.forEach(function (m) {
      var cid = V1.cmt + v1Key(m.id);
      if (db.get('SELECT 1 AS x FROM an_comments WHERE id = ?', cid)) return;
      if (added >= V1.max) { left++; return; }
      var who = ME, gen = 'user';
      if (m.type !== 'user') { who = V1.acc + v1Key(m.who); gen = m.sample ? 'sample' : 'ai'; v1Account(db, who, m.name, now); }
      db.run("INSERT INTO an_comments(id, post, author, reply_to, text, gen, stance, deleted, created_at) VALUES(?,?,?,NULL,?,?,'',0,?)", cid, pid, who, clip(m.text, 500), gen, Math.min(Number(m.at), now));
      added++;
    });
    var s = db.get("SELECT COUNT(*) n, MIN(created_at) a, MAX(created_at) z FROM an_comments WHERE post = ? AND id LIKE 'v1c\\_%' ESCAPE '\\'", pid) || {}, total = Number(s.n) || 0;
    var label = c.name ? clip(oneLine(c.name), 20) : name;
    var text = '舊版社團「' + label + '」的群聊紀錄：' + (total ? total + ' 則訊息（' + v1Day(s.a) + (v1Day(s.a) !== v1Day(s.z) ? '～' + v1Day(s.z) : '') + '），照原本的時間放在留言裡。' : '舊版還沒有任何訊息。') +
      '從舊版 ANGEL.NET 帶入，只有你看得到，不會交給模型。';
    var basis = { from: 'v1', club: c.id, name: label, msgs: total, at: Number(b0.at) || now, last: now, facts: ['舊版社團「' + label + '」的群聊紀錄（' + total + ' 則，時間照原本）'] };
    db.run('UPDATE an_posts SET text = ?, basis = ? WHERE id = ?', text, JSON.stringify(basis), pid);
    return { id: id, name: name, post: pid, created: !cur, revived: revived, added: added, total: total, left: left, duplicate: !!cur && !revived && !added };
  }
  function v1Drop(db, cm) {   // 一個社團：刪紀錄串；沒有後來的貼文和活動就連社團一起拿掉
    var ids = db.all("SELECT id FROM an_posts WHERE community = ? AND kind = 'v1' AND basis LIKE ?", cm, V1.like).map(function (r) { return r.id; }), cmts = 0, later = 0;
    ids.forEach(function (p) {
      var n = db.get("SELECT COUNT(*) n, SUM(CASE WHEN id LIKE 'v1c\\_%' ESCAPE '\\' THEN 0 ELSE 1 END) o FROM an_comments WHERE post = ?", p) || {};
      cmts += Number(n.n) || 0; later += Number(n.o) || 0;
      db.run('DELETE FROM an_reacts WHERE post = ?', p); db.run('DELETE FROM an_comments WHERE post = ?', p); db.run('DELETE FROM an_notes WHERE post = ?', p); db.run('DELETE FROM an_posts WHERE id = ?', p);
    });
    var keep = !!db.get('SELECT 1 AS x FROM an_posts WHERE community = ? LIMIT 1', cm) || (columns(db, 'an_events').indexOf('community') >= 0 && !!db.get('SELECT 1 AS x FROM an_events WHERE community = ? LIMIT 1', cm));
    if (!keep) { db.run('DELETE FROM an_members WHERE community = ?', cm); db.run('DELETE FROM an_communities WHERE id = ?', cm); }
    return { posts: ids.length, comments: cmts, later: later, kept: keep };
  }
  function v1Orphans(db) {   // 沒有任何留言了的 v1: 帳號（還有它的關係、封鎖紀錄）
    var gone = db.all("SELECT a.id FROM an_accounts a WHERE a.kind = 'v1' AND NOT EXISTS (SELECT 1 FROM an_comments c WHERE c.author = a.id) AND NOT EXISTS (SELECT 1 FROM an_posts p WHERE p.author = a.id)").map(function (r) { return r.id; })
      .filter(function (x) { return x.indexOf(V1.acc) === 0; });
    gone.forEach(function (x) { db.run('DELETE FROM an_ties WHERE a = ? OR b = ?', x, x); db.run('DELETE FROM an_blocks WHERE target = ?', x); db.run('DELETE FROM an_accounts WHERE id = ?', x); });
    return gone.length;
  }
  function undoV1(D, id) {   // 社團頁的「移除帶入的紀錄」：只動這一個社團
    var db = cdb(D);
    if (typeof id !== 'string' || id.indexOf(V1.cm) !== 0) return { error: '這個社團不是從舊版帶入的', status: 400 };
    if (!db.get('SELECT id FROM an_communities WHERE id = ?', id)) return null;
    var r = v1Drop(db, id);
    r.accounts = v1Orphans(db); r.id = id;
    return r;
  }
  function rollbackV1(db) {   // 整個搬家回滾：只刪 basis.from = 'v1' 的資料（和只因為它才有的社團、帳號）
    if (!hasTable(db, 'an_posts')) return { communities: 0, posts: 0 };
    clubCols(db);
    var cms = {}, n = 0, posts = 0;
    db.all("SELECT DISTINCT community FROM an_posts WHERE kind = 'v1' AND basis LIKE ?", V1.like).forEach(function (r) { if (r.community) cms[r.community] = 1; });
    db.all("SELECT id FROM an_communities WHERE id LIKE 'cm\\_v1\\_%' ESCAPE '\\'").forEach(function (r) { cms[r.id] = 1; });
    Object.keys(cms).forEach(function (cm) { var r = v1Drop(db, cm); posts += r.posts; if (!r.kept) n++; });
    return { communities: n, posts: posts, accounts: v1Orphans(db) };
  }

  return {
    community, join, editClub, archiveClub, chooseWorld, checkIn, clubSlots, event: eventOf,
    reschedule, rsvp, block, follow, spacePreview, setVis, setSpace, importLegacy, pinPost,
    rollbackSpace, setProf, rollbackProf, notes, readNotes, events, write, remove, react, comment,
    people, importV1, undoV1, rollbackV1
  };
}
