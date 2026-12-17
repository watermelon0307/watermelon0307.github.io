/* 餘溫的 service worker
   1. 網站本身（外殼、主畫面、聊天……）：「先問網路」——每次打開頁面（index.html、os/ 的畫面）都跟伺服器確認有沒有新版
      （沒變只回一個很小的 304，用這台存的那份，不用整包重下載）；js／css 跟 GitHub Pages 一樣 10 分鐘內不重問，
      但只要發現頁面有新版，接下來的 js／css 也一律重問。連不上網路時才拿這台上次存下的那一份，所以沒網路也打得開主畫面、
      看得到聊天（聊天本身存在 IndexedDB）。存的那份不會一直卡在舊版。
      快取的名字帶著 VERSION：換了這個檔案的規則就換 VERSION，舊的在 activate 時刪掉。
   2. 推播：每一則都跳通知（iPhone 規定不能靜默；內容只有「沈硯傳了一則訊息」這類固定的話）
   3. 點通知：已經開著的餘溫就帶到前面、打開那段聊天；沒開就開一個新的
   4. 推播服務換了訂閱：在這裡先重新訂閱，開著的頁面再把新的存到伺服器
   5. 打開頁面時連不上網路、這台也沒存過那一頁：給一頁「現在連不上餘溫」（有重試鈕），不是瀏覽器的錯誤頁
   6. 歌曲封面（網易雲的圖片）：看過的存在這台（最多 120 張，空間不夠就不存），見下面 cover()
   只管同一個網站的 GET（封面圖片例外）；外部的 API（官方聊天、錢包、雲端存檔、登入）完全不經過這裡，離線時照原本的方式馬上失敗、顯示原本的訊息。 */
