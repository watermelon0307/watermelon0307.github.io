/* 余温 WARMTH · 介绍影片 —— 静态素材采集的共用开机帮手
 *
 * 用法（见同目录 README.md）：
 *   const { boot } = require('./boot');
 *   const cap = await boot();            // 从「种好资料的黄金 profile」复制一份来开，互不干扰、每次状态相同
 *   await cap.open('Music');             // 打开 os/Music(.dc).html，回传那一页的 Frame
 *   await cap.shot('music');             // 截 1170×2532 到 public/cap/stills/music.png
 *   await cap.close();
 *
 * 只透过 Playwright 注入（init script / CSS / route）做事，不改网站任何档案。
 */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');                 // tools/intro-video
const SITE = path.resolve(ROOT, '..', '..');                        // 仓库根目录
const BASE = process.env.CAP_BASE || 'http://127.0.0.1:8765';
const SCRATCH = process.env.CAP_SCRATCH || '/tmp/claude-0/s/240464124309/scratchpad';
const GOLDEN = process.env.CAP_GOLDEN || path.join(SCRATCH, 'cap-profile-golden');
const OUT = path.join(ROOT, 'public', 'cap');
const VIEW = { w: 390, h: 844, dpr: 3 };
const ARGS = ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'];

// 画面上的「现在」：2026-12-05（周六）21:30，上海时区。Date 被平移（照常走动），不是冻结。
const NOW = process.env.CAP_NOW || '2026-12-05T21:30:00+08:00';

// 采集专用 CSS：藏掉示范提示条、除错物、卷轴、输入游标
const CAP_CSS = `
*{caret-color:transparent!important}
::-webkit-scrollbar{display:none!important;width:0!important;height:0!important}
body>button[role="status"],[aria-hidden="true"].hint,#wos-reload,.yid-gate,.wos-toast,.yw-diag,.yw-diag-fab,#yw-diag,.wos-install,.wos-install-tip,.yw-notice,.yw-ads,[data-cap-hide]{display:none!important}
`;

function initScript({ offset, lang }) {
  // ---- 登入：改走本机示范身分（不连 Supabase），直接进主画面 ----
  try { window.YOWEN_AUTH_CONFIG = { provider: 'demo' }; } catch (e) { /* 略过 */ }
  try {
    const ls = localStorage, ss = sessionStorage;
    ls.setItem('warmth.lang', lang);
    if (!ls.getItem('yowen_session')) ls.setItem('yowen_session', JSON.stringify({ id: 'u_capture_demo', login: 'demo@warmth.local', nick: '小满' }));
    ss.setItem('warmth.intro.session', '1'); ss.setItem('yw_boot', '1');   // 跳过开场动画
    ls.setItem('warmth.create.done', '1');                                 // 不要跳出「先建立角色」
    ls.setItem('warmth.ncm.auth', 'capture-demo');                          // 音乐页：当作已登入（API 被 ncm-mock.js 拦下）
    ls.setItem('warmth.mem.hint', '1');                                    // 聊天室的「往右滑」小提示
    if (!ls.getItem('warmth.fx.trans.cap')) { ls.setItem('warmth.fx.trans.cap', '1'); }
  } catch (e) { /* 略过 */ }
  // ---- 乱数：window.top.__capCalm＝true 时只落在 0.9 以上（后端的「偶尔打错字／改传语音／撤回」这些机率事件就不会发生，种出来的聊天才稳定）----
  try {
    const mr = Math.random;
    if (!mr.__cap) {
      const f = function () { let calm = false; try { calm = !!window.top.__capCalm; } catch (e) { calm = false; } const v = mr.call(Math); return calm ? 0.9 + v * 0.0999 : v; };
      f.__cap = true; Math.random = f;
    }
  } catch (e) { /* 略过 */ }
  // ---- 时间平移 ----
  try {
    const RD = Date;
    if (!RD.__cap) {
      const off = () => { try { const v = window.top.__capOff; return typeof v === 'number' ? v : offset; } catch (e) { return offset; } };
      const FD = new Proxy(RD, {
        construct(t, a) { return a.length ? new t(...a) : new t(t.now() + off()); },
        apply(t) { return new t(t.now() + off()).toString(); },
        get(t, k) { if (k === 'now') return () => t.now() + off(); if (k === '__cap') return true; return Reflect.get(t, k); },
      });
      window.Date = FD;
    }
  } catch (e) { /* 略过 */ }
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (/^Singleton|^lockfile$|^DevToolsActivePort$/.test(e.name)) continue;
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    if (e.isDirectory()) { if (/^(Cache|Code Cache|GPUCache|GrShaderCache|ShaderCache|DawnCache|DawnGraphiteCache|DawnWebGPUCache|component_crx_cache|Crashpad)$/.test(e.name)) continue; copyDir(s, d); }
    else if (e.isFile()) fs.copyFileSync(s, d);
  }
}

