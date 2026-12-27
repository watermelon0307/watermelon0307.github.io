import { html } from '../../core/lib.mjs';
import { Page } from '../../core/ui.mjs';
import { go } from '../../core/router.mjs';
import { shell } from '../../core/account.mjs';
import { isOn } from '../../core/registry.mjs';

const root = new URL('../../../', import.meta.url);
const assets = name => new URL('bluu/img/' + name, root).href;
const shortcuts = [
 ['kitchen-fridge','我的冰箱','庫存與效期','market/broccoli.webp'],
 ['kitchen-recipes','食譜','食材、時間與口味','feast/018.webp'],
 ['kitchen-plan','本週餐單','安排每天的餐桌','market/egg.webp'],
 ['kitchen-shop','採買清單','想買的食材','market/tomato.webp'],
 ['kitchen-market','食材圖鑑','四種語言與保存方式','market/strawberry.webp'],
 ['kitchen-theater','料理劇場','和布嚕看料理演出','feast/012.webp']
];
function openBlue(tab) {
  // Only static destinations. No profile, title or record data in navigation URLs.
  try {
    if (parent !== window && parent.location.pathname === new URL('os/Chizu.html', root).pathname && parent.WOS?.go) {
      parent.WOS.go(new URL('os/Bluu.html#' + tab, root).href); return;
    }
  } catch { /* 獨立開啟 */ }
  const host = shell();
  if (host) host.WarmthOS.nav(new URL('os/Bluu.html#' + tab, root).href);
  else location.assign(new URL('os/Bluu.html#' + tab, root));
}
export default function Kitchen() {
  const link = (key,name) => isOn(key) && html`<button onClick=${() => go('#/' + key)}>${name}<span aria-hidden="true">›</span></button>`;
  return html`<${Page} class="cz-kitchen" title="小廚房">
    <div class="ck-place">
      <button class="ck-hero" onClick=${() => openBlue('kitchen')}>
        <span><small>BLUU. × CHIZU</small><strong>今天吃什麼？</strong><b>進入布嚕小廚房 <i aria-hidden="true">›</i></b></span>
        <img src=${assets('launcher-192.png')} alt="" width="150" height="150" />
      </button>
      <div class="ck-tools">${shortcuts.map(([to,n,sub,file]) => html`<button key=${to} onClick=${()=>openBlue(to)}>
        <img src=${assets(file)} width="64" height="64" alt="" /><span><b>${n}</b><small>${sub}</small></span>
      </button>`)}</div>
      <button class="ck-pair" onClick=${() => openBlue('chizu')}>
        <img src=${assets('market/cheese.webp')} alt="" width="54" height="54" />
        <span><b>布嚕與芝芝</b><small>選擇要交給芝芝的採買、餐點、支出與日程</small></span><i aria-hidden="true">›</i>
      </button>
      <nav class="ck-local">${link('eat','吃什麼')}${link('tasks','待辦')}${link('calendar','日程')}${link('ledger','收支管理')}</nav>
      <p class="cz-dim">冰箱、食譜與餐單會開啟這個身分在 Bluu. 的原始資料。要新增芝芝的項目，先預覽再確認。</p>
    </div>
  </${Page}>`;
}
