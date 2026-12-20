import {h} from '../shared/markup.mjs';
import {t} from './strings.mjs';
import {assets,duration,length,clock,scenes,subtitles} from './reel-model.mjs';
import {supported} from './reel-play.mjs';
import {clips} from './reel-mix.mjs';

const kind={title:'字卡',photo:'照片',audio:'音訊',video:'影片'};
const shape={wide:'橫式 16∶9',tall:'直式 9∶16',square:'方形 1∶1'};
const theme={night:'夜航',sea:'海霧',rose:'晚霞'};
export const size=bytes=>bytes<1024*1024?Math.ceil(bytes/1024)+' KiB':(bytes/1024/1024).toFixed(1)+' MiB';
export const button=(op,text,id='',style='')=>h`<button type="button" data-reel="${op}" data-value="${id}" class="${style}">${t(text)}</button>`;
const primary=(op,text,id='')=>button(op,text,id,'ink');
const apply=(text='套用變更')=>h`<div class="row"><button type="submit" class="ink">${t(text)}</button>${button('reset','還原欄位')}</div>`;
const option=(name,label,options,value)=>h`<label>${t(label)}<select name="${name}">
  ${Object.entries(options).map(([key,v])=>h`<option value="${key}" ${key===value?'selected':''}>${t(v)}</option>`)}</select></label>`;
const line=(name,title,value,n=80,required=false)=>h`<label>${t(title)}<input type="text" name="${name}" value="${value}"
  maxlength="${n}" autocomplete="off" ${required?'required':''}></label>`;
const seconds=(name,label,value,min,max)=>h`<label>${t(label)}<input type="number" name="${name}" value="${value/10}" inputmode="decimal"
  step="0.1" min="${min/10}" max="${max/10}" required></label>`;
const gain=value=>h`<label>${t('音量')} · %<input type="number" name="volume" value="${value}" min="0" max="100" step="1" inputmode="numeric" required></label>`;
export const missing=row=>Array.from(assets(row.doc).values()).filter(v=>!row.ready.includes(v.hash));
const preferences=(doc={})=>h`${line('title','作品名稱',doc.title||'',48,true)}
  <div class="reel-pair">${option('canvas','畫面比例',shape,doc.canvas||'wide')}${option('palette','字卡底色',theme,doc.palette||'night')}</div>`;
