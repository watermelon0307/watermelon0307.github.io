// Exercise the actual gate, backing renderer, title overlay, and skip flow.
import assert from "node:assert/strict";
import { localBrowser } from "../check/browser-fixture.mjs";

const { browser, context, page, base, srv } = await localBrowser({width: 390, height: 844},
  ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"]);
const errors = [];
const legacy = process.env.ABYSS_LEGACY === "1";
page.on("pageerror", e => errors.push(e.message.slice(0, 120)));
page.on("console", e => {
  if (/^\[(WarmthLake|crystal-boot)\]|WebGL unavailable/.test(e.text())) errors.push(e.text().slice(0, 160));
});
page.setDefaultTimeout(45000);
try {
  await context.addInitScript(legacy => {
    window.tasks = [];
    window.draws = 0;
    window.crystalDraws = 0;
    if (legacy) {
      Object.defineProperty(HTMLCanvasElement.prototype,"transferControlToOffscreen",{value:undefined});
      const proto = WebGL2RenderingContext.prototype, draw = proto.drawArrays;
      proto.drawArrays = function(...args) {
        if (this.canvas.id === "gl") draws++;
        if (this.canvas.closest?.("#cb")) crystalDraws++;
        return draw.apply(this,args);
      };
    }
    const Native = window.Worker;
    window.Worker = class extends Native {
      constructor(url, options) {
        super(url, options);
        this.addEventListener("message", ({data}) => {
          if (data.emblem && data.butterfly) draws++;
          if (data.drawn) crystalDraws++;
        });
      }
    };
    new PerformanceObserver(list => tasks.push(...list.getEntries().map(e => e.duration))).observe({type:"longtask",buffered:true});
    localStorage.setItem("warmth.intro.settings", JSON.stringify({intro:"full",theme:"abyss",sound:false,quality:"auto",v:3}));
  },legacy);
  for (const path of ["os/Abyss.html", "intro/index.html"]) {
    await page.goto(base + "/" + path, {waitUntil:"domcontentloaded"});
    await page.waitForFunction(() => document.querySelector("#gateSound:not(.wait)") && draws > 0);
    const gate = await page.evaluate(() => Math.round(performance.now()));
    await page.locator("#gateSound").click();
    await page.waitForFunction(() => document.querySelector("#cb.live"));
    await page.waitForFunction(() => crystalDraws > 0);
    await page.waitForTimeout(750);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.documentElement.classList.contains("cb-on") &&
      !window.__ywGLHold && !["intro","gate","short","boot"].includes(document.getElementById("app").dataset.state));
    const before = await page.evaluate(() => draws);
    await page.setViewportSize({ width: 414, height: 842 });
    await page.waitForFunction(n => draws > n + 1, before);
    const result = await page.evaluate(() => ({state:document.getElementById("app").dataset.state,
      peak:Math.max(0, ...tasks),draws,crystalDraws}));
    console.log(path, JSON.stringify({legacy,gate,...result}));
    assert.ok(["auth", "login", "welcome"].includes(result.state));
    assert.deepEqual(errors, []);
    await page.setViewportSize({ width: 390, height: 844 });
  }
} catch (e) {
  console.error("Gate diagnostics", errors, await page.evaluate(() => [document.querySelector("#app")?.dataset.state,
    window.draws,window.crystalDraws,document.querySelector("#gateSound")?.className]));
  throw e;
} finally { await browser.close(); srv.close(); }
