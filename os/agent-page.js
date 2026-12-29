import {
  esc,
  options,
  select,
  section,
  panel,
  date,
  fields,
  bindPolicy,
  trials,
  policyValues,
  patrolValues,
} from './agent-settings.mjs';
(() => {
  'use strict';
  const W = window.WOS,
    host = window.top,
    A = host.WarmthAgent,
    $ = (s) => document.querySelector(s);
  const main = $('main'),
    picker = $('#actor'),
    modal = $('dialog');
  let fromSettings = '',
    insertDraft = null,
    tab = 'home',
    actor = '',
    roles = [],
    snapshot,
    toastTimer,
    speech,
    request,
    updatePolicy,
    selected = '',
    visible = true;
  let loading, countdownTimer, wasActive, retryLink = '';
  const panels = new Set(['tasks', 'log', 'bell', 'screen', 'clock']);
  const tabs = { home: '總覽', tasks: '任務', patrol: '巡檢', tools: '工具', safety: '安全' };
  const glyphs = {
    home: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    tasks: 'M8 5H5a2 2 0 0 0-2 2v13h18V7a2 2 0 0 0-2-2h-3M8 3h8v4H8zM8 14l3 3 5-6',
    patrol: 'M2 12h5l3-8 4 16 3-8h5',
    tools: 'M4 4h6v6H4zM14 15h6v6h-6zM7 10v5q0 3 3 3h4M14 7h7M17.5 3.5v7',
    safety: 'M12 2 3 6v6q0 6 9 10 9-4 9-10V6zM8 12l3 3 5-6',
    mic: 'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4',
    screen: 'M3 8V4h5M16 4h5v4M21 16v4h-5M8 20H3v-4M2 12h20',
    link: 'M3 5h12v9H3zM6 18h6M17 9h5v12h-5z',
    keyboard: 'M2 5h20v14H2zM6 10h.5m3.5 0h.5m3.5 0h.5m3.5 0h.5M8 15h8',
    wallet: 'M20 8H5a2 2 0 0 1 0-4h12v4M3 6v14h17V8M21 12h-5v4h5z',
    clock: 'M12 3a9 9 0 1 0 .01 0M12 7v6l4 2',
    bell: 'M5 10a7 7 0 0 1 14 0v5l2 3H3l2-3zM10 21h4',
    book: 'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15',
    log: 'M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v6l4 2',
  };
  const icon = (id) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + glyphs[id] + '"/></svg>';
  const btn = (a, label, style = '') =>
    '<button type="button" data-act="' + esc(a) + '" class="' + style + '">' + esc(label) + '</button>';
  const tile = (id, t, s, attr = 'data-tab="' + id + '"') =>
    '<button ' + attr + '>' + icon(id) + '<strong>' + t + '</strong><small>' + s + '</small></button>';
  const link = (id, t, s, path) => tile(id, t, s, 'data-go="' + esc(path) + '"');
  const grid = (html) => '<div class="grid">' + html + '</div>';
  const heading = (t) => '<div class="section"><h2>' + esc(t) + '</h2></div>';
  const jump = (id, title) => '<button data-tab="' + id + '">' + esc(title) + ' ›</button>';
  const name = (id) => roles.find((c) => c.id === id)?.name || '角色';
  const empty = (text) => '<div class="empty">' + esc(text) + '</div>';
  const label = (id) => A.tools[id]?.[0] || id;
  function say(text) {
    const el = $('aside');
    el.hidden = false;
    el.textContent = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.hidden = true), 3500);
  }
  function ask(title, text) {
    if (modal.open) return Promise.resolve(false);
    const by = actor;
    $('#promptTitle').textContent = title;
    $('dialog p').textContent = text;
    modal.returnValue = 'no';
    modal.showModal();
    return new Promise((resolve) =>
      modal.addEventListener(
        'close',
        () => resolve(visible && A.current() && actor === by && modal.returnValue === 'yes'),
        { once: true },
      ),
    );
  }
  function orb() {
    let curves = '';
    for (let i = 0; i < 34; i++)
      curves +=
        '<ellipse cx="100" cy="100" rx="68" ry="' +
        (26 + i * 0.55) +
        '" transform="rotate(' +
        (i * 4 - 45) +
        ' 100 100)" stroke="url(#glow)" stroke-width=".95"/>';
    return (
      '<svg viewBox="0 0 200 200" aria-hidden="true"><defs><linearGradient id="glow" x2="1" y2="1"><stop stop-color="#cdffe4"/><stop offset=".48" stop-color="#62d6bb" stop-opacity=".3"/><stop offset="1" stop-color="#f9d695"/></linearGradient></defs><circle cx="100" cy="100" r="82" stroke="#a7e9d744" stroke-dasharray="2 5"/>' +
      curves +
      '<circle cx="40" cy="44" r="4" fill="#ffdaa1"/><circle cx="100" cy="100" r="7" fill="#c4fff0"/></svg>'
    );
  }
  const examples = [
    '今日行程',
    '未完成待辦',
    '學習進度',
    '新增行程：明天 14:00 日文課',
    '看看電量和未完成待辦',
    '裝置與網路',
    '計時 15 分鐘',
    '新增待辦：整理筆記',
    '可用的 MCP 工具',
  ];
  function saved() {
    if (!snapshot.recipes.length) return '';
    return (
      section('常用查詢') +
      panel(
        snapshot.recipes
          .map(
            (row) =>
              '<div class="line"><span>' +
              esc(row.ids.map(label).join(' → ')) +
              '</span>' +
              btn('run:' + row.ref, '執行') +
              btn('forget:' + row.ref, '移除') +
              '</div>',
          )
          .join(''),
      )
    );
  }
  function home(c) {
    const count = A.active(c) ? c.grants.length : 0,
      n = snapshot.alerts.filter((x) => !x.done).length;
    const choices = !count && !snapshot.stopped ? trials(A, c) : [];
    const starter = choices.length
      ? section('先試一次', jump('safety', '自訂權限')) +
        '<div class="link-starters">' +
        choices.map((item) => btn('trial:' + item.key, item.title)).join('') +
        '</div><p class="sub">確認後只查這一次。結果保留 5 分鐘，不會開啟巡檢。</p>'
      : '';
    return (
      '<div class="hero">' +
      orb() +
      '<div class="kicker"><span class="dot"></span>WARMTH LINK</div><h2>餘溫互聯</h2><p>' +
      (snapshot.stopped
        ? '操作已停止'
        : count
          ? A.modes[c.mode] + '模式 · 已授權 ' + count + ' 項工具'
          : '尚未授權工具') +
      '</p><p>這台裝置 · ' +
      (A.active(c) && c.patrol.length && c.mode !== 'guide' && !snapshot.stopped && !snapshot.paused
        ? c.patrol.length + ' 項巡檢'
        : '巡檢關閉') +
      '</p></div>' +
      '<div class="columns"><div>' +
      starter +
      section('交給角色處理', starter ? '' : jump('safety', count ? '調整權限' : '開始授權')) +
      '<section class="panel command"><textarea rows="2" id="command" aria-label="輸入任務" maxlength="300" placeholder="想讓' +
      esc(name(actor)) +
      '幫你做什麼？"></textarea><div class="line"><button data-act="mic" aria-label="語音輸入">' +
      icon('mic') +
      '</button>' +
      (c.budget && A.active(c) ? btn('plan', 'AI 規劃') : '') +
      btn('submit', '本機執行 ↗', 'primary') +
      '</div></section>' +
      (starter ? '' : '<div class="chips">' + examples.map((x, i) => btn('example:' + i, x)).join('') + '</div>') +
      saved() +
      (snapshot.jobs.length ? section('最近任務', jump('tasks', '全部')) + job(snapshot.jobs[0]) : '') +
      '</div><div>' +
      section('常用功能', jump('tools', '所有工具')) +
      grid(
        tile('link', '設備互聯', '配對與操作權限') +
          tile('screen', '螢幕助手', '分享、翻譯與解說') +
          tile('keyboard', '智能輸入', '改寫、摘要與草稿') +
          tile('bell', '主動通知', n ? n + ' 則待查看' : '查看提醒紀錄') +
          tile('wallet', '角色小荷包', '虛擬存錢與心願') +
          tile('clock', '專注計時', '開始或延長專注'),
      ) +
      '</div></div>'
    );
  }
  const hints = {
    'device.battery': '到「這台手機」檢查電池資訊，也可以查看系統狀態列。',
    'device.status': '打開「這台手機」檢視裝置與支援能力。',
    'device.storage': '瀏覽器設定 → 網站資料 → 餘溫。',
    'device.usage': '這台手機 → 使用時間 → 檢查授權。',
    'calendar.create': '在餘溫日曆選擇日期和時間，新增單次行程並確認提醒的角色。',
    'mcp.discover': '到工具市場的角色工具查看已連線與授權的服務。',
    'calendar.query': '打開「設定 → 待辦與行事曆」，選取今天。',
    'todo.list': '到「設定 → 待辦與行事曆」查看尚未完成的項目。',
    'todo.create': '打開待辦，選擇新增，預覽後儲存。',
    'academy.progress': '打開語伴學院，選擇授權的語言並檢視複習進度。',
    'focus.status': '回總覽，選擇專注計時。',
    'timer.start': '打開時鐘，選擇計時器並輸入分鐘數。',
    'music.open': '從主畫面打開音樂。',
  };
  function job(j) {
    const done = j.steps.filter((s) => ['完成', '已交接', '僅引導'].includes(s.state)).length;
    const pending = j.steps.find((s) => s.state === '待確認');
    const actions = [];
    if (j.state === '已完成' && !j.steps.some((s) => A.writes(s.id)))
      actions.push(btn('remember:' + j.id, '儲存查詢流程'));
    if (j.state === '排隊中') actions.push(btn('priority:' + j.id, j.priority ? '一般優先級' : '優先執行'));
    if (pending) actions.push(btn('approve:' + j.id, '確認「' + label(pending.id) + '」', 'primary'));
    if (j.state === '已暫停') actions.push(btn('resume:' + j.id, '繼續'));
    if (['排隊中', '待確認', '執行中'].includes(j.state)) actions.push(btn('pause:' + j.id, '暫停'));
    if (['排隊中', '待確認', '執行中', '已暫停'].includes(j.state))
      actions.push(btn('cancel:' + j.id, '取消', 'danger'));
    if (['失敗', '部分完成'].includes(j.state) && j.steps.every((s) => !A.writes(s.id)))
      actions.push(btn('retry:' + j.id, '重試查詢'));
    return panel(
      '<div class="line"><b>' +
        esc(j.state) +
        ' · ' +
        done +
        '/' +
        j.steps.length +
        ' 步</b><small>' +
        date(j.at) +
        '</small></div>' +
        '<progress aria-label="完成步數" max="' +
        j.steps.length +
        '" value="' +
        done +
        '"></progress>' +
        j.steps
          .map(
            (s) =>
              '<div class="step"><div class="line"><strong>' +
              esc(label(s.id)) +
              (s.minutes ? ' ' + s.minutes + ' 分鐘' : '') +
              '</strong><b class="tag">' +
              esc(s.state) +
              '</b></div>' +
              '<small>' +
              esc(s.id) +
              (s.ms != null ? ' · ' + s.ms + ' ms' : '') +
              '</small>' +
              (s.title
                ? '<p>' + esc(s.date ? s.date + ' ' + s.time + ' · ' + s.title : '待辦內容　' + s.title) + '</p>'
                : '') +
              (s.id === 'calendar.create' && s.state === '待確認'
                ? '<p>將加入餘溫日曆。到時由「' +
                  esc(name(actor)) +
                  '」在餘溫內提醒你，可能使用角色模型額度。建立後可在「管理 Link 行程」取消提醒。</p>'
                : '') +
              (s.output ? '<p>' + esc(s.output) + '</p>' : '') +
              (s.state === '僅引導'
                ? '<p>' +
                  esc(
                    hints[s.id] ||
                      (s.id.startsWith('app.open:')
                        ? '在手機的應用程式列表尋找「' + label(s.id).slice(3) + '」並點一下。'
                        : '打開餘溫音樂，在播放器選擇「' + label(s.id) + '」。'),
                  ) +
                  '</p>'
                : '') +
              '</div>',
          )
          .join('') +
        (j.error ? '<p>' + esc(j.error) + '</p>' : '') +
        (j.warning ? '<p>' + esc(j.warning) + '</p>' : '') +
        (j.state === '已交接' ? '<p>已交由系統處理，請自行確認結果。後續步驟已停止。</p>' : '') +
        '<div class="actions">' +
        actions.join('') +
        '</div>',
    );
  }
  function tasks() {
    const list = snapshot.jobs.slice().sort((a, b) => Number(b.id === selected) - Number(a.id === selected));
    return (
      section('本次任務', jump('log', '操作紀錄')) +
      '<p class="sub">查詢最多三項並行，操作會逐步確認。離開餘溫會取消未完成的任務，已交給系統的操作無法撤回。</p>' +
      '<div class="actions">' +
      jump('plans', '管理 Link 行程') +
      '<button data-go="Settings.dc.html#todo">待辦與行事曆 ›</button></div>' +
      saved() +
      (list.length ? list.map(job).join('') : empty('目前沒有任務。回總覽輸入一句指令。')) +
      grid(
        link('tools', 'Flow 任務中心', '工作流、核准與接力', 'Flow.html#tasks') +
          link('link', 'Remote', '裝置操作與歷史', 'PhoneAgent.html#remote'),
      )
    );
  }
  function safety() {
    const { basic, budget, grants } = fields(host, snapshot);
    return (
      '<form id="policy">' +
      section('角色權限', jump('log', '操作紀錄')) +
      '<p class="sub">僅限此角色在這台裝置使用 Link。Remote 與 MCP 原有授權分開管理。</p>' +
      basic +
      section('資料與工具') +
      grants +
      section('Link 模型用量') +
      budget +
      '<div class="actions">' +
      btn('save', '儲存角色權限', 'primary wide') +
      '</div></form>' +
      section('安全中心') +
      panel(
        '<p>分享畫面前請檢查遮蔽。付款、身分驗證、訊息送出、刪除與帳號變更都由本人處理。</p>' +
          '<div class="actions">' +
          btn('revoke', '撤銷全部 Link 與 Remote 授權', 'danger') +
          '</div><p>解除所有角色在這台裝置的 Link 授權及 Remote 真機操作權，停止共享。MCP、系統與虛擬手機權限需分別管理。</p>',
      ) +
      grid(
        link('safety', '系統資料權限', '這台手機', 'Device.html') +
          link('tools', 'MCP 權限', '外部工具與記憶', 'Connect.html#perm'),
      )
    );
  }
  function patrol() {
    const { schedule, sources } = fields(host, snapshot);
    return (
      '<form id="patrol">' +
      section('日常巡檢', jump('bell', '主動通知')) +
      (snapshot.paused ? panel('<b>全域自主活動已暫停</b><p>在控制中心恢復自主活動後才會再次巡檢。</p>') : '') +
      '<p class="sub">限餘溫在前景時運作。只讀取勾選且已授權的項目，無需模型。引導模式不巡檢。</p>' +
      schedule +
      section('允許巡檢', jump('safety', '角色權限')) +
      sources +
      '<p class="sub">事件模式監聽可用的電池變化與專注結束。行程、待辦與學習需定時查詢。一般提醒一小時內不重複。多項事件同時發生時，優先提示專注結束和低電量，其餘可在主動通知查看。</p>' +
      '<div class="actions">' +
      btn('savePatrol', '儲存巡檢', 'primary') +
      btn('check', '立即巡檢') +
      '</div></form>'
    );
  }
  function tools() {
    const mcp = host.YWMcpAgent?.count?.(actor);
    return (
      section('裝置與輸入') +
      grid(
        tile('link', '設備互聯', '手機、電腦與配對') +
          tile('screen', '螢幕助手', '畫面與字幕') +
          tile('keyboard', '智能輸入', '訊息與草稿') +
          tile('bell', '對話浮窗', '懸浮助手與顯示設定', 'data-act="hud"') +
          link('mic', '語音設定', '角色音色', 'Voice.html') +
          tile('clock', '專注計時', '保留手動解除') +
          tile('wallet', '角色小荷包', '虛擬餘額與心願') +
          tile('book', '字幕筆記', '選擇文字或字幕檔', 'data-act="transcript"'),
      ) +
      section('自動化與記憶') +
      grid(
        link('tools', '工具市場', '外部服務與 MCP', 'Connect.html#market') +
          link('tasks', 'Flow Studio', '工作流、排程與測試', 'Flow.html') +
          link(
            'safety',
            '角色工具',
            mcp?.chat ? mcp.tools + ' 項可用 · ' + mcp.confirm + ' 項需確認' : 'MCP 獨立授權',
            'Connect.html#roles/' + encodeURIComponent(actor),
          ) +
          link('patrol', '感知', '生活狀態與提醒', 'Percept.html') +
          link('book', '記憶海圖', '查看與整理記憶', 'Memory.html') +
          link('log', '調用歷史', '外部工具紀錄', 'Connect.html#logs'),
      ) +
      section('生活與學習') +
      grid(
        link('tasks', '待辦', '芝芝任務', 'Chizu.html#/tasks') +
          link('clock', '日曆', '芝芝行程', 'Chizu.html#/calendar') +
          link('book', '布嚕', '生活紀錄', 'Bluu.html') +
          link('wallet', '記帳中心', '起司錢包', 'Chizu.html#/ledger') +
          link('screen', '一起看', '分享影片', 'Watch.html') +
          link('book', '語伴學院', '課程與單字', 'Academy.html') +
          link('clock', '專注番茄鐘', '芝芝專注紀錄', 'Chizu.html#/focus') +
          link('patrol', '習慣島', '每日目標', 'Chizu.html#/habits'),
      )
    );
  }
  function extras() {
    if (tab === 'link')
      return (
        heading('設備互聯') +
        panel(
          '<h3>WARMTH Link</h3><p>透過「TA 與裝置」配對電腦、管理可開啟的 App、測試裝置工具。瀏覽器無法任意點擊其他 App，iOS 與 Android 能力依系統授權而定。</p>',
        ) +
        grid(
          link('link', '配對與控制', 'WARMTH Remote', 'PhoneAgent.html#remote') +
            link('screen', '這台手機', '使用時間與共享授權', 'Device.html') +
            tile('safety', 'Link 授權', '選擇查詢與操作') +
            link('tasks', '工作流接力', 'Flow Studio', 'Flow.html#tasks'),
        ) +
        section('工具相容性') +
        panel(
          (host.YWPhoneTools?.list || [])
            .map((t) => {
              const s = host.YWPhoneTools.status(t.id);
              return (
                '<div class="line"><span>' +
                esc(t.name) +
                '<small>' +
                esc(s.reason || t.id) +
                '</small></span><b class="tag">' +
                (s.state === 'ready' ? '支援' : s.state === 'needs' ? '需設定' : '不支援') +
                '</b></div>'
              );
            })
            .join(''),
        )
      );
    if (tab === 'screen')
      return (
        heading('螢幕助手') +
        panel(
          '<h3>給 ' +
            esc(name(actor)) +
            ' 看畫面</h3><p>選擇圖片或由系統分享畫面，可辨識文字、翻譯字幕與詢問操作步驟。請先預覽並遮住私密資料。傳送後會進入這位角色的私聊。</p>' +
            btn('share', '開啟分享面板', 'primary') +
            btn('endShare', '停止分享') +
            '<p>系統不支援即時分享時，可改用截圖。辨識不一定完整，請避開支付與驗證畫面。</p>',
        ) +
        grid(
          link('screen', '一起看', '分享影片', 'Watch.html') +
            link('safety', '分享權限', '這台手機', 'Device.html'),
        )
      );
    if (tab === 'keyboard')
      return (
        heading('智能輸入') +
        panel(
          '<p>貼上你選擇分享的文字。確認後才交給角色模型，草稿不會自動送出。請勿貼上密碼、驗證碼或付款資料。</p>' +
            (!snapshot.config.budget || !A.active(snapshot.config)
              ? '<p>模型功能尚未授權。請先到「模型上限」設定每日用量。仍可手動編輯草稿。</p>'
              : '') +
            '<div class="actions"><input id="textFile" hidden type="file" accept=".txt,.md,.srt,.vtt">' +
            btn('pickFile', '選擇文字或字幕檔') +
            '<small>UTF-8 · 2 MB 以內</small></div><div id="parts"></div>' +
            '<textarea rows="5" maxlength="3500" id="source" aria-label="分享文字" placeholder="貼上訊息、字幕或筆記"></textarea>' +
            select('edit', '處理方式', A.edits, 'reply') +
            '<div class="actions">' +
            btn('dictate', '語音輸入') +
            btn('generate', '預覽模型與用量', 'primary') +
            jump('safety', '模型上限') +
            '</div>' +
            '<textarea rows="5" id="draft" aria-label="草稿" placeholder="草稿可自行編輯，離開本頁即清除"></textarea>' +
            '<div class="actions">' +
            (insertDraft ? btn('insert', '填回 ' + name(actor) + ' 的私聊', 'primary') : '') +
            btn('copy', '複製草稿') +
            (navigator.share ? btn('shareDraft', '系統分享') : '') +
            btn('erase', '清空') +
            '</div><small id="usage"></small>',
        )
      );
    if (tab === 'wallet')
      return (
        heading('角色小荷包') +
        panel(
          '<div id="balance">讀取虛擬錢包中…</div><p>依現有角色虛擬餘額計算進度。心願只存本機，不扣款、不下單。真實付款由本人在官方介面完成。</p>',
        ) +
        panel(
          '<h3>新增存錢心願</h3><input class="wide" id="wish" maxlength="42" placeholder="心願名稱" aria-label="心願名稱"><input class="wide" id="goal" type="number" min="1" max="99999999" placeholder="目標金額（虛擬元）" aria-label="目標金額">' +
            btn('wish', '儲存心願', 'primary'),
        ) +
        '<div id="wishes"></div>' +
        grid(
          link('wallet', '虛擬錢包', '餘溫錢包與帳單', 'Wallet.dc.html') +
            link('book', '記帳中心', '預算與支出', 'Chizu.html#/ledger'),
        )
      );
    if (tab === 'plans')
      return (
        heading('管理 Link 行程') +
        '<p class="sub">只列出透過 Link 建立、由 ' +
        esc(name(actor)) +
        ' 提醒的單次行程。停止代理或撤銷授權不會取消已存進餘溫日曆的行程。</p><div id="reminders" role="status">正在讀取…</div>' +
        jump('tasks', '回任務中心')
      );
    if (tab === 'clock')
      return (
        heading('專注計時') +
        panel(
          '<h3 id="countdown">' +
            remaining() +
            '</h3>' +
            '<div class="actions">' +
            [15, 25, 45, 60].map((m) => btn('focus:' + m, m + ' 分鐘')).join('') +
            btn('extend', '延長 5 分鐘') +
            btn('focus:0', '隨時結束', 'danger') +
            '</div><p>本機共用計時，不鎖定任何應用。需要到時提醒，請授權專注進度並開啟巡檢。</p>' +
            jump('patrol', '巡檢設定'),
        )
      );
    if (tab === 'bell')
      return (
        section('主動通知', jump('patrol', '巡檢設定')) +
        (snapshot.alerts.length
          ? snapshot.alerts
              .map((a) =>
                panel(
                  '<div class="line"><b>' +
                    esc(label(a.tool)) +
                    '</b><small>' +
                    date(a.at) +
                    '</small></div><p>' +
                    esc(a.text) +
                    '</p>' +
                    (a.done
                      ? '<small>已處理</small>'
                      : '<div class="actions">' +
                        btn('later:' + a.ref, '靜音一小時') +
                        btn('off:' + a.ref, '關閉此類提醒') +
                        '</div>'),
                ),
              )
              .join('')
          : empty('沒有提醒。可在巡檢中選擇通知條件。'))
      );
    if (tab === 'log')
      return (
        section('Link 操作紀錄', btn('clear', '清除紀錄')) +
        '<p class="sub">僅保留本機最近 120 筆操作的工具名稱與狀態。內容、截圖和輸入不寫入此紀錄。</p>' +
        (snapshot.log.length
          ? snapshot.log
              .map((row) =>
                panel(
                  '<details><summary>' +
                    esc(row.event) +
                    ' · ' +
                    date(row.at) +
                    '</summary>' +
                    (row.steps
                      .map(
                        (s) =>
                          '<div class="line"><span>' +
                          esc(s.id) +
                          '</span><small>' +
                          esc(s.state) +
                          (s.ms != null ? ' · ' + s.ms + ' ms' : '') +
                          '</small></div>',
                      )
                      .join('') || '<p>控制操作</p>') +
                    '</details>',
                ),
              )
              .join('')
          : empty('尚無紀錄'))
      );
    return '';
  }
  function remaining() {
    const left = Math.ceil((snapshot.focus - Date.now()) / 1000);
    return left > 0
      ? Math.floor(left / 60) + ' 分 ' + String(left % 60).padStart(2, '0') + ' 秒'
      : snapshot.focus
        ? '專注完成'
        : '選擇專注時間';
  }
  function stopInputs() {
    if (speech) {
      speech.abort();
      speech = null;
    }
    request?.abort();
    request = null;
    if (modal.open) modal.close('no');
  }
  function redirect(id) {
    $('aside').hidden = true;
    if (id !== 'keyboard') insertDraft = null;
    stopInputs();
    tab = id;
    render();
    main.scrollTop = 0;
  }
  function render() {
    clearTimeout(countdownTimer);
    if (loading) return;
    if (!A?.current() || !W.isCurrentProfile()) {
      stopInputs();
      main.innerHTML = empty('請從餘溫重新開啟智能代理。');
      picker.replaceChildren();
      return;
    }
    snapshot = A.snapshot(actor);
    wasActive = A.active(snapshot.config);
    $('#stop').textContent = snapshot.stopped ? '已停止' : '緊急停止';
    $('#mode').textContent = A.modes[snapshot.config.mode] + '模式 ›';
    $('nav').innerHTML = Object.entries(tabs)
      .map(
        ([k, n]) =>
          '<button data-tab="' +
          k +
          '" ' +
          (tab === k ? 'aria-current="page"' : '') +
          '>' +
          icon(k) +
          n +
          '</button>',
      )
      .join('');
    const halted = snapshot.stopped
      ? panel('<h3>代理已停止</h3><p>未完成的任務不會自動重新執行。</p>' + btn('restart', '恢復 Link 與 Remote'))
      : '';
    if (!actor) {
      main.innerHTML = halted + empty('請先在餘溫建立一位可用角色。') + btn('reload', '重新讀取');
      return;
    }
    const focused = document.activeElement?.id === 'command';
    const text = tab === 'home' ? $('#command')?.value : '';
    main.innerHTML = halted + ({ home, tasks, patrol, tools, safety }[tab] || extras)(snapshot.config);
    updatePolicy = tab === 'safety' ? bindPolicy($('#policy'), A) : null;
    tickClock();
    if (text && $('#command')) $('#command').value = text;
    if (focused) $('#command')?.focus({ preventScroll: true });
    if (tab === 'plans')
      loadReminders().catch((e) => {
        if ($('#reminders')) $('#reminders').textContent = e.message;
      });
    if (tab === 'wallet')
      loadWallet().catch((e) => {
        if ($('#balance')) $('#balance').textContent = e.message;
      });
  }
  function update() {
    if (loading || !visible || retryLink) return;
    if (!A.current() || !actor) return render();
    const next = A.snapshot(actor);
    if (
      !snapshot ||
      next.version !== snapshot.version ||
      A.active(next.config) !== wasActive ||
      next.paused !== snapshot.paused ||
      next.stopped !== snapshot.stopped
    ) {
      stopInputs();
      render();
      return;
    }
    snapshot = next;
    if (['home', 'tasks', 'bell', 'log', 'clock'].includes(tab)) render();
    else if (tab === 'clock') tickClock();
  }
  // Never substitute the last actor for a chat whose role is no longer available.
  function route(hash) {
    const query = new URLSearchParams(hash.slice(1));
    const id = query.get('actor');
    if (!id) return render();
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    insertDraft = null;
    selected = '';
    fromSettings = '';
    if (!roles.some((c) => c.id === id) || !host.YWRoleIdentity?.allowsLink(id)) {
      actor = picker.value = '';
      stopInputs();
      main.innerHTML = empty('目前角色無法使用，請返回聊天確認。');
      return;
    }
    actor = picker.value = id;
    selected = query.get('job');
    const panel = query.get('panel');
    if (panels.has(panel)) fromSettings = panel;
    insertDraft = A.takeInput(id, query.get('draft'));
    redirect(insertDraft ? 'keyboard' : fromSettings || (selected === 'settings' ? 'safety' : 'tasks'));
  }
  async function init(hash = location.hash) {
    if (!A || !W.live) {
      main.innerHTML = empty('請從餘溫 App 資料庫打開智能代理。');
      return;
    }
    loading?.abort();
    retryLink = '';
    const read = loading = new AbortController();
    clearTimeout(countdownTimer);
    stopInputs();
    const linked = new URLSearchParams(hash.slice(1)).has('actor');
    if (linked) {
      actor = fromSettings = selected = '';
      insertDraft = snapshot = updatePolicy = null;
      picker.replaceChildren();
      main.innerHTML = empty('正在讀取角色…');
    }
    picker.disabled = true;
    main.setAttribute('aria-busy', 'true');
    try {
      const chars = await A.roles(read.signal);
      if (read !== loading) return;
      loading = null;
      if (!A.current() || !W.isCurrentProfile()) return render();
      roles = chars
        .filter((c) => c.id && c.kind !== 'npc' && !c.data?.blocked && !c.data?.blockedMe)
        .map(({ id, name }) => ({ id, name }));
      actor = roles.some((c) => c.id === actor) ? actor : roles[0]?.id || '';
      picker.innerHTML = options(Object.fromEntries(roles.map((c) => [c.id, c.name])), actor);
      route(hash);
    } catch {
      if (read.signal.aborted) return;
      loading = null;
      retryLink = hash;
      actor = '';
      picker.replaceChildren();
      main.innerHTML = empty('讀取角色失敗，請重新開啟或重試。') + btn('reload', '重試');
    } finally {
      if (!read.signal.aborted) {
        picker.disabled = false;
        main.removeAttribute('aria-busy');
      }
    }
  }
  // Accept only settings panels in a reused window. Job references and
  // one-time input tickets keep their own navigation and validation.
  W.openTabLink = function (hash) {
    if (W.nested || !A?.current() || !W.isCurrentProfile()) return false;
    const params = new URLSearchParams(hash.slice(1));
    if (!params.get('actor') || !panels.has(params.get('panel')) || [...params].length !== 2) return false;
    init(hash);
    return true;
  };
  async function share() {
    const by = actor;
    if (A.snapshot(by).stopped) throw Error('代理已停止');
    const { conversationId } = await W.api('/api/characters?view=agent&actor=' + encodeURIComponent(by));
    if (!conversationId) throw Error('請先確認這位角色允許私聊且主對話已建立');
    const screen = await host.YWNative.screen();
    if (visible && tab === 'screen' && by === actor && !A.snapshot(by).stopped)
      await screen.openShare({ characterId: by, conversationId, name: name(by) });
  }
  async function readDocument(file, field) {
    if (!file || request || !visible || !A.current() || A.snapshot(actor).stopped) return;
    if (file.size > 2097152 || !/\.(txt|md|srt|vtt)$/i.test(file.name))
      throw Error('請選擇 2 MB 以內的 TXT、MD、SRT 或 VTT 檔案');
    const by = actor,
      source = $('#source'),
      panel = $('#parts');
    const current = () =>
      field.isConnected && !request && visible && actor === by && A.current() && !A.snapshot(by).stopped;
    const parts = A.documentParts(file.name, await file.text());
    if (!current()) return;
    if (source.value && !(await ask('替換分享文字？', '目前輸入的原文將被取代，草稿會保留。'))) return;
    if (!current()) return;
    const names = parts.map(
      (part, i) => i + 1 + ' / ' + parts.length + '　' + (part.match(/^\[[0-9:]+\]/)?.[0] || part.length + ' 字'),
    );
    panel.innerHTML =
      (parts.length > 1 ? select('part', '選擇片段', names, 0) : '') +
      '<small>只會提交文字框內的片段。可先編輯，切換片段時保留修改，離開此頁即清除。</small>';
    let index = 0;
    source.value = parts[0];
    if (parts.length > 1)
      panel.querySelector('select').onchange = (e) => {
        if (!current()) {
          e.target.value = index;
          return;
        }
        parts[index] = source.value;
        index = Number(e.target.value);
        source.value = parts[index];
      };
  }
  async function dictate(selector) {
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Rec) throw Error('這台裝置不支援瀏覽器語音辨識，可使用系統鍵盤聽寫');
    if (speech) {
      stopInputs();
      return;
    }
    if (
      !(await ask(
        '單次語音輸入',
        '瀏覽器可能將語音交給系統辨識服務。辨識文字會先顯示在輸入框，由你確認後再執行。',
      ))
    )
      return;
    const rec = (speech = new Rec()),
      input = $(selector);
    rec.lang = 'zh-TW';
    rec.continuous = false;
    rec.onresult = (e) => {
      if (speech === rec && input.isConnected && A.current())
        input.value = (input.value + e.results[0][0].transcript).slice(0, input.maxLength);
    };
    rec.onerror = () => {
      if (speech === rec) say('語音未辨識，請檢查麥克風權限');
    };
    rec.onend = () => {
      if (speech === rec) speech = null;
    };
    rec.start();
    say('正在聆聽，說完即停止。再按一次取消。');
  }
  async function generate(planner) {
    if (request) return;
    const by = actor,
      input = $(planner ? '#command' : '#source').value.trim();
    const controller = (request = new AbortController()),
      button = $(planner ? '[data-act=plan]' : '[data-act=generate]');
    const kind = planner ? 'plan' : $('[name=edit]').value;
    const current = () => !controller.signal.aborted && visible && by === actor && A.current();
    button.disabled = true;
    button.textContent = '處理中…';
    try {
      const result = await A.generate(
        actor,
        kind,
        input,
        async ({ quote: q, action, choices, amount, plan }) => {
          if (!current()) return false;
          if (plan) return ask('執行這些查詢？', plan.join(' → ') + '。結果只顯示於本機，不回傳給模型。');
          return ask(
            action,
            '將以下文字和角色設定交給 ' +
              q.target.model +
              '（' +
              q.target.host +
              '）。' +
              (q.target.source === 'warmth'
                ? '使用官方背景額度，剩餘 ' + q.remaining + ' 次。'
                : '使用自訂模型，費用依供應商計算。') +
              '本次預留 ' +
              amount +
              ' 輸出 tokens。' +
              (choices.length ? '\n候選工具　' + choices.join('、') : '') +
              '\n\n' +
              input,
          );
        },
        controller.signal,
      );
      if (!result || !current()) return;
      if (planner) {
        selected = result.id;
        redirect('tasks');
        return;
      }
      $('#draft').value = result.answer;
      $('#usage').textContent =
        '已產生草稿 · ' +
        (Number.isFinite(result.usage?.output) ? result.usage.output + ' 輸出 tokens' : '模型未提供用量');
    } catch (err) {
      if (current()) throw err;
    } finally {
      if (request === controller) request = null;
      button.disabled = false;
      button.textContent = planner ? 'AI 規劃' : '預覽模型與用量';
    }
  }
  function wishKey() {
    const proof = host.YWRoleIdentity?.get(actor);
    if (!proof || !host.YWRoleIdentity?.allowsLink(actor)) throw Error('請重新確認目前的角色');
    return (
      'warmth.local.agent.wishes.' +
      encodeURIComponent(W.draftOwner()) +
      '.' +
      encodeURIComponent(JSON.stringify(proof))
    );
  }
  function wishes() {
    if (!A.current()) throw Error('請重新開啟');
    const x = JSON.parse(localStorage.getItem(wishKey()) || '[]');
    return Array.isArray(x) ? x : [];
  }
  async function loadReminders() {
    const box = $('#reminders'),
      by = actor,
      lease = host.YWRoleIdentity?.lease(by);
    const rows = await W.api('/api/life/link-plans?actor=' + encodeURIComponent(by));
    const current = () => box.isConnected && by === actor && A.current() && lease?.current();
    if (!current()) return;
    box.innerHTML =
      rows
        .map((r, i) =>
          panel(
            '<small>' +
              esc(r.date + ' ' + r.time) +
              '</small><h3>' +
              esc(r.title) +
              '</h3>' +
              btn('disableReminder:' + i, '取消這次提醒', 'danger'),
          ),
        )
        .join('') || empty('沒有待提醒的 Link 行程');
    box.onclick = async (e) => {
      const b = e.target.closest('[data-act^="disableReminder:"]');
      if (!b || !current()) return;
      const row = rows[+b.dataset.act.split(':')[1]];
      if (
        !row ||
        !(await ask(
          '取消這次提醒？',
          name(by) + ' · ' + row.date + ' ' + row.time + ' · ' + row.title + '。這筆行程將停用，其他行程不變。',
        )) ||
        !current()
      )
        return;
      b.disabled = true;
      try {
        await A.cancelReminder(by, row);
        if (current()) {
          render();
          say('已取消行程提醒');
        }
      } catch {
        if (current()) {
          render();
          say('行程可能已變更，請重新確認');
        }
      }
    };
  }
  async function loadWallet() {
    const box = $('#balance'),
      by = actor,
      c = await W.api('/api/life/wallet?view=agent&actor=' + encodeURIComponent(by));
    if (!box.isConnected || !A.current() || by !== actor) return;
    if (!c || !Number.isFinite(c.wallet)) throw Error('無法讀取這位角色的虛擬錢包');
    box.innerHTML =
      '<small>' +
      esc(name(actor)) +
      ' 的虛擬餘額</small><div class="money">' +
      c.wallet.toLocaleString('zh-TW') +
      ' 元</div>';
    const tx = c.tx;
    $('#wishes').innerHTML =
      section('心願清單') +
      (wishes()
        .map((item, i) =>
          panel(
            '<div class="line"><b>' +
              esc(item.name) +
              '</b>' +
              btn('remove:' + i, '移除') +
              '</div><progress aria-label="存錢進度" value="' +
              c.wallet +
              '" max="' +
              esc(item.amount) +
              '"></progress><small>目標 ' +
              esc(item.amount) +
              ' 元 · ' +
              (item.amount > c.wallet ? '尚差 ' + (item.amount - c.wallet) + ' 元' : '已達標') +
              '</small>',
          ),
        )
        .join('') || empty('尚未新增心願')) +
      section('角色帳單 · 最近 50 筆') +
      (tx.length
        ? panel(
            tx
              .map(
                (t) =>
                  '<div class="line"><small>' +
                  date(t.createdAt) +
                  '</small><b>' +
                  (t.direction === 'to_char' ? '+' : '−') +
                  esc(t.amount) +
                  ' 元</b></div>',
              )
              .join(''),
          )
        : empty('尚無交易'));
  }
  async function askOnce(text, steps) {
    const version = A.preferences(actor).version;
    if (
      !(await ask(
        '授權這一次查詢？',
        name(actor) +
          ' 將在本機查詢「' +
          steps.map((s) => label(s.id)).join('、') +
          '」。僅限這次，5 分鐘後清除結果，不開啟巡檢。',
      ))
    )
      return;
    if (version !== A.preferences(actor).version) throw Error('角色授權已變更，請重新查詢');
    selected = A.once(actor, text);
    redirect('tasks');
  }
  async function handle(b) {
    const [act, ref] = String(b.dataset.act || '').split(':');
    if (act === 'back') {
      if (loading || retryLink || insertDraft || tab === fromSettings || Object.hasOwn(tabs, tab)) {
        insertDraft = null;
        stopInputs();
        return W.back();
      }
      return redirect('home');
    }
    if (!A?.current()) throw Error('請重新開啟智能代理');
    if (act === 'stop') {
      stopInputs();
      A.stop();
      render();
      return;
    }
    if (loading) return;
    if (b.dataset.tab) {
      selected = '';
      return redirect(b.dataset.tab);
    }
    if (b.dataset.go) {
      stopInputs();
      return W.go(b.dataset.go, b);
    }
    const c = A.snapshot(actor).config;
    switch (act) {
      case 'reload':
        return init(retryLink || location.hash);
      case 'restart':
        if (await ask('恢復代理', '重新允許已授權工具工作。先前取消的任務不會重播。')) {
          A.resume();
          render();
        }
        break;
      case 'revoke':
        if (await ask('撤銷所有角色授權', '停止操作和分享，解除這台裝置所有角色的 Link 與 Remote 真機授權？')) {
          A.stop(true);
          render();
          say('已撤銷 Link 與 Remote 真機授權');
        }
        break;
      case 'clear':
        if (await ask('清除本機紀錄', '清除這位角色的 Link 任務、通知與紀錄，並取消相關任務？')) {
          A.clear(actor);
          render();
        }
        break;
      case 'save': {
        const policy = policyValues(A, c, new FormData($('#policy')));
        A.configure(actor, policy, snapshot.version);
        redirect('home');
        say('已更新 ' + name(actor) + ' 的權限');
        break;
      }
      case 'savePatrol': {
        const policy = patrolValues(A, c, new FormData($('#patrol')));
        const { patrol } = policy;
        A.configure(actor, policy, snapshot.version);
        render();
        say(patrol.length ? '已儲存 ' + patrol.length + ' 項巡檢' : '已關閉巡檢');
        break;
      }
      case 'check':
        if (!c.patrol.length || !A.active(c) || c.mode === 'guide' || snapshot.stopped)
          throw Error('請先啟用巡檢並儲存');
        await A.checkNow(actor);
        redirect('log');
        break;
      case 'later':
      case 'off':
        A.alertAction(actor, ref, act);
        break;
      case 'example':
        $('#command').value = examples[ref];
        $('#command').focus();
        break;
      case 'trial': {
        const item = trials(A, c).find((choice) => choice.key === ref);
        if (item) return askOnce(item.query, A.plan(item.query));
        break;
      }
      case 'submit': {
        const text = $('#command').value.trim(),
          p = A.plan(text);
        if (!p.length) {
          if (/(?:新增|建立|加入)(?:行程|日程)|提醒我/.test(text))
            throw Error('請輸入未來時間和行程名稱，例如「新增行程：明天 14:00 日文課」');
          throw Error('請參考範例。付款、驗證和訊息發送請自行操作。');
        }
        if (!A.active(c) || p.some((s) => !c.grants.includes(s.id))) {
          if (c.mode === 'observe' && !p.some((s) => A.writes(s.id))) return askOnce(text, p);
          redirect('safety');
          say('請先授權「' + p.map((s) => label(s.id)).join('、') + '」');
          return;
        }
        selected = A.enqueue(actor, text);
        redirect('tasks');
        break;
      }
      case 'retry':
        selected = A.retry(actor, ref);
        redirect('tasks');
        break;
      case 'run':
        selected = A.repeat(actor, ref);
        redirect('tasks');
        break;
      case 'forget':
        if (await ask('移除常用查詢', '只會移除此查詢流程。')) A.repeat(actor, ref, true);
        break;
      case 'remember':
        A.remember(actor, ref);
        say('已儲存工具順序，不含結果');
        break;
      case 'priority':
      case 'approve':
      case 'cancel':
      case 'pause':
      case 'resume':
        A.control(ref, act);
        break;
      case 'hud':
        if (!host.WarmthChatHUDView) throw Error('目前沒有可用的浮窗模組');
        return host.WarmthChatHUD.settings();
      case 'share':
        return share();
      case 'endShare':
        await host.YWDevice.screenSense.stop('user');
        say('已要求停止分享');
        break;
      case 'mic':
      case 'dictate':
      case 'plan':
      case 'generate':
        if (snapshot.stopped) throw Error('代理已停止');
        return ['generate', 'plan'].includes(act)
          ? generate(act === 'plan')
          : dictate(act === 'mic' ? '#command' : '#source');
      case 'transcript':
        redirect('keyboard');
        $('[name=edit]').value = 'notes';
        break;
      case 'pickFile': {
        if (snapshot.stopped || request) throw Error('請先確認代理狀態與進行中的操作');
        const field = $('#textFile');
        field.value = '';
        field.onchange = () =>
          readDocument(field.files?.[0], field).catch((err) => say(err.message || '無法讀取檔案'));
        field.click();
        break;
      }
      case 'erase':
        stopInputs();
        render();
        break;
      case 'insert':
      case 'shareDraft': {
        const text = $('#draft').value,
          by = actor;
        if (!text.trim() || !A.validText(text) || snapshot.stopped) throw Error('請先檢查草稿與代理狀態');
        const local = act === 'insert';
        if (
          !(await ask(
            local ? '填回 ' + name(actor) + ' 的私聊？' : '開啟系統分享選單？',
            (local ? '只填入輸入框，不會送出。' : '請自行選擇接收應用與對象。') + '\n\n' + text,
          ))
        )
          return;
        if (A.snapshot(by).stopped || by !== actor) return;
        if (local) {
          if (!insertDraft?.(text)) throw Error('原對話、授權或草稿已變更，請重新開啟智能輸入');
          insertDraft = null;
          $('#draft').value = '';
          W.back();
        } else {
          try {
            await navigator.share({ text });
          } catch (e) {
            if (e.name !== 'AbortError') throw Error('這台裝置無法分享，請改用複製草稿');
          }
        }
        break;
      }
      case 'copy': {
        const t = $('#draft').value;
        if (!t.trim() || !A.validText(t)) throw Error('請檢查草稿是否空白或包含敏感資料');
        if (await ask('覆寫剪貼簿？', t)) {
          await navigator.clipboard.writeText(t);
          say('已複製，請自行貼上並確認送出');
        }
        break;
      }
      case 'focus':
        A.focus(+ref);
        break;
      case 'extend':
        A.extend();
        break;
      case 'wish': {
        const n = $('#wish').value.trim(),
          amount = Number($('#goal').value),
          items = wishes();
        if (!n || !A.validText(n) || !Number.isSafeInteger(amount) || amount < 1 || amount > 99999999)
          throw Error('請填入心願與正整數目標，避免敏感資訊');
        if (items.length >= 30) throw Error('最多儲存 30 項心願');
        localStorage.setItem(wishKey(), JSON.stringify([{ name: n, amount }, ...items]));
        render();
        break;
      }
      case 'remove': {
        const list = wishes();
        if (await ask('移除心願', list[ref].name)) {
          list.splice(+ref, 1);
          localStorage.setItem(wishKey(), JSON.stringify(list));
          render();
        }
        break;
      }
    }
  }
  main.addEventListener('change', (e) => {
    if (e.target.closest('#policy')) updatePolicy?.();
  });
  main.addEventListener('submit', (e) => e.preventDefault());
  $('#agent').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.closest('dialog') || b.matches('[data-filter], [data-reset]')) return;
    e.preventDefault();
    handle(b).catch((err) => say(err.message || '操作未完成'));
  });
  picker.onchange = () => {
    insertDraft = null;
    if ($('#command')) $('#command').value = '';
    actor = picker.value;
    fromSettings = selected = '';
    redirect(tab);
  };
  window.addEventListener('hashchange', () => {
    if (!location.hash || !A?.current()) return;
    // A cached center may predate a role just created in another app.
    init();
  });
  W.bindHost(() => A?.on(update));
  W.onOwnerChange(() => {
    loading?.abort();
    loading = null;
    retryLink = '';
    clearTimeout(countdownTimer);
    actor = '';
    roles = [];
    snapshot = insertDraft = null;
    stopInputs();
    main.replaceChildren();
    picker.replaceChildren();
  });
  W.onVisibility((show) => {
    visible = show;
    if (!show) {
      clearTimeout(countdownTimer);
      stopInputs();
      if (tab === 'keyboard') {
        insertDraft = null;
        render();
      }
      if ($('#command')) $('#command').value = '';
    } else if (actor) update();
  });
  // Grant expiry is already scheduled by WarmthAgent. Only a running,
  // visible focus countdown needs a per-second display update.
  function tickClock() {
    clearTimeout(countdownTimer);
    if (loading || !visible || !actor || !snapshot || tab !== 'clock') return;
    const clock = $('#countdown');
    if (!clock) return;
    const text = remaining();
    if (clock.textContent !== text) clock.textContent = text;
    const left = snapshot.focus - Date.now();
    if (left > 0) countdownTimer = setTimeout(tickClock, (left % 1000 || 1000) + 1);
  }
  init();
})();
