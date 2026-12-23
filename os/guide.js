/* 新手引導（os/Guide.html）：一步一步介紹餘溫有什麼、錢（虹幣）怎麼算、怎麼求助。
 * 從這裡打開：第一次登入後主畫面跳出的歡迎卡（warmth-os.js）、設定 › 幫助與關於 › 新手引導。
 * 每一步的 go＝「打開看看」要去的畫面；只寫實際存在的功能。虹幣與會員的數字：能問到後端就用後端的，問不到用下面的預設值
 * （跟 supabase/functions/llm/quota.ts 一樣，改了那邊記得改這裡的 FALLBACK）。 */
(function () {
  'use strict';
  var W = window.WOS;
  var TOP = window; try { if (window.top && window.top.document) TOP = window.top; } catch (e) { TOP = window; }
  var root = document.getElementById('gdroot'), view = document.getElementById('gdview'), toastEl = document.getElementById('gdtoast');
  var posEl = document.getElementById('gdpos'), fillEl = document.getElementById('gdfill');
  var STORE = !!TOP.__YW_STORE_BUILD__;          // 商店版 App：App 內不談實體金錢付款
  var OF = (function () { try { return TOP.YWOfficial || null; } catch (e) { return null; } })();

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function nf(n) { return Number(n || 0).toLocaleString('en-US'); }
  var toast = window.WOS.ui.notice(toastEl, 2400);
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 略過 */ } }

  var IC = {
    hi: '<path d="M12 21s-7-4.4-7-10a4.2 4.2 0 0 1 7-3 4.2 4.2 0 0 1 7 3c0 5.6-7 10-7 10z"/>',
    chat: '<path d="M5 6h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-6l-4 3v-3H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    brain: '<path d="M9 4a3 3 0 0 0-3 3v1a3 3 0 0 0-2 5 3 3 0 0 0 3 4 3 3 0 0 0 5 1V5a2 2 0 0 0-3-1zM15 4a3 3 0 0 1 3 3v1a3 3 0 0 1 2 5 3 3 0 0 1-3 4 3 3 0 0 1-5 1"/>',
    people: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 5.5a3 3 0 0 1 0 5.5M18 14.5c2 .7 3.5 2.8 3.5 5.5"/>',
    note: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
    life: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    play: '<path d="M8 5l11 7-11 7z"/>',
    brush: '<path d="M4 20c4 0 5-2 5-4M9 16L19 5l1.5 1.5L11 18M4 20h5"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    coin: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v10M9.5 9.5h4a1.7 1.7 0 0 1 0 3.4h-3a1.7 1.7 0 0 0 0 3.4h4"/>',
    lock: '<rect x="5" y="10" width="14" height="10" rx="2.5"/><path d="M8 10V7.5a4 4 0 0 1 8 0V10"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01"/>',
    next: '<path d="M9 6l6 6-6 6"/>'
  };
  function svg(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; }

  // 虹幣與會員的預設值（同 quota.ts）：每日虹幣、月費、模式價格
  var FALLBACK = {
    welcome: 3500,
    plans: [['初見', 0, 1800], ['晨曦', 28, 2500], ['微光', 48, 5000], ['暮光', 68, 6500], ['星語', 98, 8000], ['星環', 168, 13000], ['無垠', 298, 25000]],
    modes: [['極簡', 45], ['日常', 100], ['詳細', 150], ['沉浸', 300], ['劇情', 600], ['長篇', 1200]],
    actions: [['整理這段聊天', 200, '次'], ['AI 主持人', 500, '局'], ['整理共同記憶', 800, '次'], ['共同回憶冊', 1500, '本'], ['共同空間主題', 2500, '套']]
  };
  var live = null, acts = null;   // 問到後端的會員表、AI 功能價目就換上；acts＝[] 是還沒開通
  function plans() { return live || FALLBACK.plans; }

  // ---------- 每一步 ----------
  // k＝代號；go＝[[按鈕字, 畫面, 說明]]；html＝自己組的區塊（虹幣那幾步用）
  var STEPS = [
    { k: 'hi', ic: 'hi', tag: '歡迎', t: '歡迎來到餘溫', lead: '餘溫是一支「虛擬手機」：裡面住著你自己創造或收藏的角色，你可以聊天、通話、一起看、一起聽，也有小遊戲和各種生活工具。這份引導大約 2 分鐘，隨時可以跳過，之後在「設定 › 幫助與關於」還能再看。',
      cards: [['怎麼用這份引導', '按「下一步」往後走；每一頁的「打開看看」會帶你去那個功能，回來時按左上角返回就會回到這裡。右上角「目錄」可以直接跳到想看的那一頁。']] },
    { k: 'chat', ic: 'chat', tag: '聊天', t: '認識你的角色，開始聊天', lead: '先有角色，才有人陪你聊。聊天的入口在主畫面最下面那一排：對話泡泡圖示、名字是「聊天」的那一個。',
      cards: [['聊天在哪裡', '回到主畫面，點最下面那排的「聊天」就能看到所有對話；也可以直接按下面的按鈕過去。在聊天列表長按或往左滑一段聊天，可以置頂、標為已讀、不顯示或刪除。', ['Main.dc.html', '現在就去聊天'], 1],
        ['建立角色', '「創建」可以用快速、詳細、AI 創作助手三種方式做角色，也能匯入角色卡（含 PDF、Word），或從 DeepSeek 匯出的聊天記錄接著聊。', ['Create.html', '去建立角色']],
        ['聊天室裡能做什麼', '傳文字、照片、語音；長按訊息可以引用、重說、編輯、撤回；按住麥克風說話。回覆長度可選六種：極簡、日常、詳細、沉浸、劇情、長篇，越長越花虹幣。'],
        ['角色搜尋', '想認識新角色：聊天的「通訊錄」裡點「我的 AI 角色」，或「發現」裡的「AI 角色中心」，或主畫面的「角色搜尋」。可以用一句話描述想找的人，也能篩選性格、關係、世界觀，收藏、比較、先試聊幾句；你自己做的角色可以在「創作者中心」公開分享。', ['Library.html', '打開角色搜尋']]] },
    { k: 'voice', ic: 'mic', tag: '語音', t: '聽見 TA 的聲音', lead: '角色的訊息可以用 TA 的聲音念出來，也可以直接打電話。',
      cards: [['語音訊息', '點 TA 的語音訊息就會播放，也能轉成文字。官方語音每句 250 虹幣，可以選擇開或不開；不想花虹幣時，會用手機自己的聲音念。', ['Voice.html', '看語音設定']],
        ['通話與視訊', '聊天室右上角可以打電話或視訊。通話需要麥克風權限，第一次會跟你要。']] },
    { k: 'mem', ic: 'brain', tag: '記憶', t: 'TA 會記得你', lead: '聊過的事不會一下就忘。',
      cards: [['記憶', '餘溫會把重要的事整理成記憶，之後聊天時帶入。你可以到「記憶」看、改、刪。', ['Memory.html', '看 TA 記得什麼']],
        ['換手機也在', '登入帳號後，角色、聊天和記憶會自動備份到雲端（預設開著，可在設定關閉並刪除）。換手機登入同一個帳號就能接著聊。']] },
    { k: 'social', ic: 'people', tag: '社群', t: '一個人也不孤單', lead: '角色們有自己的圈子，你也可以加入。',
      cards: [['世界頻道', '角色們在這裡聊天，玩家也能一起說話。', ['World.html', '進入世界頻道']],
        ['情侶空間', '和戀人角色的專屬空間。戀愛向內容需要年滿 18 歲並自己確認。', ['Couple.html', '打開情侶空間']],
        ['ANGEL TALK 論壇', '論壇介面目前是示範版：可以逛逛看，但發的文不會保存，也還不是多人共用。', ['Forum.dc.html', '去看看']],
        ['朋友圈與短信', '角色和真人好友的動態都在朋友圈，每一則都能選誰看得到；角色也會傳短信給你。', ['Moments.dc.html', '看朋友圈']]] },
    { k: 'friends', ic: 'people', tag: '好友', t: '和真人好友一起', lead: '真人好友和 AI 角色在同一個聊天列表，只有 AI 會標出來。',
      cards: [['加好友', '掃一掃、搜尋虹信號、邀請連結，或面對面輸入同一組數字。對方接受之後才會成為好友。', ['Social.html#add', '去加好友']],
        ['聊天室小程式', '在聊天室按「＋」選「小程式」：共同日程、投票、日記、寵物、畫板都在裡面，裝了的才會出現。'],
        ['名片與坑單', '做一張自己的名片，整理看過和想看的作品。每一項都能選誰看得到。', ['Profile.html#cards', '做一張名片'], 0, ['Profile.html#library', '打開坑單']],
        ['隱私由你決定', '不讀取定位，也沒有「附近的人」。沒有本人同意，AI 讀不到真人聊天；同意之後也能隨時收回。', ['Social.html#privacy', '看隱私設定']]] },
    { k: 'media', ic: 'note', tag: '一起', t: '一起聽、一起看', lead: '把日常也分享給 TA。',
      cards: [['音樂與一起聽', '「音樂」可以放歌，也能掃碼登入網易雲，和角色一起聽。', ['Music.dc.html', '打開音樂']],
        ['一起看', '一起看影片，TA 會陪你看、對內容有反應；一起看書，選一位角色，把想聊的那一段帶進聊天，TA 會接著跟你聊。', ['Watch.html', '一起看影片']]] },
    { k: 'life', ic: 'life', tag: '生活', t: '生活小工具', lead: '把日子過得有條有理。',
      cards: [['心情日曆、手帳、備忘錄', '記心情、寫手帳、留備忘，都在你的手機裡。', ['Mood.dc.html', '心情日曆']],
        ['歲序簿', '記帳與時間的本子，記錄花費與日子。', ['Ledger.html', '打開歲序簿']],
        ['月汐', '生理期與身體的小幫手。', ['Cycle.dc.html', '打開月汐']],
        ['天氣瓶', '把今天的天氣裝進瓶子。', ['Weather.html', '看天氣瓶']]] },
    { k: 'play', ic: 'play', tag: '遊玩', t: '玩一玩', lead: '累了就換個玩法。',
      cards: [['新霓市', '一座可以生活、打工、探索、解謎的小城。', ['Arrival.dc.html', '入境新霓市']],
        ['平行漫遊', '3D 微縮世界裡走一走。', ['Wander.html', '去漫遊']],
        ['桌寵小屋', '養一隻陪你的桌寵。', ['Pet.html', '去看桌寵']],
        ['更多小遊戲', '扭蛋機、狼人殺、經營、試唱等，都在手機裡。', ['Gashapon.html', '轉個扭蛋']]] },
    { k: 'style', ic: 'brush', tag: '外觀', t: '把手機變成你的樣子', lead: '主題、圖示、頭像框、衣服都能換。',
      cards: [['介面工作室', '換主題、調顏色，做自己的版面。', ['Studio.dc.html', '去改外觀']],
        ['Icon 工坊與頭像框', '自己做 App 圖示、頭像框。', ['IconStudio.html', '做圖示']],
        ['衣櫃', '整理衣服、幫角色搭配。', ['Closet.dc.html', '打開衣櫃']]] },
    { k: 'device', ic: 'phone', tag: '手機', t: 'TA 與這支手機', lead: '角色可以在餘溫裡的手機幫你做一些事。',
      cards: [['裝置管理', '每位角色分開授權：允許 TA 設鬧鐘、放歌、換主題，甚至在你同意後鎖住餘溫裡的手機。全部預設關閉。', ['PhoneAgent.html', '看授權設定']],
        ['裝置權限', '通知、捷徑、收件匣與裝置設定。', ['Device.html', '打開']],
        ['萬物互聯', '接上外部服務，讓角色能查更多東西。', ['Connect.html', '看能接什麼']]] },
    { k: 'coins', ic: 'coin', tag: '虹幣', t: '虹幣是什麼', lead: '虹幣是餘溫裡的虛擬貨幣，用來和官方 AI 聊天、用官方語音、買商城的東西。虹幣和禮物都不能提現。', html: 'coins' },
    { k: 'pay', ic: 'coin', tag: '儲值', t: STORE ? '虹幣不夠怎麼辦' : '怎麼儲值、開會員', lead: STORE ? '先用每天簽到領的虹幣。需要更多時，到「商城」看目前可用的方式。' : '虹幣有兩種來源：每天簽到和新手禮，或者儲值。', html: 'pay' },
    { k: 'safe', ic: 'lock', tag: '安全', t: '帳號與你的資料', lead: '你的資料你做主。',
      cards: [['帳號與安全', '改密碼、匯出資料、刪除帳號，都在「設定 › 帳號與錢包 › 帳號與安全」。', ['Settings.dc.html', '打開設定']],
        ['身分中心', '可以開「小號」，不同身分資料各自分開。', ['Identity.html', '看身分中心']],
        ['年齡與內容', '戀愛向內容需自己確認年滿 18 歲才會打開；未成年相關內容一律不會出現。']] },
    { k: 'help', ic: 'help', tag: '求助', t: '遇到問題怎麼辦', lead: '卡住了、出錯了、有想法，都可以告訴我們。',
      cards: [['回報問題', '「設定 › 回報問題」會自動附上版本和你剛剛在的畫面（不含金鑰和聊天內容）。', ['Feedback.html#bug', '回報問題']],
        ['我的回報', '看我們有沒有回覆你。', ['Feedback.html#mine', '看回覆']],
        ['再看一次', '想重看這份引導：設定 › 幫助與關於 › 使用指南 › 圖文版新手引導。']] }
  ];

  // ---------- 虹幣與儲值的內容 ----------
  function coinsHtml() {
    var p = plans(), m = FALLBACK.modes;
    return '<div class="gd-card"><h2>怎麼拿到虹幣</h2><p>新手禮 <b>' + nf(FALLBACK.welcome) + '</b> 虹幣（註冊一次）。之後每天到「任務」按簽到，領當天的虹幣：免費會員 <b>' + nf(p[0][2]) + '</b>，會員更多。簽到領的虹幣只有當天有效，午夜（台北時間）沒用完就清掉；新手禮和儲值的虹幣不會過期。</p></div>' +
      '<div class="gd-card"><h2>聊一句要多少</h2><p>用官方 AI 聊天，依你選的長度扣：</p><table class="gd-tbl"><tr>' + m.map(function (x) { return '<th>' + x[0] + '</th>'; }).join('') + '</tr><tr>' + m.map(function (x) { return '<td>' + nf(x[1]) + '</td>'; }).join('') + '</tr></table>' +
      '<p class="gd-tip">官方語音每句 250 虹幣。自己填 API 金鑰的聊天不扣虹幣（微光以上會員才能用）。</p></div>' +
      '<div class="gd-card"><h2>聊天室裡的 AI 功能</h2>' + (acts && !acts.length ? '<p>這幾項還沒開通。</p>' : '<p>按下去會先看到價格，確認才扣；沒做成功會退回。</p><table class="gd-tbl gd-acts">' + (acts || FALLBACK.actions).map(function (x) { return '<tr><td>' + esc(x[0]) + '</td><td>' + nf(x[1]) + ' 虹幣／' + esc(x[2]) + '</td></tr>'; }).join('') + '</table>') +
      '<p class="gd-tip">加好友、和真人聊天、群組、朋友圈、名片、坑單都不用虹幣。</p></div>' +
      '<div class="gd-card"><h2>看餘額</h2><p>聊天室上方會顯示你的虹幣；「錢包」可以看進出明細。</p><button type="button" class="gd-open" data-go="Wallet.dc.html">打開錢包' + svg(IC.next) + '</button></div>';
  }
  function payHtml() {
    var p = plans();
    var rows = p.map(function (x) { return '<tr><td>' + esc(x[0]) + '</td><td>' + (x[1] ? '¥' + x[1] + '／月' : '免費') + '</td><td>' + nf(x[2]) + '</td></tr>'; }).join('');
    var tbl = '<div class="gd-card"><h2>會員與每日虹幣</h2><p>會員越高，每天簽到領的虹幣越多（已包含簽到福利）。</p><table class="gd-tbl"><tr><th>等級</th><th>月費</th><th>每日虹幣</th></tr>' + rows + '</table>' +
      '<p class="gd-tip">微光（含）以上可以使用自己的 AI 金鑰；其他人一律用餘溫官方。</p></div>';
    if (STORE) return tbl.replace(/<th>月費<\/th>/, '<th></th>').replace(/<td>(¥\d+／月|免費)<\/td>/g, '<td></td>') +
      '<div class="gd-card"><h2>商城</h2><p>用你已有的虹幣兌換各種素材與道具。</p><button type="button" class="gd-open" data-go="Store.html">打開商城' + svg(IC.next) + '</button></div>';
    return '<div class="gd-card"><h2>儲值虹幣</h2><p>1 元 ＝ 500 虹幣，最低 ¥6；每個檔位第一次儲值有加贈。儲值的虹幣永久有效。</p><button type="button" class="gd-open" data-go="Store.html#topup">去儲值' + svg(IC.next) + '</button></div>' + tbl +
      '<div class="gd-card"><h2>開通會員</h2><p>在「商城」選等級與期間（日卡、月、季、年）。到期後回到免費會員，已存的資料不會消失。</p><button type="button" class="gd-open" data-go="Store.html">打開商城' + svg(IC.next) + '</button></div>';
  }

  // ---------- 畫面 ----------
  var cur = 0, view_ = 'step';
  function stepHtml(s) {
    var cards = '';
    if (s.html === 'coins') cards = coinsHtml();
    else if (s.html === 'pay') cards = payHtml();
    else cards = (s.cards || []).map(function (c) {
      return '<div class="gd-card"><h2>' + esc(c[0]) + '</h2><p>' + esc(c[1]) + '</p>' +
        [c[2], c[4]].filter(Boolean).map(function (b) { return '<button type="button" class="gd-open' + (c[3] ? ' pri' : '') + '" data-go="' + esc(b[0]) + '">' + esc(b[1]) + svg(IC.next) + '</button>'; }).join(' ') + '</div>';
    }).join('');
    return '<section class="gd-step"><div class="gd-hero"><span class="gd-badge">' + svg(IC[s.ic] || IC.hi) + '</span><div><em>' + esc(s.tag) + '</em><h1>' + esc(s.t) + '</h1></div></div>' +
      '<p class="gd-lead">' + esc(s.lead) + '</p>' + cards + '</section>';
  }
  function listHtml() {
    return '<section class="gd-step"><div class="gd-hero"><div><em>目錄</em><h1>想看哪一頁</h1></div></div><div class="gd-list">' +
      STEPS.map(function (s, i) { return '<button type="button" data-g="jump" data-i="' + i + '" class="' + (i === cur ? 'on' : '') + '"><i>' + String(i + 1).padStart(2, '0') + '</i><b>' + esc(s.t) + '</b>' + svg(IC.next) + '</button>'; }).join('') + '</div></section>';
  }
  function paint() {
    var last = cur === STEPS.length - 1;
    if (view_ === 'list') { view.innerHTML = listHtml(); posEl.textContent = '目錄'; }
    else { view.innerHTML = stepHtml(STEPS[cur]); posEl.textContent = (cur + 1) + ' / ' + STEPS.length; }
    view.scrollTop = 0;
    fillEl.style.width = ((cur + 1) / STEPS.length * 100) + '%';
    root.querySelector('.gd-prev').disabled = cur === 0 && view_ === 'step';
    root.querySelector('.gd-next').textContent = view_ === 'list' ? '回到第 ' + (cur + 1) + ' 頁' : last ? '開始使用' : '下一步';
    lsSet('warmth.guide.at', String(cur));
  }
  function done() { lsSet('warmth.guide.done.v1', String(Date.now())); W.back(); }

  root.addEventListener('click', function (e) {
    var go = e.target.closest('[data-go]');
    if (go && root.contains(go)) { W.go(go.getAttribute('data-go'), go); return; }
    var b = e.target.closest('[data-g]'); if (!b || !root.contains(b)) return;
    var a = b.getAttribute('data-g');
    if (a === 'back') W.back();
    else if (a === 'list') { view_ = view_ === 'list' ? 'step' : 'list'; paint(); }
    else if (a === 'jump') { cur = +b.getAttribute('data-i') || 0; view_ = 'step'; paint(); }
    else if (a === 'prev') { if (view_ === 'list') view_ = 'step'; else if (cur > 0) cur--; paint(); }
    else if (a === 'next') {
      if (view_ === 'list') { view_ = 'step'; paint(); return; }
      if (cur < STEPS.length - 1) { cur++; paint(); } else { toast('隨時可以回來再看'); done(); }
    }
  });

  // 問得到後端的會員表就換上（欄位：plans[].name／month／dailyCoins）
  try {
    if (OF && typeof OF.plans === 'function') OF.plans().then(function (r) {
      if (r && r.actionBilling === 1 && Array.isArray(r.actions)) acts = r.actions.filter(function (x) { return x.rc > 0; }).map(function (x) { return [x.name, x.rc, x.per || '次']; });
      else if (r && r.plans) acts = [];
      if (view_ === 'step' && STEPS[cur].html === 'coins') paint();
      var l = r && r.plans; if (!l || !l.length) return;
      var t = l.map(function (x) { return [x.name, Number(x.month) || 0, Number(x.dailyCoins) || 0]; }).filter(function (x) { return x[0] && x[2]; });
      if (t.length === FALLBACK.plans.length) { live = t; if (view_ === 'step' && (STEPS[cur].html)) paint(); }
    }, function () { /* 用預設值 */ });
  } catch (e) { /* 用預設值 */ }

  paint();
  window.__guide = { STEPS: STEPS };
})();
