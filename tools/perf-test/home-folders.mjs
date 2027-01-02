// Extra fixture for paged folders. Reuse the real CDP/mouse launcher
// inputs in home-drag.e2e.mjs. Exercise persistence by reopening the PWA.
export async function verifyFolders(ctx) {
  const {assert,open,home,snapshot,wait,input,move,point,hold,stored,stop,box,tick,errors}=ctx;
  const fid='fd200';
  const apps=await home().evaluate(fid=>{
    const i=WOS.instance(), {L,F,lib}=i.state;
    const list=Array.from({length:12},(_,n)=>({id:'shelf'+n,home:true,name:'工作項目 '+(n+1)}));
    const ids=list.map(m=>'my_'+m.id);
    localStorage.setItem('warmth.myapps',JSON.stringify({list}));
    const pages=L.pages.map(p=>[...p]);pages[0].unshift(fid);
    i.saveLay({...L,pages},{...F,[fid]:{n:'收納',apps:ids}},lib,200);
    return ids;
  },fid);
  await open();
  const deck=async()=>{
    await home().locator('[data-app="'+fid+'"] .app').click();
    await wait(()=>!!WOS.instance().state.fo && !!WOS.instance().pressFolder);
    await settled();
    await wait(()=>getComputedStyle(document.getElementById('hmroot')).opacity==='0');
    assert.equal(await home().locator('.ywhc.on:visible').count(),0,'no onboarding hint on the folder');
  };
  const within=()=>home().locator('#hmfolder');
  const click=async name=>within().getByRole('button',{name,exact:true}).click();
  const settled=async()=>home().evaluate(async()=>{
    const node=document.getElementById('fdwell');
    getComputedStyle(node).transform;
    await Promise.allSettled(node.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished));
  });
  const slot=async id=>{
    const b=await box('[data-fd-id="'+id+'"] .tile');
    return {x:b.x+b.width/2,y:b.y+b.height/2};
  };
  const rows=()=>home().locator('[data-fd-id]').evaluateAll(nodes=>nodes.map(n=>n.dataset.fdId));
  const folderHold=async p=>{
    await input('Start',p);
    await wait(()=>WOS.instance().g?.mode==='arrange');
  };
  const all=s=>s.L.pages.flat().concat(s.L.dock).flatMap(k=>s.F[k]?.apps||[k]).sort();
  const initial=all(await snapshot());
  // Setting up the folder opens Home once. On a slow runner that visit
  // legitimately uses the one-time hint before the test reloads the app.
  // Request the same explicit replay as the guide on this second visit.
  await wait(()=>typeof window.YWHomeChat?.reset==='function');
  await home().evaluate(()=>YWHomeChat.reset());
  await wait(()=>window.YWHomeChat.shown());
  assert.deepEqual((await snapshot()).F[fid].apps,apps);
  await deck();
  // In wide mode the fitted desktop leaves clickable wallpaper outside the dialog.
  const bounds=await box('#hmfolder');
  if (bounds.x>10) {
    for (const x of [bounds.x/2,bounds.x+bounds.width+bounds.x/2]) {
      const edge={x,y:bounds.y+bounds.height*.4};
      await input('Start',edge);await input('End',edge);
      await wait(()=>!WOS.instance().state.fo && getComputedStyle(document.getElementById('hmroot')).opacity==='1');
      await deck();
    }
  }
  assert.deepEqual(await rows(),apps.slice(0,9));
  await click('資料夾下一頁');assert.deepEqual(await rows(),apps.slice(9));
  assert.equal(await within().getByRole('button',{name:'資料夾下一頁'}).isDisabled(),true);
  await click('資料夾上一頁');assert.deepEqual(await rows(),apps.slice(0,9));
  // Keep focus on a real icon when the next row is shorter.
  const focused=()=>home().evaluate(()=>document.activeElement?.closest('[data-fd-id]')?.dataset.fdId);
  await within().locator('[data-fd-id] .app').last().press('PageDown');
  await wait(()=>WOS.instance().state.foP===1);
  assert.equal(await focused(),apps.at(-1));
  await within().locator('[data-fd-id] .app').last().press('PageUp');
  await wait(()=>WOS.instance().state.foP===0);
  assert.equal(await focused(),apps[2]);
  const r=await box('#fdwell');
  const p=(x,y)=>({x:r.x+r.width*x,y:r.y+r.height*y});
  await input('Start',p(.71,.44));await move(p(.71,.44),p(.15,.44),6);await input('End',p(.15,.44));
  await wait(()=>WOS.instance().state.foP===1);
  await tick();
  await click('資料夾上一頁');
  await within().getByRole('button',{name:'關閉資料夾'}).click({position:{x:22,y:130}});
  const folderIcon=()=>home().locator('[data-app="'+fid+'"] .app');
  await folderIcon().press('Shift+F10');
  await home().getByRole('menu').getByText('更換外觀',{exact:true}).click();
  await click('霧綠');
  const slider=within().getByRole('slider');
  await slider.fill('67');
  await within().locator('#fdname').fill('今天要讀');
  await within().getByRole('button',{name:'關閉資料夾'}).click({position:{x:22,y:130}});
  await open();
  assert.deepEqual((await snapshot()).F[fid].look,{tone:'sage',opacity:67});
  assert.equal((await snapshot()).F[fid].n,'今天要讀');
  await deck();
  await home().locator('[data-fd-id="'+apps[8]+'"] .app').press('Alt+ArrowRight');
  await wait(()=>WOS.instance().state.foP===1);
  const afterKey=apps.slice();
  [afterKey[8],afterKey[9]]=[afterKey[9],afterKey[8]];
  assert.deepEqual((await snapshot()).F[fid].apps,afterKey);
  await click('資料夾上一頁');
  const a=await slot(apps[0]),b=await slot(apps[3]);
  await folderHold(a);await move(a,b);await input('End',b);await stop();
  const ordered=afterKey.slice();ordered.splice(3,0,ordered.shift());
  assert.deepEqual((await snapshot()).F[fid].apps,ordered);
  const original=await stored();
  const scene=await box('#hmroot');
  const end={x:scene.x+scene.width*.56,y:scene.y+scene.height*.79};
  const from=await slot(ordered[0]);
  await folderHold(from);await move(from,end);await wait(()=>WOS.instance().g?.mode==='drag');
  await input('Cancel',end);
  await stop();await settled();
  assert.equal(await stored(),original);
  assert.deepEqual((await snapshot()).F[fid].apps,ordered);
  assert.equal((await snapshot()).fo,fid);
  assert.equal(await within().locator('.fd-ghost').count(),0);
  const start=await slot(ordered[0]);
  await folderHold(start);await move(start,end);await wait(()=>WOS.instance().g?.mode==='drag');
  await input('End',end);await stop();
  await open();
  const moved=await snapshot();
  assert.deepEqual(moved.F[fid].apps,ordered.slice(1));
  assert.ok(moved.L.pages.flat().includes(ordered[0]));
  assert.equal(await home().locator('#hmroot').evaluate(el=>getComputedStyle(el).opacity),'1');
  assert.deepEqual(initial,all(moved));
  const anchor=await point(fid);
  await hold(anchor,true);await input('End',anchor);
  await home().locator('dialog.warmth-context[open]').getByText('更換外觀',{exact:true}).click();
  await wait(()=>WOS.instance().state.foStyle&&WOS.instance().state.fo);
  assert.equal(await within().getByRole('slider').inputValue(),'67');
  await within().getByRole('button',{name:'關閉資料夾'}).click({position:{x:22,y:130}});
  await folderIcon().press('Shift+F10');
  await home().getByRole('menu').getByText('解散資料夾',{exact:true}).click();
  await home().getByRole('alertdialog').locator('[data-confirm=ok]').click();
  await open();
  assert.equal((await snapshot()).F[fid],undefined);
  assert.deepEqual(initial,all(await snapshot()));
  assert.deepEqual(errors,[]);
  console.log('✓ Paged folder · touch, pointer, keyboard, appearance, recovery, reload and explicit dissolve');
}
