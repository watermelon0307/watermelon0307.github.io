// 項目 id 對應餘溫的工具市集。這裡只提供搜尋與設定入口，服務能做什麼以實際讀到的清單為準。
import {html,useState} from '../../core/lib.mjs';
import {settings} from '../../core/settings.mjs';
import {openWarmth} from '../../core/account.mjs';
import {usePane} from '../../core/router.mjs';
import {Page,Btn,Icon,IconBtn,Note,Search,Empty,Section,sheet} from '../../core/ui.mjs';
import {localOnly} from '../../ai/providers.mjs';
import {addFromMarket} from './connect.mjs';

const kinds=['自備服務','社群橋接','供應商服務','餘溫內建'];
const catalogue=[
  ['yt','YouTube Data','影音','video',0,'查找影片、頻道和可用字幕。','使用能查詢 YouTube Data 的 MCP 服務。可用的字幕取決於影片授權。','youtube 影片 字幕'],
  ['bili','Bilibili','影音','film',1,'搜尋公開內容、影片資訊與字幕。','需另行設定相容的社群服務與 HTTP 橋接。請先確認資料來源與權限。','b站 bilibili 嗶哩哔哩'],
  ['xhs','小紅書','影音','book-open',1,'查閱可讀取的筆記與貼文。','使用唯讀服務。請勿將網站登入密碼或瀏覽器 Cookie 填入芝芝。','小红书 xiaohongshu rednote'],
  ['files','檔案','閱讀','folder',0,'在允許的資料夾中查找檔案。','只開放要用的目錄。若服務使用 stdio，需要自己的 HTTP 橋接。','filesystem 文件 目錄'],
  ['browse','網頁閱讀','閱讀','globe',0,'讀取網頁文字，整理文章重點。','需有提供搜尋或頁面讀取的服務，請不要分享私密網頁網址。','搜尋 摘要 網址 網路'],
  ['fetcher','Fetcher','閱讀','file-text',1,'用網頁閱讀工具擷取公開資料。','需先設定 Fetcher 的虛擬瀏覽器和本機橋接。網頁文字可能由第三方提供。','擷取 抓取 網頁'],
  ['amap','高德地圖','生活','map-pin',2,'搜尋地點、路線和附近設施。','請在餘溫查看服務的金鑰與轉送設定。查詢時只提供必要的地點。','地圖 地图 amap 行程 旅行'],
  ['baidu','百度地圖','生活','map',1,'規劃交通路線與查詢地點。','需自行設定地圖服務與本機橋接。查詢時只提供必要的位置。','百度地图 baidu 旅行'],
  ['wx','天氣服務','生活','cloud-sun',0,'查詢城市天氣、降雨與預報。','請使用提供天氣工具的服務。通常只需要城市名稱。','天气 氣象 weather 預報'],
  ['homea','Home Assistant','生活','house',0,'查詢自己授權的智慧家庭裝置。','先在自己的 Home Assistant 設定 MCP。建議從唯讀狀態查詢開始。','家庭 家居 裝置 homeassistant'],
  ['shop','購物比價','生活','shopping-bag',0,'比較商品價格和規格。','需自行設定能讀取商品資料的服務。請只開放查詢權限。','購物 歷史價格 單價'],
  ['img','創作工具','創作','image',0,'連接已授權的圖像與創作服務。','請先了解輸入素材會送往何處，以及服務本身的費用。','圖片 工作室 生成 創意'],
  ['mem','餘溫記憶','個人','brain',3,'查看餘溫記憶工具與授權方式。','在餘溫管理可用範圍，請逐項確認可以提供給角色的資料。','記憶 回憶 長期']
].map(([id,title,group,icon,source,description,setup,words])=>({id,title,group,icon,source,description,setup,words}));
const favorites=()=>new Set([].concat(settings.get('mcp.marketStars',[])));
function toggle(id){
  const next=favorites();
  if(next.has(id))next.delete(id);else next.add(id);
  settings.set('mcp.marketStars',catalogue.filter(x=>next.has(x.id)).map(x=>x.id));
}
function details(item){
  return sheet(({close})=>html`<div class="ag-market-details">
    <div><small>${item.group} · ${kinds[item.source]}</small><h3>${item.description}</h3></div>
    <p>${item.setup}</p>
    ${item.source<3&&html`<${Note}>送出連線設定後，芝芝才會向你提供的服務讀取工具清單。可在連接頁逐項停用。</${Note}>`}
    ${localOnly()?html`<${Note}>純本機模式已暫停對外連線。</${Note}>`:html`
      <${Btn} iconEnd="arrow-square-out" onClick=${()=>openWarmth('Connect.html','#market/'+item.id)}>在餘溫查看設定</${Btn}>
      ${item.source<2&&html`<${Btn} kind="primary" icon="plug" onClick=${()=>{close();addFromMarket(item.title);}}>填入自己的服務網址</${Btn}>`}
    `}
  </div>`,{title:item.title,icon:item.icon,size:'s'});
}
export function Market(){
  const pane=usePane(),[q,set]=useState(''),[group,pick]=useState('全部'),saved=favorites();
  const groups=['全部','收藏',...new Set(catalogue.map(x=>x.group))];
  const terms=q.normalize('NFKC').toLowerCase().trim().split(/\s+/).filter(Boolean);
  const rows=catalogue.filter(x=>{
    if(group==='收藏'&&!saved.has(x.id)||group!=='全部'&&group!=='收藏'&&group!==x.group)return false;
    const text=[x.title,x.words,x.group,x.description,kinds[x.source]].join(' ').toLowerCase();
    return terms.every(t=>text.includes(t));
  });
  return html`<${Page} title="MCP 市集" class="ag ag-market" back=${()=>pane.go('#/agents/connect')}>
    <div class="ag-market-title"><div><span lang="en">CHIZHI CONNECT</span><h2>探索工具</h2></div>
      <${Btn} icon="plus" size="s" disabled=${localOnly()} onClick=${()=>addFromMarket('')}>自訂服務</${Btn}>
    </div>
    <${Search} value=${q} onInput=${set} placeholder="搜尋工具、平台或用途"/>
    <nav aria-label="市集分類">${groups.map(g=>html`<button type="button" key=${g}
      aria-pressed=${g===group} onClick=${()=>pick(g)}>${g}</button>`)}</nav>
    ${localOnly()&&html`<${Note}>可以離線瀏覽和收藏。純本機模式已暫停連線。</${Note}>`}
    ${rows.length?html`<${Section} title=${(group==='全部'?'服務目錄':group)+' · '+rows.length} note="點選查看連線條件">
      <div class="ag-market-list">${rows.map(x=>html`<article key=${x.id}>
        <button type="button" onClick=${()=>details(x)} aria-label=${'查看'+x.title}>
          <i><${Icon} n=${x.icon}/></i>
          <div><strong>${x.title}</strong><small>${kinds[x.source]}</small></div>
          <p>${x.description}</p>
        </button>
        <${IconBtn} n="bookmark" on=${saved.has(x.id)}
          label=${(saved.has(x.id)?'取消收藏':'收藏')+x.title} onClick=${()=>toggle(x.id)}/>
      </article>`)}</div>
    </${Section}>`:html`<${Empty} small icon="bookmark" title=${q?'找不到符合的工具':'還沒有收藏'} text="換個搜尋詞，或從全部工具挑選。"/>`}
  </${Page}>`;
}
