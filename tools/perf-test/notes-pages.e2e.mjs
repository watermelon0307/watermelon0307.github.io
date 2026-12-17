// Open a long notebook via the real OS and search for its last record.
// NOTE_PROBE=1 limits this to the shared operations for a version comparison.
// The second part starts a fresh account: the sample notes and notebooks the app writes on first open carry 「範例」,
// 「清除範例」 removes only samples nobody changed (your own note, an edited sample note and an edited sample notebook stay),
// sharing a note with a character you created throws nothing and leaves no invented comment, and Diary and Messages
// offer the song the Music app recorded in warmth.np (or say there is none). NOTE_SHOTS=<dir> saves 390x844 and 820x1180.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {withNotes} from './notes-fixture.mjs';
import {localBrowser} from '../check/browser-fixture.mjs';

const probe=process.env.NOTE_PROBE==='1';
const count=probe ? Number(process.env.NOTE_COUNT||1000) : 73;
const width=Number(process.env.NOTE_WIDTH||390);
assert.ok(Number.isInteger(count) && count>0 && count<=5000);
const report=await withNotes({count,width},async({frame,page,home,launch,initial,engine})=>{
  const folder=frame.locator('button[aria-label^="全部備忘錄"]');
  const box=frame.locator('input[aria-label="搜尋筆記"]');
  const result=frame.locator('.layer button.gc').filter({hasText:'筆記樣本'}).first();
  const notes=frame.locator('#nt-list button[aria-label^="筆記樣本"]');
  const list=frame.locator('#nt-list');
  const label=frame.locator('#nt-list .nt-pages').first().locator('[role="status"]');
  const title='筆記樣本 '+String(count).padStart(4,'0');
  const next='修改後的標題';
  const output={initial,engine,width};
  assert.equal(initial.screen,'lib');
  const shot=async name=>{
    if(process.env.NOTE_SHOTS)await page.screenshot({path:process.env.NOTE_SHOTS+'/'+name+'.png',animations:'disabled'});
  };
  const state=async scr=>frame.waitForFunction(scr=>WOS.instance().state.scr===scr,scr);
  const button=name=>frame.getByRole('button',{name,exact:true});
  await button('搜尋筆記').click();
  await box.evaluate(el=>el.addEventListener('input',e=>{window._beg=e.timeStamp;},{once:true}));
  await box.fill(title);
  const search=await frame.waitForFunction(title=>[...document.querySelectorAll('.layer button.gc')].some(b=>b.textContent.includes(title)) && Math.round(performance.now()-window._beg),title);
  output.searchDom=await search.jsonValue();
  await result.evaluate(el=>el.addEventListener('click',e=>{window._beg=e.timeStamp;},{once:true}));
  await result.click();
  const edit=await frame.waitForFunction(title=>document.getElementById('ntitle')?.value===title && Math.round(performance.now()-_beg),title);
  output.editDom=await edit.jsonValue();
  const titleInput=frame.locator('#ntitle');
  await titleInput.fill(next);
  await frame.waitForFunction(next=>JSON.parse(localStorage.getItem('warmth.notes')).notes.at(-1).title===next,next);
  await button('返回列表').click();
  await frame.waitForFunction(()=>WOS.instance().state.scr!=='edit');
  output.back=await frame.evaluate(()=>WOS.instance().state.scr);
  if(probe)return output;
  assert.equal(output.back,'lib');
  assert.equal(initial.cards,0);
  assert.equal(await box.inputValue(),title);
  await button('搜尋筆記').click();
  await folder.click();
  await state('list');
  await label.waitFor();
  assert.equal(await label.innerText(),'1 / 3');
  assert.equal(await notes.count(),35);
  assert.equal(await button(next).count(),1);
  const turn=async (go,expected,last=false)=>{
    const bars=list.locator('.nt-pages');
    await (last?bars.last():bars.first()).getByRole('button',{name:go,exact:true}).click();
    await frame.waitForFunction(n=>document.querySelector('.nt-pages [role=status]')?.textContent===n,expected);
    assert.ok(await list.evaluate(el=>el.scrollTop<1),'turning a page should return to its start');
  };
  await shot('first');
  await turn('下一頁','2 / 3',true);
  assert.equal(await notes.count(),36);
  await turn('上一頁','1 / 3');
  await turn('末頁','3 / 3');
  assert.equal(await notes.count(),1);
  await shot('last');
  await button('改成清單').click();
  await button('改成卡片').waitFor();
  assert.equal(await label.innerText(),'3 / 3');
  await turn('第一頁','1 / 3');
  await turn('末頁','3 / 3');
  await button('改成卡片').click();
  await notes.first().click();
  await state('edit');
  await button('更多').click();
  await button('移到最近刪除').click();
  await state('list');
  assert.equal(await label.innerText(),'2 / 2');
  assert.equal(await notes.count(),36);
  await frame.waitForFunction(()=>JSON.parse(localStorage.getItem('warmth.notes')).notes.filter(n=>n.del).length===1);
  await frame.evaluate(()=>WOS.instance().setSort('manual'));
  await label.waitFor({state:'detached'});
  assert.equal(await notes.count(),71);
  // After a reload, opening a note directly must not depend on a list or editor already being mounted.
  await home(); // Only the new frame should consume this shortcut.
  await page.evaluate(id=>localStorage.setItem('warmth.notes.open',id),'probe_'+(count-1));
  const refreshed=await page.goto(new URL('/index.html?from=intro',page.url()).href,{waitUntil:'domcontentloaded'});
  assert.ok(refreshed.ok());
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  const fresh=await launch();
  await fresh.frame.waitForFunction(t=>document.getElementById('ntitle')?.value===t,next);
  const saved=await fresh.frame.evaluate(()=>{
    const {db}=WOS.instance().state;
    return {count:db.notes.length,deleted:db.notes.filter(n=>n.del).length,body:db.notes.at(-1).blocks[0].v};
  });
  assert.deepEqual(saved,{count,deleted:1,body:'測試內文 '+(count-1)});
  output.verified=['search','save','grid','list','page','delete','manual','reopen'];
  return output;
});

