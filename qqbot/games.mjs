import {norm,findCommand} from './commands.mjs';
const quizzes={
  猜動漫:[['動畫開場的片頭曲，常用哪兩個英文字母簡稱？','op'],['一秒鐘播放的影格數，英文簡稱是？','fps'],['動畫結尾的片尾曲，常用哪兩個英文字母簡稱？','ed'],['把故事拆成一格一格的鏡頭草圖，稱為什麼？','分鏡']],
  猜角色:[['我守在海岬，夜裡為船隻點燈。這是什麼職業？','守塔人|燈塔守衛|燈塔看守人|守塔員'],['我每天在清晨烤出有麥香的金黃小山，我是誰？','麵包師|麵包師傅|烘焙師'],['我帶著郵袋，把遠方的思念送到你門前。','郵差|郵遞員']],
  劇本殺:[['月台失物案 · 誰拿錯了藍傘？\n阿舟搭 8 點車離開，阿梨 9 點抵達，小雨整早在家。監視器顯示 9 點十分，拿傘的人才走出月台。\n請輸入嫌疑人名字。','阿梨'],['花房之謎 · 小滿穿球鞋，阿青穿雨靴，澄澄今天赤腳。遺失的盆栽旁只有一雙雨靴印。誰搬走了盆栽？','阿青']]
};
const kinds=[...Object.keys(quizzes),'禁語派對','TRPG'];
const gameTip='選一種玩法\n'+kinds.map(k=>'/'+k).join('　')+'\n/創建房間 遊戲名　/加入房間 房號\n/準備　/開始遊戲　/退出遊戲';
function question(room){
  if(room.kind==='禁語派對')return '輪流用 /行動 說一句話，避開「'+room.word+'」。撐過三輪就過關。';
  if(room.kind==='TRPG')return ['星郵局 · 你們撿到一封寄往昨天的信。\n/行動 拆信　/行動 送信', '紙上浮出失落的星圖。\n/行動 追星　/行動 回家','郵筒裡傳來鐘聲。\n/行動 敲門　/行動 等待'][room.stage];
  return quizzes[room.kind][room.index][0]+'\n/作答 答案';
}
export function games(s,p,user,name,arg,seed,enqueue){
  const rooms=s.rooms??={}, entries=Object.values(rooms);
  const r=entries.find(t=>t.members.includes(user));
  const nick=id=>s.people[id]?.nick||'旅人';
  if(name==='遊戲大廳')return gameTip+'\n'+(entries.map(t=>'#'+t.id+' '+t.kind+' · '+t.members.length+'人 '+(t.started?'遊戲中':'等候中')).join('\n')||'暫無房間');
  if(name==='排行榜')return '遊戲積分\n'+(Object.values(s.people).filter(v=>v.score).sort((a,b)=>b.score-a.score).slice(0,10).map((v,i)=>[i+1,v.nick,v.score].join(' · ')).join('\n')||'歡迎參賽');
  if(name==='退出遊戲'){
    if(!r)return '目前沒有參加遊戲。';
    r.members=r.members.filter(id=>id!==user);
    r.ready=r.ready.filter(id=>id!==user);
    if(!r.members.length)delete rooms[r.id];
    else r.turn%=r.members.length;
    return '已退出房間 '+r.id;
  }
  if(r&&(name==='創建房間'||name==='加入房間'||kinds.includes(name)))return '已在房間 '+r.id+' · '+r.kind+'\n'+(r.started?question(r):'/準備　/開始遊戲');
  if(name==='創建房間'||kinds.includes(name)){
    const kind=name==='創建房間'?(findCommand(arg)?.name||'猜動漫'):name;
    if(!kinds.includes(kind)||(name==='創建房間'&&arg&&!findCommand(arg)))return gameTip;
    if(entries.length>=50)return '本群房間已滿。';
    const id=String(s.lastRoom=(s.lastRoom||1000)+1);
    rooms[id]={id,kind,members:[user],ready:[user],turn:0,stage:0,index:seed%(quizzes[kind]?.length||1),word:['可以','星星','所以'][seed%3]};
    return '房間 '+id+' · '+kind+'\n群友輸入 /加入房間 '+id+' 再 /準備\n房主輸入 /開始遊戲，也可單人開局。';
  }
  if(name==='加入房間'){
    const target=/^\d+$/.test(arg)&&rooms[arg];
    if(!target||target.started||target.members.length>=12)return '無法加入，請用 /遊戲大廳 查看開放房間。';
    target.members.push(user);
    return '已加入 '+arg+'，請輸入 /準備';
  }
  if(!r)return gameTip;
  if(name==='準備'){
    if(!r.ready.includes(user))r.ready.push(user);
    return '已準備 '+r.ready.length+' / '+r.members.length;
  }
  if(name==='開始遊戲'){
    if(r.members[0]!==user)return '請由房主開始遊戲。';
    if(r.ready.length!==r.members.length)return '等待其他玩家 /準備';
    r.started=true;
    return question(r);
  }
  if(!r.started||!arg)return r.started?question(r):'等待房主 /開始遊戲';
  const finish=(text,winners)=>{
    for(const id of winners)s.people[id].score++;
    delete rooms[r.id];
    return text+'　'+(winners.length?'得分者 '+winners.map(nick).join('、')+' 各獲 1 分。':'本輪結束。');
  };
  if(quizzes[r.kind])return quizzes[r.kind][r.index][1].split('|').map(norm).includes(norm(arg))?finish('猜對了！',[user]):'再想一想。\n'+question(r);
  if(user!==r.members[r.turn])return '輪到 '+nick(r.members[r.turn])+'。';
  if(r.kind==='禁語派對'){
    if(norm(arg).includes(r.word))return finish('說到禁語了！',r.members.filter(k=>k!==user));
    if(++r.turn===r.members.length){r.turn=0;r.stage++}
    return r.stage===3?finish('全員過關！',r.members):'安全，下一位是 '+nick(r.members[r.turn]);
  }
  const options=[['拆信','送信'],['追星','回家'],['敲門','等待']][r.stage];
  const choice=options.indexOf(norm(arg));
  if(choice<0)return question(r);
  r.turn=(r.turn+1)%r.members.length;
  if(!r.stage){r.stage=choice+1;return question(r)+'\n輪到 '+nick(r.members[r.turn])}
  const ending=['你們發現了星星的故鄉。','昨晚遺忘的夢正等在家門口。','昨天的郵差送來明天的日出。','時鐘倒轉一格，信安穩地回到寄件人手中。'][(r.stage-1)*2+choice];
  const text=finish(ending,r.members);
  return enqueue('ai','以星郵局跑團主持人身分，依據以下結局補述一段溫暖的冒險尾聲。'+ending,text);
}
