// One ICE configuration per foreground call. Never store, log, or put it
// in the application event bus. Only the current peer group may reuse it.
const error=()=>Object.assign(new Error('中繼無法使用，請稍後再試。'),{code:'LINK_ROUTE'});

export async function reserve(L,kind,room,session,only,signal) {
  const at=Date.now();
  const grant=await L.voiceRoute({kind,room,session},signal);
  if(signal.aborted)throw error();
  if(!grant) {
    if(only)throw error();
    // Backward compatibility with explicit ICE settings on older hosts.
    const servers=window.top.YOWEN_AUTH_CONFIG?.friendIceServers;
    return {settings:{iceServers:Array.isArray(servers)?servers:[]},until:at+60000};
  }
  const {expires,username,credential,urls}=grant;
  if(!Number.isSafeInteger(expires)||expires*1000-Date.now()<30000||expires*1000-at>330000||
      typeof username!=='string'||!username.startsWith(expires+':')||
      !/^\d+:[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(username)||
      typeof credential!=='string'||!/^[a-zA-Z0-9+/]{27}=$/.test(credential)||
      !Array.isArray(urls)||!urls.length||urls.length>4||
      !urls.every(u=>typeof u==='string'&&/^turns?:[a-z0-9.-]{1,253}:\d{1,5}\?transport=(tcp|udp)$/.test(u)))
    throw error();
  return {settings:{iceServers:[{urls,username,credential}],iceTransportPolicy:only?'relay':'all'},
    until:Math.min(expires*1000,at+300000)-20000};
}

export function peer(route,only) {
  if(!route || route.until<=Date.now() || (only && route.settings.iceTransportPolicy!=='relay'))throw error();
  const pc=new RTCPeerConnection(route.settings);
  if(only && pc.getConfiguration?.()?.iceTransportPolicy!=='relay') {
    pc.close();
    throw error();
  }
  return pc;
}

export function localDescription(pc,only) {
  const {type,sdp}=pc.localDescription;
  const candidates=sdp.match(/^a=candidate:[^\r\n]+/gm);
  if(!candidates)throw Object.assign(new Error('找不到可用的通話路徑，請確認網路或 TURN 中繼設定'),{code:'NO_PATH'});
  // Also guard the signalling boundary for clients with incomplete ICE
  // policy support. Never signal a non-relay candidate or related address.
  if(only && candidates.some(s=>!/\styp relay(?:\s|$)/.test(s)||/\sraddr (?!0\.0\.0\.0 |:: )/.test(s))) throw error();
  return {type,sdp};
}

// Report only what the selected pair establishes, never a server address.
// A path may still be unknown if the browser omits its candidate records.
export async function selectedPath(pc) {
  try {
    const stats=await pc.getStats(),rows=[...stats.values()];
    const id=rows.find(r=>r.type==='transport'&&r.selectedCandidatePairId)?.selectedCandidatePairId;
    const pair=id?stats.get(id):rows.find(r=>r.type==='candidate-pair'&&r.nominated&&r.state==='succeeded');
    if(!pair)return '';
    const local=stats.get(pair.localCandidateId)?.candidateType;
    const remote=stats.get(pair.remoteCandidateId)?.candidateType;
    if(local==='relay'||remote==='relay')return 'relay';
    if(local&&remote)return 'direct';
  } catch { /* closed or stats unavailable */ }
  return '';
}
