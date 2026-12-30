import { html,useLayoutEffect,useMemo,useRef,useState } from '../../core/lib.mjs';
import { Page,Btn,IconBtn,Icon,Area,Select,Field,toast,confirm,pickFiles,download,copyText } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { areaOf,readState } from '../../core/privacy.mjs';
import { settings } from '../../core/settings.mjs';
import { canListen,listen,localReady,canSpeak,speak,stopSpeak,speaking } from '../../core/speech.mjs';
import { pickProvider } from '../../ai/providers.mjs';
import { readFile } from '../chat/files.mjs';
import { consent } from '../chat/media.mjs';
import { receive } from './draft.mjs';
import { isOn } from '../../core/registry.mjs';
import { makeCards } from '../cards/bridge.mjs';
import { glossary,exactTerms,assemble,splitSource,languages,languageTag,nameOf } from './text.mjs';
import { localTranslate,translateWithModel } from './run.mjs';
import { asTMX,asCSV,readPairs } from './pairs.mjs';

const modes=[{v:'ai',label:'文字模型'},{v:'device',label:'裝置翻譯'},{v:'manual',label:'手動與術語表'}];
const sources=[{v:'auto',label:'自動辨識'},...languages];
const styles=['自然日常','正式書面','精簡字幕','保留原文語氣','課堂筆記'];
const fail=e=>{if(e.name!=='AbortError')toast(e.message||'操作沒有完成。',{tone:'warn'});};
const clearSpeech=()=>{if(speaking.peek()?.id==='translate')stopSpeak();};
const blocksFor=async text=>{
  const {newBlock}=await import('../../fmt/blocks.mjs');
  return text.split('\n').map(content=>newBlock('paragraph',{content}));
};
function Exports({doc,values,from,to,title,disabled}){
  const pane=usePane(),[mode,choose]=useState('parallel');
  const name=(title||nameOf(to)+'對照').replace(/[/\\?*:|"<>]/g,'_').replace(/\.\w{1,6}$/,'').slice(0,100);
  const text=()=>assemble(doc,values,mode==='parallel');
  const save=async action=>{
    if(disabled)return;
    try{
      const pairs=doc.blocks.map(b=>[b.source,values[b.id]]);
      if(action==='csv')return download(asCSV(pairs),name+'.csv','text/csv;charset=utf-8');
      if(action==='tmx')return download(asTMX(pairs,from,to),name+'.tmx','application/xml');
      if(action==='copy'){await copyText(text());return toast('已複製文字');}
      const ext=/\.(srt|vtt|md|markdown)$/i.exec(title)?.[1]||'txt';
      if(action==='txt')return download(text(),name+'-'+to+'.'+ext,'text/plain;charset=utf-8');
      const blocks=await blocksFor(text());
      if(action==='docx'){
        const {blocksToDocx}=await import('../../fmt/docx.mjs');
        return download(blocksToDocx({title:name,blocks}),name+'.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      }
      const {makeNote}=await import('../notes/data.mjs');
      const note=makeNote({title:name+' · '+nameOf(to),blocks,tags:['翻譯']});
      toast('已存成筆記',{undo:true,action:{label:'打開',run:()=>pane.go('#/notes/'+note.id)}});
    }catch(e){fail(e);}
  };
  return html`<div class="tx-export">
    <${Field} row label="輸出格式"><${Select} size="s" label="輸出格式" value=${mode} onChange=${choose}
      options=${[{v:'parallel',label:'逐段雙語對照'},{v:'only',label:'只要譯文'}]}/></${Field}>
    <div class="tx-buttons">${[['copy','複製'],['note','存成筆記'],['txt',/\.(srt|vtt)$/i.test(title)?'下載字幕':'下載文字'],['docx','Word'],['csv','對照 CSV'],['tmx','詞庫 TMX']].map(([id,label])=>
      html`<${Btn} key=${id} size="s" disabled=${disabled} onClick=${()=>save(id)}>${label}</${Btn}>`)}
    </div>
  </div>`;
}

export default function TranslatorPage({query}){
  const [seed]=useState(()=>query.draft&&receive(query.draft)),pane=usePane(),[raw,write]=useState(seed?.text||''),[file,label]=useState(seed?.title||'');
  const [from,source]=useState('auto'),[to,target]=useState('zh-Hant'),[style,tone]=useState(styles[0]);
  const provider=pickProvider('write'),[way,setWay]=useState(()=>provider?'ai':globalThis.Translator?'device':'manual');
  const [terms,edit]=useState(''),[task,phase]=useState(''),[values,put]=useState({}),[ready,opened]=useState(false);
  const [limit,more]=useState(20),[issue,explain]=useState('');
  const cancel=useRef(),mic=useRef(),alive=useRef(true);
  const stop=()=>{
    cancel.current?.abort();
    if(mic.current){
      mic.current.ctl.abort();mic.current=null;
      if(alive.current)phase('');
    }
    clearSpeech();
  };
  useLayoutEffect(()=>{
    alive.current=true;
    // 取得聽寫能力或等待確認的階段也算收音工作。一般文字翻譯可繼續。
    const hidden=()=>{if(document.hidden&&mic.current)stop();};
    window.addEventListener('pagehide',stop);
    document.addEventListener('visibilitychange',hidden);
    return ()=>{
      alive.current=false;
      document.removeEventListener('visibilitychange',hidden);
      window.removeEventListener('pagehide',stop);
      stop();
    };
  },[]);
  const doc=useMemo(()=>{
    try{return splitSource(raw);}catch(e){return {blocks:[],why:raw.trim()?e.message:''};}
  },[raw]);
  const busy=!!task, filled=doc.blocks.filter(r=>values[r.id]?.trim()).length,complete=filled&&filled===doc.blocks.length;
  const clear=()=>{put({});opened(false);more(20);explain('');clearSpeech();};
  const setText=(t,name='')=>{clear();write(t);label(name);};
  const update=x=>{if(alive.current)put(v=>({...v,...x}));};
  async function run(){
    if(busy||!doc.blocks.length)return;
    const ctr=new AbortController();cancel.current=ctr;explain('');
    try{
      const words=glossary(terms),seen={...values};
      for(const [k,v] of Object.entries(exactTerms(doc.blocks,words)))if(!seen[k]?.trim())seen[k]=v;
      put(seen);opened(true);
      const rows=doc.blocks.filter(r=>!seen[r.id]?.trim());
      if(!rows.length||way==='manual')return;
      if(from===to)throw Error('原文和譯文語言相同，請先切換。');
      phase('翻譯中');
      const args={rows,from,to,style,signal:ctr.signal,update,terms:words};
      if(way==='device')await localTranslate(args);else await translateWithModel(args);
    }catch(e){if(!ctr.signal.aborted)explain(e.message);}
    finally{if(ctr===cancel.current){cancel.current=null;phase('');}}
  }
  async function load(mode){
    const [f]=await pickFiles({accept:mode==='terms'?'.csv,.tsv,.tmx,.txt':mode==='image'?'image/*':mode==='audio'?'audio/*':'.txt,.md,.markdown,.srt,.vtt,.pdf,.docx,.csv,.tsv,.html'});
    if(!f||busy||!alive.current)return;
    phase('讀取中');explain('');
    try{
      if(mode==='terms'){
        if(f.size>1000000)throw Error('術語檔請小於 1 MB。');
        const pairs=readPairs(await f.text(),from,to);
        edit([terms,pairs].filter(Boolean).join('\n'));return;
      }
      if(raw.trim()&&!await confirm({title:'換成新檔案？',text:'目前原文和未儲存的譯文會一起清除。',ok:'換成新檔案'}))return;
      if(f.size>25*1024*1024)throw Error('檔案太大，請分段後再試。');
      if(mode==='image'){
        const {scanImage}=await import('../../ai/scan.mjs');
        const text=await scanImage('逐行轉錄圖片和手寫文字，保留原文語言。不清楚的內容請標明。',{file:f,json:false});
        if(alive.current&&text)setText(text,f.name);return;
      }
      const input=await readFile(f,async(...args)=>{
        if(readState(areaOf('know'))==='off')throw Error('尚未授權 AI 處理錄音。');
        return alive.current&&consent(...args);
      },()=>alive.current&&isOn('translate'));
      if(alive.current&&input)setText(input.text,input.name);
    }catch(e){explain(e.message);}
    finally{phase('');}
  }
  async function discard(){
    if(busy)return false;
    if(filled&&!await confirm({title:'清除目前的譯文？',text:'原文與術語表會保留。需要留存譯文時，請先複製或下載。',ok:'清除譯文'}))return false;
    if(!alive.current)return false;
    clear();return true;
  }
  async function dictate(){
    if(mic.current){
      if(mic.current.input)mic.current.input.stop();
      else stop();
      return;
    }
    if(busy||filled)return;
    clearSpeech();
    const job={ctl:new AbortController()},live=()=>alive.current&&mic.current===job;
    const lang=languageTag(from==='auto'?'zh-Hant':from);
    mic.current=job;
    phase('準備聽寫');explain('');
    try{
      // 能離線時只允許這一次使用裝置辨識。若能力後來改變，不可在未確認時退回線上服務。
      const local=await localReady(lang);
      if(!live())return;
      if(!local){
        if(settings.peek('ai.localOnly',false))throw new Error('目前是純本機模式，這台裝置無法離線聽寫。可以改用鍵盤輸入。');
        if(!await confirm({title:'使用瀏覽器語音辨識？',text:'系統可能將語音傳至語音服務。會附加在原文後。',ok:'開始說話'})||!live())return;
      }
      job.input=await listen({who:'translate',lang,localOnly:local,signal:job.ctl.signal});
      if(live())phase('聆聽中');
      const speech=await job.input.done;
      if(live()&&speech?.trim())setText([raw,speech].filter(Boolean).join('\n'),file);
    }catch(e){if(live()&&e.name!=='AbortError')explain(e.message);}
    finally{if(live()){mic.current=null;phase('');}}
  }
  function read(text){
    if(speaking.value?.id==='translate')return clearSpeech();
    speak(text,{id:'translate',lang:languageTag(to)}).catch(fail);
  }
  const change=async v=>{if(v!==to&&await discard())target(v);};
  const turn=async()=>{
    if(!complete||from==='auto'||from===to||busy)return;
    if(!await confirm({title:'互換語言與內容？',text:'會用譯文作為新原文，原本的文字和術語會留在對照中。',ok:'互換'}))return;
    if(!alive.current)return;
    const next=assemble(doc,values);
    try{
      const reversed=splitSource(next);
      if(reversed.blocks.length!==doc.blocks.length||reversed.blocks.some((b,i)=>b.source!==values[i].trim()))
        throw Error('這份文件的段落格式無法直接互換，請先儲存對照。');
      const words=glossary(terms).map(([a,b])=>b+'\t'+a).join('\n');
      glossary(words);
      setText(next,file);source(to);target(from);edit(words);opened(true);
      put(Object.fromEntries(doc.blocks.map(r=>[r.id,r.source])));
    }catch(e){explain(e.message);}
  };
  const state=[file,raw.length+' 字',doc.blocks.length+' 段'].filter(Boolean).join(' · ');
  return html`<${Page} class="tx-page" title="翻譯助手" actions=${html`<${Btn} size="s" kind="plain" icon="sliders-horizontal" onClick=${()=>pane.go('#/agents/keys')}>模型</${Btn}>`}>
    <div class="tx-columns">
      <section class="tx-box">
        <div class="tx-pair">
          <${Select} label="原文語言" disabled=${busy} value=${from} options=${sources} onChange=${source}/>
          <${IconBtn} label="互換語言與內容" n="arrow-left-right" disabled=${!complete||from==='auto'||from===to||busy} onClick=${turn}/>
          <${Select} label="翻譯語言" disabled=${busy} value=${to} options=${languages} onChange=${change}/>
        </div>
        <${Area} value=${raw} rows=${7} disabled=${busy} readOnly=${!!filled} aria-label="翻譯原文" onInput=${x=>setText(x,file)} placeholder="輸入原文，或加入文件、字幕、照片或錄音…"/>
        <small class="cz-dim">${state}</small>
        ${!!filled&&html`<div class="tx-buttons"><${Btn} size="s" disabled=${busy} onClick=${discard}>重新編輯原文</${Btn}><small>會清除譯文</small></div>`}
        <div class="tx-buttons">
          ${[['file','文件與字幕','file-text'],['image','照片','camera'],['audio','錄音檔','headphones']].map(([v,t,icon])=>html`
            <${Btn} key=${v} icon=${icon} size="s" disabled=${busy} onClick=${()=>load(v)}>${t}</${Btn}>`)}
          ${canListen()&&html`<${Btn} size="s" icon="mic" disabled=${!!filled||busy&&!mic.current} onClick=${dictate}>${task==='聆聽中'?'說完了':mic.current?'取消聽寫':'語音輸入'}</${Btn}>`}
        </div>
        <${Field} row label="翻譯方式"><${Select} label="翻譯方式" size="s" options=${modes} value=${way} disabled=${busy} onChange=${setWay}/></${Field}>
        ${way==='ai'&&html`<${Field} row label="語氣"><${Select} label="譯文語氣" size="s" value=${style} options=${styles} disabled=${busy} onChange=${tone}/></${Field}>`}
        <details><summary>術語表</summary>
          <p>每行填「原文 = 譯文」。整段相同時會直接帶入。模型只會收到符合的術語。</p>
          <${Area} aria-label="術語表" rows=${4} disabled=${busy} value=${terms} onInput=${edit}/>
          <${Btn} size="s" icon="upload" disabled=${busy} onClick=${()=>load('terms')}>匯入 CSV 或 TMX</${Btn}>
          ${isOn('cards')&&terms.trim()&&html`<${Btn} size="s" icon="cards-three" disabled=${busy} onClick=${()=>makeCards({glossary:()=>glossary(terms)})}>術語製卡</${Btn}>`}
        </details>
        <p class="cz-dim">${way==='ai'?(provider?'使用 '+provider.name+'，送出前會再確認。':'請設定文字模型，或使用手動對照。'):
          way==='device'?'需要瀏覽器提供這組語言。翻譯時文字保留在裝置上。':'手動填寫譯文，或從術語表帶入相符段落。'}離開前請先儲存。</p>
        ${(issue||doc.why)&&html`<p class="tx-warn" role="alert">${issue||doc.why}</p>`}
        <div class="tx-buttons">
          <${Btn} kind="primary" disabled=${busy||!doc.blocks.length||!!complete} onClick=${run}>
            ${busy?task:way==='manual'?'建立對照':filled?'繼續翻譯':'開始翻譯'}</${Btn}>
          ${(task==='翻譯中'||task==='聆聽中')&&html`<${Btn} onClick=${stop}>停止</${Btn}>`}
          ${!busy&&ready&&html`<${Btn} kind="plain" onClick=${discard}>清空譯文</${Btn}>`}
        </div>
      </section>
      <section class="tx-box">
        <header><h2>雙語對照</h2>${ready&&html`<small role="status">已完成 ${filled} / ${doc.blocks.length} 段</small>`}</header>
        ${!ready?html`<div class="tx-start"><${Icon} n="translate"/><p>每段譯文都可以修改。</p><small>字幕會保留時間碼，完成後可另存雙語檔或筆記。</small></div>`:html`
          <${Exports} doc=${doc} values=${values} from=${from} to=${to} title=${file} disabled=${!complete||busy}/>
          ${doc.blocks.slice(0,limit).map(({id,source})=>html`<article key=${id}>
            <header><small>${id+1}</small>${canSpeak()&&values[id]&&html`<${IconBtn} size="s" label=${speaking.value?.id==='translate'?'停止朗讀':'朗讀譯文 '+(id+1)} n="volume-2" onClick=${()=>read(values[id])}/>`}</header>
            <p dir="auto">${source}</p>
            <${Area} value=${values[id]||''} rows=${Math.min(7,Math.ceil((values[id]||'').length/32)+1)} disabled=${busy}
              aria-label=${'譯文 '+(id+1)} dir="auto" onInput=${x=>update({[id]:x})}/>
          </article>`)}
          ${limit<doc.blocks.length&&html`<${Btn} onClick=${()=>more(limit+20)}>顯示更多</${Btn}>`}
        `}
      </section>
    </div>
  </${Page}>`;
}
