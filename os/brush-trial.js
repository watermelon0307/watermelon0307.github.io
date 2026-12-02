/* 筆刷試用與擁有狀態（畫室、商城共用）
 *
 * 試用 24 小時，誰要看廣告：
 *   member  會員（晨曦以上，「去除廣告」）：不用看廣告，直接試用
 *   ad      已確認成年：看一支自願的獎勵廣告
 *   free    還沒確認成年：不放廣告，改成每天一次免廣告試用（企劃書的未成年替代方案）
 *   none    還沒確認成年，今天的免廣告試用用完了
 * 廣告沒有填到（沒有廣告可看）時，一天送一次試用，不讓人卡住。
 * 試用到期只會鎖回筆刷，已經畫好的作品不受影響；不會自動扣款。
 *
 * 本機：warmth.store.trials（{ sku: 到期時間 }）、warmth.paint.freeday（今天用過免費試用）、warmth.store.owned（已擁有的快取）
 */
(function () {
  'use strict';
  if (window.WarmthTrial) return;
  var TOP = window; try { if (window.top && window.top.document) TOP = window.top; } catch (e) { TOP = window; }
  var W = window.WOS;
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 略過 */ } }
  function trials() { try { return JSON.parse(lsGet('warmth.store.trials', '{}')) || {}; } catch (e) { return {}; } }
  function until(sku) { var t = trials()[sku]; return t && t > Date.now() ? t : 0; }
  function setTrial(sku) { var tr = trials(), t = Date.now() + 24 * 3600000; tr[sku] = t; lsSet('warmth.store.trials', JSON.stringify(tr)); return t; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function freeLeft() { return lsGet('warmth.paint.freeday', '') !== today(); }
  function useFree() { lsSet('warmth.paint.freeday', today()); }
  function official() { try { return TOP.YWOfficial || null; } catch (e) { return null; } }

  // 會員有「去除廣告」嗎
  function member() {
    var O = official();
    if (!O || !O.signedIn || !O.quota) return Promise.resolve(false);
    return O.quota(false).then(function (q) { return !!(q && q.limits && q.limits.noAds); }, function () { return false; });
  }
  // 已經確認成年了嗎（帳號資料裡的「已成年」）
  function adult() {
    if (!W || !W.api) return Promise.resolve(false);
    return W.api('/api/wallet/paid').then(function (r) { return !!(r && r.adult); }, function () { return false; });
  }
  function how() {
    return Promise.all([member(), adult()]).then(function (r) { return r[0] ? 'member' : r[1] ? 'ad' : (freeLeft() ? 'free' : 'none'); });
  }
  // 已擁有的素材：後端（會員額度那一份帶著）；離線時用上次的快取
  function owned() {
    var cache = {}; try { cache = JSON.parse(lsGet('warmth.store.owned', '{}')) || {}; } catch (e) { cache = {}; }
    var O = official();
    if (!O || !O.signedIn || !O.quota) return Promise.resolve(cache);
    return O.quota(false).then(function (q) {
      var m = {}; (q && q.items || []).forEach(function (k) { m[k] = 1; });
      lsSet('warmth.store.owned', JSON.stringify(m)); return m;
    }, function () { return cache; });
  }
  function start(sku, name) {
    return how().then(function (h) {
      if (h === 'member') return { ok: true, until: setTrial(sku), how: h };
      if (h === 'free') { useFree(); return { ok: true, until: setTrial(sku), how: h }; }
      if (h === 'none') return { ok: false, how: h, msg: '今天的免費試用用完了，明天再來，或把它買下來' };
      var A = null; try { A = TOP.YWAds || null; } catch (e) { A = null; }
      if (!A) return { ok: false, how: h, msg: '廣告還沒準備好，等一下再試' };
      return A.reward({ name: 'brush_trial', reward: (name || '筆刷') + '試用 24 小時' }).then(function (r) {
        if (r.status === 'viewed') return { ok: true, until: setTrial(sku), how: 'ad' };
        if (r.status === 'dismissed') return { ok: false, how: 'ad', msg: '要看完廣告才能試用喔' };
        if (freeLeft()) { useFree(); return { ok: true, until: setTrial(sku), how: 'nofill', msg: '現在沒有廣告可以看，先送你這次試用' }; }
        return { ok: false, how: 'ad', msg: '現在沒有廣告可以看，等一下再試' };
      });
    });
  }
  window.WarmthTrial = { trials: trials, until: until, start: start, how: how, owned: owned, freeLeft: freeLeft };
})();
