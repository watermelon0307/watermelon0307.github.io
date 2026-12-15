import {norm,parse,commands,admin,privateOnly,label} from '../../qqbot/commands.mjs';
import {angelThemes,themeOf,angelBtn,angelPanel,turnKeys,homeBtn,usablePanelButton,angelClean,occasion} from './panels.mjs';
import {receptionAction,receptionKeys,newcomerKeys,selectTheme,themeNames,deskFor,journey} from './concierge.mjs';
const primaryNames='主題 新人旅程 個人中心 每日任務 簽到記錄 吃什麼 食譜 寵物 天氣 表情 收藏表情 音樂 使用記錄 語言列表'.split(' ');
const angelChars=Object.fromEntries('谱譜 注註 确確 欢歡 图圖 钮鈕 礼禮 认認 绍紹 宠寵 题題 档檔 预預 录錄 饭飯 连連 户戶 额額 乐樂 风風 气氣 阅閱 读讀 启啟 迟遲 离離 简簡 帐帳 标標 签簽 关關 员員 择擇 设設 装裝 态態 识識 览覽 头頭 闭閉 页頁 习習 记記'.split(' ').map(s=>[s[0],s[1]]));
const angelNorm=t=>Array.from(norm(t),c=>angelChars[c]||c).join('');
const angelAliases={設置:'設定',檔案:'我的',排行:'排行榜',遊戲:'遊戲大廳',運勢:'今日運勢',管理:'管理面板',歡迎設置:'歡迎設定',新人任務:'新人旅程',歡迎面板:'歡迎預覽',歡迎卡:'歡迎預覽',歡迎卡片:'歡迎預覽',迎新卡:'歡迎預覽',歡迎圖:'歡迎預覽',今天吃什麼:'吃什麼',今日吃什麼:'吃什麼',主頁:'菜單',記錄:'使用記錄',閱讀群規:'群規'};
const allNames=[...receptionKeys,...newcomerKeys,...primaryNames];
const angelMap=new Map(allNames.map(n=>[angelNorm(n),n]));
export function studioParse(text){
  const raw=String(text).trim();
  const [word,...rest]=raw.replace(/^[/／]/,'').split(/\s+/);
  const key=angelNorm(word).replace('歡迎設置','歡迎設定'),arg=rest.join(' ');
  const name=angelMap.get(key);
  if(name&&(/^[/／]/.test(raw)||!arg)){
    const category=receptionKeys.includes(name)||newcomerKeys.includes(name)?'群組':
      name==='語言列表'?'學習':['收藏表情','表情','音樂'].includes(name)?'創作':'日常';
    return {name,arg,category,angel:true};
  }
  if(Object.hasOwn(angelAliases,key)&&(/^[/／]/.test(raw)||!arg)){
    const alias=angelAliases[key];
    if(angelMap.has(angelNorm(alias)))return studioParse('/'+alias+' '+arg);
    return parse('/'+alias+' '+arg);
  }
}
const meals=[
  ['日式蛋包飯','番茄炒飯和嫩蛋，配一碗清湯。','把洋蔥、番茄和熟飯炒香，淋入打散的蛋液，小火煎至全熟後覆在飯上。'],
  ['玉米南瓜濃湯','微甜的南瓜配烤土司。','南瓜切塊煮軟壓成泥，加玉米、牛奶和少許鹽，小火煮滾。'],
  ['青蔬烏龍麵','清爽的菇菇湯底，搭配時蔬。','先把香菇煮熟，加入烏龍麵和青菜煮到熟透，最後用醬油調味。'],
  ['豆腐蔬菜丼','嫩豆腐搭配胡蘿蔔和彩椒。','將豆腐、胡蘿蔔和彩椒丁一起燉熟，用醬油調味，澆在熱飯上。'],
  ['蘑菇白醬麵','蒜香蘑菇、牛奶與義大利麵。','把麵煮熟瀝乾。蒜末和蘑菇炒熟後加牛奶與起司，拌入麵條小火收汁。']
];
const faces={'開心':['(๑˃̵ᴗ˂̵)و','ヽ(･∀･)ﾉ','(✿◡‿◡)'],'驚訝':['Σ(ﾟДﾟ)','(⊙_⊙)','(°ロ°) !'],'加油':['ᕙ( •̀ ᗜ •́ )ᕗ','(ง •̀_•́)ง','( •̀ ω •́ )✧']};
const tracks=[['月光','德布西','夜讀'],['春','韋瓦第','晨間'],['愛之夢第三號','李斯特','午後'],['水之嬉戲','拉威爾','夜讀'],['晨景','葛利格','晨間'],['郭德堡變奏曲','巴哈','午後']];
const makeCard=(title,body,buttons=[])=>({title,body,buttons});
const buttons=(...items)=>items.map(t=>typeof t==='string'?angelBtn(t,t):t);
function studioAction(x){
  const {s,p,e,n,arg,today,seed,lib,services}=x,b=angelBtn;
  if(receptionKeys.includes(n)||newcomerKeys.includes(n))return receptionAction(x);
  if(n==='主題'){
    const id=selectTheme(arg);
    if(id)p.theme=id;
    if(norm(arg)==='重設'||arg==='跟隨群組')delete p.theme;
    return makeCard('個人主題　·　'+themeOf(p.theme||deskFor(s).theme)[1],(p.theme?'僅在此對話套用。':'使用本群或預設主題。')+'\n'+themeNames()+'\n/主題 重設',[...angelThemes.map(([k,title])=>b(title,'主題 '+k)),b('重設','主題 重設')]);
  }
  if(n==='每日任務'){
    const items=[[p.signed===today,'簽到'],[p.fortuneDay===today,'今日運勢'],[p.learnDay===today,'學習']];
    return makeCard('每日任務　'+items.filter(t=>t[0]).length+' / 3',items.map(([done,name])=>(done?'✓ ':'○ ')+name).join('\n'),buttons('簽到','今日運勢','學習'));
  }
  if(n==='簽到記錄'){
    const dates=Array.from({length:7},(_,i)=>new Date(Date.parse(today)-(6-i)*86400000).toISOString().slice(0,10));
    return makeCard('最近七天',dates.map(d=>d.slice(-5)+'　'+(p.signLog?.includes(d)||p.signed===d?'已簽到':'無紀錄')).join('\n'),buttons('簽到','每日任務'));
  }
  if(n==='使用記錄')return makeCard('我的使用記錄',(p.panelLog||[]).slice(-8).reverse().map(v=>v.day.slice(-5)+'　'+v.name).join('\n')||'還沒有操作紀錄。',buttons('我的','每日任務'));
  if(n==='個人中心')return makeCard('個人中心',p.nick+'　·　'+(e.group?'本群':'私聊'),buttons('我的','每日任務','使用記錄','主題','設定','幫助'));
  if(n==='吃什麼'||n==='食譜'){
    if(n==='吃什麼')p.meal=p.meal==null?seed%meals.length:(p.meal+1+seed%(meals.length-1))%meals.length;
    const m=meals[p.meal];
    return m?makeCard(m[0],n==='食譜'?m[2]:m[1],buttons(b('換一道','吃什麼'),b('查看食譜','食譜'))):makeCard('你的食譜','先選一道今天想吃的餐點。',buttons('吃什麼'));
  }
  if(n==='寵物'){
    const pet=p.angelPet??={name:'雲朵',xp:0};
    let msg='每天可以餵食及散步各一次。';
    const op=angelNorm(arg).replace('喂','餵');
    if(['餵食','散步'].includes(op)){
      if(pet[op]!==today){pet[op]=today;pet.xp+=5;msg=op+'完成，親密度 +5'}
      else msg='今天已經'+op+'了，明天再來吧。';
    }
    if(/^取名\s+\S/.test(arg))pet.name=angelClean(arg.slice(3),12);
    return makeCard('雲兔　·　'+pet.name,msg+'\n等級 '+(1+Math.floor(pet.xp/30))+'　親密度 '+pet.xp+'\n/寵物 取名 新名字',[b('餵食','寵物 餵食'),b('散步','寵物 散步'),b('取名','寵物 取名 ',{input:true})]);
  }
  if(n==='音樂'){
    const q=arg==='換一首'?'':arg;
    const result=tracks.filter(t=>!q||angelNorm(t.join(' ')).includes(angelNorm(q)));
    const track=result[seed%result.length];
    return makeCard('小小音樂室',track?'《'+track[0]+'》　'+track[1]+'\n'+track[2]+'選曲　·　/音樂 關鍵詞 搜尋內建曲單':'內建曲單沒有這首歌，換個關鍵詞試試。',['晨間','午後','夜讀','換一首'].map(t=>b(t,'音樂 '+t)));
  }
  if(n==='表情'||n==='收藏表情'){
    const fav=p.faces??=[];
    if(n==='收藏表情'){
      if(p.face&&!fav.includes(p.face)&&fav.length<20)fav.push(p.face);
      return makeCard('收藏的顏文字',fav.join('\n')||'先在工坊挑一個顏文字。',buttons('表情'));
    }
    const k=angelNorm(arg).replace('讶','訝');
    const arr=Object.hasOwn(faces,k)?faces[k]:null;
    if(arr)p.face=arr[seed%arr.length];
    return makeCard('顏文字工坊',arr?p.face:'選一種心情，挑選可收藏的顏文字。',[...Object.keys(faces).map(t=>b(t,'表情 '+t)),b('加入收藏','收藏表情'),...(services.media?[b('製作表情包','表情包 ',{input:true})]:[])]);
  }
  if(n==='語言列表')return makeCard('語言研究所','選擇一種語言開始練習。',Object.keys(lib.banks).filter(k=>lib.banks[k].length).slice(0,8).map(k=>b(lib.names[k],'學習 '+lib.names[k])));
  if(n==='天氣'){
    if(arg&&/^[\p{L} ·-]{1,28}$/u.test(arg)){
      x.response.city=arg;
      return makeCard('天氣查詢','查詢中…');
    }
    return makeCard('城市天氣','只傳城市名稱給 Open-Meteo，不使用定位。輸入 /天氣 城市 查詢三天預報。',['台北','東京','上海','香港'].map(t=>b(t,'天氣 '+t)));
  }
}

