// The canvas can draw before its route, database and controls are ready.
// Keep controls inert and let WARMTH OS wait for the same promise.
const root = document.querySelector('#studio')
const issue = document.querySelector('#startupIssue')
issue.querySelector('button').onclick = () => location.reload()
issue.addEventListener('cancel', (e) => e.preventDefault())
function explain(title, message) {
  issue.querySelector('h2').textContent = title
  issue.querySelector('p').textContent = message
  if (!issue.open) issue.showModal()
}
async function start() {
  const timer = setTimeout(() => {
    explain('工作室仍在載入', '正在開啟本機草稿。可以繼續等候，或檢查網路與瀏覽器儲存權限後重新載入。')
  }, 12000)
  try {
    const { mountStudio } = await import('./studio.mjs')
    await mountStudio()
    issue.close()
    root.inert = false
  } catch (e) {
    document.querySelector('#saved').textContent = '無法載入'
    const message = e instanceof TypeError ? '請檢查網路與網站儲存權限後重試。' : e.message
    explain('工作室載入失敗', message || '請重新載入工作室。')
  } finally {
    root.setAttribute('aria-busy', 'false')
    clearTimeout(timer)
  }
}
const initialized = start()
window.WOS?.hold?.(initialized)
