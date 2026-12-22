// 玩家論壇快捷選單
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const types = {".webp":"image/webp",'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.wasm':'application/wasm','.json':'application/json'};
const srv = createServer(async (req, res) => {
  const path = resolve(root, '.' + new URL(req.url,'http://localhost').pathname);
  if (!path.startsWith(root)) return res.writeHead(403).end();
  try {
    const data = await readFile(path);
    res.writeHead(200, {'content-type':types[extname(path)] || 'application/octet-stream'}).end(data);
  } catch { res.writeHead(404).end(); }
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--autoplay-policy=no-user-gesture-required']});
await new Promise(ok => srv.listen(0,'127.0.0.1',ok));
try {
  const base = 'http://127.0.0.1:' + srv.address().port;
  const page = await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
  const errors=[]
  page.on('pageerror', e=>{errors.push(e.message);console.log(e.message)})
  page.setDefaultTimeout(6000)
  await page.addInitScript(()=>{
    localStorage.setItem('warmth.lowpower','1')
    navigator.share=async data=>window.shared=data
  })
  await page.route('**/forum-api.js*',route=>route.fulfill({contentType:'text/javascript',body:`
    window.WarmthForum={
      nick:()=>'測試',signedIn:async()=>!localStorage.guest,inbox:async()=>({list:[],stats:{}}),
      list:async()=>({list:[{id:17,title:'春天',excerpt:'花開了',author_tag:'tester',anon:true,status:'visible'},
        {id:18,mine:true,status:'pending',title:'草稿'}]}),
      report:async data=>window.reported=data
    }`}))
  await page.goto(base+'/os/Forum.dc.html')
  const post=page.locator('article[data-forum-post="17"]')
  const mine=page.locator('article[data-forum-post="18"]')
  const menu=page.locator('.warmth-context')
  await post.press('Shift+F10')
  await menu.getByText('加入珍藏').click()
  const ref=await page.evaluate(()=>WarmthFavorites.list()[0])
  assert.equal(ref.resourceId,'17')
  assert.doesNotMatch(JSON.stringify(ref),/春天|花開了/)
  await post.dispatchEvent('contextmenu')
  await menu.getByText('收藏').click()
  await page.reload()
  await page.getByText('只看已載入的收藏').click()
  assert.equal(await mine.count(),0)
  await post.dispatchEvent('contextmenu')
  await menu.getByText('分享摘要').click()
  assert.deepEqual(await page.evaluate(()=>window.shared),{text:'春天\n花開了'})
  await page.getByText('顯示全部貼文').click()
  await mine.dispatchEvent('contextmenu')
  assert.equal(await menu.locator('[aria-disabled=true]').count(),3)
  await page.keyboard.press('Escape')
  await post.dispatchEvent('contextmenu')
  await menu.getByText('回報').click()
  await page.getByText('廣告、洗版',{exact:true}).click()
  assert.equal(await page.evaluate(()=>window.reported.post),17)
  await page.evaluate(()=>localStorage.guest='1')
  await page.reload()
  await post.dispatchEvent('contextmenu')
  await menu.getByText(/回報.*請先登入/).waitFor()
  await menu.getByText('取消收藏').click()
  await post.dispatchEvent('contextmenu')
  await menu.getByText('隱藏').click()
  await post.waitFor({state:'detached'})
  assert.deepEqual(errors,[])
  console.log('✓ saved filter, public excerpt, permissions, mock report, hide')
}finally{await browser.close();srv.close()}
