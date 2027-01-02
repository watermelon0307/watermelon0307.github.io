// Only pin named, public assets. No enumeration of a user's Cache Storage.
// Run from any directory with Node 22+. The default mode checks without writing.
import assert from 'node:assert/strict';
import {templateApps} from './offline-entry-set.mjs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {readFile,writeFile} from 'node:fs/promises';
const root=new URL('../../',import.meta.url);
const args=process.argv.slice(2);
assert.ok(!args.length||args.length===1&&args[0]==='--write','usage: node tools/check/offline-carry.mjs [--write]');
// The on-demand Home chooser needs only desk.*. Generate the same five
// translations from the canonical Settings dictionary before hashing.
const pickerPath = new URL('os/desk/picker.mjs',root);
const pickerSource = await readFile(pickerPath,'utf8');
const dictionary = await readFile(new URL('os/i18n.js',root),'utf8');
const deskRows = [...dictionary.matchAll(/^    'desk\.([^']+)': five\((.*)\),$/gm)].map(([,key,raw])=>{
  const words=JSON.parse('['+raw+']');
  assert.ok(words.length===5 && words.every(w=>typeof w==='string' && w.length));
  return '  '+JSON.stringify(key)+': '+JSON.stringify(words);
});
assert.ok(deskRows.length>=33,'Missing launcher translations');
const deskSource=/^const deskTexts = \{\n[\s\S]+?^\}$/gm;
assert.equal(pickerSource.match(deskSource)?.length,1,'Missing launcher table');
const pickerNext=pickerSource.replace(deskSource,()=>'const deskTexts = {\n'+deskRows.join(',\n')+'\n}');
if (pickerNext!==pickerSource) {
  assert.equal(args[0],'--write','Refresh launcher labels with node tools/check/offline-carry.mjs --write');
  await writeFile(pickerPath,pickerNext);
}
// Generate the small Memory window's receipt labels from the same
// dictionary as the source viewer. This context has no browser storage.
const receiptLocale = {module:{exports:{}}};
runInNewContext(dictionary,receiptLocale,{filename:'os/i18n.js',timeout:3000});
const receiptCatalog=receiptLocale.module.exports;
// Both chat frames only use six translation families. Keep the original
// runtime and date formatting together with the matching five-language rows.
const chatDictionary = /^  var DICT = \{\n([\s\S]+?)^  \};$/gm;
const chatFamilies = ['chat','cv','lib','find','group','gcall'];
assert.equal(dictionary.match(chatDictionary)?.length,1,'Chat dictionary source changed');
const chatKeys=[];
const chatSource = dictionary.slice(dictionary.indexOf('(function (root) {')).replace(chatDictionary,(_,rows)=>{
    const picked=rows.split('\n').filter(row=>{
      if(!row.trim()||row.trim().startsWith('//'))return false;
      const match=/^    '([^']+)':/.exec(row);
      assert.ok(match,'Chat translation row syntax changed');
      const key=match[1];
      if(!chatFamilies.includes(key.split('.')[0]))return false;
      chatKeys.push(key);
      return true;
    });
    return '  var DICT = {\n'+picked.join('\n')+'\n  };';
  });
assert.ok(chatFamilies.every(name=>chatKeys.some(k=>k.startsWith(name+'.'))));
assert.deepEqual(Array.from(receiptCatalog.missingTranslations(chatKeys)),[]);
// Ship a complete fallback even on an interrupted update. Both parsers
// can format dates without waiting for a second dictionary request.
assert.ok(!/<\/script|<!--/i.test(chatSource),'Unsafe inline locale');
assert.ok(Buffer.byteLength(chatSource)<=52*1024,'Chat dictionary budget exceeded');
for(const file of ['os/Main.dc.html','os/Group.html']){
  const page=await readFile(new URL(file,root),'utf8');
  const block=/^<script data-chat-locale="os\/i18n\.js">[\s\S]*?<\/script>$/gm;
  assert.equal(page.match(block)?.length,1,'Missing chat dictionary in '+file);
  await generated(file,page,page.replace(block,()=>'<script data-chat-locale="os/i18n.js">\n'+chatSource.trimEnd()+'\n</script>'));
}

// Only failed, independent, same-origin chat assets can use this table.
// Put the digests on Main, not on the signed-out or desktop entry paths.
{
  const file='os/Main.dc.html', page=await readFile(new URL(file,root),'utf8');
  const assets=[
    ...['live','plus','menu','ops','voice','more','docs','files','tidy',
      'pics','travel','taisho','scroll','reveal'].map(key=>'chat-'+key+'.js'),'pinch-view.js',
    ...['live','plus','pics','menu','taisho'].map(key=>'chat-'+key+'.css')
  ];
  const record={};
  for(const asset of assets){
    const data=await readFile(new URL('os/'+asset,root));
    assert.ok(data.length>0 && data.length<=512*1024,asset);
    record[asset]=createHash('sha256').update(data).digest('hex');
  }
  const pin=/<script type="application\/json" data-chat-repair>\{[^\n]*\}<\/script>/g;
  assert.equal(page.match(pin)?.length,1,'Missing chat recovery pins');
  await generated(file,page,page.replace(pin,()=>'<script type="application/json" data-chat-repair>'+JSON.stringify(record)+'</script>'));
}

