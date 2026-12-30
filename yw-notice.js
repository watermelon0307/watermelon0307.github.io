/* 官方公告與版本更新（主畫面最上層）
   - 版本更新：寫在這個檔案裡（BUILT），每次改版跟著程式一起上線。
   - 官方公告：營運後台「公告」分頁發布，存在官方後端（GET /llm/notices）。
   - 登入之後，有沒看過的就跳出來一次（同一次開啟只跳一次）；看過的記在 localStorage 的 warmth.notice.seen。
   - window.YWNotice.open(tab)：設定裡的「公告與更新」也從這裡打開。 */
(function () {
  'use strict';
  if (window.YWNotice) return;
  var SEEN = 'warmth.notice.seen';

  // ---------- 版本更新（新的在最上面） ----------
  var BUILT = [
    { id: 'v20261206b', kind: 'update', ver: '2026.12.06.2', at: '2026-12-06', title: '宋知遠的 Live2D 形象，眼鏡與傾身',
      body: '・宋知遠有了 Live2D 形象：視覺小說模式和通話畫面裡會眨眼、跟著台詞換表情、對嘴，點頭髮、臉、眼鏡、手各有不同反應。\n・眼鏡預設戴著，會跟著情境變：認真起來或深夜在家會摘掉，調侃人時從鏡片上方看你，被碰到會推一推。「角色形象」裡可以改成一直戴著或不戴。\n・新的「傾身」：調侃、好奇、害羞、被碰到或特寫時，角色會慢慢往前靠一點；大肥魚和齋田綠也會。不喜歡可以在「角色形象」裡關掉。\n・宋知遠的設定補齊了外貌、家人、日常作息與說話方式；原本沒改過的會自動更新成新版。' },
    { id: 'v20261206', kind: 'update', ver: '2026.12.06', at: '2026-12-06', title: '同頻放映室：直式短影片房、AI 彈幕',
      body: '・「一起看」現在有兩種房型。「一部片／橫式」照舊；新的「短影片／直式」可以一次選好幾支手機裡的短片排成一條，上下滑就換下一支。\n・直式房是滿版直的畫面，點一下暫停、再點繼續；時間和對話浮在影片上，右邊看得到現在是第幾支。\n・換到下一支時 TA 會給一句很短的反應，滑回上一支也會接話。\n・AI 彈幕：TA 說的短句會從畫面上飄過去，長的還是留在底下的對話裡。搭話設定裡可以關掉。開了「減少動態」的裝置會改成原地淡入淡出。\n・TA 看片的樣子會照自己的性格來：有人邊看邊吐槽，有人愛挑細節講，有人只是輕聲附和。\n・防劇透：TA 和你是同時在看的，還沒播到的劇情不會先說、也不會暗示。\n・抖音、TikTok、快手的連結放不進來播（這些平台不給站外嵌入，也要登入）。準備畫面會直接說清楚原因，改成你在那邊開著看、TA 在這裡陪你聊。餘溫不會去繞過平台的登入或存取限制。' },
    { id: 'v20261205', kind: 'update', ver: '2026.12.05', at: '2026-12-05', title: '新角色齋田綠，和他的 Live2D 形象',
      body: '・角色庫多了第 33 位：齋田綠（さいた みどり）。霊澄學園一年 C 班、戲劇社、半工半讀的男生，陰鬱安靜又帶一點調皮；台上什麼情緒都演得出來，台下連「我在意你」都說不出口。\n・他是第一位帶 Live2D 形象的角色：在他的聊天室按「✨ 看 TA 的形象」就能打開。\n・形象頁可以切三個鏡頭（全身／半身／臉）、換 19 種表情、做小動作；他會跟著你的手指看過來，點他會揮手。\n・換衣：私服和霊澄學園的制服兩套，換了會記住；換表情不會把衣服換回去。\n・放著不管他會睡著——眼睛慢慢閉上、頭低下去，旁邊飄出 Z z z。碰一下就醒。\n・右上角的相機鈕可以把現在這個樣子存成圖片。\n・裝置畫不出 Live2D（沒有 WebGL）時會改用一張定裝照，不會開天窗。' },
    { id: 'v20261204', kind: 'update', ver: '2026.12.04', at: '2026-12-04', title: '原創表情、表情鍵盤，TA 記得你們的關係',
      body: '・聊天室多了表情鍵盤：第一欄「餘溫」是自己畫的 61 個原創表情（臉、手勢、愛心、傘、虹幣、火苗……），另外還有 11 類系統表情，一共上千個；用過的會留在「最近」。\n・原創表情插進訊息時是看得懂的代號（像 [微笑]），送出後在氣泡裡變成圖；簡體模式一樣認得。\n・綁定的關係會寫進 TA 的人設：TA 知道你們是「摯友」還是「戀人」，也知道認識幾天了，說話的分寸會照這個關係來。\n・親密度卡片的「打卡」變成真的事件：會加一點親密度（每天有上限），聊天室留下一則紀錄，TA 也會回你一句。\n・新手禮包的兩個動態頭像框可以戴了：「月暈流光」「星塵環」，在商城「我的物品」直接戴上或拿下，聊天和朋友圈的頭像都會套上。\n・新手禮包的 Widget 套裝做好了：主畫面小組件多一個「極光玻璃」樣式。' },
    { id: 'v20261203c', kind: 'update', ver: '2026.12.03.3', at: '2026-12-03', title: '親密度卡片、聊天長度玻璃面板、20 套免費主題',
      body: '・聊天室多了「認識 N 天」按鈕：打開親密度卡片，看認識幾天、總親密度、近 6 日新增、階段進度、我的權益與紀念日。\n・可以替角色綁定關係（好友、摯友、閨蜜、兄弟、家人、搭檔、知己、師徒），送出邀請、TA 同意後成為你們的關係；「戀人」需要角色年滿 18 並且關係到曖昧以上。\n・聊天長度改成玻璃面板：拖曳量尺選長度，預覽氣泡會跟著變長，主題色可以換（藍、紫、粉、薄荷、金）。\n・聊天主題開放 20 套免費，另外 4 套每套 ¥3；專業模式（自己設計主題）星語會員以上才能用。\n・簡體中文修正：「什麼」不再變成「什幺」。\n・角色也會依機率主動在聊天室傳來「想和你建立○○關係」的邀請卡，點開可以同意或再想想；同意後那張卡會變成「已同意」。TA 會用自己的語氣說為什麼想這樣，你回應之後也會接話。' },
    { id: 'v20261203b', kind: 'update', ver: '2026.12.03.2', at: '2026-12-03', title: '3D 虹幣、新錢包與簡體中文',
      body: '・充值虹幣與贈送虹幣換成兩種 3D 虹幣：金色彩虹幣與珍珠星芒幣，一眼分得出來。\n・「虹幣錢包」App 就是新的錢包：餘額、充值、消費明細、兌換中心；送角色紅包與轉帳用的零錢包在錢包裡的「零錢包」。\n・初見新人禮改成在錢包裡領取。\n・整個餘溫支援簡體中文：登入畫面可以切換「繁體／简体」，我的 → 帳號與安全 → 語言也可以換。\n・新增官方公告：內測版本說明。' },
    { id: 'v20261203', kind: 'update', ver: '2026.12.03', at: '2026-12-03', title: '商城改版：充值中心、新手禮包、聊天主題',
      body: '・虹幣充值改成 ¥6～¥648 八個檔位，¥30 以上每個檔位第一次充值「基礎虹幣雙倍」（¥6 沒有），大額有常規加贈。\n・初見新人禮：在錢包按「領取」就有 3,000 贈送虹幣。\n・錢包分開顯示充值虹幣與贈送虹幣，花的時候先用贈送的；「消費明細」看得到每一筆。\n・餘溫新手禮包 ¥12（每人一次）：5,000 虹幣、聊天主題兌換券 ×3、動態頭像框 ×2、Widget 套裝 ×1。\n・24 套聊天主題：20 套免費，另外 4 套每套 ¥3（1,500 虹幣），可以先預覽。\n・會員價格調整：微光月費 ¥48、無垠月費 ¥168；日卡停售（已經買的照樣用到到期）。\n・新增消費上限與未成年消費保護（調高要等 24 小時）。' },
    { id: 'v20261202', kind: 'update', ver: '2026.12.02', at: '2026-12-02', title: '微信付款、3D 會員卡、畫室與錯誤回報',
      body: '・商城支援微信掃碼付款，付款畫面直接顯示 QR Code。\n・開通會員有 3D 會員卡，可以拖曳翻面看權益。\n・新的「畫室」：5 種免費筆刷（含鉛筆素描），付費筆刷可以先試用。\n・設定裡多了「錯誤回報與建議」，回覆會出現在「我的回報」。\n・遊戲搭子：看得到畫面、會主動搭話、可以連麥的遊戲陪玩。' },
    { id: 'v20261201', kind: 'update', ver: '2026.12.01', at: '2026-12-01', title: '3D 房間與通話鈴聲',
      body: '・五個 3D 主題房間，家具可以拖曳擺放、拍照。\n・通話鈴聲十種，可以給每個角色設定專屬鈴聲。' }
  ];
  // 官方公告（寫在程式裡的；營運後台發的會接在後面）
  var NOTICES = [
    { id: 'beta-2026', kind: 'notice', pin: true, at: '2026-12-03', title: 'WARMTH 餘溫｜內測版本公告', body: "親愛的餘溫使用者：\n\n歡迎來到《餘溫 WARMTH》的內測階段。\n\n餘溫是一款融合 AI 角色互動、虛擬社交、個人化桌面、生活模擬與娛樂創作的綜合型應用。我們希望打破傳統 AI 聊天軟體的功能限制，打造一個具有探索性、自由度與個人特色的數位世界。\n\n目前餘溫仍處於內部測試及持續開發階段，以下為現階段版本的相關說明。\n\n01｜版本資訊\n・版本階段：Beta 內部測試\n・更新方式：不定期迭代更新\n・版本狀態：持續開發中\n內測版本不代表最終正式版本，部分功能、介面、動畫、數值及互動邏輯仍有調整空間。\n\n02｜版本功能\n以下為目前的功能規劃與內測體驗範圍，實際開放內容以客戶端為準。\n\n【AI 角色系統】\n・原創角色庫與自訂角色\n・角色卡匯入與人格編輯\n・長期記憶與記憶星圖\n・角色情緒可視化\n・自訂音色與語音互動\n・多角色群聊與自主互動\n\n【ANGEL.NET 社交系統】\n・個人主頁\n・朋友圈與動態發佈\n・好友、關注及群聊\n・AI 角色社交帳號\n・角色關係網路\n\n【WARMTH 個人化系統】\n・自由桌面\n・個人化主題\n・自訂 Widget 小工具\n・3D 虛擬房間\n・主題創作工作室\n\n【娛樂與創作中心】\n・AI 圓桌會議\n・辯論社\n・桌遊俱樂部\n・模擬面試\n・語言學習遊戲\n・ASMR 解壓遊戲\n・繪畫與美工工具\n・互動式小世界\n部分大型功能仍在開發、重製或效能優化階段，將於後續版本逐步完善。\n\n03｜內測版本可能風險\n由於目前尚未進入正式營運階段，使用過程中可能出現以下情況：\n・AI 回覆異常，長期記憶遺漏、錯誤或同步延遲。\n・語音生成失敗、音色偏差或播放異常。\n・部分按鈕、頁面及功能尚未完成。\n・3D 場景、動畫及遊戲出現卡頓。\n・不同裝置的介面適配問題。\n・API 請求失敗、回覆延遲或服務暫時中斷。\n・部分功能因版本更新而暫時關閉。\n上述情況將依照問題嚴重程度與開發進度陸續修復。\n\n04｜會員與虹幣系統\n內測期間，會員制度、訊息額度、模型消耗、虹幣商城、充值比例及商品定價仍可能進行平衡性調整。\n\n05｜帳號與資料說明\n內測期間可能因資料庫重構、系統升級或重大版本更新，進行資料遷移或部分資料重置。\n涉及聊天紀錄、自訂角色、角色記憶、個人化設定及遊戲存檔等資料，請妥善保留重要內容。\n如有重大資料調整，將盡可能提前發佈相關公告。\n\n06｜BUG 回報與功能建議\n若您在使用過程中遇到問題，請透過官方回饋渠道（我的 → 幫助與關於 → 錯誤回報與建議）提交以下資訊：\n・使用裝置及作業系統\n・當前版本\n・發生問題的功能或頁面\n・問題描述及重現步驟\n・相關截圖或錄影\n・發生問題的時間\n我們也歡迎各位提出功能建議、介面改善方案及原創玩法構想。\n\n07｜關於後續更新\n餘溫將採取持續迭代的開發模式，不定期推出新功能、角色、主題、遊戲內容及系統優化。\n內測期間所展示的功能不一定代表最終呈現效果，部分內容可能進行重製、延期、合併或取消。\n我們會在兼顧功能完整性、使用者隱私、系統穩定性及使用體驗的前提下，逐步完善整個生態。\n\n感謝每一位參與內測的使用者。\n餘溫目前仍是一個尚未完成的世界，許多細節正在打磨，許多想法也正在逐漸成形。\n希望未來的餘溫，不只是一個聊天視窗，而是一個可以創作、探索、記錄與分享日常的數位小世界。\n\nWARMTH 餘溫\nA Little World of Your Own.\n餘溫 WARMTH 開發團隊" }
  ];
  var KIND = { notice: '公告', update: '版本更新', event: '活動', maint: '維護' };

  var cfg = window.YOWEN_AUTH_CONFIG || {};
  var SB = String(cfg.supabaseUrl || '').replace(/\/+$/, '');
  var BASE = SB ? SB + '/functions/v1/llm' : '';
  var server = null, reading = null;

  function seen() { try { var l = JSON.parse(localStorage.getItem(SEEN) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
  function markSeen(ids) { var s = seen(); ids.forEach(function (i) { if (s.indexOf(i) < 0) s.push(i); }); try { localStorage.setItem(SEEN, JSON.stringify(s.slice(-200))); } catch (e) { /* 略過 */ } }
  function signedIn() { try { var s = JSON.parse(localStorage.getItem('yowen_supabase_auth_v1') || 'null'); return !!(s && (s.access_token || (s.currentSession && s.currentSession.access_token))); } catch (e) { return false; } }
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function body(t) {
    return String(t || '').split(/\n/).map(function (l) {
      if (/^\d\d｜/.test(l)) return '<h4>' + esc(l) + '</h4>';
      if (/^【.+】$/.test(l)) return '<h5>' + esc(l.slice(1, -1)) + '</h5>';
      return l.trim() ? '<p>' + esc(l) + '</p>' : '<p class="gap"></p>';
    }).join('');
  }
  function day(t) { var d = new Date(t); return isNaN(d) ? '' : d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate(); }

  function load() {
    if (server) return Promise.resolve(server);
    if (!BASE) return Promise.resolve([]);
    if (reading) return reading;
    var ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); },8000);
    reading = fetch(BASE + '/notices',{signal:ctl.signal}).then(function (r) {
      return r.ok ? r.json() : null;
    }).then(function (j) {
      if (j && Array.isArray(j.list)) server=j.list.filter(function (item) { return item && item.id; });
      return server || [];
    },function () { return []; }).finally(function () { clearTimeout(timer); reading=null; });
    return reading;
  }
  function all() { return load().then(function (s) { var pin = s.filter(function (n) { return n.pin; }), rest = s.filter(function (n) { return !n.pin; }); return { notice: pin.concat(NOTICES, rest), update: BUILT }; }); }

  // ---------- 畫面 ----------
  // 已經開著公告時，存檔確認及下載進度仍優先；關閉後保留公告的閱讀位置。
  var css = 'body:has(#ywcl.on,#ywclo.on) #ywn{visibility:hidden;pointer-events:none}' +
    '#ywn{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:18px;font:400 14px/1.7 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC",sans-serif;color:#E8EDF6;-webkit-font-smoothing:antialiased;--gold:#CDB58A;--gold2:#E9D7AE;--sub:#9AAAC3;--dim:#6C7A93;--mint:#8FD9C0;--line:rgba(205,181,138,.2);--serif:"Noto Serif TC","Songti TC",Georgia,serif;--mono:"JetBrains Mono",ui-monospace,Menlo,monospace}' +
    '#ywn .dim{position:absolute;inset:0;background:radial-gradient(70% 45% at 50% 28%,rgba(205,181,138,.14),transparent 70%),rgba(4,7,14,.86);animation:ywnF .35s both}' +
    '#ywn .nc{position:relative;width:min(390px,100%);max-height:min(660px,88vh);max-height:min(660px,calc(100dvh - 36px));display:flex;flex-direction:column;border-radius:32px;overflow:hidden;background:radial-gradient(120% 40% at 50% -6%,rgba(205,181,138,.16),transparent 62%),linear-gradient(180deg,rgba(18,26,42,.97),rgba(9,14,26,.99));box-shadow:inset 0 0 0 1px var(--line),inset 0 1px 0 rgba(255,255,255,.07),0 34px 80px rgba(0,0,0,.65);animation:ywnU .55s cubic-bezier(.22,1,.36,1) both}' +
    '#ywn header{position:relative;padding:22px 20px 0}' +
    '#ywn header small{display:block;font:500 9.5px var(--mono);letter-spacing:.36em;color:var(--gold)}' +
    '#ywn header b{display:block;margin-top:3px;font:600 22px var(--serif);letter-spacing:.2em}' +
    '#ywn .x{position:absolute;top:14px;right:14px;width:34px;height:34px;border:0;border-radius:17px;color:var(--sub);font-size:18px;background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px var(--line);cursor:pointer}' +
    '#ywn .tabs{display:flex;gap:6px;margin:14px 0 0;padding-bottom:12px;border-bottom:1px solid rgba(205,181,138,.14)}' +
    '#ywn .tabs button{height:32px;padding:0 16px;border:0;border-radius:16px;font:inherit;font-size:13px;letter-spacing:.06em;color:var(--sub);background:none;box-shadow:inset 0 0 0 1px rgba(205,181,138,.22);cursor:pointer;transition:background .25s,color .25s}' +
    '#ywn .tabs button[aria-selected="true"]{color:#14110A;font-weight:700;background:linear-gradient(120deg,#F6EBD0,var(--gold));box-shadow:none}' +
    '#ywn .tabs i{display:inline-block;min-width:16px;height:16px;margin-left:6px;padding:0 4px;border-radius:8px;font:700 10px/16px var(--mono);font-style:normal;color:#fff;background:#E08C84}' +
    '#ywn .nl{flex:1;overflow-y:auto;padding:4px 20px 8px;scrollbar-width:none}#ywn .nl::-webkit-scrollbar{display:none}' +
    '#ywn article{padding:16px 0;border-bottom:1px solid rgba(205,181,138,.12)}#ywn article:last-child{border-bottom:0}' +
    '#ywn .meta{display:flex;align-items:center;gap:8px;font:400 11px var(--mono);color:var(--dim)}' +
    '#ywn .tag{height:20px;padding:0 9px;border-radius:10px;font:600 10px/20px var(--mono);letter-spacing:.06em;color:var(--gold2);background:rgba(205,181,138,.1);box-shadow:inset 0 0 0 1px rgba(205,181,138,.35)}' +
    '#ywn .tag.event{color:var(--mint);background:rgba(143,217,192,.08);box-shadow:inset 0 0 0 1px rgba(143,217,192,.35)}#ywn .tag.maint{color:#F0A39A;background:rgba(240,163,154,.08);box-shadow:inset 0 0 0 1px rgba(240,163,154,.35)}#ywn .tag.update{color:#AEC8F5;background:rgba(174,200,245,.08);box-shadow:inset 0 0 0 1px rgba(174,200,245,.35)}' +
    '#ywn .new{color:#E08C84;font-weight:700}' +
    '#ywn h3{margin:8px 0 4px;font:600 17px/1.5 var(--serif);letter-spacing:.06em}' +
    '#ywn p{margin:0;font-size:13px;color:#BAC6DA;white-space:pre-wrap}#ywn p.gap{height:8px}' +
    '#ywn h4{margin:14px 0 4px;padding-left:10px;font:600 13.5px var(--serif);letter-spacing:.1em;color:var(--gold2);box-shadow:inset 2px 0 0 var(--gold)}#ywn h5{margin:10px 0 2px;font:600 12.5px var(--serif);letter-spacing:.12em;color:#AEC8F5}' +
    '#ywn .empty{padding:34px 0;text-align:center;color:var(--dim);font-size:13px}' +
    '#ywn footer{flex:none;padding:12px 20px 20px}#ywn header{flex:none}#ywn .nl{min-height:0}' +
    '#ywn footer button,#ywn .x,#ywn .tabs button{touch-action:manipulation;-webkit-tap-highlight-color:transparent}#ywn footer button:active{transform:scale(.98);filter:brightness(.92)}' +
    '#ywn footer button{width:100%;height:46px;border:0;border-radius:23px;font:700 14.5px inherit;font-family:inherit;letter-spacing:.14em;color:#14110A;background:linear-gradient(120deg,#F6EBD0,var(--gold));box-shadow:0 10px 24px -12px rgba(205,181,138,.8);cursor:pointer}' +
    '#ywn :focus-visible{outline:1.5px solid var(--gold);outline-offset:2px}' +
    '@keyframes ywnF{from{opacity:0}}@keyframes ywnU{from{opacity:0;transform:translateY(20px) scale(.97)}}@media (prefers-reduced-motion:reduce){#ywn *{animation:none!important;transition:none!important}}';
  function open(tab,loaded) {
    return (loaded ? Promise.resolve(loaded) : all()).then(function (d) {
      if (document.getElementById('ywn')) return;
      if (!document.getElementById('ywn-css')) { var st = document.createElement('style'); st.id = 'ywn-css'; st.textContent = css; document.head.appendChild(st); }
      var s = seen(), unread = function (l) { return l.filter(function (n) { return s.indexOf(n.id) < 0; }).length; };
      tab = tab || (unread(d.notice) || !unread(d.update) ? 'notice' : 'update');
      if (tab === 'notice' && !d.notice.length && d.update.length) tab = 'update';
      var el = document.createElement('div'); el.id = 'ywn'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '官方公告');
      function draw() {
        var list = d[tab];
        el.innerHTML = '<div class="dim" data-n="close"></div><div class="nc"><header><small>WARMTH · OFFICIAL</small><b>官方公告</b><button type="button" class="x" data-n="close" aria-label="關閉">×</button>' +
          '<div class="tabs" role="tablist">' + [['notice', '公告'], ['update', '版本更新']].map(function (t) { var u = unread(d[t[0]]); return '<button type="button" role="tab" data-n="tab" data-t="' + t[0] + '" aria-selected="' + (tab === t[0]) + '">' + t[1] + (u ? '<i>' + u + '</i>' : '') + '</button>'; }).join('') + '</div></header>' +
          '<div class="nl">' + (list.length ? list.map(function (n) {
            return '<article><div class="meta"><span class="tag ' + esc(n.kind) + '">' + esc(n.ver ? 'v' + n.ver : (KIND[n.kind] || '公告')) + '</span><span>' + day(n.at) + '</span>' + (n.pin ? '<span>置頂</span>' : '') + (s.indexOf(n.id) < 0 ? '<span class="new">NEW</span>' : '') + '</div><h3>' + esc(n.title) + '</h3>' + body(n.body) + '</article>';
          }).join('') : '<div class="empty">' + (tab === 'notice' ? '目前沒有公告。' : '還沒有更新紀錄。') + '</div>') + '</div>' +
          '<footer><button type="button" data-n="close">我知道了</button></footer></div>';
        markSeen(list.map(function (n) { return n.id; }));             // 看到了就算讀過（這一次畫面上的 NEW 還留著）
      }
      draw();
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-n]'); if (!b) return;
        var a = b.getAttribute('data-n');
        if (a === 'close') { el.remove(); }
        else if (a === 'tab') { s = seen(); tab = b.getAttribute('data-t'); draw(); }
      });
      el.addEventListener('keydown', function (e) { if (e.key === 'Escape') el.remove(); });
      document.body.appendChild(el);
      var f = el.querySelector('footer button'); if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
    });
  }
  // 有沒看過的才自動跳（登入後；同一次開啟只跳一次）。
  // 不看時間硬跳：開機遮罩、開場動畫還在，或畫面還在忙著載入（主執行緒卡住）時跳出來，按鈕會點不動。
  // 等外殼開好、開場播完、主畫面露出來，而且畫面連續幾次都跟得上才跳；主畫面出來後最多再等 MAX_WAIT（裝置一直很忙也不會永遠不跳）。
  var MAX_WAIT = 15000, clear0 = 0, calm = 0, deferred = null;
  // A request can finish after the user has already opened a chat.
  // Defer only unsolicited notices. Settings can always open them.
  function insideApp() {
    return away() || !!document.querySelector('.wos-moving,.wos-slash');
  }
  function blocked() {
    var h = document.documentElement.classList;
    if (insideApp() || (window.YWTutorial && window.YWTutorial.running)) return true;
    if (h.contains('wos-boot') || h.contains('wos-dreaming')) return true;          // 開機遮罩、開場動畫
    if (document.getElementById('wos-splash') || document.getElementById('ywlock') || document.querySelector('.wos-opening.front, .yid-gate')) return true;   // ywlock：另一個分頁開著的說明卡
    if (document.querySelector('#ywcl.on,#ywclo.on')) return true;
    if (document.querySelector('#ywcn,#ywgift,.wos-inst-wrap,.wos-inst-card')) return true;                            // 內測歡迎卡（warmth-os.js）還開著：等它關掉
    var os = window.WarmthOS;
    if (os && h.contains('wos-on') && os.homeReady === false) return true;           // 主畫面還沒好
    return false;
  }
  // No repeating login or background checks. One short probe chain runs
  // only when a signed-in user could actually see a notice on the desktop.
  var timer = 0, readingList = false, finished = false;
  var earliest = Date.now() + 2500;
  function schedule(ms) {
    clearTimeout(timer);
    if (finished || document.hidden || readingList) return;
    timer = setTimeout(auto, Math.max(ms, earliest - Date.now()));
  }
  function away() {
    var os = window.WarmthOS;
    return !!window.YWTutorial?.running || !!os && (os.legacy || os.depth > 0 ||
      (os.visible && os.current && os.homePage && os.current !== os.homePage));
  }
  function auto() {
    if (finished || readingList || document.hidden || away()) return;
    try { if (sessionStorage.getItem('warmth.notice.shown')) { finished = true; return; } } catch (e) {}
    if (!signedIn()) return;
    if (blocked()) { calm = clear0 = 0; schedule(600); return; }
    if (!clear0) clear0 = Date.now();
    var start = Date.now();
    timer = setTimeout(function () {
      if (document.hidden || away() || !signedIn()) return;
      calm = Date.now() - start < 210 ? calm + 1 : 0;
      if ((calm < 4 && Date.now() - clear0 < MAX_WAIT) || blocked()) { auto(); return; }
      readingList = true;
      (deferred ? Promise.resolve(deferred) : all()).then(function (d) {
        readingList = false;
        if (!signedIn()) { deferred = null; return; }
        if (blocked() || document.hidden) { deferred = d; schedule(600); return; }
        deferred = null;
        var s = seen(), n = d.notice.concat(d.update).filter(function (x) { return s.indexOf(x.id) < 0; }).length;
        finished = true;
        try { sessionStorage.setItem('warmth.notice.shown', '1'); } catch (e) {}
        if (n && !document.getElementById('ywn')) open(null,d);
        window.dispatchEvent(new Event('wos:notice-checked'));
      }, function () { readingList = false; });
    }, 120);
  }
  function resume() {
    if (finished) return;
    calm = clear0 = 0;
    schedule(600);
  }
  function stop() {
    clearTimeout(timer);
    deferred = null;
    calm = clear0 = 0;
  }
  window.addEventListener('wos:front', resume);
  window.addEventListener('wos:shell-visible', resume);
  window.addEventListener('yw-tutorial', function (e) {
    if (['start','finish','pause','stop','skipAll'].includes(e.detail?.type)) resume();
  });
  window.addEventListener('pageshow', function (e) { if (e.persisted) resume(); });
  window.addEventListener('pagehide', stop);
  window.addEventListener('storage', function (e) {
    if (e.key === 'yowen_supabase_auth_v1') resume();
  });
  document.addEventListener('visibilitychange', resume);
  document.addEventListener('yowen:authenticated', resume);
  document.addEventListener('yowen:logout', stop);
  schedule(2500);
  window.YWNotice = { open: open, list: all, built: BUILT, get autoPending() { return !finished && signedIn(); } };
})();
