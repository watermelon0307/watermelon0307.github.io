// Independent rehearsal timeline inside Studio. Do not write to chat memory,
// cast files, or the scripted playhead. Only accepted takes enter history.
import {h,set} from '../shared/markup.mjs';
import {t,lang} from './strings.mjs';
import {skin,weather,groups} from './cues.mjs';
import {backdrop} from './backdrop.mjs';
import {draw} from './figures.mjs';
import {proposal,assigned} from './cast.mjs';
import {media,voices} from './media.mjs';
import {sound} from './ambience.mjs';
import {config} from './story.mjs';
import {emptyStory,append,path,tips,sentences,fork,loadStory} from './turns.mjs';
import {writeTurn,turnContent} from './turn-model.mjs';
import {readBook,recall} from './journal.mjs';
import {capture,publish,exportScript} from './publish.mjs';
import {adapt} from './adapt.mjs';
import {costumes} from './costumes.mjs';
import {message} from './views.mjs';

const D=globalThis.YWStage;
const sets=['暮色天台','深夜書屋','海岬燈塔','星河山谷','日落車站','素色舞台'];
const moods=['平常','開心','生氣','難過','驚訝','害羞','放鬆','思考'];
const opt=(v,label,current)=>v===current?h`<option value="${v}" selected>${label}</option>`:h`<option value="${v}">${label}</option>`;
const btn=(cmd,label,cls='',k='')=>h`<button type="button" class="${cls}" data-turn="${cmd}" data-id="${k}">${['fork','accept','branch','choice'].includes(cmd)?label:t(label)}</button>`;
const select=(key,label,items,value)=>h`<label><small>${t(label)}</small><select name="${key}">${items.map(([v,s])=>opt(v,t(s),value))}</select></label>`;
const field=(key,label,value,max=60)=>h`<label><small>${t(label)}</small><input name="${key}" value="${value}" maxlength="${max}" autocomplete="off"></label>`;
const opening=()=>({title:t('深夜書屋'),set:'library',time:'',role:'',player:t('玩家'),part:'',notes:'',feeling:'neutral',relationship:'',trust:null});
const prefs=()=>({length:800,pace:'micro',detail:80,initiative:75,view:'limited',choices:true,locked:true,language:'auto',memes:'match'});
const $=sel=>document.querySelector(sel);
const who=p=>({role:p.id,cid:p.id,name:p.name,created:p.createdAt,...(p.actorKey?{actorKey:p.actorKey}:{}),look:''});

