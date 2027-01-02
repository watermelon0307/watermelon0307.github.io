// Offline upgrades use an isolated cache until the new build is complete.
// These policy checks supplement offline-upgrade.e2e.mjs in real Chromium.
import assert from 'node:assert/strict';
import {accountScripts,entryFiles} from './offline-entry-set.mjs';
import {statSync,readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto,createHash} from 'node:crypto';

const callModels=["os/call-vad-worker.js","os/call-vad.wasm","os/call-yue.wasm","os/call-lid.wasm","os/call-end.wasm","os/call-text.wasm","os/call-encoder.wasm","os/call-pack.mjs","os/call-pack-worker.mjs","os/call-turn.mjs","os/call-turn-worker.mjs","os/call-diction.mjs","os/finder/jyutping.json","os/finder/cmu-en.bin","os/call-practice.mjs","os/call-take.mjs","vendor/ort/ort.wasm.min.mjs","vendor/ort/ort-wasm-simd-threaded.mjs"];
const callView=["yw-call-monitor.js","os/call-panel.js","os/call-singing.js","os/call-score.js","os/call-study.mjs","os/call-study.css","os/call-panel.css","os/call-rhythm.js","os/call-language.js","os/call-sense.js","os/call-stream.js","os/call-capture.js","os/call-screen.mjs","os/call-notes.mjs","os/call-scribe.js","os/call-webrtc.js","yw-call-monitor.css","yw-call-extras.js","yw-call-extras.css","yw-call-l2d.js","yw-call-l2d.css","yw-call-avatar.js"];
const src=readFileSync(new URL('../../sw.js',import.meta.url),'utf8');
const document=readFileSync(new URL('../../index.html',import.meta.url),'utf8');
const roster=document.match(/data-yw-roster="\.\/(roles\/packs\/[a-f0-9]{64}\.bin)"/)[1];
const roleData=readFileSync(new URL('../../'+roster,import.meta.url));
const scope='https://test.invalid/app/';
const version=document.match(/name="yw-build" content="([^"]+)"/)[1];
const current='yw-shell-'+version;
const ordinary='yw-pages-older';
const notes='os/Notes.dc.html',world='os/WorldBook.html',album='os/Album.html',settings='os/Settings.dc.html';
const connect='os/Connect.html', identity='os/Identity.html';
const workspace='os/Workspace.html',angel='os/Angel.html';
const threadScript='os/angel/an-feed.js?v=20270101thread';
const threadFiles=[threadScript,'os/angel/an-core.js?v=20270101cards','os/angel/an-space.js?v=20270101cards','os/angel/an-people.js?v=20270101cards'];
const stage='os/Stage.html',avatar='os/Avatar.html',viewer='os/avatar-stage.html';
const render2D=['vendor/live2d/live2dcubismcore.min.js','vendor/live2d/pixi.min.js','vendor/live2d/cubism4.min.js'];
const render3D=['vendor/three-vrm/three-vrm.bundle.min.js'];
const skin='theme-studio/runtime-bridge.mjs', art='theme-studio/desktop.mjs', designer='theme-studio/studio.mjs';
const skinFiles=[skin,'theme-studio/core.mjs','theme-studio/boards.mjs','theme-studio/persistence.mjs',
  'design-system/theme-index.json','theme-studio/bootstrap.mjs'];
const artFiles=[art,'theme-studio/scene.mjs','theme-studio/boards.mjs','theme-studio/home-scenes.mjs'];
const designerFiles=[designer,'theme-studio/studio.css','theme-studio/art-editor.mjs','theme-studio/art-panels.mjs',
  'theme-studio/art-strings.mjs','theme-studio/art.css','os/shared/markup.mjs','theme-studio/token-preview.mjs',
  'theme-studio/glass-runtime.mjs','theme-studio/history.mjs','theme-studio/package.mjs',
  ...['scene-provider','quality','scheduler','shaders','svg-adapter','webgl-renderer'].map(f=>'theme-studio/materials/'+f+'.mjs')];
const flow='os/Flow.html',runner='os/flow/browser.mjs';
const widgets='os/Widgets.html';
const widgetFiles=[widgets,'os/widgets/view.mjs','os/widgets/cards.mjs','os/widgets/panel.css','os/widgets/strings.mjs','os/shared/markup.mjs'];
const academy='os/Academy.html';
const courseFiles=[academy,'os/academy.js','os/academy-index.js','os/academy-data.js','os/academy.css',
  'os/shared/markup.mjs','os/shared/uuid.mjs','os/academy/questions.js','os/academy/exam.mjs',
  'os/academy/exam.css','os/academy/attempts.mjs','os/academy/core.mjs'];
const lessons=['ja','ko','en','zh','fr','de','it','pt','ru','vi','id','th','es'].map(id=>'os/academy/'+id+'.json');
const sdkEntries=['os/Developer.html','os/MyApp.html'];
const center='os/Market.html',centerFiles=[center,'os/market.css','os/skin/Market.css','os/market.js','os/market-api.js','os/market-builtin.js','os/market-kit.js','os/market-picks.js',
  'os/applab.js','os/applab.css','os/lab-run.js','os/lab-run.css','os/applab-tpl.js','os/ai-maker.js','os/myapps.js'];
const sdkAssets=[...sdkEntries,'yw-release.js','os/market-api.js','os/developer/editions.mjs','os/developer/keys.mjs','os/developer/handoff.mjs',
  'os/shared/markup.mjs','os/skin/MyApp.css',
  'os/myapps.js','os/myapp.js','os/applab.css',
  ...['app.mjs','player.mjs','strings.mjs','example.mjs','styles.css'].map(name=>'os/developer/'+name)];
const hub='os/Chizu.html',hubFiles=[hub,'os/chizu/app.mjs','os/chizu/hub.css','os/chizu/peek.webp'];
const games='os/Games.html',gameFiles=[games,...['app.mjs','catalog.mjs','saves.mjs','games.css'].map(n=>'os/games/'+n)];
const trips='os/Travel.html';
const tripFiles=[trips,'os/travel-steps.js',...['app','cx','store','engine','ai','geo','styles','globe','map','card','trips','worlds','steps','from-wander','land-110','land-50','places'].map(n=>'os/travel/'+n+'.mjs'),'os/travel/travel.css'];
const sharedLive='os/shared/live.mjs';
const museumFiles=["os/Memory.html","os/memory.css","os/memory-tidy.css","os/skin/Memory.css","os/memory.js","os/memory-shore.js","os/image-memory.js","os/memory-eyes.js","os/memory-vec.js","os/memory-tidy.js","os/memory-3d.js","os/memory-3d-lite.js","os/memory-layout.mjs"],museum=museumFiles[0];
const socialApp='os/Social.html', socialFiles=[socialApp,...['style.css','app.mjs','ui.mjs','icons.mjs','model.mjs','feed.mjs','safety.mjs','echo.mjs','echo-keys.mjs','echo-voice.mjs','echo-worklet.js','stars/app.mjs','stars/boards.mjs','stars/planets.mjs','stars/catalog.mjs','stars/cottage.mjs','stars/directory.mjs','stars/duet.mjs','stars/interests-data.mjs','stars/interests.mjs','stars/library.mjs','stars/outfit.mjs','stars/people.mjs','stars/picker.mjs','stars/portrait.mjs','stars/reconcile.mjs','stars/rooms.mjs','stars/service.mjs','stars/stage-voice.mjs','stars/stage.mjs','stars/stage-ktv.mjs','stars/tag-language.mjs','stars/tag-words.mjs','stars/topics.mjs','stars/ui.mjs','stars/universe.css','stars/work-picker.mjs','stars/workshop.mjs','stars/art/atlas.webp','stars/art/covers.webp','stars/art/extra.webp','stars/art/moments.svg','stars/art/nocturne.webp','stars/art/voyage.webp','radio.svg','cat.svg'].map(n=>'os/social/'+n),'os/call-practice.mjs','os/call-score.js','icons/icon-96.png'];
const linkApp='os/Link.html',linkClient=[linkApp,'os/link.css','os/link-directory.js','os/link.js','os/link-call.js','os/link-media.js','os/link-together.js','os/link-questions.mjs','os/link-practice-panel.mjs','os/link-practice.mjs','os/link-plans-panel.mjs','os/link-plans.mjs','os/link-agenda-panel.mjs','os/link-agenda.mjs','os/link-correction.mjs','os/link-correction-panel.mjs','os/link-book.mjs','os/link-book-panel.mjs','os/link-profile-review.mjs','os/finder/link.mjs','os/finder/link-panel.mjs','vendor/qrcode-generator/qrcode.js','os/shared/private-model.mjs','os/group-look.css','os/group-look.js'];
const groups='os/Group.html', groupFiles=[groups,'os/group.css','os/group.js','os/group-info.js','os/group-call-card.js','os/group-look.css','os/group-look.js','os/finder/group.mjs','os/skin/Group.css'];
const air='os/Air.html', sharedAudio='os/shared/voice.mjs';
const radioFiles=[air,'os/air/app.mjs','os/air/styles.css','os/air/dusk.svg','os/air/music.mjs','os/air/program.mjs',
  'os/air/script.mjs','os/air/poll.mjs','os/air/audition.mjs','os/air/replay.mjs','os/air/bookmarks.mjs', 'os/air/questions.mjs','os/air/session.mjs','os/air/strings.mjs','os/air/views.mjs','os/air/program-file.mjs','os/shared/markup.mjs','os/shared/uuid.mjs',sharedLive,sharedAudio,'os/stage/cast.mjs'];
