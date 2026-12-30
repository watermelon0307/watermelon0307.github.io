import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { languages, setLanguage, tr } from '../../os/social/stars/tag-language.mjs';
import { maxInterests } from '../../os/social/stars/catalog.mjs';

const origin = process.env.LOCAL_WEB_URL || 'http://127.0.0.1:53555';
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
const pw = createRequire(import.meta.url)('playwright');
const engine = process.env.ECHO_RECEIVER || 'chromium';
const browser = await pw[engine].launch(
  engine === 'chromium' ? { executablePath: process.env.CHROMIUM_PATH } : {},
);
const p = await browser.newPage({
  viewport: { width: 390, height: 844 },
  reducedMotion: 'reduce',
  serviceWorkers: 'block',
  locale: 'zh-TW',
});
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('websocket', () => errors.push('unexpected socket'));
await p.route('**/*', (r) => {
  const url = new URL(r.request().url());
  if (url.origin === origin && r.request().method() === 'GET') return r.continue();
  errors.push(url.origin);
  return r.abort();
});
p.setDefaultTimeout(7500);
const editor = p.locator('.st-picker');
const group = editor.locator('.st-tags-pool');
const sheet = p.locator('dialog[open]');
const search = editor.getByRole('searchbox');
const button = (name, root = editor) => root.getByRole('button', { name, exact: true }).first();
const click = (label, root) => button(tr(label), root).click();
const count = async (n) =>
  assert.equal(
    await editor
      .locator('.st-counter')
      .innerText()
      .then((s) => s.replace(/\s/g, '')),
    n + '/' + maxInterests,
  );
const choose = async (code) => {
  await click('選擇語言');
  await button(languages.find((lang) => lang[0] === code)[1], sheet).click();
  await sheet.waitFor({ state: 'hidden' });
  setLanguage(code);
  assert.equal(await editor.getAttribute('lang'), code);
  await button(tr('完成')).waitFor();
};
const fit = async (code) => {
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(135);
  const overflow = await p.evaluate(() =>
    [
      ...document.querySelectorAll(
        '#workspace,main,.st-picker,.st-selected,.tg-group,.tg-group .st-option,.tg-group .tg-category-title,.tg-search,.st-tags-pool,.tg-create,.tg-shortcuts,.tg-compact,dialog[open] .inside',
      ),
    ]
      .filter((n) => n.clientWidth && n.scrollWidth > n.clientWidth + 2)
      .map((n) => [n.id || n.className, n.scrollWidth, n.clientWidth, n.innerText.slice(0, 14)]),
  );
  assert.deepEqual(overflow, [], code);
};
const shot = async (label) => {
  if (!process.env.STAR_SHOTS) return;
  mkdirSync(process.env.STAR_SHOTS, { recursive: true });
  await p.screenshot({ path: process.env.STAR_SHOTS + '/' + label + '.png' });
};
try {
  await p.goto(origin + '/os/Social.html#angel');
  await button('你的興趣', p).click();
  await count(6);
  await click('貓咪', group);
  await count(7);
  for (const code of ['en', 'ja', 'zh-Hans', 'zh-Hant']) {
    await choose(code);
    for (const width of [320, 390, 960]) {
      await p.setViewportSize({ width, height: 844 });
      await fit(code + ' ' + width);
      if (width === 390) await shot('tags-' + code);
    }
    await p.setViewportSize({ width: 320, height: 680 });
    await click('作品圖鑑');
    await fit(code + ' works');
    await click('回到興趣');
    await p.setViewportSize({ width: 350, height: 740 });
    await click('新增');
    for (const q of ['ｃａｔ', 'ねこ', '猫咪', '貓咪']) {
      await sheet.getByRole('textbox').fill(q);
      await click('新增興趣', sheet);
      await sheet.getByText(tr('你已選擇這項興趣'), { exact: true }).waitFor();
    }
    await fit(code + ' custom');
    await click('關閉', sheet);
    await count(7);
    await search.fill('ＣＡＴＳ');
    const cat = group.locator('[data-tag]').first();
    assert.equal(await cat.getAttribute('data-tag'), 'nature/貓咪');
    assert.equal(await cat.getAttribute('aria-pressed'), 'true');
    assert.equal(await cat.innerText(), tr('貓咪'));
    await search.fill('');
    await editor.locator('[data-category="tech"]').click();
    await group.getByRole('heading', { name: tr('科技與 AI'), exact: true }).waitFor();
    await button(tr('自然語言處理'), group).waitFor();
    await fit(code + ' tech');
    await editor.locator('[data-category=""]').click();
    console.log(
      'PASS',
      engine,
      code,
      'translations, custom duplicates, search selection and layouts 320/390/960',
    );
  }
  await choose('en');
  await click('完成');
  await button('編輯靈魂檔案', p).waitFor();
  await p.reload();
  await button('你的興趣', p).click();
  await button('Done').waitFor();
  await count(7);
  assert.equal(await button('Cats', group).getAttribute('aria-pressed'), 'true');
  await editor.locator('[data-category="acg"]').click();
  const free = group.locator('button[aria-pressed="false"][data-tag]');
  for (let i = 7; i < maxInterests; i++) await free.first().click();
  await count(maxInterests);
  await free.first().click();
  await p.getByText(tr('最多可選 {n} 項興趣。先移除一項再新增。', maxInterests), { exact: true }).waitFor();
  await count(maxInterests);
  await choose('ja');
  await count(maxInterests);
  await click('展開我的興趣');
  assert.equal(await editor.locator('[data-picked]').count(), maxInterests);
  await fit('50 JA');
  await click('完成');
  await button('編輯靈魂檔案', p).waitFor();
  await p.reload();
  await button('你的興趣', p).click();
  await button('完了').waitFor();
  await count(maxInterests);
  assert.deepEqual(errors, []);
  console.log(
    'PASS',
    engine,
    'save and reload in English and Japanese after selecting 50, reject 51st, no external requests',
  );
} finally {
  await browser.close();
}
