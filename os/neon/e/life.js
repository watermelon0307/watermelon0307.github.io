// 像素版的世界引擎介面。NNC.life() 是唯一的市民與錢包，場館沿用 NEON_VENUES。
(() => {
  'use strict';
  const W=window.NeonWorld, N=window.NNC, V=window.NEON_VENUES;
  const engine=window.NeonMods.find(m=>m.id==='world');
  const L=N.life, copy=x=>x==null?x:JSON.parse(JSON.stringify(x));
  const rules=NeonMini.kit.R, sites={
    station:'center/station', store:'center/store', cafe:'harbor/cafe', gallery:'harbor/fashion',
    lab:'academy/ai_lab', campus:'academy/classroom', stage:'harbor/arena', books:'alley/books',
    reef:'seawall/aquarium', home:'home'
  };
  const roles={cafe:'咖啡師',gallery:'設計助理',intern:'研發實習生',busker:'駐場音樂人',books:'圖書員',reef:'水族館導覽員',free:'自由接案者'};
  const jobSites={cafe:'cafe',gallery:'gallery',intern:'lab',busker:'stage',books:'books',reef:'reef',free:'home'};
  const skillKey=k=>({paint:'art',design:'style',lang:'read'})[k]||k;
  const world=()=>L().world, now=()=>L().loc==='home'?'home':L().loc.split(':')[1];
  const key=v=>v.did+'/'+v.id;
  const calendar=day=>NEON_STORY.dayLabel(day);
  const money=n=>'N¥ '+Math.round(n).toLocaleString('en-US');
  W.nc=money;
  W.cal=day=>({...NEON_STORY.cal(day),text:calendar(day)});
  function site(id){
    if(id==='home')return {dist:'*',name:'我的公寓',hours:[0,24],near:['我的公寓']};
    const [did,vid]=sites[id].split('/');
    const v=V.list(did).find(t=>t.id===vid);
    return {dist:did,name:v.n,hours:v.open||[0,24],near:[N.districtName(did)+' · '+v.n]};
  }
  function here(id){
    return id==='home'?now()==='home':!!V.current()&&key(V.current())===sites[id];
  }
  function leave(){
    NeonUI.closeAll();N.closePhone();
    if(V.active())V.close();
  }
  function visit(id){
    if(sites[id]&&here(id)){NeonUI.closeAll();N.closePhone();return;}
    const [did,vid]=(sites[id]||id).split('/');
    leave();
    if(now()!==did)N.transitTo(did,vid&&V.list(did).find(v=>v.id===vid));
    else if(vid)V.open(did,vid);
    else document.querySelector('#cvDistrict .nv-street')?.city?.resume();
  }
  function phone(id){leave();N.phone(id);}
  const citizens={
    known:()=>V.metNames(), name:id=>id,

    where:(id,s)=>{
      const pos=V.npcWhere(id,s?s.min/60:undefined);
      if(!pos)return null;
      const spot=V.list(pos.did).find(v=>v.id===pos.vid)?.n;
      if(!spot)return null;
      const doing={work:'在'+spot+'忙碌中',lunch:'在'+spot+'吃午餐',hang:'下班後到'+spot+'逛逛'}[pos.kind];
      return {dist:pos.did,vid:pos.vid,ri:pos.ri,spot,text:N.districtName(pos.did)+' · '+spot,doing};
    }
  };
  // 包含既有住宅、交通、店鋪與劇情的收支。以同一份餘額計差，重新整理不重複入帳。
  function audit(){
    const l=L(),b=world();
    if(!b.budget||b.budget.day!==l.day)b.budget={day:l.day,coin:l.money,cin:0,cout:0};
    const t=b.budget,diff=l.money-t.coin;
    if(diff>0)t.cin+=diff;else t.cout-=diff;
    t.coin=l.money;
    return t;
  }
  function skills(){
    return Object.entries({...rules.SKILLS,work:'工作',sport:'運動'}).map(([k,n])=>{
      const xp=L().skill[skillKey(k)]||0;return {k,n,xp,lv:xp};
    });
  }
  function snap(){
    const l=L(),v=V.current(),dist=now(),atHome=dist==='home',job=l.flags['life.contract'];
    const s={
      scr:l.entered?'city':'title',day:l.day,min:l.min,hhmm:N.fmtMin(l.min),night:l.min<360||l.min>=1110,
      wx:l.weather,wxName:({clear:'晴',rain:'雨',fog:'霧'})[l.weather]||'晴',
      dist:atHome?l.district:dist,distName:N.districtName(atHome?l.district:dist),locName:v?.n||(atHome?l.residence:N.districtName(dist)),
      atHome,homeName:l.residence,homeDist:l.district,coin:l.money,en:l.st.energy,food:l.st.hunger,mood:l.st.mood,
      me:{name:N.look().name,age:N.look().age},flags:{...l.flags},inv:{...l.inv},attr:{fin:l.skill.biz||0},
      skill:Object.fromEntries(skills().map(t=>[t.k,t.xp])),today:{...audit()},biz:world().biz||'',
      job:l.vs.job?.[sites[jobSites[job]]]?.n||0,occupation:roles[job]||V.careerTitle()
    };
    const away=world().roam;
    if(away&&window.NeonAtlas?.towns[away.i]){
      const town=NeonAtlas.towns[away.i];
      const loc=away.v===2?NeonAtlas.locationOf(away):{name:town.name,id:NeonAtlasArt.regions[away.i][0]};
      Object.assign(s,{atHome:false,dist:loc.id,distName:away.room?town.name:loc.name,locName:loc.name,virt:true});
    }
    return s;
  }
  const bad=err=>({ok:false,err});
  function check(fx){
    const l=L(),err=rules.fxErr(fx);
    if(err)return bad(err);
    if(!l.entered||N.screen()!=='city'||window.__nncHold)return bad('請先完成入城或劇情');
    if(l.money+(fx.coin||0)<0)return bad('餘額不足');
    if(l.min+(fx.min||0)>=1440)return bad('今天剩餘時間不足，請先回家休息');
    for(const [k,n] of Object.entries(fx.inv||{}))if((l.inv[k]||0)+n<0)return bad('背包物品不足');
    const flags=fx.flags||{},contract=l.flags['life.contract'];
    if(flags['life.contract']&&!Object.hasOwn(roles,flags['life.contract']))return bad('未知職位');
    if(flags['life.shift']&&(!contract||!here(jobSites[contract])))return bad('請先到職場');
    if(flags['life.concert']&&!here('stage'))return bad('請先到演唱會場');
    if(flags['life.class']&&!here('campus'))return bad('請先到教室');
    for (const k of ['life.shift','life.class','life.tour','life.sale','life.concert']){
      if(flags[k]&&(flags[k]!==l.day||l.flags[k]===l.day))return bad('本日活動已結算');
    }
    if(flags['life.pack']&&l.flags['life.pack'])return bad('已領取行李');
    return {ok:true};
  }
  function apply(fx,src){
    const result=check(fx);
    if(!result.ok)return result;
    const l=L();
    audit();
    l.money+=fx.coin||0;
    for(const [k,n] of Object.entries(fx.skill||{})){
      const id=skillKey(k);l.skill[id]=(l.skill[id]||0)+n;
    }
    for(const [id,n] of Object.entries(fx.inv||{}))l.inv[id]=(l.inv[id]||0)+n;
    for(const item of fx.items||[]){N.item(item.id,item.n);l.inv[item.id]=1;}
    for(const [prop,stat] of [['en','energy'],['food','hunger'],['mood','mood']]){
      if(fx[prop])l.st[stat]=Math.min(100,Math.max(0,l.st[stat]+fx[prop]));
    }
    if(fx.fans)world().fans=(world().fans||0)+fx.fans;
    Object.assign(l.flags,fx.flags);
    if(fx.flags?.['life.shift']){
      const id=sites[jobSites[l.flags['life.contract']]],jobs=l.vs.job||={};
      const j=jobs[id]||={n:0,e:0};j.n++;j.e+=fx.coin||0;j.d=l.day;
    }
    if(fx.min)N.pass(fx.min);
    engine.on('apply',snap(),{fx,src});
    N.save();N.hud();V.sync();
    return {ok:true};
  }
  const H={
    snap,check,apply,log:N.log,toast:N.toast,skills,
    ext:k=>copy(world()[k]),setExt:(k,x)=>{world()[k]=copy(x);N.save();},
    registerBiz:key=>{
      if(world().biz||(L().money<50000&&(L().skill.biz||0)<18))return false;
      world().biz=key;N.save();return true;
    },
    sleep(){
      const l=L();
      if(now()!=='home'||window.__nncHold)return false;
      N.pass(1440-l.min+420,{sleep:true});l.st.energy=100;
      N.log('在'+l.residence+'睡到早上七點。');N.hud();N.refresh();N.save();return true;
    }
  };
  let current=null;
  function enter(){
    if(current===L())return;
    current=L();
    if(!current.world||typeof current.world!=='object'||Array.isArray(current.world))current.world={};
    world().version=1;
    audit();
    engine.on('load',snap(),{});
    for(const [i,n] of ['繪馬','花籃','貝殼燈'].entries())N.item('life.gift.'+i,n);
    for(const p of window.NeonFrontier?.field||[])if(p.item)N.item('trail.'+p.id,p.item);
    N.item('life.berry','青森原草莓');
    N.item('life.pass','市民交通卡');N.item('life.case','入城行李箱');N.item('life.cert','結業證書');
  }
  function action({v,a,talk,pass}){
    if(talk)W.emit('meet',{npc:talk});
    if(v&&a?.cost>0&&['center/store','alley/mart'].includes(key(v)))W.emit('journey.purchase');
    if(pass&&(a?.earn||v?.id==='classroom'&&a?.skill))W.emit('journey.enrolled');
  }
  function venueButton(v,root,busy){
    const id=key(v);
    const labels={'academy/classroom':['上課','school'],'harbor/arena':['演出','concert'],'harbor/studio':['作曲','studio']};
    const [label,page]=labels[id]||(Object.values(sites).includes(id)?['職缺','jobs']:[]);
    if(!page||['center/store','center/station'].includes(id))return;
    const button=document.createElement('button');button.className='btn-s px';button.textContent=label;
    button.onclick=()=>{if(!busy())NeonJourney.open(page);};
    root.querySelector('.nv-back').after(button);
    if(id===sites.stage){
      const work=button.cloneNode();work.textContent='職缺';
      work.onclick=()=>{if(!busy())NeonJourney.open('jobs');};button.after(work);
    }
  }
  // 當日的市集公告直接驅動店家售價和打工收入，與霓圈、行程表共用日期。
  const districts=['center','alley','academy','harbor','green','seawall'];
  const rotation=day=>(day+NEON_STORY.cal(day).si)%districts.length;
  const offers=['store','bakery','canteen','cafe','market','ferry'];
  function bulletin(day=L().day){
    const index=rotation(day);
    const sale=districts[index],bonus=districts[(index+2)%districts.length];
    return {sale,bonus,news:[
      [N.districtName(sale)+' 商圈折扣日','市集','今天這一區的場館消費打九折，熟客優惠可以併用。'],
      [N.districtName(bonus)+' 招募支援人員','求職','當地打工與排班薪酬基數提高 15%。'],
      ...districts.map((did,i)=>{
        const vs=V.list(did),v=did===sale?vs.find(e=>e.id===offers[i]):vs[(day+i)%vs.length];
        const [a,b]=v.open||[0,24];
        return [v.n,N.districtName(did),(a===0&&b===24?'全天營業':a+' 時至 '+b+' 時')+' · '+v.sub];
      })
    ]};
  }
  function rate(kind,did){
    const index=rotation(L().day);
    if(kind==='wage'&&did===districts[(index+2)%6])return 1.15;
    if(kind==='price'&&did===districts[index])return .9;
    return 1;
  }
  W.mods.push((kind,ctx)=>rate(kind,ctx.dist));
  // 存檔格保留完整的原生像素市民。只讀取本機已寫入的格子，不從外部載入任意資料。
  const slotKey=i=>N.storageKey+'.slot.'+i;
  function slot(i){
    let raw;
    try{
      raw=localStorage.getItem(slotKey(i));
      if(!raw)return null;
      const o=JSON.parse(raw);
      if(!o.a?.name||!o.started||!o.life?.entered||!Number.isFinite(o.life.money)||!Number.isSafeInteger(o.life.day)||!o.life.st)throw Error();
      return {raw,name:o.a.name,life:o.life};
    }catch{return {broken:true};}
  }
  function backup(){
    const raw=localStorage.getItem(N.storageKey);
    if(raw) localStorage.setItem(slotKey('previous'),raw);
  }
  function saves({title,label,row,go,report,note}){
    title('存檔管理','本機自動存檔 · 三格手動存檔');
    const inCity=N.screen()==='city';
    if(inCity){
      row('離線時的城市',NeonJourney.mode(),()=>go('offline'));
      if(NeonJourney.recap())note(NeonJourney.recap());
      row('匯出目前進度','下載像素市民與生活紀錄 JSON',()=>{
        if(!N.saveNow())return report('目前無法存檔');
        const url=URL.createObjectURL(new Blob([localStorage.getItem(N.storageKey)],{type:'application/json'}));
        const a=document.createElement('a');a.href=url;a.download='NEON-WORLD-D'+L().day+'.json';a.click();
        setTimeout(()=>URL.revokeObjectURL(url),30000);
      });
    }
    for(const i of [1,2,3,'previous']){
      const item=slot(i),prev=i==='previous',name=prev?'復原上次讀檔前的進度':'第 '+i+' 格';
      if(prev&&!item)continue;
      label(name);
      if(item?.broken)note('此存檔無法讀取，其他格仍可使用。');
      if(item&&!item.broken){
        const l=item.life;
        row('讀取 · '+item.name,'第 '+l.day+' 天　'+N.fmtMin(l.min)+' · '+l.residence+' · '+money(l.money),()=>{
          if(!confirm('讀取「'+item.name+'」第 '+l.day+' 天的進度並重新載入？'))return;
          try{
            if(inCity&&!N.saveNow())return report('目前的進度無法保存，未切換存檔。');
            backup();
            localStorage.setItem(N.storageKey,item.raw);
            window.__nncRestoring=true;
            location.reload();
          }catch{report('儲存空間不足，未切換存檔。');}
        });
      }else if(!item)note('空白存檔');
      if(item)row('刪除'+(prev?'復原備份':name),'只刪除此格，保留目前進度',()=>{
        if(!confirm('確定刪除'+(prev?'復原備份':name)+'？'))return;
        try{localStorage.removeItem(slotKey(i));report('已刪除此格');}
        catch{report('無法刪除此格，請檢查儲存權限。');}
      });
      if(inCity&&!prev)row('存入'+name,item?'覆蓋前會再次確認':'保存目前的市民與住所',()=>{
        if(item&&!confirm('要覆蓋'+name+'的進度嗎？'))return;
        try{
          if(!N.saveNow())return report('目前無法存檔');
          localStorage.setItem(slotKey(i),localStorage.getItem(N.storageKey));report('已存入'+name);
        }catch{report('儲存空間不足，原存檔已保留。');}
      });
    }
  }
  function hasSlots(){
    try{return [1,2,3,'previous'].some(i=>localStorage.getItem(slotKey(i))!==null);}
    catch{return false;}
  }
  function overnight(){
    const l=L(),t=world().roam,inn=t&&NeonFrontier.inns[t.i];
    const bed=NeonFrontier.furnishings[0];
    if(!inn||!t.room||t.day!==l.day||t.x!==bed.x||t.y!==bed.y)return bad('請走到旅店床邊');
    const res=W.apply({coin:-inn.price},inn.name+'住宿','journey');
    if(!res.ok)return res;
    N.pass(1440-l.min+420,{sleep:true});
    l.st.energy=100;t.day=l.day;t.nights++;
    l.flags['life.tour']=l.day;l.flags['trail.breakfast']=l.day;
    N.log('在'+inn.name+'住了一晚');N.save();N.hud();
    return {ok:true};
  }
  W.pixel={overnight,roles,hasSlots,saves,bulletin,rate,enter,action,site,here,visit,phone,citizens,calendar,venueButton,
    beforeSave(){if(current===L()){audit();if(world().journey)world().journey.last=Date.now();}},
    dayEnd(){if(current===L())engine.on('bedtime',snap(),{});},
    dayStart(){if(current===L())engine.on('day',snap(),{});}
  };
  let hidden=false;
  document.addEventListener('wos:hidden',()=>{hidden=true;N.saveNow();});
  document.addEventListener('wos:shown',()=>{hidden=false;});
  setInterval(()=>{
    const speed=current?.flags['life.speed'];
    if(![1,2,5,10].includes(speed)||document.hidden||hidden||current!==L()||N.busy()||V.active()||NeonUI.isOpen()||NEON_STORY.busy())return;
    const mins=Math.min(speed,1439-current.min);
    if(mins<=0)return;
    const halfHour=Math.floor(current.min/30);
    N.pass(mins);
    if(now()!=='home' && halfHour!==Math.floor(current.min/30))V.refreshHours(now());
    N.hud();N.save();
  },1000);
  engine.init(H);
})();
