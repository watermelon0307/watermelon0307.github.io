import {groups,admin,privateOnly,shortcuts,norm,parse,directory,label,usage} from './commands.mjs';
import {learn} from './library.mjs';
import {games} from './games.mjs';

const dayKey=now=>new Date(now+8*3600000).toISOString().slice(0,10);
const dice=t=>Array.from(t).reduce((n,ch)=>Math.imul(n^ch.codePointAt(0),16777619)>>>0,2166136261);
const maxLen=(s,n)=>String(s||'').slice(0,n);
const ask=n=>'用法　'+label(n);
const listText=items=>items.length?items.join('\n'):'目前沒有記錄。';
const active=t=>['排隊中','執行中'].includes(t.status);
const isOff=s=>norm(s)==='關';
const toggle=s=>['開','關'].includes(norm(s));
const player=(s,key)=>s.people[key]??={nick:'旅人'+(1000+dice(key)%9000),flowers:0,days:0,score:0,roles:{},tasks:[],alerts:[]};
export function context(p){
  return p.roles['r:'+p.role]??={memo:[],log:[],mode:'日常',limit:180,revision:0};
}
function resetContext(c){c.log=[];c.revision++}
function currentWorld(lib,role){
  const worlds=lib.worlds[role?.book];
  return worlds?.[role?.edition||'anime']||worlds?.anime||Object.values(worlds||{})[0];
}
const socialName=['摸摸','戳戳','送花','送禮','誇誇'];
const fortune={
  今日運勢:['在陌生的巷口發現新風景。','留一點空白給意外的好消息。','把拖了很久的小事完成，今晚會特別輕鬆。','適合分享一首喜歡的歌。'],
  今日人設:['會迷路的星際郵差','總帶著雨傘的貓語翻譯','雲端小鎮的電台主持人'],
  今日身份:['晚霞攝影師','銀河圖書管理員','深海園丁','風鈴修復師'],
  趣味稱號:['甜點偵探','靈感收集家','星光保管人','月球旅客']
};
function notification(p,now){
  const hr=new Date(now+28800000).getUTCHours(), [a,b]=p.dnd||[0,0];
  if(!p.notify||(a!==b&&(a<b?hr>=a&&hr<b:hr>=a||hr<b))||now-(p.lastAlert||0)<60000)return '';
  const item=p.alerts.find(v=>v.at<=now);
  if(!item)return '';
  p.lastAlert=now;
  if(item.daily)item.at+=86400000*(1+Math.floor((now-item.at)/86400000));
  else p.alerts=p.alerts.filter(v=>v!==item);
  return '\n⏰ '+item.text;
}

