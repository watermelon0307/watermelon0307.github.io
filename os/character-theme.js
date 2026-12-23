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
  const prefs = window.YWPreferences.chat;
  function read(id) {
    const code = prefs.theme(id);
    return themes.has(code) ? code : '';
  }
  window.addEventListener('storage',event=>{
    const inst=window.WOS?.instance?.(), id=inst?.__live?.charOf?.[inst.state.who]?.id;
    if (id && (!event.key || event.key.endsWith(prefs.keys.character+id))) inst.setState({});
  });
  window.YWCharacterTheme = {
    className(id) {
      const code = read(id);
      return code ? 'ct-active ct-' + code : '';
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
      if (!id) return window.WOS.toast('找不到目前角色');
      const owner = window.WOS.draftOwner();
      const dialog = window.WOS.ui.dialog('角色聊天主題');
      dialog.id='ct-picker';
      dialog.innerHTML='<b>角色聊天主題</b><p>只換和這位的聊天。這位自己的氣泡會先收起來，選「沿用原有主題」就回來；你替這位選的背景照樣用。</p><div role="status"></div>';
      for (const [code,label] of themes) {
        const option=window.WOS.ui.button(dialog,label,()=>{
          if (window.WOS.draftOwner()!==owner || inst.__live?.charOf?.[inst.state.who]?.id!==id) return dialog.close();
          if (!prefs.setTheme(id,code)) {
            dialog.querySelector('[role=status]').textContent='無法儲存主題，請檢查本機空間。';
            return;
          }
          window.YWChatLook?.park(inst,who,!!code);
          inst.setState(inst.state.draft==='/' ? {draft:''} : {});
          dialog.close();
        });
        option.dataset.theme=code;
        option.setAttribute('aria-pressed',String(read(id)===code));
      }
      window.WOS.ui.button(dialog,'取消',()=>dialog.close());
      document.body.append(dialog);
      dialog.showModal();
    }
  };
})();
