import {norm,parse,admin,privateOnly} from '../../qqbot/commands.mjs';

// Only public artwork is served by Pages. All user data is bound in the QQ payload.
export const angelThemes=[
  ['angel','冰藍天使','#87AEF5','#F5F8FF','#173565','AURORA'],
  ['gothic','黑紅地雷系','#EE5476','#210F23','#FFF1F6','NOCTURNE'],
  ['rabbit','軟綿綿兔兔','#E28C83','#FFF6EB','#6B3347','COTTON'],
  ['silver','銀色終端','#617DAB','#DEE8F7','#172643','CHROME'],
  ['stars','星夢物語','#BCA3F7','#211D46','#F9F3FF','STARDUST'],
  ['paper','白紙日記','#A88466','#FFF9EC','#483927','JOURNAL'],
  ['sakura','櫻花物語','#F28DAD','#FFF2F6','#77344F','BLOOM']
];
export const artRoot='https://watermelon0307.github.io/qqbot/angel/';
export const themeOf=id=>angelThemes.find(t=>t[0]===id)||angelThemes[0];
export const angelClean=(v,n=180)=>Array.from(String(v??'').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu,' ').replaceAll('<','＜').replaceAll('>','＞').trim()).slice(0,n).join('');
const md=s=>String(s).replace(/[\\\[\]_*~#<>\x60]/g,c=>'＼［］＿＊～＃＜＞｀'['\\[]_*~#<>\x60'.indexOf(c)]);
export const angelBtn=(label,command,opts={})=>({label,command,...opts});
export const homeBtn=()=>angelBtn('回到主頁','菜單',{wide:true});
export const angelDay=now=>new Date(now+28800000).toISOString().slice(0,10);
export const occasion=day=>({'01-01':'新年快樂','12-25':'聖誕快樂','12-31':'跨年愉快','04-22':'世界地球日','10-31':'萬聖夜快樂'})[day.slice(-5)];
export function safeArt(value){
  try{
    const u=new URL(value);
    if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||value.length>400||/[\s()<>"\\]/.test(value))return;
    if(u.hostname==='watermelon0307.github.io'&&/^\/(?:avatars|qqbot\/angel)\/[\w.-]+\.(?:png|webp|jpg|jpeg|gif)$/i.test(u.pathname))return u.href;
    if(/^(?:(?:[a-z0-9-]+\.)*qpic\.cn|(?:[a-z0-9-]+\.)*qlogo\.cn|multimedia\.nt\.qq\.com|(?:[a-z0-9-]+\.)*gtimg\.cn)$/.test(u.hostname))return u.href;
  }catch{}
}
export function panelCommand(s){
  const value=typeof s==='string'?s:'';
  return value.startsWith('angel:/')&&value.length<=104&&!/[\n\r<>]/.test(value)?value.slice(6):null;
}
const navCommands=new Set('菜單 幫助 角色列表 角色資料 角色世界書 遊戲大廳 排行榜 學習 學習報告 錯題本 簽到 今日運勢 今日人設 我的 背包 成就 設定 狀態 群規 群活動 群公告 新人旅程 新人禮包 認識大家 歡迎預覽 主題 每日任務 吃什麼 食譜 寵物 音樂 表情 天氣 收藏表情 回覆模式 任務列表 工作流 MCP 工具列表 個人中心 使用記錄 簽到記錄'.split(' '));
export function allowedTap(s){
  const [first]=s.replace(/^\//,'').split(' ');
  return navCommands.has(first)&&!/^\/(?:群規|群活動|群公告|設定|回覆模式) /.test(s);
}
function keyButton(b,i,callback){
  const command='/'+b.command;
  const tap=callback&&!b.input&&!b.admin&&!b.confirm&&allowedTap(command);
  const action={type:tap?1:2,permission:{type:2},data:tap?'angel:'+command:command,unsupport_tips:'請輸入 '+command};
  if(!tap)action.enter=!b.input;
  if(b.confirm)action.modal={content:angelClean(b.confirm,38),confirm_text:'確認',cancel_text:'取消'};
  return {id:'ag'+i,render_data:{label:angelClean(b.label,10),style:b.primary?4:b.muted?0:1},action};
}
function keyboard(buttons,callback){
  const rows=[];let pair=[];
  const flush=()=>{if(pair.length)rows.push({buttons:pair});pair=[]};
  buttons.forEach((b,i)=>{
    if(b.wide)flush();
    pair.push(keyButton(b,i,callback));
    if(b.wide||pair.length===2)flush();
  });
  flush();
  if(rows.length>5)throw Error('panel row limit');
  return {content:{rows}};
}

// One card, independent text / markup / native controls. No user strings in commands.
export function angelPanel({title,body='',theme,kind='hub',buttons=[],art,avatar,mentions=[],callback=false,foot='',group=false}){
  const palette=themeOf(theme);
  const banner=safeArt(art)||artRoot+palette[0]+'-'+(kind==='welcome'?'welcome':'hub')+'.png';
  const photo=safeArt(avatar);
  const tag=mentions.filter(x=>typeof x==='string'&&/^[\w-]{1,128}$/.test(x)).slice(0,8).map(x=>'<qqbot-at-user id="'+x+'" />').join(' ');
  const head=angelClean(title,62);
  const copy=String(body).split(/\r?\n/).map(line=>angelClean(line,500)).join('\n').slice(0,1550);
  const links=buttons.filter(b=>b&&b.label&&b.command);
  const hints=links.filter(b=>b.command!=='菜單').map(b=>'/'+b.command);
  const fallback=[head,copy,foot,hints.length?hints.join('　'):'',links.some(b=>b.command==='菜單')?'/菜單':''].filter(Boolean).join('\n').slice(0,1920);
  const words=[tag,'## '+md(head),md(copy).replaceAll('\n','\r'),md(foot)].filter(Boolean);
  const images=['!['+palette[5]+' #1200px #480px]('+banner+')',photo?'![portrait #96px #96px]('+photo+')':''].filter(Boolean);
  const rich=[...images,...words].join('\r');
  const plainKeys=links.length?keyboard(links,false):undefined;
  return {angel:true,text:fallback,markdown:rich,shortMarkdown:words.join('\r'),keyboard:group&&callback&&links.length?keyboard(links,true):plainKeys,
    ordinary:plainKeys,theme:palette[0],kind,banner};
}

export function turnKeys(page,count,cmd='菜單'){
  const prev=(page+count-2)%count+1,next=page%count+1;
  return [angelBtn('上一頁',cmd+' '+prev,{muted:true}),angelBtn('下一頁',cmd+' '+next),homeBtn()];
}

export function usablePanelButton(b,inGroup,trusted,pol,services){
  if(!b||b.admin&&!trusted)return false;
  if(!inGroup&&['新人禮包','認識大家','新人旅程','群規','自我介紹'].includes(b.command))return false;
  const c=services.lookup?.('/'+b.command)??parse('/'+b.command);
  if(!c)return true;
  if(inGroup&&(privateOnly.includes(c.name)||c.category==='工具'))return false;
  if(admin.includes(c.name)&&(!trusted||!inGroup))return false;
  if(!trusted&&pol?.off?.includes(c.category))return false;
  if(['角色日記','角色心情','角色茶話會'].includes(c.name)&&!services.ai)return false;
  return true;
}
