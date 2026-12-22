#!/usr/bin/env node
/* 日程總表＋相遇紀念卡（os/daybook.js，設定 › 待辦與行事曆）：真的 App、拋棄式資料、只連本機
   PLAYWRIGHT_MODULE=… node tools/check/daybook.e2e.mjs
   SHOTS=資料夾 時另存截圖；SIZE=ipad 平板、SIZE=small 320 寬；TONE=night 用夜色 */
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {withAngel} from './angel-fixture.mjs';
const ipad=process.env.SIZE==='ipad',tone=process.env.TONE||'mist',dir=process.env.SHOTS;
if(dir)mkdirSync(dir,{recursive:true});
await withAngel(async page=>{
  const ids=await page.evaluate(async tone=>{
    localStorage.setItem('warmth.ui.tone',tone);
    const app=YWVecMemApp,db=app.db,now=sim.now,day=n=>{const d=new Date(now);d.setDate(d.getDate()+n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
    db.setSetting('user',{...db.getSetting('user',{}),onboarded:true,nickname:'小滿',adult:true});
    angelAdd('shen',{relation:'戀人',birthday:day(41).slice(5),anniversaries:[{label:'第一次通電話',date:'2025'+day(20).slice(4)}]});
    db.run("UPDATE characters SET name='沈硯',created_at=? WHERE id='shen'",now-86400000*132);
    await api('couple');   // 建好情侶空間的資料表（它自己第一次讀的時候建）
    db.run("INSERT INTO couple_spaces(character_id,status,since,data,created_at,updated_at) VALUES('shen','active',?,?,?,?)",now-86400000*97,JSON.stringify({start:day(-97),dates:[{id:'d1',title:'第一次看海',date:'2025'+day(3).slice(4),yearly:true}]}),now,now);
    db.run("INSERT INTO todos(id,title,due_at,created_by,created_at) VALUES('td_bag','把行李收好',?,'user',?)",now+864e5*2,now);
    const at=now+864e5*4;
    localStorage.setItem('warmth.notes',JSON.stringify({v:2,folders:[],tags:[],notes:[{id:'x1',title:'回診要帶健保卡',remind:at,blocks:[],at:1},{id:'x2',title:'上鎖的祕密',remind:at,lock:true,blocks:[],at:1}],tpls:[],sort:{}}));
    const periods=[-79,-52,-25].map(s=>({s:day(s),e:day(s+4)}));
    localStorage.setItem('warmth.cycle',JSON.stringify({v:2,periods,days:{}}));
    window.sent=[];
    return {d3:day(3),d1:day(1)};
  },tone);
  // 後端的提示：前三天會提
  const hint=await page.evaluate(async()=>(await api('life/days')).items);
  assert.ok(hint.some(x=>x.title==='第一次看海'&&x.in===3&&x.charName==='沈硯'),JSON.stringify(hint));
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html'));
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('iframe')).some(x=>x.src.includes('Settings.dc.html')));
  const f=page.frameLocator('iframe[src*="Settings.dc.html"]').last();
  let st;for(let i=0;i<80&&!(st=page.frames().find(x=>x.url().includes('/Settings.dc.html')));i++)await page.waitForTimeout(100);
  await st.waitForFunction(()=>window.WOS?.instance?.()?.push);
  await st.evaluate(()=>WOS.instance().push('todo'));
  const list=f.locator('[data-daybook=list]'),meet=f.locator('[data-daybook=meet]');
  await list.locator('.db-row').first().waitFor();
  await meet.locator('.db-count strong').waitFor();
  // Check the actual native controls and edge taps. A large label
  // alone must not hide a tiny checkbox or a clipped date button.
  async function target(control){
    await control.scrollIntoViewIfNeeded();
    const box=await control.evaluate(el=>{
      const r=el.getBoundingClientRect(),label=el.closest('label')?.getBoundingClientRect();
      return [r.width,r.height,!label||r.top>=label.top-.5&&r.bottom<=label.bottom+.5];
    });
    assert.ok(box[0]>=43.5&&box[1]>=43.5&&box[2],'44px tap area inside its row '+box.join(' × '));
  }
  await target(meet.locator('.db-since'));
  assert.match(await meet.innerText(),/小滿 和 沈硯/);
  assert.equal(await meet.locator('.db-count strong').innerText(),'98');
  const text=()=>list.innerText();
  assert.match(await text(),/第一次看海/);assert.match(await text(),/把行李收好/);
  assert.doesNotMatch(await text(),/回診|經期開始/,'只在本機的兩種預設不疊');
  // 只在本機疊：打開之後不能有任何 API 帶到內容
  const fr=page.frames().find(x=>x.url().includes('/Settings.dc.html'));
  await fr.evaluate(()=>{window.seen=[];const api=window.WOS.api;window.WOS.api=(p,o)=>{window.seen.push(p+' '+JSON.stringify(o||{}));return api(p,o);};});
  const cycle=list.locator('[data-ov=cycle]'),notes=list.locator('[data-ov=notes]');
  await target(cycle);
  await cycle.check({position:{x:23,y:3}});
  assert.equal(await notes.isChecked(),false);
  await list.locator('.db-row[data-k=cycle]').first().waitFor();
  await target(notes);
  await notes.check({position:{x:23,y:41}});
  assert.equal(await cycle.isChecked(),true);
  assert.match(await text(),/回診要帶健保卡/);assert.doesNotMatch(await text(),/上鎖的祕密/);
  assert.deepEqual(await fr.evaluate(()=>window.seen),[]);
  assert.doesNotMatch(await page.evaluate(async()=>JSON.stringify(await api('life/calendar?limit=500'))),/經期|回診/);
  const shot=async n=>{if(dir){await page.waitForTimeout(700);await page.screenshot({path:dir+'/'+n+(ipad?'-ipad':process.env.SIZE==='small'?'-small':'')+(tone==='night'?'-night':'')+'.png'});}};
  await fr.evaluate(()=>{document.querySelector('#stpage').scrollTop=0;});
  await shot('xi8-meet');
  await list.evaluate(e=>e.scrollIntoView({block:'start'}));
  await fr.evaluate(()=>{document.querySelector('#stpage').scrollTop-=70;});
  await shot('xi5-list');
  assert.match(await text(),/在一起第 100 天/,'整百天清單裡也有');
  // 新增：和沈硯的紀念日（進情侶空間）、媽媽的生日（自己記、TA 不知道）
  await list.locator('[data-a=add]').click();
  const dlg=f.locator('dialog.yw-db');
  await dlg.waitFor();
  await dlg.locator('[type=submit]').click();
  assert.match(await dlg.locator('.td-status').innerText(),/取個名字/);
  await dlg.locator('[name=who]').selectOption('c:shen');
  assert.match(await dlg.locator('[data-r=hint]').innerText(),/情侶空間/);
  await dlg.locator('[name=title]').fill('一起養貓');
  await dlg.locator('[name=date]').fill(ids.d1);
  await shot('xi5-add');
  await dlg.locator('[type=submit]').click();
  await dlg.waitFor({state:'detached'});
  await list.getByText('一起養貓').waitFor();
  assert.ok(await page.evaluate(()=>JSON.parse(YWVecMemApp.db.get("SELECT data FROM couple_spaces").data).dates.some(x=>x.title==='一起養貓')));
  await list.locator('[data-a=kind][data-k=birthday]').click();
  await list.locator('[data-a=add]').click();
  await dlg.locator('[name=who]').selectOption('other');
  await dlg.locator('[name=title]').fill('媽媽');
  await dlg.locator('[name=date]').fill('1970'+ids.d3.slice(4));
  await dlg.locator('[type=submit]').click();
  await list.getByText('媽媽 的生日').waitFor();
  assert.match(await list.locator('.db-row').filter({hasText:'媽媽'}).innerText(),/TA 不知道/);
  // 改、刪
  await list.locator('.db-row').filter({hasText:'媽媽'}).click();
  const tell=dlg.locator('[name=tell]');
  await target(tell);
  await tell.check({position:{x:23,y:41}});
  await dlg.locator('[type=submit]').click();
  await list.getByText('TA 也知道').waitFor();
  await list.locator('.db-row').filter({hasText:'媽媽'}).click();
  await dlg.locator('[data-a=del]').click();await dlg.locator('[data-a=del]').click();
  await list.getByText('媽媽 的生日').waitFor({state:'detached'});
  // 月曆
  await list.locator('[data-a=kind][data-k=all]').click();
  await list.locator('[data-a=view]').click();
  await list.locator('.db-day.now').waitFor();
  await list.locator('.db-day em').first().waitFor();
  await shot('xi5-month');
  const box=await list.evaluate(e=>[e.scrollWidth-e.clientWidth,...Array.from(e.querySelectorAll('button'),b=>b.offsetHeight)]);
  assert.ok(box[0]<=0,'不左右溢出');assert.ok(box.slice(1).every(h=>h>=40),'點擊區至少 40px（320 寬時整個 App 會一起縮小，看縮小前的） '+box);
  // 真的送一則訊息：情侶空間的日子進得了這一位的提示；只在本機疊的、別人的日子、沒說要讓 TA 知道的絕對不進
  assert.equal(await page.evaluate(()=>sim.calls),0);
  const prompts=await page.evaluate(async()=>{
    const db=YWVecMemApp.db,out={};
    localStorage.setItem('warmth.diary',JSON.stringify({v:1,books:[{id:'v',title:'鎖著',priv:true,vault:{v:1,iter:600000,salt:'QQ==',iv:'QQ==',ct:'密文密文'},pages:[],versions:[]}]}));
    await api('life/days',{kind:'birthday',title:'不給看的阿姨',date:'1970'+(await api('life/days')).items.find(x=>x.title==='第一次看海').next.slice(4)});
    angelAdd('other',{relation:'朋友'});db.run("UPDATE characters SET name='林予安' WHERE id='other'");
    for(const id of ['shen','other']){
      const conv='c_'+id;out[id]=[];
      db.run("INSERT INTO conversations(id,type,title,members,settings,created_at,last_message_at) VALUES(?,'direct','',?,'{}',?,?)",conv,JSON.stringify([id]),sim.now,sim.now);
      sim.model={name:'mock',model:'mock',stream(req){out[id].push(JSON.stringify(req));throw Error('captured');}};
      await api('conversations/'+conv+'/messages',{text:'今天過得怎麼樣？'});
      for(let i=0;i<100&&!out[id].some(x=>x.includes('今天過得怎麼樣'));i++)await new Promise(r=>setTimeout(r,150));
    }
    return {shen:out.shen.join('\n'),other:out.other.join('\n')};
  });
  assert.match(prompts.shen,/再 3 天[^"]{0,20}你們的紀念日「第一次看海」/);assert.match(prompts.shen,/在一起第 100 天/);
  assert.match(prompts.other,/今天過得怎麼樣/);assert.doesNotMatch(prompts.other,/第一次看海|在一起第 100 天|一起養貓/,'別的 TA 不知道');
  for(const x of [prompts.shen,prompts.other])assert.doesNotMatch(x,/回診要帶|上鎖的祕密|預計經期|不給看的阿姨|密文密文/);
  console.log('Daybook OK',tone,ipad?'ipad':'phone');
},ipad?{width:834,height:1112}:process.env.SIZE==='small'?{width:320,height:640}:{width:390,height:844});
