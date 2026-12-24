# 芝芝 Flow：共用約定

「讓日常自動運轉。把重複的事情交給芝芝。」
引擎在 `chizu/flow/`（不碰畫面），畫面在 `chizu/modules/flow/`，外部服務在 `chizu/connect/`，模型、MCP、技能、金鑰、權限的頁面在 `chizu/modules/agents/`（Flow 工作室與 AI 中心共用同一份）。
先讀 `chizu/DEV.md`；這份只寫 Flow 自己的事。規格原文：`H-flow-studio-ui.md`（畫面）、`G00–G16.md`（功能），另見 `A19.md`、`C17.md`。

## 1. 一定要守的事（使用者規格原話）
- 「所有外部操作需要明確授權，並提供停止、撤銷及權限回收功能。」
- 「AI 工具必須區分讀取、建立、修改、刪除、分享及外部同步權限，並記錄操作歷史。」
- 「API Key、密碼與存取 Token 必須透過獨立的 Secret Manager 管理，不得直接寫入可分享的工作流或執行日誌。」→ 流程裡只會出現 `{{secret:名稱}}` 或連線 id。
- 「芝芝不得為了讓任務成功而擅自擴大工具權限或繞過安全驗證。」→ 執行時只能用 `flow.permissions` 列出、而且使用者按過「允許」的權限；流程改了、需要新的權限時，先停下來問。
- 「任何無限迴圈都應受到執行次數、時間、資源與費用限制。」
- 「背景自動化需由持久化排程服務執行，不能僅依靠開啟中的網頁。」→ 我們沒有自己的伺服器排程，所以畫面要照實說：**芝芝開著時才會自動執行，關著時錯過的，下次打開會列出來讓你決定要不要補做**；使用者有開餘溫推播時，到點會推一則「可以執行了」，點了就打開並執行。
- 「不能恢復的外部操作須先確認實際結果，避免重複執行。」→ 對外寄送的步驟若執行到一半中斷，狀態是 `unknown`，要使用者看過才重做。
- 「建議本地資料處理、條件判斷、公式運算及普通通知不消耗虹幣」；失敗重試與迴圈都算進預算，超過就停。
- 所有動效有減少動畫的選項，支援鍵盤、螢幕閱讀器、觸控。

## 2. 資料

### 流程 `kind: 'flow'`（`flow/kinds.mjs` 定義；匯出時就是規格第 16 節的 JSON，`title`↔`name`）
```js
{ id:'flow_…', kind:'flow', title:'每日晨間簡報', desc:'', icon:'sun', color:null,
  version:'1.0.0', enabled:false, executionMode:'auto'|'approval'|'draft'|'manual', timezone:'Asia/Taipei',
  trigger:{ type:'schedule', cron:'0 7 * * *', guard:{ from, until, exceptDates:[], minGapMinutes, perDay, dedupe:true }, x, y },
  nodes:[Node], variables:[{ name, type:'text'|'number'|'bool'|'list'|'json', value, note }],
  limits:{ timeoutSeconds:300, maxRetries:2, maxParallelNodes:3, maxCostRainbowCoins:300, maxCostPerDay:1000, maxCostPerMonth:10000 },
  permissions:['calendar.read','ai.generate'], granted:['calendar.read'],     // granted＝使用者按過允許的
  errorPolicy:'stop_and_notify'|'continue'|'rollback', errorFlowId:null, logging:{ enabled:true, redactSecrets:true },
  view:{ x, y, zoom }, notes:[{ id, x, y, w, h, text }], templateId:null, lastRun:{ id, status, at, ms }|null,
  modeSet: false|true|'default' }   // 誰決定 executionMode：false＝沒有人挑過，跟著步驟走；true＝使用者挑的；'default'＝照設定裡的預設；沒有這個欄位＝以前的流程或作者寫好的，不動

Node = { id:'summary', type:'ai.generate', name:'整理晨間簡報', params:{ … }, dependsOn:['calendar','tasks','if1:true'],
         x, y, parent:null|'loop1', off:false, note:'', timeoutSeconds:null,
         onError:{ mode:'stop'|'skip'|'branch', retries:0, waitSeconds:5, fallback:null|{ type, params } } }
```
- `id` 是英文識別字（`[a-z][a-z0-9_]*`），因為變數要寫 `{{summary.text}}`；顯示名稱用 `name`。
- **連線就是 `dependsOn`**：`'calendar'` 是主要輸出，`'if1:true'` 是指定的輸出口。沒有 `dependsOn` 的節點直接接在觸發器後面。畫面上觸發器是 id 為 `trigger` 的節點。
- 迴圈（`logic.foreach`、`logic.loop`）是容器：裡面的節點 `parent` 是迴圈的 id。
- 每種節點都多一個隱藏的 `error` 輸出口，`onError.mode:'branch'` 時走那裡（接 `error.catch`）。
- **沒有人挑過執行方式的流程看步驟決定**（`flow/mode.mjs`）：只是讀、算、通知自己、在芝芝裡新增內容 → `auto`；會花虹幣、改到或刪掉既有的東西、分享或送到外面 → `approval`。`normalize()` 會照現在的步驟重新決定，所以執行、編輯、存檔都一致。從空白開始的新流程寫 `blankFlow({ …, ...startMode() })`；使用者在畫面上挑了就存 `modeSet: true`。模板和生成器自己寫好的執行方式不受影響。生成時句子裡自己說了執行方式（「不用問我」「只要草稿」「不用先給我看」；或「要先問過我」「先給我看」而流程只有通知、沒有另外多一步「先給你看過」）：`generateFlow` 回 `modeSaid: true`，照句子說的，畫面不再照步驟改。

