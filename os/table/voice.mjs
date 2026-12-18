import {uuid, fault} from './session.mjs';

// Signalling lives in a short server lease. Do not touch the microphone at
// import, on join to a campaign, on wakeups, or to recover from a lost lease.
function gather(pc) {
  if (pc.iceGatheringState==='complete') return;
  return new Promise(resolve=>{
    const done=()=>{
      clearTimeout(timer);
      pc.removeEventListener('icegatheringstatechange',change);
      resolve();
    };
    const timer=setTimeout(done,4500);
    const change=()=>{ if (pc.iceGatheringState==='complete' || pc.signalingState==='closed') done(); };
    pc.addEventListener('icegatheringstatechange',change);
    change();
  });
}
const stop=stream=>stream?.getTracks().forEach(t=>t.stop());
export class VoiceRoom {
  constructor(session,audio,update) {
    this.session=session;
    this.audio=audio;
    this.update=update;
    this.peers=new Map();
    this.muted=false;
  }
  valid(call) {
    return !!call && call===this.call && this.session.enabled && this.session.alive &&
      this.session.game?.game===call.game && this.session.game.phase!=='finished';
  }
  async enter() {
    const {session}=this;
    session.check();
    if (this.call) return;
    if (!navigator.mediaDevices?.getUserMedia || !globalThis.RTCPeerConnection || !globalThis.isSecureContext)
      throw fault('VOICE_UNAVAILABLE');
    const call={game:session.game.game,id:uuid(),after:0,pending:true};
    this.call=call;
    this.muted=false;
    this.update();
    try {
      // A permission prompt can remain open indefinitely. Closing the
      // panel must release the UI immediately and stop any late grant.
      const canceled=new Promise(resolve=>{call.cancel=()=>resolve(null);});
      const media=navigator.mediaDevices.getUserMedia({audio:true,video:false}).then(stream=>{
        if (!this.valid(call)) { stop(stream); return null; }
        return stream;
      });
      const mic=await Promise.race([media,canceled]);
      if (!mic || !this.valid(call)) { stop(mic); return; }
      if (!mic.getAudioTracks().length) { stop(mic); throw fault('MIC'); }
      this.stream=mic;
      for (const track of mic.getTracks()) track.onended=()=>{ if (this.valid(call)) this.leave(fault('MIC')); };
      const hello=await Promise.race([canceled,this.signal(call,'enter').then(result=>{
        if (!this.valid(call)) { this.disconnect(call); return null; }
        return result;
      })]);
      if (!hello || !this.valid(call)) return;
      call.cancel=null;
      call.pending=false;
      this.accept(call,hello);
    } catch (error) {
      if (!this.valid(call)) return;
      this.leave();
      throw error.code && typeof error.code==='string'?error:fault('MIC');
    }
  }
  signal(call,p_action,args={}) {
    return this.session.call('voice',{p_game:call.game,p_session:call.id,p_action,p_after:call.after,...args});
  }
  disconnect(call) {
    // Minimise retained signalling, but never run under the next account.
    if (this.session.alive && this.session.L.session()?.id===this.session.user)
      this.session.L.rpc('table_voice',{p_game:call.game,p_session:call.id,p_action:'leave'}).catch(()=>{});
  }
  leave(error) {
    const call=this.call;
    if (!call) return;
    this.call=null;
    call.cancel?.();
    clearTimeout(call.deadline);
    clearTimeout(call.timer);
    if (this.stream) {
      stop(this.stream);
      this.stream=null;
      this.disconnect(call);
    }
    for (const p of this.peers.values()) this.drop(p);
    this.muted=false;
    this.update(error);
  }
  mute() {
    if (!this.stream) return;
    this.muted=!this.muted;
    for (const t of this.stream.getAudioTracks()) t.enabled=!this.muted;
    this.update();
  }
  resumeAudio() {
    for (const p of this.peers.values()) if (p.blocked) this.play(p);
  }
  async play(p) {
    try { await p.audio.play(); p.blocked=false; }
    catch { p.blocked=true; }
    if (this.peers.get(p.id)===p) this.update();
  }
  wake(delay=180) {
    const call=this.call;
    if (!this.valid(call) || call.pending) return;
    if (call.syncing) { call.again=true; return; }
    if (call.timer && call.due<=Date.now()+delay) return;
    clearTimeout(call.timer);
    call.due=Date.now()+delay;
    call.timer=setTimeout(async()=>{
      if (!this.valid(call)) return;
      call.timer=null;
      call.syncing=true;
      try {
        const hello=await this.signal(call,'sync');
        if (!this.valid(call)) return;
        call.syncing=false;
        this.accept(call,hello);
      } catch (error) { if (this.valid(call)) this.leave(error); }
    },delay);
  }
  accept(call,result) {
    if (result.id!==call.id || !result.lease) throw fault('LINK_TABLE_VOICE');
    clearTimeout(call.deadline);
    call.deadline=setTimeout(()=>{ if (this.valid(call)) this.leave(fault('LINK_TABLE_VOICE')); },
      Math.min(result.lease,30)*1000);
    const peerIds=new Set(result.peers.map(p=>p.id));
    for (const peer of this.peers.values()) if (!peerIds.has(peer.id)) this.drop(peer);
    for (const other of result.peers) if (!this.peers.has(other.id)) this.add(call,other);
    for (const item of result.pending) {
      const peer=this.peers.get(item.from);
      if (item.id<=call.after) continue;
      call.after=item.id;
      if (peer) {
        peer.queue=peer.queue.then(()=>this.receive(call,peer,item.body)).catch(error=>this.fail(peer,error));
      }
    }
    this.wake(call.again?320:7100);
    call.again=false;
    this.update();
  }
  fail(peer,error) {
    if (this.peers.get(peer.id)!==peer) return;
    clearTimeout(peer.timer);
    peer.failed=true;
    peer.noPath=error?.code==='NO_PATH';
    peer.pc.close();
    peer.audio.srcObject=null;
    this.update();
  }
  drop(peer) {
    clearTimeout(peer.timer);
    this.peers.delete(peer.id);
    peer.pc.ontrack=peer.pc.onconnectionstatechange=peer.pc.oniceconnectionstatechange=null;
    peer.pc.close();
    peer.audio.srcObject=null;
    peer.audio.remove();
  }
  active(call,p) {
    return this.valid(call) && this.peers.get(p.id)===p && !p.failed;
  }
  add(call,other) {
    const pc=new RTCPeerConnection({iceServers:window.top.YOWEN_AUTH_CONFIG?.friendIceServers||[]});
    const audio=document.createElement('audio');
    audio.autoplay=true;
    audio.setAttribute('playsinline','');
    this.audio.append(audio);
    const p={id:other.id,name:other.name,pc,audio,offer:call.id<other.id,queue:Promise.resolve()};
    this.peers.set(other.id,p);
    p.timer=setTimeout(()=>{
      if (this.active(call,p) && pc.connectionState!=='connected' &&
        !['completed','connected'].includes(pc.iceConnectionState)) this.fail(p,fault('NO_PATH'));
    },22000);
    pc.ontrack=event=>{
      if (event.track.kind!=='audio' || !this.active(call,p)) return;
      audio.srcObject=event.streams[0] || new MediaStream([event.track]);
      this.play(p);
    };
    pc.onconnectionstatechange=pc.oniceconnectionstatechange=()=>{
      if (!this.active(call,p)) return;
      if (pc.connectionState==='failed' || pc.iceConnectionState==='failed') this.fail(p);
      else this.update();
    };
    pc.addTrack(this.stream.getAudioTracks()[0],this.stream);
    if (p.offer) p.queue=this.send(call,p,true).catch(error=>this.fail(p,error));
  }
  async send(call,p,offer) {
    const pc=p.pc;
    const local=offer?await pc.createOffer():await pc.createAnswer();
    if (!this.active(call,p)) return;
    await pc.setLocalDescription(local);
    await gather(pc);
    if (!this.active(call,p)) return;
    const {type,sdp}=pc.localDescription;
    if (!/^a=candidate:/m.test(sdp)) throw fault('NO_PATH');
    await this.signal(call,'signal',{p_to:p.id,p_body:{type,sdp}});
  }
  async receive(call,p,body) {
    // Only one audio transceiver, no data channels, remote video or renegotiation.
    if (!this.active(call,p) || p.pc.remoteDescription || body.type!==(p.offer?'answer':'offer')) return;
    if (body.sdp.match(/^m=/gm)?.length!==1 || !/^m=audio /m.test(body.sdp)) throw fault('LINK_TABLE_PEER');
    await p.pc.setRemoteDescription(body);
    if (!p.offer && this.active(call,p)) await this.send(call,p,false);
  }
}
