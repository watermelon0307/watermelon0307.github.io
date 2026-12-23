// 日曆畫面的測試共用：開好頁面、清空、加日程、換檢視、拖曳。
export const DAY = '2026-12-23';                                                    // 固定看這一週，格子位置不會跟著今天跑
/** 把核心放到 window，測試裡用 S（資料）T（時間）U（畫面）G（設定）L（圖層） */
export const setup = (page) => page.evaluate(async () => {
  const [s, t, u, g, l] = await Promise.all(['core/store', 'core/time', 'core/ui', 'core/settings', 'modules/calendar/layers'].map((p) => import(`/chizu/${p}.mjs`)));
  Object.assign(window, { S: s.store, T: t, U: u, G: g.settings, L: l });
});
export const clean = (errors) => errors.filter((e) => !/mascot|404/.test(e));
export const goTo = async (page, hash, ms = 450) => { await page.evaluate((h) => { U.closeAll(); location.hash = h; }, hash); await page.waitForTimeout(ms); };
export const titleOf = (page) => page.locator('.cv-h1').innerText();
export const addEvent = (page, data) => page.evaluate((d) => S.create('event', { timezone: 'Asia/Taipei', allDay: false, ...d }).id, data);

/** 拖曳測試用的桌面頁：一組小工具 */
export async function desk(open) {
  const page = await open({ size: 'desktop', path: '/chizu/#/calendar?v=month' }); page.setDefaultTimeout(7000); await page.waitForTimeout(500);
  await setup(page); await page.evaluate(() => G.set('cal.onConflict', 'keep'));
  const rect = (sel) => page.locator(sel).first().boundingBox();
  return {
    page, rect,
    at: (n) => page.evaluate(([d, k]) => T.addDays(d, k), [DAY, n]),
    show: (v, d = DAY) => goTo(page, `#/calendar/${d}?v=${v}`),
    wipe: () => page.evaluate(() => { U.closeAll(); S.tx('清', () => ['event', 'task'].forEach((k) => S.remove(S.all(k).map((o) => o.id)))); }),
    /** 第 n 天加一個日程；沒有開始時間就是整天，b 是到第幾天 */
    add: (title, n, a, b, more = {}) => page.evaluate(([day, t, k, s, e, m]) => {
      const d = T.addDays(day, k); return S.create('event', { title: t, timezone: 'Asia/Taipei', startAt: s ? T.atISO(d, s) : d, endAt: s ? T.atISO(d, e) : T.addDays(d, e || 0), allDay: !s, ...m }).id;
    }, [DAY, title, n, a, b, more]),
    get: (id) => page.evaluate((i) => { const e = S.peek(i); return [e.startAt.slice(0, 16), e.endAt.slice(0, 16), !!e.allDay]; }, id),
    drag: async (from, to, { esc, steps = 8 } = {}) => {
      await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(from[0] + 6, from[1] + 3); await page.mouse.move(...to, { steps }); await page.waitForTimeout(60);
      if (esc) await page.keyboard.press('Escape'); await page.mouse.up(); await page.waitForTimeout(350);
    },
    cell: async (d) => { const b = await rect(`.is-cur .cv-cell[data-date="${d}"]`); return [b.x + b.width / 2, b.y + b.height - 14]; },
    chip: async (t) => { const b = await rect(`.is-cur .cv-chip:has-text("${t}")`); return [b.x + b.width / 2, b.y + b.height / 2]; },
    /** 時間格線上某天幾點的位置 */
    slot: async (d, h) => { const b = await rect(`.is-cur .cv-col[data-date="${d}"]`); return [b.x + b.width * 0.5, b.y + h * 52 + 1]; },
    piece: async (t, edge) => { const b = await rect(`.is-cur .cv-pc:has-text("${t}")${edge ? ` [data-edge=${edge}]` : ''}`); return [b.x + (edge ? 9 : b.width / 2), b.y + (edge ? 4 : 12)]; },
    home: () => page.evaluate(() => { document.querySelector('.cv-t-s').scrollTop = 9 * 52; })
  };
}
