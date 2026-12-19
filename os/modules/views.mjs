import {h,tool,btn,title,label,area,select,icon,submit} from '../table/ui.mjs';
import {t} from './strings.mjs';
import {edition} from './library.mjs';

export const state=row=>row.withdrawn?t('已撤回'):({
  approved:t('已上架'),pending:t('審核中'),rejected:t('已退回'),hidden:t('已下架')
})[row.status]||t('請重新整理');
const rights=key=>key==='original'?t('作者聲明原創'):t('作者聲明已取得散布授權');
const version=r=>'v'+r.revision;
const credits=r=>h`<div class="byline">${r.credit} <small>· ${r.author.slice(0,8)} · ${version(r)}</small></div>`;
const status=r=>h`<small class="state" data-approved="${String(r.status==='approved')}">${state(r)}</small>`;
export function header(tab,connected){
  const tabs=[['browse',t('探索')],['local',t('已安裝')],['mine',t('我的投稿')]];
  return h`<div class="shell row">
    ${tool('back',t('返回'))}
    <div class="grow"><small class="cap">WARMTH TABLE</small><h1>${t('模組商城')}</h1></div>
    ${btn('publish',h`${icon('craft')}${t('投稿')}`,'soft')}
  </div><nav class="shell sectionbar" aria-label="${t('模組商城')}">
   ${tabs.map(([key,text])=>h`<button type="button" data-act="tab" data-id="${key}" aria-pressed="${String(tab===key)}">${text}</button>`)}
   ${connected&&tab!=='local'&&tool('refresh',t('重新整理'))}
  </nav>`;
}
export const intro=(connected,tab)=>h`<section class="front ${connected?'small':''}">
  <div class="cap">TABLE  /  EDITIONS</div>
  <h2>${tab==='mine'?t('我的投稿'):t('下一場冒險，從這裡翻開。')}</h2>
  <p>${t('全年齡原創與授權故事，免費下載到模組書庫。')}</p>
  ${!connected&&btn('connect',t('連接模組商城'),'primary')}
</section>
${!connected&&h`<div class="stack">
  <p class="hint">${t('使用餘溫雲端帳號登入。第一次連接會用目前的暱稱和頭像建立好友名片。投稿署名取自模組，不會公開帳號。')}</p>
  <div class="row">${btn('writer',t('模組工坊'),'soft')}${btn('club',t('跑團大廳'))}</div>
</div>`}`;
export const lookup=q=>h`<form class="find" data-form="search" role="search">
  <input aria-label="${t('搜尋模組')}" name="query" type="search" autocomplete="off" placeholder="${t('標題、作者或標籤')}" value="${q}" maxlength="80">
  ${submit(t('搜尋'),'soft')}${q&&btn('clear',t('清除'))}
</form>`;
const numbers=r=>h`<div class="row numbers"><span>${t('人數')} ${r.players.join('–')}</span>
  <span>${r.minutes.join('–')} ${t('分鐘')}</span>
  <span>${t('下載')} ${r.downloads}</span></div>`;
function item(row) {
  const canUpdate=row.mine&&row.latest&&(row.status==='rejected'||row.status==='approved'||row.withdrawn);
  return h`<article class="panel edition" data-item="${row.id}">
  <div class="line"><span class="cap">TABLE · ${row.system==='warmth'?'WARMTH':'GENERIC'}</span>${status(row)}</div>
  <h2>${row.title}</h2>${credits(row)}
  ${numbers(row)}
  <p class="reading">${row.summary}</p>
  ${row.warnings?.length?h`<small>${t('內容提醒')} · ${row.warnings.join(' · ')}</small>`:''}
  ${row.tags?.length?h`<small class="genre">${row.tags.join('　/　')}</small>`:''}
  ${row.mine&&row.review?h`<p class="review">${t('審核意見')} · ${row.review}</p>`:''}
  <div class="row foot">${btn('read',t('作品資訊'),'soft',row.id)}
    ${row.status==='approved'&&btn('like',h`<span class="heart" aria-hidden="true">${row.liked?'♥':'♡'}</span>${row.liked?t('收回讚'):t('喜歡')} ${row.likes}`,'quiet',row.id)}
    ${canUpdate&&btn('revise',t('投稿新版'),'',row.id)}
  </div></article>`;
}
export function listing(rows,cursor,q,mine=false){
  if(!rows.length)return h`<section class="panel">${q?t('沒有符合搜尋的作品。'):mine?t('還沒有投稿。可以先到模組工坊存一份作品。'):t('目前沒有已通過審核的模組。')}
    <div class="row">${btn('writer',t('模組工坊'))}${!mine&&btn('refresh',t('重新整理'))}</div></section>`;
  return h`<div class="cards">${rows.map(item)}</div>${cursor&&btn('more',t('載入更多'))}`;
}
const receipt=(m,credit,license)=>h`<dl>
  <dt>${t('署名')}</dt><dd>${credit}</dd><dt>${t('授權條款')}</dt><dd>${license}</dd>
  <dt>${t('權利聲明')}</dt><dd>${rights(m.rights)}</dd>
  <dt>${t('版本')}</dt><dd>${version(m)} · #${m.id}</dd>
  <dt>SHA-256</dt><dd><code>${m.sha}</code></dd></dl>`;
