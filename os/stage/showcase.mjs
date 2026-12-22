// Shared only by the two collaborative surfaces. A preview is built on
// request for one line, even when reviewing a full 40-scene manuscript.
import {h,set} from '../shared/markup.mjs';
import {t} from './strings.mjs';
import {backdrop} from './backdrop.mjs';
import {draw} from './figures.mjs';
import {sound} from './ambience.mjs';
import {skin,weather,listen,muted} from './cues.mjs';

export function image(f){
  const v=f.direction;
  const actor=globalThis.YWStage.figures.includes(v.figure)?draw(v.figure,f.feeling,f.speaker):
    h`<b class="cue-initial">${Array.from(f.speaker||'')[0]}</b>`;
  return h`<div class="cue-stage" aria-hidden="true">
    <div class="image ${skin(v)}">
      <div class="landscape">${backdrop(f.set,'share')}</div>
      ${f.speaker&&h`<div class="cue-actor">${actor}</div>`}${weather(v)}
    </div>
  </div>`;
}
export const proof=i=>h`<div class="cue-proof">
  <button type="button" data-act="proof" aria-expanded="false" data-id="${i}">${t('試看這一幕')}</button>
  <div class="cue-sample" hidden></div>
</div>`;
function card(scene,roles,cue,index){
  const l=scene.lines[index],speaker=roles.find(r=>r.id===l.role)?.name;
  const step=(i,label)=>h`<button type="button" data-act="proofLine" data-id="${i}">${t(label)}</button>`;
  return h`<div class="cue-card ${skin(cue)}">
    <div class="cue-shot">${image({set:scene.set,feeling:l.feeling,speaker,direction:{...cue,figure:cue.figures[l.role]}})}</div>
    <div class="cue-speech" aria-live="polite"><strong>${speaker||t('旁白')}</strong><div dir="auto">${l.text}</div></div>
  </div><div class="row">
    ${index>0&&step(index-1,'上一句')}<small>${index+1} / ${scene.lines.length}</small>
    ${index+1<scene.lines.length&&step(index+1,'下一句')}
    <span data-loop>${listen(cue.sound,false,'sample')}</span>
  </div>`;
}
export function rehearsal(active,warn){
  let box,entry;
  const player=sound(()=>active()&&box?.isConnected);
  function stop(){
    player.stop();
    if(box?.isConnected){
      box.hidden=true;box.replaceChildren();
      const control=box.previousElementSibling;
      if(control){control.textContent=t('試看這一幕');control.setAttribute('aria-expanded','false');}
    }
    box=entry=null;
  }
  function line(k){
    const {scene,roles,cue}=entry;
    if(!Number.isInteger(k)||!scene.lines[k])return;
    player.stop();
    set(box,card(scene,roles,cue,k));
    box.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  async function click(button,doc){
    const {act,id}=button.dataset;
    if(act==='proof'){
      const sample=button.nextElementSibling;
      const opened=sample===box;
      stop();
      const scene=doc?.scenes?.[Number(id)],cue=doc?.cues?.[scene?.id];
      if(opened||!scene||!cue)return;
      entry={scene,roles:doc.roles,cue};
      box=sample;box.hidden=false;
      button.textContent=t('收起試看');button.setAttribute('aria-expanded','true');
      line(0);
    }else if(act==='proofLine'&&box?.contains(button)){
      line(Number(id));
      const next=box.querySelector('button[data-act="proofLine"]')||box.previousElementSibling;
      next.focus({preventScroll:true});
    }else if(act==='ambience'&&id==='sample'&&box?.contains(button)){
      const kind=entry.cue.sound;
      try{await player.toggle(kind);}
      catch{if(active())warn(muted());}
      if(!active()||!box?.contains(button))return;
      const holder=button.closest('[data-loop]');
      set(holder,listen(kind,player.playing,'sample'));
      holder.querySelector('button')?.focus({preventScroll:true});
    }
  }
  return {stop,click};
}
