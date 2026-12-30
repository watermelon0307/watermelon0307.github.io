/* 餘溫同時只在一個分頁執行（主程式用瀏覽器的鎖 "yuwen-html-app"，兩個分頁一起寫同一份資料會互相蓋掉）
 *
 * 以前拿不到鎖時，主程式只在被藏起來的舊畫面寫一句「已經在另一個分頁開著」，外殼的「載入中」一直蓋著，
 * 看起來就是卡住、按重新整理也沒用。這支負責：
 *   1. 拿不到鎖（busy）：在最上層說清楚，給「在這裡使用」；另一個分頁一關掉，這裡自動接著打開
 *   2. 拿到鎖的分頁（held）：收到「在這裡使用」的請求時，先把資料存好、停止寫入、放掉鎖，再說明已經換到別的分頁
 *   3. iPhone Safari 換頁時會把整頁暫存起來（連鎖一起留著，同一個分頁登入回來會卡住自己）：
 *      暫存前先存檔、停止寫入、放掉鎖；被叫回來時重新載入
 * 主程式（index.html）呼叫：ywLock.held(release, flushAll, stopWrites)、ywLock.busy()
 *   4. 拿不到鎖時先問一聲（ping）：開著的分頁會馬上回答（pong）。
 *      沒人回答＝握著鎖的是 iPhone 凍結在記憶體裡的上一頁、或已經不會動的殘留頁面 → 直接把鎖收回（steal）並打開，
 *      使用者不用看任何說明（以前這種情況會一直顯示「已經在另一個分頁開著」，但其實沒有別的分頁）。
 *      有人回答但那個分頁在背景（使用者沒在看）→ 自動請它讓出來，換到眼前這頁。
 *   5. 鎖被收回的分頁（ywLock.lost）：馬上停止寫入，舊的這份不會蓋掉新的資料。
 *   6. 收回鎖之後直接在這一頁繼續開機（ywLock.check），不重新整理：
 *      以前收回後重新整理，iPhone 上殘留的頁面可能趁空檔又拿回鎖，結果一直重新整理、一直「載入中」。
 */
