// Clean local origin, synthetic SQLite data and a recording model. The test
// only exposes selectors to the page it owns, never to the shipped app.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

export async function memoFixture(run,reopen) {
  const {browser,page,base,srv}=await localBrowser();
  const errors=[];
  try {
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/index.app.js*',async route=>{
      const response=await route.fetch();
      const hook=`
        window.testMemo={
          sc,ywRecallRows,ywTidyCands,pc,
          nRA,Gm,Xn,ywSharedRows,ywResident,ywTurnMems,ywExtractBatch,ywMP,ywMemPut,
          readers:db=>(ywMemoryReaders.get(db)?.size||0)+ywReaderStops.size,
          tickets:db=>typeof ywMemoDrafts==='undefined'?-1:ywMemoDrafts.get(db)?.size||0
        };`;
      await route.fulfill({response,body:await response.text()+hook});
    });
    await page.addInitScript(origin=>{
      if(top!==window||location.origin!==origin)return;
      Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
      sessionStorage.setItem('warmth.intro.session','1');
      for(const [k,v] of Object.entries({
        'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
        'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
        yowen_session:JSON.stringify({id:'memo_test',login:'tester',nick:'測試'})
      }))localStorage.setItem(k,v);
    },new URL(base).origin);
    async function open(){
      await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.testMemo&&window.YWVecMemApp&&window.ywMind?.pm&&window.WarmthOS?.homeReady,null,{timeout:45000});
    }
    await open();
    await page.evaluate(()=>{
      const app=YWVecMemApp,{db}=app,at=Date.now()-30000;
      db.setSetting('yw:initMode','none');
      db.setSetting('angel:sim',false);
      YWVecMem.setCfg({mode:'local'});
      const session=localStorage.getItem('yowen_session');
      const h=window.memo={
        db,app,at,session,calls:[],hook:null,model:'recording',
        async send(path,obj={},method='POST',signal){
          const res=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(obj),signal});
          return {status:res.status,...await res.json()};
        },
        seed(role,flags={}){
          const room='room_'+role,ids=['a_'+role,'b_'+role],labels=['一起去北城的河岸圖書館','歸還藍色封面的地圖集'];
          db.tx(()=>{
            db.run('INSERT INTO characters(id,name,data,created_at,updated_at) VALUES(?,?,?,?,?)',role,'讀者',
              JSON.stringify({proactiveOff:true,memoryPrefs:{longTerm:true}}),at,at);
            db.run("INSERT INTO conversations(id,type,members,settings,created_at) VALUES(?,'direct',?,?,?)",room,JSON.stringify([role]),'{}',at);
            for(let k=0;k<2;k++)db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,?,'text',?,?,?)",
              ids[k],room,'user',labels[k],JSON.stringify(k?flags:{}),at+k+1);
          });
          const path='conversations/'+room+'/memorize';
          return {
            role,room,ids,labels,
            draft:(list=ids,signal)=>h.send(path,{ids:list},'POST',signal),
            body:(d,items=d.draft)=>({ids,items,draftId:d.draftId,save:true}),
            put:(b,signal)=>h.send(path,b,'POST',signal),
            flag:on=>h.send('messages/'+ids[1]+'/flag',{noMem:on}),
            rolePrefs:opts=>testMemo.sc(app,role,{data:{memoryPrefs:{longTerm:true,...opts}}}),
            count:()=>db.get("SELECT count(*) n FROM memories WHERE character_id=? AND source='user'",role).n,
            visible:()=>testMemo.ywRecallRows(app,role).map(x=>x.id),
            selected:()=>testMemo.ywTidyCands(app,role).mems.map(x=>x.id)
          };
        }
      };
      app.llm.get=()=>({name:h.model,stream:async input=>{
        const lines=JSON.stringify(input.messages);
        h.calls.push({asked:lines.includes('河岸圖書館'),second:lines.includes('地圖集')});
        if(h.hook)await h.hook(input);
        return JSON.stringify({memories:[{content:'到圖書館還書',kind:'event',importance:4},{content:'喜歡地圖',kind:'preference',importance:2}]});
      }});
    });
    const result=await page.evaluate(run);
    let reload;
    if (reopen) {
      await open();
      reload=await page.evaluate(reopen,result);
    }
    const data={browser:browser.version(),...result,reload,errors};
    console.log(JSON.stringify(data));
    assert.deepEqual(errors,[]);
    return data;
  } finally {
    await browser.close();
    srv.close();
  }
}
