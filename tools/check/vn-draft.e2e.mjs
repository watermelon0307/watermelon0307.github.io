// Exercise the normal and visual novel composers in one disposable local
// profile. No model responses, external audio, network or paid work.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';
import {makeRooms} from './vn-fixture.mjs';

await withAngel(async (page,base)=>{
  page.setDefaultTimeout(18000);
  const {open,move}=await makeRooms(page);
  const key=(kind,n)=>'yw.tabDraft.'+JSON.stringify(['u_angel',kind,kind+n]);
  const saved=(kind,n)=>page.evaluate(k=>sessionStorage.getItem(k),key(kind,n));
  const other='第二間的筆記 🌱';
  const text='\n第一行前保留換行\n<這段是草稿> 🌕';
  async function book(frame){
    await frame.evaluate(()=>WarmthVN.open());
    await frame.waitForFunction(()=>WarmthVN.active && WarmthVN.state.mode==='input');
    return frame.locator('.vn-in textarea').last();
  }
  const send=async f=>f.locator('.vn-send').last().click();
  const result=[];
  for(const group of [true,false]){
    const kind=group?'group':'direct', normal=group?'#gdraft':'#draft';
    const f=await open(group);
    await move(f,group,2);
    await f.locator(normal).fill(other);
    assert.equal(await saved(kind,2),other);
    await move(f,group,1);
    const field=await book(f);
    // No microphone. Simulate the recognition boundary and deliver late
    // results from a cancelled capture after an edit and a room change.
    await f.evaluate(()=>{
      window.__voiceBefore=top.YWSTT;
      window.__capture=[];
      top.YWSTT={canListen:true,auto(end,part){
        const turn={end,part,stopped:0};
        __capture.push(turn);
        return ()=>{turn.stopped++;};
      }};
      document.querySelector('.vn-mic').click();
      __capture[0].part('還沒說完');
    });
    assert.equal(await saved(kind,1),null,'provisional recognition');
    await field.fill('第一筆');
    await f.evaluate(()=>{
      __capture[0].end('遲到的詞');
      document.querySelector('.vn-mic').click();
      __capture[1].end('確認');
    });
    assert.equal(await saved(kind,1),'第一筆，確認');
    assert.deepEqual(await f.evaluate(()=>__capture.map(t=>t.stopped)),[1,1]);
    await field.fill(text);
    await field.evaluate(el=>{
      el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true}));
      el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',repeat:true,bubbles:true}));
      document.querySelector('.vn-mic').click();
    });
    const before=await saved(kind,1);
    // Jump directly to a second chat while the reader is still open.
    await move(f,group,2);
    await f.waitForFunction(()=>!WarmthVN.active);
    await f.evaluate(()=>{__capture[2].end('已經換了房間');top.YWSTT=__voiceBefore;});
    await f.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
    result.push({kind,first:before,second:await f.locator(normal).inputValue(),saved:await saved(kind,2)});
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving,.wos-slash'));
  }

  assert.deepEqual(result,['group','direct'].map(kind=>({kind,first:text,second:other,saved:other})));
  // Reload without explicitly closing the original editor.
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady&&WarmthOS.visible,null,{timeout:45000});
  for (const group of [true,false]){
    const kind=group?'group':'direct',normal=group?'#gdraft':'#draft';
    const f=await open(group);
    await move(f,group,1);
    const field=await book(f);
    assert.equal(await field.inputValue(),text);
    await f.evaluate(()=>WarmthVN.close());
    await f.waitForFunction(()=>!document.querySelector('.vn-in textarea'));
    assert.equal(await f.locator(normal).inputValue(),text);
    if(group){
      const pick=async(start,end)=>f.evaluate(([start,end])=>{
        const box=document.querySelector('#gdraft');
        box.setSelectionRange(start,end);
        const target=document.querySelector('#gment [data-g="at"][data-id="islet"]');
        target.click();
        return [box.value,box.selectionStart,box.selectionEnd];
      },[start,end]);
      await f.locator(normal).fill('原本的文字');
      assert.deepEqual(await pick(0,2),['@islet 的文字',7,7]);
      assert.equal(await saved(kind,1),'@islet 的文字');
      const full='草'.repeat(3996);
      await f.locator(normal).fill(full);
      assert.deepEqual(await pick(0,0),[full,0,0]);
      assert.equal(await saved(kind,1),full);
      await f.locator(normal).fill(text);
    }
    const input=await book(f);
    await input.fill('尚未送出');
    await f.evaluate(()=>{
      const start=WOS.beginMessage;
      window.__allow=()=>{WOS.beginMessage=start;};
      WOS.beginMessage=()=>null;
    });
    await send(f);
    assert.equal(await input.inputValue(),'尚未送出','outgoing recovery unavailable');
    assert.equal(await saved(kind,1),'尚未送出');
    await f.evaluate(()=>window.__allow());
    if(group){
      await send(f);
      await f.waitForFunction(()=>GR.S.msgs.some(m=>m.sender==='user'&&m.content==='尚未送出'&&!m.local));
      assert.equal(await saved(kind,1),null);
      assert.equal(await page.evaluate(()=>YWVecMemApp.db.get("SELECT count(*) AS n FROM messages WHERE conversation_id='group1' AND sender='user'").n),1);
    }
    await f.evaluate(()=>WarmthVN.close());
    await f.waitForFunction(()=>!document.querySelector('.vn-in textarea'));
    assert.equal(await f.locator(normal).inputValue(),group?'':'尚未送出');
    assert.equal(await saved(kind,2),other);
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving,.wos-slash'));
  }
  // Explicit opt-in only. Close the original document and remove the
  // test tab's session to exercise the independent local recovery path.
  assert.equal(await page.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('yw.localDraft.'))),false);
  const local='已同意留在本機';
  for(const group of [true,false]){
    const kind=group?'group':'direct';
    const f=await open(group);
    await move(f,group,2);
    const field=await book(f);
    assert.equal(await field.inputValue(),other);
    assert.equal(await f.evaluate(()=>WOS.localDrafts(true)),true);
    await field.fill(local+kind);
    assert.equal(await saved(kind,2),null);
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving,.wos-slash'));
  }
  await page.goto(base+'/docs/warmth-recore.html');
  await page.evaluate(()=>sessionStorage.clear());
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady&&WarmthOS.visible,null,{timeout:45000});
  for(const group of [true,false]){
    const kind=group?'group':'direct';
    const f=await open(group);
    await move(f,group,2);
    const field=await book(f);
    assert.equal(await field.inputValue(),local+kind);
    assert.equal(await saved(kind,2),null);
    await f.evaluate(()=>WarmthVN.close());
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving,.wos-slash'));
  }
  console.log('✓ 預設草稿限分頁，選擇本機保存後，在空白分頁仍可復原兩間各自的文字');
  console.log('✓ 一對一與群聊切換保留各自的換行、輸入與草稿，無法暫存時保留文字，群聊收到回執只留一則');
},{width:390,height:844},null,{mobileTouch:true});
