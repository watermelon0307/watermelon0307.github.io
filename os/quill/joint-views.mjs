import {h} from '../shared/markup.mjs';
import {lang,t} from './strings.mjs';
import {duration,clock,scenes,finish,layers,assets} from './reel-model.mjs';
import {button,kind,timeline,cutFields,shape,theme,soundFields,overhang} from './reel-views.mjs';
import {slotKind,indexOf,current,stamp as revision} from './joint-live.mjs';
import {compare,eligible,multitrack,allowed} from './joint-model.mjs';

const primary=(op,text,value)=>button(op,text,value,'ink');
const danger=(op,text,value)=>button(op,text,value,'danger');
const stack=(...items)=>h`<div class="reel-stack">${items}</div>`;
const back=()=>button('return','返回');
const stamp=iso=>new Intl.DateTimeFormat(lang(),{dateStyle:'medium',timeStyle:'short'}).format(new Date(iso));
const version=d=>h`<span class="chip">${t('共同版本')} · v${d.version}</span>`;
const title=(doc)=>h`<bdi>${doc.title}</bdi>`;
const overview=doc=>h`<div class="spread"><strong>${title(doc)}</strong>
  <small>${clock(duration(doc))} · ${t('片段')} × ${doc.clips.length}</small></div>
  <small>${t(shape[doc.canvas])} · ${t(theme[doc.palette])}
    ${doc.layers&&' · '+t('附加音軌')+' × '+doc.layers.length}</small>${overhang(doc)}`;
const media=a=>h`<details><summary>${t(kind[a.kind])} · <code>${a.hash.slice(0,10)}…</code></summary>
  <small>${a.kind!=='photo'&&clock(a.ticks)+' · '}${a.bytes} B · SHA-256</small>
  <code dir="ltr">${a.hash}</code></details>`;
const soundtrack=a=>h`${media(a.media)}
  <small>${t('時間軸')} ${clock(a.start)} · ${t('音訊')} ${clock(a.offset)} · ${t('音量')} ${a.volume}%</small>`;
