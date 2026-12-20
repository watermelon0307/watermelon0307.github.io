import './tasks.js'
import { resume } from './editor.js'
import { $, icon, modal, dialog, tab } from './common.js'
import './config.js'
import './viewport.js'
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
  $('theme').innerHTML = icon(light ? 'moon' : 'sun')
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
 <p><b>創作生成</b><br>上傳清晰全身立繪，或點參考圖標題旁的圖庫按鈕使用範例。三視圖依序為正面、左側、背面，多角度再加右側。純色去背適合背景單一的圖片。</p>
 <p><b>角色預覽</b><br>範例為三張獨立繪製的視角示意，細節可能不同。拖曳切換角度，使用滾輪或雙指縮放。可拖曳面部特寫調整取景。立繪的光照為濾鏡與場景效果。</p>
 <p><b>角色編輯</b><br>匯入自帶貼圖的 GLB 或 VRM 進入 3D 模式。模型依自身資料提供部件、動畫或表情控制。請只使用有權處理的素材。</p>
 <p><b>資料與費用</b><br>本機版本保存在此瀏覽器。確認生成才會將圖片傳至工作室後端及所選服務，可能產生供應商費用。點擊底部服務狀態了解設定。</p>`,
  )
$('keys').onclick = () =>
  modal(
    '快捷鍵',
    [
      ['F', '切換專注模式'],
      ['R', '旋轉或切換視角'],
      ['H', '平移'],
      ['← / →', '上一個 / 下一個視角'],
      ['+ / −', '放大 / 縮小'],
      ['0', '還原視角'],
      ['Esc', '關閉視窗或退出專注模式'],
    ]
      .map(([k, t]) => `<div class="row">${t}<b>${k}</b></div>`)
      .join(''),
  )
$('createTab').onclick = () => tab(false)
$('editTab').onclick = () => {
  tab(true)
  resume()
}
