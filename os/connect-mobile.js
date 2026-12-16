// Mobile shortcuts share the existing device vault, gateway and tool approval UI.
'use strict';
window.WarmthMobileTools = function ({ M, esc, live, openSheet, sheetOpen, openServer, testServer, paint, toast }) {
  const entries = new Map([
    ['baidu', {
      title: '百度地圖', hint: '用個人 AK 查地點、路線、天氣與路況。', action: '連接地圖',
    }],
    ['wechat-moments', {
      title: '微信朋友圈', hint: '寫好草稿，複製或分享至微信後自行發佈。', action: '寫朋友圈',
      tools: ['send_moments'], port: 8804,
    }],
    ['xiaohongshu', {
      title: '小紅書', hint: 'xpzouying 版，需自己的服務與掃碼登入。', action: '連接個人服務',
      tools: ['check_login_status','get_login_qrcode','search_feeds'], port: 8807,
    }],
  ]);
  const find = id => M.servers().find(s => id === 'baidu' ? M.baidu.is(s) :
    s.marketId === id && s.via === 'direct' && s.authType === 'bearer' && /^https:\/\//.test(s.url));
  function panel(id) {
    const item = entries.get(id);
    if (!item) return '';
    const s = find(id);
    const action = id === 'wechat-moments' || !s ? item.action :
      !s.on ? '已停用 · 管理' : live(s) ? '打開工具' : '重新連接';
    return '<div class="cn-reader"><div><b>' + item.title + '</b><p>' + item.hint + '</p></div>' +
      '<button type="button" class="cn-mini go" data-a="mobile-tool" data-id="' + id + '">' + action + '</button></div>';
  }
  function moments() {
    let plugin, nav = navigator;
    try {
      plugin = window.top.Capacitor?.Plugins?.Share;
      if (window.top.navigator.share) nav = window.top.navigator;
    } catch { /* sandboxed frame */ }
    const share = plugin?.share ? text => plugin.share({text}) :
      nav.share ? text => nav.share({text}) : null;
    openSheet('<h3 class="cn-sh3">微信朋友圈</h3>' +
      '<p class="cn-p">草稿只保留到關閉面板。請在微信核對內容和可見範圍，再自行發佈。分享選單沒有朋友圈時，複製後到微信貼上。</p>' +
      '<div class="cn-form" id="cn-moments"><label>貼文草稿<textarea rows="5" maxlength="10000" placeholder="寫下想分享的事…" autocomplete="off"></textarea></label>' +
      '<div class="cn-acts"><button class="cn-btn" type="button" id="cn-copy">複製草稿</button>' +
      (share ? '<button class="cn-btn ghost" type="button" id="cn-share">系統分享</button>' : '') +
      '</div><p role="status" aria-live="polite" class="cn-note"></p></div>' +
      '<button class="cn-link" type="button" data-a="mobile-bridge" data-id="wechat-moments">進階 · 使用自己的 Mac 微信橋接器 ↗</button>', '微信朋友圈');
    const form = document.getElementById('cn-moments');
    const input = form.querySelector('textarea'), status = form.querySelector('[role=status]');
    const copy = form.querySelector('#cn-copy'), send = form.querySelector('#cn-share');
    input.oninput = () => {
      copy.disabled = !input.value.trim();
      if (send) send.disabled = copy.disabled;
      status.textContent = '';
    };
    input.oninput();
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(input.value);
        status.textContent = '已複製，可到微信朋友圈貼上。';
      } catch {
        input.focus(); input.select();
        status.textContent = '請長按選取的草稿並選「複製」。';
      }
    };
    if (send) send.onclick = async () => {
      status.textContent = '';
      try {
        await share(input.value);
        status.textContent = '請到微信確認發佈狀態。';
      } catch (e) {
        status.textContent = e.name === 'AbortError' ? '已取消分享' : '未能分享，請複製草稿後到微信貼上。';
      }
    };
  }
  // The bearer is only sent directly to the HTTPS endpoint the user enters.
  // Localhost on a phone is the phone itself. Never expose the upstream cookie service.
  function bridgeURL(value) {
    let u;
    try { u = new URL(value.trim()); } catch { /* give the same actionable error below */ }
    if (!u || u.protocol !== 'https:' || u.username || u.password || u.search || u.hash ||
        !/^\/(?:mcp\/?)?$/.test(u.pathname) || !/\.[a-z]{2,}$/i.test(u.hostname) ||
        /(^|\.)(localhost|local|internal)$/i.test(u.hostname))
      throw Error('請填自己的 HTTPS 橋接器網域，不含金鑰或查詢參數。手機無法連到電腦的 localhost。');
    return u.origin + '/mcp';
  }
  async function requireAuth(url, signal) {
    const ctrl = new AbortController(), abort = () => ctrl.abort();
    signal.addEventListener('abort', abort, {once:true});
    const timeout = setTimeout(abort, 10000);
    let r;
    try {
      r = await fetch(url, {method:'GET', credentials:'omit', redirect:'error', cache:'no-store',
        referrerPolicy:'no-referrer', signal:ctrl.signal});
    } catch {
      throw Error('無法連到個人橋接器。請檢查 HTTPS、服務狀態和允許的餘溫來源。');
    } finally {
      clearTimeout(timeout);
      signal.removeEventListener('abort', abort);
    }
    if (r.status !== 401) throw Error('橋接器未要求 Token 或網址不符。請檢查個人服務的驗證設定，尚未送出金鑰。');
  }
  function connect(id, old) {
    const item = entries.get(id), map = id === 'baidu';
    const heading = map ? '百度地圖 · 官方 MCP' : item.title + ' · 個人橋接器';
    const ctrl = new AbortController();
    const account = map ? '個人服務端 AK' : '橋接器 Token';
    const intro = map ?
      '<p class="cn-p">在百度地圖開放平台開通 MCP，貼上自己的服務端 AK。查詢經餘溫後端轉送，可能消耗百度額度。取得工具清單後，首次查詢才能確認 AK 有效。</p>' +
      '<a class="cn-link" target="_blank" rel="noopener noreferrer" href="https://lbsyun.baidu.com/faq/api?title=mcpserver/quickstart">百度官方開通說明 ↗</a>' :
      '<p class="cn-p">' + (id === 'xiaohongshu' ?
        '需自己的 xpzouying 服務持續運行。使用新版個人部署包的選項 3，請勿對外開放 18060 或提供 Cookie。' :
        '需已登入微信的 Mac 持續運行。僅填入草稿，請在微信自行核對及發佈。') +
      '透過自己的 HTTPS 網域連至已設定 Token 的 ' + item.port + ' 橋接器。手機會直連該網域，請先核對所有權。</p>' +
      '<a class="cn-link" target="_blank" rel="noopener noreferrer" href="https://watermelon0307.github.io/connect-local/#mobile">查看個人部署與手機連線步驟 ↗</a>';
    const password = ' type="password" required autocomplete="new-password" autocapitalize="off" autocorrect="off" spellcheck="false"';
    openSheet('<h3 class="cn-sh3">' + heading + '</h3>' + intro +
      '<form class="cn-form" id="cn-mobile-bind" autocomplete="off">' +
      (map ? '' : '<label>個人 HTTPS 網址<input name="url" type="url" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" required placeholder="https://你的網域/mcp" value="' + esc(old?.url || '') + '"></label>') +
      '<label>' + account + '<input name="key"' + password + ' maxlength="' + (map ? 512 : 4096) + '"></label>' +
      '<p class="cn-note">金鑰只加密儲存在這台裝置，請勿貼到聊天中。</p>' +
      '<button class="cn-btn wide" type="submit">連接並取得工具</button><p class="cn-err" role="status"></p></form>', heading, null, () => ctrl.abort());
    const form = document.getElementById('cn-mobile-bind');
    const status = form.querySelector('[role=status]'), button = form.querySelector('button');
    const active = () => form.isConnected && sheetOpen() && !ctrl.signal.aborted;
    form.onsubmit = async ev => {
      ev.preventDefault();
      if (!active() || button.disabled) return;
      const key = form.elements.key.value.trim();
      form.elements.key.value = '';
      status.textContent = '';
      button.textContent = '連線中…';
      for (const el of form.elements) el.disabled = true;
      const unchanged = () => {
        const current = old ? M.server(old.id) : find(id);
        if (M.stopped() || !active() || current?.id !== old?.id || current?.connectionId !== old?.connectionId ||
            current?.on !== old?.on || current?.vaultRef !== old?.vaultRef) throw Error('帳號或服務已變更，請重新開啟。');
      };
      try {
        unchanged();
        const url = map ? M.baidu.endpoint : bridgeURL(form.elements.url.value);
        const auth = map ? key : key.replace(/^Bearer\s+/i, '');
        if (!map) {
          if (!/^[\x21-\x7e]{16,4096}$/.test(auth)) throw Error('請使用至少 16 個字元的獨立橋接器 Token。');
          if (old && old.url !== url) throw Error('請先移除舊連線，再綁定新的網域。');
          await requireAuth(url, ctrl.signal);
          unchanged();
        }
        const s = {
          id:old?.id, at:old?.at, vaultRef:old?.vaultRef, marketId:map ? M.baidu.authType : id,
          name:item.title + (map ? ' · 查詢' : ' · 個人服務'), dom:map ? 'travel' : 'chat',
          url, auth, transport:'http', protocol:'legacy', via:map ? 'relay' : 'direct',
          authType:map ? M.baidu.authType : 'bearer', ms:map ? 25 : 120, on:old ? old.on : true,
        };
        const result = await testServer(s, {signal:ctrl.signal});
        unchanged();
        if (!result.ok) throw Error(result.err || '暫時連不上服務');
        if (!map && !item.tools.every(name => result.tools.some(t => t.name === name)))
          throw Error('工具清單與' + item.title + '不符，未儲存這台服務。');
        await M.saveSecure(s);
        if (!active()) return;
        paint(true);
        if (s.on) openServer(s.id);
        else manage(s);
      } catch (e) {
        if (active()) status.textContent = e.message || '連線失敗，請稍後再試';
      } finally {
        button.textContent = '連接並取得工具';
        for (const el of form.elements) el.disabled = false;
      }
    };
  }
  function manage(s) {
    openSheet('<h3 class="cn-sh3">' + esc(s.name) + '</h3><p class="cn-p">這項服務已停用，請至連線管理重新啟用。</p>' +
      '<button class="cn-btn wide" data-a="go" data-p="mcp">管理連線</button>', '管理連線');
  }
  function begin(id, bridge, sid) {
    if (!entries.has(id)) return;
    if (id === 'wechat-moments' && !bridge) return moments();
    const s = sid ? M.server(sid) : find(id);
    if (sid && (id !== 'baidu' || !M.baidu.is(s))) return toast('請重新開啟服務');
    if (s?.locked) return toast('請回到原帳號解鎖');
    if (!sid && s && !s.on) return manage(s);
    if (!sid && live(s)) return openServer(s.id);
    connect(id,s);
  }
  return {panel, begin};
};