export const agree=message=>h`<label class="ack"><input type="checkbox" name="agree" required><span>${message}</span></label>`;
export function detail(row,installed) {
  const offered=row.status==='approved'&&!row.withdrawn&&row.available===true;
  return h`${credits(row)}${numbers(row)}
    <p class="reading">${row.summary}</p>
    ${row.translator&&h`<small>${t('譯者')} · ${row.translator}</small>`}
    ${row.warnings?.length?h`<small>${t('內容提醒')} · ${row.warnings.join(' · ')}</small>`:''}
    ${receipt(row,row.credit,row.license)}
    ${offered&&(installed?btn('installed',t('查看已安裝的版本'),'soft'):h`<form data-form="install">
      ${agree(t('我知道這是主持人用的完整劇本，包含未公開線索與結局。我會遵守授權條款。'))}
      ${submit(t('免費安裝')+' · '+Math.ceil(row.bytes/1024)+' KiB')}
    </form>`)}
    <div class="row">${row.mine
      ?!row.withdrawn&&['pending','approved'].includes(row.status)&&btn('withdraw',t('撤回這一版'),'warn')
      :offered&&btn('report',t('檢舉作品'),'warn')}${btn('close',t('關閉'))}</div>`;
}
export function localList(rows){
  return h`${title(t('本機版本'),rows.length+'')}
    <p class="hint">${t('更新會加入另一份副本。現有戰役和舊版不會被改寫。')}</p>
    <div class="row">${btn('table',t('好友戰役'),'primary')}${btn('club',t('跑團大廳'))}${btn('writer',t('模組工坊'))}</div>
    ${!rows.length?h`<p class="panel">${t('尚未安裝商城模組。')}</p>`:h`<div class="cards">${rows.map(row=>{
      const m=edition(row);
      return h`<article class="panel edition" data-local="${m.id}">
        <div class="cap">TABLE  /  ${version(m)}</div><h2>${row.title}</h2>
        <small>${row.author} · ${row.license}</small>
        <div class="row foot">${btn('origin',t('版本來源'),'soft',m.id)}
          ${btn('check',t('檢查更新'),'',m.id)}${btn('remove',t('移除'),'quiet',m.id)}</div></article>`;
    })}</div>`}`;
}
export const origin=row=>h`<p>${t('本機內容與安裝時保存的版本相符。')}</p>
  ${receipt(edition(row),row.author,row.license)}${btn('close',t('關閉'))}`;
export const report=()=>h`<form data-form="report">
  ${label(t('檢舉原因'),select('reason',[['copyright',t('著作權或授權')],['privacy',t('隱私')],['minor',t('兒少安全')],['harass',t('騷擾')],['spam',t('垃圾內容')],['other',t('其他')]]))}
  ${label(t('補充說明，請勿填入個人資料'),area('detail',300,'',3,false))}
  <div class="row">${btn('close',t('取消'))}${submit(t('送出檢舉'),'warn')}</div>
</form>`;
export const notice=text=>h`<p>${text}</p><div class="row">${btn('close',t('關閉'))}</div>`;
export function pitch(drafts,previous,data){
  const rows=[['',t('請選擇書庫作品')],...drafts.map((m,i)=>[i+'',m.title+' · '+m.id.slice(-6)])];
  return h`${previous&&h`<div class="review">${previous.title} · ${version(previous)} → v${previous.revision+1}</div>`}
    <p class="hint">${t('從自己的模組書庫選擇原稿，先在工坊填妥署名和授權。請移除個資、外部連結及未授權素材。')}</p>
    ${!drafts.length?h`<p>${t('沒有可投稿的作品。請先在模組工坊寫作或匯入授權稿件。')}</p>`:
    h`<form data-form="pitch">
      ${label(t('本機原稿'),select('draft',rows,data?.index??''))}
      ${label(t('無劇透公開簡介'),area('summary',300,data?.summary||'',3))}
      ${label(t('權利聲明'),select('rights',[['',t('請確認權利來源')],['original',t('我擁有原創權利')],['licensed',t('已獲散布授權')]],data?.rights||''))}
      ${submit(t('核對投稿內容'))}
    </form>`}
    <div class="row">${btn('writer',t('模組工坊'))}${btn('close',t('取消'))}</div>`;
}
export const finalPitch=({doc,previous,summary,rights:key})=>h`<section class="stack">
  <div class="cap">WARMTH TABLE  /  v${(previous?.revision||0)+1}</div>
  <h2>${Array.from(doc.title).slice(0,30).join('')}</h2>
  <p class="reading">${summary}</p>
  <dl><dt>${t('署名')}</dt><dd>${doc.author}</dd>
    <dt>${t('授權條款')}</dt><dd>${doc.license}</dd>
    <dt>${t('權利聲明')}</dt><dd>${rights(key)}</dd>
    <dt>${t('譯者')}</dt><dd>${doc.translator||'—'}</dd>
    <dt>${t('內容提醒')}</dt><dd>${doc.warn.join(' · ')||'—'}</dd>
    <dt>${t('標籤')}</dt><dd>${doc.genre.slice(0,5).join(' · ')||'—'}</dd></dl>
  <p class="hint">${t('以上資料、規則、人數與預估時長會公開。完整原稿含真相、線索和結局，將送交人工審核，通過後其他使用者可免費下載。')}</p>
  <details><summary>${t('核對完整原稿，內含劇透')}</summary><pre>${JSON.stringify(doc,null,2)}</pre></details>
  <form data-form="submit">${agree(t('我確認有權透過本平台散布整份作品，內容適合全年齡，並同意送審。'))}
    <div class="row">${btn('edit',t('返回修改'))}${submit(t('確認送審'))}</div></form>
  </section>`;
export const question=(text,act,caption)=>h`<p>${text}</p>
  <div class="row">${btn('close',t('取消'))}${btn(act,caption,'warn')}</div>`;
