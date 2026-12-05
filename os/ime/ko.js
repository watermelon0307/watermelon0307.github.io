/* WARMTH 鍵盤 · 韓文（두벌식）組字引擎
   全部用算的，不需要字典：初聲 19、中聲 21、終聲 27（加上「沒有」共 28），音節＝0xAC00 + (初×21 + 中)×28 + 終。
   ・複合母音（ㅗ+ㅏ=ㅘ…）、複合終聲（ㄱ+ㅅ=ㄳ…）
   ・終聲後面接母音時重新拆：갑 + ㅅ → 값，再 + ㅣ → 갑시（複合終聲只把後半帶走；單一終聲整個帶走）
   ・倒退鍵一次拿掉一個字母（jamo）
   純狀態機：feed(key) → { preedit, commit, handled }；preedit 是「正在組的那個音節」，由鍵盤直接顯示在輸入框裡（inline）。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WarmthIMEKo = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  var JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
  var JONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
  var VV = { 'ㅗㅏ': 'ㅘ', 'ㅗㅐ': 'ㅙ', 'ㅗㅣ': 'ㅚ', 'ㅜㅓ': 'ㅝ', 'ㅜㅔ': 'ㅞ', 'ㅜㅣ': 'ㅟ', 'ㅡㅣ': 'ㅢ' };
  var CC = { 'ㄱㅅ': 'ㄳ', 'ㄴㅈ': 'ㄵ', 'ㄴㅎ': 'ㄶ', 'ㄹㄱ': 'ㄺ', 'ㄹㅁ': 'ㄻ', 'ㄹㅂ': 'ㄼ', 'ㄹㅅ': 'ㄽ', 'ㄹㅌ': 'ㄾ', 'ㄹㅍ': 'ㄿ', 'ㄹㅎ': 'ㅀ', 'ㅂㅅ': 'ㅄ' };
  var isC = function (k) { return k.length === 1 && k >= 'ㄱ' && k <= 'ㅎ' && CHO.indexOf(k) >= 0; };
  var isV = function (k) { return k.length === 1 && k >= 'ㅏ' && k <= 'ㅣ'; };
  /* 두벌식 鍵位：英文鍵 → 字母（Shift＝大寫）。螢幕鍵盤直接送字母；這張表給實體鍵盤與測試用。 */
  var DUBEOL = { q: 'ㅂ', w: 'ㅈ', e: 'ㄷ', r: 'ㄱ', t: 'ㅅ', y: 'ㅛ', u: 'ㅕ', i: 'ㅑ', o: 'ㅐ', p: 'ㅔ', a: 'ㅁ', s: 'ㄴ', d: 'ㅇ', f: 'ㄹ', g: 'ㅎ', h: 'ㅗ', j: 'ㅓ', k: 'ㅏ', l: 'ㅣ', z: 'ㅋ', x: 'ㅌ', c: 'ㅊ', v: 'ㅍ', b: 'ㅠ', n: 'ㅜ', m: 'ㅡ',
    Q: 'ㅃ', W: 'ㅉ', E: 'ㄸ', R: 'ㄲ', T: 'ㅆ', O: 'ㅒ', P: 'ㅖ' };
  var ROWS = ['ㅂㅈㄷㄱㅅㅛㅕㅑㅐㅔ', 'ㅁㄴㅇㄹㅎㅗㅓㅏㅣ', 'ㅋㅌㅊㅍㅠㅜㅡ'], SHIFT = { 'ㅂ': 'ㅃ', 'ㅈ': 'ㅉ', 'ㄷ': 'ㄸ', 'ㄱ': 'ㄲ', 'ㅅ': 'ㅆ', 'ㅐ': 'ㅒ', 'ㅔ': 'ㅖ' };

  function compose(cho, jung, jong) {   // 字母 → 一個字（不成音節時回傳相容字母）
    var v = jung.length === 2 ? VV[jung[0] + jung[1]] : jung[0] || '', f = jong.length === 2 ? CC[jong[0] + jong[1]] : jong[0] || '';
    if (cho && v) return String.fromCharCode(0xAC00 + (CHO.indexOf(cho) * 21 + JUNG.indexOf(v)) * 28 + JONG.indexOf(f));
    return cho || v;
  }
  function Hangul() { this.cho = ''; this.jung = []; this.jong = []; }
  Hangul.prototype.name = 'ko';
  Hangul.prototype.inline = true;
  Hangul.prototype.preedit = function () { return compose(this.cho, this.jung, this.jong); };
  Hangul.prototype.reset = function () { this.cho = ''; this.jung = []; this.jong = []; return this.res('', true); };
  Hangul.prototype.res = function (commit, handled) { return { preedit: this.preedit(), candidates: [], commit: commit || '', handled: handled !== false, composing: !!(this.cho || this.jung.length) }; };
  Hangul.prototype.flush = function () { var t = this.preedit(); this.cho = ''; this.jung = []; this.jong = []; return t; };
  Hangul.prototype.feed = function (key) {
    var out = '', t;
    if (key === 'BS') {
      if (this.jong.length) this.jong.pop();
      else if (this.jung.length) this.jung.pop();
      else if (this.cho) this.cho = '';
      else return this.res('', false);
      return this.res('', true);
    }
    if (isC(key)) {
      if (this.cho && this.jung.length) {
        if (!this.jong.length && JONG.indexOf(key) > 0) this.jong = [key];
        else if (this.jong.length === 1 && CC[this.jong[0] + key]) this.jong.push(key);
        else { out = this.flush(); this.cho = key; }
      } else { out = this.flush(); this.cho = key; }
      return this.res(out, true);
    }
    if (isV(key)) {
      if (this.jong.length) {   // 終聲的最後一個字母變成下一個音節的初聲
        var carry = this.jong.pop(); out = compose(this.cho, this.jung, this.jong);
        this.cho = carry; this.jung = [key]; this.jong = [];
      } else if (this.jung.length === 1 && VV[this.jung[0] + key]) this.jung.push(key);
      else if (this.jung.length) { out = this.flush(); this.jung = [key]; }
      else this.jung = [key];
      return this.res(out, true);
    }
    t = this.flush();
    if (key === 'SPACE' || key === 'ENTER' || key === 'ESC') return this.res(t, false);   // 先把組到一半的字送出，空白／換行交給鍵盤照平常做
    return this.res(t + key, true);
  };
  Hangul.prototype.pick = function () { return this.res('', true); };
  return { Hangul: Hangul, compose: compose, DUBEOL: DUBEOL, ROWS: ROWS, SHIFT: SHIFT, CHO: CHO, JUNG: JUNG, JONG: JONG, create: function () { return new Hangul(); } };
});
