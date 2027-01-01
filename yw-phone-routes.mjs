// Per-router phone services. The host still owns the session, memory,
// permissions and shared calendar. Reading the module starts no work.
export const inputs = "AM BNA BY Dv Eb Fs Go Ib LiA Lo Mg NiA No OkA Q7 QS Qh Rt S3 SQ SiA Sx UtA VkA Wo Ye Ze ZkA _1 _o ac aq ba bg biA cnA cu dE eM fg fkA io jkA ki lJ mGA mQ ms oi om ot pi qhA readFileEpoch sm st su tm u7 uY viA w7 wGA wi xiA ywAnD ywAutoOff ywBurstCurrent ywClubHours ywCplData ywCplLive ywCplStart ywEventBridge ywFeedCursor ywHidAuth ywKinRomRe ywLifeCalendar ywLifeShareKey ywMP ywMemoryReady ywMindThread ywMomentAuthor ywRelFeedOff ywRelOf ywSessionOwner ywSoulPermission ywTodoStore ywTpAccess ywTpAllAi ywTpDay ywTpHistory ywTpHoldBooks ywTpLabels ywTpLinkStamp ywTpLinks ywTpOffers ywTpPick ywTpRole ywTpSchedSrc ywTpSetAllowed ywVisiblePosts ywWeekPlan zA";
export function create(A, {AM, BNA, BY, Dv, Eb, Fs, Go, Ib, LiA, Lo, Mg, NiA, No, OkA, Q7, QS, Qh, Rt, S3, SQ, SiA, Sx, UtA, VkA, Wo, Ye, Ze, ZkA, _1, _o, ac, aq, ba, bg, biA, cnA, cu, dE, eM, fg, fkA, io, jkA, ki, lJ, mGA, mQ, ms, oi, om, ot, pi, qhA, readFileEpoch, sm, st, su, tm, u7, uY, viA, w7, wGA, wi, xiA, ywAnD, ywAutoOff, ywBurstCurrent, ywClubHours, ywCplData, ywCplLive, ywCplStart, ywEventBridge, ywFeedCursor, ywHidAuth, ywKinRomRe, ywLifeCalendar, ywLifeShareKey, ywMP, ywMemoryReady, ywMindThread, ywMomentAuthor, ywRelFeedOff, ywRelOf, ywSessionOwner, ywSoulPermission, ywTodoStore, ywTpAccess, ywTpAllAi, ywTpDay, ywTpHistory, ywTpHoldBooks, ywTpLabels, ywTpLinkStamp, ywTpLinks, ywTpOffers, ywTpPick, ywTpRole, ywTpSchedSrc, ywTpSetAllowed, ywVisiblePosts, ywWeekPlan, zA}) {

function VhA(e, A, t) {
  if (!e || typeof e != "object" || Array.isArray(e)) return null;
  const i = e, n = [];
  for (const r of Array.isArray(i.memos) ? i.memos : []) {
    if (!r || typeof r != "object") continue;
    const g = No(r.title, t.maxMemoTitle), I = qhA(r.body, t.maxMemoBody);
    if (g && I && n.push({ title: g, body: I }), n.length >= t.memosMax) break;
  }
  const s = [];
  for (const r of Array.isArray(i.searches) ? i.searches : []) {
    const g = No(typeof r == "object" && r ? r.q : r, t.maxSearch);
    if (g && !s.includes(g) && s.push(g), s.length >= t.searchesMax) break;
  }
  const a = [];
  for (const r of Array.isArray(i.playlist) ? i.playlist : []) {
    if (!r || typeof r != "object") continue;
    const g = r, I = No(g.title, t.maxSongTitle);
    if (!I) continue;
    const C = No(g.artist, t.maxArtist);
    if (a.push({ title: I, ...C ? { artist: C } : {}, why: No(g.why, t.maxWhy) }), a.length >= t.songs) break;
  }
  return n.length < t.memosMin || s.length < t.searchesMin || a.length < t.songs ? null : { date: A, memos: n, searches: s, playlist: a };
}

function AfA(e) {
  return e === "romance" ? "searches 是搜尋紀錄，要洩漏角色沒說出口的心思（例：「怎麼知道對方喜不喜歡我」），也混幾條日常的。" : "searches 是搜尋紀錄，洩漏角色對對方的掛念與關心（例：「怎麼安慰工作很累的人」），也混幾條日常的；不要有任何戀愛、曖昧的內容。";
}

function efA(e, A, t) {
  if (!e) return true;
  const i = Date.parse(`${e}T00:00:00Z`), n = Date.parse(`${A}T00:00:00Z`);
  return !Number.isFinite(i) || !Number.isFinite(n) ? true : (n - i) / 864e5 >= t.clueEveryDays;
}

function tfA(e, A, t, i) {
  const { full: n, low: s, chargeMin: a } = i.battery, r = S3(A), I = (S3(t) - r + 1440) % 1440 || 1440, C = ((e % 1440 + 1440) % 1440 - r + 1440) % 1440;
  if (C < I) return Math.round(n - (n - s) * (C / I));
  const B = C - I;
  return Math.round(Math.min(n, s + (n - s) * (B / Math.max(1, a))));
}

function ifA(e, A) {
  return A.wallpapers.length ? A.wallpapers[w7(e) % A.wallpapers.length] : "";
}

function ywTpClosed(e,id) {
  const ch=zA(e.db,id);
  if (!ch || !ywBurstCurrent(e)) return null;
  const privacy=ac(e,id,"phone");
  if (!privacy.locked) return null;
  const n=Mg(e,id), two=v=>String(v).padStart(2,"0"), routine=lJ([],ch.data.routine);
  return {character:{id,name:ch.name,avatar:ch.avatar},clock:two(n.getHours())+":"+two(n.getMinutes()),
    date:Ye(n),battery:tfA(n.getHours()*60+n.getMinutes(),routine.end,routine.start,e.data.tuning.phone),
    wallpaper:ifA(id,e.data.tuning.phone),privacy,apps:[],day:null,schedule:null};
}

function $S(e, A) {
  return e >= A.mutualOpenStage;
}

function gkA(e, A, t, i) {
  return A && !$S(t, i) ? e : A ? { ...e, mutualOpen: true, value: 0, armed: true } : { ...e, mutualOpen: false };
}

function IkA(e = "romance") {
  return e === "bond" ? "你們說好了手機互相不設防。自然地說一句你很安心，以後有什麼都可以直接看、直接問。" : "你們說好了互相開放手機。自然地說一句你其實也好奇過對方的日記，現在這樣比較安心。";
}

function ckA(e) {
  const A = new Date(e.getFullYear(), e.getMonth(), e.getDate()), t = (A.getDay() + 6) % 7;
  A.setDate(A.getDate() - t + 3);
  const i = new Date(A.getFullYear(), 0, 4), n = 1 + Math.round(((A.getTime() - i.getTime()) / 864e5 - 3 + (i.getDay() + 6) % 7) / 7);
  return `${A.getFullYear()}-W${String(n).padStart(2, "0")}`;
}

function CkA(e, A) {
  for (const t of A.placeWords) if (t.words.some((i) => i && e.includes(i))) return t.place;
  return A.defaultPlace;
}

function MiA(e, A, t) {
  const i = A.getHours() * 60 + A.getMinutes(), n = [...e].filter((a) => /^\d{1,2}:\d{2}$/.test(a.time)).sort((a, r) => Qh(a.time) - Qh(r.time)), s = [];
  for (let a = 0; a < n.length; a++) {
    const r = n[a], g = Qh(r.time);
    if (g > i) break;
    const I = n[a + 1], C = Math.max(g, Math.min(i, I ? Qh(I.time) : i)), B = (r.place ?? "").trim() || CkA(r.activity, t), c = s[s.length - 1];
    c && c.place === B ? (c.to = Dv(C), c.minutes = C - Qh(c.from)) : s.push({ place: B, from: Dv(g), to: Dv(C), minutes: C - g, activity: r.activity });
  }
  return s;
}

function ukA(e, A) {
  const t = [...new Set(e)].sort(), i = [];
  for (const n of t) {
    let s = { x: 0.5, y: 0.5 };
    for (let a = 0; a < 24; a++) {
      const r = AM(`${n}#${a}`), g = { x: 0.1 + (r & 65535) / 65535 * 0.8, y: 0.1 + (r >>> 16 & 65535) / 65535 * 0.8 };
      if (s = g, i.every((I) => Math.hypot(I.x - g.x, I.y - g.y) >= A.minSpacing)) break;
    }
    i.push({ place: n, x: Number(s.x.toFixed(4)), y: Number(s.y.toFixed(4)) });
  }
  return i;
}

function BkA(e, A) {
  const i = ukA(e.map((n) => n.place), A).map((n) => ({ ...n, minutes: e.filter((s) => s.place === n.place).reduce((s, a) => s + a.minutes, 0) }));
  return { nodes: i, path: e.map((n) => i.findIndex((s) => s.place === n.place)) };
}

function EkA(e, A, t) {
  const i = ckA(A.date);
  if (t.anomaly.maxPerWeek < 1 || A.lastWeek === i || !e.length || !t.anomaly.swaps.length || A.rand() >= t.anomaly.chancePerDay) return null;
  const n = e.filter((g) => t.anomaly.coverWords.some((I) => g.activity.includes(I))), s = n.length ? n[n.length - 1] : e[e.length - 1], a = t.anomaly.swaps.filter((g) => g.place !== s.place);
  if (!a.length) return null;
  const r = a[Math.min(a.length - 1, Math.floor(A.rand() * a.length))];
  return { week: i, at: s.from, saidActivity: s.activity, saidPlace: s.place, shownPlace: r.place, truth: r.truth };
}

function QkA(e, A) {
  return A ? e.map((t) => t.from === A.at ? { ...t, place: A.shownPlace } : t) : e;
}

function mkA(e, A) {
  const t = `${e?.incomeTier ?? ""}${e?.spending ?? ""}`;
  for (const i of A.tiers) if (i.words.some((n) => n && t.includes(n))) return i.factor;
  return A.defaultFactor;
}

function pkA(e, A) {
  const t = typeof e == "number" && e < A.lowValence;
  return dE(A.revengeChance * (t ? A.revengeFactor : 1), 0, 1);
}

function wkA(e, A) {
  const t = eM(`ledger:${e.characterId}:${e.date}`), i = dE(A.min + Math.floor(t() * (A.max - A.min + 1)), A.min, A.max), n = mkA(e.economy, A), s = new Set(e.stops.map((g) => g.place)), a = [...A.templates].map((g) => ({ tp: g, k: t() - (g.places.some((I) => s.has(I)) ? 1 : 0) })).sort((g, I) => g.k - I.k).map((g) => g.tp), r = [];
  for (const g of a.slice(0, i)) {
    const I = e.stops.find((B) => g.places.includes(B.place)), C = I ? I.from : `${String(dE(g.hour, 0, 23)).padStart(2, "0")}:${String(Math.floor(t() * 6) * 10).padStart(2, "0")}`;
    r.push({ time: LiA(C), place: I?.place ?? g.place, amount: dE(Math.round(g.base * n * (0.7 + t() * 0.6)), A.minAmount, A.maxAmount), purpose: g.purpose });
  }
  if (A.revenge.length && t() < pkA(e.valence, A)) {
    const g = A.revenge[Math.floor(t() * A.revenge.length)], I = { time: "21:30", place: g.place, amount: dE(Math.round(g.base * n * (0.8 + t() * 0.6)), A.minAmount, A.maxAmount), purpose: g.purpose, revenge: true };
    r.length >= A.max ? r[r.length - 1] = I : r.push(I);
  }
  return r.sort((g, I) => g.time.localeCompare(I.time));
}

function ykA(e, A) {
  const t = Array.isArray(e) ? e : e && typeof e == "object" && Array.isArray(e.ledger) ? e.ledger : null;
  if (!t) return null;
  const i = [];
  for (const n of t) {
    if (!n || typeof n != "object") continue;
    const s = n, a = typeof s.time == "string" ? s.time.trim() : "", r = typeof s.purpose == "string" ? s.purpose.trim().slice(0, A.maxText) : "", g = typeof s.place == "string" ? s.place.trim().slice(0, A.maxText) : "", I = Number(s.amount);
    if (!(!fkA.test(a) || !r || !Number.isFinite(I) || I <= 0) && (i.push({ time: LiA(a), place: g, amount: dE(Math.round(I), A.minAmount, A.maxAmount), purpose: r, ...s.revenge === true ? { revenge: true } : {} }), i.length >= A.max)) break;
  }
  return i.length >= A.min ? i.sort((n, s) => n.time.localeCompare(s.time)) : null;
}

function DkA(e) {
  return e.direction === "from_char" && (e.kind === "transfer" || e.kind === "redpacket") || e.direction === "spend" && e.kind === "order";
}

function bkA(e, A = 5) {
  const t = e.filter((i) => DkA(i) && Number.isFinite(i.amount) && i.amount > 0);
  return { total: t.reduce((i, n) => i + n.amount, 0), count: t.length, recent: [...t].sort((i, n) => n.createdAt - i.createdAt).slice(0, Math.max(0, A)) };
}

function GkA(e, A, t) {
  const i = Array.isArray(e) ? e : e && typeof e == "object" && Array.isArray(e.chats) ? e.chats : null;
  if (!i) return null;
  const n = new Set(A.map((a) => a.name)), s = [];
  for (const a of i) {
    if (!a || typeof a != "object") continue;
    const r = a, g = typeof r.with == "string" ? r.with.trim() : "";
    if (!n.has(g) || !Array.isArray(r.lines)) continue;
    const I = [];
    for (const C of r.lines) {
      if (!C || typeof C != "object") continue;
      const B = C, c = typeof B.text == "string" ? tm(B.text, t.npc.maxLineChars) : "";
      if (!(!c || B.who !== "ta" && B.who !== "npc") && (I.push({ who: B.who, text: c }), I.length >= t.npc.linesMax)) break;
    }
    if (!(I.length < t.npc.linesMin) && (s.push({ with: g, lines: I }), s.length >= t.npc.chatsMax)) break;
  }
  return s.length ? s : null;
}

function UkA(e, A, t, i) {
  if (!e.length) return [];
  const n = eM(`npc:${t}`), s = A || "那個人", a = [[{ who: "npc", text: "最近怎麼樣" }, { who: "ta", text: "還好，老樣子" }, { who: "npc", text: `跟${s}還在聊嗎` }, { who: "ta", text: "嗯，幾乎每天" }, { who: "npc", text: "難怪你最近心情不錯" }, { who: "ta", text: "有那麼明顯嗎" }], [{ who: "ta", text: "問你一件事" }, { who: "npc", text: "說" }, { who: "ta", text: `${s}生日快到了，送什麼好` }, { who: "npc", text: "送對方平常捨不得買的" }, { who: "ta", text: "有道理，我再想想" }], [{ who: "npc", text: "週末要不要出來" }, { who: "ta", text: "可能不行，有事" }, { who: "npc", text: "又是工作？" }, { who: "ta", text: "嗯，忙完再約" }]], r = Math.min(i.npc.chatsMax, Math.max(i.npc.chatsMin, 1)), g = Math.floor(n() * a.length), I = [];
  for (let C = 0; C < r; C++) {
    const B = e[(Math.floor(n() * e.length) + C) % e.length];
    I.push({ with: B.name, lines: a[(g + C) % a.length].slice(0, i.npc.linesMax).map((c) => ({ who: c.who, text: tm(c.text, i.npc.maxLineChars) })) });
  }
  return I;
}

function JkA(e, A = "romance") {
  return e === "you" ? A === "bond" ? "拍了你" : "偷拍你" : { selfie: "自拍", food: "食物", scenery: "風景" }[e];
}

function YkA(e, A) {
  const t = Array.isArray(e) ? e : e && typeof e == "object" && Array.isArray(e.photos) ? e.photos : null;
  if (!t || !A.gradients.length) return null;
  const i = [];
  for (const n of t) {
    if (!n || typeof n != "object") continue;
    const s = n, a = typeof s.caption == "string" ? NiA(s.caption, A.maxCaption) : "";
    if (!a) continue;
    const r = jkA.includes(String(s.kind)) ? s.kind : "scenery", g = typeof s.gradient == "string" && A.gradients.includes(s.gradient) ? s.gradient : A.gradients[AM(a) % A.gradients.length];
    if (i.push({ kind: r, caption: a, gradient: g }), i.length >= A.max) break;
  }
  return i.length >= A.min ? i : null;
}

function TkA(e, A) {
  if (!A.gradients.length) return [];
  const t = eM(`album:${e.characterId}:${e.date}`), i = e.likes?.length ? e.likes[Math.floor(t() * e.likes.length)] : "", n = e.track === "bond", s = [{ kind: "food", caption: i ? `今天的${i}，拍得不太好看但很好吃` : "午餐，隨手拍的" }, { kind: "scenery", caption: "回家路上的天空，顏色很好看" }, { kind: "selfie", caption: "鏡子前拍了一張，頭髮有點亂" }, { kind: "you", caption: n ? "你低頭看手機的樣子，順手拍下來了" : "你認真說話的樣子，忍不住拍了一張" }, { kind: "scenery", caption: "窗邊的光，下午四點" }, { kind: "food", caption: "路過買的甜點，只剩最後一個" }], a = Math.min(A.max, Math.max(A.min, A.min + Math.floor(t() * (A.max - A.min + 1)))), r = Math.floor(t() * s.length), g = [];
  for (let I = 0; I < a; I++) {
    const C = s[(r + I) % s.length], B = NiA(C.caption, A.maxCaption);
    g.push({ kind: C.kind, caption: B, gradient: A.gradients[AM(B) % A.gradients.length] });
  }
  return g;
}

function _kA(e, A, t) {
  const i = new Date(t);
  return i.setHours(23, 59, 0, 0), MiA(A, i, e.data.tuning.peek.track);
}

// 聯絡人與 App 紀錄共用手機鎖。只讀取本機已經存在的關係與活動，
// 不會開起其他 App、產生日程或對話，也不會把點閱動作寫回角色生活。
function ywTpDirectory(A,id,mode) {
  const db=A.db, ch=zA(db,id);
  if(!ch)return [{error:"找不到這位角色"},404];
  if(!ywMemoryReady(A,id))return [{error:"目前的存檔已變更，請重新開啟手機"},409];
  const privacy=ac(A,id,"phone");
  if(privacy.locked)return [{locked:true,privacy},200];
  const contacts=mode==="contacts", gate=key=>!pi(ch) || QS(key,bg(A,ch,true,false).stage,true);
  if(contacts && !gate("chatlog"))return [{gate:{feature:"chatlog",hint:mQ("chatlog",wi(A,ch))}},200];
  const visible=who=>{
    if(!Ib(who))return false;
    const rel=ywRelOf(A,who);
    return rel.group && !rel.paused && !rel.hidden && !rel.muted;
  };
  const empty=contacts?{contacts:[]}:{items:[]};
  if(!visible(ch))return [empty,200];
  const tables=new Set(db.all("SELECT name FROM sqlite_master WHERE type='table' AND name IN "+
    "('social_friends','an_accounts','an_blocks','an_posts')").map(r=>r.name));
  const blocks=tables.has("an_blocks");
  if(blocks && db.get("SELECT 1 FROM an_blocks WHERE target=?",id))return [empty,200];
  const valid=id=>typeof id==="string" && id.length>0 && id.length<=120;
  if(contacts){
    const sources=new Map();
    function add(peer,source) {
      if(valid(peer) && peer!==id && !sources.has(peer))sources.set(peer,source);
    }
    if(tables.has("social_friends")){
      for(const r of db.all("SELECT a,b FROM social_friends WHERE status='friends' AND (a=? OR b=?) "+
          "ORDER BY updated_at DESC,a,b LIMIT 32",id,id))add(r.a===id?r.b:r.a,"friend");
    }
    const descriptions=new Map();
    for(const r of db.all("SELECT b,description FROM relations WHERE a=? ORDER BY b LIMIT 32",id)){
      add(r.b,"relation");
      descriptions.set(r.b,r.description);
    }
    for(const peer of globalThis.YWAngel?.phonePeers?.(ywEventBridge(A),id)||[])add(peer,"meeting");
    if(!sources.size)return [empty,200];
    const peers=db.all("SELECT id,name,data,kind,created_at FROM characters c WHERE c.id IN (SELECT value FROM json_each(?))"+
      (blocks?" AND NOT EXISTS(SELECT 1 FROM an_blocks b WHERE b.target=c.id)":"")+
      (tables.has("an_accounts")?" AND NOT EXISTS(SELECT 1 FROM an_accounts a WHERE a.id=c.id AND a.active=0)":""),
      JSON.stringify([...sources.keys()]));
    const allowed=new Map();
    for(const row of peers){
      const peer=Q7(row);
      if(!visible(peer))continue;
      const desc=descriptions.get(peer.id);
      if(desc && (ch.data.familyLock || peer.data.familyLock) && (u7(desc) || ywKinRomRe.test(desc)))continue;
      allowed.set(peer.id,{id:peer.id,name:peer.name,createdAt:peer.createdAt});
    }
    const list=[];
    for(const peer of sources.keys()){
      if(allowed.has(peer))list.push(allowed.get(peer));
      if(list.length===32)break;
    }
    const labels=ywTpLabels(ch,list);
    return [{contacts:list.map(p=>({name:labels.get(p.id),source:sources.get(p.id)}))},200];
  }
  // 依本地曆日（今天及前六天），不將存取時間、範本或角色未曾參與的排程算成 App 使用。
  const date=A.now(), now=date.getTime(), start=new Date(now);
  start.setHours(0,0,0,0);start.setDate(start.getDate()-6);
  const since=start.getTime(),items=[];
  function record(app,at) {
    if(Number.isSafeInteger(at) && at>=since && at<=now)items.push({app,at});
  }
  if(gate("feed") && !ywRelFeedOff(A,ch) && !ywHidAuth(A,[id]).has(id)){
    const TP=globalThis.YWTaPhone, shown=TP.postShownSql(!!ch.data.sandbox);
    for(const row of db.all("SELECT created_at FROM posts WHERE author_id=? AND author_type='character' "+
        "AND created_at BETWEEN ? AND ? AND "+shown.sql+" ORDER BY created_at DESC,id DESC LIMIT 32",id,since,now,...shown.args))
      record("moments",row.created_at);
    if(blocks && tables.has("an_posts") && tables.has("an_accounts") && globalThis.YWAngel){
      for(const row of db.all("SELECT p.created_at,p.author,p.kind,p.vis,p.gen FROM an_posts p "+
          "JOIN an_accounts a ON p.author=a.id AND a.active=1 AND a.mine=1 AND a.ai=1 "+
          "WHERE p.author=? AND p.vis='public' AND p.deleted=0 AND p.kind<>'story' AND p.gen IN ('ai','sys') "+
          "AND p.created_at BETWEEN ? AND ? ORDER BY p.created_at DESC,p.id DESC LIMIT 32",id,since,now)){
        if(TP.angelShown(row,globalThis.YWAngel))record("angel",row.created_at);
      }
    }
  }
  if(gate("music") && ywRelOf(A,ch).dm){
    const conv=_1(A,id), settings=conv && db.get("SELECT settings FROM conversations WHERE id=?",conv);
    const history=settings && st(settings.settings,{})?.listenHist;
    if(Array.isArray(history))for(const h of history){
      if(Array.isArray(h?.songs) && h.songs.some(x=>typeof x==="string" && x.trim()))record("music",h.at);
    }
  }
  return [{items:items.sort((a,b)=>b.at-a.at).slice(0,32)},200];
}

// TA 的手機「動態」（GET /api/characters/:id/phone/feed?src=moments|angel(&before=&beforeId=)）→ [回應, 狀態碼]。
// 順序：找不到角色 → 隱私鎖（手機上鎖就只回 locked，不讀任何貼文）→ 養成門檻（WE.feed）→ 讀貼文。tools/device-test/taphone.test.js 直接跑這一段。
// 朋友圈：跟 rtA 同一套（ywFeedCursor＋ywVisiblePosts，封鎖規則照舊），多一個條件只讀模型寫的。沒接上 AI 時的範本（posts.gen='mock'，
//   或加欄位以前寫進去、跟範本句一字不差的；新手教學的角色全部）不是 TA 寫的：不列出，第一頁另外數有幾則（hidden），畫面照實說。
// ANGEL.NET：yw-angel.js 的作者篩選（封鎖的不回、靜音的照列），只列公開訪客看得到的（feed 的 as:'public'＝YWAngel.allows，和 ANGEL.NET 同一套）、來源認得的（YWTaPhone.angelShown）。
function ywTpFeed(A, id, q) {
  const ch = zA(A.db, id), TP = globalThis.YWTaPhone;
  if (!ch) return [{ error: "找不到這位角色" }, 404];
  const pv = ac(A, id, "phone");
  if (pv.locked) return [{ locked: true, privacy: pv }, 200];
  if (pi(ch) && !ba(A, id, "feed")) return [{ gate: { feature: "feed", hint: mQ("feed", wi(A, ch)) } }, 200];
  const src = q("src") === "angel" ? "angel" : "moments", lim = 20, before = Math.max(0, Number(q("before")) || 0), beforeId = String(q("beforeId") || "").slice(0, 120);
  if (src === "moments") {
    // 你把 TA 拉黑了、TA 封鎖了你、取消關注、隱藏、刪除好友：朋友圈本來就看不到 TA，照實說原因（不是錯誤）
    if (ywRelFeedOff(A, ch)) return [{ src, off: TP.feedWhy(ch.data, A.now().getTime()) || { why: "off" }, posts: [], next: null }, 200];
    const shown = TP.postShownSql(!!ch.data.sandbox), [cond, vals] = ywFeedCursor(before || void 0, before && beforeId ? beforeId : void 0);
    cond.push("author_type = 'character' AND author_id = ?", shown.sql); vals.push(id, ...shown.args);
    const rows = ywVisiblePosts(A, cond, vals, lim + 1), more = rows.length > lim, page = rows.slice(0, lim), last = page[page.length - 1];
    const hidden = before ? null : Number(A.db.get(`SELECT COUNT(*) n FROM posts WHERE author_type = 'character' AND author_id = ? AND NOT ${shown.sql}`, id, ...shown.args)?.n) || 0;
    return [{ src, hidden, posts: page.map((p) => ({
      id: p.id, text: p.content, at: p.createdAt, likes: p.likes.length, comments: p.comments.length, gen: "ai", genLabel: "AI 生成",
      images: (Array.isArray(p.images) ? p.images : []).filter((u) => typeof u == "string" && /^(https:\/\/|data:image\/|\/uploads\/[\w.-]+$)/.test(u)).slice(0, 3)
    })), next: more && last ? { before: last.createdAt, beforeId: last.id } : null }, 200];
  }
  const N = globalThis.YWAngel;
  if (!N) return [{ error: "ANGEL.NET 還沒載入完成，重新整理一次再試" }, 503];
  if (!Ib(ch)) return [{ src, none: "memorial", account: null, posts: [], next: null }, 200];   // 紀念的角色不會有 ANGEL.NET 帳號
  try {
    const D = ywAnD(A), r = N.feed(D, { author: id, as: "public", limit: lim, before, beforeId }), acc = D.db.get("SELECT id, handle, active FROM an_accounts WHERE id = ?", id), blk = D.db.get("SELECT kind FROM an_blocks WHERE target = ?", id);
    if (r.error) return [{ error: r.error }, r.status || 400];
    // 可見範圍和 ANGEL.NET 同一套規則（YWAngel.allows）：as:"public"＝沒有和 TA 互相追蹤的人看到的，在 SQL 的 LIMIT 之前就篩掉；
    // angelShown 再擋認不得的來源（也問同一個 seenBy）。翻頁照 ANGEL.NET 自己的游標
    return [{ src, account: acc ? { id: acc.id, handle: "@" + acc.handle, active: !!acc.active } : null, block: blk ? blk.kind : null, posts: r.posts.filter((p) => TP.angelShown(p, N)).map((p) => ({
      id: p.id, kind: p.kind, text: p.text, at: p.at, likes: p.likes, comments: p.comments, gen: p.gen, genLabel: p.genLabel, basis: p.basis || "",
      quote: p.quote ? p.quote.gone ? { gone: true } : { text: p.quote.text, name: p.quote.author ? p.quote.author.name : "" } : null
    })), next: r.more ? { before: r.more, beforeId: r.moreId } : null }, 200];
  } catch (er) {
    return console.error("[taphone feed]", er), [{ error: "ANGEL.NET 暫時出了點問題，等一下再試" }, 500];
  }
}

// A borrowed phone can show the existing calendar. Comparing a routine
// requires standing access and a current, visible simulation. The stamp
// binds the open calendar to this profile and incarnation, not a name.
function ywTpHoursKey(e,ch) {
  if (!ch || !Ib(ch) || ch.data?.sandbox || ch.data.privacyLock?.phone!==false ||
      !Number.isSafeInteger(ch.createdAt) || !ywMemoryReady(e,ch.id) ||
      ac(e,ch.id,"phone").enabled || !ba(e,ch.id,"schedule") ||
      !ywMomentAuthor(e,ch.id) || ch.data.activeness===0 || ch.data.proactiveDailyCap===0 ||
      ywSoulPermission(e,ch)!=="running" || ywAutoOff(ch,"share")) return null;
  const r=ywRelOf(e,ch);
  if (r.hidden || r.muted || r.paused || !r.group) return null;
  return Lo.createHash("sha256").update(JSON.stringify([readFileEpoch(),Go(e),ywSessionOwner(),
    ch.id,ch.createdAt,ch.name,ch.data.timezone||null])).digest("hex");
}

// The phone, social calendar and private reminder all re-evaluate the
// same sources at the point of use. Only the time projection leaves here.
function ywTpReadHours(e,id,p,{phoneStarts,nextPhoneHalfHour},current) {
  const ch=zA(e.db,id);
  if (p.key!==ywTpHoursKey(e,ch)) throw Error("blocked");
  if (typeof globalThis.YWTaskList?.meetingMinutes!=="function" ||
      typeof globalThis.YWAngel?.roleCommitments!=="function") throw Error("calendar_unavailable");
  const now=e.now().getTime(), first=nextPhoneHalfHour(now);
  const local=Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (!Number.isSafeInteger(now) || !local) throw Error("calendar_unavailable");
  const hours=ywClubHours(e,id,first,48,new Map(),undefined,
    (list,day)=>["ai","once","weekly"].includes(ywTpSchedSrc(e,ch,list,day)));
  if (!hours || hours.born!==ch.createdAt) throw Error("blocked");
  const bridge=ywEventBridge(e);
  bridge.canCompare=who=>who===id && bridge.current() && current() && !ac(e,id,"phone").enabled;
  const social=globalThis.YWAngel.roleCommitments(bridge,id,first,first+864e5,ch.createdAt,{overlap:true});
  if (social?.overflow) throw Error("calendar_unavailable");
  // This reader belongs to a single foreground request. Neither the
  // character nor a social bridge can request the user's calendar.
  const starts=phoneStarts({
    first, minutes:p.minutes, cells:hours.cells, events:social?.items||[],
    // User-owned tasks and plans are checked only with personal opt-in.
    role:q=>ywLifeCalendar(e,{...q,char:id,src:"date,reminder",busyOnly:true}),
    personal:p.personal?q=>ywLifeCalendar(e,{...q,busyOnly:true}):null
  });
  const formats=new Map();
  const time=(at,zone)=>{
    const d=Fs(new Date(at),zone,formats,true);
    return {date:d.toISOString().slice(0,10),time:d.toISOString().slice(11,16),
      offset:(d.getTime()-at)/60000};
  };
  const slots=starts.map(s=>({
    role:[time(s.start,ch.data.timezone),time(s.end,ch.data.timezone)],
    device:[time(s.start,local),time(s.end,local)],basis:s.basis,allDay:s.allDay
  }));
  if (!current() || local!==Intl.DateTimeFormat().resolvedOptions().timeZone ||
      p.key!==ywTpHoursKey(e,zA(e.db,id)))throw Error("blocked");
  // Return only times, basis and boolean flags. No reason for a conflict.
  return {now,first,zone:local,starts,view:{minutes:p.minutes,personal:p.personal,slots,
    club:!!social?.sources.includes("club"),world:!!social?.sources.includes("world"),
    validFor:Math.min(120000,first-now)}};
}

function ywTpHoldBook(e,engine) {
  let book=ywTpHoldBooks.get(e.db);
  if (!book) {
    book=engine.phoneHolds({clock:Date.now,uuid:()=>globalThis.crypto.randomUUID(),
      hash:s=>Lo.createHash("sha256").update(s).digest("hex")});
    ywTpHoldBooks.set(e.db,book);
  }
  return book;
}

async function ywTpHours(e,id,c,reserve=false) {
  c.header("Cache-Control","private, no-store");
  const db=e.db, epoch=Go(e), revision=readFileEpoch(), owner=ywSessionOwner(), signal=c.req.raw.signal;
  const current=()=>!signal.aborted && !document.hidden && revision===readFileEpoch() &&
    db===e.db && epoch===Go(e) && owner===ywSessionOwner() && ywMemoryReady(e,id);
  const blocked=()=>c.json({error:"查看權限或角色已變更，請重開行事曆。"},409);
  if (!current()) return blocked();
  const p=await c.req.json().catch(()=>null);
  const prepare=!reserve && p?.personal===true && p?.hold===true;
  if (!reserve && (!p || typeof p.personal!=="boolean" || ![30,60,90,120].includes(p.minutes) ||
      typeof p.key!=="string" || !/^[a-f0-9]{64}$/.test(p.key) || Object.keys(p).length!==(prepare?4:3)))
    return c.json({error:"請重新選擇時長與比對範圍。"},400);
  if (!current()) return blocked();
  try {
    const [availability,notes]=await Promise.all([
      import("./os/agenda-availability.mjs"),
      reserve||prepare ? import("./os/agenda-holds.mjs") : null
    ]);
    if (!current()) return blocked();
    if (reserve) {
      const book=ywTpHoldBook(e,notes);
      return c.json(book.request({
        id, tasks:ywTodoStore(e),
        writable:()=>globalThis.ywLock?.writable?.()!==false,
        allowed:key=>current() && key===ywTpHoursKey(e,zA(e.db,id)),
        compare:(key,minutes)=>ywTpReadHours(e,id,{key,minutes,personal:true},availability,current)
      },p));
    }
    const result=ywTpReadHours(e,id,p,availability,current);
    if (prepare && result.view.slots.length) {
      const offer=ywTpHoldBook(e,notes).offer(id,p.key,result);
      return c.json({...result.view,offer});
    }
    return c.json(result.view);
  } catch (err) {
    if (err?.message==="invalid")return c.json({error:"請從空檔清單選擇一個時段。"},400);
    if (err?.message==="existing")return c.json({error:"這段時間曾存為待辦，請到待辦確認。"},409);
    if (err?.message==="blocked" || !current())return blocked();
    return c.json({error:reserve?"無法確認這個空檔，請檢查私人待辦後再查一次。":"無法完整核對作息和行事曆，請稍後再試。"},409);
  }
}

// TA 的手機「行事曆」（GET /api/characters/:id/phone/calendar?month=YYYY-MM(&together=YYYY-MM-DD)）→ [回應, 狀態碼]（2026-12-17，T2）。
// 順序跟動態一樣：找不到角色 → 隱私鎖（手機上鎖只回 locked，不讀任何行程、待辦、計畫）→ 養成門檻（跟日程同一個 schedule）→ 讀。
// 跟 TA 有關的都讀共用的行事曆 ywLifeCalendar（char=TA），不再自己查一次：TA 排好的行程、TA 的生日、你們的紀念日、TA 答應的提醒、
//   你們約好的約會、TA 幫你記的待辦、你請 TA 盯的計畫（plans 本來就是你和 TA 約好的，照舊列）。
// 只屬於你的：你自己記的待辦，要你開著「讓 TA 知道你的行程」（yw:lifeShare 的 todos，YWTaPhone.shareOf 讀，舊的布林值、W1 的
//   { todos }、之後多 plans／journal／mood 的格式都認得）才列；關著就一件都不讀進來。你的生日照列（TA 本來就知道）。
//   別的角色幫你記的待辦永遠不列（跟 list_todos 的 ywTodosFor 一樣）。
// 共用的行事曆沒有的（去過的約會、一起聽、TA 寫日記的日子、情侶空間、認識第 N 天）照舊由 YWTaPhone.calendar 整理。
// 前後多讀一天：TA 在別的時區時，TA 那邊的這個月比你這邊早或晚一天（行程照 TA 那邊的日期排）。唯讀：不寫資料、不叫模型。
// tools/device-test/taphone.test.js 直接跑這一段（加上真的 ywLifeCalendar）。
function ywTpCalendar(A, id, q) {
  const ch = zA(A.db, id), TP = globalThis.YWTaPhone;
  if (!ch) return [{ error: "找不到這位角色" }, 404];
  const pv = ac(A, id, "phone");
  if (pv.locked) return [{ locked: true, privacy: pv }, 200];
  const tr = wi(A, ch);
  if (pi(ch) && !ba(A, id, "schedule")) return [{ gate: { feature: "schedule", hint: mQ("schedule", tr) } }, 200];
  const compare = q("clock") === "role", zone = ch.data.timezone || null;
  const formats = new Map(), pad = n => String(n).padStart(2, "0");
  // Store no zone names, raw instants, location or contact detail in
  // a calendar row. Both civil dates come from the same UTC minute.
  const stamp = ms => {
    const minute = Math.floor(ms / 60000) * 60000, actual = new Date(minute);
    const role = Fs(actual, zone, formats, true);
    const wall = { date:role.toISOString().slice(0,10), time:role.toISOString().slice(11,16) };
    if (compare) wall.clock = {
      date:Ye(actual), time:pad(actual.getHours()) + ":" + pad(actual.getMinutes()),
      here:-actual.getTimezoneOffset(), there:Math.round((role.getTime() - minute) / 60000)
    };
    return wall;
  };
  const now = A.now().getTime();
  let roleDay;
  try { roleDay = stamp(now).date; }
  catch {
    if (compare) return [{error:"無法辨識角色的時區，請先確認角色設定。"},409];
  }
  const today = roleDay || Ye(Mg(A, id)), mq = String(q("month") || ""), month = TP.monthOf(mq) ? mq : today.slice(0, 7), mo = TP.monthOf(month);
  // UTC+14 and UTC-12 can be two civil days apart.
  const padDays = compare ? 2 : 1;
  const from = month === "1900-01" ? mo.first : TP.addDays(mo.first, -padDays);
  const to = month === "2999-12" ? mo.last : TP.addDays(mo.last, padDays);
  const share = TP.shareOf(A.db.getSetting(ywLifeShareKey, null));
  const life = ywLifeCalendar(A, { from, to, char: id, all: true });
  if (life.error) return [{ error: life.error }, life.status];
  const mine = ywLifeCalendar(A, { from, to, omitNoteTasks: true, src: share.todos ? "todo,birthday" : "birthday", all: true });
  if (mine.error) return [{ error: mine.error }, mine.status];
  const own = mine.items.filter((it) => it.who === "user" && !it.char && !it.ref?.day && (it.src === "birthday" || (share.todos && it.src === "todo" && it.ref?.by === "user")));
  const conv = _1(A, id), tq = String(q("together") || ""), dl = ac(A, id, "diary"), dOpen = cnA(A, id), memo = ch.kind === "memorial";
  let couple = null;
  try {
    const live = ywCplLive(A, id);   // 情侶空間：能用才列（門檻跟情侶空間自己一樣，每次重算）
    if (live) { const d = ywCplData(live.row); couple = { start: ywCplStart(live.row, d), dates: d.dates }; }
  } catch {
    couple = null;
  }
  const diary = { shown: !dl.locked && dOpen, why: dl.locked ? "privacy" : dOpen ? "" : "stage", hint: !dl.locked && !dOpen ? mQ("diary", tr) : "" };
  // A temporary diary grant also controls the calendar's per-day marker.
  // Send only the deadline needed to clear that visibility on expiry.
  if (diary.shown && dl.enabled && Number.isSafeInteger(dl.until)) diary.until = dl.until;
  const r = TP.calendar(A.db, {
    id, month, today, convId: conv, name: ch.name, track: tr,
    life: { items: life.items.filter((it) => !it.ref?.couple).concat(own), notes: life.notes },   // 情侶空間的日子由 couple 給，不重複
    // Only the unlocked phone gets this role's filtered event list. Do not
    // add these rows to the player's calendar or any external ICS export.
    social: globalThis.YWAngel?.roleAgenda ? (from,to)=>globalThis.YWAngel.roleAgenda(ywEventBridge(A),id,from,to) : null,
    socialClock: roleDay ? stamp : null,
    clock: compare ? stamp : null,
    scene: (sid) => { const s = SQ(A, sid); return s ? cu(s, tr).name : ""; },
    // 認識（在一起）第 N 天跟 os/bond.js 一樣；紀念的角色不算「認識」的日子
    met: memo || !ch.createdAt ? "" : Ye(new Date(Number(ch.createdAt))), together: !memo && /^\d{4}-\d{2}-\d{2}$/.test(tq) && tq >= "1950-01-01" && tq <= Ye(A.now()) ? tq : "",
    couple, diary
  });
  return [{ ...r, ...(q("hours")==="1" ? {hoursKey:ywTpHoursKey(A,ch)} : {}), ...(compare ? {clock:"role"} : {}), today, conversationId: conv, diary, share: { todos: share.todos, saved: share.saved }, truncated: !!(life.next || mine.next), ai: A.llm.get({ characterId: id }).name !== "mock" }, 200];
}

function ywTpExtraRow(e, A, t) {
  const o = viA(e, A.id, t);
  return o && typeof o == "object" ? { ...o, src: ywTpExtraSrc(e, A, o) } : null;
}

function ywTpExtraSrc(e, A, o) {
  const s = o.src;
  if (s && typeof s == "object" && ["npc", "ledger", "photos"].every((k) => s[k] === "ai" || s[k] === "template")) return { npc: s.npc, ledger: s.ledger, photos: s.photos };
  const i = e.data.tuning.peek, u = ot(e.db), g = A.data.circle ?? [];
  let rerun = null;
  try {
    rerun = { npc: g.length ? UkA(g, A.data.speech?.callUser || u.nickname || u.name || "", `${A.id}:${o.date}`, i.aichat) : [], photos: TkA({ characterId: A.id, date: o.date, likes: A.data.likes ?? [], track: o.track || wi(e, A) }, i.album), ledger: null };
  } catch {
    rerun = null;
  }
  return globalThis.YWTaPhone.extraSrc(o, { rerun, purposes: [...i.ledger.templates, ...i.ledger.revenge].map((x) => x.purpose) });
}

async function WkA(e, A, t, opt = {}) {
  const n0 = Ye(t), pre = ywTpExtraRow(e, A, n0);
  if (pre && (!opt.regen || ywTpAllAi(pre))) return pre;
  return globalThis.YWTaPhone.once(e.db, `phone-extra:${A.id}:${n0}`, async () => {
  opt.guard.check();
  const old = ywTpExtraRow(e, A, n0);
  if (old && (!opt.regen || ywTpAllAi(old))) return old;
  const i = e.data.tuning.peek, n = n0, s = ot(e.db), a = A.data.speech.callUser || s.nickname || s.name || "", r = wi(e, A), g = A.data.circle ?? [], I = await Wo(e, A.id, t, {signal:opt.guard.signal});
  opt.guard.check();
  const C = _kA(e, I, t), B = su(e, A.id);
  let c = null, E = null, d = null;
  const f = e.llm.get({ characterId: A.id });
  if (f.name !== "mock") try {
    const y = B ? B.valence < i.ledger.lowValence : false, S = g.map((x) => `${x.name}（${x.role}${x.personaLine ? `，${x.personaLine}` : ""}）`).join("、"), b = await f.stream({ signal:opt.guard.signal, purpose: "task", tag: "phone", maxTokens: 1800, system: `你在替小說角色寫「他手機裡今天的生活痕跡」：和身邊的人的對話、今天的花費、相簿裡的照片。要像真人的手機，瑣碎、具體、有生活感。${oi(e, "使用者")}只輸出 JSON。`, messages: [{ role: "user", content: `角色：${A.name}
和對方的關係：${A.data.relation || "很親近的人"}
職業：${A.data.occupation ?? "未知"}
性格：${A.data.persona}
${A.data.likes?.length ? `喜歡：${A.data.likes.join("、")}
` : ""}對方：${a || "對方"}
日期：${n}
今天的行程：${I.map((x) => `${x.time} ${x.activity}`).join("；") || "（沒有）"}
${y ? `今天心情有點低落。
` : ""}${g.length ? `身邊的人：${S}
` : ""}
輸出：{${g.length ? '"chats":[{"with":"身邊的人的名字","lines":[{"who":"ta 或 npc","text":"…"}]}],' : ""}"ledger":[{"time":"HH:MM","place":"地點","amount":數字,"purpose":"用途"}],"photos":[{"kind":"selfie|food|scenery|you","caption":"一句描述"}]}
` + (g.length ? `- chats ${i.aichat.npc.chatsMin}–${i.aichat.npc.chatsMax} 段，對象只能是上面列的人；每段 ${i.aichat.npc.linesMin}–${i.aichat.npc.linesMax} 句，每句不超過 ${i.aichat.npc.maxLineChars} 個字；who 是 "ta"（${A.name}）或 "npc"（對方）。可以聊日常，也可以提到${a || "對方"}。
` : "") + `- ledger ${i.ledger.min}–${i.ledger.max} 筆今天的花費（單位：元），時間和地點要和行程對得上${y ? '；心情低落，可以有一筆衝動消費（加上 "revenge":true）' : ""}。
- photos ${i.album.min}–${i.album.max} 張，只要文字描述（不超過 ${i.album.maxCaption} 個字）；${r === "bond" ? "不要有戀愛的意味。" : "可以有一張是拍對方的。"}` }], mock: { kind: "extract" } }), L = ms(b);
    L && typeof L == "object" && (c = g.length ? GkA(L.chats, g, i.aichat) : null, E = ykA(L.ledger, i.ledger), d = YkA(L.photos, i.album));
  } catch {
  }
  opt.guard.check();
  const src = { npc: !g.length || c ? "ai" : "template", ledger: E ? "ai" : "template", photos: d ? "ai" : "template" }, why = src.npc === "ai" && src.ledger === "ai" && src.photos === "ai" ? "" : f.name === "mock" ? "no-model" : "failed";
  g.length ? c || (c = UkA(g, a, `${A.id}:${n}`, i.aichat)) : c = [], E || (E = wkA({ characterId: A.id, date: n, stops: C, economy: A.data.economy ?? null, valence: B?.valence ?? null }, i.ledger)), d || (d = TkA({ characterId: A.id, date: n, likes: A.data.likes ?? [], track: r }, i.album));
  const fresh = { date: n, at: e.now().getTime(), npc: c, ledger: E, photos: d, src, why, track: r };
  if (old) {
    const p = globalThis.YWTaPhone.mergeExtra(old, fresh);
    return e.db.run("INSERT OR REPLACE INTO daily(date, kind, ref, data) VALUES(?, 'phone_extra', ?, ?)", n, A.id, JSON.stringify(p)), p;
  }
  const m = EkA(C, { date: t, lastWeek: e.db.getSetting(aq(A.id), null), rand: e.rand }, i.track);
  m && e.db.setSetting(aq(A.id), m.week);
  const p = { ...fresh, anomaly: m };
  return e.db.run("INSERT OR REPLACE INTO daily(date, kind, ref, data) VALUES(?, 'phone_extra', ?, ?)", n, A.id, JSON.stringify(p)), p;
  });
}

function ywTpPeerBook(e,id,change) {
  const db=e.db,c=zA(db,id);
  if(!c || !ywMemoryReady(e,id))return [{error:"請重新打開角色手機"},409];
  if(ac(e,id,"phone").locked)return [{locked:true},change?403:200];
  if(!ywTpRole(e,c))return change?[{error:"雙方需分別開放手機與聊天紀錄"},403]:[{available:false,links:[]},200];
  const on=ot(db).aiChats===true, links=ywTpLinks(e,id), now=Date.now();
  let offers=ywTpOffers.get(db);
  if(!offers)ywTpOffers.set(db,offers=new Map());
  for(const [key,item] of offers)if(item.until<=now)offers.delete(key);
  if(change){
    if(typeof change.on!=="boolean" || typeof change.token!=="string")return [{error:"請重新選擇對象"},400];
    const ticket=offers.get(change.token), link=ticket?.id===id?links.get(ticket.peer):null;
    if(!link || ticket.stamp!==ywTpLinkStamp(e,link,true) || !ywTpSetAllowed(e,link,change.on))
      return [{error:"來往設定或相遇紀錄已變動，請重新核對"},409];
    offers.delete(change.token);
    return [{ok:true},200];
  }
  const history=ywTpHistory(e,id,links,30), items=[];
  for(const link of links.values()){
    const token=Ze("offer_");
    const active=ywTpRole(e,c,true) && ywTpRole(e,link.peer,true);
    offers.set(token,{id,peer:link.b,until:now+300000,stamp:ywTpLinkStamp(e,link,true)});
    const past=history.filter(x=>x.peer===link.b);
    items.push({name:link.label,source:link.source,token,enabled:!!link.grant,active,
      count:past.length,last:past[0]?.at??null});
  }
  while(offers.size>256)offers.delete(offers.keys().next().value);
  return [{available:true,on,links:items},200];
}

function qkA(e,A,t) {
  const circle=A.data.circle??[];
  const npc=(t.src?.npc==="template"?[]:t.npc).map((x,i)=>({
    id:"npc:"+t.date+":"+i,kind:"npc",with:x.with,role:circle.find(r=>r.name===x.with)?.role,
    lines:x.lines.map(l=>({self:l.who==="ta",who:l.who==="ta"?"ta":x.with,text:l.text})),at:t.at-i}));
  if(ot(e.db).aiChats!==true)return npc;
  const pairs=ywTpHistory(e,A.id,ywTpLinks(e,A.id)).map(({peer,...chat})=>chat);
  return [...npc,...pairs].sort((x,y)=>y.at-x.at);
}

// Refresh after an access change without calling a model or generating a new day.
function ywTpConversations(e,id){
  const ch=zA(e.db,id);
  if(!ch || !ywMemoryReady(e,id) || ac(e,id,"phone").locked)return {locked:true};
  if(pi(ch) && !QS("chatlog",bg(e,ch,true,false).stage,true))return {chats:null};
  const extra=ywTpExtraRow(e,ch,Ye(Mg(e,id)))||{npc:[],src:{npc:"template"}};
  return {chats:qkA(e,ch,extra),pairRetry:!!ywTpPick(e,id,true)};
}

function PkA(e, A, t) {
  t = t.src?.ledger === "template" ? { ...t, ledger: [] } : t;   // 範本花費不給看；「為你花的」是錢包的真紀錄
  const i = e.db.all("SELECT direction, kind, amount, note, created_at FROM wallet_tx WHERE character_id = ?", A).map((s) => ({ direction: s.direction, kind: s.kind, amount: s.amount, note: s.note, createdAt: s.created_at })), n = bkA(i);
  return { entries: t.ledger.map((s) => ({ time: s.time, place: s.place, amount: s.amount, purpose: s.purpose })), total: t.ledger.reduce((s, a) => s + a.amount, 0), forYou: { total: n.total, recent: n.recent.map((s) => ({ label: (s.note ?? "").trim() || VkA[s.kind] || "為你花的", amount: s.amount, at: s.createdAt })) } };
}

function RiA(e, A) {
  const t = e.now().getTime();
  return SiA(UtA(e, A) ?? biA(t), t, e.data.tuning.peek.snoop);
}

function FiA(e, A) {
  const t = pi(A) && $S(_o(e, A.id)?.stage ?? 0, e.data.tuning.peek.snoop);
  return { available: t, on: t && RiA(e, A.id).mutualOpen };
}

async function zkA(e, A, guard) {
  const t = zA(e.db, A);
  if (!t) return null;
  const i = Mg(e, A), n = Ye(i), s = FiA(e, t), ai = e.llm.get({ characterId: A }).name !== "mock", a = { date: n, chats: null, photos: null, track: null, wallet: null, mutual: s, ai, retry: globalThis.YWTaPhone.retryState(e.db, A, n) };
  if (ac(e, A, "phone").locked) return a;
  const r = (c) => !pi(t) || ba(e, A, c), g = { chats: r("chatlog"), photos: r("photos"), track: r("track"), wallet: r("redpacket") };
  if (!g.chats && !g.photos && !g.track && !g.wallet) return a;
  const I = await WkA(e, t, i, {guard});
  guard.check();
  if (g.chats && ot(e.db).aiChats===true) await ZkA(e,t,{guard});
  let C = null, ts = null;
  guard.check();
  const rows = g.track ? await Wo(e, A, i, {signal:guard.signal}) : [];
  guard.check();
  if (g.track) ts = ywTpSchedSrc(e, t, rows, i);
  if (g.track && ts === "ai") {   // 只有帶地點的 AI 行程能畫出軌跡
    const c = e.data.tuning.peek.track, E = QkA(MiA(rows, i, c), I.anomaly), d = BkA(E, c);
    C = { nodes: d.nodes.map((f) => ({ place: f.place, x: f.x, y: f.y })), path: d.path, stops: E.map((f) => ({ place: f.place, from: f.from, to: f.to, minutes: f.minutes, activity: f.activity })) };
  }
  const B = wi(e, t), chats = g.chats ? qkA(e, t, I) : null;
  // src：每一塊是 AI 寫的（'ai'）還是這次沒接上 AI（'template'，內容已經清空，畫面說明原因並給「重試」「去設定 AI」）
  const src = { chats: !g.chats ? null : chats.length || ai && I.src.npc !== "template" ? "ai" : "template", photos: g.photos ? I.src.photos : null, wallet: g.wallet ? I.src.ledger : null, track: !g.track ? null : ts === "weekly" || ts === "once" ? ts : ts === "template" ? "template" : "ai" };
  return { date: n, chats, pairRetry:!!g.chats && !!ywTpPick(e,A,true), photos: g.photos ? I.src.photos === "ai" ? I.photos.map((c, E) => ({ id: `${n}:${E}`, kindLabel: JkA(c.kind, B), caption: c.caption, gradient: c.gradient })) : [] : null, track: C, wallet: g.wallet ? PkA(e, A, I) : null, mutual: s, ai, retry: a.retry, src, why: I.why || "" };
}

// 「重試」（POST /phone/retry）：只重寫今天還是範本的那一塊（day 備忘錄＋搜尋＋歌單、extra 聊天＋花費＋相冊文字照片、
// schedule 行程＋軌跡、diary 那天的日記）；'ai' 的不動。每位角色每天最多 3 次（真的叫了模型才算一次），同一塊同時按好幾次只跑一次。
async function ywTpRetry(e, ch, block, date, guard) {
  const TP = globalThis.YWTaPhone, id = ch.id, now = Mg(e, id), today = Ye(now);
  const tpl = () => {
    if (block === "day") return (ywTpDay(e, id, today, ch)?.src ?? "template") !== "ai";
    if (block === "extra") {
      const x = ywTpExtraRow(e, ch, today);
      return !ywTpAllAi(x);
    }
    if (block==="pair") return !!ywTpPick(e,id,true);
    if (block === "schedule") {
      const source=ywTpSchedSrc(e,ch,BNA(e,id,now),now);
      return !["ai","weekly","once"].includes(source) && !ywWeekPlan(e,ch,today);
    }
    const o = e.db.get("SELECT data FROM daily WHERE date = ? AND kind = 'diary' AND ref = ?", date, id);
    return !o || TP.diarySrc(st(o.data, null)) !== "ai";
  };
  if (block === "diary" && ywAutoOff(ch, "diary")) return { status: "off" };
  if (!tpl()) return { status: "already" };
  // 一般讀取已經在生成這一份資料時，共用那次結果，不再扣「重試」次數。
  const dayKey=`phone-day:${id}:${today}`;
  if (block==="day" && TP.running(e.db,dayKey)) {
    const pending=await TP.once(e.db,dayKey,()=>null);
    guard.check();
    return {status:pending?.src==="ai"?"already":"failed"};
  }
  return TP.once(e.db, `phone-retry:${id}:${block}:${block === "diary" ? date : today}`, async () => {
    if (!tpl()) return { status: "already" };
    guard.check();
    if (!TP.retryUse(e.db, id, today)) return { status: "limit" };
    let ok = false;
    try {
      if (block === "day") ok = (await yGA(e, id, now, { guard, regen: true })).src === "ai";
      else if (block === "extra") {
        const x = await WkA(e, ch, now, { guard, regen: true });
        guard.check();
        ok = ywTpAllAi(x);
      } else if (block==="pair") {
        ok=await ZkA(e,ch,{guard,regen:true});
      } else if (block === "schedule") {
        await Wo(e, id, now, { signal:guard.signal, regen: true });
        guard.check();
        ok = ywTpSchedSrc(e, ch, BNA(e, id, now), now) === "ai";
      } else ok = (await sm(e, id, date, { guard, regen: true }))?.src === "ai";
    } catch {
      ok = false;
    }
    return { status: ok ? "ok" : "failed" };
  });
}

async function AvA(e, A, t) {
  const i = zA(e.db, A);
  if (!i) return "not_found";
  if (typeof t != "string" || !OkA.includes(t)) return "bad_app";
  if (ac(e, A, "phone").locked) return "ok";
  const n = pi(i) && !$S(_o(e, A)?.stage ?? 0, e.data.tuning.peek.snoop);
  return await xiA(e, i, "open", n), "ok";
}

function tvA(e, A, t) {
  const i = zA(e.db, A);
  if (!i) return null;
  const n = e.data.tuning.peek.snoop, s = wi(e, i), a = FiA(e, i);
  if (!a.available) return { available: false, on: false, hint: `到「${io(n.mutualOpenStage, s)}」就能互相開放手機` };
  const r = _o(e, A)?.stage ?? 0, g = gkA(RiA(e, A), !!t, r, n);
  return Sx(e, A, g), g.mutualOpen && !a.on && ki(e, A, IkA(s)).catch(() => {
  }), { available: true, on: g.mutualOpen };
}

function pGA(e, A) {
  const t = su(e, A);
  if (!t) return "";
  const i = [t.valence >= 0.68 ? "心情不錯" : t.valence <= 0.38 ? "有點低落" : "心情平平"];
  return t.events.anger >= 0.3 && i.push("還有點氣對方"), t.drives.miss >= 0.5 && i.push("很想對方"), t.drives.worry >= 0.5 && i.push("掛念對方"), i.join("、");
}

async function yGA(e, A, t, opt = {}) {
  const i = Ye(t), TP = globalThis.YWTaPhone, old = ywTpDay(e, A, i);
  if (old && (!opt.regen || old.src === "ai")) return old;
  return TP.once(e.db, `phone-day:${A}:${i}`, async () => {
    opt.guard.check();
    const cur = ywTpDay(e, A, i);
    if (cur && (!opt.regen || cur.src === "ai")) return cur;
    const s = zA(e.db, A);
    if (!s) return { date: i, memos: [], searches: [], playlist: [], src: "template", why: "missing" };
    const a = e.data.tuning.phone;
    let r = null;
    const g = e.llm.get({ characterId: A });
    if (g.name !== "mock") {
    const I = wi(e, s), C = ot(e.db), B = `phone_clue:${A}`, c = (s.data.secrets ?? []).filter((m) => !m.revealed), E = c.length && efA(e.db.getSetting(B, null), i, a) ? c[0].text : null, d = ywMP(e,A).longTerm ? ywMindThread(e,Rt(e,A).id) : null, f = pGA(e, A);
    try {
      const m = await g.stream({ signal:opt.guard.signal, purpose: "task", tag: "phone", maxTokens: 1400, system: `你在替小說角色寫「他手機裡今天的內容」：備忘錄、搜尋紀錄、正在聽的歌。要像真人的手機，瑣碎、具體、有生活感。${oi(e, "使用者")}只輸出 JSON。`, messages: [{ role: "user", content: `角色：${s.name}
和對方的關係：${s.data.relation || "很親近的人"}
職業：${s.data.occupation ?? "未知"}
性格：${s.data.persona}
${s.data.likes?.length ? `喜歡：${s.data.likes.join("、")}
` : ""}${s.data.dislikes?.length ? `不喜歡：${s.data.dislikes.join("、")}
` : ""}對方：${C.nickname || C.name || "對方"}${C.birthday ? `（生日 ${C.birthday.slice(-5)}）` : ""}
日期：${i}
${f ? `今天的心情：${f}
` : ""}${d ? `最近聊到：${d}
` : ""}${E ? `角色有個還沒說出口的秘密：「${E}」。今天在備忘錄或搜尋紀錄裡留「一條」和它有關的線索，只能是線索，不可以把秘密直接寫出來。
` : ""}
輸出：{"memos":[{"title":"標題","body":"內容，可用換行分成幾行"}],"searches":["…"],"playlist":[{"title":"歌名","artist":"歌手","why":"為什麼在聽，一句話"}]}
- memos ${a.memosMin}–${a.memosMax} 則：購物清單、對方的生日、想送對方的東西、工作上的待辦這類。
- ${AfA(I)}共 ${a.searchesMin}–${a.searchesMax} 條，新的在前。
- playlist 剛好 ${a.songs} 首真實存在的華語或外語歌，符合角色的品味和今天的心情。` }], mock: { kind: "extract" } });
      opt.guard.check();
      r = VhA(ms(m), i, a), r && E && e.db.setSetting(B, i);
    } catch {
    }
    }
    opt.guard.check();
    const why = g.name === "mock" ? "no-model" : "failed", now = ywTpDay(e, A, i, s);
    if (r) {
      if (now && now.src === "ai") return now;
      r = { ...r, src: "ai" };
    } else {
      if (now) return { ...now, why: now.src === "ai" ? "" : why };
      r = { ...wGA(e, s, i), src: "template", why };
    }
    return e.db.run("INSERT OR REPLACE INTO daily(date, kind, ref, data) VALUES(?, 'phone', ?, ?)", i, A, JSON.stringify(r)), r;
  });
}

async function DGA(e, A, guard) {
  const t = zA(e.db, A);
  if (!t) return null;
  const i = e.data.tuning.phone, n = Mg(e, A), s = (f) => String(f).padStart(2, "0"), a = await Wo(e, A, n, {signal:guard.signal});
  guard.check();
  const r = lJ(a, t.data.routine), g = ac(e, A, "phone"), I = wi(e, t), C = (f) => !f || !pi(t) || ba(e, A, f), B = mGA.map((f) => f.built ? C(f.feature) ? { id: f.id, label: f.label, state: "open" } : { id: f.id, label: f.label, state: "locked", hint: mQ(f.feature, I) } : { id: f.id, label: f.label, state: "soon" }), c = (f) => B.find((m) => m.id === f)?.state === "open";
  let E = null, d = null, src = null, why = null;
  if (!g.locked) {
    const f = fg(a, n), ss = ywTpSchedSrc(e, t, a, n);
    // 範本（沒接上 AI 時的行程、歌單、備忘錄、搜尋紀錄）不給畫面：清空，src／why 讓手機說明原因
    E = c("schedule") && ss !== "template" ? [...a].sort((p, y) => p.time.localeCompare(y.time)).map((p) => ({ ...p, now: p === f })) : [];
    const m = await yGA(e, A, n, {guard});
    guard.check();
    const dp = globalThis.YWTaPhone.publicDay(m, m.src);
    d = { date: m.date, memos: c("memo") ? dp.memos : [], searches: c("search") ? dp.searches : [], playlist: c("music") ? dp.playlist : [] };
    src = { schedule: ss, day: m.src };
    why = { schedule: ss !== "template" ? "" : a[0]?.source === "fallback" ? "failed" : a[0]?.source === "local" ? "no-model" : "template", day: m.src === "ai" ? "" : m.why || "template" };
  }
  return { character: { id: t.id, name: t.name, avatar: t.avatar }, clock: `${s(n.getHours())}:${s(n.getMinutes())}`, date: Ye(n), battery: tfA(n.getHours() * 60 + n.getMinutes(), r.end, r.start, i), wallpaper: ifA(t.id, i), privacy: g, apps: B, schedule: E, day: d, src, why, ai: e.llm.get({ characterId: A }).name !== "mock", retry: globalThis.YWTaPhone.retryState(e.db, A, Ye(n)) };
}

  return {
    get_main: async (c) => {
    const id=c.req.param("id");
    if (!zA(A.db,id)) return c.json({error:"找不到這位角色"},404);
    const E=ywTpClosed(A,id) || await ywTpAccess(A,id,guard=>DGA(A,id,guard)) || ywTpClosed(A,id);
    return E ? c.json(E) : c.json({error:"查看權限已變更，請重新打開"},409);
  },
    get_extras: async (c) => {
    const id=c.req.param("id");
    if (!zA(A.db,id)) return c.json({error:"找不到這位角色"},404);
    const E=await ywTpAccess(A,id,guard=>zkA(A,id,guard));
    return c.json(E || {locked:true});
  },
    post_open: async (c) => {
    const E = await c.req.json().catch(() => null) ?? {}, d = await AvA(A, c.req.param("id"), E.app);
    return d === "not_found" ? c.json({ error: "not found" }, 404) : d === "bad_app" ? c.json({ error: "沒有這個 App" }, 400) : c.json({ ok: true });
  },
    post_mutual: async (c) => {
    const E = await c.req.json().catch(() => null) ?? {}, id=c.req.param("id");
    if (ac(A,id,"phone").locked) return c.json({error:"要先問過 TA 才能看",locked:true},403);
    const d=tvA(A,id,E.on===true);
    return d ? d.available ? c.json({ available: d.available, on: d.on }) : c.json({ error: d.hint ?? "還不能開", available: false, on: false }, 403) : c.json({ error: "not found" }, 404);
  },
    post_retry: async (c) => {
    const id = c.req.param("id"), ch = zA(A.db, id), TP = globalThis.YWTaPhone;
    if (!ch) return c.json({ error: "找不到這位角色" }, 404);
    const E = await c.req.json().catch(() => null) ?? {}, block = String(E.block ?? ""), today = Ye(Mg(A, id));
    if (!["day", "extra", "schedule", "diary", "pair"].includes(block)) return c.json({ error: "沒有這一塊可以重試" }, 400);
    const date = block === "diary" ? String(E.date ?? "") : today;
    // 建角「寫日記」關掉（data.autoOff.diary）：照實說是設定關的，不是「還不能寫」
    if (block === "diary" && ywAutoOff(ch, "diary") && !A.db.get("SELECT 1 FROM daily WHERE date = ? AND kind = 'diary' AND ref = ?", date, id)) return c.json({ error: "TA 設定成不寫日記（角色設定 → 自主行為 → 寫日記）。", why: "off", retry: TP.retryState(A.db, id, today) }, 409);
    const phone=ac(A,id,"phone");
    const lock = block==="diary" && !phone.locked ? ac(A,id,"diary") : phone;
    if (lock.locked) return c.json({ error: "要先問過 TA 才能看", state: lock }, 403);
    if (block === "diary" && !Eb(A, id, date)) return c.json({ error: "這天的日記還不能寫" }, 400);
    if (block === "diary") {
      // 日記跟 /diary?date= 一樣：整本打開（cnA），或這一天用答題／備用鑰匙打開過，才可以重寫這一天
      if (!cnA(A, id) && !om(A, id).opened.includes(date)) return c.json({ error: "這篇日記還鎖著" }, 403);
    } else {
      const feats = { pair:["chatlog"], day: ["memo", "music"], extra: ["chatlog", "photos", "redpacket"], schedule: ["schedule", "track"] }[block];
      if (pi(ch) && !feats.some((f) => ba(A, id, f))) return c.json({ error: mQ(feats[0], wi(A, ch)) }, 403);
    }
    if (A.llm.get({ characterId: id }).name === "mock") return c.json({ error: "還沒有接上 AI：先到「AI 設定」連一家服務，再回來按重試。", why: "no-model", retry: TP.retryState(A.db, id, today) }, 409);
    const r=await ywTpAccess(A,id,guard=>ywTpRetry(A,ch,block,date,guard),{diary:block==="diary"});
    if (!r) return c.json({error:"查看權限已變更，請重新打開",locked:true},403);
    const retry=TP.retryState(A.db,id,today);
    if (r.status === "off") return c.json({ error: "TA 設定成不寫日記（角色設定 → 自主行為 → 寫日記）。", why: "off", retry }, 409);
    return r.status === "ok" || r.status === "already" ? c.json({ ok: true, already: r.status === "already", retry }) : r.status === "limit" ? c.json({ error: `今天已經重試 ${TP.MAX_RETRY} 次了，明天會重新生成。`, why: "limit", retry }, 429) : c.json({ error: "AI 這次還是沒有回應，等一下再試一次。", why: "failed", retry }, 502);
  },
    get_album: (c) => {
    const id = c.req.param("id"), ch = zA(A.db, id);
    if (!ch) return c.json({ error: "找不到這位角色" }, 404);
    const pv = ac(A, id, "phone");
    if (pv.locked) return c.json({ locked: true, privacy: pv });
    const tr = wi(A, ch);
    if (pi(ch) && !ba(A, id, "photos")) return c.json({ gate: { feature: "photos", hint: mQ("photos", tr) } });
    const cfg = uY(A), pk = A.data.tuning.peek.ledger, r = globalThis.YWTaPhone.album(A.db, { id, track: tr, today: Ye(Mg(A, id)), days: 30, before: c.req.query("before") || "", limit: Number(c.req.query("limit")) || 40, skipCaptions: Object.values(A.data.tuning.pet?.remind?.captions ?? {}), purposes: [...pk.templates, ...pk.revenge].map((x) => x.purpose) });
    return c.json({ ...r, canTake: !!cfg, take: { cap: A.data.tuning.media.imageDailyCap, used: cfg ? BY(A) : 0 }, conversationId: _1(A, id) });
  },
    get_music: async (c) => {
    const id = c.req.param("id"), ch = zA(A.db, id), TP = globalThis.YWTaPhone;
    if (!ch) return c.json({ error: "找不到這位角色" }, 404);
    const pv = ac(A, id, "phone");
    if (pv.locked) return c.json({ locked: true, privacy: pv });
    if (pi(ch) && !ba(A, id, "music")) return c.json({ gate: { feature: "music", hint: mQ("music", wi(A, ch)) } });
    const now=Mg(A,id), today=Ye(now);
    const m=await ywTpAccess(A,id,guard=>yGA(A,id,now,{guard}));
    if (!m) return c.json({locked:true});
    const r=TP.music(A.db,{id,convId:_1(A,id),today,days:30});
    return c.json({ today: { date: m.date, src: m.src, why: m.src === "ai" ? "" : m.why || "template", playlist: TP.publicDay(m, m.src).playlist }, ...r, ai: A.llm.get({ characterId: id }).name !== "mock", retry: TP.retryState(A.db, id, today) });
  },
    get_links: (c)=>{
    const [body,status]=ywTpPeerBook(A,c.req.param("id"));
    return c.json(body,status);
  },
    put_links: async c=>{
    const change=await c.req.json().catch(()=>null);
    if(!change || typeof change.on!=="boolean" || typeof change.token!=="string")return c.json({error:"請核對來往設定"},400);
    const [body,status]=ywTpPeerBook(A,c.req.param("id"),change);
    return c.json(body,status);
  },
    get_chatlog: c=>c.json(ywTpConversations(A,c.req.param("id"))),
    get_contacts: (c)=>{
    const [body,status]=ywTpDirectory(A,c.req.param("id"),"contacts");
    return c.json(body,status);
  },
    get_activity: (c)=>{
    const [body,status]=ywTpDirectory(A,c.req.param("id"),"activity");
    return c.json(body,status);
  },
    post_hours: c=>ywTpHours(A,c.req.param("id"),c),
    post_hold: c=>ywTpHours(A,c.req.param("id"),c,true),
    get_calendar: (c) => {
    const [body, status] = ywTpCalendar(A, c.req.param("id"), (k) => c.req.query(k));
    return c.json(body, status);
  },
    get_feed: (c) => {
    const [body, status] = ywTpFeed(A, c.req.param("id"), (k) => c.req.query(k));
    return c.json(body, status);
  },
  };
}
