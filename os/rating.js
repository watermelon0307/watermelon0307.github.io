/* 餘溫 WARMTH OS · 分級與互動閘門（單一判斷來源）
 *
 * 把「角色年齡段 / 使用者年齡段 / 內容分級 / 互動模式」做成四個彼此獨立的維度，
 * 用同一支程式判斷，前端創建與 runtime 共用，確保前後一致（開發原則 4、6）。
 *
 *   bond   —— 友情、信任、陪伴、親密羈絆：所有年齡都可以，寫得多深都行。
 *   romance—— 戀愛向的互動與生成內容（曖昧、告白、戀人相處）：角色要年滿 18。
 *
 * 這一層只決定「哪個互動模式／哪個事件可以出現」，不改角色本身的年齡、人格或關係設定。
 * 其他功能（通話、視訊、送禮、好感度累積、關係事件）都是中性的，不因 romance 被擋而關掉。
 */
(function (root) {
  'use strict';
  var ADULT = 18;

  // 自訂關係文字裡的戀愛向關鍵詞
  var ROMANCE_RE = /男友|女友|男朋友|女朋友|戀人|情人|愛人|伴侶|交往|曖昧|暗戀|喜歡的人|老公|老婆|夫妻|結婚/;

  function ageNum(a) {
    if (a == null) return null;
    var m = String(a).match(/\d{1,3}/);
    return m ? Number(m[0]) : null;
  }
  function band(a) {                     // unknown（沒填）/ minor（未成年）/ adult（成年）
    var n = ageNum(a);
    if (n === null) return 'unknown';
    return n >= ADULT ? 'adult' : 'minor';
  }
  function adult(a) { return band(a) === 'adult'; }
  function romanceText(t) { return ROMANCE_RE.test(String(t || '')); }

  // 這次設定想不想走戀愛向（看關係類型或自訂關係文字）
  function wantsRomance(opts) {
    opts = opts || {};
    return opts.track === 'romance' || !!opts.romance || romanceText(opts.relText);
  }

  // 真正成立的 track：想走戀愛且角色成年 → romance；否則一律 bond（親密的非戀愛羈絆）
  function resolveTrack(opts) {
    return wantsRomance(opts) && adult((opts || {}).age) ? 'romance' : 'bond';
  }

  // 單一來源：這個角色現在可用哪些互動模式
  function modes(opts) {
    opts = opts || {};
    var ad = adult(opts.age);
    return {
      charAge: ageNum(opts.age),
      charBand: band(opts.age),
      bond: true,            // 羈絆向：所有年齡
      romance: ad,           // 戀愛向：角色年滿 18
      affection: true,       // 好感度／親密度累積：所有年齡（bond 或 romance 都有）
      calls: true,           // 通話
      video: true,           // 視訊
      gifts: true,           // 送禮
      track: resolveTrack(opts)
    };
  }

  // 建立時擋關：想走戀愛但角色未成年 → 擋。回傳 ''（放行）/ 'need_age' / 'minor'
  function blockReason(opts) {
    if (!wantsRomance(opts)) return '';
    var n = ageNum((opts || {}).age);
    if (n === null) return 'need_age';
    if (n < ADULT) return 'minor';
    return '';
  }

  // 蓋進角色 payload 的分級戳記，讓判斷跟著角色走到 runtime
  function stamp(opts) {
    var m = modes(opts);
    return { v: 1, charBand: m.charBand, track: m.track, romance: m.romance };
  }

  // 關係事件能不能出現：ev.mode === 'romance' 要角色成年；其餘（bond）所有年齡
  function eventAllowed(ev, opts) {
    return ((ev && ev.mode) || 'bond') === 'romance' ? modes(opts).romance : true;
  }

  var API = {
    ADULT: ADULT, ageNum: ageNum, band: band, adult: adult,
    romanceText: romanceText, wantsRomance: wantsRomance, resolveTrack: resolveTrack,
    modes: modes, blockReason: blockReason, stamp: stamp, eventAllowed: eventAllowed
  };
  root.WarmthRating = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
