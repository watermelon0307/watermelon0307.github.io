/* 卡牌俱樂部共用手牌操作。牌的規則、牌序和出牌判斷都交給各自的遊戲。 */
(function () {
  'use strict';
  function render(el, toggle, html, options) {
    var spread = !!options.spread && !options.locked;
    var scroll = el.scrollTop, focused = el.contains(document.activeElement) && document.activeElement.dataset.id;
    el.classList.toggle('spread', spread);
    el.innerHTML = html;
    var cards = el.querySelectorAll('.hc');
    if (toggle) {
      var mode = spread ? '收合' : '攤開';
      toggle.textContent = mode + ' ' + cards.length;
      toggle.setAttribute('aria-label', mode + '手牌，共 ' + cards.length + ' 張');
      toggle.setAttribute('aria-pressed', String(spread));
      toggle.disabled = !!options.locked;
    }
    if (spread) el.scrollTop = scroll;
    else options.layout();
    cards.forEach(function (c) {
      c.setAttribute('role', 'button');
      c.tabIndex = 0;
      c.setAttribute('aria-pressed', String(c.classList.contains('sel')));
      c.setAttribute('aria-label', options.label(c));
      if (c.dataset.id === focused) c.focus({ preventScroll: true });
      if (spread && c.dataset.id === options.reveal) c.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }
  function keydown(e) {
    var c = e.target.closest('.hc');
    if (!c || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!e.repeat) c.click();
      return;
    }
    var next;
    if (e.key === 'ArrowLeft') next = c.previousElementSibling;
    if (e.key === 'ArrowRight') next = c.nextElementSibling;
    if (e.key === 'Home') next = c.parentNode.querySelector('.hc');
    if (e.key === 'End') next = c.parentNode.querySelector('.hc:last-of-type');
    if (c.parentNode.classList.contains('spread') && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      var step = e.key === 'ArrowDown' ? 1 : -1, best = Infinity;
      c.parentNode.querySelectorAll('.hc').forEach(function (p) {
        var dy = (p.offsetTop - c.offsetTop) * step;
        var distance = dy * c.parentNode.clientWidth + Math.abs(p.offsetLeft - c.offsetLeft);
        if (dy > 0 && distance < best) { best = distance; next = p; }
      });
    }
    if (next && next.classList.contains('hc')) { e.preventDefault(); next.focus(); }
  }
  // 只有自己選中的牌會進入操作列。主動作仍經由牌桌原有的事件與規則判斷。
  function selection(el, spec) {
    var bar = document.createElement('div');
    bar.className = 'wh-selection';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', '已選手牌');
    function button(action, cls, label) {
      var b = document.createElement('button');
      b.type = 'button'; b.dataset.a = action; b.className = 'wh-' + cls;
      b.textContent = label;
      bar.appendChild(b);
      return b;
    }
    button('deselect', 'cancel', '×').setAttribute('aria-label', '取消選牌');
    var info = button('inspect', 'inspect', '');
    info.setAttribute('aria-label', spec.title + '，' + spec.tip + '，查看牌面與規則');
    var title = document.createElement('b'), tip = document.createElement('small');
    title.textContent = spec.title;
    tip.textContent = spec.tip;
    info.append(title, tip);
    if (spec.action) button(spec.action, 'commit', spec.cta);
    el.replaceChildren(bar);
  }

  // 讀牌時停住本機對局。關閉後回到剛才的牌，交由遊戲確認是否仍在前景。
  function inspect(view, run, pause, show, close) {
    if (!run || run.paused || run.holdPause || run.spectate) return;
    var focus = document.activeElement;
    run.holdPause = true;
    pause(true);
    view.inert = true;
    function key(e) { if (e.key === 'Escape') { e.preventDefault(); done(); } }
    function done() {
      if (!view.inert) return;
      document.removeEventListener('keydown', key);
      close(); view.inert = false;
      run.holdPause = false;
      pause(false);
      if (focus && focus.isConnected) focus.focus({preventScroll:true});
    }
    document.addEventListener('keydown', key);
    try {
      var panel = show(done);
      panel.setAttribute('aria-label', '手牌說明');
      panel.querySelector('[data-a=x]').focus({preventScroll:true});
    } catch (e) { done(); throw e; }
  }
  function confirmNew(game, live, open, close, next) {
    if (!live || !live.s || live.s.winner >= 0) { next(); return; }
    var prefix = game === 'cc' ? 'cc-' : 'cp-';
    open('<h3>取代上一局？</h3><p>開始新局後，就無法繼續目前的存檔。</p><div class="' + prefix + 'sacts">' +
      '<button type="button" class="' + prefix + 'btn" data-a="keep">保留存檔</button>' +
      '<button type="button" class="' + prefix + 'btn pri" data-a="replace">開始新局</button></div>', function (action) {
        close();
        if (action === 'replace') next();
      });
  }
  window.WarmthCardHand = { confirmNew: confirmNew, render: render, keydown: keydown, selection: selection, inspect: inspect };
})();
