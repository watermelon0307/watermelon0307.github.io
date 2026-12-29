import assert from 'node:assert/strict';
import { starsFixture } from './fixture.mjs';
import { pairedBrowsers } from '../social-test/paired-browsers.mjs';
import { faceParts, roomParts, faces, rooms } from '../../os/social/stars/outfit.mjs';
const db = starsFixture();
const { a, b, enroll, stars, drop } = db;
const { launch, btn, click, dlg, shot, errors, browsers, V, remote } = pairedBrowsers(db, { stars: true });
const alias = '橘子星雲';
const face = [3, 1, 1, 0, 1, 2, 2],
  home = [1, 2, 0, 1, 0];
const stored = () => stars(a, 'home').profile;
const noToast = (p) => p.locator('#toast.show').waitFor({ state: 'hidden' });
const faceSelector = '.st-drawn-face',
  roomSelector = '.st-cottage';
const desc = (root, cls) => root.locator(cls).getAttribute('aria-label');
async function fit(p) {
  const overflow = await p.evaluate(() => {
    const checks = [
      document.documentElement,
      ...document.querySelectorAll(
        'main,dialog[open],dialog[open] .inside,.st-studio,.st-profile-look,.st-patterns,.st-parts,.st-studio-links',
      ),
    ];
    return checks
      .filter((n) => n.scrollWidth > n.clientWidth + 2)
      .map((n) => [n.className, n.scrollWidth, n.clientWidth]);
  });
  assert.deepEqual(overflow, []);
}
async function checkCard(p) {
  const card = p.locator('main .st-profile-look');
  await card.locator(roomSelector).waitFor();
  assert.equal(await desc(card, faceSelector), faces.describe(face));
  assert.equal(await desc(card, roomSelector), rooms.describe(home));
  assert.equal(await card.locator('script,svg image,svg foreignObject,svg [href]').count(), 0);
  assert(!/undefined|null/.test(await card.innerText()));
  await fit(p);
}
async function choose(p, parts, chosen) {
  const d = dlg(p);
  for (const [i, [label, ...options]] of parts.entries()) {
    await click(d, label);
    const option = label + ' · ' + options[chosen[i]];
    await click(d, option);
    assert.equal(await btn(d, option).getAttribute('aria-pressed'), 'true');
    await fit(p);
  }
}
let A, B;
try {
  assert(!remote);
  enroll(a);
  enroll(b);
  A = await launch(a, 'chromium');
  B = await launch(b, V, true);
  await click(A, '我的');
  await click(A, '編輯靈魂檔案');
  await A.getByPlaceholder('獨立暱稱').fill(alias);
  await A.getByPlaceholder('喜歡什麼樣的故事？').fill('在星空下畫畫，和橘貓一起等日出。');
  await A.getByPlaceholder('例如日語、粵語').fill('日語');
  await click(A, '捏製頭像');
  await click(dlg(A), '隨機搭配');
  await click(dlg(A), '關閉');
  assert.equal(await A.locator('main ' + faceSelector).count(), 0);
  await click(A, '捏製頭像');
  await choose(A, faceParts, face);
  const visual = dlg(A).locator('.st-try-on');
  await click(dlg(A), '隨機搭配');
  assert.notEqual(await desc(visual, faceSelector), faces.describe(face));
  await click(dlg(A), '復原上一步');
  assert.equal(await desc(visual, faceSelector), faces.describe(face));
  await click(dlg(A), '髮型');
  await shot(A, 'face-editor');
  await click(A, '套用頭像');
  await click(A, '佈置小屋');
  await choose(A, roomParts, home);
  await click(dlg(A), '窗景');
  await shot(A, 'room-editor');
  await click(A, '套用小屋');
  await click(A, '主題 4');
  assert.equal(await desc(A.locator('main'), roomSelector), rooms.describe([3, ...home.slice(1)]));
  await click(A, '主題 2');
  assert.equal(stored(), null);
  await checkCard(A);
  await A.getByLabel('向同組的適齡成員展示星友卡').check();
  await click(A, '儲存檔案');
  await btn(A, '編輯靈魂檔案').waitFor();
  assert.equal(stored().symbol, faces.write(face));
  assert.equal(stored().cover, rooms.write(home));
  await noToast(A);
  await checkCard(A);
  await shot(A, 'cottage-card');
  await click(B, '同好推薦');
  await click(B, alias);
  await checkCard(B);
  await shot(B, 'cottage-night');
  console.log(
    'PASS ' +
      V +
      ' received chosen avatar and home via scoped card, no resource URLs, cancel, apply, undo and recolor',
  );
  await click(A, '編輯靈魂檔案');
  for (const width of [320, 390, 800, 1240]) {
    await A.setViewportSize({ width, height: width === 320 ? 630 : 815 });
    await fit(A);
    for (const label of ['捏製頭像', '佈置小屋']) {
      await click(A, label);
      await click(dlg(A), label === '捏製頭像' ? '配飾' : '家具');
      await fit(A);
      await click(dlg(A), '關閉');
    }
    await checkCard(A);
  }
  await click(A, '移除小屋封面');
  await click(A, '頭像 3');
  await A.getByLabel('向同組的適齡成員展示星友卡').uncheck();
  await click(A, '儲存檔案');
  await btn(A, '編輯靈魂檔案').waitFor();
  assert.equal(stored().cover, 1);
  assert.equal(stored().symbol, 2);
  assert.deepEqual(stars(b, 'people'), []);
  assert.equal(await A.locator('main ' + faceSelector + ',main ' + roomSelector).count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    'PASS all 12 categories, responsive editor at 320/390/800/1240 px, legacy icons, flat cover and visibility withdrawal',
  );
} catch (error) {
  if (A) await shot(A, 'appearance-error');
  if (B) await shot(B, 'appearance-error-peer');
  throw error;
} finally {
  await Promise.all(browsers.map((b) => b.close()));
  drop();
}