### 變數與運算式（`flow/expr.mjs`）
`{{calendar.events}}` 節點輸出、`{{summary}}`＝那個節點的第一個輸出、`{{trigger.note.title}}`、`{{vars.名稱}}`、迴圈裡的 `{{item.title}}` `{{index}}`、`{{current_date}}` `{{current_time}}` `{{user_timezone}}` `{{workspace_id}}` `{{execution_id}}`、`{{user.preferred_language}}` `{{user.notification_channel}}` `{{user.quiet_hours}}` `{{user.max_execution_cost}}`、`{{secret:名稱}}`（只在送出請求的那一刻換成真的值）。
可以接處理：`{{calendar.events | list}}` `| count` `| first` `| join:"、"` `| date:"M月D日"` `| json` `| limit:5` `| default:"沒有"` `| where:"欄位","值"`（給幾個值就是其中一個，空字串＝沒填）；也可以寫算式 `{{ length(tasks.pending) > 3 }}`（`calc/formula.mjs` 的 expr 模式）。
整個欄位只有一個 `{{…}}` 時保留原本型別，否則變成文字（清單會排成一行一項的文字）。

### 執行紀錄（IndexedDB 的 `runs`，不放進物件庫；`flow/runs.mjs`）
```js
run = { id:'run_…', flowId, name, version, mode:'live'|'draft'|'test', source:'schedule'|'event'|'manual'|'retry'|'ai'|'subflow', trigger:{ type, data },
  status, startedAt, endedAt, ms, cost,        // status 見 STATES（十四種）
  nodes:{ [key]:{ status:'idle'|'running'|'waiting'|'approval'|'retrying'|'done'|'skipped'|'failed'|'unknown', startedAt, ms, tries, input, output, port, cost, error:{ message, code, status }, undoId } },   // 迴圈裡的 key：'loop1[2].summary'
  log:[{ at, level:'info'|'warn'|'error', node, text }], flow:執行當下的流程 JSON, error:{ node, message, code }, resumeOf }
```
存進去之前先 `secrets.redact`；輸出太大只留摘要；預設留 90 天。