const table='os/Table.html',trpg='os/TrpgClub.html',documents='os/Files.html',github='os/GitHub.html';
const music='os/OST.html';
const audioFiles=[music,'os/ost-page.js','os/ost-page.css','os/skin/OST.css'];
const shortcuts='os/Shortcuts.html';
const shortcutFiles=[shortcuts,'os/shortcuts-page.js','os/shortcuts.css','os/skin/Shortcuts.css'];
const weather='os/weather-bottle/wb-core.js';
const bottle=['os/weather-bottle/wb.js',weather,'os/weather-bottle/wb-shapes.js','os/weather-bottle/wb-tile-worker.js'];
const dedicated=[workspace,'os/workspace.js','os/workspace.css','os/skin/Workspace.css'];
const routine='os/Schedule.html',life='os/LifeFile.html',memfile='os/MemFile.html',groupCall='os/GroupCall.html',phone='os/TaPhone.html',clock='os/Clock.dc.html',dream='os/Dream.html',nocturne='os/Nocturne.html',read='os/Read.html';
const chatFiles=[
  ['os/chat-tidy.js','os/chat-tidy.css'],
  ['os/chat-chapters.js','os/chat-chapters.css'],
  ['os/chat-travel.js','os/travel-steps.js'],
  ['os/chat-more.js','os/chat-more.css'],
  ['os/chat-files.js','os/chat-files.css','os/chat-docs.js'],
  ['os/chat-forms.js','os/chat-forms.css'],
  ['os/chat-real.js','os/mood-store.js','os/state-engine.js'],
  ['os/chat-call.js','os/chat-call.css'],
  ['os/chat-gift.js','os/chat-gift.css'],
  ['os/chat-voice.js','os/chat-voice.css','os/voice-skin.js','os/voice-skin.css','yw-voice-out.js'],
  ['os/audio-chat.mjs'],
  ['os/chat-whisper.js'],
  ['os/chat-topics.js']
];
const cityTable=['os/travel/places-cn.mjs','os/travel/geo.mjs','os/travel/places.mjs'];   // 自動定位認城市的表：用過才整組留著
const topics=['os/topics-data.js','os/chat-topics.js','yw-hans.js'];
const walletDoc='os/Pay.html',walletFiles=[walletDoc,'os/pay.css','os/pay-ask.js','os/pay.js'];
const tutorial='os/FirstChat.dc.html',lessonFiles=[tutorial,'os/first-chat.js','os/first-chat.css'];
const sceneCoin='os/scenes/coin.mjs',sceneMap='os/scenes/views.mjs';
const sceneShared=['os/scenes/runtime.mjs','vendor/three/warmth-r186.mjs'];
const vitals='os/page-vitals.mjs',vitalLib='vendor/web-vitals/web-vitals.js';
const frameProbe='os/frame-run.mjs';
const retained={
  'scene-coin':[sceneCoin],'scene-map':[sceneMap],'scene-both':[sceneMap,sceneCoin],
  'scene-engine-outage':[sceneMap],'scene-runtime-outage':[sceneCoin],
  cadence:[frameProbe],'cadence-error':[frameProbe],
  vitals:[vitals],'vitals-lib':[vitals],'vitals-page':[vitals],
  wallet:[walletDoc],
  ...Object.fromEntries(walletFiles.flatMap((file,i)=>[['wallet-offline-'+i,[walletDoc]],['wallet-old-'+i,[walletDoc]]])),
  lesson:[tutorial],'lesson-script':[tutorial],'lesson-style':[tutorial],'lesson-page':[tutorial],
  'lesson-old-script':[tutorial],'lesson-old-style':[tutorial],'lesson-old-page':[tutorial],
  'picker-boards-outage':[],'picker-board-view-outage':[],'picker-widget-labels-outage':[],
  'picker-markup-outage':[],'picker-sheet-outage':[],'picker-merge-outage':[],'picker-text-outage':[],'picker-library-outage':[],'picker-memory-outage':[],'picker-notes-outage':[],'notebook-outage':[],
  designer:[designer],art:[art],skin:[skin],'all-art':[art,skin,designer],
  'art-outage':[art],'skin-outage':[skin],'css-outage':[designer],'editor-outage':[designer],
  music:[music],'music-outage':[music],'music-style-outage':[music],
  shortcuts:[shortcuts],'shortcuts-shell':[shortcuts],'shortcuts-outage':[shortcuts],
  'shortcuts-style-outage':[shortcuts],'device-style-outage':[],'weather-outage':[weather],
  'weather-bottle-outage':[bottle[0]],'weather-worker-outage':[bottle[0]],'weather-home-outage':[],
  'thread-old-script':[angel],'thread-old-page':[angel],'thread-old-core':[angel],'thread-old-space':[angel],'thread-old-people':[angel],
  angel:[angel],'angel-outage':[angel],'club-outage':[angel],'people-outage':[angel],
  stage:[stage],avatar:[avatar],viewer:[viewer],'studio-both':[stage,avatar,viewer],
  'story-outage':[stage],'stage-outage':[avatar],'wardrobe-outage':[stage],'stage-core-outage':[],'viewer-outage':[viewer],
  flow:[flow],runner:[runner],'flow-worker':[flow,runner,connect],'flow-outage':[flow],'runner-outage':[runner],
  widgets:[widgets],'widgets-office':[workspace,widgets],'widgets-outage':[widgets],'widgets-core-outage':[],
  school:[academy],course:[academy,lessons[0]],'school-outage':[academy],
  'course-outage':[academy,lessons[0]],'course-wrong':[academy,lessons[0]],'course-html':[academy,lessons[0]],
  sdk:[sdkEntries[0]],'sdk-lab':[center],'sdk-run':[sdkEntries[1]],'sdk-outage':[sdkEntries[0]],'sdk-core-outage':[],
  'live-outage':[air],'air-live-outage':[air],
  'museum-scene':[museum],'museum-style':[museum],'museum-shore':[museum],'museum-main':[museum],'museum-index':[museum],'museum-tidy':[museum],'museum-old':[museum],
  museum:[museum],'museum-feedback':[museum],'museum-skin':[museum],'museum-light':[museum],'museum-layout':[museum],'museum-lib':[museum],
  social:[socialApp],'social-missing':[socialApp],'social-styles':[socialApp],
  link:[linkApp],'link-window':[linkApp],'link-script':[linkApp],'link-style':[linkApp],'link-page':[linkApp],
  'link-questions':[linkApp],'link-practice':[linkApp],'link-panel':[linkApp],'link-shared':[linkApp],
  'link-plans':[linkApp],'link-plans-panel':[linkApp],'link-agenda':[linkApp],'link-agenda-panel':[linkApp],
  'link-correction':[linkApp],'link-correction-panel':[linkApp],
  'link-book':[linkApp],'link-topics':[linkApp],'link-profile':[linkApp],'link-finder':[linkApp],'link-finder-panel':[linkApp],
  groups:[groups],'groups-script':[groups],'groups-style':[groups],'groups-info':[groups],'groups-finder':[groups],'groups-skin':[groups],'groups-vn':[groups],
  air:[air],'air-with-table':[air,table,stage],'air-outage':[air],'air-voice-outage':[trpg],'air-cast-outage':[air],
  table:[table],trpg:[trpg],documents:[documents],github:[github],both:[trpg,table,workspace,documents],
  'table-outage':[trpg],'shared-outage':[table],'documents-outage':[workspace],'files-core-outage':[],
  'finder-outage':[],'finder-ui-outage':[],
  workspace:[workspace],'workspace-shell':[workspace],'workspace-outage':[workspace],
  'workspace-style-outage':[workspace],'workspace-mood-outage':[workspace],'workspace-album-outage':[workspace],
  dream:[dream],'dream-outage':[dream],'dream-privacy-outage':[dream],'dream-shell-outage':[],life:[life],routine:[routine],'week-outage':[routine],'routine-outage':[routine],phone:[phone],nocturne:[nocturne],read:[read],clock:[clock],'life-outage':[life],'phone-outage':[phone],'clock-outage':[clock],
  connect:[connect],identity:[identity],'connect-outage':[connect],'identity-outage':[identity],
  notes:[notes],'notes-shell':[notes],'notes-outage':[notes],'notes-client-outage':[notes],'notes-review-outage':[notes],
  'notes-dialog-outage':[notes],'notes-task-outage':[notes],'notes-pick-outage':[notes],'notes-model-outage':[notes],
  album:[album],settings:[settings],world:[world],combined:[notes,world,album,settings,connect,identity,life,routine,phone,nocturne,read,clock,dream,workspace,shortcuts,music,angel],
  abandoned:[notes,album],
  'album-outage':[album,world],'world-outage':[world,settings],'settings-outage':[settings,notes],
  'privacy-outage':[], 'device-outage':[notes], 'collector-outage':[], 'locate-outage':[],
  'guest-outage':[], 'link-outage':[], 'subscription-outage':[], 'agent-outage':[], 'ring-outage':[], 'taphone-outage':[], 'soul-outage':[],
  'vault-outage':[], 'mcp-outage':[],
  'tidy-outage':['os/chat-tidy.js'], 'voice-outage':['os/chat-voice.js'], 'topic-outage':['os/topics-data.js']
};
const outage={
  ...Object.fromEntries(walletFiles.flatMap((file,i)=>[['wallet-offline-'+i,file],['wallet-old-'+i,file]])),
  'scene-engine-outage':sceneShared[1],'scene-runtime-outage':sceneShared[0],
  'cadence-error':frameProbe,
  'vitals-lib':vitalLib,'vitals-page':vitals,
  'thread-old-script':threadScript,'thread-old-page':angel,'thread-old-core':threadFiles[1],'thread-old-space':threadFiles[2],'thread-old-people':threadFiles[3],
  'lesson-script':'os/first-chat.js','lesson-style':'os/first-chat.css','lesson-page':tutorial,
  'lesson-old-script':'os/first-chat.js','lesson-old-style':'os/first-chat.css','lesson-old-page':tutorial,
  'picker-boards-outage':'yw-cloud-boards.mjs','picker-board-view-outage':'yw-cloud-board-view.mjs','picker-widget-labels-outage':'os/shared/widget-labels.mjs',
  'picker-markup-outage':'os/shared/markup.mjs','picker-sheet-outage':'yw-cloud-choice.mjs','picker-merge-outage':'yw-cloud-merge.mjs','picker-text-outage':'yw-cloud-text.mjs','picker-library-outage':'yw-cloud-library.mjs','picker-memory-outage':'yw-cloud-memory.mjs','picker-notes-outage':'yw-cloud-notes.mjs','notebook-outage':'os/notes/book.mjs',
  'story-outage':'os/stage/picture.mjs','stage-outage':'os/stage/app.mjs','wardrobe-outage':'os/wardrobe.js?v=20261221looks','stage-core-outage':'yw-stage.js',
  'viewer-outage':'os/avatar-stage.js?v=20261221role',
  'art-outage':'theme-studio/boards.mjs','skin-outage':'theme-studio/persistence.mjs',
  'css-outage':'theme-studio/studio.css','editor-outage':'theme-studio/art-editor.mjs',
  'flow-outage':'os/flow/tasks.mjs','runner-outage':'os/flow/runtime.mjs',
  'widgets-outage':'os/widgets/cards.mjs','widgets-core-outage':'yw-widgets.js',
  'school-outage':'os/academy/exam.mjs','course-outage':lessons[0],
  'sdk-outage':'os/developer/player.mjs','sdk-core-outage':'yw-extensions.js',
  'live-outage':sharedLive,'air-live-outage':sharedLive,
  'museum-scene':'os/memory-3d.js','museum-style':'os/memory.css','museum-shore':'os/memory-shore.js','museum-main':'os/memory.js','museum-index':'os/memory-vec.js','museum-tidy':'os/memory-tidy.js','museum-old':'os/memory-vec.js',
  'museum-feedback':'os/memory-eyes.js','museum-skin':'os/skin/Memory.css',
  'museum-light':'os/memory-3d-lite.js','museum-layout':'os/memory-layout.mjs','museum-lib':'vendor/three/three.min.js',
  'social-missing':'os/social/feed.mjs','social-styles':'os/social/style.css',
  'link-window':'os/link-directory.js','link-script':'os/link.js','link-style':'os/link.css','link-page':linkApp,
  'link-questions':'os/link-questions.mjs','link-practice':'os/link-practice.mjs','link-panel':'os/link-practice-panel.mjs','link-shared':'os/shared/private-model.mjs',
  'link-plans':'os/link-plans.mjs','link-plans-panel':'os/link-plans-panel.mjs',
  'link-agenda':'os/link-agenda.mjs','link-agenda-panel':'os/link-agenda-panel.mjs',
  'link-correction':'os/link-correction.mjs','link-correction-panel':'os/link-correction-panel.mjs',
  'link-book':'os/link-book.mjs','link-topics':'os/link-book-panel.mjs','link-profile':'os/link-profile-review.mjs',
  'link-finder':'os/finder/link.mjs','link-finder-panel':'os/finder/link-panel.mjs',
  'groups-script':'os/group.js','groups-style':'os/group.css','groups-info':'os/group-info.js','groups-finder':'os/finder/group.mjs','groups-skin':'os/skin/Group.css','groups-vn':'os/vn-entry.js',
  'air-outage':'os/air/music.mjs','air-voice-outage':sharedAudio,'air-cast-outage':'os/stage/cast.mjs',
  'table-outage':'os/table/workshop.mjs','shared-outage':'os/shared/markup.mjs',
  'documents-outage':'os/files.mjs','files-core-outage':'yw-files.js',
  'finder-outage':'os/finder/catalog.mjs','finder-ui-outage':'os/finder/panel.mjs',
  'people-outage':'os/angel/an-people.js?v=20270101cards',
  'angel-outage':'os/angel/an-settings.js?v=20261221slots','club-outage':'os/angel/an-club.js?v=20261222myday',
  'music-outage':'os/ost-page.js','music-style-outage':'os/skin/OST.css',
  'shortcuts-outage':'os/shortcuts-page.js','shortcuts-style-outage':'os/skin/Shortcuts.css',
  'device-style-outage':'os/skin/Device.css','weather-outage':weather,
  'weather-bottle-outage':bottle[2],'weather-worker-outage':bottle[3],'weather-home-outage':'os/weather-bottle/home-widget.js',
  'workspace-outage':'os/workspace.js','workspace-style-outage':'os/skin/Workspace.css',
  'workspace-mood-outage':'os/mood-store.js','workspace-album-outage':'os/album-store.js',
  'tidy-outage':'os/chat-tidy.js','voice-outage':'os/chat-voice.css','topic-outage':'os/topics-data.js',
  'dream-privacy-outage':'os/dream-sharing.mjs','dream-outage':'os/dream.js?v=20261221grant','dream-shell-outage':'os/dream-store.js',
  'week-outage':'os/schedule-week.mjs','routine-outage':'os/schedule.js?v=20261221impact',
  'life-outage':'os/lifefile.js?v=20261221find','phone-outage':'os/ta-phone.js','clock-outage':'os/clock3d.js',
  'agent-outage':'os/phone-agent.js','ring-outage':'yw-ring.js','taphone-outage':'yw-taphone.js','soul-outage':'yw-living-soul.js',
  'connect-outage':'os/connect.js?v=20261216-mobile1','identity-outage':'os/identity.js?v=20261208a',
  'notes-outage':'os/notes-merge.js','notes-client-outage':'os/notes/panel.mjs',
  'notes-dialog-outage':'os/notes/dialog.mjs','notes-task-outage':'os/notes/tasks.mjs','notes-pick-outage':'os/notes/task-panel.mjs',
  'notes-review-outage':'os/notes/assistant.mjs','notes-model-outage':'os/shared/private-model.mjs','album-outage':'os/album-store.js',
  'world-outage':'os/context-menu.js','settings-outage':'os/skin/Settings.css',
  'privacy-outage':'os/proactive.js?v=20261217b','device-outage':'os/device-page.js',
  'collector-outage':'yw-percept-collect.js','locate-outage':'yw-locate.js',
  'link-outage':'os/link-api.js','guest-outage':'os/link-guests.js','subscription-outage':'yowen-supabase.js',
  'vault-outage':'os/mcp-vault.js','mcp-outage':'os/mcp.js'};
