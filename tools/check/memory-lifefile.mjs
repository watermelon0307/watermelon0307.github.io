// Called from memory-correction.e2e.mjs after the memory fixtures (window.memProbe) are ready.
// 生命檔案（os/LifeFile.html）的「查看來源」（2026-12-17，L2），在真的外殼、真的 SQLite 裡走一遍：
// 1. 經歷裡「記下了 1 件事」→ 查看來源 → 那一次記下的記憶 → 更正：之後聊天召回（ywRecallRows、送給模型的 context）是新的說法，
//    舊的只出現在「原本記成…是錯的」那句；刪除 → 召回裡沒有；復原 → 又有了
// 2. 另一筆經歷「這段不對」＋寫哪裡不對：從生命檔案（畫面與 /life）拿掉、各種類筆數跟著少、寫的話存成一則你寫的記憶（聊天召回得到），
//    「拿掉的經歷」→ 復原：回到經歷、設定清空（寫下的更正記憶留著）
// 3. 整段沒有叫模型；手機 390×844、iPad 820×1180：沒有左右捲動、按鈕至少 44px、字至少 11px、沒有「他／她」
//    MEMFIX_SHOTS=資料夾 存截圖。
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';

const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label,ms=12000) {
  const t=Date.now();let last;
  while(Date.now()-t<ms){try{last=await fn();if(last)return last;}catch(e){last=e&&e.message;}await sleep(120);}
  throw new Error('等不到：'+label+(last?'（'+String(last).slice(0,160)+'）':''));
}
const layout=(fr)=>fr.evaluate(()=>{
  const vw=innerWidth, sc=document.getElementById('lf-scroll'), sb=document.getElementById('lf-sheet-b');
  const over=sc.scrollWidth>sc.clientWidth+1||sb.scrollWidth>sb.clientWidth+1||document.documentElement.scrollWidth>vw+1;
  const vis=(e)=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden';};
  const out=[...document.querySelectorAll('#lf *')].filter(e=>{if(e.closest('.lf-kinds, .lf-tbl-w'))return false;const r=e.getBoundingClientRect();return r.width>0&&(r.right>vw+1||r.left<-1);}).map(e=>String(e.className||e.tagName)).slice(0,6);
  const small=[...document.querySelectorAll('#lf button')].filter(vis).filter(b=>!b.closest('[inert]')).filter(b=>{const r=b.getBoundingClientRect(),pad=b.classList.contains('wk-round')?6:0;return r.height+pad<43.5||r.width+pad<43.5;}).map(b=>(b.textContent||b.getAttribute('aria-label')||'').trim().slice(0,14)+' '+Math.round(b.getBoundingClientRect().width)+'×'+Math.round(b.getBoundingClientRect().height));
  const tiny=[...document.querySelectorAll('#lf *')].filter(e=>[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&vis(e)&&parseFloat(getComputedStyle(e).fontSize)<11).map(e=>String(e.className||e.tagName)).slice(0,6);
  return {over,out,small,tiny,heShe:(document.getElementById('lf').innerText.replace(/其他/g,'').match(/.{0,12}[他她].{0,12}/)||[''])[0]};
});
const layoutOk=(L)=>!L.over&&!L.out.length&&!L.small.length&&!L.tiny.length&&!L.heShe;

export async function lifeFile(page,base) {
  const checks={}, problems={}, shots=process.env.MEMFIX_SHOTS||'';
  if(shots)mkdirSync(shots,{recursive:true});
  let n=0;
  const shot=async(name)=>{if(!shots)return;await sleep(400);await page.screenshot({path:join(shots,String(++n).padStart(2,'0')+'-'+name+'.png')});};
  const look=async(fr,key)=>{const L=await layout(fr);checks['layout.'+key]=layoutOk(L);if(!layoutOk(L))problems[key]=L;};
  const before='每週三晚上一起練鋼琴', after='每週四晚上一起練鋼琴', note='那天是去山上看日出，不是去海邊';
  // 準備：一位角色、一間私聊、一則記憶＋同一次整理寫的「記下了 1 件事」足跡，另外幾筆經歷
  await page.evaluate(async({before})=>{
    const app=YWVecMemApp,{db}=app,f=memProbe,now=app.now().getTime();
    f.addRoom('keeper','keeper_room');
    f.message('keeper_room','keeper_hello','最近好嗎？',{},'user',now-3*864e5);
    for(let i=0;i<4;i++)f.message('keeper_room','keeper_h'+i,'今天也辛苦了 '+i,{},i%2?'keeper':'user',now-60000+i);
    const at=now-2*864e5;
    db.run("INSERT INTO memories(id,character_id,kind,content,state,source,created_at) VALUES('keeper_mem','keeper','promise',?,'','chat',?)",before,at);
    db.run("INSERT INTO memories(id,character_id,kind,content,state,source,created_at) VALUES('keeper_old','keeper','fact','很久以前記的別的事','','chat',?)",at-864e5);
    const fp=(id,kind,title,detail,t,src)=>db.run('INSERT INTO footprints(id,character_id,kind,title,detail,created_at,src) VALUES(?,?,?,?,?,?,?)',id,'keeper',kind,title,detail,t,src);
    fp('fp_keep_mem','memory','記下了 1 件事',before,at+3,null);
    fp('fp_keep_sea','life','和你一起去了海邊','🗺️',now-864e5,null);
    fp('fp_keep_call','call','和你通了 12 分鐘的電話','',now-5*36e5,null);
    fp('fp_keep_post','post','發了一則動態','今天的天空很藍。',now-3*36e5,'record');
    await YWVecMem.rebuild('keeper');
    // 從這裡開始：模型的任何呼叫都記下來（生命檔案、來源、更正、拿掉都不該叫模型；/life 只讀 llm.get().name）
    window.__lfModel=[];
    app.llm.get=()=>({name:'offline',stream:async(i)=>{window.__lfModel.push('stream '+(i&&i.purpose));return '';},complete:async(i)=>{window.__lfModel.push('complete '+(i&&i.purpose));return '';}});
  },{before});
  await page.waitForFunction(()=>window.WarmthOS&&document.getElementById('root')&&document.getElementById('root').children.length,null,{timeout:30000});
  await page.evaluate(()=>{sessionStorage.setItem('warmth.life.char','keeper');sessionStorage.setItem('warmth.life.tab','exp');WarmthOS.nav('LifeFile.html',{});});
  const fr=await until(()=>page.frames().find(f=>f.url().includes('/os/LifeFile.html')),'生命檔案打開');
  await until(()=>fr.evaluate(()=>document.querySelectorAll('.lf-ex').length===4),'經歷四筆',20000);
  const row=(id)=>'.lf-ex[data-id="'+id+'"]';
  checks.everyRowHasSource=await fr.evaluate(()=>[...document.querySelectorAll('.lf-ex')].every(r=>{const b=r.querySelector('[data-a="src"]');return b&&b.textContent.trim()==='查看來源'&&/^查看來源：/.test(b.getAttribute('aria-label'));}));
  await look(fr,'phone.list');
  await shot('phone-exp');

  // 1. 記憶的來源 → 更正
  await fr.click(row('fp_keep_mem')+' [data-a="src"]');
  await until(()=>fr.evaluate(()=>document.querySelector('#lf-sheet.on .lf-mem')),'來源抽屜列出記憶');
  const sheet=await fr.evaluate(()=>({title:document.getElementById('lf-sheet-t').textContent,mems:[...document.querySelectorAll('.lf-mem .lf-mem-c')].map(x=>x.textContent),
    why:(document.querySelector('.lf-so-p')||{}).textContent||'',who:(document.querySelector('.lf-so-w')||{}).textContent||'',hasHall:!!document.querySelector('[data-a="mem-hall"]'),wrong:!!document.querySelector('[data-a="src-wrong"]')}));
  checks.sourceSheet=sheet.title==='這一筆的來源'&&JSON.stringify(sheet.mems)===JSON.stringify([before])&&/整理記憶/.test(sheet.why)&&/AI 從你們的聊天整理/.test(sheet.who)&&sheet.hasHall&&sheet.wrong;
  if(!checks.sourceSheet)problems.sourceSheet=sheet;
  await look(fr,'phone.source');
  await shot('phone-source-memory');
  await fr.click('.lf-mem [data-a="mem-edit"]');
  await fr.waitForSelector('#lf-mem-in');
  checks.editPrefilled=(await fr.inputValue('#lf-mem-in'))===before && await fr.evaluate(()=>document.activeElement&&document.activeElement.id==='lf-mem-in');
  await fr.fill('#lf-mem-in',after);
  await look(fr,'phone.edit');
  await shot('phone-source-edit');
  await fr.click('[data-a="mem-save"]');
  await until(()=>fr.evaluate((after)=>{const m=document.querySelector('.lf-mem');return m&&m.querySelector('.lf-mem-c').textContent===after&&/原本記成「/.test(m.textContent)&&!document.getElementById('lf-mem-in');},after),'更正之後抽屜顯示新的說法');
  const fixed=await page.evaluate(async({before,after})=>{
    const app=YWVecMemApp,{db}=app,f=memProbe;
    const rows=f.ywRecallRows(app,'keeper').map(r=>r.content);
    const old=db.get("SELECT superseded_by,retracted_at,content FROM memories WHERE id='keeper_mem'");
    const keep=app.llm.get, calls=await f.chat('keeper','keeper_room');
    app.llm.get=keep;
    const ctx=calls.map(c=>c.context).join('\n');
    return {rows,old,ctx:ctx.includes(after),oldOnlyInFix:!ctx.replace('原本記成「'+before+'」','').includes(before)};
  },{before,after});
  checks.correctedRecall=fixed.rows.includes(after)&&!fixed.rows.includes(before)&&!!fixed.old.superseded_by&&fixed.old.retracted_at!=null&&fixed.old.content===before;
  checks.correctedChat=fixed.ctx&&fixed.oldOnlyInFix;
  if(!checks.correctedRecall||!checks.correctedChat)problems.fixed=fixed;
  checks.rowMarked=await fr.evaluate((s)=>/後來更正或刪掉過/.test((document.querySelector(s)||{}).textContent||''),row('fp_keep_mem'));
  await shot('phone-source-corrected');
  // 刪除 → 召回裡沒有；復原 → 又有
  await fr.click('.lf-mem [data-a="mem-del"]');
  await until(()=>fr.evaluate(()=>document.querySelector('.lf-mem.off [data-a="mem-restore"]')),'刪掉之後有「復原」');
  checks.deleted=await page.evaluate((after)=>!memProbe.ywRecallRows(YWVecMemApp,'keeper').some(r=>r.content===after),after);
  await fr.click('.lf-mem [data-a="mem-restore"]');
  await until(()=>fr.evaluate(()=>{const m=document.querySelector('.lf-mem');return m&&!m.classList.contains('off')&&m.querySelector('[data-a="mem-edit"]');}),'復原之後又可以更正');
  checks.restored=await page.evaluate((after)=>memProbe.ywRecallRows(YWVecMemApp,'keeper').some(r=>r.content===after),after);
  await fr.click('#lf-sheet-x');
  await until(()=>fr.evaluate(()=>document.getElementById('lf-sheet').hidden),'抽屜關上');

  // 2. 這段不對：拿掉＋寫下正確的
  await fr.click(row('fp_keep_sea')+' [data-a="src"]');
  await until(()=>fr.evaluate(()=>document.querySelector('#lf-sheet.on [data-a="src-wrong"]')),'足跡的來源抽屜');
  checks.lifeSourceNoMemories=await fr.evaluate(()=>!document.querySelector('.lf-mem')&&!document.querySelector('[data-a="mem-hall"]')&&/依資料整理/.test(document.querySelector('.lf-so-w').textContent)&&/新霓市/.test(document.querySelector('.lf-so-p').textContent));
  await fr.click('[data-a="src-wrong"]');
  await fr.waitForSelector('#lf-wrong-in');
  await fr.fill('#lf-wrong-in',note);
  await look(fr,'phone.wrong');
  await shot('phone-source-wrong');
  await fr.click('[data-a="src-hide"]');
  await until(()=>fr.evaluate(()=>document.querySelector('[data-a="src-unhide"]')),'拿掉之後抽屜有「復原這筆」');
  await shot('phone-source-hidden');
  await fr.click('#lf-sheet-x');
  await until(()=>fr.evaluate(()=>document.getElementById('lf-sheet').hidden),'抽屜關上');
  const hid=await page.evaluate(async(note)=>{
    const app=YWVecMemApp,{db}=app,f=memProbe;
    const life=await (await fetch('/api/characters/keeper/life')).json();
    const set=db.getSetting('life:hidden:keeper',null);
    const rows=f.ywRecallRows(app,'keeper').map(r=>r.content);
    const keep=app.llm.get, calls=await f.chat('keeper','keeper_room');
    app.llm.get=keep;
    return {ids:life.experiences.items.map(x=>x.id),total:life.experiences.total,life:life.experiences.counts.life||0,hidden:life.experiences.hidden,
      set:Array.isArray(set)&&set.length===1&&set[0].id==='fp_keep_sea'&&typeof set[0].mem==='string',
      noteMem:rows.some(r=>r.includes(note)&&r.includes('和你一起去了海邊')),noteChat:calls.map(c=>c.context).join('\n').includes(note),
      still:!!db.get("SELECT 1 FROM footprints WHERE id='fp_keep_sea'")};
  },note);
  checks.hiddenFromLife=!hid.ids.includes('fp_keep_sea')&&hid.total===3&&hid.life===0&&hid.hidden===1&&hid.set&&hid.still;
  checks.noteRemembered=hid.noteMem&&hid.noteChat;
  if(!checks.hiddenFromLife||!checks.noteRemembered)problems.hid=hid;
  checks.hiddenFromPage=await fr.evaluate(()=>!document.querySelector('.lf-ex[data-id="fp_keep_sea"]')&&document.querySelectorAll('.lf-ex').length===3&&/拿掉了 1 筆/.test(document.querySelector('.lf-hidl').textContent));
  checks.noReload=await page.evaluate(async()=>{
    // 重新整理生命檔案：還是拿掉的（存在設定裡，不是只在畫面上）
    const r=await (await fetch('/api/characters/keeper/life?kinds=life')).json();
    return r.experiences.items.length===0&&r.experiences.hidden===1;
  });
  // 拿掉的經歷 → 復原
  await fr.click('[data-a="hidden"]');
  await until(()=>fr.evaluate(()=>document.querySelector('#lf-sheet.on .lf-hids [data-a="hid-restore"]')),'拿掉的經歷清單');
  checks.hiddenList=await fr.evaluate((note)=>{const li=document.querySelectorAll('.lf-hids li');return document.getElementById('lf-sheet-t').textContent==='拿掉的經歷'&&li.length===1&&li[0].dataset.id==='fp_keep_sea'&&li[0].textContent.includes(note);},note);
  await look(fr,'phone.hidden');
  await shot('phone-hidden-list');
  await fr.click('.lf-hids [data-a="hid-restore"]');
  await until(()=>fr.evaluate(()=>!document.querySelector('.lf-hids li')&&/沒有拿掉的經歷/.test(document.getElementById('lf-sheet-b').textContent)),'復原之後清單是空的');
  await fr.click('#lf-sheet-x');
  await until(()=>fr.evaluate(()=>document.querySelectorAll('.lf-ex').length===4&&!!document.querySelector('.lf-ex[data-id="fp_keep_sea"]')&&!document.querySelector('.lf-hidl')),'復原的那筆回到經歷');
  checks.restoredFootprint=await page.evaluate(async()=>{
    const life=await (await fetch('/api/characters/keeper/life')).json();
    return life.experiences.items.some(x=>x.id==='fp_keep_sea')&&life.experiences.hidden===0&&YWVecMemApp.db.getSetting('life:hidden:keeper',null)===null;
  });
  checks.noteKept=await page.evaluate((note)=>memProbe.ywRecallRows(YWVecMemApp,'keeper').some(r=>r.content.includes(note)),note);

  // 3. iPad：清單與來源抽屜的版面
  await page.setViewportSize({width:820,height:1180});
  await sleep(600);
  await look(fr,'ipad.list');
  await shot('ipad-exp');
  await fr.click(row('fp_keep_mem')+' [data-a="src"]');
  await until(()=>fr.evaluate(()=>document.querySelector('#lf-sheet.on .lf-mem')),'iPad 來源抽屜');
  await look(fr,'ipad.source');
  await shot('ipad-source-memory');
  await fr.click('#lf-sheet-x');
  await page.setViewportSize({width:390,height:844});
  checks.noModel=await page.evaluate(()=>window.__lfModel.length===0);
  if(Object.keys(problems).length)console.log('life-file problems',JSON.stringify(problems));
  return checks;
}
