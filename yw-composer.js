// 部分輸入法先結束組字，才送出同一次選字的 Enter。
(() => {
  const states = new WeakMap();
  const isDraft = target => target?.matches?.('textarea#draft, textarea#gdraft, .composer textarea');
  document.addEventListener('compositionstart', ({target}) => {
    if (isDraft(target)) states.set(target, Infinity);
  }, true);
  document.addEventListener('compositionend', ({target}) => {
    if (isDraft(target)) states.set(target, performance.now() + 60);
  }, true);
  document.addEventListener('blur', ({target}) => states.delete(target), true);
  document.addEventListener('keyup', ({target, key}) => {
    if (key === 'Enter' && states.get(target) !== Infinity) states.delete(target);
  }, true);
  document.addEventListener('keydown', e => {
    if (!isDraft(e.target)) return;
    const until = states.get(e.target);
    if (until === undefined) return;
    if (until !== Infinity && (performance.now() >= until || e.key !== 'Enter')) {
      states.delete(e.target);
      return;
    }
    if (e.key !== 'Enter' || e.shiftKey) return;
    // 組字中保留系統原生確認動作。組字結束後避免額外插入換行。
    if (until !== Infinity && !e.isComposing && e.keyCode !== 229) e.preventDefault();
    e.stopPropagation();
  }, true);
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.shiftKey || !isDraft(e.target)) return;
    if (e.isComposing || e.keyCode === 229 || states.has(e.target)) return;
    try {
      if (localStorage.getItem('warmth.chat.sendKey') === 'mod' && !e.ctrlKey && !e.metaKey) {
        e.stopPropagation(); // 保留 textarea 原生換行
      }
    } catch { /* 無儲存權限時沿用預設鍵 */ }
  }, true);
})();
