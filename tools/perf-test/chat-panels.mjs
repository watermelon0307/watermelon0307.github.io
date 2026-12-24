// Visit each initially hidden dialog twice. Calls and transaction cards use
// only component display states. No microphone, contact, transfer or provider.
import assert from 'node:assert/strict';

export async function verifyPanels(frame,baseline) {
  const draft='換頁前的草稿';
  await frame.locator('#draft').fill(draft);
  await frame.waitForFunction(text=>WOS.instance().state.draft===text,draft);
  const run=await frame.evaluate(async()=>{
    const inst=WOS.instance(), root=WOS.root(), who=inst.state.who;
    const card={who,ph:'idle',amt:0,note:'卡片測試',ts:Date.now()};
    const cases=[
      ['side','#sidep',{side:true},{side:false}],
      ['profile','[role=dialog][aria-label$=" 的資料卡"]',{prof:true},{prof:false}],
      ['incoming','.cr-callbk + div',{call:{who,dir:'in',phase:'ring'}},{call:null}],
      ['calling','#mcv',{call:{who,dir:'in',phase:'live'}},{call:null}],
      ['look','[role=dialog][aria-label="快速美化"]',{lkOn:true},{lkOn:false}],
      ['red','[role=dialog][aria-label="紅包"]',{rpv:card},{rpv:null}],
      ['transfer','[role=dialog][aria-label="轉帳"]',{tfv:card},{tfv:null}],
      ['payment','[role=dialog][aria-label^="發紅包給 "]',
        {pay:{kind:'rp',amt:'',note:'',ph:'form',skin:'red'}},{pay:null}]
    ];
    const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    async function until(label,predicate){
      const start=performance.now();
      do {
        await frame();
        if (predicate()) return;
      } while (performance.now()-start<5000);
      throw new Error('Dialog did not become '+label);
    }
    function hittable(panel) {
      if (getComputedStyle(panel).visibility!=='visible'||Number(getComputedStyle(panel).opacity)<.5) return false;
      return [...panel.querySelectorAll('button:not(:disabled)')].some(el=>{
        const r=el.getBoundingClientRect();
        return r.width>0 && r.height>0 && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      });
    }
    const count=()=>root.querySelectorAll('*').length;
    const startNodes=count(),rows=[];
    for (const [name,selector,on,off] of cases) {
      const panel=root.querySelector(selector);
      if (!panel) throw new Error('Missing '+name+' shell');
      const children=panel.querySelectorAll('*').length;
      const open=async()=>{
        const begin=performance.now();
        inst.setState(on);
        await until('interactive '+name,()=>hittable(panel));
        return Math.round(performance.now()-begin);
      };
      const close=async()=>{
        inst.setState(off);
        await until('hidden '+name,()=>getComputedStyle(panel).visibility==='hidden');
      };
      const first=await open();
      const firstChild=panel.firstElementChild;
      const content=panel.querySelectorAll('*').length;
      const scroll=panel.querySelector('.ns');
      if (scroll && scroll.scrollHeight>scroll.clientHeight) scroll.scrollTop=24;
      const offset=scroll?.scrollTop||0;
      await close();
      const second=await open();
      const top=scroll?.scrollTop||0;
      const preserved=panel.firstElementChild===firstChild && top===offset;
      await close();
      rows.push({name,children,content,first,second,preserved,offset,
        ...(preserved?{}:{same:panel.firstElementChild===firstChild,top,height:scroll?.scrollHeight})});   // 沒保留時寫出是重畫了還是捲動位置變了
    }
    // 造型圖庫在進場動畫的不同時間點才畫出來，捲動位置都要留著（慢的裝置第一次打開就是這樣）
    const late=[];
    if (typeof inst.shapeMount==='function') {
      const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)), look=root.querySelector('[role=dialog][aria-label="快速美化"]');
      inst.setState({lkOn:true});
      await until('interactive look',()=>hittable(look));
      for (const ms of [0,20,40,70,110]) {
        inst.setState({lkTab:'th'});
        await until('other tab',()=>!look.querySelector('#lk-shapes'));
        inst.shapeMount=()=>{};
        inst.setState({lkTab:'bub'});
        await until('gallery slot',()=>look.querySelector('#lk-shapes'));
        const box=look.querySelector('.ns'), before=box.scrollHeight;
        box.scrollTop=24;
        await wait(ms);
        delete inst.shapeMount;
        inst.shapeMount();
        await wait(420);
        late.push({ms,grew:box.scrollHeight>before,top:box.scrollTop});
      }
      inst.setState({lkOn:false});
      await until('hidden look',()=>getComputedStyle(look).visibility==='hidden');
    }
    // Switch both avatars in the already rendered rows. Verify that the
    // SVG really paints and that resetting a decoration removes its paths.
    const paths=side=>[...root.querySelectorAll('#msglist .cr-'+side+' .cr-av > svg > path:first-child')];
    const painted=(side,d)=>paths(side).some(path=>path.getAttribute('d')===d &&
      path.namespaceURI==='http://www.w3.org/2000/svg' && path.getBoundingClientRect().height>0);
    const empty=()=>!paths('mine').length && !paths('their').length;
    const clean=empty();
    const saved=inst.state.look;
    const [a,b]=inst.DECO;
    const set=(x,y)=>inst.setState({look:{...saved,meShow:true,
      deco:{[who]:{d:x.k,f:'none'},me:{d:y.k,f:'none'}}}});
    set(a,b);
    await until('decorated',()=>painted('their',a.L[0][0]) && painted('mine',b.L[0][0]));
    set(b,a);
    await until('switched',()=>painted('their',b.L[0][0]) && painted('mine',a.L[0][0]));
    inst.setState({look:saved});
    await until('restored',()=>inst.state.look.deco.me.d==='none' &&
      (clean ? empty() : !painted('mine',a.L[0][0]) && !painted('their',b.L[0][0])));
    return {startNodes,endNodes:count(),rows,late,clean,draft:document.querySelector('#draft').value,room:inst.__viewingConv()};
  });
  if (!baseline) assert.ok(run.clean,'no decoration paths before selection');
  assert.equal(run.room,'room_1');
  assert.equal(run.draft,draft);
  delete run.draft;
  assert.equal(run.rows.length,8);
  for (const row of run.rows) {
    if (!baseline) assert.equal(row.children,0,row.name);
    assert.ok(row.content>0 && row.preserved,JSON.stringify(row));
  }
  if (!baseline) assert.ok(run.late.length===5 && run.late.every(x=>x.grew && x.top===24),'late gallery keeps the reading position '+JSON.stringify(run.late));
  assert.ok(run.rows.some(row=>row.offset>0),'must exercise an actual scroll container');
  console.log('Panels first/reopen (ms)',JSON.stringify(run));
  return run;
}
