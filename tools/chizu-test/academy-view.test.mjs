// 學院在瀏覽器裡的主要流程：加課 → 課表與日曆、做考卷 → 錯題本、讀教材、句子變成工具。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { overflow, withBrowser } from './browser.mjs';

const go = async (page, to) => { await page.evaluate((h) => import('/chizu/core/router.mjs').then((m) => m.go(h)), to); await page.waitForTimeout(350); };
const ready = (page) => page.waitForFunction(() => import('/chizu/shell/state.mjs').then((s) => !s.booting.value), null, { timeout: 15000 });

test('學院：手機上走一遍', { timeout: 200000 }, async () => {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'phone', path: '/chizu/#/academy' }); await ready(page); await page.getByText('你現在在讀什麼？').waitFor();

    // 加一堂課：課表看得到，日曆那邊也是同一筆
    await go(page, '#/academy/timetable'); await page.getByRole('button', { name: '自己加一堂' }).click(); await page.getByPlaceholder('課的名稱').fill('日文會話'); await page.getByRole('radio', { name: '三', exact: true }).click(); await page.getByRole('button', { name: '加進課表' }).click();
    await page.locator('.ac-tc', { hasText: '日文會話' }).waitFor(); assert.deepEqual(await overflow(page), []);
    const seen = await page.evaluate(async () => { const [a, t] = await Promise.all([import('/chizu/core/agenda.mjs'), import('/chizu/core/time.mjs')]); const from = t.startOfWeek(t.today(), 1); return a.occurrences(from, t.addDays(from, 13)).filter((o) => o.event.title === '日文會話').map((o) => t.weekday(t.dateOf(o.startAt))); });
    assert.ok(seen.length >= 1 && seen.every((d) => d === 3), '每週三都有');

    // 只停這一堂，下週照常
    await page.locator('.ac-tc').first().click(); await page.getByText('這一堂停課').click(); await page.waitForTimeout(300); assert.match(await page.locator('.ac-tc').first().innerText(), /停課/);
    await page.getByRole('button', { name: '下一週' }).click(); await page.waitForTimeout(250); assert.doesNotMatch(await page.locator('.ac-tc').first().innerText(), /停課/);

    // 做一份練習，全部選錯：分數、錯題本、卡片
    await page.evaluate(() => import('/chizu/modules/academy/paper-new.mjs').then((m) => m.fromBank({ lang: 'ja', level: 'N5', skills: ['grammar'], count: 5 }))); await page.locator('.ac-op').waitFor();
    for (let i = 0; i < 5; i++) { const wrong = await page.evaluate(() => import('/chizu/modules/academy/data.mjs').then((m) => { const p = m.openPaper(), q = p.questions[p.at || 0]; return q.answer === 0 ? 1 : 0; })); await page.locator('.ac-op button').nth(wrong).click(); await page.locator('.ac-why').waitFor(); await page.locator('.ac-pn').click(); await page.waitForTimeout(80); }
    await page.getByText('／5 題答對').waitFor(); assert.equal(await page.locator('.ac-score b').innerText(), '0');
    await go(page, '#/academy/mistakes'); assert.equal(await page.locator('.ac-mi').count(), 5); assert.deepEqual(await overflow(page), []);

    // 《餘溫》那邊答錯的題目帶過來；題庫裡已經沒有的題號不算
    await page.evaluate(() => localStorage.setItem('warmth.academy.v1', JSON.stringify({ L: { ja: { v: { a: { b: 3 }, b: { b: 0 } }, mis: { 'ja-k-0001': { n: 1 }, 'ja-gone': { n: 1 } } } } }))); await go(page, '#/academy/lang/ja/N5'); await page.getByText('學會 1 個字').waitFor();
    await page.getByText('把那邊的 1 題錯題帶過來').click(); await go(page, '#/academy/mistakes'); await page.waitForFunction(() => document.querySelectorAll('.ac-mi').length === 6); await go(page, '#/academy/lang/ja/N5'); await page.waitForTimeout(400); assert.equal(await page.getByText('題錯題帶過來').count(), 0);

    // 教材：貼上文字，切成段落，點單字有小卡，讀好了會記住
    await go(page, '#/academy/read?add=1'); await page.getByPlaceholder('空一行就是新的一段').fill('私は毎日学校へ行きます。\n\n友だちと一緒に昼ご飯を食べました。'); await page.getByRole('button', { name: '開始讀，共 2 段' }).click();
    await page.locator('.ac-par').nth(1).waitFor(); await page.locator('.ac-par .w').first().click(); await page.locator('.ac-wc').waitFor(); await page.keyboard.press('Escape'); await page.waitForTimeout(250);
    await page.getByRole('button', { name: '讀好了' }).click(); await page.waitForTimeout(250); assert.match(await page.locator('.cz-ph').innerText(), /讀了 1\/2 段/); assert.deepEqual(await overflow(page), []);
    assert.deepEqual(page.errors, []);
  });
});

test('學院：一句話就能用的工具', { timeout: 200000 }, async () => {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'phone', path: '/chizu/#/academy' }); await ready(page);
    const r = await page.evaluate(async () => {
      const [{ runTool }, { plan }, d, t] = await Promise.all([import('/chizu/core/registry.mjs'), import('/chizu/ai/rules.mjs'), import('/chizu/modules/academy/data.mjs'), import('/chizu/core/time.mjs')]), say = async (s) => (await plan(s)).map((p) => [p.tool, p.args]);
      const run = async (name, args) => { try { return await runTool(name, args, { source: 'user', confirm: async () => true }); } catch (e) { return { error: e.message }; } };
      await run('add_course', { title: '統計學', classes: [{ day: 2, periods: '3-4', room: 'C205' }] }); const soon = t.addDays(t.today(), 10); const exam = await run('add_exam', { title: '統計期末考', course: '統計學', date: soon, scope: ['第一章', '第二章'] });
      const plan1 = await run('study_plan', { exam: '統計期末考', minutesPerDay: 45 }), quiz = await run('make_quiz', { lang: 'ko', level: '3', count: 5 }), grade = await run('log_grade', { course: '統計學', title: '小考', score: 80 }), bad = await run('log_grade', { course: '沒有這門課', score: 1 }), today = await run('today_study', {});
      return { exam: exam.message, blocks: plan1.data?.blocks?.map((b) => t.dateOf(b.startAt)), soon, quiz: quiz.data?.count, grade: grade.message, bad: bad.error, today: today.message, tasks: d.planOf(exam.ids[0]).length, say: await Promise.all(['每週一第3-4節日文會話 E301', '今天要讀什麼', '出 5 題 N3 文法', '統計學期中考考了 86 分', '幫統計期末考排讀書計畫', '下週五統計學作業三要交'].map(say)) };
    });
    assert.match(r.exam, /還有 10 天/); assert.ok(r.blocks.length >= 5 && r.blocks.every((d) => d < r.soon), '讀書時間都在考試之前'); assert.equal(r.tasks, r.blocks.length); assert.equal(r.quiz, 5); assert.match(r.grade, /平均 80/); assert.match(r.bad, /找不到.*統計學/s); assert.match(r.today, /統計期末考/);
    const names = r.say.map((l) => l[0]?.[0]?.name || l[0]?.[0]); assert.deepEqual(names, ['add_course', 'today_study', 'make_quiz', 'log_grade', 'study_plan', 'add_assignment'], JSON.stringify(r.say));
    assert.deepEqual(page.errors, []);
  });
});