export function studioDispatch(x){
  const card=studioAction(x);
  x.response.card=card;
  return card.body||card.title;
}
export function studioDecorate(x){
  const {s,p,e,n,arg,today,reply,trusted,services,lib}=x,b=angelBtn;
  const desk=deskFor(s);
  if(!p||reply.directAnswer||reply.bind||reply.share||reply.purge)return;
  const nav=buttons('我的','每日任務','成就');
  if(['簽到','今日運勢','學習','答題','吃什麼','寵物','表情'].includes(n))p.tried=true;
  if(n==='今日運勢')p.fortuneDay=today;
  if(n==='答題'&&/答對了|收進錯題本/.test(reply.text))p.learnDay=today;
  if(!['聊天','角色問答','使用記錄'].includes(n))p.panelLog=[...(p.panelLog||[]).slice(-14),{name:n,day:today}];
  const trial=e.group&&p.tried&&!p.welcomeGift?[b('新人旅程','新人旅程')]:[];
  const profile='星光 '+(p.stars||0)+'　·　'+(p.welcomeGift?'初次相遇徽章':'新人任務 '+journey(p,s).count+' / 3');
  let card=reply.card;
  const info=(title,actions,extra='')=>makeCard(title,reply.text+(extra?'\n'+extra:''),actions);
  if(!card){
    if(n==='簽到')card=info('每日簽到',buttons('簽到記錄','每日任務','我的',...trial),'連續 '+(p.streak||1)+' 天　·　'+today);
    else if(n==='我的'||n==='成就')card={...info(n==='我的'?'個人檔案':'我的成就',buttons('背包','主題','每日任務','使用記錄',...trial),e.group?profile:'星光 '+(p.stars||0)),kind:e.avatar?'portrait':'hub',avatar:e.avatar};
    else if(n==='群規'&&e.group&&!arg){
      const j=journey(p,s);
      p.ruleTicket={text:j.rules,until:e.now+300000};
      card=makeCard(s.policy.群規?'本群群規':'基本公約 · 本群尚未設定群規',j.rules,buttons(b('我已閱讀','已讀群規'),b('新人旅程','新人旅程')));
    }else if(n==='群規'&&e.group)card=trusted?info('已更新本群群規',buttons('群規','管理面板')):makeCard('需要群管理權限','只有授權管理員可以修改群規。',buttons('群規'));
    else if(n==='學習'||n==='錯題本'||n==='答題'||n==='學習報告'){
      const task=p.study?.current;
      const q=lib.banks[task?.key]?.find(t=>t.id===task.id);
      if(n==='學習'&&!arg)card=makeCard('餘溫語言研究所','從餘溫題庫選一種語言，直接在 QQ 作答。',buttons(b('日本語','學習 日文'),b('한국어','學習 韓文'),b('English','學習 英文'),b('更多語言','語言列表'),'錯題本','學習報告'));
      else if(q&&reply.text.includes('/答題'))card=info('語言練習',q.o.map((_,i)=>b('ABCDEFGH'[i],'答題 '+'ABCDEFGH'[i])));
      else card=info('語言研究所',buttons('學習','錯題本','學習報告',...trial));
    }else if(n==='角色列表'){
      const m=reply.text.match(/^角色庫 (\d+) \/ (\d+)/);
      const names=reply.text.split('\n').slice(1,-1).map(t=>t.split(' · ')[0]).filter(name=>lib.roles.some(r=>r.name===name));
      const actions=names.slice(0,4).map(name=>b(name,'召喚 '+name));
      if(m&&+m[2]>1&&(!arg||/^\d+$/.test(arg)))actions.push(...turnKeys(+m[1],+m[2],'角色列表').slice(0,2));
      actions.push(b('搜尋角色','角色列表 ',{input:true}));
      card=info('角色中心',actions);
    }else if(['召喚','切換','角色資料','角色世界書'].includes(n)){
      const active=lib.roles.find(r=>r.id===p.role);
      card={...info('角色中心',active?buttons('角色資料','角色世界書','角色心情','角色列表'):buttons('角色列表')),kind:active&&n==='角色資料'?'portrait':'hub',avatar:active?'https://watermelon0307.github.io'+active.avatar:''};
    }else if(commands.some(c=>c.name===n&&c.category==='遊戲'))card=gameCard(x);

    else if(['今日運勢','今日人設','今日身份'].includes(n))card=info('今天的你',buttons('今日運勢','今日人設','今日身份','吃什麼',...trial));
    else if(['群公告','群活動','管理面板'].includes(n))card=info('群聊導覽',buttons('群規','群公告','群活動','新人旅程',...(trusted?[b('歡迎設定','歡迎設定',{admin:true})]:[])));
    else if(n==='設定')card=info('偏好設定',buttons('主題','回覆模式','通知設定',b('修改暱稱','設定 暱稱 ',{input:true})));
    else if(['幫助','功能搜索'].includes(n))card=helpCard(arg,!!e.group,trusted,s.policy,services);
    else if(['MCP','工作流','工具列表','工具權限','操作日誌','任務列表','任務進度'].includes(n)){
      const flows=n==='工作流'&&p.permission&&services.mcp?services.workflows.slice(0,4).filter(t=>/^[\p{L}\d_-]{1,24}$/u.test(t)).map(t=>b(t,'執行工作流 '+t,{confirm:'執行這個已授權的唯讀工作流？'})):[];
      const more=buttons('任務列表','操作日誌');
      if(services.mcp)more.unshift(b('工作流','工作流'));
      if(p.permission||services.mcp&&s.account)more.push(b(p.permission?'撤回授權':'工具授權','工具權限 '+(p.permission?'關':'開'),{confirm:p.permission?'撤回工具授權？':'允許使用已綁定帳號的唯讀工具？'}));
      else if(!s.account)more.push(b('綁定餘溫','綁定餘溫'));
      card=info('萬物互聯',[...flows,...more]);
    }else if(reply.job)card=info('處理中',e.group?[]:[b('任務進度','任務進度 '+reply.job),b('停止任務','停止任務 '+reply.job,{confirm:'停止此任務？'})]);
    else if(n==='數據清除'&&arg!=='確認')card=info('確認清除',buttons(b('清除我的資料','數據清除 確認',{confirm:'永久清除此空間的個人資料？'})));
    else if(['背包','回覆模式','通知設定'].includes(n))card=info('個人中心',nav);
    else if(n==='狀態')card=info('系統狀態',buttons('狀態','幫助'));
  }
  if(!card)return;
  const filtered=(card.buttons||[]).filter(v=>usablePanelButton(v,!!e.group,trusted,s.policy,services));
  const actions=filtered.slice(0,8);
  if(!actions.some(v=>v.command==='菜單'))actions.push({...homeBtn(),wide:true});
  return angelPanel({theme:p.theme||desk.theme,...card,buttons:actions});
}