### 全站設定（`settings`；畫面在 `modules/flow/settings.mjs`，引擎照著做）
| 鍵 | 預設 | 意思 |
| --- | --- | --- |
| `flow.on` | `true` | 總開關。`false`：時間與事件都不會自動開始；手動按的照樣執行，正在跑的不受影響 |
| `flow.maxRuns` | `3` | 同時最多跑幾條流程，其餘排隊 |
| `flow.missed` | `'ask'` | 芝芝關著時錯過的：`'ask'` 列出來問、`'run'` 每條自動補做最近一次、`'skip'` 直接略過 |
| `flow.quiet` | `{ on:false, mode:'mute' }` | 安靜時段，時間共用提醒的 `remind.quiet`（`{ on, from, to }`）。`'mute'` 照常執行、通知留到時段結束；`'hold'` 不自動開始，時段結束再補一次 |
| `flow.caps` | `{ run:null, day:null, month:null }` | 全部流程加起來的虹幣上限，`null`＝不另外限制；和每條自己的 `limits` 取較小的 |
| `flow.defaults` | `{ executionMode:'', limits:{} }` | 新建流程的預設。`executionMode` 是空的＝看步驟決定（見上面 `modeSet`） |
| `flow.notify` | `{ ok:'none', bad:'system', ask:'system' }` | 跑完、沒成功、等你確認時怎麼說：`'none'`、`'app'`（芝芝裡面）、`'system'`（系統通知） |
| `flow.keepDays` | `90` | 執行紀錄留幾天，`0`＝一直留著 |

### 自己存的模板 `kind: 'flowtpl'`（`modules/flow/module.mjs` 登錄；分享頁存、模板市場顯示）
`{ title, desc, icon, tags, flow: 清理過的流程 JSON（toJSON 的格式，已拿掉金鑰與連線）, from: 原本流程的 id }`。讀：`store.all('flowtpl')`；套用：`fromJSON(o.flow).flow` 再 `store.create('flow', …)`；網址 `#/flow/market/<物件 id>`。

## 3. 引擎介面（`flow/index.mjs` 匯出這些；畫面只從這裡 import）
```js
// model.mjs（純函式，回傳新的流程，不改原本的）
blankFlow(data) normalize(flow) edgesOf(flow)→[{ id, from, port, to }] upstream(flow, id) downstream(flow, id) order(flow)
addNode(flow, type, { after, port, before, parent, x, y, params, id })→{ flow, id }   removeNodes(flow, ids, { heal:true })   duplicateNodes(flow, ids)
connect(flow, from, port, to)→flow 或丟錯（說明為什麼不能接）   disconnect(flow, from, port, to)   setNode(flow, id, patch)   renameNode(flow, id, 新id)（連同引用一起改）
layout(flow)→flow（自動排列）   validate(flow)→[{ level:'error'|'warn', node, field, text, fix:{ label, apply(flow)→flow }, open:{ label, path }（要到別頁才修得好的） }]   neededPermissions(flow)   variablesFor(flow, nodeId)→[{ node, label, path, type, sample }]
toJSON(flow) fromJSON(json)→{ flow, warnings }   diffFlows(a, b)→[{ what, node, text }]   bumpVersion('1.0.0', 'patch')
// mode.mjs
stepsToAsk(flow)→[{ id, name, why }]（要先給人看過的那幾步） followSteps(flow)（modeSet 是 false 的照步驟重新決定） startMode(作者寫的)→要放進新流程的 { executionMode?, modeSet? } modeWhy(flow)→給畫面的一句話
// registry.mjs
defineNode defineTrigger nodeType(type) triggerType(type) nodeList() triggerList() GROUPS groupOf(type) resolveFields(def, params) isOnce(def, params)
// expr.mjs
resolve(template, scope) resolveParams(params, fields, scope) evaluate(expr, scope) testConditions(conditions, scope) refsIn(value)→[path] describeConditions(conditions, flow)→白話
// runner.mjs
runFlow(flowOrId, { mode, source, data, from })→{ id, run: Signal, done: Promise<run>, pause() resume() cancel() }     live: Signal<Map<runId, Signal<run>>>     testNode(flow, nodeId, { data })→run（只跑這一步，上游用最近一次或範例資料）
approve(runId, key, { ok, value, note })   cancelRun(id)   pauseRun(id)   resumeRun(id, { from:'failed'|key, confirmUnknown })   rollback(runId)（撤銷這次改過、可以撤銷的東西） canRollback(runId)（有沒有東西可以撤銷）   stopAll()（緊急停止）   onScreen(runId)→收掉（畫面正擺著這次執行，引擎就不另外跳提示；元件裡用 modules/flow/parts.mjs 的 useOnScreen(ids)）
// runs.mjs
listRuns({ flowId, status, days, limit, before }) getRun(id) dropRuns(ids) runStats({ flowId, days })→{ total, ok, failed, cancelled, savedMinutes, cost, byDay }     runsSig（有變動就加一）     exportRuns(ids)   cleanRuns()（照 flow.keepDays 清舊的）
// triggers.mjs
startFlows()（開機呼叫一次；同時開很多分頁只有一頁負責） setEnabled(flowId, on)（先檢查錯誤與權限） nextRuns(flow, { count, from })→[ISO] describeTrigger(trigger)→'每天 07:00' missed: Signal<[{ flowId, at }]> runMissed(list) skipMissed(list) sampleData(trigger)
// cost.mjs
estimate(flow, { runsPerMonth })→{ perRun:[低, 高], perMonth, nodes:[{ id, coins, local }], yuan } spentIn({ flowId, since }) limitsLeft(flow)   costRange(node, params)→[低, 高]   monthlyRuns(flow)→一個月大約跑幾次
// diagnose.mjs
diagnose(run)→{ title, why, node, steps:[{ text, action:{ label, open } | { label, run } }], canResume, code }
// versions.mjs
saveVersion(flowId, note) versionsOfFlow(flowId) restoreFlowVersion(flowId, key)
// generate.mjs
generateFlow(text, { answers, onStep })→{ flow, questions:[{ id, text, options }], notes, by:'ai'|'rules' } editFlow(flow, text)→{ flow, changes } explainFlow(flow)→白話一段
// templates/index.mjs
TEMPLATES→[{ id, no, name, title, desc, group, icon, official, needs:[{ kind:'conn'|'ai'|'permission'|'data', id, label }], vars:[Field], make(vars)→flow }]
```

