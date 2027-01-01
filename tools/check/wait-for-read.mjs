// waitForFunction polls the synchronous return value. A pending Promise
// is truthy even if a CacheStorage or IndexedDB lookup resolves to false.
// Poll serially, keeping one read in flight and enforcing a total deadline.
export async function waitForRead(page, read, arg, {timeout=12000, polling=50, label='browser storage'}={}) {
  let timer;
  const end=performance.now()+timeout;
  const deadline=new Promise((_,reject)=>{
    timer=setTimeout(()=>reject(new Error('Timed out waiting for '+label+' ('+timeout+' ms)')),timeout);
  });
  try {
    for(;;) {
      const value=await Promise.race([page.evaluate(read,arg),deadline]);
      if(value)return value;
      const pause=Math.max(1,Math.min(polling,end-performance.now()));
      await Promise.race([page.waitForTimeout(pause),deadline]);
    }
  } finally {
    clearTimeout(timer);
  }
}
