/* WARMTH OS · App 配樂（OST）
   - 每個 App 有自己的配樂：最上層的畫面一換，音樂就交叉淡入淡出換過去；兩個 App 用同一首就接著播，不會重來
   - 我的 → 通知與聲音 → App 配樂（OST.html）：總開關、音量、一直循環或播一次、回到 App 時接著播或從頭、每個 App 用哪一首（可以試聽）、恢復預設
   - 會自己讓開：開場動畫、來電與系統畫面、音樂 App 在放歌、TA 的語音訊息（壓低）、按住說話與麥克風（停下）、分頁切到背景
   - iPhone：瀏覽器規定第一次碰畫面才開始播；音量走 Web Audio，淡入淡出和音量滑桿在 iPhone 上也有效
     iPhone 的 Web Audio 預設會被「靜音模式」消音：把頁面的音訊類型設成 playback（跟音樂 App 一樣，靜音模式也會出聲）；
     太舊、沒有 audioSession 的 iPhone 就不走 Web Audio（換歌改成直接切換）
     音訊類型是 playback 時系統不給開麥克風：任何畫面要開麥克風或語音辨識前，這裡會先還原成 auto，用完再設回 playback
     兩台播放器都要在「真的點擊」裡被啟動過，之後換 App 才能自己播：哪一台還沒成功，每次點畫面就再試一次
   - 有自己背景音樂的畫面（新霓市入境）收到 wos-ost 事件後，配樂接手時會把自己的音樂關掉
   設定存在 localStorage「warmth.ost」，每首播到哪裡存在 sessionStorage「warmth.ost.pos」。
   - 自己的音樂：我的 → 通知與聲音 → App 配樂 → 曲庫最下面「匯入自己的音樂」（mp3、m4a、ogg、wav、flac）。音檔只存在這台裝置的
     IndexedDB「warmth-ost-local」，不上傳、不放進公開網站，可以刪；匯入後跟內建的歌一樣可以指定給任何 App（代號 u-…）。 */
