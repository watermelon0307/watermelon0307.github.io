/* 唱歌服務與「唱歌的聲音」（WARMTH OS · os/Sing.html，2026-12-12）
   ・沒有 #c：設定 › 連線與服務 › 唱歌服務——填網址、服務密碼，按「測試連線」。
   ・#c=角色id：角色設定 › 唱歌的聲音——上傳聲音樣本（或用 TA 現在的語音產生）→「開始練」看進度；或匯入現成的 RVC 模型；
     或從服務上已經有的聲音挑一個。上面仍然看得到服務有沒有連上。
   連線、白話錯誤、存放都在 sing-client.js（window.YWSingSvc）。玩家輸入的字（網址、名字、檔名、服務回來的訊息）一律當純文字（esc）。
   密碼只存在這台裝置；畫面上預設遮起來，不寫進 console。 */
(function () {
  'use strict';
  var W = window.WOS, S = window.YWSingSvc;
  var $ = function (s) { return document.querySelector(s); };
  var main = $('#main');
  if (!W || !S || !main) return;

  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var IC = {
    eye: 'M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 14.8a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6z',
    up: 'M12 16V4M7 9l5-5 5 5M5 20h14',
    wave: 'M3 12h2M7 8v8M11 5v14M15 9v6M19 7v10M21 12h0',
    x: 'M6 6l12 12M18 6L6 18',
    ok: 'M5 12.5l4.5 4.5L19 7.5',
    play: 'M8 5.5v13l10.5-6.5z',
    stop: 'M7 7h10v10H7z'
  };
  function svg(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }

  var toastT = 0;
  function toast(t) { var el = $('#toast'); if (!el) return; el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove('on'); }, 2600); }

  // ---------- 狀態 ----------
  var cid = (function () { var m = /(?:^|[#&])c=([^&]+)/.exec(location.hash || ''); try { return m ? decodeURIComponent(m[1]) : ''; } catch (e) { return ''; } })();
  var c0 = S.cfg();
  var st = {
    url: c0.url, token: c0.token, showTok: false, editSvc: !S.configured(),
    testing: false, h: null, hErr: '', hOk: false,
    ch: null, chErr: '',
    samples: [], sampleText: '', lang: 'zh', consent: false, genBusy: false,
    busy: '', up: 0, err: '',
    job: null, jobErr: '', waitCtl: null,
    pickNew: false, imp: { model: null, index: null }, srvVoices: null
  };

  // ---------- 畫面 ----------
  function render() {
    var h = '';
    h += svcCard();
    if (cid) h += voiceCard();
    else h += howCard();
    main.innerHTML = h;
    var t = $('#ttl');
    if (t) t.textContent = cid ? (st.ch ? st.ch.name + ' 唱歌的聲音' : '唱歌的聲音') : '唱歌服務';
  }

  function svcCard() {
    var h = '<h3 class="sec"><i></i>唱歌服務<b></b></h3>';
    if (!st.editSvc && S.configured()) {
      var host = ''; try { host = new URL(S.cfg().url).hostname; } catch (e) { host = ''; }
      var line = st.testing ? '正在連線…' : st.hOk ? '連上了 · ' + S.healthLine(st.h) : st.hErr ? st.hErr : '已設定 · ' + host;
      return h + '<div class="gc sg-st"><span class="sg-dot ' + (st.hOk ? 'ok' : st.hErr ? 'bad' : '') + '" aria-hidden="true"></span>' +
        '<span class="t"><b>' + esc(host || '唱歌服務') + '</b><small class="' + (st.hErr ? 'wrap' : '') + '">' + esc(line) + '</small></span>' +
        '<button type="button" class="btn sg-sm" data-act="edit-svc">修改</button></div>';
    }
    h += '<div class="gc form">';
    h += '<p class="lead">唱歌要靠<b>你自己架的唱歌服務</b>：一台有 NVIDIA 顯示卡的電腦（沒有顯示卡也能裝，但只能換聲、很慢、不能練聲音）。' +
      '歌、聲音樣本和練好的聲音都只在那台電腦上，不會經過餘溫的伺服器。</p>';
    h += '<label class="fld"><span>服務網址 <em>照 sudo warmth-sing url 給的填</em></span><span class="inp"><input id="fUrl" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://你的電腦.xxxx.ts.net/sing" value="' + esc(st.url) + '"></span></label>';
    h += '<label class="fld"><span>服務密碼 <em>只存在這台手機</em></span><span class="inp has-eye"><input id="fTok" type="' + (st.showTok ? 'text' : 'password') + '" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="安裝時設定的那一組" value="' + esc(st.token) + '">' +
      '<button type="button" class="eye" data-act="eye" aria-label="' + (st.showTok ? '把密碼遮起來' : '顯示密碼') + '" aria-pressed="' + (st.showTok ? 'true' : 'false') + '">' + svg(IC.eye) + '</button></span></label>';
    if (st.testing) h += '<div class="result wait" role="status">正在連線…</div>';
    else if (st.hOk) h += '<div class="result ok" role="status">連上了！<small>' + esc(S.healthLine(st.h)) + '</small>' + notes() + '</div>';
    else if (st.hErr) h += '<div class="result bad" role="alert">' + esc(st.hErr) + '</div>';
    h += '<div class="row2"><button type="button" class="btn" data-act="test"' + (st.testing ? ' disabled' : '') + '>測試連線</button>' +
      '<button type="button" class="btn p" data-act="save-svc"' + (st.testing ? ' disabled' : '') + '>儲存</button></div>';
    if (S.configured()) h += '<div class="sg-links"><button type="button" class="lnk" data-act="clear-svc">清除這台手機上的設定</button></div>';
    h += '</div>';
    h += '<p class="note">密碼跟 API 金鑰一樣只存在這台手機：不會上傳到餘溫的伺服器、不會跟著雲端存檔走，換手機要重新填。</p>';
    return h;
  }
  function notes() {
    var n = st.h && Array.isArray(st.h.notes) ? st.h.notes.slice(0, 3) : [];
    return n.length ? '<ul class="sg-notes">' + n.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '';
  }

  function howCard() {
    return '<h3 class="sec"><i></i>怎麼開始<b></b></h3><div class="gc sg-how">' +
      '<ol><li>在有顯示卡的電腦上貼一行安裝指令（Linux 或 Windows 的 WSL2），它會幫你裝好、設定密碼、接上 Tailscale。</li>' +
      '<li>把它給的網址和密碼填在上面，按「測試連線」。</li>' +
      '<li>到角色設定 → <b>唱歌的聲音</b>，幫 TA 練一個聲音（或匯入現成的模型）。</li>' +
      '<li>在聊天室按 ＋ → <b>請 TA 唱歌</b>，選一首歌。</li></ol>' +
      '<a class="btn block" href="' + esc(S.DOC) + '" target="_blank" rel="noopener noreferrer">看完整的安裝說明</a></div>' +
      '<p class="note">只用你有權使用的聲音：不要拿真人歌手、網紅或別人的聲音來練。</p>';
  }

  function voiceCard() {
    var h = '';
    if (!W.live) return '<div class="gc sg-empty">請從 WARMTH OS 主畫面打開完整 App，才能設定角色唱歌的聲音。</div>';
    if (st.chErr) return '<div class="gc sg-empty">' + esc(st.chErr) + '</div>';
    if (!st.ch) return '<p class="loading">讀取中</p>';
    var name = st.ch.name, v = S.voiceOf(cid);
    h += '<h3 class="sec"><i></i>' + esc(name) + ' 唱歌的聲音<b></b></h3>';
    h += '<div class="sg-rights" role="note"><b>只用你有權使用的聲音</b>（不要拿真人歌手或別人的聲音）。練出來的聲音只用來陪你，不要拿去冒充別人。</div>';

    // 目前的聲音
    h += '<div class="gc sg-cur">';
    if (v && v.state === 'training') {
      var j = st.job, pct = j ? Math.max(1, Math.round(j.pct || 0)) : 0;
      h += '<div class="sg-curh"><span class="sg-dot run" aria-hidden="true"></span><span class="t"><b>正在練 ' + esc(name) + ' 的聲音</b><small id="tline">' + esc(j ? S.jobLine(j) : st.jobErr || '連線中…') + '</small></span><b class="sg-pct" id="tpct">' + (j ? pct + '%' : '') + '</b></div>';
      h += '<div class="sg-bar" role="progressbar" aria-label="練習進度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><i id="tbar" style="width:' + pct + '%"></i></div>';
      h += '<p class="sg-small">有顯示卡的話大約 40～100 分鐘。可以先離開這一頁，練好了回來就看得到；練的時候那台電腦不要關機。</p>';
      h += '<div class="row2"><button type="button" class="btn bad" data-act="cancel-train">取消練習</button></div>';
    } else if (v && v.state === 'ready') {
      h += '<div class="sg-curh"><span class="sg-dot ok" aria-hidden="true"></span><span class="t"><b>' + esc(v.name || '唱歌的聲音') + '</b><small>' + (v.how === 'import' ? '匯入的模型' : v.how === 'pick' ? '從服務上挑的' : '自己練的') + ' · 在聊天室按 ＋ →「請 TA 唱歌」</small></span></div>';
      h += '<div class="row2"><button type="button" class="btn" data-act="pick-new">' + (st.pickNew ? '先不要換' : '換一個聲音') + '</button><button type="button" class="btn" data-act="unlink">不用這個聲音</button></div>';
    } else if (v && v.state === 'error') {
      h += '<div class="sg-curh"><span class="sg-dot bad" aria-hidden="true"></span><span class="t"><b>上次沒有練成功</b><small class="wrap">' + esc(v.err || '原因不明') + '</small></span></div>';
    } else {
      h += '<div class="sg-curh"><span class="sg-dot" aria-hidden="true"></span><span class="t"><b>' + esc(name) + ' 還沒有唱歌的聲音</b><small class="wrap">用下面任一種方法給 TA 一個聲音，之後就能請 TA 唱歌。</small></span></div>';
    }
    h += '</div>';

    var showOpts = !(v && (v.state === 'training' || (v.state === 'ready' && !st.pickNew)));
    if (!showOpts) return h;
    if (!S.configured()) return h + '<div class="result bad">先在上面填好唱歌服務的網址和密碼。</div>';

    var canTrain = !st.h || st.h.can_train !== false;
    // 方法一：練一個
    h += '<h3 class="sec"><i></i>練一個新的聲音<b></b></h3><div class="gc form">';
    h += '<p class="lead">給 10 秒～1 分鐘<b>只有 TA 一個人在說話、沒有背景音樂</b>的聲音。服務會用 VoxCPM 模仿這個聲音念大約 10 分鐘的句子，再用這些練出 RVC 唱歌模型。</p>';
    if (!canTrain) h += '<div class="result bad">這台唱歌服務不能練聲音（沒有 NVIDIA 顯示卡，或模型沒裝好）。可以用下面的「匯入現成的模型」。</div>';
    h += '<div class="sg-pick"><label class="btn"><input type="file" id="fSamp" accept="audio/*,.wav,.mp3,.m4a,.flac,.ogg" multiple hidden>' + svg(IC.up) + '上傳聲音樣本</label>' +
      '<button type="button" class="btn" data-act="gen"' + (st.genBusy ? ' disabled' : '') + '>' + svg(IC.wave) + (st.genBusy ? '產生中…' : '用 TA 的語音產生') + '</button></div>';
    if (st.samples.length) {
      var tot = st.samples.reduce(function (a, s) { return a + (s.sec || 0); }, 0);
      h += '<ul class="sg-files">' + st.samples.map(function (s, i) {
        return '<li><span class="t"><b>' + esc(s.name) + '</b><small>' + (s.gen ? 'TA 現在的語音 · ' : '') + (s.sec ? s.sec.toFixed(1) + ' 秒 · ' : '') + Math.max(1, Math.round(s.blob.size / 1024)) + ' KB</small></span>' +
          '<button type="button" class="sg-x" data-act="rm-samp" data-i="' + i + '" aria-label="拿掉 ' + esc(s.name) + '">' + svg(IC.x) + '</button></li>';
      }).join('') + '</ul>';
      if (tot && tot < 3) h += '<p class="sg-warn">樣本太短了：加起來至少要 3 秒，建議 10～30 秒。</p>';
    }
    h += '<label class="fld"><span>第一段樣本裡說的話 <em>選填，填了會更像</em></span><textarea id="fText" rows="2" maxlength="300" placeholder="例如：今天的風有點涼……">' + esc(st.sampleText) + '</textarea></label>';
    h += '<label class="fld"><span>練習時念的語言</span><span class="sg-seg" role="radiogroup">' + [['zh', '中文'], ['en', 'English'], ['ja', '日本語']].map(function (x) {
      return '<button type="button" role="radio" aria-checked="' + (st.lang === x[0]) + '" class="' + (st.lang === x[0] ? 'on' : '') + '" data-act="lang" data-v="' + x[0] + '">' + x[1] + '</button>';
    }).join('') + '</span></label>';
    h += consentBox();
    if (st.busy === 'train') h += upLine('上傳樣本');
    h += '<button type="button" class="btn p block sg-go" data-act="train"' + (!canTrain || !st.samples.length || !st.consent || st.busy ? ' disabled' : '') + '>開始練</button>';
    if (st.err && st.errAt === 'train') h += '<div class="result bad" role="alert">' + esc(st.err) + '</div>';
    h += '</div>';

    // 方法二：匯入
    h += '<h3 class="sec"><i></i>匯入現成的模型<b></b></h3><div class="gc form">';
    h += '<p class="lead">已經有 RVC 模型的話：<b>.pth</b>（必要）和 <b>.index</b>（選填，有的話更像）。只匯入你信得過來源的檔案。</p>';
    h += '<div class="sg-pick"><label class="btn"><input type="file" id="fPth" accept=".pth" hidden>' + svg(IC.up) + (st.imp.model ? esc(st.imp.model.name) : '選 .pth') + '</label>' +
      '<label class="btn"><input type="file" id="fIdx" accept=".index" hidden>' + svg(IC.up) + (st.imp.index ? esc(st.imp.index.name) : '選 .index（選填）') + '</label></div>';
    if (!st.samples.length) h += consentBox('2');
    if (st.busy === 'import') h += upLine('上傳模型');
    h += '<button type="button" class="btn p block sg-go" data-act="import"' + (!st.imp.model || !st.consent || st.busy ? ' disabled' : '') + '>匯入</button>';
    if (st.err && st.errAt === 'import') h += '<div class="result bad" role="alert">' + esc(st.err) + '</div>';
    h += '</div>';

    // 方法三：服務上已經有的
    var list = (st.srvVoices || []).filter(function (x) { return x.state === 'ready'; });
    if (list.length) {
      h += '<h3 class="sec"><i></i>服務上已經有的聲音<b></b></h3><div class="gc sg-list">' + list.map(function (x) {
        return '<div class="sg-li"><span class="t"><b>' + esc(x.name || '未命名的聲音') + '</b><small>' + (x.source === 'import' ? '匯入的' : '練的') + (x.engine === 'sovits' ? ' · so-vits' : '') + '</small></span>' +
          '<button type="button" class="btn sg-sm" data-act="use" data-id="' + esc(x.id) + '">給 TA 用</button></div>';
      }).join('') + '</div>';
    }
    return h;
  }
  function consentBox(n) {
    return '<label class="sg-ok"><input type="checkbox" data-act="consent"' + (st.consent ? ' checked' : '') + (n ? ' id="fOk' + n + '"' : ' id="fOk"') + '><span>我確認這是<b>我有權使用的聲音</b>：不是真人歌手、網紅或其他人的聲音（除非對方同意）。</span></label>';
  }
  function upLine(what) {
    var p = Math.round(st.up * 100);
    return '<div class="sg-upl"><span id="uline">' + what + ' ' + p + '%</span><span class="sg-bar"><i id="ubar" style="width:' + p + '%"></i></span></div>';
  }

  // ---------- 動作 ----------
  function readForm() {
    var u = $('#fUrl'), t = $('#fTok'), tx = $('#fText');
    if (u) st.url = u.value; if (t) st.token = t.value; if (tx) st.sampleText = tx.value;
  }
  function test(saveToo) {
    readForm();
    var c = { url: S.normURL(st.url), token: String(st.token || '').trim() };
    if (!c.url) { st.hErr = '先填服務網址（像 https://你的電腦.xxxx.ts.net/sing）。'; st.hOk = false; render(); return Promise.resolve(false); }
    if (!c.token) { st.hErr = '先填服務密碼。'; st.hOk = false; render(); return Promise.resolve(false); }
    st.testing = true; st.hErr = ''; st.hOk = false; render();
    return S.health(c).then(function (h) {
      st.testing = false; st.h = h; st.hOk = true; st.url = c.url;
      if (saveToo) { S.save(c.url, c.token); st.editSvc = false; toast('存好了，連得上'); }
      render(); afterSvc(); return true;
    }, function (e) {
      st.testing = false; st.hErr = e.message; render(); return false;
    });
  }
  function afterSvc() { if (cid && S.configured()) loadSrvVoices(); }
  function loadSrvVoices() {
    S.req('/voices', { timeout: 15000 }).then(function (r) { st.srvVoices = r && Array.isArray(r.voices) ? r.voices : []; render(); }, function () { /* 連不上就不顯示 */ });
  }

  function addFiles(files) {
    Array.prototype.slice.call(files || []).forEach(function (f) {
      if (st.samples.length >= 12) return;
      if (f.size > 30 * 1024 * 1024) { toast('「' + f.name + '」太大了（一段最多 30MB）'); return; }
      var s = { name: f.name, blob: f, sec: 0 };
      st.samples.push(s);
      durOf(f).then(function (d) { s.sec = d; render(); });
    });
    render();
  }
  function durOf(blob) {
    return new Promise(function (res) {
      var a = document.createElement('audio'), u = URL.createObjectURL(blob), t = setTimeout(function () { done(0); }, 6000);
      function done(v) { clearTimeout(t); URL.revokeObjectURL(u); res(isFinite(v) ? v : 0); }
      a.preload = 'metadata'; a.onloadedmetadata = function () { done(a.duration); }; a.onerror = function () { done(0); }; a.src = u;
    });
  }

  // 用 TA 現在的語音念三句當樣本（角色要有雲端聲音；瀏覽器內建的聲音錄不下來）
  var GEN_LINES = {
    zh: ['今天的風有點涼，我把窗戶關小了一點。你那邊呢？記得多穿一件外套。', '我剛剛在想，如果我們一起去海邊，要先看日出，還是先找一家早餐店。', '其實我很喜歡聽你說話，不管是開心的事，還是有點累的事，都可以慢慢說給我聽。'],
    en: ['The wind is a little cold today, so I closed the window halfway. How about you?', 'I was just wondering, if we went to the beach together, would we watch the sunrise first?', 'I really like listening to you, whether it is a happy story or a tiring one.'],
    ja: ['今日は風が少し冷たいから、窓をちょっとだけ閉めたよ。そっちはどう？', 'もし一緒に海へ行ったら、先に日の出を見る？それとも朝ごはんのお店を探す？', '君の話を聞くのが好きなんだ。楽しいことでも、疲れたことでも、ゆっくり話してね。']
  };
  function gen() {
    if (st.genBusy || !W.host || !W.host.fetch) return;
    st.genBusy = true; st.err = ''; render();
    var lines = GEN_LINES[st.lang] || GEN_LINES.zh, got = [];
    var one = function (i) {
      if (i >= lines.length) return Promise.resolve();
      return Promise.resolve(W.host.fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ characterId: cid, text: lines[i] }) })).then(function (r) {
        if (r.status === 204) throw new Error('TA 現在用的是瀏覽器內建的聲音（或還沒選聲音），沒辦法拿來當樣本。先到「聲音與通話」幫 TA 選一個雲端聲音，或直接上傳一段錄音。');
        var ct = r.headers.get('content-type') || '';
        if (!r.ok || !/^audio\//.test(ct)) return r.text().then(function (t) { var d = null; try { d = JSON.parse(t); } catch (e) { d = null; } throw new Error('沒辦法用 TA 的語音念：' + ((d && d.error) || '語音服務沒有回應')); });
        return r.blob().then(function (b) {
          var ext = /mpeg|mp3/.test(ct) ? 'mp3' : /wav/.test(ct) ? 'wav' : /ogg/.test(ct) ? 'ogg' : /mp4|m4a|aac/.test(ct) ? 'm4a' : 'webm';
          got.push({ name: 'TA 的聲音 ' + (i + 1) + '.' + ext, blob: new File([b], 'ta-' + (i + 1) + '.' + ext, { type: ct }), sec: 0, gen: true, text: lines[i] });
          return one(i + 1);
        });
      });
    };
    one(0).then(function () {
      st.genBusy = false;
      // 產生的放最前面：第一段的字就是念的那句，填進「樣本裡說的話」
      st.samples = got.concat(st.samples.filter(function (s) { return !s.gen; })).slice(0, 12);
      if (got[0]) st.sampleText = got[0].text;
      got.forEach(function (s) { durOf(s.blob).then(function (d) { s.sec = d; render(); }); });
      toast('產生了 ' + got.length + ' 段 TA 的聲音');
      render();
    }, function (e) { st.genBusy = false; st.err = e.message; st.errAt = 'train'; render(); });
  }

  function train() {
    readForm();
    if (!st.samples.length || !st.consent || st.busy) return;
    var fd = new FormData();
    fd.append('name', (st.ch ? st.ch.name : 'TA') + ' 的聲音');
    st.samples.forEach(function (s, i) { fd.append('samples', s.blob, s.blob.name || ('sample-' + i + '.wav')); });
    if (st.sampleText.trim()) fd.append('sample_text', st.sampleText.trim().slice(0, 300));
    fd.append('lang', st.lang);
    fd.append('consent', 'yes');
    st.busy = 'train'; st.up = 0; st.err = ''; render();
    S.req('/voices/train', { body: fd, onUp: function (p) { st.up = p; var l = $('#uline'), b = $('#ubar'); if (l) l.textContent = '上傳樣本 ' + Math.round(p * 100) + '%'; if (b) b.style.width = Math.round(p * 100) + '%'; } }).then(function (r) {
      st.busy = ''; st.samples = []; st.pickNew = false;
      S.setVoice(cid, { id: r.voice_id, name: (st.ch ? st.ch.name : 'TA') + ' 的聲音', state: 'training', job: r.job_id, how: 'train' });
      st.job = r.job; render(); follow();
    }, function (e) { st.busy = ''; st.err = e.message; st.errAt = 'train'; render(); });
  }
  function follow() {
    var v = S.voiceOf(cid);
    if (!v || v.state !== 'training' || !v.job || st.waitCtl) return;
    var ctl = st.waitCtl = new AbortController();
    S.wait(v.job, function (j, err) {
      if (err) { st.jobErr = '暫時連不到唱歌服務，等一下會再試（工作還在那台電腦上跑）'; paintJob(); return; }
      st.job = j; st.jobErr = ''; paintJob();
    }, ctl.signal, function () { return document.hidden ? 15000 : 2500; }).then(function (j) {
      st.waitCtl = null;
      var cur = S.voiceOf(cid);
      if (!cur || cur.job !== v.job) return;
      if (j.state === 'done') { S.setVoice(cid, Object.assign({}, cur, { state: 'ready', err: '' })); toast('練好了！現在可以請 TA 唱歌了'); }
      else if (j.state === 'canceled') { S.setVoice(cid, null); S.req('/voices/' + encodeURIComponent(v.id), { method: 'DELETE' }).catch(function () {}); }
      else S.setVoice(cid, Object.assign({}, cur, { state: 'error', err: j.error || '練習失敗了' }));
      st.job = null; render();
    }, function (e) {
      st.waitCtl = null;
      if (e.code === 'abort') return;
      if (e.code === 'notfound') { var cur = S.voiceOf(cid); if (cur) S.setVoice(cid, Object.assign({}, cur, { state: 'error', err: '唱歌服務上找不到這次練習（可能換了服務、或服務重裝過）。請再練一次。' })); render(); return; }
      st.jobErr = e.message; paintJob();
    });
  }
  function paintJob() {
    var j = st.job, l = $('#tline'), p = $('#tpct'), b = $('#tbar');
    if (!l) { render(); return; }
    var pct = j ? Math.max(1, Math.round(j.pct || 0)) : 0;
    l.textContent = st.jobErr || (j ? S.jobLine(j) : '');
    if (p) p.textContent = j ? pct + '%' : '';
    if (b) { b.style.width = pct + '%'; if (b.parentNode) b.parentNode.setAttribute('aria-valuenow', String(pct)); }
  }
  function cancelTrain() {
    var v = S.voiceOf(cid);
    if (!v || !v.job) return;
    if (!window.confirm('要取消練習嗎？已經練的部分會丟掉。')) return;
    S.cancel(v.job).then(function () { toast('取消了'); }, function (e) {
      if (e.code === 'notfound') { S.setVoice(cid, null); if (st.waitCtl) st.waitCtl.abort(); render(); return; }
      toast(e.message);
    });
  }

  function doImport() {
    if (!st.imp.model || !st.consent || st.busy) return;
    var fd = new FormData();
    fd.append('name', (st.ch ? st.ch.name : 'TA') + ' 的聲音（匯入）');
    fd.append('engine', 'rvc');
    fd.append('model', st.imp.model, st.imp.model.name);
    if (st.imp.index) fd.append('index', st.imp.index, st.imp.index.name);
    st.busy = 'import'; st.up = 0; st.err = ''; render();
    S.req('/voices/import', { body: fd, onUp: function (p) { var l = $('#uline'), b = $('#ubar'); if (l) l.textContent = '上傳模型 ' + Math.round(p * 100) + '%'; if (b) b.style.width = Math.round(p * 100) + '%'; } }).then(function (r) {
      var vo = r && r.voice;
      st.busy = ''; st.imp = { model: null, index: null }; st.pickNew = false;
      if (!vo || !vo.id) { st.err = '唱歌服務沒有回傳聲音的編號'; st.errAt = 'import'; render(); return; }
      S.setVoice(cid, { id: vo.id, name: vo.name || '匯入的聲音', state: 'ready', how: 'import' });
      toast('匯入好了'); render();
    }, function (e) { st.busy = ''; st.err = e.message; st.errAt = 'import'; render(); });
  }

  main.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-act]');
    if (!b || !main.contains(b) || b.disabled) return;
    var a = b.getAttribute('data-act');
    if (a === 'consent') return;   // 勾選框交給 change
    if (a === 'eye') { readForm(); st.showTok = !st.showTok; render(); var t = $('#fTok'); if (t) t.focus(); return; }
    if (a === 'test') { test(false); return; }
    if (a === 'save-svc') { test(true).then(function (ok) { if (!ok && st.hErr) { readForm(); var c = { url: S.normURL(st.url), token: String(st.token || '').trim() }; if (c.url && c.token && !S.urlProblem(c.url)) { S.save(c.url, c.token); st.editSvc = false; toast('先存起來了（現在連不上，之後再測試）'); render(); } } }); return; }
    if (a === 'edit-svc') { st.editSvc = true; var c = S.cfg(); st.url = c.url; st.token = c.token; render(); return; }
    if (a === 'clear-svc') { if (!window.confirm('要清除這台手機上的唱歌服務網址和密碼嗎？（那台電腦上的服務和聲音不會被刪掉）')) return; S.save('', ''); st.url = ''; st.token = ''; st.hOk = false; st.hErr = ''; st.h = null; st.editSvc = true; render(); return; }
    if (a === 'gen') { readForm(); gen(); return; }
    if (a === 'rm-samp') { readForm(); st.samples.splice(+b.getAttribute('data-i') || 0, 1); render(); return; }
    if (a === 'lang') { readForm(); st.lang = b.getAttribute('data-v') || 'zh'; render(); return; }
    if (a === 'train') { train(); return; }
    if (a === 'import') { readForm(); doImport(); return; }
    if (a === 'cancel-train') { cancelTrain(); return; }
    if (a === 'pick-new') { readForm(); st.pickNew = !st.pickNew; render(); if (st.pickNew && !st.srvVoices) loadSrvVoices(); return; }
    if (a === 'unlink') { if (!window.confirm('TA 不用這個聲音了嗎？（聲音還留在唱歌服務上，之後可以再挑回來）')) return; S.setVoice(cid, null); st.pickNew = false; render(); loadSrvVoices(); return; }
    if (a === 'use') {
      var id = b.getAttribute('data-id'), x = (st.srvVoices || []).filter(function (y) { return y.id === id; })[0];
      if (!x) return;
      S.setVoice(cid, { id: x.id, name: x.name || '唱歌的聲音', state: 'ready', how: 'pick' }); st.pickNew = false; toast('好了，TA 會用這個聲音唱'); render();
    }
  });
  main.addEventListener('change', function (e) {
    var t = e.target;
    if (!t) return;
    if (t.getAttribute('data-act') === 'consent') { readForm(); st.consent = !!t.checked; render(); return; }
    if (t.id === 'fSamp') { readForm(); addFiles(t.files); t.value = ''; return; }
    if (t.id === 'fPth' || t.id === 'fIdx') {
      readForm();
      var f = t.files && t.files[0];
      if (f) {
        var ok = t.id === 'fPth' ? /\.pth$/i.test(f.name) : /\.index$/i.test(f.name);
        if (!ok) toast(t.id === 'fPth' ? '要選 .pth 結尾的檔案' : '要選 .index 結尾的檔案');
        else st.imp[t.id === 'fPth' ? 'model' : 'index'] = f;
      }
      t.value = ''; render();
    }
  });
  main.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target && (e.target.id === 'fUrl' || e.target.id === 'fTok')) { e.preventDefault(); test(true); } });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-act="back"]');
    if (!b) return;
    e.preventDefault();
    if (st.waitCtl) st.waitCtl.abort();
    W.back();
  });

  // ---------- 開始 ----------
  render();
  if (S.configured()) {
    st.testing = true; render();
    S.health().then(function (h) { st.testing = false; st.h = h; st.hOk = true; render(); afterSvc(); follow(); }, function (e) { st.testing = false; st.hErr = e.message; render(); follow(); });
  }
  if (cid) {
    if (!W.live) render();
    else W.api('/api/characters/' + encodeURIComponent(cid)).then(function (c) {
      st.ch = c && c.id ? c : null; if (!st.ch) st.chErr = '找不到這位角色';
      render();
    }, function () { st.chErr = '找不到這位角色（可能已經刪掉了）'; render(); });
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && cid) follow(); });
  // 同一頁換了角色（外殼重用這一頁、只改 #c=）：重新開一次，不把上一位的狀態帶過去
  window.addEventListener('hashchange', function () {
    var m = /(?:^|[#&])c=([^&]+)/.exec(location.hash || ''), n = '';
    try { n = m ? decodeURIComponent(m[1]) : ''; } catch (e) { n = ''; }
    if (n !== cid) { if (st.waitCtl) st.waitCtl.abort(); location.reload(); }
  });
})();
