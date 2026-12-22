import {h,set} from '../shared/markup.mjs';
import {fault} from '../shared/link-room.mjs';
import {t} from './strings.mjs';
import {library} from './reel-store.mjs';
import * as m from './reel-model.mjs';
import {button,message as localMessage,focusSound} from './reel-views.mjs';
import {projection,remaining,now,allowed,identical,eligible,multitrack} from './joint-model.mjs';
import {selection,slotKind,indexOf,revise,current} from './joint-live.mjs';
import * as v from './joint-views.mjs';

const changed=()=>fault('LINK_STUDIO_CHANGED');
const actionLabel=op=>Object.hasOwn(v.labels,op);
const localOp=op=>op==='save'||op==='keep';
const bound=(n,max)=>Math.max(0,Math.min(n,max));
export function failure(e,fallback){
  if(e?.code==='LINK_STUDIO_CONFLICT')return t('此區段已變更。你的輸入仍在，請比對後再同步。');
  if(/^CUT_/.test(e?.message))return localMessage(e);
  if(['LINK_STUDIO_CUT','LINK_FESTIVAL_SCRIPT'].includes(e?.code))return t('請核對字幕、片名、素材大小與時間。');
  if(['LINK_STUDIO_OPTIN','LINK_STUDIO_REVIEW','LINK_STUDIO_CHANGED'].includes(e?.code))
    return t('剪接狀態已變動，請重新核對。');
  return fallback(e);
}

