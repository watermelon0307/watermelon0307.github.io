import {h} from '../shared/markup.mjs';
import {t} from './strings.mjs';
import {candidateKey,knownKey} from './keys.mjs';

const S=window.YWRelease,H=S.handoff,K=window.YWDevKit;
const check=v=>K.check(v,'bad_handoff');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const nonce=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s);
const q=s=>document.querySelector('#sheet '+s);
const part=(title,value)=>h`<div class="key-print"><small>${t(title)}</small><code dir="ltr">${value}</code></div>`;

// This is a visual comparison, not an authentication token. The replacement
// device never sends the typed phrase to the service or stores it in a draft.
async function compareCode(record){
  const text=JSON.stringify([record.format,record.issuer,record.app,record.replacement,record.nonce]);
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest,0,6),x=>x.toString(16).padStart(2,'0')).join('').toUpperCase();
}

export function exchange({request,valid,guard,dialog,buttons}){
  async function status(n,issuer,app){
    const data=await request(n,'station',{app});
    check(data?.issuer===issuer&&data.app===app&&Number.isSafeInteger(data.server)&&data.server>0);
    const {server,key,version,pending}=data;
    if(key===null){
      check(version===null&&pending===null&&Array.isArray(data.history)&&!data.history.length);
      return {issuer,app,key,version,server,pending:null,history:[]};
    }
    K.manifest({api:1,id:app,version,permissions:[]});
    const history=await H.lineage(issuer,app,key,data.history);
    if(history.length)check(K.compare(version,history.at(-1).version)>=0);
    let live=null;
    if(pending!==null){
      check(['request','approval'].includes(pending?.state));
      const r=await H.validate(pending.record,pending.state==='request'?1:2);
      check(r.previous===key&&r.issuer===issuer&&r.app===app&&r.seq===history.length+1&&r.version===version&&
        r.expires>server&&r.expires<=server+900&&!history.some(item=>item.previous===r.replacement));
      live={state:pending.state,record:r};
    }
    guard(n);
    return {issuer,app,key,version,server,history,pending:live};
  }
  const consent=(action,label)=>h`
    <label class="check"><input id="key-accept" type="checkbox">
      ${t('我已核對應用與兩台裝置，了解啟用後原裝置不能再發行這個應用。')}</label>
    <button type="button" class="ink" data-do="sdk-key-${action}" disabled>${t(label)}</button>`;
  function historyPanel(state){
    return state.history.length?h`<details><summary>${t('已啟用的移交')} · ${state.history.length}</summary>
      <ol dir="ltr">${state.history.map(r=>h`<li>v${r.version} · ${r.previous.slice(2,12)}… → ${r.replacement.slice(2,12)}…</li>`)}</ol>
      </details>`:'';
  }
  async function open(n,row,notice=''){
    check(row.mine);
    const state=await status(n,row.issuer,row.app);
    check(state.key);
    const {app,key,version,history,pending}=state;
    const active=!!await knownKey(state,()=>valid(n));
    const receiving=pending&&!!await knownKey(state,()=>valid(n),true);
    const info={kind:'exchange',row,state};
    const primary=await S.fingerprint(key);
    let body;
    if(!pending){
      body=active?h`<p>${t('這台裝置可發行。請用新裝置登入同一帳號，開啟同一應用並申請換機，再回來重新整理。')}</p>`:
        history.length===H.limit?h`<p>${t('已達這個應用的換機上限。')}</p>`:
        h`<p>${t('這台裝置未持有目前的發行金鑰。申請後會在此建立新金鑰，請在十五分鐘內用原裝置核准，再回此處啟用。')}</p>
          <p>${t('請保留兩邊的瀏覽器資料。私鑰不會匯出或備份。遺失原裝置時無法移交。')}</p>
          ${consent('request','在這台裝置申請')}`;
    }else{
      const r=pending.record,approved=pending.state==='approval';
      const until=new Date(r.expires*1000).toLocaleTimeString();
      const finger=await S.fingerprint(r.replacement);
      const code=await compareCode(r);
      body=h`<div class="flex"><strong>${t(approved?'等待新裝置啟用':'等待原裝置核准')}</strong>
        <small>${t('到期時間')} · ${until}</small></div>
        ${part('新金鑰指紋',finger)}
        ${receiving?(approved?h`<p>${t('啟用後只能由此裝置簽署新版本。舊版、審核與其他應用不變。')}</p>${consent('activation','啟用新金鑰')}`:
          h`<div class="pairing"><small>${t('只在自己的原裝置輸入這組比對碼。')}</small>
            <code data-code dir="ltr">${code.match(/.{4}/g).join(' ')}</code></div>`):
          active&&!approved?h`<p>${t('請核對兩邊的新金鑰指紋，輸入新裝置顯示的十二碼。若不是本人申請，請取消。')}</p>
             <label>${t('新裝置比對碼')}<input id="key-code" maxlength="18" dir="ltr" autocomplete="off" spellcheck="false"
               autocapitalize="characters" placeholder="XXXX XXXX XXXX"></label>
             ${consent('approval','核准換機')}`:
            h`<p>${t(approved?'請在申請的裝置重新整理並啟用。':'請用原先的裝置和瀏覽器核准換機。')}</p>`}
        ${buttons('sdk-key-cancel','取消申請','danger')}`;
    }
    guard(n);
    dialog('移交發行權',h`<div class="stack exchange">
      <p role="status" class="key-busy">${t('正在核對換機資料…')}</p>
      ${notice&&h`<p role="status">${t(notice)}</p>`}
      <strong>${t('目前最新版本')} · v${version}</strong><code dir="ltr">${app}</code>
      ${part('目前金鑰指紋',primary)}
      ${buttons('sdk-key-refresh','重新整理')}
      <p>${t('移交只影響此應用。新發行的版本會附上公開金鑰、版本號和雙方簽章供下載者核對。')}</p>
      ${body}${historyPanel(state)}</div>`,info);
  }

  async function act(cmd,n,info){
    check(info?.kind==='exchange');
    const {row,state}=info;
    if(cmd==='refresh')return open(n,row);
    const old=state.pending?.record;
    if(cmd==='cancel'){
      check(old);
      return dialog('取消申請',h`<code dir="ltr">${row.app}</code>
        <p>${t('停止這次移交，原金鑰仍可發行。之後可以重新申請。')}</p>
        <div class="flex">${buttons('sdk-key-refresh','返回')}
        ${buttons('sdk-key-decline','確認取消','danger')}</div>`,{...info,cancel:true});
    }
    const step=cmd==='decline'?'cancel':cmd;
    if(step==='cancel')check(info.cancel===true&&old);
    else if(!q('#key-accept')?.checked)return;
    if(step==='approval'){
      check(old);
      const entered=q('#key-code')?.value?.replace(/[ -]/g,'').toUpperCase();
      K.check(entered===await compareCode(old),'pair_code');
    }
    const current=()=>valid(n);
    const fresh=await status(n,state.issuer,state.app);
    K.check(fresh.key===state.key&&fresh.version===state.version&&same(fresh.history,state.history)&&
      same(fresh.pending,state.pending),'handoff_changed');
    let record;
    if(step==='request'){
      check(!old&&fresh.history.length<H.limit&&!await knownKey(fresh,current));
      const pair=await candidateKey(fresh,current);
      record=await H.endorse({format:H.protocol,issuer:fresh.issuer,app:fresh.app,version:fresh.version,
        seq:fresh.history.length+1,previous:fresh.key,replacement:await S.publicKey(pair),
        nonce:K.random(),expires:fresh.server+900},step,pair);
    }else if(step==='cancel'){
      record={nonce:old.nonce};
    }else{
      check(old&&((step==='approval'&&state.pending.state==='request')||
        (step==='activation'&&state.pending.state==='approval')));
      const pair=await knownKey(state,current,step==='activation');
      K.check(pair,'signer_missing');
      record=await H.endorse(old,step,pair);
    }
    let reply;
    try{
      reply=await request(n,'handoff',{step,app:state.app,record,confirm:true});
    }catch(e){
      guard(n);
      if(['offline','timeout','error','invalid'].includes(e.code))
        throw Error('check_station');
      throw e;
    }
    check(nonce(reply?.nonce)&&reply.nonce===record.nonce&&typeof reply.duplicate==='boolean'&&
      ['request','approval','activation','cancel'].includes(reply.state));
    const notice=reply.state==='cancel'?'已取消換機。':reply.state==='activation'?'已完成換機。':'';
    try{await open(n,row,notice);}
    catch(e){guard(n);throw Error('check_station',{cause:e});}
  }
  return {open,act,status};
}
