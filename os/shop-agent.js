/* WARMTH OS：角色代購（外殼頁載入，掛在 top 的 window.YWShopAgent）
   ──────────────────────────────────────────────────────────────
   你在聊天裡說「我想要那件外套」「幫我買個香氛蠟燭」，TA 回覆時在最後帶一個標記：
     [[代購 商品=米白針織外套 數量=1 給=我 備註=天冷了]]
   「給=我」＝買給你（放進背包，衣服也收進衣櫃）；「給=TA」＝你出錢、買來送給 TA。
   TA 也可以偶爾主動「驚喜代購」：[[代購 驚喜 商品=香氛蠟燭 給=我 備註=最近你睡不好]]
   （每位角色可以關；預設開，但每位角色每天最多問 2 次；未成年保護開著就不會有）。

   收到標記就在畫面上跳一張確認卡：商品（從 /api/life/mall 比對）、價格、你的餘額、買完剩多少，
   按鈕「不用」「換一個」「買」。只有按了「買」才呼叫既有的 /api/life/mall/buy 扣生活餘額（後端自己會再檢查餘額），
   買到的東西照既有流程進背包／衣櫃，或送到 TA 那裡（送 TA 的話，商城自己會在聊天裡留一則「送了禮物」，TA 會回應）。
   對不上商城商品的：卡片寫清楚「商城裡找不到」，什麼都不扣。
   買好之後聊天留一則系統小字「沈硯 幫你買了 米白針織外套（−680 模擬元）」（POST /api/conversations/:id/action { type:"daigou" }）。

   花費一律照你的設定：登入餘溫的話讀 /llm/limits（每日消費上限、未成年保護），沒登入就看這台裝置的未成年設定
   （/api/theater/gate 的 minor）。這是虛擬商品與虛擬貨幣，不接任何真實購物平台。

   給 AI 的說明（index.app.js 的 Vi.actionNote 會呼叫 note(角色)）：
     - 這位角色有開「讓 TA 幫我代購」才加（每位角色分開，預設開；在聊天室的角色資料卡切換）
     - 商城的類別與商品（名稱、價格）、你的生活餘額「大約區間」（不給精確數字）、同一分頁允許記住的代購結果
   紀錄與開關都只在這台裝置（localStorage「yw_daigou_v1」）。 */
