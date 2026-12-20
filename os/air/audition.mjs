// Private listening only. This controller has no session, storage or network.
// The live player owns the user's opt-in and level. We pause its local notes,
// never its clock, and give it back to the caller to re-sync after a sample.
import {ScorePlayer,trackNames} from './music.mjs';

export class Audition{
  constructor(live,{paint,restore,failed}){
    this.live=live;
    this.paint=paint;
    this.restore=restore;
    this.failed=failed;
    this.player=new ScorePlayer(()=>this.end());
    this.current=null;
  }
  end(restore=true){
    const cut=this.current;
    if(!cut)return;
    this.current=null;
    clearTimeout(cut.timer);
    this.player.release();
    this.paint();
    if(restore&&cut.held&&this.live.on)this.restore();
  }
  async toggle(track,valid){
    if(!Object.hasOwn(trackNames,track)||!valid())return;
    const previous=this.current;
    if(previous?.track===track){this.end();return;}
    // Switch tracks without briefly resuming the live mix in between.
    if(previous){
      clearTimeout(previous.timer);
      if(previous.playing)this.player.stop();
      else this.player.release();
    }
    const cut=this.current={track,playing:false,held:!!previous?.held};
    const fail=()=>{
      if(this.current!==cut)return;
      const report=valid();
      this.end();
      if(report)this.failed();
    };
    this.paint();
    // A browser can leave resume() pending instead of rejecting it.
    cut.timer=setTimeout(fail,4000);
    try{
      const ready=await this.player.enable();
      if(this.current!==cut)return;
      if(!valid()){this.end();return;}
      if(!ready){fail();return;}
      clearTimeout(cut.timer);
      this.player.volume(this.live.level*100);
      this.live.stop();
      cut.held=cut.playing=true;
      this.player.sync({seq:track,track,cue:new Date(0).toISOString(),lengthMs:14000},6000);
      this.paint();
      // Also stop on wall time if the audio clock stalls or gets interrupted.
      cut.timer=setTimeout(()=>{if(this.current===cut)this.end();},8200);
    }catch{fail();}
  }
}
