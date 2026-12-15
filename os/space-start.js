// 先讓房間的進度畫面呈現。被其他視窗覆蓋時，bridge 會暫停這個畫面更新。
// 等畫面可見才載入 Three.js、探測繪圖裝置與準備房間。
const back = () => window.WOS.back();
const exit = document.querySelector('#spback');
exit.addEventListener('click',back);
requestAnimationFrame(() => requestAnimationFrame(async () => {
  try {
    await import('./space-core.js');
  } catch {
    const error = document.querySelector('#spfail');
    document.querySelector('#spveil').hidden = true;
    const panel = document.createElement('div');
    const title = document.createElement('b');
    title.textContent = '房間載入失敗';
    const message = document.createElement('p');
    message.textContent = '請檢查連線後再試。房間存檔會保留。';
    const actions = document.createElement('div');
    actions.className = 'acts';
    const retry = window.WOS.ui.button(actions,'再試一次',() => location.reload(),'pri');
    window.WOS.ui.button(actions,'回到桌面',back);
    panel.append(title,message,actions);
    error.replaceChildren(panel);
    error.setAttribute('role','alert');
    error.hidden = false;
    retry.focus({preventScroll:true});
  } finally {
    exit.removeEventListener('click',back);
  }
}));
