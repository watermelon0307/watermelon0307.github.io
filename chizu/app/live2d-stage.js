// 舞台：畫一個 Live2D 模型。檔案全部由外面傳進來、放在記憶體；這裡沒有網路，也碰不到芝芝的資料（為什麼分兩層見 live2d.js）。
// 外面只會說四件事：set（動作、表情、大小、位置、要不要動）、tap（點了一下）、look（看哪邊）、show（畫面上看不看得到）。
/* global PIXI, Live2DCubismCore */
async function chizuStage({ pack, first }, port) {
  const L = PIXI.live2d, files = new Map(pack.files.map((f) => [f.path, f])), canvas = document.querySelector('canvas'), dpr = Math.min(2, devicePixelRatio || 1);
  const num = (v, lo, hi, or) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, +v)) : or), text = (b) => new TextDecoder().decode(b), plain = (say) => Object.assign(new Error(say), { say });
  const now = { motion: '', exp: '', zoom: 1, x: 0, y: 0, walk: 0, still: false, show: true }; let eyes = [0, 0], box = null, playing = null, timer = 0, hop = 0, time = 0, last = 0, dead = false;

  // ---------- 載入 ----------
  L.config.sound = false; L.config.preserveExpressionOnMotion = true; L.config.logLevel = L.LogLevel.LOG_LEVEL_ERROR;
  L.ModelSettings.prototype.resolveURL = (p) => p;                                   // 路徑就是名字，不是網址
  L.Live2DLoader.middlewares = [(ctx, next) => { const f = files.get(ctx.url); if (!f) return Promise.reject(new Error('沒有 ' + ctx.url)); ctx.result = ctx.type === 'json' ? JSON.parse(text(f.bytes)) : f.bytes; return next(); }];
  PIXI.Texture.fromURL = (p) => texture(p);
  // 桌寵很小：貼圖縮到夠用就好。原圖常常一張 4096，手機的顯示記憶體放不下幾張
  const cap = innerWidth * dpr > 400 ? 2048 : 1024;
  async function texture(path) {
    const f = files.get(path), url = URL.createObjectURL(new Blob([f.bytes], { type: f.type })), img = new Image(); img.src = url;
    try { await img.decode(); } catch { throw plain(`貼圖「${path.split('/').pop()}」打不開，檔案可能壞了。`); } finally { URL.revokeObjectURL(url); }
    const k = Math.min(1, cap / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k)); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
    return new PIXI.Texture(new PIXI.BaseTexture(c, { mipmap: PIXI.MIPMAP_MODES.ON }));
  }
  await L.cubism4Ready();                                                            // 核心自己要準備一下，太早問版本會壞掉
  const moc = files.get(pack.settings.FileReferences.Moc).bytes, newest = Live2DCubismCore.Version.csmGetLatestMocVersion();
  if (new Uint8Array(moc)[4] > newest) throw plain('這個模型是用更新的 Cubism 匯出的，這裡還畫不出來。匯出時選舊一版的格式再放一次。');
  let gl; try { gl = new PIXI.Renderer({ view: canvas, width: innerWidth, height: innerHeight, resolution: dpr, autoDensity: true, backgroundAlpha: 0, antialias: true, powerPreference: 'low-power' }); } catch { throw plain('這台裝置的瀏覽器不能畫 Live2D。'); }
  const model = await L.Live2DModel.from({ ...pack.settings, url: 'model3.json' }, { autoUpdate: false, autoHitTest: false, autoFocus: false, checkMocConsistency: true, idleMotionGroup: first.motion || undefined });
  const inner = model.internalModel, core = inner.coreModel, moves = inner.motionManager, stage = new PIXI.Container(); stage.addChild(model); try { inner.renderer.useHighPrecisionMask(true); } catch { /* 遮罩少的模型用不到 */ }

  // ---------- 大小與位置 ----------
  // 很多模型的畫布比人大一圈：先用頂點抓大概，再看真的有顏色的地方，腳才會站在地上
  function outline() {
    const m = core.getModel(), c = m.canvasinfo, d = m.drawables, b = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < d.count; i++) { if (d.opacities[i] < 0.05 || !(d.dynamicFlags[i] & 1)) continue; const v = d.vertexPositions[i]; for (let j = 0; j < v.length; j += 2) { const x = c.CanvasOriginX + v[j] * c.PixelsPerUnit, y = c.CanvasOriginY - v[j + 1] * c.PixelsPerUnit; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } }
    return b[2] - b[0] > 1 && b[3] - b[1] > 1 ? b : [0, 0, inner.originalWidth, inner.originalHeight];
  }
  function painted() {
    gl.render(stage); const w = canvas.width, h = canvas.height, px = new Uint8Array(w * h * 4), b = [w, h, -1, -1]; gl.gl.readPixels(0, 0, w, h, gl.gl.RGBA, gl.gl.UNSIGNED_BYTE, px);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 24) { b[0] = Math.min(b[0], x); b[2] = Math.max(b[2], x); b[1] = Math.min(b[1], h - 1 - y); b[3] = Math.max(b[3], h - 1 - y); }
    if (b[2] - b[0] < 8 || b[3] - b[1] < 8) return null; const s = model.scale.x, at = (v, o) => (v / dpr - o) / s; return [at(b[0], model.x), at(b[1], model.y), at(b[2] + 1, model.x), at(b[3] + 1, model.y)];
  }
  // 平常站在底邊；放大到頂著上緣以後就固定頭的位置，往下超出去
  function place(z = now) {
    const W = innerWidth, H = innerHeight, bw = box[2] - box[0], bh = box[3] - box[1], s = Math.min(W * 0.96 / bw, H * 0.91 / bh) * z.zoom, tall = bh * s, lift = (now.walk ? Math.abs(Math.sin(time * 7)) * 0.03 : 0) + (hop > 0 ? Math.sin(Math.min(1, hop) * Math.PI) * 0.07 : 0);
    model.scale.set(s); model.x = W / 2 - (box[0] + bw / 2) * s + z.x * W; model.y = (tall <= H * 0.91 ? H * 0.95 - tall : H * 0.04) - box[1] * s + (z.y - lift) * H;
  }
  // 清單上的小圖：頭那一塊
  function face() { const bw = box[2] - box[0], bh = box[3] - box[1], side = Math.min(bw, bh * (bh > bw * 1.6 ? 0.3 : 0.55)), W = innerWidth, s = W / side, old = [model.scale.x, model.x, model.y]; model.scale.set(s); model.x = W / 2 - (box[0] + bw / 2) * s; model.y = -box[1] * s; gl.render(stage); const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(canvas, 0, 0, canvas.width, canvas.width, 0, 0, 96, 96); model.scale.set(old[0]); model.x = old[1]; model.y = old[2]; return c.toDataURL('image/webp', 0.86); }

  // ---------- 動作與表情 ----------
  const known = (m) => (moves.definitions?.[m] ? m : ''), express = (n) => { const e = moves.expressionManager; if (!e) return; if (n) model.expression(n); else e.resetExpression(); };
  // 動作停了、又沒有待機動作可以接：回到原本的樣子，才不會定在揮手的一半
  const relax = () => { const p = core.getModel().parameters; for (let i = 0; i < p.count; i++) p.values[i] = p.defaultValues[i]; core.saveParameters(); };
  moves.on('motionFinish', () => { if (!moves.groups.idle) relax(); });
  async function wear() {
    const m = known(now.motion); moves.groups.idle = m || undefined; clearTimeout(timer); express(now.exp); if (m === playing) return;          // groups.idle 演完會自己再接一次，等於一直循環
    playing = m; if (m) await moves.startMotion(m, 0, 3); else { moves.stopAllMotions(); relax(); }
  }
  function tap(p) { const m = known(p.motion); if (m) { playing = null; moves.startMotion(m, 0, 3); } if (p.exp) { express(p.exp); clearTimeout(timer); timer = setTimeout(() => express(now.exp), 3200); } if (!m && !p.exp) hop = 1; }
  const gaze = () => inner.focusController.focus(now.walk ? now.walk * 0.9 : eyes[0], now.walk ? 0 : eyes[1]);

  // ---------- 播放 ----------
  const draw = () => { place(); gl.render(stage); }, alive = () => !dead && now.show && !now.still && !document.hidden;
  const crash = (e) => { if (dead) return; dead = true; console.warn(e); port.postMessage({ type: 'error', text: '這個模型畫到一半停住了。換回芝芝，或重新放一次。' }); };
  function frame(t) { if (dead) return; requestAnimationFrame(frame); if (t - last < 32 || !alive()) return; const dt = Math.min(100, t - last); last = t; time += dt / 1000; hop = Math.max(0, hop - dt / 380); try { model.update(dt); draw(); } catch (e) { crash(e); } }
  const skip = (ms) => { for (let i = 0; i < ms; i += 33) { model.elapsedTime += 33; inner.update(33, model.elapsedTime); } };
  // 不動的時候（減少動態、快沒電）：直接跳到動作擺好的樣子，畫一張就停
  async function set(m) {
    Object.assign(now, { motion: String(m.motion || ''), exp: String(m.exp || ''), zoom: num(m.zoom, 0.3, 4, 1), x: num(m.x, -1, 1, 0), y: num(m.y, -1, 1, 0), walk: Math.sign(+m.walk || 0), still: !!m.still }); gaze();
    try { await wear(); if (now.still && !dead) { skip(1200); draw(); } } catch (e) { crash(e); }
  }
  port.onmessage = ({ data: m }) => { if (dead || !m) return; if (m.type === 'set') set(m); else if (m.type === 'tap') { if (!now.still) tap(m); } else if (m.type === 'look') { eyes = [num(m.x, -1, 1, 0), num(m.y, -1, 1, 0)]; gaze(); } else if (m.type === 'show') now.show = !!m.on; };
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (!dead) { dead = true; port.postMessage({ type: 'lost' }); } });
  addEventListener('resize', () => { if (dead) return; gl.resize(innerWidth, innerHeight); draw(); });

  await set({ ...first, still: false, walk: 0 }); skip(66); box = outline(); place({ zoom: 1, x: 0, y: 0 }); const seen = painted(); if (seen) box = seen;
  const thumb = first.thumb ? face() : ''; await set(first); draw(); port.postMessage({ type: 'ready', thumb }); requestAnimationFrame(frame);
}
