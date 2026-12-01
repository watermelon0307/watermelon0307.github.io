/* WARMTH 3D SPACE · 拍照模式：隱藏介面、自由鏡頭、景深近似（上下兩段柔焦）、濾鏡，匯出 PNG。
   預覽用 CSS filter 疊在畫布上；匯出時用同一組濾鏡重新合成高解析截圖（stage.capture）。 */
const FILTERS = [
  { id: 'none', n: '原色', css: '' },
  { id: 'cool', n: '冷調', css: 'saturate(1.12) hue-rotate(-8deg) brightness(1.03) contrast(1.04)', tint: 'rgba(60,120,255,.10)' },
  { id: 'dream', n: '夢幻', css: 'saturate(1.28) contrast(.93) brightness(1.08)', glow: 0.55 },
  { id: 'retro', n: '復古', css: 'sepia(.5) saturate(.95) contrast(1.06) brightness(1.02)', tint: 'rgba(255,170,90,.12)', grain: 1 },
  { id: 'mono', n: '黑白', css: 'grayscale(1) contrast(1.14)', grain: 0.5 }
];

export function createPhoto({ ctx, sp, audio, say, onClose, def }) {
  const el = document.querySelector('#spphotoui');
  let filter = FILTERS[0], dof = 0.35, open = false, thumbUrl = '';
  el.innerHTML = `<div class="frame"></div><div class="dof"></div>
    <div class="pp"><div class="filters" role="radiogroup" aria-label="濾鏡">${FILTERS.map((f) => `<button data-f="${f.id}" role="radio" class="${f.id === 'none' ? 'on' : ''}">${f.n}</button>`).join('')}</div>
    <div class="ctl"><button class="sm" data-p="close" aria-label="關閉拍照">完成</button><div class="dofrow"><span>景深</span><input type="range" min="0" max="100" value="35" aria-label="景深強度"></div><button class="shutter" data-p="shot" aria-label="拍照"><i></i></button></div></div>`;
  const flash = document.createElement('div'); flash.className = 'sp-flash'; sp.appendChild(flash);
  const thumb = document.createElement('a'); thumb.className = 'sp-thumb'; thumb.setAttribute('aria-label', '儲存照片'); thumb.innerHTML = '<img alt="">'; sp.appendChild(thumb);
  const canvas = () => ctx.stage.canvas;
  const dofEl = el.querySelector('.dof');
  const paint = () => { canvas().style.filter = filter.css; dofEl.style.setProperty('--dof', (dof * 7).toFixed(1) + 'px'); };

  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.f) { filter = FILTERS.find((f) => f.id === b.dataset.f); el.querySelectorAll('[data-f]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); }); paint(); audio() && audio().sfx('switch'); }
    else if (b.dataset.p === 'close') onClose();
    else if (b.dataset.p === 'shot') shoot();
  });
  el.querySelector('input').addEventListener('input', (e) => { dof = e.target.value / 100; paint(); });

  async function shoot() {
    audio() && audio().sfx('shutter');
    flash.classList.remove('on'); void flash.offsetWidth; flash.classList.add('on');
    const W = 780, H = 1688;
    const url = ctx.stage.capture(W, H, { type: 'image/png' });
    const img = new Image(); await new Promise((r) => { img.onload = r; img.src = url; });
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const canFilter = 'filter' in g;
    if (canFilter && filter.css) g.filter = filter.css;
    g.drawImage(img, 0, 0, W, H); g.filter = 'none';
    if (!canFilter && filter.id === 'mono') { const d = g.getImageData(0, 0, W, H), a = d.data; for (let i = 0; i < a.length; i += 4) { const y = a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11; a[i] = a[i + 1] = a[i + 2] = y; } g.putImageData(d, 0, 0); }
    // 景深：縮小再放大＝柔焦，用上下漸層遮罩疊回去
    if (dof > 0.02) {
      const k = 0.12 + (1 - dof) * 0.1, b = document.createElement('canvas'); b.width = Math.round(W * k); b.height = Math.round(H * k); const bg = b.getContext('2d'); bg.imageSmoothingQuality = 'high'; bg.drawImage(c, 0, 0, b.width, b.height);
      const m = document.createElement('canvas'); m.width = W; m.height = H; const mg = m.getContext('2d'); mg.imageSmoothingQuality = 'high'; mg.drawImage(b, 0, 0, W, H);
      mg.globalCompositeOperation = 'destination-in';
      const gr = mg.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.26, 'rgba(0,0,0,0)'); gr.addColorStop(0.66, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,1)');
      mg.fillStyle = gr; mg.fillRect(0, 0, W, H);
      g.globalAlpha = Math.min(1, dof * 1.3); g.drawImage(m, 0, 0); g.globalAlpha = 1;
    }
    if (filter.glow) { const b = document.createElement('canvas'); b.width = W / 8; b.height = H / 8; b.getContext('2d').drawImage(c, 0, 0, b.width, b.height); g.globalCompositeOperation = 'screen'; g.globalAlpha = filter.glow * 0.5; g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, W, H); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    if (filter.tint) { g.globalCompositeOperation = 'soft-light'; g.fillStyle = filter.tint; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; }
    if (filter.grain) { const n = document.createElement('canvas'); n.width = n.height = 128; const ng = n.getContext('2d'), id = ng.createImageData(128, 128); for (let i = 0; i < id.data.length; i += 4) { const v = Math.random() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 28 * filter.grain; } ng.putImageData(id, 0, 0); g.fillStyle = g.createPattern(n, 'repeat'); g.fillRect(0, 0, W, H); }
    const vg = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.72); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,8,.38)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
    c.toBlob((blob) => {
      if (!blob) { say('拍照失敗，請再試一次'); return; }
      if (thumbUrl) URL.revokeObjectURL(thumbUrl); thumbUrl = URL.createObjectURL(blob);
      const name = `warmth-${def.en.toLowerCase().replace(/\s+/g, '-')}-${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')}.png`;
      thumb.href = thumbUrl; thumb.download = name; thumb.querySelector('img').src = thumbUrl;
      thumb.classList.remove('on'); void thumb.offsetWidth; thumb.classList.add('on');
      const a = document.createElement('a'); a.href = thumbUrl; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      window.__lastPhoto = { w: W, h: H, bytes: blob.size, name, filter: filter.id };
      say('照片已存好', 1800); setTimeout(() => thumb.classList.remove('on'), 4200);
    }, 'image/png');
  }
  return {
    open() { open = true; el.hidden = false; requestAnimationFrame(() => el.classList.add('on')); paint(); if (ctx.stage.rig.drift) ctx.stage.rig.drift(false); },
    close() { open = false; el.classList.remove('on'); canvas().style.filter = ''; setTimeout(() => { if (!open) el.hidden = true; }, 500); if (ctx.stage.rig.drift && !ctx.reduced()) ctx.stage.rig.drift({ amp: 0.04, speed: 0.12 }); }
  };
}
