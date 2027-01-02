/* 天氣瓶 App（os/Weather.html 的邏輯）
   瓶子本身（3D、天氣資料、互動）都在 os/weather-bottle/；這裡只負責把它擺進頁面、接上按鈕與各個抽屜。
   資料誠實的三條線在畫面上各有一句話：即時（幾點更新）／離線（最後更新幾點）／示意預覽（非即時氣象資料）；新霓市永遠寫明是虛構的城市。 */
(function () {
  'use strict';
  var WB = window.WeatherBottle, C = null, store = null, wx = null, shots = null, WOS = window.WOS || null;
  var $ = function (id) { return document.getElementById(id); };
  var b1 = null, b2 = null, info1 = null, info2 = null, cfg = null, sheet = null, moreChips = false, shotList = [], last = {};
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  // 只在內容真的變了才寫進 DOM（簡體轉換會改寫文字；每次都重寫會和它搶）
  function txt(el, s) { if (typeof el === 'string') el = $(el); if (!el) return; var k = el.id || el.className; if (last[k] === s) return; last[k] = s; el.textContent = s; }
  function show(el, on) { if (typeof el === 'string') el = $(el); if (el && el.hidden === !!on) el.hidden = !on; }
  function toast(m) { if (WOS && WOS.toast) WOS.toast(m); }
  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function saveError(r) {
    if (r.err === 'check') return toast('資料同時變更，請先核對外觀、餘額和明細。');
    if (r.err === 'profile') return toast('帳號已變更，請重新開啟天氣瓶。');
    if (r.err === 'format') return toast('無法核對本機紀錄，已保留原始資料。');
    if (r.err === 'coins') return toast('虹幣不夠，還差 ' + r.need);
    toast('無法儲存，請檢查裝置可用空間後重試。');
  }
  function setCfg(patch) {
    var result = store.update(patch);
    if (!result.ok) { saveError(result); return false; }
    cfg = result.cfg;
    return true;
  }
  function walletLabel() { return store.coins() ?? '無法讀取'; }

  function host(k) { try { if (window.top !== window && window.top[k]) return window.top[k]; } catch (e) { /* 跨來源 */ } return window[k] || null; }
  /* 這座城市是怎麼來的：自動定位（多久前）、定位不到沿用上次、還是用時區猜的 */
  function locLine() {
    var L = host('YWLocate'), s = L && L.state();
    if (!s || !s.on) return cfg.city.auto ? '城市是用時區猜的' : '';
    if (!s.follow) return '自動定位對天氣暫停';
    if (!s.city) return s.err ? '定位不到，先用' + (cfg.city.auto ? '時區猜的城市' : '你選的城市') : '正在找你的城市…';
    return s.err ? '定位不到，沿用 ' + s.ago + '的城市' : '自動定位・' + s.ago;
  }

  /* ───────── 主畫面：大瓶子旁的那幾行字 ───────── */
  function renderRead() {
    var i = info1; if (!i) return;
    var neon = i.source === 'neon', empty = i.status === 'empty', noCity = !neon && !cfg.city;
    txt('wx-city', neon ? '新霓市' : noCity ? '我的城市' : i.cityName);
    txt('wx-kind', i.preview ? '示意預覽' : neon ? '虛構的城市' : noCity ? '還沒選' : empty ? '沒有資料' : i.status === 'offline' ? '離線' : '即時天氣');
    $('wx-read').dataset.state = i.preview ? 'preview' : empty ? 'empty' : i.status;
    txt('wx-temp', i.preview || i.temp == null ? '' : i.temp + '°');
    txt('wx-state', i.preview ? i.showName : empty ? (noCity ? '選一座城市，瓶子就會跟著那裡的天氣走' : '還沒有天氣資料') : i.stateName);
    var sub = [];
    if (!i.preview && !empty && !neon) { if (i.feels != null) sub.push('體感 ' + i.feels + '°'); if (i.hum != null) sub.push('濕度 ' + i.hum + '%'); if (i.wind != null && i.dataFrom === 'current') sub.push('風 ' + i.wind + ' km/h'); }
    if (!i.preview && neon && i.status === 'live') sub.push('第 ' + i.day + ' 天 ' + i.clock);
    txt('wx-sub', sub.join(' · '));
    txt('wx-tip', i.preview ? '這是這種天氣在瓶子裡的樣子' : empty ? '' : neon ? '這裡的天氣跟著新霓市的遊戲進度，不是真實氣象' : i.tip);
    txt('wx-status', noCity || i.preview ? '' : i.statusText + (!neon && !empty && i.status === 'offline' && i.err === 'limit' ? ' · 今天的查詢額度用完了' : ''));
    txt('wx-loc', neon || i.preview || noCity ? '' : locLine());
    show('wx-pick', noCity);
    show('wx-note', !!i.preview);
    $('wx-stage').dataset.dual = cfg.dual && b2 ? '1' : '';
    // 預覽中的那顆籤要亮著
    var chips = $('wx-chips').querySelectorAll('button[data-s]'), k;
    for (k = 0; k < chips.length; k++) chips[k].setAttribute('aria-pressed', i.preview === chips[k].dataset.s ? 'true' : 'false');
    // 雙城：兩顆瓶子底下各一行小字（哪座城市、幾度、什麼天氣）
    var mini = function (j) { return j.preview ? j.cityName + ' · 示意預覽' : j.cityName + (j.status === 'empty' ? ' · 沒有資料' : ' · ' + (j.temp == null ? '' : j.temp + '° ') + j.stateName + (j.status === 'offline' ? '（離線）' : '')); };
    show('wx-mini1', !!(cfg.dual && b2));
    if (info2 && cfg.dual) { txt('wx-mini2', mini(info2)); txt('wx-mini1', noCity ? '' : mini(i)); }
  }

  /* ───────── 預覽的籤 ───────── */
  function renderChips() {
    var L = moreChips ? C.STATES.map(function (s) { return [s.id || s[0], s.name || s[1]]; }) : C.SIGNATURE, h = '';
    L.forEach(function (s) { h += '<button type="button" class="wx-chip" data-s="' + s[0] + '" aria-pressed="false">' + esc(s[1]) + '</button>'; });
    h += '<button type="button" class="wx-chip wx-more" id="wx-more" aria-expanded="' + (moreChips ? 'true' : 'false') + '">' + (moreChips ? '收起' : '全部 14 種') + '</button>';
    $('wx-chips').innerHTML = h; $('wx-chips').dataset.more = moreChips ? '1' : '';
    renderRead();
  }
  function preview(id) {
    if (!b1) return;
    var on = info1 && info1.preview === id;
    b1.preview(on ? null : id); if (b2) b2.preview(on ? null : id);
  }

  /* ───────── 外觀商店 ───────── */
  function thumb(cv, skin, lookId) {
    var d = Math.min(window.devicePixelRatio || 1, 2), w = cv.clientWidth || 96, h = cv.clientHeight || 112;
    cv.width = Math.round(w * d); cv.height = Math.round(h * d);
    WB.thumb(cv, { skin: skin, biome: cfg.biome, residents: cfg.residents, dark: document.documentElement.classList.contains('wk-night'), look: lookId }).then(function (ok) { if (!ok) shopMiss = true; }, function () { shopMiss = true; });   // 3D 沒載到：小圖先留白，名稱與價格照常，瓶子出來時再補
  }
  var shopMiss = false;
  function fillShop() { if (shopMiss && C && !document.hidden) renderShop(); }
  function renderShop() {
    shopMiss = false;
    var h = '';
    C.SKINS.forEach(function (s) {
      var own = store.owned(s[0]), use = cfg.skin === s[0];
      h += '<button type="button" class="wx-skin' + (use ? ' on' : '') + '" data-skin="' + s[0] + '" aria-pressed="' + (use ? 'true' : 'false') + '"><canvas class="wx-thumb" data-thumb="' + s[0] + '" aria-hidden="true"></canvas><b>' + esc(s[1]) + '</b><span class="wx-price">' + (use ? '使用中' : own ? '已擁有' : s[3] + ' 虹幣') + '</span></button>';
    });
    $('wx-shop').innerHTML = h;
    txt('wx-coins', '虹幣 ' + walletLabel());
    var cvs = $('wx-shop').querySelectorAll('canvas[data-thumb]'), i;
    for (i = 0; i < cvs.length; i++) thumb(cvs[i], cvs[i].dataset.thumb);
  }
  function pickSkin(id) {
    var s = C.SKINS.filter(function (x) { return x[0] === id; })[0]; if (!s) return;
    if (store.owned(id)) { if (!setCfg({ skin: id })) return; applyLook(); renderShop(); return; }
    openSheet('skin', s[1], '<div class="wx-buy"><canvas class="wx-thumb wx-big" id="wx-buy-cv" aria-hidden="true"></canvas><p class="wx-fine">' + esc(s[2]) + '</p><p class="wx-buy-p"><b class="wk-num">' + s[3] + '</b> 虹幣<span>你有 ' + walletLabel() + '</span></p>' +
      '<p class="wx-fine">虹幣是餘溫裡的遊戲代幣，和錢包、外賣共用同一份餘額，不是真的錢。</p><div class="wx-btns"><button type="button" class="wk-btn-ghost" data-act="close">先不要</button><button type="button" class="wk-btn" data-act="buy" data-id="' + id + '">兌換並換上</button></div></div>');
    thumb($('wx-buy-cv'), id);
  }
  async function buy(button) {
    if (button.disabled || sheet !== 'skin') return;
    const epoch = sheetEpoch, id = button.dataset.id;
    button.disabled = true;
    function redeem() {
      if (sheetEpoch !== epoch || !button.isConnected || searchAway || searchParked || searchCovered || document.hidden) return;
      const result = store.buy(id, Date.now(), true);
      if (!result.ok) { saveError(result); return; }
      cfg = store.cfg();
      closeSheet(); applyLook(); renderShop(); toast('換上了');
    }
    try {
      // Serialise cooperating weather windows. Never queue a later purchase.
      if (navigator.locks?.request) {
        await navigator.locks.request('warmth.local.coins', {ifAvailable:true}, lock => {
          if (sheetEpoch !== epoch) return;
          if (!lock) { toast('另一個視窗正在更新餘額，請稍後重新確認。'); return; }
          redeem();
        });
      } else redeem();
    } catch { toast('無法確認結果，請先檢查外觀和明細。'); }
    finally { button.disabled = false; }
  }
  function applyLook() { if (b1) b1.update({}); if (b2) b2.update({}); }

  /* ───────── 小世界 ───────── */
  function renderWorld() {
    var h = '';
    C.BIOMES.forEach(function (b) { h += '<button type="button" role="radio" data-v="' + b[0] + '" aria-checked="' + (cfg.biome === b[0] ? 'true' : 'false') + '"' + (cfg.biome === b[0] ? ' class="on"' : '') + '>' + esc(b[1]) + '</button>'; });
    $('wx-biome').innerHTML = h; h = '';
    C.RESIDENTS.forEach(function (r) { var on = cfg.residents.indexOf(r[0]) >= 0; h += '<button type="button" class="wx-chip" data-r="' + r[0] + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(r[1]) + '</button>'; });
    $('wx-res').innerHTML = h;
  }

  /* ───────── 雙城 ───────── */
  var mountingSecond = false;
  function renderDual() {
    $('wx-dual').setAttribute('aria-checked', cfg.dual ? 'true' : 'false'); $('wx-dual').classList.toggle('on', !!cfg.dual);
    show('wx-city2-row', !!cfg.city2); txt('wx-city2-name', cfg.city2 ? C.cityLabel(cfg.city2) : '第二座城市');
    show('wx-slot2', !!cfg.dual);
    if (cfg.dual && !b2 && !mountingSecond) {
      mountingSecond = true;
      WB.mount($('wx-b2'), { slot: 2, source: 'real', interactive: true,
        onView: function (i) { if (cfg.dual) { info2 = i; renderRead(); } }
      }).then(function (h) {
        if (!cfg.dual || searchAway) { h.destroy(); return; }
        b2 = h;
        if (sheet) b2.pause();
        info2 = h.info(); renderRead();
      }).catch(function () {
        toast('第二個天氣瓶載入失敗，請重新切換雙地點。');
      }).finally(function () { mountingSecond = false; });
    }
    if (!cfg.dual && b2) { b2.destroy(); b2 = null; info2 = null; }
    renderRead();
  }

  /* ───────── 收藏 ───────── */
  var loadSeq = 0, pendingShot = null, savingShot = false;
  function activeProfile() {
    return (window.WOS?.isCurrentProfile?.() ?? window.YWIdn?.isCurrent?.()) !== false;
  }
  function fmtDay(ms) { var d = new Date(ms); return (d.getMonth() + 1) + '/' + d.getDate(); }
  function renderShots() {
    var h = '';
    shotList.forEach(function (s) { h += '<button type="button" class="wx-shot" data-shot="' + esc(s.id) + '"><img loading="lazy" decoding="async" alt="" src="' + esc(s.img) + '"><b>' + esc(s.name || '') + (s.temp == null ? '' : ' ' + s.temp + '°') + '</b><span>' + esc(fmtDay(s.at) + (s.city ? ' · ' + s.city : '')) + (s.preview ? ' · 示意' : s.fictional ? ' · 虛構' : '') + '</span></button>'; });
    if (!shotList.length) h = '<p class="wx-empty">遇到喜歡的天氣，按「收藏這一瓶」，它會留在這裡。</p>';
    $('wx-shots').innerHTML = h;
    txt('wx-shots-n', shotList.length ? shotList.length + ' / ' + shots.max : '');
  }
  async function loadShots() {
    const seq = ++loadSeq, box = $('wx-shots');
    box.setAttribute('aria-busy','true');
    try {
      const items = await shots.list();
      if (seq !== loadSeq || !activeProfile()) return;
      shotList = items; renderShots();
    } catch {
      if (seq !== loadSeq || !activeProfile()) return;
      if (!box.querySelector('[data-reload]')) box.insertAdjacentHTML('afterbegin',
        '<button class="wk-btn-ghost" type="button" data-reload>無法讀取收藏，點此重試</button>');
    } finally {
      if (seq === loadSeq) box.removeAttribute('aria-busy');
    }
  }
  async function saveShot(item, replaceId) {
    if (!item || savingShot || !activeProfile()) return;
    savingShot = true;
    const epoch = sheetEpoch;
    $('wx-keep').disabled = true;
    try {
      await shots.add(item,replaceId);
      if (!activeProfile()) return;
      if (replaceId && epoch === sheetEpoch) closeSheet();
      toast('收進收藏了');
      await loadShots();
    } catch (e) {
      if (!activeProfile()) return;
      if (e.message === 'full' || e.message === 'changed') {
        if (replaceId && epoch === sheetEpoch) closeSheet();
        toast('收藏已滿或有變更，請重新確認。');
        await loadShots();
      } else toast('這次沒存成功，請檢查可用空間。');
    } finally { savingShot = false; $('wx-keep').disabled = false; }
  }
  function keep() {
    if (!b1 || !info1 || savingShot || !activeProfile()) return;
    const i = info1;
    if (!i.preview && i.status === 'empty') { toast('還沒有天氣可以收藏'); return; }
    let img;
    try { img = b1.snapshot(300); } catch { toast('瓶子還沒準備好，等它出現再收藏。'); return; }
    const item = {img, state:i.showId, name:i.showName, city:i.cityName, temp:i.preview ? null : i.temp,
      skin:i.skin, preview:!!i.preview, fictional:!!i.fictional};
    if (shotList.length < shots.max) return saveShot(item);
    if (shotList.length > shots.max) { toast('已超過收藏上限，請先整理收藏。'); return; }
    const old = shotList[shotList.length - 1];
    openSheet('replace','收藏已滿',
      '<div class="wx-shotv"><img alt="預備替換的收藏" src="' + esc(old.img) +
      '"><p>要用這一瓶替換 ' + esc(fmtDay(old.at) + ' ' + (old.name || '的收藏')) +
      ' 嗎？替換後無法還原。</p><div class="wx-btns">' +
      '<button type="button" class="wk-btn-ghost" data-act="close">取消</button>' +
      '<button type="button" class="wk-btn" data-act="replace">替換這張</button></div></div>');
    pendingShot = {item,id:old.id};
  }
  function deleteShot(btn) {
    if (btn.dataset.confirm !== '1') {
      btn.dataset.confirm = '1'; btn.textContent = '確認刪除'; return;
    }
    if (btn.disabled || !activeProfile()) return;
    btn.disabled = true;
    const epoch = sheetEpoch;
    shots.remove(btn.dataset.id).then(() => {
      if (!activeProfile()) return;
      if (epoch === sheetEpoch) closeSheet();
      toast('刪掉了'); return loadShots();
    }, () => { btn.disabled = false; if (activeProfile()) toast('刪除失敗，請再試一次。'); });
  }
  function openShot(id) {
    var s = shotList.filter(function (x) { return x.id === id; })[0]; if (!s) return;
    var d = new Date(s.at), when = d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + C.hhmm(s.at);
    openSheet('shot', s.name || '收藏', '<div class="wx-shotv"><img alt="' + esc((s.city || '') + ' ' + (s.name || '')) + '" src="' + esc(s.img) + '"><p><b>' + esc((s.city || '') + (s.temp == null ? '' : ' · ' + s.temp + '°')) + '</b><span>' + esc(when) + (s.preview ? ' · 示意預覽時收藏的，不是當時的真實天氣' : s.fictional ? ' · 新霓市（虛構）' : '') + '</span></p>' +
      '<div class="wx-btns"><button type="button" class="wk-btn-ghost" data-act="del-shot" data-id="' + esc(s.id) + '">刪除</button><button type="button" class="wk-btn" data-act="close">好</button></div></div>');
  }

  /* ───────── 預報（長按瓶子或按「預報」） ───────── */
  var WD = ['日', '一', '二', '三', '四', '五', '六'];
  function forecastHtml(i) {
    if (i.source === 'neon') return '<p class="wx-empty">新霓市是虛構的城市，沒有預報。切回「真實天氣」就能看 24 小時與 7 天。</p>';
    if (!i.hourly.length && !i.daily.length) return '<p class="wx-empty">' + esc(i.status === 'empty' ? i.statusText + '，所以還沒有預報。' : '這份資料裡沒有預報。') + '</p>';
    // 預報的時間一律用「那座城市的當地時間」（裝置時區不同時，例如看東京的天氣，才不會差一天或差幾個小時）
    var off = i.off, away = off != null && off !== -new Date().getTimezoneOffset() * 60;
    var hourOf = function (ms) { return off == null ? new Date(ms).getHours() : new Date(ms + off * 1000).getUTCHours(); };
    var dayIx = function (ms) { return Math.floor((ms + (off == null ? -new Date(ms).getTimezoneOffset() * 60 : off) * 1000) / 864e5); };
    var H = i.hourly.slice(0, 25), h = '<p class="wx-fine wx-src">' + esc(i.cityName + ' · ' + i.statusText + (away ? ' · 以下是當地時間' : '')) + '</p>';
    if (H.length >= 4) {
      // 24 小時：上面一條氣溫線，下面一排降雨機率（兩張小圖共用同一條時間軸，不疊成雙軸）
      var W = 640, PT = 26, HT = 104, GAP = 46, HB = 44, lo = Infinity, hi = -Infinity, n = H.length, k, x = function (j) { return 14 + j * (W - 28) / (n - 1); };
      H.forEach(function (o) { lo = Math.min(lo, o.temp); hi = Math.max(hi, o.temp); });
      var span = Math.max(4, hi - lo), y = function (t) { return PT + (1 - (t - lo) / span) * (HT - 12) + 6; }, d = '', iMax = 0, iMin = 0, lab = '', bars = '', ticks = '', y0 = PT + HT + GAP + HB;
      for (k = 0; k < n; k++) { d += (k ? 'L' : 'M') + x(k).toFixed(1) + ' ' + y(H[k].temp).toFixed(1); if (H[k].temp > H[iMax].temp) iMax = k; if (H[k].temp < H[iMin].temp) iMin = k; }
      var mark = {}; mark[0] = 1; mark[iMax] = 1; mark[iMin] = 1;
      Object.keys(mark).forEach(function (kk) { var j = +kk, above = j !== iMin || iMin === iMax; lab += '<circle class="wx-dot" cx="' + x(j).toFixed(1) + '" cy="' + y(H[j].temp).toFixed(1) + '" r="4.5"/><text class="wx-lv" x="' + C.clamp(x(j), 22, W - 22).toFixed(1) + '" y="' + (y(H[j].temp) + (above ? -11 : 22)).toFixed(1) + '" text-anchor="middle">' + Math.round(H[j].temp) + '°</text>'; });
      for (k = 0; k < n; k++) {
        var pop = H[k].pop, bw = Math.max(6, (W - 28) / (n - 1) - 6);
        if (pop != null && pop > 0) { var bh = Math.max(2, pop / 100 * HB); bars += '<rect class="wx-bar" x="' + (x(k) - bw / 2).toFixed(1) + '" y="' + (y0 - bh).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="' + Math.min(4, bh / 2).toFixed(1) + '"/>'; }
        if (k % 3 === 0) ticks += '<text class="wx-lx" x="' + C.clamp(x(k), 18, W - 18).toFixed(1) + '" y="' + (y0 + 20) + '" text-anchor="middle">' + (k === 0 ? '現在' : hourOf(H[k].t) + ' 時') + '</text>';
      }
      var popMax = H.reduce(function (m, o) { return Math.max(m, o.pop == null ? -1 : o.pop); }, -1);
      h += '<h3 class="wx-h3">接下來 24 小時<span>氣溫 °C</span></h3><div class="wx-chart" id="wx-chart"><svg viewBox="0 0 ' + W + ' ' + (y0 + 28) + '" role="img" aria-label="接下來 24 小時的氣溫與降雨機率，數字在下面的表格">' +
        '<line class="wx-grid" x1="14" x2="' + (W - 14) + '" y1="' + (PT + HT) + '" y2="' + (PT + HT) + '"/><path class="wx-line" d="' + d + '"/>' + lab +
        '<text class="wx-lt" x="14" y="' + (PT + HT + GAP - 8) + '">降雨機率' + (popMax < 0 ? '（這份資料沒有）' : popMax === 0 ? ' 0%' : ' 最高 ' + popMax + '%') + '</text><line class="wx-grid" x1="14" x2="' + (W - 14) + '" y1="' + y0 + '" y2="' + y0 + '"/>' + bars + ticks +
        '<line class="wx-cross" id="wx-cross" x1="0" x2="0" y1="' + PT + '" y2="' + y0 + '" visibility="hidden"/><circle class="wx-dot wx-hot" id="wx-hot" r="5" visibility="hidden"/></svg><p class="wx-tipline" id="wx-tipline">在圖上滑動可以看每個小時</p></div>';
      h += '<table class="wx-sr"><caption>逐時預報</caption><tr><th>時間</th><th>氣溫</th><th>降雨機率</th><th>天氣</th></tr>' + H.map(function (o) { return '<tr><td>' + C.hhmm(o.t, off) + '</td><td>' + Math.round(o.temp) + '°</td><td>' + (o.pop == null ? '' : o.pop + '%') + '</td><td>' + esc(C.wmoName(o.code)) + '</td></tr>'; }).join('') + '</table>';
    }
    if (i.daily.length) {
      var dlo = Infinity, dhi = -Infinity; i.daily.forEach(function (o) { dlo = Math.min(dlo, o.lo); dhi = Math.max(dhi, o.hi); }); var ds = Math.max(1, dhi - dlo), today = dayIx(Date.now());
      h += '<h3 class="wx-h3">未來 7 天<span>低 — 高 °C</span></h3><ul class="wx-days">' + i.daily.map(function (o) {
        var dx = dayIx(o.t + 12 * 36e5), l = (o.lo - dlo) / ds * 100, w = Math.max(6, (o.hi - o.lo) / ds * 100);
        return '<li><b>' + (dx === today ? '今天' : '週' + WD[((dx + 4) % 7 + 7) % 7]) + '</b><span class="wx-dn">' + esc(C.wmoName(o.code)) + '</span><span class="wx-dp">' + (o.pop == null || o.pop < 10 ? '' : o.pop + '%') + '</span><span class="wx-dlo wk-num">' + Math.round(o.lo) + '°</span><i class="wx-range"><i style="left:' + l.toFixed(1) + '%;width:' + Math.min(w, 100 - l).toFixed(1) + '%"></i></i><span class="wx-dhi wk-num">' + Math.round(o.hi) + '°</span></li>';
      }).join('') + '</ul><p class="wx-fine">百分比是那一天最高的降雨機率（10% 以上才列）。</p>';
    }
    return h;
  }
  function openForecast() {
    if (!info1) return;
    openSheet('forecast', '預報', forecastHtml(info1));
    var box = $('wx-chart'); if (!box) return;
    var H = info1.hourly.slice(0, 25), svg = box.querySelector('svg'), cross = $('wx-cross'), hot = $('wx-hot'), n = H.length, W = 640;
    var lo = Infinity, hi = -Infinity; H.forEach(function (o) { lo = Math.min(lo, o.temp); hi = Math.max(hi, o.temp); }); var span = Math.max(4, hi - lo);
    var at = function (e) {
      var r = svg.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * W, k = Math.round(C.clamp((px - 14) / ((W - 28) / (n - 1)), 0, n - 1)), o = H[k], x = 14 + k * (W - 28) / (n - 1), y = 26 + (1 - (o.temp - lo) / span) * 92 + 6;
      cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.setAttribute('visibility', 'visible'); hot.setAttribute('cx', x); hot.setAttribute('cy', y); hot.setAttribute('visibility', 'visible');
      txt('wx-tipline', (k === 0 ? '現在' : C.hhmm(o.t, info1.off)) + ' · ' + Math.round(o.temp) + '° · ' + C.wmoName(o.code) + (o.pop == null ? '' : ' · 降雨機率 ' + o.pop + '%'));
    };
    svg.addEventListener('pointermove', at); svg.addEventListener('pointerdown', at);
  }

  /* ───────── 選城市 ───────── */
  var citySlot = 1, searchT = 0, searchSeq = 0, query = null, found = [], sheetEpoch = 0;
  var locate = null, searchParked = false, searchCovered = false, searchAway = false;
  function searchActive() {
    return sheet === 'city' && !document.hidden && !searchParked && !searchCovered && !searchAway &&
      (window.WOS?.isCurrentProfile?.() ?? window.YWIdn?.isCurrent?.()) !== false;
  }
  function stopSearch() {
    ++searchSeq;
    clearTimeout(searchT);
    if (query) query.abort();
    query = null;
    found = [];
    var box = $('wx-results');
    if (box) { box.replaceChildren(); box.removeAttribute('aria-busy'); }
  }
  function suspendSearch() {
    if (sheet !== 'city') return;
    stopSearch();
    var box = $('wx-results');
    if (box && $('wx-q')?.value.trim()) box.textContent = '搜尋已暫停。按 Enter 再搜尋。';
  }
  function leaveWeather() { searchAway = true; suspendSearch(); }
  window.addEventListener('pagehide', leaveWeather);
  window.addEventListener('wos:discard', leaveWeather);
  window.addEventListener('pageshow', function () { searchAway = false; });
  window.addEventListener('wos:park', function () { searchParked = true; suspendSearch(); });
  window.addEventListener('wos:unpark', function () { searchParked = false; });
  window.addEventListener('wos:cover', function () { searchCovered = true; suspendSearch(); });
  window.addEventListener('wos:uncover', function () { searchCovered = false; });
  document.addEventListener('visibilitychange', function () { if (document.hidden) suspendSearch(); });
  function openCity(slot) {
    citySlot = slot || 1;
    openSheet('city', citySlot === 2 ? '第二座城市' : '選擇城市', '<div class="wx-cityp">' + (citySlot === 1 ? '<div class="wx-loc-panel" id="wx-loc-panel"></div>' : '') +
      '<input class="wk-input" id="wx-q" type="search" inputmode="search" enterkeyhint="search" autocomplete="off" placeholder="輸入城市名，例如 台北、Tokyo" aria-label="城市名">' +
      '<ul class="wx-results" id="wx-results" aria-live="polite"></ul>' +
      (citySlot === 1 ? '<button type="button" class="wk-btn-ghost wx-here" id="wx-auto" data-act="auto" hidden></button>' : '') + '</div>');
    if (citySlot === 1) { locate = window.YWLocatePanel.mount($('wx-loc-panel'), { onChange: renderAuto }); renderAuto(); }
    var q = $('wx-q');
    var composing = false;
    function queue(immediate) {
      stopSearch();
      var v = q.value.trim(), seq = searchSeq;
      if (!v || composing || !searchActive() || q !== $('wx-q')) return;
      if (immediate) search(v, seq);
      else searchT = setTimeout(function () { search(v, seq); }, 380);
    }
    q.addEventListener('compositionstart', function () { composing = true; stopSearch(); });
    q.addEventListener('compositionend', function () { composing = false; queue(false); });
    q.addEventListener('input', function (e) { if (!e.isComposing) queue(false); });
    q.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.isComposing && !composing && e.keyCode !== 229) {
        e.preventDefault();
        queue(true);
      }
    });
    // 第一座城市的抽屜最上面是自動定位：不先跳鍵盤把它推走
    if (citySlot === 2) requestAnimationFrame(function () {
      if (sheet === 'city' && q === $('wx-q')) try { q.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
    });
  }
  function search(v, seq) {
    var box = $('wx-results');
    function valid() {
      return seq === searchSeq && searchActive() && box === $('wx-results') && $('wx-q')?.value.trim() === v;
    }
    if (!box || !valid()) return;
    query = typeof AbortController === 'function' ? new AbortController() : null;
    box.setAttribute('aria-busy','true');
    box.innerHTML = '<li class="wx-fine">找找看…</li>';
    wx.search(v, {signal:query?.signal}).then(function (L) {
      if (!valid()) return;
      found = L;
      box.innerHTML = L.length ? L.map(function (c, k) { return '<li><button type="button" data-act="city" data-k="' + k + '"><b>' + esc(c.name) + '</b><span>' + esc([c.admin, c.country].filter(Boolean).join(' · ')) + '</span></button></li>'; }).join('') : '<li class="wx-fine">找不到這個地方，換個寫法試試（例如用英文或加上國家）。</li>';
    }, function (e) {
      if (!valid()) return;
      box.textContent = e?.limit ? '天氣服務查詢已達上限，請稍後再試。'
        : e?.name === 'AbortError' ? '搜尋已暫停。按 Enter 再搜尋。'
        : e?.name === 'TimeoutError' ? '地點搜尋逾時，按 Enter 重試。' : '連不上地點搜尋服務，請稍後再試。';
    }).finally(function () {
      if (seq !== searchSeq) return;
      query = null;
      box.removeAttribute('aria-busy');
    });
  }
  /* 自動定位開著、天氣也跟著走時，「依國家／地區」用不到，收起來 */
  function renderAuto() {
    var b = $('wx-auto'); if (!b) return;
    var a = C.regionCity(tzNow(), langsNow()), on = !!(cfg.city && cfg.city.auto);
    b.hidden = !a || !!(cfg.city && cfg.city.located);
    if (a) { b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.6 2.6 14.4 0 17M12 3.5c-2.6 2.6-2.6 14.4 0 17"/></svg>依國家／地區自動：' + esc(a.name) + (on ? '（目前）' : ''); }
  }
  /* 自動定位的設定變了（這一頁、別的頁面、或外層更新了位置） */
  function relocated() {
    if (!store || (window.WOS?.isCurrentProfile?.() ?? window.YWIdn?.isCurrent?.()) === false) return;
    cfg = store.cfg(); renderAuto(); renderRead();
  }
  /* 她自己選了城市：自動定位對天氣暫停，不關掉；位置照樣更新給有開放的 TA */
  function pin() {
    var L = host('YWLocate'), s = L && L.state();
    if (!s || !s.on || !s.follow) return false;
    L.follow(false); cfg = store.cfg();
    return true;
  }
  function chooseCity(c) {
    if (!c) return;
    if (citySlot === 2) { if (!setCfg({ city2: c, dual: true })) return; closeSheet(); renderDual(); if (b2) { b2.update({}); b2.refresh(true); } return; }
    if (!setCfg({ city: c, src: 'real' })) return;
    if (pin()) toast('天氣固定在「' + c.name + '」，自動定位對天氣暫停');
    closeSheet(); renderSrc();
    if (b1) { b1.update({}); b1.refresh(true); }
  }
  function tzNow() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } }
  function langsNow() { return (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language]).filter(Boolean); }
  // 回到「依國家／地區自動」：把自己選的城市清掉，設定會自動帶回地區的城市
  function useAuto() { if (!setCfg({ city: null, src: 'real' })) return; closeSheet(); renderSrc(); if (b1) { b1.update({}); b1.refresh(true); } }

  /* ───────── 天氣來源 ───────── */
  function renderSrc() {
    var bs = $('wx-src').querySelectorAll('button[data-v]'), k;
    for (k = 0; k < bs.length; k++) { var on = bs[k].dataset.v === cfg.src; bs[k].setAttribute('aria-checked', on ? 'true' : 'false'); bs[k].classList.toggle('on', on); }
    txt('wx-src-note', cfg.src === 'neon' ? '新霓市是餘溫裡的虛構城市。瓶子會跟著遊戲裡的時間與天氣，畫面上一律標示「虛構的城市」，不會顯示成真實氣象。' : '跟著你選的城市或自動定位走：天氣代碼、降水、風速、氣溫、日出日落和月相，都來自那一刻的資料。');
  }

  /* ───────── 設定 ───────── */
  function seg(id, label, cur, opts) { return '<div class="wx-row wx-col"><span class="wx-lab">' + label + '</span><div class="wk-seg" data-seg="' + id + '" data-wk-capsule role="radiogroup" aria-label="' + label + '">' + opts.map(function (o) { var on = String(cur) === String(o[0]); return '<button type="button" role="radio" data-v="' + o[0] + '" aria-checked="' + (on ? 'true' : 'false') + '"' + (on ? ' class="on"' : '') + '>' + o[1] + '</button>'; }).join('') + '</div></div>'; }
  function sw(id, title, sub, on) { return '<div class="wx-row"><div class="wx-txt"><b>' + title + '</b><span>' + sub + '</span></div><button type="button" class="wk-switch' + (on ? ' on' : '') + '" role="switch" data-sw="' + id + '" aria-checked="' + (on ? 'true' : 'false') + '" aria-label="' + title + '"></button></div>'; }
  function modeLine() { var s = b1 ? b1.stats() : null; if (!s) return ''; if (s.mode !== '3d') return '瓶子還沒載好'; return '現在用的是 ' + (s.tier === 'high' ? '高畫質' : '省電') + (s.frames > 30 ? '，每格大約 ' + s.avg.toFixed(1) + ' 毫秒' : '') + (lsGet('warmth.lowpower') === '1' && cfg.quality === 'auto' ? '（系統的省電模式開著，自動選了省電）' : ''); }
  function openSettings() {
    openSheet('settings', '設定', '<div class="wx-setp">' +
      seg('quality', '畫質', cfg.quality, [['auto', '自動'], ['high', '高'], ['eco', '省電']]) + '<p class="wx-fine" id="wx-mode">' + esc(modeLine()) + '</p>' +
      seg('reduce', '減少動態', String(cfg.reduce), [['auto', '跟隨系統'], ['true', '開'], ['false', '關']]) + '<p class="wx-fine">打開後瓶子幾乎靜止：不閃電、不搖晃，天氣只會慢慢換。</p>' +
      sw('sound', '環境音', '雨聲、風聲、鳥叫；現場合成，離開畫面就停', cfg.sound) + sw('clink', '敲擊聲', '點一下瓶子，玻璃清脆的一聲', cfg.clink) + sw('haptic', '觸感', '點和長按時輕輕震一下（裝置支援才有）', cfg.haptic) +
      sw('motion', '搖晃與傾斜', '用手機的動作感應：搖一搖、傾斜時水和雪會跟著動', cfg.motion) +
      seg('refresh', '更新頻率', cfg.refresh, C.REFRESH_CHOICES.map(function (m) { return [m, m + ' 分鐘']; })) + '<p class="wx-fine">打開這一頁和回到畫面時也會檢查；離開畫面時不會在背景更新。</p></div>');
  }
  function setSeg(id, v) {
    const patch = id === 'quality' ? {quality:v} : id === 'reduce' ?
      {reduce:v === 'true' ? true : v === 'false' ? false : 'auto'} : id === 'refresh' ? {refresh:+v} : null;
    if (!patch || !setCfg(patch)) return false;
    applyLook(); setTimeout(function () { txt('wx-mode', modeLine()); }, 900);
    return true;
  }
  function setSw(id, btn) {
    const epoch = sheetEpoch;
    var on = btn.getAttribute('aria-checked') !== 'true', done = function (v) {
      if (epoch !== sheetEpoch || !btn.isConnected || searchAway || searchParked || searchCovered) return;
      if (!setCfg({[id]:v})) return;
      btn.setAttribute('aria-checked', v ? 'true' : 'false'); btn.classList.toggle('on', v);
      applyLook(); if (id === 'motion' && b1) b1.motion(v);
    };
    if (id === 'sound' && on && window.WBAudio) window.WBAudio.unlock();
    if (id === 'motion' && on) {
      var DM = window.DeviceMotionEvent;
      if (!DM) { toast('這台裝置沒有動作感應'); return; }
      if (typeof DM.requestPermission === 'function') { DM.requestPermission().then(function (r) { if (r === 'granted') done(true); else toast('沒有拿到動作感應的允許'); }, function () { toast('沒有拿到動作感應的允許'); }); return; }
    }
    done(on);
  }

  /* ───────── 抽屜 ───────── */
  function openSheet(kind, title, html) {
    if (sheet === 'city') stopSearch();
    if (locate) { locate.destroy(); locate = null; }
    pendingShot = null;
    var epoch = ++sheetEpoch;
    sheet = kind; last['wx-sheet-t'] = null; txt('wx-sheet-t', title); $('wx-sheet-b').innerHTML = html; $('wx-sheet').dataset.kind = kind;
    show('wx-scrim', true); show('wx-sheet', true);
    requestAnimationFrame(function () { if (epoch !== sheetEpoch) return; $('wx-sheet').classList.add('on'); $('wx-scrim').classList.add('on'); });
    if (b1) b1.pause(); if (b2) b2.pause();
  }
  function closeSheet() {
    if (!sheet) return false;
    ++sheetEpoch; pendingShot = null;
    if (sheet === 'city') stopSearch();
    if (locate) { locate.destroy(); locate = null; }
    sheet = null; $('wx-sheet').classList.remove('on'); $('wx-scrim').classList.remove('on'); last['wx-tipline'] = null; last['wx-mode'] = null;
    setTimeout(function () { if (!sheet) { show('wx-sheet', false); show('wx-scrim', false); $('wx-sheet-b').innerHTML = ''; } }, 260);
    if (b1) b1.resume(); if (b2) b2.resume();
    return true;
  }

  /* ───────── 放到主畫面 ───────── */
  function toHome() {
    try {
      if (!activeProfile() || window.top.ywLock?.writable?.() === false) return toast('請回到目前的帳號再試一次');
      var raw = localStorage.getItem('warmth.home.widgets'), o = raw === null ? null : JSON.parse(raw);
      if (raw !== null && (o?.v !== 1 || !Array.isArray(o.list))) return toast('無法讀取桌面，已保留原檔');
      // The old default w3 is still in the file but never shown by WarmthDesk.
      if (o && o.list.some(w => w?.k === 'bottle' && w.id !== 'w3')) return toast('主畫面已經有天氣瓶了');
      var key = 'warmth.bottle.addhome', request = String(Date.now());
      localStorage.setItem(key, request);
      if (localStorage.getItem(key) !== request) return toast('這次沒存成功');
      toast('已送出加入請求，回到主畫面查看');
    } catch (e) { toast(e instanceof SyntaxError ? '無法讀取桌面，已保留原檔' : '這次沒存成功'); }
  }

  /* ───────── 接上按鈕 ───────── */
  function wire() {
    $('wx-back').addEventListener('click', function () { if (!closeSheet()) { if (WOS && WOS.back) WOS.back(); else history.back(); } });
    $('wx-set').addEventListener('click', openSettings);
    $('wx-sheet-x').addEventListener('click', closeSheet); $('wx-scrim').addEventListener('click', closeSheet);
    $('wx-place').addEventListener('click', function () { if (cfg.src === 'neon') { toast('新霓市是虛構的城市；要換城市請先切回「真實天氣」'); return; } openCity(1); });
    $('wx-pick').addEventListener('click', function () { openCity(1); });
    $('wx-status').addEventListener('click', function () { if (!b1 || cfg.src === 'neon' || !cfg.city) return; b1.refresh(true).then(function (i) { toast(i.status === 'live' ? '已經是最新的了' : i.err === 'limit' ? '天氣服務今天的查詢額度用完了' : '現在連不上天氣服務'); }); });
    $('wx-live').addEventListener('click', function () { if (b1) b1.preview(null); if (b2) b2.preview(null); });
    $('wx-chips').addEventListener('click', function (e) { var t = e.target.closest('button'); if (!t) return; if (t.id === 'wx-more') { moreChips = !moreChips; renderChips(); return; } if (t.dataset.s) preview(t.dataset.s); });
    $('wx-fc').addEventListener('click', openForecast); $('wx-keep').addEventListener('click', keep); $('wx-home').addEventListener('click', toHome);
    $('wx-shop').addEventListener('click', function (e) { var t = e.target.closest('button[data-skin]'); if (t) pickSkin(t.dataset.skin); });
    $('wx-biome').addEventListener('click', function (e) { var t = e.target.closest('button[data-v]'); if (!t) return; setCfg({ biome: t.dataset.v }); renderWorld(); applyLook(); renderShop(); });
    $('wx-res').addEventListener('click', function (e) { var t = e.target.closest('button[data-r]'); if (!t) return; var L = cfg.residents.slice(), k = L.indexOf(t.dataset.r); if (k >= 0) L.splice(k, 1); else L.push(t.dataset.r); setCfg({ residents: L }); renderWorld(); applyLook(); renderShop(); });
    $('wx-dual').addEventListener('click', function () { if (!cfg.dual && !cfg.city2) { openCity(2); return; } setCfg({ dual: !cfg.dual }); renderDual(); });
    $('wx-city2').addEventListener('click', function () { openCity(2); });
    $('wx-shots').addEventListener('click', function (e) { if (e.target.closest('[data-reload]')) return loadShots(); var t = e.target.closest('button[data-shot]'); if (t) openShot(t.dataset.shot); });
    $('wx-src').addEventListener('click', function (e) { var t = e.target.closest('button[data-v]'); if (!t) return; setCfg({ src: t.dataset.v }); renderSrc(); if (b1) { b1.preview(null); b1.update({}); } });
    $('wx-sheet-b').addEventListener('click', function (e) {
      var t = e.target.closest('button'); if (!t) return;
      var act = t.dataset.act;
      if (act === 'close') closeSheet(); else if (act === 'buy') buy(t); else if (act === 'city') chooseCity(found[+t.dataset.k]); else if (act === 'auto') useAuto();
      else if (act === 'del-shot') deleteShot(t);
      else if (act === 'replace' && sheet === 'replace' && pendingShot) saveShot(pendingShot.item,pendingShot.id);
      else if (t.dataset.sw) setSw(t.dataset.sw, t);
      else if (t.dataset.v && t.parentNode.dataset.seg && setSeg(t.parentNode.dataset.seg,t.dataset.v)) { var bs = t.parentNode.querySelectorAll('button[data-v]'), k; for (k = 0; k < bs.length; k++) { var on = bs[k] === t; bs[k].setAttribute('aria-checked', on ? 'true' : 'false'); bs[k].classList.toggle('on', on); } }
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });
    if (WOS) { var prev = WOS.handleBack; WOS.handleBack = function () { return closeSheet() || (prev ? prev.call(WOS) : false); }; }
    // 換了深淺色主題 → 縮圖和瓶子的玻璃跟著換
    try { new MutationObserver(function () { applyLook(); renderShop(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] }); } catch (e) { /* 略過 */ }
    // 別的頁面花了虹幣 → 餘額跟上
    window.addEventListener('storage', function (e) {
      if (e.key === 'warmth.coins') txt('wx-coins', '虹幣 ' + walletLabel());
      if (e.key === C.LOCATE_KEY || e.key === null) relocated();
      if (e.key !== C.CFG_KEY || (window.WOS?.isCurrentProfile?.() ?? window.YWIdn?.isCurrent?.()) === false) return;
      cfg = store.cfg(); renderShop(); renderDual(); renderWorld(); renderSrc();
    });
    window.addEventListener('yw:locate', relocated);
    setInterval(function () { if (!document.hidden && !sheet) renderRead(); }, 60e3);
  }

  WB.ready().then(function (core) {
    C = core; store = WB.store(); wx = WB.weather(); cfg = store.cfg(); let idb;
    try { idb = window.indexedDB; } catch { /* Unavailable storage only disables snapshots. */ }
    shots = C.makeShots(idb, activeProfile);
    window.addEventListener('wos:discard', () => { ++loadSeq; shots.close(); });
    document.addEventListener('visibilitychange', fillShop); window.addEventListener('wos:unpark', () => setTimeout(fillShop, 60));
    wire(); renderChips(); renderShop(); renderWorld(); renderSrc(); loadShots();
    return WB.mount($('wx-b1'), { interactive: true, sound: true, onView: function (i) { info1 = i; renderRead(); }, onMode: function (i) { if (i.mode === '3d') fillShop(); }, onLongPress: function () { openForecast(); } });
  }).then(function (h) {
    b1 = h; info1 = h.info(); renderDual(); renderRead();
    if (cfg.motion && window.DeviceMotionEvent && typeof window.DeviceMotionEvent.requestPermission !== 'function') h.motion(true);
    window.__wx = { b1: function () { return b1; }, b2: function () { return b2; } };   // 給自動測試看運作狀況用（不含任何資料）
  });
})();
