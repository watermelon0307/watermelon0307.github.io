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

// 只接收聊天文字框上的檔案，純文字貼上和拖曳沿用瀏覽器行為。
window.ywDraftImage = function (id, preview, warn) {
  function receive(e) {
    if (e.target.id !== id || e.defaultPrevented) return;
    const data = e.clipboardData || e.dataTransfer;
    if (!data || !Array.from(data.types).includes('Files')) return;
    e.preventDefault();
    if (e.type === 'dragover') return;
    const file = data.files[0];
    if (data.files.length !== 1 || !file || !/^image\/(jpeg|png|gif|webp|avif|heic|heif)$/i.test(file.type)) {
      warn('請一次貼上或拖入一張照片');
      return;
    }
    preview(file);
  }
  for (const type of ['paste', 'dragover', 'drop']) document.addEventListener(type, receive);
};
