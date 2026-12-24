/* 靈動島造型（外殼用；樣子在 os/island-skins/<id>.css，變數的預設值與共用規則在 os/island.css）
   挑哪一款：
   - 使用者選了「經典黑」或固定某一款 → 就用那個。
   - 沒選（預設）＝跟著主題：正在看聊天時用目前聊天主題的那一款；其他畫面用開場主題的那一款；
     「手機跟著開場主題」關掉時用經典黑，音樂的強調色跟著目前的配色。
   只下載正在用的那一款；選造型的面板打開、卡片捲到看得見才載其餘的。載不到就維持現在的樣子，晚一點再試。
   儲存：localStorage「warmth.island.skin」（YWPreferences.island；yw-idn.js 的 chatlook 群組，跟著身分走）。
   名字跟聊天排版登記表（os/chat-styles.js）一樣；外殼不載那支大檔，所以這裡另外列，tools/check/island-skins.test.mjs 會核對兩邊一致。 */
(() => {
  "use strict";
  if (window.WarmthIslandSkins) return;
  const html = document.documentElement;
  const BASE = new URL("island-skins/", document.currentScript?.src || new URL("os/island-skins.js", document.baseURI)).href;
  const CODES = ["zh-Hant", "zh-Hans", "ja", "ko", "en"];
  const CHAT = [
    ["warmth", ["餘溫", "余温", "余温", "여온", "Warmth"]],
    ["glass", ["清透", "清透", "クリア", "클리어", "Clear Glass"]],
    ["letter", ["紙間", "纸间", "便箋", "편지지", "Paper Letter"]],
    ["lace", ["蕾絲", "蕾丝", "レース", "레이스", "Lace"]],
    ["pixel", ["像素", "像素", "ピクセル", "픽셀", "Pixel"]],
    ["rain", ["雨霧", "雨雾", "雨の窓", "비 오는 창", "Rainy Window"]],
    ["mono", ["黑白", "黑白", "モノクロ", "흑백", "Monochrome"]],
    ["sprout", ["萌芽", "萌芽", "ふたば", "새싹", "Sprout"]],
    ["doodle", ["塗鴉", "涂鸦", "らくがき", "낙서", "Doodle"]],
    ["tears", ["淚滴", "泪滴", "なみだ", "눈물", "Teardrop"]],
    ["dialup", ["撥接年代", "拨号年代", "ダイヤルアップ", "모뎀 시절", "Dial-up"]],
    ["skywin", ["藍窗", "蓝窗", "あおい窓", "파란 창", "Blue Window"]],
    ["candywin", ["粉雲視窗", "粉云窗口", "ピンク雲の窓", "분홍 구름 창", "Pink Cloud"]],
    ["capsule", ["糖衣夢", "糖衣梦", "糖衣の夢", "사탕 꿈", "Sugar Dream"]],
    ["scrapdot", ["黑白剪貼・圓點", "黑白剪贴・圆点", "白黒スクラップ・水玉", "흑백 스크랩 · 물방울", "Scrapbook Dots"]],
    ["scrapbow", ["黑白剪貼・緞帶", "黑白剪贴・缎带", "白黒スクラップ・リボン", "흑백 스크랩 · 리본", "Scrapbook Bow"]],
    ["crystal", ["紫晶信箋", "紫晶信笺", "紫水晶の手紙", "자수정 편지", "Amethyst Letter"]],
    ["bluefly", ["藍蝶", "蓝蝶", "青い蝶", "푸른 나비", "Blue Butterfly"]],
    ["jadedesk", ["墨綠手稿", "墨绿手稿", "深緑の手稿", "초록 원고", "Green Manuscript"]],
    ["liquid", ["液態", "液态", "リキッド", "리퀴드", "Liquid"]],
    ["riso", ["藍印", "蓝印", "ブルー印刷", "블루 프린트", "Blue Riso"]],
    ["ribbon", ["緞帶", "缎带", "リボン", "리본", "Ribbon"]],
    ["tide", ["水影", "水影", "水かげ", "물그림자", "Water Light"]],
    ["syrup", ["滴糖・莓", "滴糖・莓", "とろりベリー", "딸기 시럽", "Berry Drip"]],
    ["syrupmint", ["滴糖・薄荷", "滴糖・薄荷", "とろりミント", "민트 시럽", "Mint Drip"]],
    ["onyx", ["黑糖", "黑糖", "黒飴", "흑사탕", "Black Candy"]],
    ["curtain", ["窗紗", "窗纱", "レースの窓", "창가 커튼", "Sheer Curtain"]],
    ["snow", ["雪站", "雪站", "雪の駅", "눈 내린 역", "Snow Station"]],
    ["street", ["夜街", "夜街", "夜の通り", "밤거리", "Night Street"]],
    ["grove", ["綠影", "绿影", "みどりの影", "초록 그림자", "Green Shade"]],
    ["chapel", ["聖堂", "圣堂", "聖堂", "예배당", "Chapel"]],
    ["custard", ["奶油", "奶油", "カスタード", "커스터드", "Custard"]],
    ["pocket", ["掌機", "掌机", "ポケット通信", "포켓 채팅", "Pocket Chat"]],
    ["soda", ["汽水", "汽水", "ソーダ", "소다", "Soda Pop"]],
    ["lime", ["LINE", "LINE", "LINE", "라인", "LINE"]],
    ["green", ["微信", "微信", "WeChat", "위챗", "WeChat"]],
    ["sky", ["QQ", "QQ", "QQ", "QQ", "QQ"]],
    ["plane", ["Telegram", "Telegram", "Telegram", "텔레그램", "Telegram"]],
    ["dusk", ["Instagram", "Instagram", "Instagram", "인스타그램", "Instagram"]],
    ["mint", ["WhatsApp", "WhatsApp", "WhatsApp", "왓츠앱", "WhatsApp"]],
    ["butter", ["KakaoTalk", "KakaoTalk", "KakaoTalk", "카카오톡", "KakaoTalk"]],
    ["night", ["Discord", "Discord", "Discord", "디스코드", "Discord"]],
    ["ink", ["X（推特）", "X（推特）", "X（Twitter）", "X(트위터)", "X (Twitter)"]],
  ];
  const DREAM = [
    ["abyss", ["深藍夢境", "深蓝梦境", "深藍の夢", "딥블루 드림", "Deep-blue Dream"]],
    ["vapor", ["蒸汽夢境", "蒸汽梦境", "ヴェイパーの夢", "베이퍼 드림", "Vapor Dream"]],
    ["christmas", ["冬日奇蹟之樹", "冬日奇迹之树", "冬の奇跡の木", "겨울 기적의 나무", "Winter Wonder Tree"]],
    ["valentine", ["巧克力情書", "巧克力情书", "チョコレートの手紙", "초콜릿 러브레터", "Chocolate Letter"]],
    ["gothic", ["薔薇夜宴", "蔷薇夜宴", "薔薇の夜会", "장미의 야회", "Rose Nocturne"]],
    ["amethyst", ["紫晶之心", "紫晶之心", "アメジストの心", "자수정의 마음", "Amethyst Heart"]],
  ];
  // tone：duo＝白天淺、夜裡深；dark＝日夜都深。hw：另有疊在真動態島上的深色精簡版（淺色的一定要有）
  const LIST = [
    ...CHAT.map(([id, n]) => Object.freeze({ id, n, group: "chat", tone: "duo", hw: true })),
    ...DREAM.map(([id, n]) => Object.freeze({ id, n, group: "dream", tone: "dark", hw: false })),
  ];
  const BY = new Map(LIST.map((s) => [s.id, s]));
  const CHAT_PAGES = ["Main", "GroupCall", "Group", "Messages"];   // 正在看聊天的畫面
  const T = {
    auto: ["跟著主題", "跟随主题", "テーマに合わせる", "테마에 맞춤", "Match theme"],
    classic: ["經典黑", "经典黑", "クラシック黒", "클래식 블랙", "Classic black"],
    fixed: ["固定一款", "固定一款", "固定する", "하나로 고정", "Pick one"],
    title: ["靈動島造型", "灵动岛造型", "アイランドの見た目", "아일랜드 스타일", "Island style"],
    nowAuto: ["聊天時跟著聊天主題，現在是「{n}」；其他畫面跟著開場主題，現在是「{m}」。", "聊天时跟着聊天主题，现在是「{n}」；其他画面跟着开场主题，现在是「{m}」。", "トーク中はトークのテーマで、いまは「{n}」。ほかの画面はオープニングのテーマで、いまは「{m}」。", "채팅 중에는 채팅 테마를 따라가요. 지금은 「{n}」. 다른 화면은 오프닝 테마를 따라가고, 지금은 「{m}」.", "Chats follow the chat theme, now {n}. Other screens follow the opening theme, now {m}."],
    nowClassic: ["每個畫面都是黑色膠囊。", "每个画面都是黑色胶囊。", "どの画面でも黒いカプセルです。", "모든 화면에서 검은 캡슐이에요.", "A black capsule on every screen."],
    nowFixed: ["每個畫面都用「{n}」。", "每个画面都用「{n}」。", "どの画面でも「{n}」です。", "모든 화면에서 「{n}」이에요.", "{n} on every screen."],
    demo: ["靈動島：{n}", "灵动岛：{n}", "アイランド：{n}", "아일랜드: {n}", "Island: {n}"],
    miss: ["這一款還沒載到，連上網路後會自動換。", "这一款还没载到，联网后会自动更换。", "まだ読み込めません。オンラインになると切り替わります。", "아직 불러오지 못했어요. 연결되면 자동으로 바뀌어요.", "Not downloaded yet. It switches once you are online."],
    full: ["沒存成功，手機的儲存空間可能滿了。", "没保存成功，手机的存储空间可能满了。", "保存できませんでした。空き容量を確認してください。", "저장하지 못했어요. 저장 공간을 확인해 주세요.", "Could not save. Storage may be full."],
    chat: ["聊天主題", "聊天主题", "トークのテーマ", "채팅 테마", "Chat themes"],
    dream: ["開場主題", "开场主题", "オープニングのテーマ", "오프닝 테마", "Opening themes"],
  };
  const code = () => { let v = ""; try { v = localStorage.getItem("warmth.lang") || ""; } catch { v = ""; } return Math.max(0, CODES.indexOf(v)); };
  const t = (k, n, m) => T[k][code()].replace("{n}", n || "").replace("{m}", m || "");
  const nameOf = (id) => (BY.has(id) ? BY.get(id).n[code()] : t("classic"));

  // ---------- 選擇 ----------
  const prefs = () => window.YWPreferences?.island;
  const norm = (v) => (v === "classic" || BY.has(v) ? v : "auto");   // 壞值、沒設都當「跟著主題」
  const get = () => norm(prefs()?.skin());
  /** 純函式：{ pref, page, chat, dream } → { id（空字串＝經典黑）, acc（強調色跟著配色）, from } */
  function resolve(c) {
    const pref = norm(c.pref);
    if (pref === "classic") return { id: "", acc: false, from: "classic" };
    if (pref !== "auto") return { id: pref, acc: false, from: "fixed" };
    if (CHAT_PAGES.includes(c.page)) return { id: BY.get(c.chat)?.group === "chat" ? c.chat : "warmth", acc: false, from: "chat" };
    if (c.dream) return { id: BY.get(c.dream)?.group === "dream" ? c.dream : "abyss", acc: false, from: "dream" };
    return { id: "", acc: true, from: "tone" };
  }
  function current(page) {
    const O = window.WarmthOS;
    return resolve({ pref: get(), page: page ?? (O ? O.current : ""), chat: window.YWPreferences?.chat.layout(), dream: html.classList.contains("wos-dskin") && O ? O.dreamTheme : "" });
  }

  /** 現在選的是哪一種（列表右邊那兩三個字）：跟著主題／經典黑／那一款的名字 */
  const label = () => { const p = get(); return p === "auto" || p === "classic" ? t(p) : nameOf(p); };

  // ---------- 載入（每個文件各記各的：介面工作室在自己的 iframe 裡也能畫小樣） ----------
  const docs = new WeakMap();
  const sheets = (doc) => { if (!docs.has(doc)) docs.set(doc, new Map()); return docs.get(doc); };
  const ready = (id, doc = document) => !id || sheets(doc).get(id) === true;
  function link(doc, href, after) {
    return new Promise((done) => {
      const l = doc.createElement("link");
      l.rel = "stylesheet"; l.href = href;
      l.onload = () => done(true);
      l.onerror = () => { l.remove(); done(false); };
      if (after) after.after(l); else (doc.head || doc.documentElement).appendChild(l);
    });
  }
  const baseSheet = (doc) => doc.querySelector('link[href*="island.css"]');
  function load(id, doc = document) {
    if (!BY.has(id)) return Promise.resolve(false);
    const S = sheets(doc);
    if (ready(id, doc)) return Promise.resolve(true);
    if (S.get(id)) return S.get(id);
    if (!baseSheet(doc) && !S.get("")) S.set("", link(doc, new URL("../island.css", BASE).href));
    const p = Promise.resolve(S.get("")).then(() => link(doc, BASE + id + ".css", baseSheet(doc))).then((ok) => { if (ok) S.set(id, true); else S.delete(id); return ok; });
    S.set(id, p);
    return p;
  }

  // ---------- 套到真的靈動島 ----------
  const root = () => document.getElementById("wos-island");
  const reduced = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches || localStorage.getItem("warmth.lowpower") === "1"; } catch { return false; } };
  const missed = new Map();   // 載不到的：過一會兒、換畫面或連上網路再試
  let queued = 0, idle = 0, old = null;
  const night = () => html.classList.contains("wk-night");   // 日夜寫在 .isk[data-night] 上，不直接看 html：這樣舊的樣子才能照原來的明暗淡出
  /** 換上某一款、換日夜（空字串＝經典黑）；樣式要先載好。舊的樣子留一份疊在上面淡出，不會閃 */
  function apply(id) {
    const r = root(), dark = night();
    if (!r || (id && !ready(id))) return false;
    const same = (r.dataset.skin || "") === id;
    if (same && r.hasAttribute("data-night") === dark) return true;
    const fade = (id || !same) && !r.hidden && !reduced() && !r.querySelector(".isl.gone");
    old?.remove(); old = null;
    if (fade) {
      const o = old = r.cloneNode(true);
      for (const a of ["id", "role", "aria-label"]) o.removeAttribute(a);
      o.classList.add("isk-old"); o.inert = true; o.setAttribute("aria-hidden", "true");
      o.querySelectorAll(".nudge,.press").forEach((el) => el.classList.remove("nudge", "press"));
      r.after(o);
      void o.offsetWidth;
      o.style.opacity = "0";
      setTimeout(() => { o.remove(); if (old === o) old = null; }, 340);
    }
    if (id) r.dataset.skin = id; else delete r.dataset.skin;
    r.toggleAttribute("data-night", dark);
    return true;
  }
  /** 重新看一次現在該是哪一款（os/island.js 每次重畫、換畫面時呼叫；沒變就什麼都不做） */
  function sync() {
    if (window.YWIdn?.isCurrent?.() === false) return;
    const I = window.WarmthIsland, O = window.WarmthOS, r = root();
    if (!r || !I || !I.enabled() || !O) return;
    const c = current();
    r.toggleAttribute("data-acc", c.acc);
    if (ready(c.id)) { apply(c.id); return; }
    apply(r.dataset.skin || "");   // 還沒載到的時候先留在現在這一款，日夜照跟
    if (sheets(document).get(c.id) || Date.now() - (missed.get(c.id) || 0) < 20000) return;
    const go = () => {
      idle = 0;
      const id = current().id;
      if (!id || ready(id)) { sync(); return; }
      load(id).then((ok) => { if (ok) { missed.delete(id); sync(); } else missed.set(id, Date.now()); });
    };
    if (!r.hidden) { go(); return; }   // 正露在畫面上：馬上載
    if (!O.homeReady || idle) return;  // 開機先讓主畫面，主畫面好了再趁空檔載
    idle = window.requestIdleCallback ? requestIdleCallback(go, { timeout: 1500 }) : setTimeout(go, 300);
  }
  const queue = () => { if (!queued) queued = setTimeout(() => { queued = 0; sync(); }, 120); };
  function set(id) {
    if (id !== "auto" && id !== "classic" && !BY.has(id)) return false;
    const v = id === "auto" ? null : id;
    if ((prefs()?.skin() || null) !== v && !prefs()?.setSkin(v)) return false;
    missed.clear();
    sync();
    return true;
  }

  // ---------- 小樣與選擇器 ----------
  /** 在 el 裡畫一顆小樣（kind："timer"｜"call"），用真的版面與真的樣式；回傳有沒有載到 */
  function sample(el, id, { kind = "timer", scale = 1 } = {}) {
    const doc = el.ownerDocument, s = window.WarmthIsland.sample(kind), h = s.h || 36, big = kind === "call";
    const box = doc.createElement("div");
    box.className = "isk isl-sample"; box.dataset.state = big ? "big" : "compact"; box.setAttribute("aria-hidden", "true"); box.inert = true;
    box.style.cssText = `--isl-w:${s.w}px;--isl-h:${h}px;--isl-r:${s.r || 18}px;--isl-x:${-s.w / 2}px;transform:scale(${scale});visibility:hidden`;
    box.toggleAttribute("data-night", night());
    box.innerHTML = `<i class="isl-deco bk"></i><div class="isl${big ? " big" : ""}">${s.html}</div><i class="isl-deco ft"></i>`;
    el.replaceChildren(box);
    return (id ? load(id, doc) : Promise.resolve(true)).then((ok) => { if (ok) { if (id) box.dataset.skin = id; box.style.visibility = ""; } return ok; });
  }
  /** 選造型：跟著主題／經典黑／固定一款；點了就套用，真的靈動島跳一下示範。el 可以在別的畫面（同來源 iframe）裡 */
  function picker(el) {
    if (!el || !window.WarmthIsland) return;
    const doc = el.ownerDocument, eye = new Map();
    const card = (s) => `<label class="iskp-c"><input type="radio" name="isk-id" value="${s.id}"${s.id === get() ? " checked" : ""}><span class="iskp-pv" data-pv="${s.id}" aria-hidden="true"><i></i><i></i></span><b>${nameOf(s.id)}</b></label>`;
    const state = () => { const p = get(); return p === "auto" ? "auto" : p === "classic" ? "classic" : "fixed"; };
    const grid = () => ["chat", "dream"].map((g) => `<h4>${t(g)}</h4><div class="iskp-grid" role="radiogroup" aria-label="${t(g)}">${LIST.filter((s) => s.group === g).map(card).join("")}</div>`).join("");
    const say = (text) => { const n = el.querySelector(".iskp-now"); if (n) n.textContent = text || (state() === "auto" ? t("nowAuto", nameOf(current("Main").id), nameOf(current("").id)) : state() === "classic" ? t("nowClassic") : t("nowFixed", nameOf(get()))); };
    function draw(pv) {
      const [a, b] = pv.children, id = pv.dataset.pv;
      return Promise.all([sample(a, id, { kind: "timer", scale: .74 }), sample(b, id, { kind: "call", scale: .5 })]);
    }
    function watch() {
      const pvs = [...el.querySelectorAll(".iskp-pv")], IO = doc.defaultView.IntersectionObserver;
      if (!IO) { pvs.forEach(draw); return; }
      const io = new IO((es) => es.forEach((e) => { if (!e.isIntersecting) return; io.unobserve(e.target); draw(e.target); }), { rootMargin: "160px 0px" });
      pvs.forEach((p) => io.observe(p));
      eye.set("io", io);
    }
    function fill() {   // 固定一款才把各款攤開（也才會去下載）
      const box = el.querySelector(".iskp-all"), open = state() === "fixed";
      eye.get("io")?.disconnect();
      box.innerHTML = open ? grid() : "";
      if (open) watch();
    }
    function pick(id) {
      if (!set(id)) { say(t("full")); return false; }
      say();
      const now = current().id;
      (now ? load(now) : Promise.resolve(true)).then((ok) => {
        sync();
        if (!ok) { missed.set(now, Date.now()); if (el.isConnected) say(t("miss")); return; }
        window.WarmthIsland.note(t("demo", nameOf(now)), "skin");
      });
      return true;
    }
    if (!baseSheet(doc)) load(current().id || "warmth", doc);
    el.classList.add("iskp");
    el.innerHTML = `<div class="iskp-seg" role="radiogroup" aria-label="${t("title")}">${["auto", "classic", "fixed"].map((k) => `<label><input type="radio" name="isk-mode" value="${k}"${state() === k ? " checked" : ""}><span>${t(k)}</span></label>`).join("")}</div><p class="iskp-now" aria-live="polite"></p><div class="iskp-all"></div>`;
    el.onchange = (e) => {
      const c = e.target;
      if (c.name === "isk-id") { pick(c.value); return; }
      if (c.name !== "isk-mode") return;
      pick(c.value === "fixed" ? current().id || current("Main").id : c.value);   // 固定一款：先固定現在這一款，再慢慢挑
      const on = el.querySelector(`[name="isk-mode"][value="${state()}"]`);
      if (on) on.checked = true;
      fill();
    };
    say();
    fill();
  }

  // ---------- 什麼時候要重看 ----------
  window.addEventListener("storage", (e) => { if (e.key === null || /^(warmth\.(island\.skin|chat\.look\.style|dream\.ui|intro\.settings|lowpower|fx)|abyss\.settings)$/.test(e.key)) queue(); });   // 聊天頁、設定頁在 iframe 裡改的會走這裡
  window.addEventListener("online", () => { missed.clear(); queue(); });
  document.addEventListener("wos:home-ready", queue);
  document.addEventListener("wos:night", sync);
  new MutationObserver(queue).observe(html, { attributes: true, attributeFilter: ["class", "style"] });   // 開關「手機跟著開場主題」、換主題

  window.WarmthIslandSkins = Object.freeze({ CLASSIC: "classic", AUTO: "auto", list: () => LIST.slice(), name: nameOf, label, get, set, resolve, current, load, ready, apply, sync, sample, picker });
})();
