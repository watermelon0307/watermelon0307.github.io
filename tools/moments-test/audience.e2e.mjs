// Exercise delayed local reactions on an actual WOS roster. Run the callbacks
// deterministically across a visibility change without speaking to an AI.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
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
    const friend=await fetch('/api/characters',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({name:'沈硯',data:{age:25,occupation:'編輯'}})});
    if(!friend.ok)throw Error('friend creation failed');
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
  const audit=await child.evaluate(role=>{
    const inst=WOS.instance();
    const mine=inst.NPCS.find(k=>inst.WHO[k].who==='森青');
    if(!mine || !inst.NPCS.includes('yan'))throw Error('roster not mounted');
    const make=(id,patch)=>({...inst.buildPost({...inst.CD0,text:'讀書會',...patch}),at:Date.now(),id});
    const poll=make(901,{t:'poll',pq:'週末？',po:['六','日']});
    const qa=make(902,{t:'qa'});
    const members=make(903,{vis:'some',vpick:{[mine]:true}});
    const group=make(904,{vis:'grp',vgrp:{star:true}});
    // A post queued before anyone was added, even if today's roster is
    // non-empty. Missing selections must never turn into universal access.
    const own={...make(905,{vis:'me'}),hide:[]};
    const legacy={...make(906,{vis:'some'}),hide:[]};
    delete legacy.viewerIds;
    const later=make(907,{vis:'some',vpick:{[mine]:true}});
    const expired={...make(908,{t:'story'}),exp:Date.now()-1,at:Date.now()-86401000};
    const publicPost=make(909,{});
    const past=make(910,{});
    const posts=[poll,qa,members,group,own,legacy,later,expired,publicPost,past];
    inst.setData(d=>({...d,seq:1000,posts:[...posts,...d.posts]}));
    // Capture this one publication's scheduled callbacks only. The subsequent
    // privacy updates use storeMoments and the actual local feed service.
    const collect=p=>{
      const timers=[],schedule=window.setTimeout;
      const original=inst.later;
      try{
        inst.later=(ms,fn)=>timers.push([ms,fn]);
        window.setTimeout=(fn,ms)=>timers.push([ms,fn]);
        inst.reactToMine(p);
      }finally{inst.later=original;window.setTimeout=schedule}
      return ()=>{for(const [,fn] of timers.sort((a,b)=>a[0]-b[0]))fn()};
    };
    const finishPoll=collect(poll),finishQA=collect(qa),finishRead=collect(past);
    const makePrivate=id=>{inst.changeVisibility(id);inst.changeVisibility(id)};
    makePrivate(poll.id);
    makePrivate(qa.id);
    makePrivate(past.id);
    finishPoll();finishQA();finishRead();
    inst.npcVote(poll.id,'yan');
    inst.react(own.id,mine,'',null,true);
    inst.react(legacy.id,'yan','',null,true);
    inst.react(expired.id,mine,'',null,true);
    inst.react(members.id,mine,'',null,true);
    inst.react(members.id,'yan','',null,true);
    inst.react(group.id,'yan','',null,true);
    inst.react(group.id,mine,'',null,true);
    inst.react(publicPost.id,mine,'',null,true);
    // A different character can acquire a former display slot. Keep
    // the local selection bound to the original stable id after JSON reload.
    const saved=JSON.parse(JSON.stringify(inst.post(later.id)));
    const resolver=inst.__momentActorId;
    try{
      inst.__momentActorId=k=>k===mine?'different-person':resolver?.(k);
      inst.react(later.id,mine,'',null,true);
    }finally{inst.__momentActorId=resolver}
    // The public reader already omits expired stories. Inspect the actual
    // stored rows as well to detect any interaction behind that filter.
    const post=id=>inst.state.data.posts.find(p=>p.id===id) || (id===908?expired:null);
    const interactions=id=>{
      const p=post(id);
      return p.seen.length+p.comments.length+p.likes.length+(p.qa?.qs.length||0)+
        (p.poll?.o.reduce((n,v)=>n+v.v.length,0)||0);
    };
    return {
      vis:[901,902,910].map(id=>post(id).vis),
      delayed:[901,902,910].map(interactions),
      revokedNotes:inst.state.data.notes.filter(n=>[901,902,910].includes(n.post)).length,
      excluded:[905,906,907,908].map(interactions),
      permitted:[903,904,909].map(id=>post(id).likes.length===1 && post(id).likes[0]===(id===904?'yan':mine)),
      selection:saved.viewerIds?.length===1 && saved.viewerIds[0]===role,
      pending:[901,902,910].some(id=>!!inst.state.typing[id]),
      validDefaults:inst.defGroups().every(g=>g.mem.every(k=>inst.NPCS.includes(k)))
    };
  },role);
  console.log('Local audience',audit);
  assert.deepEqual(audit,{vis:[2,2,2],delayed:[0,0,0],revokedNotes:0,
    excluded:[0,0,0,0],permitted:[true,true,true],selection:true,pending:false,validDefaults:true});
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close();}
