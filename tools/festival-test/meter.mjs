// Service credentials stay in this node process and only connect to a
// disposable loopback PostgREST database. Read test-account totals only.
import assert from 'node:assert/strict';

export async function usage(peer){
  const base=process.env.LOCAL_SUPABASE_URL;
  assert.match(base||'',/^http:\/\/127\.0\.0\.1:\d+$/);
  assert(process.env.LOCAL_SERVICE);
  const id=encodeURIComponent(peer.auth.session.user.id);
  async function rows(name,field){
    const res=await fetch(base+'/rest/v1/'+name+'?user_id=eq.'+id+'&select='+field,{
      headers:{apikey:process.env.LOCAL_ANON_KEY,Authorization:'Bearer '+process.env.LOCAL_SERVICE},redirect:'error'
    });
    assert.equal(res.status,200);
    return res.json();
  }
  const [daily,bills]=await Promise.all([rows('warmth_usage','used'),rows('warmth_charges','cost')]);
  return {used:daily.reduce((sum,x)=>sum+x.used,0),cost:bills.reduce((sum,x)=>sum+x.cost,0),bills:bills.length};
}
export async function receipt(a,b,max,label){
  const [host,viewer]=await Promise.all([usage(a),usage(b)]);
  console.log('✓',label,JSON.stringify({host,viewer}));
  assert.deepEqual(viewer,{used:0,cost:0,bills:0});
  assert.equal(host.cost,host.used);
  assert.ok(host.bills<=max);
  if(max===0)assert.equal(host.used,0);
  return host;
}
