// Expose the migration functions exclusively to this local browser fixture.
export async function loadRosterPage({page,base},source){
  const body=source+"\n;window.__catalogProbe={run:NtA, seed:ywSeedRoleLinks, create:()=>new dCA(':memory:')};\n";
  await page.route(/\/index\.app\.js(?:\?.*)?$/,route=>route.fulfill({contentType:"text/javascript",body}));
  await page.addInitScript(()=>{
    if(window!==top||location.protocol!=="http:")return;
    Object.defineProperty(window,"YOWEN_AUTH_CONFIG",{get:()=>({}),set(){}});
    sessionStorage.setItem("warmth.intro.session","1");
    for(const key of ["warmth.intro.v3","warmth.intro.seen","warmth.beta.welcome.v1","warmth.guide.offer.v1"])
      localStorage.setItem(key,"1");
    localStorage.setItem("warmth.create.auto","off");
    localStorage.setItem("yowen_session",JSON.stringify({id:"u_migration",login:"fixture",nick:"測試"}));
  });
  await page.goto(base+"/index.html?from=intro",{waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.__catalogProbe && window.YWVecMemApp?.db);
}
