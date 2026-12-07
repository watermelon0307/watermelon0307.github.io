/* 世界頻道（os/World.html）裡的角色小號：資料在 os/char-alts.js（window.YWCharAlts 的 world 清單）
 * - 小號的發言由 char-alts.js 的 bgTick() 產生（外殼背景定期跑；打開世界頻道時也會試一次），每個小號每天最多兩句
 * - 這裡把它們變成頻道訊息給 os/world-ch.js 用：feed() 給訊息、actor() 給名字頭像（名牌標「角色發言」）、open() 點名字帶去小號資料頁
 * - 只存在這台裝置（不送到 /api/social），只有你看得到 */
(function () {
  'use strict';
  var A = window.YWCharAlts;
  if (!A || window.YWAltWorld) return;
  function actor(id) {
    var a = A.byKey(id); if (!a) return null;
    var c = A.known(a) ? A.charOf(a.cid) : null;
    return { id: id, name: a.nick, avatar: (a.av && a.av.img) || null, title: '角色發言', tag: c ? '「' + c.name + '」的小號' : '', alt: true };
  }
  function feed() {
    return A.worldList().filter(function (x) { var a = A.get(x.alt); return a && (a.where || {}).world !== false; }).map(function (x) {
      return { id: x.id, kind: 'say', actor: A.key(x.alt), text: x.text, at: x.at, alt: true };
    });
  }
  function open(id) {
    var a = A.byKey(id); if (!a) return;
    try { sessionStorage.setItem('warmth.alts.open', JSON.stringify({ alt: a.id, t: Date.now() })); } catch (e) { /* 略過 */ }
    if (window.WOS && window.WOS.go) window.WOS.go('Alts.html');
  }
  window.YWAltWorld = { feed: feed, actor: actor, open: open };
  // 打開世界頻道時：讀角色名字、試著讓到時間的小號說一句（一樣受每天的上限管）
  function kick() {
    A.loadChars().catch(function () { return null; }).then(function () { return A.bgTick(); }).then(function (r) {
      if (r && r.k === 'world') document.dispatchEvent(new CustomEvent('yw:altworld'));
    });
  }
  setTimeout(kick, 4000);
  document.addEventListener('wos:shown', function () { setTimeout(kick, 1500); });
})();
