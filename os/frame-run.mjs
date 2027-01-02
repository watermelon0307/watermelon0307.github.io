// One deliberate foreground recording. The OS owns the callback so that
// closing Settings does not retain its document. Only the summary escapes.
export function recordFrames(done) {
  const duration=30000;
  const intervals=new Float32Array(16384);
  let first=null,last=null,n=0,request=null,expired=null,closed=false,worst=0;
  const budgets=[60,90,120].map(hz=>({hz,late:0}));
  function close() {
    if (closed) return;
    closed=true;
    if (request!==null) cancelAnimationFrame(request);
    if (expired!==null) clearTimeout(expired);
    request=expired=null;
  }
  function finish(complete=false) {
    if (closed) return;
    close();
    if (!complete || !n) return done({state:'interrupted'});
    const times=intervals.subarray(0,n).sort();
    const p=q=>+times[Math.ceil(n*q)-1].toFixed(1);
    const elapsed=last-first;
    done({state:'done',elapsed:Math.round(elapsed),n,
      fps:+(n*1000/elapsed).toFixed(1),p50:p(.5),p95:p(.95),p99:p(.99),
      max:+worst.toFixed(1),budgets});
  }
  function tick(now) {
    if (closed) return;
    request=null;
    if (document.hidden || !Number.isFinite(now) || n>=intervals.length) return finish();
    if (first===null) first=last=now;
    if (now>last) {
      const gap=now-last;
      intervals[n++]=gap;
      worst=Math.max(worst,gap);
      // Treat half a frame of jitter as on time. These are delayed
      // callbacks at each reference rate, not a physical display reading.
      for (let i=0;i<budgets.length;i++) {
        if (gap*budgets[i].hz>1500+1e-6) budgets[i].late++;
      }
      last=now;
    }
    if (last-first>=duration) return finish(true);
    request=requestAnimationFrame(tick);
  }
  // Covers a visible but suspended WebView and clocks that stop advancing.
  expired=setTimeout(()=>finish(),duration+2000);
  request=requestAnimationFrame(tick);
  return close;
}
