/* 餘溫的 service worker
   1. 網站本身（外殼、主畫面、聊天……）：「先問網路」——每次打開頁面（index.html、os/ 的畫面）都跟伺服器確認有沒有新版
      （沒變只回一個很小的 304，用這台存的那份，不用整包重下載）；js／css 跟 GitHub Pages 一樣 10 分鐘內不重問，
      但只要發現頁面有新版，接下來的 js／css 也一律重問。連不上網路時才拿這台上次存下的那一份，所以沒網路也打得開主畫面、
      看得到聊天（聊天本身存在 IndexedDB）。存的那份不會一直卡在舊版。
      快取的名字帶著 VERSION：換了這個檔案的規則就換 VERSION，舊的在 activate 時刪掉。
      已有副本時，等候回應標頭至多 1.5 秒。如果同一份檔案正由背景更新，直接取用已經存好的副本。
      換版失敗時另存有檔案版本標記（ETag）的公開主程式。下次安裝會先向伺服器確認內容沒有變動。
   2. 推播：每一則都跳通知（iPhone 規定不能靜默；內容只有「沈硯傳了一則訊息」這類固定的話）
   3. 點通知：已經開著的餘溫就帶到前面、打開那段聊天；沒開就開一個新的
   4. 推播服務換了訂閱：在這裡先重新訂閱，開著的頁面再把新的存到伺服器
   5. 打開頁面時連不上網路、這台也沒存過那一頁：給一頁「現在連不上餘溫」（有重試鈕），不是瀏覽器的錯誤頁
   6. 歌曲封面（網易雲的圖片）：看過的存在這台（最多 120 張，空間不夠就不存），見下面 cover()
   只管同一個網站的 GET（封面圖片例外）；外部的 API（官方聊天、錢包、雲端存檔、登入）完全不經過這裡，離線時照原本的方式馬上失敗、顯示原本的訊息。 */
const VERSION = "2026-12-24-v1720-real-friends";            // 改了下面的規則或 SHELL 清單就換一個字
const SHELL = "yw-shell-" + VERSION;      // 外殼、開場、主畫面、聊天要的檔案（頁面閒下來時整批存一次：yw-warm）
const PAGES = "yw-pages-" + VERSION;      // 其他用過的畫面與檔案（最多 MAX_PAGES 個，舊的先丟）
const OFFLINE_CACHE = "yw-offline-v1";
const MAX_PAGES = 160;
const FRESH_MS = 10 * 60 * 1000;          // 和 GitHub Pages 的 max-age=600 一樣：10 分鐘內存過的檔案（不是頁面本身）直接用，不再問
const SCOPE = self.registration.scope;
const OFFLINE_URL = new URL("offline.html", SCOPE).href;
// 只存這些種類（音樂、影片、3D 模型太大，不存；存了也會擠到 IndexedDB 的空間）
const KEEP = /\.(?:html|js|mjs|css|json|webmanifest|svg|png|webp|jpg|jpeg|gif|woff2?|wasm)$/i;
// 開場／登入頁不存：沒網路時它什麼都做不了（登入要網路），給「現在連不上餘溫」比較誠實，也省 2 MB 空間
const NO_KEEP = new URL("intro/", SCOPE).href;
const NOTE_REVIEW = ["os/notes/panel.mjs","os/notes/assistant.mjs","os/notes/dialog.mjs","os/notes/task-panel.mjs","os/notes/tasks.mjs","os/notes/diary.mjs","os/notes/diary-panel.mjs"];
const NOTES_BUNDLE = ["os/Notes.dc.html", "os/notes-merge.js", "os/skin/Notes.css", "os/demo-chars.js"];
// 升級時依過去已快取的入口選取完整相依檔。只搬程式，使用者的相片與筆記仍在原本的儲存區。
const ALBUM_BUNDLE = [
  "os/Album.html", "os/album.css", "os/album-store.js", "os/album-cloud.js", "os/album-sync.mjs",
  "os/album.js", "os/album-tools.js", "os/album-studio.js", "os/album-auto.js"
];
const WORLD_BUNDLE = ["os/WorldBook.html", "os/vecmem.js", "os/world-engine.js", "os/world-studio.js", "os/context-menu.js", "os/world-studio.css"];
const SETTINGS_BUNDLE = [
  "os/Settings.dc.html", "os/preferences.js", "os/todo-core.js", "os/todo-editor.css", "os/agenda-availability.mjs", "os/agenda-holds.mjs", "os/agenda-browser.mjs", "os/agenda-ics.mjs", "os/agenda-import.mjs", "os/agenda-import-panel.mjs", "os/agenda-sheet.mjs", "os/agenda-export.mjs", "os/settings-hub.js", "os/tasks.js", "os/fluid.js", "os/daybook.js", "os/daybook.css", "os/duo-cfg.js",
  "os/fluid-panel.js", "os/fluid-panel.css", "os/recovery.js", "os/recovery.css",
  "os/skin/Settings.css", "os/sing-settings.js"
];
// 更新完成後即使馬上斷線，也必須能從設定撤回權限，不依賴曾經開過這些頁面。
const PRIVACY_BUNDLE = [
  "os/Universe.html", "os/universe.js", "os/universe.css", "os/soul-day.js", "os/soul-day.css",
  "os/Proactive.html", "os/proactive.css?v=20261217b", "os/proactive.js?v=20261217b",
  "os/Percept.html", "os/liquid-glass.css", "os/liquid-glass.js",
  "os/Device.html", "os/ai.css", "os/device.css", "os/device-page.js", "os/skin/Device.css"
];
// 配樂引擎每次換版保留。設定頁只在用過時下載，不預載音檔。
const OST_BUNDLE = ["os/OST.html", "os/ost-page.js", "os/ost-page.css", "os/skin/OST.css"];
// 裝置頁只探測捷徑是否存在。只在實際開過時保留捷徑頁的相依檔，不快取收件匣的 API。
const SHORTCUTS_BUNDLE = ["os/Shortcuts.html", "os/shortcuts-page.js", "os/shortcuts.css", "os/skin/Shortcuts.css"];
const SHORTCUTS_FILES = [...SHORTCUTS_BUNDLE, "yw-idn.js", "os/bridge.js", "os/bridge.css", "os/ai.css", "os/phone-theme.css"];
// 主畫面文字天氣只需要 core。用過天氣瓶時另保留其資料層與瓶身輪廓，3D 資源仍按需載入。
const WEATHER_CORE = "os/weather-bottle/wb-core.js";
const WEATHER_CODE = ["os/weather-bottle/wb.js", WEATHER_CORE, "os/weather-bottle/wb-shapes.js"];
// 這兩頁使用帶版本參數的實際網址。只在舊版已快取該入口時保留完整相依檔。
const CONNECT_BUNDLE = [
  "os/Connect.html", "os/connect.css?v=20261216-mobile1", "os/mcp.js?v=20261216-mobile1",
  "os/mcp-cards.js?v=20261215-flow3", "os/didi.js?v=20261216-mobile1",
  "os/connect-mobile.js?v=20261216-mobile1", "os/connect-rest.js", "os/rest-tools.mjs", "os/connect.js?v=20261216-mobile1"
];
const IDENTITY_BUNDLE = ["os/Identity.html", "os/identity.css?v=20261207b", "os/identity.js?v=20261208a"];
// 工作空間的專用檔只保留給用過的人。待辦由設定共用，心情、相簿統計各有自己的相依檔。
const WIDGET_BUNDLE = ["os/Widgets.html", "os/widgets/view.mjs", "os/widgets/cards.mjs", "os/widgets/panel.css", "os/widgets/strings.mjs"];
// 鎖屏預設關閉：只替打開過設定頁的人保留。開著鎖屏的人沒網路時也要能照常解鎖。
const LOCK_BUNDLE = ["os/LockScreen.html", "os/lock-screen.js", "os/lock-screen.css", "os/lock-setup.js", "os/lock-setup.css"];
const WORKSPACE_BUNDLE = ["os/Workspace.html", "os/workspace.js", "os/workspace.css", "os/skin/Workspace.css"];
// 跑團、電台與遊戲共用的模組只在 SHELL_LIST 列一次，仍按個別入口保留。
const SHARED_LIVE = "os/shared/live.mjs";
const SHARED_ROOM = "os/shared/link-room.mjs";
const SHARED_REVIEW = "os/shared/private-model.mjs";
// Reopen public artwork and case rules only. No evidence, AI output,
// invitations or user-specific RPC responses enter this list.
const CASE_BUNDLE=["os/Casebook.html","os/casebook/app.mjs","os/casebook/art.mjs","os/casebook/casefiles.mjs",
  "os/casebook/guide.mjs","os/casebook/session.mjs","os/casebook/sheets.mjs","os/casebook/strings.mjs",
  "os/casebook/styles.css","os/casebook/views.mjs"];
// Shared drafts and receipts remain outside Cache Storage. Reopen only
// the static shell and the private, on-device source picker.
const SDK_BUNDLE=["os/Developer.html","yw-release.js","os/market-api.js","os/developer/editions.mjs","os/developer/keys.mjs","os/developer/handoff.mjs",
  "os/developer/app.mjs","os/developer/player.mjs","os/developer/example.mjs",
  "os/developer/strings.mjs","os/developer/styles.css","os/myapps.js","os/MyApp.html","os/myapp.js","os/applab.css","os/skin/MyApp.css",
  "os/AppLab.html","os/applab.js","os/lab-run.js","os/lab-run.css","os/applab-tpl.js","os/ai-maker.js","os/skin/AppLab.css"];
const SDK_PLAYER_COPIES = [
  ["os/MyApp.html",2463,"0b3201168a749c0aaa87012c0d03f0194954a360a7e53b87b6ee7acaa6b0453b"],
  ["os/myapp.js",3937,"396ede74cf2e082c4bd26d0a43723dfd655beb3278084d881f4cbfe6ae98f420"],
  ["os/myapps.js",21870,"af93a52dbbf572ef1129519ad99906f781544d010b0ec9a7c5c423b06d7e73b7"],
  ["os/applab.css",9006,"ef9143fb02744e0d078fdc228262f61f204c05163d64277e70dd59a684d2aac1"],
  ["os/skin/MyApp.css",293,"0127a76e56713f4a6a6d6e560bd09615666946572b5a0e6502cc8a3e24eb1a2f"],
  ["os/Developer.html",1293,"fb8dfd321fa85b183f19d5ecb55650e256aabdfd62af051e42f30c19f1fa4aad"],
  ["os/market-api.js",11213,"dabd836efd167578e78d6773157751512ac5139981a9708b20bde0bae4715197"],
  ["os/shared/markup.mjs",727,"b19344e398056c3bdce68069b416c74f77d5d1a3c1d0db8d76eeeec81d38ddf9"],
  ["os/bridge.js",136300,"18232103acfc90f62f5da1bf2df647fe34de7891330de3c543ac77971518e388"],
  ["os/bridge.css",26294,"48b47d5cb4684a210d87597646bed5ac0e6c4c0092b78b811e7cc9ae711b28b3"],
  ["os/skin/kit.css",22804,"60d26ac1ce30042d668b7f70e7b5ef1bb1c0c695639becc76ed32393908970bf"],
  ["os/skin/aero.css",2365,"97fe8ce10afef3c6d9b7c9809d8b2ce2bccc7716fcdefa188ddb887ec58d2713"],
  ["os/skin/motion.js",12374,"3f18656a0829ebfebc5454f5c504b5f3ad063cf8325cc3115bbd11c93fdd56e4"],
  ["os/i18n.js",246384,"9a9426432a5b7da1bcc2d9c6f48f9cda78543fd45300c9e176f0bbba0f6160d9"],
  ["yw-idn.js",33347,"47a513f6bac3058db615d22b8da063b79dbfe2d6cfa5af668c02c2c59258e231"],
  ["yw-sdk.js",5891,"59e6e93a0732933d782662ce34acd311c2a4a44a0b74e801acad14219a758233"],
  ["yw-release.js",8144,"0c33758e16c038e76f75faff9d4d59890b6e68e1e9cf1c9d882f5463f6eb7687"],
  ["os/developer/app.mjs",23664,"84dd59ad8b4138c81c5d430c93d6386fbca0071b06d6e8c99d0c92637a01fa0b"],
  ["os/developer/example.mjs",2832,"519c1365693666ce2297f92c187975f4e79ba811b0246e79b3fc246192ad1983"],
  ["os/developer/editions.mjs",10718,"16740e474e07bace6f1a647400b8c9a4a85506c50ea5919cc957916a195afd1e"],
  ["os/developer/handoff.mjs",8519,"cfbf325138a62f62299ee9d7dfff3abd0ed2d1c77a7ef63ced5ad9df6bfac0c1"],
  ["os/developer/keys.mjs",3594,"bd10b04d94fa3cd2cc222e43191ba8af464858ee517ee7db340ff33de9b7f4e8"],
  ["os/developer/strings.mjs",43806,"f5e5c513b6877f131977dd10c62fdea22753112e0d917c955239f6c60f29221d"],
  ["os/developer/styles.css",8552,"99b443c4c38d3e610b08baf8ef4bdbfca353eef6cc2da51d268f7a7f972d5403"],
  ["os/developer/player.mjs",9459,"cd9b1ef485da059d479cdfc6a30f8c4ca998e0d1cb845325a60d61aa11ef0647"]
]; // sdk player copies
const STAGE_CUES=["os/stage/cues.mjs","os/stage/showcase.mjs","os/stage/cues.css","os/stage/ambience.mjs",
  "os/stage/strings.mjs","os/stage/figures.mjs","os/stage/backdrop.mjs"];
const QUILL_BUNDLE=["os/Quill.html","os/quill/app.mjs","os/quill/views.mjs","os/quill/document.mjs",
  "os/quill/session.mjs","os/quill/strings.mjs","os/quill/styles.css",
  "os/quill/tape.mjs","os/quill/take-desk.mjs","os/quill/take-player.mjs","os/quill/take-source.mjs","os/quill/take-mic.mjs",
  "os/quill/joint-live.mjs","os/quill/joint-model.mjs","os/quill/joint-views.mjs","os/quill/joint-player.mjs","os/quill/joint-desk.mjs",
  "os/quill/reel-desk.mjs","os/quill/reel-views.mjs","os/quill/reel-model.mjs",
  "os/quill/reel-media.mjs","os/quill/reel-store.mjs","os/quill/reel-play.mjs",
  "os/quill/reel-movie.mjs","os/quill/reel-mix.mjs","os/quill/reel-paint.mjs",
  "os/quill/reel-compact.mjs","os/quill/reel-webm.mjs","os/quill/reel-verify.mjs"];
// PLAY keeps its small lobby and instructions locally only after use.
// No credentials, private game projections or actions go into Cache Storage.
// Only static stage assets persist. All performances, ballots and rights
// are freshly projected by an authenticated RPC on each visit.
const FESTIVAL_BUNDLE=["os/Festival.html","os/festival/app.mjs","os/festival/views.mjs","os/festival/scene.mjs",
  "os/festival/copy.mjs","os/festival/session.mjs","os/festival/strings.mjs","os/festival/styles.css",
  "os/festival/rill.mjs","os/festival/rill-control.mjs","os/festival/rill-views.mjs","os/festival/rill-player.mjs","os/festival/rill-score.mjs","os/festival/shoal.mjs"];
// Preserve the local map and projection code only after first use. Never
// cache group state. Retain the spatial renderer only for a prior 3D visit.
const ISLES_BUNDLE=["os/Isles.html","os/isles/app.mjs","os/isles/art.mjs","os/isles/atlas.mjs",
  "os/isles/chart.mjs","os/isles/harbor.svg","os/isles/palette.mjs","os/isles/render.mjs","os/isles/session.mjs",
  "os/isles/strings.mjs","os/isles/styles.css","os/isles/views.mjs"];
const ISLES_MUSIC=["os/isles/music.mjs"];
const ISLES_3D=["os/isles/spatial.mjs","os/isles/landscape.mjs"];
const VOYAGE_NOTES=["os/voyage/stops.mjs","os/voyage/strings.mjs"];
// Upgrade the flat city together with an opened journal. Keep the GPU
// renderer and shared Three.js behind a separate first-use boundary.
const COAST_MAP=["os/city/app.mjs","os/city/grid.mjs","os/city/engine.mjs","os/city/jobs.mjs","os/city/portrait.mjs",
  "os/city/paper.mjs","os/city/view.mjs","os/city/panels.mjs","os/city/strings.mjs","os/city/workshop.mjs",
  "os/city/controls.mjs","os/city/souvenir.mjs","os/city/city.css","os/city/islands.mjs",
  "os/city/tide-grid.mjs","os/city/tide-work.mjs","os/city/tide-engine.mjs","os/city/tide-journal.mjs","os/city/tide-art.mjs","os/city/tide-panels.mjs"];
// Entering a group lobby loads these static modules. Account and session
// responses stay on the authenticated POST path, never in shell storage.
const COAST_TEAM=["os/city/company.mjs","os/city/company-map.mjs","os/city/relay.mjs","os/city/meet-model.mjs","os/city/meet.mjs","os/city/garden-model.mjs","os/city/garden.mjs","os/city/outing.mjs","os/city/plan.mjs","os/city/glass.mjs","os/city/glass-grid.mjs",
  "os/city/harbor-model.mjs","os/city/harbor.mjs"];
const COAST_3D=["os/city/street.mjs","os/city/miniature.mjs","os/city/districts.mjs","os/city/commuter.mjs","os/city/tide-street.mjs"];
const VOYAGE_BUNDLE=["os/Voyage.html","os/voyage/app.mjs","os/voyage/views.mjs","os/voyage/art.mjs",
  "os/voyage/home.mjs","os/voyage/voyage.css",...VOYAGE_NOTES,...COAST_MAP];
// Preserve the W3D dependencies only for a previous 3D preview.
// 旅行（os/Travel.html）：打開過才留；地圖資料用到才載，不進啟動清單
const TRAVEL_BUNDLE=["os/Travel.html","os/travel-steps.js","os/travel/app.mjs","os/travel/cx.mjs","os/travel/store.mjs","os/travel/engine.mjs","os/travel/ai.mjs",
  "os/travel/trips.mjs","os/travel/steps.mjs","os/travel/from-wander.mjs","os/travel/card.mjs","os/travel/geo.mjs","os/travel/styles.mjs","os/travel/globe.mjs","os/travel/map.mjs",
  "os/travel/land-110.mjs","os/travel/land-50.mjs","os/travel/places.mjs","os/travel/travel.css"];
// 自動定位（yw-locate.js）認城市用的表：打開過才整組留著，換版後離線也認得
const CITY_TABLE=["os/travel/places-cn.mjs","os/travel/geo.mjs","os/travel/places.mjs"];
const VOYAGE_3D=["os/voyage/room3d.mjs","os/w3d.js","os/w3d-light.js"];
const PLAY_BUNDLE = ["os/Play.html", "os/play/app.mjs", "os/play/session.mjs", "os/play/views.mjs",
  "os/play/art.mjs", "os/play/game.mjs", "os/play/kitchen.mjs", "os/play/kitchen-view.mjs", "os/play/strings.mjs", "os/play/styles.css", "os/play/valley.svg"];
const SHARED_AUDIO = "os/shared/voice.mjs";
// Entering a group broadcast only retains static assets. Never cache
// rosters, transcripts, signalling, authentication or permission decisions.
const AIR_BUNDLE = ["os/Air.html", "os/air/app.mjs", "os/air/styles.css", "os/air/dusk.svg",
  "os/air/music.mjs", "os/air/program.mjs", "os/air/script.mjs", "os/air/poll.mjs","os/air/audition.mjs", "os/air/replay.mjs", "os/air/bookmarks.mjs", "os/air/questions.mjs", "os/air/session.mjs", "os/air/strings.mjs", "os/air/views.mjs"];
const SHARED_UI = ["os/shared/markup.mjs", "os/shared/uuid.mjs"];
// A previously used knowledge base needs both the on-device document
// service and its editor. No query or model response enters this cache.
const KNOWLEDGE_BUNDLE = ["os/Knowledge.html","os/knowledge/app.mjs","os/knowledge/art.mjs","os/knowledge/core.mjs",
  "os/knowledge/document.mjs","os/knowledge/graph.mjs","os/knowledge/search.mjs","os/knowledge/sources.mjs",
  "os/knowledge/strings.mjs","os/knowledge/styles.css","os/knowledge/views.mjs"];
const FILES_BUNDLE = ["os/Files.html", "os/files.mjs", "os/files.css", "os/work-files.js", "os/work-files.css", ...SHARED_UI];
// 用過 GitHub 頁的人離線也打得開（看得到帶進來的倉庫與改動數）；GitHub 的回應從不進快取。
const GITHUB_BUNDLE = ["os/GitHub.html", "os/github.mjs", "os/github-api.js", "os/github-files.mjs", "os/github.css"];
// Retain the editor and file paths for a previously visited dressing room
// or theater. Only a prior renderer download opts into its heavy runtime.
const STAGE_BUNDLE=["os/Stage.html","os/stage/app.mjs","os/stage/cast.mjs","os/stage/media.mjs",
  "os/stage/views.mjs","os/stage/backdrop.mjs","os/stage/strings.mjs","os/stage/stage.css",
  "os/stage/cues.mjs","os/stage/cues.css","os/stage/story.mjs","os/stage/story.css","os/stage/ambience.mjs","os/stage/picture.mjs",
  "os/stage/direction.mjs","os/stage/routes.mjs","os/stage/sample.mjs","os/stage/figures.mjs"];
const THEATER_BUNDLE=["os/Theater.html","os/theater.css?v=20261207a","os/theater.js?v=20261218b","os/skin/Theater.css"];
const OUTFIT_BUNDLE=["os/Avatar.html","os/avatar.css?v=20261221looks","os/avatar.js?v=20261221looks",
  "os/skin/Avatar.css","os/wardrobe.js?v=20261221looks"];
const VIEWER_BUNDLE=["os/avatar-stage.html","os/avatar-store.js?v=20261221looks","os/avatar-stage.js?v=20261221role","os/l2d-emotion.js"];
const STUDIO_PATH=[...STAGE_BUNDLE,...THEATER_BUNDLE,...OUTFIT_BUNDLE,...VIEWER_BUNDLE];
const STAGE_PATH=[...FILES_BUNDLE,...WORKSPACE_BUNDLE,"os/mood-store.js","os/album-store.js","os/rating.js"];
const RENDER_2D=["vendor/live2d/live2dcubismcore.min.js","vendor/live2d/pixi.min.js","vendor/live2d/cubism4.min.js"];
const RENDER_3D=["vendor/three-vrm/three-vrm.bundle.min.js"];
const TABLE_BUNDLE = [
  "os/Table.html", "os/table/styles.css", "os/table/observatory.svg", "os/table/app.mjs", "os/table/ui.mjs",
  "os/table/postcard.mjs", "os/table/atlas.mjs", "os/table/atlas-editor.mjs", "os/table/views.mjs", "os/table/session.mjs", "os/table/strings.mjs", "os/table/story.mjs",
  "os/table/workshop.mjs", "os/table/portable.mjs", "os/table/performer.mjs", "os/table/voice.mjs", SHARED_AUDIO,
  "os/Modules.html", "os/modules/app.mjs", "os/modules/catalog.mjs", "os/modules/library.mjs",
  "os/modules/strings.mjs", "os/modules/views.mjs", "os/modules/styles.css", "os/modules/library.svg", SHARED_LIVE
];
const TRPG_BUNDLE = ["os/TrpgClub.html", "os/trpg.css", "os/trpg.js", "os/trpg-modules.js",
  "os/trpg-rules.js", "os/trpg-gm.js", "os/trpg-scenes.js"];
// 禮物商城：打開那一頁、或在聊天與通話裡按「送禮物」才載，不進安裝清單
const GIFTS_BUNDLE = ["os/Gifts.html", "os/gifts.css", "os/gifts.js", "yw-gifts-live.js"];
// Only migrate the weekly editor for people who opened TA's schedule.
// 琴譜（TA 寫的鋼琴小品）：打開過才留著，不放進第一次安裝的清單
const NOCTURNE_BUNDLE = ["os/Nocturne.html", "os/nocturne.css", "os/nocturne.js", "os/nocturne-staff.js", "os/nocturne-page.js"];
// 一起看書：同樣打開過才留著
const READ_BUNDLE = ["os/Read.html", "os/read-side.js", "os/read-side.css", "os/skin/Read.css"];
const SCHEDULE_BUNDLE = ["os/Schedule.html", "os/schedule.css?v=20261221impact", "os/schedule.js?v=20261221impact", "os/schedule-week.mjs", "os/skin/Schedule.css"];
const MEMFILE_BUNDLE = ["os/MemFile.html", "os/memfile.css", "os/memfile.js"];   // 記憶檔案（聊天室的確認卡、記憶館、聊天設定進來）
const LIFE_BUNDLE = ["os/LifeFile.html", "os/lifefile.css?v=20261221topic", "os/lifefile.js?v=20261221find", "os/skin/LifeFile.css"];
const TA_PHONE_BUNDLE = ["os/TaPhone.html", "os/ta-phone.css", "os/ta-phone.js", "os/skin/TaPhone.css"];
const DREAM_BUNDLE = ["os/Dream.html", "os/dream.css?v=20261217b", "os/dream-store.js?v=20261221grant", "os/dream.js?v=20261221grant", "os/dream-sharing.mjs", "os/skin/Dream.css"];
const CLOCK_BUNDLE = ["os/Clock.dc.html", "os/clock3d.js", "os/slash.js", "os/skin/Clock.css"];
// 用過 ANGEL.NET 才保留整套程式，斷網可管理分享權限。無影音串流、使用者貼文或 API 快取。
const ANGEL_BUNDLE = [
  "os/Angel.html", "os/ncm-client.js", "os/angel/angel.css?v=20261222myday",
  "os/air/dial.css", "os/air/dial.mjs", "os/air/dial-plan.mjs", "os/air/dial-engine.mjs", "os/air/dial-point.mjs", "os/air/dial-carry.mjs",
  "os/air/carry.mjs", "os/air/album.css", "os/air/album.mjs","os/air/album-list.mjs","os/air/mixdown.mjs", "os/air/story.css", "os/air/letters.mjs", "os/air/cue-index.mjs", "os/air/repeat.mjs", "os/air/story.mjs","os/air/offline-story.mjs","os/air/original.mjs",
  "os/angel/an-core.js?v=20261221slots", "os/angel/an-feed.js?v=20261221visit", "os/angel/an-people.js?v=20261217contacts1",
  "os/angel/an-club.js?v=20261222myday", "os/angel/an-room.js?v=20261217af", "os/angel/an-library.js?v=20261220lineup", "os/angel/studio.mjs", "os/angel/special.mjs", "os/angel/ensemble.mjs","os/angel/partners.mjs", "os/angel/relay.mjs", "os/angel/relay-engine.mjs", "os/angel/playlist.mjs", "os/angel/lineup.mjs", "os/angel/shelf.mjs", "os/angel/recording.mjs", "os/air/voiceover.mjs", "os/air/compressed.mjs", "os/air/wav.mjs", "os/air/program-file.mjs", "os/angel/an-fm.js?v=20261221dial",
  "os/angel/an-space.js?v=20261223works", "os/angel/an-works.js", "os/angel/an-works.css", "os/angel/an-settings.js?v=20261221slots", "os/angel/an-main.js?v=20261221visit"
];
// 聊天朗讀和 ANGEL FM 共用外殼的播放程式。用過其中一個入口時，
// 換版前就要備好程式，不能等到下次連網。音檔及角色資料不在此清單。
const VOICE_OUTPUT = "yw-voice-out.js";
// A shared skin only needs the reader. Wallpaper playback does not start
// the project database or the editor. A previously used editor can reopen
// immediately after an offline update and publish a new composition.
const WALLPAPER_FILES = ["theme-studio/desktop.mjs","theme-studio/scene.mjs",
  "theme-studio/boards.mjs","theme-studio/home-scenes.mjs"];
const THEME_READER = ["theme-studio/runtime-bridge.mjs","theme-studio/core.mjs",
  "theme-studio/boards.mjs","theme-studio/persistence.mjs","design-system/theme-index.json",
  "theme-studio/bootstrap.mjs"];
const THEME_FILES = ["theme-studio/studio.mjs","theme-studio/studio.css","theme-studio/art-editor.mjs",
  "theme-studio/art-panels.mjs","theme-studio/art-strings.mjs","theme-studio/art.css","os/shared/markup.mjs",
  "theme-studio/token-preview.mjs","theme-studio/glass-runtime.mjs","theme-studio/history.mjs",
  "theme-studio/package.mjs","theme-studio/materials/scene-provider.mjs","theme-studio/materials/quality.mjs",
  "theme-studio/materials/scheduler.mjs","theme-studio/materials/shaders.mjs",
  "theme-studio/materials/svg-adapter.mjs","theme-studio/materials/webgl-renderer.mjs"];
