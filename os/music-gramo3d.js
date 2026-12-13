/* WARMTH OS 音樂播放器：「留聲機」播放模式的立體版（three.js）
   掛在 Music.dc.html 全螢幕播放器「留聲機」那一格的空位 #mgramo3d：
   - 木頭機箱：圓角邊、四個轉角柱、上蓋與底座的線腳、嵌黃銅細線的面板、黃銅名牌、四隻小腳；上蓋是拼花木皮
   - 轉盤：金屬邊、毛氈（顏色取自專輯封面的主色）；黑膠唱片有一圈圈溝紋和沿著溝紋的光澤，
     中間的圓標印的是這首歌的專輯封面（圓形裁切）；封面載不到（跨網域、離線）或沒有封面時，用專輯的兩個顏色＋歌名畫一張
   - 黃銅唱臂與唱頭：播放時放在唱片上（位置跟著播放進度慢慢往內走），暫停時先抬起來、再移到唱片外面
   - 大喇叭：LatheGeometry 轉出來的八瓣喇叭，外面亮黃銅、裡面越往喉部越暗，用一段彎管接到唱臂座；機箱右側有搖把（按播放時會轉一圈上發條）
   - 播放時唱片照 33⅓ 轉的速度轉，暫停時慢慢停；鏡頭微微呼吸；手指左右拖可以把整台轉一點，放開彈回來；點唱片＝播放／暫停
   - three.js 只在切到留聲機、而且播放器打開時才載入；開不了 WebGL（或載入失敗）就留著模板裡原本的平面圖
   - 只在看得到的時候畫：播放器收起來、分頁在背景、沉浸歌詞蓋住時都停；換到別的模式（或打開歌詞）就整個釋放
   減少動態效果（播放器設定、系統的減少動態、省電模式）開著時：不轉、不飄，只畫一張靜止的。簡化特效（wk-lite）時不畫陰影、解析度低一點。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || typeof W.adapt !== 'function') return;
  var SRC = (document.currentScript && document.currentScript.src) || location.href;
  var THREE_URL = new URL('../vendor/three/three.min.js', SRC).href;
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var RPM = 33.333 / 60 * Math.PI * 2;   // 33⅓ 轉，換成每秒幾弧度
  var PI = Math.PI;

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function picUrl(u, n) { return String(u || '').replace(/^http:\/\//, 'https://').split('?')[0].replace(/["'\\()\s]/g, '') + '?param=' + n + 'y' + n; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function seeded(n) { var x = Math.floor(Math.abs(Number(n) || 7) * 2654435761) % 4294967296 || 1; return function () { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; }; }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function hex(c, d) { return /^#[0-9a-f]{6}$/i.test(c || '') ? c : d; }

  var threeP = null, glOk = null;
  function loadThree() { if (!threeP) threeP = import(THREE_URL); return threeP; }
  function hasGL() {   // 先試一下開不開得了 WebGL：開不了就不必下載 three.js（也不會讓 three 在主控台報錯）
    if (glOk !== null) return glOk;
    try {
      var c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl');
      glOk = !!gl;
      var ext = gl && gl.getExtension('WEBGL_lose_context');
      if (ext) ext.loseContext();
    } catch (e) { glOk = false; }
    return glOk;
  }

  W.adapt('Music', function (inst) {
    if (!inst || typeof inst.song !== 'function' || inst.__mg3d) return;
    inst.__mg3d = true;
    try { init(inst); } catch (e) { console.warn('[music-gramo3d]', e); }
  });

  function css() {
    if (document.getElementById('mg3-css')) return;
    var s = document.createElement('style');
    s.id = 'mg3-css';
    s.textContent = [
      '#mgramo3d{position:absolute;inset:0;z-index:1;touch-action:pan-y;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;outline:none;border-radius:20px}',
      '#mgramo3d.ok{cursor:grab}#mgramo3d.ok.hot{cursor:pointer}#mgramo3d.ok.drag{cursor:grabbing}',
      '#mgramo3d:focus-visible{box-shadow:inset 0 0 0 2px rgba(255,255,255,.55)}',
      '#mgramo3d>canvas{position:absolute;left:0;top:0;width:100%;height:100%;display:block;opacity:0;transition:opacity .7s ease}',
      '#mgramo3d.ok>canvas{opacity:1}',
      // 模板原本的平面留聲機：立體版畫出來之後才淡出（開不了 WebGL 就一直留著）
      '.mgfb>svg,.mgfb>div,.mgfb>.mgn{transition:opacity .5s ease}',
      '#mgramo3d.ok~.mgfb>svg,#mgramo3d.ok~.mgfb>div,#mgramo3d.ok~.mgfb>.mgn{opacity:0;visibility:hidden;transition:opacity .5s ease,visibility 0s .5s}',
      // 從喇叭口飄出來的音符（位置每一格跟著喇叭口在畫面上的位置）
      '.mg3-nt{position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;opacity:0;transition:opacity .6s}',
      '#mgramo3d.ok.on .mg3-nt{opacity:1}',
      '.mg3-nt i{position:absolute;left:-8px;top:-12px;font-style:normal;font-size:var(--sz,18px);font-weight:700;color:#FFF3D6;text-shadow:0 0 10px rgba(255,214,140,.9),0 1px 2px rgba(80,40,0,.5);opacity:0;animation:mg3up var(--d,3.4s) ease-out var(--dl,0s) infinite;animation-play-state:paused}',
      '#mgramo3d.on .mg3-nt i{animation-play-state:running}',
      '#mgramo3d.rd .mg3-nt{display:none}',
      '@keyframes mg3up{0%{opacity:0;transform:translate(0,0) rotate(-10deg) scale(.6)}15%{opacity:1}100%{opacity:0;transform:translate(var(--tx,-40px),var(--ty,-64px)) rotate(14deg) scale(1.15)}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  // ==================================================================================
  //  畫貼圖（全部用 canvas 畫，不載入任何外部檔案）
  // ==================================================================================
  // 木紋：桃花心木，長條的纖維、深淺不一的年輪、細細的導管孔
  function woodCanvas(seed, w, h, tone) {
    var c = canvas(w, h), g = c.getContext('2d'), r = seeded(seed), i, x, y;
    tone = tone || { base: '#5B2A16', dark: '#2E1209', light: '#8C4826' };
    g.fillStyle = tone.base; g.fillRect(0, 0, w, h);
    var gr = g.createLinearGradient(0, 0, 0, h);   // 大片的深淺變化
    gr.addColorStop(0, 'rgba(0,0,0,.18)'); gr.addColorStop(0.35, 'rgba(255,200,150,.06)'); gr.addColorStop(0.7, 'rgba(0,0,0,.1)'); gr.addColorStop(1, 'rgba(255,190,140,.08)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (i = 0; i < 260; i++) {   // 年輪線：一條條沿著 x 方向、微微起伏
      var y0 = r() * h, a1 = 2 + r() * 9, f1 = (0.6 + r() * 2.4) / w * PI * 2, p1 = r() * 6.28, a2 = r() * 3, f2 = (4 + r() * 9) / w * PI * 2, p2 = r() * 6.28;
      g.beginPath();
      for (x = -10; x <= w + 10; x += 12) { y = y0 + Math.sin(x * f1 + p1) * a1 + Math.sin(x * f2 + p2) * a2; if (x < 0) g.moveTo(x, y); else g.lineTo(x, y); }
      var dk = r() < 0.62;
      g.strokeStyle = dk ? 'rgba(30,10,4,' + (0.06 + r() * 0.22).toFixed(3) + ')' : 'rgba(190,110,60,' + (0.04 + r() * 0.12).toFixed(3) + ')';
      g.lineWidth = 0.6 + Math.pow(r(), 2) * (dk ? 4.5 : 3);
      g.stroke();
    }
    for (i = 0; i < 1600; i++) {   // 導管孔：很短的深色細線
      x = r() * w; y = r() * h;
      g.fillStyle = 'rgba(20,6,2,' + (0.12 + r() * 0.3).toFixed(3) + ')';
      g.fillRect(x, y, 2 + r() * 10, 0.6 + r() * 0.8);
    }
    for (i = 0; i < 5; i++) {   // 幾片「火焰紋」的反光帶
      var fx = r() * w, fw = 40 + r() * 120, lg = g.createLinearGradient(fx - fw, 0, fx + fw, 0);
      lg.addColorStop(0, 'rgba(255,190,130,0)'); lg.addColorStop(0.5, 'rgba(255,190,130,.07)'); lg.addColorStop(1, 'rgba(255,190,130,0)');
      g.fillStyle = lg; g.fillRect(fx - fw, 0, fw * 2, h);
    }
    return c;
  }
  // 嵌黃銅細線的面板：顏色圖＋金屬度圖（細線的地方是金屬）
  function inlayPanel(wood, w, h, opt) {
    var c = canvas(w, h), m = canvas(w, h), g = c.getContext('2d'), gm = m.getContext('2d');
    g.drawImage(wood, 0, 0, w, h);
    g.fillStyle = 'rgba(30,10,4,.16)'; g.fillRect(0, 0, w, h);
    gm.fillStyle = '#000'; gm.fillRect(0, 0, w, h);
    var ins = opt.ins, rr = opt.rr;
    function rrect(gg, x, y, ww, hh, r0) { gg.beginPath(); gg.moveTo(x + r0, y); gg.arcTo(x + ww, y, x + ww, y + hh, r0); gg.arcTo(x + ww, y + hh, x, y + hh, r0); gg.arcTo(x, y + hh, x, y, r0); gg.arcTo(x, y, x + ww, y, r0); gg.closePath(); }
    // 外面一圈淡色木條（黃楊木），裡面一條黃銅線
    g.lineWidth = opt.lw * 2.6; g.strokeStyle = 'rgba(232,200,150,.55)'; rrect(g, ins, ins, w - ins * 2, h - ins * 2, rr); g.stroke();
    g.lineWidth = opt.lw * 0.8; g.strokeStyle = 'rgba(25,8,2,.7)'; rrect(g, ins, ins, w - ins * 2, h - ins * 2, rr); g.stroke();
    var i2 = ins + opt.lw * 3.4;
    [g, gm].forEach(function (gg, k) {
      gg.lineWidth = opt.lw; gg.strokeStyle = k ? '#fff' : '#E2B866';
      rrect(gg, i2, i2, w - i2 * 2, h - i2 * 2, Math.max(2, rr - opt.lw * 3)); gg.stroke();
      // 四個角的小扇形花飾
      var cs = [[i2, i2, 0], [w - i2, i2, 1], [w - i2, h - i2, 2], [i2, h - i2, 3]];
      cs.forEach(function (p) {
        gg.save(); gg.translate(p[0], p[1]); gg.rotate(p[2] * PI / 2);
        for (var q = 0; q < 5; q++) { gg.beginPath(); gg.moveTo(opt.lw * 2, opt.lw * 2); gg.lineTo(opt.lw * 2 + Math.cos(q * PI / 8) * opt.fan, opt.lw * 2 + Math.sin(q * PI / 8) * opt.fan); gg.lineWidth = opt.lw * 0.7; gg.stroke(); }
        gg.restore();
      });
    });
    return { c: c, m: m };
  }
  // 上蓋的拼花木皮：中間順紋，外面一圈橫紋，中間隔一條黃楊木和一條黃銅線
  function veneer(wood) {
    var N = 1024, c = canvas(N, N), m = canvas(N, N), g = c.getContext('2d'), gm = m.getContext('2d'), b = 64;
    g.drawImage(wood, 0, 0, N, N);
    g.save(); g.beginPath(); g.rect(0, 0, N, N); g.rect(b, b, N - 2 * b, N - 2 * b); g.clip('evenodd');
    g.translate(N, 0); g.rotate(PI / 2); g.drawImage(wood, 0, 0, N, N); g.restore();
    g.fillStyle = 'rgba(40,12,4,.18)'; g.beginPath(); g.rect(0, 0, N, N); g.rect(b, b, N - 2 * b, N - 2 * b); g.fill('evenodd');
    gm.fillStyle = '#000'; gm.fillRect(0, 0, N, N);
    g.strokeStyle = 'rgba(236,206,150,.8)'; g.lineWidth = 7; g.strokeRect(b, b, N - 2 * b, N - 2 * b);
    g.strokeStyle = 'rgba(20,6,2,.75)'; g.lineWidth = 2; g.strokeRect(b - 4, b - 4, N - 2 * b + 8, N - 2 * b + 8); g.strokeRect(b + 4, b + 4, N - 2 * b - 8, N - 2 * b - 8);
    [g, gm].forEach(function (gg, k) { gg.strokeStyle = k ? '#fff' : '#E2B866'; gg.lineWidth = 4; gg.strokeRect(b + 18, b + 18, N - 2 * b - 36, N - 2 * b - 36); gg.strokeRect(14, 14, N - 28, N - 28); });
    return { c: c, m: m };
  }
  // 黃銅名牌
  function plateCanvas() {
    var c = canvas(512, 128), g = c.getContext('2d');
    var gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, '#FFF0C0'); gr.addColorStop(0.45, '#E6BD66'); gr.addColorStop(1, '#B88634');
    g.fillStyle = gr; g.fillRect(0, 0, 512, 128);
    for (var i = 0; i < 128; i += 2) { g.fillStyle = 'rgba(255,255,255,' + (0.03 + (i * 7 % 5) * 0.012).toFixed(3) + ')'; g.fillRect(0, i, 512, 1); }   // 髮絲紋
    g.strokeStyle = 'rgba(90,56,14,.75)'; g.lineWidth = 4; g.strokeRect(12, 12, 488, 104);
    g.strokeStyle = 'rgba(255,248,220,.6)'; g.lineWidth = 1.5; g.strokeRect(19, 19, 474, 90);
    g.fillStyle = '#4A2C0A'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 50px "Noto Serif TC", Georgia, serif';
    if ('letterSpacing' in g) g.letterSpacing = '14px';
    g.fillText('WARMTH', 263, 58);
    if ('letterSpacing' in g) g.letterSpacing = '6px';
    g.font = '700 15px Georgia, serif'; g.fillStyle = 'rgba(74,44,10,.85)';
    g.fillText('· TALKING MACHINE ·', 259, 97);
    [[34, 64], [478, 64]].forEach(function (p) { var sg = g.createRadialGradient(p[0] - 2, p[1] - 2, 1, p[0], p[1], 9); sg.addColorStop(0, '#FFF6D8'); sg.addColorStop(1, '#8A5A1C'); g.fillStyle = sg; g.beginPath(); g.arc(p[0], p[1], 8, 0, 6.2832); g.fill(); g.strokeStyle = 'rgba(60,30,4,.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(p[0] - 6, p[1]); g.lineTo(p[0] + 6, p[1]); g.stroke(); });
    return c;
  }
  // 速度盤的刻度：SLOW ← → FAST
  function dialCanvas() {
    var N = 256, c = canvas(N, N), g = c.getContext('2d'), h = N / 2;
    var gr = g.createRadialGradient(h * 0.8, h * 0.7, 8, h, h, h);
    gr.addColorStop(0, '#FFF1C8'); gr.addColorStop(0.6, '#E2B45E'); gr.addColorStop(1, '#A87830');
    g.fillStyle = gr; g.fillRect(0, 0, N, N);
    g.strokeStyle = 'rgba(70,40,8,.85)'; g.fillStyle = 'rgba(70,40,8,.9)';
    for (var i = 0; i <= 20; i++) {
      var a = PI * (0.85 + 1.3 * i / 20), r1 = h * 0.9, r2 = h * (i % 5 ? 0.78 : 0.68);
      g.lineWidth = i % 5 ? 2 : 4;
      g.beginPath(); g.moveTo(h + Math.cos(a) * r1, h + Math.sin(a) * r1); g.lineTo(h + Math.cos(a) * r2, h + Math.sin(a) * r2); g.stroke();
    }
    g.font = '800 26px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('S', h + Math.cos(PI * 0.85) * h * 0.5, h + Math.sin(PI * 0.85) * h * 0.5);
    g.fillText('F', h + Math.cos(PI * 2.15) * h * 0.5, h + Math.sin(PI * 2.15) * h * 0.5);
    g.lineWidth = 3; g.beginPath(); g.arc(h, h, h * 0.94, 0, 6.2832); g.stroke();
    return c;
  }
  // 唱片溝紋（顏色）＋沿著溝紋的光澤方向（各向異性貼圖：RG＝方向、B＝強度）
  var REC_R = 0.71, LAB_R = 0.33;
  function grooveCanvas() {
    var N = 1024, c = canvas(N, N), g = c.getContext('2d'), h = N / 2, r = seeded(33), lab = h * LAB_R / REC_R;
    g.fillStyle = '#0B0B0E'; g.fillRect(0, 0, N, N);
    var gaps = [0.83, 0.68, 0.55, 0.43].map(function (f) { return lab + (h - lab) * f; });
    for (var rr = lab - 6; rr < h - 1; rr += 1) {
      var edge = rr > h - 16, runout = rr < lab + 22, gap = false;
      for (var k = 0; k < gaps.length; k++) if (Math.abs(rr - gaps[k]) < 2.6) gap = true;
      var l;
      if (edge) l = 20 + (rr > h - 5 ? 16 : 0);
      else if (runout) l = 12 + (rr % 7 < 1 ? 9 : 0);
      else if (gap) l = 9;
      else l = 15 + r() * 12 + (rr % 2 ? 4 : 0);
      g.strokeStyle = 'rgb(' + Math.round(l) + ',' + Math.round(l) + ',' + Math.round(l + 3) + ')';
      g.lineWidth = 1.15;
      g.beginPath(); g.arc(h, h, rr, 0, 6.2832); g.stroke();
    }
    return c;
  }
  function anisoCanvas(radial) {
    var N = 256, c = canvas(N, N), g = c.getContext('2d'), im = g.createImageData(N, N), d = im.data, lab = LAB_R / REC_R;
    for (var py = 0; py < N; py++) {
      for (var px = 0; px < N; px++) {
        var x = (px + 0.5) / N - 0.5, y = 0.5 - (py + 0.5) / N, L = Math.sqrt(x * x + y * y) || 1e-6, f = L * 2;
        var dx = radial ? x / L : -y / L, dy = radial ? y / L : x / L, i = (py * N + px) * 4;
        d[i] = Math.round((dx * 0.5 + 0.5) * 255); d[i + 1] = Math.round((dy * 0.5 + 0.5) * 255);
        d[i + 2] = Math.round(255 * (f < lab ? 0 : f > 0.985 ? 0.3 : 1)); d[i + 3] = 255;
      }
    }
    g.putImageData(im, 0, 0);
    return c;
  }
  // 毛氈：細細的雜點
  function feltCanvas() {
    var N = 256, c = canvas(N, N), g = c.getContext('2d'), im = g.createImageData(N, N), d = im.data, r = seeded(91);
    for (var i = 0; i < N * N; i++) { var v = 200 + r() * 55; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0);
    return c;
  }
  // 喇叭內側：喉部最暗，往喇叭口越來越亮（假的環境遮蔽）
  function hornInCanvas() {
    var c = canvas(4, 256), g = c.getContext('2d'), gr = g.createLinearGradient(0, 256, 0, 0);
    gr.addColorStop(0, '#0E0702'); gr.addColorStop(0.4, '#3A220C'); gr.addColorStop(0.74, '#86602A'); gr.addColorStop(0.92, '#C8994C'); gr.addColorStop(1, '#E8C070');
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    return c;
  }
  // 地上的接觸陰影：一個模糊的圓角方塊＋腳下更深的一圈（用 shadowBlur，Safari 也能用）
  function shadowCanvas() {
    var c = canvas(256, 256), g = c.getContext('2d');
    function blob(x, y, w, h, blur, a) { g.save(); g.shadowColor = 'rgba(0,0,0,' + a + ')'; g.shadowBlur = blur; g.shadowOffsetX = 1000; g.fillStyle = '#000'; g.fillRect(x - 1000, y, w, h); g.restore(); }
    blob(52, 56, 152, 144, 34, 0.7);
    blob(64, 68, 128, 120, 14, 0.62);
    g.globalCompositeOperation = 'destination-in';   // 邊緣一定要淡到全透明，不然平面的方邊會被看到
    var m = g.createRadialGradient(128, 128, 70, 128, 128, 128);
    m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = m; g.fillRect(0, 0, 256, 256);
    return c;
  }
  // 轉盤腳下的暗影圈：從轉盤邊緣往外淡掉
  function aoCanvas(inner) {
    var N = 256, c = canvas(N, N), g = c.getContext('2d'), h = N / 2, gr = g.createRadialGradient(h, h, h * inner * 0.96, h, h, h);
    gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(0.25, 'rgba(0,0,0,.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, N, N);
    return c;
  }
  // 圓標：專輯封面裁成圓形（外圈一道細線、中間的孔）
  function labelFromImage(im) {
    var N = 512, c = canvas(N, N), g = c.getContext('2d'), h = N / 2;
    var sw = im.naturalWidth || im.width, sh = im.naturalHeight || im.height, s = Math.min(sw, sh);
    g.save(); g.beginPath(); g.arc(h, h, h, 0, 6.2832); g.clip();
    g.fillStyle = '#111'; g.fillRect(0, 0, N, N);
    g.drawImage(im, (sw - s) / 2, (sh - s) / 2, s, s, 0, 0, N, N);
    labelFinish(g, N);
    g.restore();
    return c;
  }
  function labelFallback(so) {
    var N = 512, c = canvas(N, N), g = c.getContext('2d'), h = N / 2, cc = (so && so.c) || [];
    var c0 = hex(cc[0], '#3A3F7A'), c1 = hex(cc[1], '#8FB8FF');
    g.save(); g.beginPath(); g.arc(h, h, h, 0, 6.2832); g.clip();
    var gr = g.createRadialGradient(h * 0.7, h * 0.6, 10, h, h, h * 1.05);
    gr.addColorStop(0, c1); gr.addColorStop(1, c0);
    g.fillStyle = gr; g.fillRect(0, 0, N, N);
    g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 1.5;
    for (var k = 0; k < 6; k++) { g.beginPath(); g.arc(h, h, 150 + k * 16, 0, 6.2832); g.stroke(); }
    g.fillStyle = '#FFFFFF'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 8;
    if ('letterSpacing' in g) g.letterSpacing = '10px';
    g.font = '800 24px "Noto Sans TC", sans-serif'; g.globalAlpha = 0.8;
    g.fillText('WARMTH', h + 5, 104);
    if ('letterSpacing' in g) g.letterSpacing = '0px';
    g.globalAlpha = 1;
    var t = so ? String(so.t || '') : '選一首歌', lines = wrap(g, t, 300, '700 54px "Noto Serif TC", Georgia, serif', 2);
    g.font = '700 54px "Noto Serif TC", Georgia, serif';
    lines.forEach(function (ln, i) { g.fillText(ln, h, h - 60 + (lines.length === 1 ? 30 : 0) + i * 62); });
    g.font = '600 26px "Noto Sans TC", sans-serif'; g.globalAlpha = 0.85;
    var a = so ? (so.a || []).join(' / ') : '';
    if (a) g.fillText(wrap(g, a, 280, g.font, 1)[0], h, h + 118);
    g.globalAlpha = 0.7; g.font = '700 20px Georgia, serif'; g.fillText('33⅓', h, N - 74);
    g.globalAlpha = 1; g.shadowBlur = 0;
    labelFinish(g, N);
    g.restore();
    return c;
  }
  function wrap(g, t, maxW, font, maxLines) {
    g.font = font;
    var out = [], line = '';
    for (var i = 0; i < t.length; i++) {
      var test = line + t[i];
      if (g.measureText(test).width > maxW && line) { out.push(line); line = t[i]; if (out.length === maxLines) break; }
      else line = test;
    }
    if (out.length < maxLines && line) out.push(line);
    else if (out.length === maxLines && line && i < t.length) out[maxLines - 1] = out[maxLines - 1].slice(0, -1) + '…';
    return out.length ? out : [''];
  }
  function labelFinish(g, N) {
    var h = N / 2;
    var v = g.createRadialGradient(h, h, h * 0.62, h, h, h);   // 邊緣一點暗角：印刷紙的感覺
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.28)');
    g.fillStyle = v; g.fillRect(0, 0, N, N);
    g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.arc(h, h, h - 14, 0, 6.2832); g.stroke();
    g.lineWidth = 1.2; g.strokeStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(h, h, h - 18, 0, 6.2832); g.stroke();
    g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.arc(h, h, 22, 0, 6.2832); g.fill();
  }

  // ==================================================================================
  //  建模型
  // ==================================================================================
  // 圓角方塊：BoxGeometry 的格線集中到邊緣，再把邊緣那幾格推成四分之一圓（UV 照面上的真實位置重算）
  function roundedBox(T, w, h, d, r, k) {
    k = k || 3;
    var n = 2 * k + 1, g = new T.BoxGeometry(w, h, d, n, n, n), P = g.attributes.position, Nm = g.attributes.normal, UV = g.attributes.uv;
    var half = [w / 2, h / 2, d / 2], size = [w, h, d];
    function remap(v, hf) { var i = Math.round((v + hf) / (2 * hf / n)); return i <= k ? -hf + r * (i / k) : hf - r * ((n - i) / k); }
    // 每一面：u 軸、v 軸、方向（和 BoxGeometry 建面時一樣）
    var F = [[2, 1, -1, -1], [2, 1, 1, -1], [0, 2, 1, 1], [0, 2, 1, -1], [0, 1, 1, -1], [0, 1, -1, -1]], per = (n + 1) * (n + 1);
    for (var i = 0; i < P.count; i++) {
      var p = [remap(P.getX(i), half[0]), remap(P.getY(i), half[1]), remap(P.getZ(i), half[2])];
      var f = F[Math.floor(i / per)];
      UV.setXY(i, (p[f[0]] * f[2] + half[f[0]]) / size[f[0]], 1 - (p[f[1]] * f[3] + half[f[1]]) / size[f[1]]);
      var q = [0, 0, 0], dd = [0, 0, 0], L = 0;
      for (var a = 0; a < 3; a++) { q[a] = clamp(p[a], -half[a] + r, half[a] - r); dd[a] = p[a] - q[a]; L += dd[a] * dd[a]; }
      L = Math.sqrt(L) || 1;
      P.setXYZ(i, q[0] + dd[0] / L * r, q[1] + dd[1] / L * r, q[2] + dd[2] / L * r);
      Nm.setXYZ(i, dd[0] / L, dd[1] / L, dd[2] / L);
    }
    return g;
  }
  function lathe(T, pts, seg) { return new T.LatheGeometry(pts.map(function (p) { return new T.Vector2(p[0], p[1]); }), seg || 32); }

  function buildWorld(T, opt) {
    var cv = document.createElement('canvas');
    var R = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'default' });
    if (!R.getContext()) throw new Error('沒有 WebGL');
    R.setClearColor(0x000000, 0);
    R.outputColorSpace = T.SRGBColorSpace;
    R.toneMapping = T.ACESFilmicToneMapping;
    R.toneMappingExposure = 1.02;
    R.shadowMap.enabled = !opt.lite;
    R.shadowMap.type = T.PCFSoftShadowMap;
    R.shadowMap.autoUpdate = false;   // 陰影只在唱臂、搖把、整台轉動時重算（唱片自己轉不影響陰影）
    var scene = new T.Scene();
    // 環境反射：three 內建的攝影棚房間（黃銅、唱片的光澤都靠它）；亮漆木頭另外調低反射，不然側面斜看會被反射洗成灰色
    var pm = new T.PMREMGenerator(R), room = new T.RoomEnvironment(), envRT = pm.fromScene(room, 0.035), ENV = envRT.texture;
    scene.environment = ENV;
    scene.environmentIntensity = 0.8;
    pm.dispose();
    if (room.dispose) room.dispose();
    var texs = [];
    function tex(c, srgb, wrap) {
      var t = new T.CanvasTexture(c);
      if (srgb) t.colorSpace = T.SRGBColorSpace;
      t.anisotropy = Math.min(8, R.capabilities.getMaxAnisotropy ? R.capabilities.getMaxAnisotropy() : 1);
      if (wrap) t.wrapS = t.wrapT = T.RepeatWrapping;
      texs.push(t);
      return t;
    }

    // ---------- 燈 ----------
    var key = new T.DirectionalLight(0xFFEEDB, 2.3);
    key.position.set(-2.6, 5.2, 3.6);
    key.castShadow = !opt.lite;
    key.shadow.mapSize.set(1024, 1024);
    var sc = key.shadow.camera; sc.left = -2.4; sc.right = 2.4; sc.top = 2.6; sc.bottom = -1.6; sc.near = 0.5; sc.far = 14;
    key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02; key.shadow.radius = 4;
    scene.add(key);
    var rim = new T.DirectionalLight(0xFFDDB4, 1.5); rim.position.set(3.4, 2.6, -3.8); scene.add(rim);
    var tint = new T.DirectionalLight(0xB8C8FF, 0.7); tint.position.set(-4, 1.2, -2.5); scene.add(tint);   // 專輯色的側光（換歌時換色）
    scene.add(new T.HemisphereLight(0xF6EEFF, 0x3A2418, 0.42));

    // ---------- 材質 ----------
    var woodC = woodCanvas(7, 1024, 512);
    var woodT = tex(woodC, true, true);
    var M = {};
    M.wood = new T.MeshPhysicalMaterial({ map: woodT, roughness: 0.46, clearcoat: 0.85, clearcoatRoughness: 0.13 });
    var woodS = woodT.clone(); woodS.repeat.set(1, 0.45); texs.push(woodS);   // 細長的木條：木紋別被壓扁
    M.woodS = M.wood.clone(); M.woodS.map = woodS;
    M.woodDk = new T.MeshPhysicalMaterial({ map: woodT, color: 0x8A6252, roughness: 0.5, clearcoat: 0.7, clearcoatRoughness: 0.18 });
    M.brass = new T.MeshPhysicalMaterial({ color: 0xDCAE58, metalness: 1, roughness: 0.19, clearcoat: 0.6, clearcoatRoughness: 0.12 });
    M.brassD = M.brass.clone(); M.brassD.roughness = 0.34; M.brassD.color.set(0xC79A48);
    M.hornIn = new T.MeshStandardMaterial({ map: tex(hornInCanvas(), true), metalness: 0.88, roughness: 0.36, side: T.BackSide });
    M.nickel = new T.MeshStandardMaterial({ color: 0xE4E5EA, metalness: 1, roughness: 0.16 });
    M.black = new T.MeshPhysicalMaterial({ color: 0x141216, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 });
    M.felt = new T.MeshPhysicalMaterial({ color: 0x2A0A12, map: tex(feltCanvas(), true, true), roughness: 1, sheen: 0.35, sheenRoughness: 0.8, sheenColor: new T.Color(0x6A3040) });
    M.felt.map.repeat.set(6, 6);
    M.vinyl = new T.MeshPhysicalMaterial({ map: tex(grooveCanvas(), true), roughness: 0.34, anisotropy: 0.85, anisotropyMap: tex(anisoCanvas(opt.radial !== false)), clearcoat: 0.55, clearcoatRoughness: 0.22 });
    M.vinylEdge = new T.MeshStandardMaterial({ color: 0x0A0A0C, roughness: 0.42 });
    M.label = new T.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.5 });
    M.plate = new T.MeshStandardMaterial({ map: tex(plateCanvas(), true), metalness: 1, roughness: 0.3 });
    M.mica = new T.MeshPhysicalMaterial({ color: 0xE6D9BF, metalness: 0.3, roughness: 0.15, iridescence: 0.7, iridescenceIOR: 1.5, clearcoat: 1 });

    var disposables = [];
    function mesh(geo, mat, x, y, z, parent, shadow) {
      var m = new T.Mesh(geo, mat);
      m.position.set(x || 0, y || 0, z || 0);
      if (shadow !== false) { m.castShadow = !!(shadow & 1); m.receiveShadow = !!(shadow & 2); }
      (parent || root).add(m);
      disposables.push(geo);
      return m;
    }

    var root = new T.Group(); scene.add(root);

    // ---------- 機箱 ----------
    var TOP = 0.8, BW = 1.76, BD = 1.66;
    var foot = lathe(T, [[0, 0], [0.06, 0], [0.085, 0.018], [0.088, 0.032], [0.07, 0.05], [0.056, 0.062], [0.062, 0.072], [0.075, 0.08], [0.08, 0.092], [0, 0.092]], 28);
    var ring = new T.TorusGeometry(0.068, 0.007, 8, 32); ring.rotateX(PI / 2);
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (s) {
      mesh(foot, M.woodDk, s[0] * 0.8, 0, s[1] * 0.74, null, 3);
      mesh(ring, M.brass, s[0] * 0.8, 0.056, s[1] * 0.74, null, 1);
    });
    mesh(roundedBox(T, 1.92, 0.08, 1.82, 0.026, 3), M.woodS, 0, 0.132, 0, null, 3);   // 底座
    mesh(roundedBox(T, 1.86, 0.03, 1.76, 0.012, 2), M.woodS, 0, 0.186, 0, null, 3);
    mesh(roundedBox(T, BW, 0.5, BD, 0.02, 2), M.wood, 0, 0.45, 0, null, 3);          // 本體
    mesh(roundedBox(T, 1.84, 0.03, 1.74, 0.012, 2), M.woodS, 0, 0.715, 0, null, 3);
    mesh(roundedBox(T, 1.9, 0.07, 1.8, 0.03, 3), M.woodS, 0, 0.765, 0, null, 3);     // 上蓋
    // 轉角柱（木頭，上下各一圈黃銅）
    var colG = lathe(T, [[0, 0], [0.058, 0], [0.058, 0.022], [0.046, 0.034], [0.05, 0.05], [0.042, 0.07], [0.042, 0.43], [0.05, 0.45], [0.046, 0.466], [0.058, 0.478], [0.058, 0.5], [0, 0.5]], 24);
    var capG = new T.TorusGeometry(0.05, 0.008, 8, 28); capG.rotateX(PI / 2);
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (s) {
      var x = s[0] * (BW / 2 - 0.005), z = s[1] * (BD / 2 - 0.005);
      mesh(colG, M.woodDk, x, 0.2, z, null, 3);
      mesh(capG, M.brass, x, 0.25, z, null, 1); mesh(capG, M.brass, x, 0.65, z, null, 1);
    });
    // 四面的嵌線面板
    var pf = inlayPanel(woodC, 1024, 256, { ins: 14, rr: 22, lw: 5, fan: 34 }), ps = inlayPanel(woodC, 1024, 280, { ins: 14, rr: 22, lw: 5, fan: 34 });
    function panelMat(p) { return new T.MeshPhysicalMaterial({ map: tex(p.c, true), metalnessMap: tex(p.m, false), metalness: 1, roughness: 0.42, clearcoat: 0.9, clearcoatRoughness: 0.12 }); }
    M.panelF = panelMat(pf); M.panelS = panelMat(ps);
    var pfG = roundedBox(T, 1.36, 0.34, 0.03, 0.012, 2), psG = roundedBox(T, 0.03, 0.34, 1.24, 0.012, 2);
    mesh(pfG, M.panelF, 0, 0.45, BD / 2 + 0.006, null, 2);
    var back = mesh(pfG, M.panelF, 0, 0.45, -BD / 2 - 0.006, null, 2); back.rotation.y = PI;
    // 側面的 UV：BoxGeometry 的 ±x 面 u 是沿 z，剛好和正面一樣是長邊
    mesh(psG, M.panelS, BW / 2 + 0.006, 0.45, 0, null, 2);
    mesh(psG, M.panelS, -BW / 2 - 0.006, 0.45, 0, null, 2);
    // 名牌
    mesh(roundedBox(T, 0.44, 0.11, 0.014, 0.006, 2), M.plate, 0, 0.45, BD / 2 + 0.028, null, 2);
    // 上蓋的拼花木皮
    var vn = veneer(woodC);
    M.veneer = new T.MeshPhysicalMaterial({ map: tex(vn.c, true), metalnessMap: tex(vn.m, false), metalness: 1, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.1 });
    var top = mesh(new T.PlaneGeometry(1.8, 1.7), M.veneer, 0, TOP + 0.0006, 0, null, 2); top.rotation.x = -PI / 2;
    // 地上的接觸陰影
    var shTex = tex(shadowCanvas(), false);
    var shM = new T.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false, opacity: 0.95, toneMapped: false });
    M.shadow = shM;
    var shd = mesh(new T.PlaneGeometry(2.7, 2.6), shM, 0, 0.001, 0, null, false); shd.rotation.x = -PI / 2; shd.renderOrder = -1;

    [M.wood, M.woodS, M.woodDk, M.panelF, M.panelS, M.veneer].forEach(function (m) { m.envMap = ENV; m.envMapIntensity = 0.42; });

    // ---------- 轉盤、唱片 ----------
    var PX = -0.08, PZ = 0.05, deck = new T.Group(); deck.position.set(PX, TOP, PZ); root.add(deck);
    // 轉盤周圍木皮上一圈淡淡的暗影（假的環境遮蔽），轉盤才像是放在上面、不是浮著
    M.ao = new T.MeshBasicMaterial({ map: tex(aoCanvas(0.75 / 0.98), false), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, toneMapped: false });
    var ao = mesh(new T.PlaneGeometry(1.96, 1.96), M.ao, 0, 0.0008, 0, deck, false); ao.rotation.x = -PI / 2;
    mesh(new T.CylinderGeometry(0.16, 0.18, 0.014, 32), M.nickel, 0, 0.007, 0, deck, 2);   // 軸承座
    mesh(new T.CylinderGeometry(0.75, 0.75, 0.036, 96, 1, true), M.felt, 0, 0.032, 0, deck, 3);   // 轉盤側邊（毛氈包邊）
    var lipG = new T.TorusGeometry(0.75, 0.004, 8, 96); lipG.rotateX(PI / 2);
    mesh(lipG, M.brassD, 0, 0.05, 0, deck, 0);   // 轉盤上緣一圈細細的黃銅
    var felt = mesh(new T.CircleGeometry(0.75, 96), M.felt, 0, 0.05, 0, deck, 2); felt.rotation.x = -PI / 2;
    var spin = new T.Group(); spin.position.y = 0.0505; deck.add(spin);
    var recEdge = mesh(new T.CylinderGeometry(REC_R, REC_R, 0.012, 128, 1, true), M.vinylEdge, 0, 0.006, 0, spin, 1);
    var bevel = new T.TorusGeometry(REC_R - 0.002, 0.0055, 6, 128); bevel.rotateX(PI / 2);
    mesh(bevel, M.vinylEdge, 0, 0.0065, 0, spin, 0);
    var rec = mesh(new T.CircleGeometry(REC_R, 128), M.vinyl, 0, 0.012, 0, spin, 2); rec.rotation.x = -PI / 2;
    var lab = mesh(new T.CircleGeometry(LAB_R, 96), M.label, 0, 0.0124, 0, spin, 2); lab.rotation.x = -PI / 2;
    mesh(new T.CylinderGeometry(0.013, 0.013, 0.05, 16), M.nickel, 0, 0.03, 0, spin, 1);   // 中心軸
    var dome = new T.SphereGeometry(0.013, 16, 8, 0, PI * 2, 0, PI / 2);
    mesh(dome, M.nickel, 0, 0.055, 0, spin, 1);
    var REC_Y = TOP + 0.0505 + 0.0124;   // 唱片表面的高度（世界座標）

    // ---------- 速度盤、煞車桿（右前角） ----------
    var dial = new T.Group(); dial.position.set(0.72, TOP, 0.7); root.add(dial);
    mesh(lathe(T, [[0, 0], [0.075, 0], [0.078, 0.006], [0.07, 0.014], [0, 0.016]], 40), M.brass, 0, 0, 0, dial, 3);
    M.dial = new T.MeshStandardMaterial({ map: tex(dialCanvas(), true), metalness: 1, roughness: 0.28 });
    var face = mesh(new T.CircleGeometry(0.066, 40), M.dial, 0, 0.0165, 0, dial, 2); face.rotation.x = -PI / 2;
    mesh(new T.CylinderGeometry(0.012, 0.014, 0.05, 12), M.brass, 0, 0.035, 0, dial, 1);
    var lever = mesh(roundedBox(T, 0.12, 0.012, 0.018, 0.005, 1), M.brass, -0.05, 0.062, 0, dial, 1); lever.rotation.y = 0.5;
    mesh(new T.SphereGeometry(0.02, 16, 12), M.black, -0.1, 0.062, 0.03, dial, 1);

    // ---------- 唱臂座、唱臂、唱頭 ----------
    var AX = 0.68, AZ = -0.66, ARM_L = 0.86, JOINT = 0.21, LIFT = 0.13;   // LIFT：暫停時唱臂抬起的角度
    var post = new T.Group(); post.position.set(AX, TOP, AZ); root.add(post);
    mesh(lathe(T, [[0, 0], [0.13, 0], [0.135, 0.008], [0.12, 0.018], [0.08, 0.03], [0.05, 0.05], [0.042, 0.07], [0.036, 0.16], [0.042, 0.17], [0.05, 0.18], [0, 0.18]], 40), M.brass, 0, 0, 0, post, 3);
    mesh(new T.SphereGeometry(0.06, 24, 16), M.brass, 0, JOINT, 0, post, 1);   // 轉軸的關節球
    var collar = new T.TorusGeometry(0.058, 0.01, 8, 28); collar.rotateX(PI / 2);
    mesh(collar, M.brassD, 0, JOINT - 0.035, 0, post, 1);
    var armYaw = new T.Group(); armYaw.position.y = JOINT; post.add(armYaw);
    var armPitch = new T.Group(); armYaw.add(armPitch);
    // 唱臂：從關節往 +x，越來越細；靠唱頭那邊往下彎一點（鵝頸）
    var armG = lathe(T, (function () { var a = []; for (var i = 0; i <= 12; i++) { var t = i / 12; a.push([0.034 - 0.012 * t, t]); } a.unshift([0, 0]); a.push([0, 1]); return a; })(), 20);
    armG.rotateZ(-PI / 2); armG.scale(ARM_L - 0.16, 1, 1); armG.translate(0.04, 0, 0);
    mesh(armG, M.brass, 0, 0, 0, armPitch, 1);
    var neckC = new T.CubicBezierCurve3(new T.Vector3(ARM_L - 0.125, 0, 0), new T.Vector3(ARM_L - 0.07, 0, 0), new T.Vector3(ARM_L - 0.05, -0.01, 0), new T.Vector3(ARM_L - 0.03, -0.035, 0));
    mesh(new T.TubeGeometry(neckC, 12, 0.021, 12, false), M.brass, 0, 0, 0, armPitch, 1);
    // 唱頭：一個立著的圓盒，正面是雲母膜，底下一根針
    var SB_R = 0.1, sbY = (REC_Y - (TOP + JOINT)) + 0.03 + SB_R, sb = new T.Group(); sb.position.set(ARM_L, sbY, 0); armPitch.add(sb);
    var sbBody = lathe(T, [[0, -0.024], [SB_R - 0.01, -0.024], [SB_R, -0.016], [SB_R, 0.016], [SB_R - 0.008, 0.024], [SB_R - 0.02, 0.024], [SB_R - 0.022, 0.02], [0, 0.02]], 48);
    sbBody.rotateZ(PI / 2);   // 圓盒的軸朝著唱臂的方向（x）
    var sbM = mesh(sbBody, M.nickel, 0, 0, 0, sb, 1);
    var mica = mesh(new T.CircleGeometry(SB_R - 0.022, 40), M.mica, 0.0205, 0, 0, sb, 0); mica.rotation.y = PI / 2;
    var sbRing = new T.TorusGeometry(SB_R - 0.03, 0.004, 6, 40); sbRing.rotateY(PI / 2);
    mesh(sbRing, M.nickel, 0.022, 0, 0, sb, 0);
    var spokes = [];   // 雲母膜前面的六根細輻條（合成一個網格，少幾次繪製）
    for (var sp = 0; sp < 6; sp++) spokes.push(new T.CylinderGeometry(0.0018, 0.0018, (SB_R - 0.03) * 2, 4).rotateX(sp * PI / 6));
    mesh(T.mergeGeometries(spokes), M.nickel, 0.023, 0, 0, sb, 0);
    spokes.forEach(function (g) { g.dispose(); });
    mesh(new T.SphereGeometry(0.011, 12, 8), M.nickel, 0.026, 0, 0, sb, 0);
    var stylusBar = mesh(new T.CylinderGeometry(0.006, 0.008, SB_R * 0.9, 8), M.nickel, 0.03, -SB_R * 0.5, 0, sb, 1);
    var needle = mesh(new T.ConeGeometry(0.006, 0.04, 8), M.black, 0.03, -SB_R - 0.016, 0, sb, 1); needle.rotation.z = PI;
    // 唱臂的架子（暫停時唱頭停在這裡）
    var rest = new T.Group(); root.add(rest);
    mesh(lathe(T, [[0, 0], [0.034, 0], [0.034, 0.006], [0.022, 0.014], [0.012, 0.03], [0.01, 0.16], [0, 0.16]], 20), M.brass, 0, 0, 0, rest, 3);
    mesh(lathe(T, [[0, 0.158], [0.012, 0.158], [0.027, 0.178], [0.029, 0.184], [0.024, 0.184], [0.009, 0.168], [0, 0.168]], 24), M.brass, 0, 0, 0, rest, 1);   // 小碗：唱針放在裡面
    var restFelt = mesh(new T.CircleGeometry(0.02, 20), M.felt, 0, 0.1695, 0, rest, 0); restFelt.rotation.x = -PI / 2;

    // ---------- 喇叭（彎管＋花瓣形大喇叭） ----------
    var K = new T.Vector3(AX, TOP + JOINT, AZ);
    var dirH = new T.Vector3(-0.8, 0.4, 0.46).normalize();
    var T0 = K.clone().add(new T.Vector3(0, 0.44, 0)).addScaledVector(dirH, 0.2);
    var neck = new T.CubicBezierCurve3(K.clone().add(new T.Vector3(0, 0.03, 0)), K.clone().add(new T.Vector3(0, 0.34, 0)), T0.clone().addScaledVector(dirH, -0.2), T0.clone());
    mesh(new T.TubeGeometry(neck, 40, 0.05, 20, false), M.brass, 0, 0, 0, root, 1);
    var hornG = new T.Group(); hornG.position.copy(T0); hornG.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dirH); root.add(hornG);
    var HL = 1.42, HR0 = 0.05, HR1 = 0.74, NP = 8, prof = [], NPT = 64;
    function hr(t) { var k = 3.3; return HR0 + (HR1 - HR0) * (Math.exp(k * t) - 1) / (Math.exp(k) - 1); }
    function amp(t) { return 0.085 * Math.pow(t, 1.3) * (1 - smooth(0.9, 1, t)); }
    for (var pi = 0; pi <= NPT; pi++) { var tt = pi / NPT; prof.push([hr(tt), tt * HL]); }
    var hornGeo = lathe(T, prof, 96), hp = hornGeo.attributes.position;
    for (var vi = 0; vi < hp.count; vi++) {
      var vx = hp.getX(vi), vy = hp.getY(vi), vz = hp.getZ(vi), th = Math.atan2(vx, vz), t2 = vy / HL;
      var f = 1 + amp(t2) * (Math.pow(Math.abs(Math.sin(NP * th / 2)), 0.6) - 0.62);
      hp.setXYZ(vi, vx * f, vy, vz * f);
    }
    hornGeo.computeVertexNormals();
    var hornOut = mesh(hornGeo, M.brass, 0, 0, 0, hornG, 1);
    var hornIn = new T.Mesh(hornGeo, M.hornIn); hornG.add(hornIn);
    var lip = new T.TorusGeometry(HR1, 0.026, 12, 120); lip.rotateX(PI / 2);
    mesh(lip, M.brass, 0, HL, 0, hornG, 1);
    var thr = new T.TorusGeometry(HR0 + 0.012, 0.014, 8, 28); thr.rotateX(PI / 2);
    mesh(thr, M.brassD, 0, 0.01, 0, hornG, 1);
    var ribs = [];   // 每兩瓣之間一條凸起的接縫（八條合成一個網格）
    for (var ri = 0; ri < NP; ri++) {
      var a0 = ri * 2 * PI / NP, rp = [];
      for (var q = 0; q <= 40; q++) { var t3 = 0.03 + 0.95 * q / 40, rr0 = hr(t3) * (1 - amp(t3) * 0.62) + 0.004; rp.push(new T.Vector3(Math.sin(a0) * rr0, t3 * HL, Math.cos(a0) * rr0)); }
      ribs.push(new T.TubeGeometry(new T.CatmullRomCurve3(rp), 48, 0.0075, 5, false));
    }
    mesh(T.mergeGeometries(ribs), M.brassD, 0, 0, 0, hornG, 0);
    ribs.forEach(function (g) { g.dispose(); });
    // 喇叭頸部的一圈裝飾環
    var bandR = hr(0.22) * (1 - amp(0.22) * 0.62) + 0.01, band = new T.TorusGeometry(bandR, 0.011, 8, 40); band.rotateX(PI / 2);
    mesh(band, M.brassD, 0, HL * 0.22, 0, hornG, 1);

    // ---------- 搖把（右側） ----------
    var crankBase = new T.Group(); crankBase.position.set(BW / 2 + 0.012, 0.42, 0.28); root.add(crankBase);
    var ros = lathe(T, [[0, 0], [0.085, 0], [0.085, 0.008], [0.07, 0.016], [0.04, 0.022], [0.03, 0.04], [0, 0.042]], 36);
    ros.rotateZ(-PI / 2);
    mesh(ros, M.brass, 0, 0, 0, crankBase, 1);
    var crank = new T.Group(); crank.position.x = 0.1; crankBase.add(crank);
    var shaft = new T.CylinderGeometry(0.016, 0.016, 0.1, 12); shaft.rotateZ(PI / 2);
    mesh(shaft, M.nickel, -0.04, 0, 0, crank, 1);
    var crArm = new T.CubicBezierCurve3(new T.Vector3(0, 0, 0), new T.Vector3(0.02, 0.1, 0), new T.Vector3(0.0, 0.16, 0.02), new T.Vector3(0.02, 0.24, 0));
    mesh(new T.TubeGeometry(crArm, 20, 0.014, 8, false), M.nickel, 0, 0, 0, crank, 1);
    mesh(new T.SphereGeometry(0.024, 16, 12), M.nickel, 0, 0, 0, crank, 1);
    var hand = lathe(T, [[0, 0], [0.022, 0], [0.026, 0.02], [0.03, 0.06], [0.027, 0.1], [0.018, 0.12], [0, 0.124]], 20);
    hand.rotateZ(-PI / 2);
    mesh(hand, M.black, 0.03, 0.24, 0, crank, 1);
    mesh(new T.SphereGeometry(0.014, 12, 8), M.nickel, 0.025, 0.24, 0, crank, 1);

    // ---------- 鏡頭 ----------
    var cam = new T.PerspectiveCamera(30, 390 / 340, 0.1, 40);
    var TARGET = new T.Vector3(-0.07, 1.16, 0.02), AZ0 = 0.42, EL0 = 0.46, DIST = 6.6, YAW0 = 0.24;   // YAW0：整台先往左轉一點，喇叭口比較朝著你

    // 唱臂角度：唱針落在半徑 r 的那一圈時，唱臂要轉幾度（兩個圓的交點，取右邊那個）
    var C2 = { x: PX - AX, z: PZ - AZ }, dC = Math.sqrt(C2.x * C2.x + C2.z * C2.z), phiC = Math.atan2(-C2.z, C2.x);
    function armAngle(r) { var c = clamp((ARM_L * ARM_L + dC * dC - r * r) / (2 * ARM_L * dC), -1, 1); return phiC + Math.acos(c); }
    var phiRest = armAngle(0.9);
    var restD = (ARM_L + 0.03) * Math.cos(LIFT) - (REC_Y - TOP - JOINT) * Math.sin(LIFT);   // 唱臂抬起時唱針的水平距離（剛好落在小碗裡）
    rest.position.set(AX + Math.cos(phiRest) * restD, TOP, AZ - Math.sin(phiRest) * restD);

    var picks = [rec, lab, felt, recEdge, sbM];
    var ray = new T.Raycaster(), v2 = new T.Vector2(), mouthW = new T.Vector3(), tmpV = new T.Vector3();

    var world = {
      canvas: cv, R: R, scene: scene, cam: cam, root: root, spin: spin, armYaw: armYaw, armPitch: armPitch, crank: crank, lab: lab,
      M: M, armAngle: armAngle, phiRest: phiRest, w: 0, h: 0, pr: 0,
      resize: function (w, h, pr) {
        if (w === world.w && h === world.h && pr === world.pr) return false;
        world.w = w; world.h = h; world.pr = pr;
        R.setPixelRatio(pr); R.setSize(w, h, false);
        cam.aspect = w / h;
        // 畫面比較窄的時候（設計稿以外的尺寸）拉遠一點，整台都在框裡
        cam.userData.fit = Math.max(1, (390 / 340) / cam.aspect);
        cam.updateProjectionMatrix();
        return true;
      },
      setCamera: function (az, el, dist) {
        var d = dist * (cam.userData.fit || 1);
        cam.position.set(TARGET.x + Math.sin(az) * Math.cos(el) * d, TARGET.y + Math.sin(el) * d, TARGET.z + Math.cos(az) * Math.cos(el) * d);
        cam.lookAt(TARGET);
      },
      AZ0: AZ0, EL0: EL0, DIST: DIST, YAW0: YAW0, LIFT: LIFT,
      setLabel: function (canvasEl) {
        var old = M.label.map, t = tex(canvasEl, true);
        M.label.map = t; M.label.needsUpdate = true;
        if (old) { old.dispose(); texs.splice(texs.indexOf(old), 1); }
      },
      setTint: function (c0, c1) {
        try {
          var fc = new T.Color(c0), hsl = {};
          fc.getHSL(hsl);
          M.felt.color.setHSL(hsl.h, clamp(hsl.s * 0.7, 0.25, 0.6), clamp(hsl.l * 0.1, 0.012, 0.03));   // 線性色彩空間：很小的亮度＝很深的毛氈色
          M.felt.sheenColor.setHSL(hsl.h, 0.35, 0.07);
          tint.color.set(c1).lerp(new T.Color(0xFFFFFF), 0.25);
        } catch (e) { /* 顏色不對就維持原本的 */ }
      },
      mouth: function () {   // 喇叭口中心在畫面上的位置（CSS px）
        mouthW.set(0, HL * 0.92, 0); hornG.localToWorld(mouthW);
        tmpV.copy(mouthW).project(cam);
        return { x: (tmpV.x * 0.5 + 0.5) * world.w, y: (-tmpV.y * 0.5 + 0.5) * world.h };
      },
      pick: function (x, y) {   // x、y：畫布內的 CSS px
        if (!world.w) return false;
        v2.set(x / world.w * 2 - 1, -(y / world.h) * 2 + 1);
        ray.setFromCamera(v2, cam);
        return ray.intersectObjects(picks, false).length > 0;
      },
      render: function (shadows) { if (shadows) R.shadowMap.needsUpdate = true; R.render(scene, cam); },
      dispose: function () {
        scene.traverse(function (o) {
          if (o.isMesh) {
            if (o.geometry) o.geometry.dispose();
            var mats = Array.isArray(o.material) ? o.material : [o.material];
            mats.forEach(function (m) { if (m) m.dispose(); });
          }
        });
        disposables.forEach(function (g) { g.dispose(); });
        texs.forEach(function (t) { t.dispose(); });
        if (M.label.map) M.label.map.dispose();
        envRT.dispose();
        R.dispose();
        try { R.forceContextLoss(); } catch (e) { /* 略過 */ }
        if (cv.parentNode) cv.parentNode.removeChild(cv);
      }
    };
    root.rotation.y = YAW0;
    world.setCamera(AZ0, EL0, DIST);
    return world;
  }

  // ==================================================================================
  //  接上播放器
  // ==================================================================================
  function init(inst) {
    css();
    var st = {
      host: null, world: null, loading: false, failed: false, dropT: 0,
      raf: 0, last: 0, lastDraw: 0, reduce: false, lite: false, live: false, lastOn: null, prScale: 1,
      songKey: null, labelReq: 0, shownAt: 0,
      spin: 0, spinV: 0, lift: 1, liftV: 0, swing: null, swingV: 0, crankT: -1, wasPlaying: false,
      drag: null, yaw: 0, yawV: 0, notes: null, dirty: true, shadowDirty: true, lastShadow: 0
    };

    function cur() { return inst.song(inst.state.cur) || null; }
    function hero() { return cur() || (inst.SONGS || []).filter(function (x) { return !x.nc; })[0] || (inst.SONGS || [])[0] || null; }
    function playing() { return !!inst.state.playing && !!cur(); }
    function isReduce() { var s = inst.state; return !!(s.fx && s.fx.reduce) || !!(mq && mq.matches) || lsGet('warmth.lowpower') === '1'; }
    function isLite() { return document.documentElement.classList.contains('wk-lite') || lsGet('yw_fx') === 'lite'; }
    function isLive() { var s = inst.state; return !!s.open && !document.hidden && !inst.__imOpen && (s.pl || {}).mode === 'gramo'; }
    function scaleOf(node) { var r = node.getBoundingClientRect(); return node.offsetWidth ? r.width / node.offsetWidth : 1; }

    function toggle() {
      if (!cur()) { var h0 = hero(), s = inst.state; if (h0) inst.play(h0.id, s.queue && s.queue.length ? s.queue : (inst.SONGS || []).map(function (x) { return x.id; })); }
      else inst.setState({ playing: !inst.state.playing });
      setTimeout(check, 0);
    }

    // ---------- 圓標：換歌時換封面 ----------
    function songKey(so) { return so ? so.id + '|' + (so.pic || '') + '|' + (so.c || []).join(',') + '|' + (so.t || '') : 'none'; }
    function wantLabel(force) {
      var w = st.world, so = hero(), k = songKey(so);
      if (!w || (k === st.songKey && !force)) return;
      st.songKey = k;
      var req = ++st.labelReq, cc = (so && so.c) || [];
      w.setTint(hex(cc[0], '#5A1424'), hex(so && so.c2, hex(cc[1], '#B8C8FF')));
      st.dirty = true;
      if (!so || !so.pic) { w.setLabel(labelFallback(so)); labelReady(); return; }
      var im = new Image(), done = false;
      im.crossOrigin = 'anonymous';
      var fail = function () { if (done || req !== st.labelReq || !st.world) return; done = true; st.world.setLabel(labelFallback(so)); labelReady(); };
      im.onload = function () {
        if (done || req !== st.labelReq || !st.world) return;
        done = true;
        var c;
        try { c = labelFromImage(im); } catch (e) { c = labelFallback(so); }
        try { st.world.setLabel(c); } catch (e2) { st.world.setLabel(labelFallback(so)); }   // 封面不能上傳成貼圖（跨網域）：改畫一張
        labelReady();
      };
      im.onerror = fail;
      setTimeout(function () { if (!done && req === st.labelReq && st.world && !st.world.M.label.map) { st.world.setLabel(labelFallback(so)); labelReady(); } }, 1600);   // 第一次很久還沒載到：先放畫的那張
      im.src = picUrl(so.pic, 500);   // 用 500 不用 512：鎖定畫面的封面是 512，service worker 可能存了一份不能拿來做 3D 貼圖的（no-cors），網址錯開
    }
    function labelReady() { st.dirty = true; kick(); }

    // ---------- 建立、釋放 ----------
    function start() {
      if (st.loading || st.world || st.failed) return;
      if (!hasGL()) { st.failed = true; return; }   // 留著模板裡的平面留聲機
      st.loading = true;
      loadThree().then(function (T) {
        st.loading = false;
        if (!st.host || !st.host.isConnected || st.world) return;
        try { st.world = buildWorld(T, { lite: isLite() }); }
        catch (e) { st.failed = true; console.warn('[music-gramo3d] 開不了 WebGL，用平面的留聲機', e); return; }
        st.lite = isLite();
        st.world.canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); lost(e.target); });
        st.songKey = null; st.swing = null; st.lift = playing() ? 0 : 1; st.spinV = 0; st.wasPlaying = playing();
        attach();
        wantLabel(true);
        check();
      }, function (e) { st.loading = false; st.failed = true; console.warn('[music-gramo3d] three.js 載入失敗，用平面的留聲機', e); });
    }
    var lostN = 0;
    function lost(cv) {   // 繪圖環境被系統收走（背景太久、記憶體不夠）：丟掉重建；一直掉就改用平面的
      if (!st.world || st.world.canvas !== cv) return;   // 自己釋放時（forceContextLoss）也會觸發，那不算
      if (++lostN >= 3) st.failed = true;
      drop();
    }
    function drop() {
      stop();
      var w = st.world;
      st.world = null; st.songKey = null; st.shownAt = 0;
      if (w) { try { w.dispose(); } catch (e) { /* 略過 */ } }
      if (st.notes && st.notes.parentNode) st.notes.parentNode.removeChild(st.notes);
      if (st.host) st.host.classList.remove('ok', 'on', 'hot', 'drag');
    }
    function attach() {
      var h = st.host, w = st.world;
      if (!h || !w) return;
      if (w.canvas.parentNode !== h) h.appendChild(w.canvas);
      if (!st.notes) {
        st.notes = document.createElement('div');
        st.notes.className = 'mg3-nt';
        st.notes.setAttribute('aria-hidden', 'true');
        var G = ['♪', '♫', '♬', '♩', '♪'], html = '';
        for (var i = 0; i < 5; i++) html += '<i style="--d:' + (3 + i * 0.37).toFixed(2) + 's;--dl:-' + (i * 0.71).toFixed(2) + 's;--sz:' + (15 + (i * 7) % 9) + 'px;--tx:' + (-30 - (i * 13) % 36) + 'px;--ty:' + (-52 - (i * 17) % 40) + 'px">' + G[i] + '</i>';
        st.notes.innerHTML = html;
      }
      if (st.notes.parentNode !== h) h.appendChild(st.notes);
      if (st.shownAt) h.classList.add('ok');   // 模板重建了空位：已經畫好的直接顯示
      resize();
      st.dirty = true;
    }
    function resize() {
      var h = st.host, w = st.world;
      if (!h || !w) return;
      var cw = h.clientWidth || 390, ch = h.clientHeight || 340, k = scaleOf(h) || 1;
      var pr = Math.min(2, (window.devicePixelRatio || 1) * k) * (st.lite ? 0.75 : 1) * st.prScale;
      pr = Math.max(0.75, Math.round(pr * 4) / 4);
      if (w.resize(cw, ch, pr)) st.dirty = true;
    }

    // ---------- 每一格 ----------
    function stop() { if (st.raf) cancelAnimationFrame(st.raf); st.raf = 0; }
    function kick() {
      if (st.raf || !st.world || !st.live) return;
      st.last = performance.now();
      st.raf = requestAnimationFrame(frame);
    }
    var perf = { n: 0, sum: 0 };
    function frame(now) {
      st.raf = 0;
      var w = st.world;
      if (!w || !st.live) return;
      var dt = Math.min(0.05, Math.max(0, (now - st.last) / 1000));
      st.last = now;
      var busy = false;
      try { busy = step(w, dt, now); } catch (e) { console.warn('[music-gramo3d]', e); }
      // 只剩呼吸（暫停中）時一秒畫 30 格就夠；減少動態時只在有變化的時候畫一張
      var calm = !st.drag && !st.animating && Math.abs(st.spinV) < 0.01;
      if (st.dirty || (busy && (!calm || now - st.lastDraw > 31))) {
        var sh = st.animating || !!st.drag || st.yaw !== 0 || !st.shownAt || st.shadowDirty || now - st.lastShadow > 2000;
        w.render(sh);
        if (sh) { st.lastShadow = now; st.shadowDirty = false; }
        st.lastDraw = now; st.dirty = false;
        adapt(dt);
        if (!st.shownAt) reveal();
        placeNotes(w);
      }
      if (busy || st.dirty) st.raf = requestAnimationFrame(frame);
    }
    function adapt(dt) {   // 手機太慢（一直掉到 25 格以下）：解析度降一點
      if (st.reduce || !dt) return;
      perf.n++; perf.sum += dt;
      if (perf.n >= 90) {
        var avg = perf.sum / perf.n;
        perf.n = 0; perf.sum = 0;
        if (avg > 0.04 && st.prScale > 0.6) { st.prScale -= 0.15; resize(); }
      }
    }
    function reveal() {
      if (!st.world || !st.world.M.label.map) return;   // 等圓標好了才把平面圖換掉，免得閃一下空白的圓標
      st.shownAt = performance.now();
      if (st.host) st.host.classList.add('ok');
    }
    function placeNotes(w) {
      if (!st.notes || st.reduce) return;
      var p = w.mouth();
      st.notes.style.transform = 'translate(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px)';
    }
    // 彈簧（臨界阻尼）：x 往 target 走，回傳新的 [x, v]
    function spring(x, v, target, w0, dt) {
      var a = w0 * w0 * (target - x) - 2 * w0 * v;
      v += a * dt; x += v * dt;
      return [x, v];
    }
    function step(w, dt, now) {
      var on = playing(), so = cur(), red = st.reduce, busy = false;
      st.animating = false;
      // 唱片：開始轉的時候快一點跟上，停的時候慢慢停
      var target = on && !red ? RPM : 0;
      if (red) st.spinV = 0;
      else {
        st.spinV += (target - st.spinV) * (1 - Math.exp(-dt * (target > st.spinV ? 2.4 : 1.1)));
        if (Math.abs(st.spinV - target) < 0.002) st.spinV = target;
      }
      if (st.spinV) { st.spin = (st.spin + st.spinV * dt) % (PI * 2); busy = true; }
      w.spin.rotation.y = -st.spin;   // 從上面看是順時針
      // 唱臂：播放時先移到位置再放下；暫停時先抬起來再移開
      var frac = so && so.d ? clamp((inst.state.pos || 0) / so.d, 0, 1) : 0;
      var playAng = w.armAngle(0.665 - 0.3 * frac), wantSwing = on ? playAng : w.phiRest;
      if (st.swing === null) { st.swing = wantSwing; st.swingV = 0; st.lift = on ? 0 : 1; st.liftV = 0; }
      var liftT = on ? (Math.abs(st.swing - playAng) < 0.02 ? 0 : 1) : 1;
      var swingT = on ? playAng : (st.lift > 0.85 ? w.phiRest : st.swing);
      if (red) { st.lift = on ? 0 : 1; st.swing = wantSwing; st.liftV = st.swingV = 0; }
      else {
        var s1 = spring(st.swing, st.swingV, swingT, 6, dt); st.swing = s1[0]; st.swingV = s1[1];
        var s2 = spring(st.lift, st.liftV, liftT, 8, dt); st.lift = s2[0]; st.liftV = s2[1];
        if (Math.abs(st.swing - swingT) > 0.0015 || Math.abs(st.swingV) > 0.002 || Math.abs(st.lift - liftT) > 0.002 || Math.abs(st.liftV) > 0.002) { busy = true; st.animating = true; }
        if (on && liftT === 0 && st.lift < 0.0005) { st.lift = 0; st.liftV = 0; }   // 放到唱片上就停住，不往下彈
      }
      w.armYaw.rotation.y = st.swing;
      w.armPitch.rotation.z = Math.max(0, st.lift) * w.LIFT;
      // 搖把：按下播放時轉一圈（上發條）
      if (on && !st.wasPlaying && !red) st.crankT = 0;
      st.wasPlaying = on;
      if (st.crankT >= 0) {
        st.crankT += dt / 1.3;
        var e = st.crankT >= 1 ? 1 : 1 - Math.pow(1 - st.crankT, 3);
        w.crank.rotation.x = -e * PI * 2;
        if (st.crankT >= 1) { st.crankT = -1; w.crank.rotation.x = 0; }
        busy = true; st.animating = true;
      }
      // 手指拖著轉；放開彈回來
      if (!st.drag) {
        if (red) { st.yaw = 0; st.yawV = 0; }
        else { var s3 = spring(st.yaw, st.yawV, 0, 7, dt); st.yaw = s3[0]; st.yawV = s3[1]; if (Math.abs(st.yaw) > 0.0008 || Math.abs(st.yawV) > 0.001) { busy = true; st.animating = true; } else { st.yaw = 0; st.yawV = 0; } }
      } else busy = true;
      w.root.rotation.y = w.YAW0 + st.yaw;
      // 鏡頭微微呼吸
      var t = now / 1000, az = w.AZ0, el = w.EL0, dist = w.DIST;
      if (!red) { az += Math.sin(t * 0.31) * 0.035; el += Math.sin(t * 0.23 + 1.1) * 0.016; dist += Math.sin(t * 0.19 + 0.4) * 0.06; busy = true; }
      w.setCamera(az, el, dist);
      return busy;
    }

    // ---------- 手勢 ----------
    function local(e) { var r = st.host.getBoundingClientRect(), k = scaleOf(st.host) || 1; return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k }; }
    function onDown(e) {
      if (!st.world || (e.pointerType === 'mouse' && e.button !== 0)) return;
      st.drag = null;
      st.press = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw0: st.yaw, h: null, k: scaleOf(st.host) || 1 };
    }
    function onMove(e) {
      if (!st.world) return;
      var p = st.press;
      if (p && p.id === e.pointerId) {
        var dx = (e.clientX - p.x) / p.k, dy = (e.clientY - p.y) / p.k;
        if (p.h === null) {
          if (Math.abs(dx) < 7 && Math.abs(dy) < 7) return;
          p.h = Math.abs(dx) > Math.abs(dy);
          if (!p.h) { st.press = null; return; }   // 上下滑交給頁面
          try { st.host.setPointerCapture(e.pointerId); } catch (x) { /* 略過 */ }
          st.drag = p; st.host.classList.add('drag');
        }
        // 越拖越重（最多轉 40 度左右）
        var raw = p.yaw0 + dx * 0.0065;
        st.yaw = 0.7 * Math.tanh(raw / 0.7); st.yawV = 0;
        st.dirty = true; kick();
        return;
      }
      if (e.pointerType === 'mouse' && st.host) {
        var q = local(e), hot = st.world.pick(q.x, q.y);
        if (hot !== st.host.classList.contains('hot')) st.host.classList.toggle('hot', hot);
      }
    }
    function onUp(e, cancel) {
      var p = st.press;
      if (!p || p.id !== e.pointerId) return;
      st.press = null;
      if (st.drag) { st.drag = null; st.host.classList.remove('drag'); st.dirty = st.shadowDirty = true; kick(); return; }
      if (cancel || !st.world) return;
      var q = local(e);
      if (st.world.pick(q.x, q.y)) toggle();
    }

    // ---------- 掛上模板的空位、跟著播放狀態更新 ----------
    function bindHost(h) {
      if (st.host === h) return;
      st.host = h;
      if (!h.__mg3dOn) {   // 同一個空位只綁一次（不然點一下會切換兩次）
        h.__mg3dOn = true;
        h.setAttribute('role', 'button');
        h.setAttribute('tabindex', '0');
        h.setAttribute('data-no-press', '');
        h.addEventListener('pointerdown', onDown);
        h.addEventListener('pointermove', onMove);
        h.addEventListener('pointerup', function (e) { onUp(e, false); });
        h.addEventListener('pointercancel', function (e) { onUp(e, true); });
        h.addEventListener('pointerleave', function () { h.classList.remove('hot'); });
        h.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
      }
      if (st.world) attach();
    }
    function check() {
      var h = document.getElementById('mgramo3d'), s = inst.state, inMode = (s.pl || {}).mode === 'gramo';
      if (!h || !inMode) {   // 不在留聲機模式（或打開了歌詞）：停下來，一下子之後整個釋放
        st.live = false; stop();
        if (!st.world) st.host = null;
        else if (!st.dropT) st.dropT = setTimeout(function () { st.dropT = 0; var h2 = document.getElementById('mgramo3d'); if (!h2 || (inst.state.pl || {}).mode !== 'gramo') { drop(); st.host = null; } }, 1200);
        return;
      }
      if (st.dropT) { clearTimeout(st.dropT); st.dropT = 0; }
      bindHost(h);
      var on = playing();
      h.classList.toggle('on', on);
      var red = isReduce();
      if (red !== st.reduce) { st.reduce = red; st.dirty = st.shadowDirty = true; }
      h.classList.toggle('rd', red);
      var label = (on ? '暫停' : '播放') + '：' + ((hero() || {}).t || '留聲機') + '。左右拖可以轉動留聲機';
      if (h.getAttribute('aria-label') !== label) h.setAttribute('aria-label', label);
      st.live = isLive();
      if (st.failed) return;
      if (!st.world) { if (st.live) start(); return; }
      if (st.world.canvas.parentNode !== h) attach();
      st.lite = isLite();   // 簡化特效：解析度低一點（陰影只在建立時決定）
      resize();
      wantLabel(false);
      if (on !== st.lastOn) { st.lastOn = on; st.dirty = st.shadowDirty = true; }
      if (red && on && performance.now() - st.lastDraw > 4000) st.dirty = st.shadowDirty = true;   // 靜止畫面：唱臂隔一陣子跟上播放進度
      if (!st.live) stop();
      else if (st.dirty || !red || st.drag) kick();
    }

    setInterval(check, 250);
    if (window.MutationObserver) new MutationObserver(function () { try { var h = document.getElementById('mgramo3d'); if ((h && h !== st.host) || (!h && st.host)) check(); } catch (e) { /* 略過 */ } }).observe(document.body, { childList: true, subtree: true });
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    window.addEventListener('resize', function () { if (st.world) { resize(); kick(); } });
    if (mq && mq.addEventListener) mq.addEventListener('change', check);
    check();
  }
})();
