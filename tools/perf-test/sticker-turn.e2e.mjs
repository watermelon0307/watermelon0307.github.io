// Real role + global packs, current-room keyword ranking, page boundaries and
// SQL bridge payload. All fixture images are local strings, no remote model.
import assert from 'node:assert/strict';
import {withPromptFixture} from './prompt-fixture.mjs';

await withPromptFixture(async page=>{
  const report=await page.evaluate(async()=>{
    const f=promptTest, {id,at}=f, e=YWVecMemApp, db=e.db;
    db.run("UPDATE jobs SET status='cancelled' WHERE status='pending'");
    const actor=f.zA(db,id), room=(name,opt={})=>{
      db.run(`INSERT INTO conversations(id,type,title,members,settings,last_message_at,last_read_at,created_at)
        VALUES(?,'direct','訊息',?,?,?,?,?)`,name,JSON.stringify([id]),JSON.stringify(opt),at,at,at);
      return f.Xn(db,name);
    };
    const main=room('primary'),side=room('side',{noRecall:true}),normal=room('plain');
    const mark='銀河浮島',privateMark='遠方燈塔',pad='x'.repeat(32768);
    const put=(key,name,who=id,url=pad)=>db.run(`INSERT INTO stickers_ai
      (id,character_id,name,meaning,url,created_at) VALUES(?,?,?,'',?,?)`,key,who,name,url,at);
    put('own',mark,id,'main-image');
    put('common',mark,null,'shared-image');
    put('old',privateMark);
    put('other','隱藏邊界','another');
    for(let i=0;i<60;i++)put('r'+i,'圓圈'+i,i%2?id:null);
    const line=(cv,sender,kind='text',content='收到',opt={})=>{
      db.run(`INSERT INTO messages(id,conversation_id,created_at,sender,kind,content,meta,deleted_at,turn_id,variant)
        VALUES(?,?,?,?,?,?,?,?,?,?)`,'s'+ ++seq,cv.id,at,sender,kind,content,JSON.stringify(opt.meta||{}),
        opt.deleted?at+1:null,opt.turn||null,opt.variant||0);
    };
    let seq=0;
    line(main,'user','text',privateMark);
    for(let i=0;i<18;i++)line(normal,id,'text','圖片',{meta:{attachment:pad.repeat(3)}});
    line(normal,id,'sticker','上次的貼圖');
    line(normal,id);line(normal,'user','sticker');line(normal,id);
    line(normal,id,'text','失效分支',{turn:'t_not_active',variant:2});
    line(normal,id,'text','已刪除',{deleted:true});
    const ask=()=>f.ywAutoStk(e,normal,actor,mark,null,0)?.meta?.sticker?.url||null;
    const prev=e.rand;e.rand=()=>0;
    db.setSetting('stickers_freq','normal');
    db.setSetting('stickers_off',[]);
    e.data.tuning.stickers.max=100;
    const orig=db.all;
    let gap=0,windowBytes=0,catalogBytes=0,rooms=[],packQueries=0;
    db.all=function(sql,...args){
      const rows=orig.call(this,sql,...args);
      if(sql.includes('FROM messages m LEFT JOIN turns')){
        rooms.push(args[0]);
        if(args.at(-1)===16){
          gap++;
          windowBytes=Math.max(windowBytes,JSON.stringify(rows).length);
        }
      }
      if(sql.includes('FROM stickers_ai')){
        packQueries++;
        catalogBytes+=JSON.stringify(rows).length;
      }
      return rows;
    };
    const spacing=[ask()];
    line(normal,id);
    spacing.push(ask(),ask());
    db.setSetting('stickers_freq','often');
    f.Et(e,{conversationId:normal.id,sender:id,content:'一段話'});
    e.rand=()=>0.6;spacing.push(ask());
    e.rand=()=>0;spacing.push(ask());
    db.setSetting('stickers_freq','off');
    const prevGap=gap,prevRead=packQueries;
    const off=[ask(),f.RvA(e,actor,[])];
    const offReads=[gap-prevGap,packQueries-prevRead];
    db.setSetting('stickers_freq','normal');
    const names=f.RvA(e,actor,[]);
    const first=names.indexOf(mark),common=names.lastIndexOf(mark),last=names.indexOf('圓圈8');
    const ordered=first>=0&&first<last&&last<common&&!names.includes('隱藏邊界');
    e.data.tuning.stickers.max=1;
    const now=e.now; e.now=()=>new Date(at);
    const msg={kind:'text',meta:{},sender:'user',content:mark};
    rooms=[];
    const ranked=f.RvA(e,actor,[msg]);
    const empty=f.RvA(e,actor,[]);
    const flags=[{recalled:true},{hidden:true},{visit:'another'},{rejected:true},{forgot:true},{error:true}];
    const blocked=flags.every(meta=>f.RvA(e,actor,[{...msg,meta}])===empty);
    const reopens=rooms.slice();
    db.setSetting('stickers_off',['own','common']);
    const excluded=!f.RvA(e,actor,[msg]).includes(mark);
    db.setSetting('stickers_off',['own']);
    const sameName=f.FvA(e,normal,actor,mark)?.meta?.sticker?.url;
    db.setSetting('stickers_off',[]);
    e.rand=prev;e.now=now;
    f.Et(e,{conversationId:side.id,sender:'user',content:mark});
    let saw=false,opened=[];
    rooms=[];
    e.llm.get=()=>({name:'local',model:'fixture',stream:async(b,write)=>{
      if(b.purpose!=='chat')return '';
      const text=String(b.context);
      saw=text.includes(mark)&&!text.includes(privateMark);
      opened=rooms.slice();
      const reply='再出發。';write?.(reply+'\n');return reply;
    }});
    await f.Ul(e,{live:true,conv:side,character:actor,allowActions:true});
    return {spacing,off,offReads,ordered,windowBytes,catalogBytes,ranked:ranked.includes(mark),reopens,
      blocked,excluded,sameName,saw,opened};
  });
  console.log(JSON.stringify(report));
  assert.deepEqual(report.spacing,[null,'main-image',null,null,'main-image']);
  assert.deepEqual(report.off,[null,'']);
  assert.deepEqual(report.offReads,[0,0]);
  for(const k of ['ordered','ranked','blocked','excluded','saw'])assert.equal(report[k],true,k);
  assert.equal(report.sameName,'shared-image');
  assert.deepEqual(report.reopens,[]);
  assert.ok(report.opened.includes('side')&&!report.opened.includes('primary'));
  assert.ok(report.windowBytes>0&&report.windowBytes<1500);
  assert.ok(report.catalogBytes>0&&report.catalogBytes<140000);
});
