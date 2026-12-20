import { $, icon, modal, number, select, buttons, toast, dialog } from './common.js'
import { count, modeName, palette, projectName } from './reference.js'
export const tiers = [
  ['BASIC', '基礎版', 7000, '基礎幾何與貼圖 · 20K 面'],
  ['HD', '高清版', 12800, '高清幾何與材質 · 60K 面'],
  ['PRO', '專業版', 24800, '智慧重拓撲與骨骼 · 目標 20K 面'],
  ['ULTRA', '旗艦版', 45800, '部件分離與物理'],
  ['MASTER', '大師版', 79800, '表情與全身精修'],
  ['STUDIO', '工作室版', 158000, '完整角色資產'],
]
const addons = [
  ['views', '多視角補全', 2800],
  ['rig', '骨骼綁定', 5800],
  ['parts', '部件分離', 8800],
  ['texture8k', '8K 貼圖升級', 4800],
]
let tier = 1,
  opts = {}
const engine = $('engine'),
  format = $('format')
$('tiers').innerHTML = tiers
  .map(
    ([id, label, , desc], index) =>
      `<button title="${desc}${index > 2 ? ' · 僅供試算' : ''}" aria-label="${id} ${label}${index > 2 ? '，僅供試算' : ''}">
        <small>${id}</small>${label}${index > 2 ? icon('lock-keyhole') : icon('check')}</button>`,
  )
  .join('')
function included(key) {
  return (key === 'rig' && tier >= 2) || (key === 'parts' && tier >= 3) || (key === 'texture8k' && tier === 5)
}
function checked(key) {
  return included(key) || (!!opts[key] && (key !== 'views' || count() === 1))
}
export function config() {
  if (engine.value === 'triposr')
    return {
      name: projectName(),
      provider: 'triposr',
      mode: modeName(),
      tier: 'DRAFT',
      format: 'GLB',
      options: [],
      estimate: 0,
      palette: palette(),
    }
  const extras = addons.filter(([k]) => checked(k))
  return {
    name: projectName(),
    provider: engine.value,
    mode: modeName(),
    tier: tiers[tier][0],
    format: format.value,
    options: extras.map(([k]) => k),
    estimate: tiers[tier][2] + extras.reduce((s, [k, , v]) => s + (included(k) ? 0 : v), 0),
    palette: palette(),
  }
}
export function unsupported() {
  const { options, provider, format } = config()
  if (provider === 'triposr') return count() === 1 ? '' : 'CPU 幾何草稿只接受單張立繪。'
  if (tier >= 3 || options.includes('texture8k'))
    return '物理、表情精修與 8K 升級尚未開放。請選擇較低規格或取消升級。'
  if (tier === 2 && provider !== 'tripo') return '專業版目前僅提供 Tripo AI 的重拓撲與綁定流程。'
  if (options.length && provider !== 'tripo') return '此引擎尚未支援額外選項。'
  if (options.includes('parts') && options.includes('rig'))
    return '部件分離會生成無貼圖的獨立網格，請選基礎版或高清版並關閉骨骼綁定。'
  if (provider === 'hunyuan' && count() > 1) return 'Hunyuan3D 目前只支援單張立繪。'
  if (format === 'VRM') return '目前僅支援匯入與保存原始 VRM，無法自動轉換。'
  if (format === 'FBX' && provider !== 'meshy') return 'FBX 目前僅由 Meshy 提供。'
  return ''
}
function update() {
  const draft = engine.value === 'triposr'
  for (const el of document.querySelectorAll('.spec,#tiers,.format,#extras,#quote')) el.hidden = draft
  $('draftNote').hidden = !draft
  $('generate').innerHTML = icon('sparkles') + (draft ? '建立幾何草稿' : '生成 3D 模型')
  select('tiers', tier)
  $('addons').innerHTML = addons
    .map(([key, label, cost]) => {
      const off = included(key) || (key === 'views' && count() > 1)
      const note = included(key)
        ? '已包含'
        : off
          ? '已提供視角'
          : (key === 'parts' ? '無貼圖 ' : '') + '+' + number(cost)
      return `<label class="row">${label}<small>${note}</small><input type="checkbox" ${checked(key) ? 'checked' : ''} ${off ? 'disabled' : ''} data-key="${key}"></label>`
    })
    .join('')
  const { estimate, options } = config()
  $('optionCount').textContent = options.length ? String(options.length) : ''
  $('total').textContent = number(estimate)
  const issue = unsupported()
  if (issue) $('generate').innerHTML = icon('info') + '僅供試算 · 查看限制'
  $('generate').title = issue || '確認配置並送出生成'
}
$('addons').onchange = (e) => {
  const key = e.target.dataset.key
  opts[key] = e.target.checked
  update()
  $('addons').querySelector(`[data-key="${key}"]`).focus({ preventScroll: true })
}
buttons('tiers', (i) => {
  tier = i
  update()
  if (unsupported()) toast(unsupported())
})
$('resetConfig').onclick = () => {
  tier = 1
  engine.selectedIndex = format.selectedIndex = 0
  opts = {}
  update()
  document.dispatchEvent(new Event('engine-change'))
}
engine.onchange = format.onchange = () => {
  update()
  if (unsupported()) toast(unsupported())
  document.dispatchEvent(new Event('engine-change'))
}
document.addEventListener('reference-change', update)
$('specInfo').onclick = () =>
  modal(
    '生成規格',
    tiers
      .map(
        ([id, label, cost, desc], i) =>
          `<div class="row"><div>${id}　${label}<br><small>${desc}${i > 2 ? ' · 尚未開放' : ''}</small></div>${number(cost)}</div>`,
      )
      .join('') + '<p>面數為目標值，實際結果依生成服務而定。專業版使用 Tripo AI。未開放規格僅供試算。</p>',
  )
