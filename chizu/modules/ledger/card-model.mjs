import {html,useRef,useLayoutEffect,useState} from '../../core/lib.mjs';
import {Btn,Seg,Spinner,confirm,download} from '../../core/ui.mjs';
import {store} from '../../core/store.mjs';
import {me} from '../../core/account.mjs';
import {blobs} from '../../core/blobs.mjs';
import {missingEntries,veiled} from './data.mjs';
import {printFile,makePrints} from './card-print.mjs';
import {stage} from './card-stage.mjs';

const options=[
  {v:'front',label:'正面'}, {v:'angle',label:'斜看'},
  {v:'edge',label:'側邊'}, {v:'back',label:'背面'}
];
const release=prints=>prints?.forEach(c=>{c.width=0;c.height=0;});
async function prepare(design){
  let source=design.draft;
  if(!source&&design.img){
    if(!/^blob_[0-9A-Z]{26}$/.test(design.img))throw Error();
    source=await blobs.blob(design.img);
    if(!(source instanceof Blob))throw Error();
  }
  return makePrints({...design,source});
}

export function CardModel({design,source,owner,close}){
  const host=useRef(),current=useRef();
  const [pose,choose]=useState('angle'),[busy,setBusy]=useState(false);
  const [ready,setReady]=useState(false),[error,warn]=useState(''),[retry,setRetry]=useState(0);
  const valid=()=>owner===me.value.id&&!veiled()&&(!source||
    store.get(source.id)===source&&!source.deletedAt&&!missingEntries(source.id));
  const open=valid();
  useLayoutEffect(()=>{
    if(!open)return;
    const session={};
    current.current=session;
    warn('');setReady(false);choose('angle');
    prepare(design).then(prints=>{
      if(current.current!==session||!valid()){release(prints);return;}
      session.prints=prints;
      session.view=stage(host.current,prints,design.finish,choose);
      setReady(true);
    }).catch(()=>{
      if(current.current===session)warn('無法讀取卡面，請再試一次或重新匯入照片。');
    });
    return ()=>{
      current.current=null;
      session.view?.destroy();
      release(session.prints);
    };
  },[open,retry]);
  if(!open)return html`<div role="status"><p>卡片已變更或隱藏，請重新開啟預覽。</p>
    <${Btn} onClick=${()=>close()}>返回</${Btn}></div>`;
  const save=async model=>{
    const session=current.current;
    if(!session?.prints||busy||!valid())return;
    const allowed=()=>session===current.current&&valid();
    const ext=model?'GLB':'PNG';
    setBusy(true);warn('');
    try{
      if(!await confirm({title:model?'匯出立體卡片？':'匯出正面卡圖？',
        text:'檔案包含可見的插畫或照片取景，不含帳戶文字與金額。檔案未加密，請先檢查照片內容。',
        ok:'匯出 '+ext})||!allowed())return;
      const [front,back]=session.prints;
      let out=await printFile(front);
      if(model&&allowed()){
        const [{packCard},f,b]=await Promise.all([import('./card-glb.mjs'),out.arrayBuffer(),printFile(back).then(p=>p.arrayBuffer())]);
        if(!allowed())return;
        out=packCard(new Uint8Array(f),new Uint8Array(b),design.finish);
      }
      if(allowed())download(out,'CHEESE-MONEY.'+ext.toLowerCase());
    }catch{
      if(allowed())warn('無法匯出卡面，請再試一次。');
    }finally{if(current.current===session)setBusy(false);}
  };
  const act=name=>e=>current.current?.view?.[name](e);
  const finish={gloss:'亮面',foil:'珠光',matte:'霧面'}[design.finish];
  return html`<div class="le-form le-card-model">
    <div class="le-proof-desk" data-finish=${design.finish}>
      <div class="le-proof-stage" ref=${host} role="group" tabIndex=${ready?0:-1}
        aria-busy=${!ready&&!error} aria-keyshortcuts=${ready?'ArrowLeft ArrowRight ArrowUp ArrowDown Home End Enter':undefined}
        aria-label="拖曳或使用方向鍵翻轉卡片，按 Enter 重設角度"
        onPointerDown=${act('begin')} onPointerMove=${act('move')} onPointerUp=${act('end')}
        onPointerCancel=${act('end')} onLostPointerCapture=${act('end')} onKeyDown=${act('key')}></div>
      ${!ready&&!error&&html`<div class="le-proof-wait"><${Spinner} label="載入中"/></div>`}
    </div>
    ${error&&html`<p role="alert">${error}</p>`}
    ${ready&&html`<div class="le-design-row"><b>${finish}</b><span class="cz-dim">拖曳卡片，翻看不同角度</span></div>
      <${Seg} block label="卡片角度" options=${options} value=${pose} onChange=${act('set')}/>`}
    <footer>
      <${Btn} kind="plain" onClick=${()=>close()}>返回</${Btn}><span class="sp"/>
      ${ready&&html`<${Btn} disabled=${busy} onClick=${()=>save(false)}>卡面 PNG</${Btn}>
        <${Btn} kind="primary" disabled=${busy} onClick=${()=>save(true)}>模型 GLB</${Btn}>`}
      ${!ready&&error&&html`<${Btn} onClick=${()=>setRetry(retry+1)}>重試</${Btn}>`}
    </footer>
  </div>`;
}
