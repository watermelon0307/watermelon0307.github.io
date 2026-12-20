import {h} from '../shared/markup.mjs';
import {lang,t} from './strings.mjs';
import {duration,clock,scenes} from './reel-model.mjs';
import {button,kind,timeline,cutFields,shape,theme} from './reel-views.mjs';
import {compare} from './joint-model.mjs';

const primary=(op,text,value)=>button(op,text,value,'ink');
const danger=(op,text,value)=>button(op,text,value,'danger');
const stack=(...items)=>h`<div class="reel-stack">${items}</div>`;
const back=()=>button('return','返回');
const stamp=iso=>new Intl.DateTimeFormat(lang(),{dateStyle:'medium',timeStyle:'short'}).format(new Date(iso));
const version=d=>h`<span class="chip">${t('共同版本')} · v${d.version}</span>`;
const title=(doc)=>h`<bdi>${doc.title}</bdi>`;
const overview=doc=>h`<div class="spread"><strong>${title(doc)}</strong>
  <small>${clock(duration(doc))} · ${t('片段')} × ${doc.clips.length}</small></div>
  <small>${t(shape[doc.canvas])} · ${t(theme[doc.palette])}</small>`;
const media=a=>h`<details><summary>${t(kind[a.kind])} · <code>${a.hash.slice(0,10)}…</code></summary>
  <small>${a.kind!=='photo'&&clock(a.ticks)+' · '}${a.bytes} B · SHA-256</small>
  <code dir="ltr">${a.hash}</code></details>`;
const soundtrack=a=>h`${media(a.media)}
  <small>${t('時間軸')} ${clock(a.start)} · ${t('音訊')} ${clock(a.offset)} · ${t('音量')} ${a.volume}%</small>`;
function shot(row){
  const {clip:c,start,stop}=row;
  return h`<small dir="ltr">${clock(start)} → ${clock(stop)}</small>
    ${c.caption&&h`<strong><bdi>${c.caption}</bdi></strong>`}
    ${c.media?media(c.media):h`<small>${t('字卡')}</small>`}
    <small>${t('片段')} ${clock(c.from)} → ${clock(c.to)}
      · ${t('淡入與淡出（秒）')} ${c.fade/10} · ${t('音量')} ${c.volume}%
      · ${t(c.fit==='cover'?'填滿並裁邊':'顯示完整畫面')}</small>`;
}
const note=()=>h`<p>${t('只交換片名、字幕、剪點、配樂設定和素材資料。原始檔案與檔名留在各自裝置。')}</p>
  <small>${t('素材資料含種類、長度、大小與 SHA-256 指紋。持有原檔的人可以核對內容。')}</small>`;
