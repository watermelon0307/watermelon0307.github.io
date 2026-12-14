// 收藏夾介面鎖。僅保留加鹽驗證值，解鎖狀態不寫入儲存空間。
window.installArchiveLock = function (conceal, reveal) {
  const key='warmth.archive.lock.v1';
  const gate=document.querySelector('#ar-gate'), form=gate.querySelector('form');
  const pin=form.elements.pin, repeat=form.elements.again;
  const manage=document.querySelector('#ar-security'), lock=document.querySelector('#ar-lock');
  const output=form.querySelector('output'), cancel=form.querySelector('[data-cancel]');
  let generation=0, locked=false, mode='', setting;
  const covered=()=>document.hidden || document.documentElement.matches('.wos-covered,.wos-parked');
  function read() {
    try { return localStorage.getItem(key); } catch { return 'unavailable'; }
  }
  async function digest(value,salt) {
    const encode=s=>new TextEncoder().encode(s);
    const material=await crypto.subtle.importKey('raw',encode(value),'PBKDF2',false,['deriveBits']);
    const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:encode(salt),iterations:600000,hash:'SHA-256'},material,256);
    return btoa(String.fromCharCode(...new Uint8Array(bits)));
  }
  function panel(next) {
    generation++;
    mode=next;
    form.reset();
    output.textContent='';
    form.querySelector('[type=submit]').disabled=false;
    repeat.disabled=next!=='setup';
    repeat.parentElement.hidden=repeat.disabled;
    cancel.textContent=next==='unlock'?'返回':'取消';
    form.querySelector('h2').textContent={setup:'設定隱私鎖',unlock:'收藏夾已鎖定',remove:'停用隱私鎖'}[next];
    form.querySelector('[type=submit]').textContent={setup:'設定並鎖定',unlock:'解鎖',remove:'確認停用'}[next];
    if (!gate.open) gate.showModal();
    if (!covered()) pin.focus();
  }
  function update(on) {
    setting=read();
    locked=on && setting!==null;
    lock.hidden=setting===null;
    manage.textContent=setting===null?'設定鎖':'停用鎖';
    document.body.classList.toggle('archive-locked',locked);
    document.querySelector('#fav').inert=locked;
    if (locked) {
      conceal();
      panel('unlock');
    } else {
      generation++;
      form.reset();
      gate.close();
      reveal();
    }
  }
  manage.onclick=()=>panel(setting===null?'setup':'remove');
  lock.onclick=()=>{
    update(true);
    try { localStorage.setItem(key+'.now',String(Date.now())); } catch {}
  };
  gate.oncancel=e=>{e.preventDefault();cancel.click();};
  cancel.onclick=()=>{
    generation++;
    form.reset();
    if (locked) {
      panel('unlock');
      if (window.WOS?.live) window.WOS.back(); else history.back();
    } else gate.close();
  };
  form.onsubmit=async e=>{
    e.preventDefault();
    const seq=++generation, value=pin.value;
    const submit=form.querySelector('[type=submit]');
    output.textContent='';
    if (!window.crypto?.subtle) {output.textContent='此環境無法安全驗證密碼';return;}
    if (mode==='setup' && value!==repeat.value) {output.textContent='兩次密碼不同';return;}
    submit.disabled=true;
    try {
      const record=mode==='setup'?{salt:crypto.randomUUID()}:JSON.parse(setting);
      const hash=await digest(value,record.salt);
      if (seq!==generation) return;
      if (read()!==setting || covered()) {update(true);return;}
      if (mode==='setup') {
        localStorage.setItem(key,JSON.stringify({salt:record.salt,hash}));
        update(true);
      } else if (record.hash===hash) {
        if (mode==='remove') localStorage.removeItem(key);
        update(false);
      } else {
        form.reset();
        output.textContent='密碼不正確';
        pin.focus();
      }
    } catch {output.textContent='無法驗證或儲存隱私鎖設定';}
    finally {if (seq===generation) submit.disabled=false;}
  };
  function background() {
    if (setting!==null) update(true);
    else if (gate.open) cancel.click();
  }
  document.addEventListener('visibilitychange',()=>{if (covered()) background();});
  window.addEventListener('pagehide',background);
  window.addEventListener('pageshow',()=>{if (setting!==read()) update(true);});
  new MutationObserver(()=>{if(covered()) background();}).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
  window.addEventListener('storage',e=>{if (setting!==read() || (setting && e.key?.endsWith(key+'.now'))) update(true);});
  update(true);
};