const firstUse=['new','new-private','new-vary','new-wrong-mime','new-offline'];
const successful=['wallet','scene-coin','scene-map','scene-both','vitals','cadence','lesson','museum','groups','link','social','school','course','sdk','sdk-lab','sdk-run','flow','runner','flow-worker','widgets','widgets-office','designer','art','skin','all-art','air','air-with-table','stage','avatar','viewer','studio-both','table','trpg','documents','github','both','angel','music','shortcuts','shortcuts-shell','workspace','workspace-shell','life','routine','phone','nocturne','read','clock','dream','connect','identity',...firstUse,'ok','notes','notes-shell','album','settings','world','combined','abandoned'];
const cityView=["neon-rpg.js","neon-rpg.css","neon-iso25d.css","neon-galgame.css","yw-closet.css","neon-upgrade.js","neon-iso25d.js","neon-galgame.js","yw-closet.js","neon-upgrade.css","yw-city3d-guard.js"];
function resource(path,content='',headers={}){
  const url=scope+path;
  path=path.split('?')[0];
  const type=path==='os/finder/cmu-en.bin'?'application/octet-stream':path==='os/finder/jyutping.json'?'application/json':path.endsWith('.wasm')?'application/wasm':path.endsWith('.css')?'text/css':path.endsWith('.html')?'text/html':'text/javascript';
  const res=new Response(content,{headers:{'content-type':type,etag:'"fixture"',...headers}});
  return Object.defineProperties(res,{type:{value:'basic'},url:{value:url}});
}
function fixture(mode,crypto=webcrypto,source=src){
  const previous='yw-shell-older';
  const stores=new Map();
  if(!firstUse.includes(mode)){
    stores.set(previous,new Map(['index.html','index.app.js','yw-sqlite.wasm'].map(path=>[scope+path,resource(path,path)])));
    stores.set('yw-pages-older',new Map());
    for(const entry of retained[mode]||[]){
      const fromShell=mode==='shortcuts-shell'||mode==='notes-shell'||mode==='workspace-shell'||(mode==='combined'&&[world,settings].includes(entry));
      stores.get(fromShell?previous:ordinary).set(scope+entry,resource(entry));
    }
  }
  if (mode==='abandoned') {
    stores.set('yw-shell-halfway',new Map([[scope+'index.app.js',resource('index.app.js','partial')]]));
    stores.set('yw-shell-empty',new Map());
  }
  const unrelated='separate-app-data';
  const intact=new Map();
  stores.set(unrelated,intact);
  let skips=0,claimed=0,conditional=0;
  const validators=new Map();
  const network=[],listeners={},requests=[];
  const caches={
    async keys(){
      if(mode==='unreadable')throw Error('cache directory unavailable');
      return [...stores.keys()];
    },
    async delete(name){return stores.delete(name);},
    async open(name){
      if(!stores.has(name))stores.set(name,new Map());
      const items=stores.get(name);
      return {
        async match(url){return items.get(url);},
        async add(){assert.fail('the offline page must be checked before writing');},
        async put(url,file){
          if(['startup-write','playback-write'].includes(mode)&&url.endsWith('/yw-voice-out.js'))throw new DOMException('full','QuotaExceededError');
          if(mode==='optional-write'&&url.endsWith('/wb-3d-parts.js'))throw new DOMException('full','QuotaExceededError');
          if(mode==='full'&&url.endsWith('/os/Main.dc.html'))throw new DOMException('full','QuotaExceededError');
          items.set(url,file);
        }
      };
    }
  };
  const self={
    crypto,registration:{scope},location:new URL(scope),
    navigator:{onLine:mode!=='disconnected',storage:{async estimate(){return {quota:100,usage:mode==='low'?81:12};}},connection:{saveData:mode==='save-data'}},
    skipWaiting(){skips++;}, clients:{async claim(){claimed++;}},
    addEventListener(name,fn){listeners[name]=fn;}
  };
  async function fetch(url,init){
    assert.ok(url.startsWith(scope));
    const path=url.slice(scope.length);
    network.push(path);
    if(mode==='checkout-disconnected' && path==='index.html')self.navigator.onLine=false;
    if((path==='os/tutorial.json'||path==='yowen-id.css'||path==='icons/icon-96.png') && init?.credentials==='omit'){
      assert.equal(init.redirect,'error');
      const type=path.endsWith('.css')?'text/css':path.endsWith('.png')?'image/png':'application/json';
      if(mode==='offline:'+path)return new Response('offline',{status:503});
      const body=readFileSync(new URL('../../'+path,import.meta.url));
      if(mode==='stale:'+path)body[1]^=1;
      if(mode==='private:'+path)return resource(path,body,{'content-type':type,'cache-control':'private'});
      return resource(path,body,{'content-type':mode==='html:'+path?'text/html':type});
    }
    if(path==='os/ja-reading.js'){
      assert.equal(init.redirect,'error');
      assert.equal(init.credentials,'omit');
      const body=readFileSync(new URL('../../'+path,import.meta.url));
      if(mode==='reading-stale')body[7]^=1;
      return resource(path,body);
    }
    if(path==='os/vn-entry.js'){
      assert.equal(init.credentials,'omit');
      assert.equal(init.redirect,'error');
      if(mode==='groups-vn')return new Response('offline',{status:503});
      return resource(path,readFileSync(new URL('../../'+path,import.meta.url)));
    }
    if(callModels.includes(path)||path==='os/call-review.mjs'||callView.includes(path) || path==='os/stk-plus.js' || path==='os/douyin-together.js' || path==='os/emoji.js' || path==='os/emoji-art.js' || path.startsWith('os/vn') || path==='yw-discover.js' || path==='os/w3d-gpu.js' || path==='yw-cohab.css' || path==='yw-cohab.js' || path==='os/pc-studio.mjs' || path==='yw-pcstudio.js'){
      assert.equal(init.redirect,'error');
      assert.equal(init.credentials,'omit');
      assert.ok(init.signal);
      const body=readFileSync(new URL('../../'+path,import.meta.url));
      if(mode==='scene-cut'&&path==='os/vn-art.js')return new Response('offline',{status:503});
      if(mode==='story-changed' || (mode==='call-cut' && path==='yw-call-l2d.js'))body[17]^=1;
      return resource(path,body);
    }
    if(path==='os/abyss-scene.js' || path.startsWith('os/opening/') || /^os\/ime\/(zh|ja|ko|hw|hw-worker)\.js$/.test(path) || entryFiles.includes(path) || path==='os/pet.js' || path==='os/pet-desktop.mjs' || path==='os/pinch-view.js'){
      assert.equal(init.redirect,'error');
      assert.equal(init.credentials,'omit');
      const body=readFileSync(new URL('../../'+path,import.meta.url));
      if(mode==='view-html')return resource(path,body,{'content-type':'text/html'});
      if(mode==='view-changed' || mode==='pinch-changed' && path==='os/pinch-view.js' ||
         mode==='keyboard-changed' && path==='os/ime/zh.js')body[17]^=1;
      return resource(path,body);
    }
    if(cityView.includes(path) && init?.credentials==='omit'){
      assert.equal(init.redirect,'error');
      assert.ok(init.signal);
      const body=bytesOf(path);
      if(mode==='city-cut' && path==='neon-iso25d.js')return resource(path,body.subarray(0,-1));
      if(mode==='city-mime' && path==='yw-closet.css')return resource(path,body,{'content-type':'text/html'});
      return resource(path,body);
    }
    if(path==='os/char-alts.js' && init?.credentials==='omit'){
      assert.equal(init.redirect,'error');
      assert.ok(init.signal);
      const data=readFileSync(new URL('../../'+path,import.meta.url));
      if(mode==='moments-cut')return resource(path,data.subarray(0,-1));
      return resource(path,data);
    }
    if(/^avatars\/angel-a\d\d\.webp$/.test(path)){
      assert.equal(init.redirect,'error');
      assert.equal(init.credentials,'omit');
      assert.ok(init.signal);
      const data=readFileSync(new URL('../../'+path,import.meta.url));
      if(mode==='portrait-truncated')return resource(path,data.subarray(0,-1),{'content-type':'image/webp'});
      if(mode==='portrait-bad-mime')return resource(path,data,{'content-type':'text/javascript'});
      return resource(path,data,{'content-type':'image/webp'});
    }
    if(path.startsWith('os/skin/green-apple/')){
      assert.equal(init.redirect,'error');
      assert.equal(init.credentials,'omit');
      assert.ok(init.signal);
      const data=readFileSync(new URL('../../'+path,import.meta.url));
      if(mode==='art-cut')return resource(path,data.subarray(0,-1),{'content-type':'image/webp'});
      if(mode==='art-changed')data[0]^=1;
      if(mode==='art-private')return resource(path,data,{'content-type':'image/webp','cache-control':'private'});
      return resource(path,data,{'content-type':mode==='art-type'?'text/html':'image/webp'});
    }
    if(path===roster){
      assert.equal(init.redirect,'error');
      assert.equal(init.credentials,'omit');
      assert.ok(init.signal);
      if(mode==='pack-outage')return new Response('unavailable',{status:503});
      const data=mode==='pack-cut'?roleData.subarray(0,-1):Buffer.from(roleData);
      if(mode==='pack-other')data[24]^=1;
      const headers={'content-type':mode==='pack-html'?'text/html':'application/octet-stream'};
      if(mode==='pack-private')headers['cache-control']='private';
      if(mode==='pack-range')headers['Content-Range']='bytes 0-42/1700';
      return resource(path,data,headers);
    }
    if(mode.startsWith('renderer-') && path==='os/weather-bottle/wb-3d.js'){
      requests.push({path,credentials:init.credentials,redirect:init.redirect,cache:init.cache});
      if(mode==='renderer-offline')throw new TypeError('offline');
      const bytes=bytesOf(path);
      if(mode==='renderer-stale')return resource(path,Buffer.alloc(bytes.length));
      if(mode==='renderer-private')return resource(path,bytes,{'Cache-Control':'private'});
      if(mode==='renderer-html')return resource(path,bytes,{'Content-Type':'text/html'});
      if(mode==='renderer-redirected')return Object.defineProperty(resource(path,bytes),'redirected',{value:true});
      if(mode==='renderer-wrong-url')return resource(path+'?other',bytes);
      if(mode==='renderer-varies')return resource(path,bytes,{Vary:'Cookie'});
      if(mode==='renderer-partial')return resource(path,bytes,{'Content-Range':'bytes 0-5/7'});
      return resource(path,bytes);
    }
    if(lessons.includes(path)){
      assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');
      if(mode==='course-outage')return new Response('unavailable',{status:503});
      const bytes=readFileSync(new URL('../../'+path,import.meta.url));
      const content=mode==='course-wrong'?Buffer.alloc(bytes.length):bytes;
      return resource(path,content,{'content-type':mode==='course-html'?'text/html':'application/json'});
    }
    if(mode.startsWith('playback-')&&path==='yw-voice-out.js'){
      requests.push({path,redirect:init?.redirect,credentials:init?.credentials});
      assert.ok(init.signal);
      assert.equal(init.cache,'no-cache');
      if(mode==='playback-cut')throw new TypeError('disconnected');
      if(mode==='playback-outage')return new Response('busy',{status:503});
      const data=bytesOf(path);
      if(mode==='playback-private')return resource(path,data,{'Cache-Control':'private'});
      if(mode==='playback-partial')return resource(path,data,{'Content-Range':'bytes 0-42/1700'});
      if(mode==='playback-old')return resource(path,Buffer.alloc(data.length));
      if(mode==='playback-html')return resource(path,data,{'Content-Type':'text/html'});
      if(mode==='playback-wrong-url')return resource(path+'?stale=1',data);
      if(mode==='playback-vary')return resource(path,data,{vary:'Cookie'});
      if(mode==='playback-redirect')return Object.defineProperty(startupFile(path),'redirected',{value:true});
      return startupFile(path);
    }
    if(mode.startsWith('checkout-') && ['os/shop-agent.js','yw-hans.js'].includes(path)){
      requests.push({path,redirect:init?.redirect,credentials:init?.credentials});
      assert.equal(init.cache,'no-cache');
      if(mode==='checkout-dropped')return new Response('unavailable',{status:503});
      if(mode==='checkout-old')return resource(path,Buffer.alloc(bytesOf(path).length));
      if(mode==='checkout-private')return resource(path,bytesOf(path),{'Cache-Control':'private'});
      if(mode==='checkout-vary')return resource(path,bytesOf(path),{Vary:'Cookie'});
      if(mode==='checkout-html')return resource(path,bytesOf(path),{'content-type':'text/html'});
      return startupFile(path);
    }
    if(mode.startsWith('profile-')&&['os/mcp-chat.js','os/shop-chat.js','os/snoop-chat.js'].includes(path)){
      requests.push({path,redirect:init?.redirect,credentials:init?.credentials});
      if(path==='os/mcp-chat.js'){
        if(mode==='profile-private')return resource(path,bytesOf(path),{'Cache-Control':'private'});
        if(mode==='profile-error')return new Response('busy',{status:503});
        if(mode==='profile-late')await new Promise(resolve=>init.signal.addEventListener('abort',resolve,{once:true}));
        if(mode==='profile-html')return resource(path,bytesOf(path),{'content-type':'text/html'});
        if(mode==='profile-old')return resource(path,Buffer.alloc(bytesOf(path).length));
        if(mode==='profile-redirected')return Object.defineProperty(startupFile(path),'redirected',{value:true});
        if(mode==='profile-cut')throw new TypeError('disconnected');
      }
      return startupFile(path);
    }
    if(init?.headers?.['If-None-Match'])validators.set(path,init.headers['If-None-Match']);
    if(firstUse.includes(mode)){
      if(mode==='new-offline')throw new TypeError('offline');
      if(mode==='new-private')return resource(path,'account',{'Cache-Control':'private'});
      if(mode==='new-vary')return resource(path,'account',{Vary:'Cookie'});
      if(mode==='new-wrong-mime')return resource(path,'unavailable',{'Content-Type':'text/plain'});
    }
    if(path==='index.html')return resource(path,mode==='mismatch'?'old build':mode==='mismatch-pack'?document.replace(roster,'other.bin'):document);
    if(mode==='versioned-type'&&path.startsWith('os/proactive.js?'))return resource(path,'error page',{'content-type':'text/html'});
    if((mode==='museum-old'||mode.startsWith('thread-old-')||mode.startsWith('wallet-old-')||mode.startsWith('lesson-old-')) && path===outage[mode]){
      const stale=readFileSync(new URL('../../'+path,import.meta.url));
      stale[17]^=1;
      return resource(path,stale);
    }
    if(outage[mode]===path)return new Response('busy',{status:503});
    if(path==='os/chat-tidy.js'&&mode.startsWith('revalidate-')){
      const headers={
        'revalidate-mismatched':{etag:'"another"'},
        'revalidate-private':{'Cache-Control':'private'},
        'revalidate-vary':{vary:'Cookie'},
        'revalidate-weak':{etag:'W/"fixture"'},
        'revalidate-newer':{'last-modified':'Fri, 18 Dec 2026 10:00:00 GMT'}
      }[mode];
      const reply=new Response(null,{status:304,headers});
      return mode==='revalidate-redirect'?Object.defineProperty(reply,'redirected',{value:true}):reply;
    }
    if(path==='index.app.js'){
      if(mode==='outage')return new Response('unavailable',{status:503});
      if(mode==='private')return resource(path,'private',{'cache-control':'private, no-store'});
      if(mode==='wrong-type')return resource(path,'error page',{'content-type':'text/html'});
      if(mode==='cut')throw new TypeError('disconnected');
    }
    if(path===angel || threadFiles.includes(path) || walletFiles.includes(path) || lessonFiles.includes(path) || accountScripts.includes(path) || path==='os/lib/dc-runtime.js' || ['os/memory.js','os/memory-vec.js','os/memory-tidy.js','os/memory-shore.js','os/memory-3d.js','os/memory-3d-lite.js','os/memory.css'].includes(path)){
      assert.equal(init?.credentials,'omit');
      assert.equal(init?.redirect,'error');
      const bytes=readFileSync(new URL('../../'+path,import.meta.url));
      if(mode==='stale:'+path)bytes[0]^=1;
      if(mode==='private:'+path)return resource(path,bytes,{'cache-control':'no-store'});
      if(mode==='offline:'+path)throw new TypeError('offline');
      return resource(path,bytes);
    }
    if(['os/wx-themes.js','yw-voice-out.js','yw-voice-api.js','yw-moss-live.js','yw-stt.js','yw-audio.js'].includes(path))return resource(path,readFileSync(new URL('../../'+path,import.meta.url)));
    if(init?.headers?.['If-None-Match']==='"fixture"'){conditional++;return new Response(null,{status:304});}
    return resource(path,path);
  }
  const required=vm.runInNewContext(source+'\n;({STARTUP_VERSION,CALL_COPIES,STARTUP_COPIES,PUBLIC_COPIES,REOPEN,SHELL_LIST,APP_REOPEN,ALBUM_BUNDLE,WARM_LIST,LAZY_REOPEN,carryPublic,ENTRY_ALIASES,resolvePinnedFile})',{self,caches,fetch,URL,Response,AbortController,setTimeout,clearTimeout});
  async function dispatch(name,data,ports=[]){
    const jobs=[];
    listeners[name]({data,ports,waitUntil(job){jobs.push(job);}});
    await Promise.all(jobs);
  }
  return {required,network,requests,validators,stores,dispatch,previous,verify(){
    assert.equal(stores.get(unrelated),intact);
    if(firstUse.includes(mode)){
      assert.deepEqual([...(stores.get(current)?.keys()||[])],mode==='new'?[scope+'offline.html']:[]);
      assert.deepEqual(network,['offline.html']);
    }else if(successful.includes(mode)){
      const apps=retained[mode]||[];
      // A validator only describes a past response. The compiled lesson,
      // like a course, requires verified bytes even for the document.
      assert.equal(conditional,2+apps.filter(p=>!lessons.includes(p)&&p!==tutorial&&p!==walletDoc&&p!==angel).length);
      if(apps.includes(walletDoc))for(const path of walletFiles){
        const file=stores.get(current).get(scope+path);
        assert.ok(file && file.status===200,'missing wallet asset '+path);
      }
      if(apps.includes(tutorial))for(const path of lessonFiles){
        const delivered=stores.get(current).get(scope+path);
        assert.ok(delivered && delivered.status===200,'missing lesson '+path);
        assert.equal(delivered.headers.get('content-type'),path.endsWith('.html')?'text/html':path.endsWith('.css')?'text/css':'text/javascript');
      }
      const expected=new Set(required.REOPEN);
      // Check the exact document set independently of the worker manifest.
      const entries=new Set(apps);
      if(sdkEntries.some(name=>entries.has(name)))for(const doc of sdkEntries)entries.add(doc);
      if(entries.has(flow))entries.add(runner);
      if(entries.has(designer)){entries.add(art);entries.add(skin);}
      if(entries.has(table)||entries.has(trpg)){entries.add(table);entries.add(trpg);entries.add(documents);}
      if(entries.has(stage)||entries.has(avatar)) {
        for (const name of [stage,avatar,viewer,documents])entries.add(name);
      }
      if(entries.has(workspace)||entries.has(documents)){entries.add(workspace);entries.add(documents);}
      if(entries.has(github))entries.add(documents);   // 看完改動會到虛擬檔案，工作空間不必一起裝
      // A previously used social app also needs its workspace receipt.
      // This alone must not install the optional Files app.
      if(entries.has(angel)){
        entries.add(workspace);
        entries.add(center); // launchURL can route a receipt via the chat pack
      }
      for(const bundle of required.APP_REOPEN){
        const wanted=apps.includes(bundle[0]) || (bundle[0]===center && apps.includes(angel));
        assert.equal(stores.get(current).has(scope+bundle[0]),entries.has(bundle[0]),bundle[0]);
        if(wanted)for(const path of bundle)expected.add(scope+path);
      }
      assert.deepEqual([...stores.get(current).keys()].sort(),[...expected].sort());
      assert.equal(network.length,expected.size,'shared code must be staged only once');
      assert.equal(network.at(-1),'index.html');
      assert.equal([...stores.get(current).keys()].at(-1),scope+'index.html');
      assert.ok(!stores.has('yw-shell-halfway')&&!stores.has('yw-shell-empty'));
      assert.ok(!stores.has(previous) && !stores.has('yw-pages-older'));
    }else{
      assert.ok(!stores.has(current),mode);
      assert.equal(stores.get(previous).size,3);
      assert.ok(stores.has('yw-pages-older'));
      if(['unreadable','save-data','low'].includes(mode))assert.deepEqual(network,[]);
    }
    if(outage[mode]){
      assert.ok(network.includes(outage[mode]));
      for(const entry of retained[mode])assert.ok(stores.get(ordinary).has(scope+entry));
    }
    assert.equal(skips,Number(successful.includes(mode)));
    assert.equal(claimed,skips);
  }};
}

