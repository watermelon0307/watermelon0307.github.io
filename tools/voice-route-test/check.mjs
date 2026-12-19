import assert from 'node:assert/strict';

export const relayed=process.env.TEST_ROUTE==='1';
export async function chooseRelay(frame) {
  if (relayed) await frame.locator('[data-voice-relay]').check();
}

// Verify the negotiated local candidate, not just the input to the browser.
export async function assertRelay(node,key) {
  if(!relayed)return;
  const result=await node.evaluate(async(el,key)=>{
    const pc=window[key].find(p=>p.connectionState==='connected');
    if(!pc)return {};
    const stats=await pc.getStats(),rows=[...stats.values()];
    const pair=stats.get(rows.find(x=>x.type==='transport'&&x.selectedCandidatePairId)?.selectedCandidatePairId);
    const cfg=pc.getConfiguration();
    return {
      policy:cfg.iceTransportPolicy,
      local:stats.get(pair?.localCandidateId)?.candidateType,
      remote:stats.get(pair?.remoteCandidateId)?.candidateType,
      issued:/^\d{10}:[\da-f-]{36}$/.test(cfg.iceServers[0]?.username||''),
      candidates:!pc.localDescription.sdp.match(/^a=candidate:.* typ (?!relay)/m)
    };
  },key);
  assert.deepEqual(result,{policy:'relay',local:'relay',remote:'relay',issued:true,candidates:true});
  console.log('Confirmed relay-only candidate pair and ephemeral TURN credential for',key);
}
