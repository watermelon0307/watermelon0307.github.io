// 全局功能驗收只記錄手動勾選，清單項目用穩定代碼識別，翻譯或改順序不改變進度。
(() => {
  'use strict';
  const features = [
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
  const priorities = [
    ['P0 · 基礎穩定性', [
      ['connect','修復 API 與 Gateway 連線問題','確認連線診斷能指出失敗的環節，恢復後可重試。'],
      ['account','修復登入、額度及重複扣款','用測試帳本比對失效登入、同筆重送和退款的明細。'],
      ['save','完善資料保存與自動備份','從測試備份還原，核對筆數並驗證中斷時可回復。'],
      ['actions','清除無效按鈕及假功能','逐頁操作主要入口，確認成功可回查、失敗有原因。'],
      ['diagnosis','建立錯誤監控與測試機制','確認診斷記錄能辨識故障、隱去機密，且回歸測試能重現。']
    ]],
    ['P1 · 核心聊天體驗', [
      ['prompt','重構 AI 角色提示詞引擎','檢視送出前預覽，核對人格、歷史與世界書的順序。'],
      ['ooc','完善防 OOC 系統','以不同話題查核角色語氣、關係界線及劇情時間點。'],
      ['memory','升級長期記憶 3.0','更正、撤回再重建索引，確認舊內容不再被引用。'],
      ['book','完成世界書動態注入','比對觸發預覽與實際採用詞條，包含未解鎖章節。'],
      ['stream','優化聊天介面及串流輸出','確認組字、停止回覆、重試與捲動不丟字或重送。'],
      ['call','完善語音通話與訊息操作','測試拒絕權限、結束通話及訊息引用和撤回。']
    ]],
    ['P2 · 產品體驗', [
      ['design','統一設計規範','核對共用控制項的鍵盤焦點、停用、錯誤及窄螢幕狀態。'],
      ['themes','完善九套主題','逐套檢查對比度、文字換行與角色的專屬配色。'],
      ['studio','升級 Theme Studio','編輯主題並測試預覽、取消、套用和草稿復原。'],
      ['os','優化 WARMTH OS','核對多視窗、切換身分、位置還原與鍵盤操作。'],
      ['roles','完善角色創建器與搜尋引擎','以匯入或新建的角色核對姓名、別名、標籤及作品搜尋。']
    ]],
    ['P3 · 大型生態', [
      ['social','重構 ANGEL.NET 社交引擎','核對發文身分、可見範圍、封鎖與通知是否一致。'],
      ['city','建立新霓市持續型世界','以測試存檔核對再次進入時的時間和事件，不重複結算。'],
      ['games','完善娛樂與跑團系統','驗證回合交接、退出與接續，檢查各自的可見內容。'],
      ['events','整合跨模組事件及通知','同一事件只通知一次，點擊回到正確的來源。'],
      ['routing','完善模型路由','比對實際模型與選取項，確認服務失敗時有明確狀態。']
    ]]
  ];
  const $ = id => document.getElementById('hp-' + id);
  const panel = $('review'), toggle = $('review-toggle'), guide = document.getElementById('hpview');
  const boxes = new Map(), sections = [], manual = $('manual'), warning = $('save-error');
  const W = window.WOS;
  // 保留舊版功能驗收鍵，兩份紀錄使用獨立儲存區，不互相換算完成率。
  let groups, title, prefix;
  const current = () => (W?.isCurrentProfile?.() ?? window.YWIdn?.isCurrent?.()) !== false;
  const key = () => !current() ? null : prefix + JSON.stringify(W?.draftOwner?.() || '');
  let owner, saved, revision = 0;
  function add(parent,tag,text) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    parent.append(node);
    return node;
  }
  const progress = $('progress');
  const switches = [...$('lists').querySelectorAll('button')];
  function selectList(planning) {
    groups = planning ? priorities : features;
    title = planning ? '開發進度清單' : '功能驗收清單';
    prefix = planning ? 'warmth.local.priority.v1.' : 'warmth.local.review.v1.';
    $('review-title').textContent = title;
    $('copy').textContent = planning ? '複製開發進度清單' : '複製完整驗收清單';
    manual.setAttribute('aria-label', '手動複製' + title);
    $('hint').textContent = planning
      ? '按優先順序逐項核對。勾選只代表你在此裝置上的檢查進度，與專案發佈狀態分開。'
      : '親自測試後再勾選。進度按身分保存在這台裝置，與新手教學和自動測試分開計算。';
    for (const button of switches) button.setAttribute('aria-pressed',String((button.value==='plan')===planning));
    boxes.clear();
    sections.length = 0;
    $('groups').replaceChildren();
    for (const [heading,rows] of groups) {
      const group = add($('groups'),'details');
      group.className = 'hp-card';
      group.open = !sections.length;
      const summary = add(group,'summary');
      add(summary,'b',heading);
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
    progress.max = boxes.size;
    refresh();
    panel.scrollTop = 0;
  }
  for (const button of switches) button.onclick = () => {
    if (button.getAttribute('aria-pressed')!=='true') selectList(button.value==='plan');
  };
  function read() {
    const data = JSON.parse(localStorage.getItem(owner) ?? '[]');
    if (!Array.isArray(data) || data.some(id=>!boxes.has(id))) throw Error('unknown review');
    return new Set(data);
  }
  function display(state, error='') {
    saved = state;
    revision++;
    for (const [id,box] of boxes) {
      box.checked = saved.has(id);
      box.disabled = !owner;
    }
    $('copy').disabled = !owner;
    for (const {count,rows} of sections) count.textContent = rows.filter(([id])=>saved.has(id)).length + ' / ' + rows.length;
    progress.value = saved.size;
    $('percent').textContent = Math.round(100 * progress.value / progress.max) + '%';
    $('summary').textContent = '手動驗收進度　' + saved.size + ' / ' + boxes.size;
    $('clear').disabled = !owner || (!saved.size && !error);
    warning.hidden = !error;
    warning.textContent = error;
    manual.hidden = true;
    manual.value = '';
    $('copy-result').textContent = '';
  }
  function refresh() {
    owner = key();
    if (!owner) return display(new Set(), '帳號已切換。請重新開啟頁面，載入目前帳號的驗收紀錄。');
    try { display(read()); }
    catch { display(new Set(), '讀不到這份驗收紀錄，已保留原資料。可重開頁面，或確認後重設清單。'); }
  }
  function change(box) {
    if (!owner || owner !== key()) { refresh(); return; }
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
    if (confirm('清除目前身分在此裝置上的「' + title + '」紀錄？另一份清單和新手教學會保留。')) change(null);
  };
  $('copy').onclick = async () => {
    if (!owner || owner !== key()) { refresh(); return; }
    const version = revision;
    const lines = ['餘溫 WARMTH｜' + title, $('summary').textContent + '　' + $('percent').textContent];
    groups.forEach(([title,rows],i)=>{
      lines.push('',title + '　' + sections[i].count.textContent);
      for (const [id,label,hint] of rows) lines.push((saved.has(id)?'- [x] ':'- [ ] ') + label + '　' + hint);
    });
    const text = lines.join('\n');
    try {
      await navigator.clipboard.writeText(text);
      if (version !== revision || owner !== key()) return;
      manual.hidden = true;
      $('copy-result').textContent = '已複製全部 ' + boxes.size + ' 項與勾選狀態。';
    } catch {
      if (version !== revision || owner !== key()) return;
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
      if (!groups) selectList(false);
      else refresh();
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
    if (!panel.hidden && (e.key === null || e.key === owner || e.key === 'yowen_session' || e.key === 'yowen_supabase_auth_v1')) refresh();
  });
  window.addEventListener('pageshow',()=>{ if (!panel.hidden) refresh(); });
})();
