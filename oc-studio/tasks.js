import { $, icon, esc, modal, number, toast, busy, dialog, download } from './common.js'
import { config, unsupported, tiers } from './config.js'
import { pictures, modeName, uploadPng } from './reference.js'
import { loadModel, localAssets, deleteLocal, example } from './editor.js'
import { gateway } from './gateway.js'

const labels = { tripo: 'Tripo AI', meshy: 'Meshy', hunyuan: 'Hunyuan3D' }
const phaseText = {
  loading: '載入權重',
  encoding: '推論場景',
  extracting: '抽取網格',
  cleaning: '清理網格',
  ready: '驗證中',
}
const stateText = {
  draft: '草稿待檢視',
  queued: '排隊中',
  submitting: '送出中',
  running: '處理中',
  waiting: '等待服務',
  downloading: '下載與驗證中',
  failed: '失敗',
  done: '已完成',
  cancelled: '已取消',
}
const stageText = {
  draft: '幾何草稿',
  views: '視角補全',
  model: '模型生成',
  rig: '骨骼綁定',
  retopo: '重拓撲',
}
let auth = sessionStorage.getItem('oc.session') || '',
  status,
  balance,
  jobs = [],
  timer,
  requestNumber = 0
const active = (j) => !['failed', 'done', 'draft', 'cancelled'].includes(j.state)
const edge = () => status?.backend === 'tripo-v3'
const connected = () => !edge() || (status.cloud && status.connection === 'verified')
function updateCount() {
  const count = jobs.filter(active).length
  $('count').textContent = count
  $('count').classList.toggle('empty', count === 0)
}
updateCount()
function disconnect() {
  auth = ''
  balance = undefined
  sessionStorage.removeItem('oc.session')
  jobs = []
  clearTimeout(timer)
  updateCount()
}
async function api(path, method = 'GET', body, token = auth) {
  let res
  try {
    res = await fetch(gateway + path, {
      method,
      body,
      headers: token ? { Authorization: 'Bearer ' + token } : {},
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(method === 'POST' || path.includes('/files/') ? 180000 : 25000),
    })
  } catch {
    throw Error(method === 'POST' ? '未收到回執，請先查看生成任務，避免重複送出。' : '工作室後端連線失敗')
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null)
    if (res.status === 401 && token && token === auth) disconnect()
    throw Error(typeof data?.detail === 'string' ? data.detail : '工作室無法處理請求')
  }
  return path.includes('/files/') ? res.blob() : res.json()
}
function displayStatus() {
  const p = $('engine').value
  const ready = status?.access && status.providers[p] && auth && connected()
  $('service').classList.toggle('online', !!ready)
  const label = $('service').querySelector('span')
  if (!status) label.textContent = '本機模式 · 後端未連線'
  else if (!status.providers[p]) label.textContent = labels[p] + ' 未設定'
  else if (!connected()) label.textContent = status.cloud ? 'Tripo 驗證失敗' : '資產庫未連線'
  else if (!status.access) label.textContent = '工作室權限未設定'
  else if (!auth) label.textContent = '連接工作室'
  else label.textContent = edge() ? 'Tripo 已連線' : labels[p] + ' 已設定'
  const badge = $('engineStatus')
  badge.classList.toggle('online', !!ready)
  badge.title = label.textContent + ' · 查看生成服務'
  badge.querySelector('span').textContent = ready
    ? edge()
      ? '已連線'
      : '已設定'
    : !status
      ? '本機模式'
      : !status.providers[p] || !status.access
        ? '未設定'
        : !connected()
          ? '未連線'
          : '待登入'
}
async function check() {
  try {
    if (gateway.startsWith('/') && location.hostname.endsWith('.github.io')) throw Error()
    const result = await api('/status', 'GET', null, '')
    if (!result.providers) throw Error()
    status = result
    if (result.providers.triposr && !labels.triposr) {
      labels.triposr = 'TripoSR'
      $('engine').add(new Option('TripoSR 草稿', 'triposr'))
    }
  } catch {
    status = null
  }
  displayStatus()
}
async function verify(value) {
  if (!edge()) return api('/jobs', 'GET', null, value)
  const result = await api('/verify', 'GET', null, value)
  if (!result.verified || !Number.isFinite(result.balance)) throw Error('Tripo 未確認帳戶狀態')
  balance = result.balance
  status.connection = 'verified'
  status.cloud = true
}
function service() {
  const names = {
    triposr: 'TRIPOSR_HOME',
    tripo: 'TRIPO_API_KEY',
    meshy: 'MESHY_API_KEY',
    hunyuan: 'HUNYUAN_API_BASE_URL',
  }
  const connection = {
    missing: '尚未設定金鑰',
    verified: '帳戶已驗證',
    denied: '請檢查金鑰及帳戶權限',
    unreachable: '暫時無法連線',
  }
  const panel = edge()
    ? `
    <div class="row">工作室 API<small>已連線</small></div>
    <div class="row">Tripo AI<small>${connection[status.connection] || '未驗證'}</small></div>
    <div class="row">私有資產庫<small>${status.cloud ? '可連線' : '無法連線'}</small></div>
    <div class="row">工作室權限<small>${auth ? '已登入' : status.access ? '需要存取碼' : '尚未設定'}</small></div>
    ${auth && Number.isFinite(balance) ? `<div class="row">Tripo 可用點數<small>${number(balance)} 點 · 查詢時餘額</small></div>` : ''}
    ${config().provider !== 'tripo' ? '<p>此站點目前只提供 Tripo AI。請切換生成引擎。</p>' : ''}
    ${!status.providers.tripo || !status.access ? '<p>管理員需在 Supabase 的 Edge Functions Secrets 設定 TRIPO_API_KEY 和獨立的 OC_STUDIO_ACCESS_CODE。請勿在網頁輸入 API 金鑰。</p>' : ''}
    <p>匯入與編輯不需登入。確認生成後才會傳送圖片並由 Tripo 計費。重開工作室可續查任務，請在七天內回來保存結果。</p>`
    : `<p>${status ? '服務狀態依後端設定顯示，尚未驗證帳戶餘額或金鑰有效性。' : '目前為本機模式。可匯入、預覽與匯出模型。生成需要連接 OC Studio 後端。'}</p>
    ${Object.keys(labels)
      .map(
        (k) =>
          `<div class="row">${labels[k]}<small>${status?.providers[k] ? '已設定' : status ? '未設定' : '未連線'}</small></div>`,
      )
      .join('')}
    ${status && (!status.providers[config().provider] || !status.access) ? `<p>請在後端設定 ${names[config().provider]} 與 OC_STUDIO_USERS。供應商金鑰只可存放於伺服器。</p>` : ''}`
  modal(
    '生成服務',
    `${panel}
    ${status?.access && !auth && (!edge() || status.providers.tripo) ? '<label>工作室存取碼<input id="code" type="password" autocomplete="off" autocapitalize="off" placeholder="請勿輸入 API 金鑰"></label><button class="primary" id="login">連接工作室</button>' : ''}
    ${auth ? '<button class="wide" id="logout">中斷連接</button>' : ''}
    <button class="wide" id="recheck">重新檢查</button>`,
  )
  $('recheck').onclick = async (e) => {
    e.currentTarget.disabled = true
    await check()
    if (edge() && auth) {
      try {
        await verify(auth)
      } catch (error) {
        balance = undefined
        toast(error.message)
      }
    }
    displayStatus()
    if (dialog.open && $('recheck')) service()
  }
  if ($('login')) {
    $('code').onkeydown = (e) => {
      if (e.key === 'Enter') $('login').click()
    }
    $('login').onclick = async (e) => {
      const button = e.currentTarget
      const value = $('code').value.trim()
      button.disabled = true
      try {
        if (!value || /^(tsk_|sk-|Bearer )/i.test(value)) throw Error('請使用工作室存取碼，請勿輸入 API 金鑰')
        await verify(value)
        if (!dialog.open || !button.isConnected) return
        auth = value
        sessionStorage.setItem('oc.session', auth)
        $('code').value = ''
        dialog.close()
        displayStatus()
        refresh()
        toast(edge() ? '已連接 Tripo · 可用 ' + number(balance) + ' 點' : '已連接工作室')
      } catch (err) {
        toast(err.message)
      } finally {
        button.disabled = false
      }
    }
  }
  if ($('logout'))
    $('logout').onclick = () => {
      disconnect()
      displayStatus()
      refresh()
      dialog.close()
    }
}
$('service').onclick = service
$('engineStatus').onclick = service
document.addEventListener('engine-change', displayStatus)
function confirmAction(title, text, fn) {
  modal(title, `<p>${esc(text)}</p><button class="primary" id="confirm">確認${esc(title)}</button>`)
  $('confirm').onclick = async (e) => {
    e.target.disabled = true
    try {
      await fn()
    } catch (err) {
      toast(err.message)
      e.target.disabled = false
    }
  }
}
$('generate').onclick = async () => {
  const cfg = config(),
    files = pictures()
  if (unsupported()) {
    toast(unsupported())
    return
  }
  if (files.some((f) => !f)) {
    toast('請先上傳' + modeName() + '所需的 ' + files.length + ' 張角色圖片')
    document.querySelector('#creation .scroll').scrollTop = 0
    return
  }
  if (!status?.providers[cfg.provider] || !auth || !connected()) {
    await check()
    service()
    return
  }
  const cloud = edge()
  const requestId = cloud ? crypto.randomUUID() : undefined
  const draft = cfg.provider === 'triposr'
  const details = cfg.options.includes('parts')
    ? '部件分離會輸出無貼圖網格。'
    : cfg.tier === 'PRO'
      ? '包含 20K 面重拓撲及雙足骨骼。'
      : ''
  const privacy = cloud ? '將以移除相片資訊的 PNG 副本存入私有資產庫。' : ''
  const plan = tiers.find((t) => t[0] === cfg.tier)?.[1]
  confirmAction(
    draft ? '建立草稿' : '生成模型',
    draft
      ? '將上傳圖片至工作室的 CPU 推論服務。請使用已去背圖片。此實驗輸出只供幾何檢視，運算需數分鐘，不扣虹幣。'
      : `${cfg.name} · ${cfg.mode} · ${plan} · ${cfg.format}。將傳送 ${files.length} 張圖片至工作室與 ${labels[cfg.provider]}。預估 ${number(cfg.estimate)} 虹幣，尚未啟用虹幣扣款。${details}${privacy}供應商將依實際使用收費，確認後才會送出。`,
    async () => {
      const body = new FormData()
      body.append('config', JSON.stringify(cloud ? { ...cfg, requestId, confirmed: true } : cfg))
      for (const file of files) {
        if (cloud) body.append('images', await uploadPng(file), 'reference.png')
        else body.append('images', file)
      }
      await api('/jobs', 'POST', body)
      await refresh()
      showTasks()
    },
  )
}
function costs(job) {
  if (job.stage === 'draft') return '自架 CPU'
  const values = job.history.map((h) => h.credits)
  const sum = values.reduce((a, b) => a + (Number(b) || 0), 0)
  return values.length && values.some((v) => v != null)
    ? (values.includes(null) ? '已知 ' : '') + number(sum) + ' 點'
    : '未回報'
}
function detail(j) {
  const cfg = j.config
  modal(
    '任務明細',
    `<p>${esc(cfg.name)} · ${esc(cfg.model)} · ${cfg.tier} · ${cfg.format}</p>
 <div class="row">虹幣試算<b>${number(cfg.estimate)}</b></div>
 <div class="row">供應商費用<b>${costs(j)}</b></div>
 ${j.history.map((h) => `<div class="row"><div>${stageText[h.stage]} · ${stateText[h.state]}<br><small>${esc(h.id)}</small></div><b>${h.credits == null ? '未回報' : number(h.credits) + ' 點'}</b></div>`).join('')}
 ${j.stats ? `<p>${number(j.stats.vertices)} 個頂點 · ${j.stats.primitives} 個網格單元 · ${j.stats.textures} 張貼圖 · ${j.stats.skinned ? '含骨骼權重' : '無骨骼權重'}</p>` : ''}
 <p>${esc(j.error)}</p>
 ${[...j.files, ...j.images.map((im) => im.original)].map((f) => `<button class="wide" data-file="${esc(f)}">下載 ${esc(f)}</button>`).join('')}
 <button class="wide" id="backJobs">返回生成任務</button>
 ${!active(j) ? '<button class="wide" id="removeJob">刪除任務與檔案</button>' : ''}`,
  )
  document.querySelectorAll('[data-file]').forEach(
    (b) =>
      (b.onclick = async () => {
        try {
          download(await api('/jobs/' + j.id + '/files/' + b.dataset.file), b.dataset.file)
        } catch (e) {
          toast(e.message)
        }
      }),
  )
  $('backJobs').onclick = showTasks
  if ($('removeJob'))
    $('removeJob').onclick = () =>
      confirmAction('刪除任務', '後端將永久移除這項任務、原圖、模型與費用明細。', async () => {
        await api('/jobs/' + j.id, 'DELETE')
        await refresh()
        showTasks()
      })
}
async function openJob(j) {
  dialog.close()
  busy('下載模型中…')
  try {
    const blob = await api('/jobs/' + j.id + '/files/model.glb')
    await loadModel({ name: j.config.name, blob, job: j.id, draft: j.state === 'draft' })
  } catch (e) {
    toast(e.message)
  } finally {
    busy()
  }
}
function drawJobs() {
  const list = $('jobList')
  if (!list) return
  const html =
    jobs
      .map((j) => {
        const pct =
          Number.isFinite(j.progress) && ['waiting', 'running'].includes(j.state)
            ? ' · ' + j.progress + '%'
            : ''
        const phase = active(j) && phaseText[j.phase] ? phaseText[j.phase] : stateText[j.state]
        return `<div class="entry"><div>${esc(j.config.name)}<small>${labels[j.config.provider]} · ${stageText[j.stage]} · ${phase}${pct}</small><small>${esc(j.error)}</small></div><button data-detail="${j.id}">明細</button><button data-action="${j.id}">${active(j) ? '取消' : ['draft', 'done'].includes(j.state) ? '開啟' : '重試'}</button></div>`
      })
      .join('') ||
    `<div class="empty">${icon('list-checks')}<b>尚無生成任務</b><p>${auth ? '確認送出後，可在此追蹤進度、開啟模型或查看費用。' : '連接工作室後，可在這裡查看生成進度和費用。'}</p></div>`
  if (list.innerHTML === html) return
  list.innerHTML = html
  list.onclick = (e) => {
    const { action, detail: id } = e.target.dataset
    const j = jobs.find((o) => o.id === (id || action))
    if (!j) return
    if (id) {
      detail(j)
      return
    }
    if (['draft', 'done'].includes(j.state)) {
      openJob(j)
      return
    }
    const stop = active(j)
    confirmAction(
      stop ? '取消任務' : '重試任務',
      j.stage === 'draft'
        ? stop
          ? '停止 CPU 草稿推論。'
          : '重新執行 CPU 草稿推論。'
        : stop
          ? '工作室會停止追蹤。已送至供應商的任務可能繼續執行與收費。'
          : j.remote
            ? '繼續查詢原任務，不會再送出生成請求。'
            : '將重新送出未完成階段，可能再次計費。請先核對供應商帳戶。',
      async () => {
        await api('/jobs/' + j.id + (stop ? '/cancel' : '/retry'), 'POST')
        await refresh()
        showTasks()
      },
    )
  }
}
function showTasks() {
  modal(
    '生成任務',
    '<div id="jobList"></div><button class="wide" id="settings">' +
      icon('sliders-horizontal') +
      '生成服務設定</button>',
  )
  $('settings').onclick = service
  drawJobs()
}
$('tasks').onclick = () => {
  showTasks()
  refresh()
}
async function refresh() {
  clearTimeout(timer)
  const seq = ++requestNumber
  try {
    const data = auth ? await api('/jobs') : []
    if (seq !== requestNumber) return
    if (data.some((j) => j.state === 'done' && jobs.some((old) => old.id === j.id && active(old))))
      toast('模型已完成，可從生成任務開啟')
    if (data.some((j) => j.state === 'draft' && jobs.some((old) => old.id === j.id && active(old))))
      toast('幾何草稿已就緒，請從生成任務檢視')
    jobs = data
    displayStatus()
    updateCount()
    drawJobs()
  } catch {
    if (seq === requestNumber) {
      if (auth) $('service').querySelector('span').textContent = '無法同步任務'
      else displayStatus()
    }
  }
  if (auth && seq === requestNumber) timer = setTimeout(refresh, jobs.some(active) ? 4000 : 30000)
}
async function assets() {
  const versions = await localAssets()
  const avatars = window.YWAvatars ? await window.YWAvatars.list('vrm').catch(() => []) : []
  const completed = jobs.filter((j) => j.state === 'done')
  modal(
    '我的資產',
    `<button id="addModel" class="wide">${icon('file-up')}匯入 GLB / VRM</button>
 <button id="example"><span><b>夜羽</b><small>範例立繪 · 3 個視角</small><em>查看立繪 ${icon('chevron-right')}</em></span><img src="art/front.webp" alt=""></button>
 <b class="groupTitle">${icon('history')}本機版本 <small>${versions.length}</small></b>${versions.map((v, i) => `<div class="entry"><img src="${esc(v.thumb)}" alt=""><div>${esc(v.name)}<small>${esc(v.kind)} · ${new Date(v.created).toLocaleString('zh-TW')}</small></div><button data-open="${i}">開啟</button><button title="刪除版本" aria-label="刪除版本" data-delete="${i}">${icon('trash-2')}</button></div>`).join('') || '<p>可在角色編輯中儲存版本。清除瀏覽器資料會移除本機資產。</p>'}
 ${avatars.length ? `<b class="groupTitle">${icon('box')}餘溫 · 我的 VRM <small>${avatars.length}</small></b>` : ''}${avatars.map((v, i) => `<div class="entry"><div>${esc(v.name)}<small>VRM · ${number(Math.round(v.size / 1024))} KB</small></div><button data-avatar="${i}">開啟</button></div>`).join('')}
 <b class="groupTitle">${icon('sparkles')}生成模型 <small>${completed.length}</small></b>${completed.map((j, i) => `<div class="entry"><div>${esc(j.config.name)}<small>${labels[j.config.provider]} · ${j.config.tier}</small></div><button data-job="${i}">開啟</button></div>`).join('') || '<p>尚無已完成的模型。</p>'}`,
  )
  document.querySelectorAll('[data-avatar]').forEach(
    (b) =>
      (b.onclick = async () => {
        const v = avatars[b.dataset.avatar]
        try {
          const asset = await window.YWAvatars.data(v.id)
          await loadModel({ name: v.name, blob: new Blob([asset.buf]), avatar: v.id })
        } catch {
          toast('無法開啟 VRM')
        }
      }),
  )
  $('example').onclick = example
  $('addModel').onclick = () => {
    dialog.close()
    $('modelFile').click()
  }
  document
    .querySelectorAll('[data-open]')
    .forEach((b) => (b.onclick = () => loadModel(versions[b.dataset.open])))
  document
    .querySelectorAll('[data-job]')
    .forEach((b) => (b.onclick = () => openJob(completed[b.dataset.job])))
  document.querySelectorAll('[data-delete]').forEach(
    (b) =>
      (b.onclick = () =>
        confirmAction('刪除版本', '將永久刪除此本機版本。', async () => {
          await deleteLocal(versions[b.dataset.delete].id)
          await assets()
        })),
  )
}
$('assets').onclick = assets
check().then(refresh)