// The caller chooses a separate encrypted object for each app + DM or group.
// Keys below are opaque per-scope IDs. No client-supplied privilege is trusted.
export function play(s,e,lib,services={}){
  const {user,group,id,now,text,target}=e;
  const today=dayKey(now), seed=dice(id), inGroup=!!group, trusted=['admin','dev'].includes(e.role);
  s.people??={};s.seen??=[];s.policy??={deny:[],allow:[],off:[],keywords:{},cooldown:0};
  const pol=s.policy;
  if(s.seen.some(m=>m[0]===id))return null;
  s.seen=s.seen.filter(m=>m[1]>now-12*3600000).slice(-999);
  s.seen.push([id,now]);
  const cmd=services.lookup?.(text)??parse(text,true);
  const {name:n,arg='',category}=cmd||{};
  const erase=n==='數據清除'||n==='解除綁定';
  if(!trusted&&!erase&&(pol.deny.includes(user)||(pol.allow.length&&!pol.allow.includes(user))))return null;
  const p=player(s,user);
  if(!Object.hasOwn(p,'role')&&services.defaultRole)p.role=services.defaultRole;
  if(!trusted&&!erase){
    if(pol.quiet&&!/^\s*[／/]/.test(text))return null;
    if(pol.off.includes(category))return {text:'本群未啟用「'+category+'」。'};
    p.rate=(p.rate||[]).filter(t=>now-t<10000);
    if(p.rate.length>=12||now-p.last<pol.cooldown*1000)return {text:'操作太快，稍等一下再試。'};
    p.rate.push(now);
  }
  p.last=now;
  for(const task of p.tasks)if(active(task)&&now-task.created>120000)discard(task,'已逾時');
  const [one='',two='',...rest]=arg.split(' '), op=norm(one), question=arg.slice(one.length).trim();
  const kind=norm(arg), useMemory=!inGroup||pol.memory;
  const roster=()=>Object.entries(s.people), pick=arr=>arr[dice(today+user+n)%arr.length];
  const cat=Object.keys(groups).find(k=>norm(k)===op);
  const role=lib.roles.find(r=>r.id===p.role);
  const c=context(p);
  const world=currentWorld(lib,lib.roles.find(r=>r.id===c.world)||role);
  const matches=q=>lib.roles.filter(r=>[r.name,r.title,...(r.aliases||[])].some(t=>norm(t).includes(q)));
  const select=q=>lib.roles.find(r=>norm(r.name)===q)||lib.roles.find(r=>r.aliases?.some(v=>norm(v)===q))||matches(q)[0];
  const response={};
  function enqueue(type,input,preview='',guest){
    const labelType={ai:'AI 文字',media:'多媒體',mcp:'MCP'}[type];
    if(!services[type])return preview||labelType+' 服務尚未連線。可先使用 /學習、/簽到 或 /遊戲大廳。';
    if(p.tasks.filter(active).length>=4)return '已有 4 項任務，請稍後再試。';
    const job={id:String(p.seq=(p.seq||0)+1),name:n,type,created:now,status:'排隊中',priority:type==='media'?1:2,attempt:0,input:maxLen(input,1600)};
    if(type==='ai'){
      job.model=c.model;job.limit=c.limit;
      if(category==='角色'){
        job.persona=role?{name:role.name,tags:role.tags,age:role.ageText,world}:null;
        job.options={style:c.style,mode:c.mode};
        job.role=p.role;job.revision=c.revision;
        if(guest)job.guest=guest.id;
        else if(useMemory){job.memo=c.memo.slice(-10);job.history=c.log.slice(-6)}
      }
    }
    p.tasks=[...p.tasks.filter(active),...p.tasks.filter(t=>!active(t)).slice(-12),job];
    response.job=job.id;
    return [preview,'已排入任務 '+job.id+' · /任務進度 '+job.id].filter(Boolean).join('\n');
  }
  function dispatch(){
    if(!cmd)return '找不到這個指令。輸入 /菜單 或 /功能搜索 關鍵詞。';
    if(inGroup&&(privateOnly.includes(n)||category==='工具'))return '請在與機器人的私聊使用 /'+n+'。';
    if(admin.includes(n)&&(!trusted||!inGroup))return '僅限已授權的群組管理員。';
    if(services.dispatch){
      response.action={name:n,arg};
      if(cmd.angel)return services.dispatch({s,p,e,n,arg,trusted,today,seed,lib,services,response});
    }
    if(n==='聊天'&&Object.hasOwn(pol.keywords,'k:'+kind))return pol.keywords['k:'+kind];
    if(n==='菜單')return '餘溫 WARMTH · 24 個入口\n'+shortcuts.map(k=>'/'+k).join('　')+'\n/幫助 分類　/功能搜索 關鍵詞';
    if(n==='幫助'||n==='功能搜索')return directory(arg);
    if(n==='狀態')return '餘溫在線 · '+(services.ai?'已配置文字模型':'基礎模式')+' · '+lib.roles.length+' 位角色 · '+Object.keys(lib.banks).length+' 種語言';
    if(n==='簽到'){
      if(p.signed===today)return '今天已簽到，明天再來吧。';
      const yesterday=dayKey(now-86400000);
      p.streak=p.signed===yesterday?(p.streak||1)+1:1;
      p.signLog=[...(p.signLog||[]),today].slice(-31);
      p.signed=today;p.days++;p.flowers+=3;
      return '簽到成功！獲得 3 朵花，已累計簽到 '+p.days+' 天。';
    }
    if(n==='我的')return p.nick+' · '+(inGroup?'本群':'私人')+'\n簽到 '+p.days+' 天　鮮花 '+p.flowers+' 朵　積分 '+p.score+'\n'+(role?.name||'尚未召喚角色')+(inGroup?'':'\n'+(s.account?'已綁定餘溫':'未綁定餘溫'));
    if(n==='背包')return '背包 · 鮮花 '+p.flowers+' 朵　花束 '+(p.gifts||0)+' 束';
    if(n==='成就')return '成就\n'+listText([p.days&&'初次簽到',p.days>=7&&'常客',p.score&&'遊戲新星',p.study?.correct&&'語言學徒',p.gifts&&'收花人'].filter(Boolean));
    if(n==='設定'){if(op==='暱稱'&&question)p.nick=maxLen(question,16);return '暱稱 · '+p.nick+'\n/設定 暱稱 名字　/回覆模式　/通知設定'}
    if(n==='訊息同步'){
      if(isOff(arg)){p.sync=false;response.purge=true}
      if(kind==='開'&&services.sync)p.sync=true;
      return services.sync?'將之後的私聊文字和圖片交給機器人管理員，方便人工回覆。指令和記憶不會轉交。\n目前 · '+(p.sync?'開':'關')+'　'+ask(n):'管理員未啟用訊息同步。';
    }
    if(n==='轉交'){
      if(!services.sync)return '管理員未啟用訊息同步。';
      if(!arg)return ask(n);
      response.share=arg;return '這則訊息將交給機器人管理員。';
    }
    if(n==='綁定餘溫'){
      if(s.account)return '已綁定。切換帳號前請 /解除綁定。';
      if(!services.code)return '在 QQ 私聊機器人輸入 /綁定餘溫 取得一次性綁定碼。';
      response.bind=true;
      return '限本人使用，請勿轉傳。5 分鐘內在餘溫 QQ 面板輸入此碼綁定私人存檔\n'+services.code;
    }
    if(n==='解除綁定'){p.permission=false;for(const t of p.tasks)if(t.type==='mcp')discard(t,'已取消');delete s.account;delete s.challenge;return '已解除餘溫帳號綁定。'}
    if(n==='通知設定'){
      if(toggle(arg))p.notify=!isOff(arg);
      else if(op==='勿擾'&&/^([01]\d|2[0-3])-([01]\d|2[0-3])$/.test(two))p.dnd=two.split('-').map(Number);
      return '互動時提醒 · '+(p.notify?'開':'關')+'　勿擾 '+(p.dnd?.join('–')||'未設定')+'\n'+ask(n);
    }
    if(n==='角色列表'){
      const arr=/^\d+$/.test(arg)?lib.roles:matches(kind),pages=Math.ceil(arr.length/10)||1;
      const page=Math.min(pages,Math.max(1,Number(arg)||1));
      return '角色庫 '+page+' / '+pages+'\n'+listText(arr.slice((page-1)*10,page*10).map(r=>r.name+' · '+r.title))+'\n/角色列表 名稱或頁碼　/召喚 角色名';
    }
    if(n==='召喚'||n==='切換'){
      const match=arg&&select(kind);
      if(!match)return '請先用 /角色列表 搜索，再輸入 '+label(n);
      p.role=match.id;
      return '現在與 '+match.name+' 對話 · '+match.title+'\n/角色資料　/聊天 想說的話';
    }
    if(n==='結束聊天'){resetContext(c);p.role=null;return '已結束此會話。'}
    if((category==='角色'&&n!=='聊天')||n==='世界書載入'){
      if(!role)return '請先 /召喚 角色名，或輸入 /角色列表。';
      if(n==='角色資料')return [role.name+' · '+role.title,role.ageText,role.tags?.join('、'),world?.period].filter(Boolean).join('\n');
      if(n==='角色世界書')return [world?.name,world?.place,world?.period,world?.event].filter(Boolean).join('\n')||'無公開世界書。';
      if(n==='世界書載入'){
        const book=arg&&lib.roles.find(r=>norm(r.title)===kind);
        if(!book||!currentWorld(lib,book))return '找不到已公開的作品。'+ask(n);
        c.world=book.id;resetContext(c);return '已載入 '+book.title;
      }
      if(n==='角色茶話會'){
        const other=arg&&select(kind);
        return other?enqueue('ai','寫一段和 '+other.name+' 的短對話。','',other):ask(n);
      }
      if(['角色日記','角色心情','角色日程'].includes(n))return enqueue('ai','依角色背景創作今日的'+n+'，標明是虛構。');
    }
    if(category==='記憶'){
      if(n==='新會話'){resetContext(c);return '已建立新會話，保留明確記住的事項。'}
      if(n==='回覆模式'){if(['極簡','日常','詳細','故事'].includes(kind))c.mode=kind;return '模式 · '+c.mode+'\n'+ask(n)}
      if(n==='回覆長度'){if(/^\d+$/.test(arg)&&+arg>=20&&+arg<=600)c.limit=+arg;return '回覆上限 '+c.limit+' 字\n'+ask(n)}
      if(n==='模型切換'){if(services.models?.includes(arg))c.model=arg;return '可用模型 · '+(services.models?.join('、')||'尚未配置')+'\n目前 · '+(c.model||'預設')}
      if(n==='人格設定'){if(arg)c.style=maxLen(arg,120);return '對話偏好 · '+(c.style||'角色預設')+'\n'+ask(n)}
      if(!useMemory)return '本群未開啟記憶，管理員可用 /群聊記憶開關 開。';
      const mem=c.memo;
      if(n==='記住'){
        if(!arg)return ask(n);
        mem.push({text:maxLen(arg,300),day:today});
        if(mem.length>50)mem.shift();
        return '已記入'+(inGroup?'本群':'私人')+'記憶 · '+(role?.name||'餘溫');
      }
      if(n==='記憶管理'){
        const index=Number(two)-1;
        if(!Number.isInteger(index)||!mem[index])return ask(n);
        if(op==='刪除')mem.splice(index,1);
        else if(op==='編輯'&&rest.length)mem[index]={text:maxLen(rest.join(' '),300),day:today};else return ask(n);
        resetContext(c);
        return '已更新記憶。';
      }
      if(n==='今日回憶')return listText([...mem,...c.log].filter(m=>m.day===today).map(m=>m.text));
      if(n==='記憶海圖')return (role?.name||'餘溫')+'\n'+listText([...new Set(mem.map(m=>m.day))].map(d=>'└ '+d+'　'+mem.filter(m=>m.day===d).map(m=>maxLen(m.text,16)).join(' • ')));
      return listText(mem.map((m,i)=>norm(m.text).includes(kind)?(i+1)+'. '+m.text:'').filter(Boolean));
    }
    if(category==='學習')return learn(p,n,arg,lib,seed);
    if(category==='遊戲')return games(s,p,user,n,arg,seed,enqueue);
    if(n==='創作')return directory('創作');
    if(['角色語音','語音','畫圖','頭像','表情包','生成表情包','GIF','音效'].includes(n))return arg?enqueue('media',(n==='角色語音'?role.name+' ':'')+arg):ask(n);
    if(n==='聊天'&&!inGroup&&p.sync&&services.sync&&arg&&!/^\s*[／/]/.test(text)){
      response.share=arg;
      if(!services.ai)return '已開啟人工訊息同步。';
    }
    if(category==='創作'||category==='角色')return arg?enqueue('ai',arg):ask(n);

    if(category==='工具'){
      if(n==='任務列表'||n==='操作日誌')return listText(p.tasks.map(t=>t.id+' · '+t.name+' · '+t.status));
      if(n==='停止任務'||n==='任務進度'){
        const job=p.tasks.find(t=>t.id===arg);
        if(!job)return '查無任務。'+ask(n);
        if(n==='停止任務'&&active(job)){discard(job,'已取消');response.stop=job.id}
        return job.name+' · '+job.status+(job.result?'\n'+job.result:'');
      }
      if(['提醒','定時任務'].includes(n)){
        if(op==='清除'){p.alerts=[];return '已清除提醒。'}
        if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(one)||!question)return ask(n)+'\n台北時間，到期後於下次互動時提醒。'+listText(p.alerts.map(v=>v.text));
        if(p.alerts.length>=10)return '最多 10 則，輸入 /提醒 清除 可全部移除。';
        let at=Date.parse(today+'T'+one+':00+08:00');
        if(at<=now)at+=86400000;
        p.alerts.push({at,daily:n==='定時任務',text:maxLen(question,150)});
        return '已儲存，於 '+one+' 之後互動時提醒。'+(p.notify?'':'請先 /通知設定 開');
      }
      const tools=services.tools||[], workflows=services.workflows||[];
      if(n==='工具權限'){
        if(isOff(arg)){p.permission=false;for(const t of p.tasks)if(t.type==='mcp'&&active(t))discard(t,'已取消')}
        if(op==='開'&&s.account&&services.mcp)p.permission=true;
        return '已授權唯讀工具 · '+(p.permission?'開':'關')+'\n'+(s.account?'輸入 /工具權限 開 或 關':'請先 /綁定餘溫');
      }
      if(n==='MCP')return 'MCP · '+(services.mcp?'已配置':'未連接')+'\n/工具列表　/工具權限　/工作流　/任務列表';
      if(n==='工具列表'||n==='工具搜索')return listText(tools.filter(t=>norm(t).includes(kind)));
      if(n==='工作流')return listText(workflows);
      if(!services.mcp||!s.account||!p.permission)return '請先綁定餘溫並於 /工具權限 授權已配置的唯讀工具。';
      if(n==='執行工作流'?!workflows.includes(one):!tools.includes(n))return '不在授權清單中。';
      if(usage[n]&&!arg)return ask(n);
      return enqueue('mcp',arg);
    }
    if(Object.hasOwn(fortune,n))return n+' · '+today+'\n'+pick(fortune[n]);
    if(n==='隨機選擇'){const choices=arg.split(/[\s，,、|]+/).filter(Boolean);return choices.length>=2?'我選 '+choices[seed%choices.length]:ask(n)}
    if(n==='故障報告'){
      if(!arg)return ask(n);
      s.reports=[...(s.reports||[]),{now,text:maxLen(arg,240)}].slice(-10);
      return '已記錄在此空間。';
    }
    if(n==='版本更新')return '餘溫 QQ 版 · 支援個人存檔、角色切換、語伴題庫、多人房間及工具任務。';
    if(n==='數據清除'){
      if(kind!=='確認')return '清除你在目前空間的存檔、綁定和遊戲進度。'+ask(n);
      games(s,p,user,'退出遊戲','',seed);
      delete s.people[user];
      if(s.vote)delete s.vote.ballots[user];
      if(!inGroup){response.purge=true;delete s.account;delete s.challenge;delete s.reports}
      return '已清除本空間個人存檔。';
    }
    if(!inGroup)return '請到群組使用 /'+n+'。';
    if(socialName.includes(n)){
      const other=target&&s.people[target];
      if(!other||target===user)return '請 @ 一位使用過本機器人的其他群友。';
      if(n==='送花'||n==='送禮'){
        const cost=n==='送花'?1:3;
        if(p.flowers<cost)return '需要 '+cost+' 朵花，試試 /簽到。';
        p.flowers-=cost;
        if(cost===1)other.flowers++;else other.gifts=(other.gifts||0)+1;
        return p.nick+' 送給 '+other.nick+(cost===1?' 一朵花 🌷':' 一束花 💐');
      }
      return other.nick+pick(({摸摸:['，送你一個輕輕的摸頭。','，給你柔軟的雲朵。'],戳戳:['，叮！收到一個小星星。','，有人輕敲你的門。'],誇誇:['，你願意試試看的勇氣很珍貴。','，今天也謝謝你為大家帶來光。']})[n]);
    }
    if(n==='今日搭子'){
      if(kind==='參加'){p.pair=today;return '已自願參加今日配對。'}
      if(kind==='退出'){delete p.pair;return '已退出配對。'}
      if(p.pair!==today)return ask(n);
      const ids=roster().filter(([,v])=>v.pair===today).map(([k])=>k).sort((a,b)=>dice(today+a)-dice(today+b));
      const buddy=s.people[ids[ids.indexOf(user)^1]];
      return buddy?'今日搭子 · '+buddy.nick:'等待其他群友參加。';
    }
    if(['群友印象','群聊金句','群聊日報'].includes(n)){
      const impression=n==='群友印象',field=impression?'intro':'quote';
      if(n!=='群聊日報'&&op==='撤回'){delete p[field];return '已撤回。'}
      if(n!=='群聊日報'&&op===(impression?'公開':'收錄')&&question)p[field]={text:maxLen(question,120),day:today};
      const lines=roster().map(([,v])=>v[field]&&(n!=='群聊日報'||v[field].day===today)?v.nick+' · '+v[field].text:'').filter(Boolean);
      return n+' · 僅顯示群友自願公開的內容\n'+listText(lines)+(n==='群聊日報'?'':'\n'+ask(n));
    }
    if(n==='投票'){
      const items=arg.split(/[|｜]/).map(x=>maxLen(x.trim(),60)).filter(Boolean);
      if(items.length>=3&&items.length<=9&&(!s.vote||trusted||s.vote.owner===user))s.vote={owner:user,title:items.shift(),items,ballots:{}};
      const v=s.vote;
      if(!v)return ask(n);
      if(/^\d$/.test(arg)&&v.items[+arg-1])v.ballots[user]=+arg;
      return v.title+'\n'+v.items.map((item,i)=>(i+1)+'. '+item+' · '+Object.values(v.ballots).filter(x=>x===i+1).length+' 票').join('\n')+'\n/投票 編號';
    }
    if(n==='接龍'){
      if(arg)s.chain=[...(s.chain||[]),p.nick+' · '+maxLen(arg,50)].slice(-15);
      return s.chain?s.chain.join('\n'):ask(n);
    }
    if(['群規','群公告','群活動'].includes(n)){
      if(arg&&trusted){pol[n]=maxLen(arg,400);if(n==='群活動')s.members=[]}
      return pol[n]||'尚未設定。';
    }
    if(n==='活動報名'){
      if(!pol.群活動)return '目前沒有活動。';
      if(!s.members.includes(user))s.members.push(user);
      return pol.群活動+' · 已報名 '+s.members.length+' 人';
    }
    if(n==='管理面板')return directory('群組')+'\n停用 · '+(pol.off.join('、')||'無')+'\n故障報告\n'+listText((s.reports||[]).map(x=>x.text));
    if(n==='黑名單'||n==='白名單'){
      const list=n==='黑名單'?pol.deny:pol.allow;
      if(!target||!['加入','移除'].includes(op))return ask(n)+'\n已有 '+list.length+' 人';
      if(op==='加入'&&!list.includes(target))list.push(target);
      if(op==='移除'&&list.includes(target))list.splice(list.indexOf(target),1);
    }else if(n==='功能開關'){
      if(!cat||cat==='群組'||!toggle(two))return ask(n);
      pol.off=pol.off.filter(k=>k!==cat);
      if(isOff(two))pol.off.push(cat);
    }else if(n==='關鍵詞設定'){
      if(!question)return ask(n);
      if(norm(question)==='刪除')delete pol.keywords['k:'+op];
      else pol.keywords['k:'+maxLen(op,30)]=maxLen(question,200);
    }else if(n==='冷卻設定'){
      if(!/^\d{1,2}$/.test(arg))return ask(n);
      pol.cooldown=+arg;
    }else if(n==='安靜模式'||n==='群聊記憶開關'){
      if(!toggle(arg))return ask(n);
      if(n==='安靜模式')pol.quiet=!isOff(arg);
      else {
        pol.memory=!isOff(arg);
        if(!pol.memory)for(const v of Object.values(s.people)){
          for(const ctx of Object.values(v.roles)){ctx.memo=[];resetContext(ctx)}
          for(const t of v.tasks)if(t.type==='ai')discard(t,'已清除');
        }
      }
    }else return ask(n);
    return '已更新本群的'+n+'。';
  }
  response.text=maxLen(dispatch(),1700)+(inGroup||erase?'':notification(p,now));
  return response;
}

export function discard(t,status,result){
  for(const key of ['input','memo','history','persona','options','route','guest'])delete t[key];
  t.status=status;
  if(result)t.result=maxLen(result,1400);
}
export function complete(s,user,t,result,now){
  const p=s.people[user],ctx=p.roles['r:'+t.role];
  if(t.type==='ai'&&t.revision!==undefined&&ctx&&ctx.revision===t.revision&&t.history){
    ctx.log=[...ctx.log,{day:dayKey(now),text:t.input,role:'user'},{day:dayKey(now),text:result,role:'assistant'}].slice(-12);
  }
  discard(t,'已完成',result);
}
