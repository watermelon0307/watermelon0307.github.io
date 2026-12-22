import {h,set} from '../shared/markup.mjs';
import {t} from './strings.mjs';
import {signature,capabilities} from './player.mjs';
import {publishingKey} from './keys.mjs';
import {exchange} from './handoff.mjs';

const M=window.WarmthMarket,K=window.YWDevKit,S=window.YWRelease;
const appStatus={approved:'已上架',pending:'審核中',hidden:'已隱藏',rejected:'未通過',withdrawn:'已撤回'};
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const validId=x=>typeof x==='string'&&/^[1-9]\d{0,17}$/.test(x);
const credit=s=>t(s.rights==='original'?'原創':'已取得發行授權');
const check=value=>K.check(value,'bad_release');
export function publisher(s) {
  return h`<details><summary>${t('發行資訊')} · ${credit(s)}</summary>
    <div class="stack"><small>${t('發行者')} · SHA-256</small><code dir="ltr">${s.issuer}</code>
      <small>${t('發行金鑰')} · SHA-256</small><code dir="ltr">${s.fingerprint}</code>
      ${s.transfers>0?h`<small>${t('已核對的移交')} · ${s.transfers}</small>`:''}
    </div></details>`;
}
export async function stamped(pkg,seal,history) {
  const checked=await S.handoff.authorize(pkg,seal,history);
  return {...checked.seal,transfers:checked.history.length,fingerprint:await S.fingerprint(checked.seal.key)};
}
const credentials=()=>{
  const id=M.account()?.id;
  K.check(typeof id==='string'&&/^[0-9a-f-]{36}$/i.test(id),'sign_in');
  return id;
};
async function item(raw,issuer,mine) {
  check(raw&&validId(raw.id)&&hex(raw.issuer)&&hex(raw.pin)&&Object.hasOwn(appStatus,raw.status)&&
    ['original','licensed'].includes(raw.rights)&&raw.mine===(raw.issuer===issuer)&&
    (mine?raw.mine:raw.status==='approved')&&Number.isSafeInteger(raw.bytes)&&raw.bytes>0&&raw.bytes<=400000&&
    typeof raw.name==='string'&&typeof raw.author==='string'&&typeof raw.description==='string');
  const sdk=K.manifest({api:1,id:raw.app,version:raw.version,permissions:raw.permissions});
  return {...raw,sdk,fingerprint:await S.fingerprint(raw.key)};
}
export function editions({main,dialog,notify,buttons,foreground,show,install}) {
  let mine=false,query='',pages=[null],next=null,items=[],ctl=new AbortController(),owner=M.owner();
  const $=q=>document.querySelector(q);
  const valid=n=>foreground(n)&&owner===M.owner()&&!ctl.signal.aborted;
  const guard=n=>K.check(valid(n),'profile_changed');
  const handoff=exchange({request,valid,guard,dialog,buttons});
  function reset(clear=false) {
    ctl.abort();
    ctl=new AbortController();
    if(clear||owner!==M.owner()){
      owner=M.owner();mine=false;query='';pages=[null];next=null;items=[];
    }
  }
  async function request(n,verb,body) {
    guard(n);
    const result=await M.sdk(verb,body,ctl.signal);
    guard(n);
    return result;
  }
  async function catalog(n,find) {
    const uid=credentials();
    const data=await request(n,'catalog',find);
    check(data.issuer===await S.issuer(uid)&&Array.isArray(data.items)&&data.items.length<=20&&
      (data.next===null||validId(data.next)));
    guard(n);
    return data;
  }
  function card(row) {
    return h`<article class="stack sheet" data-edition="${row.id}">
      <div class="flex"><h3>${row.name}</h3><span class="pill">${t(appStatus[row.status])}</span></div>
      <strong>${row.author} · v${row.version}</strong><code dir="ltr">${row.app}</code>
      ${row.description?h`<p>${row.description}</p>`:''}
      ${capabilities(row.sdk)}
      <small>${row.bytes} B · #${row.id} · ${new Date(row.published).toLocaleDateString()}</small>
      ${publisher(row)}
      ${mine&&row.review?h`<p class="warn">${row.review}</p>`:''}
      <div class="flex">
        ${row.status==='approved'?buttons('sdk-get','檢視版本','ink'):''}
        ${mine&&row.mine?buttons('sdk-key','移交發行權'):''}
        ${row.mine?(mine&&row.status!=='withdrawn'?buttons('sdk-take','撤回','danger'):''):buttons('sdk-flag','檢舉')}
      </div></article>`;
  }
  async function browse(n) {
    const data=await catalog(n,{mine,query,before:pages.at(-1)});
    const results=await Promise.all(data.items.map(x=>item(x,data.issuer,mine)));
    guard(n);
    items=results;next=data.next;
    set(main,h`<div class="max stack">
      <div class="flex"><h2>${t(mine?'我的投稿':'已審核應用')}</h2>
        <div class="flex">${buttons('sdk-toggle',mine?'已審核應用':'我的投稿')}${buttons('refresh','重新整理')}</div></div>
      <small>${t('簽章可核對發行來源，無法保證身分、著作權或安全性。')}</small>
      <div class="sdk-search">
      <label>${t('搜尋作品')}<input maxlength="64" type="search" id="find-sdk" value="${query}"></label>
      ${buttons('sdk-search','搜尋','ink')}</div>
      <div class="grid">${results.length?results.map(card):h`<p class="sheet">${t('沒有符合的作品。')}</p>`}</div>
      <div class="flex">${pages.length>1?buttons('sdk-back','上一頁'):''}
        ${next?buttons('sdk-next','下一頁'):''}</div>
    </div>`);
  }
  // Only public catalog metadata is requested before the explicit decision.
  async function prepare(n,p) {
    K.check(p.author,'release_credit');
    const {issuer}=await catalog(n,{mine:true,query:'',before:null});
    const pin=await K.digest(p);
    guard(n);
    dialog('發行前核對',h`<h3>${p.name} · ${p.author}</h3>
      <p>${p.description}</p>${signature(p,pin)}${capabilities(p.sdk)}
      <details><summary>${t('檢視程式')}</summary><pre class="code" dir="ltr">${p.html}</pre></details>
      <p>${t('審核人員會看到完整程式。通過後，登入者可查看、下載並保留程式和署名。請移除密鑰和私人資料。')}</p>
      <p class="warn">${t('首次送審會在這個瀏覽器建立金鑰，不會備份。換機前請在「我的投稿」移交發行權。原金鑰遺失後將無法更新同一 ID。')}</p>
      <small>${t('發行者')} · SHA-256</small><code dir="ltr">${issuer}</code>
      <fieldset class="stack"><legend>${t('權利聲明')}</legend>
        <label class="check"><input type="radio" name="rights" value="original">${t('原創')}</label>
        <label class="check"><input type="radio" name="rights" value="licensed">${t('已取得發行授權')}</label>
      </fieldset>
      <label class="check"><input type="checkbox" id="confirm-release">${t('我有權發行，並同意審核通過後公開上述內容。')}</label>
      <button type="button" class="ink" data-do="sdk-send" disabled>${t('簽署並送審')}</button>`,
      {kind:'submit',issuer,p,pin,operation:K.random()});
  }
  async function submit(n,info) {
    const rights=$('[name=rights]:checked')?.value;
    if(info?.kind!=='submit'||!rights||!$('#confirm-release')?.checked)return;
    const {p,pin,issuer,operation}=info;
    guard(n);
    const state=await handoff.status(n,issuer,p.sdk.id);
    const pair=await publishingKey(state,()=>valid(n));
    guard(n);
    const signed=await S.sign(p,issuer,rights,pair);
    check(signed.seal.pin===pin);
    const receipt=await request(n,'submit',{...signed,operation,confirm:true});
    check(receipt.pin===pin&&validId(receipt.id)&&typeof receipt.duplicate==='boolean'&&
      Object.hasOwn(appStatus,receipt.status));
    mine=true;query='';pages=[null];
    const feedback=t(receipt.duplicate?'已確認先前的投稿。':'已收到投稿。')+' #'+receipt.id+' · '+t(appStatus[receipt.status]);
    // A failed refresh cannot turn an acknowledged submission into a second send.
    try{await show('shelf');}finally{if(owner===M.owner()&&foreground(n+1))notify(feedback);}
  }
  async function fetchEdition(n,row) {
    const {id,pin}=row;
    const data=await request(n,'fetch',{id,pin});
    const {pkg,seal,history}=await S.handoff.authorize(data.pkg,data.seal,data.history);
    check(seal.issuer===row.issuer&&data.id===id&&seal.pin===pin&&seal.key===row.key&&seal.rights===row.rights&&
      pkg.author===row.author&&pkg.name===row.name&&pkg.description===row.description&&
      JSON.stringify(pkg.sdk)===JSON.stringify(row.sdk)&&new TextEncoder().encode(K.serialize(pkg)).length===row.bytes);
    guard(n);
    return {pkg,seal,history};
  }
  function reportDialog(row) {
    const reasons=[['privacy','個人資料'],['malware','可疑程式'],['copyright','侵權'],['other','其他']];
    dialog('檢舉',h`<strong>${row.name} · v${row.version}</strong>
      <label>${t('原因')}<select id="sdk-reason">${reasons.map(([id,v])=>h`<option value="${id}">${t(v)}</option>`)}</select></label>
      <label>${t('補充說明，請勿填寫私人資料。')}<textarea id="sdk-detail" rows="4" maxlength="300"></textarea></label>
      ${buttons('sdk-report','送出檢舉','danger')}`,{kind:'report',row});
  }
  async function act(k,b,n,info) {
    if(k==='sdk-send')return submit(n,info);
    if(k.startsWith('sdk-key-'))return handoff.act(k.slice(8),n,info);
    if(k==='sdk-back'||k==='sdk-next'||k==='sdk-search'||k==='sdk-toggle'){
      if(k==='sdk-back'&&pages.length>1)pages.pop();
      if(k==='sdk-next'&&next)pages.push(next);
      if(k==='sdk-search'){query=$('#find-sdk').value.trim();pages=[null];}
      if(k==='sdk-toggle'){mine=!mine;query='';pages=[null];}
      return show('shelf');
    }
    guard(n);
    if(k==='sdk-withdraw'&&info?.kind==='withdraw'){
      const {id,pin}=info.row;
      const res=await request(n,'withdraw',{id,pin,confirm:true});
      check(res.id===id&&res.withdrawn===true);
      await show('shelf');
      if(valid(n+1))notify(t('已撤回'));
      return;
    }
    if(k==='sdk-report'&&info?.kind==='report'){
      const id=Number(info.row.id);
      check(Number.isSafeInteger(id)&&id>0);
      const res=await M.report({id,kind:$('#sdk-reason').value,reason:$('#sdk-detail').value.trim()},ctl.signal);
      guard(n);check(res.ok===true);
      await show('shelf');
      if(valid(n+1))notify(t('已收到檢舉。'));
      return;
    }
    const row=items.find(x=>x.id===b.closest('[data-edition]')?.dataset.edition);
    if(!row)return;
    if(k==='sdk-key'&&mine&&row.mine)return handoff.open(n,row);
    if(k==='sdk-take'&&row.mine&&row.status!=='withdrawn')return dialog('撤回',h`
        <strong>${row.name} · v${row.version}</strong>${signature(row,row.pin)}
        <p>${t('這一版將無法再次上架。已安裝的副本仍能使用。')}</p>
        ${buttons('sdk-withdraw','確認撤回','danger')}`,{kind:'withdraw',row});
    if(k==='sdk-flag'&&!row.mine)return reportDialog(row);
    if(k==='sdk-get'&&row.status==='approved'){
      const {pkg,seal,history}=await fetchEdition(n,row);
      return install(n,pkg,seal,{...row,transfers:history.length},history);
    }
  }
  return {prepare,browse,act,reset,fetchEdition,valid};
}
