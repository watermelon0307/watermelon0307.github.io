/* WARMTH additions adapted from user-supplied Operit tools. This file contains
 * no loader, shell, filesystem or device-control interface. */
(() => {
  'use strict';
  if (window!==window.top || window.WarmthExtras || !window.WarmthOS) return;
  const OS=window.WarmthOS;
  const current=()=>window.YWIdn?.isCurrent?.()!==false;
  function check() { if (!current()) throw Error('身分已切換，請重新開啟'); }
  const clamp=(n,lo,hi,fallback)=>Number.isFinite(n)?Math.min(hi,Math.max(lo,Math.round(n))):fallback;
  const clean=(s,max=64)=>String(s??'').replace(/[\u0000-\u001f<>\[\]|｜]/g,' ').trim().slice(0,max);
  const key=id=>'warmth.local.wake.v1.'+encodeURIComponent(id);
  function prefs(id) {
    let p;
    try { if (current()) p=JSON.parse(localStorage.getItem(key(id))); } catch { /* off */ }
    return {mode:['normal','sleep'].includes(p?.mode)?p.mode:'off',minutes:clamp(p?.minutes,10,1440,90),
      model:p?.model===true,pulse:p?.pulse===true,gap:clamp(p?.gap,30,720,60),
      cooldown:clamp(p?.cooldown,60,1440,180),chance:clamp(p?.chance,1,95,50)};
  }
  function save(id,patch) {
    check();
    const p=prefs(id);
    for (const k of Object.keys(p)) if (typeof patch?.[k]===typeof p[k]) p[k]=patch[k];
    localStorage.setItem(key(id),JSON.stringify(p));
    return prefs(id);
  }
  function delay(id,base,random) {
    const p=prefs(id);
    if (p.mode==='off') return base;
    const m=p.mode==='sleep'?Math.max(30,p.minutes*2):p.minutes;
    return Math.min(1440,Math.max(10,Math.round(m*(.85+.3*random()))));
  }
  function probability(id,s,now,noise=.5) {
    const p=prefs(id);
    if (!p.pulse || !s?.lastUserAt || s.unanswered>0 || now-(s.lastProactiveAt||0)<p.cooldown*60000) return 0;
    const minutes=(now-s.lastUserAt)/60000;
    if (minutes<p.gap) return 0;
    return Math.min(.95,Math.max(0,p.chance/100*Math.min(1,(minutes-p.gap)/300)+(noise-.5)*.3));
  }
  // Scheduling is part of the local proactive job queue. It never starts an OS service.
  function nextTool(id,reschedule) {
    const p=prefs(id);
    if (p.mode==='off'||!p.model) return [];
    return [{name:'ai_life_set_next_wake',description:'在使用者已允許的頻率內選擇下次主動問候的間隔，單位為分鐘。勿催促對方回覆。',
      schema:{type:'object',properties:{minutes:{type:'integer',minimum:p.minutes,maximum:1440}},required:['minutes']},
      run:async({minutes})=>{
        const latest=prefs(id);
        if (!latest.model || latest.mode==='off' || !Number.isInteger(minutes) || minutes<latest.minutes || minutes>1440)
          return {isError:true,content:'間隔超出允許範圍或尚未開啟'};
        const due=reschedule(minutes);
        return due?{content:'已依安靜時段安排下次檢查',chip:'安排下次問候'}:{isError:true,content:'暫時無法安排'};
      }}];
  }
  async function local(path,body,method=body===undefined?'GET':'POST',signal) {
    check();
    if (!window.__yuwenLocal || !path.startsWith('/api/')) throw Error('本機資料尚未就緒');
    if (signal?.aborted) throw new DOMException('已取消','AbortError');
    const db=window.YWVecMemApp?.db, raw=db?.raw;
    const res=await OS.fetch(path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body),...(signal?{signal}:{})});
    const data=await res.json();
    check();
    if (signal?.aborted) throw new DOMException('已取消','AbortError');
    if (db!==window.YWVecMemApp?.db || raw!==db?.raw) throw Error('存檔已變更，請重新開啟');
    if (!res.ok || data?.ok===false) throw Error(data?.error || '暫時無法存取本機資料');
    return data;
  }
  const rolePath=id=>'/api/characters/'+encodeURIComponent(id);
  const convPath=id=>'/api/conversations/'+encodeURIComponent(id);
  const sameRole=(c,id)=>!!id && c?.type==='direct' && c.members?.length===1 && c.members[0]===id;
  const required=id=>typeof id==='string' && id.length>0;
  async function rooms(actor,id,signal) {
    if (actor!==undefined&&!required(actor) || id!==undefined&&(!required(actor)||!required(id)))
      throw Error('請先選擇角色和對話');
    const query=actor?'?actor='+encodeURIComponent(actor)+(id?'&id='+encodeURIComponent(id):''):'';
    const data=await local('/api/core/direct-rooms'+query,undefined,'GET',signal);
    if (!Array.isArray(data?.rooms) || data.rooms.some(c=>!required(c?.actor)||!required(c.id)||
        typeof c.title!=='string'||actor&&c.actor!==actor||id&&c.id!==id))
      throw Error('請重新開啟角色清單');
    return data.rooms;
  }
  async function chats(id,signal) {
    if(!required(id))throw Error('請選擇角色');
    return (await rooms(id,undefined,signal)).map(c=>({id:c.id,title:c.title}));
  }
  async function history(id,chat,query='',action='read',value='',checkRemoval,signal,shownTitle) {
    if (!required(id)||!required(chat)) throw Error('請先選擇角色和對話');
    const path=convPath(chat);
    if (action==='read') {
      const result=await local(path+'/excerpts?actor='+encodeURIComponent(id)+
        (query?'&q='+encodeURIComponent(Array.from(query).slice(0,80).join('')):''),undefined,'GET',signal);
      if (!Array.isArray(result?.rows)) throw Error('這段對話暫時無法讀取');
      return result.rows;
    }
    const [c]=await rooms(id,chat,signal);
    if (!c) throw Error('這個對話不屬於所選的角色');
    if (shownTitle!==undefined && shownTitle!==c.title) throw Error('對話名稱已變更，請重新開啟工具');
    if (action==='rename' && clean(value))
      return local(path,{title:clean(value),ifDirect:{actor:id,title:c.title}},'PUT',signal);
    if (action==='wipe' && value===c.title && value && checkRemoval)
      return local(path+'/wipe',{forget:false,check:checkRemoval},'POST',signal);
    throw Error('請核對對話名稱');
  }
  function publicURL(input) {
    try {
      const u=new URL(String(input));
      if (u.protocol==='https:' && !u.username && !u.password && !u.port &&
          /^[\w.-]+\.[a-z]{2,}$/i.test(u.hostname) && !/\.(?:local|localhost|internal|home|lan)$/i.test(u.hostname)
          && u.href.length<2000) return u.href;
    } catch { /* invalid */ }
    return '';
  }
  function memes(raw,category='未分類') {
    const seen=new Set(), out=[];
    const add=(src,name,group,tags)=>{
      const url=publicURL(src);
      if (!url || seen.has(url) || out.length>=200) return;
      seen.add(url);
      out.push({url,name:clean(name,24)||'表情'+(out.length+1),category:clean(group||category,12)||'未分類',
        tags:Array.isArray(tags)?tags.slice(0,10).map(s=>clean(s,16)):[]});
    };
    const text=String(raw).trim().slice(0,60000);
    if (/^\s*[\[{]/.test(text) && !/^\[img\]/i.test(text)) {
      try {
        const v=JSON.parse(text), items=Array.isArray(v)?v:v?.data||v?.images||v?.items||[v];
        for (const it of items) if (typeof it==='string') add(it);
        else if (it) add(it.url||it.src||it.link||it.image_url,it.name||it.title||it.alt,it.category,it.tags);
        return out;
      } catch { /* may be BBCode */ }
    }
    for (const line of text.split(/\r?\n/)) {
      const rest=line.replace(/!\[([^\]]*)\]\((https:\/\/[^\s)]+)\)/gi,(_,name,url)=>{add(url,name);return ' ';})
        .replace(/\[img\](https:\/\/[^\s[]+)\[\/img\]/gi,(_,url)=>{add(url);return ' ';})
        .replace(/<img\b[^>]*>/gi,tag=>{
          add(tag.match(/\bsrc=["']([^"']+)["']/i)?.[1],tag.match(/\balt=["']([^"']+)["']/i)?.[1]);return ' ';
        });
      for (const url of rest.match(/https:\/\/[^\s<>"']+/gi)||[]) add(url);
    }
    return out;
  }
  async function importMemes(id,items) {
    if (!items.length) throw Error('請提供可用的 HTTPS 圖片網址');
    const {own}=await local(rolePath(id)+'/stickers');
    const known=new Set(own.map(it=>it.url)),names=new Set(own.map(it=>it.name.toLowerCase()));
    const lines=[];
    for (const it of items) {
      if (!publicURL(it.url)||known.has(it.url)) continue;
      known.add(it.url);
      let name=it.name,n=1;
      while (names.has(name.toLowerCase())) name=it.name.slice(0,12)+'-'+(++n);
      names.add(name.toLowerCase());
      lines.push(name+'|'+[it.category,...it.tags].join(' ')+' '+it.url);
    }
    if (!lines.length) return 0;
    if (lines.join('\n').length>60000) throw Error('網址總長度過長，請分批匯入');
    const result=await local('/api/stickers/import',{characterId:id,shared:false,text:lines.join('\n')});
    return result.added;
  }
  // The supplied four rule families, including Traditional and Simplified variants.
  const families=[
    ['認认','看作','','為为識识定可同錯错領领真準准下','覺得 觉得 以為 以为 當作 当作 視作 视作 判定'],
    ['記记','留下','','得住錄录下起心性者載载號号','銘刻 铭刻 銘記 铭记 存檔 存档 寫下 写下 留痕'],
    ['擋挡','遮住','攔拦阻遮抗','住上開开下著着路橫横','遮掩 堵上 遮護 遮护 攔著 拦着 阻隔'],
    ['守','留在','看防保堅坚','著着住時时候護护口夜靈灵','看護 看护 護著 护着 把著 把着 把持 堅持 坚持']
  ];
  const rules=new Map();
  for (const [cores,fix,prefixes,suffixes,near] of families) {
    for (const core of cores) {
      rules.set(core,{level:3,fix});
      for (const a of prefixes) for (const end of ['',suffixes[0]]) rules.set(a+core+end,{level:2,fix});
      for (const b of suffixes) rules.set(core+b,{level:2,fix});
    }
    for (const a of near.split(' ')) rules.set(a,{level:1,fix});
  }
  const pattern=new RegExp([...rules.keys()].sort((a,b)=>b.length-a.length).join('|'),'g');
  function guard(text,mode='replace',near=true) {
    const hits=[], source=String(text).slice(0,20000);
    const revised=source.replace(pattern,(word,at)=>{
      const {fix,level}=rules.get(word);
      if (!near && level===1) return word;
      hits.push({word,at,fix,level});
      return mode==='mark'?'〔'+word+'〕':mode==='mask'?'□'.repeat(word.length):fix;
    });
    const parts=source.split(/[。！？!?\n]+/).map(s=>s.trim().length).filter(Boolean);
    const notes=[];
    if (parts.length<2 || Math.max(...parts)-Math.min(...parts)<4) notes.push('可調整長短句節奏');
    if (!/[笑看走想說说聽听寫写]/.test(source)) notes.push('可補充具體動作');
    if (!/[呢嗎吗呀啊吧喔哦啦]/.test(source)) notes.push('可檢查語氣是否符合角色');
    return {hits,revised,notes};
  }

  let directory;
  async function places() {
    if (!directory) {
      const r=await fetch(new URL('./os/chat-landscapes.json',document.baseURI),{credentials:'omit'});
      if (!r.ok) throw Error('景點目錄未載入');
      directory=await r.json();
    }
    return directory;
  }
  async function cameras(word='',category='') {
    const db=await places(), q=word.trim().toLowerCase();
    const city=String(Object.hasOwn(db.places,word.trim())?db.places[word.trim()]:q).toLowerCase();
    const code=Object.hasOwn(db.countries,q)?db.countries[q]:'';
    return db.cameras.filter(([name,loc,co,kind,src])=>
      (!category||kind===category) && (!q || [name,loc,co,kind].join(' ').toLowerCase().includes(city) || co===code)
      && publicURL(src));
  }
  function solar(lat,lng,zone,date=new Date()) {
    const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:zone,month:'2-digit',day:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
    const p=Object.fromEntries(fmt.formatToParts(date).map(x=>[x.type,+x.value]));
    const day=Date.UTC(p.year,p.month-1,p.day), n=(day-Date.UTC(p.year,0,0))/86400000;
    const offset=(day+p.hour*36e5+p.minute*6e4-Math.floor(date.getTime()/6e4)*6e4)/36e5;
    const rad=Math.PI/180, dec=23.44*rad*Math.sin(2*Math.PI*(284+n)/365), b=2*Math.PI*(n-81)/364;
    const noon=12-lng/15+offset-(9.87*Math.sin(2*b)-7.53*Math.cos(b)-1.5*Math.sin(b))/60;
    const cos=(Math.sin(-.833*rad)-Math.sin(lat*rad)*Math.sin(dec))/(Math.cos(lat*rad)*Math.cos(dec));
    const hh=t=>String(Math.floor(t/60)%24).padStart(2,'0')+':'+String(t%60).padStart(2,'0');
    const clock=h=>hh((Math.round(h*60)+1440)%1440);
    const length=Math.acos(cos)/rad/15;
    return hh(p.hour*60+p.minute)+'　'+(cos>=1?'極夜':cos<=-1?'極晝':'日出約 '+clock(noon-length)+'　日落約 '+clock(noon+length));
  }
  async function external(url,signal,headers={}) {
    check();
    const r=await fetch(url,{signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',headers});
    if (!r.ok) throw Error('服務目前無法使用（HTTP '+r.status+'）');
    const data=await r.json();
    check();
    return data;
  }
  async function world(word,signal) {
    const db=await places();
    const name=Object.hasOwn(db.places,word)?db.places[word]:word;
    const hit=(await external('https://geocoding-api.open-meteo.com/v1/search?language=zh&count=1&name='+encodeURIComponent(name),signal)).results?.[0];
    if (!hit) throw Error('查不到這個地點，請試試其他地名');
    const {latitude:lat,longitude:lng,timezone:zone}=hit;
    const [weather,wild]=await Promise.allSettled([
      external('https://api.open-meteo.com/v1/forecast?current=temperature_2m,weather_code,wind_speed_10m&latitude='+lat+'&longitude='+lng,signal),
      external('https://api.inaturalist.org/v1/observations/species_counts?iconic_taxa=Aves,Mammalia&per_page=5&radius=30&lat='+lat+'&lng='+lng,signal)
    ]);
    const candidates=db.cameras.map(c=>[c,Math.hypot(c[6]-lat,(c[7]-lng)*Math.cos(lat*Math.PI/180))*111])
      .filter(([c,km])=>km<=50 && publicURL(c[4])).sort((a,b)=>a[1]-b[1]);
    return {name:hit.name,clock:solar(lat,lng,zone||'UTC'),weather:weather.value?.current,
      species:wild.value?.results?.map(x=>x.taxon?.preferred_common_name||x.taxon?.name).filter(Boolean),
      nearby:candidates.slice(0,10).map(([c])=>c)};
  }
  async function reader(slug,name,args,signal) {
    check();
    const M=window.WMCP;
    const s=M?.servers().find(v=>M.readerId(v)===slug && v.on);
    if (!s) throw Error('請在「萬物互聯」啟用 '+(slug==='bili'?'bilibili':'Fetcher')+' 雲端工具');
    const r=await M.run(s.id,name,args,{manual:true,who:'你',signal});
    check();
    if (!r.ok || !r.structured) throw Error(r.text || '雲端工具未回傳資料');
    return r.structured;
  }
  function biliId(input) {
    const value=input.trim();
    const bv=value.match(/BV[a-zA-Z0-9]{10}/)?.[0], av=value.match(/^(?:av)?(\d+)$/i)?.[1];
    return {bv,av,p:clamp(Number(value.match(/[?&]p=(\d+)/)?.[1]),1,999,1)};
  }
  async function bili(input,signal) {
    const cfg=window.YOWEN_AUTH_CONFIG, base=String(cfg?.supabaseUrl||'').replace(/\/+$/,'');
    if (!/^https:\/\/[a-z0-9.-]+$/i.test(base)) throw Error('本站尚未設定影片資料服務');
    const headers={apikey:cfg.supabasePublishableKey||cfg.supabaseAnonKey||''};
    const read=path=>external(base+'/functions/v1/'+path,signal,headers);
    let v=input.trim();
    if (/^https:\/\/(?:b23\.tv|bili2233\.cn)\//i.test(v)) v=(await read('b23?u='+encodeURIComponent(v))).url || '';
    const {bv,av,p}=biliId(v);
    if (!bv && !av) throw Error('請輸入 BV、av 號或 b23.tv 分享連結');
    return read('bili?'+(bv?'bvid='+bv:'aid='+av)+'&p='+p);
  }
  window.WarmthExtras=Object.freeze({current,prefs,save,delay,probability,nextTool,local,rolePath,rooms,chats,history,sameRole,
    publicURL,memes,importMemes,guard,cameras,solar,world,bili,biliId,reader});
})();
