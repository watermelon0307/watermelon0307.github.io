// 一張會記住「上次畫在哪個鏡頭」的 canvas：四周多畫一圈，平移縮放時只改 transform，跑出範圍或停下來才重畫。

export const maxCanvasArea = () => (/iP(hone|ad|od)|Macintosh.*Mobile/.test(navigator.userAgent) ? 16e6 : 60e6);

export class Sheet {
  constructor(cls, paint) {
    this.el = document.createElement('canvas');
    this.el.className = 'cv-sheet ' + cls;
    this.el.setAttribute('aria-hidden', 'true');
    this.paint = paint; this.cam = null; this.dirty = true; this.pad = 0; this.empty = true;
    this.el.width = this.el.height = 1;
  }

  fit(cam) {
    const pad = Math.round(Math.min(260, Math.max(cam.w, cam.h) * 0.22)), w = cam.w + pad * 2, h = cam.h + pad * 2;
    // 高解析度大螢幕上，多出來的一圈可能超過瀏覽器的 canvas 上限，寧可降一點解析度
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 3, Math.sqrt(maxCanvasArea() / 2 / (w * h))), pw = Math.ceil(w * dpr), ph = Math.ceil(h * dpr);
    if (this.el.width !== pw || this.el.height !== ph) { this.el.width = pw; this.el.height = ph; this.el.style.width = pw / dpr + 'px'; this.el.style.height = ph / dpr + 'px'; }
    this.pad = pad; this.dpr = dpr;
  }

  // 目前看得到的範圍有沒有超出上次畫的
  covers(cam, moving = false) {
    const c = this.cam;
    if (!c || c.w !== cam.w || c.h !== cam.h) return false;
    const k = cam.zoom / c.zoom;
    // 僅在移動中允許把已覆蓋整張圖的縮圖繼續縮小。一般查詢維持原倍率限制，停下由 crisp 補回實際線寬。
    if (this.whole) return k <= 2.2 && k >= (moving ? 0.11 : 0.45);
    if (k > 2.2 || k < 0.45) return false;
    const hw = (cam.w / 2 + this.pad) / c.zoom, hh = (cam.h / 2 + this.pad) / c.zoom, vw = cam.w / 2 / cam.zoom, vh = cam.h / 2 / cam.zoom;
    return Math.abs(cam.x - c.x) + vw <= hw + 0.01 && Math.abs(cam.y - c.y) + vh <= hh + 0.01;
  }
  // 差半個像素線就會糊，所以停下來時位置也要完全對上
  crisp(cam) { const c = this.cam; return !!c && c.zoom === cam.zoom && c.x === cam.x && c.y === cam.y; }

  draw(cam, dpr = globalThis.devicePixelRatio) {
    this.whole = false;
    this.fit(cam);
    const ctx = this.el.getContext('2d'), k = cam.zoom * this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!this.empty) ctx.clearRect(0, 0, this.el.width, this.el.height);
    ctx.setTransform(k, 0, 0, k, (cam.w / 2 + this.pad - cam.x * cam.zoom) * this.dpr, (cam.h / 2 + this.pad - cam.y * cam.zoom) * this.dpr);
    const area = { x: cam.x - (cam.w / 2 + this.pad) / cam.zoom, y: cam.y - (cam.h / 2 + this.pad) / cam.zoom, w: (cam.w + this.pad * 2) / cam.zoom, h: (cam.h + this.pad * 2) / cam.zoom };
    this.empty = !this.paint(ctx, area, cam);
    this.el.style.visibility = this.empty ? 'hidden' : '';
    this.cam = { x: cam.x, y: cam.y, zoom: cam.zoom, w: cam.w, h: cam.h, dpr };
    this.dirty = false;
    this.place(cam);
  }

  place(cam) {
    const c = this.cam;
    if (!c || this.empty) return;
    const k = cam.zoom / c.zoom, x = (c.x - (c.w / 2 + this.pad) / c.zoom - cam.x) * cam.zoom + cam.w / 2, y = (c.y - (c.h / 2 + this.pad) / c.zoom - cam.y) * cam.zoom + cam.h / 2;
    this.el.style.transform = `translate(${x}px,${y}px)${k === 1 ? '' : ` scale(${k})`}`;
  }
}
