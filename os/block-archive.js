/* PRIVATE ARCHIVE「未讀的另一面」（黑名單管理 → 被你拉黑的角色 → 未讀的另一面）
 * 你自己選要不要看：完全封鎖（預設，什麼都不產生）／靜默（只有日記）／沉浸式（日記、草稿、動態、小事件＋病嬌特效）。
 * 內容由 os/block-engine.js 在這台裝置上算出，不呼叫 AI、不花額度。真正的拉黑一直有效，角色不會因為這一頁傳訊息、打電話或主動找你。 */
(function () {
  'use strict';
  var E = window.WBlock, W = window.WOS;
  if (!E || !W) return;
  var root = document.getElementById('wbroot');
  if (!root) return;
  var cur = null, snd = null, onClose = null, sndOn = false;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function readKey() { return 'wb.read.' + cur.id + '.' + cur.data.blocked.at; }
  function readSet() { try { return JSON.parse(localStorage.getItem(readKey()) || '{}') || {}; } catch (e) { return {}; } }
  function markRead(id) { var s = readSet(); if (!s[id]) { s[id] = 1; try { localStorage.setItem(readKey(), JSON.stringify(s)); } catch (e) { /* 略過 */ } } }
  function ago(t) { var m = Math.max(1, Math.round((Date.now() - t) / 60000)); return m < 60 ? m + ' 分鐘前' : m < 1440 ? Math.round(m / 60) + ' 小時前' : Math.round(m / 1440) + ' 天前'; }
  var KIND = { diary: ['日記', '📓'], draft: ['沒寄出的草稿', '✉️'], post: ['TA 的動態', '💬'], event: ['小事件', '🕰️'] };
  var MODES = [
    ['off', '完全封鎖', '什麼都不產生，TA 的反應不會有任何畫面。這是預設。'],
    ['silent', '靜默', '只有 TA 偶爾寫的日記，沒有草稿、動態和特效。'],
    ['immersive', '沉浸式', '日記、沒寄出的草稿、動態、小事件，還有個性特效。']
  ];

  /* 音效：自己按才會響，音量很低，約 8 秒自己停 */
  function stopSnd() { if (snd) { try { snd.stop(); } catch (e) { /* 略過 */ } snd = null; } sndOn = false; var b = root.querySelector('[data-wb="snd"]'); if (b) b.setAttribute('aria-pressed', 'false'); }
  function playSnd(kind) {
    stopSnd();
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    var ac = new AC(), g = ac.createGain(); g.gain.value = 0.07; g.connect(ac.destination);
    var n = 0, tm = setInterval(function () {
      n++;
      if (kind === 'clock') {
        var o = ac.createOscillator(), e = ac.createGain(); o.type = 'square'; o.frequency.value = n % 2 ? 1250 : 980; e.gain.setValueAtTime(0.0001, ac.currentTime); e.gain.exponentialRampToValueAtTime(0.5, ac.currentTime + 0.004); e.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.06);
        o.connect(e); e.connect(g); o.start(); o.stop(ac.currentTime + 0.08);
      } else {
        var notes = [523.25, 659.25, 783.99, 659.25, 880, 783.99, 587.33, 659.25], f = notes[n % notes.length], o2 = ac.createOscillator(), e2 = ac.createGain();
        o2.type = 'triangle'; o2.frequency.value = f; e2.gain.setValueAtTime(0.0001, ac.currentTime); e2.gain.exponentialRampToValueAtTime(0.6, ac.currentTime + 0.01); e2.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 1.1);
        o2.connect(e2); e2.connect(g); o2.start(); o2.stop(ac.currentTime + 1.2);
      }
      if (n >= (kind === 'clock' ? 10 : 12)) stopSnd();
    }, kind === 'clock' ? 800 : 650);
    snd = { stop: function () { clearInterval(tm); try { ac.close(); } catch (e) { /* 略過 */ } } }; sndOn = true;
    var b = root.querySelector('[data-wb="snd"]'); if (b) b.setAttribute('aria-pressed', 'true');
  }

  function bars(v) {
    return E.VNAME.map(function (n, i) { return '<div class="wb-bar"><span>' + n + '</span><i><u style="width:' + v[i] + '%"></u></i><em>' + v[i] + '</em></div>'; }).join('');
  }

  function paint() {
    if (!cur) return;
    var b = cur.data.blocked, mode = E.storyOf(cur), now = Date.now(), pf = E.profile(cur, now), fx = E.fxOf(cur), ydr = pf.yandere;
    var feed = E.feed(cur, now), seen = readSet(), total = feed.length, nread = feed.filter(function (x) { return seen[x.id]; }).length;
    var level = mode === 'immersive' && ydr ? fx : 0;
    var h = '<header class="wb-top"><button type="button" class="wb-ic" data-wb="back" aria-label="返回"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><div class="wb-tt"><small>PRIVATE ARCHIVE</small><b>未讀的另一面</b></div><span></span></header>';
    h += '<main class="wb-view">';
    h += '<section class="wb-hero"><b>' + esc(cur.name) + '</b><span class="wb-chip">TA 目前無法聯絡你</span><p>你拉黑了 TA（' + esc(E.REASONS[pf.blockReason]) + '）。這一頁是你自己打開的內心劇場，只存在你的裝置上；真正的拉黑沒有改變，TA 不會因此傳訊息、打電話或主動找你，也不會自己解除拉黑。</p></section>';
    h += '<section class="wb-sec"><div class="wb-h"><b>故事模式</b></div><div class="wb-card" role="radiogroup" aria-label="故事模式">' + MODES.map(function (m) {
      return '<button type="button" role="radio" class="wb-opt" aria-checked="' + (mode === m[0]) + '" data-wb="mode" data-m="' + m[0] + '"><b>' + m[1] + '</b><small>' + m[2] + '</small></button>';
    }).join('') + '</div></section>';
    if (mode === 'off') {
      h += '<p class="wb-note">目前是完全封鎖：不產生內容、不呼叫 AI、不花額度，也不會有特效。想知道 TA 這段時間怎麼了，再自己切到靜默或沉浸式。</p></main>';
      root.innerHTML = h; return;
    }
    h += '<section class="wb-sec"><div class="wb-h"><b>' + esc(cur.name) + ' 現在</b><span>' + pf.stageName + '</span></div><div class="wb-card wb-pad"><p class="wb-tone">' + esc(pf.tone) + '</p>' +
      '<div class="wb-mix">' + pf.personalityMix.map(function (t) { return '<span>' + t.name + ' ' + Math.round(t.w * 100) + '%</span>'; }).join('') + '</div>' +
      '<small class="wb-dim">這個反應有 ' + pf.triggerProbability + '% 的機率每天出現一次；每天最多 1 則草稿、1 則日記、0–2 則動態，每 3–7 天 1 件小事。</small></div></section>';
    h += '<section class="wb-sec"><div class="wb-h"><b>看不見的數值</b><span>探索進度 ' + (total ? Math.round(nread / total * 100) : 0) + '%</span></div><div class="wb-card wb-pad">' + bars(pf.values) + '</div></section>';
    if (ydr && mode === 'immersive') {
      h += '<section class="wb-sec wb-y"><div class="wb-h"><b>病嬌 2.0</b><span>' + ydr.stage + '（' + (ydr.stageIx + 1) + '／6）</span></div><div class="wb-card wb-pad"><p class="wb-tone">' + esc(ydr.sub) + '：' + esc(ydr.subDesc) + '</p>' +
        '<div class="wb-steps">' + ydr.allStages.map(function (s, i) { return '<i class="' + (i === ydr.stageIx ? 'on' : i < ydr.stageIx ? 'past' : '') + '">' + s + '</i>'; }).join('') + '</div>' +
        ydr.attrs.map(function (a) { return '<div class="wb-bar"><span>' + a.name + '</span><i><u style="width:' + a.v + '%"></u></i><em>' + a.v + '</em></div>'; }).join('') +
        '<label class="wb-slide"><span>OBSESSION 強度 <b>' + fx + '%</b></span><input type="range" min="0" max="100" step="5" value="' + fx + '" data-wb="fx" aria-label="OBSESSION 強度"></label>' +
        '<div class="wb-snd"><button type="button" class="wb-btn" data-wb="snd" data-k="clock" aria-pressed="false">時鐘聲</button><button type="button" class="wb-btn" data-wb="snd" data-k="box" aria-pressed="false">音樂盒</button></div>' +
        '<small class="wb-dim">' + esc(E.Y_FX_DESC) + '</small></div></section>';
    }
    h += '<section class="wb-sec"><div class="wb-h"><b>檔案</b><span>' + total + ' 則</span></div>';
    h += total ? '<div class="wb-list' + (level > 0 ? ' wb-fx' : '') + '" style="--wbfx:' + (level / 100) + '">' + feed.map(function (x) {
      var k = KIND[x.kind], read = !!seen[x.id], isY = x.type === 'yandere', lv = isY ? level : 0;
      return '<button type="button" class="wb-entry' + (read ? ' read' : '') + (lv ? ' y' : '') + '" data-wb="open" data-id="' + x.id + '" aria-expanded="false"><span class="wb-k">' + k[1] + ' ' + k[0] + ' · ' + E.TYPES[x.type].name + '<em>' + ago(x.t) + '</em></span><span class="wb-txt">' + E.fxText(x.text, lv, cur.id + x.id) + '</span></button>';
    }).join('') + '</div>' : '<p class="wb-note">還沒有內容。剛拉黑的時候 TA 還沒來得及寫下什麼。</p>';
    h += '</section><p class="wb-note">這些內容是虛構的角色內心劇場，不代表角色會真的找上你。想結束就切回「完全封鎖」。拉黑本身一直有效。</p></main>';
    root.innerHTML = h;
  }

  function post(body) {
    return W.api('/api/characters/' + encodeURIComponent(cur.id) + '/block-story', { body: body }).then(function (r) {
      if (r && r.blocked) cur.data = Object.assign({}, cur.data, { blocked: r.blocked });
      if (onClose && onClose.changed) onClose.changed(cur);
      return r;
    });
  }

  var fxT = 0;
  root.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-wb]'); if (!b) return;
    var k = b.getAttribute('data-wb');
    if (k === 'back') { close(); }
    else if (k === 'mode') { var m = b.getAttribute('data-m'); post({ story: m === 'off' ? null : m }).then(function () { stopSnd(); paint(); }).catch(function (e) { if (onClose && onClose.toast) onClose.toast('沒有成功：' + (e && e.message || '')); }); }
    else if (k === 'open') { var open = b.getAttribute('aria-expanded') === 'true'; b.setAttribute('aria-expanded', String(!open)); b.classList.toggle('open', !open); if (!open) { markRead(b.getAttribute('data-id')); b.classList.add('read'); } }
    else if (k === 'snd') { if (b.getAttribute('aria-pressed') === 'true') stopSnd(); else { playSnd(b.getAttribute('data-k')); root.querySelectorAll('[data-wb="snd"]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); } }
  });
  root.addEventListener('input', function (ev) {
    var b = ev.target.closest('[data-wb="fx"]'); if (!b) return;
    var v = Number(b.value); var lab = b.parentNode.querySelector('b'); if (lab) lab.textContent = v + '%';
    clearTimeout(fxT); fxT = setTimeout(function () { post({ fx: v }).then(function () { var y = root.scrollTop, vw = root.querySelector('.wb-view'), st = vw ? vw.scrollTop : 0; paint(); var nv = root.querySelector('.wb-view'); if (nv) nv.scrollTop = st; }); }, 350);
  });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !root.hidden) close(); });

  function close() { stopSnd(); root.hidden = true; root.innerHTML = ''; cur = null; if (onClose && onClose.closed) onClose.closed(); }
  window.WBArchive = {
    open: function (ch, cb) { if (!ch || !ch.data || !ch.data.blocked) return; cur = ch; onClose = cb || null; root.hidden = false; paint(); var f = root.querySelector('[data-wb="back"]'); if (f) f.focus(); },
    close: close, isOpen: function () { return !root.hidden; }
  };
})();