export function room({W,s,live,panel,close,modal,notify,exit,record}){
  const desk=$('#desk'),sheet=$('#sheet'),owner=W.draftOwner();
  const key='warmth.improv.v1.'+JSON.stringify([owner,globalThis.YWIdn?.scope||'']);
  const ok=()=>live()&&s.mode==='improv'&&W.draftOwner()===owner;
  const stage=media(W,ok,k=>notify(message(k),true)),track=sound(ok),wardrobe=costumes();
  let log=emptyStory(),scene=opening(),settings=prefs(),visual=D.visual('live'),roster=[],person,
      uri='',book=null,draft='',replay=null,epoch=0,dirty=false,stored='',slot=0;
  const current=()=>log.nodes[log.head];
  const lines=()=>path(log).filter(x=>x.kind!=='setup').map(x=>({who:x.who,text:x.text,set:x.state.set,feeling:x.kind==='player'?'neutral':x.state.feeling}));
  const entriesForDisplay=()=>{
    const entries=path(log).filter(e=>e.kind!=='setup');
    return replay===null?entries:entries.flatMap(e=>sentences(e.text).map(text=>({...e,text})));
  };
  const modelActor=()=>roster.find(a=>a.id===person?.cid);
  const stop=()=>{++epoch;wardrobe.show(null);stage.clear();track.stop();close();};
  const clear=()=>{stop();wardrobe.clear();log=emptyStory();book=null;draft=uri='';person=null;roster=[];};
  const slotKey=()=>key+'.'+slot;
  function storedAt(){try{return owner?localStorage.getItem(slotKey())||'':'';}catch{return '';}}
  function resume(index){
    stop();replay=null;draft='';log.head=index;
    if(scene.role!==current().state.role){person=null;uri='';wardrobe.clear();}
    scene={...current().state};
    dirty=true;render();
  }
  function open({actors,row,i=0,cid=''}){
    roster=actors;
    const sc=row?.script.scenes[i];
    const speaker=s.modeBefore==='show'?sc?.lines[row.position.line]?.role:sc?.lines.find(l=>l.role)?.role;
    const role=row?.script.roles.find(r=>r.id===speaker)||row?.script.roles[0];
    const cast=row?.cast.find(a=>a.role===role?.id);
    const chosen=actors.find(a=>a.id===cid);
    person=cast&&actors.some(a=>assigned(cast,a))?{...cast}:chosen?who(chosen):null;
    if(sc){
      visual={...config(row,i),art:null};
      scene={...scene,title:sc.title||row.title||scene.title,set:sc.set,part:role?.part||'',role:role?.name||person?.name||''};
      const pos=row.position;
      if(s.modeBefore==='show'&&pos?.started){
        for(const index of pos.path){
          const old=row.script.scenes[index];
          for(const [j,line] of old.lines.entries()){
            if(index===pos.scene&&j>pos.line)break;
            const name=row.script.roles.find(r=>r.id===line.role)?.name||t('旁白');
            const speaker=row.script.roles.find(r=>r.id===line.role);
            const before={...scene,set:old.set,title:old.title,role:speaker?.name||'',part:speaker?.part||''};
            scene={...before,feeling:line.feeling};
            append(log,{kind:'actor',who:name,text:line.text,choices:[],state:scene,before});
          }
        }
        // The current performer can differ from an earlier speaker.
        scene={...scene,role:role?.name||person?.name||'',part:role?.part||''};
        if(current()&&current().state.role!==scene.role)append(log,{kind:'setup',who:'',text:'',choices:[],state:scene});
      }
    }else if(person)scene.role=person.name;
    stored=storedAt();
    render();
    if(!person&&!current()&&actors.length)configure();
  }
  function render(){
    if(!ok())return;
    stage.clear();
    const entries=entriesForDisplay();
    const last=replay===null?entries.at(-1):entries[replay];
    const frame=replay===null?scene:last.state;
    const title=frame.title||t(sets[D.sets.indexOf(frame.set)]);
    const voice=voices();
    const view=skin(visual);
    set(desk,h`<section class="screen story-read improv ${view}">
      <div class="spread"><div class="row">${btn('settings','劇情設定','soft')}${btn('wardrobe','立繪')}</div>
        ${btn('history',t('存檔與分支')+' · '+tips(log).length,'quiet')}</div>
      <div class="image">
        <div class="landscape">${backdrop(frame.set,'improv')}</div>
        <div id="person"></div>${weather(visual)}
        <div class="scene"><small>${frame.time||t(sets[D.sets.indexOf(frame.set)])}</small>${title}</div>
        ${Number.isInteger(frame.trust)&&h`<div class="im-trust">${t('信任度')} · ${frame.trust}</div>`}
        <div class="im-wide">${btn('wide','寬屏','glass')}</div>
      </div>
      <article class="speech sheet" aria-live="polite">
        <div class="spread"><b>${last?.who||scene.role||person?.name||t('旁白')}</b>
          <small>${replay!==null?(replay+1)+' / '+entries.length:t(moods[D.feelings.indexOf(frame.feeling)])}</small></div>
        ${last?h`<div class="words" dir="auto">${last.text}</div>`:
          h`<div>${t('寫下你的第一句，或讓演員先開口。')}</div>`}
        ${replay!==null?h`<div class="row">${replay>0&&btn('prev','上一句')}${replay+1<entries.length&&btn('next','下一句')}${btn('back','返回現在','primary')}</div>`:
         h`${settings.choices&&last?.choices.map(c=>btn('choice',c,'branch'))}
         ${last&&h`<div class="row mini">${btn('cut','從這句接話','soft',last.i)}
           ${last.kind==='actor'&&last.i===log.head&&[btn('expand','展開這一刻','quiet'),btn('rewrite','重寫','quiet'),btn('tone','只改口吻','quiet')]}</div>`}`}
      </article>
      ${replay===null&&h`<div class="stack im-compose">
         <textarea id="im-player" rows="2" maxlength="1800" aria-label="${t('玩家台詞')}" placeholder="${t('輸入台詞或動作…')}">${draft}</textarea>
         <div class="spread"><div class="row mini">${btn('ooc','場外備註','quiet')}${btn('manual','手寫一輪','quiet')}</div>
         <div class="row">${btn('continue','繼續','soft')}${btn('reply','送出','primary')}</div></div>
      </div>`}
      <div class="row">${last&&btn('replay','逐句回放')}${visual.sound!=='mute'&&btn('sound',track.playing?'關閉環境聲':'播放環境聲')}${last&&btn('exports','匯出')}</div>
      ${last&&voice.length>0&&(!person||modelActor()?.voice)&&h`<div class="row">
        <select aria-label="${t('選擇本機語音')}" id="im-voice">${opt('',t('選擇本機語音'),uri)}${voice.map(a=>opt(a.voiceURI,a.name,uri))}</select>
        ${btn('speak','朗讀本句')}${btn('stop','停止')}</div>`}
    </section>`);
    const surface=$('#person');
    const portrait=last?.kind!=='player'&&frame.role===scene.role&&(!last||last.who===frame.role);
    if(!portrait)wardrobe.show(null);
    if(!portrait||!wardrobe.show(surface,frame.feeling)){
      if(person&&portrait){
        stage.show(surface,{id:'live',name:frame.role||person.name},frame,person).catch(()=>notify(message('lookMissing'),true));
      }else set(surface,draw(last?.kind==='player'?'bell':visual.figures[0]?.figure||'station',last?.kind==='player'?'neutral':frame.feeling,last?.who||title));
    }
    desk.scrollTop=0;
  }
  function dialog(title,body,kind){
    stage.stop();
    panel(title,body,{kind,controller:new AbortController()});
    return modal();
  }
  function configure(){
    const p=person;
    dialog('劇情設定',h`<div id="im-config" class="stack">
      <label><small>${t('餘溫演員')}</small><select name="actor">
        ${opt('',t('手動演出'),p?.cid||'')}${roster.map(a=>opt(a.id,a.name,p?.cid))}
      </select></label>
      <label hidden id="im-look"><small>${t('造型')}</small><select name="look"></select></label>
      <div class="pair">${field('role','舞台名',scene.role,40)}${field('player','玩家',scene.player,40)}</div>
      <label><small>${t('角色設定')}</small><textarea name="part" maxlength="800">${scene.part}</textarea></label>
      <div class="pair">
        ${field('relationship','劇中關係',scene.relationship||'',120)}
        ${select('trust','信任度',[['','關閉'],...Array.from({length:21},(_,i)=>[String(i-10),String(i-10)])],String(scene.trust??''))}
      </div>
      <div class="pair">${field('title','場景',scene.title)}${field('time','劇情時間',scene.time)}</div>
      ${select('set','背景',D.sets.map((k,i)=>[k,sets[i]]),scene.set)}
      <div class="pair">
        ${select('pace','推進速度',[['micro','微觀沉浸'],['natural','自然互動'],['brisk','劇情快進']],settings.pace)}
        ${select('length','目標字數',[120,400,800,1000,1500,2400].map(k=>[k,String(k)]),settings.length)}
      </div>
      ${['detail','initiative'].map((k,i)=>h`<label>${t(i?'角色主動性':'描寫密度')} <output>${settings[k]}</output>
        <input type="range" name="${k}" min="0" max="100" value="${settings[k]}"></label>`)}
      <div class="pair">
        ${select('language','對白語言',[['auto','跟隨介面'],['zh-Hant','繁體中文（台灣）'],['zh-Hans','简体中文（大陆）'],['yue','廣東話'],['ja','日本語'],['ko','한국어'],['en','English']],settings.language)}
        ${select('memes','接梗',[['match','跟著玩家'],['off','關閉'],['play','主動玩梗']],settings.memes)}
      </div>
      ${select('view','視角',[['limited','角色視角'],['external','外部視角'],['dialogue','純對話']],settings.view)}
      <div class="pair">${['locked','choices'].map((k,i)=>select(k,i?'回應建議':'鎖定場景',[['yes','開啟'],['no','關閉']],settings[k]?'yes':'no'))}</div>
      <small>${t('微觀沉浸固定場景。停筆點優先於字數。')}</small>
      <details><summary>${t('演出效果')}</summary><div class="pair">${groups().map(g=>select(g.field,g.label,g.options.map(o=>[o.value,o.name]),visual[g.field]))}</div></details>
      <label><small>${t('世界書 · 本次開啟有效')}</small><input type="file" accept=".txt,text/plain" id="im-book"></label>
      ${book&&h`<small>${book.name}</small>${btn('forget','移除世界書')}`}
      ${btn('apply','套用','primary')}
    </div>`,'config');
    const form=$('#im-config');
    const actor=form.querySelector('[name=actor]'),look=form.querySelector('[name=look]');
    async function availableLooks(){
      const cid=actor.value;
      look.parentNode.hidden=true;
      look.replaceChildren();
      if(!cid||!globalThis.YWAvatars?.looks)return;
      try{
        const {items}=await globalThis.YWAvatars.looks(cid);
        if(!ok()||!form.isConnected||actor.value!==cid||!items.length)return;
        const currentLook=p?.cid===cid?p.look:'';
        set(look,h`${opt('',t('頭像或舞台名'),currentLook)}${items.map(item=>opt(item.id,item.name,currentLook))}`);
        look.parentNode.hidden=false;
      }catch{ /* Device-local looks are optional. */ }
    }
    availableLooks();
    actor.onchange=e=>{
      availableLooks();
      const a=roster.find(a=>a.id===e.target.value);
      // Rebinding a saved stage name must not erase the written character.
      if(a&&(!scene.role||scene.role===p?.name||scene.role===t('角色'))){
        form.querySelector('[name=role]').value=a.name;
      }
    };
    form.querySelectorAll('input[type=range]').forEach(el=>el.oninput=()=>el.parentNode.querySelector('output').value=el.value);
  }
  async function apply(){
    const form=$('#im-config'),get=k=>form.querySelector('[name='+k+']').value.trim();
    const selected=roster.find(a=>a.id===get('actor'));
    const file=$('#im-book').files[0];
    const nextBook=file?await readBook(file):book;
    if(!ok()||!form.isConnected)return;
    if(selected?.id!==person?.cid){person=selected?who(selected):null;uri='';wardrobe.clear();}
    if(person&&!$('#im-look').hidden)person.look=get('look');
    book=nextBook;
    scene={...scene,role:get('role')||person?.name||t('角色'),player:get('player')||t('玩家'),
      title:get('title'),time:get('time'),set:get('set'),part:get('part'),
      relationship:get('relationship'),trust:get('trust')===''?null:Number(get('trust'))};
    for(const k of Object.keys(D.visualKeys))visual[k]=get(k);
    settings={language:get('language'),memes:get('memes'),pace:get('pace'),length:+get('length'),view:get('view'),locked:get('locked')==='yes',
      choices:get('choices')==='yes',detail:+get('detail'),initiative:+get('initiative')};
    if(JSON.stringify(current()?.state||opening())!==JSON.stringify(scene))saveSetup();
    stop();replay=null;render();
  }
  function saveSetup(){
    append(log,{kind:'setup',who:'',text:'',choices:[],state:scene});dirty=true;
  }
  function history(){
    dialog('存檔與分支',h`
      <p>${t('手動儲存本機劇情與所有分支，含場外備註。外部檔案與選角不會存入。')}</p>
      ${owner&&h`<select id="im-slot" aria-label="${t('存檔')}">${[0,1,2].map(i=>opt(i,t('存檔')+' '+(i+1),slot))}</select>
        <div class="row">${btn('save','儲存','primary')}${stored&&[btn('load','讀取'),btn('delete','刪除')]}</div>`}
      <b>${t('分支')}</b><div class="im-list">${tips(log).reverse().map(i=>btn('branch',
        (log.head===i?'● ':'')+'#'+(i+1)+' '+(log.nodes[i].text||log.nodes[i].state.title).slice(0,42),'',i))}</div>
      <b>${t('本次演出紀錄')}</b>
      ${path(log).reverse().filter(x=>x.kind!=='setup').map(x=>h`<details><summary>${x.who} · ${x.text.slice(0,36)}</summary>
        <div class="words">${x.text}</div>${btn('cut','從這句接話','soft',x.i)}</details>`)}
    `,'history');
    if($('#im-slot'))$('#im-slot').onchange=e=>{slot=Number(e.target.value);stored=storedAt();history();};
  }
  function split(index){
    const item=log.nodes[index];let offset=0;
    dialog('從這句接話',h`<p>${t('選取要保留的最後一句。原分支會留在紀錄裡。')}</p>
      <div class="im-list">${sentences(item.text).map(line=>btn('fork',line,'',offset+=line.length))}</div>`,'split').index=index;
  }
  function inputPanel(ooc){
    const initial=ooc?scene.notes:'';
    dialog(ooc?'場外備註':'手寫一輪',h`<p>${t(ooc?'只作為後續生成設定，不寫入角色台詞。':'將輸入框的玩家台詞和這段手寫回覆一起加入劇情。不呼叫模型。')}</p>
      <textarea id="im-note" rows="5" maxlength="${ooc?700:5000}">${initial}</textarea>
      ${btn(ooc?'note':'add','套用','primary')}`,'manual');
  }
  function accept(data,limit){
    const {entry,parent,player}=data;
    const partial=limit&&limit<entry.text.length;
    if(data.trustChange&&!partial&&$('#im-trust')?.checked){
      entry.state={...entry.state,trust:data.trustChange.trust};
    }
    if(partial){
      entry.text=entry.text.slice(0,limit);entry.choices=[];entry.state=entry.before;
    }
    log.head=parent;
    if(player)append(log,{state:scene,text:player,kind:'player',who:scene.player,choices:[]});
    append(log,entry);
    if(player)draft='';
    dirty=true;scene=entry.state;close();render();
  }
  async function request(operation){
    if(operation==='reply'&&!draft.trim())return $('#im-player').focus();
    if(!person){configure();notify(t('請先選一位演員，或使用手寫一輪。'));return;}
    const revision=['tone','rewrite','expand'].includes(operation),source=revision?current().text:'';
    const basis=operation==='rewrite'&&current().before?current().before:scene;
    const parent=revision?current().parent:log.head;
    const input=operation==='reply'?draft.trim():operation==='tone'?(window.prompt(t('只改口吻'), '')??null):'';
    if(input===null)return;
    const history=path(log,parent).filter(n=>n.kind!=='setup').map(({who,text,state})=>({who,text,time:state.time}));
    const retrieved=recall({lines:history.slice(0,-12),book,query:input||source||history.at(-1)?.text||scene.title,limit:1800});
    const data=dialog('即時對戲',h`<p>${t('正在查詢模型…')}</p>`,'review');
    const signal=data.controller.signal,gen=epoch;
    const valid=()=>ok()&&modal()===data&&gen===epoch&&!signal.aborted;
    let preview;
    try{preview=await proposal(W,person,signal);}
    catch(err){if(valid())throw err;return;}
    if(!valid())return;
    const opts={W,p:person,preview,signal,current:valid,settings:{...settings,locale:settings.language==='auto'?lang():settings.language},history,input,operation,source,
      scene:{...basis,role:basis.role||person.name,notes:[basis.notes,retrieved].filter(Boolean).join('\n')}};
    Object.assign(data,{opts,parent,player:operation==='reply'?input:''});
    review(data);
  }
  function review(data){
    const {opts}=data;
    const r=opts.preview.route;
    const payload=JSON.parse(turnContent(opts).prompt);
    const {scene:stageInfo}=payload;
    panel('即時對戲',h`<b>${person.name} · ${r.provider} · ${r.model}</b>
      ${r.fallback&&h`<p class="bad">${t('角色綁定的模型無法使用。這次會改用上方服務。')}</p>`}
      <p>${t(r.mode==='official'?'使用餘溫官方額度，依生成任務計費。':'由你設定的供應商計費，不扣虹幣。')}</p>
      <p>${t('本次送出的場景、前情、世界書摘錄與輸入')}</p>
      <div class="im-review">
        <b>${stageInfo.title} · ${stageInfo.role}</b>
        <small>${[stageInfo.time,stageInfo.relationship,stageInfo.player].filter(Boolean).join(' · ')}</small>
        ${stageInfo.part&&h`<p>${stageInfo.part}</p>`}
        ${stageInfo.style&&h`<p>${stageInfo.style}</p>`}
        ${stageInfo.notes&&h`<p>${stageInfo.notes}</p>`}
        ${payload.history.length>0&&h`<details><summary>${t('本次演出紀錄')} · ${payload.history.length}</summary>
          ${payload.history.map(line=>h`<p><b>${line.who}　${line.time}</b><br>${line.text}</p>`)}</details>`}
        ${payload.source&&h`<p>${payload.source}</p>`}
        ${payload.input&&h`<p>${payload.input}</p>`}
        <details><summary>JSON</summary><pre>${JSON.stringify(payload,null,2)}</pre></details>
      </div>
      ${opts.preview.excerpt&&btn('style',opts.style?'移除角色設定摘錄':'帶入角色設定摘錄','soft')}
      <small>${t('生成後仍需確認才會放進劇本。中途取消不會退回已用額度。')}</small>
      ${btn('generate','確認並生成一次','primary')}`,data);
  }
  async function generate(data){
    if(!data?.opts?.current()||data.used)return;
    data.used=true;
    panel('即時對戲',h`<p>${t('正在生成，取消後不會套用台詞。')}</p>`,data);
    let result;
    try{result=await writeTurn(data.opts);}
    catch(err){if(data.opts.current())throw err;return;}
    if(!data.opts.current())return;
    const {operation}=data.opts;
    const before=['expand','rewrite','tone'].includes(operation)?current().before||scene:scene;
    const preserve=['expand','tone'].includes(operation);
    data.entry={kind:'actor',who:scene.role||person.name,text:result.text,before,
      choices:preserve?current().choices:result.choices,
      state:preserve?scene:{...before,feeling:result.feeling,set:result.set,
        title:result.set!==before.set?t(sets[D.sets.indexOf(result.set)]):before.title}};
    if(!preserve&&Number.isInteger(result.trust))data.trustChange=result;
    let offset=0;
    panel('預覽草稿',h`<p>${t('可採用整段，或點一句停在這裡。')}</p>
      ${data.trustChange&&h`<label class="im-permit"><input type="checkbox" id="im-trust">
        <span>${t('整段採用時調整信任度')} · ${before.trust} → ${result.trust}<br>${result.reason}</span></label>`}
      <div class="im-list">${sentences(result.text).map(line=>btn('accept',line,'',offset+=line.length))}</div>
      ${btn('accept','採用整段','primary',result.text.length)}`,data);
  }
  async function act(cmd,el){
    const k=Number(el.dataset.id),data=modal();
    switch(cmd){
      case 'settings':return configure();
      case 'apply':return apply();
      case 'forget':book=null;$('#im-book').value='';el.previousElementSibling?.remove();el.remove();return;
      case 'wardrobe':return wardrobe.open(panel,close,modal,render);
      case 'wide':$('#studio').classList.toggle('im-wide-view');return;
      case 'ooc':return inputPanel(true);
      case 'manual':return inputPanel(false);
      case 'note':scene={...scene,notes:$('#im-note').value.trim()};saveSetup();close();render();return;
      case 'add':{
        const text=$('#im-note').value.trim();
        if(!text)return;
        accept({entry:{kind:'actor',text,state:scene,before:scene,who:scene.role||t('角色'),choices:[]},parent:log.head,player:draft.trim()});return;
      }
      case 'history':return history();
      case 'branch':if(k===log.head)return close();if(!confirm(t('切換分支？未送出的文字將清除。')))return;return resume(k);
      case 'save':
        if(!owner)throw Error('bad_scene');
        if(!current())saveSetup();
        if(storedAt()!==stored)throw Error('position_changed');
        if(stored&&!confirm(t('要取代這個書籤嗎？')))return;
        localStorage.setItem(slotKey(),JSON.stringify(log));stored=storedAt();dirty=false;
        close();notify(t('劇本已儲存。'));return;
      case 'load':{
        if(!owner||!stored||!confirm(t('讀取將取代目前對戲，尚未存檔的修改會遺失。')))return;
        if(storedAt()!==stored)throw Error('position_changed');
        const next=loadStory(stored);
        if(next.head<0)throw Error('bad_scene');
        log=next;person=null;uri='';book=null;wardrobe.clear();visual=D.visual('live');
        resume(log.head);dirty=false;return;
      }
      case 'delete':
        if(!owner||storedAt()!==stored)throw Error('position_changed');
        if(confirm(t('刪除本機存檔與其中的分支？'))){localStorage.removeItem(slotKey());stored='';history();}return;
      case 'cut':return split(k);
      case 'fork':if(draft&&!confirm(t('切換分支？未送出的文字將清除。')))return;fork(log,data.index,k);return resume(log.head);
      case 'reply':case 'continue':case 'tone':case 'rewrite':case 'expand':return request(cmd);
      case 'style':
        if(!data?.opts?.current()||data.used)return;
        data.opts.style=data.opts.style?'':data.opts.preview.excerpt;
        return review(data);
      case 'generate':return generate(data);
      case 'accept':
        if(data.opts.current())accept(data,k);return;
      case 'choice':draft=el.textContent;$('#im-player').value=draft;$('#im-player').focus();return;
      case 'replay':replay=0;return render();
      case 'back':replay=null;return render();
      case 'prev':--replay;return render();
      case 'next':++replay;return render();
      case 'speak':{
        const n=entriesForDisplay().at(replay??-1);
        return stage.speak(n.text,uri,person);
      }
      case 'stop':stage.stop();return;
      case 'sound':await track.toggle(visual.sound);el.textContent=t(track.playing?'關閉環境聲':'播放環境聲');return;
      case 'exports':
        return dialog('匯出紀錄',h`<div class="row">${btn('txt','另存文字')}${btn('png','儲存長圖')}${btn('movie','錄製影片')}</div>
          <p>${t('只匯出目前分支的台詞和場景。劇本檔可匯回分鏡劇場編輯。')}</p>
          <div class="row">${btn('script','另存劇本')}${btn('novel','匯出離線小說','primary')}</div>`,'exports');
      case 'script':case 'novel':{
        const script=adapt(log,scene.title);
        if(cmd==='script')return exportScript(scene.title,script);
        const directions=script.scenes.map(sc=>({...visual,id:sc.id,art:null,figures:script.roles.map((r,i)=>({role:r.id,figure:D.figures[i%D.figures.length]}))}));
        return publish({title:scene.title,script,visual:directions});
      }
      case 'txt':case 'png':return capture(scene.title,lines(),cmd,()=>ok()&&modal()===data);
      case 'movie':return record(scene.title,lines());
    }
  }
  function click(e){
    const el=e.target.closest('[data-turn]');
    if(!el||!ok())return;
    e.stopPropagation();notify();
    const gen=epoch;
    act(el.dataset.turn,el).catch(err=>{
      if(!ok()||gen!==epoch||err.name==='AbortError')return;
      if(err.name==='QuotaExceededError')notify(message('scratch'),true);
      else if(err.message==='bad_book')notify(t('請選擇 UTF-8 的 TXT 檔案。'),true);
      else notify(message(err?.data?.error||err.message||'ai_error'),true);
    });
  }
  function input(e){
    if(e.target.id==='im-player')draft=e.target.value;
    if(e.target.id==='im-voice')uri=e.target.value;
  }
  desk.addEventListener('click',click);sheet.addEventListener('click',click);desk.addEventListener('input',input);
  let rosterVersion=0;
  async function invalidate(){
    const version=++rosterVersion;
    stop();wardrobe.clear();person=null;uri='';roster=[];render();
    try{
      const fresh=await W.api('/api/core/stage/actors');
      if(version===rosterVersion&&W.draftOwner()===owner)roster=fresh;
    }catch{}
    if(ok()&&version===rosterVersion)notify(message('forbidden'),true);
  }
  return {open,render,pause:stop,invalidate,leave(){
    if((dirty||draft)&&!confirm(t('離開對戲？未儲存的內容將遺失。')))return;
    exit();
  },destroy(){
    ++rosterVersion;clear();$('#studio').classList.remove('im-wide-view');
    desk.removeEventListener('click',click);sheet.removeEventListener('click',click);desk.removeEventListener('input',input);
  }};
}