for(const mode of [...successful,...Object.keys(outage),'course-wrong','course-html','unreadable','low','save-data','outage','wrong-type','versioned-type','private','full','cut','mismatch','mismatch-pack']){
  const t=fixture(mode,(mode.startsWith('course')||mode.startsWith('museum'))?webcrypto:undefined);
  if(mode==='new'){
    const {REOPEN,SHELL_LIST}=t.required;
    assert.equal(new Set(REOPEN).size,REOPEN.length);
    assert.equal(new Set(SHELL_LIST).size,SHELL_LIST.length);
    const listed=new Set(SHELL_LIST);
    const {APP_REOPEN,ALBUM_BUNDLE,WARM_LIST}=t.required;
    // The shared escaping helper is also a direct dependency of the cloud
    // selection dialog. No other optional view or renderer should warm.
    const pickerHelper='os/shared/markup.mjs';
    for(const path of [pickerHelper,'yw-cloud-boards.mjs','yw-cloud-board-view.mjs','os/shared/widget-labels.mjs','yw-cloud-choice.mjs','yw-cloud-merge.mjs','yw-cloud-text.mjs','yw-cloud-memory.mjs','yw-cloud-library.mjs','yw-cloud-notes.mjs','os/notes/book.mjs','yw-cloud-save.js','yw-files.js']){
      assert.ok(WARM_LIST.includes(scope+path)&&REOPEN.includes(scope+path),'cloud picker requires '+path);
    }
    const usedNotes=APP_REOPEN.find(b=>b[0]===notes);
    for(const file of ['os/notes/assistant.mjs','os/notes/panel.mjs','os/shared/private-model.mjs','os/notes/dialog.mjs','os/notes/task-panel.mjs','os/notes/tasks.mjs']){
      assert.ok(usedNotes.includes(file)&&listed.has(scope+file)&&!WARM_LIST.includes(scope+file),file);
    }
    const unzip=scope+'vendor/fflate/fflate.umd.js';
    assert.ok(REOPEN.includes(unzip)&&WARM_LIST.includes(unzip),'role archive fallback must work even if Flow was never opened');
    assert.ok(!APP_REOPEN.flat().includes('vendor/fflate/fflate.umd.js'),'one shared copy');
    for(const file of ['os/chat-search-worker.js','os/chat-search-index.mjs','os/chat-search.js'])
      assert.ok(REOPEN.includes(scope+file)&&WARM_LIST.includes(scope+file),file+' required for offline chat search');
    assert.ok(REOPEN.includes(scope+'yw-tutorial.js'),'the entry must work on the first offline boot after upgrade');
    assert.deepEqual(Array.from(APP_REOPEN.find(b=>b[0]===walletDoc)),walletFiles);
    assert.deepEqual(Array.from(APP_REOPEN.find(b=>b[0]===tutorial)),lessonFiles);
    for (const path of lessonFiles) assert.ok(!WARM_LIST.includes(scope+path)&&!REOPEN.includes(scope+path),'lazy '+path);
    for(const entry of [sceneMap,sceneCoin]) {
      assert.deepEqual(Array.from(APP_REOPEN.find(b=>b[0]===entry)),[entry,...sceneShared]);
      for (const path of [entry,...sceneShared]) {
        assert.ok(!WARM_LIST.includes(scope+path)&&!REOPEN.includes(scope+path),path);
        assert.ok(listed.has(scope+path)&&statSync(new URL("../../"+path,import.meta.url)).isFile(),path);
      }
    }
    assert.deepEqual(Array.from(APP_REOPEN.find(b=>b[0]===vitals)),[vitals,vitalLib]);
    assert.deepEqual(Array.from(APP_REOPEN.find(b=>b[0]===frameProbe)),[frameProbe]);
    assert.ok(listed.has(scope+frameProbe)&&statSync(new URL("../../"+frameProbe,import.meta.url)).isFile());
    for (const path of [vitals,vitalLib,frameProbe]) assert.ok(!WARM_LIST.includes(scope+path)&&!REOPEN.includes(scope+path),'lazy '+path);
    assert.deepEqual(Array.from(APP_REOPEN,b=>b[0]).sort(),[cityView[0],'os/pet.js','os/Voice.html','os/Letters.dc.html','os/Music.dc.html','os/Moments.dc.html',sceneMap,sceneCoin,vitals,frameProbe,tutorial,walletDoc,'os/Onboarding.dc.html',games,hub,museum,groups,linkApp,socialApp,academy,...lessons,...sdkEntries,center,notes,world,album,connect,identity,life,memfile,groupCall,routine,'os/Gifts.html',phone,nocturne,read,clock,dream,workspace,shortcuts,music,angel,air,trips,table,trpg,documents,github,stage,avatar,viewer,art,skin,designer,widgets,'os/LockScreen.html',flow,runner].sort());
    assert.ok(APP_REOPEN.find(b=>b[0]===groupCall).includes('os/voice-stream.js'),'group calls reopen with the streaming decoder');
    const guide=APP_REOPEN.find(b=>b[0]==='os/Onboarding.dc.html');
    for (const file of guide) {
      assert.ok(listed.has(scope+file)&&statSync(new URL('../../'+file,import.meta.url)).isFile(),file);
      assert.ok(!WARM_LIST.includes(scope+file),'guide assets are loaded on demand: '+file);
    }
    for (const code of ['zh-Hant','zh-Hans','ja','ko','en'])assert.ok(guide.includes('os/onboarding/'+code+'.json'));
    assert.deepEqual(Array.from(APP_REOPEN.find(b=>b[0]===academy)).sort(),[...courseFiles].sort());
    const dynamic=JSON.parse(readFileSync(new URL('../../native/scripts/offline-assets.json',import.meta.url),'utf8'));
    // A previous release could cache the page without a separate adapter.
    for (const [page,name] of Object.entries({Main:'chat', Settings:'settings', Letters:'letters', Music:'music', Clock:'clock', Moments:'moments'})) {
      const path='os/'+page+'.dc.html', script='os/adapt/'+name+'.js';
      const html=readFileSync(new URL('../../'+path,import.meta.url),'utf8');
      const bundle=new Set([...REOPEN,...Array.from(APP_REOPEN.find(b=>b[0]===path)||[],p=>scope+p)]);
      assert.ok(bundle.has(scope+script)&&listed.has(scope+script),'upgrade '+script);
      const mode=page==='Main'?' defer fetchpriority="high"':'';
      assert.equal(html.split('<script'+mode+' src="adapt/'+name+'.js"></script>').length,2,script);
      if (page==='Music'||page==='Clock'||page==='Letters') assert.ok(!WARM_LIST.includes(scope+script),'lazy '+script);
      for(const [,ref] of html.matchAll(/<(?:script|link)\b[^>]*(?:src|href)="([^"]+\.(?:js|css))(?:\?v=[a-f0-9]{20})?"/g)) {
        const url=new URL(ref,scope+path).href;
        // Main loads the optional reader only on disclosure. Groups
        // still carry and pin it as part of their offline bundle.
        if (page==='Main') assert.notEqual(ref,'ja-reading.js');
        assert.ok(bundle.has(url),path+' needs '+ref);
      }
    }
    const social=APP_REOPEN.find(b=>b[0]===angel);
    for(let i=1;i<=16;i++){
      const path='avatars/angel-a'+String(i).padStart(2,'0')+'.webp';
      assert.ok(social.includes(path)&&listed.has(scope+path)&&statSync(new URL('../../'+path,import.meta.url)).isFile(),path);
      assert.ok(!WARM_LIST.includes(scope+path)&&!REOPEN.includes(scope+path),'lazy '+path);
    }
    const available=new Set([...REOPEN,...APP_REOPEN.flat().map(path=>scope+path),...bottle.map(p=>scope+p)]);
    for(const path of Object.values(dynamic).flat()) {
      assert.ok(available.has(scope+path),'the site also needs the mobile resource '+path);
      assert.ok(listed.has(scope+path)&&statSync(new URL('../../'+path,import.meta.url)).isFile(),path);
    }
    assert.deepEqual(Array.from(APP_REOPEN.find(b=>b[0]===music)),audioFiles);
    assert.ok(REOPEN.includes(scope+'os/ost.js'));
    for(const path of [...audioFiles,...shortcutFiles,...bottle]) {
      assert.ok(!WARM_LIST.includes(scope+path)&&!REOPEN.includes(scope+path),'optional '+path);
    }
    assert.deepEqual(Array.from(APP_REOPEN.find(b=>b[0]===shortcuts)),shortcutFiles);
    assert.ok(REOPEN.includes(scope+'os/mcp-agent.js'));
    for (const entry of [flow,runner]) {
      const group=APP_REOPEN.find(b=>b[0]===entry);
      const files=new Set(group);
      assert.equal(files.size,group.length);
      for(const file of group) {
        assert.ok(!WARM_LIST.includes(scope+file),'do not warm '+file);
        if (!file.startsWith('os/flow/')||!file.endsWith('.mjs')) continue;
        const text=readFileSync(new URL('../../'+file,import.meta.url),'utf8');
        for(const m of text.matchAll(/['"](\.\.?\/[a-z0-9./_-]+\.(?:mjs|js))['"]/gi)){
          const p=new URL(m[1],scope+file).href;
          assert.ok(REOPEN.includes(p)||files.has(p.slice(scope.length)),file+' needs '+m[1]);
        }
      }
      for (const file of ['runtime.mjs','calendar-access.mjs','table-brief.mjs','store.mjs','browser.mjs','events.mjs'])
        assert.ok(files.has('os/flow/'+file));
      for (const file of ['bootstrap.mjs','studio.mjs','calendar-panel.mjs','tasks.mjs','cloud-metrics.mjs','cloud-compare.mjs','team-panel.mjs','brief-panel.mjs','validate-worker.mjs'])
        assert.equal(files.has('os/flow/'+file),entry===flow);
    }
    assert.ok(REOPEN.includes(scope+'yw-widgets.js'));
    for(const name of ['yw-sdk.js','yw-extensions.js'])assert.ok(REOPEN.includes(scope+name));
    assert.deepEqual(Array.from(APP_REOPEN.find(b=>b[0]===center)),[...centerFiles,'os/wx-themes.js','os/look-kit.js','os/statusbar.js','os/wall-lib.js','os/preferences.js','os/icons.js']);
    for(const path of sdkEntries)assert.deepEqual(
      Array.from(APP_REOPEN.find(b=>b[0]===path)).sort(),[...sdkAssets].sort());
    assert.ok(!APP_REOPEN.some(files=>files.some(f=>/^os\/(?:Festival\.html|festival\/)/.test(f))));
    const doorway=APP_REOPEN.find(b=>b[0]===hub);
    for(const path of [...hubFiles,'os/shared/markup.mjs','os/mcp-vault.js'])assert(doorway.includes(path)&&listed.has(scope+path),path);
    const lounge=APP_REOPEN.find(b=>b[0]===games);
    for(const path of [...gameFiles,'os/shared/markup.mjs'])assert(lounge.includes(path)&&listed.has(scope+path),path);
    const diary=APP_REOPEN.find(b=>b[0]===trips);
    for(const path of [...tripFiles,'os/album-store.js','os/shared/markup.mjs'])assert(diary.includes(path)&&listed.has(scope+path),path);
    assert.deepEqual(Array.from(APP_REOPEN.find(b=>b[0]===widgets)),widgetFiles);
    assert.deepEqual(Array.from(APP_REOPEN.find(b=>b[0]===air)),radioFiles);
    assert.deepEqual(Array.from(APP_REOPEN.find(b=>b[0]===museum)),[...museumFiles,'os/state-engine.js','os/context-menu.js','os/favorites.js','vendor/three/three.min.js']);
    assert.deepEqual(Array.from(APP_REOPEN.find(b=>b[0]===linkApp)),linkClient);
    assert.deepEqual(Array.from(APP_REOPEN.find(b=>b[0]===socialApp)),socialFiles);
    assert.deepEqual(Array.from(APP_REOPEN.find(b=>b[0]===groups)),[...groupFiles,'os/favorites.js','os/ja-reading.js','os/chat-files.js','os/chat-files.css','os/chat-docs.js']);
    assert.deepEqual(Array.from(APP_REOPEN.find(b=>b[0]===art)),artFiles);
    assert.deepEqual(Array.from(APP_REOPEN.find(b=>b[0]===skin)),skinFiles);
    assert.deepEqual(Array.from(APP_REOPEN.find(b=>b[0]===designer)),[...new Set([...designerFiles,...skinFiles,...artFiles])]);
    for(const file of [...artFiles,...designerFiles].filter(f=>f.startsWith('theme-studio/')))
      assert.ok(!WARM_LIST.includes(scope+file)&&!REOPEN.includes(scope+file),'Load on demand '+file);
    for(const path of [...courseFiles,...lessons,...sdkAssets,...centerFiles,...gameFiles,...hubFiles,...tripFiles.filter(p=>p!=='os/travel-steps.js'),...cityTable,...radioFiles,...museumFiles,...groupFiles,...linkClient,...socialFiles,...render2D,...render3D,viewer,stage,avatar,'os/stage/views.mjs','os/stage/story.mjs','os/stage/figures.mjs']) {
      if(path!==pickerHelper && path!=='icons/icon-96.png')assert.ok(!WARM_LIST.includes(scope+path)&&!REOPEN.includes(scope+path),'only after use '+path);
      assert.ok(listed.has(scope+path),path);
    }
    for(const entry of [stage,avatar]) {
      const group=APP_REOPEN.find(b=>b[0]===entry);
      for (const path of [viewer,stage,avatar,documents,'os/wardrobe.js?v=20261221looks','os/stage/app.mjs','os/stage/views.mjs',
        'os/stage/stage.css','os/stage/strings.mjs','os/stage/media.mjs','os/stage/cast.mjs','os/stage/backdrop.mjs',
        'os/album-store.js','os/stage/story.mjs','os/stage/story.css','os/stage/ambience.mjs','os/stage/picture.mjs',
        'os/stage/direction.mjs','os/stage/routes.mjs','os/stage/sample.mjs','os/stage/figures.mjs'])
        assert.ok(group.includes(path),entry+' needs '+path);
      for (const engine of [...render2D,...render3D])assert.ok(!group.includes(engine),'no unused engines');
    }
    for(const path of [github,'os/github.mjs','os/github-api.js','os/github-files.mjs','os/github.css','os/mcp-vault.js',documents,'os/files.mjs','os/work-files.js'])
      assert.ok(APP_REOPEN.find(b=>b[0]===github).includes(path),'GitHub page missing '+path);
    for(const entry of [table,trpg,workspace,documents]){
      const app=APP_REOPEN.find(b=>b[0]===entry);
      const files=[...dedicated,documents,'os/files.mjs','os/files.css','os/work-files.js','os/work-editor.mjs','os/shared/markup.mjs','os/shared/uuid.mjs'];
      if(entry===table||entry===trpg) files.push(trpg,table,'os/trpg-modules.js','os/table/story.mjs',
        'os/table/atlas.mjs','os/table/atlas-editor.mjs','os/table/postcard.mjs',
        'os/table/styles.css','os/table/workshop.mjs','os/table/strings.mjs','os/table/voice.mjs',sharedAudio,sharedLive);
      for(const path of files) {
        assert.ok(app.includes(path),entry+' needs '+path);
        if(path!==pickerHelper)assert.ok(!WARM_LIST.includes(scope+path)&&!REOPEN.includes(scope+path),'should be on-demand '+path);
      }
    }
    const bundle=APP_REOPEN.find(b=>b[0]===workspace);
    for(const path of dedicated){
      assert.ok(bundle.includes(path));
      assert.ok(!WARM_LIST.includes(scope+path),'workspace is on demand '+path);
      assert.ok(!REOPEN.includes(scope+path));
    }
    assert.ok(bundle.includes('os/album-store.js') && bundle.includes('os/mood-store.js'));
    const angelReceipt=APP_REOPEN.find(b=>b[0]===angel);
    for(const path of [...dedicated,'os/album-store.js','os/mood-store.js'])
      assert.ok(angelReceipt.includes(path),'offline social receipt needs '+path);
    for(const path of ['os/todo-core.js','os/todo-editor.css','yw-todo.js','os/agenda-sheet.mjs','os/agenda-export.mjs','os/agenda-availability.mjs','os/agenda-holds.mjs','os/agenda-browser.mjs','os/agenda-ics.mjs','os/agenda-import.mjs','os/agenda-import-panel.mjs','os/flow/calendar-file.mjs'])assert.ok(REOPEN.includes(scope+path),path);
    const controls=[settings,'os/Percept.html','os/Proactive.html','os/Device.html','icons/icon-96.png',
      'yw-events.js','os/Universe.html','os/universe.js','os/universe.css','os/soul-day.js','os/soul-day.css'];
    for(const asset of [...controls,'yw-stage.js','yw-files.js','yw-living-soul.js','yw-ring.js','yw-phone-tools.js','os/remote-link.js','os/phone-agent.js','yw-taphone.js','os/dream-store.js',
      'yowen-supabase.js','os/link-api.js','os/link-guests.js','os/mcp-vault.js','os/mcp.js','yw-locate.js','os/locate-panel.js','yw-percept-collect.js','yw-device-android.js','yw-device-ios.js',
      'yw-device-iphone.js','yw-device-web.js','os/island.js','os/island-skins.js','os/call-pill.js']){
      assert.ok(REOPEN.includes(scope+asset),asset);
      assert.ok(WARM_LIST.includes(scope+asset),asset);
    }
    for(const path of new Set([...chatFiles.flat(),...topics])){
      assert.ok(!REOPEN.includes(scope+path),'do not force '+path);
      assert.ok(listed.has(scope+path),'missing asset '+path);
      assert.ok(statSync(new URL('../../'+path,import.meta.url)).isFile(),path);
      assert.equal(WARM_LIST.includes(scope+path),path!==topics[0] && path!=='os/audio-chat.mjs',path);
    }
    for(const rel of ALBUM_BUNDLE)assert.ok(!WARM_LIST.includes(scope+rel),'album stays on demand');
    for(const bundle of APP_REOPEN.filter(b=>[angel,connect,identity].includes(b[0]))){
      for(const path of bundle){
        const shared=path==='yw-voice-out.js'||(bundle[0]===angel && path==='os/mood-store.js');
        assert.equal(WARM_LIST.includes(scope+path),shared,'only existing playback and shared mood code may warm '+path);
      }
    }
    for(const entry of [phone,nocturne,read,routine,clock,dream])assert.ok(!WARM_LIST.includes(scope+entry),'no background preload for '+entry);
    for (const path of ['os/home-library.js','os/desk/folders.mjs','os/desk/pages.mjs','os/finder/catalog.mjs','os/finder/panel.mjs']){
      assert.ok(REOPEN.includes(scope+path),path);
      assert.ok(WARM_LIST.includes(scope+path),path);
    }
    for (const asset of ['chat-hud.js','chat-hud-ui.js','chat-hud.css','chat-tools.js','chat-tools-ui.js','chat-tools.css'])
      assert.ok(REOPEN.includes(scope+'os/'+asset),asset);
    // A cached app must keep its own scripts and styles plus dependencies
    // shared with the boot path. A different optional app cannot supply them.
    for(const bundle of [...APP_REOPEN,...controls.map(entry=>[entry])]){
      const doc=readFileSync(new URL('../../'+bundle[0],import.meta.url),'utf8');
      const dependencies=new Set([...REOPEN,...bundle.map(p=>scope+p)]);
      for(const match of doc.matchAll(/<(?:link|script)\b[^>]*?\b(?:src|href)="([^"]+)"/g)){
        const url=new URL(match[1],scope+bundle[0]).href;
        // A static template must use the current renderer's exact pin.
        // Resolve only aliases the service worker actually recognises.
        const renderer=scope+'os/lib/dc-runtime.js';
        const parser=url===renderer || url.startsWith(renderer+'?');
        const exact=(bundle[0]===museum || bundle[0]===tutorial || bundle[0]===walletDoc || parser) && t.required.ENTRY_ALIASES.get(url);
        if (parser && /<x-dc hidden><script type="text\/x-dc-template">/.test(doc)) {
          assert.equal(exact,renderer,bundle[0]+' must pin the current display runtime');
        }
        if(url.startsWith(scope))assert.ok(dependencies.has(exact||url),bundle[0]+' needs '+url);
      }
    }
    for(const url of [...REOPEN,...APP_REOPEN.flat().map(path=>scope+path)]){
      assert.ok(listed.has(url),url);
      assert.ok(statSync(new URL('../../'+url.slice(scope.length),import.meta.url)).isFile(),url);
    }
  }
  if(successful.includes(mode)){
    await t.dispatch('install');
    await t.dispatch('activate');
  }else await assert.rejects(t.dispatch('install'));
  t.verify();
  console.log('✓',mode);
}
// A leftover style, invalid alias or private response does not mean the
// application was usable. None of these should opt the user in to a bundle.
for(const [kind,make] of [
  ['style only',()=>resource('os/workspace.css','style')],
  ['private',()=>resource(workspace,'page',{'Cache-Control':'private'})],
  ['no-store',()=>resource(workspace,'page',{'Cache-Control':'no-store'})],
  ['cookie',()=>resource(workspace,'page',{'Vary':'Cookie'})],
  ['not a document',()=>resource(workspace,'error',{'Content-Type':'application/json'})],
  ['query',()=>resource(workspace+'?token=ignored','foreign')],
  ['role with credential',()=>resource(workspace+'?c=example&access_token=ignored','foreign')],
  ['private alias',()=>resource(workspace+'?c=example','page',{'Cache-Control':'private'})],
  ['other query URL',()=>resource('os/Other.html?c=example','other')],
  ['other URL',()=>resource('os/Other.html','other')],
  ['redirect',()=>Object.defineProperty(resource(workspace,'moved'),'redirected',{value:true})]
]){
  const t=fixture('ok');
  t.stores.get(ordinary).set(scope+(kind==='style only'?'os/workspace.css':workspace),make());
  await t.dispatch('install');
  await t.dispatch('activate');
  t.verify();
  assert.ok(!t.network.some(name=>dedicated.includes(name)));
  console.log('✓ ignore workspace entry',kind);
}
// The navigation cache key drops the role query. Keep the app, but do
// not re-use the query-specific entity or send the role in any request.
for(const [entry,area] of [[phone,'pages'],[routine,'pages'],[life,'shell'],[workspace,'pages']]){
  const t=fixture('ok');
  const cache=t.stores.get(area==='pages'?ordinary:t.previous);
  cache.set(scope+entry,resource(entry+'?c=offline_char','old entity'));
  await t.dispatch('install');
  assert.ok(t.network.every(p=>!p.includes('offline_char')));
  assert.ok(!t.validators.has(entry));
  const installed=t.stores.get(current);
  for(const path of t.required.APP_REOPEN.find(b=>b[0]===entry))assert.ok(installed.has(scope+path),path);
  const page=installed.get(scope+entry);
  assert.equal(page.url,scope+entry);
  assert.equal(await page.text(),entry);
  await t.dispatch('activate');
  console.log('✓ reinstall clean page for a previously visited route',entry);
}
{
  const t=fixture('phone-outage');
  t.stores.get(ordinary).set(scope+phone,resource(phone+'?c=offline_char','old entity'));
  await assert.rejects(t.dispatch('install'));
  assert.ok(!t.network.some(p=>p.includes('offline_char')));
  t.verify();
  console.log('✓ phone route keeps previous version during an outage');
}
// Verify only previously usable groups are staged. The topic data is a
// lazy asset stored in the ordinary pages cache on older installations.
const keepGroups=async(t,groups)=>{
  const expected=new Set([...t.required.REOPEN,...groups.flat().map(p=>scope+p)]);
  await t.dispatch('install');
  const bucket=t.stores.get(current);
  assert.deepEqual([...bucket.keys()].sort(),[...expected].sort());
  assert.equal(t.network.length,expected.size,'one request per asset');
  assert.equal(t.network.at(-1),'index.html');
  await t.dispatch('activate');
  assert.ok(!t.stores.has(t.previous)&&!t.stores.has(ordinary));
};
// When a public image or 3D resource already matches this release byte for byte,
// preserve it locally. No arbitrary URLs are copied or sent to the network.
const imagePath='icons/apple-touch-icon.png', w3='os/weather-bottle/wb-3d.js', pages='yw-pages-'+version;
const bytesOf=path=>readFileSync(new URL('../../'+path,import.meta.url));
// Only reuse visited, public sample portraits. The client must still
// update when images are missing, stale, private or from another site.
for(const visited of [false,true]){
  const t=fixture(visited?'social':'ok');
  const photos=Array.from(t.required.PUBLIC_COPIES).filter(r=>r[3]==='social').map(r=>r[0]);
  const {example}=await import('../../os/social/model.mjs');
  const {friends,candidates,me}=example();
  const expected=[...new Set([...friends,...candidates,me].map(f=>f.picture).filter(k=>k&&k!=='cat'))];
  assert.deepEqual(photos.sort(),expected.map(k=>'avatars/'+k+'.webp').sort());
  const img=(path,body,headers={})=>resource(path,body,{'content-type':'image/webp',...headers});
  const prev=t.stores.get(ordinary);
  const chuan='avatars/asakuraminato.webp',mio='avatars/duheng.webp';
  const others=photos.filter(path=>path!==chuan && path!==mio);
  prev.set(scope+chuan,img(chuan,bytesOf(chuan)));
  t.stores.get(t.previous).set(scope+mio,img(mio,bytesOf(mio)));
  prev.set(scope+others[0],img(others[0],bytesOf(others[0]),{'cache-control':'private'}));
  prev.set(scope+others[1],img(others[1],Buffer.alloc(bytesOf(others[1]).length)));
  prev.set(scope+others[2],img(others[2]+'?user=other',bytesOf(others[2])));
  await keepGroups(t,visited?[socialFiles]:[]);
  const cached=t.stores.get(pages)||new Map();
  assert.deepEqual([...cached.keys()].sort(),visited?[scope+chuan,scope+mio].sort():[]);
  assert.ok(!t.network.some(path=>photos.includes(path)));
  console.log('✓ optional demo portraits',visited?'visited':'unused');
}
for(const used of [[],callModels.slice(0,2),callModels.slice(0,3),callModels.filter(p=>!p.includes("yue")),callModels]){
  const t=fixture('ok',webcrypto), prev=t.stores.get(ordinary);
  for(const path of used)prev.set(scope+path,resource(path,bytesOf(path)));
  const {CALL_COPIES,WARM_LIST,REOPEN}=t.required;
  const names=new Set();
  for(const [path,size,hash] of CALL_COPIES){
    const data=bytesOf(path);
    assert.equal(data.length,size,path);
    assert.equal(createHash('sha256').update(data).digest('hex'),hash,path);
    assert(!WARM_LIST.includes(scope+path)&&!REOPEN.includes(scope+path),path);
    names.add(path);
  }
  for(const path of [...callModels,'os/call-review.mjs'])assert(names.has(path),path);
  await t.dispatch('install');
  for(const path of callModels)assert.equal(t.stores.get(current).has(scope+path),used.includes(path),path);
  assert.ok(!t.network.some(path=>callModels.includes(path)));
  console.log('✓ optional installed call models',used.length);
}
for(const scenario of ['unused','photo','partial','exact','cut']){
  const t=fixture(scenario==='cut'?'call-cut':'ok',webcrypto);
  const prev=t.stores.get(ordinary),photo='yw-call-extras.js';
  for(const path of scenario==='unused'?[]:scenario==='photo'?[photo]:scenario==='exact'?callView:[callView[0]]){
    prev.set(scope+path,resource(path,bytesOf(path)));
  }
  if (scenario==='cut'){
    await assert.rejects(t.dispatch('install'),/Shared startup update incomplete/);
    assert.ok(t.stores.get(t.previous).has(scope+'index.html'));
    assert.ok(!t.stores.get(current)?.has(scope+'index.html'));
  } else {
    await t.dispatch('install');
    const next=t.stores.get(current);
    assert.deepEqual(t.network.filter(path=>callView.includes(path)).sort(),
      scenario==='partial'?callView.slice(1).sort():[]);
    for (const path of callView) {
      const keep=scenario==='photo'?path===photo:scenario!=='unused';
      assert.equal(next.has(scope+path),keep,path);
      if (keep)assert.deepEqual(Buffer.from(await next.get(scope+path).clone().arrayBuffer()),bytesOf(path));
    }
  }
  console.log('✓ offline call view',scenario);
}
// When the pack has not been acquired yet, an offline social receipt can
// open the app center. Reuse an exact public theme. Reject stale and private
// bytes even when a matching URL already exists in a previous cache.
for (const kind of ['exact','stale','private','absent']){
  const t=fixture('angel'),path='os/wx-themes.js',bytes=bytesOf(path);
  if (kind!=='absent') t.stores.get(ordinary).set(scope+path,
    resource(path,kind==='stale'?'previous script':bytes,kind==='private'?{'Cache-Control':'private'}:{}));
  await t.dispatch('install');
  const next=t.stores.get(current);
  assert.ok(next.has(scope+center) && next.has(scope+'os/market-builtin.js'));
  assert.deepEqual(Buffer.from(await next.get(scope+path).clone().arrayBuffer()),bytes);
  assert.equal(t.network.filter(name=>name===path).length,kind==='exact'?0:1);
  console.log('✓ social receipt theme',kind);
}
const imageBody=bytesOf(imagePath);
const imageHeaders={'content-type':'image/png'};
const validImage=()=>resource(imagePath,imageBody,imageHeaders);
for(const [label,file] of [
  ['exact',validImage()], ['truncated',resource(imagePath,imageBody.subarray(1),imageHeaders)],
  ['same size',resource(imagePath,Buffer.alloc(imageBody.length),imageHeaders)],
  ['oversized',resource(imagePath,Buffer.concat([imageBody,Buffer.from('x')]),imageHeaders)],
  ['bad length',resource(imagePath,imageBody,{...imageHeaders,'Content-Length':'9'})],
  ['compressed',resource(imagePath,imageBody,{...imageHeaders,'Content-Length':'9','Content-Encoding':'gzip'})],
  ['wrong mime',resource(imagePath,imageBody,{'content-type':'text/plain'})],
  ['private',resource(imagePath,imageBody,{...imageHeaders,'cache-control':'private'})],
  ['no store',resource(imagePath,imageBody,{...imageHeaders,'cache-control':'no-store'})],
  ['partial',resource(imagePath,imageBody,{...imageHeaders,'Content-Range':'bytes 0-8/9'})],
  ['varies',resource(imagePath,imageBody,{...imageHeaders,vary:'Accept-Language'})],
  ['account',resource(imagePath,imageBody,{...imageHeaders,vary:'Authorization'})],
  ['query',resource(imagePath+'?token=test',imageBody,imageHeaders)],
  ['other key',resource('icons/unknown.png',imageBody,imageHeaders)],
  ['redirected',Object.defineProperty(validImage(),'redirected',{value:true})]
]){
  const t=fixture('ok',webcrypto);
  t.stores.get(ordinary).set(scope+imagePath,file);
  t.stores.get(ordinary).set(scope+'photos/photo.png',resource('photos/photo.png',imageBody,imageHeaders));
  await keepGroups(t,[]);
  const actual=t.stores.get(pages)||new Map();
  const expected=['exact','compressed'].includes(label);
  assert.deepEqual([...actual.keys()],expected?[scope+imagePath]:[]);
  if(expected)assert.deepEqual(Buffer.from(await actual.get(scope+imagePath).arrayBuffer()),imageBody);
  console.log('✓ carry public image',label);
}
// An old inbox warmed vn.js and vn.css. Migrate the reader only when
// a public copy of its art library is present, in either old cache.
for(const mode of ['inbox','pages','shell','exact','private','changed','cut','skin','pack']){
  const t=fixture(mode==='changed'?'story-changed':mode==='cut'?'scene-cut':'ok',webcrypto);
  const {REOPEN,WARM_LIST,SHELL_LIST}=t.required;
  const scene=['os/vn-art.js','os/vn.js','os/vn.css'], addons=['os/vn-pack.js','os/vn-skin.js'];
  const assets=[...scene,...addons];
  for(const name of assets){
    assert.ok(!REOPEN.includes(scope+name) && !WARM_LIST.includes(scope+name) && SHELL_LIST.includes(scope+name),name);
  }
  assert.ok(REOPEN.includes(scope+'os/vn-entry.js'));
  const files=t.stores.get(mode==='shell'?t.previous:ordinary);
  for(const name of scene){
    if(mode==='inbox'&&name===scene[0])continue;
    files.set(scope+name,resource(name,mode==='exact'?bytesOf(name):'previous chat',
      mode==='private'?{'cache-control':'private'}:{}));
  }
  const extra=addons.find(name=>name==='os/vn-'+mode+'.js');
  if(extra)files.set(scope+extra,resource(extra,'old optional module'));
  if(['changed','cut'].includes(mode)){
    await assert.rejects(t.dispatch('install'),/Incomplete story reader/);
    assert.ok(t.stores.get(t.previous).has(scope+'index.html'));
    assert.ok(!t.stores.get(current)?.has(scope+'index.html'));
  }else{
    await t.dispatch('install');
    const expected=['inbox','private'].includes(mode)?[]:extra?[...scene,extra]:scene;
    const cache=t.stores.get(current);
    assert.deepEqual(assets.filter(name=>cache.has(scope+name)),expected);
    for(const name of ['os/vn-entry.js',...expected])
      assert.deepEqual(Buffer.from(await cache.get(scope+name).arrayBuffer()),bytesOf(name));
    assert.deepEqual(t.network.filter(p=>assets.includes(p)).sort(),mode==='exact'?[]:expected.slice().sort());
  }
  console.log('✓ story reader is tied to a visited public scene',mode);
}
for(const path of ['os/stk-plus.js','os/pinch-view.js','os/douyin-together.js','os/emoji.js','os/emoji-art.js','yw-discover.js','os/w3d-gpu.js','yw-cohab.js','yw-cohab.css','os/pc-studio.mjs','yw-pcstudio.js'])for(const source of ['unused','pages','shell','identical','private','corrupt']){
  const fault=path==='os/pinch-view.js'?'pinch-changed':'story-changed';
  const t=fixture(source==='corrupt'?fault:'ok',webcrypto);
  const cache=t.stores.get(source==='shell'?t.previous:ordinary);
  if(source!=='unused'){
    const body=source==='identical'?bytesOf(path):'previous viewer';
    cache.set(scope+path,resource(path,body,source==='private'?{'cache-control':'private'}:{}));
  }
  if(source==='corrupt'){
    await assert.rejects(t.dispatch('install'),/Shared startup update incomplete/);
    assert.ok(t.stores.get(t.previous).has(scope+'index.html'));
    assert.ok(!t.stores.get(current)?.has(scope+'index.html'));
  }else{
    await t.dispatch('install');
    const file=t.stores.get(current).get(scope+path);
    if(source==='unused'||source==='private')assert.ok(!file);
    else assert.deepEqual(Buffer.from(await file.arrayBuffer()),bytesOf(path));
  }
  assert.deepEqual(t.network.filter(p=>p===path),['pages','shell','corrupt'].includes(source)?[path]:[]);
  console.log('✓ offline route component',path,source);
}
// Empty profiles keep the default. Only a previously opened scene can
// migrate its own renderer. Partial, altered and private bytes cannot carry.
for(const mode of ['none','vapor','christmas','gothic','valentine','private','changed']){
  const t=fixture('ok');
  const directory='os/opening/', renderers=['vapor','christmas','gothic','valentine','season'];
  const theme=['private','changed'].includes(mode)?'gothic':mode;
  const requested=theme==='none'?[]:theme==='vapor'?[theme]:[theme,'season'];
  const names=requested.map(id=>directory+id+'.mjs');
  const old=t.stores.get(ordinary);
  for(const [i,path] of names.entries()){
    const body=readFileSync(new URL('../../'+path,import.meta.url));
    if(mode==='changed'&&!i)body[13]^=1;
    old.set(scope+path,resource(path,body,i===0&&mode==='private'?{'Cache-Control':'private'}:{}));
  }
  await t.dispatch('install');
  const installed=t.stores.get(current);
  const keep=mode==='private'?[]:names;
  for(const name of renderers){
    const path=directory+name+'.mjs';
    assert.ok(t.required.SHELL_LIST.includes(scope+path),path);
    assert.ok(!t.required.WARM_LIST.includes(scope+path)&&!t.required.REOPEN.includes(scope+path),path);
    assert.equal(installed.has(scope+path),keep.includes(path),mode+' '+path);
    if(installed.has(scope+path))assert.deepEqual(Buffer.from(await installed.get(scope+path).clone().arrayBuffer()),readFileSync(new URL('../../'+path,import.meta.url)));
  }
  assert.deepEqual(t.network.filter(path=>path.startsWith(directory)),mode==='changed'?[names[0]]:[],mode);
  if(keep.length)assert.ok(installed.has(scope+'os/Abyss.html'));
  assert.equal(installed.has(scope+'os/abyss-scene.js'),!!keep.length);
}
for(const source of ['previous','private','altered']){
  const t=fixture('ok'),path='os/abyss-scene.js';
  const data=readFileSync(new URL('../../'+path,import.meta.url));
  if(source==='altered')data[11]^=1;
  t.stores.get(t.previous).set(scope+path,resource(path,data,source==='private'?{'cache-control':'private'}:{}));
  await t.dispatch('install');
  assert.equal(t.stores.get(current).has(scope+path),source!=='private');
  assert.deepEqual(t.network.filter(p=>p===path),source==='altered'?[path]:[]);
  assert.ok(!t.network.some(p=>p.startsWith('os/opening/')));
}
console.log('✓ used opening scenes retain only their verified dependencies');
// No automatic dictionary fetches or unused language engines during upgrade.
{
  const zh='os/ime/zh.js', ja='os/ime/ja.js', ko='os/ime/ko.js', hw='os/ime/hw.js', worker='os/ime/hw-worker.js';
  const engines=[zh,ja,ko,hw,worker];
  const bytes=path=>readFileSync(new URL('../../'+path,import.meta.url));
  for (const [prior,expected] of [[[],[]],[[zh,ja,ko],[]],[[hw],[worker]],[[worker],[hw]]]) {
    const t=fixture('ok');
    for (const path of prior) t.stores.get(t.previous).set(scope+path,resource(path,bytes(path)));
    await t.dispatch('install');
    const installed=t.stores.get(current);
    assert.deepEqual(t.network.filter(path=>engines.includes(path)),expected);
    assert.ok(!t.network.some(path=>path.startsWith('os/ime/data/')));
    for (const path of engines) {
      assert.ok(!t.required.WARM_LIST.includes(scope+path));
      const entry=installed.get(scope+path);
      assert.equal(!!entry,prior.includes(path) || expected.includes(path),path);
      if(entry)assert.deepEqual(Buffer.from(await entry.clone().arrayBuffer()),bytes(path));
    }
  }
  for (const bad of [true,false]) {
    const t=fixture(bad?'keyboard-changed':'ok');
    const old=bytes(zh);old[17]^=1;
    const store=t.stores.get(t.previous);
    store.set(scope+zh,resource(zh,old));
    if (bad) {
      await assert.rejects(t.dispatch('install'),/Incomplete keyboard engine/);
      assert.deepEqual(Buffer.from(await store.get(scope+zh).clone().arrayBuffer()),old);
    } else {
      await t.dispatch('install');
      assert.deepEqual(Buffer.from(await t.stores.get(current).get(scope+zh).clone().arrayBuffer()),bytes(zh));
    }
    assert.deepEqual(t.network.filter(path=>engines.includes(path)),[zh]);
  }
  console.log('✓ installed keyboard engines advance together without downloading dictionaries or unused languages');
}
// Before the split, a visit cached the entire launcher, even with the pet off.
for(const placement of ['shell','pages']){
  const t=fixture('ok',webcrypto);
  const path='os/pet.js';
  t.stores.get(placement==='shell'?t.previous:ordinary).set(scope+path,resource(path,'old launcher'));
  await t.dispatch('install');
  assert.deepEqual(t.network.filter(p=>p.startsWith('os/pet')),[path]);
  assert.deepEqual(Buffer.from(await t.stores.get(current).get(scope+path).arrayBuffer()),bytesOf(path));
  console.log('✓ launcher alone does not fetch a renderer',placement);
}
// Only a previously complete, verified pet engine can trigger renderer migration.
for (const scenario of ['complete','legacy','split','unused','missing','private','changed','wrong type','save data']) {
  const t=fixture(scenario==='save data'?'save-data':'ok',webcrypto);
  const parts=Array.from(t.required.PUBLIC_COPIES).filter(r=>r[3]==='pet').map(r=>r[0]);
  const [view,rig,...deps]=parts;
  assert.equal(view,'os/pet-desktop.mjs');
  assert.equal(rig,'os/pet-rig.js');
  assert.equal(deps.length,4);
  if(scenario==='complete'){
    for(const path of ['os/pet.js',view]) t.stores.get(t.previous).set(scope+path,resource(path,bytesOf(path)));
  }
  if(scenario==='split') t.stores.get(ordinary).set(scope+'os/pet.js',resource('os/pet.js','old launcher'));
  if(scenario!=='unused') for(const path of [rig,...deps]){
    if(scenario==='missing' && path===deps[0]) continue;
    const headers=scenario==='private'?{'cache-control':'private'}:scenario==='wrong type'?{'content-type':'text/html'}:{};
    const bytes=bytesOf(path);
    if(scenario==='changed' && path===deps[2]) bytes[0]^=1;
    t.stores.get(ordinary).set(scope+path,resource(path,bytes,headers));
  }
  if (scenario==='save data') {
    await assert.rejects(t.dispatch('install'),/Offline update deferred/);
    assert.ok(t.stores.has(t.previous));
  } else await t.dispatch('install');
  const migrated=['complete','legacy','split'].includes(scenario);
  const actual=t.stores.get(pages)||new Map();
  assert.deepEqual(t.network.filter(p=>p.startsWith('os/pet')).sort(),['legacy','split'].includes(scenario)?[view,'os/pet.js'].sort():[]);
  assert.equal(actual.size,migrated?parts.length:0);
  if(migrated){
    for(const path of parts)assert.deepEqual(Buffer.from(await actual.get(scope+path).arrayBuffer()),bytesOf(path));
    assert.deepEqual(Buffer.from(await t.stores.get(current).get(scope+'os/pet.js').arrayBuffer()),bytesOf('os/pet.js'));
  }
  console.log('✓ optional pet carry',scenario);
}
for(const scenario of ['full group','entry missing','dependency missing','stale dependency','wrong format','crypto unavailable','storage full']){
  const t=fixture(scenario==='storage full'?'optional-write':'ok',scenario==='crypto unavailable'?null:webcrypto);
  const rows=Array.from(t.required.PUBLIC_COPIES);
  const names=rows.filter(r=>r[3]==='weather').map(r=>r[0]);
  assert.equal(names.length,4);
  assert.equal(names.at(-1),w3);
  const walls=rows.filter(r=>r[0].startsWith('os/art/themes/'));
  const photos=rows.filter(row=>row[3]==='social');
  assert.ok(photos.reduce((sum,row)=>sum+row[1],0)<=512*1024);
  const rest=rows.filter(r=>!walls.includes(r)&&!photos.includes(r));
  assert.equal(rest.filter(row=>row[3]!=='pet').length,27);
  assert.equal(rest.filter(row=>row[3]==='pet').length,6);
  assert.ok(rest.reduce((sum,r)=>sum+r[1],0)<2097152);
  assert.equal(walls.length,64);                    // 十六套 × 日夜 × 直橫：只沿用這台用過的
  assert.ok(walls.every(r=>r[1]<=120*1024));
  for(const [i,path] of names.entries()){
    if(path===w3&&scenario==='entry missing'||i===1&&scenario==='dependency missing')continue;
    const data=bytesOf(path);
    if(i===2&&scenario==='stale dependency')data[1]^=1;
    const headers=i===1&&scenario==='wrong format'?{'content-type':'text/html'}:{};
    t.stores.get(i%2?t.previous:ordinary).set(scope+path,resource(path,data,headers));
  }
  if(scenario==='crypto unavailable'){
    await t.required.carryPublic(()=>assert.fail('optional asset used without verification'),new Set());
    await assert.rejects(t.dispatch('install'),/catalog/);
    assert.ok(t.stores.has(t.previous));
  }else await keepGroups(t,[]);
  const actual=t.stores.get(pages)||new Map();
  assert.ok(!t.network.some(p=>names.includes(p)));
  assert.equal(actual.has(scope+w3),scenario==='full group');
  if(scenario==='full group')for(const path of names)
    assert.deepEqual(Buffer.from(await actual.get(scope+path).arrayBuffer()),bytesOf(path));
  else if(scenario!=='storage full')assert.equal(actual.size,0);
  console.log('✓ carry 3D dependencies',scenario);
}
// Use an isolated digest for a known previous entry. A production upgrade
// from the real previous bytes is also exercised by offline-audio.mjs.
{
  const prior=Buffer.alloc(35667,73);
  const digest=createHash('sha256').update(prior).digest('hex');
  const old='dee77b730499b9d9fbeefb4f93ffea56c023d84c8179d6c27a227976b0973db7';
  assert.ok(src.includes(old));
  const source=src.replace(old,digest);
  for(const scenario of ['ok','old-private','old-other','old-query','old-partial','old-missing','disconnected',
      'offline','stale','html','redirected','private','partial','varies','wrong-url']){
    const t=fixture(scenario==='disconnected'?scenario:'renderer-'+scenario,webcrypto,source);
    const names=Array.from(t.required.PUBLIC_COPIES).filter(row=>row[3]==='weather').map(row=>row[0]);
    const url=scope+w3;
    for(const path of names){
      if(path===w3 || (scenario==='old-missing' && path===names[0]))continue;
      t.stores.get(ordinary).set(scope+path,resource(path,bytesOf(path)));
    }
    const headers=scenario==='old-private'?{'cache-control':'private'}:scenario==='old-partial'?{'Content-Range':'bytes 0-10/12'}:{};
    const outdated=resource(w3+(scenario==='old-query'?'?user=private':''),scenario==='old-other'?Buffer.alloc(prior.length):prior,headers);
    t.stores.get(ordinary).set(url,outdated);
    if(scenario==='disconnected'){
      const prior=t.stores.get(t.previous);
      prior.set(scope+'yowen-id.css',resource('yowen-id.css',bytesOf('yowen-id.css')));
      prior.set(scope+'icons/icon-96.png',resource('icons/icon-96.png',bytesOf('icons/icon-96.png'),{'content-type':'image/png'}));
      prior.set(scope+'os/tutorial.json',resource('os/tutorial.json',bytesOf('os/tutorial.json'),{'content-type':'application/json'}));
      for(const path of [...accountScripts,'os/vn-entry.js','os/lib/dc-runtime.js'])
        prior.set(scope+path,resource(path,bytesOf(path)));
      prior.set(scope+roster,resource(roster,roleData,{'content-type':'application/octet-stream'}));
      for(const [path] of JSON.parse(src.match(/const ENTRY_MODULE_FILES = (\[[^\n]+\]);/)[1]))
        prior.set(scope+path,resource(path,bytesOf(path)));
      for(const [path] of JSON.parse(src.match(/const APPLE_FILES = (\[[^\n]+\]);/)[1]))
        prior.set(scope+path,resource(path,bytesOf(path),{'content-type':'image/webp'}));
    }
    await t.dispatch('install');
    assert.ok(t.stores.get(current).has(scope+'index.html'),'optional files cannot block chat');
    const shouldTry=!scenario.startsWith('old-') && scenario!=='disconnected';
    assert.deepEqual(t.network.filter(name=>names.includes(name)),shouldTry?[w3]:[],scenario);
    assert.deepEqual(t.requests.filter(r=>r.path===w3),shouldTry?[{path:w3,credentials:'omit',redirect:'error',cache:'no-cache'}]:[]);
    const fresh=t.stores.get(pages)||new Map();
    assert.deepEqual([...fresh.keys()].sort(),scenario==='ok'?names.map(name=>scope+name).sort():[],scenario);
    if(scenario==='ok')for(const path of names)
      assert.deepEqual(Buffer.from(await fresh.get(scope+path).arrayBuffer()),bytesOf(path));
    await t.dispatch('activate');
    assert.equal(t.stores.has(ordinary),false);
  }
  console.log('✓ previously used 3D renderer upgrade, private, interrupted, partial and incompatible responses');
}
// A wedged optional digest must not hold up installation or write anything
// after activation. Unblock it after installation to simulate a late result.
{
  let resolveDigest,entered=false;
  const gate=new Promise(resolve=>{resolveDigest=resolve;});
  const crypto={subtle:{async digest(...args){
    // Block the optional image only. The mandatory catalog must be verified.
    if(args[1].byteLength===imageBody.length){entered=true;await gate;}
    return webcrypto.subtle.digest(...args);
  }}};
  const t=fixture('ok',crypto);
  t.stores.get(ordinary).set(scope+imagePath,validImage());
  await keepGroups(t,[]);
  assert.equal(entered,true);
  assert.ok(t.stores.get(current).has(scope+'index.html'));
  resolveDigest();
  await new Promise(resolve=>setTimeout(resolve,50));
  assert.equal(t.stores.get(pages)?.size||0,0);
  console.log('✓ optional verification deadline, no late writes');
}
// The new worker may directly read a matching public file already in the
// old shell or its page cache. It must not enumerate or download old URLs.
const startupScript='yw-voice-out.js',startupCSS='yw-audio.css',font='os/fonts/jost-400.woff2';
const startupFile=path=>resource(path,bytesOf(path),path.endsWith('.woff2')?{'content-type':'font/woff2'}:
  path.endsWith('.webp')?{'content-type':'image/webp'}:path.endsWith('.json')?{'content-type':'application/json'}:{});
