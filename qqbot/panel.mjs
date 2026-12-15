import {commands,parse,shortcuts,usage,norm,label} from './commands.mjs';
import {library} from './library.mjs';
import {play} from './world.mjs';
const $=key=>document.getElementById(key),host='https://warmth-qq-gateway.yami0307.chatgpt.site';
const icons=[
 'M3 4h7v6H3zM14 4h7v6h-7zM3 14h7v6H3zM14 14h7v6h-7z',
 'M4 4h16v13H10l-6 4zM8 9h8M8 13h4',
 'M17 9a5 5 0 1 1-10 0 5 5 0 1 1 10 0M4 21c0-8 16-8 16 0M19 3l2 2',
 'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 15l3 3 5-5',
 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21c0-10 16-10 16 0z',
 'M4 21V10a8 7 0 0 1 16 0v11zM8 21v-8h8v8M9 9h6',
 'M3 5h13M9 3v2m4 0Q11 15 3 17M6 9l5 5m1 7 5-13 5 13m-8-4h6',
 'M4 10v4m4-8v12m4-16v20m4-15v10m4-7v4',
 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
 'M12 21C-7 9 8 0 12 8c4-8 19 1 0 13Z',
 'M12 6Q7 3 3 4v15q4-1 9 2 5-3 9-2V4q-5-1-9 2v15',
 'M9 3v5m6-5v5M5 8h14v3a7 7 0 0 1-14 0zM12 18v4',
 'M3 3h7v6H3zM14 15h7v6h-7zM7 9v9h7M14 6h5v5',
 'M6 4h12v17H6zM10 3h4v3h-4zM9 13l2 2 4-5',
 'M5 16v-5a7 7 0 1 1 14 0v5l2 2H3zM10 21h4M12 2v2',
 'M4 7h4m4 0h8M4 17h9m4 0h3M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9a3 3 0 1 1 3 3v2m0 3h.1',
 'M2 9l10-5 10 5-10 5zM6 11v6l6 3 6-3v-6m4-2v7',
 'M5 7Q2 7 2 18q1 4 6-2h8q6 6 6 2 0-11-4-11Z M6 12h4m-2-2v4m8-2h.1m2-2h.1',
 'M4 17L16 5l3 3L7 20l-4 1zM14 7l3 3M5 4v6M2 7h6m10 9v5m-2-2h5',
 'M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3zM19 2v4m-2-2h4',
 'M4 6h16v14H4zM8 4v4m8-4v4M4 11h16M9 15h3m3 0h.1',
 'M3 21v-9h6v9m0 0V3h6v18m0 0V8h6v13z',
 'M12 3l8 3v6q-1 6-8 9-7-3-8-9V6zM8 12l3 3 5-6'
];
let data,waiting=false,last='';
const load=()=>data??=Promise.all(['roles/catalog','roles/worlds','os/academy/ja','os/academy/ko'].map(async path=>{
  const res=await fetch('../'+path+'.json');
  if(!res.ok)throw Error('題庫未載入');
  return res.json();
})).then(items=>library(...items,window.AcademyData.LANGS)).catch(err=>{data=null;throw err});
function message(text,me=false){
  const item=document.createElement('div');
  item.textContent=text;
  if(me)item.className='me';
  $('log').append(item);
  if($('log').childElementCount>40)$('log').firstChild.remove();
  $('log').scrollTop=$('log').scrollHeight;
}
const localKey=mode=>'warmth.qq.demo.1.'+mode;
const mode=()=>$('mode').value;
function change(){
  $('log').replaceChildren();$('line').value='';last='';
  const linked=mode()==='linked';
  $('clear').hidden=linked;
  $('note').textContent=linked?'指令會傳送到餘溫 QQ 服務，讀寫你的私人存檔。':'試玩只存在本機。請勿輸入密鑰或私人資料。';
  message(linked?'輸入 /我的 查看已綁定的私人存檔。':mode()==='group'?'這是獨立的群聊試玩空間。可用 /遊戲大廳 開始。':'今天想玩什麼？試試 /簽到，或用 /學習 日文 練習一題。');
}
async function remote(path,body){
  let session=JSON.parse(localStorage.getItem(window.YOWEN_AUTH_CONFIG?.storageKey||'yowen_supabase_auth_v1')||'null');
  session=session?.currentSession??session;
  if(!session?.access_token)throw Error('請先登入餘溫帳號。');
  const res=await fetch(host+'/app/'+path,{method:'POST',redirect:'error',cache:'no-store',headers:{authorization:'Bearer '+session.access_token,'content-type':'application/json'},body:JSON.stringify(body)});
  const answer=await res.json();
  if(!res.ok)throw Error(answer.text||'連線失敗，請稍後再試。');
  return answer.text;
}
async function busy(work){
  if(waiting)return;
  waiting=true;$('mode').disabled=$('run').disabled=true;
  try{await work()}catch(err){message(err instanceof TypeError?'連線失敗，請稍後再試。':err.message)}
  finally{waiting=false;$('mode').disabled=$('run').disabled=false}
}
function showConsole(){
  if(matchMedia('(max-width:760px)').matches)document.querySelector('.console').scrollIntoView({block:'start'});
}
function submit(value){
  if(!value||waiting)return;
  showConsole();
  if(/(?:^wqq_|appsecret|^\w{30,}$)/i.test(value)){message('請在連線管理頁輸入金鑰。');$('line').value='';return}
  last=value;$('line').value='';message(value,true);
  busy(async()=>{
    if(mode()==='linked')return message(await remote('command',{text:value}));
    const lib=await load(),key=localKey(mode());
    const s=JSON.parse(localStorage.getItem(key)||'{}');
    const response=play(s,{now:Date.now(),user:'uSelf',group:mode()==='group'?'demo':'',role:'user',id:crypto.randomUUID(),text:value},lib);
    localStorage.setItem(key,JSON.stringify(s));
    if(response)message(response.text);
  });
}
function choose(name){
  $('search').close();showConsole();
  const cmd=parse('/'+name);
  if(usage[cmd.name]&&!['角色列表','學習','幫助','設定'].includes(cmd.name)){
    $('line').value='/'+name+' ';$('line').focus();message('用法　'+label(cmd.name));return;
  }
  submit('/'+name);
}
shortcuts.forEach((n,i)=>{
  const b=document.createElement('button');
  b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[i]+'"/></svg>';
  b.append(n);b.onclick=()=>{document.querySelector('#buttons .active')?.classList.remove('active');b.classList.add('active');choose(n)};
  $('buttons').append(b);
});
function search(){
  $('results').replaceChildren();
  const q=norm($('query').value.replace(/^[／/]/,''));
  for(const {name,category} of commands.filter(c=>norm(c.category+c.name).includes(q)||parse(q)?.name===c.name)){
    const b=document.createElement('button');
    b.textContent=category+'　'+label(name);b.onclick=()=>choose(name);$('results').append(b);
  }
  if(!$('results').childElementCount)$('results').textContent='找不到符合的指令。';
}
$('entry').onsubmit=e=>{e.preventDefault();submit($('line').value.trim())};
$('pair').onsubmit=e=>{
  e.preventDefault();
  const code=$('code').value.trim().toLowerCase();$('code').value='';
  if(!/^[\da-f]{16}$/.test(code))return message('請輸入 QQ 私聊產生的 16 位綁定碼。');
  busy(async()=>{
    const result=await remote('bind',{code});
    $('mode').value='linked';$('link').open=false;change();message(result);
  });
};
$('mode').onchange=change;
$('browse').onclick=()=>{$('query').value='';search();$('search').showModal();$('query').focus()};
$('close').onclick=()=>$('search').close();$('query').oninput=search;
$('copy').onclick=async()=>{
  const v=$('line').value||last;if(!v)return message('請先選擇指令。');
  try{await navigator.clipboard.writeText(v);$('copy').textContent='已複製';setTimeout(()=>$('copy').textContent='複製指令',1400)}
  catch{$('line').value=v;$('line').select();message('請長按複製。')}
};
$('clear').onclick=()=>{if(!waiting&&mode()!=='linked'&&confirm('清除此試玩空間的存檔？')){localStorage.removeItem(localKey(mode()));change()}};
change();