const labelKeys=['memoryChecking','memoryGone','memoryInUse','back','error'];
assert.equal(receiptCatalog.missingTranslations(labelKeys.map(k=>'core.'+k)).length,0);
const receiptRows=labelKeys.map(key=>{
  const row={};
  for(const {code} of receiptCatalog.langs()){
    receiptCatalog.setLang(code,{reloading:true});
    row[code]=receiptCatalog.t('core.'+key);
  }
  return '    '+JSON.stringify(key)+': '+JSON.stringify(row);
});
async function generated(file,before,after){
  if(before===after)return;
  assert.equal(args[0],'--write','Refresh '+file+' with node tools/check/offline-carry.mjs --write');
  await writeFile(new URL(file,root),after);
}
// A tab opened before this update may still have the old parser cached.
// Pin every raw template to the parser used by the shell's matching preload.
const runtimePath='os/lib/dc-runtime.js';
const runtimeHash=createHash('sha256').update(await readFile(new URL(runtimePath,root))).digest('hex');
const lessonFiles=[];
const lessonPins=/^const FIRST_CHAT_FILES = \[[^\n]*\];$/gm;
for (const file of [...templateApps.map(name=>'os/'+name+'.dc.html'),'warmth-os.js']) {
  const source=await readFile(new URL(file,root),'utf8');
  if(file!=='warmth-os.js'){
    const markup=source.match(/<x-dc hidden><script type="text\/x-dc-template">([\s\S]*?)<\/script><\/x-dc>/);
    assert.ok(markup && !/<\/?script\b/i.test(markup[1]),'Unexpected executable content inside '+file);
  }
  const url=/"lib\/dc-runtime\.js(?:\?v=[a-f0-9]{20})?"/g;
  assert.equal(source.match(url)?.length,1,'Missing runtime in '+file);
  let page=source.replace(url,'"lib/dc-runtime.js?v='+runtimeHash.slice(0,20)+'"');
  if (file==='os/FirstChat.dc.html') {
    // The local script, style and embedded nine-step conversation must
    // survive an interrupted upgrade as one compatible set.
    for (const name of ['first-chat.js','first-chat.css']) {
      const bytes=await readFile(new URL('os/'+name,root));
      const hash=createHash('sha256').update(bytes).digest('hex');
      const asset=new RegExp('"'+name.replace('.','\\.')+'(?:\\?v=[a-f0-9]{20})?"','g');
      assert.equal(page.match(asset)?.length,1,'Missing lesson asset '+name);
      page=page.replace(asset,'"'+name+'?v='+hash.slice(0,20)+'"');
      lessonFiles.push(['os/'+name,bytes.length,hash]);
    }
    lessonFiles.unshift([file,Buffer.byteLength(page),createHash('sha256').update(page).digest('hex')]);
  }
  await generated(file,source,page);
}
const hallFiles=[];
const hallPage=await readFile(new URL('os/Memory.html',root),'utf8');
let hallHtml=hallPage;
for(const name of ['memory.js','memory-vec.js','memory-tidy.js','memory-shore.js','memory-3d.js','memory-3d-lite.js','memory.css']){
  const file='os/'+name, page=await readFile(new URL(file,root),'utf8');
  let body=page;
  if(name==='memory.js'){
    const match=/^  const receiptLabels = \{\n[\s\S]*?^  \};$/gm;
    assert.equal(page.match(match)?.length,1);
    body=page.replace(match,()=>'  const receiptLabels = {\n'+receiptRows.join(',\n')+'\n  };');
    await generated(file,page,body);
  }
  const hash=createHash('sha256').update(body).digest('hex');
  hallFiles.push([file,Buffer.byteLength(body),hash]);
  const attr=name.endsWith('.css') || name==='memory-3d-lite.js' ? 'href' : 'src';
  const tag=new RegExp(attr+'="'+name.replace('.','\\.')+'(?:\\?v=[a-f0-9]{20})?"','g');
  assert.equal(hallHtml.match(tag)?.length,1);
  hallHtml=hallHtml.replace(tag,attr+'="'+name+'?v='+hash.slice(0,20)+'"');
}
await generated('os/Memory.html',hallPage,hallHtml);
// Keep the virtual wallet and its transfer confirmation on one release.
// Public scripts and CSS only. The journal remains in the active profile.
const walletPins=/^const WALLET_FILES = \[[^\n]*\];$/gm;
const walletFiles=[];
const payDoc=await readFile(new URL('os/Pay.html',root),'utf8');
let payPage=payDoc;
for(const name of ['pay.css','pay-ask.js','pay.js']){
  const bytes=await readFile(new URL('os/'+name,root));
  assert.ok(bytes.length>0 && bytes.length<256*1024,name);
  const hash=createHash('sha256').update(bytes).digest('hex');
  const src=new RegExp('"'+name.replace('.','\\.')+'(?:\\?v=[a-zA-Z0-9._-]{1,96})?"','g');
  assert.equal(payPage.match(src)?.length,1,'Missing wallet asset '+name);
  payPage=payPage.replace(src,'"'+name+'?v='+hash.slice(0,20)+'"');
  walletFiles.push(['os/'+name,bytes.length,hash]);
}
walletFiles.unshift(['os/Pay.html',Buffer.byteLength(payPage),createHash('sha256').update(payPage).digest('hex')]);
await generated('os/Pay.html',payDoc,payPage);
const forumPins=/^const ANGEL_THREAD_FILES = \[[^\n]*\];$/gm;
const forumFiles=[];
const angel=await readFile(new URL('os/Angel.html',root),'utf8');
const readers=[...angel.matchAll(/src="(angel\/an-(?:core|feed|people|space)\.js\?v=[a-zA-Z0-9.-]+)"/g)].map(m=>'os/'+m[1]);
assert.equal(new Set(readers.map(p=>p.split('?')[0])).size,4,'Missing ANGEL.NET card reader');
for (const path of ['os/Angel.html',...readers]) {
  const body=await readFile(new URL(path,root));
  assert.ok(body.length>0 && body.length<256*1024,path);
  forumFiles.push([path,body.length,createHash('sha256').update(body).digest('hex')]);
}
const hallPins=/^const MEMORY_VIEW_FILES = \[[^\n]*\];$/gm;
const worker=new URL('sw.js',root);
const src=await readFile(worker,'utf8');
const themes=['abyss','amethyst','christmas','gothic','valentine','vapor'];
const graphics=['vendor/three/three.min.js','os/weather-bottle/wb-3d-glsl.js','os/weather-bottle/wb-3d-parts.js','os/weather-bottle/wb-3d.js'];
const walls=['aether','apricot','aurora','berrynote','celadon','clearsky','dream','ember','milktea','mintdiary','moon','neon','pinkfog','ribbon','starglass','wisteria']
  .flatMap(name=>['day-p','day-w','night-p','night-w'].map(kind=>'os/art/themes/'+name+'-'+kind+'.webp'));
// Public sample art only. No private avatars, account keys, or URL scans.
const portraits=['asakuraminato','duheng','zero','xiatang','lingyao','jiangyubai','wuyan','jiangyu',
  'herl','guwenzhou','liwei','izawaseiya','aetheran','gen','peijin'].map(name=>'avatars/'+name+'.webp');