async function checkStartup(t,paths,optional=[]){
  const base=new Set(t.required.REOPEN);
  // A same-digest startup script can satisfy a mandatory entry from the old cache.
  for(const path of paths)base.delete(scope+path);
  await t.dispatch('install');
  const bucket=t.stores.get(current);
  assert.equal(t.network.length,base.size+optional.length);
  assert.ok(t.network.slice(0,base.size).every(path=>base.has(scope+path)));
  assert.equal(t.network[base.size-1],'index.html');
  assert.deepEqual(t.network.slice(base.size).sort(),optional.slice().sort());
  assert.deepEqual(t.requests.map(r=>r.path).sort(),optional.slice().sort());
  for(const req of t.requests){
    assert.equal(req.credentials,'omit');
    assert.equal(req.redirect,'error');
  }
  assert.deepEqual([...bucket.keys()].sort(),[...base,...paths.map(path=>scope+path)].sort());
  for(const path of paths){
    const body=await bucket.get(scope+path).arrayBuffer();
    assert.deepEqual(Buffer.from(body),bytesOf(path),path);
  }
  await t.dispatch('activate');
  assert.ok(!t.stores.has(t.previous)&&!t.stores.has(ordinary));
}
// A subsequent version may intentionally omit a new snapshot. In that
// case test the real fallback and tell the maintainer how to enable reuse.
// The separate offline-carry check always rejects an out-of-date snapshot.
const stamp=src.match(/^const STARTUP_VERSION = "([a-zA-Z0-9._-]+)"/m)?.[1];
assert.ok(stamp);
if(stamp!==version){
  const t=fixture('ok',webcrypto);
  for(const path of ['os/char-plus.js',startupScript])t.stores.get(t.previous).set(scope+path,startupFile(path));
  await checkStartup(t,[]);
  console.warn('Startup snapshot inactive for '+version+'. The normal online warm-up applies. To update it, run node tools/check/offline-carry.mjs --write.');
  console.log('✓ old startup snapshot ignored');
}else {await testStartup();await testPlayback();await testMoments();await testCity();await testPortraits();}

