// oauth.html 用的：授權完對方會把人帶回那一頁，這裡把網址上的結果交還給芝芝，然後把視窗關掉。
const CHANNEL = 'chizu.oauth', WAITING = 'chizu.oauth.wait', BACK = 'chizu.oauth.back';
const params = Object.fromEntries([...new URLSearchParams(location.search), ...new URLSearchParams(location.hash.slice(1))]);
history.replaceState(null, '', location.pathname);                                 // 權杖不要留在網址和瀏覽紀錄裡

const show = (state, title, text) => { document.body.dataset.state = state; document.querySelector('h1').textContent = title; document.querySelector('p').textContent = text; };
const waiting = () => { try { return JSON.parse(sessionStorage.getItem(WAITING)); } catch { return null; } };

function deliver() {
  const ch = new BroadcastChannel(CHANNEL+'.'+params.state), message = { type: 'back', params };
  return new Promise((done) => {
    const t = setTimeout(() => { ch.close(); done(false); }, 1500);
    ch.onmessage = (e) => { if (e.data?.type === 'got' && e.data.state === params.state) { clearTimeout(t); ch.close(); done(true); } };
    ch.postMessage(message);
    try { window.opener?.postMessage(message, location.origin); } catch { /* 對方網站切斷了關聯，靠上面那條就好 */ }
  });
}
async function main() {
  if (!params.state) { show('idle', '這一頁是給授權用的', '從芝芝的「第三方連接」開始，登入完會自動回來。'); return; }
  const wait = waiting();
  if (wait?.state === params.state) {                                              // 整頁過去再回來的：沒有另一個視窗在等
    sessionStorage.setItem(BACK, JSON.stringify(params));
    location.replace('./' + (wait.hash || '#/agents/connect')); return;
  }
  if (!await deliver()) { show('bad', '芝芝那一頁已經關掉了', '這次的授權沒有存下來。回到芝芝，再按一次連接。'); return; }
  if (params.error) show('bad', '沒有完成授權', '可以關掉這個視窗，回到芝芝看怎麼處理。'); else show('ok', '授權完成', '可以關掉這個視窗，回到芝芝。');
  if (window.top === window) setTimeout(() => window.close(), params.error ? 1200 : 500);
}
main();
