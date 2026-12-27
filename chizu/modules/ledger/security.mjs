import {exportLedger} from './deferred.mjs';
import {html} from '../../core/lib.mjs';
import {usePane} from '../../core/router.mjs';
import {settings} from '../../core/settings.mjs';
import {walletSyncLabel} from '../sync/wallet-access.mjs';
import {me} from '../../core/account.mjs';
import {areaOf,readState,writeState} from '../../core/privacy.mjs';
import {isOn} from '../../core/registry.mjs';
import {Btn,Icon,Field,Toggle} from '../../core/ui.mjs';
import {close,lock,anySeparate} from './lock.mjs';
import {openSafe,openBackup,restore} from './safe.mjs';
import {books} from './split.mjs';
import {acceptsBook,acceptsPersonal} from './ai-access.mjs';
import * as L from './data.mjs';

const time=d=>new Date(d).toLocaleString('zh-TW',{hour12:false});
export function Security({at}){
  const pane=usePane(),open=key=>()=>pane.go(at(key)),visit=path=>()=>pane.go(path);
  const sync=settings.get('sync.to'),backup=settings.get('ledger.backupAt');
  const u=me.value,privacy=areaOf('money'),on=lock.value.on,read=readState(privacy),write=writeState(privacy);
  const ranges=[acceptsPersonal()&&'個人收支與資產',...books().filter(acceptsBook).map(b=>b.title)].filter(Boolean);
  const row=(label,icon,run,hint)=>html`<button type="button" onClick=${run}>
    <${Icon} n=${icon}/><div><b>${label}</b><small>${hint}</small></div><${Icon} n="caret-right"/></button>`;
  return html`<div class="le-profile le-security">
    <div class="le-main">
      <section class="le-card">
        <header><h2>錢包隱私</h2>${(on||anySeparate())&&html`<${Btn} size="s" icon="lock" onClick=${()=>close()}>現在上鎖</${Btn}>`}</header>
        <${Field} row label="隱藏金額和憑證"><${Toggle} label="隱藏金額和憑證" on=${L.veiled()} onChange=${on=>settings.set('ledger.veil',on||undefined)}/></${Field}>
        <p class="cz-dim">本機鎖限制畫面和工具存取。匯出完整資料時，可另外用密碼加密備份。</p>
      </section>
      <section class="le-card le-options">
        ${row('密碼、指紋與 AI 權限','shield-check',openSafe,on?lock.value.bio?'密碼和裝置驗證已開啟':'密碼鎖已開啟':'尚未開啟整個錢包的密碼鎖')}
        ${row('操作歷史','history',open('audit'),'查看本機變更與復原紀錄')}
        ${row('回收站','trash',open('recycle'),'查看及還原最近刪除的紀錄')}
      </section>
      <section class="le-card">
        <header><h2>芝芝可使用的資料</h2><${Btn} size="s" onClick=${openSafe}>調整</${Btn}></header>
        <dl class="le-pairs">
          <div><dt>AI 讀取</dt><dd>${read==='off'?'不開放':'先詢問'}</dd></div>
          <div><dt>AI 修改</dt><dd>${write==='off'?'不開放':'逐次確認'}</dd></div>
          <div><dt>銀行授權</dt><dd>未連接銀行</dd></div>
        </dl>
        ${read!=='off'&&html`<p class="cz-dim">${ranges.length?'允許詢問的範圍包括'+ranges.join('、')+'。':'沒有開放的帳本。'}</p>`}
        <p class="cz-dim">銀行卡由你自行登記，僅供記帳。匯入檔案不會建立銀行連線，也不會代扣款項。</p>
      </section>
    </div>
    <div class="le-main">
      <section class="le-card le-options"><header><h2>資料與備份</h2></header>
        ${row('匯出帳單','download',()=>exportLedger(),'CSV、Excel、PDF、JSON')}
        ${row('加密備份','file-lock',openBackup,backup?'最近建立於 '+time(backup):'備份整個錢包，可選擇附上照片')}
        ${row('WebDAV 加密備份','cloud-arrow-up',()=>import('./cloud-backup.mjs').then(m=>m.openCloud()),
          settings.get('ledger.davAt')?'最近上傳於 '+time(settings.get('ledger.davAt')):'單獨保存錢包版本與還原預覽')}
        ${row('從備份還原','history',restore,'輸入備份密碼，在寫入前核對內容')}
        ${isOn('sync')&&row('同步與完整備份','cloud-arrow-up',visit('#/sync'),sync?(walletSyncLabel()+' · '+({dav:'WebDAV',folder:'資料夾',s3:'S3'}[sync.type]||'同步')):'尚未設定同步 · 可選用 WebDAV 或其他儲存位置')}
        <p class="cz-dim">起司錢包同步預設關閉，可在加密空間另行開啟。手動備份芝芝時，可另選「包含起司錢包」。</p>
      </section>
      <section class="le-card le-options">
        <header><h2>帳號與裝置</h2></header>
        ${row('帳號與會員','user',visit('#/settings/account'),u.signedIn?u.name||'餘溫帳號':'本機模式 · 不登入也能記帳')}
        ${row('裝置管理','laptop',visit('#/settings/devices'),'本機名稱與曾經同步的裝置')}
        ${row('會員與虹幣','coins',open('usage'),'錢包 AI 任務、費用試算和每日預算')}
        ${isOn('agents')&&row('AI 用量與虹幣','coins',visit('#/agents/usage'),'餘額、使用明細、費用試算與每日預算')}
        <p class="cz-dim">手動記帳、銀行卡管理、基本統計、匯入匯出不消耗虹幣。既有紀錄隨時可查。</p>
      </section>
    </div>
  </div>`;
}
