// 市民的一天。結算走 NeonWorld，與本體、手機和場館共用一份狀態。
(function (G) {
  'use strict';
  const W = G.NeonWorld;
  const state = W.store('journey', () => ({
    v:1, guide:{}, skip:false, history:[], posts:[], trips:[], market:[],
    baseline:{}, day:0, offline:'pause', last:0, cycle:0, cursor:0, custom:{news:true, social:true},
    journal:[], chats:[], invite:null
  }));
  const data = () => state.get();
  const snapshot = () => W.snap();
  const lib = () => G.NeonLib;
  const ui = () => G.NeonUI;
  const pixel=W.pixel;
  const npc=()=>pixel.citizens;
  const {site:venue,visit,calendar}=pixel;
  const homeView=()=>visit('home');
  const here=(s,id)=>pixel.here(id);
  const jobList = [
    {key:'cafe',title:'咖啡師',site:'cafe',skill:'cook',task:'serve',role:'依客人的需求安排座位',test:'客人正等著取餐，預約客也到店了。',answers:['請同事引導入座，再核對取餐單','先取消預約'],answer:0},
    {key:'gallery',title:'設計助理',site:'gallery',skill:'design',task:'slides',role:'整理提案簡報',test:'委託人還在猶豫主視覺。',answers:['直接印刷整批','先做兩版色稿確認'],answer:1},
    {key:'intern',title:'研發實習生',site:'lab',skill:'code',task:'data',role:'檢查一批待匯入的資料',test:'測試結果和昨天不同。',answers:['記錄輸入並重現差異','只交出昨天的結果'],answer:0},
    {key:'busker',title:'駐場音樂人',site:'stage',skill:'music',task:'plan',role:'分配舞台人員與時段',test:'樂手和舞團都想用同一個時段。',answers:['讓他們同時上台','協調分段試音和彩排'],answer:1},
    {key:'books',title:'圖書員',site:'books',skill:'lang',task:'files',role:'將書庫的文件歸檔',test:'一本捐贈書夾著一封私人信件。',answers:['交給館員聯絡捐書者','把信件放進展櫃'],answer:0},
    {key:'reef',title:'水族館導覽員',site:'reef',skill:'photo',task:'serve',role:'接待參觀團體',test:'一群學生要在觀察缸前拍照。',answers:['建議開啟強光','提醒關閉閃光燈並保持距離'],answer:1},
    {key:'free',title:'自由接案者',site:'home',skill:'paint',task:'mail',role:'整理委託與交件郵件',test:'新客戶想要一套插畫。',answers:['先確認件數與交件時間','直接寄出別人的草稿'],answer:0}
  ];
  const programs = [
    ['數位設計','design','slides','配色提案','相鄰色通常給人什麼感受？',['協調連貫','黑白反轉'],0],
    ['資訊科學','code','data','觀察資料','哪一個值讓這組等差序列 2、4、7、8 不符合規律？',['4','7'],1],
    ['表演藝術','music','plan','安排演出','第一次合奏前，團員應先確認什麼？',['觀眾人數','速度與調性'],1]
  ];
  function append(list, item, limit) {
    list.unshift(item);
    list.length = Math.min(list.length, limit);
  }
  function record(kind, text, once) {
    lib()?.life.add(kind, text, once);
    W.H.log(text,'act');
  }
  function mark(key) {
    if (data().guide[key]) return;
    data().guide[key] = snapshot().day;
    state.save();
  }
  function today(s) {
    const d = data();
    const xp = W.H.skills().map(t => [t.n,t.xp - (d.baseline[t.k] || 0)]).filter(t=>t[1]>0);
    const friends = Math.max(0,npc().known().length - (d.known || 0));
    return {xp,friends, income:s.today?.cin || 0, spent:s.today?.cout || 0};
  }
  function startDay(s) {
    const d = data();
    if (s.day === d.day) return;
    d.day = s.day;
    d.baseline = {...s.skill};
    d.known = npc().known().length;
    state.save();
  }
  function finishDay(s) {
    const d = data();
    if (d.history[0]?.[0] === s.day) return;
    const t = today(s);
    append(d.history,[s.day,t.income,t.spent,t.friends,t.xp.reduce((n,p)=>n+p[1],0),s.homeName,s.occupation],365);
    state.save();
  }
  const views = {};
  // 每次回到一張卡都重新讀取快照。跨日、離開遊戲、出門時一併清除浮層。
  function open(page='agenda',arg=null,context={}) {
    const N=ui();
    let active = page, params = arg, message='', busy=false, returnTo=[];
    const panel=N.open({kick:'NEON WORLD',title:'今日生活',onClose:()=>{
      watch.disconnect();
      G.NeonMini?.daw?.stop?.();
      context.done?.(true);
    }});
    const {body}=panel;
    const watch=new MutationObserver(changes=>{
      if (!panel.closed && changes.some(c=>[...c.removedNodes].some(n=>n.classList?.contains('nui-ov'))) &&
          [...document.querySelectorAll('.nui-ov')].at(-1)?.contains(panel.el)) render();
    });
    watch.observe(document.body,{childList:true});
    panel.el.classList.add('nj-sheet');
    function render() {
      if (panel.closed) return;
      panel.clear();
      panel.el.dataset.journey=active;
      const s=snapshot();
      const title=(name,sub)=>{panel.el.setAttribute('aria-label',name);panel.setTitle(name,sub || calendar(s.day)+' · '+s.hhmm+' · '+s.wxName);};
      const row=(name,sub,run,why='',right)=>body.appendChild(N.row({title:name,sub,run,dis:!!why,why,right}));
      const note=text=>body.appendChild(N.note(text));
      const label=text=>body.appendChild(N.el('h3',{class:'nj-label',text}));
      const action=(name,run,dis=false)=>N.btn(name,run,{primary:true,once:false,dis});
      function go(name,info) {
        returnTo.push([active,params]);
        active=name; params=info; message='';render();
      }
      function back() {
        if (!returnTo.length) { panel.close();return; }
        [active,params]=returnTo.pop();message='';render();
      }
      function report(text) {message=text;render();}
      function pay(fx,memo,after) {
        if (panel.closed || busy) return;
        const check=W.can(fx);
        if (!check.ok) return report(check.err);
        const result=W.apply(fx,memo,'journey');
        if (!result.ok) return report(result.err);
        if (after) after();
        state.save();
        report(memo+' ✓');
      }
      async function mini(game,options) {
        if (busy || panel.closed) return;
        busy=true;
        try {
          const gameModule=await G.NeonMini.load(game);
          if (panel.closed) return;
          const handle=gameModule.open({...options,H:W.H,onDone:res=>{
            busy=false;
            if (res.ok) options.onDone?.(res);
            if (!panel.closed) render();
          }});
          if (!handle) throw Error();
        } catch {
          busy=false;report('目前無法開啟活動，請再試一次。');
        }
      }
      if (returnTo.length) row('‹ 返回', '',back);
      if (message) body.appendChild(N.el('div',{class:'nj-message',role:'status',text:message}));
      views[active]({s,d:data(),N,title,row,note,label,action,body,panel,go,back,report,pay,mini,arg:params});
    }
    render();
    return panel;
  }
  function schedule(s) {
    const job=jobList.find(j=>j.key===s.flags['life.contract']);
    return [
      [job && s.flags['life.shift']!==s.day,'今日工作 · '+(job?.title || ''),'jobs'],
      [s.flags['life.major'] && !s.flags['life.graduated'] && s.flags['life.class']!==s.day,'大學課程','school'],
      [s.flags['life.homework'] && !s.flags['life.graduated'],'提交作業','school'],
      [s.biz && s.flags['life.sale']!==s.day,'品牌營業','business']
    ].filter(a=>a[0]);
  }
  views.saves=ctx=>pixel.saves(ctx);
  views.agenda=({s,d,N,title,row,label,action,body,panel,go,pay,note,report})=>{
    title('今日生活',calendar(s.day)+' · '+s.distName+' · '+s.locName);

    const tasks=[
      ['完成市民登記',true,()=>pixel.phone('card')],
      ['領取入城行李',s.flags['life.pack'],()=>go('pack')],
      ['打開個人手機',d.guide.phone,()=>pixel.phone()],
      ['確認初始住所',d.guide.home,()=>go('housing')],
      ['在便利商店購物',d.guide.shopping,()=>visit('store')],
      ['認識一位市民',d.guide.friend||npc().known().length,()=>go('friends')],
      ['上第一堂課或完成一班工作',d.guide.shift,()=>go('path')]
    ];
    const done=tasks.filter(t=>t[1]).length;
    const banner=N.el('div',{class:'nj-day'},[
      N.el('div',{},[N.el('strong',{text:s.hhmm}),N.el('span',{text:s.wxName+'　'+s.occupation})]),
      N.el('b',{text:W.nc(s.coin)})
    ]);
    body.appendChild(banner);
    body.appendChild(N.el('div',{class:'nj-rates'},[0,1,2,5,10].map(n=>N.el('button',{
      text:n?n+'×':'暫停','aria-pressed':String(n===(s.flags['life.speed']||0)),
      onClick:()=>pay({flags:{'life.speed':n}},n?'街道時間 '+n+'×':'已暫停自動計時')
    }))));
    note('1× 每秒過 1 分鐘。開啟面板時暫停，行動照常花時間。');
    if (!d.skip && done<tasks.length) {
      label('市民服務中心　'+done+' / '+tasks.length);
      const next=tasks.findIndex(t=>!t[1]);
      for (const [i,[name,complete,run]] of tasks.entries()) {
        const detail=i===next?['選擇起點、背景與天賦','內含交通卡與早餐','啟用 NEON OS','可沿用目前的住處','前往中央區的 24 小時便利商店','找附近市民打聲招呼','校園、職位或居家接案'][i]:'';
        row(name,detail,run,complete?'已完成':'',complete?'✓':i===next?'下一步':'›');
      }
      row('略過引導','隨時可重新顯示',()=>{d.skip=true;state.save();openRefresh();});
    } else {
      label('今日行程');
      const events=schedule(s);
      if (!events.length) note('今天沒有待辦安排。可以自由逛逛，或在工作室創作。');
      events.forEach(([,n,p])=>row(n,'',()=>go(p)));
      if (done<tasks.length) row('顯示報到進度',done+' / 7',()=>{d.skip=false;state.save();openRefresh();});
      else note('七項報到完成 · 歡迎成為新霓市民');
    }
    function openRefresh(){panel.close();open();}
    label('自由探索');
    row('新霓日報',pixel.bulletin().news.slice(0,2).map(t=>t[0]).join(' · '),()=>pixel.phone('feed'));
    row('城市導航與百科','六區場館、中央車站、回家',()=>go('atlas'));
    if(['center','alley','academy','harbor','green','seawall'].includes(s.dist)&&G!==G.parent){
      try{
        if(G.parent.YWVoyage)row('帶地區章到旅途手帳',s.distName+' · 選好世界線再收藏。只帶行政區，不帶市民資料。',()=>{
          if(!G.parent.YWVoyage.present(G))report('請回到本市，從餘溫主畫面重新開啟。');
        });
      }catch{}
    }
    row('住宅與生活',s.homeName+' · 2.5D 裝修、家具',()=>go('housing'));
    row('上課與工作','應徵、排班、校園、接案',()=>go('path'));
    row('創作與經營','服裝印花、音樂製作、品牌',()=>go('studio'));
    row('城市動態與朋友','ANGEL.NET · 傳訊息、相約與拍照',()=>go('social'));
    row('城際旅行','步行探險、三鎮住宿與快速體驗',()=>go('trip'));
    row('人生紀錄','每日收支、作品、好友、相簿',()=>go('archive'));
    row('存檔與離線設定','手動儲存、匯出與世界模式',()=>go('saves'));
    panel.foot([action(s.atHome?'返回公寓':'回家',homeView),action('今日結算',()=>go('review'))]);
  };
  views.pack=({s,title,row,note,pay})=>{
    title('服務中心 · 入城行李');
    note('行李箱、紀念交通卡、兩份鮭魚飯糰和食材。交通卡可在城際旅行時折抵 30 N¥。');
    row('簽收行李','物資放進背包',()=>pay({flags:{'life.pack':1},items:[
      {id:'life.case',n:'入城行李箱',cat:'紀念'},{id:'life.pass',n:'市民交通卡',cat:'證件'}],
      inv:{'ce.onigiri':2,ingredient:1}},'簽收入城行李',()=>record('城市','領到了入城行李與交通卡。','journey.pack')),
      s.flags['life.pack']?'已簽收':'');
    row('打開背包','',()=>pixel.phone('bag'));
  };
  views.atlas=({s,title,row,label,note,go})=>{
    title('新霓市 · 城市百科');
    row('回到'+s.homeName,s.atHome?'返回公寓':'搭車回家',homeView);
    note('跨區時先選擇交通方式，抵達後可從街道進入建築。');
    for(const [did,places] of Object.entries(NEON_VENUES.all())){
      label(NNC.districtName(did)+'　'+places.length+' 個地點');
      for(const v of places){
        const [a,b]=v.open||[0,24],local=!s.atHome&&did===s.dist;
        row(v.n,(a===0&&b===24?'全天':a+'–'+b+' 時')+(v.fee?' · 門票 '+W.nc(v.fee):''),()=>visit(did+'/'+v.id),
          local&&!NEON_VENUES.isOpen(v)?'休息中':'',local?'進入':'交通');
      }
    }
    row('跨城旅行','車票與當地活動',()=>go('trip'));
  };
  views.housing=({s,d,title,row,report,go})=>{
    title('NEON HOME',s.homeName+' · '+W.nc(s.coin));
    row('確認入住'+s.homeName,'由市民登記時選擇的住處開始',()=>{mark('home');report('已確認入住');},d.guide.home?'目前住所':'');
    row('房產中心','查看房型、租屋與搬家',()=>{ui().closeAll();NNC.estate();});
    row(s.atHome?'返回公寓':'前往住所','家具、料理與裝修',homeView);
    if(s.atHome)row('旅行收藏架','陳列旅行紀念品或領取等距公寓家具',()=>go('display'));
  };
  views.path=({title,row,go,s})=>{
    title('學業與職涯');
    row('求職與今日排班',s.occupation,()=>go('jobs'));
    row('青葉大學',s.flags['life.major']||'入學、社團、作業與考試',()=>go('school'));
    row('品牌經營','成立品牌與銷售',()=>go('business'));
  };
  function opening(s,site,mins) {
    const v=venue(site);
    if (!v) return '場館載入中';
    if (!here(s,site)) return '請先前往'+v.name;
    if (s.min<v.hours[0]*60 || s.min+mins>v.hours[1]*60) return '時段不足 · '+v.hours[0]+'–'+v.hours[1]+' 時';
    return '';
  }
  function input(N,body,hint,max,value=''){
    const field=N.el('input',{class:'nj-field',maxlength:max,placeholder:hint,'aria-label':hint,value});
    body.appendChild(field);
    return ()=>field.value.trim().slice(0,max);
  }
  views.jobs=({s,title,row,label,mini,go,note})=>{
    const job=jobList.find(j=>j.key===s.flags['life.contract']);
    title('NEON JOB',job?s.occupation+' · 年資 '+s.job+' 班':'市民招聘中心');
    if (job) {
      const v=venue(job.site);
      const base=Math.round((680+Math.min(s.job,36)*35)*W.mod('wage',{dist:v?.dist==='*'?s.homeDist:v?.dist}));
      label(job.title+' · '+(v?.name||''));
      if (!here(s,job.site)) row('前往工作地點',v?.near[0],()=>visit(job.site));
      row('開始值班',job.role+' · 120 分鐘 · '+W.nc(base)+' 起',()=>mini('work',{
        mode:job.task,where:v.name,min:120,memo:job.title+'值班',
        reward:score=>({coin:base+Math.round(score*3),en:-12,skill:{[job.skill]:4+Math.floor(score/20)},flags:{'life.shift':s.day}})
      }),s.flags['life.shift']===s.day?'今天已打卡':opening(s,job.site,120));
      note('可選擇親自操作或快速結算。每日一班，轉職會保留原職年資。');
    }
    label('招募中 · 申請與面試');
    jobList.filter(j=>j!==job).forEach(j=>row(j.title,(venue(j.site)?.name || '')+' · '+j.role,()=>go('interview',j)));
  };
  views.interview=({arg:j,s,d,N,title,label,row,body,report,pay,note,go})=>{
    title('應徵 · '+j.title);
    if (s.flags['life.contract']===j.key) {
      note('已錄取。職務與年資同步至市民檔案。');
      row('查看排班',j.role,()=>go('jobs'));return;
    }
    const skill=W.H.skills().find(t=>t.k===j.skill);
    label('履歷 · '+s.me.name+'　'+skill.n+' Lv.'+skill.lv);
    const resume=input(N,body,'自我介紹（選填）',60,d.resume);
    note('答對面試題就會入職，若已有職位則改為新職。面試花 15 分鐘。');
    label(j.test);
    j.answers.forEach((a,i)=>row(a,'',()=>{
      d.resume=resume();
      if(i!==j.answer) return pay({min:15},'面試未通過，整理一下再試');
      pay({min:15,flags:{'life.contract':j.key}},'錄取為'+j.title,()=>{
        record('工作','應徵成為'+j.title+'。');
        const text='錄取通知 · '+j.title+'，請查看排班。';
        NNC.msg('人才服務中心',text);
      });
    }));
  };
  views.school=({s,title,label,row,pay,mini,note})=>{
    const major=programs.find(p=>p[0]===s.flags['life.major']);
    const credits=s.flags['life.credits']||0,club=s.flags['life.club'],site='campus';
    title('青葉大學',major?major[0]+' · '+credits+' 學分':'新生入學');
    if (!major) {
      label('選擇學系');
      programs.forEach(p=>row(p[0],p[3]+' · 線上註冊',()=>pay({min:10,flags:{'life.major':p[0]}},'入學完成',()=>record('學業','入讀'+p[0]+'系。'))));
      return;
    }
    if (!here(s,site)) row('前往校園',venue(site)?.name,()=>visit(site));
    if (s.flags['life.graduated']) note('已完成學程 · 第 '+s.flags['life.graduated']+' 天取得結業證書。');
    else if (credits>=3) {
      label('期末測驗 · '+major[4]);
      major[5].forEach((a,i)=>row(a,'',()=>i===major[6]?
        pay({min:30,flags:{'life.graduated':s.day},items:[{id:'life.cert',n:major[0]+'結業證書',cat:'證件'}]},'通過測驗',()=>record('學業',major[0]+'結業。')):
        pay({min:30},'尚未通過，複習後可再試'),opening(s,site,30)));
    } else {
      row('上課 · '+major[3],'90 分鐘 · 每日一堂，交作業取得學分',()=>mini('work',{
        where:major[0],mode:major[2],min:90,memo:major[3],reward:score=>({skill:{[major[1]]:5+Math.round(score/15)},flags:{'life.class':s.day,'life.homework':true}})
      }),s.flags['life.homework']?'先補交作業':s.flags['life.class']===s.day?'今日已上課':opening(s,site,90));
      row('整理筆記並交作業','30 分鐘 · 滿三學分可應考',()=>pay({min:30,skill:{[major[1]]:5},flags:{'life.homework':false,'life.credits':credits+1}},'取得一學分'),s.flags['life.homework']?'':'尚無作業');
    }
    label('課後社團');
    if (!club) ['攝影社','合唱團','園藝社'].forEach(n=>row('加入'+n,'',()=>pay({flags:{'life.club':n}},'加入'+n,()=>record('學業','加入'+n+'。'))));
    else row(club+'練習','45 分鐘',()=>pay({min:45,skill:{[{攝影社:'photo',合唱團:'music',園藝社:'garden'}[club]]:7},mood:6,flags:{'life.practice':s.day}},'完成社團練習'),s.flags['life.practice']===s.day?'今日已參加':opening(s,site,45));
  };
  views.friends=({title,row,note})=>{
    title('市民與訊息');
    row('打開通訊錄','相識市民、熟悉度與去向',()=>pixel.phone('people'));
    row('查看訊息','',()=>pixel.phone('msg'));
    note('進入開放的場館，靠近市民就能聊天。');
    row('前往中央車站','中央區 · 月台大廳',()=>visit('station'));
    row('前往便利商店','中央區 · 24 小時營業，店長 8 時上班',()=>visit('store'));
    // 依現在的班表推薦與玩家同區的市民，避免空跑。只列不需入場費的一樓。
    const s=snapshot(), seen=new Set();
    for(const id of NEON_VENUES.npcNames()){
      const pos=npc().where(id,s);
      if(!pos||pos.ri!==0||pos.dist!==s.dist||seen.has(pos.vid))continue;
      if(NEON_VENUES.list(pos.dist).find(v=>v.id===pos.vid)?.fee)continue;
      seen.add(pos.vid);
      row('附近 · '+id,pos.text+'，行程會隨時間變動',()=>visit(pos.dist+'/'+pos.vid));
      if(seen.size>=3)break;
    }
  };
  views.contact=({s,d,title,row,note,pay,arg:id})=>{
    if(!npc().known().includes(id))return;
    const who=id.split('・')[0], pos=npc().where(id,s);
    title(id,NEON_VENUES.frName(NEON_VENUES.frOf(id))+' · '+(pos?.text||'休息中'));
    const sent=d.chats.some(t=>t[0]===s.day&&t[1]===id);
    row('傳訊息 · 今天在忙什麼？','5 分鐘 · 每位市民每天一次',()=>{
      pay({min:5},'訊息已送出',()=>{
        const at=npc().where(id,snapshot());
        const reply=at?'我現在'+at.doing+'，路過的話可以來打招呼。':'今天先休息了，改天再見！';
        append(d.chats,[s.day,id,reply],40);
        NNC.msg(who,reply);
        if(at) d.invite={day:s.day,id,spot:at.spot};
      });
    },sent?'今天已傳過訊息':'');
    if(pos)row('前往'+pos.spot,pos.text+' · 請留意換班時間',()=>visit(pos.dist+'/'+pos.vid));
    d.chats.filter(t=>t[1]===id).forEach(t=>note('第 '+t[0]+' 天 · '+t[2]));
    row('查看通訊錄與日程','',()=>pixel.phone('people'));
  };
  views.social=({s,d,N,body,title,label,row,go,report,note})=>{
    title('ANGEL.NET','新霓世界 · 只在本存檔內分享');
    row('市民與訊息',npc().known().length+' 位相識市民',()=>go('friends'));
    const text=input(N,body,'分享一點今天的生活',80);
    row('發佈動態',s.locName,()=>{
      if(!text())return report('請先寫下想分享的內容。');
      append(d.posts,[s.day,s.hhmm,s.me.name,text(),s.locName],50);
      state.save();report('已發佈');
    });
    label('此刻 · 好友近況');
    if(d.invite?.day===s.day)note('今日邀約 · '+d.invite.id+' 在'+d.invite.spot+'。當面聊天可增加熟悉度。');
    const ids=npc().known();
    if(!ids.length)note('認識市民後可以在這裡看到近況。');
    ids.slice().reverse().forEach(id=>{
      const pos=npc().where(id,s);
      row(npc().name(id),pos?.text||'休息中',()=>go('contact',id));
    });
    label('動態牆');
    d.posts.forEach(p=>note(p[2]+'　D'+p[0]+' '+p[1]+' · '+p[4]+'\n'+p[3]));
    row('查看霓圈','城市新聞與商圈活動',()=>pixel.phone('feed'));
  };
  views.food=({s,d,title,label,row,pay,note})=>{
    title('NEON FOOD','送到'+s.locName+' · '+W.nc(s.coin));
    note('含外送費 20 N¥。等候 20 分鐘後放進背包，從背包選擇食用。');
    label('附近店家'+(d.deal===s.day?' · 離線市集九折':''));
    for(const id of ['ce.onigiri','ce.coffee','ce.lunchbox']) {
      const it={n:NEON_VENUES.itemName(id),p:{'ce.onigiri':35,'ce.coffee':50,'ce.lunchbox':80}[id]};
      const cost=20+Math.round(it.p*W.mod('price',{dist:s.dist,item:id,cat:it.cat})*(d.deal===s.day?.9:1));
      row(it.n,W.nc(cost),()=>pay({coin:-cost,min:20,inv:{[id]:1}},'外送抵達 · '+it.n),cost>s.coin?'餘額不足':'');
    }
    row('打開背包','',()=>pixel.phone('bag'));
  };
  views.studio=({title,row,go,mini})=>{
    title('創作中心');
    row('設計服裝印花','畫出 8 × 8 像素圖案，存入作品集',()=>go('design'));
    row('錄製原創歌曲','製作旋律與節奏，存檔後可到星港表演',()=>mini('daw',{mode:'song',where:'創作中心'}));
    row('品牌與銷售','上架一件自己的服裝設計',()=>go('business'));
    row('星港演出','把原創歌曲帶上舞台',()=>go('concert'));
    row('作品集',lib().works.count()+' 件作品',()=>lib().works.open());
  };
  const colors=['#172547','#9df9fc','#fea2da','#fff2a5','#ae98ff','#ffffff'];
  function pattern(N,pixels,editable){
    const box=N.el('div',{class:'nj-print'+(editable?'':' nj-thumb')});
    pixels.forEach((v,i)=>{
      const cell=N.el(editable?'button':'i',{style:{background:colors[v]}});
      if(editable){
        cell.setAttribute('aria-label','第 '+(i+1)+' 格');
        cell.onclick=()=>{pixels[i]=editable();cell.style.background=colors[pixels[i]];};
      }
      box.appendChild(cell);
    });
    return box;
  }
  views.design=({s,N,title,body,row,report,go,pay})=>{
    title('印花工作台','選色後點格子上色 · 深藍色可擦除');
    let active=1;
    const pixels=Array(64).fill(0);
    const palette=N.el('div',{class:'nj-rates'});
    colors.forEach((color,i)=>{
      const b=N.el('button',{style:{background:color},'aria-label':['深藍','薄荷','玫瑰','檸黃','薰衣草','白色'][i],'aria-pressed':String(i===active)});
      b.onclick=()=>{active=i;[...palette.children].forEach((e,n)=>e.setAttribute('aria-pressed',String(n===i)));};
      palette.appendChild(b);
    });
    body.append(palette,pattern(N,pixels,()=>active));
    const name=input(N,body,'給印花取名',24);
    const status=N.el('div',{role:'status'});body.appendChild(status);
    row('存入服裝設計','20 分鐘 · 設計經驗 +6',()=>{
      if(!name()||!pixels.some(Boolean)){status.textContent='請完成圖案並命名。';return;}
      const fx={min:20,skill:{design:6}},check=W.can(fx);
      if(!check.ok){status.textContent=check.err;return;}
      const id=lib().works.add('garment',{n:name(),data:{pixels},where:s.locName});
      if(!id){status.textContent=lib().works.err;return;}
      pay(fx,'完成印花 '+name(),()=>record('創作','設計了「'+name()+'」。'));
    });
    row('查看品牌商店','',()=>go('business'));
  };
  const brands={tea:'奶茶店',studio:'設計工作室',ai:'AI 公司',ent:'娛樂經紀'};
  views.business=({s,d,N,title,row,label,body,note,report,pay,go})=>{
    title('品牌經營',s.biz?brands[s.biz]:'個人工作室');
    if(!s.biz){
      note('可以先以個人身分接單。存款達五萬或財商達 18，可登記品牌並增加每日接單量。');
      Object.entries(brands).forEach(([k,n])=>row('登記'+n,'免登記費，僅可選擇一家',()=>{
        if(W.H.registerBiz(k)){record('工作','成立'+n+'。');report('已登記'+n);}
        else report('尚未符合登記條件');
      },s.coin<50000&&s.attr.fin<18?'資源不足':''));
    }
    label('服裝印花 · 接單製作');
    row('設計新款','',()=>go('design'));
    const works=lib().works.list('garment'), work=works.find(w=>w.id===d.sku);
    if(work) {
      if(Array.isArray(work.data?.pixels))body.appendChild(pattern(N,work.data.pixels));
      note('上架中 · '+work.n+'。每件成本 80 N¥，接單量受價格、品牌和當地市況影響。每日可營業一次。');
      for(const price of [120,180,250]){
        const orders=Math.max(1,Math.round(((s.biz?9:6)+s.day%3-price/52)*W.mod('price',{dist:s.dist,cat:'服飾'})));
        const income=orders*(price-80);
        row('單價 '+price+' N¥ · 接單 '+orders+' 件','90 分鐘 · 淨收 '+W.nc(income),()=>{
          if (!lib().works.get(work.id))return report('作品已移除，請重新上架。');
          pay({min:90,coin:income,skill:{biz:6},flags:{'life.sale':s.day}},'出貨完成',()=>{
            append(d.market,[s.day,work.id,work.n,orders,income],30);
            record('工作','售出「'+work.n+'」'+orders+' 件，淨收 '+W.nc(income)+'。');
          });
        },s.flags['life.sale']===s.day?'今日已營業':'');
      }
    }
    works.filter(w=>w!==work).forEach(w=>row('上架 · '+w.n,'',()=>{d.sku=w.id;state.save();report('已上架');}));
    d.market.slice(0,5).forEach(t=>note('第 '+t[0]+' 天 · '+t[2]+' × '+t[3]+' · '+W.nc(t[4])));
  };
  views.concert=({s,title,row,go,note,pay,report,panel})=>{
    title('全息演唱會場 · 開放舞台','演出累計歌迷 '+(NNC.life().world.fans||0)+' 人');
    if(!here(s,'stage'))row('前往'+(venue('stage')?.name||'星港劇院'),'',()=>visit('stage'));
    const songs=lib().works.list('song');
    if (!songs.length)note('到創作中心存下歌曲，就能排入演出。');
    songs.forEach(song=>row('演出 · '+song.n,'45 分鐘 · 入帳 480 N¥',async()=>{
      try {
        const music=await G.NeonMini.load('daw');
        if(panel.closed||snapshot().flags['life.concert']===s.day)return;
        if(!music.play(song.id,{loops:2}))return report('無法播放這首作品。');
        pay({min:45,coin:480,fans:8,skill:{music:8},flags:{'life.concert':s.day}},'演出完成',()=>record('創作','在星港演出「'+song.n+'」。'));
      }catch{report('無法載入音樂工作室。');}
    },s.flags['life.concert']===s.day?'今日已演出':opening(s,'stage',45)));
    row('創作中心','',()=>go('studio'));
  };
  const routes=[
    ['千花京','雪峰電車','替茶屋安排春櫻祭的來客','serve','繪馬','🌸',260,140],
    ['青森原','田園快線','替農場裝箱新鮮蔬果','pack','花籃','🌷',180,110],
    ['月汐群島','月光渡輪','整理海洋研究站的觀測資料','data','貝殼燈','🐚',320,180]
  ];
  views.trip=({s,d,title,row,label,note,mini})=>{
    title('城際旅行','市民交通卡 · '+(s.flags['life.pack']?'每趟折抵 30 N¥':'尚未領取'));
    note('每天可出發一次，能步行往來三鎮、住旅店。快速體驗會當天返回。');
    if(G.NeonAtlas)row('風谷原野 · 步行出發','免費，單程 30 分鐘。沿途採集、送件和攝影。',()=>G.NeonAtlas.open('windvale'));
    routes.forEach(([name,line,task,mode,gift,icon,fare,mins],i)=>{
      const cost=fare-(s.flags['life.pack']?30:0);
      label(line+' · '+name);
      if(G.NeonAtlas)row('自由探索 · '+name,'走訪街區、居民與當地委託',()=>G.NeonAtlas.open(i));
      const got=s.flags['life.trip.'+i];
      row(task,mins+' 分鐘 · '+W.nc(cost)+' · '+icon+gift,()=>mini('work',{
        mode,where:name,min:mins,memo:name+'來回車票',
        reward:()=>({coin:-cost,flags:{['life.trip.'+i]:s.day,'life.tour':s.day},items:got?[]:[{id:'life.gift.'+i,n:gift,cat:'紀念'}],mood:12,skill:{photo:5}})
      }),s.flags['life.tour']===s.day?'今天已出遊':s.coin<cost?'餘額不足':s.min+mins>1440?'今天來不及往返':'');
    });
    d.trips.slice(0,6).forEach(t=>note('第 '+t[0]+' 天 · '+t[1]));
  };
  views.display=({s,title,row,pay,note,label})=>{
    title('旅行收藏架');
    if (NNC.life().homeView==='side') {
      note('每件紀念品都能在書架上展示。切換到等距公寓還可以領取配套家具。');
      const photos=NNC.life().world.atlas?.wildlife;
      if(photos){
        label('原野攝影 · 書桌相框');
        G.NeonWildlife.animals.forEach((animal,i)=>{
          if(!photos[i])return;
          const shown=s.flags['trail.frame']===i+1;
          row((shown?'收起照片 · ':'掛上照片 · ')+animal.name,'第 '+photos[i].day+' 天拍攝',()=>{
            pay({flags:{'trail.frame':shown?0:i+1}},'更換書桌相框',()=>NNC.refresh());
          });
        });
      }
      routes.forEach((r,i)=>{
        const key='life.shelf.'+i;
        row((s.flags[key]?'收起':'擺上')+r[4],r[0],()=>{
          pay({flags:{[key]:!s.flags[key]}},r[4],()=>NNC.refresh());
        },!s.inv['life.gift.'+i]?'尚未取得':'');
      });
      return;
    }
    note('憑紀念品免費領取一次配套家具，擺不下的家具會收到倉庫。');
    const gifts=[['poster','紀念海報'],['plant','龜背芋'],['starlamp','星空投影燈']];
    routes.forEach((r,i)=>row(r[5]+' '+r[4]+' · 領取'+gifts[i][1],r[0],()=>{
      pay({flags:{['life.decor.'+i]:true}},'已領取',()=>{ui().closeAll();NNC.decorate(gifts[i][0]);});
    },!s.flags['life.trip.'+i]?'尚未取得':s.flags['life.decor.'+i]?'已領取':''));
  };
  views.camera=({s,title,row,N,body,report,arg})=>{
    title('城市相簿 · 拍立得',s.locName+' · '+s.hhmm);
    const name=input(N,body,'照片標題',20);
    function shoot(who=''){
      const key=lib().album.add({n:name()||s.locName+'的'+s.wxName,where:s.locName,who});
      report(key?'照片卡已放入相簿':lib().album.err);
    }
    row('記錄此刻','收藏當下的地點與時間卡片',()=>shoot());
    if(arg && NEON_VENUES.present(arg))row('與'+arg.split('・')[0]+'合照',s.locName,()=>{
      if(NEON_VENUES.present(arg))shoot(arg);
      else report('對方已離開。');
    });
    row('查看相簿','',()=>lib().album.open());
  };
  views.diary=({s,d,title,N,body,row,note,report})=>{
    title('市民手帳');
    const text=input(N,body,'今天想記得什麼？',100);
    row('寫進手帳',s.locName,()=>{
      if(!text())return report('請先寫下內容。');
      append(d.journal,[s.day,s.hhmm,s.locName,text()],60);state.save();report('已儲存');
    });
    d.journal.forEach(t=>note('第 '+t[0]+' 天 '+t[1]+' · '+t[2]+'　'+t[3]));
  };
  views.review=({s,title,label,row,note,go,report})=>{
    title('今日結算');
    const t=today(s);
    note('收入 '+W.nc(t.income)+'　支出 '+W.nc(t.spent)+'　結餘 '+W.nc(t.income-t.spent));
    label('相識 '+t.friends+' 人 · 技能成長');
    note(t.xp.map(([n,x])=>n+' +'+x).join('　')||'今日尚未取得經驗');
    if(!s.atHome)row('回家休息','先回到住處就能睡到明天',homeView);
    else row('睡到明天','回到住處休息，保存今天的收支與經歷',()=>{
      if (!W.H.sleep())return report('請先結束目前的事件。');
      ui().closeAll();
    });
    row('寫手帳','',()=>go('diary'));
    row('回顧過去的日子','',()=>go('archive'));
  };
  views.archive=({s,d,title,label,row,note,go})=>{
    title('我的都市人生',s.me.name+' · 第 '+s.day+' 天 · '+s.occupation);
    row('今日收支與睡眠','',()=>go('review'));
    row('人生大事記',npc().known().length+' 位相識市民 · '+lib().works.count()+' 件作品',()=>lib().life.open());
    row('手帳',d.journal.length+' 則',()=>go('diary'));
    row('拍照與相簿','',()=>go('camera'));
    row('作品集','',()=>lib().works.open());
    for (const n of [7,30,365]){
      const days=d.history.filter(t=>t[0]>=s.day-n);
      if(days.length)note('近 '+n+' 天 · 已結算 '+days.length+' 天 · 淨收支 '+W.nc(days.reduce((a,t)=>a+t[1]-t[2],0))+' · 經驗 +'+days.reduce((a,t)=>a+t[4],0));
    }
    label('近期生活');
    d.history.slice(0,30).forEach(t=>note('第 '+t[0]+' 天 · '+t[5]+' · '+t[6]+'　收入 '+W.nc(t[1])+'　支出 '+W.nc(t[2])+'　新朋友 '+t[3]+'　經驗 +'+t[4]));
  };
  const modes={pause:'完全暫停',light:'輕度模擬',live:'市集與社群',custom:'自訂'};
  function offline(s){
    const d=data(),now=Date.now(),last=Number(d.last);
    const ticks=last>0?Math.min(24,Math.floor((now-last)/3600000)):0;
    d.last=now;d.recap='';
    if (ticks>0 && d.offline!=='pause') {
      d.cycle+=ticks;
      const lines=[];
      if(d.offline!=='custom'||d.custom.news){
        d.deal=s.day;
        lines.push('附近商店推出今日外送商品九折');
        append(d.posts,[s.day,s.hhmm,'新霓日報',lines[0],'市集'],50);
      }
      const ids=npc().known();
      if(ids.length && (d.offline==='live'||(d.offline==='custom'&&d.custom.social))){
        for(let i=0;i<Math.min(ticks,ids.length,4);i++){
          const id=ids[(d.cursor++)%ids.length];
          const pos=npc().where(id,{...s,min:(s.min+i*60)%1440});
          if(pos)append(d.posts,[s.day,'離線',npc().name(id),pos.doing,pos.text],50);
        }
        lines.push('朋友動態已更新');
      }
      d.recap=lines.join(' · ');
    }
    state.save();
  }
  views.offline=({title,row,d,note,report,panel})=>{
    panel.el.dataset.ns='offline';
    title('離線時的城市',modes[d.offline]);
    note('讀檔時按離線整點小時補算，最多 24 小時。只影響市集優惠與好友貼文，玩家時間、存款和重大決策維持原狀。');
    const subs=['不結算任何動態','市集消息與外送折扣','加上相識市民的行程貼文','分別切換兩種更新'];
    Object.keys(modes).forEach((k,i)=>row(modes[k],subs[i],()=>{
      d.offline=k;state.save();report('已切換至'+modes[k]);
    },d.offline===k?'使用中':''));
    if(d.offline==='custom')Object.keys(d.custom).forEach(k=>row(k==='news'?'市集優惠':'好友動態',d.custom[k]?'已開啟':'已關閉',()=>{
      d.custom[k]=!d.custom[k];state.save();report('設定已更新');
    }));
    if (d.recap)note(d.recap);
  };
  W.on('phone.opened',()=>mark('phone'));
  W.on('journey.purchase',()=>mark('shopping'));
  W.on('journey.enrolled',()=>mark('shift'));
  W.on('meet',({npc:id})=>{
    mark('friend');
    const d=data(),s=snapshot(),q=d.invite;
    if(!q||q.id!==id||q.day!==s.day||q.spot!==s.locName)return;
    d.invite=null;
    NEON_VENUES.frAdd(id,1);
    const text='和'+id.split('・')[0]+'在'+q.spot+'碰面了。';
    append(d.posts,[s.day,s.hhmm,s.me.name,text,q.spot],50);
    state.save();
    record('朋友',text);
    NNC.toast('如約碰面 · 熟悉度再加 1');
  });
  W.sys({id:'journey',on(type,s,p){
    if (s?.scr!=='city')return;
    if (type==='load')offline(s);
    if (type==='day'||type==='load'||type==='life')startDay(s);
    if (type==='bedtime')finishDay(s);
    if(type!=='apply')return;
    const flags=p.fx?.flags;
    if (!flags)return;
    if(flags['life.shift']||flags['life.class']) {
      mark('shift');
      if(flags['life.shift'])record('工作','完成'+s.occupation+'值班 · 累計 '+s.job+' 班。');
      else record('學業','完成'+s.flags['life.major']+'課程。');
    }
    if(flags['life.tour']){
      const t=routes[flags['life.excursion']-1]||routes.find((r,i)=>flags['life.trip.'+i]);
      if(t)recordTrip(t[0],t[1]);
      else if(flags['life.excursion']===0)recordTrip('風谷原野','沿岸步道');
    }
  }});
  function recordTrip(name,line){
    const s=snapshot();
    append(data().trips,[s.day,name],40);state.save();
    record('旅行',(line==='沿岸步道'?'步行沿著':'搭乘')+line+'前往'+name+'。');
    lib().album.add({n:name+'旅行',where:name});
  }
  G.NeonJourney={open,routes,recordTrip,mode:()=>modes[data().offline],recap:()=>data().recap};
})(typeof window==='undefined'?globalThis:window);
