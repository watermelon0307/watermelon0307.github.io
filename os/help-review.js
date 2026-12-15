// 全局功能驗收只記錄手動勾選，清單項目用穩定代碼識別，翻譯或改順序不改變進度。
(() => {
  'use strict';
  const groups = [
    ['聊天與 AI 智能', [
      ['messages','訊息操作','編輯、引用和撤回一則測試訊息，重開後核對內容。'],
      ['persona','人格一致性','換話題後，核對角色的稱呼、語氣與知情範圍。'],
      ['modes','對話模式','切換對話模式，確認既有訊息和草稿仍在。'],
      ['memory','記憶與世界書','更正記憶並觸發世界書，核對採用的版本。'],
      ['state','角色狀態','查看角色的行程與狀態，在下一個時段再核對。'],
      ['search','角色搜尋','用別名和作品找人，返回後核對搜尋條件。']
    ]],
    ['社交與角色生態', [
      ['create','角色創建器','建立測試角色，重開後核對名稱、設定和頭像。'],
      ['identity','多身份','切換身分，確認各自的聊天與草稿互不混用。'],
      ['group','群聊','翻閱舊訊息，核對順序、發言者和回覆對象。'],
      ['block','封鎖管理','使用測試對象驗證封鎖及解除後的可見範圍。'],
      ['angel','ANGEL.NET','預覽貼文，確認可見對象與選取的身分。'],
      ['diary','交換日記','重開日記，核對日期、作者與互相回覆的內容。'],
      ['roundtable','圓桌會議','核對參與者、發言順序與會議紀錄。']
    ]],
    ['遊戲與虛擬世界', [
      ['neon','新霓市','重開既有存檔，核對時間與持有物品。'],
      ['npc','NPC 模擬','隔一段時間回來，確認人物日程合理延續。'],
      ['phone','NEON OS','切換兩個應用，再回到原本的畫面。'],
      ['home','住宅裝修','移動家具並儲存，重開後核對位置。'],
      ['board','桌遊','暫停再繼續，核對盤面和現在輪到誰。'],
      ['trpg','TRPG','確認各玩家只能看見自己能取得的線索。'],
      ['arg','ARG','解開一條線索，重開後確認解謎進度。'],
      ['story','多周目劇情','讀取另一條分支，確認原存檔仍能開啟。'],
      ['life','生活小遊戲','做完一項日常活動，核對結果只記錄一次。']
    ]],
    ['創作與個人化', [
      ['theme','主題工坊','預覽後取消，確認原主題和未儲存草稿。'],
      ['emoji','表情包','新增表情，確認輸入面板能找到並預覽。'],
      ['art','美術工坊','建立作品，復原一次編輯，再重開草稿。'],
      ['music','音樂房','播放、暫停再繼續，核對曲目與播放位置。'],
      ['media','素材庫','用名稱找素材，檢查預覽與來源標示。'],
      ['widget','桌面小組件','調整位置後重開，核對尺寸與排列。'],
      ['creator','創作者中心','儲存作品草稿，檢查預覽和發布範圍。']
    ]],
    ['基礎系統', [
      ['events','統一事件匯流排','在兩個頁面核對同一事件，確認沒有重複。'],
      ['notices','通知中心','從通知回到來源，核對未讀數已更新。'],
      ['global','全局搜尋','跨應用搜尋，再由結果回到正確項目。'],
      ['billing','帳務與會員','用既有明細核對會員狀態與餘額，不需消費。'],
      ['sync','跨裝置同步','用測試資料比對兩台裝置與衝突提示。'],
      ['mcp','MCP 與 Skills','在測試環境撤銷授權，確認工具停止存取。'],
      ['health','診斷中心','查看測試錯誤，確認已隱藏金鑰與個資。'],
      ['feedback','反饋中心','開啟回報預覽，核對附件範圍再取消。']
    ]]
  ];
  const $ = id => document.getElementById('hp-' + id);
  const panel = $('review'), toggle = $('review-toggle'), guide = document.getElementById('hpview');
  const boxes = new Map(), sections = [], manual = $('manual'), warning = $('save-error');
  const W = window.WOS;
  const key = () => 'warmth.local.review.v1.' + JSON.stringify(W?.draftOwner?.() || '');
  let owner, saved, revision = 0;
  function add(parent,tag,text) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    parent.append(node);
    return node;
  }
  for (const [title,rows] of groups) {
    const group = add($('groups'),'details');
    group.className = 'hp-card';
    group.open = !sections.length;
    const summary = add(group,'summary');
    add(summary,'b',title);
    const count = add(summary,'span');
    sections.push({count,rows});
    for (const [id,label,hint] of rows) {
      const row = add(group,'label');
      const input = add(row,'input');
      input.type = 'checkbox';
      input.value = id;
      const info = add(row,'span');
      add(info,'b',label);
      add(info,'small',hint);
      boxes.set(id,input);
    }
  }
  const progress = $('progress');
  progress.max = boxes.size;
  function read() {
    const data = JSON.parse(localStorage.getItem(owner) ?? '[]');
    if (!Array.isArray(data) || data.some(id=>!boxes.has(id))) throw Error('unknown review');
    return new Set(data);
  }
  function display(state, error='') {
    saved = state;
    revision++;
    for (const [id,box] of boxes) box.checked = saved.has(id);
    for (const {count,rows} of sections) count.textContent = rows.filter(([id])=>saved.has(id)).length + ' / ' + rows.length;
    progress.value = saved.size;
    $('percent').textContent = Math.round(100 * progress.value / progress.max) + '%';
    $('summary').textContent = '手動驗收進度　' + saved.size + ' / ' + boxes.size;
    $('clear').disabled = !saved.size && !error;
    warning.hidden = !error;
    warning.textContent = error;
    manual.hidden = true;
    manual.value = '';
    $('copy-result').textContent = '';
  }
  function refresh() {
    owner = key();
    try { display(read()); }
    catch { display(new Set(), '讀不到這份驗收紀錄，已保留原資料。可重開頁面，或確認後重設清單。'); }
  }
  function change(box) {
    if (owner !== key()) { refresh(); return; }
    let next;
    try {
      if (box) {
        next = read();
        if (box.checked) next.add(box.value);
        else next.delete(box.value);
      } else next = new Set();
      if (next.size) localStorage.setItem(owner, JSON.stringify([...next]));
      else localStorage.removeItem(owner);
      display(next);
    } catch {
      display(saved, '這次變更無法儲存，已還原勾選。請檢查瀏覽器儲存空間或重開頁面。');
    }
  }
  $('groups').addEventListener('change',event=>change(event.target));
  $('clear').onclick = () => {
    if (confirm('清除目前身分在此裝置上的手動驗收紀錄？新手教學進度會保留。')) change(null);
  };
  $('copy').onclick = async () => {
    if (owner !== key()) { refresh(); return; }
    const version = revision;
    const lines = ['餘溫 WARMTH｜功能驗收清單', $('summary').textContent + '　' + $('percent').textContent];
    groups.forEach(([title,rows],i)=>{
      lines.push('',title + '　' + sections[i].count.textContent);
      for (const [id,label,hint] of rows) lines.push((saved.has(id)?'- [x] ':'- [ ] ') + label + '　' + hint);
    });
    const text = lines.join('\n');
    try {
      await navigator.clipboard.writeText(text);
      if (version !== revision) return;
      manual.hidden = true;
      $('copy-result').textContent = '已複製全部 ' + boxes.size + ' 項與勾選狀態。';
    } catch {
      if (version !== revision) return;
      manual.value = text;
      manual.hidden = false;
      manual.focus();
      manual.select();
      $('copy-result').textContent = '無法自動複製，請複製下方已選取的全文。';
    }
  };
  function show(open) {
    guide.hidden = open;
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? '指南' : '驗收';
    if (open) {
      refresh();
      panel.scrollTop = 0;
      $('review-title').focus({preventScroll:true});
    } else {
      revision++;
      toggle.focus({preventScroll:true});
    }
  }
  toggle.onclick = () => show(panel.hidden);
  toggle.hidden = false;
  const back = () => {
    if (panel.hidden) return false;
    show(false);
    return true;
  };
  document.querySelector('[data-h="back"]').addEventListener('click',e=>{
    if (back()) e.stopImmediatePropagation();
  },true);
  document.addEventListener('keydown',e=>{
    if (e.key === 'Escape' && !e.isComposing && back()) { e.preventDefault(); e.stopPropagation(); }
  },true);
  if (W?.handleBack) {
    const prior = W.handleBack;
    W.handleBack = function () { return back() || prior.apply(this, arguments); };
  }
  window.addEventListener('storage',e=>{
    if (!panel.hidden && (e.key === null || e.key === owner || e.key === 'yowen_session')) refresh();
  });
  window.addEventListener('pageshow',()=>{ if (!panel.hidden) refresh(); });
})();
