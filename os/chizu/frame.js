// 芝芝（/chizu/）在《餘溫》桌面上的殼：os/Chizu.html、os/ChizuCalendar.html、os/ChizuHealth.html 共用。
// 芝芝是獨立的 App，有自己的網址、資料庫和離線檔案；這裡只負責把它放進一個視窗，並接好返回、換頁和開啟時的等待。
(function () {
  'use strict';
  var box = document.getElementById('cz'), page = box.getAttribute('data-page'), title = box.getAttribute('data-title');
  var base = new URL('../chizu/' + page, location.href), frame = null, ready = false, timer = 0, slow = 0, settle = null;
  var opened = new Promise(function (ok) { settle = ok; });
  // 芝芝存過的外觀：先把底色鋪成一樣，開啟時才不會閃一下別的顏色
  function look() {
    var v = {}; try { v = JSON.parse(localStorage.getItem('chizu.settings') || '{}') || {}; } catch (e) { v = {}; }
    var m = v['theme.mode'] || 'auto', dark = m === 'dark' || (m !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-dark', dark ? '1' : '0');
  }
  function inner() { try { return ready && frame ? frame.contentWindow : null; } catch (e) { return null; } }
  function leave() { try { if (parent !== window && parent.WarmthOS) return parent.WarmthOS.back(); } catch (e) { /* 不在餘溫裡 */ } location.href = '../index.html'; }
  // 開得比較久才放一顆「主畫面」，芝芝一開好就拿掉：外殼自己補的那顆要等一下才會收，會蓋到芝芝的標題
  function exit(on) {
    var x = document.getElementById('cz-exit'); if (x) x.remove(); if (!on) return;
    x = document.createElement('button'); x.id = 'cz-exit'; x.type = 'button'; x.textContent = '‹ 主畫面'; x.onclick = leave; document.body.append(x);
  }
  function fail() {
    clearTimeout(timer); clearTimeout(slow); if (ready) return;
    if (frame) { frame.remove(); frame = null; }
    box.innerHTML = ''; var p = document.createElement('div'); p.className = 'cz-off'; p.setAttribute('role', 'alert');
    var h = document.createElement('b'), t = document.createElement('p'), b = document.createElement('button');
    h.textContent = title + '現在打不開'; t.textContent = navigator.onLine === false ? '這台裝置還沒有存好離線要用的檔案。連上網路打開一次，之後沒有網路也能用。' : '檔案沒有完整載入，可能是網路不穩。你的資料都還在這台裝置裡。';
    b.type = 'button'; b.textContent = '再試一次'; b.onclick = open; p.append(h, t, b); box.append(p); exit(true); settle();
  }
  function open() {
    clearTimeout(timer); clearTimeout(slow); exit(false); box.innerHTML = ''; ready = false;
    var f = frame = document.createElement('iframe'); f.title = title; f.setAttribute('allow', 'autoplay; camera; microphone; display-capture; speaker-selection; clipboard-read; clipboard-write; fullscreen; picture-in-picture; web-share');
    var u = new URL(base.href); if (/^#\//.test(location.hash)) u.hash = location.hash; f.src = u.href; box.append(f);
    f.addEventListener('load', function () { check(f, 0); });
    timer = setTimeout(fail, 25000); slow = setTimeout(function () { if (!ready) exit(true); }, 2500);
  }
  // load 之後還要等芝芝自己說好（data-ready）；伺服器回的錯誤頁不會有這個記號
  function check(f, n) {
    if (f !== frame || ready) return;
    var d = null; try { d = f.contentDocument; } catch (e) { d = null; }
    if (d && d.documentElement && d.documentElement.hasAttribute('data-ready')) { clearTimeout(timer); clearTimeout(slow); exit(false); ready = true; settle(); if (document.activeElement === document.body) f.focus(); return; }
    if (!d || !d.getElementById('app')) return fail();
    if (n < 200) setTimeout(function () { check(f, n + 1); }, 100); else fail();
  }
  look(); open();
  var W = window.WOS = window.WOS || {};
  // 返回先交給芝芝：關掉最上面那層或退一頁；退到底了才讓外殼收起視窗。畫面上的返回由芝芝和這裡自己畫，外殼不用再補一顆
  W.handleBack = function () { try { var w = inner(); return !!(w && w.WOS && w.WOS.handleBack && w.WOS.handleBack()); } catch (e) { return false; } };
  W.hasBack = function () { return true; };
  if (W.hold) W.hold(opened);
  // 外殼換頁（例如從通知點進某個日程）只會改這裡的 #
  window.addEventListener('hashchange', function () { try { var w = inner(); if (w && w.WOS && w.WOS.openHash) w.WOS.openHash(location.hash); } catch (e) { /* 還沒開好：open() 會帶著 # */ } });
  window.addEventListener('storage', function (e) { if (e.key === 'chizu.settings') look(); });
  window.addEventListener('online', function () { if (!frame) open(); });
})();
