// Both cases exercise the same SQLite rooms. No generated messages or paid requests.
export async function makeRooms(page){
  await page.evaluate(async()=>{
    const db=YWVecMemApp.db;
    db.setSetting('yw:initMode','none');
    localStorage.setItem('warmth.vn.v1',JSON.stringify({voice:false,wide:false,hint:true,speed:'now',l2d:false}));
    for (const id of ['islet','bamboo']) angelAdd(id,{age:24,proactiveOff:true});
    db.tx(()=>{
      for(const group of [false,true])for(const n of [1,2]){
        const kind=group?'group':'direct',id=kind+n,now=Date.now()-n*1000;
        const members=group?['islet','bamboo']:[n===1?'islet':'bamboo'];
        db.run('INSERT INTO conversations(id,type,title,members,settings,last_message_at,last_read_at,created_at) VALUES(?,?,?,?,?,?,?,?)',
          id,kind,group?'本機讀書會 '+n:'',JSON.stringify(members),JSON.stringify({speakMode:'mention',...(n===2?{theme:'sage'}:{})}),now,now,now);
      }
    });
    await __yuwenLocal.flush();
  });
  const open=async group=>{
    const name=group?'Group':'Main',url=group?'Group.html':'Main.dc.html';
    await page.evaluate(url=>WarmthOS.nav(url,{}),url);
    const win=page.locator('.wos-win.top.ready[data-page="'+name+'"] iframe');
    const frame=await (await win.elementHandle({timeout:30000})).contentFrame();
    await frame.waitForFunction(group=>(group?!!window.WarmthVN && window.GR?.S.groups?.some(g=>g.id==='group1'):WOS.instance()?.__live?.keyOfConv?.direct1),group);
    return frame;
  };
  async function move(frame,group,n,waitForTools=true){
    const id=(group?'group':'direct')+n;
    if(group){
      await frame.evaluate(id=>GR.openGroup(id,'find'),id);
      await frame.waitForFunction(id=>GR.S.conv?.id===id && document.querySelector('#gdraft'),id);
    }else{
      await frame.evaluate(id=>WOS.instance().__openConv(id),id);
      await frame.waitForFunction(id=>{
        const i=WOS.instance();
        return i.__viewingConv()===id&&i.__threadLoaded(i.state.who)&&document.querySelector('#draft');
      },id);
      if (waitForTools) await frame.waitForFunction(()=>!!window.WarmthVN && !!WOS.instance()?.__vn);
    }
  }
  return {open,move};
}

export async function holdAsset(page,asset,wait=16000) {
  let hit,release;
  const found=new Promise(r=>{hit=r;});
  const ready=new Promise(r=>{release=r;});
  await page.route('**/os/'+asset+'*',async route=>{
    hit();
    await ready;
    await route.continue().catch(()=>{});
  },{times:1});
  let timer;
  const arrived=Promise.race([found,new Promise((_,reject)=>{
    timer=setTimeout(()=>reject(new Error('No request for '+asset)),wait);
  })]).finally(()=>clearTimeout(timer));
  arrived.catch(()=>{});
  return {release(){hit();release();},found:arrived};
}
