// 性能設定、跨頁套用與無障礙。
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.wasm':'application/wasm','.json':'application/json'};
const srv = createServer(async (req, res) => {
  const url=new URL(req.url,'http://localhost');
  const path = resolve(root, url.pathname==='/'?'index.html':'.'+url.pathname);
  if (!path.startsWith(resolve(root)+'/')) return res.writeHead(403).end();
  try {
    const data = await readFile(path);
    res.writeHead(200, {'content-type':types[extname(path)] || 'application/octet-stream'}).end(data);
  } catch { res.writeHead(404).end(); }
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--autoplay-policy=no-user-gesture-required']});
await new Promise(ok => srv.listen(0,'127.0.0.1',ok));
try {
  const base = 'http://127.0.0.1:' + srv.address().port;
  const page = await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844},locale:'zh-TW'});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', r => r.request().url().startsWith(base + '/') ? r.continue() : r.abort());
  await page.addInitScript(() => {
    if (window !== top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    localStorage.setItem('warmth.intro.v2','1');
    localStorage.setItem('warmth.intro.seen','1');
    // Returning account. The first-run invitation legitimately captures input.
    localStorage.setItem('warmth.beta.welcome.v1','1');
    localStorage.setItem('warmth.guide.offer.v1','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_test',login:'tester',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');

    Object.defineProperty(navigator,'deviceMemory',{value:8});
    Object.defineProperty(navigator,'connection',{value:null});
  });
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.WarmthOS && document.querySelector('.wos-win.ready'));
  page.setDefaultTimeout(18000);
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html#look'));
  const frame=page.frameLocator('iframe[src*="Settings.dc"]');
  const button=frame.locator('[data-wos=fluid]');
  await button.click();
  const panel=frame.locator('.wf-panel');
  await panel.waitFor();
  const preload=panel.locator('.wf-options label:has([name=preload])');
  assert.match(await preload.innerText(),/背景預載[\s\S]*桌面[\s\S]*朋友圈[\s\S]*長對話/);
  assert.equal(await preload.locator('.wf-paused').count(),1);
  assert.ok(await preload.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  const config=()=>page.evaluate(()=>WarmthFluid.config);
  const policy=()=>page.evaluate(()=>WarmthFluid.policy);
  for(const mode of ['eco','balanced','ultra','fast']) {
    await panel.locator('[data-mode='+mode+']').click();
    assert.equal((await config()).mode,mode);
    assert.equal((await policy()).motion,mode!=='eco');
    const effective=await policy();
    assert.equal((await config()).glass,['balanced','ultra'].includes(mode));
    assert.equal(effective.glass,mode==='ultra'||(mode==='balanced'&&!effective.limited));
    assert.equal(effective.preload,mode!=='eco'&&!(mode==='balanced'&&effective.limited));
  }
  // Modes and the two persistent resource limits are independent.
  for (const name of ['lowMemory','saveData']) {
    assert.equal((await config())[name],false);
    await panel.locator('[name='+name+']').check();
    assert.equal((await policy())[name==='saveData'?'dataSaver':name],true);
    assert.equal((await policy()).preload,false);
    assert.equal((await config()).preload,true);
    assert.ok(await panel.locator('.wf-paused').isVisible());
  }
  await panel.locator('[data-mode=ultra]').click();
  assert.equal((await policy()).glass,false);
  assert.equal((await policy()).hz,60);
  for (const name of ['lowMemory','saveData'])assert.equal((await config())[name],true);
  await panel.locator('[name=lowMemory]').uncheck();
  assert.equal((await policy()).glass,true);
  assert.equal((await policy()).preload,false);
  await panel.locator('[name=saveData]').uncheck();
  assert.equal((await policy()).preload,true);
  assert.ok(await panel.locator('.wf-paused').isHidden());
  await panel.locator('[data-mode=fast]').click();
  await panel.locator('select').selectOption('90');
  assert.equal((await policy()).hz,90);
  await panel.locator('[name=preload]').uncheck();
  assert.equal((await policy()).preload,false);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(()=>!WarmthFluid.policy.motion);
  assert.equal((await config()).motion,true);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.waitForFunction(()=>WarmthFluid.policy.motion);
  // Boundary and retention checks only. Real click and Enter samples are
  // exercised in chat-display.mjs, outside this synthetic panel fixture.
  await page.evaluate(()=>{
    WarmthFluid.note('send-visible',900);
    for(let n=0;n<239;n++)WarmthFluid.note('send-visible',100);
    WarmthFluid.note('send-visible',100.1);
    WarmthFluid.note('send-visible',NaN);
    WarmthFluid.note('send-visible',-1);
    for(const label of ['reply-prepare','reply-visible','reply-recall-wait','reply-recall-read','reply-recall-rank','send-entry']){
      WarmthFluid.note(label,9999);
      for(let n=1;n<=240;n++)WarmthFluid.note(label,n);
      for(const bad of [-1,NaN,Infinity,'private-note'])WarmthFluid.note(label,bad);
    }
    WarmthFluid.note('private-metric-not-for-diagnostics',2);
    WarmthFluid.searchFailure(false);
    WarmthFluid.searchFailure(true);
    WarmthFluid.searchFailure('private-metric-not-for-diagnostics');
    WarmthFluid.countSearchPage(false);
    WarmthFluid.countSearchPage(true);
    WarmthFluid.countSearchRecovery(false);
    WarmthFluid.countSearchRecovery(true);
    WarmthFluid.countSearchRecovery('private-metric-not-for-diagnostics');
    WarmthFluid.countSearchPage('private-metric-not-for-diagnostics');
    for(const k of ['roles','memories','social','save','ttft','db','chat-render','stream','input','search-load','search-index','search-scan','queue','job'])
      WarmthFluid.note(k,120.5);
  });
  // One deliberately expensive, real browser interaction inside the settings
  // iframe. The Event Timing API must see it without retaining the target.
  await panel.locator('summary').evaluate(el=>{
    el.dataset.private='not-for-diagnostics';
    el.addEventListener('click',()=>{
      const end=performance.now()+85;
      while(performance.now()<end) {} // test workload only
    },{once:true});
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
      writeText:async text=>{
        if(window.denyReport) throw Error('denied');
        window.reportText=text;
      }
    }});
  });
  const beforeSample=await page.evaluate(()=>performance.now());
  await panel.locator('summary').click();
  await panel.locator('tbody tr').first().waitFor();
  assert.ok(await page.evaluate(()=>WarmthFluid.snapshot().frame.n>0));
  await panel.locator('.wf-report').click();
  const savedReport=await panel.evaluate(()=>window.reportText);
  const diagnostics=JSON.parse(savedReport);
  assert.deepEqual(diagnostics.searchPages,{checked:2,skipped:1});
  assert.deepEqual(diagnostics.searchRecovery,{scans:2,adopted:1});
  assert.equal(diagnostics['search-load'].n,1);
  assert.deepEqual(diagnostics.searchWorker,{failures:2,timeouts:1});
  assert.ok((await panel.locator('.wf-data').innerText()).includes('搜尋索引暫停次數（含逾時） 2 (1)'));
  assert.match(await panel.locator('.wf-data').innerText(),/憑索引略過的聊天區段 1 \/ 2/);
  const stages=['scripts','lock','read','dependencies','initialize','desktop'];
  assert.deepEqual(Object.keys(diagnostics.startup),stages);
  const durations=stages.map(stage=>diagnostics.startup[stage]);
  assert.ok(durations.every(ms=>Number.isFinite(ms)&&ms>=0));
  assert.ok(Math.abs(durations.reduce((a,b)=>a+b,0)-diagnostics.home.p50)<.36);
  const phaseRows=panel.locator('.wf-start > div');
  assert.equal(await phaseRows.count(),stages.length);
  assert.deepEqual(await phaseRows.locator('strong').allTextContents(),durations.map(ms=>ms+' ms'));
  assert.doesNotMatch(await panel.locator('.wf-start').innerText(),/^(?:fluid\.|start\.)|undefined|NaN/m);
  assert.deepEqual(diagnostics['send-visible'],{n:240,p50:100,p95:100,p99:100,max:100.1,over100:1});
  assert.match(await panel.locator('.wf-data').innerText(),/>100 ms · 1 \/ 240/);
  for(const key of ['reply-prepare','reply-visible','reply-recall-wait','reply-recall-read','reply-recall-rank','send-entry']) {
    assert.deepEqual(diagnostics[key],{n:240,p50:120,p95:228,p99:238,max:240});
  }
  const summary=await panel.locator('.wf-data').innerText();
  assert.match(summary,/等待索引時先分段搜尋，之後改用索引的次數 1 \/ 2/);
  assert.match(summary,/索引程式載入[\s\S]*搜尋建索引[\s\S]*長對話分段掃描/);
  assert.match(summary,/私聊請求準備|私聊请求准备|Direct chat preparation|返信リクエストの準備|개인 대화 요청 준비/);
  assert.match(summary,/私聊首則回覆可見|私聊首条回复可见|Time to first visible reply|最初の返信が見えるまで|첫 답장 표시까지/);
  assert.match(summary,/進入私聊後首次送出|进入私聊后首次发送|First send after opening a chat|チャットを開いて最初の送信|대화를 연 뒤 첫 전송/);
  assert.match(summary,/等待語意檢索|等待语义检索|意味検索の待ち時間|의미 검색 대기|Waiting for semantic recall/);
  assert.match(summary,/讀取候選記憶|读取候选记忆|記憶候補の読み込み|기억 후보 읽기|Reading memory candidates/);
  assert.match(summary,/記憶篩選與排序|记忆筛选与排序|記憶の選択と並べ替え|기억 필터링 및 정렬|Selecting and ranking memories/);
  assert.doesNotMatch(summary,/fluid\.(reply|send)/);
  assert.doesNotMatch(savedReport,/not-for-diagnostics|u_test|warmth\.test|\/index\.html|yowen_session|private-note|replyStartedAt/);
  if(await page.evaluate(()=>PerformanceObserver.supportedEntryTypes.includes('event'))){
    assert.ok(diagnostics.interaction?.max>=80,JSON.stringify(diagnostics.interaction));
    assert.ok(diagnostics.recent.some(r=>r.kind==='interaction' && r.ms>=80 && r.at>=Math.floor(beforeSample) && /^Settings · (pointerdown|pointerup|click)$/.test(r.label)),JSON.stringify(diagnostics.recent));
    assert.ok(await panel.locator('.wf-sources>div').count()>0);
  }
  await panel.evaluate(()=>window.denyReport=true);
  await panel.locator('.wf-report').click();
  const manual=panel.locator('.wf-manual');
  assert.equal(await manual.inputValue(),savedReport);
  assert.ok(await manual.evaluate(el=>!el.hidden && el.selectionEnd-el.selectionStart===el.value.length));
  console.log('✓ iframe 互動延遲、界面不留目標資料、複製診斷與剪貼簿拒絕備援');
  for (const [width,height] of [[390,844],[768,1024],[1440,900],[320,640]]) {
    await page.setViewportSize({width,height});
    await panel.evaluate(d=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
    assert.ok(await panel.evaluate(d=>d.scrollWidth<=d.clientWidth+1 && d.getBoundingClientRect().width<=innerWidth+1));
    const header=await panel.evaluate(d=>{
      const row=d.querySelector('tbody tr:last-child');
      row.scrollIntoView({block:'center'});
      const title=d.querySelector('header').getBoundingClientRect();
      const label=d.querySelector('thead th').getBoundingClientRect();
      const data=row.getBoundingClientRect();
      return label.top>=title.bottom-1 && label.bottom<=data.top && data.bottom<d.getBoundingClientRect().bottom;
    });
    assert.ok(header,'捲到底部的列時單位與百分位數仍可辨認 '+width);
    const visible=await panel.evaluate(d=>{
      d.scrollTop=d.scrollHeight;
      const head=d.querySelector('.wf-x').getBoundingClientRect(), outer=d.getBoundingClientRect();
      return head.top>=outer.top && head.bottom<=outer.bottom &&
        d.querySelector('.wf-x').contains(document.elementFromPoint(head.x+head.width/2,head.y+head.height/2));
    });
    assert.ok(visible,'診斷展開時關閉按鈕仍可按 '+width);
    if(process.env.FLUID_CAPTURE)await page.screenshot({path:process.env.FLUID_CAPTURE+'-'+width+'.png'});
  }
  await page.keyboard.press('Escape');
  await panel.waitFor({state:'detached'});
  await button.click();
  await panel.waitFor();
  assert.equal(await panel.locator('select').inputValue(),'90');
  await panel.locator('[name=saveData]').check();
  await panel.locator('[name=lowMemory]').check();
  await panel.locator('.wf-x').click();
  // 重新走既有的進站路徑。直接重整會導向真實登入服務。
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.WarmthFluid);
  assert.equal((await config()).mode,'fast');
  assert.equal((await config()).preload,false);
  assert.equal((await policy()).dataSaver,true);
  assert.equal((await policy()).lowMemory,true);
  assert.equal((await policy()).hz,60);
  assert.equal((await config()).hz,90);
  assert.deepEqual(errors,[]);
  console.log('✓ 性能四模式、動態偏好、實際取樣、四種視窗、重新載入保留');
} finally { await browser.close(); srv.close(); }
