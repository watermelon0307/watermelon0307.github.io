import './tasks.js'
import { resume } from './editor.js'
import { $, icon, modal, dialog, tab, toast, download } from './common.js'
import './config.js'
import './viewport.js'
import { clearPanels } from './panels.js'
import { mountInApp } from './app-host.js'
mountInApp(icon, toast, dialog, download)
document.querySelectorAll('[data-i]').forEach((el) => (el.outerHTML = icon(el.dataset.i)))
document.querySelectorAll('button[title]').forEach((el) => {
  if (!el.textContent.trim()) el.setAttribute('aria-label', el.title)
})
$('close').onclick = () => dialog.close()
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close()
}
function theme(light) {
  document.documentElement.classList.toggle('light', light)
  document.querySelector('meta[name="theme-color"]').content = light ? '#faf9fd' : '#17171e'
  $('theme').innerHTML = icon(light ? 'moon' : 'sun')
  $('theme').setAttribute('aria-label', light ? '切換至深色主題' : '切換至淺色主題')
}
theme(localStorage.getItem('oc.light') === '1')
$('theme').onclick = () => {
  const light = !document.documentElement.classList.contains('light')
  theme(light)
  localStorage.setItem('oc.light', light ? '1' : '0')
}
$('help').onclick = () =>
  modal(
    'OC Studio 3D 使用說明',
    `
 <p><b>創作生成</b><br>點擊、拖曳或貼上全身立繪，也能用夜羽的範例。三視圖依序為正面、左側、背面，多角度再加右側。純色去背適合背景單一的圖片。帶鎖規格僅供試算。</p>
 <p><b>角色預覽</b><br>範例為三張獨立繪製的視角示意，細節可能不同。拖曳切換角度，使用滾輪或雙指縮放。可拖曳面部特寫調整取景。立繪的光照為濾鏡與場景效果。</p>
 <p><b>角色編輯</b><br>可匯入 VRM 0.x / 1.0、GLB、glTF 或 FBX。若有分開存放的貼圖與 .bin，請一起選取。iPhone 與 iPad 請先將模型下載到「檔案」。若 .vrm 呈灰色，可長按模型選「壓縮」，再用「改用單檔選取」匯入含單一 VRM 的 ZIP。請只使用有權處理的素材。</p>
 <p><b>面捕 PRO</b><br>按頂部「面捕 PRO」，匯入角色，或用星芋試試。在控制台的「模型」確認表情綁定。「校準」會引導你設定鏡頭與活動範圍。點「映射」調整個別動作。攝影機、外部輸入和角色輸出要分別開啟。「連線」有 <a href="./bridge.html" target="_blank" rel="noopener">ARKit、OSC 和 VMC 設定說明</a>。</p>
 <p><b>高精度動捕</b><br>有合適骨架的模型可選全身或上身。開啟鏡頭後，按「錄動作」和「完成」錄下最長 30 秒的角色動作，然後儲存新版本。編輯版 GLB 可含動作。VRM 新動作存於本機版本，下載 VRM 會取得原始檔。</p>
 <p><b>即時動捕</b><br>點「動捕」載入星芋或自己的模型。選擇臉部、雙手或臉＋手，再開啟攝影機。正視鏡頭、放鬆表情並校準，雙手在臉旁比出手勢。開啟小眼睛可確認取景。手臂跟隨會以手腕位置估算手肘。鏡頭僅在本機處理。「停止」還原姿勢，「定格動作」保留當下姿勢供微調及儲存。離開分頁、開啟對話框或拍攝時會關閉鏡頭。</p>
 <p><b>場景與拍攝</b><br>選擇場景或點選色票開啟攝影棚。拍攝可保留場景、網格和展示台，或只匯出角色圖層。若立繪自帶背景，請先去背。</p>
 <p><b>資料與費用</b><br>本機版本保存在此瀏覽器。確認生成才會將圖片傳至工作室後端及所選服務，可能產生供應商費用。點擊生成設定旁的服務狀態了解詳情。</p>`,
  )
$('keys').onclick = () =>
  modal(
    '快捷鍵',
    [
      ['F', '切換專注模式'],
      ['C', '切換全身與特寫'],
      ['P', '拍攝角色'],
      ['Ctrl / ⌘ + V', '貼上參考圖'],
      ['R', '旋轉或切換視角'],
      ['H', '平移'],
      ['← / →', '上一個 / 下一個視角'],
      ['+ / −', '放大 / 縮小'],
      ['0', '還原視角'],
      ['0 – 9', '面捕 PRO 自訂表情優先'],
      ['Esc', '關閉視窗或退出專注模式'],
    ]
      .map(([k, t]) => `<div class="row">${t}<b>${k}</b></div>`)
      .join(''),
  )
function switchTab(edit) {
  if (document.querySelector('main.showLeft') && $('creation').hidden === edit) return clearPanels()
  tab(edit)
  if (edit) resume()
}
$('createTab').onclick = () => switchTab(false)
$('editTab').onclick = () => switchTab(true)
if (location.hash === '#vrm') switchTab(true)
