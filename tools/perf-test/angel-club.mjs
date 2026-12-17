// 社團（K1）：真的瀏覽器裡建立社團、邀請兩位角色、編輯、在社團發文、封存（封存後照樣讀得到、不能發文）、恢復；
// 依資料整理的興趣小組每一張都寫出依據。社團頁用 AN.page（討論／活動／成員三個分頁；活動見 angel-event.mjs）。
// 由 tools/perf-test/angel.mjs 的 verifyAngel 呼叫（PERF_ONLY=angel node tools/perf-test/perf.mjs）。
// 手機 390×844、平板 820×1180 截圖；按鈕和輸入框至少 44px、沒有橫向捲動、文字沒有他／她（「其他」不算）。
import assert from 'node:assert/strict';

export async function verifyClubs({p,api,f,shot}) {
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const snap=async name=>{ await f.evaluate(()=>document.getElementById('antoast').classList.remove('on')); await wait(350); await shot(p,name); };
  const close=()=>f.evaluate(()=>{AN.closeSheet(true,true);AN.closeAside();});
  const db=(sql,...a)=>p.evaluate(([sql,a])=>YWVecMemApp.db.all(sql,...a),[sql,a]);
  // 看得到的按鈕、輸入框都至少 44px；沒有橫向捲動；文字沒有他／她
  const fit=sel=>f.evaluate(sel=>{
    const b=document.querySelector(sel), d=document.documentElement;
    const small=[...b.querySelectorAll('button, input, textarea')].filter(x=>x.offsetParent && (x.offsetHeight<44 || (x.tagName==='BUTTON' && x.offsetWidth<44)) && !x.closest('.an-post'))
      .map(x=>(x.textContent||x.id||x.getAttribute('aria-label')||'').trim().slice(0,20)+' '+x.offsetWidth+'×'+x.offsetHeight);
    return {small,over:b.scrollWidth>b.clientWidth+1,page:d.scrollWidth>d.clientWidth+1,he:/[他她]/.test(b.innerText.replace(/其他/g,''))};
  },sel);
  const ok=async(sel,label)=>{ const m=await fit(sel); assert.deepEqual(m.small,[],label+'：按鈕、輸入框至少 44px'); assert.ok(!m.over && !m.page,label+'：沒有橫向捲動'); assert.ok(!m.he,label+'：沒有他／她'); };
  const sheet='#ansheet:not([hidden]) .an-sh-b';

  // 至少兩位角色帳號可以邀請（測試資料庫裡的角色不夠時補兩位）
  await p.evaluate(()=>{ const db=YWVecMemApp.db, now=Date.now();
    db.tx(()=>{ for (const [id,name] of [['e2e_k1a','晴川'],['e2e_k1b','若竹']]) db.run("INSERT OR IGNORE INTO an_accounts(id,kind,tag,name,handle,avatar,bio,interests,style,habit,ai,mine,family,active,created_at,updated_at) VALUES(?,'char','你的角色',?,?,NULL,'','[]','','{}',1,1,0,1,?,?)",id,name,id.replace(/_/g,''),now,now); }); });
  const people=(await api(p,'/api/an/people')).body.people.filter(a=>!a.sys && a.block!=='block');
  assert.ok(people.length>=2,'有角色可以邀請');
  const pick=people.slice(0,2);

  await close();
  await f.click('[data-a=tab][data-tab=comm]');
  await f.waitForSelector('#anmain .an-cl-head');
  const list0=await f.evaluate(()=>[...document.querySelectorAll('#anmain .an-cl-row')].map(x=>({id:x.dataset.id,gen:!!x.querySelector('.an-cl-gen'),mine:!!x.querySelector('.an-cl-tag'),why:x.querySelector('.an-cl-why')?.textContent||''})));
  const auto=list0.filter(x=>!x.mine);
  assert.ok(auto.every(x=>x.gen && /^依據：/.test(x.why)),'每個依資料整理的小組都標「依資料整理」並寫出依據：'+JSON.stringify(auto.slice(0,3)));
  await ok('#anmain','社群列表');
  await snap('angel-club-list');

  // 建立
  await f.click('#anmain [data-a=newclub]');
  await f.waitForSelector(sheet+' #an-cl-n');
  await f.fill('#an-cl-n','週末散步社');
  await f.fill('#an-cl-t','散步');
  await f.fill('#an-cl-a','週末沿著河堤走一段，分享看到的小東西');
  for (const a of pick) await f.click(sheet+' .an-cl-o[data-acc="'+a.id+'"]');
  assert.deepEqual(await f.evaluate(()=>[...document.querySelectorAll('#ansheet .an-cl-o[aria-checked=true]')].length),2);
  assert.match(await f.evaluate(()=>document.querySelector('#ansheet [data-mh]').textContent),/現在選了 2 位/);
  await ok(sheet,'建立社團');
  await snap('angel-club-new');
  await f.click(sheet+' [data-save]');
  await f.waitForFunction(()=>/週末散步社/.test(document.querySelector('#ansheet .an-page-t h3')?.textContent||''));
  const [row]=await db("SELECT * FROM an_communities WHERE owner='me' AND name='週末散步社'");
  assert.ok(row && row.archived_at==null && row.topic==='散步','寫進資料庫：'+JSON.stringify(row));
  const mem=await db('SELECT account, how FROM an_members WHERE community=? ORDER BY how, account',row.id);
  assert.deepEqual(mem.map(m=>m.how).sort(),['invite','invite','owner']);
  assert.deepEqual(mem.filter(m=>m.how==='invite').map(m=>m.account).sort(),pick.map(a=>a.id).sort());
  await ok(sheet,'社團頁');
  const pg=await f.evaluate(()=>({h:document.querySelector('#ansheet .an-sh-h h2').textContent,acts:[...document.querySelectorAll('#ansheet .an-page-acts button')].map(b=>b.textContent),tabs:[...document.querySelectorAll('#ansheet .an-ptabs button')].map(b=>b.textContent),note:document.querySelector('#ansheet .an-cl-thread')?.innerText||''}));
  assert.deepEqual(pg.acts,['編輯','發文']); assert.equal(pg.h,'社團');
  assert.ok(pg.tabs[0]==='討論' && /^活動/.test(pg.tabs[1]) && /^成員/.test(pg.tabs[2]),'AN.page 的分頁（K2 加了活動）：'+pg.tabs);
  assert.match(pg.note,/每天最多在這裡開一串/);
  await snap('angel-club-page');
  await f.click('#ansheet .an-ptabs button[data-tab=members]');
  const ms=await f.evaluate(()=>[...document.querySelectorAll('#ansheet .an-ppanel[data-tab=members] .an-row')].map(r=>({ai:!!r.querySelector('.an-ai'),t:r.innerText})));
  assert.equal(ms.length,3);
  assert.ok(ms.filter(m=>/你邀請的/.test(m.t)).length===2 && ms.filter(m=>/你邀請的/.test(m.t)).every(m=>m.ai),'兩位你邀請的角色，都標 AI');
  await snap('angel-club-members');

  // 編輯：改介紹、移出一位
  await f.click('#ansheet [data-op=edit]');
  await f.waitForSelector(sheet+' #an-cl-a');
  assert.equal(await f.inputValue('#an-cl-n'),'週末散步社');
  await f.fill('#an-cl-a','週末沿著河堤走一段');
  await f.click(sheet+' .an-cl-o[data-acc="'+pick[1].id+'"]');
  await f.click(sheet+' [data-save]');
  await f.waitForFunction(()=>document.querySelector('#ansheet .an-page .an-bio')?.textContent==='週末沿著河堤走一段');
  assert.equal((await db("SELECT COUNT(*) n FROM an_members WHERE community=? AND how='invite'",row.id))[0].n,1,'移出一位');
  assert.match(await f.evaluate(()=>document.querySelector('#ansheet .an-cl-thread').innerText),/兩位以上的角色成員/,'少於兩位角色：照實說不會有討論串');
  assert.ok(await f.evaluate(()=>!!document.querySelector('#ansheet [data-op=invite]')),'有「邀請角色」按鈕');

  // 在社團發文（走真的路由，和發文框一樣）
  for (let i=0;i<3;i++) assert.equal((await api(p,'/api/an/post',{body:{text:'第 '+(i+1)+' 次散步：橋下有貓',vis:'public',community:row.id}})).status,200);

  // 封存：確認 → 照樣讀得到、不能發文、有「恢復」
  await close();
  await f.evaluate(id=>AN.openComm(id),row.id);
  await f.waitForSelector('#ansheet [data-op=edit]');
  await f.click('#ansheet [data-op=edit]');
  await f.waitForSelector(sheet+' [data-arch]');
  await f.evaluate(()=>document.querySelector('#ansheet [data-arch]').scrollIntoView({block:'center'}));
  await ok(sheet,'編輯社團');
  await snap('angel-club-edit');
  await f.click(sheet+' [data-arch]');
  await f.waitForSelector('#ansheet [data-ok]');
  assert.match(await f.evaluate(()=>document.querySelector('#ansheet .an-sh-b').innerText),/照樣可以打開閱讀/);
  await f.click('#ansheet [data-ok]');
  await f.waitForFunction(()=>!!document.querySelector('#ansheet [data-op=restore]'));
  assert.ok((await db('SELECT archived_at FROM an_communities WHERE id=?',row.id))[0].archived_at>0,'記下封存時間');
  const ar=await f.evaluate(()=>({posts:document.querySelectorAll('#ansheet .an-ppanel[data-tab=posts] .an-list > .an-post').length,note:document.querySelector('#ansheet .an-page .an-hint')?.innerText||'',acts:[...document.querySelectorAll('#ansheet .an-page-acts button')].map(b=>b.textContent)}));
  assert.equal(ar.posts,3,'封存後討論照樣讀得到');
  assert.deepEqual(ar.acts,['恢復']);
  assert.match(ar.note,/已封存[\s\S]*可以照常閱讀/);
  const no=await api(p,'/api/an/post',{body:{text:'封存後還能發嗎',vis:'public',community:row.id}});
  assert.equal(no.status,409,'封存後不能發文：'+JSON.stringify(no.body));
  await ok(sheet,'封存的社團');
  await snap('angel-club-archived');
  await close();
  await f.waitForFunction(id=>!!document.querySelector('#anmain .an-cl-row[data-id="'+id+'"] .an-cl-arch'),row.id);
  // 發文框不再列封存的社團
  assert.ok(!(await f.evaluate(()=>AN.loadComms(true))).some(c=>c.id===row.id),'發文時不能選封存的社團');

  // 平板
  await p.setViewportSize({width:820,height:1180});
  await wait(900);
  await ok('#anmain','平板社群列表');
  await snap('angel-club-list-tablet');
  await f.evaluate(id=>AN.openComm(id),row.id);
  await f.waitForSelector('#ansheet [data-op=restore]');
  await f.click('#ansheet [data-op=restore]');
  await f.waitForSelector('#ansheet [data-op=edit]');
  assert.equal((await db('SELECT archived_at FROM an_communities WHERE id=?',row.id))[0].archived_at,null,'恢復');
  await ok(sheet,'平板社團頁');
  await snap('angel-club-page-tablet');
  await f.click('#ansheet [data-op=edit]');
  await f.waitForSelector(sheet+' #an-cl-n');
  await ok(sheet,'平板編輯社團');
  await snap('angel-club-edit-tablet');
  await close();
  await p.setViewportSize({width:390,height:844});
  await wait(600);
  console.log('✓ 社團：建立、邀請兩位角色、編輯、發文、封存後照樣讀得到且不能發文、恢復；興趣小組都有依據；手機和平板 44px、沒有橫向捲動');
}