## 4. 節點與觸發器的登錄（`flow/registry.mjs`，已寫好）
```js
defineNode({ type:'calendar.get_events', name:'讀取行程', desc:'一句話', icon:'calendar-days', group:'data', keywords:'日曆 日程',
  fields:[Field], ports: undefined | [{ id, label }] | (params)=>[…],       // 不寫就是一個輸出口 out
  outputs:[{ id:'events', name:'行程清單', type:'list', sample:[…] }],      // 第一個是主要輸出；sample 給變數選單和試跑用
  perm:'calendar.read', level:'read'|'create'|'update'|'delete'|'share'|'external',
  cost:(params)=>0, once:true（對外送出、不能自動重做的）, container:true（迴圈）,
  run: async (ctx)=>({ events, count, text }) 或 { $port:'true', … }, undo: async (output, ctx)=>{ … }, preview: async (ctx)=>'會做什麼' })
ctx = { params（變數已經換好）, node, flow, run, item, index, signal, mode, scope, log(text, level), progress(0–1), wait({ until | event }), approve({ title, show, value }), tool(name, args), complete(opts)（ai/agent.mjs，會記費用）, connection(id), sub(flowId, data) }
Field = { id, label, type, default, required, hint, placeholder, options:[{ v, label }] 或 (params)=>[…], when:(params)=>bool, advanced:true, vars:true（可以放變數） }
type：text longtext number toggle select multi date time datetime cron duration tags color json code conditions list（要給一個清單變數）map（名稱＝值）object（全站物件，配 kinds:[…]）collection folder project file flow connection（配 service）secret model persona tools（工具多選）module keys place
```
- 節點可以多給 `check:(params, { flow })→[{ level='error', text, field, open:{ label, path }, fix }]`，`validate` 會一起列出來。用到連線的節點呼叫 `nodes/conn.mjs` 的 `connIssues(連線, ['update'])`：連線不在了、沒有允許要做的事，存檔和啟用時就說清楚。
- 欄位可以帶 `connect:'files'`（能做這件事的服務）或 `service`，再加 `need:['update']`。欄位旁邊會出現「連接新的」，連好回來自動選上；連線頁收 `?back=<回到哪一頁>` 與 `?need=<這一步要的權限>`，會把要的那幾項先打開並寫明，由使用者按下連接才算數。已經有的連線不會被放寬。
- 沒有允許過的權限，一次執行只問一次：把後面步驟也缺的一起列出來，答應只算這一次。「權限」頁（`perm.class`、`perm.space`）設成「不允許」的那幾類，流程也不能做，以前允許過的也一樣（代號 `ruled`）；用模型和發通知不算在內，它們有自己的開關。
- `mode:'draft'` 時，會改資料的節點不真的動手：呼叫 `preview`，把「會做什麼」記進輸出。`mode:'approval'` 的流程在第一個會改資料、對外或**會花虹幣**（`cost` 的最多 > 0）的步驟之前先給使用者看一次全部預覽，花虹幣的那幾步會寫出最多花多少；按了才動手、才花。當時還不知道內容、又收不回來的步驟，輪到時再給看一次。出錯時換的備援（`onError.fallback`）是另一種步驟：花不花虹幣、會不會改東西照備援自己的型別算，清單上會寫「這一步出錯時會改用…，最多花多少」；清單沒問到、真的換上去時才要花或要改的，換之前再問。
- 芝芝的每個工具自動就是一個節點：`tool.<工具名>`（欄位由 params 產生）；MCP 工具是 `mcp.call`。

