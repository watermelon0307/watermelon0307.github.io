// 部分輸入法先結束組字，才送出同一次選字的 Enter。
(() => {
  const states = new WeakMap();
  const isDraft = target => target?.matches?.('textarea#draft, textarea#gdraft, .composer textarea');
  document.addEventListener('compositionstart', ({target}) => {
    if (isDraft(target)) states.set(target, Infinity);
  }, true);
  document.addEventListener('compositionend', ({target}) => {
    if (isDraft(target)) states.set(target, performance.now() + 60);
  }, true);
  document.addEventListener('blur', ({target}) => states.delete(target), true);
  document.addEventListener('keyup', ({target, key}) => {
    if (key === 'Enter' && states.get(target) !== Infinity) states.delete(target);
  }, true);
  document.addEventListener('keydown', e => {
    if (!isDraft(e.target)) return;
    const until = states.get(e.target);
    if (until === undefined) return;
    if (until !== Infinity && (performance.now() >= until || e.key !== 'Enter')) {
      states.delete(e.target);
      return;
    }
    if (e.key !== 'Enter' || e.shiftKey) return;
    // 組字中保留系統原生確認動作。組字結束後避免額外插入換行。
    if (until !== Infinity && !e.isComposing && e.keyCode !== 229) e.preventDefault();
    e.stopPropagation();
  }, true);
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.shiftKey || !isDraft(e.target)) return;
    if (e.isComposing || e.keyCode === 229 || states.has(e.target)) return;
    try {
      if (localStorage.getItem('warmth.chat.sendKey') === 'mod' && !e.ctrlKey && !e.metaKey) {
        e.stopPropagation(); // 保留 textarea 原生換行
      }
    } catch { /* 無儲存權限時沿用預設鍵 */ }
  }, true);
})();

// 只接收聊天文字框上的檔案，純文字貼上和拖曳沿用瀏覽器行為。
window.ywDraftImage = function (id, preview, warn) {
  function receive(e) {
    if (e.target.id !== id || e.defaultPrevented) return;
    const data = e.clipboardData || e.dataTransfer;
    if (!data || !Array.from(data.types).includes('Files')) return;
    e.preventDefault();
    if (e.type === 'dragover') return;
    const file = data.files[0];
    if (data.files.length !== 1 || !file || !/^image\/(jpeg|png|gif|webp|avif|heic|heif)$/i.test(file.type)) {
      warn('請一次貼上或拖入一張照片');
      return;
    }
    preview(file);
  }
  for (const type of ['paste', 'dragover', 'drop']) document.addEventListener(type, receive);
};

(() => {
  const entries = [
    ['search', '搜尋目前對話', '關鍵字（選填）'],
    ['memory', '管理記憶', ''],
    ['model', '查看與設定對話模型', '']
  ];
  const key = 'warmth.chat.recentCommands';
  function recent() {
    try {
      const names = JSON.parse(localStorage.getItem(key));
      return Array.isArray(names) ? names.filter(n => entries.some(([name]) => name === n)) : [];
    } catch { return []; }
  }
  let menu;
  function close() { menu?.remove(); menu = null; }
  window.ywChatCommand = (text, actions, warn) => {
    const match = /^\/(\S*)(?:\s+([\s\S]*))?$/.exec(text.trim());
    if (!match) return false;
    const name = match[1].toLowerCase(), arg = match[2] || '';
    if (!entries.some(([n]) => n === name)) {
      if (!entries.some(([n, label]) => n.startsWith(name) || label.includes(name))) return false;
      warn('請先選擇完整指令');
      return 'keep';
    }
    if (arg && name !== 'search') { warn('這個指令不需要參數'); return 'keep'; }
    if (!actions[name] || actions[name](arg) === false) { warn('功能尚未就緒'); return 'keep'; }
    close();
    try { localStorage.setItem(key, JSON.stringify([name, ...recent().filter(n => n !== name)].slice(0, 5))); } catch {}
    return true;
  };
  function show(box) {
    close();
    if (!box.matches('#draft,#gdraft') || !box.value.startsWith('/')) return;
    const token = box.value.slice(1).split(/\s/)[0].toLowerCase();
    const names = recent();
    const rank = n => names.includes(n) ? names.indexOf(n) : 10;
    const choices = entries.filter(([n,label]) => n.startsWith(token) || label.includes(token))
      .sort(([a],[b]) => rank(a)-rank(b));
    if (!choices.length) return;
    const rect = box.getBoundingClientRect();
    menu = document.createElement('div');
    menu.id = 'yw-commands';
    menu.setAttribute('role','group');
    menu.setAttribute('aria-label','聊天快捷指令');
    menu.style.cssText = 'position:fixed;z-index:99999;left:5%;right:5%;max-width:420px;margin:auto;background:var(--wk-paper,#fff);color:var(--wk-ink,#342d39);border-radius:16px;box-shadow:0 4px 24px #37213a33;padding:6px;overflow:auto;max-height:30vh';
    menu.style.bottom = Math.max(0, innerHeight - rect.top + 6) + 'px';
    for (const [name,label,hint] of choices) {
      const button = document.createElement('button');
      button.type='button';
      button.dataset.command=name;
      button.style.cssText='display:block;width:100%;padding:12px;border:0;background:transparent;color:inherit;text-align:left;font:inherit;font-size:14px;cursor:pointer';
      button.textContent = '/' + name + '  ' + (hint || label) + (names.includes(name) ? ' · 最近使用' : '');
      button.onmousedown = e => e.preventDefault();
      button.onclick = () => {
        const suffix = box.value.replace(/^\/\S*\s*/, '');
        const value = '/' + name + (hint || suffix ? ' ' + suffix : '');
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(box,value);
        box.focus();
        box.dispatchEvent(new Event('input',{bubbles:true}));
        close();
      };
      menu.append(button);
    }
    document.body.append(menu);
  }
  document.addEventListener('input', e => { if (!e.isComposing && e.target.matches('#draft,#gdraft')) show(e.target); });
  document.addEventListener('compositionstart', close);
  document.addEventListener('compositionend', e => { if (e.target.matches('#draft,#gdraft')) show(e.target); });
  document.addEventListener('pointerdown', e => { if (!menu?.contains(e.target)) close(); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
})();