// Keep an active device runner separate from the optional editor. Only
// static files are eligible. Run histories, reviews and API requests never
// enter Cache Storage. The versioned MCP import is the one in Flow.html.
const FLOW_COMMON = [
  "os/flow/legacy-sse.mjs", "os/flow/registry.mjs", "os/flow/calendar-file.mjs", "os/flow/graph.mjs",
  "os/flow/schema.mjs", "os/flow/structured.mjs", "os/flow/transforms.mjs"
];
const FLOW_RUNNER = [
  "os/flow/browser.mjs", "os/flow/calendar-access.mjs", ...FLOW_COMMON, "os/flow/runtime.mjs", "os/flow/applications.mjs",
  "os/flow/changes.mjs", "os/flow/costs.mjs", "os/flow/cron.mjs", "os/flow/events.mjs",
  "os/flow/memory.mjs", "os/flow/personal.mjs", "os/flow/planner.mjs", "os/flow/resources.mjs",
  "os/flow/schedule.mjs", "os/flow/skills.mjs", "os/flow/store.mjs", "os/flow/ui.mjs", "os/flow/table-brief.mjs"
];
const FLOW_BUNDLE = [
  "os/Flow.html", ...FLOW_RUNNER, "vendor/fflate/fflate.umd.js", "os/flow/bootstrap.mjs",
  "os/flow/studio.css", "os/flow/studio.mjs", "os/flow/calendar-panel.mjs", "os/flow/tasks.mjs", "os/flow/team-panel.mjs",
  "os/flow/team.mjs", "os/flow/brief-panel.mjs", "os/flow/agent.mjs", "os/flow/agent-panel.mjs",
  "os/flow/canvas.mjs", "os/flow/cloud.mjs", "os/flow/cloud-panel.mjs", "os/flow/cloud-handoff.mjs", "os/flow/cloud-metrics.mjs", "os/flow/cloud-compare.mjs", "os/flow/cost-panel.mjs",
  "os/flow/diagnostics.mjs", "os/flow/fields.mjs", "os/flow/library.mjs", "os/flow/link.mjs",
  "os/flow/remote.mjs", "os/flow/validate-worker.mjs"
];
// The public course files are independent. Warm neither the school nor
// unread languages during chat startup. Only carry a complete known course.
const ACADEMY_BUNDLE = [
  "os/Academy.html","os/academy-index.js","os/academy-data.js","os/academy.js","os/academy.css",
  "os/academy/questions.js","os/academy/exam.css","os/academy/exam.mjs",
  "os/academy/attempts.mjs","os/academy/core.mjs"
];
const ACADEMY_COPIES = [
  ["os/academy/ja.json",248220,"ebecd1b5a7734e15abd7ca4c1e162006801dca7c58d52292f8d36676d43da64a"],
  ["os/academy/ko.json",377088,"8aa7d08462f88a5fb2dee526929e3783dd4ea59145d82d63cd76513266228b9c"],
  ["os/academy/en.json",91655,"6aa968b7ff1976c013e08bd90c06ca7ad06731118740222117cb27be5ecca7c2"],
  ["os/academy/zh.json",128489,"5d76084e7d28b48f73963a7fa658fc5cf6ce14518e5484632cf183711d689687"],
  ["os/academy/fr.json",185633,"30a4dda80a9b6cd7d3c6e9b705f7bc964af277a9ba67caca5edc0c307e0b79ff"],
  ["os/academy/de.json",108258,"07cd17d3b9f13ad9971a09834168f96b876264db3220ed6507c2dabf79baff40"],
  ["os/academy/es.json",189018,"71bf86a3d476abc2b440157541a317a58b8833643146b303005c787c38592a78"],
  ["os/academy/it.json",138378,"e0b7fa1133c2df702cd61ab3413d9d6332889835502e5766116224728b9a20a9"],
  ["os/academy/pt.json",99973,"677bf214e96f167b8e0a80714ce469efe53be85f142ebeff651a71b55d2e414b"],
  ["os/academy/ru.json",173262,"8cd0765f5c4ac6c21f749477c97639a6deb262c5ffc0d4e6d47a5e10809683b5"],
  ["os/academy/th.json",24400,"40e1a2607f4397b97e8a9869a979cf31cc250e50efae02f4017ef8065b195104"],
  ["os/academy/vi.json",151199,"d946dfa1ee09ae8fb49229a7bb61192ae506601b906c62ed713e9c38c4584a4d"],
  ["os/academy/id.json",105807,"e966ab86b6edd072936f3b0ef4b11ed684cc0e4752125eeb73b85025fe664371"]
]; // academy copies
const ACADEMY_PINS = new Map(ACADEMY_COPIES.map(row=>[new URL(row[0],SCOPE).href,row]));
const ACADEMY_LESSONS = new Set(ACADEMY_COPIES.map(row=>row[0]));
// Preserve the whole group client after the first visit. Shared chat
// components already in REOPEN don't need to be requested a second time.
// The notebook is usable offline with text and navigation alone. Do not
// require the optional 3D runtime for reviewing or deleting a correction.
const MEMORY_BUNDLE = ["os/Memory.html","os/memory.css","os/memory-tidy.css","os/skin/Memory.css","os/memory.js","os/memory-shore.js","os/image-memory.js","os/memory-eyes.js","os/memory-vec.js","os/memory-tidy.js","os/memory-3d.js","os/memory-3d-lite.js"];
const GROUP_BUNDLE = ["os/Group.html","os/group.css","os/group.js","os/group-info.js","os/group-call-card.js","os/group-look.css","os/group-look.js","os/finder/group.mjs","os/skin/Group.css"];
// 群通話：第一次從群聊右上角打開才下載，不放進啟動清單
const GROUPCALL_BUNDLE = ["os/GroupCall.html","os/group-call.css","os/group-call.js","os/group-call.mjs"];
// Only the public friend client travels with a downloaded entry point.
// The server still authenticates the room, consent and every text post.
const LINK_BUNDLE = ["os/Link.html","os/link.css","os/link.js","os/link-call.js","os/link-media.js","os/link-together.js","os/link-questions.mjs","os/link-practice-panel.mjs","os/link-practice.mjs","os/link-plans-panel.mjs","os/link-plans.mjs","os/link-agenda-panel.mjs","os/link-agenda.mjs","os/link-correction.mjs","os/link-correction-panel.mjs","os/link-book.mjs","os/link-book-panel.mjs","os/link-profile-review.mjs","os/finder/link.mjs","os/finder/link-panel.mjs","vendor/qrcode-generator/qrcode.js"];
// social-files:start：tools/check/social-files.mjs --write 產生，不要手改
// 真人好友、聊天室小程式、自我介紹卡、坑單與朋友圈。頁面一打開就要的放 SOCIAL_PAGES；點到才載入的畫面在 SOCIAL_VIEWS，
// 每組第一個檔案是入口，用過哪個，換版時就留哪個。
const SOCIAL_PAGES = [
  ["os/Link.html","os/link.css","os/group-look.css","os/group-look.js","os/social/kit.css","vendor/qrcode-generator/qrcode.js","os/link-call.js","os/link-media.js","os/link-together.js","os/link.js","os/social/last.mjs","os/link/ext.mjs","os/link-questions.mjs","os/link-profile-review.mjs","os/link-plans-panel.mjs","os/link-correction-panel.mjs","os/link-practice-panel.mjs","os/finder/link-panel.mjs","os/link-book-panel.mjs","os/social/net.mjs","os/social/media.mjs","os/link/over.mjs","os/link/tools.mjs","os/link/mini.mjs","os/link/play.mjs","os/link/stage.mjs","os/link/flow.mjs","os/link/dates.mjs","os/link/person.mjs","os/link/bond.mjs","os/link/profile.mjs","os/link/list.mjs","os/link/arcade.mjs","os/link/moment.mjs","os/link/chat.mjs","os/link/rich.mjs","os/link/group.mjs","os/link/skin.mjs","os/link/gifts.mjs","os/link/ai.mjs","os/link-plans.mjs","os/link-agenda-panel.mjs","os/link-practice.mjs","os/finder/link.mjs","os/link-book.mjs","os/social/kit.mjs","os/social/dom.mjs","os/shared/uuid.mjs","os/mini/apps.mjs","os/link/shoot.mjs","os/mini/mini.css","os/link/play.css","os/link/stage.css","os/link/flow.css","os/shared/when.mjs","os/mini/calendar-core.mjs","os/mini/calendar.css","os/social/share.mjs","os/link/person.css","os/social/go.mjs","os/social/bond.mjs","os/social/rings.mjs","os/profile/fields.mjs","os/link/profile.css","os/den/covers.mjs","os/den/kinds.mjs","os/link/list.css","os/den/arcade-kit.mjs","os/den/arcade-core.mjs","os/link/arcade.css","os/link/moment.css","os/link/chat-menu.mjs","os/link/chat-mine.mjs","os/link/chat-forward.mjs","os/link/chat-later.mjs","os/link/chat-thread.mjs","os/link/chat-outbox.mjs","os/link/chat-read.mjs","os/link/chat.css","os/social/markdown.mjs","os/link/format.mjs","os/link/rich-body.mjs","os/link/rich-bar.mjs","os/link/rich-tr.mjs","os/link/rich-say.mjs","os/link/rich-shot.mjs","os/link/rich.css","os/link/cards.css","os/social/group-kit.mjs","os/social/group-chan.mjs","os/social/group.mjs","os/profile/wear.mjs","os/profile/backdrops.mjs","os/profile/bubble.mjs","os/profile/enter.mjs","os/profile/sticker-box.mjs","os/link/skin.css","os/link/gift-art.mjs","os/link/gifts.css","os/social/actions.mjs","os/link/ai-digest.mjs","os/link/ai-talk.mjs","os/link/ai.css","os/shared/private-model.mjs","os/social/icons.mjs","os/social/time.mjs","os/social/friend.css","os/den/store.mjs","os/den/arcade.css","os/den/works.mjs","os/den/data/ask-hundred.json","os/den/data/ask-swap.json","os/den/data/bingo.json","os/den/data/dna-labels.json","os/den/data/oshi-quiz.json","os/den/data/quiz-riddles.json","os/den/data/quiz-roles.json","os/den/data/quiz-scenes.json","os/den/data/quiz-shadows.json","os/den/data/quiz-world.json","os/den/data/quiz-years.json","os/den/data/roles.json","os/den/data/works.json","os/social/tex.mjs","os/social/markdown.css","os/social/translate.mjs","os/link/say.mjs","os/social/shot.mjs","os/social/group.css","os/profile/bubble.css","os/social/actions.css","os/den/merge.mjs","os/den/data/han.mjs","os/social/snap.mjs","os/social/shot.css"],
  ["os/Social.html","os/social/kit.css","os/social/social.css","os/social/app.mjs","os/social/kit.mjs","os/social/net.mjs","os/social/go.mjs","os/social/icons.mjs","os/social/dom.mjs","os/social/time.mjs","os/shared/uuid.mjs"],
  ["os/Profile.html","os/social/kit.css","os/profile/profile.css","os/profile/app.mjs","os/social/kit.mjs","os/social/net.mjs","os/social/go.mjs","os/social/icons.mjs","os/social/dom.mjs","os/social/time.mjs","os/shared/uuid.mjs"],
  ["os/Mini.html","os/social/kit.css","os/mini/mini.css","os/mini/page.mjs","os/social/kit.mjs","os/social/net.mjs","os/mini/host.mjs","os/social/icons.mjs","os/social/dom.mjs","os/social/time.mjs","os/shared/uuid.mjs","os/social/media.mjs","os/mini/apps.mjs","os/mini/store.mjs"]
];
const SOCIAL_VIEWS = [
  ["os/den/addworks.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/works.mjs","os/den/covers.mjs","os/den/den.css","os/den/merge.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/arcade-kit.mjs","os/social/go.mjs","os/den/arcade-core.mjs","os/den/arcade.css","os/den/works.mjs","os/den/kinds.mjs","os/den/data/ask-hundred.json","os/den/data/ask-swap.json","os/den/data/bingo.json","os/den/data/dna-labels.json","os/den/data/oshi-quiz.json","os/den/data/quiz-riddles.json","os/den/data/quiz-roles.json","os/den/data/quiz-scenes.json","os/den/data/quiz-shadows.json","os/den/data/quiz-world.json","os/den/data/quiz-years.json","os/den/data/roles.json","os/den/data/works.json","os/den/data/han.mjs"],
  ["os/den/arcade.mjs","os/den/arcade-core.mjs","os/den/store.mjs","os/den/works.mjs","os/den/arcade-kit.mjs","os/den/arcade-play.mjs","os/den/arcade-more.mjs","os/den/arcade.css","os/den/kinds.mjs","os/den/data/ask-hundred.json","os/den/data/ask-swap.json","os/den/data/bingo.json","os/den/data/dna-labels.json","os/den/data/oshi-quiz.json","os/den/data/quiz-riddles.json","os/den/data/quiz-roles.json","os/den/data/quiz-scenes.json","os/den/data/quiz-shadows.json","os/den/data/quiz-world.json","os/den/data/quiz-years.json","os/den/data/roles.json","os/den/data/works.json","os/den/merge.mjs","os/den/data/han.mjs","os/social/go.mjs","os/den/made.mjs","os/social/media.mjs","os/social/share.mjs","os/den/made.css"],
  ["os/den/archive.mjs","os/social/go.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/covers.mjs","os/den/library.mjs","os/den/archive.css","os/den/merge.mjs","os/den/works.mjs","os/den/bits.mjs","os/den/den.css","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/covers.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/merge.mjs","os/den/works.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/cutout.mjs"],
  ["os/den/goods-cost.mjs","os/social/media.mjs","os/den/made.mjs","os/den/money.mjs","os/den/formats.mjs","os/den/oshi.css","os/den/goods.css","os/social/share.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/made.css","os/den/works.mjs","os/den/merge.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/goods.mjs","os/den/made.mjs","os/den/money.mjs","os/social/media.mjs","os/den/oshi.css","os/den/goods.css","os/social/share.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/made.css","os/den/merge.mjs","os/den/works.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/io.mjs","os/social/media.mjs","os/social/go.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/works.mjs","os/den/formats.mjs","os/den/den.css","os/den/merge.mjs","os/den/data/han.mjs","os/den/data/works.json","os/den/money.mjs"],
  ["os/den/kinds.mjs"],
  ["os/den/library.mjs","os/social/go.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/covers.mjs","os/den/bits.mjs","os/den/den.css","os/den/merge.mjs","os/den/works.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/list.mjs","os/social/go.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/covers.mjs","os/den/bits.mjs","os/den/works.mjs","os/den/den.css","os/den/merge.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/listset.mjs","os/social/share.mjs","os/social/media.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/covers.mjs","os/den/list.mjs","os/den/den.css","os/den/merge.mjs","os/den/works.mjs","os/social/go.mjs","os/den/bits.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/made.mjs","os/social/media.mjs","os/social/share.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/made.css","os/den/merge.mjs","os/den/works.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/match.mjs","os/social/go.mjs","os/den/store.mjs","os/den/covers.mjs","os/den/match-kit.mjs","os/den/den.css","os/den/match.css","os/den/merge.mjs","os/den/works.mjs","os/den/kinds.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/mates.mjs","os/social/go.mjs","os/social/media.mjs","os/den/room.mjs","os/den/anima-db.mjs","os/den/nest.css","os/den/store.mjs","os/den/merge.mjs","os/den/works.mjs","os/den/kinds.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/moved.mjs","os/social/media.mjs","os/den/store.mjs","os/den/made.mjs","os/den/anima-db.mjs","os/den/room.mjs","os/den/ocs.mjs","os/den/merge.mjs","os/den/works.mjs","os/den/kinds.mjs","os/social/share.mjs","os/den/made.css","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/nest-app.css"],
  ["os/den/nest-app.mjs","os/social/go.mjs","os/den/store.mjs","os/den/anima-db.mjs","os/den/room.mjs","os/den/ocs.mjs","os/den/nest.mjs","os/den/merge.mjs","os/den/works.mjs","os/den/kinds.mjs","os/den/covers.mjs","os/den/made.mjs","os/den/oshi-days.mjs","os/den/goods.mjs","os/den/vault-ticket.mjs","os/den/den.css","os/den/made.css","os/den/goods.css","os/den/vault.css","os/den/nest.css","os/den/data/han.mjs","os/den/data/works.json","os/social/media.mjs","os/social/share.mjs","os/den/data/roles.json","os/den/money.mjs","os/den/oshi.css","os/den/vault-maker.mjs"],
  ["os/den/nest-backup.mjs","os/social/media.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/anima-db.mjs","os/den/room.mjs","os/den/moved.mjs","os/den/nest.css","os/den/merge.mjs","os/den/works.mjs","os/den/made.mjs","os/den/ocs.mjs","os/den/data/han.mjs","os/den/data/works.json","os/social/share.mjs","os/den/made.css"],
  ["os/den/nest.mjs","os/social/go.mjs","os/den/store.mjs","os/den/covers.mjs","os/den/made.mjs","os/den/oshi-days.mjs","os/den/goods.mjs","os/den/vault-ticket.mjs","os/den/ocs.mjs","os/den/room.mjs","os/den/anima-db.mjs","os/den/den.css","os/den/made.css","os/den/goods.css","os/den/vault.css","os/den/nest.css","os/den/merge.mjs","os/den/works.mjs","os/den/kinds.mjs","os/social/media.mjs","os/social/share.mjs","os/den/data/roles.json","os/den/money.mjs","os/den/oshi.css","os/den/vault-maker.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/nestset.mjs","os/social/group-kit.mjs","os/den/store.mjs","os/den/made.mjs","os/den/room.mjs","os/den/nest.css","os/social/go.mjs","os/social/group.css","os/den/merge.mjs","os/den/works.mjs","os/den/kinds.mjs","os/social/media.mjs","os/social/share.mjs","os/den/made.css","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/oc-edit.mjs","os/den/store.mjs","os/den/made.mjs","os/den/ocs.mjs","os/den/oc.mjs","os/den/oc.css","os/den/merge.mjs","os/den/works.mjs","os/den/kinds.mjs","os/social/media.mjs","os/social/share.mjs","os/den/made.css","os/social/go.mjs","os/den/room.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/oc.mjs","os/social/go.mjs","os/den/store.mjs","os/den/made.mjs","os/den/ocs.mjs","os/den/room.mjs","os/den/oc.css","os/den/merge.mjs","os/den/works.mjs","os/den/kinds.mjs","os/social/media.mjs","os/social/share.mjs","os/den/made.css","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/ocs.mjs","os/den/store.mjs","os/den/merge.mjs","os/den/works.mjs","os/den/kinds.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/oshi-altar.mjs","os/den/made.mjs","os/den/board.mjs","os/den/oshi-days.mjs","os/den/oshi-altar.css","os/social/media.mjs","os/social/share.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/made.css","os/den/data/roles.json","os/den/merge.mjs","os/den/works.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/oshi-edit.mjs","os/den/made.mjs","os/den/oshi.mjs","os/den/oshi-days.mjs","os/social/media.mjs","os/social/share.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/made.css","os/social/go.mjs","os/den/money.mjs","os/den/oshi.css","os/den/data/roles.json","os/den/merge.mjs","os/den/works.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/oshi-more.mjs","os/den/made.mjs","os/den/oshi-days.mjs","os/den/oshi.mjs","os/social/media.mjs","os/social/share.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/made.css","os/den/data/roles.json","os/social/go.mjs","os/den/money.mjs","os/den/oshi.css","os/den/merge.mjs","os/den/works.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/oshi.mjs","os/social/go.mjs","os/den/made.mjs","os/den/oshi-days.mjs","os/den/money.mjs","os/den/oshi.css","os/social/media.mjs","os/social/share.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/made.css","os/den/data/roles.json","os/den/merge.mjs","os/den/works.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/recognise.mjs","os/social/media.mjs","os/social/go.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/works.mjs","os/den/parse.mjs","os/den/formats.mjs","os/den/candidates.mjs","os/den/helpers.mjs","os/den/covers.mjs","os/den/bits.mjs","os/den/den.css","os/den/recognise.css","os/den/merge.mjs","os/den/data/han.mjs","os/den/data/works.json","os/den/money.mjs"],
  ["os/den/room.mjs","os/den/store.mjs","os/den/merge.mjs","os/den/works.mjs","os/den/kinds.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/same.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/covers.mjs","os/den/works.mjs","os/den/den.css","os/den/merge.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/stats.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/den.css","os/den/merge.mjs","os/den/works.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/store.mjs","os/den/merge.mjs","os/den/works.mjs","os/den/kinds.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/vault-album.mjs","os/den/made.mjs","os/den/vault-maker.mjs","os/den/vault-seal.mjs","os/den/vault-more.css","os/social/media.mjs","os/social/share.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/made.css","os/den/vault.css","os/den/oshi-days.mjs","os/den/merge.mjs","os/den/works.mjs","os/den/data/roles.json","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/vault-bag.mjs","os/den/made.mjs","os/den/board.mjs","os/den/vault-bag.css","os/social/media.mjs","os/social/share.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/made.css","os/den/merge.mjs","os/den/works.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/vault-card.mjs","os/den/made.mjs","os/den/vault-maker.mjs","os/den/vault-more.css","os/social/media.mjs","os/social/share.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/made.css","os/den/vault.css","os/den/merge.mjs","os/den/works.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/vault-doll.mjs","os/social/media.mjs","os/den/made.mjs","os/den/board.mjs","os/den/cutout.mjs","os/den/vault-maker.mjs","os/den/goods.css","os/den/vault-more.css","os/social/share.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/made.css","os/den/vault.css","os/den/merge.mjs","os/den/works.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/vault-poster.mjs","os/den/made.mjs","os/den/vault-maker.mjs","os/social/media.mjs","os/social/share.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/made.css","os/den/vault.css","os/den/merge.mjs","os/den/works.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/vault-seal.mjs","os/den/made.mjs","os/den/oshi-days.mjs","os/den/vault-more.css","os/social/media.mjs","os/social/share.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/made.css","os/den/data/roles.json","os/den/merge.mjs","os/den/works.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/vault-shelf.mjs","os/den/made.mjs","os/den/covers.mjs","os/den/kinds.mjs","os/den/bits.mjs","os/den/den.css","os/den/vault-more.css","os/social/media.mjs","os/social/share.mjs","os/den/store.mjs","os/den/made.css","os/den/merge.mjs","os/den/works.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/vault-stamp.mjs","os/den/made.mjs","os/den/vault-maker.mjs","os/den/vault-seal.mjs","os/social/media.mjs","os/social/share.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/made.css","os/den/vault.css","os/den/oshi-days.mjs","os/den/vault-more.css","os/den/merge.mjs","os/den/works.mjs","os/den/data/roles.json","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/vault-ticket.mjs","os/den/made.mjs","os/den/vault-maker.mjs","os/social/media.mjs","os/social/share.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/made.css","os/den/vault.css","os/den/merge.mjs","os/den/works.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/vault.mjs","os/den/made.mjs","os/den/vault.css","os/den/vault-more.css","os/social/media.mjs","os/social/share.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/made.css","os/den/merge.mjs","os/den/works.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/work.mjs","os/den/store.mjs","os/den/kinds.mjs","os/den/covers.mjs","os/den/bits.mjs","os/den/works.mjs","os/social/media.mjs","os/den/den.css","os/den/merge.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/den/works.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/link/gifts.mjs","os/social/share.mjs","os/social/go.mjs","os/link/gift-art.mjs","os/link/gifts.css","os/social/media.mjs"],
  ["os/link/skin-bg.mjs","os/profile/backdrops-pick.mjs","os/profile/backdrops.mjs","os/profile/bubble.mjs","os/profile/outfit.mjs","os/profile/wear.mjs","os/social/media.mjs","os/profile/outfit.css","os/profile/bubble.css","os/profile/outfit-me.mjs","os/profile/enter.mjs","os/profile/festival.mjs","os/profile/pixel.mjs","os/profile/pixel-edit.mjs","os/profile/packs.mjs","os/profile/outfit-sets.mjs","os/mini/pix.mjs","os/profile/edit-pixel.css","os/social/share.mjs","os/profile/sticker-box.mjs","os/profile/packs.css","os/social/go.mjs"],
  ["os/mini/album-photos.mjs","os/social/media.mjs","os/mini/store.mjs","os/mini/album.css"],
  ["os/mini/album.mjs","os/mini/store.mjs","os/mini/album-photos.mjs","os/mini/album-add.mjs","os/mini/album-view.mjs","os/mini/album.css","os/social/media.mjs"],
  ["os/mini/apps.mjs"],
  ["os/mini/arcade.mjs","os/social/go.mjs","os/mini/parts.mjs","os/den/arcade-core.mjs","os/den/arcade-kit.mjs","os/den/arcade-play.mjs","os/den/arcade.mjs","os/mini/arcade.css","os/den/arcade.css","os/den/works.mjs","os/den/kinds.mjs","os/den/data/ask-hundred.json","os/den/data/ask-swap.json","os/den/data/bingo.json","os/den/data/dna-labels.json","os/den/data/oshi-quiz.json","os/den/data/quiz-riddles.json","os/den/data/quiz-roles.json","os/den/data/quiz-scenes.json","os/den/data/quiz-shadows.json","os/den/data/quiz-world.json","os/den/data/quiz-years.json","os/den/data/roles.json","os/den/data/works.json","os/den/store.mjs","os/den/arcade-more.mjs","os/den/data/han.mjs","os/den/merge.mjs","os/den/made.mjs","os/social/media.mjs","os/social/share.mjs","os/den/made.css"],
  ["os/mini/board-paste.mjs","os/mini/store.mjs","os/social/media.mjs","os/mini/board-pins.mjs","os/mini/board-model.mjs"],
  ["os/mini/board.mjs","os/social/media.mjs","os/social/snap.mjs","os/mini/parts.mjs","os/mini/here.mjs","os/mini/board-wall.mjs","os/mini/board-pins.mjs","os/mini/board-model.mjs","os/mini/board.css"],
  ["os/mini/books-book.mjs","os/mini/parts.mjs","os/mini/album-photos.mjs","os/mini/store.mjs","os/mini/pace-ui.mjs","os/mini/books-core.mjs","os/mini/books.mjs","os/social/media.mjs","os/mini/album.css","os/mini/pick-cover.mjs","os/mini/pace.mjs","os/mini/pace.css","os/mini/books.css"],
  ["os/mini/books.mjs","os/mini/parts.mjs","os/mini/album-photos.mjs","os/mini/pick-cover.mjs","os/mini/store.mjs","os/mini/pace.mjs","os/mini/pace-ui.mjs","os/mini/books-core.mjs","os/mini/books.css","os/social/media.mjs","os/mini/album.css","os/mini/pace.css"],
  ["os/mini/calendar-card.mjs","os/mini/parts.mjs","os/mini/calendar-parts.mjs","os/mini/calendar-core.mjs","os/mini/calendar.css"],
  ["os/mini/calendar-edit.mjs","os/mini/parts.mjs","os/mini/calendar-parts.mjs","os/mini/calendar-core.mjs","os/mini/calendar.css"],
  ["os/mini/calendar.mjs","os/shared/when.mjs","os/mini/parts.mjs","os/mini/calendar-core.mjs","os/mini/calendar-parts.mjs","os/mini/calendar-edit.mjs","os/mini/calendar-event.mjs","os/mini/calendar-card.mjs","os/mini/calendar.css"],
  ["os/mini/capsule.mjs","os/social/media.mjs","os/mini/store.mjs","os/mini/parts.mjs","os/mini/memory-kit.mjs","os/mini/capsule.css","os/mini/memory-kit.css"],
  ["os/mini/cinema.mjs","os/social/media.mjs","os/mini/files-store.mjs","os/mini/stage-media.mjs","os/mini/parts.mjs","os/mini/store.mjs","os/mini/cinema-art.mjs","os/mini/cinema-room.mjs","os/mini/cinema.css","os/mini/stage-clock.mjs","os/mini/cinema-rain.mjs","os/mini/stage-dark.css"],
  ["os/mini/clips.mjs","os/social/media.mjs","os/social/markdown.mjs","os/mini/store.mjs","os/mini/parts.mjs","os/mini/notes-kit.mjs","os/mini/notes.css","os/mini/clips.css","os/social/tex.mjs","os/social/markdown.css","os/mini/notes-model.mjs"],
  ["os/mini/collage.mjs","os/mini/parts.mjs","os/mini/album-photos.mjs","os/mini/collage-layouts.mjs","os/mini/collage-page.mjs","os/mini/collage-edit.mjs","os/mini/collage.css","os/mini/album.css","os/social/media.mjs","os/mini/store.mjs","os/social/snap.mjs","os/social/go.mjs","os/mini/here.mjs"],
  ["os/mini/cowrite-out.mjs","os/social/media.mjs","os/social/snap.mjs","os/social/pack.mjs","os/mini/cowrite-model.mjs","os/mini/cowrite-kit.mjs","os/mini/cowrite-oc.mjs","os/mini/draw-render.mjs","os/mini/store.mjs","os/mini/apps.mjs","os/mini/draw.mjs","os/mini/parts.mjs","os/mini/cowrite-story.mjs","os/mini/draw-desk.mjs","os/mini/draw-model.mjs","os/mini/draw-paint.mjs","os/mini/draw.css","os/mini/here.mjs","os/mini/draw-line.mjs"],
  ["os/mini/cowrite-studio.mjs","os/mini/cowrite-kit.mjs","os/mini/parts.mjs","os/mini/cowrite-story.mjs","os/mini/draw.mjs","os/mini/draw-desk.mjs","os/mini/draw-model.mjs","os/social/media.mjs","os/mini/store.mjs","os/mini/apps.mjs","os/mini/cowrite-model.mjs","os/mini/draw-render.mjs","os/mini/here.mjs","os/mini/draw.css","os/mini/draw-paint.mjs","os/mini/draw-line.mjs"],
  ["os/mini/cowrite.mjs","os/mini/parts.mjs","os/mini/cowrite-kit.mjs","os/mini/draw.mjs","os/mini/cowrite-story.mjs","os/mini/cowrite-oc.mjs","os/mini/cowrite-comic.mjs","os/mini/cowrite-studio.mjs","os/mini/cowrite.css","os/mini/draw.css","os/social/media.mjs","os/mini/store.mjs","os/mini/apps.mjs","os/mini/cowrite-model.mjs","os/mini/draw-render.mjs","os/mini/draw-model.mjs","os/mini/draw-desk.mjs","os/mini/here.mjs","os/mini/draw-paint.mjs","os/mini/draw-line.mjs"],
  ["os/mini/diary.mjs","os/mini/parts.mjs","os/mini/memory-kit.mjs","os/mini/diary-write.mjs","os/mini/diary-out.mjs","os/mini/diary.css","os/social/media.mjs","os/mini/memory-kit.css","os/social/snap.mjs"],
  ["os/mini/draw-model.mjs"],
  ["os/mini/draw.mjs","os/mini/parts.mjs","os/mini/draw-model.mjs","os/mini/draw-desk.mjs","os/mini/draw.css","os/social/media.mjs","os/mini/draw-paint.mjs","os/mini/draw-line.mjs"],
  ["os/mini/faq.mjs","os/mini/parts.mjs","os/mini/store.mjs","os/mini/club-kit.mjs","os/mini/faq.css","os/social/media.mjs","os/den/store.mjs","os/den/works.mjs","os/den/kinds.mjs","os/den/covers.mjs","os/den/den.css","os/mini/club.css","os/den/merge.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/mini/farm.mjs","os/mini/parts.mjs","os/mini/farm-data.mjs","os/mini/farm-draw.mjs","os/mini/farm-scene.mjs","os/mini/pet-draw.mjs","os/mini/pet-state.mjs","os/mini/pet-scene.mjs","os/mini/pet-kit.mjs","os/mini/things.mjs","os/mini/pet.css","os/mini/farm.css","os/mini/pix.mjs","os/mini/pix-shape.mjs","os/mini/store.mjs","os/social/media.mjs"],
  ["os/mini/files.mjs","os/social/media.mjs","os/social/markdown.mjs","os/mini/store.mjs","os/mini/parts.mjs","os/mini/files-store.mjs","os/mini/files.css","os/doc-read.js","os/social/tex.mjs","os/social/markdown.css"],
  ["os/mini/flow.mjs","os/mini/parts.mjs","os/mini/flow-core.mjs","os/mini/flow.css"],
  ["os/mini/forge-ai.mjs","os/ai-maker.js"],
  ["os/mini/forge.mjs","os/social/media.mjs","os/mini/parts.mjs","os/mini/forge-box.mjs","os/mini/forge-tpl.mjs","os/mini/forge.css","os/mini/forge-in.mjs"],
  ["os/mini/host-game.mjs","os/mini/host-kit.mjs","os/mini/host-play.mjs","os/social/actions.mjs","os/mini/host-game.css","os/social/actions.css"],
  ["os/mini/host.mjs","os/social/media.mjs","os/mini/apps.mjs","os/mini/store.mjs"],
  ["os/mini/keep.mjs","os/mini/store.mjs","os/social/media.mjs","os/social/markdown.mjs","os/mini/clips.mjs","os/mini/files-store.mjs","os/social/tex.mjs","os/social/markdown.css","os/mini/parts.mjs","os/mini/notes-kit.mjs","os/mini/notes.css","os/mini/clips.css","os/mini/notes-model.mjs"],
  ["os/mini/library-plan.mjs","os/den/store.mjs","os/mini/parts.mjs","os/mini/store.mjs","os/mini/pace.mjs","os/mini/pace-ui.mjs","os/mini/library-core.mjs","os/mini/club-kit.mjs","os/den/merge.mjs","os/den/works.mjs","os/den/kinds.mjs","os/social/media.mjs","os/mini/pick-cover.mjs","os/mini/pace.css","os/den/covers.mjs","os/den/den.css","os/mini/club.css","os/den/data/han.mjs","os/den/data/works.json","os/mini/album-photos.mjs","os/mini/album.css"],
  ["os/mini/library.mjs","os/den/store.mjs","os/den/covers.mjs","os/mini/parts.mjs","os/mini/library-core.mjs","os/mini/club-kit.mjs","os/mini/library-venn.mjs","os/mini/library-pages.mjs","os/mini/library-share.mjs","os/mini/library-pitch.mjs","os/mini/library-plan.mjs","os/mini/library.css","os/den/merge.mjs","os/den/works.mjs","os/den/kinds.mjs","os/den/den.css","os/mini/club.css","os/den/bits.mjs","os/mini/store.mjs","os/mini/pace.mjs","os/mini/pace-ui.mjs","os/den/data/han.mjs","os/den/data/works.json","os/social/media.mjs","os/mini/pick-cover.mjs","os/mini/pace.css","os/mini/album-photos.mjs","os/mini/album.css"],
  ["os/mini/live.mjs","os/social/media.mjs","os/mini/parts.mjs","os/mini/live-line.mjs","os/mini/live-room.mjs","os/mini/live-art.mjs","os/mini/live.css","os/shared/voice-route.mjs","os/mini/stage-media.mjs","os/mini/stage-dark.css"],
  ["os/mini/memory.mjs","os/social/actions.mjs","os/mini/store.mjs","os/mini/parts.mjs","os/mini/memory-kit.mjs","os/mini/memory-write.mjs","os/mini/memory.css","os/social/actions.css","os/social/media.mjs","os/mini/memory-kit.css"],
  ["os/mini/music-add.mjs","os/social/media.mjs","os/mini/files-store.mjs","os/mini/music-songs.mjs","os/mini/stage-media.mjs","os/mini/music-art.mjs","os/air/music.mjs","os/mini/store.mjs"],
  ["os/mini/music-deck.mjs","os/mini/store.mjs","os/mini/stage-clock.mjs","os/mini/stage-media.mjs","os/mini/music-songs.mjs","os/mini/files-store.mjs","os/social/media.mjs","os/air/music.mjs"],
  ["os/mini/music.mjs","os/mini/parts.mjs","os/mini/store.mjs","os/mini/music-deck.mjs","os/mini/music-art.mjs","os/mini/music-songs.mjs","os/mini/stage-media.mjs","os/mini/music.css","os/social/media.mjs","os/mini/stage-clock.mjs","os/mini/files-store.mjs","os/air/music.mjs"],
  ["os/mini/nest-goods.mjs","os/mini/pix.mjs","os/mini/nest-vox.mjs"],
  ["os/mini/nest.mjs","os/mini/here.mjs","os/mini/parts.mjs","os/mini/album-photos.mjs","os/mini/pet-kit.mjs","os/mini/pet-draw.mjs","os/mini/pet-state.mjs","os/mini/pix.mjs","os/mini/nest-goods.mjs","os/mini/nest-room.mjs","os/mini/nest-looks.mjs","os/mini/nest-scene.mjs","os/mini/pet.css","os/mini/nest.css","os/social/media.mjs","os/mini/store.mjs","os/mini/album.css","os/mini/things.mjs","os/mini/pix-shape.mjs","os/mini/nest-vox.mjs","os/mini/pet-scene.mjs"],
  ["os/mini/notes-media.mjs","os/social/media.mjs","os/social/markdown.mjs","os/mini/files-store.mjs","os/mini/notes-kit.mjs","os/mini/subtitle.mjs","os/social/tex.mjs","os/social/markdown.css","os/mini/notes-model.mjs"],
  ["os/mini/notes-past.mjs","os/social/markdown.mjs","os/mini/notes-model.mjs","os/mini/notes-kit.mjs","os/mini/parts.mjs","os/social/tex.mjs","os/social/markdown.css","os/social/media.mjs"],
  ["os/mini/notes-sync.mjs","os/social/media.mjs","os/mini/notes-kit.mjs","os/mini/parts.mjs","os/mini/notes-files.mjs","os/mini/notes-dav.mjs","os/mini/notes-model.mjs","os/social/markdown.mjs","os/social/tex.mjs","os/social/markdown.css"],
  ["os/mini/notes.mjs","os/social/media.mjs","os/social/markdown.mjs","os/mini/store.mjs","os/mini/parts.mjs","os/mini/here.mjs","os/mini/notes-model.mjs","os/mini/notes-kit.mjs","os/mini/notes-edit.mjs","os/mini/notes.css","os/social/tex.mjs","os/social/markdown.css"],
  ["os/mini/pet-draw.mjs","os/mini/pix.mjs","os/mini/pix-shape.mjs"],
  ["os/mini/pet-state.mjs"],
  ["os/mini/pet.mjs","os/mini/parts.mjs","os/mini/pet-draw.mjs","os/mini/pet-state.mjs","os/mini/farm-data.mjs","os/mini/pet-scene.mjs","os/mini/pet-kit.mjs","os/mini/pet.css","os/mini/pix.mjs","os/mini/pix-shape.mjs","os/mini/things.mjs","os/mini/store.mjs","os/social/media.mjs"],
  ["os/mini/poll-card.mjs","os/mini/poll-parts.mjs","os/mini/poll-core.mjs","os/mini/parts.mjs","os/mini/poll.css"],
  ["os/mini/poll.mjs","os/mini/parts.mjs","os/mini/poll-core.mjs","os/mini/poll-parts.mjs","os/mini/poll-edit.mjs","os/mini/calendar-core.mjs","os/mini/calendar-parts.mjs","os/mini/poll.css","os/mini/store.mjs","os/mini/library-core.mjs","os/mini/calendar.css","os/social/media.mjs"],
  ["os/mini/project.mjs","os/social/media.mjs","os/mini/parts.mjs","os/mini/here.mjs","os/mini/lanes.mjs","os/mini/project-setup.mjs","os/mini/project-card.mjs","os/mini/project-crew.mjs","os/mini/project-model.mjs","os/mini/project.css","os/mini/lanes.css","os/mini/store.mjs"],
  ["os/mini/ranking.mjs","os/mini/parts.mjs","os/mini/club-kit.mjs","os/mini/ranking.css","os/den/store.mjs","os/den/works.mjs","os/den/kinds.mjs","os/den/covers.mjs","os/den/den.css","os/mini/club.css","os/den/merge.mjs","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/mini/store.mjs","os/social/media.mjs"],
  ["os/mini/study-cards.mjs","os/social/media.mjs","os/mini/parts.mjs","os/mini/store.mjs","os/mini/study-model.mjs","os/mini/study.mjs","os/mini/study-room.mjs","os/mini/study.css"],
  ["os/mini/study-plan.mjs","os/mini/pick-cover.mjs","os/mini/parts.mjs","os/mini/store.mjs","os/mini/study-room.mjs","os/mini/study-model.mjs","os/mini/study.mjs","os/mini/album-photos.mjs","os/social/media.mjs","os/mini/study.css","os/mini/album.css"],
  ["os/mini/study-quiz.mjs","os/mini/parts.mjs","os/mini/study-model.mjs","os/mini/study.mjs","os/mini/study-room.mjs","os/mini/store.mjs","os/mini/study.css","os/social/media.mjs"],
  ["os/mini/study.mjs","os/mini/parts.mjs","os/mini/study-room.mjs","os/mini/study-model.mjs","os/mini/store.mjs","os/mini/study.css","os/social/media.mjs"],
  ["os/mini/swap.mjs","os/den/bits.mjs","os/den/store.mjs","os/mini/parts.mjs","os/mini/club-kit.mjs","os/mini/swap.css","os/den/kinds.mjs","os/den/covers.mjs","os/den/merge.mjs","os/den/works.mjs","os/den/den.css","os/mini/club.css","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/mini/table.mjs","os/social/media.mjs","os/mini/parts.mjs","os/mini/here.mjs","os/mini/table-model.mjs","os/mini/table-grid.mjs","os/mini/table-cell.mjs","os/mini/table-setup.mjs","os/mini/lanes.mjs","os/mini/table.css","os/mini/lanes.css"],
  ["os/mini/tacit.mjs","os/mini/parts.mjs","os/mini/tacit-bank.mjs","os/mini/tacit-play.mjs","os/mini/tacit.css","os/social/media.mjs","os/mini/store.mjs"],
  ["os/mini/talk.mjs","os/den/bits.mjs","os/den/store.mjs","os/den/kinds.mjs","os/mini/parts.mjs","os/mini/store.mjs","os/mini/club-kit.mjs","os/mini/talk.css","os/den/covers.mjs","os/den/merge.mjs","os/den/works.mjs","os/social/media.mjs","os/den/den.css","os/mini/club.css","os/den/data/han.mjs","os/den/data/works.json"],
  ["os/mini/todo-card.mjs","os/mini/todo-core.mjs","os/mini/parts.mjs","os/mini/todo.css"],
  ["os/mini/todo-from.mjs","os/mini/parts.mjs","os/mini/todo-core.mjs","os/shared/when.mjs"],
  ["os/mini/todo-mine.mjs","os/mini/todo-core.mjs","os/mini/todo-mine.css"],
  ["os/mini/todo.mjs","os/mini/parts.mjs","os/mini/todo-core.mjs","os/mini/todo.css"],
  ["os/mini/trail.mjs","os/mini/parts.mjs","os/mini/apps.mjs","os/mini/memory-kit.mjs","os/mini/trail.css","os/social/media.mjs","os/mini/memory-kit.css"],
  ["os/mini/travel-share.mjs","os/mini/pick-cover.mjs","os/social/media.mjs","os/social/snap.mjs","os/mini/store.mjs","os/mini/album-photos.mjs","os/mini/travel.mjs","os/mini/travel-ics.mjs","os/mini/album.css","os/mini/travel-scene.mjs","os/mini/parts.mjs","os/mini/travel.css"],
  ["os/mini/travel-trip.mjs","os/mini/store.mjs","os/mini/album-photos.mjs","os/mini/parts.mjs","os/mini/travel-ics.mjs","os/mini/travel.mjs","os/mini/travel-drag.mjs","os/mini/travel-stop.mjs","os/mini/travel-cost.mjs","os/mini/travel-pages.mjs","os/social/media.mjs","os/mini/album.css","os/mini/travel-scene.mjs","os/mini/pick-cover.mjs","os/mini/travel.css","os/mini/travel-split.mjs"],
  ["os/mini/travel.mjs","os/mini/travel-scene.mjs","os/mini/album-photos.mjs","os/mini/pick-cover.mjs","os/mini/parts.mjs","os/mini/travel-ics.mjs","os/mini/travel.css","os/social/media.mjs","os/mini/store.mjs","os/mini/album.css"],
  ["os/mini/watch-film.mjs","os/mini/parts.mjs","os/mini/store.mjs","os/mini/pace-ui.mjs","os/mini/watch-art.mjs","os/mini/watch-core.mjs","os/mini/watch.mjs","os/social/media.mjs","os/mini/pick-cover.mjs","os/mini/pace.mjs","os/mini/pace.css","os/mini/album-photos.mjs","os/mini/watch.css","os/mini/album.css"],
  ["os/mini/watch.mjs","os/mini/parts.mjs","os/mini/pick-cover.mjs","os/mini/store.mjs","os/mini/pace.mjs","os/mini/pace-ui.mjs","os/mini/watch-art.mjs","os/mini/watch-core.mjs","os/mini/watch.css","os/mini/album-photos.mjs","os/social/media.mjs","os/mini/pace.css","os/mini/album.css"],
  ["os/mini/weekly.mjs","os/social/media.mjs","os/social/snap.mjs","os/social/go.mjs","os/mini/parts.mjs","os/mini/album-photos.mjs","os/mini/weekly-paper.mjs","os/mini/album.css","os/mini/store.mjs","os/mini/collage-page.mjs","os/mini/collage.css","os/mini/weekly.css","os/mini/collage-layouts.mjs"],
  ["os/mini/widget.mjs","os/mini/parts.mjs","os/mini/calendar-core.mjs"],
  ["os/mini/wish.mjs","os/mini/store.mjs","os/mini/parts.mjs","os/mini/memory-kit.mjs","os/mini/wish.css","os/social/media.mjs","os/mini/memory-kit.css"],
  ["os/mini/works.mjs","os/social/markdown.mjs","os/mini/memory-kit.mjs","os/mini/parts.mjs","os/mini/works.css","os/social/tex.mjs","os/social/markdown.css","os/social/media.mjs","os/mini/memory-kit.css"],
  ["os/mini/yearbook-out.mjs","os/social/media.mjs","os/social/snap.mjs","os/mini/yearbook-page.mjs","os/mini/collage-page.mjs","os/mini/collage-layouts.mjs","os/mini/collage.css","os/mini/yearbook.css","os/mini/album-photos.mjs","os/mini/store.mjs","os/mini/album.css"],
  ["os/mini/yearbook.mjs","os/social/actions.mjs","os/social/go.mjs","os/mini/parts.mjs","os/mini/store.mjs","os/mini/album-photos.mjs","os/mini/yearbook-page.mjs","os/mini/yearbook-make.mjs","os/mini/yearbook-flip.mjs","os/mini/yearbook-edit.mjs","os/mini/album.css","os/mini/yearbook.css","os/social/actions.css","os/social/media.mjs","os/mini/collage-page.mjs","os/mini/collage-layouts.mjs","os/mini/collage.css","os/social/snap.mjs"],
  ["os/moments/anon.mjs","os/social/share.mjs","os/social/go.mjs","os/social/add.mjs","os/moments/data.mjs","os/moments/body.mjs","os/moments/more.mjs","os/moments/see.mjs","os/moments/compose.css","os/moments/anon.css","os/social/media.mjs","os/social/person.mjs","os/social/add.css","vendor/qrcode-generator/qrcode.js","os/moments/moments.css","os/moments/more.css","os/social/person.css"],
  ["os/moments/badge.mjs"],
  ["os/moments/boot.js","os/moments/feed.mjs"],
  ["os/moments/compose.mjs","os/social/media.mjs","os/social/share.mjs","os/social/markdown.mjs","os/social/go.mjs","os/moments/data.mjs","os/moments/body.mjs","os/moments/media.mjs","os/moments/see.mjs","os/moments/ai.mjs","os/moments/compose.css","os/social/tex.mjs","os/social/markdown.css","os/moments/more.mjs","os/moments/moments.css","os/moments/more.css"],
  ["os/moments/joint.mjs","os/social/media.mjs","os/social/share.mjs","os/social/go.mjs","os/moments/data.mjs","os/moments/body.mjs","os/moments/media.mjs","os/moments/see.mjs","os/moments/compose.css","os/moments/joint.css","os/moments/more.mjs","os/moments/moments.css","os/moments/more.css"],
  ["os/moments/menu.mjs","os/social/share.mjs","os/moments/data.mjs","os/moments/body.mjs","os/social/media.mjs","os/moments/more.mjs","os/moments/moments.css","os/social/go.mjs","os/moments/more.css"],
  ["os/moments/nest.js","os/moments/nest.css"],
  ["os/moments/post.mjs","os/social/media.mjs","os/social/markdown.mjs","os/social/go.mjs","os/moments/data.mjs","os/moments/body.mjs","os/moments/menu.mjs","os/social/tex.mjs","os/social/markdown.css","os/social/share.mjs","os/moments/more.mjs","os/moments/moments.css","os/moments/more.css"],
  ["os/moments/review.mjs","os/social/media.mjs","os/social/share.mjs","os/social/go.mjs","os/moments/data.mjs","os/moments/review-from.mjs","os/moments/review-pages.mjs","os/moments/see.mjs","os/moments/compose.css","os/moments/anon.css","os/moments/review.css","os/moments/body.mjs","os/album-store.js","os/moments/more.mjs","os/moments/moments.css","os/moments/more.css"],
  ["os/moments/see.mjs","os/social/share.mjs","os/moments/data.mjs","os/social/media.mjs"],
  ["os/moments/story.mjs","os/social/media.mjs","os/social/go.mjs","os/moments/data.mjs","os/moments/body.mjs","os/moments/menu.mjs","os/moments/story.css","os/social/share.mjs","os/moments/more.mjs","os/moments/moments.css","os/moments/more.css"],
  ["os/moments/wall.mjs","os/social/go.mjs","os/moments/data.mjs","os/moments/body.mjs","os/social/media.mjs","os/social/share.mjs","os/moments/more.mjs","os/moments/moments.css","os/moments/more.css"],
  ["os/moments/write.mjs","os/social/media.mjs","os/social/markdown.mjs","os/moments/data.mjs","os/moments/media.mjs","os/moments/post.mjs","os/moments/see.mjs","os/moments/ai.mjs","os/moments/compose.css","os/social/tex.mjs","os/social/markdown.css","os/social/share.mjs","os/social/go.mjs","os/moments/body.mjs","os/moments/menu.mjs","os/moments/more.mjs","os/moments/moments.css","os/moments/more.css"],
  ["os/profile/asks.mjs","os/social/share.mjs","os/profile/hundred-list.mjs","os/profile/qa.css","os/social/media.mjs"],
  ["os/profile/backdrops.mjs","os/social/media.mjs"],
  ["os/profile/badges.mjs","os/profile/badges.css"],
  ["os/profile/brief.mjs","os/social/go.mjs","os/profile/render.mjs","os/profile/fields.mjs","os/profile/cards.css","os/social/media.mjs","os/profile/safecss.mjs","os/profile/render.css"],
  ["os/profile/card.mjs","os/social/share.mjs","os/social/media.mjs","os/social/go.mjs","os/social/add.mjs","os/profile/render.mjs","os/profile/fields.mjs","os/profile/swap.mjs","os/profile/cards.css","os/social/person.mjs","os/social/add.css","vendor/qrcode-generator/qrcode.js","os/profile/safecss.mjs","os/profile/render.css","os/social/person.css"],
  ["os/profile/cardedit.mjs","os/social/go.mjs","os/social/share.mjs","os/profile/fields.mjs","os/profile/render.mjs","os/profile/fieldedit.mjs","os/profile/swap.mjs","os/profile/card.mjs","os/profile/looks.mjs","os/profile/cards.css","os/profile/edit.css","os/social/media.mjs","os/profile/safecss.mjs","os/profile/render.css","os/profile/fromden.mjs","os/social/add.mjs","os/profile/extras.mjs","os/profile/studio.css","os/social/person.mjs","os/social/add.css","vendor/qrcode-generator/qrcode.js","os/profile/free.css","os/social/person.css"],
  ["os/profile/cards.mjs","os/social/share.mjs","os/social/go.mjs","os/profile/fields.mjs","os/profile/swap.mjs","os/profile/card.mjs","os/profile/newcard.mjs","os/profile/cards.css","os/social/media.mjs","os/profile/render.mjs","os/social/add.mjs","os/profile/fieldedit.mjs","os/profile/bring.mjs","os/profile/edit.css","os/profile/safecss.mjs","os/profile/render.css","os/social/person.mjs","os/social/add.css","vendor/qrcode-generator/qrcode.js","os/profile/fromden.mjs","os/social/person.css"],
  ["os/profile/extras.mjs","os/social/media.mjs","os/social/add.mjs","os/profile/free.css","os/social/person.mjs","os/social/add.css","vendor/qrcode-generator/qrcode.js","os/social/go.mjs","os/social/person.css"],
  ["os/profile/festival.mjs"],
  ["os/profile/fields.mjs"],
  ["os/profile/free.mjs","os/profile/fields.mjs","os/profile/render.mjs","os/profile/pxkit.mjs","os/profile/radar-art.mjs","os/profile/stickers.mjs","os/profile/free.css","os/social/media.mjs","os/profile/safecss.mjs","os/profile/render.css","os/profile/theme-kit.mjs"],
  ["os/profile/guest.mjs","os/social/media.mjs","os/social/go.mjs","os/profile/homekit.mjs","os/profile/home.css","os/profile/badges.mjs","os/profile/homesky.mjs","os/profile/safecss.mjs","os/den/den.css","os/profile/badges.css"],
  ["os/profile/history.mjs","os/profile/fields.mjs","os/profile/render.mjs","os/profile/swap.mjs","os/profile/cards.css","os/social/media.mjs","os/profile/safecss.mjs","os/profile/render.css","os/social/share.mjs","os/social/go.mjs"],
  ["os/profile/home.mjs","os/social/media.mjs","os/social/go.mjs","os/social/person.mjs","os/profile/safecss.mjs","os/profile/homekit.mjs","os/social/person.css","os/profile/badges.mjs","os/profile/homesky.mjs","os/profile/home.css","os/den/den.css","os/profile/badges.css"],
  ["os/profile/homecover.mjs","os/social/media.mjs"],
  ["os/profile/homeedit.mjs","os/social/media.mjs","os/social/go.mjs","os/social/person.mjs","os/profile/home.mjs","os/profile/safecss.mjs","os/profile/homekit.mjs","os/profile/homeedit.css","os/social/person.css","os/profile/badges.mjs","os/profile/homesky.mjs","os/profile/home.css","os/den/den.css","os/profile/badges.css"],
  ["os/profile/homekit.mjs","os/social/media.mjs","os/social/go.mjs","os/profile/badges.mjs","os/profile/homesky.mjs","os/profile/safecss.mjs","os/profile/home.css","os/den/den.css","os/profile/badges.css"],
  ["os/profile/homesky.mjs"],
  ["os/profile/hundred-list.mjs"],
  ["os/profile/hundred.mjs","os/profile/hundred-list.mjs","os/profile/oncard.mjs","os/profile/qa.css","os/social/go.mjs","os/profile/fields.mjs"],
  ["os/profile/kept.mjs","os/social/media.mjs","os/social/go.mjs","os/profile/fields.mjs","os/profile/render.mjs","os/profile/swap.mjs","os/profile/card.mjs","os/profile/cards.css","os/profile/safecss.mjs","os/profile/render.css","os/social/share.mjs","os/social/add.mjs","os/social/person.mjs","os/social/add.css","vendor/qrcode-generator/qrcode.js","os/social/person.css"],
  ["os/profile/looks.mjs","os/social/media.mjs","os/profile/safecss.mjs","os/profile/extras.mjs","os/profile/render.mjs","os/profile/studio.css","os/social/add.mjs","os/profile/free.css","os/profile/fields.mjs","os/profile/render.css","os/social/person.mjs","os/social/add.css","vendor/qrcode-generator/qrcode.js","os/social/go.mjs","os/social/person.css"],
  ["os/profile/now.mjs","os/profile/fields.mjs","os/profile/fromden.mjs","os/profile/oncard.mjs","os/social/go.mjs"],
  ["os/profile/outfit-gift.mjs","os/profile/wear.mjs"],
  ["os/profile/outfit-sets.mjs","os/social/share.mjs","os/profile/wear.mjs","os/profile/outfit.mjs","os/social/go.mjs","os/social/media.mjs","os/profile/outfit-me.mjs","os/profile/backdrops.mjs","os/profile/backdrops-pick.mjs","os/profile/enter.mjs","os/profile/festival.mjs","os/profile/bubble.mjs","os/profile/pixel.mjs","os/profile/pixel-edit.mjs","os/profile/packs.mjs","os/profile/outfit.css","os/profile/bubble.css","os/mini/pix.mjs","os/profile/edit-pixel.css","os/profile/sticker-box.mjs","os/profile/packs.css"],
  ["os/profile/outfit.mjs","os/profile/outfit-me.mjs","os/profile/wear.mjs","os/profile/backdrops.mjs","os/profile/backdrops-pick.mjs","os/profile/enter.mjs","os/profile/festival.mjs","os/profile/bubble.mjs","os/profile/pixel.mjs","os/profile/pixel-edit.mjs","os/profile/packs.mjs","os/profile/outfit-sets.mjs","os/profile/outfit.css","os/social/media.mjs","os/profile/bubble.css","os/mini/pix.mjs","os/profile/edit-pixel.css","os/social/share.mjs","os/profile/sticker-box.mjs","os/profile/packs.css","os/social/go.mjs"],
  ["os/profile/packs.mjs","os/social/media.mjs","os/social/share.mjs","os/profile/sticker-box.mjs","os/profile/packs.css"],
  ["os/profile/pixel-edit.mjs","os/profile/pixel.mjs","os/profile/edit-pixel.css","os/mini/pix.mjs"],
  ["os/profile/pixel.mjs","os/mini/pix.mjs"],
  ["os/profile/render.mjs","os/social/media.mjs","os/profile/safecss.mjs","os/profile/fields.mjs","os/profile/render.css"],
  ["os/profile/sticker-ai.mjs","os/profile/packs.mjs","os/profile/packs.css","os/social/media.mjs","os/social/share.mjs","os/profile/sticker-box.mjs"],
  ["os/profile/sticker-edit.mjs","os/profile/sticker-box.mjs","os/profile/packs.css","os/social/media.mjs"],
  ["os/profile/studio.mjs","os/social/go.mjs","os/profile/fields.mjs","os/profile/render.mjs","os/profile/free.mjs","os/profile/stickers.mjs","os/profile/fieldedit.mjs","os/profile/swap.mjs","os/profile/safecss.mjs","os/profile/looks.mjs","os/profile/extras.mjs","os/profile/cards.css","os/profile/edit.css","os/profile/studio.css","assets/live2d/dafeiyu/poster.webp","os/social/media.mjs","os/profile/render.css","os/profile/pxkit.mjs","os/profile/radar-art.mjs","os/profile/free.css","os/profile/fromden.mjs","os/social/share.mjs","os/social/add.mjs","os/profile/theme-kit.mjs","os/social/person.mjs","os/social/add.css","vendor/qrcode-generator/qrcode.js","os/social/person.css"],
  ["os/profile/swap.mjs","os/social/share.mjs","os/social/go.mjs","os/profile/render.mjs","os/profile/fields.mjs","os/profile/cards.css","os/social/media.mjs","os/profile/safecss.mjs","os/profile/render.css"],
  ["os/profile/themes/araku.mjs","os/profile/render.mjs","os/profile/themes/araku.css","os/social/media.mjs","os/profile/safecss.mjs","os/profile/fields.mjs","os/profile/render.css"],
  ["os/profile/themes/chizu.mjs","os/profile/render.mjs","os/profile/fields.mjs","os/profile/theme-kit.mjs","os/profile/themes/chizu.css","os/social/media.mjs","os/profile/safecss.mjs","os/profile/render.css"],
  ["os/profile/themes/cyber.mjs","os/profile/render.mjs","os/profile/fields.mjs","os/profile/theme-kit.mjs","os/profile/themes/cyber.css","os/social/media.mjs","os/profile/safecss.mjs","os/profile/render.css"],
  ["os/profile/themes/gothic.mjs","os/profile/render.mjs","os/profile/theme-kit.mjs","os/profile/themes/gothic.css","os/social/media.mjs","os/profile/safecss.mjs","os/profile/fields.mjs","os/profile/render.css"],
  ["os/profile/themes/idcard.mjs","os/profile/render.mjs","os/profile/fields.mjs","os/profile/pxkit.mjs","os/profile/pixel.mjs","os/profile/theme-kit.mjs","os/profile/themes/idcard.css","os/social/media.mjs","os/profile/safecss.mjs","os/profile/render.css","os/mini/pix.mjs"],
  ["os/profile/themes/jirai.mjs","os/profile/render.mjs","os/profile/theme-kit.mjs","os/profile/themes/jirai.css","os/social/media.mjs","os/profile/safecss.mjs","os/profile/fields.mjs","os/profile/render.css"],
  ["os/profile/themes/mist.mjs","os/profile/render.mjs","os/profile/themes/mist.css","os/social/media.mjs","os/profile/safecss.mjs","os/profile/fields.mjs","os/profile/render.css"],
  ["os/profile/themes/pixel.mjs","os/profile/render.mjs","os/profile/pxkit.mjs","os/profile/theme-kit.mjs","os/mini/pix.mjs","os/profile/themes/pixel.css","os/social/media.mjs","os/profile/safecss.mjs","os/profile/fields.mjs","os/profile/render.css"],
  ["os/profile/themes/radar.mjs","os/profile/render.mjs","os/profile/radar-art.mjs","os/profile/theme-kit.mjs","os/profile/themes/radar.css","os/social/media.mjs","os/profile/safecss.mjs","os/profile/fields.mjs","os/profile/render.css"],
  ["os/profile/themes/rpg.mjs","os/profile/render.mjs","os/profile/pxkit.mjs","os/profile/pixel.mjs","os/profile/theme-kit.mjs","os/profile/themes/rpg.css","os/social/media.mjs","os/profile/safecss.mjs","os/profile/fields.mjs","os/profile/render.css","os/mini/pix.mjs"],
  ["os/profile/themes/seishun.mjs","os/profile/render.mjs","os/profile/theme-kit.mjs","os/profile/themes/seishun.css","os/social/media.mjs","os/profile/safecss.mjs","os/profile/fields.mjs","os/profile/render.css"],
  ["os/profile/wear.mjs"],
  ["os/profile/works.mjs","os/social/media.mjs","os/social/go.mjs","os/social/group-kit.mjs","os/profile/homekit.mjs","os/profile/home.css","os/social/group.css","os/profile/badges.mjs","os/profile/homesky.mjs","os/profile/safecss.mjs","os/den/den.css","os/profile/badges.css"],
  ["os/profile/workshop.mjs","os/social/go.mjs","os/social/share.mjs","os/profile/wear.mjs","os/profile/bubble.mjs","os/profile/outfit.mjs","os/profile/outfit-sets.mjs","os/profile/outfit.css","os/social/media.mjs","os/profile/bubble.css","os/profile/outfit-me.mjs","os/profile/backdrops.mjs","os/profile/backdrops-pick.mjs","os/profile/enter.mjs","os/profile/festival.mjs","os/profile/pixel.mjs","os/profile/pixel-edit.mjs","os/profile/packs.mjs","os/mini/pix.mjs","os/profile/edit-pixel.css","os/profile/sticker-box.mjs","os/profile/packs.css"],
  ["os/social/actions.mjs","os/social/actions.css"],
  ["os/social/add.mjs","os/social/person.mjs","os/social/add.css","vendor/qrcode-generator/qrcode.js","os/social/media.mjs","os/social/go.mjs","os/social/person.css"],
  ["os/social/aiaccess.mjs","os/social/actions.mjs","os/social/safety.mjs","os/social/safety.css","os/social/actions.css","os/social/go.mjs","os/social/account.mjs"],
  ["os/social/bookmarks.mjs","os/social/found.mjs","os/social/found.css"],
  ["os/social/closing.mjs","os/social/go.mjs","os/social/account.mjs","os/social/safety.mjs","os/social/safety.css"],
  ["os/social/contacts.mjs","os/social/share.mjs","os/social/person.mjs","os/social/order.mjs","os/social/go.mjs","os/social/media.mjs","os/social/person.css"],
  ["os/social/days.mjs","os/social/share.mjs","os/social/bond.mjs","os/social/media.mjs","os/social/friend.css"],
  ["os/social/export.mjs","os/social/media.mjs","os/social/takeout.mjs","os/social/safety.mjs","os/social/safety.css","os/social/pack.mjs","os/social/group-backup.mjs","os/social/account.mjs","os/social/go.mjs","os/social/group.mjs","os/mini/apps.mjs","os/social/share.mjs","os/social/group-kit.mjs","os/social/group.css"],
  ["os/social/favorites.mjs","os/social/found.mjs","os/social/share.mjs","os/social/found.css","os/social/media.mjs"],
  ["os/social/friend.mjs","os/profile/brief.mjs","os/social/share.mjs","os/social/person.mjs","os/social/go.mjs","os/social/bond.mjs","os/social/mood.mjs","os/social/rings.mjs","os/social/media.mjs","os/profile/render.mjs","os/profile/fields.mjs","os/profile/cards.css","os/social/person.css","os/social/friend.css","os/profile/safecss.mjs","os/profile/render.css"],
  ["os/social/friendexport.mjs","os/social/media.mjs","os/social/person.mjs","os/social/go.mjs","os/social/person.css"],
  ["os/social/go.mjs"],
  ["os/social/group-backup.mjs","os/social/media.mjs","os/social/group.mjs","os/social/pack.mjs","os/mini/apps.mjs","os/social/go.mjs","os/social/share.mjs","os/social/group-kit.mjs","os/social/group.css"],
  ["os/social/group-bot.mjs","os/social/group.mjs","os/social/group-kit.mjs","os/social/go.mjs","os/social/share.mjs","os/social/media.mjs","os/social/group.css"],
  ["os/social/group-chan.mjs","os/social/group.mjs","os/social/group-kit.mjs","os/social/go.mjs","os/social/share.mjs","os/social/media.mjs","os/social/group.css"],
  ["os/social/group-forum.mjs","os/social/markdown.mjs","os/social/media.mjs","os/social/group-kit.mjs","os/social/tex.mjs","os/social/markdown.css","os/social/go.mjs","os/social/group.css"],
  ["os/social/group-join.mjs","os/social/go.mjs","os/social/group.mjs","os/social/group-kit.mjs","os/social/share.mjs","os/social/media.mjs","os/social/group.css"],
  ["os/social/group-kit.mjs","os/social/go.mjs","os/social/group.css"],
  ["os/social/group-news.mjs","os/social/group-kit.mjs","os/social/go.mjs","os/social/group.css"],
  ["os/social/group-roles.mjs","os/social/group.mjs","os/social/group-kit.mjs","os/social/group-chan.mjs","os/social/go.mjs","os/social/share.mjs","os/social/media.mjs","os/social/group.css"],
  ["os/social/group-trio.mjs","os/social/group-kit.mjs","os/social/go.mjs","os/social/group.css"],
  ["os/social/group-voice.mjs","os/social/group-kit.mjs","os/shared/voice.mjs","os/social/go.mjs","os/social/group.css","os/shared/voice-route.mjs"],
  ["os/social/group.mjs","os/social/go.mjs","os/social/share.mjs","os/social/media.mjs","os/social/group-kit.mjs","os/social/group.css"],
  ["os/social/groups.mjs","os/social/share.mjs","os/social/person.mjs","os/social/friend.css","os/social/media.mjs","os/social/go.mjs","os/social/person.css"],
  ["os/social/invite.mjs","os/social/add.mjs","os/social/add.css","os/social/person.mjs","vendor/qrcode-generator/qrcode.js","os/social/media.mjs","os/social/go.mjs","os/social/person.css"],
  ["os/social/last.mjs","os/social/media.mjs"],
  ["os/social/left.mjs"],
  ["os/social/media.mjs"],
  ["os/social/meet.mjs","os/social/person.mjs","os/social/meet.css","os/social/media.mjs","os/social/go.mjs","os/social/person.css"],
  ["os/social/members.mjs","os/social/person.mjs","os/social/go.mjs","os/social/media.mjs","os/social/person.css"],
  ["os/social/mood.mjs","os/social/share.mjs","os/social/person.mjs","os/social/friend.css","os/social/media.mjs","os/social/go.mjs","os/social/person.css"],
  ["os/social/news.mjs","os/social/media.mjs","os/social/rings.mjs"],
  ["os/social/notify.mjs","os/social/go.mjs","os/social/account.mjs","os/social/safety.mjs","os/social/quiet.mjs","os/social/safety.css"],
  ["os/social/order.mjs"],
  ["os/social/pack.mjs"],
  ["os/social/person.mjs","os/social/media.mjs","os/social/go.mjs","os/social/person.css"],
  ["os/social/phones.mjs","os/social/add.mjs","os/social/person.mjs","os/social/go.mjs","os/social/add.css","vendor/qrcode-generator/qrcode.js","os/social/media.mjs","os/social/person.css"],
  ["os/social/privacy.mjs","os/social/mood.mjs","os/social/friendexport.mjs","os/social/go.mjs","os/social/friend.css","os/social/share.mjs","os/social/person.mjs","os/social/media.mjs","os/social/person.css"],
  ["os/social/quiet.mjs"],
  ["os/social/report.mjs","os/social/person.mjs","os/social/friend.css","os/social/media.mjs","os/social/go.mjs","os/social/person.css"],
  ["os/social/requests.mjs","os/social/person.mjs","os/social/go.mjs","os/social/requests.css","os/social/media.mjs","os/social/person.css"],
  ["os/social/ringpage.mjs","os/social/media.mjs","os/social/rings.mjs","os/social/friend.css"],
  ["os/social/rings.mjs","os/social/media.mjs"],
  ["os/social/safety.mjs","os/social/go.mjs","os/social/account.mjs","os/social/safety.css"],
  ["os/social/scan.mjs","os/social/person.mjs","os/social/go.mjs","os/social/scan.css","vendor/jsqr/jsQR.js","os/social/media.mjs","os/social/person.css"],
  ["os/social/search.mjs","os/social/found.mjs","os/social/found.css"],
  ["os/social/share.mjs","os/social/media.mjs"],
  ["os/social/snap.mjs"],
  ["os/social/tags.mjs","os/social/share.mjs","os/social/go.mjs","os/social/friend.css","os/social/media.mjs"]
];
const SOCIAL_FILES = [
  "os/social/kit.css", "os/social/last.mjs", "os/link/ext.mjs", "os/social/net.mjs", "os/social/media.mjs", "os/link/over.mjs", "os/link/tools.mjs", "os/link/mini.mjs",
  "os/link/play.mjs", "os/link/stage.mjs", "os/link/flow.mjs", "os/link/dates.mjs", "os/link/person.mjs", "os/link/bond.mjs", "os/link/profile.mjs", "os/link/list.mjs",
  "os/link/arcade.mjs", "os/link/moment.mjs", "os/link/chat.mjs", "os/link/rich.mjs", "os/link/group.mjs", "os/link/skin.mjs", "os/link/gifts.mjs", "os/link/ai.mjs",
  "os/social/kit.mjs", "os/social/dom.mjs", "os/mini/apps.mjs", "os/link/shoot.mjs", "os/mini/mini.css", "os/link/play.css", "os/link/stage.css", "os/link/flow.css",
  "os/shared/when.mjs", "os/mini/calendar-core.mjs", "os/mini/calendar.css", "os/social/share.mjs", "os/link/person.css", "os/social/go.mjs", "os/social/bond.mjs",
  "os/social/rings.mjs", "os/profile/fields.mjs", "os/link/profile.css", "os/den/covers.mjs", "os/den/kinds.mjs", "os/link/list.css", "os/den/arcade-kit.mjs",
  "os/den/arcade-core.mjs", "os/link/arcade.css", "os/link/moment.css", "os/link/chat-menu.mjs", "os/link/chat-mine.mjs", "os/link/chat-forward.mjs",
  "os/link/chat-later.mjs", "os/link/chat-thread.mjs", "os/link/chat-outbox.mjs", "os/link/chat-read.mjs", "os/link/chat.css", "os/social/markdown.mjs",
  "os/link/format.mjs", "os/link/rich-body.mjs", "os/link/rich-bar.mjs", "os/link/rich-tr.mjs", "os/link/rich-say.mjs", "os/link/rich-shot.mjs", "os/link/rich.css",
  "os/link/cards.css", "os/social/group-kit.mjs", "os/social/group-chan.mjs", "os/social/group.mjs", "os/profile/wear.mjs", "os/profile/backdrops.mjs",
  "os/profile/bubble.mjs", "os/profile/enter.mjs", "os/profile/sticker-box.mjs", "os/link/skin.css", "os/link/gift-art.mjs", "os/link/gifts.css", "os/social/actions.mjs",
  "os/link/ai-digest.mjs", "os/link/ai-talk.mjs", "os/link/ai.css", "os/social/icons.mjs", "os/social/time.mjs", "os/social/friend.css", "os/den/store.mjs",
  "os/den/arcade.css", "os/den/works.mjs", "os/den/data/ask-hundred.json", "os/den/data/ask-swap.json", "os/den/data/bingo.json", "os/den/data/dna-labels.json",
  "os/den/data/oshi-quiz.json", "os/den/data/quiz-riddles.json", "os/den/data/quiz-roles.json", "os/den/data/quiz-scenes.json", "os/den/data/quiz-shadows.json",
  "os/den/data/quiz-world.json", "os/den/data/quiz-years.json", "os/den/data/roles.json", "os/den/data/works.json", "os/social/tex.mjs", "os/social/markdown.css",
  "os/social/translate.mjs", "os/link/say.mjs", "os/social/shot.mjs", "os/social/group.css", "os/profile/bubble.css", "os/social/actions.css", "os/den/merge.mjs",
  "os/den/data/han.mjs", "os/social/snap.mjs", "os/social/shot.css", "os/Social.html", "os/social/social.css", "os/social/app.mjs", "os/Profile.html",
  "os/profile/profile.css", "os/profile/app.mjs", "os/Mini.html", "os/mini/page.mjs", "os/mini/host.mjs", "os/mini/store.mjs", "os/den/addworks.mjs", "os/den/den.css",
  "os/den/arcade.mjs", "os/den/arcade-play.mjs", "os/den/arcade-more.mjs", "os/den/made.mjs", "os/den/made.css", "os/den/archive.mjs", "os/den/library.mjs",
  "os/den/archive.css", "os/den/bits.mjs", "os/den/cutout.mjs", "os/den/goods-cost.mjs", "os/den/money.mjs", "os/den/formats.mjs", "os/den/oshi.css", "os/den/goods.css",
  "os/den/goods.mjs", "os/den/io.mjs", "os/den/list.mjs", "os/den/listset.mjs", "os/den/match.mjs", "os/den/match-kit.mjs", "os/den/match.css", "os/den/mates.mjs",
  "os/den/room.mjs", "os/den/anima-db.mjs", "os/den/nest.css", "os/den/moved.mjs", "os/den/ocs.mjs", "os/den/nest-app.css", "os/den/nest-app.mjs", "os/den/nest.mjs",
  "os/den/oshi-days.mjs", "os/den/vault-ticket.mjs", "os/den/vault.css", "os/den/vault-maker.mjs", "os/den/nest-backup.mjs", "os/den/nestset.mjs", "os/den/oc-edit.mjs",
  "os/den/oc.mjs", "os/den/oc.css", "os/den/oshi-altar.mjs", "os/den/board.mjs", "os/den/oshi-altar.css", "os/den/oshi-edit.mjs", "os/den/oshi.mjs",
  "os/den/oshi-more.mjs", "os/den/recognise.mjs", "os/den/parse.mjs", "os/den/candidates.mjs", "os/den/helpers.mjs", "os/den/recognise.css", "os/den/same.mjs",
  "os/den/stats.mjs", "os/den/vault-album.mjs", "os/den/vault-seal.mjs", "os/den/vault-more.css", "os/den/vault-bag.mjs", "os/den/vault-bag.css", "os/den/vault-card.mjs",
  "os/den/vault-doll.mjs", "os/den/vault-poster.mjs", "os/den/vault-shelf.mjs", "os/den/vault-stamp.mjs", "os/den/vault.mjs", "os/den/work.mjs", "os/link/skin-bg.mjs",
  "os/profile/backdrops-pick.mjs", "os/profile/outfit.mjs", "os/profile/outfit.css", "os/profile/outfit-me.mjs", "os/profile/festival.mjs", "os/profile/pixel.mjs",
  "os/profile/pixel-edit.mjs", "os/profile/packs.mjs", "os/profile/outfit-sets.mjs", "os/mini/pix.mjs", "os/profile/edit-pixel.css", "os/profile/packs.css",
  "os/mini/album-photos.mjs", "os/mini/album.css", "os/mini/album.mjs", "os/mini/album-add.mjs", "os/mini/album-view.mjs", "os/mini/arcade.mjs", "os/mini/parts.mjs",
  "os/mini/arcade.css", "os/mini/board-paste.mjs", "os/mini/board-pins.mjs", "os/mini/board-model.mjs", "os/mini/board.mjs", "os/mini/here.mjs", "os/mini/board-wall.mjs",
  "os/mini/board.css", "os/mini/books-book.mjs", "os/mini/pace-ui.mjs", "os/mini/books-core.mjs", "os/mini/books.mjs", "os/mini/pick-cover.mjs", "os/mini/pace.mjs",
  "os/mini/pace.css", "os/mini/books.css", "os/mini/calendar-card.mjs", "os/mini/calendar-parts.mjs", "os/mini/calendar-edit.mjs", "os/mini/calendar.mjs",
  "os/mini/calendar-event.mjs", "os/mini/capsule.mjs", "os/mini/memory-kit.mjs", "os/mini/capsule.css", "os/mini/memory-kit.css", "os/mini/cinema.mjs",
  "os/mini/files-store.mjs", "os/mini/stage-media.mjs", "os/mini/cinema-art.mjs", "os/mini/cinema-room.mjs", "os/mini/cinema.css", "os/mini/stage-clock.mjs",
  "os/mini/cinema-rain.mjs", "os/mini/stage-dark.css", "os/mini/clips.mjs", "os/mini/notes-kit.mjs", "os/mini/notes.css", "os/mini/clips.css", "os/mini/notes-model.mjs",
  "os/mini/collage.mjs", "os/mini/collage-layouts.mjs", "os/mini/collage-page.mjs", "os/mini/collage-edit.mjs", "os/mini/collage.css", "os/mini/cowrite-out.mjs",
  "os/social/pack.mjs", "os/mini/cowrite-model.mjs", "os/mini/cowrite-kit.mjs", "os/mini/cowrite-oc.mjs", "os/mini/draw-render.mjs", "os/mini/draw.mjs",
  "os/mini/cowrite-story.mjs", "os/mini/draw-desk.mjs", "os/mini/draw-model.mjs", "os/mini/draw-paint.mjs", "os/mini/draw.css", "os/mini/draw-line.mjs",
  "os/mini/cowrite-studio.mjs", "os/mini/cowrite.mjs", "os/mini/cowrite-comic.mjs", "os/mini/cowrite.css", "os/mini/diary.mjs", "os/mini/diary-write.mjs",
  "os/mini/diary-out.mjs", "os/mini/diary.css", "os/mini/faq.mjs", "os/mini/club-kit.mjs", "os/mini/faq.css", "os/mini/club.css", "os/mini/farm.mjs",
  "os/mini/farm-data.mjs", "os/mini/farm-draw.mjs", "os/mini/farm-scene.mjs", "os/mini/pet-draw.mjs", "os/mini/pet-state.mjs", "os/mini/pet-scene.mjs",
  "os/mini/pet-kit.mjs", "os/mini/things.mjs", "os/mini/pet.css", "os/mini/farm.css", "os/mini/pix-shape.mjs", "os/mini/files.mjs", "os/mini/files.css", "os/doc-read.js",
  "os/mini/flow.mjs", "os/mini/flow-core.mjs", "os/mini/flow.css", "os/mini/forge-ai.mjs", "os/mini/forge.mjs", "os/mini/forge-box.mjs", "os/mini/forge-tpl.mjs",
  "os/mini/forge.css", "os/mini/forge-in.mjs", "os/mini/host-game.mjs", "os/mini/host-kit.mjs", "os/mini/host-play.mjs", "os/mini/host-game.css", "os/mini/keep.mjs",
  "os/mini/library-plan.mjs", "os/mini/library-core.mjs", "os/mini/library.mjs", "os/mini/library-venn.mjs", "os/mini/library-pages.mjs", "os/mini/library-share.mjs",
  "os/mini/library-pitch.mjs", "os/mini/library.css", "os/mini/live.mjs", "os/mini/live-line.mjs", "os/mini/live-room.mjs", "os/mini/live-art.mjs", "os/mini/live.css",
  "os/shared/voice-route.mjs", "os/mini/memory.mjs", "os/mini/memory-write.mjs", "os/mini/memory.css", "os/mini/music-add.mjs", "os/mini/music-songs.mjs",
  "os/mini/music-art.mjs", "os/mini/music-deck.mjs", "os/mini/music.mjs", "os/mini/music.css", "os/mini/nest-goods.mjs", "os/mini/nest-vox.mjs", "os/mini/nest.mjs",
  "os/mini/nest-room.mjs", "os/mini/nest-looks.mjs", "os/mini/nest-scene.mjs", "os/mini/nest.css", "os/mini/notes-media.mjs", "os/mini/subtitle.mjs",
  "os/mini/notes-past.mjs", "os/mini/notes-sync.mjs", "os/mini/notes-files.mjs", "os/mini/notes-dav.mjs", "os/mini/notes.mjs", "os/mini/notes-edit.mjs",
  "os/mini/pet.mjs", "os/mini/poll-card.mjs", "os/mini/poll-parts.mjs", "os/mini/poll-core.mjs", "os/mini/poll.css", "os/mini/poll.mjs", "os/mini/poll-edit.mjs",
  "os/mini/project.mjs", "os/mini/lanes.mjs", "os/mini/project-setup.mjs", "os/mini/project-card.mjs", "os/mini/project-crew.mjs", "os/mini/project-model.mjs",
  "os/mini/project.css", "os/mini/lanes.css", "os/mini/ranking.mjs", "os/mini/ranking.css", "os/mini/study-cards.mjs", "os/mini/study-model.mjs", "os/mini/study.mjs",
  "os/mini/study-room.mjs", "os/mini/study.css", "os/mini/study-plan.mjs", "os/mini/study-quiz.mjs", "os/mini/swap.mjs", "os/mini/swap.css", "os/mini/table.mjs",
  "os/mini/table-model.mjs", "os/mini/table-grid.mjs", "os/mini/table-cell.mjs", "os/mini/table-setup.mjs", "os/mini/table.css", "os/mini/tacit.mjs",
  "os/mini/tacit-bank.mjs", "os/mini/tacit-play.mjs", "os/mini/tacit.css", "os/mini/talk.mjs", "os/mini/talk.css", "os/mini/todo-card.mjs", "os/mini/todo-core.mjs",
  "os/mini/todo.css", "os/mini/todo-from.mjs", "os/mini/todo-mine.mjs", "os/mini/todo-mine.css", "os/mini/todo.mjs", "os/mini/trail.mjs", "os/mini/trail.css",
  "os/mini/travel-share.mjs", "os/mini/travel.mjs", "os/mini/travel-ics.mjs", "os/mini/travel-scene.mjs", "os/mini/travel.css", "os/mini/travel-trip.mjs",
  "os/mini/travel-drag.mjs", "os/mini/travel-stop.mjs", "os/mini/travel-cost.mjs", "os/mini/travel-pages.mjs", "os/mini/travel-split.mjs", "os/mini/watch-film.mjs",
  "os/mini/watch-art.mjs", "os/mini/watch-core.mjs", "os/mini/watch.mjs", "os/mini/watch.css", "os/mini/weekly.mjs", "os/mini/weekly-paper.mjs", "os/mini/weekly.css",
  "os/mini/widget.mjs", "os/mini/wish.mjs", "os/mini/wish.css", "os/mini/works.mjs", "os/mini/works.css", "os/mini/yearbook-out.mjs", "os/mini/yearbook-page.mjs",
  "os/mini/yearbook.css", "os/mini/yearbook.mjs", "os/mini/yearbook-make.mjs", "os/mini/yearbook-flip.mjs", "os/mini/yearbook-edit.mjs", "os/moments/anon.mjs",
  "os/social/add.mjs", "os/moments/data.mjs", "os/moments/body.mjs", "os/moments/more.mjs", "os/moments/see.mjs", "os/moments/compose.css", "os/moments/anon.css",
  "os/social/person.mjs", "os/social/add.css", "os/moments/moments.css", "os/moments/more.css", "os/social/person.css", "os/moments/badge.mjs", "os/moments/boot.js",
  "os/moments/feed.mjs", "os/moments/compose.mjs", "os/moments/media.mjs", "os/moments/ai.mjs", "os/moments/joint.mjs", "os/moments/joint.css", "os/moments/menu.mjs",
  "os/moments/nest.js", "os/moments/nest.css", "os/moments/post.mjs", "os/moments/review.mjs", "os/moments/review-from.mjs", "os/moments/review-pages.mjs",
  "os/moments/review.css", "os/moments/story.mjs", "os/moments/story.css", "os/moments/wall.mjs", "os/moments/write.mjs", "os/profile/asks.mjs",
  "os/profile/hundred-list.mjs", "os/profile/qa.css", "os/profile/badges.mjs", "os/profile/badges.css", "os/profile/brief.mjs", "os/profile/render.mjs",
  "os/profile/cards.css", "os/profile/safecss.mjs", "os/profile/render.css", "os/profile/card.mjs", "os/profile/swap.mjs", "os/profile/cardedit.mjs",
  "os/profile/fieldedit.mjs", "os/profile/looks.mjs", "os/profile/edit.css", "os/profile/fromden.mjs", "os/profile/extras.mjs", "os/profile/studio.css",
  "os/profile/free.css", "os/profile/cards.mjs", "os/profile/newcard.mjs", "os/profile/bring.mjs", "os/profile/free.mjs", "os/profile/pxkit.mjs",
  "os/profile/radar-art.mjs", "os/profile/stickers.mjs", "os/profile/theme-kit.mjs", "os/profile/guest.mjs", "os/profile/homekit.mjs", "os/profile/home.css",
  "os/profile/homesky.mjs", "os/profile/history.mjs", "os/profile/home.mjs", "os/profile/homecover.mjs", "os/profile/homeedit.mjs", "os/profile/homeedit.css",
  "os/profile/hundred.mjs", "os/profile/oncard.mjs", "os/profile/kept.mjs", "os/profile/now.mjs", "os/profile/outfit-gift.mjs", "os/profile/sticker-ai.mjs",
  "os/profile/sticker-edit.mjs", "os/profile/studio.mjs", "assets/live2d/dafeiyu/poster.webp", "os/profile/themes/araku.mjs", "os/profile/themes/araku.css",
  "os/profile/themes/chizu.mjs", "os/profile/themes/chizu.css", "os/profile/themes/cyber.mjs", "os/profile/themes/cyber.css", "os/profile/themes/gothic.mjs",
  "os/profile/themes/gothic.css", "os/profile/themes/idcard.mjs", "os/profile/themes/idcard.css", "os/profile/themes/jirai.mjs", "os/profile/themes/jirai.css",
  "os/profile/themes/mist.mjs", "os/profile/themes/mist.css", "os/profile/themes/pixel.mjs", "os/profile/themes/pixel.css", "os/profile/themes/radar.mjs",
  "os/profile/themes/radar.css", "os/profile/themes/rpg.mjs", "os/profile/themes/rpg.css", "os/profile/themes/seishun.mjs", "os/profile/themes/seishun.css",
  "os/profile/works.mjs", "os/profile/workshop.mjs", "os/social/aiaccess.mjs", "os/social/safety.mjs", "os/social/safety.css", "os/social/account.mjs",
  "os/social/bookmarks.mjs", "os/social/found.mjs", "os/social/found.css", "os/social/closing.mjs", "os/social/contacts.mjs", "os/social/order.mjs", "os/social/days.mjs",
  "os/social/export.mjs", "os/social/takeout.mjs", "os/social/group-backup.mjs", "os/social/favorites.mjs", "os/social/friend.mjs", "os/social/mood.mjs",
  "os/social/friendexport.mjs", "os/social/group-bot.mjs", "os/social/group-forum.mjs", "os/social/group-join.mjs", "os/social/group-news.mjs",
  "os/social/group-roles.mjs", "os/social/group-trio.mjs", "os/social/group-voice.mjs", "os/social/groups.mjs", "os/social/invite.mjs", "os/social/left.mjs",
  "os/social/meet.mjs", "os/social/meet.css", "os/social/members.mjs", "os/social/news.mjs", "os/social/notify.mjs", "os/social/quiet.mjs", "os/social/phones.mjs",
  "os/social/privacy.mjs", "os/social/report.mjs", "os/social/requests.mjs", "os/social/requests.css", "os/social/ringpage.mjs", "os/social/scan.mjs",
  "os/social/scan.css", "vendor/jsqr/jsQR.js", "os/social/search.mjs", "os/social/tags.mjs"
];
// social-files:end
const APP_REOPEN = [
  [...new Set([...LINK_BUNDLE, SHARED_REVIEW, "os/group-look.css","os/group-look.js", ...(SOCIAL_PAGES[0]||[])])], ...SOCIAL_PAGES.slice(1),
  [...MEMORY_BUNDLE, "os/state-engine.js","os/context-menu.js","os/favorites.js"],
  [...GROUP_BUNDLE, "os/favorites.js","os/ja-reading.js","os/vn.js","os/chat-files.js","os/chat-files.css","os/chat-docs.js"],
  [...ACADEMY_BUNDLE,...SHARED_UI], ...ACADEMY_COPIES.map(([path])=>[path]),
  [...FLOW_BUNDLE, "os/mcp.js?v=20261216-mobile1"], FLOW_RUNNER,
  THEME_READER,WALLPAPER_FILES,[...new Set([...THEME_FILES,...THEME_READER,...WALLPAPER_FILES])],
  OST_BUNDLE, SHORTCUTS_BUNDLE, [...NOTES_BUNDLE, ...NOTE_REVIEW, SHARED_REVIEW, "os/notes/book.mjs"], [...WORLD_BUNDLE, "os/favorites.js"], [...ALBUM_BUNDLE, "os/favorites.js", "os/image-memory.js"], CONNECT_BUNDLE, IDENTITY_BUNDLE,
  [...WORKSPACE_BUNDLE, "os/mood-store.js", "os/album-store.js", ...FILES_BUNDLE],
  [...FILES_BUNDLE, ...WORKSPACE_BUNDLE, "os/mood-store.js", "os/album-store.js"],
  [...GITHUB_BUNDLE, ...FILES_BUNDLE, "os/mcp-vault.js"],
  [...WIDGET_BUNDLE, "os/shared/markup.mjs"], LOCK_BUNDLE,
  [...PLAY_BUNDLE, ...SHARED_UI, SHARED_LIVE],
  [...KNOWLEDGE_BUNDLE, ...SHARED_UI, SHARED_REVIEW],
  [...CASE_BUNDLE, ...SHARED_UI, SHARED_LIVE, SHARED_ROOM, SHARED_REVIEW],
  [...ISLES_BUNDLE, ...SHARED_UI, SHARED_LIVE],
  [...ISLES_MUSIC, "os/air/music.mjs"],
  [...ISLES_3D, "vendor/three/three.min.js"],
  [...QUILL_BUNDLE, ...SHARED_UI, SHARED_LIVE, SHARED_ROOM, ...STAGE_CUES],
  ...["os/Developer.html","os/MyApp.html","os/AppLab.html"].map(entry=>[entry,...SDK_BUNDLE.filter(p=>p!==entry),"os/shared/markup.mjs"]),
  [...FESTIVAL_BUNDLE, ...SHARED_UI, SHARED_LIVE, "os/air/music.mjs","os/air/program.mjs","os/air/session.mjs",
    "os/stage/cast.mjs","os/stage/media.mjs",...STAGE_CUES],
  [...VOYAGE_BUNDLE, ...SHARED_UI, ...DREAM_BUNDLE, "os/album-store.js", "os/rating.js"],
  [...TRAVEL_BUNDLE, "os/shared/markup.mjs", "os/album-store.js"],
  [...COAST_TEAM, SHARED_LIVE, SHARED_ROOM],
  [...COAST_3D, "vendor/three/three.min.js"],
  [...VOYAGE_3D, "os/w3d-gpu.js", "vendor/three/three.min.js"],
  [...AIR_BUNDLE, "os/air/program-file.mjs", ...SHARED_UI, SHARED_LIVE, SHARED_AUDIO, "os/stage/cast.mjs"],
  [...TRPG_BUNDLE, ...TABLE_BUNDLE, ...FILES_BUNDLE, ...WORKSPACE_BUNDLE, "os/mood-store.js", "os/album-store.js"],
  [...TABLE_BUNDLE, ...TRPG_BUNDLE, ...FILES_BUNDLE, ...WORKSPACE_BUNDLE, "os/mood-store.js", "os/album-store.js"],
  ...[STAGE_BUNDLE,THEATER_BUNDLE,OUTFIT_BUNDLE].map(([entry])=>[entry,...STUDIO_PATH.filter(p=>p!==entry),...STAGE_PATH]),
  VIEWER_BUNDLE,
  // Upgrading a previously opened ANGEL also keeps its receipt entry in
  // Workspace usable immediately offline, without preloading either app on first install.
  [...ANGEL_BUNDLE,"os/myapps.js",VOICE_OUTPUT,"os/air/music.mjs","os/shared/uuid.mjs",...WORKSPACE_BUNDLE,"os/mood-store.js","os/album-store.js"],
  NOCTURNE_BUNDLE, READ_BUNDLE, SCHEDULE_BUNDLE, GIFTS_BUNDLE, LIFE_BUNDLE, MEMFILE_BUNDLE, [...GROUPCALL_BUNDLE,"os/chat-err.js","os/chat-err.css","os/group-turns.mjs"], TA_PHONE_BUNDLE, [...CLOCK_BUNDLE,"os/demo-chars.js"], [...DREAM_BUNDLE,"os/rating.js",...VOYAGE_NOTES]
];
// 聊天擴充由 adapters.js 動態載入。換版若只保留 Main，斷網時會少了封檔、
// 回覆版本等功能。第一個檔案是各組的入口，舊版已存過才保留這組。
// 題庫另算，避免只打開聊天室就下載整份資料。
const CHAT_REOPEN = [
  ["os/chat-tidy.js", "os/chat-tidy.css"],
  ["os/chat-chapters.js", "os/chat-chapters.css"],
  ["os/chat-channels.js", "os/chat-channels.css"],
  ["os/chat-travel.js", "os/travel-steps.js"],
  ["os/chat-more.js", "os/chat-more.css"],
  ["os/chat-files.js", "os/chat-files.css", "os/chat-docs.js"],
  ["os/chat-forms.js", "os/chat-forms.css"],
  ["os/chat-real.js", "os/mood-store.js", "os/state-engine.js"],
  ["os/chat-call.js", "os/chat-call.css"],
  ["os/chat-gift.js", "os/chat-gift.css"],
  ["os/chat-voice.js", "os/chat-voice.css", "os/voice-skin.js", "os/voice-skin.css", VOICE_OUTPUT],
  ["os/chat-whisper.js"],
  ["os/chat-topics.js"],
  ["os/topics-data.js", "os/chat-topics.js", "yw-hans.js"]
];
// 開場主題的手機材質：一次只用一個，用過的那個換版時一起更新，其餘不下載。
const DREAM_SKINS = ["abyss","vapor","christmas","valentine","gothic","amethyst"].map(id => "os/skin/dream-" + id + ".css");
// 靈動島造型：一款一個小檔，用到才下載（不在 yw-warm 裡），這台裝置存過的那幾款換版時保留。
const ISLAND_SKINS = ["warmth","glass","letter","lace","pixel","rain","mono","sprout","doodle","tears","dialup","skywin","candywin","capsule","scrapdot","scrapbow","crystal","bluefly","jadedesk","liquid","riso","ribbon","tide","syrup","syrupmint","onyx","curtain","snow","street","grove","chapel","custard","pocket","soda","green","sky","ink","butter","plane","lime","dusk","night","mint","abyss","vapor","christmas","valentine","gothic","amethyst"].map(id => "os/island-skins/" + id + ".css");
const LAZY_REOPEN = [...CHAT_REOPEN, ...DREAM_SKINS.map(path => [path]), RENDER_2D, RENDER_3D, [WEATHER_CORE], WEATHER_CODE, CITY_TABLE, ...ISLAND_SKINS.map(path => [path]), ...SOCIAL_VIEWS];
// Public files for optional chat layouts. Never enumerate the previous
// cache or request the other layouts just because one was opened.
// Generated by tools/check/offline-carry.mjs.
const CHAT_STYLE_COPIES = [
  ["os/character-themes/base.css",30258,"e8ce2cc4e5a1632abf12eac007a53e68bb93d3e876ab2ddb0e3bade975c08ea5"],
  ["os/character-themes/campus.css",9807,"fd6e392ac749d22ad6b6e44a024256548d4098f9aa75af3e151283a7d00b755f"],
  ["os/character-themes/film.css",7343,"ba2374819e13229e47bc54310b134db7a691b1704cf3028ab2867b48c89426e3"],
  ["os/character-themes/img/campus-d-pv.webp",2320,"d2d5ec6dfa64d2a9a1783519e12cf85f92227c20a2a8810a93f689455df13343"],
  ["os/character-themes/img/campus-dp.webp",26336,"3f9d3c13f161422cd4aafbf5e962c3e4dca8143e3ad9a376fe5773eeb7d95a48"],
  ["os/character-themes/img/campus-dw.webp",32068,"09843669e27762bfedc9ad9e073ee88b07f6480c9b5d6c3da186ffa5aead2e20"],
  ["os/character-themes/img/campus-n-pv.webp",1284,"d934026ffe271b27e217e144eb406c9bf3025d11ee4be7d8de822a087f8e6667"],
  ["os/character-themes/img/campus-np.webp",46304,"f1a887ce5383b61e91ab52363bd5ee3867d7264821edd572c896407814052612"],
  ["os/character-themes/img/campus-nw.webp",60902,"f2bdf86370368c5fdc131212919572db8e7ee0ee2fdf0db2e9f0cf5524488d91"],
  ["os/character-themes/img/film-d-pv.webp",2880,"1dafee9101fe97c3334ebe86aec10a85daea71120b283415a03bbadc58e05925"],
  ["os/character-themes/img/film-dp.webp",59930,"aabeb4a28d83b363b2fd30f9ef59dc191bd6fc1324864d969f54d007c2adbc70"],
  ["os/character-themes/img/film-dw.webp",36876,"7a2761e2d56d34f670143a46234ce9b320bff1f5bdf2596bfb72cb2be8e956c4"],
  ["os/character-themes/img/film-n-pv.webp",2508,"98497d291d3a4d23920b390d26cef5e52ef253a3d2ba804f1e846500bd925493"],
  ["os/character-themes/img/film-np.webp",57448,"cf1a1fc63e40b884eef4628eb867119bca9a4b668147d729b4ff7c2d503cb720"],
  ["os/character-themes/img/film-nw.webp",37928,"298901d07667584ccc2caa3d4b6fc69d60e3c319208250f49cc1b60c821cf9a3"],
  ["os/character-themes/img/letter-d-pv.webp",1606,"c8ded796525bcb13757c1652396fbb7ee04aa05ccf57ef82f632775d6c88ddfd"],
  ["os/character-themes/img/letter-dp.webp",21500,"4022dea31a936ca97e4400d23658042363786d35c2ac172fd94fb42141946875"],
  ["os/character-themes/img/letter-dw.webp",24898,"cbc95732f0ebf55f7dc49deae26d9ad1879dc9a8747cfc21a1ae94ab756849c5"],
  ["os/character-themes/img/letter-n-pv.webp",1124,"4cf6e24aa32968f2a041517ff3ca7c12d64d982f3b0818340647853b5fe050ca"],
  ["os/character-themes/img/letter-np.webp",23448,"ed28b59bc03c8de1b88069e4481cc59ad074c83174d5e8652d8b1c5148a6476f"],
  ["os/character-themes/img/letter-nw.webp",25182,"8ebcf295fba47df343ffa73be2f28b15c825e769732a9c0452fc22408a13fc47"],
  ["os/character-themes/img/metro-d-pv.webp",1768,"cf5db4b72fce1329f57f3d62c4376d895f3164283069973731ca76ba35475b2b"],
  ["os/character-themes/img/metro-dp.webp",27022,"ac88f2e47741a12c15ebea6b960d61f5575718c900e811c550c8ea8cdd16288d"],
  ["os/character-themes/img/metro-dw.webp",39406,"78ea9b9627efe167c561e00060d5e72af7888fe6d5f1727f6678343edd24d8a9"],
  ["os/character-themes/img/metro-n-pv.webp",3034,"8c2255067de3d5e20924da062e13b525519495dd2f29bf25055c7757447b5288"],
  ["os/character-themes/img/metro-np.webp",43144,"11adb34581e33093a49f9647533c394a806e1561660e50a31900dd72991b1d8d"],
  ["os/character-themes/img/metro-nw.webp",60794,"54ec4c8db93359f5d0ef29b7a64abbf0b285e6e5eaed279b28a16548beb80cb0"],
  ["os/character-themes/img/trial-d-pv.webp",1892,"0bb0d68b6cef5749c01fb65de49fb1e623a4d5d775bc5f0d67f2fe34f6e828ac"],
  ["os/character-themes/img/trial-dp.webp",45428,"33a2144c4587669aeb1a7db787520dba45f5d5fb7d62689238d95c3a69c08500"],
  ["os/character-themes/img/trial-dw.webp",57560,"c3401881a125b76a27595f5e9d5ab1cace621d9912976b8cfc2d088b65b98846"],
  ["os/character-themes/img/trial-n-pv.webp",2826,"ad771c9909d11e936c824273e417f6c0d9469b9e87f98560ee9c5a7e81ab2de8"],
  ["os/character-themes/img/trial-np.webp",53160,"34743acb581f0bbbafcd759abde5d5d1328dbd1d8bab968faae0cf035dd7ead6"],
  ["os/character-themes/img/trial-nw.webp",58584,"07efcb249b15aedcc9576cd3906c09028aa8e4e12aa33d34bf877f4e6ca086f7"],
  ["os/character-themes/img/velvet-d-pv.webp",5200,"04d3768ce8e41e51503321a92f028bcec57baa490fcfcae0a3707fdb51691439"],
  ["os/character-themes/img/velvet-dp.webp",49062,"27253fe7a0c25a81b86b0a6755094f07df9bbacac6a005fc89ccb6beb0665494"],
  ["os/character-themes/img/velvet-dw.webp",59310,"d0a2123625c287a200851625c935a797625102b1461268d71282b77ce7378701"],
  ["os/character-themes/img/velvet-n-pv.webp",4054,"d0fb012f95525d502aedacc094c8c94a601261d54683b1a8930c9d9bd0eed232"],
  ["os/character-themes/img/velvet-np.webp",42558,"823010ce076862ce73a9d74d92e6f41f491f6bdf666195363a3574e30b781805"],
  ["os/character-themes/img/velvet-nw.webp",50346,"2f0c57b8ea50b99d6697208b9b85685590d78d7e1618e65ece4ba3f10c17e06b"],
  ["os/character-themes/img/y2k-d-pv.webp",1944,"875ac42b1753231b6bf4f578688c61512095dafdfac29dfd8e0ed2ff8ad50362"],
  ["os/character-themes/img/y2k-dp.webp",27044,"b33caeec7f3958571733d789d2024427a9c69945bdbcf6ddf9cd56902309d2eb"],
  ["os/character-themes/img/y2k-dw.webp",33774,"8f5a7b3c4c49377d884796e20d3354489ece71f7213cbae9af383153cdcbbc93"],
  ["os/character-themes/img/y2k-n-pv.webp",3202,"502d63089e4da4f4f5e1931796593d9920375f8fdcc05044b1ccf26d456cf9ec"],
  ["os/character-themes/img/y2k-np.webp",29204,"73814efc3f75f352915785258356bcf23657a571524d66368f15f7c56db1a777"],
  ["os/character-themes/img/y2k-nw.webp",37082,"ff3b9e63ed1e7b026944620c539f9d10fb087d96b4843eef45a906b3bf701b16"],
  ["os/character-themes/letter.css",8586,"e3c0249d6c17ee99266dafa39f7cb894bb4570ddb2e382308da9dcc2b746a9da"],
  ["os/character-themes/metro.css",6708,"0e29d95a86e4024d8fb89d552858372ff829153fa0e4b5dba6f961daef1b5693"],
  ["os/character-themes/trial.css",6164,"829f175f34ce7eea79309fdcfec4da22396752a8d96ec9e115c0f4fe2d27f892"],
  ["os/character-themes/velvet.css",9173,"aa70010ca7de89729b3190e1c2726cde79c127f63817204e0d2e3914a8e406ef"],
  ["os/character-themes/y2k.css",6715,"3eaff1bdc7c95529f0f9c83c3dd414c289c8eb4e07037ab9906a96e200466934"],
  ["os/chat-styles/chapel.css",48027,"9b06aae9411f90bf4810c2ff32fce7a51d2ca4bfdc0002bd19472305744b8161"],
  ["os/chat-styles/curtain.css",11537,"ca40e4ef87c47d0fc3a239799c5494c0b8156705e1d4d1294049548174021381"],
  ["os/chat-styles/custard.css",42157,"de41165dce6b292540d1ece343dfa92417e428b517f5ef5d290b88db324b4840"],
  ["os/chat-styles/grove.css",9933,"1d51e9858addf5d9494fd2b7f3fc63d217c06be1125ad8ee2a347c2ac13a33dd"],
  ["os/chat-styles/img/chapel-day-p.webp",68218,"cc68add43f42dae730a78688cf794629e16ec07f70eeac760007d279a83cafdd"],
  ["os/chat-styles/img/chapel-day-w.webp",69372,"245bd849a28cd560c379da91ea8c78551437715848af31ca84f24422f584bed8"],
  ["os/chat-styles/img/chapel-night-p.webp",66706,"2d3a91588b1a0240e8b0433fc0344371f9acecd49ddef7e0a269cb65860d641b"],
  ["os/chat-styles/img/chapel-night-w.webp",67626,"ed0b76b6190a0f4914ef6880d7cab9705be88adbaab03120fa9f17706be8e27f"],
  ["os/chat-styles/img/curtain-day-b.webp",2442,"7b434b479acbf489c1a42748834536ae3edb13c8fa426333676e6768cf1bb5d8"],
  ["os/chat-styles/img/curtain-day-p.webp",61726,"4ee8b74742ff1b4fca2dbeb2dce911c609ad9bbe51af2308498669a30326a044"],
  ["os/chat-styles/img/curtain-day-w.webp",58318,"b2a50d6ce7e4af050f14f5df4f1ba75638459749de30d61882240f9af1ebf0af"],
  ["os/chat-styles/img/curtain-night-b.webp",1708,"191d95b003f293ac34bcc9985a8cf37603640f9491d5a2630b998b9c799fc0f3"],
  ["os/chat-styles/img/curtain-night-p.webp",50370,"a54c474139bfad1a47b6dff2e09144de0d3d9895b0c4ad6f8d68bba7136244a5"],
  ["os/chat-styles/img/curtain-night-w.webp",68258,"ccd6da99624cb7c81020873e562e2de6fdda25950e12b66cfa2ea45b36f14268"],
  ["os/chat-styles/img/curtain-pv-night.webp",866,"dfb881191bf50d57b0d5638ad04f868a72ac9c40ed8f0d7811421b44e092d113"],
  ["os/chat-styles/img/curtain-pv.webp",1136,"ca7d068ddf5fb7d356a078d6ea28408b37dacb51309068d82c544c002a31e856"],
  ["os/chat-styles/img/curtain-weave.webp",4616,"2a11af1356c0c8df5a9b8b3ee16f74c2da67e80e8bdaba0cf8ad272284be816e"],
  ["os/chat-styles/img/custard-dessert-day.webp",29734,"7506486d25d4964bfe34185c83c38bd90d09e9d498a2014a5c69108fa5dbe07d"],
  ["os/chat-styles/img/custard-dessert-night.webp",30866,"43b35b6d6b98e6b8fe60a28ce9937915cc389ac6fd6c138e1b92c12eca36f905"],
  ["os/chat-styles/img/grove-day-b.webp",4388,"14585496e196dba1493ad13f3c58eea71fc0056b84571d6426b7563b2baa517d"],
  ["os/chat-styles/img/grove-day-p.webp",69666,"5962a165f394a7ac420afd69e2687d79b5d41360ce105d2691a5f480fc21bffb"],
  ["os/chat-styles/img/grove-day-w.webp",70644,"1068c9f5ea601e39a47b6ff826a0898ec0e0176bb35397693d7c060f8e31ef1d"],
  ["os/chat-styles/img/grove-night-b.webp",2160,"fd6af554d7e6e122ca86c723dc6d5c663ae10b95cdda60c266becc7a1bd56bb6"],
  ["os/chat-styles/img/grove-night-p.webp",67890,"234d5d8fe800dca1d65cde3a8d81dbd5ca20a4058508fc636a395257c09452ff"],
  ["os/chat-styles/img/grove-night-w.webp",73310,"92ff119104efe814b1bfd17b7f87434fc3fa5874f30afee49425076b4a2b7aab"],
  ["os/chat-styles/img/grove-pv-night.webp",1612,"b607892b250008b463154c8cf6d803a6b36a5884cea6a5ec42651e998eac2122"],
  ["os/chat-styles/img/grove-pv.webp",2922,"ffcc23198e0381cf94f60ec2ec26994162bb6d9247323aa0566ccf04a828ebf4"],
  ["os/chat-styles/img/snow-day-b.webp",1824,"e8d3b00a7cce9747cb677dac66f3159b67d7e159eecec71bcb0ec75be20fe756"],
  ["os/chat-styles/img/snow-day-p.webp",63284,"b3aaa2f977da91b53e8e5382badeb43cb1c738877de9e51fac921d53ff57e292"],
  ["os/chat-styles/img/snow-day-w.webp",66070,"2d82d5141bcfa6e9c4f3c4c6d06f704ce8530c7baf0348adce3731edfa0ad2ae"],
  ["os/chat-styles/img/snow-night-b.webp",2116,"56184e8ed4179bfbf9ff9e3de020f51183283d89013c3be1b7d4cde7c82eb8a5"],
  ["os/chat-styles/img/snow-night-p.webp",72118,"7c241db57cb7823b7624d463f9e3ec1b2b1ea324726f1424039e53757cfdce36"],
  ["os/chat-styles/img/snow-night-w.webp",63086,"8584ce033210fd9aec38357dff7535a1f491056d53f4985f8a7090ac0e5d8503"],
  ["os/chat-styles/img/snow-pv-night.webp",1264,"1ce28e6b12cb7fd481d872aafbb4ecd158672ba798643e608ebb47ba82b9fc04"],
  ["os/chat-styles/img/snow-pv.webp",1380,"6c29dadf8f42349d8da00de0e1b413a8edcca5fad06f4d090157e66a09a6cc7e"],
  ["os/chat-styles/img/street-day-b.webp",3022,"78d5fd39f88afa75820641582234929a826d71de402956c805c157491ffc0aef"],
  ["os/chat-styles/img/street-day-p.webp",61754,"dfae2dba8275f2b3d396f792aa996888fedc3cd0e952061fcbb98515c0514e9b"],
  ["os/chat-styles/img/street-day-w.webp",67562,"6166c62e1910db933cffdfd790f92c7a88a8915cb9de6641de244ba3b7076f2b"],
  ["os/chat-styles/img/street-night-b.webp",2370,"31b7afc1a5c92f176971fb3eda4e002db1e7625d8786e23e48fef7fb4f4c6e8e"],
  ["os/chat-styles/img/street-night-p.webp",60228,"429e537f771e2ccd3b067c65bcc61b48a569e39668d2f7b9710f8b9ebedc2ada"],
  ["os/chat-styles/img/street-night-w.webp",64578,"6dc332a014e0d4fb9ee29a3fc155180c43ef56adf2af1cbbbaab0c547720160f"],
  ["os/chat-styles/img/street-pv-night.webp",1526,"564a3076f83f05ecc3f1f68506ed32a3e41ffc35c7c3bd259d6ae85d733ed36c"],
  ["os/chat-styles/img/street-pv.webp",2366,"b98ee7ed96636ab6c846f58d92fa1cb1cee42626364125f4f2611ef9d938fc57"],
  ["os/chat-styles/pocket.css",46324,"8fafa6d7c91c71902bd8f3b4e852e472a3b09faebd7c8fb00d9049276a6003ae"],
  ["os/chat-styles/scene.css",34744,"5a85b1f0f0c466cd55f39d87f5a47e50efcd7535abd464dfcf4286fd798ab67e"],
  ["os/chat-styles/snow.css",12903,"76c31d880b97accd8ecd6a2d70f535398856dfdb58a526b87a0c15867d81597d"],
  ["os/chat-styles/soda.css",48072,"2cb9009466c05f9f63ba11386e13771398d7665903b8fd0b31143c18a5aefc4a"],
  ["os/chat-styles/street.css",11478,"a8ad257158e5bfde7fe11bb24df7f30aaa14ac54155772ab87391739967d671a"]
]; // chat style copies
const PROFILE_SCRIPTS = ["os/mcp-chat.js", "os/shop-chat.js", "os/snoop-chat.js"];
const SHELL_LIST = [
  "os/topics-data.js",
  "index.html", "index.app.js", "index.app.css", "yw-sqlite.wasm", "yw-save-worker.js", "offline.html", "manifest.webmanifest",
  ...NOTES_BUNDLE, ...NOTE_REVIEW, ...ALBUM_BUNDLE, ...GROUP_BUNDLE, ...MEMORY_BUNDLE,
  "os/chat-err.js", "os/home-chat.js", "yw-chat-sync.js", "yw-gift.js", "yw-call-avatar.js", "os/char-alts.js", "os/char-gone.js",
  "os/dream-store.js", "os/ledger-agent.js", "os/music-shelf.js", "os/music-ta.js", "os/meituan-agent.js", "os/shop-agent.js", "os/snoop.js", "os/ws-tools.js",
  "os/chat-err.css", "os/chat-call.css", "os/chat-call.js", "os/chat-gift.css", "os/chat-gift.js", "os/chat-more.css", "os/chat-more.js", "os/chat-files.css", "os/chat-files.js", "os/chat-docs.js",
  "os/chat-channels.css", "os/chat-channels.js", "os/chat-sing.css", "os/chat-sing.js", "os/chat-tidy.css", "os/chat-tidy.js", "os/chat-chapters.css", "os/chat-chapters.js", "os/chat-travel.js", "os/chat-visit.css", "os/chat-visit.js",
  "os/chat-whisper.js", "os/lumina/lumina-icon-256.webp", "os/me-avatar.js", "os/sing-client.js",
  "os/voice-skin.css", "os/voice-skin.js", "os/wx-manage.js",
  "yw-idn.js", "yw-composer.js", "os/moments-stories.js", "os/moments-feed.js", "yw-cohab-core.js", "yw-cohab-api.js", "yw-music-api.js", "os/i18n.js", "os/chat-locale.css", "os/chat-search.js", "os/language-prefs.js", "yw-nl.js", "yw-tone.js", "yw-mind.js", "yw-memfile.js", "yw-chapters.js", "yw-clip.js", "yw-pay-ask.js", "yw-persona.js", "yw-shadow.js", "yw-timelab.js", "yw-lock.js", "yw-voice-api.js", "yw-singlab-api.js", "yw-cover-api.js", "yw-relay.js", "yw-websearch.js",
  "yw-angel.js", "yw-angel-room.js", "yw-taphone.js", "yw-living-soul.js", "yw-events.js", "yw-todo.js", "yw-files.js", "yw-stage.js", "yw-widgets.js", "yw-voyage.js", "yw-sdk.js", "yw-extensions.js", "os/group-turns.mjs", "os/chat-search-index.mjs", "os/chat-search-worker.js",
  "neon-upgrade.css", "neon-rpg.css", "neon-iso25d.css", "neon-galgame.css", "yw-closet.css", "yw-discover.css", "yowen-id.css", "yw-audio.css", "yw-sing.css",
  "yw-music-companion.css", "yw-call-monitor.css", "yw-call-l2d.css", "yw-theme-tokens.css", "yw-visual.css", "yw-cohab.css", "yw-native.css",
  "neon-upgrade.js", "neon-rpg.js", "neon-iso25d.js", "neon-galgame.js", "yw-closet.js", "yowen-auth-config.js", "yowen-supabase.js", "yowen-id.js", "yw-cloud-save.js", "yw-cloud-choice.mjs", "yw-cloud-merge.mjs", "yw-cloud-text.mjs", "yw-cloud-memory.mjs", "yw-cloud-library.mjs", "yw-cloud-boards.mjs", "yw-cloud-board-view.mjs", "os/shared/widget-labels.mjs", "yw-cloud-notes.mjs", "os/notes/book.mjs",
  "yw-diag.js", "yw-official.js", "yw-cores.js", "yw-ads-config.js", "yw-ads.js", "yw-notice.js", "yw-visit.js", "yw-profile-sync.js", "yw-phone-tools.js", "yw-len.js", "yw-hans.js", "yw-music-account.js", "yw-ncm.js", "yw-audio.js", "yw-sing.js",
  "yw-say.js", "yw-call-turn.js", "yw-vfx.js", "yw-call-monitor.js", "yw-call-extras.css", "yw-call-extras.js", "yw-moss-live.js", "yw-call-l2d.js", "yw-voice-form.js", "yw-stt.js", "yw-voice-out.js", "yw-ring.js", "yw-pcstudio.js", "yw-discover.js",
  "yw-city3d-guard.js", "yw-cohab.js", "yw-music-core.js", "yw-music-companion.js", "yw-listen-log.js", "yw-native-runtime.js", "yw-device.js", "yw-percept.js", "yw-locate.js", "os/locate-panel.js", CITY_TABLE[0], "yw-percept-collect.js", "os/bluetooth.js", "yw-device-web.js", "yw-device-iphone.js",
  "yw-device-android.js", "yw-device-ios.js", "warmth-os.css", "warmth-os.js", "yw-tutorial.js", "yw-tutorial.css", "yw-share.js", "os/tutorial.json", "vendor/supabase-js.2.119.2.js",
  "design-system/theme-index.json", "design-system/desktop.css",
  "theme-studio/bootstrap.mjs", "theme-studio/studio.mjs", "theme-studio/token-preview.mjs", "theme-studio/core.mjs", "theme-studio/glass-runtime.mjs", "theme-studio/persistence.mjs",
  "theme-studio/package.mjs", "theme-studio/runtime-bridge.mjs", "theme-studio/history.mjs", "theme-studio/materials/scene-provider.mjs",
  "theme-studio/materials/webgl-renderer.mjs", "theme-studio/materials/scheduler.mjs", "theme-studio/materials/quality.mjs", "theme-studio/materials/svg-adapter.mjs",
  "theme-studio/materials/shaders.mjs", ...WALLPAPER_FILES, "theme-studio/studio.css",
  "theme-studio/art-editor.mjs", "theme-studio/art-panels.mjs", "theme-studio/art-strings.mjs", "theme-studio/art.css",
  "os/island.css", "os/island.js", "os/island-skins.js", ...ISLAND_SKINS, "os/call-pill.js", "os/app-switcher.js", "os/notify-center.js", "os/music-mini.js", "os/chat-hud.js", "os/chat-hud-ui.js", "os/chat-hud.css", "os/chat-tools.js", "os/chat-tools-ui.js", "os/chat-tools.css", "os/remote-link.js", "os/phone-agent.js", "os/PhoneAgent.html", "os/phone-agent-page.js", "os/remote-page.js", "os/phone-theme.css", "os/pet.js", "os/ost.js",
  // 開場（App 裡的那一份）
  "os/Abyss.html", "os/abyss-bridge.js", "os/abyss-render.js?v=20261216a", "os/crystal-boot.js?v=20261216a",
  // 主畫面
  ...WORLD_BUNDLE,
  "os/Atlas.html", "os/manor/atlas.css", "os/manor/atlas.js", "os/manor/sky.js", "os/manor/portraits.js", "os/manor/shortcuts.js", "os/manor/rooms-models.js", "os/manor/rooms-3d.js", "os/manor/prepare.js", "os/manor/cutaway.js", "os/space-store.js",
  ...["ocean","vapor","christmas","chocolate","rose"].flatMap(theme =>
    ["os/manor/houses/" + theme + ".webp", ...["attic","main","garden","cellar"].flatMap(level =>
      [".webp","-night.webp",".bin"].map(ext => "os/manor/houses/" + theme + "-" + level + ext))]),
  "os/w3d-gpu.js", "os/Manor.html", "os/manor/map.css", "os/manor/map.js", "os/manor/explore.js", "os/manor/furniture.js", "os/manor/surfaces.js", "vendor/three/three.min.js", "os/manor/study.webp", "os/manor/garden.webp", "os/manor/hall.webp",
  "os/manor/atmosphere.js", "os/manor/interior.js", "os/manor/suites.js", "os/manor/reef.js", "os/manor/frost.webp", "os/manor/tide.webp",
  "os/Beta.html", "os/experiments.js", "os/beta.js?v=20261215b", "os/beta.css?v=20261215b", "os/skin/Beta.css",
  ...SETTINGS_BUNDLE, ...PRIVACY_BUNDLE, ...OST_BUNDLE, ...SHORTCUTS_BUNDLE, ...WEATHER_CODE,
  "os/Home.dc.html", "os/bridge.css", "os/bridge.js", "os/lib/react.production.min.js", "os/lib/react-dom.production.min.js", "os/lib/dc-runtime.js",
  "os/icons.js", "os/adapters.js", "os/letter-box.js", "os/home-library.js", "os/finder/panel.mjs", "os/finder/catalog.mjs", "os/home-sticky.js", "os/nocturne-widget.js", "os/agenda-widget.js", "os/link-widget.mjs", "os/shared/friend-widget.mjs", "os/shared/plans.mjs", "os/tone-text.js", "os/weather-bottle/home-widget.js", "os/wall-lib.js", "os/skin/kit.css", "os/skin/aero.css", ...DREAM_SKINS, "os/skin/aero-sky.svg", "os/skin/Home.css", "os/skin/motion.js", "os/statusbar.js",
  "os/fonts/jost-300.woff2", "os/fonts/jost-400.woff2", "os/fonts/jost-500.woff2", "os/fonts/cormorant-garamond-300.woff2", "os/fonts/cormorant-garamond-400.woff2", "os/fonts/playfair-display-900.woff2",
  "avatars/jiangyu.webp", "avatars/gen.webp", "avatars/zero.webp", "avatars/shenyan.webp", "avatars/guwenzhou.webp", "avatars/jiangyubai.webp",
  // 聊天
  "os/Main.dc.html", "os/look-kit.js", "os/chat-look.js", "os/chat-cover.js", "os/chat-glass.js", "os/chat-look.css", "os/bubble-shapes.js", "os/bubble-shapes.css", "os/character-theme.js", "os/character-theme.css", ...["base","letter","velvet","trial","film","campus","y2k","metro"].map(id => "os/character-themes/" + id + ".css"), "os/skin/Main.css", "os/chat-styles.css", "os/chat-styles-art.css", "os/chat-styles.js", ...["glass","letter","lace","pixel","rain","mono","scene","curtain","snow","street","grove","chapel","custard","pocket","soda","riso","ribbon","tide","syrup","onyx","plane","dusk","night","mint","sprout","doodle","tears","dialup","skywin","dream","scrap","crystal","bluefly","jadedesk","liquid","green","sky","ink","butter","lime"].map(id => "os/chat-styles/" + id + ".css"), "os/chat-prose.js", "os/wx.css", "os/wx-liquid.css", "os/wx-themes.js", "os/chat-plus.css",
  "os/chat-menu.css", "os/pay-ask.js", "os/screen-chat.js", "os/wx-liquid.js", "os/bond.js", "os/together.js", "os/wx.js", ...LINK_BUNDLE, "os/link-api.js", "os/link-guests.js", "os/friends.js", "os/emoji-art.js", "os/fx.css", "os/fx.js", "os/emoji.js",
  "os/chat-scroll.js", "os/chat-reveal.js", "os/chat-topics.js", "os/chat-plus.js", "os/chat-pics.js", "os/chat-pics.css", "os/chat-vfx.js", "os/stk-plus.js", "os/sticker-names.mjs", "os/char-plus.js", ...PROFILE_SCRIPTS, "os/favorites.js", "os/archive-card.js", "os/archive-lock.js", "os/event-gifts.js", "os/event-card.js", "os/event-reply.js", "os/archive-events.js", "os/chat-menu.js", "os/chat-ops.js", "os/chat-ops.css", "os/chat-live.js", "os/chat-live.css", "os/chat-memfile.js", "os/chat-clip.js", "os/chat-memfile.css", "os/Help.html", "os/help.js", "os/help-review.js", "os/help.css", "os/write-style.js", "os/write-style.css", "os/chat-fav-lite.js", "os/char-lib.js",
  "os/pinch-view.js",
  // 生命檔案（聊天室資料卡、角色搜尋的角色頁、記憶館「看完整成長」進來）：角色的人生故事、成長、經歷、興趣與目標、夢
  ...ACADEMY_BUNDLE, ...ACADEMY_LESSONS, ...SOCIAL_FILES,
  ...CASE_BUNDLE, SHARED_ROOM, SHARED_REVIEW,
  ...KNOWLEDGE_BUNDLE, ...ISLES_BUNDLE, ...ISLES_3D, ...ISLES_MUSIC, ...SDK_BUNDLE, ...QUILL_BUNDLE, ...FESTIVAL_BUNDLE, ...STAGE_CUES.filter(p=>!STUDIO_PATH.includes(p)), ...VOYAGE_BUNDLE, ...TRAVEL_BUNDLE, ...VOYAGE_3D, ...COAST_3D, ...COAST_TEAM,
  ...WIDGET_BUNDLE, ...LOCK_BUNDLE, ...PLAY_BUNDLE, ...AIR_BUNDLE, ...FILES_BUNDLE, ...GITHUB_BUNDLE, ...TABLE_BUNDLE, ...TRPG_BUNDLE, ...STUDIO_PATH, ...RENDER_2D, ...RENDER_3D,
  ...ANGEL_BUNDLE, ...WORKSPACE_BUNDLE, ...NOCTURNE_BUNDLE, ...READ_BUNDLE, ...SCHEDULE_BUNDLE, ...GIFTS_BUNDLE, ...LIFE_BUNDLE, ...MEMFILE_BUNDLE, ...GROUPCALL_BUNDLE, ...TA_PHONE_BUNDLE, ...CLOCK_BUNDLE, ...DREAM_BUNDLE,
  // 角色搜尋（聊天的「角色」分頁、主畫面的「角色搜尋」；取代舊的角色庫 library.js／char-lib-ui.js）
  "os/Library.html", "os/library.css", "os/library-community.css", "os/library-community.js", "os/rating.js", "os/char-card.js", "os/skin/Library.css",
  "os/hub.css", "os/hub-glass.css", "os/hub-blind.css", "os/hub-data.js", "os/hub-engine.js", "os/hub-ui.js", "os/hub-views.js", "os/hub-blind.js", "os/voice-stream.js", "os/chat-voice.js", "os/chat-voice.css", "os/chat-forms.js", "os/chat-forms.css", "os/chat-taisho.js", "os/chat-taisho.css", "os/chat-real.js", "os/vn.js", "os/vn.css", "os/state-engine.js", "os/mood-store.js",
  "os/Moments.dc.html", "os/skin/Moments.css",
  // 內建輸入法的程式（很小）；詞庫與筆畫資料不在這裡——第一次選到那個輸入法才下載，由 os/ime/ime.js 自己存在 yw-ime-data
  "os/diary-vault.js", "os/ja-reading.js", "os/ime/ime.js", "os/ime/zh.js", "os/ime/ja.js", "os/ime/ko.js", "os/ime/hw.js", "os/ime/hw-worker.js",
  ...FLOW_BUNDLE, "os/mcp-vault.js",
  ...IDENTITY_BUNDLE, ...CONNECT_BUNDLE, "os/didi.js", "os/connect-mobile.js", "os/connect.css", "os/connect.js", "os/mcp.js", "os/mcp-cards.js", "os/mcp-agent.js", "os/cline.example.json", "os/music-src.js", "os/music-feel.js", "os/music-local.js", "os/music-net.js", "os/music-spotify.js", "os/douyin-together.js", "os/MCP.html",   // 萬物互聯（MCP 工作台；MCP.html 只剩轉址）
  "os/Creator.html", "os/creator.css", "os/creator.js", "os/market-settle.js",   // 創作者收益（創作者商城分潤）
  // 個人頁的徽章（新人見面禮送的紀念徽章）
  "os/badge.js",
].map((p) => new URL(p, SCOPE).href);
const IN_SHELL = new Set(SHELL_LIST);
// 莊園的佈景、樓層與 3D 引擎在實際使用時才下載，保留離線快取資格（包括 .bin）。
const WARM_LIST = SHELL_LIST.filter(url => {
  const path = url.slice(SCOPE.length);
  // The cloud save picker imports this helper before any optional app opens.
  if (path === "os/shared/markup.mjs") return true;
  if (OST_BUNDLE.includes(path) || SHORTCUTS_BUNDLE.includes(path) || WEATHER_CODE.includes(path)) return false;
  if (STUDIO_PATH.includes(path) || RENDER_2D.includes(path) || RENDER_3D.includes(path)) return false;
  if (FLOW_BUNDLE.includes(path) || DREAM_SKINS.includes(path)) return false;
  if (NOTE_REVIEW.includes(path) || CASE_BUNDLE.includes(path) || path===SHARED_ROOM || path===SHARED_REVIEW || KNOWLEDGE_BUNDLE.includes(path)) return false;
  if (ACADEMY_BUNDLE.includes(path) || ACADEMY_LESSONS.has(path)) return false;
  if (ISLES_MUSIC.includes(path) || ISLES_BUNDLE.includes(path) || ISLES_3D.includes(path) || SDK_BUNDLE.includes(path) || QUILL_BUNDLE.includes(path) || FESTIVAL_BUNDLE.includes(path) || STAGE_CUES.includes(path) || VOYAGE_BUNDLE.includes(path) || (TRAVEL_BUNDLE.includes(path) && path !== "os/travel-steps.js") || CITY_TABLE.includes(path) || VOYAGE_3D.includes(path) || COAST_3D.includes(path) || COAST_TEAM.includes(path)) return false;
  if (SOCIAL_FILES.includes(path) || LINK_BUNDLE.includes(path) || GROUPCALL_BUNDLE.includes(path) || GROUP_BUNDLE.includes(path) || MEMORY_BUNDLE.includes(path)) return false;
  if (WIDGET_BUNDLE.includes(path) || LOCK_BUNDLE.includes(path) || PLAY_BUNDLE.includes(path) || AIR_BUNDLE.includes(path) || TABLE_BUNDLE.includes(path) || TRPG_BUNDLE.includes(path) || FILES_BUNDLE.includes(path) || GITHUB_BUNDLE.includes(path)) return false;
  if (ISLAND_SKINS.includes(path)) return false;
  if (path === "os/topics-data.js" || WORKSPACE_BUNDLE.includes(path) || ANGEL_BUNDLE.includes(path)) return false;
  if (ALBUM_BUNDLE.includes(path) || IDENTITY_BUNDLE.includes(path) || CONNECT_BUNDLE.includes(path) ||
      NOCTURNE_BUNDLE.includes(path) || READ_BUNDLE.includes(path) || SCHEDULE_BUNDLE.includes(path) || GIFTS_BUNDLE.includes(path) || TA_PHONE_BUNDLE.includes(path) || CLOCK_BUNDLE.includes(path) || DREAM_BUNDLE.includes(path)) return false;
  if (path.startsWith("theme-studio/")) return path === "theme-studio/bootstrap.mjs";
  return !path.startsWith("os/manor/") && !path.startsWith("vendor/three/") &&
    path !== "os/w3d-gpu.js" && path !== "os/Manor.html" && path !== "os/Atlas.html";
});
// 預先計算的環境光只在軟體繪圖用到時下載，沿用一般頁面快取的容量限制。
const LIGHTS = new Set(["os/w3d-warm-room.bin", "os/w3d-perfume.bin"].map(path => new URL(path, SCOPE).href));
// 換版時可從舊版沿用的固定公開檔。只有本機已有且逐位元組核對相符的檔案才可沿用。
// 路徑、解碼後位元組數、SHA-256、相依群組。用 node tools/check/offline-carry.mjs --write 更新。
const PUBLIC_COPIES = [
  ["icons/apple-touch-icon.png",24392,"5262f31f17fbbbe5ab134d6cb762ba7b38188d55f8c0f352d11d58719ff2f3d5"],
  ["icons/icon-96.png",9477,"4777efe1c068a16b69b0f48afd3e5df15c4acfaeee23b9bed370af603ce36778"],
  ["os/dream-wall/abyss.webp",47474,"ab11ac832f129c30bfea13be6b3670e7e6e03dd3869a0ef8bd8d800f6ef30e7c"],
  ["os/dream-wall/abyss-tab.webp",32132,"38a7e13051b22cdff1fb075962a392be9a13094bbd0af8f6cf0dc53336854946"],
  ["os/dream-wall/abyss-tab-l.webp",33784,"538e4d127635537eeb4273aa945a766e14da356380357e419ecb89b9606e6412"],
  ["os/dream-wall/amethyst.webp",32022,"c90483a6396ec9230dcd8ee4b4274cc28e9de147a77988514396567cf144193f"],
  ["os/dream-wall/amethyst-tab.webp",49786,"b88a67e316f6f17d423a923ecc3ee1f567cbe631483ce91993252b682a1c93e7"],
  ["os/dream-wall/amethyst-tab-l.webp",49172,"c05ce551f0af8124768534c101de4434c76e79cd13457f16f1f5503cdc14b553"],
  ["os/dream-wall/christmas.webp",123916,"1125877e74545251106a94f6008f24310ae8d7e5a20954772776e2fff3edd3bd"],
  ["os/dream-wall/christmas-tab.webp",92542,"1c0d32e7259110ad5e4d3fd080a1c78d3951f9e4f27f690ae6b74f11481b9a09"],
  ["os/dream-wall/christmas-tab-l.webp",77468,"f6474460e865ad7cce941dcf551e5bf8a59c5bc971cc937b1f820b026eb001f5"],
  ["os/dream-wall/gothic.webp",21936,"0b8bf403895c7dc15850719e2a4ef09359b99cca9bb64c480e56d367598ce51a"],
  ["os/dream-wall/gothic-tab.webp",22816,"c3e265bf7d258b72f22a2a07773215e88f5ff894b2d04df6631a702a1a49bd90"],
  ["os/dream-wall/gothic-tab-l.webp",22406,"fda56081a41cbd07646311117afa871a1dd3da2e30b0bd8159e12784a1b12383"],
  ["os/dream-wall/valentine.webp",13594,"a8dfd975cc223212c39a62e0db273e7968fe131f29211101d05cfc0451fb791d"],
  ["os/dream-wall/valentine-tab.webp",14442,"d78a6fd9d795ee3020a06cf442000cbf9999eb7d9f90427c77693d89f89e8504"],
  ["os/dream-wall/valentine-tab-l.webp",10966,"350d520660ca576e647919470b8156528d00add05489a745f57cf070e3866f9d"],
  ["os/dream-wall/vapor.webp",38596,"a014b5a4a11239470fbccb183307fe3b221630e1e100a780578248c6124f7869"],
  ["os/dream-wall/vapor-tab.webp",39500,"adde4b7aaa5365ad8825e124e6ed6f4caf7b94d8c0aa78fbe3034e4d94bc9a67"],
  ["os/dream-wall/vapor-tab-l.webp",45540,"d854d9478e68973f3632accb5c5d71dcbc4fa57dc35142c69019bd5cd50f92db"],
  ["os/dream-wall/christmas-live.webp",84508,"2a91312d248da030fb971e7c863865f24c2384af3290f8cd097d6dddf351edb2"],
  ["os/dream-wall/gothic-live.webp",23064,"a7ac82c0d6deaac5c9933fccb1215cf61ce45e9ad32def60af9257b64029e8b2"],
  ["os/dream-wall/valentine-live.webp",8650,"3e5a348a96ccdc3d43fe791af981c4497890d03540058ea59e5d194a5097ff91"],
  ["os/art/themes/aether-day-p.webp",61804,"025832bf48a7774d32c6a899da14fc8d0b4e7732d2917db51b2df5877b310265"],
  ["os/art/themes/aether-day-w.webp",58724,"cc4cbf77f31a4a26aeb03bd2b7336c3f9bb4c1580bd6c881a0864ad4df0bbc7c"],
  ["os/art/themes/aether-night-p.webp",74214,"442f4ca05e01b0e8a7ec6c398d279c090337eb8ddfe5e4fab2e97b883a730bee"],
  ["os/art/themes/aether-night-w.webp",69992,"df09b64ea1877816611696dcfd185daabba35406c79ba900971c8a7faccef061"],
  ["os/art/themes/apricot-day-p.webp",54812,"c5e49846aa7c8c8f7e5ee5e040dd1ed9b260a84c298c4994d8ea6ea2e5a59a5f"],
  ["os/art/themes/apricot-day-w.webp",66986,"f7f359713d4a13d531895d2bc037d816fc7c625de82cba64137604533ef78ad2"],
  ["os/art/themes/apricot-night-p.webp",38264,"de892bd350ab9c759943d4c9babc6c064001248b8885ae22a84bea0d6b0557ba"],
  ["os/art/themes/apricot-night-w.webp",38580,"ec3c8062ab2a4b5c591d42b54a240bdd1d2f64876f11a69de993bf8c9cc091ed"],
  ["os/art/themes/aurora-day-p.webp",28070,"fd5bde7d006f6dffa0d36f3511ec3e583508eb3cb2993e362d9fddcc08ad9c6c"],
  ["os/art/themes/aurora-day-w.webp",30856,"bbbaea7b35c5d1471f824d178dc8e6519f2a1e456765dd01415f30449dd3abde"],
  ["os/art/themes/aurora-night-p.webp",58416,"d845b1358c95b2636d280def0fa5a2e40480938e7d15c1ad98b62e0297788a82"],
  ["os/art/themes/aurora-night-w.webp",66036,"f9a663d994809f826c6832e8d4f7f3baf0202c62eaaf79483655d27906f31446"],
  ["os/art/themes/berrynote-day-p.webp",65234,"b6249bb27ae0f9ebabdb70da57a134d40e7ad081fff4855169b21b616eb23fc4"],
  ["os/art/themes/berrynote-day-w.webp",65198,"c071461b94c8bbeaa5f556dd4774861a9627e7061400fea61ba2ab4d50dd4bd3"],
  ["os/art/themes/berrynote-night-p.webp",58842,"09442c0fb890d7817865b784d96b63485478a52d29ee462f925286a61230a388"],
  ["os/art/themes/berrynote-night-w.webp",62798,"526bcd56bfdcf623ed9567c3a1e682229dc0ee90b0d08746b54de8a76fb1e17c"],
  ["os/art/themes/celadon-day-p.webp",69240,"00f1ef4cf52c7bdc350f9673b136c27045266ae92ace2ba1d1c93e3cec2908dd"],
  ["os/art/themes/celadon-day-w.webp",69104,"f7bb094bc6dbbdfe93b014cb8516bdc8d17065bc347c95ed356cd3d8cee05e1e"],
  ["os/art/themes/celadon-night-p.webp",72910,"02e91476c0a8fe73f28a5d4b61456481f0d4bbf6db5f05cc6642ffe44f116655"],
  ["os/art/themes/celadon-night-w.webp",72414,"94742786e071f6f2ff59ee359da0f3c7933e0d1075436656be5285242ae19cf0"],
  ["os/art/themes/clearsky-day-p.webp",15942,"e1c6b00c030c980e2b0fbc899a4b67380d8c783c1992161a1c773bc624d0afcb"],
  ["os/art/themes/clearsky-day-w.webp",21024,"b6f07ddeb78ab141c91efff2bad44d0d1e97d15d48f8fb81eec6c6ab12bacb10"],
  ["os/art/themes/clearsky-night-p.webp",22376,"79a352a69ac683a4e8b15c9dc8bcfe4f951af6a064af3e629615f01489b66a97"],
  ["os/art/themes/clearsky-night-w.webp",37296,"fc894951016aca2dd7eb442f7f49086dadead751abc566a3093bf420817aa1c9"],
  ["os/art/themes/dream-day-p.webp",21086,"c019d33e72049b402cf7d9bdb594d796ece8f229f0dbb6cc8c7fc72281a16741"],
  ["os/art/themes/dream-day-w.webp",26384,"b24aeb218950b08586b050ca3be30f219c9fd4a6f93978031182ab12c08aac29"],
  ["os/art/themes/dream-night-p.webp",31562,"8ab1c96297ec55863d68874c3708da448a7839f3b96426ea8d79fb231517711b"],
  ["os/art/themes/dream-night-w.webp",46414,"d1c9d308972142c51c57a3fc57bc742e47a211d782708534692c49625c4a40b1"],
  ["os/art/themes/ember-day-p.webp",74406,"a220b30ffe4c2d839623dfb83a400615190fbd09313387b109b765bbc8e23e26"],
  ["os/art/themes/ember-day-w.webp",77054,"bb0de06e51693306ca29017fed395b30502f420fe64d541fdee9328ebe5ef9ae"],
  ["os/art/themes/ember-night-p.webp",71190,"587359309b73aae9558f5d062c878f8c82571d2558cb54adb8d808a29ebeee66"],
  ["os/art/themes/ember-night-w.webp",71828,"b4b4e11248f2132c905d75bbee115bf6b2ad9145ac0dbf520d012044d79d38a4"],
  ["os/art/themes/milktea-day-p.webp",40930,"a828e69dcdba7f181ea965035779d1fe21a88eca912347ee25267c86e6f41824"],
  ["os/art/themes/milktea-day-w.webp",50072,"96338cb5a1c969c4f8df221e92e802148528ba26236862b1c4cddb3f5eb4347a"],
  ["os/art/themes/milktea-night-p.webp",34248,"e6af0fd5bb1401c7732a6567476d9679703d1a90c30b0b06f70c10816da98ceb"],
  ["os/art/themes/milktea-night-w.webp",41752,"98b5271ae0efe2e71224ce3293645a1664d9fea754cb26c41c64ec9540b211b5"],
  ["os/art/themes/mintdiary-day-p.webp",56612,"28c7e1f3b6e234f60f9422bedc72318f2c67548ad9f950f8fdb8a0bb15689e29"],
  ["os/art/themes/mintdiary-day-w.webp",57082,"18a57f10021d76749ddc5d1f98b9eefbeebde6171c783430d0f9333744da9d00"],
  ["os/art/themes/mintdiary-night-p.webp",63914,"0e137471a96034ba281820613d387949575f6d4a4f2798dc99bec43e5919973e"],
  ["os/art/themes/mintdiary-night-w.webp",66788,"456171cd85803da3f4e42ffbb44622ef380928ed8d1e40f1811635463f618eec"],
  ["os/art/themes/moon-day-p.webp",24972,"0fac2ece783160b84cb619154e3731a095931121d262e582bbd1232ba8de10ec"],
  ["os/art/themes/moon-day-w.webp",24256,"ce43720d048db2aaaf821ba80715ff4fde38c87d4d23aee1957ab675d4ca5db2"],
  ["os/art/themes/moon-night-p.webp",29386,"2ba2c99ef9ec9a7b4b008adcc408f9de2904a885b427fd8326d25e622465ff9d"],
  ["os/art/themes/moon-night-w.webp",32276,"dc3d39119cf3b687e39160742fb4da4ad982e3a2ae24c4dbec2ca5812f3e9500"],
  ["os/art/themes/neon-day-p.webp",47764,"2eda73c4076a58db0ccf1cd585399bfa60ad718e0d4bd5368805798d9c183326"],
  ["os/art/themes/neon-day-w.webp",59086,"9754945ee34791bb6f558e9353214b78b56814d35d1fa22aca625ba3044a3eb2"],
  ["os/art/themes/neon-night-p.webp",53594,"29c40d736f5be4764f791b1a92eb02fca2b76f41e5e7ded42402d3119634265f"],
  ["os/art/themes/neon-night-w.webp",61910,"b39d80bea00d51bd8f07c59fbcf9e8a18973db6d5d6ba2cf54898098708feccd"],
  ["os/art/themes/pinkfog-day-p.webp",24530,"70c4d210adbd96eb7ca97078e159eef4be4b4d70d27f6eda1adcdf2965dc3c84"],
  ["os/art/themes/pinkfog-day-w.webp",33320,"cc15eabcc484d17b8fbfbe7b003d76c3846994ef2d9ec5c23aafc31c338009ac"],
  ["os/art/themes/pinkfog-night-p.webp",23984,"2c9e8fbdc36fdbbc32a67ffaa39015f4a2a14ba0d081120ef93f51fbf7168580"],
  ["os/art/themes/pinkfog-night-w.webp",34650,"745d4250c9a56df2faf385249c782d5a51817391627be77f65772efa3290de35"],
  ["os/art/themes/ribbon-day-p.webp",40564,"b2b85a4c4c577119443a7aef1a80807ebaf0669bda7cefa10fa2e46e676455ed"],
  ["os/art/themes/ribbon-day-w.webp",50776,"ef3306c0384886e9576458d8652ef0097f4517098b054757900b462120ea1248"],
  ["os/art/themes/ribbon-night-p.webp",32974,"666121744e92261406e3d0f68854b908c9cfb49dcebb1f2d48aa92eba88f9c50"],
  ["os/art/themes/ribbon-night-w.webp",38558,"234035566255c6001b1655693ae3e5521304755cb59927c429649e7baa71a2e1"],
  ["os/art/themes/starglass-day-p.webp",32352,"01564b6e2f1aafeea01eb4affc9ab83dca794fca2d75c12d401c7c5db5582345"],
  ["os/art/themes/starglass-day-w.webp",43868,"4feaedfad2efd485e88436ce4e29e08e5831a29de1bb35462f1b48d35ffb354c"],
  ["os/art/themes/starglass-night-p.webp",64186,"1320d5b84c65ec74ccb4ce72cc2c66b4623ec2abc35b9d6a11bb3cef6c8bf9a8"],
  ["os/art/themes/starglass-night-w.webp",73856,"f9b6425a8c90b71e50759553815444c1bd025ab30e4e36d8b7fd3ba4a186a7c3"],
  ["os/art/themes/wisteria-day-p.webp",70510,"3fc87cd413569313c0a59c7aa1a0822a5178f8004a2e95ea1fa80f1f7722381b"],
  ["os/art/themes/wisteria-day-w.webp",73918,"c43addf1914dc083af8969389dc3fdddbc33ee6280ef707905082b4cef7a2df3"],
  ["os/art/themes/wisteria-night-p.webp",74300,"07424111412ac017d5f1380eb8e3871410a9fce8432e20db2f65ad378fea3a8b"],
  ["os/art/themes/wisteria-night-w.webp",71784,"75dc19eb3b049445a8083f103c3988ad408047954206427328515755f74e516b"],
  ["vendor/three/three.min.js",760677,"ae1b0ea208fcc43cfd26264765b8f723c33064fcda3ad8bd51c2720af3d8450e","weather"],
  ["os/weather-bottle/wb-3d-glsl.js",25513,"928b55f6114792424b94b8791411191771c340934efa950370f8bd0c2cdf8398","weather"],
  ["os/weather-bottle/wb-3d-parts.js",30165,"5ce90868cb74300465a7af1c3005956be98b035a36b00dad8741100afa1e464d","weather"],
  ["os/weather-bottle/wb-3d.js",35667,"dee77b730499b9d9fbeefb4f93ffea56c023d84c8179d6c27a227976b0973db7","weather"]
]; // public copies
// From tools/check/offline-carry.mjs. If a later release skips regeneration,
// skip these optional copies as well. Never substitute stale program code.
const STARTUP_VERSION = "2026-12-24-v1720-real-friends";
const STARTUP_COPIES = [
  ["os/char-plus.js",15629,"3e9223fd0e0328a22b0f133461a1833ae3e3fd6030b222a2e04b5b4bc09d8225"],
  ["os/mcp-chat.js",3258,"9befc51fea77ed7b9c5f1079228ff53c5037b31cad57f3658dd6185a0089670b"],
  ["os/shop-chat.js",3511,"991ad0da895b49e194fe3755432199419452e017a824135106c820d1d298661f"],
  ["os/snoop-chat.js",3772,"3e610349a4d94bd1f5ba8c202e4bc7ca70b245d2f021ca18b0a6cd149e964ced"],
  ["os/fx.css",4018,"d6114bb96e80d82d7f4d9b045dfcac610251f50165820ebc34088cf9443a43dd"],
  ["os/fx.js",23175,"a5819ad65650423dd9f813121e047ca8d4d0076c3528718cd96a5ecb866b8a1a"],
  ["os/vn.css",65414,"643c58712a458e549fae87cef0fa7dffbe28232e937ed83426bca9ae62032dce"],
  ["os/tutorial.json",25142,"6015ce16be46486e0446be777ceb31bf8a2266bcce2476957bfe38f9b4dab9fe"],
  ["yw-hans.js",39742,"5318418f518b794878608bd3405f349839b18882d1575752e62444e2404e489d"],
  ["os/chat-sing.css",11638,"60ec1638311ee3b8701c01d310c765a4b991c9df91f38746ae40ec9cfddadf4e"],
  ["os/chat-sing.js",31069,"206239a7f9f7ef997d2285d98a99dda6a91ab503599f4b3facf4688aea07b73e"],
  ["os/sing-client.js",11604,"e84a8e5dbc6ad60dfe37138853013a2cbb337835a8a89a2671ac4c5a0c74f938"],
  ["yw-audio.css",14354,"f705bd46eeba6b24d2fd4b7c2010fe867012c46cf1552fde94caea59c0312ced"],
  ["yw-audio.js",46042,"da0b9ad483cf4fcbf7d324ce745ecc6a040d98296ea40f4d814e8cb070423f3e"],
  ["yw-call-avatar.js",17166,"8f0f7d30a6789d851fe36c15e50039736ecb635c001d84fed5481dc2b10f5307"],
  ["yw-call-l2d.css",4774,"40216575c68e7dc21cb0761c41b30d9ade0d6535329e506052e7866897b76218"],
  ["yw-call-l2d.js",15672,"e1c7166f71d3d9d2dc4ac9469739445e8affd1ac3fa8a9c2a98089a141d0484c"],
  ["yw-call-monitor.css",15392,"73072d15fcd4335978b86cf59e5bd99e2af70d7e58c6023d53797b5771f0c8bd"],
  ["yw-call-monitor.js",102814,"8e84b5499850d96dcd4492f5613d8ac02f2a4f3a57c31eeee29c9f0a46eb0192"],
  ["yw-call-turn.js",25752,"4cc4baf6372f9e76ad1bf4e09be22551a576fccf8f37370f61e3f282e284c908"],
  ["yw-say.js",33508,"7683aa90b7c12dd20f24e7f730eb1b320daf6223028721c70cca7749cce0827d"],
  ["yw-sing.css",19445,"e457d682d9ede1d617cf2d3bfd3707b39b5bbf5d919f2a2560ab7293fed502c9"],
  ["yw-sing.js",92725,"56afdf89e4b7dc22d2096f90fb1eda55a7fe294d59ef06b98764b7ba1f580ff2"],
  ["yw-singlab-api.js",9118,"b5970ddc205706320940fcd4ed4d7101b920fdd637bfceef3ace9247ef5f3247"],
  ["yw-stt.js",69520,"9d93404a8c0af4ab3987dcb8865238dad5c198ba875737c17fa3177357b405b7"],
  ["yw-voice-api.js",32052,"337fd514b09aed548b307dd365d6c1332f4620cf0314992d41c230667cd332ec"],
  ["yw-voice-form.js",8133,"705c0e344bd6ccae03cc14fb2476f9f1b3652bdc5cfb8dcd63168a46238f5ca3"],
  ["yw-voice-out.js",57514,"ab3fa11530f19aa0844d930e3b2c54df9b4ad9d24aee550ba25eb0935974156b"],
  ["os/fonts/cormorant-garamond-300.woff2",21908,"8973d65ce70fb03cee5788acbcc36bc9e74bda2227bbef99f26c826514cc79f7"],
  ["os/fonts/cormorant-garamond-400.woff2",22876,"8048ac209bec741e1c29cd0cfac5aac1c0c2ba8c3ddbd4a58fa9bd92ef5c63c2"],
  ["os/fonts/jost-300.woff2",9876,"4755701d1a52180592b7619acd5f7f7852beb54adb7ee282ea8ad1d1bcfb2ae6"],
  ["os/fonts/jost-400.woff2",9404,"f94cffda16515fbb1667a2662d6b46f5610a942fd02fe88d67ff98f776288962"],
  ["os/fonts/jost-500.woff2",10476,"98dce4f076fe71a123a7cd44470e6f05e969cb6d7c9b2717766ad103e3597297"],
  ["os/badge.js",7236,"a4de7078e15a8a14d75f86e1288b7e417f407ea0768b4faa816275bbfa53b05c"],
  ["os/bond.js",39573,"40c56bdf869570c368d21a8f927c4a3cc990d463db92a021c2f26702c359b023"],
  ["os/char-alts.js",33241,"2fa9a57c4c9e7e72a2f6923abd0fd48c08422da54c5a546120f20a11731821d9"],
  ["os/char-gone.js",11982,"46afc088f71fd6bdc9a55c63f6fd7cb5bacdea7cc23b22f2935273c0d087bc2d"],
  ["os/chat-vfx.js",12743,"49084048263ddd6b9934935eb7bc7c4d5f3d9473258d097022037aa30a31da77"],
  ["os/chat-visit.css",10857,"ad9fa8ab7f3d0b19b7a03a4419adcadb8f51e5c9887ec80ab1d732e6e18669c0"],
  ["os/chat-visit.js",10588,"45ee16580d182ab94cfdbfb08df94cf1fbf04a0fb54b9ffc04aa659ff9818bd9"],
  ["os/douyin-together.js",66007,"9edf63bed31da294fb65b5ec99d814541e86d5349f29ef8cda2d6c80ceb138b2"],
  ["os/emoji-art.js",22499,"fb649d44e447f38262eb1a83f5bbe320363d8831bd597fb612156db5d76ffae3"],
  ["os/emoji.js",32106,"daa44511c7e5def44a62c55523c1aabbf6b49f821d0c2f30ea90bba9847b8257"],
  ["os/friends.js",31957,"61ce75bd9e6b0074f2ceab816e080a6d0489809d0078d181762609958f4b5e4d"],
  ["os/ja-reading.js",3986,"c91e0d0f036eee1abdb99f2b971a568c04b47298a1cb43a446a4d268b9ea7bc6"],
  ["os/ledger-agent.js",33003,"1b4792d0dd2c3d5d255310bfde59e76a606de24ca43e5deff85a6fa6caeb7e1c"],
  ["os/lumina/lumina-icon-256.webp",5460,"f23783f5fa8c5e4da560f205279333c6a21c95a085f1c9ceda223cdb3cf9a005"],
  ["os/me-avatar.js",12248,"021beedace54cfceb8724993600d8e24f4c6edddab5dd0f18240be268a0c0563"],
  ["os/meituan-agent.js",27817,"f74c6b50b763a25c59e23adaa7a8a270ad88d46313edf508d48db05bc0450eda"],
  ["os/pet.js",46823,"8f1c7906d86080394848b23fa505f0bfd6abd9c00b71ef41f9f386897aed5c4e"],
  ["os/pinch-view.js",11840,"addbd8dda3e2bef5fc0921c0d3b91975fcf2a5db9bc506d048e7491f205ed491"],
  ["os/screen-chat.js",2996,"041455ac68fb97b9d7f065b553760f057898461734dd13f7617a437a61631d39"],
  ["os/shop-agent.js",38485,"98c5182841357a12532e5e4efe4913a32eb0566e0c221c83ec2296eff936114f"],
  ["os/snoop.js",29464,"aa2bcf058c929b2603035193d6d5e4c68c652e1ef64f2cbca8991510b2220e3e"],
  ["os/stk-plus.js",80494,"902387fecc4a2ac7cc7e906f3671e2ce4903749662cc63a6b65ec6fae650f00b"],
  ["os/together.js",12701,"5464155e7a876a55a8ce581274008837a9b6c8428deabf395675068d7d85e90f"],
  ["os/vn.js",233590,"753808926a881bf1cef0b291faa94aac0ab7e645b9a13ebc31738f96704bb3d2"],
  ["os/write-style.css",6704,"de31b313f4910afcfb2801291c6edc3f6a70204b997449248ebfa0c9a6ebf918"],
  ["os/write-style.js",33503,"63520a640e53e8ee143da5c7609ff96c0edcbf6d2d12234f5d1a6082e654307f"],
  ["os/wx-liquid.css",16080,"25618e79e6a05dfaa904e1b5afcc7ef85876f53726ccfdc88a31ee680917ab7e"],
  ["os/wx-liquid.js",39417,"8fad54f742e47ce105f45db2e9e822841169dbb7b98d8f8c4737ed0296fcbac9"],
  ["os/wx-manage.js",26231,"582187f13f5917cc5d040d9e73ceb0c0247a4a8a9bd6e28e82254500cabcb8c9"],
  ["os/wx-themes.js",64544,"8bd5d2caa466680dbd72c462911bce293aabfdd3956224da10828498edcd7f39"],
  ["os/wx.css",46787,"dee5afb1ae007ee0ac5373485c64e242d7f6ed6618fde8c2b8dd321100be305b"],
  ["os/wx.js",92873,"28e858e386c94331874df54b4fc55dc9c8cfde2e508c474f7f88260f0dea248b"],
  ["neon-galgame.css",7762,"da2c81878d676dfcdfafbdb99fd6339a4d2968a9b478d1ae606d4b7f123f2523"],
  ["neon-galgame.js",12527,"9e6d9c03843018e2346300cca5079cc85fadd04cd63e0cfad63e03c85521aa7f"],
  ["neon-iso25d.css",2888,"b547a98c89b1c8668c7947e5c83a1c84289fc8b6c95e295ff2ef8891fda82e91"],
  ["neon-iso25d.js",17976,"81dd35ccd3eb4a3ccc96ce53077fc2baaa0d35c226bff8d03d029160c9001073"],
  ["neon-rpg.css",13234,"b7b5bc8664970f49c0aaa9a588e0b30e3caee06b8866c9957cb3982b4c3b171e"],
  ["neon-rpg.js",39640,"6c424e4a2b8424228a50cc37028c15ba4fcf34bc9a31cb7809819471ca9e8d15"],
  ["neon-upgrade.css",20280,"5cdca4a921385dd1865eddfe700d2161dc860aab55d28071dff1e5e39170993b"],
  ["neon-upgrade.js",4520,"6de70933e470f699a95057fda1ce884cb07616ccaac7c486a54e0e80bab87f99"],
  ["theme-studio/bootstrap.mjs",4619,"cffd775caec67ffe608888c6182addf981c3b0514811a83b031373783c563775"],
  ["yowen-id.css",14534,"b7512f3d71f07390e86cf542231d23eeb597f04e5f7691028d3986056b730947"],
  ["yw-ads-config.js",1345,"74ba7dae917ce270da98865343df57954b9068c8b8907ffef6d39fd127a1347e"],
  ["yw-ads.js",11948,"c70ffddcb96fbee2bac66bc634ec809f9622b46b015bf8c08aac25a4fd8209a3"],
  ["yw-city3d-guard.js",7872,"cf482260eeb951cdddbf7728a551f664f02a7663968f75ab53f7d71fd0641b39"],
  ["yw-closet.css",9342,"18bc273d08e60e588949c8563a13ee856892d4a50ad90d28fc9ce2c617b9db99"],
  ["yw-closet.js",20237,"7d2852e32ef9cad8a774176cba2338f67141d9b017069f37df1cdd5edc9a5f6c"],
  ["yw-cohab.css",43213,"39f7188af56e758aae8c7a8ec66d8faf3fb75b2497483b76c07e0c1baf710955"],
  ["yw-cohab.js",52979,"f65190e2d2b3ed49585efab66e57696ee890d1679cbe4b63b2578d9341a54317"],
  ["yw-cover-api.js",3344,"fb875dff272a1dc80a9d645974f1173aea6ecdccd16da2ed804a9ef23355e800"],
  ["yw-diag.js",10252,"f2f3b013cb16843921d14023b5e2183f3aca0ac79c1e43194a90e0b18fc8a612"],
  ["yw-discover.css",1202,"9513b1a83dd0f56e84b9fc2c09373752830f7ae0a22df372a678c323d38bdcbf"],
  ["yw-discover.js",3520,"8186ad90b5962b25ab5d0cb806e4ece6080e7612b5ec0e54ec63918928313a99"],
  ["yw-gift.js",10213,"ecc706ca5ad1ba61d14e829a5e44c26faeae5425be0539fb7edf31e589946be5"],
  ["yw-listen-log.js",7978,"5f85277a4b0b7c8596e17be7053444d362a2843da19e7e3e711a7e17fa10bd4f"],
  ["yw-moss-live.js",30065,"4cf0ba785d96b8b36a4bfdb38ed862008c1770743dab0b692863cbce1f5b8b7c"],
  ["yw-music-account.js",6355,"afedc9e39dcc49c32b878faefe5af3a459eba9e2ec3b920b5a64275612c2ef8b"],
  ["yw-music-companion.css",3882,"e2c9e388fd957db039efdc4115a839eebff28256c3ef62c4e18b462ba78000ea"],
  ["yw-music-companion.js",17462,"f1b9c8ed9c27f40fdbfc261c22f99173e2fafcef7647f016cf6c1920f3c3f19a"],
  ["yw-music-core.js",5061,"b73eb362ac69115638f769567099205cfbf5749c53a834098a1f6541cfbe4d99"],
  ["yw-native.css",482,"2c6c5ae7419fbbf668ea8281de73ba2431703312925ea2da7caa47aab66c7e53"],
  ["yw-ncm.js",7261,"a869b8a6afeadca07fade9aab665a0213b9a7ccd4390c6c00692586ad2709b01"],
  ["yw-notice.js",25757,"1a6b673ec70c3a7504dac788d1c4a70b056206d02410adcb7de37662851fc2e8"],
  ["yw-pcstudio.js",97388,"90200b85dbbc22d3a2a6bddca3e543d8475621c6248d1f5b3ed9463f9640667d"],
  ["yw-profile-sync.js",5025,"c06cb73eb58c9e90e550d47d1245401308483ee0a9e0b8b79ca6ab597eba1dc4"],
  ["yw-share.js",8317,"92d37662371043192c210fa7139a22d9a519f9f0dc4b148b413c6354299dc0f1"],
  ["yw-theme-tokens.css",32550,"212dac55da91e0d2647d1fa804fef30cfad17f8482356532a09974f1a0916892"],
  ["yw-timelab.js",69220,"4f5e8cd26e6884e5486464544c42ec6802fbd1bf0f43f0ee67a7e4acf40883b4"],
  ["yw-tutorial.css",15968,"6e0550d0d416f0b816cbfde3eb4ee27886c82720866f6a88e5da78d524905fa4"],
  ["yw-tutorial.js",41761,"67a4a321adda251d0ba45194277f59676115d6e2f71e7523bada5d6a764a43ff"],
  ["yw-vfx.js",23465,"6d5f0df8fccae0735f57fb29ec8d0b4681b6a98a24a48664e8c6d7080ec1ae38"],
  ["yw-visit.js",5246,"6d5a1f443403adf0e1134d3985600707b960ea7d277afd0e3cece24bd39c1d4e"],
  ["yw-visual.css",9338,"c1b7dcecb34cc90586de8677b69c683731f33a9565d6a29be07e27a58007843f"],
  ["yw-websearch.js",6177,"c5f14418adecf232aa90f572a9385e0a9723ed71c843ff6388a15abb1c3360dc"]
]; // startup copies
const cacheableAsset = (url) => KEEP.test(url.pathname) || IN_SHELL.has(url.href) || LIGHTS.has(url.href);
const ROOT_DOC = new URL("index.html", SCOPE).href;
const CORE_APP = new URL("index.app.js", SCOPE).href;
// 已經能離線讀取對話的使用者，換版前先確認啟動、身分與聊天的必要資源。
// 其餘頁面仍交給 yw-warm。首次安裝只取小型離線頁，不和開機競爭。
const REOPEN = [
  ...SETTINGS_BUNDLE, ...PRIVACY_BUNDLE, "os/phone-theme.css", "os/nocturne-widget.js", "os/agenda-widget.js", "os/weather-bottle/home-widget.js", "os/ost.js",
  "yw-locate.js", "os/locate-panel.js", "yw-percept-collect.js", "yw-device-android.js", "yw-device-ios.js", "yw-device-iphone.js",
  "os/island.css", "os/island.js", "os/island-skins.js", "os/call-pill.js", "os/app-switcher.js", "os/notify-center.js", "os/music-mini.js",
  "os/chat-hud.js", "os/chat-hud-ui.js", "os/chat-hud.css", "os/chat-tools.js", "os/chat-tools-ui.js", "os/chat-tools.css",
  "index.html", "index.app.js", "index.app.css", "yw-sqlite.wasm", "yw-save-worker.js", "offline.html",
  // 已儲存的鬧鐘由主程式檢查，即使這台裝置從沒開過時鐘也要能執行。
  "yw-ring.js", "yw-phone-tools.js", "os/remote-link.js", "os/phone-agent.js", "os/phone-agent-page.js", "os/dream-store.js",
  "os/mcp-agent.js", ...FLOW_COMMON,
  "os/mcp-vault.js", "os/mcp.js", "os/link-api.js", "os/link-guests.js",
  "yw-idn.js", "yw-lock.js", "yw-composer.js", "yw-cloud-save.js", "yw-cloud-choice.mjs", "yw-cloud-merge.mjs", "yw-cloud-text.mjs", "yw-cloud-memory.mjs", "yw-cloud-library.mjs", "yw-cloud-boards.mjs", "yw-cloud-board-view.mjs", "os/shared/widget-labels.mjs", "yw-cloud-notes.mjs", "os/notes/book.mjs", "os/shared/markup.mjs", "yw-chat-sync.js", "yw-relay.js",
  "yw-cohab-core.js", "yw-cohab-api.js", "yw-music-api.js", "yw-angel.js", "yw-angel-room.js", "yw-taphone.js", "yw-living-soul.js", "yw-events.js", "yw-todo.js", "yw-files.js", "yw-stage.js", "yw-widgets.js", "yw-voyage.js", "yw-sdk.js", "yw-extensions.js", "yw-shadow.js", "yw-nl.js", "yw-tone.js",
  "yw-device.js", "yw-device-web.js", "yw-native-runtime.js", "os/moments-stories.js", "os/moments-feed.js",
  "os/group-turns.mjs", "os/sticker-names.mjs", "os/world-engine.js", "os/chat-search-index.mjs",
  "os/chat-plus.js", "os/chat-plus.css", "os/chat-pics.js", "os/chat-pics.css", "os/voice-stream.js", "os/statusbar.js", "os/ime/ime.js",
  "yw-mind.js", "yw-memfile.js", "yw-chapters.js", "yw-clip.js", "yw-pay-ask.js", "yw-persona.js", "yw-percept.js", "yw-official.js", "yw-cores.js", "yw-len.js",
  "yowen-id.js", "yowen-auth-config.js", "yowen-supabase.js", "vendor/supabase-js.2.119.2.js",
  "warmth-os.js", "warmth-os.css", "os/Home.dc.html", "os/Main.dc.html", "os/bridge.js", "os/bridge.css",
  "os/lib/react.production.min.js", "os/lib/react-dom.production.min.js", "os/lib/dc-runtime.js",
  "os/skin/kit.css", "os/skin/Home.css", "os/skin/Main.css", "os/icons.js", "os/adapters.js", "os/i18n.js",
  "os/vecmem.js", "os/home-chat.js", "os/home-library.js", "os/finder/panel.mjs", "os/finder/catalog.mjs", "os/home-sticky.js", "os/tone-text.js", "os/chat-search.js", "os/chat-scroll.js", "os/chat-reveal.js", "os/chat-err.js",
  "os/language-prefs.js", "os/chat-styles.js", "os/chat-styles.css", "os/chat-locale.css",
  "os/chat-look.js", "os/chat-cover.js", "os/chat-glass.js", "os/chat-prose.js", "os/chat-look.css", "os/character-theme.js", "os/character-theme.css", "os/wall-lib.js", "os/chat-err.css",
  "os/chat-live.css", "os/chat-live.js", "os/chat-memfile.css", "os/chat-memfile.js", "os/chat-clip.js", "os/chat-ops.js", "os/chat-ops.css", "os/chat-menu.js", "os/chat-menu.css",
  "os/chat-styles-art.css", "os/chat-taisho.css", "os/chat-taisho.js", "os/skin/aero.css", "os/skin/motion.js"
].map(p => new URL(p, SCOPE).href);
// A failed upgrade may already have downloaded the large public bundle.
// A separate URL keeps it out of normal lookups, including older workers'
// cross-cache fallbacks. This is a validator candidate, never a direct hit.
const RETRY_CACHE="yw-update-core-v1:"+new URL(SCOPE).pathname;
const RETRY_URL=new URL(".update/"+encodeURIComponent(VERSION)+"/index.app.js",SCOPE).href;
// A proxy can return an error document with status 200. Reject it on
// both the installer and the ordinary refresh path before any cache write.
function validBody(url,file) {
  const path=new URL(url).pathname;
  if (!/\.(?:m?js|css|wasm|html)$/i.test(path)) return true;
  const type=(file.headers.get("Content-Type")||"").split(";",1)[0].trim().toLowerCase();
  if (file.body===null || file.headers.has("Content-Range") ||
      file.headers.has("Content-Length") && !(Number(file.headers.get("Content-Length"))>0)) return false;
  if (/\.m?js$/i.test(path)) return /^(?:text|application)\/(?:x-)?(?:java|ecma)script$/.test(type);
  if (/\.html$/i.test(path)) return type==="text/html";
  if (/\.css$/i.test(path)) return type==="text/css";
  return type==="application/wasm";
}
function reusableCore(file) {
  if (!file || file.url!==CORE_APP || file.status!==200 || file.type!=="basic" || file.redirected ||
      !mayStore(file) || !validBody(CORE_APP,file)) return false;
  const vary=file.headers.get("Vary")||"", tag=file.headers.get("ETag")||"";
  return (!vary || vary.trim().toLowerCase()==="accept-encoding") &&
    /^(?:W\/)?"[!#-~]{1,250}"$/.test(tag) && +(file.headers.get("Content-Length")||0)<=24*1024*1024;
}
async function clearRetry() {
  try { await caches.delete(RETRY_CACHE); } catch { /* optional */ }
}
async function retryCore(names,cache) {
  // Power loss may have left a complete response, but no index.html.
  if (names.includes(SHELL)) {
    try {
      const file=await cache.match(CORE_APP,{ignoreVary:true});
      if (reusableCore(file)) {
        if (names.includes(RETRY_CACHE)) await clearRetry();
        return {file,fromSlot:false};
      }
    } catch {}
  }
  if (names.includes(RETRY_CACHE)) {
    try {
      const retry=await caches.open(RETRY_CACHE);
      const file=await retry.match(RETRY_URL,{ignoreVary:true});
      if (reusableCore(file)) return {file,fromSlot:true};
    } catch {}
    await clearRetry();
  }
  return null;
}
async function rememberCore(cache) {
  try {
    const file=await cache.match(CORE_APP,{ignoreVary:true});
    if (!reusableCore(file)) return;
    checkedAt=0;
    if (await lowSpace()) { await clearRetry(); return; }
    const retry=await caches.open(RETRY_CACHE);
    await retry.put(RETRY_URL,file);
  } catch { /* a failed optional copy cannot block rollback */ }
}
async function installShell() {
  // 異常中斷的下載可能比仍在使用的版本更新。不能讓空的暫存區
  // 掩蓋已安裝的完整版本，也不能把快取查詢錯誤當作首次安裝。
  const names = await caches.keys();
  let previous = null, prior = null;
  for (const name of names.slice().reverse()) {
    if (!name.startsWith("yw-shell-") || name === SHELL) continue;
    const candidate = await caches.open(name);
    if (!await candidate.match(CORE_APP, {ignoreVary:true}) || !await candidate.match(ROOT_DOC, {ignoreVary:true})) continue;
    previous = name; prior = candidate;
    break;
  }
  if (!prior) {
    // A redirected or private response must not become the fallback.
    // A stalled optional page must not hold up the first installation.
    const control=new AbortController();
    const timeout=setTimeout(()=>control.abort(),6000);
    try {
      const fallback=await fetch(OFFLINE_URL,{cache:"no-cache",credentials:"same-origin",signal:control.signal});
      if (fallback.type==="basic" && sharedFile(OFFLINE_URL,fallback)) {
        await (await caches.open(SHELL)).put(OFFLINE_URL,fallback);
      }
    } catch { /* fetch it again during a later warm-up */ }
    finally { clearTimeout(timeout); }
    return;
  }
  // 先前的網路優先版本仍可使用，下一次更新檢查再試。不能為了安裝新程式
  // 擠掉本機資料，也不在省流量模式下主動下載主程式。
  if (self.navigator?.connection?.saveData) throw Error("Offline update deferred");
  if (await lowSpace()) {
    if (names.includes(RETRY_CACHE)) await clearRetry();
    throw Error("Offline update deferred");
  }
  // 舊版的入口可能仍放在一般頁面快取。沒有快取的應用不增加換版流量。
  const pages = previous.replace(/^yw-shell-/, "yw-pages-");
  const priorPages = names.includes(pages) ? await caches.open(pages) : null;
  const selected = new Set(REOPEN);
  for (const bundle of APP_REOPEN) {
    const entry = new URL(bundle[0], SCOPE).href;
    if (await previousFile(entry,true)) {
      for (const path of bundle) selected.add(new URL(path, SCOPE).href);
    }
  }
  // 僅核對這一版明列的公開檔案。一般頁面快取可能留有先前按需
  // 下載的題庫。不可列舉或搬移私人、帶憑證或已失效的頁面。
  // page() 將含角色參數的導覽存到不含參數的鍵。只用這種回應判斷
  // 是否開過應用，不得沿用它的正文、網址或驗證標記來更新公開檔案。
  async function previousFile(url, entryOnly = false) {
    const checked = file => file?.type === "basic" &&
      (file.url === url || entryOnly && file.url?.startsWith(url+"?")) && sharedFile(url, file);
    return checked(await prior.match(url, {ignoreVary:true})) ||
      checked(await priorPages?.match(url, {ignoreVary:true})) || null;
  }
  const layoutPins = new Map(CHAT_STYLE_COPIES.map(row=>[new URL(row[0], SCOPE).href,row]));
  const entries = new Map(await Promise.all([...LAZY_REOPEN,...CHAT_STYLE_COPIES].map(async ([path]) => {
    const url = new URL(path, SCOPE).href;
    return [url, await previousFile(url)];
  })));
  // Keep only the files already present on this device. A shared
  // stylesheet does not mean all of its day/night images were cached.
  for (const url of layoutPins.keys()) if (entries.get(url)) selected.add(url);
  for (const bundle of LAZY_REOPEN) {
    if (!entries.get(new URL(bundle[0], SCOPE).href)) continue;
    for (const path of bundle) selected.add(new URL(path, SCOPE).href);
  }
  // 最後才寫入經過驗證的入口。程序突然中止時，下一次安裝仍可
  // 辨認完整的舊版，不會把下載到一半的這一版當作換版來源。
  const required = [...selected].filter(url => url !== ROOT_DOC);
  const cache = await caches.open(SHELL);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  const retry=await retryCore(names,cache);
  const checked=[];
  let index = 0, saveCore = false;
  const voiceUrl=new URL(VOICE_OUTPUT,SCOPE).href;
  const voicePin=VERSION===STARTUP_VERSION && self.crypto?.subtle &&
    STARTUP_COPIES.find(row=>row[0]===VOICE_OUTPUT);
  async function download(url) {
    const style=layoutPins.get(url);
    if (style && VERSION===STARTUP_VERSION && self.crypto?.subtle) {
      const pair=await resolvePinnedFile(style,key=>entries.get(key),controller.signal);
      if (!pair || controller.signal.aborted) throw Error("Offline chat layout incomplete");
      await cache.put(...pair);
      return;
    }
    const lesson=ACADEMY_PINS.get(url);
    if (lesson) {
      const pair=await resolvePinnedFile(lesson,previousFile,controller.signal);
      if (!pair || controller.signal.aborted) throw Error("Incomplete academy course");
      await cache.put(...pair);
      return;
    }
    if (url===voiceUrl && voicePin) {
      // 若舊版程式完全相同，連驗證請求也不必送。內容有變時，
      // 只有本版雜湊相符的公開副本才可加入即將啟用的快取。
      const pair=await resolvePinnedFile(voicePin,previousFile,controller.signal);
      if (!pair || controller.signal.aborted) throw Error("Offline voice update incomplete");
      await cache.put(...pair);
      return;
    }
    const resume=url===CORE_APP && retry;
    const hit=resume?.file || (entries.has(url) ? entries.get(url) : await previousFile(url));
    const headers = hit ? cond(hit) : {};
    const res = await fetch(url, {headers, cache:"no-cache", credentials:"same-origin", signal:controller.signal});
    if (res.status===304) {
      if (!mayStore(res)) throw Error("Non-public revalidation");
      // 伺服器回覆「未修改」時，只能沿用本次實際核對的公開檔案。
      if (!revalidated(headers, res, !!resume)) {
        if (resume) await clearRetry();
        throw Error("Unexpected offline validator");
      }
    }
    const file = res.status === 304 ? hit : res;
    if (file.status !== 200 || file.type !== "basic" || file.redirected || !mayStore(file)) throw Error("Offline update incomplete");
    if (!validBody(url,file)) throw Error("Unexpected offline resource type");
    if (url === ROOT_DOC && !(await file.clone().text()).includes('name="yw-build" content="' + VERSION + '"')) throw Error("Offline build mismatch");
    await cache.put(url, file);
    if (res.status===304 && !fresh(file,WARM_AGE)) await noteChecked(checked,WARM_LIST.indexOf(url),url,hit,res);
    if (url===CORE_APP) saveCore=res.status===200 || (resume && !resume.fromSlot);
  }
  async function stage() {
    while (!controller.signal.aborted && index < required.length) {
      await download(required[index++]);
    }
  }
  const jobs=[stage(),stage(),stage(),stage()];
  try {
    await Promise.all(jobs);
    if (!controller.signal.aborted) await download(ROOT_DOC);
    if (controller.signal.aborted) throw Error("Offline update timed out");
  } catch (e) {
    controller.abort();
    // Close all writers before checking for a fully committed response.
    await Promise.allSettled(jobs);
    if (saveCore) await rememberCore(cache);
    await caches.delete(SHELL).catch(() => {});
    throw e;
  } finally { clearTimeout(timer); }
  if (checked.length) await storeChecks(checked);
  // 入口與必要程式都已提交。選用資源缺漏或讀寫失敗不會讓離線聊天回退。
  await carryPublic(previousFile,selected).catch(()=>{});
}

