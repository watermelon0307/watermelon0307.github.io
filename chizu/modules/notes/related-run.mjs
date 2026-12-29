// 背景運算不可用時沿用能分段暫停的本機方法。
function inWorker(data, signal) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./related-worker.mjs', import.meta.url), { type: 'module', name: 'chizu-notes' });
    const finish = (fn, value) => {
      worker.terminate();
      signal.removeEventListener('abort', cancel);
      fn(value);
    };
    const cancel = () => finish(reject, signal.reason);
    signal.addEventListener('abort', cancel, { once: true });
    worker.onmessage = e => finish(resolve, e.data);
    worker.onmessageerror = () => finish(reject, Error('無法讀取結果'));
    worker.onerror = e => { e.preventDefault(); finish(reject, Error('無法在背景比對')); };
    try { worker.postMessage(data); } catch (err) { finish(reject, err); }
  });
}

export async function compare({ nodes, edges }, signal) {
  const options = { limit: 18 };
  signal.throwIfAborted?.();
  if (typeof Worker === 'function') {
    try { return await inWorker({ nodes, edges, options }, signal); }
    catch (err) { if (signal.aborted) throw err; }
  }
  const { findGaps } = await import('../../graph/gaps.mjs');
  return findGaps(nodes, edges, { ...options, signal });
}
