// 僅在設定頁開啟，文字以純文字顯示。復原不發送訊息或呼叫 API。
(function (W) {
  'use strict';
  if (!W || !W.draftRecovery) return;
  const titles = { outgoing:'送出結果未確認', direct:'私聊草稿', group:'群聊草稿', 'vn-bookmark':'待存的劇情書籤', routine:'角色作息草稿', 'card-import':'未完成的角色匯入', 'chat-import':'未完成的 DeepSeek 匯入' };
  const date = time => time ? new Date(time).toLocaleString() : '時間不詳';
  let dialog;
  function close() {
    if (dialog) {
      dialog.close();
      dialog.remove();
      dialog = null;
    }
  }
  function append(host, tag, text, cls) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (cls) el.className = cls;
    host.appendChild(el);
    return el;
  }
  const button = window.WOS.ui.button;
  function display(feedback) {
    dialog.replaceChildren();
    const header = append(dialog,'header');
    append(header,'h2','最近復原').id = 'rec-title';
    button(header,'關閉',close);
    const main = append(dialog,'section');
    const status = append(main,'p',feedback,'rec-status');
    status.setAttribute('role','status');
    let data, dormant;
    try { data = W.draftRecovery(); dormant = W.dormantDrafts?.(); }
    catch (_) { status.textContent = '讀取失敗，請檢查瀏覽器儲存權限。'; return; }
    if (!data.signedIn) { status.textContent = '請先登入以查看此帳號的紀錄。'; return; }
    append(main,'p','僅限目前帳號及這台裝置。分頁副本會在關閉分頁後清除。這裡不會傳送訊息或重試任務。');
    const owner = W.draftOwner();
    if (dormant) {
      const card = append(main,'article',null,'rec-dormant');
      append(card,'strong','已關閉本機保存，仍有 ' + dormant.count + ' 筆舊紀錄');
      append(card,'p','可能包含聊天草稿、待核對的文字、書籤或匯入進度。尚未讀取這些內容。關閉視窗可先保留原狀。');
      const actions = append(card,'div',null,'rec-choices');
      function decide(keep) {
        const message = keep ?
          '啟用跨分頁保存並讀取 ' + dormant.count + ' 筆舊紀錄？\n私聊與群聊草稿、待核對的文字、書籤與匯入進度會以明文保存在此瀏覽器，登出後仍保留。共用裝置請勿開啟。' :
          '永久清除這個帳號在此瀏覽器殘留的 ' + dormant.count + ' 筆舊紀錄？\n目前分頁的文字與其他帳號不受影響。清除後無法復原。';
        if (!confirm(message)) return;
        if (!dialog || !card.isConnected || !dialog.contains(card)) return;
        if (owner !== W.draftOwner()) return close();
        let feedback;
        try {
          if (keep) dormant.resume(); else dormant.clear();
          feedback = keep ? '已開啟本機保存。請逐項核對，這裡不會自動送出內容。' : '已清除舊紀錄，本機保存仍關閉。';
        } catch (_) { feedback = '紀錄已變動或無法更新，請重新核對筆數與儲存權限。'; }
        document.dispatchEvent(new Event('wos:draftchange'));
        display(feedback);
      }
      button(actions,'保留並啟用',()=>decide(true));
      button(actions,'清除舊紀錄',()=>decide(false));
    }
    let edits = [];
    try {
      const records = JSON.parse(localStorage.getItem('warmth.char.src') || '{}');
      edits = Object.entries(records).filter(([,r])=>r?.wip && r.wipOwner===owner).sort((a,b)=>b[1].wipAt-a[1].wipAt);
    } catch (_) { append(main,'p','角色草稿讀取失敗。'); }
    if (edits.length) window.WOS.ui.list(main,edits,(item,[id,rec])=>{
      const card = append(item,'article');
      append(card,'strong','角色編輯草稿');
      append(card,'time',date(rec.wipAt));
      const damaged=Object.hasOwn(rec,'wipCheck') && rec.wipCheck!==W.draftChecksum([id,owner],rec.wipAt,rec.wip);
      if (damaged) {
        append(card,'p','草稿校驗失敗，未套用至角色。請先下載副本再核對。');
        button(card,'下載原始草稿',()=>{
          if (owner!==W.draftOwner()) return close();
          const link=document.createElement('a');
          link.href=URL.createObjectURL(new Blob([JSON.stringify(rec.wip)],{type:'application/json'}));
          link.download='character-draft.json';
          link.click();
          setTimeout(()=>URL.revokeObjectURL(link.href),1000);
        });
        button(card,'捨棄損壞的草稿',()=>{
          if (!confirm('這會永久移除損壞的編輯草稿，保留角色與已儲存版本。確定移除？')) return;
          try {
            const all=JSON.parse(localStorage.getItem('warmth.char.src')), latest=all[id];
            if (owner!==W.draftOwner() || JSON.stringify(latest)!==JSON.stringify(rec)) throw Error();
            for (const key of ['wip','wipOwner','wipAt','wipCheck']) delete latest[key];
            localStorage.setItem('warmth.char.src',JSON.stringify(all));
            display('已移除損壞的編輯草稿。');
          } catch (_) { display('草稿已變更或移除失敗。'); }
        });
        return;
      }
      button(card,'回到角色編輯器',()=>{
        try {
          const latest=JSON.parse(localStorage.getItem('warmth.char.src'))[id];
          if (owner!==W.draftOwner() || !latest.wip || latest.wipOwner!==owner || latest.wipAt!==rec.wipAt) throw Error();
          sessionStorage.setItem('warmth.charset.open',JSON.stringify({id,t:Date.now(),owner}));
          close();
          W.go('Create.html');
        } catch (_) { display('草稿已變更或無法讀取。'); }
      });
    });
    if (!data.items.length && !edits.length && !dormant) append(main,'p','目前沒有待復原項目。','rec-empty');
    function resolve(row, choice) {
      const tab = choice === 'tab';
      if (!confirm(tab ? '將本分頁的文字存為本機草稿，取代原本的本機版本？' : '捨棄這一份分頁副本？其他版本會保留。')) return;
      try {
        row.resolve(choice);
        display(tab ? '已更新本機草稿。重新進入對話即可查看。' : '已捨棄這一份分頁副本。');
      } catch (_) { display('處理失敗。請先核對最新版本與可用空間。'); }
    }
    for (const row of data.items) {
      const article = append(main,'article');
      const task = !['direct','group','outgoing'].includes(row.kind);
      const tag = row.damaged ? '校驗失敗' : row.conflict ? '版本衝突' : row.shared ? '本機' : '分頁';
      const line = append(article,'div',null,'rec-line');
      append(line,'strong',titles[row.kind]);
      append(line,'span',tag,row.damaged || row.conflict ? 'rec-warn' : '');
      append(article,'time',date(row.time));
      if (row.damaged) {
        append(article,'p','內容可能已損壞，請保留分頁並回到原頁面核對，這裡不會覆寫。');
        continue;
      }
      if (task) {
        append(article,'p',row.kind === 'vn-bookmark' ? '請回到原對話的劇情書籤核對存檔。' :
          row.kind === 'routine' ? '請回到跟這位角色的聊天，按 ＋ 打開「TA 的一天」，在固定作息核對草稿。' :
          row.kind === 'chat-import' ? '請到「從 DeepSeek 匯入」選回同一段聊天，核對進度。接續時不會呼叫 AI。' :
          '請到角色匯入重新選擇原檔，核對已建立的角色後再接續。');
        if (row.conflict) button(article,'捨棄衝突副本',()=>resolve(row,'local'));
        continue;
      }
      if (row.kind === 'outgoing') append(article,'p','可能已送達。請先核對對話再決定是否另行傳送。');
      const box = append(article,'div');
      const toggle = button(article,row.conflict?'比對版本':'查看草稿',()=>{
        if (box.childElementCount) {
          box.replaceChildren();
          toggle.textContent = row.conflict ? '比對版本' : '查看草稿';
          toggle.setAttribute('aria-expanded','false');
          return;
        }
        let preview;
        try { preview = row.preview(); }
        catch (_) { display('版本已變更，請重新核對。'); return; }
        function show(name,text) {
          append(box,'h3',name);
          append(box,'pre',text === null ? '目前沒有本機草稿' : text);
        }
        if (row.shared || row.conflict) show('本機版本',preview.local);
        if (!row.shared || row.conflict) show('分頁副本',preview.tab);
        if (row.snapshot && !row.conflict) {
          try { show('上一版本',row.snapshot()); } catch (_) { display('版本已變動'); return; }
          button(box,'還原上一版',()=>{
            if (!confirm('用上一版取代本機草稿？目前這版會保留為上一版。')) return;
            try { row.restorePrevious(); display('已還原本機草稿。請重新進入對話。'); }
            catch (_) { display('還原失敗，請核對最新版本與儲存空間。'); }
          });
        }
        if (row.dismiss && !row.conflict) button(box,'移除待核對副本',()=>{
          if (!confirm('確定已核對對話？移除文字副本後無法復原。')) return;
          try { row.dismiss(); display('已移除副本。'); } catch (_) { display('移除失敗，請重新核對。'); }
        });
        if (row.conflict) {
          const choices = append(box,'div',null,'rec-choices');
          if (row.canReplace) button(choices,'改用分頁版',()=>resolve(row,'tab'),'rec-use');
          button(choices,'捨棄分頁版',()=>resolve(row,'local'));
        }
        toggle.textContent = '收合';
        toggle.setAttribute('aria-expanded','true');
      });
      toggle.setAttribute('aria-expanded','false');
    }
    if (data.history.length) {
      append(main,'h3','本分頁最近處理');
      for (const e of data.history) {
        const p = append(main,'p',titles[e.kind] + (e.usedTab?' · 改用分頁版':' · 捨棄分頁副本'));
        append(p,'time',date(e.time));
      }
    }
    append(main,'h3','其他本機復原工具');
    append(main,'p','主題編輯器可將救援副本另存為草稿。畫室可從作品選單復原上一版畫布。');
    function visit(open) {
      if (owner!==W.draftOwner()) return close();
      close(); open();
    }
    button(main,'開啟主題草稿',()=>visit(()=>W.openApp('#/studio')));
    button(main,'開啟畫室作品',()=>visit(()=>W.go('Paint.html')));
    button(main,'重新整理',()=>display());
    if (dialog.open) header.querySelector('button').focus();
  }
  W.openRecovery = function () {
    close();
    dialog = window.WOS.ui.dialog('最近復原','yw-recovery');
    document.body.append(dialog);
    dialog.setAttribute('aria-labelledby','rec-title');
    dialog.addEventListener('cancel',e=>{ e.preventDefault(); close(); });
    display();
    dialog.showModal();
  };
  window.addEventListener('storage',e=>{
    if (!dialog) return;
    if (!e.key || e.key === 'yowen_session' || e.key.startsWith('yw.idn') ||
        (e.key.startsWith('yw.localDraft.') && (e.key.endsWith('.enabled') || dialog.querySelector('.rec-dormant')))) close();
  });
  window.addEventListener('pagehide',close);
  document.addEventListener('wos:hidden',close);
  document.addEventListener('visibilitychange',()=>{ if (document.hidden) close(); });
})(window.WOS);