const VERSION = "2026-12-17-v154-perf1";            // 改了下面的規則或 SHELL 清單就換一個字
const SHELL = "yw-shell-" + VERSION;      // 外殼、開場、主畫面、聊天要的檔案（頁面閒下來時整批存一次：yw-warm）
const PAGES = "yw-pages-" + VERSION;      // 其他用過的畫面與檔案（最多 MAX_PAGES 個，舊的先丟）
const OFFLINE_CACHE = "yw-offline-v1";
const MAX_PAGES = 160;
const FRESH_MS = 10 * 60 * 1000;          // 和 GitHub Pages 的 max-age=600 一樣：10 分鐘內存過的檔案（不是頁面本身）直接用，不再問
const CHECKED = "yw-checked-" + VERSION;  // 每個檔案上次跟伺服器確認「沒變」的時間（見 loadChecked）
const NET_WAIT = 4000;                    // 這台有存：問伺服器最多等這麼久，網路卡住就先用存的那份
const SCOPE = self.registration.scope;
const OFFLINE_URL = new URL("offline.html", SCOPE).href;
// 只存這些種類（音樂、影片、3D 模型太大，不存；存了也會擠到 IndexedDB 的空間）
const KEEP = /\.(?:html|js|mjs|css|json|webmanifest|svg|png|webp|jpg|jpeg|gif|woff2?|wasm)$/i;
// 開場／登入頁不存：沒網路時它什麼都做不了（登入要網路），給「現在連不上餘溫」比較誠實，也省 2 MB 空間
const NO_KEEP = new URL("intro/", SCOPE).href;
const NOTES_BUNDLE = ["os/Notes.dc.html", "os/notes-merge.js", "os/skin/Notes.css", "os/demo-chars.js"];
// 升級時依過去已快取的入口選取完整相依檔。只搬程式，使用者的相片與筆記仍在原本的儲存區。
const ALBUM_BUNDLE = [
  "os/Album.html", "os/album.css", "os/album-store.js", "os/album-cloud.js",
  "os/album.js", "os/album-tools.js", "os/album-studio.js"
];
const WORLD_BUNDLE = ["os/WorldBook.html", "os/vecmem.js", "os/world-engine.js", "os/world-studio.js", "os/context-menu.js", "os/world-studio.css"];
const SETTINGS_BUNDLE = [
  "os/Settings.dc.html", "os/preferences.js", "os/settings-hub.js", "os/tasks.js", "os/fluid.js",
  "os/fluid-panel.js", "os/fluid-panel.css", "os/recovery.js", "os/recovery.css",
  "os/skin/Settings.css", "os/sing-settings.js"
];
// 更新完成後即使馬上斷線，也必須能從設定撤回權限，不依賴曾經開過這些頁面。
const PRIVACY_BUNDLE = [
  "os/Proactive.html", "os/proactive.css?v=20261217b", "os/proactive.js?v=20261217b",
  "os/Percept.html", "os/liquid-glass.css", "os/liquid-glass.js",
  "os/Device.html", "os/ai.css", "os/device.css", "os/device-page.js"
];
// 這兩頁使用帶版本參數的實際網址。只在舊版已快取該入口時保留完整相依檔。
const CONNECT_BUNDLE = [
  "os/Connect.html", "os/connect.css?v=20261216-mobile1", "os/mcp.js?v=20261216-mobile1",
  "os/mcp-cards.js?v=20261215-flow3", "os/didi.js?v=20261216-mobile1",
  "os/connect-mobile.js?v=20261216-mobile1", "os/connect.js?v=20261216-mobile1"
];
const IDENTITY_BUNDLE = ["os/Identity.html", "os/identity.css?v=20261207b", "os/identity.js?v=20261208a"];
const APP_REOPEN = [NOTES_BUNDLE, [...WORLD_BUNDLE, "os/favorites.js"], [...ALBUM_BUNDLE, "os/favorites.js"], CONNECT_BUNDLE, IDENTITY_BUNDLE];
const SHELL_LIST = [
  "index.html", "index.app.js", "index.app.css", "yw-sqlite.wasm", "yw-save-worker.js", "offline.html", "manifest.webmanifest",
  ...NOTES_BUNDLE, ...ALBUM_BUNDLE,
  "os/chat-err.js", "os/home-chat.js", "yw-chat-sync.js", "yw-gift.js", "yw-call-avatar.js", "os/char-alts.js", "os/char-gone.js",
  "os/dream-store.js", "os/ledger-agent.js", "os/meituan-agent.js", "os/shop-agent.js", "os/snoop.js",
  "os/chat-err.css", "os/chat-call.css", "os/chat-call.js", "os/chat-more.css", "os/chat-more.js",
  "os/chat-sing.css", "os/chat-sing.js", "os/chat-tidy.css", "os/chat-tidy.js", "os/chat-visit.css", "os/chat-visit.js",
  "os/chat-whisper.js", "os/lumina/lumina-icon-256.webp", "os/me-avatar.js", "os/sing-client.js",
  "os/voice-skin.css", "os/voice-skin.js", "os/wx-manage.js",
  "yw-idn.js", "yw-composer.js", "os/moments-stories.js", "os/moments-feed.js", "yw-cohab-core.js", "yw-cohab-api.js", "yw-music-api.js", "os/i18n.js", "os/chat-locale.css", "os/chat-search.js", "os/language-prefs.js", "yw-nl.js", "yw-tone.js", "yw-mind.js", "yw-persona.js", "yw-shadow.js", "yw-timelab.js", "yw-lock.js", "yw-voice-api.js", "yw-singlab-api.js", "yw-cover-api.js", "yw-relay.js", "yw-websearch.js",
  "yw-angel.js", "os/group-turns.mjs", "os/chat-search-index.mjs", "os/chat-search-worker.js",
  "neon-upgrade.css", "neon-rpg.css", "neon-iso25d.css", "neon-galgame.css", "yw-closet.css", "yw-discover.css", "yowen-id.css", "yw-audio.css", "yw-sing.css",
  "yw-music-companion.css", "yw-call-monitor.css", "yw-call-l2d.css", "yw-theme-tokens.css", "yw-visual.css", "yw-cohab.css", "yw-native.css",
  "neon-upgrade.js", "neon-rpg.js", "neon-iso25d.js", "neon-galgame.js", "yw-closet.js", "yowen-auth-config.js", "yowen-supabase.js", "yowen-id.js", "yw-cloud-save.js",
  "yw-diag.js", "os/monitor-core.js", "yw-official.js", "yw-cores.js", "yw-ads-config.js", "yw-ads.js", "yw-notice.js", "yw-visit.js", "yw-profile-sync.js", "yw-phone-tools.js", "yw-len.js", "yw-hans.js", "yw-music-account.js", "yw-ncm.js", "yw-audio.js", "yw-sing.js",
  "yw-say.js", "yw-call-turn.js", "yw-vfx.js", "yw-call-monitor.js", "yw-moss-live.js", "yw-call-l2d.js", "yw-voice-form.js", "yw-stt.js", "yw-voice-out.js", "yw-ring.js", "yw-pcstudio.js", "yw-discover.js",
  "yw-city3d-guard.js", "yw-cohab.js", "yw-music-core.js", "yw-music-companion.js", "yw-listen-log.js", "yw-native-runtime.js", "yw-device.js", "yw-percept.js", "yw-percept-collect.js", "yw-device-web.js", "yw-device-iphone.js",
  "yw-device-android.js", "yw-device-ios.js", "warmth-os.css", "warmth-os.js", "yw-tutorial.js", "yw-tutorial.css", "yw-share.js", "os/tutorial.json", "vendor/supabase-js.2.119.2.js",
  "design-system/theme-index.json", "design-system/desktop.css",
  "theme-studio/bootstrap.mjs", "theme-studio/studio.mjs", "theme-studio/token-preview.mjs", "theme-studio/core.mjs", "theme-studio/glass-runtime.mjs", "theme-studio/persistence.mjs",
  "theme-studio/package.mjs", "theme-studio/runtime-bridge.mjs", "theme-studio/history.mjs", "theme-studio/materials/scene-provider.mjs",
  "theme-studio/materials/webgl-renderer.mjs", "theme-studio/materials/scheduler.mjs", "theme-studio/materials/quality.mjs", "theme-studio/materials/svg-adapter.mjs",
  "theme-studio/materials/shaders.mjs",
  "os/island.css", "os/island.js", "os/call-pill.js", "os/chat-hud.js", "os/chat-hud-ui.js", "os/chat-hud.css", "os/chat-tools.js", "os/chat-tools-ui.js", "os/chat-tools.css", "os/remote-link.js", "os/phone-agent.js", "os/PhoneAgent.html", "os/phone-agent-page.js", "os/remote-page.js", "os/phone-theme.css", "os/pet.js", "os/ost.js",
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
  ...SETTINGS_BUNDLE, ...PRIVACY_BUNDLE,
  "os/Home.dc.html", "os/bridge.css", "os/bridge.js", "os/lib/react.production.min.js", "os/lib/react-dom.production.min.js", "os/lib/dc-runtime.js",
  "os/icons.js", "os/adapters.js", "os/letter-box.js", "os/home-library.js", "os/home-sticky.js", "os/weather-bottle/home-widget.js", "os/wall-lib.js", "os/skin/kit.css", "os/skin/aero.css", "os/skin/aero-sky.svg", "os/skin/Home.css", "os/skin/motion.js", "os/statusbar.js",
  "os/fonts/jost-300.woff2", "os/fonts/jost-400.woff2", "os/fonts/jost-500.woff2", "os/fonts/cormorant-garamond-300.woff2", "os/fonts/cormorant-garamond-400.woff2", "os/fonts/playfair-display-900.woff2",
  "avatars/jiangyu.webp", "avatars/gen.webp", "avatars/zero.webp", "avatars/shenyan.webp", "avatars/guwenzhou.webp", "avatars/jiangyubai.webp",
  // 聊天
  "os/Main.dc.html", "os/character-theme.js", "os/character-theme.css", "os/skin/Main.css", "os/chat-styles.css", "os/chat-styles-art.css", "os/chat-styles.js", "os/wx.css", "os/wx-liquid.css", "os/wx-themes.js", "os/chat-plus.css",
  "os/chat-menu.css", "os/screen-chat.js", "os/wx-liquid.js", "os/bond.js", "os/together.js", "os/wx.js", "vendor/qrcode-generator/qrcode.js", "os/link-api.js", "os/link-guests.js", "os/friends.js", "os/Link.html", "os/link.css", "os/link.js", "os/link-media.js", "os/link-call.js", "os/link-together.js", "os/emoji-art.js", "os/fx.css", "os/fx.js", "os/emoji.js", "os/ocr.js",
  "os/chat-scroll.js", "os/chat-topics.js", "os/chat-plus.js", "os/chat-vfx.js", "os/stk-plus.js", "os/sticker-names.mjs", "os/char-plus.js", "os/favorites.js", "os/archive-card.js", "os/archive-lock.js", "os/event-gifts.js", "os/event-card.js", "os/event-reply.js", "os/archive-events.js", "os/chat-menu.js", "os/chat-ops.js", "os/chat-ops.css", "os/chat-live.js", "os/chat-live.css", "os/Help.html", "os/help.js", "os/help-review.js", "os/help.css", "os/write-style.js", "os/write-style.css", "os/chat-fav-lite.js", "os/char-lib.js",
  "os/pinch-view.js",
  // 角色搜尋（聊天的「角色」分頁、主畫面的「角色搜尋」；取代舊的角色庫 library.js／char-lib-ui.js）
  "os/Library.html", "os/library.css", "os/library-community.css", "os/library-community.js", "os/rating.js", "os/char-card.js", "os/skin/Library.css",
  "os/hub.css", "os/hub-glass.css", "os/hub-blind.css", "os/hub-data.js", "os/hub-engine.js", "os/hub-ui.js", "os/hub-views.js", "os/hub-blind.js", "os/voice-stream.js", "os/chat-voice.js", "os/chat-voice.css", "os/chat-forms.js", "os/chat-forms.css", "os/chat-taisho.js", "os/chat-taisho.css", "os/chat-real.js", "os/vn.js", "os/vn.css", "os/state-engine.js",
  "os/Moments.dc.html", "os/skin/Moments.css",
  // 內建輸入法的程式（很小）；詞庫與筆畫資料不在這裡——第一次選到那個輸入法才下載，由 os/ime/ime.js 自己存在 yw-ime-data
  "os/ja-reading.js", "os/ime/ime.js", "os/ime/zh.js", "os/ime/ja.js", "os/ime/ko.js", "os/ime/hw.js", "os/ime/hw-worker.js",
  "os/Flow.html", "os/mcp-vault.js", "os/flow/graph.mjs", "os/flow/cloud.mjs", "os/flow/cloud-panel.mjs", "os/flow/agent.mjs", "os/flow/costs.mjs", "os/flow/cost-panel.mjs", "os/flow/agent-panel.mjs", "os/flow/applications.mjs", "os/flow/calendar-file.mjs", "os/flow/events.mjs", "os/flow/personal.mjs", "os/flow/changes.mjs", "os/flow/diagnostics.mjs", "os/flow/memory.mjs", "os/flow/transforms.mjs", "os/flow/library.mjs", "os/flow/fields.mjs", "os/flow/legacy-sse.mjs", "os/flow/link.mjs", "os/flow/planner.mjs", "os/flow/runtime.mjs", "os/flow/schedule.mjs", "os/flow/cron.mjs", "os/flow/store.mjs", "os/flow/browser.mjs", "os/flow/registry.mjs", "os/flow/schema.mjs", "os/flow/structured.mjs", "os/flow/resources.mjs", "os/flow/skills.mjs", "vendor/fflate/fflate.umd.js", "os/flow/ui.mjs", "os/flow/canvas.mjs", "os/flow/bootstrap.mjs", "os/flow/studio.mjs", "os/flow/studio.css", "os/flow/validate-worker.mjs", "os/flow/remote.mjs",
  ...IDENTITY_BUNDLE, ...CONNECT_BUNDLE, "os/didi.js", "os/connect-mobile.js", "os/connect.css", "os/connect.js", "os/mcp.js", "os/mcp-cards.js", "os/mcp-agent.js", "os/cline.example.json", "os/music-src.js", "os/music-spotify.js", "os/douyin-together.js", "os/MCP.html",   // 萬物互聯（MCP 工作台；MCP.html 只剩轉址）
  "os/Creator.html", "os/creator.css", "os/creator.js", "os/market-settle.js",   // 創作者收益（創作者商城分潤）
  // 個人頁的徽章（新人見面禮送的紀念徽章）
  "os/badge.js",
].map((p) => new URL(p, SCOPE).href);
const IN_SHELL = new Set(SHELL_LIST);
// 莊園的佈景、樓層與 3D 引擎在實際使用時才下載，保留離線快取資格（包括 .bin）。
const WARM_LIST = SHELL_LIST.filter(url => {
  const path = url.slice(SCOPE.length);
  if (ALBUM_BUNDLE.includes(path) || IDENTITY_BUNDLE.includes(path) || CONNECT_BUNDLE.includes(path)) return false;
  if (path.startsWith("theme-studio/")) return path === "theme-studio/bootstrap.mjs";
  return !path.startsWith("os/manor/") && !path.startsWith("vendor/three/") &&
    path !== "os/w3d-gpu.js" && path !== "os/Manor.html" && path !== "os/Atlas.html";
});
// 預先計算的環境光只在軟體繪圖用到時下載，沿用一般頁面快取的容量限制。
const LIGHTS = new Set(["os/w3d-warm-room.bin", "os/w3d-perfume.bin"].map(path => new URL(path, SCOPE).href));
const cacheableAsset = (url) => KEEP.test(url.pathname) || IN_SHELL.has(url.href) || LIGHTS.has(url.href);
const ROOT_DOC = new URL("index.html", SCOPE).href;
const CORE_APP = new URL("index.app.js", SCOPE).href;
// 已經能離線讀取對話的使用者，換版前先確認啟動、身分與聊天的必要資源。
// 其餘頁面仍交給 yw-warm。首次安裝只取小型離線頁，不和開機競爭。
const REOPEN = [
  ...SETTINGS_BUNDLE, ...PRIVACY_BUNDLE, "os/phone-theme.css",
  "yw-percept-collect.js", "yw-device-android.js", "yw-device-ios.js", "yw-device-iphone.js",
  "os/island.css", "os/island.js", "os/call-pill.js",
  "os/chat-hud.js", "os/chat-hud-ui.js", "os/chat-hud.css", "os/chat-tools.js", "os/chat-tools-ui.js", "os/chat-tools.css",
  "index.html", "index.app.js", "index.app.css", "yw-sqlite.wasm", "yw-save-worker.js", "offline.html",
  "os/mcp-vault.js", "os/mcp.js", "os/ocr.js",
  "yw-idn.js", "yw-lock.js", "yw-composer.js", "yw-cloud-save.js", "yw-chat-sync.js", "yw-relay.js",
  "yw-cohab-core.js", "yw-cohab-api.js", "yw-music-api.js", "yw-angel.js", "yw-shadow.js", "yw-nl.js", "yw-tone.js",
  "yw-device.js", "yw-device-web.js", "yw-native-runtime.js", "os/moments-stories.js", "os/moments-feed.js",
  "os/group-turns.mjs", "os/sticker-names.mjs", "os/world-engine.js", "os/chat-search-index.mjs",
  "os/chat-plus.js", "os/chat-plus.css", "os/voice-stream.js", "os/statusbar.js", "os/ime/ime.js",
  "yw-mind.js", "yw-persona.js", "yw-percept.js", "yw-official.js", "yw-cores.js", "yw-len.js",
  "yowen-id.js", "yowen-auth-config.js", "yowen-supabase.js", "vendor/supabase-js.2.119.2.js",
  "warmth-os.js", "warmth-os.css", "os/Home.dc.html", "os/Main.dc.html", "os/bridge.js", "os/bridge.css",
  "os/lib/react.production.min.js", "os/lib/react-dom.production.min.js", "os/lib/dc-runtime.js",
  "os/skin/kit.css", "os/skin/Home.css", "os/skin/Main.css", "os/icons.js", "os/adapters.js", "os/i18n.js",
  "os/vecmem.js", "os/home-chat.js", "os/home-library.js", "os/home-sticky.js", "os/chat-search.js", "os/chat-scroll.js", "os/chat-err.js",
  "os/language-prefs.js", "os/chat-styles.js", "os/chat-styles.css", "os/chat-locale.css",
  "os/character-theme.js", "os/character-theme.css", "os/monitor-core.js", "os/wall-lib.js", "os/chat-err.css",
  "os/chat-live.css", "os/chat-live.js", "os/chat-ops.js", "os/chat-ops.css", "os/chat-menu.js", "os/chat-menu.css",
  "os/chat-styles-art.css", "os/chat-taisho.css", "os/chat-taisho.js", "os/skin/aero.css", "os/skin/motion.js"
].map(p => new URL(p, SCOPE).href);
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
    await caches.open(SHELL).then(c => c.add(OFFLINE_URL)).catch(() => {});
    return;
  }
  // 先前的網路優先版本仍可使用，下一次更新檢查再試。不能為了安裝新程式
  // 擠掉本機資料，也不在省流量模式下主動下載主程式。
  if (self.navigator?.connection?.saveData || await lowSpace()) throw Error("Offline update deferred");
  // 舊版的入口可能仍放在一般頁面快取。沒有快取的應用不增加換版流量。
  const pages = previous.replace(/^yw-shell-/, "yw-pages-");
  const priorPages = names.includes(pages) ? await caches.open(pages) : null;
  const selected = new Set(REOPEN);
  for (const bundle of APP_REOPEN) {
    const entry = new URL(bundle[0], SCOPE).href;
    if (await prior.match(entry, {ignoreVary:true}) || await priorPages?.match(entry, {ignoreVary:true})) {
      for (const path of bundle) selected.add(new URL(path, SCOPE).href);
    }
  }
  // 最後才寫入經過驗證的入口。程序突然中止時，下一次安裝仍可
  // 辨認完整的舊版，不會把下載到一半的這一版當作換版來源。
  const required = [...selected].filter(url => url !== ROOT_DOC);
  const cache = await caches.open(SHELL);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  let index = 0;
  async function download(url) {
    const hit = await prior.match(url, {ignoreVary:true}) || await priorPages?.match(url, {ignoreVary:true});
    const res = await fetch(url, {headers:hit ? cond(hit) : {}, cache:"no-cache", credentials:"same-origin", signal:controller.signal});
    const file = res.status === 304 && hit ? hit : res;
    if (file.status !== 200 || file.type !== "basic" || file.redirected || !mayStore(file)) throw Error("Offline update incomplete");
    const mime = file.headers.get("Content-Type") || "", path = new URL(url).pathname;
    if ((/\.m?js$/.test(path) && !/(java|ecma)script/i.test(mime)) ||
        (path.endsWith(".html") && !/text\/html/i.test(mime)) ||
        (path.endsWith(".css") && !/text\/css/i.test(mime)) ||
        (path.endsWith(".wasm") && !/application\/wasm/i.test(mime))) throw Error("Unexpected offline resource type");
    if (url === ROOT_DOC && !(await file.clone().text()).includes('name="yw-build" content="' + VERSION + '"')) throw Error("Offline build mismatch");
    await cache.put(url, file);
    checked.set(url, Date.now());   // 剛下載或剛確認過：換版後第一次打開不用整批再問一次
  }
  async function stage() {
    while (!controller.signal.aborted && index < required.length) {
      await download(required[index++]);
    }
  }
  try {
    await Promise.all([stage(), stage(), stage(), stage()]);
    if (!controller.signal.aborted) await download(ROOT_DOC);
    if (controller.signal.aborted) throw Error("Offline update timed out");
  } catch (e) {
    controller.abort();
    checked.clear();
    await caches.delete(SHELL).catch(() => {});
    throw e;
  } finally { clearTimeout(timer); }
  await saveChecked().catch(() => {});
}