for (const path of [angel,...threadFiles]) {
  const t=fixture('thread-reuse',webcrypto);
  const pages=t.stores.get(ordinary);
  pages.set(scope+angel,resource(angel,'old'));
  const bytes=bytesOf(path);
  pages.set(scope+path,resource(path,bytes));
  await t.dispatch('install');
  assert.ok(!t.network.includes(path),'unchanged thread asset requested '+path);
  const copy=t.stores.get(current).get(scope+path);
  assert.deepEqual(Buffer.from(await copy.arrayBuffer()),bytes);
}
async function testPortraits(){
  const path='avatars/angel-a01.webp',url=scope+path;
  const data=bytesOf(path),type={'content-type':'image/webp'};
  for(const state of ['exact','changed','private','truncated','bad-mime']){
    const t=fixture('portrait-'+state,webcrypto);
    const pages=t.stores.get(ordinary);
    pages.set(scope+angel,resource(angel,'old'));
    if(state==='exact')pages.set(url,resource(path,data,type));
    if(state==='changed')pages.set(url,resource(path,Buffer.alloc(data.length),type));
    if(state==='private')pages.set(url,resource(path,data,{...type,'cache-control':'private'}));
    if(state==='truncated'||state==='bad-mime'){
      await assert.rejects(t.dispatch('install'));
      assert.ok(!t.stores.has(current) && pages.has(scope+angel));
      assert.ok(!t.network.includes('index.html'));
    }else{
      await t.dispatch('install');
      const file=t.stores.get(current).get(url);
      assert.ok(file,'profile picture missing '+state);
      assert.deepEqual(Buffer.from(await file.clone().arrayBuffer()),data);
    }
    assert.equal(t.network.filter(p=>p===path).length,Number(state!=='exact'));
  }
  console.log('✓ verified ANGEL.NET portraits reused, private and broken copies never published');
}
{
  const files=JSON.parse(src.match(/const APPLE_FILES = (\[[^\n]+\]);/)[1]);
  assert.equal(files.length,3);
  for(const state of ['exact','stale','local-private','cut','changed','type','private']){
    const t=fixture('art-'+state,webcrypto);
    const old=t.stores.get(t.previous);
    for(const [path] of files){
      const url=scope+path;
      assert.ok(t.required.REOPEN.includes(url));
      if(state==='exact'||state==='stale'||state==='local-private'){
        const bytes=bytesOf(path);
        if(state==='stale')bytes[0]^=1;
        const headers={'content-type':'image/webp'};
        if(state==='local-private')headers['cache-control']='private';
        old.set(url,resource(path,bytes,headers));
      }
    }
    if(['exact','stale','local-private'].includes(state)){
      await t.dispatch('install');
      for(const [path] of files){
        const file=t.stores.get(current).get(scope+path);
        assert.deepEqual(Buffer.from(await file.clone().arrayBuffer()),bytesOf(path));
        assert.equal(t.network.filter(p=>p===path).length,Number(state!=='exact'));
      }
    }else{
      await assert.rejects(t.dispatch('install'),/artwork/);
      assert.ok(!t.stores.has(current)&&old.has(scope+'index.html'));
      assert.ok(!t.network.includes('index.html'));
    }
  }
  console.log('✓ green apple artwork checked before activation and reused only when public and intact');
}
{
  const routes=JSON.parse(src.match(/const ENTRY_MODULE_FILES = (\[[^\n]+\]);/)[1]);
  assert.deepEqual(routes.map(([path])=>path),entryFiles);
  const phone='yw-phone-routes.mjs';
  const pin=routes.find(([path])=>path===phone);
  assert.ok(pin);
  for(const mode of ['once','body','persistent','view-changed','disconnected','save-data','cancel']){
    const t=fixture(mode);
    const ctl=new AbortController();
    let reads=0;
    const read=async url=>{
      assert.equal(url,scope+phone);
      reads++;
      if(mode==='cancel')ctl.abort();
      const entry=resource(phone,bytesOf(phone));
      if(mode==='body')Object.defineProperty(entry,'clone',{value(){throw Error('interrupted stream')}});
      else if(mode!=='once'||reads===1)throw Error('interrupted lookup');
      return entry;
    };
    const pair=await t.required.resolvePinnedFile(pin,read,ctl.signal);
    assert.equal(reads,mode==='cancel'?1:2,mode);
    assert.deepEqual(t.network,['body','persistent','view-changed'].includes(mode)?[phone]:[],mode);
    if(['once','persistent','body'].includes(mode)){
      assert.equal(pair[0],scope+phone);
      assert.deepEqual(Buffer.from(await pair[1].arrayBuffer()),bytesOf(phone));
    }else assert.ok(!pair,mode);
  }
  const ctl=new AbortController();
  const aborted=fixture('late-abort',{subtle:{async digest(...args){
    const hash=await webcrypto.subtle.digest(...args);
    ctl.abort();
    return hash;
  }}});
  const late=await aborted.required.resolvePinnedFile(pin,async()=>resource(phone,bytesOf(phone)),ctl.signal);
  assert.ok(ctl.signal.aborted && !late);
  assert.deepEqual(aborted.network,[]);
  console.log('✓ recover bounded local read failures, reject corrupt replacements and respect cancellation, offline and save data');
  for(const state of ['exact','stale','html','changed']){
    const t=fixture('view-'+state,webcrypto);
    const old=t.stores.get(t.previous);
    for(const [path] of routes){
      const url=scope+path;
      assert.ok(t.required.REOPEN.includes(url));
      if(state==='exact'||state==='stale'){
        const body=bytesOf(path);
        if(state==='stale')body[7]^=1;
        old.set(url,resource(path,body));
      }
    }
    if(state==='exact'||state==='stale'){
      await t.dispatch('install');
      for(const [path] of routes){
        const copy=t.stores.get(current).get(scope+path);
        assert.deepEqual(Buffer.from(await copy.clone().arrayBuffer()),bytesOf(path));
        assert.equal(t.network.filter(p=>p===path).length,Number(state!=='exact'));
      }
    }else{
      await assert.rejects(t.dispatch('install'),/Incomplete entry module/);
      assert.ok(!t.stores.has(current)&&old.has(scope+'index.html'));
      assert.ok(!t.network.includes('index.html'));
    }
  }
  console.log('✓ extracted modules need correct content and MIME, unchanged copies stay offline');
}

