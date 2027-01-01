// Exercise prompt assembly, not only the string formatter. Pure loopback
// fixture with a synthetic account, inventory and controlled provider.
import assert from 'node:assert/strict';
import {withPromptFixture} from './prompt-fixture.mjs';
await withPromptFixture(async(page,baseline)=>{
  const result=await page.evaluate(async()=>{
    const f=promptTest,e=YWVecMemApp,{db}=e,{id,at}=f;
    const agent=YWShopAgent,reads=[],out={};
    db.setSetting('wallet_user',10000);
    const payload={log:[
      {by:id,item:'ONLY_MY_SHOP_ITEM',t:Date.now(),r:'bought'},
      {by:'other',item:'OTHER_SHOP_ITEM',t:Date.now(),r:'bought'}
    ]};
    localStorage.setItem('yw_daigou_v1',JSON.stringify(payload));
    // First real turn must not rely on a catalogue prefetch.
    const request=window.fetch;
    window.fetch=async function(url,...args){
      if(typeof url==='string'&&/^\/api\/(life\/mall|theater\/gate)/.test(url))reads.push(url);
      return request.call(this,url,...args);
    };
    const modules={shop:agent,phone:window.YWPhoneAgent,music:window.WarmthTaMusic,
      mcp:window.YWMcpAgent,ask:window.YWPayAsk,food:window.YWMeituan,alt:window.YWCharAlts};
    let active;
    for(const [key,target]of Object.entries(modules)){
      if(!target?.note || Object.isFrozen(target)) continue;
      const note=target.note;
      target.note=function(...args){
        const value=note.apply(this,args);
        if(active)active[key]=(value||'').length;
        return value;
      };
    }
    const item=e.data.mall.items.find(x=>x.category==='服飾'&&x.price>0&&x.price<=1800);
    const cases=[
      ['plain','今天的海風很舒服，想聽聽你的想法'],
      ['buy','請幫我從商城買一件外套'],
      ['isolated','可不可以幫我代購？',{noRecall:true,quiet:true}],
      ['legacy','可不可以幫我代購？',{noRecall:true}],
      ['readOnly','上次買了什麼？',{quiet:true}],
      ['follow','換一件呢？',{},'挑件想買的衣服'],
      ['named',item.name+' 好看嗎？'],
      ['english','Could you buy me a jacket?'],
      ['separate','再買一件外套'],
      ['privacyPlugin','請幫我買件外套'],
      ['private','請幫我買件外套'],
      ['disabled','請幫我買件外套']
    ];
    for(const [key,query,opts,prior] of cases){
      const cid='store_'+key;
      db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at,settings) VALUES(?,'direct','',?,?,?,?,?)",
        cid,JSON.stringify([id]),at,at,at,JSON.stringify(opts||{},null,2));
      const say=(content,sender='user')=>f.Et(e,{conversationId:cid,sender,kind:'text',content});
      if(prior){say(prior);say('我會先挑這一件。',id);}
      const source=say(query);
      if(key==='private')db.run("UPDATE characters SET data=json_set(data,'$.memoryPrefs',json(?)) WHERE id=?",JSON.stringify({longTerm:false}),id);
      payload.log[0].room=key==='separate'?'not-this-room':cid;
      payload.log[1].room=cid;
      localStorage.setItem('yw_daigou_v1',JSON.stringify(payload));
      if(key==='privacyPlugin'){
        window.WarmthTaMusic.note=()=>{throw Error('broken optional music')};
      }
      const character=f.zA(db,id);
      if(key==='disabled')agent.setPerm(id,false);
      let invoked=0;
      active=out[key]={};
      e.llm.get=()=>({name:'offline',model:'local',stream:async(req,write)=>{
        if(req.purpose!=='chat')return '';
        invoked++;
        const sys=String(req.system)+String(req.context||"");
        Object.assign(active,{catalog:sys.includes('【代購】'),mine:sys.includes('ONLY_MY_SHOP_ITEM'),
          other:sys.includes('OTHER_SHOP_ITEM'),actor:sys.includes('曉嵐'),len:sys.length});
        write('我在看窗外。');return '我在看窗外。';
      }});
      await f.Ul(e,{conv:f.Xn(db,cid),character,live:true,allowActions:true});
      active.invoked=invoked;
      active.private=!!JSON.parse(db.get('SELECT meta FROM messages WHERE id=?',source.id).meta).noMem;
      active=null;
    }
    return {out,reads:reads.length,charged:10000-db.getSetting('wallet_user')};
  });
  const {out}=result;
  console.log('prompt contributions',JSON.stringify(out.plain),JSON.stringify(out.buy),
    'catalog+history',Object.entries(out).map(([k,v])=>k+'='+Number(v.catalog)+Number(v.mine)).join(' '),
    'reads',result.reads,'cost',result.charged);
  if(baseline)return;
  for(const [key,row]of Object.entries(out)){
    assert.equal(row.invoked,1,key);
    assert.equal(row.actor,true,key);
    if(['legacy','isolated','readOnly'].includes(key))assert.equal(row.private,true,key);
    assert.equal(row.other,false,key);
    assert.equal(row.catalog,!['plain','legacy','isolated','disabled'].includes(key),key);
    assert.equal(row.mine,!['plain','legacy','isolated','private','disabled','separate'].includes(key),key);
  }
  assert.equal(out.plain.shop||0,0);
  assert.ok(out.buy.shop>0 && out.buy.shop<1150);
  assert.equal(result.reads,0);
  assert.equal(result.charged,0);
});
