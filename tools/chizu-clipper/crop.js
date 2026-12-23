// 框一塊來截圖：蓋一層，拖出範圍。Esc 取消。
(() => {
  if (document.querySelector('[data-chizu-crop]')) return;
  const host = document.createElement('div'); host.dataset.chizuUi = ''; host.dataset.chizuCrop = ''; const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = '<style>:host{all:initial}.v{position:fixed;inset:0;z-index:2147483647;cursor:crosshair;background:rgba(20,16,10,.28);touch-action:none}.b{position:fixed;box-shadow:0 0 0 2px #fff,0 0 0 100vmax rgba(20,16,10,.28);display:none}.v.on{background:none}.t{position:fixed;left:50%;top:20px;transform:translateX(-50%);padding:10px 16px;border-radius:12px;background:#fffdf8;color:#3b2f22;font:500 14px/1.5 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.2);pointer-events:none}</style><div class="v"><div class="b"></div><div class="t">拖出要截的範圍，按 Esc 取消</div></div>';
  const v = root.querySelector('.v'), b = root.querySelector('.b'), t = root.querySelector('.t'); let a = null, r = null; document.documentElement.append(host);
  const end = () => { host.remove(); removeEventListener('keydown', key, true); }, key = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); } }; addEventListener('keydown', key, true);
  v.onpointerdown = (e) => { a = { x: e.clientX, y: e.clientY }; v.setPointerCapture(e.pointerId); v.classList.add('on'); t.remove(); };
  v.onpointermove = (e) => { if (!a) return; r = { x: Math.min(a.x, e.clientX), y: Math.min(a.y, e.clientY), w: Math.abs(e.clientX - a.x), h: Math.abs(e.clientY - a.y), vw: innerWidth }; Object.assign(b.style, { display: 'block', left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' }); };
  v.onpointerup = () => { const got = r; end(); if (!got || got.w < 8 || got.h < 8) return; requestAnimationFrame(() => requestAnimationFrame(() => chrome.runtime.sendMessage({ type: 'cropped', rect: got, url: location.href, title: document.title }))); };   // 等遮罩真的從畫面上消失才截
})();
