import {angelClean,angelThemes,themeOf,angelBtn,angelDay,occasion,safeArt,homeBtn} from './panels.mjs';
import {norm} from '../../qqbot/commands.mjs';

export const receptionKeys='歡迎設定 歡迎開啟 歡迎關閉 歡迎文案 歡迎圖片 歡迎角色 歡迎主題 歡迎按鈕 歡迎延遲 歡迎標註 歡迎風格 歡迎頭像 退群通知'.split(' ');
export const newcomerKeys='歡迎預覽 新人旅程 新人禮包 自我介紹 認識大家 已讀群規 生日祝福'.split(' ');
const welcomeActions={'閱讀群規':'群規','功能菜單':'菜單','新人禮包':'新人禮包','認識大家':'認識大家','開啟新人旅程':'新人旅程','每日簽到':'簽到','遇見角色':'角色列表','學習中心':'學習','遊戲大廳':'遊戲大廳','使用幫助':'幫助'};
const defaultLabels=Object.keys(welcomeActions).slice(0,5);
const concise=(s,n)=>angelClean(s,n).replace(/@/g,'＠');
export const buttonIndex=Object.keys(welcomeActions);
export const deskDefaults=()=>({enabled:false,mention:true,leave:false,delay:3,theme:'angel',host:'Angel',style:'溫柔',labels:[...defaultLabels],copy:'',art:'',avatar:''});
export const deskFor=s=>({...deskDefaults(),...s?.reception});
export function selectTheme(value){
  const i=Number(value)-1;
  return angelThemes.find((r,k)=>[r[0],r[1],r[5]].map(norm).includes(norm(value))||i===k)?.[0];
}
export const themeNames=()=>angelThemes.map(([id,name],i)=>(i+1)+' '+name).join('　');
export function deskConfig(raw){
  const desk=deskDefaults();
  if(!raw||!angelThemes.some(t=>t[0]===raw.theme)||![0,1,3,5].includes(raw.delay)||
    !['溫柔','活潑','簡潔'].includes(raw.style)||!Array.isArray(raw.labels)||!raw.labels.length||
    raw.labels.length>6||raw.labels.some(k=>!buttonIndex.includes(k))||!concise(raw.host,18))return;
  for(const k of ['art','avatar'])if(raw[k]&&!safeArt(raw[k]))return;
  return {...desk,enabled:raw.enabled===true,leave:raw.leave===true,mention:raw.mention===true,delay:raw.delay,theme:raw.theme,
    style:raw.style,host:concise(raw.host,18),copy:concise(raw.copy,170),art:safeArt(raw.art)||'',avatar:safeArt(raw.avatar)||'',labels:[...new Set(raw.labels)]};
}
export function journey(p,s){
  const rules=s.policy?.群規||'尊重彼此，發言前先保護自己和他人的個人資料。請勿騷擾或洗版，其他規定以群公告為準。';
  const done=[p?.readRules===rules,!!p?.intro?.text,!!p?.tried];
  return {rules,done,count:done.filter(Boolean).length};
}
export function welcomeSpec(desk,who={},day=angelDay(Date.now()),seed=0){
  const {groupName,memberCount,nickname,mentions=[],count=0,preview=false,returning=false}=who;
  const festival=occasion(day);
  const phrase={
    溫柔:['很高興遇見你！我是{host}。今天想先看看群規，還是認識一起聊天的朋友？','歡迎來到{group_name}，{nickname}！我是{host}，慢慢逛，從感興趣的事開始就好。'],
    活潑:['嗨，{nickname}！我是{host}。新朋友到站，來挑一個今天想試的活動吧！','歡迎登上{group_name}！我是{host}。要不要一起猜道題？'],
    簡潔:['歡迎加入{group_name}，我是{host}。請先閱讀群規。','你好，{nickname}。我是{host}，下方有本群的新人指南。']
  };
  const vars={group_name:groupName||'本群',nickname:nickname||'新朋友',host:desk.host,join_date:day,date:day,member_count:memberCount??'未提供'};
  const msg=(desk.copy||phrase[desk.style][seed%2]).replace(/\{([a-z_]+)\}/g,(m,key)=>Object.hasOwn(vars,key)?String(vars[key]):m);
  const people=who.total>1?'本次加入 '+who.total+' 人':nickname;
  const title=preview?'歡迎卡預覽':returning?'歡迎回來！':'初次見面，歡迎來到這裡！';
  const buttons=desk.labels.map((label,i)=>angelBtn(label,welcomeActions[label],{primary:label==='開啟新人旅程',wide:i===desk.labels.length-1&&desk.labels.length%2===1}));
  if(!preview)buttons.push(angelBtn('查看歡迎圖','歡迎卡',{primary:true,wide:true}));
  return {kind:'welcome',theme:day.endsWith('12-25')?'stars':day.endsWith('10-31')?'gothic':desk.theme,title,art:desk.art,avatar:who.avatar||desk.avatar,
    mentions:desk.mention?mentions:[],body:[festival,people, msg,groupName?'所屬群聊　'+groupName:'',memberCount!=null?'群組成員　'+memberCount+' 人':'',who.total>1?'新人任務　各自點選旅程查詢':'新人任務　'+count+' / 3'].filter(Boolean).join('\n'),buttons,foot:'ANGEL.NET　·　'+day};
}
export function receptionAction(x){
  const {s,p,e,n,arg,trusted,today,seed,lib}=x,desk=deskFor(s),b=angelBtn;
  const adminBtn=(label,command,opts)=>b(label,command,{admin:true,...opts});
  const item=(title,body,buttons=[])=>({title,body,buttons});
  const no=body=>item('請檢查設定',body,[adminBtn('回到歡迎設定','歡迎設定')]);
  const job=journey(p,s);
  if(!e.group&&n!=='歡迎預覽')return item('群聊專用','請在目標 QQ 群裡操作。');
  if(n==='歡迎預覽')return welcomeSpec(desk,{preview:true,nickname:e.nick||p.nick,groupName:e.groupName,memberCount:e.memberCount,count:job.count,avatar:e.avatar},today,seed);
  if(n==='新人旅程'){
    const steps=['閱讀並確認群規','公開一段自我介紹','試試簽到、運勢或學習'];
    return item('新人旅程　'+job.count+' / 3',steps.map((t,i)=>(job.done[i]?'✓  ':'○  ')+t).join('\n')+'\n'+(p.welcomeGift?'已領取迎新徽章':'完成後可領 100 點星光與迎新徽章。'),
      [b('閱讀群規','群規'),b('自我介紹','自我介紹'),b('今日運勢','今日運勢'),b('新人禮包','新人禮包')]);
  }
  if(n==='已讀群規'){
    if(!p.ruleTicket||p.ruleTicket.text!==job.rules||p.ruleTicket.until<e.now)return item('群規需要重新閱讀','請先查看最新的群規。',[b('閱讀群規','群規')]);
    p.readRules=job.rules;delete p.ruleTicket;
    return item('已確認群規','謝謝你讀完群規。',[b('自我介紹','自我介紹'),b('新人旅程','新人旅程')]);
  }
  if(n==='自我介紹'){
    if(norm(arg)==='撤回'){delete p.intro;return item('已撤回','群友列表不再展示這段介紹。')}
    if(!/^(公開|公开)\s+\S/.test(arg))return item('認識新朋友','只分享你願意公開的興趣，請勿留下真名、學校或聯絡方式。\n/自我介紹 公開 我喜歡聽音樂\n/自我介紹 撤回',[b('寫介紹','自我介紹 公開 ',{input:true}),b('認識大家','認識大家')]);
    p.intro={text:concise(arg.replace(/^\S+\s+/,''),100),day:today};
    return item('已公開自我介紹',p.intro.text,[b('認識大家','認識大家'),b('撤回介紹','自我介紹 撤回',{confirm:'從群友列表撤回這段介紹？'})]);
  }
  if(n==='認識大家'){
    const list=Object.values(s.people).filter(q=>q.intro?.text);
    const pages=Math.max(1,Math.ceil(list.length/5)),page=Math.min(pages,Math.max(1,parseInt(arg)||1));
    return item('認識大家　'+page+'/'+pages,list.slice((page-1)*5,page*5).map(q=>q.nick+'　'+q.intro.text).join('\n')||'還沒有人公開介紹。',[b('自我介紹','自我介紹'),b('新人旅程','新人旅程'),...(pages>1?[b('上一頁','認識大家 '+(page===1?pages:page-1)),b('下一頁','認識大家 '+(page%pages+1))]:[])]);
  }
  if(n==='新人禮包'){
    if(p.welcomeGift)return item('已領取迎新禮包','徽章已收入你的個人檔案。',[b('個人檔案','我的')]);
    if(job.count<3)return item('還差 '+(3-job.count)+' 項任務','完成新人旅程即可領取。',[b('繼續旅程','新人旅程')]);
    p.welcomeGift=today;p.stars=(p.stars||0)+100;
    return item('歡迎加入餘溫','星光積分 +100　·　徽章「初次相遇」\n星光只在本群使用，沒有現金價值。',[b('個人檔案','我的')]);
  }
  if(n==='生日祝福'){
    if(['關','关闭','關閉','取消'].includes(norm(arg))){delete p.bday;return item('已取消生日祝福','已移除生日和提醒設定。')}
    const m=arg.match(/^(?:同意|開|开)\s+(\d\d)-(\d\d)$/);
    if(!m||!Number.isFinite(Date.parse('2000-'+m[1]+'-'+m[2]))||new Date('2000-'+m[1]+'-'+m[2]).toISOString().slice(5,10)!==m[1]+'-'+m[2])
      return item('生日祝福','僅本人可設定，請勿輸入出生年份。群內指令及祝福會公開，台北時間白天合併送出，需群主允許主動消息。輸入 /生日祝福 同意 MM-DD 或 /生日祝福 取消。',p.bday?[b('取消祝福','生日祝福 取消',{confirm:'刪除本群的生日設定？'})]:[]);
    p.bday={day:m[1]+'-'+m[2],user:e.birthdayUser};
    return item('已同意群內生日祝福','已設定 '+p.bday.day+'。可用 /生日祝福 取消。');
  }
  if(!trusted)return item('需要群管理權限','只有本群群主、管理員或獲授權的維護者可修改接待設定。',[b('預覽歡迎卡','歡迎預覽')]);
  const toggle=desk.enabled?'關閉':'開啟';
  if(n==='歡迎設定')return item('ANGEL · 歡迎設定',[
    desk.host+'　·　'+themeOf(desk.theme)[1]+'　·　'+desk.style,
    e.access||'可在連線管理查看訂閱範圍',
    '自動歡迎 '+(desk.enabled?'開':'關')+'　標註 '+(desk.mention?'開':'關')+'　延遲 '+desk.delay+' 秒',
    '退群通知 '+(desk.leave?'開':'關')+'　'+(s.angelDelivery||'尚無發送紀錄'),
    '/歡迎角色 名字　/歡迎圖片　/歡迎頭像',
    '/歡迎風格　/歡迎延遲　/歡迎標註　/退群通知'
    ].join('\n'),[adminBtn(toggle+'歡迎','歡迎'+toggle),b('預覽歡迎卡','歡迎預覽'),adminBtn('修改文案','歡迎文案'),adminBtn('選擇主題','歡迎主題'),adminBtn('編輯按鈕','歡迎按鈕'),adminBtn('管理面板','管理面板')]);
  if(['歡迎開啟','歡迎關閉'].includes(n)){
    const enable=n==='歡迎開啟';
    if(enable&&norm(arg).replace('确','確')!=='確認')return item('允許本群自動歡迎？','有成員加入時，將在本群公開發送一張歡迎卡。需 QQ 允許主動發言。',[adminBtn('確認開啟','歡迎開啟 確認',{confirm:'允許在本群自動發送新人歡迎卡？'}),adminBtn('返回','歡迎設定')]);
    desk.enabled=enable;
    if(!enable)delete s.angelQueue;
  }else if(n==='歡迎延遲'){
    if(!['0','1','3','5'].includes(arg))return no('請輸入秒數，支援 0、1、3、5 秒。例如 /歡迎延遲 3');
    desk.delay=+arg;
  }else if(n==='歡迎標註'||n==='退群通知'){
    if(!['開','關'].includes(norm(arg)))return no('/'+n+' 開 或 /'+n+' 關');
    desk[n==='退群通知'?'leave':'mention']=norm(arg)==='開';
  }else if(n==='歡迎主題'){
    const id=selectTheme(arg);
    if(!id)return item('本群主題',themeNames(),angelThemes.map(([id,title])=>adminBtn(title,n+' '+id)));
    desk.theme=id;
  }else if(n==='歡迎角色'){
    if(!arg)return no('輸入 /歡迎角色 名字。選填餘溫角色全名可一併套用公開頭像。');
    desk.host=concise(arg,18);
    const role=lib.roles.find(r=>r.name===arg);
    desk.avatar=role?safeArt('https://watermelon0307.github.io'+role.avatar)||'':'';
  }else if(n==='歡迎風格'){
    const style=new Map([['温柔','溫柔'],['活泼','活潑'],['简洁','簡潔']]).get(arg)||arg;
    if(!['溫柔','活潑','簡潔'].includes(style))return no('/歡迎風格 溫柔、活潑 或 簡潔');
    desk.style=style;
  }else if(n==='歡迎文案'){
    if(!arg)return no('輸入 /歡迎文案 歡迎加入 {group_name}，{nickname}！\n可用 {join_date}、{host}、{member_count}。用「重設」恢復隨機文案。');
    desk.copy=norm(arg)==='重設'?'':concise(arg,170);
  }else if(n==='歡迎圖片'||n==='歡迎頭像'){
    const v=norm(arg)==='重設'?'':safeArt(arg||e.attachedArt);
    if(v===undefined)return no('請附上已授權且可公開的 QQ 圖片，或指定餘溫圖庫網址。建議橫幅 1200 × 480、頭像正方形。用「重設」還原。');
    desk[n==='歡迎圖片'?'art':'avatar']=v;
  }else if(n==='歡迎按鈕'){
    const labels=arg.split(/[\s,，、]+/).map(i=>buttonIndex[Number(i)-1]);
    if(!labels.length||labels.length>6||labels.some(l=>!l))return no('輸入 /歡迎按鈕 1 2 3 4 5，最多六個。\n'+buttonIndex.map((l,i)=>(i+1)+' '+l).join('　'));
    desk.labels=[...new Set(labels)];
  }
  s.reception=desk;
  return item('已更新本群設定',desk.host+' · '+themeOf(desk.theme)[1]+' · 自動歡迎'+(desk.enabled?'已開啟':'已關閉'),[b('預覽歡迎卡','歡迎預覽'),adminBtn('歡迎設定','歡迎設定')]);
}
