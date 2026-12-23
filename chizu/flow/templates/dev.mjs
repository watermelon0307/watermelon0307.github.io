// 專案與開發：41～50，另有官方的「開發助手」
import { template, n, daily, weekly, iff, write, part, parts, save, tell, openNote, soft, V, DAY } from './kit.mjs';

const EVERY = [{ v: '*/15 * * * *', label: '每 15 分鐘' }, { v: '*/30 * * * *', label: '每 30 分鐘' }, { v: '0 * * * *', label: '每小時' }, { v: '0 */6 * * *', label: '每 6 小時' }];
const every = { id: 'every', label: '多久檢查一次', type: 'select', default: '0 * * * *', options: EVERY };
const SEEN = '瀏覽器只能檢查允許網頁讀取的網址；對方不允許時會說明原因，並教你架自己的轉接站。芝芝開著的時候才會檢查。';
const url = (label, placeholder) => ({ id: 'url', label, type: 'text', required: true, placeholder });
const git = () => V.link('github', '用哪個 GitHub');
const commits = (v, days) => n('commits', 'service.github.list_commits', '讀取提交紀錄', { connection: v.link, repo: v.repo, days, limit: 50 });

export const DEV = [
  template({
    id: 'dev-helper', title: '開發助手', sub: '專案進度追蹤', desc: '每天收工前整理提交、待處理的 Issue 和專案待辦，寫成一份進度。', group: 'dev', icon: 'code', official: true, vars: [git(), V.repo(), V.project('對應芝芝的哪個專案'), V.time('18:00')],
    steps: (v) => ({ trigger: daily(v.time), nodes: [
      commits(v, 1), n('issues', 'service.github.list_issues', '讀取待處理的 Issue', { connection: v.link, repo: v.repo, state: 'open', limit: 20 }), n('tasks', 'tasks.get_pending', '讀取專案待辦', { scope: 'all', projectId: v.project || '' }),
      n('report', 'ai.generate', '寫今天的進度', write('寫一份開發進度：今天完成了什麼（把提交合併成幾件事，不要逐筆抄）、待處理的問題、明天先做什麼。', parts(part('今天的提交', '{{commits.text}}'), part('待處理的 Issue', '{{issues.text}}'), part('專案待辦', '{{tasks.text}}'))), ['commits', 'issues', 'tasks']),
      n('note', 'note.create', '存成筆記', save(`開發進度 ${DAY}`, '{{report.text}}', {}, { tags: ['開發'] }), 'report'), n('notify', 'notification.send', '通知我', tell('今天的開發進度好了', '{{commits.count}} 次提交，{{issues.count}} 個 Issue 待處理', openNote()), 'note')
    ] })
  }),
  template({
    id: 'github-daily', no: 41, title: 'GitHub 日報', sub: '整理專案提交紀錄', desc: '每天把提交紀錄整理成看得懂的幾件事，沒有提交就不打擾。', group: 'dev', icon: 'git-branch', vars: [git(), V.repo(), V.time('18:30')],
    steps: (v) => ({ trigger: daily(v.time), nodes: [
      commits(v, 1), n('check', 'logic.if', '如果今天有提交', iff('{{commits.count}}', 'gt', 0), 'commits'), n('report', 'ai.generate', '整理成日報', write('把提交紀錄合併成三到六件事，用不寫程式的人也看得懂的話說。最後一行寫有誰參與。', '{{commits.text}}'), 'check:true'),
      n('note', 'note.create', '存成筆記', save(`GitHub 日報 ${DAY}`, '{{report.text}}', {}, { tags: ['開發'] }), 'report'), n('notify', 'notification.send', '通知我', tell('GitHub 日報好了', '今天有 {{commits.count}} 次提交', openNote()), 'note')
    ] })
  }),
  template({
    id: 'bug-triage', no: 42, title: 'Bug 整理', sub: '分類新增 Issue', desc: '有新的 Issue 時判斷是哪一類，是錯誤就建立一件待辦。', group: 'dev', icon: 'bug', vars: [git(), V.repo(), V.project('待辦放進哪個專案', '不選就放在收集箱。')],
    steps: (v) => ({ trigger: { type: 'github', repo: v.repo, events: ['issues'], connection: v.link }, nodes: [
      n('kind', 'ai.classify', '判斷類別', { input: '{{trigger.title}}\n{{trigger.text}}', options: ['錯誤', '功能建議', '問題', '其他'] }), n('check', 'logic.if', '如果是錯誤', iff('{{kind.label}}', 'eq', '錯誤'), 'kind'), n('task', 'task.create', '建立待辦', { title: '修正：{{trigger.title}}', projectId: v.project || '', priority: 'high', note: '{{trigger.url}}' }, 'check:true'),
      n('notify', 'notification.send', '通知我', tell('［{{kind.label}}］{{trigger.title}}', '由 {{trigger.by}} 提出', ''), 'kind')
    ] })
  }),
  template({
    id: 'changelog', no: 43, title: '版本更新', sub: '生成 Changelog 草稿', desc: '發版前按一下，把這段時間的提交寫成使用者看得懂的更新說明。', group: 'dev', icon: 'tag', vars: [git(), V.repo(), V.number('days', '看最近幾天的提交', 14, { max: 90 })],
    steps: (v) => ({ mode: 'manual', trigger: { type: 'manual' }, nodes: [
      commits(v, Number(v.days)), n('log', 'ai.generate', '寫更新說明', write('寫成 Changelog 草稿：分成新增、修正、調整三段，用使用者看得懂的話，合併同一件事，不要貼提交編號，和使用者無關的（例如重構）放在最後一段「內部調整」。', '{{commits.text}}'), 'commits'), n('note', 'note.create', '存成草稿', save(`Changelog 草稿 ${DAY}`, '{{log.text}}', {}, { tags: ['Changelog'] }), 'log'),
      n('notify', 'notification.send', '通知我', tell('更新說明草稿好了', '整理了 {{commits.count}} 次提交', openNote()), 'note')
    ] })
  }),
  template({
    id: 'project-weekly', no: 44, title: '專案週報', sub: '整理任務及里程碑', desc: '每週五把做完的、進行中的和下週要做的寫成一份專案週報。', group: 'dev', icon: 'milestone', vars: [V.project(), V.day(5), V.time('17:00'), V.folder()],
    steps: (v) => ({ trigger: weekly(v.day, v.time), nodes: [
      n('done', 'tasks.done', '讀取這週做完的', { range: 'week', projectId: v.project || '' }), n('left', 'tasks.get_pending', '讀取還沒做完的', { scope: 'all', projectId: v.project || '' }), n('calendar', 'calendar.get_events', '讀取下週的行程', { range: 'next7' }),
      n('report', 'ai.generate', '寫專案週報', write('寫一份專案週報：這週完成的、進行中的（註明期限）、風險或卡住的地方、下週目標。每段最多五點。', parts(part('這週完成', '{{done.text}}'), part('還沒做完', '{{left.text}}'), part('下週的行程', '{{calendar.text}}'))), ['done', 'left', 'calendar']),
      n('note', 'note.create', '存成筆記', save(`專案週報 ${DAY}`, '{{report.text}}', v, { tags: ['週報'] }), 'report'), n('notify', 'notification.send', '通知我', tell('專案週報好了', '完成 {{done.count}} 件，還有 {{left.count}} 件', openNote()), 'note')
    ] })
  }),
  template({
    id: 'api-watch', no: 45, title: 'API 監測', sub: '檢查已授權 API 狀態', desc: '固定時間呼叫一次你的 API，回應不正常或內容不對就通知你。', about: `${SEEN}需要金鑰的 API，先在「應用連接」建立「自訂 API」。`, group: 'dev', icon: 'activity', vars: [url('API 網址', 'https://api…/health'), { id: 'link', label: '用哪個連線', type: 'connection', service: 'http', hint: '不需要金鑰就不用選。' }, { id: 'must', label: '回應裡一定要有的字', type: 'text', hint: '不填就只看狀態碼。' }, every],
    steps: (v) => ({ trigger: { type: 'schedule', cron: v.every }, nodes: [
      n('call', 'http.request', '呼叫 API', { method: 'GET', url: v.url, connection: v.link || '', anyStatus: true }, [], { onError: { mode: 'branch', retries: 1 } }), n('check', 'logic.if', '如果不正常', { conditions: { op: 'or', rules: [{ left: '{{call.status}}', op: 'gte', right: 400 }, ...(v.must ? [{ left: '{{call.text}}', op: 'lacks', right: v.must }] : [])] } }, 'call'),
      n('notify', 'notification.send', '馬上告訴我', tell('API 回應不正常', `${v.url || ''}\n狀態：{{call.status | default:"連不上"}}`, '', 'system'), ['check:true', 'call:error'])
    ] })
  }),
  template({
    id: 'site-watch', no: 46, title: '網站監測', sub: '檢查指定網站可用性', desc: '固定時間打開網站看看，連不上或出錯就通知你。', about: SEEN, group: 'dev', icon: 'globe', vars: [url('網站網址', 'https://…'), every],
    steps: (v) => ({ trigger: { type: 'schedule', cron: v.every }, nodes: [
      n('site', 'http.request', '打開網站', { method: 'GET', url: v.url, as: 'text', anyStatus: true }, [], { onError: { mode: 'branch', retries: 1 } }), n('check', 'logic.if', '如果出錯', iff('{{site.status}}', 'gte', 400), 'site'), n('notify', 'notification.send', '馬上告訴我', tell('網站有狀況', `${v.url || ''}\n狀態：{{site.status | default:"連不上"}}`, '', 'system'), ['check:true', 'site:error'])
    ] })
  }),
  template({
    id: 'docs-update', no: 47, title: '文件更新', sub: '同步開發文檔草稿', desc: '有新的推送時，對照現在的說明文件，列出哪幾段該更新並寫好草稿。', about: '只寫草稿，不會改你的專案。', group: 'dev', icon: 'file-pen', vars: [git(), V.repo(), { id: 'path', label: '哪份文件', type: 'text', default: 'README.md', required: true }],
    steps: (v) => ({ trigger: { type: 'github', repo: v.repo, events: ['push'], connection: v.link, guard: { perDay: 3 } }, nodes: [
      n('doc', 'service.github.read_file', '讀取現在的文件', { connection: v.link, path: v.path }), commits(v, 1), n('draft', 'ai.generate', '寫更新草稿', write('對照最近的提交，列出說明文件哪幾段需要更新，並寫出更新後的段落。沒有需要更新的就只寫「不用更新」。', parts(part('最近的提交', '{{commits.text}}'), part('現在的文件', '{{doc.text}}'))), ['doc', 'commits']),
      n('check', 'logic.if', '如果需要更新', iff('{{draft.text}}', 'lacks', '不用更新'), 'draft'), n('note', 'note.create', '存成草稿', save(`${v.path} 更新草稿 ${DAY}`, '{{draft.text}}', {}, { tags: ['文件'] }), 'check:true')
    ] })
  }),
  template({
    id: 'test-report', no: 48, title: '測試報告', sub: '彙整測試結果', desc: '測試跑完把結果送過來，自動整理成報告，有失敗馬上通知。', about: '網頁收不到外部直接送來的東西，所以用免費的 ntfy 主題轉接：讓你的測試流程最後把結果送到這個主題就好。主題是公開的，不要送密碼。', group: 'dev', icon: 'flask-conical', vars: [{ id: 'topic', label: 'ntfy 主題', type: 'text', required: true, placeholder: '取一個別人猜不到的名稱' }, { id: 'agree', label: '我知道主題是公開的', type: 'toggle', required: true, default: false }],
    steps: (v) => ({ trigger: { type: 'webhook', topic: v.topic, agree: v.agree === true || '' }, nodes: [
      n('report', 'ai.generate', '整理測試結果', write('整理成測試報告：先寫通過幾個、失敗幾個，再逐一列出失敗的項目、可能原因和下一步。', '{{trigger.text}}')), n('note', 'note.create', '存成筆記', save(`測試報告 ${DAY}`, '{{report.text}}', {}, { tags: ['測試'], dedupe: 'run' }), 'report'),
      n('check', 'logic.if', '如果有失敗', iff('{{trigger.text}}', 'matches', 'fail|error|失敗|錯誤'), 'note'), n('notify', 'notification.send', '馬上告訴我', tell('測試沒有全部通過', '點開看是哪幾個', openNote(), 'system'), 'check:true')
    ] })
  }),
  template({
    id: 'dependencies', no: 49, title: '依賴更新', sub: '提示套件更新資訊', desc: '每週看你在意的套件有沒有新版本，整理成一張清單。', about: '填套件在 GitHub 的專案，例如 preactjs/preact，可以填好幾個。', group: 'dev', icon: 'package', vars: [git(), { id: 'repos', label: '哪些套件', type: 'tags', required: true, placeholder: '擁有者/專案' }, V.day(1), V.time('10:00')],
    steps: (v) => ({ trigger: weekly(v.day, v.time), nodes: [
      n('each', 'logic.foreach', '每個套件', { list: v.repos || [], max: 30 }), n('release', 'service.github.list_releases', '看最新版本', { connection: v.link, repo: '{{item}}', limit: 1 }, [], { parent: 'each', ...soft }), n('line', 'data.set', '記下來', { vars: { text: '**{{item}}** {{release.text | default:"沒有發布紀錄"}}' } }, 'release', { parent: 'each' }),
      n('note', 'note.create', '存成筆記', save(`套件版本 ${DAY}`, '{{each.results | list}}', {}, { tags: ['套件'] }), 'each'), n('notify', 'notification.send', '通知我', tell('套件版本整理好了', '看了 {{each.count}} 個套件', openNote()), 'note')
    ] })
  }),
  template({
    id: 'release-check', no: 50, title: '部署準備', sub: '檢查部署前必要事項', desc: '部署前按一下，把沒關的 Issue 和沒做完的事列成檢查清單，你確認後存起來。', group: 'dev', icon: 'rocket', vars: [git(), V.repo(), V.project('對應芝芝的哪個專案')],
    steps: (v) => ({ mode: 'manual', trigger: { type: 'manual' }, nodes: [
      n('issues', 'service.github.list_issues', '看還沒關的 Issue', { connection: v.link, repo: v.repo, state: 'open', limit: 30 }), commits(v, 7), n('tasks', 'tasks.get_pending', '看還沒做完的', { scope: 'all', projectId: v.project || '' }),
      n('list', 'ai.generate', '列出檢查清單', write('列出部署前的檢查清單（打勾格式），分成必須先處理、建議處理、部署後確認三段。沒關的錯誤類 Issue 一律放第一段。', parts(part('還沒關的 Issue', '{{issues.text}}'), part('這週的提交', '{{commits.text}}'), part('還沒做完的', '{{tasks.text}}'))), ['issues', 'commits', 'tasks']),
      n('approval', 'user.approval', '給我看過', { title: '這份部署清單可以嗎？', show: '{{list.text}}', allowEdit: true }, 'list'), n('note', 'note.create', '存成筆記', save(`部署清單 ${DAY}`, '{{approval.value}}', {}, { tags: ['部署'] }), 'approval:approved')
    ] })
  })
];
