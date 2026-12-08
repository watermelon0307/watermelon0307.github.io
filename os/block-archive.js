/* PRIVATE ARCHIVE「未讀的另一面」（黑名單管理 → 被你拉黑的角色 → 未讀的另一面）
 * 你自己選要不要看：完全封鎖（預設，什麼都不產生）／靜默（只有日記）／沉浸式（日記、草稿、動態、小事件＋病嬌特效）。
 * 內容由 os/block-engine.js 在這台裝置上算出，不呼叫 AI、不花額度；只有你自己按「讓 TA 多寫一點」才會用 TA 的 AI 寫一則（花一次額度，每天最多 3 則）。真正的拉黑一直有效，角色不會因為這一頁傳訊息、打電話或主動找你。 */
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

  var filt = 'all', writing = '';
  var FILT = [['all', '全部'], ['diary', '日記'], ['draft', '草稿'], ['post', '動態'], ['event', '小事件']];
  function extraOf() { var x = cur.data.blocked.extra; return Array.isArray(x) ? x : []; }
  function leftToday() { var d = new Date(); d.setHours(0, 0, 0, 0); return Math.max(0, 3 - extraOf().filter(function (x) { return x.t >= d.getTime(); }).length); }
  function mmdd(t) { var d = new Date(t); return String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0'); }
  function pct(v) { return '<i class="wb-meter"><u style="width:' + v + '%"></u></i>'; }

  function ySection(ydr, fx, feed, seen) {
    var b0 = ydr.branch[0], subs = ydr.branch.slice(1);
    var diaries = feed.filter(function (x) { return x.kind === 'diary'; }).slice(0, 6);
    var readN = diaries.filter(function (x) { return seen[x.id]; }).length, reveal = diaries.length ? Math.round(readN / (diaries.length + 2) * 100) : 0;
    var h = '<section class="wb-sec wb-y"><div class="wb-cls">' +
      '<small>WARMTH / CLASSIFIED FILES</small><b>YANDERE</b><span>病嬌 · 愛的異常觀測紀錄</span><em>愛情、執念與理智之間，究竟存在著怎樣的界線？</em>' +
      '<div class="wb-kpi">' +
        '<div><small>當前人格</small><b>' + esc(b0.n) + '</b>' + (subs.length ? '<span>× ' + subs.map(function (x) { return esc(x.n); }).join(' × ') + '</span>' : '') + '</div>' +
        '<div><small>劇情階段</small><b>' + ydr.s7Roman + ' · ' + esc(ydr.s7Name) + '</b><span>進度 ' + ydr.progress + '／100</span></div>' +
        '<div><small>執念指數</small><b>' + ydr.deep[0].v + '<i>%</i></b>' + pct(ydr.deep[0].v) + '</div>' +
        '<div><small>人格穩定度</small><b>' + ydr.stability + '<i>%</i></b>' + pct(ydr.stability) + '</div>' +
        '<div class="wide"><small>秘密揭露率</small><b>' + reveal + '<i>%</i></b>' + pct(reveal) + '</div>' +
      '</div></div>';
    h += '<div class="wb-h wb-h2"><b>人格檔案</b><span>' + esc(ydr.sub) + '</span></div><div class="wb-card wb-pad">' +
      ydr.branch.map(function (x, i) { return '<div class="wb-br"><span class="wb-tag' + (i ? '' : ' on') + '">' + (i ? '副人格' : '主人格') + '</span><b>' + esc(x.n) + '</b><small>' + esc(x.core) + ' · ' + esc(x.story) + '</small></div>'; }).join('') +
      '<p class="wb-dim">' + esc(ydr.subDesc) + '病嬌人格是這位角色原本個性的延伸，不是換了一個人：三無的人進了裡人格也不會突然變得話多。</p></div>';
    h += '<div class="wb-h wb-h2"><b>七階段演變</b><span>' + ydr.s7Roman + '／Ⅶ</span></div><ol class="wb-st7">' + ydr.stages7.map(function (st, i) {
      return '<li class="' + (i === ydr.s7 ? 'on' : i < ydr.s7 ? 'past' : '') + '"><i>' + String(i + 1).padStart(2, '0') + '</i><div><b>' + st.n + '<small>' + st.r + '</small></b>' + (i === ydr.s7 ? '<p>' + st.d + '</p>' : '') + '</div></li>';
    }).join('') + '</ol><p class="wb-note wb-l">不是每個角色都會走到第七階段；時間久了也可能回落、和解。</p>';
    h += '<div class="wb-h wb-h2"><b>深度人格數值</b><span>心理狀態模擬</span></div><div class="wb-card wb-pad wb-deep">' +
      ydr.deep.map(function (a) { return '<div class="wb-bar"><span>' + a.name + '</span><i><u style="width:' + a.v + '%"></u></i><em>' + a.v + '</em></div>'; }).join('') +
      '<small class="wb-dim">數值不會一起往上漲：執念很高的人，理智和偽裝也可能一樣高。數值只由這段虛構劇情推動，不會因為你沒上線、沒回覆，或跟現實裡的人相處而增加。</small></div>';
    var lockAt = Date.now();
    h += '<div class="wb-h wb-h2"><b>秘密日記</b><span>已收集 ' + diaries.length + '／' + (diaries.length + 2) + ' 篇</span></div><div class="wb-diary"><small class="wb-dk">PRIVATE DIARY · 僅限劇情檔案</small>' +
      diaries.map(function (x) { return '<button type="button" class="wb-dl' + (seen[x.id] ? ' read' : '') + '" data-wb="open" data-id="' + x.id + '" aria-expanded="false"><em>' + mmdd(x.t) + '</em><b>' + esc(E.Y_TITLES[E.hash(cur.id + x.id) % E.Y_TITLES.length]) + '</b><span class="wb-txt">' + E.fxText(x.text, fx, cur.id + x.id) + '</span></button>'; }).join('') +
      [1, 2].map(function (k) { return '<div class="wb-dl lock" aria-disabled="true"><em>' + mmdd(lockAt + k * 864e5) + '</em><b>' + (k === 1 ? esc(E.Y_TITLES[(E.hash(cur.id) + 5) % E.Y_TITLES.length]) : '■■■ 的真相') + '</b><span>尚未達成劇情解鎖條件</span></div>'; }).join('') + '</div>';
    h += '<div class="wb-h wb-h2"><b>特效</b><span>只在這一頁</span></div><div class="wb-card wb-pad">' +
      '<label class="wb-slide"><span>OBSESSION 強度 <b>' + fx + '%</b></span><input type="range" min="0" max="100" step="5" value="' + fx + '" data-wb="fx" aria-label="OBSESSION 強度"></label>' +
      '<div class="wb-snd"><button type="button" class="wb-btn" data-wb="snd" data-k="clock" aria-pressed="false">時鐘聲</button><button type="button" class="wb-btn" data-wb="snd" data-k="box" aria-pressed="false">音樂盒</button></div>' +
      '<small class="wb-dim">' + esc(E.Y_FX_DESC) + '</small></div></section>';
    return h;
  }

  function paint() {
    if (!cur) return;
    var b = cur.data.blocked, mode = E.storyOf(cur), now = Date.now(), fx = E.fxOf(cur);
    var feed = E.feed(cur, now).concat(extraOf().map(function (x) { return { id: x.id, kind: x.kind, t: x.t, type: 'ai', ai: true, text: x.text }; }))
      .filter(function (x) { return mode === 'immersive' || x.kind === 'diary'; }).sort(function (a, c) { return c.t - a.t; });
    var seen = readSet(), total = feed.length, nread = feed.filter(function (x) { return seen[x.id]; }).length;
    var pf = E.profile(cur, now, total ? nread / total : 0), ydr = pf.yandere;
    var level = mode === 'immersive' && ydr ? fx : 0, days = Math.max(0, Math.floor((now - b.at) / 864e5));
    var av = cur.avatar && /^(https?:|data:image\/)/.test(String(cur.avatar)) ? '<img alt="" src="' + esc(cur.avatar) + '">' : '<span>' + esc(String(cur.name || '?').slice(0, 1)) + '</span>';
    var h = '<header class="wb-top"><button type="button" class="wb-ic" data-wb="back" aria-label="返回"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><div class="wb-tt"><small>PRIVATE ARCHIVE</small><b>未讀的另一面</b></div><span></span></header>';
    h += '<main class="wb-view">';
    h += '<section class="wb-hero"><div class="wb-who"><div class="wb-av">' + av + '</div><div><b>' + esc(cur.name) + '</b><span class="wb-chip">TA 目前無法聯絡你</span></div></div>' +
      '<div class="wb-stat"><div><b>' + days + '</b><small>拉黑天數</small></div><div><b>' + total + '</b><small>封存檔案</small></div><div><b>' + (total ? Math.round(nread / total * 100) : 0) + '%</b><small>探索進度</small></div></div>' +
      '<p>你拉黑了 TA（' + esc(E.REASONS[pf.blockReason]) + '）。這一頁是你自己打開的內心劇場，只存在你的裝置上；真正的拉黑沒有改變，TA 不會因此傳訊息、打電話或主動找你，也不會自己解除拉黑。</p></section>';
    h += '<section class="wb-sec"><div class="wb-h"><b>故事模式</b></div><div class="wb-seg" role="radiogroup" aria-label="故事模式">' + MODES.map(function (m) {
      return '<button type="button" role="radio" class="wb-opt" aria-checked="' + (mode === m[0]) + '" data-wb="mode" data-m="' + m[0] + '"><b>' + m[1] + '</b><small>' + m[2] + '</small></button>';
    }).join('') + '</div></section>';
    if (mode === 'off') {
      h += '<p class="wb-note">目前是完全封鎖：不產生內容、不呼叫 AI、不花額度，也不會有特效。想知道 TA 這段時間怎麼了，再自己切到靜默或沉浸式。</p></main>';
      root.innerHTML = h; return;
    }
    h += '<section class="wb-sec"><div class="wb-h"><b>' + esc(cur.name) + ' 現在</b><span>' + pf.stageName + '</span></div><div class="wb-card wb-pad"><p class="wb-tone">' + esc(pf.tone) + '</p>' +
      '<div class="wb-mix">' + pf.personalityMix.map(function (t) { return '<span>' + t.name + ' ' + Math.round(t.w * 100) + '%</span>'; }).join('') + '</div>' +
      '<div class="wb-sub">看不見的數值</div>' + bars(pf.values) +
      '<small class="wb-dim">這個反應有 ' + pf.triggerProbability + '% 的機率每天出現一次；每天最多 1 則草稿、1 則日記、0–2 則動態，每 3–7 天 1 件小事。</small></div></section>';
    if (ydr && mode === 'immersive') h += ySection(ydr, fx, feed, seen);
    // 讓 TA 多寫一點：自己按、自己花額度
    var left = leftToday(), kinds = mode === 'immersive' ? [['diary', '日記'], ['draft', '沒寄出的草稿'], ['post', '動態']] : [['diary', '日記']];
    h += '<section class="wb-sec"><div class="wb-h"><b>讓 TA 多寫一點</b><span>今天還能 ' + left + '／3 則</span></div><div class="wb-card wb-pad wb-more">' +
      '<p class="wb-dim">用 TA 自己的 AI 模型，照 TA 的個性多寫一則。每則用掉一次 AI 對話額度；寫好只放在這一頁，TA 不會因此聯絡你。</p><div class="wb-mk">' +
      kinds.map(function (k) { var busy = writing === k[0]; return '<button type="button" class="wb-btn wb-go' + (busy ? ' busy' : '') + '" data-wb="write" data-k="' + k[0] + '"' + (left <= 0 || writing ? ' disabled' : '') + '>' + (busy ? '<i class="wb-spin" aria-hidden="true"></i>TA 正在寫…' : '✦ 寫一則' + k[1]) + '</button>'; }).join('') +
      '</div></div></section>';
    var shown = feed.filter(function (x) { return filt === 'all' || x.kind === filt; });
    h += '<section class="wb-sec"><div class="wb-h"><b>檔案</b><span>' + total + ' 則</span></div>';
    if (mode === 'immersive' && total) h += '<div class="wb-filt" role="tablist">' + FILT.map(function (f) { var n = f[0] === 'all' ? total : feed.filter(function (x) { return x.kind === f[0]; }).length; return '<button type="button" role="tab" aria-selected="' + (filt === f[0]) + '" data-wb="filt" data-f="' + f[0] + '">' + f[1] + (n ? '<small>' + n + '</small>' : '') + '</button>'; }).join('') + '</div>';
    h += shown.length ? '<div class="wb-list' + (level > 0 ? ' wb-fx' : '') + '" style="--wbfx:' + (level / 100) + '">' + shown.map(function (x) {
      var k = KIND[x.kind], read = !!seen[x.id], isY = x.type === 'yandere', lv = isY ? level : x.ai && ydr ? level : 0;
      return '<button type="button" class="wb-entry k-' + x.kind + (read ? ' read' : '') + (lv ? ' y' : '') + (x.ai ? ' ai' : '') + '" data-wb="open" data-id="' + x.id + '" aria-expanded="false"><span class="wb-k"><i aria-hidden="true">' + k[1] + '</i>' + k[0] + (x.ai ? '<b class="wb-ai">✦ TA 多寫的</b>' : ' · ' + E.TYPES[x.type].name) + (read ? '' : '<b class="wb-new">未讀</b>') + '<em>' + ago(x.t) + '</em></span><span class="wb-txt">' + E.fxText(x.text, lv, cur.id + x.id) + '</span></button>';
    }).join('') + '</div>' : '<p class="wb-note">' + (total ? '這一類還沒有內容。' : '還沒有內容。剛拉黑的時候 TA 還沒來得及寫下什麼。') + '</p>';
    h += '</section><p class="wb-note">這些內容是虛構的角色內心劇場，不代表角色會真的找上你。想結束就切回「完全封鎖」。拉黑本身一直有效。</p></main>';
    root.innerHTML = h;
  }
  function repaint() { var vw = root.querySelector('.wb-view'), st = vw ? vw.scrollTop : 0; paint(); var nv = root.querySelector('.wb-view'); if (nv) nv.scrollTop = st; }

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
    else if (k === 'filt') { filt = b.getAttribute('data-f'); repaint(); }
    else if (k === 'write') {
      if (writing) return;
      writing = b.getAttribute('data-k'); repaint();
      W.api('/api/characters/' + encodeURIComponent(cur.id) + '/block-write', { body: { kind: writing } }).then(function (r) {
        writing = '';
        if (r && r.blocked) cur.data = Object.assign({}, cur.data, { blocked: r.blocked });
        if (onClose && onClose.changed) onClose.changed(cur);
        filt = 'all'; repaint();
        var it = r && r.item && root.querySelector('[data-id="' + r.item.id + '"]'); if (it) { it.scrollIntoView({ block: 'center', behavior: 'smooth' }); it.classList.add('fresh'); }
      }).catch(function (e) { writing = ''; repaint(); if (onClose && onClose.toast) onClose.toast(e && e.message || '沒有寫成，再試一次'); });
    }
    else if (k === 'snd') { if (b.getAttribute('aria-pressed') === 'true') stopSnd(); else { playSnd(b.getAttribute('data-k')); root.querySelectorAll('[data-wb="snd"]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); } }
  });
  root.addEventListener('input', function (ev) {
    var b = ev.target.closest('[data-wb="fx"]'); if (!b) return;
    var v = Number(b.value); var lab = b.parentNode.querySelector('b'); if (lab) lab.textContent = v + '%';
    clearTimeout(fxT); fxT = setTimeout(function () { post({ fx: v }).then(repaint); }, 350);
  });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !root.hidden) close(); });

  function close() { stopSnd(); root.hidden = true; root.innerHTML = ''; cur = null; if (onClose && onClose.closed) onClose.closed(); }
  window.WBArchive = {
    open: function (ch, cb) { if (!ch || !ch.data || !ch.data.blocked) return; cur = ch; filt = 'all'; writing = ''; onClose = cb || null; root.hidden = false; paint(); var f = root.querySelector('[data-wb="back"]'); if (f) f.focus(); },
    close: close, isOpen: function () { return !root.hidden; }
  };
})();
