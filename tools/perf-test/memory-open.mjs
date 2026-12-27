// Use the real OS window and its room switcher. No chat request or model
// is sent. Instrument only the local prepare callback and read counters.
export async function checkVisibleRoom(page,size) {
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000});
  await page.evaluate(()=>{
    const {prepare}=YWVecMem;
    pageStats.calls=[];
    YWVecMem.prepare=async function(room,signal) {
      const t=performance.now();
      const row={room,start:pageStats.reads.length};
      pageStats.calls.push(row);
      signal.addEventListener('abort',()=>row.stopped=true,{once:true});
      const ok=await prepare.apply(this,arguments);
      Object.assign(row,{ok,ms:Math.round(performance.now()-t),end:pageStats.reads.length});
      return ok;
    };
    WarmthFluid.save(WarmthFluid.preset('fast'));
    WarmthOS.nav('Main.dc.html');
  });
  await page.locator('.wos-win.top.ready iframe[src*="Main.dc.html"]').waitFor({timeout:30000});
  const frame=page.frames().find(f=>f.url().includes('/Main.dc.html'));
  await frame.waitForFunction(()=>!!window.WOS?.instance()?.__live?.keyOfConv?.pa,null,{timeout:20000});
  const select=async id=>{
    await frame.evaluate(id=>{WOS.instance().__openConv(id);},id);
    await frame.waitForFunction(id=>WOS.instance().__viewingConv?.()===id,id);
  };
  const wait=async id=>{
    await page.waitForFunction(id=>pageStats.calls.at(-1)?.room===id && pageStats.calls.at(-1)?.ok!=null,id,{timeout:45000});
  };
  // Long to short and back. Only the current long room should read vectors.
  await select('pb');
  await wait('pb');
  await select('pa');
  await wait('pa');
  const claim=await page.evaluate(async()=>{
    const V=YWVecMem,{owner,reads}=pageStats;
    const begin=performance.now();
    const note=await V.note(V._app(),{id:owner},{type:'direct',id:'pa'},[
      {id:'today',sender:'user',kind:'text',content:'還記得植物園的黃花風鈴木嗎？',createdAt:Date.now()}
    ]);
    return {found:note.includes('黃花風鈴木'),delay:Math.round(performance.now()-begin),fetches:reads.length};
  });
  await select('pb');
  const calls=await page.evaluate(()=>pageStats.calls);
  console.log('Visible room preparation',calls,claim);
  const [short,long]=calls;
  if (!claim.found || short?.room!=='pb' || short.ok || short.end || !short.stopped || !long?.ok ||
      long.room!=='pa' || !long.stopped || long.end!==Math.floor((size+4)/192)+1 || claim.fetches!==long.end)
    throw Error('Chat recall must reuse one authorized local preview');
}
