/* 靈動島造型（真的外殼、瀏覽器裡跑）：node tools/check/island-skins.e2e.mjs
   跟著主題（進聊天換、離開換回、換聊天排版、換開場主題、日夜）、固定一款、經典黑、設定面板、只下載用到的那一款、
   斷網載不到不壞、鎖屏照舊、真動態島的挖孔不擋內容、對比與點擊範圍。ISL_SHOTS=資料夾 會存截圖。 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { HOLE, clear, contrast, covered, hole, openShell, poor, settle, states, wear } from './island-kit.mjs';

const OUT = process.env.ISL_SHOTS || '';
if (OUT) mkdirSync(OUT, { recursive: true });
const done = (text) => console.log('✓ ' + text);
const DONE = process.env.ISL_ONLY ? process.env.ISL_ONLY.split(',') : ['warmth', 'riso', 'soda', 'abyss'];   // 對比與點擊範圍要逐款量；其他款用 ISL_ONLY=id,id 指定
let down = false; const hits = [];
const serve = async (q, r, path) => {
  const m = /^os\/island-skins\/(\w+)\.css$/.exec(path);
  if (!m) return false;
  hits.push(m[1]);
  if (!down) return false;
  r.writeHead(503).end(); return true;
};
const skin = (page) => page.evaluate(() => document.getElementById('wos-island').dataset.skin || 'classic');
const wearing = (page, id) => page.waitForFunction((id) => (document.getElementById('wos-island').dataset.skin || 'classic') === id && !document.querySelector('.isk-old'), id, { timeout: 15000 });
const still = (page) => page.waitForFunction(() => !document.querySelector('.wos-moving,.wos-slash'), null, { timeout: 20000 });
const go = async (page, file) => { await still(page); await page.evaluate((f) => WarmthOS.nav(f, {}), file); await page.waitForFunction((f) => WarmthOS.current === f, file.replace(/(\.dc)?\.html$/, '')); await still(page); };
const home = async (page) => { await page.evaluate(() => WarmthOS.home()); await page.waitForFunction(() => WarmthOS.current === 'Home'); await still(page); };
const tone = (page, n) => page.evaluate((n) => document.documentElement.classList.toggle('wk-night', n), n);
const shot = async (page, name) => { if (OUT) await page.screenshot({ path: `${OUT}/${name}.png` }); };

/* ---------- 一般螢幕 ---------- */
{
  const env = await openShell({ serve, store: { 'warmth.dream.ui': 'off', 'warmth.chat.look.style': 'riso' } }), { page, errors } = env;
  try {
    await page.waitForTimeout(2500);
    assert.deepEqual(hits, [], '經典黑不下載任何造型');
    await states.timer(page); await settle(page);
    assert.equal(await skin(page), 'classic');
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#wos-island .isl')).backgroundColor), 'rgb(0, 0, 0)');
    assert.equal(await page.locator('#wos-island .isl-deco.bk').isVisible(), false, '經典黑沒有裝飾層');

    await go(page, 'Main.dc.html'); await wearing(page, 'riso');
    assert.deepEqual([...new Set(hits)], ['riso'], '只下載用到的那一款');
    // 在聊天頁換排版：外殼馬上跟著換（聊天頁在 iframe 裡，走 storage 事件）
    await page.evaluate(() => { const w = [...document.querySelectorAll('.wos-win.top iframe')].at(-1).contentWindow; w.YWPreferences.chat.setLayout('soda'); });
    await wearing(page, 'soda');
    const size = await page.evaluate(() => { const r = document.querySelector('#wos-island .isl').getBoundingClientRect(); return [r.width, r.height]; });
    assert.deepEqual(size, [200, 36], '造型不改精簡的大小');
    await go(page, 'Notes.dc.html'); await wearing(page, 'classic');
    await home(page); assert.equal(await skin(page), 'classic');
    done('進聊天換成聊天排版的造型，換排版跟著換，離開換回經典黑，只下載用到的款');

    // 開場主題
    await page.evaluate(() => { localStorage.setItem('warmth.dream.ui', 'on'); dispatchEvent(new StorageEvent('storage', { key: 'warmth.dream.ui' })); });
    const dream = await page.evaluate(async () => { document.documentElement.classList.add('wos-dskin'); return WarmthOS.dreamTheme || 'abyss'; });
    await wearing(page, dream);
    await go(page, 'Main.dc.html'); await wearing(page, 'soda');
    await home(page); await wearing(page, dream);
    await page.evaluate(() => { localStorage.setItem('warmth.dream.ui', 'off'); document.documentElement.classList.remove('wos-dskin'); });
    await wearing(page, 'classic');
    done('手機跟著開場主題時用「' + dream + '」，關掉就回經典黑');

    // 固定一款、經典黑、壞值
    await page.evaluate(() => WarmthIslandSkins.set('riso')); await wearing(page, 'riso');
    await go(page, 'Main.dc.html'); await wearing(page, 'riso');
    await page.evaluate(() => WarmthIslandSkins.set('classic')); await wearing(page, 'classic');
    await page.evaluate(() => { localStorage.setItem('warmth.island.skin', 'no-such'); WarmthIslandSkins.sync(); }); await wearing(page, 'soda');
    await page.evaluate(() => WarmthIslandSkins.set('auto')); await home(page); await wearing(page, 'classic');
    assert.equal(await page.evaluate(() => localStorage.getItem('warmth.island.skin')), null);
    done('固定一款到哪都一樣；經典黑連聊天也不換；壞值當預設');
    await clear(page);

    // 每一款：日夜、每種狀態的對比、點擊範圍、提示燈
    for (const id of DONE) for (const night of [false, true]) {
      await wear(page, id, night);
      for (const [name, seq] of [['計時＋音樂＋麥克風', ['timer', 'music', 'mic']], ['麥克風', ['mic']], ['相機', ['cam']], ['來電', ['call']], ['訊息', ['alert']], ['展開音樂', ['music', 'exp']], ['展開計時', ['timer', 'exp']]]) {
        for (const s of seq) await states[s](page);
        await page.waitForTimeout(420); await settle(page);
        const tag = `${id}${night ? ' 夜' : ' 日'} ${name}`;
        assert.deepEqual(poor(await contrast(page)), [], tag + ' 對比');
        const small = await page.evaluate(() => [...document.querySelectorAll('#wos-island .isl-v:not(.out) button')].filter((b) => {
          const r = b.getBoundingClientRect(), a = getComputedStyle(b, '::after'), extra = b.matches('.isl-pill') && a.content !== 'none' ? 8 : 0;
          if (r.width < 39.5 || r.height + extra < 40) return true;
          const h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !b.contains(h);
        }).map((b) => b.dataset.a));
        assert.deepEqual(small, [], tag + ' 按鈕點擊範圍');
        const lamp = await page.evaluate(() => [...document.querySelectorAll('#wos-island .isl-pdot,#wos-island .isl-v:not(.out) .isl-use')].map((e) => { const s = getComputedStyle(e); return e.matches('.isl-pdot') ? s.backgroundColor : s.color; }));
        for (const c of lamp) assert.ok(['rgb(255, 159, 10)', 'rgb(48, 209, 88)'].includes(c), tag + ' 提示燈 ' + c);
        await clear(page);
      }
    }
    done(DONE.length + ' 款日夜的每種狀態：對比、點擊範圍、麥克風與相機提示燈');
    await tone(page, false);

    // 選單在：設定 → 動效、靈動島與開場
    await page.evaluate(() => { WarmthIslandSkins.set('auto'); WarmthIsland.settings(); });
    const box = page.locator('#wos-fxp .iskp'); await box.waitFor();
    assert.equal(await box.locator('.iskp-c').count(), 0, '沒選固定一款之前不攤開，也不下載');
    await box.scrollIntoViewIfNeeded(); await shot(page, 'panel-auto');
    const before = hits.length;
    await box.locator('.iskp-seg label').nth(2).click();
    const all = await page.evaluate(() => WarmthIslandSkins.list().length);
    assert.ok(all >= 49, '造型少了：' + all);
    assert.equal(await box.locator('.iskp-c').count(), all, '每一款都在選單裡');
    await page.waitForFunction(() => document.querySelectorAll('#wos-fxp .isl-sample[data-skin]').length >= 4);
    const loaded = new Set(hits.slice(before)).size;
    assert.ok(loaded < 30, '捲到才載，一次載了 ' + loaded);
    await page.waitForTimeout(3200); await shot(page, 'panel-fixed');
    await box.locator('.iskp-c', { hasText: '藍印' }).click(); await wearing(page, 'riso');
    assert.equal(await page.evaluate(() => localStorage.getItem('warmth.island.skin')), 'riso');
    await page.locator('#wos-island .isl-v:not(.out)', { hasText: '靈動島：藍印' }).waitFor();
    assert.ok(await page.evaluate(() => { const r = document.querySelector('#wos-island .isl').getBoundingClientRect(); return document.querySelector('#wos-island').contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }), '示範浮在面板上面');
    await page.waitForTimeout(500); await shot(page, 'panel-demo');
    await box.locator('.iskp-seg label').nth(1).click(); await wearing(page, 'classic');
    assert.equal(await box.locator('.iskp-c').count(), 0);
    await box.locator('.iskp-seg label').nth(0).click();
    await page.locator('#wos-fxp [data-x="close"]').first().click();
    await page.waitForFunction(() => document.getElementById('wos-island').hidden, null, { timeout: 9000 });
    done('設定面板：三種方式、小樣捲到才載、點了套用並示範');

    // 斷網載不到：維持現在的樣子，連上再換
    down = true;
    await page.evaluate(() => WarmthIslandSkins.set('riso')); await states.timer(page); await wearing(page, 'riso');
    await page.evaluate(() => WarmthIslandSkins.set('mint')); await page.waitForTimeout(900);
    const fresh = await page.evaluate(() => WarmthIslandSkins.ready('mint'));
    if (!fresh) { assert.equal(await skin(page), 'riso', '載不到就留在上一款'); assert.ok(await page.locator('#wos-island .isl-time').isVisible()); }
    down = false;
    await page.evaluate(() => dispatchEvent(new Event('online'))); await wearing(page, 'mint');
    assert.equal(fresh, false, '這一段要真的走到載不到');
    done('載不到時維持上一款，連上網路自動換');
    await clear(page);
    assert.deepEqual(errors, []);
  } catch (e) { console.log(errors); await page.screenshot({ path: (OUT || '/tmp') + '/island-skins-fail.png' }).catch(() => {}); throw e; } finally { await env.browser.close(); env.srv.close(); }
}