(function () {
  'use strict';
  if (window.WarmthOST) return;
  const OS = window.WarmthOS;
  if (!OS) return;
  const html = document.documentElement;
  const KEY = 'warmth.ost', POS_KEY = 'warmth.ost.pos';
  const me = document.currentScript;
  const BASE = new URL('ost/', (me && me.src) || location.href).href;
  const SILENT = 'data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';   // 0.1 秒的無聲音檔（真的有聲音資料，播得起來）
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const IOS = /iP(hone|ad|od)/.test(navigator.platform || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) || /iPhone|iPad|iPod/.test(navigator.userAgent || '');
  const AS = (() => { try { return navigator.audioSession || null; } catch { return null; } })();
  // Linux WebKit 切換音軌時，兩個媒體來源送進 Web Audio 可令網頁進程退出。
  // 這裡的播放器可直接控制音量，沿用 apply() 的交叉淡化與語音避讓。
  const linuxWebKit = /Linux/.test(navigator.platform || '') && /AppleWebKit/.test(navigator.userAgent) &&
    !/Chrome|Chromium|Android|Edg\//.test(navigator.userAgent);
  const USE_WA = IOS ? !!AS : !linuxWebKit;   // 舊 iPhone 沒有 audioSession：Web Audio 會被靜音模式消音，就直接用播放器
  const HARD = IOS && !USE_WA;   // 不能調音量：換歌直接切

  // ---------- 曲庫：id、名稱、副標、長度（秒）、封面兩個顏色 ----------
  const BUILTIN = [
    ['pastel-desktop', 'Pastel Desktop', '粉彩桌面', 182, '#FFC9E4', '#8FB8FF'],
    ['weightless-blue', 'Weightless Blue', '失重的藍', 217, '#8FD3FF', '#5468FF'],
    ['cool-blue', 'Cool Blue Reflections', '冷藍倒影', 223, '#7FE3FF', '#2B4C9B'],
    ['iridescent-glass', 'Iridescent Glass', '虹彩玻璃', 213, '#C9B8FF', '#7CF5FF'],
    ['late-tokyo', 'Late Tokyo D Minor', '深夜東京・D 小調', 233, '#FF6FD8', '#3A2A7A'],
    ['neon-rewind', '霓虹回帶', 'Neon Rewind', 109, '#7CF5FF', '#FF6FD8'],
    ['candy', "Candy Character's Theme", '糖果角色主題', 135, '#FFB0C8', '#FFE9A8'],
    ['pastel-whimsy', 'Pastel Whimsy', '粉彩奇想', 120, '#FFE0B0', '#C9B8FF'],
    ['afternoon-tea', 'Afternoon Tea', '午後茶', 208, '#FFE9A8', '#E09A6E'],
    ['dusty-memory', 'Dusty Memory Loop', '舊時光循環', 203, '#E9D8C4', '#8D7A9B'],
    ['clockwork-waltz', 'The Clockwork Waltz', '發條圓舞曲', 189, '#FFD98A', '#9A6B3A'],
    ['ringmaster-waltz', "The Ringmaster's Waltz", '馬戲團長的圓舞曲', 143, '#FF8EA2', '#FFD36B'],
  ].map(([id, name, sub, dur, a, b]) => Object.freeze({ id, name, sub, dur, a, b, url: BASE + id + '.mp3' }));
  let TRACKS = BUILTIN.slice();
  const TR = Object.fromEntries(TRACKS.map((t) => [t.id, t]));
  const LOCAL_RE = /^u-[a-z0-9]{4,24}$/;

  // ---------- App：頁面、名稱、分組、圖示、顏色、預設配樂 ----------
  const GROUPS = [['sys', '系統'], ['chat', '聊天與社群'], ['life', '生活'], ['neon', '新霓市'], ['play', '玩樂'], ['make', '創作']];
  const I = {
    home: 'M4 11.2 12 4.8l8 6.4V20H4zM9.5 20v-5.5h5V20',
    settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 13.5l1.6 1.2-2 3.4-1.9-.7a7.6 7.6 0 0 1-2 1.2L14.8 21h-4l-.3-2a7.6 7.6 0 0 1-2-1.2l-1.9.7-2-3.4 1.6-1.2a7.4 7.4 0 0 1 0-2.4L4.6 10.3l2-3.4 1.9.7a7.6 7.6 0 0 1 2-1.2l.3-2h4l.3 2a7.6 7.6 0 0 1 2 1.2l1.9-.7 2 3.4-1.6 1.2a7.4 7.4 0 0 1 0 2.4z',
    clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.5 2',
    wallet: 'M4 7.5h15a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V6A1.5 1.5 0 0 1 5 4.5h11M15.5 13.5h2',
    notes: 'M6 3.5h12v17H6zM9 8h6M9 12h6M9 16h3.5',
    photos: 'M4 6.5h16v11H4zM4 15l4.5-4.5 4 4 2.5-2.5L20 17M15.5 9.5h.01',
    music: 'M9 18.5V6l10-2v12.5M9 18.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
    ai: 'M12 4v16M8 7.5v9M4 10.5v3M16 7.5v9M20 10.5v3',
    chat: 'M4 12a8 8 0 1 1 14 5.3L19 21l-4.2-1A8 8 0 0 1 4 12z',
    sms: 'M4 6.5h16v10H9.5L5.5 20v-3.5H4zM8 10.5h8M8 13.5h5',
    moments: 'M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z',
    forum: 'M12 3.4c3.2 0 5.8.7 5.8 1.6S15.2 6.6 12 6.6 6.2 5.9 6.2 5 8.8 3.4 12 3.4zM4.5 9.6h15v8.2h-8.4l-4.1 3v-3H4.5zM8.4 13.7h7.2',
    mail: 'M4 6h16v12H4zM4 7l8 6 8-6',
    me: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4.5 20.5a7.5 7.5 0 0 1 15 0',
    diary: 'M6 3.5h11.5A1.5 1.5 0 0 1 19 5v14.5a1 1 0 0 1-1 1H6a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 6 3.5zM8 3.5v17M13.5 3.5v6.5l1.75-1.3L17 10V3.5',
    mood: 'M5 6.5h14a1.5 1.5 0 0 1 1.5 1.5v10.5A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5V8A1.5 1.5 0 0 1 5 6.5zM3.5 11h17M8.5 4v4.5M15.5 4v4.5M12 13.6c1.4 0 2.4 1 2.4 2.2s-1 2.2-2.4 2.2-2.4-1-2.4-2.2 1-2.2 2.4-2.2z',
    cycle: 'M15.5 3.5A8.5 8.5 0 1 0 20.5 15a7 7 0 0 1-5-11.5zM3.5 20q2.4-1.8 4.8 0t4.8 0 4.8 0',
    closet: 'M12 8.2a2.2 2.2 0 1 1 2.2-2.2M12 8.2v1.9l8.6 5.7a1.3 1.3 0 0 1-.7 2.4H4.1a1.3 1.3 0 0 1-.7-2.4L12 10.1',
    pet: 'M12 20.5c-3 0-5.2-1.5-5.2-3.5s2.4-4.6 5.2-4.6 5.2 2.6 5.2 4.6-2.2 3.5-5.2 3.5zM5.6 12.2a1.7 2.1 0 1 0 0-.01M18.4 12.2a1.7 2.1 0 1 0 0-.01M9 7.8a1.7 2.1 0 1 0 0-.01M15 7.8a1.7 2.1 0 1 0 0-.01',
    neon: 'M3 20h18M5 20V10h4v10M9 20V5h5v15M14 20v-8h5v8M11 8h1M11 11h1M16.5 15h.01',
    arrival: 'M7 4h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM5 11h14M8 21l2-4M16 21l-2-4M8.5 14h.01M15.5 14h.01',
    entry: 'M6 3.5h12v17H6zM12 8a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM9 17h6',
    gacha: 'M12 3.5a6 6 0 0 1 6 6H6a6 6 0 0 1 6-6zM6 9.5h12M7.5 9.5 8 21h8l.5-11.5M10.5 15h3',
    anima: 'M4 11.2 12 4.8l8 6.4V20H4zM12 17.4l-2.5-2.4a1.6 1.6 0 0 1 2.5-2 1.6 1.6 0 0 1 2.5 2z',
    studio: 'M12 3.5a8.5 8.5 0 0 0 0 17c1.2 0 1.8-.8 1.6-1.8-.3-1.3.6-2.2 1.8-2.2H18a2.5 2.5 0 0 0 2.5-2.5A8.5 8.5 0 0 0 12 3.5zM7.5 11h.01M10 7.5h.01M14.5 7.5h.01',
    pro: 'M4 8l8-4 8 4-8 4zM4 12l8 4 8-4M4 16l8 4 8-4',
    icon: 'M5 5h14v14H5zM12 8.5l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z',
    frames: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 8a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM7.6 18a5 5 0 0 1 8.8 0',
    widgets: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z',
    keys: 'M3 7h18v10H3zM6.5 10h.01M9.5 10h.01M12.5 10h.01M15.5 10h.01M18 10h.01M7 14h10',
    camera: 'M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  };
  const APPS = [
    ['Home', '主畫面', 'sys', I.home, '#C9B8FF', '#8FBEFF', 'pastel-desktop'],
    ['Settings', '我的', 'sys', I.settings, '#A8F0DC', '#6FB4FF', 'pastel-desktop'],
    ['Clock', '時鐘', 'sys', I.clock, '#8FD3FF', '#A68FFF', 'clockwork-waltz'],
    ['Wallet', '虹幣錢包', 'sys', I.wallet, '#FFE0B0', '#FFAFC6', 'cool-blue'],
    ['Notes', '備忘錄', 'sys', I.notes, '#FFEC9E', '#FFB46B', 'afternoon-tea'],
    ['Photos', '相簿', 'sys', I.photos, '#FFE9A8', '#FF9FCF', 'dusty-memory'],
    ['Music', '音樂', 'sys', I.music, '#C9B8FF', '#FF9AD5', 'none'],
    ['AI', 'AI 服務', 'sys', I.ai, '#9FB4FF', '#5A6BD8', 'none'],
    ['Camera', '相機', 'sys', I.camera, '#E4EEFF', '#8FBEFF', 'none'],
    ['Main', '聊天', 'chat', I.chat, '#8FD3FF', '#A68FFF', 'weightless-blue'],
    ['Messages', '短信', 'chat', I.sms, '#9BFFD6', '#2FD39A', 'cool-blue'],
    ['Moments', '朋友圈', 'chat', I.moments, '#FFE9A8', '#FF9FCF', 'iridescent-glass'],
    ['Forum', 'ANGEL TALK', 'chat', I.forum, '#C9B8FF', '#FF9AD5', 'cool-blue'],
    ['Letters', '信箱', 'chat', I.mail, '#E4EEFF', '#8FBEFF', 'dusty-memory'],
    ['Create', '角色創建', 'chat', I.me, '#C9B8FF', '#FF9FCF', 'iridescent-glass'],
    ['Diary', '手帳', 'life', I.diary, '#FFC2D4', '#B59CFF', 'dusty-memory'],
    ['Mood', '心情日曆', 'life', I.mood, '#FFEC9E', '#FFB46B', 'pastel-whimsy'],
    ['Cycle', '月汐', 'life', I.cycle, '#FFC2D4', '#B59CFF', 'weightless-blue'],
    ['Closet', '衣櫃', 'life', I.closet, '#FFE0B0', '#FFAFC6', 'candy'],
    ['Pet', '桌寵小屋', 'life', I.pet, '#FFD6A8', '#FF9FB8', 'pastel-whimsy'],
    ['NeonCity', '新霓市', 'neon', I.neon, '#7CF5FF', '#FF6FD8', 'late-tokyo'],
    ['Arrival', '新霓市・抵達', 'neon', I.arrival, '#7CF5FF', '#8F7BFF', 'late-tokyo'],
    ['NeonEntry', '新霓市入境', 'neon', I.entry, '#FF6FD8', '#7C5CFF', 'neon-rewind'],
    ['Gashapon', '扭蛋機', 'play', I.gacha, '#FF8EA2', '#FFD36B', 'ringmaster-waltz'],
    ['Anima', '次元小窩', 'play', I.anima, '#C9B8FF', '#FF9AD5', 'candy'],
    ['Studio', '介面工作室', 'make', I.studio, '#C9B8FF', '#7CF5FF', 'iridescent-glass'],
    ['StudioPro', '工作室 PRO', 'make', I.pro, '#FF9FCF', '#8F7BFF', 'iridescent-glass'],
    ['IconStudio', 'Icon 工坊', 'make', I.icon, '#7FE0E6', '#4C9BD8', 'iridescent-glass'],
    ['Frames', '頭像框工坊', 'make', I.frames, '#FFE9A8', '#FF9FCF', 'iridescent-glass'],
    ['Components', '組件', 'make', I.widgets, '#A8F0DC', '#6FB4FF', 'pastel-desktop'],
    ['Keyboard', '鍵盤', 'make', I.keys, '#E4EEFF', '#8FBEFF', 'pastel-desktop'],
    ['Group', '群聊', 'chat', I.chat, '#B6C8EA', '#5A72B0', 'cool-blue'],
    ['Voice', '語音', 'sys', I.ai, '#B6C7F2', '#7C8FD0', 'none'],
    ['Memory', '記憶館', 'chat', I.photos, '#AEC8F5', '#1C2B4A', 'dusty-memory'],
    ['Gallery', '心象美術館', 'life', I.mood, '#E8D1A4', '#192D4E', 'weightless-blue'],
    ['Debate', '辯論社', 'play', I.forum, '#D9C7A6', '#526F92', 'none'],
    ['RoundTable', '圓桌會議', 'play', I.forum, '#CBD6E4', '#344456', 'none'],
    ['Werewolf', '狼人殺', 'play', I.gacha, '#D5BD94', '#9D5268', 'none'],
    ['Wander', '平行漫遊', 'play', 'M11 5.5a7.5 7.5 0 1 0 7.2 9.6M3.5 13H11M11 5.5c-2 2.2-3 4.7-3 7.5s1 5.3 3 7.5c1.2-1.3 2-2.7 2.5-4.2M17.5 3.2a3 3 0 0 1 3 3c0 2.1-3 4.8-3 4.8s-3-2.7-3-4.8a3 3 0 0 1 3-3zM17.5 6.2h.01', '#DCE3EA', '#31445C', 'none'],
    ['Library', '角色搜尋', 'chat', I.me, '#DCE6FF', '#9FB4F0', 'pastel-whimsy'],
    ['Watch', '一起看', 'play', I.camera, '#F2C47E', '#E59B5B', 'none'],
    ['Tycoon', '餘溫大富翁', 'play', I.gacha, '#FFE7A8', '#F2A65A', 'none'],
    ['GameCreator', '遊戲工坊', 'play', I.gacha, '#D9CCFF', '#8F7BFF', 'none'],
    ['Paint', '流光畫室', 'make', 'M19.5 4.5c-2.6.4-6.3 3.4-9 7.2l2.3 2.3c3.8-2.7 6.8-6.4 6.7-9.5zM10.2 12.3c-1.8 0-3.3 1.4-3.4 3.2-.1 1.6-1 2.6-2.3 3 2.4 1.4 5.7 1 6.9-1.3.6-1.2.4-2.6-.3-3.6z', '#FFD9C2', '#3A2A55', 'none'],
    ['Store', '餘溫商城', 'life', 'M5.5 8.5h13l-1 11.5h-11zM9 8.5V7a3 3 0 0 1 6 0v1.5M12 12.2l.8 1.7 1.8.3-1.3 1.2.3 1.8-1.6-.9-1.6.9.3-1.8-1.3-1.2 1.8-.3z', '#F3E5C3', '#2A2440', 'none'],
    ['Buddy', '遊戲搭子', 'play', 'M7 9.5h10a3.5 3.5 0 0 1 3.4 4.3l-.7 2.9a2 2 0 0 1-3.4.9L15 16H9l-1.3 1.6a2 2 0 0 1-3.4-.9l-.7-2.9A3.5 3.5 0 0 1 7 9.5zM8.5 11.8v2.4M7.3 13h2.4M15.5 12.6h.01M12 7.4c-.8-1.5-2.8-1-2.8 0 0 .8 1.3 1.4 2.8 2.1 1.5-.7 2.8-1.3 2.8-2.1 0-1-2-1.5-2.8 0z', '#C9BCFF', '#1B2550', 'none'],
    ['VN', '視覺小說模式', 'chat', I.diary, '#C9C3DA', '#5B4C8E', 'weightless-blue'],
    ['BoardClub', '桌遊俱樂部', 'play', 'M12 3.6a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4zM10.2 9.4h3.6M10.7 9.4l-1.2 6.1h5l-1.2-6.1M3.6 17.4 12 13.9l8.4 3.5L12 20.9z', '#D9C79C', '#3F6152', 'none'],
  ].map(([page, name, group, d, a, b, def]) => Object.freeze({ page, name, group, d, a, b, def }));
  const APP = Object.fromEntries(APPS.map((a) => [a.page, a]));
  const QUIET = new Set(['Abyss']);   // 開場：用它自己的音樂

  // ---------- 自己匯入的音樂（只在這台裝置） ----------
  const LDB = 'warmth-ost-local', LST = 'tracks', MAX_LOCAL = 40, MAX_BYTES = 40 * 1024 * 1024;
  const LPAL = [['#C9C3DA', '#5B4C8E'], ['#FF9AB0', '#7B3A6E'], ['#9FC4FF', '#2D3F7A'], ['#FFD0A0', '#A0523A'], ['#A8F0DC', '#2F6B73'], ['#E0B8FF', '#4A2E7A']];
  let ldbP = null, retired = false;
  function ldb() {
    if (retired) return Promise.reject(Error('已切換帳號'));
    if (ldbP) return ldbP;
    ldbP = new Promise((res, rej) => {
      let r; try { r = indexedDB.open(LDB, 1); } catch (e) { rej(e); return; }
      r.onupgradeneeded = () => { r.result.createObjectStore(LST, { keyPath: 'id' }); };
      r.onsuccess = () => res(r.result); r.onerror = () => { ldbP = null; rej(r.error); };
    });
    return ldbP;
  }
  function ltx(mode, fn) {
    return ldb().then((d) => new Promise((res, rej) => {
      if (retired) return rej(Error('已切換帳號'));
      const t = d.transaction(LST, mode), out = fn(t.objectStore(LST));
      t.oncomplete = () => res(out && 'result' in out ? out.result : undefined);
      // The request fails before the transaction exposes its error.
      // Never retry a write until the first transaction has rolled back.
      let error;
      t.onerror = (event) => { error ||= event.target?.error; };
      t.onabort = () => rej(error || t.error || new Error('存不進去（空間不夠？）'));
    }));
  }
  async function storeLocal(record) {
    try {
      return await ltx('readwrite', st => st.add(record));
    } catch (error) {
      // Some WebKit data stores allow ArrayBuffers but cannot commit
      // Blobs. Only retry that specific failure, never a quota error,
      // permission denial or duplicate key. Leave existing rows intact.
      if (error?.name !== 'DataCloneError' &&
          !(error?.name === 'UnknownError' && /blob|file data/i.test(error.message))) throw error;
    }
    const {blob, ...info}=record;
    const bytes=await blob.arrayBuffer();
    if (bytes.byteLength !== info.size) throw Error('音檔讀取不完整，請重新選擇');
    await ltx('readwrite', st => st.add({...info, bytes, mediaType:blob.type}));
  }
  function mkLocal(r) {
    // A library entry is metadata until a player actually asks for it.
    // Keep the same public URL for as long as a deck holds the file.
    const track = Object.freeze({ id:r.id, name:r.name, sub:r.sub || '我匯入的',
      dur:r.dur || 0, a:r.a, b:r.b, at:r.at, size:r.size, local:true,
      get url() {
        if (retired || TR[r.id] !== track) return '';
        if (!localURLs.has(r.id)) localURLs.set(r.id, URL.createObjectURL(r.blob));
        return localURLs.get(r.id);
      }
    });
    return track;
  }
  const localURLs = new Map();
  function releaseLocal(id) {
    if (!localURLs.has(id) || decks.some(d => d.id === id)) return;
    try { URL.revokeObjectURL(localURLs.get(id)); } catch {}
    localURLs.delete(id);
  }
  function relist() { TRACKS = BUILTIN.concat(Object.values(TR).filter((t) => t.local).sort((x, y) => (x.at || 0) - (y.at || 0))); }
  function durOf(blob) {
    return new Promise((res) => {
      const a = new Audio(), u = URL.createObjectURL(blob);
      const done = (v) => {
        clearTimeout(t);
        a.onloadedmetadata = a.onerror = null;
        try { a.removeAttribute('src'); a.load(); } catch {}
        try { URL.revokeObjectURL(u); } catch {}
        res(v);
      };
      const t = setTimeout(() => done(0), 8000);
      a.preload = 'metadata';
      a.onloadedmetadata = () => done(Number.isFinite(a.duration) ? Math.round(a.duration) : 0);
      a.onerror = () => done(-1);
      a.src = u;
    });
  }
  // The default shell and unrelated apps need neither the import
  // database nor any file handles. Share one read when they are needed.
  let library;
  function localReady() {
    if (!library) library = ltx('readonly', st => st.getAll()).then(rows => {
      if (retired) return;
      for (const r of rows || []) {
        if (!r || !LOCAL_RE.test(r.id)) continue;
        if (!r.blob && r.bytes instanceof ArrayBuffer && r.bytes.byteLength === r.size && r.size <= MAX_BYTES) {
          r.blob = new Blob([r.bytes],{type:r.mediaType || 'audio/mpeg'});
          delete r.bytes;
        }
        if (r.blob instanceof Blob) TR[r.id] = mkLocal(r);
      }
      relist();
    }).catch(() => { /* 這台不能用 IndexedDB：只有內建的歌 */ })
      .then(() => { lastSig = ''; sync(); });
    return library;
  }
  /** 匯入音檔（File 陣列）：回傳 { added: [曲目], skipped: [{ name, why }] } */
  async function addLocal(files) {
    await localReady();
    const added = [], skipped = [];
    for (const f of [...(files || [])]) {
      if (retired) throw Error('已切換帳號');
      const nm = String((f && f.name) || '').replace(/\.[^.]+$/, '').trim().slice(0, 40) || '我的音樂';
      if (!f || !(f.type ? /^audio\//.test(f.type) : /\.(mp3|m4a|aac|ogg|oga|wav|flac)$/i.test(f.name || ''))) { skipped.push({ name: nm, why: '不是音樂檔' }); continue; }
      if (f.size > MAX_BYTES) { skipped.push({ name: nm, why: '超過 40MB' }); continue; }
      if (TRACKS.length - BUILTIN.length >= MAX_LOCAL) { skipped.push({ name: nm, why: '最多 ' + MAX_LOCAL + ' 首' }); continue; }
      if (Object.values(TR).some((t) => t.local && t.name === nm && t.size === f.size)) { skipped.push({ name: nm, why: '已經匯入過了' }); continue; }
      const dur = await durOf(f);
      if (dur < 0) { skipped.push({ name: nm, why: '這台裝置播不了這個格式' }); continue; }
      const id = 'u-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const pal = LPAL[(Object.values(TR).filter((t) => t.local).length) % LPAL.length];
      const blob = new Blob([f], { type: f.type || 'audio/mpeg' });
      const rec = { id, name: nm, sub: '我匯入的', dur, a: pal[0], b: pal[1], blob, size: f.size, at: Date.now() };
      try { await storeLocal(rec); } catch (e) {
        const reason=e?.name==='QuotaExceededError' ? '儲存空間不足，原有音檔已保留' : '無法儲存音檔，請檢查瀏覽器儲存權限';
        skipped.push({name:nm, why:reason});
        continue;
      }
      if (retired) throw Error('已切換帳號');
      const t = mkLocal(rec);
      TR[id] = t; added.push(t);
    }
    relist(); lastSig = ''; sync(); emit();
    return { added, skipped };
  }
  /** 刪掉匯入的歌：用到它的 App 換回預設 */
  async function removeLocal(id) {
    if (LOCAL_RE.test(id)) await localReady();
    const t = TR[id];
    if (!t || !t.local) return false;
    await ltx('readwrite', (st) => st.delete(id));
    if (retired) return false;
    if (override === id) override = null;
    if (baseId === id) baseId = null;
    if (finished === id) finished = null;
    for (const d of decks) if (d.id === id) { try { d.el.pause(); d.el.removeAttribute('src'); d.el.load(); } catch { /* 略過 */ } d.id = null; d.lv = 0; d.to = 0; if (cur === d) cur = null; }
    delete pos[id]; savePos();
    let ch = false;
    for (const k of Object.keys(C.map)) if (C.map[k] === id) { delete C.map[k]; ch = true; }
    if (ch) writeCfg();
    delete TR[id];
    releaseLocal(id);
    relist(); lastSig = ''; sync(); emit();
    return true;
  }

  // ---------- 設定 ----------
  const DEF = { on: true, vol: 0.6, mode: 'loop', resume: true };
  function readCfg() {
    let o = null;
    try { o = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { o = null; }
    if (!o || typeof o !== 'object') o = {};
    const map = {};
    if (o.map && typeof o.map === 'object') for (const k of Object.keys(o.map)) { const v = o.map[k]; if (APP[k] && (v === 'none' || TR[v] || LOCAL_RE.test(v))) map[k] = v; }
    const vol = Number(o.vol);
    return { on: o.on !== false, vol: Number.isFinite(vol) ? clamp(vol, 0, 1) : DEF.vol, mode: o.mode === 'once' ? 'once' : 'loop', resume: o.resume !== false, map };
  }
  let C = readCfg();
  function writeCfg() {
    try { localStorage.setItem(KEY, JSON.stringify({ v: 1, on: C.on, vol: Math.round(C.vol * 100) / 100, mode: C.mode, resume: C.resume, map: C.map })); } catch { /* 存不了就只在這次有效 */ }
  }
  function trackFor(page) {
    if (QUIET.has(page)) return 'none';
    if (Object.prototype.hasOwnProperty.call(C.map, page)) return C.map[page];
    if (APP[page]) return APP[page].def;
    return page === 'Home' ? APP.Home.def : trackFor('Home');   // 不認得的畫面：跟主畫面一樣
  }

  // ---------- 播放器：兩台輪流用，換歌時交叉淡入淡出 ----------
  const FADE_IN = 1.1, FADE_OUT = 0.8, DUCK = 0.35, UNDUCK = 1.2;
  let ctx = null, unlocked = false, override = null, hold = false, finished = null, lastPage = '', baseId = null, musicPlaying = false, external = false;
  const ducks = new Map(), releaseT = new Map(), listeners = new Set();
  const micTracks = new Set();   // 正在收音的麥克風軌道（任何畫面經由 getUserMedia 開的）
  let micPend = 0, micT = 0, micIdle = 0;
  const pos = (() => { try { return JSON.parse(sessionStorage.getItem(POS_KEY) || '{}') || {}; } catch { return {}; } })();
  const decks = [mkDeck(), mkDeck()];
  let cur = null, selected = null;

  function mkDeck() {
    const el = new Audio();
    el.preload = 'none';
    el.loop = C.mode === 'loop';
    try { el.setAttribute('playsinline', ''); el.playsInline = true; } catch { /* 略過 */ }
    try { if (window.YWVoiceOut) window.YWVoiceOut.ignore(el); } catch { /* 略過 */ }   // 配樂的音量走 Web Audio：被擋的時候不要讓「角色聲音輸出」代播
    const d = { el, g: null, id: null, lv: 0, to: 0, dur: FADE_IN, seek: null, ok: false, priming: false, idleT: 0 };
    el.addEventListener('loadedmetadata', () => {
      if (d.seek == null) return;
      const t = d.seek; d.seek = null;
      try { if (t > 0 && (!el.duration || t < el.duration - 3)) el.currentTime = t; } catch { /* 略過 */ }
    });
    el.addEventListener('ended', () => {
      if (d !== cur || el.loop) return;
      finished = d.id; pos[d.id] = 0; d.lv = 0; d.to = 0; savePos(); emit();
    });
    el.addEventListener('pause', () => { if (d === cur && d.to > 0 && !el.ended) { external = true; emit(); } });   // 系統暫停（控制中心、來電）：下一次點畫面接著播
    el.addEventListener('playing', () => { if (d === cur) { external = false; emit(); } });
    el.addEventListener('error', () => { if (d === cur && d.id && el.src !== SILENT) emit(); });
    el.addEventListener('playing', () => { if (!d.priming && !el.muted) d.ok = true; });   // 真的出聲播起來了：這台已經被啟動過
    return d;
  }
  function route(d) {
    if (!ctx || d.g) return;
    try {
      const src = ctx.createMediaElementSource(d.el);
      d.g = ctx.createGain();
      d.g.gain.value = 0;
      src.connect(d.g); d.g.connect(ctx.destination);
    } catch { d.g = null; }
  }
  const shape = (x) => Math.sin(clamp(x, 0, 1) * Math.PI / 2);   // 等功率：交叉淡化時中間不會凹下去
  function apply(d) {
    const v = shape(d.lv) * C.vol * C.vol;
    if (d.g && ctx) {
      try { d.g.gain.setTargetAtTime(v, ctx.currentTime, 0.025); } catch { d.g.gain.value = v; }
    } else {
      try { d.el.volume = clamp(v, 0, 1); } catch { /* iPhone 不能改音量：沒有 Web Audio 時就照原音量 */ }
    }
  }
  let tickT = 0, lastT = 0;
  function kick() { if (!tickT) { lastT = performance.now(); tickT = setTimeout(tick, 16); } }
  function tick() {
    tickT = 0;
    const now = performance.now(), dt = Math.min(0.5, (now - lastT) / 1000);
    lastT = now;
    let moving = false;
    for (const d of decks) {
      if (d.lv !== d.to) {
        const step = dt / Math.max(0.05, d.dur);
        d.lv = d.lv < d.to ? Math.min(d.to, d.lv + step) : Math.max(d.to, d.lv - step);
        if (d.lv !== d.to) moving = true;
      }
      apply(d);
      if (d.lv <= 0 && d.to <= 0 && !d.el.paused) { remember(d); try { d.el.pause(); } catch { /* 略過 */ } if (d !== cur) park(d); }
    }
    if (moving) tickT = setTimeout(tick, 33);
  }
  function park(d) {   // 換下來的那台：30 秒沒再用就放掉音檔（省記憶體和連線），播到哪裡已經記下來
    if (d.idleT) return;
    d.idleT = setTimeout(() => {
      d.idleT = 0;
      if (d === cur || d.to > 0 || !d.id || !d.el.paused) return;
      remember(d);
      const previous = d.id;
      d.id = null; d.seek = null;
      try { d.el.removeAttribute('src'); d.el.load(); } catch { /* 略過 */ }
      releaseLocal(previous);
    }, 30000);
  }
  function remember(d) {
    if (!d.id || d.el.src === SILENT) return;
    const t = d.el.currentTime || 0;
    if (t > 0) { pos[d.id] = t; savePos(); }
  }
  let posT = 0;
  function savePos() { if (posT) return; posT = setTimeout(() => { posT = 0; try { sessionStorage.setItem(POS_KEY, JSON.stringify(pos)); } catch { /* 略過 */ } }, 800); }
  function load(d, id, fromStart) {
    remember(d);
    try { d.el.pause(); } catch { /* 略過 */ }
    const previous = d.id;
    d.id = id; d.lv = 0; d.to = 0;
    d.el.loop = C.mode === 'loop';
    d.el.preload = 'auto';
    const t = fromStart || !C.resume ? 0 : (pos[id] || 0);
    d.seek = t > 1 ? t : null;
    d.el.src = TR[id].url;
    releaseLocal(previous);
    apply(d);
  }
  function start(d) {
    if (C.on) audioSess(true);
    let p = null;
    try { p = d.el.play(); } catch (e) { p = Promise.reject(e); }
    if (p && p.then) p.then(() => { d.ok = true; }, (e) => { if (e && e.name === 'NotAllowedError') { d.ok = false; unlocked = false; } emit(); });
  }
  // 頁面的音訊類型（iPhone／iPad）：playback＝像音樂 App，靜音模式也出聲；關掉配樂時還原成 auto。
  // 重要：類型是 playback 的時候，系統會直接拒絕開麥克風（getUserMedia 回 InvalidStateError「AudioSession category is not
  // compatible with audio capture」，語音辨識也收不到聲音）；麥克風開著時改成 playback，系統還會把麥克風切斷。
  // 所以只要有人要用麥克風（通話、按住說話、語音輸入、測試麥克風），就先還原成 auto（收音時系統自己用 play-and-record），用完才設回 playback。
  let sessType = '';
  function micLive() {
    for (const t of [...micTracks]) { let dead = true; try { dead = t.readyState === 'ended'; } catch { dead = true; } if (dead) micTracks.delete(t); }
    return micTracks.size > 0;
  }
  function micBusy() { return micPend > 0 || micLive() || ducks.has('mic') || ducks.has('rec'); }
  function audioSess(on) {
    if (!AS) return;
    const want = on && !micBusy() ? 'playback' : 'auto';
    if (sessType === want && AS.type === want) return;
    try { AS.type = want; sessType = want; } catch { /* 不支援 */ }
  }
  /** 要開麥克風或語音辨識之前呼叫（同步生效）：把音訊類型讓出來，系統才肯開麥克風 */
  function micPrep() {
    if (!AS) return;
    try { if (AS.type !== 'auto' && AS.type !== 'play-and-record') AS.type = 'auto'; sessType = AS.type; } catch { /* 不支援 */ }
  }
  // 麥克風都關掉之後（連續兩次檢查都沒人在用）才把類型設回 playback，免得辨識重啟的空檔來回切
  function micWatch() {
    micIdle = 0;
    if (micT) return;
    micT = setInterval(() => {
      if (micBusy()) { micIdle = 0; return; }
      if (++micIdle < 2) return;
      clearInterval(micT); micT = 0;
      if (C.on) audioSess(true);
      sync();
    }, 600);
  }
  function patchMic(win) {
    try {
      const md = win.navigator && win.navigator.mediaDevices;
      if (!md || typeof md.getUserMedia !== 'function' || md.__wosOstMic) return;
      const orig = md.getUserMedia.bind(md);
      md.getUserMedia = function (c) {
        if (!c || !c.audio) return orig(c);
        micPend++; micPrep();
        const run = () => { try { return Promise.resolve(orig(c)); } catch (e) { return Promise.reject(e); } };
        const settle = () => { micPend = Math.max(0, micPend - 1); micWatch(); };
        return run().catch((e) => {
          // 音訊類型還沒切好：再讓一次、等一下重試
          if (!AS || !e || e.name !== 'InvalidStateError') throw e;
          micPrep();
          return new Promise((r) => setTimeout(r, 260)).then(() => { micPrep(); return run(); });
        }).then((s) => {
          try { for (const t of s.getAudioTracks()) micTracks.add(t); } catch { /* 略過 */ }
          settle();
          return s;
        }, (e) => { settle(); throw e; });
      };
      Object.defineProperty(md, '__wosOstMic', { value: true });
    } catch { /* 拿不到就算了 */ }
  }

  // ---------- 現在該放什麼 ----------
  let subPage = null, subFor = null;   // 畫面裡疊開的那一層（聊天裡的朋友圈）：用那一層的配樂
  function topPage() { let p = 'Home'; try { p = OS.current || 'Home'; } catch { p = 'Home'; } return subPage && subFor === p ? subPage : p; }
  function introSound() { try { const o = JSON.parse(localStorage.getItem('warmth.intro.settings') || 'null'); return !o || o.sound !== false; } catch { return true; } }
  function dreamAudible() {   // 開場在前面，或平板上當背景的開場場景（它會播自己的音樂；開場音效關掉時就由配樂接手）
    if (html.classList.contains('wos-dreaming')) return true;
    const dz = document.querySelector('.wos-opening');
    return !!dz && (dz.classList.contains('front') || (!dz.classList.contains('wall') && !dz.classList.contains('covered') && introSound()));
  }
  function blockReason() {
    if (!html.classList.contains('wos-on') || html.classList.contains('wos-legacy')) return 'away';
    if (html.classList.contains('wos-boot') || dreamAudible()) return 'intro';
    if (document.hidden) return 'background';
    if (musicPlaying) return 'music';
    if (hold) return 'hold';
    for (const [r, lv] of ducks) if (lv <= 0) return r;
    return '';
  }
  function softLevel() { let m = 1; for (const lv of ducks.values()) if (lv > 0) m = Math.min(m, lv); return m; }
  function want(page) {
    if (override) return override;
    if (!C.on) return null;
    if (page === 'OST') return baseId;   // 在配樂設定頁：維持剛剛在播的那首
    const id = trackFor(page);
    if (!library && LOCAL_RE.test(id) && !document.hidden) void localReady();
    return id && id !== 'none' && TR[id] ? id : null;
  }
  let syncing = false, again = false;
  function sync() {
    if (retired) return;
    if (syncing) { again = true; return; }
    syncing = true;
    try {
      const page = topPage();
      if (page !== 'OST' && override) override = null;   // 離開設定頁就不再試聽
      if (page !== lastPage) { if (page !== 'OST') finished = null; lastPage = page; }
      let id = want(page);
      if (page !== 'OST' && !override) baseId = id;
      if (id && id === finished && !override) id = null;   // 播一次：播完就安靜，換 App 再回來才重播
      const block = blockReason();
      let d = id ? decks.find((x) => x.id === id) : null;
      // Resolving the current selection must not open a stream. In
      // particular, preload="metadata" can still transfer a whole file.
      selected = id;
      if (id && !d && unlocked && !block) {
        const [a,b] = decks;
        d = decks.find(x => !x.id) ||
          (a.lv === b.lv ? (cur === a ? b : a) : a.lv < b.lv ? a : b);
        load(d, id, id === override);
      }
      if (d) { clearTimeout(d.idleT); d.idleT = 0; }
      for (const x of decks) {
        if (x !== d && x.id && x.el.paused) park(x);
        const to = x === d && !block && unlocked ? softLevel() : 0;
        if (to !== x.to) { x.dur = HARD ? 0.05 : to > x.lv ? (x === cur && x.lv > 0 ? UNDUCK : FADE_IN) : (x === d ? DUCK : FADE_OUT); x.to = to; }
      }
      cur = d;
      if (d && d.to > 0 && d.el.paused) start(d);
      if (decks.some(x => x.lv !== x.to || (!x.to && !x.el.paused))) kick();
      notify(page, id, block);
    } finally { syncing = false; }
    if (again) { again = false; sync(); }
  }

  // ---------- 碰畫面：建立 Web Audio、讓兩台播放器都「被使用者啟動過」（沒成功的下一次點擊再試） ----------
  const STRONG = { touchend: 1, click: 1, keydown: 1, mouseup: 1 };   // 每個瀏覽器都算「使用者操作」的事件
  function needsPrime(d) {
    // On Linux WebKit an idle player's silent stream can still be decoding
    // when navigation assigns its first real source. Leave the spare player
    // empty and avoid that extra pipeline. iOS still primes both on gesture.
    return !d.ok && !d.priming && (!linuxWebKit || !!d.id);
  }
  function prime(d, strong) {
    if (!needsPrime(d)) return;
    if (d === cur && d.to > 0) return;   // 要播的那台：同一次點擊裡就直接播
    const el = d.el, mute = !d.g;   // 沒走 Web Audio 的（舊 iPhone）：先靜音再播，才不會聽到一小段
    if (!d.id && el.src !== SILENT) { try { el.src = SILENT; } catch { /* 略過 */ } }
    if (mute) el.muted = true;
    d.priming = true;
    let p = null;
    try { p = el.play(); } catch { p = null; }
    const done = (good) => {
      d.priming = false;
      if (good && (!mute || strong)) d.ok = true;   // 靜音播放不需要點擊也會成功：只有在確定算數的點擊裡才當作啟動過
      if (!(d === cur && d.to > 0)) { try { el.pause(); } catch { /* 略過 */ } }
      if (mute) el.muted = false;
    };
    if (p && p.then) p.then(() => done(true), () => done(false)); else done(false);
  }
  function poke(e) {
    if (retired) return;
    // 已關閉配樂時，聊天、打字等操作不用建立 AudioContext 或播放靜音檔。明確試聽例外。
    if (!C.on && !override) return;
    if (e && e.isTrusted === false) return;   // 程式自己發的點擊不算（也解不了瀏覽器的自動播放限制）
    const strong = !e || !e.type || !!STRONG[e.type];
    const need = !unlocked || (USE_WA && (!ctx || ctx.state !== 'running')) || decks.some(needsPrime) || (cur && cur.to > 0 && cur.el.paused) || external;
    if (!need) return;
    if (C.on) audioSess(true);
    if (!ctx && USE_WA) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) { ctx = new AC(); decks.forEach(route); ctx.onstatechange = () => { lastSig = ''; emit(); }; }
      } catch { ctx = null; }
    }
    if (ctx && ctx.state !== 'running') { try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch { /* 略過 */ } }
    if (!unlocked) { unlocked = true; decks.forEach((d) => { if (d.id) d.el.preload = 'auto'; }); }
    external = false;
    sync();
    if (cur && cur.to > 0 && cur.el.paused) start(cur);
    decks.forEach((d) => prime(d, strong));
  }
  const GEST = ['pointerup', 'touchend', 'click', 'keydown'];
  function hook(win) {
    if (!win) return;
    try { if (window.YWVoiceOut) window.YWVoiceOut.hook(win); } catch { /* 略過 */ }   // 角色聲音輸出（yw-voice-out.js）：畫面一載入就掛上，被擋的語音才接得住
    try { if (win.__wosOst) return; Object.defineProperty(win, '__wosOst', { value: true }); } catch { return; }
    GEST.forEach((t) => { try { win.addEventListener(t, poke, true); } catch { /* 略過 */ } });
    patchMic(win); patchASR(win);   // 最上層也要：通話、語音輸入在最上層開麥克風
    if (win !== window) { patchMedia(win); patchSpeech(win); }
  }

  // ---------- 別的聲音：語音訊息、影片壓低；按住說話停下；開場自己的音樂停下 ----------
  const media = new Set();
  let pruneT = 0;
  function patchMedia(win) {
    try {
      const P = win.HTMLMediaElement && win.HTMLMediaElement.prototype;
      if (!P || P.__wosOst) return;
      const orig = P.play;
      P.play = function () { const r = orig.apply(this, arguments); try { watch(this); } catch { /* 略過 */ } return r; };
      Object.defineProperty(P, '__wosOst', { value: true });
      for (const el of win.document.querySelectorAll('audio,video')) if (!el.paused) watch(el);
    } catch { /* 拿不到就算了 */ }
  }
  function watch(el) {
    if (!el.__wosOstW) {
      el.__wosOstW = true;
      const chk = () => check(el);
      ['playing', 'pause', 'ended', 'emptied', 'error', 'volumechange', 'durationchange'].forEach((t) => el.addEventListener(t, chk));
    }
    check(el);
  }
  function alive(el) { try { const v = el.ownerDocument && el.ownerDocument.defaultView; return !!(v && v.frameElement && v.frameElement.isConnected); } catch { return false; } }
  function audible(el) {
    if (!alive(el) || el.paused || el.ended || el.muted || el.volume === 0 || el.error) return false;   // 載入失敗的播放器 paused 會停在 false：不算在出聲，不然配樂會一直被壓低
    const s = el.currentSrc || el.src || '';
    if (/^data:audio\/wav/.test(s)) return false;   // 解鎖用的無聲音檔
    if (Number.isFinite(el.duration) && el.duration > 0 && el.duration < 1.2) return false;   // 很短的音效
    return true;
  }
  function inDream(el) { try { const fe = el.ownerDocument.defaultView.frameElement; return !!(fe && fe.closest('.wos-opening')); } catch { return false; } }
  function check(el) {
    if (audible(el)) media.add(el); else media.delete(el);
    let dream = false, other = false;
    for (const m of media) { if (inDream(m)) dream = true; else other = true; }
    duck('dream', dream, 0);
    duck('media', other, 0.14);
    if (media.size && !pruneT) pruneT = setInterval(() => { for (const m of [...media]) check(m); if (!media.size) { clearInterval(pruneT); pruneT = 0; } }, 1500);
  }
  const tts = new Set();
  let ttsT = 0;
  function patchSpeech(win) {
    try {
      const S = win.speechSynthesis;
      if (!S || S.__wosOst || typeof S.speak !== 'function') return;
      const orig = S.speak.bind(S);
      S.speak = function (u) {
        if (u && u.volume === 0) return orig(u);   // 無聲的那一句（各處用來「啟動朗讀」的）：不用壓低配樂
        duck('tts', true, 0.16);
        tts.add(S);
        if (!ttsT) ttsT = setInterval(() => {
          let any = false;
          for (const s of tts) { try { if (s.speaking || s.pending) any = true; } catch { /* 略過 */ } }
          if (!any) { clearInterval(ttsT); ttsT = 0; tts.clear(); duck('tts', false); }
        }, 400);
        return orig(u);
      };
      Object.defineProperty(S, '__wosOst', { value: true });
    } catch { /* 略過 */ }
  }
  const asr = new Set();
  function patchASR(win) {
    ['SpeechRecognition', 'webkitSpeechRecognition'].forEach((n) => {
      try {
        const SR = win[n], P = SR && SR.prototype;
        if (!P || P.__wosOst || typeof P.start !== 'function') return;
        const st = P.start;
        P.start = function () {
          const rec = this;
          asr.add(rec); duck('mic', true, 0);
          if (!rec.__wosOstR) {
            rec.__wosOstR = true;
            ['end', 'error'].forEach((t) => rec.addEventListener(t, () => { asr.delete(rec); if (!asr.size) duck('mic', false); }));
          }
          try { return st.apply(this, arguments); } catch (e) { asr.delete(rec); if (!asr.size) duck('mic', false); throw e; }
        };
        Object.defineProperty(P, '__wosOst', { value: true });
      } catch { /* 略過 */ }
    });
  }
  function duck(r, on, lv = 0) {
    clearTimeout(releaseT.get(r)); releaseT.delete(r);
    if (on) { if (r === 'mic' || r === 'rec') micPrep(); if (ducks.get(r) === lv) return; ducks.set(r, lv); sync(); return; }
    if (!ducks.has(r)) return;
    releaseT.set(r, setTimeout(() => { releaseT.delete(r); ducks.delete(r); if ((r === 'mic' || r === 'rec') && C.on) audioSess(true); sync(); }, 500));
  }

  // ---------- 通知：設定頁、鎖定畫面的「正在播放」、有自己音樂的畫面 ----------
  function state() {
    const d = cur, t = selected ? TR[selected] : null;
    let at = t && C.resume && !override ? pos[t.id] || 0 : 0, dur = t ? t.dur : 0;
    try { if (d && d.el.src !== SILENT) { at = d.el.currentTime || 0; if (Number.isFinite(d.el.duration) && d.el.duration > 0) dur = d.el.duration; } } catch { /* 略過 */ }
    return {
      on: C.on, page: lastPage, pageName: APP[lastPage] ? APP[lastPage].name : lastPage === 'OST' ? 'App 配樂' : '',
      id: t ? t.id : null, track: t, playing: !!(d && t && d.to > 0 && !d.el.paused && (!d.g || (ctx && ctx.state === 'running'))), level: d ? d.lv : 0,
      block: blockReason(), soft: softLevel() < 1, waiting: !unlocked, preview: override, hold, finished, at, dur,
    };
  }
  function emit() {
    const st = state();
    for (const fn of [...listeners]) { try { fn(st); } catch { /* 略過 */ } }
    session(st);
  }
  let lastSig = '';
  function notify(page, id, block) {
    const sig = [page, id, block, override, unlocked, hold, C.on].join('|');
    if (sig === lastSig) return;
    lastSig = sig;
    emit();
    for (const f of document.querySelectorAll('iframe')) {
      try { const w = f.contentWindow; if (w && w.CustomEvent) w.dispatchEvent(new w.CustomEvent('wos-ost', { detail: { page, track: id } })); } catch { /* 跨網域的不管 */ }
    }
  }
  const arts = {};
  function art(t) {
    if (arts[t.id]) return arts[t.id];
    try {
      const c = document.createElement('canvas'); c.width = c.height = 256;
      const g = c.getContext('2d'), lg = g.createLinearGradient(0, 0, 256, 256);
      lg.addColorStop(0, t.a); lg.addColorStop(1, t.b);
      g.fillStyle = lg; g.fillRect(0, 0, 256, 256);
      g.fillStyle = 'rgba(255,255,255,.85)';
      g.beginPath(); g.arc(128, 128, 54, 0, Math.PI * 2); g.fill();
      g.fillStyle = t.b; g.beginPath(); g.arc(128, 128, 12, 0, Math.PI * 2); g.fill();
      arts[t.id] = c.toDataURL('image/png');
    } catch { arts[t.id] = ''; }
    return arts[t.id];
  }
  let sessId = null, sessOn = false;
  function session(st) {
    const ms = navigator.mediaSession;
    if (!ms) return;
    try {
      if (st.playing && st.track) {
        if (sessId !== st.track.id + '|' + st.page) {
          sessId = st.track.id + '|' + st.page;
          const a = art(st.track);
          ms.metadata = new window.MediaMetadata({ title: st.track.name, artist: 'WARMTH OS · ' + (st.preview ? '試聽' : st.pageName || 'App 配樂'), album: 'App 配樂', artwork: a ? [{ src: a, sizes: '256x256', type: 'image/png' }] : [] });
        }
        if (!sessOn) {
          sessOn = true;
          ms.setActionHandler('play', () => { hold = false; poke(); sync(); });
          ms.setActionHandler('pause', () => { hold = true; sync(); });
          try { ms.setActionHandler('stop', () => { hold = true; sync(); }); } catch { /* 不支援 */ }
        }
        ms.playbackState = 'playing';
      } else if (sessOn) {
        ms.playbackState = 'paused';
      }
    } catch { /* 不支援 */ }
  }

  // ---------- 接上外殼 ----------
  try {
    OS.music.on((st) => { const p = !!(st && st.playing); if (p !== musicPlaying) { musicPlaying = p; sync(); } });
    musicPlaying = !!(OS.music.state && OS.music.state.playing);
  } catch { /* 沒有音樂面板 */ }
  hook(window);
  document.addEventListener('load', (e) => { const t = e.target; if (t && t.tagName === 'IFRAME') { try { hook(t.contentWindow); } catch { /* 跨網域 */ } } }, true);
  // 畫面還在載入（字型、圖片慢）時就先聽它的點擊：不等 load，不然第一個畫面（例如剛進來的角色創建）點了也解不開聲音
  const hookAll = () => { for (const f of document.querySelectorAll('iframe')) { try { const w = f.contentWindow; if (w && w.document && w.location.href !== 'about:blank') hook(w); } catch { /* 跨網域 */ } } };
  hookAll();
  // bridge.js registers during parsing. The capture listener above
  // covers plain frames, including those added after shell startup.
  window.addEventListener('pageshow', hookAll);
  new MutationObserver(() => sync()).observe(html, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) decks.forEach((d) => { remember(d); if (d.lv > 0 || !d.el.paused) { d.lv = 0; d.to = 0; apply(d); try { d.el.pause(); } catch { /* 略過 */ } } });
    else if ((C.on || override) && ctx && ctx.state !== 'running') { try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch { /* 略過 */ } }
    sync();
  });
  // The old shell can briefly remain alive during an identity switch.
  // Stop output and drop only runtime handles, never the stored tracks.
  document.addEventListener('yw:owner-leaving', () => {
    retired = true;
    clearTimeout(tickT);
    clearTimeout(posT);
    cur = selected = override = baseId = finished = null;
    for (const d of decks) {
      clearTimeout(d.idleT);
      d.id = null; d.lv = d.to = 0;
      try { d.el.pause(); d.el.removeAttribute('src'); d.el.load(); } catch {}
    }
    for (const id of localURLs.keys()) releaseLocal(id);
    for (const t of TRACKS) if (t.local) delete TR[t.id];
    relist();
    listeners.clear();
    ldbP?.then(db => db.close()).catch(() => {});
    try { ctx?.close()?.catch(() => {}); } catch {}
    if (sessOn) try {
      const ms = navigator.mediaSession;
      ms.metadata = null;
      ms.playbackState = 'none';
      for (const action of ['play','pause','stop']) ms.setActionHandler(action,null);
    } catch {}
  },{once:true});
  window.addEventListener('pagehide', () => { if (retired) return; decks.forEach(remember); try { sessionStorage.setItem(POS_KEY, JSON.stringify(pos)); } catch { /* 略過 */ } });
  window.addEventListener('storage', (e) => { if (e.key === KEY) { C = readCfg(); decks.forEach((d) => { d.el.loop = C.mode === 'loop'; apply(d); }); lastSig = ''; sync(); } });
  setTimeout(() => { hookAll(); sync(); }, 0);

  // 切到「開」的當次點擊會先經過捕獲階段，此時仍是關閉狀態。設定寫完再於同次操作啟動。
  function enableOnGesture(wasOff) {
    if (wasOff && C.on && (!navigator.userActivation || navigator.userActivation.isActive)) poke();
  }
  function setConfig(patch) {
    if (!patch || typeof patch !== 'object') return;
    const wasOff = !C.on;
    if ('on' in patch) { C.on = !!patch.on; audioSess(C.on); }
    if ('vol' in patch && Number.isFinite(+patch.vol)) C.vol = clamp(+patch.vol, 0, 1);
    if ('mode' in patch) { C.mode = patch.mode === 'once' ? 'once' : 'loop'; finished = null; decks.forEach((d) => { d.el.loop = C.mode === 'loop'; }); }
    if ('resume' in patch) { C.resume = !!patch.resume; if (!C.resume) for (const k of Object.keys(pos)) delete pos[k]; savePos(); }
    writeCfg();
    decks.forEach(apply);
    lastSig = '';
    enableOnGesture(wasOff);
    sync();
  }

  window.WarmthOST = Object.freeze({
    version: '1.0.0',
    get tracks() { return TRACKS; },
    /** 匯入自己的音樂（只存在這台裝置）、刪掉、等本機的歌讀好 */
    addLocal, removeLocal, get localReady() { return localReady(); },
    isLocal: (id) => !!(TR[id] && TR[id].local),
    apps: APPS,
    groups: GROUPS,
    track: (id) => TR[id] || null,
    app: (page) => APP[page] || null,
    get config() { return { on: C.on, vol: C.vol, mode: C.mode, resume: C.resume, map: Object.assign({}, C.map) }; },
    get state() { return state(); },
    /** 這個畫面用哪首（id 或 "none"） */
    trackFor,
    /** 這個畫面是不是還用預設 */
    isDefault: (page) => !Object.prototype.hasOwnProperty.call(C.map, page),
    /** 換某個畫面的配樂：id、"none"（無音樂）或 null（恢復預設） */
    set(page, id) {
      if (!APP[page]) return;
      if (id == null || id === APP[page].def) delete C.map[page];
      else if (id === 'none' || TR[id]) C.map[page] = id;
      writeCfg(); lastSig = ''; sync();
    },
    resetAll() {
      const wasOff = !C.on;
      C = Object.assign({}, DEF, { map: {} });
      writeCfg();
      audioSess(true);
      decks.forEach((d) => { d.el.loop = true; apply(d); });
      finished = null;
      lastSig = '';
      enableOnGesture(wasOff);
      sync();
    },
    setConfig,
    /** 試聽（只在配樂設定頁有效，離開就停） */
    preview(id) { if (!TR[id]) return; override = override === id ? null : id; finished = null; hold = false; poke(); lastSig = ''; sync(); },
    stopPreview() { if (!override) return; override = null; lastSig = ''; sync(); },
    get previewing() { return override; },
    /** 暫停／繼續（像鎖定畫面的播放鍵） */
    toggle() { hold = !hold; if (!hold) poke(); lastSig = ''; sync(); return !hold; },
    /** 這個畫面現在是不是由配樂負責背景音樂（有自己音樂的畫面用來決定要不要關掉自己的） */
    owns: (page) => !!(C.on && !QUIET.has(page) && trackFor(page) !== 'none'),
    duck,
    /** 要開麥克風之前呼叫：把 iPhone／iPad 的音訊類型讓出來（playback 時系統會拒絕開麥克風） */
    micPrep,
    get micBusy() { return micBusy(); },
    sync,
    /** 畫面裡疊開了另一個畫面（null＝收起來了） */
    sub(page) { subPage = page && typeof page === 'string' ? page : null; try { subFor = subPage ? OS.current || 'Home' : null; } catch { subFor = null; } lastSig = ''; sync(); },
    unlock: poke,
    /** 畫面一載入就來登記（bridge.js 呼叫），點這個畫面也算解開聲音 */
    hookFrame(win) { try { if (win && win !== window && win.location.href !== 'about:blank') hook(win); } catch { /* 略過 */ } },
    on(fn) { if (typeof fn !== 'function') return () => {}; listeners.add(fn); return () => listeners.delete(fn); },
  });
})();
