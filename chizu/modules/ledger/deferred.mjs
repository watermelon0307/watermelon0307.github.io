// 獨立錢包可直接進入任一分頁。首頁和記一筆不必等報表、圖表、圖鑑或 3D 的相依模組。
import {html,signal,useEffect,useState} from '../../core/lib.mjs';
import {me} from '../../core/account.mjs';
import {Btn,Spinner,toast} from '../../core/ui.mjs';
import {route,split} from '../../core/router.mjs';
import {lock,shut} from './lock.mjs';

const failure='這一頁沒有載入成功，重新整理再試一次。';
export function screen(load,name,{chart=false}={}){
  const ready=signal(null);
  return function DeferredPage(props){
    const View=ready.value,[failed,setFailed]=useState(false);
    useEffect(()=>{
      if(ready.peek())return;
      let live=true;
      load().then(m=>{
        if(m[name])ready.value=m[name];
        else if(live)setFailed(true);
      },()=>{if(live)setFailed(true);});
      return ()=>{live=false;};
    },[]);
    if(View)return html`<${View} ...${props}/>`;
    if(failed&&chart)return html`<p role="status" class="cz-dim">圖表載入失敗，請連線後重新整理。</p>`;
    if(failed)return html`<div role="alert" class="le-card">
      <p>${failure}</p><${Btn} onClick=${()=>location.reload()}>重新整理</${Btn}>
    </div>`;
    return html`<div role="status" class="le-loading" style=${chart?{minHeight:props.height}:null}><${Spinner} label=${chart?'圖表載入中':'載入中'}/></div>`;
  };
}

// 帳戶清單不需要圖表。只有展開餘額明細或報告才下載要用的圖種，
// 單一圖表暫時無法取得時，其餘帳目、編輯與匯出仍可使用。
export const LineChart=screen(()=>import('../../charts/line.mjs'),'LineChart',{chart:true});
export const BarChart=screen(()=>import('../../charts/bar.mjs'),'BarChart',{chart:true});
export const Heatmap=screen(()=>import('../../charts/heatmap.mjs'),'Heatmap',{chart:true});

// 表單載入期間若切換主體、頁面或上鎖，不在新的畫面彈出舊操作。
export function action(load,name){
  let latest=0;
  return async(...args)=>{
    if(shut())return;
    // 先離開再回來仍是新頁面。載入期間連點兩下只開一個表單。
    const id=++latest,owner=me.peek().id,page=route.peek(),hash=location.hash;
    const side=split.peek(),gate=lock.peek();
    const active=()=>id===latest&&owner===me.peek().id&&page===route.peek()&&hash===location.hash
      &&side===split.peek()&&gate===lock.peek()&&!shut();
    const mod=await load().catch(()=>null);
    if(!active())return;
    if(typeof mod?.[name]!=='function'){toast(failure);return;}
    return mod[name](...args);
  };
}

// 共用入口保持同一套載入、權限及錯誤處理。開啟檔案時的目標帳本仍由各表單確認。
export const pickStatement=action(()=>import('./io.mjs'),'importCSV');
export const viewImports=action(()=>import('./io.mjs'),'historySheet');
export const exportLedger=action(()=>import('./export.mjs'),'openExport');
export const openAssign=action(()=>import('./assign.mjs'),'openAssign');
export const openAccount=action(()=>import('./accounts.mjs'),'openAccount');
export const receiveNote=action(()=>import('./incoming.mjs'),'incoming');
export const openSafe=action(()=>import('./safe.mjs'),'openSafe');