### 分組與顏色（規格第 08 節）
`trigger` 黃 cheese｜`data` 藍 sea｜`ai` 紫 taro｜`action` 綠 matcha｜`logic` 粉 strawberry｜`approval` 棕 cocoa｜`error` 紅 red｜`code` 灰 gray

### 觸發器（25）
`once`{at}　`repeat`{every:'day'|'week'|'month', days:[1–7], monthDay, time, interval}　`schedule`{cron}　`manual`　`voice`{phrase}　`hotkey`{keys}　`note.created`{folderId, tags, noteType}　`note.updated`{noteId, folderId, quietMinutes}　`task.created`{projectId}　`task.done`{projectId}　`task.due`{beforeMinutes, projectId}　`event.start`{beforeMinutes, category, query}　`event.end`{category, query}　`event.done`{category, query}　`file.added`{types}　`record.changed`{collectionId, on, field}　`mail`{connection, query}　`webhook`{topic}（網頁收不到外部請求，用 ntfy 主題轉接）　`rss`{url, connection}　`github`{connection, repo, events}　`location`{lat, lng, radius, on:'arrive'|'leave'}　`nfc`{serial}（只有 Android Chrome）　`device`{what:'online'|'offline'|'charging'|'battery'|'visible', below}　`app.open`{moduleId}　`flow.done`{flowId, status}

