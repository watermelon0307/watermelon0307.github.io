// Walk the actual launcher at 320px. Settings change language in a
// different frame. A locale change must never be treated as a layout edit.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

const selected='warmth.home.labels.v1';
const layout='warmth.home.layout';
const labels=JSON.stringify({photos:'My album ✦'});
await withAngel(async page=>{
  const home=page.frames().find(f=>f.url().includes('/Home.dc.html'));
  await home.waitForFunction(()=>window.WOS?.instance()?.homeDate && document.querySelector('.wxlx'));
  const before=await page.evaluate(key=>localStorage.getItem(key),layout);
  const cases=[
    ['en','Chat','Manor','Refresh weather','Apps','Photos'],
    ['ja','チャット','邸宅','天気を更新','アプリ','写真'],
    ['ko','채팅','저택','날씨 새로 고침','앱 센터','사진'],
    ['zh-Hans','聊天','宅邸','刷新天气','应用中心','相册'],
    ['zh-Hant','聊天','宅邸','重新整理天氣','應用中心','相簿'],
    ['en','Chat','Manor','Refresh weather','Apps','Photos']
  ];
  for(const [code,chat,map,weather,apps,album] of cases){
    await page.evaluate(value=>localStorage.setItem('warmth.lang',value),code);
    await home.waitForFunction(([code,name,wx])=>document.documentElement.lang===code &&
      document.querySelector('[data-app=chat] .app > span:last-child')?.textContent===name &&
      document.querySelector('.wxs')?.getAttribute('aria-label')===wx,[code,chat,weather]);
    const view=await home.evaluate(()=>{
      const v=WOS.instance(), title=id=>document.querySelector('[data-app="'+id+'"] .app > span:last-child').textContent;
      const date=document.querySelector('.dl');
      const gap=el=>el.scrollWidth-el.clientWidth;
      const sample=(city)=>v.wgsVals && (()=>{
        const w={city,fc:[],et:'還沒有天氣資料',es:'點右上角重新整理，或打開天氣瓶'};
        v.homeWeather(w,{city,guess:false,src:'real'},false);
        return w.city;
      })();
      const next=[new Date(2026,11,31,23,59),new Date(2027,0,1)].map(d=>v.homeDate(d));
      const original=v.state.now;
      const month=v.homeDate(new Date(original));
      return {
        label:title('photos'), apps:title('market'), map:document.querySelector('.hl-manor').textContent.trim(),
        item:WarmthDesk.item('photos').n, fallback:WarmthDesk.item('photos').n0,
        date:date.textContent,month,next,customCity:sample('台北'),
        overflow:Math.max(...[...document.querySelectorAll('.hl-manor,.wxlh button,.wxe b')].map(gap))
      };
    });
    assert.equal(view.map,map);
    assert.equal(view.apps,apps);
    assert.equal(view.item,'My album ✦');
    assert.equal(view.label,view.item);
    assert.equal(view.fallback,album);
    const memo={en:'Memos',ja:'メモ',ko:'메모','zh-Hans':'备忘录','zh-Hant':'備忘錄'};
    assert.deepEqual(await page.evaluate(()=>['Main','Notes','Album'].map(p=>WarmthOS.pageName(p))),
      [chat,memo[code],view.label]);
    assert.equal(view.customCity,'台北');
    if(!code.startsWith('zh')){
      assert.notEqual(view.next[0],view.next[1]);
      assert.equal(view.date,view.month);
    }
    assert.ok(view.overflow<=1,JSON.stringify([code,view]));
    assert.deepEqual(await page.evaluate(([l,s])=>[localStorage.getItem(l),localStorage.getItem(s)],[layout,selected]),[before,labels]);
    // Also exercise the locale listener after opening the larger dictionary.
    if(code==='ja')await home.evaluate(()=>import('./i18n.js').then(()=>true));
  }
  await page.evaluate(key=>localStorage.removeItem(key),selected);
  await home.waitForFunction(()=>document.querySelector('[data-app=photos] .app > span:last-child')?.textContent==='Photos');
  await page.evaluate(()=>WarmthOS.setAppNames({}));
  assert.deepEqual(await page.evaluate(()=>['Album','Main','Notes'].map(p=>WarmthOS.pageName(p))),
    ['Photos','Chat','Memos']);
  assert.equal(await page.evaluate(()=>sim.calls),0);
},{width:320,height:720},async page=>{
  await page.addInitScript(([key,value])=>{
    if(self!==top)return;
    localStorage.setItem('warmth.lang','en');
    localStorage.setItem(key,value);
  },[selected,labels]);
},{mobileTouch:true,timezoneId:'Asia/Taipei'});
console.log('Home • five languages, narrow screen, date rollover, alias and layout preservation');