export function library(rows,files){
  return h`<div class="grid">
    <section class="card">
      <b class="eyebrow">WARMTH STUDIO　/　CUT</b>
      <h1>${t('個人剪接台')}</h1>
      <p>${t('在這個瀏覽器剪接自己的素材。雙人試錄不會帶入，完成的影片也不會自動發佈。')}</p>
      <form data-cut="create">${preferences()}
        <button type="submit" class="ink">${t('建立空白專案')}</button></form>
    </section>
    <section class="card">
      <h2>${t('從剪輯清單開始')}</h2>
      <p>${t('清單保存片序、字幕、時間和素材指紋。匯入後會另建專案，請重新選取相同原檔。')}</p>
      <div class="row">${button('load','匯入清單') }${button('browse','從虛擬檔案選擇','0')}</div>
      ${files&&h`<div class="reel-files">
        ${!files.items.length&&h`<small>${t('這一頁沒有剪輯清單。')}</small>`}
        ${files.items.map(f=>h`<button type="button" data-reel="restore" data-value="${f.id}">${f.title}</button>`)}
        <div class="row">${files.before>0&&button('browse','上一頁',Math.max(0,files.before-50))}
          ${files.next!==null&&button('browse','下一頁',files.next)}</div></div>`}
      <small>${t('每份最多 48 段、合計 5 分鐘。每個身分最多 12 份，本機原檔共用 192 MiB。')}</small>
      <small>${t('請保留自己的原檔。清除網站資料會移除這台裝置上的專案與素材。')}</small>
    </section>
  </div>
  <div class="spread"><h2>${t('這台裝置的專案')} · ${rows.length}</h2>
    <div class="row"><small>${size(rows.reduce((n,a)=>n+a.bytes,0))}</small>${button('reload','重新整理')}</div></div>
  <div class="grid">
    ${rows.map(r=>h`<article class="card"><strong>${r.doc.title}</strong>
      <span>${clock(duration(r.doc))}　·　${t(shape[r.doc.canvas])}　·　${size(r.bytes)}</span>
      <small>${new Date(r.updated).toLocaleString()} · v${r.rev}</small>
      ${missing(r).length>0&&h`<small class="accent">${t('待連結素材')} · ${missing(r).length}</small>`}
      <div class="row">${primary('open','繼續剪接',r.id)}${button('delete','刪除專案',r.id,'danger')}</div></article>`)}
  </div>`;
}
function timeline(doc,selected){
  return h`<div class="reel-track" aria-label="${t('時間軸')}">
    ${scenes(doc).map(({clip,i,start})=>h`<button type="button" data-reel="choose" data-value="${i}"
        data-kind="${clip.media?.kind||'title'}" aria-pressed="${String(selected===i)}"
        style="--units:${Math.round(Math.min(length(clip),125)*.64)}px">
      <b>${i+1}　${t(kind[clip.media?.kind||'title'])}</b>
      <span>${clock(start)} · ${(length(clip)/10).toFixed(1)} s</span>
    </button>`)}
  </div>`;
}
function panel(doc,n,local=true){
  const clip=doc.clips[n];
  if(!clip)return h`<p>${t('加入第一段素材或字卡，開始剪接。')}</p>`;
  const type=clip.media?.kind;
  const timed=type==='video'||type==='audio';
  return h`<div class="spread">
    <strong>${n+1} / ${doc.clips.length}　${t(kind[type||'title'])}</strong>
    <div class="row">${n>0&&button('move','前移',n-1)}${n<doc.clips.length-1&&button('move','後移',n+1)}</div>
  </div>
  ${timed&&h`<small>${t('原檔長度')} · ${clock(clip.media.ticks)}</small>`}
  <form data-cut="clip">
    ${line('caption',type?'字幕':'字卡文字',clip.caption,80,!type)}
    <div class="reel-pair">
      ${timed&&seconds('from','起點（秒）',clip.from,0,clip.media.ticks-3)}
      ${seconds('to',timed?'終點（秒）':'長度（秒）',clip.to,3,timed?clip.media.ticks:3000)}
      ${(type==='video'||type==='photo')&&option('fit','取景',{contain:'顯示完整畫面',cover:'填滿並裁邊'},clip.fit)}
      ${timed&&gain(clip.volume)}
      ${seconds('fade','淡入與淡出（秒）',clip.fade,0,20)}
    </div>
    ${type==='video'&&h`<small>${t('影片預設靜音。調高音量前，請確認原音適合使用。')}</small>`}
    ${apply()}
  </form>
  <div class="row">${(local||length(clip)>=6)&&button('split',local?'在播放點分割':'分割片段')}${button('copy','複製片段')}${button('remove','移除片段','','danger')}</div>`;
}
function music(doc,pick=true){
  const m=doc.music;
  return h`<p>${t('配樂從指定位置開始，播放到原檔或影片結束。剪短影片後請核對起點。')}</p>
    ${m&&h`<form data-cut="music">
      <small>${t('原檔長度')} · ${clock(m.media.ticks)}</small>
      <div class="reel-pair">${seconds('start','影片起點（秒）',m.start,0,2997)}
        ${seconds('offset','音檔起點（秒）',m.offset,0,m.media.ticks-3)}
        ${gain(m.volume)}</div>${apply()}
      ${m.start>=duration(doc)&&h`<small class="accent">${t('目前配樂在片尾之後，匯出時聽不到。')}</small>`}
    </form>`}
    <div class="row">${pick&&button('pick',m?'更換配樂':'選擇配樂','music')}${m&&button('no-music','移除配樂','','danger')}</div>`;
}
function output(doc,ready){
  return h`<h3>${t('匯出到裝置')}</h3>
    <small>${t('請確認自己有權使用素材。輸出時保持畫面開啟，切換應用會停止。影片最大 144 MiB。')}</small>
    ${ready&&h`<div class="row">
        <span data-compact hidden></span>
        ${supported(doc)&&button('export','即時錄製影片','live')}
        ${button('export','逐格影片 MOV','movie')}
        ${clips(doc).length>0&&button('export','混音 WAV','wave')}
      </div>
      <small>${t('逐格影片每秒 10 格，支援時可選較小的 WebM。即時錄製可能漏格，格式為 WebM 或 MP4。')}</small>`}
    <div class="row">${button('export','剪輯清單 JSON','list')}${subtitles(doc)&&button('export','字幕 SRT','srt')}</div>
    <div class="reel-result" hidden></div>
    <form data-cut="files">
      <h3>${t('另存到虛擬檔案')}</h3>
      <small>${t('只寫入剪輯清單，含字幕和素材指紋。開啟雲端存檔時，這份文字檔會跟著同步。')}</small>
      ${line('filename','檔案名稱',doc.title.slice(0,48).replace(/[\\/]/g,'-'),70,true)}
      <button type="submit">${t('另存剪輯清單')} · .cut.json</button>
    </form>`;
}