### 節點（型別 → 欄位 → 輸出）
| 組 | 型別 |
| --- | --- |
| data | `calendar.get_events`{range:'today'|'tomorrow'|'week'|'next7'|'month'|'custom', from, to, category, query}→events,count,text · `calendar.free_slots`{range, minutes}→slots,text · `tasks.get_pending`{scope:'today'|'overdue'|'week'|'all', projectId, limit}→pending,overdue,count,text · `notes.search`{query, tags, folderId, days, orphan, limit}→notes,count,text · `notes.get`{noteId}→note,title,text · `data.query`{collectionId, conditions, sort, limit}→rows,count · `data.filter`{list, conditions}→items,rest,count · `data.sort`{list, by, dir, limit}→items · `data.merge`{mode:'concat'|'join', a, b, key}→items · `data.transform`{list, map, as:'items'|'text'|'csv'|'json', template}→items,text · `data.dedupe`{list, by}→items,removed · `data.aggregate`{list, by, calc}→groups,text · `data.set`{vars}→各變數 · `calc.formula`{expr}→value · `weather.forecast`{place, days}→forecast,text,rain · `http.request`{method, url, connection, headers, query, body, as}→data,status,text · `rss.read`{url, connection, limit, days}→items,text · `file.read`{fileId}→text,name,size · `file.list`{query, types, days}→files,text · `cards.due`{deckId, limit}→cards,count,text · `habits.today`→left,done,text · `focus.stats`{range}→minutes,text · `ledger.summary`{range}→total,groups,text · `storage.report`→files,bytes,groups,text · `people.birthdays`{days}→people,text · `subs.renewals`{days}→items,text |
| ai | `ai.generate`{prompt, input, persona, model, format:'markdown'|'text'|'json', schema, maxCost, fallback:'offline'|'stop'}→text,json · `ai.summarize`{input, length:'short'|'detail'|'points'}→text,points · `ai.extract`{input, what:'tasks'|'events'|'keywords'|'facts'|'custom', schema}→items · `ai.classify`{input, options}→label,score · `ai.translate`{input, to}→text · `ai.quiz`{input, count}→questions,text · `ai.agent`{goal, input, persona, tools, maxSteps}→text,actions · `ai.team`{goal, input, roles, maxCost}→text,steps · `image.describe`{file, prompt}→text · `audio.transcribe`{file, lang}→text,lines |
| action | `note.create`{title, content, folderId, tags}→note,noteId · `note.append`{noteId, content, position}→noteId · `note.tag`{noteId, tags}→noteId · `task.create`{title, list, due, projectId, priority}→tasks,count · `task.update`{taskId, status, due, priority}→task · `event.create`{title, start, end, category, reminders}→event,eventId · `inbox.add`{text}→itemId · `record.save`{collectionId, recordId, values}→record · `notification.send`{title, body, channel:'app'|'system'|'voice'|'pet', open}→sent · `mail.draft`{connection, to, subject, body}→draftId · `mail.send`{connection, to, subject, body}→sent · `file.write`{name, content}→file · `image.process`{file, op:'resize'|'convert'|'compress'|'palette'|'gray', …}→file,colors · `audio.process`{file, op:'trim'|'convert'|'normalize'}→file · `video.process`{file, op:'frames'|'audio'}→files · `backup.run`{target:'device'|'folder'|connectionId, what, incremental}→files,bytes,text · `snapshot.create`{label}→snapshotId · `tool.*` · `mcp.call`{server, tool, args}→result · `service.<服務>.<動作>`（`connect/` 自動產生） |
| logic | `logic.if`{conditions}（口 true false）· `logic.switch`{value, cases:[{ id, label, op, value }]}（口＝各 case.id 與 else）· `logic.foreach`{list, max, parallel}（容器）→results,count · `logic.loop`{conditions, max, waitSeconds}（容器）→count,last · `logic.wait`{mode:'for'|'until'|'event', minutes, until, trigger} · `logic.merge`{mode:'all'|'any'} · `logic.stop`{status, message} · `logic.subflow`{flowId, data, wait}→output |
| approval | `user.approval`{title, show, allowEdit, timeoutMinutes, onTimeout:'stop'|'skip'}（口 approved rejected）→value · `user.input`{title, fields}→values |
| error | `error.catch`→message,node,code · `error.undo`（補償：撤銷這次改過的）→undone |
| code | `code.js`{input, code, timeoutSeconds}→result（在隔離的沙盒裡跑，沒有網路、碰不到芝芝的資料）· `custom.<id>`（自訂節點工坊做的） |

`conditions` 的格式：`{ op:'and'|'or', rules:[{ left:'{{…}}', op:'eq'|'ne'|'gt'|'gte'|'lt'|'lte'|'has'|'lacks'|'empty'|'filled'|'before'|'after'|'matches', right }] }`

## 5. 畫面

### 工作室導覽
用外殼的 `useStudio(STUDIO)`（`shell/studio.mjs`）：桌面側欄換成工作室自己的導覽（240px，可收成 64px；最上面「回到芝芝」），手機底欄換成 首頁・工作流・模板・紀錄・設定。`modules/flow/studio.mjs` 匯出 `STUDIO` 與 `<Studio>` 外框；所有工作室頁面都包在裡面。