(function () {
  'use strict';
  // A network retry may be replacing the minimal entry fallback.
  if (window.ywLock && window.ywLock.real) return;
  var NAME = 'yuwen-html-app', TAKE = 'yw.lock.take', MOVED = 'yw.lock.moved';
  var ch = null, release = null, yielded = false, waiting = false, giveUpFn = null;
  var PING_MS = 1200;
  try { ch = new BroadcastChannel(NAME); } catch (e) { ch = null; }

  function css() {
    if (document.getElementById('ywlock-css')) return;
    var s = document.createElement('style');
    s.id = 'ywlock-css';
    s.textContent =
      '#ywlock{position:fixed;inset:0;z-index:2147483600;display:grid;place-items:center;padding:24px;box-sizing:border-box;' +
      'background:var(--wos-boot-bg,#03050F);font:400 14px/1.7 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif;color:#C9D3EC;text-align:center}' +
      '#ywlock .c{width:min(380px,100%);padding:26px 22px 20px;border-radius:26px;background:rgba(14,20,44,.94);box-shadow:inset 0 0 0 1px rgba(160,190,255,.22),0 24px 60px -20px rgba(0,0,0,.8)}' +
      '#ywlock .m{width:56px;height:56px;margin:0 auto 14px;border-radius:50%;background:radial-gradient(circle at 34% 30%,#F4F7FF,#B9C8F2 46%,#6E84C4 78%,#3B4E8C);box-shadow:0 0 36px rgba(150,180,255,.4)}' +
      '#ywlock h2{margin:0 0 8px;font:600 18px/1.45 inherit;font-family:inherit;color:#EEF2FC;letter-spacing:.06em}' +
      '#ywlock p{margin:0}#ywlock .n{margin-top:10px;font-size:12.5px;color:#9AA8C8}#ywlock .w{margin-top:10px;font-size:12.5px;color:#E9C99A}' +
      '#ywlock button{width:100%;height:48px;margin-top:18px;border:0;border-radius:24px;font:600 15px/1 inherit;font-family:inherit;letter-spacing:.08em;cursor:pointer;' +
      'touch-action:manipulation;-webkit-tap-highlight-color:transparent;color:#0B1230;background:linear-gradient(120deg,#F1F5FF,#A9BEF5)}' +
      '#ywlock button[disabled]{opacity:.55;cursor:default}';
    (document.head || document.documentElement).appendChild(s);
  }
  // 畫一張說明卡（蓋在開機遮罩與「載入太久」上面）；回傳各個元素方便之後改字
  function card(title, text, note, btn) {
    css();
    var old = document.getElementById('ywlock');
    if (old) old.remove();
    var st = document.getElementById('wos-stuck');
    if (st) st.remove();
    var box = document.createElement('div');
    box.id = 'ywlock';
    box.setAttribute('role', 'alertdialog');
    box.setAttribute('aria-modal', 'true');
    var c = document.createElement('div'); c.className = 'c';
    var m = document.createElement('div'); m.className = 'm'; m.setAttribute('aria-hidden', 'true');
    var h = document.createElement('h2'); h.textContent = title;
    var p = document.createElement('p'); p.textContent = text;
    var n = document.createElement('p'); n.className = 'n'; n.textContent = note || '';
    var w = document.createElement('p'); w.className = 'w'; w.hidden = true;
    c.append(m, h, p, n, w);
    var b = null;
    if (btn) { b = document.createElement('button'); b.type = 'button'; b.textContent = btn; c.appendChild(b); }
    box.appendChild(c);
    (document.body || document.documentElement).appendChild(box);
    return { box: box, title: h, text: p, note: n, warn: w, btn: b };
  }

  // 等鎖空出來（另一個分頁關掉、或讓出來了）就重新載入，這次就能拿到
  // busy() 禁止本頁寫入。另用 queued 記錄是否真的向瀏覽器排隊等鎖，
  // 否則已標為唯讀的分頁會跳過排隊，前一頁放鎖後仍無法接手。
  var queued = false, leaving = false;
  function waitFree() {
    if (queued || leaving || !('locks' in navigator)) return;
    queued = true;
    navigator.locks.request(NAME, function () {
      leaving = true;
      setTimeout(function () { location.reload(); }, 60);
      return Promise.resolve();
    }).catch(function () { queued = false; });
  }

  // 主程式拿到鎖了
  function held(rel, flushAll, stopWrites) {
    release = rel;
    waiting = false;
    document.dispatchEvent(new CustomEvent('yw:writer-ready'));
    var state = '', ui;
    try { sessionStorage.removeItem(MOVED); sessionStorage.removeItem(TAKE); } catch (e) { /* optional */ }
    function publish(t) {
      if (ch) try { ch.postMessage({ t:t }); } catch (e) { /* the lock is authoritative */ }
    }
    function done(why) {
      state = why;
      try { stopWrites && stopWrites(); } catch (e) { /* do not keep an obsolete writer */ }
      var finish = release;
      release = null;
      if (finish) finish();
      if (why === 'hide') return;
      ui = card('餘溫換到另一個分頁了', why === 'lost'
        ? '另一個分頁已接手。請到那裡核對最新訊息。這個分頁已停止寫入。'
        : '這個分頁的資料已經存好，已停止寫入。', '想回到這裡用，按下面的按鈕。', '在這裡繼續使用');
      ui.btn.addEventListener('click', function () {
        try { sessionStorage.setItem(TAKE, '1'); } catch (e) { /* optional */ }
        location.reload();
      });
    }
    function drain() {
      if (!release || state === 'saving') return;
      state = 'saving';
      publish(state);
      ui = card('正在儲存最新內容', '存好後會在另一個分頁打開。', '請保持這個分頁開啟。', '正在儲存…');
      ui.btn.disabled = true;
      var p;
      try { p = flushAll && flushAll(); } catch (e) { p = Promise.reject(e); }
      Promise.resolve(p).then(function () {
        if (release === rel) done('saved');
      }, function () {
        if (release !== rel) return;
        state = 'unsaved';
        publish(state);
        ui.box.setAttribute('data-unsaved','1');
        ui.title.textContent = '還沒存好，已暫停交接';
        ui.text.textContent = '請保持這個分頁開啟。確認有足夠儲存空間後，再試一次。';
        ui.note.textContent = '另一個分頁會等到存檔成功才接手。';
        ui.btn.disabled = false;
        ui.btn.textContent = '重試儲存並交接';
        ui.btn.addEventListener('click', drain, { once:true });
      });
    }
    function giveUp(why) {
      if (!release) return;
      if (yielded) {
        if (why === 'lost') done('lost');
        else if (why === 'other') publish(state);
        return;
      }
      yielded = true;
      document.dispatchEvent(new CustomEvent('yw:writer-paused'));
      if (why === 'other') { drain(); return; }
      // A page entering the back cache cannot depend on future callbacks.
      if (why === 'hide') {
        try { Promise.resolve(flushAll && flushAll()).catch(function () {}); } catch (e) { /* pagehide */ }
      }
      done(why);
    }
    giveUpFn = giveUp;
    if (ch) {
      ch.onmessage = function (ev) {
        var t = ev && ev.data && ev.data.t;
        if (t === 'ping' && release) {
          try { ch.postMessage({ t:'pong', hidden:!yielded && document.visibilityState === 'hidden', state:state }); } catch (e) { /* optional */ }
        }
        else if (t === 'takeover') giveUp('other');
        else if (t === 'took' && state === 'saved') { try { sessionStorage.setItem(MOVED, '1'); } catch (e) { /* 略過 */ } location.reload(); }
      };
      try { ch.postMessage({ t: 'took' }); } catch (e) { /* 略過 */ }   // 告訴讓出來的分頁：這裡開好了
    }
    // iPhone Safari 換頁時把整頁暫存（persisted）：存檔、放掉鎖；被叫回來就重新載入
    window.addEventListener('pagehide', function (ev) { if (ev.persisted) giveUp('hide'); });
    window.addEventListener('pageshow', function (ev) { if (ev.persisted && yielded && !release) location.reload(); });
  }

  // 主程式拿不到鎖：另一個分頁（或被暫存的舊頁面）正在用
  function busy() {
    waiting = true;
    document.dispatchEvent(new CustomEvent('yw:writer-paused'));
    var moved = false;
    try { moved = sessionStorage.getItem(MOVED) === '1'; sessionStorage.removeItem(MOVED); } catch (e) { moved = false; }
    var ui = moved
      ? card('餘溫換到另一個分頁了', '你在另一個分頁按了「在這裡使用」，這個分頁的資料已經存好。', '想回到這裡用，按下面的按鈕；把另一個分頁關掉，這裡也會自動接著打開。', '在這裡繼續使用')
      : card('餘溫已經在另一個分頁開著', '為了不讓兩邊的資料互相蓋掉，同時只能在一個分頁使用。', '把另一個分頁關掉，這裡就會自動接著打開。', '在這裡使用');
    ui.box.id = 'ywlock';
    ui.box.setAttribute('data-busy', '1');
    var asked = false, t = 0;
    function progress(state) {
      if (state !== 'saving' && state !== 'unsaved') return;
      // A full disk or a long commit is not a reason to steal the lock.
      clearTimeout(t);
      stealMode = false;
      ui.btn.disabled = true;
      ui.btn.textContent = state === 'saving' ? '等候儲存…' : '等候另一個分頁重試';
      ui.warn.hidden = state !== 'unsaved';
      ui.warn.textContent = '另一個分頁還沒存好。請回到那裡重試儲存。';
    }
    if (ch) ch.addEventListener('message', function (e) { progress(e.data && e.data.t); });
    function ask() {
      if (!ch) { ui.warn.hidden = false; ui.warn.textContent = '這個瀏覽器沒辦法通知另一個分頁，請直接把它關掉。'; return; }
      asked = true;
      ui.btn.disabled = true;
      ui.btn.textContent = '正在請另一個分頁讓出來…';
      ui.warn.hidden = true;
      try { ch.postMessage({ t: 'takeover' }); } catch (e) { /* 略過 */ }
      clearTimeout(t);
      t = setTimeout(function () {
        // 還在這裡＝另一個分頁沒回應：多半在背景被暫停了，或是更新前就開著的舊版本
        ui.btn.disabled = false;
        ui.btn.textContent = '直接在這裡使用';
        stealMode = true;
        ui.warn.hidden = false;
        ui.warn.textContent = '另一個分頁沒有回應（可能在背景被暫停了）。按上面的按鈕就直接在這裡使用；那個分頁之後會停止存檔，不會蓋掉這裡的資料。';
      }, 5000);
    }
    ui.btn.addEventListener('click', function () { if (stealMode) steal(); else ask(); });
    var take = false;
    try { take = sessionStorage.getItem(TAKE) === '1'; sessionStorage.removeItem(TAKE); } catch (e) { take = false; }

    // 收回鎖：握著它的頁面已經不會回應（凍結的上一頁、殘留頁面），收回後重新載入就能正常打開
    var stealMode = false, stealing = false;
    function steal() {
      if (stealing || leaving || !('locks' in navigator)) return;
      stealing = true;
      ui.btn.disabled = true;
      ui.btn.textContent = '正在打開…';
      navigator.locks.request(NAME, { steal: true }, function () { setTimeout(function () { location.reload(); }, 60); return Promise.resolve(); })
        .catch(function () { location.reload(); });
    }
    // check() 已經問過、有分頁回答：直接顯示說明卡；對方在背景就請它讓出來
    if (moved || pong || !ch) {
      waitFree();
      if (pong && pong.state) progress(pong.state);
      else if (take || (!moved && pong && pong.hidden)) ask();
      return asked;
    }
    // （舊的流程：沒有先 check 的情況）先問一聲有沒有正在用的分頁
    ui.box.hidden = true;   // 確認期間（約 1 秒）繼續顯示開機畫面，不閃說明卡
    var answered = false;
    var prev = ch.onmessage;
    ch.onmessage = function (ev) {
      var d = ev && ev.data;
      if (d && d.t === 'pong' && !answered) {
        answered = true;
        ui.box.hidden = false;
        waitFree();                              // 另一個分頁關掉就自動打開
        if (d.state) progress(d.state);
        else if (take || d.hidden) ask();             // 對方在背景（沒在看）→ 直接請它讓出來，換到這裡
      }
      if (prev) prev.call(ch, ev);
    };
    try { ch.postMessage({ t: 'ping' }); } catch (e) { /* 略過 */ }
    setTimeout(function () {
      if (answered) return;
      // 沒有任何分頁回答：握著鎖的多半不是一個開著的分頁。
      // 先送「請讓出來」（更新前的版本不會回答 ping，但會照這個存檔、停止寫入、讓出），等一下；還是沒空出來才收回
      try { ch.postMessage({ t: 'takeover' }); } catch (e) { /* 略過 */ }
      waitFree();
      setTimeout(steal, 1000);
    }, PING_MS);
    return asked;
  }

  // 主程式拿不到鎖時先呼叫這個：問有沒有開著的分頁。
  // 有人回答 → 'busy'（主程式接著呼叫 busy() 顯示說明卡）
  // 沒人回答 → 收回鎖、直接在這一頁拿著它（呼叫 held），回傳 'ok'，主程式照常開機
  var pong = null;
  function check(flushAll, stopWrites) {
    return new Promise(function (resolve) {
      if (!ch || !('locks' in navigator)) { resolve('busy'); return; }
      // This page reloaded because it just handed off successfully. Never
      // interpret a slow or hidden new writer as a request to take it back.
      try { if (sessionStorage.getItem(MOVED) === '1') { resolve('busy'); return; } } catch (e) { /* optional */ }
      var done = false;
      function fin(v) { if (done) return; done = true; try { ch.removeEventListener('message', onMsg); } catch (e) { /* 略過 */ } resolve(v); }
      function onMsg(ev) { var d = ev && ev.data; if (d && (d.t === 'pong' || d.t === 'saving' || d.t === 'unsaved')) {
        pong = d.t === 'pong' ? d : { state:d.t };
        fin('busy');
      } }
      ch.addEventListener('message', onMsg);
      try { ch.postMessage({ t: 'ping' }); } catch (e) { /* 略過 */ }
      setTimeout(function () {
        if (done) return;
        // 先送「請讓出來」（更新前的版本不會回答 ping，但會照這個存檔、停止寫入、讓出），稍等再收回
        try { ch.postMessage({ t: 'takeover' }); } catch (e) { /* 略過 */ }
        setTimeout(function () {
          if (done) return;
          try {
            navigator.locks.request(NAME, { steal: true }, function () {
              if (done) { setTimeout(function () { location.reload(); }, 60); return Promise.resolve(); }   // 已經退回說明卡了：放掉、重新來
              return new Promise(function (rel) { try { held(rel, flushAll, stopWrites); } catch (e) { /* 略過 */ } fin('ok'); });
            }).catch(function () { if (done) lost(); else fin('busy'); });
          } catch (e) { fin('busy'); }
          setTimeout(function () { fin('busy'); }, 3000);   // 收回也沒回應：退回說明卡
        }, 700);
      }, PING_MS);
    });
  }

  // 鎖被別的分頁收回了（這頁之前沒回應，例如被凍結）：馬上停止寫入，說明已經換到別的分頁
  function lost() {
    if (release && giveUpFn) giveUpFn('lost');
  }

  // Safari without Web Locks can still use the original local service.
  function writable() { return !yielded && !waiting; }
  function ready() { return writable() && (!navigator.locks || !!release || !!window.__yuwenLocal); }
  function draining() { return yielded && !!release; }
  window.ywLock = { real: true, draining: draining, writable: writable, ready: ready, held: held, busy: busy, lost: lost, check: check };
})();
