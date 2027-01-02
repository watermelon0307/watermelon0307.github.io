import {h} from '../shared/markup.mjs';
import {t,lang} from './strings.mjs';
import {backdrop} from './backdrop.mjs';
import {voices} from './media.mjs';
import {outlineTitle} from './outline.mjs';
import {workshop} from './story.mjs';

const sets={twilight:'暮色天台',coast:'海岬燈塔',station:'日落車站',library:'深夜書屋',sky:'星河山谷',plain:'素色舞台'};
const mood={neutral:'平常',happy:'開心',angry:'生氣',sad:'難過',surprised:'驚訝',shy:'害羞',relaxed:'放鬆',think:'思考'};
const exits={next:'接下一幕',end:'在此結局',choose:'分支選項'};
const errors={
  bad_scene:'場景設定無法辨識，請檢查小說格式。',bad_art:'照片無法使用，請重新選擇。',
  private_art:'匯入檔案不能指定私人照片。',bad_slot:'書籤位置已變更，請重新開啟劇本。',
  book_changed:'劇本與視覺小說設定不一致，請重新開啟或另存副本。',
  no_sound:'這台裝置目前無法播放環境聲。',bad_script:'無法辨識這份劇本。請選用餘溫劇場匯出的 JSON。',
  role_name:'請填寫舞台名，同一劇本的舞台名不能重複。',
  role_missing:'台詞使用了不存在的角色。',bad_cast:'同一位演員不能重複選用。',
  empty_scene:'每一幕都需要標題和台詞。',bad_choice:'分支至少要有兩個不同的選項，並指定要前往的場景。',
  unreachable:'有場景無法從第一幕抵達。請檢查順序與分支。',loop:'有分支會繞回原處。請讓每條路徑都能通往結局。',
  max_lines:'一份劇本最多 240 句台詞。',position_changed:'演出進度已變更。請返回書架重開劇本，或另存副本。',
  no_voice:'目前沒有可用的本機語音，或朗讀正忙。',lookMissing:'本機造型無法使用，已改用頭像或舞台名。',
  no_model:'請先在餘溫設定可使用的 AI 模型。',ai_empty:'模型回覆不完整，原台詞已保留。',
  ai_error:'未能取得草稿。請確認模型、連線與可用額度。',expired:'帳號已切換，請重新開啟。',
  local:'請從餘溫開啟分鏡劇場。',scratch:'分頁暫存空間不足。離開前請先儲存劇本。',
  saved:'劇本已儲存。',missing_cast:'部分角色已變更或不允許演出，目前只顯示舞台名。',
  forbidden:'角色或權限已變動，請重新選角。',unknown:'操作未完成，請重試。'
};
export function message(key) {
  if(key==='role_permission')return t(errors.forbidden);
  if (['bad_filename','name_conflict','too_large','missing_file','out_of_space','file_changed'].includes(key))
    return WarmthI18n.t('files.'+key);
  return t(errors[key]||errors.unknown);
}
export function button(op,text,cls='',key='') {
  return h`<button type="button" data-op="${op}" data-k="${key}" class="${cls}">${t(text)}</button>`;
}
const option=(v,x,label)=>v===x?h`<option selected value="${v}">${label}</option>`:h`<option value="${v}">${label}</option>`;
function select(k,value,options,caption,i='') {
  return h`<select data-key="${k}" data-i="${i}" aria-label="${t(caption)}">${options.map(([v,label])=>option(v,value,label))}</select>`;
}
const options=map=>Object.entries(map).map(([k,v])=>[k,t(v)]);
const input=(k,v,n,label,i='')=>h`<input data-key="${k}" data-i="${i}" maxlength="${n}" aria-label="${t(label)}"
  placeholder="${t(label)}" value="${v}" autocomplete="off">`;
const area=(k,v,n,label,i='')=>h`<textarea data-key="${k}" maxlength="${n}" data-i="${i}" rows="2"
  aria-label="${t(label)}" placeholder="${t(label)}">${v}</textarea>`;
