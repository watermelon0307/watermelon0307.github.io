/* 鎖屏（WarmthLock）：設定 → 這台裝置與資料 → 鎖屏（os/LockScreen.html）打開才有；預設關閉，沒開的人不會載到這個檔案。
   ------------------------------------------------------------
   這一層只蓋住餘溫的畫面，不是資料加密：能直接讀這台裝置檔案的人還是讀得到，設定頁也這樣寫。
   - 解鎖：圖案、數字密碼、系統的 Face ID／指紋（WebAuthn，和 os/album-store.js 同一種做法，只在這台裝置把關）
   - 什麼時候鎖：打開餘溫、離開超過設定的時間、自己按「現在鎖上」
   - 連續錯 5 次開始要等：30 秒、1、5、15、最多 30 分鐘
   - 忘記了：回答密保問題、重新驗證餘溫帳號、或申請後等 24 小時。三種都只拿掉鎖屏，不刪任何資料
   - 存在哪：localStorage 的 warmth.local.screenlock.*。圖案、數字、答案只存加鹽的 PBKDF2 結果；
     warmth.local.* 不進雲端存檔（yw-cloud-save.js），備份檔也只有資料庫，所以不同步、不匯出
   - 鎖著的時候來電（靈動島）、鬧鐘卡、求助專線都露得出來；接起來的電話不會被擋，掛掉才回到鎖屏
   外殼（warmth-os.js 的 screenLock）先蓋一片不透明的底再載這個檔案；設定頁也載它，只用裡面的 core 和兩種輸入元件。 */
