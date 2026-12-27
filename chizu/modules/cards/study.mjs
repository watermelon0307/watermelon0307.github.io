import { html,useEffect,useState,useRef } from '../../core/lib.mjs';
import { nowISO,hm,fmtRelDay,toDate } from '../../core/time.mjs';
import { Page,Btn,Icon,IconBtn,Input } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { canSpeak,speak,speaking,stopSpeak } from '../../core/speech.mjs';
import { fold,dueQueue,outcomes } from './model.mjs';
import { getCard,getDeck,getNote,mark,undoMark,switchCard,check,stamp } from './data.mjs';
import { run,error } from '../living/common.mjs';
import { cardForm,removeOne } from './edit.mjs';

export const dueLabel=c=>c.suspended?'已暫停':!c.srs?.lastReview?'新卡':
  fmtRelDay(c.due)+(c.srs.state==='review'?'':' '+hm(toDate(c.due)));
export function Star({c}){
  return html`<${IconBtn} n="star" label=${c.pinned?'取消標星':'標星'} on=${c.pinned} aria-pressed=${!!c.pinned}
    onClick=${()=>run(()=>switchCard(c,'pinned'))}/>`;
}
function Read({id,text,label,lang}){
  const on=speaking.value?.id===id;
  useEffect(()=>()=>{if(speaking.peek()?.id===id)stopSpeak();},[id,text]);
  if(!canSpeak())return null;
  return html`<${IconBtn} size="s" n=${on?'stop':'speaker-high'} label=${on?'停止朗讀':label}
    onClick=${()=>on?stopSpeak():speak(text,{id,lang,localOnly:true}).catch(error)}/>`;
}
function Face({deck,c,answer,guess,study=false}){
  const [hint,show]=useState(false);
  return html`<article class="fc-face" data-tone=${deck.color} data-open=${answer?'y':'n'}>
    <header><span translate="no">${deck.title}</span><${Star} c=${c}/></header>
    <section>
      <div><small>正面</small><${Read} id=${'front-'+c.id} text=${c.front} lang=${deck.language} label="朗讀正面"/></div>
      <h2 class="fc-front" translate="no" dir="auto" lang=${deck.language||undefined}>${c.front}</h2>
      ${c.hint&&!answer&&html`<${Btn} kind="plain" icon="lightbulb" aria-expanded=${hint} onClick=${()=>show(!hint)}>${hint?'收起提示':'看看提示'}</${Btn}>`}
      ${c.hint&&(hint||!study)&&html`<small class="fc-clue" translate="no" dir="auto">${c.hint}</small>`}
      ${answer&&html`<div class="fc-answer" aria-live="polite">
        <div><small>背面</small><${Read} id=${'back-'+c.id} text=${c.back} label="朗讀背面"/></div>
        <p translate="no" dir="auto">${c.back}</p>
        ${guess&&html`<small>${fold(c.back)===fold(guess)?'與答案相符':'我的答案'} · <span translate="no" dir="auto">${guess}</span></small>`}
      </div>`}
    </section>
    ${study&&html`<footer><small>${c.srs?.reps?'已複習 '+c.srs.reps+' 次':'新卡'}</small>
</footer>`}
  </article>`;
}
export function Detail({card,deck,close}){
  const pane=usePane(),note=getNote(card.noteId);
  const actions=html`<${IconBtn} n="pencil-simple" label="編輯卡片" onClick=${()=>cardForm(deck,card)}/>`;
  return html`<${Page} title="知識卡" back=${close} actions=${actions}>
    <div class="lv-body fc-study"><${Face} c=${card} deck=${deck} answer/>
      <div class="fc-counts">
        <div><small>下次複習</small><b>${dueLabel(card)}</b></div>
        <div><small>複習次數</small><b>${card.srs?.reps||0}</b></div>
        <div><small>遺忘次數</small><b>${card.srs?.lapses||0}</b></div>
      </div>
      ${note&&html`<button type="button" class="lv-open fc-source" onClick=${()=>pane.go('#/notes/'+note.id)}>
        <${Icon} n="note"/><span><small>來源筆記</small><b translate="no">${note.title||'未命名的筆記'}</b></span><${Icon} n="caret-right"/>
      </button>`}
      <div class="lv-row"><${Btn} icon=${card.suspended?'play':'pause'} onClick=${()=>run(()=>switchCard(card,'suspended'))}>${card.suspended?'恢復複習':'暫停複習'}</${Btn}>
        <span class="sp"/><${Btn} icon="trash" kind="plain" onClick=${()=>removeOne(card,close)}>移除卡片</${Btn}>
      </div>
    </div>
  </${Page}>`;
}
function Question({c,deck,onGrade,practice,busy}){
  const [answer,flip]=useState(false),[guess,input]=useState('');
  const [options]=useState(()=>outcomes(c,nowISO()));
  const board=useRef(null);
  function reveal(){flip(true);board.current?.focus({preventScroll:true});}
  function keys(e){
    if(e.defaultPrevented||e.isComposing||e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.target.closest('input,button,textarea'))return;
    if(!answer&&[' ','Enter'].includes(e.key)){e.preventDefault();reveal();}
    if(answer&&/^[1-4]$/.test(e.key)&&!practice){e.preventDefault();onGrade(+e.key);}
    if(answer&&practice&&e.key===' '){e.preventDefault();onGrade(0);}
  }
  useEffect(()=>{board.current?.focus({preventScroll:true});},[]);
  return html`<section class="fc-question" ref=${board} tabindex="-1" onKeyDown=${keys} aria-label="複習卡片">
    <${Face} c=${c} deck=${deck} answer=${answer} guess=${guess} study/>
    ${answer?practice?html`<${Btn} block kind="primary" iconEnd="arrow-right" onClick=${()=>onGrade(0)}>下一張</${Btn}>`:
      html`<div class="fc-marks" role="group" aria-label="這次記得多少">
        ${options.map(o=>html`<button key=${o.grade} type="button" disabled=${busy} onClick=${()=>onGrade(o.grade)}>
          <span>${o.name}</span><small>${o.label}</small>
        </button>`)}
      </div>`:
      html`<${Input} placeholder="先試著回答，或直接翻面" aria-label="我的答案" autocomplete="off" value=${guess}
        onInput=${input} onEnter=${reveal}/>
        <${Btn} kind="primary" size="l" block onClick=${reveal}>看答案</${Btn}>`}
    <small class="fc-shortcuts">${practice?'自由練習不改變複習進度。':'空白鍵翻面 · 數字鍵 1–4 評分'}</small>
  </section>`;
}
export function Study({plans,deck,practice,close}){
  const [owner]=useState(stamp);
  const [ids]=useState(()=>(practice?plans.flatMap(p=>p.cards.filter(c=>!c.suspended)):dueQueue(plans)).map(c=>c.id));
  const [index,set]=useState(0),[last,remember]=useState(null),[busy,busySet]=useState(false);
  const card=getCard(ids[index]),parent=card&&getDeck(card.deckId);
  const stop=index>=ids.length;
  const later=plans.map(p=>p.later).filter(Boolean).sort((a,b)=>Date.parse(a)-Date.parse(b))[0];
  function onGrade(grade){
    if(busy)return;
    busySet(true);
    try{
      check(owner);
      if(!practice)remember({before:card,after:mark(card,grade)});
      set(index+1);
    }catch(e){error(e);}finally{busySet(false);}
  }
  function reverse(){
    run(()=>{check(owner);if(!practice)undoMark(last.before,last.after);remember(null);set(index-1);});
  }
  const title=practice?'自由練習':'間隔複習';
  const canUndo=practice?index>0:last&&getCard(last.after.id)?.version===last.after.version;
  return html`<${Page} title=${title} back=${close} actions=${canUndo&&html`<${IconBtn} label=${practice?'上一張':'復原評分'} n="arrow-counter-clockwise" onClick=${reverse}/>`}>
    <div class="lv-body fc-study" key=${index}>
      ${stop?html`<div class="fc-finished">
        <${Icon} n="check-circle" size=${42}/>
        <h2>${ids.length?'這一輪完成了':'目前沒有待複習的卡片'}</h2>
        ${ids.length>0&&html`<p>${practice?'練習':'複習'} ${index} 張</p>`}
        ${later&&!practice&&html`<small>下次複習 · ${fmtRelDay(later)} ${hm(toDate(later))}</small>`}
        <${Btn} kind="primary" onClick=${close}>${deck?'回到卡組':'回到知識卡'}</${Btn}>
      </div>`:
      card&&!card.suspended&&parent?html`
        <div class="lv-row fc-fraction"><progress value=${index+1} max=${ids.length} aria-label="複習進度"/><b>${index+1} / ${ids.length}</b></div>
        <${Question} key=${card.id} c=${card} deck=${parent} practice=${practice} onGrade=${onGrade} busy=${busy}/>`:
        html`<p>這張卡片已暫停或無法讀取。</p><${Btn} onClick=${()=>{remember(null);set(index+1);}}>下一張</${Btn}>`}
    </div>
  </${Page}>`;
}
