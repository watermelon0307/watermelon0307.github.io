# 静态素材采集（capture/stills）

把网站每一页拍成 1170×2532（390×844 @3x）的截图，给 `tools/intro-video` 的影片用。
页面本身不改：只透过 Playwright 照常点画面、注入采集用的 CSS／JS。内容全部是虚构的简体中文示范资料。

```
node run.js                 # 一行重拍全部：确认本机网站 → 种示范资料（没有才种）→ 逐组拍 → 拼总览图
node run.js --seed          # 强制重种示范资料再拍
node run.js themes system   # 只拍几组（清单会合并，不会清掉别组）
node run.js --list          # 列出所有组
```

也可以分开跑：`node seed.js`（种示范资料，约 2 分钟）、`node capture.js <组…>`、`node capture.js sheets`（拼总览图）。

需要仓库根目录的本机网站 `http://127.0.0.1:8765`（`run.js` 发现没开会自己开、跑完关掉）、预装的 Playwright／Chromium、ffmpeg。
全部重拍约 20–25 分钟（软件算绘）。总览图预设放在暂存区的 `stills-sheets/`，可用环境变数 `CAP_SHEETS=<目录>` 改。

各组拍什么：

| 组 | name |
| --- | --- |
| `home` | home-1（＋元素层）、home-2、home-3 |
| `chat` | chat-list、chat-main（＋元素层、整段讯息长图）、chat-profile |
| `music` | music-home、home-mini-music、music（＋元素层）、music-lyrics、music-immersive |
| `skins` | music-vinyl／sleeve／cd／md／tape／gramophone／jukebox／pod／cover／line／carousel／holo／magazine／shelf／crate／cdwall／glass |
| `call` | call-ring、call、call-typing、call-reply |
| `create` | create-entry、create-templates、create-detail、create-look、create-background、create-speech、create（私人／开放）、create-public、create-preview、create-quick(-2/-3/-4) |
| `people` | library、moments、diary、mood、letters、letter-open、memory、memory-hall、favorites |
| `life` | clock、closet、photos、notes、sms、forum、eats、read、watch、me、wallet |
| `life2` | gallery-entry、gallery（＝anima）、anima-home、space、wander-start、wander-pack、wander、paint、camera、camera-polaroid、pet、pet-egg、ledger |
| `play` | werewolf、tycoon-dice、tycoon、boardclub、debate、roundtable、gacha、neoncity |
| `system` | themes、icons、mcp、connect、store、store-plans、creator、settings |
| `themes` | icons-style、home-theme-1／2／3、home-theme-jelly |
| `lock` | lock（登入前的开场入口；不登入、不对外连线） |
| `mini` | chat-affinity、home-mini、chat-mini-music |

## 档案

| 档案 | 做什么 |
| --- | --- |
| `boot.js` | 开机小工具：`boot()` → `cap`。固定视窗 390×844、DPR 3、zh-CN、`warmth.lang=zh-Hans`、跳过开场、示范登入、假模型、假曲库、把「现在」固定在 2026-12-05 21:30（上海） |
| `seed.js` `seed-data.js` | 示范资料。走页内后端真实路由：角色（宋知远＋五位官方角色）、一来一往的聊天、记忆、来往的信、朋友圈、收藏 |
| `ncm-mock.js` | 音乐页的假曲库：站上自己的虚构歌曲、SVG 封面、仓库里的配乐 |
| `lib.js` | `still()` 拍照并写进清单、`fullPage()` 整页长图、`cutouts()` 元素去背、`writeLayout()` |
| `run.js` | 入口：一行重拍全部 |
| `capture.js` | 主画面、聊天、音乐三组（含元素层与 layout JSON）＋ `sheets` |
| `capture-more.js` | 其余各页（组名见上表） |
| `assets/cam-scene.svg` | 相机页的假镜头画面（原创向量图） |

## boot 小工具

```js
const { boot } = require('./boot');
const cap = await boot();            // 复制黄金 profile 到暂存目录再开浏览器；boot({ dpr: 1 }) 可以先低解析度试
await cap.start();                   // 进主画面（已跳过开场、已登入示范帐号）
const f = await cap.open('Music');   // 开 os/Music(.dc).html，回传那一页的 Frame
await cap.shot('my-shot');           // → public/cap/stills/my-shot.png
await cap.api('/api/bootstrap');     // 页内后端（跟 App 自己走同一条 fetch）
cap.mock.push('TA 的下一句回覆');     // 假模型：下一次聊天请求回这句（换行＝分成几则泡泡）
await cap.setNow('2026-12-05T08:00:00+08:00');
await cap.close();
```

`cap.frame(name)`、`cap.home()`、`cap.css(extra)`、`cap.calm(true)`（关掉后端的随机事件）也都在。

## 产物（`public/cap/`，已被 .gitignore 排除）

- `stills.json`：`[{ name, file, w, h, title, full?, fullH?, layout?, note? }]`，`file`／`full`／`layout` 都是相对 `public/` 的路径
- `stills/<name>.png`、`stills/<name>.full.png`（长页）
- `layout/<page>.json`：`{ page, viewport:{w:390,h:844,dpr:3}, elements:[{ id, kind, rect:{x,y,w,h}, file?, fileOpaque?, cut?, opaque?, glass?, side?, radius?, text? }] }`
  - `rect`：元素框，CSS px，相对整张 390×844 画面左上角
  - `file`：去背（透明底）的图，范围是 `cut`（比 rect 外扩一圈，装得下阴影）；`fileOpaque`：从合成画面直接裁的矩形（含背景）
  - `chat-main.json` 另有 `messages`（整段讯息的透明长图＋每则的位置）；`music.json` 另有 `song`
- `cutouts/<page>/…`

## 采集时动过的地方（都只在浏览器里，不改档案）

- 字体：简体模式下站上仍载入 Noto Sans/Serif TC（标点会置中），采集时把 Google Fonts 的请求换成 SC 字档
- 音乐页：云端曲库换成假的（见上）；第三方平台的登入卡与「· 网易云」字样隐藏
- 相机页：`#cm-pic[hidden]` 没有隐藏、会盖住取景（站上的样式问题），采集时补一条 CSS；镜头是假镜头
- 通话页：外壳的「回桌面」浮钮隐藏
- 「让 TA 动起来」（Live2D）没有点：要先同意第三方授权并从对方网站下载
- 「胆大党套装」那一组图示（含同组的原创版）都没有拍；Icon 工坊、界面工作室只拍第一屏，避免清单往下带到那一组