const paths=[
  'icons/apple-touch-icon.png','icons/icon-96.png',
  ...themes.flatMap(name=>['','-tab','-tab-l'].map(kind=>'os/dream-wall/'+name+kind+'.webp')),
  ...['christmas','gothic','valentine'].map(name=>'os/dream-wall/'+name+'-live.webp'),
  // 十六套主題的桌布（日夜 × 直橫）：只有這台裝置用過的那幾張會沿用，不會替沒選過的主題下載
  ...walls,
  ...portraits,
  ...graphics,
  // 只保留用過且雜湊相符的公開桌寵程式，從不讀取領養紀錄或個人造型。
  ...['desktop.mjs','rig.js','look.js','props.js','anims.js','store.js'].map(file=>'os/pet-'+file)
];
assert.equal(new Set(paths).size,paths.length);
const lines=[];
let total=0,wallSize=0,portraitSize=0;
for(const path of paths){
  const body=await readFile(new URL(path,root));
  assert.ok(body.length>0 && body.length<=1024*1024,path);
  if(walls.includes(path)){ assert.ok(body.length<=120*1024,path+' over 120 KB'); wallSize+=body.length; }
  else if(portraits.includes(path))portraitSize+=body.length;
  else total+=body.length;
  const digest=createHash('sha256').update(body).digest('hex');
  const fields=[path,body.length,digest];
  if(graphics.includes(path))fields.push('weather');
  if(portraits.includes(path))fields.push('social');
  if(path.startsWith('os/pet-'))fields.push('pet');
  lines.push('  '+JSON.stringify(fields));
}
assert.ok(portraitSize<=512*1024,'Optional demo portraits exceed 512 KiB');
assert.ok(total<2*1024*1024,'Optional carry-over exceeds 2 MiB');
assert.ok(wallSize<16*300*1024,'Theme wallpapers exceed 300 KB per theme');
const prefix='const PUBLIC_COPIES = [\n',suffix='\n]; // public copies';
assert.equal(src.split(prefix).length,2);
assert.equal(src.split(suffix).length,2);
const from=src.indexOf(prefix)+prefix.length;
const to=src.indexOf(suffix);
assert.ok(to>=from);
// Only the common entry points and their lazy dependencies are eligible.
// New pages, personal data, URLs with queries and arbitrary stored files
// are out of scope. Review additions against the offline browser trace.
const jyutping='os/finder/jyutping.json';
const englishDict='os/finder/cmu-en.bin';
const callAssets=[jyutping,englishDict,
  'os/call-take.mjs', 'os/call-practice.mjs', 'os/call-diction.mjs', 'os/call-turn.mjs', 'os/call-turn-worker.mjs',
  'os/call-panel.js', 'os/call-singing.js', 'os/call-score.js', 'os/call-study.mjs', 'os/call-review.mjs', 'os/call-study.css', 'os/call-panel.css', 'os/call-rhythm.js', 'os/call-sense.js', 'os/call-language.js', 'os/call-stream.js', 'os/call-capture.js', 'os/call-vad-worker.js', 'os/call-vad.wasm', 'os/call-yue.wasm', 'os/call-lid.wasm', 'os/call-end.wasm', 'os/call-text.wasm', 'os/call-encoder.wasm', 'os/call-pack.mjs', 'os/call-pack-worker.mjs', 'vendor/ort/ort.wasm.min.mjs', 'vendor/ort/ort-wasm-simd-threaded.mjs', 'os/call-screen.mjs', 'os/call-notes.mjs', 'os/call-scribe.js', 'os/call-webrtc.js',
];
const startup=[
  'os/char-plus.js', 'os/mcp-chat.js', 'os/shop-chat.js', 'os/snoop-chat.js',
  'os/fx.css', 'os/fx.js', 'os/tutorial.json', 'yw-hans.js',

  'os/chat-sing.css', 'os/chat-sing.js', 'os/sing-client.js', 'yw-audio.css',
  'yw-audio.js', 'yw-call-avatar.js', 'yw-call-l2d.css', 'yw-call-l2d.js',
  'yw-call-monitor.css', 'yw-call-monitor.js', 'yw-call-turn.js', 'yw-say.js',
  'yw-call-extras.css', 'yw-call-extras.js',
  'yw-sing.css', 'yw-sing.js', 'yw-singlab-api.js', 'yw-stt.js',
  'yw-voice-api.js', 'yw-voice-out.js',

  'os/fonts/cormorant-garamond-300.woff2', 'os/fonts/cormorant-garamond-400.woff2', 'os/fonts/jost-300.woff2', 'os/fonts/jost-400.woff2',
  'os/fonts/jost-500.woff2',
  'os/fonts/warmth-gate-300.woff2', 'os/fonts/warmth-gate-400.woff2',
  'os/fonts/warmth-serif-300.woff2', 'os/fonts/warmth-serif-400.woff2', 'os/fonts/cormorant-garamond-500.woff2',
  'os/fonts/cormorant-garamond-400-italic.woff2', 'os/fonts/cormorant-garamond-500-italic.woff2', 'os/fonts/playfair-display-400.woff2',
  'os/fonts/playfair-display-600.woff2', 'os/fonts/playfair-display-400-italic.woff2', 'os/fonts/pinyon-script-400.woff2',

  'os/bond.js', 'os/char-alts.js', 'os/char-gone.js',
  'os/chat-vfx.js', 'os/chat-visit.css', 'os/chat-visit.js',
  'os/douyin-together.js', 'os/emoji-art.js', 'os/emoji.js', 'os/friends.js',
  'os/ja-reading.js', 'os/lumina/lumina-icon-256.webp',
  'os/meituan-agent.js', 'os/pet.js', 'os/pinch-view.js',
  'os/screen-chat.js', 'os/shop-agent.js', 'os/snoop.js', 'os/stk-plus.js',
  'os/together.js', 'os/w3d-gpu.js', 'os/write-style.css', 'os/write-style.js',
  'os/wx-liquid.css', 'os/wx-liquid.js', 'os/wx-manage.js', 'os/wx-themes.js',
  'os/wx.css', 'os/wx.js',

  'neon-galgame.css', 'neon-galgame.js', 'neon-iso25d.css', 'neon-iso25d.js',
  'neon-rpg.css', 'neon-rpg.js', 'neon-upgrade.css', 'neon-upgrade.js',
  'theme-studio/bootstrap.mjs', 'yowen-id.css', 'yw-ads-config.js', 'yw-ads.js',
  'yw-city3d-guard.js', 'yw-closet.css', 'yw-closet.js', 'yw-cohab.css',
  'yw-cohab.js', 'yw-cover-api.js', 'yw-diag.js', 'yw-discover.css',
  'yw-discover.js', 'yw-gift.js', 'yw-listen-log.js', 'yw-moss-live.js',
  'yw-music-account.js', 'yw-music-companion.css', 'yw-music-companion.js', 'yw-music-core.js',
  'yw-native.css', 'yw-ncm.js', 'yw-notice.js', 'yw-pcstudio.js', 'os/pc-studio.mjs',
  'yowen-id.js', 'yowen-supabase.js', 'yw-profile-sync.js', 'yw-theme-tokens.css', 'yw-timelab.js',
  'yw-vfx.js', 'yw-visit.js',
  'yw-visual.css', 'yw-websearch.js',
];
assert.equal(new Set([...paths,...startup,...callAssets]).size,paths.length+startup.length+callAssets.length);
const version=src.match(/^const VERSION = "([a-zA-Z0-9._-]+)"/m)?.[1];
assert.ok(version);
const document=await readFile(new URL('index.html',root),'utf8');
assert.equal(document.match(/name="yw-build" content="([^"]+)"/)?.[1],version,
  'Check the build in index.html and sw.js before generating hashes.');
