// 僅在設定頁開啟，文字以純文字顯示。復原不發送訊息或呼叫 API。
(function (W) {
  'use strict';
  if (!W || !W.draftRecovery) return;
  const titles = { direct:'私聊草稿', group:'群聊草稿', 'vn-bookmark':'待存的劇情書籤', 'card-import':'未完成的角色匯入', 'chat-import':'未完成的 DeepSeek 匯入' };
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
  function button(host, label, fn, cls) {
    const btn = append(host, 'button', label, cls);
    btn.type = 'button';
    btn.onclick = fn;
    return btn;
  }
  function display(feedback) {
    dialog.replaceChildren();
    const header = append(dialog,'header');
    append(header,'h2','最近復原').id = 'rec-title';
    button(header,'關閉',close);
    const main = append(dialog,'section');
    const status = append(main,'p',feedback,'rec-status');
    status.setAttribute('role','status');
    let data;
    try { data = W.draftRecovery(); }
    catch (_) { status.textContent = '讀取失敗，請檢查瀏覽器儲存權限。'; return; }
    if (!data.signedIn) { status.textContent = '請先登入以查看此帳號的紀錄。'; return; }
    append(main,'p','僅限目前帳號及這台裝置。分頁副本會在關閉分頁後清除。這裡不會傳送訊息或重試任務。');
    if (!data.items.length) append(main,'p','目前沒有待復原項目。','rec-empty');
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
      const task = row.kind !== 'direct' && row.kind !== 'group';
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
          row.kind === 'chat-import' ? '請到「從 DeepSeek 匯入」選回同一段聊天，核對進度。接續時不會呼叫 AI。' :
          '請到角色匯入重新選擇原檔，核對已建立的角色後再接續。');
        if (row.conflict) button(article,'捨棄衝突副本',()=>resolve(row,'local'));
        continue;
      }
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
    button(main,'重新整理',()=>display());
    if (dialog.open) header.querySelector('button').focus();
  }
  W.openRecovery = function () {
    close();
    dialog = append(document.body,'dialog',null,'yw-recovery');
    dialog.setAttribute('aria-labelledby','rec-title');
    dialog.addEventListener('cancel',e=>{ e.preventDefault(); close(); });
    display();
    dialog.showModal();
  };
  window.addEventListener('storage',e=>{
    if (dialog && (!e.key || e.key === 'yowen_session' || e.key.startsWith('yw.idn'))) close();
  });
  window.addEventListener('pagehide',close);
  document.addEventListener('wos:hidden',close);
  document.addEventListener('visibilitychange',()=>{ if (document.hidden) close(); });
})(window.WOS);