const layer=a=>h`<strong>${t('音軌')} ${a.track+1} · ${a.volume}%</strong>${media(a.media)}
  <small>${t('時間軸')} <bdi dir="ltr">${clock(a.start)} → ${clock(finish(a))}</bdi></small>
  <small>${t('音訊')} <bdi dir="ltr">${clock(a.from)} → ${clock(a.to)}</bdi></small>
  <small>${t('淡入（秒）')} ${a.fadeIn/10} · ${t('淡出（秒）')} ${a.fadeOut/10}</small>`;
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
const trackGrant=()=>h`<small>${t('雙方另行同意後，可在本次合作交換音軌剪點、音量與素材指紋。原檔留在本機，授權時間不變。')}</small>
  <small>${t('舊版無法開啟含多軌的共同清單或提案。請先更新兩人的裝置。')}</small>`;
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
    d.plan&&d.coediting&&!d.proposal&&liveOptions(d),
    draft&&h`<div class="excerpt"><small>${t('未送出的剪接草稿')}</small>${overview(draft.doc)}
      <div class="row">${primary('resume','繼續修改')}${danger('discard','放棄修改')}</div></div>`,
    !draft&&!d.proposal&&!d.live&&h`<div class="row">${d.plan&&primary('edit','修改共同版')}
      ${button('source','從個人專案提案')}${!d.plan&&primary('new','從字卡開始')}</div>`,
    !d.live&&h`<small>${t('一次一份提案。另一人採用後才更新共同版本。要加入影片或音樂，先用個人剪接台製作。')}</small>`,
    d.tracks&&!d.live&&h`<section class="excerpt" data-track-consent>
      <strong>${t(multitrack(d)?'多軌共剪已開啟':'多軌共剪')}</strong>
      ${!multitrack(d)&&trackGrant()}
      ${d.mineTracks&&!d.peerTracks&&h`<small>${t('等候對方同意')}</small>`}
      ${!d.mineTracks&&d.peerTracks&&h`<small>${t('對方已同意多軌共剪。')}</small>`}
      ${!multitrack(d)&&d.proposal&&h`<small>${t('請先處理待審提案，再開啟多軌共剪。')}</small>`}
      ${allowed(d,'tracks')&&h`<div class="row">${button('tracks','開啟多軌共剪')}</div>`}
    </section>`,
    h`<div class="row">${danger('revoke','收回授權')}</div>`
  );
}
export function sources(rows,d){
  return stack(h`<h3>${t('這台裝置的專案')}</h3>`,note(),
    !rows.length&&h`<p>${t('尚無可用的片段。可以先從字卡開始。')}</p>`,
    rows.map((row,i)=>h`<article class="card">${overview(row.doc)}
      <small>v${row.rev} · ${stamp(row.updated)}</small>
      ${eligible(d,row.doc)?h`<div class="row">${button('select','繼續剪接',i)}</div>`:
        h`<small class="accent">${t(d?.tracks?'此專案需雙方先開啟多軌共剪。':'多軌共剪尚未開放，仍可在個人剪接台編輯。')}</small>`}</article>`),back());
}
export function editor(d,draft){
  const {doc,index,tab}=draft;
  const tabs={clip:'片段',title:'＋ 字卡',settings:'設定'};
  if(doc.music)tabs.music='配樂';
  const sounds=multitrack(d)&&[...assets(doc).values()].some(v=>v.kind==='audio');
  if(sounds)tabs.layers='多軌';
  const active=tab==='layer-split'?'layers':tab;
  const start=scenes(doc)[index]?.start||0;
  return stack(
    h`<div class="spread"><strong>${t('未送出的剪接草稿')}</strong>${back()}</div>
      <small>${t('草稿只暫存於這個視窗。切換應用或斷線前，請先另存。')}</small>`,
    overview(doc),
    doc.clips.length>0&&timeline(doc,index),
    h`<div class="row reel-tabs">${Object.entries(tabs).map(([k,v])=>button('tab',v,k,k===active?'selected':''))}</div>
      <section class="card">${sounds&&active==='layers'?
        soundFields(doc,draft.sound||0,tab==='layer-split',start,false):cutFields(doc,index,tab)}</section>`,
    h`<div class="row">${draft.past.length>0&&button('undo','復原')}
      ${draft.future.length>0&&button('redo','重做')}
      ${doc.clips.length>0&&button('keep','另存草稿到個人剪接台')}</div>`,
    h`<div class="row" data-next>${next(d,draft)}</div>`);
}
export function next(d,draft){
  if(d.live)return h`<small>${t('請先結束同步共剪，才能送出其他提案。')}</small>${back()}`;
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
    const render={spec:overview,music:soundtrack,layer,shot}[type];
    return h`<section class="joint-compare" data-change="${type}">
      <h4>${t(({spec:'設定',music:'配樂',layer:'附加音軌',shot:'片段'})[type])} ${n}</h4>
      <div class="diff">${side('目前版本',render,left)}${side('提案',render,right)}</div></section>`;
  });
}
export const audition=()=>h`<section data-screening class="reel-stack"><div class="row">${button('watch','本機試播')}</div></section>`;
export function list(doc){
  return stack(overview(doc),doc.music&&h`<div class="excerpt"><strong>${t('配樂')}</strong>${soundtrack(doc.music)}</div>`,
    layers(doc).map((a,i)=>h`<div class="excerpt"><b>${t('附加音軌')} ${i+1}</b>${layer(a)}</div>`),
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
export const labels={pair:'同意同步共剪',dissolve:'結束同步共剪',finish:'將同步草稿送審',approve:'採用提案',reject:'退回提案',withdraw:'撤回提案',submit:'送出提案',
  grant:'開啟共同剪接',tracks:'開啟多軌共剪',revoke:'收回授權',save:'另存到個人剪接台',keep:'另存草稿到個人剪接台'};
const changes0={
  pair:'我同意在這份合作中同步編輯共同版本的副本。',
  finish:'結束同步並將這份草稿交給對方審閱。採用後才會更新共同版。',
  dissolve:'撤回邀請或刪除雙方的同步草稿，保留已採用的共同版本。',
  approve:'這份提案會替換目前共同版。已另存的個人專案不會改動。',
  reject:'退回後移除提案，保留共同版本。',
  withdraw:'撤回後移除提案，保留共同版本。',
  submit:'我有分享權，已核對清單、素材指紋和收件人。',
  tracks:'同意在這份合作啟用多軌。每份提案仍須另外確認。',
  grant:'同意後可互相提交剪輯清單。作品不會自動公開。',
  revoke:'這會清除雙方的共同清單、未送出的剪接草稿與待審提案。',
  save:'會建立新的個人專案。若有素材，請在個人剪接台重新選取相同原檔。',
  keep:'會建立新的個人專案。若有素材，請在個人剪接台重新選取相同原檔。'
};
export function confirm(d,op,draft){
  const doc=op==='finish'?d.live.work:op==='dissolve'?d.live.work||d.plan:['save','pair'].includes(op)?d.plan:op==='submit'||op==='keep'?draft.doc:d.proposal;
  return stack(h`<h3>${t(labels[op])}</h3>`,doc&&overview(doc),
    op==='pair'&&liveNotice(),op==='pair'&&expiry(),
    ['submit','grant','approve','tracks'].includes(op)&&note(),op==='tracks'&&trackGrant(),
    ['revoke','grant','tracks'].includes(op)&&expiry(),
    h`<form data-cut="confirm">
      <label class="joint-check"><input type="checkbox" name="yes" required>${t(changes0[op])}</label>
      <div class="row">${button('return','取消')}<button type="submit" class="ink">${t(labels[op])}</button></div></form>`);
}

function liveNotice(){
  return h`<p>${t('兩人各自同意後才會開始。只有按下同步的區段會交給對方。')}</p>
    <small>${t('可改字幕、剪點、配樂與音軌。新增或重排素材請另開提案。')}</small>
    <small>${t('同一份草稿留到授權到期。任一人可提前結束，已採用的版本不變。')}</small>`;
}
function liveOptions(d){
  const q=d.live;
  return h`<article class="card reel-stack" data-live-options>
    <strong>${t('同步共剪')}</strong>
    ${q?.id?h`${overview(q.work)}<div class="row">${primary('studio','開啟同步草稿')}${button('compare-live','比對共同版')}</div>`:liveNotice()}
    ${q&&!q.id&&h`<small>${t(q.mine?'等候對方同意':'對方邀請你同步共剪。')}</small>`}
    <div class="row">${allowed(d,'pair')&&primary('pair',q?'接受邀請':'邀請同步共剪')}
      ${q&&danger('dissolve',q.id?'結束同步共剪':q.mine?'撤回邀請':'拒絕')}</div></article>`;
}
const heading=slot=>{
  const kind=slotKind(slot);
  return t(({clip:'片段',settings:'設定',music:'配樂',layer:'附加音軌'})[kind])+
    (kind==='clip'||kind==='layer'?' '+(indexOf(slot)+1):'');
};
export function progress(d,s){
  const {last,work,byMe}=d.live;
  return h`<div class="spread"><strong>${t('同步草稿')}</strong>${back()}</div>
    <div class="spread"><b>${heading(s.slot)} · #${revision(d.live,s.slot)}</b>
      <small>${clock(duration(work))} · ${t('共同版本')} v${d.version}</small></div>
    ${last&&h`<small>${t(byMe?'你剛剛同步了':'對方剛剛同步了')} · ${heading(last)}</small>`}
    ${!current(d.live,s)&&h`<small role="status" class="accent" data-conflict>${t('此區段已變更。你的輸入仍在，請比對後再同步。')}</small>`}`;
}
export function studio(d,s){
  const doc=d.live.work,k=slotKind(s.slot),n=indexOf(s.slot);
  const tabs={clip:'片段',settings:'設定'};
  if(doc.music)tabs.music='配樂';
  if(doc.layers)tabs.layer='多軌';
  return stack(h`<div class="reel-stack" data-live-progress aria-live="polite">${progress(d,s)}</div>
      <small>${t('輸入只留在這個視窗。預覽後確認同步，對方才看得到。')}</small>`,
    timeline(doc,s.clip),
    h`<div class="row reel-tabs">${Object.entries(tabs).map(([key,text])=>button('live-tab',text,key,k===key?'selected':''))}</div>
      <section class="card" data-live-block="${s.slot}">${k==='layer'?
        soundFields(doc,n,false,scenes(doc)[s.clip].start,false,true):cutFields(doc,n,k,true)}</section>
      <div class="row">${button('compare-live','比對共同版')}${danger('dissolve','結束同步共剪')}</div>`);
}
export function sync(d,s){
  const {doc,identical,stale}=s.review;
  return stack(h`<div class="spread"><strong>${heading(s.slot)} · ${t('預覽修改')}</strong>${back()}</div>`,
    stale&&h`<p role="alert" class="accent" data-conflict>${t('此區段已變更。你的輸入仍在，請比對後再同步。')}</p>`,
    identical?h`<p>${t('內容和同步草稿相同。')}</p>`:changes(d.live.work,doc),
    stale&&h`<small>${t('只帶入你改過的欄位。兩人都改過的欄位會顯示你的版本。')}</small>`,
    !identical&&!stale&&h`<small>${t('只更新雙方的同步草稿，正式共同版保持原樣。')}</small>`,
    h`<div class="row">${button('return','繼續修改')}${(identical||stale)&&button('reset','使用最新內容')}
      ${!identical&&(stale?primary('reconcile','重新核對我的修改'):primary('sync','確認同步此區段'))}</div>`);
}
export function liveProof(d){
  const work=d.live.work;
  return stack(h`<div class="spread"><strong>${t('同步草稿')}</strong>${back()}</div>`,
    overview(work),audition(),changes(d.plan,work),h`<details><summary>${t('同步草稿')}</summary>${list(work)}</details>`,
    h`<div class="row">${button('return','返回')}${allowed(d,'finish')&&primary('finish','將同步草稿送審')}</div>`);
}
