// 畫 Live2D 的隔離頁（外層）。畫圖的程式要用到 eval，芝芝的主頁不開放，所以獨立成一頁，用 iframe 疊在桌寵的位置。
// 為什麼還要再包一層：不給來源的框（sandbox）最安全，但瀏覽器不讓它走離線快取。所以——
//   這一層跟芝芝同一個網站，離線也打得開，只做兩件事：拿程式、把模型轉交進去，不執行畫圖的程式。
//   裡面那層才真的畫：沒有來源、沒有網路，讀不到芝芝存的任何東西。
(() => {
  const TAG = 'chizu-live2d', HOME = location.origin, app = window.parent, CODE = ['../../vendor/live2d/live2dcubismcore.min.js', '../../vendor/live2d/pixi.min.js', '../../vendor/live2d/cubism4.min.js', './live2d-stage.js'];
  if (app === window) return;
  // 這一小段的 sha256 寫在 live2d.html 和下面的規則裡：改一個字，兩邊都要換（mascot-live 測試會檢查）
  const BOOT = `onmessage=async(e)=>{const m=e.data,p=e.ports[0];if(e.source!==parent||m?.tag!=='${TAG}'||!p)return;onmessage=null;try{for(const c of m.code)(0,eval)(c);await chizuStage(m,p)}catch(x){console.warn(x);p.postMessage({type:'error',text:x?.say||''})}};parent.postMessage({tag:'${TAG}',type:'stage'},'*')`;
  const RULE = "default-src 'none'; script-src 'unsafe-eval' 'sha256-pBuPf2s2sdTfVaHXf0u4O1zt7XLk1IRQgLV6Ssjydmg='; style-src 'unsafe-inline'; img-src blob: data:";
  const read = async (p) => { const r = await fetch(p); if (!r.ok) throw new Error(`${p} ${r.status}`); return r.text(); }, code = Promise.all(CODE.map(read)); code.catch(() => {});
  const box = document.createElement('iframe'), ready = new Promise((ok) => addEventListener('message', (e) => { if (e.source === box.contentWindow && e.data?.tag === TAG && e.data.type === 'stage') ok(e.source); }));
  box.setAttribute('sandbox', 'allow-scripts'); box.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${RULE}"><style>html,body{margin:0;height:100%;overflow:hidden;background:transparent;color-scheme:light}canvas{display:block}</style></head><body><canvas></canvas><script>${BOOT}<\/script></body></html>`; document.body.append(box);
  let used = false;
  addEventListener('message', async (e) => {
    const m = e.data, port = e.ports[0]; if (used || e.source !== app || e.origin !== HOME || m?.tag !== TAG || m.type !== 'load' || !Array.isArray(m.pack?.files) || !port) return; used = true;
    let list; try { list = await code; } catch { return port.postMessage({ type: 'error', text: '畫 Live2D 的程式還沒下載到。連上網路後再試一次。' }); }
    const to = await ready; to.postMessage({ tag: TAG, code: list, pack: m.pack, first: m.first || {} }, '*', [port, ...m.pack.files.map((f) => f.bytes)]);       // 裡面那層沒有來源，只能寫 *；框是自己剛做的，不會送錯人
  });
  app.postMessage({ tag: TAG, type: 'hello' }, HOME);
})();
