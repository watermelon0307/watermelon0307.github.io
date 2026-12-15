// Shared by the shell and same-origin windows. Never put user input, URLs,
// prompts or database keys in the diagnostics returned by snapshot().
(() => {
  'use strict';
  if (window.WarmthTasks) return;
  const jobs = new Set(), running = new Set();
  let holds = 0, next = 0, queued = false, stopped = false;
  let completed = 0, merged = 0, cancelled = 0, failed = 0, retried = 0;
  const clock = () => performance.now();
  const error = (name,message) => Object.assign(new Error(message), {name});
  const aborted = () => error('AbortError','工作已取消');
  function metrics(phase,ms,job) {
    window.WarmthFluid?.note(phase,ms);
    if (ms>=50) window.WarmthFluid?.taskTime?.(phase,job.tag,job.priority,ms);
  }
  // A UI event or a live model stream is never made to wait behind this queue.
  // During those operations postpone optional work, with aging for long waits.
  function foreground() {
    holds++;
    let released = false;
    return () => { if (!released) { released = true; --holds; pump(); } };
  }
  function eligible(job, now) {
    if (job.retryAt > now || (job.priority >= 3 && document.hidden)) return false;
    if (job.priority < 3) return true;
    if (holds && now - job.at < 15000) return false;
    const cap = holds || window.WarmthFluid?.policy.light ? 1 : 2;
    let active = 0;
    for (const other of running) if (other.priority >= 3) ++active;
    return active < cap;
  }
  function rank(job,now) {
    return Math.max(0,job.priority - Math.floor((now-job.at)/10000));
  }
  function pump() {
    if (queued || stopped) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      clearTimeout(next);
      if (stopped) return;
      const now = clock();
      let wake = Infinity;
      while (running.size < 4) {
        let pick;
        for (const job of jobs) {
          if (running.has(job)) continue;
          if (job.retryAt > now) { wake = Math.min(wake,job.retryAt); continue; }
          if (!eligible(job,now)) {
            if (holds && !document.hidden && job.at+15000 > now) wake = Math.min(wake,job.at+15000);
            continue;
          }
          if (!pick || rank(job,now) < rank(pick,now)) pick = job;
        }
        if (!pick) break;
        start(pick);
      }
      // No polling while hidden, while blocked on concurrency, or when idle.
      if (wake < Infinity) next = setTimeout(pump,Math.max(1,Math.ceil(wake-clock())));
    });
  }
  function finish(job,ok,value) {
    if (!jobs.delete(job)) return;
    if (running.delete(job)) metrics('job',clock()-job.start,job);
    clearTimeout(job.timer);
    job.signal?.removeEventListener('abort',job.cancel);
    if (ok) { ++completed; job.resolve(value); }
    else {
      if (value?.name === 'AbortError') ++cancelled; else ++failed;
      job.reject(value);
    }
    pump();
  }
  function start(job) {
    running.add(job);
    job.start = clock();
    metrics('queue',job.start-job.waitFrom,job);
    Promise.resolve().then(() => {
      if (job.ctrl.signal.aborted) throw aborted();
      return job.work(job.ctrl.signal);
    }).then(result => finish(job,true,result), cause => {
      if (!jobs.has(job)) return;
      // Only explicitly opted-in reads, never purchases, posting or model calls.
      if (job.readOnly && job.remaining && [429,502,503,504].includes(cause?.status)) {
        running.delete(job);
        --job.remaining; ++retried;
        job.waitFrom = clock();
        job.retryAt = job.waitFrom + 250 * (2 ** job.attempt++) * (.8+Math.random()*.4);
        pump();
      } else finish(job,false,cause);
    });
  }
  function run(work, options={}) {
    if (typeof work !== 'function') return Promise.reject(new TypeError('需要工作函式'));
    const {owner,key,signal} = options;
    if (stopped || signal?.aborted) return Promise.reject(aborted());
    if (owner != null && key != null) for (const job of jobs) {
      if (job.key === key && job.owner === owner && job.signal === signal) { ++merged; return job.promise; }
    }
    const priority = Number.isInteger(options.priority) ? Math.max(0,Math.min(5,options.priority)) : 3;
    if (jobs.size >= 96) {
      const other = [...jobs].reverse().find(j => !running.has(j) && j.priority > priority && j.disposable);
      if (!other) return Promise.reject(error('QuotaExceededError','背景工作已滿，請稍後再試'));
      other.cancel();
    }
    const ctrl = new AbortController(), at = clock();
    const job = {work, owner, key, signal, ctrl, priority, tag:options.tag, at, waitFrom:at,
      disposable:options.disposable === true, readOnly:options.readOnly === true,
      remaining:Math.max(0,Math.min(2,options.retries|0)), attempt:0, retryAt:0};
    job.promise = new Promise((resolve,reject) => { job.resolve=resolve; job.reject=reject; });
    job.cancel = () => { ctrl.abort(); finish(job,false,aborted()); };
    jobs.add(job);
    signal?.addEventListener('abort',job.cancel,{once:true});
    const timeout = Math.min(300000,Math.max(1,Number(options.timeout)||60000));
    job.timer = setTimeout(() => {
      ctrl.abort();
      finish(job,false,error('TimeoutError','背景工作逾時'));
    },timeout);
    pump();
    return job.promise;
  }
  function cancelOwner(owner) {
    if (owner == null) return;
    for (const job of jobs) if (job.owner === owner) job.cancel();
  }
  function snapshot() {
    const waiting=[0,0,0,0,0,0];
    for (const job of jobs) if (!running.has(job)) ++waiting[job.priority];
    return {waiting, pending:jobs.size-running.size, active:running.size, foreground:holds,
      completed,merged,cancelled,failed,retried};
  }
  window.WarmthTasks = Object.freeze({run,cancelOwner,foreground,snapshot});
  document.addEventListener('visibilitychange',pump);
  window.addEventListener('warmth:fluid',pump);
  window.addEventListener('pagehide',() => {
    stopped = true;
    clearTimeout(next);
    for (const job of jobs) job.cancel();
  });
  window.addEventListener('pageshow',() => { stopped=false; pump(); });
})();