export function createJoint(root,options){
  const ctrl=new AbortController(),{signal}=ctrl,hooks={signal};
  const live=()=>!signal.aborted&&options.active();
  const store=library({owner:options.owner,live,writable:()=>window.top.ywLock?.writable?.()!==false});
  const body=root.querySelector('[data-body]'),head=root.querySelector('[data-head]');
  let record=null,d=null,screen='lobby',dirty=false,draft=null,proof=null,confirm=null,choices=[],notice='';
  let work=null,misses=0;
  let revision=0,timer=null,applied=false,player;
  const guard=()=>{
    if(!live())throw fault('RETIRED');
    if(!d||!record||remaining(d)<=0)throw changed();
    options.check(record);
    return d;
  };
  const verify=(r)=>{
    guard();
    if(!r||r.tick!==d.tick||r.token!==d.token||r.id!==d.id)throw changed();
  };
  function stop(){
    clearTimeout(timer);ctrl.abort();revision++;player?.stop();player=null;
    record=d=draft=proof=confirm=work=null;choices=[];
    root.replaceChildren();
  }
  function watchDeadline(){
    clearTimeout(timer);
    if(!d?.token||!live())return;
    const ms=remaining(d);
    if(ms<=0){options.expire();return;}
    timer=setTimeout(watchDeadline,Math.ceil(ms));
  }
  const status=msg=>{
    const p=root.querySelector('[data-feedback]');
    if(p){p.textContent=msg||'';p.hidden=!msg;}
  };
  function repaint(next,focus=false){
    guard();
    // Keep the editing controls near the user's hand on a phone. A new
    // review or confirmation must always start at the top of the sheet.
    const sheet=root.closest('dialog');
    const offset=next===screen&&['edit','studio'].includes(next)&&sheet?sheet.scrollTop:0;
    player?.stop();player=null;
    screen=next;dirty=false;
    status(notice);notice='';
    if(next!=='sources')choices=[];
    if(next!=='confirm')confirm=null;
    if(!['confirm','review','proof','compare-live'].includes(next))proof=null;
    if(next==='lobby')work=null;
    let view;
    if(next==='lobby')view=v.lobby(d,draft);
    if(next==='sources')view=v.sources(choices,d);
    if(next==='plan')view=h`${v.audition()}${v.list(d.plan)}${button('return','返回')}`;
    if(next==='edit')view=v.editor(d,draft);
    if(next==='review'||next==='proof'){
      proof=d;
      view=v.proof(d,next==='proof'?draft:null);
    }
    if(next==='studio')view=v.studio(d,work);
    if(next==='sync')view=v.sync(d,work);
    if(next==='compare-live'){
      proof=d;
      view=v.liveProof(d);
    }
    if(next==='confirm')view=v.confirm(d,confirm.op,draft);
    set(body,view);
    if(next==='studio'&&work.fields){
      const form=body.querySelector('form[data-cut]');
      for(const el of form.elements)if(el.name&&Object.hasOwn(work.fields,el.name))el.value=work.fields[el.name];
      dirty=true;
    }
    focusSound(body);
    if(sheet)sheet.scrollTop=offset;
    const clip=body.querySelector('.reel-track [aria-pressed=true]');
    if(clip){
      const list=clip.parentElement;
      list.scrollLeft=clip.offsetLeft-(list.clientWidth-clip.offsetWidth)/2;
    }
    if(focus){
      const target=body.querySelector('form input,form select');
      target?.focus({preventScroll:true});
    }
  }
  const load=(doc,cache)=>options.read(doc,cache?.token??null);
  async function refresh(doc){
    if(!live())return;
    if(doc.phase!=='open'||record&&record.id!==doc.id){options.expire();return;}
    const turn=++revision,at=now(),old=d;
    try{
      const raw=await load(doc,old);
      if(!live()||turn!==revision)return;
      options.check(doc);
      const latest=projection(raw,doc,old,at);
      if(remaining(latest)<=0||old?.until&&old.until!==latest.until){options.expire();return;}
      misses=0;d=latest;record=doc;watchDeadline();
      if(!live())return;
      set(head,v.head(d,record));
      if(!old||applied){
        if(applied)notice=t('操作已確認。');
        const resume=applied==='patch'&&work?.id===d.live?.id&&work;
        applied=false;
        if(resume)return select(work.slot);
        repaint('lobby');return;
      }
      if(old.token===d.token&&old.tick===d.tick)return;
      if(work&&work.id===d.live?.id){
        if(screen==='studio'){
          if(dirty){
            // Keep the actual inputs and IME selection intact. Rebase
            // explicitly at preview time, never on an incoming update.
            set(body.querySelector('[data-live-progress]'),v.progress(d,work));
            return;
          }
          return select(work.slot);
        }
        if(screen==='sync'){
          if(old.token===d.token)return;
          return showSync(work.fields,true);
        }
      }
      // Never move a confirmation or comparison to another token. Unsent
      // edits and even the active input stay private and intact.
      if(screen==='edit'&&draft){
        set(body.querySelector('[data-next]'),v.next(d,draft));
        if(old.token!==d.token)status(t('剪接狀態已變動，請重新核對。'));
        return;
      }
      if(old.token===d.token&&!['review','proof','confirm'].includes(screen)){
        if(player)leavePlayer();
        return;
      }
      notice=t('剪接狀態已變動，請重新核對。');
      repaint('lobby');
    }catch(e){
      if(live()&&turn===revision){
        // A peer can commit between studio_state and cut_view. Request
        // a new pair of projections, keeping unsent input device-local.
        if(e?.code==='LINK_STUDIO_CHANGED'&&options.reread&&++misses<=4)return options.reread();
        options.fail(e);
      }
    }
  }
  function select(slot){
    const choice=selection(d.live,slot);
    const same=work?.id===choice.id;
    const clip=slotKind(slot)==='clip'?indexOf(slot):same?work.clip:0;
    const sound=slotKind(slot)==='layer'?indexOf(slot):same?work.sound:0;
    work={...choice,clip,sound,fields:null,review:null};
    repaint('studio');
  }
  function showSync(fields,remote=false){
    try{
      work.review=revise(d.live,work,fields);
      work.fields=fields;
      if(remote)notice=t('同步草稿已更新，請核對目前的差異。');
      repaint('sync');
    }catch(e){
      if(!remote)throw e;
      work.review=null;
      notice=failure(e,options.message);
      repaint('studio');
    }
  }
  async function syncBlock(){
    const reviewed=work?.review,state=d,owner=record;
    if(screen!=='sync'||!reviewed||reviewed.identical||reviewed.stale||!current(d.live,work))throw changed();
    await options.publish(owner,state,'patch',reviewed.payload,()=>{
      guard();
      if(screen!=='sync'||work?.review!==reviewed||!current(d.live,work)||
          owner.peer!==record.peer||owner.remark!==record.remark)throw changed();
    });
  }
  function prepare(doc,source=null){
    if(!eligible(d,doc))throw changed();
    draft={doc:m.normalize(doc),base:d.version,source,index:0,sound:0,tab:doc.clips.length?'clip':'title',past:[],future:[]};
    repaint('edit');
  }
  const remember=()=>({doc:draft.doc,index:draft.index,sound:draft.sound,
    tab:['layers','layer-split'].includes(draft.tab)?'layers':'clip'});
  function restore(next,tab='clip'){
    draft.doc=next.doc;draft.index=bound(next.index,draft.doc.clips.length-1);
    const sounds=m.layers(draft.doc);
    draft.sound=bound(next.sound??draft.sound,sounds.length-1);
    if(tab==='layers'&&![...m.assets(draft.doc).values()].some(ref=>ref.kind==='audio'))tab='clip';
    draft.tab=draft.doc.clips.length?tab:'title';
    repaint('edit');
  }
  function change(doc,index,tab,sound){
    if(!identical(doc,draft.doc)){
      draft.past.push(remember());
      if(draft.past.length>48)draft.past.shift();
      draft.future.length=0;
    }
    restore({doc,index,sound},tab);
  }
  function back(){
    if(!live()||!d||screen==='lobby')return false;
    if(player){leavePlayer();return true;}
    if(dirty&&!window.confirm(t('放棄尚未套用的欄位變更？')))return true;
    if(screen==='sync'){repaint('studio');return true;}
    if(screen==='compare-live'&&work){select(work.slot);return true;}
    repaint(screen==='confirm'?confirm.origin:screen==='proof'?'edit':'lobby');
    return true;
  }
  async function permit(){
    const ticket=confirm;
    verify(ticket?.state);
    const {op,state}=ticket;
    if(op==='keep'||op==='save'){
      const doc=op==='keep'?draft.doc:d.plan;
      if(!doc||op==='save'&&!allowed(d,'save'))throw changed();
      const at=now();
      const fresh=projection(await load(record,state),record,state,at);
      verify(state);
      if(confirm!==ticket||fresh.token!==state.token||remaining(fresh)<=0)throw changed();
      await store.save(null,doc,null,signal);
      if(!live())return;
      notice=t('已另存為新的個人專案。');
      repaint('lobby');
      return;
    }
    if(!allowed(state,op))throw changed();
    const payload=op==='submit'?m.normalize(draft.doc):{};
    if(op==='submit'&&!eligible(state,payload))throw changed();
    await options.publish(record,state,op,payload,async()=>{
      // Re-check the source *after* any in-flight refresh. Never fall
      // forward to a new local version that wasn't on the confirmation.
      if(op==='submit'&&draft?.source)await store.confirm(draft.source,signal);
      verify(state);
      if(confirm!==ticket||!allowed(state,op))throw changed();
    });
  }

  function leavePlayer(){
    player?.stop();player=null;
    const slot=body.querySelector('[data-screening]');
    if(slot){
      set(slot,h`<div class="row">${button('watch','本機試播')}</div>`);
      slot.querySelector('button')?.focus({preventScroll:true});
    }
  }
  async function preview(){
    if(!['review','proof','plan','compare-live'].includes(screen)||player)throw changed();
    const state=d;
    const at=now();
    const [{audition},raw]=await Promise.all([import('./joint-player.mjs'),load(record,state)]);
    verify(state);
    const checked=projection(raw,record,state,at);
    if(checked.token!==state.token||remaining(checked)<=0)throw changed();
    const doc=screen==='plan'?d.plan:screen==='review'?d.proposal:screen==='compare-live'?d.live.work:draft.doc;
    player=audition(body.querySelector('[data-screening]'),doc,store,()=>verify(state),leavePlayer);
  }
  async function action(op,value){
    guard();status('');
    if(op==='return'){if(player)leavePlayer();back();return;}
    if(op==='watch')return preview();
    if(dirty&&op!=='reset'&&op!=='layer-back')throw fault('CUT_EDIT');
    if(op==='studio'&&d.live?.id)return select('clip/0');
    if(op==='compare-live'&&d.live?.id)return repaint('compare-live');
    if(screen==='sync'&&op==='sync')return syncBlock();
    if(screen==='sync'&&op==='reconcile'){
      const review=work.review;
      if(!review.stale||review.identical||work.id!==d.live?.id)throw changed();
      // Retain the original comparison baseline. A subsequent remote
      // change to a different block must not reapply untouched old fields.
      work.base=review.payload.stamp;
      work.review={...review,stale:false};
      return repaint('sync');
    }
    if((screen==='studio'||screen==='sync')&&op==='reset')return select(work.slot);
    if(screen==='studio'){
      if(op==='choose')return select('clip/'+value);
      if(op==='layer-select')return select('layer/'+value);
      if(op==='live-tab')return select(value==='clip'?'clip/'+work.clip:value==='layer'?'layer/'+work.sound:value);
    }
    if(actionLabel(op)){
      if(!localOp(op)||op==='save'){
        if(!allowed(d,op))throw changed();
      }
      if(op==='finish'){
        verify(proof);
        if(screen!=='compare-live')throw changed();
      }
      if(['submit','approve','reject','withdraw'].includes(op)){
        verify(proof);
        if(op==='submit'?(screen!=='proof'||identical(d.plan,draft.doc)):screen!=='review')throw changed();
      }
      confirm={op,origin:screen,state:d};
      return repaint('confirm');
    }
    if(!d.own||!d.peer)throw changed();
    if(op==='plan'&&d.plan)return repaint('plan');
    if(op==='review'&&d.proposal)return repaint('review');
    if(op==='resume'&&draft)return repaint('edit');
    if(op==='discard'&&draft){
      if(!window.confirm(t('放棄尚未送出的修改？')))return;
      draft=null;return repaint('lobby');
    }
    if(!draft&&!d.proposal&&!d.live){
      if(op==='edit'&&d.plan)return prepare(d.plan);
      if(op==='new')return prepare(m.create(Array.from(record.title).slice(0,48).join('').trim()||t('共同剪接')));
      if(op==='source'){
        const before=d;
        const rows=(await store.list(signal)).filter(r=>r.doc.clips.length>0);
        verify(before);choices=rows;
        return repaint('sources');
      }
      if(op==='select'){
        const before=d,source=choices[Number(value)];
        if(!source||!eligible(before,source.doc))throw changed();
        const current=await store.confirm(source,signal);
        verify(before);return prepare(current.doc,current);
      }
    }
    if(!draft||screen!=='edit')throw changed();
    const {doc,index}=draft;
    if(op==='proof'){
      if(!allowed(d,'submit')||!doc.clips.length||!eligible(d,doc))throw changed();
      return repaint('proof');
    }
    if(op.startsWith('layer-')){
      if(!multitrack(d))throw changed();
      const sel=draft.sound;
      if(op==='layer-select'){
        m.check(m.whole(Number(value),0,m.layers(doc).length-1));
        draft.sound=Number(value);draft.tab='layers';
      }else if(op==='layer-back')draft.tab='layers';
      else if(op==='layer-split')draft.tab=op;
      else if(op==='layer-delete')return change(m.editSound(doc,'delete',sel),index,'layers',sel);
      else if(op==='layer-copy')return change(m.editSound(doc,'duplicate',sel),index,'layers',m.layers(doc).length);
      else if(op==='layer-reuse'){
        const start=m.scenes(doc)[index]?.start;
        return change(m.addSound(doc,m.assets(doc).get(value),start),index,'layers',m.layers(doc).length);
      }else throw changed();
    }else if(op==='tab')draft.tab=value;
    else if(op==='choose'){
      m.check(m.whole(Number(value),0,doc.clips.length-1));
      draft.index=Number(value);draft.tab='clip';
    }else if(op==='split')draft.tab='split';
    else if(op==='undo'||op==='redo'){
      const undo=op==='undo',list=undo?draft.past:draft.future;
      if(!list.length)return;
      (undo?draft.future:draft.past).push(remember());
      const item=list.pop();return restore(item,item.tab);
    }else if(op==='no-music')return change(m.edit(doc,'music',0,null),index);
    else if(['copy','move','remove'].includes(op)){
      return change(m.edit(doc,op,index,Number(value)),op==='copy'?index+1:op==='move'?Number(value):index);
    }else if(op!=='reset')throw changed();
    repaint('edit');
  }
  function submit(op,fields){
    guard();status('');
    if(op==='confirm'&&screen==='confirm'&&fields.yes==='on')return permit();
    if(screen==='studio'&&slotKind(work.slot)===op)return showSync(fields);
    if(screen!=='edit'||!draft)throw changed();
    const {doc,index}=draft;
    if(op==='layer'||op==='layer-split'){
      if(!multitrack(d))throw changed();
      const next=m.formSound(doc,op,draft.sound,fields);
      return change(next,index,'layers',draft.sound+Number(op==='layer-split'));
    }
    const next=m.formEdit(doc,index,op,fields);
    const focus=op==='title'?doc.clips.length:op==='split'?index+1:index;
    return change(next,focus,['music','settings'].includes(op)?op:'clip');
  }
  root.addEventListener('click',e=>{
    const btn=e.target.closest('button[data-reel]');
    if(!btn)return;
    e.preventDefault();e.stopPropagation();
    if(!e.isTrusted)return;
    options.run(()=>action(btn.dataset.reel,btn.dataset.value));
  },hooks);
  root.addEventListener('input',()=>{
    if(screen==='edit'||screen==='studio')dirty=true;
  },hooks);
  root.addEventListener('submit',e=>{
    e.preventDefault();e.stopPropagation();
    if(!e.isTrusted)return;
    const fields=Object.fromEntries(new FormData(e.target));
    options.run(()=>submit(e.target.dataset.cut,fields));
  },hooks);
  function acknowledge(op){
    if(op==='submit')draft=null;
    applied=op;dirty=false;screen='lobby';proof=confirm=null;
    set(body,h`<p role="status">${t('處理中…')}</p>`);
  }
  return {stop,refresh,back,acknowledge,hasDraft:()=>!!draft,fail:e=>failure(e,options.message)};
}