export function editor(row,n,tab,cursor){
  const doc=row.doc,miss=missing(row),total=duration(doc),ready=!miss.length&&total>0;
  const labels={clip:'片段',music:'配樂',settings:'設定',output:'匯出'};
  return h`<div class="reel-heading spread"><div><b class="eyebrow">${t('個人剪接台')} · v${row.rev}</b>
    <h2>${doc.title}</h2></div>
    <small>${t('本機已保存')} · ${size(row.bytes)} · ${doc.clips.length} / 48</small></div>
    ${miss.length>0&&h`<section class="card reel-missing"><strong>${t('待連結素材')} · ${miss.length}</strong>
      <p>${t('選取指紋相同的原始檔案。重新連結後可在本機剪接，清單裡的時間點會保留。')}</p>
      ${miss.map(file=>h`<div class="spread"><code>${file.hash.slice(0,12)}… · ${t(kind[file.kind])} · ${size(file.bytes)}</code>
        ${button('match','重新連結',file.hash)}</div>`)}</section>`}
    <div class="reel-grid">
      <section class="reel-stack">
        <div class="monitor">
          ${ready?h`<canvas width="640" height="360" aria-label="${t('影片預覽')}"></canvas>`:
            h`<span>${t(miss.length?'待連結素材':'加入第一段素材或字卡，開始剪接。')}</span>`}
        </div>
        ${ready&&h`<div class="reel-transport">
          ${primary('play','播放')}
          <input aria-label="${t('播放點')}" type="range" min="0" max="${total-1}" step="1" value="${cursor}" data-scrub>
          <output dir="ltr">${clock(cursor)} / ${clock(total)}</output>
        </div>`}
        <div class="spread"><b>${t('時間軸')}</b><small>${clock(total)} / 05:00.0</small></div>
        ${total>0&&timeline(doc,n)}
        <div class="row reel-add">
          ${button('pick','＋ 影片','video')}${button('pick','＋ 照片','photo')}
          ${button('pick','＋ 音訊','audio')}${button('title','＋ 字卡')}
        </div>
        <small>${t('選取後會保存整份原檔，包含未使用區段。影片或音訊上限 64 MiB 和 5 分鐘，照片上限 12 MiB。')}</small>
      </section>
      <section class="card">
        <div class="row reel-tabs">${Object.entries(labels).map(([key,value])=>h`<button type="button" data-reel="tab" data-value="${key}"
          aria-pressed="${String(key===tab)}" class="${tab===key?'selected':''}">${t(value)}</button>`)}</div>
        ${tab==='music'?music(doc):tab==='settings'?h`<form data-cut="settings">${preferences(doc)}${apply()}</form>`:
          tab==='output'?output(doc,ready):tab==='title'?h`<form data-cut="title">${line('caption','字卡文字','',80,true)}
          ${seconds('to','長度（秒）',30,3,3000)}
          <button type="submit" class="ink">${t('加入字卡')}</button></form>`:panel(doc,n)}
      </section>
    </div>`;
}
export const header=active=>h`<div class="row">${button('back',active?'所有專案':'返回')}
  <strong class="brand">ANGEL <i>Studio</i></strong>${active&&button('reload','重新整理')}</div>`;
