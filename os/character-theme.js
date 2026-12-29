(() => {
  const themes = new Map([
    ['', '沿用原有主題'],
    ['letter', '和紙書信'],
    ['velvet', '古典金框'],
    ['trial', '幾何審判'],
    ['film', '底片攝影'],
    ['campus', '校園手帳'],
    ['y2k', 'Y2K 星泡'],
    ['metro', '賽博都市']
  ]);
  const codes = [...themes.keys()].filter(Boolean), prefs = window.YWPreferences.chat;
  const here = document.currentScript?.src || new URL('os/character-theme.js', location.href).href;
  const base = new URL('character-themes/', here).href;
  function read(id) {
    const code = prefs.theme(id);
    return themes.has(code) ? code : '';
  }

  // ---------- 樣式：骨架一份、每款一份，用到才載 ----------
  const sheets = new Map();
  function sheet(name) {
    if (!sheets.has(name)) sheets.set(name, new Promise((done) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = base + name + '.css';
      link.dataset.ct = name;
      link.onload = () => done(true);
      link.onerror = () => { sheets.delete(name); link.remove(); done(false); };
      document.head.append(link);
    }));
    return sheets.get(name);
  }
  // 骨架一定排在前面，主題檔才蓋得過去
  const load = (code) => Promise.all([sheet('base'), code && sheet(code)]).then(() => shield());

  // ---------- 疊在任何一款聊天排版上面都乾淨 ----------
  // 聊天排版（data-chat-style／data-chat-kit）替房間畫的東西，碰到「有角色固定主題的房間」就讓開：
  // 在那些規則最後一個對象補上 :not(:where(…))。權重是 0，其他房間的結果完全不變。
  const LAYOUT = /data-chat-(?:style|kit)/, PART = /\.(?:c[rt]-|x[a-z]{1,3}[-.\s:,)]|y(?:vp|sg)|emo|stk|tpbtn|pk-|mcard|kc-|xch|vk-|hint|d[123]\b|gls|pbtn|gbtn|sf\b)/;
  const AWAY = ':not(:where(.ct-active,.ct-active *,html[data-ct] :is(.cr-sheet,.xm-sheet,.xm-pinbar,.xm-banner,.xp-stopgen,.yw-newmsg),html[data-ct] :is(.cr-sheet,.xm-sheet,.xm-pinbar,.xm-banner,.xp-stopgen,.yw-newmsg) *))';
  const done = new WeakSet();
  let shielding = false;
  function split(text) {
    const out = [];
    let depth = 0, quote = '', from = 0;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quote) { if (c === quote && text[i - 1] !== '\\') quote = ''; } else if (c === '"' || c === "'") quote = c;
      else if (c === '(' || c === '[') depth++;
      else if (c === ')' || c === ']') depth--;
      else if (c === ',' && !depth) { out.push(text.slice(from, i)); from = i + 1; }
    }
    out.push(text.slice(from));
    return out;
  }
  // 偽元素（::before 之類）要留在最後面
  const aside = (one) => { const s = one.trimEnd(), m = /(?:::[a-z-]+(?:\([^)]*\))?(?::[a-z-]+)*|:(?:before|after))$/i.exec(s); return m ? s.slice(0, m.index) + AWAY + m[0] : s + AWAY; };
  function walk(rules) {
    for (const rule of rules) {
      if (rule.cssRules && !rule.selectorText) { walk(rule.cssRules); continue; }
      const sel = rule.selectorText;
      if (!sel || !LAYOUT.test(sel) || sel.includes('data-ct') || sel.includes('ob-') || sel.includes('ct-active') || !PART.test(sel)) continue;
      rule.selectorText = split(sel).map((one) => (LAYOUT.test(one) && PART.test(one) ? aside(one) : one)).join(',');
    }
  }
  function shield() {
    if (!shielding) {
      shielding = true;
      document.addEventListener('load', (event) => { if (event.target?.tagName === 'LINK') shield(); }, true);
    }
    for (const css of document.styleSheets) {
      if (done.has(css) || css.ownerNode?.dataset?.ct) continue;
      try { walk(css.cssRules); done.add(css); } catch (error) { /* 還沒載完，或不是自己的樣式檔 */ }
    }
  }

  // 有人選過才先載（下一次進聊天室就不會閃一下）；都沒選的話這裡什麼都不做
  try {
    const used = new Set();
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key.includes(prefs.keys.character)) used.add(localStorage.getItem(key)?.replace(/^"|"$/g, ''));
    }
    for (const code of codes) if (used.has(code)) load(code);
  } catch (error) { /* 無痕模式讀不到就等用到再載 */ }

  window.addEventListener('storage',event=>{
    const inst=window.WOS?.instance?.(), id=inst?.__live?.charOf?.[inst.state.who]?.id;
    if (id && (!event.key || event.key.endsWith(prefs.keys.character+id))) inst.setState({});
  });

  /* 選擇器的小卡：真的用那一款的樣式畫一個縮小的聊天室（純圖樣，不進輔助技術） */
  const icon = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  const room = (code) => `<i class="ct-pv" aria-hidden="true"><span class="cr-room ct-active ct-${code} ct-mini"><span class="cr-top"><b class="cr-back">${icon('M15 5l-7 7 7 7')}</b><span class="cr-who"><span class="cr-who-av"><b class="sf"></b></span><span class="ct-ln"></span></span><b class="cr-call">${icon('M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z')}</b></span><span class="cr-list" data-shape="def"><span class="cr-row cr-their g-first g-last"><b class="cr-av"></b><span class="cr-col"><span class="xp-bub"><span class="ct-ln"></span><span class="ct-ln s"></span></span></span></span><span class="cr-row cr-mine g-first g-last"><span class="cr-col"><span class="xp-bub"><span class="ct-ln"></span></span></span></span></span><span class="cr-inbar"><span class="cr-input"></span><b class="cr-send">${icon('M5 12h14M13 6l6 6-6 6')}</b></span></span></i>`;

  // close() queues a close event. A second tap can run before the common
  // dialog cleanup, even if the previous picker is no longer visible.
  const currentPicker=new WeakMap();
  window.YWCharacterTheme = {
    codes,
    load,
    className(id) {
      const code = read(id);
      if (code) load(code);
      return code ? 'ct-active ct-' + code : '';
    },
    /** 目前開著的房間用哪一款：房間外面的面板（更多、長按選單、置頂列）跟著同一套 */
    mark(form) {
      const code = /\bct-active ct-(\w+)/.exec(form || '')?.[1] || '', root = document.documentElement;
      if ((root.dataset.ct || '') === code) return;
      if (code) root.dataset.ct = code; else delete root.dataset.ct;
    },
    name: id => themes.get(read(id)),
    styleMenu(sheet, trigger) {
      const room=trigger?.closest('.cr-room.ct-active');
      if (!room) return;
      const style=getComputedStyle(room);
      for (const prop of ['paper','ink','own','edge','radius']) {
        const key='--ct-'+prop;
        sheet.style.setProperty(key,style.getPropertyValue(key));
      }
      sheet.classList.add('ct-menu');
      sheet.trigger=trigger;
      const close=document.createElement('button');
      close.type='button';
      close.dataset.xm='close';
      close.className='ct-close';
      close.textContent='關閉';
      sheet.querySelector('.xm-peek').prepend(close);
    },
    choose() {
      const inst = window.WOS.instance(), who = inst.state.who;
      const id = inst.__live?.charOf?.[who]?.id;
      const previous=document.getElementById('ct-picker');
      if (previous) {
        if (currentPicker.get(previous)?.()) return;
        if (previous.open) previous.close();
        previous.remove();
      }
      if (!id) return window.WOS.toast('找不到目前角色');
      const owner = window.WOS.draftOwner();
      const dialog = window.WOS.ui.dialog('角色聊天主題');
      dialog.id='ct-picker';
      const current=()=>dialog.open && dialog.isConnected && window.WOS.instance()===inst &&
        window.WOS.draftOwner()===owner && inst.state.who===who && inst.__live?.charOf?.[who]?.id===id;
      currentPicker.set(dialog,current);
      function dismiss(){
        if (dialog.open) dialog.close();
        dialog.remove();
      }
      const selected=read(id);
      dialog.innerHTML='<b>角色聊天主題</b><p>只換和這位的聊天。這位自己的氣泡會先收起來，選「沿用原有主題」就回來；你替這位選的背景照樣用。</p><div role="status"></div><div class="ct-grid" role="group" aria-label="主題"></div>';
      const grid = dialog.querySelector('.ct-grid');
      for (const [code,label] of themes) {
        const option=window.WOS.ui.button(code ? grid : dialog,label,()=>{
          if (!current()) return dismiss();
          if (!prefs.setTheme(id,code)) {
            dialog.querySelector('[role=status]').textContent='無法儲存主題，請檢查本機空間。';
            return;
          }
          window.YWChatLook?.park(inst,who,!!code);
          dismiss();
          inst.setState(inst.state.draft==='/' ? {draft:''} : {});
        });
        option.dataset.theme=code;
        option.setAttribute('aria-pressed',String(selected===code));
        option.autofocus=selected===code;   // 打開時停在目前這一款，不會像同時選了兩個
        if (code) option.insertAdjacentHTML('afterbegin', room(code));
      }
      dialog.insertBefore(dialog.querySelector('[data-theme=""]'), grid);
      window.WOS.ui.button(dialog,'取消',dismiss);
      document.body.append(dialog);
      try { dialog.showModal(); } catch (error) { dialog.remove(); throw error; }
      for (const code of codes) load(code).then(()=>{
        if (dialog.isConnected && dialog.open)
          dialog.querySelector(`[data-theme="${code}"]`)?.classList.add('ready');
      });
    }
  };
})();
