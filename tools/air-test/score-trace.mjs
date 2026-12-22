// Observe the real Web Audio output. Nothing is replaced or synthesized by the test.
async function watch(u){
  await u.q('#air').evaluate(async()=>{
    const {ScorePlayer}=await import('./air/music.mjs');
    const events=window.audioTrace=[],players=new Set();
    const sync=ScorePlayer.prototype.sync;
    ScorePlayer.prototype.sync=function(cue,time){
      const before=this.out;
      sync.call(this,cue,time);
      players.add(this);
      if(!this.out||before===this.out)return;
      const output=this.out;
      const analyser=this.context.createAnalyser();
      output.connect(analyser);
      const signal=new Float32Array(analyser.fftSize);
      const row={track:cue.track,span:cue.lengthMs,offset:time-Date.parse(cue.cue),
        gain:output.gain.value,at:performance.now(),peak:0};
      events.push(row);
      const measure=()=>{
        if(this.out!==output){
          row.ended=performance.now();
          analyser.disconnect();return;
        }
        analyser.getFloatTimeDomainData(signal);
        row.peak=Math.max(row.peak,...signal);
        row.liveOutputs=[...players].filter(p=>p.out).length;
        setTimeout(measure,35);
      };
      measure();
    };
  });
}
const trace=u=>u.q('#air').evaluate(()=>window.audioTrace);
export {watch,trace};
