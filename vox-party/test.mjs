import { chromium } from "playwright";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
const port = 3219,
  url = "http://localhost:" + port + "/vox-party/";
const server = spawn(process.execPath, ["server.mjs"], {
  env: { ...process.env, PORT: port },
  stdio: ["ignore", "pipe", "inherit"],
});
await once(server.stdout, "data");
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
  ],
});
const errors = [];
async function setup(width) {
  const p = await browser.newPage({ viewport: { width, height: 850 } });
  p.setDefaultTimeout(25000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  await p.goto(url);
  await p.getByText("今晚玩什麼", { exact: false }).waitFor();
  await p.waitForLoadState("networkidle");
  return p;
}
const click = (p, name) => p.getByRole("button", { name, exact: true }).click();
const check = async (p) =>
  assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
async function join(a, b) {
  await a.getByText("遊戲準備室").waitFor();
  const code = (await a.locator("strong.code").textContent()).replace(" ", "");
  await click(b, "加入房間");
  await b.locator("dialog input").first().fill("玩家乙");
  await b.locator("input.code").fill(code);
  await b.locator("dialog .primary").click();
  await click(b, "準備好了");
  await click(a, "開始遊戲");
}
try {
  const [a, b] = await Promise.all([setup(1440), setup(390)]);
  for (const width of [320, 375, 550, 700, 768, 960, 1280, 1440]) {
    await a.setViewportSize({ width, height: 860 });
    await check(a);
  }
  console.log("lobby widths OK");
  await click(a, "建立房間");
  await a.locator("dialog select").nth(2).selectOption("3");
  await a.locator("dialog .primary").click();
  await join(a, b);
  for (let i = 0; i < 3; i++) {
    await b.locator(".answers").waitFor();
    await check(b);
    if (i === 0) {
      await click(a, "暫停");
      await b.getByText(/主持人已暫停/).waitFor();
      await click(a, "繼續");
      await click(a, "重播");
    }
    await a.locator(".answers button").first().click();
    await b.locator(".answers button").first().click();
    await a.locator(".right").waitFor();
    await b.locator(".right").waitFor();
    assert.equal(
      await a.locator(".right").textContent(),
      await b.locator(".right").textContent(),
    );
    await click(a, i === 2 ? "查看排名" : "下一題");
  }
  await a.getByText("派對結算").waitFor();
  await b.getByText("派對結算").waitFor();
  await click(b, "返回大廳");
  await click(a, "返回大廳");
  console.log("multiplayer quiz OK");
  await a.locator(".card").nth(1).click();
  await a.locator("dialog .primary").click();
  await join(a, b);
  for (const p of [a, b]) {
    await p.locator(".record").click();
    await p.locator("progress").waitFor();
    await p.waitForTimeout(600);
    await p.locator(".record").click();
    await click(p, "送出錄音");
    await p.getByText("錄音已送出").waitFor();
  }
  await click(a, "進入首映影院");
  await b.getByText("首映影院").waitFor();
  await click(a, "進入投票");
  for (const p of [a, b]) await click(p, "玩家乙");
  await a.getByText(/2 \/ 2 位已投票/).waitFor();
  await click(a, "公布結果");
  await b.getByText("200 分").waitFor();
  await click(a, "返回大廳");
  await click(b, "返回大廳");
  console.log("recording, premiere, votes OK");
  await click(b, "創意工坊");
  await b.locator(".tiles button").first().click();
  const fields = b.locator("dialog input");
  for (const [i, s] of [
    "範例",
    "哪個是樂器？",
    "鋼琴",
    "火車",
    "輪船",
    "汽車",
  ].entries())
    await fields.nth(i).fill(s);
  await click(b, "儲存題庫");
  await click(b, "遊玩");
  await b.locator(".answers button").filter({ hasText: "鋼琴" }).click();
  await click(b, "查看排名");
  await b.getByText("100 分").waitFor();
  await click(b, "返回大廳");
  console.log("workshop and scoring OK");
  await click(b, "創意工坊");
  await b.locator(".tiles button").nth(1).click();
  await b.locator("dialog input").first().fill("兩人試錄");
  if (process.env.TEST_VIDEO) {
    await b.locator("input[type=file]").setInputFiles(process.env.TEST_VIDEO);
    await b.waitForFunction(
      () => document.querySelector("video")?.duration >= 8,
    );
  }
  for (let i = 0; i < 2; i++) {
    await b.locator(".record").click();
    await b.locator("progress").waitFor();
    await b.waitForTimeout(600);
    await b.locator(".record").click();
    await click(b, "套用至音軌");
  }
  assert.equal(await b.locator(".studio a").count(), 2);
  await click(b, "預覽合音");
  await click(b, "暫停預覽");
  await click(b, "儲存劇本");
  await b.getByText("兩人試錄").waitFor();
  console.log("Studio dual tracks OK");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.kill();
}
