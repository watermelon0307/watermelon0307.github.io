/* WARMTH OS 通知中心與控制中心：window.WarmthNotify（2026-12-17）
   外殼（index.html）載入，一直在背景記錄；畫面第一次打開時才建立。

   通知中心只列這台裝置上真的發生過的事，沒有範例：
   - TA 傳來的訊息（後端 message 事件；同一段聊天疊成一則，寫「還有 N 則」）。「通知預覽」選「只顯示名字」時不記內容。
     你正在看那段聊天時不記；在聊天裡讀過（後端的未讀歸零）就自動拿掉，跟 iPhone 一樣。
   - TA 打來的電話（call 事件）：打開時向 /api/calls/:id 確認，接了、拒接的拿掉，沒接的寫「未接來電」。
   - TA 在聊天裡幫你加的待辦（關閉預覽不儲存標題、時間，完成或刪除後移除。後端 refresh todos 事件 → POST /api/todos/query，只算 TA 建的、這台裝置開始記錄之後的）。
   - 計時器時間到（靈動島的計時器，時鐘不在畫面上時）。
   「訊息通知」關掉時不記訊息、來電、待辦（我的 › 通知與聲音）。
   存在 localStorage「warmth.local.notify.v1」＝{ v:1, list:[…], dropped, todoAt }：
   yw-idn.js 會依身分自動分開；warmth.local.* 不進雲端存檔（只屬於這台裝置）。最多 100 則，滿了拿掉最舊的並在畫面上說拿掉幾則
   （訊息本身還在聊天裡）；存不進去（空間滿了）也照實說。讀不懂的舊資料先另存 .bak。

   控制中心只放真的有作用、顯示真實狀態的開關：
   - 暫停所有自主活動：跟「誰可以主動找你」同一支 GET／PUT /api/autonomy/pause（後端存 yw:pauseAll），不是另一份。
   - 深夜勿擾：warmth.settings 的 dnd（YWPreferences，跟我的 › 通知與聲音、來電鈴聲、推播排程同一份）。
   - 主題：WarmthOS.setTheme（跟「動效、靈動島與開場」同一份）。

   打開：主畫面最上面的通知小膠囊（os/statusbar.js）、從主畫面頂端往下拉（左邊＝通知、右邊＝控制中心）、靈動島往下滑。
   收起：往上滑、點底部橫條或 ×、Esc、返回（iOS 左緣滑回、Android 返回鍵）。
   疊在 #wos-layer 裡（z-index 9100，W3 多工切換器 9000 之上、靈動島 10040 之下），底下的視窗暫時 inert。
   系統或 App 的「減少動態」開著時沒有動畫。 */