// Only exact, public resources listed by this release can be copied. Read
// decoded bytes (compressed Content-Length may differ) with a per-file cap.
async function pinnedFile([path,size,digest], read, signal) {
  const url=new URL(path,SCOPE).href;
  const file=await read(url);
  if (signal.aborted || file?.type!=="basic" || file.url!==url || !sharedFile(url,file) ||
      !variesByEncoding(file) || file.headers.has("Content-Range")) return;
  const mime=(file.headers.get("Content-Type")||"").split(";",1)[0].trim().toLowerCase();
  if ((path.endsWith(".webp") && mime!=="image/webp") || (path.endsWith(".png") && mime!=="image/png") ||
      (path.endsWith(".json") && ((path!=="os/tutorial.json" && !ACADEMY_LESSONS.has(path)) || mime!=="application/json")) ||
      (path.endsWith(".woff2") && mime!=="font/woff2" && mime!=="application/font-woff2")) return;
  if (!file.headers.has("Content-Encoding") && file.headers.has("Content-Length") &&
      Number(file.headers.get("Content-Length"))!==size) return;
  const body=file.clone().body;
  if (!body) return;
  const stream=body.getReader(), data=new Uint8Array(size);
  const cancel=()=>stream.cancel().catch(()=>{});
  signal.addEventListener("abort",cancel,{once:true});
  let offset=0;
  try {
    for (;;) {
      const {value,done}=await stream.read();
      if (done) break;
      if (offset+value.byteLength>size) { cancel();return; }
      data.set(value,offset);
      offset+=value.byteLength;
    }
  } finally { signal.removeEventListener("abort",cancel); }
  if (signal.aborted || offset!==size) return;
  const hash=await self.crypto.subtle.digest("SHA-256",data);
  if (Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,"0")).join("")===digest) return [url,file];
}
// Only for named dependencies of a previously cached entry. Reuse the same
// body, URL, privacy and digest checks for the stored and fetched response.
async function resolvePinnedFile(row,read,signal) {
  const pair=await pinnedFile(row,read,signal);
  if (pair || signal.aborted || self.navigator?.onLine===false || self.navigator?.connection?.saveData) return pair;
  return pinnedFile(row,key=>fetch(key,{cache:"no-cache",credentials:"omit",redirect:"error",signal}),signal);
}
async function copyIfPresent(read,signal) {
  const images=PUBLIC_COPIES.filter(row=>!row[3]);
  const group=PUBLIC_COPIES.filter(row=>row[3]==="weather");
  const pick=row=>pinnedFile(row,read,signal).catch(()=>null);
  // Check the weather entry before loading the shared 3D library. Publish
  // the entry last so a missing dependency is fetched again on demand.
  const entry=await pick(group.pop());
  if (entry && !signal.aborted) {
    const deps=await Promise.all(group.map(pick));
    if (!signal.aborted && deps.every(Boolean)) {
      try {
        const cache=await pagesCache();
        for (const pair of [...deps,entry]) {
          if (signal.aborted) return;
          await cache.put(...pair);
        }
      } catch { /* 下次打開天氣瓶時再載入 */ }
    }
  }
  let i=0;
  async function copy() {
    while (!signal.aborted && i<images.length) {
      const pair=await pick(images[i++]);
      if (pair && !signal.aborted) {
        try {
          const cache=await pagesCache();
          if (!signal.aborted) await cache.put(...pair);
        } catch { /* 下次有需要時再載入 */ }
      }
    }
  }
  await Promise.all([copy(),copy()]);
}
// These files are part of the normal public warm-up. Keep them in the
// shell so warm() and versioned offline lookups see the verified bodies.
// Nothing optional may replace a required file that was just installed.
async function copyStartup(read,selected,signal) {
  if (VERSION!==STARTUP_VERSION) return;
  const allowed=new Set(WARM_LIST);
  const cache=await shellCache();
  // Older workers did not preload three small scripts loaded by the
  // character card. Only request a missing one if the card itself matched.
  // Do not fetch profile data, or let a slow connection gate the update.
  const profiles=new Map(STARTUP_COPIES.filter(([path])=>PROFILE_SCRIPTS.includes(path)).map(row=>[row[0],row]));
  async function profile(path) {
    const row=profiles.get(path);
    if (!row || signal.aborted) return;
    const url=new URL(path,SCOPE).href;
    if (selected.has(url) || !allowed.has(url)) return;
    const pair=await resolvePinnedFile(row,read,signal);
    if (pair && !signal.aborted) await cache.put(...pair);
  }
  let index=0;
  async function one() {
    while (!signal.aborted && index<STARTUP_COPIES.length) {
      const row=STARTUP_COPIES[index++];
      const url=new URL(row[0],SCOPE).href;
      if (selected.has(url) || !allowed.has(url) || profiles.has(row[0])) continue;
      try {
        const pair=await pinnedFile(row,read,signal);
        if (!pair || signal.aborted) continue;
        await cache.put(...pair);
        if (row[0]==="os/char-plus.js" && !signal.aborted) await Promise.allSettled(PROFILE_SCRIPTS.map(profile));
      } catch { /* Leave it for the regular online warm-up. */ }
    }
  }
  await Promise.all([one(),one(),one()]);
}
async function carryPublic(read,selected) {
  if (!self.crypto?.subtle) return;
  // Do not keep the user on an outdated release for an optional local read.
  const control=new AbortController();
  let timer;
  const expire=new Promise(resolve=>{
    timer=setTimeout(()=>{control.abort();resolve();},1500);
  });
  async function carry() {
    const signal=control.signal;
    if (await lowSpace() || signal.aborted) return;
    await Promise.allSettled([copyIfPresent(read,signal),copyStartup(read,selected,signal)]);
  }
  try { await Promise.race([carry(),expire]); }
  finally { clearTimeout(timer); }
}

