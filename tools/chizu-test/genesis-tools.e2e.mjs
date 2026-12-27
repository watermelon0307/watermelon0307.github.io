import assert from 'node:assert/strict';
import {withBrowser} from './browser.mjs';

await withBrowser(async({open})=>{
  const page=await open({path:'/chizu/#/genesis'});
  await page.waitForSelector('.gn');
  const checks=await page.evaluate(async()=>{
    const [G,D,{store:S},R,V]=await Promise.all(['modules/genesis/plan','modules/database/data','core/store','core/registry','modules/genesis/versions'].map(f=>import('/chizu/'+f+'.mjs')));
    const run=(name,args={})=>R.tools.get(name).run(args,{source:'ai',grants:new Set(['know'])});
    const answer=await run('search_app_templates',{query:'快取量 輸出量'});
    const view=await run('preview_app_template',{template:answer.data[0].id});
    const test=await run('validate_app_idea',{idea:'記錄植物，要有位置、照片'});
    const before=G.apps().length;
    const id=G.build(G.clean(G.IDEAS.find(i=>i.id==='ai-meter'))),[c,d]=G.tablesOf(S.peek(id));
    const ids=D.addMany(c.id,[{title:'模型甲',單位價格:0},{title:'模型乙',單位價格:6},{title:'模型丙',單位價格:40}]).ids;
    S.update(ids[2],{secret:true});
    const item=D.addMany(d.id,[{title:'畫圖',模型:ids[0]}]).ids[0];
    const summary=()=>run('summarize_app',{app:id});
    const denied=await summary().then(()=>false,()=>true);
    V.checkpoint(id,'第一版');S.update(id,{toolMode:'write'});
    const stat=(await summary()).data[0],versions=(await run('inspect_app_versions',{app:id})).data;
    const relations=(await run('inspect_app_schema',{app:id})).data[1].relations;
    const next=G.build(G.clean(G.IDEAS.find(i=>i.id==='plants'))),cid=S.peek(next).tables[0];
    const from=D.addMany(cid,[{title:'保密的植物'}]).ids[0];
    const field=d.fields.find(f=>f.type==='relation');
    const get=()=>run('find_records',{database:d.id});
    const linked=JSON.stringify((await get()).data).includes('模型甲');
    S.update(d.id,{fields:d.fields.map(f=>f===field||f.id===field.id?{...f,relation:{...field.relation,collectionId:cid}}:f)});
    S.update(item,{props:{[field.id]:[from]}});
    const leak=JSON.stringify((await get()).data).includes('保密');
    await run('update_record',{id:item,values:{[field.name]:null}});
    const kept=S.peek(item).props[field.id]?.[0]===from;
    const raw=G.clean({title:{x:1},icon:['cat'],tables:[null,0,{id:'one',main:'品項',fields:[['重量','number',{default:{token:'raw'}}]],views:[['table','查詢',{sort:[['重量',{token:'raw'},'foo']]}]]}],home:[['add','one',null]]});
    return {answer:answer.total,view:view.open,test:test.data.tested.tables,before,denied,
      count:stat.count,avg:stat.stats.find(f=>f.field==='單位價格').average,versions:versions.length,
      target:relations[0].target,linked,leak,kept,raw:JSON.stringify(raw)};
  });
  assert.deepEqual({...checks,raw:undefined},{answer:1,view:'#/genesis?use=ai-meter',test:2,before:0,
    denied:true,count:2,avg:3,versions:1,target:'模型用量簿',linked:true,leak:false,kept:true,raw:undefined});
  assert.doesNotMatch(checks.raw,/raw|token|foo|object Object/);
  assert.deepEqual(page.errors,[]);
  console.log('✓ 六個 Genesis 工具、同意範圍、拒讀拒改其他應用的關聯值、外來設計清理');
});