// The launcher routes Memos through Chizu, but an open Notes window keeps
// its own localized title. Renaming one must not rename the other.
await withAngel(async page=>{
  const home=page.frames().find(f=>f.url().includes('/Home.dc.html'));
  await home.waitForFunction(()=>window.WOS?.instance()?.A?.notes?.href?.includes('Chizu.html#/notes'));
  const target=()=>home.evaluate(()=>WOS.instance().A.notes.href);
  assert.equal(await home.evaluate(()=>WOS.instance().A.sc_focus?.href),'Chizu.html#/focus');
  assert.equal(await target(),'Chizu.html#/notes?view=memo');
  const open=async(name,url)=>{
    await page.evaluate(file=>{WarmthOS.nav(file)},url);
    await page.locator('.wos-win.top.ready[data-page="'+name+'"]').waitFor();
    await page.waitForFunction(()=>!document.querySelector('.wos-moving'));
  };
  await open('Chizu','Chizu.html');
  await open('Notes','Notes.dc.html');
  const title=async(name,expected)=>{
    await page.waitForFunction(([page,caption])=>
      document.querySelector('.wos-win[data-page="'+page+'"] iframe')?.title===caption,[name,expected]);
  };
  const chizu=await page.locator('.wos-win[data-page="Chizu"] iframe').getAttribute('title');
  await page.evaluate(key=>localStorage.setItem(key,JSON.stringify({notes:'My notes ✦',sc_focus:'My focus ✦',chat:'My chats ✦'})),selected);
  await title('Notes','My notes ✦');
  await title('Chizu',chizu);
  await open('Main','Main.dc.html');
  await title('Main','My chats ✦');
  await page.evaluate(()=>localStorage.setItem('warmth.lang','ja'));
  // Poll from the visible window. Covered frames pause animation callbacks,
  // and WebKit can discard the oldest background app after opening Chat.
  await page.waitForFunction(()=>
    document.querySelector('.wos-win[data-page=Home] iframe')?.contentDocument?.documentElement.lang==='ja');
  await title('Main','My chats ✦');
  await title('Notes','My notes ✦');
  await page.evaluate(key=>localStorage.removeItem(key),selected);
  for(const [code,notes,chat] of [
    ['en','Memos','Chat'],
    ['ja','メモ','チャット'],
    ['ko','메모','채팅'],
    ['zh-Hans','备忘录','聊天'],
    ['zh-Hant','備忘錄','聊天']
  ]){
    await page.evaluate(lang=>localStorage.setItem('warmth.lang',lang),code);
    await title('Notes',notes);
    await title('Main',chat);
    assert.equal(await target(),'Chizu.html#/notes?view=memo');
  }
  assert.equal(await page.evaluate(()=>sim.calls),0);
},{width:390,height:844},async page=>{
  await page.addInitScript(key=>{
    if(self!==top)return;
    localStorage.setItem(key,JSON.stringify({
      v:1,sc:2,L:{pages:[['notes','chizu','sc_focus']],dock:['chat']},F:{},lib:[]
    }));
  },layout);
},{mobileTouch:true});
console.log('Home • localized Chat and Memos windows, independent names and Chizu shortcuts');