const time=at=>new Intl.DateTimeFormat(lang(),{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}).format(at);
const n=i=>String(i+1).padStart(2,'0');
const sceneName=(s,i)=>n(i)+' · '+(s.title.trim()||t('未命名'));
const roleName=(r,i)=>r.name.trim()||t('角色')+' '+(i+1);
const point=row=>row.position.started&&!row.position.finished;
export function shelf({list,q,cursor,recover}) {
  return h`<section class="poster">
    ${backdrop('twilight','shelf')}<div class="fade"></div>
    <div class="bill"><small>STORY UNIVERSE</small><h2>${t('分鏡劇場')}</h2>
      <p>${t('選角、編排對白，讓故事有不只一種結局。')}</p>
      <div class="row">${button('room','即時對戲','bright')}${button('new','新劇本','glass')}${button('import','匯入劇本','glass')}</div>
    </div></section>
    ${recover&&h`<section class="strip"><b>${t('這個分頁有未儲存的草稿')}</b>
      <div class="row">${button('restore','取回草稿','primary')}${button('discard','捨棄','muted')}</div></section>`}
    <button type="button" class="sample" data-op="sample">
      <span class="stamp" aria-hidden="true">00</span>
      <span><small>${t('視覺小說範本')}</small><strong>${t('零號月台')}</strong><small>${t('5 幕、3 個結局。以新草稿開啟。')}</small></span>
      <span aria-hidden="true">→</span>
    </button>
    <section class="shelf">
      <div class="spread"><h2>${t('我的劇本')} · ${list.total}</h2><div class="row">${button('files','虛擬檔案','quiet')}</div></div>
      <p>${t('儲存在目前身分的虛擬檔案。可從那裡改名、移動、查詢版本與回收。')}</p>
      ${(list.total>0||q)&&h`<form id="search" class="row"><input name="q" type="search" maxlength="120"
        placeholder="${t('搜尋劇本')}" aria-label="${t('搜尋劇本')}" value="${q}"><button type="submit">${t('搜尋')}</button></form>`}
      ${!list.items.length&&h`<p class="empty">${q?t('找不到符合的劇本。'):t('還沒有劇本。可以先寫一段旁白，再加入角色。')}</p>`}
      ${list.items.map(item=>h`<button type="button" class="cover" data-op="open" data-k="${item.id}">
        <span class="seal" aria-hidden="true">${Array.from(item.title)[0]}</span>
        <span><b>${item.title}</b><small>v${item.rev}　${time(item.updated)}</small></span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button>`)}
      <div class="row">${cursor>0&&button('prev','上一頁')}${list.next!=null&&button('next','下一頁')}</div>
    </section>`;
}
function casting(state) {
  const {row,actors,closets}=state,roles=row.script.roles;
  const assignments=new Map(row.cast.map(p=>[p.role,p]));
  return h`<section class="stack">
    <p>${t('舞台名和角色設定會隨劇本匯出。實際選角及造型只供這個身分使用。')}</p>
    ${roles.map((r,i)=>{
      const p=assignments.get(r.id);
      const a=actors.filter(x=>x.id===p?.cid||!row.cast.some(v=>v.cid===x.id));
      const options=[['',t('不指定演員')],...a.map(x=>[x.id,x.name+' · '+x.no])];
      const looks=closets.get(p?.cid);
      const clothes=[['',t('頭像或舞台名')],...(looks||[]).map(x=>[x.id,x.name])];
      if(p?.look&&!clothes.some(([id])=>id===p.look))clothes.push([p.look,t('這台裝置沒有此造型')]);
      return h`<article class="sheet" data-part="${i}">
        <div class="spread"><strong>${t('角色')} ${n(i)}</strong>${button('cut-role','移除','quiet',i)}</div>
        <div class="pair">${input('name',r.name,32,'舞台名',i)}${select('cast',p?.cid||'',options,'選擇演員',i)}</div>
        ${area('part',r.part,220,'劇中身分、個性和關係',i)}
        ${p&&h`<div class="row">${select('look',p.look,clothes,'舞台造型',i)}${button('wardrobe','造型','soft',i)}</div>`}
      </article>`;
    })}
    ${roles.length<YWStage.max.roles&&button('add-role','加入角色','add')}
    <p>${t('最多 8 位。演出不會改動聊天記憶、通話形象或真實社交關係。')}</p>
  </section>`;
}
function order(prefix,i,length) {
  return h`<div class="row mini">
    ${i>0&&button('up-'+prefix,'上移','quiet',i)}
    ${i+1<length&&button('down-'+prefix,'下移','quiet',i)}
    ${length>1&&button('cut-'+prefix,'移除','quiet',i)}
  </div>`;
}
function storyboard({row,scene}) {
  const {roles,scenes}=row.script,s=scenes[scene],names=scenes.map((r,i)=>[r.id,sceneName(r,i)]);
  const who=[['',t('旁白')],...roles.map((r,i)=>[r.id,roleName(r,i)])];
  return h`<section class="stack">
    <div class="row">
      ${select('scene',s.id,names,'切換場景')}
      ${scenes.length<YWStage.max.scenes&&button('add-scene','加一幕','soft')}
    </div>
    <div class="still">${backdrop(s.set,'edit')}<span>SCENE ${n(scene)}</span></div>
    <article class="sheet">
      <div class="spread"><strong>${t('場景')} ${n(scene)}</strong>${order('scene',scene,scenes.length)}</div>
      ${input('title',s.title,60,'場景標題')}
      ${select('set',s.set,options(sets),'舞台背景')}
    </article>
    ${s.lines.map((l,i)=>h`<article class="sheet" data-cue="${i}">
      <div class="spread"><b>${t('台詞')} ${n(i)}</b>${order('cue',i,s.lines.length)}</div>
      <div class="pair">${select('role',l.role,who,'發言者',i)}${select('feeling',l.feeling,options(mood),'表情',i)}</div>
      ${area('text',l.text,600,'台詞或旁白',i)}
      ${row.cast.some(p=>p.role===l.role)&&button('ai','請演員試寫一句','soft',i)}
    </article>`)}
    ${s.lines.length<YWStage.max.lines&&scenes.reduce((a,x)=>a+x.lines.length,0)<YWStage.max.cues&&button('add-cue','加一句','add')}
    <article class="sheet">
      <b>${t('轉場')}</b>
      ${select('exit',s.exit,options(exits),'轉場')}
      ${s.exit==='choose'&&h`<p>${t('每個選項可前往另一幕。請讓所有場景都有路徑可達。')}</p>
      ${s.choices.map((c,i)=>h`<div class="stack choice">
        <div class="spread"><b>${t('選項')} ${i+1}</b>${s.choices.length>2&&button('cut-choice','移除','quiet',i)}</div>
        ${input('caption',c.caption,72,'選項文字',i)}
        ${select('to',c.to,[['',t('選擇場景')],...names.filter(([id])=>id!==s.id)],'目的場景',i)}
      </div>`)}
      ${s.choices.length<YWStage.max.choices&&button('add-choice','加入選項','add')}`}
      ${s.exit==='next'&&h`<p>${scene+1===scenes.length?t('最後一幕自動成為結局。'):sceneName(scenes[scene+1],scene+1)}</p>`}
    </article>
  </section>`;
}