// Keep both parser-critical copies byte-identical to the standalone
// scripts. A signed-out root visit leaves before fetching any application.
// Authenticated storage must already be partitioned when the gate reads it.
const identityTag='<script data-account-root data-source="yw-idn.js">';
assert.equal(document.search(/<script\b/i),document.indexOf(identityTag),'Account isolation must run first');
async function inline(input,tag,path,label){
  assert.equal(input.split(tag).length,2,'Missing or duplicate '+label);
  const source=await readFile(new URL(path,root),'utf8');
  assert.ok(source.length>0&&!/<\/script\b/i.test(source),'Invalid inline source '+path);
  const begin=input.indexOf(tag)+tag.length,end=input.indexOf('</script>',begin);
  assert.ok(end>begin);
  const output=input.slice(0,begin)+'\n'+source+input.slice(end);
  if (!args.length) assert.ok(output===input,'Run node tools/check/offline-carry.mjs --write to refresh '+label);
  return output;
}
const withIdentity=await inline(document,identityTag,'yw-idn.js','account isolation');
const withSettings=await inline(withIdentity,'<script data-source="os/preferences.js">','os/preferences.js','preferences');
// The full first press must work even if the connection disappears just
// after Home becomes interactive. Keep the old import URL for cached tabs.
const homeFile=new URL('os/Home.dc.html',root);
const homePage=await readFile(homeFile,'utf8');
const homeWithDrag=await inline(homePage,'<script type="module" data-source="desk/folders.mjs">','os/desk/folders.mjs','folder gestures');
if (homePage!==homeWithDrag) await writeFile(homeFile,homeWithDrag);
const rows=[], startupDigests=new Map();
let size=0;
for(const path of startup){
  assert.match(path,/^(?:[a-z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.(?:m?js|css|woff2|webp|json)$/);
  if(path.endsWith('.json'))assert.equal(path,'os/tutorial.json');
  const body=await readFile(new URL(path,root));
  assert.ok(body.length>0 && body.length<=256*1024,path);
  size+=body.length;
  const digest=createHash('sha256').update(body).digest('hex');
  startupDigests.set(path,digest);
  rows.push('  '+JSON.stringify([path,body.length,digest]));
}
assert.ok(size<=3*1024*1024 && rows.length<=120,'Startup copy limit exceeded');
const start='const STARTUP_VERSION = ',end=']; // startup copies';
// Bind each optional language to the same public file used by both views.
// The service worker consults only explicit paths in the active catalog.
const catalog=await readFile(new URL('os/academy-index.js',root),'utf8');
const banks=JSON.parse(catalog.match(/window\.AcademyIndex = (.+);/)[1]);
const lessons=[];
for (const [id,bank] of Object.entries(banks)){
  assert.match(id,/^[a-z]{2}$/);
  const path='os/academy/'+id+'.json',body=await readFile(new URL(path,root));
  assert.ok(body.length>0&&body.length<1024*1024,path);
  const digest=createHash('sha256').update(body).digest('hex');
  assert.equal(bank.digest,digest,'Rebuild os/academy-index.js for '+id);
  lessons.push('  '+JSON.stringify([path,body.length,digest]));
}
assert.ok(lessons.length>0&&lessons.length<100);
const left='const ACADEMY_COPIES = [\n',right=']; // academy copies';
const edition=src.slice(0,from)+lines.join(',\n')+src.slice(to);
assert.equal(edition.split(left).length,2);
assert.equal(edition.split(right).length,2);
const main=edition.slice(0,edition.indexOf(left)+left.length)+lessons.join(',\n')+'\n'+edition.slice(edition.indexOf(right));
assert.equal(main.split(start).length,2);
assert.equal(main.split(end).length,2);
const begin=main.indexOf(start)+start.length;
const stop=main.indexOf(end);
assert.ok(stop>begin);
// The first SDK install may precede the first visit to the player. Pin
// only public files needed by these two frames, never a user's program.
const runtime=[
  'os/MyApp.html','os/myapp.js','os/myapps.js','os/applab.css','os/skin/MyApp.css',
  'os/Developer.html','os/market-api.js','os/shared/markup.mjs',
  'os/bridge.js','os/bridge.css','os/skin/kit.css','os/skin/aero.css','os/skin/motion.js',
  'os/i18n.js','yw-idn.js','yw-sdk.js','yw-release.js',
  ...['app.mjs','example.mjs','editions.mjs','handoff.mjs','keys.mjs','strings.mjs','styles.css','player.mjs']
    .map(name=>'os/developer/'+name)
];
const pinned=[];
let bytes=0;
assert.equal(new Set(runtime).size,runtime.length);
for(const path of runtime){
  const data=await readFile(new URL(path,root));
  assert.ok(data.length>0&&data.length<=256*1024,path);
  bytes+=data.length;
  pinned.push('  '+JSON.stringify([path,data.length,createHash('sha256').update(data).digest('hex')]));
}
assert.ok(bytes<=768*1024);
const coreStamped=main.slice(0,begin)+JSON.stringify(version)+';\nconst STARTUP_COPIES = [\n'+rows.join(',\n')+'\n'+main.slice(stop);
// Separate budget. Only these two audited loader files from the optional
// onnxruntime-web package may share the carry list. Never preload a speech pack.
const ort=new Map([
  ['vendor/ort/ort.wasm.min.mjs','c21d9c326d453a4a61398270c804d5979e118540597cb0c07f7b3d64e6098234'],
  ['vendor/ort/ort-wasm-simd-threaded.mjs','30ed0b5cd1182ede931fea448afb567d4dc705ec957af09f108a2be5f770dac3']
]);
const callCopies=[];
let callBytes=0,loaderBytes=0,encoderBytes=0;
for (const path of callAssets) {
  if(path!==jyutping&&path!==englishDict&&!ort.has(path))assert.match(path,/^os\/call-[a-z-]+\.(?:m?js|css|wasm)$/);
  const data=await readFile(new URL(path,root));
  assert.ok(data.length>0&&data.length<=(path===englishDict?800:path==='os/call-vad.wasm'?512:192)*1024,path);
  if (path.endsWith('.wasm')) assert.ok(WebAssembly.validate(data),path);
  // Diction dictionaries have independent file budgets. Include the local
  // language classifier in the same total as the other voice classifiers.
  if(path===jyutping){
    assert.ok(data.length<=128*1024);
    assert.equal(JSON.parse(data).syllables.length,1869);
  }else if(path===englishDict){
    assert.equal(data.length,801566);
    assert.equal(createHash("sha256").update(data).digest("hex"),"71c99d0fbf51f15aea06b6680a50afac301f11728aefb3e5b391a62f0d566ded");
  }else if(path==='os/call-text.wasm'){
    assert.ok(data.length<=152*1024,"Unexpected language classifier size");
    callBytes+=data.length;
    const detector=await readFile(new URL("os/call-sense.js",root),"utf8");
    assert.ok(detector.includes("data.byteLength!=="+data.length));
    assert.ok(detector.includes(createHash("sha256").update(data).digest("hex")));
  }else if(path==='os/call-encoder.wasm'){
    // Opt-in pack runtime only. One module, including both execution paths.
    assert.equal(encoderBytes,0);
    assert.ok(data.length<=56*1024,"Unexpected device encoder size");
    encoderBytes=data.length;
    const decoder=await readFile(new URL("os/call-pack-worker.mjs",root),"utf8");
    const digest=createHash("sha256").update(data).digest("hex");
    assert.ok(decoder.includes('size:'+data.length+',sha:"'+digest+'"'));
    assert.equal(WebAssembly.Module.customSections(new WebAssembly.Module(data),"warmth.dot").length,1);
  }else if(ort.has(path)) loaderBytes+=data.length;
  else callBytes+=data.length;
  const hash=createHash('sha256').update(data).digest('hex');
  if(ort.has(path))assert.equal(hash,ort.get(path),path);
  callCopies.push('  '+JSON.stringify([path,data.length,hash]));
}
// One shared budget for optional call features and all five detectors.
// Previously 1220 KiB of code and up to 192 KiB of text detector separately.
assert(loaderBytes<=77*1024,'Unexpected size of pinned optional ASR loaders');
assert(encoderBytes>0 && callBytes<=1400*1024 && callCopies.length<=34,`Call module budget exceeded (${callBytes} bytes, ${callCopies.length} files)`);
const callHeader='const CALL_COPIES = [\n',callFooter=']; // call copies';
assert.equal(coreStamped.split(callHeader).length,2);
assert.equal(coreStamped.split(callFooter).length,2);
const stamped=coreStamped.slice(0,coreStamped.indexOf(callHeader)+callHeader.length)+
  callCopies.join(',\n')+'\n'+coreStamped.slice(coreStamped.indexOf(callFooter));
const entry='const SDK_PLAYER_COPIES = [\n',endPlayer=']; // sdk player copies';
assert.equal(stamped.split(entry).length,2);
assert.equal(stamped.split(endPlayer).length,2);
const developer=stamped.slice(0,stamped.indexOf(entry)+entry.length)+pinned.join(',\n')+'\n'+stamped.slice(stamped.indexOf(endPlayer));
// Only pin the shipped layout CSS and images referenced by it. Exclude
// imported user themes, URL parameters, data URIs and unlisted files.
const lookFiles=new Set(['scene','curtain','snow','street','grove','chapel','custard','pocket','soda'].map(name=>'os/chat-styles/'+name+'.css'));
for(const path of [...lookFiles]){
  const css=await readFile(new URL(path,root),'utf8');
  for(const [,name] of css.matchAll(/url\(\s*["']?(img\/[a-z0-9-]+\.webp)["']?\s*\)/g)){
    lookFiles.add('os/chat-styles/'+name);
  }
}
// 角色固定主題（os/character-theme.js 用到才載）：樣式檔與它們引用的底圖，換版本時一起搬過去
const persona='os/character-themes/',personas=['base','letter','velvet','trial','film','campus','y2k','metro'];
for(const id of personas){
  lookFiles.add(persona+id+'.css');
  const css=await readFile(new URL(persona+id+'.css',root),'utf8');
  for(const [,name] of css.matchAll(/url\(\s*["']?(img\/[a-z0-9-]+\.webp)["']?\s*\)/g))lookFiles.add(persona+name);
}
const looks=[];
let lookSize=0;
for(const path of [...lookFiles].sort()){
  const body=await readFile(new URL(path,root));
  assert(body.length>0 && body.length<=256*1024,path);
  lookSize+=body.length;
  looks.push('  '+JSON.stringify([path,body.length,createHash('sha256').update(body).digest('hex')]));
}
assert(lookSize<4*1024*1024,'Chat layout files exceed the local verification budget');
const lookStart='const CHAT_STYLE_COPIES = [\n',lookEnd=']; // chat style copies';
assert.equal(developer.split(lookStart).length,2);
assert.equal(developer.split(lookEnd).length,2);
const layout=developer.slice(0,developer.indexOf(lookStart)+lookStart.length)+looks.join(',\n')+'\n'+developer.slice(developer.indexOf(lookEnd));
// Keep previously bundled modules available after upgrade, including
// when the old app never opened these screens or used this provider.
const script=await readFile(new URL('index.app.js',root),'utf8');
const classicPath='os/classic/shell.mjs';
const classic=await readFile(new URL(classicPath,root),'utf8');
const routes=[...classic.matchAll(/= ywViewGroup\("\.\/(os\/classic\/[a-z-]+\.mjs)", \(\) => \(\{([^}]+)\}\)\);/g)];
assert.deepEqual(routes.map(m=>m[1]),['os/classic/characters.mjs','os/classic/daily.mjs','os/classic/personal.mjs','os/classic/city.mjs','os/classic/social.mjs','os/classic/chat.mjs','os/classic/profile.mjs','os/classic/residence.mjs','os/classic/pet.mjs','os/classic/market.mjs','os/classic/services.mjs']);
const uiFiles=[];
for(const [,path,vars] of routes){
  const body=await readFile(new URL(path,root));
  assert.ok(body.length>0 && body.length<=256*1024,path);
  const args=vars.split(', ');
  assert.deepEqual(args,[...new Set(args)].sort(),path);
  const source=body.toString('utf8');
  assert.ok(source.includes('export function create({'+vars+'}) {'),path);
  assert.ok(source.includes('export const inputs = '+JSON.stringify(args.join(' '))+';'),path);
  uiFiles.push([path,body.length,createHash('sha256').update(body).digest('hex')]);
}
// Both pieces share a room schema. The old page loaded them together.
assert.ok(script.includes('import("./yw-angel-room.js"+suffix)'));
assert.ok(document.includes('src="./yw-angel.js"')&&!document.includes('src="./yw-angel-room.js"'));
for(const path of ['yw-angel.js','yw-angel-room.js']){
  const code=await readFile(new URL(path,root));
  assert.ok(code.length>0 && code.length<=512*1024,path);
  assert.ok(code.toString('utf8').includes('registerRoomTables'),path);
  uiFiles.push([path,code.length,createHash('sha256').update(code).digest('hex')]);
}
const social='yw-angel-social.mjs';
assert.ok((await readFile(new URL('yw-angel.js',root),'utf8')).includes('import("./yw-angel-social.mjs"+suffix)'));
assert.ok(!document.includes('src="./yw-angel-social.mjs"'));
const operations=await readFile(new URL(social,root));
assert.ok(operations.length>0 && operations.length<=128*1024,social);
assert.match(operations.toString('utf8'),/export function createActions\(/);
uiFiles.push([social,operations.length,createHash('sha256').update(operations).digest('hex')]);
const activity='yw-angel-activity.mjs';
assert.ok((await readFile(new URL('yw-angel.js',root),'utf8')).includes('import("./yw-angel-activity.mjs"+suffix)'));
assert.ok(!document.includes('src="./yw-angel-activity.mjs"'));
const generation=await readFile(new URL(activity,root));
assert.ok(generation.length>0 && generation.length<=128*1024,activity);
assert.match(generation.toString('utf8'),/export function createActivity\(/);
uiFiles.push([activity,generation.length,createHash('sha256').update(generation).digest('hex')]);
const video='os/douyin-player.mjs';
const videoCode=await readFile(new URL(video,root));
assert.ok(videoCode.length>0 && videoCode.length<=80*1024,video);
assert.match(videoCode.toString('utf8'),/export function createPlayer\(/);
assert.ok(!document.includes('src="./'+video+'"'));
assert.ok((await readFile(new URL('os/douyin-together.js',root),'utf8')).includes('import("./douyin-player.mjs"+suffix)'));
uiFiles.push([video,videoCode.length,createHash('sha256').update(videoCode).digest('hex')]);
const clientPath='os/models/anthropic.mjs';
assert.ok(script.includes('import("./'+clientPath+'"+hash)'),clientPath);
const sdk=await readFile(new URL(clientPath,root));
assert.ok(sdk.length>0 && sdk.length<=512*1024,clientPath);
assert.ok(sdk.toString('utf8').includes('export { BdA as Anthropic };'),clientPath);
uiFiles.push([clientPath,sdk.length,createHash('sha256').update(sdk).digest('hex')]);
const dialogue='os/link-dialogue.mjs';
assert.ok(script.includes('import("./'+dialogue+'"+suffix)'),dialogue);
assert.ok(!script.includes('function ywGuestScene(') && !document.includes('src="./'+dialogue+'"'));
const helpers=await readFile(new URL(dialogue,root));
assert.ok(helpers.length>0 && helpers.length<=144*1024,dialogue);
assert.ok(helpers.toString('utf8').includes('export { ywGuestScene, ywLinkNickname, ywLinkHistory, ywLinkTurn, ywLinkText };'),dialogue);
uiFiles.push([dialogue,helpers.length,createHash('sha256').update(helpers).digest('hex')]);
// These services share the host's owner, permission checks and storage.
// Validate each complete binding and action list before pinning it.
for(const [path,group,count] of [
  ['yw-phone-routes.mjs','phone',16],
  ['yw-classic-routes.mjs','service',64],
  ['yw-role-routes.mjs','role',34],
  ['yw-editor-routes.mjs','editor',21],
  ['yw-memory-routes.mjs','archive',24],
  ['yw-life-routes.mjs','daily',35],
  ['yw-history-routes.mjs','history',35],
  ['yw-action-routes.mjs','action',2],
  ['yw-sticker-routes.mjs','sticker',20],
  ['yw-social-routes.mjs','social',42],
  ['yw-room-routes.mjs','room',59],
]){
  assert.ok(script.includes('new URL("./'+path+'", import.meta.url)'),path);
  assert.ok(!document.includes('src="./'+path+'"'),path);
  const source=await readFile(new URL(path,root),'utf8');
  if(group==='history')assert.ok(script.includes('i.delete("/api/messages/:id", c=>{'),'offline deletion does not need the history module');
  const bindings=script.match(new RegExp('const '+group+'Bindings=\\{([^}]+)\\};'))?.[1]?.split(', ');
  assert.ok(bindings?.length,path);
  assert.deepEqual(bindings,[...new Set(bindings)].sort(),path);
  assert.ok(source.includes('export function create(A, {'+bindings.join(', ')+'}) {'),path);
  assert.ok(source.includes('export const inputs = '+JSON.stringify(bindings.join(' '))+';'),path);
  const actions=[...script.matchAll(new RegExp(group+'Handler\\("(\\w+)"\\)','g'))].map(m=>m[1]);
  assert.equal(actions.length,count,path);
  assert.equal(new Set(actions).size,count,path);
  assert.ok(script.includes('ywBindServices(module,A,'+group+'Bindings,"'+actions.join(' ')+'")'),path);
  for(const action of actions)assert.ok(source.includes('    '+action+': '),action);
  const bytes=Buffer.byteLength(source);
  assert.ok(bytes>0 && bytes<=96*1024,path);
  uiFiles.push([path,bytes,createHash('sha256').update(source).digest('hex')]);
}
// The desktop can start without the legacy React DOM client. Keep it
// available for offline calls, account recovery and direct classic routes.
const rendererPath='os/classic/renderer.mjs';
assert.ok(script.includes('new URL("./'+rendererPath+'", import.meta.url)'));
const renderer=await readFile(new URL(rendererPath,root));
assert.ok(renderer.length>0 && renderer.length<=384*1024,rendererPath);
assert.ok(renderer.toString('utf8').includes('export function create({M,fU,UIA,JIA})'));
uiFiles.push([rendererPath,renderer.length,createHash('sha256').update(renderer).digest('hex')]);
// Classic routes and the renderer share a host. An out-of-date shell
// must never be paired with a different set of host bindings.
assert.ok(script.includes('new URL("./'+classicPath+'", import.meta.url)'));
const hostNames=script.match(/const classicBindings=\{([^}]+)\};/)?.[1];
assert.ok(hostNames);
const names=hostNames.split(', ');
assert.deepEqual(names,[...new Set(names)].sort());
assert.ok(classic.includes('export function create({'+hostNames+'}) {'));
assert.ok(classic.includes('export const inputs = '+JSON.stringify(names.join(' '))+';'));
const shellBytes=Buffer.byteLength(classic);
assert.ok(shellBytes>0 && shellBytes<=256*1024,classicPath);
uiFiles.push([classicPath,shellBytes,createHash('sha256').update(classic).digest('hex')]);
const marker=/^const ENTRY_MODULE_FILES = \[[^\n]+\];$/m;
assert.match(layout,marker);
// Optional shell programs. Never copy a user's dictionaries or learning data.
const keyboardPins=/^const IME_FILES = \[[^\n]*\];$/gm;
assert.equal(layout.match(keyboardPins)?.length,1);
const keyboards=[];
for (const name of ['zh','ja','ko','hw','hw-worker']) {
  const path='os/ime/'+name+'.js';
  const content=await readFile(new URL(path,root));
  assert.ok(content.length>0 && content.length<=64*1024,path);
  keyboards.push([path,content.length,createHash('sha256').update(content).digest('hex')]);
}
assert.ok(keyboards.reduce((sum,row)=>sum+row[1],0)<=128*1024,'Input engine budget exceeded');
const opening=[];
for(const theme of ['season','christmas','gothic','valentine','vapor']){
  const path='os/opening/'+theme+'.mjs';
  const content=await readFile(new URL(path,root));
  assert.ok(content.length>0&&content.length<=256*1024,path);
  assert.match(content.toString('utf8'),/export function create\(/);
  opening.push([path,content.length,createHash('sha256').update(content).digest('hex')]);
}
{
  const path='os/abyss-scene.js';
  const js=await readFile(new URL(path,root));
  const bytes=createHash('sha256').update(js).digest();
  assert.ok(js.length>0&&js.length<=768*1024);
  assert.match(js.toString('utf8'),/document\.currentScript\.warmthScene = function createOpeningGeometry\(/);
  assert.ok(layout.includes('const LAKE_PATH = "'+path+'"'));
  opening.push([path,js.length,bytes.toString('hex')]);
  for(const file of ['intro/index.html','os/Abyss.html']){
    const page=await readFile(new URL(file,root),'utf8');
    const tag=/data-lake="sha256-[a-zA-Z0-9+/]{43}="/g;
    assert.equal(page.match(tag)?.length,1,file+' must pin the shared opening geometry');
    assert.ok(!page.includes('function v9('),file+' still embeds the scene');
    await generated(file,page,page.replace(tag,()=> 'data-lake="sha256-'+bytes.toString('base64')+'"'));
  }
}
const scenePins=/^const OPENING_FILES = \[[^\n]*\];$/m;
assert.match(layout,scenePins);
// Incremental recovery is bounded to named, public files of the mandatory
// shell. A new Pages deploy can change all ETags even for identical bytes.
const largeShell=[
  'index.app.js', 'yw-sqlite.wasm', 'os/Home.dc.html',
  'os/Main.dc.html', 'index.app.css', 'index.classic.css', 'warmth-os.js',
  'os/i18n.js', 'vendor/supabase-js.2.119.2.js', 'os/Settings.dc.html',
  'os/bridge.js', 'yw-cloud-save.js', 'os/chat-menu.js',
  'os/adapt/chat.js', 'os/lib/react-dom.production.min.js', 'os/phone-agent.js',
  'os/chat-plus.js', 'os/chat-styles.js', 'os/mcp.js',
  'warmth-os.css', 'os/vecmem.js', 'os/home-boards.js', 'os/home-boards.css', 'os/chat-styles.css', 'os/chat-taisho.js'
];
// Small, mandatory, static code only. Keep this a positive list: adding a
// new prefetch, feature flag or endpoint must not grant upgrade reuse.
// offline-warm.test also checks every pin against both shell lists.
const smallShell=[
  'os/adapt/settings.js', 'os/adapters.js', 'os/agenda-availability.mjs', 'os/agenda-browser.mjs',
  'os/agenda-export.mjs', 'os/agenda-holds.mjs', 'os/agenda-ics.mjs', 'os/agenda-import-panel.mjs',
  'os/agenda-import.mjs', 'os/agenda-sheet.mjs', 'os/agenda-widget.js', 'os/agent-page.js',
  'os/agent-settings.mjs', 'os/agent.css', 'os/ai.css', 'os/app-switcher.css', 'os/app-switcher.js', 'os/badge.js',
  'os/bridge.css', 'os/call-pill.js', 'os/character-theme.css', 'os/character-theme.js',
  'os/chat-agent.mjs', 'os/chat-clip.js', 'os/chat-cover.js', 'os/chat-err.css', 'os/chat-err.js',
  'os/chat-glass.js', 'os/chat-hud-ui.js', 'os/chat-hud.css', 'os/chat-hud.js', 'os/chat-live.css',
  'os/chat-live.js', 'os/chat-locale.css', 'os/chat-look.css', 'os/chat-look.js',
  'os/chat-memfile.css', 'os/chat-memfile.js', 'os/chat-menu.css', 'os/chat-ops.css',
  'os/chat-ops.js', 'os/chat-pics.css', 'os/chat-pics.js', 'os/chat-video-store.mjs', 'os/chat-plus.css', 'os/chat-prose.js',
  'os/chat-reveal.js', 'os/chat-scroll.js', 'os/chat-search-index.mjs', 'os/chat-search-worker.js',
  'os/quick-chat.js', // Keep long reply presentation in step with the stream reader.
  'os/chat-search.js', 'os/chat-styles-art.css', 'os/chat-taisho.css',
  'os/chat-tools-ui.js', 'os/chat-tools.css', 'os/chat-tools.js',
  'os/daybook.css', 'os/daybook.js', 'os/desk.js', 'os/desk/desk.css', 'os/desk/folders.mjs',
  'os/desk/pages.mjs', 'os/desk/panel.mjs', 'os/desk/picker.mjs', 'os/device-page.js', 'os/device.css',
  'os/dream-store.js', 'os/finder/catalog.mjs', 'os/finder/panel.mjs', 'os/finder/pinyin.mjs',
  'os/finder/shortcuts.mjs', 'os/fluid-panel.css', 'os/fluid-panel.js', 'os/fluid.js',
  'os/group-turns.mjs', 'os/home-chat.js', 'os/home-library.js', 'os/home-sticky.js', 'os/icons.js',
  'os/ime/ime.js', 'os/island-skins.js', 'os/island.css', 'os/island.js', 'os/language-prefs.js',
  'os/lib/dc-runtime.js', 'os/lib/react.production.min.js', 'os/link-api.js', 'os/link-guests.js',
  'os/liquid-glass.css', 'os/liquid-glass.js', 'os/locate-panel.js', 'os/mcp-agent.js',
  'os/me-avatar.js', 'os/me/desk.mjs', 'os/me/friends.mjs', 'os/me/hub.js', 'os/me/me.css',
  'os/me/profile.mjs', 'os/me/text.js', 'os/moments-feed.js', 'os/moments-stories.js',
  'os/music-mini.js', 'os/nocturne-widget.js', 'os/notes/book.mjs', 'os/notify-center.js',
  'os/ost.js', 'os/phone-agent-page.js', 'os/phone-theme.css',
  'os/recovery.css', 'os/recovery.js', 'os/remote-link.js', 'os/settings-hub.js',
  'os/shared/markup.mjs', 'os/shared/widget-labels.mjs', 'os/skin/Device.css', 'os/skin/Home.css',
  'os/skin/Main.css', 'os/skin/Settings.css', 'os/skin/aero.css', 'os/skin/kit.css',
  'os/skin/motion.js', 'os/soul-day.css', 'os/soul-day.js', 'os/statusbar.js', 'os/studio-draft.js',
  'os/sticker-names.mjs', 'os/tasks.js', 'os/todo-core.js', 'os/todo-editor.css', 'os/tone-text.js',
  'os/universe.css', 'os/universe.js', 'os/voice-stream.js', 'os/wall-lib.js', 'os/warmth-agent.js',
  'os/weather-bottle/home-widget.js', 'os/world-engine.js', 'vendor/fflate/fflate.umd.js',
  'yw-chapters.js', 'yw-clip.js', 'yw-cloud-board-view.mjs', 'yw-cloud-boards.mjs',
  'yw-cloud-choice.mjs', 'yw-cloud-library.mjs', 'yw-cloud-memory.mjs', 'yw-cloud-merge.mjs',
  'yw-cloud-notes.mjs', 'yw-cloud-text.mjs', 'yw-cohab-api.js', 'yw-cohab-core.js',
  'yw-composer.js', 'yw-cores.js', 'yw-device-android.js', 'yw-device-ios.js',
  'yw-device-iphone.js', 'yw-device-web.js', 'yw-device.js', 'yw-events.js', 'yw-extensions.js',
  'yw-agency.js', 'yw-human-sense.js', 'yw-files.js', 'yw-idn.js', 'yw-len.js', 'yw-living-soul.js', 'yw-locate.js', 'yw-lock.js',
  'yw-memfile.js', 'yw-mind.js', 'yw-music-api.js', 'yw-native-runtime.js', 'yw-nl.js',
  'yw-official.js', 'yw-percept-collect.js', 'yw-percept.js', 'yw-persona.js', 'yw-phone-tools.js',
  'yw-quick-core.js', 'yw-quick.css', 'yw-quick.js', 'yw-ring.js', 'yw-save-worker.js', 'yw-sdk.js',
  'yw-shadow.js', 'yw-stage.js', 'yw-taphone.js', 'yw-todo.js', 'yw-tone.js', 'yw-tutorial.js',
  'yw-widgets.js', 'yw-share.js', 'yw-tutorial.css', 'os/music-shelf.js', 'os/music-ta.js', 'os/ws-tools.js'
];
// Pin the on-demand desktop overview separately, keeping both byte budgets.
assert.ok(largeShell.length<=25 && smallShell.length<=196,'Patch count exceeded');
const small=new Set(smallShell);
const patchPaths=[...largeShell,...smallShell];
const patches=[];
let patchBytes=0, smallBytes=0;
const entryTags=new Map([['index.app.js',2],['yw-device.js',1],['yw-mind.js',1],['yw-share.js',1],
  ['yw-agency.js',1],['yw-human-sense.js',1],['yw-nl.js',1],['os/vecmem.js',1],['os/badge.js',1],['yw-tutorial.css',1],
  ['yowen-id.js',1],['yowen-supabase.js',1],['yw-profile-sync.js',1],['yw-diag.js',1],['yw-notice.js',1],['yw-gift.js',1]]);
assert.ok(src.includes('for (const path of '+JSON.stringify([...entryTags.keys()])+') {'),
  'Every content-versioned entry must have a matching offline alias');
let entryHtml=withSettings;
function versionEntry(path,digest){
  // WebKit can reuse an old in-memory module without consulting the new
  // worker. Change both the modulepreload and the script URL with its bytes.
  if(entryTags.has(path)){
    const target='./'+path+'?v='+digest.slice(0,20);
    const tag=new RegExp('\\./'+path.replaceAll('.','\\.')+'(?:\\?v=[a-f0-9]{1,20})?(?=")','g');
    assert.equal(entryHtml.match(tag)?.length,entryTags.get(path),'Missing or duplicate entry tag '+path);
    entryHtml=entryHtml.replace(tag,target);
    if(path==='index.app.js')assert.ok(entryHtml.includes('entry.href = "'+target+'"') &&
      entryHtml.includes('<script type="module" src="'+target+'">'),'Entry preload URL mismatch');
    entryTags.delete(path);
  }
}
for(const [path,digest] of startupDigests) versionEntry(path,digest);
assert.equal(new Set(patchPaths).size,patchPaths.length);
for(const path of patchPaths){
  assert.match(path,/^(?:[a-z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.(?:m?js|css|html|wasm)$/);
  const content=await readFile(new URL(path,root));
  assert.ok(content.length>0&&content.length<=5*1024*1024,path);
  if(small.has(path)){
    assert.match(path,/\.(?:m?js|css)$/);
    assert.ok(content.length<=128*1024,path+' exceeds small shell limit');
    smallBytes+=content.length;
  }
  patchBytes+=content.length;
  const digest=createHash('sha256').update(content).digest('hex');
  patches.push('  '+JSON.stringify([path,content.length,digest]));
  versionEntry(path,digest);
  if(['yw-mind.js','yw-chapters.js','yw-memfile.js'].includes(path)){
    const pinned='<script defer src="./'+path+(path==='yw-mind.js'?'?v='+digest.slice(0,20):'')+'" integrity="';
    const suffix='" data-recall="'+path+'"></script>';
    const start=entryHtml.indexOf(pinned);
    assert.ok(start>=0 && start===entryHtml.lastIndexOf(pinned),'Missing or duplicate memory entry '+path);
    const i=start+pinned.length,end=entryHtml.indexOf(suffix,i);
    assert.match(entryHtml.slice(i,end),/^sha256-[a-zA-Z0-9+/]{43}=$/,'Check memory integrity pin '+path);
    entryHtml=entryHtml.slice(0,i)+'sha256-'+Buffer.from(digest,'hex').toString('base64')+entryHtml.slice(end);
  }
}
assert.ok(patchBytes-smallBytes<=9*1024*1024,'Large shell patch budget exceeded');
assert.ok(smallBytes<=4864*1024,'Small shell patch budget exceeded');
const patchStart='const PATCH_FILES = [\n',patchEnd=']; // release patches';
assert.equal(layout.split(patchStart).length,2);
assert.equal(layout.split(patchEnd).length,2);
assert.ok(layout.indexOf(patchStart)<layout.indexOf(patchEnd));
const patched=layout.slice(0,layout.indexOf(patchStart)+patchStart.length)+patches.join(',\n')+'\n'+layout.slice(layout.indexOf(patchEnd));
console.log(patches.length+' incremental shell files, '+patchBytes+' bytes');
// Recovery is only possible for the current build, never the last theme
// in another shell. Pins are copied from the worker's verified manifests.
const criticalCSS=['index.app.css','index.classic.css','warmth-os.css','yowen-id.css'];
const styleRows=new Map([...rows,...patches].map(line=>{
  const [path,len,digest]=JSON.parse(line);
  return [path,[len,digest]];
}));
const pins=Object.fromEntries(criticalCSS.map(path=>{
  assert.ok(styleRows.has(path),'Critical stylesheet missing from worker '+path);
  return ['./'+path,styleRows.get(path)];
}));
const styleSource=/^      const pinnedSheets=\{[^\n]*\}; \/\/ offline style pins$/gm;
assert.equal(entryHtml.match(styleSource)?.length,1,'Missing or duplicate offline style pins');
entryHtml=entryHtml.replace(styleSource,'      const pinnedSheets='+JSON.stringify(pins)+'; // offline style pins');
// Preserve script execution order on the one repair pass. This is a closed
// list of public desktop files, never login, database, model or wallet code.
const repairable=[
  'os/tasks.js','os/fluid.js','os/motion-engine.js','warmth-os.js',
  'os/link-api.js','os/link-guests.js','os/chat-hud.js','os/chat-tools.js',
  'yw-tutorial.js','os/island.js','yw-quick-core.js','yw-quick.js','os/island-skins.js',
  'os/music-mini.js','os/tone-text.js','os/notify-center.js','os/call-pill.js',
  'os/remote-link.js','os/phone-agent.js'
];
const desktopPins={};
let priorPosition=-1;
for (const file of repairable) {
  const pos=entryHtml.indexOf('<script src="./'+file);
  assert.ok(pos>priorPosition,'Check desktop retry order for '+file);
  priorPosition=pos;
  desktopPins['./'+file]=styleRows.get(file)?.[1] ||
    createHash('sha256').update(await readFile(new URL(file,root))).digest('hex');
}
const pinLine=/^      const desktopPins=\{[^\n]*\}; \/\/ offline desktop scripts$/gm;
assert.equal(entryHtml.match(pinLine)?.length,1,'Missing or duplicate desktop retry pins');
entryHtml=entryHtml.replace(pinLine,'      const desktopPins='+JSON.stringify(desktopPins)+'; // offline desktop scripts');
const offlineBytes=await readFile(new URL('offline.html',root));
// Only a self-contained fallback may change without revalidating any
// desktop scripts. Revisit this rule if dependencies are added.
assert.doesNotMatch(offlineBytes.toString('utf8'),/\b(?:src|href)\s*=\s*(?!["'](?:data:|#))|@import\b|\burl\(\s*["']?(?:https?:|\/|\.)/i);
const offlineRow=['offline.html',offlineBytes.length,createHash('sha256').update(offlineBytes).digest('hex')];
const offlineDocument=/^const OFFLINE_DOCUMENT = \[[^\n]*\];$/gm;
assert.equal(patched.match(offlineDocument)?.length,1,'Missing offline document integrity row');
const entryRow=['index.html',Buffer.byteLength(entryHtml),createHash('sha256').update(entryHtml).digest('hex')];
const entryDocument=/^const ENTRY_DOCUMENT = \[[^\n]*\];$/m;
assert.ok(entryDocument.test(patched),'Missing launch document integrity row');
assert.equal(patched.match(hallPins)?.length,1);
assert.equal(patched.match(lessonPins)?.length,1);
assert.equal(patched.match(walletPins)?.length,1);
assert.equal(patched.match(forumPins)?.length,1);
for (const path of readers) assert.ok(patched.includes(JSON.stringify(path)),'ANGEL.NET bundle missing '+path);
assert.equal(lessonFiles.length,3);
// The controls are needed on every chat page. The scene, stylesheet and
// optional packs remain independent of the first-visit warm-up budget.
const stageFiles=[];
for(const path of ['os/vn-entry.js','os/vn-art.js','os/vn.js','os/vn.css','os/vn-pack.js','os/vn-skin.js']){
  const bytes=await readFile(new URL(path,root));
  assert.ok(bytes.length>0 && bytes.length<256*1024,path);
  stageFiles.push([path,bytes.length,createHash('sha256').update(bytes).digest('hex')]);
}
const stagePins=/^const VN_FILES = \[[^\n]*\];$/gm;
assert.equal(patched.match(stagePins)?.length,1);
const next=patched.replace(offlineDocument,'const OFFLINE_DOCUMENT = '+JSON.stringify(offlineRow)+';')
  .replace(keyboardPins,'const IME_FILES = '+JSON.stringify(keyboards)+';')
  .replace(walletPins,'const WALLET_FILES = '+JSON.stringify(walletFiles)+';').replace(forumPins,'const ANGEL_THREAD_FILES = '+JSON.stringify(forumFiles)+';').replace(lessonPins,'const FIRST_CHAT_FILES = '+JSON.stringify(lessonFiles)+';').replace(stagePins,'const VN_FILES = '+JSON.stringify(stageFiles)+';').replace(hallPins,'const MEMORY_VIEW_FILES = '+JSON.stringify(hallFiles)+';').replace(entryDocument,'const ENTRY_DOCUMENT = '+JSON.stringify(entryRow)+';').replace(scenePins,'const OPENING_FILES = '+JSON.stringify(opening)+';').replace(marker,'const ENTRY_MODULE_FILES = '+JSON.stringify(uiFiles)+';');
console.log(uiFiles.length+' verified entry modules, '+uiFiles.reduce((n,row)=>n+row[1],0)+' bytes');
console.log(looks.length+' chat layout files, '+lookSize+' bytes');
console.log(runtime.length+' SDK files, '+bytes+' bytes');
assert.equal(entryTags.size,0,'Entry tags missing from shell manifest');
if(entryHtml!==document){
  assert.equal(args[0],'--write','Run node tools/check/offline-carry.mjs --write to refresh the entry URLs');
  await writeFile(new URL('index.html',root),entryHtml);
}
if(next!==src&&args[0]==='--write')await writeFile(worker,next);
else assert.ok(next===src,'Optional offline assets changed. Run node tools/check/offline-carry.mjs --write and review sw.js.');
console.log(paths.length+' optional assets, '+(total+wallSize+portraitSize)+' bytes');
console.log((callCopies.length-2)+' optional call modules, '+callBytes+' bytes plus '+loaderBytes+' bytes of optional ORT loaders, '+encoderBytes+' bytes of device encoder and the on-demand English and Jyutping tables');
console.log(rows.length+' startup files, '+size+' bytes, '+version);