self.addEventListener("install", (event) => {
  event.waitUntil(installShell().then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => event.waitUntil((async () => {
  try {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => /^yw-(offline|shell|pages)-/.test(k) && k !== SHELL && k !== PAGES).map((k) => caches.delete(k)));
  } catch { /* 略過 */ }
  await clearRetry();
  // 以前開過 navigation preload；現在頁面都由下面自己跟伺服器確認，留著會讓同一頁多下載一次
  try { if (self.registration.navigationPreload) await self.registration.navigationPreload.disable(); } catch { /* 略過 */ }
  await self.clients.claim();
})()));

// 頁面閒下來時（外殼載好一陣子之後、開場頁的音樂下載完之後）叫一次：把外殼整批存起來，下次沒網路也打得開
let warming = null, tight = false, checkedAt = 0, checking;
// 同時下載多個檔案時共用一次估算；即使沒跑過預載，也要保留聊天資料的空間。
async function lowSpace() {
  if (checking) return checking;
  if (checkedAt && Date.now() - checkedAt < 30000) return tight;
  checking = (async () => {
    try {
      const est = await self.navigator?.storage?.estimate?.();
      tight = !!(est && est.quota && est.usage >= est.quota * 0.8);
    } catch { /* 無法讀取時沿用上次結果 */ }
    checkedAt = Date.now();
    return tight;
  })().finally(() => { checking = null; });
  return checking;
}
// Cache Storage is shared by all profiles on this origin. A Vary rule
// for account data must survive our ignoreVary lookups for static files.
function mayStore(res) {
  return !/\b(?:no-store|private)\b/i.test(res.headers.get("Cache-Control")||"") &&
    !/(?:^|,)\s*(?:\*|cookie|authorization|proxy-authorization|x-api-key|x-goog-api-key)\s*(?:,|$)/i.test(res.headers.get("Vary")||"");
}
function sharedFile(url,file) {
  if (file?.url?.includes("?") && credentialed({},new URL(file.url))) return null;
  return file?.status===200 && !file.redirected && mayStore(file) && validBody(url,file) ? file : null;
}
function credentialed(req,url) {
  if (req.headers?.has("authorization") || req.headers?.has("x-api-key") || req.headers?.has("x-goog-api-key")) return true;
  if (url.search) for (const key of url.searchParams.keys()) {
    if (/^(?:(?:access|refresh|id)[_-]?token|token|(?:api[_-]?)?key|authorization|sig(?:nature)?|x-amz-signature|x-goog-signature)$/i.test(key)) return true;
  }
  return false;
}
const inflight = new Map();   // yw-warm 正在下載的：頁面剛好也要同一個檔案時，等它，不重複下載
// Ask the active worker, never an older worker or a partially installed one.
// Return a boolean for this fixed list only, without probing user-provided URLs.
async function shortcutsReady() {
  const ready=await Promise.all(SHORTCUTS_FILES.map(async path=>{
    const url=new URL(path,SCOPE).href;
    const file=await lookup(url);
    return file?.type==="basic" && (file.url===url ||
      (path===SHORTCUTS_BUNDLE[0] && file.url.startsWith(url+"?")));
  }));
  return ready.every(Boolean);
}
// Prepare the SDK frames for first launch, including when the player
// has never opened. A client cannot choose URLs, headers or cache keys.
// Keep verified progress on interruption. Ordinary warmup excludes SDK.
let playerJob;
async function preparePlayer() {
  if (VERSION!==STARTUP_VERSION || !SDK_PLAYER_COPIES.length) return false;
  const stop=new AbortController(), {signal}=stop;
  const guard=setTimeout(()=>stop.abort(),12000);
  try {
    const cache=await shellCache();
    const read=url=>cache.match(url,{ignoreVary:true});
    const mayFetch=self.navigator?.onLine!==false&&!self.navigator?.connection?.saveData&&!await lowSpace();
    let cursor=0,ready=0;
    async function copy(){
      while(!signal.aborted && cursor<SDK_PLAYER_COPIES.length) {
        const row=SDK_PLAYER_COPIES[cursor++];
        try {
          const hit=await pinnedFile(row,read,signal);
          if (hit) { ready++;continue; }
          if (!mayFetch || signal.aborted)continue;
          const pair=await resolvePinnedFile(row,async()=>null,signal);
          if (!pair||signal.aborted)continue;
          await cache.put(...pair);
          ready++;
        }catch{ /* A later attempt will fetch only the missing files. */ }
      }
    }
    await Promise.all([copy(),copy(),copy()]);
    return !signal.aborted && ready===SDK_PLAYER_COPIES.length;
  }finally{clearTimeout(guard);}
}
self.addEventListener("message", (event) => {
  const d = event.data;
  if (d?.type==="yw-sdk-offline") {
    const port=event.ports?.[0];
    if (!port)return;
    const client=event.source;
    const ok=client?.type==="window" && client.url?.split(/[?#]/,1)[0]===new URL("os/Developer.html",SCOPE).href &&
      d.build===VERSION && Object.keys(d).length===2;
    if (!ok){port.postMessage(false);port.close();return;}
    if (!playerJob) playerJob=preparePlayer().catch(()=>false).finally(()=>{playerJob=null;});
    event.waitUntil(playerJob.then(ready=>{
      try{port.postMessage(ready);}finally{port.close();}
    }));
    return;
  }
  if (d?.type==="yw-shortcuts-ready") {
    const port=event.ports?.[0];
    if (port) event.waitUntil(shortcutsReady().catch(()=>false).then(ok=>{
      try { port.postMessage(ok); } finally { port.close(); }
    }));
    return;
  }
  if (!d || d.type !== "yw-warm") return;
  if (!warming) warming = warm().finally(() => { warming = null; });
  event.waitUntil(warming);
});
// A 304 keeps the body, URL and server Date of the original Response.
// Keep successful checks separately so a worker restart doesn't queue the
// same background requests. Never consult this hint on a foreground fetch,
// on a missing file, or instead of checking a new release during install.
const WARM_AGE=60*60*1000;
const WARM_META="yw-checked-v1:"+new URL(SCOPE).pathname;
const WARM_KEY=new URL(".update/checked-v1",SCOPE).href;
function validCheck(entry) {
  return Array.isArray(entry) && entry.length===2 && Number.isSafeInteger(entry[0]) &&
    typeof entry[1]==="string" && /^[0-9a-f]{64}$/.test(entry[1]);
}
async function readChecks() {
  try {
    const stored=await caches.match(WARM_KEY,{cacheName:WARM_META});
    if (stored) {
      const data=await stored.json();
      if (data?.version===VERSION && Array.isArray(data.items) && data.items.length<=WARM_LIST.length) {
        return data.items.map(entry=>validCheck(entry) ? entry : null);
      }
    }
  } catch { /* No readable metadata: just validate normally. */ }
  return [];
}
async function storeChecks(items) {
  try {
    const cache=await caches.open(WARM_META);
    await cache.put(WARM_KEY,new Response(JSON.stringify({version:VERSION,items}),{
      headers:{"Content-Type":"application/json"}
    }));
  } catch { /* Optional state cannot block a successful update. */ }
}
const variesByEncoding = res => !res.headers.get("Vary") || res.headers.get("Vary").trim().toLowerCase()==="accept-encoding";
async function warmKey(url,file) {
  if (!file || file.url!==url || file.type!=="basic" || !variesByEncoding(file)) return "";
  const headers=cond(file);
  const validator=headers["If-None-Match"] || headers["If-Modified-Since"];
  if (!validator || validator.length>256) return "";
  try {
    // No user identifiers, raw entity tags, URLs or response bodies are
    // written to the hint. Its array position is in this build's public list.
    const key=JSON.stringify([url,validator,file.headers.get("Last-Modified"),
      file.headers.get("Date"),file.headers.get("Content-Length")]);
    const bytes=await self.crypto.subtle.digest("SHA-256",new TextEncoder().encode(key));
    return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,"0")).join("");
  } catch { return ""; }
}
async function noteChecked(items,index,url,hit,res) {
  if (index<0 || !hit || res.type!=="basic" || res.url!==url || !mayStore(res) || !variesByEncoding(res) ||
      !revalidated(cond(hit),res,false)) return false;
  const key=await warmKey(url,hit);
  if (!key) return false;
  items[index]=[Date.now(),key];
  return true;
}
async function checkedRecently(entry,url,hit) {
  const age=Date.now()-entry[0];
  return age>=0 && age<WARM_AGE && entry[1]===await warmKey(url,hit);
}
async function warm() {
  try {
    const nav = self.navigator, c = nav && nav.connection;
    if (nav?.onLine === false || c?.saveData) return;   // 開了省流量：不預先下載，用過的照樣會存
    if (await lowSpace()) return;   // 空間快滿了：不預先存（聊天資料在 IndexedDB，共用同一份空間，優先留給它）
  } catch { /* 略過 */ }
  const cache = await shellCache();
  const checked=await readChecks();
  let i = 0, stopped = false, changed = false;
  const one = async () => {
    while (!stopped && i < WARM_LIST.length) {
      if (self.navigator?.onLine === false || self.navigator?.connection?.saveData) return;
      const index=i++, url=WARM_LIST[index];
      try {
        const hit = sharedFile(url,await cache.match(url,{ignoreVary:true}));
        if (hit && (fresh(hit,WARM_AGE) || (checked[index] && await checkedRecently(checked[index],url,hit)))) continue;
        if (checked[index]) { checked[index]=null;changed=true; }
        if (stopped || self.navigator?.onLine===false || self.navigator?.connection?.saveData) return;
        if (!hit && url === ROOT_DOC) {   // 這一頁剛從「/」打開（還沒經過這裡）：瀏覽器手上那份就是 index.html，不再下載一次
          const r = await fetch(SCOPE, { cache: "only-if-cached", mode: "same-origin" }).catch(() => null);
          if (r?.type==="basic" && sharedFile(url,r) && fresh(r,FRESH_MS)) { await cache.put(url, r); continue; }
        }
        // One silent connection must not keep all future warm-ups bound
        // to this batch. Stop queuing work on timeout and retain good files.
        const control=new AbortController();
        const expire=()=>{ stopped=true;control.abort(); };
        let timer=setTimeout(expire,15000);
        const options=hit ? {headers:cond(hit)} : {cache:"no-cache"};
        const job=(async()=>{
          const res=await fetch(url,{...options,signal:control.signal});
          clearTimeout(timer);
          if (res.status===304) {
            if (await noteChecked(checked,index,url,hit,res)) changed=true;
            return;
          }
          if (res.status!==200 || res.type!=="basic" || res.redirected || !mayStore(res) || !validBody(url,res)) return;
          timer=setTimeout(expire,120000);
          await cache.put(url,res);
        })();
        inflight.set(url, job);
        try { await job; } finally { clearTimeout(timer);inflight.delete(url); }
      } catch { /* 這一個沒存到：下次再試 */ }
    }
  };
  await Promise.all([one(), one(), one(), one()]);   // 同時最多 4 個，不把網路塞滿
  if (changed) await storeChecks(checked);
}