/**
 * 开机。
 * opts.profile   直接用这个 profile 目录（种资料时用）；不给就把黄金 profile 复制到暂存目录
 * opts.fresh     true＝不复制黄金 profile，用空的（种资料时用）
 * opts.dpr       预设 3
 * opts.mock      回覆脚本（见 mockLLM）；预设挂一个只回简短句子的假模型，避免任何对外连线
 * opts.now       画面上的现在（ISO 字串）
 * opts.headless  预设 true
 * opts.args      额外的 Chromium 启动参数（例如相机页要的假镜头）
 * opts.permissions 额外的权限（例如 ['camera']）
 */
async function boot(opts = {}) {
  let dir = opts.profile, temp = false;
  if (!dir) {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'warmth-cap-'));
    temp = true;
    if (!opts.fresh) {
      if (!fs.existsSync(GOLDEN)) throw new Error('找不到种好资料的 profile：' + GOLDEN + '（先跑 node seed.js）');
      copyDir(GOLDEN, dir);
    }
  }
  const dpr = opts.dpr || VIEW.dpr;
  const offset = new Date(opts.now || NOW).getTime() - Date.now();
  const ctx = await chromium.launchPersistentContext(dir, {
    headless: opts.headless !== false,
    args: ARGS.concat(opts.args || []),
    viewport: { width: VIEW.w, height: VIEW.h },
    deviceScaleFactor: dpr,
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
    colorScheme: opts.colorScheme || 'light',
    reducedMotion: opts.reducedMotion || 'no-preference',
    permissions: ['geolocation'].concat(opts.permissions || []),
    geolocation: { latitude: 31.23, longitude: 121.47 },
  });
  await ctx.addInitScript(initScript, { offset, lang: 'zh-Hans' });
  const mock = await mockLLM(ctx, opts.mock);
  const ncm = opts.ncm === false ? null : await require('./ncm-mock').mockNCM(ctx, SITE, BASE);   // 音乐页的假曲库（站上自己的虚构歌曲）
  if (opts.scFonts !== false) await scFonts(ctx);
  const page = ctx.pages()[0] || await ctx.newPage();
  const logs = [];
  page.on('pageerror', (e) => logs.push('PAGEERR ' + String(e).slice(0, 300)));
  if (opts.verbose) page.on('console', (m) => { if (m.type() === 'error' && !/attribute (d|transform)/.test(m.text())) console.log('[console]', m.text().slice(0, 200)); });

  const cap = { ctx, page, mock, ncm, logs, dir, VIEW: { ...VIEW, dpr }, OUT, BASE, SITE };

  /** 进主画面，等外壳和 Home 都好了 */
  cap.start = async (query = '?skipOnboarding=1') => {
    await page.goto(BASE + '/' + query, { waitUntil: 'load' });
    // 第一次开机 App 会自己重新整理一次：等到外壳与 Home 连续两次都在才算好
    let ok = 0;
    for (let i = 0; i < 240 && ok < 3; i++) {
      await sleep(250);
      const good = await page.evaluate(() => {
        const f = document.querySelector('iframe[src*="Home"]');
        const W = window.WarmthOS, v = W && (typeof W.visible === 'function' ? W.visible() : W.visible);
        return !!(v && f && f.contentDocument && f.contentDocument.readyState === 'complete' && f.contentDocument.body && f.contentDocument.body.children.length);
      }).catch(() => false);
      ok = good ? ok + 1 : 0;
    }
    if (ok < 3) throw new Error('主画面没有起来');
    await page.evaluate(() => { try { localStorage.setItem('warmth.fx.trans', 'off'); } catch (e) { /* 略过 */ } }).catch(() => {});
    await cap.css();
    await cap.settle(1500);
    return cap;
  };

  /** 把采集用 CSS 打进外壳和所有 iframe（可重复叫） */
  cap.css = async (extra = '') => {
    for (const f of page.frames()) {
      await f.evaluate((css) => {
        let s = document.getElementById('cap-css');
        if (!s) { s = document.createElement('style'); s.id = 'cap-css'; (document.head || document.documentElement).appendChild(s); }
        s.textContent = css;
      }, CAP_CSS + extra).catch(() => {});
    }
  };

  /** 页内后端：跟 App 自己走同一条 fetch('/api/…') */
  cap.api = (p, body, method) => page.evaluate(async ([p, body, method]) => {
    const r = await fetch(p, body === undefined && !method ? undefined : { method: method || 'POST', headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) { j = t; }
    if (!r.ok) throw new Error(p + ' → ' + r.status + ' ' + String(t).slice(0, 200));
    return j;
  }, [p, body, method]);

  /** 把画面上的「现在」移到某个时间（种讯息时用来排时间） */
  cap.setNow = (iso) => page.evaluate((t) => { window.__capOff = new Date(t).getTime() - (performance.timeOrigin + performance.now()); }, iso);
  /** 后端的机率事件开关（见 initScript 的乱数说明） */
  cap.calm = (on = true) => page.evaluate((on) => { window.__capCalm = !!on; }, on);

  /** 目前最上层那一页的 Frame（name＝页名时找那一页） */
  cap.frame = (name) => {
    const fs_ = page.frames().filter((f) => f !== page.mainFrame() && /\/os\//.test(f.url()) && f.parentFrame() === page.mainFrame());
    if (name) return fs_.find((f) => new RegExp('/os/' + name + '(\\.dc)?\\.html').test(f.url())) || null;
    return fs_[fs_.length - 1] || null;
  };

  /** 打开一页（os/<name>(.dc).html），回传那一页的 Frame */
  cap.open = async (name, { query = '', wait = 1800 } = {}) => {
    const file = fs.existsSync(path.join(SITE, 'os', name + '.dc.html')) ? name + '.dc.html' : name + '.html';
    // 外壳偶尔会自己重载一次（第一次开机、机器很忙时）：等它回来再导航，失败就再试
    const ready = () => page.waitForFunction(() => window.WarmthOS && typeof window.WarmthOS.nav === 'function', null, { timeout: 30000 }).catch(() => {});
    await ready();
    await page.evaluate(() => { try { window.WarmthOS.home(); } catch (e) { /* 略过 */ } }).catch(() => {});
    await sleep(350);
    if (name !== 'Home') {
      for (let i = 0; ; i++) {
        try { await ready(); await page.evaluate((u) => window.WarmthOS.nav(u, {}), file + query); break; } catch (e) { if (i >= 3) throw e; await sleep(1200); }
      }
      await page.waitForFunction((n) => { const W = window.WarmthOS, c = typeof W.current === 'function' ? W.current() : W.current; return c === n || (c && c.page === n); }, name, { timeout: 8000 }).catch(() => {});
    }
    let f = null;
    for (let i = 0; i < 40 && !f; i++) { f = cap.frame(name); if (!f) await sleep(150); }
    if (f) await f.waitForLoadState('load').catch(() => {});
    await cap.css();
    await cap.settle(wait);
    await cap.css();
    return f;
  };

  cap.home = async () => { await page.evaluate(() => { try { window.WarmthOS.home(); } catch (e) { /* 略过 */ } }); await cap.settle(900); return cap.frame('Home'); };

  /** 等字体、图片、动画静下来 */
  cap.settle = async (ms = 1200) => {
    for (const f of page.frames()) await f.evaluate(() => (document.fonts && document.fonts.ready) ? document.fonts.ready.then(() => 1) : 1).catch(() => {});
    await sleep(ms);
  };

  /** 截整个手机画面（390×844 @dpr） */
  cap.shot = async (name, o = {}) => {
    const file = path.join(OUT, o.dir || 'stills', name + '.png');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await page.screenshot({ path: file, animations: o.animations || 'allow', caret: 'hide', clip: o.clip, omitBackground: !!o.transparent });
    return file;
  };

  cap.close = async () => { await ctx.close().catch(() => {}); if (temp && !opts.keep) fs.rmSync(dir, { recursive: true, force: true }); };
  return cap;
}

/* 简体字形：站上的字体栈是 Noto Sans TC／Noto Serif TC（标点在字框正中，台湾习惯）。
 * 采集时把 Google Fonts 的样式表换成 SC 版（字体名仍叫 TC，页面不用改），标点就回到左下角，字形也是简体标准。 */
async function scFonts(ctx) {
  const cache = new Map();
  await ctx.route(/^https:\/\/fonts\.googleapis\.com\/css2?\?/, async (route) => {
    const url = route.request().url();
    if (!/Noto\+(Sans|Serif)\+TC/.test(url)) return route.continue();
    try {
      let body = cache.get(url);
      if (!body) {
        const r = await route.fetch({ url: url.replace(/Noto\+Sans\+TC/g, 'Noto+Sans+SC').replace(/Noto\+Serif\+TC/g, 'Noto+Serif+SC') });
        body = (await r.text()).replace(/'Noto Sans SC'/g, "'Noto Sans TC'").replace(/'Noto Serif SC'/g, "'Noto Serif TC'");
        if (r.status() !== 200) return route.continue();
        cache.set(url, body);
      }
      return route.fulfill({ status: 200, headers: { 'content-type': 'text/css; charset=utf-8', 'access-control-allow-origin': '*', 'cache-control': 'max-age=86400' }, body });
    } catch (e) { return route.continue(); }
  });
}

/* ------------------------------------------------------------------
 * 假模型：把 OpenAI 相容的 /chat/completions 拦下来，照脚本回简体中文。
 * 聊天的种子讯息就是这样「真的」经过页内后端写进资料库的（POST /api/conversations/:id/messages → 后端呼叫模型 → 写入 TA 的回覆）。
 *   mock.push('回覆一', '回覆二')   排进下一次「聊天回覆」要用的内容
 *   mock.fallback = (req) => string  没排的时候用
 * ------------------------------------------------------------------ */
const MOCK_HOST = 'llm.capture.invalid';
async function mockLLM(ctx, script) {
  const mock = { queue: (script || []).slice(), calls: [], fallback: null, log: false };
  mock.push = (...a) => { mock.queue.push(...a); };
  const handler = async (route) => {
    const req = route.request();
    let body = {};
    try { body = JSON.parse(req.postData() || '{}'); } catch (e) { body = {}; }
    const msgs = body.messages || [];
    const sys = msgs.filter((m) => m.role === 'system').map((m) => typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).join('\n');
    const last = msgs.length ? msgs[msgs.length - 1] : null;
    const lastText = last ? (typeof last.content === 'string' ? last.content : JSON.stringify(last.content)) : '';
    const wantsJson = !!body.response_format || /只輸出 JSON|只输出 JSON|JSON 格式|輸出 JSON|输出 JSON|回傳 JSON|"type"\s*:\s*"json/.test(sys + lastText);
    const isChat = !wantsJson && /^你是「[^」]+」。接下來你要完全以/.test(sys);
    const who = (sys.match(/^你是「([^」]+)」/) || (sys + lastText).match(/角色[：:]\s*([^\n，。]+)/) || [])[1] || '';
    let text;
    if (mock.fallback) text = mock.fallback({ body, sys, lastText, wantsJson, isChat, who });
    if (text == null) {
      if (wantsJson) text = '{}';
      else if (isChat && mock.queue.length) text = mock.queue.shift();
      else text = '嗯，我在。';
    }
    mock.calls.push({ n: msgs.length, stream: !!body.stream, json: wantsJson, chat: isChat, who, sys: mock.full ? sys : sys.slice(0, 160), last: mock.full ? lastText : lastText.slice(0, 160), out: String(text).slice(0, 80) });
    if (mock.log) console.log('[mock]', JSON.stringify(mock.calls[mock.calls.length - 1]).slice(0, 400));
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (body.stream) {
      const id = 'chatcmpl-cap', parts = String(text).match(/[\s\S]{1,12}/g) || [''];
      const sse = parts.map((p) => 'data: ' + JSON.stringify({ id, object: 'chat.completion.chunk', model: body.model, choices: [{ index: 0, delta: { content: p }, finish_reason: null }] }) + '\n\n').join('') +
        'data: ' + JSON.stringify({ id, object: 'chat.completion.chunk', model: body.model, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 } }) + '\n\ndata: [DONE]\n\n';
      return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8', ...cors }, body: sse });
    }
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/json; charset=utf-8', ...cors }, body: JSON.stringify({ id: 'chatcmpl-cap', object: 'chat.completion', model: body.model, choices: [{ index: 0, message: { role: 'assistant', content: String(text) }, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 } }) });
  };
  await ctx.route('**/' + MOCK_HOST + '/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (/\/chat\/completions/.test(req.url())) return handler(route);
    if (/\/models/.test(req.url())) return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify({ object: 'list', data: [{ id: 'warmth-demo', object: 'model' }] }) });
    return route.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, body: '{}' });
  });
  return mock;
}

module.exports = { boot, mockLLM, sleep, VIEW, OUT, BASE, SITE, GOLDEN, SCRATCH, MOCK_HOST, CAP_CSS, NOW };
