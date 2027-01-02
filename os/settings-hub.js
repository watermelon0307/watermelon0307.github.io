/* 「我的」：每一類有哪些列、怎麼切換（os/settings-hub.js，在 adapters.js、me/hub.js 之後載入）
   首頁在 me/hub.js，樣式在 me/me.css，需要自己畫內容的分類（個人主頁、錢包、好友、桌面）在 me/*.mjs，點到才載。
   LAYOUT 決定每一類由上到下的卡片與列。React 畫的卡片（#st…）不拆，只在前後接上別的列；adapters.js 的列先放在 #stpool，這裡搬過來。
   直接開到某一類：Settings.dc.html#notify（分類代號或 ALIAS 的舊名字，後面可以加 /小分頁：#friends/black）；
   「我的」已經開著時，寫 localStorage['warmth.settings.open']='notify' 再切過來。舊的 Me.dc.html 會轉到這一頁。
   橫向平板左右兩欄（#stroot.me-wide）：右邊一定有內容，沒選就是個人主頁。 */
(function () {
  'use strict';
  const W = window.WOS, H = window.WarmthMe;
  if (!W || !H || typeof W.adapt !== 'function') return;
  const { esc, icon, line, say } = H;
  const t = H.T, T = (k, zh) => (window.WarmthI18n ? window.WarmthI18n.t(k, zh) : zh);

  const LAYOUT = {
    profile: [['@profile']],
    wallet: [['@wallet']],
    friends: [['@friends'], ['#stblock']],
    collect: [['fav', 'owned', 'themes'], ['#stdress', 'frames', 'pet'], ['read']],
    desk: [['@desk'], ['arrange', '#stdesk', 'widgetperm', 'sticky', 'install'], ['reset']],
    look: [['#sthero'], ['tonelink', 'artboards'], ['#stmotion', 'motion', 'trans', 'fx', 'fluid']],
    notify: [['#stnotify', 'vibe'], ['#stsound', 'vautoplay']],
    companion: [['initpolicy', '#sttalk', 'length', 'tone'], ['chars', 'memory', 'memfile'], ['voicebars', 'sendkey', 'chathud'], ['toolperm', 'chattools', 'agenthub'], ['#stplan']],
    account: [['agechk'], ['security', 'identity', 'lang'], ['device', 'screenlock', 'percept', 'corehub'], ['logout']],
    service: [['#stserv'], ['music', 'sing', 'meituan', 'agent', 'phone']],
    device: [['cloud', 'localdraft', 'recovery'], ['#stfile', 'cache'], ['#stdanger']],
    help: [['onboarding','firstchat', 'firstreplay', 'guide', 'beta', 'feedback', 'notice'], ['#stabout', 'terms', 'privacy', 'perf']]
  };
  const ALIAS = { notifications: 'notify', notification: 'notify', dnd: 'notify', sound: 'notify', appearance: 'look', theme: 'look', ui: 'look', chat: 'companion', link: 'service', cloud: 'device', data: 'device', about: 'help', black: 'friends/black', visitors: 'profile/visits' };
  // 首頁與子功能沒有自己的一列，搜尋時另外補上：[id, 名字, 分類, 小分頁, 其他說法]
  const MORE = [
    ['s-member', 'me.member', '', 'Store.html#member', '會員 方案 訂閱 續費 vip plan membership'],
    ['s-top', 'me.w.top', '', 'Store.html#topup', '充值 儲值 虹幣 買 recharge coin'],
    ['s-code', 'me.w.code', '', 'Store.html#code', '序號 禮包 redeem code'],
    ['s-bill', 'me.w.bill', '', 'Store.html#wallet-chat-bill', '帳單 明細 花費 bill'],
    ['s-avatar', 'me.p.avatar', 'profile', '', '大頭照 照片 avatar photo'],
    ['s-name', 'me.p.name', 'profile', '', '名字 改名 nickname'],
    ['s-bio', 'me.p.bio', 'profile', '', '自我介紹 個性簽名 bio'],
    ['s-cover', 'me.p.bg', 'profile', '', '封面 背景 名片 cover'],
    ['s-visits', 'me.v', 'profile', 'visits', '訪客 誰看過我 visitor'],
    ['s-group', 'me.f.group', 'friends', 'group', '分組 群組 group'],
    ['s-sc', 'me.d.pick', 'desk', '', '捷徑 圖示 主畫面 桌面 新增 應用 shortcut'],
    ['s-color', 'set.st.color', '', 'Studio.dc.html#color', '顏色 配色 color'],
    ['s-wall', 'set.st.wall', '', 'Studio.dc.html#wall', '壁紙 桌布 背景 wallpaper'],
    ['s-font', 'set.st.font', '', 'Studio.dc.html#font', '字型 字體 大小 font'],
    ['s-icon', 'set.st.icons', '', 'Studio.dc.html#icons', '圖示 icon'],
    ['s-kbd', 'set.st.kbd', '', 'Studio.dc.html#keyboard', '輸入法 鍵盤 keyboard'],
    ['s-bubble', 'set.st.chat', '', 'Studio.dc.html#chat', '氣泡 聊天背景 bubble']
  ];
  const TONE = { mist: '霧', night: '夜', deep: '深夜', graphite: '灰', auto: '跟隨系統', sakura: '粉', mint: '薄荷', violet: '紫藤', amber: '琥珀', ocean: '海藍', aero: '晴空水境', lagoon: '暮光潟湖',
    animeglass: 'Anime Glass', y2ksilver: 'Y2K Silver', darkroom: 'Darkroom', purewhite: 'Pure White', deardiary: 'Dear Diary', pixel: '像素機', magazine: '雜誌', capsule: '膠囊', snow: '淨白' };
  const toneName = (k) => T('tone.' + k, TONE[k]);
  const topOf = (k) => { try { return window.top[k] || null; } catch (e) { return null; } };
  const count = (k, ok) => { const a = H.json(k); return Array.isArray(a) ? a.filter(ok || Boolean).length : 0; };

  const mine = () => !W.isCurrentProfile || W.isCurrentProfile() !== false;

  W.adapt('Settings', function () {
    const root = W.root(), sc = root && root.querySelector('#stmain');
    if (!sc || sc.__hub) return;
    sc.__hub = true;
    const bar = sc.querySelector('.sh-bar'), rows = {}, cards = [], paint = [];
    let cat = '', wide = false, hub = null;
    // Keep private draft discovery and voice settings off the home path.
    // A category deep link or the first search also needs current row labels.
    const pending = new Set(['device', 'companion']);
    function prepare(k) {
      if (!pending.delete(k)) return;
      if (k === 'device') rows.localdraft.load();
      if (k === 'companion') rows.voicebars.load();
    }

    // ============================================================
    // 列：adapters.js、React 以外的都在這裡做出來
    // ============================================================
    const add = (row) => { rows[row.dataset.wos] = row; return row; };

    // 系統配色：值存在 warmth.ui.tone（霧＝不存）；選色調的卡片在介面工作室，工作室已經開著時靠 warmth.studio.open 切過去
    const studio = (part) => { try { localStorage.setItem('warmth.studio.open', 'quick:' + part); } catch (e) { /* 只靠網址 */ } };
    add(line('tonelink', 'M12 3.5s-6 6.4-6 10.5a6 6 0 0 0 12 0c0-4.1-6-10.5-6-10.5z', T('tone.title', '系統配色'), '', (b) => { studio('tone'); W.go('Studio.dc.html#tone', b); }));
    paint.push(() => {
      let k = ''; try { k = localStorage.getItem('warmth.ui.tone') || ''; } catch (e) { k = ''; }
      say(rows.tonelink, T('tone.link.sub', '使用中：{n}').replace('{n}', toneName(Object.hasOwn(TONE, k) ? k : 'mist')));
      rows.tonelink.dataset.shKeys = '配色 顏色 色調 主題 深色 淺色 tone color theme dark light ' + Object.keys(TONE).map((x) => toneName(x) + ' ' + TONE[x]).join(' ');
    });
    add(line('artboards', 'M3 6Q3 4 5 4H19Q21 4 21 6V18Q21 20 19 20H5Q3 20 3 18ZM3 16L9 10L14 15L17 12L21 16M15 9H15.1', T('artwork.title', '動態桌布工坊'), T('artwork.sub', '畫板、圖層、動態影格與配色'), () => W.openApp('#/studio?art=1'), { keys: '主題工作室 畫板 動態桌布 動畫 桌布工坊 motion wallpaper theme studio' }));
    add(line('motion', 'M2 12h3l3-8 5 16 3-12 2 4h4', '動態效果', 'WARMTH Motion Engine', b=>W.go('Motion.html',b), {keys:'動畫 彈簧 手勢 速度 動效 spring motion'}));
    if (window.WarmthFluid) add(line('fluid', 'M3 18a10 10 0 1 1 18 0M12 14l5-6M5 18h14', T('fluid.title', '性能與流暢度'), T('fluid.hint', '性能模式、目標幀率、即時診斷'), async (b) => {
      if (b.getAttribute('aria-busy') === 'true') return;
      b.setAttribute('aria-busy', 'true');
      try { const m = await import('./fluid-panel.js'); if (b.isConnected) m.openPanel(); } catch (e) { W.toast(T('fluid.error', '無法載入，請再試一次')); } finally { b.removeAttribute('aria-busy'); }
    }, { popup: 1, keys: '效能 性能 流暢度 動畫 省電 玻璃 預載 fps hz performance monitor' }));

    // 收藏與裝扮
    add(line('owned', 'M4.5 8.5h15l-1.2 11.5H5.7zM8.5 8.5V7a3.5 3.5 0 0 1 7 0v1.5M9.5 13.5l2 2 3.5-3.7', t('me.r.owned'), '', (b) => W.go('Store.html#mine', b), { keys: '已購買 已擁有 訂單 素材 購買紀錄 order purchase' }));
    add(line('themes', 'M12 20s-7-4.2-7-9.6A4 4 0 0 1 12 8a4 4 0 0 1 7 2.4C19 15.8 12 20 12 20z', t('me.r.themes'), '', (b) => { studio('scheme'); W.go('Studio.dc.html#scheme', b); }, { keys: '主題 收藏 配色 方案 scheme theme' }));
    paint.push(() => {
      const own = count('warmth.owned'), th = count('warmth.schemes', (x) => x && x.tok && x.n);
      say(rows.owned, own ? t('me.r.owned.n', { n: own }) : t('me.r.owned.s'));
      say(rows.themes, th ? t('me.r.themes.n', { n: th }) : t('me.r.themes.s'));
    });

    // 桌面與捷徑
    const desk = (fn) => async (b) => { try { (await import('./me/desk.mjs'))[fn](ctx, b); } catch (e) { W.toast(T('fluid.error', '無法載入，請再試一次')); } };
    add(line('arrange', 'M5 9l-3 3 3 3M19 9l3 3-3 3M9 5l3-3 3 3M9 19l3 3 3-3M2 12h20M12 2v20', t('me.d.arrange'), t('me.d.arrange.s'), desk('arrange'), { keys: '拖曳 移動 改名 圖示 排列 編輯桌面 跨頁 arrange move rename' }));
    add(line('widgetperm', 'M12 3l7 3v5.5c0 4.5-3 7.8-7 9.5-4-1.7-7-5-7-9.5V6zM12 9v3.5M12 15.5h.01', t('me.d.wp'), t('me.d.wp.s'), (b) => W.go('Widgets.html', b), { keys: 'widgets 小組件 權限 ウィジェット 위젯' }));
    add(line('reset', 'M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4 4.5v4h4', t('me.d.reset'), t('me.d.reset.s'), desk('reset'), { end: '', keys: '恢復 預設 重設 還原桌面 reset' }));

    // 震動總開關（warmth.settings 的 vibe，真正擋下來的地方在 bridge.js 與 warmth-os.js）
    const canVibe = typeof navigator.vibrate === 'function';
    add(line('vibe', 'M8.5 5h7v14h-7zM5 9v6M2.5 10.5v3M19 9v6M21.5 10.5v3', t('me.r.vibe'), '', null, { box: 1, end: '', keys: '震動 振動 觸感 haptic vibrate' }));
    const vibe = H.knob(t('me.r.vibe'), true, (on) => { if (!window.YWPreferences.save({ vibe: on })) return false; refresh(); if (on) navigator.vibrate(18); });
    if (canVibe) rows.vibe.append(vibe);
    paint.push(() => { const on = window.YWPreferences.read().vibe !== false; vibe.set(on); say(rows.vibe, t(!canVibe ? 'me.r.vibe.no' : on ? 'me.r.vibe.on' : 'me.r.vibe.off')); });

    // 聊天與 AI
    add(line('chars', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0', t('me.r.chars'), t('me.r.chars.s'), () => open('friends'), { keys: '角色 人設 稱呼 作息 個性 character persona' }));
    add(line('memory', 'M9 4.5a3 3 0 0 0-3 3 3 3 0 0 0-1.5 5.2A3.2 3.2 0 0 0 7 18a2.6 2.6 0 0 0 5 .5V6.8A2.6 2.6 0 0 0 9 4.5zM15 4.5a3 3 0 0 1 3 3 3 3 0 0 1 1.5 5.2A3.2 3.2 0 0 1 17 18a2.6 2.6 0 0 1-5 .5', t('me.r.memory'), t('me.r.memory.s'), (b) => W.go('Memory.html', b), { keys: '記憶 回憶 記得 memory' }));
    add(line('memfile', 'M6 3.5h8l4 4v13H6zM14 3.5v4h4M9 12h6M9 15.5h6', t('me.r.about'), t('me.r.about.s'), (b) => W.go('MemFile.html', b), { keys: '記憶檔案 關於我 個人資訊 匯入聊天 memory file' }));
    add(line('toolperm', 'M14.5 6.5a4 4 0 0 0-5.3 5.2L4 17v3h3l5.3-5.2a4 4 0 0 0 5.2-5.3l-2.4 2.4-2.5-.6-.5-2.4z', t('me.r.perm'), t('me.r.perm.s'), (b) => W.go('Connect.html#perm', b), { keys: '工具 權限 mcp 允許 tool permission' }));
    makeInit(); makeVoice(); makeSend(); makeDraft();
    if (W.openRecovery) add(line('recovery', 'M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4 4.5v4h4M12 8v4.5l3 2', t('me.r.recover'), t('me.r.recover.s'), W.openRecovery, { popup: 1, keys: '草稿 恢復 復原 版本 衝突 書籤 匯入 私聊 群聊' }));
    if (topOf('WarmthChatHUD')) add(line('chathud', 'M3 5h18v14H3zM10 10h8v6h-8z', t('me.r.hud'), t('me.r.hud.s'), () => { if (mine()) topOf('WarmthChatHUD').settings(); }, { popup: 1, keys: '對話浮窗 懸浮窗 AI HUD 工具進度' }));
    if (topOf('WarmthToolbox')) add(line('chattools', 'M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM17 14v7m-3.5-3.5h7', t('me.r.tools'), t('me.r.tools.s'), () => { if (mine()) topOf('WarmthToolbox').open(); }, { popup: 1, keys: '擴充工具 系統鎖定 自動鎖定 休息 解鎖申請 表情包 貼圖 主動喚醒 想念 世界窗 鷹眼 禁詞 搜尋 視覺 bilibili' }));
    add(line('agenthub', 'M6 3h12v15l-6 3-6-3zM9 11l2 2 4-5', 'WARMTH Agent', T('agent.sub', '任務中心、逐步核准與用量紀錄'), (b) => W.go('Flow.html#tasks', b), { keys: '代理 任務 任務中心 核准 審計 工作流 Flow Studio Agent Task Center タスク 작업' }));
    add(line('corehub', 'M5 4h14v16H5zM8 8h8M8 12h8M8 16h4', T('core.title', '事件簿與權限'), T('core.sub', '設定事件紀錄，查看重試與取消'), (b) => W.go('Universe.html', b), { keys: '事件 事件簿 權限 重試 隱私 WARMTH CORE' }));

    // 幫助與關於
    const D = topOf('YWDiag'), beta = !!(D && D.channel === 'beta'), ver = { web: '', app: '' };
    const versions = () => [ver.web, ver.app].filter(Boolean).join(' · ');
    const lesson = restart => b => {
      const engine = window.top.YWTutorial;
      if (!engine?.startChat) { W.go('FirstChat.dc.html',b); return; }
      engine.startChat({ restart }).then(ok => { if (!ok) say(T('first.error','暫時打不開教學，請再試一次。')); });
    };
    const guideNames = {'zh-Hant':'新手指南','zh-Hans':'新手指南',ja:'はじめてガイド',ko:'시작 가이드',en:'Getting started'};
    const guideLang = window.WarmthI18n?.lang?.() || 'zh-Hant';
    add(line('onboarding', 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1ZM12 6v14', guideNames[guideLang] || guideNames['zh-Hant'], 'WARMTH GUIDE', b => W.go('Onboarding.dc.html#center', b), { keys: '新手指南 入門 聚光 操作 餘溫助手 教學設定 onboarding guide tutorial' }));
    add(line('firstchat', 'M4 4h16v13H9l-5 4V4zm4 5h8m-8 4h5', T('first.title','新手聊天教學'), T('first.note','繼續上次進度 · 9 句固定問答，不扣虹幣'), lesson(false), { keys: '新手 聊天 教學 引導 繼續 小助手 tutorial' }));
    add(line('firstreplay', 'M4 11a8 8 0 1 1 2 6M4 4v7h6', T('first.again','重新體驗教學'), T('first.reset','從第一句重新開始'), lesson(true), { keys: '重新體驗 新手 教學 重播 replay tutorial' }));
    add(line('guide', 'M12 21s-7-4.4-7-10a4.2 4.2 0 0 1 7-3 4.2 4.2 0 0 1 7 3c0 5.6-7 10-7 10z', T('help.title', '使用指南與幫助'), T('help.sub', '新手教學、功能搜尋、小幫手、獎勵紀錄'), (b) => W.go('Help.html', b), { keys: '新手 引導 教學 說明 怎麼用 入門 幫助 使用指南 小幫手 搜尋功能 獎勵 guide tutorial help 虹幣 儲值 會員' }));
    if (beta) add(line('beta', 'M9 3.5h6M10 3.5v5.2L4.8 18a1.8 1.8 0 0 0 1.6 2.5h11.2a1.8 1.8 0 0 0 1.6-2.5L14 8.7V3.5M7.5 14h9', T('beta.guide', '內測說明'), '', (b) => W.go('Beta.html', b), { keys: '內測 測試 實驗功能中心 beta 版本 version 已知問題 回報' }));
    const legal = (f) => { try { return new URL('../legal/' + f, document.baseURI).href; } catch (e) { return 'https://watermelon0307.github.io/legal/' + f; } };
    add(line('terms', 'M6 3.5h12v17H6zM9 8h6M9 11.5h6M9 15h3.5', t('me.r.terms'), t('me.r.terms.s'), null, { href: legal('terms.html'), keys: '條款 使用條款 terms' }));
    add(line('privacy', 'M12 3l7 3v5.5c0 4.5-3 7.8-7 9.5-4-1.7-7-5-7-9.5V6zM9.5 12l2 2 3.5-3.8', t('me.r.priv'), t('me.r.terms.s'), null, { href: legal('privacy.html'), keys: '隱私 個資 政策 privacy' }));

    // 清理快取：只清看過的頁面與歌曲封面，不碰角色、聊天、設定；離線時清掉會打不開頁面，所以先不清
    add(line('cache', 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5', t('me.r.cache'), t('me.r.cache.s'), async (b) => {
      if (!navigator.onLine) { W.toast(t('me.r.cache.off')); return; }
      if (b.getAttribute('aria-busy') === 'true') return;
      b.setAttribute('aria-busy', 'true');
      let n = 0;
      try { for (const k of await caches.keys()) if (/^yw-(?:pages-|covers-v1$)/.test(k) && await caches.delete(k)) n++; } catch (e) { n = 0; }
      b.removeAttribute('aria-busy');
      W.toast(t(n ? 'me.r.cache.ok' : 'me.r.cache.none'));
      cacheSize();
    }, { end: '', keys: '快取 暫存 容量 空間 儲存空間 cache storage' }));
    async function cacheSize() {
      try {
        const u = (await navigator.storage.estimate()).usage;
        if (u > 0) say(rows.cache, t('me.r.cache.n', { n: u > 1073741824 ? (u / 1073741824).toFixed(1) + ' GB' : Math.max(1, Math.round(u / 1048576)) + ' MB' }));
      } catch (e) { /* 這個瀏覽器不提供用量 */ }
    }

    // 主動訊息：副標寫現在選的是哪一種、幾位角色可以主動找你；首頁的在線／隱身也是看這個
    function makeInit() {
      const row = add(line('initpolicy', 'M12 4.5a5.5 5.5 0 0 0-5.5 5.5v3.2L5 16h14l-1.5-2.8V10A5.5 5.5 0 0 0 12 4.5zM10 19a2 2 0 0 0 4 0', t('me.r.init'), t('me.r.init.s'), (b) => W.go('Proactive.html', b), { keys: '主動 主動訊息 誰可以主動找你 省額度 用量 API 禁止 角色主動 打電話 動態 在線 隱身 proactive' }));
      row.load = () => {
        if (!W.live) return;
        window.YWPreferences.proactive(null, 'count').then((r) => {
          if (r.stale || !r.data) return;
          const d = r.data, n = Number.isInteger(d.count) ? d.count : (d.chars || []).filter((c) => c.ok).length;
          if (!['chatted','none','all'].includes(d.mode)) return;
          say(row, t('me.r.init.now', { m: t('me.r.init.' + d.mode), n }));
          hub.online(d.mode);
          const I = W.instance();   // 「私下聊天」存在這一頁的 localStorage，跟真正的開關對齊
          if (I && I.state && typeof d.aiChats === 'boolean' && I.state.priv !== d.aiChats) I.setState({ priv: d.aiChats });
        }, () => { /* 讀不到就照原本的說明 */ });
      };
    }
    // 語音條：PUT 時帶上一次讀到的值，別的裝置改過就重讀，不覆蓋
    function makeVoice() {
      const row = add(line('voicebars', 'M4 10v4M8 6v12M12 3v18M16 7v10M20 10v4', t('me.r.voice'), '', () => load(enabled !== null), { box: 1, end: '<button type="button" class="wk-switch" role="switch" aria-checked="false"></button>', keys: '語音條 語音訊息 文字回覆 禁止 角色 voice' }));
      const sw = row.querySelector('[role="switch"]'), title = row.querySelector('.rt'), hint = row.querySelector('.rs');
      title.id = 'sh-voice-title'; hint.id = 'sh-voice-hint'; hint.setAttribute('aria-live', 'polite');
      sw.setAttribute('aria-labelledby', title.id); sw.setAttribute('aria-describedby', hint.id);
      let enabled = null, busy = false;
      async function load(save) {
        if (busy || !W.live || !mine()) return;
        const owner = W.draftOwner(), same = () => owner === W.draftOwner() && mine();
        busy = sw.disabled = true;
        sw.setAttribute('aria-busy', 'true');
        hint.textContent = t(save ? 'me.r.voice.save' : 'me.load');
        try {
          const d = await W.api('/api/settings/voice-messages', save ? { method: 'PUT', body: { enabled: !enabled, previous: enabled } } : {});
          if (!same()) return;
          if (!d || typeof d.enabled !== 'boolean' || (save && d.enabled === enabled)) throw Error();
          enabled = d.enabled;
          sw.setAttribute('aria-checked', String(enabled));
          hint.textContent = t(enabled ? 'me.r.voice.on' : 'me.r.voice.off');
        } catch (e) {
          if (!same()) return;
          enabled = null;
          hint.textContent = t(e && e.status === 409 ? 'me.r.voice.old' : 'me.r.voice.bad');
        } finally { busy = false; sw.removeAttribute('aria-busy'); sw.disabled = !same(); }
      }
      row.load = () => load(false);
    }
    function makeSend() {
      const chat = window.YWPreferences.chat;
      const row = add(line('sendkey', 'M19 5v6a4 4 0 0 1-4 4H5M9 11l-4 4 4 4', t('me.r.send'), '', () => { if (chat.setModifier(!chat.modifier())) draw(); else say(row, t('me.r.nosave')); }, { end: '', keys: '快捷鍵 鍵盤 Enter Ctrl Command 換行 傳送' }));
      const draw = () => { const mod = chat.modifier(); row.setAttribute('aria-pressed', String(mod)); say(row, t(mod ? 'me.r.send.mod' : 'me.r.send.ent')); };
      draw();
      window.addEventListener('storage', (e) => { if (!e.key || e.key.endsWith(chat.keys.send)) draw(); });
    }
    // 聊天草稿留在這台裝置：明文，所以開啟、關閉都先說清楚再做
    function makeDraft() {
      const row = add(line('localdraft', 'M4 20l1-4.5L15.5 5a2.1 2.1 0 0 1 3 3L8 18.5zM13.5 7l3 3', t('me.r.draft'), '', () => draw(true), { end: '', keys: '聊天 草稿 恢復 本機 保存 draft' }));
      function draw(toggle, flagOnly = false) {
        if (!flagOnly) pending.delete('device');
        try {
          let on = W.localDrafts(), old = !flagOnly && on === false && W.dormantDrafts && W.dormantDrafts();
          if (toggle && old) { if (W.openRecovery) W.openRecovery(); return; }
          if (toggle && on !== null) {
            const owner = W.draftOwner();
            if (!confirm(on ? '關閉並清除此帳號的本機草稿、待存書籤與匯入進度？目前分頁的文字仍保留。' : '之後編輯的私聊與群聊草稿（含上一版）、送出結果待核對的文字、待存的劇情書籤與角色卡、DeepSeek 匯入進度會以明文保留在此瀏覽器，登出後仍保留。匯入進度不含角色卡或聊天原文。共用裝置請勿開啟。')) return;
            if (owner !== W.draftOwner() || on !== W.localDrafts()) { draw(false); return; }
            on = W.localDrafts(!on);
            old = on === false && W.dormantDrafts && W.dormantDrafts();
          }
          row.setAttribute('aria-pressed', String(!!on));
          say(row, on === null ? t('me.r.draft.out') : on ? t('me.r.draft.on') : old ? t('me.r.draft.old', { n: old.count }) : t('me.r.draft.off'));
          return !!old;
        } catch (e) {
          // 開關已經關掉、但舊紀錄沒清完：照實際狀態重畫一次，讓剩下的紀錄找得到
          if (toggle && draw(false)) return;
          if (!toggle) row.removeAttribute('aria-pressed');
          say(row, t('me.r.nosave'));
        }
      }
      let queued = false;
      window.addEventListener('storage', (e) => {
        if (!e.key || e.key === 'yowen_session' || (e.key.startsWith('yw.localDraft.') && e.key.endsWith('.enabled'))) draw(false, pending.has('device'));
        else if (!queued && !pending.has('device') && e.key.startsWith('yw.localDraft.') && row.getAttribute('aria-pressed') === 'false') {
          queued = true;   // 別的分頁可能一次清很多筆
          requestAnimationFrame(() => { queued = false; draw(false, pending.has('device')); });
        }
      });
      // The control's accessible state must be truthful even while its
      // section is collapsed. Reading the flag never enumerates old drafts.
      row.load = () => draw(false);
      row.invalidate = () => { pending.add('device'); draw(false, true); };
      document.addEventListener('wos:draftchange', () => draw(false, pending.has('device')));
      row.invalidate();
    }

    // 雲端存檔：top.YWCloud 有才放這一列；先看狀態再看開關（沒登入時要說「需要登入」，不是「未開啟」）
    const cloudApi = () => { const C = topOf('YWCloud'); return C && typeof C.status === 'function' ? C : null; };
    function cloudSub(C) {
      let st = null; try { st = C.status(); } catch (e) { st = null; }
      if (!st) return T('set.cloud.off', '未開啟');
      if (st.state === 'syncing') return T('set.cloud.syncing', '同步中…');
      if (st.state === 'signedout') return T('set.cloud.signedout', '需要登入');
      if (st.state === 'error') return T('set.cloud.error', '同步失敗');
      if (st.state && st.state !== 'idle' && st.state !== 'off' && typeof st.label === 'string' && st.label) return st.label;   // 雲端模組自己的其他狀態：照它的說法
      if (!st.on || st.state === 'off') return T('set.cloud.off', '未開啟');
      const d = new Date(Number(st.at)), p = (n) => String(n).padStart(2, '0');
      if (!st.at || isNaN(d.getTime())) return T('set.cloud.on', '已開啟 · 還沒同步過');
      return T('set.cloud.synced', '已同步 · {t}').replace('{t}', (d.toDateString() === new Date().toDateString() ? '' : (d.getMonth() + 1) + '/' + d.getDate() + ' ') + p(d.getHours()) + ':' + p(d.getMinutes()));
    }
    paint.push(() => {
      const C = cloudApi();
      if (!C) { drop('cloud'); return; }
      if (!rows.cloud) place(line('cloud', 'M7 18.5a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 10.5a4 4 0 0 1 .5 7.97zM12 16.5v-5M9.8 13.6L12 11.4l2.2 2.2', T('set.cloud', '雲端存檔'), '', () => { const A = cloudApi(); if (A && A.open) A.open(); }, { keys: '雲端 同步 存檔 cloud sync' }));
      say(rows.cloud, cloudSub(C));
    });
    try { W.listenHost('yw-cloud-change', () => refresh()); } catch (e) { /* 單獨開這一頁：沒有雲端存檔 */ }

    // ============================================================
    // 卡片：照 LAYOUT 把列放好
    // ============================================================
    for (const el of sc.querySelectorAll('.row[data-wos]')) if (el.closest('#stpool')) rows[el.dataset.wos] = el;
    for (const k of Object.keys(LAYOUT)) for (const ids of LAYOUT[k]) {
      const own = ids.find((x) => /^[#@]/.test(x)) || '';
      let el = own[0] === '#' ? sc.querySelector(own) : null;
      if (!el) { el = document.createElement('div'); el.className = own[0] === '@' ? 'me-pane' : 'gc'; if (own[0] === '@') el.dataset.pane = own.slice(1); sc.append(el); }
      el.dataset.sh = k;
      el.style.order = cards.length + 1;
      cards.push({ cat: k, ids, el, own });
    }
    /** 一列放進它的卡片；同一張卡片裡照 LAYOUT 的順序 */
    function place(row) {
      const id = row.dataset.wos, c = cards.find((x) => x.ids.includes(id));
      rows[id] = row;
      if (!c) return;
      const at = c.ids.indexOf(id), mark = c.ids.findIndex((x) => x[0] === '#');
      let next = null;
      for (let i = at + 1; i < c.ids.length && !next; i++) {
        if (i === mark) next = c.el.querySelector('.row[data-wos="' + REACT(c.el) + '"]');
        else if (rows[c.ids[i]] && rows[c.ids[i]].parentNode === c.el) next = rows[c.ids[i]];
      }
      if (row.parentNode !== c.el || row.nextElementSibling !== next) c.el.insertBefore(row, next);
      show();
    }
    // React 自己的第一列（後來接上去的列不算）
    function REACT(el) { const r = [...el.querySelectorAll(':scope > .row')].find((x) => rows[x.dataset.wos] !== x); return r ? r.dataset.wos : ''; }
    function drop(id) { if (!rows[id]) return; rows[id].remove(); delete rows[id]; show(); }
    H.place = place; H.drop = drop;

    // ============================================================
    // 切換：首頁 ⇄ 分類
    // ============================================================
    const mods = {}, loading = {}, LOAD = { profile: () => import('./me/profile.mjs'), wallet: () => import('./me/wallet.mjs'), friends: () => import('./me/friends.mjs'), desk: () => import('./me/desk.mjs') };
    const ctx = { W, H, T: t, open, home, hub: () => hub, row: (id) => rows[id], refresh: () => refresh(), wide: () => wide,
      // 角色的頭像與顯示的名字（備註優先），好友和訪客共用
      face: (el, c, shown) => { const who = { img: '', c: window.WarmthChars.color(c), mark: window.WarmthChars.mark(shown ?? ctx.nameOf(c)) }; H.face(el, who); if (c.avatar) window.WarmthAvatar.src(c.avatar).then((s) => { if (s && el.isConnected) H.face(el, Object.assign(who, { img: s })); }); },
      nameOf: (c) => { const Q = topOf('YWQuick'); return (Q && Q.nameOf(c.id, c.name)) || c.name; },
      snack: (text, label, run) => import('./desk/picker.mjs').then((m) => {
        if (!retired) m.snack(text, label, () => { if (!retired) run(); });
      }) };
    let paneTurn = 0, retired = false;
    if (W.onOwnerChange) W.onOwnerChange(() => { retired = true; ++paneTurn; });
    async function pane(k, part) {
      if (retired) return;
      // 初始化量寬和解析深連結可能都打開右欄。只有最後一個開啟要求需要載入內容。
      const turn = ++paneTurn;
      const el = sc.querySelector('.me-pane[data-pane="' + k + '"]');
      if (!el) return;
      let m = mods[k];
      if (m) {
        // 已載入的右欄也先讓同一次開啟解析完目的地，避免讀取已被取代的預設主頁。
        await Promise.resolve();
      } else {
        // 載入中又點一次：等同一份，不要畫兩次
        if (!loading[k]) loading[k] = LOAD[k]().then((x) => retired ? null : (mods[k] = x.mount(el, ctx)));
        try { m = await loading[k]; } catch (e) { loading[k] = null; console.error('[我的]', e); el.textContent = ''; W.toast(T('fluid.error', '無法載入，請再試一次')); return; }
      }
      if (!retired && turn === paneTurn && now() === k && m.show) m.show(part === null ? null : part || '');
    }
    const now = () => cat || (wide ? 'profile' : '');
    const motion=window.WarmthMotion;
    let trailing='', clearTrailing, pan=null, resetEase;
    function stopPan() { pan?.end(0,0); }
    function show() {
      const c = now(), visible=c || trailing;
      sc.classList.toggle('sh-mode-hub', !c); sc.classList.toggle('sh-mode-f', !!c);
      for (const x of cards) x.el.classList.toggle('sh-on', x.cat === visible && (!!x.own || !!x.el.querySelector(':scope > .row')));
      const title = bar.querySelector('b'), label = visible ? H.name(visible) : '';
      if (sc.inert!==!c) sc.inert=!c;
      if (title.textContent !== label) title.textContent = label;
      if (hub) hub.select(wide ? c : '');
      const cover = !!c && !wide;
      const area = root.querySelector('#sthub');
      if (area.inert !== cover) area.inert = cover;
    }
    function open(k, part, keep) {
      if (!LAYOUT[k]) return;
      stopPan();
      clearTimeout(clearTrailing);
      trailing='';
      prepare(k);
      const from = document.activeElement, was = cat;
      cat = k;
      show();
      if (!keep || was !== k) sc.scrollTop = 0;
      if (LOAD[k]) pane(k, part);
      if (k === 'device') cacheSize();
      if (k === 'companion') W.instance()?.lifeLoad?.();
      if (!wide && from && from.closest && from.closest('#sthub')) bar.querySelector('.sh-back').focus({ preventScroll: true });
    }
    function home(fresh) {
      stopPan();
      const was = cat;
      clearTimeout(clearTrailing);
      // Keep the outgoing title and rows in the moving layer, inert, until
      // it is offscreen. A quick re-open takes over the same live element.
      trailing=!fresh && !wide && motion?.ms('page') ? was : '';
      if (trailing) clearTrailing=setTimeout(()=>{
        trailing='';if (!cat && !wide) show();
      },motion.ms('page')+35);
      cat = '';
      show();
      if (wide) { resetScroll(sc); pane('profile'); }
      if (fresh) { hub.reset(); resetScroll(hubEl); }
      else if (was && !wide) { const c = hubEl.querySelector('.sh-cat[data-cat="' + was + '"]'); if (c) c.focus({ preventScroll: true }); }
    }
    bar.querySelector('.sh-back').addEventListener('click', () => home());

    // 搜尋：標題、說明、其他說法、展開區的字都找；能直接開的就開，開關類的帶到那一列
    const fold = (s) => { const S = topOf('WarmthSearch'); return S && S.fold ? S.fold(String(s)) : String(s).normalize('NFKC').toLowerCase(); };
    function words(el) {
      let s = (el.textContent || '') + ' ' + (el.dataset.shKeys || ''), n = el.nextElementSibling;
      while (n && !n.classList.contains('row')) { s += ' ' + (n.textContent || ''); n = n.nextElementSibling; }
      return s;
    }
    const inPlace = (el) => el.tagName === 'DIV' || el.hasAttribute('aria-pressed') || /^(speech|trans|vautoplay)$/.test(el.dataset.wos);
    function flash(el) { el.scrollIntoView({ block: 'center' }); el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); setTimeout(() => el.classList.remove('hit'), 1700); }
    function query(q) {
      prepare('device');
      prepare('companion');
      const key = fold(q), out = [], hit = (s) => fold(s).includes(key);
      for (const c of H.CATS) if (hit(H.name(c.k))) out.push({ id: 'c-' + c.k, icon: icon(c.d), title: H.name(c.k), sub: t('set.cat.' + c.k + '.s') === 'set.cat.' + c.k + '.s' ? '' : t('set.cat.' + c.k + '.s'), run: () => open(c.k) });
      for (const c of cards) for (const el of c.el.querySelectorAll(':scope > .row')) if (hit(words(el))) {
        out.push({ id: el.dataset.wos, icon: (el.querySelector('.tile') || {}).innerHTML || '', title: (el.querySelector('.rt') || {}).textContent || '', sub: H.name(c.cat), run: () => { if (inPlace(el)) { open(c.cat); flash(el); } else el.click(); } });
      }
      for (const [id, k, c, to, keys] of MORE) {
        const n = T(k, '');
        if (!n || !hit(n + ' ' + keys)) continue;
        out.push({ id, icon: icon((H.CATS.find((x) => x.k === (c || (/^Studio/.test(to) ? 'look' : 'wallet'))) || {}).d || ''), title: n, sub: c ? H.name(c) : /^Studio/.test(to) ? T('set.st.title', '介面工作室') : t('me.wallet'), run: (b) => (c ? open(c, to) : (/^Studio/.test(to) && studio(to.split('#')[1]), W.go(to, b))) });
      }
      return out;
    }

    // ============================================================
    // 身份、在線、首頁
    // ============================================================
    const hubEl = root.querySelector('#sthub');
    // Writing scrollTop, even zero, forces layout of the newly visible
    // frame. Only reset on a fresh launch after an actual scroll.
    const moved = new Set();
    for (const el of [hubEl, sc]) el.addEventListener('scroll', () => moved.add(el), { passive: true });
    function resetScroll(el) { if (moved.delete(el)) el.scrollTop = 0; }
    const shell = (fn) => { try { if (W.host && W.host[fn]) { W.host[fn](); return; } } catch (e) { /* 單獨開這一頁 */ } W.toast(t('me.shell')); };
    hub = H.build({
      hub: hubEl, open, query, idn: () => shell('identitySheet'), prev: () => shell('identityPrev'),
      onVisitors: () => { if (now() === 'profile') mods.profile?.refreshContacts?.(); },
      onRoster: () => {
        rows.initpolicy.load();
        mods[now()]?.refreshContacts?.();
      },
      onSavedCount: (n) => say(rows.fav, n ? t('me.r.fav.n', { n }) : T('set.fav.sub', '收藏喜歡的聊天記錄，之後慢慢回味'))
    });

    function refresh() { for (const f of paint) try { f(); } catch (e) { console.error('[我的]', e); } }
    function reload(keepPane) {
      refresh();
      hub.load();
      rows.initpolicy.load();
      prepare(now());
      // home/link 已經處理了首次顯示；只在從子頁回來時更新保留的欄位。
      if (keepPane && mods[now()]) pane(now(), null);
    }

    // 版本：App 裡是真的網頁版本＋App 第幾版（yw-diag.js）
    function report() {
      hub.foot('餘溫 WARMTH' + (beta ? ' · ' + T('beta.badge', '內測版') : ''));
      if (rows.beta) say(rows.beta, versions() || T('beta.badge', '內測版'));
      foot.textContent = ['餘溫 WARMTH', versions()].filter(Boolean).join(' · ');
      aboutVer();
    }
    const foot = document.createElement('p');
    foot.className = 'sh-foot';
    cards.push({ cat: 'help', ids: [], el: foot, own: '@foot' });
    foot.style.order = 999;
    sc.append(foot);
    // 關於頁裡寫死的示範版本藏起來，旁邊放真的（React 的元素不動）
    function aboutVer() {
      const hit = [...root.querySelectorAll('#stpage b')].map((b) => b.nextElementSibling).find((n) => n && n.tagName === 'SPAN' && /1\.0\.0（1127）/.test(n.textContent || ''));
      if (!hit) return false;
      let box = hit.nextElementSibling;
      if (!box || !box.classList.contains('sh-ver')) { hit.style.display = 'none'; box = document.createElement('span'); box.className = 'sh-ver'; hit.after(box); }
      box.innerHTML = (beta ? '<span class="sh-chip">' + esc(T('beta.badge', '內測版')) + '</span>' : '') + '<span>' + esc(ver.web || T('set.version', '版本')) + '</span>' + (ver.app ? '<span>' + esc(ver.app) + '</span>' : '');
      monitor(hit);
      return true;
    }
    // 「營運人員可能查看對話」的說明（文字在最上層 yw-chat-sync.js，開關是 yowen-auth-config.js 的 chatMonitorNotice；見 docs/ops-monitor.md）
    function monitor(hit) {
      const cs = topOf('YWChatSync'), gc = hit.parentNode && hit.parentNode.nextElementSibling;
      if (!gc || !gc.parentNode) return;
      const old = gc.parentNode.querySelector('.sh-mon'), on = cs && cs.noticeOn && cs.noticeOn() && cs.notice;
      if (old && (!on || old.previousElementSibling !== gc)) old.remove(); else if (old) return;
      if (!on) return;
      const el = document.createElement('div');
      el.className = 'gc sh-mon';
      el.innerHTML = '<b>' + esc(cs.notice.title) + '</b><p>' + esc(cs.notice.body) + '</p>';
      gc.after(el);
    }
    sc.addEventListener('click', (e) => { if (e.target.closest('[data-wos="about"]')) { let n = 0; (function tick() { if (aboutVer() || ++n > 20) return; setTimeout(tick, 100); })(); } });
    report();
    if (D && typeof D.build === 'function') D.build().then((b) => {
      const a = b && b.app, pn = a ? ({ android: 'Android', ios: 'iPhone' }[a.platform] || a.platform || '') : '';
      ver.web = b && b.web ? T('beta.ver.web', '網頁版本 {v}').replace('{v}', b.web) : '';
      ver.app = a ? (a.build ? T('beta.ver.app', 'App 第 {n} 版（{p}）').replace('{n}', a.build).replace('{p}', pn) : pn + ' App') : '';
      report();
    }, () => { /* 讀不到版本就照舊 */ });

    // ============================================================
    // 從外面直接開到某一類、返回、回到這一頁
    // ============================================================
    function link(v) {
      v = String(v || '').replace(/^#/, '').trim().toLowerCase();
      if (!v) return false;
      const [k, part] = (ALIAS[v] || v).split('/');
      if (k === 'todo') {
        open('companion');
        W.instance()?.push?.('todo', part === 'agent' && W.live);
        return true;
      }
      if (k === 'identity') { home(); shell('identitySheet'); return true; }
      if (!LAYOUT[k]) return false;
      open(k, part);
      return true;
    }
    const intent = () => { let v = ''; try { v = localStorage.getItem('warmth.settings.open') || ''; if (v) localStorage.removeItem('warmth.settings.open'); } catch (e) { v = ''; } return v; };
    window.addEventListener('hashchange', () => link(location.hash));
    window.addEventListener('storage', (e) => {
      if (e.key === 'warmth.settings.open' && !document.documentElement.classList.contains('wos-parked')) link(intent());
      else if (!e.key || /(?:^|:)warmth\.(?:ui\.tone|owned|schemes|settings)$/.test(e.key)) refresh();
    });
    // 從主畫面重新打開（同一個 iframe 會重複使用）：回到首頁最上面；有指定分類的話以指定的為準。
    // 網址用 iframe 當初的 src 判斷，免得吃到之前在頁內切換留下的 #。
    document.addEventListener('wos:shown', () => {
      rows.localdraft.invalidate();
      pending.add('companion');
      let entry = '';
      try { entry = new URL(window.frameElement ? window.frameElement.src : location.href).hash; } catch (e) { entry = ''; }
      hub.input.blur();
      const I = W.instance();
      if (I && I.state && I.state.page) I.setState({ page: null });
      home(true);
      if (!link(intent())) link(entry);
      reload(false);
    });
    document.addEventListener('wos:uncovered', () => {
      rows.localdraft.invalidate();
      pending.add('companion');
      reload(!link(intent()));   // 從子頁回來時留在原本那一類
    });

    const back0 = W.handleBack;
    W.handleBack = function () {
      if (back0 && back0.apply(this, arguments)) return true;
      const m = mods[now()], I = W.instance(), s = I && I.state;
      if (m && m.back && m.back()) return true;
      if (s && s.sheet) { if (!(s.sheet === 'backup' && !s.bk.done) && !(s.sheet === 'restore' && s.rs.step === 2)) I.setState({ sheet: '' }); return true; }
      if (s && s.menu) { I.setState({ menu: false }); return true; }
      if (s && s.aw && s.aw.step) { I.awBack(); return true; }
      // Only the agent's source link returns straight to the open query.
      // Give sheets and the editor above it the first chance to handle Back.
      if (s?.page === 'todo' && s.todoFromAgent) return false;
      if (s && s.page) { I.setState({ page: null }); return true; }
      if (cat && !wide) { home(); return true; }
      if (hub.input.value) { hub.reset(); return true; }
      return false;
    };

    // Mobile categories share the shell's edge. Deeper sheets and editors
    // keep their own Back behaviour. No pointer listeners inside this frame.
    const previousDrag=W.nestDrag;
    if (motion) W.nestDrag=function() {
      const nested=previousDrag?.apply(this,arguments);
      if (nested || retired || !cat || wide || pan || !motion.gestures()) return nested;
      const entry=cat, state=W.instance()?.state;
      const covered=!!(state?.page || state?.sheet || state?.menu || state?.aw?.step ||
        document.querySelector('.ms:not([hidden]),dialog[open]'));
      const viewport=window.innerWidth || 1, width=sc.offsetWidth || 1;
      const start=covered ? 0 : new DOMMatrixReadOnly(getComputedStyle(sc).transform).m41/width;
      let at=0;
      const run=pan={move,end};
      if (!covered) {
        sc.classList.add('me-tracking');hubEl.classList.add('me-tracking');
        move(0);
      }
      function move(p) {
        if (run!==pan || covered) return;
        at=Math.max(0,Math.min(1,start+p));
        sc.style.transform='translate3d('+(at*width).toFixed(2)+'px,0,0)';
        sc.style.opacity=String(1-at*.32);
        hubEl.style.transform='translate3d('+(-18*(1-at))+'%,0,0)';
        hubEl.style.opacity=String(.58+.42*at);
      }
      function end(p,v) {
        if (run!==pan) return;
        pan=null;
        const go=motion.gestures() && entry===cat && !wide && !retired &&
          motion.backIntent(p*viewport,v*viewport,viewport);
        if (!covered) {
          const ease=motion.easing(motion.release(v*viewport,((go?1:0)-at)*viewport,'page'),true);
          clearTimeout(resetEase);
          for (const layer of [sc,hubEl]) {
            layer.style.setProperty('--me-ease',ease);
            layer.classList.remove('me-tracking');
            layer.style.transform=layer.style.opacity='';
          }
          resetEase=setTimeout(()=>{
            sc.style.removeProperty('--me-ease');hubEl.style.removeProperty('--me-ease');
          },motion.ms('page')+35);
        }
        if (go) W.handleBack();
      }
      return run;
    };
    document.addEventListener('wos:hidden',stopPan);
    document.addEventListener('wos:covered',stopPan);
    addEventListener('wos:motion',()=>{ if (!motion?.gestures()) stopPan(); });
    // 版面：夠寬就左右兩欄
    function measure() {
      const w = root.offsetWidth >= 740;
      if (w === wide && root.classList.contains('me-wide') === w) return;
      stopPan();
      wide = w;
      root.classList.toggle('me-wide', w);
      show();
      if (w && !cat) pane('profile');
    }
    new ResizeObserver(measure).observe(root);
    // 簡體介面時樣板可能把卡片整張換掉：掉出來的列放回去
    const tidy = () => {
      for (const c of cards) if (c.own[0] === '#' && !c.el.isConnected) { const el = sc.querySelector(c.own); if (el) { el.dataset.sh = c.cat; el.style.order = c.el.style.order; c.el = el; } }
      for (const c of cards) for (const id of c.ids) if (rows[id] && !rows[id].isConnected) place(rows[id]);
      show();
    };
    for (const id of Object.keys(rows)) place(rows[id]);
    new MutationObserver(() => { if (cards.some((c) => !c.el.isConnected)) tidy(); }).observe(sc, { childList: true });

    measure();
    refresh();
    hub.load();
    rows.initpolicy.load();
    if (!link(intent()) && !link(location.hash)) home();
  });
})();