const expiry=()=>h`<small>${t('從第一人開啟起最多 24 小時。收回會刪除共同清單與提案，不能收回對方已取得的副本。')}</small>`;
export function head(d,doc){
  return h`<div class="spread"><bdi>${doc.remark?doc.remark+' · ':''}${doc.peer}</bdi>${version(d)}</div>
    ${d.until&&h`<small>${t('有效至')}　<time datetime="${d.until}">${stamp(d.until)}</time></small>`}`;
}
export function lobby(d,draft){
  if(!d.own||!d.peer)return stack(
    h`<h3>${t(d.own?'等候對方同意':d.peer?'對方想一起剪接':'需雙方同意')}</h3>`,
    note(),expiry(),h`<div class="row">
      ${!d.own&&primary('grant','開啟共同剪接')}
      ${d.token&&danger('revoke',d.own?'收回授權':'拒絕')}</div>`);
  return stack(
    d.proposal&&h`<article class="card joint-wait"><b class="eyebrow">${t(d.mine?'等候對方審閱':'收到剪接提案')}</b>
      ${overview(d.proposal)}<div class="row">${primary('review','比對提案')}</div></article>`,
    d.plan&&h`<article class="card">${version(d)}${overview(d.plan)}
      <div class="row">${button('plan','查看清單')}${button('save','另存到個人剪接台')}</div></article>`,
    draft&&h`<div class="excerpt"><small>${t('未送出的剪接草稿')}</small>${overview(draft.doc)}
      <div class="row">${primary('resume','繼續修改')}${danger('discard','放棄修改')}</div></div>`,
    !draft&&!d.proposal&&h`<div class="row">${d.plan&&primary('edit','修改共同版')}
      ${button('source','從個人專案提案')}${!d.plan&&primary('new','從字卡開始')}</div>`,
    h`<small>${t('一次一份提案。另一人採用後才更新共同版本。要加入影片或音樂，先用個人剪接台製作。')}</small>`,
    h`<div class="row">${danger('revoke','收回授權')}</div>`
  );
}
export function sources(rows){
  return stack(h`<h3>${t('這台裝置的專案')}</h3>`,note(),
    !rows.length&&h`<p>${t('尚無可用的片段。可以先從字卡開始。')}</p>`,
    rows.map((row,i)=>h`<article class="card">${overview(row.doc)}
      <small>v${row.rev} · ${stamp(row.updated)}</small>
      <div class="row">${button('select','繼續剪接',i)}</div></article>`),back());
}
export function editor(d,draft){
  const {doc,index,tab}=draft;
  const tabs={clip:'片段',title:'＋ 字卡',settings:'設定'};
  if(doc.music)tabs.music='配樂';
  return stack(
    h`<div class="spread"><strong>${t('未送出的剪接草稿')}</strong>${back()}</div>
      <small>${t('草稿只暫存於這個視窗。切換應用或斷線前，請先另存。')}</small>`,
    overview(doc),
    doc.clips.length>0&&timeline(doc,index),
    h`<div class="row reel-tabs">${Object.entries(tabs).map(([k,v])=>button('tab',v,k,k===tab?'selected':''))}</div>
      <section class="card">${cutFields(doc,index,tab)}</section>`,
    h`<div class="row">${draft.past.length>0&&button('undo','復原')}
      ${draft.future.length>0&&button('redo','重做')}
      ${doc.clips.length>0&&button('keep','另存草稿到個人剪接台')}</div>`,
    h`<div class="row" data-next>${next(d,draft)}</div>`);
}
export function next(d,draft){
  if(d.proposal)return h`<small>${t('已有待審提案，請先回到共同剪接。')}</small>${back()}`;
  if(!draft.doc.clips.length)return h`<small>${t('加入第一段素材或字卡，開始剪接。')}</small>`;
  return h`${draft.base!==d.version&&h`<small class="accent">${t('共同版本已更新。請先比對差異，草稿仍然保留。')}</small>`}
    ${primary('proof','比對提案')}`;
}
function side(label,render,value){
  return h`<div><b>${t(label)}</b>${value?render(value):h`<span>—</span>`}</div>`;
}
function changes(plan,doc){
  const rows=compare(plan,doc);
  if(!rows.length)return h`<p>${t('這份清單和共同版本相同。')}</p>`;
  return rows.map(({type,n,left,right})=>{
    const render={spec:overview,music:soundtrack,shot}[type];
    return h`<section class="joint-compare" data-change="${type}">
      <h4>${t(({spec:'設定',music:'配樂',shot:'片段'})[type])} ${n}</h4>
      <div class="diff">${side('目前版本',render,left)}${side('提案',render,right)}</div></section>`;
  });
}
export const audition=()=>h`<section data-screening class="reel-stack"><div class="row">${button('watch','本機試播')}</div></section>`;
export function list(doc){
  return stack(overview(doc),doc.music&&h`<div class="excerpt"><strong>${t('配樂')}</strong>${soundtrack(doc.music)}</div>`,
    scenes(doc).map((row,i)=>h`<div class="excerpt"><b>${t('片段')} ${i+1}</b>${shot(row)}</div>`));
}
export function proof(d,draft){
  const doc=draft?draft.doc:d.proposal;
  const same=draft&&compare(d.plan,doc).length===0;
  return stack(h`<div class="spread"><strong>${t('比對提案')}</strong>${back()}</div>`,overview(doc),
    audition(),changes(d.plan,doc),
    h`<details><summary>${t('完整提案')} · ${t('片段')} × ${doc.clips.length}</summary>${list(doc)}</details>`,
    note(),expiry(),
    draft?h`<div class="row">${button('return','繼續修改')}${!same&&primary('submit','送出提案')}</div>`:
      h`<div class="row">${d.mine?danger('withdraw','撤回提案'):[danger('reject','退回提案'),primary('approve','採用提案')]}</div>`);
}
export const labels={approve:'採用提案',reject:'退回提案',withdraw:'撤回提案',submit:'送出提案',
  grant:'開啟共同剪接',revoke:'收回授權',save:'另存到個人剪接台',keep:'另存草稿到個人剪接台'};
const changes0={
  approve:'這份提案會替換目前共同版。已另存的個人專案不會改動。',
  reject:'退回後移除提案，保留共同版本。',
  withdraw:'撤回後移除提案，保留共同版本。',
  submit:'我有分享權，已核對清單、素材指紋和收件人。',
  grant:'同意後可互相提交剪輯清單。作品不會自動公開。',
  revoke:'這會清除雙方的共同清單、未送出的剪接草稿與待審提案。',
  save:'會建立新的個人專案。若有素材，請在個人剪接台重新選取相同原檔。',
  keep:'會建立新的個人專案。若有素材，請在個人剪接台重新選取相同原檔。'
};
export function confirm(d,op,draft){
  const doc=op==='save'?d.plan:op==='submit'||op==='keep'?draft.doc:d.proposal;
  return stack(h`<h3>${t(labels[op])}</h3>`,doc&&overview(doc),
    ['submit','grant','approve'].includes(op)&&note(),['revoke','grant'].includes(op)&&expiry(),
    h`<form data-cut="confirm">
      <label class="joint-check"><input type="checkbox" name="yes" required>${t(changes0[op])}</label>
      <div class="row">${button('return','取消')}<button type="submit" class="ink">${t(labels[op])}</button></div></form>`);
}
