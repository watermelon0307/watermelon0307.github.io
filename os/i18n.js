/* 餘溫 WARMTH OS · 多語系框架 i18n
 *
 * 支援 簡體中文 / 繁體中文 / 日本語 / 한국어 / English 五種語言切換。
 * 用法：
 *   WarmthI18n.t('settings.logout')            → 依目前語言取字串
 *   WarmthI18n.setLang('ja')                    → 切語言，存起來並廣播 'warmth:lang'
 *   WarmthI18n.lang()                           → 目前語言代碼
 *   WarmthI18n.langs()                          → [{code,label}] 清單（給切換器用）
 *   document.addEventListener('warmth:lang', fn)→ 語言變了就重繪
 *
 * 設計：key 查表、找不到就退回 zh-Hant（餘溫原生字），再退回 key 本身或給的 fallback。
 * 這是框架 + 核心字串；整個 app 的字串逐步接進 t() 才會跟著切換，接到哪就翻到哪。
 */
(function (root) {
  'use strict';
  var KEY = 'warmth.lang';
  var LANGS = [
    { code: 'zh-Hans', label: '简体中文' },
    { code: 'zh-Hant', label: '繁體中文' },
    { code: 'ja', label: '日本語' },
    { code: 'ko', label: '한국어' },
    { code: 'en', label: 'English' }
  ];
  var CODES = LANGS.map(function (l) { return l.code; });

  // 核心字串表：key → { 各語言 }。zh-Hant 是基準。
  var DICT = {
    'lang.name':          { 'zh-Hant': '語言', 'zh-Hans': '语言', ja: '言語', ko: '언어', en: 'Language' },
    'lang.sub':           { 'zh-Hant': '介面語言（接進多語的畫面會跟著切換）', 'zh-Hans': '界面语言（接入多语的画面会跟着切换）', ja: '表示言語（対応画面のみ切り替わります）', ko: '표시 언어 (지원 화면만 전환됩니다)', en: 'Interface language (localized screens follow)' },
    'account':            { 'zh-Hant': '帳號', 'zh-Hans': '账号', ja: 'アカウント', ko: '계정', en: 'Account' },
    'settings.logout':    { 'zh-Hant': '退出登入', 'zh-Hans': '退出登录', ja: 'ログアウト', ko: '로그아웃', en: 'Log out' },
    'settings.logout.sub':{ 'zh-Hant': '登出這個帳號，回到登入畫面', 'zh-Hans': '登出这个账号，回到登录画面', ja: 'このアカウントからログアウトします', ko: '이 계정에서 로그아웃합니다', en: 'Sign out and return to login' },
    'logout.confirm':     { 'zh-Hant': '要退出登入嗎？\n下次要再用這個帳號登入，才看得到你的角色和聊天。', 'zh-Hans': '要退出登录吗？\n下次要再用这个账号登录，才看得到你的角色和聊天。', ja: 'ログアウトしますか？\n次回またこのアカウントでログインするとキャラクターとチャットが表示されます。', ko: '로그아웃하시겠어요?\n다음에 이 계정으로 다시 로그인하면 캐릭터와 대화를 볼 수 있어요.', en: 'Log out?\nYou’ll need to sign in again to see your characters and chats.' },
    'common.cancel':      { 'zh-Hant': '取消', 'zh-Hans': '取消', ja: 'キャンセル', ko: '취소', en: 'Cancel' },
    'common.confirm':     { 'zh-Hant': '確定', 'zh-Hans': '确定', ja: '確定', ko: '확인', en: 'OK' },
    'common.save':        { 'zh-Hant': '儲存', 'zh-Hans': '保存', ja: '保存', ko: '저장', en: 'Save' },
    'common.done':        { 'zh-Hant': '完成', 'zh-Hans': '完成', ja: '完了', ko: '완료', en: 'Done' },
    'common.back':        { 'zh-Hant': '返回', 'zh-Hans': '返回', ja: '戻る', ko: '뒤로', en: 'Back' },
    'nav.home':           { 'zh-Hant': '首頁', 'zh-Hans': '首页', ja: 'ホーム', ko: '홈', en: 'Home' },
    'nav.chat':           { 'zh-Hant': '聊天', 'zh-Hans': '聊天', ja: 'チャット', ko: '채팅', en: 'Chat' },
    'nav.settings':       { 'zh-Hant': '設定', 'zh-Hans': '设置', ja: '設定', ko: '설정', en: 'Settings' },
    'nav.me':             { 'zh-Hant': '我的', 'zh-Hans': '我的', ja: 'マイ', ko: '나', en: 'Me' }
  };

  function normalize(c) {
    c = String(c || '').trim();
    if (CODES.indexOf(c) >= 0) return c;
    var lc = c.toLowerCase();
    if (/^zh[-_]?(hans|cn|sg)/.test(lc) || lc === 'zh') return 'zh-Hans';
    if (/^zh[-_]?(hant|tw|hk|mo)/.test(lc)) return 'zh-Hant';
    if (/^ja/.test(lc)) return 'ja';
    if (/^ko/.test(lc)) return 'ko';
    if (/^en/.test(lc)) return 'en';
    return '';
  }
  function stored() {
    try { return normalize(localStorage.getItem(KEY)); } catch (e) { return ''; }
  }
  function detect() {
    try {
      var list = navigator.languages || [navigator.language || ''];
      for (var i = 0; i < list.length; i++) { var n = normalize(list[i]); if (n) return n; }
    } catch (e) { /* 略過 */ }
    return 'zh-Hant';
  }
  var current = stored() || detect();

  function lang() { return current; }
  function langs() { return LANGS.slice(); }
  function labelOf(code) { var n = normalize(code); for (var i = 0; i < LANGS.length; i++) if (LANGS[i].code === n) return LANGS[i].label; return n; }

  function t(key, fallback) {
    var row = DICT[key];
    if (!row) return fallback != null ? fallback : key;
    return row[current] != null ? row[current] : (row['zh-Hant'] != null ? row['zh-Hant'] : (fallback != null ? fallback : key));
  }

  function setLang(code) {
    var n = normalize(code);
    if (!n || n === current) return current;
    current = n;
    try { localStorage.setItem(KEY, n); } catch (e) { /* 存不了就只這次有效 */ }
    try { document.dispatchEvent(new CustomEvent('warmth:lang', { detail: { lang: n } })); } catch (e) { /* 略過 */ }
    return current;
  }

  // 讓其他分頁（iframe）切語言時這頁也跟著更新
  try {
    window.addEventListener('storage', function (e) {
      if (e.key === KEY) { var n = normalize(e.newValue); if (n && n !== current) { current = n; try { document.dispatchEvent(new CustomEvent('warmth:lang', { detail: { lang: n } })); } catch (er) {} } }
    });
  } catch (e) { /* 略過 */ }

  // 允許別處補字串表（之後逐步擴）：WarmthI18n.extend({ 'key': { 'en': '...', ... } })
  function extend(more) {
    if (!more || typeof more !== 'object') return;
    Object.keys(more).forEach(function (k) { DICT[k] = Object.assign({}, DICT[k] || {}, more[k]); });
  }

  var API = { t: t, lang: lang, setLang: setLang, langs: langs, labelOf: labelOf, normalize: normalize, extend: extend, KEY: KEY };
  root.WarmthI18n = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
