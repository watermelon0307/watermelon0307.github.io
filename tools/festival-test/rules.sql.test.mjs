import assert from 'node:assert/strict';
import {useFestival,script} from './db.mjs';
await useFestival(async({pg,scalar,apply})=>{
  await apply();
  const validate=s=>scalar('warmth_air_private.validate_script($1::jsonb)',s);
  await validate(script());
  const invalid=[
    x=>x.private='hidden',x=>x.roles[0].part='私人個性',x=>x.roles[0].id='personal',x=>delete x.roles[0].part,
    x=>x.roles[0].name=' ',x=>x.roles.push({id:'r2',part:'',name:x.roles[0].name}),
    x=>x.scenes[0].lines[0].text='www.example.com',x=>x.scenes[0].lines[0].text='x\u202ey',
    x=>x.scenes[0].lines[0].text='abc@example.invalid',x=>x.scenes[1].title='',
    x=>x.scenes[1].lines[0].text='<em>text</em>',x=>x.scenes[0].lines[0].role='unknown',
    x=>x.scenes[0].lines[0].text='x'.repeat(601), x=>x.scenes[0].choices[0].caption='搭電車',
    x=>x.scenes[0].choices[0].to='s1',x=>x.scenes[0].choices[0].to='s4',
    x=>x.scenes[0].choices[0].to='s3',x=>x.scenes[0].choices.shift(),
    x=>x.scenes[0].lines[1].feeling='happy1',x=>x.scenes[0].lines[1].cid='private',
    x=>x.scenes[1].choices=x.scenes[0].choices,x=>x.scenes[0].set='n/a',
    x=>x.scenes[0].lines=[],x=>x.scenes[1].lines=Array(49).fill(x.scenes[1].lines[0]),
    x=>x.scenes.reverse(),x=>x.roles[0].name='Private\nPerson',x=>x.scenes[1].lines[0].text=null,
    x=>x.scenes[0].exit='next',x=>x.scenes[0].title='a'.repeat(61),x=>delete x.scenes[0].choices,
    x=>x.scenes[1].lines[0].text='  \n  \n ',x=>x.scenes[1].title='aaaa\u000b'
  ];
  for(const change of invalid){
    const v=script();change(v);
    await assert.rejects(()=>validate(v),/LINK_FESTIVAL_SCRIPT|LINK_SAFETY/,String(change));
  }
  const max=script();
  max.scenes=Array.from({length:40},(_,i)=>({
    ...script().scenes[2],id:'s'+(i+1),title:'海島 '+i,
    lines:Array(6).fill(script().scenes[2].lines[0]),exit:i===39?'end':'next'}));
  await validate(max);
  max.scenes[39].lines.push(script().scenes[2].lines[0]);
  await assert.rejects(()=>validate(max),/LINK_FESTIVAL_SCRIPT/);
  console.log('Script validation and upgrade twice. Rejected',invalid.length+1,'invalid submissions. Accepted 40 scenes, 240 cues.');
});
