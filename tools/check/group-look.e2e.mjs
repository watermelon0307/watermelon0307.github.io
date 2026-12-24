// 群聊跟著聊天主題（瀏覽器裡跑）：node tools/check/group-look.e2e.mjs
//   六種主題 × 日夜、換主題就地跟著變（草稿不掉）、自己選色的群不動、群設定裡的「跟著主題／自己的顏色」、自己的氣泡與角色專屬氣泡。
//   GROUP_SHOTS=資料夾 會順便存截圖。
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {withAngel} from './angel-fixture.mjs';

const STYLES=['warmth','riso','tide','onyx','snow','syrup'],SHOTS=process.env.GROUP_SHOTS;
const asked=[];
await withAngel(async page=>{
  page.on('request',r=>{const m=/\/os\/(group-look\.\w+|chat-styles\/\w+\.css|bubble-shapes\.css)/.exec(r.url());if(m)asked.push(m[1]);});
  const id=await page.evaluate(async()=>{
    const db=YWVecMemApp.db;
    for(const [k,n] of [['snowy','林初雪'],['inky','沈硯'],['river','白川']]){angelAdd(k,{age:25});db.run('UPDATE characters SET name=? WHERE id=?',n,k);}
    const make=async(title,settings)=>{const c=await api('conversations',{members:['snowy','inky','river'],title});await api('conversations/'+c.id,{settings},'PUT');return c.id;};
    const theme=await make('週末看海的人',{speakMode:'mention'}),own=await make('讀書會',{theme:'sage',speakMode:'mention'});
    let n=0;const put=(conv,who,text,meta={})=>db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,?,'text',?,?,?)",'gl'+(++n),conv,who,text,JSON.stringify(meta),Date.now()-6e5+n*2e4);
    for(const c of [theme,own]){
      put(c,'snowy','到了嗎');put(c,'snowy','我在二號出口旁邊那家麵包店，剛好有靠窗的位子，先幫你點一杯熱的。');
      put(c,'inky','再十分鐘',{quote:{text:'到了嗎'}});put(c,'river','好');put(c,'user','一起走吧');put(c,'user','那我負責帶相機跟熱茶，誰怕冷先說。');
    }
    return {theme,own};
  });
  assert.deepEqual(asked,[],'還沒打開群聊：不下載群聊的樣式');

  await page.evaluate(()=>WarmthOS.nav('Group.html',{}));
  const f=page.frameLocator('.wos-win.top.ready[data-page="Group"] iframe'),q=s=>f.locator(s);
  await q('[data-g=open][data-id="'+id.theme+'"]').waitFor({timeout:15000});
  const root=q('#groot'),ev=(fn,arg)=>root.evaluate(fn,arg);
  const enter=async which=>{
    await ev((_,id)=>GR.openGroup(id),id[which]);
    await q('.g-msg').first().waitFor();
  };
  // 換主題走真的路：外殼那一層寫進設定，群聊頁收到 storage
  const style=async s=>{
    await page.evaluate(s=>localStorage.setItem('warmth.chat.look.style',s),s);
    await ev((el,s)=>new Promise((ok,no)=>{let n=0;const t=setInterval(()=>{if(el.ownerDocument.documentElement.dataset.chatStyle===s){clearInterval(t);setTimeout(ok,160);}else if(++n>150){clearInterval(t);no(Error('主題沒有換成 '+s));}},40);}),s);
  };
  const tone=async night=>{
    await page.evaluate(n=>{localStorage.setItem('warmth.ui.tone',n?'night':'mist');},night);
    await ev((el,n)=>el.ownerDocument.documentElement.classList.toggle('wk-night',n),night);await page.waitForTimeout(180);
  };
  const seen=()=>ev(el=>{
    const w=el.ownerDocument.defaultView,cs=(s,p)=>{const n=el.querySelector(s);return n?w.getComputedStyle(n,p):null;},rows=[...el.querySelectorAll('.g-msg')];
    const pick=s=>{const c=cs(s);return c?[c.backgroundColor,c.backgroundImage,c.color,c.borderRadius,c.boxShadow,c.borderTopWidth].join('|'):'';};
    const box=n=>{const r=n.getBoundingClientRect(),k=el.getBoundingClientRect().width/el.offsetWidth||1;return {w:r.width/k,h:r.height/k,l:(r.left-el.getBoundingClientRect().left)/k,r:(r.right-el.getBoundingClientRect().left)/k};};
    const vis=n=>n.getClientRects().length&&+w.getComputedStyle(n).opacity>.5;   // 有的主題畫在第一則，有的畫在最後一則
    const avs=[...new Set(rows.filter(r=>!r.classList.contains('me')).map(r=>r.querySelector('.cr-av')?.dataset.id))].map(id=>[...el.querySelectorAll('.cr-av[data-id="'+id+'"]')].filter(vis).length);
    return {
      gk:el.classList.contains('gk'),room:!!el.querySelector('#gview.cr-room .cr-top')&&!!el.querySelector('.cr-list'),
      their:pick('.g-msg:not(.me) .g-bub'),mine:pick('.g-msg.me .g-bub'),bg:cs('#gview').backgroundColor+cs('#gview').backgroundImage,
      count:rows.length,names:[...el.querySelectorAll('.g-name')].filter(n=>n.getClientRects().length).map(n=>n.textContent),
      noAvatar:avs.filter(n=>!n).length,avatars:avs.length,
      small:[...el.querySelectorAll('.cr-top > button,.cr-inbar > button')].filter(n=>n.getClientRects().length).map(n=>({n:n.getAttribute('aria-label'),...box(n)})).filter(b=>b.w<39.5||b.h<39.5).map(b=>b.n+' '+b.w.toFixed(1)+'x'+b.h.toFixed(1)),
      over:rows.map(box).filter(b=>b.l<-1||b.r>el.offsetWidth+1).length,
      kit:cs('.cr-list')?.backdropFilter
    };
  });
  /** 泡泡裡的字與泡泡底：對比至少 4.5（漸層取每一個色標裡最差的） */
  const contrast=()=>ev(el=>{
    const w=el.ownerDocument.defaultView,cv=el.ownerDocument.createElement('canvas').getContext('2d',{willReadFrequently:true});
    const rgb=(c,under)=>{cv.clearRect(0,0,1,1);if(under){cv.fillStyle=under;cv.fillRect(0,0,1,1);}cv.fillStyle=c;cv.fillRect(0,0,1,1);return [...cv.getImageData(0,0,1,1).data];};
    const lum=c=>{const v=c.slice(0,3).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;});return .2126*v[0]+.7152*v[1]+.0722*v[2];};
    const solid=w.getComputedStyle(el).getPropertyValue('--c-solid').trim(),out=[];
    for(const b of el.querySelectorAll('.xp-bub')){
      const c=w.getComputedStyle(b),stops=c.backgroundImage==='none'?[]:c.backgroundImage.match(/(?:rgba?|color)\([^)]*\)/g)||[];
      if(/url\(/.test(c.backgroundImage)||c.borderImageSource!=='none')continue;   // 九宮格圖的泡泡看截圖
      const flat=rgb(c.backgroundColor,solid),base='rgb('+flat.slice(0,3)+')',ink=lum(rgb(c.color,base));
      for(const g of (stops.length?stops:[base]).map(s=>lum(rgb(s,base)))){const r=(Math.max(g,ink)+.05)/(Math.min(g,ink)+.05);if(r<4.5)out.push(b.textContent.slice(0,6)+' '+r.toFixed(2));}
    }
    return out;
  });

  // ---------- 每一款：列表有標題與返回，篩選有用；聊天室的搜尋、更多、@ 是自己的圖示，不是私聊那幾顆 ----------
  await ev(()=>{const g=GR.S.groups;while(g.length<4)g.push({...g[0],id:'pad'+g.length,title:'湊數',unread:0,pinned:false});g[0].unread=2;g[1].unread=0;GR.render();});
  await q('[data-g=l-filter][data-v=unread]').click();
  assert.equal(await q('.gk-list .cs-row').count(),1,'未讀：只剩有未讀的群');
  assert.equal(await q('[data-g=l-filter][data-v=unread]').getAttribute('aria-pressed'),'true');
  await q('[data-g=l-filter][data-v=pinned]').click();assert.equal(await q('.gk-list .cs-row').count(),0);await q('.gk-list .cs-empty').waitFor();
  await q('[data-g=l-filter][data-v=all]').click();assert.equal(await q('.gk-list .cs-row').count(),4);
  const ALL=await ev(()=>WCS.list.map(x=>x.id)),shown=sel=>ev((el,sel)=>sel.filter(s=>{const n=el.querySelector(s),r=n&&n.getBoundingClientRect(),b=el.getBoundingClientRect(),c=n&&getComputedStyle(n);return !r||r.width<8||r.height<8||c.visibility==='hidden'||r.left<b.left-1||r.right>b.right+1;}),sel);
  assert(ALL.length>=30);
  // 按鈕的正中央點得到自己（沒有被輸入框或裝飾蓋住）；圖示用遮罩畫的，要真的有那張圖（沒給位置會變成一塊實心方塊）
  const covered=sel=>ev((el,sel)=>[...el.querySelectorAll(sel)].filter(n=>n.getClientRects().length).map(n=>{
    const r=n.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,hit=document.elementFromPoint(x,y),b=getComputedStyle(n,'::before'),name=n.getAttribute('aria-label')||n.className;
    if(!hit||!n.contains(hit))return name+' 被 '+(hit?hit.className||hit.tagName:'畫面外')+' 蓋住';
    const filled=b.content!=='none'&&b.display!=='none'&&parseFloat(b.width)>=14&&b.backgroundColor!=='rgba(0, 0, 0, 0)'&&b.backgroundImage==='none'&&b.position!=='absolute';
    return filled&&(b.maskImage||b.webkitMaskImage||'none')==='none'?name+' 的圖示是實心方塊':'';
  }).filter(Boolean),sel);
  for(const s of ALL) {await style(s);assert.deepEqual(await shown(['.gk-list .cs-title span','.gk-list .cs-home','.gk-list .cs-add','.gk-list .wf-tabs']),[],s+'：群聊列表的標題、返回、發起、篩選');assert.deepEqual(await covered('.gk-list .cs-top button'),[],s+'：群聊列表頂上的按鈕');}
  await enter('theme');
  for(const s of ALL) {
    await style(s);
    // 主題把圖示換成自己畫的小圖時，圖示會收起來、改用 ::before 的遮罩；群裡這三顆的意思跟私聊不同，不能沿用
    const wrong=await ev(el=>['.gk-find','.cr-top > .cr-video','.cr-inbar > .stkbtn:not(.gk-qt)'].filter(k=>{
      const n=el.querySelector(k),v=n.querySelector('svg'),c=getComputedStyle(v),b=getComputedStyle(n,'::before'),mask=b.content!=='none'&&(b.maskImage||b.webkitMaskImage||'none')!=='none';
      return document.documentElement.dataset.chatStyle==='pixel'?false:!v.getClientRects().length||c.visibility==='hidden'||mask;
    }));
    assert.deepEqual(wrong,[],s+'：搜尋、更多、@ 的圖示');
    assert.deepEqual(await covered('.cr-top button,.cr-inbar button'),[],s+'：頂欄與輸入列的按鈕');
    const tools=await ev(el=>[...el.querySelectorAll('.gk-qt')].filter(n=>n.getClientRects().length).map(n=>n.dataset.g));
    assert.deepEqual(tools,s==='sky'?['t-photo','t-rp']:/^(lime|dusk|ink)$/.test(s)?['t-photo']:[],s+'：QQ 的工具排有照片與紅包；LINE、Instagram、X 的輸入列有照片；別的沒有');
  }

  // ---------- 六種主題 × 日夜 ----------
  await q('#gdraft').fill('寫到一半');
  const looks=new Map();
  for(const s of STYLES){
    await style(s);
    for(const night of [false,true]){
      await tone(night);
      const v=await seen(),at=s+(night?' 夜':' 日');
      if(SHOTS)await page.screenshot({path:join(SHOTS,'e2e-'+s+(night?'-night':'-light')+'.png')});
      assert(v.gk&&v.room,at+'：群聊室要帶私聊那一套節點');
      assert.equal(v.count,6,at);assert.equal(v.over,0,at+'：沒有超出左右');
      assert.deepEqual(v.names.map(n=>n.trim()),['林初雪','沈硯','白川'],at+'：看得到是誰說的，連著說的只寫一次');
      assert.equal(v.avatars,3,at);assert.equal(v.noAvatar,0,at+'：每一組都有頭像');
      assert.deepEqual(v.small,[],at+'：點擊區至少 40');
      assert.deepEqual(await contrast(),[],at+'：泡泡的字要看得清楚');
      looks.set(at,v.their+v.mine+v.bg);
    }
    assert.equal(await q('#gdraft').inputValue(),'寫到一半',s+'：換主題不能弄丟草稿');
  }
  assert.equal(new Set(looks.values()).size,looks.size,'每種主題、日夜都要不一樣');
  assert.equal(asked.filter(x=>/^chat-styles\//.test(x)).length,new Set(asked.filter(x=>/^chat-styles\//.test(x))).size,'樣式檔只載一次');
  assert(!asked.includes('bubble-shapes.css'),'沒有用到造型就不載造型檔');

  // ---------- 自己的氣泡 ----------
  await style('riso');await tone(false);
  const riso=await seen();
  const bub=v=>page.evaluate(v=>localStorage.setItem('warmth.chat.look',JSON.stringify(v)),v).then(()=>page.waitForTimeout(700));
  await bub({shape:'s_ticket',mine:'grass',theirs:'lemon',bub:{inky:{q:{shape:'pill',mine:'theme',theirs:'pink'}}}});
  await q('.g-msg.me .cr-meav').first().waitFor({state:'attached'});
  const of=who=>ev((el,who)=>{
    const w=el.ownerDocument.defaultView,row=[...el.querySelectorAll('.g-msg')].find(r=>who==='me'?r.classList.contains('me'):r.querySelector('.g-name')?.textContent.trim().startsWith(who));
    const b=row.querySelector('.g-bub'),c=w.getComputedStyle(b);return {bg:c.backgroundColor+c.backgroundImage,ink:c.color,cls:row.closest('.gk-own')?.className||'',mark:row.closest('.gk-own')?.getClientRects().length};
  },who);
  const me=await of('me'),snowy=await of('林初雪'),inky=await of('沈硯');
  assert.match(me.cls,/\bob-s-ticket\b|\bob-/);assert.equal(me.mark,0,'外面那一層不佔位置');
  assert.notEqual(me.bg,riso.mine.split('|').slice(0,2).join(''),'我的泡泡換成自己選的');
  assert.equal(me.ink,'rgb(20, 36, 10)');assert.equal(snowy.ink,'rgb(58, 50, 8)','「給所有聊天」的設定');
  assert.equal(inky.ink,'rgb(74, 31, 44)','沈硯專屬的氣泡在群裡也用得到');assert.notEqual(inky.cls,snowy.cls);
  assert(asked.includes('bubble-shapes.css'),'用到造型才載造型檔');
  if(SHOTS)await page.screenshot({path:join(SHOTS,'e2e-bubbles.png')});
  await bub({});
  assert.equal((await seen()).their,riso.their,'拿掉之後回到主題的泡泡');

  // ---------- 自己選過顏色的群：換主題不動 ----------
  await enter('own');
  const mine=await seen();
  assert(!mine.gk&&!mine.room,'選過鼠尾草的群照舊');
  assert.equal(await ev(el=>el.style.getPropertyValue('--ga')),await ev(()=>GR.theme(GR.S.conv).a));
  await style('syrup');
  const after=await seen();
  assert.deepEqual([after.their,after.mine,after.gk],[mine.their,mine.mine,false],'換聊天主題，自己選色的群不變');

  // ---------- 群設定裡的選項 ----------
  const opt=v=>q('[data-g=i-theme-own][data-v="'+v+'"]');
  const saved=which=>page.evaluate(id=>api('conversations/'+id).then(c=>c.settings),id[which]);
  await q('.g-roombar [data-g=info]').last().click();
  await opt(1).waitFor();
  assert.equal(await opt(1).getAttribute('aria-checked'),'true');assert.equal(await opt(0).getAttribute('aria-checked'),'false');
  assert.equal(await q('.gk-pv').count(),2,'兩邊都看得到樣子');
  await opt(0).click();await q('#groot.gk').waitFor();
  assert.equal((await saved('own')).themeOwn,false);assert.equal((await saved('own')).theme,'sage','原本選的顏色留著');
  assert.equal(await opt(0).getAttribute('aria-checked'),'true');
  await opt(1).click();await q('#groot:not(.gk)').waitFor();
  await q('[data-g=i-theme][data-v=rose]').click();
  await page.waitForTimeout(400);
  const last=await saved('own');assert.equal(last.theme,'rose');assert.equal(last.themeOwn,true);
  assert.equal((await saved('theme')).themeOwn,undefined,'別的群不受影響');
});
console.log('群聊跟著聊天主題：每一款的列表與圖示、'+STYLES.length+' 種 × 日夜、即時換、自己選色、群設定、自己的氣泡，通過');
