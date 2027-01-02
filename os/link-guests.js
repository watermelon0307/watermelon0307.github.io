/* 聯機好友 · 你帶進聊天室的 AI 角色，在背景照樣回話（window.WarmthGuests）
 *
 * 只在最外層的外殼（index.html）跑。角色的人設留在這台裝置，回話由你自己設定的模型產生（POST /api/link/reply），
 * 再用角色的名義發到聊天室（WarmthLink.send，kind 'bot'）。以前這件事在聊天室那一頁（os/link.js）做，離開聊天室角色就安靜；
 * 放在外殼之後，只要這台裝置開著 WARMTH，離開聊天室、去別的 App，角色都照樣回話。
 * App 關掉、放到背景（手機會暫停背景的網頁）就停；回到前景時，離開不到 5 分鐘的補回，超過 5 分鐘的那段不回了（太舊）。
 *
 * 主人不在時也能說話（預設關閉，核對代答卡後開啟。資料庫 supabase/migrations/20270113_warmth_link_away.sql，後端 supabase/functions/llm 的 /link/away）：
 *   你選擇分享後，聯機好友把核對過的人設（1200 字內）和接話方式送到伺服器，只有後端讀得到；App 開著、這台會回話時每 25 秒報一次「我在」，
 *   放到背景馬上報「不在」。你不在的時候，叫到 TA 的成員的 App 請官方模型代 TA 說話，費用扣叫 TA 的那個人。
 *   反過來，別人帶來的角色主人不在時，你說的話（或你帶來的角色說的話）叫到 TA，這台就請官方模型代說，扣你自己的對話額度。
 *
 * 盯哪些聊天室：這台裝置記著帶了角色的聊天室（localStorage warmth.link.guest.<我的聯機 id>＝{ 聊天室 id: { key, charId, name, every, away } }，
 * 由 link.js 帶角色進來時寫、請 TA 離開時刪）。away＝「我不在時也能聊」：新帶進來的預設 false；這個開關出現之前帶進來的沒有這一項，
 * 當成關著（當時說好只傳名字、頭像和說出來的話），主人在角色的小卡裡打開才存角色卡。每個聊天室用 WarmthLink.watchRoom 收新訊息（即時通知＋輪詢補抓）。
 * 同一台裝置開了好幾個分頁時只有一個分頁負責（navigator.locks），不會重複回。
 *
 * 聊天室那一頁（os/link.js）用：
 *   sync()                   帶角色進來、請 TA 離開、改了開關之後：照新的設定盯（localStorage 改了也會自己發現；「每句都回」每次都重新讀）
 *   nudge(room, msg, hint)   自己剛送出一句：不用等輪詢就決定要不要接；hint.replyKey＝引用的是哪個角色說的話
 *   typing(room)             正在打字的角色名字（沒有就是 ''；包括正在代說的別人的角色）
 * 外殼的 window 上的事件：warmth:guest-typing { room, name }、warmth:guest-sent { room, msg }（剛用角色名義送出、或代說貼出的那一則）、
 *   warmth:guest-note { room, text }（例如還沒設定 AI、代說時額度用完：聊天室開著就提示一下）
 */
