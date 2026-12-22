// The only wire format is an in-show post, slot within a music run and
// millisecond offset. All labels come from this viewer's current replay.
import {h,set} from '../shared/markup.mjs';
import {uuid} from '../shared/uuid.mjs';
import {fault} from './session.mjs';
import {t} from './strings.mjs';
import {button,by,message,song,stamp} from './views.mjs';
import {stampMs} from './replay.mjs';
import {lengthMs} from './music.mjs';

const check=(ok)=>{if(!ok)throw fault('POSITION');};
const text=new Set(['cast','note','question','song','chat']);
const same=(a,b)=>a.seq===b.seq&&a.slot===b.slot;
const max=12;

export function point(entry,offset=0){
  if(text.has(entry?.kind)&&Number.isInteger(entry.seq)&&entry.seq>0)return {seq:entry.seq,slot:0,ms:0};
  if(entry?.kind!=='play'||!song(entry.track))return null;
  const pair=/^([1-9]\d{0,3})(?:-([0-8]))?$/.exec(String(entry.seq));
  const span=entry.lengthMs??lengthMs;
  if(!pair||!Number.isInteger(span)||span<1||span>lengthMs||!Number.isFinite(offset))return null;
  return {seq:Number(pair[1]),slot:Number(pair[2]||0),ms:Math.min(span-1,Math.max(0,Math.floor(offset)))};
}
export function resolve(result,show,deck,command){
  check(result?.v===1&&result.id===show.id&&result.me===show.me&&result.cursor===show.cursor&&
    Number.isSafeInteger(result.version)&&result.version>=0&&
    (command.p_op==='read'||result.version===command.p_version+1)&&
    Array.isArray(result.items)&&Number.isInteger(result.used)&&result.used<=max&&result.items.length<=result.used);
  const refs=new Map();
  deck.entries.forEach((e,index)=>{
    const part=point(e);
    if(part)refs.set(part.seq+'/'+part.slot,index);
  });
  const items=result.items.map(row=>{
    const {seq,slot,ms}=row||{};
    check(Number.isSafeInteger(seq)&&Number.isInteger(slot)&&Number.isInteger(ms));
    const key=seq+'/'+slot;
    const index=refs.get(key);
    // Reject duplicates, missing content and positions after a cut.
    check(refs.delete(key));
    const entry=deck.entries[index],target=point(entry,ms);
    check(target&&target.ms===ms);
    return {index,entry,target};
  });
  return {version:result.version,used:result.used,items};
}
export function request(show,op='read',snapshot=null,target=null){
  check(show?.phase==='ended'&&show.bookmarks===1&&show.cursor&&show.me);
  const change=op!=='read';
  check(['read','put','remove','clear'].includes(op)&&(!change||Number.isSafeInteger(snapshot?.version)));
  check(['put','remove'].includes(op)===!!target);
  return {
    p_show:show.id,p_me:show.me,p_cursor:show.cursor,p_op:op,
    p_version:change?snapshot.version:null,p_nonce:change?uuid():null,
    p_target:target?{seq:target.seq,slot:target.slot,ms:target.ms}:{}
  };
}
function line({entry:e,target}){
  const words=[e.track&&song(e.track),e.text].filter(Boolean).join(' · ');
  const chars=Array.from(words);
  const position=stampMs(target.ms)+'.'+String(target.ms%1000).padStart(3,'0');
  return h`<small>${stamp(e.at,false)}　·　${by(e)}${e.kind==='play'?'　♫ '+position:''}</small>
    <b>${chars.length>76?chars.slice(0,76).join('')+'…':words}</b>`;
}