function helpCard(query,group,trusted,pol,services){
  const words=query.replace(/\d+$/,'').trim(),key=angelNorm(words);
  const entries=commands.concat([...new Set(allNames)].map(name=>studioParse('/'+name)));
  const found=entries.filter(c=>{
    if(!group&&(c.category==='群組'||admin.includes(c.name))&&!['歡迎預覽','數據清除','故障報告','版本更新'].includes(c.name))return false;
    if(group&&(c.category==='工具'||privateOnly.includes(c.name)))return false;
    if(!trusted&&(receptionKeys.includes(c.name)||admin.includes(c.name)||pol.off.includes(c.category)))return false;
    if(!services.media&&['表情包','生成表情包','GIF','語音','音效','畫圖','頭像','角色語音'].includes(c.name))return false;
    return !key||angelNorm(c.name+' '+c.category).includes(key);
  });
  const total=Math.max(1,Math.ceil(found.length/9)),page=Math.min(total,Math.max(1,Number(query.match(/\d+$/)?.[0])||1));
  const items=found.slice((page-1)*9,page*9).map(c=>label(c.name));
  const quick=[angelBtn('搜尋功能','功能搜索 ',{input:true}),angelBtn('系統狀態','狀態')];
  if(total>1&&/^[\p{L} ]{0,20}$/u.test(words))quick.push(...turnKeys(page,total,'幫助'+(words?' '+words:'')).slice(0,2));
  return {title:'使用說明　'+page+' / '+total,body:items.join('\n')||'找不到這個功能，換個關鍵詞試試。',buttons:quick};
}