/* ---------- 真動態島（主畫面 App 模式、頂端安全區 59） ---------- */
{
  const env = await openShell({ real: true, store: { 'warmth.dream.ui': 'off' } }), { page, errors } = env;
  try {
    for (const id of ['classic', ...DONE]) {
      await wear(page, id, false);
      for (const seq of [['timer'], ['timer', 'music', 'mic'], ['music'], ['mic'], ['call'], ['alert'], ['music', 'exp'], ['timer', 'exp']]) {
        for (const s of seq) await states[s](page);
        await page.waitForTimeout(420); await settle(page);
        const tag = id + ' ' + seq.join('＋');
        assert.ok(await page.evaluate(() => document.getElementById('wos-island').hasAttribute('data-hw')), '要認出真動態島');
        assert.deepEqual(await covered(page), [], tag + ' 被挖孔擋到');
        if (id !== 'classic') assert.deepEqual(poor(await contrast(page)), [], tag + ' 對比');
        if (OUT) { await hole(page, true); await page.screenshot({ path: `${OUT}/hw-${id}-${seq.join('-')}.png`, clip: { x: 0, y: 0, width: 390, height: 240 } }); await hole(page, false); }
        await clear(page);
      }
    }
    done('假挖孔疊上去：精簡、小圓、來電、訊息、展開都沒有內容被擋');
    // 在提示亮著時切換安全區，檢查內外兩層，避免提示在較小的膠囊裡被裁掉。
    await wear(page, 'classic', false);
    for (const input of ['mic', 'cam']) {
      await states[input](page);
      const label = page.locator('#wos-island .isl-v:not(.out) .isl-usew');
      await label.waitFor();
      for (const top of [59, 0, 59]) {
        await env.cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, bottom: 34 } });
        await page.evaluate(() => dispatchEvent(new Event('resize')));
        await page.waitForFunction(hw => document.getElementById('wos-island').hasAttribute('data-hw') === hw, !!top);
        await settle(page);
        const box = await label.evaluate(el => {
          const r = el.closest('.isl').getBoundingClientRect(), text = document.createRange();
          text.selectNodeContents(el);
          const a = text.getBoundingClientRect(), b = el.parentElement.querySelector('svg').getBoundingClientRect();
          return { width: r.width, body: el.parentElement.offsetWidth, fits: b.left >= r.left && a.right <= r.right, gap: a.left - innerWidth / 2 };
        });
        assert.equal(box.body, box.width, input + ' 安全區變動後內容寬度');
        assert.ok(box.fits, input + ' 圖示與文字留在膠囊內');
        if (top) {
          assert.ok(box.gap >= HOLE.w / 2 + 3, input + ' 字型取整後仍留出間距');
          assert.deepEqual(await covered(page), [], input + ' 切回挖孔螢幕');
        } else assert.equal(box.width, 120, input + ' 一般模式');
      }
      await clear(page);
    }
    done('轉向後相機和麥克風提示都留在挖孔外、膠囊內');
    assert.deepEqual(errors, []);
  } catch (e) { console.log(errors); await page.screenshot({ path: (OUT || '/tmp') + '/island-skins-fail.png' }).catch(() => {}); throw e; } finally { await env.browser.close(); env.srv.close(); }
}