$('quote').onclick = () => {
  const c = config()
  if (c.provider === 'triposr') {
    modal('幾何草稿', '<p>自架 CPU 推論不扣虹幣。運算資源由伺服器提供。</p>')
    return
  }
  modal(
    '預估費用',
    `<div class="row">${tiers[tier][1]} · ${c.mode}<b>${number(tiers[tier][2])}</b></div>` +
      addons
        .filter(([k]) => checked(k))
        .map(([k, l, v]) => `<div class="row">${l}<b>${included(k) ? '已包含' : '+' + number(v)}</b></div>`)
        .join('') +
      `<div class="row">合計<b>${number(c.estimate)} 虹幣 · ¥${(c.estimate / 500).toFixed(2)}</b></div><p>依規劃換算，尚未啟用虹幣扣款。供應商費用以 API 帳戶實際紀錄為準。</p><button id="copyConfig" class="wide">複製生成配置</button>`,
  )
  $('copyConfig').onclick = $('copy').onclick
}
$('copy').onclick = async () => {
  const text = JSON.stringify(config(), null, 2)
  try {
    await navigator.clipboard.writeText(text)
    dialog.close()
    toast('已複製生成配置')
  } catch {
    modal('複製生成配置', '<textarea rows="12" readonly></textarea>')
    const t = document.querySelector('textarea')
    t.value = text
    t.select()
  }
}
$('wallet').onclick = () =>
  modal(
    '虹幣錢包',
    '<p>尚未連接虹幣帳戶，工作室不會扣除虹幣。你可以試算本次配置，或查閱生成任務中供應商回報的實際點數。</p><button class="wide" id="cost">查看預估費用</button>',
  )
document.addEventListener('click', (e) => {
  if (e.target.id === 'cost') $('quote').click()
})
update()
function extras(show) {
  $('toggleExtras').setAttribute('aria-expanded', show)
  $('addons').hidden = !show
}
const expanded = matchMedia('(min-height:856px) and (pointer:fine), (min-height:1030px), (max-width:760px)')
extras(expanded.matches)
$('toggleExtras').onclick = () => {
  extras($('addons').hidden)
  if (!$('addons').hidden) $('addons').scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}
expanded.addEventListener('change', (e) => extras(e.matches))