function gameCard({e,s,n,reply}){
  const b=angelBtn,rooms=Object.values(s.rooms||{}),room=rooms.find(r=>r.members.includes(e.user));
  const next=[];
  if(['遊戲大廳','排行榜'].includes(n)&&!room){
    next.push(...buttons('猜動漫','猜角色','劇本殺','禁語派對','TRPG'));
    for(const r of rooms.filter(r=>!r.started&&r.members.length<12).slice(0,2))next.push(b('加入 '+r.id,'加入房間 '+r.id));
  }
  if(room){
    if(!room.started){
      if(!room.ready.includes(e.user))next.push(b('準備','準備'));
      if(room.members[0]===e.user)next.push(b('開始遊戲','開始遊戲'));
    }else if(room.kind==='TRPG'||room.kind==='禁語派對'){
      if(room.members[room.turn]===e.user)next.push(b('下一步','行動 ',{input:true}));
    }else next.push(b('作答','作答 ',{input:true}));
    next.push(b('刷新房間',room.kind),b('退出遊戲','退出遊戲',{confirm:'要退出目前的房間嗎？'}));
  }
  if(n!=='遊戲大廳')next.push(b('遊戲大廳','遊戲大廳'));
  if(n!=='排行榜')next.push(b('排行榜','排行榜'));
  return makeCard(room?'遊戲房間 '+room.id:'娛樂中心',reply.text,next);
}