/* ---------- 鎖屏 ---------- */
{
  const env = await openShell({ store: { 'warmth.dream.ui': 'off', 'warmth.island.skin': 'riso' } }), { page, errors } = env;
  try {
    await wear(page, 'riso', false);
    await page.evaluate(() => document.documentElement.classList.add('wos-locked'));
    await page.evaluate(() => WarmthIsland.note('PRIVATE_TEXT')); await page.waitForTimeout(500);
    assert.ok(!(await page.locator('#wos-island').innerText()).includes('PRIVATE'), '鎖著不露出訊息');
    await states.call(page); await settle(page);
    assert.equal(await skin(page), 'riso', '來電照樣穿著造型');
    await page.evaluate(() => document.documentElement.classList.remove('wos-locked'));
    await clear(page);
    // 省電：換造型不疊淡出、等化器不動
    await page.evaluate(() => { localStorage.setItem('warmth.lowpower', '1'); });
    await states.timer(page); await settle(page);
    await page.evaluate(async () => { await WarmthIslandSkins.load('soda'); WarmthIslandSkins.set('soda'); });
    assert.equal(await skin(page), 'soda'); assert.equal(await page.locator('.isk-old').count(), 0);
    done('鎖屏不露內容、來電照常；省電時直接換');
    assert.deepEqual(errors, []);
  } catch (e) { console.log(errors); throw e; } finally { await env.browser.close(); env.srv.close(); }
}
console.log('靈動島造型：全部通過');
