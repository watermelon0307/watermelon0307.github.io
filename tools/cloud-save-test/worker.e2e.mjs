// Delay a real worker's message across a forced save, then reopen the DB.
import assert from "node:assert/strict";
import { localBrowser } from "../check/browser-fixture.mjs";

const { page, browser, base, srv } = await localBrowser();
const errors = [];
page.on("pageerror", e => errors.push(e.message));
try {
  await page.addInitScript(() => {
    if (window !== top) return;
    Object.defineProperty(window, "YOWEN_AUTH_CONFIG", {get: () => ({}), set() {}});
    localStorage.setItem("warmth.intro.v2", "1");
    localStorage.setItem("warmth.intro.seen", "1");
    sessionStorage.setItem("warmth.intro.session", "1");
    localStorage.setItem("yowen_session", JSON.stringify({id: "worker-test", login: "test", nick: "測試"}));
  });
  async function open() {
    await page.goto(base + "/index.html?from=intro", {waitUntil:"domcontentloaded"});
    await page.waitForFunction(() => window.__yuwenLocal?.ok && window.YWVecMemApp?.db, null, {timeout:45000});
  }
  await open();
  const path = "/worker-race.sqlite";
  const result = await page.evaluate(async path => {
    const db = new YWVecMemApp.db.constructor(path), raw = db.raw;
    const post = Worker.prototype.postMessage;
    const committed = [], names = new Set();
    let delay, release;
    const race = new Promise(r => { delay = r; });
    let late;
    const observed = new Promise(r => { late = r; });
    Worker.prototype.postMessage = function (data) {
      if (data?.key !== raw.key || !data.nonce) return post.apply(this, arguments);
      names.add(data.name);
      const record = ({data: response}) => {
        if (response?.nonce !== data.nonce) return;
        this.removeEventListener("message", record);
        committed.push(response.ok);
        if (committed.length === 2) late();
      };
      this.addEventListener("message", record);
      if (committed.length === 0) return post.apply(this, arguments);
      release = () => post.apply(this, arguments);
      delay();
    };
    try {
      db.setSetting("large", "測".repeat(400000));
      db.setSetting("revision", "background");
      await raw.flush(true);
      db.setSetting("revision", "stale");
      const older = raw.flush(true);
      await Promise.race([race, new Promise((_, fail) => setTimeout(() => fail(Error("no worker dispatch")), 8000))]);
      db.setSetting("revision", "foreground");
      await Promise.all([raw.flush(), older]);
      release();
      await Promise.race([observed, new Promise((_, fail) => setTimeout(() => fail(Error("missing acknowledgement")), 8000))]);
      const actual = await new Promise((resolve,reject) => {
        const req = indexedDB.open("yuwen-html");
        req.onerror = () => reject(req.error);
        req.onsuccess = () => { resolve(req.result.name); req.result.close(); };
      });
      return {committed, scoped: names.size === 1 && names.has(actual), intact: raw.savedBytes?.length > 1048576};
    } finally { Worker.prototype.postMessage = post; raw.close(); }
  }, path);
  assert.deepEqual(result, {committed:[true,false], scoped:true, intact:true});
  await open();
  const saved = await page.evaluate(path => {
    const db = new YWVecMemApp.db.constructor(path);
    try { return [db.getSetting("revision"), db.getSetting("large").length]; }
    finally { db.raw.close(); }
  }, path);
  assert.deepEqual(saved, ["foreground",400000]);
  assert.deepEqual(errors, []);
  console.log("Account-scoped worker commit, late-write rejection, foreground flush and reload passed.");
} finally { await browser.close(); srv.close(); }