export function openBookmarks({session,show,deck,region,active,finish,expired}){
  const spot=point(deck.entry,deck.offset);
  let data,confirmation,running=false,retry,closed=false;
  const current=()=>!closed&&active()&&session.show?.cursor===show.cursor&&session.show.me===show.me;
  const header=()=>h`<div class="line">
      <strong class="grow" tabindex="-1">${t('私人書籤')}</strong>
      ${button('markBack',t('回到節目'))}
    </div>`;
  function paint(fragment){
    if(!current())return;
    set(region,h`${header()}${fragment}`);
    region.closest('dialog').scrollTop=0;
    region.querySelector('strong').focus({preventScroll:true});
  }
  function render(note=''){
    if(!current()||!data)return;
    if(confirmation){
      const {op,item}=confirmation;
      return paint(h`<p>${op==='clear'?t('移除這場全部私人書籤？包含目前隱藏的書籤。'):t('移除這個私人書籤？')}</p>
        ${item&&h`<div class="passage">${line(item)}</div>`}
        <div class="row">${button('markCancel',t('取消'))}${button('markConfirm',t('確認移除'),'danger')}</div>`);
    }
    const prior=spot&&data.items.find(({target})=>same(target,spot));
    const full=data.used>=max;
    paint(h`<small>${t('只在你的帳號同步段落與配樂位置。每場最多十二個，不會通知群友。')}</small>
      ${note&&h`<p class="savedNote" role="status">${note}</p>`}
      ${spot?h`<div class="passage currentSpot">${line({entry:deck.entry,target:spot})}
        ${prior?.target.ms===spot.ms?h`<small>${t('已記住這裡')}</small>`:
          full&&!prior?h`<small>${t('本場書籤已滿，請先移除一個。')}</small>`:
          button('markPut',prior?t('更新書籤到這裡'):t('記住這裡'),'primary')}</div>`:
        h`<small>${t('停在文字或已播曲目時可以新增書籤。')}</small>`}
      <div class="row"><b class="grow">${t('這場的書籤')}　${data.used} / ${max}</b>
        ${button('markReload',t('重新讀取'))}</div>
      ${data.used>data.items.length&&h`<small>${t('部分段落目前無法查看，隱藏的書籤仍占名額。')}</small>`}
      ${!!data.items.length&&h`<small>${t('點書籤可跳到原來的位置，按播放才會繼續。')}</small>`}
      ${data.items.map((item,n)=>h`<div class="savedSpot">
        <button type="button" class="markJump" data-act="markJump" data-id="${n}">${line(item)}</button>
        ${button('markRemove',t('移除'),'flat',n)}
      </div>`)}
      ${data.used?button('markClear',t('清空本場書籤'),'danger'):h`<p>${t('還沒有書籤。')}</p>`}`);
  }
  async function send(args){
    if(running||!current())return;
    running=true;retry=null;confirmation=null;
    const write=args.p_op!=='read';
    paint(h`<p role="status">${write?t('正在同步書籤…'):t('正在讀取書籤…')}</p>`);
    try{
      const result=await session.call('bookmarks',args);
      if(!current())return;
      data=resolve(result,show,deck,args);
      render(write?t('書籤已同步。'):'');
    }catch(e){
      if(!current())return;
      if(['POSITION','LINK_AIR_STALE','LINK_AIR_ACCESS','LINK_AIR_ENTRY','LINK_AIR_PHASE'].includes(e.code)){
        closed=true;return expired(e);
      }
      data=null;
      const conflict=e.code==='LINK_AIR_BOOKMARK_REV';
      const full=e.code==='LINK_AIR_BOOKMARK_FULL';
      const uncertain=write&&!String(e.code||'').startsWith('LINK_');
      if(uncertain)retry=args;
      paint(h`<p role="alert">${conflict?t('另一台裝置已更改書籤，請重新讀取後再決定。'):
        full?t('本場書籤已滿，請先移除一個。'):
        uncertain?t('還不能確認這次變更。重試會沿用原操作編號，也可以重新讀取。'):message(e)}</p>
        <div class="row">${retry&&button('markRetry',t('重試'),'primary')}${button('markReload',t('重新讀取'))}</div>`);
    }finally{running=false;}
  }
  return {
    start:()=>send(request(show)),
    act(key,id){
      if(!current())return;
      if(key==='markBack'){closed=true;return finish();}
      if(running)return;
      if(key==='markRetry'&&retry)return send(retry);
      if(key==='markReload')return send(request(show));
      if(!data)return;
      if(confirmation){
        if(key==='markCancel'){confirmation=null;return render();}
        if(key==='markConfirm')return send(request(show,confirmation.op,data,confirmation.item?.target));
        return;
      }
      if(key==='markPut'&&spot)return send(request(show,'put',data,spot));
      const item=data.items[Number(id)];
      if(key==='markJump'&&item){
        const {entry,target,index}=item;
        if(entry.kind==='play')deck.select('music',deck.speed,index,target.ms);
        else deck.jump(index);
        closed=true;return finish();
      }
      if(key==='markRemove'&&item)confirmation={op:'remove',item};
      if(key==='markClear'&&data.used)confirmation={op:'clear'};
      if(confirmation)render();
    }
  };
}
