// 點圖示出現的小視窗：看看這一頁能做什麼，按了就交給背景程式。
const $ = (id) => document.getElementById(id), say = (text) => { $('m').textContent = text; $('m').hidden = !text; }, all = [...document.querySelectorAll('[data-do]')];
let tab = null;
(async () => {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true }); const { queue = [] } = await chrome.storage.local.get('queue'); if (queue.length) $('open').textContent = `打開芝芝，收進 ${queue.length} 頁`;
  try { const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => ({ title: document.title, picked: String(getSelection()).trim().length }) }); $('t').textContent = r.result.title || '剪進芝芝'; $('part').disabled = !r.result.picked; if (r.result.picked) $('part').textContent = `只剪選取的 ${r.result.picked} 個字`; }
  catch { say('這一頁不能剪。瀏覽器自己的頁面、擴充功能商店都不開放。'); for (const b of all) if (!['tabs', 'open'].includes(b.dataset.do)) b.disabled = true; }
})();
for (const b of all) b.addEventListener('click', async () => {
  const what = b.dataset.do; say('');
  // 看得到其他分頁的網址要多一項權限，要用到才問
  if (what === 'tabs' && !(await chrome.permissions.request({ permissions: ['tabs'] }))) { say('沒有允許就看不到其他分頁的網址，這次先不存。'); return; }
  b.disabled = true; const r = await chrome.runtime.sendMessage({ type: 'do', what, tabId: tab?.id }); b.disabled = false; if (r?.error) { say(r.error); return; }
  if (what === 'later') { say(`放好了，現在有 ${r.count} 頁。打開芝芝時一起收進去。`); $('open').textContent = `打開芝芝，收進 ${r.count} 頁`; return; } window.close();
});
