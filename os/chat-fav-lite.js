/* WARMTH OS 聊天：沒有連上後端時的長按選單（收藏、複製）
   - 連上後端時用的是 chat-menu.js（表情回應、重說、版本……），那份需要伺服器；這份只在離線／示範模式載入。
   - 手機長按約 520ms（手指移動超過 10px 或捲動就取消）、電腦按右鍵都會打開。
   - 收藏寫進 favorites.js 的 store（localStorage「warmth.favorites.v1」），收藏夾和時鐘事件都讀得到。 */
(function () {
  'use strict';
  if (window.__ywFavLite) return; window.__ywFavLite = true;
  function T(k, zh) { try { return window.WarmthI18n && window.WarmthI18n.t ? window.WarmthI18n.t(k, zh) : zh; } catch (e) { return zh; } }

  function textOf(b) {
    var o = b.querySelector('.xs-orig');
    if (o) return o.textContent.trim();
    var c = b.cloneNode(true);
    c.querySelectorAll('.cr-im,.cr-tail,[aria-hidden="true"]').forEach(function (x) { x.remove(); });
    return c.textContent.replace(/\s+\n/g, '\n').trim();
  }
  function charName(b) {
    var row = b.closest('.cr-their'), n = row && row.querySelector('.cr-name');
    if (n && n.textContent.trim()) return n.textContent.trim();
    var card = document.querySelector('[aria-label^="查看 "][aria-label$=" 的資料卡"]');
    if (card) return card.getAttribute('aria-label').replace(/^查看 | 的資料卡$/g, '');
    var any = document.querySelector('.cr-their .cr-name');
    return any ? any.textContent.trim() : '';
  }

  const toast=window.WOS.toast;
  (window.WOS?.contextMenus?.() || import('./context-menu.js')).then(({registerMenu})=>{
    registerMenu('.xp-bub',b=>{
      const txt=textOf(b), name=charName(b), mine=!!b.closest('.cr-mine');
      if (!txt) return [];
      return [
        {label:T('chat.menu.fav','收藏'),icon:'♡',run:()=>{
          const F=window.WarmthFavorites;
          const ok=F?.add({text:txt,from:mine?'me':'char',charId:name,charName:name,at:Date.now()});
          toast(ok ? T('chat.menu.faved','已收藏，在「收藏夾」可以看到') :
            F ? F.lastError || T('chat.menu.faved.dup','這則已經收藏過了') : T('chat.menu.fav.wait','收藏夾還沒載入'));
        }},
        {label:T('chat.menu.copy','複製'),icon:'▣',run:async()=>{
          try { await navigator.clipboard.writeText(txt); }
          catch (_) { if (!fallbackCopy(txt)) return toast('複製失敗'); }
          toast(T('chat.menu.copied','已複製'));
        }}
      ];
    });
  }).catch(()=>toast('選單載入失敗，請重新整理'));
  function fallbackCopy(t) {
    var a = document.createElement('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select();
    try { return document.execCommand('copy'); } catch (_) { return false; } finally { a.remove(); }
  }

  // 收藏已存在的同一則：favorites.js 用 text+charId+at 判斷重複，這裡 at 是收藏當下；再擋一次同文字同角色
  if (window.WarmthFavorites && !window.WarmthFavorites.__liteDup) {
    var F0 = window.WarmthFavorites, add0 = F0.add;
    F0.add = function (rec) {
      F0.lastError = "";
      if (rec && !rec.messageId && F0.list({ charId: rec.charId }).some(function (x) { return x.text === String(rec.text || '') && x.from === (rec.from === 'me' ? 'me' : 'char'); })) return null;
      return add0(rec);
    };
    F0.__liteDup = true;
  }

  var st = document.createElement('style'); st.textContent = '.xp-bub{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}'; document.head.appendChild(st);
})();