(function (root) {
  'use strict';
  if (root.WarmthLock) return;
  var KEY = 'warmth.local.screenlock.v1', STATE = 'warmth.local.screenlock.st', WALL = 'warmth.local.screenlock.wall', OPEN = 'warmth.lock.open';
  var ITER = 600000, WAIT_STEPS = [30, 60, 300, 900, 1800], FREE = 5, ASK_MS = 24 * 3600 * 1000, AWAY = [0, 1, 5, 15, 60, -1];
  var doc = root.document;

  // ---------- 存檔 ----------
  function getJ(k) { try { var o = JSON.parse(root.localStorage.getItem(k) || 'null'); return o && typeof o === 'object' ? o : null; } catch (e) { return null; } }
  function putJ(k, v) { try { if (v == null) root.localStorage.removeItem(k); else root.localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function hashed(x) { return !!(x && typeof x.s === 'string' && x.s && typeof x.h === 'string' && x.h); }
  /** 讀不懂、或沒有任何一種能打開的方式＝當作沒開（寧可不鎖，也不能把人鎖在外面） */
  function read() { var r = getJ(KEY); return r && r.on === true && (hashed(r.pat) || hashed(r.pin)) ? r : null; }
  function save(r) { return putJ(KEY, r); }
  function state() { return getJ(STATE) || {}; }
  function patch(p) { var s = state(); Object.keys(p).forEach(function (k) { if (p[k] == null) delete s[k]; else s[k] = p[k]; }); return putJ(STATE, Object.keys(s).length ? s : null); }
  /** 拿掉鎖屏：只動鎖屏自己的三個鍵 */
  function clear() { putJ(KEY, null); putJ(STATE, null); putJ(WALL, null); }

  // ---------- 驗證 ----------
  function b64(buf) { return root.btoa(String.fromCharCode.apply(null, new Uint8Array(buf))); }
  function unb64(s) { var t = root.atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), a = new Uint8Array(t.length); for (var i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a; }
  function rnd(n) { var a = new Uint8Array(n); root.crypto.getRandomValues(a); return a; }
  function canHash() { return !!(root.crypto && root.crypto.subtle && root.TextEncoder); }
  function derive(kind, value, salt, iter) {
    var S = root.crypto.subtle;
    return S.importKey('raw', new root.TextEncoder().encode(kind + ':' + value), 'PBKDF2', false, ['deriveBits'])
      .then(function (k) { return S.deriveBits({ name: 'PBKDF2', salt: unb64(salt), iterations: iter || ITER, hash: 'SHA-256' }, k, 256); }).then(b64);
  }
  function make(kind, value) { var s = b64(rnd(16)); return derive(kind, value, s, ITER).then(function (h) { return { s: s, h: h, i: ITER }; }); }
  function same(a, b) { if (typeof a !== 'string' || a.length !== b.length) return false; for (var i = 0, d = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
  /** 答案：全形半形、大小寫、空白不算錯 */
  function answerOf(s) { s = String(s == null ? '' : s); try { s = s.normalize('NFKC'); } catch (e) { /* 略過 */ } return s.toLowerCase().replace(/\s+/g, ''); }

  // 錯誤次數：解鎖和密保問題分開算（有人一直畫錯，主人還是可以馬上回答問題）
  function slot(kind) { return kind === 'qa' ? ['qn', 'qu'] : ['n', 'u']; }
  function waitLeft(kind, now) {
    var s = state(), k = slot(kind), max = WAIT_STEPS[WAIT_STEPS.length - 1] * 1000; now = now || Date.now();
    var left = (+s[k[1]] || 0) - now;
    if (left > max) { var p = {}; p[k[1]] = now + max; patch(p); left = max; }   // 時鐘被調過：最多就是等最長的那一段，不會等到天荒地老
    return left > 0 ? left : 0;
  }
  function stepFor(n) { return n < FREE ? 0 : WAIT_STEPS[Math.min(n - FREE, WAIT_STEPS.length - 1)] * 1000; }
  /** 對答案。先記一次錯再對：對的時候清掉；對到一半關掉重開也不會少算 */
  function check(kind, value) {
    var r = read(), rec = r && (kind === 'qa' ? r.qa : r[kind]), k = slot(kind);
    if (!hashed(rec)) return Promise.resolve({ ok: false, wait: 0, gone: true });
    var w = waitLeft(kind); if (w) return Promise.resolve({ ok: false, wait: w });
    if (!canHash()) return Promise.resolve({ ok: false, wait: 0, nohash: true });
    var n = (+state()[k[0]] || 0) + 1, p = {}, until = stepFor(n);
    p[k[0]] = n; p[k[1]] = until ? Date.now() + until : null; patch(p);
    return derive(kind, kind === 'qa' ? answerOf(value) : value, rec.s, rec.i).then(function (h) {
      if (same(rec.h, h)) { var q = {}; q[k[0]] = null; q[k[1]] = null; patch(q); return { ok: true, wait: 0 }; }
      return { ok: false, wait: waitLeft(kind), left: Math.max(0, FREE - n) };
    });
  }

  // 太好猜的不收：全部一樣、連號、畫不到 4 個點
  function weakPin(v) {
    if (!/^\d{4,8}$/.test(v)) return 'len';
    if (/^(\d)\1+$/.test(v) || '01234567890'.indexOf(v) >= 0 || '09876543210'.indexOf(v) >= 0) return 'easy';
    return '';
  }

  // ---------- 系統的 Face ID／指紋 ----------
  function bioAvailable() {
    try {
      var P = root.PublicKeyCredential;
      if (!P || !root.navigator.credentials || !root.isSecureContext || typeof P.isUserVerifyingPlatformAuthenticatorAvailable !== 'function') return Promise.resolve(false);
      return P.isUserVerifyingPlatformAuthenticatorAvailable().then(Boolean, function () { return false; });
    } catch (e) { return Promise.resolve(false); }
  }
  function bioEnroll() {
    return root.navigator.credentials.create({ publicKey: {
      rp: { name: '餘溫' }, user: { id: rnd(16), name: 'warmth-lock', displayName: '餘溫鎖屏' }, challenge: rnd(32),
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000, attestation: 'none'
    } }).then(function (c) { if (!c) throw new Error('cancel'); return { id: b64(c.rawId), at: Date.now() }; });
  }
  function bioCheck() {
    var r = read(); if (!r || !r.bio) return Promise.resolve(false);
    return root.navigator.credentials.get({ publicKey: { challenge: rnd(32), allowCredentials: [{ type: 'public-key', id: unb64(r.bio.id) }], userVerification: 'required', timeout: 60000 } })
      .then(function (a) { var d = a && a.response && a.response.authenticatorData ? new Uint8Array(a.response.authenticatorData) : null; return !!(d && d.length > 32 && (d[32] & 0x05) === 0x05); });
  }

  // ---------- 等 24 小時的那條路 ----------
  function askLeft(now) {
    var at = +state().ask || 0; if (!at) return -1; now = now || Date.now();
    if (at > now) { patch({ ask: now }); at = now; }   // 時鐘往回調：從現在重算，不會越等越久
    return Math.max(0, at + ASK_MS - now);
  }

  // ---------- 帳號（重新驗證用） ----------
  function maskMail(m) { var p = String(m || '').split('@'); return p.length === 2 ? p[0].slice(0, 1) + '•••@' + p[1] : ''; }
  function topWin() { try { return root.top && root.top.document ? root.top : root; } catch (e) { return root; } }
  /** 現在登入的雲端帳號（示範帳號、自架模式沒有可以重新驗證的服務，回 null） */
  function account() {
    try {
      var Y = topWin().YowenID; if (!Y || Y.mode !== 'supabase') return null;
      var s = Y.session(), m = String(s && s.login || '').trim().toLowerCase();
      return /^[^\s@]+@[^\s@]+$/.test(m) ? { login: m, mask: maskMail(m) } : null;
    } catch (e) { return null; }
  }
  /** 記住「開鎖屏時登入的是哪個帳號」（遮住的郵箱＋加鹽雜湊）：之後登入過期了，也只有同一個帳號能重設 */
  function syncAccount() {
    var r = read(), a = account(); if (!r || !a || !canHash() || (r.acct && r.acct.m === a.mask)) return Promise.resolve();
    return make('acct', a.login).then(function (x) { var now = read(); if (!now) return; x.m = a.mask; now.acct = x; save(now); });
  }
  function accountMatch(mail) {
    var a = account(), r = read(); mail = String(mail || '').trim().toLowerCase();
    if (a) return Promise.resolve(a.login === mail);
    if (!r || !hashed(r.acct)) return Promise.resolve(false);
    return derive('acct', mail, r.acct.s, r.acct.i).then(function (h) { return same(r.acct.h, h); });
  }
  function canRelogin() { var r = read(); try { return topWin().YowenID.mode === 'supabase' && !!(account() || (r && hashed(r.acct))); } catch (e) { return false; } }

  // ---------- 字（主畫面與外殼沒有載 os/i18n.js 的大表，這裡自己認得五種語言） ----------
  var LANGS = ['zh-Hant', 'zh-Hans', 'ja', 'ko', 'en'];
  var S = {
    name: ['餘溫已鎖上', '余温已锁上', '余温はロック中', '여온이 잠겨 있어요', 'Warmth is locked'],
    pat: ['畫出你的圖案', '画出你的图案', 'パターンを描いてください', '패턴을 그려 주세요', 'Draw your pattern'],
    pin: ['輸入數字密碼', '输入数字密码', '暗証番号を入力', '숫자 비밀번호 입력', 'Enter your PIN'],
    busy: ['對一下…', '核对中…', '確認中…', '확인 중…', 'Checking…'],
    bad: ['不對，再試一次', '不对，再试一次', '違います。もう一度', '틀렸어요. 다시 해 보세요', 'Not quite. Try again'],
    badn: ['不對，再錯 {n} 次要等一下', '不对，再错 {n} 次要等一下', '違います。あと {n} 回で待ち時間に入ります', '틀렸어요. {n}번 더 틀리면 잠시 기다려야 해요', 'Not quite. {n} more before a short wait'],
    wait: ['錯太多次，{t}後再試', '错太多次，{t}后再试', '間違いが続きました。{t} 後にもう一度', '여러 번 틀렸어요. {t} 뒤에 다시', 'Too many tries. Again in {t}'],
    few: ['至少連 4 個點', '至少连 4 个点', '4 点以上つないでください', '점을 4개 이상 이어 주세요', 'Connect at least 4 dots'],
    m_pat: ['圖案', '图案', 'パターン', '패턴', 'Pattern'], m_pin: ['數字', '数字', '数字', '숫자', 'PIN'], m_bio: ['Face ID／指紋', 'Face ID／指纹', 'Face ID／指紋', 'Face ID·지문', 'Face ID / Touch'],
    bio_no: ['沒有通過，也可以用下面的方式', '没有通过，也可以用下面的方式', '確認できませんでした。下の方法でも開けます', '확인되지 않았어요. 아래 방법으로도 열 수 있어요', 'Not verified. You can use the other way below'],
    help: ['需要幫忙', '需要帮忙', '助けが必要なとき', '도움이 필요해요', 'Need help now'], forgot: ['忘記了', '忘记了', '忘れたとき', '잊어버렸어요', 'Forgot'],
    done: ['完成', '完成', '完了', '완료', 'Done'], del: ['刪一位', '删一位', '1 つ消す', '한 자리 지우기', 'Delete'], back: ['返回', '返回', '戻る', '돌아가기', 'Back'], dot: ['第 {n} 點', '第 {n} 点', '{n} 番目の点', '{n}번 점', 'Dot {n}'],
    h_t: ['你不用一個人撐著', '你不用一个人撑着', 'ひとりで抱えなくていい', '혼자 버티지 않아도 돼요', 'You do not have to carry this alone'],
    h_p: ['如果現在很難熬，可以直接打給真人，不用解鎖。', '如果现在很难熬，可以直接打给真人，不用解锁。', 'つらいときは、ロックを解除しなくても電話できます。', '지금 힘들다면 잠금을 풀지 않고도 바로 전화할 수 있어요.', 'If things are hard right now, you can call a real person without unlocking.'],
    h_o: ['不在這個地區的話，請找當地的支持專線或緊急電話。', '不在这个地区的话，请找当地的支持专线或紧急电话。', 'ほかの地域にいるときは、現地の相談窓口か緊急電話へ。', '다른 지역에 있다면 현지 상담 전화나 긴급 전화를 이용해 주세요.', 'Outside this region, please contact your local support line or emergency number.'],
    f_t: ['忘記怎麼打開了', '忘记怎么打开了', '開き方を忘れたとき', '여는 방법을 잊었을 때', 'Forgot how to open it'],
    f_p: ['下面每一種都只會拿掉鎖屏，聊天、相簿和記憶都不會動。', '下面每一种都只会拿掉锁屏，聊天、相册和记忆都不会动。', 'どの方法もロックを外すだけです。チャット、アルバム、記憶はそのまま残ります。', '어느 방법이든 잠금만 풀려요. 채팅, 앨범, 기억은 그대로예요.', 'Each option only removes the lock. Chats, photos and memories stay as they are.'],
    f_q: ['回答密保問題', '回答密保问题', '秘密の質問に答える', '보안 질문에 답하기', 'Answer the security question'],
    f_a: ['重新驗證餘溫帳號', '重新验证余温账号', '余温アカウントで確認', '여온 계정으로 확인', 'Verify your Warmth account'], f_as: ['需要網路，用 {m}', '需要网络，用 {m}', '通信が必要です（{m}）', '인터넷 필요 ({m})', 'Needs internet, using {m}'],
    f_w: ['申請等 24 小時', '申请等 24 小时', '24 時間待って解除', '24시간 기다렸다가 풀기', 'Wait 24 hours'], f_ws: ['什麼都想不起來也行；時間到了就能打開', '什么都想不起来也行；时间到了就能打开', '何も思い出せなくても大丈夫。時間になれば開けます', '아무것도 기억나지 않아도 괜찮아요. 시간이 되면 열 수 있어요', 'Works even if you remember nothing. It opens when time is up'],
    ans: ['你的答案', '你的答案', '答え', '답', 'Your answer'], ok: ['確定', '确定', '確認', '확인', 'Confirm'], a_bad: ['答案不對', '答案不对', '答えが違います', '답이 달라요', 'That is not the answer'],
    mail: ['帳號的郵箱', '账号的邮箱', 'アカウントのメール', '계정 이메일', 'Account email'], pass: ['帳號密碼', '账号密码', 'アカウントのパスワード', '계정 비밀번호', 'Account password'], code: ['郵箱收到的驗證碼', '邮箱收到的验证码', 'メールの確認コード', '이메일 인증 코드', 'Code from your email'],
    usecode: ['改用驗證碼', '改用验证码', 'コードで確認', '인증 코드 사용', 'Use a code instead'], usepass: ['改用密碼', '改用密码', 'パスワードで確認', '비밀번호 사용', 'Use the password'], send: ['寄驗證碼', '寄验证码', 'コードを送る', '코드 보내기', 'Send code'], sent: ['寄出了，請到信箱看', '寄出了，请到邮箱看', '送信しました。メールを確認してください', '보냈어요. 메일함을 확인하세요', 'Sent. Check your inbox'],
    mail_no: ['這不是開鎖屏時的那個帳號', '这不是开锁屏时的那个账号', 'ロックを設定したときのアカウントと違います', '잠금을 설정한 계정이 아니에요', 'That is not the account this lock was set up with'], net: ['連不上驗證服務，等有網路再試，或用別的方式', '连不上验证服务，等有网络再试，或用别的方式', '確認サービスにつながりません。通信できるときに試すか、別の方法を', '확인 서비스에 연결할 수 없어요. 나중에 다시 하거나 다른 방법을 쓰세요', 'Cannot reach the verification service. Try later or use another way'],
    asked: ['已申請解除，還要 {t}', '已申请解除，还要 {t}', '解除を申請中。あと {t}', '해제 신청됨. {t} 남음', 'Removal requested. {t} left'], askcancel: ['取消申請', '取消申请', '申請を取り消す', '신청 취소', 'Cancel request'], askopen: ['時間到了，打開餘溫', '时间到了，打开余温', '時間になりました。開く', '시간이 됐어요. 열기', 'Time is up. Open Warmth'],
    askwarn: ['申請後要等滿 24 小時。這段時間鎖屏上會寫著有人申請過；只要正常解鎖一次，申請就取消。', '申请后要等满 24 小时。这段时间锁屏上会写着有人申请过；只要正常解锁一次，申请就取消。', '申請から 24 時間待ちます。その間、ロック画面に申請中と表示されます。ふつうに解除すると申請は取り消されます。', '신청 후 24시간을 기다려야 해요. 그동안 잠금 화면에 신청 중이라고 표시되고, 평소처럼 한 번 열면 신청이 취소돼요.', 'You wait a full 24 hours. The lock screen shows the request meanwhile, and one normal unlock cancels it.'],
    off_t: ['鎖屏拿掉了', '锁屏拿掉了', 'ロックを外しました', '잠금을 풀었어요', 'The lock is removed'], off_p: ['你的資料都還在。想要的話，可以現在設一個新的。', '你的资料都还在。想要的话，可以现在设一个新的。', 'データはすべて残っています。よければ新しく設定できます。', '데이터는 모두 그대로예요. 원하면 지금 새로 설정할 수 있어요.', 'All your data is still here. You can set a new lock now if you like.'], renew: ['設一個新的', '设一个新的', '新しく設定', '새로 설정', 'Set a new one'], later: ['先不用', '先不用', 'あとで', '나중에', 'Not now'],
    nohash: ['這個瀏覽器現在沒辦法核對密碼。鎖屏只是遮住畫面，先讓你進去。', '这个浏览器现在没办法核对密码。锁屏只是遮住画面，先让你进去。', 'このブラウザでは確認できません。画面を隠すだけのロックなので、開けられます。', '이 브라우저에서는 확인할 수 없어요. 화면만 가리는 잠금이라 바로 열 수 있어요.', 'This browser cannot check it right now. The lock only covers the screen, so you can go in.'], enter: ['先進去', '先进去', '開く', '들어가기', 'Go in'],
    min: ['{n} 分鐘', '{n} 分钟', '{n} 分', '{n}분', '{n} min'], sec: ['{n} 秒', '{n} 秒', '{n} 秒', '{n}초', '{n} s'], hour: ['{n} 小時', '{n} 小时', '{n} 時間', '{n}시간', '{n} h']
  };
  function norm(c) { c = String(c || '').trim(); if (LANGS.indexOf(c) >= 0) return c; var l = c.toLowerCase(); return /^zh[-_]?(hans|cn|sg)/.test(l) || l === 'zh' ? 'zh-Hans' : /^zh/.test(l) ? 'zh-Hant' : /^ja/.test(l) ? 'ja' : /^ko/.test(l) ? 'ko' : /^en/.test(l) ? 'en' : ''; }
  function lang() {
    var l = ''; try { l = norm(root.localStorage.getItem('warmth.lang')); } catch (e) { /* 略過 */ }
    if (!l) try { (root.navigator.languages || [root.navigator.language]).some(function (c) { l = norm(c); return !!l; }); } catch (e) { /* 略過 */ }
    return l || 'zh-Hant';
  }
  function t(k, o) { var r = S[k] || [k], s = r[LANGS.indexOf(lang())] || r[0]; if (o) Object.keys(o).forEach(function (x) { s = s.split('{' + x + '}').join(String(o[x])); }); return s; }
  function dur(ms) { var s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? t('hour', { n: h }) + (m ? ' ' + t('min', { n: m }) : '') : s >= 60 ? t('min', { n: Math.ceil(s / 60) }) : t('sec', { n: s }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function calm() { try { return root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }

  // ---------- 圖案：九顆光點，一條暖線 ----------
  var MID = { '02': 1, '08': 4, '06': 3, '17': 4, '26': 4, '28': 5, '35': 4, '68': 7 };
  function pathAdd(path, i) {
    if (i < 0 || i > 8 || path.indexOf(i) >= 0) return path;
    var a = path[path.length - 1], out = path.slice();
    if (a != null) { var m = MID[Math.min(a, i) + '' + Math.max(a, i)]; if (m != null && out.indexOf(m) < 0) out.push(m); }
    out.push(i); return out;
  }
  /** host 裡放一塊圖案板。o.onDone('0-1-4-…', 點數)；回傳 { clear, bad, off(true/false), focus } */
  function mountPattern(host, o) {
    var d = host.ownerDocument, path = [], drag = null, off = false, tm = 0, hide = !!(o && o.hide);
    host.innerHTML = '<div class="lk-pat' + (hide ? ' hush' : '') + '" role="group" aria-label="' + esc(t('pat')) + '"><svg viewBox="0 0 300 300" aria-hidden="true"><polyline class="glow"/><polyline class="line"/><line class="lead"/></svg>' +
      [0, 1, 2, 3, 4, 5, 6, 7, 8].map(function (i) { return '<button type="button" class="lk-dot" data-i="' + i + '" aria-pressed="false" aria-label="' + esc(t('dot', { n: i + 1 })) + '"><i></i></button>'; }).join('') +
      '</div><button type="button" class="lk-ok" hidden>' + esc(t('done')) + '</button>';
    var pad = host.firstChild, okb = host.lastChild, dots = Array.prototype.slice.call(pad.querySelectorAll('.lk-dot')), lines = pad.querySelectorAll('polyline'), lead = pad.querySelector('.lead');
    function xy(i) { return [50 + (i % 3) * 100, 50 + Math.floor(i / 3) * 100]; }
    function paint(p) {
      var pts = path.map(function (i) { return xy(i).join(','); }).join(' ');
      lines[0].setAttribute('points', pts); lines[1].setAttribute('points', pts);
      dots.forEach(function (b, i) { var on = path.indexOf(i) >= 0; b.classList.toggle('on', on); b.classList.toggle('tip', on && path[path.length - 1] === i); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      var l = path.length && p ? xy(path[path.length - 1]) : null;
      lead.style.display = l ? '' : 'none';
      if (l) { lead.setAttribute('x1', l[0]); lead.setAttribute('y1', l[1]); lead.setAttribute('x2', p[0]); lead.setAttribute('y2', p[1]); }
    }
    function at(e) { var r = pad.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 300, (e.clientY - r.top) / r.height * 300]; }
    function hit(p) { for (var i = 0; i < 9; i++) { var c = xy(i); if (Math.hypot(c[0] - p[0], c[1] - p[1]) < 34) return i; } return -1; }
    function wipe() { clearTimeout(tm); path = []; drag = null; pad.classList.remove('bad'); okb.hidden = true; paint(); }
    function done() { var p = path.slice(); drag = null; okb.hidden = true; paint(); if (!p.length) return; o.onDone(p.join('-'), p.length); }
    pad.addEventListener('pointerdown', function (e) {
      if (off || (e.button != null && e.button > 0)) return;
      wipe(); drag = e.pointerId; var p = at(e), i = hit(p); if (i >= 0) path = [i];
      try { pad.setPointerCapture(e.pointerId); } catch (x) { /* 略過 */ }
      paint(p); e.preventDefault();
    });
    pad.addEventListener('pointermove', function (e) {
      if (drag !== e.pointerId || off) return;
      var L = e.getCoalescedEvents ? e.getCoalescedEvents() : [], p = at(e); (L.length ? L : [e]).forEach(function (q) { var i = hit(at(q)); if (i >= 0) path = pathAdd(path, i); }); paint(p);
    });
    pad.addEventListener('pointerup', function (e) { if (drag === e.pointerId) done(); });
    pad.addEventListener('pointercancel', function (e) { if (drag === e.pointerId) wipe(); });
    // 鍵盤與讀屏：九個點是按鈕，一顆一顆選，再按「完成」
    pad.addEventListener('click', function (e) {
      if (e.detail !== 0 || off) return; var b = e.target.closest && e.target.closest('.lk-dot'); if (!b) return;
      if (pad.classList.contains('bad')) wipe();
      path = pathAdd(path, +b.getAttribute('data-i')); okb.hidden = false; paint();
    });
    pad.addEventListener('keydown', function (e) {
      if (off) return;
      var i = dots.indexOf(d.activeElement), n = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 3, ArrowUp: -3 }[e.key];
      if (n && i >= 0) { var j = i + n; if (j >= 0 && j < 9 && (Math.abs(n) > 1 || Math.floor(i / 3) === Math.floor(j / 3))) dots[j].focus(); e.preventDefault(); }
      else if (e.key === 'Backspace') { path = path.slice(0, -1); okb.hidden = !path.length; paint(); e.preventDefault(); }
    });
    okb.addEventListener('click', done);
    paint();
    return {
      clear: wipe,
      bad: function () { pad.classList.add('bad'); clearTimeout(tm); tm = setTimeout(wipe, 900); },
      off: function (v) { off = !!v; pad.classList.toggle('off', off); if (off) { drag = null; paint(); } },
      focus: function () { try { dots[4].focus({ preventScroll: true, focusVisible: false }); } catch (e) { /* 略過 */ } }
    };
  }

  // ---------- 數字密碼 ----------
  function mountPin(host, o) {
    var v = '', off = false, tm = 0;
    host.innerHTML = '<div class="lk-pin"><div class="lk-beads" aria-hidden="true"></div><p class="lk-sr" role="status" aria-live="polite"></p><div class="lk-keys" role="group" aria-label="' + esc(t('pin')) + '">' +
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'].map(function (k) {
        return k === 'del' ? '<button type="button" class="lk-key s" data-n="del" aria-label="' + esc(t('del')) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11v12H9l-5-6zM12.5 9.8l4 4.4M16.5 9.8l-4 4.4"/></svg></button>'
          : k === 'ok' ? '<button type="button" class="lk-key s go" data-n="ok" aria-label="' + esc(t('done')) + '" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4.2 4.2L18.5 8"/></svg></button>'
            : '<button type="button" class="lk-key" data-n="' + k + '">' + k + '</button>';
      }).join('') + '</div></div>';
    var box = host.firstChild, beads = box.querySelector('.lk-beads'), sr = box.querySelector('.lk-sr'), okb = box.querySelector('.go');
    function paint() { var n = Math.max(4, v.length), h = ''; for (var i = 0; i < n; i++) h += '<i class="' + (i < v.length ? 'on' : '') + '"></i>'; beads.innerHTML = h; okb.disabled = off || v.length < 4; sr.textContent = v.length ? String(v.length) : ''; }
    function press(k) {
      if (off) return false; clearTimeout(tm); box.classList.remove('bad');
      if (k === 'del') v = v.slice(0, -1); else if (k === 'ok') { if (v.length < 4) return true; o.onDone(v); return true; } else if (v.length < 8) v += k;
      paint(); return true;
    }
    box.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-n]'); if (b) press(b.getAttribute('data-n')); });
    paint();
    return {
      clear: function () { v = ''; box.classList.remove('bad'); paint(); },
      bad: function () { v = ''; paint(); box.classList.add('bad'); tm = setTimeout(function () { box.classList.remove('bad'); }, 700); },
      off: function (x) { off = !!x; box.classList.toggle('off', off); Array.prototype.forEach.call(box.querySelectorAll('.lk-key'), function (b) { b.disabled = off; }); paint(); },
      key: function (e) { var k = /^\d$/.test(e.key) ? e.key : e.key === 'Backspace' ? 'del' : e.key === 'Enter' ? 'ok' : ''; if (!k || e.ctrlKey || e.metaKey || e.altKey) return false; if (k === 'ok' && root.document.activeElement && root.document.activeElement.matches && root.document.activeElement.matches('button:not(.lk-key)')) return false; press(k); e.preventDefault(); return true; },
      focus: function () { try { box.querySelector('.lk-key').focus({ preventScroll: true, focusVisible: false }); } catch (e) { /* 略過 */ } }
    };
  }

  // ---------- 桌布取色 ----------
  function hsl(r, g, b) { r /= 255; g /= 255; b /= 255; var a = Math.max(r, g, b), i = Math.min(r, g, b), l = (a + i) / 2, d = a - i, h = 0, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0; if (d) h = a === r ? ((g - b) / d + 6) % 6 : a === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, Math.min(1, s), l]; }
  /** [r,g,b,權重] 清單 → { h, s, l }：色相照彩度加權（灰的部分不拉走顏色），l 是整體亮度 */
  function toneOf(px) {
    var x = 0, y = 0, sw = 0, lum = 0, n = 0, sat = 0;
    px.forEach(function (p) { var w = p[3] == null ? 1 : p[3], c = hsl(p[0], p[1], p[2]), k = w * c[1] * (1 - Math.abs(2 * c[2] - 1)); x += Math.cos(c[0] * Math.PI / 180) * k; y += Math.sin(c[0] * Math.PI / 180) * k; sw += k; sat += c[1] * k; lum += w * (.2126 * p[0] + .7152 * p[1] + .0722 * p[2]) / 255; n += w; });
    if (!n) return { h: 212, s: .3, l: .9 };
    var h = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
    return sw / n < .012 ? { h: 212, s: .05, l: lum / n } : { h: Math.round(h), s: +(sat / sw).toFixed(2), l: +(lum / n).toFixed(3) };
  }
  function cssColors(css) {
    var out = [], m, re = /#([0-9a-f]{6}|[0-9a-f]{3})\b|rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?/gi;
    while ((m = re.exec(css))) {
      if (m[1]) { var x = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1]; out.push([parseInt(x.slice(0, 2), 16), parseInt(x.slice(2, 4), 16), parseInt(x.slice(4, 6), 16), 1]); }
      else { var a = m[5] == null ? 1 : +m[5]; if (a > .06) out.push([+m[2], +m[3], +m[4], a * .7]); }
    }
    return out;
  }
  function osBase() { return new URL('os/', topWin().document.baseURI).href; }
  function absCss(css) { return String(css).replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, function (all, q, u) { if (/^(data|blob|https?):/i.test(u)) return all; try { return 'url("' + new URL(u, osBase()).href + '")'; } catch (e) { return all; } }); }
  function firstUrl(css) { var m = /url\(\s*(['"]?)(data:[^'")]+|[^'")]+)\1\s*\)/.exec(css); return m ? m[2] : ''; }
  function nightNow() { try { return topWin().document.documentElement.classList.contains('wk-night'); } catch (e) { return false; } }
  // 整套主題的桌布：跟 bridge.js 的 YWThemeWall 同一個規則（日夜、直橫換成對的那張；#on＝不跟日夜）
  function themeArt(bg) { var w = root.innerWidth > root.innerHeight ? 'w' : 'p', n = nightNow() ? 'night' : 'day'; return bg.length > 600 ? bg : bg.replace(/art\/themes\/([a-z]+)-(day|night)-[pw]\.webp(#on)?/g, function (_, id, t, on) { return 'art/themes/' + id + '-' + (on ? t : n) + '-' + w + '.webp' + (on || ''); }); }
  // 主畫面正在用的底：直接看它畫出來的那一層（內建桌布的樣子只有主畫面知道）；記成一小段 CSS，下次剛打開、主畫面還沒好時先用
  function wallOf() {
    var o = getJ('warmth.wallpaper'), id = (o && o.id) || '-', key = id + (nightNow() ? '|n' : '|d'), css = '';
    if (o && typeof o.bg === 'string' && o.bg.length > 4 && o.bg.length < 1300000 && !/^(https?:|\/\/)/.test(firstUrl(o.bg))) return absCss(themeArt(o.bg));
    try {
      var f = topWin().document.querySelector('.wos-win[data-page="Home"] iframe'), r = f && f.contentDocument.querySelector('[data-wos-root="Home"]');
      var el = r && r.querySelector(':scope > div[aria-hidden="true"][style*="-30px"]');
      if (el) { var cs = f.contentWindow.getComputedStyle(el); css = +cs.opacity > .3 && (cs.backgroundImage !== 'none' || !/rgba\(0, 0, 0, 0\)/.test(cs.backgroundColor)) ? el.style.background || '' : ''; if (!css || css.length > 3000) css = ''; }
    } catch (e) { css = ''; }
    if (css) { putJ(WALL, { k: key, css: css }); return absCss(css); }
    var c = getJ(WALL); return c && c.k === key && typeof c.css === 'string' ? absCss(c.css) : '';
  }
  function tint(css) {
    var flat = toneOf(cssColors(css)), u = firstUrl(css);
    if (!u) return Promise.resolve(flat);
    return new Promise(function (ok) {
      var im = new root.Image(), done = function (v) { clearTimeout(tm); ok(v); }, tm = setTimeout(function () { done(flat); }, 2500);
      im.onload = function () { try { var c = doc.createElement('canvas'); c.width = 20; c.height = 32; var g = c.getContext('2d'); g.drawImage(im, 0, 0, 20, 32); var d = g.getImageData(0, 0, 20, 32).data, p = []; for (var i = 0; i < d.length; i += 4) if (d[i + 3] > 40) p.push([d[i], d[i + 1], d[i + 2], 1]); done(p.length ? toneOf(p) : flat); } catch (e) { done(flat); } };
      im.onerror = function () { done(flat); };
      im.src = u;
    });
  }
  /** 把桌布和取到的顏色放到一個元素上（鎖屏本身、設定頁的預覽都用這一支） */
  function dress(el, wallEl) {
    var css = wallOf(), night = nightNow();
    function put(c) { var lite = !night && c.l > .56; el.style.setProperty('--lk-h', c.h); el.style.setProperty('--lk-s', Math.round(Math.min(.62, Math.max(c.s, .04)) * 100) + '%'); el.classList.toggle('lite', lite); }
    if (wallEl) wallEl.style.background = css || (night ? 'radial-gradient(80% 46% at 78% 8%, #3A4B66, transparent 72%), linear-gradient(180deg, #232B39, #141924)' : 'radial-gradient(80% 46% at 78% 8%, #C6D7EA, transparent 72%), linear-gradient(180deg, #F0F4F8, #D8E2EC)');
    if (wallEl && /url\(/.test(css) && !/\b(cover|contain|repeat-[xy])\b|\/\s*[\d.]/.test(css.replace(/url\([^)]*\)/g, ''))) { wallEl.style.backgroundSize = 'cover'; wallEl.style.backgroundPosition = 'center'; }
    put(css ? toneOf(cssColors(css)) : { h: 212, s: .34, l: night ? .15 : .9 });
    return css ? tint(css).then(put) : Promise.resolve();
  }
  // 時鐘本體：左邊一支二十四小時的溫度管（一天過了多少），右邊玻璃字
  function clockHtml() { return '<div class="lk-tube" aria-hidden="true"><i></i><b></b><s></s><s></s><s></s></div><div class="lk-time"><time></time><p class="lk-date"></p><p class="lk-say"></p></div>'; }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function paintClock(box, now) {
    var d = now || new Date(), s = p2(d.getHours()) + ':' + p2(d.getMinutes()), tm = box.querySelector('time');
    if (tm.getAttribute('data-t') === s) return; tm.setAttribute('data-t', s); tm.setAttribute('datetime', s);
    tm.innerHTML = '<span data-t="' + s.slice(0, 2) + '">' + s.slice(0, 2) + '</span><em aria-hidden="true"><i></i><i></i></em><span data-t="' + s.slice(3) + '">' + s.slice(3) + '</span>'; tm.setAttribute('aria-label', s);
    box.style.setProperty('--lk-day', ((d.getHours() * 60 + d.getMinutes()) / 1440).toFixed(4));
    var l = lang(); try { box.querySelector('.lk-date').textContent = new Intl.DateTimeFormat(l === 'zh-Hant' ? 'zh-TW' : l === 'zh-Hans' ? 'zh-CN' : l, { month: 'long', day: 'numeric', weekday: 'long' }).format(d).replace(/日(?=[星週周])/, '日 '); } catch (e) { /* 略過 */ }
    var say = ''; try { say = topWin().WarmthTone ? topWin().WarmthTone.text('lock') : ''; } catch (e) { say = ''; } box.querySelector('.lk-say').textContent = say;
  }

  // ---------- 求助專線（和聊天、ANGEL.NET 同一組；依安裝的地區） ----------
  function lines() {
    var cn = false; try { cn = topWin().YOWEN_AUTH_CONFIG && topWin().YOWEN_AUTH_CONFIG.region === 'cn'; } catch (e) { cn = false; }
    return cn ? [['全國心理援助熱線', '12356', '24 小時'], ['希望24熱線', '400-161-9995', '24 小時，心理危機干預'], ['報警', '110', '現在就有危險'], ['急救', '120', '現在就有危險']]
      : [['安心專線', '1925', '台灣，24 小時，免付費'], ['生命線', '1995', '台灣，24 小時'], ['張老師專線', '1980', '台灣'], ['保護專線', '113', '台灣，24 小時；家暴、性侵害、被控制或威脅'], ['報警', '110', '台灣，現在就有危險'], ['救護', '119', '台灣，現在就有危險']];
  }

  var API = { KEY: KEY, STATE: STATE, ITER: ITER, AWAY: AWAY, ASK_MS: ASK_MS, read: read, save: save, state: state, patch: patch, clear: clear, make: make, check: check, answerOf: answerOf, waitLeft: waitLeft, stepFor: stepFor, weakPin: weakPin, pathAdd: pathAdd, canHash: canHash,
    bioAvailable: bioAvailable, bioEnroll: bioEnroll, bioCheck: bioCheck, askLeft: askLeft, account: account, syncAccount: syncAccount, accountMatch: accountMatch, canRelogin: canRelogin, mountPattern: mountPattern, mountPin: mountPin, toneOf: toneOf, cssColors: cssColors, dress: dress, clockHtml: clockHtml, paintClock: paintClock, lines: lines, t: t, dur: dur, lang: lang };
  root.WarmthLock = API;

  // ============================================================ 以下只在外殼（最上層視窗）用
  var html = doc && doc.documentElement, el = null, pad = null, mode = '', tick = 0, seq = 0, bioSeq = 0, locked = false, shown = false, hidAt = 0, hidT = 0, going = false, lowered = [], sheet = null, busy = false, note = '', back = null;
  function has(c) { return html.classList.contains(c); }
  /** 通話畫面真的在最上面（縮小之後網址還停在通話，wos-oncall 不會拿掉；桌面回來了就不算） */
  function onCall() { return has('wos-oncall') && !has('wos-on'); }
  function flag(v) { try { if (v) root.sessionStorage.setItem(OPEN, '1'); else root.sessionStorage.removeItem(OPEN); } catch (e) { /* 略過 */ } }
  function tell(on) { try { root.dispatchEvent(new root.CustomEvent('wos:lock', { detail: { on: on, locked: locked } })); } catch (e) { /* 略過 */ } }
  /** 通話畫面開著時整片讓開；離開通話畫面（掛斷或縮小）再蓋回來 */
  function cover() {
    var show = locked && !onCall(), was = shown;
    shown = show; if (has('wos-locked') !== show) html.classList.toggle('wos-locked', show);
    if (el) el.hidden = !show;
    seal(show);
    if (show !== was) tell(show);
    if (show && !was && el) grab();
  }
  /** 底下的畫面不能用鍵盤或讀屏操作。外殼的視窗層開機後才建好，所以每一秒也會再看一次 */
  function seal(on) {
    ['wos-layer', 'root'].forEach(function (id) { var n = doc.getElementById(id); if (!n) return; if (on && !n.hasAttribute('inert')) { n.setAttribute('inert', ''); n.setAttribute('data-lk-inert', ''); } else if (!on && n.hasAttribute('data-lk-inert')) { n.removeAttribute('data-lk-inert'); if (doc.querySelector('#ywp-root .ywp-lock')) n.setAttribute('data-ywp-inert', '1'); else n.removeAttribute('inert'); } });   // 角色鎖機還在：交給它自己解開
    topLayer(on);
    if (on) { var a = doc.activeElement; if (a && a.tagName === 'IFRAME' && !(el && el.contains(a))) grab(); }
  }
  /** 全螢幕的影片、外殼開著的對話框（showModal）在瀏覽器的最上層：會露在鎖屏上面，對話框還會讓鎖屏整片按不動。
      鎖著時退出全螢幕、把對話框收起來（拿下來再放回原位，不會觸發它的 close，寫到一半的內容還在），解開後再打開 */
  function topLayer(on) {
    try {
      if (!on) { if (!locked) lowered.splice(0).forEach(function (d) { if (d.isConnected && !d.open) d.showModal(); }); return; }   // 通話中只是讓開，還沒解鎖，對話框繼續收著
      if (doc.fullscreenElement || doc.webkitFullscreenElement) { var p = (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc); if (p && p.catch) p.catch(function () { /* 略過 */ }); }
      Array.prototype.forEach.call(doc.querySelectorAll('dialog[open]'), function (d) {
        if (!d.matches(':modal') || el && el.contains(d)) return;
        var up = d.parentNode, next = d.nextSibling; up.removeChild(d); up.insertBefore(d, next); d.removeAttribute('open'); if (lowered.indexOf(d) < 0) lowered.push(d);
      });
    } catch (e) { /* 太舊的瀏覽器不認得 :modal，也沒有 showModal 以外的最上層 */ }
  }
  function grab() { try { var a = doc.activeElement; if (a && a !== doc.body && a.blur && !(el && el.contains(a))) a.blur(); (el.querySelector('.lk-panel') || el).focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }
  function msg(s, tone) { var m = el && el.querySelector('.lk-msg'); if (!m) return; if (m.textContent !== s) m.textContent = s; m.className = 'lk-msg' + (tone ? ' ' + tone : ''); }
  function modes(r) { var L = []; if (hashed(r.pat)) L.push('pat'); if (hashed(r.pin)) L.push('pin'); return L; }

  function build() {
    if (el) return;
    el = doc.createElement('div'); el.id = 'wos-lock'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', t('name')); el.lang = lang();
    el.innerHTML = '<div class="lk-wall" aria-hidden="true"></div><div class="lk-veil" aria-hidden="true"></div><div class="lk-stage"><section class="lk-face">' + clockHtml() + '</section>' +
      '<section class="lk-panel" tabindex="-1"><p class="lk-msg" role="status" aria-live="polite"></p><div class="lk-pad"></div><div class="lk-modes" role="group"></div></section>' +
      '<footer class="lk-foot"><button type="button" data-k="help"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4.5h3l1.5 4-2 1.6a11 11 0 0 0 5.4 5.4l1.6-2 4 1.5v3A1.8 1.8 0 0 1 17.6 20 14 14 0 0 1 4 6.4 1.8 1.8 0 0 1 6 4.5z"/></svg><span>' + esc(t('help')) + '</span></button><span class="lk-asked" hidden></span><button type="button" data-k="forgot"><span>' + esc(t('forgot')) + '</span></button></footer></div>';
    html.appendChild(el);   // 放在 <html> 底下：角色鎖機（os/phone-agent.js）會把 body 裡其他東西設成不能按
    el.addEventListener('click', onClick);
    el.addEventListener('submit', onSubmit);
    el.addEventListener('input', function () { err(''); });
    ['pointerdown', 'keydown'].forEach(function (k) { el.addEventListener(k, function (e) { e.stopPropagation(); }); });
  }
  var ABOVE = '#wos-island,#ywp-root,#wos-stuck,#wos-lockfail,#ywlock,[class*="captcha" i],[id*="captcha" i]';   // 鎖著時還露在上面的：來電與計時、鬧鐘、打不開時的說明、人機驗證
  function above(n) { return !!(n && n.closest && n.closest(ABOVE)); }
  function setMode(m) {
    var r = read(); if (!r) return; var L = modes(r); if (L.indexOf(m) < 0) m = L.indexOf(r.main) >= 0 ? r.main : L[0]; mode = m; seq++; busy = false;
    var host = el.querySelector('.lk-pad'); host.className = 'lk-pad ' + m;
    pad = m === 'pat' ? mountPattern(host, { hide: r.hide === true, onDone: function (v, n) { if (n < 4) { msg(t('few'), 'bad'); pad.bad(); return; } tryIt('pat', v); } }) : mountPin(host, { onDone: function (v) { tryIt('pin', v); } });
    var h = L.length > 1 ? L.map(function (k) { return '<button type="button" data-m="' + k + '" aria-pressed="' + (k === m) + '">' + esc(t('m_' + k)) + '</button>'; }).join('') : '';
    if (r.bio && r.bio.id) h += '<button type="button" class="bio" data-m="bio"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 18.5c1.4-2 2-4.200 2-6.500a2.500 2.500 0 0 1 5 0c0 3-.6 5.600-1.800 8M5 14.500c.4-.8.6-1.600.6-2.500a6.400 6.400 0 0 1 12.800 0c0 2-.2 3.900-.7 5.700M7 5.700a9 9 0 0 1 10 0"/></svg>' + esc(t('m_bio')) + '</button>';
    var bar = el.querySelector('.lk-modes'); bar.innerHTML = h; bar.hidden = !h;
    note = ''; paint();
  }
  function paint() {
    if (!el || !locked) return;
    paintClock(el.querySelector('.lk-face')); if (shown) seal(true);
    var r = read(); if (!r) { release(); return; }
    var w = waitLeft(mode), a = askLeft(), ask = el.querySelector('.lk-asked');
    ask.hidden = a < 0; if (a >= 0) { var at = a ? t('asked', { t: dur(a) }) : ''; if (a) { if (ask.textContent !== at) ask.textContent = at; } else if (!ask.querySelector('button')) ask.innerHTML = '<button type="button" data-k="askopen">' + esc(t('askopen')) + '</button>'; }
    if (busy) return;
    if (pad) { if (w && !pad.w) { pad.off(true); pad.w = true; } else if (!w && pad.w) { pad.off(false); pad.w = false; note = ''; } }
    if (w) msg(t('wait', { t: dur(w) }), 'bad'); else msg(note || t(mode), note ? 'bad' : '');
  }
  function tryIt(kind, v) {
    if (busy) return; busy = true; var s = ++seq, P = pad; msg(t('busy')); P.off(true);
    check(kind, v).then(function (r) {
      if (s !== seq || !locked) return; busy = false;
      if (r.ok) { opened(); return; }
      if (r.nohash) { noHash(); return; }
      P.off(false); P.bad(); note = r.left > 0 && r.left <= 2 ? t('badn', { n: r.left }) : t('bad'); try { if (navigator.vibrate) navigator.vibrate(40); } catch (e) { /* 略過 */ } paint();
      setTimeout(function () { if (s === seq && !busy) { note = ''; paint(); } }, 2600);
    }, function () { if (s !== seq) return; busy = false; P.off(false); P.clear(); noHash(); });
  }
  function tryBio() {
    if (busy) return;   // 圖案或數字正在核對：等它有結果，不然那一次會被丟掉、輸入板也不會再打開
    var b = ++bioSeq, r0 = JSON.stringify(read());   // 和圖案、數字各記各的：等 Face ID 的時候照樣能畫，哪一個先對就用哪一個
    var no = function () { if (b !== bioSeq || !locked) return; note = t('bio_no'); paint(); setTimeout(function () { if (b === bioSeq && note === t('bio_no')) { note = ''; paint(); } }, 4000); };
    bioCheck().then(function (ok) { if (b !== bioSeq || !locked) return; if (ok && JSON.stringify(read()) === r0) opened(); else no(); }, no);
  }
  function noHash() { open('<h2>' + esc(t('name')) + '</h2><p>' + esc(t('nohash')) + '</p><button type="button" class="lk-btn" data-k="enter">' + esc(t('enter')) + '</button>', 'nohash'); }
  function opened() { patch({ n: null, u: null, ask: null, seen: Date.now() }); flag(true); syncAccount(); release(); }
  function release() {
    if (!locked) return; locked = false; seq++; bioSeq++; busy = false; clearInterval(tick); tick = 0; flag(true);
    var gone = el, quick = calm() || !gone || gone.hidden; close(); el = null; pad = null;
    if (gone) { gone.classList.add('out'); gone.setAttribute('inert', ''); setTimeout(function () { gone.remove(); }, quick ? 0 : 420); }
    cover();
  }
  /** 鎖上。通話中先記著，掛斷或縮小後才蓋 */
  function engage() {
    if (!read()) return false; if (locked) { cover(); return true; }
    locked = true; flag(false); patch({ seen: null });
    try { var O = root.WarmthOS; if (O && O.legacy && !onCall()) O.leaveLegacy(); } catch (e) { /* 略過 */ }   // 舊系統畫面（診斷…）先收起來，不然來電沒有地方顯示
    build(); dress(el, el.querySelector('.lk-wall')); setMode(read().main || 'pat'); clearInterval(tick); tick = setInterval(paint, 1000); cover();
    if (!calm()) { el.classList.add('in'); setTimeout(function () { if (el) el.classList.remove('in'); }, 700); }
    return true;
  }

  // ---------- 下方的面板：求助、忘記了、重設 ----------
  function open(h, k) {
    close(true); back = doc.activeElement; sheet = doc.createElement('div'); sheet.className = 'lk-sheet'; sheet.setAttribute('data-s', k);
    sheet.innerHTML = '<div class="lk-card" role="dialog" aria-modal="true" tabindex="-1">' + h + '</div>'; el.appendChild(sheet); el.querySelector('.lk-stage').setAttribute('inert', '');
    var hd = sheet.querySelector('h2'); if (hd) sheet.firstChild.setAttribute('aria-label', hd.textContent); var f = sheet.querySelector('input'); (f || sheet.firstChild).focus({ preventScroll: true });
  }
  function close(keep) { if (!sheet) return; sheet.remove(); sheet = null; var st = el && el.querySelector('.lk-stage'); if (st) st.removeAttribute('inert'); if (!keep && back && back.isConnected) try { back.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }
  var backBtn = function (k) { return '<button type="button" class="lk-link" data-k="' + (k || 'close') + '">' + esc(t('back')) + '</button>'; };
  function helpSheet() {
    open('<h2>' + esc(t('h_t')) + '</h2><p>' + esc(t('h_p')) + '</p><ul class="lk-lines">' + lines().map(function (r) { return '<li><a href="tel:' + r[1].replace(/[^\d]/g, '') + '"><span><b>' + esc(r[0]) + '</b><small>' + esc(r[2]) + '</small></span><strong>' + esc(r[1]) + '</strong></a></li>'; }).join('') + '</ul><p class="lk-fine">' + esc(t('h_o')) + '</p>' + backBtn(), 'help');
  }
  function forgotSheet() {
    var r = read(); if (!r) { release(); return; } var a = askLeft(), who = account(), m = who ? who.mask : r.acct && r.acct.m;
    open('<h2>' + esc(t('f_t')) + '</h2><p>' + esc(t('f_p')) + '</p><div class="lk-ways">' +
      (hashed(r.qa) ? '<button type="button" data-k="way-qa"><b>' + esc(t('f_q')) + '</b><small>' + esc(r.qa.q) + '</small></button>' : '') +
      (canRelogin() ? '<button type="button" data-k="way-acct"><b>' + esc(t('f_a')) + '</b><small>' + esc(t('f_as', { m: m || '' })) + '</small></button>' : '') +
      '<button type="button" data-k="way-wait"><b>' + esc(t('f_w')) + '</b><small>' + esc(a > 0 ? t('asked', { t: dur(a) }) : a === 0 ? t('askopen') : t('f_ws')) + '</small></button></div>' + backBtn(), 'forgot');
  }
  function qaSheet() { var r = read(); open('<h2>' + esc(r.qa.q) + '</h2><form data-f="qa"><label><span>' + esc(t('ans')) + '</span><input name="a" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="80" required></label><p class="lk-err" role="alert"></p><button class="lk-btn">' + esc(t('ok')) + '</button></form>' + backBtn('forgot'), 'qa'); }
  function acctSheet(code) {
    open('<h2>' + esc(t('f_a')) + '</h2><form data-f="' + (code ? 'code' : 'pass') + '"><label><span>' + esc(t('mail')) + '</span><input name="m" type="email" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="160" required></label>' +
      (code ? '<label><span>' + esc(t('code')) + '</span><span class="lk-two"><input name="p" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="10"><button type="button" class="lk-btn ghost" data-k="send">' + esc(t('send')) + '</button></span></label>' : '<label><span>' + esc(t('pass')) + '</span><input name="p" type="password" autocomplete="current-password" maxlength="128" required></label>') +
      '<p class="lk-err" role="alert"></p><button class="lk-btn">' + esc(t('ok')) + '</button></form><button type="button" class="lk-link" data-k="' + (code ? 'usepass' : 'usecode') + '">' + esc(t(code ? 'usepass' : 'usecode')) + '</button>' + backBtn('forgot'), 'acct');
  }
  function waitSheet() {
    var a = askLeft(); if (a === 0) { resetDone(); return; }
    open('<h2>' + esc(t('f_w')) + '</h2><p>' + esc(a > 0 ? t('asked', { t: dur(a) }) : t('askwarn')) + '</p><button type="button" class="lk-btn' + (a > 0 ? ' ghost' : '') + '" data-k="' + (a > 0 ? 'askcancel' : 'askgo') + '">' + esc(t(a > 0 ? 'askcancel' : 'f_w')) + '</button>' + backBtn('forgot'), 'wait');
  }
  /** 重設：只拿掉鎖屏自己的設定，其他資料一個都不碰 */
  function resetDone() {
    clear(); clearInterval(tick); tick = 0;
    open('<h2>' + esc(t('off_t')) + '</h2><p>' + esc(t('off_p')) + '</p><button type="button" class="lk-btn" data-k="renew">' + esc(t('renew')) + '</button><button type="button" class="lk-btn ghost" data-k="later">' + esc(t('later')) + '</button>', 'off');
  }
  function err(s) { var e = sheet && sheet.querySelector('.lk-err'); if (e) e.textContent = s; }
  function provider() { return Promise.resolve(root.YowenID.provider()).then(function (p) { if (!p) throw new Error(t('net')); return p; }); }
  function onSubmit(e) {
    e.preventDefault(); var f = e.target, k = f.getAttribute('data-f'), b = f.querySelector('.lk-btn:not(.ghost)'), box = sheet; if (b.disabled) return; b.disabled = true; err('');
    var fail = function (s) { if (sheet !== box) return; b.disabled = false; err(s); };
    if (k === 'qa') { check('qa', f.elements.a.value).then(function (r) { if (sheet !== box) return; if (r.ok) resetDone(); else if (r.nohash) noHash(); else fail(r.wait ? t('wait', { t: dur(r.wait) }) : t('a_bad')); }, function () { fail(t('net')); }); return; }
    var mail = f.elements.m.value.trim().toLowerCase(), secret = f.elements.p.value;
    if (!secret) { fail(t('code')); return; }
    accountMatch(mail).then(function (ok) {   // 先確定是同一個帳號才送出：不會因為打了別人的帳號就把登入換掉
      if (!ok) { fail(t('mail_no')); return; }
      return provider().then(function (p) { return k === 'code' ? p.loginCode({ target: mail, code: secret }) : p.loginPassword({ target: mail, password: secret }); }).then(function (a) { if (sheet !== box) return; if (a && a.id) resetDone(); else fail(t('net')); });
    }).catch(function (x) { fail(x && x.message && !/fetch|network/i.test(x.message) ? x.message : t('net')); });
  }
  function onClick(e) {
    var b = e.target.closest && e.target.closest('[data-m],[data-k]'); if (!b) { if (e.target === sheet && /help|forgot|qa|acct|wait/.test(sheet.getAttribute('data-s'))) close(); return; }
    var m = b.getAttribute('data-m'), k = b.getAttribute('data-k');
    if (m === 'bio') { tryBio(); return; } if (m) { setMode(m); return; }
    if (k === 'help') helpSheet(); else if (k === 'forgot') forgotSheet(); else if (k === 'close') close(); else if (k === 'way-qa') qaSheet(); else if (k === 'way-acct' || k === 'usepass') acctSheet(false); else if (k === 'usecode') acctSheet(true);
    else if (k === 'way-wait') waitSheet(); else if (k === 'askgo') { patch({ ask: Date.now() }); close(); paint(); } else if (k === 'askcancel') { patch({ ask: null }); forgotSheet(); paint(); }
    else if (k === 'askopen') { if (askLeft() === 0) resetDone(); } else if (k === 'later' || k === 'enter') { if (k === 'enter') flag(true); release(); }
    else if (k === 'renew') { release(); try { root.WarmthOS.nav('LockScreen.html', {}); } catch (x) { /* 略過 */ } }
    else if (k === 'send') { var f = sheet.querySelector('form'), box = sheet, mail = f.elements.m.value.trim().toLowerCase(); b.disabled = true; err('');
      accountMatch(mail).then(function (ok) { if (!ok) throw new Error(t('mail_no')); return provider().then(function (p) { return p.requestCode({ target: mail, purpose: 'login' }); }); })
        .then(function () { if (sheet !== box) return; err(t('sent')); setTimeout(function () { b.disabled = false; }, 60000); }, function (x) { if (sheet !== box) return; b.disabled = false; err(x && x.message && !/fetch|network/i.test(x.message) ? x.message : t('net')); }); }
  }
  function onKey(e) {
    if (!locked || !el || el.hidden || above(e.target)) return;
    var inside = el.contains(e.target); if (!inside) e.stopImmediatePropagation();   // 外殼的快速鍵在鎖著時不作用
    if (e.key === 'Tab') { var L = Array.prototype.filter.call((sheet || el).querySelectorAll('button:not([disabled]),a[href],input'), function (n) { return n.offsetParent !== null; }), i = L.indexOf(doc.activeElement), edge = inside && (e.shiftKey ? i === 0 : i === L.length - 1), isl = edge && !sheet && Array.prototype.filter.call(doc.querySelectorAll('#wos-island button'), function (n) { return n.offsetParent !== null; })[0]; if (isl) { e.preventDefault(); isl.focus(); return; }   // 來電的接聽、拒絕用鍵盤也按得到
      if (!inside || i < 0 || (e.shiftKey ? i === 0 : i === L.length - 1)) { e.preventDefault(); if (L.length) L[e.shiftKey ? L.length - 1 : 0].focus(); } return; }
    if (sheet) { if (e.key === 'Escape' && /help|forgot|qa|acct|wait/.test(sheet.getAttribute('data-s'))) { e.preventDefault(); close(); } return; }
    if (mode === 'pin' && pad && pad.key && !e.isComposing) pad.key(e);
  }

  // ---------- 三種時機 ----------
  function limit() { var r = read(), a = r ? +r.away : -1; return a < 0 || !isFinite(a) ? Infinity : a * 60000; }
  function onHide() {
    if (locked || !read()) return; hidAt = Date.now(); patch({ seen: hidAt });
    if (going) return;   // 整頁重新整理：下一頁自己判斷（warmth-os.js 的 screenLock）
    // 時間一到就在背景先鎖好，回來時不會先閃一下內容
    clearTimeout(hidT); var n = limit(); if (n <= 0) { if (!onCall()) engage(); } else if (n < 864e5) hidT = setTimeout(function () { if (doc.hidden && !onCall()) engage(); }, n);
  }
  function onShow() {
    clearTimeout(hidT); going = false; if (!read()) { if (locked) release(); return; } if (locked) { paint(); return; } var at = hidAt; hidAt = 0; if (at && Date.now() - at >= limit()) engage();
  }
  function start() {
    if (!html || root !== topWin() || API.shell) return;
    root.addEventListener('keydown', onKey, true);
    // 焦點只留在鎖屏、來電與鬧鐘
    doc.addEventListener('focusin', function (e) { if (!locked || onCall() || !el || el.hidden || el.contains(e.target) || above(e.target)) return; grab(); });
    doc.addEventListener('visibilitychange', function () { if (doc.hidden) onHide(); else onShow(); });
    root.addEventListener('pagehide', function () { going = true; if (!locked && read()) { hidAt = Date.now(); patch({ seen: hidAt }); } });
    root.addEventListener('pageshow', function (e) { if (e.persisted) onShow(); });
    root.addEventListener('storage', function (e) { if (e.key === KEY && locked && !read()) release(); });   // 另一個分頁關掉了鎖屏
    new root.MutationObserver(function () { if (locked && has('wos-locked') === onCall()) cover(); }).observe(html, { attributes: true, attributeFilter: ['class'] });
    ['wos:night', 'wos:home-ready'].forEach(function (k) { doc.addEventListener(k, function () { if (!locked || !el) return; dress(el, el.querySelector('.lk-wall')); el.querySelector('time').removeAttribute('data-t'); paint(); }); });   // 主畫面好了才讀得到它真正的底
    API.shell = { engage: engage, get locked() { return locked; } };
    if (html.classList.contains('wos-locked')) { if (!engage()) html.classList.remove('wos-locked'); } else flag(true);
  }
  API.start = start;
})(window);
