# 已读回复与历史刷新回归

## 消息从屏幕上消失

在隔离账号中使用真实 SQLite、IndexedDB、事件处理和私聊窗口，固定模型输出并触发指定的后台动作。测试不访问线上账号，不产生模型费用。旧版基准取自 `fa9f49d7`，修复在 `d360a403`。

| 操作 | 旧版复现 | 修复后 |
|---|---|---|
| 已读、输入草稿后触发延迟自动撤回 | 数据库标为撤回，原文隐藏 | 原文和草稿均保留 |
| 用户已接话或原消息已编辑 | 自动动作仍会撤回 | 跳过过期动作 |
| 后台将已读的主动消息判为重复 | 删除并再次生成 | 保留整轮，测试只生成一次 |
| 正常文字自动转语音 | 默认收起文字 | 播放条与原文共存，可手动收起和展开 |
| 历史读取期间同一条消息写入最终文字 | 较早的读取覆盖新版显示 | 采用同一会话、同一消息编号的新事件 |
| 重复送达、手动删除、重开应用 | 对照组保留一份，手动删除有效 | 仍只有一份，已删除项保持删除，已读回复与语音仍在 |

`index.app.js` 在自动更改前核对原会话、发送者、当前分支、已读时间和后续用户消息。未读且未改动的角色消息仍可按原有设置模拟撤回。`os/adapters.js` 的消息更新只保留到当次历史请求结束。`os/chat-plus.js` 用有限容量保存手动展开状态。没有修改数据库结构或套用历史迁移。旧记录中仍有转写的普通自动语音可显示原文，已经删除或撤回的记录不会自动还原。

`tools/perf-test/chat-recovery.e2e.mjs` 和 `tools/perf-test/chat-delivery.mjs` 覆盖上述路径，已加入 `.github/workflows/check.yml`。另用 `scroll` 和 `settings` 检查上滑、来信不抢阅读位置、简繁切换及从主页重进设置。模糊的修复在 `7eb696d2`，新消息不再从整行滤镜和缩放开始。

```sh
ROOM_CASE=delivery node tools/perf-test/chat-recovery.e2e.mjs
ROOM_CASE=scroll node tools/perf-test/chat-recovery.e2e.mjs
ROOM_CASE=settings node tools/perf-test/chat-recovery.e2e.mjs
```

## 角色语音条

- 所有角色都不发语音条时，在「设置 → 陪伴与聊天」关闭「允许角色发语音条」。当前账号的私聊和群聊都生效。
- 只想限制某段私聊时，点聊天顶部的角色名，打开「聊天设置」，在「角色发语音条」选择「禁止」并保存。改回「跟随总开关」即可恢复。总开关关闭时，单个聊天不能重新开启。
- 默认沿用原行为。关闭后，普通回复、唱段以及分享画面时请求的语音回复均保留文字。已有语音、自己发送语音、朗读和通话不变。自动播放仍有独立设置。

`os/settings-hub.js` 和 `os/chat-menu.js` 分别保存账号和会话偏好。`index.app.js` 写入语音前检查当前 SQLite 设置，处理生成期间的变更。`yw-screen.js` 在分享画面时根据有效设置显示回复方式。无需数据库迁移。回滚这一项时可保留偏好字段，旧版忽略这些字段并沿用原来的语音行为。

`ROOM_CASE=voice node tools/perf-test/chat-recovery.e2e.mjs` 通过聊天资料卡与设置页操作开关，在隔离账号里将自动语音概率调至 100% 做对照。检查回复中途关闭、其他会话、重新开启、群聊、唱段、分享面板、写入冲突，以及重开后原消息的类型和偏好。测试使用本地输出，不请求付费音频。

## 追加性能巡检

原三页的记录见 [3D 巡检](warmth-3d-2026-12-16.md)。另一次主线检查发现宅邸与人格调香室的长任务。`os/manor/explore.js` 分批准备初次绘制所需的资源，后续切换灯光时继续接收滑动。`os/w3d.js` 和 `os/persona-3d.js` 通过 `os/w3d-light.js` 共用环境光资源的加载和还原逻辑。软渲染时按需读取 `os/w3d-perfume.bin`，由 `sw.js` 限量缓存。文件不可用时尝试在 Worker 中计算，缺少相关接口时仍可走原有的同步光照，耗时可能较长。

- 本地 Chromium 软件渲染每页六组对照。宅邸最长任务从 8,631 ms 降至 3,589 ms，调香室从 6,272 ms 降至 2,108 ms。两页全组合 72 次，峰值分别为 3,428 ms 和 712 ms。此项只覆盖巡检采样窗口。
- 另测画布真实绘制、切换、卸载和故障回退。断开调香室的光照文件时，原同步回退单次最长任务 4,063 ms，后台计算复测 1,772 ms。后台计算仍需等待，首次可见耗时从 5,470 ms 增至 7,246 ms。两条光照路径与实时参考在六种材质的 491,520 个通道上差异均为零。
- 额外一次三页同时启动的独立首帧测试中，平行漫游仍有一次 4,042 ms 长任务。页面能正常绘制和卸载。需在不同硬件、持续负载下继续测量，尤其是缺少后台绘图的设备。

```sh
node tools/check/check.mjs --pages Manor,Persona --jobs 3 --timings --full
node tools/perf-test/manor.e2e.mjs
node tools/perf-test/w3d-light.mjs --persona
node tools/perf-test/w3d-rooms.e2e.mjs
node tools/perf-test/w3d-start.e2e.mjs
node tools/check/offline.test.mjs
```

## 主题地图复测

`880e5cf1` 在本地用 `node tools/check/check.mjs --jobs 3 --timings` 完成 112 页、679 项巡检。无阻断问题。长任务告警出现在主题地图（5,008 ms）和 `NeonEntry`（5,458 ms）。后者按约定跳过。私聊六组最高 1,709 ms，`Abyss` 最高 2,781 ms。

`os/manor/prepare.js` 由宅邸与主题地图共用。软件绘图时，将编译和材质上传拆开，在地图切换前保留可操作的插画。画布离屏预热后按实际尺寸显示。`os/manor/rooms-3d.js` 在换房或图形上下文丢失后放弃旧任务。`tools/perf-test/w3d-rooms.e2e.mjs` 只接受完整尺寸、可见且已绘制的画布。`sw.js` 将共用模块加入离线缓存。

- `node tools/check/check.mjs --pages Atlas --jobs 3 --timings --full` 复测 36 组，最高 3,001 ms，无超过 4 秒的采样。
- 另测 Chromium 软件绘图，三种尺寸同时冷启动，重复两轮，持续观察至画布可见。超过 4 秒的样本从 6/6 变为 4/6，最高从 8,780 ms 到 6,568 ms。两轮差异较大，无法保证冷启动稳定达标。常规巡检的采样期可能在首次绘制前结束。
- 回滚地图优化时需一起还原 `os/manor/explore.js`、`os/manor/rooms-3d.js` 和共用模块，以及对应离线缓存条目。私聊保护可独立保留。

## 回滚与限制

聊天和房间改动独立提交。可单独反向应用对应提交，保留后续角色及内容更新，为 `index.html` 和 `sw.js` 设置同一新版本并重建入口索引。不要重置个人存档。故障注入可以验证这些具体路径，无法确认用户设备上某一条历史消息经历了哪条路径。WebKit 使用 Linux WPE，仍需在真实 iPad 和付费模型上验证。
