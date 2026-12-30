import {withDuration} from './webm.mjs';
import {reserveRecording} from '../../core/speech.mjs';

export const canRecord = () => typeof MediaRecorder==='function' && !!globalThis.navigator?.mediaDevices?.getUserMedia;

export function audioSuffix(type){
  return ({'audio/ogg':'ogg','audio/mp4':'m4a','video/mp4':'mp4','audio/aac':'aac',
    'audio/wav':'wav','audio/x-wav':'wav','audio/mpeg':'mp3','audio/flac':'flac',
    'audio/opus':'opus'})[String(type).toLowerCase().split(';')[0]] || 'webm';
}
const stopTracks=stream=>stream?.getTracks().forEach(track=>track.stop());

// 停止可以發生在瀏覽器的權限視窗還開著時。就算權限稍後才獲准，也要立即關掉這次的串流。
export function startRecording({setState,limit,now=()=>performance.now()}){
  if(!canRecord())throw new Error('這個瀏覽器無法錄音，可以匯入音檔或字幕。');
  const release=reserveRecording();
  let resolve,reject,stream,recorder,settled=false,phase='waiting',last=0,total=0,bytes=0,limitHit=false,timer;
  const chunks=[];
  const done=new Promise((ok,no)=>{resolve=ok;reject=no;});
  const elapsed=()=>Math.max(0,(total+(phase==='recording'?now()-last:0))/1000);
  const publish=()=>setState({phase,time:elapsed(),bytes,canPause:!!recorder?.pause&&!!recorder?.resume});
  function transition(next){
    if(phase==='recording')total+=now()-last;
    if(next==='recording')last=now();
    phase=next;
    publish();
  }
  function finish(error,discard=false){
    if(settled)return;
    settled=true;
    clearTimeout(timer);
    if(recorder){
      recorder.onstop=recorder.ondataavailable=recorder.onerror=null;
      if(recorder.state!=='inactive')try{recorder.stop();}catch{ /* 已停止 */ }
    }
    stopTracks(stream);
    release();
    if(error)reject(error);
    else if(discard)resolve(null);
    else if(!bytes)reject(Error('錄音是空的，請再試一次。'));
    else{
      const type=recorder.mimeType||chunks[0]?.type||'audio/webm';
      const file=new File(chunks,'錄音.'+audioSuffix(type),{type});
      const seconds=elapsed();
      resolve(withDuration(file,seconds).then(file=>({file,seconds,limitHit})));
    }
    chunks.length=0;
  }
  function stop(){
    if(settled||phase==='stopping')return;
    if(phase==='waiting')return finish(null,true);
    transition('stopping');
    // Safari 的最後一段資料在 stop 事件以前送達，不要在按下完成時就忽略它。
    timer=setTimeout(()=>finish(Error('裝置沒有完成錄音，請稍後重試。')),10000);
    try{
      if(recorder.state!=='inactive')recorder.stop();
      stopTracks(stream);
    }catch(e){finish(e);}
  }
  function pause(){
    if(settled||!recorder?.pause||!recorder?.resume)return;
    try{
      if(phase==='recording'){
        recorder.pause();
        for(const track of stream.getAudioTracks())track.enabled=false;
        transition('paused');
      }else if(phase==='paused'){
        for(const track of stream.getAudioTracks())track.enabled=true;
        recorder.resume();
        transition('recording');
      }
    }catch(e){finish(e);}
  }
  async function begin(){
    try{
      stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
      if(settled){stopTracks(stream);return;}
      if(!stream.getAudioTracks().length)throw Error('找不到麥克風。');
      for(const track of stream.getAudioTracks())track.addEventListener('ended',stop,{once:true});
      recorder=new MediaRecorder(stream);
      recorder.ondataavailable=({data})=>{
        if(settled||!data?.size)return;
        chunks.push(data);bytes+=data.size;
        if(bytes>=limit&&phase!=='stopping'){limitHit=true;stop();}
      };
      recorder.onerror=()=>finish(Error('錄音中斷，請檢查麥克風。'));
      recorder.onstop=()=>finish();
      recorder.start(1000);
      transition('recording');
    }catch(e){
      const msg=({NotAllowedError:'請允許使用麥克風，或改用匯入音檔。',NotFoundError:'找不到麥克風。',
        NotReadableError:'麥克風正在使用中。',NotSupportedError:'這個瀏覽器無法錄音，可以匯入音檔或字幕。'})[e.name];
      finish(msg?Error(msg):e);
    }
  }
  publish();
  begin();
  return {done,pause,stop,elapsed,discard:()=>finish(null,true)};
}
