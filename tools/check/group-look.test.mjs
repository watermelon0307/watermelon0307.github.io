// 其他聊天室跟著聊天主題：不用開瀏覽器的部分（node tools/check/group-look.test.mjs）
//   os/group-look.js 的快速美化清單要跟 os/Main.dc.html 一字不差；誰跟主題、誰用自己的顏色；三個頁面的載入順序。
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const read=p=>readFile(new URL('../../'+p,import.meta.url),'utf8');
const [main,look,group,link,css]=await Promise.all(['os/Main.dc.html','os/group-look.js','os/Group.html','os/Link.html','os/group-look.css'].map(read));

// ---------- 清單 ----------
const table=(src,name)=>{
  const at=src.search(new RegExp('\\b'+name+'\\s*=\\s*\\{'));assert(at>=0,'找不到 '+name);
  let i=src.indexOf('{',at),n=0,from=i;for(;;i++){if(src[i]==='{')n++;if(src[i]==='}'&&!--n)break;}
  return vm.runInNewContext('('+src.slice(from,i+1)+')');
};
const plain=o=>JSON.parse(JSON.stringify(o));
const list=name=>{const m=main.match(new RegExp('\\n  '+name+' = (\\[\\[.*\\]\\]);'));assert(m,'找不到 '+name);return plain(vm.runInNewContext(m[1]));};
for(const [mine,theirs] of [['MINE','BMINE'],['THEIRS','BTHEIRS']])
  assert.deepEqual(plain(table(look,mine)),Object.fromEntries(list(theirs).filter(r=>r[2]).map(r=>[r[0],[r[2],r[3]]])),theirs+' 跟私聊的清單不一樣');
assert.deepEqual(plain(table(look,'SHAPE')),Object.fromEntries(list('BSHAPE').map(r=>[r[0],r.slice(2,5)])),'BSHAPE 跟私聊的清單不一樣');

// ---------- 誰跟主題 ----------
const store={};
const doc={documentElement:{classList:{contains:()=>false}},createElement:()=>({}),head:{appendChild(){}}};
const win={WCS:{get:()=>store.style||'warmth',lang:()=>'en',list:[{id:'riso'}],nameOf:x=>'N:'+x.id,on(){}},addEventListener(){}};
vm.runInNewContext(look,{window:win,document:doc,localStorage:{getItem:k=>store[k]??null},MutationObserver:class{observe(){}},setTimeout,clearTimeout});
const LK=win.YWRoomLook;
for(const [s,want] of [[{},true],[{theme:'mist'},true],[{theme:'sage'},false],[{theme:'night'},false],[{theme:'mist',themeOwn:true},false],[{theme:'sage',themeOwn:false},true]])
  assert.equal(LK.follow(s),want,JSON.stringify(s));
store.style='riso';assert.equal(LK.t('now',LK.styleName()),'Now “N:riso”. It changes with your chat theme');

// 節點帶私聊那一套，內容一律跳脫
const html=LK.row({mine:false,who:'a',first:true,last:false,name:'<img>',time:'1:00',body:'ok',quote:{who:'<b>',text:'<i>'},av:'<span class="sf cr-av"></span>'});
assert.match(html,/cr-row cr-their g-first"/);assert.match(html,/xp-bub/);assert.match(html,/var\(--cr-their\)/);assert.match(html,/xq-out/);
assert(!/<img>|<i>/.test(html));
store['warmth.chat.look']=JSON.stringify({shape:'pill',mine:'grass',fs:'l'});
const own=LK.row({mine:true,first:true,last:true,name:'',time:'1:00',body:'ok'});
assert.match(own,/#95E06C/);assert.match(own,/font-size:17px/);assert.match(own,/cr-mine g-first g-last/);assert.equal(LK.shape(),'custom');

// ---------- 載入 ----------
for(const [name,page] of [['Group.html',group],['Link.html',link]]) {
  const at=f=>{const i=page.indexOf('"'+f+'"');assert(i>0,name+' 沒有載 '+f);return i;};
  assert(at('group-look.css')<at('chat-styles.css'),name+'：group-look.css 要在聊天主題前面，主題的規則才蓋得過');
  assert(at('preferences.js')<at('chat-styles.js')&&at('chat-styles.js')<at('group-look.js')&&at('chat-look.js')<at('group-look.js'),name+' 的順序');
}
assert(!/content:\s*"[^"]*[\u4e00-\u9fff]/.test(css),'CSS content 不寫中文');
for(const rule of css.match(/[^{}]*\{[^{}]*backdrop-filter:(?!\s*none)[^{}]*\}/g)||[]) assert.fail('會捲動的地方不用毛玻璃：'+rule.slice(0,80));
assert(Buffer.byteLength(css)<48*1024);
console.log('其他聊天室跟著聊天主題（清單、判斷、載入順序）：通過');
