// Public, authored transcripts only. A user's own script, file names, marks,
// location, URL parameters and profile never enter this index or a link.
import {storyById,storyList} from './letters.mjs';

// Character variants in the three scripts, including 臺/台. Collapse both
// scripts to the same form rather than importing a locale engine offline.
const spelling=new Map((
  '線线 郵邮 車车 訊讯 號号 響响 聲声 裡里 裏里 頭头 著着 濕湿 寫写 個个 給给 點点 帶带 長长 魚鱼 門门 開开 時时 灘滩 幾几 貝贝 殼壳 '+
  '聽听 見见 條条 從从 遠远 說说 這这 藍蓝 會会 頂顶 遲迟 風风 紙纸 飛飞 機机 箏筝 過过 軌轨 氣气 員员 嗎吗 邊边 撿捡 們们 預预 報报 麼么 連连 還还 沒没 漬渍 '+
  '鐘钟 襪袜 動动 夾夹 試试 來来 幫帮 兩两 鹹咸 紅红 別别 雲云 層层 誰谁 摺折 張张 乾干 記记 頁页 種种 書书 籤签 簽签 電电 剛刚 單单 進进 話话 鈴铃 館馆 圖图 '+
  '請请 問问 櫃柜 檯台 臺台 讓让 蓋盖 對对 節节 漸渐 輪轮 經经 轉转 後后 間间 該该 壺壶 發发 錄录 駛驶 廣广 歡欢 樣样 輕轻'
).split(' ').map(pair=>[...pair]));
function fold(raw){
  const letters=raw.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{S}\p{Z}\p{C}\s]/gu,'');
  return [...letters].map(c=>spelling.get(c)||c).join('');
}
export function episodeCues(id){
  const story=storyById(id);
  if(!story)return [];
  const {chapters,cues}=story;
  return cues.map((cue,index)=>{
    const part=chapters.reduce((last,c,i)=>cue.from>=c.from?i:last,0);
    const role=cue.role||'旁白';
    const line=cue.role?cue.text.slice(cue.role.length+1):cue.text;
    const chapter=chapters[part].name;
    const music=story.music[part];
    return {id,index,from:cue.from,line,role,part,story,chapter,music,
      phrase:fold(role+line),metadata:[story.title,chapter,music].map(fold)};
  });
}
export function findCues(rows,text='',who='',scope=''){
  const words=String(text).slice(0,100).trim();
  const terms=words.split(/\s+/u).map(fold).filter(Boolean);
  if(words&&!terms.length)return [];
  // An explicit speaker wins. With no speaker filter, a leading complete
  // role plus another term means "spoken by" rather than "mentioned by".
  const speaker=who||(terms.length>1&&rows.find(r=>fold(r.role)===terms[0])?.role);
  if(!who&&speaker)terms.shift();
  const allowed=rows.filter(r=>(!scope||scope===r.id)&&(!speaker||speaker===r.role));
  const matches=allowed.filter(r=>terms.every(word=>r.phrase.includes(word)));
  if(matches.length||!terms.length||speaker)return matches;
  // A title such as 三點，山頂有海 should not cause a query for 海
  // to return every line in that episode. Fall back to one entry per
  // matching chapter only when there are no spoken or sound cues.
  const seen=new Set(),chapters=[];
  for(const row of allowed){
    const key=row.id+'-'+row.part;
    if(seen.has(key)||!terms.every(w=>row.metadata.some(m=>m.includes(w))))continue;
    seen.add(key);chapters.push({...row,chapterMatch:true});
  }
  return chapters;
}
export function publicCue(id,index){
  const story=storyById(id);
  if(!story||!Number.isInteger(index)||!story.cues[index])return '';
  return 'https://watermelon0307.github.io/docs/'+story.slug+'.html#cue='+(index+1);
}
export function parseCue(id,hash){
  const m=typeof hash==='string'&&/^#cue=([1-9]\d{0,3})$/.exec(hash);
  const i=m?Number(m[1])-1:-1;
  return storyById(id)?.cues[i]?i:null;
}
const indexClock=n=>Math.floor(n/60000)+':'+String(Math.floor(n/1000)%60).padStart(2,'0');
const perPage=4;
export function mountCueIndex(box,{id,on,visible,locate,position,multiple}){
  const current=storyById(id);
  const list=multiple?storyList():[current];
  const count=list.reduce((total,e)=>total+e.cues.length,0);
  box.innerHTML=`<summary><span>找台詞與音效</span><small></small></summary>
    <div class="af-query" hidden>
      <label class="af-field">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="10" cy="10" r="6.7"/><path d="m15 15 6 6" stroke-linecap="round"/>
        </svg>
        <input type="search" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="100" enterkeyhint="search"
          aria-label="找台詞、音效、章節或配樂" placeholder="搜尋台詞、音效或章名">
      </label>
      <div class="af-choose">
        <select aria-label="搜尋集數" data-level></select>
        <select aria-label="說話人或音效" data-speaker></select>
      </div>
      <div class="af-locator">
        <button type="button" data-position-link>複製目前這句的連結</button>
        <button type="button" data-reset-find>清除</button>
      </div>
      <small>${multiple?'試試「郵差 海」，找郵差說到海的地方。':'單檔只找這一集。'}點結果會暫停並定位，按「從這句聽」開始播放。搜尋詞不會存檔。</small>
      <div role="status" class="af-outcome"></div>
      <div class="af-hits"></div>
      <div class="af-turns" hidden>
        <button type="button" data-earlier>上一頁</button>
        <small></small>
        <button type="button" data-later>下一頁</button>
      </div>
    </div>`;
  const get=s=>box.querySelector(s);
  const summary=get('summary'),panel=get('.af-query'),input=get('input'),level=get('[data-level]'),who=get('[data-speaker]');
  const info=get('.af-outcome'),results=get('.af-hits'),pager=get('.af-turns'),prev=get('[data-earlier]'),next=get('[data-later]');
  get('summary small').textContent=multiple?list.length+' 集 · '+count+' 段':count+' 段';
  level.hidden=!multiple;
  let rows,found=[],page=0,ticket=0,feedback;
  function clearLink(){
    ++ticket;
    feedback?.remove();
    feedback=null;
  }
  function short(row){
    return row.story.no+' · '+row.story.title+'　'+indexClock(row.from);
  }
  async function copy(row,anchor){
    if(!row||!visible()||!box.open)return;
    const url=publicCue(row.id,row.index);
    if(!url)return;
    clearLink();
    const task=ticket;
    const result=feedback=document.createElement('div');
    result.className='af-link';
    result.setAttribute('role','status');
    result.textContent='正在複製…';
    anchor.after(result);
    try{
      await navigator.clipboard.writeText(url);
      if(!visible()||task!==ticket)return;
      result.textContent='已複製第 '+(row.index+1)+' 句的公開連結。'+short(row);
    }catch{
      if(!visible()||task!==ticket)return;
      result.textContent='請長按複製第 '+(row.index+1)+' 句的公開連結。';
      const field=document.createElement('input');
      field.readOnly=true;
      field.setAttribute('aria-label','公開字幕連結');
      field.value=url;
      result.append(field);
      field.focus({preventScroll:true});
      field.select();
    }
    if(visible()&&task===ticket&&result.isConnected)result.scrollIntoView({block:'nearest'});
  }
  function draw(scroll){
    clearLink();
    const start=page*perPage,end=Math.min(found.length,start+perPage);
    results.replaceChildren();
    const summary=found[0]?.chapterMatch?'沒有原句符合。找到 '+found.length+' 個章節':'共 '+found.length+' 段';
    info.textContent=found.length?summary+'　·　顯示 '+(start+1)+'–'+end:
      '找不到符合的段落。試試較短的詞，或換一位說話人。';
    for(const row of found.slice(start,end)){
      const div=document.createElement('div');
      div.className='af-result';
      const seek=document.createElement('button'),link=document.createElement('button');
      seek.type=link.type='button';
      seek.dataset.locate=row.id+'-'+row.index;
      link.dataset.cueLink=seek.dataset.locate;
      const title=document.createElement('small'),body=document.createElement('span');
      title.textContent=short(row);
      body.textContent=row.chapterMatch?row.chapter+'　♪ '+row.music:row.role+'　'+row.line;
      seek.append(title,body);
      seek.setAttribute('aria-label','定位至 '+title.textContent+' '+body.textContent);
      link.textContent='複製連結';
      link.setAttribute('aria-label','複製 '+title.textContent+' 第 '+(row.index+1)+' 句的公開連結');
      // These buttons live only for one page. Avoid retaining old fragments
      // on a long-lived AbortSignal with each keystroke.
      seek.onclick=()=>{
        if(!visible()||!box.open)return;
        box.open=false;
        locate(row.id,row.index);
      };
      link.onclick=()=>copy(row,div);
      div.append(seek,link);results.append(div);
    }
    pager.hidden=found.length<=perPage;
    prev.disabled=page===0;next.disabled=end>=found.length;
    pager.querySelector('small').textContent=(page+1)+' / '+Math.ceil(found.length/perPage);
    if(scroll){
      info.scrollIntoView({block:'nearest'});
      results.querySelector('button')?.focus({preventScroll:true});
    }
  }
  function search(){
    if(!box.open||!rows)return;
    page=0;found=findCues(rows,input.value,who.value,level.value);
    draw(false);
  }
  function reset(){
    input.value='';who.value='';level.value=multiple?'':id;search();
  }
  function close(){
    clearLink();
    box.open=false;
    panel.hidden=true;
    input.value='';who.value='';level.value=multiple?'':id;found=[];page=0;
    results.replaceChildren();info.textContent='';
  }
  on(box,'toggle',()=>{
    if(!box.open){close();return;}
    if(!rows){
      rows=list.flatMap(e=>episodeCues(e.id));
      if(multiple)level.add(new Option('全部集數',''));
      for(const e of list)level.add(new Option('第 '+Number(e.no)+' 集',e.id));
      who.add(new Option('全部聲音',''));
      for(const name of new Set(rows.map(r=>r.role)))who.add(new Option(name,name));
    }
    panel.hidden=false;
    reset();
  });
  on(input,'input',search);on(who,'change',search);on(level,'change',search);
  on(input,'keydown',e=>{
    if(e.isComposing)return;
    if(e.key==='Enter'){e.preventDefault();results.querySelector('button')?.focus();}
    else if(e.key==='Escape'&&!input.value){e.preventDefault();close();summary.focus();}
  });
  on(get('[data-reset-find]'),'click',()=>{reset();input.focus();});
  on(prev,'click',()=>{if(page){page--;draw(true);}});
  on(next,'click',()=>{if((page+1)*perPage<found.length){page++;draw(true);}});
  on(get('[data-position-link]'),'click',()=>{
    const ms=position();
    const own=rows.filter(r=>r.id===id);
    const row=own.reduce((match,r)=>r.from<=ms?r:match,own[0]);
    copy(row,get('.af-locator'));
  });
  return {close};
}