export function editor(state) {
  const {row,tab}=state,{roles,scenes}=row.script,problem=YWStage.ready(row.script);
  return h`<section class="work">
    <div class="row">${input('project',row.title,100,'劇本名稱')}</div>
    <div class="spread mini"><small id="version">${status(state)}</small>
      ${button('copy','另存副本','quiet')}
      ${button('room','即時對戲','soft')}
      ${button('outline',outlineTitle(),'soft')}
      ${!problem&&button('publish','匯出離線小說','quiet')}
      ${button('export','匯出','quiet')}</div>
    ${row.detached&&h`<p class="bad">${message('book_changed')}</p>`}
    <div class="tabs">
      ${button('cast',t('選角')+' · '+roles.length,tab==='cast'?'active':'')}
      ${button('write',t('分鏡')+' · '+scenes.length,tab==='write'?'active':'')}
      ${button('novel','視覺小說',tab==='novel'?'active':'')}
      ${button('run','演出',tab==='run'?'active':'')}
    </div>
  </section>
  ${tab==='cast'?casting(state):tab==='write'?storyboard(state):tab==='novel'?workshop(state):h`<section class="stack">
    <div class="still">${backdrop(scenes[0].set,'cover')}<span>${row.title}</span></div>
    <article class="sheet">
      <b>${scenes.length} ${t('幕')} · ${scenes.reduce((sum,x)=>sum+x.lines.length,0)} ${t('句')}</b>
      ${problem?h`<p class="bad">${message(problem)}</p>`:state.dirty||!row.rev?h`<p>${t('請先儲存，再開始演出。')}</p>`:h`
        ${point(row)&&button('resume','繼續演出','primary')}
        ${button('begin',row.position.started?'重新演出':'開始演出',point(row)?'':'primary')}
        <p>${t('每一步都會記在這份劇本。離開後，回到「演出」即可繼續。')}</p>
        ${row.slots?.length>0&&button('marks','書籤','soft')}
        ${row.position.endings.length>0&&h`<strong>${t('看過的結局')}</strong>
          ${row.position.endings.map(k=>h`<span>${sceneName(scenes[k],k)}</span>`)}`}
      `}
    </article>
    <article class="sheet"><b>${t('故事路線')}</b>
      ${scenes.map((s,i)=>h`<button data-op="jump" data-k="${i}" class="route">
        ${sceneName(s,i)}<small>${s.exit==='choose'?s.choices.map(c=>{
          const j=scenes.findIndex(x=>x.id===c.to);
          return (c.caption||'…')+' → '+(j<0?'?':n(j));
        }).join('　'):s.exit==='end'||i+1===scenes.length?t('結局'):'→ '+n(i+1)}</small>
      </button>`)}
    </article>
  </section>`}`;
}
export function status({dirty,row}) {
  return (row.rev?'v'+row.rev+' · ':'')+(dirty||!row.rev?t('未儲存'):t('已儲存'));
}
export function caption(s,pos,role,hasNext) {
  const cue=s.lines[pos.line];
  const last=pos.line+1===s.lines.length;
  return h`<article class="sheet speech">
    <div class="spread"><b>${role?.name||t('旁白')}　·　${t(mood[cue.feeling])}</b>
      <small>${pos.line+1} / ${s.lines.length}</small></div>
    <div class="words">${cue.text}</div>
    ${pos.finished?h`<h2>${t('演出結束')}</h2><div class="row">${button('finish','返回劇本')}${button('begin','再演一次','primary')}</div>`:
    last&&s.exit==='choose'?s.choices.map((c,i)=>h`<button type="button" data-op="choose" class="branch" data-k="${i}">${c.caption}</button>`):
      button('advance',last?s.exit==='end'||!hasNext?'完成':'下一步':'下一句','primary')}
  </article>`;
}
export function voice(uri) {
  const local=voices();
  if (!local.length)return h`<p>${t('本機沒有可用的朗讀聲音，演出會保留字幕。')}</p>`;
  return h`<p>${t('只用裝置上的語音。每個角色可分開選擇，切換台詞會停止播放。')}</p>
    <div class="row">${select('voice',uri,[['',t('選擇本機語音')],...local.map(v=>[v.voiceURI,v.name+' · '+v.lang])],'選擇本機語音')}</div>
    ${uri&&h`<div class="row">${button('speak','朗讀本句','soft')}${button('silence','停止')}</div>`}`;
}
export function transcript(row) {
  const {position:p,script:{roles,scenes}}=row;
  return h`<div class="row mini">${button('room','即時對戲','soft')}${button('txt','另存文字')}${button('png','儲存長圖')}${button('film','錄製影片')}</div>${p.path.map(i=>{
    const s=scenes[i];
    return h`<h3>${sceneName(s,i)}</h3>${s.lines.slice(0,i===p.scene?p.line+1:s.lines.length)
      .map(l=>h`<p><b>${roles.find(r=>r.id===l.role)?.name||t('旁白')}</b>　${l.text}</p>`)}`;
  })}`;
}
export function aiPanel(actor,preview,context) {
  const r=preview.route;
  return h`<strong>${actor.name} · ${r.provider} · ${r.model}</strong>
    ${r.fallback&&h`<p class="bad">${t('角色綁定的模型無法使用。這次會改用上方服務。')}</p>`}
    <p>${r.mode==='official'?t('使用餘溫官方額度，依聊天規則計費。'):t('由你設定的供應商計費，不扣虹幣。')}</p>
    <p>${t('模型將收到下方劇情和你選擇加入的語氣。請先確認可以分享。')}</p>
    <pre>${JSON.stringify(JSON.parse(context.prompt),null,2)}</pre>
    <label>${t('語氣提示（選填）')}<textarea id="style" rows="3" maxlength="360"></textarea></label>
    ${preview.excerpt&&button('excerpt','帶入角色設定摘錄','soft')}
    <p>${t('生成後仍需確認才會放進劇本。中途取消不會退回已用額度。')}</p>
    ${button('generate','確認並生成一次','primary')}`;
}