| 網址 | 頁面 | 檔案（modules/flow/） |
| --- | --- | --- |
| `#/flow` | UI-001 自動化總覽首頁 | `home.mjs` |
| `#/flow/list` | UI-002 我的工作流管理 | `list.mjs` |
| `#/flow/new` | UI-003 AI 自動化生成器 | `create.mjs` |
| `#/flow/edit/<id>` | UI-004～008、010、027 節點編輯器、元件庫、屬性、觸發器、條件與變數、控制台、執行動畫 | `editor/` |
| `#/flow/run/<runId>` | UI-009 執行面板 | `run.mjs` |
| `#/flow/runs` | UI-011 執行歷史與日誌 | `runs.mjs` |
| `#/flow/doctor/<runId>` | UI-012 錯誤診斷工作室 | `doctor.mjs` |
| `#/flow/market[/<id>]` | UI-013 模板市場 | `market.mjs` |
| `#/flow/connect[/<服務>][?back=&need=]` | UI-014 第三方應用連接 | `../agents/connect.mjs` |
| `#/flow/mcp` | UI-015 MCP 工具控制台 | `../agents/mcp.mjs` |
| `#/flow/skills` | UI-016 Skills 技能管理 | `../agents/skills.mjs` |
| `#/flow/keys` | UI-017 API 憑證管理 | `../agents/keys.mjs` |
| `#/flow/models` | UI-018 AI 模型選擇器 | `../agents/models.mjs` |
| `#/flow/budget` | UI-019 虹幣消耗與預算 | `budget.mjs` |
| `#/flow/versions/<id>` | UI-020 工作流版本歷史 | `versions.mjs` |
| `#/flow/perms` | UI-021 權限審核中心 | `../agents/perms.mjs` |
| `#/flow/share/<id>` | UI-022 分享與發布 | `share.mjs` |
| `#/flow/nodes[/<id>]` | UI-023 自訂節點開發工坊 | `../agents/custom-node.mjs` |
| `#/themes` | UI-024 主題與 CSS 工坊 | （主題模組） |
| `#/flow/quick`，另有 `openQuick()` | UI-025 手機快捷執行面板 | `quick.mjs` |
| 最上層小浮窗（可關） | UI-026 桌面浮動控制器 | `float.mjs` |
| `#/flow/settings` | UI-028 全局自動化設定 | `settings.mjs` |

`../agents/*.mjs` 的頁面元件收到 `{ route, base }`（`base` 是 `'#/flow'` 或 `'#/agents'`，頁內連結用它組），自己不要包外框，回傳 `<Page>`。

### 節點的樣子（編輯器、模板預覽、執行面板都用同一個 `modules/flow/node-card.mjs`）
寬 224、圓角 12、`--surface` 底、`--line-2` 外框；左邊 32px 的淡底圖示格用該組的色調（`.t-*` 的 `--ts` 底、`--ti` 圖示），右邊名稱（500）與一行摘要（`--ink-3`，例如「今天」「Markdown・最多 300 虹幣」）；右上角狀態：完成打勾、失敗驚嘆號、等待時鐘（圖示加文字給讀螢幕）。選到：`--accent-line` 外框。執行中：外框用該組顏色緩慢明暗；等待確認：低頻呼吸。連線是貝茲曲線 2px `--line`；流動光點用該組顏色。

### 動效（規格第 11 節，一條都不能少，都要尊重減少動畫）
新增節點 淡入並輕微縮放｜拖曳節點 柔和陰影、磁吸對齊｜連接節點 即時貝茲曲線｜執行工作流 連線出現流動光點｜執行成功 節點顯示完成圖標｜執行失敗 邊框變色並定位錯誤｜AI 生成 逐步出現新節點｜等待確認 低頻呼吸動畫｜展開面板 滑動並自適應畫布｜儲存成功 芝芝起司印章動畫（乾淨的三角起司輪廓，**不畫洞**）。
節點動畫 180–240ms，頁面轉場 240ms，畫布目標 60fps（200 個節點拖曳不掉格）。

## 6. 檔案歸屬（同時有好幾個人在寫，只動自己的）
| 工作 | 檔案 |
| --- | --- |
| 引擎 | `flow/{index,expr,runner,runs,triggers,cost,diagnose,versions,kinds}.mjs`、`core/sandbox.mjs`、`tools/chizu-test/flow-engine*.test.mjs` |
| 節點 | `flow/nodes/**`、`tools/chizu-test/flow-nodes*.test.mjs` |
| 連接 | `connect/**`、`modules/agents/connect.mjs`、`tools/chizu-test/connect*.test.mjs` |
| 編輯器 | `modules/flow/editor/**`、`modules/flow/node-card.mjs` |
| 工作室 | `modules/flow/{module,view,studio,home,list,run,runs,doctor,budget,versions,share,settings,quick,float}.mjs`、`modules/flow/style.css` |
| 生成與模板 | `flow/generate.mjs`、`flow/templates/**`、`modules/flow/{create,market}.mjs`、`modules/flow/market.css` |
| AI 中心 | `modules/agents/**`（`connect.mjs` 除外）、`modules/prompts/**`、`ai/{personas,skills}.mjs` |
`flow/model.mjs`、`flow/registry.mjs` 已經寫好，需要改時改最小的一處並寫在回報裡。
