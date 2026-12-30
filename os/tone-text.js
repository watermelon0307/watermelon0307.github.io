/* 跟著明暗換的句子（WarmthTone）
   霧那種亮的配色和夜那種暗的配色，問候、空白畫面、通知中心、外觀說明各有一句；其他字（按鈕、錯誤、付款、安全提示）一律不換。
   - WarmthTone.text(key, {n: 名字})：照現在的 html.wk-night 與語言取字。
   - WarmthTone.greet(date)：主畫面那句，再看時段。
   - 明暗真的換了（bridge.js、warmth-os.js 發 'wos:night'）或換了語言，這一頁自己重畫。
   句子也放進 os/i18n.js 的字串表（key：mood.<名字>.day／.night），有載 i18n.js 的頁面可以直接 t()；
   主畫面和外殼沒有載那份大字串表，所以這裡自己認得語言。 */
(function (host) {
  'use strict';
  if (host.WarmthTone) return;
  var CODES = ['zh-Hant', 'zh-Hans', 'ja', 'ko', 'en'];
  // 每句：[亮, 暗]，順序同 CODES
  var T = {
    'home.am': [['早，今天慢慢來', '早，今天慢慢来', 'おはよう、ゆっくりいこう', '좋은 아침, 천천히 해요', 'Morning. Take it slow'], ['早，讓眼睛慢慢醒', '早，让眼睛慢慢醒', 'おはよう、目はゆっくり覚まして', '좋은 아침, 눈은 천천히 떠요', 'Morning. Let your eyes wake up slowly']],
    'home.pm': [['午後的光正好', '午后的光正好', '午後の光がきれい', '오후 햇살이 딱 좋아요', 'The afternoon light is lovely'], ['午後，躲進陰涼裡歇一下', '午后，躲进阴凉里歇一下', '午後、日陰でひと休み', '오후, 그늘에서 잠깐 쉬어요', 'Afternoon. Rest in the shade a while']],
    'home.eve': [['晚上好，燈還亮著', '晚上好，灯还亮着', 'こんばんは、灯りはついてるよ', '좋은 저녁, 불은 켜 두었어요', 'Good evening. The lights are on'], ['晚上好，燈調暗了', '晚上好，灯调暗了', 'こんばんは、灯りを落としたよ', '좋은 저녁, 불을 낮췄어요', 'Good evening. The lights are low']],
    'home.late': [['夜深了，早點休息', '夜深了，早点休息', '夜も遅いよ、早めに休んで', '밤이 깊었어요, 일찍 쉬어요', 'It is late. Get some rest'], ['夜深了，慢慢放下今天', '夜深了，慢慢放下今天', '夜更けだね、今日はもうおしまい', '밤이 깊었어요, 오늘은 내려놓아요', 'It is late. Let today go']],
    'chat': [['跟{n}說第一句話吧', '跟{n}说第一句话吧', '{n}に最初のひとことを', '{n}에게 첫마디를 건네 보세요', 'Say your first words to {n}'], ['靜靜的，正好跟{n}說說話', '静静的，正好跟{n}说说话', '静かだから、{n}と話そう', '조용하니까 {n}에게 말을 걸어 봐요', 'It is quiet. A good time to talk with {n}']],
    'chat.sub': [['在忙什麼、吃了沒，都可以', '在忙什么、吃了没，都可以', '今していること、ごはんのこと、なんでも', '뭐 하는지, 밥은 먹었는지, 뭐든 좋아요', 'What you are up to, what you ate, anything'], ['小聲說也沒關係', '小声说也没关系', '小さな声でも大丈夫', '작은 목소리도 괜찮아요', 'A whisper is fine too']],
    'lock': [['今天也記得喝口水', '今天也记得喝口水', '今日もお水を忘れずに', '오늘도 물 한 잔 잊지 마세요', 'Remember to drink some water today'], ['看完就讓眼睛歇一歇', '看完就让眼睛歇一歇', '見終わったら目を休めてね', '다 봤으면 눈을 쉬게 해 주세요', 'Rest your eyes when you are done']],
    'look': [['挑個清爽的樣子：配色、桌布、字體、圖示、鍵盤、聊天室', '挑个清爽的样子：配色、壁纸、字体、图标、键盘、聊天室', 'さわやかな見た目に：配色、壁紙、フォント、アイコン、キーボード、チャット', '산뜻하게 꾸며 보세요: 색상, 배경화면, 글꼴, 아이콘, 키보드, 채팅방', 'Pick a fresh look: colors, wallpaper, fonts, icons, keyboard, chats'], ['挑個不刺眼的樣子：配色、桌布、字體、圖示、鍵盤、聊天室', '挑个不刺眼的样子：配色、壁纸、字体、图标、键盘、聊天室', '目にやさしい見た目に：配色、壁紙、フォント、アイコン、キーボード、チャット', '눈이 편하게 꾸며 보세요: 색상, 배경화면, 글꼴, 아이콘, 키보드, 채팅방', 'Pick a look that is easy on the eyes: colors, wallpaper, fonts, icons, keyboard, chats']]
  };

  function norm(c) {
    c = String(c || '').trim(); if (CODES.indexOf(c) >= 0) return c; var l = c.toLowerCase();
    return /^zh[-_]?(hans|cn|sg)/.test(l) || l === 'zh' ? 'zh-Hans' : /^zh/.test(l) ? 'zh-Hant' : /^ja/.test(l) ? 'ja' : /^ko/.test(l) ? 'ko' : /^en/.test(l) ? 'en' : '';
  }
  // 整張表換成 i18n.js 的形狀
  function dict() {
    var out = {};
    Object.keys(T).forEach(function (k) { ['day', 'night'].forEach(function (m, i) { var r = out['mood.' + k + '.' + m] = {}; CODES.forEach(function (c, j) { r[c] = T[k][i][j]; }); }); });
    return out;
  }
  // Home does not need to download the full Settings dictionary.
  var LABELS = {
    'desk.boardLoading': ["載入畫板中…", "正在加载画板…", "ボードを読込中…", "보드 불러오는 중…", "Loading board…"],
    'desk.boardRetry': ["重試載入畫板", "重新加载画板", "ボードを再読込", "보드 다시 불러오기", "Retry board"],
  };

  // Only strings and helpers are shared. The child owns its listeners,
  // locale and palette. The shell keeps no registry of rendered windows.
  function mount(root) {
    if (!root || root.WarmthTone) return;
    if (root !== host && (root.top !== host || root.location.origin !== host.location.origin)) return;
    var document = root.document, navigator = root.navigator;
    function label(key) {
      var row = LABELS[key];
      return row ? row[CODES.indexOf(lang())] || row[0] : '';
    }
    // 跟 os/i18n.js 同一套：存過的語言 → 瀏覽器的語言 → 繁中
    function lang() {
      var I = root.WarmthI18n; if (I && I.lang) return I.lang();
      var l = ''; try { l = norm(root.localStorage.getItem('warmth.lang')); } catch (e) { /* 略過 */ }
      if (!l) try { (navigator.languages || [navigator.language]).some(function (c) { l = norm(c); return !!l; }); } catch (e) { /* 略過 */ }
      return l || 'zh-Hant';
    }
    function night() { return document.documentElement.classList.contains('wk-night'); }
    function text(key, o) {
      var e = T[key]; if (!e) return '';
      var row = e[night() ? 1 : 0], s = row[CODES.indexOf(lang())] || row[0];
      return o && o.n != null ? s.split('{n}').join(String(o.n)) : s;
    }
    function greet(d) { var h = (d || new Date()).getHours(); return text(h < 5 || h >= 23 ? 'home.late' : h < 12 ? 'home.am' : h < 18 ? 'home.pm' : 'home.eve'); }
    root.WarmthTone = { text: text, greet: greet, night: night, dict: dict, label: label, lang: lang };
    if (root === host) root.WarmthTone.mount = mount;
    if (root.WarmthI18n && root.WarmthI18n.extend) root.WarmthI18n.extend(dict());

    if (typeof document === 'undefined' || !document.addEventListener) return;
    function repaint(event) {
      try {
        var view = root.WOS?.instance?.();
        if (event?.type === 'wos:night' && view?.syncToneText?.()) return;
        view?.setState?.({});
      } catch (e) { /* 頁面還沒好：下次重畫就會換 */ }
    }
    document.addEventListener('wos:night', repaint);
    document.addEventListener('warmth:lang', repaint);
    if (!root.WarmthI18n) root.addEventListener('storage', function (e) { if (!root.WarmthI18n && e.key === 'warmth.lang') repaint(); });
  }
  mount(host);
})(window);
