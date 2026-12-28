// ROOM_CASE=routing node tools/perf-test/chat-recovery.e2e.mjs
// A separate, unread conversation with a large attachment on the last row.
// Exercise local HTTP handlers, permissions and SQLite. Do not start a model.
import assert from 'node:assert/strict';

export async function verifyRouting(frame,baseline) {
  const size=Number(process.env.ROUTE_ROWS||20000);
  assert.ok(Number.isSafeInteger(size)&&size>=1&&size<=100000);
  const inline=process.env.ROUTE_PORTRAIT==='1';
  const result=await frame.evaluate(async ({size,inline})=>{
    const app=top.YWVecMemApp,{db}=app;
    const room='room_18',role='reader_18',url='/api/conversations/'+room;
    const last='route_prior_'+size;
    const at=app.now().getTime()-size-5000;
    const portrait=inline&&'data:image/webp;base64,'+'x'.repeat(1536*1024);
    if(inline)db.run('UPDATE characters SET avatar=? WHERE id=?',portrait,role);
    db.tx(()=>{
      db.run("UPDATE conversations SET last_read_at=0,last_message_at=?,settings=? WHERE id=?",at+size,JSON.stringify({burst:'manual',quiet:true}),room);
      db.run("WITH RECURSIVE nums(k) AS (VALUES (1) UNION ALL SELECT k+1 FROM nums WHERE k<?) INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) SELECT 'route_prior_'||k,?,?,'text','測試先前的訊息',?+k FROM nums",size,room,role,at);
      db.run("UPDATE messages SET kind='image',content='/uploads/fixture.png',meta=? WHERE id=?",
        JSON.stringify({video:false,attachment:'x'.repeat(2*1024*1024)}),last);
    });
    await top.__yuwenLocal.flush();
    const snapshot=()=>db.get("SELECT length(meta) AS bytes,content,deleted_at FROM messages WHERE id=?",last);
    const before=snapshot(), normal=await WOS.api(url);
    const calls=[];
    let current;
    const get=db.get;
    db.get=function(sql,...params){
      const read=get.call(this,sql,...params);
      if(current && inline && read?.avatar===portrait)current.portraits++;
      if(current && sql.includes('AS yw_unread') && sql.includes('yw_content') && params.includes(room)) {
        current.inbox++;
        current.bytes+=(read?.yw_meta?.length||0)+(read?.yw_content?.length||0);
      }
      return read;
    };
    let models=0;
    const adapter=app.llm.get;
    app.llm.get=()=>({name:'local',model:'none',stream:async()=>{models++;throw Error('unexpected model call')}});
    async function run(action,path,body) {
      const row={action,inbox:0,bytes:0,portraits:0};
      const start=performance.now();
      current=row;
      try {
        return await WOS.api(path,body?{body}:undefined);
      } catch(e) {
        row.status=e.status||0;
        return null;
      } finally {
        current=null;
        row.ms=Math.round((performance.now()-start)*10)/10;
        calls.push(row);
      }
    }
    try {
      const packet={operationId:'route_test_01',text:'讀書會的議程',replyAs:'text'};
      const first=await run('send',url+'/messages',packet);
      const same=await run('retry',url+'/messages',packet);
      await run('conflict',url+'/messages',{...packet,text:'另一場讀書會'});
      const batch=await run('batch',url+'/burst');
      const next=await run('next',url+'/messages',{text:packet.text,operationId:'route_test_02'});
      await WOS.api('/api/characters/'+role+'/block',{body:{on:true,keepHistory:true}});
      await run('blockedRetry',url+'/messages',packet);
      await run('blocked',url+'/messages',{text:'這一則必須拒絕',operationId:'route_not_sent'});
      await run('missing','/api/conversations/no_such_room/messages',packet);
      const count=db.get("SELECT count(*) n FROM messages WHERE conversation_id=? AND sender='user'",room).n;
      const after=await WOS.api(url);
      return {size,calls,models,before,after:snapshot(),read:[normal.unread,after.unread],
        beforePreview:normal.preview,afterPreview:after.preview,mode:batch?.mode,pending:batch?.n,
        same:!!(first?.id && first.id===same?.id),next:!!(next?.id&&next.id!==first?.id),
        count,quiet:!!first?.meta?.noMem,setting:!!after.settings.replyVoice};
    } finally {
      db.get=get;
      app.llm.get=adapter;
    }
  },{size,inline});
  console.log('routing',JSON.stringify(result));
  assert.equal(result.models,0);
  assert.deepEqual(result.before,result.after);
  assert.equal(result.beforePreview,'[圖片]');
  assert.match(result.afterPreview,/讀書會的議程/);
  // A local outgoing message marks the thread read.
  assert.deepEqual(result.read,[size+150,0]);
  assert.equal(result.same,true);
  assert.equal(result.next,true);
  assert.equal(result.count,2);
  assert.equal(result.quiet,true);
  assert.equal(result.setting,true);
  assert.equal(result.mode,'manual');
  assert.equal(result.pending,1);
  assert.deepEqual(result.calls.map(r=>r.status||200),[200,200,409,200,200,403,403,404]);
  if(!baseline)for(const row of result.calls){
    assert.equal(row.inbox,0,row.action);
    if(inline && ['send','next'].includes(row.action))assert.ok(row.portraits>0&&row.portraits<=3,row.action);
  }
  return result;
}