// ---- 取資料 ----
// 剛發現網站有新版（某一頁問伺服器拿到的是新的那份）：接下來兩分鐘，js／css 也都問過伺服器才用，不會新頁配舊程式
let newAt = 0;
const updating = () => Date.now() - newAt < 120000;
// 存下來的時間（伺服器的 Date）在 ms 之內。裝置時鐘比伺服器慢兩分鐘以上時一律當作不新，照樣去問（不會因為時鐘錯了一直用舊的）
const fresh = (res, ms) => { const d = Date.parse(res.headers.get("Date") || ""), age = Date.now() - d; return d > 0 && age > -120000 && age < ms; };
function cond(hit) {
  const h = {}, et = hit.headers.get("ETag"), lm = hit.headers.get("Last-Modified");
  // Only one actual entity tag can identify this copy. A wildcard or a
  // list would allow a 304 for content we have never received.
  if (et && /^(?:W\/)?"[!#-~\x80-\xff]*"$/.test(et)) h["If-None-Match"] = et;
  else if (lm && Number.isFinite(Date.parse(lm))) h["If-Modified-Since"] = lm;
  return h;
}
function revalidated(sent, res, retry) {
  if (res.redirected) return false;
  const tag = sent["If-None-Match"];
  if (tag) {
    const returned = res.headers.get("ETag");
    return returned === null || returned === tag ||
      (!retry && returned.replace(/^W\//, "") === tag.replace(/^W\//, ""));
  }
  const date = sent["If-Modified-Since"], modified = res.headers.get("Last-Modified");
  return !!date && (modified === null || Date.parse(date) === Date.parse(modified));
}
let shellC = null, pagesC = null;
const shellCache = () => shellC || (shellC = caches.open(SHELL).catch((e) => { shellC = null; throw e; }));
const pagesCache = () => pagesC || (pagesC = caches.open(PAGES).catch((e) => { pagesC = null; throw e; }));
// CacheStorage can briefly return a stale Cache object across a named
// cache replacement. Only retry the exact resource in this active shell.
// Never consult a previous release, a partially downloaded body, arbitrary
// caches on this origin, or content that varies by account.
const restartAssets = new Set(REOPEN);
async function reopenFromShell(key) {
  // A visited app can depend on an optional script that's already in this
  // shell. Retrying that exact read doesn't add any install-time requests.
  const startup=restartAssets.has(key);
  if (!startup && (!IN_SHELL.has(key) || key.includes("?") || !/\.(?:m?js|css|wasm)$/i.test(key))) return null;
  try {
    const entry = await caches.match(key, {cacheName:SHELL, ignoreVary:true});
    if (entry?.url !== key || entry.type !== "basic" || !sharedFile(key,entry)) return null;
    if (!startup && !variesByEncoding(entry)) return null;
    shellC = null;
    return entry;
  } catch { return null; }
}
async function lookup(url) {
  try {
    const opt = { ignoreVary: true };
    const shell=await shellCache();
    const read=async()=>sharedFile(url,await shell.match(url,opt)) ||
      sharedFile(url,await (await pagesCache()).match(url,opt));
    const hit=await read(), job=inflight.get(url);
    // Never queue a foreground read behind a background refresh. A real
    // cache miss can still share a download already in progress.
    if (hit || !job) return hit;
    await job.catch(()=>{});
    return await read();
  } catch { return null; }
}
function useLocal(url) {
  return self.navigator?.onLine===false || inflight.has(url);
}
// Only the wait for response headers on a cache hit is bounded. A larger
// download that has started, or a first visit, keeps its normal lifetime.
async function checkNetwork(input,options,hit) {
  if (!hit) return fetch(input,options);
  const control=new AbortController(), parent=input.signal;
  const abort=()=>control.abort();
  if (parent?.aborted) abort();
  else parent?.addEventListener("abort",abort,{once:true});
  const timer=setTimeout(abort,1500);
  try { return await fetch(input,{...options,signal:control.signal}); }
  finally { clearTimeout(timer);parent?.removeEventListener("abort",abort); }
}
async function keep(url, res) {
  try {
    if (url.startsWith(NO_KEEP) || !mayStore(res) || !validBody(url,res)) return;
    const len = +(res.headers.get("Content-Length") || 0);
    // 未壓縮的主程式已超過 12 MiB。只允許精確的主程式網址例外。
    if (len > (url === CORE_APP ? 24 : 12) * 1024 * 1024) return;
    const shell = IN_SHELL.has(url);
    if (!shell && await lowSpace()) return;
    const cache = await (shell ? shellCache() : pagesCache());
    await cache.put(url, res);
    if (!shell) { const ks = await cache.keys(); for (let k = 0; k < ks.length - MAX_PAGES; k++) await cache.delete(ks[k]); }
  } catch { /* 空間不夠之類：不存，頁面照常 */ }
}
// 有些程式同時使用原始網址及帶版本的網址。只承認「這一版清單」中
// 唯一的一對網址。不可用 ignoreSearch 猜測，否則可能拿到其他版本或
// 帶有帳號參數的回應。所有回退都精確查詢本版 shell。
const assetPairs = new Map();
for (const version of IN_SHELL) {
  if (!/\.(?:m?js|css|wasm)\?v=[a-z0-9._-]{1,96}$/i.test(version)) continue;
  const plain=version.split("?")[0];
  if (!IN_SHELL.has(plain)) continue;
  if (assetPairs.has(plain)) {
    assetPairs.delete(assetPairs.get(plain));
    assetPairs.set(plain,null);
    continue;
  }
  assetPairs.set(plain,version);
  assetPairs.set(version,plain);
}
async function pairedAsset(key) {
  const other=assetPairs.get(key);
  if (!other) return null;
  try {
    const found=await caches.match(other,{cacheName:SHELL,ignoreVary:true});
    return found?.url===other && found.type==="basic" && variesByEncoding(found) && sharedFile(other,found);
  } catch { return null; }
}
// 只有使用者前景載入、沒命中快取的公開程式或指定靜態頁能重試一次。
// 不重送表單、API、帶個人參數的頁面，也不延伸到安裝或預載流程。
const retryDocuments=new Set([ANGEL_BUNDLE,WORKSPACE_BUNDLE,NOCTURNE_BUNDLE,READ_BUNDLE,SCHEDULE_BUNDLE,GIFTS_BUNDLE,LIFE_BUNDLE,MEMFILE_BUNDLE,GROUPCALL_BUNDLE,TA_PHONE_BUNDLE,SETTINGS_BUNDLE,
  ACADEMY_BUNDLE,CASE_BUNDLE,KNOWLEDGE_BUNDLE,ISLES_BUNDLE,ISLES_3D,SDK_BUNDLE,QUILL_BUNDLE,FESTIVAL_BUNDLE,VOYAGE_BUNDLE,TRAVEL_BUNDLE,VOYAGE_3D,COAST_3D,COAST_TEAM,FLOW_BUNDLE,WIDGET_BUNDLE,LOCK_BUNDLE,PLAY_BUNDLE,AIR_BUNDLE,TABLE_BUNDLE,TRPG_BUNDLE,FILES_BUNDLE,GITHUB_BUNDLE,STAGE_BUNDLE,THEATER_BUNDLE,OUTFIT_BUNDLE,VIEWER_BUNDLE,...SOCIAL_PAGES]
  .map(bundle=>new URL(bundle[0],SCOPE).href));
const retriedAssets=new Map();
async function retryAsset(req,url,first) {
  if (![502,503,504].includes(first.status) || !IN_SHELL.has(url) ||
      first.type!=="basic" || first.url!==url || first.redirected ||
      !mayStore(first) || !variesByEncoding(first) || first.headers.has("Content-Range")) return first;
  const parsed=new URL(url);
  const document=req.mode==="navigate" && (req.destination==="document" || req.destination==="iframe") &&
    retryDocuments.has(url);
  if (!document && (!/\.(?:m?js|css|wasm)$/i.test(parsed.pathname) ||
      parsed.search && !/^\?v=[a-z0-9._-]{1,96}$/i.test(parsed.search))) return first;
  if (req.method!=="GET" || req.url!==url || credentialed(req,parsed) ||
      req.headers?.has("range") || /\bno-store\b/i.test(req.headers?.get("Cache-Control")||"")) return first;
  // An application-specific header can identify an account even on a
  // public path. Browser navigation and element headers use standard names.
  for (const name of req.headers?.keys?.() || []) {
    if (/^(?:x-|cookie$|proxy-authorization$)/i.test(name)) return first;
  }
  const local=await pairedAsset(url);
  if (local) return local;
  const allowed=()=>self.navigator?.onLine!==false && !self.navigator?.connection?.saveData && !req.signal?.aborted;
  // Browsers use credentials "include" for ordinary same-origin script
  // and link elements. Never copy those credentials to the recovery GET.
  const element=document || req.destination==="script" || req.destination==="style";
  if (!allowed() || first.headers.has("Retry-After") || (req.credentials==="include" && !element) ||
      !["default","no-cache","reload"].includes(req.cache)) return first;
  const now=self.performance?.now?.() ?? Date.now();
  const path=parsed.pathname;   // A paired URL shares a single retry slot.
  for (const [key,at] of retriedAssets) if (now-at>=30000 || now<at) retriedAssets.delete(key);
  if (retriedAssets.has(path) || retriedAssets.size>=3) return first;
  retriedAssets.set(path,now);
  const ctrl=new AbortController();
  let timer,wake;
  const cancel=()=>{ ctrl.abort();wake?.(); };
  req.signal?.addEventListener("abort",cancel,{once:true});
  try {
    await new Promise(resolve=>{
      wake=resolve;
      timer=setTimeout(resolve,180+Math.floor(Math.random()*121));
    });
    wake=null;
    if (!allowed() || ctrl.signal.aborted) return first;
    // Bound the wait for headers, then stream the successful body normally.
    timer=setTimeout(cancel,1500);
    const res=await fetch(url,{method:"GET",cache:"no-cache",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",signal:ctrl.signal});
    if (!allowed() || ctrl.signal.aborted || res.type!=="basic" || res.url!==url || !variesByEncoding(res) ||
        !sharedFile(url,res)) return first;
    return res;
  } catch { return first; }
  finally { clearTimeout(timer);req.signal?.removeEventListener("abort",cancel); }
}
// 有存過先向伺服器核對，沒變或暫時連不上就用存的那份。
async function viaNet(event, url, req, hit) {
  const conditional=hit && (req.cache==="default" || req.cache==="no-cache");
  let res = conditional ? await checkNetwork(url, { headers: cond(hit), credentials: "same-origin" },hit)
    : !updating() ? await checkNetwork(req,{},hit) : await checkNetwork(url, { cache: "no-cache", credentials: "same-origin" },hit);
  if (hit && (res.status === 304 || res.status >= 500 || res.status===200 && !validBody(url,res))) return hit;
  if (!hit && (res.status===502 || res.status===503 || res.status===504)) {
    const recovered=await retryAsset(req,url,res);
    if (recovered.url!==url) return recovered;   // pairedAsset already belongs to the shell
    res=recovered;
  }
  if (res.status === 200 && res.type === "basic" && !res.redirected && cacheableAsset(new URL(url))) {
    const lesson=ACADEMY_PINS.get(url);
    if (lesson) {
      // Do not replace an intact offline bank with a bad response (e.g.
      // HTML fallback, truncated JSON, or a different release during rollout).
      const pair=await pinnedFile(lesson,async()=>res,new AbortController().signal).catch(()=>null);
      if (!pair) return hit || res;
    }
    event.waitUntil(keep(url, res.clone()));
  }
  return res;
}
// 頁面重新包一次：網址列保持原本的（?from=intro 開機時要看）；內容已經解壓過，不帶原本的壓縮與長度標頭
function asDoc(res, status, same) {
  if (same && !status) return res;   // 網址本來就一樣：直接交回，不用重新包
  const h = new Headers(res.headers);
  h.delete("Content-Encoding");
  h.delete("Content-Length");
  return new Response(res.body, { status: status || res.status, statusText: status ? "OK" : res.statusText, headers: h });
}
// 頁面（index.html、開場、os/ 的每個畫面）：每次都先問網路，連不上才用存的
async function page(event, req, url) {
  const key = url.origin + (url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname);   // ?from=intro、#… 都是同一份檔案
  const hit = key.startsWith(NO_KEEP) ? null : await lookup(key);
  const same = req.url.split("#")[0] === key;
  try {
    let res;
    if (hit) {   // 存過：帶著 ETag 問（沒變＝304，用存的這份）
      if (useLocal(key)) return asDoc(hit,0,same);
      res = await checkNetwork(key, { headers: cond(hit), credentials: "same-origin" },hit);
      if (res.status === 304 || res.status >= 500) return asDoc(hit, 0, same);   // 沒變；或伺服器暫時出錯：用上次那份
      if (res.redirected || res.type !== "basic") return fetch(req);
      if (res.status===200 && !validBody(key,res)) return asDoc(hit,0,same);
      if (res.status === 200) newAt = Date.now();   // 頁面有新版：接下來的 js／css 也都重問
    } else {     // 沒存過：照一般的方式拿（用得到瀏覽器自己的快取）
      res = await fetch(req);
      if (res.type !== "basic") return res;   // 轉址之類：原樣交回
      if (same && !res.redirected && res.status>=500) res=await retryAsset(req,key,res);
    }
    if (res.status === 200 && !key.startsWith(NO_KEEP)) event.waitUntil(keep(key, res.clone()));
    return asDoc(res, 0, same);
  } catch {
    const fallback=async name=>sharedFile(OFFLINE_URL,await caches.match(OFFLINE_URL,{cacheName:name}).catch(()=>null));
    const back=hit || (!key.startsWith(NO_KEEP) && await reopenFromShell(key)) ||
      await fallback(SHELL) || await fallback(OFFLINE_CACHE);
    if (back) return asDoc(back, 200);
    return new Response("現在連不上餘溫，請確認網路之後再打開一次。", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
}
// 其他檔案（js、css、圖）：10 分鐘內存過的直接用（和 Pages 的快取時間一樣），之後先問網路，連不上才用存的
async function asset(event, req, url) {
  const key = url.href, hit = await lookup(key);
  const offline=self.navigator?.onLine===false;
  if (!hit && offline) {
    const other=await reopenFromShell(key) || await pairedAsset(key);
    if (other) return other;
  }
  if (hit && (useLocal(key) || req.cache==="default" && fresh(hit,FRESH_MS) && !updating())) return hit;
  try {
    return await viaNet(event,key,req,hit);
  } catch (err) {
    // Versioned script aliases exist in this build's allowlisted shell.
    // Never consult another worker, a partially installed release or a
    // different application's caches for a missing file.
    if (hit) return hit;
    const back=!offline && (await reopenFromShell(key) || await pairedAsset(key));
    if (back) return back;
    throw err;
  }
}

// 6. 歌曲封面（網易雲的圖片網址）：存在這台裝置，看過的封面下次直接用、沒網路也看得到。
//    網易雲的圖片不給跨網站讀（沒有 CORS），頁面自己存不了，只能在這裡原樣存（瀏覽器看不到內容的「不透明」回應）。
//    這種回應每一張在空間配額裡都算得很大，會擠到聊天存的 IndexedDB：所以最多存 COVER_MAX 張，而且這個網站已用掉的空間
//    超過可用的三成就不再存（舊的照用）。快取的名字不帶 VERSION，換版不會整批丟掉重下載。
const COVERS = "yw-covers-v1";
const COVER_MAX = 120;
const COVER_HOST = /(^|\.)music\.126\.net$/;
let coverC = null, coverN = -1;
const coverCache = () => coverC || (coverC = caches.open(COVERS).catch((e) => { coverC = null; throw e; }));
async function roomForCover() {
  try {
    const est = self.navigator && navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null;
    return !est || !est.quota || (est.usage || 0) < est.quota * 0.3;
  } catch { return false; }
}
async function cover(event, req) {
  const c = await coverCache().catch(() => null);
  const hit = c && (await c.match(req.url, { ignoreVary: true }).catch(() => null));
  if (hit) return hit;
  const res = await fetch(req);
  if (c && mayStore(res) && (res.ok || res.type === "opaque")) {
    const copy = res.clone();
    event.waitUntil((async () => {
      if (!(await roomForCover())) return;
      await c.put(req.url, copy);
      if (coverN < 0 || ++coverN > COVER_MAX) {
        const keys = await c.keys();
        coverN = keys.length;
        for (let i = 0; coverN > COVER_MAX && i < keys.length; i++, coverN--) await c.delete(keys[i]);   // 先存的先丟
      }
    })().catch(() => {}));
  }
  return res;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || req.cache === "no-store" || (req.headers && req.headers.has("range"))) return;   // 音樂、影片的分段下載不經過這裡
  let url;
  try { url = new URL(req.url); } catch { return; }
  if (credentialed(req,url)) return;
  if (url.protocol === "https:" && COVER_HOST.test(url.hostname) && (req.destination === "image" || /\.(jpe?g|png|webp)$/i.test(url.pathname))) { event.respondWith(cover(event, req)); return; }
  if (url.origin !== self.location.origin || !req.url.startsWith(SCOPE)) return;   // 外部的 API、字型、登入：不碰
  if (url.pathname.endsWith("/sw.js") || /^api(?:\/|\?|$)/i.test(url.href.slice(SCOPE.length))) return;
  if (req.mode === "navigate") {
    if (!/(\/|\.html)$/.test(url.pathname)) return;   // 不是頁面檔（例：/intro 會被轉到 /intro/）：交給瀏覽器
    event.respondWith(page(event, req, url));
    return;
  }
  if (!cacheableAsset(url) || req.cache === "only-if-cached") return;
  event.respondWith(asset(event, req, url));
});

self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { body: event.data ? event.data.text() : "" }; }
  const title = String(d.title || "餘溫").slice(0, 60);
  const opt = {
    body: String(d.body || "TA 傳了一則訊息").slice(0, 120),
    icon: "./icons/icon-192.png",
    badge: "./icons/badge-96.png",
    lang: "zh-Hant",
    timestamp: Number(d.at) || Date.now(),
    data: { url: typeof d.url === "string" ? d.url : "/", id: String(d.id || ""), kind: String(d.kind || "") },
  };
  if (d.tag) { opt.tag = String(d.tag).slice(0, 64); opt.renotify = true; }
  event.waitUntil(self.registration.showNotification(title, opt));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const url = typeof data.url === "string" && /^\/(?!\/)/.test(data.url) ? data.url : "/";
  event.waitUntil((async () => {
    const scope = self.registration.scope;
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    // 外殼的視窗（不是 os/ 裡的畫面、不是開場頁）
    const shell = all.find((c) => {
      if (c.frameType === "nested") return false;
      try { const p = new URL(c.url); return c.url.startsWith(scope) && !/\/(os|intro|preview\/os)\//.test(p.pathname); } catch { return false; }
    });
    if (shell) {
      try { await shell.focus(); } catch { /* 略過 */ }
      shell.postMessage({ type: "yw-open", url });
      return;
    }
    await self.clients.openWindow(new URL("index.html?yw_open=" + encodeURIComponent(url), scope).href);
  })());
});

self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil((async () => {
    try {
      const old = event.oldSubscription;
      const key = old && old.options && old.options.applicationServerKey;
      if (key && !event.newSubscription) await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    } catch { /* 頁面下次打開時會重新訂閱 */ }
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    all.forEach((c) => c.postMessage({ type: "yw-push-resubscribe" }));
  })());
});
