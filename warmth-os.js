/* WARMTH OS 外殼（正式網址根目錄載入；以前的 /preview/ 副本已改成轉址）
   ------------------------------------------------------------
   新介面＝設計稿畫面（os/*.html）。每個畫面是一張「視窗卡」（同源 iframe），疊在原本的 React App 上面，
   原本的 App 照常在底下跑：資料庫、AI、排程、來電都在。
   視窗管理：
     - 主畫面常駐不重載；從圖示打開會從圖示放大，回主畫面時縮回圖示
     - 畫面裡的連結由 bridge.js 交給外殼：新畫面載好才滑進來，不會閃黑
     - 每個非主畫面都有：左緣往右滑＝上一頁、底部 Home 條＝回主畫面；自己沒有返回鍵的畫面左上角補「‹ 上一頁」
     - 頂層 history 跟著堆疊走，Safari 左滑、Android 返回鍵也會回上一頁
   iframe 與 App 同源，畫面透過 window.parent.WarmthOS 取得：
     fetch(path, init) / subscribe(fn) / nav(url, opts) / back() / home() / openApp(route) / classic() / show()
   ------------------------------------------------------------ */
/* 震動總開關（我的 → 通知與聲音）：關掉後所有畫面的震動都不送；vibrate(0) 是停止，照常放行 */
(function () {
  var N = typeof navigator !== 'undefined' && navigator, raw = N && N.vibrate;
  if (typeof raw !== 'function' || raw.__wos) return;
  function vibrate(p) {
    var off = false;
    try { off = (JSON.parse(localStorage.getItem('warmth.settings')) || {}).vibe === false; } catch (e) { off = false; }
    return off && p !== 0 ? false : raw.call(N, p);
  }
  vibrate.__wos = true;
  try { Object.defineProperty(N, 'vibrate', { value: vibrate, configurable: true }); } catch (e) { /* 這個瀏覽器不給改：照原本的 */ }
})();
(() => {
  "use strict";
  if (window.WarmthOS) return;

  const MODE_KEY = "wos_mode";          // 舊版留下的設定：舊介面已移除，讀到就清掉
  // 動態廣場及仍由舊 App 提供的系統畫面（來電、AI 與語音、外部服務、清除資料）；其他路由一律回到 WARMTH OS
  const LEGACY_OK = /^#\/(studio|call\/[^/?#]+|me\/(mcp|diagnostics)(\/[^?#]*)?|feed(?:\/(?:explore|clubs|notes|me|settings|saved|messages(?:\/[^/?#]+)?|u\/[^/?#]+))?)(\?[^#]*)?$/;
  // 已經搬進 WARMTH OS 的舊頁面：舊 App 或舊連結要去那裡時，改開新的畫面
  const MOVED = [[/^#\/me\/ai(\/|\?|$)/, "AI"], [/^#\/group\/new(?:\?|$)/,"Group"], [/^#\/life\/todos(?:\?|$)/,"Settings#todo"]];
  const movedUrl = page => urlOf(page)+(page==="Group"?"?new=1":"");
  const movedPage = (h) => { for (const [re, p] of MOVED) if (re.test(h || "")) return p; return ""; };
  const CALL_RE = /^#\/call\/[^/?#]+/;
  const OS_BASE = new URL("os/", document.baseURI).href;
  const OS_PATH = new URL(OS_BASE).pathname;
  // Overlap static Home resources with cold engine startup. A prefetched
  // document can still be requested again as a navigation. Leave it and
  // all private / session-dependent requests to the actual Home frame.
  function hintHome() {
    const policy = window.WarmthFluid?.policy;
    if (!window.__ywTakeBoot?.cacheable || !policy?.preload || policy.lowMemory || policy.dataSaver || document.hidden ||
        navigator.onLine === false || !/^https?:$/.test(location.protocol) ||
        self !== top || new URL(OS_BASE).origin !== location.origin ||
        window.__yuwenLocal || document.querySelector(".yid-gate") || navigator.serviceWorker?.controller ||
        CALL_RE.test(location.hash) || !desktopOwner()) return;
    if (!document.createElement("link").relList?.supports?.("prefetch")) return;
    const entry = performance.getEntriesByName(document.currentScript.src, "resource")[0];
    if (!entry?.transferSize) return; // HTTP cache or unknown
    const hints = document.createDocumentFragment();
    for (const path of [
      "../yw-idn.js", "bridge.css", "lib/react.production.min.js", "lib/react-dom.production.min.js",
      "bridge.js", "icons.js", "desk.js", "adapters.js", "home-chat.js", "home-library.js",
      "statusbar.js", "lib/dc-runtime.js?v=0f8982c068f40568f213", "skin/kit.css", "skin/Home.css"
    ]) {
      const file = document.createElement("link");
      file.rel = "prefetch";
      file.href = OS_BASE + path;
      file.referrerPolicy = "no-referrer";
      file.onload = file.onerror = () => file.remove();
      hints.appendChild(file);
    }
    document.head.appendChild(hints);
  }
  try { hintHome(); } catch { /* Unsupported hints never delay or block boot. */ }
  const PLAIN = new Set(["AI","Abyss","Academy","Agent","Air","Album","Alts","Amethyst","Angel","Anima","AppLab","Atlas","Avatar","Beta","Blocklist","Bluu","BoardClub","BoardWorkshop","Buddy","Camera","CardClub","CatPanic","ChessClub","Chizu","Connect","Couple","Create","Creator","Debate","Developer","Device","DrawParty","Dream","Eats","EternalNight","Farm","Favorites","Feedback","Files","Flow","Frames","Gallery","GameCreator","Games","Gashapon","Gifts","GitHub","Group","GroupCall","Guide","HeartPanic","Help","Hop","IconStudio","Identity","LiarManor","Library","LifeFile","Link","LockScreen","MCP","Manor","Market","MemFile","Memory","Modules","Motion","MyApp","Mystery","NeonEntry","Nocturne","OST","Paint","Pay","Percept","Persona","Pet","PetMaker","PhoneAgent","Proactive","Read","RoundTable","Schedule","Shadow","Shortcuts","Sing","SingLab","Social","Space","Stage","Store","TaPhone","Table","TimeLab","Travel","TrpgClub","Tycoon","Undercover","Universe","Voice","Wander","Watch","Weather","Werewolf","Widgets","Workspace","WorldBook","XiangqiClub","avatar-stage","bg-cards-demo","bg-mini-demo","bg-play-demo","bg-style","mystery-3d-demo","w3d-demo","w3d-tabletop-demo"]);   // tools/check/architecture.mjs --write-routes
  // 主畫面永遠是手機主畫面（Home）。開場動畫（Abyss.html 五個主題＋Amethyst.html 紫晶之心，設定存在 warmth.intro.settings）在主畫面上面一層播，
  // 播完淡出、露出手機；平板上它留在手機後面當背景，手機上它留在主畫面後面當動態桌布（可以在設定關掉）。
  // 手機的桌布與圖示跟著開場主題（在桌布或 Icon 工坊另外選了就以使用者的為準）
  const INTRO_KEY = "warmth.intro.settings";
  const homeName = () => "Home";
  const DREAMS = { abyss: "深藍夢境", vapor: "蒸汽夢境", christmas: "冬日奇蹟之樹", valentine: "巧克力情書", gothic: "薔薇夜宴", amethyst: "紫晶之心" };
  // 「自動・節日」：聖誕、情人節、萬聖節前後換成節日主題，其他時候是預設的深藍夢境
  const seasonal = (d = new Date()) => { const m = d.getMonth() + 1, t = d.getDate(); return (m === 11 && t >= 25) || m === 12 || (m === 1 && t <= 6) ? "christmas" : m === 2 && t <= 15 ? "valentine" : m === 10 && t >= 18 ? "gothic" : "abyss"; };
  const introSettings = () => { try { return JSON.parse(localStorage.getItem(INTRO_KEY) || "{}") || {}; } catch { return {}; } };
  // 預設主題是深藍夢境（其他主題的 App 介面還在陸續做）：這一版第一次打開時，開場主題換回深藍一次，之後照使用者自己選的
  try { if (!localStorage.getItem("warmth.intro.v3")) { const st = introSettings(); st.theme = "abyss"; st.v = 3; localStorage.setItem(INTRO_KEY, JSON.stringify(st)); localStorage.setItem("warmth.intro.v3", "1"); } } catch { /* 略過 */ }
  const dreamTheme = () => { let th = introSettings().theme || "abyss"; if (th === "auto") th = seasonal(); return DREAMS[th] ? th : "abyss"; };
  const NAMES = {
    Home: "主畫面", Main: "聊天", FirstChat: "新手教學", Onboarding: "新手指南", Messages: "通信", Moments: "朋友圈", Forum: "ANGEL TALK", Closet: "衣櫃", Mood: "心情日曆",
    Me: "我的", Photos: "相簿", Music: "音樂", Cycle: "月汐", NeonCity: "新霓市", Notes: "備忘錄", Wallet: "錢包",
    Clock: "時鐘", Settings: "我的", Motion: "動態效果", Favorites: "收藏夾", Read: "一起看書", Diary: "手帳", Keyboard: "鍵盤", Components: "組件", Studio: "介面工作室",
    Agent: "智能代理", Flow: "Flow Studio", StudioPro: "工作室 PRO", Letters: "信箱", Arrival: "新霓市", IconStudio: "Icon 工坊", Anima: "次元小窩", AI: "AI 服務", Frames: "頭像框工坊", Pet: "桌寵小屋", NeonEntry: "新霓市", Gashapon: "扭蛋機", Eats: "外賣", OST: "App 配樂", Camera: "相機", Create: "角色創建", Memory: "記憶館", Group: "群聊", Voice: "語音", Gallery: "心象美術館", Debate: "辯論社", Library: "角色庫", Tycoon: "餘溫大富翁", GameCreator: "遊戲工坊", Watch: "一起看", Buddy: "遊戲搭子", CharPhone: "角色手機", Store: "錢包", Paint: "流光畫室", Feedback: "錯誤回報與建議", Account: "帳號與安全", RoundTable: "圓桌會議", Werewolf: "狼人殺", PhoneAgent: "TA 與裝置", Space: "3D 房間", BoardClub: "桌遊俱樂部", BoardWorkshop: "桌遊工坊", Connect: "萬物互聯", MCP: "萬物互聯",
    Abyss: "開場",
  };
  // 使用者自訂的 App 名稱（主畫面長按「重新命名」）：唯一來源是 Home 的 warmth.home.labels.v1，
  // Home 載入與改名時用 WarmthOS.setAppNames({頁面: 名稱}) 告訴外殼；視窗標題、最近使用、麵包屑都從 nameOf 拿。
  const CUSTOM_NAMES = Object.create(null), LOCAL_NAMES = Object.create(null);
  const nameOf = (p, fb) => CUSTOM_NAMES[p] || LOCAL_NAMES[p] || NAMES[p] || (fb === undefined ? p : fb);
  function replaceNames(target, map) {
    for (const k of Object.keys(target)) delete target[k];
    if (!map || typeof map !== "object") return;
    for (const [k, v] of Object.entries(map)) {
      if (typeof v === "string" && v.trim() && /^[\w-]{1,40}$/.test(k)) target[k] = v.trim().slice(0, 20);
    }
  }
  NAMES.Gifts = "禮物商城";   // 五檔心意禮物＋商城全部商品＋我的物品（os/Gifts.html）
  NAMES.Amethyst = "開場";   // 紫晶之心（os/Amethyst.html）：第六個開場主題，自己一頁（水晶心、十張卡片、碎玻璃光環），和 Abyss.html 用同一套 abyss-bridge.js
  NAMES.Device = "這台手機"; NAMES.Percept = "感知"; NAMES.Shortcuts = "捷徑與收件匣";   // App 線：設定裡的「這台手機」（os/Device.html）與「捷徑與收件匣」（os/Shortcuts.html）
  // 試唱實驗（唱歌第三階段 Phase 0）：不放主畫面，從網址 ?singlab 或語音設定進來
  NAMES.SingLab = "試唱實驗";
  NAMES.WorldBook = "世界書";
  NAMES.LockScreen = "鎖屏";   // 我的 › 帳號與安全 › 鎖屏（os/LockScreen.html）
  NAMES.Atlas = "主題地圖";
  NAMES.Manor = "餘溫宅邸";
  NAMES.Wander = "平行漫遊";   // 平行漫遊 WANDER（os/Wander.html）：3D 微縮城市＋角色自主旅行
  NAMES.Identity = "身分中心";   // 身分中心（os/Identity.html）：小號的切換、建立、管理；外殼另有快速切換的底板（identitySheet）
  NAMES.Creator = "創作者收益";   // 創作者收益（os/Creator.html）：創作者商城的分潤明細、結算、提現；規則見 os/market-settle.js
  NAMES.Help = "使用指南與幫助";   // 使用指南與幫助（os/Help.html）：新手教學（yw-tutorial.js）的章節、清單、搜尋、小幫手、獎勵紀錄
  NAMES.Universe = "事件簿與權限";
  NAMES.Files = "虛擬檔案";
  NAMES.GitHub = "GitHub 倉庫";   // os/GitHub.html：看倉庫、勾選帶進虛擬檔案、看差異後由使用者自己推回去
  NAMES.Widgets = "桌面小組件";
  NAMES.Workspace = "工作空間";   // 個人工作空間（os/Workspace.html）：今天、待辦、TA 的提醒、日記、心情、釘選、檔案索引、布局，都讀既有資料
  NAMES.Guide = "新手引導";   // 新手引導（os/Guide.html）：一步一步介紹功能、虹幣與儲值；第一次登入的歡迎卡與設定 › 幫助與關於會連過去
  NAMES.Beta = "內測說明";   // 內測說明（os/Beta.html）：這次內測要試什麼、怎麼回報、已知問題；設定最上面與第一次登入的歡迎卡會連過去
  NAMES.Couple = "情侶空間";   // 情侶空間（os/Couple.html）：戀人邀請你一起存回憶、布置房間、換情頭；後端 /api/couple…
  NAMES.Weather = "天氣瓶";   // 天氣瓶 WEATHER BOTTLE（os/Weather.html）：跟著真實天氣走的玻璃小世界；瓶子本身在 os/weather-bottle/
  NAMES.Schedule = "TA 的一天";   // TA 的一天（os/Schedule.html）：角色今天的行程時間軸、忙碌時段、重新安排、固定作息；後端 /api/characters/:id/schedule
  NAMES.TaPhone = "TA 的手機";   // TA 的手機（os/TaPhone.html）：從聊天室資料卡進來，看角色手機裡的日程、聊天、相簿、軌跡；後端 /api/characters/:id/phone*
  NAMES.Nocturne = "琴譜";   // 琴譜（os/Nocturne.html）：TA 寫的鋼琴小品；譜與琴聲 os/nocturne.js、五線譜 os/nocturne-staff.js，收藏在 localStorage 的 warmth.nocturnes.v1
  NAMES.GroupCall = "群通話";   // 群通話（os/GroupCall.html）：從群聊右上角進來；話輪 os/group-call.mjs，台詞留在同一份群聊紀錄
  NAMES.MemFile = "記憶檔案";   // 記憶檔案（os/MemFile.html）：使用者寫給角色看的檔案，也在這裡把過去的聊天整理成記憶；後端 /api/memfile（yw-memfile.js）
  NAMES.LifeFile = "生命檔案";   // 角色生命檔案（os/LifeFile.html）：人生故事、成長、經歷、興趣與目標、夢；從聊天室資料卡、角色搜尋、記憶館進來；後端 GET /api/characters/:id/life（只讀）
  NAMES.Alts = "TA 的小號";   // TA 的小號（os/Alts.html）：角色的分身帳號（朋友圈、論壇出沒、「我知道是你」）；資料 os/char-alts.js（localStorage warmth.charalts）
  NAMES.MyApp = "我的 App";   // 應用中心（os/AppLab.html）：請 AI 做單檔小 App；做好的 App 用 os/MyApp.html#<id> 在沙盒裡跑
  NAMES.Dream = "夢境";   // 夢境（os/Dream.html）：和角色進入 IF 線／AU 的互動劇情；存在 localStorage 的 warmth.dream.v1（os/dream-store.js），後端 /api/theater/gate＋/api/ai/design
  NAMES.Shadow = "病嬌模式";   // 病嬌模式 V2 WARMTH SHADOW（os/Shadow.html）：自己選擇進入的虛構心理驚悚劇情；資料與提示詞 yw-shadow.js（localStorage warmth.shadow.v1）
  NAMES.TimeLab = "時光研究所";   // 時光研究所 TIME LAB（os/TimeLab.html）：專注計時、任務、音境工作室、花園、挑戰、手帳；資料 yw-timelab.js（localStorage warmth.timelab.v1），從應用中心取得
  NAMES.CardClub = "卡牌俱樂部";   // 卡牌俱樂部 WARMTH CARD CLUB（os/CardClub.html）：C01 虹色失序；規則 os/chroma-engine.js、AI os/chroma-ai.js，存檔 localStorage warmth.cardclub.*
  NAMES.CatPanic = "失控貓咪";   // 卡牌俱樂部 C05 失控貓咪 CAT PANIC!（os/CatPanic.html）：規則 os/panic-engine.js、AI os/panic-ai.js，存檔 localStorage warmth.catpanic.*
  NAMES.Farm = "小小田園";   // 小小田園 PIXEL FARM（os/Farm.html）：像素農場。規則 os/farm-sim.js、畫面 os/farm-game.js（Phaser）、AI 居民 os/farm-ai.js，存檔 localStorage warmth.farm.v1.*
  NAMES.Undercover = "誰是臥底";   // 桌遊俱樂部・誰是臥底 UNDERCOVER（os/Undercover.html，從桌遊俱樂部的遊戲目錄進去，不是主畫面 App）：規則 os/undercover-engine.js、AI os/undercover-ai.js，存檔 localStorage warmth.undercover.*
  NAMES.EternalNight = "永夜圓桌";   // 桌遊俱樂部・永夜圓桌 ETERNAL NIGHT（os/EternalNight.html，從桌遊俱樂部的遊戲目錄進去，不是主畫面 App）：規則 os/eternal-engine.js、AI os/eternal-ai.js，存檔 localStorage warmth.eternal.*
  NAMES.Developer = "開發者控制台";
  NAMES.Travel = "旅行";   // 旅行（os/Travel.html）：地球儀、TA 自己去或一起去的旅行與遊記、只存這台裝置的行跡；模組在 os/travel/
  NAMES.DrawParty = "傳話遊戲";   // 傳話遊戲 DRAW PARTY（os/DrawParty.html，從遊戲目錄進入）：畫畫傳話十二種玩法＋你畫我猜；和 AI 角色在這台裝置上玩，或用房間碼和真人朋友聯機（os/dp-online.js，伺服器 supabase/migrations/*_warmth_link_party.sql）
  NAMES.HeartPanic = "大心臟";   // 桌遊俱樂部・大心臟 HEART PANIC（os/HeartPanic.html，從桌遊俱樂部的遊戲目錄進去）：規則 os/heart-engine.js、AI os/heart-ai.js，存檔 localStorage warmth.heart.*
  NAMES.Hop = "兔兔跳跳";   // 兔兔跳跳（os/Hop.html，從遊戲目錄進入）：按住蓄力、放開就跳的 3D 休閒小遊戲；規則 os/hop-engine.js、畫面 os/hop-scene.js、介面 os/hop.js，存檔 localStorage warmth.hop.v1
  NAMES.Air = "群組電台"; // ANGEL FM
  NAMES.Modules = "模組商城";
  NAMES.Table = "好友戰役"; // WARMTH TABLE
  NAMES.TrpgClub = "跑團大廳";   // 桌遊俱樂部・TRPG 跑團大廳（os/TrpgClub.html，從桌遊俱樂部的遊戲目錄進去）：規則 os/trpg-rules.js、原創模組 os/trpg-modules.js、AI 主持 os/trpg-gm.js，存檔 localStorage warmth.trpg.*
  NAMES.Social = "餘溫社交";
  NAMES.Link = "聯機好友";   // 聯機好友（os/Link.html，從聊天的通訊錄、發現進去）：用好友碼加真人朋友、聯機聊天與群；資料層 os/link-api.js，伺服器 supabase/migrations/20270104_warmth_link.sql
  NAMES.Persona = "人格調配";   // PERSONA STUDIO（os/Persona.html）：性格包混合、人格存檔；資料與提示詞 yw-persona.js（localStorage warmth.persona.v1）
  NAMES.Avatar = "形象";   // 形象（os/Avatar.html）：視訊通話時角色用內建、我自己導入的 Live2D 或 VRM；資料 os/avatar-store.js（IndexedDB），通話套用 yw-call-avatar.js
  NAMES.PetMaker = "桌寵捏人";   // 桌寵捏人（os/PetMaker.html）：把精靈捏成 Q 版小人（臉、髮、服裝、上傳圖片、AI 照角色捏）；造型存在 localStorage 的 warmth.pet2.looks，畫法 os/pet-look.js
  NAMES.Market = "應用中心";   // 應用中心（os/Market.html）：App、主題、狀態欄、桌布、圖示、聊天氣泡的倉庫（官方精選離線可裝＋玩家分享連 llm 的 /market/*）
  NAMES.Academy = "語伴學院";   // 語伴學院（os/Academy.html）：語言學習；題庫 os/academy/<語言>.json（tools/academy/convert.py 轉出），進度在 localStorage 的 warmth.academy.v1；買斷 sku academy-full
  NAMES.Bluu = "Bluu.";
  NAMES.Chizu = "芝芝 AI";   // 芝芝 AI（os/Chizu.html）：芝芝（chizu/）的入口，加上工作空間、開發者控制台、萬物互聯；Chizu.html#/tasks 直接打開芝芝那一頁
  NAMES.Games = "遊戲";   // 遊戲（os/Games.html）：遊戲工坊、桌遊俱樂部、迷霧劇場併成一個大廳；大廳、跑團、解謎、多人、創作，封面在 os/games/covers/
  NAMES.Mystery = "迷霧劇場";   // 迷霧劇場（os/Mystery.html）：AI 劇本殺館（原創劇本、AI 主持與 AI 玩家、搜證投票多結局、創作者工作室）；3D 場景 os/mystery-3d.js 沒有時用 2.5D／純文字；存檔 localStorage warmth.mystery.*
  NAMES.Album = "相簿";   // 相簿（os/Album.html）：真的照片、相冊、角色相冊、回憶時間軸、電子相冊書、編輯器、桌面小工具、AI 相簿助手；資料 os/album-store.js（IndexedDB warmth-album）
  NAMES.Blocklist = "黑名單"; NAMES.ChessClub = "西洋棋"; NAMES.XiangqiClub = "象棋";
  NAMES.Proactive = "誰可以主動找你"; NAMES.Sing = "唱歌服務"; NAMES.Pay = "餘溫錢包"; NAMES.LiarManor = "謊言公館";
  NAMES.Angel = "ANGEL.NET";
  const IOS = /iP(hone|ad|od)/.test(navigator.platform) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/></svg>';
  const CHEV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
  const html = document.documentElement;

  let layer = null, splash = null, pill = null;
  let visible = false, booted = false, busy = 0, ignorePop = 0, queued = null, layerTok = 0, backHash = null;
  let pendingBack = null;
  const wins = [];                      // 視窗堆疊：wins[0] 永遠是主畫面
  const subs = new Set();
  let es = null, esTimer = 0, esRetry = 0;

  // 圖片文字辨識已拿掉（照片直接給模型看）：清掉它留在這台的 Google 金鑰和服務網址。
  // 只清 yw-cloud-save.js 本來就不上傳的部分。其他設定跟著雲端存檔走，整筆刪掉會讓沒改過的裝置
  // 看起來跟雲端不一樣，跳出「兩邊都改過，要用哪一份」。
  try {
    const raw = localStorage.getItem("warmth.ocr");
    if (raw) {
      let c = null;
      try { c = JSON.parse(raw); } catch { /* 壞掉的設定不會上傳，直接刪 */ }
      if (!c || typeof c !== "object" || Array.isArray(c)) localStorage.removeItem("warmth.ocr");
      else if (c.key != null || c.server) {
        delete c.key;
        if (Object.hasOwn(c, "server")) c.server = "";
        localStorage.setItem("warmth.ocr", JSON.stringify(c));
      }
    }
  } catch { /* 略過 */ }

  const readMode = () => "os";
  const writeMode = () => { try { localStorage.removeItem(MODE_KEY); } catch { /* 略過 */ } };
  const reduced = () => { try { return window.WarmthFluid?.policy.motion === false || matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const topW = () => wins[wins.length - 1] || null;
  const topWin = () => { try { return topW()?.frame.contentWindow || null; } catch { return null; } };
  function pageOf(url) {
    try {
      const u = new URL(url, OS_BASE);
      if (u.origin !== location.origin || !u.pathname.startsWith(OS_PATH)) return "";
      const f = decodeURIComponent(u.pathname.slice(OS_PATH.length));
      if (!/^[A-Za-z0-9_-]+(\.dc)?\.html$/.test(f)) return "";
      return f.replace(/\.dc\.html$|\.html$/, "");
    } catch { return ""; }
  }
  const BOOT_T0 = Date.now() - Math.round(performance.now());   // 頁面開始載入的時間
  function pageFile(target) {
    const text = String(target || ""), match = /^([a-zA-Z0-9_-]+)([?#].*)?$/.exec(text);
    if (!match) return text;
    return match[1] + (PLAIN.has(match[1]) ? ".html" : ".dc.html") + (match[2] || "");
  }
  const urlOf = (page) => OS_BASE + pageFile(page);

  // ---------- 開機遮罩：index.html 開頭的小腳本先加上 html.wos-boot，主畫面畫好才拿掉，不會先露出舊介面 ----------
  function cover() {
    if (splash || !html.classList.contains("wos-boot") || !document.body) return;
    splash = document.createElement("div");
    splash.id = "wos-splash";
    splash.setAttribute("aria-hidden", "true");
    splash.setAttribute("data-boot", html.getAttribute("data-boot") || "");   // 載入畫面的字（index.html 開頭依語言寫好；樣式在 index.html 的 wos-boot-css）
    splash.innerHTML = "<i></i>";
    // 平板（這次不播開場）：遮罩直接鋪背景的靜態圖，遮罩淡掉時底下就是同一張圖，之後只有一次淡入場景，不會先黑一下
    try { if (tabletWidth() && !introDue()) splash.style.background = 'url("' + OS_BASE + "dream-wall/" + dreamTheme() + (innerWidth > innerHeight ? "-tab-l" : "-tab") + '.webp") center / cover no-repeat, var(--wos-boot-bg, #010208)'; } catch { /* 略過 */ }
    document.body.appendChild(splash);
  }
  function uncover() {
    // 弱網下可能先出現重新整理按鈕。主畫面就緒後收回，讓出底部的聊天與換頁操作。
    document.getElementById("wos-reload")?.remove();
    html.classList.remove("wos-boot");
    promptsEnabled=true;
    homeHints();
    if (!splash) return;
    const el = splash;
    splash = null;
    // A ready home accepts input as soon as the cover starts fading.
    // Reduced motion skips the cover immediately. Cancelled transitions,
    // hidden documents and older WebViews must not strand a transparent layer.
    if (reduced() || document.hidden) { el.remove(); return; }
    function finish(event) {
      if (event && (event.target !== el || event.propertyName !== "opacity")) return;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", interrupt);
      window.removeEventListener("warmth:motion", interrupt);
      el.removeEventListener("transitionend", finish);
      el.removeEventListener("transitioncancel", finish);
      el.remove();
    }
    function interrupt() {
      if (document.hidden || reduced()) finish();
    }
    const timer = setTimeout(finish, (window.WarmthMotion?.ms("press") ?? 120) + 90);
    document.addEventListener("visibilitychange", interrupt);
    window.addEventListener("warmth:motion", interrupt);
    el.addEventListener("transitionend", finish);
    el.addEventListener("transitioncancel", finish);
    el.classList.add("out");
  }

  // ---------- 鎖屏（os/lock-screen.js；在我的 › 帳號與安全 › 鎖屏打開） ----------
  // 預設關閉：沒開的人這裡只讀一次 localStorage，不載任何檔案。開著時先蓋住畫面（html.wos-locked，樣式在 warmth-os.css）再載鎖屏；
  // 只有「剛剛還開著的這一頁重新整理」（換身分、更新版本也是）而且沒超過離開時間才不鎖
  const screenLock = (() => {
    const json = (k) => { try { const o = JSON.parse(localStorage.getItem("warmth.local.screenlock." + k) || "null"); return o && typeof o === "object" ? o : null; } catch { return null; } };
    const good = (x) => !!(x && x.s && x.h);
    const armed = () => { const r = json("v1"); return r && r.on === true && (good(r.pat) || good(r.pin)) ? r : null; };
    let loading = null, fails = 0, introLater = false;
    function stay(r) {
      const seen = +(json("st") || {}).seen || 0, gone = Date.now() - seen, away = +r.away;
      if (!seen || gone < 0) return false;
      let open = false, again = false;
      try { open = sessionStorage.getItem("warmth.lock.open") === "1"; } catch { /* 略過 */ }
      try { again = performance.getEntriesByType("navigation")[0].type === "reload"; } catch { /* 略過 */ }
      return (open && (away < 0 || gone < away * 60000)) || (again && gone < 15000);
    }
    const put = (tag, at) => new Promise((ok, no) => { const n = Object.assign(document.createElement(tag), at); n.onload = ok; n.onerror = () => { n.remove(); no(new Error(at.src || at.href)); }; document.head.appendChild(n); });
    function load() {
      if (window.WarmthLock?.shell) return Promise.resolve(window.WarmthLock);
      return loading || (loading = Promise.all([put("link", { rel: "stylesheet", href: OS_BASE + "lock-screen.css" }), window.WarmthLock || put("script", { src: OS_BASE + "lock-screen.js" })])
        .then(() => { window.WarmthLock.start(); document.getElementById("wos-lockfail")?.remove(); return window.WarmthLock; }, (e) => { loading = null; throw e; }));
    }
    /** 鎖屏的檔案載不到：說清楚、可以重試；一直載不到就讓人進去（這一層只是遮住畫面，不能反過來把人關在外面） */
    function failed() {
      fails++;
      const draw = () => {
        document.getElementById("wos-lockfail")?.remove();
        const box = document.createElement("div"); box.id = "wos-lockfail"; box.setAttribute("role", "alert");
        const line = (c, s) => { const p = document.createElement("p"); p.className = c; p.textContent = s; box.appendChild(p); };
        line("t", "鎖屏沒有載入"); line("s", fails > 1 ? "還是載不到。可以先進去，資料都在；下次打開會再鎖上。" : "可能是網路不好。再試一次通常就好，你的資料都還在。");
        const row = document.createElement("div"); row.className = "r";
        const btn = (s, go, f) => { const b = document.createElement("button"); b.type = "button"; b.textContent = s; if (go) b.className = "go"; b.addEventListener("click", f); row.appendChild(b); };
        if (fails > 1) btn("先進去", false, () => { box.remove(); html.classList.remove("wos-locked"); intro(); });
        btn("再試一次", true, () => { box.remove(); load().catch(failed); });
        box.appendChild(row); document.body.appendChild(box);
      };
      if (document.body) draw(); else document.addEventListener("DOMContentLoaded", draw, { once: true });
    }
    /** 開場等解鎖之後才播（不然會在鎖屏底下播完，誰也沒看到） */
    function intro() {
      if (!introLater) return; introLater = false;
      const h = wins[0];
      if (!h || wins.length !== 1 || dreamFront || !visible || !introDue()) return;
      dropDream(); h.el.classList.add("wos-held"); makeDream(true);
    }
    window.addEventListener("wos:lock", (e) => { if (e.detail && !e.detail.locked) intro(); });
    const r = armed();
    if (r) { if (!stay(r)) html.classList.add("wos-locked"); load().catch(failed); }
    return {
      get on() { return !!armed(); },
      get locked() { return html.classList.contains("wos-locked"); },
      load,
      now: () => load().then((L) => L.shell.engage()),
      holdIntro() { if (!html.classList.contains("wos-locked")) return false; introLater = true; return true; },
    };
  })();

  // ---------- 載入太久：「載入中」超過 STUCK_MS 還沒好，說清楚卡在哪一步，給兩個出口 ----------
  // 以前只有外殼本身沒載到時才有「重新整理」（index.html 開頭），外殼載到了、但主程式或主畫面卡住時會一直停在遮罩
  const STUCK_MS = 15000;
  let stuckT = setTimeout(stuck, STUCK_MS);
  // The shell follows the auth scripts in document order. A failed script
  // must not silently switch a cloud installation to local demo mode.
  const missingAuth = (!window.YOWEN_AUTH_CONFIG && document.querySelector('script[src^="./yowen-auth-config.js"]')) ||
    (!window.YowenID?.session && document.querySelector('script[src^="./yowen-id.js"]'));
  function startupIssue(){
    if (missingAuth) return "登入元件沒有載入，已暫停開啟桌面。請檢查連線後重新整理。";
    const el=document.getElementById("boot");
    return el?.dataset.startupFailed==="yes"?el.querySelector(".boot-msg")?.textContent:"";
  }
  function attachStartupRecovery(box){
    // Keep the existing owner-checked action. The boot screen is behind
    // the OS cover, and can be replaced before or after the slow hint.
    const retry=document.querySelector("#boot #yw-retry-recall");
    if (retry && !missingAuth && !html.classList.contains("wos-locked")) {
      // Reuse the local reload button in the foreground. A second button
      // behind the OS cover would be focusable but impossible to tap.
      retry.removeAttribute("style");
      retry.className="go";
      box.querySelector(".r .go").replaceWith(retry);
      let lang;
      try { lang=window.WarmthI18n?.lang?.() || localStorage.getItem("warmth.lang"); } catch {}
      const copy=new Map([
        ["zh-Hans",["暂时无法打开余温","跳过开场并重试"]],
        ["en",["WARMTH couldn’t open","Skip intro and retry"]],
        ["ja",["起動できませんでした","演出を省いて再試行"]],
        ["ko",["시작하지 못했습니다","소개 건너뛰고 재시도"]]
      ]).get(lang);
      if (copy) {
        box.querySelector(".t").textContent=copy[0];
        box.querySelector(".r button:not(.go)").textContent=copy[1];
      }
      return;
    }
    const recover=document.querySelector("#boot #yw-boot-backups");
    if (!recover || missingAuth || html.classList.contains("wos-locked")) return;
    recover.style.cssText="display:block;width:100%;margin-top:10px";
    box.appendChild(recover);
  }
  // Read only fixed stage identifiers. A previous exception may be
  // unrelated to this startup and must not be displayed on the cover.
  let delayedStage=null, startupObserver=null;
  const startupReason=Object.freeze({
    styles:"正在載入介面樣式", scripts:"正在載入主程式", lock:"正在等候本機存檔鎖",
    save:"正在讀取本機存檔", engine:"正在啟動本機資料庫引擎", library:"正在讀取角色庫",
    app:"正在啟動主程式", recall:"正在檢查記憶元件", account:"正在確認登入狀態",
    desktop:"主畫面還在載入"
  });
  function startupStatus(){
    const boot=document.getElementById("boot");
    const failed=!!missingAuth||boot?.dataset.startupFailed==="yes";
    let stage=boot?.dataset.startupStage;
    if(missingAuth)stage="account";
    else if(!failed && wins[0]?.ready)stage="ready";
    else if(!failed && window.wosStylesReady)stage="styles";
    else if(!failed && (booted || !boot && window.__yuwenLocal?.ok))stage="desktop";
    else if(!failed && document.querySelector(".yid-gate"))stage="account";
    else if(!Object.prototype.hasOwnProperty.call(startupReason,stage))stage="scripts";
    return {stage,delayed:delayedStage,failed};
  }
  function stopStartupWatch(){
    startupObserver?.disconnect();
    startupObserver=null;
  }
  function updateStartupHint(){
    const hint=document.querySelector("#wos-stuck .s");
    const state=startupStatus();
    if(!hint || state.failed || state.stage==="ready"){stopStartupWatch();return;}
    const seconds=Math.max(0,Math.round((Date.now()-BOOT_T0)/1000));
    hint.textContent=startupReason[state.stage]+"（已等候 "+seconds+" 秒）。若一直沒有進展，可以重新整理。";
  }
  function watchStartup(){
    const el=document.getElementById("boot");
    if(el&&window.MutationObserver){
      startupObserver=new MutationObserver(updateStartupHint);
      startupObserver.observe(el,{attributes:true,attributeFilter:["data-startup-stage"]});
    }
    window.wosStylesReady?.then?.(updateStartupHint,stopStartupWatch);
  }
  function showStartupIssue(){
    const text=startupIssue();
    if(!text)return;
    stopStartupWatch();
    clearTimeout(stuckT);
    const current=document.getElementById("wos-stuck");
    if(!current){stuck();return;}
    current.querySelector(".t").textContent="餘溫未能啟動";
    current.querySelector(".s").textContent=text;
    current.querySelector(".e")?.remove();
    attachStartupRecovery(current);
  }
  window.addEventListener("warmth:startup-failed",showStartupIssue);
  function stuck() {
    stuckT = 0;
    if (wins[0] && wins[0].ready) return;   // 主畫面好了（遮罩也會跟著拿掉）
    if (dreamFront) { stuckT = setTimeout(stuck, 5000); return; }   // 開場還在播：播完再看
    const homeLate = booted && !!wins[0];   // 遮罩的保險（9 秒）已經拿掉了，但主畫面其實沒畫出來
    if (!html.classList.contains("wos-boot") && !splash && !homeLate) return;
    if (document.getElementById("wos-stuck") || document.getElementById("ywlock") || !document.body) return;   // ywlock：另一個分頁開著（yw-lock.js 自己會說明）
    const state=startupStatus();
    if (!state.failed && !document.hidden && !delayedStage) delayedStage=state.stage;
    const box = document.createElement("div");
    box.id = "wos-stuck";
    box.setAttribute("role", "alert");
    const p1 = document.createElement("p"); p1.className = "t"; p1.textContent = "載入得比平常久";
    const p2 = document.createElement("p"); p2.className = "s";
    p2.setAttribute("aria-live","polite");
    const issue=startupIssue();
    if(issue){p1.textContent="餘溫未能啟動";p2.textContent=issue;}
    box.append(p1, p2);

    const row = document.createElement("div"); row.className = "r";
    const b1 = document.createElement("button"); b1.type = "button"; b1.className = "go"; b1.textContent = "重新整理";
    b1.addEventListener("click", () => location.reload());
    const b2 = document.createElement("button"); b2.type = "button"; b2.textContent = "不播開場重新載入";
    b2.addEventListener("click", () => { try { sessionStorage.setItem("warmth.intro.session", "1"); sessionStorage.removeItem("warmth.intro.handoff"); } catch { /* 略過 */ } location.reload(); });
    row.append(b2, b1);
    box.appendChild(row);
    document.body.appendChild(box);
    if (issue) attachStartupRecovery(box);
    else { updateStartupHint(); watchStartup(); }
  }

  // ---------- 第一次用：登入、把 AI 的 API 設好之後，回到主畫面時跳出「角色創建」入口 ----------
  // 還沒登入或還沒設 API 時不跳（那時建了角色也聊不起來）；建過角色、選了「不再自動顯示」就不跳；一次打開 App 只跳一次
  let createT = 0;
  async function createReady() {
    try {
      const id = window.YowenID;
      if (id) { if (id.ready) await id.ready(); const s = id.session ? id.session() : null; if (!s || !s.id) return false; }
    } catch { return false; }
    try { const r = await window.fetch("/api/providers").then((x) => x.json()); return !!(r && Array.isArray(r.providers) && r.providers.length); } catch { return false; }
  }
  // 角色創建不再自動跳出來（使用者要自己進聊天按「＋」建立）；只有明確設成 "on" 才會在開機後自動打開
  // Automatic hints belong to an idle, visible desktop. Don't keep a
  // login, lesson, call or another application alive by polling it.
  let promptsEnabled=false, waitingOn=null, waitingNode=null, promptEpoch=0;
  let resumeAfterMotion=false, offerClosed=false, installClosed=false;
  const modalHintBlocker="#ywn,#ywcn,#ywgift,dialog[open],#ywlock,#wos-stuck,#wos-lockfail,.yid-gate,.wos-opening.front,#ywcl.on,#ywclo.on,.wos-inst-wrap,.wos-inst-card";
  let hintDoc=null, hintInput=null, quietT=0, lastInputAt=0;
  function resetHintTimers() {
    clearTimeout(createT); clearTimeout(instT); clearTimeout(betaT);
    createT=instT=betaT=betaClear=0;
    ++promptEpoch; // also invalidates any unfinished createReady()
  }
  function stopHomeHints() {
    if (waitingOn) waitingOn.disconnect();
    waitingOn=waitingNode=null;
    hintInput?.abort();
    hintDoc=hintInput=null;
    clearTimeout(quietT); quietT=0;
    resumeAfterMotion=false;
    resetHintTimers();
  }
  // The launcher owns its own document. A sheet in the shell must not
  // steal a long press, an undo, a text composition or a confirmation.
  // Restart the ordinary delays after the last interaction. One wakeup
  // per burst, then wait for input if the menu is still open.
  function quietHome() {
    const left=360-(performance.now()-lastInputAt);
    if (left>0) { quietT=setTimeout(quietHome,left); return; }
    quietT=0;
    homeHints();
  }
  function usingHome() {
    lastInputAt=performance.now();
    if (quietT) return;
    resetHintTimers();
    quietT=setTimeout(quietHome,360);
  }
  const launcherHintBlocker='dialog[open],.hl-pane.on,.dk:not([hidden]),.dk-snack,[data-wos-home-library]';
  function pendingCover(node) {
    if (!node?.isConnected) return false;
    if (node.ownerDocument===document) return node.matches(modalHintBlocker);
    return node.ownerDocument===wins[0]?.frame.contentDocument && node.matches(launcherHintBlocker);
  }
  function editingHome(doc) {
    if (!doc) return true;
    if (hintDoc!==doc) {
      hintInput?.abort();
      hintDoc=doc;
      hintInput=new AbortController();
      const opts={capture:true,passive:true,signal:hintInput.signal};
      for (const event of ["pointerdown","pointerup","pointercancel","contextmenu","keydown","input","focusout","wheel"])
        doc.addEventListener(event,usingHome,opts);
    }
    const launcher=doc.defaultView?.WOS?.instance?.(), s=launcher?.state;
    return quietT || launcher?.g || s?.edit || s?.fo!=null || s?.phone || s?.call || s?.libOn || s?.wed ||
      doc.activeElement?.matches('input,textarea,[contenteditable=true]');
  }
  function atHintHome() {
    if (!promptsEnabled || document.hidden || !visible || !booted || wins.length!==1 ||
        !wins[0].ready || wins[0].page!==homeName() || dreamFront || CALL_RE.test(location.hash) ||
        html.classList.contains("wos-legacy") || html.classList.contains("wos-boot") ||
        html.classList.contains("wos-dreaming") || window.YWTutorial?.running) return false;
    try { return !window.YowenID || !!window.YowenID.session?.()?.id; }
    catch { return false; }
  }
  function canOffer() {
    if (!atHintHome()) { stopHomeHints(); return false; }
    if (busy>0) { stopHomeHints(); resumeAfterMotion=true; return false; }
    // Observe only the current cover until it closes. No permanent
    // subtree observer on the launcher or request loop behind a modal.
    const doc=wins[0].frame.contentDocument;
    const blocker=document.querySelector(modalHintBlocker) || doc?.querySelector(launcherHintBlocker);
    if (!blocker) {
      if (!editingHome(doc)) return true;
      if (!quietT) resetHintTimers();
      return false;
    }
    if (blocker===waitingNode) return false;
    stopHomeHints();
    waitingNode=blocker;
    waitingOn=new MutationObserver(()=>{
      if (blocker!==waitingNode || pendingCover(blocker)) return;
      stopHomeHints();
      homeHints();
    });
    waitingOn.observe(blocker,{attributes:true,attributeFilter:["class","id","open","hidden","data-wos-home-library"]});
    if (blocker.parentNode) waitingOn.observe(blocker.parentNode,{childList:true});
    return false;
  }
  function homeHints() {
    if (!promptsEnabled) return;
    if (!atHintHome()) {
      stopHomeHints();
      // A deep link can replace Home while one of the automatic cards is
      // entering. Never carry a focusable hint over the next application.
      if (betaEl) { dismissSheet(betaEl,true); betaEl=null; }
      if (instCard) { dismissSheet(instCard,true); instCard=null; }
      return;
    }
    if (pendingCover(waitingNode)) return;
    if (waitingOn) stopHomeHints();
    const create=wantCreate(), invite=!offerClosed && betaDue();
    if (!create && !invite && installClosed) { stopHomeHints(); return; }
    if (!canOffer()) return;
    if (create) maybeCreate();
    if (invite) maybeBeta();
    else if (!installClosed) maybeInstallHint();
    if (!create && !invite && installClosed) stopHomeHints();
  }
  window.addEventListener("wos:front",homeHints);
  window.addEventListener("wos:shell-visible",homeHints);
  window.addEventListener("hashchange",homeHints);
  window.addEventListener("pagehide",stopHomeHints);
  window.addEventListener("pageshow",e=>{if(e.persisted)homeHints();});
  document.addEventListener("visibilitychange",homeHints);
  document.addEventListener("yowen:logout",stopHomeHints);
  document.addEventListener("yowen:authenticated",homeHints);
  window.addEventListener("yw-tutorial",e=>{
    if (["start","finish","pause","stop","skipAll"].includes(e.detail?.type)) homeHints();
  });
  window.addEventListener("wos:notice-checked",()=>{
    if (!betaClear) return;
    clearTimeout(betaT); betaT=betaClear=0;
    homeHints();
  });

  function wantCreate() {
    try { return !sessionStorage.getItem("warmth.create.session") && localStorage.getItem("warmth.create.auto")==="on" && localStorage.getItem("warmth.create.done")!=="1"; }
    catch { return false; }
  }
  function maybeCreate() {
    if (createT) return;
    const epoch=promptEpoch;
    createT=setTimeout(async function tryOpen(){
      if (!canOffer() || !wantCreate()) { createT=0; return; }
      const ready=await createReady();
      if (epoch!==promptEpoch) return;
      createT=0;
      if (!ready || !canOffer() || !wantCreate()) return;
      try { sessionStorage.setItem("warmth.create.session","1"); } catch { return; }
      nav(urlOf("Create")+"?first=1",{});
    },900);
  }

  // ---------- 加入主畫面 ----------
  // 第一次在瀏覽器裡打開時，主畫面下方出現一張小卡（只出現一次，不擋畫面）；設定裡隨時可以再看「加入主畫面」說明
  const INSTALL_KEY = "warmth.install.hint";
  // A dismissed panel can remain in the DOM for its exit transition.
  // Cancel both delayed tasks before the next screen can receive input.
  const smallMark = "icons/icon-96.png";
  function promptIcon(size) {
    // The small mark already ships with the offline shell. Reserve the
    // high-resolution iOS asset for a surface that can use those pixels.
    const policy = window.WarmthFluid?.policy;
    const sharp = navigator.onLine !== false && !navigator.connection?.saveData &&
      !policy?.dataSaver && !policy?.lowMemory && size * (window.devicePixelRatio || 1) > 96;
    return `<img src="${sharp ? "icons/apple-touch-icon.png" : smallMark}" data-app-mark alt="" width="${size}" height="${size}">`;
  }
  function guardPrompt(el) {
    const icon=el.querySelector("img[data-app-mark]");
    if (icon) icon.onerror=()=>{
      if (icon.getAttribute("src")!==smallMark) icon.src=smallMark;
      else { icon.onerror=null; icon.style.visibility="hidden"; }
    };
    const sheet=el.querySelector(".wos-inst-sheet");
    if (!sheet) return;
    const previous=document.activeElement;
    // Keep keyboard navigation inside a modal. The small non-modal hint
    // leaves the Home keyboard shortcuts and Tab order alone.
    el._backFocus=()=>{
      if (el.contains(document.activeElement) && previous?.isConnected &&
          previous!==document.body && !previous.closest("[inert]")) {
        try { previous.focus({preventScroll:true}); } catch {}
      }
    };
    el.addEventListener("keydown", e=>{
      if (e.key!=="Tab" || e.altKey || e.ctrlKey || e.metaKey || el.inert) return;
      const list=sheet.querySelectorAll("button:not(:disabled):not([hidden])");
      if (!list.length) return;
      const first=list[0],last=list[list.length-1],active=document.activeElement;
      if (e.shiftKey ? (active===first || active===sheet) : active===last) {
        e.preventDefault();
        (e.shiftKey?last:first).focus();
      }
    });
  }
  function revealSheet(el, focusable) {
    guardPrompt(el);
    const active = document.activeElement;
    el._enterFrame = requestAnimationFrame(() => {
      el._enterFrame = requestAnimationFrame(() => {
        if (el.isConnected) el.classList.add("on");
      });
    });
    if (!focusable) return;
    const panel = el.querySelector(".wos-inst-sheet");
    if (!panel) return;
    panel.tabIndex = -1;
    el._focusTimer = setTimeout(() => {
      if (!el.isConnected || !focusable() || el.contains(document.activeElement)) return;
      if (document.activeElement !== active && document.activeElement !== document.body) return;
      try { panel.focus({ preventScroll: true }); } catch {}
    }, 380);
  }
  function dismissSheet(el, now) {
    el._backFocus?.();
    cancelAnimationFrame(el._enterFrame);
    clearTimeout(el._focusTimer);
    clearTimeout(el._t);
    if (now) { el.remove(); return; }
    el.inert = true;
    el.classList.remove("on");
    el.classList.add("off");
    setTimeout(() => el.remove(), 380);
  }
  let installEvt = null, instCard = null, instSheet = null, instT = 0;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; });
  window.addEventListener("appinstalled", () => { installEvt = null; try { localStorage.setItem(INSTALL_KEY, "done"); } catch { /* 略過 */ } closeInstall(); });
  function installEnv() {
    const ua = navigator.userAgent || "";
    let standalone = false;
    try { standalone = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: fullscreen)").matches; } catch { standalone = false; }
    const APPS = [[/\bGSA\//, "Google"], [/Instagram/i, "Instagram"], [/FBAN|FBAV|FB_IAB|FBIOS/, "Facebook"], [/\bLine\//i, "LINE"], [/Barcelona|Threads/i, "Threads"],
      [/MicroMessenger/i, "微信"], [/KAKAOTALK/i, "KakaoTalk"], [/Snapchat/i, "Snapchat"], [/Pinterest/i, "Pinterest"], [/TikTok|musical_ly|BytedanceWebview|aweme/i, "TikTok"],
      [/Twitter/i, "X"], [/Discord/i, "Discord"], [/WhatsApp/i, "WhatsApp"], [/Telegram/i, "Telegram"], [/Messenger/i, "Messenger"]];
    const hit = APPS.find((a) => a[0].test(ua));
    const android = /Android/i.test(ua);
    return {
      standalone, android, ios: IOS, inApp: !!hit, app: hit ? hit[1] : "",
      iosOther: IOS && /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua),
      chromeIOS: IOS && /CriOS/.test(ua),
      ipad: IOS && (/iPad/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)),
      prompt: !!installEvt,
    };
  }
  const SHARE_I = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5v11M8 7.5l4-4 4 4M6.5 11H5.5v9h13v-9h-1"/></svg>';
  const ADD_I = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14v16H5zM12 8.5v7M8.5 12h7"/></svg>';
  const DOTS_I = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h.01M12 12h.01M18 12h.01"/></svg>';
  const HOME_I = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.2 12 4.8l8 6.4V20H4z"/></svg>';
  const pageURL = () => location.origin + location.pathname.replace(/index\.html$/, "");
  // Same locale order as the first-chat invitation. Keep this part of
  // installation available on a disconnected first launch, before any
  // settings frame or translation library has been loaded.
  function installWords(el) {
    const i=shellLanguageIndex();
    if (el) el.lang=shellLanguages[i];
    return {
      title:["加入主畫面","添加到主屏幕","ホーム画面に追加","홈 화면에 추가","Add to Home Screen"][i],
      close:["關閉","关闭","閉じる","닫기","Close"][i],
      done:["知道了","知道了","わかりました","확인","Done"][i],
      steps:["怎麼做","怎么做","手順","방법","Steps"][i],
      install:["安裝","安装","インストール","설치","Install"][i],
      copy:["複製網址","复制网址","URL をコピー","주소 복사","Copy link"][i],
      copied:["已複製網址","已复制网址","URL をコピーしました","주소를 복사했어요","Link copied"][i],
      fallback:["請手動複製","请手动复制","手動でコピーしてください","직접 복사해 주세요","Copy this link manually"][i],
      added:["已從主畫面開啟","已从主屏幕打开","ホーム画面から開いています","홈 화면에서 실행 중입니다","Opened from the Home Screen"][i],
      lead:["從主畫面直接開啟餘溫","从主屏幕直接打开余温","ホーム画面から餘溫を開けます","홈 화면에서 바로 열 수 있어요","Open WARMTH with one tap"][i],
      installedNote:["這個視窗已經是獨立版。","这个窗口已经是独立版。","すでに独立したウインドウです。","이미 앱 창에서 실행 중이에요.","WARMTH is already open in its own window."][i],
      browser:["請改用","请改用","次のブラウザで開いてください","다음 브라우저에서 열어 주세요","Open in"][i],
      instead:["在選單中選擇「以瀏覽器開啟」，或複製下方網址再貼上。","在菜单中选择“在浏览器中打开”，或复制下方网址再粘贴。","メニューからブラウザで開くか、下の URL をコピーして貼り付けます。","메뉴에서 브라우저로 열거나 아래 주소를 복사해서 붙여넣으세요.","Use the app menu to open a browser, or copy the link below and paste it there."][i],
      share:["點「分享」","点“分享”","「共有」をタップ","공유 누르기","Tap Share"][i],
      top:["在右上角","在右上角","右上","오른쪽 위","top right"][i],
      near:["在網址列附近","在地址栏附近","アドレスバー付近","주소 표시줄 근처","near the address bar"][i],
      add:["選「加入」","选“添加”","「追加」をタップ","추가 선택","Tap Add"][i],
      icon:["點主畫面上的餘溫圖示開啟。","点主屏幕上的余温图标打开。","ホーム画面のアイコンから開きます。","홈 화면의 아이콘으로 여세요.","Open WARMTH from its Home Screen icon."][i],
      tip:["找不到這個選項時，請用 Safari 開啟網址。","找不到这个选项时，请用 Safari 打开网址。","この項目がない場合は Safari で開きます。","메뉴에 없다면 Safari에서 링크를 여세요.","If the option is missing, open the link in Safari."][i],
      menu:["開啟瀏覽器選單","打开浏览器菜单","ブラウザのメニューを開きます","브라우저 메뉴 열기","Open the browser menu"][i],
      choose:["選「安裝應用程式」或「加到主畫面」","选“安装应用”或“添加到主屏幕”","「アプリをインストール」か「ホーム画面に追加」を選びます","앱 설치 또는 홈 화면에 추가 선택","Select Install app or Add to Home Screen"][i],
      settings:["打開設定","打开设置","設定を開く","설정 열기","Open settings"][i],
      data:["資料與儲存","数据与存储","データと保存","데이터와 저장","Data & storage"][i],
      backup:["主畫面版和瀏覽器可能各自儲存資料。請先在原本的瀏覽器「備份到檔案」，再到主畫面版「從備份還原」。","主屏幕版和浏览器可能各自存储数据。请先在原来的浏览器“备份到文件”，再到主屏幕版“从备份还原”。","保存先が別の場合があります。元のブラウザで「ファイルにバックアップ」を選び、ホーム画面版で「バックアップから復元」を選びます。","저장 공간이 다를 수 있어요. 기존 브라우저에서 ‘파일로 백업’을 선택하고 홈 화면 앱에서 ‘백업에서 복원’을 선택하세요.","Browser and Home Screen storage may be separate. Choose “Back up to a file” in the original browser, then “Restore from backup” in the Home Screen app."][i],
    };
  }
  function copyURL() {
    const u=pageURL(), target=instSheet || instCard, t=installWords();
    function finish(fallback) {
      if (!target || !target.isConnected || target!==(instSheet||instCard)) return;
      const manual=target.querySelector(".wos-inst-fallback");
      if (!fallback || legacyCopy(u)) { manual?.remove(); toastI(t.copied); return; }
      // A failed clipboard permission needs a selectable URL that doesn't
      // time out. Never include the query, room identifier or fragment.
      const note=manual || document.createElement("p");
      note.className="wos-inst-fallback";
      note.setAttribute("role","status");
      if (!manual) target.querySelector('[data-i="copy"]')?.after(note);
      const link=document.createElement("bdi");
      link.dir="ltr"; link.textContent=u;
      note.replaceChildren(t.fallback+" ",link);
      note.scrollIntoView({block:"nearest"});
    }
    try {
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(u).then(()=>finish(false),()=>finish(true));
        return;
      }
    } catch { /* Try a local selection with the same gesture. */ }
    finish(true);
  }
  function legacyCopy(u) {
    const t=document.createElement("textarea"), prior=document.activeElement;
    try {
      t.value=u; t.readOnly=true; t.style.cssText="position:fixed;left:-9999px;top:0";
      document.body.append(t);
      t.select(); t.setSelectionRange(0,u.length);
      return document.execCommand("copy");
    } catch { return false; }
    finally {
      t.remove();
      try { if (prior?.isConnected) prior.focus({preventScroll:true}); } catch {}
    }
  }
  function toastI(msg) {
    const box = instSheet || instCard;
    if (!box) { toast(msg); return; }
    let t = box.querySelector(".wos-inst-toast");
    if (!t) { t = document.createElement("div"); t.className = "wos-inst-toast"; t.setAttribute("role", "status"); box.append(t); }
    t.textContent = msg; t.classList.add("on");
    clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("on"), 2600);
  }
  function stepsHTML(env,t) {
    const steps=(...items)=>'<ol class="wos-inst-steps">'+items.map((item,i)=>
      `<li><b>${i+1}</b><span>${item}</span></li>`).join("")+"</ol>";
    const copy=`<button type="button" class="wos-inst-btn" data-i="copy">${t.copy}</button>`;
    if (env.standalone) return `<p class="wos-inst-ok">${HOME_I}<span>${t.installedNote}</span></p>`;
    if (env.inApp) {
      const browser=env.android?"Chrome":"Safari";
      return `<p class="wos-inst-warn">${env.app} · ${t.browser} ${browser}</p>`+
        steps(`<i>${DOTS_I}</i> ${t.instead}`,env.android?t.choose:
          `${t.share} <i>${SHARE_I}</i> → ${t.title} <i>${ADD_I}</i> → ${t.add}`,t.icon)+copy;
    }
    if (env.ios) {
      const where=env.ipad && !env.iosOther ? t.top : t.near;
      return steps(`${t.share} <i>${SHARE_I}</i> · ${where}`,`${t.title} <i>${ADD_I}</i>`,t.add+" · "+t.icon)+
        `<p class="wos-inst-tip">${t.tip}</p>`+copy;
    }
    if (env.prompt) return `<button type="button" class="wos-inst-btn p" data-i="prompt">${t.install}</button>`;
    if (env.android) return steps(t.menu+" ⋮",t.choose,t.icon);
    return steps(t.browser+" Safari (iPhone, iPad) / Chrome (Android)",t.choose)+copy;
  }
  function installGuide() {
    if (instSheet || !layer) return;
    if (instCard) closeInstall(true);
    const env=installEnv(), el=document.createElement("div"), t=installWords(el);
    el.className="wos-inst-wrap wos-install";
    el.innerHTML=`<button type="button" class="wos-inst-scrim" data-i="close" tabindex="-1" aria-label="${t.close}"></button>`+
      `<section class="wos-inst-sheet" role="dialog" aria-modal="true" aria-labelledby="wos-inst-h"><i class="wos-inst-grab" aria-hidden="true"></i>`+
      `<header>${promptIcon(52)}<div><h2 id="wos-inst-h">${t.title}</h2><p>${env.standalone?t.added:t.lead}</p></div>`+
      `<button type="button" class="wos-inst-x" data-i="close" aria-label="${t.close}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>`+
      stepsHTML(env,t)+
      (env.ios || env.standalone ? `<div class="wos-inst-data"><b>${t.data}</b><span>${t.backup}</span><button type="button" class="wos-inst-link" data-i="settings">${t.settings}</button></div>` : "")+
      `<button type="button" class="wos-inst-done" data-i="close">${t.done}</button></section>`;
    el.addEventListener("click",onInstClick);
    el.addEventListener("keydown",e=>{ if (e.key==="Escape") { e.stopPropagation(); closeInstall(); } });
    layer.append(el);
    instSheet=el;
    revealSheet(el,()=>instSheet===el);
  }
  function onInstClick(e) {
    if (e.currentTarget?.inert) return;
    const b = e.target.closest("[data-i]");
    if (!b) return;
    const k = b.getAttribute("data-i");
    if (k === "close") closeInstall();
    else if (k === "copy") copyURL();
    else if (k === "more") { installGuide(); }
    else if (k === "never") { try { localStorage.setItem(INSTALL_KEY, "off"); } catch { /* 略過 */ } closeInstall(); }
    else if (k === "settings") { closeInstall(); nav(urlOf("Settings")+"#device", {}); }
    else if (k === "prompt") doPrompt();
  }
  function doPrompt() {
    const ev=installEvt, target=instSheet || instCard;
    const current=()=>target && target===(instSheet || instCard);
    const fallback=()=>{ if (current()) toastI(installWords().choose); };
    if (!ev) { fallback(); return; }
    installEvt=null;
    // A prompt can be declined by the browser before userChoice settles.
    // Observe both promises, and don't close a later, unrelated sheet.
    try {
      Promise.all([ev.prompt(),ev.userChoice]).then(([result,choice])=>{
        if ((choice || result)?.outcome!=="accepted") return;
        try { localStorage.setItem(INSTALL_KEY,"done"); } catch {}
        if (current()) closeInstall();
      }).catch(fallback);
    } catch { fallback(); }
  }
  function closeInstall(now) {
    for (const el of [instSheet, instCard]) {
      if (!el) continue;
      dismissSheet(el, now);
    }
    instSheet = null; instCard = null;
    homeHints();
  }
  // 小卡：只在瀏覽器裡（不是主畫面版）、手機或平板、第一次進到主畫面時出現一次
  function maybeInstallHint() {
    if (instT || instCard || instSheet || betaEl) return;
    const env=installEnv();
    if (env.standalone) {
      installClosed=true;
      try { if (!localStorage.getItem(INSTALL_KEY)) localStorage.setItem(INSTALL_KEY,"done"); } catch {}
      return;
    }
    if (!env.ios && !env.android && !env.inApp) { installClosed=true; return; }
    try { if (localStorage.getItem(INSTALL_KEY)) { installClosed=true; return; } } catch { return; }
    instT=setTimeout(function tryHint(){
      instT=0;
      if (!canOffer()) return;
      if (!offerClosed && betaDue()) { maybeBeta(); return; }
      try { if (localStorage.getItem(INSTALL_KEY)) return; } catch { return; }
      const e2 = installEnv();
      const el = document.createElement("div");
      el.className = "wos-inst-card";
      el.setAttribute("role", "dialog");
      const t=installWords(el);
      el.setAttribute("aria-label",t.title);
      const msg=e2.inApp?t.browser+" "+(e2.android?"Chrome":"Safari"):t.lead;
      el.innerHTML=`${promptIcon(40)}<p><b>${t.title}</b><span>${msg}</span></p>`+
        `<button type="button" class="wos-inst-go" data-i="more">${e2.android && e2.prompt && !e2.inApp?t.install:t.steps}</button>`+
        `<button type="button" class="wos-inst-cx" data-i="close" aria-label="${t.close}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button>`;
      el.addEventListener("click", (ev) => {
        const b = ev.target.closest("[data-i]");
        if (b && b.getAttribute("data-i") === "more" && e2.android && installEvt && !e2.inApp) { doPrompt(); return; }
        onInstClick(ev);
      });
      layer.append(el);
      instCard = el;
      installClosed=true;
      try { localStorage.setItem(INSTALL_KEY,"shown"); } catch {}
      revealSheet(el);
      // Do not dismiss an installation hint while a keyboard or pointer
      // user is reading it. Re-arm only once they have left the card.
      let hover=false;
      const arm=()=>{
        clearTimeout(el._t);
        if (instCard!==el || hover || el.contains(document.activeElement)) return;
        el._t=setTimeout(()=>{if (instCard===el) closeInstall();},16000);
      };
      el.addEventListener("focusin",()=>clearTimeout(el._t));
      el.addEventListener("focusout",()=>queueMicrotask(arm));
      el.addEventListener("pointerenter",e=>{if (e.pointerType==="mouse"){hover=true;arm();}});
      el.addEventListener("pointerleave",()=>{hover=false;arm();});
      el.addEventListener("keydown",e=>{if(e.key==="Escape"){e.stopPropagation();closeInstall();}});
      arm();
    }, 4200);
  }

  // ---------- 內測歡迎卡：登入後第一次回到主畫面時跳一次（每台裝置一次，關掉就不再出現；warmth.beta.welcome.v1） ----------
  // 只在內測期間（yw-diag.js 的 CHANNEL＝"beta"）。開場、登入、開機遮罩、別的 App、通話、加入主畫面的提示、官方公告都讓它先；
  // 官方公告（yw-notice.js）登入後會先決定要不要跳，這張等它決定好再看（等不到就 20 秒後照跳，例如沒有官方後端時）。
  const BETA_KEY = "warmth.beta.welcome.v1";
  let betaT = 0, betaEl = null, betaClear = 0;
  const GUIDE_KEY = "warmth.guide.offer.v1";   // 新手引導的邀請：登入後第一次回到主畫面跳一次（所有版本，不只內測）；看過引導也算
  const isBeta = () => { try { return !!window.YWDiag && window.YWDiag.channel === "beta"; } catch { return false; } };
  const betaDue = () => { try { return (isBeta() && !localStorage.getItem(BETA_KEY)) || !(localStorage.getItem("warmth.intro.guide.v1") || localStorage.getItem(GUIDE_KEY) || localStorage.getItem("warmth.guide.done.v1") || hasChatLesson()); } catch { return false; } };
  function hasChatLesson() {
    try {
      const record=JSON.parse(localStorage.getItem("warmth.local.first-chat") || "null");
      return !!record && typeof record.attempt==="string" && (record.skipped===true ||
        record.pending===true || Number.isSafeInteger(record.done) && record.done>0);
    } catch { return false; }
  }
  function maybeBeta() {
    if (betaT || betaEl) return;
    betaT=setTimeout(function tryBeta(){
      betaT=0;
      if (!canOffer() || !betaDue()) return;
      let pending=false;
      try { pending=!!window.YWNotice && window.YWNotice.autoPending!==false && !sessionStorage.getItem("warmth.notice.shown"); }
      catch { /* session storage unavailable */ }
      // The notice controller wakes us after it decides. A single timer
      // also covers slow or offline installations using an older controller.
      if (pending && !betaClear) { betaClear=Date.now(); betaT=setTimeout(tryBeta,20000); return; }
      betaClear=0;
      betaSheet();
    },3500);
  }
  const shellLanguages = ["zh-Hant", "zh-Hans", "ja", "ko", "en"];
  // 跟 os/i18n.js 同一套：存過的語言 → 瀏覽器的語言 → 繁中
  const shellLocale = (c) => { c = String(c || "").trim(); if (shellLanguages.includes(c)) return c; const l = c.toLowerCase(); return /^zh[-_]?(hans|cn|sg)/.test(l) || l === "zh" ? "zh-Hans" : /^zh[-_]?(hant|tw|hk|mo)/.test(l) ? "zh-Hant" : /^ja/.test(l) ? "ja" : /^ko/.test(l) ? "ko" : /^en/.test(l) ? "en" : ""; };
  const shellLanguageIndex = () => {
    let l = ""; try { l = shellLocale(localStorage.getItem("warmth.lang")); } catch { l = ""; }
    if (!l) { try { for (const c of navigator.languages || [navigator.language || ""]) { l = shellLocale(c); if (l) break; } } catch { l = ""; } }
    const i = shellLanguages.indexOf(l); return i < 0 ? 0 : i;
  };
  function chatWelcome(el) {
    const lang=shellLanguageIndex();
    el.lang=shellLanguages[lang];
    const [title,intro,send,cost,help,chat,start,later,close]=[
      ["歡迎來到餘溫","跟小助手聊 9 句，認識餘溫。","訊息已經填好了，按「發送」就能繼續。","使用固定劇本，不呼叫 AI、不扣虹幣。","隨時可以跳過，之後在「我的 › 幫助與關於」繼續或重看。","先去聊天","開始新手引導","先逛逛，晚點再看","關閉"],
      ["欢迎来到余温","跟小助手聊 9 句，认识余温。","消息已经填好了，按「发送」就能继续。","使用固定剧本，不调用 AI、不扣虹币。","随时可以跳过，之后在「我的 › 帮助与关于」继续或重看。","先去聊天","开始新手引导","先逛逛，晚点再看","关闭"],
      ["WARMTH へようこそ","ガイドと9回やり取りして使い方を学びましょう。","文は入力済みです。「送信」を押すだけで進めます。","あらかじめ用意した会話です。AI も虹コインも使いません。","いつでもスキップできます。「マイ › ヘルプと情報」から再開できます。","チャットへ","ガイド開始","あとで見る","閉じる"],
      ["WARMTH에 오신 것을 환영합니다","도우미와 아홉 번의 대화로 사용법을 익혀 보세요.","메시지는 미리 입력되어 있어요. ‘보내기’만 누르면 돼요.","미리 작성한 대화라서 AI를 호출하거나 무지개 코인을 쓰지 않아요.","언제든지 건너뛰고 ‘나 › 도움말과 정보’에서 다시 볼 수 있어요.","채팅 열기","시작하기","나중에 보기","닫기"],
      ["Welcome to WARMTH","Learn the basics in nine messages.","Each message is ready. Tap Send to continue.","The replies are scripted. No AI requests or Rainbow Coins are used.","Skip anytime. Resume or replay in Me › Help & About.","Open chat","Start tutorial","Explore on my own","Close"]
    ][lang];
    return (
      `<button type="button" class="wos-inst-scrim" tabindex="-1" data-b="close" aria-label="${close}"></button>` +
      `<section class="wos-inst-sheet" role="dialog" aria-modal="true" aria-labelledby="wos-beta-h"><i class="wos-inst-grab" aria-hidden="true"></i>` +
      `<header>${promptIcon(52)}<div><h2 id="wos-beta-h">${title}</h2><p>${intro}</p></div>` +
      `<button type="button" class="wos-inst-x" data-b="close" aria-label="${close}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>` +
      `<ol class="wos-inst-steps"><li><b>1</b><span>${send}</span></li>` +
      `<li><b>2</b><span>${cost}</span></li>` +
      `<li><b>3</b><span>${help}</span></li></ol>` +
      `<div class="wos-beta-acts"><button type="button" class="wos-inst-btn" data-b="chat">${chat}</button><button type="button" class="wos-inst-btn p" data-b="tour">${start}</button></div>` +
      `<button type="button" class="wos-beta-skip" data-b="close">${later}</button></section>`);
  }
  function betaSheet() {
    if (betaEl || !layer) return;
    const el = document.createElement("div");
    el.className = "wos-inst-wrap wos-beta";
    let beta=false;
    try { beta=isBeta() && !localStorage.getItem(BETA_KEY); } catch { return; }
    el.innerHTML = !beta ? chatWelcome(el) : `<button type="button" class="wos-inst-scrim" tabindex="-1" data-b="close" aria-label="關閉"></button>` +
      `<section class="wos-inst-sheet" role="dialog" aria-modal="true" aria-labelledby="wos-beta-h"><i class="wos-inst-grab" aria-hidden="true"></i>` +
      `<header>${promptIcon(52)}<div><h2 id="wos-beta-h">歡迎來試餘溫內測版</h2><p>謝謝你願意先用用看</p></div>` +
      `<button type="button" class="wos-inst-x" data-b="close" aria-label="關閉"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>` +
      `<ol class="wos-inst-steps">` +
      `<li><b>1</b><span>這是還在做的版本：有些功能還沒接好，也可能出錯。</span></li>` +
      `<li><b>2</b><span>遇到問題，到「設定」最上面按「回報問題」，會自動附上版本和你剛剛在的畫面。</span></li>` +
      `<li><b>3</b><span>這次想請你試什麼、哪些是已經知道的問題，都寫在「內測說明」。</span></li></ol>` +
      `<div class="wos-beta-acts"><button type="button" class="wos-inst-btn" data-b="report">回報問題</button><button type="button" class="wos-inst-btn" data-b="guide">內測說明</button><button type="button" class="wos-inst-btn p" data-b="tour">新手引導</button></div>` +
      `<button type="button" class="wos-beta-skip" data-b="close">知道了，先逛逛</button></section>`;
    const close = () => {
      if (betaEl !== el) return;
      try { if (isBeta()) localStorage.setItem(BETA_KEY, String(Date.now())); localStorage.setItem(GUIDE_KEY, String(Date.now())); } catch { /* 存不了：這次關掉就好 */ }
      betaEl = null;
      offerClosed=true;
      dismissSheet(el);
      homeHints();
    };
    el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-b]");
      if (!b) return;
      const k = b.getAttribute("data-b");
      close();
      if (k === "report") nav(urlOf("Feedback") + "#bug", {});
      else if (k === "guide") nav(urlOf("Beta"), {});
      else if (k === "tour") { const T = window.YWTutorial; if (T?.startChat) T.startChat(); else nav(urlOf("FirstChat"), {}); }
      else if (k === "chat") nav(urlOf("Main"), {});
    });
    el.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } });
    layer.append(el);
    betaEl = el;
    revealSheet(el, () => betaEl === el);
  }

  // ---------- 版面：手機、平板、電腦都滿版 ----------
  // 平板／電腦以前是「置中的手機比例卡片」，橫拿時只剩中間一小條；現在整個螢幕都是畫面，
  // 每個 App 自己把設計稿加寬（os/bridge.js 的 sizing()，比例照螢幕高度）。s 和 bridge.js 算法一樣。
  // 真正看得到的高度：手機瀏覽器的 100vh／innerHeight 可能把網址列、底部工具列、鍵盤蓋住的部分也算進去，
  // 有 visualViewport 就用它（外殼層 #wos-layer 的高度、位置也跟著它，見 warmth-os.css 的 --wos-app-h）
  // 捏合縮放改變可視範圍，不應縮短應用畫布或將瀏覽器平移當成鍵盤位移。
  function magnified(vv) { return vv?.scale > 1.001; }
  function viewH() {
    const vv = window.visualViewport, ih = window.innerHeight || 844;
    return vv && vv.height > 0 ? Math.min(ih, Math.round(vv.height * (magnified(vv) ? vv.scale : 1))) : ih;
  }
  function syncViewH() {
    // Take both visual-viewport measurements before invalidating styles.
    const vv = window.visualViewport, hs = document.documentElement.style;
    const h = viewH(), top = (vv && !magnified(vv) ? Math.max(0, Math.round(vv.offsetTop)) : 0) + "px";
    document.documentElement.classList.toggle("wos-magnified", magnified(vv));
    if (hs.getPropertyValue("--wos-app-h") !== h + "px") hs.setProperty("--wos-app-h", h + "px");
    if (hs.getPropertyValue("--wos-app-top") !== top) hs.setProperty("--wos-app-top", top);
    return h;
  }
  // Width-only decisions must not read visualViewport.height. After a
  // theme or window style change that read can synchronously lay out Home.
  function viewportWidth() { return window.innerWidth || 390; }
  // The fixed layer spans the layout viewport. Use its last applied
  // width for breakpoints. A fresh clientWidth / innerWidth after every
  // window class change forces synchronous style and layout work.
  let layoutWidth = 0;
  function tabletWidth() { return (layoutWidth || viewportWidth()) >= 600; }
  function geom(H = viewH()) {
    const W = window.innerWidth || 390;
    if (W < 600) return { x: 0, y: 0, w: W, h: H, s: W / 390, r: 0, tablet: false };
    const s = clamp(H / 844, Math.min(1, H / 640), 1.5);
    return { x: 0, y: 0, w: W, h: H, s, r: 0, tablet: true };
  }
  // 電腦／平板有自己版面的畫面：視窗不再是放大的手機，而是整張桌面大的卡片
  const WIDE = new Set(["Connect","Flow"]);
  function wideGeom(H=viewH()) {
    const W = window.innerWidth || 390;
    const m = Math.round(clamp(Math.min(W, H) * 0.024, 12, 28));
    const w = Math.min(W - m * 2, 1240), h = H - m * 2;
    return { x: Math.round((W - w) / 2), y: Math.round((H - h) / 2), w, h, r: 26 };
  }
  const WVARS = ["--wx", "--wy", "--ww", "--wh", "--wr", "--ds"];
  function sizeWin(w,height) {                   // 每個視窗自己的大小；沒設就跟著整層的（手機比例卡片）
    if (!w || !w.el) return;
    const big = WIDE.has(w.page) && (window.innerWidth || 0) >= 600;
    const st = w.el.style;
    if (!big) { WVARS.forEach((k) => st.removeProperty(k)); w.el.classList.remove("wos-wide"); return; }
    const g = wideGeom(height);
    st.setProperty("--wx", g.x + "px"); st.setProperty("--wy", g.y + "px");
    st.setProperty("--ww", g.w + "px"); st.setProperty("--wh", g.h + "px");
    st.setProperty("--wr", g.r + "px"); st.setProperty("--ds", "1");
    w.el.classList.add("wos-wide");
  }

  function layout() {
    if (!layer) return;
    const width=viewportWidth(),height=syncViewH(),st=layer.style;
    layoutWidth = width;
    // Safari can send both window and visualViewport events for one frame.
    // Apply the visible offset synchronously, but don't size the stack twice.
    if (st.getPropertyValue("--ww")===width+"px") {
      if (st.getPropertyValue("--wh")===height+"px") return;
      // A phone keyboard changes only the inherited height. Its input and
      // list receive the native viewport size together, without a second
      // tween or touching hidden apps, desktop artwork and switcher buttons.
      if (width<600 && !tiles.length && !dreamFront && !switcherOpen() &&
          wins.length>1 && wins[0].el.classList.contains("hid")) {
        st.setProperty("--wh",height+"px");
        return;
      }
    }
    fitTiles();
    const g = geom(height);
    st.setProperty("--wx", g.x + "px"); st.setProperty("--wy", g.y + "px");
    st.setProperty("--ww", g.w + "px"); st.setProperty("--wh", g.h + "px");
    st.setProperty("--wr", g.r + "px"); st.setProperty("--ds", String(g.s));
    layer.classList.toggle("wos-tab", g.tablet);
    if (booted) syncDream();
    const hs = html.style;
    hs.setProperty("--wos-x", g.x + "px"); hs.setProperty("--wos-y", g.y + "px");
    hs.setProperty("--wos-w", g.w + "px"); hs.setProperty("--wos-s", String(g.s));

    wins.forEach(w=>sizeWin(w,height));
    // 轉成寬螢幕（平板橫放、分割畫面拉寬）：手機的多工切換器收起來，「最近」小鍵也跟著藏起來
    if (switcherOpen() && !phoneWide()) switcherUI.close(true);
    recentsChanged();
  }

  function build() {
    if (layer) return;
    layer = document.createElement("div");
    layer.id = "wos-layer";
    layer.hidden = true;

    pill = document.createElement("button");
    pill.type = "button";
    pill.className = "wos-pill";
    pill.hidden = true;
    pill.innerHTML = ICON + "<span>回桌面</span>";
    pillLabel();
    pill.addEventListener("click", () => leaveLegacy());

    document.body.append(layer, pill);
    layout();
    window.addEventListener("resize", layout);
    // 網址列收合、轉向、鍵盤彈出：visualViewport 的大小會變，但 window 的 resize 不一定會發
    window.addEventListener("orientationchange", () => setTimeout(layout, 250));
    if (window.visualViewport) {
      const vv = window.visualViewport;
      vv.addEventListener("resize", () => {
        // 縮放中畫布高度沒變時略過桌面和所有視窗的排版。
        if (magnified(vv) && html.style.getPropertyValue("--wos-app-h") === viewH() + "px") syncViewH();
        else layout();
      });
      vv.addEventListener("scroll", syncViewH);
    }
  }

  // ---------- 開場層：開場動畫在手機主畫面上面播，播完淡出、手機浮上來；平板上留在手機後面當背景 ----------
  // 手機的動態桌布：桌布是開場主題的那張時，開場層不收掉，留在主畫面後面繼續動（.wall），主畫面的底變透明（html.wos-livewall）；
  // 點桌布空白處的觸控轉給場景（wallTouch）。App 蓋滿主畫面時暫停，蓋超過 90 秒就先收掉，回主畫面再接上（中間看到的是靜態桌布）
  let dream = null, dreamFrame = null, dreamFront = false, dreamLive = false, idleT = 0, holdLive = false;
  const DREAM_NIGHT = { abyss: "#010208", vapor: "#180E26", christmas: "#05070B", valentine: "#120908", gothic: "#060407", amethyst: "#09070F" };
  const LIVE_KEY = "warmth.livewall";
  let artwork = null, artLoading = false, artEnabled = false;
  function loadArtwork() {
    if (!layer || artLoading || window.YWIdn?.isCurrent?.() === false) return;
    if (artwork) { artwork.sync(); return; }
    try { if (!localStorage.getItem("warmth.home.scenes.v1")) return; } catch { return; }
    artLoading = true;
    // This module can only paint an offline visual composition. Opening the
    // home screen never imports the editor, accesses a model or reads drafts.
    import("./theme-studio/desktop.mjs").then(({ desktop }) => {
      if (!layer || window.YWIdn?.isCurrent?.() === false) return;
      artwork = desktop({ layer,
        motion: () => visible && !busy && wins.length === 1 && !dreamFront && liveOn(),
        onChange: enabled => { artEnabled = enabled; syncDream(); }
      });
      artwork.sync();
    }).catch(() => { /* Keep the existing wallpaper when optional resources are unavailable. */ })
      .finally(() => { artLoading = false; });
  }
  addEventListener("warmth:home-scene", loadArtwork);
  addEventListener("wos:shell-visible", () => { if (visible && !artwork) loadArtwork(); });
  addEventListener("online", () => { if (visible && !artwork) loadArtwork(); });
  addEventListener("storage", e => {
    if ((!e.key || e.key === "warmth.home.scenes.v1") && !artwork) loadArtwork();
  });
  const LIVE_AUTO = "warmth.livewall.auto";   // 這台裝置畫不動動態桌布時自動記下 "off"（watchWall）；自己再打開（LIVE_KEY＝"on"）就以自己選的為準
  // 動態桌布開著：沒有自己關掉、沒開省電模式；裝置要求減少動態效果時預設關（開場設定裡關掉「減少動態效果」或自己打開就照開）
  // Only probe once, on idle, for automatic wallpaper. Respect an explicit
  // choice without creating a second graphics context. Never store the GPU name.
  let fallbackGraphics = false, graphicsChecked = false;
  function probeWallpaper() {
    if (graphicsChecked || liveForced()) return;
    graphicsChecked = true;
    let gl;
    try {
      let cached;
      try { cached = JSON.parse(sessionStorage.getItem("warmth.3d.gpu")); } catch {}
      if (typeof cached?.soft === "boolean" && typeof cached.ok === "boolean") {
        fallbackGraphics = !cached.ok || cached.soft;
        return;
      }
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      gl = canvas.getContext("webgl2",{failIfMajorPerformanceCaveat:true,powerPreference:"low-power"});
      if (!gl) { fallbackGraphics = true; return; }
      const info=gl.getExtension("WEBGL_debug_renderer_info");
      const renderer=String(gl.getParameter(info?.UNMASKED_RENDERER_WEBGL || gl.RENDERER));
      fallbackGraphics = /swiftshader|llvmpipe|softpipe|software rasterizer|microsoft basic render/i.test(renderer);
    } catch { fallbackGraphics = true; }
    finally { try { gl?.getExtension("WEBGL_lose_context")?.loseContext(); } catch {} }
  }
  // Never permanently change the user's choice on a GL context failure.
  // Allow one idle retry per minute, then wait for a deliberate new choice.
  let lastWallLoss = -Infinity, wallUnavailable = false;
  function resetWallLoss() {
    lastWallLoss = -Infinity;
    wallUnavailable = false;
  }
  function stillPreferred() {
    const fluid = window.WarmthFluid;
    return wallUnavailable || document.hidden || reduced() || fluid?.config.mode === "eco" ||
      (fluid?.policy.lowQuality && !fluid?.policy.adaptive);
  }
  function automaticStill() {
    const profile=window.WarmthFluid?.policy;
    // An explicitly enabled wallpaper bypasses this check. Keep lightweight
    // custom artwork independent from automatic 3D scene creation.
    return fallbackGraphics || liteDevice() || !!profile?.lowQuality ||
      (!artEnabled && !!profile?.pauseAutoWall);
  }
  function liveOn() {
    let v = null, low = false, auto = null;
    try { v = localStorage.getItem(LIVE_KEY); low = localStorage.getItem("warmth.lowpower") === "1"; auto = localStorage.getItem(LIVE_AUTO); } catch { /* 略過 */ }
    if (v === "off" || low || stillPreferred()) return false;
    if (v === "on") return true;
    if (auto === "off" || automaticStill()) return false;   // 量過畫不動，或低階裝置／省流量：不自動載（自己打開就照自己的）
    return !reduced() || introSettings().reduce === false;
  }
  function liveForced() { try { return localStorage.getItem(LIVE_KEY) === "on"; } catch { return false; } }
  function wallIsDream() {   // 主畫面的桌布還是開場主題的那張（自己選了別的桌布就不用動態的）
    try { const w = JSON.parse(localStorage.getItem("warmth.wallpaper") || "null"); return !!(w && w.id === "dream:" + dreamTheme()); } catch { return false; }
  }
  const liveWall = () => !!layer && !artEnabled && !tabletWidth() && liveOn() && wallIsDream();
  const INTRO_AUTO = "warmth.intro.auto";   // 這台裝置播不動開場時自動記下 "off"（watchOpening）；自己在設定裡再選一次開場長度（setIntro）就清掉
  const INTRO_MISS = "warmth.intro.miss";   // 開場頁連續幾次沒載出來
  function introAutoOff() { try { return localStorage.getItem(INTRO_AUTO) === "off"; } catch { return false; } }
  const INTRO_PICK = "warmth.intro.pick";   // 自己在設定裡選過開場長度（setIntro）：之後不看裝置條件，照自己選的
  // 這台裝置多半播不動、或不該花流量載 3D 開場（約 2 MB，另有音樂）：記憶體 4 GB 以下、開了省流量、或網路是 2G／3G
  function liteDevice() {
    try {
      const n = navigator, c = n.connection || n.mozConnection || n.webkitConnection;
      if (window.WarmthFluid?.policy?.dataSaver || window.WarmthFluid?.policy?.lowMemory) return true;
      if (typeof n.deviceMemory === "number" && n.deviceMemory <= 4) return true;
      if (c && (c.saveData || /(^|-)(2g|3g)$/.test(c.effectiveType || ""))) return true;
    } catch { /* 略過 */ }
    return false;
  }
  function introLite() { try { return !localStorage.getItem(INTRO_PICK) && liteDevice(); } catch { return false; } }
  function introDue() {   // 這個分頁還沒播過開場（或剛從登入頁銜接過來）
    try {
      const ss = sessionStorage;
      if (introAutoOff() || introLite()) return false;
      if (ss.getItem("warmth.intro.handoff")) return true;
      if (ss.getItem("warmth.intro.session")) return false;
      return introSettings().intro !== "off";
    } catch { return false; }
  }
  function dreamFrameEl(front) {
    const fr = document.createElement("iframe");
    fr.className = "wos-opening-frame";
    fr.title = "開場";
    fr.allow = "autoplay; fullscreen";
    // 平板背景用場景自己的自動畫質（iPad 是 medium、畫不動會自己往下降）：強制 low 會讓景深與柔光變薄、月亮坑洞變硬，
    // 失去夢境的霧感；省電改由「App 開著時停畫」與「主畫面露出、停手後才載」負責
    fr.src = urlOf(dreamTheme() === "amethyst" ? "Amethyst" : "Abyss");   // 紫晶之心是自己一頁，其他五個主題在 Abyss.html
    return fr;
  }
  // 平板的背景：自己關掉動態桌布或開了流暢優先（省電）時不載 3D 場景，放這個主題的靜態圖（只看使用者自己的選擇，減少動態效果的既有行為不變）
  function tabletStill() {
    if (artEnabled) return true;
    let v = null, low = false;
    let auto = null;
    try { v = localStorage.getItem(LIVE_KEY); low = localStorage.getItem("warmth.lowpower") === "1"; auto = localStorage.getItem(LIVE_AUTO); } catch { /* 略過 */ }
    return v === "off" || low || stillPreferred() || (v !== "on" && (auto === "off" || automaticStill()));
  }
  // 手機的動態桌布（沒有開場要播時）也一樣：不在開機時跟主畫面一起載，等主畫面好了、停手、閒下來才載，這段時間是靜態桌布。
  // 平板的背景場景很重（載入時主執行緒會整段卡住），所以不跟使用者搶：
  // 只在主畫面真的露出來（沒開著 App、沒在轉場）、使用者停手 DREAM_QUIET 毫秒（開機時從主畫面出現起算）、主執行緒也閒下來時才載；
  // 開著 App 就先不載，回到主畫面再排。開機時另外先等主畫面回報就緒。這段時間背景是靜態主題圖（paintStill）
  const DREAM_QUIET = 4000;
  let dreamArmT = 0, dreamGo = false, lastPoke = 0;
  const poke = () => { lastPoke = Date.now(); };
  addEventListener("pointerdown", poke, { capture: true, passive: true });
  addEventListener("keydown", poke, { capture: true, passive: true });
  function armDream() {
    if (!wins[0]?.ready || dreamArmT || dream || document.hidden) return;
    dreamArmT = setTimeout(checkDream, 500);
  }
  function dreamQuiet() { return booted && wins.length === 1 && wins[0].ready && busy === 0 && !dreamFront && Date.now() - lastPoke >= DREAM_QUIET && !document.getElementById("ywn"); }   // 公告開著時也不載（正要按「我知道了」）
  function checkDream() {
    dreamArmT = 0;
    if (dream || !layer || (tabletWidth() ? tabletStill() : !liveWall())) return;
    if (!booted) { dreamArmT = setTimeout(checkDream, 1200); return; }
    if (wins.length !== 1 || !wins[0].ready) return;   // 回到主畫面或收到就緒回報時再排
    if (!dreamQuiet()) { dreamArmT = setTimeout(checkDream, Math.max(500, DREAM_QUIET - (Date.now() - lastPoke))); return; }
    const go = () => {
      dreamArmT = 0;
      if (dream) return;
      if (!dreamQuiet()) { armDream(); return; }   // 等的這段時間又被點了、或開了 App
      // The idle callback can arrive before a busy home paints two frames.
      // Give the bounded opening sample its verdict before allocating GL.
      if (document.hidden || (tabletWidth() ? tabletStill() : !liveWall())) return;
      if (!liveForced() && window.WarmthFluid?.checkingHome) { armDream(); return; }
      probeWallpaper();
      window.WarmthFluid?.software?.(fallbackGraphics);
      dreamGo = true;
      try { syncDream(); } finally { dreamGo = false; }
    };
    dreamArmT = -1;   // 等主執行緒閒下來
    if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 5000 }); else setTimeout(go, 800);
  }
  // 靜態主題圖（平板背景）：場景還沒載、還沒畫出第一格、或不載場景時鋪在場景前面；場景畫出來就淡掉
  let still = null;
  function paintStill() {
    const want = !!layer && !artEnabled && tabletWidth() && !dreamFront && (!dream || !dreamLive);
    if (want) {
      // 平板專用的靜態圖：從平板上的背景場景直接截的（直向、橫向各一張），月亮與花的位置、亮度跟場景一樣，淡出換場時不會跳
      const th = dreamTheme(), key = th + (innerWidth > innerHeight ? "-tab-l" : "-tab");
      if (!still) { still = document.createElement("div"); still.className = "wos-stillwall"; still.setAttribute("aria-hidden", "true"); }
      if (still.dataset.th !== key) { still.dataset.th = key; still.style.backgroundImage = 'url("' + OS_BASE + "dream-wall/" + key + '.webp")'; }
      still.classList.remove("gone");
      if (dream) { if (still.previousSibling !== dream) dream.after(still); }
      else if (layer.firstChild !== still) layer.insertBefore(still, layer.firstChild);
    } else if (still && still.isConnected && !still.classList.contains("gone")) {
      const el = still;
      el.classList.add("gone");
      setTimeout(() => { if (el.classList.contains("gone")) el.remove(); }, reduced() ? 0 : 900);
    }
  }
  function makeDream(front) {
    if (dream || !layer) return;
    dream = document.createElement("div");
    // .wall 要在 iframe 載入前就加上：開場層一開始就用桌布的視角、不出聲
    dream.className = "wos-opening" + (front ? " front" : liveWall() ? " wall" : "");
    dream.setAttribute("aria-label", "開場");
    const fr = dreamFrameEl(front);
    dream.appendChild(fr);
    layer.insertBefore(dream, layer.firstChild);
    dreamFrame = fr;
    dreamFront = !!front;
    dreamLive = false;
    if (front) { html.classList.add("wos-dreaming"); watchOpening(); }
  }
  function dropDream() {
    if (!dream) return;
    stopOpening();
    clearTimeout(idleT); idleT = 0;
    stopWallWatch();
    // Detach the old surface without adding a child navigation to the back stack.
    dream.remove();
    dream = null; dreamFrame = null; dreamFront = false; dreamLive = false;
    paintLive();
  }
  // 換主題、WebGL 被收回：換一個新的 iframe 重新載入場景（載好之前主畫面先顯示靜態桌布；舊的那頁收掉前回報的 live 不算）
  function reloadDream() {
    if (!dream || !dreamFrame || dreamFront) return;
    dreamLive = false;
    paintLive();
    try { sessionStorage.setItem("warmth.intro.session", "1"); } catch { /* 略過 */ }
    stopWallWatch();
    const old = dreamFrame, fr = dreamFrameEl(false);
    old.replaceWith(fr);
    dreamFrame = fr;
  }
  // 主畫面要不要變透明、露出後面的場景：開場層是手機桌布，而且場景真的畫出來了（wos-livewall）；
  // 場景還在載入時是 wos-livewall-wait（主畫面先放和場景平常樣子一樣的靜態圖，載好再淡掉）
  function paintLive() {
    const wall = !!(dream && !dreamFront && !holdLive && dream.classList.contains("wall"));
    const on = wall && dreamLive, wait = wall && !dreamLive;
    if (html.classList.contains("wos-livewall") !== on) html.classList.toggle("wos-livewall", on);
    if (html.classList.contains("wos-livewall-wait") !== wait) html.classList.toggle("wos-livewall-wait", wait);
    paintStill();
    if (on || (dreamLive && !dreamFront && tabletWidth())) watchWall();
  }
  // 動態桌布畫不畫得動：場景畫出來、主畫面露著的時候數外殼的 rAF。先讓場景自己降畫質（前 WALL_WARM 毫秒不算），
  // 之後連續 WALL_BAD 個 2 秒的區間都不到 WALL_FPS 格，就當這台裝置畫不動：收掉場景、改用靜態桌布，並記下來（之後開機不再載）。
  // 使用者自己打開「動態桌布」（LIVE_KEY＝"on"）就不再自動關。連續 WALL_GOOD 個區間都順就不再量。
  const WALL_WARM = 3000, WALL_WIN = 2000, WALL_FPS = 20, WALL_BAD = 4, WALL_GOOD = 10;
  let wallRaf = null, wallT0 = 0, wallN = 0, wallBad = 0, wallGood = 0, wallFor = null, wallDone = false;
  function stopWallWatch() {
    if (wallRaf !== null) cancelAnimationFrame(wallRaf);
    wallRaf = null;
    wallFor = null;
  }
  function wallSeen() {
    return !!dream && !dreamFront && dreamLive && !holdLive && !document.hidden && busy === 0 && wins.length === 1 &&
      (dream.classList.contains("wall") || tabletWidth()) && !dream.classList.contains("covered");
  }
  function watchWall() {
    if (wallFor !== dreamFrame) { wallFor = dreamFrame; wallBad = 0; wallGood = 0; wallDone = false; }
    if (wallRaf !== null || wallDone || liveForced()) return;
    wallT0 = 0; wallN = 0;
    let skip = WALL_WARM;
    const step = (t) => {
      wallRaf = null;
      if (wallDone || liveForced() || !wallSeen() || wallFor !== dreamFrame) { wallBad = 0; return; }   // 被蓋住、轉場中、分頁在背景：停止，露出來時 paintLive 會再開始
      if (!wallT0) { wallT0 = t; wallN = 0; }
      else {
        wallN++;
        const dt = t - wallT0;
        if (skip) { if (dt >= skip) { skip = 0; wallT0 = t; wallN = 0; } }
        else if (dt >= WALL_WIN) {
          const fps = wallN * 1000 / dt;
          wallT0 = t; wallN = 0;
          if (fps < WALL_FPS) { wallGood = 0; wallBad++; } else { wallBad = 0; wallGood++; }
          if (wallBad >= WALL_BAD) { wallDone = true; wallTooSlow(); return; }
          if (wallGood >= WALL_GOOD) { wallDone = true; return; }
        }
      }
      wallRaf = requestAnimationFrame(step);
    };
    wallRaf = requestAnimationFrame(step);
  }
  function wallTooSlow() {
    try { localStorage.setItem(LIVE_AUTO, "off"); } catch { /* 略過 */ }
    syncDream();   // liveWall() 變成 false：收掉場景，主畫面回到靜態桌布
    toast("這台裝置跑動態桌布會卡，已改用靜態桌布。想再打開：我的 → 外觀與主題 → 動效與靈動島 → 動態桌布");
  }
  window.addEventListener("warmth:fluid", () => { if (booted && !dreamFront) syncDream(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && booted && !dreamFront) syncDream(); });   // 回到這個分頁：接著量
  // 平板：手機上面開著 App 時背景暫停繪製；手機：桌布是開場主題的就留著當動態桌布（App 蓋滿主畫面時暫停），否則收掉省電
  function syncDream() {
    artwork?.refresh();
    if (!layer || dreamFront) return;
    const tab = tabletWidth(), wall = !tab && liveWall(), tabStill = tab && tabletStill();
    const h = wins[0], homeHidden = !h || h.el.classList.contains("hid");
    if (dream && ((!tab && !wall) || tabStill)) { dropDream(); return; }
    // 平板：場景還在載入（還沒畫出第一格）時使用者就開了 App：先收掉，別讓後面的載入卡住剛開的 App；回到主畫面、停手後再載
    if (dream && tab && !dreamLive && wins.length > 1) { dropDream(); return; }
    const want = (tab && !tabStill) || (wall && !homeHidden);
    if (!dream && booted && wins.length === 1 && want && dreamGo) makeDream(false);
    if (!dream && want) armDream();
    if (!dream) { paintLive(); return; }
    dream.classList.toggle("wall", wall);
    const cov = (wall ? homeHidden : wins.length > 1) || (busy > 0 && wins.length > 1);   // 開關 App 的動畫期間，動態桌布先停在這一格
    dream.classList.toggle("covered", cov);
    if (wall && cov) { if (!idleT) idleT = setTimeout(() => { idleT = 0; if (dream && dream.classList.contains("wall") && dream.classList.contains("covered")) dropDream(); }, 90000); }
    else { clearTimeout(idleT); idleT = 0; }
    paintLive();
  }
  // ---------- 開場的保險：開場是一整個 3D 場景，載不出來或畫不動時，使用者會卡在黑畫面進不了主畫面 ----------
  // 1. 開場頁沒有任何回報（沒載到、WebGL 起不來、程式出錯）：過了 OPEN_MIN、主畫面也好了 OPEN_GRACE 毫秒（最多 OPEN_LOAD）就不等了，
  //    直接進主畫面；連續兩次這樣（INTRO_MISS）就記下來，之後開機不再播
  // 2. 開場有回報之後數外殼的 rAF：主畫面載好再過 OPEN_WARM 毫秒才開始算，連續 OPEN_BAD 個區間不到 OPEN_FPS 格
  //    （不到 OPEN_DEAD 格的區間算兩個）就當這台裝置播不動：直接進主畫面，並記下來（INTRO_AUTO、LIVE_AUTO），之後開機不再播、也不載動態桌布
  // 3. 開場在前面超過 OPEN_HELP 毫秒、或已經量到一個很慢的區間：下方出現「直接進入」，按了就進主畫面（只跳過這一次）
  const OPEN_MIN = 6000, OPEN_GRACE = 3000, OPEN_LOAD = 12000, OPEN_WARM = 2500, OPEN_WIN = 1500, OPEN_FPS = 14, OPEN_DEAD = 5, OPEN_BAD = 4, OPEN_HELP = 9000, OPEN_CAP = 15000;
  let openLoadT = 0, openHelpT = 0, openRaf = 0, openAlive = false, openBtn = null, openAt = 0;
  function watchOpening() {
    stopOpening();
    openAlive = false; openAt = Date.now();
    // 開場頁一直沒回報：主畫面已經好了 OPEN_GRACE 毫秒就不等了；主畫面也還沒好（整台都慢）最多等到 OPEN_LOAD
    const wait = () => {
      openLoadT = 0;
      if (!dreamFront || openAlive) return;
      const h = wins[0], now = Date.now();
      if (now - openAt >= OPEN_LOAD || (h && h.ready && now - (h.readyAt || now) >= OPEN_GRACE)) { bailOpening("load"); return; }
      openLoadT = setTimeout(wait, 500);
    };
    openLoadT = setTimeout(wait, OPEN_MIN);
    openHelpT = setTimeout(() => { openHelpT = 0; openSkipBtn(); }, OPEN_HELP);
  }
  function stopOpening() {
    clearTimeout(openLoadT); clearTimeout(openHelpT); openLoadT = 0; openHelpT = 0;
    if (openRaf) { cancelAnimationFrame(openRaf); openRaf = 0; }
    if (openBtn) { openBtn.remove(); openBtn = null; }
  }
  function openingAlive() {   // 開場頁有回報了（screenReady 或任何一個狀態）：開始量它畫不畫得動
    if (!dreamFront || openAlive) return;
    openAlive = true;
    clearTimeout(openLoadT); openLoadT = 0;
    try { localStorage.removeItem(INTRO_MISS); } catch { /* 略過 */ }
    let t0 = 0, n = 0, bad = 0, warmAt = 0;
    const step = (t) => {
      openRaf = 0;
      if (!dream || !dreamFront) return;
      if (document.hidden) { t0 = 0; openRaf = requestAnimationFrame(step); return; }   // 分頁在背景時 rAF 本來就停：不算
      if (!warmAt) {
        // 主畫面還在後面載入時本來就會卡：等它好了再過 OPEN_WARM 才開始算（最多等 OPEN_CAP）
        const h = wins[0];
        if ((h && h.ready) || Date.now() - openAt > OPEN_CAP) warmAt = t + OPEN_WARM;
      } else if (t >= warmAt) {
        if (!t0) { t0 = t; n = 0; }
        else {
          n++;
          const dt = t - t0;
          if (dt >= OPEN_WIN) {
            const fps = n * 1000 / dt;
            t0 = t; n = 0;
            if (fps < OPEN_FPS) { bad += fps < OPEN_DEAD ? 2 : 1; openSkipBtn(); } else bad = 0;
            if (bad >= OPEN_BAD) { bailOpening("slow"); return; }
          }
        }
      }
      openRaf = requestAnimationFrame(step);
    };
    openRaf = requestAnimationFrame(step);
  }
  function openSkipBtn() {
    if (openBtn || !dream || !dreamFront) return;
    openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.className = "wos-open-skip";
    openBtn.textContent = "直接進入";
    openBtn.setAttribute("aria-label", "跳過開場，直接進入主畫面");
    openBtn.addEventListener("click", () => bailOpening("user"));
    dream.appendChild(openBtn);
  }
  /** 不播（或不再播）開場，直接露出主畫面。why：load＝開場頁沒回應；slow＝這台裝置畫不動；user＝自己按了「直接進入」 */
  function bailOpening(why) {
    if (!dream || !dreamFront) return;
    try { sessionStorage.setItem("warmth.intro.session", "1"); sessionStorage.removeItem("warmth.intro.handoff"); } catch { /* 略過 */ }
    let off = why === "slow";
    if (why === "load") { try { const n = (+localStorage.getItem(INTRO_MISS) || 0) + 1; localStorage.setItem(INTRO_MISS, String(n)); off = n >= 2; } catch { /* 略過 */ } }
    if (off) { try { localStorage.setItem(INTRO_AUTO, "off"); localStorage.setItem(LIVE_AUTO, "off"); } catch { /* 略過 */ } }
    dropDream();   // 整個場景收掉（不留著當桌布：這一刻它正是卡住的原因）
    const h = wins[0];
    if (!h || h.ready) uncover();   // 主畫面還沒好：開機遮罩留著，等它好了自己會拿掉（ready）
    if (h) {
      h.el.classList.remove("wos-held");
      if (h.ready && !reduced()) frames(h.el, [{ opacity: 0 }, { opacity: 1 }], 420, "ease", {});
    }
    html.classList.remove("wos-dreaming");
    syncDream();
    if (why === "slow") setTimeout(() => toast("這台裝置播開場動畫會卡，已經直接進主畫面，之後不再自動播放。想再看：我的 → 外觀與主題 → 動效與靈動島"), 900);
  }
  // 開場播到穿越結束：開場層退到後面，手機主畫面從下方浮上來（手機的動態桌布：開場層就留下來當桌布）
  function reveal() {
    if (!dream || !dreamFront) return;
    stopOpening();
    dreamFront = false;
    dream.classList.remove("front");
    if (liveWall()) {
      // 穿越結束那一刻，場景會直接切回平常的樣子（例如薔薇特寫切回宴會廳）：主畫面先帶著靜態桌布（就是穿越結束那一格）浮上來，
      // 切完之後靜態桌布再淡掉，露出一直在動的場景
      dream.classList.add("wall");
      holdLive = true;
      setTimeout(() => { holdLive = false; paintLive(); }, reduced() ? 400 : 1100);
    }
    const h = wins[0];
    uncover();
    if (h) {
      h.el.classList.remove("wos-held");
      if (!reduced()) frames(h.el, [{ opacity: 0, transform: "translate3d(0,26px,0) scale(.93)", filter: "blur(6px)" }, { opacity: 1, transform: "none", filter: "none" }], 950, "cubic-bezier(.2,.8,.2,1)", {});
    }
    // The opening iframe can be removed immediately in reduced motion.
    // Start the map from the shell, and only after a foreground opening.
    try {
      const space = JSON.parse(localStorage.getItem("warmth.space.v1") || "null");
      if (space?.start === "atlas" && !sessionStorage.getItem("warmth.space.auto")) {
        sessionStorage.setItem("warmth.space.auto", "1");
        setTimeout(() => { if (visible && wins.length === 1) nav(urlOf("Atlas")); }, 140);
      }
    } catch { /* Preferences unavailable. */ }
    setTimeout(() => { html.classList.remove("wos-dreaming"); syncDream(); }, reduced() ? 0 : 1000);
  }
  // 手機的桌布和圖示換成開場主題：第一次一定換；之後桌布還是系統預設的才跟著換（自己另外選的不動）
  // 系統預設的桌布＝沒設、霧（mist）、或開場主題那張（dream:…，只有這裡會放）：系統配色是「夜」時用開場主題的夜景（可以動），其他配色用主畫面的霧色桌布（清掉，主畫面自己畫）
  // 「灰」不換成開場主題的夜景（那幾張是彩色的）：清掉，主畫面在 wk-night 下自己畫深色的預設桌布，維持單色
  function applySkin() {
    if (!dreamOn()) return;
    try {
      const th = dreamTheme(), first = !localStorage.getItem("warmth.dream.skin"), night = toneKey() === "night" || toneKey() === "deep";
      let w = null; try { w = JSON.parse(localStorage.getItem("warmth.wallpaper") || "null"); } catch { w = null; }
      const mine = w && typeof w.id === "string" && w.id.indexOf("dream:") === 0;
      if (night && (first || mine || !w) && !(w && w.id === "dream:" + th)) {
        localStorage.setItem("warmth.wallpaper", JSON.stringify({ v: 2, id: "dream:" + th, bg: 'url("dream-wall/' + th + '.webp") center / cover no-repeat', blur: mine ? +w.blur || 0 : 0, dim: mine ? +w.dim || 0 : 8, orb: false }));
      } else if (!night && mine) {
        localStorage.removeItem("warmth.wallpaper");
      }
      if (first) {
        let ic = null; try { ic = JSON.parse(localStorage.getItem("warmth.icons") || "null"); } catch { ic = null; }
        localStorage.setItem("warmth.icons", JSON.stringify(Object.assign({ v: 1, shape: "squircle", color: "", scale: 1, gloss: 0.65, depth: 0.55, shadow: 0.5, deco: "none", label: true, apps: {} }, ic || {}, { style: "dream" })));
        localStorage.setItem("warmth.dream.skin", "1");
      }
    } catch { /* 略過 */ }
  }
  // 手機跟著開場主題（warmth.dream.ui 不是 off）：靈動島與通知也換成這個主題的玻璃、字體與顏色（island.css 用 --d-* 變數）
  const DREAM_PAL = {'abyss':{'silver':'214,230,250','sapphire':'40,121,223','azdeep':'8,27,82','abyss':'4,9,26','crystal':'240,246,255','azglow':'198,229,255','night':'1,2,8','azure':'115,184,255','glow':'142,175,229','silk':'66,92,150','sea':'11,23,56'},'vapor':{'silver':'243,226,240','sapphire':'196,128,190','azdeep':'66,44,100','abyss':'32,22,49','crystal':'255,244,250','azglow':'249,222,235','night':'24,14,38','azure':'240,184,218','glow':'183,162,225','silk':'137,114,181','sea':'48,33,74'},'christmas':{'silver':'241,234,222','sapphire':'168,138,82','azdeep':'64,52,34','abyss':'14,23,20','crystal':'252,248,240','azglow':'245,232,205','night':'5,7,11','azure':'214,190,140','glow':'196,178,136','silk':'114,44,61','sea':'19,36,30'},'valentine':{'silver':'246,237,224','sapphire':'128,43,64','azdeep':'98,40,56','abyss':'36,19,16','crystal':'255,250,244','azglow':'246,232,226','night':'18,9,8','azure':'233,200,197','glow':'197,139,152','silk':'150,96,92','sea':'46,26,22'},'gothic':{'silver':'231,223,218','sapphire':'128,28,53','azdeep':'72,16,31','abyss':'16,7,12','crystal':'246,240,236','azglow':'231,223,218','night':'6,4,7','azure':'180,76,99','glow':'185,179,186','silk':'128,28,53','sea':'26,10,18'},'amethyst':{'silver':'226,220,240','sapphire':'150,110,220','azdeep':'48,30,84','abyss':'18,13,30','crystal':'246,243,252','azglow':'222,206,250','night':'9,7,15','azure':'190,160,250','glow':'176,150,226','silk':'104,82,150','sea':'30,22,48'}};
  const dreamOn = () => { try { return localStorage.getItem("warmth.dream.ui") !== "off"; } catch { return true; } };
  function rootSkin() {
    const on = dreamOn();
    html.classList.toggle("wos-dskin", on);
    if (!on) return;
    const C = DREAM_PAL[dreamTheme()];
    Object.keys(C).forEach((k) => html.style.setProperty("--d-" + k, C[k]));
  }
  rootSkin();
  // 系統配色（localStorage warmth.ui.tone）：預設（沒設、mist、舊的 pearl）＝霧，淺色；night＝夜，深色（<html> 加 wk-night，各畫面的 bridge.js 也加）；
  // auto＝跟著裝置的淺色／深色；violet…ocean＝在霧的淺色上換底色與主色的變數（<html data-wos-tone>，warmth-os.css 與 os/bridge.js 各有一份同樣的值）。
  // 不用 filter：整個 App 視窗套濾鏡在 iPhone 上捲動會卡。
  const PROFILE_MODES = {"animeglass":"light","y2ksilver":"light","darkroom":"dark","purewhite":"light","deardiary":"light","pixel":"light","magazine":"light","capsule":"light","snow":"light"};
  const profileUrl = new URL("design-system/desktop.css", document.currentScript?.src || location.href).href;
  function loadProfiles() {
    if (document.getElementById("wos-profile")) return;
    const link = document.createElement("link");
    link.id = "wos-profile"; link.rel = "stylesheet"; link.href = profileUrl;
    link.onerror = () => link.remove();
    document.head.appendChild(link);
  }
  const TONES = { violet: 1, sakura: 1, amber: 1, mint: 1, ocean: 1, aero: 1, lagoon: 1 };
  const darkMQ = (() => { try { return matchMedia("(prefers-color-scheme: dark)"); } catch { return null; } })();
  function toneKey() {
    let k = "";
    try { k = localStorage.getItem("warmth.ui.tone") || ""; } catch { k = ""; }
    if (k === "auto") return darkMQ && darkMQ.matches ? "night" : "mist";
    return k === "night" || k === "deep" || k === "graphite" || Object.hasOwn(TONES, k) || Object.hasOwn(PROFILE_MODES, k) ? k : "mist";   // deep＝深夜：原本比較黑的那一版夜；graphite＝灰：黑白灰階的深色
  }
  // 面板透明度、背景模糊、全站強調色（介面工作室 › 配色；localStorage warmth.ui.surface，值由 os/surface.js 算好）。os/bridge.js 有同一段。
  // 只改 <html> 上的變數；簡化特效與系統的「減少透明」時，透明度與模糊不套用（kit.css 的實色才會生效）。不動 --wk-blur。
  let surfOn = [], mqT = null;
  try { mqT = window.matchMedia('(prefers-reduced-transparency: reduce)'); } catch (e) { mqT = null; }
  function surface() {
    var o = null, de = html, out = {}, lite = false, low = false;
    try { o = JSON.parse(localStorage.getItem('warmth.ui.surface') || 'null'); lite = localStorage.getItem('yw_fx') === 'lite'; low = localStorage.getItem('warmth.lowpower') === '1'; } catch (e) { o = null; }
    if (o && o.v === 1) {
      var night = de.classList.contains('wk-night'), c = o.c && (night ? o.c.d : o.c.l), op = Number(o.op), bl = Number(o.blur), mixOk = window.CSS && CSS.supports && CSS.supports('color', 'color-mix(in srgb, red 50%, blue)');
      if (o.acc && c) Object.keys(c).forEach(function (k) { if (/^--wk-(acc(-2|-soft|-fill|-grad|-ink)?|btn(-ink|-shadow)?)$/.test(k) && /^[#a-z0-9(),.%\s-]{4,220}$/i.test(c[k]) && !/url|var|expression/i.test(c[k])) out[k] = c[k]; });
      if (low && (o.op != null || o.blur != null)) { out['--wk-surface'] = out['--wk-glass'] = 'var(--wk-surface-solid)'; out['--wk-glass-blur'] = 'none'; }   // 流暢優先：調過面板的人維持實色
      else if (!lite && !(mqT && mqT.matches)) {
        var pane = function (n) { return mixOk ? 'color-mix(in srgb, var(--wk-surface-solid) ' + n + '%, transparent)' : (night ? 'rgba(44,52,66,' : 'rgba(255,255,255,') + n / 100 + ')'; };
        // 浮在內容上面的那一層（選單、提示）疊著字，背景不夠模糊時不能太透
        if (o.op != null && op >= 50 && op <= 100) { out['--wk-surface'] = pane(op); out['--wk-glass'] = pane(Math.max(op, o.blur != null && bl < 12 ? 86 : 68)); }
        if (o.blur != null && bl >= 0 && bl <= 36) out['--wk-glass-blur'] = bl ? 'blur(' + bl + 'px) saturate(1.3)' : 'none';
      }
    }
    surfOn.forEach(function (k) { if (!(k in out)) de.style.removeProperty(k); });
    surfOn = Object.keys(out);
    if (de.toggleAttribute) de.toggleAttribute('data-wos-acc', '--wk-acc' in out);   // 主畫面自己的主色（os/skin/Home.css）也跟著換
    surfOn.forEach(function (k) { if (de.style.getPropertyValue(k) !== out[k]) de.style.setProperty(k, out[k]); });
  }
  function applyTone() {
    const k = toneKey(), profile = PROFILE_MODES[k];
    if (profile) loadProfiles();
    const previous=html.getAttribute("data-wos-tone");
    if (previous===k) return false;
    if (previous && window.WarmthMotion && !WarmthMotion.still()) {
      html.classList.add('wm-toning');
      clearTimeout(applyTone.timer);
      applyTone.timer=setTimeout(()=>html.classList.remove('wm-toning'),WarmthMotion.ms('theme')+30);
    }
    if (profile) html.setAttribute("data-wos-profile",profile);
    else html.removeAttribute("data-wos-profile");
    html.style.removeProperty("--wos-tone");
    html.setAttribute("data-wos-tone", k);
    const was = html.classList.contains("wk-night"), night = k === "night" || k === "deep" || k === "graphite" || profile === "dark";
    html.classList.toggle("wk-night", night);
    surface();
    if (was !== night) document.dispatchEvent(new CustomEvent("wos:night", { detail: { night } }));
    return true;
  }
  applyTone();
  const needsDreamWall = k => k === "night" || k === "deep";
  const toneChanged = () => {
    const previous = html.getAttribute("data-wos-tone");
    if (!applyTone() || needsDreamWall(previous) === needsDreamWall(html.getAttribute("data-wos-tone"))) return;
    applySkin();
    if (booted) syncDream();
  };
  window.addEventListener("online", () => { if (PROFILE_MODES[toneKey()]) loadProfiles(); });
  window.addEventListener("storage", (e) => { if (e.key === "warmth.ui.tone" || e.key === null) toneChanged(); if (e.key === "warmth.ui.surface" || e.key === "yw_fx" || e.key === "warmth.lowpower" || e.key === null) surface(); });
  try { if (mqT) mqT.addEventListener("change", surface); } catch { /* 舊瀏覽器 */ }
  try { darkMQ && darkMQ.addEventListener("change", () => { let k = ""; try { k = localStorage.getItem("warmth.ui.tone") || ""; } catch { k = ""; } if (k === "auto") toneChanged(); }); } catch { /* 舊瀏覽器 */ }
  window.addEventListener("storage", (e) => {
    // 主畫面換了桌布、動態桌布或省電模式開關：手機的動態桌布跟著開或關
    if (e.key === LIVE_KEY) resetWallLoss();
    if (e.key === "warmth.wallpaper" || e.key === LIVE_KEY || e.key === "warmth.lowpower") { if (booted) syncDream(); return; }
    if (e.key === "warmth.dream.ui") { rootSkin(); if (dreamOn()) applySkin(); if (booted) syncDream(); return; }
    if (e.key !== INTRO_KEY) return;
    const th0 = shownTheme;
    applySkin();
    rootSkin();
    html.style.setProperty("--wos-boot-bg", DREAM_NIGHT[dreamTheme()]);
    shownTheme = dreamTheme();
    if (th0 !== shownTheme) resetWallLoss();
    if (booted) { const had = !!dream; syncDream(); if (had && th0 !== shownTheme) reloadDream(); }   // 別的分頁換了主題：場景也換
  });
  let shownTheme = dreamTheme();

  // ---------- 動畫小工具：先寫好最終樣式，再用 Web Animations 從起點補過去 ----------
  // 正在切頁時只保留最後一次導覽，結束舊動畫和就緒等待；
  // 由原本的 finally 依序收好焦點、堆疊、歷史和視窗，不跳過清理。
  const transitions = new Set();
  const transitionEnds = new WeakMap();
  function finishWindowMotion(a) {
    try { a.finish(); } catch { try { a.cancel(); } catch {} }
    transitionEnds.get(a)?.();
  }
  // The compositor may have committed the final frame before either the
  // finish event or Animation.finished is delivered. A stale navigation
  // lock must not intercept taps on the new window. Observe these finite
  // shell transitions only. No polling or timers for background effects.
  function waitWindowMotion(a,duration,shortFade) {
    const anchor=a.startTime;
    const snap=shortFade && duration>0 && duration<=100 && Number.isFinite(anchor) &&
      a.timeline===document.timeline;
    const due=(Number.isFinite(anchor)?anchor:performance.now())+duration;
    return new Promise(resolve=>{
      let timer, released=false;
      function release(){
        if (released) return;
        released=true;
        clearTimeout(timer);
        document.removeEventListener("visibilitychange",wake);
        a.removeEventListener?.("finish",check);
        a.removeEventListener?.("cancel",check);
        transitions.delete(a);
        transitionEnds.delete(a);
        resolve();
      }
      function check(){
        if (a.playState==="finished" || a.playState==="idle") release();
        return released;
      }
      function wake(){
        if (document.hidden) return;
        document.removeEventListener("visibilitychange",wake);
        inspect();
      }
      function inspect(last=false){
        if (check()) return;
        if (document.hidden) {
          document.addEventListener("visibilitychange",wake);
          return;
        }
        // Only the existing committed short fade may snap to its endpoint.
        // A gesture, pause, rate change or new start time owns its clock.
        if (snap && !a.pending && a.startTime===anchor && a.playbackRate===1 &&
            a.playState==="running" && performance.now()>=due) {
          try { a.finish(); } catch { /* keep waiting for actual completion */ }
          if (check()) return;
        }
        // A long press can hold a moving button for up to 1200 ms. Check
        // once more after a possible release, never finish a held slide.
        if (!last) timer=setTimeout(()=>inspect(true),1200+duration);
      }
      transitions.add(a);
      transitionEnds.set(a,check);
      a.finished.then(release,release);
      a.addEventListener?.("finish",check);
      a.addEventListener?.("cancel",check);
      timer=setTimeout(inspect,Math.max(0,Math.ceil(due-performance.now()))+(snap?2:48));
    });
  }
  // Keep a button under the finger until native hit testing has finished.
  // No capture, click synthesis or scroll suppression. Only this transition's
  // own animations are eligible, never an app's media, effects or gestures.
  let releaseTap;
  function anchorTap(e) {
    if (!busy) return;
    releaseTap?.();
    if (!e.isPrimary || e.button !== 0 || !e.target.closest?.('button:enabled,a[href],[role="button"]')) return;
    const win = e.currentTarget, w = windowForFrame(win);
    if (!w?.ready || !transitions.size) return;
    if (!w.el.classList.contains('wos-returning') &&
        (!w.motionSource || pendingTab || !w.el.matches('.wos-entering.top'))) return;
    const held = [];
    for (const a of transitions) {
      if (a.playState !== 'running') continue;
      const t = a.currentTime;
      if (t == null) continue;
      try {
        a.pause();
        held.push(a);
        a.currentTime = t; // don't wait for a pending pause on the compositor
      } catch { /* the animation may already have been cancelled */ }
    }
    if (!held.length) return;
    // A deliberate touch can stay down through a long press. The old
    // 320 ms timeout would resume the slide under a stationary finger.
    // Release on actual input first, with a last resort for a lost pointer.
    const timer = setTimeout(release, 1200);
    const controller = new AbortController();
    const options = {capture:true, passive:true, signal:controller.signal};
    function release() {
      if (releaseTap !== release) return;
      releaseTap = null;
      clearTimeout(timer);
      controller.abort();
      for (const a of held) {
        if (!transitions.has(a) || a.playState !== 'paused') continue;
        try { a.play(); } catch { a.cancel(); }
      }
    }
    function track(p) {
      if (p.pointerId !== e.pointerId) return;
      // WebKit can suppress both screen coordinates. Compare in this
      // frame's viewport while its animation is held. Entering the parent
      // document already means the pointer has moved off this control.
      if (p.type !== 'pointermove' || p.currentTarget !== win ||
          Math.hypot(p.clientX-e.clientX, p.clientY-e.clientY) > 9) release();
    }
    releaseTap = release;
    // Mouse or pen may leave the frame before pointerup. Listen on the
    // parent as well without capturing the pointer or disabling scrolling.
    for (const host of [win,window]) {
      for (const name of ['pointerup','pointercancel','pointermove']) host.addEventListener(name,track,options);
    }
    for (const name of ['blur','pagehide']) win.addEventListener(name,release,{signal:controller.signal});
    document.addEventListener('visibilitychange',release,{signal:controller.signal});
  }
  function watchTaps(w) {
    // The ready signal can come before or after load. Identical listeners
    // on the same document are de-duplicated by the browser.
    try { w.frame.contentWindow.addEventListener('pointerdown',anchorTap,{capture:true, passive:true}); }
    catch { /* foreign frame */ }
  }
  let pendingTab = null;
  // 分頁就緒前，舊頁仍在視窗堆疊上。只讓實際載入中的 iframe 回報新頁狀態。
  function windowForFrame(win) {
    if (!win) return null;
    const matches = w => {
      try { return !w.unloaded && w.frame.contentWindow === win; } catch { return false; }
    };
    if (pendingTab && !pendingTab.controller.signal.aborted && matches(pendingTab.target)) return pendingTab.target;
    return wins.find(matches);
  }
  const motion = window.WarmthMotion;
  window.addEventListener('warmth:motion',()=>{
    // A gesture that lost permission cannot commit on a later release,
    // even when motion was re-enabled in the meantime.
    if (motion?.gestures() === false) pendingBack?.();
    if (motion?.still()) for (const a of transitions) finishWindowMotion(a);
  });
  window.addEventListener("wos:lock",e=>{
    if (!motion || motion.still() || e.detail?.locked || wins.length!==1) return;
    const doc=wins[0].frame.contentDocument;
    const icons=doc?.querySelectorAll('#hmgrid [data-app],#hmdock [data-app]');
    if (!icons) return;
    const visible=Array.from(icons).filter(icon=>{
      const box=icon.getBoundingClientRect();
      return box.right>0 && box.left<doc.documentElement.clientWidth && box.width;
    });
    visible.slice(0,32).forEach((icon,i)=>motion.animate(icon,
      [{opacity:0,scale:'.85',translate:'0 16px'},{opacity:1,scale:'1',translate:'0 0'}],
      'page',{delay:motion.ms(60+12*i),fill:'backwards'}));
  });
  // Transfer the compositor pose across one stack commit, without leaving
  // stale geometry on cached windows or waking an unrelated document.
  let reversing;
  function interrupt(next, reopening) {
    const w=topW();
    const inverse = (next===home || next===back) &&
      (w?.el.classList.contains("wos-entering") || w?.settling);
    let pose;
    if ((inverse || (w?.closingMotion && w.page===reopening)) && w.motionSource && wins.length>1) {
      const under=w.settling?.under || wins[wins.length-2];
      const css=getComputedStyle(w.el);
      pose={w, under, transform:css.transform, opacity:css.opacity, clip:css.clipPath,
        below:getComputedStyle(under.el).transform, shade:getComputedStyle(under.shade).opacity};
    }
    queued = () => {
      reversing=pose;
      try { next(); } finally { reversing=null; }
    };
    pendingBack?.();
    pendingTab?.controller.abort();
    for (const animation of transitions) finishWindowMotion(animation);
  }
  function frames(el, kf, dur, easing, final, start, resuming = false, shortFade = false) {
    for (const k in final || {}) el.style[k] = final[k];
    if (reduced() || !el.animate) return Promise.resolve();
    try {
      const duration=motion?.ms(dur) ?? dur * (window.WarmthFluid?.policy.speed || 1);
      const a = el.animate(kf, { duration, easing, fill: "backwards" });
      // For an already rendered window, begin fading on this document's
      // timeline without waiting for the first compositor acknowledgement.
      if (Number.isFinite(start) && document.timeline?.currentTime != null && a.timeline === document.timeline) {
        // At 60/120 Hz the animation clock can still refer to the previous
        // frame after a busy tap. A cached app is already interactive. Align
        // its first sample with that frame, leaving most of the fade intact.
        const now=performance.now(), clock=document.timeline.currentTime;
        const begin=resuming
          ? clock-Math.min(duration*.32,Math.max(0,now-start,now-clock))
          : Math.max(start,now-duration*.18);
        try { a.startTime=begin; } catch { /* keep the default pending start */ }
      }
      if (busy) return waitWindowMotion(a,duration,shortFade);
      return a.finished.then(()=>{},()=>{});
    } catch { return Promise.resolve(); }
  }
  const stopAnims = (el) => { try { el.getAnimations && el.getAnimations().forEach((a) => a.cancel()); } catch { /* 略過 */ } };
  function moving(on) { layer && layer.classList.toggle("wos-moving", on); syncCrumb(); }
  // Only measure an uninterrupted foreground visit. Use one counter, not
  // frame references, route names or per-window visibility listeners.
  let viewEpoch=0, homeFrame=null;
  function nextView() {
    ++viewEpoch;
    if (homeFrame!==null) cancelAnimationFrame(homeFrame);
    homeFrame=null;
  }
  // A completed transition can precede the next rendering opportunity by
  // several frames. Keep the original return metric. Never label the frame
  // callback as a presented frame or count time spent in a different view.
  function noteHomeReturn(start,epoch) {
    const monitor=window.WarmthFluid;
    if (!monitor?.note) return;
    monitor.note("home-return",performance.now()-start);
    if (!window.requestAnimationFrame || !window.cancelAnimationFrame) return;
    homeFrame=requestAnimationFrame(function afterHomeReturn(){
      if (epoch!==viewEpoch) return;
      homeFrame=null;
      if (!document.hidden && !busy && wins.length===1 && wins[0].ready && wins[0].page==="Home")
        monitor.note("home-frame",performance.now()-start);
    });
  }
  function begin(backSwipe = false) { nextView(); if (!backSwipe) pendingBack?.(); leaveTiles(); busy++; moving(true); if (busy === 1) syncDream(); }
  function end() { busy = Math.max(0, busy - 1); if (!busy) { releaseTap?.(); moving(false); armTraversal(); syncDream(); const f = queued; queued = null; if (f) f(); else if (resumeAfterMotion) { resumeAfterMotion=false; homeHints(); } } }

  // ---------- 開啟畫面：視窗放大、內容還沒載好之前，先看到這個 App 的圖示和名字（不是空白卡片） ----------
  const LAUNCH = {
    Main: { g: "chat" },
    Bluu: { a: "#C5E6FF", b: "#5897CB", d: "M5 8c1-4 13-4 14 0l.7 5c.4 8-15.8 8-15.4 0zM5 8C2 8 .8 16 4.1 15M19 8c3 0 4.2 8 .9 7M9 11.5v.3M15 11.5v.3M10 15q2 2.2 4 0M12 15v-1" },
    Chizu: { a: "#FFE9B0", b: "#E3A93C", d: "M6.2 11.2 5.6 6.4l3.3 1.9M17.8 11.2l.6-4.8-3.3 1.9M12 3.2 8.9 8.3h6.2zM12 8.2c-4.6 0-7.6 2.6-7.6 5.9 0 3.6 3.2 5.7 7.6 5.7s7.6-2.1 7.6-5.7c0-3.3-3-5.9-7.6-5.9zM9.2 13.4v.9M14.8 13.4v.9M10.8 16.2c.7.6 1.7.6 2.4 0" },
    Games: { a: "#D8CFF2", b: "#5E6FA8", d: "M4 7.5a2 2 0 0 1 2-2h7.5a2 2 0 0 1 2 2V15a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM7.2 8.7h.01M12.3 13.8h.01M9.75 11.25h.01M18.3 9.2l1.9.6a2 2 0 0 1 1.3 2.5l-2 6.3a2 2 0 0 1-2.5 1.3l-4.6-1.4" },
    Mystery: { a: "#C9A15A", b: "#5E1824", d: "M3.5 4.5h17M5 4.5c0 4.6 1.4 7.8 4 9.6M19 4.5c0 4.6-1.4 7.8-4 9.6M12 11.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM14.2 16.7 17.5 20M3.5 20.5h8" },
    Moments: { a: "#FFB36B", b: "#C0577F", d: "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 3l4.5 7.8M21 12h-9M16.5 19.8L12 12M7.5 19.8L12 12M3 12h9M7.5 4.2L12 12" },
    Music: { a: "#FF9AA8", b: "#C9374B", d: "M9 18.5V6l10-2v12.5M9 18.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z" },
    Letters: { a: "#A9BDFF", b: "#5B6CE0", d: "M3.5 6.5h17v11h-17zM3.5 7l8.5 6.2L20.5 7" },
    Clock: { a: "#3C4A86", b: "#141B3D", d: "M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM12 7.5V12l3.2 2" },
    Settings: { a: "#98A2C4", b: "#4A5375", d: "M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M5.5 18.5l1.8-1.8M16.7 7.3l1.8-1.8" },
    Frames: { a: "#F6E2B8", b: "#B98848", d: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z" },
    Eats: { a: "#FFB38A", b: "#E5484D", d: "M5 9h14l-1.2 11H6.2zM9 9V7.5a3 3 0 0 1 6 0V9M9.5 13.5h5" },
    Gashapon: { a: "#9FCAFF", b: "#1E3570", d: "M6 10.5a6 6 0 0 1 12 0M5 10.5h14v8.5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1zM12 13.5a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2" },
    NeonEntry: { a: "#7CF5FF", b: "#5B3FD6", d: "M3 20h18M5 20V10h4v10M9 20V5h5v15M14 20v-8h5v8M11 8h1M11 11h1M16.5 15h.01" },
    Memory: { a: "#AEC8F5", b: "#1C2B4A", d: "M6.6 12.8a5.4 5.4 0 1 0 10.8 0a5.4 5.4 0 1 0 -10.8 0M16.39 8.13A10.8 3.4 -20 1 1 5.64 12.05M19.6 2.6v2.8M18.2 4H21M4.2 4.4h.01M21.2 20.4h.01" },
    Gallery: { a: "#E8D1A4", b: "#192D4E", d: "M12 3l1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6z" },
    Debate: { a: "#D9C7A6", b: "#2C3542", d: "M12 3.5v17M5 7.5h14M7 7.5l-3 6.5a3 3 0 0 0 6 0zM17 7.5l-3 6.5a3 3 0 0 0 6 0zM8.5 20.5h7" },
    Tycoon: { a: "#FFE7A8", b: "#F2A65A", d: "M4 4h16v16H4zM4 9h16M9 4v16M15 9v11M12.5 13.5a1.5 1.5 0 1 0 0 .01" },
    GameCreator: { a: "#D9CCFF", b: "#8F7BFF", d: "M6.5 8h11a3.5 3.5 0 0 1 3.4 4.3l-1 4.2a2 2 0 0 1-3.4.9L14.6 15H9.4l-1.9 2.4a2 2 0 0 1-3.4-.9l-1-4.2A3.5 3.5 0 0 1 6.5 8zM8 10.5v3M6.5 12h3M15.5 11.5h.01M17.5 13h.01" },
    RoundTable: { a: "#CBD6E4", b: "#1C2635", d: "M12 8.5c4.7 0 8.5 1.6 8.5 3.5s-3.8 3.5-8.5 3.5S3.5 13.9 3.5 12s3.8-3.5 8.5-3.5zM12 3.5v2" },
    Werewolf: { a: "#D5BD94", b: "#211B29", d: "M12 3.5a6 6 0 1 0 6 8.2 5 5 0 0 1-6-8.2zM6 18l2.5-2.5M18 18l-2.5-2.5M9 21h6" },
    Wander: { a: "#DCE3EA", b: "#31445C", d: "M11 5.5a7.5 7.5 0 1 0 7.2 9.6M3.5 13H11M11 5.5c-2 2.2-3 4.7-3 7.5s1 5.3 3 7.5c1.2-1.3 2-2.7 2.5-4.2M17.5 3.2a3 3 0 0 1 3 3c0 2.1-3 4.8-3 4.8s-3-2.7-3-4.8a3 3 0 0 1 3-3zM17.5 6.2h.01" },
    Space: { a: "#8FE3FF", b: "#0B3A7A", d: "M3.5 10.2 12 4l8.5 6.2V19a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1zM9 20v-5.5h6V20" },
    BoardClub: { a: "#D9C79C", b: "#1E2B26", d: "M12 3.6a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4zM10.2 9.4h3.6M10.7 9.4l-1.2 6.1h5l-1.2-6.1M3.6 17.4 12 13.9l8.4 3.5L12 20.9z" },
    Paint: { a: "#FBF2F1", b: "#E9D6EC", d: "M19.5 4.5c-2.6.4-6.3 3.4-9 7.2l2.3 2.3c3.8-2.7 6.8-6.4 6.7-9.5zM10.2 12.3c-1.8 0-3.3 1.4-3.4 3.2-.1 1.6-1 2.6-2.3 3 2.4 1.4 5.7 1 6.9-1.3.6-1.2.4-2.6-.3-3.6z" },
    Store: { a: "#F3E5C3", b: "#2A2440", d: "M5.5 8.5h13l-1 11.5h-11zM9 8.5V7a3 3 0 0 1 6 0v1.5M12 12.2l.8 1.7 1.8.3-1.3 1.2.3 1.8-1.6-.9-1.6.9.3-1.8-1.3-1.2 1.8-.3z" },
    Buddy: { a: "#C9BCFF", b: "#1B2550", d: "M7 9.5h10a3.5 3.5 0 0 1 3.4 4.3l-.7 2.9a2 2 0 0 1-3.4.9L15 16H9l-1.3 1.6a2 2 0 0 1-3.4-.9l-.7-2.9A3.5 3.5 0 0 1 7 9.5zM8.5 11.8v2.4M7.3 13h2.4M15.5 12.6h.01M12 7.4c-.8-1.5-2.8-1-2.8 0 0 .8 1.3 1.4 2.8 2.1 1.5-.7 2.8-1.3 2.8-2.1 0-1-2-1.5-2.8 0z" },
    CharPhone: { a: "#FFC9E0", b: "#2B1F45", d: "M8 3.5h8a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2zM10.4 5.9h3.2M12 15.4c-2.3-1.5-3.2-2.6-3.2-3.9a1.7 1.7 0 0 1 3.2-.8 1.7 1.7 0 0 1 3.2.8c0 1.3-.9 2.4-3.2 3.9z" },
    BoardWorkshop: { a: "#D9C79C", b: "#23302B", d: "M12 3.4l7.5 4.3v8.6L12 20.6l-7.5-4.3V7.7zM9.2 15.4l.8-2.6 4.6-4.6 1.8 1.8-4.6 4.6z" },
    CardClub: { a: "#F6D2F0", b: "#1F1D4A", d: "M6.5 5.5h7a1.5 1.5 0 0 1 1.5 1.5v11a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 5 18V7a1.5 1.5 0 0 1 1.5-1.5zM15 7.4l2.9.8a1.5 1.5 0 0 1 1 1.8l-2.6 9.7a1.5 1.5 0 0 1-1.8 1l-1.4-.4M10 9.6l2 2.4-2 2.4-2-2.4z" },
    Developer: { a:"#759FDB", b:"#242A57", d:"M9 7L3 12l6 5m6-10 6 5-6 5M14 3l-4 18" },
    Travel: { a: "#F3D9BE", b: "#3E6C86", d: "M12 4a8 8 0 1 0 5.6 13.7M12 4c-2.3 2.3-3.4 4.9-3.4 8s1.1 5.7 3.4 8M4.3 9.3h8.4M4.3 14.7h9.2M12 4c1 1 1.8 2.1 2.4 3.2M20.5 6.2l-6.2 6.1 2 .8.8 2.1z" },
    DrawParty: { a: "#FBE6E3", b: "#B8634D", d: "M4.5 4h9a2 2 0 0 1 2 2v4.5a2 2 0 0 1-2 2H9.2L6 15.2v-2.7H4.5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM6.6 8.3h.01M9 8.3h.01M11.4 8.3h.01M19.4 9.6l1.9 1.9-7.6 7.6-2.7.8.8-2.7zM17.9 11.1l1.9 1.9" },
    Hop: { a: "#D9F5EA", b: "#E27FAE", d: "M12 9.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM10.1 9.9C8.7 8 8 5 8.9 3.9c1-1.1 2.6 1.6 2.6 5.7M13.9 9.9c1.4-1.9 2.1-4.9 1.2-6-1-1.1-2.6 1.6-2.6 5.7M10.4 13.6h.01M13.6 13.6h.01M11.2 15.6c.5.5 1.1.5 1.6 0M6.5 21h11" },
    TimeLab: { a: "#FBE3DC", b: "#5E7B5B", d: "M9.5 3.5h5M10.5 3.5v5.2L5.6 17a2.4 2.4 0 0 0 2.1 3.5h8.6a2.4 2.4 0 0 0 2.1-3.5l-4.9-8.3V3.5M7.7 13.5h8.6M12 15.4V17l1.3.9M18.5 2.8v3M17 4.3h3" },
    Pet: { a: "#FFC7DE", b: "#9C7BEA", d: "M8 9.5a1.8 1.8 0 1 1 0-3.6 1.8 1.8 0 0 1 0 3.6zM16 9.5a1.8 1.8 0 1 1 0-3.6 1.8 1.8 0 0 1 0 3.6zM5 13.5a1.8 1.8 0 1 1 0-3.6 1.8 1.8 0 0 1 0 3.6zM19 13.5a1.8 1.8 0 1 1 0-3.6 1.8 1.8 0 0 1 0 3.6zM12 12c3 0 5 3.4 5 5.4S15 20 12 20s-5-.6-5-2.6S9 12 12 12z" },
  };
  const CHAT_LOGO = '<svg viewBox="0 0 96 96" aria-hidden="true"><path class="b1" d="M14 22h40a12 12 0 0 1 12 12v16a12 12 0 0 1-12 12H36l-13 10v-10.6A12 12 0 0 1 14 50V34a12 12 0 0 1 12-12z"/><path class="b2" d="M46 42h30a10 10 0 0 1 10 10v13a10 10 0 0 1-10 10h-1v9l-11-9H46a10 10 0 0 1-10-10V52a10 10 0 0 1 10-10z"/><circle class="d" cx="50.5" cy="58.5" r="3.2"/><circle class="d" cx="61" cy="58.5" r="3.2"/><circle class="d" cx="71.5" cy="58.5" r="3.2"/></svg>';
  function launchEl(page) {
    const L = LAUNCH[page] || {}, d = document.createElement("div");
    let fx = {};
    try { fx = JSON.parse(localStorage.getItem("warmth.fx") || "{}") || {}; } catch { fx = {}; }
    d.className = "wos-launch";
    d.setAttribute("aria-hidden", "true");
    if (L.g === "chat") {
      // 聊天：微信風格開著時，跟聊天自己的開場用同一個圖示與底色，接得起來
      if (fx.wxui !== false) { d.classList.add("wx"); try { if (localStorage.getItem("warmth.wx.tone") === "lt") d.classList.add("lt"); } catch { /* 略過 */ } }
      d.innerHTML = '<i class="bar"></i>';
      return d;
    }
    // 不再顯示圖示與名字：打開時直接是畫面；真的載得慢，才在底色上出現一條細細的載入線
    d.style.setProperty("--a", L.a || "#7E8BD0");
    d.style.setProperty("--b", L.b || "#343E7A");
    d.innerHTML = '<i class="bar"></i>';
    return d;
  }

  // ---------- 視窗 ----------
  // A navigation error or an empty 200 can fire iframe.load. Never
  // tear down the boot cover for those. Retry just the public, untouched
  // initial Home document, never a nested app or a user navigation.
  function watchHome(w,delay=6000) {
    clearTimeout(w.loadT);
    w.loadT=setTimeout(()=>{
      const frame=w.frame;
      if (w!==wins[0] || w.ready || w.readyAt || w.unloaded || !frame.isConnected ||
          w.page!==homeName() || frame.src!==urlOf(homeName())) return;
      try {
        const d=frame.contentDocument;
        // A genuinely slow page can still be parsing its scripts. Give
        // progress one extra window without duplicating those resources.
        if (!w.homeGrace && d?.URL===frame.src && d.readyState==="loading" && d.scripts.length) {
          w.homeGrace=true;
          watchHome(w,3000);
          return;
        }
        if (d?.querySelector('.wos-fit') && frame.contentWindow.WOS?.instance?.()) {
          ready(w);
          return;
        }
        const untouched=!d || (d.URL==="about:blank" || d.URL===frame.src) &&
          !d.querySelector('.wos-fit, input, textarea, select, [contenteditable]');
        if (untouched && !w.homeRetried && window.YWIdn?.isCurrent?.()!==false &&
            !document.querySelector('.yid-gate,#ywlock')) {
          w.homeRetried=true;
          watchHome(w);
          try { frame.contentWindow.location.replace(frame.src); }
          catch { frame.src=urlOf(homeName()); }
          return;
        }
      } catch { /* Leave unknown documents and user state alone. */ }
      clearTimeout(stuckT);
      stuck();
    },delay);
  }
  function makeWin(page, url, isHome) {
    const el = document.createElement("div");
    el.className = "wos-win";
    // 自動模式由整個視窗淡入。內容就緒後不再疊一層 iframe 淡入和位移。
    el.classList.toggle("still", transOff() || lightMotion() || (!isHome && autoTransition()));
    el.setAttribute("data-page", page);
    const fr = document.createElement("iframe");
    fr.className = "wos-frame";
    fr.title = nameOf(page);
    fr.allow = "autoplay; camera; microphone; display-capture; speaker-selection; clipboard-read; clipboard-write; fullscreen; picture-in-picture; web-share";
    const shade = document.createElement("i");
    shade.className = "wos-shade";
    const body = document.createElement("div");   // 內容（畫面＋開啟畫面）：放大縮小時反向縮放，只用 transform 就能裁出圖示的形狀
    body.className = "wos-body";
    const w = { el, body, frame: fr, shade, page, url, ready: false, waiters: [], crumb: null, needCrumb: false, childOpen: false, sub: false, loadT: 0, unloaded: false };
    body.appendChild(fr);
    if (!isHome) body.appendChild(launchEl(page));
    el.append(body, shade);
    sizeWin(w);
    if (!isHome) chrome(w);
    fr.addEventListener("load", () => {
      if (w.unloaded) return;
      watchTaps(w);
      try { fr.contentWindow.addEventListener("pointerdown", poke, { capture: true, passive: true }); } catch { /* 略過 */ }   // 平板背景場景等使用者停手才載（armDream）
      // A late subresource can finish after Home was revealed but before
      // its queued uncover. Keep that delivery pending for the same document.
      // When still hidden, replay cover for listeners installed during load.
      if (w.cov) w.covSent = false;
      tellCover(w);
      let p = "";
      try { p = pageOf(fr.contentWindow.location.href); } catch { p = ""; }
      if (p && p !== w.page) { w.page = p; w.url = urlOf(p); el.setAttribute("data-page", p); fr.title = nameOf(p); sizeWin(w); relabel(); }
      clearTimeout(w.loadT);
      if (w === topW()) frontChanged();
      if (isHome && !w.readyAt && !w.ready) watchHome(w,1500);
      else if (!w.ready) w.loadT = setTimeout(() => ready(w), 1500);
    });
    w.loadStarted = performance.now();
    fr.src = url;
    return w;
  }
  function ready(w, reported=false) {
    const mark=w.openMark;
    w.openMark=null;
    if (w.ready) return;
    w.ready = true;
    w.readyAt = Date.now();
    w.loadMs = Number.isFinite(w.loadStarted) ? Math.max(0, performance.now() - w.loadStarted) : 0;
    w.loadStarted = null;
    w.measured = false;
    w.el.classList.add("ready");
    if (reported && mark?.epoch===viewEpoch && w===topW() && !w.closingMotion &&
        !document.hidden && !needsRetry(w))
      window.WarmthFluid?.note?.("app-ready",performance.now()-mark.start);
    watchTaps(w);
    // The document load event can precede a deferred adapter's ready signal.
    if (w === topW()) frontChanged();
    w.waiters.splice(0).forEach((f) => f());
    checkCrumb(w);
    if (w === wins[0]) {
      clearTimeout(stuckT); stuckT = 0;
      stopStartupWatch();
      const st = document.getElementById("wos-stuck");
      if (st) st.remove();
      // An expired load timer is not a usable desktop. Only start the
      // idle countdown after the current home reports ready, including
      // retries and same-window navigations.
      poke();
      document.dispatchEvent(new Event("wos:home-ready"));
      if (!dream && (tabletWidth() ? !tabletStill() : liveWall())) armDream();
    }
    if (w === wins[0] && !dreamFront) uncover();   // 主畫面好了才拿掉開機遮罩（開場在前面時等開場）
  }
  function waitReady(w, ms, signal) {
    return new Promise(res => {
      if (w.ready || signal?.aborted) { res(w.ready); return; }
      const done = () => {
        clearTimeout(timer);
        signal?.removeEventListener("abort",done);
        const at = w.waiters.indexOf(done);
        if (at!==-1) w.waiters.splice(at,1);
        res(w.ready);
      };
      const timer = setTimeout(done,ms);
      w.waiters.push(done);
      signal?.addEventListener("abort",done,{once:true});
    });
  }
  // 主畫面露出來或藏起來時，手機的動態桌布跟著繼續或暫停（開關 App 的轉場中主畫面看得到，桌布還在動）
  // 被別的視窗整個蓋住（hid，不是收到背景的 warm）：告訴那一頁「看不見了」，它的 CSS 動畫、rAF、3D 先停（bridge.js）；露出來前再叫醒。
  // 跟 wos:park 不同：蓋住不停聲音、不取消語音，計時器照跑
  function tellCover(w) {   // 真的告訴那一頁（說過一樣的就不再說）
    if (!w || w.unloaded || !!w.covSent === !!w.cov) return;
    w.covSent = !!w.cov;
    try { w.frame.contentWindow.dispatchEvent(new CustomEvent(w.cov ? "wos:cover" : "wos:uncover")); } catch { /* 略過 */ }
  }
  // A drag can expose the Home snapshot before animations or widget work
  // resume. Keep paint eligibility separate from the delayed cover event.
  function homePaint(w, hidden) {
    if (w !== wins[0] || w.page !== "Home") return;
    try {
      w.frame.contentDocument?.documentElement?.classList.toggle("wos-home-obscured", hidden);
    } catch { /* A detached frame has nothing to paint. */ }
  }
  function setCover(w, on) {
    if (!w || w.unloaded) return;
    homePaint(w, on);
    if (!!w.cov === on) return;
    w.cov = on;
    // 露出來：那一頁要把停住的動畫全部接回去，整頁的樣式會重算一次（慢的手機要幾十毫秒）。轉場正要開始時晚兩幀再說——
    // 外殼和各頁共用一條主執行緒，同一幀做的話轉場的第一格要等它算完才出得來（按了返回慢半拍）；
    // 這兩幀裡那一頁不是還在光幕／上一張視窗後面，就是剛露出一條邊，晚 0.03 秒接著動看不出來
    if (!on && busy && window.requestAnimationFrame) {
      const go = () => tellCover(w);
      requestAnimationFrame(() => requestAnimationFrame(go));
      setTimeout(go, 120);   // 分頁在背景時 rAF 不會跑：一定會說到
      return;
    }
    tellCover(w);
  }
  // 手指拖曳時先露出下層停住的畫面。確認返回才恢復動畫、更新小組件，取消就不用喚醒。
  function showWin(w, preview = false) {
    if (preview) homePaint(w, false);
    else setCover(w, false);
    w.el.classList.remove("hid", "pre");
    if (w === wins[0]) syncDream();
  }
  function hideWin(w) { if (!w.el.classList.contains("warm")) setCover(w, true); w.el.classList.add("hid"); w.el.style.transform = ""; w.el.style.clipPath = ""; w.el.style.opacity = ""; w.el.style.willChange = ""; w.shade.style.opacity = ""; if (w === wins[0]) syncDream(); }
  function resetWin(w) { stopAnims(w.el); stopAnims(w.shade); if (w.body) { stopAnims(w.body); w.body.style.transform = ""; } w.el.style.transform = ""; w.el.style.clipPath = ""; w.el.style.opacity = ""; w.el.style.borderRadius = ""; w.el.style.willChange = ""; w.shade.style.opacity = ""; }
  function discardFrame(w) {
    clearTimeout(w.loadT);
    clearTimeout(w.warmT);
    w.waiters.splice(0).forEach(done => done());
    if (w.unloaded) return;
    w.unloaded=true;
    try {
      const frame=w.frame.contentWindow;
      frame?.dispatchEvent(new frame.CustomEvent("wos:discard"));
    } catch {}
  }
  function removeWin(w) {
    discardFrame(w);
    w.el.remove();
  }
  // 最近關掉的 App 先留著（藏起來、不畫），再打開就直接接著用，不用重新載入；四分鐘沒用就收掉。
  // 留幾個看記憶體：瀏覽器說這台有 8 GB 以上留 4 個、4 GB 留 3 個，其他（包括 iPhone，不告訴網頁記憶體大小）照舊留 2 個
  const WARM_MAX = (() => { let m = 0; try { m = Number(navigator.deviceMemory) || 0; } catch { m = 0; } return m >= 8 ? 4 : m >= 4 ? 3 : 2; })();
  // A second deep link may target a different record in the same app.
  // Normally only the latest instance is retained. Give an editor that
  // could not save its own slot until it can be checkpointed or reopened.
  const warm = new Set();
  function parked(page,url) {
    let latest, exact;
    for (const w of warm) if (w.page===page) {
      latest=w;
      if (w.url===url) exact=w;
    }
    return exact || latest;
  }
  // 只有真的重開過才多保留。大容量快取依這次建立畫面的花費分級，每 150 ms
  // 給一次機會，最多三次。小容量仍只給一次，省電模式永遠保留最後一個。
  function revisited(w) {
    const large = warmLimit() > 2;
    if (large && !w.measured) {
      // A nested app can still be loading when the shell first reveals its frame.
      // Sample once on actual reuse. Limit the impact of late images and fonts.
      try {
        const end = w.frame.contentWindow.performance.getEntriesByType("navigation")[0]?.loadEventEnd;
        if (end > 0) {
          w.loadMs = Math.max(w.loadMs, Math.min(end, w.loadMs + 650));
          w.measured = true;
        }
      } catch { /* no timing data, keep the shell's ready signal */ }
    }
    w.chances = large
      ? Math.min(3, Math.max(1, Math.ceil(w.loadMs / 150))) : 1;
    return w;
  }
  function evictionCandidate(cap, newest) {
    let victim = null, least = Infinity;
    const weigh = cap > 2;
    for (const candidate of warm) {
      if (keepsAlive(candidate)) continue;
      if (cap === 1) return candidate;
      if (candidate === newest) return victim ?? candidate;
      if (!candidate.chances) return candidate;
      // 先收回未曾重用或已用完保留次數的視窗。其餘優先釋放重建較快的，
      // 同級時仍按上次使用順序，偶發的長延遲不能一直佔住位置。
      const cost = weigh ? Math.round(Math.min(candidate.loadMs, 2000) / 20) : 0;
      if (cost < least) { least = cost; victim = candidate; }
      candidate.chances = weigh ? candidate.chances - 1 : 0;
    }
    return victim;
  }
  const NO_WARM = new Set(["Onboarding", "FirstChat", "NeonEntry", "Gashapon", "NeonCity", "Arrival", "Abyss", "Amethyst"]);   // 遊戲、3D、有自己背景音的不留
  // A screen with a failed data adapter isn't a usable snapshot. This
  // also covers immediate re-entry while its closing animation is running.
  function needsRetry(w) {
    try { return w.frame.contentDocument?.documentElement?.dataset.wosRetry === "adapter"; }
    catch { return false; }
  }
  // 多工選單還在收合時，底下的視窗要維持隔離。只更新選單結束後應有的狀態。
  function setParkedInput(w, parked) {
    if (w.page === "Main" && !switcherUI?.holdInert?.(w.el, parked)) w.el.inert = parked;
  }
  function park(w) {
    if (!w || w === wins[0]) return;
    if (NO_WARM.has(w.page) || !w.ready || w.unloaded || needsRetry(w)) { removeWin(w); return; }
    for (const old of warm) {
      if (old!==w && old.page===w.page && !keepsAlive(old)) {
        warm.delete(old); removeWin(old);
      }
    }
    resetWin(w);
    setParkedInput(w, true);
    w.el.classList.remove("top", "lift"); w.el.classList.add("hid", "warm"); w.el.style.visibility = "";
    try { w.frame.contentWindow.dispatchEvent(new CustomEvent("wos:park")); } catch { /* 略過 */ }   // 讓畫面停掉還在播的聲音
    warm.delete(w); warm.add(w);
    clearTimeout(w.warmT);
    const expire = () => {
      if (!warm.has(w)) return;
      if (keepsAlive(w)) { w.warmT = setTimeout(expire, 60000); return; }
      warm.delete(w); removeWin(w); recentsChanged();
    };
    w.warmT = setTimeout(expire, 240000);
    // 太多留著的畫面：先收最久沒用的，但正在背景放歌的（一起聽）不收，歌才不會斷
    trimWarm(w);
    recentsChanged();
  }
  function warmLimit() {
    const fluid = window.WarmthFluid;
    return fluid?.config.mode === "eco" || fluid?.policy.lowMemory ? 1 : WARM_MAX;
  }
  function trimWarm(w) {
    const cap = warmLimit();
    while (warm.size > cap) {
      const v = evictionCandidate(cap, w);
      if (!v) break;
      warm.delete(v); removeWin(v);
    }
  }
  // A stricter limit also applies to already parked documents. Use the
  // ordinary discard path so drafts are flushed and live work stays alive.
  window.addEventListener("warmth:fluid", () => {
    if (warm.size <= warmLimit()) return;
    trimWarm();
    recentsChanged();
  });
  // 畫面自己說「我在背景還有事（例如正在放歌）」：window.__wosKeep() 回 true 就先不收
  // Reuse the explicit save checkpoint. Do not fire beforeunload to size
  // the cache: teardown listeners can stop a live recording or subscription.
  function canCheckpoint(f,reason) {
    return f.document.dispatchEvent(new f.CustomEvent("wos:before-update",{
      cancelable:true,detail:{reason}
    }));
  }
  function keepsAlive(w) {
    if (!w || w.unloaded) return false;
    try {
      const f=w.frame.contentWindow;
      return !!f && (!!f.__wosKeep?.() || (w.ready && !canCheckpoint(f,"eviction")));
    } catch { return true; }
  }
  const closing = new Map();
  function parkAfterTransition(w) {
    const finish = (resume = false) => {
      clearTimeout(timer);
      closing.delete(w);
      if (wins.includes(w)) return;
      if (!resume) return park(w);
      resetWin(w);
      w.el.classList.remove("top", "lift");
      try {
        const frame=w.frame.contentWindow;
        frame.dispatchEvent(new frame.CustomEvent("wos:park",{detail:{reopening:true}}));
        frame.dispatchEvent(new frame.CustomEvent("wos:unpark"));
      } catch { /* unavailable cross-origin document */ }
      w.el.style.visibility="";
      return w;
    };
    const timer = setTimeout(finish, 260);
    closing.set(w, finish);
  }
  // Only an opted-in app can accept an explicit tab link without
  // replacing its document. Never forward queries or cross-identity data.
  function routeTab(w, url) {
    if (!url || !w?.ready || w.unloaded || needsRetry(w)) return false;
    try {
      const frame=w.frame.contentWindow, app=frame.WOS;
      if (app?.page!==w.page || typeof app.openTabLink!=="function" || app.isCurrentProfile?.()===false) return false;
      const next=new URL(url, OS_BASE), current=new URL(frame.location.href);
      if (!next.hash || next.search || current.search || next.origin!==location.origin ||
          current.origin!==next.origin || current.pathname!==next.pathname ||
          app.openTabLink(next.hash)!==true) return false;
      w.url=next.href;
      return true;
    } catch { return false; }
  }
  function reusableLink(w,url) {
    return !url || routeTab(w,url) || w.url===url;
  }
  function unpark(page, url, target) {
    for (const [pending, finish] of closing) {
      if (target) break;
      if (pending.page !== page) continue;
      if (pending.ready && !pending.unloaded && !NO_WARM.has(page) && !needsRetry(pending) && reusableLink(pending,url)) {
        const resumed=finish(true);
        if (resumed) return revisited(resumed);
      } else finish();
    }
    const w = target || parked(page,url);
    if (!w || !warm.has(w)) return null;
    if (w.unloaded || needsRetry(w) || !reusableLink(w,url)) {
      if (!keepsAlive(w)) { warm.delete(w); removeWin(w); }
      return null;
    }
    warm.delete(w);
    clearTimeout(w.warmT);
    w.el.classList.remove("warm");
    setParkedInput(w, false);
    try { w.frame.contentWindow.dispatchEvent(new CustomEvent("wos:unpark")); } catch { /* 略過 */ }
    return revisited(w);
  }
  function labelWindow(w){
    if(!w.layoutButton)return;
    const classes=w.el.classList;
    const labels=[w.frame.title];
    if(classes.contains('top'))labels.push('目前視窗');
    if(classes.contains('wos-pinned'))labels.push('已置頂');
    if(classes.contains('wos-max'))labels.push('已最大化');
    const name=labels.join('，');
    w.el.setAttribute('aria-label',name);
    w.layoutButton.setAttribute('aria-label',name+'，視窗布局');
  }
  // A navigation and its frame load can occur in either order. Notify
  // listeners after the stack settles, without passing any page data.
  let frontQueued = false;
  function frontChanged() {
    if (frontQueued) return;
    frontQueued = true;
    queueMicrotask(() => {
      frontQueued = false;
      window.dispatchEvent(new Event("wos:front"));
    });
  }
  function markTop() {
    wins.forEach((w,i)=>{
      w.el.classList.toggle('top',i===wins.length-1);
      labelWindow(w);
      w.el.style.zIndex=String(w.el.classList.contains('wos-pinned')?wins.length+1:i+1);
    });
    const front=topW();
    if(front)front.usedAt=Date.now();   // 手機多工切換器依最近使用的時間排卡片
    recentsChanged();
    frontChanged();
    rememberDesktop();
    syncDream();
    try { window.WarmthIsland && window.WarmthIsland.refresh(); } catch { /* 略過 */ }   // 換畫面：靈動島重新判斷要不要顯示（例如回到時鐘時藏起計時器）
    try { window.WarmthOST && window.WarmthOST.sync(); } catch { /* 略過 */ }   // 換畫面：App 配樂換成這個畫面的那首
  }
  function wake(w) {   // 被卸載的中間視窗要露出來前重新載入
    if (!w.unloaded) return;
    w.unloaded = false; w.ready = false; w.cov = false; w.covSent = false; w.el.classList.remove("ready");
    w.loadStarted = performance.now();
    // Set the URL before insertion. A discarded frame has no browsing context.
    w.frame.src = w.url;
    if (w.frame.parentNode !== w.body) w.body.prepend(w.frame);
  }
  // 「加入應用」的常用清單：這五個不用等主畫面載入就能放進桌面、工作區、啟動還原
  const desktopApps=new Map([['Main','聊天'],['Chizu','芝芝 AI'],['WorldBook','世界書'],['Album','相簿'],['Clock','時鐘']]);
  // 可以放進桌面的 App＝主畫面的 A 表（os/home-library.js 用 WarmthOS.setAppCatalog 交給外殼），扣掉不留在背景的遊戲、3D、有自己背景音的頁面（NO_WARM）。
  // 主畫面還沒交清單（舊的離線快取、載入失敗）時只有上面那五個，照實說。
  const appCatalog=new Map();
  let catalogDone=null;
  const catalogReady=new Promise((ok)=>{catalogDone=ok;});
  const deskable=(page)=>typeof page==='string'&&page!=='Home'&&!NO_WARM.has(page)&&(desktopApps.has(page)||appCatalog.has(page)||page==='Notes');
  function catalogLoaded(ms){
    if(appCatalog.size)return Promise.resolve(true);
    return Promise.race([catalogReady,new Promise((ok)=>setTimeout(()=>ok(false),ms))]);
  }
  function searchLinks(){
    const links=new Map();
    try{
      const home=wins[0]?.frame?.contentWindow?.WOS?.instance?.();
      for(const {id,name,href,keys} of home?.searchLinks?.()||[]){
        const match=/^([\w-]+)(?:\.dc)?\.html#[a-zA-Z0-9_?&=./-]{1,180}$/.exec(href);
        if(!match || !/^[\w-]{1,60}$/.test(id) || !appCatalog.has(match[1]) ||
          pageFile(match[1])!==href.split('#')[0])continue;
        const page='link:'+id;
        links.set(page,{href,item:{page,name:String(name||'').slice(0,30),keys:String(keys||'').slice(0,220)}});
      }
    }catch{/* Home is still loading or restarting. */}
    return links;
  }
  function setAppCatalog(list){
    if(!Array.isArray(list))return 0;
    appCatalog.clear();
    for(const it of list.slice(0,300)){
      const page=it&&it.page;
      // 只收主畫面真的打得開的頁面：代號合法、檔名和外殼算出來的一樣（不帶 #、? 的那種入口）
      if(typeof page!=='string'||!/^[\w-]{1,40}$/.test(page)||page==='Home'||pageFile(page)!==it.file)continue;
      appCatalog.set(page,{name:String(it.name||'').trim().slice(0,20),keys:String(it.keys||'').slice(0,200)});
    }
    catalogDone(true);
    return appCatalog.size;
  }
  const freeLimit=5;
  function trimDeep() {   // 疊太深就先卸載中間的視窗省記憶體，回來時再重新載入
    // Keep the original depth for normal navigation and phone screens.
    const five=tiles.length===freeLimit || (wins.length>freeLimit &&
      wins.slice(-freeLimit).every(w=>deskable(w.page)));
    const depth=innerWidth<640?2:five?freeLimit:4;
    for (let i = 1; i < wins.length - depth; i++) {
      const w = wins[i];
      // The stack and the parked cache must agree. In particular, Notes
      // raises its flag only after a failed save. Recheck on the next
      // trim so a successful retry doesn't pin that editor indefinitely.
      if (w.unloaded || keepsAlive(w)) continue;
      discardFrame(w);
      resetCrumb(w);
      w.ready = false; w.el.classList.remove("ready");
      // A navigation to about:blank adds to the *joint* session history.
      // The next browser Back can revive this hidden page and swallow the
      // shell's popstate. Detach its context, keeping the chrome and loader.
      w.frame.remove();
    }
  }

  // 「‹ 上一頁」、底部 Home 條、左緣滑回
  // 分割既有視窗，不複製 iframe，保留輸入和編輯狀態。
  let tiles=[], tileMode='';
  function leaveTiles(){
    for(const w of tiles){
      w.finishGesture?.();
      if(w.el.classList.contains('wos-pinned'))w.el.style.zIndex=String(wins.indexOf(w)+1);
      w.el.classList.remove('wos-tiled','wos-free','wos-pinned','wos-max','wos-min');
      labelWindow(w);
      if(w===topW())showWin(w);
      for(const prop of ['x','y','w','h']) w.el.style.removeProperty('--tile-'+prop);
      if(w!==topW()) hideWin(w);
    }
    tiles=[]; tileMode='';
  }
  const geometryKey='warmth.os.geometry.v1';
  function savedGeometry(){
    try{
      const data=JSON.parse(localStorage.getItem(geometryKey));
      if(data&&typeof data==='object'&&!Array.isArray(data))return data;
    }catch{}
    return null;
  }
  function readBox(page){
    const rect=savedGeometry()?.[page];
    if(!Array.isArray(rect)||rect.length!==4||!rect.every(Number.isFinite))return null;
    const [x,y,w,h]=rect;
    return {x,y,w,h};
  }
  function persistBoxes(items,boxes=savedGeometry()){
    rememberDesktop();
    if(!boxes)return;
    for(const item of items){
      if(!item.freeBox)continue;
      const {x,y,w,h}=item.freeBox;
      boxes[item.page]=[x,y,w,h];
    }
    try{localStorage.setItem(geometryKey,JSON.stringify(boxes));}
    catch{toast('無法保存視窗位置');}
  }
  function drawBox(win){
    const style=win.el.style;
    for(const k of ['x','y','w','h']){
      const prop='--tile-'+k, value=win.freeBox[k]+'px';
      if(style.getPropertyValue(prop)!==value)style.setProperty(prop,value);
    }
  }
  function fitTiles(){
    if(!tiles.length)return;
    if(tileMode==='free'){
      const W=layer.clientWidth,H=layer.clientHeight;
      if(W<640 || H<340)return leaveTiles();
      tiles.forEach((win,i)=>{
        win.finishGesture?.();
        const box=win.freeBox ||= readBox(win.page) || {x:16+i*64,y:12+i*48,w:W*.57,h:H*.7};
        box.w=Math.max(320,Math.min(W,box.w));
        box.h=Math.max(340,Math.min(H,box.h));
        box.x=Math.max(0,Math.min(W-box.w,box.x));
        box.y=Math.max(0,Math.min(H-box.h,box.y));
        drawBox(win);
      });
      return;
    }
    const cols=tileMode==='rows'?1:2, rows=tileMode==='cols'?1:2;
    const width=layer.clientWidth/cols, height=layer.clientHeight/rows;
    if(width<320 || height<340 || layer.clientWidth<640){ leaveTiles(); return; }
    tiles.forEach((w,i)=>{
      for(const [k,v] of Object.entries({x:i%cols*width+3,y:Math.floor(i/cols)*height+3,w:width-6,h:height-6}))
        w.el.style.setProperty('--tile-'+k,v+'px');
    });
  }
  function tileWindows(mode){
    if(busy)return;
    if(mode==='single'){ leaveTiles(); return; }
    const count=mode==='free'?Math.min(freeLimit,Math.max(1,wins.length-1)):mode==='grid'?4:2;
    if(wins.length<=count){ toast('請先開啟 '+count+' 個應用'); return; }
    if(mode!=='free' && mode!=='cols' && layer.clientHeight<680){ toast('視窗高度不足，請改用左右分割'); return; }
    leaveTiles();
    tiles=wins.slice(-count); tileMode=mode;
    for(const w of tiles){
      wake(w); showWin(w); w.el.classList.add('wos-tiled'); w.el.classList.toggle('wos-free',mode==='free');
    }
    fitTiles();
    rememberDesktop();   // 換了排列：目前這個虛擬桌面（和打開的啟動還原）跟著記
  }
  function activateTile(w){
    if(!tiles.includes(w)||busy||w===topW())return;
    const index=wins.indexOf(w);
    if(index<1)return;
    wins.splice(index,1); wins.push(w); markTop(); relabel();
  }
  function freeControl(win,resize){
    const b=document.createElement('button');
    b.type='button';
    b.className=resize?'wos-grip':'wos-drag';

    b.title=(resize?'調整大小':'移動視窗')+'（拖曳或方向鍵）';
    function label(){
      b.textContent=resize?'◢':'⠿  '+win.frame.title;
      b.setAttribute('aria-label',win.frame.title+' '+b.title);
    }
    label();
    (win.relabelers||(win.relabelers=[])).push(label);
    win.frame.addEventListener('load',()=>queueMicrotask(label));
    b.onfocus=()=>activateTile(win);
    let drag=null, frame=0;
    const enabled=()=>tileMode==='free' && tiles.includes(win) &&
      !win.el.classList.contains('wos-max') && !win.el.classList.contains('wos-min');
    function adjust(start,dx,dy,preview){
      const box=win.freeBox;
      if(resize){
        box.w=Math.max(320,Math.min(start.width-box.x,start.w+dx));
        box.h=Math.max(340,Math.min(start.height-box.y,start.h+dy));
      }else{
        box.x=Math.max(0,Math.min(start.width-box.w,start.x+dx));
        box.y=Math.max(0,Math.min(start.height-box.h,start.y+dy));
        // Move one compositor layer. Commit layout when the pointer is released.
        if(preview && 'translate' in win.el.style){
          win.el.style.translate=(box.x-start.x)+'px '+(box.y-start.y)+'px';
          return;
        }
      }
      drawBox(win);
    }
    function origin(){
      return {...win.freeBox,width:layer.clientWidth,height:layer.clientHeight};
    }
    function paint(){
      frame=0;
      if(drag && enabled())adjust(drag,drag.dx,drag.dy,true);
    }
    function finish(cancel=false){
      if(!drag)return;
      const last=drag;
      drag=null;
      win.finishGesture=null;
      cancelAnimationFrame(frame);
      frame=0;
      if(b.hasPointerCapture(last.pointer))b.releasePointerCapture(last.pointer);
      win.el.style.removeProperty('translate');
      if(!enabled())return;
      adjust(last,cancel?0:last.dx,cancel?0:last.dy,false);
      if(!cancel && (last.dx||last.dy))persistBoxes([win]);
    }
    function track(e){
      if(!drag || e.pointerId!==drag.pointer)return false;
      drag.dx=e.clientX-drag.left;
      drag.dy=e.clientY-drag.top;
      return true;
    }
    b.onpointerdown=e=>{
      if(e.button!==0||!e.isPrimary||!enabled()||win.finishGesture)return;
      activateTile(win);
      b.setPointerCapture(e.pointerId);
      drag={...origin(),left:e.clientX,top:e.clientY,pointer:e.pointerId,dx:0,dy:0};
      win.finishGesture=finish;
    };
    b.onpointermove=e=>{
      if(track(e)&&!frame)frame=requestAnimationFrame(paint);
    };
    b.onpointerup=e=>{if(track(e))finish();};
    b.onpointercancel=e=>{if(drag?.pointer===e.pointerId)finish(true);};
    b.onlostpointercapture=e=>{if(drag?.pointer===e.pointerId)finish();};
    b.onkeydown=e=>{
      if(drag&&e.key==='Escape'){
        e.preventDefault(); e.stopPropagation(); finish(true); return;
      }
      const delta={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
      if(!delta||win.finishGesture||!enabled())return;
      e.preventDefault(); e.stopPropagation();
      const step=e.shiftKey?1:12;
      adjust(origin(),delta[0]*step,delta[1]*step,false);
      persistBoxes([win]);
    };
    win.el.append(b);
  }
  function maximizeFree(target){
    for(const win of tiles)win.finishGesture?.();
    rememberDesktop();
    for(const item of tiles){
      item.el.classList.toggle('wos-max',item===target);
      labelWindow(item);
      if((target&&item!==target)||item.el.classList.contains('wos-min'))hideWin(item);
      else showWin(item);
    }
  }
  function switchRecent(target){
    const index=wins.indexOf(target);
    if(busy||index<1||target===topW())return;
    if(tiles.includes(target)){
      if(tileMode==='free'){
        target.el.classList.remove('wos-min');
        maximizeFree(null);
      }
      activateTile(target);
      return;
    }
    leaveTiles();
    hideWin(topW());
    wins.splice(index,1);
    wins.push(target);
    wake(target); resetWin(target); showWin(target);
    markTop(); relabel(); trimDeep();
  }
  // 同一工作階段的桌面共用現有應用，避免複製文件或重載草稿。
  const desktops=new Map();
  const desktopPrefix='warmth.os.desktop.v1.';
  function readDesktop(data){
    const {mode,items,active}=data;
    if(!Array.isArray(items)||!['','cols','rows','grid','free'].includes(mode))return;
    const count=items.length;
    if(!count||count>freeLimit||(mode!=='free'&&count!==(!mode?1:mode==='grid'?4:2)))return;
    if(new Set(items.map(i=>i.page)).size!==count)return;
    const restored=[];
    for(const item of items){
      const {page,box}=item;
      if(typeof page!=='string'||!page||page==='Home')return;
      if(mode==='free'&&(!box||![box.x,box.y,box.w,box.h].every(Number.isFinite)))return;
      const win=wins.slice(1).reverse().find(w=>w.page===page);
      restored.push({page,win,box:mode==='free'?{x:box.x,y:box.y,w:box.w,h:box.h}:null,
        pinned:mode==='free'&&item.pinned===true,minimized:mode==='free'&&item.minimized===true,
        maximized:mode==='free'&&item.maximized===true});
    }
    const focus=restored.find(i=>i.page===active);
    if(!focus||focus.minimized||restored.some(i=>i.maximized&&i!==focus)||restored.filter(i=>i.pinned).length>1)return;
    return {items:restored,mode,active:focus.win,activePage:active,persistent:true};
  }
  async function restoreDesktop(state){
    // 手機寬度（<640）沒有分割畫面：只打開工作區的主視窗，其他 App 放進背景，從多工切換器回去。
    if(!busy&&visible&&layer.clientWidth<640)return restorePhone(state);
    if(busy||layer.clientWidth<640||layer.clientHeight<340)return false;
    for(const item of state.items){
      if(item.win)continue;
      if(!deskable(item.page)||busy||!visible)return false;
      const existing=wins.find(w=>w.page===item.page);
      if(!existing)await push(item.page,urlOf(item.page));
      item.win=existing||topW();
      if(item.win?.page!==item.page)return false;
    }
    if(busy||!visible||state.items.some(i=>!wins.includes(i.win)))return false;
    if(state.persistent)state.active=state.items.find(i=>i.page===state.activePage).win;
    leaveTiles();
    switchRecent(state.active);
    if(!state.mode)return true;
    tiles=state.items.map(item=>item.win);
    tileMode=state.mode;
    for(const {win,box,pinned,minimized} of state.items){
      wake(win);showWin(win);
      win.el.classList.add('wos-tiled');
      if(box){
        win.freeBox={...box};
        win.el.classList.add('wos-free');
        win.el.classList.toggle('wos-pinned',pinned);
        win.el.classList.toggle('wos-min',minimized);
      }
    }
    if(tileMode==='free')maximizeFree(state.items.find(item=>item.maximized)?.win);
    fitTiles();markTop();
    return true;
  }
  function currentDesktopItems(){
    return (tiles.length?tiles:[topW()]).map(win=>({
        win,box:tileMode==='free'?{...win.freeBox}:null,
        pinned:win.el.classList.contains('wos-pinned'),
        minimized:win.el.classList.contains('wos-min'),
        maximized:win.el.classList.contains('wos-max')
      }));
  }
  function desktopOwner(){
    try { return JSON.parse(localStorage.getItem('yowen_session')||'null')?.id || ''; }
    catch { return ''; }
  }
  function resumeKey(){
    const id=desktopOwner();
    return id?'warmth.os.resume.v1.'+encodeURIComponent(id):null;
  }
  let bootResumeKey=null;
  function saveLastDesktop(key){
    if(!visible||busy||layer.clientWidth<640)return;
    const items=currentDesktopItems().map(({win,...rest})=>({...rest,page:win.page}));
    const data={items,mode:tileMode,active:topW().page};
    const valid=items.every(item=>deskable(item.page))&&readDesktop(data);
    localStorage.setItem(key,JSON.stringify(valid?data:{}));
  }
  function checkpointDesktop(){
    if(tiles.some(win=>win.finishGesture))return;
    try{
      if(bootResumeKey&&bootResumeKey===resumeKey()&&localStorage.getItem(bootResumeKey))saveLastDesktop(bootResumeKey);
    }catch{toast('上次布局未能儲存');}
    checkpointDesk();
  }
  let desktopTimer;
  function rememberDesktop(){
    clearTimeout(desktopTimer);
    desktopTimer=setTimeout(checkpointDesktop,450);
  }
  function suspendDesktop(){
    nextView();
    for(const win of tiles)win.finishGesture?.(true);
    checkpointDesktop();
  }
  window.addEventListener('pagehide',suspendDesktop);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspendDesktop();});
  async function resumeDesktop(){
    try{
      bootResumeKey=resumeKey();
      if(!bootResumeKey||wins.length!==1||window.innerWidth<640)return;
      const raw=localStorage.getItem(bootResumeKey);
      if(!raw||layer.clientWidth<640)return;
      const state=readDesktop(JSON.parse(raw));
      if(!state)return;
      // 布局裡有常用五個以外的 App：等主畫面交出 App 清單（最多 4 秒）再判斷能不能打開
      if(state.items.some(i=>!deskable(i.page))&&(!(await catalogLoaded(4000))||wins.length!==1))return;
      if(state.items.some(i=>!deskable(i.page)))return;
      if(['grid','rows'].includes(state.mode)&&layer.clientHeight<680)return;
      if(await restoreDesktop(state))resumedRaw=raw;
    }catch{ /* 儲存不可用時維持普通啟動 */ }
    finally{ deskBoot(); }
  }
  let resumedRaw='';
  // ---------- 虛擬桌面（寬度 ≥640）：2 到 4 個，每個桌面記得自己的布局 ----------
  // 存在 localStorage 的 warmth.vdesk.v1.<帳號>＝{v:1, active:<桌面 id>, desks:[{id, name, layout:{items,mode,active}|null}], updatedAt}。
  // 不是 warmth.local.*：yw-idn 依身分分開（小號是 idn:<id>:…），照常雲端同步。每次寫都先重讀再改，不認得的欄位原樣留著；讀不懂的整份另存 .bak。
  // 舊的工作區範本（warmth.local.workspace.*）和舊的兩個桌面名稱（warmth.local.desktops.*，YWPreferences.desktopNames）都不動：
  // 第一次沒有存檔時用舊名稱當起點；改名時前兩個名稱也寫回舊鍵，退回舊版時名稱還在。
  // 同一次開機裡，切走的桌面留著那些視窗本身（liveDesks：同一份文件、草稿不重載）；重新整理後照存的布局重新打開。
  // 重新整理後，目前這個桌面存的布局要等你打開過（切過去、或按「打開存的布局」）才會再被更新，免得順手開的 App 把它蓋掉。
  const DESK_MIN=2, DESK_MAX=4, DESK_KEY='warmth.vdesk.v1.';
  const liveDesks=new Map();
  let activeDesk='', deskLoaded=true, deskOwner=null, deskNote='';
  const deskKey=(owner)=>owner?DESK_KEY+encodeURIComponent(owner):'';
  const deskId=()=>'d'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
  function deskLayout(data){
    if(!data||typeof data!=='object'||!Array.isArray(data.items))return null;
    const items=data.items.map((i)=>{
      const o={page:i&&i.page};
      if(i&&i.box&&typeof i.box==='object')o.box={x:+i.box.x,y:+i.box.y,w:+i.box.w,h:+i.box.h};
      for(const k of ['pinned','minimized','maximized'])if(i&&i[k]===true)o[k]=true;
      return o;
    });
    const clean={items,mode:data.mode,active:data.active};
    return readDesktop(clean)?clean:null;
  }
  function deskDefaults(owner){
    let names=['桌面 1','桌面 2'];
    try{
      const old=window.YWPreferences?.desktopNames?.(owner);
      if(Array.isArray(old)&&old.length===2)names=old;
    }catch{}
    return {v:1,active:'d1',desks:names.map((name,i)=>({id:'d'+(i+1),name,layout:null}))};
  }
  function readDesks(owner){
    const key=deskKey(owner);
    let raw=null;
    try{raw=key?localStorage.getItem(key):null;}catch{}
    if(raw==null)return deskDefaults(owner);
    try{
      const rec=JSON.parse(raw);
      if(!rec||typeof rec!=='object'||rec.v!==1||!Array.isArray(rec.desks))throw Error('格式');
      const ids=new Set(), names=new Set(), desks=[];
      rec.desks.slice(0,DESK_MAX).forEach((d,i)=>{
        if(!d||typeof d!=='object')return;
        let id=typeof d.id==='string'&&/^[\w-]{1,24}$/.test(d.id)?d.id:'d'+(i+1)+'x';
        while(ids.has(id))id+='x';
        let name=typeof d.name==='string'?d.name.trim().slice(0,32):'';
        if(!name||names.has(name))name='桌面 '+(i+1);
        while(names.has(name))name+='′';
        ids.add(id);names.add(name);
        desks.push({...d,id,name,layout:deskLayout(d.layout)});
      });
      if(desks.length<DESK_MIN)throw Error('太少');
      return {...rec,desks,active:desks.some((d)=>d.id===rec.active)?rec.active:desks[0].id};
    }catch{
      // 讀不懂：整份另存 .bak（只存一次），先用兩個空的桌面，打開布局對話框時照實說
      try{if(localStorage.getItem(key+'.bak')===null)localStorage.setItem(key+'.bak',raw);}catch{}
      deskNote='桌面設定讀不懂，已另存一份備份，先用兩個空的桌面';
      return deskDefaults(owner);
    }
  }
  // change(rec) 回 false＝不寫。成功回寫好的紀錄；這個瀏覽器存不了、或帳號已經換了回 null。
  function writeDesks(owner,change){
    const key=deskKey(owner);
    if(!key||owner!==desktopOwner()||window.YWIdn?.isCurrent?.()===false)return null;
    const rec=readDesks(owner);   // 先重讀：別的分頁或雲端同步改過的不會被蓋掉
    if(change(rec)===false)return rec;
    rec.updatedAt=Date.now();
    try{
      const raw=JSON.stringify(rec);
      localStorage.setItem(key,raw);
      return localStorage.getItem(key)===raw?rec:null;
    }catch{return null;}
  }
  function deskState(){
    const owner=desktopOwner();
    const rec=readDesks(owner);
    if(deskOwner!==owner||!rec.desks.some((d)=>d.id===activeDesk)){
      // 第一次、換了帳號、或目前這個桌面在別台被移除了：跟著存檔走
      if(deskOwner!==owner)liveDesks.clear();
      deskOwner=owner;
      activeDesk=rec.active;
      deskLoaded=!rec.desks.find((d)=>d.id===activeDesk)?.layout;
    }
    return rec;
  }
  function deskBoot(){
    try{
      const rec=deskState();
      const desk=rec.desks.find((d)=>d.id===activeDesk);
      // 啟動還原打開的就是這個桌面存的布局：當作已經打開過
      if(desk?.layout&&resumedRaw&&JSON.stringify(deskLayout(JSON.parse(resumedRaw)))===JSON.stringify(desk.layout))deskLoaded=true;
    }catch{ /* 儲存不可用時桌面只在這次開機有效 */ }
  }
  // 目前畫面上的布局：null＝只有主畫面；undefined＝有不能放進桌面的 App（遊戲、3D…）
  function currentDeskData(){
    const front=topW();
    if(!front||front===wins[0])return null;
    const data={items:currentDesktopItems().map(({win,...rest})=>({...rest,page:win.page})),mode:tileMode,active:front.page};
    if(!data.items.every((i)=>deskable(i.page)))return undefined;
    return deskLayout(data)||undefined;
  }
  function checkpointDesk(){
    if(!visible||busy||!layer||layer.clientWidth<640||!deskLoaded||!activeDesk)return;
    const data=currentDeskData();
    if(!data)return;   // 只有主畫面、或有不能放的 App：保留上次存的
    const id=activeDesk;
    writeDesks(desktopOwner(),(rec)=>{
      const d=rec.desks.find((x)=>x.id===id);
      if(!d||JSON.stringify(d.layout)===JSON.stringify(data))return false;
      d.layout=data;rec.active=id;
    });
  }
  const deskApps=(desk)=>{
    const snap=liveDesks.get(desk.id);
    const pages=snap?snap.items.map((i)=>i.page):desk.layout?desk.layout.items.map((i)=>i.page):[];
    return pages.map((p)=>nameOf(p,appCatalog.get(p)?.name||p));
  };
  // 切到另一個桌面：先記住目前這個（視窗本身＋存檔），再打開目標桌面（同一次開機留著的視窗優先，其次照存的布局打開）
  async function switchDesk(id,{save=true}={}){
    const owner=desktopOwner();
    const rec=deskState();
    const target=rec.desks.find((d)=>d.id===id);
    if(!target)return {ok:false,text:'找不到這個桌面，可能已經在別的裝置移除了'};
    if(busy||!visible||layer.clientWidth<640)return {ok:false,text:'現在不能切換桌面，請稍後再試一次'};
    const same=id===activeDesk;
    const snap=same?null:liveDesks.get(id);
    const live=!!snap&&snap.items.every((i)=>wins.includes(i.win)&&i.win.page===i.page);
    let state=live?snap:null;
    if(!state&&target.layout){
      if(target.layout.items.some((i)=>!deskable(i.page)))await catalogLoaded(4000);
      state=readDesktop(target.layout);
      const missing=state?state.items.filter((i)=>!i.win&&!deskable(i.page)).map((i)=>nameOf(i.page)):[];
      if(!state||missing.length)return {ok:false,text:'「'+target.name+'」裡的 '+(missing.join('、')||'App')+' 不能自動打開，請先從主畫面打開再切換'};
    }
    if(state&&['grid','rows'].includes(state.mode)&&layer.clientHeight<680)
      return {ok:false,text:'視窗高度不足：「'+target.name+'」要上下排列，請把視窗拉高再切換'};
    if(same&&!state)return {ok:true,text:'已經在「'+target.name+'」'};
    const win=topW();
    let kept='';
    if(!same&&save&&deskLoaded){
      liveDesks.set(activeDesk,{items:currentDesktopItems().map((i)=>({...i,page:i.win.page})),mode:tileMode,active:win});
      const data=currentDeskData();
      const from=activeDesk;
      if(data)writeDesks(owner,(r)=>{const d=r.desks.find((x)=>x.id===from);if(!d)return false;d.layout=data;});
      else if(data===undefined)kept='・'+nameOf(win.page)+' 不能放進桌面，原本的桌面保留上次存的布局';
    }
    const goal=state||{items:[{win}],mode:'',active:win};
    if(!(await restoreDesktop(goal)))return {ok:false,text:'「'+target.name+'」沒有完整打開，請確認目前開著的 App 後再試一次'};
    activeDesk=id;deskLoaded=true;liveDesks.delete(id);
    window.dispatchEvent(new Event('warmth:desk-change'));
    const data=currentDeskData();
    const saved=writeDesks(owner,(r)=>{
      const d=r.desks.find((x)=>x.id===id);
      if(!d)return false;
      r.active=id;
      if(data)d.layout=data;
    });
    return {ok:true,text:target.name+(snap&&!live?'・先前的 App 已關閉，改用存的布局':'')+kept+(saved?'':'・這個瀏覽器沒辦法保存桌面，重新整理後不會記得')};
  }
  function addDesk(){
    const owner=desktopOwner();
    const rec=deskState();
    const full={ok:false,text:'最多 '+DESK_MAX+' 個桌面，已經有 '+DESK_MAX+' 個了。要再加，請先移除一個不用的桌面（只刪它的布局，App 不會關）。'};
    if(rec.desks.length>=DESK_MAX)return full;
    let n=1;
    while(rec.desks.some((d)=>d.name==='桌面 '+n))n++;
    const desk={id:deskId(),name:'桌面 '+n,layout:null};
    const saved=writeDesks(owner,(r)=>{if(r.desks.length>=DESK_MAX)return false;r.desks.push(desk);});
    if(!saved)return {ok:false,text:'這個瀏覽器沒辦法保存桌面設定，沒有新增'};
    if(!saved.desks.some((d)=>d.id===desk.id))return full;
    return {ok:true,text:'已新增「'+desk.name+'」（'+saved.desks.length+' / '+DESK_MAX+'），按它就切過去'};
  }
  function renameDesk(id,value){
    const owner=desktopOwner();
    const rec=deskState();
    const index=rec.desks.findIndex((d)=>d.id===id);
    if(index<0)return {ok:false,text:'找不到這個桌面，可能已經在別的裝置移除了'};
    const name=String(value||'').trim()||'桌面 '+(index+1);
    if(name.length>32)return {ok:false,text:'名稱最多 32 字'};
    if(rec.desks.some((d)=>d.id!==id&&d.name===name))return {ok:false,text:'已經有叫「'+name+'」的桌面'};
    const saved=writeDesks(owner,(r)=>{
      const d=r.desks.find((x)=>x.id===id);
      if(!d||r.desks.some((x)=>x.id!==id&&x.name===name))return false;
      d.name=name;
    });
    if(!saved||saved.desks.find((d)=>d.id===id)?.name!==name)return {ok:false,text:'這個瀏覽器不能保存名稱'};
    // 舊鍵只認兩個名稱：寫回前兩個，退回舊版時名稱還在（失敗不影響新的存檔）
    try{window.YWPreferences?.desktopNames?.(owner,saved.desks.slice(0,2).map((d)=>d.name));}catch{}
    return {ok:true,text:'已改名為「'+name+'」'};
  }
  async function removeDesk(id){
    const owner=desktopOwner();
    const rec=deskState();
    const index=rec.desks.findIndex((d)=>d.id===id);
    if(index<0)return {ok:false,text:'找不到這個桌面，可能已經在別的裝置移除了'};
    if(rec.desks.length<=DESK_MIN)return {ok:false,text:'至少要留 '+DESK_MIN+' 個桌面'};
    const next=rec.desks[index-1]||rec.desks[index+1];
    if(id===activeDesk){
      // 移除目前這個：開著的 App 不關，切到旁邊的桌面（不把這個桌面的布局寫進別的桌面）
      const r=await switchDesk(next.id,{save:false});
      if(!r.ok)return r;
    }
    const saved=writeDesks(owner,(r)=>{
      if(r.desks.length<=DESK_MIN||!r.desks.some((d)=>d.id===id))return false;
      r.desks=r.desks.filter((d)=>d.id!==id);
      if(r.active===id)r.active=next.id;
    });
    if(!saved||saved.desks.some((d)=>d.id===id))return {ok:false,text:'這個瀏覽器沒辦法保存桌面設定，沒有移除'};
    liveDesks.delete(id);
    const name=rec.desks[index].name;
    try{window.YWPreferences?.desktopNames?.(owner,saved.desks.slice(0,2).map((d)=>d.name));}catch{}
    return {ok:true,text:'已移除「'+name+'」，開著的 App 都還在'};
  }
  function virtualDesktopControls(dialog,group){
    const owner=desktopOwner();
    const box=document.createElement('section');
    box.className='wos-desks';
    box.setAttribute('aria-label','虛擬桌面');
    const head=document.createElement('div');
    head.className='wos-desk-head';
    const bar=document.createElement('div');
    bar.className='wos-desktop-switch';
    bar.setAttribute('role','group');
    bar.setAttribute('aria-label','虛擬桌面');
    const tools=document.createElement('div');
    tools.className='wos-desk-tools';
    const status=document.createElement('p');
    status.className='wos-desk-note';
    status.setAttribute('role','status');
    const say=(text,bad=false)=>{status.textContent=text||'';status.classList.toggle('bad',!!bad);};
    const stale=()=>{if(owner===desktopOwner())return false;dialog.close();return true;};
    function draw(){
      const rec=deskState();
      const active=rec.desks.find((d)=>d.id===activeDesk)||rec.desks[0];
      head.innerHTML='<b>虛擬桌面</b><span>'+rec.desks.length+' / '+DESK_MAX+'・跟著帳號存，開了雲端存檔會同步</span>';
      bar.textContent='';tools.textContent='';
      rec.desks.forEach((desk,i)=>{
        const b=document.createElement('button');
        b.type='button';b.dataset.desk=desk.id;
        const on=desk.id===activeDesk, apps=deskApps(desk);
        const sub=on?(deskLoaded?'目前':'存的布局還沒打開'):apps.length?apps.join('、'):'空的';
        const sid='wos-desk-sub-'+i;
        b.innerHTML='<span></span><small aria-hidden="true"></small>';
        b.firstChild.textContent=desk.name;b.lastChild.textContent=sub;b.lastChild.id=sid;
        b.setAttribute('aria-label',desk.name);
        b.setAttribute('aria-describedby',sid);
        b.setAttribute('aria-pressed',String(on));
        b.disabled=on;
        b.onclick=async()=>{
          if(stale()||busy)return;
          dialog.close();
          const r=await switchDesk(desk.id);
          if(r.ok)topW()?.layoutButton?.focus({preventScroll:true});
          toast(r.text);
        };
        bar.append(b);
      });
      const add=document.createElement('button');
      add.type='button';add.dataset.addDesktop='';add.className='wos-desk-add';
      const full=rec.desks.length>=DESK_MAX;
      add.innerHTML='<span>＋ 新增桌面</span><small></small>';
      add.lastChild.textContent=full?'已滿 '+DESK_MAX+' 個':'最多 '+DESK_MAX+' 個';
      // 滿了不關掉按鈕：按下去照實說為什麼不能再加（只是顏色變淡，按鈕上寫「已滿」）
      add.classList.toggle('full',full);
      add.onclick=()=>{
        if(stale())return;
        const r=addDesk();
        draw();
        say(r.text,!r.ok);
        if(r.ok)[...bar.querySelectorAll('[data-desk]')].at(-1)?.focus({preventScroll:true});
      };
      bar.append(add);
      if(active.layout&&!deskLoaded){
        const open=document.createElement('button');
        open.type='button';open.dataset.openDesk='';open.className='wos-desk-open';
        open.textContent='打開存的布局：'+deskApps(active).join('、');
        open.setAttribute('aria-label','打開「'+active.name+'」存的布局：'+deskApps(active).join('、'));
        open.onclick=async()=>{
          if(stale()||busy)return;
          dialog.close();
          toast((await switchDesk(active.id)).text);
        };
        tools.append(open);
      }
      const edit=document.createElement('button');
      edit.type='button';edit.dataset.renameDesktop='';
      edit.className='wos-desk-rename';
      edit.textContent='✎ 改名';
      edit.setAttribute('aria-label','替「'+active.name+'」改名');
      edit.onclick=()=>{
        const f=document.createElement('form');
        f.className='wos-desk-rename-form';
        f.innerHTML='<input maxlength="32" aria-label="桌面名稱"><button>儲存</button><button type="button" data-cancel>取消</button>';
        const inp=f.querySelector('input');
        inp.value=active.name;
        const back=()=>{draw();tools.querySelector('[data-rename-desktop]')?.focus({preventScroll:true});};
        f.querySelector('[data-cancel]').onclick=back;
        inp.onkeydown=(e)=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();back();}};
        f.onsubmit=(e)=>{
          e.preventDefault();
          if(stale())return;
          const r=renameDesk(active.id,inp.value);
          if(!r.ok){say(r.text,true);inp.focus();return;}
          back();say(r.text);
        };
        tools.textContent='';tools.append(f);
        inp.focus();inp.select();
      };
      const del=document.createElement('button');
      del.type='button';del.dataset.removeDesktop='';
      del.className='wos-desk-rename';
      del.textContent='移除這個桌面';
      del.setAttribute('aria-label','移除「'+active.name+'」');
      del.classList.toggle('full',rec.desks.length<=DESK_MIN);
      del.onclick=()=>{
        if(stale())return;
        if(rec.desks.length<=DESK_MIN)return say('至少要留 '+DESK_MIN+' 個桌面，所以不能移除「'+active.name+'」',true);
        const next=rec.desks[rec.desks.indexOf(active)-1]||rec.desks[rec.desks.indexOf(active)+1];
        const ask=document.createElement('div');
        ask.className='wos-desk-ask';ask.setAttribute('role','group');ask.setAttribute('aria-label','確認移除桌面');
        ask.innerHTML='<p></p><button type="button" data-confirm-remove class="bad">移除</button><button type="button" data-cancel>取消</button>';
        ask.firstChild.textContent='移除「'+active.name+'」？只刪這個桌面的布局；開著的 App 不會關，畫面會切到「'+next.name+'」。';
        ask.querySelector('[data-cancel]').onclick=()=>{draw();tools.querySelector('[data-remove-desktop]')?.focus({preventScroll:true});};
        ask.querySelector('[data-confirm-remove]').onclick=async()=>{
          if(stale()||busy)return;
          dialog.close();
          const r=await removeDesk(active.id);
          toast(r.text);
        };
        tools.textContent='';tools.append(ask);
        ask.querySelector('[data-cancel]').focus();
      };
      tools.append(edit,del);
    }
    draw();
    if(deskNote){say(deskNote,true);deskNote='';}
    box.append(head,bar,tools,status);
    const summary=group.querySelector('summary');
    if(summary)summary.after(box);else group.append(box);
  }
  // 工作區清單只有這一個讀法：布局對話框（≥640）和手機的多工切換器顯示同一份名稱與內容。
  function loadDesktops(owner,alive=win=>wins.includes(win)){
    const prefix=owner?'warmth.local.workspace.'+encodeURIComponent(owner)+'.':desktopPrefix;
    for(const [name,state] of desktops){
      if(state.owner!==owner||state.persistent||state.items.some(item=>!alive(item.win)))desktops.delete(name);
    }
    try{
      for(const key of window.YWIdn?.keys?.() || Object.keys(localStorage)){
        // 無帳號標記的舊範本僅保留舊鍵相容性，不自動匯入個人工作區。
        const base=key.startsWith(prefix)?prefix:key.startsWith(desktopPrefix)?desktopPrefix:null;
        if(!base)continue;
        const name=key.slice(base.length);
        try{
          const raw=localStorage.getItem(key);
          const state=readDesktop(JSON.parse(raw));
          if(state&&name&&name.length<=32&&(base===prefix||!desktops.has(name)))desktops.set(name,{...state,owner,key,raw});
        }catch{}
      }
    }catch{
      // 停用儲存時仍可使用暫存工作區。
    }
    return prefix;
  }
  function desktopControls(dialog){
    const owner=desktopOwner();
    const prefix=loadDesktops(owner);
    const group=document.createElement('details');
    group.innerHTML='<summary>桌面與工作區</summary><p class="wos-ws-head">工作區範本</p><form><input required maxlength="32" aria-label="工作區名稱" placeholder="工作區名稱"><label><input type="checkbox">在此瀏覽器保留範本與位置</label><button>儲存目前布局</button></form>';
    virtualDesktopControls(dialog,group);
    const form=group.querySelector('form'),input=form.querySelector('input');
    form.oninput=()=>input.setCustomValidity('');
    form.onsubmit=e=>{
      e.preventDefault();
      if(owner!==desktopOwner())return dialog.close();
      const name=input.value.trim();
      if(!name||desktops.has(name)){
        input.setCustomValidity(name?'工作區已存在':'請輸入工作區名稱');
        input.reportValidity();return;
      }
      const items=currentDesktopItems();
      if(form.querySelector('[type=checkbox]').checked){
        const data={items:items.map(({win,...rest})=>({...rest,page:win.page})),mode:tileMode,active:topW().page};
        if(!readDesktop(data)){
          input.setCustomValidity('請避免重複開啟相同應用');input.reportValidity();return;
        }
        try{
          if(localStorage.getItem(prefix+name)!==null)throw Error('已存在');
          localStorage.setItem(prefix+name,JSON.stringify(data));
        }
        catch{input.setCustomValidity('瀏覽器無法儲存範本');input.reportValidity();return;}
      }else desktops.set(name,{owner,items,mode:tileMode,active:topW()});
      dialog.close();toast('已儲存工作區');
    };
    for(const [name,state] of desktops){
      const row=document.createElement('div');
      const open=document.createElement('button'),del=document.createElement('button');
      const missing=state.items.filter(i=>!i.win).map(i=>nameOf(i.page));
      open.disabled=state.items.some(i=>!i.win&&!deskable(i.page));
      open.textContent=name+(state.persistent?'（已保存）':'')+(missing.length?(open.disabled?' 請先開啟 ':' 同時開啟 ')+missing.join('、'):'');
      open.dataset.desktop=name;
      open.onclick=async()=>{
        if(owner!==desktopOwner())return dialog.close();
        if(busy)return;
        if(['grid','rows'].includes(state.mode)&&layer.clientHeight<680){
          toast('視窗高度不足');return;
        }
        dialog.close();
        if(await restoreDesktop(state))topW()?.el.querySelector('.wos-tile-button')?.focus({preventScroll:true});
        else toast('工作區未完整還原，請確認目前開啟的應用');
      };
      del.type='button';del.textContent='移除';del.setAttribute('aria-label','移除工作區 '+name);
      // 站內確認（不用瀏覽器的 confirm）：同一列換成說明＋「移除」「取消」
      del.onclick=()=>{
        if(owner!==desktopOwner())return dialog.close();
        const ask=document.createElement('div');
        ask.className='wos-desk-ask';ask.setAttribute('role','group');ask.setAttribute('aria-label','確認移除工作區 '+name);
        ask.innerHTML='<p></p><button type="button" class="bad" data-confirm-remove></button><button type="button" data-cancel>取消</button>';
        ask.firstChild.textContent='移除工作區「'+name+'」？布局範本會永久刪除，App 裡的資料會保留。';
        const yes=ask.querySelector('[data-confirm-remove]');
        yes.textContent='移除';yes.setAttribute('aria-label','確定移除工作區 '+name);
        ask.querySelector('[data-cancel]').onclick=()=>{ask.replaceWith(row);del.focus({preventScroll:true});};
        yes.onclick=()=>{
          if(owner!==desktopOwner())return dialog.close();
          if(state.persistent){
            try{
              if(localStorage.getItem(state.key)!==state.raw)throw Error('已變更');
              localStorage.removeItem(state.key);
            }
            catch{toast('無法移除範本');return;}
          }
          desktops.delete(name);ask.remove();input.setCustomValidity('');input.focus();
        };
        row.replaceWith(ask);
        ask.querySelector('[data-cancel]').focus();
      };
      row.append(open,del);group.append(row);
    }
    try{
      const key=resumeKey();
      if(key){
        const toggle=document.createElement('button');
        toggle.dataset.resumeDesktop='';
        const enabled=!!localStorage.getItem(key);
        toggle.textContent=enabled?'關閉啟動還原並清除紀錄':'啟動時還原上次布局（遊戲、3D 頁面除外）';
        toggle.onclick=()=>{
          try{
            if(key!==resumeKey()||(bootResumeKey&&bootResumeKey!==key)){
              dialog.close();
              toast('帳號已變更，請重新整理後再設定啟動還原');
              return;
            }
            if(enabled)localStorage.removeItem(key);
            else{bootResumeKey=key;saveLastDesktop(key);}
            dialog.close();
          }catch{toast('無法變更啟動還原設定');}
        };
        group.append(toggle);
      }
    }catch{}
    dialog.append(group);
  }
  function windowKey(e){
    if(e.defaultPrevented || !e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey || e.isComposing ||
       busy || !visible || layer.clientWidth<640 || document.querySelector('dialog[open]') ||
       e.target?.ownerDocument?.querySelector('dialog[open]'))return;
    const front=topW();
    if(!front?.layoutButton)return;
    if(e.code==='KeyW')front.layoutButton.click();
    else if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      const apps=wins.slice(1);
      if(apps.length<2)return;
      const target=e.key==='ArrowLeft'?apps.at(-2):apps[0];
      switchRecent(target);
      target.layoutButton.focus({preventScroll:true});
    }else return;
    e.preventDefault();
  }
  window.addEventListener('keydown',windowKey);
  // 「加入應用」：常用的五個直接列出；其他 App 從主畫面的 App 清單（A 表）搜尋。遊戲、3D 頁照樣找得到，但寫明不能放進桌面。
  function addAppsControls(dialog){
    const apps=document.createElement('div');
    apps.className='wos-add-apps';
    apps.append('加入應用');
    const open=(page)=>{dialog.close();nav(urlOf(page));};
    for(const [page,label] of desktopApps){
      if(wins.some(item=>item.page===page))continue;
      const add=document.createElement('button');
      add.type='button';add.textContent=nameOf(page,label);add.dataset.open=page;
      add.onclick=()=>open(page);
      apps.append(add);
    }
    if(!appCatalog.size){
      const note=document.createElement('p');
      note.className='wos-desk-note';
      note.textContent='主畫面的 App 清單還沒載入，現在只能加入上面這幾個。回主畫面一下再打開這裡，就能搜尋其他 App。';
      apps.append(note);
      return apps;
    }
    const find=document.createElement('input');
    find.type='search';find.className='wos-app-find';find.dataset.appSearch='';
    find.setAttribute('aria-label','搜尋其他 App');find.placeholder='搜尋其他 App（主畫面上的）';
    find.setAttribute('autocomplete','off');
    const list=document.createElement('div');
    list.className='wos-app-results';list.setAttribute('role','group');list.setAttribute('aria-label','搜尋結果');
    const hint=document.createElement('p');
    hint.className='wos-desk-note';hint.setAttribute('role','status');
    const draw=()=>{
      const q=find.value.trim().toLowerCase();
      list.textContent='';
      if(!q){hint.textContent='';return;}
      const hits=[...appCatalog].filter(([page,it])=>!desktopApps.has(page)&&
        [nameOf(page,it.name),it.name,it.keys,page].join(' ').toLowerCase().includes(q));
      for(const [page,it] of hits.slice(0,8)){
        const b=document.createElement('button');
        b.type='button';b.dataset.open=page;
        const name=nameOf(page,it.name||page), already=wins.some(item=>item.page===page);
        if(NO_WARM.has(page)){
          b.textContent=name+'（遊戲、3D 頁面不能放進桌面）';b.disabled=true;
        }else if(already){
          b.textContent=name+'（已經開著，從「最近使用」切過去）';b.disabled=true;
        }else{b.textContent=name;b.onclick=()=>open(page);}
        list.append(b);
      }
      hint.textContent=hits.length?(hits.length>8?'找到 '+hits.length+' 個，只列前 8 個，再打多一點字':''):'主畫面上沒有叫「'+find.value.trim()+'」的 App';
    };
    find.oninput=draw;
    find.onkeydown=(e)=>{if(e.key==='Enter'){e.preventDefault();list.querySelector('button:not(:disabled)')?.click();}};
    apps.append(find,list,hint);
    return apps;
  }
  // 單一視窗的 ◫ 只佔 Home 條那一條；保險起見，點在小膠囊外、底下又剛好是 App 的按鈕或輸入框時，照舊交給 App（和手機的「最近」小鍵同一套）
  function tileTap(w,button,e){
    if(!e||!(e.detail>0)||e.clientX==null||w.el.classList.contains('wos-tiled'))return false;   // 分割、自由視窗的 ◫ 在自己讓出來的那一條，不用交給 App
    const pill=button.firstChild?.getBoundingClientRect?.();
    if(!pill||!pill.width)return false;
    const onPill=e.clientX>=pill.left-6&&e.clientX<=pill.right+6&&e.clientY>=pill.top-8&&e.clientY<=pill.bottom+8;
    if(onPill||!appTarget(w,e.clientX,e.clientY))return false;
    tapThrough(w,e.clientX,e.clientY);
    return true;
  }
  function tileButton(w){
    freeControl(w,false); freeControl(w,true);
    const button=document.createElement('button');
    button.type='button'; button.className='wos-tile-button';
    // 看得到的是 Home 條旁邊的小膠囊（兩格視窗的圖示）；位置見 warmth-os.css「◫ 視窗布局」
    button.innerHTML='<span aria-hidden="true"><svg viewBox="0 0 13 11"><rect x=".85" y=".85" width="11.3" height="9.3" rx="2.2"/><path d="M6.5 1v9"/></svg></span>';
    w.layoutButton=button;
    w.el.setAttribute('role','group');
    button.setAttribute('aria-haspopup','dialog');
    button.setAttribute('aria-keyshortcuts','Alt+Shift+W');
    button.onfocus=()=>activateTile(w);
    labelWindow(w);
    w.frame.addEventListener('load',()=>queueMicrotask(()=>labelWindow(w)));
    button.onclick=(e)=>{
      if(busy)return;
      if(tileTap(w,button,e))return;
      activateTile(w);
      const dialog=document.createElement('dialog');
      dialog.className='wos-tile-dialog';
      dialog.setAttribute('aria-label',w.frame.title+'，視窗布局');
      dialog.innerHTML='<b>排列最近開啟的應用</b><p>Alt + Shift + W 開啟布局<br>Alt + Shift + 方向鍵切換視窗</p>';
      for(const [mode,label] of [['cols','左右分割'],['rows','上下分割'],['grid','四分區'],['free','自由視窗'],['single','單一視窗'],['','取消']]){
        const b=document.createElement('button');
        b.type='button'; b.textContent=label; b.dataset.layout=mode;
        b.disabled=!!mode && mode!=='single' && wins.length<=(mode==='free'?1:mode==='grid'?4:2);
        b.onclick=()=>{ dialog.close(); if(mode) tileWindows(mode); };
        dialog.append(b);
      }
      if(tileMode==='free'){
        const remember=document.createElement('button');
        remember.type='button'; remember.dataset.rememberBoxes='';
        const enabled=!!savedGeometry();
        remember.textContent=enabled?'停止記住並清除視窗位置':'在此瀏覽器記住視窗位置與大小';
        remember.onclick=()=>{
          dialog.close();
          if(!enabled)return persistBoxes(tiles,{});
          try{localStorage.removeItem(geometryKey);}
          catch{toast('無法清除視窗位置');}
        };
        dialog.append(remember);
        const max=document.createElement('button');
        max.type='button'; max.dataset.maxWindow='';
        const expanded=w.el.classList.contains('wos-max');
        max.textContent=expanded?'還原大小':'最大化';
        max.onclick=()=>{
          dialog.close();
          if(!busy&&tileMode==='free'&&tiles.includes(w))maximizeFree(expanded?null:w);
        };
        const min=document.createElement('button');
        min.type='button'; min.dataset.minWindow='';
        min.textContent='最小化';
        const next=wins.slice().reverse().find(item=>item!==w&&tiles.includes(item)&&!item.el.classList.contains('wos-min'));
        min.disabled=!next;
        if(!next)min.textContent='最小化（需保留一個視窗）';
        min.onclick=()=>{
          dialog.close();
          if(busy||!next||tileMode!=='free'||!tiles.includes(next))return;
          w.finishGesture?.();
          w.el.classList.add('wos-min');
          switchRecent(next);
        };
        dialog.append(max,min);
        const pin=document.createElement('button');
        const pinned=w.el.classList.contains('wos-pinned');
        pin.type='button'; pin.dataset.pinWindow='';
        pin.textContent=pinned?'取消置頂':'置頂此視窗';
        pin.onclick=()=>{
          dialog.close();
          if(busy||tileMode!=='free'||!tiles.includes(w))return;
          for(const item of tiles)item.el.classList.toggle('wos-pinned',item===w&&!pinned);
          markTop();
        };
        dialog.append(pin);
      }
      desktopControls(dialog);
      const recent=document.createElement('div');
      recent.textContent='最近使用';
      for(const target of wins.slice(1,-1).reverse()){
        const item=document.createElement('button');
        item.type='button'; item.dataset.recent=target.page;
        item.textContent=target.frame.title+(target.el.classList.contains('wos-min')?'（已最小化）':'');
        item.onclick=()=>{dialog.close();switchRecent(target);};
        recent.append(item);
      }
      if(recent.childElementCount)dialog.append(recent);
      const close=document.createElement('button');
      close.type='button'; close.dataset.closeWindow='';
      close.textContent='關閉「'+w.frame.title+'」';
      close.onclick=()=>{
        dialog.close();
        if(!busy&&w===topW()&&wins.length>1)popTo(wins.length-2,{instant:true});
      };
      dialog.append(close);
      dialog.append(addAppsControls(dialog));
      dialog.onclose=()=>{dialog.remove();if(!busy)topW()?.el.querySelector('.wos-tile-button')?.focus({preventScroll:true});};
      layer.append(dialog); dialog.showModal();
    };
    w.frame.addEventListener('load',()=>{
      try {
        const target=w.frame.contentWindow;
        target.addEventListener('focus',()=>activateTile(w));
        target.document.addEventListener('pointerdown',()=>activateTile(w),true);
        target.document.addEventListener('keydown',windowKey);
      } catch {}
    });
    w.el.append(button);
  }
  // ---------- 手機（寬度 <640）的多工切換器：長按 Home 條，或點 Home 條右邊的「最近」小鍵 ----------
  // 介面與手勢在 os/app-switcher.js（window.WarmthSwitcher）；這裡只提供視窗資料和切換、關閉、工作區的動作。
  // 卡片＝開著的視窗（wins.slice(1)）＋背景保留的視窗（warm）；名字一律用 nameOf（主畫面改過的名字也算），縮圖是 App 圖示和底色。
  // 寬度 ≥640 完全不經過這裡：Home 條不接長按、「最近」小鍵不顯示，布局與工作區照舊用 ◫。
  const phoneWide = () => !!layer && (layoutWidth || viewportWidth()) < 640;
  const HOLD_MS = 420;   // 長按多久打開（比 iOS 的長按選單短一點，比一般點一下長很多）
  let switcherLoad = null, switcherUI = null, recentsQueued = false, phoneSkipped = [];
  let switcherStyled = false, switcherIdle = false;
  function switcherFile(css) {
    if (css ? switcherStyled : window.WarmthSwitcher) return Promise.resolve(true);
    return new Promise(resolve => {
      const node = document.createElement(css ? "link" : "script");
      if (css) { node.rel = "stylesheet"; node.href = OS_BASE + "app-switcher.css"; }
      else { node.async = true; node.src = OS_BASE + "app-switcher.js"; }
      const finish = ok => {
        clearTimeout(timer);
        node.onload = node.onerror = null;
        if (!ok) node.remove();
        else if (css) switcherStyled = true;
        resolve(ok);
      };
      const timer = setTimeout(() => finish(false), 10000);
      node.onerror = () => finish(false);
      node.onload = () => {
        try { finish(css ? !!node.sheet?.cssRules?.length : !!window.WarmthSwitcher?.open); }
        catch { finish(false); }
      };
      document.head.appendChild(node);
    });
  }
  function loadSwitcher() {
    // 腳本和樣式平行、共用進行中的請求。兩者齊備才顯示；失敗時保留成功的那份。
    if (!switcherLoad) switcherLoad = Promise.all([switcherFile(true), switcherFile(false)]).then(([css, js]) => {
      if (css && js) return window.WarmthSwitcher;
      switcherLoad = null;
      return null;
    });
    return switcherLoad;
  }
  const switcherOpen = () => !!switcherUI?.isOpen();
  function recentsChanged() {
    if (recentsQueued) return;
    recentsQueued = true;
    queueMicrotask(() => { recentsQueued = false; syncRecents(); });
  }
  // 「最近」小鍵：手機寬度、有 2 個以上 App（開著＋背景保留）時才出現在最上面那個視窗的 Home 條右邊
  function syncRecents() {
    if (!wins.some(w=>w.recents)) return;
    const n = wins.length - 1 + warm.size, phone = phoneWide(), on = phone && n >= 2;
    if (on) warmSwitcher();
    for (const w of wins) {
      if (!w.recents || (w.recentCount === n && w.recentPhone === phone)) continue;
      w.recentCount = n;
      w.recentPhone = phone;
      w.recents.hidden = !on;
      w.recents.querySelector("b").textContent = String(n);
      w.recents.setAttribute("aria-label", "多工切換：最近使用的 " + n + " 個 App");
      w.homebar?.setAttribute("aria-label", phone ? (on ? "上滑回主畫面，左右滑動切換 App，長按或上滑停留看最近使用" : "上滑回主畫面，長按或上滑停留看最近使用") : "回主畫面（點一下或往上滑）");
    }
  }
  const swIds = new WeakMap();
  // 只防止在多工選單誤關當次視窗。這不是裝置鎖，也不繞過閒置回收和帳號切換。
  const swGuarded = new WeakSet();
  // 橫滑期間固定最近順序，只保存視窗編號。右滑到上一個，連滑可繼續找，反向回到原處。
  let quickTrail = null;
  function quickList(w, dx) {
    const recent = recentWindows().filter(item => item === w ||
      (item.usedAt > 0 && item.ready && !item.unloaded && !needsRetry(item)));
    const ids = recent.map(swId), last = quickTrail, front = swId(w);
    if (ids.length < 2 || ids[0] !== front) return null;
    if (last && performance.now() < last.until && last.ids[last.index] === front &&
        ids.length === last.ids.length && ids.every(id => last.ids.includes(id))) return last;
    return { ids, index: 0, direction: Math.sign(dx) };
  }
  function quickChoice(s, dx) {
    if (!s.list || !dx) return null;
    const { ids, index, direction } = s.list;
    const next = (index + direction * Math.sign(dx) + ids.length) % ids.length;
    return { id: ids[next], index: next };
  }
  function quickFinish(s, dx, dy, vx) {
    if (!s.list || !phoneWide() || s.owner !== desktopOwner() ||
        Math.abs(dx) * 1.5 < Math.abs(dy) || Math.abs(dx) < 26) return;
    if (Math.abs(dx) < 56 && !(Math.sign(dx) * vx > 0.45)) return;
    const choice = quickChoice(s, dx), target = byId(choice.id);
    if (!target?.ready || target.unloaded || needsRetry(target) || !target.usedAt) return;
    if (!switchTo(choice.id) || topW() !== target) return;
    quickTrail = { ids: s.list.ids, index: choice.index, direction: s.list.direction, until: performance.now() + 2400 };
    // 只淡入新內容，控制項的點擊座標保持不動，連滑或點按不必等轉場。
    if (!s.reduce && target.el.animate) {
      target.el.animate([{ opacity: 0.84 }, { opacity: 1 }], { duration: 220, easing: "cubic-bezier(.2,.82,.28,1)" });
    }
  }
  function guardRecent(id, on) {
    const w = byId(id);
    if (!w || busy || !visible) return false;
    if (on) swGuarded.add(w); else swGuarded.delete(w);
    return true;
  }
  let swSeq = 0;
  const swId = (w) => { let id = swIds.get(w); if (!id) { id = "w" + (++swSeq); swIds.set(w, id); } return id; };
  function recentWindows() {
    const front = topW(), list = wins.slice(1);
    for (const w of warm) if (!list.includes(w)) list.push(w);
    return list.sort((a, b) => (b === front) - (a === front) || (b.usedAt || 0) - (a.usedAt || 0));
  }
  const byId = (id) => recentWindows().find((w) => swIds.get(w) === id) || null;
  const COLOR = /^(#[0-9a-f]{3,8}|rgba?\([\d.,\s%]+\))$/i, PATH = /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/;
  // 縮圖：主畫面那顆圖示的圖形與漸層（改過的照片圖示也照用），沒有就用開啟畫面的底色與圖形
  function appLook(page) {
    const L = LAUNCH[page] || {}, look = { a: L.a || "", b: L.b || "", d: L.d || "", img: "" };
    try {
      const doc = wins[0]?.frame.contentDocument;
      const files = [pageFile(page), ...Object.keys(MERGED).filter((k) => MERGED[k][0] === page).map(pageFile)];
      let tile = null;
      for (const a of doc ? doc.querySelectorAll("a.app[href]") : []) {
        if (files.includes((a.getAttribute("href") || "").split(/[?#]/)[0]) && (tile = a.querySelector(".tile"))) break;
      }
      const pic = tile?.querySelector(".tpic"), bg = pic ? doc.defaultView.getComputedStyle(pic).backgroundImage : "";
      if (bg && bg !== "none" && /^url\(/.test(bg)) look.img = bg;
      const svg = tile?.querySelector("svg"), ref = svg && /url\(["']?#([\w-]+)/.exec(svg.getAttribute("stroke") || "");
      const d = ref && svg.querySelector("path")?.getAttribute("d");
      if (d && PATH.test(d)) {
        look.d = d;
        const stops = doc.getElementById(ref[1])?.querySelectorAll("stop") || [];
        const a = stops[0]?.getAttribute("stop-color"), b = stops[stops.length - 1]?.getAttribute("stop-color");
        if (stops.length > 1 && COLOR.test(a) && COLOR.test(b)) { look.a = a; look.b = b; }
      }
    } catch { /* 主畫面還沒好：用開啟畫面的顏色 */ }
    return look;
  }
  function windowState(w) {
    if (w === topW()) return "current";
    if (warm.has(w)) return "warm";
    return w.unloaded ? "paused" : "open";
  }
  function switcherEntries() {
    return recentWindows().map((w) => ({ id: swId(w), page: w.page, name: nameOf(w.page), state: windowState(w), guarded: swGuarded.has(w), releasable: canCheckBackground(w), look: appLook(w.page) }));
  }
  // 點卡片：開著的視窗用 switchRecent 換到最上面；背景保留的直接接回來（不重新載入）。
  // 背景的換上來時，原本最上面那個能保留就也放進背景（狀態留著）；不能保留的（遊戲、3D、還沒載好）留在視窗堆疊裡，不會被關掉。
  function switchTo(id) {
    const w = byId(id);
    if (!w || busy || !visible) return false;
    if (w === topW()) return true;
    if (wins.includes(w)) { switchRecent(w); return topW() === w; }
    const cur = topW(), got = unpark(w.page, w.url, w);
    if (!got) return false;
    setCover(got, false);
    got.el.classList.remove("hid", "pre");
    const replace = cur !== wins[0] && cur.ready && !cur.unloaded && !NO_WARM.has(cur.page);
    if (replace) wins[wins.length - 1] = got; else wins.push(got);
    resetWin(got); showWin(got);
    if (replace) park(cur); else hideWin(cur);
    markTop(); relabel();
    if (!replace) pushHistory();
    trimDeep();
    return true;
  }
  // 關掉前先問那一頁：還有沒存好的內容（beforeunload 會擋下來的）或還在背景工作（例如正在放歌）
  function leavingRisk(w) {
    if (!w || w.unloaded) return '';
    try {
      const f = w.frame.contentWindow;
      if (!w.ready || !f || !f.document) return 'busy';
      const ev = new f.Event('beforeunload', { cancelable: true });
      f.dispatchEvent(ev);
      if (ev.defaultPrevented || !canCheckpoint(f,"close")) return 'draft';
      return f.__wosKeep?.() ? 'busy' : '';
    } catch { return 'busy'; }
  }
  function unsavedOf(id) { return leavingRisk(byId(id)); }
  // Use an opt-in checkpoint, never a synthetic beforeunload. Cached
  // composers can hold edits too. No draft content crosses the frame.
  function readyForUpdate() {
    try {
      // A closing app is out of the navigation stack for one transition
      // before it reaches the cache. Its draft still belongs to this tab.
      for (const w of [wins[0],...recentWindows(),...closing.keys()]) {
        if (w?.unloaded) continue;
        const f=w?.frame?.contentWindow;
        if (!w?.ready || !f?.document) return false;
        if (!canCheckpoint(f,"update") || f.__wosKeep?.()) return false;
      }
      return true;
    } catch { return false; }
  }
  // 批次關閉採保守清單，未確認生命週期的頁面（特別是通訊、遊戲與編輯器）只允許個別處理。
  const batchPages = new Set(['Album', 'Clock', 'Favorites', 'Flow', 'Gallery', 'Guide', 'Help',
    'Library', 'Me', 'Modules', 'Music', 'Notes', 'Photos', 'Settings']);
  function canCheckBackground(w) {
    return !!w && w !== topW() && batchPages.has(w.page) && (w.ready || w.unloaded);
  }
  function canRelease(w) {
    if (!canCheckBackground(w) || swGuarded.has(w)) return false;
    if (w.unloaded) return true;
    try {
      const doc = w.frame.contentDocument;
      if (!doc || doc.readyState !== 'complete' || needsRetry(w)) return false;
      if (doc.querySelector('dialog[open],[contenteditable=true],input[type=password],iframe')) return false;
      // 筆記把收起的面板留在原頁，不能用元素是否存在來判斷；背景頁也不要強迫排版。
      for (const panel of doc.querySelectorAll('[aria-modal=true]:not([hidden]):not([aria-hidden=true])')) {
        if (panel.style.visibility !== 'hidden' && panel.style.display !== 'none') return false;
      }
      for (const media of doc.querySelectorAll('audio,video')) if (!media.paused && !media.ended) return false;
      for (const input of doc.querySelectorAll('textarea,input:not([type]),input[type=text],input[type=email],input[type=url],input[type=file]')) {
        if (input.files?.length || input.value !== input.defaultValue) return false;
      }
      return !leavingRisk(w);
    } catch { return false; }
  }
  // 只處理使用者看到並確認過的視窗識別碼。關閉一個頁面時，下一個可能開始工作或移到前景。
  function closeBackground(ids, current) {
    if (!current() || busy) return null;
    const closed = [];
    for (const id of new Set(ids)) {
      if (!current() || busy) break;
      const w = byId(id);
      if (!canRelease(w) || !current() || w === topW() || byId(id) !== w) continue;
      if (closeById(id)) closed.push(id);
    }
    return closed;
  }
  function closeById(id) {
    const w = byId(id);
    if (!w || busy || swGuarded.has(w)) return false;
    if (warm.delete(w)) {
      removeWin(w); recentsChanged();
      return true;
    }
    const i = wins.indexOf(w);
    if (i < 1) return false;
    const front = w === topW();
    wins.splice(i, 1);
    removeWin(w);
    if (front) { const next = topW(); wake(next); resetWin(next); showWin(next); }
    markTop(); relabel(); syncHistory();
    return true;
  }
  // 手機的工作區清單：和布局對話框同一份（loadDesktops），背景保留中的視窗也算還開著
  const liveWin = (w) => !!w && (wins.includes(w) || warm.has(w));
  function phoneDesktops() {
    loadDesktops(desktopOwner(), liveWin);
    const openable = (p) => !!p && (wins.some((w) => w.page === p) || parked(p) || deskable(p));
    return [...desktops].map(([name, state]) => ({
      name, saved: !!state.persistent,
      apps: state.items.map((i) => nameOf(i.page || i.win?.page)),
      ready: openable(state.persistent ? state.activePage : state.active?.page),
    }));
  }
  async function openDesktopPhone(name) {
    const owner = desktopOwner();
    loadDesktops(owner, liveWin);
    const state = desktops.get(name);
    if (!state || state.owner !== owner) return { ok: false, text: "找不到這個工作區，可能已經被移除" };
    const ok = await restoreDesktop(state);
    if (!ok) return { ok: false, text: "工作區沒有打開：請先回到主畫面再試一次" };
    const skipped = phoneSkipped.splice(0);
    return { ok: true, text: skipped.length ? "已打開「" + name + "」；" + skipped.join("、") + " 這次沒放進背景（手機一次能保留的 App 有限），需要時從主畫面打開" : "已打開「" + name + "」，其他 App 在多工切換器裡" };
  }
  // 工作空間（os/Workspace.html）的「布局」：同一份工作區清單（loadDesktops），寬螢幕照布局對話框（◫）的規則打開，手機走 openDesktopPhone。
  // 只讀、只打開，不新增也不改範本；回傳的文字照實寫為什麼沒打開。
  function workspaceList() {
    const wide = layer.clientWidth >= 640;
    if (!wide) return phoneDesktops().map((d) => ({ ...d, wide: false, missing: [] }));
    loadDesktops(desktopOwner());
    return [...desktops].map(([name, state]) => {
      const missing = state.items.filter((i) => !i.win && !deskable(i.page)).map((i) => nameOf(i.page));
      return { name, saved: !!state.persistent, apps: state.items.map((i) => nameOf(i.page || i.win?.page)), ready: !missing.length, missing, wide: true,
        mode: state.mode || "", tall: ["grid", "rows"].includes(state.mode) };
    });
  }
  async function openWorkspace(name) {
    name = String(name || "");
    if (!visible || busy) return { ok: false, text: "外殼正在忙，請稍後再試一次" };
    if (layer.clientWidth < 640) return openDesktopPhone(name);
    const owner = desktopOwner();
    loadDesktops(owner);
    const state = desktops.get(name);
    if (!state || state.owner !== owner) return { ok: false, text: "找不到這個工作區，可能已經被移除" };
    const missing = state.items.filter((i) => !i.win && !deskable(i.page)).map((i) => nameOf(i.page));
    if (missing.length) return { ok: false, text: "請先打開 " + missing.join("、") + "，再套用這個工作區" };
    if (["grid", "rows"].includes(state.mode) && layer.clientHeight < 680) return { ok: false, text: "視窗高度不足，這個工作區要上下排列，請把視窗拉高再試" };
    const ok = await restoreDesktop(state);
    return ok ? { ok: true, text: "已打開「" + name + "」" } : { ok: false, text: "工作區沒有完整打開，請確認目前開啟的 App 後再試一次" };
  }
  // 工作區在手機上：只打開主視窗，其他 App 盡量放進背景保留（不擠掉你原本留著的 App），從多工切換器回去
  async function restorePhone(state) {
    const pageOf = (i) => i.page || i.win?.page;
    const activePage = state.persistent ? state.activePage : state.active?.page;
    const focus = state.items.find((i) => pageOf(i) === activePage) || state.items[0];
    const page = focus && pageOf(focus);
    if (!page) return false;
    phoneSkipped = [];
    const open = wins.slice(1).find((w) => w === focus.win) || wins.slice(1).find((w) => w.page === page);
    if (open) switchRecent(open);
    else {
      const kept = parked(page);
      if (!kept && !deskable(page)) return false;
      await push(page, kept ? kept.url : urlOf(page));
    }
    if (topW()?.page !== page) return false;
    for (const item of state.items) {
      const p = pageOf(item);
      if (!p || p === page || wins.some((w) => w.page === p) || parked(p)) continue;
      if (!deskable(p) || !(await preloadWarm(p))) phoneSkipped.push(nameOf(p));
    }
    return true;
  }
  async function preloadWarm(page) {
    const cap = warmLimit;
    if (warm.size >= cap() || NO_WARM.has(page) || !visible) return false;
    const w = makeWin(page, urlOf(page));
    w.usedAt = 0;
    w.el.classList.add("hid");
    layer.appendChild(w.el);
    hideWin(w);
    const ok = await waitReady(w, 8000);
    if (!ok || !visible || wins.some((x) => x.page === page) || parked(page) || warm.size >= cap()) { removeWin(w); return false; }
    park(w);
    return warm.has(w);
  }
  async function openSwitcher(from) {
    if (!visible || busy || !phoneWide() || switcherOpen()) return false;
    const owner = desktopOwner(), requested = topW(), current = () => visible && owner === desktopOwner();
    const ui = await loadSwitcher();
    if (!current() || requested !== topW() || !phoneWide() || busy || document.hidden) return false;
    if (!ui) { toast("多工切換器沒有載入，請確認網路後再試一次"); return false; }
    if (ui.isOpen()) return false;
    switcherUI = ui;
    ui.open({
      host: layer, from, entries: switcherEntries, unsaved: unsavedOf,
      activate: id => current() && switchTo(id),
      close: id => current() && closeById(id),
      guard: (id, on) => current() && guardRecent(id, on),
      closeBackground: ids => closeBackground(ids, current),
      workspaces: phoneDesktops, openWorkspace: openDesktopPhone, home, reduced, busy: () => busy > 0,
      toast: (msg) => setTimeout(() => toast(msg), 60),
    });
    return true;
  }
  // 最近使用按鈕出現後才在閒置時預備，首頁與單一應用不下載整套切換器。
  function mayWarmSwitcher() {
    const policy = window.WarmthFluid?.policy;
    return layer && !switcherLoad && !document.hidden && visible && phoneWide() &&
      !policy?.dataSaver && !policy?.lowMemory;
  }
  function warmSwitcher() {
    if (switcherIdle || !mayWarmSwitcher()) return;
    switcherIdle = true;
    const go = () => {
      switcherIdle = false;
      if (mayWarmSwitcher() && wins.length - 1 + warm.size >= 2) loadSwitcher();
    };
    if (window.requestIdleCallback) requestIdleCallback(go, {timeout: 2200}); else setTimeout(go, 380);
  }
  function chrome(w) {
    tileButton(w);
    const crumb = document.createElement("button");
    crumb.type = "button";
    crumb.className = "wos-crumb";
    crumb.hidden = true;
    crumb.innerHTML = CHEV + "<span></span>";
    crumb.addEventListener("click", () => back());
    const bar = document.createElement("div");
    bar.className = "wos-homebar";
    bar.setAttribute("role", "button");
    bar.tabIndex = 0;
    bar.setAttribute("aria-label", "回主畫面（點一下或往上滑）");
    bar.innerHTML = "<i></i>";
    const edge = document.createElement("div");
    edge.className = "wos-edge";
    edge.setAttribute("aria-hidden", "true");
    // 手機寬度、有 2 個以上 App 時，Home 條右邊多一顆「最近」小鍵（看得到的多工切換入口；長按 Home 條也可以）
    const recents = document.createElement("button");
    recents.type = "button";
    recents.className = "wos-recents";
    recents.hidden = true;
    recents.innerHTML = '<span aria-hidden="true"><svg viewBox="0 0 20 20"><rect x="6.5" y="3" width="10.5" height="12" rx="2.6"/><path d="M3.5 6.8v7.6A2.6 2.6 0 0 0 6.1 17h7.1"/></svg><b>0</b></span>';
    w.el.append(crumb, bar, edge, recents);
    w.crumb = crumb;
    w.homebar = bar;
    w.recents = recents;
    gestures(w, edge, bar);
    recentsChanged();
  }
  // 小鍵只佔 Home 條範圍內、橫線右邊的空位（不多蓋 App 的畫面）。保險起見：點在小膠囊外、底下又剛好是 App 的按鈕或輸入框時，照舊交給 App
  function onRecentPill(chip, x, y) {
    const pill = chip.firstChild.getBoundingClientRect();
    return pill.width > 0 && x >= pill.left - 6 && x <= pill.right + 6 && y >= pill.top - 8 && y <= pill.bottom + 8;
  }
  function recentsTap(w, e) {
    if (busy || w !== topW()) return;
    if (e.detail > 0 && e.clientX != null) {
      const onPill = onRecentPill(w.recents, e.clientX, e.clientY);
      if (!onPill && appTarget(w, e.clientX, e.clientY)) { tapThrough(w, e.clientX, e.clientY); return; }
    }
    openSwitcher("button");
  }
  // 這一點底下（包含聊天裡的內層頁面）是不是 App 自己可以點的東西
  function appTarget(w, cx, cy) {
    try {
      let f = w.frame, x = cx, y = cy;
      for (let n = 0; n < 3 && f; n++) {
        const r = f.getBoundingClientRect(), d = f.contentDocument;
        if (!d || !r.width || !r.height) return null;
        x = (x - r.left - (f.clientLeft || 0)) * ((f.clientWidth || r.width) / r.width);
        y = (y - r.top - (f.clientTop || 0)) * ((f.clientHeight || r.height) / r.height);
        const el = d.elementFromPoint(x, y);
        if (!el) return null;
        if (el.tagName === "IFRAME") { f = el; continue; }
        return el.closest("button,a[href],input,textarea,select,label,[role=button],[role=tab],[onclick],[contenteditable=true],[contenteditable='']");
      }
    } catch { /* 讀不到就交給小鍵 */ }
    return null;
  }
  function resetCrumb(w) {
    w.childOpen = w.sub = w.needCrumb = w.clash = false;
    w.crumbDue = 0;
    syncCrumb();
    if (w.crumb) w.crumb.hidden = true;
  }
  function lookCrumb(w, initial) {
    if (!w.crumb || !w.ready || w.unloaded || w.childOpen) return;
    if (!initial && !w.needCrumb) return;   // 定時那一次只會「收起」自己補的返回鍵：沒補就不用問（問一次要把整頁的按鈕量過一遍）
    let has = true;
    try { const W = w.frame.contentWindow.WOS; has = W && W.hasBack ? !!W.hasBack() : true; } catch { has = true; }
    if (initial) { if (w.needCrumb !== !has) { w.needCrumb = !has; relabel(); } return; }
    // 之後只會收起（例如開場動畫結束、露出畫面自己的返回鍵），不會在打開彈窗時突然冒出來
    if (w.needCrumb && has) { w.needCrumb = false; relabel(); }
  }
  // 只有前景頁需要外殼補返回鍵時才持續檢查。開場後的第二次判斷
  // 在頁面被蓋住時保留期限，回來才量，不替每個背景視窗留計時器。
  let crumbTimer = 0, crumbOwner = null, crumbSuspended = false;
  function crumbTarget() {
    if (crumbSuspended || !visible || busy || document.hidden) return null;
    const w = topW();
    return w && w.crumb && w.ready && !w.unloaded && !w.childOpen &&
      (w.crumbDue || w.needCrumb || w.clash) ? w : null;
  }
  function syncCrumb() {
    const w = crumbTarget();
    if (w === crumbOwner && crumbTimer) return;
    clearTimeout(crumbTimer);
    crumbTimer = 0;
    crumbOwner = w;
    if (!w) return;
    const wait = w.crumbDue ? Math.max(0, Math.ceil(w.crumbDue - performance.now())) : Infinity;
    crumbTimer = setTimeout(probeCrumb, w.needCrumb || w.clash ? Math.min(450, wait) : wait);
  }
  function probeCrumb() {
    const w = crumbOwner;
    crumbTimer = 0;
    crumbOwner = null;
    if (w && w === crumbTarget()) {
      const now = performance.now();
      if (w.crumbDue && now >= w.crumbDue) {
        w.crumbDue = 0;
        w.crumbReview = now + 1600;
        lookCrumb(w, true);
      } else if (!w.crumbDue && now >= w.crumbReview) {
        w.crumbReview = now + 1600;
        lookCrumb(w);
      }
      if (w.needCrumb || w.clash) crumbClash(w);
    }
    syncCrumb();
  }
  function checkCrumb(w) {
    if (!w.crumb) return;
    w.crumbDue = performance.now() + 900;
    lookCrumb(w, true);
    syncCrumb();
  }
  window.addEventListener("wos:shell-visible", syncCrumb);
  document.addEventListener("visibilitychange", syncCrumb);
  window.addEventListener("pagehide", () => { crumbSuspended = true; syncCrumb(); });
  window.addEventListener("pageshow", () => { crumbSuspended = false; syncCrumb(); });
  // 「‹ 上一頁」底下剛好是畫面自己的按鈕（例如朋友圈發文框左上角的「取消」）：先讓開，那個按鈕收起來再出現
  function crumbClash(w) {
    const c = w.crumb;
    if (!c || !w.needCrumb || !w.ready) { if (w.clash) { w.clash = false; relabel(); } return; }
    let hit = false;
    try {
      const doc = w.frame.contentDocument, ds = parseFloat(getComputedStyle(layer).getPropertyValue("--ds")) || 1;
      const top = parseFloat(getComputedStyle(c).top) || 8 * ds, y = top + 15 * ds;
      for (const x of [22 * ds, 52 * ds, 80 * ds]) {
        const el = doc && doc.elementFromPoint(x, y);
        // 聊天「角色」分頁的標題、返回鍵在內層文件，外層只能命中它的 iframe。
        // 原生對話框的背景也會攔住點擊。外殼的返回鍵不該蓋在核對畫面上。
        if (el && el.closest && el.closest("button, a[href], [role=button], input, textarea, select, label, iframe.wos-hubfr, dialog[open]")) { hit = true; break; }
      }
    } catch { hit = false; }
    if (hit !== !!w.clash) { w.clash = hit; relabel(); }
  }
  function relabel() {
    syncCrumb();
    wins.forEach((w, i) => {
      if (!w.crumb) return;
      const below = wins[i - 1];
      // 畫面裡疊開的那一層（工作室裡的鍵盤）自己沒有返回鍵：按了只收起那一層，回到這個畫面
      w.crumb.lastChild.textContent = w.sub ? nameOf(w.page, "上一頁") : below ? nameOf(below.page, "上一頁") : "主畫面";
      w.crumb.setAttribute("aria-label", "回到" + w.crumb.lastChild.textContent);
      w.crumb.hidden = w.childOpen ? !w.sub : !w.needCrumb || !!w.clash;
    });
  }

  // ---------- 轉場 ----------
  function iconRect(page) {   // 主畫面上這個 App 的圖示位置（不在畫面上就回 null）
    try {
      const h = wins[0], doc = h.frame.contentDocument, G = geom();
      if (!doc) return null;
      const file = pageFile(page);
      for (const a of doc.querySelectorAll(`a[href="${file}"]`)) {
        const t = a.querySelector(".tile") || a, r = t.getBoundingClientRect();
        if (r.width < 12 || r.left < 0 || r.top < 0 || r.right > G.w || r.bottom > G.h) continue;
        return { x: G.x + r.left, y: G.y + r.top, w: r.width, h: r.height };
      }
    } catch { /* 略過 */ }
    return null;
  }
  // ---------- 從圖示放大／縮回圖示：只動 transform 和 opacity（交給 GPU 算，App 正在載入時動畫也不會卡） ----------
  // 外框非等比縮放成圖示的大小，內容反向縮放回等比 → 看起來像從圖示長出來；每一格都先算好，兩層用同一條時間軸
  function bez(x1, y1, x2, y2) {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const X = (t) => ((ax * t + bx) * t + cx) * t, dX = (t) => (3 * ax * t + 2 * bx) * t + cx, Y = (t) => ((ay * t + by) * t + cy) * t;
    return (x) => { let t = x; for (let i = 0; i < 8; i++) { const e = X(t) - x, d = dX(t); if (Math.abs(e) < 1e-5 || !d) break; t -= e / d; } return Y(clamp(t, 0, 1)); };
  }
  const EZ_OPEN = bez(0.2, 0.9, 0.2, 1), EZ_CLOSE = bez(0.32, 0.72, 0.18, 1);
  function boxOf(rect) {   // 外框要縮成這個矩形（App 圖示）時的 transform 參數
    const G = geom();
    return { tx: rect.x + rect.w / 2 - (G.x + G.w / 2), ty: rect.y + rect.h / 2 - (G.y + G.h / 2), sx: clamp(rect.w / G.w, 0.04, 1), sy: clamp(rect.h / G.h, 0.02, 1) };
  }
  // Compensate for the unequal width and height scale of an icon. The two
  // local radii produce one circular screen-space corner, including mid-grab.
  function cardClip(sx,sy,width,height) {
    const r=Math.min(32,Math.min(width*sx,height*sy)*.23,Math.max(0,1-Math.min(sx,sy))*152);
    return `inset(0px round ${(r/sx).toFixed(2)}px / ${(r/sy).toFixed(2)}px)`;
  }
  function morphFrames(a, b, ez, op, velocity=0) {
    const stops=motion?.samples?.(velocity,true);
    const N = stops ? stops.length-1 : 32, outer = [], inner = [], {w,h}=geom();
    for (let i = 0; i <= N; i++) {
      const t = stops ? stops[i].offset : i / N;
      const p = stops ? stops[i].progress : motion?.curve(t,velocity,true) ?? ez(t), L = (u, v) => u + (v - u) * p;
      const sx = L(a.sx, b.sx), sy = L(a.sy, b.sy);
      outer.push({ offset: t, transform: `translate3d(${L(a.tx, b.tx).toFixed(2)}px,${L(a.ty, b.ty).toFixed(2)}px,0) scale(${sx.toFixed(5)},${sy.toFixed(5)})`, opacity: op(t),
        clipPath:!i && a.clip ? a.clip : cardClip(sx,sy,w,h) });
      inner.push({ offset: t, transform: `scale(1,${(sx / sy).toFixed(5)})` });
    }
    return { outer, inner };
  }
  function nowBox(el) {   // 視窗現在的樣子（例如往上滑到一半）
    try {
      const css=getComputedStyle(el), m=new DOMMatrixReadOnly(css.transform);
      if (m.a>0 && m.d>0) return {tx:m.e,ty:m.f,sx:m.a,sy:m.d,clip:css.clipPath==="none"?"":css.clipPath};
    } catch { /* 略過 */ }
    return { tx: 0, ty: 0, sx: 1, sy: 1 };
  }
  async function openZoom(w, rect) {
    const home0 = wins[0], D = autoTransition() ? (motion?.times.open ?? 450) : 410, E = motion?.easing(0,true) || "cubic-bezier(.2,.9,.2,1)";
    const start=w.el.style.transform ? nowBox(w.el) : boxOf(rect);
    const alpha=Number(w.el.style.opacity || 0);
    const f = morphFrames(start, { tx: 0, ty: 0, sx: 1, sy: 1 }, EZ_OPEN, (t) => Math.min(1, alpha+t / 0.14));
    showWin(w);
    await Promise.all([
      frames(w.el, f.outer, D, "linear", { transform: "", opacity: "", clipPath:"" }),
      frames(w.body, f.inner, D, "linear", { transform: "" }),
      frames(home0.el, [{ transform: home0.el.style.transform || "scale(1)" }, { transform: "scale(1.07)" }], D, E, { transform: "scale(1.07)" }),
      frames(home0.shade, [{ opacity: home0.shade.style.opacity || 0 }, { opacity: 0.5 }], D, E, { opacity: "0.5" }),
    ]);
  }
  async function closeZoom(w, rect, liftSpeed=0) {
    const home0 = wins[0], D = motion?.times.close ?? 400;
    showWin(home0);
    const a = nowBox(w.el), b = rect ? boxOf(rect) : { tx: 0, ty: 0, sx: 0.72, sy: 0.72 }, fadeAt = rect ? 0.72 : 0.4;
    const alpha = Number(w.el.style.opacity || 1);
    // Express the release in terms of the lower edge held by the finger.
    const remaining=liftSpeed ? a.ty-b.ty+(a.sy-b.sy)*geom().h/2 : 0;
    const velocity=remaining>0 && motion ? Math.max(0,motion.release(liftSpeed,remaining,D)) : 0;
    const E=motion?.easing(velocity,true) || "cubic-bezier(.32,.72,.18,1)";
    const f = morphFrames(a,b,EZ_CLOSE,t=>alpha*(t<=fadeAt?1:Math.max(0,1-(t-fadeAt)/(1-fadeAt))),velocity);
    const h0 = home0.el.style.transform || "scale(1.07)", s0 = home0.shade.style.opacity || "0.5";
    await Promise.all([
      frames(w.el, f.outer, D, "linear", { transform: f.outer[f.outer.length - 1].transform, opacity: "0", clipPath:"" }),
      frames(w.body, f.inner, D, "linear", { transform: f.inner[f.inner.length - 1].transform }),
      frames(home0.el, [{ transform: h0 }, { transform: "scale(1)" }], D, E, { transform: "" }),
      frames(home0.shade, [{ opacity: s0 }, { opacity: 0 }], D, E, { opacity: "" }),
    ]);
  }
  async function openSlide(w, from) {
    const D = autoTransition() ? (motion?.times.page ?? 320) : 345, E = motion?.easing(0,true) || "cubic-bezier(.22,.78,.22,1)", W = viewportWidth();
    showWin(w);
    w.el.classList.add("lift");
    await Promise.all([
      frames(w.el, [{ transform: w.el.style.transform || `translate3d(${W}px,0,0)`, opacity:w.el.style.opacity || .64 }, { opacity:1, transform: "translate3d(0,0,0)" }], D, E, { transform: "",opacity:"" }),
      frames(from.el, [{ transform: from.el.style.transform || "translate3d(0,0,0)" }, { transform: `translate3d(${-0.3 * W}px,0,0)` }], D, E, { transform: `translate3d(${-0.3 * W}px,0,0)` }),
      frames(from.shade, [{ opacity: from.shade.style.opacity || 0 }, { opacity: 0.42 }], D, E, { opacity: "0.42" }),
    ]);
    w.el.classList.remove("lift");
  }
  async function closeSlide(w, below) {
    const D = autoTransition() ? (motion?.times.page ?? 320) : 305, E = motion?.easing(0,true) || "cubic-bezier(.3,.72,.25,1)", W = viewportWidth();
    showWin(below);
    w.el.classList.add("lift");
    const t0 = w.el.style.transform || "translate3d(0,0,0)", b0 = below.el.style.transform || `translate3d(${-0.3 * W}px,0,0)`, s0 = below.shade.style.opacity || "0.42";
    // The return is committed. The outgoing card still blocks its own
    // rectangle, but taps on the revealed page must reach its iframe.
    below.el.classList.add("wos-returning");
    try {
      await Promise.all([
        frames(w.el, [{ transform: t0, opacity:w.el.style.opacity || 1 }, { transform: `translate3d(${W}px,0,0)`,opacity:.64 }], D, E, { transform: `translate3d(${W}px,0,0)`,opacity:".64" }),
        frames(below.el, [{ transform: b0 }, { transform: "translate3d(0,0,0)" }], D, E, { transform: "" }),
        frames(below.shade, [{ opacity: s0 }, { opacity: 0 }], D, E, { opacity: "" }),
      ]);
    } finally { below.el.classList.remove("wos-returning"); }
  }

  // ---------- 光幕轉場：一片深空藍的柔邊幕從側邊掠過，前緣帶一道細光，蓋住的那一瞬間換畫面，中間淡淡浮出目的地的名字 ----------
  // 未指定風格時依來源與裝置負載自動選擇。既有光幕、經典及關閉偏好照常生效。
  const TRANS_KEY = "warmth.fx.trans";
  const transMode = () => { try { const v = localStorage.getItem(TRANS_KEY); return v === "classic" || v === "off" ? v : "veil"; } catch { return "veil"; } };   // 光幕／經典／關閉
  const slashOn = () => !autoTransition() && transMode() === "veil";
  const transOff = () => transMode() === "off";
  function autoTransition() {
    try { return !localStorage.getItem(TRANS_KEY); } catch { return false; }
  }
  // 同一幀啟動光幕與視窗，讓合成器處理交接，不靠計時器猜主執行緒何時有空。
  function lightMotion() {
    try { return window.WarmthFluid?.policy.light || localStorage.getItem("warmth.lowpower") === "1" || liteDevice(); }
    catch { return liteDevice(); }
  }
  function slashFx(label, dir, duration, lite = false) {
    const el = document.createElement("div");
    el.className = "wos-slash" + (dir < 0 ? " rev" : "") + (lite ? " lite" : "");
    el.style.setProperty("--veil-time", (motion?.ms(duration) ?? duration) + "ms");
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = '<i class="a"></i><i class="b"></i><i class="c"></i><b></b>';
    el.lastChild.textContent = String(label || "");
    layer.appendChild(el);
    return el;
  }
  async function veilTransition(w, target) {
    const back = !!target, next = target || w;
    const duration = back ? 360 : 430;
    const fx = slashFx(nameOf(next.page), back ? -1 : 1, duration);
    try {
      // 38% 到 52% 光幕完全覆蓋。離場時先喚醒下層，避免返回瞬間露出桌布。
      if (back) resetWin(next);
      showWin(next);
      const near = "scale(1.018)", still = "scale(1)";
      await frames(w.el, back ? [
        { opacity: 1, transform: still, easing: "cubic-bezier(.3,0,.5,1)" },
        { opacity: 1, transform: near, offset: .4 },
        { opacity: 0, transform: near, offset: .48 },
        { opacity: 0, transform: near }
      ] : [
        { opacity: 0, transform: near },
        { opacity: 0, transform: near, offset: .4 },
        { opacity: 1, transform: near, offset: .48, easing: "cubic-bezier(.2,.78,.22,1)" },
        { opacity: 1, transform: still }
      ], duration, "linear", { opacity: back ? "0" : "" });
    } finally { fx.remove(); }
  }
  // 自動模式在載入時同步做淡入。首次進入仍有一道光，舊視窗直接接回原位置。
  const resumeEase = "cubic-bezier(.2,0,0,1)";
  const fadeDuration = 155;
  // 快取頁已畫好，只在自動模式縮短交接。首次開啟、手勢和手選轉場各自保留原節奏。
  const resumeDuration = 68;
  async function fadeWindow(w, target, accent = false, start) {
    if (target) resetWin(target);
    showWin(target || w);
    const automatic = autoTransition();
    const resuming = automatic && !target && start != null && w.ready;
    let dur = fadeDuration;
    if (automatic && target) dur = 85;
    else if (resuming) dur = resumeDuration;
    const fx = accent ? slashFx("", 1, dur, true) : null;
    try {
      await frames(w.el, target ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 1 }],
        dur, !target && automatic ? resumeEase : "ease-out", { opacity: target ? "0" : "" }, start ?? performance.now(),resuming,automatic && (!!target || resuming));
    } finally { fx?.remove(); }
  }

  // ---------- 導覽 ----------
  // history.go() completes asynchronously. A launch during the closing
  // animation must not push into the history branch being traversed away
  // from. Only defer the history writes, never the incoming UI or gesture.
  let traversal=null;
  function writeDepth(depth,replace=false) {
    try {
      const state=Object.assign({},history.state,{wos:depth});
      if (replace) history.replaceState(state,"",location.href);
      else history.pushState(state,"",location.href);
    } catch { /* A rate-limited history must not block navigation. */ }
  }
  function pushHistory() {
    if (traversal) traversal.latest=wins.length-1;
    else writeDepth(wins.length-1);
  }
  // The browser can queue popstate until after a suspended frame or the
  // outgoing window has disappeared. Give it time in a visible, idle shell.
  // The timer only recovers a silently ignored history.go (e.g. rate limit).
  function armTraversal() {
    if (!traversal) return;
    clearTimeout(traversal.timer);
    if (busy || document.hidden) return;
    traversal.timer=setTimeout(()=>{ if (!busy && !document.hidden) completeTraversal(true); },4000);
  }
  function completeTraversal(expired) {
    if (!traversal) return;
    const {latest,timer}=traversal;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange',armTraversal);
    traversal=null;
    const value=history.state?.wos;
    const depth=Number.isSafeInteger(value) && value>=0 ? value : 0;
    if (depth>latest) {
      if (expired) writeDepth(latest,true);
      else syncHistory(latest);
    } else for (let i=depth+1;i<=latest;i++) writeDepth(i);
  }
  function syncHistory(want = wins.length - 1) {
    if (traversal) { traversal.latest=want; return; }
    const d = history.state?.wos;
    if (!Number.isSafeInteger(d)) return;
    if (d > want) {
      traversal={latest:want,timer:0};
      document.addEventListener('visibilitychange',armTraversal);
      armTraversal();
      try { history.go(want - d); } catch { completeTraversal(true); }
    }
  }
  async function push(page, url, rect, link=false) {
    const start = performance.now();
    window.WarmthFluid?.sample();
    begin();
    const from = topW();
    let w = unpark(page, url);
    const reused = !!w;
    if (w) { setCover(w, false); w.el.classList.remove("hid"); w.el.classList.add("pre"); }
    else { w = makeWin(page, url); w.el.classList.add("pre"); layer.appendChild(w.el); }
    wins.push(w);
    if (!reused && !document.hidden) w.openMark={start,epoch:viewEpoch};
    const resume=reversing?.w===w ? reversing : null;
    if (resume) {
      w.el.style.transform=resume.transform;
      w.el.style.opacity=resume.opacity;
      w.el.style.clipPath=resume.clip==="none" ? "" : resume.clip;
      from.el.style.transform=resume.below;
      from.shade.style.opacity=resume.shade;
      if (from===wins[0]) rect=w.origin || rect;
      link=true;
    }
    w.origin = from===wins[0] && rect ? {...rect, viewport:viewportWidth(), height:geom().h} : null;
    w.motionSource = false;
    w.el.classList.add("wos-entering");
    markTop(); relabel(); pushHistory();
    try {
      const since=reused ? start : undefined;
      if (transOff() || reduced()) showWin(w);
      else if (lightMotion()) await fadeWindow(w,null,false,since);
      else if (autoTransition() && !rect && (!link || from===wins[0])) await fadeWindow(w,null,!reused,since);
      else if (slashOn()) await veilTransition(w);
      // 經典：馬上帶著開啟畫面（App 的底色、圖示和名字）放大／滑進來，畫面好了再淡進來（剛關掉留著的 App 本來就好了，直接看到內容）。
      // 以前最多乾等 0.7 秒才開始動，手機上幾乎每次都等滿，點下去像沒反應；而且新頁一開始載入就佔住主執行緒，
      // 等到一半才開始的動畫會被卡住。一點下去就開始，動畫交給合成器，後面主執行緒再忙也照樣順
      else {
        w.motionSource = true;
        if (w.origin) await openZoom(w,w.origin);
        else await openSlide(w,from);
      }
      if (!w.handedOff) { resetWin(from); hideWin(from); }
    } finally { w.handedOff=false; w.el.classList.remove("wos-entering"); end(); }
    window.WarmthFluid?.note('navigation',performance.now()-start);
    if (reused) window.WarmthFluid?.note('warm',performance.now()-start);
    trimDeep();
  }
  // Parking follows the animation. Stop pending launches as soon as a
  // dismissal is committed, never while a swipe or tab change can cancel.
  function signalClosing(w) {
    // A live room must stop scheduling and abort active work at commit.
    // The outgoing frame may paint for several more frames and park later.
    // A cancelled swipe never commits; normal activation uncovers the room.
    if (w.page === "Angel") setCover(w, true);
    try {
      const frame=w.frame.contentWindow;
      frame.dispatchEvent(new frame.CustomEvent("wos:closing"));
    } catch { /* the frame may have unloaded during Back */ }
  }
  async function popTo(i, opt = {}) {
    if (i < 0 || i >= wins.length - 1) return;
    const start=performance.now();
    begin();
    const epoch=viewEpoch;
    const cur = topW(), target = wins[i];
    const returning=i===0 && !opt.instant && target.ready && !document.hidden && !cur.closingMotion;
    // Home from a detail view belongs to the app that opened the stack.
    // Read it before parking the intermediate windows.
    const launch = i===0 ? wins[1] : null, origin = launch?.origin;
    // 已確認返回時先暫停布嚕的場景。保留畫面供轉場使用，避免離開後才開始建構 3D 角色。
    if (cur.page === "Bluu") setCover(cur, true);
    wins.splice(i + 1, wins.length - i - 2).forEach(park);   // 中間的視窗先收起來（留著的再打開會很快）
    wake(target);
    const pose=reversing;
    reversing=null;
    if (pose?.w===cur) {
      cur.el.style.transform=pose.transform;
      cur.el.style.opacity=pose.opacity;
      cur.el.style.clipPath=pose.clip==="none" ? "" : pose.clip;
      if (target===pose.under) {
        target.el.style.transform=pose.below;
        target.shade.style.opacity=pose.shade;
      }
    }
    const veil = !(opt.instant || reduced() || transOff()) && slashOn() && !cur.el.style.transform;
    if (!veil) setCover(target, false);
    // Commit Back with the decision to close. The old document may still
    // finish its animation while a new top-level navigation is loading.
    if (!opt.noHistory) syncHistory(i);
    try {
      cur.closingMotion=true;
      signalClosing(cur);
      if (opt.instant || reduced() || transOff()) { resetWin(target); showWin(target); }
      else if (i === 0 && cur.page === "Onboarding" && cur.frame.contentWindow?.WOS?.finishGuide) {
        resetWin(target); showWin(target);
        // Share the interruptible OS transition clock with the final guide tile.
        try { await cur.frame.contentWindow.WOS.finishGuide(cur.frame, target.frame, cur.el, frames); }
        catch { /* the normal pop cleanup below always restores Home */ }
      }
      else if (!cur.el.style.transform && (lightMotion() || (target.ready && autoTransition() && !cur.motionSource && !origin))) await fadeWindow(cur, target);
      else if (veil) await veilTransition(cur, target);   // 手勢拖到一半放開的，照原本的動畫收尾
      else if (i === 0) {
        const rect=origin && origin.viewport===viewportWidth() && origin.height===geom().h ? origin : iconRect(launch.page);
        await closeZoom(cur,rect,opt.liftSpeed);
      }
      else await closeSlide(cur, target);
    } finally {
      cur.closingMotion=false;
      wins.pop();
      cur.el.classList.remove("top");
      cur.el.style.visibility = "hidden";
      parkAfterTransition(cur);   // 動畫結束後的第一幀先畫主畫面，關掉的 App 晚一點再收起來
      resetWin(target); showWin(target);
      markTop(); relabel();
      end();
      if (returning && !busy && epoch===viewEpoch && !document.hidden && target===topW())
        noteHomeReturn(start,epoch);
      if (i === 0 && booted) homeHints();
    }
  }
  async function swapTop(page, url) {
    const start = performance.now();
    begin();
    const old = topW(), cached = unpark(page,url);
    const w = cached || makeWin(page,url);
    if (cached) { setCover(w,false); w.el.classList.remove("hid"); }
    w.el.classList.add("pre");
    const controller = new AbortController();
    pendingTab = { target: w, controller };
    let accent, committed = false, failed = false;
    const priorInert=w.el.inert;
    const finishWait=()=>{
      old.el.classList.remove("wos-tab-pending");
      w.el.inert=priorInert;
    };
    try {
      if (!cached) {
        // A slow or cancelled target must not own input or replace a
        // working document with its launch cover. Other tabs can interrupt.
        old.el.classList.add("wos-tab-pending");
        w.el.inert=true;
        layer.appendChild(w.el);
      }
      const loaded=await waitReady(w,8000,controller.signal);
      if (controller.signal.aborted) return;
      if (!cached) {
        // iframe.load also fires for an error document or an empty 200.
        // The ordinary ready fallback still accepts bridge-free content.
        try {
          const doc=w.frame.contentDocument;
          failed=!loaded || !doc?.body || doc.URL==="about:blank" ||
            !(doc.body.childElementCount || doc.body.textContent.trim());
        } catch { failed=true; }
        if (failed) {
          toast(["這個分頁未能開啟，請再試一次。","此页面未能打开，请重试。","タブを開けません。もう一度お試しください。",
            "탭을 열 수 없습니다. 다시 시도해 주세요.","Couldn’t open this tab. Try again."][shellLanguageIndex()]);
          return;
        }
        finishWait();
      }
      pendingTab = null;
      const automatic = autoTransition();
      const duration = cached ? (automatic ? resumeDuration : fadeDuration) : (automatic ? fadeDuration : 220);
      accent = slashOn() && !reduced() && !lightMotion() && !cached ? slashFx("",1,duration,true) : null;
      showWin(w);
      // 快取的分頁可能排在原頁前面。交接期間也只讓一個視窗在最上層。
      old.el.classList.remove("top");
      old.el.style.zIndex = String(wins.length - 1);
      labelWindow(old);
      wins[wins.length-1] = w;
      w.origin=old.origin;
      w.motionSource=old.motionSource;
      committed = true;
      signalClosing(old);
      w.el.classList.add("wos-entering");
      markTop(); relabel();
      if (!transOff()) await frames(w.el,[{opacity:0},{opacity:1}],duration,automatic ? resumeEase : "ease-out",{},
        cached ? start : automatic ? performance.now() : undefined,!!cached && automatic);
    } finally {
      pendingTab = null;
      if (!committed && !cached) finishWait();
      accent?.remove();
      w.el.classList.remove("wos-entering");
      if (failed) removeWin(w);
      else park(committed ? old : w);
      end();
    }
  }
  /** 從畫面打開另一個畫面。opts.from＝點到的元素位置（從主畫面打開時用來放大）；opts.mode＝"tab" 時原地切換 */
  // 併掉的畫面：舊頁名 → [現在的頁名, 沒帶 #分頁 時開哪一頁]（舊頁只剩轉址；這裡直接開新的，免得同一個 App 開成兩個視窗）
  // 2026-12：MCP 控制中心併進萬物互聯（#分頁 照帶）；外賣 App 收掉，外賣改在萬物互聯的「外賣」分頁
  // 2026-12：新霓市改成像素版（os/NeonEntry.html）。文字版 NeonCity.dc.html 的檔案還在，但所有入口（主畫面、短信、朋友圈、聊天選單…）都開像素版
  const MERGED = { MCP: ["Connect", ""], Eats: ["Connect", "#food"], Photos: ["Album", ""], NeonCity: ["NeonEntry", ""], AppLab: ["Market", ""], Me: ["Settings", ""] };   // 相簿：舊的設計稿 Photos.dc.html 一律打開新的 os/Album.html
  // 移除的功能：舊通知、舊訊息裡的連結還可能指過來。檔案已經不在，打開只會是一片白
  const GONE = new Set(["Festival", "Theater", "Scripts", "World", "Casebook", "Isles", "Knowledge", "Ledger", "Play", "Voyage", "Quill"]);
  function nav(url, opts = {}) {
    let page = pageOf(url), into = "";
    if (!page) return false;
    if (GONE.has(page)) { toast("這個功能已移除"); return false; }
    // 轉場排隊時保留原入口，等執行時再套用舊頁的預設分頁。
    if (busy) {
      if (opts.mode==="tab" && pendingTab && !pendingTab.controller.signal.aborted &&
          pendingTab.target.url===new URL(url,OS_BASE).href) return true;
      interrupt(() => nav(url, opts),page);
      return true;
    }
    if (page === "Settings" || page === "Flow" || page === "Connect" || page === "Table" || page === "Market" || page === "MemFile" || page === "Voice" || page === "Games" || page === "Chizu" || page === "Bluu" || page === "Agent") into = new URL(url, OS_BASE).hash;
    // Match the standalone Wallet.dc.html redirect before checking the
    // existing windows. The local life wallet is a separate app.
    if (page === "Wallet") {
      const local=/local/.test(new URL(url,OS_BASE).hash);
      page=local?"Pay":"Store";
      url=urlOf(page)+(local?"":"#wallet");
    }
    if (page === "Store" && /#(?:usage|wallet|wallet-chat-bill|member|topup|code|mine)$/.test(url)) into = new URL(url, OS_BASE).hash;
    if ((page === "Album" && /#photo=/.test(url)) || (page === "Paint" && /#work=/.test(url)) || page === "MyApp") into = new URL(url, OS_BASE).hash;   // 作品集點回原件
    if (Object.hasOwn(MERGED,page)) {
      const [to, hash] = MERGED[page], u = new URL(url, OS_BASE);
      u.pathname = u.pathname.replace(/[^/]*$/, pageFile(to));
      if (page === "AppLab") u.hash = u.hash === "#mine" ? "#apps" : u.hash || "#make";   // 應用中心併進應用中心
      if (hash) { u.search = ""; u.hash = hash; }   // 外賣頁原本的 #分頁、?查詢 在這裡沒有意義
      url = u.href; page = to; into = u.hash;
    }
    if (!visible) show();
    if (!wins.length) return false;
    if (page === wins[0].page) {
      home();
      // Home.dc.html#phone/contacts：回到主畫面並打開「通信」的那一頁（home-library.js 收）
      const h = /#phone(?:\/[a-z]+)?$/.exec(url);
      if (h) try { wins[0].frame.contentWindow.location.hash = h[0].slice(1); } catch { /* 還沒載好 */ }
      return true;
    }
    const idx = wins.findIndex((w) => w.page === page);
    if (idx>=0 && into && routeTab(wins[idx],url)) {
      if (idx<wins.length-1) popTo(idx);
      return true;
    }
    if (idx >= 0 && idx < wins.length - 1) {
      const target = wins[idx];
      if (into) try {
        if (target.unloaded) {
          const u = new URL(target.url, OS_BASE);
          u.hash = into;
          target.url = u.href;
        } else if (target.frame.contentWindow.location.hash !== into) {
          // This is part of the same return, not another Back step.
          // A relative hash passed from another iframe resolves against the
          // caller (e.g. Settings), replacing the cached app and losing edits.
          const dest = new URL(target.frame.contentWindow.location.href);
          dest.hash = into;
          target.frame.contentWindow.location.replace(dest.href);
        }
      } catch { /* 略過 */ }
      popTo(idx);
      return true;
    }
    if (idx === wins.length - 1) {
      if (into) try {
        const loc = wins[idx].frame.contentWindow.location;
        if (loc.hash !== into) {
          const dest = new URL(loc.href);
          dest.hash = into;
          loc.replace(dest.href);   // 修改分頁，不要在外殼的返回歷程中多加一步
        }
      } catch { /* 略過 */ }
      return true;
    }
    if (opts.mode === "tab" && wins.length > 1) { swapTop(page, new URL(url, OS_BASE).href); return true; }
    push(page, new URL(url, OS_BASE).href, opts.from || null, opts.link);
    return true;
  }
  function back() {
    if (busy) { interrupt(back); return; }
    try { const tw = topWin(); if (tw && tw.WOS && tw.WOS.handleBack && tw.WOS.handleBack()) return; } catch { /* 略過 */ }   // 畫面裡疊開的那一層（聊天裡的朋友圈）先收起來
    if (wins.length > 1) popTo(wins.length - 2);
  }
  function home() { if (busy) { interrupt(home); return; } if (wins.length > 1) popTo(0); }

  window.addEventListener("storage", (e) => { if (e.key === "warmth.ai.rev" && booted) homeHints(); });   // 剛把 API 設好：回到主畫面就跳出角色創建
  window.addEventListener("popstate", (e) => {
    if (ignorePop > 0) { ignorePop--; return; }
    if (traversal) { completeTraversal(false); return; }
    // history.go may finish after Home is visible. Only a new Back may
    // dismiss a drawer opened after the previous navigation.
    if (!visible || !booted || wins.length < 2) {
      if (window.WarmthNotify?.isOpen()) window.WarmthNotify.close(true);
      return;
    }
    const d = e.state && typeof e.state.wos === "number" ? e.state.wos : 0;
    // 多工切換器開著時，返回（iOS 左緣滑回、Android 返回鍵）只收起切換器，不退出 App
    if (switcherOpen()) { switcherUI.close(true); if (d === wins.length - 2) { pushHistory(); return; } }
    // 通知中心／控制中心（os/notify-center.js）開著時也一樣：返回只收起它
    if (window.WarmthNotify?.isOpen()) { window.WarmthNotify.close(true); if (d === wins.length - 2) { pushHistory(); return; } }
    // 手機／瀏覽器的返回鍵只退一格時，跟外殼的返回一樣先問畫面：有疊開的一層（聊天的表情面板…）就先收起來，補回剛被退掉的那格歷史
    if (d === wins.length - 2 && !busy) { try { const tw = topWin(); if (tw && tw.WOS && tw.WOS.handleBack && tw.WOS.handleBack()) { pushHistory(); return; } } catch { /* 略過 */ } }
    // iOS 的左滑返回自己會播一段動畫，這裡就直接切；其他平台（Android 返回鍵）播正常的返回動畫
    if (d < wins.length - 1) { if (busy) { interrupt(() => popTo(Math.min(d, wins.length - 2), { instant: IOS, noHistory: true })); return; } popTo(d, { instant: IOS, noHistory: true }); }
  });

  // ---------- 手勢：左緣往右拖＝上一頁；底部 Home 條往上推＝回主畫面 ----------
  let drag = null, lift = null;
  // 每一幀只畫最後一筆。放手時先套用還沒畫的位移，讓收尾動畫從手指所在處出發。
  function queueMove(gesture, move, distance) {
    gesture.distance = distance;
    if (!gesture.raf) gesture.raf = requestAnimationFrame(() => {
      gesture.raf = 0;
      move(gesture.distance);
    });
  }
  function finishMove(gesture, move) {
    if (!gesture.raf) return;
    cancelAnimationFrame(gesture.raf);
    move(gesture.distance);
  }
  function canGrab(w) {
    return w===topW() && (!busy || (busy===1 && !queued && !pendingTab &&
      ((w.settling && !w.settling.taken) || (w.motionSource && !w.handedOff && w.el.classList.contains("wos-entering")))));
  }
  // A cancelled gesture can be grabbed again while returning. Keep ownership
  // per run: a previous promise must never hide the new gesture's lower layer.
  function startSettle(w,under) {
    const run=w.settling={under,taken:false};
    w.el.classList.add("wos-settling");
    return run;
  }
  function endSettle(w,run) {
    if (run && w.settling===run) {
      w.settling=null;
      w.el.classList.remove("wos-settling");
    }
  }
  // Only take ownership after the direction threshold. A tap never freezes
  // an incoming app. Finish its promises while leaving both layers visible.
  function grabOpening(w,under) {
    if (!busy) return null;
    const b=nowBox(w.el), bg=nowBox(under.el);
    const opacity=getComputedStyle(w.el).opacity, shade=+getComputedStyle(under.shade).opacity;
    if (w.settling) {
      w.settling.taken=true;
      if (w.settling.under!==under) hideWin(w.settling.under);
    } else w.handedOff=true;
    for (const a of transitions) finishWindowMotion(a);
    return {b,bg,opacity,shade};
  }
  function holdContent(w,pose) {
    if (!pose) return;
    w.el.style.opacity=pose.opacity;
    if (pose.b.clip) w.el.style.clipPath=pose.b.clip;
    if (pose.b.sx!==pose.b.sy) w.body.style.transform='scale(1,'+pose.b.sx/pose.b.sy+')';
  }
  function flattenCard(el,sequence) {
    if (el.style.clipPath) {
      sequence[0].clipPath=el.style.clipPath;
      sequence[sequence.length-1].clipPath="inset(0px round 0px)";
      el.style.clipPath="";
    }
    return sequence;
  }
  function settleContent(w,time,ease) {
    if (!w.body.style.transform) return;
    return frames(w.body,[{transform:w.body.style.transform},{transform:'none'}],time,ease,{transform:''});
  }
  // 外層與 iframe 邊緣共用同一個判定。僅在拖曳期間監聽中斷，手指離開後不持有子頁。
  function bindBackEdge(edge, allowed, start) {
    const doc = edge.ownerDocument, view = doc.defaultView;
    let active = null;
    const events = ["blur", "resize", "pagehide", "wos:cover", "wos:park"];
    function watch(add) {
      const fn = add ? "addEventListener" : "removeEventListener";
      for (const name of events) view[fn](name, abort);
      doc[fn]("visibilitychange", abort);
      doc[fn]("pointerdown", other, true);
      if (doc !== document) {
        document[fn]("pointerdown", other, true);
        window[fn]("pagehide", abort);
        window[fn]("blur", abort);
      }
      window[fn]("wos:shell-visible", abort);
      document[fn]("yw:owner-leaving", abort);
    }
    function finish(event) {
      const s = active;
      if (!s) return;
      active = null;
      if (pendingBack === abort) pendingBack = null;
      watch(false);
      try { edge.releasePointerCapture(s.id); } catch { /* 已釋放 */ }
      if (!s.target) return;
      if (s.raf) cancelAnimationFrame(s.raf);
      const released = event && visible && !doc.hidden && s.owner === desktopOwner() && !switcherOpen();
      const dx = released ? clamp(event.clientX - s.x0, 0, s.width) : 0;
      // 少量晃動、停住和明確拉回都不算甩動。
      const speed = released && dx >= 24 ? s.input?.speed(event).vx || 0 : 0;
      const v = released && event.clientX < s.x - 3 ? Math.min(0, speed) : speed;
      if (released) s.target.move(dx / s.width);
      s.target.end(dx / s.width, v / s.width);
    }
    function abort() { finish(null); }
    function other() { abort(); }
    function cancel(e) { if (active && e.pointerId === active.id) abort(); }
    edge.addEventListener("pointerdown", (e) => {
      if (active || pendingBack || !e.isPrimary || e.button !== 0 || !visible || doc.hidden || (doc !== document && busy) || motion?.gestures()===false ||
          switcherOpen() || window.WarmthNotify?.isOpen?.() || !allowed()) return;
      active = { id:e.pointerId, owner:desktopOwner(), x0:e.clientX, y0:e.clientY,
        x:e.clientX, input:motion?.pointer(e), width:Math.max(1, view === window ? viewportWidth() : view.innerWidth) };
      pendingBack = abort;
      watch(true);
      try { edge.setPointerCapture(e.pointerId); } catch { active.noCapture = true; }
    });
    edge.addEventListener("pointermove", (e) => {
      const s = active;
      if (!s || e.pointerId !== s.id) return;
      const dx = e.clientX - s.x0;
      const first = !s.target;
      if (first) {
        const dy = Math.abs(e.clientY - s.y0);
        if (Math.max(Math.abs(dx), dy) < 7) return;
        if (dx < 0 || dy >= dx || (doc !== document && busy) || !visible || motion?.gestures()===false || !allowed()) return abort();
        if (dx < dy * 1.25 || dx < 9) return;
        s.target = start(abort);
        if (!s.target) return abort();
      }
      s.input?.move(e);
      s.x = e.clientX;
      // Hand off an interrupted transition in this event. Otherwise the
      // new owner can snap to the old origin for one frame before a paint.
      const progress = clamp(dx / s.width, 0, 1);
      if (first) s.target.move(progress);
      else queueMove(s, s.target.move, progress);
    });
    edge.addEventListener("pointerup", (e) => { if (active && e.pointerId === active.id) finish(e); });
    edge.addEventListener("pointercancel", cancel);
    edge.addEventListener("lostpointercapture", cancel);
    edge.addEventListener("pointerleave", (e) => { if (active?.noCapture) cancel(e); });
    return abort;
  }
  function gestures(w, edge, bar) {
    bindBackEdge(edge, () => canGrab(w) && wins.length > 1, (cancel) => {
      try {
        const nested = w.frame.contentWindow?.WOS?.nestDrag?.(cancel);
        if (nested) return nested;
      } catch { return null; }
      if (!dragStart(w)) return null;
      const width = drag.width;
      return { move: (p) => dragMove(p * width), end: (p, v) => dragEnd(p * width, v * width) };
    });

    // 只有輕點能交給 Home 條下方的輸入框或按鈕。手指離開點按範圍後，繞回原點也不再是輕點。
    let h = null;
    // A throttled main thread can dispatch the hold timer before a
    // coalesced move or release. Let the next input sample reach the
    // bar before committing either long-press action.
    const deferHold = (s, run, ms) => {
      s.hold = setTimeout(() => {
        s.holdFrame = requestAnimationFrame(() => {
          s.holdFrame = 0;
          run();
        });
      }, ms);
    };
    const dropHold = (s) => {
      clearTimeout(s.hold); s.hold = 0;
      if (s.holdFrame) cancelAnimationFrame(s.holdFrame);
      s.holdFrame = 0;
    };
    const stopHold = (s) => {
      dropHold(s); clearTimeout(s.hint);
      bar.classList.remove("wos-hold");
    };
    const activeBar = () => visible && !document.hidden && canGrab(w) && !switcherOpen();
    const endPress = () => {
      const s = h; h = null;
      stopHold(s);
      if (s.axis === "x") {
        if (s.raf) cancelAnimationFrame(s.raf);
        delete bar.dataset.quick;
        bar.firstElementChild.style.transform = "";
      }
      window.removeEventListener("blur", abortPress);
      window.removeEventListener("resize", abortPress);
      window.removeEventListener("pagehide", abortPress);
      window.removeEventListener("warmth:motion", checkPress);
      document.removeEventListener("yw:owner-leaving", abortPress);
      document.removeEventListener("visibilitychange", abortPress);
      document.removeEventListener("pointerdown", otherPointer, true);
      try { bar.releasePointerCapture(s.id); } catch { /* 已釋放 */ }
      return s;
    };
    const abortPress = () => {
      if (!h) return;
      const s = endPress();
      if (s.on) { finishMove(s, liftMove); liftEnd(0, 0); }
    };
    const checkPress = () => { if (motion?.gestures() === false) abortPress(); };
    const otherPointer = (e) => { if (h && e.pointerId !== h.id) abortPress(); };
    // 手指上推到一定高度後才開始等。持續滑動會重新計時，拉回條旁就取消。
    const pauseLift = (s, x, dy) => {
      if (!s.phone) return;
      if (s.hold && dy >= 62 && Math.abs(dy - s.anchorY) < 9 && Math.abs(x - s.anchorX) < 9) return;
      dropHold(s);
      if (dy < 62 || Math.abs(x - s.x0) > dy) return;
      s.anchorX = x; s.anchorY = dy;
      deferHold(s, () => {
        if (h !== s || !s.on || lift?.w !== w || busy !== 1 || queued || !visible || document.hidden ||
            w !== topW() || !phoneWide() || s.owner !== desktopOwner()) return;
        endPress();
        if (s.raf) cancelAnimationFrame(s.raf);
        const { home0 } = lift;
        lift = null;
        try { resetWin(w); hideWin(home0); } finally { end(); }
        if (!activeBar()) return;
        openSwitcher("hold");
      }, 310);
    };
    bar.addEventListener("pointerdown", (e) => {
      if (h || e.button !== 0 || !e.isPrimary || !activeBar()) return;
      if (e.pointerType !== "mouse") e.preventDefault();
      const s = h = { id: e.pointerId, x0: e.clientX, y0: e.clientY, y: e.clientY, input:motion?.pointer(e), on: false, axis: "", owner: desktopOwner() };
      try { bar.setPointerCapture(e.pointerId); } catch { /* 不支援時仍可在條上操作 */ }
      window.addEventListener("blur", abortPress);
      window.addEventListener("resize", abortPress);
      window.addEventListener("pagehide", abortPress);
      window.addEventListener("warmth:motion", checkPress);
      document.addEventListener("yw:owner-leaving", abortPress);
      document.addEventListener("visibilitychange", abortPress);
      document.addEventListener("pointerdown", otherPointer, true);
      s.phone = phoneWide();
      if (s.phone) {
        s.hint = setTimeout(() => {
          if (h !== s || s.axis || !activeBar()) return;
          bar.classList.add("wos-hold");
          if (mayWarmSwitcher()) loadSwitcher();
        }, 140);
        deferHold(s, () => {
          if (h !== s || s.axis) return;
          endPress();
          if (!activeBar()) return;
          try { navigator.vibrate?.(8); } catch { /* 不支援震動 */ }
          openSwitcher("hold");
        }, HOLD_MS);
      }
    });
    bar.addEventListener("pointermove", (e) => {
      if (!h || e.pointerId !== h.id) return;
      const dx = Math.abs(e.clientX - h.x0), dy = h.y0 - e.clientY;
      if (!h.axis) {
        if (dy < 6 && Math.hypot(dx, dy) < 10) return;
        if (!activeBar()) { abortPress(); return; }
        stopHold(h);
        h.axis = dx > Math.abs(dy) ? "x" : dy > 0 ? "up" : "down";
      }
      if (motion?.gestures()===false) return;
      h.input?.move(e);
      if (h.axis === "x" && h.reduce === undefined) {
        h.reduce = reduced();
        if (phoneWide()) h.list = quickList(w, e.clientX - h.x0);
      }
      if (h.axis === "x") {
        const s = h, offset = e.clientX - s.x0;
        if (!s.list) return;
        queueMove(s, distance => {
          const sign = Math.abs(distance) < 12 ? 0 : Math.sign(distance);
          if (s.preview !== sign) {
            s.preview = sign;
            const other = sign && byId(quickChoice(s, distance).id);
            if (other) bar.dataset.quick = nameOf(other.page);
            else delete bar.dataset.quick;
          }
          if (!s.reduce) bar.firstElementChild.style.transform = "translate3d(" + (38 * Math.tanh(distance / 87)).toFixed(1) + "px,0,0)";
        }, offset);
        return;
      }
      if (h.axis !== "up") return;
      h.y = e.clientY;
      if (!h.on) {
        h.on = liftStart(w,dy);
        if (!h.on) { abortPress(); return; }
      } else queueMove(h, liftMove, Math.max(0, dy));
      pauseLift(h, e.clientX, dy);
    });
    bar.addEventListener("pointerup", (e) => {
      if (!h || e.pointerId !== h.id) return;
      const s = endPress(), dy = s.y0 - e.clientY;
      if (s.on) {
        const live = visible && !document.hidden && w === topW() && s.owner === desktopOwner();
        releaseLift(s,live ? e : null);
        return;
      }
      if (motion?.gestures()===false && s.axis === "up" && dy > 70 && activeBar()) { home(); return; }
      if (s.axis === "x" && e.button === 0 && activeBar()) quickFinish(s, e.clientX - s.x0, dy, s.input?.speed(e).vx || 0);
      if (s.axis || e.button !== 0 || Math.hypot(e.clientX - s.x0, dy) >= 10 || !activeBar()) return;
      if (e.pointerType === "mouse") home(); else tapThrough(w, e.clientX, e.clientY);
    });
    const cancelLift = (e) => { if (e.pointerId === h?.id) abortPress(); };
    bar.addEventListener("pointercancel", cancelLift);
    bar.addEventListener("lostpointercapture", cancelLift);
    // 多工小鍵就在 Home 條旁邊：從它身上往上推，一樣是回主畫面（不會因為手指偏了一點就沒反應）；推過之後那一下不算點擊
    const chip = w.recents;
    let c = null;
    if (chip) {
      // Chromium 在視窗剛換過來時偶爾只給 touch/pointer 事件，不給 click。
      // 先讓原生 click 處理；僅對確實點在小膠囊上的輕點補開，不代點下面的 App。
      let pending = 0, handled = false;
      const cancelPending = () => {
        if (!pending) return;
        clearTimeout(pending); pending = 0;
        window.removeEventListener("blur", cancelPending);
        window.removeEventListener("resize", cancelPending);
        document.removeEventListener("visibilitychange", cancelPending);
        document.removeEventListener("pointerdown", cancelPending, true);
      };
      const afterTap = (x, y, owner) => {
        pending = setTimeout(() => {
          cancelPending();
          if (!activeBar() || chip.hidden || owner !== desktopOwner() || !onRecentPill(chip, x, y)) return;
          handled = true;
          openSwitcher("button");
        }, 84);
        window.addEventListener("blur", cancelPending);
        window.addEventListener("resize", cancelPending);
        document.addEventListener("visibilitychange", cancelPending);
        document.addEventListener("pointerdown", cancelPending, true);
      };
      chip.addEventListener("click", (e) => {
        cancelPending();
        if (!handled || !e.detail) recentsTap(w, e);
      });
      const trackChip = (listen) => {
        const fn = listen ? "addEventListener" : "removeEventListener";
        window[fn]("blur", abortChip);
        window[fn]("resize", abortChip);
        window[fn]("pagehide", abortChip);
        window[fn]("warmth:motion", checkChip);
        document[fn]("visibilitychange", abortChip);
        document[fn]("yw:owner-leaving", abortChip);
        document[fn]("pointerdown", otherChip, true);
      };
      const checkChip = () => { if (motion?.gestures() === false) abortChip(); };
      const otherChip = (e) => { if (c && e.pointerId !== c.id) abortChip(); };
      const abortChip = () => {
        if (!c) return;
        const id = c.id;
        chipUp({type:"pointercancel",pointerId:id});
        try { chip.releasePointerCapture(id); } catch { /* 已釋放 */ }
      };
      chip.addEventListener("pointerdown", (e) => {
        if (c) abortChip();
        handled = !e.isPrimary || e.button !== 0;
        if (handled || !activeBar() || motion?.gestures()===false || e.pointerType === "mouse") return;
        c = { owner: desktopOwner(), id: e.pointerId, x0: e.clientX, y0: e.clientY, y: e.clientY, input:motion?.pointer(e), on: false };
        trackChip(true);
        try { chip.setPointerCapture(c.id); } catch { /* 不支援時仍可在小鍵上操作 */ }
      });
      chip.addEventListener("pointermove", (e) => {
        if (!c || e.pointerId !== c.id) return;
        if (Math.hypot(e.clientX - c.x0, e.clientY - c.y0) >= 10) handled = true;
        c.input?.move(e);
        c.y = e.clientY;
        const dy = Math.max(0, c.y0 - e.clientY);
        if (!c.on) {
          if (dy < 8 || dy < Math.abs(e.clientX - c.x0)) return;
          c.on = liftStart(w,dy);
          if (!c.on) abortChip();
        } else queueMove(c, liftMove, dy);
      });
      const chipUp = (e) => {
        if (!c || e.pointerId !== c.id) return;
        if (e.type === "lostpointercapture" && e.target !== chip) return;   // 小鍵裡的圖形交出隱含捕捉，不是手勢結束
        const s = c; c = null;
        trackChip(false);
        if (!s.on) {
          if (handled || e.type !== "pointerup" || Math.hypot(e.clientX - s.x0, e.clientY - s.y0) >= 10 ||
              !activeBar() || s.owner !== desktopOwner()) { handled = true; return; }
          afterTap(e.clientX, e.clientY, s.owner);
          return;
        }
        // Ignore only this gesture's click. Keyboard activation or a new
        // pointerdown should not wait for an arbitrary cooldown.
        handled = true;
        const live = e.type === "pointerup" && visible && !document.hidden &&
          w === topW() && s.owner === desktopOwner();
        releaseLift(s,live ? e : null);
      };
      chip.addEventListener("pointerup", chipUp);
      chip.addEventListener("pointercancel", chipUp);
      chip.addEventListener("lostpointercapture", chipUp);
    }
    bar.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); home(); } });
  }
  // 把一次點擊交給視窗裡、這個位置底下的東西（輸入框就聚焦叫出鍵盤，其他就當作點了它）
  function tapThrough(w, cx, cy) {
    try {
      let f = w.frame, x = cx, y = cy;
      for (let n = 0; n < 3 && f; n++) {
        const r = f.getBoundingClientRect(), d = f.contentDocument;
        if (!d || !r.width || !r.height) return;
        x = (x - r.left - (f.clientLeft || 0)) * ((f.clientWidth || r.width) / r.width);
        y = (y - r.top - (f.clientTop || 0)) * ((f.clientHeight || r.height) / r.height);
        const el = d.elementFromPoint(x, y);
        if (!el) return;
        if (el.tagName === "IFRAME") { f = el; continue; }
        const field = el.closest("input:not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]):not([type=range]),textarea,[contenteditable=\"\"],[contenteditable=true]");
        // 點在輸入框正下方一點點（Home 條的高度內）：也當作點輸入框
        const near = field || Array.from(d.querySelectorAll("input:not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=hidden]),textarea,[contenteditable=\"\"],[contenteditable=true]")).filter((q) => {
          const b = q.getBoundingClientRect(); return b.width && b.height && x >= b.left - 6 && x <= b.right + 6 && y >= b.top && y <= b.bottom + 34;
        })[0];
        if (near) { near.focus(); try { near.click(); } catch { /* 略過 */ } return; }
        const hit = el.closest("button,a,label,[role=button],[onclick],[data-t],[data-act]") || el;
        if (typeof hit.click === "function") hit.click(); else hit.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, clientX: x, clientY: y }));
        return;
      }
    } catch { /* 略過 */ }
  }
  function dragStart(w) {
    const i = wins.indexOf(w), below = wins[i - 1];
    if (!below || !canGrab(w)) return false;
    const pose=grabOpening(w,below);
    begin(true);
    wake(below);
    resetWin(w); resetWin(below); showWin(below, true);
    w.el.classList.add("lift");
    holdContent(w,pose);
    drag = { w, below, pose, width: viewportWidth() };
    dragMove(0);
    return true;
  }
  function dragMove(dx) {
    if (!drag) return;
    const { w, below, width, pose } = drag, p = clamp(dx / width, 0, 1);
    if (pose) {
      const {b,bg,shade}=pose;
      w.el.style.transform=`translate3d(${b.tx+dx}px,${b.ty}px,0) scale(${b.sx},${b.sy})`;
      below.el.style.transform=`translate3d(${bg.tx*(1-p)}px,0,0) scale(${1+(bg.sx-1)*(1-p)})`;
      below.shade.style.opacity=String(shade*(1-p));
      return;
    }
    w.el.style.transform = `translate3d(${dx.toFixed(1)}px,0,0)`;
    below.el.style.transform = `translate3d(${(-0.3 * width * (1 - p)).toFixed(1)}px,0,0)`;
    below.shade.style.opacity = (0.42 * (1 - p)).toFixed(3);
  }
  async function dragEnd(dx, v) {
    const d = drag;
    drag = null;
    if (!d) return;
    const { w, below, width } = d;
    const go = motion ? motion.backIntent(dx,v,width) : dx>0 && (dx>width*.33 || v>.55) && v>-.45;
    const T = go ? clamp((width - dx) / Math.max(0.8, v), 150, 340) : 300;
    const E = motion?.easing(motion.release(v,go ? width-dx : -dx,T),true) || "cubic-bezier(.2,.8,.25,1)";
    const t0 = w.el.style.transform, b0 = below.el.style.transform, s0 = below.shade.style.opacity || "0";
    const run=go ? null : startSettle(w,below);
    try {
      if (go) {
        // A cancelled or nested swipe never reaches this point.
        signalClosing(w);
        syncHistory(wins.length - 2);
        setCover(below, false);
        await Promise.all([
          settleContent(w,T,E),
          frames(w.el, flattenCard(w.el,[{ transform: t0, opacity:w.el.style.opacity||1 }, { transform: `translate3d(${width}px,0,0)`,opacity:.64 }]), T, E, { transform: `translate3d(${width}px,0,0)`,opacity:".64" }),
          frames(below.el, [{ transform: b0 }, { transform: "translate3d(0,0,0)" }], T, E, { transform: "" }),
          frames(below.shade, [{ opacity: s0 }, { opacity: 0 }], T, E, { opacity: "" }),
        ]);
        const i = wins.indexOf(below);
        wins.splice(i + 1).forEach(park);
        resetWin(below); showWin(below); markTop(); relabel();
      } else {
        await Promise.all([
          settleContent(w,T,E),
          frames(w.el, flattenCard(w.el,[{ transform: t0, opacity:w.el.style.opacity||1 }, { transform: "translate3d(0,0,0)",opacity:1 }]), T, E, { transform: "",opacity:"" }),
          frames(below.el, [{ transform: b0 }, { transform: `translate3d(${-0.3 * width}px,0,0)` }], T, E, {}),
          frames(below.shade, [{ opacity: s0 }, { opacity: 0.42 }], T, E, {}),
        ]);
        if (!run.taken) {
          w.el.classList.remove("lift");
          hideWin(below);
        }
      }
    } finally { endSettle(w,run);end(); }
  }
  // The release can arrive between two compositor ticks and carry a final
  // position of its own. Settle from that position, not a queued older one.
  function releaseLift(s,e) {
    const dy=Math.max(0,s.y0-(e ? e.clientY : s.y));
    if (s.raf) cancelAnimationFrame(s.raf);
    if (s.raf || (e && s.y!==e.clientY)) liftMove(dy);
    liftEnd(e ? dy : 0,e && s.input ? -s.input.speed(e).vy : 0);
  }
  function liftStart(w,dy) {
    if (wins.length < 2 || !canGrab(w)) return false;
    const home0=wins[0],pose=grabOpening(w,home0);
    w.el.classList.remove("lift");
    begin();
    wins.slice(1, -1).forEach(hideWin);
    resetWin(w); resetWin(home0); showWin(home0, true);
    // 跟著手指縮小時每一格的縮放比例都不一樣：不先講好「這張只會變形」，瀏覽器每一格都把整張畫面照新的比例重畫一次
    // （左緣滑回只有平移，沒這個問題）。手勢結束由 resetWin／hideWin 收掉
    w.el.style.willChange = home0.el.style.willChange = "transform";
    const {w:width,h}=geom();
    holdContent(w,pose);
    lift = { w, home0, h, width, pose };
    liftMove(Math.max(0,dy));
    return true;
  }
  function liftMove(dy) {
    if (!lift) return;
    const { w, home0, h, width, pose } = lift, p = clamp(dy / (h * 0.55), 0, 1);
    // The bottom follows the finger 1:1. Allow the top to move inward by
    // 16% of the drag instead of pushing the title beyond the screen.
    const b=pose?.b, startHeight=h*(b?.sy||1);
    const ratio=1-Math.min(.64,dy*1.16/startHeight);
    const sx=ratio*(b?.sx||1), sy=ratio*(b?.sy||1);
    const ty=(b?.ty||0)-dy+(1-ratio)*startHeight/2;
    w.el.style.transform=`translate3d(${b?.tx||0}px,${ty.toFixed(1)}px,0) scale(${sx.toFixed(5)},${sy.toFixed(5)})`;
    w.el.style.clipPath=cardClip(sx,sy,width,h);
    home0.el.style.transform = `scale(${(1+((pose?.bg.sx??1.07)-1)*(1-p)).toFixed(4)})`;
    home0.shade.style.opacity = ((pose?.shade??.5)*(1-p)).toFixed(3);
  }
  async function liftEnd(dy, v) {
    const L = lift;
    lift = null;
    if (!L) return;
    const go = dy > 0 && (dy > 70 || (dy >= 18 && v > .35)) && v > -.45;
    if (go && !queued) { queued=()=>popTo(0,{liftSpeed:v}); end(); return; }
    const run=startSettle(L.w,L.home0);
    const E = motion?.easing(motion.release(v,-dy,300),true) || "cubic-bezier(.2,.8,.25,1)";
    try {
      await Promise.all([
        settleContent(L.w,300,E),
        frames(L.w.el, flattenCard(L.w.el,[{ transform: L.w.el.style.transform,opacity:L.w.el.style.opacity||1 },
          { transform: "translate3d(0,0,0) scale(1)",opacity:1 }]), 300, E, { transform: "",opacity:"" }),
        frames(L.home0.el, [{ transform: L.home0.el.style.transform }, { transform: "scale(1.07)" }], 300, E, {}),
        frames(L.home0.shade, [{ opacity: L.home0.shade.style.opacity }, { opacity: 0.5 }], 300, E, {}),
      ]);
      if (!run.taken) {
        hideWin(L.home0);
        L.w.el.style.willChange = "";
      }
    } finally { endSettle(L.w,run);end(); }
  }

  /** 顯示 WARMTH OS；page 給了就打開那個畫面（例："Main"、"IconStudio.html"） */
  function show(page) {
    build();
    writeMode("os");
    if (!wins.length) {
      const hp = homeName(), h = makeWin(hp, urlOf(hp), true);
      applySkin();
      // 這個分頁第一次打開：開場在最上面播（手機主畫面先藏著），平板之後留著當背景
      const due = introDue() && !screenLock.holdIntro();
      if (due) h.el.classList.add("wos-held");
      else if (introAutoOff() || introLite()) { try { sessionStorage.setItem("warmth.intro.session", "1"); sessionStorage.removeItem("warmth.intro.handoff"); } catch { /* 略過 */ } }   // 之後才載的桌布場景不要自己播起開場
      wins.push(h);
      layer.appendChild(h.el);
      if (!h.ready) watchHome(h);
      if (due) makeDream(true);
      else if (tabletWidth()) paintStill();
      markTop();
    }
    const was = visible;
    layerTok++;
    stopAnims(layer);
    layer.style.opacity = ""; layer.style.transform = "";
    layer.hidden = false;
    pill.hidden = true;
    visible = true;
    if (!was) window.dispatchEvent(new Event("wos:shell-visible"));
    html.classList.add("wos-on");
    html.classList.remove("wos-legacy");
    if (!was && booted && !splash) frames(layer, [{ opacity: 0, transform: "scale(.96)" }, { opacity: 1, transform: "scale(1)" }], 340, "cubic-bezier(.2,.85,.2,1)", {});
    if (page) nav(/\.html/.test(page) ? new URL(page, OS_BASE).href : urlOf(page), {});
  }

  // 右上角那顆鍵：平常是「回桌面」；通話畫面上是「縮小」（電話不掛，回到剛才的畫面，上面浮著通話浮窗 os/call-pill.js）
  const ICON_MIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v14H4zM12.5 12.5H18V17h-5.5z"/></svg>';
  function pillLabel() {
    if (!pill) return;
    const on = /^#\/call\//.test(location.hash), was = pill.getAttribute("data-m") === "1";
    if (pill.firstChild && on === was && pill.hasAttribute("aria-label")) return;
    pill.setAttribute("data-m", on ? "1" : "0");
    pill.setAttribute("aria-label", on ? "縮小通話，回到剛才的畫面（電話不會掛）" : "回到 WARMTH OS 桌面");
    pill.innerHTML = (on ? ICON_MIN : ICON) + "<span>" + (on ? "縮小" : "回桌面") + "</span>";
  }
  /** 收起桌面，借舊 App 的系統畫面用一下（只在 openApp 允許的路由） */
  function hide() {
    if (switcherOpen()) switcherUI.close(true);   // 借舊介面的畫面（來電…）時，切換器一定先收起來
    leaveTiles();
    build();
    const tok = ++layerTok, wasVisible = visible;
    visible = false;
    if (wasVisible) window.dispatchEvent(new Event("wos:shell-visible"));
    html.classList.remove("wos-on");
    const done = () => { if (tok !== layerTok) return; layer.hidden = true; layer.style.opacity = ""; layer.style.transform = ""; };
    if (wasVisible && !reduced()) frames(layer, [{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(1.04)" }], 260, "cubic-bezier(.4,0,.8,.4)", { opacity: "0" }).then(done);
    else done();
    pill.hidden = !html.classList.contains("wos-legacy");
    html.classList.toggle("wos-oncall", /^#\/call\//.test(location.hash));
    pillLabel();
  }

  /** 打開舊 App 的系統畫面（來電、AI 與語音…）；離開那個畫面就自動回到 WARMTH OS。其他路由不再開舊介面 */
  function openApp(route) {
    const mv = movedPage(route);
    if (mv) { if (!visible) show(); nav(movedUrl(mv), {}); return true; }
    if (typeof route !== "string" || !LEGACY_OK.test(route)) { toast("這個功能已經搬進 WARMTH OS 了"); return false; }
    const prev = location.hash;
    backHash = LEGACY_OK.test(prev) ? "" : prev;
    html.classList.add("wos-legacy");
    hide();
    if (location.hash === route) window.dispatchEvent(new HashChangeEvent("hashchange"));
    else location.hash = route;
    return true;
  }
  function leaveLegacy() {
    backHash = null;
    html.classList.remove("wos-legacy");
    if (!CALL_RE.test(location.hash)) legacyHome();   // 通話還在進行就留著，靈動島可以點回去
    show();
  }
  /** 把藏在後面的舊 App 帶回它的首頁：停在舊聊天室會自動把訊息標成已讀、播語音 */
  function legacyHome() {
    const h = location.hash;
    if (!h || h === "#" || h === "#/") return;
    try { history.replaceState(history.state, "", location.pathname + location.search); } catch { return; }
    const before = ignorePop;
    ignorePop++;
    try { window.dispatchEvent(new PopStateEvent("popstate", { state: history.state })); } catch { /* 略過 */ }
    if (ignorePop > before) ignorePop = before;
  }
  // pushState / replaceState 不會觸發 hashchange。只有通話路由改變
  // 才喚醒浮窗（事件不帶網址、通話編號或逐字稿）。
  let hadCallRoute = CALL_RE.test(location.hash) ? location.hash : "";
  const chatRoute = () => /^#\/chat\/[^/?#]+/.test(location.hash) ? location.hash : "";
  let hadChatRoute = chatRoute();
  function onRoute() {
    const chat = chatRoute();
    if (chat !== hadChatRoute) {
      hadChatRoute = chat;
      window.dispatchEvent(new Event("wos:chat-route"));
    }
    const route = CALL_RE.test(location.hash) ? location.hash : "";
    if (route !== hadCallRoute) {
      hadCallRoute = route;
      window.dispatchEvent(new Event("wos:call-route"));
    }
    html.classList.toggle("wos-oncall", /^#\/call\//.test(location.hash));
    pillLabel();
    if (!html.classList.contains("wos-legacy")) {
      // 舊 App 自己換路由（來電以外，例如掛斷後跳去的 #/chat/…）：不顯示，並讓它回到首頁
      if (booted && location.hash && !CALL_RE.test(location.hash)) legacyHome();
      return;
    }
    const mv = movedPage(location.hash);
    if (mv) { leaveLegacy(); nav(movedUrl(mv), {}); return; }
    if (location.hash === backHash || !LEGACY_OK.test(location.hash)) leaveLegacy();
  }
  window.addEventListener("hashchange", onRoute);
  // 舊 App 的路由用 pushState／replaceState 換頁（例如掛斷後 replace 到聊天室），不會觸發 hashchange；
  // 以前就是這樣停在舊聊天室、要重新整理才回來。這裡把兩個方法包起來，換完一樣檢查一次。
  for (const k of ["pushState", "replaceState"]) {
    const orig = history[k];
    if (typeof orig !== "function") continue;
    history[k] = function (...args) {
      const r = orig.apply(this, args);
      Promise.resolve().then(onRoute);
      return r;
    };
  }

  /** 舊介面已移除：保留這個名稱給舊的呼叫，直接回到桌面 */
  function classic() { leaveLegacy(); }
  function toast(msg) { try { topWin()?.WOS?.toast(msg); } catch { /* 略過 */ } }

  // ---------- 後端即時事件（整個外殼只開一條，分給每個畫面） ----------
  function openEvents() {
    if (es || !subs.size) return;
    // 首頁的頁內後端還在啟動：等它好了再連（不然這條會先打到網路上、404 後才重試）
    const wait = !window.__yuwenLocal && window.__ywLocalReady;
    if (wait) {
      wait().then(ok => {
        if (ok !== false && window.__yuwenLocal) openEvents();
        else if (!window.__yuwenLocal) window.addEventListener("warmth:startup-ready", openEvents, { once:true });
      });
      return;
    }
    const deliver = ev => {
      for (const fn of [...subs]) { try { fn(ev); } catch (err) { console.warn("[WarmthOS] subscriber", err); } }
      maybeSurfaceCall(ev);
    };
    const receive = e => {
      let ev = null;
      try { ev = JSON.parse(e.data); } catch { return; }
      esRetry = 0;
      deliver(ev);
    };
    let connected=false;
    const ready = (retrying,session) => {
      // Re-read from the DB after a gap. Replaying old call or send actions
      // would duplicate notifications and writes.
      if (connected || retrying) deliver({type:"refresh",scope:"conversations",reconnected:true,session});
      connected=true;
    };
    try {
      if (window.__yuwenLocal?.events) {
        es={close:window.__yuwenLocal.events(receive,ready)};
        return;
      }
      const own=es=new EventSource("/api/events");
      own.addEventListener("ev",e=>{ if (es===own) receive(e); });
      own.addEventListener("error", () => {
        if (es!==own) return;
        es = null;
        try { own.close(); } catch { /* 已關 */ }
        clearTimeout(esTimer);
        esTimer = setTimeout(openEvents, Math.min(30000, 1500 * 2 ** esRetry++));
      });
    } catch { es = null; }
  }
  function subscribe(fn) {
    if (typeof fn !== "function") return () => {};
    subs.add(fn);
    openEvents();
    return () => {
      subs.delete(fn);
      if (!subs.size && es) { try { es.close(); } catch { /* 已關 */ } es = null; }
    };
  }

  // 有人打電話來：靈動島負責「接聽／拒絕」；靈動島沒載入時才直接打開來電畫面
  function maybeSurfaceCall(ev) {
    if (!ev || ev.type !== "call" || !ev.callId) return;
    if (window.WarmthIsland && window.WarmthIsland.handlesCalls()) return;
    if (visible) openApp("#/call/" + encodeURIComponent(ev.callId));
  }

  // ---------- 開機：等原本的 App 起好、登入完成、走完開場 ----------
  async function onboarded() {
    try {
      const res = await window.fetch("/api/home/summary?view=start", { cache: "no-store" });
      if (!res.ok) return true;
      const data = await res.json();
      // onboarded 在資料庫是 0／1；讀不到使用者資料就不擋
      return !data || !data.user || !!data.user.onboarded;
    } catch { return true; }
  }
  function launchTarget(hasCall) {
    // Fixed entry points only. Never accept record data,
    // callback URLs or actions. Incoming calls take precedence.
    const entry = new URL(location.href);
    const bluu = entry.searchParams.get("bluu");
    const socialMode = entry.searchParams.get("social");
    const destinations = { friends:"Social.html", chat:"Main.dc.html", roles:"Main.dc.html#roles", angel:"Main.dc.html#angel" };
    const social = Object.hasOwn(destinations, socialMode);
    const destination = hasCall ? "" : (bluu === "travel" || bluu === "home") ? "Bluu.html#" + bluu : social ? destinations[socialMode] : "";
    return { entry, social, destination };
  }
  function needsSession() {
    return window.YowenID?.mode === "supabase" && !window.YowenID.session()?.id;
  }
  function appReady() {
    if (document.querySelector(".cy-boot, .ui-boot, .yid-gate") || !document.getElementById("root")?.children.length || !window.EventSource || needsSession()) return false;
    // The engine can paint before YowenID restores the session or redirects
    // to /intro/. Do not consume a shortcut or open a guest planner
    // in a window that should belong to an account.
    if (location.search && window.YowenID?.session) {
      const { destination, social } = launchTarget(CALL_RE.test(location.hash));
      if (destination === "Bluu.html#travel" || (social && destination && !destination.startsWith("Bluu."))) return !!window.YowenID.session()?.id;
    }
    return true;
  }

  // A stable login screen has no polling loop. Authentication, or removal
  // of the actual gate, wakes the shell even when React makes no changes.
  let bootTimer, bootObserver;
  function stopWaitingForApp() {
    bootObserver?.disconnect();
    bootObserver=null;
    clearTimeout(bootTimer);
    document.removeEventListener("yowen:authenticated", wakeBoot);
  }
  function wakeBoot() {
    stopWaitingForApp();
    if (!booted) bootTimer=setTimeout(boot,0);
  }
  function waitForApp(ms) {
    stopWaitingForApp();
    const gate=document.querySelector(".yid-gate");
    if (gate || needsSession()) document.addEventListener("yowen:authenticated", wakeBoot);
    if (gate?.parentNode && window.MutationObserver) {
      bootObserver=new MutationObserver(()=>{ if (!gate.isConnected) wakeBoot(); });
      bootObserver.observe(gate.parentNode,{childList:true});
      return;
    }
    const root=document.getElementById('root');
    if (root && window.MutationObserver) {
      bootObserver=new MutationObserver(()=>{ if (appReady()) wakeBoot(); });
      bootObserver.observe(root,{childList:true,subtree:true});
    }
    bootTimer=setTimeout(boot,ms);
  }
  async function boot() {
    if (window.wosStylesReady && !await window.wosStylesReady) return;
    stopWaitingForApp();
    if (booted) return;
    cover();
    // The engine can finish before this deferred shell is evaluated.
    // Re-read its terminal marker and stop polling a failed startup.
    if (startupIssue()) { showStartupIssue(); return; }
    writeMode();
    if (document.querySelector(".yid-gate")) { uncover(); waitForApp(700); return; }   // 先登入
    // 舊介面的開場動畫在遮罩底下看不到，直接跳過
    const intro = document.querySelector(".cy-boot, .ui-boot");
    if (intro) { try { intro.click(); } catch { /* 略過 */ } }
    if (!appReady()) { waitForApp(250); return; }
    booted = true;
    if (startupObserver) updateStartupHint();
    build();
    IDN.boot();   // 多重身分：對一次身分清單；新身分第一次打開時把身分資料帶進「關於你」
    if (!(await onboarded())) {
      // 舊介面的開場教學不再出現：按它自己的「跳過教學」（同時更新舊 App 的狀態），找不到才直接寫入
      const skip = [...document.querySelectorAll("#root .welcome .acts button")].find((b) => /跳過/.test(b.textContent || ""));
      if (skip) { try { skip.click(); } catch { /* 略過 */ } }
      else {
        try {
          const saved=await window.fetch("/api/user?view=desktop-onboarding",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({onboarded:true})});
          // 外殼有機會比 React 的初次資料請求更早完成。通知舊路由核對這次寫入，保留仍在進行的個人資料同步。
          if (saved.ok) window.dispatchEvent(new Event("wos:profile-saved"));
        } catch { /* 下次再試 */ }
      }
    }
    const callHash = CALL_RE.test(location.hash) ? location.hash : "";
    if (!callHash) legacyHome();
    const { entry, social, destination } = launchTarget(!!callHash);
    try {
      sessionStorage.removeItem("warmth.intro.social.until");
      sessionStorage.removeItem("warmth.intro.social.mode");
      sessionStorage.removeItem("warmth.intro.bluu.plan");
    } catch { /* storage unavailable */ }
    if (destination) {
      entry.searchParams.delete("bluu");
      if (social) entry.searchParams.delete("social");
      history.replaceState(history.state, "", entry.href);
    }
    show(destination);
    if (destination) deskBoot();
    else if (!callHash) resumeDesktop();
    if (callHash) {
      // 網址帶著通話：還在通話中才打開通話畫面；響鈴中交給靈動島；已經結束就回桌面
      const id = decodeURIComponent(callHash.slice(7).split(/[/?#]/)[0] || "");
      window.fetch("/api/calls/" + encodeURIComponent(id), { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((c) => {
        const st = c && String(c.status || "");
        if (st === "active" || (st === "ringing" && !(window.WarmthIsland && window.WarmthIsland.handlesCalls()))) openApp(callHash);
        else if (st !== "ringing") legacyHome();
      }).catch(() => legacyHome());
    }
    setTimeout(uncover, 9000);   // 保險：主畫面一直沒回報也不會卡在遮罩
  }

  // ---------- 網易雲雲端播放器（music-mcp-netease）：全域面板，換畫面也不會停 ----------
  const MUSIC_KEY = "warmth.ncm.cloud";
  const music = (() => {
    let panel = null, frame2 = null, mpill = null, open = false, origin = "", caps = [];
    let state = { song: null, at: 0, duration: 0, playing: false };
    const listeners = new Set();
    let shareTo = null, lastShared = "";
    // 雲端用 https；自己電腦／手機（Termux）上跑的可以用 http://127.0.0.1 或 localhost
    const okBase = (b) => /^https:\/\/[^\s/]+(\/[^\s]*)?$/.test(b) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/[^\s]*)?$/.test(b);
    const readCfg = () => {
      try {
        const o = JSON.parse(localStorage.getItem(MUSIC_KEY) || "null");
        if (o && typeof o.base === "string" && okBase(o.base) && typeof o.token === "string") return { base: o.base.replace(/\/+$/, ""), token: o.token };
      } catch { /* 讀不到就當沒設定 */ }
      return null;
    };
    const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
    const emit = () => { for (const fn of [...listeners]) { try { fn(state); } catch { /* 略過 */ } } renderPill(); };

    // ---------- 接手播放：「一起聽」（os/Music.dc.html）離開頁面時，把正在播的網易雲歌交給外殼繼續播 ----------
    // 畫面關掉後 iframe 裡的 <audio> 會跟著消失，所以由外殼開一個自己的 <audio> 從同一個位置接著播；
    // 靈動島照常顯示（暫停／播放、打開）；回到「音樂」時頁面用 takeBack() 把歌與進度拿回去，外殼這邊就停。
    let carryAu = null, carry = null;
    const carryEl = () => {
      if (carryAu) return carryAu;
      carryAu = new Audio(); carryAu.preload = "auto";
      const tick = () => { if (!carry || carry.remote) return; state = { ...state, at: carryAu.currentTime || 0, duration: isFinite(carryAu.duration) ? carryAu.duration : (carry.duration || 0), playing: !carryAu.paused && !carryAu.ended }; emit(); };
      ["timeupdate", "play", "pause", "loadedmetadata"].forEach((e) => carryAu.addEventListener(e, tick));
      carryAu.addEventListener("ended", () => { if (carry && !carry.remote) { carry.ended = true; tick(); } });
      carryAu.addEventListener("error", () => { if (carry?.remote || carry && !carryAu.paused) return; if (carry) { state = { ...state, playing: false }; emit(); } });
      return carryAu;
    };
    // iPhone：外殼自己的 <audio> 要先在使用者點擊時播過一次，之後才能在沒有點擊的當下開始播（離開「一起聽」時交棒是在動畫結束後，不是點擊當下）。
    // 手指點的幾乎都是 App 畫面（iframe），點擊不會傳到外殼這一層，所以每一頁的 bridge.js 在點擊當下也會叫 WarmthOS.music.unlock()。
    // 放一小段真的有長度的無聲 WAV（零長度的 iPhone 不算播過），成功播起來才算解鎖。
    let carryOk = false, carryTry = false;
    const silentWav = (() => { const n = 800, b = new Uint8Array(44 + n), v = new DataView(b.buffer), w = (o, t) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
      w(0, "RIFF"); v.setUint32(4, 36 + n, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, "data"); v.setUint32(40, n, true); b.fill(128, 44);
      let t = ""; for (let i = 0; i < b.length; i++) t += String.fromCharCode(b[i]); return "data:audio/wav;base64," + btoa(t); })();
    function carryUnlock() {
      if (carryOk || carryTry || carry) return;
      try {
        const a = carryEl();
        if (!a.paused) return;
        carryTry = true;
        a.src = silentWav;
        const p = a.play();
        const done = (ok) => { carryTry = false; if (ok) carryOk = true; if (!carry) { try { a.pause(); a.removeAttribute("src"); a.load(); } catch { /* 略過 */ } } };
        if (p && p.then) p.then(() => done(true), () => done(false)); else done(true);
      } catch { carryTry = false; }
    }
    ["pointerdown", "touchend", "click", "keydown"].forEach((ev) => document.addEventListener(ev, (event) => {
      if (event.isTrusted) carryUnlock();
    }, true));
    // 遙控模式（info.remote）：頁面留在背景自己放（換歌、一起聽的房間照常），外殼只顯示正在播放、轉送播放／暫停與停止
    const songOf = (so) => ({ songId: so.songId || null, name: String(so.name || ""), artist: String(so.artist || ""), album: String(so.album || ""), cover: /^https?:\/\//.test(String(so.cover || "")) ? String(so.cover) : "" });
    function carryRemote(info) {
      if (frame2) return false;
      if (carry && !carry.remote) carryStop();
      carry = { remote: info.remote, together: String(info.together || "").slice(0, 40), page: info.page || "Music.dc.html", duration: Number(info.duration) || 0 };
      state = { song: songOf(info.song || {}), at: Number(info.at) || 0, duration: carry.duration, playing: info.playing !== false };
      caps = ["toggle", "next", "prev"].filter((c) => typeof info.remote[c] === "function");
      build(); emit();
      return true;
    }
    function carryUpdate(info) {
      if (!carry || carry.radio || !carry.remote || !info) return;
      if (info.song) state = { ...state, song: songOf(info.song) };
      if ("together" in info) carry.together = String(info.together || "").slice(0, 40);
      state = { ...state, at: Number(info.at) || 0, duration: Number(info.duration) || state.duration, playing: !!info.playing };
      emit();
    }
    function carryStart(info) {
      if (carry?.radio && info && (typeof info.remote?.toggle === "function" || /^(https?:\/\/|blob:)/.test(info.src))) stopRadio();
      if (info && info.remote && typeof info.remote.toggle === "function") return carryRemote(info);
      if (!info || typeof info.src !== "string" || !/^(https?:\/\/|blob:)/.test(info.src)) return false;   // blob：「本機」的歌（os/music-local.js 在這一層建立的位址，頁面關掉也還在）
      if (frame2) return false;   // 自己的雲端播放器正在用：不搶
      const a = carryEl();
      const so = info.song || {};
      carry = { src: info.src, ncm: info.ncm || null, together: String(info.together || "").slice(0, 40), duration: Number(info.duration) || 0, page: info.page || "Music.dc.html", ended: false, trial: !!info.trial, meta: info.meta && typeof info.meta === "object" ? info.meta : null };
      state = { song: { songId: so.songId || info.ncm || null, name: String(so.name || ""), artist: String(so.artist || ""), album: String(so.album || ""), cover: /^https?:\/\//.test(String(so.cover || "")) ? String(so.cover) : "" }, at: Number(info.at) || 0, duration: carry.duration, playing: true };
      caps = ["toggle"];
      try {
        a.src = info.src;
        const at = Number(info.at) || 0;
        const seek = () => { try { a.currentTime = at; } catch { /* 略過 */ } };
        if (a.readyState >= 1) seek(); else a.addEventListener("loadedmetadata", seek, { once: true });
        const p = a.play();
        const me = carry;
        // 沒點擊過、iPhone 不讓外殼開始播：把歌還給原本的頁面（它留在背景還能自己播），不要整個靜音
        if (p && p.then) p.then(() => { carryOk = true; }, (error) => { if (carry !== me) return; if (typeof info.fail === "function") { carryStop(); try { info.fail(error); } catch { /* 略過 */ } } else { state = { ...state, playing: false }; emit(); } });
      } catch { carry = null; return false; }
      build();
      emit();
      return true;
    }
    function carryTake() {
      if (!carry || carry.radio) return null;
      if (carry.remote) { carry = null; caps = []; state = { song: null, at: 0, duration: 0, playing: false }; emit(); return { remote: true }; }
      const a = carryEl(), out = { src: carry.src, ncm: carry.ncm, at: a.currentTime || 0, playing: !a.paused && !a.ended, ended: !!carry.ended, together: carry.together, meta: carry.meta };
      carryStop();
      return out;
    }
    function carryStop() {
      if (!carry) return;
      const rm = carry.remote;
      if (carry.radio) open = false;
      carry = null;
      if (rm) { try { rm.stop(); } catch { /* 略過 */ } caps = []; state = { song: null, at: 0, duration: 0, playing: false }; emit(); return; }
      try { carryAu.pause(); carryAu.removeAttribute("src"); carryAu.load(); } catch { /* 略過 */ }
      caps = [];
      state = { song: null, at: 0, duration: 0, playing: false };
      emit();
    }


    // A radio session lives exclusively in this window. It never enters
    // the cloud player, the chat sharing flow, or another app's takeBack().
    let radioRequest = 0;
    const radioOwner = id => !!id && desktopOwner() === id && window.YWIdn?.isCurrent?.() !== false;
    function stopRadio() {
      ++radioRequest;
      if (carry?.radio) carryStop();
    }
    async function openRadio(id, point) {
      const seq = ++radioRequest, owner = desktopOwner();
      if ((id !== "tide1" && id !== "tide2" && id !== "tide3" && id !== "fair" && id !== "dial") || !radioOwner(owner) || document.hidden) throw Error("請在目前帳號重新開啟電台。");
      const canStart = () => !shareTo && !frame2 && (!carry || carry.radio) && (!open || carry?.radio);
      const busy = "請先關閉其他音樂播放器或結束一起聽。";
      if (!canStart()) throw Error(busy);
      const { createRadio } = id === "dial"
        ? await import("./os/air/dial-carry.mjs").then(module => module.loadDial())
        : await import("./os/air/carry.mjs");
      if (seq !== radioRequest || !radioOwner(owner) || document.hidden) return;
      if (!canStart()) throw Error(busy);
      const options = point();
      if (!options) return;
      const info = id === "dial"
        ? { band: options.band, ms: options.ms, volume: options.volume, minutes: options.minutes, until: options.until }
        : { id, ms: options.ms, rate: options.rate, volume: options.volume, tracks: id === "fair" ? options.tracks : undefined };
      if (seq !== radioRequest || !radioOwner(owner) || document.hidden || !canStart()) return;
      const session = { radio: id, together: "", remote: null, owner };
      session.remote = createRadio(info, {
        valid: () => carry === session && radioOwner(owner),
        finish(text) {
          if (carry !== session) return;
          carryStop();
          if (text) toast(text);
        },
        change(info) {
          if (carry !== session) return;
          const { open: visible, ready, ...next } = info;
          if (next.playing && !state.playing) {
            const a = window.__ywAudio?.audioEl;
            if (a && !a.paused) a.pause();
          }
          caps = ready ? ["toggle"] : [];
          open = visible;
          state = next;
          emit();
        }
      });
      if (carry?.radio) carryStop();
      build();
      carry = session;
      try { session.remote.start(); }
      catch (error) { carryStop(); throw error; }
    }
    window.addEventListener("pagehide", stopRadio);
    window.addEventListener("storage", e => {
      if (e.key === null || e.key === "yowen_session" && carry?.radio && !radioOwner(carry.owner)) stopRadio();
    });
    document.addEventListener("yowen:logout", stopRadio);
    document.addEventListener("yowen:authenticated", e => {
      if (carry?.radio && (!radioOwner(carry.owner) || e.detail?.id && e.detail.id !== carry.owner)) stopRadio();
    });

    function css() {
      if (document.getElementById("wosMusicCss")) return;
      const st = document.createElement("style");
      st.id = "wosMusicCss";
      st.textContent = `
#wos-music{position:fixed;inset:0;z-index:10012;display:flex;flex-direction:column;background:var(--wk-bg1);color:var(--wk-ink);font:400 14px/1.5 var(--wk-sans)}
#wos-music[hidden]{display:none}
.wosm-bar{flex:none;display:flex;align-items:center;gap:8px;padding:calc(env(safe-area-inset-top,0px) + 8px) 12px 8px;background:var(--wk-bg1);box-shadow:inset 0 -1px 0 var(--wk-line)}
.wosm-bar b{flex:1;min-width:0;font:600 17px/1.3 var(--wk-serif);letter-spacing:.02em}
.wosm-bar button,.wosm-btn{min-height:40px;padding:0 16px;border:0;border-radius:20px;font:inherit;font-weight:500;color:var(--wk-ink);background:var(--wk-surface-solid);box-shadow:inset 0 0 0 1px var(--wk-line-2);cursor:pointer}
.wosm-btn.p{min-height:48px;border-radius:16px;font-weight:600;color:var(--wk-btn-ink);background:var(--wk-btn);box-shadow:none}
.wosm-frame{flex:1;min-height:0;width:100%;border:0;background:var(--wk-bg1)}
.wosm-setup{flex:1;overflow:auto;padding:20px 20px calc(env(safe-area-inset-bottom,0px) + 32px)}
.wosm-card{max-width:440px;margin:0 auto 16px;padding:20px;border-radius:24px;background:var(--wk-surface-solid);box-shadow:var(--wk-edge),var(--wk-shadow)}
.wosm-card h3{margin:0 0 6px;font:600 17px/1.35 var(--wk-serif);letter-spacing:.02em}
.wosm-card p,.wosm-card li{color:var(--wk-ink-2);font-size:13px}
.wosm-card label{display:block;margin:14px 0 6px;font-size:13px;font-weight:500;color:var(--wk-ink-2)}
.wosm-card input{width:100%;box-sizing:border-box;height:46px;padding:0 14px;border:0;border-radius:14px;font:inherit;color:var(--wk-ink);background:var(--wk-surface-2);box-shadow:none}
.wosm-row{display:flex;gap:10px;margin-top:14px;flex-wrap:wrap}
.wosm-msg{margin-top:10px;font-size:12.5px;min-height:18px}
.wosm-card a{color:var(--wk-acc)}
#wos-mpill{position:fixed;z-index:10011;left:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 132px);max-width:min(70vw,280px);height:52px;padding:0 8px 0 6px;border:0;border-radius:26px;display:flex;align-items:center;gap:8px;color:var(--wk-ink);background:var(--wk-glass);backdrop-filter:var(--wk-glass-blur);-webkit-backdrop-filter:var(--wk-glass-blur);box-shadow:var(--wk-edge),var(--wk-float-shadow);font:500 12.5px/1.3 var(--wk-sans);cursor:pointer}
#wos-mpill[hidden]{display:none}
#wos-mstop{position:fixed;z-index:10011;left:220px;bottom:calc(env(safe-area-inset-bottom,0px) + 136px);width:44px;height:44px;padding:0;border:0;border-radius:22px;display:flex;align-items:center;justify-content:center;color:var(--wk-ink);background:var(--wk-glass);backdrop-filter:var(--wk-glass-blur);-webkit-backdrop-filter:var(--wk-glass-blur);box-shadow:var(--wk-edge),var(--wk-float-shadow);cursor:pointer}
#wos-mstop[hidden]{display:none}
#wos-mpill .cv{display:grid;place-items:center;color:var(--wk-ink-2)}#wos-mpill img,#wos-mpill .cv{width:40px;height:40px;border-radius:20px;object-fit:cover;flex:none;background:var(--wk-surface-2)}
#wos-mpill.pl img{animation:wosspin 9s linear infinite}
@keyframes wosspin{to{transform:rotate(360deg)}}
#wos-mpill span{min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;text-align:left}
#wos-mpill small{display:block;color:var(--wk-ink-2);font-weight:400}
.wosm-pick{flex:none;padding:12px 20px 16px;background:var(--wk-surface-solid);box-shadow:inset 0 -1px 0 var(--wk-line)}
.wosm-pick p{margin:0;color:var(--wk-ink-2);font-size:13px}
.wosm-toast{position:absolute;left:50%;top:calc(env(safe-area-inset-top,0px) + 64px);transform:translateX(-50%);max-width:80vw;padding:9px 16px;border-radius:14px;color:var(--wk-ink);background:var(--wk-surface-solid);box-shadow:var(--wk-float-shadow),var(--wk-edge);font-size:13px;pointer-events:none}
.wosm-toast[hidden]{display:none}`;
      document.head.appendChild(st);
    }
    function build() {
      if (panel) return;
      css();
      panel = document.createElement("section");
      panel.id = "wos-music";
      panel.hidden = true;
      panel.setAttribute("role", "dialog");
      panel.setAttribute("aria-label", "網易雲 · 一起聽");
      document.body.appendChild(panel);
      mpill = document.createElement("button");
      mpill.id = "wos-mpill";
      mpill.type = "button";
      mpill.hidden = true;
      mpill.addEventListener("click", () => show());
      document.body.appendChild(mpill);
      pillPut = window.WarmthMini?.dragPill(mpill, positionStop) || null;
      const stop = document.createElement("button");
      stop.id = "wos-mstop"; stop.type = "button"; stop.hidden = true;
      stop.setAttribute("aria-label", "停止播放");
      stop.innerHTML = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor"/></svg>';
      stop.addEventListener("click", () => { carryStop(); toast("已停止播放"); });
      document.body.appendChild(stop);
    }
    // timeupdate 只改變進度，不應重建封面、重啟旋轉動畫或觸發版面測量。
    let lastPill = "", positionFrame = 0, pillPut = null;
    function positionStop() {
      if (positionFrame || !mpill || mpill.hidden || !carry) return;
      positionFrame = requestAnimationFrame(() => {
        positionFrame = 0;
        const stop = document.getElementById("wos-mstop");
        if (!stop || stop.hidden) return;
        // 膠囊可以拖（os/music-mini.js）：停止鍵跟著走，靠右邊時換到膠囊左側
        const r = mpill.getBoundingClientRect(), left = Math.round(r.right + 50 > window.innerWidth ? r.left - 50 : r.right + 6) + "px", top = Math.round(r.top + r.height / 2 - 22) + "px";
        if (stop.style.left !== left) stop.style.left = left;
        if (stop.style.top !== top) { stop.style.top = top; stop.style.bottom = "auto"; }
      });
    }
    window.addEventListener("resize", positionStop);
    function renderPill() {
      if (!mpill) return;
      const s = state.song;
      const hidden = open || !s || !(frame2 || carry) || window.WarmthMini?.mode() === "deck" || !!(window.WarmthIsland && window.WarmthIsland.showsMusic());
      if (mpill.hidden !== hidden) { mpill.hidden = hidden; if (!hidden && pillPut) requestAnimationFrame(pillPut); }
      const stop = document.getElementById("wos-mstop"), hideStop = hidden || !carry;
      if (stop && stop.hidden !== hideStop) { stop.hidden = hideStop; positionStop(); }
      if (!s) {
        if (lastPill) { mpill.replaceChildren(); lastPill = ""; }
        return;
      }
      mpill.classList.toggle("pl", !!state.playing);
      const key = JSON.stringify([s.name, s.artist, s.cover, shareTo?.name, carry?.together]);
      if (key === lastPill) return;
      lastPill = key;
      mpill.setAttribute("aria-label", `打開播放器：${s.name || ""}`);
      mpill.innerHTML = (s.cover ? `<img alt="" src="${esc(s.cover)}">` : '<span class="cv"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V6l10-2v11M9 18a2.6 2.6 0 1 1-5.2 0A2.6 2.6 0 0 1 9 18zM19 15a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 0 1 5.2 0z"/></svg></span>') + `<span>${esc(s.name || "")}<small>${esc(s.artist || "")}${shareTo ? " · 和 " + esc(shareTo.name) + " 一起聽" : (carry && carry.together ? " · 和 " + esc(carry.together) + " 一起聽" : "")}</small></span>`;
      positionStop();
    }
    function setupHtml(cfg, msg) {
      return `<div class="wosm-bar"><b>網易雲 · 雲端播放器</b><button type="button" data-m="close">關閉</button></div>
<div class="wosm-setup"><div class="wosm-card"><h3>連接你的播放器</h3>
<p>播放器跑在你自己的雲端主機（Render、Zeabur…），網易雲帳號只存在那台主機上，WARMTH 只記得網址和鑰匙。</p>
<label for="wosm-base">播放器網址</label><input id="wosm-base" inputmode="url" autocomplete="off" placeholder="https://warmth-music.onrender.com" value="${esc(cfg ? cfg.base : "")}">
<label for="wosm-token">鑰匙（部署時設定的 MUSIC_SECRET）</label><input id="wosm-token" type="password" autocomplete="off" placeholder="16 字以上的英數字" value="${esc(cfg ? cfg.token : "")}">
<div class="wosm-row"><button type="button" class="wosm-btn p" data-m="save">連線並儲存</button>${cfg ? '<button type="button" class="wosm-btn" data-m="forget">刪除設定</button>' : ""}</div>
<div class="wosm-msg" role="status">${esc(msg || "")}</div></div>
<div class="wosm-card"><h3>還沒有播放器？</h3><p>用 Render 免費方案一鍵部署：按下面的連結 → 用 GitHub 登入 → 填 <b>MUSIC_U</b>（網易雲 Cookie）和 <b>MUSIC_SECRET</b>（自己設一組鑰匙）→ 部署完成後把網址貼回來。</p>
<div class="wosm-row"><a class="wosm-btn p" style="display:inline-flex;align-items:center;text-decoration:none" href="https://render.com/deploy?repo=https://github.com/watermelon0307/watermelon0307.github.io" target="_blank" rel="noopener">部署到 Render</a><a class="wosm-btn" style="display:inline-flex;align-items:center;text-decoration:none" href="https://github.com/watermelon0307/watermelon0307.github.io/tree/main/music-server" target="_blank" rel="noopener">看部署說明</a></div>
<p style="margin-top:10px">免費方案閒置 15 分鐘會休眠，第一次打開要等 30–60 秒；重啟後播放器裡的歌單與批注會清空（網易雲帳號裡的歌單不受影響）。</p></div></div>`;
    }
    function playerHtml() {
      return `<div class="wosm-bar"><b>網易雲 · 一起聽</b><button type="button" data-m="share" title="把正在聽的歌傳給 TA">♡ 傳給 TA</button><button type="button" data-m="min">⌄ 收合</button><button type="button" data-m="setup" aria-label="播放器設定">⚙</button></div>`;
    }
    function show(page) {
      if (carry?.radio) {
        if (page !== "setup") { carry.remote.open(); return; }
        stopRadio();
      }
      // 外殼正在接手播「一起聽」的歌：打開＝回到音樂頁（頁面會把歌拿回去接著播）
      if (carry && !frame2 && page !== "setup") { try { nav(carry.page); } catch { /* 略過 */ } return; }
      build();
      const cfg = readCfg();
      open = true;
      panel.hidden = false;
      renderPill();
      // 不再顯示「播放器網址／鑰匙」設定：沒連過自己的播放器、或要求設定時，一律改開內建雲端音樂（掃碼登入）
      if (!cfg || page === "setup") { open = false; panel.hidden = true; renderPill(); openCloud(); return; }
      if (!frame2) {
        origin = new URL(cfg.base).origin;
        panel.innerHTML = playerHtml();
        frame2 = document.createElement("iframe");
        frame2.className = "wosm-frame";
        frame2.title = "網易雲播放器";
        frame2.allow = "autoplay; picture-in-picture; fullscreen; clipboard-write";
        frame2.referrerPolicy = "origin";
        frame2.src = cfg.base + "/?token=" + encodeURIComponent(cfg.token);
        frame2.addEventListener("load", () => { try { frame2.contentWindow.postMessage({ type: "music:ask" }, origin); } catch { /* 略過 */ } });
        panel.appendChild(frame2);
        emit();
      } else {
        try { frame2.contentWindow.postMessage({ type: "music:ask" }, origin); } catch { /* 略過 */ }
      }
    }
    function minimize() { if (carry?.radio) { carry.remote.hide(); return; } if (!panel) return; open = false; panel.hidden = true; emit(); }
    function openCloud() {
      if (!window.YWNcm) { toast("雲端音樂還在載入，等一下再按一次"); return false; }
      if (panel && !frame2) { open = false; panel.hidden = true; renderPill(); }
      stopRadio();
      window.YWNcm.open();
      return true;
    }
    function quit() { stopRadio(); if (frame2) { frame2.remove(); frame2 = null; } caps = []; state = { song: null, at: 0, duration: 0, playing: false }; minimize(); emit(); }
    function control(cmd) {
      if (carry && !frame2) {
        if (cmd !== "toggle" && caps.indexOf(cmd) < 0) return false;
        if (carry.remote) { try { carry.remote[cmd](); } catch { /* 略過 */ } return true; }
        const a = carryEl();
        if (a.paused || a.ended) { if (a.ended) { try { a.currentTime = 0; } catch { /* 略過 */ } carry.ended = false; } const p = a.play(); if (p && p.catch) p.catch(() => {}); } else a.pause();
        return true;
      }
      if (!frame2 || !origin || caps.indexOf(cmd) < 0) return false;
      try { frame2.contentWindow.postMessage({ type: "music:cmd", cmd }, origin); return true; } catch { return false; }
    }
    async function save() {
      const base = (document.getElementById("wosm-base")?.value || "").trim().replace(/\/+$/, "");
      const token = (document.getElementById("wosm-token")?.value || "").trim();
      const msg = panel.querySelector(".wosm-msg");
      if (!okBase(base)) { msg.textContent = "網址要以 https:// 開頭（自己電腦上跑的可用 http://127.0.0.1:埠號）"; return; }
      if (!/^[A-Za-z0-9_-]{16,128}$/.test(token)) { msg.textContent = "鑰匙是 16 字以上的英數字（可含 - 或 _）"; return; }
      msg.textContent = "連線中…（免費主機剛醒來可能要等一分鐘）";
      try {
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 75000);
        const h = await window.fetch(base + "/health", { signal: ctl.signal, cache: "no-store" }); clearTimeout(t);
        if (!h.ok) throw new Error("health " + h.status);
        const a = await window.fetch(base + "/music/playlists", { headers: { "X-Auth-Token": token }, cache: "no-store" });
        if (a.status === 403) { msg.textContent = "連得到主機，但鑰匙不對"; return; }
      } catch (e) {
        msg.textContent = "連不到這個網址：" + (e && e.name === "AbortError" ? "等太久了，稍後再試" : "請確認部署已完成");
        return;
      }
      try { localStorage.setItem(MUSIC_KEY, JSON.stringify({ base, token })); } catch { msg.textContent = "這台裝置沒辦法儲存設定"; return; }
      if (frame2) { frame2.remove(); frame2 = null; }
      show();
      emit();
    }
    async function pickCompanion() {
      try {
        const res=await window.fetch("/api/home/summary?view=music", {cache:"no-store"});
        if (!res.ok || window.YWIdn?.isCurrent?.()===false) return [];
        const rows=await res.json();
        return Array.isArray(rows) && window.YWIdn?.isCurrent?.()!==false ? rows : [];
      } catch { return []; }
    }
    async function share(to) {
      if (carry?.radio) return false;
      const s = state.song;
      if (!s || !s.name) { toast("播放器還沒在放歌"); return false; }
      const target = to || shareTo;
      if (!target) return false;
      const res = await window.fetch(`/api/conversations/${encodeURIComponent(target.conv)}/action`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "music", title: s.name, artist: s.artist || "" }) }).catch(() => null);
      if (!res || !res.ok) { toast("沒有傳出去，稍後再試"); return false; }
      lastShared = String(s.songId || s.name);
      toast(`已把《${s.name}》傳給 ${target.name}`);
      return true;
    }
    let pickList = [];
    async function shareFlow() {
      if (carry?.radio) return;
      if (!panel || panel.hidden) show();
      pickList = await pickCompanion();
      if (carry?.radio) return;
      if (!pickList.length) { toast("還沒有可以一起聽的角色"); return; }
      panel.querySelector(".wosm-pick")?.remove();
      const box = document.createElement("div");
      box.className = "wosm-pick";
      box.innerHTML = `<p>和誰一起聽？換歌時也會自動告訴 TA（TA 會用自己的個性回你）。</p><div class="wosm-row">${pickList.map((x, i) => `<button type="button" class="wosm-btn${shareTo && shareTo.conv === x.conv ? " p" : ""}" data-m="pick:${i}">${esc(x.name)}</button>`).join("")}${shareTo ? '<button type="button" class="wosm-btn" data-m="pick:stop">停止一起聽</button>' : ""}<button type="button" class="wosm-btn" data-m="pick:x">取消</button></div>`;
      panel.insertBefore(box, panel.children[1] || null);
    }
    async function pick(v) {
      panel.querySelector(".wosm-pick")?.remove();
      if (v === "x") return;
      if (v === "stop") { shareTo = null; renderPill(); toast("已停止一起聽"); return; }
      const p = pickList[Number(v)];
      if (!p) return;
      shareTo = p;
      renderPill();
      await share(p);
    }
    let toastTimer = 0;
    function toast(t) {
      if (panel && !panel.hidden) {
        const m = panel.querySelector(".wosm-msg");
        if (m) { m.textContent = t; return; }
        let el = panel.querySelector(".wosm-toast");
        if (!el) { el = document.createElement("div"); el.className = "wosm-toast"; el.setAttribute("role", "status"); panel.appendChild(el); }
        el.textContent = t; el.hidden = false;
        clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
        return;
      }
      try { topWin()?.WOS?.toast(t); } catch { /* 略過 */ }
    }
    window.addEventListener("message", (ev) => {
      if (!frame2 || ev.source !== frame2.contentWindow || ev.origin !== origin) return;
      const d = ev.data;
      if (!d || typeof d !== "object") return;
      if (d.type === "music:song" && d.song) {
        const prevId = state.song && (state.song.songId || state.song.name);
        state = { ...state, song: { songId: d.song.songId, name: String(d.song.name || ""), artist: String(d.song.artist || ""), album: String(d.song.album || ""), cover: /^https?:\/\//.test(String(d.song.cover || "")) ? String(d.song.cover) : "" }, playing: !!d.song.playing };
        const id = state.song.songId || state.song.name;
        if (shareTo && id && id !== prevId && id !== lastShared && state.playing) share();
        if (state.playing) { const a = window.__ywAudio && window.__ywAudio.audioEl; if (a && !a.paused) a.pause(); }
        emit();
      } else if (d.type === "music:tick") {
        state = { ...state, at: Number(d.at) || 0, duration: Number(d.duration) || 0, playing: !!d.playing };
        emit();
      } else if (d.type === "music:caps" && Array.isArray(d.cmds)) {
        // 雲端播放器較新的版本才支援遙控（music-server/embed_patch.py）；舊版本不會回報，就不顯示控制鍵
        caps = d.cmds.filter((c) => c === "toggle" || c === "next" || c === "prev");
        emit();
      }
    });
    document.addEventListener("click", (e) => {
      const b = e.target.closest && e.target.closest("#wos-music [data-m]");
      if (!b) return;
      const m = b.getAttribute("data-m");
      if (m === "close") { if (frame2) minimize(); else { open = false; panel.hidden = true; renderPill(); } }
      else if (m === "min") minimize();
      else if (m === "setup") show("setup");
      else if (m === "save") save();
      else if (m === "forget") { try { localStorage.removeItem(MUSIC_KEY); } catch { /* 略過 */ } quit(); show("setup"); }
      else if (m === "share") shareFlow();
      else if (m === "cloud") openCloud();
      else if (m.startsWith("pick:")) pick(m.slice(5));
    });
    return {
      get configured() { return !!readCfg(); },
      get state() { return { ...state, open, together: shareTo ? shareTo.name : (carry ? carry.together : "") }; },
      // 「一起聽」頁面離開時交棒、回來時拿回去（只收網易雲的 https 播放地址）
      openRadio, stopRadio,
      // A saved story can switch players after losing connectivity. Load
      // this module in the OS realm without opening a player or audio.
      prepareRadio() { return import("./os/air/carry.mjs").then(() => true, () => false); },
      carry: carryStart, carryUpdate, takeBack: carryTake, stopCarry: carryStop, unlock: carryUnlock,
      get carrying() { return !!carry; },
      get caps() { return caps.slice(); },
      repaint: renderPill,   // 換了顯示方式（os/music-mini.js）：膠囊重新判斷要不要出現
      open: show, setup: () => show("setup"), minimize, quit, share: shareFlow, control,
      // 內建的雲端音樂（ncm_web 公開播放器，網易雲 App 掃碼登入）：還沒連自己的播放器時用這個
      cloud: openCloud,
      on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    };
  })();

  // ---------- 多重身分（小號）：快速切換的玻璃底板、開機同步、新身分第一次打開時把身分資料帶進「關於你」 ----------
  // 資料隔離與切換本身在 yw-idn.js（window.YWIdn）；這裡只是外殼的入口。畫面用 window.parent.WarmthOS.identitySheet() 叫出底板，
  // identityPrev() 切回上一個身分（雙擊自己的頭像），switchIdentity(id) 切到某個身分（有 PIN 就在底板裡問）。
  const IDN = (() => {
    const Y = () => window.YWIdn || null;
    const LIVE = { active: 1, suspended: 1 };
    // 五種語言（繁中、簡中、日、韓、英）；簡中另外有 yw-hans.js 自動轉
    const S = {
      title: ["切換身份", "切换身份", "IDを切り替え", "프로필 전환", "Switch identity"],
      sub: ["每個身份的聊天、記憶、桌面都各自分開", "每个身份的聊天、记忆、桌面都各自分开", "IDごとにチャット・記憶・ホーム画面は別々です", "프로필마다 채팅·기억·홈 화면이 따로 저장돼요", "Each identity keeps its own chats, memories and home screen"],
      inuse: ["使用中", "使用中", "使用中", "사용 중", "In use"],
      paused: ["已暫停", "已暂停", "一時停止中", "일시 중지됨", "Paused"],
      locked: ["需要 PIN", "需要 PIN", "PINが必要", "PIN 필요", "PIN required"],
      create: ["建立新身份", "建立新身份", "新しいIDを作成", "새 프로필 만들기", "Create new identity"],
      manage: ["管理所有身份", "管理所有身份", "すべてのIDを管理", "모든 프로필 관리", "Manage all identities"],
      offline: ["登入雲端帳號後可以建立小號", "登录云端账号后可以建立小号", "クラウドアカウントにログインするとサブIDを作れます", "클라우드 계정에 로그인하면 부캐 프로필을 만들 수 있어요", "Sign in to your cloud account to create alt identities"],
      mainAcct: ["主帳號", "主账号", "メインアカウント", "메인 계정", "Main account"],
      me: ["我", "我", "わたし", "나", "Me"],
      pinTitle: ["輸入「{0}」的 PIN", "输入“{0}”的 PIN", "「{0}」のPINを入力", "'{0}'의 PIN 입력", "Enter the PIN for “{0}”"],
      pinGo: ["切換", "切换", "切り替え", "전환", "Switch"],
      cancel: ["取消", "取消", "キャンセル", "취소", "Cancel"],
      close: ["關閉", "关闭", "閉じる", "닫기", "Close"],
      errPin: ["PIN 不對，再試一次", "PIN 不对，再试一次", "PINが違います。もう一度お試しください", "PIN이 맞지 않아요. 다시 시도해 주세요", "Wrong PIN. Try again"],
      errPinFmt: ["PIN 是 4 到 8 位數字", "PIN 是 4 到 8 位数字", "PINは4〜8桁の数字です", "PIN은 4~8자리 숫자예요", "The PIN is 4 to 8 digits"],
      errLocked: ["錯太多次了，15 分鐘後再試", "错太多次了，15 分钟后再试", "間違いが多すぎます。15分後にお試しください", "너무 많이 틀렸어요. 15분 후에 다시 시도해 주세요", "Too many tries. Try again in 15 minutes"],
      errNet: ["連不上伺服器，請檢查網路後再試", "连不上服务器，请检查网络后再试", "サーバーに接続できません。ネットワークを確認してください", "서버에 연결할 수 없어요. 네트워크를 확인해 주세요", "Can't reach the server. Check your connection"],
      errMissing: ["身份功能還沒準備好，請稍後再試", "身份功能还没准备好，请稍后再试", "ID機能はまだ準備中です。しばらくしてからお試しください", "프로필 기능이 아직 준비 중이에요. 잠시 후 다시 시도해 주세요", "Identities aren't ready yet. Try again later"],
      errStatus: ["這個身份現在不能切換", "这个身份现在不能切换", "このIDには今は切り替えられません", "지금은 이 프로필로 전환할 수 없어요", "This identity can't be switched to right now"],
      errAuth: ["登入過期了，請重新登入雲端帳號", "登录过期了，请重新登录云端账号", "ログインの有効期限が切れました。もう一度ログインしてください", "로그인이 만료됐어요. 다시 로그인해 주세요", "Your sign-in expired. Please sign in again"],
      errOther: ["沒有切換成功：{0}", "没有切换成功：{0}", "切り替えできませんでした：{0}", "전환하지 못했어요: {0}", "Couldn't switch: {0}"],
      stOn: ["在線", "在线", "オンライン", "온라인", "Online"],
      stOnS: ["已允許的角色都可主動聯絡", "已允许的角色都可主动联系", "許可した全キャラから連絡が来ます", "허용한 모든 캐릭터가 먼저 연락할 수 있어요", "All allowed characters can reach out"],
      stChatS: ["僅限你主動私訊過的角色", "仅限你主动私聊过的角色", "自分から個別に連絡したキャラのみ", "내가 먼저 개인 메시지를 보낸 캐릭터만", "Only characters you’ve messaged directly"],
      stOffS: ["隱身中，開啟後僅限你主動私訊過的角色", "隐身中，开启后仅限你主动私聊过的角色", "ステルス中。オンにすると自分から個別に連絡したキャラのみ", "숨김 상태예요. 켜면 내가 먼저 개인 메시지를 보낸 캐릭터만 연락할 수 있어요", "Invisible. Turn on for characters you’ve messaged directly"],
      stOffAll: ["隱身中。開啟後所有已允許的角色都可主動聯絡", "隐身中。开启后所有已允许的角色都可主动联系", "ステルス中。オンで許可した全キャラから連絡が来ます", "숨김 상태예요. 켜면 허용한 캐릭터 모두가 연락할 수 있어요", "Invisible. Turn on for all allowed characters"],
      stPaused: ["自主活動已暫停，請先到主動聯絡設定恢復", "自主活动已暂停，请先到主动联系设置恢复", "活動を一時停止中です。連絡設定で再開してください", "자율 활동이 일시 정지되었어요. 연락 설정에서 재개하세요", "Autonomous activity is paused. Resume it in contact settings"],
      stChanged: ["聯絡設定已變更，請重新確認", "联系设置已变更，请重新确认", "連絡設定が変わりました。もう一度確認してください", "연락 설정이 바뀌었어요. 다시 확인하세요", "Contact settings changed. Check the current selection"],
      stScope: ["選擇聯絡範圍", "选择联系范围", "連絡範囲を選択", "연락 범위 선택", "Choose who can reach out"],
      stBad: ["沒有存成，請再試一次", "没有保存，请再试一次", "保存できませんでした", "저장하지 못했어요", "Couldn't save, try again"],
      stWait: ["讀取中…", "读取中…", "読み込み中…", "불러오는 중…", "Loading…"],
      stRetry: ["讀取失敗，點此重試", "读取失败，点此重试", "読み込みを再試行", "다시 불러오기", "Couldn’t load. Try again"],
      noPrev: ["沒有上一個身份可以切回去", "没有上一个身份可以切回去", "戻れる前のIDがありません", "돌아갈 이전 프로필이 없어요", "No previous identity to switch back to"],
      busy: ["正在切換…", "正在切换…", "切り替え中…", "전환 중…", "Switching…"],
      t_main: ["主身份", "主身份", "メイン", "메인", "Main"],
      t_daily: ["日常", "日常", "日常", "일상", "Everyday"],
      t_oc: ["OC", "OC", "OC", "OC", "OC"],
      t_dream: ["夢向", "梦向", "夢", "드림", "Dream"],
      t_creator: ["創作", "创作", "クリエイター", "크리에이터", "Creator"],
      t_anon: ["匿名", "匿名", "匿名", "익명", "Anonymous"],
      t_story: ["劇情", "剧情", "ストーリー", "스토리", "Story"],
      t_standalone: ["獨立", "独立", "独立", "독립", "Standalone"],
    };
    const li = shellLanguageIndex;
    const t = (k, a) => { const e = S[k]; const s = e ? (e[li()] || e[0]) : k; return a == null ? s : s.replace("{0}", a); };
    const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const st = () => { try { return Y() && Y().state ? Y().state() : null; } catch { return null; } };
    const cur = () => { try { return Y() && Y().active ? Y().active() : null; } catch { return null; } };
    const online = () => { try { return !!(Y() && Y().online && Y().online()); } catch { return false; } };
    const typeLabel = (d) => (d && d.is_primary ? t("t_main") : S["t_" + (d && d.identity_type)] ? t("t_" + d.identity_type) : "");
    const isLocked = (d) => !!d && (d.privacy && typeof d.privacy.lock === "boolean" ? d.privacy.lock : !!(d.has_pin || d.locked));   // 私人鎖開著才要 PIN
    // 可以切換的：有效或暫停中；隱藏的身分不放進快速切換（到身分中心找），目前這個例外
    function switchable() {
      const s = st(), a = cur();
      if (!s || !Array.isArray(s.list)) return [];
      const L = s.list.filter((d) => d && LIVE[d.status] && (!(d.privacy && d.privacy.mode === "hidden") || (a && d.identity_id === a.identity_id)));
      L.sort((x, y) => (a && x.identity_id === a.identity_id ? -1 : a && y.identity_id === a.identity_id ? 1 : 0) || ((y.pinned ? 1 : 0) - (x.pinned ? 1 : 0)) || ((+x.sort || 0) - (+y.sort || 0)));
      return L;
    }
    function sessNick() { try { const p = JSON.parse(localStorage.getItem("warmth.profile") || "null"), s = JSON.parse(localStorage.getItem("yowen_session") || "null"); return (p && p.name) || (s && s.nick) || ""; } catch { return ""; } }
    // 頭像：圖片用 <img>（data:image／https），沒有圖就用暱稱第一個字
    function avatar(d, size) {
      const u = d && typeof d.avatar === "string" ? d.avatar.trim() : "";
      const ok = /^(https:\/\/|data:image\/(png|jpe?g|webp|gif|avif);)/i.test(u);
      const box = `width:calc(var(--u,1)*${size}px);height:calc(var(--u,1)*${size}px);border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;overflow:hidden;`;
      if (ok) return `<span style="${box}background:var(--wk-surface-2)"><img src="${esc(u)}" alt="" draggable="false" style="width:100%;height:100%;object-fit:cover;display:block"></span>`;
      return `<span style="${box}background:var(--wk-acc-soft);color:var(--wk-acc);font:600 calc(var(--u,1)*${Math.round(size * .42)}px)/1 var(--wk-serif)">${esc(Array.from(String((d && d.nickname) || "?"))[0] || "?")}</span>`;
    }
    function errText(e) {
      const c = e && e.code;
      return c === "IDN_PIN" ? t("errPin") : c === "IDN_PIN_LOCKED" ? t("errLocked") : c === "IDN_NET" ? t("errNet") : c === "IDN_MISSING" ? t("errMissing")
        : c === "IDN_STATUS" || c === "IDN_NOT_FOUND" ? t("errStatus") : c === "IDN_AUTH" ? t("errAuth") : c === "IDN_BUSY" ? t("busy") : t("errOther", (e && e.message) || "");
    }
    function css() {
      if (document.getElementById("wos-idn-css")) return;
      const s = document.createElement("style");
      s.id = "wos-idn-css";
      s.textContent = [
        ".wos-idn .wos-inst-sheet{background:var(--wk-bg1);width:100%;max-width:calc(var(--u)*560px);margin-inline:auto}",
        ".wos-idn .wos-inst-scrim{background:var(--wk-scrim)}",
        ".wos-idn-list{display:block;margin:0;padding:0;list-style:none;border-radius:calc(var(--u)*20px);background:var(--wk-surface-solid);box-shadow:var(--wk-edge),var(--wk-shadow);overflow:hidden}",
        ".wos-idn-list li+li{box-shadow:inset 0 1px 0 var(--wk-line)}",
        ".wos-idn-row{width:100%;display:flex;align-items:center;gap:calc(var(--u)*12px);padding:calc(var(--u)*12px) calc(var(--u)*16px);border:0;border-radius:0;font:inherit;color:inherit;text-align:left;cursor:pointer;background:transparent;box-shadow:none;transition:background .16s}",
        ".wos-idn-row:active{background:var(--wk-surface-2)}",
        ".wos-idn-row.cur{cursor:default}",
        ".wos-idn-row.focus{box-shadow:inset 3px 0 0 var(--wk-acc)}",
        ".wos-idn-row[aria-disabled=true]{opacity:.55}",
        ".wos-idn-av{flex:none;display:flex}",
        ".wos-idn-tx{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}",
        ".wos-idn-tx b{font-size:calc(var(--u)*16px);font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
        ".wos-idn-tx small{font-size:calc(var(--u)*13px);color:var(--wk-ink-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
        ".wos-idn-tag{flex:none;display:inline-flex;align-items:center;gap:4px;height:calc(var(--u)*24px);padding:0 calc(var(--u)*10px);border-radius:0;font-size:calc(var(--u)*13px);font-weight:500;color:var(--wk-acc);background:none}",
        ".wos-idn-tag.dim{color:var(--wk-ink-3);background:none}",
        ".wos-idn-tag svg{width:calc(var(--u)*12px);height:calc(var(--u)*12px)}",
        ".wos-idn-on{display:flex;align-items:center;gap:calc(var(--u)*12px);margin-top:calc(var(--u)*12px);padding:calc(var(--u)*12px) calc(var(--u)*16px);border-radius:calc(var(--u)*20px);background:var(--wk-surface-solid);box-shadow:var(--wk-edge),var(--wk-shadow)}",
        ".wos-idn-on span{flex:1;min-width:0}.wos-idn-on b{display:block;font-size:calc(var(--u)*15px);font-weight:500;line-height:1.4}.wos-idn-on small{display:block;font-size:calc(var(--u)*13px);line-height:1.4;color:var(--wk-ink-2)}",
        ".wos-idn-on button.wos-idn-read{display:block;margin-top:4px;width:auto;min-height:44px;height:auto;text-align:start;color:var(--wk-ink);background:transparent;text-decoration:underline}",
        ".wos-idn-on button{position:relative;flex:none;width:calc(var(--u)*52px);height:calc(var(--u)*32px);padding:0;border:0;border-radius:calc(var(--u)*16px);background:var(--wk-line-2);cursor:pointer;transition:background .2s}.wos-idn-on button::after{content:'';position:absolute;inset:-6px}",
        ".wos-idn-on button i{position:absolute;left:calc(var(--u)*3px);top:calc(var(--u)*3px);width:calc(var(--u)*26px);height:calc(var(--u)*26px);border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.2);transition:transform .2s}",
        ".wos-idn-on button[aria-checked=true]{background:var(--wk-acc-fill)}.wos-idn-on button[aria-checked=true] i{transform:translateX(calc(var(--u)*20px))}.wos-idn-on button:focus-visible{outline:2px solid var(--wk-acc);outline-offset:2px}",
        ".wos-idn-acts{display:grid;grid-template-columns:1fr 1fr;gap:calc(var(--u)*8px);margin-top:calc(var(--u)*16px)}",
        ".wos-idn-acts button{height:calc(var(--u)*48px);border:0;border-radius:max(calc(var(--u)*16px),var(--wk-btn-r,0px));font:inherit;font-size:calc(var(--u)*15px);font-weight:600;color:var(--wk-ink);cursor:pointer;background:var(--wk-surface-solid);box-shadow:inset 0 0 0 1px var(--wk-line-2);display:flex;align-items:center;justify-content:center;gap:6px}",
        ".wos-idn-acts button.p{color:var(--wk-btn-ink);background:var(--wk-btn);box-shadow:var(--wk-btn-shadow)}",
        ".wos-idn-acts button svg{width:calc(var(--u)*16px);height:calc(var(--u)*16px)}",
        ".wos-idn-note{margin:calc(var(--u)*12px) 0 0;padding:calc(var(--u)*11px) calc(var(--u)*14px);border-radius:calc(var(--u)*16px);font-size:calc(var(--u)*13px);line-height:1.5;color:var(--wk-ink-2);background:var(--wk-surface-2);box-shadow:none}",
        ".wos-idn-pin{margin-top:calc(var(--u)*12px);padding:calc(var(--u)*16px);border-radius:calc(var(--u)*20px);background:var(--wk-surface-solid);box-shadow:var(--wk-edge),var(--wk-shadow)}",
        ".wos-idn-pin b{display:block;font-size:calc(var(--u)*15px);font-weight:600;margin-bottom:calc(var(--u)*10px)}",
        ".wos-idn-pin input{width:100%;height:calc(var(--u)*48px);padding:0 calc(var(--u)*14px);border:0;border-radius:calc(var(--u)*14px);font:600 calc(var(--u)*22px)/1 ui-monospace,Menlo,monospace;letter-spacing:.4em;text-align:center;color:var(--wk-ink);background:var(--wk-surface-2);box-shadow:none;outline:0}",
        ".wos-idn-pin input:focus{box-shadow:inset 0 0 0 1.5px var(--wk-acc)}",
        ".wos-idn-pin p{min-height:1.4em;margin:calc(var(--u)*8px) 0 0;font-size:calc(var(--u)*12.5px);color:var(--wk-bad)}",
        ".wos-idn-pin .wos-idn-acts{margin-top:calc(var(--u)*8px)}",
        ".wos-idn-err{margin:calc(var(--u)*10px) 0 0;font-size:calc(var(--u)*13px);color:var(--wk-bad);min-height:1.2em}",
      ].join("\n");
      document.head.append(s);
    }
    const LOCK_I = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v9h-13z"/></svg>';
    const PLUS_I = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
    const GEAR_I = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8M14 4.5v5M8 14.5v5"/></svg>';
    let wrap = null, focusId = "", pinFor = "", busyNow = false;

    function openPage(hash) {
      const url = OS_BASE + "Identity.html" + (hash || "");
      close(true);
      try {
        if (topW() && topW().page === "Identity") { const w = topWin(); if (w) { w.location.hash = hash || ""; return; } }
      } catch { /* 用 nav */ }
      if (!nav(url)) { try { location.href = url; } catch { /* 略過 */ } }
    }
    function rowHTML(d, isCur) {
      const lock = !isCur && isLocked(d), paused = d.status === "suspended";
      const meta = ["@" + (d.handle || ""), typeLabel(d)].filter((x) => x && x !== "@").join(" · ");
      const tag = isCur ? `<span class="wos-idn-tag">${esc(t("inuse"))}</span>` : lock ? `<span class="wos-idn-tag dim">${LOCK_I}${esc(t("locked"))}</span>` : paused ? `<span class="wos-idn-tag dim">${esc(t("paused"))}</span>` : "";
      return `<li><button type="button" class="wos-idn-row${isCur ? " cur" : ""}${focusId === d.identity_id && !isCur ? " focus" : ""}" data-idn="${esc(d.identity_id)}"${isCur ? ' aria-current="true"' : ""}>` +
        `<span class="wos-idn-av">${avatar(d, 44)}</span><span class="wos-idn-tx"><b>${esc(d.nickname || "")}</b><small>${esc(meta)}</small></span>${tag}</button></li>`;
    }
    function bodyHTML(note) {
      const on = online(), a = cur(), L = on ? switchable() : [];
      let list = "";
      if (on && L.length) list = L.map((d) => rowHTML(d, !!(a && d.identity_id === a.identity_id))).join("");
      else {
        // 還沒登入（或身分清單還沒讀到）：只有主帳號
        const me = { nickname: sessNick() || t("me"), avatar: null };
        list = `<li><div class="wos-idn-row cur" aria-current="true"><span class="wos-idn-av">${avatar(me, 44)}</span><span class="wos-idn-tx"><b>${esc(me.nickname)}</b><small>${esc(t("mainAcct"))}</small></span><span class="wos-idn-tag">${esc(t("inuse"))}</span></div></li>`;
      }
      let pin = "";
      if (pinFor) {
        const d = (st() && st().list || []).find((x) => x.identity_id === pinFor);
        pin = `<form class="wos-idn-pin" data-pin="${esc(pinFor)}"><b>${esc(t("pinTitle", (d && d.nickname) || ""))}</b>` +
          `<input type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" autocomplete="off" aria-label="PIN"><p role="alert"></p>` +
          `<div class="wos-idn-acts"><button type="button" data-x="pincancel">${esc(t("cancel"))}</button><button type="submit" class="p">${esc(t("pinGo"))}</button></div></form>`;
      }
      const acts = on
        ? `<div class="wos-idn-acts"><button type="button" class="p" data-x="create">${PLUS_I}${esc(t("create"))}</button><button type="button" data-x="manage">${GEAR_I}${esc(t("manage"))}</button></div>`
        : `<p class="wos-idn-note">${esc(t("offline"))}</p>`;
      const live = !pinFor && presenceView ? onlineRow() : "";
      return `<ul class="wos-idn-list">${list}</ul>${pin}${live}<p class="wos-idn-err" role="status">${esc(note || "")}</p>${acts}`;
    }
    function render(note) {
      if (!wrap) return;
      const box = wrap.querySelector(".wos-idn-body");
      if (box) box.innerHTML = bodyHTML(note);
      if (pinFor) setTimeout(() => { try { wrap.querySelector(".wos-idn-pin input").focus(); } catch { /* 略過 */ } }, 60);
    }
    function say(msg) { const p = wrap && wrap.querySelector(pinFor ? ".wos-idn-pin p" : ".wos-idn-err"); if (p) p.textContent = msg || ""; else toast(msg); }
    function go(id, pin) {
      const Yi = Y();
      if (!Yi || !Yi.switchTo || busyNow) return;
      const d = (st() && st().list || []).find((x) => x.identity_id === id);
      if (!d) return;
      if (!pin && isLocked(d)) { pinFor = id; render(); return; }
      busyNow = true;
      say(t("busy"));
      Yi.switchTo(id, pin ? { pin } : {}).then(() => { /* yw-idn.js 會播轉場、整個 App 重新載入 */ }, (e) => {
        busyNow = false;
        if (e && e.code === "IDN_PIN" && !pinFor) { pinFor = id; render(); return; }   // 伺服器說要 PIN（清單裡沒標鎖）
        if (pinFor) { const inp = wrap && wrap.querySelector(".wos-idn-pin input"); if (inp) { inp.value = ""; inp.focus(); } }
        say(errText(e));
      });
    }
    // 聯絡範圍由目前存檔管理。舊版的 onlinePrev 只在存檔尚無紀錄時採用。
    // 每次開啟都有獨立的讀取結果。關掉不取消已送出的設定，
    // 重開時等上一筆寫入結束，再以本機後端回傳的狀態為準。
    let presenceView = null, saving = null;
    const currentView = view => view === presenceView && sameOwner(view);
    function sameOwner(view) {
      return !!view && view.account === desktopOwner() &&
        view.identity === cur()?.identity_id && Y()?.isCurrent?.() !== false;
    }
    function onlineRow() {
      const { mode, failed, paused, target } = presenceView;
      const detail = t(paused ? "stPaused" : mode === "none" ? (target === "all" ? "stOffAll" : "stOffS") :
        mode === "chatted" ? "stChatS" : "stOnS");
      if (mode) return `<div class="wos-idn-on"><span><b>${esc(t("stOn"))}</b><small>${esc(detail)}</small><button type="button" class="wos-idn-read" data-x="contact-scope" ${saving ? 'disabled' : ''}>${esc(t("stScope"))}</button></span><button type="button" role="switch" data-x="online" ${saving ? 'disabled aria-busy="true"' : paused ? 'disabled' : ''} aria-label="${esc(t("stOn"))}" aria-description="${esc(detail)}" aria-checked="${mode !== "none"}"><i></i></button></div>`;
      const msg = failed
        ? `<button type="button" class="wos-idn-read" data-x="retry-online">${esc(t("stRetry"))}</button>`
        : `<small role="status">${esc(t("stWait"))}</small>`;
      return `<div class="wos-idn-on"><span><b>${esc(t("stOn"))}</b>${msg}</span></div>`;
    }
    function contactSettings() {
      const settings = JSON.parse(localStorage.getItem("warmth.settings") || "{}");
      if (!settings || typeof settings !== "object" || Array.isArray(settings)) throw Error();
      return settings;
    }
    function resumeMode(previous, settings) {
      // A profile may predate the saved database preference. Never infer
      // a wider scope from an unrecognized legacy value. A new profile
      // stays invisible until the user explicitly toggles the shown scope.
      if (previous) return previous;
      const value = settings.onlinePrev;
      return value == null || value === "all" ? "all" : "chatted";
    }
    async function presence(view, next) {
      const r = await window.fetch("/api/proactive?view=presence", next ? {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({mode:next, before:view.mode, previous:view.previous})
      } : {});
      if (r.status === 409) throw Object.assign(Error(),{changed:true});
      const d = r.ok ? await r.json() : null;
      if (!["none","chatted","all"].includes(d?.mode) || (next && d.mode !== next) ||
          ![null,"all","chatted"].includes(d.previous) || typeof d.paused !== "boolean" || !sameOwner(view)) throw Error();
      let target = "none";
      if (d.mode === "none" && !d.paused) {
        target = d.previous || "chatted";
        try { target = resumeMode(d.previous,contactSettings()); }
        catch { /* Never widen access using an unreadable preference. */ }
      }
      return {mode:d.mode, previous:d.previous, paused:d.paused, target};
    }
    async function readPresence(view) {
      if (!currentView(view) || view.loading) return;
      view.loading = true;
      if (view.failed) { view.failed = false; render(); }
      if (saving) await saving.catch(() => {});
      if (!currentView(view)) return;
      try { Object.assign(view,await presence(view)); }
      catch { view.failed = true; }
      view.loading = false;
      if (currentView(view) && !pinFor) render();
    }
    async function flip() {
      const view = presenceView;
      if (saving || !currentView(view) || !view.mode || view.paused || pinFor) return;
      const b = wrap.querySelector('[data-x="online"]');
      if (!b || b.disabled) return;
      b.disabled = true;
      b.setAttribute("aria-busy","true");
      let note = "";
      try {
        // A damaged legacy preference cannot prevent turning contact off.
        if (view.mode === "none" && resumeMode(view.previous,contactSettings()) !== view.target)
          throw Object.assign(Error(),{changed:true});
        const next = view.target;
        saving = presence(view,next);
        Object.assign(view,await saving);
        if (next === "none" && sameOwner(view)) {
          // The database already owns this choice. Update only the
          // backwards-compatible cache and preserve concurrent edits.
          try {
            localStorage.setItem("warmth.settings", JSON.stringify({ ...contactSettings(), onlinePrev:view.previous }));
          } catch { /* The saved profile still has the restore scope. */ }
        }
      } catch (error) {
        note = t(error?.changed ? "stChanged" : "stBad");
        if (error?.changed && currentView(view)) {
          try { Object.assign(view,await presence(view)); }
          catch { view.mode = null; view.failed = true; }
        }
      } finally { saving = null; }
      if (currentView(view) && !pinFor) {
        render(note);
        wrap.querySelector('[data-x="online"]')?.focus({ preventScroll: true });
      }
      if (!sameOwner(view)) return;
      for (const f of document.querySelectorAll("iframe")) if (/\/Settings\.dc\.html/.test(f.src)) try { f.contentWindow.document.dispatchEvent(new f.contentWindow.Event("wos:uncovered")); } catch { /* 下次打開會重讀 */ }
    }
    function onClick(e) {
      const x = e.target.closest("[data-x]");
      if (x) {
        const k = x.getAttribute("data-x");
        if (k === "close") close();
        else if (k === "create") openPage("#create");
        else if (k === "manage") openPage("#manage");
        else if (k === "pincancel") { pinFor = ""; render(); }
        else if (k === "online") flip();
        else if (k === "retry-online") readPresence(presenceView);
        else if (k === "contact-scope" && !saving && currentView(presenceView)) {
          close(true);
          if (topW()?.page !== "Proactive") nav(OS_BASE + "Proactive.html");
        }
        return;
      }
      const r = e.target.closest("button[data-idn]");
      if (!r || r.classList.contains("cur")) return;
      pinFor = "";
      go(r.getAttribute("data-idn"));
    }
    function onSubmit(e) {
      const f = e.target.closest("form[data-pin]");
      if (!f) return;
      e.preventDefault();
      const v = (f.querySelector("input").value || "").trim();
      if (!/^\d{4,8}$/.test(v)) { say(t("errPinFmt")); return; }
      go(f.getAttribute("data-pin"), v);
    }
    function close(now) {
      const el = wrap;
      wrap = null; presenceView = null; pinFor = ""; focusId = "";
      if (!el) return;
      dismissSheet(el, now);
    }
    /** 打開快速切換。opt.focus＝要標出來的身分（例如點了別的身分的通知）；opt.pin＝直接問這個身分的 PIN */
    function sheet(opt) {
      opt = opt || {};
      css();
      close(true);
      focusId = String(opt.focus || opt.pin || "");
      pinFor = opt.pin ? String(opt.pin) : "";
      const el = document.createElement("div");
      el.className = "wos-inst-wrap wos-idn";
      el.innerHTML = `<button type="button" class="wos-inst-scrim" data-x="close" aria-label="${esc(t("close"))}"></button>` +
        `<section class="wos-inst-sheet" role="dialog" aria-modal="true" aria-labelledby="wos-idn-h"><i class="wos-inst-grab" aria-hidden="true"></i>` +
        `<header><div><h2 id="wos-idn-h">${esc(t("title"))}</h2><p>${esc(t("sub"))}</p></div>` +
        `<button type="button" class="wos-inst-x" data-x="close" aria-label="${esc(t("close"))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>` +
        `<div class="wos-idn-body"></div></section>`;
      el.addEventListener("click", onClick);
      el.addEventListener("submit", onSubmit);
      el.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
      (layer && visible ? layer : document.body).append(el);
      if (!(layer && visible)) el.style.cssText = "position:fixed;inset:0;width:auto;height:auto;z-index:2147483000";
      wrap = el;
      presenceView = { account: desktopOwner(), identity: cur()?.identity_id };
      render();
      revealSheet(el, () => wrap === el && !pinFor);
      readPresence(presenceView);
      // 底板開著時順便跟伺服器對一次清單（別的裝置剛建立或刪掉的身分）
      if (online() && Y().refresh && (!st() || Date.now() - (+st().at || 0) > 30000)) {
        Y().refresh().then(() => { if (wrap === el) render(); }, (e) => { if (wrap === el && !st()) render(e && e.code === "IDN_MISSING" ? t("errMissing") : ""); });
      }
      return true;
    }
    /** 雙擊自己的頭像：切回上一個身分（還能切換才切） */
    function prev() {
      const s = st(), a = cur(), id = s && s.previous_identity;
      const d = id && (s.list || []).find((x) => x.identity_id === id);
      if (!online() || !d || !LIVE[d.status] || (a && a.identity_id === id)) { toast(t("noPrev")); return false; }
      if (isLocked(d)) return sheet({ pin: id });
      Y().switchTo(id).catch((e) => { if (e && e.code === "IDN_PIN") sheet({ pin: id }); else toast(errText(e)); });
      return true;
    }
    /** 切到某個身分（畫面裡點了某個身分）：有 PIN 就打開底板問 */
    function switchId(id) {
      const s = st(), a = cur();
      const d = id && s && (s.list || []).find((x) => x.identity_id === id);
      if (!d || (a && a.identity_id === id)) return false;
      if (!LIVE[d.status]) { toast(t("errStatus")); return false; }
      if (isLocked(d)) return sheet({ pin: id });
      Y().switchTo(id).catch((e) => { if (e && e.code === "IDN_PIN") sheet({ pin: id }); else toast(errText(e)); });
      return true;
    }

    // 新身分第一次打開：把身分資料帶進「關於你」（AI 怎麼稱呼你、你的設定）。只填空著的欄位，不蓋掉自己改過的；
    // 之後在身分中心改了暱稱，而「TA 們怎麼叫你」還是當初帶進去的那個，就跟著換（自己改過就不動）。主身分不動。
    const SEED_KEY = "warmth.idn.seed";   // yw-idn.js 會把這個鍵放進每個身分自己的空間
    function pick(o, keys) { for (const k of keys) { const v = o && o[k]; if (typeof v === "string" && v.trim()) return v.trim(); if (Array.isArray(v) && v.length) return v.filter((x) => typeof x === "string" && x.trim()).join("、"); } return ""; }
    async function seed() {
      const Yi = Y();
      if (!Yi || !Yi.scope) return;
      const a = cur();
      if (!a || !a.nickname) return;
      let mark = null;
      try { mark = JSON.parse(localStorage.getItem(SEED_KEY) || "null"); } catch { mark = null; }
      if (mark && mark.id === a.identity_id && mark.nick === a.nickname) return;   // 已經帶過、暱稱也沒改
      let user = null;
      try { const r = await window.fetch("/api/home/summary?view=identity", { cache: "no-store" }); if (r.ok) user = ((await r.json()) || {}).user || null; } catch { user = null; }
      if (!user) return;
      const p = (a.profile && typeof a.profile === "object") ? a.profile : {}, set = (a.settings && typeof a.settings === "object") ? a.settings : {};
      const call = pick(set, ["ai_call", "aiCall", "call_me", "callMe", "ai_name", "nickname_for_ai"]) || a.nickname;
      const patch = {};
      if (!mark) {
        if (!String(user.name || "").trim()) patch.name = a.nickname;
        if (!String(user.nickname || "").trim()) patch.nickname = call;
        const pron = pick(p, ["pronouns", "pronoun"]);
        if (pron && !String(user.gender || "").trim()) patch.gender = pron;
        const bd = pick(p, ["birthday", "fictional_birthday", "birth"]);
        if (/^\d{4}-\d{2}-\d{2}$/.test(bd) && !String(user.birthday || "").trim()) patch.birthday = bd;
        const pers = [pick(p, ["personality", "character"]), pick(p, ["mbti"])].filter(Boolean).join("；");
        if (pers && !String(user.personality || "").trim()) patch.personality = pers.slice(0, 200);
        const job = pick(p, ["occupation", "job"]);
        if (job && !String(user.occupation || "").trim()) patch.occupation = job.slice(0, 60);
        if (!String(user.about || "").trim()) {
          const parts = [
            a.bio ? String(a.bio).trim() : "",
            pick(p, ["speaking", "speech", "speaking_style", "speakingStyle", "speech_style"]) && "說話方式：" + pick(p, ["speaking", "speech", "speaking_style", "speakingStyle", "speech_style"]),
            bd && !/^\d{4}-\d{2}-\d{2}$/.test(bd) && "人設生日：" + bd,
            pick(p, ["worldview", "world"]) && "世界觀：" + pick(p, ["worldview", "world"]),
            pick(p, ["background", "backstory"]) && "背景：" + pick(p, ["background", "backstory"]),
            pick(p, ["interests", "hobbies", "likes"]) && "興趣：" + pick(p, ["interests", "hobbies", "likes"]),
            pick(p, ["appearance", "looks"]) && "外觀：" + pick(p, ["appearance", "looks"]),
            pick(p, ["motto"]) && "座右銘：" + pick(p, ["motto"]),
            pick(p, ["tags"]) && "標籤：" + pick(p, ["tags"]),
          ].filter(Boolean);
          if (parts.length) patch.about = parts.join("\n").slice(0, 400);
        }
      } else if (mark.id === a.identity_id && mark.call && user.nickname === mark.call && call !== mark.call) {
        patch.nickname = call;
        if (mark.name && user.name === mark.name) patch.name = a.nickname;
      }
      if (Object.keys(patch).length) {
        try {
          const r = await window.fetch("/api/user", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
          if (!r.ok) return;
        } catch { return; }
      }
      try { localStorage.setItem(SEED_KEY, JSON.stringify({ id: a.identity_id, nick: a.nickname, call: patch.nickname || (mark && mark.call) || user.nickname || "", name: patch.name || (mark && mark.name) || user.name || "", at: Date.now() })); } catch { /* 下次再試 */ }
    }
    /** 開機：登入了就跟伺服器對一次身分清單（第一次用會自動建立主身分；目前身分在別處被刪了會重新載入）。後端還沒部署（IDN_MISSING）就安靜跳過 */
    let booted1 = false;
    function boot() {
      if (booted1) return;
      booted1 = true;
      const Yi = Y();
      if (!Yi) return;
      const after = () => { seed().catch(() => { /* 下次再試 */ }); };
      if (!online() || !Yi.refresh) { after(); return; }
      try {
        Yi.refresh().then(after, (e) => {
          const c = e && e.code;
          if (c !== "IDN_MISSING" && c !== "IDN_NET" && c !== "IDN_AUTH") { try { console.info("[idn] 身分清單沒有更新：", c || "", (e && e.message) || ""); } catch { /* 略過 */ } }
          after();
        });
      } catch { /* 開機不受影響 */ }
    }
    return { sheet, prev, switchId, boot, close };
  })();

  // Keep these two entry points callable before loading their views. The
  // existing SW pins the JS/CSS pairs for a first open while offline.
  function chatPanel(name, title) {
    let script, style, view, drawing, serial=0, retryAt=0;
    const supported=()=>window.YWIdn?.isCurrent?.()!==false && !window.YWPhoneAgent?.locked;
    function part(isStyle) {
      return new Promise((resolve,reject)=>{
        const el=document.createElement(isStyle?"link":"script");
        if (isStyle) { el.rel="stylesheet"; el.href=OS_BASE+name+".css"; }
        else el.src=OS_BASE+name+"-ui.js";
        const timeout=setTimeout(()=>finish(false),12000);
        function finish(ok) {
          clearTimeout(timeout);
          el.onload=el.onerror=null;
          const ui=el.warmthPanel;
          delete el.warmthPanel;
          if (ok && (isStyle||ui?.open)) resolve(ui);
          else { el.remove(); reject(new Error(title+"載入失敗")); }
        }
        el.onload=()=>finish(true);
        el.onerror=()=>finish(false);
        document.head.append(el);
      });
    }
    function load() {
      if (!script) script=part(false).catch(error=>{script=null;throw error;});
      if (!style) style=part(true).catch(error=>{style=null;throw error;});
      return Promise.all([script,style]).then(([ui])=>view=ui);
    }
    function close() {
      serial++;
      view?.close();
    }
    async function open(target) {
      const n=++serial, db=window.YWVecMemApp?.db, raw=db?.raw;
      const current=()=>n===serial && supported() && db===window.YWVecMemApp?.db && raw===db?.raw;
      if (!supported()) return false;
      const hint=!view && setTimeout(()=>{if(current())toast("正在開啟"+title+"…");},350);
      try {
        const ui=view||await load();
        if (!current()) return false;
        clearTimeout(hint);
        await ui.open(target);
        return current();
      } catch {
        if (current()) toast(title+"暫時無法開啟，請再點一次重試。");
        return false;
      } finally { clearTimeout(hint); }
    }
    function paint(state,rows) {
      if (view) return view.paint(state,rows);
      if (!state.visible || drawing || Date.now()<retryAt) return;
      // Keep no snapshot in a pending import. If the room changed or the
      // panel was hidden, let the HUD render only its current state.
      drawing=load().then(()=>window.WarmthChatHUD?.repaint?.()).catch(()=>{
        retryAt=Date.now()+30000;
        if (window.WarmthChatHUD?.status()?.visible) toast(title+"暫時無法載入，可從設定重試。");
      }).finally(()=>{drawing=null;});
    }
    window.addEventListener("pagehide",close);
    document.addEventListener("yowen:logout",close);
    window.addEventListener("yw-phone-change",()=>{ if (!supported()) close(); });
    return Object.freeze(name==="chat-hud"?{open,close,paint}:{open,close});
  }
  if (window===window.top) {
    window.WarmthToolbox ||= chatPanel("chat-tools","擴充工具");
    window.WarmthChatHUDView ||= chatPanel("chat-hud","對話浮窗");
  }
  let requestUpdate;
  window.WarmthOS = Object.freeze({
    checkUpdate:()=>requestUpdate?.(),
    version: "1.1.0",
    rev: 2,   // 外殼的世代：os/bridge.js 看到比這個舊的外殼，會整頁重新整理一次（留著的舊分頁自己換新版）
    music,
    readyForUpdate,
    fetch: (input, init) => window.fetch(input, init),
    subscribe,
    nav,
    back,
    home,
    bindBackEdge,
    /** 手機寬度（<640）打開多工切換器（和長按 Home 條相同）；寬螢幕回傳 false */
    switcher: () => openSwitcher("api"),
    /** 工作區清單（和布局對話框、手機多工切換器同一份）：[{ name, saved, apps, ready, missing, wide }] */
    workspaces: () => { try { return workspaceList(); } catch { return []; } },
    /** 打開一個工作區（寬螢幕照布局排好，手機只開主視窗、其他放背景）：Promise<{ ok, text }> */
    openWorkspace: (name) => openWorkspace(name).catch(() => ({ ok: false, text: "工作區沒有打開，請再試一次" })),
    openApp,
    show,
    hide,
    classic,
    leaveLegacy,
    legacyHome,
    get legacy() { return html.classList.contains("wos-legacy"); },
    get visible() { return visible; },
    get current() { return topW()?.page || homeName(); },
    // Includes a visible split pane, never a parked tab or a preview.
    studioVisible(frame) {
      if(!visible || document.hidden || screenLock.locked) return false;
      const w=windowForFrame(frame);
      return !!w && wins.includes(w) && w.page==="Studio" && w.ready && !w.cov &&
        !w.el.inert && w.el.matches(".top:not(.hid,.pre,.warm),.wos-tiled:not(.hid,.pre,.warm)");
    },
    get chatPreviewsOpen() {
      return !!visible && wins.some(w=>w.page==="Main" && w.ready && !w.unloaded && !w.cov &&
        !w.el.inert && w.el.matches(".top:not(.hid,.pre,.warm),.wos-tiled:not(.hid,.pre,.warm)"));
    },
    get locale() { return shellLanguages[shellLanguageIndex()]; },
    get homePage() { return homeName(); },
    /** 畫面的中文名字（Main → 聊天）；不認得就回原本的代號（錯誤回報、內測說明用） */
    pageFile,
    pageName: (p) => nameOf(p, String(p || "")),
    // Only an actual app window may enter a user-initiated local sample.
    // Never put a custom label, frame title or URL in the results.
    diagnosticApp(frame) {
      const w = wins.find(x=>x.frame===frame) || [...warm].find(x=>x.frame===frame);
      if (!w || w.frame!==frame || w.unloaded) return null;
      return Object.prototype.hasOwnProperty.call(NAMES,w.page) ? NAMES[w.page] : '其他應用';
    },
    // 主畫面的 App 清單（A 表：[{page, file, name, keys}]）：決定哪些 App 可以放進虛擬桌面、工作區、啟動還原（os/home-library.js 交過來）
    setAppCatalog: (list) => setAppCatalog(list),
    // Use the launcher's visible catalog, including local renames. Neither
    // the search query nor a stored URL can choose a navigation target.
    searchableApps() {
      const apps=Array.from(appCatalog,([page,it])=>({page,name:nameOf(page,it.name||page),keys:[it.name,it.keys,page].join(' ')}));
      return apps.concat(Array.from(searchLinks().values(),entry=>entry.item));
    },
    launchListed(page) {
      if (window.YWIdn?.isCurrent?.()===false || window.ywLock?.writable?.()===false) return false;
      const href=appCatalog.has(page)?pageFile(page):searchLinks().get(page)?.href;
      if(!href)return false;
      nav(href,{});
      return true;
    },
    widgetContext() {
      const rec=deskState();
      if(!deskOwner || window.YWIdn?.isCurrent?.()===false)return null;
      return {owner:deskOwner,active:activeDesk,desks:rec.desks.map(({id,name})=>({id,name}))};
    },
    /** 這一頁（Main、Notes…）能不能放進虛擬桌面、工作區、啟動還原：主畫面 A 表裡的、不是遊戲或 3D 頁 */
    canPlaceOnDesktop: (page) => deskable(String(page || "")),
    // 主畫面改名後同步：只收字串、最多 20 字；已開的視窗標題、拖曳列、無障礙名稱立即更新
    setAppNames: (map, defaults) => {
      replaceNames(CUSTOM_NAMES, map);
      if (defaults !== undefined) replaceNames(LOCAL_NAMES, defaults);
      // A parked iframe may return without mounting again.
      for (const w of recentWindows()) {
        if (w.page === "Home" || !w.frame) continue;
        const t = nameOf(w.page);
        if (w.frame.title !== t) { w.frame.title = t; (w.relabelers || []).forEach((f) => f()); labelWindow(w); }
      }
    },
    /** 開場主題：abyss｜vapor｜christmas｜valentine｜gothic｜amethyst（auto＝依節日，這裡回傳實際套用的）與名字；設定值另見 themeSetting */
    get dreamTheme() { return dreamTheme(); },
    get dreamName() { return DREAMS[dreamTheme()]; },
    get themeSetting() { return introSettings().theme || "abyss"; },
    get introSetting() { return introSettings().intro || "short"; },
    /** 換開場主題（"auto"｜"abyss"｜"vapor"｜"christmas"｜"valentine"｜"gothic"｜"amethyst"）：手機桌布與圖示跟著換，平板的背景重新載入 */
    setTheme(th) {
      if (!["auto", "abyss", "vapor", "christmas", "valentine", "gothic", "amethyst"].includes(th)) return;
      try { const st = introSettings(); st.theme = th; st.v = 2; localStorage.setItem(INTRO_KEY, JSON.stringify(st)); } catch { return; }
      applySkin();
      rootSkin();
      html.style.setProperty("--wos-boot-bg", DREAM_NIGHT[dreamTheme()]);
      shownTheme = dreamTheme();
      resetWallLoss();
      const had = !!dream;
      syncDream();
      if (had) reloadDream();
    },
    /** 手機跟著開場主題（桌布、圖示、時間與文字、通知）：true／false */
    get dreamUI() { return dreamOn(); },
    setDreamUI(on) {
      try { localStorage.setItem("warmth.dream.ui", on ? "on" : "off"); } catch { /* 略過 */ }
      rootSkin();
      if (on) applySkin();
      // 其他畫面靠 storage 事件更新；主畫面另外重畫一次
      try { wins.forEach((w) => { const W2 = w.frame.contentWindow; if (W2 && W2.WOS && W2.WOS.refresh) W2.WOS.refresh(); }); } catch { /* 略過 */ }
    },
    /** 手機的動態桌布：開場的場景留在主畫面後面繼續動、點桌布空白處有反應（桌布要是開場主題的那張；省電模式時不動） */
    get liveWall() { return liveOn(); },
    get liveWallActive() { return html.classList.contains("wos-livewall"); },
    /** 主畫面載好了沒（公告等它好了才跳） */
    get homeReady() { return !!(wins[0] && wins[0].ready); },
    get startupStatus() { return startupStatus(); },
    get automaticLaunch() { return autoTransition(); },
    get needsLaunchRect() { return topW()===wins[0] && (autoTransition() || transMode()==="classic") && !reduced() && !lightMotion(); },
    setLiveWall(on) {
      resetWallLoss();
      try { localStorage.setItem(LIVE_KEY, on ? "on" : "off"); } catch { /* 略過 */ }
      if (!booted) return;
      dreamGo = !!on;   // 自己打開的：馬上載，不用等停手
      try { syncDream(); } finally { dreamGo = false; }
    },
    /** 主畫面桌布空白處的觸控（type：down｜move｜up｜cancel；x、y 是整個畫面的座標）轉給後面的場景；有轉過去回傳 true */
    wallTouch(type, x, y, id) {
      if (!dream || !dreamFrame || dreamFront || !html.classList.contains("wos-livewall") || dream.classList.contains("covered")) return false;
      try {
        const W2 = dreamFrame.contentWindow, r = dreamFrame.getBoundingClientRect();
        return !!(W2 && typeof W2.__wosPoke === "function" && W2.__wosPoke(type, x - r.left, y - r.top, id));
      } catch { return false; }
    },
    /** 開場長度："full"｜"short"｜"off" */
    setIntro(mode) {
      if (!["full", "short", "off"].includes(mode)) return;
      try { const st = introSettings(); st.intro = mode; st.v = 2; localStorage.setItem(INTRO_KEY, JSON.stringify(st)); localStorage.removeItem(INTRO_AUTO); localStorage.removeItem(INTRO_MISS); localStorage.setItem(INTRO_PICK, "1"); } catch { /* 略過 */ }
    },
    /** 舊版的「換主畫面」：現在主畫面一律是手機，給主題名稱就換開場主題 */
    setHome(name) {
      const th = { Abyss: "abyss", Vapor: "vapor", Christmas: "christmas", Valentine: "valentine", Gothic: "gothic", Amethyst: "amethyst", Auto: "auto" }[name];
      if (th) this.setTheme(th);
    },
    /** 開場層回報狀態：gate、intro、welcome、passage…；arrive＝穿越結束要露出手機；night＝這個主題的夜色；
        live＝場景真的畫出來了（手機的動態桌布這時才把主畫面變透明）；lost＝WebGL 被收回（先回靜態桌布，重新載入） */
    dream(state, night, win) {
      if ((state === "live" || state === "lost") && win && (!dreamFrame || dreamFrame.contentWindow !== win)) return;   // 已經換掉的舊場景
      if (night && /^#[0-9a-f]{3,8}$/i.test(night)) html.style.setProperty("--wos-boot-bg", night);
      if (dreamFront) openingAlive();
      if (state === "live") { dreamLive = true; paintLive(); return; }
      if (state === "lost") {
        dreamLive = false; paintLive();
        if (dream && !dreamFront) {
          const now = performance.now();
          wallUnavailable = now - lastWallLoss < 60000;
          lastWallLoss = now;
          // Discard the failed frame now. Only a visible, idle desktop may
          // recreate it, never a stale timer from a previous theme.
          dropDream();
          if (!wallUnavailable) { poke(); armDream(); }
        }
        return;
      }
      if (state === "arrive" || state === "desktop") reveal();
      else if (dreamFront) html.classList.add("wos-dreaming");
    },
    get depth() { return Math.max(0, wins.length - 1); },
    mode: readMode,
    /** 畫面畫好了（bridge 呼叫；win＝畫面自己的 window） */
    screenReady(page, title, win) {
      try { if (dreamFrame && win && dreamFrame.contentWindow === win) { if (dreamFront) { uncover(); openingAlive(); } return; } } catch { /* 略過 */ }
      const w = win ? windowForFrame(win) : topW();
      if (!w) return;
      clearTimeout(w.loadT);
      ready(w,!!win);
    },
    /** 畫面裡疊開了一層、那一層自己沒有返回鍵（bridge 呼叫）：左上角補「‹ 這個畫面」，按了收起那一層 */
    subCrumb(win, on, childOpen = on) {
      const w = windowForFrame(win);
      if (!w || (w.sub === !!on && w.childOpen === !!childOpen)) return;
      // 保留原頁的判定。子頁還在載入或已有返回鍵時，都不能讓原頁的按鈕蓋住它。
      w.childOpen = !!childOpen;
      w.sub = !!on;
      relabel();
    },
    /** 畫面自己換頁（沒經過外殼的少數情況）：先淡出，等新頁回報 */
    navStart(win) {
      const w = windowForFrame(win);
      if (!w) return;
      resetCrumb(w);
      w.loadStarted = performance.now();
      w.ready = false;
      w.el.classList.remove("ready");
    },
    /** 鎖屏：on（有沒有開）、locked、load()（設定頁剛打開時載進來）、now()（現在鎖上） */
    screenLock,
    toast(msg) { try { topWin()?.WOS?.toast(msg); } catch { /* 略過 */ } },
    /** 「加入主畫面」說明（設定裡的按鈕呼叫）；installed＝現在是不是從主畫面打開的 */
    installGuide() { installGuide(); },
    get installed() { return installEnv().standalone; },
    /** 多重身分：快速切換底板（opt.focus＝標出某個身分、opt.pin＝直接問某個身分的 PIN）、切回上一個身分、切到某個身分 */
    identitySheet(opt) { return IDN.sheet(opt); },
    identityPrev() { return IDN.prev(); },
    switchIdentity(id) { return IDN.switchId(id); },
  });

  // ---------- 網站更新了、這一頁還是舊的：換成新版 ----------
  // iPhone 會把分頁留在記憶體，或從快取「還原」分頁，網站更新後還在跑舊版（例如還看到已經拿掉的畫面）。
  // 打開時問伺服器這一頁的更新時間，比手上這一頁新就重新整理一次（每個新版本最多一次，不會一直重整）；
  // 離開超過 10 分鐘再回來也問一次，有新版就在上方提示「點一下換新版」，不自動重整，免得打到一半的字不見。
  (() => {
    const KEY = "warmth.reloadFor";
    const mine = new Date(document.lastModified).getTime();
    if (!Number.isFinite(mine) || !/^https?:$/.test(location.protocol)) return;
    let hiddenAt = 0, bar = null, pending = null, left = false, closed = false;
    let touched = false, deferred = false, armed = false, scheduled = null;
    const interaction = ["pointerdown", "keydown", "input", "touchstart", "compositionstart"];
    function stopListening() {
      for (const event of interaction) document.removeEventListener(event, markInteraction, true);
    }
    function markInteraction() {
      touched = true;
      stopListening();
    }
    for (const event of interaction)
      document.addEventListener(event, markInteraction, { capture: true, passive: true });
    function available() {
      return !left && !closed && !document.hidden && navigator.onLine !== false;
    }
    // A new document can be loading for several seconds before pagehide.
    // Never prompt or block departure. Only listen during an update check.
    function watchDeparture() {
      window.addEventListener("beforeunload", pause);
    }
    function stopDeparture() {
      window.removeEventListener("beforeunload", pause);
    }
    function stopCheck() {
      const request = pending;
      pending = null;
      request?.abort();
    }
    let baseline="", hourly=null;
    const busyNow=()=>/^#\/call\//.test(location.hash) || document.documentElement.classList.contains("wos-oncall");
    async function newest(signal) {
      try {
        const r=await window.fetch(location.pathname,{method:"HEAD",cache:"no-store",mode:"same-origin",
          redirect:"error",credentials:"same-origin",signal});
        if (!r.ok) return;
        const stamp=r.headers.get("last-modified") || "";
        return {time:Date.parse(stamp) || 0, tag:r.headers.get("etag") || ""};
      } catch { /* Offline or aborted. Never replace a working local copy. */ }
    }
    // The response can arrive well after opening another OS app or
    // typing in a child frame. Only replace a freshly opened idle Home.
    function untouchedHome() {
      return !touched && !navigator.userActivation?.hasBeenActive && window.__yuwenLocal?.ok &&
        window.WarmthOS?.homeReady && window.WarmthOS.visible && window.WarmthOS.depth === 0 &&
        !document.querySelector('dialog[open],input:focus,textarea:focus,[contenteditable]:focus');
    }
    // An idle startup with a freshly initialized database may still be
    // writing its first snapshot. Timeout or input downgrades to a prompt.
    async function automatic(job,time) {
      const local=window.__yuwenLocal;
      const active=()=>pending===job && !job.signal.aborted && available() && !busyNow() &&
        local===window.__yuwenLocal && untouchedHome();
      let timer;
      try {
        if (!time || !active() || sessionStorage.getItem(KEY)===String(time) || !readyForUpdate()) return false;
        const deadline=new Promise(resolve=>{ timer=setTimeout(()=>resolve(null),8000); });
        const confirmed=await Promise.race([local.prepareUpdate(active),deadline]);
        if (!confirmed) return false;
        return ()=>{
          try {
            if (!active() || !readyForUpdate() || !confirmed()) return false;
            sessionStorage.setItem(KEY,String(time));
            return true;
          } catch { return false; }
        };
      } catch { return false; }
      finally { clearTimeout(timer); }
    }
    function updateText() {
      const lang=window.WarmthI18n?.lang?.() || document.documentElement.lang;
      return ({
        'zh-Hans':['余温已更新','刷新','暂不','正在保存…','请先完成通话或当前任务','请联网后再试','未能确认保存，请保留此页','重试','更新已暂停'],
        en:['Update available','Reload','Later','Saving…','Finish your call or task first','Reconnect to update','Save unconfirmed. Keep this page open.','Retry','Update paused'],
        ja:['更新があります','再読込','あとで','保存中…','通話や作業を終えてください','接続後に再試行してください','保存未確認です。この画面を残してください','再試行','更新を一時停止しました'],
        ko:['업데이트가 있습니다','새로고침','나중에','저장 중…','통화나 작업을 먼저 마쳐 주세요','연결 후 다시 시도해 주세요','저장을 확인할 수 없어요. 이 창을 열어 두세요.','다시 시도','업데이트 일시 중지']
      })[lang] || ['餘溫更新了','重新整理','稍後再說','儲存中…','請先結束通話或完成手上的工作','請連線後再試','尚未確認存檔，請保留此頁','重試','更新已暫停'];
    }
    function showBar() {
      if (bar || document.getElementById("yw-upd")) return;
      clearInterval(hourly);
      hourly=null;
      var css = document.createElement("style");
      css.textContent = "#yw-upd{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 40px);z-index:10060;display:flex;align-items:center;gap:10px;width:max-content;max-width:calc(100vw - 32px);white-space:nowrap;min-height:54px;padding:0 5px 0 18px;border-radius:27px;" +
        "font:600 14px/1.2 -apple-system,BlinkMacSystemFont,\"PingFang TC\",\"Noto Sans TC\",sans-serif;color:#EAF1FF;background:rgba(18,26,52,.82);-webkit-backdrop-filter:blur(22px) saturate(130%);backdrop-filter:blur(22px) saturate(130%);" +
        "box-shadow:inset 0 0 0 1px rgba(190,215,255,.18),inset 0 1px 0 rgba(255,255,255,.08),0 18px 40px -18px rgba(0,0,0,.8);transform:translate(-50%,8px);opacity:0;transition:transform .42s cubic-bezier(.22,1,.36,1),opacity .3s}" +
        "#yw-upd.on{transform:translate(-50%,0);opacity:1}#yw-upd button{min-height:44px;padding:0 16px;border:0;border-radius:22px;font:inherit;cursor:pointer}" +
        "#yw-upd span{white-space:normal;overflow-wrap:anywhere;line-height:1.35}#yw-upd button{flex:none}#yw-upd .go:disabled{opacity:.6}#yw-upd .go{color:#07102B;background:#8FB8FF}#yw-upd .x{width:44px;padding:0;display:grid;place-items:center;background:transparent;color:#9AA9CF}#yw-upd .x svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round}" +
        "#yw-upd button:focus-visible{outline:2px solid #8FB8FF;outline-offset:2px}@media (prefers-reduced-motion:reduce){#yw-upd{transition:opacity .16s;transform:translate(-50%,0)}}";
      document.head.appendChild(css);
      var el = bar = document.createElement("div");
      el.id = "yw-upd";
      el.innerHTML = "<span role='status'></span><button type=\"button\" class=\"go\">重新整理</button><button type=\"button\" class=\"x\" aria-label=\"先不要\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M6.5 6.5l11 11M17.5 6.5l-11 11\"/></svg></button>";
      const label=el.querySelector('span'), go=el.querySelector('.go'), later=el.querySelector('.x');
      const [title,reload,notNow,saving,working,offline,failed,retry,paused]=updateText();
      label.textContent=title;
      go.textContent=reload;
      later.setAttribute('aria-label',notNow);
      let cancel=null, dismissed=false;
      later.addEventListener("click",()=>{
        dismissed=true;
        cancel?.();
        el.classList.remove("on");
        setTimeout(()=>{el.remove();css.remove();},400);
      });
      go.addEventListener("click",async()=>{
        if (dismissed || cancel || go.disabled) return;
        const local=window.__yuwenLocal, from=location.href;
        const front=topW(), docs=[document];
        let stopped=false;
        function done(message) {
          if (stopped) return;
          stopped=true;
          clearTimeout(timer);
          watch("removeEventListener");
          cancel=null;
          go.disabled=false;
          go.textContent=retry;
          label.textContent=message;
        }
        function stop() { done(paused); }
        function changed(event) { if (!el.contains(event.target)) stop(); }
        function watch(method) {
          for (const name of ["pagehide","beforeunload","hashchange","popstate","offline"]) window[method](name,stop);
          for (const name of ["visibilitychange","yw:owner-leaving","yw:writer-paused","yowen:logout","yw:guest-changed"])
            document[method](name,stop);
          for (const doc of docs) for (const name of interaction) doc[method](name,changed,true);
        }
        const current=()=>!stopped && !dismissed && el.isConnected && available() && !busyNow() &&
          front===topW() && location.href===from && window.__yuwenLocal===local && navigator.onLine!==false;
        // An abandoned or timed-out button click must never reload later.
        const timer=setTimeout(()=>done(failed),10000);
        cancel=stop;
        // Input in a child frame doesn't bubble up to the shell. Stop a
        // slow reload before a newly started edit can be interrupted.
        try {
          for (const w of [wins[0],...recentWindows(),...closing.keys()]) {
            const doc=!w?.unloaded && w?.frame?.contentDocument;
            if (doc) docs.push(doc);
          }
        } catch { return done(working); }
        watch("addEventListener");
        go.disabled=true;
        label.textContent=saving;
        try {
          if (navigator.onLine===false) return done(offline);
          if (!current() || !local?.prepareUpdate || !readyForUpdate()) return done(working);
          const confirmed=await local.prepareUpdate(current);
          if (!current() || !confirmed || !readyForUpdate() || !confirmed()) return done(working);
          // No await between the last writer check and the browser navigation.
          // A native beforeunload prompt can still be cancelled by the user.
          done(paused);
          location.reload();
        } catch { done(failed); }
      });
      document.body.appendChild(el);
      requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add("on"); }); });
    }
    async function check(atStart, canRetry = true) {
      if (pending || bar || closed || left) return;
      if (!armed || !available()) { deferred = true; stopDeparture(); return; }
      watchDeparture();
      clearTimeout(scheduled);
      scheduled = null;
      deferred = false;
      const job = pending = new AbortController();
      const timer = setTimeout(() => {
        if (pending !== job) return;
        stopCheck();
        // A slow startup must never cause an automatic replacement later.
        // Only retry an actual timeout, once, while still on this page.
        if (canRetry && available()) scheduled = setTimeout(() => check(false, false), 1000);
        else { stopDeparture(); stopListening(); }
      }, 8000);
      const version=await newest(job.signal);
      clearTimeout(timer);
      if (pending!==job) return;
      let refresh=false;
      try {
        if (!version || !available() || job.signal.aborted) return;
        const {time,tag}=version;
        // Last-Modified also detects a restored old page on a cold start.
        // ETag covers hosts without dates and two releases in one minute.
        const newer=time-mine>=60000 || !!(baseline && tag && tag!==baseline);
        if (!baseline && tag) baseline=tag;
        if (!newer) return;
        if (busyNow()) { deferred=true; return; }
        if (atStart) refresh=await automatic(job,time);
        if (pending!==job || job.signal.aborted || !available()) return;
        if (refresh && refresh()) location.reload();
        else showBar();
      } finally {
        if (pending===job) { pending=null; stopDeparture(); stopListening(); }
      }
    }
    function stopWaiting() {
      window.removeEventListener("warmth:startup-ready", arm);
      document.removeEventListener("wos:home-ready", arm);
    }
    // Home and the local store can finish in either order. Do not start
    // the network deadline while the app is still opening or recovering.
    function arm() {
      if (armed || closed || !window.__yuwenLocal || !window.WarmthOS?.homeReady ||
          document.getElementById("boot")) return;
      armed = true;
      stopWaiting();
      hourly=setInterval(()=>{if (!bar && available()) check(false);},3600000);
      if (deferred) check(false);
      else {
        watchDeparture();
        scheduled = setTimeout(() => check(true), 1500);
      }
    }
    function pause() {
      stopDeparture();
      if (!armed || pending || scheduled != null) deferred = true;
      clearTimeout(scheduled);
      scheduled = null;
      markInteraction();
      stopCheck();
    }
    function end() {
      closed = true;
      clearInterval(hourly);
      stopWaiting();
      pause();
      bar?.remove();
    }
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) { hiddenAt = Date.now(); pause(); return; }
      if (deferred || (hiddenAt && Date.now() - hiddenAt > 600000)) check(false);
      hiddenAt = 0;
    });
    document.addEventListener("yw:owner-leaving", end);
    document.addEventListener("yowen:logout", end);
    window.addEventListener("warmth:startup-failed", end);
    window.addEventListener("pagehide", () => { left = true; pause(); });
    window.addEventListener("pageshow", (e) => { if (e.persisted) { left = false; check(false); } });
    window.addEventListener("offline", pause);
    window.addEventListener("online", () => { if (deferred) check(false); });
    requestUpdate=()=>{
      // Dismissing the prompt suppresses background reminders for this
      // session, while an explicit user check may open it again.
      if (bar && !bar.isConnected) bar=null;
      return check(false);
    };
    window.addEventListener("warmth:startup-ready", arm);
    document.addEventListener("wos:home-ready", arm);
    arm();
  })();

  // ---------- 沒網路也打得開：頁面載好、閒下來之後，請 service worker 把外殼（主畫面、聊天要的檔案）整批存一份 ----------
  // sw.js 的 yw-warm：只下載還沒存過、或一小時內沒確認過的；平常開機的網路不受影響
  (() => {
    try {
      if (!("serviceWorker" in navigator) || !/^https?:$/.test(location.protocol)) return;
      // 斷網時不連續要求服務程式下載。若閒置時間已到，讓恢復連線
      // 的第一個穩定時段補一次，切換 Wi-Fi／行動網路也只排一個計時器。
      let started = false, waiting = false, timer = 0, last = -Infinity, worker;
      let away = false, stopped = false;
      const saving = () => away || stopped || document.hidden || navigator.onLine === false ||
        window.WarmthFluid?.policy?.preload === false || !!(window.WarmthFluid?.policy?.dataSaver ||
          navigator.connection?.saveData || /(^|-)2g$/.test(navigator.connection?.effectiveType || ""));
      let paused = saving();
      const request = () => {
        timer = 0;
        if (waiting || saving()) return;
        waiting = true;
        let ready;
        try { ready = window.__yuwenLocal?.ensureWorker?.() ?? navigator.serviceWorker.ready; }
        catch { waiting = false; return; }
        Promise.resolve(ready).then(r => {
          if (!r?.active || saving()) return;
          worker = r.active;
          worker.postMessage({ type: "yw-warm" });
          last = performance.now();
        }).catch(() => {}).finally(() => { waiting = false; });
      };
      const go = () => { timer = setTimeout(() => { started = true; request(); }, 15000); };
      const resume = () => {
        if (!started || waiting || timer || saving()) return;
        timer = setTimeout(request, Math.max(1200, 30000 - (performance.now() - last)));
      };
      const refresh = () => {
        const next = saving();
        if (paused === next) return;
        paused = next;
        if (!paused) return resume();
        // Preserve the initial 15s grace timer. A pending ready() rechecks
        // this policy before it can ask the worker to start a new batch.
        if (started && timer) { clearTimeout(timer); timer = 0; }
        try { worker?.postMessage({ type: "yw-warm-pause" }); } catch {}
        worker = null;
      };
      window.addEventListener("online", () => {
        try { navigator.serviceWorker.controller?.postMessage({ type: "yw-online" }); } catch {}
        refresh();
        resume();
      });
      window.addEventListener("offline", refresh);
      window.addEventListener("warmth:fluid", refresh);
      navigator.connection?.addEventListener?.("change", refresh);
      document.addEventListener("visibilitychange", refresh);
      window.addEventListener("pagehide", () => { away = true; refresh(); });
      window.addEventListener("pageshow", () => { away = false; refresh(); });
      document.addEventListener("yw:owner-leaving", () => { stopped = true; refresh(); });
      if (document.readyState === "complete") go(); else window.addEventListener("load", go, { once: true });
    } catch { /* 略過 */ }
  })();

  cover();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(boot, 0), { once: true });
  else setTimeout(boot, 0);
})();