(() => {
  "use strict";
  if (window.WarmthNotify) return;

  const KEY = "warmth.local.notify.v1", CAP = 100, TEXT = 90;
  const html = document.documentElement;
  const OS = () => window.WarmthOS || null;
  const PAGE = (p) => new URL("os/" + p, document.baseURI).href;
  const SHEET = "cubic-bezier(.32,.72,0,1)";
  let retired = false;
  const current = () => !retired && window.YWIdn?.isCurrent?.() !== false;
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const safeImg = (u) => (typeof u === "string" && /^(https?:|data:image\/|blob:|\/|\.\/)/i.test(u.trim()) ? u.trim() : "");
  const reduced = () => {
    try { return window.WarmthFluid?.policy?.motion === false || matchMedia("(prefers-reduced-motion: reduce)").matches || html.hasAttribute("data-fluid-still"); }
    catch { return false; }
  };
  const prefs = () => { try { return window.YWPreferences ? window.YWPreferences.notifications() : { notify: true, preview: "full", dnd: true, fromTxt: "23:00", toTxt: "08:00" }; } catch { return { notify: true, preview: "full", dnd: true, fromTxt: "23:00", toTxt: "08:00" }; } };
  const p2 = (n) => String(n).padStart(2, "0");
  const hm = (t) => { const d = new Date(t); return p2(d.getHours()) + ":" + p2(d.getMinutes()); };

  // ---------------------------------------------------------------- 紀錄
  const KINDS = ["msg", "call", "todo", "timer"];
  const valid = (n) => n && typeof n === "object" && typeof n.id === "string" && KINDS.includes(n.kind) && Number.isFinite(n.at);
  let S = null, disk = null, damaged = false, saveT = 0, saveErr = false, dirty = false, waiting = false;
  const listeners = new Set();
  const empty = () => ({ v: 1, list: [], dropped: 0, todoAt: 0 });
  function decode(raw) {
    if (raw === null) return empty();
    try {
      const o = JSON.parse(raw);
      if (!o || (o.v != null && o.v !== 1) || !Array.isArray(o.list) ||
          o.list.length > CAP || !o.list.every(valid)) return null;
      return { v: 1, list: o.list, dropped: Math.max(0, Math.floor(Number(o.dropped) || 0)), todoAt: Number(o.todoAt) || 0,
        head:marker(o.head), parents:Array.isArray(o.parents) ? o.parents.slice(0,DEPTH).map(marker) : [] };
    } catch { return null; }
  }
  function preserve(raw) {
    // Never overwrite an earlier recovery copy, or the only copy if the
    // backup cannot be verified. Future schemas are left to a newer shell.
    try { if (Number(JSON.parse(raw)?.v) > 1) return false; } catch { /* malformed */ }
    for (let i = 0; i < 3; i++) {
      const key = KEY + ".bak" + (i ? "." + i : "");
      const prior = localStorage.getItem(key);
      if (prior === raw) return true;
      if (prior !== null) continue;
      localStorage.setItem(key, raw);
      return localStorage.getItem(key) === raw;
    }
    return false;
  }
  function load() {
    if (S) return S;
    try { disk = localStorage.getItem(KEY); } catch { disk = null; }
    S = decode(disk);
    damaged = !S;
    if (damaged) {
      S = empty();
      try {
        const old = JSON.parse(disk);
        if (Array.isArray(old?.list) && (old.v == null || old.v === 1)) S.list = old.list.filter(valid).slice(0, CAP);
      } catch { /* Preserve the original before saving anything. */ }
    }
    if (damaged) {
      // Complete recovery before returning the first snapshot. Background
      // timers and Web Locks can be delayed. flush() verifies a backup and
      // leaves the source intact on quota failure or a newer schema.
      S.todoAt = Date.now();
      scrub(false);
      save(true);
    } else {
      if (!S.todoAt) { S.todoAt = Date.now(); save(); }
      scrub();
    }
    return S;
  }

  // Preserve changes from other tabs. A stable group key can outlive a
  // specific event, so a stale read/dismiss must not clear its replacement.
  const rowKey = e => e.key || e.id;
  function sameEvent(a, b) {
    if (!a || !b || a.kind !== b.kind) return false;
    if (a.kind === "msg" && a.mid) return a.mid === b.mid;
    return a.at === b.at && a.id === b.id;
  }
  // A card shows the newest message. A short ID trail recognises replays
  // and overlapping deliveries from other tabs without retaining old text.
  const HISTORY = 12;
  function messageIds(e) {
    if (!e || e.kind !== "msg") return [];
    const tail = Array.isArray(e.recent) ? e.recent.slice(0,HISTORY) : [];
    return [e.mid,...tail].filter(id => typeof id === "string" && id && id.length <= 160);
  }
  const countOf = e => !e ? 0 : Number.isSafeInteger(e.n) && e.n > 0 ? e.n : 1;
  function joinMessages(latest, a, b, was) {
    // A dismissed and recreated card starts its own count.
    const before = countOf(was), previous = new Set(messageIds(was));
    const ids = new Set(messageIds(latest));
    if (was && latest.id !== was.id && ![...ids].some(id => previous.has(id))) return;
    const other = latest === a ? b : a, rest = messageIds(other);
    if (was && other.id !== was.id && !rest.some(id => previous.has(id))) return;
    for (const id of rest) ids.add(id);
    let added = 0;
    for (const id of ids) if (!previous.has(id)) ++added;
    const left = countOf(a), right = countOf(b);
    const distinct = Math.min(added, Math.max(0,left-before) + Math.max(0,right-before));
    latest.n = Math.max(left, right, ids.size, before + distinct);
    ids.delete(latest.mid);
    if (ids.size) latest.recent = [...ids].slice(0,HISTORY);
  }
  // A concurrent commit may be based on a snapshot older than the card
  // itself. Keep a bounded in-memory record of local dismissals until this
  // owner leaves. No sender, preview or extra on-disk log. A replacement
  // with a different message ID still arrives in the same room.
  const dismissed = new Map();
  function markDismissed(e) {
    if (e.kind !== "msg") return;
    const ids = messageIds(e);
    if (!ids.length) return;
    const key = rowKey(e);
    const prior = dismissed.get(key) || [];
    dismissed.delete(key);
    dismissed.set(key, [...new Set([...ids,...prior])].slice(0,HISTORY+1));
    if (dismissed.size > CAP) dismissed.delete(dismissed.keys().next().value);
  }
  function wasDismissed(e) {
    return e.kind === "msg" && dismissed.get(rowKey(e))?.includes(e.mid);
  }
  function merge(old, remote) {
    const byKey = rows => new Map(rows.map(e => [rowKey(e), e]));
    const before = byKey(old.list), other = byKey(remote.list);
    const kept = [];
    for (const e of S.list) {
      const key = rowKey(e), was = before.get(key), r = other.get(key);
      other.delete(key);
      if (!r) {
        if (!sameEvent(e, was)) kept.push(e);
        continue;
      }
      if (sameEvent(e, r)) {
        e.seen = !!(e.seen || r.seen);
        if (r.name && (!e.name || e.name === was?.name)) e.name = r.name;
        if (r.group && (!e.group || e.group === was?.group)) e.group = r.group;
        if (e.kind === "msg") {
          if (r.priv || e.priv) { e.priv = true; e.text = GENERIC[e.mk] || GENERIC.text; }
          else if (e.text === was?.text) e.text = r.text;
          joinMessages(e, e, r, was);
        }
        if (e.kind === "todo" && r.priv) { e.title = ""; e.due = null; e.priv = true; }
        if (e.kind === "call" && (r.st === "missed" || e.st === "ringing")) e.st = r.st;
        kept.push(e);
      } else {
        const mine = !sameEvent(e, was), theirs = !sameEvent(r, was);
        const latest = !mine || (theirs && r.at > e.at) ? r : e;
        if (e.kind === "msg" && r.kind === "msg") joinMessages(latest, e, r, was);
        kept.push(latest);
      }
    }
    for (const [key, r] of other) if (!wasDismissed(r) && !sameEvent(before.get(key), r)) kept.push(r);
    kept.sort((a, b) => b.at - a.at);
    S.list = kept.slice(0, CAP);
    const cleared = S.dropped < old.dropped || remote.dropped < old.dropped;
    S.dropped = (cleared ? Math.min : Math.max)(S.dropped, remote.dropped) + kept.length - S.list.length;
    S.todoAt = Math.max(S.todoAt, remote.todoAt);
    scrub(false);
  }

  // Web Locks serialise saves but another renderer may briefly read
  // the previous localStorage snapshot. Keep a short ancestry of writes,
  // so interleaved bursts can merge against the last shared state even
  // if one writer has already committed a follow-up. No preview copies.
  const DEPTH = 4, bases = new Map();
  let ownsHead = false;
  const marker = value => typeof value === "string" && value.length <= 64 ? value : "";
  function remember(state) {
    if (!state || bases.has(state.head || "")) return;
    const list = state.list.map(({id,key,kind,at,n,mid,recent})=>({id,key,kind,at,n,mid,recent}));
    bases.set(state.head || "", {list, dropped:state.dropped});
    if (bases.size > DEPTH) bases.delete(bases.keys().next().value);
  }
  function forkPoint(remote) {
    if (!ownsHead || !S?.head || !remote?.head || S.head === remote.head ||
        S.parents.includes(remote.head) || remote.parents.includes(S.head)) return;
    const common = S.parents.find(id => remote.parents.includes(id));
    if (common !== undefined) return bases.get(common);
  }
  function rebase(remote, raw) {
    const old = decode(disk);
    merge(forkPoint(remote) || old || empty(), remote);
    remember(old);
    ownsHead = false;
    S.parents = remote.parents;
    S.head = remote.head;
    disk = raw;
  }
  function commit() {
    if (JSON.stringify(S) === disk) return true;
    const previous = decode(disk) || empty();
    const head = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
    const parents = [previous.head || "", ...(previous.parents || [])].slice(0,DEPTH);
    const txt = JSON.stringify({...S, head, parents});
    localStorage.setItem(KEY, txt);
    if (localStorage.getItem(KEY) !== txt) return false;
    S.head = head;
    S.parents = parents;
    remember(previous);
    ownsHead = true;
    disk = txt;
    return true;
  }
  function flush() {
    clearTimeout(saveT);
    saveT = 0;
    if (!dirty || !S || !current()) return;
    let ok = false, changed = false;
    try {
      const raw = localStorage.getItem(KEY);
      if (raw !== disk) {
        const remote = decode(raw);
        if (remote) { rebase(remote, raw); changed = true; }
        disk = raw;
        damaged = !remote;
      }
      if (!damaged || preserve(disk)) {
        ok = commit();
        if (ok) damaged = false;
      }
    } catch { /* Retain the pending data, retry at the next lifecycle change. */ }
    dirty = !ok;
    if (changed || saveErr !== !ok) { saveErr = !ok; emit(); }
  }
  function save(now) {
    if (!current()) return;
    dirty = true;
    if (now) return flush();
    if (saveT || waiting) return;
    saveT = setTimeout(() => {
      saveT = 0;
      // Serialize normal commits when Web Locks are available. Never wait
      // on an async task during pagehide or when redacting sensitive text.
      try {
        if (navigator.locks?.request) {
          waiting = true;
          navigator.locks.request("warmth-notify-save", () => {
            waiting = false;
            flush();
          }).catch(() => { waiting = false; flush(); });
          return;
        }
      } catch { waiting = false; }
      flush();
    }, 120);
  }
  function joinBranch(raw) {
    const peer = decode(raw), common = forkPoint(peer);
    if (!common) return false;
    merge(common, peer);
    save();
    emit();
    return true;
  }
  function refresh(incoming) {
    if (!current()) return;
    // A subsequent write can already have displaced this event's value.
    // Consume each branch while it can still contribute to our pending save.
    if (ownsHead && incoming && incoming !== disk && joinBranch(incoming)) return;
    if (dirty) {
      if (saveErr) flush();
      return;
    }
    let raw;
    try { raw = localStorage.getItem(KEY); } catch { return; }
    if (raw === disk || (ownsHead && raw && joinBranch(raw))) return;
    if (raw === null) { bases.clear(); dismissed.clear(); }
    else remember(decode(disk));
    ownsHead = false;
    S = null;
    load();
    if (!damaged && dismissed.size && S.list.some(wasDismissed)) {
      S.list = S.list.filter(e => !wasDismissed(e));
      save();
    }
    emit();
  }
  function emit(opening = false) {
    const n = unseen();
    for (const fn of [...listeners]) { try { fn(n); } catch { listeners.delete(fn); } }
    if (ui && isOpen()) {
      if (fresh.size > CAP) {
        const ids = new Set(S.list.map(row=>row.id));
        for (const id of fresh) if (!ids.has(id)) fresh.delete(id);
      }
      if (!opening && view === "c") paintCount();
      else paint(!opening);
    }
  }
  const unseen = () => (S ? S.list.filter((x) => !x.seen).length : 0);
  // 「只顯示名字」：內容不留在這台裝置
  const GENERIC = { text: "傳了一則訊息", voice: "傳了一則語音訊息", image: "傳了一張圖片", sticker: "傳了貼圖" };
  function scrub(persist = true) {
    if (!S || prefs().preview === "full") return false;
    let changed = false;
    for (const e of S.list) if (e.kind === "msg" && !e.priv) { e.text = GENERIC[e.mk] || GENERIC.text; e.priv = true; changed = true; }
    for(const e of S.list) if(e.kind==="todo" && (!e.priv || e.title || e.due)){
      e.title="";e.due=null;e.priv=true;changed=true;
    }
    if (changed && persist) save(true);
    return changed;
  }
  function add(rec) {
    if (!current()) return null;
    load();
    const list = S.list;
    let e = rec.key ? list.find((x) => x.key === rec.key) : null;
    if (e) {
      list.splice(list.indexOf(e), 1);
      e = { ...e }; // 新通知即使沿用同一個群組 ID，也不是舊清除動畫的目標。
      if (e.charId!==rec.charId) delete e.name;
      Object.assign(e, rec, { seen: false });
    } else e = Object.assign({ id: rec.kind + ":" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), seen: false }, rec);
    if (openNow && !preview && view === "n") { e.seen = true; fresh.add(e.id); }   // 通知中心開著：新來的直接出現在清單裡，標一個小點
    // Imported or delayed deliveries still belong to their original day.
    // The full inbox must evict its oldest card, even on a late backfill.
    if (!list.length || e.at >= list[0].at) list.unshift(e);
    else {
      const at = list.findIndex(r => r.at <= e.at);
      list.splice(at < 0 ? list.length : at, 0, e);
    }
    while (list.length > CAP) { list.pop(); S.dropped++; }
    save();
    emit();
    return e;
  }
  function drop(id) {
    load();
    const i = S.list.findIndex((x) => x.id === id);
    if (i < 0) return false;
    markDismissed(S.list[i]);
    S.list.splice(i, 1);
    save();
    emit();
    return true;
  }
  function clearAll() {
    load();
    S.list.forEach(markDismissed);
    S.list = [];
    S.dropped = 0;
    save(true);
    emit();
  }

  // ---------------------------------------------------------------- 角色名字與頭像（跟靈動島同一支輕量查詢）
  const chars = new Map(), charAsk = new Map();
  function who(id) {
    if (!id || !current()) return Promise.resolve(null);
    if (charAsk.has(id)) return charAsk.get(id).done;
    const shared=window.WarmthIsland?.notificationActor;
    // A previous shell (or a failed island script) still needs the
    // notification center. Its fallback reader has the same lifetime.
    const local=chars.get(id);
    if (!shared && local && Date.now()-local.at<60000) return Promise.resolve(local);
    const entry={ctrl:shared ? null : new AbortController()};
    charAsk.set(id,entry);
    const request=shared ? shared(id) :
      window.fetch("/api/characters?view=island&who="+encodeURIComponent(id),
        {cache:"no-store",signal:entry.ctrl.signal}).then(async r=>{
          const ch=r.ok ? await r.json() : null;
          return ch?.id===id ? ch : null;
        });
    entry.done=request.then(ch=>{
      if (!ch || !current() || charAsk.get(id)!==entry) return null;
      const v={name:String(ch.name||"").slice(0,40),avatar:safeImg(ch.avatar),at:Date.now()};
      chars.delete(id);
      chars.set(id,v);
      while (chars.size>60) chars.delete(chars.keys().next().value);
      return v;
    }).catch(()=>null).finally(()=>{
      if (charAsk.get(id)===entry) charAsk.delete(id);
    });
    return entry.done;
  }
  function forgetActors(id) {
    if (id) chars.delete(id); else chars.clear();
    for (const [key,entry] of charAsk) {
      if (id && id!==key) continue;
      if (!retired && !entry.ctrl) continue; // the island already replaces this read
      charAsk.delete(key);
      entry.ctrl?.abort();
    }
  }
  // Keep the historical name. A group row may have changed sender while
  // the old request was in flight, even though the row itself was reused.
  function named(e) {
    if (!e?.charId) return;
    const sender=e.charId;
    who(sender).then(c=>{
      if (!c || !current() || !S?.list.includes(e) || e.charId!==sender) return;
      if (e.name!==c.name) { e.name=c.name; save(); emit(); }
    });
  }

  // ---------------------------------------------------------------- 事件 → 紀錄
  function textOf(m) {
    const meta = m.meta || {};
    let t = String(meta.sub || (window.YWVfx ? window.YWVfx.display(m.content) : m.content) || "").replace(/\[\[[^\]]*\]\]/g, "").replace(/\s+/g, " ").trim();
    if (m.kind === "voice") { const vt = meta.sub || meta.transcript; t = "語音訊息" + (vt ? "：" + String(vt) : ""); }
    else if (m.kind === "image") t = "傳了一張圖片" + (meta.caption ? "：" + String(meta.caption) : "");
    else if (m.kind === "sticker") t = "傳了貼圖" + (meta.name ? "「" + String(meta.name) + "」" : "");
    return t.length > TEXT ? t.slice(0, TEXT - 1) + "…" : t;
  }
  function viewing(conv) {
    try { return !document.hidden && window.WarmthIsland?.viewing?.() === conv; } catch { return false; }
  }
  function onMessage(m, upd) {
    if (!m || !current() || m.sender === "user" || m.sender === "system" || !m.conversationId) return;
    if (!/^(text|voice|image|sticker)$/.test(String(m.kind))) return;
    const meta = m.meta || {};
    if (meta.visit || meta.gcall || m.deletedAt) return;   // 串門（角色之間聊天）不算通知；群通話裡的話你正在聽
    const P = prefs(), full = P.preview === "full";
    load();
    const e = S.list.find((x) => x.kind === "msg" && x.key === "msg:" + m.conversationId);
    if (upd) {   // 字幕、語音轉文字晚一點才到：只更新同一則
      if (m.id != null && e && e.mid === String(m.id) && full && !e.priv) { const t = textOf(m); if (t && t !== e.text) { e.text = t; save(); emit(); } }
      return;
    }
    if (!P.notify || viewing(m.conversationId)) return;
    const mid = String(m.id ?? "");
    if (mid && dismissed.get("msg:" + m.conversationId)?.includes(mid)) return;
    if (e && m.id != null && (e.mid === mid || messageIds(e).includes(mid))) return;
    const text = full ? textOf(m) : (GENERIC[m.kind] || GENERIC.text);
    if (!text) return;
    const created = Number(m.createdAt);
    const at = created > 0 && created <= 8640000000000000 ? created : Date.now();
    const recent = messageIds(e);
    if (e && at < e.at) {
      // A delayed older delivery changes only the count, never the visible
      // sender, time, read state or preview of a more recent message.
      e.n = countOf(e)+1;
      if (mid && mid.length <= 160) e.recent = [mid,...recent.filter(id=>id!==e.mid)].slice(0,HISTORY);
      save();
      emit();
      return;
    }
    const rec = add({ kind: "msg", key: "msg:" + m.conversationId, convId: String(m.conversationId), charId: String(m.sender), mid, mk: String(m.kind),
      at, text, priv: !full, n: countOf(e)+1, recent: recent.slice(0,HISTORY) });
    named(rec);
  }
  function onCall(ev) {
    if (!ev.callId || !current() || !prefs().notify) return;
    named(add({ kind: "call", key: "call:" + ev.callId, callId: String(ev.callId), charId: String(ev.characterId || ""), ck: String(ev.kind || ""), video: ev.video === true, st: "ringing", at: Date.now() }));
  }
  function onCallGone(ev) {
    load();
    const e = S.list.find((x) => x.key === "call:" + ev.callId);
    if (e && e.st === "ringing") { e.st = "missed"; save(); emit(); }
  }
  // TA 在聊天裡加的待辦：只看「這台裝置開始記錄之後」建立、而且不是你自己建的
  let todoAsk = null, todoDirty = false;
  // Two actions can create different tasks during the same millisecond.
  // Keep the boundary ids in this session only, including dismissed cards.
  let edgeAt = 0;
  const edgeIds = new Set();
  function checkTodos() {
    if (!current()) return;
    if (todoAsk) { todoDirty=true; return todoAsk; }
    const owner=load(), options=prefs(), since=owner.todoAt;
    const tracked=owner.list.filter(e=>e.kind==="todo").map(e=>e.todoId)
      .filter(id=>typeof id==="string" && id.length>0 && id.length<=100 && !/[\p{Cc}\p{Cs}]/u.test(id));
    const preview=options.notify && options.preview==="full";
    const inclusive=since===edgeAt && edgeIds.size>0 && edgeIds.size<CAP;
    todoAsk = window.fetch("/api/todos/query", { method:"POST",cache:"no-store",headers:{"content-type":"application/json"},
      body:JSON.stringify({view:"notify",since,tracked,preview,inclusive}) }).then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (!j || !Array.isArray(j.todos) || !Array.isArray(j.visible) || !current()) return;
      if (S!==owner || since!==S.todoAt) { todoDirty=true; return; }
      const now=prefs(), full=preview && now.preview==="full";
      const visible=new Map(j.visible.map(t=>[t.id,t]));
      let changed=false;
      S.list=S.list.filter(e=>{
        if(e.kind!=="todo" || !tracked.includes(e.todoId))return true;
        const item=visible.get(e.todoId);
        if(!item || item.createdBy!==e.charId || item.createdAt!==e.at){ changed=true; return false; }
        if(full && !e.priv) {
          const title=String(item.title||"").slice(0,60), due=item.dueAt??null;
          if(e.title!==title || e.due!==due){e.title=title;e.due=due;changed=true;}
        }
        return true;
      });
      if(changed){save();emit();}
      const fresh = j.todos.filter(t=>t?.createdBy && t.createdBy!=="user" && !t.doneAt &&
        (t.createdAt>since || inclusive && t.createdAt===since && !edgeIds.has(t.id)))
        .sort((a,b)=>a.createdAt-b.createdAt);
      if(!fresh.length)return;
      S.todoAt=fresh[fresh.length-1].createdAt;
      if(edgeAt!==S.todoAt){edgeAt=S.todoAt;edgeIds.clear();}
      for(const t of fresh)if(t.createdAt===edgeAt)edgeIds.add(t.id);
      if(!options.notify || !now.notify){save();return;}
      for(const t of fresh)named(add({kind:"todo",key:"todo:"+t.id,todoId:String(t.id),charId:String(t.createdBy),
        priv:!full,title:full?String(t.title||"").slice(0,60):"",due:full?t.dueAt??null:null,at:t.createdAt}));
    }).catch(() => {}).finally(() => {
      todoAsk = null;
      if(todoDirty && current()){todoDirty=false;checkTodos();}
    });
    return todoAsk;
  }
  function onEvent(ev) {
    if (!ev || !ev.type || retired) return;
    if (ev.type === "message") onMessage(ev.message, false);
    else if (ev.type === "message_update") onMessage(ev.message, true);
    else if (ev.type === "call") onCall(ev);
    else if (ev.type === "call_cancelled") onCallGone(ev);
    else if (ev.type === "refresh") {
      if (ev.scope==="characters" || ev.scope==="all") forgetActors();
      else if (/^characters?:/.test(ev.scope)) forgetActors(ev.scope.slice(ev.scope.indexOf(":")+1));
      if (ev.scope==="todos" || ev.scope==="all") checkTodos();
    }
    else if (ev.type === "autonomy" && openNow && view === "c") {
      if (pause.busy) pauseChanged = ev;
      else { cancelPauseRead(); readPause(); }
    }
  }

  // ---------------------------------------------------------------- 打開時核對：讀過的、接過的拿掉
  // Expose selectors only to the local engine that owns this view. An
  // older version can still answer with its ordinary ordered inbox.
  function noticeRooms(keys,signal) {
    if (window.__yuwenLocal?.noticeRooms!==1)
      return window.fetch("/api/conversations",{cache:"no-store",signal});
    return window.fetch("/api/conversations?view=notices",{
      cache:"no-store",signal,headers:{"x-yw-notices":encodeURIComponent(JSON.stringify(keys))}
    });
  }
  let readSeq = 0, reading = null;
  function abortReads() {
    readSeq++;
    reading?.abort();
    reading=null;
  }
  async function reconcile() {
    if (!S || !current()) return;
    abortReads();
    const seq = readSeq, ctrl=reading=new AbortController();
    const active = () => current() && seq === readSeq;
    const messages = S.list.filter(e => e.kind === "msg");
    const calls = S.list.filter(e => e.kind === "call" && (e.st === "ringing" || e.st === "active")).slice(0, 8);
    // Both readers work on the exact rows present when the request started.
    // A refresh may reuse a conversation key, timestamp or even the card ID.
    async function conversations() {
      if (!messages.length) return;
      try {
        const ids=[...new Set(messages.map(e=>e.convId).filter(id=>typeof id==="string" && id))];
        if (!ids.length) return;
        const r = await noticeRooms(ids,ctrl.signal);
        const rows = r.ok && active() ? await r.json() : null;
        if (!active() || !Array.isArray(rows)) return;
        const convs = new Map(rows.map(c => [String(c.id), c]));
        let changed = false;
        for (const e of messages) {
          const i = S.list.indexOf(e);
          if (i < 0) continue;
          const c = convs.get(e.convId);
          if (c?.unread === 0 && Number(c.lastMessageAt) >= e.at) {
            S.list.splice(i, 1);
            changed = true;
          } else if (c?.type === "group" && c.title) {
            const title = String(c.title).slice(0, 40);
            if (title !== e.group) { e.group = title; changed = true; }
          }
        }
        if (changed) { save(); emit(); }
      } catch { /* 讀不到就照原樣列 */ }
    }
    async function call(e) {
      try {
        const before = e.st;
        const r = await window.fetch("/api/calls/" + encodeURIComponent(e.callId), { cache: "no-store", signal:ctrl.signal });
        const c = r.ok ? await r.json() : null;
        const i = S.list.indexOf(e);
        if (!active() || i < 0 || e.st !== before) return;
        const st = r.status === 404 ? "missed" : c?.status;
        if (!st) return;
        if (c?.startedAt || st === "declined") S.list.splice(i, 1);
        else {
          const next = st === "ringing" || st === "active" ? st : "missed";
          if (next === before) return;
          e.st = next;
        }
        save();
        emit();
      } catch { /* 下次再確認 */ }
    }
    try { await Promise.all([conversations(), ...calls.map(call)]); }
    finally { if (reading===ctrl) reading=null; }
  }

  // ---------------------------------------------------------------- 點通知 → 真的去處
  async function convOf(charId,signal) {
    if (!charId || !current()) return "";
    try {
      const r = await noticeRooms(charId,signal);
      const rows = r.ok && !signal.aborted ? await r.json() : [];
      if (!Array.isArray(rows)) return typeof rows?.id==="string" ? rows.id : "";
      const c = rows.find((x) => x && x.type === "direct" && Array.isArray(x.members) && x.members[0] === charId);
      return c ? String(c.id) : "";
    } catch { return ""; }
  }
  function openConv(id) {
    const I = window.WarmthIsland;
    if (I && I.openConv) { I.openConv(id); return; }
    try { sessionStorage.setItem("wos.openConv", id); } catch { /* 略過 */ }
    OS()?.nav(PAGE("Main.dc.html"));
  }
  let navigating=null, missingTimer=0;
  function stopNavigation() {
    clearTimeout(missingTimer);
    const pending=navigating;
    navigating=null;
    pending?.ctrl.abort();
  }
  async function go(e) {
    const O = OS();
    if (!O || !current() || (navigating && sameEvent(navigating.card,e))) return;
    stopNavigation();
    if (e.kind === "msg") { drop(e.id); close(); openConv(e.convId); return; }
    if (e.kind === "timer") { drop(e.id); close(); O.nav(PAGE("Clock.dc.html")); return; }
    const ctrl=new AbortController();
    const action=navigating={ctrl,card:e,front:document.querySelector(".wos-win.top")};
    const active=()=>current() && navigating===action && O.visible &&
      !html.classList.contains("wos-locked") && document.querySelector(".wos-win.top")===action.front;
    try {
      let status="";
      if (e.kind==="call") {
        try {
          const r=await window.fetch("/api/calls/"+encodeURIComponent(e.callId),
            {cache:"no-store",signal:ctrl.signal});
          const call=r.ok && active() ? await r.json() : null;
          status=String(call?.status||"");
        } catch { /* Try the direct conversation if still current. */ }
        if (!active()) return;
      }
      // The same row ID can already refer to a newer notification.
      const live=S?.list.find(row=>row.id===e.id);
      if (!sameEvent(e,live)) return;
      drop(e.id);
      if (!active()) return;
      close(false,0,action);
      if (status==="ringing" || status==="active") {
        O.openApp("#/call/"+encodeURIComponent(e.callId));
        return;
      }
      const conv=await convOf(e.charId,ctrl.signal);
      if (!active()) return;
      if (conv) openConv(conv);
      else {
        O.nav(PAGE("Main.dc.html"));
        missingTimer=setTimeout(()=>{
          if (current()) O.toast?.("找不到和"+(e.name||"TA")+"的聊天，可能已經刪掉了");
        },600);
      }
    } finally { if (navigating===action) navigating=null; }
  }

  // ---------------------------------------------------------------- 控制中心的真實狀態
  const pause = { st: null, err: "", busy: "", note: "" };
  let pauseAsk = null, pauseChanged = null;
  function cancelPauseRead() {
    const ctrl = pauseAsk;
    pauseAsk = null;
    if (ctrl) ctrl.abort();
  }
  async function readPause() {
    if (pauseAsk || pause.busy || !current() || !openNow || view !== "c") return;
    const ctrl = pauseAsk = new AbortController();
    // A local read can still complete after a newer write on the event bus.
    // Dropping the result also covers fetch adapters that ignore AbortSignal.
    const valid = () => pauseAsk === ctrl && current() && openNow && view === "c";
    try {
      const r = await window.fetch("/api/autonomy/pause", { cache: "no-store", signal: ctrl.signal });
      const j = await r.json().catch(() => null);
      if (!valid()) return;
      if (!r.ok || !j || typeof j.paused !== "boolean") throw new Error(j && j.error || "連線失敗");
      pause.st = j; pause.err = "";
    } catch (e) {
      if (valid()) pause.err = "讀不到暫停狀態：" + (e && e.message || "連線失敗");
    } finally {
      if (pauseAsk === ctrl) {
        pauseAsk = null;
        if (openNow && view === "c") paint();
      }
    }
  }
  async function setPause(on) {
    if (pause.busy || !current()) return;
    cancelPauseRead();
    pauseChanged = null;
    pause.busy = on ? "正在暫停…" : "正在恢復…"; pause.note = ""; paint();
    try {
      const r = await window.fetch("/api/autonomy/pause", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paused: on }) });
      const j = await r.json().catch(() => null);
      if (!current()) return;
      if (!r.ok || !j || typeof j.paused !== "boolean") throw new Error(j && j.error || "連線失敗，請再試一次");
      pause.st = j; pause.err = "";
      // 外殼：TA 設的鬧鐘、推播排程馬上跟著改（跟「誰可以主動找你」那一頁一樣）
      try { window.YWPhoneAgent?.readPause?.(); } catch { /* 略過 */ }
      try { window.YWPushSched?.run?.(); } catch { /* 略過 */ }
      const kept = (j.kept || []).length;
      pause.note = on ? "所有自主活動都暫停了。你傳訊息、打電話，TA 照常回。" : "恢復了，回到暫停前的設定" + (kept ? "（有 " + kept + " 項照你暫停時改的）" : "") + "，暫停期間的不補發。";
    } catch (e) {
      if (!current()) return;
      pause.note = "沒有" + (on ? "暫停" : "恢復") + "成功：" + (e && e.message || "連線失敗");
    }
    pause.busy = "";
    if (openNow && view === "c") {
      say(pause.note);
      paint();
      if (pauseChanged && (typeof pauseChanged.paused !== "boolean" || pause.st?.paused !== pauseChanged.paused)) readPause();
    }
    pauseChanged = null;
  }
  function setDnd() {
    const n = prefs(), next = !n.dnd;
    const ok = !!(window.YWPreferences && window.YWPreferences.save({ dnd: next }));
    dndNote = ok ? (next ? "深夜勿擾：" + n.fromTxt + "–" + n.toTxt + "，夜裡 TA 不主動找你，叫醒電話照響" : "深夜勿擾關了，半夜也會通知") : "設定沒有存起來，請檢查這台裝置的儲存空間";
    if (ok) { try { window.YWPushSched?.run?.(); } catch { /* 略過 */ } }
    say(dndNote);
    paint();
  }
  let dndNote = "";
  const THEMES = [
    ["abyss", "深藍夢境"], ["vapor", "蒸汽夢境"], ["christmas", "冬日奇蹟之樹"], ["valentine", "巧克力情書"],
    ["gothic", "薔薇夜宴"], ["amethyst", "紫晶之心"], ["auto", "自動・節日"],
  ];
  let themeOpen = false;

  // ---------------------------------------------------------------- 畫面
  const SVG = {
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    bell: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.6 1.8H4.4z"/><path d="M10 20.2a2.2 2.2 0 0 0 4 0"/></svg>',
    chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 18.5V6.8A2.3 2.3 0 0 1 7.3 4.5h9.4A2.3 2.3 0 0 1 19 6.8v6.9a2.3 2.3 0 0 1-2.3 2.3H9z"/></svg>',
    phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.2 4.5h2.4l1.3 3.6-1.8 1.3a10 10 0 0 0 5.5 5.5l1.3-1.8 3.6 1.3v2.4a1.8 1.8 0 0 1-1.9 1.8A14.6 14.6 0 0 1 5.4 6.4a1.8 1.8 0 0 1 1.8-1.9z"/></svg>',
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 10.5h11v9.5h-11zM8.7 10.5V8a3.3 3.3 0 0 1 6.6 0v2.5M12 14.2v2"/></svg>',
    todo: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.5" y="4.5" width="15" height="15" rx="4"/><path d="M8.5 12.2l2.4 2.4 4.6-5"/></svg>',
    timer: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="7"/><path d="M12 9.5V13l2.2 1.6M9.8 3.5h4.4"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6.5v11M15 6.5v11"/></svg>',
    moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.2 14.6A7.6 7.6 0 0 1 9.4 4.8a7.6 7.6 0 1 0 9.8 9.8z"/></svg>',
    palette: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4a8 8 0 1 0 0 16c1.2 0 1.8-.8 1.8-1.7 0-1.3-1-1.6-1-2.6 0-1 .8-1.7 1.8-1.7h1.9A3.5 3.5 0 0 0 20 10.5C20 6.9 16.4 4 12 4z"/><circle cx="8" cy="11" r="1.1"/><circle cx="11" cy="7.8" r="1.1"/><circle cx="15.2" cy="8.4" r="1.1"/></svg>',
    chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6l6 6-6 6"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4.2 4.2L18.5 7.5"/></svg>',
    spark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v4M12 16v4M4 12h4M16 12h4M6.6 6.6l2.6 2.6M14.8 14.8l2.6 2.6M17.4 6.6l-2.6 2.6M9.2 14.8l-2.6 2.6"/></svg>',
    heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19.2s-7-4.3-7-9.4A3.9 3.9 0 0 1 12 7.6a3.9 3.9 0 0 1 7 2.2c0 5.1-7 9.4-7 9.4z"/></svg>',
    gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 3.8v2.1M12 18.1v2.1M3.8 12h2.1M18.1 12h2.1M6.2 6.2l1.5 1.5M16.3 16.3l1.5 1.5M17.8 6.2l-1.5 1.5M7.7 16.3l-1.5 1.5"/></svg>',
  };
  const APP = { msg: ["聊天", SVG.chat], call: ["電話", SVG.phone], todo: ["待辦", SVG.todo], timer: ["時鐘", SVG.timer] };
  let ui = null, openNow = false, view = "n", fresh = new Set(), clockT = 0, lastFocus = null, inertSet = [], liveT = 0, armClear = 0;

  function build() {
    if (ui) return ui;
    const host = document.getElementById("wos-layer") || document.body;
    const root = document.createElement("div");
    root.id = "wos-nc";
    root.className = "wos-nc";
    root.hidden = true;
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.setAttribute("aria-labelledby", "wos-nc-t");
    root.innerHTML =
      '<div class="wos-nc-veil" aria-hidden="true"></div>' +
      '<div class="wos-nc-sheet" tabindex="-1">' +
      '<header class="wos-nc-top" data-pull><h2 id="wos-nc-t" class="wos-nc-sr">通知中心與控制中心</h2>' +
      '<div class="wos-nc-tabs" role="tablist" aria-label="通知中心與控制中心">' +
      '<button type="button" role="tab" id="wos-nc-tn" aria-controls="wos-nc-pn" data-v="n"><span>通知</span><b class="wos-nc-cnt" hidden></b></button>' +
      '<button type="button" role="tab" id="wos-nc-tc" aria-controls="wos-nc-pc" data-v="c"><span>控制中心</span></button></div>' +
      '<button type="button" class="wos-nc-x" data-a="close" aria-label="收起">' + SVG.x + '</button></header>' +
      '<div class="wos-nc-body">' +
      '<section class="wos-nc-pane" role="tabpanel" id="wos-nc-pn" aria-labelledby="wos-nc-tn" tabindex="-1"></section>' +
      '<section class="wos-nc-pane" role="tabpanel" id="wos-nc-pc" aria-labelledby="wos-nc-tc" tabindex="-1" hidden></section></div>' +
      '<button type="button" class="wos-nc-grab" data-a="close" data-pull aria-label="收起（往上滑或點一下）"><i></i></button>' +
      '<p class="wos-nc-live" aria-live="polite"></p></div>';
    host.appendChild(root);
    ui = { root, host, veil: root.querySelector(".wos-nc-veil"), sheet: root.querySelector(".wos-nc-sheet"), pn: root.querySelector("#wos-nc-pn"), pc: root.querySelector("#wos-nc-pc"), live: root.querySelector(".wos-nc-live") };
    root.addEventListener("click", onClick);
    root.addEventListener("keydown", onKey);
    root.addEventListener("pointerdown", onDown);
    return ui;
  }
  function say(t) {
    if (!ui || !openNow || !current()) return;
    clearTimeout(liveT);
    ui.live.textContent = "";
    liveT = setTimeout(() => { if (ui) ui.live.textContent = t; }, 40);
  }

  // ---- 時間的說法
  // Use calendar boundaries in local time. Yesterday may be 23 or 25
  // hours long, and every row in one render belongs to the same minute.
  function calendar() {
    const now=Date.now(), d=new Date(now);
    const year=d.getFullYear();
    const today=d.setHours(0,0,0,0);
    const yesterday=d.setDate(d.getDate()-1);
    return {now,today,yesterday,year};
  }
  function ago(t, clock) {
    const min = Math.floor((clock.now - t) / 60000);
    if (min < 1) return "剛剛";
    if (min < 60) return min + " 分鐘前";
    if (t >= clock.today) return hm(t);
    if (t >= clock.yesterday) return "昨天 " + hm(t);
    const d = new Date(t);
    return (d.getMonth() + 1) + "/" + d.getDate() + " " + hm(t);
  }
  function dayOf(t, clock) {
    if (t >= clock.today) return "今天";
    if (t >= clock.yesterday) return "昨天";
    const d = new Date(t);
    return (d.getFullYear() !== clock.year ? d.getFullYear() + " 年 " : "") + (d.getMonth() + 1) + " 月 " + d.getDate() + " 日";
  }
  const WEEK = ["日", "一", "二", "三", "四", "五", "六"];
  const clockDate = (d) => (d.getMonth() + 1) + " 月 " + d.getDate() + " 日 星期" + WEEK[d.getDay()];
  function updateClock() {
    clearTimeout(clockT);
    if (!current() || !openNow || view !== "n" || document.hidden) return;
    const node = ui.pn.querySelector(".wos-nc-clock");
    if (!node) return;
    const d = new Date(), time = hm(d.getTime());
    const b = node.querySelector("b"), date = node.querySelector("span");
    if (b.textContent !== time || date.textContent !== clockDate(d)) paint(true);
    clockT = setTimeout(updateClock, 60000 - Date.now() % 60000 + 10);
  }
  function clockHtml() {
    const d = new Date();
    return '<div class="wos-nc-clock" data-pull><b>' + hm(d.getTime()) + '</b><span>' + clockDate(d) + "</span>" + (window.WarmthTone ? "<em>" + esc(window.WarmthTone.text("lock")) + "</em>" : "") + "</div>";
  }

  // ---- 一則通知
  const describe = (label,time) => label + "，" + time + "。點一下打開";
  function cardHtml(e, part) {
    const time=part.time;
    const c = chars.get(e.charId), name = (c && c.name) || e.name || "";
    const [app, icon] = APP[e.kind];
    let title = "", body = "", sub = "", label = "";
    if (e.kind === "msg") {
      title = (name || "TA") + (e.group ? " · " + e.group : "");
      body = e.text || GENERIC.text;
      if ((e.n || 1) > 1) sub = "共 " + e.n + " 則新訊息";
      label = title + "：" + body;
    } else if (e.kind === "call") {
      title = name || "TA";
      const kindTxt = e.ck === "wake" ? "叫醒電話" : e.ck === "reminder" ? "提醒電話" : e.video ? "視訊來電" : "語音來電";
      body = e.st === "ringing" ? kindTxt + "，正在響" : e.st === "active" ? "通話中，點一下回到通話" : "未接來電 · " + kindTxt;
      label = title + "：" + body;
    } else if (e.kind === "todo") {
      title = (name || "TA") + " 幫你加了待辦";
      body = e.title || "";
      sub = (e.due ? "到期 " + (new Date(e.due).getMonth() + 1) + "/" + new Date(e.due).getDate() + " " + hm(e.due) + " · " : "") + "點一下打開和" + (name || "TA") + "的聊天";
      label = title + "：" + body;
    } else {
      title = "計時器";
      body = "時間到了";
      label = "計時器時間到了";
    }
    const av = e.kind === "timer" || !e.charId ? '<span class="wos-nc-av sys">' + icon + "</span>"
      : (c && c.avatar ? '<span class="wos-nc-av"><img alt="" loading="lazy" decoding="async" src="' + esc(c.avatar) + '" onerror="this.remove()"><i>' + esc(Array.from(name || "TA").slice(-1)[0]) + "</i></span>"
        : '<span class="wos-nc-av"><i>' + esc(Array.from(name || "TA").slice(-1)[0]) + "</i></span>");
    part.label=label;
    const missed = e.kind === "call" && e.st === "missed";
    return '<article class="wos-nc-card' + (fresh.has(e.id) ? " new" : "") + (missed ? " missed" : "") + '" data-id="' + esc(e.id) + '">' +
      '<button type="button" class="wos-nc-open" data-a="open" aria-label="' + esc(describe(label,time)) + '">' + av +
      '<span class="wos-nc-txt"><span class="wos-nc-meta"><em><i aria-hidden="true">' + icon + "</i>" + app + "</em><time>" + esc(time) + "</time></span>" +
      "<b>" + esc(title) + "</b><span class=\"wos-nc-p\">" + esc(body) + "</span>" + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</span></button>" +
      '<button type="button" class="wos-nc-del" data-a="del" aria-label="清除這則通知">' + SVG.x + "</button></article>";
  }
  // Match the few changed elements instead of detaching every card.
  // Keep no global list of elements or event data after a pane is released.
  const rendered = new WeakMap();
  function reconcileNodes(parent, parts) {
    const previous = new Map();
    for (const node of parent.children) {
      const prior = rendered.get(node);
      if (prior) previous.set(prior.key, node);
    }
    const additions = [], keep = new Set();
    for (const part of parts) {
      const node = previous.get(part.key), data = rendered.get(node);
      if (data && data.state.length === part.state.length &&
          data.state.every((value,i) => value === part.state[i])) {
        if (part.time !== data.time) {
          node.querySelector("time").textContent = part.time;
          node.querySelector('[data-a="open"]').setAttribute("aria-label",describe(data.label,part.time));
          data.time = part.time;
        }
        part.node = node;
        keep.add(node);
        previous.delete(part.key);
      } else {
        additions.push(part);
      }
    }
    if (additions.length) {
      const source = document.createElement("template");
      source.innerHTML = additions.map(part => part.html()).join("");
      for (const part of additions) {
        part.node = source.content.firstElementChild;
        part.node.remove();
        rendered.set(part.node, {key:part.key,state:part.state,label:part.label,time:part.time});
      }
    }
    // Remove superseded events before inserting their replacements. In
    // particular, do not move a sibling that owns pointer capture.
    for (const node of Array.from(parent.children)) {
      if (keep.has(node)) continue;
      if (g?.el === node) { end(); swipeEat = true; }
      node.remove();
    }
    let cursor = parent.firstElementChild;
    for (const {node} of parts) {
      if (node !== cursor) parent.insertBefore(node, cursor);
      else cursor = cursor.nextElementSibling;
    }
  }
  function paintNotify() {
    const P = prefs(), list = S ? S.list : [];
    const shell = [], rows = [];
    const add = (key,value) => shell.push({key,state:[value],html:()=>value});
    add("clock",clockHtml());
    if (!list.length) {
      const why = !P.notify ? "「訊息通知」關著，新訊息、來電和 TA 加的待辦不會記在這裡。"
        : "TA 傳訊息、打電話、在聊天裡幫你加待辦，或計時器時間到，會記在這裡。";
      add("empty",'<div class="wos-nc-empty" data-pull><span class="wos-nc-bell" aria-hidden="true">' + SVG.bell + "</span><b>沒有通知</b><p>" + why + "</p>" +
        (!P.notify ? '<button type="button" class="wos-nc-pill" data-a="settings">打開通知設定</button>' : "") + "</div>");
    } else {
      add("bar",'<div class="wos-nc-bar"><span>' + list.length + " 則通知</span>" +
        '<button type="button" class="wos-nc-clear' + (armClear ? " armed" : "") + '" data-a="clear">' + (armClear ? "確定清除 " + list.length + " 則" : "全部清除") + "</button></div>");
      add("list",'<div class="wos-nc-list"></div>');
      const clock=calendar();
      let day;
      for (const e of list) {
        const d = dayOf(e.at,clock);
        if (d !== day) {
          rows.push({key:"day:"+d,state:[d],html:()=>'<h3 class="wos-nc-day">'+d+"</h3>"});
          day = d;
        }
        // Storage events rehydrate every object. Compare the delivery
        // identity and display fields, including in-place edits and privacy.
        const who = chars.get(e.charId);
        rows.push({
          key:"notice:"+e.id, time:ago(e.at,clock),
          state:[e.kind,e.key,e.at,e.mid,e.charId,e.convId,e.callId,e.todoId,e.ck,e.video,
            e.name,e.group,e.text,e.title,e.due,e.st,e.n,e.priv,who?.name,who?.avatar,fresh.has(e.id)],
          html(){return cardHtml(e,this);}
        });
      }
    }
    const notes = [];
    if (S && S.dropped > 0) notes.push("通知中心只留最近 " + CAP + " 則，更早的 " + S.dropped + " 則已經拿掉（訊息本身還在聊天裡）。");
    if (saveErr) notes.push("新的通知沒有存起來。請檢查可用空間與儲存權限。舊資料未能備份時會保留原本的紀錄。");
    if (P.preview !== "full") notes.push("「通知預覽」是「只顯示名字」，所以這裡不記訊息內容。");
    notes.push("只記在這台裝置、只有現在這個身分看得到；在聊天裡讀過的會自己拿掉。");
    add("notes",'<div class="wos-nc-notes">' + notes.map((t) => "<p>" + esc(t) + "</p>").join("") + "</div>");
    reconcileNodes(ui.pn,shell);
    if (rows.length) reconcileNodes(ui.pn.querySelector(".wos-nc-list"),rows);
  }
  function tile(k, on, icon, title, sub, opts) {
    const o = opts || {};
    const role = o.expand != null ? ' aria-expanded="' + !!o.expand + '"' : ' role="switch" aria-checked="' + !!on + '"';
    return '<button type="button" class="wos-nc-tile' + (o.wide ? " wide" : "") + (on ? " on" : "") + (o.tone ? " " + o.tone : "") + '" data-a="' + k + '"' + role +
      (o.disabled ? " disabled" : "") + (o.busy ? ' aria-busy="true"' : "") + ">" +
      '<span class="wos-nc-ti" aria-hidden="true">' + icon + '</span><span class="wos-nc-tt"><b>' + esc(title) + "</b><small>" + esc(sub) + "</small></span>" +
      (o.expand != null ? '<span class="wos-nc-tc" aria-hidden="true">' + SVG.chev + "</span>" : '<span class="wos-nc-knob" aria-hidden="true"><i></i></span>') + "</button>";
  }
  function paintControl() {
    const O = OS(), P = prefs();
    // 暫停所有自主活動（G1）
    const ps = pause.st, paused = !!(ps && ps.paused);
    const pSub = pause.busy || (pause.err && !ps ? pause.err : !ps ? "讀取中…" : paused ? "暫停中" + (ps.at ? "（" + hm(ps.at) + " 起）" : "") + "，TA 們不會自己找你" : "TA 們照各自的設定主動找你");
    let h = '<div class="wos-nc-grid">';
    h += tile("pause", paused, SVG.pause, "暫停所有自主活動", pSub, { wide: true, tone: "amber", disabled: !ps || !!pause.busy, busy: !!pause.busy });
    // 深夜勿擾
    let quiet = false; try { quiet = !!(window.YWPreferences && window.YWPreferences.quiet()); } catch { quiet = false; }
    const dSub = P.dnd ? P.fromTxt + "–" + P.toTxt + (quiet ? " · 現在生效中" : "") : "關著：半夜也會通知";
    h += tile("dnd", P.dnd, SVG.moon, "深夜勿擾", dSub, { tone: "violet", disabled: !window.YWPreferences });
    // 主題
    const th = O ? O.themeSetting : "abyss", applied = O ? O.dreamName : "";
    const thName = (THEMES.find((t) => t[0] === th) || THEMES[0])[1];
    h += tile("theme", false, SVG.palette, "主題", th === "auto" && applied ? "自動・現在是" + applied : thName, { expand: themeOpen, disabled: !O || !O.setTheme });
    h += "</div>";
    h += '<div class="wos-nc-themes" role="radiogroup" aria-label="主題"' + (themeOpen ? "" : " hidden") + ">" + THEMES.map(([id, n]) => {
      const pic = id === "auto"
        ? '<span class="wos-nc-thp four">' + ["christmas", "valentine", "gothic", "abyss"].map((x) => '<img alt="" loading="lazy" decoding="async" src="os/dream-wall/' + x + '.webp">').join("") + "</span>"
        : '<span class="wos-nc-thp"><img alt="" loading="lazy" decoding="async" src="os/dream-wall/' + id + '.webp"></span>';
      return '<button type="button" role="radio" class="wos-nc-th' + (id === th ? " on" : "") + '" aria-checked="' + (id === th) + '" data-a="pick" data-v="' + id + '">' + pic +
        "<span>" + esc(n) + '</span><i aria-hidden="true">' + SVG.check + "</i></button>";
    }).join("") + "</div>";
    const msgs = [pause.note, dndNote, pause.err && ps ? pause.err : ""].filter(Boolean);
    if (msgs.length) h += '<div class="wos-nc-status">' + msgs.map((t) => "<p>" + esc(t) + "</p>").join("") + "</div>";
    h += '<h3 class="wos-nc-h">更多設定</h3><div class="wos-nc-links">' +
      (O && O.screenLock && O.screenLock.on ? '<button type="button" data-a="lock"><span class="wos-nc-li" aria-hidden="true">' + SVG.lock + '</span><span><b>現在鎖上</b><small>馬上蓋住餘溫的畫面，要解鎖才看得到</small></span>' + SVG.chev + "</button>" : "") +
      '<button type="button" data-a="proactive"><span class="wos-nc-li" aria-hidden="true">' + SVG.heart + '</span><span><b>誰可以主動找你</b><small>每位 TA 的主動聯絡、今天的背景 AI 用量</small></span>' + SVG.chev + "</button>" +
      '<button type="button" data-a="settings"><span class="wos-nc-li" aria-hidden="true">' + SVG.bell + '</span><span><b>通知與聲音</b><small>訊息通知、通知預覽、勿擾時段（在「設定」裡）</small></span>' + SVG.chev + "</button>" +
      '<button type="button" data-a="fx"><span class="wos-nc-li" aria-hidden="true">' + SVG.spark + '</span><span><b>動效、靈動島與開場</b><small>靈動島要顯示的內容、介面效果、開場動畫</small></span>' + SVG.chev + "</button></div>" +
      '<p class="wos-nc-foot">這裡只放真的有作用的開關，顯示的是現在的設定。</p>';
    ui.pc.innerHTML = h;
  }
  // Keep only a numeric position for a closed pane. Message previews,
  // avatars and personal controls should not live in a hidden DOM tree.
  const scroll = { n: 0, c: 0 };
  function releasePane(pane, key) {
    if (!pane.firstChild) return;
    if (!pane.hidden && !ui.root.hidden) scroll[key] = pane.scrollTop;
    pane.replaceChildren();
  }
  function hiddenPanel() {
    if (openNow || !ui) return;
    clearTimeout(animTo.t);
    clearTimeout(liveT);
    ui.live.textContent = "";
    releasePane(ui.pn, "n");
    releasePane(ui.pc, "c");
    ui.root.hidden = true;
    ui.root.inert = false;
    ui.sheet.style.transform = ui.sheet.style.transition = "";
    ui.veil.style.opacity = ui.veil.style.transition = "";
    ui.root.classList.remove("pulling");
  }
  function paintCount() {
    const cnt = ui.root.querySelector(".wos-nc-cnt"), n = S ? S.list.length : 0;
    const text = n > 99 ? "99+" : String(n);
    if (cnt.hidden !== !n) cnt.hidden = !n;
    if (cnt.textContent !== text) cnt.textContent = text;
  }
  function paint(noticesOnly = false) {
    if (!ui || !openNow || !current()) return;
    const keep = document.activeElement && ui.root.contains(document.activeElement) ? focusKey(document.activeElement) : "";
    // Do not read scrollTop between independent messages. The retained
    // pane already owns its scroll position and focused controls.
    if (noticesOnly && view === "n" && !ui.pn.hidden && ui.pn.firstChild) {
      const active = document.activeElement;
      paintCount();
      paintNotify();
      if (keep && !active.isConnected) ui.root.querySelector(keep)?.focus({preventScroll:true});
      return;
    }
    const pane = view === "n" ? ui.pn : ui.pc, y = pane.firstChild ? pane.scrollTop : scroll[view];
    if (view === "n") releasePane(ui.pc, "c"); else releasePane(ui.pn, "n");
    ui.root.querySelectorAll('[role="tab"]').forEach((b) => {
      const on = b.dataset.v === view;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
    });
    paintCount();
    ui.pn.hidden = view !== "n"; ui.pc.hidden = view !== "c";
    if (view === "n") paintNotify(); else paintControl();
    pane.scrollTop = y;
    if (keep) { const f = ui.root.querySelector(keep); if (f) try { f.focus({ preventScroll: true }); } catch { /* 略過 */ } }
  }
  function focusKey(el) {
    const card = el.closest(".wos-nc-card");
    if (card) return '.wos-nc-card[data-id="' + CSS.escape(card.dataset.id) + '"] [data-a="' + el.dataset.a + '"]';
    if (el.dataset.a === "pick") return '[data-a="pick"][data-v="' + el.dataset.v + '"]';
    if (el.dataset.a) return '[data-a="' + el.dataset.a + '"]';
    if (el.dataset.v) return '[role="tab"][data-v="' + el.dataset.v + '"]';
    return "";
  }
  function setView(v, focus) {
    stopNavigation();
    view = v === "c" ? "c" : "n";
    if (view === "c") readPause();
    else { cancelPauseRead(); markSeen(); }
    paint();
    updateClock();
    if (focus) ui.root.querySelector('[role="tab"][data-v="' + view + '"]')?.focus();
  }
  function markSeen() {
    if (preview || !S) return;
    let any = false;
    for (const e of S.list) if (!e.seen) { fresh.add(e.id); e.seen = true; any = true; }
    if (any) { save(); for (const fn of [...listeners]) { try { fn(0); } catch { listeners.delete(fn); } } }
  }

  // ---- 動作
  function onClick(ev) {
    if (!openNow || !current() || preview) return;
    const b = ev.target.closest && ev.target.closest("button");
    if (!b || !ui.root.contains(b) || b.disabled) return;
    if (swipeEat && ev.detail) { swipeEat = false; return; }
    if (b.getAttribute("role") === "tab") { setView(b.dataset.v, false); return; }
    const a = b.dataset.a, card = b.closest(".wos-nc-card"), e = card && S && S.list.find((x) => x.id === card.dataset.id);
    if (a === "close") close();
    else if (a === "open" && e && !dismissing.has(card)) go(e);
    else if (a === "del" && card) dismiss(card, true);
    else if (a === "clear") {
      stopNavigation();
      if (!armClear) { armClear = setTimeout(() => { armClear = 0; paint(); }, 4000); paint(); ui.root.querySelector('[data-a="clear"]')?.focus(); return; }
      clearTimeout(armClear); armClear = 0;
      const n = S.list.length;
      clearAll();
      say("清除了 " + n + " 則通知");
      ui.pn.focus();
    }
    else if (a === "pause") { if (pause.st) setPause(!pause.st.paused); }
    else if (a === "dnd") setDnd();
    else if (a === "lock") { close(true); OS()?.screenLock?.now().catch(() => OS()?.toast("鎖屏沒有載入，等有網路再試")); }
    else if (a === "theme") { themeOpen = !themeOpen; paint(); }
    else if (a === "pick") {
      const O = OS();
      if (!O || !O.setTheme) return;
      O.setTheme(b.dataset.v);
      say("主題換成" + ((THEMES.find((t) => t[0] === b.dataset.v) || [])[1] || ""));
      setTimeout(paint, 60);
    }
    else if (a === "proactive") { close(); OS()?.nav(PAGE("Proactive.html")); }
    else if (a === "settings") { close(); OS()?.nav(PAGE("Settings.dc.html")); }
    else if (a === "fx") { close(true); setTimeout(() => window.WarmthIsland?.settings?.(), 30); }
  }
  const dismissing = new WeakSet();
  function dismiss(card, focusNext) {
    if (!card.isConnected || dismissing.has(card)) return;
    if (navigating?.card.id===card.dataset.id) stopNavigation();
    dismissing.add(card);
    const id = card.dataset.id, next = card.nextElementSibling?.matches?.(".wos-nc-card") ? card.nextElementSibling : card.previousElementSibling?.matches?.(".wos-nc-card") ? card.previousElementSibling : null;
    const nid = next && next.dataset.id;
    const original = S?.list.find(e => e.id === id);
    const done = () => {
      dismissing.delete(card);
      if (!original || !current() || !sameEvent(original, S?.list.find(e => e.id === id)) || !drop(id)) return;
      say("清除了一則通知");
      if (focusNext && openNow && view === "n") { const f = nid && ui.root.querySelector('.wos-nc-card[data-id="' + CSS.escape(nid) + '"] [data-a="open"]'); (f || ui.pn).focus({ preventScroll: true }); }
    };
    if (reduced() || !card.animate) { done(); return; }
    const h = card.offsetHeight;
    card.animate([{ transform: getComputedStyle(card).transform === "none" ? "translateX(0)" : getComputedStyle(card).transform, opacity: 1, height: h + "px", marginBottom: "" },
      { transform: "translateX(-110%)", opacity: 0, height: "0px", marginBottom: "-8px" }], { duration: window.WarmthMotion?.ms(260) ?? 260, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" }).finished.then(done, done);
  }
  function onKey(e) {
    if (e.key === "Escape") { e.preventDefault(); close(); return; }
    const tab = e.target.closest && e.target.closest('[role="tab"]');
    if (tab && (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End")) {
      e.preventDefault();
      setView(e.key === "ArrowLeft" || e.key === "Home" ? "n" : "c", true);
      return;
    }
    if (e.key === "Delete" || e.key === "Backspace") {
      const card = e.target.closest && e.target.closest(".wos-nc-card");
      if (card) { e.preventDefault(); dismiss(card, true); }
    }
  }

  // ---- 手勢：卡片往左滑清除；標題、時間、底部橫條往上滑收起
  const cardReturns=new WeakMap();
  let g = null, swipeEat = false;
  function onDown(e) {
    if (e.isPrimary && e.button === 0) swipeEat = false;
    if (g || window.WarmthMotion?.gestures()===false || !openNow || preview || !e.isPrimary || e.button !== 0) return;
    const card = e.target.closest(".wos-nc-card"), pull = e.target.closest("[data-pull]");
    if (card && !e.target.closest('[data-a="del"]')) g = { kind: "card", el: card, id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, on: false };
    else if (pull || e.target === ui.veil) g = { kind: "sheet", id: e.pointerId, x: e.clientX, y: e.clientY, dy: 0, on: false };
    else return;
    g.input=window.WarmthMotion?.pointer(e);
    trackGesture(true);
  }
  function trackGesture(add) {
    const fn = add ? "addEventListener" : "removeEventListener";
    window[fn]("pointermove", onMove, { passive: false });
    window[fn]("pointerup", onUp);
    window[fn]("pointercancel", onUp);
    window[fn]("pointerdown", secondary, true);
    window[fn]("lostpointercapture", lost);
    window[fn]("blur", abortGesture);
    window[fn]("pagehide", abortGesture);
    window[fn]("resize", abortGesture);
    window[fn]("warmth:motion", checkMotion);
    document[fn]("visibilitychange", abortGesture);
  }
  function secondary(e) { if (g && e.pointerId !== g.id) abortGesture(); }
  function lost(e) { if (g && e.target === g.handle && e.pointerId === g.id) abortGesture(); }
  function abortGesture() { if (g) onUp({type:"pointercancel", pointerId:g.id}); }
  function checkMotion() {
    if (window.WarmthMotion?.gestures() !== false) return;
    abortGesture();
    cancelPreview();
  }
  function draw(G) {
    if (G.kind === "card") G.el.style.transform = "translateX(" + (G.dx > 0 ? G.dx * 0.3 : G.dx) + "px)";
    else place(G.dy, G.height);
  }
  function onMove(e) {
    const G = g;
    if (!G || e.pointerId !== G.id) return;
    const dx = e.clientX - G.x, dy = e.clientY - G.y;
    G.input?.move(e);
    const first=!G.on;
    if (first) {
      if (G.kind === "card" && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        // Preserve the interrupted return, but never count its distance
        // toward dismissing a notification on the new gesture.
        G.start=0;
        if (cardReturns.has(G.el)) {
          clearTimeout(cardReturns.get(G.el));
          cardReturns.delete(G.el);
          const t=getComputedStyle(G.el).transform;
          if (t!=="none") G.start=new DOMMatrixReadOnly(t).e;
          if (G.start>0) G.start/=.3;
        }
        G.el.classList.add("drag");
        G.el.style.transition = "none";
        G.handle = G.el;
      } else if (G.kind === "sheet" && dy < -8 && -dy > Math.abs(dx)) {
        G.height = sheetH();
        G.handle = ui.sheet;
        G.start = freezeSheet(G.height);
      } else if (Math.abs(dy) > 12 || Math.abs(dx) > 12) { end(); return; }
      else return;
      G.on = true;
      try { G.handle.setPointerCapture(G.id); } catch { /* 事件仍由 window 接收 */ }
    }
    if (e.cancelable) e.preventDefault();
    if (G.kind === "card") G.dx = Math.min(24, G.start+dx);
    else G.dy = Math.min(0, G.start + dy);
    if (first) return draw(G);
    if (!G.frame) G.frame = requestAnimationFrame(() => {
      G.frame = 0;
      if (g === G) draw(G);
    });
  }
  function onUp(e) {
    if (!g || e.pointerId !== g.id) return;
    const G = g;
    end();
    if (!G.on) return;
    const completed = e.type === "pointerup";
    const distance = completed ? (G.kind === "card" ? e.clientX - G.x : e.clientY - G.y) : 0;
    const velocity = completed && distance < 0 ? G.input?.speed(e) : null;
    const v = velocity ? (G.kind==="card" ? velocity.vx : velocity.vy) : 0;
    if (completed) {
      if (G.kind==="card") G.dx=Math.min(24,G.start+distance);
      else G.dy=Math.min(0,G.start+distance);
    }
    // Capture the very last position before restoring transitions.
    draw(G);
    // A cancelled touch may still produce a click well after this task.
    // The next real press or keyboard activation works immediately.
    swipeEat = true;
    if (G.kind === "card") {
      G.el.classList.remove("drag");
      if (completed && v<.45 && (distance < -Math.min(110, G.el.offsetWidth * .32) || (distance < -40 && v < -.5))) {
        dismiss(G.el, false);
      } else {
        const motion=window.WarmthMotion;
        const duration=motion?.ms("refresh") ?? 300;
        const ease=motion?.easing(motion.release(v,-G.dx,"refresh")) || SHEET;
        // Commit the final pointerup sample before enabling the return.
        if (duration) void getComputedStyle(G.el).transform;
        G.el.style.transition = reduced() ? "none" : "transform "+duration+"ms "+ease;
        G.el.style.transform = "";
        cardReturns.set(G.el,setTimeout(()=>{
          cardReturns.delete(G.el);
          G.el.style.transition="";
        },duration+20));
      }
    } else {
      if (completed && v<.45 && (distance < -G.height * .18 || (distance < -24 && v < -.45))) close(false,v);
      else snapOpen(v);
    }
  }
  function end() {
    if (!g) return;
    const G = g;
    g = null;
    if (G.frame) cancelAnimationFrame(G.frame);
    trackGesture(false);
    try { G.handle?.releasePointerCapture(G.id); } catch { /* 已釋放 */ }
  }

  // ---- 開與關
  const sheetH = () => (ui && ui.sheet.getBoundingClientRect().height) || window.innerHeight || 800;
  function sheetY() {
    const t=getComputedStyle(ui.sheet).transform;
    return t==="none" ? 0 : new DOMMatrixReadOnly(t).m42;
  }
  function freezeSheet(H) {
    clearTimeout(animTo.t);
    const y=sheetY();
    ui.sheet.style.transition=ui.veil.style.transition="none";
    place(y,H);
    return y;
  }
  function place(y,H=sheetH()) {
    ui.sheet.style.transform = "translate3d(0," + y.toFixed(2) + "px,0)";
    const p=Math.max(0, Math.min(1, 1 + y / H));
    ui.veil.style.opacity = String(p);
    if (window.WarmthMotion?.glass()) ui.sheet.style.setProperty("--wm-blur",Math.round(p*30)+"px");
  }
  function animTo(y, after, speed=0) {
    clearTimeout(animTo.t);
    const motion = window.WarmthMotion;
    const duration = motion?.ms("sheet") ?? 380;
    if (reduced() || !duration) {
      ui.sheet.style.transition = ui.veil.style.transition = "none";
      place(y, y ? sheetH() : 1);
      after?.();
      return;
    }
    const ease = motion?.easing(motion.release(speed,y-sheetY(),"sheet"),true) || SHEET;
    ui.sheet.style.transition = "transform "+duration+"ms "+ease+",backdrop-filter "+duration+"ms ease-out";
    ui.veil.style.transition = "opacity "+duration+"ms "+ease;
    void ui.sheet.offsetWidth;
    place(y);
    if (after) animTo.t = setTimeout(after, duration+10);
  }
  function snapOpen(speed) { animTo(0, () => { if (ui) { ui.sheet.style.transition = ""; ui.sheet.style.transform = ""; } },speed); }
  function canOpen() { const O = OS(); return !!O && O.visible && !html.classList.contains("wos-boot") && !html.classList.contains("wos-legacy") && !html.classList.contains("wos-locked") && current(); }
  // 底下的視窗暫時點不到、Tab 不進去（從主畫面往下拉時，放手之後才鎖，免得拉到一半的手指被中斷）
  function lockBehind() {
    if (!ui || !openNow || inertSet.length) return;
    for (const w of ui.host.querySelectorAll(":scope > .wos-win")) { inertSet.push([w, w.inert]); w.inert = true; }
  }
  function show(v) {
    stopNavigation();
    build();
    try { window.WarmthIsland?.hush?.(); } catch { /* 靈動島沒載入 */ }
    load();
    scrub();
    if(S.list.some(e=>e.kind==="todo"))checkTodos();
    if (!openNow) {
      openNow = true;
      fresh = new Set();
      lastFocus = document.activeElement;
      try { if (window.WarmthSwitcher?.isOpen?.()) window.WarmthSwitcher.close(true); } catch { /* 略過 */ }
      inertSet = [];
      ui.root.hidden = false;
      html.classList.add("wos-nc-open");
      ui.root.inert = false;
      reconcile();
    }
    view = v === "c" ? "c" : "n";
    if (view === "c") readPause(); else { cancelPauseRead(); markSeen(); }
    emit(true);
    updateClock();
  }
  function open(v) {
    if (!canOpen()) return false;
    const was = openNow && !preview, returning = ui && !ui.root.hidden;
    finishPreview();
    show(v);
    lockBehind();
    if (!was) {
      if (!reduced()) {
        if (returning) freezeSheet();
        else { const height = sheetH(); place(-height, height); }
      }
      snapOpen();
    }
    ui.sheet.focus({ preventScroll: true });
    return true;
  }
  function close(now,speed=0,action) {
    if (navigating!==action) stopNavigation();
    if (!ui) return;
    if (!openNow) { if (now) hiddenPanel(); return; }
    finishPreview();
    clearTimeout(animTo.t);
    openNow = false;
    clearTimeout(clockT);
    cancelPauseRead();
    clearTimeout(armClear); armClear = 0;
    themeOpen = false;
    pause.note = ""; dndNote = "";
    end();
    ui.root.inert = true;
    for (const [w, was] of inertSet) w.inert = was;
    inertSet = [];
    html.classList.remove("wos-nc-open");
    if (lastFocus && lastFocus.isConnected && lastFocus !== document.body) { try { lastFocus.focus({ preventScroll: true }); } catch { /* 略過 */ } }
    lastFocus = null;
    if (now || reduced()) hiddenPanel(); else animTo(-sheetH(), hiddenPanel,speed);
  }
  // 主畫面頂端往下拉：手指拉多少、面板就下來多少（statusbar.js 呼叫）
  // 展開前只是預覽，不能寫入已讀。觸控端每幀傳一次位置，直接呼叫 drag 時同步套用。
  let preview = null;
  function finishPreview() {
    if (!preview) return;

    preview = null;
    window.removeEventListener("resize", cancelPreview);
    window.removeEventListener("pagehide", cancelPreview);
    window.removeEventListener("warmth:motion", checkMotion);
    document.removeEventListener("visibilitychange", cancelPreview);
    ui.root.classList.remove("pulling");
    ui.root.inert = false;
  }
  function cancelPreview() { if (preview) close(true); }
  function drag(phase, dy, v, vy) {
    if (phase === "start") {
      if (openNow || !canOpen() || window.WarmthMotion?.gestures()===false) return false;
      const returning = ui && !ui.root.hidden;
      const p = preview = { start: 0, height: 0 };
      clearTimeout(animTo.t);
      show(v === "c" ? "c" : "n");
      ui.root.classList.add("pulling");
      ui.root.inert = true;
      p.height = sheetH();
      if (returning) p.start=freezeSheet(p.height);
      else {
        ui.sheet.style.transition=ui.veil.style.transition="none";
        p.start=-p.height;
        place(p.start,p.height);
      }
      window.addEventListener("resize", cancelPreview);
      window.addEventListener("pagehide", cancelPreview);
      window.addEventListener("warmth:motion", checkMotion);
      document.addEventListener("visibilitychange", cancelPreview);
      return true;
    }
    if (!ui || !openNow || !preview) return false;
    const p = preview, H = p.height;
    if (phase === "move") {
      place(Math.min(0, p.start + Math.max(0, dy)), H);
      return true;
    }

    finishPreview();
    if (phase === "end" && (vy || 0) > -.45 && (dy > Math.min(140, H * 0.16) || (dy > 44 && vy > 0.45))) {
      if (view === "n") { markSeen(); paint(); }
      lockBehind();
      snapOpen(vy);
      ui.sheet.focus({ preventScroll: true });
    } else close(false,vy);
    return true;
  }
  const isOpen = () => openNow;

  // ---------------------------------------------------------------- 啟動
  let started = false;
  function start() {
    const O = OS();
    if (started || !O || !document.body) return;
    started = true;
    load();
    const off = O.subscribe(onEvent);
    document.addEventListener("yw:owner-leaving", () => {
      retired = true;
      abortReads();
      stopNavigation();
      dirty = false; disk = null; ownsHead = false; bases.clear(); dismissed.clear();
      forgetActors();
      S={v:1,list:[],dropped:0,todoAt:0};
      if (typeof off === "function") off();
      clearTimeout(saveT);
      close(true);
      cancelPauseRead(); pauseChanged = null;
      scroll.n = scroll.c = 0; fresh.clear();
      listeners.clear();
    }, { once: true });
    // 開機時看一次有沒有 App 關著時 TA 加的待辦（本機資料庫，不連網）
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 2500));
    idle(() => { if (current()) checkTodos(); }, { timeout: 6000 });
    // 由外殼統一辨認返回手勢，避免較早的回桌面操作收起剛開啟的面板。
    // 借舊介面的畫面（來電…）、開機遮罩、身分切換：立刻收起
    new MutationObserver(() => { if (ui && !ui.root.hidden && (html.classList.contains("wos-legacy") || html.classList.contains("wos-boot") || html.classList.contains("wos-locked"))) close(true); })
      .observe(html, { attributes: true, attributeFilter: ["class"] });
    // 別的畫面改了「通知與聲音」：控制中心、內容預覽跟著變
    function changePrivacy() {
      if (!current()) return;
      const changed = scrub();
      if (openNow && (changed || view === "c")) paint();
      else if (!openNow && changed) hiddenPanel();
    }
    window.addEventListener("yw:notify-privacy", changePrivacy);
    window.addEventListener("storage", (e) => {
      if (!current()) return;
      if (!e.key || /warmth\.settings$/.test(e.key)) changePrivacy();
      if (!e.key || e.key === KEY) refresh(e.newValue);
    });
    window.addEventListener("pagehide", () => { stopNavigation(); flush(); });
    window.addEventListener("wos:front", () => {
      if (navigating && document.querySelector(".wos-win.top")!==navigating.front) stopNavigation();
    });
    window.addEventListener("pageshow", e => { if (e.persisted) refresh(); });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) flush();
      else { refresh(); if (openNow) reconcile(); }
      updateClock();
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(start, 0), { once: true });
  else setTimeout(start, 0);
  (function wait(n) { if (started) return; if (OS()) { start(); return; } if (n < 80) setTimeout(() => wait(n + 1), 250); })(0);

  window.WarmthNotify = Object.freeze({
    /** 打開：view "n"＝通知、"c"＝控制中心；外殼沒在顯示時回傳 false */
    open,
    close,
    toggle: (v) => (openNow && (!v || v === view) ? (close(), false) : open(v)),
    isOpen,
    isClosing: () => !!ui && !openNow && !ui.root.hidden,
    get view() { return view; },
    /** 主畫面頂端往下拉（os/statusbar.js）：phase start｜move｜end｜cancel，dy＝往下拉了幾 px，vy＝放手時的速度（px/ms） */
    drag,
    /** 還沒在通知中心看過的則數 */
    count: () => (S ? unseen() : (load(), unseen())),
    total: () => (load(), S.list.length),
    /** 則數變了就呼叫 fn(還沒看過的則數)；回傳取消訂閱 */
    on(fn) { if (typeof fn !== "function") return () => {}; listeners.add(fn); return () => listeners.delete(fn); },
    /** 靈動島：計時器時間到（時鐘不在畫面上時）記一則 */
    timer() { add({ kind: "timer", key: "timer", at: Date.now() }); },
  });
})();
