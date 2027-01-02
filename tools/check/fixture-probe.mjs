// Failure-only diagnostics. A stalled renderer must not turn a failed
// assertion into an indefinitely pending page.evaluate(). Never replace
// the original error or log a rendered document / exception as a fallback.
export async function fixtureProbe(read,timeout=1500) {
  let timer;
  try {
    return await Promise.race([
      new Promise(resolve=>{timer=setTimeout(()=>resolve(null),timeout);}),
      Promise.resolve().then(read)
    ]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
