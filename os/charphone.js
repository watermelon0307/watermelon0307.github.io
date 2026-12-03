/* 角色手機 CHARACTER PHONE · 手機系統本體（window.CharPhone）
 *
 * 一部可以操作的虛構手機：鎖定畫面 → 桌面（多頁、Dock、資料夾、長按快捷選單）→ App → 多工；
 * 下拉通知中心（左半）與控制中心（右半）；音量／亮度／深色模式是這部虛擬手機自己的狀態。
 * 最上面那一條在「手機外面」：離開回餘溫、切換要看誰的手機。
 *
 * 資料：charphone-engine.js（依人設生成、會隨時間長東西、存在這台裝置）；能從餘溫拿到的真資料
 *       （角色清單、你和 TA 的對話、TA 在 ANGEL.NET 發過的貼文、TA 傳過的照片）才標成真的，拿不到就老實顯示空狀態。
 * 界線：這不是任何人的真實裝置；不讀真人手機、通訊、密碼、定位；沒有破解鎖定的玩法（鎖定畫面只有上滑）。
 * 看不見的時候（外殼蓋住、收到背景、分頁隱藏）計時、動畫、聲音全部停掉。
 * App 內容在 charphone-apps.js（CharPhone.app(id, def) 登記）。
 */
(function () {
  'use strict';
  var W = window.WOS || null, E = window.CPEngine, A = window.CPArt, I = window.WarmthI18n || null;
  var root = document.getElementById('cproot'), stage = document.getElementById('cpstage'), sheetEl = document.getElementById('cpsheet'), toastEl = document.getElementById('cptoast');
  var TOP = window; try { if (window.top && window.top.document) TOP = window.top; } catch (e) { TOP = window; }
  var RM = false; try { RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { RM = false; }

  // ---------- 多語（外框與 App 名稱；手機裡的生成內容是繁體中文） ----------
  var LANGS = ['zh-Hant', 'zh-Hans', 'ja', 'ko', 'en'];
  var DICT = {
    'cp.title': ['角色手機', '角色手机', 'キャラのスマホ', '캐릭터의 폰', 'Character Phone'],
    'cp.exit': ['餘溫', '余温', 'WARMTH', 'WARMTH', 'WARMTH'],
    'cp.exit.aria': ['返回餘溫', '返回余温', 'WARMTH に戻る', 'WARMTH로 돌아가기', 'Back to WARMTH'],
    'cp.sub': ['依角色設定生成的虛構內容', '依角色设定生成的虚构内容', '設定から生成したフィクション', '설정으로 생성한 가상 콘텐츠', 'Fiction generated from the character sheet'],
    'cp.of': ['{n} 的手機', '{n} 的手机', '{n} のスマホ', '{n}의 폰', "{n}'s phone"],
    'cp.loading': ['正在開機…', '正在开机…', '起動中…', '부팅 중…', 'Starting up…'],
    'cp.none': ['還沒有角色', '还没有角色', 'キャラクターがいません', '아직 캐릭터가 없어요', 'No characters yet'],
    'cp.none.sub': ['先在餘溫建立一位角色，TA 的手機才會出現在這裡。', '先在余温建立一位角色，TA 的手机才会出现在这里。', 'WARMTH でキャラクターを作ると、ここにスマホが現れます。', 'WARMTH에서 캐릭터를 만들면 여기에 폰이 나타납니다.', 'Create a character in WARMTH and their phone will appear here.'],
    'cp.off': ['現在連不上餘溫的角色資料', '现在连不上余温的角色资料', 'WARMTH のキャラクター情報に接続できません', 'WARMTH 캐릭터 데이터에 연결할 수 없어요', "Can't reach WARMTH's character data"],
    'cp.off.sub': ['請從餘溫主畫面打開這個 App。這裡不會用示範角色頂替。', '请从余温主画面打开这个 App。这里不会用示范角色顶替。', 'WARMTH のホーム画面から開いてください。サンプルで代用はしません。', 'WARMTH 홈 화면에서 열어 주세요. 샘플 캐릭터로 대체하지 않습니다.', 'Open this app from the WARMTH home screen. No demo character is substituted.'],
    'cp.create': ['去建立角色', '去建立角色', 'キャラクターを作る', '캐릭터 만들기', 'Create a character'],
    'cp.retry': ['再試一次', '再试一次', 'もう一度', '다시 시도', 'Try again'],
    'cp.pick': ['看誰的手機', '看谁的手机', '誰のスマホを見る？', '누구의 폰을 볼까요?', 'Whose phone?'],
    'cp.intro.t': ['這是一部虛構的手機', '这是一部虚构的手机', 'これは架空のスマホです', '이것은 가상의 폰입니다', 'This phone is fiction'],
    'cp.intro.b': ['裡面的聯絡人、備忘錄、歌單、消費、行程都是依角色設定生成的虛構內容，不是任何人的真實裝置，也不會讀取真實的手機、通訊、密碼或定位。標了「餘溫」的部分（你們的對話、TA 發過的貼文、TA 傳過的照片）才是餘溫裡真實存在的資料。', '里面的联系人、备忘录、歌单、消费、行程都是依角色设定生成的虚构内容，不是任何人的真实设备，也不会读取真实的手机、通讯、密码或定位。标了「余温」的部分（你们的对话、TA 发过的帖子、TA 传过的照片）才是余温里真实存在的资料。', '連絡先・メモ・プレイリスト・支出・予定はすべて設定から生成したフィクションで、実在の端末ではありません。実際のスマホ・通信・パスワード・位置情報は読み取りません。「WARMTH」と表示された部分（会話、投稿、送られた写真）だけが WARMTH 内の実データです。', '연락처, 메모, 재생목록, 지출, 일정은 모두 설정으로 생성한 가상 콘텐츠이며 실제 기기가 아닙니다. 실제 휴대폰, 통신, 비밀번호, 위치는 읽지 않습니다. "WARMTH" 표시가 있는 부분(대화, 게시물, 받은 사진)만 WARMTH의 실제 데이터입니다.', 'Contacts, notes, playlists, spending and plans are fiction generated from the character sheet. This is not anyone\'s real device and it never reads a real phone, messages, passwords or location. Only the parts marked "WARMTH" (your chat, their posts, photos they sent) are real WARMTH data.'],
    'cp.intro.p': ['TA 沒有分享的部分會直接寫「沒有分享」。這裡沒有破解密碼或繞過鎖定的玩法。', 'TA 没有分享的部分会直接写「没有分享」。这里没有破解密码或绕过锁定的玩法。', '共有していない部分は「共有なし」と表示されます。ロック解除の裏技はありません。', '공유하지 않은 부분은 "공유 안 함"으로 표시됩니다. 잠금을 우회하는 기능은 없습니다.', 'Anything they don\'t share simply says so. There is no passcode cracking or lock bypass here.'],
    'cp.ok': ['知道了', '知道了', 'わかった', '알겠어요', 'Got it'],
    'cp.unlock': ['上滑解鎖', '上滑解锁', '上にスワイプして解除', '위로 밀어 잠금 해제', 'Swipe up to unlock'],
    'cp.nc': ['通知中心', '通知中心', '通知センター', '알림 센터', 'Notifications'],
    'cp.nc.none': ['沒有新的通知', '没有新的通知', '新しい通知はありません', '새 알림이 없습니다', 'No new notifications'],
    'cp.clear': ['全部清除', '全部清除', 'すべて消去', '모두 지우기', 'Clear all'],
    'cp.cc': ['控制中心', '控制中心', 'コントロールセンター', '제어 센터', 'Control Centre'],
    'cp.wifi': ['Wi-Fi', 'Wi-Fi', 'Wi-Fi', 'Wi-Fi', 'Wi-Fi'], 'cp.bt': ['藍牙', '蓝牙', 'Bluetooth', '블루투스', 'Bluetooth'],
    'cp.dnd': ['勿擾', '勿扰', 'おやすみ', '방해 금지', 'Do Not Disturb'], 'cp.silent': ['靜音', '静音', '消音', '무음', 'Silent'], 'cp.dark': ['深色模式', '深色模式', 'ダークモード', '다크 모드', 'Dark Mode'],
    'cp.bri': ['亮度', '亮度', '明るさ', '밝기', 'Brightness'], 'cp.vol': ['音量', '音量', '音量', '음량', 'Volume'],
    'cp.chg': ['充電中', '充电中', '充電中', '충전 중', 'Charging'], 'cp.batt': ['電池', '电池', 'バッテリー', '배터리', 'Battery'],
    'cp.sw.none': ['沒有最近用過的 App', '没有最近用过的 App', '最近使ったアプリはありません', '최근 사용한 앱이 없습니다', 'No recent apps'],
    'cp.home': ['回桌面（點一下或往上滑）', '回桌面（点一下或往上滑）', 'ホームへ（タップまたは上にスワイプ）', '홈으로 (탭 또는 위로 밀기)', 'Home (tap or swipe up)'],
    'cp.back': ['返回', '返回', '戻る', '뒤로', 'Back'], 'cp.tools': ['工具', '工具', 'ツール', '도구', 'Tools'],
    'cp.app.msg': ['訊息', '信息', 'メッセージ', '메시지', 'Messages'], 'cp.app.call': ['電話', '电话', '電話', '전화', 'Phone'], 'cp.app.contacts': ['聯絡人', '联系人', '連絡先', '연락처', 'Contacts'],
    'cp.app.photos': ['相冊', '相册', '写真', '사진', 'Photos'], 'cp.app.notes': ['備忘錄', '备忘录', 'メモ', '메모', 'Notes'], 'cp.app.cal': ['日曆', '日历', 'カレンダー', '캘린더', 'Calendar'],
    'cp.app.music': ['音樂', '音乐', 'ミュージック', '음악', 'Music'], 'cp.app.web': ['瀏覽器', '浏览器', 'ブラウザ', '브라우저', 'Browser'], 'cp.app.wallet': ['錢包', '钱包', 'ウォレット', '지갑', 'Wallet'],
    'cp.app.shop': ['購物', '购物', 'ショッピング', '쇼핑', 'Shopping'], 'cp.app.weather': ['天氣', '天气', '天気', '날씨', 'Weather'], 'cp.app.clock': ['時鐘', '时钟', '時計', '시계', 'Clock'],
    'cp.app.calc': ['計算機', '计算器', '計算機', '계산기', 'Calculator'], 'cp.app.read': ['閱讀', '阅读', '読書', '독서', 'Reading'], 'cp.app.usage': ['螢幕時間', '屏幕时间', 'スクリーンタイム', '스크린 타임', 'Screen Time'],
    'cp.app.settings': ['設定', '设置', '設定', '설정', 'Settings'], 'cp.app.angel': ['ANGEL.NET', 'ANGEL.NET', 'ANGEL.NET', 'ANGEL.NET', 'ANGEL.NET'], 'cp.app.mail': ['郵件', '邮件', 'メール', '메일', 'Mail'],
    'cp.app.health': ['健康', '健康', 'ヘルスケア', '건강', 'Health'], 'cp.app.store': ['應用商店', '应用商店', 'アプリストア', '앱 스토어', 'App Store'], 'cp.app.ach': ['成就', '成就', '実績', '업적', 'Achievements']
  };
  (function () { if (!I || !I.extend) return; var more = {}; Object.keys(DICT).forEach(function (k) { var o = {}; LANGS.forEach(function (l, i) { o[l] = DICT[k][i]; }); more[k] = o; }); I.extend(more); })();
  function T(k, vars) { var s = I && I.t ? I.t(k, DICT[k] ? DICT[k][0] : k) : (DICT[k] ? DICT[k][0] : k); if (vars) for (var v in vars) s = s.replace('{' + v + '}', vars[v]); return s; }
  function appName(id) { return T('cp.app.' + id); }

  // ---------- 小工具 ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 略過 */ } }
  function $(sel, el) { return (el || root).querySelector(sel); }
  function hm(t) { var d = new Date(t); return p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  var WD = ['日', '一', '二', '三', '四', '五', '六'];
  function md(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }
  function dayLabel(t) { var d0 = E.dayStart(Date.now()), d = E.dayStart(t), n = Math.round((d0 - d) / 864e5); return n === 0 ? '今天' : n === 1 ? '昨天' : n === 2 ? '前天' : n === -1 ? '明天' : n > 0 && n < 7 ? '週' + WD[new Date(t).getDay()] : md(t) + '（' + WD[new Date(t).getDay()] + '）'; }
  function when(t) { var n = Date.now() - t; return n < 6e4 && n >= 0 ? '剛剛' : n < 36e5 && n >= 0 ? Math.floor(n / 6e4) + ' 分鐘前' : E.dayKey(t) === E.dayKey(Date.now()) ? hm(t) : dayLabel(t); }
  function money(n) { var s = Math.abs(Math.round(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); return (n < 0 ? '−' : '') + 'NT$ ' + s; }
  function dur(s) { s = Math.max(0, Math.round(s)); var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + p2(m) : m) + ':' + p2(x); }
  function mins(m) { m = Math.round(m); return m >= 60 ? Math.floor(m / 60) + ' 小時 ' + (m % 60 ? m % 60 + ' 分' : '') : m + ' 分鐘'; }
  function asset(u) { u = String(u || ''); return !u ? '' : /^(https?:|data:image\/|blob:)/i.test(u) ? u : u.charAt(0) === '/' ? '..' + u : ''; }
  var tT = 0;
  function toast(m, ms) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, ms || 2400); }
  function acct() {
    var id = ''; try { var Y = TOP.YowenID || window.YowenID, s = Y && Y.session ? Y.session() : null; id = s && s.id ? String(s.id) : ''; } catch (e) { id = ''; }
    return id || 'local';
  }
  function avatar(c, cls) {   // 聯絡人的字頭像（虛構的人沒有照片）
    var n = String((c && c.name) || '?'), ch = n.replace(/^[A-Za-z\- ]+\s/, '').slice(-1) || n.slice(0, 1);
    if (c && c.you) return '<i class="cp-av you ' + (cls || '') + '">' + A.svg('heart') + '</i>';
    if (c && c.grp === 'sys') return '<i class="cp-av sys ' + (cls || '') + '">' + A.svg(c.id === 'bank' ? 'wallet' : 'box') + '</i>';
    return '<i class="cp-av ' + (cls || '') + '" style="--h:' + ((c && c.hue) || 0) + '">' + esc(/[A-Za-z]/.test(ch) ? n.slice(0, 1).toUpperCase() : ch) + '</i>';
  }
  function ownerAv(cls) { var st = S.st, u = asset(st && st.p.avatar); return u ? '<i class="cp-av img ' + (cls || '') + '"><img src="' + esc(u) + '" alt=""></i>' : '<i class="cp-av own ' + (cls || '') + '">' + esc(String(st ? st.p.name : '?').slice(0, 1)) + '</i>'; }

  // ---------- 狀態 ----------
  var S = { acct: acct(), chars: [], ch: null, st: null, th: 'cool', dark: true, err: '', real: { ok: false, conv: null, msgs: null, posts: null, photos: null, state: 'idle' },
    layer: 'lock', page: 0, pages: [], app: '', stacks: {}, recents: [], mem: {}, dev: null, el: {}, paused: false, tickN: 0 };
  var APPS = {};
  var metaKey = function () { return 'warmth.charphone.' + S.acct; };
  function meta() { try { return JSON.parse(lsGet(metaKey()) || '{}') || {}; } catch (e) { return {}; } }
  function setMeta(p) { var m = meta(); for (var k in p) m[k] = p[k]; lsSet(metaKey(), JSON.stringify(m)); }
  var saveT = 0;
  function saveSoon() { clearTimeout(saveT); saveT = setTimeout(function () { E.save(S.st); }, 500); }
  function saveNow() { clearTimeout(saveT); if (S.st) E.save(S.st); }

  // ---------- 聲音：全部是即時合成的原創聲音（歌的試聽、鈴聲、計時器響鈴） ----------
  var AU = { ctx: null, master: null, cur: null, queue: [], qi: 0, playing: false, pos0: 0, t0: 0, sched: 0, step: 0, song: null };
  var SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], penta: [0, 2, 4, 7, 9], dorian: [0, 2, 3, 5, 7, 9, 10] };
  var VOICE = { jirai: ['sine', 'triangle', 'minor', 1.4], bungei: ['triangle', 'sine', 'dorian', 0.8], tech: ['sawtooth', 'square', 'minor', 1.1], sunny: ['triangle', 'triangle', 'major', 1.3], cool: ['sine', 'sine', 'minor', 0.6], art: ['triangle', 'sine', 'dorian', 0.9], gamer: ['square', 'square', 'penta', 1.5], biz: ['sine', 'triangle', 'major', 0.85] };
  function auOk() { return !!(window.AudioContext || window.webkitAudioContext); }
  function auCtx() {
    if (AU.ctx) return AU.ctx; if (!auOk()) return null;
    try { var C = window.AudioContext || window.webkitAudioContext; AU.ctx = new C(); AU.master = AU.ctx.createGain(); AU.master.connect(AU.ctx.destination); auVol(); } catch (e) { AU.ctx = null; }
    return AU.ctx;
  }
  function auVol() { if (AU.master && S.st) AU.master.gain.value = S.st.set.silent ? 0 : Math.pow(S.st.set.vol, 1.6) * 0.5; }
  function tone(f, t, d, type, g) {
    var c = AU.ctx; if (!c) return; var o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.value = f;
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + 0.012); a.gain.exponentialRampToValueAtTime(0.0008, t + d);
    o.connect(a); a.connect(AU.master); o.start(t); o.stop(t + d + 0.03);
  }
  function songOf(tr) {
    var r = E.RNG('song|' + S.st.seed + '|' + tr.id + '|' + tr.title), v = VOICE[S.st.arch] || VOICE.cool, sc = SCALES[v[2]];
    var bpm = Math.round((76 + r() * 52) * (0.8 + v[3] * 0.2)), rootN = 45 + r.int(0, 11), prog = r.pick([[0, 5, 3, 4], [0, 3, 4, 3], [0, 4, 5, 3], [5, 3, 0, 4], [0, 2, 3, 4]]), pat = [];
    for (var i = 0; i < 16; i++) pat.push(r() < 0.72 ? r.int(0, 6) : -1);
    return { bpm: bpm, root: rootN, prog: prog, pat: pat, sc: sc, lead: v[0], pad: v[1], step: 60 / bpm / 2 };
  }
  function degree(s, base, deg) { var n = s.sc.length, o = Math.floor(deg / n), d = ((deg % n) + n) % n; return 440 * Math.pow(2, (s.root + s.sc[d] + 12 * o + base - 69) / 12); }
  function schedule() {
    var c = AU.ctx; if (!c || !AU.playing || !AU.song) return;
    var s = AU.song, ahead = c.currentTime + 0.6;
    while (AU.sched < ahead) {
      var i = AU.step, bar = Math.floor(i / 8) % 4, ch = s.prog[bar], t = AU.sched, pn = s.pat[i % 16];
      if (i % 8 === 0) { tone(degree(s, -12, ch), t, s.step * 7.5, s.pad, 0.16); tone(degree(s, 0, ch + 2), t, s.step * 7.5, s.pad, 0.07); tone(degree(s, 0, ch + 4), t, s.step * 7.5, s.pad, 0.06); }
      if (i % 4 === 0) tone(degree(s, -24, ch), t, s.step * 1.8, 'triangle', 0.2);
      if (pn >= 0) tone(degree(s, 12, ch + pn), t, s.step * 1.6, s.lead, s.lead === 'sawtooth' || s.lead === 'square' ? 0.05 : 0.12);
      AU.sched += s.step; AU.step++;
    }
  }
  function auPos() { if (!AU.cur) return 0; return AU.playing && AU.ctx ? Math.min(AU.cur.dur, AU.pos0 + (AU.ctx.currentTime - AU.t0)) : AU.pos0; }
  function auStart(pos) { var c = auCtx(); if (!c || !AU.cur) return false; if (c.state === 'suspended') try { c.resume(); } catch (e) { /* 略過 */ } auVol(); AU.song = songOf(AU.cur); AU.pos0 = pos || 0; AU.t0 = c.currentTime + 0.05; AU.sched = AU.t0; AU.step = Math.floor(AU.pos0 / AU.song.step); AU.playing = true; schedule(); return true; }
  function auPlay(tr, queue, i) { AU.cur = tr; AU.queue = queue || [tr.id]; AU.qi = i || 0; return auStart(0); }
  function auPause() { if (!AU.playing) return; AU.pos0 = auPos(); AU.playing = false; }
  function auToggle() { if (AU.playing) auPause(); else if (AU.cur) auStart(AU.pos0 >= AU.cur.dur ? 0 : AU.pos0); }
  function auSkip(n) { if (!AU.queue.length || !S.st) return; AU.qi = (AU.qi + n + AU.queue.length) % AU.queue.length; var tr = S.st.music.tracks[AU.queue[AU.qi]]; if (!tr) return; var was = AU.playing; AU.cur = tr; AU.pos0 = 0; AU.playing = false; if (was) auStart(0); }
  function auSeek(fr) { if (!AU.cur) return; var p = Math.max(0, Math.min(1, fr)) * AU.cur.dur; if (AU.playing) auStart(p); else AU.pos0 = p; }
  function auStop() { AU.playing = false; AU.cur = null; AU.pos0 = 0; }
  var RINGS = [['琉璃', [0, 4, 7, 12, 7, 4], 'sine', 0.14], ['電報', [0, 0, 7, 0, 0, 7], 'square', 0.1], ['風鈴', [12, 9, 7, 4, 7, 9], 'triangle', 0.16], ['八位元', [0, 3, 7, 10, 12, 10], 'square', 0.09], ['晨間', [0, 2, 4, 7, 9, 12], 'triangle', 0.12], ['低語', [0, -5, 0, 2, 0, -5], 'sine', 0.2]];
  function ring(i, times) { var c = auCtx(); if (!c || !S.st || S.st.set.silent) return false; if (c.state === 'suspended') try { c.resume(); } catch (e) { /* 略過 */ } auVol(); var R = RINGS[i] || RINGS[0], t = c.currentTime + 0.04; for (var k = 0; k < (times || 1); k++) R[1].forEach(function (n, j) { tone(523.25 * Math.pow(2, n / 12), t + k * 1.3 + j * R[3] * 1.05, 0.34, R[2], 0.22); }); return true; }

  // ---------- 外框：誰的手機、離開、說明 ----------
  function topbar() {
    var st = S.st, av = $('#cpwhoav'), nm = $('#cpwhoname'), sub = $('#cpwhosub');
    $('.cp-exit span').textContent = T('cp.exit'); $('.cp-exit').setAttribute('aria-label', T('cp.exit.aria'));
    if (!st) { av.innerHTML = ''; av.className = 'cp-who-av none'; nm.textContent = T('cp.title'); sub.textContent = T('cp.sub'); return; }
    av.className = 'cp-who-av'; av.innerHTML = ownerAv('sm'); nm.textContent = T('cp.of', { n: st.p.name });
    sub.textContent = E.ARCH[S.th].name + '・' + T('cp.sub');
  }
  function sheet(html, cls) { sheetEl.innerHTML = '<div class="cp-sheet-bg" data-sh="close"></div><div class="cp-sheet ' + (cls || '') + '" role="dialog" aria-modal="true">' + html + '</div>'; sheetEl.hidden = false; requestAnimationFrame(function () { sheetEl.classList.add('on'); }); var b = $('button', $('.cp-sheet', sheetEl)); if (b) try { b.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }
  function closeSheet() { if (sheetEl.hidden) return false; sheetEl.classList.remove('on'); sheetEl.hidden = true; sheetEl.innerHTML = ''; return true; }
  function introSheet(first) {
    sheet('<div class="cp-sh-ic">' + A.svg('info') + '</div><h2>' + esc(T('cp.intro.t')) + '</h2><p>' + esc(T('cp.intro.b')) + '</p><p class="dim">' + esc(T('cp.intro.p')) + '</p><button type="button" class="cp-btn" data-sh="' + (first ? 'introok' : 'close') + '">' + esc(T('cp.ok')) + '</button>', 'intro');
  }
  function pickSheet() {
    if (!S.chars.length) { toast(T('cp.none')); return; }
    var h = '<h2>' + esc(T('cp.pick')) + '</h2><div class="cp-picklist">';
    S.chars.forEach(function (c) {
      var u = asset(c.avatar), arch = E.classify(c).arch, on = S.ch && S.ch.id === c.id;
      h += '<button type="button" class="cp-pick' + (on ? ' on' : '') + '" data-sh="pick" data-id="' + esc(c.id) + '"' + (on ? ' aria-current="true"' : '') + '><i class="cp-av ' + (u ? 'img' : 'own') + '">' + (u ? '<img src="' + esc(u) + '" alt="">' : esc(String(c.name).slice(0, 1))) + '</i><span><b>' + esc(c.name) + '</b><small>' + esc(E.ARCH[arch].name) + (c.data && c.data.occupation ? '・' + esc(String(c.data.occupation).slice(0, 14)) : '') + '</small></span>' + (on ? A.svg('check') : A.svg('chev')) + '</button>';
    });
    sheet(h + '</div><button type="button" class="cp-btn ghost" data-sh="close">' + esc(T('cp.back')) + '</button>', 'pick');
  }
  function emptyState(kind) {
    S.st = null; topbar(); stopTick();
    var off = kind === 'off';
    stage.innerHTML = '<div class="cp-empty"><div class="cp-empty-dev"><i></i><b>' + A.svg(off ? 'wifi' : 'contacts') + '</b></div><h2>' + esc(T(off ? 'cp.off' : 'cp.none')) + '</h2><p>' + esc(T(off ? 'cp.off.sub' : 'cp.none.sub')) + '</p>' +
      (off ? '<button type="button" class="cp-btn" data-sh="retry">' + esc(T('cp.retry')) + '</button>' : '<button type="button" class="cp-btn" data-sh="create">' + esc(T('cp.create')) + '</button>') +
      '<button type="button" class="cp-btn ghost" data-sh="exit">' + esc(T('cp.exit.aria')) + '</button></div>';
  }
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-sh]'); if (!b) return;
    var a = b.getAttribute('data-sh');
    if (a === 'exit') { saveNow(); auStop(); if (W && W.back) W.back(); else if (history.length > 1) history.back(); else location.href = 'Home.dc.html'; }
    else if (a === 'who') pickSheet();
    else if (a === 'info') introSheet(false);
    else if (a === 'close') closeSheet();
    else if (a === 'introok') { setMeta({ intro: 1 }); closeSheet(); }
    else if (a === 'retry') boot();
    else if (a === 'create') { if (W && W.live) W.go('Create.html'); else toast(T('cp.off')); }
    else if (a === 'pick') { var id = b.getAttribute('data-id'), c = S.chars.filter(function (x) { return x.id === id; })[0]; closeSheet(); if (c && (!S.ch || c.id !== S.ch.id)) { saveNow(); openPhone(c); } }
    else if (a === 'resetok') { closeSheet(); var ch = S.ch; auStop(); E.wipe(S.acct, ch.id).then(function () { openPhone(ch); toast('已重新生成這部手機'); }); }
  });

  // ---------- 真資料（拿得到才用） ----------
  function loadReal(cid) {
    var R = S.real = { ok: false, conv: null, msgs: null, posts: null, photos: null, state: 'loading', cid: cid };
    if (!(W && W.live)) { R.state = 'off'; return Promise.resolve(R); }
    var enc = encodeURIComponent, a = W.api('/api/conversations').then(function (list) {
      var cv = (Array.isArray(list) ? list : []).filter(function (c) { return c && c.type === 'direct' && Array.isArray(c.members) && c.members.length === 1 && String(c.members[0]) === String(cid); })[0];
      if (!cv) return; R.conv = cv;
      return W.api('/api/conversations/' + enc(cv.id) + '/messages?limit=30').then(function (ms) { R.msgs = (Array.isArray(ms) ? ms : []).filter(function (m) { return m && m.kind !== 'system' && m.kind !== 'tool' && m.kind !== 'thinking'; }); });
    }).catch(function () { /* 拿不到就當沒有 */ });
    var b = W.api('/api/angel/posts?author=' + enc(cid)).then(function (ps) { R.posts = (Array.isArray(ps) ? ps : []).filter(function (p) { return p && p.authorType === 'character' && String(p.authorId) === String(cid); }); }).catch(function () { R.posts = null; });
    var c = W.api('/api/characters/' + enc(cid) + '/photos').then(function (ps) { R.photos = (Array.isArray(ps) ? ps : []).filter(function (p) { return p && asset(p.url); }); }).catch(function () { R.photos = null; });
    return Promise.all([a, b, c]).then(function () { if (S.real !== R) return R; R.ok = true; R.state = 'done'; if (S.layer === 'app' && (S.app === 'msg' || S.app === 'angel' || S.app === 'photos')) renderApp(true); return R; });
  }
  function goChat() {
    var R = S.real; if (!(W && W.live)) { toast('請從餘溫打開，才能回到聊天'); return; }
    if (R.conv) { lsSet('warmth.openConv', JSON.stringify({ id: R.conv.id, t: Date.now() })); try { sessionStorage.setItem('wos.openConv', R.conv.id); } catch (e) { /* 略過 */ } }   // 和 Create.html 開聊天室的做法一樣
    saveNow(); auStop(); W.go('Main.dc.html');
  }

  // ---------- 開機 ----------
  function boot() {
    S.acct = acct(); S.err = ''; topbar();
    stage.innerHTML = '<div class="cp-boot"><i></i><span>' + esc(T('cp.loading')) + '</span></div>';
    if (!(W && W.live)) { emptyState('off'); return; }
    W.api('/api/characters').then(function (list) {
      S.chars = (Array.isArray(list) ? list : []).filter(function (c) { return c && c.id && c.kind !== 'npc'; });
      if (!S.chars.length) { emptyState('none'); return; }
      var cur = meta().cur, ch = S.chars.filter(function (c) { return c.id === cur; })[0] || S.chars[0];
      openPhone(ch);
    }, function () { emptyState('off'); });
  }
  function openPhone(ch) {
    stopTick(); auStop(); S.ch = ch; setMeta({ cur: ch.id });
    stage.innerHTML = '<div class="cp-boot"><i></i><span>' + esc(T('cp.loading')) + '</span></div>';
    return E.open(S.acct, ch, Date.now()).then(function (res) {
      if (S.ch !== ch) return;
      S.st = res.state; S.layer = 'lock'; S.page = 0; S.app = ''; S.stacks = {}; S.recents = []; S.mem = {};
      applyTheme(); mount(); topbar(); startTick(); loadReal(ch.id);
      if (!meta().intro) introSheet(true);
    }).catch(function (err) { console.warn('[CharPhone] open failed', err); emptyState('off'); });
  }
  function styleId() { var st = S.st; return st.set.style && A.TH[st.set.style] ? st.set.style : st.arch; }
  function applyTheme() {
    var st = S.st; S.th = styleId(); var th = A.TH[S.th];
    S.dark = st.set.dark == null ? th.dark : !!st.set.dark;
  }
  function themeVars() {
    var st = S.st, th = A.TH[S.th], p = S.dark ? th.D : th.L, f = st.set.font === 'theme' ? th.font : st.set.font;
    return '--bg:' + p[0] + ';--card:' + p[1] + ';--ink:' + p[2] + ';--sub:' + p[3] + ';--line:' + p[4] + ';--acc:' + th.acc + ';--acc2:' + th.acc2 + ';--home:' + th.home + ';--f:' + A.F[f] + ';--fz:' + st.set.fz + ';--rad:' + th.radius + 'px';
  }
  function retheme() {   // 設定改了：整部手機跟著變
    applyTheme(); var d = S.dev; if (!d) return;
    d.className = 'cp-dev th-' + S.th + (S.dark ? ' is-dark' : ' is-light'); d.setAttribute('style', themeVars());
    wallpaper(); renderHome(); renderLock(); statusbar(); topbar(); dim();
  }
  function wallpaper() { var th = S.th, v = S.st.set.wall, wt = th, wv = v; if (v >= 3) { wt = A.IDS[Math.floor(v / 3) - 1] || th; wv = v % 3; } var u = A.wall(wt, wv, 374, 760); S.el.wall.style.backgroundImage = 'url(' + u + ')'; S.el.lockwall.style.backgroundImage = 'url(' + u + ')'; S.dev.setAttribute('data-wall', wt); var ink = A.TH[wt].inks[wv], lum = parseInt(ink.slice(1, 3), 16) * 0.3 + parseInt(ink.slice(3, 5), 16) * 0.59 + parseInt(ink.slice(5, 7), 16) * 0.11; S.dev.style.setProperty('--home', ink); S.dev.style.setProperty('--homesh', lum > 140 ? 'rgba(0,0,0,.55)' : 'rgba(255,255,255,.6)'); S.dev.classList.toggle('wall-light', lum <= 140); }
  function wallOf(th, i) { return i < 3 ? { th: th, v: i } : { th: A.IDS[Math.floor(i / 3) - 1], v: i % 3 }; }
  function dim() { S.el.dim.style.opacity = String((1 - S.st.set.bri) * 0.62); }

  // ---------- 掛上裝置 ----------
  function mount() {
    stage.innerHTML = '<div class="cp-dev th-' + S.th + (S.dark ? ' is-dark' : ' is-light') + '" style="' + esc(themeVars()) + '"><div class="cp-scr" id="cpscr">' +
      '<div class="cp-wall"></div><div class="cp-home" id="cphome"></div><div class="cp-appwin" id="cpapp" hidden></div><div class="cp-switch" id="cpswitch" hidden></div>' +
      '<div class="cp-lock" id="cplock"><div class="cp-lockwall"></div><div class="cp-lock-in" id="cplockin"></div></div>' +
      '<div class="cp-shade" id="cpnc" hidden></div><div class="cp-shade cc" id="cpcc" hidden></div><div class="cp-pop" id="cppop" hidden></div>' +
      '<div class="cp-status" id="cpstat"></div><div class="cp-banner" id="cpban" hidden></div>' +
      '<button type="button" class="cp-hbar" id="cphbar" aria-label="' + esc(T('cp.home')) + '"><i></i></button><div class="cp-dim" id="cpdim"></div></div></div>';
    S.dev = $('.cp-dev', stage);
    S.el = { scr: $('#cpscr'), wall: $('.cp-wall', stage), lockwall: $('.cp-lockwall', stage), home: $('#cphome'), app: $('#cpapp'), sw: $('#cpswitch'), lock: $('#cplock'), lockin: $('#cplockin'), nc: $('#cpnc'), cc: $('#cpcc'), pop: $('#cppop'), stat: $('#cpstat'), ban: $('#cpban'), hbar: $('#cphbar'), dim: $('#cpdim') };
    wallpaper(); dim(); renderHome(); renderLock(); statusbar(); setLayer('lock', true); bindDevice();
  }
  function setLayer(l, instant) {
    S.layer = l; var el = S.el; if (!el.scr) return;
    el.scr.setAttribute('data-layer', l);
    el.lock.classList.toggle('off', l !== 'lock'); if (l === 'lock') { el.lock.style.transform = ''; el.lock.hidden = false; }
    el.app.hidden = !(l === 'app'); el.sw.hidden = l !== 'switch';
    el.hbar.hidden = l === 'lock';
    if (instant) el.lock.classList.add('instant'); else el.lock.classList.remove('instant');
    statusbar();
  }

  // ---------- 狀態列 ----------
  function statusbar() {
    var st = S.st, el = S.el.stat; if (!st || !el) return; var b = st.batt, lowp = b.p <= 20 && !b.chg;
    el.innerHTML = '<button type="button" class="cp-st-l" data-dv="nc" aria-label="' + esc(T('cp.nc')) + '"><b>' + hm(Date.now()) + '</b>' + (st.set.dnd ? A.svg('moon') : '') + (st.set.silent ? A.svg('belloff') : '') + '</button><i class="cp-cam"></i>' +
      '<button type="button" class="cp-st-r" data-dv="cc" aria-label="' + esc(T('cp.cc')) + '"><span class="cp-sig"><i></i><i></i><i></i><i class="' + (st.set.wifi ? '' : 'o') + '"></i></span>' + (st.set.wifi ? A.svg('wifi') : '') + (st.set.bt ? A.svg('bt') : '') +
      '<span class="cp-bat' + (b.chg ? ' chg' : lowp ? ' low' : '') + '"><em style="width:' + Math.max(6, b.p) + '%"></em>' + (b.chg ? A.svg('bolt') : '') + '</span><small>' + b.p + '</small></button>';
  }

  // ---------- 鎖定畫面 ----------
  function dateLine(t) { var d = new Date(t); return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日　星期' + WD[d.getDay()]; }
  function visibleNotifs() { var st = S.st, ids = E.ARCH[st.arch].apps; return st.notifs.filter(function (n) { return n.app === 'settings' || ids.indexOf(n.app) >= 0; }).slice().reverse(); }
  function renderLock() {
    var st = S.st, now = Date.now(), ns = visibleNotifs().slice(0, 3), b = st.batt, h = '';
    h += '<div class="cp-lk-top">' + A.svg('lock') + '</div><div class="cp-lk-date">' + dateLine(now) + '</div><div class="cp-lk-time" id="cplktime">' + hm(now) + '</div>';
    h += '<div class="cp-lk-bat">' + (b.chg ? A.svg('bolt') + T('cp.chg') + ' ' : T('cp.batt') + ' ') + b.p + '%</div>';
    h += '<div class="cp-lk-ns">';
    ns.forEach(function (n) { h += '<button type="button" class="cp-nt" data-dv="notif" data-id="' + n.id + '">' + A.icon(n.app, S.th, st.seed) + '<span><b>' + esc(n.title) + '</b><small>' + esc(n.body) + '</small></span><time>' + when(n.t) + '</time></button>'; });
    if (!ns.length) h += '<p class="cp-lk-none">' + esc(T('cp.nc.none')) + '</p>';
    h += '</div><button type="button" class="cp-lk-hint" data-dv="unlock"><i></i><span>' + esc(T('cp.unlock')) + '</span></button>';
    S.el.lockin.innerHTML = h;
  }
  function unlock(then) {
    if (S.layer !== 'lock') { if (then) then(); return; }
    var el = S.el.lock; el.style.transform = ''; setLayer('home'); if (then) then();
  }
  function lockNow() { closeShades(); closePop(); renderLock(); setLayer('lock'); }

  // ---------- 桌面 ----------
  var DOCK = { jirai: ['msg', 'photos', 'music', 'angel'], bungei: ['read', 'notes', 'music', 'msg'], tech: ['msg', 'web', 'mail', 'settings'], sunny: ['msg', 'call', 'photos', 'health'], cool: ['call', 'msg'], art: ['photos', 'music', 'notes', 'msg'], gamer: ['ach', 'msg', 'web', 'music'], biz: ['call', 'mail', 'cal', 'msg'] };
  var FOLD = { jirai: ['clock', 'calc', 'weather', 'usage'], bungei: ['calc', 'clock', 'usage', 'store'], tech: ['calc', 'clock', 'weather', 'store'], sunny: ['calc', 'clock', 'usage', 'store'], cool: [], art: ['calc', 'clock', 'usage', 'store'], gamer: ['calc', 'clock', 'weather', 'cal'], biz: ['calc', 'clock', 'usage', 'store'] };
  var FIRST = { jirai: ['shop', 'notes', 'cal', 'call', 'wallet', 'web', 'contacts', 'settings'], bungei: ['photos', 'cal', 'weather', 'mail', 'web', 'wallet', 'contacts', 'settings'], tech: ['notes', 'cal', 'usage', 'music', 'photos', 'wallet', 'health', 'read'], sunny: ['cal', 'music', 'weather', 'notes', 'angel', 'wallet', 'shop', 'contacts'], cool: ['clock', 'weather', 'notes', 'music'], art: ['cal', 'read', 'web', 'shop', 'angel', 'wallet', 'weather', 'contacts'], gamer: ['shop', 'notes', 'read', 'wallet', 'photos', 'angel', 'usage', 'settings'], biz: ['wallet', 'notes', 'web', 'contacts', 'health', 'read', 'weather', 'photos'] };
  function installed() { return E.ARCH[S.st.arch].apps.filter(function (a) { return !!APPS[a]; }); }
  function layout() {
    var st = S.st, arch = st.arch, ins = installed(), dock = DOCK[arch].filter(function (a) { return ins.indexOf(a) >= 0; }), fold = FOLD[arch].filter(function (a) { return ins.indexOf(a) >= 0 && dock.indexOf(a) < 0; });
    var first = FIRST[arch].filter(function (a) { return ins.indexOf(a) >= 0 && dock.indexOf(a) < 0 && fold.indexOf(a) < 0; });
    var rest = ins.filter(function (a) { return dock.indexOf(a) < 0 && fold.indexOf(a) < 0 && first.indexOf(a) < 0; });
    var vh = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--wos-vh')) || 844, avail = Math.max(300, vh - 272), rows = Math.max(3, Math.floor(avail / 84)); S.rowH = Math.min(98, Math.floor(avail / rows));
    var cap1 = Math.min(first.length, (rows - 2) * 4, arch === 'cool' ? 4 : 8), p1 = first.slice(0, cap1), items = first.slice(cap1).concat(rest);
    if (fold.length) items.splice(Math.min(items.length, 3), 0, { folder: fold });
    var pages = [{ wd: A.TH[S.th].widget, items: p1 }], per = (rows - 1) * 4, i = 0, firstExtra = true;
    while (i < items.length || firstExtra) { var cnt = firstExtra && arch !== 'cool' ? per : rows * 4; pages.push({ strip: firstExtra && arch !== 'cool', items: items.slice(i, i + cnt) }); i += cnt; firstExtra = false; if (pages.length > 5) break; }
    return { dock: dock, pages: pages, fold: fold };
  }
  function iconBtn(a, noLabel) { return '<button type="button" class="cp-app-ic" data-app="' + a + '" aria-label="' + esc(appName(a)) + '">' + A.icon(a, S.th, S.st.seed) + (noLabel ? '' : '<span>' + esc(appName(a)) + '</span>') + badge(a) + '</button>'; }
  function badge(a) { var st = S.st, n = 0; if (a === 'msg' || a === 'mail' || a === 'call' || a === 'shop') n = st.notifs.filter(function (x) { return x.app === a; }).length; return n ? '<em class="cp-bdg">' + (n > 9 ? '9+' : n) + '</em>' : ''; }
  function folderBtn(apps) { return '<button type="button" class="cp-app-ic cp-folder" data-folder="1" aria-label="' + esc(T('cp.tools')) + '"><span class="cp-fold">' + apps.slice(0, 4).map(function (a) { return A.icon(a, S.th, S.st.seed); }).join('') + '</span><span>' + esc(T('cp.tools')) + '</span></button>'; }
  function renderHome() {
    var st = S.st, L = layout(), h = '<div class="cp-pages" id="cppages" style="width:' + L.pages.length * 100 + '%">';
    S.pages = L.pages; S.fold = L.fold; if (S.page >= L.pages.length) S.page = L.pages.length - 1;
    L.pages.forEach(function (pg, i) {
      h += '<section class="cp-page" style="width:' + (100 / L.pages.length) + '%" aria-label="第 ' + (i + 1) + ' 頁"' + (i === S.page ? '' : ' inert') + '>';
      if (pg.wd) h += widget(pg.wd);
      if (pg.strip) h += strip();
      h += '<div class="cp-grid">' + pg.items.map(function (it) { return it.folder ? folderBtn(it.folder) : iconBtn(it); }).join('') + '</div></section>';
    });
    h += '</div><div class="cp-dots" role="tablist">' + L.pages.map(function (_, i) { return '<button type="button" role="tab" data-dv="page" data-i="' + i + '" aria-label="第 ' + (i + 1) + ' 頁" aria-selected="' + (i === S.page) + '"><i></i></button>'; }).join('') + '</div>';
    h += '<nav class="cp-dock" aria-label="Dock">' + L.dock.map(function (a) { return iconBtn(a, true); }).join('') + '</nav>';
    S.el.home.style.setProperty('--row', S.rowH + 'px'); S.el.home.innerHTML = h; setPage(S.page, true);
  }
  function setPage(i, instant) {
    var n = S.pages.length; i = Math.max(0, Math.min(n - 1, i)); S.page = i;
    var el = $('#cppages'); if (!el) return; el.classList.toggle('drag', !!instant); el.style.transform = 'translate3d(' + (-i * 100 / n) + '%,0,0)'; if (instant) requestAnimationFrame(function () { el.classList.remove('drag'); });
    Array.prototype.forEach.call(S.el.home.querySelectorAll('.cp-dots button'), function (b, k) { b.setAttribute('aria-selected', String(k === i)); });
    Array.prototype.forEach.call(S.el.home.querySelectorAll('.cp-page'), function (p, k) { if (k === i) p.removeAttribute('inert'); else p.setAttribute('inert', ''); });
  }
  // 組件：每種風格一種
  function widget(type) {
    var st = S.st, now = Date.now(), h = '', th = S.th;
    if (type === 'bunny') {
      var cute = 60 + E.hash(st.seed + E.dayKey(now)) % 40, spent = 0; st.wallet.tx.forEach(function (x) { if (x.amt < 0 && E.dayKey(x.t) === E.dayKey(now)) spent -= x.amt; });
      h = '<button type="button" class="cp-wd wd-bunny" data-app="notes" aria-label="兔子組件"><span class="b">' + A.bunny() + '</span><span class="t"><small>今日的可愛額度</small><b>' + cute + '<i>%</i></b><span class="bar"><i style="width:' + cute + '%"></i></span><em>今天花了 ' + money(spent) + '</em></span></button>';
    } else if (type === 'reading') {
      var bk = st.books.filter(function (b) { return !b.done; })[0] || st.books[st.books.length - 1], q = null; st.books.forEach(function (b) { b.quotes.forEach(function (x) { if (!q || x.t > q.t) q = x; }); });
      h = '<button type="button" class="cp-wd wd-reading" data-app="read" aria-label="閱讀組件"><span class="cv" style="--h:' + bk.hue + '"><b>' + esc(bk.title) + '</b></span><span class="t"><small>在讀</small><b>' + esc(bk.title) + '</b><i>' + esc(bk.author) + '　' + Math.round(bk.p / bk.pages * 100) + '%</i><span class="bar"><i style="width:' + (bk.p / bk.pages * 100) + '%"></i></span><em>' + esc(q ? '「' + q.x + '」' : '還沒有畫線的句子') + '</em></span></button>';
    } else if (type === 'sysmon') {
      h = '<button type="button" class="cp-wd wd-sysmon" data-app="usage" aria-label="系統監測組件"><span class="hd"><b>SYS.MONITOR</b><i id="cpwdup"></i></span><svg class="gr" id="cpwdgr" viewBox="0 0 200 44" preserveAspectRatio="none" aria-hidden="true"><polyline points=""/></svg><span class="rw"><span>CPU<b id="cpwdcpu">--</b></span><span>MEM<b id="cpwdmem">--</b></span><span>DISK<b>' + (38 + E.hash(st.seed + 'disk') % 50) + '%</b></span><span>BAT<b id="cpwdbat">' + st.batt.p + '%</b></span></span></button>';
    } else if (type === 'album') {
      var ps = st.photos.slice(-3).reverse(), wk = 0; for (var i = 0; i < 7; i++) wk += E.steps(st.seed, st.arch, E.dayKey(E.addDays(now, -i)), now);
      h = '<button type="button" class="cp-wd wd-album" data-app="photos" aria-label="活動相冊組件"><span class="ph">' + ps.map(function (p, k) { return '<img class="p' + k + '" src="' + A.photo(p, st.arch, 150) + '" alt="">'; }).join('') + '</span><span class="t"><small>這週</small><b>' + wk.toLocaleString('en-US') + '</b><i>步</i><em>' + esc(ps[0] ? when(ps[0].t) + '・' + ps[0].cap : '還沒有照片') + '</em></span></button>';
    } else if (type === 'bare') {
      h = '<button type="button" class="cp-wd wd-bare" data-app="clock" aria-label="時鐘"><b id="cpwdtime">' + hm(now) + '</b><i>' + md(now) + '　週' + WD[new Date(now).getDay()] + '</i></button>';
    } else if (type === 'swatch') {
      var lp = st.photos[st.photos.length - 1], hue = lp ? lp.hue : 20;
      h = '<button type="button" class="cp-wd wd-swatch" data-app="photos" aria-label="今日色票組件">' + (lp ? '<img src="' + A.photo(lp, st.arch, 150) + '" alt="">' : '<span class="noimg"></span>') + '<span class="t"><small>今天的顏色</small><span class="sw">' + [0, 28, 160, 200, 320].map(function (d, k) { return '<i style="background:' + A.hsl(hue + d, 52 - k * 4, 38 + k * 9) + '"></i>'; }).join('') + '</span><em>' + esc(lp ? lp.cap : '還沒有畫') + '</em></span></button>';
    } else if (type === 'quest') {
      var xp = 0; st.ach.forEach(function (a) { xp += a.xp || 100; }); var lv = 1 + Math.floor(xp / 500), la = st.ach[st.ach.length - 1];
      h = '<button type="button" class="cp-wd wd-quest" data-app="ach" aria-label="成就組件"><span class="lv"><small>LV</small><b>' + lv + '</b></span><span class="t"><span class="bar"><i style="width:' + (xp % 500) / 5 + '%"></i></span><small>EXP ' + (xp % 500) + ' / 500</small><em>' + (la ? '★ ' + esc(la.title) + '　《' + esc(la.game) + '》' : '還沒有成就') + '</em></span></button>';
    } else {
      var ag = E.agenda(st, E.dayKey(now), now).filter(function (a) { return a.t + (a.dur || 0) * 6e4 >= now && !a.all; }).slice(0, 2); if (!ag.length) ag = E.agenda(st, E.dayKey(E.addDays(now, 1)), now).slice(0, 2);
      var d = new Date(now), unread = st.mail.filter(function (m) { return !m.read; }).length;
      h = '<button type="button" class="cp-wd wd-agenda" data-app="cal" aria-label="行程與郵件組件"><span class="dt"><small>' + (d.getMonth() + 1) + ' 月　週' + WD[d.getDay()] + '</small><b>' + d.getDate() + '</b><i>' + unread + ' 封未讀</i></span><span class="t">' + (ag.length ? ag.map(function (a) { return '<span class="ev"><time>' + (E.dayKey(a.t) === E.dayKey(now) ? '' : '明 ') + hm(a.t) + '</time><b>' + esc(a.title) + '</b></span>'; }).join('') : '<span class="ev"><b>今天沒有排行程</b></span>') + '</span></button>';
    }
    return h;
  }
  function city() { return S.st.p.city || E.CITY_DEF[S.st.arch]; }
  function strip() { var st = S.st, w = E.weather(st.seed, E.dayKey(Date.now())); return '<button type="button" class="cp-strip" data-app="weather" aria-label="天氣">' + A.svg(w.k === 'sun' ? 'sun' : w.k === 'rain' || w.k === 'shower' ? 'rain' : w.k === 'wind' ? 'wind' : 'cloud') + '<b>' + esc(city()) + '</b><span>' + w.t + '　' + w.lo + '°–' + w.hi + '°</span></button>'; }
  var cpuHist = [];
  function widgetTick() {
    var st = S.st, e; if (S.layer !== 'home' && S.layer !== 'lock') return;
    if ((e = document.getElementById('cpwdtime'))) e.textContent = hm(Date.now());
    if ((e = document.getElementById('cpwdcpu'))) {
      var base = AU.playing ? 34 : 12, v = Math.round(base + Math.abs(Math.sin(S.tickN / 7)) * 22 + (E.hash(st.seed + S.tickN) % 14)); cpuHist.push(v); if (cpuHist.length > 30) cpuHist.shift();
      e.textContent = v + '%'; document.getElementById('cpwdmem').textContent = (52 + E.hash(st.seed + Math.floor(S.tickN / 5)) % 9) + '%'; document.getElementById('cpwdbat').textContent = st.batt.p + '%';
      var up = Math.floor((Date.now() - st.born) / 1000) + 86400 * 3; document.getElementById('cpwdup').textContent = 'UP ' + Math.floor(up / 86400) + 'd ' + p2(Math.floor(up % 86400 / 3600)) + ':' + p2(Math.floor(up % 3600 / 60)) + ':' + p2(up % 60);
      var pl = document.querySelector('#cpwdgr polyline'); if (pl) pl.setAttribute('points', cpuHist.map(function (x, i) { return (i * 200 / 29).toFixed(1) + ',' + (44 - x * 0.42).toFixed(1); }).join(' '));
    }
  }

  // ---------- 小視窗：資料夾、長按快捷選單 ----------
  function closePop() { var p = S.el.pop; if (!p || p.hidden) return false; p.hidden = true; p.innerHTML = ''; return true; }
  function openFolder() {
    var p = S.el.pop; p.innerHTML = '<div class="cp-pop-bg" data-dv="popclose"></div><div class="cp-folderbox" role="dialog" aria-label="' + esc(T('cp.tools')) + '"><h3>' + esc(T('cp.tools')) + '</h3><div class="cp-grid">' + S.fold.map(function (a) { return iconBtn(a); }).join('') + '</div></div>'; p.hidden = false;
  }
  function quickMenu(btn) {
    var a = btn.getAttribute('data-app'), def = APPS[a]; if (!def) return;
    var st = S.st, use = E.usage(st.seed, st.arch, E.dayKey(Date.now()), Date.now())[a] || 0, sr = S.el.scr.getBoundingClientRect(), r = btn.getBoundingClientRect(), sc = sr.width / S.el.scr.offsetWidth || 1;
    var x = (r.left - sr.left) / sc, y = (r.bottom - sr.top) / sc, up = y > S.el.scr.offsetHeight * 0.6;
    var q = (def.quick || []).slice(0, 3), h = '<div class="cp-pop-bg" data-dv="popclose"></div><div class="cp-quick' + (up ? ' up' : '') + '" role="menu" style="left:' + Math.max(10, Math.min(S.el.scr.offsetWidth - 208, x - 20)) + 'px;' + (up ? 'bottom:' + (S.el.scr.offsetHeight - (r.top - sr.top) / sc + 8) + 'px' : 'top:' + (y + 6) + 'px') + '"><h3>' + A.icon(a, S.th, st.seed) + '<span><b>' + esc(appName(a)) + '</b><small>' + (use ? '今天用了 ' + mins(use) : '今天還沒用') + '</small></span></h3>';
    q.forEach(function (it) { h += '<button type="button" role="menuitem" data-dv="quick" data-a="' + a + '" data-view="' + esc(it[1]) + '">' + esc(it[0]) + A.svg(it[2] || 'chev') + '</button>'; });
    h += '<button type="button" role="menuitem" data-dv="quick" data-a="' + a + '" data-view="">打開' + A.svg('out') + '</button></div>';
    S.el.pop.innerHTML = h; S.el.pop.hidden = false;
  }

  // ---------- 通知中心、控制中心 ----------
  function closeShades() { var a = false; [S.el.nc, S.el.cc].forEach(function (e) { if (e && !e.hidden) { e.hidden = true; e.classList.remove('on'); a = true; } }); return a; }
  function openNC() {
    closeShades(); closePop(); var ns = visibleNotifs(), st = S.st, h = '<div class="cp-sh-in"><header><h2>' + esc(T('cp.nc')) + '</h2>' + (ns.length ? '<button type="button" data-dv="ncclear">' + esc(T('cp.clear')) + '</button>' : '') + '</header><div class="cp-sh-date">' + dateLine(Date.now()) + '</div><div class="cp-sh-list">';
    ns.forEach(function (n) { h += '<button type="button" class="cp-nt" data-dv="notif" data-id="' + n.id + '">' + A.icon(n.app, S.th, st.seed) + '<span><b>' + esc(n.title) + '</b><small>' + esc(n.body) + '</small></span><time>' + when(n.t) + '</time></button>'; });
    if (!ns.length) h += '<p class="cp-lk-none">' + esc(T('cp.nc.none')) + '</p>';
    h += '</div><button type="button" class="cp-sh-grab" data-dv="shclose" aria-label="收起"><i></i></button></div>';
    S.el.nc.innerHTML = h; S.el.nc.hidden = false; requestAnimationFrame(function () { S.el.nc.classList.add('on'); });
  }
  function tile(k, ic, on) { return '<button type="button" class="cp-tile' + (on ? ' on' : '') + '" data-dv="tog" data-k="' + k + '" role="switch" aria-checked="' + !!on + '">' + A.svg(ic) + '<span>' + esc(T('cp.' + k)) + '</span></button>'; }
  function openCC() {
    closeShades(); closePop(); var st = S.st, s = st.set, b = st.batt;
    var h = '<div class="cp-sh-in"><header><h2>' + esc(T('cp.cc')) + '</h2><span class="cp-cc-bat">' + (b.chg ? A.svg('bolt') : '') + b.p + '%　' + (b.chg ? T('cp.chg') : T('cp.batt')) + '</span></header><div class="cp-tiles">' + tile('wifi', 'wifi', s.wifi) + tile('bt', 'bt', s.bt) + tile('dnd', 'moon', s.dnd) + tile('silent', 'belloff', s.silent) + tile('dark', 'moon', S.dark) + '<button type="button" class="cp-tile" data-dv="lock">' + A.svg('lock') + '<span>鎖定</span></button></div>' +
      '<label class="cp-sld">' + A.svg('sun') + '<span>' + esc(T('cp.bri')) + '</span><input type="range" min="15" max="100" value="' + Math.round(s.bri * 100) + '" data-dv-in="bri" aria-label="' + esc(T('cp.bri')) + '"></label>' +
      '<label class="cp-sld">' + A.svg('vol') + '<span>' + esc(T('cp.vol')) + '</span><input type="range" min="0" max="100" value="' + Math.round(s.vol * 100) + '" data-dv-in="vol" aria-label="' + esc(T('cp.vol')) + '"></label>';
    if (AU.cur) h += '<div class="cp-cc-np"><span><b>' + esc(AU.cur.title) + '</b><small>' + esc(AU.cur.artist) + '・即時合成的試聽</small></span><button type="button" data-dv="nptog" aria-label="' + (AU.playing ? '暫停' : '播放') + '">' + A.svg(AU.playing ? 'pause' : 'play') + '</button></div>';
    h += '<p class="cp-cc-note">這些開關只影響這部虛擬手機。</p><button type="button" class="cp-sh-grab" data-dv="shclose" aria-label="收起"><i></i></button></div>';
    S.el.cc.innerHTML = h; S.el.cc.hidden = false; requestAnimationFrame(function () { S.el.cc.classList.add('on'); });
  }
  function banner(app, title, body, link) {
    var el = S.el.ban; if (!el) return; el.innerHTML = '<button type="button" class="cp-nt" data-dv="ban">' + A.icon(app, S.th, S.st.seed) + '<span><b>' + esc(title) + '</b><small>' + esc(body) + '</small></span></button>'; el.hidden = false; el._link = link || { app: app };
    clearTimeout(el._t); el._t = setTimeout(function () { el.hidden = true; }, 5200);
  }

  // ---------- App 視窗 ----------
  function ctxOf(id) {
    return { id: id, st: S.st, arch: S.st.arch, th: S.th, real: S.real, live: !!(W && W.live), mem: (S.mem[id] = S.mem[id] || {}), now: Date.now(),
      nav: function (view, p) { push(view, p); }, back: back, open: openApp, refresh: function () { renderApp(true); }, save: saveSoon, toast: toast, goChat: goChat, body: function () { return $('.cp-body', S.el.app); } };
  }
  function ensureStack(id, view, p) {
    var def = APPS[id], root0 = def.tabs ? def.tabs[0][0] : 'main';
    if (!S.stacks[id] || !S.stacks[id].length) S.stacks[id] = [{ view: root0, p: {} }];
    if (!view) return;   // 沒指定畫面：接著上次停的地方
    var isTab = !!(def.tabs && def.tabs.some(function (t) { return t[0] === view; }));
    if (isTab || view === root0) S.stacks[id] = [{ view: view, p: p || {} }];
    else if (def.views[view]) S.stacks[id] = [{ view: root0, p: {} }, { view: view, p: p || {} }];
  }
  function openApp(id, view, p, fromEl) {
    var def = APPS[id]; if (!def || installed().indexOf(id) < 0) { toast('這部手機沒有安裝這個 App'); return; }
    closePop(); closeShades(); ensureStack(id, view, p);
    S.app = id; S.recents = [id].concat(S.recents.filter(function (x) { return x !== id; })).slice(0, 8);
    S.st.notifs = S.st.notifs.filter(function (n) { return n.app !== id || n.app === 'settings' && view !== 'about'; });
    var el = S.el.app, sr = S.el.scr.getBoundingClientRect(), ox = '50%', oy = '60%';
    if (fromEl && fromEl.getBoundingClientRect) { var r = fromEl.getBoundingClientRect(), sc = sr.width / S.el.scr.offsetWidth || 1; ox = ((r.left + r.width / 2 - sr.left) / sc) + 'px'; oy = ((r.top + r.height / 2 - sr.top) / sc) + 'px'; }
    el.style.transformOrigin = ox + ' ' + oy; el.classList.remove('in', 'push', 'pop'); setLayer('app'); renderApp(false);
    if (!RM) { void el.offsetWidth; el.classList.add('in'); }
    saveSoon();
  }
  function push(view, p) { var st = S.stacks[S.app], top = st[st.length - 1], b = $('.cp-body', S.el.app); if (b) top.scroll = b.scrollTop; st.push({ view: view, p: p || {} }); renderApp(false, 'push'); }
  function back() {
    var st = S.stacks[S.app]; if (!st || st.length < 2) return false;
    st.pop(); renderApp(false, 'pop'); var top = st[st.length - 1], b = $('.cp-body', S.el.app); if (b && top.scroll) b.scrollTop = top.scroll; return true;
  }
  function goHome() { closePop(); closeShades(); if (S.layer === 'lock') return; saveSoon(); renderHome(); setLayer('home'); }
  var curView = null;
  function renderApp(keep, anim) {
    var id = S.app, def = APPS[id], el = S.el.app; if (!def || !el) return;
    var stack = S.stacks[id], top = stack[stack.length - 1], ctx = ctxOf(id), prevBody = $('.cp-body', el), sc = keep && prevBody ? prevBody.scrollTop : 0, v;
    try { v = def.views[top.view](ctx, top.p || {}) || {}; } catch (err) { console.error('[CharPhone] view', id, top.view, err); v = { title: appName(id), html: '<div class="cp-none">' + A.svg('info') + '<b>這一頁打不開</b><small>已經記下來了，請回上一頁。</small></div>' }; }
    curView = v;
    var deep = stack.length > 1, title = v.title == null ? appName(id) : v.title, h = '';
    if (v.bar !== false) h += '<header class="cp-nav' + (v.big ? ' big' : '') + '">' + (deep ? '<button type="button" class="cp-back" data-nav="back" aria-label="' + esc(T('cp.back')) + '">' + A.svg('back') + '</button>' : '<span class="cp-back ph"></span>') + '<h1>' + esc(title) + '</h1><div class="cp-nav-r">' + (v.right || '') + '</div></header>';
    else if (deep) h += '<button type="button" class="cp-back float" data-nav="back" aria-label="' + esc(T('cp.back')) + '">' + A.svg('back') + '</button>';
    h += '<div class="cp-body ' + (v.cls || '') + '" tabindex="-1">' + (v.html || '') + '</div>';
    if (def.tabs && !deep) h += '<nav class="cp-tabs">' + def.tabs.map(function (t) { return '<button type="button" data-tab="' + t[0] + '"' + (t[0] === top.view ? ' aria-current="page"' : '') + '>' + A.svg(t[2]) + '<span>' + esc(t[1]) + '</span></button>'; }).join('') + '</nav>';
    el.setAttribute('data-app', id); el.setAttribute('data-view', top.view); el.innerHTML = h;
    var body = $('.cp-body', el); if (sc) body.scrollTop = sc;
    if (anim && !RM) { el.classList.remove('push', 'pop', 'in'); void el.offsetWidth; el.classList.add(anim); }
    if (v.after) try { v.after(body, ctx); } catch (err) { console.error('[CharPhone] after', id, err); }
  }
  function deviceBack() {   // 外殼的返回鍵／手勢：先在這部手機裡退一步
    if (closeSheet()) return true; if (!S.st) return false;
    if (closeShades() || closePop()) return true;
    if (S.layer === 'switch') { goHome(); return true; }
    if (S.layer === 'app') { if (!back()) goHome(); return true; }
    return false;
  }
  if (W) W.handleBack = deviceBack;

  // ---------- 多工 ----------
  function openSwitch() {
    closePop(); closeShades(); var el = S.el.sw, st = S.st, h = '<div class="cp-sw-list">';
    S.recents.forEach(function (id) {
      var def = APPS[id], stack = S.stacks[id] || [{ view: def.tabs ? def.tabs[0][0] : 'main', p: {} }], top = stack[stack.length - 1], v = {};
      try { v = def.views[top.view](ctxOf(id), top.p || {}) || {}; } catch (e) { v = {}; }
      h += '<div class="cp-card" data-id="' + id + '"><header>' + A.icon(id, S.th, st.seed) + '<b>' + esc(appName(id)) + '</b><button type="button" data-dv="swclose" data-id="' + id + '" aria-label="關閉 ' + esc(appName(id)) + '">' + A.svg('x') + '</button></header><div class="cp-card-scr" role="button" tabindex="0" data-dv="swopen" data-id="' + id + '" aria-label="回到 ' + esc(appName(id)) + '"><span class="cp-card-in cp-appwin" data-app="' + id + '" data-view="' + top.view + '" aria-hidden="true" inert><span class="cp-nav"><span class="cp-back ph"></span><h1>' + esc(v.title == null ? appName(id) : v.title) + '</h1></span><span class="cp-body ' + (v.cls || '') + '">' + (v.html || '') + '</span></span></div></div>';
    });
    if (!S.recents.length) h += '<p class="cp-sw-none">' + esc(T('cp.sw.none')) + '</p>';
    el.innerHTML = h + '</div>'; setLayer('switch');
    // 預覽裡的按鈕不要搶焦點、id 不要重複
    Array.prototype.forEach.call(el.querySelectorAll('.cp-card-in [id]'), function (n) { n.removeAttribute('id'); });
    Array.prototype.forEach.call(el.querySelectorAll('.cp-card-in button, .cp-card-in input, .cp-card-in a'), function (n) { n.setAttribute('tabindex', '-1'); });
  }
  function closeCard(id) { S.recents = S.recents.filter(function (x) { return x !== id; }); delete S.stacks[id]; if (id === 'music') auStop(); if (S.app === id) S.app = ''; if (!S.recents.length) goHome(); else openSwitch(); }

  // ---------- 手勢與點擊（裝置內） ----------
  function bindDevice() {
    var scr = S.el.scr, sup = false, supT = 0;   // sup：拖曳或長按之後，放開手指產生的那一下不算點擊
    function unsup() { clearTimeout(supT); supT = setTimeout(function () { sup = false; }, 80); }
    function scale() { return scr.getBoundingClientRect().width / scr.offsetWidth || 1; }
    scr.addEventListener('click', function (e) {
      if (sup) { sup = false; e.preventDefault(); e.stopPropagation(); return; }
      var t = e.target, b;
      if ((b = t.closest('[data-dv]'))) { dv(b.getAttribute('data-dv'), b, e); return; }
      if (S.layer === 'app' && S.el.app.contains(t)) { appClick(t, e); return; }
      if ((b = t.closest('[data-folder]'))) { openFolder(); return; }
      if ((b = t.closest('[data-app]'))) { var id = b.getAttribute('data-app'); openApp(id, b.getAttribute('data-view') || '', null, b); return; }
    }, true);
    scr.addEventListener('input', function (e) {
      var t = e.target, k = t.getAttribute && t.getAttribute('data-dv-in');
      if (k === 'bri') { S.st.set.bri = Math.max(0.15, +t.value / 100); dim(); saveSoon(); }
      else if (k === 'vol') { S.st.set.vol = +t.value / 100; auVol(); saveSoon(); }
      else if (S.layer === 'app' && S.el.app.contains(t)) { var def = APPS[S.app], n = t.getAttribute('data-in'); if (n && def.input) def.input(n, t, ctxOf(S.app), e); }
    });
    scr.addEventListener('change', function (e) { var t = e.target; if (t.getAttribute && t.getAttribute('data-dv-in') === 'vol') ring(S.st.set.ring, 1); });
    // 鎖定畫面上滑、桌面左右滑、Home 條上滑、狀態列下拉、長按圖示、多工卡片上滑
    var g = null, lp = 0;
    scr.addEventListener('pointerdown', function (e) {
      if (e.button > 0 || g) return; sup = false; var t = e.target, s = scale(), kind = '';
      if (t.closest('input,textarea,[data-nog]')) return;
      if (t.closest('#cpstat')) kind = 'status'; else if (t.closest('#cphbar')) kind = 'hbar';
      else if (S.layer === 'lock') kind = 'lock';
      else if (t.closest('.cp-shade')) kind = 'shade';
      else if (S.layer === 'switch' && t.closest('.cp-card')) kind = 'card';
      else if (S.layer === 'home' && !t.closest('.cp-pop')) kind = 'home';
      if (!kind) return;
      g = { kind: kind, id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: e.timeStamp, vx: 0, vy: 0, on: false, s: s, el: t.closest('.cp-card') || null, icon: t.closest('.cp-app-ic[data-app]') };
      if (kind === 'home' && g.icon) { clearTimeout(lp); lp = setTimeout(function () { if (g && !g.on) { sup = true; quickMenu(g.icon); g = null; } }, 480); }
    });
    scr.addEventListener('pointermove', function (e) {
      if (!g || e.pointerId !== g.id) return;
      var dx = (e.clientX - g.x0) / g.s, dy = (e.clientY - g.y0) / g.s, dt = Math.max(8, e.timeStamp - g.t);
      g.vx = g.vx * 0.5 + ((e.clientX - g.x) / g.s / dt) * 0.5; g.vy = g.vy * 0.5 + ((e.clientY - g.y) / g.s / dt) * 0.5; g.x = e.clientX; g.y = e.clientY; g.t = e.timeStamp;
      if (!g.on) {
        if (Math.abs(dx) < 9 && Math.abs(dy) < 9) return;
        clearTimeout(lp);
        var hz = Math.abs(dx) > Math.abs(dy);
        if ((g.kind === 'home' && !hz) || (g.kind === 'lock' && (hz || dy > 0)) || (g.kind === 'hbar' && (hz || dy > 0)) || (g.kind === 'status' && (hz || dy < 0)) || (g.kind === 'shade' && (hz || dy > 0)) || (g.kind === 'card' && (hz || dy > 0))) { g = null; return; }
        g.on = true; try { scr.setPointerCapture(g.id); } catch (er) { /* 略過 */ }
        if (g.kind === 'home') $('#cppages').classList.add('drag');
        if (g.kind === 'lock') S.el.lock.classList.add('drag');
      }
      if (g.kind === 'home') { var n = S.pages.length, w = scr.offsetWidth, o = -S.page * w + dx; if ((S.page === 0 && dx > 0) || (S.page === n - 1 && dx < 0)) o = -S.page * w + dx * 0.3; $('#cppages').style.transform = 'translate3d(' + o + 'px,0,0)'; }
      else if (g.kind === 'lock') { S.el.lock.style.transform = 'translate3d(0,' + Math.min(0, dy) + 'px,0)'; S.el.lock.style.opacity = String(Math.max(0.2, 1 + dy / 700)); }
      else if (g.kind === 'card' && g.el) { g.el.style.transform = 'translate3d(0,' + Math.min(0, dy) + 'px,0)'; g.el.style.opacity = String(Math.max(0.1, 1 + dy / 300)); }
    });
    function end(e) {
      clearTimeout(lp); if (sup) unsup(); if (!g || e.pointerId !== g.id) return;
      var s = g, dx = (e.clientX - s.x0) / s.s, dy = (e.clientY - s.y0) / s.s; g = null;
      if (e.timeStamp - s.t > 90) { s.vx = 0; s.vy = 0; }   // 放開前停了一下：不算甩動
      if (!s.on) return;
      sup = true; unsup();
      if (s.kind === 'home') { var w = scr.offsetWidth, i = S.page; if (dx < -w * 0.22 || s.vx < -0.45) i++; else if (dx > w * 0.22 || s.vx > 0.45) i--; $('#cppages').classList.remove('drag'); setPage(i); }
      else if (s.kind === 'lock') { var L = S.el.lock; L.classList.remove('drag'); L.style.opacity = ''; if (dy < -90 || s.vy < -0.5) unlock(); else L.style.transform = ''; }
      else if (s.kind === 'hbar') { if (dy < -S.el.scr.offsetHeight * 0.36 && Math.abs(s.vy) < 0.9) openSwitch(); else if (dy < -24) { if (S.layer === 'home') openSwitch(); else goHome(); } }
      else if (s.kind === 'status') { if (dy > 24) { if ((s.x0 - scr.getBoundingClientRect().left) / s.s < scr.offsetWidth * 0.55) openNC(); else openCC(); } }
      else if (s.kind === 'shade') { if (dy < -30) closeShades(); }
      else if (s.kind === 'card' && s.el) { if (dy < -90 || s.vy < -0.5) closeCard(s.el.getAttribute('data-id')); else { s.el.style.transform = ''; s.el.style.opacity = ''; } }
    }
    scr.addEventListener('pointerup', end); scr.addEventListener('pointercancel', end);
    scr.addEventListener('contextmenu', function (e) { if (e.target.closest('.cp-app-ic')) e.preventDefault(); });
    scr.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (deviceBack()) e.preventDefault(); } else if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('div[role="button"][data-dv]')) { e.preventDefault(); dv(e.target.getAttribute('data-dv'), e.target, e); } else if ((e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) && e.target.closest && e.target.closest('.cp-app-ic[data-app]')) { e.preventDefault(); quickMenu(e.target.closest('.cp-app-ic')); } });
  }
  function dv(a, b, e) {
    var st = S.st;
    if (a === 'unlock') unlock();
    else if (a === 'nc') openNC(); else if (a === 'cc') openCC(); else if (a === 'shclose') closeShades();
    else if (a === 'page') setPage(+b.getAttribute('data-i'));
    else if (a === 'popclose') closePop();
    else if (a === 'quick') { var id = b.getAttribute('data-a'); closePop(); openApp(id, b.getAttribute('data-view') || '', {}); }
    else if (a === 'notif' || a === 'ban') {
      var link = null; if (a === 'ban') { link = S.el.ban._link; S.el.ban.hidden = true; } else { var n = st.notifs.filter(function (x) { return x.id === b.getAttribute('data-id'); })[0]; link = n && (n.link || { app: n.app }); if (n) st.notifs.splice(st.notifs.indexOf(n), 1); }
      closeShades(); unlock(function () { if (link && APPS[link.app] && installed().indexOf(link.app) >= 0) openApp(link.app, link.view || '', link.id ? { id: link.id } : {}); renderLock(); });
    }
    else if (a === 'ncclear') { st.notifs = []; saveSoon(); openNC(); renderLock(); }
    else if (a === 'tog') {
      var k = b.getAttribute('data-k'); if (k === 'dark') st.set.dark = !S.dark; else st.set[k] = !st.set[k];
      if (k === 'silent') auVol(); saveSoon(); if (k === 'dark') { retheme(); if (S.layer === 'app') renderApp(true); } else statusbar(); openCC();
    }
    else if (a === 'lock') lockNow();
    else if (a === 'nptog') { auToggle(); openCC(); }
    else if (a === 'swopen') { var sid = b.getAttribute('data-id'); S.app = sid; S.recents = [sid].concat(S.recents.filter(function (x) { return x !== sid; })); setLayer('app'); renderApp(false); }
    else if (a === 'swclose') closeCard(b.getAttribute('data-id'));
  }
  S.el = {};
  document.addEventListener('click', function (e) { var h = e.target.closest && e.target.closest('#cphbar'); if (!h || !S.st) return; if (S.layer === 'switch' || S.layer === 'app') goHome(); else if (S.layer === 'home') { if (!closePop() && !closeShades()) setPage(0); } });
  function appClick(t, e) {
    var def = APPS[S.app], b;
    if ((b = t.closest('[data-nav="back"]'))) { back(); return; }
    if ((b = t.closest('[data-tab]'))) { S.stacks[S.app] = [{ view: b.getAttribute('data-tab'), p: {} }]; renderApp(false); return; }
    if ((b = t.closest('[data-open]'))) { var p = {}; if (b.getAttribute('data-id')) p.id = b.getAttribute('data-id'); openApp(b.getAttribute('data-open'), b.getAttribute('data-view') || '', p); return; }
    if ((b = t.closest('[data-act]'))) { if (def.act) try { def.act(b.getAttribute('data-act'), b, ctxOf(S.app), e); } catch (err) { console.error('[CharPhone] act', S.app, err); } return; }
    if ((b = t.closest('[data-go]'))) { var q = {}; for (var k in b.dataset) if (k !== 'go') q[k] = b.dataset[k]; push(b.getAttribute('data-go'), q); return; }
  }

  // ---------- 每秒：時間、電量、組件、目前畫面 ----------
  var tk = 0;
  function tick() {
    var st = S.st; if (!st || S.paused) return; S.tickN++;
    var now = Date.now(), e;
    if (S.tickN % 5 === 0 || S.tickN === 1) { var b = $('.cp-st-l b', S.el.stat); if (b) b.textContent = hm(now); if ((e = document.getElementById('cplktime'))) e.textContent = hm(now); }
    if (now - st.batt.t >= 6e5) { E.simBattery(st, st.batt.t, now); statusbar(); saveSoon(); }
    widgetTick();
    if (AU.playing) { schedule(); if (AU.cur && auPos() >= AU.cur.dur) { st.music.recent.push({ id: AU.cur.id, t: now, ev: null, you: true }); auSkip(1); if (S.layer === 'app' && S.app === 'music') renderApp(true); } }
    var C = S.mem.clock; if (C && C.tEnd && now >= C.tEnd) { C.tEnd = 0; C.tLeft = 0; C.tDone = now; ring(st.set.ring, 3); banner('clock', '計時器', '時間到了', { app: 'clock', view: 'timer' }); if (S.layer === 'app' && S.app === 'clock') renderApp(true); }
    if (S.layer === 'app' && curView && curView.tick) try { curView.tick($('.cp-body', S.el.app), ctxOf(S.app)); } catch (err) { /* 略過 */ }
  }
  function startTick() { S.paused = false; clearInterval(tk); tk = setInterval(tick, 1000); tick(); root.classList.remove('cp-paused'); }
  function stopTick() { clearInterval(tk); tk = 0; S.paused = true; root.classList.add('cp-paused'); if (AU.playing) { auPause(); AU.wasPlaying = true; } }
  function hide() { if (S.paused) return; stopTick(); saveNow(); S.hidAt = Date.now(); }
  function show() {
    if (!S.st || !S.paused) return; var cov = false; try { cov = document.documentElement.classList.contains('wos-covered') || document.documentElement.classList.contains('wos-parked') || document.hidden; } catch (e) { cov = false; }
    if (cov) return;
    var now = Date.now(); if (S.hidAt && now - S.hidAt > 10 * 6e4) { var r = E.advance(S.st, now); if (r.n) { renderLock(); if (S.layer === 'home') renderHome(); saveSoon(); } }
    AU.wasPlaying = false; startTick(); statusbar();
  }
  document.addEventListener('wos:covered', hide); document.addEventListener('wos:hidden', hide);
  document.addEventListener('wos:uncovered', show); document.addEventListener('wos:shown', show);
  document.addEventListener('visibilitychange', function () { if (document.hidden) hide(); else show(); });
  window.addEventListener('pagehide', function () { saveNow(); auStop(); });
  window.addEventListener('resize', function () { if (S.st && S.dev && S.layer !== 'app') renderHome(); });
  document.addEventListener('warmth:lang', function () { topbar(); if (S.st && S.dev) { renderHome(); renderLock(); if (S.layer === 'app') renderApp(true); } });

  window.CharPhone = {
    S: S, E: E, A: A, T: T, esc: esc, p2: p2, hm: hm, md: md, WD: WD, dayLabel: dayLabel, when: when, money: money, dur: dur, mins: mins, asset: asset, avatar: avatar, ownerAv: ownerAv, appName: appName, city: city, dateLine: dateLine,
    app: function (id, def) { APPS[id] = def; }, apps: APPS, installed: installed, openApp: openApp, goHome: goHome, lock: lockNow, unlock: unlock, toast: toast, banner: banner, sheet: sheet, closeSheet: closeSheet, intro: introSheet,
    retheme: retheme, wallOf: wallOf, renderApp: renderApp, save: saveSoon, saveNow: saveNow, statusbar: statusbar, reload: function () { if (S.ch) openPhone(S.ch); },
    audio: { ok: auOk, play: auPlay, pause: auPause, toggle: auToggle, skip: auSkip, seek: auSeek, pos: auPos, stop: auStop, state: AU, ring: ring, RINGS: RINGS, vol: auVol },
    boot: boot
  };
  // App 都登記好之後開機（charphone-apps.js 在這支之後載入）
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 0); }); else setTimeout(boot, 0);
})();
