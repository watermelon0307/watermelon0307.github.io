// Only loaded by Letters.dc.html. Shared helpers live in ../adapters.js.
'use strict';
window.WOS?.bindPageAdapter?.('Letters', function ({
  W, LIVE, loadScript, demoSafe, hashHue, hsl, lastChar
}) {
  // ============================================================
  // 信箱：真的慢信（讀信、寫信、燒信都寫回 App 本體；TA 的回信由後端安排）
  // ============================================================
  W.adapt('Letters', function (inst) {
    if (!LIVE) return;
    clearInterval(inst.tick);
    inst.setState({letters:[],readId:null,trackId:null});
    const status=document.createElement('button');
    status.type='button';
    status.className='mail-state';
    status.textContent='正在整理信箱…';
    status.disabled=true;
    const root=W.root();
    root.append(status);
    const write=root.querySelector('[aria-label="寫一封信"]');
    if (write) write.disabled=true;
    let retired=false;
    window.addEventListener('wos:discard',()=>{retired=true;});
    async function load() {
      status.disabled=true;
      if (await loadScript('letter-box.js') && window.WarmthLetters) {
        if (!retired && W.isCurrentProfile?.()!==false)
          await window.WarmthLetters.mount(inst,W,{status,write,demoSafe,hashHue,hsl,lastChar});
      } else if (!retired) {
        document.querySelector('script[data-wos-src="letter-box.js"]')?.remove();
        status.textContent='載入信箱失敗，點此重試';
        status.disabled=false;
        status.onclick=load;
      }
    }
    W.hold(load());
  });
});
