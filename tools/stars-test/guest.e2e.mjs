// Exercise the standalone demo. Network access is limited to the loopback web
// server. Ensure the demo cannot connect, solicit audio or masquerade as a user.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.env.LOCAL_WEB_URL || 'http://127.0.0.1:53555';
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const errors = [],
  external = [],
  assets = [];
const shots = process.env.STAR_SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const shot = async (p, name) => {
  if (!shots) return;
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(180);
  await p.screenshot({ path: shots + '/' + name + '.png' });
};
const btn = (p, name) => p.getByRole('button', { name, exact: true }).first();
const click = (p, name) => btn(p, name).click();
const visible = (p, text) => p.getByText(text, { exact: true }).first().waitFor();
const input = (p, name) => p.getByPlaceholder(name, { exact: true });
let p;
const open = async (w, h, tone = 'mist') => {
  const p = await browser.newPage({
    serviceWorkers: 'block',
    viewport: { width: w, height: h },
    locale: 'zh-TW',
    permissions: ['clipboard-write', 'clipboard-read'],
  });
  p.setDefaultTimeout(5100);
  p.on('pageerror', (e) => errors.push(e.message));
  await p.route('**/*', (r) => {
    const url = new URL(r.request().url());
    if (url.origin !== base || r.request().method() !== 'GET') {
      external.push(url.origin);
      return r.abort();
    }
    if (url.pathname.includes('/stars/index/')) assets.push(url.pathname);
    return r.continue();
  });
  p.on('websocket', () => external.push('socket'));
  await p.addInitScript((t) => {
    localStorage.setItem('warmth.ui.tone', t);
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia() {
          throw new Error('guest must never request audio');
        },
      },
    });
  }, tone);
  await p.goto(base + '/os/Social.html#angel');
  await p.locator('.st-hero').waitFor();
  return p;
};
async function fit(p) {
  const { overflow, missing } = await p.evaluate(() => {
    const nodes = [
      document.documentElement,
      ...document.querySelectorAll(
        '#workspace, main, .st-content,.st-dock,.st-hero,.st-header,dialog[open] .inside',
      ),
    ];
    return {
      overflow: nodes
        .filter((n) => n.clientWidth && n.scrollWidth > n.clientWidth + 2)
        .map((n) => [n.id, n.className, n.scrollWidth, n.clientWidth]),
      missing: [...document.querySelectorAll('#social svg')].filter((n) => n.innerHTML.includes('undefined'))
        .length,
    };
  });
  assert.deepEqual(overflow, []);
  assert.equal(missing, 0);
}
try {
  p = await open(390, 844);
  assert.equal(assets.length, 0);
  await fit(p);
  await shot(p, 'home');
  await click(p, '你的興趣');
  await visible(p, '6/50');
  assert.equal(assets.length, 0);
  await shot(p, 'select');
  await click(p, '編輯 VOCALOID');
  await click(p, '5 星 · 核心興趣');
  await p.getByLabel('在我的星友卡展示', { exact: true }).check();
  await p.getByLabel('目前狀態', { exact: true }).selectOption('4');
  await shot(p, 'interest-options');
  await click(p, '套用變更');
  const search = input(p, '搜尋作品、遊戲與興趣');
  await search.fill('千与千寻');
  await click(p, '神隱少女');
  await visible(p, '7/50');
  await fit(p);
  await shot(p, 'search');
  assert.equal(assets.length, 7);
  await search.fill('Kenshi Yonezu');
  await click(p, '米津玄師');
  await click(p, '展開我的興趣');
  await click(p, '編輯 米津玄師');
  await p.getByLabel('用於同好配對與推薦', { exact: true }).check();
  await click(p, '套用變更');
  await visible(p, '8/50');
  await search.fill('月台鉛筆畫');
  await click(p, '新增');
  await click(p, '新增興趣');
  await visible(p, '9/50');
  await click(p, '展開我的興趣');
  await click(p, '編輯 月台鉛筆畫');
  assert.equal(await p.getByLabel('用於同好配對與推薦').count(), 0);
  await click(p, '套用變更');
  await click(p, '複製已選興趣');
  await p.waitForFunction(async () =>
    (await navigator.clipboard.readText()).includes('米津玄師、月台鉛筆畫'),
  );
  await click(p, '完成');
  await btn(p, '編輯靈魂檔案').waitFor();
  await click(p, '興趣話題');
  await click(p, '米津玄師');
  await btn(p, '同好動態').waitFor();
  await fit(p);
  if (shots) await p.waitForTimeout(2400);
  await shot(p, 'topic');
  await click(p, 'AI 話題助手');
  await click(p, '複製草稿');
  await p.waitForFunction(async () =>
    (await navigator.clipboard.readText()).includes('以「米津玄師」為主題'),
  );
  await click(p, '關閉');
  await click(p, '撰寫話題動態');
  const topic = 'music/Q11604296/米津玄師';
  assert.equal(await p.getByLabel('公開話題', { exact: true }).inputValue(), topic);
  await p.locator('textarea').fill('今天想聽哪一首？');
  await click(p, '儲存至本機');
  await click(p, '米津玄師');
  await click(p, '同好動態');
  await visible(p, '今天想聽哪一首？');
  await fit(p);
  await click(p, '發布');
  assert.equal(await p.getByLabel('公開話題', { exact: true }).inputValue(), '');
  console.log(
    'PASS optional topic hub, manual AI draft copy, explicit topic selection, filtered feed and private default',
  );
  await p.reload();
  await p.locator('.st-hero').waitFor();
  await click(p, '你的興趣');
  await visible(p, '9/50');
  await click(p, '編輯 VOCALOID');
  await visible(p, '核心興趣');
  assert.equal(await p.getByLabel('目前狀態').inputValue(), '4');
  await click(p, '套用變更');
  await click(p, '作品圖鑑');
  await visible(p, '共 95,400 筆');
  assert.equal(assets.length, 7, 'dictionaries should work from the local public cache');
  await p.waitForFunction(
    () => document.querySelector('.st-references [data-tag]').getBoundingClientRect().bottom < innerHeight,
  );
  await shot(p, 'directory');
  await click(p, '回到興趣');
  console.log(
    'PASS no eager indexes, local cross-script title search and cache, levels, phase, custom tag, private options, copy and reload',
  );
  await click(p, '興趣分類 · 動漫');
  const chips = p.locator('.st-tags-pool button[data-tag][aria-pressed="false"]');
  for (let i = 0; i < 41; i++) await chips.first().click();
  await visible(p, '50/50');
  await visible(p, '+45');
  await chips.first().click();
  await visible(p, '最多可選 50 項興趣。先移除一項再新增。');
  await visible(p, '50/50');
  await p.locator('#sidebar').waitFor({ state: 'hidden' });
  await click(p, '返回');
  await visible(p, '捨棄未儲存的變更？');
  await click(p, '捨棄變更');
  await p.locator('.st-hero').waitFor();
  await click(p, '星之來信');
  await click(p, '讓它遠去');
  await shot(p, 'mail');
  await click(p, '接住流星');
  await input(p, '寫下匿名回覆').fill('這個故事讓我想到夏天。');
  await click(p, '回覆');
  await visible(p, '這個故事讓我想到夏天。');
  await click(p, '首頁');
  await click(p, '月球音樂室');
  await visible(p, '已加入');
  await click(p, '聊天室');
  await input(p, '輸入聊天室留言').fill('想聽鋼琴曲');
  await click(p, '發送');
  await visible(p, '想聽鋼琴曲');
  await click(p, '發布');
  await p.getByLabel('內容類型', { exact: true }).selectOption('poll');
  await p.locator('textarea').fill('下午要一起做什麼？');
  await input(p, '選項 1').fill('畫畫');
  await input(p, '選項 2').fill('拼圖');
  await click(p, '儲存至本機');
  await click(p, '投票 拼圖');
  await visible(p, '1 票');
  await click(p, '投票 畫畫');
  await visible(p, '1 人參與 · 重新選擇可改票');
  await shot(p, 'poll');
  await click(p, '我的');
  await click(p, '你的興趣');
  await visible(p, '9/50');
  console.log('PASS 50-tag cap, discard confirmation, letter skip/save/reply, join/chat and changing a vote');
  await p.close();
  for (const [w, h, tone] of [
    [320, 670, 'mist'],
    [390, 844, 'night'],
    [768, 980, 'mist'],
    [1024, 768, 'night'],
    [1380, 990, 'mist'],
  ]) {
    p = await open(w, h, tone);
    await fit(p);
    await shot(p, 'home-' + w);
    for (const label of [
      '宇宙通話',
      '興趣星球',
      '星之來信',
      '遊戲派對',
      '匿名聊天',
      '語音房間',
      '深夜電台',
      'AI 星友',
      '消息',
      '我的',
      '探索',
      '發布',
      '你的興趣',
    ]) {
      await click(p, label);
      await p.waitForTimeout(95);
      await fit(p);
      if (label === '宇宙通話') {
        await visible(p, '登入後使用宇宙通話');
        await click(p, '關閉');
      } else if (label === '語音房間') assert.equal(await btn(p, '開房').count(), 0);
      assert.equal(await p.getByText('暫時無法開啟').count(), 0);
      if (label === '你的興趣' && w <= 700) {
        await p.locator('#sidebar').waitFor({ state: 'hidden' });
        await click(p, '返回');
      } else await click(p, '首頁');
      await p.locator('.st-hero').waitFor();
    }
    await p.close();
  }
  assert.deepEqual(external, []);
  assert.deepEqual(errors, []);
  console.log(
    'PASS all eight entries, five tabs and interests at 320 / 390 / 768 / 1024 / 1380, light and dark, no external requests, session creation or absent icons',
  );
} catch (e) {
  console.error(
    e.message.slice(0, 394),
    e.stack
      ?.split('\n')
      .filter((l) => l.includes('guest.e2e'))
      .slice(-2),
  );
  if (p && !p.isClosed()) {
    console.error(
      (
        await p
          .locator('main')
          .innerText()
          .catch(() => '')
      ).slice(0, 221),
    );
    console.error(
      (
        await p
          .locator('dialog')
          .innerText()
          .catch(() => '')
      ).slice(0, 123),
      errors.slice(0, 3),
    );
    await shot(p, 'failed-guest').catch(() => {});
  }
  process.exitCode = 1;
} finally {
  await browser.close();
}