// ---------- 範例內容、自建角色的分享、真的播放紀錄 ----------
async function samplesCase(viewport,full) {
  const {browser,page,base,srv}=await localBrowser(viewport);
  const errors=[],out={};
  page.setDefaultTimeout(20000);
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack||e.message);});
  page.on('dialog',d=>d.accept());   // 備忘錄的「清除範例」用系統確認框
  const tag=viewport.width+'x'+viewport.height;
  const shot=async name=>{ if(process.env.NOTE_SHOTS)await page.screenshot({path:`${process.env.NOTE_SHOTS}/samples-${name}-${tag}.png`,animations:'disabled'}); };
  try {
    await page.addInitScript(()=>{
      if (top!==window || !location.protocol.startsWith('http')) return;
      Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
      for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])localStorage.setItem(k,'1');
      sessionStorage.setItem('warmth.intro.session','1');
      localStorage.setItem('warmth.create.auto','off');
      localStorage.setItem('yowen_session',JSON.stringify({id:'u_samples',login:'fixture',nick:'範例測試'}));
    });
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady,null,{timeout:45000});
    // 一位設計稿示範角色（沈硯，有預先寫好的句子）和一位你自己建立的角色（日光，沒有）
    await page.evaluate(()=>{
      const {db}=YWVecMemApp,t=Date.now();
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES('cyan','沈硯','custom','{}',?,?)",t,t);
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES('csun','日光','custom','{}',?,?)",t,t);
    });
    const open=async(name,ready)=>{
      await page.evaluate(n=>WarmthOS.nav(n+'.dc.html'),name);
      await page.waitForFunction(n=>WarmthOS.current===n && document.querySelector(`.wos-win.top.ready[data-page="${n}"]`),name);
      let frame=null;
      for(let i=0;i<100 && !frame;i++){ frame=page.frames().find(f=>f.url().includes(name+'.dc.html')); if(!frame)await page.waitForTimeout(100); }
      await frame.waitForFunction(ready||(()=>!!window.WOS?.instance()?.state));
      return frame;
    };
    const home=async()=>{ await page.evaluate(()=>WarmthOS.home()); await page.waitForFunction(()=>WarmthOS.depth===0); };

    // 1) 備忘錄：第一次開啟寫入的範例標「範例」，上面有「清除範例」
    let notes=await open('Notes',()=>{ const i=window.WOS?.instance(); return !!(i && Object.keys(i.TAS).some(k=>i.TAS[k].n==='日光')); });
    const sun=await notes.evaluate(()=>{ const T=WOS.instance().TAS; return Object.keys(T).find(k=>T[k].n==='日光'); });
    assert.ok(sun && !['yan','bai','zhou'].includes(sun),'日光 is a user-created character');
    await notes.waitForFunction(()=>WOS.instance().state.db.notes.every(n=>!n.title.includes('探索清單')));   // 提到不在的示範角色、沒改過的範例先被拿掉
    const first=await notes.evaluate(()=>{ const i=WOS.instance(); return i.state.db.notes.map(n=>({id:n.id,title:n.title,sample:i.isSample(n),del:!!n.del,lock:!!n.lock})); });
    assert.ok(first.length && first.every(n=>n.sample),'every note in a fresh account is an app sample');
    assert.ok(first.some(n=>n.id==='n1'),'the sample that names 沈硯 stays while 沈硯 exists');
    const banner=notes.getByRole('group',{name:'範例筆記'});
    const shown=first.filter(n=>!n.del && !n.lock).length, hid=first.length-shown;
    const btext=await banner.innerText();
    assert.match(btext,new RegExp('有 '+shown+' 則是 App 附的範例'),'the banner counts the samples you can see in the list');
    if(hid)assert.match(btext,new RegExp('私密裡另有 '+hid+' 則'),'samples in 最近刪除／私密 are counted separately');
    await shot('notes-lib');
    await notes.getByRole('button',{name:/^全部備忘錄/}).click();
    await notes.waitForFunction(()=>WOS.instance().state.scr==='list');
    await notes.waitForFunction(n=>document.querySelectorAll('#nt-list .tag.smp').length>=n,Math.min(shown,1));
    out.cards=await notes.evaluate(()=>[...document.querySelectorAll('#nt-list button[aria-label]')].filter(b=>b.querySelector('.tag.smp')).length);
    assert.ok(out.cards>=1,'sample cards show 範例');
    await shot('notes-list');

    // 2) 你自己的筆記、改過的範例
    await notes.evaluate(()=>WOS.instance().newNote('blank'));
    await notes.waitForFunction(()=>WOS.instance().state.scr==='edit');
    await notes.locator('#ntitle').fill('我的週末清單');
    const mine=await notes.evaluate(()=>WOS.instance().state.nid);
    await notes.getByRole('button',{name:'返回列表'}).click();
    await notes.waitForFunction(()=>WOS.instance().state.scr!=='edit');
    await notes.evaluate(()=>WOS.instance().openNote('n4'));
    await notes.waitForFunction(()=>document.getElementById('ntitle')?.value==='11 月帳本');
    assert.equal(await notes.locator('.tag.smp').filter({hasText:'範例'}).count()>0,true,'the sample shows 範例 in the editor');
    await notes.locator('#ntitle').fill('11 月帳本（我的）');
    await notes.waitForFunction(()=>{ const i=WOS.instance(),n=i.note('n4'); return n.title==='11 月帳本（我的）' && !i.isSample(n); });

    // 3) 分享給自己建立的角色：只能「可閱讀」，不丟錯、不留下編的批註；舊資料硬開「可批註」也一樣
    await notes.evaluate(()=>WOS.instance().openNote('n1'));
    await notes.waitForFunction(()=>document.getElementById('ntitle')?.value==='和沈硯的約定');
    await notes.getByRole('button',{name:'分享給角色'}).click();
    await notes.waitForFunction(()=>WOS.instance().state.sheet==='share');
    const row=notes.locator('div.gc').filter({hasText:'日光'}).filter({hasText:'可閱讀'}).last();
    await row.waitFor();
    assert.equal(await row.getByRole('button').count(),2,'不分享 and 可閱讀 only');
    assert.match(await row.innerText(),/只開放閱讀/);
    await row.getByRole('button',{name:'可閱讀'}).click();
    await shot('notes-share');
    out.forced=await notes.evaluate(async k=>{
      const i=WOS.instance(),before=i.note('n1').cmts.length;
      i.updNote('n1',x=>{ x.share=Object.assign({},x.share,{[k]:'note'}); },false);
      await new Promise(r=>setTimeout(r,50));
      i.charComment('n1',k); i.charSuggest('n1',k); i.shareSet(k,'edit');
      await new Promise(r=>setTimeout(r,5200));
      const n=i.note('n1');
      return {added:n.cmts.length-before,share:n.share[k],sugs:n.sugs.filter(s=>s.who===k).length};
    },sun);
    assert.deepEqual(out.forced,{added:0,share:'read',sugs:0});
    // 示範角色預先寫好的批註標「範例」
    await notes.evaluate(()=>WOS.instance().setState({sheet:'cmts'}));
    await notes.waitForFunction(()=>WOS.instance().state.sheet==='cmts');
    assert.ok(await notes.locator('.tag.smp').filter({hasText:'範例'}).count()>0,'the demo character comment is marked 範例');
    await shot('notes-comments');
    await notes.evaluate(()=>WOS.instance().setState({sheet:''}));
    // n1 is now shared (share is not content): it is still a sample
    assert.equal(await notes.evaluate(()=>WOS.instance().isSample(WOS.instance().note('n1'))),true);
    await notes.getByRole('button',{name:'返回列表'}).click();
    await notes.evaluate(()=>WOS.instance().setState({scr:'lib',nid:null}));
    await notes.waitForFunction(()=>WOS.instance().state.scr==='lib');

    // 4) 清除範例：只拿掉沒改過的範例；可以復原；再清一次
    const expectGone=first.filter(n=>n.id!=='n4').map(n=>n.id).sort();
    await banner.getByRole('button',{name:'清除範例'}).click();
    await notes.waitForFunction(n=>WOS.instance().state.db.notes.length===n,2);
    await notes.waitForFunction(()=>{ const d=JSON.parse(localStorage.getItem('warmth.notes')); return d.notes.length===2; });
    out.left=await notes.evaluate(()=>JSON.parse(localStorage.getItem('warmth.notes')).notes.map(n=>n.id).sort());
    assert.deepEqual(out.left,[mine,'n4'].sort());
    assert.equal(await banner.count(),0,'no banner once the samples are gone');
    await notes.getByRole('button',{name:'復原'}).click();
    await notes.waitForFunction(n=>WOS.instance().state.db.notes.length===n,expectGone.length+2);
    await banner.getByRole('button',{name:'清除範例'}).click();
    await notes.waitForFunction(()=>{ const d=JSON.parse(localStorage.getItem('warmth.notes')); return d.notes.length===2 && d.sampleV===1; });
    out.cleared=await notes.evaluate(()=>{ const d=JSON.parse(localStorage.getItem('warmth.notes')); return {notes:d.notes.map(n=>n.title).sort(),folders:d.folders.map(f=>f.name),tags:d.tags.map(t=>t.name)}; });
    assert.deepEqual(out.cleared.notes,['11 月帳本（我的）','我的週末清單']);
    await shot('notes-cleared');
    await home();

    // 5) 手帳：四本範例標「範例」；翻開看不算改；改過的、自己做的留著
    let diary=await open('Diary');
    // A resumed OS window can already be in the book. Wait for the requested
    // openBook callback, which also closes the previous import sheet.
    async function openMine(){
      const id=await diary.evaluate(()=>{
        const i=WOS.instance(),id=i.state.data.books.find(b=>b.title==='我的手帳').id;
        i.openBook(id);
        return id;
      });
      await diary.waitForFunction(id=>{
        const s=WOS.instance().state;
        return s.view==='book' && s.bid===id && !s.opening && !s.sheet;
      },id);
    }
    async function addMusicPage(){
      const {old,next}=await diary.evaluate(()=>{
        const i=WOS.instance(),old=i.page().id,next=i.state.pg+1;
        i.addPage('music');
        return {old,next};
      });
      await diary.waitForFunction(({old,next})=>{
        const i=WOS.instance();
        return i.state.pg===next && !i.state.flip && i.page().id!==old;
      },{old,next});
    }
    assert.equal(await diary.locator('.meta .smp').count(),4);
    assert.match(await diary.getByRole('group',{name:'範例手帳'}).innerText(),/有 4 本是 App 附的範例/);
    await shot('diary-shelf');
    await diary.getByRole('button',{name:'打開《草莓日常 ♡》（範例）'}).click();
    await diary.waitForFunction(()=>WOS.instance().state.view==='book');
    await diary.locator('.top .tt .smp').waitFor();
    assert.equal(await diary.locator('.top .tt .smp').count(),1,'範例 in the open notebook');
    await shot('diary-book');
    await diary.getByRole('button',{name:'回到書架'}).click();
    await diary.waitForFunction(()=>WOS.instance().state.view==='shelf');
    await diary.evaluate(()=>{
      const i=WOS.instance();
      i.setData(d=>Object.assign({},d,{books:d.books.map(b=>b.id==='b2'?Object.assign({},b,{title:'我的兔兔'}):b)}));
      i.setState({cv:Object.assign(i.coverDraft(''),{title:'我的手帳'})});
    });
    await diary.evaluate(()=>WOS.instance().saveCover());
    await diary.waitForFunction(()=>WOS.instance().state.data.books.length===5);
    assert.deepEqual(await diary.evaluate(()=>WOS.instance().state.data.books.filter(b=>WOS.instance().isSample(b)).map(b=>b.id).sort()),['b1','b3','b4'],'opening is not editing; edited and new notebooks are yours');
    await diary.getByRole('group',{name:'範例手帳'}).getByRole('button',{name:'清除範例'}).click();
    await diary.getByRole('alertdialog',{name:'確認'}).getByRole('button',{name:'確定'}).click();
    await diary.waitForFunction(()=>{ try { const d=JSON.parse(localStorage.getItem('warmth.diary')); return d.books.length===2; } catch { return false; } });
    out.diary=await diary.evaluate(()=>JSON.parse(localStorage.getItem('warmth.diary')).books.map(b=>b.title).sort());
    assert.deepEqual(out.diary,['我的兔兔','我的手帳']);

    // 6) 音樂：沒有播放紀錄時，手帳和短信都說沒有（不放編的歌）
    await openMine();
    await diary.evaluate(()=>WOS.instance().setState({sheet:'imp',imp:'music'}));
    await diary.waitForFunction(()=>document.body.innerText.includes('還沒有播放紀錄'));
    assert.equal(await diary.getByRole('link',{name:'打開音樂'}).count(),1);
    assert.ok(!(await diary.evaluate(()=>document.body.innerText)).includes('虛構曲目'));
    await shot('diary-music-empty');
    await addMusicPage();
    assert.equal(await diary.evaluate(()=>WOS.instance().page().items.filter(x=>x.k==='ticket').length),0,'no invented song on the music page');
    await home();
    let msg=await open('Messages',()=>{ const i=window.WOS?.instance(); return !!(i && Object.keys(i.CT).some(k=>i.CT[k][0]==='日光') && i.state.data.convs); });
    const sunMsg=await msg.evaluate(()=>{ const i=WOS.instance(); return Object.keys(i.CT).find(k=>i.CT[k][0]==='日光'); });
    await msg.waitForFunction(k=>!!WOS.instance().state.data.convs[k],sunMsg);
    await msg.evaluate(k=>{ const i=WOS.instance(); i.open(k); i.attPick('music'); },sunMsg);
    await msg.waitForFunction(()=>document.body.innerText.includes('還沒有播放紀錄'));
    assert.equal(await msg.getByRole('link',{name:'打開音樂'}).count(),1);
    await shot('messages-music-empty');
    await msg.evaluate(()=>WOS.instance().setState({sheet:''}));
    await home();

    // 7) 「音樂」放一首歌（沒有網路，歌單是空的：放進一首本機測試歌，走 Music 自己寫 warmth.np 的那段）
    const music=await open('Music');
    await music.evaluate(()=>{ const i=WOS.instance(); i.SONGS.push({id:'h4',t:'雨停之前的那首歌',a:['測試歌手'],al:'測試專輯',d:200,c:['#33447E','#9FB6FF'],qa:'aac',py:''}); i.play('h4'); });
    const np=()=>music.evaluate(()=>JSON.parse(localStorage.getItem('warmth.np')||'null'));
    await music.waitForFunction(()=>{ try { return JSON.parse(localStorage.getItem('warmth.np')||'null')?.t==='雨停之前的那首歌'; } catch { return false; } });
    assert.deepEqual((({t,a,playing})=>({t,a,playing}))(await np()),{t:'雨停之前的那首歌',a:'測試歌手',playing:true});
    await music.evaluate(()=>WOS.instance().setState({playing:false}));   // 暫停也記下來
    await music.waitForFunction(()=>JSON.parse(localStorage.getItem('warmth.np')||'null')?.playing===false);
    await home();
    diary=await open('Diary');
    await openMine();
    await diary.evaluate(()=>WOS.instance().setState({sheet:'imp',imp:'music'}));
    const song=diary.locator('button.imp').filter({hasText:'雨停之前的那首歌'});
    await song.waitFor();
    assert.match(await song.innerText(),/測試歌手/);
    await shot('diary-music');
    await song.click();
    await diary.waitForFunction(()=>WOS.instance().page().items.some(x=>x.k==='ticket' && x.title==='雨停之前的那首歌'));
    await addMusicPage();
    await diary.waitForFunction(()=>WOS.instance().page().items.some(x=>x.k==='ticket' && x.title==='雨停之前的那首歌' && x.sub==='測試歌手'));
    await home();
    msg=await open('Messages');
    await msg.evaluate(k=>{ const i=WOS.instance(); i.open(k); i.attPick('music'); },sunMsg);
    const item=msg.locator('button.sact').filter({hasText:'雨停之前的那首歌'});
    await item.waitFor();
    assert.match(await item.innerText(),/測試歌手/);
    assert.ok(!(await msg.evaluate(()=>document.body.innerText)).includes('虛構曲目'));
    await shot('messages-music');
    await item.click();
    await msg.waitForFunction(k=>WOS.instance().state.data.convs[k].msgs.some(m=>m.card && m.card.k==='music' && m.card.n==='雨停之前的那首歌'),sunMsg);
    out.music=true;
    assert.deepEqual(errors,[]);
    return out;
  } finally { await browser.close(); srv.close(); }
}
if(!probe) {
  report.samples=await samplesCase({width:390,height:844},true);
  if(process.env.NOTE_SHOTS) await samplesCase({width:820,height:1180},false);
}
console.log(JSON.stringify(report));
if(process.env.NOTE_OUT)await writeFile(process.env.NOTE_OUT,JSON.stringify(report,null,2)+'\n');