(() => {
  "use strict";
  if (window.YWShopAgent) return;

  const LS = "yw_daigou_v1";
  const SURPRISE_MAX = 2;          // 驚喜代購：每位角色每天最多問幾次
  const QTY_MAX = 5;               // 一次最多買幾個
  const RATE = 500;                // 1 元人民幣＝幾虹幣（同 supabase/functions/llm/index.ts 的 RATE，延用保護上限）
  const OS = () => window.WarmthOS || null;
  const OF = () => window.YWOfficial || null;
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const safeImg = (u) => (typeof u === "string" && /^(https?:|data:image\/|blob:|\/|\.\/)/i.test(u.trim()) ? u.trim() : "");
  const p2 = (n) => String(n).padStart(2, "0");
  const ymd = (d) => d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
  const nf = (n) => Math.round(+n || 0).toLocaleString("en-US");
  const reduced = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
  const toast = (t) => { try { OS() && OS().toast(t); } catch { /* 略過 */ } };
  const getJSON = async p => {
    try {const r=await window.fetch(p,{cache:"no-store"});return r.ok?await r.json():null;}
    catch {return null;}
  };
  let retired=false;
  function session(){
    try { return JSON.stringify([window.YWIdn?.scope||"",JSON.parse(localStorage.getItem("yowen_session")||"{}")?.id||""]); }
    catch { return ""; }
  }
  function context(){
    return {owner:session(),db:window.YWVecMemApp?.db,local:window.__yuwenLocal,online:signedIn()};
  }
  function current(o){
    return !retired && !!o?.owner && o.owner===session() && window.YWIdn?.isCurrent?.()!==false &&
      o.db===window.YWVecMemApp?.db && o.local===window.__yuwenLocal && o.local?.ok===true && o.online===signedIn();
  }
  const signedIn = () => { try { return !!OF()?.signedIn; } catch { return false; } };
  const permitted = o => current(o) && perm(o.by) &&
    (!o.req.surprise || (surprisePerm(o.by) && !minorOn()));
  function operation(id) {
    // A re-delivered message keeps the same operation ID. Transient
    // simulations and old messages without an ID get a key per card.
    if(typeof id==="string" && /^[\w-]{1,57}$/.test(id)) return "assist-"+id;
    const bytes=crypto.getRandomValues(new Uint8Array(16));
    return "assist-"+Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
  }
  function sameOrder(a,b) {
    return !!a && !!b && ["opId","agent","quantity","unit","itemId","to"].every(k=>a[k]===b[k]);
  }
  function approving(t,stored) {
    const o=cur;
    if (!o || !o.writing || !o.order || !permitted(o) ||
        !sameOrder(o.order,{...t.assisted,opId:t.opId,itemId:t.itemId,to:t.to}) ||
        t.note!==(o.req.note||"")) return false;
    const total=o.order.quantity*o.order.unit;
    if (capBlock(total,o.req.surprise,stored) || !permitted(o)) return false;
    const {day,month,d,m}=D.spent;
    return {day,month,d:d+total,m:m+total};
  }

  /* ---------- 這台裝置的紀錄與開關 ---------- */
  // { off:{角色id:1}（代購關掉）, soff:{角色id:1}（驚喜代購關掉）, asked:{ day, n:{角色id:次數} }, spent:{ day, month, d:0, m:0 }, log:[…] }
  function load() {
    let o = null;
    try { o = JSON.parse(localStorage.getItem(LS) || "null"); } catch { o = null; }
    o = o && typeof o === "object" ? o : {};
    o.off = o.off && typeof o.off === "object" ? o.off : {};
    o.soff = o.soff && typeof o.soff === "object" ? o.soff : {};
    const td = ymd(new Date()), mo = td.slice(0, 7);
    if (!o.asked || !o.asked.n || typeof o.asked.n!=="object" || o.asked.day !== td) o.asked = { day: td, n: {} };
    if (!o.spent || typeof o.spent !== "object") o.spent = { day: td, month: mo, d: 0, m: 0 };
    if (o.spent.day !== td) { o.spent.day = td; o.spent.d = 0; }
    if (o.spent.month !== mo) { o.spent.month = mo; o.spent.m = 0; }
    o.log = Array.isArray(o.log) ? o.log.slice(-20) : [];
    return o;
  }
  let D = load();
  const listeners = new Set();
  const save = () => { try { localStorage.setItem(LS, JSON.stringify(D)); } catch { /* 略過 */ } listeners.forEach((f) => { try { f(); } catch { /* 略過 */ } }); };
  window.addEventListener("storage", e=>{
    if (!e.key || e.key.endsWith(LS)) { D=load();changed(); }
    else if (cur && !current(cur)) retiredCard(cur);
  });
  const perm = (id) => !!id && !D.off[String(id)];
  const surprisePerm = (id) => perm(id) && !D.soff[String(id)];
  function setPerm(id, on) { if (!id) return; D = load(); if (on) delete D.off[String(id)]; else D.off[String(id)] = 1; save(); }
  function setSurprise(id, on) { if (!id) return; D = load(); if (on) delete D.soff[String(id)]; else D.soff[String(id)] = 1; save(); }
  const askedToday = (id) => { D = load(); return +(D.asked.n[String(id)] || 0); };
  // TA 請你付款（yw-pay-ask.js）和「驚喜」共用每天能提的次數
  function countAsk(id) { if (!id) return; D = load(); D.asked.n[String(id)] = (+D.asked.n[String(id)] || 0) + 1; save(); }
  function canRecord(o) {
    if (!o.remember || !o.direct || !current(o)) return false;
    try {
      const row=o.db.get(`SELECT c.settings, CASE WHEN json_valid(a.data)
        THEN coalesce(json_extract(a.data,'$.memoryPrefs.longTerm'),1) END AS allowed
        FROM conversations c JOIN characters a ON a.id=?
        WHERE c.id=? AND c.type='direct' AND c.members=?`,o.by,o.direct,JSON.stringify([o.by]));
      if (!row?.allowed) return false;
      const settings=JSON.parse(row.settings||"{}");
      return settings && !settings.noRecall && !settings.quiet && settings.mode!=="novel";
    } catch {return false;}
  }
  function addLog(x) { D = load(); D.log.push(Object.assign({ t: Date.now() }, x)); D.log = D.log.slice(-20); save(); }

  /* ---------- 商城（/api/life/mall：{ categories, items:[{id,name,category,price,desc}], balance }） ---------- */
  let MALL = null, mallAt = 0, mallP = null;
  function loadMall(force) {
    if (mallP) return mallP;
    if (!force && MALL && Date.now() - mallAt < 20000) return Promise.resolve(MALL);
    const owner=context();
    const job=getJSON("/api/life/mall").then(r=>{
      if (!current(owner) || !Array.isArray(r?.items) || !Number.isFinite(r.balance)) return null;
      MALL={categories:Array.isArray(r.categories)?r.categories:[],items:r.items.filter(x=>x?.id && x.name && Number.isSafeInteger(x.price) && x.price>0),balance:r.balance};
      mallAt=Date.now();
      return MALL;
    }).finally(()=>{if (mallP===job) mallP=null;});
    mallP=job;
    return mallP;
  }

  /* ---------- 消費上限與未成年保護 ---------- */
  // Never turn a failed refresh into approval. The local gate and a
  // signed-in user's current limits must both belong to this session.
  let LIM=null, limAt=0, limP=null, localMinor=false, known=false;
  function loadLimits(force) {
    if (limP && current(limP.scope)) return limP;
    if (!force && known && Date.now()-limAt<60000) return Promise.resolve(true);
    const owner=context();
    if (!current(owner)) return Promise.resolve(false);
    const profile=owner.online ? Promise.resolve().then(()=>OF().limits()) : null;
    const job=Promise.all([profile,getJSON("/api/theater/gate?view=minor")]).then(([L,g])=>{
      if(!current(owner) || typeof g?.minor!=="boolean") return false;
      if(owner.online && (typeof L?.caps?.minor!=="boolean" ||
          !Number.isSafeInteger(L.caps.day_rc) || L.caps.day_rc<0 ||
          (L.caps.minor && (!Number.isFinite(L.minor?.single) || !Number.isFinite(L.minor?.month))))) return false;
      LIM=owner.online ? {caps:L.caps,used:L.used||{},minor:L.minor} : null;
      localMinor=g.minor;
      limAt=Date.now();
      return true;
    }).catch(()=>false).then(ok=>{
      if(limP===job) {limP=null;known=ok;if(!ok)limAt=0;}
      return ok;
    });
    job.scope=owner;
    limP=job;
    return job;
  }
  const minorOn = () => localMinor || !!(signedIn() && LIM && LIM.caps && LIM.caps.minor);
  /** 這次花 total 模擬元行不行；不行回傳原因（給卡片顯示） */
  function capBlock(total, surprise, stored) {
    D = load();
    if (stored===undefined) {
      try { stored=window.YWVecMemApp?.db?.getSetting?.("shop:spent",null); }
      catch { return "無法核對消費紀錄，請先查看生活帳本"; }
    }
    // Keep legacy per-device totals as a lower bound. The transactional
    // counter may already include a purchase whose response went missing.
    for (const [k,period] of [["d","day"],["m","month"]]) {
      const floor=stored?.[period]===D.spent[period]?stored[k]:0;
      const used=D.spent[k];
      if (![floor,used].every(n=>Number.isSafeInteger(n) && n>=0))
        return "無法核對消費紀錄，請先查看生活帳本";
      D.spent[k]=Math.max(used,floor);
    }
    if (surprise && minorOn()) return "未成年保護開著：TA 不會主動動用你的模擬餘額";
    if (minorOn()) {
      const M = (LIM && LIM.minor) || { single: 50, month: 200 };
      if (total > M.single * RATE) return "未成年保護：一次最多 " + nf(M.single * RATE) + " 模擬元";
      if (D.spent.m + total > M.month * RATE) return "未成年保護：這個月代購最多 " + nf(M.month * RATE) + " 模擬元（已經 " + nf(D.spent.m) + "）";
    }
    const cap = signedIn() && LIM && LIM.caps ? +LIM.caps.day_rc || 0 : 0;
    if (cap > 0) {
      if (!Number.isSafeInteger(LIM.used?.day_rc) || LIM.used.day_rc < 0) return "暫時無法核對今日用量，請稍後再試";
      const used = LIM.used.day_rc + D.spent.d;
      if (used + total > cap) return "超過你設定的每日消費上限（" + nf(cap) + "，今天已經 " + nf(used) + "）";
    }
    return "";
  }

  /* ---------- 角色名字與頭像、對話 ---------- */
  async function loadActor(o) {
    const path="/api/life/mall?view=assistant&who="+encodeURIComponent(o.by)+
      (o.room?"&room="+encodeURIComponent(o.room):"");
    const detail=await getJSON(path);
    if (!current(o) || detail?.actor?.id!==o.by) return false;
    o.actor={id:o.by,name:String(detail.actor.name||"TA"),avatar:safeImg(detail.actor.avatar)};
    o.direct=detail.conversationId;
    o.remember=detail.remember===true;
    return true;
  }

  /* ---------- 模擬元區間（給 TA 的，只說大概） ---------- */
  function band(b) {
    const v = +b || 0;
    if (v < 100) return "幾乎沒有了（不到 100）";
    const steps = [500, 1000, 2000, 5000, 10000, 30000];
    let lo = 100;
    for (const s of steps) { if (v < s) return "大約 " + nf(lo) + "～" + nf(s) + " 之間"; lo = s; }
    return "很充裕（3 萬以上）";
  }

  /* ---------- 給 AI 的說明（只有這位角色開著才加） ---------- */
  const dayWord = (t) => { const d = new Date(t), td = ymd(new Date()), y = new Date(); y.setDate(y.getDate() - 1); return ymd(d) === td ? "今天" : ymd(d) === ymd(y) ? "昨天" : (d.getMonth() + 1) + "/" + d.getDate(); };
  function recentLine(id,room) {
    const since = Date.now() - 2 * 864e5;
    const L = load().log.filter((x) => x?.by === id && x.room === room && x.t >= since).slice(-3);
    if (!L.length) return "";
    const s = L.map((x) => {
      const it = String(x.item||"").replace(/[\r\n\[\]]/g," ").slice(0,60) + (x.qty > 1 ? " ×" + x.qty : "");
      if (x.r === "bought") return dayWord(x.t) + (x.to === "ta" ? "他用生活錢包的模擬餘額買了 " + it + " 送你" : "你幫他買了 " + it + "（他確認了）");
      if (x.r === "missing") return dayWord(x.t) + "你想幫他買「" + x.item + "」，但商城沒有，沒買成";
      if (x.r === "failed") return dayWord(x.t) + "幫他買 " + it + " 沒買成（" + (x.why || "扣款失敗") + "）";
      return dayWord(x.t) + "你提了 " + it + "，他說不用";
    });
    return "最近的代購：" + s.join("；") + "。";
  }
  // Keep the public catalogue out of routine turns. Only inspect the
  // current room's visible, post-seal messages for a short follow-up.
  const shopping=/[買购購賣卖]|商城|商店|商場|商场|下[單单]|結帳|结账|挑(?:一|件|個|个|份|選|选)|想(?:要|穿|送)(?:一|個|个|件|雙|双|條|条|份|些)|[禮礼]物|送我|給我挑|帮我挑|幫我挑|[價价][格錢钱]|多少[錢钱]|[預预]算|[貨货]架|衣櫃|衣柜|代[訂订]|お店|プレゼント|ほしい|欲しい|選んで|사줘|사 줘|사고 싶|선물|쇼핑|주문|\b(?:buy|bought|buying|shopping|shop|purchase|order|gift|present for|how much|price|pick (?:out|me))\b/i;
  const occasion=/[紀纪]念日|生日|天冷|好冷|最近很累|birthday|anniversary|誕生日|생일/i;
  const continuation=/^(?:那|這|这|[換换]|再|其他|另一|有[沒没]|便宜|[貴贵]|還有|还有|不[喜夠够]|就[它這这]|好[呀啊吧的]?|第.|給|给|我要|可以|要|幾|几|[一二兩两三四五1-5]|another|that|what about|cheaper|yes|more|それ|別の|다른)/i;
  function note(character,query,opt) {
    const id = character && (character.id || character);
    if (retired || !id || opt?.isolated || !perm(id)) return "";
    const items=opt?.items || MALL?.items;
    if (!Array.isArray(items) || !items.length) return "";
    const text=String(query||"").trim();
    const related=t=>!!t && (shopping.test(t) || items.some(x=>x?.name && t.includes(x.name)));
    const direct=!opt || related(text) || (text.length<=96 && continuation.test(text) && related(opt.previous?.()));
    const maySuggest=!opt?.quiet && opt?.remember!==false && surprisePerm(id);
    if(!direct && !(maySuggest && occasion.test(text)))return "";
    if (maySuggest && occasion.test(text) && (!limAt || Date.now()-limAt>60000)) loadLimits();
    const left=maySuggest && known ? SURPRISE_MAX-askedToday(id) : 0;
    const suggest=left>0 && known && Date.now()-limAt<=60000 &&
      !minorOn() && !capBlock(1,true);
    if (!direct && !suggest) return "";
    const balance=opt?.balance ? opt.balance() : MALL?.balance;
    if(!Number.isFinite(balance))return "";
    const by=Object.create(null);
    for(const x of items){
      if(!x?.id || !x.name || !Number.isSafeInteger(x.price) || x.price<=0)continue;
      (by[x.category] ||= []).push(x.name+" "+x.price);
    }
    const list=Object.keys(by).map(k=>k+"："+by[k].join("、")).join("；");
    if (!list) return "";
    let t=" 【代購】餘溫商城只賣虛擬商品。生活錢包用模擬元，與 AI 虹幣和你用零錢送禮的 [[gift …]] 不同。" +
      "對方要你買時，從清單照抄品名，回覆最後最多加一個 [[代購 商品=米白針織外套 數量=1 給=我 備註=天冷了]]。" +
      "給=我 放進對方背包（衣服也進衣櫃），數量 1～"+QTY_MAX+"。給=TA 是對方出錢送你，限一件。" +
      "清單外、外送及現實商品請說明買不到，不加標記。須等對方確認才扣款，不要說已買、報精確餘額或解釋標記。" +
      "對方生活餘額"+band(balance)+"，別推買不起的。品名及單價："+list+"。";
    if(opt?.remember && opt.room && character?.data?.memoryPrefs?.longTerm!==false)
      t+=recentLine(id,opt.room);
    if(suggest)t+="有理由時偶爾可提議 [[代購 驚喜 商品=香氛蠟燭 給=我 備註=最近你睡不好]]，今天最多再 "+left+" 次。仍須對方確認，不要催促或糾纏。";
    return t;
  }

  /* ---------- 解析 [[代購 …]] ---------- */
  const MARK_RE = /\[\[\s*代購(?:\s+([^\]]*?))?\s*\]\]/g;
  const KEYS = { "商品": "item", "品名": "item", "東西": "item", "項目": "item", "數量": "qty", "個數": "qty", "給": "to", "送給": "to", "對象": "to", "備註": "note", "留言": "note", "類型": "type" };
  function parseBody(body) {
    const out = {}, re = /(商品|品名|東西|項目|數量|個數|送給|給|對象|備註|留言|類型)\s*[=＝:：]\s*/g, hits = [];
    let m;
    while ((m = re.exec(body))) hits.push({ k: KEYS[m[1]], at: m.index, end: re.lastIndex });
    hits.forEach((h, i) => { const v = body.slice(h.end, i + 1 < hits.length ? hits[i + 1].at : body.length).trim().replace(/^["「『]|["」』]$/g, ""); if (v && !out[h.k]) out[h.k] = v; });
    out.head = hits.length ? body.slice(0, hits[0].at) : body;
    return out;
  }
  const CN = { 一: 1, 兩: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
  function parseQty(s) {
    const t = String(s || "").trim();
    let v = parseInt(t.replace(/[^\d]/g, ""), 10);
    if (!isFinite(v)) v = CN[t.charAt(0)] || 1;
    return Math.max(1, Math.min(QTY_MAX, v));
  }
  /** 給誰：我／你／對方 → 使用者；TA／自己／角色名 → 角色 */
  const toWho = (s, name) => { const t = String(s || "").trim(); return t && (/^(ta|TA|他|她|祂|自己|角色)$/.test(t) || (name && t === name)) ? "ta" : "me"; };
  function parseMarks(text) {
    const out = [];
    String(text || "").replace(MARK_RE, (raw, body) => {
      const o = parseBody(body || "");
      out.push({ raw, item: String(o.item || "").slice(0, 40).trim(), qty: parseQty(o.qty), toRaw: o.to || "", note: String(o.note || "").slice(0, 60), surprise: /驚喜|惊喜|surprise/i.test((o.head || "") + " " + (o.type || "")) });
      return raw;
    });
    return out;
  }
  const strip = (t) => String(t || "").replace(MARK_RE, "").replace(/[ \t]+\n/g, "\n").trim();

  /* ---------- 比對商城商品 ---------- */
  const norm = (s) => String(s || "").replace(/[\s「」『』"'“”（）()【】\[\]、，,。.!！?？~～]/g, "").replace(/^(一|兩|二|三|幾)?(杯|件|個|條|雙|組|盒|束|瓶|包|台|臺|支|本|把|頂|副|只|隻|份)/, "").toLowerCase();
  function grams(s) { const a = Array.from(s), g = new Set(); for (let i = 0; i < a.length - 1; i++) g.add(a[i] + a[i + 1]); if (a.length === 1) g.add(a[0]); return g; }
  function dice(a, b) { const A = grams(a), B = grams(b); if (!A.size || !B.size) return 0; let n = 0; A.forEach((x) => { if (B.has(x)) n++; }); return 2 * n / (A.size + B.size); }
  const CAT_WORDS = { "服飾": /衣|褲|裙|鞋|襪|帽|圍巾|包|手鍊|項鍊|戒|錶|睡衣|拖鞋|穿/, "家具": /家具|椅|燈|書架|地毯|沙發|相框|盆栽|掛畫|擺設|佈置|布置/, "禮物": /禮物|花|巧克力|蠟燭|卡片|筆|詩集|手帳|拼圖|音樂盒|杯|傘|茶/, "寵物用品": /寵物|貓|狗|魚|逗貓|飼料|罐頭/, "電子": /電子|耳機|音箱|閱讀器|電源|充電|鬧鐘|加濕|鍵盤|遊戲機|手環|補光/ };
  function score(q, it) {
    const n = norm(it.name);
    if (!q) return 0;
    if (q === n) return 100;
    if (q.length >= 2 && n.indexOf(q) >= 0) return 70 + Math.round(q.length / n.length * 20);
    if (n.length >= 2 && q.indexOf(n) >= 0) return 75;
    const d = dice(q, n);
    return d >= 0.3 ? Math.round(d * 60) : 0;
  }
  /** → { best, alts: [其他相近或同類的] } */
  function match(raw, mall) {
    const q = norm(raw), items = (mall && mall.items) || [];
    const ranked = items.map((it) => ({ it, s: score(q, it) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s || a.it.price - b.it.price);
    const best = ranked.length && ranked[0].s >= 30 ? ranked[0].it : null;
    let cat = best ? best.category : "";
    if (!cat) for (const k in CAT_WORDS) if (CAT_WORDS[k].test(String(raw || ""))) { cat = k; break; }
    const seen = new Set(best ? [best.id] : []), alts = [];
    ranked.forEach((x) => { if (!seen.has(x.it.id)) { seen.add(x.it.id); alts.push(x.it); } });
    if (cat) items.filter((it) => it.category === cat).sort((a, b) => a.price - b.price).forEach((it) => { if (!seen.has(it.id)) { seen.add(it.id); alts.push(it); } });
    return { best, alts: alts.slice(0, 8), cat };
  }


  /* ---------- 畫面：確認卡（排在外殼最上層，一次一張） ---------- */
  let root = null, stage = null;
  function geom() {
    const W = window.innerWidth || 390, H = window.innerHeight || 844;
    if (W < 600) return { x: 0, y: 0, w: W, h: H, s: W / 390, r: 0 };
    const m = Math.round(Math.min(22, Math.max(10, H * 0.022))), h = H - m * 2, w = Math.min(W - m * 2, h * 390 / 844);
    return { x: (W - w) / 2, y: m, w, h, s: w / 390, r: Math.round(30 * w / 390) };
  }
  function place() {
    if (!root) return;
    const g = geom();
    Object.assign(root.style, { left: g.x + "px", top: g.y + "px", width: g.w + "px", height: g.h + "px", borderRadius: g.r + "px" });
    Object.assign(stage.style, { width: "390px", height: (g.h / g.s) + "px", transform: "scale(" + g.s + ")" });
  }
  function themeSync() {
    if (!root) return;
    let t = "abyss";
    try { t = (OS() && OS().dreamTheme) || "abyss"; } catch { t = "abyss"; }
    root.setAttribute("data-t", t);
  }
  function build() {
    if (root || !document.body) return;
    const st = document.createElement("style");
    st.id = "ywd-css"; st.textContent = CSS; document.head.appendChild(st);
    root = document.createElement("div"); root.id = "ywd-root";
    stage = document.createElement("div"); stage.className = "ywd-stage";
    root.appendChild(stage); document.body.appendChild(root);
    themeSync(); place();
    window.addEventListener("resize", place);
    window.addEventListener("storage", (e) => { if (e.key === "warmth.intro.settings") themeSync(); });
  }
  const av = (c) => c.avatar ? `<span class="ywd-av"><img alt="" src="${esc(c.avatar)}"></span>` : `<span class="ywd-av" aria-hidden="true">${esc(Array.from(c.name || "T").slice(-1)[0])}</span>`;
  const IC = {
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>',
    bag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8L5 8zM9 8V6.5a3 3 0 0 1 6 0V8"/></svg>',
  };
  const Q = [];
  let cur = null;
  function show(o) { Q.push(o); if (!cur) next(); }
  async function next() {
    const o=cur=Q.shift()||null;
    if (!o) return;
    if (!permitted(o)) return next();
    const [found,mall,checked]=await Promise.all([loadActor(o),loadMall(true),loadLimits(true)]);
    if (o!==cur || retired) return;
    if (!permitted(o)) return next();
    if (o.req.surprise && (!found || !mall || !checked || !canRecord(o) || capBlock(1,true))) return next();
    if (!found || !mall) {
      toast("無法核對角色或商品，這次沒有扣款。");
      return next();
    }
    paint(o);
  }
  function retiredCard(o) {
    if (o!==cur) return;
    o.cancel?.();
    if (o===cur) {cur=null;next();}
  }
  function retire() {
    retired=true;
    Q.length=0;
    if(cur)retiredCard(cur);
    root?.remove();
    MALL=LIM=null;
    known=false;
    mallAt=limAt=0;
    listeners.clear();
  }
  for(const type of ["yw:owner-leaving","yw:writer-paused","yowen:logout","yw:guest-changed"])
    document.addEventListener(type,retire,{once:true});
  function changed() {
    if(cur && !permitted(cur)) retiredCard(cur);
  }
  listeners.add(changed);

  function paint(o) {
    build(); themeSync();
    const c = o.actor, el = document.createElement("div"), r = o.req;
    const toTa = toWho(r.toRaw, c.name) === "ta";
    const M = match(r.item, MALL);
    let item = M.best, qty = toTa ? 1 : r.qty, mode = MALL ? (item ? "ask" : "missing") : "nomall", done = null, t0 = 0, busy = false, closed=false, warn="";
    el.className = "ywd-card"; el.setAttribute("role", "alertdialog");
    el.setAttribute("aria-label", c.name + (r.surprise ? " 想買個驚喜送你" : " 想幫你買東西"));
    stage.appendChild(el);
    if (!item && canRecord(o)) addLog({ room:o.direct, by: o.by, item: r.item || "（沒寫商品）", qty: r.qty, to: toTa ? "ta" : "me", r: "missing", surprise: r.surprise });

    const head = (small) => `<div class="ywd-in">${av(c)}<div class="ywd-tx"><small>${esc(small)}</small>`;
    const body = () => {
      clearTimeout(t0);
      const bal = MALL ? MALL.balance : 0;
      if (mode==="pending") {
        el.innerHTML='<div class="ywd-in"><div class="ywd-tx" role="status"><b>核對生活帳本</b><p>'+
          (busy?"正在查詢原本的收據…":"暫時無法確認交易結果。請先查收據和背包，不要重複購買。")+
          '</p></div></div><div class="ywd-act"><button type="button" class="ywd-b ghost" data-k="close">關閉</button>'+
          '<button type="button" class="ywd-b p" data-k="verify"'+(busy?" disabled":"")+'>再查收據</button></div>';
        return;
      }
      if (busy) {
        el.innerHTML='<div class="ywd-in"><div class="ywd-tx" role="status"><b>'+esc(item.name)+'</b><p>'+
          (o.writing?"正在儲存生活帳本…":"正在核對消費限制…")+'</p></div></div>'+
          (o.writing?"":'<div class="ywd-act"><button type="button" class="ywd-b ghost" data-k="cancel">取消</button></div>');
        return;
      }
      if (mode === "done") {
        el.innerHTML = `<div class="ywd-in">${av(c)}<div class="ywd-tx"><b>${esc(done.ok ? "買好了" : "沒有買成")}</b><p>${esc(done.text)}</p></div><span class="ywd-st ${done.ok ? "ok" : "bad"}">${done.ok ? IC.check : IC.x}</span></div>` +
          `<div class="ywd-act"><button type="button" class="ywd-b" data-k="close">知道了</button></div>`;
        t0 = setTimeout(close, 7000);
        return;
      }
      if (mode === "nomall") {
        el.innerHTML = head(c.name + " 想幫你買「" + (r.item || "東西") + "」") + `<b>商城現在打不開</b><p>讀不到餘溫商城，沒有扣任何模擬元。等一下再請 TA 幫忙，或自己到商城買。</p></div></div>` +
          `<div class="ywd-act"><button type="button" class="ywd-b" data-k="close">知道了</button></div>`;
        return;
      }
      if (mode === "missing") {
        const cats = (MALL.categories || []).join("、");
        el.innerHTML = head(c.name + (r.surprise ? " 想買個驚喜送你" : " 想幫你買")) + `<b>商城裡找不到「${esc(r.item || "這個東西")}」</b>` +
          `<p>沒有扣任何模擬元。餘溫商城只賣虛擬商品${cats ? "（" + esc(cats) + "）" : ""}。${M.alts.length ? "要不要看看類似的？" : ""}</p></div></div>` +
          `<div class="ywd-act"><button type="button" class="ywd-b ghost" data-k="no">知道了</button>${M.alts.length ? '<button type="button" class="ywd-b p" data-k="pick">看看類似的</button>' : ""}</div>`;
        return;
      }
      if (mode === "pick") {
        const list = M.alts.concat(M.best && !M.alts.some((x) => x.id === M.best.id) ? [M.best] : []).filter((x) => !item || x.id !== item.id).slice(0, 6);
        el.innerHTML = head("換一個") + `<b>商城裡相近的${M.cat ? "（" + esc(M.cat) + "）" : ""}</b></div></div>` +
          (list.length ? `<div class="ywd-list" role="listbox" aria-label="換一個商品">` + list.map((x) => `<button type="button" role="option" class="ywd-opt" data-id="${esc(x.id)}"${x.price * qty > bal ? ' data-poor="1"' : ""}><span><b>${esc(x.name)}</b><small>${esc(x.desc || x.category)}</small></span><em>${nf(x.price)}</em></button>`).join("") + `</div>`
            : `<p class="ywd-err">商城裡沒有別的相近商品了。</p>`) +
          `<div class="ywd-act"><button type="button" class="ywd-b ghost" data-k="${item ? "back" : "no"}">${item ? "返回" : "不用"}</button></div>`;
        return;
      }
      // ask
      const total = item.price * qty, after = bal - total;
      const block = total > bal ? "生活餘額不足：還差 " + nf(total - bal) : capBlock(total, r.surprise);
      const dest = toTa ? "送給 " + c.name : item.category === "服飾" ? "給你（放進背包，也收進衣櫃）" : "給你（放進背包）";
      el.innerHTML = head(r.surprise ? c.name + " 想買個驚喜送你" : toTa ? c.name + " 想要這個（你出模擬元送 TA）" : c.name + " 想幫你買") +
        `<b>${esc(item.name)}${qty > 1 ? ` <span class="ywd-q">×${qty}</span>` : ""}</b><p>${esc(item.category + (item.desc ? " · " + item.desc : ""))}</p></div></div>` +
        (r.note ? `<p class="ywd-note">「${esc(r.note)}」</p>` : "") +
        `<dl class="ywd-rows">` +
        `<div><dt>價格</dt><dd><span class="ywd-amt">−${nf(total)}</span> 模擬元${qty > 1 ? `<small>（${nf(item.price)} × ${qty}）</small>` : ""}</dd></div>` +
        (toTa ? "" : `<div><dt>數量</dt><dd><span class="ywd-step"><button type="button" data-k="minus" aria-label="少一個"${qty <= 1 ? " disabled" : ""}>−</button><output aria-live="polite">${qty}</output><button type="button" data-k="plus" aria-label="多一個"${qty >= QTY_MAX ? " disabled" : ""}>＋</button></span></dd></div>`) +
        `<div><dt>給誰</dt><dd>${esc(dest)}</dd></div>` +
        `<div><dt>生活錢包（模擬）</dt><dd>${nf(bal)} 模擬元${block ? "" : ` → 買完剩 ${nf(after)}`}</dd></div>` +
        `</dl>` +
        (warn ? '<p class="ywd-err" role="alert">'+esc(warn)+'</p>' : "") +
        (block ? `<p class="ywd-err" role="alert">${esc(block)}，這次買不了，沒有扣錢。</p>` : "") +
        `<div class="ywd-act"><button type="button" class="ywd-b ghost" data-k="no">不用</button><button type="button" class="ywd-b ghost" data-k="pick">換一個</button>` +
        `<button type="button" class="ywd-b p" data-k="yes"${block || busy ? " disabled" : ""}>${busy ? "購買中…" : IC.bag + "買"}</button></div>`;
      if (!busy) t0=setTimeout(() => { const y = el.querySelector('[data-k="yes"]:not([disabled])') || el.querySelector('[data-k="no"]'); if (y) try { y.focus({ preventScroll: true }); } catch { /* 略過 */ } }, 60);
    };
    const active=()=>{
      if(closed || o!==cur || !el.isConnected) return false;
      if(current(o)) return true;
      retiredCard(o);
      return false;
    };
    const close = () => {
      if(closed || o.writing) return;
      closed=true;
      clearTimeout(t0);
      el.classList.remove("on");
      el.inert=true;
      setTimeout(()=>{el.remove();if(cur===o)next();},reduced()?0:240);
    };
    o.cancel=()=>{closed=true;clearTimeout(t0);el.remove();};
    const finish=(data,rechecked=false)=>{
      if(!active()) return;
      const sale=o.order;
      if(!sameOrder(sale,data?.assisted) || !Number.isFinite(data?.balance)) {
        mode="pending";
        busy=false;
        body();
        return;
      }
      const got=sale.quantity, spent=got*sale.unit;
      const it=item.name+(got>1?" ×"+got:"");
      const again=data.again===true;
      busy=false;
      if(MALL) MALL.balance=data.balance;
      D=load();
      const seen=D.log.some(x=>x?.opId===o.key);
      if(!again && !seen) {
        try {
          const totals=o.db.getSetting("shop:spent",null);
          if(totals?.day===D.spent.day) D.spent.d=totals.d;
          if(totals?.month===D.spent.month) D.spent.m=totals.m;
        } catch { /* The next approval requires the database counter. */ }
        if(canRecord(o)) D.log.push({t:Date.now(),opId:o.key,room:o.direct,by:o.by,item:item.name,qty:got,to:toTa?"ta":"me",
          r:"bought",price:spent,surprise:r.surprise});
        D.log=D.log.slice(-20);
        save();
        if(!active()) return;
        const sys=c.name+" 幫你買了 "+it+(toTa?"（送給 "+c.name+"，−":"（−")+nf(spent)+" 模擬元）";
        const mem=toTa?"對方讓我代購了 "+it+" 送給我自己":(r.surprise?"我挑了 "+it+" 想送對方，對方答應買了":"幫對方買了 "+it);
        if(o.direct)window.fetch("/api/conversations/"+encodeURIComponent(o.direct)+"/action",{
          method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({type:"daigou",system:sys,mem:canRecord(o)?mem:"",agent:o.by})
        }).catch(()=>null);
        try {window.dispatchEvent(new CustomEvent("yw-daigou",{detail:{by:o.by,item:item.id,qty:got,spent}}));} catch {}
      }
      done={ok:true,text:(again||seen?"已核對舊收據，未再次扣款。":rechecked?"已核對收據。":"")+
        it+" · −"+nf(spent)+" 模擬元 · 生活餘額 "+nf(data.balance)+(toTa?" · 已送給 "+c.name:
          item.category==="服飾"?" · 已放進背包和衣櫃":" · 已放進背包")};
      mode="done";
      body();
    };
    // Receipt recovery is read-only. Never repeat a write or assume a lost
    // response means the simulated balance is unchanged.
    const verify=async()=>{
      if(!active() || !o.order) return;
      busy=true;
      mode="pending";
      body();
      const data=await getJSON("/api/life/mall?view=agent-receipt&op="+encodeURIComponent(o.key));
      if(!active()) return;
      finish(data,true);
    };
    const buy = async () => {
      if (busy || !item || mode!=="ask" || !active()) return;
      if (!permitted(o)) {close();return;}
      // Claim the card synchronously, before refreshing either limit.
      busy=true;
      warn="";
      const sale={opId:o.key,itemId:item.id,to:toTa?o.by:"me",agent:o.by,unit:item.price,quantity:qty};
      body();
      const checked=await loadLimits(true);
      if(!active()) return;
      if(!permitted(o)) {close();return;}
      const total=sale.unit*sale.quantity;
      if (!checked || total>(MALL?.balance||0) || capBlock(total,r.surprise)) {
        if (!checked) warn="無法核對消費限制，尚未送出。請稍後再試。";
        busy=false;
        body();
        return;
      }
      o.order=sale;
      o.writing=true;
      body();
      let data, status=0;
      try {
        const res=await window.fetch("/api/life/mall/buy",{
          method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({itemId:sale.itemId,to:sale.to,opId:sale.opId,note:r.note||"",
            assisted:{agent:sale.agent,unit:sale.unit,quantity:sale.quantity}})
        });
        status=res.status;
        data=await res.json();
      } catch { /* Check the stored receipt below. */ }
      finally { o.writing=false; }
      if(!active()) return;
      if(status===200 && sameOrder(data?.assisted,sale) && Number.isFinite(data?.balance)) return finish(data);
      if([400,403,409].includes(status) && data?.error) {
        busy=false;
        done={ok:false,text:data.error};
        mode="done";
        body();
        return;
      }
      return verify();
    };
    el.addEventListener("click", (e) => {
      if (!active() || !el.contains(e.target)) return;
      if (e.target.closest('[data-k="cancel"],[data-k="close"]')) {close();return;}
      if (busy) return;
      if (mode==="pending" && e.target.closest('[data-k="verify"]')) {verify();return;}
      const opt = e.target.closest("[data-id]");
      if (opt) { const it = MALL.items.find((x) => x.id === opt.getAttribute("data-id")); if (it) { item = it; mode = "ask"; body(); } return; }
      const b = e.target.closest("[data-k]");
      if (!b || b.disabled) return;
      const k = b.getAttribute("data-k");
      if (k === "yes") buy();
      else if (k === "no") { if (item && mode !== "missing" && canRecord(o)) addLog({ room:o.direct, by: o.by, item: item.name, qty, to: toTa ? "ta" : "me", r: "declined", surprise: r.surprise }); close(); }
      else if (k === "pick") { mode = "pick"; body(); }
      else if (k === "back") { mode = "ask"; body(); }
      else if (k === "minus") { qty = Math.max(1, qty - 1); body(); }
      else if (k === "plus") { qty = Math.min(QTY_MAX, qty + 1); body(); }
    });
    el.addEventListener("keydown", (e) => { if (e.key === "Escape" && !o.writing) { if (mode === "pick" && item) { mode = "ask"; body(); } else close(); } });
    body();
    requestAnimationFrame(() => requestAnimationFrame(() => active() && el.classList.add("on")));
  }

  /* ---------- 收到 TA 的訊息 ---------- */
  const seen = new Set();
  function handleMessage(m) {
    if (retired || !m || !m.sender || m.sender === "user" || m.sender === "system") return false;
    if (!/^(text|voice)$/.test(String(m.kind || "text"))) return false;
    const txt = String((m.meta && m.meta.transcript) || "") + " " + String(m.content || "");
    if (txt.indexOf("代購") < 0) return false;
    if (m.id) { if (seen.has(m.id)) return false; if (seen.size > 400) seen.clear(); seen.add(m.id); }
    if (!perm(m.sender)) return false;
    const calls = parseMarks(txt);
    if (!calls.length) return false;
    const req = calls[0];   // 一則回覆最多一個
    if (req.surprise) {
      // 驚喜代購：每位角色可以關、每天最多問幾次、未成年保護開著就不問
      if (!surprisePerm(m.sender) || askedToday(m.sender) >= SURPRISE_MAX || minorOn()) return false;
      D = load(); D.asked.n[String(m.sender)] = (+D.asked.n[String(m.sender)] || 0) + 1; save();
    }
    const scope=context();
    if(!current(scope)) return false;
    show({ ...scope, by:m.sender, key:operation(m.id), room:m.conversationId, req });
    return true;
  }
  /** 測試用：假裝某位角色傳了這句話 */
  function simulate(by, text) { return handleMessage({ id: "sim_" + Date.now() + Math.random(), sender: by, kind: "text", content: text || "幫你挑好了，你確認一下。[[代購 商品=米白針織外套 數量=1 給=我 備註=天冷了]]", createdAt: Date.now() }); }

  let started = false;
  function start() {
    const O = OS();
    if (started || retired) return;
    if (!O || !O.subscribe || !document.body) { setTimeout(start, 400); return; }
    started = true;
    O.subscribe((ev) => {
      if (!ev || ev.type !== "message" || !ev.message) return;
      const m = ev.message;
      if (m.createdAt && Date.now() - Number(m.createdAt) > 120000) return;   // 舊訊息不重跑
      handleMessage(m);
    });
    // Fetch fresh limits and catalogue only when a card is needed.
  }

  const CSS = `
#ywd-root{--panel:#111D45;--ink:#EAF1FF;--sub:#A9B8DC;--acc:#8FB8FF;--acc-ink:#07102B;--line:rgba(190,215,255,.2);--soft:rgba(255,255,255,.06);--well:rgba(0,0,0,.22);--ok:#7FE3BD;--bad:#FF8EA2;
  position:fixed;z-index:10036;overflow:hidden;pointer-events:none;color:var(--ink);font:500 14px/1.5 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif;-webkit-font-smoothing:antialiased}
#ywd-root[data-t="vapor"]{--panel:#2D2048;--ink:#FFF4FA;--sub:#DAC5E3;--acc:#F0B8DA;--acc-ink:#2A1236;--line:rgba(249,222,235,.22)}
#ywd-root[data-t="christmas"]{--panel:#16271F;--ink:#FCF8F0;--sub:#D2CAB3;--acc:#D6BE8C;--acc-ink:#211A0C;--line:rgba(245,232,205,.2)}
#ywd-root[data-t="valentine"]{--panel:#3A201C;--ink:#FFFAF4;--sub:#E3CAC4;--acc:#E9C8C5;--acc-ink:#3A1420;--line:rgba(246,232,226,.22)}
#ywd-root[data-t="gothic"]{--panel:#26111B;--ink:#F6F0EC;--sub:#D0BFBC;--acc:#DDBC7E;--acc-ink:#260B13;--line:rgba(231,223,218,.2)}
#ywd-root[data-t="amethyst"]{--panel:#1C1530;--ink:#F3EEFF;--sub:#C9BDE8;--acc:#C3A8FF;--acc-ink:#1C1430;--line:rgba(214,196,255,.2)}
.ywd-stage{position:absolute;left:0;top:0;transform-origin:0 0}
.ywd-stage>*{pointer-events:auto}
:where(#ywd-root) :where(button){font:inherit;color:inherit;border:0;margin:0;padding:0;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
#ywd-root button:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
#ywd-root svg{display:block;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.ywd-card{position:absolute;left:12px;right:12px;top:calc(env(safe-area-inset-top,0px) + 62px);padding:14px;border-radius:22px;background:var(--panel);
  box-shadow:0 18px 40px -16px rgba(0,0,0,.8),inset 0 0 0 1px var(--line);opacity:0;transform:translateY(-14px);transition:opacity .2s ease-out,transform .22s ease-out}
.ywd-card.on{opacity:1;transform:none}
.ywd-in{display:flex;align-items:center;gap:12px}
.ywd-av{flex:none;width:44px;height:44px;border-radius:50%;overflow:hidden;display:grid;place-items:center;font-size:18px;font-weight:800;color:var(--acc-ink);background:var(--acc);box-shadow:0 0 0 1.5px var(--line)}
.ywd-av img{width:100%;height:100%;object-fit:cover;display:block}
.ywd-tx{flex:1;min-width:0}
.ywd-tx small{display:block;font-size:12px;font-weight:700;color:var(--sub)}
.ywd-tx b{display:block;font-size:15.5px;font-weight:800;line-height:1.4;overflow-wrap:anywhere}
.ywd-tx p{margin:2px 0 0;font-size:12.5px;line-height:1.55;color:var(--sub);overflow-wrap:anywhere}
.ywd-q{font-size:13px;font-weight:700;color:var(--sub)}
.ywd-note{margin:10px 0 0;padding:8px 12px;border-radius:14px;background:var(--soft);font-size:13px;line-height:1.55;overflow-wrap:anywhere}
.ywd-rows{margin:10px 0 0;display:grid;gap:2px}
.ywd-rows>div{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:30px;padding:0 2px;border-bottom:1px solid var(--line)}
.ywd-rows>div:last-child{border-bottom:0}
.ywd-rows dt{font-size:12.5px;color:var(--sub);flex:none}
.ywd-rows dd{margin:0;font-size:13.5px;font-weight:700;text-align:right;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.ywd-rows dd small{font-weight:500;color:var(--sub);margin-left:4px}
.ywd-amt{font-size:15px}
.ywd-step{display:inline-flex;align-items:center;gap:2px;padding:2px;border-radius:999px;background:var(--well);box-shadow:inset 0 0 0 1px var(--line)}
.ywd-step button{width:28px;height:26px;border-radius:999px;font-size:15px;font-weight:800}
.ywd-step button[disabled]{opacity:.35;cursor:default}
.ywd-step output{min-width:22px;text-align:center}
.ywd-err{margin:10px 0 0;font-size:12.5px;line-height:1.5;color:var(--bad)}
.ywd-list{margin-top:10px;display:grid;gap:6px;max-height:300px;overflow:auto}
.ywd-opt{display:flex;align-items:center;gap:10px;width:100%;min-height:48px;padding:6px 12px;border-radius:14px;background:var(--soft);box-shadow:inset 0 0 0 1px var(--line);text-align:left}
.ywd-opt span{flex:1;min-width:0}
.ywd-opt b{display:block;font-size:14px;font-weight:700}
.ywd-opt small{display:block;font-size:11.5px;color:var(--sub);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ywd-opt em{font-style:normal;font-weight:800;font-variant-numeric:tabular-nums}
.ywd-opt[data-poor] em{color:var(--bad)}
.ywd-opt:active{transform:scale(.98)}
.ywd-st{width:34px;height:34px;flex:none;border-radius:50%;display:grid;place-items:center}
.ywd-st svg{width:18px;height:18px;stroke-width:2.6}
.ywd-st.ok{background:rgba(127,227,189,.16);color:var(--ok);box-shadow:inset 0 0 0 1px rgba(127,227,189,.4)}
.ywd-st.bad{background:rgba(255,142,162,.14);color:var(--bad);box-shadow:inset 0 0 0 1px rgba(255,142,162,.4)}
.ywd-act{display:flex;gap:8px;margin-top:12px}
.ywd-b{flex:1;min-height:42px;border-radius:999px;font-size:14px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;gap:6px;background:var(--soft);box-shadow:inset 0 0 0 1px var(--line);transition:transform .12s ease-out}
.ywd-b svg{width:16px;height:16px}
.ywd-b:active{transform:scale(.97)}
.ywd-b.p{color:var(--acc-ink);background:var(--acc);box-shadow:none}
.ywd-b.ghost{background:var(--soft)}
.ywd-b[disabled]{opacity:.45;cursor:default}
@media (prefers-reduced-motion: reduce){.ywd-card{transition:none}}
`;

  window.YWShopAgent = {
    approving, note, perm, setPerm, surprisePerm, setSurprise, askedToday, countAsk, SURPRISE_MAX,
    onChange: (f) => { listeners.add(f); return () => listeners.delete(f); },
    parse: parseMarks, strip, match: (q) => match(q, MALL), handleMessage, simulate, refresh: () => Promise.all([loadMall(true), loadLimits(true)]),
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(start, 0), { once: true });
  else setTimeout(start, 0);
})();
