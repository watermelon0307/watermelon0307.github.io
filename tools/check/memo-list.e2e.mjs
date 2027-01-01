// Real nested WARMTH windows, isolated profile, synthetic text on loopback.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,srv,base}=await localBrowser({width:390,height:844},[],{mobileTouch:true});
page.setDefaultTimeout(60000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
async function boot(){
  await page.addInitScript(()=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_quickmemo',login:'local',nick:'測試'})
    }))localStorage.setItem(k,v)
  })
  await enter();
}
async function enter(){
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp?.db&&window.WarmthOS?.homeReady,null,{timeout:45000})
}

const nav='Chizu.html#/notes?view=memo';
async function open(){
  await page.evaluate(p=>WarmthOS.nav(p),nav);
  await page.waitForFunction(()=>document.querySelector('.wos-win.top[data-page="Chizu"] iframe')
    ?.contentDocument?.querySelector('#ch-app iframe')?.contentDocument?.querySelector('.nt-memo input')?.clientHeight);
  const frame=page.frames().find(f=>f.url().includes('/chizu/index.html'));
  const quick=frame.getByRole('textbox',{name:'記一則備忘',exact:true});
  await quick.waitFor();
  return {frame,quick};
}
const count=Number(process.env.MEMO_ROWS||1600);
assert.ok(Number.isSafeInteger(count) && count>=80 && count<=6000);
const stats=frame=>frame.evaluate(()=>({
  ready:Math.round(performance.now()), rows:document.querySelectorAll('.nt-list .nt-row').length, reads:window.memoReads??null,
  started:Math.round(performance.timeOrigin-top.performance.timeOrigin-top.memoStart),
  visible:document.querySelector('.nt-memo input').clientHeight>0,
  nodes:document.querySelectorAll('*').length,
  resources:performance.getEntriesByType('resource').length
}));
const nextPaint=frame=>frame.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
try {
  await page.context().addInitScript(()=>{
    if(window===top || Object.hasOwn(window,'memoReads'))return;
    const parse=JSON.parse;
    window.memoReads=0;
    JSON.parse=function(raw,...args){
      if(typeof raw==='string'&&raw.startsWith('{"_probe":"reading-list"'))window.memoReads++;
      return parse.call(this,raw,...args);
    };
  });
  await boot();
  await page.evaluate(count=>{
    function note(i,extra={}){
      return {id:'memo'+i,title:'觀測手帳 '+i,at:1700000000000-i,blocks:[
        {id:'b'+i,t:'p',v:i===count-1?'𠮷野櫻下的最後一則':'雲量與降雨 '.repeat(Math.abs(i%4)*7)},
        {id:'t'+i,t:'todo',v:'對照筆記',d:i%5===2}],...extra};
    }
    localStorage.setItem('warmth.notes',JSON.stringify({_probe:'reading-list',v:2,notes:[
      note(-1,{lock:true}),note(-2,{hidden:true}),note(-3,{private:true}),
      note(-4,{arch:true}),note(-5,{del:1}),note(-6,{sample:'demo'}),
      ...Array.from({length:count},(_,i)=>note(i))
    ],folders:[],tags:[],tpls:[],sort:{},pass:'',sampleV:1}));
    window.memoStart=performance.now();
  },count);
  const {frame,quick}=await open();
  const rows=frame.locator('.nt-list .nt-row');
  await rows.first().waitFor();
  await nextPaint(frame);
  const arrival=await stats(frame);
  await quick.fill('保留草稿，尚未送出');
  await frame.evaluate(()=>{for(let i=0;i<5;i++)window.dispatchEvent(new Event('focus'))});
  await nextPaint(frame);
  const refocus=await stats(frame);
  console.log('memo',JSON.stringify({count,arrival,refocus}));
  assert.ok(refocus.rows>0 && refocus.rows<35,'only mount the visible range');
  assert.equal(refocus.reads,1,'unchanged focus does not reparse the book');
  const draft='保留草稿，尚未送出';
  const search=frame.getByPlaceholder('在備忘錄裡找',{exact:true});
  const title=i=>'觀測手帳 '+i;
  const exact=i=>frame.getByText(title(i),{exact:true});
  const button=i=>rows.filter({has:exact(i)});
  const waitRow=async (i,active=false)=>frame.waitForFunction(({text,active})=>
    [...document.querySelectorAll('.nt-list .nt-row')].some(r=>{
      if(r.querySelector('b span')?.textContent!==text||active&&document.activeElement!==r)return false;
      const box=r.closest('.cz-pb').getBoundingClientRect(), row=r.getBoundingClientRect();
      return row.bottom>box.top && row.top<box.bottom;
    }),{text:title(i),active});
  const refresh=async(fn,arg)=>{await page.evaluate(fn,arg);await nextPaint(frame);};
  await search.fill('觀測手帳 -');
  await frame.getByText('沒有符合的備忘',{exact:true}).waitFor();
  await search.fill('𠮷野櫻');
  await waitRow(count-1);
  assert.equal(await rows.count(),1);
  await search.fill('');
  await waitRow(0);
  await button(0).focus();
  await page.keyboard.press('End');
  await waitRow(count-1,true);
  await page.keyboard.press('ArrowUp');
  await waitRow(count-2,true);
  assert.equal(await button(count-2).evaluate(el=>el.parentNode.getAttribute('aria-setsize')),String(count));
  await page.keyboard.press('Home');
  await waitRow(0,true);
  await page.keyboard.press('ArrowDown');
  await waitRow(1,true);
  await frame.evaluate(()=>document.activeElement.blur());
  await nextPaint(frame);
  const middle=Math.floor(count/2);
  const scrollMid=()=>frame.evaluate(i=>{
    const list=document.querySelector('.nt-memo-window');
    const box=list.closest('.cz-pb');
    box.scrollTop=list.offsetTop+list.firstElementChild.offsetHeight*i+6;
  },middle);
  await scrollMid();
  await waitRow(middle);
  const relative=()=>button(middle).evaluate(el=>Math.round(el.getBoundingClientRect().top-el.closest('.cz-pb').getBoundingClientRect().top));
  const before=await relative();
  await button(middle).evaluate(el=>el.focus({preventScroll:true}));
  await nextPaint(frame);
  await refresh(()=>{
    const book=JSON.parse(localStorage.getItem('warmth.notes'));
    book.notes.unshift({id:'new-id',title:'新置頂',pin:true,at:1800000000000,blocks:[]});
    localStorage.setItem('warmth.notes',JSON.stringify(book));
  });
  await frame.waitForFunction(total=>document.querySelector('.nt-memo-window [aria-setsize]')?.getAttribute('aria-setsize')===String(total),count+1);
  await nextPaint(frame);
  const after=await relative();
  console.log('memo anchor',JSON.stringify({before,after}));
  assert.ok(Math.abs(after-before)<=2,'keep the same reading position after an insert');
  await waitRow(middle,true);
  await page.setViewportSize({width:844,height:390});
  // Repeated Dynamic Type adjustments must keep the focused note on screen.
  for (const font of [21,15,23,18,16,22,17,21]) {
    await frame.evaluate(px=>{document.documentElement.style.fontSize=px+'px';},font);
    await nextPaint(frame);
    await waitRow(middle,true);
    const now=await relative();
    assert.ok(Math.abs(now-after)<=2,'keep the same reading position at '+font+'px ('+now+' vs '+after+')');
  }
  await nextPaint(frame);
  await waitRow(middle,true);
  await page.setViewportSize({width:390,height:844});
  await nextPaint(frame);
  await waitRow(middle,true);
  await page.keyboard.press('Enter');
  const edit=frame.locator('.nt-draft');
  await edit.waitFor();
  assert.equal(await edit.locator('input').first().inputValue(),title(middle));
  await refresh(id=>{
    const book=JSON.parse(localStorage.getItem('warmth.notes'));
    book.notes.find(n=>n.id===id).private=true;
    localStorage.setItem('warmth.notes',JSON.stringify(book));
  },'memo'+middle);
  await frame.getByText('這則備忘已移動或上鎖。',{exact:true}).waitFor();
  assert.equal(await exact(middle).count(),0);
  await page.keyboard.press('Escape');
  await frame.waitForFunction(()=>!document.querySelector('.nt-draft'));
  assert.equal(await quick.inputValue(),draft);

  // An interrupted restore cannot clobber the existing on-disk format.
  const invalid=await page.evaluate(()=>{
    const raw=localStorage.getItem('warmth.notes');
    const broken=JSON.parse(raw);
    broken.notes.splice(0,0,{...broken.notes[0],title:'重複的識別碼'});
    const before=JSON.stringify(broken);
    localStorage.setItem('warmth.notes',before);
    return before.length;
  });
  await frame.getByText('備忘錄要先整理一次',{exact:true}).waitFor();
  assert.equal(await rows.count(),0);
  assert.equal(await frame.evaluate(async()=>{
    const {addMemo}=await import('./modules/notes/memo.mjs');
    try {addMemo('不應寫入');return -1;}
    catch {return parent.localStorage.getItem('warmth.notes').length;}
  }),invalid);
  await refresh(()=>{
    const book=JSON.parse(localStorage.getItem('warmth.notes'));
    book.notes.shift();
    localStorage.setItem('warmth.notes',JSON.stringify(book));
  });
  await quick.waitFor();
  assert.equal(await quick.inputValue(),draft);
  await search.fill('𠮷野櫻');
  await waitRow(count-1);
  await button(count-1).click();
  await edit.waitFor();
  const input=edit.locator('input').first();
  await input.fill('最後一頁的新標題');
  await edit.getByRole('button',{name:'儲存備忘'}).click();
  await edit.waitFor({state:'detached'});
  assert.deepEqual(await page.evaluate(()=>{
    const book=JSON.parse(localStorage.getItem('warmth.notes'));
    return [book.notes.length,book.notes.at(-1).title,book.notes[1].lock];
  }),[count+7,'最後一頁的新標題',true]);

  // A registration or a background change is not a request to read private notes.
  const layer=frame.parentFrame();
  await layer.evaluate(()=>WOS.chizu.close());
  await layer.waitForFunction(()=>document.querySelector('#ch-app').hidden);
  const hiddenReads=await frame.evaluate(()=>window.memoReads);
  await page.evaluate(()=>{
    const book=JSON.parse(localStorage.getItem('warmth.notes'));
    book.notes.at(-1).lock=true;
    localStorage.setItem('warmth.notes',JSON.stringify(book));
  });
  await frame.evaluate(()=>window.dispatchEvent(new StorageEvent('storage',{key:'warmth.notes'})));
  assert.deepEqual(await frame.evaluate(async()=>{
    const {memos}=await import('./modules/notes/memo.mjs');
    return [window.memoReads,memos.peek().list.length];
  }),[hiddenReads,0]);
  await layer.evaluate(()=>WOS.chizu.open('#/notes?view=memo'));
  await quick.waitFor();
  await frame.getByText('沒有符合的備忘',{exact:true}).waitFor();
  assert.equal(await quick.inputValue(),draft);
  const refreshed=await frame.evaluate(()=>window.memoReads);
  assert.equal(refreshed,hiddenReads+1,'coalesce changes until the list becomes visible');
  // Simulate a delayed browser notification following a foreground refresh.
  // A later change with exactly the same length must take effect, even if
  // an older event happens to arrive before the new one.
  const echo=await frame.evaluate(async()=>{
    const {memos}=await import('./modules/notes/memo.mjs');
    const key='warmth.notes', source=parent.localStorage.getItem(key);
    const before=window.memoReads;
    const notify=()=>window.dispatchEvent(new StorageEvent('storage',{key,newValue:source}));
    notify(); notify();
    const duplicate=window.memoReads-before;
    const next=source.replace('觀測手帳 0','觀測手冊 0');
    if(next===source || source.length!==next.length)throw Error('Same-length edit missing');
    parent.localStorage.setItem(key,next);
    notify();
    const changed=memos.peek().list.some(n=>n.title==='觀測手冊 0');
    const n=window.memoReads;
    const locked=next.replace('"title":"觀測手冊 0"','"lock":true,"title":"觀測手冊 0"');
    parent.localStorage.setItem(key,locked);
    window.dispatchEvent(new StorageEvent('storage',{key,newValue:locked}));
    return {duplicate,changed,updates:n-before,removed:!memos.peek().list.some(n=>n.id==='memo0'),applied:window.memoReads-n};
  });
  console.log('memo confirmation',JSON.stringify(echo));
  assert.deepEqual(echo,{duplicate:0,changed:true,updates:1,removed:true,applied:1});

  const ownWrite=await frame.evaluate(async()=>{
    const {memos,addMemo}=await import('./modules/notes/memo.mjs');
    const key='warmth.notes', before=window.memoReads;
    const id=addMemo('本機新備忘\n保留最新上鎖狀態');
    const after=window.memoReads;
    const snapshot=memos.peek();
    window.dispatchEvent(new StorageEvent('storage',{key}));
    const result={
      fresh:after-before,duplicates:window.memoReads-after,stable:memos.peek()===snapshot,
      added:snapshot.list.some(n=>n.id===id),removed:!snapshot.list.some(n=>n.id==='memo0')
    };
    // Invalidate on logout even during the echo suppression window.
    window.dispatchEvent(new StorageEvent('storage',{key:'yowen_session'}));
    return {...result,verified:window.memoReads-after};
  });
  assert.deepEqual(ownWrite,{fresh:1,duplicates:0,stable:true,added:true,removed:true,verified:1});  await layer.evaluate(()=>WOS.chizu.open('#/tasks'));
  await frame.waitForFunction(()=>location.hash==='#/tasks' && !document.querySelector('.nt-memo'));
  await nextPaint(frame);
  const background=await frame.evaluate(async()=>{
    const {memos}=await import('./modules/notes/memo.mjs');
    const before=window.memoReads;
    window.dispatchEvent(new StorageEvent('storage',{key:'warmth.notes'}));
    window.dispatchEvent(new Event('focus'));
    return [memos.peek().list.length,window.memoReads-before];
  });
  assert.deepEqual(background,[0,0],'no memo subscriptions on an unrelated pane');
  await layer.evaluate(()=>WOS.chizu.open('#/notes?view=memo'));
  await quick.waitFor();
  assert.equal(await quick.inputValue(),draft);
  await refresh(()=>{
    const book=JSON.parse(localStorage.getItem('warmth.notes'));
    book.notes[0].blocks=[null];
    localStorage.setItem('warmth.notes',JSON.stringify(book));
  });
  await frame.getByText('備忘錄要先整理一次',{exact:true}).waitFor();
  const changed=await frame.evaluate(async()=>{
    const {addMemo}=await import('./modules/notes/memo.mjs');
    const book=parent.localStorage.getItem('warmth.notes');
    try{addMemo('不應加入');}catch{}
    return book!==parent.localStorage.getItem('warmth.notes');
  });
  assert.equal(changed,false);
  assert.deepEqual(errors,[]);
  console.log('✓ 芝芝備忘錄只建立可見列，搜尋、鍵盤與外部更新保留草稿和閱讀位置');
}finally{
  await browser.close();
  srv.close();
}