async function testCity(){
  const entry=scope+cityView[0];
  for(const state of ['exact','stale','missing','cut','mime']){
    const t=fixture('city-'+state,webcrypto);
    const pages=t.stores.get(ordinary);
    pages.set(entry,resource(cityView[0],'previous'));
    if(state==='exact'||state==='stale'){
      for(const path of cityView)pages.set(scope+path,startupFile(path));
      if(state==='stale')pages.set(entry,resource(cityView[0],'old'));
    }
    if(state==='cut'||state==='mime'){
      await assert.rejects(t.dispatch('install'));
      assert.ok(!t.stores.has(current) && pages.has(entry));
      assert.ok(!t.network.includes('index.html'));
      continue;
    }
    await t.dispatch('install');
    for(const path of cityView){
      const file=t.stores.get(current).get(scope+path);
      assert.ok(file,path);
      assert.deepEqual(Buffer.from(await file.clone().arrayBuffer()),bytesOf(path));
      assert.equal(t.network.filter(p=>p===path).length,Number(state==='missing'||(state==='stale'&&path===cityView[0])),path);
    }
  }
  console.log('✓ city script and style upgrade, partial download rollback and unchanged file reuse');
}

async function testMoments(){
  const path='os/char-alts.js',url=scope+path,entry='os/Moments.dc.html';
  const data=bytesOf(path);
  for(const state of ['exact','older','missing','private','cut']){
    const t=fixture('moments-'+state,webcrypto);
    const pages=t.stores.get(ordinary);
    pages.set(scope+entry,resource(entry,'previous'));
    if(state==='exact')pages.set(url,startupFile(path));
    if(state==='older')pages.set(url,resource(path,Buffer.alloc(data.length)));
    if(state==='private')pages.set(url,resource(path,data,{'Cache-Control':'private'}));
    if(state==='cut'){
      await assert.rejects(t.dispatch('install'));
      assert.ok(!t.stores.has(current) && pages.has(scope+entry));
      assert.ok(!t.network.includes('index.html'));
    }else{
      await t.dispatch('install');
      const file=t.stores.get(current).get(url);
      assert.ok(file,'alias script missing '+state);
      assert.deepEqual(Buffer.from(await file.clone().arrayBuffer()),data);
    }
    assert.equal(t.network.filter(p=>p===path).length,Number(state!=='exact'));
  }
  console.log('✓ reuse exact public character aliases on Moments upgrade, keep old cache on failure');
}

// Reopening either consumer makes output part of the transaction, even
// when the other app was never cached. On an unchanged copy no GET is due.
async function testPlayback(){
  const output='yw-voice-out.js',url=scope+output;
  for(const entry of [angel,'os/chat-voice.js','both']){
    for(const scenario of ['exact','older','missing','private-copy','other-url','vary-copy']){
      const t=fixture('playback-fetch',webcrypto);
      const before=t.stores.get(t.previous);
      const pages=t.stores.get(ordinary);
      if(entry!=='os/chat-voice.js')pages.set(scope+angel,resource(angel+'?id=local','old'));
      if(entry!==angel)before.set(scope+'os/chat-voice.js',resource('os/chat-voice.js','old'));
      const data=bytesOf(output);
      const old={
        exact:startupFile(output),older:resource(output,Buffer.alloc(data.length)),
        'private-copy':resource(output,data,{'Cache-Control':'private'}),
        'other-url':resource(output+'?id=local',data),'vary-copy':resource(output,data,{vary:'Cookie'})
      }[scenario];
      if(old)(entry===angel?pages:before).set(url,old);
      await t.dispatch('install');
      const file=t.stores.get(current).get(url);
      assert.ok(file,entry+' missing output for '+scenario);
      assert.deepEqual(Buffer.from(await file.clone().arrayBuffer()),data);
      const hit=scenario==='exact';
      assert.deepEqual(t.requests,hit?[]:[{path:output,credentials:'omit',redirect:'error'}]);
      assert.equal(t.network.filter(name=>name===output).length,Number(!hit));
      assert.ok(t.network.every(name=>!name.includes('?id=local')));
      assert.equal(t.network.at(-1),'index.html');
      await t.dispatch('activate');
      assert.ok(!t.stores.has(t.previous));
    }
    console.log('✓ exact or fresh shared speech output before activation',entry);
  }
  for(const reason of ['outage','cut','old','private','partial','html','wrong-url','vary','redirect','write']){
    const t=fixture('playback-'+reason,webcrypto);
    const before=t.stores.get(t.previous),pages=t.stores.get(ordinary);
    before.set(url,resource(output,'previous audio'));
    pages.set(scope+angel,resource(angel,'old'));
    await assert.rejects(t.dispatch('install'));
    assert.equal(t.stores.has(current),false,'no incomplete worker '+reason);
    assert.equal(t.stores.get(t.previous),before);
    assert.equal(await before.get(url).clone().text(),'previous audio');
    assert.ok(pages.has(scope+angel));
    assert.equal(t.network.includes('index.html'),false);
    assert.equal(t.network.filter(name=>name===output).length,1);
    console.log('✓ incomplete speech output keeps the older release',reason);
  }
}