(function () {
  'use strict';
  if (window.WarmthGuests) return;
  try { if (window.top !== window) return; } catch (e) { return; }
  var L = window.WarmthLink;
  if (!L) return;

  /* 帶來的角色什麼時候接話
     - 真人的文字，或「別人帶來的角色」說的話，叫到 TA 的名字（或開了「每句都回」）就接；自己帶來的角色說的話不接。
     - 角色之間可以互相接話，但沒有真人插話時，所有角色加起來最多連著說 BOT_RUN 句，之後安靜等真人（伺服器那邊的回話函式也會再擋一次）。
     - 好幾個角色要接同一句時照順序來：名字先被叫到的先說，後面的晚一點開始；排在前面、又被叫到名字的角色（一定會回）
       還沒說話時先等 TA 說完，最多 BOT_HOLD（TA 的主人可能沒開 App），這樣才看得到 TA 說了什麼，不會搶話。
     - 預設最快。模型完成後立即核對新訊息與授權，同一角色兩次發言仍相隔至少 6 秒。
       自訂 60／70／80 WPM 時，每 5 個字元算一詞，模型生成時間算在內。
     - 打字的時候別的角色先說了話，或又有人叫 TA：像真人一樣看完再改寫一次（只改一次），不各說各的；送出前也會再看一眼有沒有新的話。
     - 授權還沒讀到、App 在背景時先記著，之後補回；收到超過 BOT_STALE 還沒回的就不回了。一批新訊息最多回一次。
     - 你不在時別人的 App 已經請官方模型替 TA 回了（client_id 'away:…'）：那之前的話都算回過了，這台不再回一次。 */
  var BOT_GAP = 6200, BOT_RUN = 4, BOT_START = 48, BOT_TURN = 180, BOT_RESERVE = 4400, BOT_NAMED = 3300, BOT_HOLD = 9000;
  var BOT_STALE = 5 * 60000, AWAY = 5 * 60000, KEEP = 160;
  var ALIVE_EVERY = 25000, AWAY_RETRY = 3, AWAY_SHOW = 1200;   // 主人的裝置 60 秒內報過「我在」就等它回：每 20 秒再問一次，最多 3 次（突然關掉、沒報到「不在」也接得上）
  var rooms = {}, ignored = {}, me = null, acct = null, gen = 0, jobs = 0, hiddenAt = document.hidden ? Date.now() : 0;
  var cardOff = false, aliveT = 0, lastTok = '';
  var away = newSession();
  function newSession() {
    return { off: false, cards: new Map(), info: new Map(), asked: new Map(), direct: new Map(), directRetryAt:0, callRetryAt:0,
      removed:new Map(), delivery:new Map(), verifying:new Set(),
      typing: Object.create(null), told: new Map(), timers: new Set(), pending: new Set() };
  }
  // Comparing the object, not just an account name, retires A → B → A
  // callbacks too. Also check the current account if an event is delayed.
  function current(state) {
    var s = L.session();
    return state === away && !!acct && !!s && s.id === acct && window.YowenID?.mode === 'supabase';
  }
  function cache(map, key, value, max) {
    map.delete(key);
    map.set(key, value);
    if (map.size > max) map.delete(map.keys().next().value);
  }
  function laterFor(state, fn, wait) {
    var id = setTimeout(function () {
      state.timers.delete(id);
      if (current(state)) fn();
    }, wait);
    state.timers.add(id);
    return id;
  }
  function clearFor(state, id) { clearTimeout(id); state.timers.delete(id); }

  function noop() {}
  function emit(name, detail) { try { window.dispatchEvent(new CustomEvent('warmth:guest-' + name, { detail: detail })); } catch (e) { /* 略過 */ } }
  function each(fn) { Object.keys(rooms).forEach(function (id) { fn(rooms[id]); }); }
  function read(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function store() { return (me && me.id && read('warmth.link.guest.' + me.id)) || {}; }
  /** 這台裝置帶過角色嗎（還不知道自己的聯機 id 時用；沒帶過就不用跟伺服器打招呼） */
  function anyStored() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i), v = k && k.indexOf('warmth.link.guest.') === 0 ? read(k) : null;
        if (v && Object.keys(v).length) return true;
      }
    } catch (e) { /* 略過 */ }
    return false;
  }
  /** 這個聊天室裡我帶來的角色在這台裝置的設定（請 TA 離開了、換了一個角色就是 null）：每次都重新讀，「每句都回」改了馬上算數 */
  function active(R) { return !R.dead && rooms[R.id] === R && current(R.session); }
  function invitationOf(R) {
    if (!active(R)) return null;
    var c = store()[R.id];
    if (!c || !R.mine || c.key !== R.mine.key || c.charId !== R.charId) return null;
    return c;
  }
  function cfgOf(R) {
    const c=invitationOf(R);
    if(!c)return null;
    // 永遠忽略舊備份或匯入的 guest 記錄裡夾帶的 groupRole。
    const groupRole=localProfile(me.id,R.id,c);
    // If this device cannot read a selected brief, never send the
    // character's original long persona as a fallback.
    if(groupRole===undefined)return null;
    return { ...c, groupRole };
  }
  function permitted(scope) { return scope?.enabled === true && scope.consent === true && !!scope.epoch; }
  function lastId(R) { return R.msgs.length ? R.msgs[R.msgs.length - 1].id : 0; }
  // Member notes stay in this device's account/room/guest configuration.
  // A nickname is display data, never an identity. Rejoining creates a new seat.
  function roomPeers(info) {
    const peers = [], members = new Map(), counts = new Map(), labels = new Set();
    const label = value => String(value || '').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu, ' ').trim().slice(0, 32);
    const unique = p => {
      const kind = p.bot ? '角色' : '成員', base = p.name || kind;
      const k = kind + ':' + base.normalize('NFKC').toLowerCase();
      let index = counts.get(k) || 0, canon;
      do {
        ++index;
        p.label = base + (index === 1 ? '' : '（' + kind + index + '）');
        canon = p.label.normalize('NFKC').replace(/[\u200b-\u200f\u2060\ufeff]/gu,'').toLowerCase();
      } while (labels.has(canon));
      labels.add(canon);
      counts.set(k, index);
      peers.push(p);
    };
    for (const m of info?.members || []) {
      if (!m?.id || m.blocked || members.has(m.id)) continue;
      const member = { key: 'member:' + m.id + ':' + String(m.joined_at || ''), name: label(m.nickname || m.nick),
        me: !!m.me, host: !!m.owner, id: m.id, joined: m.joined_at };
      members.set(m.id, member);
      unique(member);
    }
    for (const g of info?.guests || []) {
      const by = members.get(g?.owner);
      if (!by || !g.key || g.mine || by.me) continue;
      unique({ key: 'guest:' + by.key + ':' + g.key, bot: true, name: label(g.name), by: by.label, id: g.key, owner: g.owner, joined: by.joined });
    }
    return peers;
  }
  // warmth.local.* 在雲端匯出及還原範圍之外。另一分頁可設定角色，
  // 但只有持有這台裝置發言鎖的分頁會生成回覆。
  function validBrief(value){
    return typeof value==='string' && value.length<=240 && value.trim().length>0 &&
      !/[\p{Cs}\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value);
  }
  function supportsBrief(profile){
    return !!profile&&typeof profile==='object'&&!Array.isArray(profile)&&
      (!Object.hasOwn(profile,'brief')||validBrief(profile.brief));
  }
  function localProfile(member,room,cfg,value) {
    const login = L.session()?.id;
    if (!login || (acct && acct !== login) || !member || (me && member !== me.id) ||
        !room || !cfg?.key || !cfg.charId) return null;
    const slot = 'warmth.local.link.role.' + member + '.' + room;
    // null means this invitation has no local override. An unreadable
    // record is distinct from that, including while checking an away card.
    let row;
    try {
      const raw=localStorage.getItem(slot);
      if(raw!==null){
        row=JSON.parse(raw);
        if(!row?.key||!row.charId)throw Error('invalid_profile');
      }
    }catch{return value===undefined?undefined:false;}
    const match = row?.key === cfg.key && row.charId === cfg.charId;
    if (value === undefined) return !match?null:supportsBrief(row.profile)?row.profile:undefined;
    if(value!==null&&!supportsBrief(value))return false;
    try {
      if (value === null) {
        if (match) localStorage.removeItem(slot);
      } else {
        localStorage.setItem(slot, JSON.stringify({ key: cfg.key, charId: cfg.charId, profile: value }));
      }
      return true;
    } catch { return false; }
  }
  function profileKey(cfg) { return JSON.stringify(cfg?.groupRole || null); }
  function profileChanged(room) {
    const R = rooms[room];
    if (R && active(R) && R.job) {
      const cfg=cfgOf(R);
      if (!cfg || R.profileKey !== profileKey(cfg)) abandon(R);
    }
  }
  function roomContext(room, characterId, epoch, lines, guests) {
    const R = rooms[room];
    if (!R || !active(R) || R.checking || !permitted(R.scope) || R.scope.epoch !== epoch || characterId !== R.charId) return null;
    const cfg = cfgOf(R);
    if (!cfg || !R.mine || R.mine.owner !== me?.id) return null;
    const profile = cfg.groupRole || {}, peers = roomPeers(R.info);
    const clip = (x, max) => typeof x === 'string' ? x.trim().slice(0, max) : '';
    // 本群成員代號僅在這裡用來核對，回傳的資料不帶識別碼或私人備註。
    const cast = peers.map(p => ({ label: p.label, name: p.name, by: p.by, bot: !!p.bot, me: !!p.me, host: !!p.host,
      tie: clip(profile.ties?.[p.key], 80) }));
    const authors = Object.create(null), replies = Object.create(null), addressed = Object.create(null);
    for (const m of R.msgs.slice(-60)) {
      if (m.recalled || !Number.isSafeInteger(m.id) || (m.kind !== 'text' && m.kind !== 'bot')) continue;
      const i = peers.findIndex(p => p.bot ? m.kind === 'bot' && p.owner === m.sender && p.id === m.meta?.key :
        m.kind === 'text' && p.id === m.sender);
      if (i >= 0) authors[m.id] = i;
      if (Number.isSafeInteger(m.reply) && m.reply < m.id) replies[m.id] = m.reply;
      if (directCall(R,m)) addressed[m.id] = true;
    }
    // 伺服器可能已經多了幾句，本機還在等待即時通知。只依已授權
    // 的 RPC 資料對位，絕不按暱稱猜測。舊版資料庫才採用本機對位。
    if (Array.isArray(lines)) for (const x of lines) {
      if (!Number.isSafeInteger(x?.id) || !x.member) continue;
      const i = peers.findIndex(p => x.bot ? p.bot && p.owner === x.member && p.id === x.guest :
        !p.bot && p.id === x.member);
      delete authors[x.id]; delete replies[x.id]; delete addressed[x.id];
      if (i >= 0) authors[x.id] = i;
      if (Number.isSafeInteger(x.reply) && x.reply < x.id) replies[x.id] = x.reply;
      if (typeof x.to_me === 'boolean') {
        if (x.to_me && !(x.me && x.bot)) addressed[x.id] = true;
        continue;
      }
      if (!(x.me && x.bot) && (String(x.text || '').toLowerCase().includes(R.mine.name.toLowerCase()) ||
          (x.reply && lines.some(q => q.id === x.reply && q.me && q.bot)))) addressed[x.id] = true;
    }
    // Match the authorized roster to a current invitation, never to a
    // display name. Return offsets only. An unknown key has no room tie.
    const roster = Array.isArray(guests) ? guests.map(g => peers.findIndex(p =>
      p.bot && p.owner === g?.owner && p.id === g?.key)) : [];
    const group=R.info?.kind==='group';
    // A fresh begin_turn includes our own invitation, unlike roomPeers.
    // Match the slot by owner and key. Never infer it from a display name.
    const slot=group&&Array.isArray(guests)?guests.findIndex(g=>g?.owner===R.mine.owner):-1;
    const ownSlot=slot>=0 && guests[slot].key===R.mine.key && guests[slot].name===R.mine.name &&
      !guests.some((g,i)=>i!==slot&&g?.owner===R.mine.owner)?slot:-1;
    return { key:R.mine.key, group, cast, roster, ownSlot, authors, replies, addressed, every:!!cfg.every,
      style:clip(profile.style,180),...(group&&profile.brief?{brief:profile.brief.trim()}:{}) };
  }
  function typingMs(text, cfg) {
    const rate = cfg?.groupRole?.wpm;
    return [60, 70, 80].includes(rate) ? Math.round(Array.from(String(text || '').trim()).length * 12000 / rate) : 0;
  }
  // Only after a successful post. Keep five anonymous measurements in
  // the active room, with no message, identifiers, timestamps or lengths.
  function recordPace(R,P,m,total){
    // Legacy servers can acknowledge without echoing a body. Do not
    // pair a newer time breakdown with an earlier reply's word rate.
    const count=own(R,m)&&typeof m.body==='string'&&m.body===P.text?Array.from(m.body.trim()).length:0;
    if(!Number.isSafeInteger(total)||total<=0||!count){
      R.recentPace=null;
      return;
    }
    const sample={wpm:Math.round(count*120000/total)/10,total,
      model:P.model,first:P.first,rate:P.rate,revised:!!P.revised};
    R.recentPace=[sample,...(R.recentPace||[]).slice(0,4)];
  }
  function paceRoom(room,member,key){
    const R=rooms[room];
    if(!R||!active(R)||!member||member!==me?.id||R.checking||!permitted(R.scope)||!key||
      R.mine?.owner!==member||cfgOf(R)?.key!==key)return null;
    return R;
  }
  function paceSummary(room,member,key){
    const rows=paceRoom(room,member,key)?.recentPace;
    if(!rows?.length)return null;
    const totals=rows.map(v=>v.total).sort((a,b)=>a-b);
    const i=totals.length>>1;
    return {...rows[0],count:rows.length,
      median:rows.length%2?totals[i]:Math.round((totals[i-1]+totals[i])/2)};
  }
  function own(R, m) { return m.kind === 'bot' && m.sender === me?.id && (!m.meta?.key || m.meta.key === R.mine?.key); }
  /** 代說貼出的那一則（client_id 'away:觸發的那則:模型看到哪一則'）：回傳模型看到的最後一則，不是代說的就是 0 */
  function awaySeen(m) { var x = /^away:(\d+):(\d+)$/.exec(String((m && m.cid) || '')); return x ? Number(x[2]) : 0; }
  /** 這一句會讓我帶來的角色接話嗎（叫到名字、引用 TA 說的話，或開了「每句都回」） */
  function calls(R, m, cfg) {
    if (!cfg || m.recalled || (m.kind !== 'text' && m.kind !== 'bot') || own(R, m)) return false;   // 系統訊息、圖片、表情不觸發
    const selected = destination(m, R.mine);
    return selected == null ? !!cfg.every || directCall(R, m) : selected;
  }
  // null means a regular message. Explicit invitations override an
  // every-message preference, quotes and names in the body. A directed
  // answer closes that turn, including when an older tab is still active.
  function destination(m, g) {
    if (m.meta?.answered != null) return false;
    if (m.meta?.to_guest == null) return null;
    const to = m.meta.to_guest;
    return !!g && m.kind === 'text' && !!to.owner && !!to.key &&
      to.owner === g.owner && to.key === g.key && to.name === g.name;
  }
  function directCall(R, m) {
    if (!R.mine || own(R, m)) return false;
    const selected = destination(m, R.mine);
    if (selected != null) return selected;
    if (R.mine.name && String(m.body || '').toLowerCase().includes(R.mine.name.toLowerCase())) return true;
    return !!m.reply && R.msgs.some(x => x.id === m.reply && !x.recalled && own(R, x));
  }
  function setTyping(R, name) { if (R.typing === name) return; R.typing = name; emit('typing', { room: R.id, name: name || awayName(R.id) }); }
  function note(R, kind, text) { if (R.told[kind]) return; R.told[kind] = 1; emit('note', { room: R.id, text: text }); }

  /** 最後一句真人的文字之後，連著有幾句是角色說的（系統訊息、圖片、表情不算數，跟伺服器給模型看的範圍一樣只看文字） */
  function botRun(R) {
    var n = 0;
    for (var i = R.msgs.length - 1; i >= 0; i--) {
      var m = R.msgs[i];
      if (m.recalled || (m.kind !== 'text' && m.kind !== 'bot')) continue;
      if (m.kind !== 'bot') break;
      n++;
    }
    return n;
  }
  /** 好幾個角色要接這一句時的順序：先被叫到名字的先，其餘照代號排（每台裝置算出來都一樣；說這句的角色自己不算） */
  // 角色代號由邀請人提供，兩位成員可能選用同一代號。
  function seat(g) { return JSON.stringify([g?.key, g?.owner]); }
  function author(m) { return JSON.stringify([m?.meta?.key, m?.sender]); }
  function lineup(gs, m) {
    var t = String(m.body || '').toLowerCase(), at = function (g) { var n = String(g.name || '').toLowerCase(), i = n ? t.indexOf(n) : -1; return i < 0 ? 1e9 : i; };
    var list = (gs || []).filter(function (g) { return !(m.kind === 'bot' && author(m) === seat(g)); });
    list.sort(function (a, b) { return at(a) - at(b) || (seat(a) < seat(b) ? -1 : seat(a) > seat(b) ? 1 : 0); });
    return { list: list, at: at };
  }
  /** 我帶來的排第幾，和排在我前面、被叫到名字的角色代號（TA 們會先說，要等） */
  function order(R, m) {
    if (destination(m, R.mine)) return { rank: 0, before: [] };
    var o = lineup(R.info && R.info.guests, m), gs = o.list, i = 0;
    // 引用某個角色時，讓 TA 排在其他未點名的角色之前。
    var quote = m.reply && R.msgs.find(function (x) { return x.id === m.reply && !x.recalled && x.kind === 'bot'; });
    const quoted = quote ? author(quote) : '';
    // 已公開為「僅點名」且確實沒被叫到的角色不佔候位時間。
    // 未知狀態仍照舊保留位置，不推測任何人的在線狀態。
    if (Array.isArray(R.scope?.guests)) {
      gs = gs.filter(g => g.mine || o.at(g) < 1e9 || seat(g) === quoted ||
        !R.scope.guests.some(s => s.owner === g.owner && s.key === g.key && s.every === false));
    }
    // 只看最近一句真人發言以來的順序。沒講過的先，再依上次發言時間；
    // 同順位沿用 lineup 的代號順序，避免三人以上總是前兩位輪流。
    const recent = new Map();
    for (let j = R.msgs.length - 1; j >= 0; j--) {
      const x = R.msgs[j];
      if (x.id > m.id || x.recalled) continue;
      if (x.kind === 'text') break;
      if (x.kind === 'bot' && x.meta?.key && !recent.has(author(x))) recent.set(author(x), x.id);
    }
    if (recent.size || quote?.meta?.key) gs.sort(function (a, b) {
      return o.at(a) - o.at(b) || Number(seat(b) === quoted) - Number(seat(a) === quoted) ||
        (recent.get(seat(a)) || 0) - (recent.get(seat(b)) || 0);
    });
    while (i < gs.length && !(R.mine && seat(gs[i]) === seat(R.mine))) i++;
    if (i >= gs.length) i = 0;
    return { rank: i, before: gs.slice(0, i).filter(function (g) {
      return o.at(g) < 1e9 || seat(g) === quoted;
    }).map(seat) };
  }

  // ---------- 收到新訊息 ----------
  function incoming(R, list, res) {
    if (!active(R)) return;
    if (res && res.cleared) cleared(R, res.cleared);
    var have = {}, added = [];
    R.msgs.forEach(function (m) { have[m.id] = m; });
    (list || []).forEach(function (m) {
      if (!m || !m.id || have[m.id]) return;
      if (m.kind === 'system' && m.meta && m.meta.recall) {
        var id = m.meta.recall, o = have[id];
        retract(R.id,id);
        if (o) { o.recalled = true; o.body = ''; }
        if (R.want === id || (R.job && (R.jobTarget === id || R.origin === id))) covered(R, id);
      }
      R.msgs.push(m); have[m.id] = m; added.push(m);
    });
    if (!added.length) return;
    R.msgs.sort(function (a, b) { return a.id - b.id; });
    if (R.msgs.length > KEEP) R.msgs.splice(0, R.msgs.length - KEEP);
    added.forEach(function (m) {
      // 另一台裝置可能已經替同一角色回覆。離線代答只涵蓋模型讀過的範圍。
      if (!m.recalled && own(R, m) && (!R.posting || R.posting !== m.cid)) covered(R, awaySeen(m) || m.id);
    });
    if (R.skip) return;                                    // App 剛從背景回來：還在確認哪些是離開時的舊話
    const draft=R.draft;
    if(draft?.writing && !draft.stop.signal.aborted && nextSentence(R,draft))draft.stop.abort();
    var P = R.pending;
    if (P && !P.revised && fresher(R, P.seen)) revise(R, P);
    const waiting = R.want;
    // 等候點名順序時，其他角色的普通接話屬於背景。即使選了每句都回，
    // 也保留原來點名的真人，除非有人再直接點名或引用。
    const asked = waiting && R.msgs.some(m => m.id === waiting && !m.recalled && directCall(R, m));
    const explicit = added.filter(m => m.id > Math.max(R.done, R.want) && !m.recalled &&
      (m.kind === 'text' || m.kind === 'bot') && directCall(R, m));
    consider(R, asked || explicit.length ? explicit : added);
    // 同一句點名多人時，前一位回覆一抵達便輪到下一位。
    if (R.want && !R.job && R.after?.length &&
        added.some(m => !m.recalled && m.id > R.want && m.kind === 'bot' && R.after.includes(author(m)))) {
      clearTimeout(R.t);
      speak(R);
    }
  }
  /** 清空訊息時同步移除本分頁的送達時間。 */
  function cleared(R, upto) {
    if (!active(R) || !Number.isFinite(upto) || upto <= 0) return;
    retract(R.id,upto,true);
    R.msgs = R.msgs.filter(function (m) { return m.id > upto; });
    resetPace(R);
    covered(R, upto);
  }
  /** 代答等情況已處理到 seen 那一則，之前的舊稿不再送出。 */
  function covered(R, seen) {
    if (seen > R.done) R.done = seen;
    if (R.want && R.want <= R.done) R.want = 0;
    if (R.job && (R.jobTarget <= seen || R.origin <= seen)) {
      finish(R, R.job);
    }
  }
  /** 有新訊息：我帶來的角色要不要接話 */
  function consider(R, added) {
    var cfg = cfgOf(R), hit = null;
    if (!cfg) return;
    added.forEach(function (m) { if (m.id > Math.max(R.done, R.want, hit?.id || 0) && calls(R, m, cfg)) hit = m; });
    if (!hit) return;
    if (hit.kind === 'bot' && botRun(R) >= BOT_RUN) return;   // 角色已經連著聊好幾句了：等真人
    R.want = hit.id; R.wantAt = Date.now();
    soon(R, hit, cfg);
  }
  function soon(R, hit, cfg) {
    if (R.dead || R.job || !R.want) return;
    clearTimeout(R.t);
    // 角色名單、僅點名設定可能比訊息晚到。重新排程時依當前公開資訊
    // 決定順位，但時間仍從收到同一則訊息起算，背景時間也只扣一次。
    hit = hit || R.msgs.find(m => m.id === R.want);
    cfg = cfg || cfgOf(R);
    if (!hit || !calls(R, hit, cfg)) { R.want = 0; return; }
    var o = order(R, hit);
    R.after = o.before;
    // 預設最快時，前一位沒接話不必空等九秒。每增加一位被點名的
    // 角色就多留一些時間，指定打字速度時仍保留原本的順序與上限。
    const paced = [60,70,80].includes(cfg.groupRole?.wpm);
    R.hold = paced ? BOT_HOLD : Math.min(BOT_HOLD, BOT_NAMED + Math.max(0,o.before.length - 1) * 750);
    const wait = o.rank && !o.before.length ?
      Math.min(BOT_HOLD, BOT_RESERVE + (o.rank - 1) * BOT_TURN) : BOT_START + o.rank * BOT_TURN;
    R.t = setTimeout(function () { speak(R); }, Math.max(0,wait - (Date.now() - R.wantAt)));
  }
  function speak(R) {
    if (R.dead || R.job || !R.want) return;
    var cfg = cfgOf(R), target = R.msgs.find(m => m.id === R.want);
    if (!target || !calls(R, target, cfg) || R.want <= R.done || Date.now() - (R.wantAt || 0) > BOT_STALE) { R.want = 0; return; }   // 請 TA 離開了、已經回過、收到太久了
    if (!R.scope && !R.checking && !document.hidden) loadScope(R, true);
    if (document.hidden || R.checking || !permitted(R.scope)) return;   // 先記著：回到前景、讀到授權時再試
    var w0 = R.want, wait = (R.after || []).filter(function (k) { return !R.msgs.some(function (m) { return m.id > w0 && !m.recalled && m.kind === 'bot' && author(m) === k; }); });
    const remaining = R.hold - (Date.now() - R.wantAt);
    if (wait.length && remaining > 0) {
      clearTimeout(R.t);
      // incoming() 會在前一位回覆時立刻喚醒，這裡只排一次截止計時。
      R.t = setTimeout(function () { speak(R); }, remaining);
      return;
    }
    var want = R.want;
    R.want = 0; R.done = Math.max(R.done, want, lastId(R));   // 一批最多回一次：這之前的都算回過了
    R.job = ++jobs; R.origin = want;
    R.timing = { start:R.wantAt, queue:Math.max(0,Date.now()-R.wantAt), model:0, prepare:0, post:0 };
    R.profileKey = profileKey(cfg);
    write(R, R.job, want, false);
  }
  /** 請模型寫一句（revised：打字到一半看到新的話，重寫的那一次） */
  function write(R, job, target, revised, replaceAfter) {
    var cfg = cfgOf(R), g = R.mine, t0 = Date.now();
    if (!cfg || profileKey(cfg) !== R.profileKey || !permitted(R.scope) || botRun(R) >= BOT_RUN ||
        !R.msgs.some(m => m.id === R.origin && calls(R, m, cfg)) ||
        !R.msgs.some(m => m.id === target && !m.recalled)) return finish(R, job);
    if (R.reader) R.reader.abort();
    R.draft = null;
    const reader = R.reader = new AbortController();
    R.jobEpoch = R.scope.epoch;
    R.jobTarget = target;
    setTyping(R, g.name);                                  // 聊天室標題下面顯示「… 正在輸入…」
    api('/api/link/reply', { characterId: cfg.charId, guestKey: g.key, roomId: R.id, origin: R.origin, messageId: target, epoch: R.jobEpoch,
      draft: revised ? undefined : job, replaceAfter }, reader.signal).then(function (r) {
      if (R.job !== job || R.reader !== reader) return;
      if (!authorized(R, job) || ((r?.text || r?.interrupted) && r.epoch !== R.jobEpoch)) return finish(R, job);
      if (!r?.text && !r?.interrupted) {
        if (r?.mock) note(R,'mock','還沒設定 AI，你在的時候 ' + g.name + ' 沒辦法用這台回話');
        else if (r?.filtered) note(R,'filtered',g.name + ' 這次的回覆沒有可用內容、重複或混入別人的台詞，已略過。');
        else if (r?.error) note(R,'model','這次模型沒有產生回覆，請確認模型連線與額度。');
        return finish(R, job);
      }
      const elapsed = Math.max(0,Date.now() - t0);
      const model = Math.min(elapsed,Math.max(0,Math.round(Number(r.modelMs)||0)));
      R.timing.model += model;
      R.timing.prepare += elapsed-model;
      const draft=R.draft;
      if (r.interrupted) {
        // Wait for the first stream to settle. Revalidate after abort,
        // consume the one allowed rewrite and read a new server snapshot.
        const next=!revised && draft?.stop.signal.aborted &&
          draft.seen===r.seen && nextSentence(R,draft);
        if (!next) return finish(R,job);
        R.done=Math.max(R.done,next);
        if (R.want<=R.done) R.want=0;
        return write(R,job,next,true,draft.seen);
      }
      R.draft=null;
      var seen = Math.max(Number(r.seen) || 0, target);
      if (seen > R.done) R.done = seen;                      // 模型已經看過的話（例如剛好先到的其他角色那句）算回過了
      if (R.want && R.want <= R.done) R.want = 0;
      const first=Number.isSafeInteger(r.firstOutputMs)&&r.firstOutputMs>=0&&r.firstOutputMs<=model?r.firstOutputMs:null;
      const rate=[60,70,80].includes(cfg.groupRole?.wpm)?cfg.groupRole.wpm:0;
      var P = R.pending = { job: job, target: target, model, first, rate, text: String(r.text).slice(0, 2000), epoch: r.epoch, seen: seen, revised: revised, t: 0,
        stamp: L.sendChecked && typeof r.stamp === 'string' && Number(r.seen) === seen && /^[0-9a-f]{64}$/.test(r.stamp) ? r.stamp : null };
      // The server may already have returned a newer explicit question
      // than the one that opened this read. Keep the original guard,
      // and point the checked answer at the question it actually used.
      if (P.stamp && Number.isSafeInteger(r.directId) && r.directId>target && r.directId<=seen) P.target=r.directId;
      // A buffered answer can finish just before the next sentence
      // arrives. Only keep the first read's verified speaker and span.
      if(P.stamp && P.target===R.origin && draft?.seen===seen && !revised)
        P.continuation={job,seen,member:draft.member};
      if (!revised && fresher(R, seen)) return revise(R, P);  // 寫的時候就有人先說了
      // A checked continuation by the same speaker gets just one typing
      // interval. A different speaker or a change in the speaking order
      // still starts a fresh interval. Never skip the room's cooldown.
      const now=Date.now(),began=P.stamp&&replaceAfter!==undefined?R.timing.start+R.timing.queue:t0;
      const pace=typingMs(P.text,cfg)-Math.max(0,now-began);
      P.t = setTimeout(function () { ready(R, P); },Math.max(pace,R.at+(P.stamp?6000:BOT_GAP)-now,0));
    }, function (e) {
      if (R.job !== job || R.reader !== reader) return;
      if (active(R) && e?.code==='guest_dialogue') note(R,'err','群聊角色元件暫時無法載入，請檢查連線後重試。');
      else if (active(R) && e?.code==='guest_book') note(R,'err','讀不到這份群世界書，請重新載入並核對內容。');
      else if (active(R) && e && /找不到這個角色|拉黑/.test(e.message || '')) note(R, 'err', g.name + ' 沒辦法回話：' + e.message);
      finish(R, job);
    });
  }
  // 點名後，同一人接著補充的文字也要讓角色看到。只在已有回合內
  // 改寫一次，既不以暱稱推測作者，也不讓沒點名的插話單獨觸發。
  function followUp(R, seen) {
    const cfg = cfgOf(R), invitation = R.msgs.find(m=>m.id===R.origin && !m.recalled && m.kind==='text');
    for (let i=R.msgs.length-1;i>=0 && R.msgs[i].id>seen;i--) {
      const m=R.msgs[i];
      if (!m.recalled && destination(m,R.mine)!==false && (m.kind==='bot' ? !own(R,m) :
        calls(R,m,cfg) || m.kind==='text' && !!m.sender && m.sender===invitation?.sender)) return m;
    }
  }
  // Only the message number and two flags cross into the local endpoint.
  // No message content, display name or contact data.
  function pendingTurnUpdate(room, character, key, epoch, origin, seen, member, required, verifiedMember) {
    const R=rooms[room];
    if(!R || !member || document.hidden || R.skip || R.checking || R.pending || R.posting ||
       R.charId!==character || !R.mine || R.mine.key!==key || R.mine.owner!==me?.id ||
       R.jobEpoch!==epoch || R.origin!==origin || R.jobTarget!==origin ||
       !R.reader || R.reader.signal.aborted || !authorized(R,R.job))return null;
    const invitation=R.msgs.find(m=>m.id===origin);
    if(!invitation || invitation.kind!=='text' || invitation.sender!==member ||
       invitation.recalled || !directCall(R,invitation))return null;

    // Another explicit question for this exact seat takes priority.
    // Ordinary comments by others can invalidate a direct question's
    // stamp, but cannot change who asked it.
    for(let i=R.msgs.length-1;i>=0 && R.msgs[i].id>seen;i--){
      const m=R.msgs[i];
      if(m.recalled || required && m.id!==required || destination(m,R.mine)===false)continue;
      if(m.kind!=='text'){if(m.kind==='bot')return null;continue;}
      if(!m.sender || !Number.isSafeInteger(m.id) || m.reply && m.reply!==origin ||
         required && verifiedMember!==m.sender)return null;
      const addition=m.sender===member, invited=destination(m,R.mine)===true;
      if(!addition && !invited && (destination(invitation,R.mine)!==true || directCall(R,m)))return null;
      return {id:m.id,addition,invited};
    }
    return null;
  }
  // A first, directly addressed draft can be interrupted by its author.
  // This signal is local to one read. A second call or a rewritten draft
  // must never inherit the listener or trigger another rewrite.
  function watchDraft(room, character, key, epoch, origin, seen, member, job) {
    const R=rooms[room];
    if(!R || R.draft || R.job!==job || R.jobTarget!==origin || R.origin!==origin ||
       R.charId!==character || !R.mine || R.mine.key!==key || R.mine.owner!==me?.id ||
       !member || R.jobEpoch!==epoch || !Number.isSafeInteger(seen) || seen<origin ||
       !authorized(R,job) || !R.reader || R.reader.signal.aborted ||
       R.skip || R.checking || document.hidden || R.posting || R.pending ||
       !R.msgs.some(m=>m.id===origin && !m.recalled && m.kind==='text' &&
         m.sender===member && destination(m,R.mine)===true))return null;
    const stop=new AbortController();
    const draft=R.draft={job,seen,member,stop,writing:false};
    return {signal:stop.signal,started(){
      // Some providers cannot interrupt prompt evaluation. Wait for
      // output to prove that the first request has left this stage.
      // The marker carries no text and cannot start a second model.
      if(R.draft!==draft || draft.writing)return;
      draft.writing=true;
      if(nextSentence(R,draft))stop.abort();
    }};
  }
  function nextSentence(R, draft) {
    return draft&&R.draft===draft?continuation(R,draft):0;
  }
  function continuation(R, draft) {
    if(!draft || R.skip || R.checking || document.hidden ||
       !authorized(R,draft.job) || R.pending || R.posting || R.jobTarget!==R.origin ||
       !R.reader || R.reader.signal.aborted)return 0;
    const added=R.msgs.filter(m=>m.id>draft.seen);
    // Another author, a quote, recall, new invitation or bot can change
    // the turn. Leave these cases to the regular checked reply path.
    if(!added.length || added.some(m=>m.kind!=='text' || m.sender!==draft.member ||
        !Number.isSafeInteger(m.id) || m.recalled || m.reply || destination(m,R.mine)!=null ||
        directCall(R,m)))return 0;
    return added[added.length-1].id;
  }
  function fresher(R, seen) { return !!followUp(R,seen); }
  function revise(R, P) {
    clearTimeout(P.t); if (R.pending === P) R.pending = null;
    var to = followUp(R,P.seen)?.id || P.target;
    if (R.msgs.some(function (m) { return m.id === to && m.kind === 'bot'; }) && botRun(R) >= BOT_RUN) return finish(R, P.job);   // 角色們已經說夠多了
    const after=continuation(R,P.continuation)===to?P.seen:undefined;
    write(R, P.job, to, true, after);
  }
  function authorized(R, job) {
    if (!job || job !== R.job || !permitted(R.scope) || R.jobEpoch !== R.scope.epoch) return false;
    const cfg = cfgOf(R);
    return !!cfg && profileKey(cfg) === R.profileKey && botRun(R) < BOT_RUN && R.msgs.some(m => m.id === R.origin && calls(R, m, cfg)) &&
      R.msgs.some(m => m.id === R.jobTarget && !m.recalled);
  }
  // Both the initial send and a rate-limit retry need a complete view
  // of new messages and the room revision. A failed refresh or a backlog
  // leaves the old draft unsent. The watcher handles later messages.
  async function recheck(R, P) {
    if (!authorized(R, P.job)) return false;
    const res = await L.messages(R.id, { after: lastId(R), limit: 50 });
    if (!authorized(R, P.job) || !Array.isArray(res?.messages) || res.more) return false;
    if (R.checking || (res.rev && R.info?.rev !== res.rev)) await loadScope(R, true);
    if (R.checking || !authorized(R, P.job)) return false;
    incoming(R, res.messages, res);
    return authorized(R, P.job) && !fresher(R, P.seen);
  }
  async function ready(R, P) {
    if (R.pending !== P || P.job !== R.job) return;
    try {
      // 新伺服器在發言鎖內驗證整段版本、成員和同意。無版本、正在重新
      // 確認授權或舊版伺服器，仍走完整的讀取路徑。
      const ok = P.stamp && !R.checking ? authorized(R, P.job) : await recheck(R, P);
      if (R.pending !== P || R.job !== P.job) return;  // rephrased, recalled or already answered
      R.pending = null;
      if (ok && (await send(R, P, L.clientId(), 0)) === true) return;
    } catch { /* Leave a failed request unsent. */ }
    finish(R, P.job);
  }
  function finish(R, job) {
    if (R.job !== job) return;
    R.receipt?.close();
    R.job = 0; R.origin = 0; R.posting = null; R.timing = null; R.draft=null;
    if (R.reader) { R.reader.abort(); R.reader = null; }
    if (R.pending) { clearTimeout(R.pending.t); R.pending = null; }
    if (R.retry) R.retry();
    setTyping(R, '');
    if (R.want) soon(R);
  }
  function resetPace(R){
    const had=!!R.lastTiming||!!R.recentPace;
    R.lastTiming=R.recentPace=null;
    if(had)emit('pace-clear',{room:R.id});
  }
  function abandon(R) {
    clearTimeout(R.t); R.want = 0; resetPace(R);
    finish(R, R.job);
  }
  // 新資料庫會在聊天室寫入鎖內核對這份草稿。只有明確缺少
  // send_turn 時才使用舊版，且第一次改走舊版前再確認一次最新對話。
  async function postTurn(R, P, cid) {
    if (P.stamp) return L.sendChecked(R.id, R.key, P.text, P.epoch, R.origin, P.target, P.seen, cid, P.stamp);
    if (L.sendTurn && !R.session.legacy) {
      try {
        return await L.sendTurn(R.id, R.key, P.text, P.epoch, R.origin, P.target, P.seen, cid);
      } catch (err) {
        if (err?.code !== 'TURN_MISSING' || !authorized(R, P.job)) throw err;
        R.session.legacy = true;
        if (!await recheck(R, P)) return null;
      }
    }
    if (!authorized(R, P.job) || fresher(R, P.seen)) return null;
    return L.send(R.id, 'bot', P.text, { epoch: P.epoch }, cid);
  }
  // A room notification is only a wake-up. The shell's authenticated
  // messages read can prove a checked post committed before its POST
  // response arrives. Never accept an iframe event or a matching name.
  async function postOrReceipt(R, P, cid) {
    if (!P.stamp || !cid || !R.watcher) return postTurn(R, P, cid);
    let settle, timer, wakeTimer, woken = false;
    const received = new Promise(resolve => { settle = resolve; });
    const receipt = R.receipt = {
      close(row) {
        if (R.receipt !== receipt) return;
        R.receipt = null;
        clearTimeout(timer);
        clearTimeout(wakeTimer);
        settle(row);
      },
      observe(list, res) {
        if (R.receipt !== receipt || R.posting !== cid || R.checking || R.skip || document.hidden ||
            !authorized(R, P.job) || R.mine?.owner !== me?.id || !R.key || R.key !== R.mine?.key ||
            !res?.rev || res.rev !== R.info?.rev || res.more !== false || res.cleared >= R.origin ||
            !Array.isArray(list) || res.messages !== list) return;
        const match = m => m && Number.isSafeInteger(m.id) && m.id > P.seen && m.room === R.id &&
          m.sender === me.id && m.kind === 'bot' && m.meta?.key === R.key && m.cid === cid &&
          m.body === P.text && m.recalled === false;
        const row = list.find(match);
        // Process recalls and other writes in the entire batch first.
        if (row && R.msgs.some(m => m.id === row.id && match(m))) receipt.close(row);
      }
    };
    // A lost Realtime notification need not hold the next invitation
    // until the full HTTP timeout. Use the existing reader at most once.
    function wake() {
      if (woken || R.receipt !== receipt || R.posting !== cid || R.checking || R.skip ||
          document.hidden || !authorized(R, P.job)) return;
      woken = true;
      R.watcher.now();
    }
    wakeTimer = setTimeout(wake, 1800);
    try {
      return await Promise.race([received, postTurn(R, P, cid).catch(e => {
        if (R.receipt !== receipt || !authorized(R, P.job) || document.hidden || R.checking ||
            (e?.code !== 'NET' && e?.code !== 'HTTP')) throw e;
        // Lost response, unknown outcome. Give one ordinary read a short
        // chance to find the original row. Do not submit the draft again.
        timer = setTimeout(() => receipt.close(), 1500);
        wake();
        return received;
      })]);
    } finally { receipt.close(); }
  }
  /** LINK_RATE 只重試一次，沿用同一個 client id。 */
  function send(R, P, cid, tries) {
    if (!authorized(R, P.job) || fresher(R, P.seen)) return Promise.resolve();
    R.posting = cid;
    function retry(ms) {
      if (tries || !authorized(R, P.job)) return;
      R.posting = null;
      return new Promise(function (done) {
        var id = setTimeout(function () {
          R.retry = null;
          recheck(R, P).then(ok => ok && !R.want ? send(R, P, cid, 1) : null).then(done, () => done());
        }, ms);
        R.retry = function () { clearTimeout(id); R.retry = null; done(); };
      });
    }
    const startedPost = Date.now();
    return postOrReceipt(R, P, cid).then(async function (m) {
      // The original HTTP response may race the room revision notice.
      // Wait for the existing permission read, never revive a retired job.
      if (R.checking && R.job === P.job) await R.refresh;
      if (R.checking || !authorized(R, P.job)) return;
      R.timing.post += Math.max(0,Date.now()-startedPost);
      if (P.stamp && Number.isSafeInteger(m?.retryMs) && m.retryMs > 0 && m.retryMs <= BOT_GAP) return retry(m.retryMs);
      if (m?.stale && P.stamp && !P.revised) {
        // 寫入鎖內發現新話。只在確有新對象時改寫一次，不補發原稿。
        R.posting = null;
        await recheck(R, P);
        if (authorized(R, P.job) && fresher(R, P.seen)) {
          revise(R, P);
          return true;
        }
      }
      if (!m?.id || m.recalled || R.msgs.some(x => x.id === m.id && x.recalled)) {
        if (m !== undefined) R.watcher?.now();
        return;
      }
      R.at = Date.now();
      const {start,queue,model,prepare,post}=R.timing;
      const total=R.at-start, wait=total-queue-model-prepare-post;
      // 只有本人目前的聊天室能查看最後一次成功送出的分段耗時。
      // 不記錄對話、服務商、身份、時間點，不寫入備份或送往伺服器。
      if (wait>=0 && total<=BOT_STALE) {
        R.lastTiming={queue,prepare,model,wait,post,total};
        recordPace(R,P,m,total);
      }
      incoming(R, [m]);
      emit('sent', { room: R.id, msg: m });
      if (active(R)) awayCheck(R.id, m);
    }, function (e) {
      if (authorized(R,P.job)) R.timing.post += Math.max(0,Date.now()-startedPost);
      if (e?.code === 'LINK_RATE') return retry(BOT_GAP);
    });
  }
  /** 頁內後端（外殼的 fetch 接 /api/*）：你自己的模型寫一句、讀角色卡（人設只在這台裝置組成提示詞） */
  function api(path, body, signal) {
    return window.fetch(path, { method: 'POST', signal: signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (res) {
      return res.text().then(function (s) {
        var j = null; try { j = s ? JSON.parse(s) : null; } catch (e) { j = null; }
        if (!res.ok) {
          const error=new Error((j && j.error) || ('HTTP ' + res.status));
          if ((res.status===503 && j?.code==='guest_dialogue') || (res.status===409 && j?.code==='guest_book')) error.code=j.code;
          throw error;
        }
        return j;
      });
    });
  }

  // ---------- 主人不在時也能說話：我帶來的角色 ----------
  /** 雲端（Supabase）：資料庫函式、官方後端。keep：頁面正在關也要送出去（用上一次拿到的登入 token） */
  function cloud(path, body, keep, signal) {
    var state = away;
    var c = window.YOWEN_AUTH_CONFIG || {}, url = String(c.supabaseUrl || '').replace(/\/+$/, ''), key = String(c.supabasePublishableKey || c.supabaseAnonKey || '');
    if (!url) return Promise.reject(new Error('沒有接上雲端'));
    var go = function (t) {
      if (!t) { var e0 = new Error('要先登入'); e0.status = 401; throw e0; }
      var h = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }; if (key) h.apikey = key;
      var o = { method: 'POST', headers: h, body: JSON.stringify(body || {}) };
      if (keep) o.keepalive = true; else o.signal = signal;   // 代說請求可能需要等待前一位、模型和伺服器發言間隔
      return window.fetch(url + path, o).then(function (r) {
        return r.text().then(function (s) {
          var j = null; try { j = s ? JSON.parse(s) : null; } catch (e) { j = null; }
          if (r.ok) return j;
          var er = j && j.error, e = new Error(String((er && (er.message || er)) || (j && j.message) || ('HTTP ' + r.status))); e.status = r.status; throw e;
        });
      });
    };
    if (keep && lastTok) return go(lastTok);
    var Y = window.YowenID;
    return Promise.resolve().then(function () {
      if (!current(state) || signal?.aborted) throw Error('已停止');
      return Y && Y.accessToken ? Y.accessToken() : '';
    }).then(function (t) {
      if (!current(state) || signal?.aborted) throw Error('已停止');
      lastTok = t || '';
      return go(lastTok);
    });
  }
  function cardStore() { return (me && me.id && read('warmth.link.card.' + me.id)) || {}; }
  function cardSave(st) { if (me && me.id) try { localStorage.setItem('warmth.link.card.' + me.id, JSON.stringify(st)); } catch (e) { /* 略過 */ } }
  /** 代答卡只在聯機好友核對並明確同意時更新。
      背景只檢查本機能否回覆、重試待撤銷的授權或清除失效角色。
      舊版雜湊不能視為同意。'?' 為還未收到清除確認。 */
  function cardSync(R) {
    // A damaged local profile must never block a pending withdrawal.
    if (!invitationOf(R) || cardOff || R.dead) return;
    R.cardP = (R.cardP || Promise.resolve()).then(function () { return cardOnce(R); }).catch(function (e) { if (active(R) && e?.code === 'MISSING') cardOff = true; });   // 一次一個，最後一次照最新的設定
  }
  function cardOnce(R) {
    var c0 = invitationOf(R); if (!c0 || cardOff || R.dead) return;
    return api('/api/link/card', { characterId: c0.charId }).catch(function (e) {
      if (e && /找不到這個角色/.test(e.message || '')) return { persona: '', ready: false };   // 這台把角色刪了：伺服器上的角色卡也清掉
      throw e;
    }).then(function (d) {
      var cfg = invitationOf(R); if (R.dead || !cfg || cfg.charId !== c0.charId || cardOff) return;   // 等的時候改了設定：用改過的
      var was = R.ready; R.ready = !!(d && d.ready);
      if (R.ready && !was) aliveSoon(300);
      // Never transfer a local persona from the watcher. A new card can
      // only be submitted via the reviewed sheet, including after restore.
      var st=cardStore(), pending=st[R.id]==='?';
      var usable=!!String(d?.persona||'').trim();
      if(!pending && usable && (cfg.away===true||cfg.away===false&&cfg.reviewed===true)){
        R.cardClear=false;
        return;
      }
      if(!pending && R.cardClear)return;
      var clear=()=>L.rpc('guest_card',{p_room:R.id,p_key:R.mine.key,p_persona:null,p_every:false});
      const revoke=pending||cfg.reviewed===true||cfg.away===true;
      return (revoke?L.rpc('guest_review',{p_room:R.id,p_owner:me.id,p_key:R.mine.key,p_op:'stop'})
        .catch(e=>{if(e?.code==='MISSING'&&active(R))return clear();throw e;}):clear()).then(function (r) {
        if(!active(R)||r?.away!==false)return;
        var s2=cardStore();
        if(s2[R.id]===st[R.id]){delete s2[R.id];cardSave(s2);}
        R.cardClear=true;
      });
    });
  }
  function aliveRooms() { var ids = []; each(function (R) { if (R.ready && R.mine && !R.dead) ids.push(R.id); }); return ids; }
  function aliveSoon(ms) { clearTimeout(aliveT); aliveT = setTimeout(aliveNow, ms); }
  /** 報「我在」：App 開著、這台會回話的聊天室，25 秒一次（背景時不報；回到前景馬上報） */
  function aliveNow() {
    aliveT = 0;
    if (cardOff || !me || document.hidden || !current(away)) return;
    var state = away, ids = aliveRooms(), Y = window.YowenID;
    if (ids.length) L.rpc('guest_alive', { p_rooms: ids }).catch(function (e) { if (current(state) && e?.code === 'MISSING') cardOff = true; });
    if (Y && Y.accessToken) Promise.resolve(Y.accessToken()).then(function (t) { if (t && current(state)) lastTok = t; }, noop);   // 頁面突然關掉時報「不在」要用
    var cs = cardStore();
    each(function (R) { if ((!R.ready || cs[R.id] === '?') && R.mine && !R.dead) cardSync(R); });   // 這台還沒設定 AI 的：看看設定好了沒（好了就開始報「我在」）；關掉時沒清成的：再清一次
    if (Object.keys(rooms).length) aliveSoon(ALIVE_EVERY);
  }
  /** App 放到背景、頁面要關：馬上報「不在」，別人的 App 就能請官方模型代說 */
  function aliveOff() {
    clearTimeout(aliveT); aliveT = 0;
    var ids = aliveRooms(); if (cardOff || !ids.length) return;
    cloud('/rest/v1/rpc/warmth_link_guest_alive', { p_rooms: ids, p_off: true }, true).catch(noop);
  }

  // ---------- 主人不在時也能說話：別人帶來的角色 ----------
  function awayName(room) { if (!current(away)) return ''; var T = away.typing[room]; return (T && Object.keys(T)[0]) || ''; }
  function awayTyping(room, name, d) {
    var T = away.typing[room] || (away.typing[room] = Object.create(null));
    T[name] = Math.max(0, (T[name] || 0) + d); if (!T[name]) delete T[name];
    if (!Object.keys(T).length) delete away.typing[room];
    var R = rooms[room];
    emit('typing', { room: room, name: (R && !R.dead && R.typing) || awayName(room) });
  }
  function awayNote(room, text) { if (away.told.has(room + text)) return; cache(away.told, room + text, true, 128); emit('note', { room: room, text: text }); }
  /** 聊天室裡哪些別人帶來的角色有角色卡（20 秒內不重問） */
  function cardsOf(room) {
    var state = away, c = state.cards.get(room);
    if (c && Date.now() - c.at < 20000) return c.p;
    var p = L.rpc('guest_cards', { p_room: room }).then(function (x) { return Array.isArray(x) ? x : []; }, function (e) { if (current(state) && e?.code === 'MISSING') state.off = true; return []; });
    cache(state.cards, room, { at: Date.now(), p: p }, 128);
    return p;
  }
  function infoOf(room) {
    var R = rooms[room]; if (R && R.info) return Promise.resolve(R.info);
    var c = away.info.get(room);
    if (c && Date.now() - c.at < 20000) return c.p;
    var p = L.room(room).catch(function () { return null; });
    cache(away.info, room, { at: Date.now(), p: p }, 128);
    return p;
  }
  // The sender may have no local character (and thus no room watcher).
  // The open chat can still retire directed lookups, timers and retries.
  // Keep bounded receipt numbers only, scoped to this login.
  function withdrawn(state,room,id) {
    return state.removed.has(room+':'+id)||id<=(state.removed.get(room)||0);
  }
  function retract(room,id,through=false) {
    const state=away;
    if (!current(state)||typeof room!=='string'||!room||!Number.isSafeInteger(id)||id<=0) return;
    if (through) cache(state.removed,room,Math.max(state.removed.get(room)||0,id),1024);
    else cache(state.removed,room+':'+id,id,1024);
    for (const [ctrl,r] of state.delivery) {
      if (r.room===room && (withdrawn(state,room,r.id) || r.source && withdrawn(state,room,r.source))) ctrl.abort();
    }
  }
  // A shared card can be enabled, replaced or withdrawn during the normal
  // 20-second discovery cache. Verify only fresh, explicit invitations.
  // Both receipts of a paired send arrive in the same turn; flush them
  // together without waiting on a timer or retaining the transcript.
  function checkDirected(state, room, m) {
    const g=m.meta.to_guest,id=m.id;
    if (m.kind!=='text'||!Number.isSafeInteger(id)||id<=0||typeof m.sender!=='string'||!m.sender||
        !g||g.owner===m.sender||!['owner','key','name'].every(k=>typeof g[k]==='string'&&g[k])||
        state.asked.has(room+':'+g.owner+':'+id)||withdrawn(state,room,id)) return;
    const ref=room+':'+id;
    if (state.verifying.has(ref)) return;
    state.verifying.add(ref);
    let batch=state.direct.get(room);
    if (!batch||batch.length===2) {
      batch=[];
      state.direct.set(room,batch);
      Promise.resolve().then(function () {
        if (state.direct.get(room)===batch) state.direct.delete(room);
        if (!current(state)||state.off) return;
        const open=batch.filter(r=>!r.recalled);
        if (open.length) return verifyDirected(state,room,open);
      }).catch(noop).finally(()=>batch.forEach(r=>state.verifying.delete(room+':'+r.id)));
    }
    batch.push({id,sender:m.sender,owner:g.owner,key:g.key,name:g.name,at:Date.now(),directed:true,
      get recalled(){ return withdrawn(state,room,id); }});
  }
  // Ordinary group text and quotes have no to_guest metadata. Recheck
  // the sender's receipt once, even if the discovery cache was empty.
  // Never retain the quoted text or let a quote inherit another seat.
  function checkCalls(state,room,m,hint) {
    const {id,sender,reply}=m,ref=room+':'+id;
    if (m.kind!=='text' || m.edited || !Number.isSafeInteger(id) || id<=0 ||
        typeof sender!=='string' || !sender || withdrawn(state,room,id) ||
        state.verifying.has(ref) || !Array.isArray(hint.calls) ||
        !hint.calls.length || hint.calls.length>50) return;
    const text=String(m.body||'').toLowerCase(),owners=new Set();
    for (const x of hint.calls) {
      if (!x || !['owner','key','name'].every(k=>typeof x[k]==='string' && x[k]) ||
          x.owner===sender || owners.has(x.owner)) return;
      if (x.source===null ? !text.includes(x.name.toLowerCase()) :
          !Number.isSafeInteger(x.source) || x.source<1 || x.source>=id ||
          x.source!==reply || x.owner!==hint.replyOwner || x.key!==hint.replyKey) return;
      owners.add(x.owner);
    }
    const at=Date.now();
    const batch=lineup(hint.calls,m).list.map(({owner,key,name,source},rank)=>({
      id,sender,owner,key,name,source,rank,at,
      get recalled(){return withdrawn(state,room,id) || !!source && withdrawn(state,room,source);}
    })).filter(r=>!r.recalled && !state.asked.has(room+':'+r.owner+':'+id));
    if (!batch.length) return;
    state.verifying.add(ref);
    verifyDirected(state,room,batch,true).catch(noop).finally(()=>state.verifying.delete(ref));
  }
  async function verifyDirected(state,room,batch,plain=false) {
    const ctrl=new AbortController();
    state.pending.add(ctrl);
    const timeout=laterFor(state,()=>ctrl.abort(),15000);
    const valid=()=>current(state)&&!state.off&&!ctrl.signal.aborted;
    try {
      const retry=plain?'callRetryAt':'directRetryAt';
      if (plain) state.delivery.set(ctrl,{room,id:batch[0].id,source:batch.length===1?batch[0].source:null});
      let matches,legacy=Date.now()<state[retry];
      if (!legacy) {
        try {
          matches=plain ? await L.rpc('call_checks',{p_room:room,p_id:batch[0].id},ctrl.signal)
            : await L.rpc('direct_checks',{p_room:room,p_ids:batch.map(x=>x.id)},ctrl.signal);
        } catch(e) {
          if (!valid()||e?.code!==(plain?'CALL_CHECK_MISSING':'DIRECT_CHECK_MISSING')) return;
          state[retry]=Date.now()+120000;
          legacy=true;
        }
      }
      if (!valid()) return;
      if (legacy) {
        // Only an explicit function-missing response enables compatibility.
        // No cached negative lists and no serial roster/card round-trips.
        const [cards,info,identity]=await Promise.all([
          L.rpc('guest_cards',{p_room:room},ctrl.signal),L.room(room),L.ready()
        ]);
        if (!valid()||!Array.isArray(cards)||!Array.isArray(info?.guests)||identity?.state!=='ok'||!identity.me?.id) return;
        if (plain && info.kind!=='group') return;
        matches=batch.filter(x=>x.sender===identity.me.id&&
          cards.some(c=>!c.mine&&c.owner===x.owner&&c.key===x.key)&&
          info.guests.some(g=>g.owner===x.owner&&g.key===x.key&&g.name===x.name));
      }
      if (!valid()||!Array.isArray(matches)||matches.length>batch.length||
          new Set(matches.map(x=>plain?x?.owner:x?.id)).size!==matches.length) return;
      const rows=matches.map(r=>batch.find(x=>x.id===r?.id&&x.sender===r.sender&&x.owner===r.owner&&
        x.key===r.key&&x.name===r.name&&(!plain||x.source===r.source)));
      if (!rows.every(Boolean)) return;
      // The server still checks actual presence, full consent, turn
      // ownership and delivery under the room lock. No model runs here.
      for (const r of rows) {
        const delay=BOT_START+(plain?r.rank*BOT_TURN:0);
        awayAsk(state,room,r,r,Math.max(0,delay-(Date.now()-r.at)),0);
      }
    } finally {
      clearFor(state,timeout);
      state.pending.delete(ctrl);
      if (plain) state.delivery.delete(ctrl);
    }
  }
  /** 我剛說的話（或我帶來的角色剛說的話）叫到了別人帶來的角色：主人不在的，請官方模型代 TA 接（扣我的額度） */
  function awayCheck(room, m, hint) {
    if (!m || !m.id || m.recalled || m.meta?.answered != null || (m.kind !== 'text' && m.kind !== 'bot')) return;
    var s = L.session(), a = (s && s.id) || '';
    if (!a || window.YowenID?.mode !== 'supabase') return;
    var state = away;
    if (a !== acct) { sync().then(function () { if (acct === a && current(away)) awayCheck(room, m, hint); }); return; }
    if (state.off) return;
    if (m.meta?.to_guest != null) return checkDirected(state,room,m);
    if (hint?.calls!=null) return checkCalls(state,room,m,hint);
    var R = rooms[room];
    if (m.kind === 'bot' && R && !R.dead && botRun(R) >= BOT_RUN) return;   // 角色已經連著聊好幾句了（伺服器也會擋）
    cardsOf(room).then(function (cards) {
      if (!current(state) || state.off || !cards.length) return null;
      return Promise.all([infoOf(room), L.ready()]).then(function (r) {
        var info = r[0], my = r[1] && r[1].me && r[1].me.id;
        if (!current(state) || state.off || !info || !my || m.sender !== my || m.recalled) return;
        var gs = info.guests || [], direct = info.kind === 'direct', t = String(m.body || '').toLowerCase(), o = lineup(gs, m);
        cards.forEach(function (c) {
          if (c.mine || c.owner === my) return;
          var g = gs.filter(function (x) { return x.owner === c.owner && x.key === c.key; })[0];
          if (!g || (m.kind === 'bot' && author(m) === seat(g))) return;
          var named = t.indexOf(String(g.name).toLowerCase()) >= 0, quoted = !!(hint && hint.replyKey === g.key &&
            (hint.replyOwner ? hint.replyOwner === g.owner : gs.filter(x=>x.key===g.key).length===1));
          if (!named && !quoted && !(c.every && direct)) return;
          var rank = 0; while (rank < o.list.length && seat(o.list[rank]) !== seat(g)) rank++;
          awayAsk(state, room, g, m, BOT_START + (rank < o.list.length ? rank : 0) * BOT_TURN, 0);
        });
      });
    }).catch(noop);
  }
  function awayAsk(state, room, g, m, wait, tries) {
    const gone=()=>m.recalled||withdrawn(state,room,m.id);
    if (!current(state) || state.off || gone()) return;
    var id = room + ':' + g.owner + ':' + m.id;
    if (!tries) {
      if (state.asked.has(id)) return;
      cache(state.asked, id, true, 1024);
    }
    laterFor(state, function () {
      if (state.off || gone()) return;
      var ctrl = new AbortController(), shown = false;
      state.pending.add(ctrl);
      state.delivery.set(ctrl,{room,id:m.id,source:m.source});
      var viable = () => current(state) && !ctrl.signal.aborted && !gone();
      // A transport failure doesn't tell us whether delivery committed.
      // Notify only the tab which submitted this verified invitation. No
      // automatic resend, model call, error text, role or message content.
      const unconfirmed=()=>{
        if (m.directed===true && viable() && !state.off)
          emit('unconfirmed',{room,id:m.id});
      };
      var timeout = laterFor(state, () => { unconfirmed(); ctrl.abort(); }, 150000);
      var st = laterFor(state, function () {
        if (viable()) { shown = true; awayTyping(room, g.name, 1); }
      }, AWAY_SHOW);   // 很快就說「不用」的不閃一下
      cloud('/functions/v1/llm/link/away', { room: room, owner: g.owner, trigger: m.id }, false, ctrl.signal).then(function (r) {
        if (!viable()) return;
        if (r && r.msg && r.msg.id) return awayGot(room, r.msg);
        if (r && r.again && tries < AWAY_RETRY) return answered(room, g, m).then(function (yes) { if (!yes && viable()) awayAsk(state, room, g, m, Number(r.again) || 8000, tries + 1); });
      }, function (e) {
        if (!viable()) return;
        var s = e && e.status;
        if (s === 404 || s === 501) { state.off = true; return; }   // 伺服器還沒開通
        if (!s || s===408 || s>=500) unconfirmed();
        if (s === 402 || s === 403 || s === 429) awayNote(room, g.name + ' 沒辦法代說：' + String((e && e.message) || '').slice(0, 140));
      }).finally(function () {
        state.pending.delete(ctrl);
        state.delivery.delete(ctrl);
        clearFor(state, timeout); clearFor(state, st);
        if (shown && current(state)) awayTyping(room, g.name, -1);
      }).catch(noop);
    }, wait);
  }
  /** 這個角色在那一句之後說過話了嗎（再問一次之前看一下） */
  function answered(room, g, m) {
    return L.messages(room, { after: m.id, limit: 50 }).then(function (res) {
      return ((res && res.messages) || []).some(function (x) { return x.kind === 'bot' && author(x) === seat(g); });
    }, function () { return false; });
  }
  function awayGot(room, msg) {
    var R = rooms[room];
    if (R && !R.dead) incoming(R, [msg]);                    // 也可能叫到我帶來的角色（角色之間接話）
    emit('sent', { room: room, msg: msg });
  }

  // ---------- 盯哪些聊天室 ----------
  function watch(id, key, charId, my) {
    var R = rooms[id] = { id: id, key: key, charId: charId, session: away, scopeId: 0, msgs: [], info: null, mine: null, scope: null, watcher: null, done: 0, want: 0, wantAt: 0, wait: BOT_START, after: [],
      job: 0, jobTarget: 0, pending: null, at: 0, t: 0, told: {}, typing: '', skip: false, dead: false, ready: false, cardClear: false, cardP: null };
    Promise.all([L.room(id), L.messages(id, { limit: 40 })]).then(function (r) {
      if (!active(R) || my !== gen) return;
      if (!setInfo(R, r[0])) return;
      R.msgs = (r[1].messages || []).slice(-KEEP);
      R.done = Math.max(lastId(R), Number(r[1].last_id) || 0);   // 開始盯之前的話不回
      loadScope(R);
      cardSync(R);
      if (!aliveT) aliveSoon(ALIVE_EVERY);
      R.watcher = L.watchRoom(id, { after: lastId(R), rev: r[0].rev, cleared: r[1].cleared, first: 1500,
        onMessages: function (list, res) {
          incoming(R, list, res);
          R.receipt?.observe(list, res);
        },
        onRev: function () { loadScope(R, true); },
        onClear: function (upto) { cleared(R, upto); },
        onGone: function () { if (active(R)) forget(R); } });
    }, function (e) {
      if (!active(R)) return;
      if (e && e.code === 'LINK_FORBIDDEN') return forget(R);   // 不在這個聊天室了
      drop(R); later(20000);                                    // 連不上：等一下再試
    });
  }
  /** 讀到聊天室資料：我帶來的角色還在嗎 */
  function setInfo(R, info) {
    R.info = info || null; R.mine = null;
    ((info && info.guests) || []).forEach(function (g) { if (g.mine) R.mine = g; });
    if (R.mine && R.mine.key === R.key) return true;
    forget(R);                                                  // 角色被請出去了，或在別的地方換了一個：這台裝置的設定用不上了
    return false;
  }
  function loadScope(R, updateRoom = false) {
    return R.refresh = readScope(R, updateRoom);
  }
  async function readScope(R, updateRoom) {
    if (!active(R)) return;
    const sequence = ++R.scopeId;
    const valid = () => active(R) && sequence === R.scopeId;
    R.checking = true;
    try {
      if (updateRoom) {
        const info = await L.room(R.id);
        if (!valid() || !setInfo(R, info)) return;
      }
      const next = await L.rpc('ai', { p_room: R.id });
      if (!valid()) return;
      const previous = R.scope;
      R.scope = next || null;
      if (previous && (!permitted(next) || previous.epoch !== next.epoch)) abandon(R);
    } catch (e) {
      if (!valid()) return;
      if (e?.code === 'LINK_FORBIDDEN') forget(R);
      else { R.scope = null; abandon(R); }
    } finally {
      if (valid()) {
        R.checking = false;
        if (permitted(R.scope) && R.want && !R.job) soon(R);
      }
    }
  }
  function drop(R) {
    if (R.dead) return;
    abandon(R); R.dead = true;
    if (R.watcher) R.watcher.stop();
    if (rooms[R.id] === R) delete rooms[R.id];
  }
  function forget(R) {
    if (active(R)) localProfile(me.id,R.id,R,null);
    ignored[R.id] = R.key;
    var st = cardStore(); if (st[R.id]) { delete st[R.id]; cardSave(st); }   // 角色不在了：伺服器上的角色卡也跟著刪了
    drop(R);
  }
  function stopAll() {
    gen++; each(drop); rooms = {}; ignored = {}; me = null; lastTok = '';
    clearTimeout(aliveT); aliveT = 0;
    clearTimeout(laterT); laterT = 0;
    var prior = away;
    away = newSession();
    cardOff = false;
    prior.timers.forEach(clearTimeout);
    prior.pending.forEach(c => c.abort());
    prior.timers.clear(); prior.pending.clear();
  }

  var syncing = null, again = false, laterT = 0;
  function later(ms) { clearTimeout(laterT); laterT = setTimeout(sync, ms); }
  /** 照這台裝置的設定，決定要盯哪些聊天室（同時叫很多次只做一次） */
  function sync() {
    if (syncing) { again = true; return syncing; }
    syncing = run().catch(noop).then(function () { syncing = null; if (again) { again = false; return sync(); } });
    return syncing;
  }
  function run() {
    var Y = window.YowenID;
    if (!Y) { if (acct) stopAll(); acct = ''; return Promise.resolve(); }
    return Promise.resolve(Y.ready ? Y.ready() : null).catch(noop).then(function () {
      Y = window.YowenID;
      var s = L.session(), a = (s && s.id) || '';
      if (!Y || Y.mode !== 'supabase' || !a) { if (acct) stopAll(); acct = ''; return; }
      if (a !== acct) { stopAll(); L.bindInbox(); acct = a; }    // 換了帳號：前一個帳號的聊天室都不盯了
      if (!me && !anyStored()) return;
      var my = gen, state = away;
      return lock().then(function () { return current(state) ? L.ready() : null; }).then(function (st) {
        if (!current(state) || !st) return;
        if (st.state !== 'ok' || !st.me) { if (st.state === 'offline') later(30000); return; }
        me = st.me;
        var want = store(), keep = {};
        Object.keys(want).forEach(function (id) {
          var c = want[id]; if (!c || !c.key || !c.charId) return;
          keep[id] = 1;
          if (ignored[id] === c.key) return;
          var R = rooms[id];
          if (R && (R.key !== c.key || R.charId !== c.charId)) { drop(R); R = null; }
          if (R?.job) profileChanged(id);
          if (!R) watch(id, c.key, c.charId, my); else if (R.mine) cardSync(R);   // 只檢查目前是否能回話及是否需要撤銷
        });
        each(function (R) { if (!keep[R.id]) drop(R); });
      });
    });
  }
  /** 同一台裝置開了好幾個分頁：只有一個分頁讓角色回話（其他分頁等它關掉再接手） */
  var lockP = null;
  function lock() {
    if (lockP) return lockP;
    var M = navigator.locks;
    if (!M || typeof M.request !== 'function') return (lockP = Promise.resolve());
    lockP = new Promise(function (ok) { M.request('warmth.link.guests', function () { ok(); return new Promise(noop); }).catch(function () { ok(); }); });
    return lockP;
  }

  // App 到背景再回來：不到 5 分鐘就補回剛剛記著的；超過 5 分鐘，離開時的話都不回了（太舊），打到一半的那句也不送了。
  // 放到背景時馬上報「不在」（別人的 App 就能請官方模型代說），回到前景馬上報「我在」。
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { hiddenAt = Date.now(); aliveOff(); return; }
    var long = hiddenAt && Date.now() - hiddenAt > AWAY; hiddenAt = 0;
    aliveSoon(0);
    each(function (R) {
      if (!long) { soon(R); return; }
      abandon(R); R.skip = true;
      L.messages(R.id, { limit: 1 }).then(function (res) { R.done = Math.max(R.done, Number(res && res.last_id) || 0, lastId(R)); }, function () { R.done = Math.max(R.done, lastId(R)); }).then(function () {
        if (R.dead) return;
        R.skip = false;
        consider(R, R.msgs.filter(function (m) { return m.id > R.done; }));
      });
    });
  });
  window.addEventListener('pagehide', function () { aliveOff(); });
  // 登入、登出、換帳號；聊天室那一頁改了設定（同一個網站的其他頁框寫 localStorage 時，這裡會收到 storage 事件）
  document.addEventListener('yowen:logout', function () { aliveOff(); stopAll(); acct = ''; });
  document.addEventListener('yowen:authenticated', function () { L.bindInbox(); sync(); });
  window.addEventListener('storage', function (e) {
    if (!e.key || e.key.includes('warmth.link.guest.')) sync();
    if (!e.key || e.key.includes('warmth.local.link.role.')) each(R=>profileChanged(R.id));
  });

  // Announce a newly configured local model promptly so an away caller
  // does not also start answering the same message during first launch.
  for (const key of ['yw-official-added','yw-official-locked']) {
    window.addEventListener(key, function () {
      each(function (R) { if (active(R) && !R.ready && R.mine) cardSync(R); });
    });
  }
  document.addEventListener('yw:guest-changed', function (ev) {
    each(function (R) {
      if (!active(R) || ev.detail !== R.charId) return;
      abandon(R);
      R.ready = false;
      cardSync(R);
    });
  });

  window.WarmthGuests = {
    roomPeers, roomContext, localProfile, validBrief, profileChanged, pendingTurnUpdate, watchDraft,
    // A practice line is not an incoming turn. Check the invitation without
    // touching the message queue, the typing indicator or away delivery.
    practiceSeat(room,member,character,key,epoch) {
      const R=rooms[room],cfg=R&&cfgOf(R);
      if(!cfg || !member || member!==me?.id || R.mine?.owner!==member ||
          R.checking || !permitted(R.scope) || R.scope.epoch!==epoch ||
          cfg.charId!==character || cfg.key!==key)return null;
      return {name:R.mine.name,profile:profileKey(cfg)};
    },
    timing(room, member, guestKey) {
      const R=paceRoom(room,member,guestKey);
      return R?.lastTiming?{...R.lastTiming}:null;
    },
    pace:paceSummary,
    clearPace(room,member,key) {
      const R=paceRoom(room,member,key);
      if(!R)return false;
      resetPace(R);
      return true;
    },
    sync: sync, retract,
    // 聊天頁有時先收到新訊息。只拿序號喚醒這一群，仍由外殼在
    // 目前登入和游標下讀取新訊息，不接受其他頁面的對話或作者。
    arrived(room, member, id) {
      const R = rooms[room];
      if (!R || !active(R) || document.hidden || R.skip || !cfgOf(R) || me?.id !== member ||
          !Number.isSafeInteger(id) || id <= Math.max(lastId(R),R.done,R.notified || 0)) return;
      R.notified = id;
      R.watcher?.now();
    },
    nudge: function (room, m, hint) {
      if (!m || !m.id) return;
      try { m = JSON.parse(JSON.stringify(m)); hint = hint ? JSON.parse(JSON.stringify(hint)) : null; } catch (e) { return; }
      awayCheck(room, m, hint);                             // 叫到主人不在的角色：請官方模型代說
      var R = rooms[room]; if (!R || !active(R)) return;
      if (R.skip) { R.skip = false; R.done = Math.max(R.done, m.id - 1); }
      incoming(R, [m]);
      if (R.watcher) R.watcher.now();
    },
    typing: function (room) { var R = rooms[room]; return (R && active(R) && R.typing) || awayName(room); }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { sync(); }, { once: true }); else sync();
})();