export async function verifyPreviews(frame,baseline) {
  const result=await frame.evaluate(async baseline=>{
    const {db}=top.YWVecMemApp;
    const rows=[
      ['text','原文',{sub:'字幕\n換行'},'字幕 換行'],
      ['text','第一行\n第二行',{},'第一行 第二行'],
      ['text','已收回的原文',{recalled:true},'會話角色 4撤回了一則訊息'],
      ['image','/uploads/fixture.png',{video:true},'[影片]'],
      ['image','/uploads/picture.png',{},'[圖片]'],
      ['sticker','貼圖原文',{},'[貼圖]'],
      ['voice','這個字不顯示',{},'[語音]'],
      ['call','一同朗讀',{},'[通話] 一同朗讀'],
      ['action','回覆選項',{},'回覆選項'],
      ['text','轉發訊息',{fwd:{a:'秋天',b:'冬天',items:[]}},'[聊天記錄] 秋天 與 冬天'],
      ['text','文字'.repeat(80),{},'文字'.repeat(30)],
      ['text','我傳的訊息',{},'我：我傳的訊息','user'],
      ['text','收回的訊息',{recalled:1},'你撤回了一則訊息','user'],
      ['text','不完整的欄位','{','不完整的欄位']
    ];
    if(!baseline)rows.push(['text','舊版空欄位','null','舊版空欄位']);
    const serialized=rows.map(([, ,m],n)=>typeof m==='string'?m:JSON.stringify({...m,test_row:n}));
    db.tx(()=>rows.forEach(([kind,text,,,from],n)=>{
      db.run("UPDATE messages SET kind=?,sender=?,content=?,meta=? WHERE id=?",kind,from||'reader_'+(n+2),text,serialized[n],'read_'+(n+2)+'_150');
    }));
    const get=top.JSON.parse,counts=new Map();
    let list;
    try{
      top.JSON.parse=function(v,...rest) {
        if(typeof v==='string' && v.startsWith('{') && v.length<300 && v.includes('"test_row"'))counts.set(v,(counts.get(v)||0)+1);
        return get.call(this,v,...rest);
      };
      list=await WOS.api('/api/conversations?latest=1');
    } finally {top.JSON.parse=get;}
    return rows.map(([kind,text,meta,expected],n)=>{
      const room=list.find(row=>row.id==='room_'+(n+2)),m=room.latest;
      return {preview:room.preview,expected,kind,shape:m.kind===kind && m.content===text && m.conversationId===room.id &&
        m.meta!=null && m.id==='read_'+(n+2)+'_150' && (typeof meta==='string'||m.meta.test_row===n),
        decodes:typeof meta==='string'?null:counts.get(serialized[n])||0};
    });
  },baseline);
  console.log('inbox metadata parses',result.map(x=>x.decodes));
  for(const row of result) {
    assert.equal(row.preview,row.expected,row.kind);
    assert.ok(row.shape,row.kind);
    if(!baseline && row.decodes!==null)assert.equal(row.decodes,1,row.kind);
  }
}
