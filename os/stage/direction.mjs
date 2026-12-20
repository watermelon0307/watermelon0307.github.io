import {h,set} from '../shared/markup.mjs';
import {t} from './strings.mjs';
import * as u from './story.mjs';
import * as images from './picture.mjs';
import {sound} from './ambience.mjs';

const D=globalThis.YWStage;
const need=(ok,why='bad_scene')=>{if(!ok)throw Error(why);};
export function director({s,live,panel,modal,close,paint,dirty,notify,step,person}){
  const $=q=>document.querySelector(q);
  const preview=()=>s.mode==='edit'&&s.tab==='novel';
  const visible=()=>live()&&(preview()||s.mode==='show');
  const album=images.gallery(visible);
  const track=sound(visible);
  const selected=()=>preview()?s.scene:s.row.position.scene;
  const look=()=>u.config(s.row,selected());
  let prev='',access=0;
  function clear(){
    ++access;
    album.clear();track.stop();prev='';
  }
  function photo(){
    if(visible())album.show($('.story-photo'),look().art);
  }
  function audio(){
    const el=$('#ambience');
    if(visible()&&el)set(el,u.audio(look(),track.playing));
  }
  function rendered(){
    if(!visible()){clear();return;}
    const l=look(),id=JSON.stringify([s.mode,l.id,l.sound]);
    if(id!==prev)track.stop();
    prev=id;
    if(preview()){
      const sc=s.row.script.scenes[s.scene];
      const line=sc.lines[s.testLine]||sc.lines[0];
      person(line,s.row.script.roles.find(r=>r.id===line.role));
      u.focusMap($('.route-map'));
    }
    photo();audio();
  }
  function invalidate(){
    ++access;
    album.clear();
    if(['album','preview','fetching'].includes(modal()?.kind)){
      close();
      notify(t('照片已變更，請重新開啟相簿。'),true);
    }
    photo();
  }
  async function picker(stack){
    need(preview());
    const generation=++access;
    const wait={kind:'fetching'};
    close();
    panel('從相簿挑背景',h`<p>${t('讀取中…')}</p>`,wait);
    const valid=()=>visible()&&preview()&&modal()===wait&&generation===access;
    try{
      const list=await images.pictures(stack.at(-1),valid);
      if(!valid()){images.release(list);return;}
      panel('從相簿挑背景',u.pictures(list.items,stack.length-1,list.next),{kind:'album',stack,...list});
    }catch{
      if(!valid())return;
      close();throw Error('bad_art');
    }
  }
  async function select(index) {
    const m=modal();
    need(preview()&&m?.kind==='album'&&m.items[index],'bad_art');
    const generation=access;
    const valid=()=>visible()&&preview()&&m===modal()&&generation===access;
    const {frame,ref}=await images.still(m.items[index],valid).catch(e=>{if(valid())throw e;return {};});
    if(!valid())return;
    const url=URL.createObjectURL(frame);
    images.release(m);
    panel('確認背景',u.confirmArt(url),{kind:'preview',url,ref,scene:s.scene});
  }
  async function use(){
    const m=modal(),generation=access;
    need(preview()&&m?.kind==='preview'&&m.scene===s.scene,'bad_art');
    const valid=()=>visible()&&preview()&&modal()===m&&generation===access;
    await images.still(m.ref,valid).catch(e=>{if(valid())throw e;});
    if(!valid())return;
    close();change({art:m.ref});
  }
  function change(patch){
    need(preview());
    u.change(s.row,s.scene,patch);dirty();paint();
  }
  function bookmarks(){
    const {row}=s;
    need(!s.dirty&&row.rev&&!row.detached,'book_changed');
    panel('書籤',u.slots(row,s.mode==='show'&&!row.position.finished),{kind:'marks'});
  }
  async function mark(action,slot){
    const {row}=s,existing=row.slots?.find(x=>x.slot===slot);
    need(modal()?.kind==='marks'&&Number.isInteger(slot)&&slot>=0&&slot<D.slotCount,'bad_slot');
    const data={slot,confirm:true};
    if(action==='mark') {
      need(s.mode==='show'&&!row.position.finished,'bad_slot');
      const scene=row.script.scenes[row.position.scene];
      const label=prompt(t('書籤名稱（最多 32 字）'),(existing?.name||scene.title).slice(0,32));
      if(label===null)return;
      need(label.length<=32,'bad_slot');
      if(existing&&!confirm(t('要取代這個書籤嗎？')))return;
      data.name=label.trim();
    }else{
      need(existing,'bad_slot');
      if(!confirm(t(action==='erase'?'要刪除這個書籤嗎？':'要用這個書籤取代目前的演出位置嗎？')))return;
    }
    if(modal()?.kind!=='marks'||!live())return;
    close();
    await step(action,undefined,data);
    if(!live()||s.row!==row)return;
    if(action==='erase')bookmarks();
    if(action==='mark')notify(t('已記下這一刻。'));
  }
  function handle(op,key){
    const m=modal();
    switch(op){
      case 'art':return picker(['']);
      case 'beforeArt':need(m?.kind==='album'&&m.stack.length>1);return picker(m.stack.slice(0,-1));
      case 'moreArt':need(m?.kind==='album'&&m.next);return picker([...m.stack,m.next]);
      case 'pick':return select(Number(key));
      case 'useArt':return use();
      case 'unpin':return change({art:null});
      case 'matchFigures':{
        need(preview());
        if(!confirm(t('這會取代其他幕的插畫設定。繼續？')))return;
        const figures=look().figures;
        const {row}=s;
        row.visual=D.directions(row.script,row.script.scenes.map((_,i)=>({...u.config(row,i),figures})));
        dirty();paint();return;
      }
      case 'clearStyle':
        if(confirm(t('還原這幕的視覺設定並解除照片連結？相簿原圖會保留。')))change(D.visual(look().id));
        return;
      case 'inspect':
        need(preview()&&s.row.script.scenes[Number(key)]);
        s.scene=Number(key);s.testLine=0;paint({focus:'[data-key=scene]'});return;
      case 'sound':return track.toggle(look().sound).then(audio);
      case 'marks':return bookmarks();
      case 'mark':case 'erase':case 'recall':return mark(op,Number(key));
    }
  }
  function field(key,i,value){
    need(preview());
    if(key==='proof'){
      need(s.row.script.scenes[s.scene].lines[Number(value)]);
      s.testLine=Number(value);paint();return;
    }
    if(key==='figure'){
      const role=s.row.script.roles[i]?.id;
      need(role&&(!value||D.figures.includes(value)));
      const figures=look().figures.filter(x=>x.role!==role);
      if(value)figures.push({role,figure:value});
      change({figures});return;
    }
    need(Object.hasOwn(D.visualKeys,i)&&D.visualKeys[i].includes(value));
    change({[i]:value});
  }
  function listen(){
    window.addEventListener('storage',e=>{if(e.key===null||e.key==='warmth.album.changed'||e.key==='warmth.album.lockChanged')invalidate();});
    globalThis.WarmthAlbum?.on(k=>{if(['photos','lock'].includes(k))invalidate();});
  }
  return {handle,field,clear,rendered,preview,listen};
}