self.addEventListener("install", (event) => {
  event.waitUntil(installShell().then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => event.waitUntil((async () => {
  try {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => /^yw-(offline|shell|pages|checked)-/.test(k) && k !== SHELL && k !== PAGES && k !== CHECKED).map((k) => caches.delete(k)));
  } catch { /* 略過 */ }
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
function mayStore(res) {
  return !/\bno-store\b/i.test(res.headers.get("Cache-Control") || "");
}
const inflight = new Map();   // yw-warm 正在下載的：頁面剛好也要同一個檔案時，等它，不重複下載
self.addEventListener("message", (event) => {
  const d = event.data;
  if (!d || d.type !== "yw-warm") return;
  if (!warming) warming = warm().finally(() => { warming = null; });
  event.waitUntil(warming);
});
async function warm() {
  try {
    const nav = self.navigator, c = nav && nav.connection;
    if (nav?.onLine === false || c?.saveData) return;   // 開了省流量：不預先下載，用過的照樣會存
    if (await lowSpace()) return;   // 空間快滿了：不預先存（聊天資料在 IndexedDB，共用同一份空間，優先留給它）
  } catch { /* 略過 */ }
  const cache = await shellCache();
  await loadChecked();
  let i = 0;
  const one = async () => {
    while (i < WARM_LIST.length) {
      if (self.navigator?.onLine === false || self.navigator?.connection?.saveData) return;
      const url = WARM_LIST[i++];
      try {
        const hit = await cache.match(url, { ignoreVary: true });
        if (hit && (fresh(hit, CHECKED_KEEP) || recent(url, CHECKED_KEEP))) continue;   // 一小時內下載或確認過的不再問
        if (!hit && url === ROOT_DOC) {   // 這一頁剛從「/」打開（還沒經過這裡）：瀏覽器手上那份就是 index.html，不再下載一次
          const r = await fetch(SCOPE, { cache: "only-if-cached", mode: "same-origin" }).catch(() => null);
          if (r && r.status === 200 && r.type === "basic" && mayStore(r) && fresh(r, FRESH_MS)) { await cache.put(url, r); continue; }
        }
        const job = fetch(url, hit ? { headers: cond(hit) } : { cache: "no-cache" }).then((res) => {
          if (res.status === 304 && hit) { mark(null, url); return; }   // 沒變：記下確認過，這一小時不再問
          if (res.status === 200 && res.type === "basic" && !res.redirected && mayStore(res)) return cache.put(url, res).then(() => mark(null, url));
        });
        inflight.set(url, job);
        try { await job; } finally { inflight.delete(url); }
      } catch { /* 這一個沒存到：下次再試 */ }
    }
  };
  await Promise.all([one(), one(), one(), one()]);   // 同時最多 4 個，不把網路塞滿
  if (checkedSave) await checkedSave;   // 確認紀錄寫完再結束
}

// ---- 取資料 ----
// 剛發現網站有新版（某一頁問伺服器拿到的是新的那份）：接下來兩分鐘，js／css 也都問過伺服器才用，不會新頁配舊程式
let newAt = 0;
const updating = () => Date.now() - newAt < 120000;
// 頁面拿到新版：之前「確認過沒變」的紀錄全部不算，每個檔案都重問
function fresher() { newAt = Date.now(); if (checked.size) { checked.clear(); saveChecked(); } }
// 存下來的時間（伺服器的 Date）在 ms 之內。裝置時鐘比伺服器慢兩分鐘以上時一律當作不新，照樣去問（不會因為時鐘錯了一直用舊的）
const fresh = (res, ms) => { const d = Date.parse(res.headers.get("Date") || ""), age = Date.now() - d; return d > 0 && age > -120000 && age < ms; };
// 伺服器回 304（沒變）時，存的那份回應的 Date 還是停在第一次下載那一刻。只看 Date 的話，檔案放超過 10 分鐘之後
// 每一次都要再問一遍（每開一個畫面十幾二十個檔案，每次開機整份外殼清單）。所以另外記「上次確認過的時間」：
// 一筆小小的 JSON，放在自己的快取（名字帶 VERSION，換版就丟），worker 重新啟動時讀回來。只記時間，用這台自己的時鐘。
const CHECKED_URL = SCOPE + "__yw-checked";
const CHECKED_KEEP = 60 * 60 * 1000;
const checked = new Map();
let checkedLoad = null, checkedSave = null, checkedDirty = false;
function loadChecked() {
  return checkedLoad || (checkedLoad = (async () => {
    try {
      const hit = await (await caches.open(CHECKED)).match(CHECKED_URL);
      const data = hit ? await hit.json() : null, now = Date.now();
      if (data && typeof data === "object") for (const [url, at] of Object.entries(data)) {
        if (typeof at === "number" && at <= now + 120000 && now - at < CHECKED_KEEP && !checked.has(url)) checked.set(url, at);
      }
    } catch { /* 讀不到：當作都沒確認過，照舊去問 */ }
  })());
}
const recent = (url, ms) => { const at = checked.get(url); if (!at) return false; const age = Date.now() - at; return age > -120000 && age < ms; };
function saveChecked() {
  if (checkedSave) { checkedDirty = true; return checkedSave; }
  checkedSave = (async () => {
    await loadChecked();
    do {
      await new Promise((ok) => setTimeout(ok, 1000));   // 一個畫面的檔案幾乎同時確認完：合成一次寫入
      checkedDirty = false;
      const now = Date.now(), out = {};
      for (const [url, at] of checked) { if (now - at < CHECKED_KEEP) out[url] = at; else checked.delete(url); }
      try { await (await caches.open(CHECKED)).put(CHECKED_URL, new Response(JSON.stringify(out), { headers: { "Content-Type": "application/json" } })); } catch { /* 存不了：下次啟動再問一次而已 */ }
    } while (checkedDirty);
  })().finally(() => { checkedSave = null; });
  return checkedSave;
}
function mark(event, url) {
  checked.set(url, Date.now());
  const saving = saveChecked();
  try { if (event) event.waitUntil(saving); } catch { /* 這個請求已經結束：照樣會寫，只是不保證 worker 等它 */ }
}
// 伺服器暫時的狀況（出錯、逾時、限流）：這台有存就用存的那份，不把錯誤頁交給畫面
const soft = (s) => s >= 500 || s === 408 || s === 429;
// 有存的那份可以用時，問伺服器只等 NET_WAIT：訊號滿格但封包不動的時候，不讓畫面空等到瀏覽器自己放棄
const within = (job, ms) => { let t; return Promise.race([job, new Promise((ok) => { t = setTimeout(ok, ms); })]).finally(() => clearTimeout(t)); };
function cond(hit) {
  const h = {}, et = hit.headers.get("ETag"), lm = hit.headers.get("Last-Modified");
  if (et) h["If-None-Match"] = et; else if (lm) h["If-Modified-Since"] = lm;
  return h;
}
let shellC = null, pagesC = null;
const shellCache = () => shellC || (shellC = caches.open(SHELL).catch((e) => { shellC = null; throw e; }));
const pagesCache = () => pagesC || (pagesC = caches.open(PAGES).catch((e) => { pagesC = null; throw e; }));
async function lookup(url) {
  const job = inflight.get(url);
  if (job) await job.catch(() => {});
  try {
    const opt = { ignoreVary: true };
    return (await (await shellCache()).match(url, opt)) || (await (await pagesCache()).match(url, opt)) || null;
  } catch { return null; }
}
async function keep(url, res) {
  try {
    if (url.startsWith(NO_KEEP) || !mayStore(res)) return;
    const len = +(res.headers.get("Content-Length") || 0);
    // 未壓縮的主程式已超過 12 MiB。只允許精確的主程式網址例外。
    if (len > (url === CORE_APP ? 24 : 12) * 1024 * 1024) return;
    const shell = IN_SHELL.has(url);
    if (!shell && await lowSpace()) return;
    const cache = await (shell ? shellCache() : pagesCache());
    await cache.put(url, res);
    if (!shell) { const ks = await cache.keys(); for (let k = 0; k < ks.length - MAX_PAGES; k++) await cache.delete(ks[k]); }
    return true;
  } catch { /* 空間不夠之類：不存，頁面照常 */ }
}
// 有存過：帶著 ETag 問伺服器（沒變＝304，用存的那份；變了＝新版，順便存起來）。沒存過：照一般方式拿。連不上：用存的那份。
async function viaNet(event, url, req, hit) {
  // 回來的不是「沒變」：存得下來的新內容，存好才記「剛確認過」。其他情況（沒存成、檔案不見了）把舊的確認紀錄拿掉，
  // 不然這台存的舊檔會被當成剛確認過的，再用十分鐘。
  const store = (res) => {
    const ok = res.status === 200 && res.type === "basic" && !res.redirected && cacheableAsset(new URL(url));
    const done = (kept) => { if (kept) mark(event, url); else if (checked.delete(url)) saveChecked(); };
    if (ok) event.waitUntil(keep(url, res.clone()).then(done)); else done(false);
  };
  if (!hit) {
    const res = req && !updating() ? await fetch(req) : await fetch(url, { cache: "no-cache", credentials: "same-origin" });
    store(res);
    return res;
  }
  const net = fetch(url, { headers: cond(hit), credentials: "same-origin" });
  // 剛發現有新版的那兩分鐘照舊等到底：新頁不能配到舊程式
  const res = updating() ? await net : await within(net, NET_WAIT);
  if (!res) {   // 等太久：先用存的那份；晚到的回應照樣存起來，下次就是新的
    event.waitUntil(net.then((late) => { if (late.status === 304) mark(event, url); else store(late); }).catch(() => {}));
    return hit;
  }
  if (res.status === 304) { mark(event, url); return hit; }
  if (soft(res.status)) return hit;
  store(res);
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
      const net = fetch(key, { headers: cond(hit), credentials: "same-origin" });
      res = updating() ? await net : await within(net, NET_WAIT);   // 剛換版的那兩分鐘照舊等網路，整批檔案才會是同一版
      if (!res) {   // 網路卡住：先開存的這份；晚到的新版存起來，下次打開就是新的
        event.waitUntil(net.then((late) => {
          if (late.status === 200 && late.type === "basic" && !late.redirected) { fresher(); return keep(key, late); }
        }).catch(() => {}));
        return asDoc(hit, 0, same);
      }
      if (res.status === 304 || soft(res.status)) return asDoc(hit, 0, same);   // 沒變；或伺服器暫時出錯、限流：用上次那份
      if (res.redirected || res.type !== "basic") return fetch(req);
      if (res.status === 200) fresher();   // 頁面有新版：接下來的 js／css 也都重問
    } else {     // 沒存過：照一般的方式拿（用得到瀏覽器自己的快取）
      res = await fetch(req);
      if (res.type !== "basic") return res;   // 轉址之類：原樣交回
    }
    if (res.status === 200 && !key.startsWith(NO_KEEP)) event.waitUntil(keep(key, res.clone()));
    return asDoc(res, 0, same);
  } catch {
    const back = hit || (await caches.match(OFFLINE_URL, { cacheName: SHELL })) || (await caches.match(OFFLINE_URL, { cacheName: OFFLINE_CACHE }));
    if (back) return asDoc(back, 200);
    return new Response("現在連不上餘溫，請確認網路之後再打開一次。", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
}
// 其他檔案（js、css、圖）：10 分鐘內存過的直接用（和 Pages 的快取時間一樣），之後先問網路，連不上才用存的
async function asset(event, req, url) {
  const key = url.href, hit = await lookup(key);
  if (hit && req.cache === "default" && !updating()) {
    if (fresh(hit, FRESH_MS)) return hit;
    await loadChecked();
    if (recent(key, FRESH_MS)) return hit;   // 10 分鐘內跟伺服器確認過沒變
  }
  const ask = hit && (req.cache === "default" || req.cache === "no-cache") ? hit : null;   // 頁面要求 reload 時照它的意思重新拿
  try {
    return await viaNet(event, key, ask ? null : req, ask);
  } catch (err) {
    const back = hit || (await caches.match(key, { ignoreSearch: true, ignoreVary: true }).catch(() => null));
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
  if (url.protocol === "https:" && COVER_HOST.test(url.hostname) && (req.destination === "image" || /\.(jpe?g|png|webp)$/i.test(url.pathname))) { event.respondWith(cover(event, req)); return; }
  if (url.origin !== self.location.origin || !req.url.startsWith(SCOPE)) return;   // 外部的 API、字型、登入：不碰
  if (url.pathname.endsWith("/sw.js")) return;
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
