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
  const key = id => 'warmth.chat.look.character.' + id;
  function read(id) {
    try {
      const code = id && localStorage.getItem(key(id));
      return themes.has(code) ? code : '';
    } catch { return ''; }
  }
  window.YWCharacterTheme = {
    className(id) {
      const code = read(id);
      return code ? 'ct-active ct-' + code : '';
    },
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
      if (!id) return window.WOS.toast('找不到目前角色');
      const dialog = document.createElement('dialog');
      dialog.id='ct-picker';
      dialog.setAttribute('aria-label','角色聊天主題');
      dialog.innerHTML='<b>角色聊天主題</b><p>只變更目前角色在這台裝置的聊天外觀。</p>';
      for (const [code,label] of themes) {
        const option=document.createElement('button');
        option.dataset.theme=code;
        option.textContent=label;
        option.setAttribute('aria-pressed',String(read(id)===code));
        option.onclick=()=>{
          if (inst.__live?.charOf?.[inst.state.who]?.id!==id) return dialog.close();
          try {
            if (code) localStorage.setItem(key(id),code);
            else localStorage.removeItem(key(id));
          } catch { window.WOS.toast('無法儲存主題'); return; }
          inst.setState(inst.state.draft==='/' ? {draft:''} : {});
          dialog.close();
        };
        dialog.append(option);
      }
      const cancel=document.createElement('button');
      cancel.textContent='取消';
      cancel.onclick=()=>dialog.close();
      dialog.append(cancel);
      dialog.onclose=()=>dialog.remove();
      document.body.append(dialog);
      dialog.showModal();
    }
  };
})();
