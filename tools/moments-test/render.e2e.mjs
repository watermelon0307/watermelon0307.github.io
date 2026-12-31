// Compare the real timeline renderer with its own group/expiry filters,
// then operate the mounted, scrollable document. Only disposable local data.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const baseline=process.env.MOMENTS_BASELINE==='1';
const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true});
try {
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(40000);
  await page.addInitScript(()=>{
    if(top!==window || location.protocol!=='http:')return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const key of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(key,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.frames.equip',JSON.stringify({chars:{unrelated:{}}}));
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_feed',login:'fixture',nick:'測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000});
  const role=await page.evaluate(async()=>{
    YWVecMemApp.db.setSetting('angel:sim',false);
    YWVecMemApp.db.setSetting('yw:initMode','none');
    const res=await fetch('/api/characters',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({name:'森青',data:{age:24,occupation:'編輯'}})});
    if(!res.ok)throw Error('creation failed');
    const id=(await res.json()).character.id;
    YWVecMemApp.db.run("INSERT INTO posts(id,author_type,author_id,content,created_at) VALUES('start-feed','character',?,'校刊到囉',?)",id,Date.now());
    return id;
  });
  assert.ok(await page.evaluate(()=>WarmthOS.nav('Moments.dc.html')));

  await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready[data-page=Moments] iframe'));
  const child=page.frames().find(f=>f.url().includes('/Moments.dc.html'));
  await child.waitForFunction(()=>window.WOS?.instance()?.state.data.posts.some(p=>p.srv==='start-feed'));
  await child.evaluate(()=>{
    const i=WOS.instance(), now=Date.now(), seed=i.state.data.posts.find(p=>p.srv==='start-feed');
    const roles=[seed.by,...Array.from({length:149},(_,j)=>'friend'+j)];
    const posts=Array.from({length:2000},(_,j)=>({
      ...seed,id:1000+j,srv:'local-'+j,at:now-300*j-6000,by:j%7?roles[j%roles.length]:'me',
      pinned:j===73||j===97,folded:j%17===0,text:'校刊編輯記錄 '+j,
      t:j%13===0?'story':j%3?'img':'text',imgs:j%3?[{k:'rain'}]:[],exp:now+(j%2?600000:-2000),
      likes:j%7?[roles[1]]:[],comments:[],seen:[]
    }));
    const muted=Object.fromEntries(roles.slice(40,57).map(k=>[k,true]));
    const groups=Array.from({length:18},(_,j)=>({...i.defGroups()[0],id:'group'+j,n:'讀書會'+j,
      mem:roles.slice(j*7,j*7+16),mute:j%11===1,hide:j===17}));
    const data={...i.state.data,posts,groups,muted,gseen:{all:now-327000,group3:now-165000},
      cfg:{...i.state.data.cfg,bg:false,rm:false,low:false,plx:true,fx:false}};
    const who={...i.WHO};
    for(const k of roles.slice(1))who[k]={...who[roles[0]],who:'編輯'+k};
    // A detached state lets us measure pure model generation separately
    // from commits, animation ticks and writes to the local timeline.
    const obj=Object.create(i);
    Object.assign(obj,{NPCS:roles,WHO:who,state:{...i.state,data,now,grp:'all',gopen:{all:true,group3:true,fold:true}}});
    window.sample=obj;
  });
  const proof=await child.evaluate(({baseline})=>{
    const i=sample,s=i.state,d=s.data, story=WarmthMomentsStories, original=story.isCurrent;
    function check(cond,desc){if(!cond)throw Error(desc)}
    function equal(a,b,desc){check(JSON.stringify(a)===JSON.stringify(b),desc)}
    const rows=a=>a.map(p=>p.id);
    const expected=i.gPosts('all').sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.at-a.at);
    const counts={}, callbacks=['panelVals','composeVals','sheetVals','imgBg','activeStories','pvm'];
    for(const k of callbacks){
      const fn=i[k];counts[k]=0;
      i[k]=function(...args){counts[k]++;return fn.apply(this,args)};
    }
    counts.visibility=0;
    story.isCurrent=function(...args){counts.visibility++;return original(...args)};
    const out=i.renderVals();
    const summary={...counts};
    story.isCurrent=original;
    for(const k of callbacks)delete i[k];
    equal(rows(out.posts),rows(expected.slice(0,s.lim||30)),'timeline order');
    equal(out.stories.map(a=>a.n),i.NPCS.map(k=>i.activeStories(k).length).filter(Boolean),'current stories');
    const badges=out.gchips.map(c=>c.nw);
    const actual=out.gchips.map(c=>i.grp(c.id)?.mute?0:i.gNew(c.id));
    equal(badges,actual,'unread badges including muted members');
    if(!baseline){
      check(!out.glist.length && !out.tiles.length,'background modes');
      check(summary.visibility<=d.posts.length+out.posts.length,'one expiry scan');
      for(const key of ['composeVals','sheetVals','panelVals','activeStories'])check(!summary[key],key+' ran while hidden');
      check(summary.imgBg<100 && summary.pvm===out.posts.length,'offscreen media rendering');
    }
    s.mode='group';
    for(const g of i.renderVals().glist){
      const ordered=i.gPosts(g.id).sort((a,b)=>b.at-a.at);
      equal(rows(g.posts),s.gopen[g.id]?rows(ordered.slice(0,3)):[],'group '+g.id);
    }
    s.mode='album';
    const album=i.renderVals(), tiles=album.tiles;
    if(!baseline)check(tiles.length>0 && tiles.length<=48,'media window '+tiles.length);
    equal(baseline?tiles.length:album.totalTiles,expected.filter(p=>p.t==='img').length,'album count');
    s.mode='imm';
    equal(rows(i.renderVals().slides),rows(expected.slice(0,24)),'immersive');
    s.mode='time';
    for(const id of ['fold','group3','group17','missing']){
      s.grp=id;
      const ordered=i.gPosts(id).sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.at-a.at);
      equal(rows(i.renderVals().posts),rows(ordered.slice(0,s.lim||30)),'active group '+id);
    }
    s.grp='all';
    s.filter=i.NPCS[47];
    equal(rows(i.renderVals().posts),rows(d.posts.filter(p=>p.by===s.filter&&!p.folded&&original(p,Date.now()))
      .sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.at-a.at)),'friend filter');
    s.filter='all';
    const times=[];
    for(let j=0;j<14;j++){
      const t=performance.now();
      check(i.renderVals().posts.length===out.posts.length,'repeat');
      if(j>=2)times.push(Math.round((performance.now()-t)*10)/10);
    }
    return {counts:summary,badges,stories:out.stories.length,tiles:tiles.length,times};
  },{baseline});
  console.log('MOMENTS_RENDER',JSON.stringify(proof));
  if(!baseline){
    await child.evaluate(()=>{
      const i=WOS.instance(), s=sample.state, before=i.state.data;
      const posts=s.data.posts.slice(0,50).map(p=>({...p,by:i.NPCS[0]}));
      i.setState({data:{...before,posts,cfg:s.data.cfg}});
    });
    await child.waitForFunction(()=>document.querySelectorAll('#mfeed article[data-moment]').length>=20);
    const scroll=await child.evaluate(async()=>{
      const i=WOS.instance(), feed=document.getElementById('mfeed');
      const set=y=>{feed.scrollTop=y;feed.dispatchEvent(new Event('scroll'))};
      const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
      const settle=async()=>{await frame();await frame()};
      const results=[];
      for(const y of [43,72,267,59,0]){
        set(y);await settle();
        results.push([i.state.scy,i.state.scrolled]);
      }
      set(321);await settle();
      let commits=0;
      const old=i.setState;
      i.setState=function(...args){commits++;return old.apply(this,args)};
      for(let f=0;f<24;++f){
        for(let j=0;j<4;++j)set(321+f*4+j);
        await frame();
      }
      await settle();
      i.setState=old;
      const far=document.querySelector('#mroot .far.sk-far');
      const cover=feed.querySelector('.pc > .cov > .ci');
      const normalized=value=>{const probe=document.createElement('div');probe.style.transform=value;return probe.style.transform};
      const held={actual:feed.scrollTop,y:i._scrollY,transform:far.style.transform,
        expected:normalized(i.scrollStyles().plxF),cover:cover.style.transform,expectCover:normalized(i.scrollStyles().coverY),commits,results};
      set(42);set(8);await settle();
      return {...held,end:[feed.scrollTop,i.state.scy,i.state.scrolled]};
    });
    console.log('MOMENTS_SCROLL',JSON.stringify(scroll));
    assert.deepEqual(scroll.results,[[43,false],[72,true],[267,true],[59,false],[0,false]]);
    assert.equal(scroll.actual,416);
    assert.equal(scroll.actual,scroll.y);
    assert.equal(scroll.transform,scroll.expected);
    assert.equal(scroll.cover,scroll.expectCover);
    assert.deepEqual(scroll.end,[8,8,false]);
    assert.ok(scroll.commits<3,'frame updates should not rebuild the timeline');
    // Render a large album in the live document and scroll directly to
    // the last entry. The button must open the correct original attachment.
    const endId=await child.evaluate(()=>{
      const i=WOS.instance();
      const posts=sample.state.data.posts.slice(0,1000).map((p,j)=>({
        ...p,by:i.NPCS[0],imgs:[{k:'rain'},{k:'sky'}],t:'img',pinned:false,folded:false,text:'第'+j+'張'
      }));
      i.setState({data:{...i.state.data,posts},mode:'album'});
      return posts.at(-1).id;
    });
    await child.waitForFunction(()=>document.querySelector('.mas-window [data-art="0"]'));
    const range=()=>child.evaluate(()=>{
      const el=document.getElementById('mtiles'), feed=document.getElementById('mfeed');
      const buttons=[...el.querySelectorAll('[data-art]')], rect=feed.getBoundingClientRect();
      const at=buttons.find(b=>{const r=b.getBoundingClientRect();return r.top>rect.top+86 && r.bottom<rect.bottom-95});
      return {n:buttons.length,first:+buttons[0].dataset.art,last:+buttons.at(-1).dataset.art,
        inside:!!at,focus:document.activeElement?.dataset.art,frame:feed.clientHeight,h:el.offsetHeight};
    });
    const first=await range();
    assert.ok(first.n>0 && first.n<=48 && first.first===0 && first.h>100000,JSON.stringify(first));
    await child.locator('[data-art="0"]').press('End');
    await child.waitForFunction(()=>document.activeElement?.dataset.art==='1999');
    const last=await range();
    assert.ok(last.n<=48 && last.inside && last.last===1999 && last.first>1900,JSON.stringify(last));
    await child.locator('[data-art="1999"]').press('Enter');
    await child.waitForFunction(id=>WOS.instance().state.view?.id===id && WOS.instance().state.view.i===1,endId);
    await child.evaluate(()=>WOS.instance().setState({view:null}));
    await child.locator('[data-art="1999"]').press('Home');
    await child.waitForFunction(()=>document.activeElement?.dataset.art==='0');
    await child.evaluate(()=>{
      const feed=document.getElementById('mfeed'),el=document.getElementById('mtiles');
      feed.scrollTop=el.offsetTop+el.offsetHeight/2;
    });
    await child.waitForFunction(()=>!!document.querySelector('[data-art="1000"]'));
    const mid=await range();
    assert.ok(mid.n<=48 && mid.inside && mid.first>900 && mid.last<1100,JSON.stringify(mid));
    assert.ok(await child.evaluate(()=>{
      const i=WOS.instance(),feed=document.getElementById('mfeed');
      return i._tileHost===document.getElementById('mtiles') && feed.scrollHeight>100000;
    }));
    console.log('MOMENTS_ALBUM',JSON.stringify({first,mid,last}));
    await child.evaluate(()=>WOS.instance().setMode('time'));
    await child.waitForFunction(()=>!document.getElementById('mtiles') && !WOS.instance()._tileHost);
    await page.emulateMedia({reducedMotion:'reduce'});
    await child.waitForFunction(()=>document.querySelector('.far.sk-far')?.style.transform==='none');
    for(const [opening,selector] of [
      [{panel:'theme'},'[aria-label="視差背景"]'],
      [{panel:'',page:'me',ptab:'album'},'[role=dialog][aria-label="個人主頁"]'],
      [{page:'',sheet:'gnew'},'.shbk'],
      [{sheet:'',comp:true},'[role=dialog][aria-label="發布動態"]']
    ]){
      await child.evaluate(patch=>WOS.instance().setState(patch),opening);
      await child.waitForFunction(q=>document.querySelector(q),selector);
    }
  }
  assert.deepEqual(errors,[]);
  console.log('PASS Moments visibility, ordering, group badges, expiry and scroll');
}finally{await browser.close();srv.close();}
