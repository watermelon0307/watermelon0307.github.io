import {identity} from './cast.mjs';
import {t} from './strings.mjs';

const synth=globalThis.speechSynthesis;
export function voices() {
  try {
    if(!globalThis.SpeechSynthesisUtterance)return [];
    return synth.getVoices().filter(v=>v.localService===true);
  } catch {return [];}
}

export function media(W,active,report) {
  let model=null,key='',url='',seq=0,utterance=null,rendered=false;
  function stop() {
    try {
      if (utterance) {utterance=null;synth.cancel();}
      model?.quiet?.();
    } catch {}
  }
  function clear() {
    seq++;stop();key='';rendered=false;
    try {model?.destroy();} catch {}
    model=null;
    if (url)URL.revokeObjectURL(url);
    url='';
    document.getElementById('person')?.replaceChildren();
  }
  async function show(surface,role,cue,assignment) {
    stop();
    if(!role) {clear();return;}
    const next=JSON.stringify([role.id,assignment]);
    if(key===next&&rendered) {
      model?.emotion(cue.feeling,{hold:0});
      return;
    }
    clear();key=next;
    const rev=seq,live=()=>rev===seq&&active()&&surface.isConnected;
    function icon(src='') {
      const el=document.createElement(src?'img':'span');
      if (src) {
        el.alt=role.name;el.className='face';
        el.onerror=()=>{if(live())icon();};
        el.src=src[0]==='a'?'../'+src:src;
      } else {
        el.className='monogram';
        el.textContent=Array.from(role.name.trim()).slice(0,1).join('');
      }
      surface.replaceChildren(el);
    }
    icon();
    if (!assignment) {rendered=true;return;}
    let fallback='';
    try {
      const who=await identity(W,assignment);
      if (!live())return;
      fallback=who.icon;
      if(!assignment.look){icon(fallback);rendered=true;return;}
      surface.textContent=t('載入造型中…');
      const entry=await YWAvatars.look(assignment.cid,assignment.look);
      if (!live())return;
      if (entry.portrait) {
        const img=new Image();
        img.alt=role.name;img.src=url=URL.createObjectURL(entry.portrait);
        await img.decode();
        if(!live())return;
        surface.replaceChildren(img);
        rendered=true;
        return;
      }
      const frame=document.createElement('iframe');
      frame.title=role.name; frame.tabIndex=-1;
      frame.onload=async()=>{
        if (!live())return;
        try {
          model=frame.contentWindow.YWAvatarStage;
          // Both the saved outfit and the call background stay untouched.
          const ok=await model.open(entry.cfg.model,{...entry.cfg,bg:'none',follow:false},{charId:assignment.cid,initialEmotion:cue.feeling});
          if(!live())return;
          if (!ok)throw Error('load');
          // Reopening an older cached viewer is safe during a rolling upgrade.
          if (model.state?.emotion!==cue.feeling) model.emotion(cue.feeling,{hold:0});
          rendered=true;
        } catch {
          if(live()) {clear();icon(fallback);report('lookMissing');}
        }
      };
      frame.src='avatar-stage.html?mode=stage';
      surface.replaceChildren(frame);
    } catch {
      if(live()){clear();icon(fallback);report(fallback||assignment.look?'lookMissing':'role_permission');}
    }
  }
  async function speak(text,uri,p) {
    stop();
    const rev=seq;
    if(p&&!(await identity(W,p)).voice)throw Error('role_permission');
    if(!active()||rev!==seq)return;
    const voice=voices().find(v=>v.voiceURI===uri);
    if(!voice||synth.speaking||synth.pending)throw Error('no_voice');
    const u=new SpeechSynthesisUtterance(text);
    u.lang=voice.lang;u.voice=voice;
    u.onstart=()=>{if(u===utterance&&active())model?.talk(text);};
    u.onend=()=>{if(u===utterance){utterance=null;model?.quiet?.();}};
    u.onerror=()=>{if(u===utterance){utterance=null;model?.quiet?.();report('no_voice');}};
    utterance=u;
    try { synth.speak(u); } catch {utterance=null;throw Error('no_voice');}
  }
  return {show,speak,stop,clear};
}
