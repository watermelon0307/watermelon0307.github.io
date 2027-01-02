// Disposable local chat database, no model calls. Count real SQL reads.
import {localBrowser} from '../check/browser-fixture.mjs';
import assert from 'node:assert/strict';
const {page,srv,base,browser}=await localBrowser({width:370,height:740},[],{
  serve(req,res,path){
    if(/\.(mp3|wav|m4a|ogg|aac|flac)$/i.test(path)){res.writeHead(410);res.end();return true;}
  }
});
page.setDefaultTimeout(75000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message.slice(0,96)));
try{
  await page.addInitScript(theme=>{
    if(top!==window||location.protocol!=='http:')return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const key of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(key,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,theme,quality:'low',sound:false}));
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.livewall','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_live',login:'live',nick:'測試'}));
    Object.defineProperty(navigator,'deviceMemory',{value:8});
  },'abyss');
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  const stats=await page.evaluate(async()=>{
    const {db}=YWVecMemApp,at=Date.now()-10000;
    const label=i=>'標記 '+i+' 「海與天」';
    const subject=i=>i===4?'name " ] 🌱':i===12?'constructor':'name_'+i;
    db.tx(()=>{
      const big=JSON.stringify({persona:'僅供測試'.repeat(18000)});
      for(let i=0;i<2060;i++){
        db.run('INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES (?,?,?,?,?,?)',
          subject(i),label(i),'custom',i<36?big:'{}',at+i,at+i);
      }
      for(let i=0;i<74;i++){
        const rid='in_'+i, role=subject(i%36), group=i>=36, title=group?'讀書會 '+i:'';
        const sender=i===72?'user':i===73?'missing':role;
        db.run("INSERT INTO conversations(id,type,title,members,last_message_at,created_at) VALUES (?,?,?,?,?,?)",
          rid,group?'group':'direct',title,JSON.stringify(group?[role,subject((i+1)%36)]:[role]),at+i,at);
        db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES (?,?,?,'text',?,?,?)",
          'revoke_'+i,rid,sender,'',JSON.stringify({recalled:true}),at+i);
      }
    });
    async function query(suffix){
      const data={observed:false,gets:0,lists:0,full:0,roles:0,chars:0};
      let active=false;
      const {get,all}=db;
      const count=(sql,found)=>{
        if(!active || !/\bFROM\s+characters\b/i.test(sql))return;
        if(/SELECT\s+\*/i.test(sql))++data.full;
        for(const row of found)if(row){data.roles++;data.chars+=JSON.stringify(row).length;}
      };
      db.get=function(sql,...args){
        const row=get.call(this,sql,...args);
        if(active && /\bFROM\s+characters\b/i.test(sql))data.gets++;
        count(sql,[row]);
        return row;
      };
      db.all=function(sql,...args){
        const rows=all.call(this,sql,...args);
        // Only count the synchronous list projection, not other tabs'
        // scheduled character activity before or after the request.
        if(!data.observed && sql.includes('FROM conversations c') && sql.includes('ORDER BY') &&
           rows.some(r=>/^in_\d+$/.test(r.id))){
          data.observed=active=true;
          queueMicrotask(()=>active=false);
        }
        if(active && /\bFROM\s+characters\b/i.test(sql))data.lists++;
        count(sql,rows);
        return rows;
      };
      try{
        const res=await fetch('/api/conversations?'+suffix);
        if(!res.ok)throw Error('list status '+res.status);
        const rows=await res.json();
        const list=rows.filter(r=>/^in_\d+$/.test(r.id));
        return {...data,n:list.length,check:[4,12,36,72,73].map(i=>{
          const row=list.find(r=>r.id==='in_'+i);
          return [row?.title||'',row?.preview||''];
        })};
      }finally{db.get=get;db.all=all;}
    }
    const direct=await query('latest=1');
    const cards=await query('view=group-cards');
    const groups=await query('view=groups');
    const labels=await query('view=labels');
    db.run("UPDATE characters SET name='新名字' WHERE id=?",subject(4));
    const edit=await query('latest=1');
    db.run("UPDATE conversations SET title='我的標題' WHERE id LIKE 'in_%' AND type='direct'");
    const titled=await query('latest=1');
    db.run("UPDATE messages SET content='今日讀書',meta='{}' WHERE id LIKE 'revoke_%'");
    const plain=await query('latest=1');
    return {direct,cards,groups,labels,edit,titled,plain};
  });
  console.log(JSON.stringify({browser:browser.version(),queries:Object.entries(stats).map(([role,s])=>[role,s.n,s.gets,s.lists,s.full,s.roles,s.chars])}));
  const {direct,cards,groups,labels,edit,titled,plain}=stats;
  assert.deepEqual(direct.check,[
    ['標記 4 「海與天」','標記 4 「海與天」撤回了一則訊息'],
    ['標記 12 「海與天」','標記 12 「海與天」撤回了一則訊息'],
    ['讀書會 36','標記 0 「海與天」撤回了一則訊息'],
    ['讀書會 72','你撤回了一則訊息'],['讀書會 73','對方撤回了一則訊息']]);
  assert.equal(direct.n,74);
  for(const s of [cards,groups]){
    assert.equal(s.n,38);
    assert.deepEqual(s.check.slice(2),direct.check.slice(2));
  }
  assert.deepEqual(labels.check,direct.check.map(([title])=>[title,'']));
  assert.deepEqual(edit.check[0],['新名字','新名字撤回了一則訊息']);
  assert.deepEqual(titled.check[0],['我的標題','新名字撤回了一則訊息']);
  assert.deepEqual(plain.check[0],['我的標題','今日讀書']);
  assert.deepEqual(errors,[]);
  for(const result of Object.values(stats)){
    assert.ok(result.observed);
    assert.equal(result.full,0,'inbox loaded a full character');
    assert.equal(result.gets,0,'inbox read a single name per row');
    assert.ok(result.lists<=1);
    assert.ok(result.roles<50,'read unrelated profiles');
  }
  console.log('✓ 撤回提示與標題只讀取相關名字。私聊、群聊、未知來源及改名後顯示正確');
}finally{await browser.close();srv.close();}
