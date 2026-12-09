/* 專業模式（工作室 PRO）只給星語以上的會員：沒開通就蓋一層玻璃，帶去看會員方案。
   - 官方後端沒設定、或查不到會員等級時不擋（不會因為網路問題把人鎖在外面）。
   - 等級來自 YWOfficial.quota()：星語（premium）、星環、無垠可以用。 */
(function () {
  'use strict';
  var RANK = { free: 0, lite: 1, plus: 2, twilight: 3, premium: 4, pro: 5, infinity: 6 };
  var OF = null; try { OF = window.top.YWOfficial; } catch (e) { OF = null; }
  if (!OF || !OF.base || !OF.quota) return;
  function lock(q) {
    var W = window.WOS, el = document.createElement('div');
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '專業模式需要星語會員');
    el.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:24px;background:rgba(6,8,16,.55);-webkit-backdrop-filter:blur(22px) saturate(1.4);backdrop-filter:blur(22px) saturate(1.4);font:400 14px/1.7 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC",sans-serif;color:#EEF2FA';
    el.innerHTML = '<div style="width:min(340px,100%);padding:26px 22px 20px;border-radius:30px;text-align:center;background:linear-gradient(160deg,rgba(255,255,255,.2),rgba(255,255,255,.06));box-shadow:inset 0 0 0 1px rgba(255,255,255,.28),inset 0 1px 0 rgba(255,255,255,.4),0 30px 70px rgba(0,0,0,.45)">' +
      '<div style="width:58px;height:58px;margin:0 auto 12px;border-radius:20px;display:grid;place-items:center;background:linear-gradient(135deg,#FF9FCF,#8F7BFF);box-shadow:0 12px 26px -8px rgba(143,123,255,.8)"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg></div>' +
      '<b style="display:block;font:700 18px \'Noto Serif TC\',serif;letter-spacing:.08em">專業模式 · 星語會員專屬</b>' +
      '<p style="margin:8px 0 0;font-size:13px;color:rgba(238,242,250,.78)">自己從頭設計主題、字體、組件與 Icon 的專業工作室，從星語會員開始開放。' + (q && q.name ? '<br>你現在是「' + q.name + '」。' : '') + '</p>' +
      '<button type="button" data-a="shop" style="width:100%;height:46px;margin-top:18px;border:0;border-radius:23px;font:700 15px inherit;font-family:inherit;color:#fff;background:linear-gradient(120deg,#8F7BFF,#5B8CFF);box-shadow:0 10px 24px -10px rgba(91,140,255,.9);cursor:pointer">看會員方案</button>' +
      '<button type="button" data-a="back" style="width:100%;height:42px;margin-top:8px;border:0;border-radius:21px;font:inherit;font-size:14px;color:rgba(238,242,250,.85);background:rgba(255,255,255,.1);cursor:pointer">先返回</button></div>';
    el.addEventListener('click', function (e) { var b = e.target.closest('[data-a]'); if (!b) return; if (b.getAttribute('data-a') === 'shop') W.go('Store.html'); else W.back(); });
    document.body.appendChild(el);
  }
  function check() {
    OF.quota().then(function (q) { if (q && (RANK[q.tier] || 0) < RANK.premium) lock(q); }, function () { /* 查不到就不擋 */ });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(check, 200); }); else setTimeout(check, 200);
})();
