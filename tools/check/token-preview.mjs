import assert from 'node:assert/strict';
import { join } from 'node:path';

export async function checkTokenPreview(page) {
  const read = () => page.evaluate(() => window.__warmthThemeStudio.draft);
  const snapshot = await read();
  const entry = page.locator('[data-action=token-preview]');
  await page.locator('[data-inspector-tab=tokens]').click();
  await entry.click();
  const lab = page.locator('dialog.ts-lab[open]');
  const primary = lab.locator('[data-primary]');
  const sample = lab.locator('.ts-lab-sample');
  const shot = async name => {
    if (process.env.TOKEN_SHOTS) await lab.screenshot({ path: join(process.env.TOKEN_SHOTS, name + '.png') });
  };
  const accents = ['49, 94, 137', '134, 75, 43', '150, 55, 99', '187, 196, 255', '18, 104, 91'];
  for (const [i, rgb] of accents.entries()) {
    await lab.locator('[data-palette="' + i + '"]').click();
    const values = await primary.evaluate(el => {
      const css = getComputedStyle(el);
      return [css.backgroundColor, css.paddingTop, css.borderRadius];
    });
    assert.deepEqual(values, ['rgb(' + rgb + ')', '12px', '12px']);
    assert.doesNotMatch(await lab.locator('[data-readout]').textContent(), /建議提高對比/);
    await shot('palette-' + i);
  }
  await lab.locator('[data-sample="0"]').click();
  assert.equal(await lab.locator('h3').textContent(), '今天過得怎麼樣？');
  await lab.locator('[data-sample="2"]').click();
  assert.equal(await lab.locator('h3').textContent(), '世界書');
  for (const state of ['hover', 'focus-visible', 'pressed', 'loading', 'disabled', '']) {
    await lab.locator('[name=state]').selectOption(state);
    assert.equal(await primary.isDisabled(), ['loading', 'disabled'].includes(state));
    if (state === 'focus-visible') assert.equal(await primary.evaluate(el => getComputedStyle(el).outlineWidth), '2px');
    if (state === 'loading') assert.equal(await primary.getAttribute('aria-busy'), 'true');
  }
  for (const width of [768, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await lab.locator('[name=device]').selectOption(String(width));
    assert.equal(await sample.evaluate(el => el.offsetWidth), width);
    await page.waitForFunction(() => {
      const dialog = document.querySelector('dialog.ts-lab');
      const preview = dialog.querySelector('.ts-lab-sample');
      const body = dialog.querySelector('.ts-lab-body');
      return body.scrollWidth <= body.clientWidth + 1 && preview.getBoundingClientRect().width <= preview.parentElement.clientWidth + 1;
    }, undefined, { timeout: 3000 });
    await shot('width-' + width);
  }
  await page.keyboard.press('Escape');
  await lab.waitFor({ state: 'detached' });
  assert.deepEqual(await read(), snapshot);
  await page.setViewportSize({ width: 1400, height: 900 });
  await entry.click();
  await lab.locator('[name=target]').selectOption('studio');
  await lab.locator('[name=radius]').press('End');
  await lab.locator('[name=padding]').press('Home');
  assert.deepEqual(await primary.evaluate(el => [getComputedStyle(el).padding, getComputedStyle(el).borderRadius]), ['4px', '32px']);
  await lab.locator('[data-apply]').click();
  await lab.waitFor({ state: 'detached' });
  const committed = await read();
  assert.equal(committed.revision, snapshot.revision + 1);
  assert.deepEqual(committed.tokens, snapshot.tokens);
  assert.deepEqual(committed.overrides.global, snapshot.overrides.global);
  const scope = committed.overrides.apps.studio.modes;
  assert.equal(scope.light.tokens.component['button.primary.radius'].value, 32);
  assert.equal(scope.dark, undefined);
  await page.locator('[data-action=undo]:visible').first().click();
  assert.deepEqual((await read()).overrides, snapshot.overrides);
  await page.locator('[data-inspector-tab=material]').click();
  console.log('展示台五色、六種按鈕狀態、三種寬度、取消、局部套用與單步復原通過');
}
