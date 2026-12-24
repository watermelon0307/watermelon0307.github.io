// 研究室：空題目說清楚、引用格式真的換、時間軸上的事件、矛盾與比較。瀏覽器裡真的走一遍。
import test from 'node:test';
import assert from 'node:assert/strict';
import { overflow, withBrowser } from './browser.mjs';

const go = async (page, h, wait = 400) => { await page.evaluate((x) => import('/chizu/core/router.mjs').then((m) => m.go(x)), h); await page.waitForTimeout(wait); };
const run = (page, fn, arg) => page.evaluate(`(async (arg) => { const { store } = await import('/chizu/core/store.mjs'), R = await import('/chizu/core/registry.mjs'); await R.moreReady(); const tool = (n, a) => R.runTool(n, a, { source: 'user' }), fails = (n, a) => tool(n, a).then(() => null, (e) => ({ message: e.message, open: e.open || '' })); return (${fn})(store, tool, arg, fails); })(${JSON.stringify(arg ?? null)})`);
const ready = (page) => page.waitForSelector('html[data-ready]', { state: 'attached', timeout: 60000 });

const SCENES = {
  '還沒有來源的題目：參考書目、證據、報告都說清楚，不會多出空白筆記': async (open) => {
    const page = await open({ size: 'phone', path: '/chizu/#/today' }); await ready(page);
    const got = await run(page, '(s, t, a, fails) => import("/chizu/modules/research/data.mjs").then(async (D) => { const r = D.addRoom({ title: "為什麼溪水是綠色的" }), n = s.all("note").length, out = {}; for (const k of ["make_bibliography", "build_evidence", "research_report"]) out[k] = await fails(k, { room: r.id }); return { id: r.id, out, notes: s.all("note").length - n }; })');
    assert.equal(got.notes, 0); for (const [k, e] of Object.entries(got.out)) { assert.match(e?.message || '', /還沒有來源/, k); assert.equal(e.open, `#/research/${got.id}/sources?add=1`, k); }
    await go(page, `#/research/${got.id}/result`); await page.getByText('還沒有來源').waitFor(); assert.equal(await page.getByRole('button', { name: '變成筆記' }).count(), 0); await page.locator('.cz-page').getByRole('button', { name: '加來源' }).last().click(); await page.locator('.rs-add').first().waitFor(); assert.deepEqual(page.errors, []);
  },
  '引用格式：這一次用 MLA、平常換成芝加哥，都真的換了，換掉可以復原': async (open) => {
    const page = await open({ size: 'phone', path: '/chizu/#/today' }); await ready(page);
    const got = await run(page, `(s, t) => import("/chizu/modules/research/data.mjs").then(async (D) => { const { settings } = await import("/chizu/core/settings.mjs"), r = D.addRoom({ title: "山泉" }), text = async (a = {}) => { const x = await t("make_bibliography", { room: r.id, ...a }); return x.data?.text || x.message; };
      await t("add_source", { room: r.id, title: "山泉的停留時間", authors: ["Berg, Tove"], date: "2019", type: "article", venue: "Hill Studies" }); const out = { apa: await text(), mla: await text({ style: "mla" }), chicago: await text({ style: "chicago" }), before: settings.peek("research.style", "apa") }; const ch = await t("set_citation_style", { style: "mla" }); out.now = settings.peek("research.style"); out.after = await text(); s.undoStep(ch.undoId); await new Promise((r) => setTimeout(r, 50)); out.back = settings.peek("research.style", "apa"); return out; })`);
    assert.ok(new Set([got.apa, got.mla, got.chicago]).size === 3, JSON.stringify(got)); assert.match(got.apa, /[（(]2019[）)]/); assert.ok(!/[（(]2019[）)]/.test(got.mla), got.mla); assert.deepEqual([got.now, got.after === got.mla, got.back], ['mla', true, got.before]);
  },
  '研究時間軸：自己加、從來源挑、照來源年份、帶進報告和心智圖': async (open) => {
    const page = await open({ size: 'phone', path: '/chizu/#/today' }); await ready(page);
    const id = await run(page, '(s, t) => import("/chizu/modules/research/data.mjs").then(async (D) => { const r = D.addRoom({ title: "兒童權利的歷史" }), a = await t("add_source", { room: r.id, title: "公約簡介", authors: ["林小滿"], date: "2020", type: "web" }); s.update(a.ids[0], { abstract: "1959 年，聯合國大會通過《兒童權利宣言》。1989 年通過《兒童權利公約》。這個過程花了 30 年。" }); return r.id; })');
    const made = await run(page, '(s, t, id) => t("add_research_event", { room: id, when: "1979 年", text: "國際兒童年" })', id); assert.match(made.open || '', /view=time/); await go(page, made.open); await page.locator('.rs-time').getByText('國際兒童年').waitFor();
    await page.getByRole('button', { name: '從來源裡找' }).click(); await page.locator('.rs-dated').getByText('通過《兒童權利公約》').waitFor(); for (const x of ['兒童權利宣言', '兒童權利公約']) await page.locator('.rs-dated').getByText(x).first().click(); await page.locator('.rs-take .is-primary, .cz-sheet .is-primary').last().click(); await page.locator('.rs-time li, .rs-time .rs-evs').nth(1).waitFor();
    assert.deepEqual(await run(page, '(s, t, id) => s.peek(id).events.map((e) => [e.from, !!e.sourceId, !!e.quote]).sort()', id), [['1959', true, true], ['1979', false, false], ['1989', true, true]]); const list = await run(page, '(s, t, id) => t("list_research_events", { room: id })', id); assert.ok(list.message.indexOf('1959') < list.message.indexOf('1979') && list.message.indexOf('1979') < list.message.indexOf('1989'), list.message);
    await page.locator('.rs-time').getByText('國際兒童年').click(); await page.getByRole('group', { name: '什麼時候' }).locator('input').fill('前221'); await page.getByText('讀成：西元前 221 年').waitFor(); await page.locator('.cz-sheet .is-primary').last().click(); await page.waitForFunction(() => !document.querySelector('.cz-sheet')); assert.match(await page.locator('.rs-time').innerText(), /^\s*前 221/); await page.getByRole('tab', { name: '照來源年份' }).or(page.getByRole('radio', { name: '照來源年份' })).first().click(); await page.locator('.rs-time').getByText('公約簡介').first().waitFor();
    const n = await run(page, '(s, t, id) => t("research_report", { room: id, as: "mindmap" }).then((r) => import("/chizu/modules/notes/data.mjs").then(async (N) => { const x = s.peek(r.data.id); return { title: x.title, text: JSON.stringify(x.blocks || x) }; }))', id); assert.match(n.text, /1989 年/); assert.match(n.text, /時間軸/); assert.deepEqual(await overflow(page), []); assert.deepEqual(page.errors, []);
  },
  '設成不給芝芝看的來源：題名、摘錄都不會交給模型，連內文來自不給看的筆記也算；自己看照樣有': async (open) => {
    const page = await open({ size: 'phone', path: '/chizu/#/today' }); await ready(page);
    const got = await page.evaluate(async () => {
      const [{ store: s }, R, D] = await Promise.all([import('/chizu/core/store.mjs'), import('/chizu/core/registry.mjs'), import('/chizu/modules/research/data.mjs')]); await R.moreReady();
      const r = D.addRoom({ title: '雨水多久變成山泉' }), claim = D.addClaim(r.id, '要好幾年'), add = (title, quote, more) => { const x = D.addSource({ title, type: 'web', ...more }, { roomId: r.id }).source; D.addEvidence({ roomId: r.id, claimId: claim, sourceId: x.id, stance: 'for', quote }); return x.id; };
      add('公開的報告', '平均停留三年'); s.update(add('訪談逐字稿', '受訪者說他生病了'), { secret: true });
      const n = s.create('note', { title: '私人筆記', secret: true, blocks: [{ id: 'b1', type: 'paragraph', content: '家裡的事不想給別人知道，所以寫在這裡。' }] }), hid = add('家裡的水井', '井水十年沒有乾過'); s.update(hid, { from: n.id });
      const read = async (source) => JSON.stringify(await R.runTool('read_research', { room: r.id }, { source })); return { ai: await read('ai'), me: await read('user'), open: [D.openToAI(s.peek(hid)), D.openToAI(s.all('source').find((x) => x.title === '公開的報告'))] };
    });
    assert.match(got.ai, /公開的報告/); assert.match(got.ai, /平均停留三年/); assert.match(got.ai, /有 2 份來源設成不給芝芝看/); assert.doesNotMatch(got.ai, /訪談逐字稿|受訪者|家裡的水井|井水十年/); assert.match(got.me, /受訪者說他生病了/); assert.match(got.me, /井水十年/); assert.doesNotMatch(got.me, /設成不給芝芝看/); assert.deepEqual(got.open, [false, true]);
  },
  '矛盾與比較：打開對的那一頁，比較的東西和項目都帶好': async (open) => {
    const page = await open({ size: 'phone', path: '/chizu/#/today' }); await ready(page);
    const cmp = await run(page, '(s, t) => t("start_comparison", { items: ["Notion", "Obsidian"], fields: ["功能", "價格"] })'); await go(page, cmp.open, 700); await page.locator('.cz-page').getByText('Obsidian').first().waitFor(); const text = await page.locator('.cz-page').innerText(); for (const w of ['Notion', 'Obsidian', '功能', '價格']) assert.ok(text.includes(w), w); const again = await run(page, '(s, t) => t("start_comparison", { items: ["Obsidian", "Notion"], fields: ["定位"] }).then((r) => ({ open: r.open, n: s.all("research").length }))'); assert.equal(again.n, 1, '同樣幾樣東西接著用同一張表');
    const bad = await run(page, '(s, t, a, fails) => import("/chizu/modules/research/data.mjs").then(async (D) => { const r = D.addRoom({ title: "雨水多久變成山泉" }), id = r.id; const none = await fails("check_conflicts", { room: id }); const a = await t("add_source", { room: id, title: "甲", type: "web" }), b = await t("add_source", { room: id, title: "乙", type: "web" }); s.update(a.ids[0], { abstract: "平均停留時間是 4 年。" }); s.update(b.ids[0], { abstract: "平均停留時間是 30 年。" }); await t("build_evidence", { room: id, items: [{ claim: "要好幾年", source: a.ids[0], quote: "平均停留時間是 4 年", stance: "for" }, { claim: "要好幾年", source: b.ids[0], quote: "平均停留時間是 30 年", stance: "against" }] }); const c = await t("check_conflicts", { room: id }); return { none, id, c: { message: c.message, open: c.open } }; })');
    if (bad.none) assert.match(bad.none.message, /還沒有來源/); assert.match(bad.c.message, /正反|矛盾|不一樣|對不/); assert.match(bad.c.open, new RegExp(`#/research/${bad.id}/evidence`)); await go(page, bad.c.open, 600); assert.match(await page.locator('.cz-page').innerText(), /要好幾年/); assert.deepEqual(page.errors, []);
  }
};
test('研究室：這一輪補上的', { timeout: 200000, concurrency: 4 }, (t) => withBrowser(({ open }) => Promise.all(Object.entries(SCENES).map(([name, fn]) => t.test(name, () => fn(open))))));
