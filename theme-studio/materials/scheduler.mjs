// The preview, glass renderer and viewport share one frame. A covered surface
// can still receive edits. Keep the reasons until both visibility gates open.
export class DirtyScheduler {
  constructor(callback, { windowRef = globalThis.window, documentRef = globalThis.document, autoEvents = true } = {}) {
    if (typeof callback !== 'function') throw new TypeError('DirtyScheduler 需要 callback');
    this.callback = callback; this.window = windowRef; this.document = documentRef;
    this.reasons = new Set(); this.frame = null;
    this.disposed = false; this.callbackCount = 0; this.coalescedCount = 0; this.lastError = null;
    const classes = documentRef?.documentElement?.classList;
    this.covered = !!classes?.contains('wos-covered');
    this.parked = !!classes?.contains('wos-parked');
    this.tick = () => {
      this.frame = null;
      if (this.disposed || this.paused || !this.reasons.size) return;
      const reasons = [...this.reasons].sort();
      this.reasons.clear(); this.callbackCount += 1;
      try { this.callback(Object.freeze(reasons)); } catch (error) { this.lastError = error; }
    };
    this.onVisibility = ({ type } = {}) => {
      if (type === 'wos:covered' || type === 'wos:uncovered') this.covered = type === 'wos:covered';
      if (type === 'wos:shown' || type === 'wos:hidden') this.parked = type === 'wos:hidden';
      if (this.paused) this.cancelFrame();
      else this.invalidate('visibility');
    };
    this.lifecycle = ['visibilitychange', 'wos:covered', 'wos:uncovered', 'wos:hidden', 'wos:shown'];
    this.onScroll = () => this.invalidate('scroll');
    this.onResize = () => { this.invalidate('resize'); this.watchDPR(); };
    this.onDPR = () => { this.watchDPR(); this.invalidate('dpr'); };
    if (autoEvents) this.attach();
  }
  get paused() { return this.covered || this.parked || this.document?.hidden; }
  attach() {
    for (const type of this.lifecycle) this.document?.addEventListener?.(type, this.onVisibility);
    this.window?.addEventListener?.('scroll', this.onScroll, true); this.window?.addEventListener?.('resize', this.onResize);
    this.window?.visualViewport?.addEventListener?.('scroll', this.onScroll); this.window?.visualViewport?.addEventListener?.('resize', this.onResize);
    this.watchDPR();
  }
  watchDPR() {
    this.dprQuery?.removeEventListener?.('change', this.onDPR);
    const ratio = this.window?.devicePixelRatio || 1;
    this.dprQuery = this.window?.matchMedia?.(`(resolution: ${ratio}dppx)`) || null;
    this.dprQuery?.addEventListener?.('change', this.onDPR, { once: true });
  }
  invalidate(reason = 'dirty') {
    if (this.disposed) return false;
    this.reasons.add(reason);
    if (this.paused) return false;
    if (this.frame != null) { this.coalescedCount += 1; return false; }
    this.usingRAF = !!this.window?.requestAnimationFrame && !!this.window?.cancelAnimationFrame;
    this.frame = this.usingRAF ? this.window.requestAnimationFrame(this.tick) : setTimeout(this.tick, 16);
    return true;
  }
  cancelFrame() {
    if (this.frame == null) return;
    // Timer and RAF identifiers can overlap. Do not cancel an unrelated save.
    if (this.usingRAF) this.window.cancelAnimationFrame(this.frame);
    else clearTimeout(this.frame);
    this.frame = null;
  }
  flush() { this.cancelFrame(); this.tick(); }
  dispose() {
    this.disposed = true; this.reasons.clear(); this.cancelFrame();
    for (const type of this.lifecycle) this.document?.removeEventListener?.(type, this.onVisibility);
    this.window?.removeEventListener?.('scroll', this.onScroll, true); this.window?.removeEventListener?.('resize', this.onResize);
    this.window?.visualViewport?.removeEventListener?.('scroll', this.onScroll); this.window?.visualViewport?.removeEventListener?.('resize', this.onResize);
    this.dprQuery?.removeEventListener?.('change', this.onDPR);
  }
}
