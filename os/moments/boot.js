/* 朋友圈接上真人好友的入口（os/Moments.dc.html，在 lib/dc-runtime.js 之前載入）。
   1. window.WMomentsExtra：模板裡一行 <x-import> 畫出真人動態的內容。模組還沒到之前先留白，到了就補上。
   2. 頁面準備好之後裝上 moments/feed.mjs。裝不起來時，原本的朋友圈（AI 角色）照常能用。 */
(function () {
  var W = window.WOS, React = window.React;
  window.WMomentsExtra = function (props) {
    var ref = React.useRef(null);
    React.useLayoutEffect(function () { if (window.WMoments && ref.current) window.WMoments.draw(ref.current, props.post, props.big); });
    React.useEffect(function () { var el = ref.current; return function () { if (window.WMoments && el) window.WMoments.drop(el); }; }, []);
    return React.createElement('div', { ref: ref, className: 'wmx' });
  };
  if (!W || !W.live || !W.adapt) return;
  var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'social/kit.css'; document.head.appendChild(css);
  function link() {
    if (window.WarmthLink) return Promise.resolve();
    return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = 'link-api.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  }
  W.adapt('Moments', function (inst) {
    if (!inst || inst.__real || typeof inst.gPosts !== 'function') return; inst.__real = true;
    // 別的頁面（相簿、遊戲、相機）一打開就叫發布：等真人那一半裝好再開，才不會先跳出舊的發布器
    var raw = inst.openComp.bind(inst), settle, wait = new Promise(function (r) { settle = r; });
    var signed = false; try { signed = !!localStorage.getItem('yowen_supabase_auth_v1'); } catch (e) { /* 讀不到就當沒登入 */ }
    // 沒登入：沒有真人那一半，照舊立刻打開。連點兩下只算最後一次；等的時候已經點開草稿就不再開
    var last; if (signed) inst.openComp = function (p) { var me = last = {}, had = inst.state.comp; wait.then(function () { if (me === last && (had || !inst.state.comp)) inst.openComp(p); }); };
    var done = function () { if (settle) { if (!inst.__moments) inst.openComp = raw; settle(); settle = null; } };
    setTimeout(done, 4000);
    link().then(function () { return import(new URL('moments/feed.mjs', document.baseURI).href); }).then(function (m) { return m.install(inst, W, raw); }).catch(function (e) { console.warn('[moments] 真人動態沒有載入', e); }).then(done);
  });
})();
