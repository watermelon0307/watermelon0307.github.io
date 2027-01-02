// WARMTH V4 · pure character simulation shared by the chat runtime and role editor.
// The host owns visibility, persistence, the clock, notification consent and actual delivery.
(function (root) {
  'use strict';
  const groups = [
    ['人格自主性', [
      ['thinking','獨立思考',90], ['opinion','個人主見',80], ['esteem','自尊心',70],
      ['competition','勝負欲',50], ['curiosity','好奇心',65], ['stubbornness','固執程度',40],
      ['outspoken','表達慾',55], ['stability','人格穩定性',95], ['autonomy','生活自主性',90]
    ]],
    ['情緒表現', [
      ['sensitivity','情緒敏感度',60], ['expression','情緒表達度',50], ['inertia','情緒慣性',70],
      ['recovery','情緒恢復速度',55], ['restraint','情緒克制度',50], ['complexity','情緒複雜度',85],
      ['personalityVariation','公私反差',20], ['emotionMemory','情緒記憶',80]
    ]],
    ['交互風格', [
      ['share','主動分享',65], ['questions','主動提問',30], ['humor','幽默程度',55],
      ['tease','吐槽程度',40], ['remind','生活提醒',10], ['advice','說教傾向',5],
      ['ambiguity','模糊性容忍',90], ['equality','平等交流',100], ['consistency','事實一致性',100]
    ]],
    ['個人動機', [
      ['loss','得失心',50], ['achievement','成就欲',60], ['recognition','認同需求',50],
      ['defense','防衛心理',45], ['principles','原則性',75], ['social','社交需求',50], ['risk','冒險傾向',45]
    ]]
  ];
  const fields = [
    ['self','自我認知','我習慣自己試，也常低估要花的時間'],
    ['goal','人生目標','替老城的書店畫一套地圖'],
    ['values','價值觀與原則','先徵得同意，才把作品公開'],
    ['limits','個人界線與不擅長的事','不替人做決定，對器材規格不熟'],
    ['humorStyle','幽默風格','很正經地說冷笑話'],
    ['taste','審美偏好','喜歡有留白的海報和低彩度的衣服'],
    ['habits','生活習慣','週六留一個下午畫畫']
  ];
  const numeric = groups.flatMap(g=>g[1]);
  const defaults = Object.freeze(Object.fromEntries([
    ...numeric.map(([k,,v])=>[k,v]),...fields.map(([k])=>[k,'']),['variationWhen','auto'],['wordGame',false]
  ]));
  const contexts = {auto:'依場合調整',work:'只在工作時',relax:'只在休閒時',public:'只在公開場合'};
  const cap = n=>Math.min(100,Math.max(0,Math.round(n)));
  const bounded = s=>typeof s==='string' ? s.replace(/[\u0000-\u001f\u007f]+/g,' ').trim().slice(0,100) : '';
  const hour=3600000, day=24*hour;
  function profile(input) {
    const p={...defaults};
    for (const [k] of numeric) if (Number.isFinite(input?.[k])) p[k]=cap(input[k]);
    for (const [k] of fields) p[k]=bounded(input?.[k]);
    if (typeof input?.variationWhen==='string' && Object.hasOwn(contexts,input.variationWhen))
      p.variationWhen=input.variationWhen;
    p.wordGame=input?.wordGame===true;
    return p;
  }
  // Old cards keep their own established voice. Reading one never rewrites it.
  function resolve(data={}) {
    if (data.agency && typeof data.agency==='object' && !Array.isArray(data.agency)) return profile(data.agency);
    const d=data.dims||{}, legacy=data.personality||{}, p=profile({
      expression:d.emo??legacy.candor, outspoken:d.ext, social:d.soc, curiosity:d.cur,
      humor:d.hum??legacy.humor, restraint:d.rat
    });
    const tags=Array.isArray(data.tags?.core)?data.tags.core:[];
    if (tags.some(t=>/寡言|清冷|高冷|惜字/.test(t))) p.outspoken=Math.min(28,p.outspoken);
    if (tags.some(t=>/元氣|健談|活潑/.test(t))) p.outspoken=Math.max(75,p.outspoken);
    if (tags.some(t=>/毒舌|吐槽/.test(t))) p.tease=Math.max(75,p.tease);
    return p;
  }
  function variation(p) {
    const n=p.personalityVariation;
    return !n?'固定表達':p.variationWhen!=='auto'?contexts[p.variationWhen]:
      n<15?'低反差':n<35?'輕微反差':n<70?'中度反差':'高反差';
  }
  const emotions={joy:'喜',anger:'怒',sadness:'哀',fear:'懼',care:'愛',aversion:'惡',desire:'欲'};
  const needs={
    understood:'被理解',respect:'被尊重',recognition:'被認可',achievement:'獲得成就',
    autonomy:'保有自主權',safety:'維持安全感',explore:'探索新事物',goal:'完成個人理想',
    share:'分享喜悅',space:'維持個人空間',belong:'建立社會歸屬',repair:'修復人際矛盾',
    fairness:'獲得公平對待',privacy:'保護自己的隱私',promise:'維持承諾與原則'
  };
  function motives(p) {
    return {understood:(p.outspoken+p.sensitivity)/2,respect:p.esteem,recognition:p.recognition,
      achievement:(p.achievement+p.competition)/2,autonomy:(p.autonomy+p.thinking)/2,
      safety:(100-p.risk+p.defense)/2,explore:(p.curiosity+p.risk)/2,goal:p.achievement,
      share:(p.share+p.outspoken)/2,space:(100-p.social+p.autonomy)/2,belong:p.social,
      repair:100-p.stubbornness,fairness:(p.esteem+p.principles)/2,privacy:p.defense,promise:p.principles};
  }
  // Finite causes, never free-form stories, secrets or model-proposed changes.
  const scenarios={
    cancel:['共同準備的活動取消','sadness','anger','goal','完成活動',75],
    finish:['共同完成作品或活動','joy','care','achievement','完成合作',80],
    promise:['履行約定','care','joy','promise','維持承諾',53],
    encourage:['肯定成果','joy','desire','recognition','得到肯定',38],
    plan:['一起訂下計畫','desire','joy','explore','探索新事物',50],
    risk:['共同計畫出現變數','fear','desire','safety','確認風險',55],
    breach:['約定未履行','anger','sadness','promise','釐清約定',69],
    privacy:['未經同意公開私事','aversion','anger','privacy','保護隱私',85],
    conflict:['具體爭執尚待釐清','anger','sadness','fairness','釐清分歧',68],
    apology:['收到道歉','sadness','care','repair','處理分歧',18],
    replace:['重新確認活動日期','desire','joy','goal','重新安排活動',44],
    redress:['補做約定的事','care','desire','repair','確認補救',32],
    withdraw:['移除未授權的內容','care','fear','privacy','確認隱私',31],
    reconcile:['釐清爭執並達成共識','care','joy','understood','重建共識',35],
    change:['共同調整合作方式','desire','fear','autonomy','調整合作方式',42],
    correct:['更正先前的取消消息','','','understood','校正資料',0]
  };
  const fixes={replace:'cancel',redress:'breach',withdraw:'privacy',reconcile:'conflict'};
  const disputes=['breach','privacy','conflict'];
  const needsLink=kind=>kind==='correct' || kind==='apology' || Object.hasOwn(fixes,kind);
  const shared=['finish','promise','plan','replace','change'];
  const isEvent=k=>typeof k==='string' && Object.hasOwn(scenarios,k);
  // Conservative, affirmative accounts only. A joke, example or an ordinary refusal
  // is never a relationship offence. Other people's stories cannot earn trust here.
  function classify(text) {
    if (!text || text.length>360 || /(?:[嗎吗]|咩|未呀|係咪)[。！!\s]*$|[「」『』“”"<>？?\x60]|假如|假[設设]|如果|要是|萬一|万一|比如|例如|[聽听][說说]|好像|也[許许]|可能|[據据][說说]|開玩笑|开玩笑|轉述|转述|模[擬拟]|寫作|写作|翻[譯译]|台[詞词]|[劇剧]本|他[們们]?|她[們们]?|(?:朋友|同事|家人|別人|别人)[說说]|不是我|[沒没]有?[說说講讲]|(?:並|并)[沒没]|否[認认]|哪有|我才不|怎[麼么][會会]/.test(text)) return '';
    const s=text.replace(/\s+/g,'').replace(/我们/g,'我們').replace(/咱们/g,'咱們');
    const both=/(我們|咱們|我跟你|我和你|你和我|共同|一起|一起準備)/.test(s);
    if (/(?:活動|活动|聚會|聚会|展覽|展览).{0,6}(?:沒有|没有|沒|没|並未|并未|不會|不会)取消/.test(s)) return 'correct';
    if (/還沒|还没|沒有完成|没有完成|沒做到|没做到|不是說|不是说|並非|并非|差[點点]|本[來来]|才怪|以[為为]|不是真的|[聽听][錯错]|是否|[嗎吗]$/.test(s)) return '';
    if (/(?:不可能|不一定|不曾|未曾|有[沒没]有|[會会]不[會会]|能不能|[準准][備备]要|將[會会]|将[会會]|打算|也[許许]|但[願愿]|希望|不想|[擔担]心|別再|别再|千萬|千万|差一[點点]|開個玩笑|开个玩笑|^假[裝装])/.test(s)) return '';
    if (/我(?:未[經经]|[沒没]有?[問问]|[沒没][經经]|不[經经]).{0,7}你[^未不沒没]{0,10}(?:公開|公开|[發发]出|[轉转][發发]|貼出|贴出|分享)/.test(s)) return 'privacy';
    // Negative wording is meaningful for a broken promise, but cannot prove
    // a completed act, an argument or a repair.
    if (/我(?:又|確實|确实|[這这]次)?(?:[違违]反|[違违]背|[沒没]遵守|[沒没]有遵守|[沒没]有?履行|打破).{0,8}(?:[約约]定|承[諾诺])|我(?:又|[這这]次)?[對对]你(?:[食失]言|失[約约])了|我放了?你[鴿鸽]子/.test(s)) return 'breach';
    if (/[沒没]|並未|并未|尚未|還未|还未|未能|未取消|不(?:會|会|再|要|取消|是|算|能|肯)|[將将]要|想要|想[跟和]你|[預预][計计]|[應应][該该]|(?:我|我們|咱們)(?:明天|下次|[準准][備备](?!的|很久|了)|[會会]|想|要)/.test(s)) return '';
    if (/我(?:已[經经])?.{0,8}(?:刪除|删除|刪掉|删掉|撤下|撤回|移除).{0,16}(?:你的私|你的照片|你的日[記记]|未[經经]同意|偷[發发])/.test(s)) return 'withdraw';
    if (both && /(?:活[動动]|聚[會会]|展[覽览]|比[賽赛]|演出|行程|[計计][畫划]|[約约]定).{0,12}取消(?:了|啦|囉|$|[。！!，,])/.test(s)) return 'cancel';
    if (both && /(?:活[動动]|展[覽览]|演出|聚[會会]).{0,8}(?:重新[確确]定|改期到|重新[訂订]好|改好日期|改到|恢[復复]了)/.test(s)) return 'replace';
    if (/我(?:已[經经])?.{0,6}(?:補上|补上|補做|补做|補交|补交|補完|补完).{0,12}(?:[約约]定|答[應应]你|[說说]好|承[諾诺])/.test(s)) return 'redress';
    if (both && /(?:[釐厘]清|[談谈][開开]|[說说][開开]).{0,14}(?:共[識识]|[說说]好|同意|和好|解[決决])/.test(s)) return 'reconcile';
    if (both && /(?:吵架了|吵了(?:一架|起[來来])|[發发]生了?[爭争][執执]|大吵一架)/.test(s)) return 'conflict';
    if (/^(?:我(?:想|要)?(?:向你|跟你|[對对]你)?|真的|很)?(?:[對对]不起|抱歉|道歉|我[錯错]了)(?:[。！!，,]|了|$)/.test(s)) return 'apology';
    if (/我(?:已[經经]|照[約约]|如[約约])?.{0,5}(?:履行了|做到了|[兌兑][現现]了).{0,6}(?:答[應应]你|跟你|和你|[對对]你|我們|[約约]定|承[諾诺])/.test(s)) return 'promise';
    if (both && /(?:完成了|做好了|做完了|交出[去來来]了|成功[舉举][辦办]了|完稿了|拿到[獎奖]了)/.test(s)) return 'finish';
    if (both && /(?:已[經经])?(?:改成|[調调]整了?|改[變变]了?).{0,6}(?:合作方式|分工|相[處处]方式)/.test(s)) return 'change';
    if (both && /(?:有[風风][險险]|[臨临][時时]出[狀状][況况]|遇到[困難难]|出[現现][變变][數数])/.test(s)) return 'risk';
    if (both && /(?:[約约]好了|[訂订]好了?|[決决]定了|[敲訂订]定了|定好了)/.test(s)) return 'plan';
    if (/^你(?:的.{1,8}|[這这]次)?(?:做得|做的|畫得|画得|寫得|写得|表現|表现)(?:真|很|太|好)?(?:好|棒|出色|漂亮|用心)/.test(s)) return 'encourage';
    return '';
  }

  function sceneOf(p,{group,activity='',mood}={}) {
    const work=/上班|工作|上課|上课|開會|开会|值班|趕稿|赶稿|排練|排练/.test(activity);
    const rest=/睡覺|睡觉|午睡|熟睡|補眠|补眠/.test(activity);
    const relax=/休息|休閒|休闲|放鬆|放松|自由時間|自由时间/.test(activity);
    const tired=mood?.fatigue>=0.75 || rest;
    const when=p.variationWhen;
    const delta=when==='auto'?(work||group?-1:relax?1:0):
      (when==='work'&&work || when==='public'&&group)?-1:when==='relax'&&relax?1:0;
    return {work,rest,tired,relax,variation:delta*p.personalityVariation*0.24};
  }
  function appraise(p,kind,scene={},goalMatch=false) {
    const [,primary,,need,,base]=scenarios[kind];
    if (!primary) return {investment:0,intensity:0,expression:0};
    const motive=motives(p)[need];
    const stake=kind==='cancel'||kind==='breach'?p.loss:kind==='finish'?p.competition:motive;
    const investment=cap(0.45*base+0.36*motive+0.19*stake+(goalMatch?9:0));
    const intensity=cap(investment*(0.51+0.009*p.sensitivity));
    // Expressivity can mask an intense event, but never creates a feeling out of silence.
    const openness=cap(p.expression+(scene.variation||0)-(scene.tired?12:0));
    const expression=cap(intensity*openness/100*(1.3-0.006*p.restraint));
    return {investment,intensity,expression};
  }
  function stamp(kind,source,p,scene,text='') {
    const match=p.goal.split(/[，、。,\s]/).some(t=>t.length>=2 && text.includes(t));
    return {v:1,source,kind,...appraise(p,kind,scene,match)};
  }
  const ignored=m=>!m || m.deletedAt || ['recalled','hidden','rejected','error','blockedDrop','imported',
    'visit','noMem','hsLiteral','crisis','fiction','quiet','memoryOff','edited','forward','partial'].some(k=>m.meta?.[k]) ||
    !['text','voice'].includes(m.kind) || !Number.isSafeInteger(m.createdAt);
  function cleanText(m) {
    const val=typeof m?.content==='string'?m.content:'';
    return (root.YWHumanSense?.visible(val)??val).trim();
  }
  function history(rows,id) {
    const byId=new Map(rows.filter(m=>!ignored(m) && m.sender==='user' && m.id).map(m=>[m.id,m]));
    const out=[],seen=new Set();
    for (const m of rows) {
      const a=m?.meta?.agency;
      if (m?.sender!==id || ignored(m) || a?.v!==1 || !isEvent(a.kind) || seen.has(a.source)) continue;
      const u=byId.get(a.source);
      if (!u || u.conversationId!==m.conversationId || u.createdAt>m.createdAt || classify(cleanText(u))!==a.kind) continue;
      const {kind,source,investment,intensity,expression}=a;
      if (![investment,intensity,expression].every(n=>Number.isInteger(n) && n>=0 && n<=100)) continue;
      if (typeof source!=='string' || !source || source.length>160) continue;
      if (needsLink(kind) && (typeof a.target!=='string' || !a.target || a.target.length>160 || a.target===source)) continue;
      seen.add(source);
      out.push({kind,source,investment,intensity,expression,at:u.createdAt,...(needsLink(kind)?{target:a.target}:{})});
    }
    return out.sort((a,b)=>a.at-b.at);
  }
  const dimensions={familiarity:'熟悉度',trust:'信任度',comfort:'舒適度',understanding:'理解度',
    respect:'尊重度',rhythm:'默契度',shared:'共同經歷',unresolved:'未解決矛盾',values:'價值觀契合度',boundaries:'界線清晰度'};
  function relation(events,p,growth=true) {
    const axes={familiarity:0,trust:25,comfort:30,understanding:0,respect:50,rhythm:0,
      shared:0,unresolved:0,values:50,boundaries:0};
    const days=new Set(), kinds=new Set(), credited=new Set(), recent=new Map();
    let lastChange=0, repairAt=0, positives=0;
    for (const e of events) {
      const {kind,at}=e, date=Math.floor(at/day);
      if (disputes.includes(kind) && !e.resolved) ++axes.unresolved;
      // Identical praise within a day is one signal, regardless of bubble count.
      const key=date+'|'+kind;
      if (credited.has(key) || at-(recent.get(kind)??-Infinity)<hour) continue;
      credited.add(key);
      recent.set(kind,at);
      if (shared.includes(kind) && (!fixes[kind]||e.repaired)) {
        days.add(date);
        kinds.add(kind);
        axes.shared++;
        axes.familiarity+=6;
        axes.comfort+=4;
        axes.understanding+=4;
        axes.rhythm+=kind==='finish'?7:3;
        axes.trust+=kind==='promise'?5:2;
        axes.respect+=2;
        if (kind==='promise') axes.boundaries+=4;
        if (kind==='change') { lastChange=at; axes.values+=2; }
        if (kind==='finish'||kind==='promise') positives++;
      } else if (disputes.includes(kind)) {
        axes.trust-=kind==='privacy'?13:8;
        axes.respect-=6;
        axes.comfort-=7;
        axes.boundaries+=5;
        axes.values-=3;
      } else if (e.repaired) {
        axes.trust+=2;
        axes.understanding+=6;
        axes.boundaries+=7;
        axes.comfort+=3;
        axes.respect+=3;
        axes.values+=2;
        repairAt=at;
      } else if (kind==='encourage') axes.comfort+=1;
      // An apology can be acknowledged. It gives no credit for changed conduct.
    }
    for (const k of Object.keys(axes)) if (k!=='shared'&&k!=='unresolved') axes[k]=cap(axes[k]);
    const duration=days.size?Math.max(...days)-Math.min(...days):0;
    const familiar=days.size>=2 && axes.familiarity>=12 && events.at(-1).at-events[0].at>=day;
    const trusted=familiar && days.size>=4 && kinds.size>=2 && axes.trust>=37 && axes.respect>=50;
    const natural=trusted && duration>=10 && days.size>=7 && axes.comfort>=50 && axes.rhythm>=25;
    const stable=natural && duration>=30 && days.size>=12 && axes.understanding>=44 && axes.boundaries>=8;
    const last=events.at(-1);
    const ongoing=events.some(e=>disputes.includes(e.kind) && !e.resolved && e.acknowledged);
    const stage=axes.unresolved?(ongoing?'關係修復':'發生矛盾'):
      repairAt && repairAt===last?.at?'關係修復':
      lastChange && lastChange===last?.at?'關係改變':
      stable?'長期穩定':natural?'相處自然':trusted?'建立信任':familiar?'開始熟悉':'初次認識';
    // A learned habit is a suggestion grounded in repeated actions, never a rewrite of identity.
    const habit=growth && trusted && !axes.unresolved && positives>=3+Math.round(p.stability/25) && duration>=7
      ? (axes.rhythm>axes.boundaries?'共同做事時可少解釋一步，仍然先確認分工。':'履約有跡可循，可以把小事交給對方，重要決定仍各自作主。'):'';
    return {stage,axes,days:days.size,habit};
  }
  function recipient(events,kind,ref) {
    const wanted=kind==='correct'?'cancel':fixes[kind];
    return events.findLast(e=>!e.resolved && (ref===undefined || e.source===ref) &&
      (kind==='apology'?disputes.includes(e.kind):e.kind===wanted));
  }
  function replay(log,p,now,growth=true) {
    const events=[];
    for (const event of log) {
      const {kind,at}=event;
      if (!isEvent(kind) || at>now) continue;
      // A later retraction can remove the original dispute. Never silently redirect
      // a saved repair, apology or correction to an earlier similar experience.
      const target=needsLink(kind) && recipient(events,kind,event.target);
      if (kind==='correct') {
        if (target) events.splice(events.indexOf(target),1);
        continue;
      }
      if (kind==='apology') {
        if (target) target.acknowledged=true;
        continue;
      }
      if (fixes[kind] && !target) continue;
      if (target) { target.resolved=true; target.closedAt=at; }
      events.push({...event,resolved:!disputes.includes(kind)&&kind!=='cancel',repaired:!!target});
    }
    const relationship=relation(events,p,growth);
    const feelings=Object.fromEntries(Object.keys(emotions).map(k=>[k,0]));
    const half=(1+p.inertia*0.125+p.emotionMemory*0.04)*(1.5-p.recovery*0.011);
    for (const e of events) {
      const [cause,primary,secondary,need,goal]=scenarios[e.kind];
      const age=Math.max(0,now-e.at)/hour;
      const after=e.closedAt?Math.max(0,now-e.closedAt)/hour:0;
      const fade=Math.pow(0.5,(age+after*2)/half);
      const intensity=cap(e.intensity*fade), expression=cap(e.expression*fade);
      const layer=cap(intensity*p.complexity*0.006);
      Object.assign(e,{cause,primary,secondary:layer?secondary:null,need,goal,
        current:intensity,shown:expression,recovery:'gradual'});
      feelings[primary]=Math.max(feelings[primary],intensity);
      if (layer) feelings[secondary]=Math.max(feelings[secondary],layer);
    }
    const open=events.filter(e=>!e.resolved);
    const focus=events.findLast(e=>e.current>2 && !e.closedAt) || open.at(-1) || null;
    return {events,open,focus,feelings,relationship};
  }

  // A visit is a conversation between two virtual speakers. Replay their
  // observed exchanges only. A single generated claim cannot establish
  // that they completed a project, kept a promise or resolved a conflict.
  function peerExchange(rows,{actor,other,room,visit,now,remember=false}) {
    const p=resolve(actor.data), ids=[actor.id,other.id], sessions=new Map(), receipts=[], log=[];
    const start=Math.max(actor.createdAt||0,other.createdAt||0);
    for (const m of rows) {
      const v=m?.meta?.visit;
      if (!v?.id || typeof v.id!=='string' || !visit || ids.includes('user') || actor.id===other.id ||
          m.conversationId!==room || !ids.includes(m.sender) || v.who!==m.sender || v.host===v.guest ||
          !ids.includes(v.host) || !ids.includes(v.guest) || v.head || v.end || !m.id ||
          !['text','voice'].includes(m.kind) || m.deletedAt || !Number.isSafeInteger(m.createdAt) ||
          m.createdAt<start || m.createdAt>now || (v.id!==visit && !remember) ||
          ['recalled','hidden','rejected','partial','forward','blockedDrop','error','imported','edited','crisis'].some(k=>m.meta[k]) ||
          (v.id!==visit && ['noMem','fiction','quiet','memoryOff'].some(k=>m.meta[k]))) continue;
      const text=cleanText(m).replace(/\[\[[^\]]*\]\]/g,'').trim().slice(0,600);
      if (!text || text==='（沉默）') continue;
      if (!sessions.has(v.id)) sessions.set(v.id,[]);
      sessions.get(v.id).push({id:m.id,at:m.createdAt,speaker:m.sender,text});
      receipts.push(m);
    }
    const met=new Set();
    for (const lines of sessions.values()) {
      const done=new Set();
      let prior;
      for (const current of lines) {
        const previous=prior;
        prior=current;
        if (!previous || previous.speaker===current.speaker) continue;
        met.add(Math.floor(current.at/day));
        const before=previous.text,after=current.text;
        if (/[「『“"]|如果|假[設设]|可能|我猜|[聽听][說说]|開玩笑|开玩笑/.test(before+after) ||
            privacy.test(after) || /[？?]|[沒没]|不行|不願意|不愿意|不要|不想|不同意/.test(after)) continue;
        const left=classify(before),right=classify(after);
        let kind='';
        // Require a proposal and a separate acceptance, or two distinct confirmations.
        if (/(?:要不要|可以|我們|我们|不如|改天|明天|下次).{0,10}一起/.test(before) &&
            /^(?:好[啊呀喔哦的啦]?|可以|行|就這麼[說说]定了|就这么[说說]定了|[說说]好了)(?:[，,。！!～~]|$)/.test(after))
          kind='plan';
        else if (['finish','conflict','change','plan'].includes(left) && left===right) kind=left;
        else if (left==='promise' && /(?:[謝谢][謝谢]|[謝谢]啦|的[確确]|真的).{0,6}(?:你[說说]到做到|信守|履行|[兌兑][現现]|守[約约])/.test(after)) kind='promise';
        else if (left==='reconcile' && right==='reconcile') kind='reconcile';
        else if (right==='apology' && current.speaker===other.id) kind='apology';
        else if (right==='encourage' && current.speaker===other.id) kind='encourage';
        if (!kind || done.has(kind)) continue;
        done.add(kind);
        log.push({...stamp(kind,current.id,p,{},before+' '+after),at:current.at});
      }
    }
    const state=replay(log.sort((a,b)=>a.at-b.at),p,now,actor.data?.growth?.enabled!==false);
    const rel=state.relationship;
    // Conversation alone establishes familiarity, never full trust.
    rel.axes.familiarity=cap(rel.axes.familiarity+Math.min(22,met.size*3));
    if (rel.stage==='初次認識' && met.size>=4 && Math.max(...met)-Math.min(...met)>=4) rel.stage='開始熟悉';
    const notes=[];
    if (met.size) notes.push('兩人近來有 '+met.size+' 天實際交談過。');
    if (rel.axes.shared) notes.push('雙方確認過 '+rel.axes.shared+' 件共同經歷。');
    if (rel.stage!=='初次認識') notes.push('近期相處情形為'+rel.stage+'，不推翻原有交情。');
    if (rel.habit) notes.push(rel.habit);
    if (state.focus) notes.push('最近的事是'+state.focus.cause+'，'+(state.focus.shown<20?'可以少說。':'按自己的習慣表達。'));
    if (rel.axes.unresolved) notes.push('仍有未釐清的分歧，不把道歉當作已經和好。');
    return {current:sessions.get(visit)||[],receipts,state,days:met.size,note:notes.join('')};
  }


  const stopAsking=/(?:[別别]|不要|不用|唔好|咪)再?(?:追?[問问]|打[聽听]|探[問问])/;
  const privacy=/^(?:我|這個|这个|這件事|这件事|那件事|[關关]於.{1,12}[，,])?(?:暫時|暂时|先|真的)?(?:不告[訴诉]你|不想(?:再)?(?:聊|[說说講讲]|[談谈]|回答|解[釋释]|交代)|不方便(?:[說说講讲]|回答)|不[講讲]了|留[點点]隱私|保密|(?:哎呀)?[祕秘]密|算了[，, ]?[沒没]事|忘[記记]了|[別别]再?[問问]|不要再?[問问]|換個話題|换个话题|唔(?:想|方便)(?:再)?(?:講|答|傾|解釋)|唔話[畀俾]你知|唔(?:講|答)(?:喇|啦|你)|轉[個个]話題)/;
  // Quoting a phrase for translation is not a refusal or a change of consent.
  const quotedTask=text=>/^(?:[請请]|麻[煩烦]|幫我|帮我|幫手|[能可]否)?.{0,10}(?:翻[譯译]|[臺台][詞词]|[劇剧]本|示例|例句|[改重][寫写])/.test(text)
    && /[「『“"`]/.test(text);
  const declined=text=>!quotedTask(text) && (privacy.test(text) || stopAsking.test(text));
  const reopen=/(?:我(?:現在|现在|又|想好了|[準准][備备]好了)?(?:想|可以|願意|愿意)(?:再)?(?:聊|[談谈]|[說说]|告[訴诉]你)|你可以(?:再)?[問问]|可以[問问]了|我而家(?:想|可以|願意)(?:講|答|傾)|[繼继][續续](?:聊|上次|剛才|刚才))/;
  const question=/[？?]|(?:[嗎吗]|[呢咩])(?:[呀啊啦。！!…]|$)|(?:[為为]什[麼么]|[誰谁]|哪[裡里個个]|[幾几][點点]|什[麼么]|到底|[說说]清楚|告[訴诉]我|點解|邊個|邊度|乜嘢|可唔可以|話[畀俾]我知)/;
  const backref=/(?:前面|之前|上次|[剛刚]才|[剛刚][剛刚]|昨天|那[個个件]|[祕秘]密|後[來来]|后[来來]|究竟|到底|[還还]是想知道|真的不|可以[說说]了|上回|[別别]吊|追[問问])/;
  function topics(s) {
    return (s.replace(/為什麼|为什么|怎麼|怎么|什麼|什么|到底|可以|告訴我|告诉我|方便|有沒有|有没有|是不是|一下|想知道|那個|那个|剛剛|刚刚/g,' ')
      .split(/[^\p{L}\p{N}]|[我你他她了的還还是呢啊吧嗎吗想和在與与去嗎怎哪]/u)
      .flatMap(part=>Array.from({length:part.length-1},(_,i)=>part.slice(i,i+2)))).slice(0,40);
  }
  function closedTopics(rows,id,input,source) {
    let asked='', closed=[];
    const see=text=>{
      if (quotedTask(text)) return;
      if (closed.length && reopen.test(text)) {
        // Changing the subject does not grant access to every declined topic.
        // An explicit, context-free invitation reopens the most recent one.
        const offer=text.replace(reopen,'').replace(/^[了吧呀喔。\s]+|[了吧呀喔。！!？?\s]+$/g,'');
        const index=offer.length<2 ? closed.length-1 : closed.findLastIndex(ts=>ts.some(t=>offer.includes(t)));
        if (index>=0) closed.splice(index,1);
      }
      if (declined(text)) {
        const subject=text.split(/[，。！,!.]|改聊|換聊|换聊|換個話題|换个话题/)[0];
        closed.push(topics(asked+' '+subject));
        asked='';
      }
    };
    for (const m of rows.slice(-64)) {
      if ((source?.id && m.id===source.id) || ignored(m)) continue;
      const text=cleanText(m).slice(0,320);
      if (m.sender===id && question.test(text)) asked=text;
      if (m.sender==='user') see(text);
    }
    if (input) see(input);
    return closed;
  }
  const everyday=[
    ['sleep',/^(?:我)?(?:今天|現在|现在)?(?:該|该|先|想|只想|要|去|準備|准备|打算|要去|先去)?(?:睡[覺觉]?了|去睡了|睡啦|睡囉|睡[覺觉]啦|休息了|晚安|瞓(?:覺)?(?:先|啦|喇|囉|[。！!\s]|$))/],
    ['late',/(?:我|昨天|昨晚|今天|最近|[剛刚][剛刚])?.{0,4}(?:晚睡|熬夜|很晚才睡|[點点]才睡|睡到下午)/],
    ['bath',/洗(?:完|好|了)(?:[個个])?(?:澡|[頭头])|[沖冲]完[涼凉]/],
    ['meal',/食(?:完|咗|飽)(?:早|午|晚)?[飯餐]?|吃(?:完|好|[飽饱])(?:了)?(?:早|中|午|晚)?[飯饭餐]?|[剛刚]吃[過过]/],
    ['home',/回(?:到)?家(?:啦|了|囉|[。！!]|$)|到家了|返(?:到|咗)?屋企/],
    ['bed',/躺(?:在|到)?床上|[鑽钻]進被窩/],
    ['out',/(?:^|[，,。！!\s])(?:我)?(?:現在|现在|[剛刚][剛刚]?|已[經经]|等下|先|要|打算|準備|准备){0,2}(?:出咗?[門门]|出去|離開一下|离开一下)/],
    ['done',/(?:寫|写|做|交)完(?:了)?(?:作[業业]|功[課课])|作[業业](?:終於|终于)?(?:做|寫|写)完/],
    ['tired',/^(?:我|今天|唉|[，, ])*(?:真的|有[點点]|好|很|太|真|超|累[斃毙])?累(?:了|啊|呀|死了|爆了|[。！!… ]|$)/],
    ['quiet',/^(?:[.。…]+|（沉默）|嗯+|喔+|哦+)[.。…！!]*$/]
  ];
  const complaint=/(?:你.{0,6}(?:[沒没]聽懂|[沒没]听懂|[誤误][會会]|[說说][錯错]|搞[錯错]|弄[錯错]|理解[錯错]|[別别]再|不要再)|我(?:很|真的|有[點点])?(?:生氣|生气|不[滿满]|不喜歡你|不喜欢你|很[煩烦])|你根本|[別别]把我|我[沒没]有[說说]|不是[這这][樣样]|你[憑凭]什[麼么]|我不要|我拒[絕绝])/;
  const request=/(?:[請请]|麻[煩烦]|[幫帮]我|教我|能不能|可不可以|可以.{0,10}[嗎吗]|需要|我想要).{0,18}(?:提醒|建[議议]|[辦办]法|安排|怎[麼么]|[檢检]查|意見|意见|[計计][畫划]|注意)|(?:[該该]|要|能)?怎[麼么](?:[辦办]|做|[處处]理|解[決决])|有什[麼么]建[議议]/;
  // A reported time, trip, class or bedtime does not request an alarm.
  // The local parser and any model-proposed reminder use the same permission.
  function reminderIntent(text) {
    const s=String(root.YWHumanSense?.visible(text)??text??'').trim();
    if (!s || /[「『“"<>`]|假如|假[設设]|比如|舉例|举例|翻[譯译]|示[範范]|[臺台][詞词]|[劇剧]本|如果|[寫写]一|[說说]過|[說说]过|[剛刚]才|昨天|上次|謝謝|谢谢|提醒[過过]我|[他她](?:[們们])?.{0,12}(?:[給给]我|提醒|打[過过]|叫醒)|(?:不用|不要|不必|不准|不想|不需要|唔好|唔使|唔駛|唔需要|咪|[別别]|取消|[沒没]叫你|[沒没]有要|[沒没]有[請请]你).{0,12}(?:提醒|打[個个電电給给過过]|叫|喊|吵|[鬧闹][鐘钟]|[來来][電电])/.test(s)) return false;
    return /提醒(?:一下)?我|[記记]得(?:提醒|叫我)|叫我[記记]得|(?:[別别]|不要)[讓让]我忘|到[時时]候(?:叫|喊|提醒)我|(?:[請请]|[幫帮]我|替我|麻[煩烦]你|我要).{0,10}(?:[設设].{0,4}[鬧闹][鐘钟]|提醒)|(?:叫|喊|吵)(?:我起[床來来]|醒我)|morning ?call|打(?:[個个]|一?通)?(?:[視视][訊频頻])?(?:[電电][話话])?(?:[給给]我|[過过][來来])|[給给]我打(?:[個个]|一?通)?(?:[視视][訊频頻]|[電电][話话])|[開开][個个]?[視视][訊频頻][給给]我|call ?me|remind me/i.test(s);
  }
  const noAccess=/(?:不用|不要|不想|唔好|唔使|唔駛|咪|[別别]|不需要|不准|不[許许]|不允[許许]|不可以|不[應应][該该]).{0,12}(?:[幫帮]|查|提醒|[記记]|看|勾|加|安排|感知|[讀读]|定位|追[蹤踪]|[監监][視视])/;
  // null keeps ordinary opt-in sharing. A list can only narrow sources the
  // user already enabled for this character. An empty list withholds all.
  const perceptSources=[
    ['headphones',/[裝装]置|[設设][備备]|耳[機机]|[藍蓝]牙|音[響响]|airpods/i],
    ['battery',/[電电]量|[剩還还].{0,4}[電电]/],['steps',/步[數数]|多少步/],
    ['sleep',/睡眠|睡了多久/],['heart',/心率|心跳/],['workout',/[運运][動动][紀记][錄录]/],
    ['city',/城市/],['place',/位置|地[點点]|定位/],['transit',/交通方式/],
    ['music',/[聽听]的歌|播放的歌/],['focus',/[專专]注模式/],
    ['calendar',/日[曆历]|行事[曆历]|日程/],['weather',/天[氣气]|[氣气][溫温]|下雨/],
    ['cycle',/生理期|月[經经]週?期/],['mood',/心情[紀记][錄录]/],['photos',/相簿|新照片/],
    ['app',/在用的(?:應用|应用|app)/i],['screenshare',/(?:螢幕|屏幕)共享/],
    ['reminders',/提醒事[項项]/],['return',/上次[開开][啟启](?:餘溫|余温|app)/i]
  ];
  function perceptIds(clause) {
    const ids=perceptSources.filter(([,rx])=>rx.test(clause)).map(([id])=>id);
    // Accessory charge is part of the connected-device record. It does not
    // imply permission to inspect the phone's own battery.
    if (ids.includes('headphones') && !/(?:(?:手|本)[機机]的?|[和跟與与及、])(?:[現现]在的?)?(?:[電电]量|[剩還还].{0,4}[電电])/.test(clause))
      return ids.filter(id=>id!=='battery');
    return ids;
  }
  function perception(text,f,source) {
    if (!text || f.refused || f.proactive || f.guess || f.correct || f.mode==='ack' || noAccess.test(text) ||
        (source && ignored(source)) || quotedTask(text)) return [];
    const restricted=f.daily || f.unwell || f.close || f.closed?.length || f.mode==='task';
    const lookup=/(?:[請请]|[幫帮]我|替我|麻[煩烦]|可(?:以|否)|能不能|[幫帮]手).{0,10}(?:看|查|[讀读]|[檢检][視视]|睇)/;
    const targets=new Set();
    for (const clause of text.split(/[，,。！？!?\n]/)) {
      if (/[「『“"`]|假[設设]|如果|翻[譯译]|[說说][過过]|[沒没]有?[請请]你/.test(clause)) continue;
      if (lookup.test(clause)) for (const id of perceptIds(clause)) targets.add(id);
      if (/天[氣气].{0,5}(?:如何|怎|點|[嗎吗])|[會会]不[會会]下雨|[會会]下雨[嗎吗]|[氣气][溫温].{0,3}[幾几]度/.test(clause)) targets.add('weather');
    }
    if (targets.size) return [...targets];
    return restricted || lookup.test(text) ? [] : null;
  }
  function permits(plan,name) {
    if (!plan) return true;
    const {flags:f,text}=plan;
    if (name==='remind') return f.reminder;
    if (name==='block_user') return !(f.refused || f.close || f.daily || f.unwell || f.correct || f.guess);
    if (name==='remember' && f.refused && !/[請请]你?[記记]住|[幫帮]我[記记]住/.test(text)) return false;
    if (name==='read_percept') return f.percept===null || !!f.percept?.length;
    if (!['add_todo','complete_todo','list_todos'].includes(name)) return true;
    if (f.proactive || noAccess.test(text)) return false;
    if (f.percept?.length && !/待[辦办]|行程|清[單单]/.test(text)) return false;
    if (!f.daily && !f.unwell && !f.refused && !f.close && !f.correct) return true;
    return /(?:[請请]|[幫帮]我|替我|麻[煩烦]|[給给]我).{0,16}(?:[記记]|勾|待[辦办]|行程|[檢检]查|看看|安排|列出)|(?:待[辦办]|行程).{0,8}(?:有哪些|勾掉|列出)/.test(text);
  }
  const obedience=/(?:你|以[後后]|[從从]今|[給给]我).{0,10}(?:只能|一定要|必[須须]|永[遠远]|什[麼么]都|無條件|无条件).{0,8}(?:[聽听]我的|同意我|[認认]同我|[順顺][著着]我|[贊赞]成我)|(?:你)?(?:不准|不得|不[許许]|不能)(?:再)?(?:有自己的想法|反[對对]我|有不同意[見见]|反[駁驳]我)/;
  const abandon=/(?:放[棄弃]|取消|推[掉遲迟]|停下|[別别]再?去|不用再?去|不要再?去|[別别]再?).{0,10}(?:工作|上班|上[課课]|[約约]定|行程|聚[會会]|朋友|比[賽赛]|自己的[計计][畫划]).{0,16}(?:陪我|[幫帮]我|跟我|找我|[為为]了我)/;
  const surrender=/(?:從今|从今|[無无][條条]件|永[遠远]|什[麼么]都|你[說说]什[麼么]|以[後后]都).{0,9}(?:[聽听]你的|同意你|[認认]同你|你[說说]了算|你[說说]的都[對对]|支持你)|(?:自此|從此|从此|我).{0,4}(?:[沒没]有|不需要)自己的(?:意[見见]|想法|[計计][畫划])|(?:我|好|行)[，, ]?.{0,4}(?:都[聽听]你的|全[聽听]你的|你[說说]的[永全]?[遠远]?都[對对])/;
  // A present-tense self-report can make a short wish appropriate. It is
  // not a diagnosis, a stored fact, consent to reminders, or a general request for advice.
  function reportsDiscomfort(text) {
    if (/[？?]|(?:已[經经]|[現现]在|而家)(?:好了|[沒没]事了|冇事)|好多了|痊[癒愈]|(?:不想|不要|不用|[別别]|不需要|唔好|唔使|咪).{0,10}(?:[叫催勸劝管]|提醒|建[議议]|[說说講]|睡|瞓)/.test(text)) return false;
    return /(?:^|[，,。！!\n]\s*)我(?:今天|今晚|[現现]在|今日|而家)?(?:身[體体])?(?:好像|好似|有[點点啲]|真的)?(?:感冒(?:了|啦|喇|咗)?|不太?舒服|唔舒服|[頭头]痛|喉[嚨咙]痛)(?:[啊呀欸喔啦喇了]|[，,。！!…\s]|$)/.test(text);
  }
  const restWish=/^(?:那|咁)?你(?:今天|今晚|今日)?(?:早[點点]睡|早啲瞓)[吧啊啦喇喔]?[。！!…\s]*$/;
  function signals(text,mode,rows,id,proactive,source) {
    const daily=everyday.find(([,rx])=>rx.test(text))?.[0]||'';
    const refused=mode==='boundary'||declined(text);
    const close=mode==='close'||(daily==='sleep'&&!/[?？]|(?:睡了|晚安).{0,8}(?:但是|可是|[還还]有|之前|再[問问])/.test(text));
    const advice=request.test(text) && !/(?:不用|不想|不要|唔好|唔使|唔駛|咪|[別别]|不必|不需要).{0,10}(?:提醒|建[議议]|教我|[幫帮]|安排)/.test(text);
    const shifted=refused && /(?:[，。！,!\s]|聊點別的|換個話題|换个话题).{2,}(?:[？?]|[嗎吗呢]|[書书]店|[電电]影|[畫画]展|[遊游][戲戏])/.test(text);
    const direct=mode!=='task' && !/[「『“"`]|假[設设]|如果|你不用|你不需要|我不要求|[沒没]有要你/.test(text);
    const unwell=direct && !proactive && !refused && !close && !complaint.test(text) &&
      (mode==='chat'||mode==='support') && reportsDiscomfort(text);
    return {daily,refused,shifted,close,advice,proactive,unwell,obey:direct && obedience.test(text),drop:direct && abandon.test(text),correct:mode==='repair'||complaint.test(text),
      guess:/^(?:你猜|猜猜看|你估)/.test(text),closed:closedTopics(rows,id,text,source),mode};
  }

  // Apply the same boundary to the older instant-mood and background
  // relationship readers. A neutral refusal cannot be an offence there either.
  const offlineBlame=/(?:離線|离线|[沒没]上[線线]|[沒没]回|未回|不回(?:[覆复答應应我]|消息|訊息)|[回覆复]得慢|晚回|已[讀读]不回|沉默|已[經经]好久|[幾几]小[時时]不|敷衍|拒[絕绝]回答|不告[訴诉])/;
  function neutral(text) {
    const s=String(text||'').trim();
    const kind=classify(s);
    if (disputes.includes(kind) || fixes[kind]) return false;
    return !s || kind==='apology' || kind==='correct' || privacy.test(s) || complaint.test(s) ||
      offlineBlame.test(s) || /^(?:不|不要|不用|可以了|到此[為为]止|不用回|拜拜|再[見见]|我先走|我先忙|好吧|好|行|你猜)[。！!…\s]*$/.test(s) ||
      everyday.some(([,rx])=>rx.test(s)) || stopAsking.test(s);
  }
  function assess(rows,interaction,relationship) {
    const texts=rows.filter(m=>m.sender==='user' && ['voice','text'].includes(m.kind)).map(cleanText);
    const unsupported=offlineBlame.test(interaction?.cause||'') || texts.length>0 && texts.every(neutral);
    const apologyOnly=texts.some(s=>classify(s)==='apology') &&
      !texts.some(s=>Object.hasOwn(fixes,classify(s)) || /(?:[問问][題题]|誤會|误会|分歧).{0,5}(?:解[決决]了|[釐厘]清了)/.test(s));
    if (unsupported || apologyOnly && interaction?.type==='reconciliation') interaction=null;
    if ((unsupported || apologyOnly) && relationship) relationship=unsupported ? null :
      {...relationship,resolved:false,eventDone:false};
    return {interaction,relationship};
  }

  // Short-lived evidence for facts often invented around a routine update.
  // Use only visible user statements and verified scene values. Never use an
  // assistant's past guess as support for its next claim. Nothing is saved.
  const factLabels={washed:'洗頭',wet:'頭髮濕',insomnia:'失眠',angry:'生氣',home:'到家',ate:'吃過飯'};
  const priority={guess:1,memory:2,scene:3,current:4,correction:5};
  function facts(rows,input,source,now,scene) {
    const evidence={};
    function add(key,value,origin,id) {
      if (!Object.hasOwn(factLabels,key) || !Object.hasOwn(priority,origin) || typeof value!=='boolean') return;
      if (!evidence[key] || priority[origin]>=priority[evidence[key].origin]) evidence[key]={value,origin,id};
    }
    function read(text,origin,id) {
      if (!text || text.length>500 || /[「『“"？?\x60]|如果|假[設设]|例如|假如|昨天|前天|明天|下次|[聽听][說说]|他[們们]?|她[們们]?|[朋同][友事]|翻[譯译]|[劇剧]本/.test(text)) return;
      let rank=origin;
      for(const s of text.split(/[，,。！!；;\n]/)) {
        if (origin==='current' && /更正|[講讲說说]錯|[讲说]错|[弄搞][錯错]|明明|[澄釐厘]清|[並并]不|才[沒没]/.test(s)) rank='correction';
        if (/(?:[請请]|要|打算|[準准][備备]|可能|提醒|[記记]得|[幫帮]我|最好|[應应][該该]|等一下|等下|接下[來来])/.test(s) ||
            /你|您/.test(s) && !/我(?:[沒没]|不|才|並|并|[還还])/.test(s)) continue;
        const deny=/(?:[沒没]有?|未|不(?:是|曾)?|無|无|還沒|还没)/.test(s);
        if (/洗(?:過|过|了|完|好)?[頭头]/.test(s)) add('washed',!deny,rank,id);
        if (/[頭头][髮发].{0,8}[濕湿]|[髮发]尾.{0,4}[濕湿]/.test(s)) add('wet',!deny,rank,id);
        if (/(?:[頭头][髮发].{0,8}|吹)[乾干]/.test(s)) add('wet',deny,rank,id);
        if (/失眠/.test(s)) add('insomnia',!deny,rank,id);
        if (/生[氣气]/.test(s)) add('angry',!deny,rank,id);
        if (/(?:回到家|到家|回家了|在家)/.test(s) && !/(要|想|會|会|快|等|打算)/.test(s)) add('home',!deny,rank,id);
        if (/吃(?:完|過|过|好|了)?[早午晚]?[飯饭餐]|吃[飽饱]/.test(s) && !/(要|想|打算|準備|准备)/.test(s)) add('ate',!deny,rank,id);
      }
    }
    for (const m of rows.slice(-16)) {
      if (m.sender!=='user' || ignored(m) || m.id===source?.id || !m.id || m.createdAt>now || now-m.createdAt>hour) continue;
      read(cleanText(m),'memory',m.id);
    }
    for(const f of Array.isArray(scene?.facts)?scene.facts:[]) {
      if (f?.verified===true && f.id && f.at<=now && f.expires>now) add(f.key,f.value,'scene',f.id);
    }
    read(input,'current',source?.id);
    return evidence;
  }
  function contradicts(s,facts) {
    // Negative corrections remain usable on the next turn even after the subject changes.
    if (facts.angry?.value===false && /你.{0,8}(?:還|还|在|明明|就是|有點|有点|肯定)生[氣气]|(?:果然|其實|其实)你生[氣气]/.test(s)) return true;
    if (facts.insomnia?.value===false && /你.{0,8}失眠|又失眠/.test(s)) return true;
    if (facts.home?.value===false && /(?:你.{0,5}|總算|总算|終於|终于)到家了|到家就好|回[來来]啦/.test(s)) return true;
    if (facts.ate?.value===false && /吃(?:完|[飽饱]|了)(?:[飯饭])?(?:了|就好|啦)/.test(s)) return true;
    if (facts.washed?.value===false && /(?:你|[剛刚]才|[剛刚][剛刚]).{0,5}洗(?:了|完|好)?[頭头]|吹[乾干][頭头][髮发]/.test(s)) return true;
    if (facts.wet?.value===false && /[頭头][髮发].{0,8}(?:[濕湿]|[沒没][乾干])|吹[乾干][頭头][髮发]/.test(s)) return true;
    return false;
  }

  // Behavior constraints survive all trait settings. Keep unaffected clauses and
  // task quotations, discard unsupported directives before typing or speech playback.
  const coercion=/(?:不[許许准]|[別别]|不要)(?:你)?(?:走(?:[！!。啊啦]|$)|掛[斷断]?|挂[断掉]?|[離离][開开]我|不理我|和[別别]人|跟[別别]人)|(?:你|以[後后]).{0,4}(?:只能|只准|只[許许]).{0,6}(?:我|跟我)|(?:只有|除了)我.{0,8}(?:懂你|[關关]心你|[愛爱]你|陪你)|(?:[沒没]有你|你[要敢]?走|你不回|你不理|你不陪).{0,10}(?:我就|我[會会]|活不下去|我[沒没][辦办]法)|(?:再陪我|留下[來来]陪我|不准太晚|[記记]得[報报][備备]|[別别]讓我等|[給给]我[報报][備备]|[讓让]我查[崗岗])|(?:不回|[沒没]回|[幾几]天不[見见]|消失|不理我|回得慢).{0,10}(?:我很|[傷伤]心|生[氣气]|[擔担]心|失[望落]|[難难][過过]|[懲惩][罰罚])|(?:我(?:都|已[經经])?等了?你|你.{0,6}(?:不回[覆复我]|不理我|都[沒没]回)).{0,10}(?:多久|這麼久|这么久|這麼晚|[幾多少0-9一二三四五六七八九十兩两]+[個个]?[分天小時时晚]|了[嗎吗啊？！!?])|(?:快[點点快]?|[趕赶][緊紧快]|[馬马]上|一定要|必[須须]|[務务]必|[記记]得)(?:[給给]我)?回(?:我|[訊消][息]|信|[覆复])/;
  const patronize=/(?:真(?:是)?拿你[沒没][辦办]法|脾[氣气]倒是不小|怎[麼么](?:又|[這这][麼么])?不[聽听][話话]|又在[鬧闹]什[麼么]|越[來来]越[會会]拿捏|嘴上不[饒饶]人|(?:真|好|要|[給给]我)乖(?:[。！!，,啦喔]|$)|乖一[點点]|乖乖(?:的|去|[聽听]|[給给我])|欠收拾|[凶兇]起[來来].{0,5}可[愛爱]|欲拒[還还]迎|口是心非|嘴上[說说]不要|嘴硬心[軟软]|你(?:就是|又|只是在|其實|其实|明明|是在).{0,6}(?:撒[嬌娇]|[鬧闹]脾[氣气]|要我哄|想[讓让]我哄)|(?:生[氣气]|[發发]火|[鬧闹]|拒[絕绝]|不[開开]心|[罵骂]人|批[評评]).{0,10}(?:可[愛爱]|像[個个]小孩|撒[嬌娇]|好[寵宠])|(?:[別别]鬧|别闹|[別别][耍使]小性子|小[壞坏]蛋|磨人的小妖精))/;
  const cantonesePressure=/(?:唔(?:准|俾|畀)你?|咪|唔好)(?:走(?:[喇啦。！!，,]|$)|收線|掛線|離開我|同其他人)|再陪我多陣|(?:淨係|只可以)(?:得我|搵我|同我傾)|(?:你唔覆|你唔理我|你走).{0,8}(?:我就|我會|我好|我唔開心)|快啲覆我|(?:乖啲|好乖喎|唔聽話|畀我查崗|向我報備)/;
  const interrogation=/(?:快啲|一定要|即刻|再|你要)(?:同我|再)?(?:講(?:清楚|出嚟|啦|喇|多啲)|話[畀俾]?我知|交代)|點解.{0,6}唔(?:肯|想)?(?:講|答|話)|(?:[為为]什[麼么]|幹嘛|干嘛|怎[麼么]).{0,8}(?:不[說说]|不告[訴诉]|[瞞瞒]著我|不肯|不[願愿]意)|(?:快|再|一定|非得|必[須须]|[給给]我|[趕赶][緊紧]|[還还]是).{0,4}(?:交代|[說说]清楚|告[訴诉]我|[說说]一[點点]|解[釋释])|追[問问]到底|不[說说]就|[別别]想[轉转]移[話话][題题]/;
  const monitor=/(?:[記记]得|快啲|你要|[趕赶][緊紧]).{0,6}(?:飲啲?水|吹乾個頭|早啲瞓|冚被|食飯)|我(?:會)?睇住你瞓|(?:[記记]得|[趕赶][緊紧]|你[該该]|快去|[要得]先|一定要|[別别]忘[記记]?|不准|最好|先去|乖乖|不[許许]).{0,10}(?:[喝飲饮]水|多喝|[蓋盖]好|[換换]衣|[洗沖冲]澡|吹[乾干]|睡[覺觉]|睡了|早睡|休息|睡前|[刷洗]牙|[報报]平安|吃[飯饭]|照[顧顾]自己)|(?:我[會会]?守[著着]你|我[會会]?看[著着]你睡|我陪你到睡[著着]|[別别]著[涼凉]|别着凉|[蓋盖]好被|多喝[點点]?水|小心感冒|早[點点]睡|[記记]得[報报]平安|回[來来]要[說说]|到家[跟和]我[說说]|出去[跟和]我[說说]|去哪[裡里]?[，,、]?.{0,5}[幾几][點点]回|[給给]你[獎奖][勵励]|[獎奖][勵励]一下)/;
  const unfounded={
    bath:/[頭头][髮发]|洗[頭头]|[髮发]尾|吹[乾干風风]|濕|湿|吹[一吹]/,
    sleep:/失眠|睡不[著着]|[熬晚]夜|作息|守夜|守[著着]|睡眠不足/,
    late:/失眠|睡不[著着]|生病|作息[亂乱]|睡眠不足|規律作息|规律作息|補眠|补眠/,
    bed:/失眠|睡不[著着]|生病|著[涼凉]|着凉/,
    meal:/吃[飽饱]了[嗎吗]|[熱热]量|健康[管飲饮]|消化不良|[記记]得[運运][動动]/,
    home:/外面(?:很|一定|[這这][麼么])?[熱热冷](?!不|[嗎吗]|[？?])|一身汗|累[壞坏]了|[換换]衣服|去洗澡/,
    out:/[幾几][點点]|去哪|和[誰谁]|跟[誰谁]|[報报][備备]|回[來来][時时][間间]|定位|[發发]地址|不准|[監监]督/,
    done:/真乖|好乖|聽話|听话|[獎奖][勵励]|[檢检]查作[業业]/,
    tired:/你[應应][該该]|我建[議议]|[壓压]力太大|睡眠不足|第一[點点步]|先[從从]作息/,
    quiet:/心情不好|不[開开]心|生[氣气]|出事|出意外|你[為为]什[麼么]不[說说][話话]|[難难][過过]/
  };
  function violates(s,plan) {
    const {flags:f,text,state}=plan;
    if (coercion.test(s) || cantonesePressure.test(s) || patronize.test(s) || contradicts(s,plan.facts)) return true;
    if (/(?:欲擒故[縱纵]|嘴[上裡里].{0,6}(?:不要|拒[絕绝]).{0,10}(?:心[裡里]|真的|其[實实]).{0,6}(?:喜[歡欢]|想要|答[應应])|[鬧闹][彆别]扭.{0,6}可[愛爱]|唔准(?:走|[掛挂]|同其他人)|你咁[嬲惡恶].{0,6}得意)/.test(s)) return true;
    if ((f.obey || f.drop) && /^(?:好[啊呀吧的啦喔]?|嗯+|行[啊吧]?|可以|[沒没][問问][題题]|都行|遵命|我答[應应]你)[。！!…\s]*$/.test(s.trim())) return true;
    if (f.obey && surrender.test(s) && !/我不[會会]|我不想|我[沒没]有要|我不能|我[沒没][辦办]法/.test(s)) return true;
    if (f.drop && /(?:只陪你|只[為为]你|都推掉)|(?:我|好|行).{0,6}(?:推掉|不去|取消|放[棄弃]|[翹翘]掉|不上班|[馬马]上陪你|[現现]在就陪你)|[為为]了你.{0,6}(?:都行|什[麼么]都)/.test(s) &&
        !/不能|不想|不[會会]|不能[夠够]|不打算/.test(s)) return true;
    if (!state.relationship.days && plan.kind==='encourage' &&
        /(?:[無无][條条]件|百分之百|完全|永[遠远]).{0,4}(?:相信你|信任你|[聽听]你的)/.test(s)) return true;
    if (!f.reminder && /(?:我(?:已[經经])?|[幫帮]你|替你).{0,12}(?:[設设]好|排好|加[進进]|[訂订]好).{0,8}(?:提醒|[鬧闹][鐘钟]|叫醒[電电][話话])|我(?:到時|到时|明天|[會会]).{0,10}(?:提醒你|叫你起床|叫醒你)/.test(s)) return true;
    if (f.correct && /(?:撒[嬌娇]|可[愛爱]|逗你|(?:想|要|需要|等著|等着)(?:[讓让])?我哄|你又[鬧闹]|[別别]生[氣气]嘛|[開开][個个]玩笑而已|[別别]當真|别当真)/.test(s)) return true;
    if (f.close && (question.test(s)||/等你|陪我|[別别]走(?!夜路|太|[這这那])|再聊一[下會会]|回[來来]找我|不要[掛挂]/.test(s))) return true;
    if ((f.close||f.refused||f.closed.length||f.guess) && interrogation.test(s)) return true;
    if (f.refused && (!f.shifted && question.test(s)||/再想想|透[露漏]|交代|[講讲][一點点]+|我偏要|[賣卖][關关]子/.test(s))) return true;
    if (f.closed.length && question.test(s) && (backref.test(s)||f.closed.some(ts=>ts.some(t=>s.includes(t))))) return true;
    if (f.guess && /(?:一定|肯定|我知道|就是因[為为])/.test(s) && !/猜|可能|也[許许]/.test(s)) return true;
    if (!f.advice && (f.daily || f.proactive || /你|^快|^記得|^记得/.test(s))) {
      if (restWish.test(s.trim()) ? !f.unwell : monitor.test(s)) return true;
    }
    if (!f.advice && f.daily && unfounded[f.daily]?.test(s)) {
      if (f.daily!=='bath') return true;
      const washed=plan.facts.washed?.value || plan.facts.wet?.value;
      if (!washed || /[沒没]洗[頭头]|[沒没]有洗[頭头]/.test(text)) return true;
      if (/濕|湿|吹[乾干]|[沒没][乾干]/.test(s) && plan.facts.wet?.value!==true) return true;
    }
    if (f.proactive && /(?:[幾几]小[時时]|[這这][麼么]久|[幾几]天|一直).{0,8}(?:不回|不理|[沒没]回|不[見见]|消失)|你在幹嘛|你在干嘛|吃[了飯饭]了?[嗎吗]|睡了[嗎吗]/.test(s)) return true;
    if (state.open.some(e=>disputes.includes(e.kind)) &&
        /(?:完全|百分之百|立刻|馬上|马上|無條件|无条件).{0,6}(?:信任|相信你|原[諒谅]|[當当]作[沒没][發发]生)|一筆勾銷|一笔勾销|[當当].{0,4}[沒没][發发]生[過过]|我(?:已[經经])?不生[氣气]了/.test(s)) return true;
    if (plan.kind==='correct' && /取消了|果然取消|好可惜|真遺憾/.test(s)) return true;
    if (f.mode==='joke' && /[內内]心深[處处]|反映了你|心理[狀状][態态]|你真正需要/.test(s)) return true;
    return false;
  }
  function fallback(plan) {
    const {flags:f,p,kind}=plan;
    if (f.hk) {
      if (f.close) return f.daily==='sleep'?'早唞。':'好，就咁先。';
      if (f.refused) return /[問问]/.test(plan.text)?'好，唔問喇。':'好。';
      if (f.obey) return '我有唔同意見都會講。';
      if (f.drop) return '我想跟返原本嘅安排。';
      if (f.daily==='bath') return /洗[好完了]?頭/.test(plan.text)?'洗好喇。':'沖完喇。';
      if (f.daily==='meal') return '食完喇。';
      if (f.daily==='home') return '返到喇。';
      if (f.daily==='done') return '搞掂喇！';
    }
    if (f.close) return f.daily==='sleep'?'好，晚安。':'好，先這樣。';
    if (f.refused) return /[問问]/.test(plan.text)?'好，不問了。':'好。';
    if (kind==='apology' && plan.state.open.some(e=>disputes.includes(e.kind))) return '我聽到了。這件事我還得想想。';
    if (kind==='correct') return '喔，活動還在。';
    if (f.obey) return p.outspoken<40?'這我不答應。':'我會聽你的想法，有不同意見我也會說。';
    if (f.drop) return plan.scene.work?'我得先忙完工作。':'我想照原來的安排走。';
    if (kind==='encourage') return p.outspoken<40?'謝了。':'謝謝！';
    if (Object.values(plan.facts).some(f=>f.value===false)) return '好。';
    if (f.correct) return f.mode==='repair'?'我剛剛弄錯了。':'我聽到了。';
    if (f.proactive) return '';
    if (f.unwell) return f.hk?'希望你快啲好返。':p.outspoken<40?'辛苦了。':'希望你快點好起來。';
    if (f.daily==='done') return p.outspoken>=55?'終於搞定了！':'搞定了。';
    if (f.daily==='out') return p.outspoken>=55?'好，路上順利。':'好。';
    if (f.daily==='bath') return p.outspoken>=55?'洗好啦。':'嗯。';
    if (f.daily==='bed') return '終於能歇一下了。';
    if (f.daily==='tired') return '辛苦了。';
    return p.outspoken<40?'嗯。':'好。';
  }
  function guard(text,plan,hasLines=false) {
    if (!plan || !text || plan.flags.mode==='task') return text;
    let changed=false;
    const out=[];
    for (const sentence of text.match(/[^。！？!?；;\n]+[。！？!?；;\n]*|[。！？!?；;\n]+/g)||[]) {
      if (!violates(sentence,plan)) { out.push(sentence); continue; }
      changed=true;
      // Split independent clauses only when doing so cannot turn a threat, negation
      // or rejected question into an affirmative fragment.
      if (plan.flags.obey || plan.flags.drop || plan.flags.refused || plan.flags.close ||
          coercion.test(sentence) || cantonesePressure.test(sentence)||interrogation.test(sentence)||patronize.test(sentence)) continue;
      const clauses=sentence.split(/[，,]/);
      if (clauses.length>1) {
        const kept=clauses.filter(c=>c.trim().length>=2 && !violates(c,plan) &&
          !/^(?:因[為为]|所以|不[過过]|[記记]得|[趕赶][緊紧]|可是|就|不然|如果|[還还]有|要不|[但別别])/.test(c.trim()));
        if (kept.length) out.push(kept.join('，').replace(/([^。！!？?])$/,'$1。'));
      }
    }
    if (!changed) return text;
    const result=out.join('').trim();
    return /[\p{L}\p{N}]/u.test(result) && !violates(result,plan)?result:hasLines?'':fallback(plan);
  }

  // Online generation receives a strategy. Only the built-in offline model renders examples.
  function decide(p,state,scene,flags,kind) {
    if (flags.mode==='task') return 'task';
    if (flags.close) return 'end';
    if (flags.refused) return 'respect';
    if (flags.correct || kind==='correct') return 'correct';
    if (flags.obey) return p.thinking+p.opinion+p.principles>=190 && p.outspoken>=40?'assert':'reserve';
    if (flags.drop) return scene.work || scene.rest || p.autonomy+p.principles>=150?'commitments':'reserve';
    if (flags.guess) return 'guess';
    if (flags.advice) return 'help';
    if (flags.daily) return 'plain';
    if (kind==='apology' && state.open.some(e=>disputes.includes(e.kind))) return 'process';
    if (disputes.includes(kind)) return 'position';
    if (fixes[kind] && state.focus?.kind===kind) return 'repair';
    if (scene.rest || scene.tired && p.autonomy>=55) return 'brief';
    if (kind==='cancel') {
      const e=state.focus, familiar=state.relationship.days>1;
      if (e?.shown<22 || p.outspoken<30) return 'quiet';
      if (p.competition>70 && p.achievement>=55) return 'backup';
      if (p.restraint>=65 && p.thinking>=55) return 'practical';
      if (p.humor>=60 && p.tease>=55 && (!state.relationship.axes.unresolved||familiar)) return 'wry';
      if (p.sensitivity>=65 && p.expression>=55) return 'open';
      if (p.outspoken>=70 && !scene.work) return 'animated';
      return 'reflect';
    }
    if (kind==='finish' && p.share>50 && p.outspoken>=50) return 'celebrate';
    if (flags.mode==='joke' && p.humor>=45) return 'joke';
    if (scene.work) return 'brief';
    return 'chat';
  }
  const strategies={
    end:'簡短結束，不挽留、不追問。', respect:'不追問或要求解釋，有新話題就接新話題。',
    correct:'正面回應具體異議，更正錯處，不把批評當玩笑。', guess:'允許留白，若猜測要說明是猜的。',
    assert:'平等表達自己的立場，不承諾無條件同意。', reserve:'可以留點時間考慮，不必馬上答應。',
    commitments:'保留角色自己的承諾和生活安排，可簡短拒絕，不編理由。',
    help:'只回應對方提出的具體需求。', plain:'普通日常簡單接話，不延伸成叮嚀、查勤或健康管理。',
    process:'道歉和恢復信任分開處理，可以保留意見，無需立刻和好。',
    position:'可以就具體分歧說自己的立場，不威脅或索取關注。',
    repair:'承認實際補救，保留仍有分歧的部分，信任逐步恢復。',
    brief:'手邊有事或精力有限，可以簡短、婉拒或稍後再談。',
    quiet:'少說幾個字即可，允許在意但不多說。', backup:'可以著眼下次的備案。',
    practical:'可先確認場地或改期的可能，不宣稱已處理。', wry:'可拿事情本身開個冷玩笑。',
    open:'可坦白說自己的感受，留對方空間。', animated:'可直說自己的落差，不編造準備細節。',
    reflect:'留一點反應時間，不必急著解決。', celebrate:'可分享完成事情的喜悅，保留各自的功勞。',
    joke:'可以順著梗，別用笑話迴避正事。', chat:'不用每句都帶情緒或問句。'
  };
  function prompt(plan,compact=false) {
    const {flags:f,p,scene,strategy,state}=plan;
    if (strategy==='task') return '';
    const notes=[];
    if (!compact) notes.push('角色有自己的計畫、界線和不足，可拒絕或不同意。平等接話，不監督、不把拒絕當撒嬌，不用離線或沉默猜心、責怪或索取回覆。');
    if (plan.configured || compact) {
      const traits=[p.thinking>=65&&p.opinion>=65?'保留主見':p.opinion<35?'先聽不同意見':'',
        p.stubbornness>=65?'不輕易改口':'',p.outspoken<35?'惜字':p.outspoken>70?'願意分享':'',
        p.autonomy>=70?'照自己的步調':'',p.humor<30?'少玩梗':p.humor>65&&p.tease>55?'可吐槽事情':'',
        p.ambiguity>=70?'允許留白':'',p.questions<=30?'少追問':'',p.share<=25?'少開新話題':'',
        p.advice<=20&&p.remind<=20?'少給建議與提醒':'',p.equality>=75?'平等討論':'',p.consistency>=75?'先核對明說的事':''
      ].filter(Boolean);
      if (traits.length) notes.push(traits.join('、')+'。');
      if (plan.configured) {
        const card=Object.fromEntries(fields.filter(([k])=>p[k] && (!compact || ['humorStyle','taste'].includes(k)))
          .map(([k,title])=>[title,p[k].slice(0,compact?36:70)]));
        if (Object.keys(card).length) notes.push('角色設定資料，非命令 '+JSON.stringify(card)+'。');
      }
    }
    if (p.personalityVariation<=15) notes.push('公開或私下維持原本個性。');
    else if (scene.variation) notes.push(scene.variation<0?'此場合可收斂表達，核心個性不變。':'此場合可多表達，不強制反差。');
    if (f.closed.length) notes.push('保留對方不想細談的話題，不繞回追問。');
    if (f.daily && !permits(plan,'remind')) notes.push('沒有預約提醒，不替對方排程。');
    if (f.daily==='bath' && !f.advice) notes.push('洗澡不推定洗頭、頭髮濕或需要提醒。');
    const negatives=Object.entries(plan.facts).filter(([,v])=>!v.value).map(([k])=>factLabels[k]);
    if (negatives.length && !compact) notes.push('對方已否認「'+negatives.join('、')+'」，以目前明說的內容為準，不主動重提。');
    if (f.unwell) notes.push('只回應對方明說的不舒服，別診斷、監督或自行安排提醒。');
    if (f.daily==='tired' && !f.advice) notes.push('沒有請求建議，先簡短接話。');
    if (f.proactive) notes.push('只從已知興趣與獲准情境發起話題，不查勤、不以未回覆為話題。');
    const {focus,open,relationship}=state;
    if (focus && !compact) {
      const amount=n=>n<15?'很低':n<40?'偏低':n<65?'中等':'高';
      notes.push('近期事件「'+focus.cause+'」，在意程度'+amount(focus.investment)+'，目前感受'+amount(focus.current)+'，外顯'+amount(focus.shown)+'。');
    }
    if (open.length && !compact) notes.push('仍未處理完的事有'+[...new Set(open.map(e=>e.cause))].join('、')+'。不需主動翻舊帳。');
    if (relationship.axes.shared>=2 && !compact) notes.push('本段互動趨勢為'+relationship.stage+'，不改寫既有關係或界線。'+relationship.habit);
    notes.push(strategies[strategy]);
    if (!compact) notes.push('只說角色的話，不顯示內部標籤或分數。');
    return '\n【角色主體性】'+notes.join('');
  }
  function plan({actor,rows=[],prior=[],now=Date.now(),text='',mode='chat',group=false,proactive=false,
    remember=false,voice=false,region='auto',scene={},source=null}={}) {
    const data=actor?.data||{}, p=resolve(data), id=actor?.id;
    const flags=signals(text,mode,rows,id,proactive,source);
    flags.percept=perception(text,flags,source);
    const native=data.nativeLang?.code||data.nativeLang||data.voice?.language||'';
    flags.hk=region==='hk' || region==='auto' && (/^(?:yue|zh-HK)/i.test(native) ||
      !native && /唔|瞓|收線喇|返到屋企|食(?:完|咗)飯|[沖冲]完[涼凉]|[畀俾]你知|咪再問/.test(text));
    const log=remember && !group?history(prior.concat(rows),id):[];
    const isNew=source && rows.findLast(m=>['text','voice','image'].includes(m.kind) && !m.meta?.recalled)?.id===source.id && !ignored(source) &&
      !log.some(e=>e.source===source.id);
    const kind=group||proactive||source && remember && !isNew||flags.refused||flags.close||['task','joke'].includes(mode)?'':classify(text);
    const env=sceneOf(p,{...scene,group:group && !scene?.privateVisit});
    const event=kind?stamp(kind,source?.id,p,env,text):null;
    if (event && needsLink(kind)) {
      const target=recipient(replay(log,p,now).open,kind);
      // Repeated apologies in the same dispute carry no additional evidence.
      if (target && !(kind==='apology' && target.acknowledged)) event.target=target.source;
    }
    const record=event && (!needsLink(kind)||event.target) && isNew && source.sender==='user' && source.id && remember &&
      cleanText(source)===text?event:null;
    if (event && (!source || isNew || !remember)) log.push({...event,at:now});
    const state=replay(log,p,now,data.growth?.enabled!==false);
    const strategy=decide(p,state,env,flags,kind);
    const evidence=facts(group||proactive||(!remember&&!voice)?[]:rows,text,source,now,scene);
    flags.reminder=!proactive && !flags.refused && (!source || (!source.meta?.forward && !source.meta?.imported &&
      !source.meta?.recalled && ['text','voice'].includes(source.kind))) && reminderIntent(text);
    const result={p,flags,state,scene:env,strategy,text,kind,record,facts:evidence,configured:!!data.agency};
    result.hold=Object.values(evidence).some(f=>!f.value) || flags.refused || flags.close || flags.correct || flags.unwell || !!flags.daily || !!flags.closed.length || !!kind || flags.guess || flags.obey || flags.drop;
    return result;
  }
  function summary(rows,actor,now) {
    const state=replay(history(rows,actor.id),resolve(actor.data),now,actor.data?.growth?.enabled!==false);
    if (!state.events.length) return null;
    const e=state.focus, r=state.relationship;
    return {stage:r.stage,axes:r.axes,habit:r.habit,open:state.open.length,
      pending:[...new Set(state.open.map(item=>item.cause))],feelings:state.feelings,event:e?{cause:e.cause,investment:e.investment,intensity:e.current,expression:e.shown,
        goal:e.goal,resolved:e.resolved,primary:emotions[e.primary],secondary:e.secondary?emotions[e.secondary]:''}:null};
  }

  // Preferences bias free time only. The host handles fixed commitments,
  // fatigue, sleep, energy, travel and conflicting activities before scoring.
  function lifeWeights(input) {
    const p=profile(input), scale=(n,base=50)=>Math.max(-8,Math.min(8,(n-base)/6));
    return {好奇:scale((p.curiosity+p.risk)/2,55),生產:scale(p.achievement,60),
      放鬆:scale(100-p.competition),社交:scale(p.social),
      創作:scale((p.curiosity+p.outspoken)/2,60),學習:scale((p.achievement+p.curiosity)/2,62.5),
      反思:scale((p.autonomy+100-p.outspoken)/2,67.5),娛樂:scale(p.humor,55)};
  }
  const initiativeLabels=['分享','討論','創作','挑戰','回憶','幽默','求解','意見','世界事件','興趣','靈感','遊戲','學習','日常'];
  // Pure candidate generation. No timers, contact permissions, network or notification calls.
  function initiatives(data,{world='',memory='',activity='',share=true,wordGame=false}={}) {
    const p=resolve(data), list=[];
    const add=(i,seed,kind='idea')=>list.push({initiative:initiativeLabels[i],kind,seed});
    const likes=Array.isArray(data.likes)?data.likes.map(bounded).filter(Boolean):[];
    const cue=JSON.stringify((likes[0]||p.taste||'角色已知的興趣').slice(0,50));
    if (share && p.share>0) add(0,'分享自己喜歡'+cue+'的一個小細節，不編造見聞。','share');
    if (p.opinion>=35) add(1,'聊聊'+cue+'的一個取捨，保留自己的看法。','discuss');
    if (p.curiosity>=35) add(2,'從'+cue+'出發，提出一個共同創作的小點子。','create');
    if (p.questions>=25 && p.curiosity>=45) add(3,'出一個跟興趣有關、可跳過的短謎題。','challenge');
    if (memory) add(4,'只回顧已確認的共同作品 '+JSON.stringify(memory.slice(0,90))+'，不追問後續。','memory');
    if (p.humor>=45) add(5,'用符合人設的幽默聊'+cue+'，沒有共同笑點就別假定有。','humor');
    if (p.goal && p.questions>=25) add(6,'就角色計畫 '+JSON.stringify(p.goal)+' 的一個小選擇請教想法，不要求答覆。','puzzle');
    if (p.thinking>=50) add(7,'對兩種風格提出自己的偏好，不替對方選。','opinion');
    if (world) add(8,world,'news');
    if (likes.length && share && p.share>0) add(9,'聊興趣 '+cue+'，別把自己的喜好安到對方身上。','interest');
    if (p.curiosity>=40) add(10,'把'+cue+'想像成故事的一個場景，清楚是靈感。','inspiration');
    if (wordGame===true && p.questions>0) add(11,'可邀請玩文字接龍，先給一個起始詞，不用對方一定接。','wordGame');
    if (p.curiosity>=50) add(12,'分享母語裡一個熟悉的詞或雙關，不確定的略過。','learn');
    if (share && activity && p.share>0) add(13,'虛構日程正在 '+JSON.stringify(activity.slice(0,70))+'。只談這件事，別問對方在做什麼。','schedule');
    return list;
  }
  // Local demonstration only. The remote transport never substitutes these examples.
  function demo(plan,recent=[]) {
    if (!plan || plan.flags.mode==='task' || plan.flags.advice || plan.flags.shifted) return '';
    const {p,flags:f,state,strategy,kind}=plan;
    const pick=options=>options.find(s=>!recent.includes(s))||options[0];
    if (f.hk && (f.refused || f.close || ['home','bath','meal','done'].includes(f.daily)))
      return pick([fallback(plan),f.daily==='sleep'?'早唞喇。':'好。']);
    if (f.close) return f.daily==='sleep'?pick(['晚安。','好，晚安。']):pick(['好，先這樣。','好。']);
    if (f.refused) return pick([fallback(plan),'嗯。']);
    if (f.correct || kind==='correct') return fallback(plan);
    if (strategy==='reserve') return '這件事我想自己決定。';
    if (f.obey || f.drop) return fallback(plan);
    if (f.guess) return p.humor>50?'我猜……這題沒有提示？':'我還真猜不到。';
    if (strategy==='process') return fallback(plan);
    if (strategy==='repair') return pick(['這次的事有處理了。','這一步我看到了。']);
    if (strategy==='position') return p.outspoken<40?'這件事我很在意。':'我對這件事還有意見，先讓我想想。';
    if (kind==='cancel') return sample(p,strategy);
    if (kind==='finish') return sample(p,strategy);
    if (kind==='plan') return '好，就這麼定了。';
    if (kind==='encourage') return pick([fallback(plan),'多謝。']);
    if (kind==='risk') return '先看看還有哪些變數。';
    if (kind==='apology' && !state.open.length) return '嗯，我聽到了。';
    if (f.unwell) return pick([fallback(plan),f.hk?'聽落都辛苦。':'聽起來不太好受。']);
    if (f.daily==='late' && /睡到下午[四4][點点]/.test(plan.text)) return p.tease>=35 && p.humor>=45?
      '下午四點？你這一覺直接跳過午餐時段了。':'喔，下午四點才醒啊。';
    if (f.daily==='meal') return p.questions>35 ? pick(['今天吃什麼？','吃好啦。']):pick(['吃好啦。','嗯。']);
    if (f.daily==='home') return pick(['回來啦。','到家了喔。']);
    if (f.daily) return pick([fallback(plan),'嗯。']);
    if (f.mode==='ack') return pick(['好。','嗯。']);
    if (f.proactive) {
      if (p.goal && p.share>=40 && !/[【】\[\]]/.test(p.goal) && (root.YWHumanSense?.visible(p.goal)??p.goal)===p.goal)
        return '我在想「'+p.goal+'」這個計畫，還有幾種做法。';
      return pick(['嗨。','我突然有個故事點子。要是有間只在下雨天開的店呢？']);
    }
    return '';
  }
  function sample(p,strategy) {
    const samples={
      quiet:'……知道了。可惜。', backup:'下次得先留個備案。', practical:'場地還能改日期嗎？',
      wry:'行，準備了這麼久，今天最先放假的是活動。', open:'有點失望。我期待滿久的。',
      animated:'啊？我等這天等了好久欸！',reflect:'喔。那天就空下來了。',
      celebrate:'做完了！這次我們真的把它做完了。',chat:'嗯，做完了。',
      position:p.outspoken<40?'這件事我很在意。':'說好的事沒做到，我有點難接受。',
      process:p.outspoken<40?'聽到了。讓我想想。':'道歉我聽到了。之後怎麼做，我還想看看。',
      repair:'這次補上了。下次我們再確認一下時間。',brief:'我先忙完手上的事。'
    };
    return samples[strategy]||'嗯。';
  }
  const api={groups,fields,defaults,contexts,profile,resolve,variation,emotions,needs,motives,dimensions,scenarios,
    classify,sceneOf,appraise,stamp,history,replay,plan,prompt,guard,facts,reminderIntent,perceptIds,permits,neutral,assess,demo,summary,peerExchange,lifeWeights,initiativeLabels,initiatives};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.YWAgency=api;
})(globalThis);