export const retry=()=>h`<div class="row">${button('reload','重試')}</div>`;
export const layout=()=>h`<div class="reel-stack" id="reel">
    <div id="reel-status" role="status" hidden></div>
    <aside id="reel-error" role="alert" hidden></aside>
    <div id="reel-controls" class="reel-stack"></div>
    <input type="file" data-reel-input hidden>
  </div>`;
export function status(msg,canStop){
  return h`<div class="spread"><span>${msg}</span>${canStop&&button('stop','停止')}</div>`;
}
export const download=(url,title,bytes)=>h`<a href="${url}" download="${title}" class="ink">
  ${t('儲存到裝置')} · ${size(bytes)}</a><small>${title}</small>`;
const errors={
  CUT_TEXT:'請核對名稱、字幕與字數。',CUT_FILE:'剪輯清單格式不符。',CUT_LIMIT:'請減少片段、片長或素材大小。',
  CUT_MEDIA:'無法解碼這個檔案，請確認格式及裝置支援。',CUT_DURATION:'原檔長度須介於 0.3 秒和 5 分鐘。',
  CUT_DIM:'圖片或影片解析度過高。',CUT_TRIM:'每段至少 0.3 秒。請核對起點和終點。',
  CUT_LEVEL:'請核對音量和淡入淡出時間，每側最多兩秒或片段的一半。',CUT_COUNT:'此身分已達 12 份專案。',
  CUT_SCOPE:'目前身分或頁面已切換。',CUT_BUSY:'請在可寫入的分頁操作。',CUT_SPACE:'儲存空間不足，專案未變更。',
  CUT_MISSING:'需要重新連結原檔。',CUT_STORE:'無法讀寫本機素材，請確認瀏覽器允許儲存。',
  CUT_STALE:'另一個分頁已修改或刪除專案。請重新整理後核對。',CUT_MATCH:'原檔指紋不符，未變更專案。',
  CUT_SIZE:'檔案過大或沒有內容。',CUT_SPLIT:'請在選取的片段內分割，兩側各留至少 0.3 秒。',
  CUT_SOUND:'無法解碼或播放音訊。若影片沒有原音，請把該段音量調為零。',CUT_NO_SOUND:'沒有可匯出的聲音。',
  CUT_SLOW:'裝置未能即時錄製，請改用逐格輸出。',CUT_RECORDER:'無法即時錄製，請改用逐格輸出。',
  CUT_COMPACT:'無法完成逐格 WebM，請改用逐格 MOV。',CUT_OUTPUT:'無法輸出或已超過 144 MiB，請縮短後重試。',CUT_EDIT:'請先套用變更或還原欄位。',
  CUT_EXPORT:'無法讀寫虛擬檔案，請核對名稱、版本和可用空間。'
};
export function message(e){
  return t(Object.hasOwn(errors,e?.message)?errors[e.message]:'操作未完成，請重試。');
}

// Shared editing uses the same cut fields without the local file picker,
// transport, export or storage actions.
export {kind,shape,theme,timeline};
export function cutFields(doc,n,tab){
  if(tab==='title')return h`<form data-cut="title">${line('caption','字卡文字','',80,true)}
    ${seconds('to','長度（秒）',30,3,3000)}${apply('加入字卡')}</form>`;
  if(tab==='settings')return h`<form data-cut="settings">${preferences(doc)}${apply()}</form>`;
  if(tab==='music')return music(doc,false);
  if(tab==='split'){
    const end=length(doc.clips[n]);
    return h`<form data-cut="split">${seconds('at','從本段開始（秒）',Math.floor(end/2),3,end-3)}
      <small>${t('分割後兩段的淡化會歸零。')}</small>${apply('分割片段')}</form>`;
  }
  return panel(doc,n,false);
}
