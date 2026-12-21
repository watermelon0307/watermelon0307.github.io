// New York skips 02:00 on March 14 but a UTC role still has that hour.
// Both roles have one hour free. A second case crosses a quarter-hour zone.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';
await withAngel(async page=>{
  const result=await page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    sim.now=+new Date(2027,2,12,14);
    const ids=['zone_a','zone_b'];
    const routine={wake:'01:00',work:'04:00',lunch:'11:45',off:'12:30',sleep:'18:00'};
    const set=(zone,start,finish)=>{
      for(const id of ids){
        db.run("UPDATE characters SET data=json_set(data,'$.timezone',?) WHERE id=?",zone,id);
        for(const date of ['2027-03-13','2027-03-14']){
          const day=[{time:'00:00',activity:'工作',busy:true}];
          if(date==='2027-03-14')day.push({time:start,activity:'散步'},{time:finish,activity:'工作',busy:true});
          db.run("INSERT OR REPLACE INTO daily(date,kind,ref,data) VALUES(?,'schedule',?,?)",date,id,JSON.stringify(day));
        }
      }
    };
    for(const id of ids)angelAdd(id,{timezone:'UTC',routine});
    db.run("UPDATE jobs SET status='cancelled' WHERE status='pending'");
    await api('an/tick',{syncOnly:true,sync:true});
    await api('an/cfg',{freq:'normal',ai:false,participate:true,quiet:{on:false}});
    const club=await api('an/community',{name:'兩地交換',topic:'閱讀',members:ids});
    async function compare(zone,begin,end){
      set(zone,begin,end);
      const v=await api('an/community/'+encodeURIComponent(club.id)+'/slots',{day:'2027-03-13',durationMin:60});
      return v.slots.map(s=>new Date(s.startsAt).toISOString());
    }
    const utc=await compare('UTC','03:00','04:00');
    const nepal=await compare('Asia/Kathmandu','08:45','09:45');
    const other=await compare('UTC','02:00','03:00');
    return {utc,nepal,other,calls:sim.calls,zone:Intl.DateTimeFormat().resolvedOptions().timeZone};
  });
  console.log(result);
  assert.equal(result.zone,'America/New_York');
  assert.equal(result.calls,0);
  assert.deepEqual(result.utc,['2027-03-14T03:00:00.000Z']);
  assert.deepEqual(result.nepal,result.utc);
  assert.deepEqual(result.other,['2027-03-14T02:00:00.000Z']);
},undefined,undefined,{timezoneId:'America/New_York'});