async function testStartup(){
  // The login stylesheet gates desktop startup. Like the first-use guide,
  // it must be complete even if a previous warm-up missed it entirely.
  for(const path of ['os/tutorial.json','yowen-id.css','icons/icon-96.png']){
    const type=path.endsWith('.css')?'text/css':path.endsWith('.png')?'image/png':'application/json';
    for(const scenario of ['exact','missing','updated','stale','html','private','offline']){
      const url=scope+path,t=fixture(scenario+':'+path,webcrypto);
      const body=bytesOf(path);
      if(scenario!=='exact')body[1]^=1;
      if(scenario!=='missing')t.stores.get(t.previous).set(url,resource(path,body,{'content-type':type}));
      if(['exact','missing','updated'].includes(scenario)){
        await t.dispatch('install');
        assert.deepEqual(Buffer.from(await t.stores.get(current).get(url).arrayBuffer()),bytesOf(path));
        assert.ok(!t.stores.get(pages)?.has(url),'no duplicate page copy');
      }else{
        await assert.rejects(t.dispatch('install'),/Shared startup update incomplete/);
        assert.ok(!t.stores.has(current));
        assert.deepEqual(Buffer.from(await t.stores.get(t.previous).get(url).arrayBuffer()),body);
      }
      assert.equal(t.network.filter(p=>p===path).length,scenario==='exact'?0:1);
    }
    console.log('✓ verified before desktop activation, preserving the prior release on failure',path);
  }
  // The reader is an optional startup file until a group is retained.
  // The group transaction must verify it too, before changing workers.
  for(const state of ['exact','missing','stale','private','wrong-url','unavailable']){
    const t=fixture(state==='unavailable'?'reading-stale':'ok');
    const path='os/ja-reading.js', key=scope+path, data=bytesOf(path);
    const prior=t.stores.get(t.previous);
    t.stores.get(ordinary).set(scope+groups,resource(groups,'opened'));
    const old={exact:startupFile(path),stale:resource(path,Buffer.alloc(data.length)),
      private:resource(path,data,{'Cache-Control':'private'}),'wrong-url':resource(path+'?profile=one',data)};
    if(old[state])prior.set(key,old[state]);
    if(state==='unavailable'){
      await assert.rejects(t.dispatch('install'));
      assert.equal(t.stores.has(current),false);
      assert.equal(t.stores.get(t.previous),prior);
    }else{
      await t.dispatch('install');
      assert.deepEqual(Buffer.from(await t.stores.get(current).get(key).clone().arrayBuffer()),data);
    }
    assert.equal(t.network.filter(name=>name===path).length,Number(state!=='exact'),state);
  }
  console.log('✓ retained groups use the verified reading helper or keep the previous worker');
  {
    const t=fixture('ok',webcrypto);
    const {WARM_LIST,STARTUP_COPIES,STARTUP_VERSION,REOPEN,PUBLIC_COPIES,APP_REOPEN}=t.required;
    assert.equal(STARTUP_VERSION,version,'Run offline-carry.mjs --write for the current release');
    const keys=Array.from(STARTUP_COPIES,row=>row[0]);
    const excluded=new Set([...REOPEN,...APP_REOPEN.flat().map(path=>scope+path),...PUBLIC_COPIES.map(([p])=>scope+p)]);
    assert.deepEqual(Array.from(APP_REOPEN.find(b=>b[0]===cityView[0])),cityView);
    for(const path of cityView){
      assert.ok(!REOPEN.includes(scope+path) && keys.includes(path));
      assert.ok(excluded.delete(scope+path),path);
    }
    assert.ok(!REOPEN.includes(scope+'os/pet.js') && keys.includes('os/pet.js'));
    assert.deepEqual(Array.from(APP_REOPEN.find(b=>b[0]==='os/pet.js')),['os/pet.js']);
    assert.ok(excluded.delete(scope+'os/pet.js'));
    for(const name of accountScripts){
      assert.ok(REOPEN.includes(scope+name) && keys.includes(name));
      assert.ok(excluded.delete(scope+name));
      const digest=STARTUP_COPIES.find(([path])=>path===name)[2];
      assert.ok(document.includes('src="./'+name+'?v='+digest.slice(0,20)+'"'));
    }
    for(const path of ['os/tutorial.json','yowen-id.css']){
      assert.ok(REOPEN.includes(scope+path) && keys.includes(path),path);
      assert.ok(excluded.delete(scope+path),path);
    }
    // The boot programs are optional until their user-facing entries were opened.
    assert.deepEqual(keys.filter(path=>excluded.has(scope+path)).sort(),['os/char-alts.js','os/ja-reading.js','os/wx-themes.js','theme-studio/bootstrap.mjs','yw-audio.js','yw-moss-live.js','yw-stt.js','yw-voice-api.js','yw-voice-out.js']);
    for(const path of ['os/ja-reading.js']){
      assert.ok(!REOPEN.includes(scope+path));
      assert.ok(APP_REOPEN.find(b=>b[0]===groups).includes(path));
      excluded.delete(scope+path);
    }
    assert.ok(!REOPEN.includes(scope+'os/char-alts.js'));
    assert.ok(APP_REOPEN.find(b=>b[0]==='os/Moments.dc.html').includes('os/char-alts.js'));
    excluded.delete(scope+'os/char-alts.js');
    assert.ok(!REOPEN.includes(scope+'os/wx-themes.js'));
    assert.ok(APP_REOPEN.find(b=>b[0]==='os/Market.html').includes('os/wx-themes.js'));
    excluded.delete(scope+'os/wx-themes.js');
    assert.ok(!REOPEN.includes(scope+'theme-studio/bootstrap.mjs'));
    excluded.delete(scope+'theme-studio/bootstrap.mjs');
    assert.ok(!REOPEN.includes(scope+'yw-voice-out.js'));
    assert.ok(APP_REOPEN.find(b=>b[0]===angel).includes('yw-voice-out.js'));
    excluded.delete(scope+'yw-voice-out.js');
    const voice=APP_REOPEN.find(b=>b[0]==='os/Voice.html');
    for (const path of ['yw-audio.js','yw-moss-live.js','yw-stt.js','yw-voice-api.js']){
      assert.ok(voice.includes(path)&&!REOPEN.includes(scope+path));
      excluded.delete(scope+path);
    }
    for (const path of ['os/Voice.html','os/voice.js','os/voice.css','os/voice-lib.js','os/voice-pick.js','os/voice-pick.css']){
      assert.ok(voice.includes(path)&&!WARM_LIST.includes(scope+path)&&!REOPEN.includes(scope+path));
    }
    const fallback = ['os/fonts/warmth-serif-300.woff2', 'os/fonts/warmth-serif-400.woff2'];
    for(const weight of [300,400]){
      const gate='os/fonts/warmth-gate-'+weight+'.woff2';
      assert.ok(keys.includes(gate) && WARM_LIST.includes(scope+gate));
    }
    for(const path of fallback){
      assert.ok(keys.includes(path) && t.required.SHELL_LIST.includes(scope+path));
      assert.ok(!WARM_LIST.includes(scope+path) && !REOPEN.includes(scope+path));
    }
    assert.equal(new Set(keys).size,keys.length);
    assert.ok(keys.length<=120&&keys.length>0);
    assert.ok(STARTUP_COPIES.reduce((sum,[,size])=>sum+size,0)<=3*1024*1024);
    for(const [i,[path,size]] of STARTUP_COPIES.entries()){
      // Cold startup and background warm-up must never download
      // the optional GPU probe or an unopened household panel.
      if([...callView,'yw-moss-live.js','os/w3d-gpu.js','yw-cohab.js','yw-cohab.css','os/pc-studio.mjs'].includes(path)){
        assert.ok(!WARM_LIST.includes(scope+path)&&!REOPEN.includes(scope+path));
        const expected=path===callView[0]?callView:[path];
        assert.deepEqual(Array.from(t.required.LAZY_REOPEN.find(bundle=>bundle[0]===path)),expected);
      }else if(!fallback.includes(path))assert.ok(WARM_LIST.includes(scope+path),path);
      assert.ok(!excluded.has(scope+path),path);
      assert.ok(size>0 && size<=256*1024,path);
      t.stores.get(i%2?t.previous:ordinary).set(scope+path,startupFile(path));
    }
    // A used call monitor reopens its complete UI. Unused voice models
    // and the optional post-call review still depend on their own visits.
    const usedView=t.required.CALL_COPIES.map(row=>row[0]).filter(path=>callView.includes(path));
    for(const path of usedView)t.stores.get(ordinary).set(scope+path,startupFile(path));
    await checkStartup(t,[...keys,...usedView]);
    console.log('✓ exact startup and call files across old caches without new requests',keys.length,usedView.length);
  }
  for(const [reason,name,bad] of [
    ['missing',startupScript,null],
    ['private',startupScript,resource(startupScript,bytesOf(startupScript),{'Cache-Control':'private'})],
    ['query',startupScript,resource(startupScript+'?v=old',bytesOf(startupScript))],
    ['same length',startupScript,resource(startupScript,Buffer.alloc(bytesOf(startupScript).length))],
    ['html body',startupScript,resource(startupScript,bytesOf(startupScript),{'content-type':'text/html'})],
    ['bad type',font,resource(font,bytesOf(font),{'content-type':'text/plain'})],
    ['stale font',font,resource(font,Buffer.alloc(bytesOf(font).length),{'content-type':'font/woff2'})],
    ['truncated',startupScript,resource(startupScript,bytesOf(startupScript).subarray(2))],
    ['redirect',startupScript,Object.defineProperty(startupFile(startupScript),'redirected',{value:true})],
    ['vary',startupScript,resource(startupScript,bytesOf(startupScript),{Vary:'Cookie'})],
    ['quota',startupScript,startupFile(startupScript)]
  ]){
    const t=fixture(reason==='quota'?'startup-write':'ok',webcrypto);
    const cache=t.stores.get(t.previous);
    cache.set(scope+startupCSS,startupFile(startupCSS));
    if(bad)cache.set(scope+name,bad);
    await checkStartup(t,[startupCSS]);
    console.log('✓ skip only affected startup file',reason);
  }
  for(const reason of ['no crypto','other release']){
    const code=reason==='other release'?src.replace('const STARTUP_VERSION = "'+version+'"','const STARTUP_VERSION = "older"'):src;
    const t=fixture('ok',reason==='no crypto'?null:webcrypto,code);
    t.stores.get(t.previous).set(scope+startupScript,startupFile(startupScript));
    if(reason==='no crypto'){
      await t.required.carryPublic(()=>assert.fail('startup script reused without verification'),new Set());
      await assert.rejects(t.dispatch('install'),/catalog/);
      assert.ok(t.stores.has(t.previous));
      assert.ok(!t.stores.has(current));
    }else await checkStartup(t,[]);
    console.log('✓ optional program reuse disabled',reason);
  }
  // A renderer from the previous release cannot read raw templates.
  // Protect the old shell if the parser or an identity
  // module is stale, marked private or unavailable.
  for(const path of [...accountScripts,'os/lib/dc-runtime.js']){
    const mismatch=path==='os/lib/dc-runtime.js'?/Incomplete display runtime/:/Incomplete entry module/;
    for(const fault of ['stale','private','offline']){
      const t=fixture(fault+':'+path,webcrypto);
      const previous=t.stores.get(t.previous),old=bytesOf(path);
      old[4]^=1;
      previous.set(scope+path,resource(path,old));
      await assert.rejects(t.dispatch('install'),fault==='offline'?/offline/:mismatch);
      assert.ok(t.stores.get(t.previous).has(scope+'index.html'));
      assert.ok(!t.stores.get(current)?.has(scope+'index.html'));
      assert.deepEqual(t.network.filter(p=>p===path),[path]);
    }
    console.log('✓ fail closed on a mixed or private account or display module',path);
  }
  // Both the approval guard and the desktop's language converter can
  // refresh only a previously cached public copy. No invalid fallback.
  for(const path of ['os/shop-agent.js','yw-hans.js'])
  for(const scenario of ['same','updated','unseen','old','private','vary','dropped','html','save-data','disconnected','never-shared']){
    const restricted=['save-data','disconnected'].includes(scenario);
    const t=fixture(scenario==='save-data'?scenario:'checkout-'+scenario,webcrypto);
    const bucket=t.stores.get(t.previous);
    if(scenario!=='unseen')bucket.set(scope+path,scenario==='same'?startupFile(path):
      resource(path,'previous',scenario==='never-shared'?{'Cache-Control':'private'}:{}));
    if(scenario==='save-data'){
      await assert.rejects(t.dispatch('install'),/Offline update deferred/);
      assert.equal(t.network.length,0);
      assert.ok(t.stores.get(t.previous).has(scope+path));
      continue;
    }
    const fetchNew=!restricted&&!['same','unseen','never-shared'].includes(scenario);
    await checkStartup(t,['same','updated'].includes(scenario)?[path]:[],fetchNew?[path]:[]);
    console.log('✓ cached script',path,scenario);
  }
  // The two files can change together in a single public release.
  {
    const t=fixture('checkout-updated',webcrypto);
    const paths=['os/shop-agent.js','yw-hans.js'];
    for(const path of paths)t.stores.get(t.previous).set(scope+path,resource(path,'previous'));
    await checkStartup(t,paths,paths);
  }
  // The older worker never warmed these three scripts by itself. Reuse
  // previously requested copies and fill gaps only after verifying the parent.
  for(const scenario of ['partial','all','unseen','stale','private','error','html','old','redirected','cut','late']){
    const t=fixture('profile-'+scenario,webcrypto);
    const parent='os/char-plus.js',card=['os/mcp-chat.js','os/shop-chat.js','os/snoop-chat.js'];
    const bucket=t.stores.get(t.previous);
    if(scenario!=='unseen')bucket.set(scope+parent,scenario==='stale'?resource(parent,'old'):startupFile(parent));
    const copy=scenario==='partial'?[card[2]]:scenario==='all'?card:[];
    for(const path of copy)t.stores.get(ordinary).set(scope+path,startupFile(path));
    const active=!['unseen','stale'].includes(scenario);
    const expected=!active?[]:[parent,...(['partial','all'].includes(scenario)?card:card.slice(1))];
    await checkStartup(t,expected,active?card.filter(path=>!copy.includes(path)):[]);
    if(scenario==='late'){
      await new Promise(resolve=>setTimeout(resolve,50));
      assert.equal(t.stores.get(current).has(scope+card[0]),false);
    }
    console.log('✓ character card dependencies',scenario);
  }
}
// Text weather must not pull the larger animation code. An old partial
// response or a storage key that belongs to a different URL is not a hit.
for(const [kind,paths,wanted] of [
  ['core',[weather],[weather]], ['bottle',[bottle[0]],bottle],
  ['shared',[bottle[0],weather],bottle], ['shape only',[bottle[2]],[]], ['worker only',[bottle[3]],[]]
]){
  const t=fixture('ok');
  for(const [i,path] of paths.entries())t.stores.get(i?t.previous:ordinary).set(scope+path,resource(path,'old'));
  await keepGroups(t,[wanted]);
  for(const path of paths)assert.equal(t.validators.has(path),wanted.includes(path));
  assert.ok(!t.network.some(path=>path.endsWith('wb-3d.js')));
  console.log('✓ weather selection',kind);
}
for(const [kind,old] of [
  ['private',resource(weather,'old',{'Cache-Control':'private'})],
  ['credential',resource(weather+'?token=test','old')],
  ['wrong path',resource('os/other.js','old')],
  ['HTML',resource(weather,'oops',{'Content-Type':'text/html'})]
]){
  const t=fixture('ok');
  t.stores.get(ordinary).set(scope+weather,old);
  await keepGroups(t,[]);
  assert.ok(!t.network.includes(weather));
  console.log('✓ ignore unusable weather core',kind);
}
// Simulate a MessagePort. This check may neither fetch URLs nor consult
// a different app, a failed upgrade, or an obsolete worker's cache.
async function probe(t){
  const sent=[];
  await t.dispatch('message',{type:'yw-shortcuts-ready',url:scope+'other'},[{
    postMessage(result){sent.push(result);}, close(){sent.push('closed');}
  }]);
  assert.deepEqual(sent,[sent[0],'closed']);
  assert.equal(typeof sent[0],'boolean');
  return sent[0];
}
{
  const t=fixture('shortcuts'),files=[...shortcutFiles,'yw-idn.js','os/bridge.js','os/bridge.css','os/ai.css','os/phone-theme.css'];
  await t.dispatch('message',{type:'yw-shortcuts-ready'});
  assert.equal(await probe(t),false);
  await t.dispatch('install');
  await t.dispatch('activate');
  const before=t.network.length;
  const shell=t.stores.get(current),pages=t.stores.get('yw-pages-'+version);
  const stale=new Map(shell);
  t.stores.set('yw-shell-different',stale);
  assert.equal(await probe(t),true);
  for(const path of files){
    const key=scope+path,hit=shell.get(key);
    shell.delete(key);
    assert.equal(await probe(t),false,'missing '+path);
    pages.set(key,hit);
    assert.equal(await probe(t),true,'page cache '+path);
    pages.delete(key);
    shell.set(key,hit);
  }
  const key=scope+shortcuts;
  for(const [kind,reply] of [
    ['private',resource(shortcuts,'page',{'Cache-Control':'private'})],
    ['token',resource(shortcuts+'?access_token=x','page')],
    ['wrong path',resource('os/other.html','page')],
    ['wrong type',resource(shortcuts,'oops',{'Content-Type':'text/plain'})],
    ['redirect',Object.defineProperty(resource(shortcuts,'page'),'redirected',{value:true})],
  ]){
    shell.set(key,reply);
    assert.equal(await probe(t),false,kind);
  }
  shell.set(key,resource(shortcuts+'?from=settings','page'));
  assert.equal(await probe(t),true);
  assert.equal(t.network.length,before);
  console.log('✓ only complete, current public shortcut files are available offline');
}
for(const [i,group] of [...chatFiles,topics,render2D,render3D,cityTable].entries()){
  const t=fixture('ok'), path=group[0];
  t.stores.get(i%2 || group===topics?ordinary:t.previous).set(scope+path,resource(path,'old'));
  await keepGroups(t,[group]);
  assert.equal(t.validators.get(path),'"fixture"');
  assert.equal(t.network.includes(topics[0]),group===topics);
  console.log('✓ retain chat group',path);
}
{
  const t=fixture('ok');
  for(const [path] of chatFiles)t.stores.get(t.previous).set(scope+path,resource(path,'old'));
  t.stores.get(ordinary).set(scope+topics[0],resource(topics[0],'data'));
  await keepGroups(t,[...chatFiles,topics]);
  assert.equal(t.network.filter(p=>p===topics[1]).length,1);
  console.log('✓ shared topic script and data use one copy');
}
// 靈動島造型：主程式一定留著；各款樣式不整批下載，換版時只重取這台裝置存過的那幾款。
{
  const t=fixture('ok'), used='os/island-skins/riso.css';
  t.stores.get(t.previous).set(scope+used,resource(used,'old'));
  await keepGroups(t,[[used]]);
  assert.deepEqual(t.network.filter(p=>p.startsWith('os/island-skins/')),[used]);
  const w=fixture('ok');
  await w.dispatch('message',{type:'yw-warm'});
  assert.deepEqual(w.network.filter(p=>p.startsWith('os/island-skins/')),[],'do not warm island skins');
  console.log('✓ only the island skins already used on this device are kept');
}
const path='os/chat-tidy.js';
for(const [kind,make] of [
  ['style only',()=>resource('os/chat-tidy.css','style')],
  ['private',()=>resource(path,'abc',{'Cache-Control':'private'})],
  ['no-store',()=>resource(path,'abc',{'Cache-Control':'no-store'})],
  ['cookie',()=>resource(path,'abc',{'Vary':'Cookie'})],
  ['auth',()=>resource(path,'abc',{'Vary':'Authorization'})],
  ['HTML',()=>resource(path,'error',{'Content-Type':'text/html'})],
  ['query',()=>resource(path+'?v=old','other')],
  ['other URL',()=>resource('os/other.js','other')],
  ['other type',()=>new Response('abc',{headers:{'content-type':'text/javascript'}})],
  ['redirect',()=>Object.defineProperty(resource(path,'abc'),'redirected',{value:true})]
]){
  const t=fixture('ok');
  t.stores.get(t.previous).set(scope+(kind==='style only'?'os/chat-tidy.css':path),make());
  await keepGroups(t,[]);
  assert.ok(!t.validators.has(path));
  console.log('✓ ignore cached chat entry',kind);
}
{
  const t=fixture('ok');
  t.stores.get(t.previous).set(scope+path,resource('os/other.js','other',{etag:'"other"'}));
  t.stores.get(ordinary).set(scope+path,resource(path,'valid'));
  await keepGroups(t,[chatFiles[0]]);
  assert.equal(t.validators.get(path),'"fixture"','use only a validator for this exact URL');
  console.log('✓ valid ordinary copy behind an unrelated shell entry');
}
for(const kind of ['mismatched','private','vary','redirect','unconditional','weak','modified','newer','wildcard','list','bad-date']){
  const t=fixture('revalidate-'+kind);
  const file=resource(path,'old');
  if(['unconditional','modified','newer','bad-date'].includes(kind))file.headers.delete('etag');
  if(['modified','newer'].includes(kind))file.headers.set('last-modified','Thu, 17 Dec 2026 10:00:00 GMT');
  if(kind==='bad-date')file.headers.set('last-modified','not a timestamp');
  if(kind==='wildcard')file.headers.set('etag','*');
  if(kind==='list')file.headers.set('etag','"a", "b"');
  t.stores.get(t.previous).set(scope+path,file);
  if(kind==='weak'||kind==='modified'){
    await keepGroups(t,[chatFiles[0]]);
    assert.equal(t.stores.get(current).get(scope+path),file);
  }else {
    await assert.rejects(t.dispatch('install'),/validator|revalidation/);
    assert.ok(!t.stores.has(current));
    assert.equal(t.stores.get(t.previous).get(scope+path),file);
  }
  assert.ok(t.network.includes(path));
  console.log('✓ chat revalidation',kind);
}
for(const mode of ['disconnected','low','save-data']){
  const t=fixture(mode);
  await t.dispatch('message',{type:'yw-warm'});
  assert.deepEqual(t.network,[],'no idle download in '+mode);
  console.log('✓ deferred idle downloads',mode);
}

// A same-size but damaged public catalog must never evict a working shell.
for(const scenario of ['outage','cut','other','html','private','range']){
  const t=fixture('pack-'+scenario);
  const prev=t.stores.get(t.previous);
  await assert.rejects(t.dispatch('install'),/catalog/);
  assert.equal(t.stores.get(t.previous),prev);
  assert.ok(!t.stores.has(current));
  assert.ok(!t.network.includes('index.html'));
  assert.equal(t.network.filter(name=>name===roster).length,1);
  console.log('✓ rejected role pack',scenario);
}
for(const bad of [false,true]){
  const t=fixture('ok');
  const bytes=Buffer.from(roleData);
  if(bad)bytes[11]^=1;
  t.stores.get(t.previous).set(scope+roster,resource(roster,bytes,{'content-type':'application/octet-stream'}));
  await t.dispatch('install');
  assert.equal(t.network.filter(name=>name===roster).length,Number(bad));
  const saved=t.stores.get(current).get(scope+roster);
  assert.deepEqual(Buffer.from(await saved.arrayBuffer()),roleData);
  console.log('✓ verified previous public catalog',bad?'refetched':'reused');
}
